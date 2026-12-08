import * as T from 'three';
import { angleDelta, distance, worldPoint } from './pose.js';
import { flightHandles } from './flightHandles.js';
import { createShields } from './shields.js';

export function createFlightView({root,canvas,scene,camera,invalidate,onPick,onDrop,ares=false}) {
  const handles=flightHandles(root,canvas,camera,ares);
  const ships=new Map(), shields=createShields();
  const originMaterial=new T.MeshBasicMaterial({color:0x9feafa,transparent:true,opacity:.26,depthWrite:false});
  const listeners=new AbortController();
  let selected=null, drag=null, enabled=true, press=null;
  const at=(obj,pose)=>{obj.position.fromArray(worldPoint(pose));obj.rotation.y=pose.yaw;};

  const samePose=(a,b)=>distance(a,b)<=1e-6 && Math.abs(angleDelta(a.yaw,b.yaw))<=1e-6;

  function sync(items,movable) {
    for(const [id,e] of ships) if(!items.some(x=>x.id===id && x.object===e.object)) {
      if(drag?.entry===e) cancel();
      scene.remove(e.bubble);ships.delete(id);
    }
    for(const item of items) {
      const {id,object,pose}=item;
      let e=ships.get(id);
      if(!e) {
        const bubble=shields.make(item.scale);
        scene.add(bubble);
        e={id,object,bubble,pose,plume:object.getObjectByName('plume')};
        ships.set(id,e);at(object,pose);
        if(e.plume) e.plume.visible=false;
      }
      e.canMove=movable.includes(id);
      e.beacon=item.beacon;
      e.canSelect=item.canSelect!==false;
      shields.paint(e.bubble,item);
      const changed=!samePose(e.pose,pose);
      const confirmed=e.pending && samePose(e.pending,pose);
      if(e.pending && (confirmed || changed || e.seq!==item.seq || !e.canMove)) {
        e.pending=null;
        if(!changed) at(object,pose);
      }
      if(drag?.entry===e && (!e.canMove || changed || e.seq!==item.seq)) cancel();
      e.seq=item.seq;
      if(confirmed) {
        at(object,pose);
        e.pose=pose;
      } else if(changed) {
        const length=object.position.distanceTo(new T.Vector3(...worldPoint(pose)));
        e.motion={lastFrame:null,elapsed:0,from:object.position.clone(),to:new T.Vector3(...worldPoint(pose)),
          yaw:object.rotation.y,turn:angleDelta(object.rotation.y,pose.yaw),thrust:length>.001,
          duration:length>.001?Math.min(1900,520+length*115):320};
        e.pose=pose;
      }
    }
    if(!ships.get(selected)?.canMove) selected=null;
    invalidate();
  }
  function tick(now=performance.now()) {
    camera().updateMatrixWorld();
    for(const e of ships.values()) {
      const {motion,object,bubble,plume}=e;
      if(motion) {
        // Start on the first presented frame, even after a slow snapshot or a
        // shader compile. An inactive tab must not skip the entire departure.
        motion.elapsed += Math.min(100, now-(motion.lastFrame ?? now));
        motion.lastFrame = now;
        const t=Math.min(1,motion.elapsed/motion.duration), s=t*t*(3-2*t);
        object.position.lerpVectors(motion.from,motion.to,s);
        object.rotation.y=motion.yaw+motion.turn*s;
        if(plume) {
          plume.visible=motion.thrust && t<1;
          // Extend the exhaust behind the engine without moving its attachment point.
          const k=1+Math.sin(Math.PI*t)*(.95+.09*Math.sin(t*53));
          if(!plume.geometry.boundingBox) plume.geometry.computeBoundingBox();
          plume.scale.x=k;plume.position.x=plume.geometry.boundingBox.max.x*(1-k);
        }
        if(t===1){at(object,e.pose);e.motion=null;}
        else invalidate();
      }
      bubble.visible=enabled && !e.beacon;
      bubble.position.copy(object.position);
      bubble.quaternion.copy(object.quaternion);
      if (drag?.entry===e && drag.changed) at(bubble,drag.changed);
    }
    if(drag?.mode==='yaw' && drag.changed) drag.shown=drag.changed;
    handles.draw(enabled?ships.get(selected):null,drag);
  }
  function hit(e) {
    const p=handles.pointer(e), ray=handles.cast(p);
    const roots=new Map([...ships.values()].map(s=>[s.object,s]));
    for(const h of ray.intersectObjects([...roots.keys()],true)) {
      if(h.object.name==='plume') continue;
      let node=h.object;
      while(node && !roots.has(node)) node=node.parent;
      if(node) return roots.get(node);
    }
    // A small minimum hit area for distant miniatures.
    let nearest, limit=17;
    for(const entry of ships.values()) {
      if(Math.abs(entry.object.position.clone().project(camera()).z)>1) continue;
      const d=handles.screen(entry.object.position).distanceTo(p);
      if(d<limit){nearest=entry;limit=d;}
    }
    return nearest;
  }
  function stop(e){e.stopImmediatePropagation();e.preventDefault();}
  function pressShip(e) {
    if(!enabled || e.button!==0) return;
    if(drag){stop(e);return;}
    const mode=e.target.dataset.flight;
    if(e.target!==canvas && !mode) return;
    const entry=mode?ships.get(selected):hit(e);
    press=null;
    if(!entry) {selected=null;invalidate();return;}
    if(!entry.canMove){
      selected=null;press={entry,p:handles.pointer(e)};invalidate();return;
    }
    stop(e);selected=entry.id;invalidate();
    if(entry.motion || entry.pending) return;
    drag={entry,pointerId:e.pointerId,...handles.start(e,entry.pose,mode||'xy')};
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor='grabbing';
  }
  function move(e) {
    if(!drag || drag.pointerId!==e.pointerId) return;
    stop(e);
    const pose=handles.move(e,drag);
    if(!pose) return;
    if(!drag.changed) {
      const body=drag.entry.object;
      drag.preview=body.clone();
      if(drag.mode==='yaw') {
        // Keep the ship as the reference and show only the proposed heading as a ghost.
        drag.preview.traverse(part=>{if(part.isMesh) part.material=originMaterial;});
        scene.add(drag.preview);
      } else {
        drag.silhouette=body.clone();
        drag.silhouette.traverse(part=>{if(part.isMesh) part.material=originMaterial;});
        scene.add(drag.silhouette,drag.preview);
        body.visible=false;
      }
    }
    drag.changed=pose;at(drag.preview,pose);invalidate();
  }
  function cancel() {
    press=null;
    if(!drag)return;
    const d=drag;drag=null;
    if(d.preview) scene.remove(d.preview);
    if(d.silhouette) scene.remove(d.silhouette);
    d.entry.object.visible=true;
    canvas.style.cursor='';
    if(canvas.hasPointerCapture(d.pointerId))canvas.releasePointerCapture(d.pointerId);
    invalidate();
  }
  async function up(e) {
    if(!drag) {
      if(press && press.p.distanceTo(handles.pointer(e))<5 && press.entry.canSelect) onPick(press.entry.id);
      press=null;return;
    }
    if(drag.pointerId!==e.pointerId)return;
    stop(e);
    const {entry,pose}=drag;
    const changed=drag.mode==='yaw'?drag.shown:drag.changed;
    cancel();
    if(changed) {
      if(samePose(pose,changed)) return;
      // Preserve the last drag frame until the server confirms the drop.
      entry.pending=changed;
      at(entry.object,changed);
      try {
        if(await onDrop(entry.id,changed)!==false) return;
      } catch {
        // A rejected drop returns to the last authoritative pose.
      }
      if(entry.pending===changed) {
        entry.pending=null;
        at(entry.object,entry.pose);
        invalidate();
      }
    } else if(entry.canSelect) onPick(entry.id);
  }
  const opts={capture:true,signal:listeners.signal};
  root.addEventListener('pointerdown',pressShip,opts);
  root.addEventListener('pointermove',move,opts);
  root.addEventListener('pointerup',up,opts);
  for(const name of ['pointercancel','lostpointercapture']) root.addEventListener(name,e=>{
    if(drag?.pointerId===e.pointerId)cancel();
  },opts);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape' && (drag||selected)){stop(e);cancel();selected=null;invalidate();}
  },opts);
  window.addEventListener('blur',cancel,opts);
  return {sync,tick,cancel,
    get selected(){return selected;},
    get dragging(){return !!drag?.changed;},
    setEnabled(flag){cancel();enabled=flag;invalidate();},
    dispose(){
      listeners.abort();cancel();handles.dispose();
      for(const e of ships.values())scene.remove(e.bubble);
      ships.clear();shields.dispose();originMaterial.dispose();
    }
  };
}
