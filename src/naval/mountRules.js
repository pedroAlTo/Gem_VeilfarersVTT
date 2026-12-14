import { MOUNT_ARCS, shipById, mountRatingFor } from './shipCatalog.js';

// Installation order, independent of MR or the size of the miniature.
const standard = ['Turret', 'Fore', 'Fore', 'Port', 'Starboard', 'Aft'];
export const fixedForward = w => w.family === 'Spinal' || /\b(Fixed-Forward|Spinal)\b/i.test(w.tags || '');
export function mountArc(w, index, selected = '') {
  if (fixedForward(w)) return 'Fore';
  return MOUNT_ARCS.find(a => a.toLowerCase() === String(selected).toLowerCase()) ?? standard[index % standard.length];
}
export const covers = (mount, facing) => mount === 'Turret' || mount.toLowerCase() === facing;
// Tier is public for aiming. Neither the miniature nor an MR override sets it.
export function contactTier(contact) {
  if (contact?.kind !== 'ship') return null;
  const s = contact.privateShip;
  return s ? shipById(s.catalogId)?.tier ?? s.tier ?? (contact.id.startsWith('fighter-') ? 1 : 2)
    : contact.tier ?? 2;
}

// Size for attacks between ships (user decision, 14 Dec 2026, superseding the Tier gap): the
// Mount Rating scale of each hull, Small ×1 · Standard ×2 · Capital ×3. A Capital ×3 at a Standard
// ×2 is one step: −2; at a Small ×1, two steps: −2 and Disadvantage.
const validMR = mr => [1, 2, 3].includes(mr);
export function contactScale(contact) {
  if (contact?.kind !== 'ship') return null;
  const s = contact.privateShip;
  if (s) return validMR(s.mountRating) ? s.mountRating : mountRatingFor(contactTier(contact));
  return validMR(contact.mr) ? contact.mr : mountRatingFor(contact.tier ?? 2);
}
// Sensor Lock DC by the target's Tier (user decision, 14 Dec 2026, superseding the range band):
// Tier 1 DC 10 · 2 DC 15 · 3 DC 20 · 4 DC 25 · 5 DC 30. Range only decides whether it is in sensor range.
export const lockDC = tier => 5 + 5 * Math.min(5, Math.max(1, Number.isInteger(tier) ? tier : 2));
export const crewTier = ship => shipById(ship?.catalogId)?.tier ?? (Number.isInteger(ship?.tier) ? ship.tier : 2);
export const crewScale = ship => validMR(ship?.mountRating) ? ship.mountRating : mountRatingFor(ship?.tier ?? 2);

export function tierPenalty(source, target) {
  const gap = source && target ? Number(source) - Number(target) : 0;
  return { modifier: gap >= 1 ? -2 : 0, disadvantage: gap >= 2 };
}
