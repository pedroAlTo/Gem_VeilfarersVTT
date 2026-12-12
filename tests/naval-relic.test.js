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
