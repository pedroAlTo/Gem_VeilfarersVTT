import * as T from 'three';
import { normalFromHeight } from './normalMaps.js';

// A wrapping lattice keeps the high frequency detail cheap enough to bake
// once per encounter. Sample around a sphere for continuous poles and seams.
const lattice=new Float32Array(64**3);
let seed=817;
for(let i=0;i<lattice.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  lattice[i]=seed/4294967296;
}
const fade=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
function row(x,x1,y,z,t){
  const at=(z&63)*4096+(y&63)*64;
  return mix(lattice[at+x],lattice[at+x1],t);
}
export function noise(x,y,z){
  const i=Math.floor(x), j=Math.floor(y), k=Math.floor(z);
  const a=fade(x-i), b=fade(y-j), c=fade(z-k);
  const u=i&63, v=(i+1)&63;
  return mix(mix(row(u,v,j,k,a),row(u,v,j+1,k,a),b),
    mix(row(u,v,j,k+1,a),row(u,v,j+1,k+1,a),b),c);
}
export function terrain(x,y,z,f,offset=0,count=6){
  let sum=0, amp=.5;
  for(let i=0;i<count;i++){
    sum+=amp*noise(x*f+offset,y*f+i*7,z*f);
    f*=2.07; amp*=.52;
  }
  return sum;
}

export function pixels(data,w,h,linear=false){
  const texture=new T.DataTexture(new Uint8Array(data.buffer),w,h);
  texture.wrapS=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.anisotropy=4;
  if(!linear)texture.colorSpace=T.SRGBColorSpace;
  texture.needsUpdate=true;
  return texture;
}

// Impact basins displace the surface independently from albedo. A raised
// rim, terraced wall and radial ejecta surround each dark floor.
export function regolith(moon){
  const w=moon?1024:512, h=w/2;
  const color=new Uint8ClampedArray(w*h*4), heights=new Uint8ClampedArray(w*h*4);
  const shade=new Float32Array(w*h), relief=new Float32Array(w*h);
  for(let y=0;y<h;y++){
    const lat=Math.PI*((y+.5)/h-.5), r=Math.cos(lat), dy=Math.sin(lat);
    for(let x=0;x<w;x++){
      const a=2*Math.PI*x/w, dx=r*Math.cos(a), dz=r*Math.sin(a), i=y*w+x;
      const base=terrain(dx,dy,dz,2.4,moon?14:7);
      const grain=terrain(dx,dy,dz,34,11,4)-.46;
      const high=T.MathUtils.smoothstep(base,.4,.59);
      const veins=Math.abs(terrain(dx,dy,dz,9,19,4)-.46);
      shade[i]=moon?80+high*80+grain*105:64+high*67+grain*164+veins*114;
      relief[i]=120+high*20+grain*(moon?38:120)+veins*(moon?15:78);
    }
  }
  for(let k=0;k<(moon?1350:240);k++){
    const cx=Math.floor(lattice[k]*w), cy=Math.floor(h*(.08+.84*lattice[k+2000]));
    const aspect=Math.max(.22,Math.sin(cy/h*Math.PI));
    const radius=(1.5+35*lattice[k+4000]**3/(1+.027*k))*(moon?1:.75);
    const reach=radius*1.7;
    for(let y=Math.max(0,Math.floor(cy-reach));y<Math.min(h,cy+reach);y++){
      for(let x=Math.floor(cx-reach/aspect);x<=cx+reach/aspect;x++){
        const i=y*w+((x+w)%w);
        const d=Math.hypot((x-cx)*aspect,y-cy)/radius*(1+.08*lattice[i%lattice.length]);
        if(d>1.65)continue;
        const rim=Math.exp(-66*(d-.96)**2);
        const bowl=1-T.MathUtils.smoothstep(d,.47,.94);
        const ray=.5+.5*Math.cos(Math.atan2(y-cy,(x-cx)*aspect)*37+k);
        const ejecta=d>1?ray*(1.65-d):0;
        relief[i]+=Math.min(1,radius/5)*(34*rim-55*bowl+9*ejecta+18*Math.exp(-42*d*d));
        shade[i]+=46*rim-28*bowl+56*ejecta;
      }
    }
  }
  for(let i=0;i<w*h;i++){
    const v=shade[i]+(lattice[i%lattice.length]-.5)*(moon?26:55), j=i*4;
    color[j]=v*(moon?.94:1.04);color[j+1]=v*(moon?.97:.91);color[j+2]=v*(moon?1.04:.79);color[j+3]=255;
    heights[j]=relief[i]+(lattice[i%lattice.length]-.5)*(moon?7:22);
  }
  return {map:pixels(color,w,h),normalMap:normalFromHeight(heights,w,moon?.006:.014,'Regolith',h)};
}
