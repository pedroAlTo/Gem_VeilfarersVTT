import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { createShipModels } from '../src/naval/models.js';

test('los contactos conservan sus propias posiciones y comparten las mallas hasta cerrar la escena', t => {
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  const a=fleet.contact('ship'), b=fleet.contact('ship');
  assert.notEqual(a,b);
  a.position.x=12;
  assert.equal(b.position.x,0);
  for(let i=0;i<a.children.length;i++) {
    assert.equal(a.children[i].geometry,b.children[i].geometry);
    assert.equal(a.children[i].material,b.children[i].material);
  }
  const released=new Map();
  const watch=resource=>resource.addEventListener('dispose',()=>released.set(resource,(released.get(resource)||0)+1));
  const skin=b.getObjectByName('paint');
  const resources=[skin.geometry,skin.material,skin.material.map,skin.material.bumpMap,skin.material.envMap,fleet.ghost.geometry];
  resources.forEach(watch);
  a.clear();
  assert.equal(released.size,0);
  fleet.dispose();
  fleet.dispose();
  for(const resource of resources) assert.equal(released.get(resource),1);
});

test('las miniaturas miran a +X, el escape queda a popa y la proyección solo dibuja el casco', t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  for(const model of [fleet.own,fleet.contact('ship'),fleet.contact('fighter')]) {
    const bounds=new Box3().setFromObject(model);
    assert.ok(bounds.max.x>1 && bounds.min.x< -1);
    const plume=new Box3().setFromObject(model.getObjectByName('plume'));
    assert.ok(plume.max.x<0);
    for (const mesh of model.children) {
      const g=mesh.geometry;
      assert.ok(g.attributes.position.count>0);
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      assert.equal(g.attributes.normal.count,g.attributes.position.count);
      assert.equal(g.attributes.color.count,g.attributes.position.count);
    }
  }
  const ghost=new Box3().setFromObject(fleet.ghost);
  assert.ok(fleet.ghost.isLineSegments && ghost.max.x>1.5 && ghost.min.x< -1.5);
  assert.ok(ghost.min.x>new Box3().setFromObject(fleet.own).min.x);
  assert.ok(new Box3().setFromObject(fleet.contact('ship')).getSize(new Vector3()).z>ghost.getSize(new Vector3()).z);
});

test('el caza conserva el perfil ancho, la cabina adelantada y las dos estelas en cinco mallas compartidas', t=>{
  const fleet = createShipModels();
  t.after(()=>fleet.dispose());
  const first = fleet.contact('fighter'), second = fleet.contact('fighter');
  assert.equal(first.children.length,5);
  const skin = first.getObjectByName('paint');
  assert.equal(skin.geometry,second.getObjectByName('paint').geometry);
  assert.notEqual(skin.geometry,fleet.contact('ship').getObjectByName('paint').geometry);
  // Measure the resting silhouette, excluding the full range of the boost morph.
  const bounds = new Box3().setFromObject(first,true);
  const size = bounds.getSize(new Vector3());
  assert.ok(size.z / size.x > .73 && size.z / size.x < .85);
  assert.ok(Math.abs(bounds.min.z + bounds.max.z) < .001);
  assert.ok(new Box3().setFromObject(first.getObjectByName('glass')).min.x > 0);
  const exhaust = first.getObjectByName('plume').geometry.attributes.position;
  const sides = new Set();
  for (let i=0; i<exhaust.count; i++) sides.add(Math.sign(exhaust.getZ(i)));
  assert.deepEqual(sides,new Set([-1,1]));
  let releases = 0;
  skin.geometry.addEventListener('dispose',()=>releases++);
  fleet.dispose();
  assert.equal(releases,1);
});

test('los cinco cascos nuevos tienen geometría propia, motores a popa y mallas compartidas', t => {
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  const skins=new Set();
  for(const kind of ['gunship','aura','arboris','errante','xiphos']){
    const model=fleet.contact(kind), copy=fleet.contact(kind);
    assert.equal(fleet.key(kind),kind);
    assert.ok(model.children.length<=5);
    assert.ok(new Box3().setFromObject(model.getObjectByName('plume')).max.x<0);
    for(const mesh of model.children){
      assert.equal(mesh.geometry,copy.getObjectByName(mesh.name).geometry);
      for(const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
    }
    skins.add(model.getObjectByName('alloy').geometry);
  }
  assert.equal(skins.size,5);
});

test('los materiales de flota comparten texturas por familia y se liberan con la escena', t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  function tiles(kind){
    const material=fleet.contact(kind).getObjectByName('alloy').material;
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    material.onBeforeCompile(shader);
    return shader.uniforms;
  }
  const a=tiles('aurum'), g=tiles('gloria'), leaf=tiles('arboris');
  assert.equal(a.pigmentTile.value,g.pigmentTile.value);
  assert.notEqual(a.tileScale.value,g.tileScale.value);
  assert.notEqual(leaf.finishTile.value,g.finishTile.value);
  let released=0;
  a.finishTile.value.addEventListener('dispose',()=>released++);
  fleet.dispose();
  assert.equal(released,1);
});

test('acabados orgánicos separados, ciudad nocturna y placas de alta resolución', t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  function maps(kind,layer){
    const material=fleet.contact(kind).getObjectByName(layer).material;
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    material.onBeforeCompile(shader);
    return shader.uniforms.finishTile.value;
  }
  const wood=maps('arboris','alloy'), leaves=maps('arboris','paint');
  assert.notEqual(wood,leaves);
  assert.match(wood.name,/wood/);
  assert.match(leaves.name,/foliage/);
  assert.equal(maps('krill','paint').image.width,1024);
  assert.match(maps('xiphos','alloy').name,/elytra/);
  const city=maps('celeste','glass').image.data;
  assert.ok(city.some((v,i)=>i%4===3 && v>100));
  assert.ok(city.some((v,i)=>i%4===3 && !v));
  const body=fleet.contact('leviathan');
  assert.match(maps('leviathan','paint').name,/abyss/);
  for(const mesh of body.children)assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
});

test('cada diseño usa normales lineales compartidas y solo la piel del Leviatán lleva iris', t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  function uniforms(mesh){
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    mesh.material.onBeforeCompile(shader);
    return shader.uniforms;
  }
  for(const kind of ['freighter','corvette','fighter','aurum','gloria','celeste','gunship','kryx','errante',
    'predator','krill','xiphos','aura','arboris','voidKraken','starEater','leviathan','scrap:solar','scrap:cargo','scrap:debris']){
    const model=fleet.contact(kind);
    for(const mesh of model.children.filter(m=>['alloy','paint'].includes(m.name))){
      const {fineNormals,irisDecal}=uniforms(mesh);
      assert.ok(fineNormals?.value?.isDataTexture,kind);
      assert.equal(fineNormals.value.colorSpace,'');
      assert.equal(fineNormals.value.generateMipmaps,true);
      assert.equal(Boolean(irisDecal),kind==='leviathan' && mesh.name==='paint');
    }
  }
  const skin=()=>uniforms(fleet.contact('leviathan').getObjectByName('paint'));
  const first=skin(),second=skin();
  assert.equal(first.fineNormals.value,second.fineNormals.value);
  assert.equal(first.irisDecal.value,second.irisDecal.value);
  let releases=0;
  for(const texture of [first.fineNormals.value,first.irisDecal.value])texture.addEventListener('dispose',()=>releases++);
  fleet.dispose();
  assert.equal(releases,2);
});

test('la iluminación local se comparte por diseño y se libera al cerrar la mesa', t=>{
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  function volume(kind, layer) {
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    fleet.contact(kind).getObjectByName(layer).material.onBeforeCompile(shader);
    return shader.uniforms.hullVolume.value;
  }
  const fighter=volume('fighter','paint');
  assert.equal(fighter,volume('fighter','alloy'));
  assert.notEqual(fighter,volume('corvette','paint'));
  assert.ok(fighter.image.data.some((value,i)=>i%4===3 && value>0));
  assert.ok(fighter.image.data.some((value,i)=>i%4!==3 && value>0));
  let releases=0;
  fighter.addEventListener('dispose',()=>releases++);
  fleet.dispose();
  assert.equal(releases,1);
});

test('Aura-Ω conserva las velas cerradas y reutiliza los mapas de nácar entre instancias', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  const ship = fleet.contact('aura');
  const paint = ship.getObjectByName('paint');
  const crystal = ship.getObjectByName('glass');
  assert.equal(paint.material.map.image.width, 1024);
  assert.equal(paint.material.map.image.height, 1024);
  assert.equal(fleet.contact('aura').getObjectByName('paint').material.map, paint.material.map);
  assert.ok(paint.material.iridescence > 0);
  assert.equal(crystal.material.transparent, false);
  // A backwards winding on a mirrored sail makes one face vanish in the hangar.
  const { position, normal } = paint.geometry.attributes;
  const lobes = new Set();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (x < -1.6 && Math.abs(y) > .12) {
      lobes.add([Math.sign(y), Math.sign(z)].join(','));
      assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal, i).length() - 1) < .001);
    }
  }
  assert.equal(lobes.size, 4);
  const triangles = ship.children.reduce((sum, { geometry }) =>
    sum + (geometry.index ?? geometry.attributes.position).count / 3, 0);
  assert.ok(triangles <= 32000);
});

test('cada tobera conserva su halo y el origen de la estela durante el impulso', t => {
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  for(const kind of ['predator','gloria','freighter','fighter']) {
    const plume=fleet.contact(kind).getObjectByName('plume');
    const other=fleet.contact(kind).getObjectByName('plume');
    const {position,uv}=plume.geometry.attributes;
    const roots=new Set(), vertex=new Vector3();
    for(const power of [.42,1.04,0]) {
      plume.morphTargetInfluences[0]=power;
      assert.equal(other.morphTargetInfluences[0],0);
      for(let i=0;i<position.count;i++) {
        const u=uv.getX(i);
        plume.getVertexPosition(i,vertex);
        if(u===0) roots.add(position.getX(i));
        if(u===1 && power>0) assert.ok(vertex.x<position.getX(i));
        else assert.equal(vertex.x,position.getX(i));
        assert.equal(vertex.y,position.getY(i));
        assert.equal(vertex.z,position.getZ(i));
      }
    }
    if(kind==='predator'||kind==='gloria') assert.ok(roots.size>1);
  }
});
