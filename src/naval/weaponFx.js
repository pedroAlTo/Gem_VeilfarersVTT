// Shots on the 3D naval table (user request): each kind of weapon has its own look.
// - laser: a steady beam reaches the target, holds for a moment with a slight flicker and fades.
// - missile: a cluster leaves the ship, curls back in every direction and then dives at the target.
// - plasma: a short, bright bolt crosses the distance and bursts on the target.
// - kinetic (railguns, autocannons, slugs): a quick burst of tracers.
// A hit flashes the target's shield; a miss passes beside it and is lost in space.
// Everything here is additive light: no depth writes, no tone mapping, cleaned up when it ends.
import * as T from 'three';

const UP = new T.Vector3(0, 1, 0);
const SIDE_COLOR = { crew: { laser: 0x7ff3ff, plasma: 0x8affd2, kinetic: 0xffd58a }, enemy: { laser: 0xff5470, plasma: 0xff8a3d, kinetic: 0xffc46b } };
const SHIELD_RADIUS = 1.1;
let glowTexture = null;
// A soft round glow, drawn once and shared by every sprite.
function glow() {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g) {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.22, 'rgba(255,255,255,.7)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  }
  glowTexture = new T.CanvasTexture(canvas);
  return glowTexture;
}
const light = color => ({ color, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
const sprite = (color, size) => { const s = new T.Sprite(new T.SpriteMaterial({ ...light(color), map: glow() })); s.scale.setScalar(size); return s; };
const clamp01 = x => Math.max(0, Math.min(1, x));
// The same scatter on every table: the pseudo-random numbers come from the shot's revision.
function seeded(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const randomUnit = rand => { const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z); return new T.Vector3(r * Math.cos(a), z, r * Math.sin(a)); };
const bezier = (p0, p1, p2, p3, s, out) => {
  const k = 1 - s;
  return out.set(0, 0, 0).addScaledVector(p0, k * k * k).addScaledVector(p1, 3 * k * k * s).addScaledVector(p2, 3 * k * s * s).addScaledVector(p3, s * s * s);
};

// The target's shield bubble: an ellipsoid (its scale) turned with the ship (its quaternion).
// Where a shot coming from `toward` meets it, the surface normal there, and the point on the unit
// sphere it corresponds to (to lay the shield's mesh over the bubble).
export function shellHit(toward, shell) {
  const { center, quaternion: q, scale: k } = shell;
  const d = toward.clone().sub(center).applyQuaternion(q.clone().invert());
  if (d.lengthSq() < 1e-8) d.set(1, 0, 0);
  const unit = new T.Vector3(d.x / k.x, d.y / k.y, d.z / k.z).normalize();
  const at = new T.Vector3(unit.x * k.x, unit.y * k.y, unit.z * k.z).applyQuaternion(q).add(center);
  const normal = new T.Vector3(unit.x / k.x, unit.y / k.y, unit.z / k.z).applyQuaternion(q).normalize();
  return { at, normal, unit };
}
// Where the shot ends: on the shield bubble facing the shooter, or (a miss) beside the target and on.
function aim(from, to, hit, rand, shell) {
  const dir = to.clone().sub(from); const dist = Math.max(.5, dir.length()); dir.normalize();
  if (hit) { const h = shellHit(from, shell); return { dir: h.at.clone().sub(from).normalize(), dist: h.at.distanceTo(from), end: h.at, surface: h }; }
  const side = new T.Vector3().crossVectors(dir, UP); if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize().multiplyScalar((rand() < .5 ? -1 : 1) * (1.6 + rand() * .6));
  const past = to.clone().add(side).add(new T.Vector3(0, (rand() - .5) * .8, 0));
  const missDir = past.clone().sub(from).normalize();
  return { dir: missDir, dist: past.distanceTo(from) + 3.5, end: from.clone().addScaledVector(missDir, past.distanceTo(from) + 3.5), miss: true };
}

export function createWeaponFx(scene) {
  const root = new T.Group(); root.name = 'weapon-fx'; scene.add(root);
  let shots = [];

  // One light for every impact: a flash that lights the hulls around it. It is always in the scene
  // (at zero) so that adding it never makes three.js rebuild its materials mid-combat.
  const flashLight = new T.PointLight(0xffffff, 0, 8, 1.6);
  root.add(flashLight);

  // An impact (user request «mejora los impactos»): a white-hot core and a glow, sparks thrown
  // back off the shield, the shield itself lighting up as a mesh around the hit with ripples
  // running over it, and (explosives) a fireball that leaves a puff of smoke.
  // `linger`: a laser keeps burning the same point, so its sparks and ripples keep coming.
  // Returns age => alive, the age in seconds since the shot landed (negative: still on its way).
  function impact(group, { at, shell, surface, color, rand, strength = 1, explosive = false, linger = 0, shield = true, mesh = shield }) {
    const normal = surface ? surface.normal.clone() : at.clone().sub(shell.center).normalize();
    if (!Number.isFinite(normal.x) || normal.lengthSq() < 1e-6) normal.set(0, 1, 0);
    const size = (shell.scale.x + shell.scale.y + shell.scale.z) / 3;
    const parts = new T.Group(); parts.visible = false; group.add(parts);
    const core = sprite(explosive ? 0xffe2b8 : 0xffffff, .3), halo = sprite(explosive ? 0xff7a2e : color, .6);
    halo.material.userData.peak = explosive ? .5 : .85;
    core.position.copy(at); halo.position.copy(at); parts.add(core, halo);
    // The shield: its mesh shows around the hit, and rings run over it.
    const facing = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), normal);
    const ripples = shield ? [0, .12].map(delay => {
      const r = new T.Mesh(new T.RingGeometry(.86, 1, 48), new T.MeshBasicMaterial({ ...light(color), side: T.DoubleSide }));
      r.quaternion.copy(facing); r.position.copy(at).addScaledVector(normal, .02); r.userData.delay = delay; parts.add(r); return r;
    }) : [];
    // The shield's mesh lights up around the hit, laid over the bubble itself (same ellipsoid).
    const cap = mesh && surface ? new T.Mesh(new T.SphereGeometry(1, 26, 14, 0, Math.PI * 2, 0, .75), new T.MeshBasicMaterial({ ...light(color), wireframe: true })) : null;
    if (cap) {
      const bubble = new T.Group(); bubble.position.copy(shell.center); bubble.quaternion.copy(shell.quaternion); bubble.scale.copy(shell.scale).multiplyScalar(1.015);
      cap.quaternion.setFromUnitVectors(UP, surface.unit); bubble.add(cap); parts.add(bubble);
    }
    // Sparks thrown back off the hit (a laser keeps throwing them while it burns).
    const count = Math.round(28 * Math.max(.5, strength)) + (linger ? 30 : 0), life = .6;
    const sparks = Array.from({ length: count }, () => ({
      v: normal.clone().addScaledVector(randomUnit(rand), .95).normalize().multiplyScalar((1.4 + rand() * 3.4) * Math.max(.6, strength)),
      birth: rand() * linger }));
    const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    const dots = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(positions, 3)).setAttribute('color', new T.BufferAttribute(colors, 3)),
      new T.PointsMaterial({ ...light(0xffffff), size: .085, vertexColors: true }));
    dots.frustumCulled = false; parts.add(dots);
    const hot = new T.Color(explosive ? 0xffc27a : 0xffffff).lerp(new T.Color(color), explosive ? .15 : .45);
    // Explosives: a fireball, then smoke drifting off the shield.
    const fire = explosive ? sprite(0xff9a3c, .3) : null, smoke = explosive ? new T.Sprite(new T.SpriteMaterial({ color: 0x5b5250, map: glow(), transparent: true, depthWrite: false, opacity: 0 })) : null;
    if (fire) { fire.position.copy(at); smoke.position.copy(at); parts.add(fire, smoke); }
    const end = Math.max(explosive ? 1.4 : .9, linger + life + .1), spot = new T.Vector3();
    return age => {
      parts.visible = age >= 0 && age < end;
      if (!parts.visible) return age < end;
      const flash = clamp01(1 - age / (linger ? linger + .25 : .3));
      core.scale.setScalar((.35 + Math.min(age, .1) * 9) * strength * (explosive ? .55 : 1) * (linger ? 1 + .2 * Math.sin(age * 60) : 1)); core.material.opacity = flash;
      halo.scale.setScalar((.8 + clamp01(age / .5) * 2.2) * strength); halo.material.opacity = clamp01(1 - age / (linger + .7)) * halo.material.userData.peak;
      for (const r of ripples) { // a laser sends a ring every 0.3 s while it burns
        const local = age - r.userData.delay, a = linger && local < linger ? (local % .3) / .3 : clamp01(local / .55);
        r.visible = local >= 0 && (local < .55 || (linger && local < linger + .3));
        r.scale.setScalar((.15 + a * 1.25 * strength) * size / 1.3); r.material.opacity = (1 - a) * .8;
      }
      if (cap) cap.material.opacity = .34 * clamp01(1 - age / (linger + .75)) * (1 + .3 * Math.sin(age * 40));
      for (let i = 0; i < count; i++) {
        const sp = sparks[i], a = age - sp.birth, live = a >= 0 && a < life, w = live ? 1 - a / life : 0;
        spot.copy(at).addScaledVector(sp.v, Math.max(0, a) * (1 - Math.max(0, a) * .55));
        positions.set([spot.x, spot.y, spot.z], i * 3);
        colors.set([hot.r * w, hot.g * w, hot.b * w], i * 3);
      }
      dots.geometry.attributes.position.needsUpdate = true; dots.geometry.attributes.color.needsUpdate = true;
      if (fire) {
        const f = clamp01(age / .55);
        fire.scale.setScalar((.3 + Math.sqrt(f) * 1.5) * strength); fire.material.opacity = 1 - f;
        const k = clamp01(age / 1.4);
        smoke.position.copy(at).addScaledVector(normal, k * .6 * strength);
        smoke.scale.setScalar((.4 + k * 1.6) * strength); smoke.material.opacity = .4 * Math.sin(Math.PI * k);
      }
      if (age < .3) { flashLight.position.copy(at); flashLight.color.set(explosive ? 0xffa45c : color); flashLight.intensity = 16 * strength * (1 - age / .3); }
      else if (age < .4) flashLight.intensity = 0;
      return age < end;
    };
  }

  function laser({ from, to, hit, color, rand, shieldColor, shell }) {
    const group = new T.Group(), { dir, dist, end, miss, surface } = aim(from, to, hit, rand, shell);
    const beam = (radius, c, opacity) => { const m = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 10, 1, true), new T.MeshBasicMaterial({ ...light(c), opacity })); m.userData.r = radius; return m; };
    const glowBeam = beam(.11, color, .55), core = beam(.032, 0xffffff, .95);
    const muzzle = sprite(color, .55), spot = sprite(color, .9);
    muzzle.position.copy(from); spot.position.copy(end); spot.visible = false;
    const orient = new T.Quaternion().setFromUnitVectors(UP, dir);
    glowBeam.quaternion.copy(orient); core.quaternion.copy(orient);
    group.add(glowBeam, core, muzzle, spot);
    const GROW = .14, HOLD = .85, FADE = 1.3;
    const hitFx = hit ? impact(group, { at: end, shell, surface, color: shieldColor, rand, strength: .9, linger: HOLD - GROW }) : null;
    return { group, update(t) {
      const reach = clamp01(t / GROW), len = Math.max(.01, dist * reach), fade = t < HOLD ? 1 : clamp01(1 - (t - HOLD) / (FADE - HOLD));
      const flicker = 1 + .16 * Math.sin(t * 70) + .08 * Math.sin(t * 131);
      for (const b of [glowBeam, core]) {
        b.position.copy(from).addScaledVector(dir, len / 2);
        b.scale.set(b.userData.r * flicker * (.4 + .6 * fade), len, b.userData.r * flicker * (.4 + .6 * fade));
        b.material.opacity = (b === core ? .95 : .55) * fade;
      }
      muzzle.material.opacity = fade; muzzle.scale.setScalar(.55 * flicker);
      spot.visible = reach >= 1 && !miss; spot.material.opacity = fade; spot.scale.setScalar(.9 * flicker * (.6 + .4 * fade));
      const burning = hitFx ? hitFx(t - GROW) : false;
      return t < FADE || burning;
    } };
  }

  function bolt({ from, to, hit, color, rand, shieldColor, shell }, { size = 1, speed = 30, delay = 0, trail = 4, spread = 0 } = {}) {
    // Tracers spread a little over the shield (each aims from a slightly different point).
    const group = new T.Group();
    const origin = spread ? from.clone().addScaledVector(randomUnit(rand), spread) : from;
    const { end, miss, surface } = aim(origin, to, hit, rand, shell), dist = end.distanceTo(from), dir = end.clone().sub(from).normalize();
    const core = new T.Mesh(new T.SphereGeometry(1, 12, 8), new T.MeshBasicMaterial({ ...light(0xffffff), opacity: .95 }));
    core.scale.set(.085 * size, .085 * size, .48 * size);
    core.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), dir);
    const halo = sprite(color, .85 * size), tail = Array.from({ length: trail }, (_, i) => sprite(color, .62 * size * (1 - i / (trail + 1))));
    const pop = sprite(color, .3); pop.position.copy(end); pop.visible = false;
    group.add(core, halo, ...tail, pop);
    const travel = Math.min(.7, Math.max(.22, dist / speed)), POP = .38;
    const hitFx = hit ? impact(group, { at: end, shell, surface, color: shieldColor, rand, strength: size >= 1 ? 1.25 : .55, explosive: size < 1, mesh: size >= 1 || delay === 0 }) : null;
    const at = new T.Vector3();
    return { group, update(t) {
      const u = (t - delay) / travel, flying = u >= 0 && u < 1;
      core.visible = halo.visible = flying; tail.forEach(s => { s.visible = flying; });
      if (flying) {
        at.copy(from).addScaledVector(dir, dist * u);
        core.position.copy(at); halo.position.copy(at);
        tail.forEach((s, i) => { s.position.copy(at).addScaledVector(dir, -(i + 1) * .2 * size); s.material.opacity = .7 * (1 - i / trail); });
      }
      const after = (t - delay - travel) / POP;
      pop.visible = !miss && after >= 0 && after < 1;
      if (pop.visible) { pop.scale.setScalar(.3 + after * 2.2 * size); pop.material.opacity = 1 - after; }
      const landing = hitFx ? hitFx(t - delay - travel) : false;
      return t < delay + travel + POP || landing;
    } };
  }

  function kinetic(shot) {
    const rounds = [0, .09, .18].map(delay => bolt(shot, { size: .55, speed: 42, delay, trail: 3, spread: delay ? 2.5 : 0 }));
    const group = new T.Group(); rounds.forEach(r => group.add(r.group));
    return { group, update: t => rounds.map(r => r.update(t)).some(Boolean) };
  }

  function missiles({ from, to, hit, rand, shieldColor, shell }) {
    const group = new T.Group(), count = 10, TRAIL = 18;
    const toward = to.clone().sub(from).normalize();
    const birds = [];
    for (let i = 0; i < count; i++) {
      const spread = randomUnit(rand);
      // Out of the launcher and back on itself, each in its own direction…
      const p0 = from.clone().addScaledVector(randomUnit(rand), .25);
      const p1 = from.clone().addScaledVector(spread.clone().addScaledVector(toward, -.75).addScaledVector(UP, .3).normalize(), 5.2 + rand() * 2);
      // …then they turn and dive at the target from every side.
      // A miss: they burst around the target (shot down, or lost the lock) instead of on its shield.
      // A hit lands over the face of the shield turned to the shooter, each one somewhere else on it.
      const miss = !hit, surface = hit ? shellHit(from.clone().addScaledVector(randomUnit(rand), 3.5), shell) : null;
      const landing = hit ? surface.at : to.clone().addScaledVector(randomUnit(rand), 1.7 + rand() * .6);
      const p2 = landing.clone().addScaledVector(randomUnit(rand).addScaledVector(toward, -1).normalize(), 2.2 + rand());
      const delay = i * .055 + rand() * .05, travel = 1.8 + rand() * .4;
      const head = sprite(0xfff2d8, .32);
      const positions = new Float32Array(TRAIL * 3), colors = new Float32Array(TRAIL * 3);
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
      const trail = new T.Line(geometry, new T.LineBasicMaterial({ ...light(0xffffff), vertexColors: true }));
      trail.frustumCulled = false;
      group.add(trail, head);
      // Each missile bursts where it lands: on the shield (hit) or in space around the target (miss).
      const blast = impact(group, { at: landing, shell, surface, color: shieldColor, rand, strength: .75, explosive: true, shield: !miss, mesh: !miss && i % 3 === 0 });
      birds.push({ p0, p1, p2, p3: landing, delay, travel, head, trail, positions, colors, blast, history: [], miss });
    }
    const point = new T.Vector3(), exhaust = new T.Color(0xffa24f);
    const last = Math.max(...birds.map(b => b.delay + b.travel)) + .6;
    return { group, update(t) {
      for (const b of birds) {
        const u = (t - b.delay) / b.travel, flying = u >= 0 && u < 1;
        b.head.visible = flying;
        if (flying) {
          // Slow while they curl away, then they accelerate into the dive.
          const s = u < .42 ? .3 * (1 - Math.pow(1 - u / .42, 2)) : .3 + .7 * Math.pow((u - .42) / .58, 1.7);
          bezier(b.p0, b.p1, b.p2, b.p3, s, point);
          b.head.position.copy(point); b.head.scale.setScalar(.28 + .07 * Math.sin(t * 50 + b.delay * 90));
          b.history.unshift(point.clone()); if (b.history.length > TRAIL) b.history.pop();
        } else if (u >= 1 && b.history.length) b.history.pop(); // the smoke trail thins out
        const fade = u >= 1 ? clamp01(1 - (u - 1) * b.travel / .5) : 1;
        for (let k = 0; k < TRAIL; k++) {
          const p = b.history[Math.min(k, b.history.length - 1)] || b.p0;
          b.positions.set([p.x, p.y, p.z], k * 3);
          const w = (1 - k / TRAIL) * fade;
          b.colors.set([exhaust.r * w, exhaust.g * w, exhaust.b * w], k * 3);
        }
        b.trail.visible = b.history.length > 1;
        b.trail.geometry.attributes.position.needsUpdate = true; b.trail.geometry.attributes.color.needsUpdate = true;
        b.alive = b.blast(t - b.delay - b.travel);
      }
      return t < last || birds.some(b => b.alive);
    } };
  }

  const KINDS = { laser, plasma: shot => bolt(shot, { size: 1.15, speed: 26, trail: 5 }), kinetic, missile: missiles };

  return {
    // from/to: world points of the shooter and the target. `crew`: the crew's ship fires.
    // shell: the target's shield bubble ({quaternion, scale}); without it, a sphere.
    play({ from, to, fx = 'laser', hit = true, crew = true, seed = 1, shell }) {
      const kind = KINDS[fx] ? fx : 'laser', side = crew ? 'crew' : 'enemy';
      const bubble = { center: to.clone(), quaternion: shell?.quaternion?.clone() || new T.Quaternion(), scale: shell?.scale?.clone() || new T.Vector3(SHIELD_RADIUS, SHIELD_RADIUS, SHIELD_RADIUS) };
      const shot = KINDS[kind]({ from: from.clone(), to: to.clone(), hit, rand: seeded(seed), color: SIDE_COLOR[side][kind] ?? SIDE_COLOR[side].laser,
        shieldColor: crew ? 0xff8fb0 : 0x8bf4ff, shell: bubble });
      root.add(shot.group);
      shots.push({ ...shot, started: performance.now() });
      shot.update(0);
    },
    // Advances every shot; true while something is still on screen (the view keeps drawing).
    tick(now = performance.now()) {
      shots = shots.filter(shot => {
        if (shot.update((now - shot.started) / 1000)) return true;
        root.remove(shot.group); dispose(shot.group); return false;
      });
      return shots.length > 0;
    },
    get active() { return shots.length; },
    dispose() { shots.forEach(s => dispose(s.group)); shots = []; scene.remove(root); }
  };
}
function dispose(group) {
  group.traverse(o => { o.geometry?.dispose(); if (o.material) o.material.dispose(); });
}
