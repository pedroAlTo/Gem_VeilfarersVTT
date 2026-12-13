import { sceneBoundaries, headingYaw, layoutEncounter } from './layout.js';
import { arcSector, distanceLabel, flightPoses } from './formation.js';
import { BANDS, MODEL_TYPES, isProp, sideOf } from './encounter.js';
import { translate } from '../i18n.js';
// Drawn on the canvas, out of reach of the page's translation layer.
const say = text => translate(text) ?? text;
// Ships by side (v2.74): hostile red, allied cyan, neutral sand.
const SIDE_TONES = { hostile: '#ffa1ae', ally: '#8ff0f6', neutral: '#f0dfb2' };

// Top-down renders of the same meshes, framed at the same scale and facing +X.
const plans = {
  freighter: '/assets/space/vagrant-star-plan.webp',
  corvette: '/assets/space/crimson-skarrh-plan.webp',
  fighter: '/assets/space/fighter-plan.webp',
};
const SCENERY = { derelict: 1.38, planet: 1.9, star: 1.7, moon: 1.05, nebula: 3 };
const TONES = { beacon: '#e4d9ca', star: '#ffd27a', planet: '#9fc3ff', moon: '#c8c4cc', nebula: '#c59cff', belt: '#b9aeb4' };
const outlines = {
  fighter: [[1.185,0],[.63,-.24],[.4,-.4],[.35,-.43],[.075,-.56],[-.115,-.85],[-.024,-.97],[-.24,-.92],[-.42,-.42],[-1.18,-.37],[-.98,-.28],[-.98,-.1],[-.82,0],[-.98,.1],[-.98,.28],[-1.18,.37],[-.42,.42],[-.24,.92],[-.024,.97],[-.115,.85],[.075,.56],[.35,.43],[.4,.4],[.63,.24]],
  freighter: [[1.60,-.16],[1.01,-.35],[.79,-.54],[-.74,-.61],[-1.26,-.53],[-1.59,-.47],[-1.59,.47],[-1.26,.53],[-.74,.61],[.79,.54],[1.01,.35],[1.60,.16]],
  // Space debris left by a destroyed ship.
  wreck: [[.62,-.08],[.3,-.34],[.08,-.18],[-.22,-.42],[-.6,-.22],[-.78,.06],[-.44,.18],[-.3,.44],[.06,.3],[.24,.46],[.5,.2]],
  // Scene elements of the Keeper (v2.72): a destroyed ship, an asteroid, an asteroid field.
  derelict: [
    [[.91,-.6],[1.44,-.8],[2.44,-.67],[3.69,-.27],[2.44,-.08],[3.69,-.12],[2.44,.42],[1.18,.61],[.82,.29],[1.15,.04],[.72,-.21]],
    [[-.77,-.46],[-1.44,-1.2],[-1.72,-.8],[-3.4,-1.38],[-2.64,-.42],[-3.4,.15],[-1.75,.24],[-1.27,.83],[-.96,.36],[-1.13,.02],[-.75,-.09]],
    [[-.2,.3],[.08,.14],[.17,.43]], [[.14,-.6],[-.1,-.68],[.02,-.44]],
  ],
  hulk: [[1.3,-.2],[.4,-.5],[.1,-.32],[-.5,-.62],[-1.1,-.4],[-.9,-.05],[-1.2,.3],[-.6,.58],[-.1,.36],[.5,.48],[1.0,.12]],
  asteroid: [[.62,0],[.5,-.36],[.16,-.6],[-.24,-.54],[-.58,-.3],[-.66,.06],[-.48,.42],[-.1,.6],[.3,.52],[.56,.28]],
  field: [[[.28,0],[.18,-.2],[-.06,-.24],[-.24,-.08],[-.18,.18],[.06,.24]],[[.92,-.38],[.8,-.52],[.64,-.44],[.66,-.26],[.82,-.24]],
    [[-.6,-.5],[-.72,-.64],[-.9,-.56],[-.88,-.36],[-.7,-.34]],[[-.7,.52],[-.84,.4],[-.98,.5],[-.9,.68],[-.74,.68]],[[.5,.6],[.38,.48],[.24,.58],[.3,.76],[.46,.76]]],
  // Scenery (v2.73): round bodies, a cloud of gas.
  planet: Array.from({length:28},(_,i)=>[Math.cos(i*Math.PI/14)*1.8,Math.sin(i*Math.PI/14)*1.8]),
  star: Array.from({length:28},(_,i)=>[Math.cos(i*Math.PI/14)*1.6,Math.sin(i*Math.PI/14)*1.6]),
  moon: Array.from({length:20},(_,i)=>[Math.cos(i*Math.PI/10)*.95,Math.sin(i*Math.PI/10)*.95]),
  nebula: Array.from({length:24},(_,i)=>{const a=i*Math.PI/12,r=3.2+Math.sin(i*2.7)*.7+Math.cos(i*1.3)*.5;return [Math.cos(a)*r*1.3,Math.sin(a)*r];}),
  corvette: [[1.62,-.17],[.36,-.57],[-.68,-.75],[-1.34,-.51],[-1.18,-.18],[-1.31,0],[-1.18,.18],[-1.34,.51],[-.68,.75],[.36,.57],[1.62,.17],[.46,.29],[-.08,.42],[.34,.15],[.85,0],[.34,-.15],[-.08,-.42],[.46,-.29]],
};

export function createMap2D(root, onPick) {
  const canvas=document.createElement('canvas');
  root.prepend(canvas);
  const ctx=canvas.getContext('2d');
  let state=null, hits=[], closed=false;
  let zoom=1, panX=0, panY=0, drag=null, moved=false;
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const r=canvas.getBoundingClientRect();
    const x=e.clientX-r.left-r.width*.54, y=e.clientY-r.top-r.height*.46;
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?r.height:1);
    const next=Math.max(.04,Math.min(10,zoom*Math.exp(-pixels*.001)));
    panX=x-(x-panX)*next/zoom;
    panY=y-(y-panY)*next/zoom;
    zoom=next;
    draw();
  },{passive:false});
  canvas.onpointerdown=e=>{
    if(drag || ![0,2].includes(e.button))return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,panX,panY};
    moved=false;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!moved && Math.hypot(dx,dy)<5)return;
    moved=true;
    panX=drag.panX+dx;panY=drag.panY+dy;
    draw();
  };
  canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
  canvas.oncontextmenu=e=>e.preventDefault();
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
    const w=Math.max(root.clientWidth,1), h=Math.max(root.clientHeight,1), scale=zoom*Math.min(w/21,h/16);
    const dpr=Math.min(devicePixelRatio||1,1.6);
    canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const pos=p=>[w*.54+panX+(p[0]+3)*scale,h*.46+panY+(p[2]-1)*scale];
    // The range bands (at the scene's scale), named, around the ship whose weapons are shown: with a
    // weapon picked, its reach in green (amber too close); otherwise all its weapons, fainter. Each
    // zone covers only its mount's arc (a Turret: all around).
    const reach=state.reach, shooter=reach?.zones?.length ? (reach.from==='own'?own:points.get(reach.from)) : null;
    const zones=shooter?reach.zones:[], armed=!!reach?.armed, [cx,cy]=pos(shooter||center), limits=sceneBoundaries(n);
    const yaw=shooter ? flightPoses(n).get(reach.from)?.yaw ?? 0 : 0;
    for (const {bands:[low,high],mount} of zones) {
      const [a0,a1]=arcSector(mount,yaw) || [0,Math.PI*2];
      const outer=limits[high]*scale, inner=(low?limits[low-1]:0)*scale;
      ctx.save();ctx.fillStyle=armed?'#6ff0a412':'#6ff0a40d';ctx.beginPath();
      ctx.arc(cx,cy,outer,a0,a1);ctx.arc(cx,cy,inner,a1,a0,true);ctx.closePath();ctx.fill();
      // Closer than the minimum band: it fires with Disadvantage (amber).
      if(armed && low){ctx.fillStyle='#f2d27c10';ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,inner,a0,a1);ctx.closePath();ctx.fill();}
      if(a1-a0<Math.PI*2){ctx.strokeStyle=armed?'#6ff0a48c':'#6ff0a450';ctx.setLineDash([5,4]);for(const a of [a0,a1]){ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+Math.cos(a)*outer,cy+Math.sin(a)*outer);ctx.stroke();}}
      ctx.restore();
    }
    ctx.lineWidth=1;ctx.font='600 9px ui-monospace,monospace';ctx.textAlign='center';
    limits.forEach((r,i)=>{
      const inReach=zones.some(({bands})=>i>=bands[0] && i<=bands[1]), close=armed && !inReach && zones.some(({bands})=>i<bands[0]);
      ctx.strokeStyle=inReach?(armed?'#6ff0a48c':'#6ff0a460'):close?'#f2d27c70':'#a6a2c352';ctx.beginPath();ctx.arc(cx,cy,r*scale,0,Math.PI*2);ctx.stroke();
      if(state.labels!==false){ctx.fillStyle=inReach?'#6ff0a4':close?'#f2d27c':'#b9b2d6b8';ctx.fillText(BANDS[i].toUpperCase(),cx,cy+r*scale-3);}
    });
    ctx.textAlign='start';

    function marker(at,name,color,id,angle,kind,projected=false,size=1) {
      const [x,y]=pos(at), unit=Math.max(11,Math.min(34,scale))*size;
      if (kind==='belt') {
        // The asteroid belt: a broad ring of rock around its centre.
        const r=15*scale*size;
        ctx.save();ctx.strokeStyle=color+'55';ctx.lineWidth=Math.max(6,3*scale*size);ctx.setLineDash([2,7]);
        ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();ctx.restore();
        if(state.labels!==false){ctx.font='600 12px system-ui';ctx.fillStyle=color;ctx.fillText(name,x+6,y+r+14);}
        if(id) hits.push({x,y,id,angle,kind,unit,ring:r});
        return;
      }
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.strokeStyle=color;ctx.fillStyle=color+'44';
      const image=plan(kind);
      if (image?.complete && image.naturalWidth && !projected) {
        // The sprite includes exhaust and transparent padding; its origin is the physical ship's centre.
        const height=2.08*unit, width=height*image.naturalWidth/image.naturalHeight;
        ctx.drawImage(image,-width/2,-height/2,width,height);
      } else {
        const shape=outlines[kind] || [[.19,0],[0,.22],[-.19,0],[0,-.22]];
        // A field is several rocks: a list of outlines.
        for (const part of Array.isArray(shape[0][0]) ? shape : [shape]) {
          ctx.beginPath();
          part.forEach(([px,py],i)=>i?ctx.lineTo(px*unit,py*unit):ctx.moveTo(px*unit,py*unit));
          ctx.closePath();ctx.fill();ctx.stroke();
        }
      }
      ctx.restore();
      if(state.labels!==false) ctx.font='600 12px system-ui',ctx.fillStyle=color,ctx.fillText(name,x+9,y-(image?unit*(kind==='fighter'?1.04:.78):SCENERY[kind]?SCENERY[kind]*unit:12));
      if(id) hits.push({x,y,id,angle,kind,unit});
    }
    hits=[];
    const primary=points.get(n.contacts.find(c=>c.kind==='ship')?.id) || center;
    // A cloaked ship (stealth) is a faint outline on the 2D view as well.
    ctx.globalAlpha=n.stealth?.4:1;
    marker(own,ship.name,'#83edfa','own',-(n.pose?.yaw ?? headingYaw(own,primary,n.heading)),MODEL_TYPES[ship.model]?.fallback || 'freighter');
    for (const c of n.contacts) {
      const shipContact=c.kind==='ship';
      ctx.globalAlpha=c.stealth?.4:1;
      marker(points.get(c.id),c.name+' · '+distanceLabel(n,'own',c.id)+(c.locked?' · SENSOR LOCK':''),
        shipContact?SIDE_TONES[sideOf(c)]:TONES[c.kind]||'#b9aeb4',c.pinned?null:c.id,-(c.pose?.yaw ?? Math.PI+.22),shipContact?MODEL_TYPES[c.model]?.fallback || 'corvette':c.kind,false,isProp(c)&&Number.isFinite(c.size)?c.size:1);
    }
    ctx.globalAlpha=1;
    // The target of the attack being prepared: a ring and a line of fire, green in range, red out of it.
    const aimed=state.aimed, aimAt=aimed&&(aimed.id==='own'?own:points.get(aimed.id)), aimFrom=aimed&&(aimed.from==='own'?own:points.get(aimed.from));
    if (aimAt && aimFrom) {
      const tone=aimed.inRange===true?'#6ff0a4':aimed.inRange===false?'#ff6b7d':'#f2d27c', [tx,ty]=pos(aimAt), [fx,fy]=pos(aimFrom), r=Math.max(22,scale*1.6);
      ctx.save();ctx.strokeStyle=tone;ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(tx,ty,r,0,Math.PI*2);ctx.stroke();
      for (let i=0;i<4;i++){const a=i*Math.PI/2;ctx.beginPath();ctx.moveTo(tx+Math.cos(a)*(r+4),ty+Math.sin(a)*(r+4));ctx.lineTo(tx+Math.cos(a)*(r+12),ty+Math.sin(a)*(r+12));ctx.stroke();}
      ctx.setLineDash([7,5]);ctx.globalAlpha=.75;ctx.beginPath();ctx.moveTo(fx,fy);ctx.lineTo(tx,ty);ctx.stroke();
      if(state.labels!==false){ctx.setLineDash([]);ctx.globalAlpha=1;ctx.font='700 11px system-ui';ctx.fillStyle=tone;ctx.fillText(say(aimed.inRange===true?'◎ EN ALCANCE':aimed.inRange===false?(aimed.outOfArc?'✕ FUERA DE ARCO':'✕ FUERA DE ALCANCE'):'◎ OBJETIVO'),tx+r+6,ty+r);}
      ctx.restore();
    }
    if (ghost) {
      const [x,y]=pos(own),[gx,gy]=pos(ghost);
      ctx.strokeStyle='#75f1fb';ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(gx,gy);ctx.stroke();ctx.setLineDash([]);
      marker(ghost,(height>0?'+':'')+height+' km','#74d9e6',null,-headingYaw(ghost,center,state.arc),'freighter',true);
    }
  }

  canvas.onclick=e=>{
    if(moved)return;
    const r=canvas.getBoundingClientRect();
    for (const {x,y,id,angle,kind,unit,ring} of hits) {
      const dx=e.clientX-r.left-x, dy=e.clientY-r.top-y;
      const along=dx*Math.cos(angle)+dy*Math.sin(angle), across=dy*Math.cos(angle)-dx*Math.sin(angle);
      const [length,span]=kind==='derelict'?[3.69,1.38]:kind==='fighter'?[1.19,.98]:[1.64,.76];
      const hit=ring ? Math.abs(Math.hypot(dx,dy)-ring)<Math.max(10,unit*.6) :
        ['beacon','wreck','asteroid','field','hulk','planet','star','moon','nebula'].includes(kind) ? Math.hypot(dx,dy)<Math.max(28,(kind==='beacon'?0:SCENERY[kind]||1.1)*unit) : Math.abs(along)<Math.max(28,length*unit) && Math.abs(across)<Math.max(19,span*unit);
      if (hit) { onPick(id,e); return; }
    }
    // A click on empty space is reported too: it cancels an aim.
    onPick(null,e);
  };
  const observer=new ResizeObserver(draw);observer.observe(root);
  return {
    update(next) { state=next;draw(); }, camera() {},
    dispose() { closed=true;observer.disconnect();Object.values(images).forEach(image=>{image.onload=null;});canvas.remove(); },
  };
}
