import { FAUNA, isFauna, livingFauna, exposedCore, tentacleRange, clearFauna } from './fauna.js';
import { faunaPower, hurtFauna, faunaRound } from './faunaCombat.js';
import { CLASS_ACTIONS } from '../starshipSheetData.js';
import { requireActive, onRoundChange } from '../combatState.js';
import { shipWithChanges } from '../starshipJump.js';
import { rollAdversaryCheck } from '../attackFlow.js';
import { ARCS, ROLES, GUNNERS, DRIVES, MOVES, SIZES, WEAPONS, weaponFx, undetected, crewEligible, crewMember, crewEvasion, applyImpact, createFighterContact, createShipContact, createPropContact, freeBearing, SHIP_SIDES, PROPS, PROP_LOOKS, isWreck, isProp, validSize, validLook, roundScale, materializeScenery, maneuverDC, sensorDC, shipWeapons, inRange } from './encounter.js';
import { arcFacing, bandBetween, freezePositions } from './formation.js';
import { weaponById, shipById, SHIP_MODELS } from './shipCatalog.js';
import { layoutEncounter } from './layout.js';
import { roundKeyOf } from '../roundTracker.js';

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
// The drive mode stays engaged from round to round (its Heat is charged as each round opens).
// Switching it is free at any time and marks the new mode's Heat at once.
function announceDrive(n, ship, mode) {
  demand(has(DRIVES, mode), 'Modo de motor inválido.');
  demand(n.drive !== mode, 'Ese motor ya está activo.');
  n.drive = mode;
  heat(ship, DRIVES[mode].heat);
  return 'Motor ' + mode + (DRIVES[mode].heat ? ' · +' + DRIVES[mode].heat + ' Calor' : '');
}
const driveBonus = n => DRIVES[n.drive]?.bonus || 0;
// A hit waits for the Keeper (as with tokens on the 2D table): the damage window shows what the
// shields absorb and the Hull lost, and the Keeper adjusts, applies or cancels it.
function queueDamage(n, entry) {
  n.pending = [...(n.pending || []), { id: 'dmg-' + (n.revision + 1) + '-' + (n.pending?.length || 0), ...entry }].slice(-12);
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
  const result = check('instinct', dc, driveBonus(n));
  n.pilotEffect = n.pilotEffect.aim ? { aim: true } : {}; // critical aim lasts until the next shot
  let message = move.name;
  if (result.isCritical || result.total >= dc) {
    // Free flight: anyone aboard moves the ship. The maneuver gives only its tactical effect.
    n.heading = action.arc;
    if (action.move === 'aggressive') Object.assign(n.pilotEffect, { evasion: -1, attack: 1 });
    if (action.move === 'evade') n.pilotEffect.evasion = 2;
    if (action.move === 'broadside') n.pilotEffect.exposed = action.arc;
    if (action.move === 'flank') { n.pilotEffect.flankId = contact.id; n.pilotEffect.flankArc = action.arc; }
    if (result.isCritical) n.pilotEffect.aim = true;
    message += ' · éxito';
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
// The crew cannot aim at a cloaked ship nobody has detected (the players do not even see it).
const activeShip = contact => !contact?.hidden && (livingFauna(contact) ||
  contact?.kind === 'ship' && !undetected(contact) && contact.privateShip?.hull > 0);
const canDamage = c => c?.kind!=='leviathan' || exposedCore(c);
const defenseOf = c => isFauna(c) ? FAUNA[c.kind] : c.privateShip;
const hitType = fx => fx==='laser'||fx==='plasma'?'energy':'physical';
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
  return fireTurn(ctx);
}
// Who may fire the ship's weapons: the Gunners; with no Gunner seated, any crew member doubles
// on the guns (user request: the basic attack must always be there, as with 2D tokens).
export const canFire = (n, station) => GUNNERS.includes(station) || (Object.hasOwn(ROLES, station) && !GUNNERS.some(g => n.crew[g]));
// The basic attack: pick a weapon, touch the enemy, roll Finesse against its Evasion; a hit
// rolls the damage and hands it to the Keeper's damage window.
function fireTurn(ctx) {
  const { n, ship, contact, action, check, randomDie } = ctx;
  demand(activeShip(contact), 'Elige una nave activa como objetivo.');
  demand(canFire(n, action.station), 'Dispara el Artillero de la nave.');
  const weapon = shipWeapons(ship)[action.weapon];
  demand(weapon?.ready, 'Selecciona una montura de la ficha.');
  demand(ship.systems.Weapons > 0, 'El sistema de armas está fuera de servicio.');
  demand(canDamage(contact),'El exterior absorbe los impactos. Accede al núcleo.');
  const target = defenseOf(contact);
  demand(inRange(weapon, contact.band), 'Arma fuera de alcance.');
  // The shot hits the arc that faces the crew's ship; a Flank sends it to the declared arc with Advantage.
  const flank = n.pilotEffect.flankId === contact.id && has(ARCS, n.pilotEffect.flankArc);
  const arc = flank ? n.pilotEffect.flankArc : arcFacing(n, contact.id, 'own');
  const edge = shotEdge(action.edge);
  const result = check('finesse', target.evasion, n.pilotEffect.attack || 0, contact.locked || n.pilotEffect.aim || flank || edge === 'advantage', true, edge === 'disadvantage');
  const hit = result.isCritical || result.total >= target.evasion;
  contact.locked = false; delete n.pilotEffect.aim;
  if (flank) { delete n.pilotEffect.flankArc; delete n.pilotEffect.flankId; }
  ship.firedThisRound = true;
  const message = weapon.name + (hit ? ' · impacto en ' + (isFauna(contact)?'':ARCS[arc]+' de ') + contact.name + ' · el Keeper resuelve el daño' : ' · fallo contra ' + contact.name);
  // Every shot is seen on the table, hit or miss, drawn as its kind of weapon.
  n.impact = { revision: n.revision + 1, source: 'own', target: contact.id, arc, fx: weaponFx(weapon), ...(hit ? {} : { hit: false }) };
  if (hit) {
    const raw = rollDamage(weapon, ship.mountRating, result.isCritical, false, randomDie);
    queueDamage(n, { source: 'own', target: contact.id, arc, raw, damageType:hitType(weaponFx(weapon)), label: weapon.name + (result.isCritical ? ' · crítico' : '') });
    return { result, message, privateNote: weapon.name + ' · ' + raw + ' de daño en ' + ARCS[arc] + ' · pendiente del Keeper' };
  }
  return { result, message };
}
// Advantage or Disadvantage chosen with the weapon (as with a 2D token's attack). Each cancels the other.
export const SHOT_EDGES = ['normal', 'advantage', 'disadvantage'];
function shotEdge(edge) {
  demand(edge === undefined || SHOT_EDGES.includes(edge), 'Ventaja inválida.');
  return edge || 'normal';
}
// The Captain's Spotlight: 1 Stress buys the crew Command Dice (d6) equal to Presence, minimum 1.
function captainTurn({ n, actor }) {
  const dice = Math.max(1, actor.traits?.presence || 0);
  n.commandDice = dice;
  return { message: 'Dados de mando · ' + dice + 'd6 para la tripulación', tokenPatch: markStress(actor) };
}
// A class action replaces the station's action: it pays its cost and the Keeper rules the effect.
function classTurn({ n, ship, action, actor, contact }) {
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
  if (contact?.kind === 'ship' && !contact.hidden) message += ' → ' + contact.name;
  return { message: actor.name + ' · ' + message, tokenPatch };
}
// The Keeper's 3D dice for an enemy roll: the d20 and, with an edge, the d6.
function keeperDice(faces) {
  const valid = Array.isArray(faces) && (faces.length === 1 || faces.length === 2) &&
    Number.isInteger(faces[0]) && faces[0] >= 1 && faces[0] <= 20 && (faces.length === 1 || Number.isInteger(faces[1]) && faces[1] >= 1 && faces[1] <= 6);
  return valid ? { forcedD20: faces[0], forcedD6: faces[1] ?? null } : {};
}
// Where a new miniature goes on the table: the free bearing seen from the crew's ship, with every
// contact where it stands now (a moved ship included).
function openBearing(n, band = 'Standard', within) {
  const { points, own } = layoutEncounter(n);
  const taken = n.contacts.map(c => points.get(c.id)).filter(Boolean).map(p => Math.atan2(-(p[2] - own[2]), p[0] - own[0]));
  return freeBearing(n.contacts, band, taken, within);
}
// Planets, stars and nebulae are big: they enter farther out, at Long range, on the far side of the
// table (behind the enemy as the default camera sees it), like a backdrop.
const FAR_PROPS = ['planet', 'star', 'nebula'];
function keeperTurn({ store, n, ship, contact, action, randomDie }) {
  // Reserve belongs to this scene. Stored contacts never participate in a turn or a public snapshot.
  if (action.order === 'reserve') {
    demand(contact?.escape==null,'Resuelve primero la salida del Leviathan.');
    demand(contact,'Selecciona un contacto desplegado.');
    demand((n.reserve?.length||0)<64,'La reserva de esta escena está llena.');
    demand(!n.pending?.some(e=>e.source===contact.id||e.target===contact.id),'Resuelve primero el daño pendiente.');
    freezePositions(n,false);
    contact.locked=false;
    (n.reserve ||= []).push(contact);
    n.contacts=n.contacts.filter(c=>c!==contact);
    if(n.pilotEffect.flankId===contact.id){delete n.pilotEffect.flankId;delete n.pilotEffect.flankArc;}
    if(n.targetContactId===contact.id)delete n.targetContactId;
    if(n.impact?.target===contact.id||n.impact?.source===contact.id)delete n.impact;
    return {message:'Contacto retirado a la reserva',privateNote:contact.name+' · en reserva'};
  }
  if(action.order==='deploy'){
    const stored=n.reserve?.find(c=>c.id===action.contactId);
    demand(stored,'El contacto ya no está en la reserva.');
    demand(n.contacts.length<64,'La escena está al límite de contactos.');
    freezePositions(n,false);
    n.reserve=n.reserve.filter(c=>c!==stored);
    n.contacts.push(stored);
    return {message:'Contacto desplegado',privateNote:stored.name+' · desplegado',contactId:stored.id};
  }
  const allocated=n.reserve?.length?[...n.contacts,...n.reserve]:n.contacts;
  if (action.order === 'addFighter') {
    demand(n.contacts.length < 64, 'La escena está al límite de contactos.');
    const fighter = createFighterContact(allocated);
    n.contacts.push(fighter);
    return { message: fighter.name + ' · ' + fighter.band, contactId: fighter.id };
  }
  // «Añadir nave» (v2.72): a ship of the books or a custom one, from the Roster or the scene.
  if (action.order === 'addShip') {
    demand(n.contacts.length < 64, 'La escena está al límite de contactos.');
    const spec = action.ship && typeof action.ship === 'object' ? action.ship : {};
    demand(spec.name === undefined || (typeof spec.name === 'string' && spec.name.length <= 80), 'Nombre de nave inválido.');
    demand(spec.weapons === undefined || (Array.isArray(spec.weapons) && spec.weapons.length <= 12), 'Armas inválidas.');
    demand(spec.mountRating === undefined || (Number.isInteger(spec.mountRating) && spec.mountRating >= 1 && spec.mountRating <= 3), 'MR inválido.');
    demand(spec.catalogId === undefined || typeof spec.catalogId === 'string' && spec.catalogId.length <= 80, 'Nave del libro inválida.');
    const added = createShipContact(allocated, { ...spec, bearing: openBearing(n) });
    n.contacts.push(added);
    return { message: added.name + ' entra en escena · ' + added.band, contactId: added.id };
  }
  // Scene elements the Keeper places to build the scene: debris, a destroyed ship, asteroids, a beacon.
  if (action.order === 'addProp') {
    demand(n.contacts.length < 64, 'La escena está al límite de contactos.');
    demand(has(PROPS, action.prop), 'Elemento de escena desconocido.');
    demand(action.name === undefined || (typeof action.name === 'string' && action.name.length <= 80), 'Nombre inválido.');
    demand(action.size === undefined || validSize(action.prop, action.size), 'Escala inválida.');
    demand(action.look === undefined || validLook(action.prop, action.look), 'Aspecto inválido.');
    if(action.residualEnergy!==undefined)demand(isWreck(action.prop)&&typeof action.residualEnergy==='boolean','Energía residual inválida.');
    const band = FAR_PROPS.includes(action.prop) ? 'Long' : 'Standard';
    const added = createPropContact(allocated, action.prop, { residualEnergy: action.residualEnergy, name: action.name, size: action.size, look: action.look, band, bearing: openBearing(n, band, band === 'Long' ? [Math.PI / 12, Math.PI * 11 / 12] : undefined) });
    n.contacts.push(added);
    return { message: added.name + ' · elemento de escena', contactId: added.id };
  }
  // The round control at the top (v2.72): each ship of the scene is in the round like an adversary.
  if (action.order === 'roundMark') {
    demand(contact?.kind === 'ship'||livingFauna(contact), 'Selecciona una nave.');
    const key = roundKeyOf(store.getActiveMap());
    if (action.mark === 'acted') contact.roundSpotlight = key;
    else if (action.mark === 'pending') delete contact.roundSpotlight;
    else if (action.mark === 'out') contact.roundOut = true;
    else { demand(action.mark === 'in', 'Marca de ronda inválida.'); delete contact.roundOut; }
    const label = { acted: 'ya ha actuado', pending: 'pendiente', out: 'sale de la ronda', in: 'entra en la ronda' }[action.mark];
    return { message: contact.name + ' · ' + label };
  }
  if (action.order === 'assignPilot') {
    demand(contact?.kind === 'ship' && !contact.hidden, 'Selecciona una nave.');
    const actor = store.state.tokens.find(t => t.id === action.assignment);
    demand(action.assignment === '' || crewEligible(actor, store.state.activeMapId), 'Selecciona un personaje de la escena.');
    contact.pilotId = action.assignment;
    return { message: contact.name + ' · Piloto · ' + (actor?.name || 'Sin asignar') };
  }
  if (action.order === 'assign') {
    demand(has(ROLES, action.station), 'Puesto desconocido.');
    const actor = store.state.tokens.find(t => t.id === action.assignment);
    demand(action.assignment === '' || crewEligible(actor, store.state.activeMapId), 'Selecciona un personaje de la escena.');
    if (actor) {
      // One seat per player: moving them frees their previous station.
      const sameMember = id => crewMember(store.state.tokens.find(t => t.id === id)) === crewMember(actor);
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
    demand(contact && validSize(contact.kind, action.size), 'Tamaño inválido.');
    contact.size = isProp(contact) ? roundScale(action.size) : action.size;
    return { message: contact.name + ' · tamaño ×' + action.size };
  }
  if (action.order === 'faunaPower') return faunaPower({store,n,ship,contact,action,randomDie});
  if (action.order === 'edit') return editShip({ n, ship, contact, action });
  if (action.order === 'applyDamage' || action.order === 'cancelDamage') return settleDamage({ n, ship, action });
  // The Keeper acts with an enemy ship whenever the fiction calls for it, as with adversary tokens.
  const creature=action.order==='faunaFire';
  demand(creature ? livingFauna(contact)&&!contact.hidden&&FAUNA[contact.kind].attack
    : contact?.kind === 'ship' && contact.privateShip?.hull > 0, 'Selecciona una nave enemiga activa.');
  const enemy = contact.privateShip;
  // Acting with a ship is its Spotlight in this round (the round control marks it), and brings it back in.
  if (['enemyMove', 'enemyFire', 'enemyCool','faunaFire'].includes(action.order)) { contact.roundSpotlight = roundKeyOf(store.getActiveMap()); delete contact.roundOut; }
  if (action.order === 'enemyCool') {
    heat(enemy,-3);
    return { message: contact.name + ' · sistemas' };
  }
  if (action.order === 'enemyMove') {
    demand(has(MOVES, action.move), 'Maniobra inválida.');
    // The Keeper flies the miniature by hand; the roll only says whether the maneuver comes off.
    const dc = maneuverDC(n, action.move);
    const result = rollAdversaryCheck({ actorName: contact.name, traitName: MOVES[action.move].name, dc, modifier: 1, ...keeperDice(action.faces) });
    const success = result.isCritical || result.total >= dc;
    // An evasive maneuver sheds the crew's pending Sensor Lock on that ship.
    if (success && contact.locked && ['open', 'evade', 'disengage'].includes(action.move)) {
      if (['Long','Extreme'].includes(contact.band)) contact.locked = false;
      else if (contact.band === 'Standard') {
        const escape = rollAdversaryCheck({ actorName: contact.name, dc: 15 });
        if (escape.isCritical || escape.total >= 15) contact.locked = false;
      }
    }
    return { result, message: contact.name + ' · ' + MOVES[action.move].name + (success ? ' · éxito' : ' · fallo') + (contact.locked ? ' · Sensor Lock' : '') };
  }
  const species=FAUNA[contact.kind];
  if(creature){
    demand(['tentacle','multi'].includes(action.weapon),'Ataque de criatura inválido.');
    contact.multiLeft=action.weapon==='multi'?(contact.multiLeft||3)-1:0;
    delete contact.phase;
    if(!contact.multiLeft)delete contact.ink;
  }else demand(action.order === 'enemyFire' && enemy.weapons.includes(action.weapon), 'Orden de nave desconocida.');
  const weapon = creature ? {...species,name:'Tentacle'} : WEAPONS[action.weapon], edge = shotEdge(action.edge);
  // Any ship fires at any other (v2.74): the crew's ship (by default) or another ship of the scene.
  const targetId = action.targetId === undefined ? 'own' : action.targetId;
  demand(typeof targetId === 'string' && targetId !== contact.id, 'Elige otra nave como objetivo.');
  const other = targetId === 'own' ? null : n.contacts.find(c => c.id === targetId);
  demand(targetId==='own' ? ship.hull>0 : activeShip(other), 'Elige una nave activa como objetivo.');
  demand(canDamage(other),'El exterior absorbe los impactos. Accede al núcleo.');
  const distance=bandBetween(n,contact.id,targetId);
  demand(creature?tentacleRange(distance):inRange(weapon,distance),'Montura fuera de alcance.');
  const arc = arcFacing(n, targetId, contact.id);
  const defense = other ? defenseOf(other).evasion : crewEvasion(ship,n,store.state.tokens);
  const result = rollAdversaryCheck({ actorName: contact.name, traitName: weapon.name, dc: defense, modifier: (creature?species.attack:0)+(!other && ship.visible ? 2 : 0),
    hasAdvantage: (!other && n.pilotEffect.exposed === arc) || edge === 'advantage', hasDisadvantage: edge === 'disadvantage', ...keeperDice(action.faces) });
  if(!creature)enemy.firedThisRound = true;
  const fx = creature ? (species.type==='void'?'plasma':'kinetic') : weaponFx(weaponById(action.weapon) || weapon);
  const against = other ? ' → ' + other.name : '';
  if (!result.isCritical && result.total < defense) {
    n.impact = { revision: n.revision + 1, source: contact.id, target: targetId, arc, fx, hit: false };
    return { result, message: contact.name + against + ' · disparo fallido' };
  }
  n.impact = { revision: n.revision + 1, source: contact.id, target: targetId, arc, fx };
  const raw = rollDamage(weapon,creature?1:enemy.mountRating,result.isCritical,true,randomDie);
  queueDamage(n, { source: contact.id, target: targetId, arc, raw, damageType:creature?species.type:hitType(fx), label: contact.name + against + ' · ' + weapon.name + (result.isCritical ? ' · crítico' : '') });
  return { result, message: contact.name + ' · impacto en ' + (isFauna(other)?other.name:ARCS[arc] + (other ? ' de ' + other.name : '')) + ' · el Keeper resuelve el daño' };
}

// The Keeper's damage window: apply (with an adjusted amount or arc) or cancel a pending hit.
function settleDamage({ n, ship, action }) {
  const entry = (n.pending || []).find(p => p.id === action.pendingId);
  demand(entry, 'Ese daño ya se resolvió.');
  n.pending = n.pending.filter(p => p !== entry);
  const own = entry.target === 'own', contact = !own && n.contacts.find(c => c.id === entry.target);
  const name = own ? ship.name : contact?.name || 'Nave';
  if (action.order === 'cancelDamage') return { message: 'Daño cancelado · ' + name, privateNote: entry.label + ' · cancelado' };
  const target = own ? ship : contact?.privateShip;
  const raw = action.raw === undefined ? entry.raw : action.raw;
  demand(int(raw, 999), 'Daño inválido.');
  if(livingFauna(contact))return hurtFauna(n,contact,raw,entry.damageType);
  demand(target, 'La nave ya no está en la escena.');
  const arc = has(ARCS, action.arc) ? action.arc : entry.arc;
  const hit = applyImpact(target, arc, raw);
  const detail = ARCS[arc] + ' · ' + hit.absorbed + ' absorbidos · −' + hit.lost + ' Casco';
  if (own) return { message: 'Impacto en ' + detail };
  if (target.hull === 0) return { message: wreck(n, contact), privateNote: entry.label + ' · ' + raw + ' en ' + detail };
  if (hit.lost > 0) contact.visibleDamage = true;
  return { message: name + ' · daño aplicado' + (hit.lost > 0 ? ' · daños visibles' : ''), privateNote: entry.label + ' · ' + raw + ' en ' + detail + ' · Casco ' + target.hull + '/' + target.maxHull };
}

// At 0 Hull an enemy explodes and leaves space debris where it was: a fixed marker that can't be
// targeted, moved or flown. Its hits still waiting in the Keeper's window are dropped.
export function wreck(n, contact) {
  const name = contact.name;
  if (contact.model === 'fighter' && contact.size === undefined) contact.size = 0.5;
  Object.assign(contact, { kind: 'wreck', look: validLook('wreck',contact.model) ? contact.model : 'corvette', name: 'Chatarra de ' + name, locked: false, visibleDamage: false });
  for (const key of ['privateShip', 'model', 'pilotId', 'stealth', 'detected', 'side']) delete contact[key];
  n.pending = (n.pending || []).filter(e => e.target !== contact.id && e.source !== contact.id);
  if (n.pilotEffect.flankId === contact.id) { delete n.pilotEffect.flankId; delete n.pilotEffect.flankArc; }
  n.explosion = { revision: n.revision + 1, id: contact.id };
  return name + ' explota · queda chatarra espacial';
}

// The Keeper edits any ship from its sheet, as with a token: name, size, Hull, Heat, arcs,
// Evasion, Mount Rating and systems; contacts can also be hidden or removed.
const int = (value, max, min = 0) => Number.isInteger(value) && value >= min && value <= max;
function editShip({ n, ship, contact, action }) {
  const p = action.patch, own = action.contactId === 'own';
  demand(p && typeof p === 'object' && !Array.isArray(p), 'Cambio inválido.');
  demand(own || contact, 'Selecciona una nave.');
  const target = own ? ship : contact.privateShip, changes = [];
  if (p.name !== undefined) {
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    demand(name && name.length <= 60, 'Nombre inválido.');
    if (own) ship.name = name; else contact.name = name;
    changes.push('nombre');
  }
  // A miniature is independent of the book's stats, existing damage and assigned crew.
  if (p.model !== undefined) {
    demand((own || contact?.kind==='ship') && has(SHIP_MODELS,p.model), 'Modelo de nave inválido.');
    if(own)ship.model=p.model;else contact.model=p.model;
    changes.push('Modelo 3D');
  }
  for (const [field, label] of [['registry', 'Matrícula'], ['homePort', 'Puerto base'], ['hullClass', 'Clase de nave']]) {
    const value = p[field];
    if (value === undefined) continue;
    demand(own && typeof value === 'string' && value.length <= 200, 'Datos de nave inválidos.');
    if (field === 'hullClass') demand(!shipById(ship.catalogId), 'Cambia la clase en la ficha completa.');
    ship[field] = value.trim();
    changes.push(label);
  }
  // A scene element (v2.73): any kind of scenery, its look and a free scale.
  if (!own && isProp(contact) && p.kind !== undefined) {
    demand(has(PROPS, p.kind), 'Elemento de escena desconocido.');
    if (contact.kind !== p.kind) {
      contact.kind = p.kind;
      demand(!n.pending?.some(e=>e.source===contact.id||e.target===contact.id),'Resuelve primero el daño pendiente.');
      clearFauna(contact);
      if(!isWreck(p.kind))delete contact.residualEnergy;
      if (PROP_LOOKS[p.kind]) contact.look = validLook(p.kind, contact.look) ? contact.look : Object.keys(PROP_LOOKS[p.kind])[0]; else delete contact.look;
    }
    changes.push(PROPS[p.kind]);
  }
  if(p.residualEnergy!==undefined){
    demand(!own && isWreck(contact.kind) && typeof p.residualEnergy==='boolean','Energía residual inválida.');
    if(p.residualEnergy)delete contact.residualEnergy;else contact.residualEnergy=false;
    changes.push('energía residual');
  }
  if (!own && isProp(contact) && p.pinned !== undefined) {
    demand(typeof p.pinned === 'boolean', 'Bloqueo inválido.');
    if (p.pinned) contact.pinned = true; else delete contact.pinned;
    changes.push(p.pinned ? 'bloqueado' : 'desbloqueado');
  }
  if (!own && isProp(contact) && p.look !== undefined) {
    demand(validLook(contact.kind, p.look), 'Aspecto inválido.');
    contact.look = p.look;
    changes.push(PROP_LOOKS[contact.kind][p.look]);
  }
  for(const key of ['hp','stress']){
    if(p[key]===undefined)continue;
    const max=FAUNA[contact?.kind]?.[key];
    demand(max && int(p[key],max),'Valor de criatura inválido.');
    contact[key]=p[key];
    changes.push(key+' '+p[key]);
  }
  if (p.size !== undefined) {
    const prop = !own && isProp(contact);
    demand(prop ? validSize(contact.kind, p.size) : SIZES.includes(p.size), prop ? 'Escala inválida.' : 'Tamaño de nave inválido.');
    const size = prop ? roundScale(p.size) : p.size;
    if (own) ship.size = size; else contact.size = size;
    changes.push((prop ? 'escala ×' : 'tamaño ×') + size);
  }
  // Stealth (v2.73): the ship stays on the table, cloaked (a shimmer and its outline) for everyone.
  if (p.stealth !== undefined) {
    demand(typeof p.stealth === 'boolean' && (own || contact.kind === 'ship'), 'Solo una nave entra en sigilo.');
    if (own) { if (p.stealth) n.stealth = true; else delete n.stealth; } else if (p.stealth) contact.stealth = true; else { delete contact.stealth; delete contact.detected; }
    const name = own ? ship.name : contact.name;
    demand(Object.keys(p).length === 1, 'El sigilo va solo.');
    return { message: name + (p.stealth ? ' entra en sigilo' : ' sale del sigilo') };
  }
  // Detected or not (v2.73): an enemy in stealth is invisible to the players until a sensor sweep
  // beats its concealment or a power reveals it; then they see it, still cloaked.
  if (p.detected !== undefined) {
    demand(!own && contact.kind === 'ship' && contact.stealth === true && typeof p.detected === 'boolean', 'Solo una nave en sigilo puede ser detectada.');
    demand(Object.keys(p).length === 1, 'La detección va sola.');
    if (p.detected) contact.detected = true; else delete contact.detected;
    if (!p.detected) contact.locked = false;
    return { message: contact.name + (p.detected ? ' es detectada: los jugadores la ven' : ' se pierde de nuevo en su sigilo') };
  }
  if (p.side !== undefined) {
    demand(!own && contact.kind === 'ship' && typeof p.side === 'string' && has(SHIP_SIDES, p.side), 'Bando inválido.');
    demand(Object.keys(p).length === 1, 'El bando va solo.');
    contact.side = p.side;
    return { message: contact.name + ' · nave ' + SHIP_SIDES[p.side].toLowerCase() };
  }
  if (!own && p.hidden !== undefined) { contact.hidden = p.hidden === true; contact.locked = contact.locked && !contact.hidden; changes.push(contact.hidden ? 'oculta' : 'visible'); }
  if (!own && p.remove === true) {
    demand(n.contacts.length > 1, 'La escena necesita al menos un contacto.');
    n.contacts = n.contacts.filter(c => c !== contact);
    n.pending = (n.pending || []).filter(e => e.target !== contact.id && e.source !== contact.id);
    if (n.pilotEffect.flankId === contact.id) { delete n.pilotEffect.flankId; delete n.pilotEffect.flankArc; }
    if (n.targetContactId === contact.id) delete n.targetContactId;
    return { message: contact.name + ' · retirada de la escena' };
  }
  if (target) {
    if(p.maxPerArc!==undefined){
      demand(int(p.maxPerArc,100),'Escudos inválidos.');
      target.shieldArcs.maxPerArc=p.maxPerArc;
      for(const arc of Object.keys(ARCS))target.shieldArcs[arc]=Math.min(target.shieldArcs[arc],p.maxPerArc);
      changes.push('Max Slots');
    }
    if (p.maxHull !== undefined) { demand(int(p.maxHull, 10000, 1), 'Casco máximo inválido.'); target.maxHull = p.maxHull; target.hull = Math.min(target.hull, p.maxHull); changes.push('Casco máx.'); }
    if (p.hull !== undefined) { demand(int(p.hull, target.maxHull), 'Casco inválido.'); target.hull = p.hull; changes.push('Casco ' + p.hull); }
    if (p.heat !== undefined) { demand(int(p.heat, 10000), 'Calor inválido.'); Object.assign(target, own ? shipWithChanges(target, { heat: p.heat }) : { heat: p.heat }); changes.push('Calor ' + p.heat); }
    if (p.evasion !== undefined) { demand(int(p.evasion, 40, 1), 'Evasión inválida.'); if (own) target.evasionBase = p.evasion; else target.evasion = p.evasion; changes.push('Evasión ' + p.evasion); }
    if (p.mountRating !== undefined) { demand(int(p.mountRating, 3, 1), 'MR inválido.'); target.mountRating = p.mountRating; changes.push('MR ' + p.mountRating); }
    if (p.arcs !== undefined) {
      demand(p.arcs && Object.entries(p.arcs).every(([arc, v]) => has(ARCS, arc) && int(v, 100)), 'Escudos inválidos.');
      Object.assign(target.shieldArcs, p.arcs); changes.push('escudos');
    }
    if (p.systems !== undefined) {
      demand(p.systems && Object.entries(p.systems).every(([key, v]) => has(target.systems || {}, key) && int(v, 3)), 'Sistemas inválidos.');
      Object.assign(target.systems, p.systems); changes.push('sistemas');
    }
  }
  demand(changes.length, 'Nada que cambiar.');
  if (!own && target?.hull === 0) return { message: wreck(n, contact), privateNote: contact.name + ' · ' + changes.join(' · ') };
  const name = own ? ship.name : contact.name;
  // Numbers of a hostile ship stay with the Keeper.
  return own ? { message: name + ' · ' + changes.join(' · ') } : { message: name + ' · editada', privateNote: name + ' · ' + changes.join(' · ') };
}

// Commands carry the scene and its last seen revision. An old click or a retry cannot spend a second Spotlight.
export function resolveNavalAction(store, action, resolveCheck, randomDie = die) {
  const map = store.getActiveMap(), current = map?.naval;
  demand(current && map.id === action.mapId && current.revision === action.revision && current.round === action.round, 'La escena o la ronda ha cambiado. Revisa la orden.');
  demand(store.sessionRole !== 'player' && !store.state.roomPaused, 'La sala está en pausa.');
  const n = materializeScenery(structuredClone(current)), ship = structuredClone(store.state.starship);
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
    // No turn order and no lock: the Keeper hands the Spotlight around as on the 2D table, and
    // each action pays its own cost (Heat, Stress, Hope) as it is used.
    if (action.order === 'drive' && action.station === 'pilot') turn = { message: announceDrive(n, ship, action.drive) };
    else {
      // A Command Die (d6) from the Captain's pool joins the station's next roll.
      let commandDie = 0;
      if (action.command === true) { demand(n.commandDice > 0, 'No quedan dados de mando.'); n.commandDice--; commandDie = randomDie(6); }
      let rolled = false;
      const check = (traitId, dc, customMod = 0, advantage = false, concealDC = false, disadvantage = false) => {
        rolled = true;
        const faces = action.faces;
        const valid = Array.isArray(faces) && (faces.length === 2 || faces.length === 3) &&
          faces.every((v,i) => Number.isInteger(v) && v >= 1 && v <= (i < 2 ? 12 : 6));
        return resolveCheck({ type: 'CHECK', actorId: actor.id, options: { traitId, dc, customMod: customMod + commandDie, hasAdvantage: !!advantage,
          hasDisadvantage: ship.hull <= 2 || disadvantage || (action.station==='sensors' && n.contacts.some(c=>c.escape!=null)), criticalChoice: 'resolve',
          ...(valid ? { forcedHope: faces[0], forcedFear: faces[1], forcedAdv: faces[2] } : {}) } }, store, { naval: true, concealDC, unmodified: action.station === 'sensors' });
      };
      const ctx = { n, ship, contact, action, check, randomDie, actor };
      if (action.order === 'class') turn = classTurn(ctx);
      else if (action.order === 'command') { demand(action.station === 'captain', 'Solo el Capitán reparte dados de mando.'); turn = captainTurn(ctx); }
      else if (action.order === 'fire') turn = fireTurn(ctx);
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
  // An attack keeps the enemy's Evasion hidden.
  const attack = action.type === 'NAVAL_STATION' ? GUNNERS.includes(action.station) || action.order === 'fire' : ['enemyFire','faunaFire'].includes(action.order);
  const comparison = roll && !attack ? ' / DC ' + roll.dc : '';
  n.note = turn.message + (roll ? ' · ' + roll.total + comparison : '');
  n.revision++;
  store._beforeTacticalMutation('Combate espacial');
  store.update({ maps: store.state.maps.map(m => m.id === map.id ? { ...m, naval: n } : m), starship: ship });
  if (turn.tokenPatch) store.updateToken(action.actorId, turn.tokenPatch);
  store.addLog({ sender: ship.name, type: 'NAVAL', title: turn.message, details: '' });
  if (turn.privateNote) store.addLog({ sender: 'Keeper', type: 'NAVAL', visibility: 'keeper', title: turn.privateNote, details: '' });
  const result = { ...turn.result, navalOutcome: turn.message };
  if (turn.contactId) result.contactId = turn.contactId;
  // The table's roll banner says whether it came off without giving away an attack's Evasion.
  if (roll && Number.isFinite(roll.dc)) result.navalHit = !!roll.isCritical || roll.total >= roll.dc;
  if (attack) delete result.dc;
  return result;
}

// The naval round closes with the table's round (the round control at the top): shields
// regenerate, Heat bleeds off, and the stations, the drive, the Keeper's DC and the Command Dice
// start again. Runs on the Keeper's table only.
export function closeNavalRound(store) {
  if (store.sessionRole === 'player' || store.state.userRole !== 'keeper') return false;
  const map = store.getActiveMap(), current = map?.naval;
  if (!current) return false;
  const n = materializeScenery(structuredClone(current)), ship = structuredClone(store.state.starship);
  ship.systems ||= { 'Primary Drive': 3, 'Sensor Array': 3, Weapons: 3 };
  recover(ship);
  if (ship.compensated) heat(ship, -1);
  if (n.overclock && has(ship.systems, n.overclock)) ship.systems[n.overclock] = Math.max(0, ship.systems[n.overclock] - 1);
  for (const c of n.contacts) if (c.privateShip) recover(c.privateShip);
  // The drive stays engaged and charges its Heat for the new round.
  const driveHeat = DRIVES[n.drive]?.heat || 0;
  if (driveHeat) heat(ship, driveHeat);
  n.round++; n.revision++; n.spent = {}; n.commandDice = 0; delete n.overclock;
  const faunaNote=faunaRound(store,n,ship);
  n.note = 'Ronda ' + n.round + ' · escudos +2 por arco' + (driveHeat ? ' · Motor ' + n.drive + ' +' + driveHeat + ' Calor' : '')+(faunaNote?' · '+faunaNote:'');
  n.note=n.note.slice(0,500);
  store.update({ maps: store.state.maps.map(m => m.id === map.id ? { ...m, naval: n } : m), starship: ship });
  return true;
}
onRoundChange(store => { closeNavalRound(store); });
