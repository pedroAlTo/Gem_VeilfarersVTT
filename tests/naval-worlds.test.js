import test from 'node:test';
import assert from 'node:assert/strict';
import { createShipModels } from '../src/naval/models.js';

test('los mundos comparten los mapas por aspecto y liberan el relieve al cerrar la mesa', t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  const rock=fleet.contact('asteroid').children[0];
  const belt=fleet.contact('belt');
  assert.equal(belt.children.length,4);
  assert.ok(rock.geometry.attributes.position.count>belt.children[0].geometry.attributes.position.count);
  assert.equal(rock.material.normalMap,belt.children[0].material.normalMap);
  const moon=fleet.contact('moon').children[0];
  assert.notEqual(rock.material.map,moon.material.map);
  assert.equal(moon.material.normalMap.image.width,1024);
  assert.equal(moon.material.normalMap.image.height,512);
  const ocean=fleet.contact('planet:ocean');
  assert.ok(ocean.getObjectByName('clouds').userData.noPick);
  assert.equal(ocean.children[0].material.map,fleet.contact('planet:ocean').children[0].material.map);
  assert.ok(fleet.contact('planet:lava').children[0].material.emissiveMap);
  const sun=fleet.contact('star:yellow');
  assert.ok(sun.children.some(o=>o.isLineSegments && o.userData.noPick));
  const textures=[moon.material.normalMap,rock.material.map,rock.material.normalMap,
    ocean.getObjectByName('clouds').material.map,sun.children[0].material.map];
  let released=0;
  for(const tex of textures)tex.addEventListener('dispose',()=>released++);
  fleet.dispose();
  assert.equal(released,textures.length);
});

test('el gigante comparte el perfil de densidad entre los anillos y su sombra',t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  const world=fleet.contact('planet:gas');
  const rings=world.getObjectByName('rings'), body=rings.parent.children[0];
  const bands=rings.material.uniforms.bands.value;
  assert.ok(rings.userData.noPick);
  assert.equal(bands,body.material.uniforms.bands.value);
  const alpha=u=>bands.image.data[Math.floor(u*bands.image.width)*4+3];
  assert.ok(alpha(.64)<alpha(.45)*.15);
  assert.ok(alpha(.64)<alpha(.8)*.15);
  let disposed=0;
  bands.addEventListener('dispose',()=>disposed++);
  fleet.dispose();
  assert.equal(disposed,1);
});
