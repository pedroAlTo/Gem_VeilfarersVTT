import { penetrationFor, thresholdLoss } from '../rulesEngine.js';

// Damage type is a sheet property, independent of the beam or projectile used by the renderer.
export function navalType(tags = '') {
  if (/\bVoid\b/i.test(tags)) return 'void';
  if (/\bNeural\b/i.test(tags)) return 'neural';
  return /\b(Energy|Plasma|Ion)\b/i.test(tags) ? 'energy' : 'physical';
}

export function hullDamage(raw, major = 6, severe = 12, damageType = 'physical') {
  const penetration = penetrationFor(damageType);
  return thresholdLoss(raw, Math.max(1, major - penetration), Math.max(1, severe - penetration));
}

// Plasma suppresses exactly the next recovery on each affected arc.
export function recoverArcs(arcs, plasmaArcs = {}) {
  const maxPerArc = arcs.maxPerArc ?? 4;
  const next = { maxPerArc };
  for (const arc of ['fore', 'starboard', 'aft', 'port']) {
    next[arc] = Math.min(maxPerArc, (arcs[arc] || 0) + (plasmaArcs[arc] ? 0 : 2));
  }
  return next;
}

// The preview and the applied hit use the same calculation. Shield slots absorb
// raw points. They cannot also reduce the severity after the thresholds.
export function resolveHullHit(ship, arc, raw, damageType = 'physical', tags = '') {
  const slots = ship.shieldArcs[arc];
  const { major = 6, severe = 12 } = ship;
  const bypass = /\bShield-Bypass\b/i.test(tags);
  const pierce = /\bShield-Piercing\b/i.test(tags);
  const strip = bypass ? 0 : Math.min(slots, Number(/\bPenetrating\s+(\d+)/i.exec(tags)?.[1] || 0));
  const disrupt = /\bDisruptor\b/i.test(tags);
  const pool = slots && /\bShield-Vulnerable\b/i.test(tags) ? Math.floor(raw / 2) : raw;
  const available = bypass ? 0 : pierce ? Math.floor((slots - strip) / 2) : slots - strip;
  const absorbed = Math.min(available, pool * (disrupt ? 2 : 1));
  const toHull = disrupt ? Math.floor((pool - Math.ceil(absorbed / 2)) / 2) : pool - absorbed;
  const penetration = penetrationFor(damageType);
  const effectiveMajor = Math.max(1, major - penetration);
  const effectiveSevere = Math.max(1, severe - penetration);
  const loss = thresholdLoss(toHull, effectiveMajor, effectiveSevere);
  const severity = ['Blocked','Minor','Major','Severe'][loss] ?? 'Overkill +' + (loss - 3);
  return { absorbed, spent: strip + absorbed, toHull, effectiveMajor, effectiveSevere,
    severity, loss, lost: Math.min(ship.hull, loss) };
}
