import * as T from 'three';
import { fbm, hash } from './asteroid.js';

// Scenery of the Keeper (v2.73, user: «añade elementos tipo nebulosa espacial, estrella (soles),
// planetas…»). Everything is drawn in code (canvas textures, no image to download), once per look,
// and shared by every copy in the encounter. Parts that only decorate (glows, haloes, clouds) carry
// userData.noPick so they never steal a click from a ship behind them.

// A canvas texture painted pixel by pixel; null without a 2D canvas (tests): plain colours then.
function paint(width, height, pixel) {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext?.('2d');
  if (!ctx) return null;
  canvas.width = width; canvas.height = height;
  const image = ctx.createImageData(width, height), px = image.data, out = [0, 0, 0, 255];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    out[3] = 255;
    pixel(x / width, y / height, out, x, y);
    const i = (y * width + x) * 4;
    px[i] = out[0]; px[i + 1] = out[1]; px[i + 2] = out[2]; px[i + 3] = out[3];
  }
  ctx.putImageData(image, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = t => Math.max(0, Math.min(1, t));
const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const blend = (out, a, b, t) => { for (let k = 0; k < 3; k++) out[k] = mix(a[k], b[k], clamp01(t)); };
// Noise sampled on a cylinder: the texture wraps around the sphere without a seam.
const around = (u, v, f, seed, octaves = 4) => fbm(Math.cos(u * Math.PI * 2) * f + 9, v * f * 2.2 + 3, Math.sin(u * Math.PI * 2) * f + 9, seed, octaves);

// A soft round glow (stars, haloes).
function glowTexture(size = 128) {
  return paint(size, size, (u, v, out) => {
    const a = clamp01(1 - Math.hypot(u - .5, v - .5) * 2);
    out[0] = out[1] = out[2] = 255; out[3] = 255 * Math.pow(a, 2.2);
  });
}
// A wisp of gas for the nebula: noise faded towards the edge.
function cloudTexture(seed, size = 128) {
  return paint(size, size, (u, v, out) => {
    const d = Math.hypot(u - .5, v - .5) * 2, edge = clamp01(1 - d);
    const n = fbm(u * 4 + seed, v * 4, seed * .37, seed, 5);
    out[0] = out[1] = out[2] = 255; out[3] = 255 * clamp01((n - .28) * 1.9) * edge * edge;
  });
}
// A fresnel rim: the atmosphere of a planet, the corona of a star.
function rimMaterial(color, power = 2.6, strength = 1) {
  return new T.ShaderMaterial({
    uniforms: { color: { value: new T.Color(color) }, power: { value: power }, strength: { value: strength } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 color; uniform float power; uniform float strength; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), power) * strength; gl_FragColor = vec4(color * f, f); }',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });
}
const decorative = object => { object.userData.noPick = true; return object; };

// --- Stars -----------------------------------------------------------------------------------
export const STAR_LOOKS = {
  yellow: { label: 'Amarilla', core: 0xfff0c2, hot: 0xffffff, cool: 0xffa23c, glow: 0xffb45a, light: 0xffd9a0 },
  red: { label: 'Enana roja', core: 0xffa070, hot: 0xffd2a8, cool: 0xc8321a, glow: 0xff5a32, light: 0xff9a70 },
  blue: { label: 'Gigante azul', core: 0xdbe6ff, hot: 0xffffff, cool: 0x5f86ff, glow: 0x7aa2ff, light: 0xc4d6ff },
  white: { label: 'Enana blanca', core: 0xffffff, hot: 0xffffff, cool: 0xb8c8ff, glow: 0xe0e8ff, light: 0xf2f4ff },
};
export function buildStar(look = 'yellow') {
  const tone = STAR_LOOKS[look] || STAR_LOOKS.yellow, hot = rgb(tone.hot), cool = rgb(tone.cool);
  // Granulation: bright cells and darker lanes, a few sunspots.
  const surface = paint(256, 128, (u, v, out) => {
    const cells = around(u, v, 6, 21, 3), lanes = around(u, v, 2.2, 5, 4);
    blend(out, cool, hot, cells * 1.1 + lanes * .5 - .15);
    if (around(u, v, 1.4, 77, 3) > .72 && Math.abs(v - .5) < .3) { out[0] *= .55; out[1] *= .45; out[2] *= .4; }
  });
  const halo = glowTexture();
  const body = new T.Mesh(new T.SphereGeometry(1.6, 48, 32), new T.MeshBasicMaterial({ color: tone.core, map: surface, toneMapped: false }));
  const corona = decorative(new T.Mesh(new T.SphereGeometry(1.72, 48, 32), rimMaterial(tone.glow, 1.6, 1.6)));
  const glow = decorative(new T.Sprite(new T.SpriteMaterial({ map: halo, color: tone.glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, opacity: .85 })));
  glow.scale.setScalar(9);
  const flare = decorative(new T.Sprite(new T.SpriteMaterial({ map: halo, color: tone.core, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, opacity: .9 })));
  flare.scale.setScalar(4.6);
  // The star lights what is near it (ships, planets) without washing out the rest of the table.
  const light = new T.PointLight(tone.light, 34, 36, 1.3);
  const model = new T.Group(); model.name = 'star';
  model.add(body, corona, glow, flare, light);
  return { model, dispose() { surface?.dispose(); halo?.dispose(); [body, corona, glow, flare].forEach(o => o.material.dispose()); } };
}

// --- Planets -----------------------------------------------------------------------------------
export const PLANET_LOOKS = {
  rocky: { label: 'Rocoso', air: 0xc9b9a6 },
  gas: { label: 'Gigante gaseoso', air: 0xffcf9a, ring: true },
  ice: { label: 'Helado', air: 0xbfe6ff },
  ocean: { label: 'Oceánico', air: 0x7fb6ff },
  lava: { label: 'Volcánico', air: 0xff7a3a },
  desert: { label: 'Desértico', air: 0xffc78a },
};
function planetSurface(look) {
  const P = {
    rocky: [rgb(0x4d4640), rgb(0x8d8174), rgb(0xb8ab98)], gas: [rgb(0x8a5a36), rgb(0xd8a874), rgb(0xf3e2c4)],
    ice: [rgb(0x7f9fb8), rgb(0xcfe4f2), rgb(0xffffff)], ocean: [rgb(0x0f2e66), rgb(0x2f6a3a), rgb(0xb59a6a)],
    lava: [rgb(0x1a1210), rgb(0x3d2a22), rgb(0xff6a1f)], desert: [rgb(0x8a4d26), rgb(0xcf8a4c), rgb(0xf0c48a)],
  }[look] || [rgb(0x4d4640), rgb(0x8d8174), rgb(0xb8ab98)];
  const [low, mid, high] = P;
  return paint(384, 192, (u, v, out, x, y) => {
    if (look === 'gas') {
      // Bands bent by turbulence, and a storm.
      const t = around(u, v, 2.4, 13, 4), band = Math.sin((v + t * .18) * 34) * .5 + .5, fine = Math.sin((v + t * .1) * 120) * .5 + .5;
      blend(out, low, high, band * .7 + fine * .2 + t * .3 - .1);
      const sx = Math.min(Math.abs(u - .3), 1 - Math.abs(u - .3)) / .07, sy = (v - .62) / .035, storm = sx * sx + sy * sy;
      if (storm < 1) blend(out, out.slice(0, 3), rgb(0xb4462a), (1 - storm) * .85);
      return;
    }
    const h = around(u, v, 1.8, 31, 5), detail = around(u, v, 7, 47, 3);
    const lat = Math.abs(v - .5) * 2;
    if (look === 'ocean') {
      if (h > .52) blend(out, mid, high, (h - .52) * 5 + detail * .3); else blend(out, low, rgb(0x2a63a8), h * 1.6);
      if (lat > .84) blend(out, out.slice(0, 3), [245, 250, 255], (lat - .84) * 8);
      const cloud = around(u + .1, v, 3.2, 91, 4);
      if (cloud > .55) blend(out, out.slice(0, 3), [250, 252, 255], (cloud - .55) * 3.2);
      return;
    }
    if (look === 'lava') {
      blend(out, low, mid, h * 1.4 + detail * .4 - .3);
      const crack = Math.abs(around(u, v, 3.4, 63, 4) - .5);
      if (crack < .035) blend(out, out.slice(0, 3), high, 1 - crack / .035);
      return;
    }
    if (look === 'ice') {
      blend(out, mid, high, h * .9 + detail * .5 - .2);
      const crack = Math.abs(around(u, v, 4, 71, 3) - .5);
      if (crack < .02) blend(out, out.slice(0, 3), low, .7 * (1 - crack / .02));
      return;
    }
    blend(out, low, look === 'desert' ? high : mid, h * 1.3 + detail * .5 - .35);
    if (look === 'rocky' && hash(x, y, 5, 3) > .996) blend(out, out.slice(0, 3), [30, 26, 24], .8);
    if (look === 'desert') { const dune = Math.sin(u * 220 + h * 30) * .5 + .5; blend(out, out.slice(0, 3), mid, dune * .25); if (lat > .9) blend(out, out.slice(0, 3), [250, 244, 236], (lat - .9) * 10); }
  });
}
// Only a volcanic world glows on its night side: its cracks, as an emissive map.
function lavaGlow() {
  return paint(384, 192, (u, v, out) => {
    const crack = Math.abs(around(u, v, 3.4, 63, 4) - .5), k = crack < .035 ? 1 - crack / .035 : 0;
    out[0] = 255 * k; out[1] = 110 * k; out[2] = 30 * k;
  });
}
function ringTexture() {
  return paint(256, 4, (u, v, out, x) => {
    const n = hash(x, 1, 9, 5), band = Math.sin(u * 60) * .5 + .5;
    out[0] = 220; out[1] = 196; out[2] = 160;
    out[3] = 255 * clamp01((.25 + band * .5 + n * .25) * (u < .08 || u > .95 ? .2 : 1) * (Math.abs(u - .62) < .03 ? .15 : 1));
  });
}
export function buildPlanet(look = 'rocky') {
  const kind = PLANET_LOOKS[look] ? look : 'rocky';
  const map = planetSurface(kind), glow = kind === 'lava' ? lavaGlow() : null;
  const surface = new T.MeshStandardMaterial({ map, roughness: kind === 'ocean' || kind === 'ice' ? .55 : .9, metalness: 0,
    ...(glow ? { emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 1.4 } : {}) });
  const body = new T.Mesh(new T.SphereGeometry(1.8, 64, 40), surface);
  body.rotation.z = .22;
  const air = decorative(new T.Mesh(new T.SphereGeometry(1.92, 64, 40), rimMaterial(PLANET_LOOKS[kind].air, 2.8, kind === 'rocky' ? .45 : 1.1)));
  const model = new T.Group(); model.name = 'planet';
  model.add(body, air);
  let rings = null, ringMap = null;
  if (PLANET_LOOKS[kind].ring) {
    // Concentric bands: the texture runs from the inner to the outer edge.
    const geometry = new T.RingGeometry(2.5, 4.1, 96, 1), uv = geometry.attributes.uv, p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 2.5) / 1.6, .5);
    ringMap = ringTexture();
    rings = new T.Mesh(geometry, new T.MeshStandardMaterial({ map: ringMap, color: ringMap ? 0xffffff : 0xcbb894, transparent: true, side: T.DoubleSide, roughness: .9, depthWrite: false }));
    rings.rotation.set(-Math.PI / 2 + .38, 0, .22);
    model.add(rings);
  }
  return { model, dispose() { map?.dispose(); glow?.dispose(); ringMap?.dispose(); surface.dispose(); air.material.dispose(); rings?.material.dispose(); } };
}

// --- Moons: cratered grey rock, with the asteroids' regolith -------------------------------------
export function buildMoon(kit) {
  // Grey dust over the same regolith as the rocks.
  const material = new T.MeshStandardMaterial({ color: 0xa6b0c4, roughness: .97, metalness: 0, map: kit.rock.map, bumpMap: kit.rock.bumpMap, bumpScale: 1.8 });
  const body = new T.Mesh(new T.SphereGeometry(.95, 48, 32), material);
  body.rotation.set(.3, .8, .1);
  const model = new T.Group(); model.name = 'moon';
  model.add(body);
  return { model, dispose() { material.dispose(); } };
}

// --- Nebulae -------------------------------------------------------------------------------------
export const NEBULA_LOOKS = {
  violet: { label: 'Violeta', colors: [0x9b5cff, 0xff5fc8, 0x5a7dff] },
  blue: { label: 'Azul', colors: [0x3f8cff, 0x5fe0ff, 0x8a6cff] },
  crimson: { label: 'Carmesí', colors: [0xff4a5a, 0xff9a4a, 0xb03aff] },
  green: { label: 'Esmeralda', colors: [0x2fe0a0, 0x7cff6a, 0x2a9cff] },
};
export function buildNebula(look = 'violet') {
  const tone = NEBULA_LOOKS[look] || NEBULA_LOOKS.violet;
  const clouds = [cloudTexture(3), cloudTexture(8), cloudTexture(14)];
  const model = new T.Group(); model.name = 'nebula';
  const materials = [];
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996, r = i === 0 ? 0 : .8 + (i % 5) * .62;
    const material = new T.SpriteMaterial({ map: clouds[i % 3], color: tone.colors[i % 3], transparent: true, depthWrite: false,
      blending: T.AdditiveBlending, opacity: .2 + hash(i, 2, 7, 3) * .22, rotation: hash(i, 3, 7, 3) * Math.PI * 2 });
    materials.push(material);
    const wisp = decorative(new T.Sprite(material));
    wisp.position.set(Math.cos(a) * r * 1.3, ((i * 7) % 5 - 2) * .28, Math.sin(a) * r);
    wisp.scale.setScalar(3.2 + hash(i, 1, 7, 3) * 3.4);
    model.add(wisp);
  }
  // Embedded stars in the gas.
  const count = 60, spots = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = hash(i, 1, 4, 9) * Math.PI * 2, r = Math.sqrt(hash(i, 2, 4, 9)) * 4.2;
    spots.set([Math.cos(a) * r * 1.3, (hash(i, 3, 4, 9) - .5) * 1.4, Math.sin(a) * r], i * 3);
  }
  const dust = decorative(new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(spots, 3)),
    new T.PointsMaterial({ color: 0xffffff, size: .07, transparent: true, opacity: .85, depthWrite: false, blending: T.AdditiveBlending })));
  model.add(dust);
  // An invisible core to select it: the gas itself never takes a click.
  const core = new T.Mesh(new T.SphereGeometry(1.1, 12, 8), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  core.name = 'nebula-core';
  model.add(core);
  return { model, dispose() { clouds.forEach(c => c?.dispose()); materials.forEach(m => m.dispose()); dust.material.dispose(); core.material.dispose(); } };
}
