import test from 'node:test';
import assert from 'node:assert/strict';
import { createShipModels } from '../src/naval/models.js';
import { panelTile } from '../src/naval/ships/panelTile.js';

function pilotMap(mesh) {
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  mesh.material.onBeforeCompile(shader);
  return shader.uniforms.pilotSkin?.value;
}

test('el casco comparte la capa metálica sin extender el visor al resto del caza', () => {
  const fleet = createShipModels();
  let releases = 0;
  try {
    const alloy = fleet.contact('fighter').getObjectByName('alloy');
    const { attributes: { decalUV, position }, index } = alloy.geometry;
    assert.equal(decalUV.count, position.count);
    const marked = i => decalUV.getX(index.getX(i)) > .5;
    let covered = 0;
    for (let i = 0; i < index.count; i += 3) {
      assert.equal(marked(i), marked(i + 1));
      assert.equal(marked(i), marked(i + 2));
      if (marked(i)) covered++;
    }
    assert.ok(covered > 0 && covered < index.count / 3);
    const map = pilotMap(alloy);
    assert.ok(map.isDataTexture && map.generateMipmaps);
    assert.equal(map, pilotMap(fleet.contact('fighter').getObjectByName('alloy')));
    assert.equal(pilotMap(fleet.contact('corvette').getObjectByName('alloy')), undefined);
    const { data } = map.image;
    assert.ok(data.some((value, i) => i % 4 === 3 && value < 60));
    assert.ok(data.some((value, i) => i % 4 === 3 && value > 120));
    map.addEventListener('dispose', () => releases++);
  } finally {
    fleet.dispose();
  }
  assert.equal(releases, 1);
});

test('el desgaste es reproducible, se concentra junto a las juntas y aumenta en chatarra', () => {
  function wear(family) {
    const paint = new Uint8Array(512 * 512 * 4);
    panelTile(family, paint, new Uint8Array(paint.length));
    return paint.filter((_, i) => i % 4 === 3);
  }
  const armour = wear('armour');
  const sum = bytes => bytes.reduce((n, value) => n + value, 0);
  assert.deepEqual(armour, wear('armour'));
  assert.ok(sum(wear('salvage')) > sum(armour));
  const band = y => sum(armour.subarray(y * 512, (y + 6) * 512));
  assert.ok(band(2) > band(40));
});
