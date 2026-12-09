import * as T from 'three';

// Clockwise around a hull looking from stern to nose. The long flat deck and chine break catch different lights.
const CHINES = [[-.67,1],[.67,1],[1,.48],[1,-.47],[.66,-1],[-.66,-1],[-1,-.47],[-1,.48]];
const Y_AXIS = new T.Vector3(0, 1, 0);
const appendTriangle = (list, a, b, c) => { list.push(...a, ...b, ...c); };

function triangles(positions) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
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
    if (traced && this.outline) {
      const edges = new T.EdgesGeometry(geometry, 29);
      const points = edges.getAttribute('position').array;
      for (const n of points) this.outline.push(n);
      edges.dispose();
    }
    const { layer, tint } = finish;
    if (!this.layers.has(layer)) this.layers.set(layer, { position: [], normal: [], color: [], uv: [], indices: [] });
    const batch = this.layers.get(layer);
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    const index = geometry.index;
    const base = batch.position.length/3;
    for (let i=0; i<(index?.count ?? position.count); i++) batch.indices.push(base+(index?index.getX(i):i));
    for (let j=0; j<position.count; j++) {
      const x = position.getX(j), y = position.getY(j), z = position.getZ(j);
      const nx = normal.getX(j), ny = normal.getY(j), nz = normal.getZ(j);
      batch.position.push(x,y,z);
      batch.normal.push(nx,ny,nz);
      batch.color.push(tint.r,tint.g,tint.b);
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
    const [ox,oy,oz] = origin;
    const rings = sections.map(([x,w,h,y=0,z=0]) => CHINES.map(([side,up]) => [ox+x,oy+y+up*h,oz+z+side*w]));
    // Bevels keep a hard edge at each chine, while the two triangles of a tapered panel
    // share normals. This prevents a diagonal facet from cutting across a painted plate.
    const vertices = [], indices = [];
    for (let k = 0; k < CHINES.length; k++) {
      const next = (k + 1) % CHINES.length;
      const base = vertices.length / 3;
      rings.forEach((ring,i) => {
        vertices.push(...ring[k],...ring[next]);
        if (!i) return;
        const a = base + (i-1)*2;
        indices.push(a,a+1,a+3,a,a+3,a+2);
      });
    }
    for (const [ring,reverse] of [[rings[0],true],[rings.at(-1),false]]) {
      const base = vertices.length / 3;
      ring.forEach(p => vertices.push(...p));
      for (let i=1; i<ring.length-1; i++) {
        indices.push(base,base+(reverse?i+1:i),base+(reverse?i:i+1));
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    this.add(finish,geometry,traced);
  }

  box(finish, at, length, height, width) {
    this.add(finish, new T.BoxGeometry(length, height, width).translate(...at));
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
    const geometry = new T.LatheGeometry(points,sides);
    geometry.rotateZ(-Math.PI/2).translate(...at);
    this.add(finish,geometry,traced);
  }

  // Three intersecting light sheets fade at their edges and when seen edge-on.
  exhaust(at, radius, length, tint) {
    if (!this.layers.has('plume')) this.layers.set('plume',{ position: [], normal: [], color: [], uv: [] });
    const data = this.layers.get('plume'), [x,y,z] = at;
    for (let i=0; i<3; i++) {
      const angle = i*Math.PI/3, dy = Math.cos(angle), dz = Math.sin(angle);
      for (const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]) {
        const offset = (2*v-1)*radius*1.5;
        data.position.push(x-u*length,y+dy*offset,z+dz*offset);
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
export function slab(b, finish, outline, thickness, at, tilt = [0,0,0]) {
  const shape = new T.Shape(outline.map(([u,v]) => new T.Vector2(u,v)));
  const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(Math.PI/2).translate(0, thickness/2, 0);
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
