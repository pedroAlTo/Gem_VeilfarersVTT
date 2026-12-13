import * as T from 'three';
import { angleDelta, distance, poseAt, worldPoint } from './pose.js';
import { faunaMotion } from './faunaMotion.js';
import { flightHandles } from './flightHandles.js';
import { createShields } from './shields.js';

export function createFlightView({root,canvas,scene,camera,invalidate,idleFrame,onPick,onDrop,ares=false,measure}) {
  const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const handles=flightHandles(root,canvas,camera,ares,measure);
  const ships=new Map(), shields=createShields();
  const originMaterial=new T.MeshBasicMaterial({color:0x9feafa,transparent:true,opacity:.26,depthWrite:false});
  const listeners=new AbortController();
  let visibilityChanged=false;
  let selected=null, drag=null, enabled=true, press=null;
  // Set the whole rotation: an object whose quaternion was copied (the shield bubble)
  // holds x = z = π for headings past 90°, and changing only y would mirror it.
  const at=(obj,pose)=>{obj.position.fromArray(worldPoint(pose));obj.rotation.set(0,pose.yaw,0);};

  const samePose=(a,b)=>distance(a,b)<=1e-6 && Math.abs(angleDelta(a.yaw,b.yaw))<=1e-6;

  function sync(items,movable) {
    for(const [id,e] of ships) if(!items.some(x=>x.id===id && x.object===e.object)) {
      if(drag?.entry===e) cancel();
      e.fauna?.dispose();scene.remove(e.bubble);ships.delete(id);
    }
    for(const item of items) {
      const {id,object,pose}=item;
      let e=ships.get(id);
      if(!e) {
        const bubble=shields.make(item.scale);
        scene.add(bubble);
        e={id,object,bubble,pose,tentacles:item.tentacles,fauna:faunaMotion(item.kind,object),plume:object.getObjectByName('plume')};
        ships.set(id,e);at(object,pose);
        if(e.plume) e.plume.visible=false;
      }
      // The crew retains the same parent group when the Keeper swaps its hull.
      if(id==='own') e.plume=object.getObjectByName('plume');
      e.canMove=movable.includes(id);
      e.beacon=item.beacon;
      e.wide=!!item.wide;
      e.canSelect=item.canSelect!==false;
      e.bubble.scale.set(...item.scale);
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
          e.fauna?.resetSwim();
          e.motion=null;
          e.pose=pose;
          continue;
        }
        const gait=length>.001 ? e.fauna?.start(length) : null;
        if(!gait) e.fauna?.resetSwim();
        e.motion={gait,lastFrame:null,elapsed:0,from:object.position.clone(),to:new T.Vector3(...worldPoint(pose)),
          yaw:object.rotation.y,turn,thrust:length>.001,
          duration:gait?.duration ?? (length>.001?Math.min(1900,520+length*115):320)};
        e.pose=pose;
      }
    }
    if(!ships.get(selected)?.canMove) selected=null;
    invalidate();
  }
  function tick(now=performance.now()) {
    camera().updateMatrixWorld();
    let moving = visibilityChanged;
    visibilityChanged = false;
    for(const e of ships.values()) {
      const {motion,object,bubble,plume}=e;
      if(motion) {
        moving = true;
        // Start on the first presented frame, even after a slow snapshot or a
        // shader compile. An inactive tab must not skip the entire departure.
        motion.elapsed += Math.min(100, now-(motion.lastFrame ?? now));
        motion.lastFrame = now;
        const t=Math.min(1,motion.elapsed/motion.duration), s=t*t*(3-2*t);
        object.position.lerpVectors(motion.from,motion.to,s);
        object.rotation.y=motion.yaw+motion.turn*s;
        motion.gait?.sample(t,s);
        if(plume && !e.fauna) {
          plume.visible=motion.thrust && t<1;
          if(plume.morphTargetInfluences) {
            plume.morphTargetInfluences[0]=plume.visible ? Math.sin(Math.PI*t)*(.95+.09*Math.sin(t*53)) : 0;
          }
        }
        if(t===1){at(object,e.pose);e.motion=null;}
        else invalidate();
      }
      if(e.tentacles?.update(camera(),canvas.clientHeight,now,!!motion?.gait,reducedMotion?.matches)) {
        moving=true;
        if(!e.motion) idleFrame?.();
      }
      bubble.visible=enabled && !e.beacon;
      bubble.position.copy(object.position);
      bubble.quaternion.copy(object.quaternion);
      if(drag?.entry===e && drag.mode==='yaw' && drag.changed) at(bubble,drag.changed);
    }
    if(drag?.changed) drag.shown=drag.changed;
    const selectedShip=enabled?ships.get(selected):null;
    handles.draw(selectedShip,drag);
    return moving;
  }
  function hit(e) {
    const p=handles.pointer(e), ray=handles.cast(p);
    const roots=new Map([...ships.values()].map(s=>[s.object,s]));
    for(const h of ray.intersectObjects([...roots.keys()],true)) {
      // Glows, haloes and gas decorate: a ship behind them still takes the click.
      if(h.object.name==='plume' || h.object.userData.noPick) continue;
      let node=h.object;
      while(node && !roots.has(node)) node=node.parent;
      // A pinned scene element lets the click through, to whatever is behind it.
      if(node && roots.get(node).canSelect) return roots.get(node);
    }
    // A small minimum hit area for distant miniatures.
    let nearest, limit=17;
    for(const entry of ships.values()) {
      // A belt's centre is empty space (often under a ship): it is picked by its rocks only.
      if(entry.wide || !entry.canSelect) continue;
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
    // An empty press is remembered too: a touch on empty space cancels an aim.
    if(!entry) {selected=null;press={entry:null,p:handles.pointer(e)};invalidate();return;}
    if(!entry.canMove){
      selected=null;press={entry,p:handles.pointer(e)};invalidate();return;
    }
    stop(e);selected=entry.id;invalidate();
    // Still moving: it can't be dragged now, but a touch still selects it (or ends an aim).
    if(entry.motion || entry.pending) {press={entry,p:handles.pointer(e)};return;}
    const origin=poseAt(entry.object.position.toArray(),entry.object.rotation.y);
    drag={entry,pointerId:e.pointerId,...handles.start(e,origin,mode||'xy')};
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
      drag.preview.traverse(part=>{if(part.isMesh) { part.material=originMaterial; part.castShadow=false; }});
      scene.add(drag.preview);
      drag.entry.object.visible=false;
      visibilityChanged=true;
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
      visibilityChanged=true;
    }
    canvas.style.cursor='';
    if(canvas.hasPointerCapture(d.pointerId))canvas.releasePointerCapture(d.pointerId);
    invalidate();
  }
  async function up(e) {
    if(!drag) {
      if(press && press.p.distanceTo(handles.pointer(e))<5) {
        if(!press.entry) onPick(null,e);
        else if(press.entry.canSelect) onPick(press.entry.id,e);
      }
      press=null;return;
    }
    if(drag.pointerId!==e.pointerId)return;
    stop(e);
    const {entry,pose,mode}=drag;
    // A quick release can arrive before the next render. Translation follows the
    // release point, while rotation confirms the last heading shown by the ghost.
    const changed=drag.mode==='yaw' ? (drag.shown ?? drag.changed) : handles.move(e,drag) ?? drag.changed;
    cancel();
    if(changed) {
      // A press that didn't move the ship is a touch: it selects it or fires at it while aiming.
      if(samePose(pose,changed)) { if(entry.canSelect) onPick(entry.id,e); return; }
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
        if(mode==='yaw') { at(entry.object,entry.pose); visibilityChanged=true; }
        invalidate();
      }
    } else if(entry.canSelect) onPick(entry.id,e);
  }
  const opts={capture:true,signal:listeners.signal};
  root.addEventListener('pointerdown',pressShip,opts);
  root.addEventListener('pointermove',move,opts);
  root.addEventListener('pointerup',up,opts);
  for(const name of ['pointercancel','lostpointercapture']) root.addEventListener(name,e=>{
    if(drag?.pointerId===e.pointerId)cancel();
  },opts);
  window.addEventListener('keydown',e=>{
    // Esc stops a drag here; otherwise it also reaches the scene (a ring, an aim, an attack being
    // prepared), so it is not swallowed just because a ship was touched.
    if(e.key!=='Escape')return;
    if(drag){stop(e);cancel();}
    if(selected){selected=null;invalidate();}
  },opts);
  // Only the window losing focus: in the capture phase every element's blur reaches here too
  // (the Attack button losing focus when the map is touched would drop that touch).
  window.addEventListener('blur',e=>{if(e.target===window)cancel();},opts);
  return {sync,tick,cancel,
    get selected(){return selected;},
    get dragging(){return !!drag?.changed;},
    setEnabled(flag){cancel();enabled=flag;invalidate();},
    dispose(){
      listeners.abort();cancel();handles.dispose();
      for(const e of ships.values()){e.fauna?.dispose();scene.remove(e.bubble);}
      ships.clear();shields.dispose();originMaterial.dispose();
    }
  };
}
