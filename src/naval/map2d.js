import { boundaries, headingYaw, layoutEncounter } from './layout.js';
import { bandLabel } from './encounter.js';

// Top-down renders of the same meshes, framed at the same scale and facing +X.
const plans = {
  freighter: '/assets/space/vagrant-star-plan.webp',
  corvette: '/assets/space/crimson-skarrh-plan.webp',
  fighter: '/assets/space/fighter-plan.webp',
};
const outlines = {
  fighter: [[1.185,0],[.63,-.24],[.4,-.4],[.35,-.43],[.075,-.56],[-.115,-.85],[-.024,-.97],[-.24,-.92],[-.42,-.42],[-1.18,-.37],[-.98,-.28],[-.98,-.1],[-.82,0],[-.98,.1],[-.98,.28],[-1.18,.37],[-.42,.42],[-.24,.92],[-.024,.97],[-.115,.85],[.075,.56],[.35,.43],[.4,.4],[.63,.24]],
  freighter: [[1.60,-.16],[1.01,-.35],[.79,-.54],[-.74,-.61],[-1.26,-.53],[-1.59,-.47],[-1.59,.47],[-1.26,.53],[-.74,.61],[.79,.54],[1.01,.35],[1.60,.16]],
  // Space debris left by a destroyed ship.
  wreck: [[.62,-.08],[.3,-.34],[.08,-.18],[-.22,-.42],[-.6,-.22],[-.78,.06],[-.44,.18],[-.3,.44],[.06,.3],[.24,.46],[.5,.2]],
  corvette: [[1.62,-.17],[.36,-.57],[-.68,-.75],[-1.34,-.51],[-1.18,-.18],[-1.31,0],[-1.18,.18],[-1.34,.51],[-.68,.75],[.36,.57],[1.62,.17],[.46,.29],[-.08,.42],[.34,.15],[.85,0],[.34,-.15],[-.08,-.42],[.46,-.29]],
};

export function createMap2D(root, onPick) {
  const canvas=document.createElement('canvas');
  root.prepend(canvas);
  const ctx=canvas.getContext('2d');
  let state=null, hits=[], closed=false;
  const images={};
  function plan(kind) {
    if (!plans[kind] || images[kind]) return images[kind];
    const image=new Image();
    images[kind]=image;
    image.onload=()=>{ if(!closed) draw(); };
    image.src=plans[kind];
    return image;
  }

  function draw() {
    if (!ctx || !state || closed) return;
    const {n,ship,target,move,height,preview}=state;
    const {points,center,own,ghost}=layoutEncounter(n,target,move,height,preview);
    const w=Math.max(root.clientWidth,1), h=Math.max(root.clientHeight,1), scale=Math.min(w/21,h/16);
    const dpr=Math.min(devicePixelRatio||1,1.6);
    canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const pos=p=>[w*.54+(p[0]+3)*scale,h*.46+(p[2]-1)*scale];
    const [cx,cy]=pos(center);
    ctx.lineWidth=1;ctx.strokeStyle='#a6a2c352';
    for (const r of boundaries) { ctx.beginPath();ctx.arc(cx,cy,r*scale,0,Math.PI*2);ctx.stroke(); }

    function marker(at,name,color,id,angle,kind,projected=false) {
      const [x,y]=pos(at), unit=Math.max(11,Math.min(34,scale));
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.strokeStyle=color;ctx.fillStyle=color+'44';
      const image=plan(kind);
      if (image?.complete && image.naturalWidth && !projected) {
        // The sprite includes exhaust and transparent padding; its origin is the physical ship's centre.
        const height=2.08*unit, width=height*image.naturalWidth/image.naturalHeight;
        ctx.drawImage(image,-width/2,-height/2,width,height);
      } else {
        const shape=outlines[kind] || [[.19,0],[0,.22],[-.19,0],[0,-.22]];
        ctx.beginPath();
        shape.forEach(([px,py],i)=>i?ctx.lineTo(px*unit,py*unit):ctx.moveTo(px*unit,py*unit));
        ctx.closePath();ctx.fill();ctx.stroke();
      }
      ctx.restore();
      ctx.font='600 12px system-ui';ctx.fillStyle=color;ctx.fillText(name,x+9,y-(image?unit*(kind==='fighter'?1.04:.78):12));
      if(id) hits.push({x,y,id,angle,kind,unit});
    }
    hits=[];
    const primary=points.get(n.contacts.find(c=>c.kind==='ship')?.id) || center;
    marker(own,ship.name,'#83edfa',null,-(n.pose?.yaw ?? headingYaw(own,primary,n.heading)),'freighter');
    for (const c of n.contacts) {
      const shipContact=c.kind==='ship';
      marker(points.get(c.id),c.name+' · '+bandLabel(c.band)+(c.locked?' · SENSOR LOCK':''),
        shipContact?'#ffa1ae':c.kind==='wreck'?'#b9aeb4':'#e4d9ca',c.id,-(c.pose?.yaw ?? Math.PI+.22),shipContact?c.model || 'corvette':c.kind);
    }
    if (ghost) {
      const [x,y]=pos(own),[gx,gy]=pos(ghost);
      ctx.strokeStyle='#75f1fb';ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(gx,gy);ctx.stroke();ctx.setLineDash([]);
      marker(ghost,(height>0?'+':'')+height+' km','#74d9e6',null,-headingYaw(ghost,center,state.arc),'freighter',true);
    }
  }

  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect();
    for (const {x,y,id,angle,kind,unit} of hits) {
      const dx=e.clientX-r.left-x, dy=e.clientY-r.top-y;
      const along=dx*Math.cos(angle)+dy*Math.sin(angle), across=dy*Math.cos(angle)-dx*Math.sin(angle);
      const [length,span]=kind==='fighter'?[1.19,.98]:[1.64,.76];
      const hit=kind==='beacon' || kind==='wreck' ? Math.hypot(dx,dy)<28 : Math.abs(along)<Math.max(28,length*unit) && Math.abs(across)<Math.max(19,span*unit);
      if (hit) { onPick(id,e); break; }
    }
  };
  const observer=new ResizeObserver(draw);observer.observe(root);
  return {
    update(next) { state=next;draw(); }, camera() {},
    dispose() { closed=true;observer.disconnect();Object.values(images).forEach(image=>{image.onload=null;});canvas.remove(); },
  };
}
