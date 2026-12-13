import { validFaces } from '../tableDice.js';
import { newId } from '../persistence.js';

// Sheet expressions allow two digits and a crew critical doubles the pool.
export const physicalDamageDice = d => Number.isInteger(d.qty) && d.qty > 0 && d.qty <= 198 && [4,6,8,10,12,20].includes(d.sides);

// Freeze the weapon at impact. A player can supply only the faces for this one hit.
export function queueHit(n, ship, action, turn, secret, randomDie) {
  const { source, target, arc } = n.impact;
  const { weapon, rating, damageType, label } = turn.hit;
  const npc = source !== 'own', critical = !!turn.result?.isCritical;
  const dice = {
    weapon: weapon.name, qty: weapon.qty * (critical && !npc ? 2 : 1),
    sides: weapon.sides, flat: weapon.flat, rating, critical,
    ...(!npc ? { actorId: action.actorId } : {})
  };
  const entry = {
    id: 'dmg-' + newId(), ...turn.hit.effects, ...(turn.hit.pierceRegen?{pierceRegen:true}:{}),
    source, target, arc, damageType, tags: (weapon.tags || '').slice(0, 200), label, dice, ...(secret ? { secret: true } : {})
  };
  n.pending = [...(n.pending || []), entry].slice(-12);
  // A natural 20 deals maximum damage. No random throw can change it.
  if (action.damage3D === true && !(critical && npc) && physicalDamageDice(dice)) {
    return { damageThrow: { id: entry.id, weapon: dice.weapon, qty: dice.qty, sides: dice.sides } };
  }
  return { navalDamage: finishHit(n, ship, entry, null, randomDie) };
}

export function finishHit(n, ship, entry, faces, randomDie) {
  const { qty, sides, flat, rating, weapon, critical } = entry.dice;
  const maximized = critical && entry.source !== 'own';
  const values = !maximized && validFaces(faces, qty, sides) ? faces :
    Array.from({ length: qty }, () => maximized ? sides : randomDie(sides));
  const sum = values.reduce((a, b) => a + b, 0);
  const raw = Math.max(0,(sum + flat) * rating);
  const formula = `${qty}d${sides}`;
  const bonus = flat < 0 ? ` − ${-flat}` : flat ? ` + ${flat}` : '';
  const dice = `${formula} [${values.join(', ')}]${bonus}`;
  const math = rating > 1 ? `(${dice}) ×${rating}` : dice;
  const rule = maximized ? 'Crítico · daño máximo' : critical ? 'Crítico · dados dobles' : '';
  const name = id => id === 'own' ? ship.name : n.contacts.find(c => c.id === id)?.name;
  entry.raw = raw;
  const breakdown = `${math} = ${raw}`;
  entry.breakdown = breakdown.slice(0, 200);
  delete entry.dice;
  return {
    id: entry.id, attacker: name(entry.source), target: name(entry.target), weapon, raw,
    formula, sides, values, rule, breakdown, secret: !!entry.secret,
    calc: [rule, `${formula} [${values.join(', ')}] = ${sum}`, flat && `Modificador fijo +${flat}`,
      `Mount Rating ×${rating}`, `Daño bruto ${raw}`].filter(Boolean)
  };
}

export function logNavalDamage(store, damage) {
  store.addLog({
    type: 'DAMAGE', sender: damage.attacker, ...(damage.secret ? { visibility: 'keeper' } : {}),
    title: `Daño tirado · ${damage.target} · ${damage.raw}`,
    details: [damage.weapon, damage.rule, damage.breakdown, 'Pendiente del Keeper'].filter(Boolean).join(' · '),
    calc: damage.calc
  });
}
