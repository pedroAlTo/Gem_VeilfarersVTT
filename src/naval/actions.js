import { CLASS_ACTIONS } from '../starshipSheetData.js';
import { requireActive, onRoundChange } from '../combatState.js';
import { shipWithChanges } from '../starshipJump.js';
import { rollAdversaryCheck } from '../attackFlow.js';
import { ARCS, ROLES, GUNNERS, DRIVES, MOVES, SIZES, WEAPONS, crewEligible, crewMember, crewEvasion, applyImpact, createFighterContact, maneuverDC, sensorDC, shipWeapons, inRange } from './encounter.js';

// Engineer operations of the Corebook (Shields and Heat, System damage).
export const ENGINEER_OPS = { reinforce: 'Reforzar arco', reroute: 'Redirigir escudos', boost: 'Refuerzo de emergencia', cool: 'Enfriar sistemas', compensate: 'Compensar', vent: 'Ventilar', repair: 'Reparar sistema' };

const demand = (condition, message) => { if (!condition) throw new Error(message); };
const has = (record, key) => typeof key === 'string' && Object.hasOwn(record, key);
const die = sides => Math.floor(Math.random() * sides) + 1;
const keeper = store => store.sessionRole !== 'player' && store.state.userRole === 'keeper';
const heat = (ship, amount) => Object.assign(ship, shipWithChanges(ship, { heat: Math.max(0, ship.heat + amount) }));
function recover(ship) {
  for (const arc of Object.keys(ARCS)) ship.shieldArcs[arc] = Math.min(ship.shieldArcs.maxPerArc, ship.shieldArcs[arc] + 2);
  if (!ship.firedThisRound) heat(ship, -1);
  ship.firedThisRound = false;
  ship.visible = false;
}
function announceDrive(n, ship, mode) {
  demand(!n.drive && has(DRIVES, mode), 'El motor ya se ha anunciado o el modo es inválido.');
  n.drive = mode;
  heat(ship, DRIVES[mode].heat);
  return 'Motor ' + mode;
}
function rollDamage(weapon, rating, critical, npc, randomDie) {
  const qty = weapon.qty * (critical && !npc ? 2 : 1);
  let sum = weapon.flat;
  for (let i = 0; i < qty; i++) sum += critical && npc ? weapon.sides : randomDie(weapon.sides);
  return sum * rating;
}
function pilotTurn({ n, ship, contact, action, check }) {
  demand(has(MOVES, action.move) && has(ARCS, action.arc), 'Elige una maniobra y su arco.');
  const move = MOVES[action.move];
  if (action.move === 'flank') demand(activeShip(contact), 'Elige la nave que flanqueas.');
  if (action.move === 'broadside') demand(['port','starboard'].includes(action.arc), 'La andanada requiere Babor o Estribor.');
  const dc = maneuverDC(n, action.move, action.underFire);
  const result = check('instinct', dc, DRIVES[n.drive].bonus);
  n.pilotEffect = n.pilotEffect.aim ? { aim: true } : {}; // critical aim lasts until the next shot
  let message = move.name;
  if (result.isCritical || result.total >= dc) {
    // Free flight: the ship is not moved for the pilot. A maneuver that changes the range tells
    // the crew to drag the miniature one band.
    n.heading = action.arc;
    if (action.move === 'aggressive') Object.assign(n.pilotEffect, { evasion: -1, attack: 1 });
    if (action.move === 'evade') n.pilotEffect.evasion = 2;
    if (action.move === 'broadside') n.pilotEffect.exposed = action.arc;
    if (action.move === 'flank') { n.pilotEffect.flankId = contact.id; n.pilotEffect.flankArc = action.arc; }
    if (result.isCritical) n.pilotEffect.aim = true;
    message += ' · éxito' + (move.step ? ' · mueve la nave una banda' : '');
  } else if (result.dominance === 'Fear') {
    heat(ship, 1);
    if (n.drive === 'Overdrive') {
      ship.systems['Primary Drive'] = Math.max(0, (ship.systems['Primary Drive'] ?? 3) - 1);
      message += ' · +1 Calor · Primary Drive −1';
    } else {
      n.pilotEffect.exposed = action.arc;
      message += ' · +1 Calor · ' + ARCS[action.arc] + ' expuesto';
    }
  } else message += ' · fallo';
  return { result, message };
}
const activeShip = contact => contact?.kind === 'ship' && !contact.hidden && contact.privateShip?.hull > 0;
const markStress = (actor, amount = 1) => {
  const stress = actor.stress || { current: 0, max: 6 };
  demand(stress.current + amount <= stress.max, actor.name + ' no tiene Stress libre.');
  return { stress: { ...stress, current: stress.current + amount } };
};
// The resource a crew member spends as Hope: Effort on the Sleeping path.
const spendHope = (actor, patch = {}) => {
  const key = actor.path === 'Sleeping' ? 'effort' : 'hope';
  demand((actor[key] || 0) >= 1, actor.name + ' no tiene ' + (key === 'effort' ? 'Effort' : 'Hope') + '.');
  return { ...patch, [key]: actor[key] - 1 };
};
const lower = value => String(value || '').trim().toLowerCase();
export const classActionFor = actor => CLASS_ACTIONS.find(a => lower(a.cls) === lower(actor?.characterClass)) || null;
const OVERCLOCK = { Weapons: 'Weapons', Drives: 'Primary Drive', Shields: '', Sensors: 'Sensor Array' };
function engineerTurn({ n, ship, action, check, actor }) {
  const op = action.order, arcs = ship.shieldArcs, name = ENGINEER_OPS[op];
  demand(name, 'Elige una operación de Ingeniería.');
  if (op === 'reinforce') {
    demand(has(ARCS, action.arc), 'Elige el arco que refuerzas.');
    heat(ship, 2); arcs[action.arc] += 2;
    return { message: name + ' · ' + ARCS[action.arc] + ' +2 · Calor ' + ship.heat + '/' + ship.heatCap };
  }
  if (op === 'reroute') {
    demand(has(ARCS, action.from) && has(ARCS, action.to) && action.from !== action.to && arcs[action.from] > 0, 'Elige dos arcos distintos; el de origen necesita Slots.');
    const moved = Math.min(2, arcs[action.from]);
    arcs[action.from] -= moved; arcs[action.to] += moved;
    return { message: name + ' · ' + ARCS[action.from] + ' → ' + ARCS[action.to] + ' · ' + moved };
  }
  if (op === 'boost') {
    for (const arc of Object.keys(ARCS)) arcs[arc] = Math.max(arcs[arc], arcs.maxPerArc);
    ship.heat = 0;
    for (const key of Object.keys(ship.systems)) ship.systems[key] = Math.max(0, ship.systems[key] - 1);
    return { message: name + ' · arcos restaurados · Calor 0 · sistemas −1' };
  }
  if (op === 'cool' || op === 'vent') {
    heat(ship, op === 'vent' ? -5 : -3);
    if (op === 'vent') ship.visible = true;
    return { message: name + ' · Calor ' + ship.heat + '/' + ship.heatCap };
  }
  if (op === 'compensate') {
    demand(has(ship.systems, action.system), 'Elige un sistema.');
    ship.compensated = action.system;
    return { message: name + ' · ' + action.system + ' · −1 Calor por ronda' };
  }
  demand(has(ship.systems, action.system) && ship.systems[action.system] === 0, 'Solo se repara un sistema fuera de servicio (Integrity 0).');
  const result = check('knowledge', 15, 0);
  let message = name + ' · ' + action.system;
  if (result.isCritical) { ship.systems[action.system] = 3; message += ' · Integrity completa'; }
  else if (result.total >= 15) { ship.systems[action.system] = 1; message += ' · Integrity 1'; }
  else if (result.dominance === 'Fear') return { result, message: message + ' · sigue fuera de servicio · +1 Stress', tokenPatch: markStress(actor) };
  else message += ' · sigue fuera de servicio';
  return { result, message };
}
function crewTurn(ctx) {
  const { n, ship, contact, action, check, randomDie } = ctx;
  if (action.station === 'engineer') return engineerTurn(ctx);
  if (action.station === 'pilot') return pilotTurn(ctx);
  demand(activeShip(contact), 'Elige una nave activa como objetivo.');
  if (action.station === 'sensors') {
    demand(ship.systems['Sensor Array'] > 0, 'El Sensor Array está fuera de servicio.');
    const dc = sensorDC(contact.band);
    const result = check('knowledge', dc, 0);
    if (result.isCritical || result.total >= dc) contact.locked = true;
    return { result, message: contact.name + (contact.locked ? ' · Sensor Lock' : ' · sin fijación') };
  }
  const weapon = shipWeapons(ship)[action.weapon];
  demand(GUNNERS.includes(action.station) && weapon?.ready && has(ARCS, action.arc), 'Selecciona montura y arco del objetivo.');
  demand(ship.systems.Weapons > 0, 'El sistema de armas está fuera de servicio.');
  const target = contact.privateShip;
  demand(inRange(weapon, contact.band), 'Arma fuera de alcance.');
  const flank = n.pilotEffect.flankId === contact.id && n.pilotEffect.flankArc === action.arc;
  const result = check('finesse', target.evasion, n.pilotEffect.attack || 0, contact.locked || n.pilotEffect.aim || flank, true);
  const hit = result.isCritical || result.total >= target.evasion;
  contact.locked = false; delete n.pilotEffect.aim;
  if (flank) { delete n.pilotEffect.flankArc; delete n.pilotEffect.flankId; }
  ship.firedThisRound = true;
  let message = weapon.name + (hit ? ' · impacto en ' : ' · fallo contra ') + contact.name;
  if (hit) {
    const raw = rollDamage(weapon, ship.mountRating, result.isCritical, false, randomDie);
    const impact = applyImpact(target, action.arc, raw);
    if (impact.lost > 0) contact.visibleDamage = true;
    n.impact = { revision: n.revision + 1, source: 'own', target: contact.id, arc: action.arc };
    return { result, message, privateNote: weapon.name + ' · ' + raw + ' de daño · ' + impact.absorbed + ' absorbidos · Casco ' + target.hull + '/' + target.maxHull };
  }
  return { result, message };
}
// The Captain's Spotlight: 1 Stress buys the crew Command Dice (d6) equal to Presence, minimum 1.
function captainTurn({ n, actor }) {
  const dice = Math.max(1, actor.traits?.presence || 0);
  n.commandDice = dice;
  return { message: 'Dados de mando · ' + dice + 'd6 para la tripulación', tokenPatch: markStress(actor) };
}
// A class action replaces the station's action: it pays its cost and the Keeper rules the effect.
function classTurn({ n, ship, action, actor }) {
  const entry = classActionFor(actor);
  demand(entry, 'La clase de ' + actor.name + ' no tiene acción naval.');
  let tokenPatch = markStress(actor), message = entry.name;
  if (entry.cls === 'Engineer') {
    demand(has(OVERCLOCK, action.system), 'Elige el sistema que sobrecargas.');
    heat(ship, 2);
    if (OVERCLOCK[action.system] && has(ship.systems, OVERCLOCK[action.system])) n.overclock = OVERCLOCK[action.system];
    message += ' · ' + action.system + ' · +2 Calor';
  }
  if (entry.cls === 'Mystic' || (entry.cls === 'Pilot' && action.greater === true)) {
    tokenPatch = spendHope(actor, tokenPatch);
    if (entry.cls === 'Pilot') message += ' · versión mayor';
  }
  return { message: actor.name + ' · ' + message, tokenPatch };
}
function keeperTurn({ store, n, ship, contact, action, randomDie }) {
  if (action.order === 'addFighter') {
    demand(n.contacts.length < 64, 'La escena está al límite de contactos.');
    const fighter = createFighterContact(n.contacts);
    n.contacts.push(fighter);
    return { message: fighter.name + ' · ' + fighter.band, contactId: fighter.id };
  }
  if (action.order === 'assignPilot') {
    demand(contact?.kind === 'ship' && !contact.hidden, 'Selecciona una nave.');
    const actor = store.state.tokens.find(t => t.id === action.assignment);
    demand(action.assignment === '' || crewEligible(actor, store.state.activeMapId), 'Selecciona un personaje de la escena.');
    contact.pilotId = action.assignment;
    return { message: contact.name + ' · Piloto · ' + (actor?.name || 'Sin asignar') };
  }
  if (action.order === 'assign') {
    demand(has(ROLES, action.station) && !n.spent[action.station], 'Ese puesto ya actuó.');
    const actor = store.state.tokens.find(t => t.id === action.assignment);
    demand(action.assignment === '' || crewEligible(actor, store.state.activeMapId), 'Selecciona un personaje de la escena.');
    if (actor) {
      const sameMember = id => crewMember(store.state.tokens.find(t => t.id === id)) === crewMember(actor);
      demand(!Object.values(n.spent).some(sameMember), 'Este tripulante ya actuó.');
      for (const role of Object.keys(ROLES)) if (sameMember(n.crew[role])) n.crew[role] = '';
    }
    n.crew[action.station] = action.assignment;
    return { message: ROLES[action.station] + ' · ' + (actor?.name || 'Sin asignar') };
  }
  if (action.order === 'drive') return { message: announceDrive(n, ship, action.drive) };
  if (action.order === 'dc') {
    demand(action.dc === null || Number.isInteger(action.dc) && action.dc > 0 && action.dc <= 40, 'DC de maniobra inválida.');
    n.maneuverDC = action.dc;
    return { message: action.dc === null ? 'DC de maniobra según la carta' : 'DC de maniobra ' + action.dc };
  }
  if (action.order === 'size') {
    demand(contact?.kind === 'ship' && SIZES.includes(action.size), 'Tamaño de nave inválido.');
    contact.size = action.size;
    return { message: contact.name + ' · tamaño ×' + action.size };
  }
  demand(!!n.drive && contact?.kind === 'ship' && contact.privateShip?.hull > 0, 'Selecciona la nave enemiga y anuncia el motor.');
  const enemy = contact.privateShip;
  if (action.order === 'enemyCool') {
    demand(!enemy.acted.system, 'La nave ya usó su acción de sistema.');
    heat(enemy,-3); enemy.acted.system = true;
    return { message: contact.name + ' · sistemas' };
  }
  if (action.order === 'enemyMove') {
    demand(!enemy.acted.pilot && has(MOVES, action.move), 'La nave ya maniobró o la maniobra es inválida.');
    // The Keeper flies the miniature by hand; the roll only says whether the maneuver comes off.
    const dc = maneuverDC(n, action.move);
    const result = rollAdversaryCheck({ actorName: contact.name, dc, modifier: 1 });
    enemy.acted.pilot = true;
    const success = result.isCritical || result.total >= dc;
    // An evasive maneuver sheds the crew's pending Sensor Lock on that ship.
    if (success && contact.locked && ['open', 'evade', 'disengage'].includes(action.move)) {
      if (['Long','Extreme'].includes(contact.band)) contact.locked = false;
      else if (contact.band === 'Standard') {
        const escape = rollAdversaryCheck({ actorName: contact.name, dc: 15 });
        if (escape.isCritical || escape.total >= 15) contact.locked = false;
      }
    }
    return { message: contact.name + ' · ' + MOVES[action.move].name + (success ? ' · éxito' : ' · fallo') + (contact.locked ? ' · Sensor Lock' : '') };
  }
  demand(action.order === 'enemyFire' && enemy.weapons.includes(action.weapon) && has(ARCS, action.arc), 'Orden de nave desconocida.');
  demand(!enemy.acted[action.weapon], 'La montura ya disparó esta ronda.');
  const weapon = WEAPONS[action.weapon];
  demand(inRange(weapon,contact.band), 'Montura enemiga fuera de alcance.');
  const defense = crewEvasion(ship,n,store.state.tokens);
  const result = rollAdversaryCheck({ actorName: contact.name, dc: defense, modifier: ship.visible ? 2 : 0,
    hasAdvantage: n.pilotEffect.exposed === action.arc });
  enemy.acted[action.weapon] = true; enemy.firedThisRound = true;
  if (!result.isCritical && result.total < defense) return { message: contact.name + ' · disparo fallido' };
  n.impact = { revision: n.revision + 1, source: contact.id, target: 'own', arc: action.arc };
  const hit = applyImpact(ship,action.arc,rollDamage(weapon,enemy.mountRating,result.isCritical,true,randomDie));
  return { message: 'Impacto en ' + ARCS[action.arc] + ' · ' + hit.absorbed + ' absorbidos · −' + hit.lost + ' Casco' };
}

// Commands carry the scene and its last seen revision. An old click or a retry cannot spend a second Spotlight.
export function resolveNavalAction(store, action, resolveCheck, randomDie = die) {
  const map = store.getActiveMap(), current = map?.naval;
  demand(current && map.id === action.mapId && current.revision === action.revision && current.round === action.round, 'La escena o la ronda ha cambiado. Revisa la orden.');
  demand(store.sessionRole !== 'player' && !store.state.roomPaused, 'La sala está en pausa.');
  const n = structuredClone(current), ship = structuredClone(store.state.starship);
  ship.systems ||= { 'Primary Drive': 3, 'Sensor Array': 3, Weapons: 3 };
  const contact = n.contacts.find(c => c.id === action.contactId);
  let turn;
  if (action.type === 'NAVAL_KEEPER') {
    demand(keeper(store), 'Solo el Keeper puede dar esa orden.');
    turn = keeperTurn({ store,n,ship,contact,action,randomDie });
  } else {
    const actor = store.state.tokens.find(t => t.id === action.actorId);
    demand(has(ROLES,action.station) && n.crew[action.station] === actor?.id && crewEligible(actor,map.id), 'Este tripulante no ocupa el puesto.');
    if (store.sessionRole === 'local' && !keeper(store)) demand(store.canEditToken(actor.id), 'Elige tu personaje asignado.');
    requireActive(actor);
    demand(ship.hull > 0, 'La nave está Dying.');
    demand(!n.spent[action.station] && !Object.values(n.spent).some(id => crewMember(store.state.tokens.find(t => t.id === id)) === crewMember(actor)),  'Spotlight usado en esta ronda.');
    if (action.order === 'drive' && action.station === 'pilot') turn = { message: announceDrive(n, ship, action.drive) };
    else {
      demand(!!n.drive, 'Anuncia el modo de motor al inicio de la ronda.');
      // A Command Die (d6) from the Captain's pool joins the station's next roll.
      let commandDie = 0;
      if (action.command === true) { demand(n.commandDice > 0, 'No quedan dados de mando.'); n.commandDice--; commandDie = randomDie(6); }
      let rolled = false;
      const check = (traitId, dc, customMod = 0, advantage = false, concealDC = false) => {
        rolled = true;
        const faces = action.faces;
        const valid = Array.isArray(faces) && (faces.length === 2 || faces.length === 3) &&
          faces.every((v,i) => Number.isInteger(v) && v >= 1 && v <= (i < 2 ? 12 : 6));
        return resolveCheck({ type: 'CHECK', actorId: actor.id, options: { traitId, dc, customMod: customMod + commandDie, hasAdvantage: !!advantage,
          hasDisadvantage: ship.hull <= 2, criticalChoice: 'resolve',
          ...(valid ? { forcedHope: faces[0], forcedFear: faces[1], forcedAdv: faces[2] } : {}) } }, store, { naval: true, concealDC, unmodified: action.station === 'sensors' });
      };
      const ctx = { n, ship, contact, action, check, randomDie, actor };
      if (action.order === 'class') turn = classTurn(ctx);
      else if (action.order === 'command') { demand(action.station === 'captain', 'Solo el Capitán reparte dados de mando.'); turn = captainTurn(ctx); }
      else {
        demand(action.station !== 'captain' && (action.station === 'engineer' || action.order === 'act'), 'Orden de puesto desconocida.');
        turn = crewTurn(ctx);
      }
      demand(!action.command || rolled, 'Esa carta no tira dados: guarda el dado de mando.');
      if (commandDie) turn.message += ' · dado de mando +' + commandDie;
      n.spent[action.station] = actor.id;
      if (!turn.result) store.setTokenSpotlight(actor.id,true);
    }
  }
  if (ship.systems['Sensor Array'] === 0) n.contacts.forEach(c => { c.locked = false; });
  const roll = turn.result;
  const comparison = roll && !GUNNERS.includes(action.station) ? ' / DC ' + roll.dc : '';
  n.note = turn.message + (roll ? ' · ' + roll.total + comparison : '');
  n.revision++;
  store._beforeTacticalMutation('Combate espacial');
  store.update({ maps: store.state.maps.map(m => m.id === map.id ? { ...m, naval: n } : m), starship: ship });
  if (turn.tokenPatch) store.updateToken(action.actorId, turn.tokenPatch);
  store.addLog({ sender: ship.name, type: 'NAVAL', title: turn.message, details: '' });
  if (turn.privateNote) store.addLog({ sender: 'Keeper', type: 'NAVAL', visibility: 'keeper', title: turn.privateNote, details: '' });
  const result = { ...turn.result, navalOutcome: turn.message };
  if (turn.contactId) result.contactId = turn.contactId;
  if (action.type === 'NAVAL_STATION' && GUNNERS.includes(action.station)) delete result.dc;
  return result;
}

// The naval round closes with the table's round (the round control at the top): shields
// regenerate, Heat bleeds off, and the stations, the drive, the Keeper's DC and the Command Dice
// start again. Runs on the Keeper's table only.
export function closeNavalRound(store) {
  if (store.sessionRole === 'player' || store.state.userRole !== 'keeper') return false;
  const map = store.getActiveMap(), current = map?.naval;
  if (!current) return false;
  const n = structuredClone(current), ship = structuredClone(store.state.starship);
  ship.systems ||= { 'Primary Drive': 3, 'Sensor Array': 3, Weapons: 3 };
  recover(ship);
  if (ship.compensated) heat(ship, -1);
  if (n.overclock && has(ship.systems, n.overclock)) ship.systems[n.overclock] = Math.max(0, ship.systems[n.overclock] - 1);
  for (const c of n.contacts) if (c.privateShip) { recover(c.privateShip); c.privateShip.acted = {}; }
  n.round++; n.revision++; n.spent = {}; n.drive = null; n.maneuverDC = null; n.commandDice = 0; delete n.overclock;
  n.note = 'Ronda ' + n.round + ' · escudos +2 por arco';
  store.update({ maps: store.state.maps.map(m => m.id === map.id ? { ...m, naval: n } : m), starship: ship });
  return true;
}
onRoundChange(store => { closeNavalRound(store); });
