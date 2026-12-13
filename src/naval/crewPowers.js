import { experienceSlots } from '../advancement.js';

const traitNames = { finesse: 'Finesse', knowledge: 'Knowledge' };

export function canUseReading(n, actorId, contactId) {
  return !!n.reading && n.reading.id === contactId && n.reading.actorId !== actorId;
}

export function gunneryExperiences(actor) {
  return experienceSlots(actor).filter(x => x.bonus > 0 && x.bonus <= 5);
}

// Resolve the key on the authoritative sheet. The client never supplies the amount or cost.
export function gunneryCheck(actor, action, n, contact) {
  const trait = action.trait === undefined ? 'finesse' : action.trait;
  if (typeof trait !== 'string' || !Object.hasOwn(traitNames, trait)) throw new Error('Elige Finesse o Knowledge.');
  const exp = action.experienceKey == null ? null : gunneryExperiences(actor).find(x => x.key === action.experienceKey);
  if (action.experienceKey != null && !exp) throw new Error('Experiencia no disponible.');
  if (action.useReading && !canUseReading(n, actor.id, contact.id))
    throw new Error('La lectura ya no se aplica a este objetivo.');
  const label = traitNames[trait] + (exp ? ` · ${exp.name.slice(0,100)} +${exp.bonus}` : '') +
    (action.useReading ? ' · Read the Enemy' : '');
  return { trait, exp, label };
}

// Passive effects expire on their owner's next station action. A free drive change
// and completing a pending damage roll do not start a new Spotlight.
export function beginStation(n, actorId) {
  for (const key of ['discipline', 'reading']) {
    if (n[key]?.actorId === actorId) delete n[key];
  }
}

export function crewSupport(cls, n, actor, action, contact, tokenPatch) {
  if (cls === 'Soldier' || cls === 'Scholar') {
    const key = cls === 'Soldier' ? 'discipline' : 'reading';
    n[key] = { actorId: actor.id, id: contact.id };
    if (key === 'discipline') n[key].bonus = Math.min(6, Math.max(1, actor.proficiency || 1));
    return ' → ' + contact.name;
  }
  if (cls === 'Vanguard') {
    if (action.power != null && !['board','strike'].includes(action.power)) throw new Error('Poder inválido.');
    if (action.power === 'board') return ' · Abordaje';
    if (n.breach) throw new Error('Golpe potenciado pendiente.');
    n.breach = true;
    return ' · +1 severidad';
  }
  if (cls === 'Diplomat') {
    if (action.station !== 'captain') throw new Error('Requiere el puesto de Capitán.');
    if (action.power != null && !['steady','hail'].includes(action.power)) throw new Error('Poder inválido.');
    if (action.power !== 'steady') return ' · Reacción del comandante';
    // The Captain marks the cost before everyone, including the Captain, clears one.
    tokenPatch.stress.current--;
    return ' · −1 Stress';
  }
  return '';
}

export function weaponEffects(n, contact, rating) {
  if (contact.kind !== 'ship') return {};
  const effects = {};
  if (n.discipline?.id === contact.id) {
    effects.weaken = true;
    if (n.disciplineRound !== n.round) {
      effects.fireBonus = n.discipline.bonus;
      effects.fireMR = rating;
      effects.fireRound = n.round;
    }
  }
  if (n.breach) {
    effects.breach = true;
    delete n.breach;
  }
  return effects;
}

// Only the first hit through shields in a round earns the flat pre-MR bonus.
// Pending attacks (including double fire) are resolved in the Keeper's chosen order.
export function spendDiscipline(n, entry) {
  if (entry.fireRound === n.round) n.disciplineRound = n.round;
  for (const other of n.pending || []) {
    if (other.fireRound === entry.fireRound) {
      delete other.fireRound;
      delete other.fireBonus;
      delete other.fireMR;
    }
  }
}
