// The dorsal projection straddles the wrap at Z=0. Mirror both the pattern
// and its height field about this line before deriving the surface normals.
export const inlaySize = 1024;
const tau=Math.PI*2;
const byte=x=>Math.min(255,Math.max(0,x));

function pen(mask) {
  const size=inlaySize;
  return (radius,...path)=>{
    for(let k=1;k<path.length;k++){
      const [x,y]=path[k-1], dx=path[k][0]-x, dy=path[k][1]-y;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)));
      for(let n=0;n<=steps;n++){
        const u=x+dx*n/steps-.5, v=y+dy*n/steps-.5;
        for(let j=Math.max(0,Math.floor(v-radius));j<=v+radius+1 && j<size/2;j++){
          for(let i=Math.floor(u-radius);i<=u+radius+1;i++){
            const opacity=radius+.5-Math.sqrt((i-u)**2+(j-v)**2);
            const index=j*size+(i & (size-1));
            mask[index]=Math.max(mask[index],byte(255*opacity));
          }
        }
      }
    }
  };
}

function solari(cut,foil){
  // Gold rules, sunbursts and opposed scrolls on porcelain enamel.
  for(const [x,y,w] of [[180,94,152],[718,275,195],[435,448,118]]){
    cut(1.35,[0,y+11],[1024,y+11]);
    for(const s of [-1,1]){
      foil(2,[x+s*w,y],[x+s*46,y],[x+s*21,y-17]);
      foil(1,[x+s*(w-20),y+5],[x+s*44,y+5],[x+s*21,y-12]);
      const arc=(cx,cy,r,turns,falloff)=>Array.from({length:65},(_,i)=>{
        const t=i/64, a=t*tau*turns, d=r*(1-falloff*t);
        return [x+s*(cx+d*Math.sin(a)),y+cy+d*Math.cos(a)];
      });
      foil(1.6,...arc(0,-18,19,.5,0));
      foil(3,...arc(0,-18,7,.5,0));
      foil(1.5,...arc(83,-21,21,1.58,.89));
      foil(1,[x+s*48,y],[x+s*75,y-4],[x+s*126,y-29],[x+s*109,y-11],[x+s*75,y-4]);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/6;
        foil(1,[x+s*21*Math.sin(a),y-18-21*Math.cos(a)],
          [x+s*30*Math.sin(a+.09),y-18-30*Math.cos(a+.09)],
          [x+s*42*Math.sin(a),y-18-42*Math.cos(a)]);
      }
      cut(1.25,[x+s*w,y+11],[x+s*(w+23),y+34],[x+s*(w+23),y+115],[x+s*(w+2),y+136]);
    }
  }
  for(const [x,y] of [[430,21],[70,206],[857,374]]){
    cut(1.6,[x,y],[x+240,y],[x+268,y+29],[x+239,y+54],[x+84,y+54],[x,y]);
    foil(1,[x+42,y+9],[x+234,y+9],[x+253,y+29],[x+219,y+29]);
    for(let i=0;i<8;i++) cut(2,[x+95+i*15,y+25],[x+110+i*15,y+42]);
  }
}

function ailurean(cut,foil){
  // Swept blade joints and staggered banks of cooling slits.
  for(const [x,y,width] of [[34,20,516],[482,162,352],[-123,302,534],[655,452,259]]){
    const nose=x+width, rear=x-83;
    cut(2,[rear,y+44],[x+44,y-8],[nose-118,y-8],[nose,y+42],[nose-70,y+87],[x+100,y+87],[rear,y+44]);
    cut(1,[rear+24,y+44],[x+46,y],[nose-121,y],[nose-14,y+42]);
    foil(2.4,[x+50,y],[x+122,y],[x+205,y+33],[nose-51,y+33],[nose-26,y+43]);
    foil(1,[x+160,y+26],[x+204,y+43],[nose-96,y+43]);
    for(let i=0;i<7;i++){
      const u=x+i*15;
      cut(4,[u,y+33],[u+18,y+58]);
      foil(1,[u+6,y+33],[u+21,y+54]);
    }
    for(let i=0;i<3;i++){
      const u=nose-95-i*14;
      foil(2,[u,y+58],[u-17,y+73]);
    }
  }
}

export function inlayTile(family,pigment,surface){
  const n=inlaySize, noble=family==='solari';
  const recess=new Uint8Array(n*n/2), inlay=new Uint8Array(recess.length);
  (noble?solari:ailurean)(pen(recess),pen(inlay));
  for(let y=0;y<n/2;y++){
    const grain=Math.sin(y*12.23)*.5+Math.cos(y*2.7)*.5;
    for(let x=0;x<n;x++){
      const k=x+y*n, i=4*k, hash=Math.imul(k+697,1597334677);
      const grit=((hash^(hash>>>13))&255)/255-.5;
      const seam=recess[k]/255, foil=inlay[k]/255;
      const brush=grain+grit*.72+Math.sin(y*2.8+Math.sin(x*tau/128))*.44;
      const cloud=Math.sin(x*tau/256+y*.034)*Math.cos(y*.079-x*tau/512);
      const tone=(noble?242:213)+brush*(noble?3:12)+cloud*(noble?5:21)-seam*137;
      pigment[i]=byte(tone+(noble?3:12));
      pigment[i+1]=byte(tone);
      pigment[i+2]=byte(tone+(noble?0:cloud*18-10));
      pigment[i+3]=255*foil;
      surface[i]=byte(140+brush*(noble?1:3)-seam*90+foil*37);
      surface[i+1]=byte((noble?190:206)+brush*20+cloud*16+seam*49-foil*78);
      surface[i+2]=byte((noble?109:224)-seam*77+foil*133);
      surface[i+3]=0;
    }
    for(const map of [pigment,surface])map.copyWithin((n-1-y)*n*4,y*n*4,(y+1)*n*4);
  }
}
