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
    ocean.getObjectByName('clouds').material.map,sun.children[0].material.uniforms.field.value];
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

test('la corona usa la textura de la fotosfera y deja pasar la selección',t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  for(const look of ['yellow','blue','red','white']){
    const star=fleet.contact('star:'+look);
    const [body,corona,loops,light]=star.children;
    assert.ok(light.isPointLight && light.intensity===34);
    assert.ok(corona.userData.noPick && loops.userData.noPick);
    assert.equal(corona.material.depthWrite,false);
    assert.equal(corona.material.uniforms.field.value,body.material.uniforms.field.value);
    assert.equal(body.material.uniforms.field.value.image.width,1024);
    assert.equal(loops.geometry.attributes.color.count,loops.geometry.attributes.position.count);
  }
});

test('el mundo cibernético comparte sus distritos y no duplica el coste de sus torres',t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  const a=fleet.contact('planet:cyber'),b=fleet.contact('planet:cyber');
  const meshes=[];
  a.traverse(o=>{if(o.isMesh)meshes.push(o);});
  assert.equal(meshes.length,3);
  assert.equal(a.getObjectByName('alloy').geometry,b.getObjectByName('alloy').geometry);
  const surface=meshes.find(o=>o.material.emissiveMap).material;
  const textures=[surface.map,surface.normalMap,surface.emissiveMap];
  let released=0;
  for(const tex of textures){
    assert.equal(tex.image.width,2048);
    assert.equal(tex.image.height,1024);
    tex.addEventListener('dispose',()=>released++);
  }
  fleet.dispose();
  assert.equal(released,3);
});
