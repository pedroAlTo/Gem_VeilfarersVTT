import { opalSize, opalTile } from './opal.js';
import { inlaySize, inlayTile } from './inlay.js';
import { helmetTexture } from './pilotHelmet.js';
import { panelTile } from './panelTile.js';
import { hullLight, shadeHull } from './hullLight.js';
import { normalFromHeight, triplanarNormals } from './normalMaps.js';
import { leviathanEye, swarmIris } from './eyeTexture.js';
import { dimensions, organicTile } from './organicTiles.js';
import * as T from 'three';

// Each family owns a seamless tile. Scale is in hull coordinates, independent
// of camera distance, token size, world position and the direction of travel.
const profiles = {
  fighter: ['armour',1.02,.37,.45],
  freighter: ['salvage',1.13,.53,.42],
  corvette: ['armour',1.35,.49,.59],
  ship: ['armour',1.35,.49,.59],
  wreck: ['salvage',1.4,.72,.48],
  derelict: ['bronze',.78,.67,.53],
  hulk: ['salvage',1.4,.72,.48],
  aurum:    ['solari', .91, .28, .54],
  gloria:   ['solari', 1.48, .36, .44],
  celeste:  ['ceramic', 1.67, .39, .31],
  gunship:  ['armour', 1.14, .51, .55],
  kryx:     ['armour', 1.64, .62, .60],
  errante:  ['salvage', 1.28, .65, .42],
  predator: ['bronze', 1.18, .34, .68],
  krill:    ['lamella', 1.52, .43, .52],
  xiphos:   ['elytra', .87, .35, .29],
  aura:     ['opal', .8, .22, .37],
  arboris:  ['wood', .73, .68, .01],
  voidKraken: ['chitin',1.22,.55,.31],
  starEater: ['carapace',1.36,.41,.42],
  leviathan: ['abyss',.76,.36,.19],
  scrap:    ['salvage', 1.57, .73, .52],
};
const tau=Math.PI*2;
const byte=x=>Math.max(0,Math.min(255,Math.round(x)));

function texture(data,name,color=false){
  const size=Math.sqrt(data.length/4);
  const t=new T.DataTexture(data,size,size,T.RGBAFormat);
  t.name=name;
  if(color)t.colorSpace=T.SRGBColorSpace;
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.magFilter=T.LinearFilter;
  t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;
  t.anisotropy=4;
  t.needsUpdate=true;
  return t;
}

function bake(family){
  const mechanical=family==='salvage'||family==='armour';
  const ornate=family==='solari'||family==='bronze';
  const size=family==='opal'?opalSize:ornate?inlaySize:dimensions[family]||(mechanical?512:256);
  const pigment=new Uint8Array(size*size*4), surface=new Uint8Array(pigment.length);
  if(family==='opal')opalTile(pigment,surface);
  else if(ornate)inlayTile(family,pigment,surface);
  else if(mechanical)panelTile(family,pigment,surface);
  else if(dimensions[family])organicTile(family,size,pigment,surface);
  else for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x*tau/size,v=y*tau/size,i=(y*size+x)*4;
    const hash=Math.imul(x+8191*y,1597334677)>>>0;
    const grain=((hash^(hash>>>13))&255)/255-.5;
    const cloud=Math.sin(3*u+Math.cos(5*v))*Math.sin(4*v+Math.sin(7*u));
    let value=233, red=0, blue=0, relief=128, rough=201, metal=205, glow=0;
    // Staggered chamfered access panels, inset bolt heads and polished edges.
    const row=y>>6, px=(x+[0,43,78,22][row])%256;
    const cell=px>>7,a=px%128,b=y%64;
    const dx=Math.min(a,127-a),dy=Math.min(b,63-b);
    const edge=Math.min(dx,dy,(dx+dy-9)*.707);
    const seam=edge<1, lip=edge>=1&&edge<2.8;
    const rivet=Math.hypot(dx-9,dy-8)<1.9;
    const key=(row*3+cell*5)%7;
    const hatch=key%3===0 && dx>33 && dy>16;
    const grille=hatch && dx>39 && dy>19 && a%6<3;
    const brush=Math.sin(45*v+Math.sin(2*u))*.5+grain;
    value=206+key*6+brush*7+cloud*4;
    if(seam||rivet||grille){value=seam?99:75;relief=43;rough=248;metal=96;}
    else if(lip){value=252;relief=161;rough=121;metal=251;}
    else if(hatch){value-=28;relief=102;}
    if(family==='ceramic'&&b===10&&a>47&&a<80){blue=28;red=-50;glow=165;}
    pigment[i]=byte(value+red);pigment[i+1]=byte(value);pigment[i+2]=byte(value+blue);pigment[i+3]=255;
    surface[i]=byte(relief+grain*6);surface[i+1]=byte(rough+grain*11);
    surface[i+2]=byte(metal);surface[i+3]=byte(glow);
  }
  return {normal:normalFromHeight(surface,size,family==='opal'?.0018:ornate?.0026:mechanical?.004:.012,family+' · normal'),color:texture(pigment,family+' · albedo',true),detail:texture(surface,family+' · relief / roughness / metal / glow')};
}

// Triplanar projection blends across the curved flanks without a UV seam.
const projection = triplanarNormals + `
  varying vec3 hullP;
  varying vec3 hullN;
  uniform sampler2D pigmentTile;
  uniform sampler2D finishTile;
  uniform vec3 veinColor;
  uniform float tileScale;
  uniform float coating;
  vec4 projectHull(sampler2D tex,vec3 p,vec3 w){
    return texture2D(tex,p.zy)*w.x + texture2D(tex,p.xz)*w.y + texture2D(tex,p.xy)*w.z;
  }
`;
function coat(base,layer,tiles,[family,scale,roughness,metalness],eye,reliefOnly,volume,helmet){
  const m=base.clone(), glass=layer==='glass', alloy=layer==='alloy';
  m.name=family+' · '+layer;
  const cockpit=glass && ['armour','salvage','bronze','solari'].includes(family);
  if (!reliefOnly && layer==='paint') {
    // The paint layer exposes its actual maps to material inspectors.
    m.map=tiles.color;
    m.bumpMap=m.roughnessMap=tiles.detail;
  }
  m.roughness=glass?.17:Math.min(.94,roughness*1.22);
  m.metalness=glass?.39:Math.min(.95,metalness*1.14+(alloy?.12:0));
  m.envMapIntensity=glass?.88:alloy?.65:.38;
  if(dimensions[family]){
    m.metalness=metalness;
    m.roughness=roughness;
    m.envMapIntensity=family==='night'?.1:family==='wood'?.16:.53;
  }
  if(cockpit) {
    m.clearcoat=.95;
    m.clearcoatRoughness=.065;
    m.iridescence=.32;
    m.iridescenceIOR=1.38;
    m.iridescenceThicknessMinimum=220;
    m.iridescenceThicknessMaximum=360;
    m.roughness=.115;
    m.metalness=.56;
    m.envMapIntensity=1.38;
  }
  if(layer==='paint' && ['armour','solari','elytra','opal'].includes(family)){
    m.clearcoat=family==='armour'?.32:.58;
    m.clearcoatRoughness=family==='armour'?.25:.14;
  }
  const inlaid=!glass && (family==='solari'||family==='bronze');
  if(inlaid) m.envMapIntensity=alloy?.95:.64;
  const weathered=family==='armour'||family==='salvage';
  const luminous=family==='opal';
  const flexible=family==='chitin'||family==='carapace';
  if(luminous){
    m.envMapIntensity=alloy?.88:glass?.38:.62;
    if(alloy){m.metalness=.83; m.roughness=.28;}
    else {
      m.iridescence=glass?.35:.74;
      m.iridescenceIOR=1.36;
      m.iridescenceThicknessMinimum=220;
      m.iridescenceThicknessMaximum=390;
    }
  }
  const city=family==='night', iridescent=family==='elytra';
  if(reliefOnly){
    m.roughness=base.roughness; m.metalness=base.metalness; m.envMapIntensity=base.envMapIntensity;
  }
  m.customProgramCacheKey=()=>base.customProgramCacheKey()+(city?'-city':iridescent?'-elytra':'-fleet-v3')+(eye?'-iris':'')+(reliefOnly?'-normal':'')+(volume?'-occlusion':'')+(cockpit?'-canopy':'')+(helmet?'-helmet':'')+(weathered?'-weathered':'')+(inlaid?'-inlay':'')+(luminous?'-opal':'')+(flexible?'-flex':'');
  m.onBeforeCompile=(shader,renderer)=>{
    base.onBeforeCompile(shader,renderer);
    if(volume)shadeHull(shader,volume);
    shader.uniforms.fineNormals={value:tiles.normal};
    if(eye)shader.uniforms.irisDecal={value:eye};
    Object.assign(shader.uniforms,{
      pigmentTile:{value:tiles.color},finishTile:{value:tiles.detail},tileScale:{value:scale},
      coating:{value:luminous?(alloy?.12:glass?.52:1):dimensions[family]?1:glass?.08:alloy&&family!=='chitin'?.44:1},
      veinColor:{value:new T.Color(({night:0xffe6bc,foliage:0xb6ffa5,chitin:0x50cde6,carapace:0xff6226,opal:0x9feaff})[family]??0x84e8ff)}
    });
    shader.vertexShader='varying vec3 hullP; varying vec3 hullN;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n hullP=position; hullN=normal;');
    if(inlaid){
      shader.uniforms.inlayMetal={value:new T.Color(family==='solari'?0xffc15a:0xe98e46)};
      shader.fragmentShader='uniform vec3 inlayMetal;\n'+shader.fragmentShader;
    }
    if(helmet){
      shader.uniforms.pilotSkin={value:helmet};
      shader.vertexShader='attribute vec2 decalUV; varying vec2 pilotUV;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n pilotUV=decalUV;');
      shader.fragmentShader='uniform sampler2D pilotSkin; varying vec2 pilotUV;\n'+shader.fragmentShader;
    }
    if(cockpit){
      shader.fragmentShader=projection+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        vec3 eyeDir=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
        float edge=pow(1.-clamp(dot(normal,eyeDir),0.,1.),2.);
        diffuseColor.rgb*=.35+.55*edge;
        totalEmissiveRadiance+=vec3(.035,.12,.19)*edge;
      `);
      return;
    }
    if(reliefOnly){
      shader.fragmentShader=projection+shader.fragmentShader.replace('#include <normal_fragment_maps>',
        'normal=fineNormal(hullP*tileScale,hullN, .46);');
      return;
    }
    shader.fragmentShader=(eye?'uniform sampler2D irisDecal;\n':'')+projection+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 weights=pow(abs(hullN),vec3(5.0));
        weights/=max(dot(weights,vec3(1.0)),0.00001);
        vec3 sampleAt=hullP*tileScale+vec3(.183,.27,.12);
        ${luminous?'sampleAt=vec3(hullP.x,abs(hullP.y),abs(hullP.z))*tileScale;':''}
        ${inlaid?'sampleAt.z=hullP.z*tileScale;':''}
        vec4 finishData=projectHull(finishTile,sampleAt,weights);
        vec4 paint=projectHull(pigmentTile,sampleAt,weights);
        diffuseColor.rgb*=mix(vec3(1.),paint.rgb,coating);
        ${inlaid?`
          float foil=paint.a*coating;
          diffuseColor.rgb=mix(diffuseColor.rgb,inlayMetal,foil);
        `:''}
        ${weathered?`
          float wear=paint.a*coating;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.205,.24),wear);
          finishData.g=mix(finishData.g,.43,wear);
        `:''}
        ${helmet?`
          bool onHelmet=pilotUV.x>.5;
          if(onHelmet){
            vec4 skin=texture2D(pilotSkin,pilotUV-vec2(1.,0.));
            diffuseColor.rgb=skin.rgb;
            finishData.g=skin.a;
            totalEmissiveRadiance+=skin.rgb*.21;
          }
        `:''}
        ${eye?`
          vec2 uv=vec2((hullP.x-1.752)/.26,(hullP.y-.177+.19*(hullP.x-1.752))/.109)+.5;
          if(all(greaterThan(uv,vec2(0.))) && all(lessThan(uv,vec2(1.)))){
            vec4 iris=texture2D(irisDecal,uv);
            float mask=iris.a*smoothstep(.35,.68,abs(normalize(hullN).z));
            diffuseColor.rgb=mix(diffuseColor.rgb,iris.rgb,mask);
            totalEmissiveRadiance=mix(totalEmissiveRadiance,iris.rgb*.58,mask);
          }
        `:''}
        ${city?`
          float floorHeight = hullP.y+.3;
          float warmth = 1.-smoothstep(.17,.95,floorHeight);
          vec3 windows = mix(vec3(.18,.65,1.),vec3(1.,.51,.12),warmth);
          totalEmissiveRadiance+=windows*(finishData.a*1.56+.027*warmth*warmth);
        `:'totalEmissiveRadiance+=veinColor*finishData.a*coating;'}
      `)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness*mix(1.,finishData.g,coating);')
      .replace('#include <metalnessmap_fragment>',`
        float metalnessFactor=metalness*mix(1.,finishData.b,coating);
        ${inlaid?'metalnessFactor=mix(metalnessFactor,.93,foil);':''}
        ${weathered?'metalnessFactor=mix(metalnessFactor,.91,wear);':''}
      `)
      .replace('#include <normal_fragment_maps>',`
        ${iridescent?`
          vec3 lookDir=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
          float angle=1.-clamp(dot(normal,lookDir),0.,1.);
          diffuseColor.rgb*=mix(vec3(.81,1.14,1.),vec3(1.43,.67,1.36),smoothstep(.15,.83,angle));
          totalEmissiveRadiance+=vec3(.008,.045,.036)*sin(angle*3.14159);
        `:''}
        // Keep texture coordinates on the resting skin, but follow the bent surface normal.
        ${flexible?'normal=normalize(normal+fineNormal(sampleAt,hullN,coating)-normalize(normalMatrix*hullN));':
          'normal=fineNormal(sampleAt,hullN,coating);'}
        ${luminous&&!alloy?`
          vec3 toEye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
          float facing=clamp(dot(normal,toEye),0.,1.);
          ${glass?`
            // The core sits behind a dark rim. Its filaments stay in hull space.
            float heart=pow(facing,16.);
            float strands=smoothstep(.04,.23,finishData.a);
            float corona=pow(1.-facing,4.);
            diffuseColor.rgb*=vec3(.12,.21,.37);
            totalEmissiveRadiance+=vec3(.012,.19,.53)*pow(facing,4.)
              +vec3(.12,1.,1.4)*heart+vec3(.91,.82,.95)*heart*heart*heart
              +vec3(.08,.47,.74)*(corona+strands);
          `:`
            float sheen=smoothstep(.15,.92,facing+.17*(paint.g-paint.r));
            diffuseColor.rgb*=mix(vec3(1.37,.74,1.23),vec3(.89,1.16,1.),sheen);
            totalEmissiveRadiance+=vec3(.19,.42,.71)*pow(1.-facing,3.);
          `}
        `:''}
        ${helmet?`
          if(onHelmet){
            normal=normalize(normalMatrix*hullN);
            roughnessFactor=finishData.g;
            metalnessFactor=.28;
          }
        `:''}

      `);
  };
  return m;
}

export function fleetFinishes(){
  const irises=new Map(), tiles=new Map(), surfaces=new Set(), volumes=new Set();
  let eye, helmet;
  return {
    apply(kind,model){
      const profile=profiles[kind.split(':')[0]];
      if(!profile)return model;

      const debris=kind.split(':')[0]==='wreck'||kind==='hulk';
      const volume=debris?null:hullLight(model);
      if(volume)volumes.add(volume.texture);
      const replacements=new Map();
      model.traverse(mesh=>{
        if(mesh.name==='drift')return;
        if(kind==='celeste'&&mesh.name==='clear'){
          mesh.material=mesh.material.clone();
          mesh.material.opacity=.085;
          mesh.material.envMapIntensity=.75;
          surfaces.add(mesh.material);
        }
        if(!mesh.material?.isMeshStandardMaterial || (!debris && !['paint','alloy','glass'].includes(mesh.name)))return;
        // The swimming skin deforms in its vertex shader, outside the depth pass.
        if (!mesh.material.transparent && kind !== 'leviathan') mesh.castShadow = mesh.receiveShadow = true;
        if(debris && replacements.has(mesh.material)){mesh.material=replacements.get(mesh.material);return;}
        let style=profile;
        if(kind==='arboris'&&mesh.name==='paint')style=['foliage',1.03,.54,.01];
        if(kind==='celeste'&&mesh.name==='glass')style=['night',2.24,.47,.16];
        if(mesh.name==='glass' && (kind==='voidKraken'||kind==='starEater')){
          if(!irises.has(kind))irises.set(kind,swarmIris(kind==='voidKraken'));
          const lens=mesh.material=mesh.material.clone();
          lens.map=lens.emissiveMap=irises.get(kind);
          lens.emissive.set(0xffffff);
          lens.emissiveIntensity=.85;
          lens.color.setScalar(.32);
          lens.roughness=.16;
          lens.metalness=.08;
          surfaces.add(lens);
          return;
        }
        const reliefOnly=debris||(kind==='krill'&&mesh.name!=='paint')
          ||(mesh.name==='glass'&&dimensions[style[0]]&&style[0]!=='night');
        if(kind==='leviathan'&&mesh.name==='paint')eye??=leviathanEye();
        const [family]=style;
        if(!tiles.has(family))tiles.set(family,bake(family));
        const base=mesh.material;
        const pilot=mesh.geometry.hasAttribute('decalUV') ? (helmet??=helmetTexture()) : null;
        mesh.material=coat(base,mesh.name,tiles.get(family),style,kind==='leviathan'&&mesh.name==='paint'?eye:null,reliefOnly,volume,pilot);
        if(kind==='fighter' && mesh.name==='glass'){
          // Draw after the cockpit interior and before the four shield sectors.
          mesh.castShadow=false;
          mesh.material.transparent=true;
          mesh.material.opacity=.665;
          mesh.material.depthWrite=false;
        }
        if(debris)replacements.set(base,mesh.material);
        surfaces.add(mesh.material);
      });
      return model;
    },
    dispose(){
      surfaces.forEach(m=>m.dispose());
      tiles.forEach(t=>{t.color.dispose();t.detail.dispose();t.normal.dispose();});
      for(const volume of volumes)volume.dispose();
      volumes.clear();
      irises.forEach(map=>map.dispose());
      irises.clear();
      eye?.dispose();
      helmet?.dispose();
      tiles.clear();surfaces.clear();
    }
  };
}
