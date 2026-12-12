// Periodic value noise. Power-of-two grids keep the fibres continuous across
// the edge of a tile. The same height field drives colour and microrelief.
const random = i => {
  let n=Math.imul(i^0x39a27b,0x45d9f3b);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967296;
};
const fade=t=>t*t*(3-2*t);
const byte=x=>Math.min(255,Math.max(0,x));
const fract=x=>x-Math.floor(x);
const edge=(d,w)=>Math.max(0,1-Math.abs(d)/w);
function noise(u,v,n,m=n){
  const x=u*n,y=v*m,i=Math.floor(x),j=Math.floor(y);
  const a=fade(x-i),b=fade(y-j);
  const left=i&(n-1), right=(i+1)&(n-1), top=(j&(m-1))*n, bottom=((j+1)&(m-1))*n;
  return (random(top+left)*(1-a)+random(top+right)*a)*(1-b)
    +(random(bottom+left)*(1-a)+random(bottom+right)*a)*b-.5;
}

export const dimensions={chitin:512,carapace:512,wood:512,foliage:512,elytra:512,lamella:1024,abyss:512,night:256};
export function organicTile(family,size,pigment,surface){
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,i=(y*size+x)*4;
    const grit=random(i)-.5;
    let value=220,red=0,blue=0,height=128,rough=200,metal=140,light=0;
    if(family==='night'){
      const id=(x>>3)+32*(y>>3), occupied=random(id);
      const pane=(x&7)>1&&(x&7)<7&&(y&7)>1&&(y&7)<6;
      value=pane?179:104; rough=pane?118:208;
      if(pane&&occupied>.79)light=42+158*random(id+201);
      else if(pane)light=1;
      height=pane?109:140;
    }else if(family==='lamella'){
      // Staggered interlocking shallow alloy plates with a burnished bevel.
      const row=x>>6, a=fract(v*8+row*.5)-.5;
      const d=fract(u*16)-.5;
      const gap=Math.min(.5-Math.abs(d),2*(.5-Math.abs(a)),.81-Math.abs(a)-Math.abs(d)*.8);
      const seam=edge(gap,.036), lip=edge(gap-.057,.029);
      const brush=noise(u,v,16,512);
      value=230+19*brush+9*grit-71*seam+27*lip-23*a*a+14*d;
      height=131-39*seam+13*lip-43*a*a+19*d;
      rough=192+43*brush+51*seam-59*lip;metal=231-95*seam;blue=7;
    }else{
      const cloud=noise(u,v,4)+.48*noise(u,v,8)+.22*noise(u,v,16);
      const warp=v+.082*cloud+.009*noise(u,v,32);
      const fibre=noise(u,warp,8,128), grain=noise(u,warp,32,256);
      if(family==='chitin'){
        // A mottled mantle with closely spaced muscle fibres and star-like pores.
        const cell=noise(u,warp,64,128);
        const pore=edge(cell-.38,.08), spot=Math.max(0,noise(u,v,16)-.22);
        const wrinkle=edge(fract(warp*42+1.4*cloud)-.5,.16);
        value=206+77*cloud+42*fibre+24*cell-68*spot-24*wrinkle;
        red=34*cloud;blue=21-36*cloud;
        height=132+27*fibre+18*grain-14*wrinkle-28*pore;
        rough=146+64*cell+53*wrinkle;metal=96;light=460*spot*pore;
      }else if(family==='carapace'){
        // Overlapping scorched scutes, with embers down inside the fissures.
        const row=warp*10+.45*cloud;
        const arc=fract(11*u+.35*cloud+.41*Math.cos(Math.PI*row));
        const seam=edge(arc-.5,.067), rim=edge(arc-.61,.063);
        const ember=Math.max(0,noise(u,v,16)+.13);
        value=202+69*cloud+35*grain-86*seam+44*rim;
        height=125+21*grain+23*fibre-37*seam+13*rim;
        red=21;blue=-13;light=seam*ember*255;
        rough=157+52*seam+42*cloud;metal=187-85*seam;
      }else if(family==='wood'){
        const rings=fract(warp*16+noise(u,warp,4,16)*1.6);
        const cut=edge(rings-.84,.13), fissure=Math.max(0,fibre-.21);
        value=212+39*cloud+42*fibre+32*grain-51*cut-189*fissure;
        red=22;blue=-31-26*cut;metal=12;
        height=128-32*cut-190*fissure+56*grain;rough=215+55*fibre;
      }else if(family==='foliage'){
        const rib=Math.abs(fract(4*warp)-.5);
        const mid=edge(rib,.032);
        const branch=edge(fract(17*u-2.7*rib+.14*cloud)-.5,.061);
        const cells=noise(u,warp,64)+.5*noise(u,v,128);
        value=205+58*cloud+50*mid+36*branch+34*cells;
        red=19*mid+22*cloud;blue=-23;metal=15;
        height=118+69*mid+39*branch+31*cells;rough=185+53*cells;light=mid*19;
      }else if(family==='elytra'){
        const groove=noise(u,warp,4,64),pore=Math.max(0,noise(u,v,128)-.24);
        const band=Math.sin(6.283185*(warp*11+.45*cloud));
        value=216+47*cloud+47*groove+23*grain-201*pore;
        red=-16*band-21*cloud;blue=18*band+20;
        height=127+26*groove+17*grain+8*band-170*pore;
        rough=157+85*groove+66*cloud+182*pore;metal=178+63*band;
      }else{
        const dust=Math.max(0,grit-.48)*48;
        const filament=edge(fract(warp*6+cloud)-.5,.034);
        value=181+93*cloud+44*fibre+47*filament;
        blue=55;red=18-47*cloud;light=dust*226+filament*44;
        height=128+38*cloud+28*grain;rough=179+52*fibre;
      }
    }
    pigment[i]=byte(value+red);pigment[i+1]=byte(value);pigment[i+2]=byte(value+blue);pigment[i+3]=255;
    surface[i]=byte(height+grit*4);surface[i+1]=byte(rough);surface[i+2]=byte(metal);surface[i+3]=byte(light);
  }
}
