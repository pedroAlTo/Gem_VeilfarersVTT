// The hand of each naval station: every action a crew member can take from their console,
// as a card. Pure data: screen.js draws them with the table's card face and sends the order.
import { actionArt } from '../actionCardArt.js';
import { classArt } from '../loadoutCards.js';
import { DRIVES, MOVES, ROLES, GUNNERS, WEAPONS, maneuverDC, sensorDC, shipWeapons, inRange } from './encounter.js';
import { ENGINEER_OPS, classActionFor } from './actions.js';

const COLORS = { captain: '#f5c451', pilot: '#5fd4e8', gunner: '#f0718a', gunner2: '#f0718a', engineer: '#f59e4b', sensors: '#9b8cff', keeper: '#c084fc' };
const art = name => actionArt(name);
const card = (role, fields) => ({ kind: 'naval', cost: {}, color: COLORS[role], foot: ROLES[role] || 'Keeper', ...fields });

const MANEUVER_ART = { aggressive: 'Gun Run', close: 'Run It Down', open: 'Find a Way', evade: 'Lose the Tail', flank: 'Killing Window', broadside: 'Cover the Angle', disengage: 'Never Was Here' };
const DRIVE_ART = { Cruise: 'Steady Hands', Combat: 'Push Through', Overdrive: 'Burning Focus' };
const DRIVE_TEXT = { Cruise: 'Sin modificadores ni Calor.', Combat: '+1 Evasión y +1 a las maniobras. Marca 1 Calor al anunciarlo.', Overdrive: '+2 Evasión y +2 a las maniobras. Marca 3 Calor al anunciarlo. Un fallo con Fear en una maniobra quita 1 Integrity al Primary Drive.' };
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
export const CLASS_PARAMS = { Engineer: ['overclock'], Pilot: ['greater'] };

// ctx: { role, n, ship, actor, contact, keeper, underFire }
export function stationCards(ctx) {
  const { role, n, ship, actor, contact } = ctx;
  const ready = !!n.drive, target = contact?.kind === 'ship';
  const cards = [];
  if (role === 'captain') {
    const dice = Math.max(1, actor?.traits?.presence || 0);
    cards.push(card(role, { id: 'command', name: 'Dados de mando', art: art('Order the Line'), cost: { stress: 1 }, rollText: `${dice}d6 para la tripulación`,
      text: 'Al inicio de la ronda marca 1 Stress: la tripulación recibe tantos Dados de mando (d6) como tu Presence (mínimo 1). Cualquiera puede sumar uno a una tirada de puesto antes de tirar; los que sobren se pierden al final de la ronda.',
      play: { order: 'command' }, ready, why: ready ? '' : 'El piloto anuncia el motor' }));
  }
  if (role === 'pilot' && !n.drive) {
    for (const [id, drive] of Object.entries(DRIVES)) cards.push(card(role, { id: 'drive:' + id, name: 'Motor ' + id, art: art(DRIVE_ART[id]),
      rollText: drive.heat ? `+${drive.heat} Calor` : 'Sin Calor', text: DRIVE_TEXT[id], play: { order: 'drive', drive: id }, drive: true, ready: true }));
  } else if (role === 'pilot') {
    for (const [id, move] of Object.entries(MOVES)) {
      const dc = maneuverDC(n, id, ctx.underFire && id === 'evade');
      const legal = id !== 'flank' || target;
      cards.push(card(role, { id: 'move:' + id, name: move.name, art: art(MANEUVER_ART[id]), rollText: `Instinct · DC ${dc}`, dc,
        text: move.hit + ' El movimiento es libre: arrastra la nave tú mismo.', params: ['heading', ...(id === 'evade' ? ['underFire'] : [])],
        play: { order: 'act', move: id }, rolls: true, ready: ready && legal, why: !ready ? 'El piloto anuncia el motor' : legal ? '' : 'Elige una nave objetivo' }));
    }
  }
  if (GUNNERS.includes(role)) {
    for (const w of shipWeapons(ship)) {
      const legal = w.ready && target && inRange(w, contact.band);
      cards.push(card(role, { id: 'weapon:' + w.index, name: w.name, art: art(weaponArt(w.tags)), rollText: w.ready ? `${w.damage} × MR ${ship.mountRating}` : 'Sin datos',
        text: `${w.range || '—'}${w.tags ? ' · ' + w.tags : ''}${w.arc ? ' · montura ' + w.arc : ''}. Finesse contra la Evasión del objetivo; el daño golpea primero los Armor Slots del arco elegido y luego el Casco.`,
        params: ['arc'], play: { order: 'act', weapon: w.index }, rolls: true,
        ready: ready && legal && ship.systems?.Weapons > 0, why: !ready ? 'El piloto anuncia el motor' : !w.ready ? 'Completa daño y alcance en la ficha' : !target ? 'Elige una nave objetivo' : !legal ? 'Fuera de alcance' : ship.systems?.Weapons > 0 ? '' : 'Weapons fuera de servicio' }));
    }
  }
  if (role === 'engineer') {
    for (const [id, [picture, text, params]] of Object.entries(ENGINEER)) {
      const repairable = Object.entries(ship.systems || {}).some(([, v]) => v === 0);
      const ok = id !== 'repair' || repairable;
      cards.push(card(role, { id: 'op:' + id, name: ENGINEER_OPS[id], art: art(picture), rollText: id === 'repair' ? 'Knowledge · DC 15' : id === 'reinforce' ? '+2 Calor' : '',
        text, params, play: { order: id }, rolls: id === 'repair', ready: ready && ok, why: !ready ? 'El piloto anuncia el motor' : ok ? '' : 'Ningún sistema fuera de servicio' }));
    }
  }
  if (role === 'sensors') {
    const dc = target ? sensorDC(contact.band) : null;
    cards.push(card(role, { id: 'lock', name: 'Sensor Lock', art: art('Signal in the Noise'), rollText: dc ? `Knowledge · DC ${dc}` : 'Knowledge',
      text: 'Nombra una nave: con éxito, el próximo disparo de tu tripulación contra ella tiene Ventaja y la fijación se gasta. Requiere el Sensor Array operativo.',
      play: { order: 'act' }, rolls: true, ready: ready && target && ship.systems?.['Sensor Array'] > 0,
      why: !ready ? 'El piloto anuncia el motor' : !target ? 'Elige una nave objetivo' : ship.systems?.['Sensor Array'] > 0 ? '' : 'Sensor Array fuera de servicio' }));
  }
  const entry = role !== 'keeper' && classActionFor(actor);
  if (entry) {
    const cost = { stress: 1, ...(entry.cls === 'Mystic' ? { hope: 1 } : {}) };
    cards.push({ kind: 'naval', id: 'class', name: entry.name, color: '#e9d5ff', foot: 'Clase · ' + entry.cls, art: actionArt(entry.name, classArt({ name: entry.cls })), cost,
      rollText: entry.cost || '', text: entry.text, params: CLASS_PARAMS[entry.cls] || [], play: { order: 'class' }, ready, why: ready ? '' : 'El piloto anuncia el motor', classAction: true });
  }
  return cards;
}

// The Keeper's hand for the selected enemy ship: its maneuver, each mount and its systems action.
export function keeperCards({ n, contact }) {
  const enemy = contact?.privateShip;
  if (!enemy) return [];
  const free = !!n.drive && enemy.hull > 0, cards = [];
  for (const id of ['close', 'open', 'evade', 'disengage']) cards.push(card('keeper', { id: 'enemy-move:' + id, name: MOVES[id].name, art: art(MANEUVER_ART[id]),
    rollText: `+1 · DC ${maneuverDC(n, id)}`, text: MOVES[id].hit + ' Mueve tú la miniatura.', play: { order: 'enemyMove', move: id }, ready: free && !enemy.acted.pilot, why: enemy.acted.pilot ? 'Ya maniobró' : free ? '' : 'El piloto anuncia el motor' }));
  for (const w of enemy.weapons) {
    const legal = inRange(WEAPONS[w], contact.band);
    cards.push(card('keeper', { id: 'enemy-fire:' + w, name: WEAPONS[w].name, art: art('Gun Run'), rollText: `${WEAPONS[w].qty}d${WEAPONS[w].sides}${WEAPONS[w].flat ? '+' + WEAPONS[w].flat : ''} × MR ${enemy.mountRating}`,
      text: 'Dispara contra la Evasión de la tripulación en el arco elegido.', params: ['arc'], play: { order: 'enemyFire', weapon: w },
      ready: free && !enemy.acted[w] && legal, why: enemy.acted[w] ? 'Ya disparó' : !free ? 'El piloto anuncia el motor' : legal ? '' : 'Fuera de alcance' }));
  }
  cards.push(card('keeper', { id: 'enemy-cool', name: ENGINEER_OPS.cool, art: art('Stillness'), rollText: '−3 Calor', text: 'La nave enemiga disipa 3 de Calor.',
    play: { order: 'enemyCool' }, ready: free && !enemy.acted.system, why: enemy.acted.system ? 'Ya actuó' : free ? '' : 'El piloto anuncia el motor' }));
  return cards;
}
