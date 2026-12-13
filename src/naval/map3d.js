import { LIMIT } from './pose.js';
import { setWreckEnergy } from './ships/wreckEnergy.js';
import { lightFleet } from './ships/lighting.js';
import { createFlightView } from './flightView.js';
import { arcSector, dragRange, flightPoses, distanceLabel } from './formation.js';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sceneBoundaries, layoutEncounter } from './layout.js';
import { createShipModels, disposeObjects } from './models.js';
import { createCloak } from './cloak.js';
import { createWeaponFx } from './weaponFx.js';
import { ARCS, BANDS, MODEL_TYPES, sideOf, isWreck } from './encounter.js';

const v = a => new T.Vector3(...a);
// Ships use the sheet's token sizes; scene elements scale freely (validated by the encounter).
const sized = size => Number.isFinite(size) && size > 0 ? size : 1;
// Where the name of each scene element floats, above a model of scale 1.
const LIFT = { derelict: 1.65, beacon: .42, wreck: .7, asteroid: 1.25, field: 1.1, moon: 1.25, planet: 2.35, star: 2.4, nebula: 2.2 };
function trace(points, color, opacity, dashed = false, toneMapped = true) {
  const opt = { color, transparent: true, opacity, depthWrite:false, toneMapped };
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
  // A hull type's glTF arriving later swaps the provisional miniatures in place.
  const models = createShipModels(() => { if (data) update(data); });
  // The crew's ship: a holder that keeps its place in the scene while its hull model can change
  // (the 3D model chosen on the Starship Sheet, v2.72).
  const own = new T.Group();
  const cloak = createCloak();
  let ownKey = 'freighter', ownBody = models.own;
  own.add(ownBody);
  const scene=new T.Scene(), ships=new T.Group(), marks=new T.Group();
  ships.add(own); scene.add(ships,marks);
  const lighting = lightFleet(scene, renderer);
  // The asteroid belt is a scene element since v2.73 (selectable, movable, scalable): see the contacts.
  const labels=document.createElement('div'); labels.className='nav-labels';root.append(labels);
  // Allow an overview of the entire flight volume, including ships at either altitude limit.
  const orbital=new T.PerspectiveCamera(39,1,.1,12*LIMIT), top=new T.OrthographicCamera(-15,15,10,-10,.1,4*LIMIT);
  const focus=new T.Vector3(-3.5,0,1.5);
  orbital.position.set(-1.4,10.4,17.3);
  const controls=new OrbitControls(orbital,renderer.domElement);
  controls.target.copy(focus);controls.minDistance=5; controls.maxDistance=6*LIMIT;controls.maxPolarAngle=Math.PI*.48;controls.update();
  top.position.set(focus.x,2*LIMIT,focus.z);top.up.set(0,0,-1);top.lookAt(focus);
  // Separate camera states so inspection never overwrites the overhead framing.
  // Flight handles claim ship drags in capture phase before either camera sees them.
  const overhead=new OrbitControls(top,renderer.domElement);
  overhead.target.copy(focus);
  overhead.enableRotate=false;
  overhead.mouseButtons.LEFT=T.MOUSE.PAN;
  overhead.touches.ONE=T.TOUCH.PAN;
  overhead.touches.TWO=T.TOUCH.DOLLY_PAN;
  overhead.minZoom=.04;
  overhead.maxZoom=10;
  overhead.zoomToCursor=true;
  overhead.update();
  overhead.enabled=false;
  // Labels sit above the canvas. Scrolling over a name should still zoom the map.
  labels.addEventListener('wheel',e=>{
    e.preventDefault();
    renderer.domElement.dispatchEvent(new WheelEvent('wheel',e));
  },{passive:false});
  let camera=orbital, frame=0, gone=false, data, layout, bindings=[], size={w:1,h:1};
  const contacts=new Map();
  // The ruler of a drag measures the miniature against its counterpart, where it would land.
  const measure=(id,pose)=>{
    if(!data) return null;
    const r=dragRange(data.n,id,pose,data.target);
    return r && {...r,name:r.id==='own'?data.ship.name:data.n.contacts.find(c=>c.id===r.id)?.name||''};
  };
  const flight=createFlightView({root,canvas:renderer.domElement,scene,camera:()=>camera,invalidate,idleFrame:driftFrame,onPick,onDrop,measure});
  let inspecting = false;
  // The target of the attack being prepared (user request): a reticle under it and a line of fire
  // from the shooter, green when the picked weapon reaches it and red when it does not.
  const RANGE_TONE = { in: 0x6ff0a4, out: 0xff6b7d, unknown: 0xf2d27c };
  const reticle = new T.Group(), reticleMat = new T.MeshBasicMaterial({ color: RANGE_TONE.in, transparent: true, opacity: .9, depthWrite: false, side: T.DoubleSide, toneMapped: false });
  reticle.add(new T.Mesh(new T.RingGeometry(1, 1.045, 72).rotateX(-Math.PI/2), reticleMat));
  reticle.add(new T.Mesh(new T.RingGeometry(1.16, 1.18, 72).rotateX(-Math.PI/2), reticleMat));
  for (let i=0; i<4; i++) {
    const a = i*Math.PI/2, tip = new T.Shape([new T.Vector2(1.08,0), new T.Vector2(1.32,-.09), new T.Vector2(1.32,.09)]);
    reticle.add(new T.Mesh(new T.ShapeGeometry(tip).rotateX(-Math.PI/2).rotateY(a), reticleMat));
  }
  reticle.renderOrder = 2; reticle.visible = false;
  const fireLine = new T.Line(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3)),
    new T.LineDashedMaterial({ color: RANGE_TONE.in, transparent: true, opacity: .75, dashSize: .32, gapSize: .2, depthWrite: false, toneMapped: false }));
  fireLine.frustumCulled = false; fireLine.visible = false;
  scene.add(reticle, fireLine);
  let aimFrom = null, aimTo = null;
  function trackAim() {
    if (!aimTo || !aimFrom) { reticle.visible = fireLine.visible = false; return; }
    const to = aimTo.getWorldPosition(new T.Vector3()), from = aimFrom.getWorldPosition(new T.Vector3());
    reticle.position.set(to.x, to.y - .12, to.z);
    const line = fireLine.geometry.attributes.position;
    line.setXYZ(0, from.x, from.y, from.z); line.setXYZ(1, to.x, to.y, to.z); line.needsUpdate = true;
    fireLine.computeLineDistances(); fireLine.geometry.computeBoundingSphere();
    reticle.visible = fireLine.visible = !inspecting;
  }
  function followTarget() {
    const offset = orbital.position.clone().sub(controls.target);
    // Inspect the selected miniature even when it cannot be attacked (e.g. a wreck).
    controls.target.fromArray(layout.points.get(data.selected) || layout.center);
    orbital.position.copy(controls.target).add(offset);
    controls.update();
  }
  function setCamera(mode) {
    flight.setEnabled(mode!=='detail');
    camera = mode === 'top' ? top : orbital;
    controls.enabled = camera === orbital;
    overhead.enabled = camera === top;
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
    }
    invalidate();
  }
  // Shots: a laser beam, a cluster of missiles, a plasma bolt or tracers, by the weapon fired.
  // Shots land on the shield bubble as it is drawn: each ship's ellipsoid, turned with the ship.
  const shots = createWeaponFx(scene), shells = new Map();
  let seenImpact = null;
  function flash(impact) {
    const at = id => { const s = shells.get(id); if (!s) return layout.points.has(id) ? v(layout.points.get(id)) : null; s.object.updateWorldMatrix(true, false); return s.object.getWorldPosition(new T.Vector3()); };
    const from = at(impact.source), to = at(impact.target), target = shells.get(impact.target);
    if (!from || !to) return;
    const shell = target && { quaternion: target.object.getWorldQuaternion(new T.Quaternion()), scale: v(target.scale) };
    shots.play({ from, to, fx: impact.fx, hit: impact.hit !== false, crew: impact.source === 'own', seed: impact.revision, shell });
    invalidate();
  }
  // A destroyed ship: a fireball, a shock ring and sparks where the wreck now drifts.
  const boom = new T.Group(), blastLight = new T.PointLight(0xff9a4a, 0, 9, 1.6);
  scene.add(boom, blastLight);
  let seenExplosion = null, boomStarted = null, sparks = [];
  function explode(at, scale) {
    disposeObjects(boom); boom.clear(); boom.position.fromArray(at); boom.scale.setScalar(scale);
    const fire = new T.Mesh(new T.SphereGeometry(.5,20,14), new T.MeshBasicMaterial({color:0xffb25e,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
    const core = new T.Mesh(new T.SphereGeometry(.3,16,12), new T.MeshBasicMaterial({color:0xfff2c8,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
    const shock = new T.Mesh(new T.RingGeometry(.9,1.05,48), new T.MeshBasicMaterial({color:0xffd3a1,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false}));
    shock.rotation.x = -Math.PI/2;
    const count = 70, spread = new Float32Array(count*3);
    sparks = Array.from({length:count},(_,i)=>{
      const a = i*2.39996, up = ((i*37)%19)/19 - .35, speed = 2.2 + (i%7)*.5;
      return new T.Vector3(Math.cos(a)*speed, up*speed*.7, Math.sin(a)*speed);
    });
    const dots = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(spread,3)),
      new T.PointsMaterial({color:0xffc27a,size:.09,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
    blastLight.position.fromArray(at);
    boom.add(fire, core, shock, dots);
    boom.visible = true; boomStarted = performance.now();
  }
  function animateBoom() {
    const age = Math.min(1, (performance.now() - boomStarted) / 1500);
    const [fire, core, shock, dots] = boom.children, fade = 1 - age;
    fire.scale.setScalar(.6 + Math.sqrt(age) * 3.1); fire.material.opacity = fade * fade;
    core.scale.setScalar(1 + age * 2); core.material.opacity = Math.max(0, 1 - age * 2.6);
    shock.scale.setScalar(.2 + age * 4.4); shock.material.opacity = fade * .85;
    const spread = dots.geometry.attributes.position;
    sparks.forEach((s,i) => spread.setXYZ(i, s.x*age, s.y*age, s.z*age));
    spread.needsUpdate = true; dots.material.opacity = fade;
    blastLight.intensity = 26 * Math.max(0, 1 - age * 1.8);
    boom.visible = age < 1;
    if (age < 1) invalidate(); else boomStarted = null;
  }
  // One low-frequency idle timer for all visible wrecks, creatures and stars.
  const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let driftTimer;
  function driftFrame() {
    if (gone || driftTimer !== undefined) return;
    driftTimer=setTimeout(()=>{ driftTimer=undefined; invalidate(); }, 40);
  }
  // A shared frame clock keeps the disc and the arcs in step, even with
  // a stationary camera. Cap the step after tab suspension or shader setup.
  let starTime=0,previousFrame;
  function render(now) {
    frame=0;if(gone || !data) return;
    const elapsed=Math.min(250,now-(previousFrame??now));
    previousFrame=now;
    starTime+=elapsed*.001*(reducedMotion?.matches ? .25 : 1);
    if (boomStarted !== null) animateBoom();
    if (shots.active && shots.tick()) invalidate();
    const moving = flight.tick();
    lighting.update(controls.target, camera === orbital && controls.getDistance() < 8, moving);
    trackAim();
    if (cloak.tick()) invalidate(); // a cloaked ship keeps shimmering
    renderer.render(scene,camera);
    const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1);
    for(const [node,point,lift,anchor] of bindings) {
      // Keep names above the arc labels even as the camera orbits or looks straight down.
      if (anchor && !anchor.keep && (flight.selected===anchor.id || flight.dragging)) {node.hidden=true;continue;}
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
    node.textContent=copy;if(id){node.type='button';node.onclick=e=>onPick(id,e);}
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
    lighting.invalidate();
    const initialized = !!data;
    data=next;layout=layoutEncounter(next.n,next.target);
    const impact = next.n.impact;
    if (initialized && impact && impact.revision !== seenImpact) flash(impact);
    seenImpact = impact?.revision ?? null;
    const blast = next.n.explosion, wreck = blast && layout.points.get(blast.id);
    if (initialized && wreck && blast.revision !== seenExplosion)
      explode(wreck, sized(next.n.contacts.find(c=>c.id===blast.id)?.size));
    seenExplosion = blast?.revision ?? null;
    disposeObjects(marks);marks.clear();labels.replaceChildren();bindings=[];
    const poses=flightPoses(next.n);
    const highlight=next.role==='pilot'?next.arc:next.n.pilotEffect.exposed;
    // Token size set by the Keeper (fighter ×0.5 … space giant ×2.5): model, shields and labels.
    const ownKind = MODEL_TYPES[next.ship.model] ? next.ship.model : 'freighter', nextOwnKey = models.key(ownKind);
    if (nextOwnKey !== ownKey) {
      own.remove(ownBody);
      ownBody = nextOwnKey === 'freighter' ? models.own : models.contact(ownKind);
      const plume = ownBody.getObjectByName('plume'); if (plume && ownBody !== models.own) plume.visible = false;
      own.add(ownBody); ownKey = nextOwnKey;
    }
    cloak.apply(ownBody, next.n.stealth === true);
    const ownSize=sized(next.ship.size);
    own.scale.setScalar(ownSize);
    shells.clear();
    const items=[{id:'own',object:own,pose:poses.get('own'),seq:next.n.flightSeq,slots:next.ship.shieldArcs,
      scale:(MODEL_TYPES[ownKind]?.shell ?? [2.04,.94,1.34]).map(k=>k*ownSize),highlight,exposed:[next.n.pilotEffect.exposed]}];
    const aimed = next.aimed, rangeText = aimed && (aimed.inRange === true ? ' · ◎ EN ALCANCE' : aimed.inRange === false ? (aimed.outOfArc ? ' · ✕ FUERA DE ARCO' : ' · ✕ FUERA DE ALCANCE') : ' · ◎ OBJETIVO');
    const aimedTone = aimed && (aimed.inRange === true ? ' aimed in' : aimed.inRange === false ? ' aimed out' : ' aimed');
    label(next.ship.name+(next.n.stealth?' · SIGILO':'')+(aimed?.id==='own'?rangeText:''),own.position,'ally'+(aimed?.id==='own'?aimedTone:''),'own',2.14*ownSize);
    let aimRadius = 2.1*ownSize;
    arcs('own',own,2.06*ownSize,next.ship.shieldArcs,highlight);
    for(const [id,m] of contacts) if(!layout.points.has(id)){ships.remove(m);contacts.delete(id);}
    for(const c of next.n.contacts){
      let m=contacts.get(c.id);
      // A ship draws its hull type (model of its own, or the provisional one); a scene element its kind.
      const kind = c.kind === 'ship' ? c.model || 'ship' : c.look ? c.kind + ':' + c.look : c.kind, key = models.key(kind);
      if (m?.userData.key !== key) {
        if (m) ships.remove(m);
        m=models.contact(kind);m.userData.contact=c.id;m.userData.key=key;contacts.set(c.id,m);ships.add(m);
        const drift=m.getObjectByName('drift');
        if (drift) drift.onAfterRender=driftFrame;
        if(isWreck(c.kind)){
          const energy=m.getObjectByName('residualEnergy');
          const offset=(energy.id*.618)%4.7;
          energy.onBeforeRender=()=>{
            energy.material.uniforms.phase.value=reducedMotion?.matches ? .21 : (performance.now()*.001+offset)%4.7;
            energy.material.uniformsNeedUpdate=true;
          };
          energy.onAfterRender=()=>{if(!reducedMotion?.matches)driftFrame();};
        }
        if(c.kind==='star'){
          // Either part can be in view at the edge of the frame.
          for(const name of ['photosphere','prominences']){
            const part=m.getObjectByName(name);
            const time=part.material.uniforms.time;
            part.onBeforeRender=()=>{time.value=starTime;};
            part.onAfterRender=driftFrame;
          }
        }
      }
      if(isWreck(c.kind))setWreckEnergy(m,c.residualEnergy!==false);
      const slots=next.keeper?c.privateShip?.shieldArcs:null;
      const active=['gunner','gunner2'].includes(next.role) && next.target===c.id ? next.arc : null;
      const k=sized(c.size);
      // Preserve the authored proportions, even after repeated scene updates.
      m.userData.baseScale ??= m.scale.toArray();
      m.scale.fromArray(m.userData.baseScale).multiplyScalar(k);
      cloak.apply(m, c.kind === 'ship' && c.stealth === true);
      const small = key === 'fighter' || key.startsWith('fighter@') || (c.kind === 'ship' && c.model && MODEL_TYPES[c.model]?.fallback === 'fighter');
      const shell = c.kind === 'ship' && MODEL_TYPES[c.model]?.shell;
      const radius = (shell ? Math.max(shell[0], shell[2]) : small ? 1.34 : 1.7)*k;
      // Scene elements (beacons, debris, destroyed ships, asteroids) have no shields or arcs; only the Keeper moves them.
      const beacon = c.kind !== 'ship';
      const lift = c.kind==='beacon'?LIFT.beacon:LIFT[c.kind]?LIFT[c.kind]*k:shell?shell[1]*k+.32:radius+.32;
      const copy=c.name+(c.id===next.target?' · '+distanceLabel(next.n,'own',c.id):'')+(c.locked?' · SENSOR LOCK':'')+(c.stealth?(c.detected?' · SIGILO':' · SIGILO · NO DETECTADA'):''), tone=beacon?(c.kind==='beacon'?'neutral':'wreck'):{ally:'friendly',neutral:'neutral',hostile:'hostile'}[sideOf(c)];
      // The belt's name rides on its ring, not on its centre (where a ship usually sits).
      // A pinned element's name is plain text: no click on it either.
      const pick=c.pinned?null:c.id;
      const isAimed = aimed?.id === c.id;
      if (isAimed) aimRadius = radius + .25;
      if (c.kind==='belt') label(copy,v([0,.9*k,15*k]),tone,pick,0,{id:c.id,body:m,keep:true});
      else label(copy+(isAimed?rangeText:''),m.position,tone+(isAimed?aimedTone:''),pick,lift);
      items.push({id:c.id,kind:c.kind,object:m,tentacles:models.tentacles(m),pose:poses.get(c.id),seq:c.flightSeq,beacon,wide:c.kind==='belt',canSelect:!c.pinned,slots,highlight:active,
        enemy:sideOf(c)==='hostile',scale:(shell||(small?[1.38,.71,1.23]:[1.82,.94,1.31])).map(n=>n*k)});
      if(!beacon) arcs(c.id,m,radius+.12,slots,active);
    }
    for (const item of items) if (!item.beacon && item.scale) shells.set(item.id, { object: item.object, scale: item.scale });
    const byId = id => id === 'own' ? own : contacts.get(id) || null;
    aimTo = aimed ? byId(aimed.id) : null; aimFrom = aimed ? byId(aimed.from) : null;
    if (aimTo) {
      const tone = RANGE_TONE[aimed.inRange === true ? 'in' : aimed.inRange === false ? 'out' : 'unknown'];
      reticleMat.color.setHex(tone); fireLine.material.color.setHex(tone);
      reticle.scale.setScalar(aimRadius);
    }
    flight.sync(items,next.movable || []);
    // The range bands, named, always around the ship whose weapons are shown (user request): with a
    // weapon picked, its reach in green (amber where it is too close, with Disadvantage); otherwise
    // every weapon of the selected ship, fainter. Each zone covers only its mount's arc.
    const reach=next.reach, shooter=reach?.zones?.length ? layout.points.get(reach.from) : null;
    const [x,,z]=shooter || layout.center, limits=sceneBoundaries(next.n), zones=shooter ? reach.zones : [], armed=!!reach?.armed;
    const yaw=shooter ? poses.get(reach.from)?.yaw ?? 0 : 0;
    // RingGeometry turns the other way once laid flat: world angle φ is θ = −φ.
    const zone=(inner,outer,color,opacity,sector)=>{
      const sweep=sector?[-sector[1],Math.PI/2]:[0,Math.PI*2];
      const band=new T.Mesh(new T.RingGeometry(inner,outer,128,1,...sweep).rotateX(-Math.PI/2),
        new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
      band.position.set(x,-.26,z);band.renderOrder=-1;marks.add(band);
    };
    for(const {bands:[low,high],mount} of zones){
      const sector=arcSector(mount,yaw);
      zone(low?limits[low-1]:0,limits[high],RANGE_TONE.in,armed?.1:.07,sector);
      if(armed && low) zone(0,limits[low-1],RANGE_TONE.unknown,.06,sector);
      if(sector) for(const a of sector) marks.add(trace([v([x,-.24,z]),v([x+Math.cos(a)*limits[high],-.24,z+Math.sin(a)*limits[high]])],RANGE_TONE.in,armed?.55:.3,true,false));
    }
    limits.forEach((r,i)=>{
      const inReach=zones.some(({bands})=>i>=bands[0] && i<=bands[1]), close=armed && !inReach && zones.some(({bands})=>i<bands[0]);
      marks.add(trace(ring(x,-.24,z,r),inReach?RANGE_TONE.in:close?RANGE_TONE.unknown:i===1?0x749da4:0x9186b7,inReach?(armed?.7:.45):close?.5:i===1?.38:.22,false,!zones.length));
      // Range bands are Corebook terms: they stay in English in both languages.
      label(BANDS[i],v([x,-.24,z+r]),'band'+(inReach?' reach':close?' close':''));
      labels.lastChild.dataset.noI18n='';
    });
    if (inspecting) followTarget();
    invalidate();
  }
  function lost(e){e.preventDefault();onLoss();}

  renderer.domElement.addEventListener('webglcontextlost',lost);
  overhead.addEventListener('change',invalidate);
  controls.addEventListener('change',invalidate);const ro=new ResizeObserver(resize);ro.observe(root);resize();
  return {update, camera:setCamera,
    dispose(){gone=true;clearTimeout(driftTimer);lighting.dispose();flight.dispose();cancelAnimationFrame(frame);ro.disconnect();overhead.dispose();controls.dispose();renderer.domElement.removeEventListener('webglcontextlost',lost);
      scene.remove(ships);reticle.traverse(o=>o.geometry?.dispose());reticleMat.dispose();fireLine.geometry.dispose();fireLine.material.dispose();cloak.dispose();shots.dispose();models.dispose();disposeObjects(scene);renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();labels.remove();}};
}
