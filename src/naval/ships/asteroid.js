import * as T from 'three';

// Asteroids (v2.72, user request: «mejora el aspecto de los asteroides actuales… añade textura»).
// Rock built the same way on every table: a sphere bent by seeded 3D noise (lumps, a flattened side,
// craters), with a procedural regolith texture used as colour and relief. No image to download.

// Seeded value noise in 3D, smooth enough for the shape and cheap enough to build at load.
export function hash(x, y, z, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const fade = t => t * t * (3 - 2 * t);
function noise3(x, y, z, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
  const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz, seed);
  const lerp = (a, b, t) => a + (b - a) * t;
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), xf), x10 = lerp(c(0, 1, 0), c(1, 1, 0), xf);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), xf), x11 = lerp(c(0, 1, 1), c(1, 1, 1), xf);
  return lerp(lerp(x00, x10, yf), lerp(x01, x11, yf), zf);
}
export const fbm = (x, y, z, seed, octaves = 4) => {
  let sum = 0, amp = .5, f = 1;
  for (let i = 0; i < octaves; i++) { sum += amp * noise3(x * f, y * f, z * f, seed + i * 31); amp *= .5; f *= 2.03; }
  return sum;
};

// A lumpy rock of radius ~1. The displacement depends only on the direction of each vertex, so the
// split vertices of the polyhedron stay welded.
export function asteroidGeometry(seed = 1, detail = 4) {
  const geometry = new T.IcosahedronGeometry(1, detail);
  const p = geometry.attributes.position, dir = new T.Vector3();
  const craters = Array.from({ length: 5 }, (_, i) => ({
    at: new T.Vector3(hash(i, 1, seed, 7) - .5, hash(i, 2, seed, 7) - .5, hash(i, 3, seed, 7) - .5).normalize(),
    size: .22 + hash(i, 4, seed, 7) * .3, depth: .05 + hash(i, 5, seed, 7) * .07,
  }));
  const squash = new T.Vector3(1 + hash(1, 1, seed, 3) * .5, .7 + hash(2, 2, seed, 3) * .25, .8 + hash(3, 3, seed, 3) * .35);
  for (let i = 0; i < p.count; i++) {
    dir.fromBufferAttribute(p, i).normalize();
    let r = .78 + fbm(dir.x * 1.6 + 5, dir.y * 1.6 + 5, dir.z * 1.6 + 5, seed) * .5 + fbm(dir.x * 6 + 9, dir.y * 6 + 9, dir.z * 6 + 9, seed + 99, 3) * .1;
    for (const c of craters) {
      const d = dir.angleTo(c.at) / c.size;
      if (d < 1.25) r += d < 1 ? -c.depth * (1 - d * d) : c.depth * .6 * (1 - (d - 1) / .25); // bowl and raised rim
    }
    p.setXYZ(i, dir.x * r * squash.x, dir.y * r * squash.y, dir.z * r * squash.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Regolith: dust, darker stains, bright mineral flecks and small craters, tiled around the rock.
export function asteroidTexture(size = 256, seed = 11) {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) return null;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null; // no 2D canvas (tests, very old browsers): plain rock colour
  const image = ctx.createImageData(size, size), px = image.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Sampled on a torus so the texture tiles without a seam.
    const a = x / size * Math.PI * 2, b = y / size * Math.PI * 2;
    const nx = Math.cos(a) * 1.6, ny = Math.sin(a) * 1.6, nz = Math.cos(b) * 1.6 + Math.sin(b) * .9;
    const base = fbm(nx + 3, ny + 3, nz + Math.sin(b) * 1.6, seed, 5);
    const stain = fbm(nx * 2.4, ny * 2.4, nz * 2.4 + 7, seed + 5, 3);
    const fleck = hash(x, y, seed, 13) > .985 ? 40 : 0;
    const v = 70 + base * 95 - (stain > .58 ? (stain - .58) * 160 : 0) + fleck;
    const i = (y * size + x) * 4;
    px[i] = v * 1.02 + 6; px[i + 1] = v * .94 + 2; px[i + 2] = v * .86; px[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  // Small craters: a dark bowl with a lit rim.
  for (let k = 0; k < 26; k++) {
    const x = hash(k, 1, seed, 17) * size, y = hash(k, 2, seed, 17) * size, r = 2 + hash(k, 3, seed, 17) * 9;
    for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      const g = ctx.createRadialGradient(x + dx, y + dy, r * .2, x + dx, y + dy, r);
      g.addColorStop(0, 'rgba(20,16,14,.55)'); g.addColorStop(.75, 'rgba(30,24,20,.25)'); g.addColorStop(.9, 'rgba(210,190,170,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// One set of materials for every rock of the encounter (background belt and the Keeper's props).
export function createRockKit() {
  const texture = asteroidTexture();
  const relief = texture && texture.clone();
  if (relief) { relief.colorSpace = T.NoColorSpace; relief.needsUpdate = true; }
  const rock = new T.MeshStandardMaterial({ color: 0xb8aea4, roughness: .95, metalness: .04, map: texture, bumpMap: relief, bumpScale: 2.2 });
  const dark = new T.MeshStandardMaterial({ color: 0x8d8590, roughness: .97, metalness: .02, map: texture, bumpMap: relief, bumpScale: 2.6 });
  const shapes = [asteroidGeometry(3), asteroidGeometry(17), asteroidGeometry(41), asteroidGeometry(77, 3)];
  return {
    rock, dark, shapes,
    dispose() { shapes.forEach(g => g.dispose()); rock.dispose(); dark.dispose(); texture?.dispose(); relief?.dispose(); },
  };
}

// The Keeper's props. A single asteroid about the size of a corvette; a field of a dozen rocks.
export function buildAsteroid(kit) {
  const model = new T.Group(), body = new T.Mesh(kit.shapes[0], kit.rock);
  body.scale.setScalar(.85); body.rotation.set(.4, .9, .2);
  model.add(body); model.name = 'asteroid';
  return model;
}
export function buildAsteroidField(kit) {
  const model = new T.Group(); model.name = 'field';
  for (let i = 0; i < 13; i++) {
    const a = i * 2.39996, r = i === 0 ? 0 : .55 + (i % 4) * .42;
    const rock = new T.Mesh(kit.shapes[i % kit.shapes.length], i % 3 ? kit.rock : kit.dark);
    rock.position.set(Math.cos(a) * r * 1.3, ((i * 7) % 5 - 2) * .14, Math.sin(a) * r);
    rock.rotation.set(i * .7, a, i * .31);
    rock.scale.setScalar(i === 0 ? .55 : .16 + ((i * 5) % 7) * .05);
    model.add(rock);
  }
  return model;
}

// The asteroid belt around the encounter, now a scene element of its own (v2.73, user: «los
// asteroides que hay precargados no son seleccionables»): 36 rocks in four instanced batches on a
// ring of radius ~13–17 around its centre. The Keeper selects it, moves it, scales it or removes it.
export const BELT_RADIUS = 15;
export function buildBelt(kit) {
  const model = new T.Group(), obj = new T.Object3D();
  model.name = 'belt';
  const batches = kit.shapes.map((shape, i) => { const mesh = new T.InstancedMesh(shape, i === 3 ? kit.dark : kit.rock, 9); model.add(mesh); return mesh; });
  for (let i = 0; i < 36; i++) {
    const a = i * 2.39996, r = 13 + (i % 7) * .72 + ((i * 13) % 5) * .35;
    obj.position.set(r * Math.cos(a), -2.2 + (i % 5) * .9, r * Math.sin(a)); obj.rotation.set(i * .32, a, i * .17);
    const k = .16 + ((i * 7) % 9) * .05; obj.scale.set(k * (1 + (i % 3) * .25), k, k * (1 + (i % 2) * .3)); obj.updateMatrix();
    batches[i % 4].setMatrixAt(Math.floor(i / 4), obj.matrix);
  }
  batches.forEach(mesh => mesh.computeBoundingSphere());
  return model;
}
