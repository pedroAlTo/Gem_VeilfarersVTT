import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { chamferedBox, HullBuilder } from '../src/naval/ships/geometry.js';
import { paint } from '../src/naval/ships/materials.js';
import { cockpit } from '../src/naval/ships/fighterCockpit.js';

test('los biseles comparten los vértices de las caras y mantienen la orientación exterior', () => {
  const box = chamferedBox(.8, .14, .3);
  const { position, normal } = box.attributes;
  assert.equal(position.count, 24);
  assert.equal(box.index.count, 44 * 3);
  const edges = new Map();
  for (let i=0; i<box.index.count; i+=3) {
    const ids = [0,1,2].map(j => box.index.getX(i+j));
    const [a,b,c] = ids.map(j => new Vector3().fromBufferAttribute(position, j));
    const outward = b.sub(a).cross(c.sub(a)).normalize();
    assert.ok(outward.dot(a) > 0);
    for (const [k,id] of ids.entries()) {
      assert.ok(outward.dot(new Vector3().fromBufferAttribute(normal,id)) > .5);
      const edge = [id, ids[(k+1)%3]].sort((u,v)=>u-v).join('/');
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
    }
  }
  for (const count of edges.values()) assert.equal(count, 2);
  box.dispose();
});

test('la sección biselada conserva la cubierta plana, los extremos y el contorno de arrastre', () => {
  const builder = new HullBuilder({}, true);
  builder.loft(paint(0xffffff), [[-1,.25,.1],[1,.25,.1]], [0,0,0], true);
  const { position, normal, indices } = builder.layers.get('paint');
  assert.equal(position.length/3, 64);
  assert.equal(indices.length/3, 60);
  assert.ok(builder.outline.length > 0);
  for (let i=0; i<position.length; i+=3) {
    const [x,y] = position.slice(i,i+2);
    const [nx,ny,nz] = normal.slice(i,i+3);
    assert.ok(Math.abs(Math.hypot(nx,ny,nz)-1)<1e-6);
    if (nx) assert.equal(nx,x);
    else if (Math.abs(y)>.0999) assert.equal(ny,Math.sign(y));
  }
});

test('la cúpula del caza mantiene reflejos simétricos a ambos lados', () => {
  const builder = new HullBuilder({});
  cockpit(builder);
  const {position, normal} = builder.layers.get('glass');
  const reflections = new Set();
  for (let i=0; i<position.length; i+=3) {
    const [x,y,z] = position.slice(i,i+3);
    const [nx,ny,nz] = normal.slice(i,i+3);
    assert.ok(Math.abs(Math.hypot(nx,ny,nz)-1)<1e-6 && ny>=0);
    if (z<0) reflections.add([x,y,-z,nx,ny,-nz].join('/'));
    if (z>0) assert.ok(reflections.delete([x,y,z,nx,ny,nz].join('/')));
  }
  assert.equal(reflections.size,0);
});
