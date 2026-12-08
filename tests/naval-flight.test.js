import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createShields, sectors } from '../src/naval/shields.js';
import { BANDS, BAND_KM } from '../src/naval/encounter.js';
import { radii } from '../src/naval/layout.js';
import { bandAt, rangeKm } from '../src/naval/formation.js';
import { scenePositionForBand } from '../src/spaceCombatRules.js';
import { angleDelta, poseAt, worldPoint } from '../src/naval/pose.js';

test('la regla es continua entre bandas y respeta las distancias nominales de ambas vistas', () => {
  for (const ares of [false,true]) {
    for (const [i,band] of BANDS.entries()) {
      const length=ares?scenePositionForBand(band).radius:radii[i];
      assert.equal(bandAt(length,ares),band);
      assert.ok(Math.abs(rangeKm(length,ares)-BAND_KM[i])<1e-8);
    }
    for(let i=1;i<=240;i++) assert.ok(rangeKm(i/10,ares)>rangeKm((i-1)/10,ares));
  }
});

test('la altura Z es vertical y el giro de 359° a 1° recorre el arco corto sin cabeceo', () => {
  const pose={x:7,y:3,z:-2,yaw:1};
  assert.deepEqual(worldPoint(pose),[7,-2,-3]);
  assert.deepEqual(poseAt(worldPoint(pose),pose.yaw),pose);
  const rad=Math.PI/180;
  assert.ok(Math.abs(angleDelta(359*rad,rad)-2*rad)<1e-8);
});

test('las cuatro cúpulas siguen el rumbo y agotar una cara no atenúa las otras naves', t => {
  const shields=createShields();
  t.after(()=>shields.dispose());
  const a=shields.make([1,1,1]),b=shields.make([1,1,1]);
  assert.deepEqual(a.children.map(c=>c.name),sectors);
  shields.paint(a,{slots:{fore:0}});
  shields.paint(b,{slots:{fore:3}});
  const centers=[[1,0,0],[0,0,1],[-1,0,0],[0,0,-1]];
  for(const [i,part] of a.children.entries()) {
    assert.equal(part.material.transparent,true);
    assert.equal(part.material.depthWrite,false);
    assert.equal(part.geometry,b.children[i].geometry);
    const pos=part.geometry.attributes.position;
    const middle=new Vector3().fromBufferAttribute(pos,(pos.count-1)/2);
    assert.ok(part.localToWorld(middle).distanceTo(new Vector3(...centers[i]))<1e-5);
  }
  assert.ok(a.children[0].material.uniforms.strength.value<b.children[0].material.uniforms.strength.value);
  a.rotation.y=Math.PI/2;
  const nose=a.children[0].localToWorld(new Vector3(1,0,0));
  assert.ok(nose.distanceTo(new Vector3(0,0,-1))<1e-5);
});
