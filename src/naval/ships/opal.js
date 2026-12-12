// Polarised layers of nacre. All harmonics wrap over the tile boundaries.
// Colour, ridge height, gloss and luminous filaments share one flow field.
export const opalSize = 1024;
export function opalTile(pigment, surface) {
  const size=opalSize, tau=2*Math.PI;
  const byte=v=>Math.min(255,Math.max(0,Math.round(v)));
  const wave=new Float32Array(size);
  for(let i=0;i<size;i++)wave[i]=Math.sin(i*tau/size);
  const sin=i=>wave[i & (size-1)];
  for(let y=0;y<size;y++){
    const wash=sin(3*y), shift=sin(y)*58;
    for(let x=0;x<size;x++){
      const i=4*(x+y*size);
      const tide=sin(2*x+shift)+.32*sin(5*x+2*y)+.13*sin(11*x-4*y);
      const flow=5*y+142*tide+21*sin(7*x+y);
      const band=sin(flow+90*sin(2*y-x));
      const thread=sin(3*flow+72*wash);
      const ribbon=Math.max(0,1-Math.abs(thread)*7);
      const glint=Math.max(0,1-Math.abs(sin(12*flow+59*band))*4);
      const facet=sin(4*x-7*y+85*tide)*.5+.5;
      const silk=sin(39*flow+173*facet);
      const base=202+23*band+13*facet+4*silk+18*ribbon;
      pigment[i]=byte(base+26*tide-16);
      pigment[i+1]=byte(base-18*tide+4);
      pigment[i+2]=byte(base+32);
      pigment[i+3]=255;
      surface[i]=byte(128+17*band+3*silk+10*ribbon+5*glint);
      surface[i+1]=byte(173+48*band-33*glint);
      surface[i+2]=byte(154+57*facet);
      surface[i+3]=byte(8+12*facet+125*ribbon*facet+55*glint*(1-facet));
    }
  }
}
