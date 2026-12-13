import * as T from 'three';

// Clockwise around a hull looking from stern to nose. The long flat deck and chine break catch different lights.
const CHINES = [[-.67,1],[.67,1],[1,.48],[1,-.47],[.66,-1],[-.66,-1],[-1,-.47],[-1,.48]];
// A narrow chamfer along every chine (v2.75, user: «los diseños 3D son todavía un poco toscos»):
// each hard edge becomes a thin strip that catches the light, as on a machined hull. Measured on
// the unit section, so it narrows with the hull towards the nose.
const CHAMFER = .075;
const toward = (a, b, d) => { const dx = b[0]-a[0], dy = b[1]-a[1], l = Math.hypot(dx, dy) || 1; return [a[0]+dx/l*d, a[1]+dy/l*d]; };
const BEVELLED = CHINES.flatMap((p, k) => [toward(p, CHINES[(k+CHINES.length-1)%CHINES.length], CHAMFER), toward(p, CHINES[(k+1)%CHINES.length], CHAMFER)]);
const Y_AXIS = new T.Vector3(0, 1, 0);
const appendTriangle = (list, a, b, c) => { list.push(...a, ...b, ...c); };

function triangles(positions) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// The wide panels define the tangents at each side of a fillet. Join the
// panels only after computing normals, so reflections roll across the narrow
// strips without rounding off the flat decks or the end caps.
function loftGeometry(sections, [ox,oy,oz], profile) {
  const rings = sections.map(([x,w,h,y=0,z=0]) => profile.map(([side,up]) => [ox+x,oy+y+up*h,oz+z+side*w]));
  const vertices = [], indices = [];
  const rounded = profile === BEVELLED;
  const stride = 2 * rings.length;
  const strip = (left, right) => {
    for (let i=0; i<stride-2; i+=2) {
      const a = left+i, b = right+i;
      indices.push(a,b,b+2,a,b+2,a+2);
    }
  };
  for (let k=rounded ? 1 : 0; k<profile.length; k+=rounded ? 2 : 1) {
    const next = (k+1) % profile.length;
    const base = vertices.length / 3;
    for (const ring of rings) vertices.push(...ring[k], ...ring[next]);
    strip(base, base+1);
  }
  const capStart = vertices.length / 3;
  for (const [ring,reverse] of [[rings[0],true],[rings.at(-1),false]]) {
    const base = vertices.length / 3;
    ring.forEach(p => vertices.push(...p));
    for (let i=1; i<ring.length-1; i++) indices.push(base,base+(reverse?i+1:i),base+(reverse?i:i+1));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  if (rounded) {
    for (let base=0; base<capStart; base+=stride) strip(base+1, (base+stride)%capStart);
    geometry.setIndex(indices);
  }
  return geometry;
}

// A box with chamfered edges and corners: the edges catch the light instead of ending in a hard
// line. Very thin plates stay plain boxes (a chamfer there would not show).
export function chamferedBox(length, height, width) {
  const small = Math.min(length, height, width), c = Math.min(small * .16, .03);
  if (c < .003) return new T.BoxGeometry(length, height, width);
  const h = [length/2, height/2, width/2], i = h.map(v => v - c);
  // The corner points: on each axis's face, inset on the other two.
  // Each corner has one vertex per adjacent flat face. Reuse those 24
  // vertices for the bevels and corner triangles with the face tangents.
  const positions = [], normals = [], indices = [];
  const at = (axis, signs) => {
    const [x,y,z] = signs;
    const id = axis*8 + (x>0 ? 4 : 0) + (y>0 ? 2 : 0) + (z>0 ? 1 : 0);
    if (positions[3*id] !== undefined) return id;
    for (let k=0; k<3; k++) {
      positions[3*id+k] = signs[k] * (k === axis ? h[k] : i[k]);
      normals[3*id+k] = k === axis ? signs[k] : 0;
    }
    return id;
  };
  const faces = [];
  for (let axis = 0; axis < 3; axis++) for (const sign of [1,-1]) {
    const [u, v] = [0,1,2].filter(k => k !== axis);
    faces.push([[1,1],[1,-1],[-1,-1],[-1,1]].map(([a,b]) => { const s = [0,0,0]; s[axis] = sign; s[u] = a; s[v] = b; return at(axis, s); }));
  }
  for (const [p, q] of [[0,1],[0,2],[1,2]]) for (const a of [1,-1]) for (const b of [1,-1]) {
    const r = 3 - p - q, s = n => { const v = [0,0,0]; v[p] = a; v[q] = b; v[r] = n; return v; };
    faces.push([at(p, s(-1)), at(p, s(1)), at(q, s(1)), at(q, s(-1))]);
  }
  for (const x of [1,-1]) for (const y of [1,-1]) for (const z of [1,-1]) faces.push([0,1,2].map(axis => at(axis, [x,y,z])));
  for (const face of faces) {
    const [a,b,d] = face.map(id => new T.Vector3().fromArray(positions, id*3));
    const out = b.sub(a).cross(d.sub(a)).dot(a) > 0;
    for (let k=1; k<face.length-1; k++) indices.push(face[0], face[out ? k : k+1], face[out ? k+1 : k]);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

// Parts are authored individually. The finished miniature has one mesh per surface finish.
export class HullBuilder {
  constructor(materials, withOutline = false) {
    this.materials = materials;
    this.layers = new Map();
    this.outline = withOutline ? [] : null;
  }

  add(finish, geometry, traced = false) {
    if (traced && this.outline) this.trace(geometry.clone());
    const { layer, tint } = finish;
    if (!this.layers.has(layer)) this.layers.set(layer, { position: [], normal: [], color: [], uv: [], indices: [] });
    const batch = this.layers.get(layer);
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    const index = geometry.index;
    const base = batch.position.length/3;
    // Keep an optional decal on its own vertices inside the shared draw.
    // Zero tags undecorated parts, leaving (0,0) available on the image.
    const decal=geometry.getAttribute('decalUV');
    if (decal) batch.decalUV ??= new Array(base*2).fill(0);
    for (let i=0; i<(index?.count ?? position.count); i++) batch.indices.push(base+(index?index.getX(i):i));
    for (let j=0; j<position.count; j++) {
      const x = position.getX(j), y = position.getY(j), z = position.getZ(j);
      const nx = normal.getX(j), ny = normal.getY(j), nz = normal.getZ(j);
      batch.position.push(x,y,z);
      batch.normal.push(nx,ny,nz);
      batch.color.push(tint.r,tint.g,tint.b);
      if (batch.decalUV) batch.decalUV.push(decal ? 1+decal.getX(j) : 0, decal ? decal.getY(j) : 0);
      if (layer === 'paint') {
        // Planar projection in ship coordinates gives adjoining plates the same scale of detail.
        if (Math.abs(ny) >= Math.max(Math.abs(nx), Math.abs(nz))) batch.uv.push(x * .86, z * .86);
        else if (Math.abs(nz) >= Math.abs(nx)) batch.uv.push(x * .86, y * .86);
        else batch.uv.push(z * .86, y * .86);
      }
    }
    geometry.dispose();
  }

  // Each cross section is [x, half breadth, half height, centre y, centre z], in stern-to-bow order.
  loft(finish, sections, origin = [0,0,0], traced = false) {
    // The ghost outline keeps the plain chines: one line per edge, not two.
    if (traced && this.outline) this.trace(loftGeometry(sections, origin, CHINES));
    this.add(finish, loftGeometry(sections, origin, BEVELLED));
  }

  trace(geometry) {
    const edges = new T.EdgesGeometry(geometry, 29);
    for (const n of edges.getAttribute('position').array) this.outline.push(n);
    edges.dispose(); geometry.dispose();
  }

  box(finish, at, length, height, width) {
    this.add(finish, chamferedBox(length, height, width).translate(...at));
  }

  // An exposed plate, marking or window. Supply its outward normal so port and starboard can use the same points.
  plate(finish, points, outward = [0,1,0]) {
    const [a,b,c] = points.map(p => new T.Vector3(...p));
    const reverse = b.sub(a).cross(c.sub(a)).dot(new T.Vector3(...outward)) < 0;
    const face = [];
    for (let i = 1; i < points.length-1; i++) {
      appendTriangle(face, points[0], points[reverse ? i+1 : i], points[reverse ? i : i+1]);
    }
    this.add(finish, triangles(face));
  }

  strut(finish, a, b, radius, sides = 6) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b);
    const dir = end.clone().sub(start);
    const geometry = new T.CylinderGeometry(radius,radius,dir.length(),sides);
    geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y_AXIS,dir.normalize()));
    geometry.translate(...start.lerp(end,.5).toArray());
    this.add(finish,geometry);
  }

  // Revolved stepped metal. Profile runs along +X, except when it doubles back into a nozzle.
  turned(finish, at, profile, sides = 18, traced = false) {
    const points = profile.map(([x,r]) => new T.Vector2(r,x));
    // Round parts (16 sides or more) get a smoother outline; few sides stay a faceted shape.
    const geometry = new T.LatheGeometry(points, sides >= 16 ? Math.min(40, Math.round(sides*1.6)) : sides);
    geometry.rotateZ(-Math.PI/2).translate(...at);
    this.add(finish,geometry,traced);
  }

  // Three intersecting light sheets fade at their edges and when seen edge-on.
  exhaust(at, radius, length, tint) {
    if (!this.layers.has('plume')) this.layers.set('plume',{ position: [], normal: [], color: [], uv: [], boost: [] });
    const data = this.layers.get('plume'), [x,y,z] = at;
    // A view-facing halo packed into the same draw as the three exhaust sheets.
    // UVs in [2,3] mark the quad. Its normal.x stores the local nozzle radius.
    for (const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]) {
      data.position.push(x-radius*.48,y,z);
      data.boost.push(0,0,0);
      data.normal.push(radius,0,0);
      data.color.push(tint.r,tint.g,tint.b);
      data.uv.push(u+2,v);
    }
    for (let i=0; i<3; i++) {
      const angle = i*Math.PI/3, dy = Math.cos(angle), dz = Math.sin(angle);
      for (const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]) {
        const offset = (2*v-1)*radius*1.5;
        data.position.push(x-u*length,y+dy*offset,z+dz*offset);
        // Each nozzle has its own exit plane. Only move the trailing edge.
        data.boost.push(-u*length,0,0);
        data.normal.push(0,-dz,dy);
        data.color.push(tint.r,tint.g,tint.b);
        data.uv.push(u,v);
      }
    }
  }

  finish(name) {
    const model = new T.Group();
    model.name = name;
    for (const [layer, data] of this.layers) {
      const geometry = new T.BufferGeometry();
      if (data.indices) geometry.setIndex(data.indices);
      for (const key of ['position','normal','color','uv']) {
        if (data[key]?.length) geometry.setAttribute(key,new T.Float32BufferAttribute(data[key],key==='uv'?2:3));
      }
      if (data.boost) {
        geometry.morphTargetsRelative = true;
        geometry.morphAttributes.position = [new T.Float32BufferAttribute(data.boost,3)];
      }
      if (data.decalUV) geometry.setAttribute('decalUV',new T.Float32BufferAttribute(data.decalUV,2));
      geometry.computeBoundingSphere();
      const mesh = new T.Mesh(geometry,this.materials[layer]);
      mesh.name = layer;
      if (layer === 'plume') mesh.renderOrder = 1;
      if (layer === 'clear') mesh.renderOrder = 2;
      model.add(mesh);
    }
    return model;
  }

  traceNozzle(at, radius) {
    if (!this.outline) return;
    const [x,y,z] = at, sides = 18;
    for (let i=0; i<sides; i++) {
      const a=2*Math.PI*i/sides, b=2*Math.PI*(i+1)/sides;
      this.outline.push(x,y+radius*Math.cos(a),z+radius*Math.sin(a), x,y+radius*Math.cos(b),z+radius*Math.sin(b));
    }
  }

  wireframe() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.outline,3));
    return new T.LineSegments(geometry,this.materials.outline);
  }
}

// A flat part with thickness, drawn as an outline in (along, across) and laid flat
// (across → ±Z), then tilted and placed. The outline may be mirrored freely.
// `bevel` (v2.75) rounds its edges inside the same outline and thickness: a wing or a prow plate
// with a machined edge instead of a sawn card.
export function slab(b, finish, outline, thickness, at, tilt = [0,0,0], bevel = 0) {
  const shape = new T.Shape(outline.map(([u,v]) => new T.Vector2(u,v)));
  const bt = Math.min(bevel, thickness * .42);
  const geometry = bevel
    ? new T.ExtrudeGeometry(shape, { depth: thickness - 2*bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2 })
    : new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(Math.PI/2).translate(0, thickness/2 - bt, 0);
  geometry.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...tilt)));
  geometry.translate(...at);
  geometry.deleteAttribute('uv');
  b.add(finish, geometry);
}

// A thin two-faced plate between four corners.
export function panel(b, finish, corners, thickness = .01) {
  const [a, c, d] = corners.map(p => new T.Vector3(...p));
  const n = c.clone().sub(a).cross(d.clone().sub(a)).normalize();
  for (const s of [1,-1]) {
    b.plate(finish, corners.map(p => new T.Vector3(...p).addScaledVector(n, s*thickness/2).toArray()), n.clone().multiplyScalar(s).toArray());
  }
}

// A curved plate with thickness between four corners (in order around it), bowed out by `bulge`
// towards `outward` across its height: an armour skirt or a shell plate rather than flat card.
// Smooth normals inside each face; the rim closes the two faces.
export function curvedPanel(b, finish, corners, outward, bulge, thickness = .01, rows = 5, cols = 3) {
  const [a, c, d, e] = corners.map(p => new T.Vector3(...p));
  const out = new T.Vector3(...outward).normalize();
  const at = (u, v) => {
    const top = a.clone().lerp(c, u), bottom = e.clone().lerp(d, u);
    return top.lerp(bottom, v).addScaledVector(out, bulge * Math.sin(Math.PI * v * .85));
  };
  const positions = [], indices = [], side = cols + 1;
  for (const s of [1, -1]) {
    const base = positions.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) positions.push(...at(i/cols, j/rows).addScaledVector(out, s*thickness/2).toArray());
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const p = base + j*side + i, q = p + side;
      if (s > 0) indices.push(p, q, p+1, p+1, q, q+1); else indices.push(p, p+1, q, p+1, q+1, q);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Make sure the first face looks out: flip the whole plate if it was built facing in.
  const n = new T.Vector3().fromBufferAttribute(geometry.getAttribute('normal'), 0);
  if (n.dot(out) < 0) { const idx = geometry.index.array; for (let k = 0; k < idx.length; k += 3) [idx[k+1], idx[k+2]] = [idx[k+2], idx[k+1]]; geometry.computeVertexNormals(); }
  b.add(finish, geometry);
  // The rim, as thin edge strips between the two faces.
  const rim = [];
  const ring = [...Array.from({length: cols+1}, (_, i) => [i/cols, 0]), ...Array.from({length: rows}, (_, j) => [1, (j+1)/rows]),
    ...Array.from({length: cols}, (_, i) => [1-(i+1)/cols, 1]), ...Array.from({length: rows-1}, (_, j) => [0, 1-(j+1)/rows])];
  for (let k = 0; k < ring.length; k++) {
    const [u0, v0] = ring[k], [u1, v1] = ring[(k+1) % ring.length];
    const p0 = at(u0, v0), p1 = at(u1, v1);
    const o = out.clone().multiplyScalar(thickness/2);
    const quad = [p0.clone().add(o), p1.clone().add(o), p1.clone().sub(o), p0.clone().sub(o)];
    const centre = at(.5, .5), mid = p0.clone().add(p1).multiplyScalar(.5);
    const n2 = quad[1].clone().sub(quad[0]).cross(quad[3].clone().sub(quad[0]));
    const order = n2.dot(mid.sub(centre)) > 0 ? [0,1,2,0,2,3] : [0,2,1,0,3,2];
    for (const i of order) rim.push(...quad[i].toArray());
  }
  b.add(finish, triangles(rim));
}
