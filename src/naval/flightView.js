import * as T from 'three';
import { angleDelta, distance, poseAt, worldPoint } from './pose.js';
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

  const bowOffset=(length,yaw)=>new T.Vector3(length*Math.cos(yaw),0,-length*Math.sin(yaw));

  // Ship models point along local +X. Find the foremost hull point, excluding exhaust.
  function bowLength(object) {
    object.updateWorldMatrix(true,true);
    const inverse=object.matrixWorld.clone().invert();
    let bow=0;
    object.traverse(mesh=>{
      if(!mesh.isMesh || mesh.name==='plume') return;
      if(!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bounds=mesh.geometry.boundingBox.clone();
      bounds.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
      bow=Math.max(bow,bounds.max.x);
    });
    return bow*object.scale.x;
  }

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
        e={id,object,bubble,pose,bow:bowLength(object),plume:object.getObjectByName('plume')};
        ships.set(id,e);at(object,pose);
        if(e.plume) e.plume.visible=false;
      }
      e.canMove=movable.includes(id);
      e.beacon=item.beacon;
      e.canSelect=item.canSelect!==false;
      shields.paint(e.bubble,item);
      const changed=!samePose(e.pose,pose);
      if(e.pending && (changed || e.seq!==item.seq || !e.canMove)) {
        if(!changed && !e.motion) at(object,pose);
        e.pending=null;
      }
      if(drag?.entry===e && (!e.canMove || changed || e.seq!==item.seq)) cancel();
      e.seq=item.seq;
      if(changed) {
        const length=object.position.distanceTo(new T.Vector3(...worldPoint(pose)));
        const turn=angleDelta(object.rotation.y,pose.yaw);
        if(length<=1e-6 && Math.abs(turn)<=1e-6) {
          at(object,pose);
          e.motion=null;
          e.pose=pose;
          continue;
        }
        const from=object.position.clone(), to=new T.Vector3(...worldPoint(pose));
        const bow=from.clone().add(bowOffset(e.bow,object.rotation.y));
        const pivot=Math.abs(turn)>1e-6 && bow.distanceTo(to.clone().add(bowOffset(e.bow,pose.yaw)))<1e-5 ? bow : null;
        const thrust=!pivot && length>.001;
        e.motion={lastFrame:null,elapsed:0,from,to,pivot,
          yaw:object.rotation.y,turn,thrust,duration:thrust?Math.min(1900,520+length*115):320};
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
        if(motion.pivot) object.position.copy(motion.pivot).sub(bowOffset(e.bow,object.rotation.y));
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
      if(drag?.entry===e && drag.mode==='yaw' && drag.changed) at(bubble,drag.changed);
    }
    if(drag?.changed) drag.shown=drag.changed;
    const selectedShip=enabled?ships.get(selected):null;
    handles.draw(selectedShip,drag);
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
    const origin=poseAt(entry.object.position.toArray(),entry.object.rotation.y);
    drag={entry,pointerId:e.pointerId,...handles.start(e,origin,mode||'xy',entry.bow)};
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor='grabbing';
  }
  function move(e) {
    if(!drag || drag.pointerId!==e.pointerId) return;
    stop(e);
    const pose=handles.move(e,drag);
    if(!pose) return;
    if(!drag.changed) {
      drag.preview=drag.entry.object.clone();
      drag.preview.traverse(part=>{if(part.isMesh) part.material=originMaterial;});
      scene.add(drag.preview);
      drag.entry.object.visible=false;
    }
    drag.changed=pose;
    at(drag.preview,drag.mode==='yaw'?pose:drag.pose);
    invalidate();
  }
  function cancel() {
    press=null;
    if(!drag)return;
    const d=drag;drag=null;
    if(d.preview) {
      scene.remove(d.preview);
      d.entry.object.visible=true;
    }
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
    const {entry,pose,mode}=drag;
    // A quick release can arrive before the next render. Translation follows the
    // release point, while rotation confirms the last heading shown by the ghost.
    const changed=drag.mode==='yaw' ? drag.shown : handles.move(e,drag) ?? drag.changed;
    cancel();
    if(changed) {
      if(samePose(pose,changed)) return;
      entry.pending=changed;
      // Replace the rotation ghost in place. Only translation waits at the origin.
      if(mode==='yaw') at(entry.object,changed);
      try {
        if(await onDrop(entry.id,changed)!==false) return;
      } catch {
        // A rejected drop returns to the last authoritative pose.
      }
      if(entry.pending===changed) {
        entry.pending=null;
        if(mode==='yaw') at(entry.object,entry.pose);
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
