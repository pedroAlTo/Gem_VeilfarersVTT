import * as T from 'three';

// One RGBA decal sampled on both cheeks, with transparent lids and a radial iris.
export function leviathanEye() {
  const width=256, height=128, pixels=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=(x+.5)/width*2-1, v=(y+.5)/height*2-1;
    const lid=1-Math.pow(Math.abs(u),1.6)-Math.abs(v+.1*u)*1.25;
    const radius=Math.hypot(u*1.63,v), angle=Math.atan2(v,u*1.63);
    const fibres=.5+.5*Math.sin(71*angle+3*Math.sin(19*angle)+radius*16);
    const iris=Math.max(0,Math.min(1,(.74-radius)*18));
    const pupil=Math.min(1,Math.max(0,(Math.hypot(u*6,v*1.8)-.74)*12));
    const ring=Math.exp(-((radius-.68)**2)*1400);
    const glint=Math.exp(-((u+.155)**2+(v-.28)**2)*440);
    const i=4*(y*width+x);
    pixels[i]=Math.min(255,24+iris*pupil*(151+72*fibres)+42*ring+221*glint);
    pixels[i+1]=Math.min(255,31+iris*pupil*(76+83*fibres)+55*ring+218*glint);
    pixels[i+2]=Math.min(255,39+iris*pupil*(17+22*fibres)+36*ring+209*glint);
    pixels[i+3]=255*Math.max(0,Math.min(1,lid*17));
  }
  const t=new T.DataTexture(pixels,width,height);
  t.name='Void Leviathan · iris'; t.colorSpace=T.SRGBColorSpace;
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
  t.anisotropy=4;t.needsUpdate=true;
  return t;
}
