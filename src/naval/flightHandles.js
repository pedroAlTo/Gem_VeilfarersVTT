import * as T from 'three';
import { bandAt, rangeKm } from './formation.js';
import { distance, LIMIT, worldPoint } from './pose.js';

const axes = {
  x: [new T.Vector3(1,0,0),'#ff8196','X'],
  y: [new T.Vector3(0,0,-1),'#6bffbd','Y'],
  z: [new T.Vector3(0,1,0),'#67c7ff','Z'],
  yaw: [null,'#ffd57b','↻'],
};
const clamp = value => Math.max(-LIMIT,Math.min(LIMIT,value));
const point = p => new T.Vector3(...worldPoint(p));
const bowPoint = (pose,length) => point(pose).add(new T.Vector3(
  length*Math.cos(pose.yaw),0,-length*Math.sin(pose.yaw)
));
const inset = (x,r,w) => Math.min(w-r,Math.max(r,x));
const fmt = n => Number(n.toFixed(2)).toLocaleString('es-ES');

// Axis shafts use the projected world basis. Keep the end caps in screen pixels
// so a miniature remains easy to manipulate at any zoom.
export function flightHandles(root,canvas,camera,ares) {
  const overlay = document.createElement('div');
  overlay.className='flight-controls';
  overlay.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2;user-select:none';
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('width','100%');svg.setAttribute('height','100%');
  svg.style.cssText='position:absolute;inset:0;overflow:visible;filter:drop-shadow(0 1px 3px #020512)';
  overlay.append(svg);
  function shape(tag,color,width) {
    const node=document.createElementNS(ns,tag);
    node.setAttribute('fill','none');node.setAttribute('stroke',color);node.setAttribute('stroke-width',width);
    svg.append(node);
    return node;
  }
  const route=shape('line','#a3fbff',2), ring=shape('ellipse','#fbd98bbd',1.4);
  ring.setAttribute('stroke-dasharray','5 4');
  const destination=shape('circle','#a3fbff',2);
  destination.setAttribute('r',7);
  const caps={};
  for (const [k,[,color,name]] of Object.entries(axes)) {
    const cap=document.createElement('span');
    cap.textContent=name;cap.dataset.flight=k;
    cap.title=k==='yaw'?'Girar alrededor del morro':k==='z'?'Z · Altura':'Mover en '+name;
    cap.style.cssText='position:absolute;transform:translate(-50%,-50%);border-radius:50%;background:#0b1528f7;text-align:center;width:26px;height:26px;box-sizing:border-box;font:700 '+(k==='yaw'?19:13)+'px/24px monospace;box-shadow:0 0 0 3px #080f1d99;pointer-events:auto;cursor:grab;touch-action:none;border:1.6px solid '+color+';color:'+color;
    overlay.append(cap);
    caps[k]={cap,shaft:k!=='yaw'?shape('line',color,2):null};
  }
  const info=document.createElement('output');
  info.className='flight-readout';
  info.style.cssText='position:absolute;transform:translate(-50%,-50%);border:1px solid #5ec3d4b8;border-radius:4px;padding:4px 8px;white-space:nowrap;color:#d4fcff;background:#091425f5;font:600 11px/1.3 ui-monospace,monospace;box-shadow:0 3px 12px #02062299';
  overlay.append(info);root.append(overlay);
  overlay.hidden=true;
  const ray = new T.Raycaster();
  function screen(v) {
    const p=v.clone().project(camera());
    return new T.Vector2((p.x+1)*canvas.clientWidth/2,(1-p.y)*canvas.clientHeight/2);
  }
  function pointer(e) {
    const r=canvas.getBoundingClientRect();
    return new T.Vector2((e.clientX-r.left)*canvas.clientWidth/r.width,(e.clientY-r.top)*canvas.clientHeight/r.height);
  }
  function cast(p) {
    ray.setFromCamera({x:p.x*2/canvas.clientWidth-1,y:1-p.y*2/canvas.clientHeight},camera());
    return ray;
  }
  function basis(pos) {
    const result={};
    for (const k of ['x','y','z']) {
      const axis=axes[k][0];
      const delta=screen(pos.clone().addScaledVector(axis,.1)).sub(screen(pos)).multiplyScalar(10);
      result[k]=delta;
    }
    const scale=Math.max(1,...Object.values(result).map(v=>v.length()));
    // At zenith Z vanishes in projection. Fan out its grip and keep a predictable vertical drag.
    if (result.z.length()<scale*.25) result.z.set(0,-scale);
    return { ...result, scale };
  }
  function planeHit(p,pose) {
    return cast(p).ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-pose.z),new T.Vector3());
  }
  // Measure against the ellipse drawn by the handle, even at grazing camera angles.
  function turnBearing(pointer, center, aspect) {
    const offset=pointer.clone().sub(center);
    if(offset.length()<16) return null;
    return Math.atan2(-offset.y/aspect,offset.x);
  }
  const rotationAspect=()=>Math.max(.28,Math.abs(camera().matrixWorld.elements[9]));

  function start(e,pose,mode,bow) {
    const start=pointer(e), pos=point(pose);
    const pivot=bowPoint(pose,bow);
    const center=screen(mode==='yaw'?pivot:pos), aspect=rotationAspect();
    const projected=basis(pivot);
    const direction=projected.x.cross(projected.y)>0?-1:1;
    return {mode,start,pose,bow,pivot,direction,base:basis(pos),origin:mode==='xy'?planeHit(start,pose):null,center,aspect,
      lastPointer:start,lastBearing:mode==='yaw'?turnBearing(start,center,aspect):null,turn:0};
  }
  function move(e,d) {
    const p=pointer(e), delta=p.clone().sub(d.start), {pose,mode,base}=d;
    if (!d.changed && delta.length()<4) return;
    const dest={...pose};
    if (mode==='xy') {
      const hit=planeHit(p,pose);
      if (!hit || !d.origin) return;
      dest.x=clamp(pose.x+hit.x-d.origin.x);
      dest.y=clamp(pose.y-hit.z+d.origin.z);
    } else if (mode==='yaw') {
      const bearing=turnBearing(p,d.center,d.aspect);
      const previous=d.lastBearing;
      const from=d.lastPointer.clone().sub(d.center);
      const segment=p.clone().sub(d.lastPointer);
      const closest=segment.lengthSq() ? T.MathUtils.clamp(-from.dot(segment)/segment.lengthSq(),0,1) : 0;
      const crossesCenter=from.addScaledVector(segment,closest).length()<16;
      d.lastPointer=p;
      d.lastBearing=bearing;
      if(bearing===null || previous===null || crossesCenter) return;
      const step=bearing-previous;
      d.turn+=Math.atan2(Math.sin(step),Math.cos(step));
      const yaw=pose.yaw+d.turn*d.direction;
      dest.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
      dest.x=d.pivot.x-d.bow*Math.cos(yaw);
      dest.y=-d.pivot.z-d.bow*Math.sin(yaw);
      if(Math.abs(dest.x)>LIMIT || Math.abs(dest.y)>LIMIT) return;
    } else {
      const vec=base[mode];
      dest[mode]=clamp(pose[mode]+delta.dot(vec)/Math.max(vec.lengthSq(),base.scale**2*.04));
    }
    return dest;
  }
  function line(l,a,b) {
    for(const [key,val] of [['x1',a.x],['y1',a.y],['x2',b.x],['y2',b.y]]) l.setAttribute(key,val);
  }
  function draw(entry,drag) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!entry || !w || !h) {overlay.hidden=true;return;}
    const pos=entry.object.position, c=screen(pos), basisNow=basis(pos);
    const active=drag?.changed;
    overlay.hidden=Math.abs(pos.clone().project(camera()).z)>1;
    overlay.dataset.ship=entry.id;
    overlay.dataset.moving=String(!!entry.motion);
    overlay.dataset.dragging=active ? drag.mode : '';
    overlay.dataset.center=c.toArray().join(',');
    const bow=drag?.mode==='yaw'?drag.center:screen(bowPoint(entry.pending||entry.pose,entry.bow));
    const r=Math.min(88,Math.max(58,w*.15));
    const ry=r*rotationAspect();
    for(const [k,v] of Object.entries({cx:bow.x,cy:bow.y,rx:r,ry})) ring.setAttribute(k,v);
    ring.style.display=active && drag.mode!=='yaw'?'none':'';
    const used=[];
    for(const [k,{cap,shaft}] of Object.entries(caps)) {
      cap.hidden=!!active;
      if (shaft) shaft.style.display=active?'none':'';
      if (active) continue;
      let dir=k==='yaw'?new T.Vector2(.707*r,.707*ry):basisNow[k].clone().setLength(r+12);
      if (used.some(v=>v.distanceTo(dir)<38)) dir.rotateAround(new T.Vector2(),-.65);
      used.push(dir);
      const end=dir.clone().add(k==='yaw'?bow:c);
      end.x=inset(end.x,16,w);end.y=inset(end.y,16,h);
      if (shaft) line(shaft,c.clone().lerp(end,.26),end);
      cap.style.left=end.x+'px';cap.style.top=end.y+'px';
    }
    const travel=active && drag.mode!=='yaw';
    const end=travel?screen(point(drag.changed)):c;
    // In a top-down view the two ends of a vertical move project to one pixel.
    const vertical=travel && drag.mode==='z' && end.distanceTo(c)<3;
    if(vertical) end.y-=basisNow.scale*(drag.changed.z-drag.pose.z);
    route.setAttribute('stroke-dasharray',vertical?'4 3':'none');
    route.style.display=travel?'':'none';
    destination.style.display=travel?'':'none';
    if (travel) {
      line(route,c,end);
      destination.setAttribute('cx',end.x);
      destination.setAttribute('cy',end.y);
    }
    const pose=drag?.changed||entry.pending||entry.pose;
    const length=travel ? distance(drag.pose,pose) : 0;
    const km=rangeKm(length,ares);
    const label=travel ? '≈ '+(km<1?fmt(km*1000)+' m':fmt(km)+' km')+' · '+bandAt(length,ares) :
      'Z '+fmt(pose.z)+' u · '+Math.round((pose.yaw*180/Math.PI+360)%360)%360+'°';
    info.textContent=label+(travel && drag.mode==='z' ? ' · Z '+fmt(pose.z) : '');
    const mid=c.clone().lerp(end,.5);
    info.style.left=inset(mid.x,info.offsetWidth/2+5,w)+'px';
    const below=ry+34;
    info.style.top=inset(mid.y+(travel?-16:c.y+below>h*.75?-below:below),16,h)+'px';
  }
  return {draw,cast,pointer,screen,start,move,dispose(){overlay.remove();}};
}
