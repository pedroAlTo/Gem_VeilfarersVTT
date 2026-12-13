import { machineWorld } from './machineWorld.js';
import { ringWorld } from './ringWorld.js';
import * as T from 'three';
import { regolith } from './regolith.js';
import { stellarPlasma } from './stellar.js';
import { worldMaps } from './worlds.js';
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
const clamp01 = t => Math.max(0, Math.min(1, t));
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
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = isOrthographic ? vec3(0.,0.,1.) : normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 color; uniform float power; uniform float strength; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(max(0.,1.0 - abs(dot(normalize(vN), normalize(vV)))), power) * strength; gl_FragColor = vec4(color * f, f); }',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });
}
const decorative = object => { object.userData.noPick = true; return object; };

// --- Stars -----------------------------------------------------------------------------------
export const STAR_LOOKS = {
  yellow: { label: 'Amarilla', core: 0xff910c, hot: 0xffffce, cool: 0x810d00, glow: 0xffb45a, light: 0xffd9a0 },
  red: { label: 'Enana roja', core: 0xf4310c, hot: 0xffdda1, cool: 0x470117, glow: 0xff5a32, light: 0xff9a70 },
  blue: { label: 'Gigante azul', core: 0x448dff, hot: 0xe7fbff, cool: 0x1d1571, glow: 0x7aa2ff, light: 0xc4d6ff },
  white: { label: 'Enana blanca', core: 0xc0d7ff, hot: 0xffffff, cool: 0x5d70b5, glow: 0xe0e8ff, light: 0xf2f4ff },
};
export function buildStar(look = 'yellow') {
  return stellarPlasma(STAR_LOOKS[look] || STAR_LOOKS.yellow);
}

// --- Planets -----------------------------------------------------------------------------------
export const PLANET_LOOKS = {
  rocky: { label: 'Rocoso', air: 0xc9b9a6 },
  cyber: { label: 'Cibernético' },
  gas: { label: 'Gigante gaseoso', air: 0xffcf9a, ring: true },
  ice: { label: 'Helado', air: 0xbfe6ff },
  ocean: { label: 'Oceánico', air: 0x7fb6ff },
  lava: { label: 'Volcánico', air: 0xff7a3a },
  desert: { label: 'Desértico', air: 0xffc78a },
};
export function buildPlanet(look = 'rocky') {
  const kind = PLANET_LOOKS[look] ? look : 'rocky';
  if(kind==='cyber')return machineWorld();
  const {map,normalMap,glow,clouds}=worldMaps(kind);
  if(PLANET_LOOKS[kind].ring) return ringWorld(map);
  const surface = new T.MeshStandardMaterial({ map, normalMap, roughness: kind === 'ocean' || kind === 'ice' ? .76 : .9, metalness: 0,
    ...(glow ? { emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 1.4 } : {}) });
  const body = new T.Mesh(new T.SphereGeometry(1.8, 64, 40), surface);
  body.rotation.z = .22;
  const air = decorative(new T.Mesh(new T.SphereGeometry(1.844, 64, 40), rimMaterial(PLANET_LOOKS[kind].air, 2.8, kind === 'rocky' ? .45 : 1.1)));
  const model = new T.Group(); model.name = 'planet';
  model.add(body, air);
  let sky;
  if(clouds){
    sky=decorative(new T.Mesh(new T.SphereGeometry(1.819,64,40),
      new T.MeshStandardMaterial({map:clouds,transparent:true,depthWrite:false,roughness:1})));
    sky.rotation.copy(body.rotation);
    sky.name='clouds';
    model.add(sky);
  }
  return { model, dispose() {
    map.dispose(); normalMap?.dispose(); clouds?.dispose(); sky?.material.dispose(); glow?.dispose();
    surface.dispose(); air.material.dispose();
  } };
}

export function buildMoon() {
  const {map,normalMap}=regolith(true);
  const material = new T.MeshStandardMaterial({roughness:.98,map,normalMap});
  const body = new T.Mesh(new T.SphereGeometry(.95,80,48),material);
  body.rotation.set(.3, .8, .1);
  const model = new T.Group(); model.name = 'moon';
  model.add(body);
  return { model, dispose() { map.dispose(); normalMap.dispose(); material.dispose(); } };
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
