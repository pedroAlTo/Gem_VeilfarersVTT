import { createFlightView } from './flightView.js';
import { flightPoses } from './formation.js';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { boundaries, headingYaw, layoutEncounter } from './layout.js';
import { createShipModels, disposeObjects } from './models.js';
import { ARCS, bandLabel } from './encounter.js';

const v = a => new T.Vector3(...a);
function trace(points, color, opacity, dashed = false) {
  const opt = { color, transparent: true, opacity, depthWrite:false };
  const mat = dashed ? new T.LineDashedMaterial({ ...opt,dashSize:.18,gapSize:.13 }) : new T.LineBasicMaterial(opt);
  const line=new T.Line(new T.BufferGeometry().setFromPoints(points),mat);
  if (dashed) line.computeLineDistances();
  return line;
}
function ring(x,y,z,r,begin=0,end=Math.PI*2) {
  const steps = Math.max(8, Math.round(100*(end-begin)/(Math.PI*2)));
  return Array.from({length:steps+1},(_,i)=>new T.Vector3(x+r*Math.cos(begin+(end-begin)*i/steps),y,z+r*Math.sin(begin+(end-begin)*i/steps)));
}
export function createMap3D(root, onPick, onLoss, onDrop) {
  const renderer = new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.6));
  renderer.setClearColor(0x000000,0); renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=1.32;
  root.prepend(renderer.domElement);
  const models = createShipModels();
  const { own, ghost } = models;
  const scene=new T.Scene(), ships=new T.Group(), marks=new T.Group();
  ships.add(own); scene.add(ships,marks,ghost);
  scene.add(new T.HemisphereLight(0xc8deff,0x554157,2));
  const sun=new T.DirectionalLight(0xffe0b7,3);sun.position.set(3,8,6);scene.add(sun);
  const rim=new T.DirectionalLight(0x919cff,2);rim.position.set(-6,3,-8);scene.add(rim);
  const rocks=new T.InstancedMesh(new T.IcosahedronGeometry(.25,0),new T.MeshStandardMaterial({color:0x413c4a,roughness:.92}),24);
  const obj=new T.Object3D();
  for(let i=0;i<24;i++){const a=i*2.39996,r=13+(i%7)*.72;obj.position.set(r*Math.cos(a),-2+(i%4),r*Math.sin(a));obj.rotation.set(i*.32,a,i*.17);obj.scale.setScalar(.45+(i%5)*.30);obj.updateMatrix();rocks.setMatrixAt(i,obj.matrix);}
  scene.add(rocks);
  const labels=document.createElement('div'); labels.className='nav-labels';root.append(labels);
  const orbital=new T.PerspectiveCamera(39,1,.1,140), top=new T.OrthographicCamera(-15,15,10,-10,.1,140);
  const focus=new T.Vector3(-3.5,0,1.5);
  orbital.position.set(-1.4,10.4,17.3);
  const controls=new OrbitControls(orbital,renderer.domElement);
  controls.target.copy(focus);controls.minDistance=5; controls.maxDistance=40;controls.maxPolarAngle=Math.PI*.48;controls.update();
  top.position.set(focus.x,35,focus.z);top.up.set(0,0,-1);top.lookAt(focus);
  let camera=orbital, frame=0, gone=false, data, layout, bindings=[], size={w:1,h:1};
  const contacts=new Map();
  const flight=createFlightView({root,canvas:renderer.domElement,scene,camera:()=>camera,invalidate,onPick,onDrop});
  const plan=new T.Group();
  scene.add(plan);
  let inspecting = false;
  function followTarget() {
    const offset = orbital.position.clone().sub(controls.target);
    controls.target.fromArray(layout.center);
    orbital.position.copy(controls.target).add(offset);
    controls.update();
  }
  function setCamera(mode) {
    flight.setEnabled(mode!=='detail');
    camera = mode === 'top' ? top : orbital;
    controls.enabled = camera === orbital;
    if ((mode === 'detail') !== inspecting) {
      inspecting = mode === 'detail';
      controls.minDistance = inspecting ? 1.9 : 5;
      controls.maxPolarAngle = inspecting ? Math.PI : Math.PI*.48;
      controls.enablePan = !inspecting;
      marks.visible = !inspecting;
      labels.hidden = inspecting;
      if (inspecting) {
        controls.saveState();
        orbital.position.copy(controls.target).add(v([-2.95,2.35,3.75]));
        if (layout) followTarget();
      } else controls.reset();
      ghost.visible = !inspecting && !!layout?.ghost;
    }
    invalidate();
  }
  const burst = new T.Group();
  scene.add(burst);
  let seenImpact = null, flashStarted = null;
  function flash(impact) {
    const start = layout.points.get(impact.source), end = layout.points.get(impact.target);
    if (!start || !end) return;
    disposeObjects(burst); burst.clear();
    const color = impact.target === 'own' ? 0xff889e : 0x8bf4ff;
    const direction = v(start).sub(v(end)).normalize();
    const at = v(end).addScaledVector(direction, 1.1);
    burst.add(trace([v(start),at],color,1));
    const shell = new T.Mesh(new T.SphereGeometry(.42,16,12), new T.MeshBasicMaterial({color,transparent:true,opacity:.8,wireframe:true,depthWrite:false}));
    shell.position.copy(at); burst.add(shell); flashStarted = performance.now();
  }
  function render() {
    frame=0;if(gone || !data) return;
    if (flashStarted !== null) {
      const age = Math.min(1, (performance.now() - flashStarted) / 570);
      burst.visible = age < 1;
      burst.children.forEach(part => { part.material.opacity = 1 - age; });
      if (burst.children[1]) burst.children[1].scale.setScalar(.4 + age * 2);
      if (age < 1) invalidate(); else flashStarted = null;
    }
    flight.tick();
    ghost.visible=plan.visible=!inspecting && !!layout.ghost && !flight.selected;
    renderer.render(scene,camera);
    const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1);
    for(const [node,point,lift,anchor] of bindings) {
      // Keep names above the arc labels even as the camera orbits or looks straight down.
      if ((anchor && (flight.selected===anchor.id || flight.dragging)) ||
          (node.classList.contains('altitude') && !plan.visible)) {node.hidden=true;continue;}
      const p=point.clone();
      if(anchor) p.applyQuaternion(anchor.body.quaternion).add(anchor.body.position);
      p.addScaledVector(up,lift).project(camera);
      node.hidden=p.z< -1 || p.z>1 || Math.abs(p.x)>1 || Math.abs(p.y)>1;
      node.style.left=((p.x+1)*size.w/2)+'px';node.style.top=((1-p.y)*size.h/2)+'px';
    }
  }
  function invalidate() { if(!gone && !frame) frame=requestAnimationFrame(render); }
  function resize(){
    const w=Math.max(1,root.clientWidth),h=Math.max(1,root.clientHeight);size={w,h};
    renderer.setSize(w,h,false);orbital.aspect=w/h;orbital.updateProjectionMatrix();
    const extent=Math.max(6.5,10*h/w);top.left=-extent*w/h;top.right=-top.left;top.top=extent;top.bottom=-extent;top.updateProjectionMatrix();invalidate();
  }
  function label(copy,position,kind,id,lift=0,anchor) {
    const node=document.createElement(id?'button':'span');node.className='nav-marker '+kind;
    node.textContent=copy;if(id){node.type='button';node.onclick=()=>onPick(id);}
    labels.append(node);bindings.push([node,position,lift,anchor]);
  }
  function arcs(id,body,radius,info,active) {
    ['fore','starboard','aft','port'].forEach((a,i)=>{
      const angle=i*Math.PI/2;
      label(ARCS[a]+(info?' '+info[a]:''),v([Math.cos(angle)*radius,.13,Math.sin(angle)*radius]),
        a===active?'arc':'sector',null,0,{id,body});
    });
  }
  function update(next) {
    const initialized = !!data;
    data=next;layout=layoutEncounter(next.n,next.target,next.move,next.height,next.preview);
    const impact = next.n.impact;
    if (initialized && impact && impact.revision !== seenImpact) { burst.visible=true; flash(impact); }
    seenImpact = impact?.revision ?? null;
    disposeObjects(marks);marks.clear();labels.replaceChildren();bindings=[];
    disposeObjects(plan);plan.clear();
    const poses=flightPoses(next.n);
    const highlight=next.role==='pilot'?next.arc:next.n.pilotEffect.exposed;
    const items=[{id:'own',object:own,pose:poses.get('own'),seq:next.n.flightSeq,slots:next.ship.shieldArcs,
      scale:[2.04,.94,1.34],highlight,exposed:[next.n.pilotEffect.exposed]}];
    label(next.ship.name,own.position,'ally',null,2.14);
    arcs('own',own,2.06,next.ship.shieldArcs,highlight);
    for(const [id,m] of contacts) if(!layout.points.has(id)){ships.remove(m);contacts.delete(id);}
    for(const c of next.n.contacts){
      let m=contacts.get(c.id);
      const kind = c.model || c.kind;
      if (m?.userData.kind !== kind) {
        if (m) ships.remove(m);
        m=models.contact(kind);m.userData.contact=c.id;m.userData.kind=kind;contacts.set(c.id,m);ships.add(m);
      }
      const slots=next.keeper?c.privateShip?.shieldArcs:null;
      const active=next.role==='gunner' && next.target===c.id ? next.arc : null;
      const radius = kind==='fighter' ? 1.34 : 1.7;
      const beacon = c.kind === 'beacon';
      label(c.name+(c.id===next.target?' · '+bandLabel(c.band):'')+(c.locked?' · SENSOR LOCK':''),m.position,beacon?'neutral':c.pilotId?'friendly':'hostile',c.id,beacon?.42:radius+.32);
      items.push({id:c.id,object:m,pose:poses.get(c.id),seq:c.flightSeq,beacon,slots,highlight:active,
        enemy:!c.pilotId,scale:kind==='fighter'?[1.38,.71,1.23]:[1.82,.94,1.31]});
      if(!beacon) arcs(c.id,m,radius+.12,slots,active);
    }
    flight.sync(items,next.movable || []);
    const [x,,z]=layout.center;
    boundaries.forEach((r,i)=>marks.add(trace(ring(x,-.24,z,r),i===1?0x749da4:0x9186b7,i===1?.38:.22)));
    if (inspecting) followTarget();
    ghost.visible=!inspecting && !!layout.ghost;
    if(layout.ghost){
      ghost.position.copy(v(layout.ghost));ghost.rotation.y=headingYaw(layout.ghost,layout.center,next.arc);
      const end=v(layout.ghost),foot=end.clone();foot.y=-.23;
      plan.add(trace([v(layout.own),end],0x6bf5fc,.94,true),trace([end,foot],0x6bf5fc,.77,true),trace(ring(foot.x,foot.y,foot.z,.46),0x6bf5fc,.79));
      label((next.height>0?'+':'')+next.height+' km',foot.clone().add(v([.5,.18,0])),'altitude');
    }
    invalidate();
  }
  function lost(e){e.preventDefault();onLoss();}

  renderer.domElement.addEventListener('webglcontextlost',lost);
  controls.addEventListener('change',invalidate);const ro=new ResizeObserver(resize);ro.observe(root);resize();
  return {update, camera:setCamera,
    dispose(){gone=true;flight.dispose();cancelAnimationFrame(frame);ro.disconnect();controls.dispose();renderer.domElement.removeEventListener('webglcontextlost',lost);
      scene.remove(ships,ghost);models.dispose();disposeObjects(scene);renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();labels.remove();}};
}
