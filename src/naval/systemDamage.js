// Optional rule «System Damage» (user decision, 14 Dec 2026). The Keeper turns it on per scene
// (n.systemDamage). A single hit that removes 3 or more Hull, after shields, thresholds, Overkill and
// capital armor, costs one System 1 Integrity. An attacker with data on the target (a successful
// Sensor Lock on it this scene, or what the Keeper accepts) chooses the System; otherwise roll 1d8,
// where 8 is the attacker's choice. Damaged is not disabled: the System loses resistance.
// Integrity 3 intact · 2 strained: −1 to its rolls · 1 damaged: −1 and Disadvantage · 0 offline.
export const SYSTEM_DIE = ['Primary Drive', 'FTL Drive', 'Sensor Array', 'Comms Array', 'Life Support', 'Weapons', 'Cargo'];
export const SYSTEM_DAMAGE_LOSS = 3;

export const systemRule = n => n?.systemDamage === true;

// Ships from before the rule carry three Systems (the crew's ship six). The rule needs all seven;
// a missing one starts intact. Nothing else changes.
export function ensureSystems(ship) {
  if (!ship) return ship;
  ship.systems ||= {};
  for (const key of SYSTEM_DIE) if (!Number.isInteger(ship.systems[key])) ship.systems[key] = 3;
  return ship;
}

// The penalty a System puts on its own rolls. Without the rule only an offline System matters.
export function systemPenalty(n, ship, key) {
  const value = ship?.systems?.[key];
  if (!systemRule(n) || !Number.isInteger(value) || value >= 3 || value === 0) return { mod: 0, disadvantage: false };
  return { mod: -1, disadvantage: value === 1 };
}
export const systemOffline = (ship, key) => ship?.systems?.[key] === 0;
// What the log says about a penalty, empty when there is none.
export function penaltyNote(n, ship, key) {
  const { mod, disadvantage } = systemPenalty(n, ship, key);
  return mod ? ` · ${key} ${disadvantage ? 'dañado −1 · Desventaja' : 'tocado −1'}` : '';
}
export function stageLabel(value) {
  return value === 0 ? 'fuera de servicio' : value === 1 ? '−1 · Desventaja' : value === 2 ? '−1' : '';
}

// Who holds data on the target: the crew after locking it (contact.scanned), a Keeper ship after
// locking its target (privateShip.scanned lists the ids, 'own' is the crew's ship).
export function hasData(n, source, target) {
  if (source === 'own') return n.contacts.find(c => c.id === target)?.scanned === true;
  return !!n.contacts.find(c => c.id === source)?.privateShip?.scanned?.includes(target);
}
export function recordScan(n, source, target) {
  if (source === 'own') { const c = n.contacts.find(x => x.id === target); if (c) c.scanned = true; return; }
  const ship = n.contacts.find(c => c.id === source)?.privateShip;
  if (ship && !ship.scanned?.includes(target)) ship.scanned = [...(ship.scanned || []), target].slice(-64);
}

// Resolve the System a heavy hit damages. `choice` is the attacker's System (with data, or on an 8).
export function damageSystem(ship, { informed, choice, randomDie }) {
  ensureSystems(ship);
  const valid = SYSTEM_DIE.includes(choice) ? choice : 'Weapons';
  const roll = informed ? null : randomDie(8);
  const key = roll === null || roll === 8 ? valid : SYSTEM_DIE[roll - 1];
  const before = ship.systems[key];
  ship.systems[key] = Math.max(0, before - 1);
  const how = roll === null ? 'elegido con datos' : roll === 8 ? 'd8: 8 · a elección del atacante' : 'd8: ' + roll;
  return { key, roll, before, after: ship.systems[key], note: `${key} ${before} → ${ship.systems[key]} (${how})` };
}
