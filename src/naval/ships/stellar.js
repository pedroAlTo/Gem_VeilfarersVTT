import * as T from 'three';
import { noise, pixels, terrain } from './regolith.js';

// Independent channels for convection, magnetic filaments, fine cells and
// active regions. All four are sampled on the sphere, including the poles.
function plasmaField(seed){
  const w=1024,h=w/2,data=new Uint8ClampedArray(w*h*4);
  for(let j=0;j<h;j++){
    const latitude=Math.PI*((j+.5)/h-.5),r=Math.cos(latitude),y=Math.sin(latitude);
    for(let i=0;i<w;i++){
      const a=i/w*2*Math.PI,x=r*Math.cos(a),z=r*Math.sin(a),k=4*(j*w+i);
      const eddy=terrain(x,y,z,4.2,seed,5);
      const drift=terrain(z,x,y,8,7,4)-.45;
      const u=x+.19*eddy, v=y+.16*drift, t=z+.2*drift;
      const flux=terrain(u,v,t,12,25,5);
      const cells=noise(u*117,v*111,t*135);
      data[k]=255*flux;
      data[k+1]=255*Math.exp(-30*Math.abs(flux-.53));
      data[k+2]=255*cells;
      data[k+3]=255*eddy;
    }
  }
  return pixels(data,w,h,true);
}

const vertexShader=`
  varying vec3 local, eye;
  varying vec2 coord;
  void main(){
    local=position; coord=uv;
    vec4 view=modelViewMatrix*vec4(position,1.);
    eye=(isOrthographic?vec3(0.,0.,1.):-view.xyz)*mat3(modelViewMatrix);
    gl_Position=projectionMatrix*view;
  }`;
const common=`
  varying vec3 local, eye;
  varying vec2 coord;
  uniform sampler2D field;
  uniform vec3 hot, warm, cold;
`;
const surfaceShader=common+`
  uniform float time;
  void main(){
    // A small continuous flow per cell, attenuated at the poles. The atlas stays shared.
    vec4 cell=texture2D(field,coord);
    vec2 flow=vec2(sin(time*.32+cell.a*14.),cos(time*.28+cell.r*9.));
    vec4 f=texture2D(field,coord+.0024*flow*sin(coord.y*3.141593));
    vec2 uv=coord+vec2(f.a,f.r)*.008;
    float granules=texture2D(field,vec2(uv.x*3.,uv.y)).b;
    float mu=clamp(dot(normalize(local),normalize(eye)),0.,1.);
    float activeRegion=smoothstep(.57,.84,f.a+.18*(f.r-.5));
    float lanes=f.g*(.08+activeRegion*.37);
    float temperature=.19+.53*f.r+.21*(f.b-.5)+.2*(granules-.5)+lanes+.18*activeRegion;
    temperature+=.037*sin(time*.78+cell.r*12.+f.a*9.);
    float spots=smoothstep(.72,.81,f.a*.84+f.r*.16);
    vec3 surface=mix(cold,warm,smoothstep(.13,.5,temperature));
    surface=mix(surface,hot,smoothstep(.50,.83,temperature));
    surface*=mix(vec3(.65,.32,.23),vec3(1.),pow(mu,.73));
    surface*=1.-.94*spots;
    surface+=warm*.62*pow(1.-mu,8.)*(f.b+.6);
    gl_FragColor=vec4(surface,1.);
    #include <colorspace_fragment>
  }`;

// Back faces fall behind the opaque photosphere. Measure the actual
// distance of the sightline to the centre, also in orthographic view.
const coronaShader=`
  varying vec3 local, eye;
  uniform vec3 glow;
  void main(){
    vec3 ray=normalize(eye);
    float d=max(0.,length(local-ray*dot(ray,local))/1.6-1.);
    float opacity=(.16*exp(-28.*d)+.20*exp(-8.*d))*(1.-smoothstep(.20,.39,d));
    gl_FragColor=vec4(glow,opacity);
    #include <colorspace_fragment>
  }`;

// Each ribbon follows a magnetic arch attached at two points on the sphere.
// Limit emission to the limb and keep the disc free of bright marks.
function prominences(tone,seed,time){
  const positions=[],tangents=[],coords=[],indices=[],steps=36,count=20;
  for(let i=0;i<count;i++){
    const a=i*2.39996+seed,y=(i+.5)*2/count-1,r=Math.sqrt(1-y*y);
    const n=new T.Vector3(r*Math.cos(a),y,r*Math.sin(a));
    const t=new T.Vector3(-Math.sin(a),0,Math.cos(a)).applyAxisAngle(n,i*1.72);
    for(let j=0;j<=steps;j++){
      const k=positions.length/3;
      for(const side of [-1,1]){
        positions.push(n.x,n.y,n.z);
        tangents.push(t.x,t.y,t.z);
        coords.push(j/steps,side,i+seed);
      }
      if(j<steps)indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('axis',new T.Float32BufferAttribute(tangents,3));
  geometry.setAttribute('path',new T.Float32BufferAttribute(coords,3));
  geometry.setIndex(indices);
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),2);
  const material=new T.ShaderMaterial({
    uniforms:{time,ember:{value:new T.Color(tone.glow).lerp(new T.Color(0xff6319),.48)}},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec3 axis, path;
      uniform float time;
      varying vec3 arc;
      varying vec3 local,eye;
      void main(){
        float t=path.x, seed=path.z;
        float cycle=time*(.39+.074*sin(seed))+seed*4.87;
        float bloom=.5-.5*cos(cycle);
        float angle=3.141593*t;
        float arch=sin(angle);
        float ripple=sin(angle*5.+seed-time*1.5)*.006+sin(angle*11.+time)*.003;
        float width=path.y*.058;
        float h=(.065+.16*bloom+.048*sin(seed*3.)+width+ripple)*arch;
        float foot=(.16+.047*cos(seed)+width)*cos(angle);
        float lean=arch*(.047*sin(cycle)+.046*cos(seed*1.6));
        local=position*(1.576+h)+axis*(foot+lean)+cross(position,axis)*(.042*sin(2.*angle)*arch);
        vec4 view=modelViewMatrix*vec4(local,1.);
        eye=(isOrthographic?vec3(0.,0.,1.):-view.xyz)*mat3(modelViewMatrix);
        float opening=abs(dot(normalize(eye),cross(position,axis)));
        arc=vec3(path.xy,smoothstep(.04,.67,bloom)*smoothstep(.16,.56,opening));
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform float time;
      uniform vec3 ember;
      varying vec3 arc;
      varying vec3 local,eye;
      void main(){
        vec3 ray=normalize(eye);
        float limb=smoothstep(1.598,1.607,length(local-ray*dot(local,ray)));
        float strand=arc.y+.09*sin(arc.x*26.-time*2.);
        float flame=exp(-strand*strand*10.)+.42*exp(-strand*strand*3.);
        float flow=.8+.2*sin(arc.x*15.-time*2.6);
        vec3 tint=mix(ember,vec3(1.,.73,.34),flame*.36);
        gl_FragColor=vec4(tint,limb*arc.z*flame*flow*.77);
        #include <colorspace_fragment>
      }`
  });
  const loops=new T.Mesh(geometry,material);
  loops.name='prominences';
  loops.userData.noPick=true;
  loops.renderOrder=1;
  return loops;
}

export function stellarPlasma(tone){
  const seed=tone.glow%61;
  const map=plasmaField(seed);
  const time={value:0};
  const uniforms={time,field:{value:map},cold:{value:new T.Color(tone.cool)},
    warm:{value:new T.Color(tone.core)},hot:{value:new T.Color(tone.hot)}};
  const body=new T.Mesh(new T.SphereGeometry(1.6,112,72),
    new T.ShaderMaterial({vertexShader,fragmentShader:surfaceShader,uniforms}));
  const corona=new T.Mesh(new T.SphereGeometry(2.24,64,40),new T.ShaderMaterial({
    vertexShader,fragmentShader:coronaShader,uniforms:{glow:{value:new T.Color(tone.glow)}},side:T.BackSide,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending
  }));
  corona.userData.noPick=true;
  const loops=prominences(tone,seed,time);
  const light=new T.PointLight(tone.light,34,36,1.3);
  const model=new T.Group();
  model.name='star';
  body.name='photosphere';
  model.add(body,corona,loops,light);
  return {model,dispose(){map.dispose();body.material.dispose();corona.material.dispose();loops.material.dispose();}};
}
