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
