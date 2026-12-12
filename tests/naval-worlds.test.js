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
