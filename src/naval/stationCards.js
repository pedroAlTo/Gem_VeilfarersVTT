// The hand of each naval station: every action a crew member can take from their console,
// as a card. Pure data: screen.js draws them with the table's card face and sends the order.
import { combatant } from './fauna.js';
import { actionArt } from '../actionCardArt.js';
import { classArt } from '../loadoutCards.js';
import { DRIVES, MOVES, ROLES, GUNNERS, WEAPONS, maneuverDC, contactWeapon, shipWeapons, rangeLabel } from './encounter.js';
import { ENGINEER_OPS, classActionFor } from './actions.js';
import { bandBetween, shotRange } from './formation.js';
import { lockDC, contactTier } from './mountRules.js';

const COLORS = { captain: '#f5c451', pilot: '#5fd4e8', gunner: '#f0718a', gunner2: '#f0718a', engineer: '#f59e4b', sensors: '#9b8cff', keeper: '#c084fc' };
const art = name => actionArt(name);
const card = (role, fields) => ({ kind: 'naval', cost: {}, color: COLORS[role], foot: ROLES[role] || 'Keeper', ...fields });

const MANEUVER_ART = { aggressive: 'Gun Run', close: 'Run It Down', open: 'Find a Way', evade: 'Lose the Tail', flank: 'Killing Window', broadside: 'Cover the Angle', disengage: 'Never Was Here' };
const DRIVE_ART = { Cruise: 'Steady Hands', Combat: 'Push Through', Overdrive: 'Burning Focus' };
const DRIVE_TEXT = { Cruise: 'Sin modificadores ni Calor.', Combat: '+1 Evasión y +1 a las maniobras. Marca 1 Calor al activarlo y al empezar cada ronda.', Overdrive: '+2 Evasión y +2 a las maniobras. Marca 3 Calor al activarlo y al empezar cada ronda. Un fallo con Fear en una maniobra quita 1 Integrity al Primary Drive.' };
const ENGINEER = {
  reinforce: ['Bulwark', '+2 Calor: el arco elegido gana +2 Armor Slots esta ronda.', ['shield']],
  reroute: ['Reroute Power', 'Mueve 2 Armor Slots de un arco a otro.', ['from', 'to']],
  boost: ['Second Wind', 'Gasta todo el Calor: todos los arcos vuelven al máximo. Todos los sistemas pierden 1 Integrity.', []],
  cool: ['Stillness', 'Disipa 3 de Calor.', []],
  compensate: ['Hold Together', 'Nombra un sistema: −1 Calor por ronda durante el encuentro.', ['system']],
  vent: ['Push Through', 'Descarga 5 de Calor al instante. La nave queda Visible una ronda (+2 a los ataques enemigos).', []],
  repair: ['Hot-Wire', 'Knowledge (Tech) DC 15 sobre un sistema fuera de servicio. Crítico: Integrity completa · éxito: Integrity 1 · fallo con Fear: sigue caído y marcas 1 Stress.', ['repair']],
};
const weaponArt = tags => /guided/i.test(tags) ? 'Seize the Moment' : /plasma|energy/i.test(tags) ? 'Shockwave' : /kinetic/i.test(tags) ? 'Disciplined Strike' : 'Physical Attack';
// What each class action asks for besides its cost.
export const CLASS_PARAMS = { Soldier: ['enemy'], Scholar: ['enemy'], Vanguard: ['breach'], Diplomat: ['bridge'], Engineer: ['overclock'], Pilot: ['greater'], Mystic: ['vision'], Explorer: ['explore'] };

// Movement is free (anyone aboard drags the ship), so the Pilot's hand keeps the maneuvers that
// give an effect; closing or opening range is just moving the miniature.
const PILOT_MOVES = ['aggressive', 'evade', 'flank', 'broadside', 'disengage'];
const MOVE_TEXT = {
  aggressive: 'Artillería +1 y Evasión −1 hasta tu próxima maniobra.',
  evade: '+2 Evasión hasta tu próxima maniobra (DC 15 si estás bajo fuego).',
  flank: 'Declara un arco de la nave objetivo: el próximo disparo contra ella va a ese arco con Ventaja.',
  broadside: 'Presenta Babor o Estribor: ese arco queda expuesto (Ventaja al enemigo que lo ataque).',
  disengage: 'Rompe el contacto: aléjate y el Keeper decide si la nave escapa.',
};
// The ship's weapons as cards (the basic attack). Without a contact the card is ready to aim:
// pick it, then touch the enemy; the range is checked against the ship touched.
export function weaponCards({ role, ship, contact, n }) {
  const target = combatant(contact), online = ship.systems?.Weapons > 0;
  return shipWeapons(ship).map(w => {
    const check = w.ready && target ? shotRange(n || {contacts:[contact]}, 'own', contact.id, w, ship) : null;
    const legal = w.ready && (!contact || (target && !check.why));
    return card(GUNNERS.includes(role) ? role : 'gunner', { id: 'weapon:' + w.index, name: w.name+(n?.repeatMount===w.index?' · Overclock ×2':''), art: art(weaponArt(w.tags)), rollText: w.ready ? `${w.damage} × MR ${ship.mountRating}` : 'Sin datos',
      text: `${w.range || '—'}${w.tags ? ' · ' + w.tags : ''}${w.arc ? ' · montura ' + w.arc : ''}. Elige el arma y toca la nave enemiga: Finesse o Knowledge contra su Evasión; si aciertas, el daño golpea primero los Armor Slots del arco que mira hacia ti y luego el Casco.`,
      play: { order: 'fire', weapon: w.index }, rolls: true, target: true, weapon: true, check, range: w.ready ? w.arc + ' · ' + rangeLabel(w) : '', bands: w.ready ? [w.minBand, w.maxBand] : null, mount: w.arc, needsLock: check?.needsLock,
      ready: legal && online, why: !w.ready ? 'Completa daño y alcance en la ficha' : contact && !target ? 'Toca una nave' : !legal ? (check.outOfArc ? check.why : check.why + ' (' + rangeLabel(w) + ')') : online ? '' : 'Weapons fuera de servicio' });
  });
}
// Class actions aimed at another ship also appear in the action ring.
const TARGETED_CLASSES = ['Soldier', 'Scholar', 'Scoundrel', 'Mystic', 'Vanguard'];

// What the crew member can still pay: free Stress slots and Hope (Effort on the Sleeping path).
const freeStress = actor => actor ? (actor.stress?.max ?? 6) - (actor.stress?.current ?? 0) : 0;
const hopeLeft = actor => actor ? (actor.path === 'Sleeping' ? actor.effort : actor.hope) || 0 : 0;
const hopeName = actor => actor?.path === 'Sleeping' ? 'Effort' : 'Hope';
// A card that costs Stress (or Hope) is shown off, with the reason, when it cannot be paid.
function unpaid(actor, cost) {
  if (cost.stress && freeStress(actor) < cost.stress) return (actor?.name?.split(' ')[0] || 'El tripulante') + ' no tiene Stress libre';
  if (cost.hope && hopeLeft(actor) < cost.hope) return (actor?.name?.split(' ')[0] || 'El tripulante') + ' no tiene ' + hopeName(actor);
  return '';
}

// ctx: { role, n, ship, actor, contact, keeper, underFire }. Every card is playable at any time:
// the Keeper hands the Spotlight around, and each card pays its own cost when it is used.
export function stationCards(ctx) {
  const { role, n, ship, actor, contact } = ctx;
  const target = contact?.kind === 'ship';
  const cards = [];
  if (role === 'captain') {
    const dice = Math.max(1, actor?.traits?.presence || 0);
    cards.push(card(role, { id: 'command', name: 'Dados de mando', art: art('Order the Line'), cost: { stress: 1 }, rollText: `${dice}d6 para la tripulación`,
      text: 'Marca 1 Stress: la tripulación recibe tantos Dados de mando (d6) como tu Presence (mínimo 1). Cualquiera puede sumar uno a una tirada de puesto antes de tirar; los que sobren se pierden al final de la ronda.',
      play: { order: 'command' }, ready: !unpaid(actor, { stress: 1 }), why: unpaid(actor, { stress: 1 }) }));
  }
  if (role === 'pilot') {
    for (const [id, drive] of Object.entries(DRIVES)) {
      const active = n.drive === id;
      cards.push(card(role, { id: 'drive:' + id, name: 'Motor ' + id, art: art(DRIVE_ART[id]),
        rollText: drive.heat ? `+${drive.heat} Calor por ronda` : 'Sin Calor', text: DRIVE_TEXT[id], play: { order: 'drive', drive: id }, drive: true,
        ready: !active, why: active ? 'Motor activo' : '' }));
    }
    for (const id of PILOT_MOVES) {
      const move = MOVES[id], dc = maneuverDC(n, id, ctx.underFire && id === 'evade');
      const legal = id !== 'flank' || target;
      cards.push(card(role, { id: 'move:' + id, name: move.name, art: art(MANEUVER_ART[id]), rollText: `Instinct · DC ${dc}`, dc,
        text: MOVE_TEXT[id], params: id === 'broadside' ? ['side'] : id === 'flank' ? ['arc'] : id === 'evade' ? ['underFire'] : [],
        play: { order: 'act', move: id }, rolls: true, target: id === 'flank', ready: legal, why: legal ? '' : 'Toca la nave que flanqueas' }));
    }
  }
  if (GUNNERS.includes(role)) cards.push(...weaponCards({ role, ship, contact, n }));
  if (role === 'engineer') {
    for (const [id, [picture, text, params]] of Object.entries(ENGINEER)) {
      const repairable = Object.entries(ship.systems || {}).some(([, v]) => v === 0);
      const ok = id !== 'repair' || repairable;
      cards.push(card(role, { id: 'op:' + id, name: ENGINEER_OPS[id], art: art(picture), rollText: id === 'repair' ? 'Knowledge · DC 15' : id === 'reinforce' ? '+2 Calor' : '',
        text, params, play: { order: id }, rolls: id === 'repair', ready: ok, why: ok ? '' : 'Ningún sistema fuera de servicio' }));
    }
  }
  if (role === 'sensors') {
    const band = target && bandBetween(n, 'own', contact.id);
    const dc = band ? lockDC(contactTier(contact)) : null;
    cards.push(card(role, { id: 'lock', name: 'Sensor Lock', art: art('Signal in the Noise'), rollText: dc ? `Knowledge · DC ${dc}` : 'Knowledge',
      text: 'Nombra una nave: con éxito, el próximo disparo de tu tripulación contra ella tiene Ventaja y la fijación se gasta. Requiere el Sensor Array operativo.',
      play: { order: 'act' }, rolls: true, target: true, ready: !!dc && ship.systems?.['Sensor Array'] > 0,
      why: !target ? 'Toca una nave objetivo' : !dc ? 'Fuera de alcance' : ship.systems?.['Sensor Array'] > 0 ? '' : 'Sensor Array fuera de servicio' }));
  }
  const entry = role !== 'keeper' && classActionFor(actor);
  if (entry && (entry.cls !== 'Diplomat' || role === 'captain')) {
    const cost = { stress: 1, ...(entry.cls === 'Mystic' ? { hope: 1 } : {}) };
    cards.push({ kind: 'naval', id: 'class', name: entry.name, color: '#e9d5ff', foot: 'Clase · ' + entry.cls, art: actionArt(entry.name, classArt({ name: entry.cls })), cost,
      rollText: entry.cost || '', text: entry.text, params: CLASS_PARAMS[entry.cls] || [], play: { order: 'class' }, ready: !unpaid(actor, cost), why: unpaid(actor, cost), classAction: true,
      target: TARGETED_CLASSES.includes(entry.cls) });
  }
  return cards;
}

// The Keeper's hand for the selected enemy ship: maneuvers that shed a lock, each mount and its systems.
// The Keeper's cards for a ship of the scene. Its weapons fire at `targetId`: the crew's ship by
// default, or any other ship (v2.74); the range is measured to that target.
export function keeperCards({ n, contact, ship, targetId = 'own' }) {
  const enemy = contact?.privateShip;
  if (!enemy) return [];
  const alive = enemy.hull > 0, cards = [];
  for (const id of ['evade', 'open', 'disengage']) cards.push(card('keeper', { id: 'enemy-move:' + id, name: MOVES[id].name, art: art(MANEUVER_ART[id]),
    rollText: '+1 · DC ' + maneuverDC(n, id), text: 'Si sale bien rompe un Sensor Lock pendiente (Long/Extreme siempre, Standard con DC 15). Mueve tú la miniatura.',
    play: { order: 'enemyMove', move: id }, ready: alive, why: alive ? '' : 'Nave destruida' }));
  for (const [mount,w] of enemy.weapons.entries()) {
    const weapon = contactWeapon(enemy,mount);
    const check = targetId === null ? null : shotRange(n, contact.id, targetId, weapon, ship);
    cards.push(card('keeper', { id: 'enemy-fire:' + w + ':' + mount, name: WEAPONS[w].name, art: art('Gun Run'), rollText: `${WEAPONS[w].qty}d${WEAPONS[w].sides}${WEAPONS[w].flat ? '+' + WEAPONS[w].flat : ''} × MR ${enemy.mountRating}`,
      text: targetId === 'own' ? 'Dispara contra la Evasión de la tripulación, al arco de la nave que mira hacia este enemigo.' : 'Dispara contra la Evasión de la nave elegida, al arco que mira hacia el tirador.',
      play: { order: 'enemyFire', weapon: w, mount, ...(targetId == null || targetId === 'own' ? {} : { targetId }) }, target: true, weapon: true, check, range: weapon.arc + ' · ' + rangeLabel(weapon), bands: [weapon.minBand, weapon.maxBand], mount: weapon.arc, needsLock: check?.needsLock,
      ready: alive && !check?.why, why: !alive ? 'Nave destruida' : check?.why || '' }));
  }
  cards.push(card('keeper', { id: 'enemy-cool', name: ENGINEER_OPS.cool, art: art('Stillness'), rollText: '−3 Calor', text: 'La nave enemiga disipa 3 de Calor.',
    play: { order: 'enemyCool' }, ready: alive, why: alive ? '' : 'Nave destruida' }));
  return cards;
}
