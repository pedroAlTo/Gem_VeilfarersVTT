import { beginStation, canUseReading, crewSupport, gunneryCheck, spendDiscipline, weaponEffects } from './crewPowers.js';
import { mountArc, lockDC, crewTier, contactTier } from './mountRules.js';
import { navalType, recoverArcs } from './hull.js';
import { FAUNA, isFauna, livingFauna, exposedCore, tentacleRange, clearFauna } from './fauna.js';
import { faunaPower, hurtFauna, faunaRound } from './faunaCombat.js';
import { CLASS_ACTIONS } from '../starshipSheetData.js';
import { requireActive, onRoundChange } from '../combatState.js';
import { shipWithChanges } from '../starshipJump.js';
import { rollAdversaryCheck } from '../attackFlow.js';
import { rollCalc } from '../logCalc.js';
import { rollVeilfarersCheck } from '../rulesEngine.js';
import { validFaces } from '../tableDice.js';
import { queueHit, finishHit, logNavalDamage } from './damage.js';
import { ARCS, ROLES, GUNNERS, DRIVES, MOVES, SIZES, WEAPONS, weaponFx, undetected, crewEligible, crewMember, crewEvasion, contactWeapon, applyImpact, createFighterContact, createShipContact, createPropContact, freeBearing, SHIP_SIDES, PROPS, PROP_LOOKS, isWreck, isProp, validSize, validLook, roundScale, materializeScenery, maneuverDC, shipWeapons } from './encounter.js';
import { disadvantageWhy, arcFacing, bandBetween, freezePositions, rescaleScene, shotRange } from './formation.js';
import { sceneScale, validSceneScale } from './pose.js';
import { weaponById, shipById, SHIP_MODELS, MOUNT_ARCS } from './shipCatalog.js';
import { layoutEncounter } from './layout.js';
import { roundKeyOf } from '../roundTracker.js';
import { systemRule, ensureSystems, systemPenalty, systemOffline, penaltyNote, hasData, recordScan, damageSystem, SYSTEM_DIE, SYSTEM_DAMAGE_LOSS } from './systemDamage.js';

// Engineer operations of the Corebook (Shields and Heat, System damage).
export const ENGINEER_OPS = { reinforce: 'Reforzar arco', reroute: 'Redirigir escudos', boost: 'Refuerzo de emergencia', cool: 'Enfriar sistemas', compensate: 'Compensar', vent: 'Ventilar', repair: 'Reparar sistema' };

const demand = (condition, message) => { if (!condition) throw new Error(message); };
const has = (record, key) => typeof key === 'string' && Object.hasOwn(record, key);
const die = sides => Math.floor(Math.random() * sides) + 1;
const keeper = store => store.sessionRole !== 'player' && store.state.userRole === 'keeper';
const heat = (ship, amount) => Object.assign(ship, shipWithChanges(ship, { heat: Math.max(0, ship.heat + amount) }));
function recover(ship) {
  const before=ship.shieldArcs;
  ship.shieldArcs = recoverArcs(before, ship.plasmaArcs);
  ship.regenerated=Object.fromEntries(Object.keys(ARCS).map(a=>[a,Math.max(0,ship.shieldArcs[a]-before[a])]));
  delete ship.plasmaArcs;
  if (!ship.firedThisRound) heat(ship, -1);
  ship.firedThisRound = false;
  ship.visible = false;
}
// The drive mode stays engaged from round to round (its Heat is charged as each round opens).
// Switching it is free at any time and marks the new mode's Heat at once.
function announceDrive(n, ship, mode) {
  demand(has(DRIVES, mode), 'Modo de motor inválido.');
  demand(n.drive !== mode, 'Ese motor ya está activo.');
  // Optional System Damage: a damaged Primary Drive cannot take Overdrive; offline, only Cruise.
  if (systemRule(n)) {
    demand(mode === 'Cruise' || !systemOffline(ship, 'Primary Drive'), 'Primary Drive fuera de servicio: solo Cruise.');
    demand(mode !== 'Overdrive' || (ship.systems?.['Primary Drive'] ?? 3) >= 2, 'Primary Drive dañado: no admite Overdrive.');
  }
  n.drive = mode;
  heat(ship, DRIVES[mode].heat);
  return 'Motor ' + mode + (DRIVES[mode].heat ? ' · +' + DRIVES[mode].heat + ' Calor' : '');
}
const driveBonus = n => DRIVES[n.drive]?.bonus || 0;
// Locks belong to one target and one source. Evasion uses their separation,
// even when both miniatures belong to the Keeper.
function evadeLock(n, target, move, instinct = 0) {
  if ((!target.locked && !target.lockedBy) || !['open','evade','disengage'].includes(move)) return '';
  const band = bandBetween(n, target.lockedBy || 'own', target === n ? 'own' : target.id);
  if (['Adjacent','Engagement'].includes(band)) return '';
  let note = '';
  if (band === 'Standard') {
    const escape = rollVeilfarersCheck({traitName: 'Instinct', traitMod: instinct, dc: 15});
    note = ` · Instinct ${escape.total} / DC 15`;
    if (!escape.isCritical && escape.total < 15) return note + ' · mantiene Sensor Lock';
  }
  if (target !== n) target.locked = false;
  delete target.lockedBy;
  return note + ' · rompe Sensor Lock';
}

function pilotTurn({ n, ship, contact, action, check, actor }) {
  demand(has(MOVES, action.move) && has(ARCS, action.arc), 'Elige una maniobra y su arco.');
  const move = MOVES[action.move];
  if (action.move === 'flank') demand(activeShip(contact), 'Elige la nave que flanqueas.');
  if (action.move === 'broadside') demand(['port','starboard'].includes(action.arc), 'La andanada requiere Babor o Estribor.');
  const dc = maneuverDC(n, action.move, action.underFire);
  if (action.useReading) demand(activeShip(contact) && canUseReading(n, actor.id, contact.id), 'La lectura ya no se aplica a este objetivo.');
  demand(!systemRule(n) || !systemOffline(ship, 'Primary Drive'), 'Primary Drive fuera de servicio: no hay maniobras.');
  const strain = systemPenalty(n, ship, 'Primary Drive');
  const result = check('instinct', dc, driveBonus(n) + strain.mod, action.useReading === true, false, strain.disadvantage);
  n.pilotEffect = n.pilotEffect.aim ? { aim: true } : {}; // critical aim lasts until the next shot
  let message = move.name + (action.useReading ? ' · Read the Enemy' : '') + penaltyNote(n, ship, 'Primary Drive');
  if (result.isCritical || result.total >= dc) {
    // Free flight: anyone aboard moves the ship. The maneuver gives only its tactical effect.
    n.heading = action.arc;
    if (action.move === 'aggressive') Object.assign(n.pilotEffect, { evasion: -1, attack: 1 });
    if (action.move === 'evade') n.pilotEffect.evasion = 2;
    if (action.move === 'broadside') n.pilotEffect.exposed = action.arc;
    if (action.move === 'flank') { n.pilotEffect.flankId = contact.id; n.pilotEffect.flankArc = action.arc; }
    if (result.isCritical) n.pilotEffect.aim = true;
    message += ' · éxito' + evadeLock(n, n, action.move, actor.traits?.instinct);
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
function sensorLock({ n, ship, contact, action, check }) {
  const keeperShot = action.type === 'NAVAL_KEEPER';
  const source = keeperShot ? contact : n;
  const target = keeperShot ? (action.targetId === 'own' ? n : n.contacts.find(c => c.id === action.targetId)) : contact;
  if (keeperShot) demand(contact?.kind === 'ship' && contact.privateShip?.hull > 0, 'Selecciona una nave activa.');
  // Sensors or the guns; with no Gunner seated, whoever doubles on the guns locks too (else an
  // Extreme shot would ask for a lock nobody can make).
  else demand(action.station === 'sensors' || canFire(n, action.station), 'Requiere Sensores o Artillería.');
  demand(target !== source && (target === n ? ship.hull > 0 : target?.kind === 'ship' && activeShip(target)), 'Elige una nave activa como objetivo.');
  demand((keeperShot ? source.privateShip : ship).systems['Sensor Array'] > 0, 'El Sensor Array está fuera de servicio.');
  const band = bandBetween(n, keeperShot ? contact.id : 'own', target === n ? 'own' : target.id);
  demand(band, 'Fuera de alcance de los sensores.');
  const dc = lockDC(target === n ? crewTier(ship) : contactTier(target));
  // Knowledge without personal modifiers; a strained Sensor Array (optional rule) still weighs on it.
  const sensors = keeperShot ? source.privateShip : ship, strain = systemPenalty(n, sensors, 'Sensor Array');
  const result = keeperShot ? rollVeilfarersCheck({
    actorName: contact.name, traitName: 'Knowledge', dc, traitMod: strain.mod, hasDisadvantage: strain.disadvantage,
    ...(validFaces(action.faces, 2, 12) ? { forcedHope: action.faces[0], forcedFear: action.faces[1] } : {})
  }) : check('knowledge', dc, strain.mod, false, false, strain.disadvantage);
  if (keeperShot) result.pathPayout = '';
  const success = result.isCritical || result.total >= dc;
  if (success) {
    if (target !== n) target.locked = !keeperShot;
    if (keeperShot) target.lockedBy = source.id;
    else delete target.lockedBy;
    // A lock reads the target's layout: data for the optional System Damage for the rest of the scene.
    recordScan(n, keeperShot ? source.id : 'own', target === n ? 'own' : target.id);
  }
  const name = target === n ? ship.name : target.name;
  return { result, message: name + (success ? ' · Sensor Lock' : ' · sin fijación') + penaltyNote(n, sensors, 'Sensor Array') };
}

function crewTurn(ctx) {
  const { contact, action } = ctx;
  if (action.station === 'engineer') return engineerTurn(ctx);
  if (action.station === 'pilot') return pilotTurn(ctx);
  demand(activeShip(contact), 'Elige una nave activa como objetivo.');
  if (action.station === 'sensors') return sensorLock(ctx);
  return fireTurn(ctx);
}
// Who may fire the ship's weapons: the Gunners; with no Gunner seated, any crew member doubles
// on the guns (user request: the basic attack must always be there, as with 2D tokens).
export const canFire = (n, station) => GUNNERS.includes(station) || (Object.hasOwn(ROLES, station) && !GUNNERS.some(g => n.crew[g]));
// The basic attack: pick a weapon, touch the enemy, roll Finesse or Knowledge against its Evasion; a hit
// rolls the damage and hands it to the Keeper's damage window.
function fireTurn(ctx) {
  const { n, ship, contact, action, check } = ctx;
  demand(activeShip(contact), 'Elige una nave activa como objetivo.');
  demand(canFire(n, action.station), 'Dispara el Artillero de la nave.');
  const weapon = shipWeapons(ship)[action.weapon];
  demand(weapon?.ready, 'Selecciona una montura de la ficha.');
  demand(ship.systems.Weapons > 0, 'El sistema de armas está fuera de servicio.');
  demand(canDamage(contact),'El exterior absorbe los impactos. Accede al núcleo.');
  const target = defenseOf(contact);
  const range = shotRange(n, 'own', contact.id, weapon, ship);
  demand(!range.why, range.why);
  // The shot hits the arc that faces the crew's ship; a Flank sends it to the declared arc with Advantage.
  const flank = n.pilotEffect.flankId === contact.id && has(ARCS, n.pilotEffect.flankArc);
  const thread = n.thread?.id === contact.id ? n.thread : null;
  const arc = thread?.to || (flank ? n.pilotEffect.flankArc : arcFacing(n, contact.id, 'own'));
  const pierceRegen = !!thread?.next;
  if (pierceRegen) delete thread.next;
  const edge = shotEdge(action.edge);
  const shot = gunneryCheck(ctx.actor, action, n, contact);
  const strain = systemPenalty(n, ship, 'Weapons');
  const result = check(shot.trait, target.evasion, (n.pilotEffect.attack || 0) + range.modifier + strain.mod,
    range.locked || n.pilotEffect.aim || flank || action.useReading === true || edge === 'advantage',
    true, range.disadvantage || edge === 'disadvantage' || strain.disadvantage, shot.exp);
  const hit = result.isCritical || result.total >= target.evasion;
  contact.locked = false; delete n.pilotEffect.aim;
  if (flank) { delete n.pilotEffect.flankArc; delete n.pilotEffect.flankId; }
  ship.firedThisRound = true;
  const repeat = n.repeatMount === weapon.index && !/\bHeavy\b/i.test(weapon.tags);
  if(repeat)delete n.repeatMount;
  const why = (range.disadvantage || edge === 'disadvantage') && disadvantageWhy(range, edge);
  const message = weapon.name + ' · ' + shot.label + (hit ? ' · impacto en ' + (isFauna(contact)?'':ARCS[arc]+' de ') + contact.name + ' · el Keeper resuelve el daño' : ' · fallo contra ' + contact.name) + (why ? ' · Desventaja: ' + why : '') + penaltyNote(n, ship, 'Weapons');
  // Every shot is seen on the table, hit or miss, drawn as its kind of weapon.
  n.impact = { revision: n.revision + 1, source: 'own', target: contact.id, arc, fx: weaponFx(weapon), ...(hit ? {} : { hit: false }) };
  if (hit) {
    const label = weapon.name + (result.isCritical ? ' · crítico' : '');
    return { result, message, repeat, hit: { weapon, rating: ship.mountRating, damageType: navalType(weapon.tags), label, pierceRegen, effects: weaponEffects(n, contact, ship.mountRating) },
      privateNote: contact.name + ' · ' + label + (isFauna(contact) ? '' : ' · ' + ARCS[arc]) + ' · pendiente del Keeper' };
  }
  return { result, message, repeat };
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
  if (entry.cls === 'Soldier' || entry.cls === 'Scholar')
    demand(contact?.kind === 'ship' && activeShip(contact), 'Elige una nave activa como objetivo.');
  if (['Soldier','Scholar','Vanguard','Diplomat'].includes(entry.cls)) {
    message += crewSupport(entry.cls, n, actor, action, contact, tokenPatch);
    return { message: actor.name + ' · ' + message, tokenPatch, steady: entry.cls === 'Diplomat' && action.power === 'steady' };
  }
  if (entry.cls === 'Mystic') {
    tokenPatch = spendHope(actor,tokenPatch);
    const mode=action.power ?? 'foresee';
    demand(['foresee','neural','restore'].includes(mode),'Poder inválido.');
    if(mode==='restore'){
      const id=action.system;
      demand(has(ship.systems,id) && ship.systems[id]<3,'Elige un sistema dañado.');
      ship.systems[id]++;
      return {message:message+' · '+id+' +1 Integrity',tokenPatch};
    }
    demand(contact?.kind==='ship' && activeShip(contact),'Elige una nave activa como objetivo.');
    if(mode==='neural'){
      const arc=arcFacing(n,contact.id,'own');
      const flat=actor.traits?.[actor.path==='Sleeping'?'knowledge':'instinct'] ?? 0;
      const weapon={name:entry.name,qty:2,sides:8,flat,tags:'Neural, Shield-Bypass'};
      n.impact={revision:n.revision+1,source:'own',target:contact.id,arc};
      return {message:message+' · Neural → '+contact.name,tokenPatch,
        hit:{weapon,rating:1,damageType:'neural',label:entry.name+' · Neural'}};
    }
    message+=' · '+contact.name+' · Previsión';
  }
  if (entry.cls === 'Explorer' && action.power==='cover') {
    demand(!n.cover,'Cobertura activa.');
    n.cover=true;
    message+=' · +2 Evasion';
  }
  if (entry.cls === 'Pilot') {
    demand(contact?.kind==='ship' && activeShip(contact),'Elige una nave activa como objetivo.');
    demand(!n.thread,'Maniobra activa.');
    if(action.greater)demand(has(ARCS,action.arc),'Elige una maniobra y su arco.');
    n.pilotEffect={};
    n.thread={id:contact.id,denied:arcFacing(n,contact.id,'own'),
      ...(action.greater===true?{to:action.arc,next:true}:{})};
    message+=' · '+contact.name+' · '+ARCS[n.thread.to||n.thread.denied];
  }
  if (entry.cls === 'Engineer') {
    demand(has(OVERCLOCK, action.system), 'Elige el sistema que sobrecargas.');
    demand(!n.overclock,'Sobrecarga activa.');
    if(action.system==='Weapons'){
      const rows=shipWeapons(ship);
      const eligible=w=>w?.ready && !/\bHeavy\b/i.test(w.tags);
      const mount=action.mount ?? rows.find(eligible)?.index;
      demand(Number.isInteger(mount) && eligible(rows[mount]) && ship.systems.Weapons>0,'Elige una montura sin Heavy.');
      n.repeatMount=mount;
      message+=' · '+rows[mount].name+' ×2';
    }
    heat(ship, 2);
    if (OVERCLOCK[action.system] && has(ship.systems, OVERCLOCK[action.system])) n.overclock = OVERCLOCK[action.system];
    message += ' · ' + action.system + ' · +2 Calor';
  }
  if (entry.cls === 'Pilot' && action.greater === true) {
    tokenPatch = spendHope(actor, tokenPatch);
    message += ' · versión mayor';
  }
  if (!['Mystic','Pilot'].includes(entry.cls) && contact?.kind === 'ship' && !contact.hidden) message += ' → ' + contact.name;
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
    contact.locked=false; delete contact.lockedBy;
    (n.reserve ||= []).push(contact);
    n.contacts=n.contacts.filter(c=>c!==contact);
    if(n.pilotEffect.flankId===contact.id){delete n.pilotEffect.flankId;delete n.pilotEffect.flankArc;}
    if(n.targetContactId===contact.id)delete n.targetContactId;
    if(n.impact?.target===contact.id||n.impact?.source===contact.id)delete n.impact;
    return {message:'Contacto retirado a la reserva',privateNote:contact.name+' · en reserva'};
  }
  // The scale of the scene (user request): how much table each band takes; the ships stay put and are measured again.
  if(action.order==='sceneScale'){
    demand(validSceneScale(action.scale),'Escala de escena inválida.');
    demand(action.scale!==sceneScale(n),'La escena ya tiene esa escala.');
    rescaleScene(n,action.scale);
    return {message:'Escala de la escena ×'+String(action.scale).replace('.',',')};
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
    const capacity=shipById(added.privateShip.catalogId)?.hardpoints;
    if (capacity!=null) demand(added.privateShip.weapons.reduce((sum,id)=>sum+weaponById(id).hardpoints,0)<=capacity,'Se superan los hardpoints disponibles.');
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
  if (action.order === 'sensorLock') {
    const turn = sensorLock({ n, ship, contact, action });
    contact.roundSpotlight = roundKeyOf(store.getActiveMap());
    delete contact.roundOut;
    return turn;
  }
  if (action.order === 'faunaPower') return faunaPower({store,n,ship,contact,action,randomDie});
  if (action.order === 'edit') return editShip({ n, ship, contact, action });
  if (action.order === 'applyDamage' || action.order === 'cancelDamage') return settleDamage({ n, ship, action, randomDie });
  // Optional rule «System Damage», per scene. Turning it on gives every ship its seven Systems.
  if (action.order === 'systemDamage') {
    demand(typeof action.on === 'boolean', 'Valor inválido.');
    demand(systemRule(n) !== action.on, action.on ? 'La regla ya está activa.' : 'La regla ya está desactivada.');
    if (action.on) {
      n.systemDamage = true;
      ensureSystems(ship);
      for (const c of [...n.contacts, ...(n.reserve || [])]) if (c.privateShip) ensureSystems(c.privateShip);
    } else delete n.systemDamage;
    return { message: 'Daño de sistemas (regla opcional) · ' + (action.on ? 'activado' : 'desactivado') };
  }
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
    demand(!systemRule(n) || !systemOffline(enemy, 'Primary Drive'), 'Primary Drive fuera de servicio: no hay maniobras.');
    const strain = systemPenalty(n, enemy, 'Primary Drive');
    const result = rollAdversaryCheck({ actorName: contact.name, traitName: MOVES[action.move].name, dc, modifier: 1 + strain.mod, hasDisadvantage: strain.disadvantage, ...keeperDice(action.faces) });
    const success = result.isCritical || result.total >= dc;
    const escape = success ? evadeLock(n, contact, action.move) : '';
    return { result, message: contact.name + ' · ' + MOVES[action.move].name + (success ? ' · éxito' : ' · fallo') + escape + penaltyNote(n, enemy, 'Primary Drive') };
  }
  const species=FAUNA[contact.kind];
  if(creature){
    demand(['tentacle','multi'].includes(action.weapon),'Ataque de criatura inválido.');
    contact.multiLeft=action.weapon==='multi'?(contact.multiLeft||3)-1:0;
    delete contact.phase;
    if(!contact.multiLeft)delete contact.ink;
  }else demand(action.order === 'enemyFire' && enemy.weapons.includes(action.weapon), 'Orden de nave desconocida.');
  const slot = creature ? null : action.mount ?? enemy.weapons.indexOf(action.weapon);
  if (!creature) demand(int(slot,11) && enemy.weapons[slot] === action.weapon, 'Montura inválida.');
  const weapon = creature ? {...species,name:'Tentacle'} : contactWeapon(enemy,slot), edge = shotEdge(action.edge);
  // Any ship fires at any other (v2.74): the crew's ship (by default) or another ship of the scene.
  const targetId = action.targetId === undefined ? 'own' : action.targetId;
  demand(typeof targetId === 'string' && targetId !== contact.id, 'Elige otra nave como objetivo.');
  const other = targetId === 'own' ? null : n.contacts.find(c => c.id === targetId);
  demand(targetId==='own' ? ship.hull>0 : activeShip(other), 'Elige una nave activa como objetivo.');
  demand(canDamage(other),'El exterior absorbe los impactos. Accede al núcleo.');
  const range = creature ? null : shotRange(n, contact.id, targetId, weapon, ship);
  if (creature) demand(tentacleRange(bandBetween(n, contact.id, targetId)), 'Montura fuera de alcance.');
  else demand(!range.why, range.why === 'Fuera de alcance' ? 'Montura fuera de alcance.' : range.why);
  const arc = arcFacing(n, targetId, contact.id);
  const defense = other ? defenseOf(other).evasion : crewEvasion(ship,n,store.state.tokens);
  if (!creature) demand(!systemRule(n) || !systemOffline(enemy, 'Weapons'), 'El sistema de armas está fuera de servicio.');
  const strain = creature ? { mod: 0, disadvantage: false } : systemPenalty(n, enemy, 'Weapons');
  const result = rollAdversaryCheck({ actorName: contact.name, traitName: weapon.name, dc: defense, modifier: (creature?species.attack:range.modifier)+(!other && ship.visible ? 2 : 0)+strain.mod,
    hasAdvantage: range?.locked || (!other && n.thread?.id !== contact.id && n.pilotEffect.exposed === arc) || edge === 'advantage',
    hasDisadvantage: range?.disadvantage || edge === 'disadvantage' || strain.disadvantage, ...keeperDice(action.faces) });
  if (range?.locked) delete (other || n).lockedBy;
  if(!creature)enemy.firedThisRound = true;
  const fx = creature ? (species.type==='void'?'plasma':'kinetic') : weaponFx(weaponById(action.weapon) || weapon);
  const why = ((range?.disadvantage || edge === 'disadvantage') ? ' · Desventaja: ' + disadvantageWhy(range, edge) : '') + (creature ? '' : penaltyNote(n, enemy, 'Weapons'));
  const against = other ? ' → ' + other.name : '';
  if (!result.isCritical && result.total < defense) {
    n.impact = { revision: n.revision + 1, source: contact.id, target: targetId, arc, fx, hit: false };
    return { result, message: contact.name + against + ' · disparo fallido' + why };
  }
  n.impact = { revision: n.revision + 1, source: contact.id, target: targetId, arc, fx };
  const label = contact.name + against + ' · ' + weapon.name + (result.isCritical ? ' · crítico' : '');
  const message = contact.name + ' · impacto en ' + (isFauna(other)?other.name:ARCS[arc] + (other ? ' de ' + other.name : '')) + ' · el Keeper resuelve el daño' + why;
  return { result, message, hit: { weapon, rating: creature ? 1 : enemy.mountRating, damageType: creature ? species.type : navalType(weapon.tags), label } };
}

// The Keeper's damage window: apply (with an adjusted amount or arc) or cancel a pending hit.
function settleDamage({ n, ship, action, randomDie = die }) {
  const entry = (n.pending || []).find(p => p.id === action.pendingId);
  demand(entry && !entry.dice, 'Ese daño ya se resolvió o faltan los dados.');
  n.pending = n.pending.filter(p => p !== entry);
  const own = entry.target === 'own', contact = !own && n.contacts.find(c => c.id === entry.target);
  const name = own ? ship.name : contact?.name || 'Nave';
  const sender = entry.source === 'own' ? ship.name : n.contacts.find(c => c.id === entry.source)?.name || 'Keeper';
  const decision = { sender, secret: !!entry.secret || !!contact?.hidden || undetected(contact) };
  if (action.order === 'cancelDamage') {
    return { ...decision, message: 'Daño cancelado · ' + name, details: `${entry.label} · ${entry.raw} descartados` };
  }
  const raw = action.raw === undefined ? entry.raw : action.raw;
  demand(int(raw, 999), 'Daño inválido.');
  const amount = raw === entry.raw ? `${raw} de daño bruto` : `Ajuste del Keeper ${entry.raw} → ${raw}`;
  decision.details = `${entry.label} · ${amount}`;
  if (livingFauna(contact)) return { ...decision, ...hurtFauna(n, contact, raw, entry.damageType) };
  const target = own ? ship : contact?.privateShip;
  demand(target, 'La nave ya no está en la escena.');
  const arc = has(ARCS, action.arc) ? action.arc : entry.arc;
  const before = target.hull;
  const hit = applyImpact(target, arc, raw, entry.damageType, entry.tags, own ? n : target, entry.pierceRegen, entry);
  if (hit.discipline) spendDiscipline(n, entry);
  if (entry.weaken) decision.details += ' · Fire Discipline −2 Slots';
  const bonusNote = hit.discipline ? ' · Fire Discipline +' + entry.fireBonus + ' ×' + entry.fireMR + ' = +' + hit.discipline : '';
  if (entry.breach) decision.details += ' · Breach and Board';
  // Optional System Damage: a single hit of 3+ Hull costs one System 1 Integrity. With data on the
  // target the attacker names it (the Keeper sends the choice); without, 1d8 (8: the attacker's choice).
  demand(action.system === undefined || SYSTEM_DIE.includes(action.system), 'Sistema inválido.');
  demand(action.informed === undefined || typeof action.informed === 'boolean', 'Valor inválido.');
  const heavy = systemRule(n) && target.hull > 0 && before - target.hull >= SYSTEM_DAMAGE_LOSS;
  const informed = heavy && (hasData(n, entry.source, entry.target) || action.informed === true);
  const struck = heavy ? damageSystem(target, { informed, choice: action.system, randomDie }) : null;
  const systemNote = struck ? ` · Sistema: ${struck.note}${struck.key === 'Cargo' ? ' · el Keeper decide qué carga corre peligro' : ''}` : '';
  const detail = `${ARCS[arc]} · ${hit.absorbed} absorbidos · −${before - target.hull} Casco · ${hit.toHull} vs ${hit.effectiveMajor}/${hit.effectiveSevere} · ${hit.severity}${hit.armor?' · Blindaje −1':''}${hit.line?' · Ship of the Line −1':''}${systemNote}`;
  if (own) return { ...decision, message: `Daño aplicado · ${name} · ${detail}` };
  const privateNote = `${name} · ${raw}${bonusNote} en ${detail} · Casco ${target.hull}/${target.maxHull}`;
  if (target.hull === 0) return { ...decision, message: wreck(n, contact), privateNote };
  if (hit.lost > 0) contact.visibleDamage = true;
  // The crew sees the System it aimed at with data; any other System stays with the Keeper.
  const aimed = struck && informed && entry.source === 'own' ? ' · ' + struck.key + ' dañado' : '';
  return { ...decision, message: name + ' · daño aplicado' + (hit.lost > 0 ? ' · daños visibles' : '') + aimed, privateNote };
}

// At 0 Hull an enemy explodes and leaves space debris where it was: a fixed marker that can't be
// targeted, moved or flown. Its hits still waiting in the Keeper's window are dropped.
export function wreck(n, contact) {
  const name = contact.name;
  if (contact.model === 'fighter' && contact.size === undefined) contact.size = 0.5;
  delete contact.lockedBy;
  Object.assign(contact, { kind: 'wreck', look: validLook('wreck',contact.model) ? contact.model : 'corvette', name: 'Chatarra de ' + name, locked: false, visibleDamage: false });
  for (const key of ['privateShip', 'model', 'pilotId', 'stealth', 'detected', 'side', 'scanned']) delete contact[key];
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
    if (p.mount !== undefined) {
      const { index, arc } = p.mount || {};
      demand(!own && int(index,11) && target.weapons?.[index] && MOUNT_ARCS.includes(arc), 'Montura inválida.');
      const weapon = WEAPONS[target.weapons[index]];
      demand(mountArc(weapon,index,arc) === arc, 'Esta montura solo dispara a proa.');
      target.mountArcs = target.weapons.map((id,i)=>i===index ? arc : contactWeapon(target,i).arc);
      changes.push('arco de disparo');
    }
    if (p.major !== undefined || p.severe !== undefined) {
      const major = p.major ?? target.major, severe = p.severe ?? target.severe;
      demand(int(major, 9999, 1) && int(severe, 10000, major + 1), 'Umbrales inválidos.');
      Object.assign(target, { major, severe });
      changes.push('umbrales');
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
  demand(current && map.id === action.mapId && (action.order === 'rollDamage' || current.revision === action.revision && current.round === action.round), 'La escena o la ronda ha cambiado. Revisa la orden.');
  demand(store.sessionRole !== 'player' && !store.state.roomPaused, 'La sala está en pausa.');
  const n = materializeScenery(structuredClone(current)), ship = structuredClone(store.state.starship);
  ship.systems ||= { 'Primary Drive': 3, 'Sensor Array': 3, Weapons: 3 };
  if (systemRule(n)) ensureSystems(ship);
  const contact = n.contacts.find(c => c.id === action.contactId);
  // Other ships can act while the physical dice settle. Only the matching outstanding
  // hit can finish, exactly once, even if the scene revision has advanced.
  if (action.order === 'rollDamage') {
    const entry = n.pending?.find(p => p.id === action.pendingId);
    demand(entry?.dice, 'Ese daño ya se resolvió.');
    if (action.type === 'NAVAL_KEEPER') demand(keeper(store), 'Solo el Keeper puede recuperar la tirada.');
    else {
      demand(entry.source === 'own' && entry.dice.actorId === action.actorId, 'Ese disparo pertenece a otro tripulante.');
      if (store.sessionRole === 'local' && !keeper(store)) demand(store.canEditToken(action.actorId), 'Elige tu personaje asignado.');
    }
    const navalDamage = finishHit(n, ship, entry, action.faces, randomDie);
    n.revision++;
    store._beforeTacticalMutation('Daño naval');
    store.update({ maps: store.state.maps.map(m => m.id === map.id ? { ...m, naval: n } : m) });
    logNavalDamage(store, navalDamage);
    return { navalDamage, navalOutcome: `Daño · ${navalDamage.target} · ${navalDamage.raw}` };
  }
  const secret = action.visibility === 'keeper' && keeper(store) ||
    action.type === 'NAVAL_KEEPER' && (contact?.hidden || undetected(contact)) && ['enemyFire','faunaFire','sensorLock'].includes(action.order);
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
      beginStation(n, actor.id);
      // A Command Die (d6) from the Captain's pool joins the station's next roll.
      let commandDie = 0;
      if (action.command === true) { demand(n.commandDice > 0, 'No quedan dados de mando.'); n.commandDice--; commandDie = randomDie(6); }
      let rolled = false;
      const scanning = action.order === 'sensorLock' || (action.order === 'act' && action.station === 'sensors');
      const check = (traitId, dc, customMod = 0, advantage = false, concealDC = false, disadvantage = false, experience = null) => {
        rolled = true;
        const faces = action.faces;
        const valid = Array.isArray(faces) && (faces.length === 2 || faces.length === 3) &&
          faces.every((v,i) => Number.isInteger(v) && v >= 1 && v <= (i < 2 ? 12 : 6));
        return resolveCheck({ type: 'CHECK', actorId: actor.id, ...(secret ? { visibility: 'keeper' } : {}), options: { traitId, dc, experienceMod: experience?.bonus || 0, customMod: customMod + commandDie, hasAdvantage: !!advantage,
          hasDisadvantage: ship.hull <= 2 || disadvantage || (scanning && n.contacts.some(c=>c.escape!=null)), criticalChoice: 'resolve',
          ...(valid ? { forcedHope: faces[0], forcedFear: faces[1], forcedAdv: faces[2] } : {}) } }, store, { naval: true, concealDC, unmodified: scanning, experienceLabel: experience?.name.slice(0,100) });
      };
      const ctx = { n, ship, contact, action, check, randomDie, actor };
      if (action.order === 'class') turn = classTurn(ctx);
      else if (action.order === 'command') { demand(action.station === 'captain', 'Solo el Capitán reparte dados de mando.'); turn = captainTurn(ctx); }
      else if (action.order === 'fire') turn = fireTurn(ctx);
      else if (action.order === 'sensorLock') turn = sensorLock(ctx);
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
  for (const target of [n, ...n.contacts]) {
    if (!target.lockedBy) continue;
    const source = n.contacts.find(c => c.id === target.lockedBy);
    if (!source?.privateShip?.systems['Sensor Array'] || target.hidden || undetected(target) || (target !== n && target.kind !== 'ship')) delete target.lockedBy;
  }
  const roll = turn.result;
  const damage = turn.hit ? queueHit(n, ship, action, turn, secret, randomDie) : null;
  // An attack keeps the enemy's Evasion hidden.
  const attack = ['fire','enemyFire','faunaFire'].includes(action.order) || (action.order === 'act' && GUNNERS.includes(action.station));
  const comparison = roll && !attack ? ' / DC ' + roll.dc : '';
  const privateRoll = !!(secret || turn.secret);
  const rollNote = roll ? (attack ? ' · Ataque ' : ' · ') + roll.total + comparison : '';
  n.note = privateRoll ? 'Acción del Keeper' : (turn.message + rollNote).slice(0,500);
  n.revision++;
  store._beforeTacticalMutation('Combate espacial');
  store.update({ maps: store.state.maps.map(m => m.id === map.id ? { ...m, naval: n } : m), starship: ship });
  if (turn.tokenPatch) store.updateToken(action.actorId, turn.tokenPatch);
  if (turn.steady) {
    const crew = new Set(Object.values(n.crew));
    for (const pc of store.state.tokens) {
      if (pc.id !== action.actorId && crew.has(pc.id) && pc.isPlayer !== false && pc.stress?.current > 0)
        store.updateToken(pc.id, { stress: { ...pc.stress, current: pc.stress.current - 1 } });
    }
  }
  const keeperCheck = roll && action.type === 'NAVAL_KEEPER';
  const shooter = keeperCheck ? contact?.name || ship.name : ship.name;
  store.addLog({ sender: turn.sender || shooter, type: turn.sender ? 'DAMAGE' : 'NAVAL',
    ...(privateRoll ? { visibility: 'keeper' } : {}), title: turn.message,
    details: turn.details || (keeperCheck ? roll.traitName + ' · ' + roll.total : ''),
    ...(keeperCheck ? { calc: rollCalc({ ...roll, concealDC: attack }) } : {}) });
  if (turn.privateNote) store.addLog({ sender: 'Keeper', type: 'NAVAL', visibility: 'keeper', title: turn.privateNote, details: '' });
  if (damage?.navalDamage) logNavalDamage(store, damage.navalDamage);
  const result = { ...turn.result, ...damage, navalOutcome: turn.message, ...(privateRoll ? { visibility: 'keeper' } : {}) };
  if (turn.contactId) result.contactId = turn.contactId;
  if (turn.repeat) result.repeatMount = action.weapon;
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
  n.round++; n.revision++; n.spent = {}; n.commandDice = 0; delete n.overclock; delete n.thread; delete n.cover; delete n.repeatMount;
  const faunaNote=faunaRound(store,n,ship);
  // Optional System Damage: Life Support offline costs each crew member without a sealed suit 1 Stress
  // per round (the Keeper marks it: only the table knows who is suited).
  const air = systemRule(n) && systemOffline(ship, 'Life Support') ? ' · Life Support fuera de servicio: cada tripulante sin traje sellado marca 1 Stress' : '';
  n.note = 'Ronda ' + n.round + ' · escudos +2 por arco' + (driveHeat ? ' · Motor ' + n.drive + ' +' + driveHeat + ' Calor' : '')+(faunaNote?' · '+faunaNote:'')+air;
  n.note=n.note.slice(0,500);
  store.update({ maps: store.state.maps.map(m => m.id === map.id ? { ...m, naval: n } : m), starship: ship });
  return true;
}
onRoundChange(store => { closeNavalRound(store); });
