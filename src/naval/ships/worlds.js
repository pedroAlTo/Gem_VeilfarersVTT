import * as T from 'three';
import { terrain, noise, pixels } from './regolith.js';
import { normalFromHeight } from './normalMaps.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=T.MathUtils.smoothstep;
function mix(color,a,b,t){
  const k=clamp(t);
  for(let j=0;j<3;j++)color[j]=a[j]+k*(b[j]-a[j]);
}

export function worldMaps(kind) {
  const w=768,h=w/2;
  const color=new Uint8ClampedArray(w*h*4), heights=new Uint8ClampedArray(w*h*4);
  const clouds=kind==='ocean'?new Uint8ClampedArray(w*h*4):null;
  const fire=kind==='lava'?new Uint8ClampedArray(w*h*4):null;
  const c=[0,0,0];
  for(let j=0;j<h;j++){
    const lat=Math.PI*((j+.5)/h-.5),r=Math.cos(lat), y=Math.sin(lat);
    for(let i=0;i<w;i++){
      const a=i/w*2*Math.PI,x=r*Math.cos(a),z=r*Math.sin(a),k=4*(j*w+i);
      const continental=terrain(x,y,z,2.2,15,7);
      const detail=terrain(x,y,z,17,29,4);
      const ridge=Math.abs(detail-.5);
      let elevation=continental*.48+ridge*.7;
      if(kind==='gas'){
        const wave=terrain(x,y,z,4.7,4,5);
        // Curl the wind bands around a large anticyclone.
        const u=(x-.61)*3, v=(y+.24)*7;
        const d=Math.hypot(u,v), storm=z<0?Math.exp(-d*d):0;
        const wind=y+.057*(wave-.5)+.016*(detail-.5)+storm*(u*.13-v*.07);
        const bands=.48+.19*Math.sin(30*wind)+.13*Math.sin(65*wind+2*wave)+.11*Math.sin(142*wind)+.09*Math.sin(367*wind)+.09*detail;
        mix(c,[68,49,61],[255,222,174],bands);
        mix(c,c,[227,115,55],storm*(.8+.23*Math.sin(d*23+wave*5)));
      }else if(kind==='ocean'){
        const land=continental+.09*(detail-.5);
        if(land>.535){
          mix(c,[32,84,64],[185,160,103],(land-.53)*5+ridge*2);
          mix(c,c,[230,230,210],smooth(land+ridge*.36,.76,.84));
        }else{
          mix(c,[4,17,48],[17,93,145],smooth(land,.23,.54));
          mix(c,c,[48,194,182],smooth(land,.503,.537));
          elevation=.17;
        }
        mix(c,c,[224,237,251],smooth(Math.abs(y)+.14*(detail-.5),.91,.99));
        const water=terrain(x+detail*.07,y*1.65,z+detail*.05,3.8,37);
        clouds[k]=235;clouds[k+1]=244;clouds[k+2]=255;
        clouds[k+3]=221*smooth(water,.49,.73);
      }else if(kind==='lava'){
        const crack=Math.abs(terrain(x,y,z,3.8,6)-.48+ridge*.087);
        const heat=.58*Math.exp(-crack*39)+.74*Math.exp(-crack*195);
        mix(c,[15,12,22],[106,78,67],detail+continental*.31-.24);
        fire[k]=310*heat;fire[k+1]=142*heat**1.8;fire[k+2]=36*heat**3;fire[k+3]=255;
        elevation-=.19*heat;
      }else if(kind==='ice'){
        const fault=Math.abs(terrain(x,y,z,5,21)-.485);
        mix(c,[24,69,105],[222,248,255],continental*1.5+ridge-.17);
        mix(c,c,[29,111,161],.86*Math.exp(-fault*73));
        elevation+=Math.min(.18,4*fault);
      }else if(kind==='desert'){
        const sand=.5+.5*Math.sin(170*y+44*continental+3*detail);
        mix(c,[100,37,29],[247,190,115],continental*1.7-.41+ridge+.09*sand);
        elevation+=sand*.043;
      }else{
        mix(c,[43,35,41],[199,177,142],continental*1.42+detail*.55-.49);
        mix(c,c,[101,74,63],.57*Math.exp(-ridge*22));
      }
      color[k]=c[0];color[k+1]=c[1];color[k+2]=c[2];color[k+3]=255;
      heights[k]=255*elevation;
    }
  }
  return {map:pixels(color,w,h), normalMap:kind==='gas'?null:normalFromHeight(heights,w,.006,kind,h),
    clouds:clouds&&pixels(clouds,w,h),glow:fire&&pixels(fire,w,h)};
}

export function photosphere(hot,cool){
  const w=768,h=w/2, data=new Uint8ClampedArray(w*h*4);
  for(let j=0;j<h;j++){
    const lat=Math.PI*((j+.5)/h-.5),r=Math.cos(lat), y=Math.sin(lat);
    for(let i=0;i<w;i++){
      const a=i/w*2*Math.PI,x=r*Math.cos(a),z=r*Math.sin(a),k=4*(j*w+i);
      const eddy=terrain(x,y,z,5,3);
      const cells=terrain(x+eddy*.068,y+eddy*.035,z,42,6,3);
      const lane=Math.abs(terrain(x,y,z,14,7,4)-.45);
      const spot=smooth(eddy+lane*.18,.752,.842);
      const glow=clamp((cells-.28)*1.5+.37*Math.exp(-lane*14)+.46*(eddy-.5));
      const value=(1-.84*spot)*(.72+.28*noise(x*185,y*185,z*185)+glow*.23);
      for(let d=0;d<3;d++)data[k+d]=value*(cool[d]+(hot[d]-cool[d])*glow);
      data[k+3]=255;
    }
  }
  return pixels(data,w,h);
}
