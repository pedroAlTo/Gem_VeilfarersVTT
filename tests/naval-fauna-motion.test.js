import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { faunaMotion } from '../src/naval/faunaMotion.js';

test('rolling keeps the contact heading and resumes from the previous bank', () => {
  for (const kind of ['voidKraken', 'starEater']) {
    const root = new T.Group(), mesh = new T.Mesh();
    root.add(mesh);
    root.rotation.y = 1.2;
    const gait = faunaMotion(kind, root);
    gait.start(6).sample(1, 1);
    const bank = mesh.parent.rotation.x;
    assert.ok(bank > Math.PI);
    gait.start(3).sample(0, 0);
    assert.equal(mesh.parent.rotation.x, bank);
    assert.equal(root.rotation.y, 1.2);
    gait.dispose();
    assert.equal(mesh.parent, root);
  }
});

test('one Leviathan can swim and settle while a second instance stays still', () => {
  const mesh = new T.Mesh(), original = mesh.material;
  const root = new T.Group();
  root.add(mesh);
  const other = root.clone(), otherMesh = other.children[0];
  const gait = faunaMotion('leviathan', root), resting = faunaMotion('leviathan', other);
  const swim = gait.start(5);
  swim.sample(.4, .4);
  assert.notEqual(mesh.parent.position.z, 0);
  assert.equal(otherMesh.parent.position.z, 0);
  assert.notEqual(mesh.material, otherMesh.material);
  swim.sample(1, 1);
  assert.ok(mesh.parent.position.z === 0);
  gait.dispose();
  resting.dispose();
  assert.equal(mesh.material, original);
  assert.equal(otherMesh.material, original);
});

test('los monstruos comparten piel e iris sin acoplar su giro ni añadir propulsores', async t => {
  const {createShipModels} = await import('../src/naval/models.js');
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  const irises = new Set();
  let disposed = 0;
  for (const kind of ['voidKraken', 'starEater']) {
    const active = fleet.contact(kind), still = fleet.contact(kind);
    assert.equal(active.getObjectByName('plume'), undefined);
    assert.equal(active.children.length, 4);
    const skin = active.getObjectByName('paint').material.map;
    assert.equal(skin.image.width, 512);
    assert.equal(skin, still.getObjectByName('paint').material.map);
    const eyes = active.getObjectByName('glass');
    assert.equal(eyes.geometry.attributes.uv.count, eyes.geometry.attributes.position.count);
    assert.ok(eyes.geometry.attributes.uv.array.every(v => v >= 0 && v <= 1));
    assert.equal(eyes.material.map, eyes.material.emissiveMap);
    assert.equal(eyes.material.map, still.getObjectByName('glass').material.map);
    irises.add(eyes.material.map);
    eyes.material.map.addEventListener('dispose', () => disposed++);
    const motion = faunaMotion(kind, active);
    motion.start(4).sample(.5, .5);
    assert.ok(active.getObjectByName('Fauna body').rotation.x > 0);
    assert.equal(still.getObjectByName('Fauna body'), undefined);
    motion.dispose();
    assert.equal(eyes.parent, active);
  }
  assert.equal(irises.size, 2);
  fleet.dispose();
  assert.equal(disposed, 2);
});

test('los brazos se flexionan por instancia y conservan la pose al cambiar de detalle', async t => {
  const {createShipModels}=await import('../src/naval/models.js');
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  const camera=new T.OrthographicCamera(-8,8,5,-5,.01,100);
  camera.position.z=10;
  camera.updateMatrixWorld();
  const triangles=model=>model.children.reduce((sum,m)=>sum+m.geometry.index.count/3,0);
  assert.equal(fleet.tentacles(fleet.contact('leviathan')),undefined);
  for(const kind of ['voidKraken','starEater']) {
    const model=fleet.contact(kind), other=fleet.contact(kind);
    const rig=fleet.tentacles(model), skin=model.getObjectByName('paint');
    const full=triangles(model), near=skin.geometry;
    const gait=faunaMotion(kind,model);
    model.rotation.y=.73;
    gait.start(5).sample(.4,.4);
    const body=skin.parent, roll=body.rotation.x;
    assert.ok(rig.update(camera,650,0,true,false));
    const first=skin.morphTargetInfluences.slice();
    rig.update(camera,650,100,true,false);
    const weights=skin.morphTargetInfluences.slice();
    assert.notDeepEqual(weights,first);
    assert.deepEqual(other.getObjectByName('paint').morphTargetInfluences,[0,0,0,0]);
    assert.equal(model.getObjectByName('glass').morphTargetInfluences,undefined);
    const vertex=new T.Vector3(), rest=new T.Vector3();
    const displaced=i=>skin.getVertexPosition(i,vertex).distanceTo(rest.fromBufferAttribute(near.attributes.position,i));
    assert.equal(displaced(0),0);
    let max=0;
    for(let i=0;i<near.attributes.position.count;i++) max=Math.max(max,displaced(i));
    assert.ok(max>.05);
    rig.setDetail(135);
    const low=skin.geometry;
    assert.notEqual(low,near);
    assert.ok(triangles(body)<full*.35);
    rig.setDetail(160);
    assert.equal(skin.geometry,low);
    fleet.tentacles(other).setDetail(120);
    assert.equal(other.getObjectByName('paint').geometry,low);
    rig.setDetail(195);
    assert.equal(skin.geometry,near);
    assert.deepEqual(skin.morphTargetInfluences,weights);
    assert.equal(model.rotation.y,.73);
    assert.equal(body.rotation.x,roll);
    const perspective=new T.PerspectiveCamera(60,1,.1,150);
    perspective.position.z=90;
    perspective.updateMatrixWorld();
    assert.equal(rig.update(perspective,600,200,false,false),false);
    assert.equal(rig.far,true);
    assert.equal(rig.update(camera,650,300,false,true),false);
    assert.equal(rig.far,false);
    model.position.x=100;
    assert.equal(rig.update(camera,650,400,false,false),false);
    let disposed=0;
    low.addEventListener('dispose',()=>disposed++);
    t.after(()=>assert.equal(disposed,1));
    gait.dispose();
  }
});
