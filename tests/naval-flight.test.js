import test from 'node:test';
import assert from 'node:assert/strict';
import { Object3D, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { elevationOf, GRAZING, turnGrip } from '../src/naval/turnGrip.js';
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

test('el agarre ↻ gira la nave lo mismo que el ratón desde cualquier cámara, también bajo la mesa', () => {
  const W=1600, H=1000;
  for (const [position,shipAt] of [[[10,7,12],[0,0,0]],[[15,7,0.01],[2,0,-1]],[[0,22,0.01],[0,0,0]],
    [[10,-7,12],[0,0,0]],[[-12,4,3],[1,0,2]],[[14,1.5,4],[0,0,0]],[[6,-1.2,-9],[0,0,0]]]) {
    const camera=new PerspectiveCamera(55,W/H,.1,200);
    camera.position.set(...position);camera.lookAt(...shipAt);camera.updateMatrixWorld();
    const screen=v=>{const p=v.clone().project(camera);return new Vector2((p.x+1)*W/2,(1-p.y)*H/2);};
    const ray=p=>{const r=new Raycaster();r.setFromCamera({x:p.x*2/W-1,y:1-p.y*2/H},camera);return r.ray;};
    const pose=poseAt(shipAt,0), center=screen(new Vector3(...shipAt));
    const grip=turnGrip(camera,pose,center);
    // The pointer sweeps one radian counter-clockwise (seen from above) around the ship.
    const pointer=t=>screen(new Vector3(shipAt[0]+2*Math.cos(t),shipAt[1],shipAt[2]-2*Math.sin(t)));
    let turn=0, previous=grip(pointer(0),ray(pointer(0)));
    for (let i=1;i<=20;i++) {
      const p=pointer(i/20), bearing=grip(p,ray(p));
      turn+=angleDelta(previous,bearing);previous=bearing;
    }
    // Almost edge-on the grip reads a flattened ellipse: same direction, approximate amount.
    const ok=Math.abs(elevationOf(camera))>=GRAZING ? Math.abs(turn-1)<1e-6 : turn>.6 && turn<1.6;
    assert.ok(ok, `cámara ${position}: giro ${turn.toFixed(3)}`);
  }
});

test('colocar una burbuja copiada de la nave más allá de 90° no la refleja', () => {
  const ship=new Object3D(), bubble=new Object3D();
  ship.rotation.y=2.5;
  bubble.quaternion.copy(ship.quaternion);
  bubble.rotation.set(0,2.6,0);
  const nose=new Vector3(1,0,0).applyQuaternion(bubble.quaternion);
  assert.ok(Math.abs(nose.x-Math.cos(2.6))<1e-9 && Math.abs(nose.z+Math.sin(2.6))<1e-9);
});
