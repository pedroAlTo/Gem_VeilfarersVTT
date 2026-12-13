import { MOUNT_ARCS, shipById } from './shipCatalog.js';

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

export function tierPenalty(source, target) {
  const gap = source && target ? Number(source) - Number(target) : 0;
  return { modifier: gap >= 1 ? -2 : 0, disadvantage: gap >= 2 };
}
