import * as T from 'three';
import { HullBuilder } from './geometry.js';
import { alloy, lamp } from './materials.js';
import { normalFromHeight } from './normalMaps.js';
import { pixels } from './regolith.js';

const tau=2*Math.PI;
function districts(){
  const w=2048,h=1024;
  const color=new Uint8ClampedArray(w*h*4), lights=new Uint8ClampedArray(w*h*4);
  const relief=new Uint8ClampedArray(w*h*4);
  let seed=547;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Plates, recessed conduits and district windows are registered across
  // albedo, normal and emissive maps. Wrap districts at the date line.
  function rect(x,y,width,height,v,z,r=0,g=0,b=0){
    for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++){
      const k=4*(j*w+(i&(w-1)));
      const grain=rand()*11;
      color[k]=v*.75+grain;color[k+1]=v*.91+grain;color[k+2]=v*1.1+grain;color[k+3]=255;
      relief[k]=z;
      lights[k]=r;lights[k+1]=g;lights[k+2]=b;lights[k+3]=255;
    }
  }
  rect(0,0,w,h,7,30);
  function panel(x,y,s,t,level){
    if(level>0 && s>24 && t>20){
      if(s>t){
        const split=Math.floor(s*(.29+rand()*.42));
        panel(x,y,split-1,t,level-1);panel(x+split,y,s-split,t,level-1);
      }else{
        const split=Math.floor(t*(.32+rand()*.36));
        panel(x,y,s,split-1,level-1);panel(x,y+split,s,t-split,level-1);
      }
      return;
    }
    const v=32+rand()**2*95;
    rect(x,y,s,t,v,135+v*.74);
    rect(x+1,y+1,s-2,1,v*1.4,195);
    if(rand()<.4){
      rect(x+3,y+4,s-6,t-7,12,65);
      const warm=rand()>.51;
      for(let j=5;j<t-4;j+=3)for(let i=4;i<s-4;i+=4){
        if(rand()<.26)rect(x+i,y+j,2,1,55,74,...(warm?[255,154,56]:[100,203,255]));
      }
    }else if(rand()<.57){
      for(let i=4;i<s-4;i+=4)rect(x+i,y+4,2,Math.min(t-6,9),16,85);
    }else{
      rect(x+2,y+t-4,s-4,2,11,45);
      if(rand()<.32)rect(x+3,y+t-4,Math.min(s-6,18),1,86,80,54,208,246);
    }
  }
  for(let row=0;row<16;row++){
    const y=row*64,offset=Math.floor(rand()*96);
    for(let x=offset;x<offset+w;x+=128){
      panel(x+4,y+4,120,56,5);
      if(rand()<.58){
        rect(x,y,128,2,32,55,16,134,193);
        rect(x,y+2,91,1,40,55,59,224,255);
      }
      if(rand()<.39)rect(x,y+1,2,63,38,53,18,173,235);
      for(let i=0;i<32;i++)if(rand()<.68)rect(x+i*4,y+61,2,1,48,62,254,143,43);
    }
  }
  return {map:pixels(color,w,h),emissiveMap:pixels(lights,w,h),
    normalMap:normalFromHeight(relief,w,.0024,'District armour',h)};
}

function infrastructure(b){
  const black=alloy(0x0d1523),steel=alloy(0x526378),gold=alloy(0xc1803b);
  const cyan=lamp(0x36dfff),white=lamp(0xcaffff),amber=lamp(0xff9a34);
  const torus=(finish,r,y,tube,arc=tau,angle=0)=>b.add(finish,
    new T.TorusGeometry(r,tube,6,Math.max(6,Math.ceil(144*arc/tau)),arc)
      .rotateX(-Math.PI/2).rotateY(angle).translate(0,y,0));
  const module=(finish,a,r,y,w,h,d)=>b.add(finish,
    new T.BoxGeometry(w,h,d).translate(0,y,r).rotateY(a));
  for(const s of [-1,1]){
    // The polar generator is sunk into nested bearing races.
    const cap=(f,r,y,h)=>b.add(f,new T.CylinderGeometry(r,r,h,72).translate(0,s*y,0));
    cap(black,.628,1.724,.134);
    cap(steel,.538,1.78,.057);
    cap(black,.425,1.811,.05);
    cap(cyan,.19,1.841,.018);
    cap(white,.102,1.852,.01);
    torus(steel,.613,s*1.752,.037);
    torus(gold,.551,s*1.797,.012);
    torus(cyan,.406,s*1.841,.012);
    torus(steel,.242,s*1.854,.041);
    for(let i=0;i<28;i++){
      const a=i*tau/28;
      module(i%4?steel:gold,a,.501,s*1.825,.078,.051,.114);
      module(i%7?cyan:white,a,.317,s*1.845,.039,.013,.055);
    }
    // A detached pair of rails casts a narrow silhouette past the limb.
    torus(black,2.025,s*.044,.034);
    torus(gold,2.041,s*.059,.009);
    torus(cyan,1.814,s*.117,.009);
    torus(steel,1.784,s*.158,.024);
    for(let i=0;i<16;i++){
      const a=i*tau/16;
      torus(i%4?cyan:amber,2.057,s*.039,.009,.29,a+.056);
      module(steel,a,2.03,s*.026,.126,.138,.133);
      module(black,a,2.094,s*.024,.094,.1,.041);
      module(amber,a,2.117,s*.022,.058,.018,.009);
      if(i%2===0)module(steel,a,1.895,0,.054,.052,.25);
    }
  }
  // Radial city spires and lit service masts, batched into two meshes.
  for(let i=0;i<460;i++){
    const a=2.399963*i,lat=Math.asin((i+.5)/230-1);
    if(Math.abs(lat)>1.18||Math.abs(lat)<.12)continue;
    const h=.025+.145*Math.sin(31*i)**10;
    const tower=(f,w,height,y)=>b.add(f,new T.BoxGeometry(w,height,w*.84)
      .translate(0,y,0).rotateX(lat).rotateY(a));
    tower(i%5?steel:black,.042,h+.014,1.79+h*.5);
    if(h>.13){
      tower(black,.014,.078,1.813+h);
      tower(i%3?amber:white,.014,.018,1.855+h);
    }
  }
}

export function machineWorld(){
  const maps=districts();
  const surface=new T.MeshStandardMaterial({...maps,emissive:0xffffff,
    emissiveIntensity:2.1,roughness:.6,metalness:.38});
  const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.46,roughness:.49});
  const light=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const b=new HullBuilder({alloy:metal,lamp:light});
  infrastructure(b);
  const shell=b.finish('Cibernético');
  shell.add(new T.Mesh(new T.SphereGeometry(1.8,112,72),surface));
  shell.rotation.set(-.42,.15,-.3);
  const model=new T.Group();
  model.name='planet';
  model.add(shell);
  return {model,dispose(){
    Object.values(maps).forEach(texture=>texture.dispose());
    surface.dispose();metal.dispose();light.dispose();
  }};
}
