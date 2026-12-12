import test from 'node:test';
import assert from 'node:assert/strict';
import { createShipModels } from '../src/naval/models.js';

test('el pecio conserva la fractura y comparte una sola malla de restos por modelo', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  const wreck = fleet.contact('derelict');
  const twin = fleet.contact('derelict');
  const cloud = wreck.getObjectByName('drift');
  assert.notEqual(cloud, twin.getObjectByName('drift'));
  assert.equal(cloud.geometry, twin.getObjectByName('drift').geometry);
  const { position, shard } = cloud.geometry.attributes;
  assert.equal(shard.count, position.count);
  assert.equal(new Set(Array.from({ length: shard.count }, (_, i) => shard.getW(i))).size, 88);
  const hull = wreck.getObjectByName('paint').geometry.attributes.position;
  const sides = new Set();
  for (let i = 0; i < hull.count; i++) {
    const x = hull.getX(i);
    assert.ok(Math.abs(x) > .36);
    sides.add(Math.sign(x));
  }
  assert.equal(sides.size, 2);
  const shader = { uniforms: {}, vertexShader: '#include <beginnormal_vertex>\n#include <begin_vertex>' };
  cloud.material.onBeforeCompile(shader);
  cloud.material.onBeforeRender();
  assert.ok(shader.uniforms.driftTime.value > 0);
  let released = 0;
  cloud.material.addEventListener('dispose', () => released++);
  fleet.dispose();
  assert.equal(released, 1);
});

test('los acabados Solari comparten mapas de 1024 y el Predador usa su propio metal', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  function finish(id) {
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    fleet.contact(id).getObjectByName('paint').material.onBeforeCompile(shader);
    return shader.uniforms;
  }
  const a = finish('aurum'), b = finish('gloria'), c = finish('predator');
  for (const map of ['pigmentTile', 'finishTile', 'fineNormals']) {
    assert.equal(a[map].value, b[map].value);
    assert.notEqual(a[map].value, c[map].value);
    for (const u of [a, c]) {
      assert.equal(u[map].value.image.width, 1024);
      assert.equal(u[map].value.image.height, 1024);
    }
  }
  assert.ok(!a.inlayMetal.value.equals(c.inlayMetal.value));
});

test('la destrucción conserva el diseño sin alterar el casco original ni duplicar los restos',t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  const live=fleet.contact('predator').getObjectByName('paint').geometry.attributes.position;
  const before=live.array.slice();
  const wreck=fleet.contact('wreck:predator'),other=fleet.contact('wreck:predator');
  assert.deepEqual(live.array,before);
  assert.equal(wreck.getObjectByName('plume'),undefined);
  assert.equal(wreck.getObjectByName('drift').geometry,other.getObjectByName('drift').geometry);
  const hull=wreck.getObjectByName('alloy').geometry;
  assert.equal(hull,other.getObjectByName('alloy').geometry);
  assert.notEqual(hull,fleet.contact('wreck:gloria').getObjectByName('alloy').geometry);
  assert.equal(fleet.contact('wreck').getObjectByName('alloy').geometry,
    fleet.contact('wreck:corvette').getObjectByName('alloy').geometry);
  assert.ok(hull.attributes.position.array.every(Number.isFinite));
  assert.equal(hull.attributes.position.count,hull.attributes.color.count);
});
