import { resolveHullHit } from './hull.js';
import { contactScale, contactTier, mountArc } from './mountRules.js';
import { MOUNT_ARCS, validThresholds } from './shipCatalog.js';
import { FAUNA, publicFauna, validFauna, isFauna } from './fauna.js';
import { publicFlight, validFlight, validSceneScale } from './pose.js';
import { physicalDamageDice } from './damage.js';
import { fighterProfile } from './fighterProfile.js';
import { SHIP_WEAPONS, weaponById, weaponByName, validModel, shipById, sizeForTier, mountRatingFor, MODEL_TYPES, defaultSheetFor, validMountRating } from './shipCatalog.js';

export const BANDS = ['Adjacent', 'Engagement', 'Standard', 'Long', 'Extreme'];
// Nominal distances are labels for the miniature. Only the band resolves a rule.
export const BAND_KM = [0.05, 3, 12, 80, 800];
// Stations of the Starship Sheet, in the order the Corebook runs them each round.
export const ROLES = { captain: 'Capitán', pilot: 'Piloto', gunner: 'Artillero', gunner2: 'Artillero 2', engineer: 'Ingeniero', sensors: 'Sensores' };
export const GUNNERS = ['gunner', 'gunner2'];
export const ARCS = { fore: 'Proa', starboard: 'Estribor', aft: 'Popa', port: 'Babor' };
export const DRIVES = { Cruise: { bonus: 0, heat: 0 }, Combat: { bonus: 1, heat: 1 }, Overdrive: { bonus: 2, heat: 3 } };
export const MOVES = {
  aggressive: { name: 'Aproximación agresiva', step: -1, dc: 10, hit: 'Cierra una banda. Artillería +1 y Evasión −1.' },
  close: { name: 'Cerrar distancia', step: -1, dc: 10, hit: 'Cierra una banda.' },
  open: { name: 'Abrir distancia', step: 1, dc: 10, hit: 'Abre una banda.' },
  evade: { name: 'Patrón evasivo', step: 0, dc: 10, hit: 'Conserva la banda y gana +2 Evasión.' },
  flank: { name: 'Flanqueo', step: 0, dc: 15, hit: 'Ventaja al próximo disparo dirigido al arco declarado.' },
  broadside: { name: 'Andanada', step: 0, dc: 10, hit: 'Presenta Babor o Estribor. Ese arco queda expuesto.' },
  disengage: { name: 'Desenganche', step: 1, dc: 10, hit: 'Abre una banda y rompe el contacto.' },
};
// Movement is free: the pilot drags the ship. The roll decides whether the maneuver comes off,
// against the DC the Keeper asks for (or the book's default for the maneuver).
export const maneuverDC = (n, move, underFire = false) =>
  Number.isInteger(n.maneuverDC) ? n.maneuverDC : move === 'evade' && underFire ? 15 : MOVES[move]?.dc ?? 10;
// Ship weapons for enemy mounts: every weapon of the books with dice damage (Corebook ch. 17,
// Rust & Steel ch. 13), keyed by catalog id. The first four ids are those the encounter used before.
const dice = text => { const m = /^\s*(\d{1,2})\s*d\s*(\d{1,2})\s*(?:\+\s*(\d{1,3}))?\s*$/i.exec(String(text || '')); return m && { qty: +m[1], sides: +m[2], flat: +(m[3] || 0) }; };
// Corebook 17 and Rust & Steel 13. Printed spans include both ends. Adjacent
// is a real band (index zero), but ordinary guns start at Engagement.
function weaponLimits(range, min, tags) {
  const printed = BANDS.indexOf(range);
  let minBand = printed === 0 ? 0 : BANDS.indexOf(min || 'Engagement');
  let maxBand = printed;
  const longRange = /\bLong-Range\b/i.test(tags);
  const guided = /\bGuided\b/i.test(tags);
  if (longRange) {
    minBand = Math.min(minBand, BANDS.indexOf('Long'));
    maxBand = BANDS.indexOf('Extreme');
  }
  if (/\bEngagement-Only\b/i.test(tags)) maxBand = Math.min(maxBand, BANDS.indexOf('Engagement'));
  return { minBand, maxBand, longRange, guided };
}

export const WEAPONS = Object.fromEntries(SHIP_WEAPONS.filter(w => dice(w.damage)).map(w =>
  [w.id, { name: w.name, ...dice(w.damage), ...weaponLimits(w.range, w.min, w.tags), family: w.family, tags: w.tags }]));
export const FRIENDLY_WEAPONS = ['plasma', 'slug'];
const lower = value => String(value || '').trim().toLowerCase();
// How a shot looks on the 3D table (user request): a laser is a steady beam that lingers and
// fades; missiles leave in a cluster, curl back and dive at the target; plasma is a short bright
// bolt that crosses the distance. Guns that fire slugs (railguns, autocannons) are fast tracers.
export const WEAPON_FX = ['laser', 'missile', 'plasma', 'kinetic'];
export function weaponFx(weapon) {
  const text = lower(`${weapon?.name || ''} ${weapon?.tags || ''}`);
  if (/missile|torpedo|guided|bombard/.test(text)) return 'missile';
  if (/plasma/.test(text)) return 'plasma';
  if (/laser|beam|lance|particle|pulse|ion|disruptor|projector|disintegration|graviton|singularity|nova|energy|emp/.test(text)) return 'laser';
  return 'kinetic';
}
export function parseDamage(text) {
  const m = /^\s*(\d{1,2})\s*d\s*(\d{1,2})\s*(?:\+\s*(\d{1,3}))?\s*$/i.exec(String(text || ''));
  return m && +m[1] > 0 && +m[2] > 1 ? { qty: +m[1], sides: +m[2], flat: +(m[3] || 0) } : null;
}
// The gunners' weapons are the rows of the Starship Sheet. A row without readable damage or
// range takes the book's values for a weapon of that name; one with neither cannot fire.
export function shipWeapons(ship) {
  const rows = Array.isArray(ship?.weapons) ? ship.weapons : FRIENDLY_WEAPONS.map(id => ({ name: WEAPONS[id].name }));
  return rows.slice(0, 12).map((row, index) => {
    // A row picked from the book carries its id; an older row is matched by name.
    const book = (row.id && weaponById(row.id)) || weaponByName(row.name);
    const dice = parseDamage(row.damage) || parseDamage(book?.damage);
    const band = BANDS.find(b => lower(b) === lower(row.range)) || book?.range;
    const name = String(row.name || '').trim() || 'Arma ' + (index + 1);
    return { index, name, family: book?.family, arc: mountArc(book || row, index, row.arc), tags: row.tags || book?.tags || '', damage: dice ? `${dice.qty}d${dice.sides}${dice.flat ? '+' + dice.flat : ''}` : '', range: band || '',
      ...(dice && band ? { ...dice, ...weaponLimits(band, book?.min, [book?.tags, row.tags].join(' ')) } : {}), ready: !!(dice && band) };
  });
}
export const NAVAL_SKY = '/assets/space/veil-orbit.webp';
export const sensorDC = band => 5 * (BANDS.indexOf(band) + 1);
export const moveBand = (band, step) => BANDS[BANDS.indexOf(band) + step] ?? null;
export function contactWeapon(ship, index) {
  const weapon = WEAPONS[ship?.weapons?.[index]];
  return weapon && { ...weapon, arc: mountArc(weapon, index, ship.mountArcs?.[index]) };
}

// User decision (13 dic. 2026): closer than the weapon's minimum band it still fires, with
// Disadvantage (see `tooClose`); beyond its maximum band it cannot fire.
export function rangeIssue(weapon, band, locked = false) {
  const index = BANDS.indexOf(band);
  if (index < 0 || index > weapon.maxBand) return 'Fuera de alcance';
  if (band !== 'Extreme') return '';
  if (!weapon.guided) return 'Extreme requiere un arma guiada';
  return locked ? '' : 'Falta Sensor Lock';
}
export const inRange = (weapon, band, locked) => !rangeIssue(weapon, band, locked);
export const tooClose = (weapon, band) => { const index = BANDS.indexOf(band); return index >= 0 && index < (weapon.minBand ?? 1); };
export function rangeLabel(weapon) {
  const min = BANDS[weapon.minBand], max = BANDS[weapon.maxBand];
  return min === max ? max : `${min}–${max}`;
}
export const bandLabel = band => `${BAND_KM[BANDS.indexOf(band)]?.toLocaleString('es-ES')} km · ${band}`;
// A cloaked ship (stealth) that nobody has detected yet: the Keeper sees it with its cloak, the
// players do not see it at all. Once detected (a sensor sweep beats its concealment, a Lux power
// reveals what is hidden) it keeps the cloak but the players see it (v2.73).
export const undetected = c => c?.kind === 'ship' && c.stealth === true && c.detected !== true;
export const crewEligible = (actor, mapId) => actor?.isPlayer === true && actor.mapId === mapId && !actor.hidden && !actor.inReserve && actor.actorType !== 'drone';
// A player may own several tokens at the table and still occupies one naval station.
export function crewMember(actor) {
  return actor && ([actor.ownerId, ...(actor.controllerIds || [])].find(id => id && id !== 'keeper') || actor.id);
}
export function evasionSources(ship, naval, tokens) {
  const pilot = tokens.find(t => t.id === naval.crew.pilot);
  const base = Number.isInteger(ship.evasionBase) ? ship.evasionBase : ship.tier === 1 ? 16 : ship.tier >= 4 ? 8 : 12;
  return { base, instinct: pilot?.traits?.instinct || 0, drive: DRIVES[naval.drive]?.bonus || 0, maneuver: (naval.pilotEffect.evasion || 0) + (naval.cover ? 2 : 0) };
}
export function crewEvasion(ship, naval, tokens) {
  return Object.values(evasionSources(ship,naval,tokens)).reduce((total, value) => total + value, 0);
}
export function applyImpact(ship, arc, raw, damageType, tags, combat = null, pierceRegen = false, effects = {}) {
  const hit = resolveHullHit(ship, arc, raw, damageType, tags, combat, pierceRegen, effects);
  if (!pierceRegen && ship.regenerated) ship.regenerated[arc]=Math.max(0,(ship.regenerated[arc]||0)-hit.spent);
  if (hit.line) combat.lineHits = (combat.lineHits ?? 0) + 1;
  ship.shieldArcs[arc] -= hit.spent;
  ship.hull -= hit.lost;
  if ((hit.spent || hit.lost) && /\bPlasma\b/i.test(tags)) {
    ship.plasmaArcs = { ...ship.plasmaArcs, [arc]: true };
  }
  return hit;
}

export function createFighterContact(contacts) {
  let number = 1;
  while (contacts.some(c => c.id === 'fighter-' + number)) number++;
  const { model, armorSlots, evasionBase, ...stats } = fighterProfile();
  // Spread successive miniatures around the crew without changing existing bearings.
  const bearing = 1.18 - (number-1) * Math.PI * (3-Math.sqrt(5))/2;
  return {
    id: 'fighter-' + number, name: 'Caza ' + number, kind: 'ship', model, bearing,
    band: 'Standard', locked: false, visibleDamage: false,
    privateShip: { ...stats, evasion: evasionBase, shieldArcs: armorSlots,
      systems: { 'Primary Drive': 3, 'Sensor Array': 3, Weapons: 3 },
      weapons: [...FRIENDLY_WEAPONS], acted: {}, firedThisRound: false },
  };
}
export function createEncounter(tokens, mapId, selectedId) {
  const actors = tokens.filter(t => crewEligible(t, mapId));
  const pilot = actors.find(t => t.id === selectedId) || actors[0];
  const seated = new Set([crewMember(pilot)]);
  const rest = actors.filter(actor => {
    const member = crewMember(actor);
    if (seated.has(member)) return false;
    seated.add(member);
    return true;
  });
  const crew = { captain: rest[3]?.id || '', pilot: pilot?.id || '', gunner: rest[0]?.id || '', gunner2: rest[4]?.id || '', engineer: rest[1]?.id || '', sensors: rest[2]?.id || '' };
  return {
    version: 1, revision: 0, round: 1, drive: null, heading: 'fore', crew, spent: {}, pilotEffect: {}, note: '', maneuverDC: null, commandDice: 0,
    contacts: [
      { id: 'skarrh', name: 'Crimson Skarrh', kind: 'ship', band: 'Standard', locked: false, visibleDamage: false, bearing: 0.24,
        privateShip: { hull: 20, maxHull: 20, hullRevision: 2, major: 6, severe: 12, evasion: 12, heat: 1, heatCap: 12, mountRating: 2,
          shieldArcs: { fore: 6, aft: 6, port: 6, starboard: 6, maxPerArc: 6 },
          systems: { 'Primary Drive': 3, 'Sensor Array': 3, Weapons: 3 }, weapons: ['pulse', 'missile'], acted: {}, firedThisRound: false } },
      { id: 'beacon', name: 'Baliza', kind: 'beacon', band: 'Long', bearing: 2.36, locked: false, visibleDamage: false },
      beltContact([]),
    ],
    scenery: 1,
  };
}
// Whitelist both levels so a future Keeper-only field cannot enter a room snapshot.
export function publicEncounter(scene) {
  const n = withScenery(scene);
  const { version, revision, round, drive, heading, crew, spent, note } = n;
  const extra = { maneuverDC: Number.isInteger(n.maneuverDC) ? n.maneuverDC : null, commandDice: n.commandDice || 0, ...(n.overclock ? { overclock: n.overclock } : {}) };
  if (n.cover) extra.cover=true;
  if (n.breach) extra.breach=true;
  if (n.systemDamage === true) extra.systemDamage = true;
  for (const key of ['reading','discipline']) {
    const effect = n[key];
    if (effect && n.contacts.some(c=>c.id===effect.id && !c.hidden && !undetected(c)))
      extra[key] = {id:effect.id, actorId:effect.actorId, ...(key==='discipline'?{bonus:effect.bonus}:{})};
  }
  if (n.repeatMount!=null)extra.repeatMount=n.repeatMount;
  if (n.thread && n.contacts.some(c=>c.id===n.thread.id && !c.hidden && !undetected(c))) {
    const {id,denied,to,next}=n.thread;
    extra.thread={id,denied,...(to?{to}:{}),...(next?{next:true}:{})};
  }
  const pilotEffect = Object.fromEntries(['evasion', 'attack', 'exposed', 'flankId', 'flankArc', 'aim']
    .filter(key => n.pilotEffect[key] !== undefined).map(key => [key, n.pilotEffect[key]]));
  const impact = n.impact && { revision: n.impact.revision, target: n.impact.target, source: n.impact.source, arc: n.impact.arc,
    ...(WEAPON_FX.includes(n.impact.fx) ? { fx: n.impact.fx } : {}), ...(n.impact.hit === false ? { hit: false } : {}) };
  if (n.explosion) extra.explosion = { revision: n.explosion.revision, id: n.explosion.id };
  const stations = Object.keys(ROLES);
  return { ...publicFlight(n), version, revision, round, drive, heading, ...(impact ? { impact } : {}),
    crew: Object.fromEntries(stations.map(id => [id,crew[id] || ''])),
    spent: Object.fromEntries(stations.filter(id => spent[id]).map(id => [id,spent[id]])), pilotEffect, note, ...extra, scenery: 1, ...(validSceneScale(n.scale) && n.scale !== 1 ? { scale: n.scale } : {}), ...(n.stealth === true ? { stealth: true } : {}),
    contacts: n.contacts.filter(c => !c.hidden && !undetected(c)).map(({ id, name, kind, model, band, locked, visibleDamage, bearing, size, look, stealth, detected, pinned, side, roundSpotlight, roundOut, scanned, ...rest }) =>
      ({ ...publicFlight(rest), ...(kind === 'ship' ? { tier: contactTier({id,kind,...rest}), mr: contactScale({id,kind,...rest}) } : {}), ...(isFauna({kind}) ? publicFauna(rest) : {}),
        ...(isWreck(kind) && rest.residualEnergy===false ? {residualEnergy:false}:{}), id, name, kind, ...(validModel(model) ? { model } : {}), ...(validSize(kind, size) ? { size } : {}),
        ...(validLook(kind, look) ? { look } : {}), ...(stealth === true ? { stealth, detected: true } : {}), ...(pinned === true ? { pinned } : {}),
        ...(kind === 'ship' && typeof side === 'string' && Object.hasOwn(SHIP_SIDES, side) ? { side } : {}), band, locked, visibleDamage, bearing,
        ...(typeof roundSpotlight === 'string' ? { roundSpotlight } : {}), ...(roundOut === true ? { roundOut } : {}), ...(kind === 'ship' && scanned === true ? { scanned } : {}) })) };
}
const int = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
// Token sizes of the miniatures (fighter ×0.5 … space giant ×2.5), as in the ship sheet.
export const SIZES = [0.5, 1, 1.5, 2, 2.5];
// A wreck is the debris an enemy leaves at 0 Hull: fixed like a beacon, never a target.
// Scene elements the Keeper places to build the scene (v2.72): space debris, a destroyed ship,
// one asteroid and an asteroid field. Only the Keeper moves them; they are never targets.
// v2.73: the asteroid belt (once a fixed backdrop) is one of them, plus nebulae, stars, planets and moons.
// Old scenes and newly destroyed ships start with residual energy.
export const isWreck = kind => ['wreck','hulk','derelict'].includes(kind);
export const PROPS = { wreck: 'Chatarra espacial', scrap: 'Campo de chatarra',
  ...Object.fromEntries(Object.entries(FAUNA).map(([id,f])=>[id,f.name])), hulk: 'Nave destruida', derelict: 'Pecio precursor', asteroid: 'Asteroide', field: 'Campo de asteroides',
  belt: 'Cinturón de asteroides', nebula: 'Nebulosa', star: 'Estrella', planet: 'Planeta', moon: 'Luna', beacon: 'Baliza' };
export const KINDS = ['ship', ...Object.keys(PROPS)];
// The side of a ship in the scene (v2.74): any ship fires at any other, so the Keeper says whose side
// each NPC ship is on. Unmarked, a ship a player flies is an ally and any other is hostile.
export const SHIP_SIDES = { hostile: 'Hostil', ally: 'Aliada', neutral: 'Neutral' };
export const sideOf = contact => Object.hasOwn(SHIP_SIDES, contact?.side ?? '') ? contact.side : contact?.pilotId ? 'ally' : 'hostile';
export const isProp = contact => !!contact && Object.hasOwn(PROPS, contact.kind);
// A pinned scene element (v2.73, «bloquear elementos para evitar moverlos sin querer»): it can't be
// dragged and the map ignores clicks on it (a ship behind it takes them). The list still opens it.
export const isPinned = contact => isProp(contact) && contact.pinned === true;
// The look of a star, a planet or a nebula (its colours and surface), chosen by the Keeper.
export const PROP_LOOKS = {
  wreck: Object.fromEntries(['corvette',...Object.keys(MODEL_TYPES).filter(id=>id!=='corvette')].map(id=>[id,MODEL_TYPES[id].label])),
  scrap:{debris:'Restos de casco',cargo:'Carga a la deriva',solar:'Satélite roto'},
  star: { yellow: 'Amarilla', red: 'Enana roja', blue: 'Gigante azul', white: 'Enana blanca' },
  planet: { rocky: 'Rocoso', gas: 'Gigante gaseoso', cyber: 'Cibernético', ice: 'Helado', ocean: 'Oceánico', lava: 'Volcánico', desert: 'Desértico' },
  nebula: { violet: 'Violeta', blue: 'Azul', crimson: 'Carmesí', green: 'Esmeralda' },
};
export const validLook = (kind, look) => typeof look === 'string' && !!PROP_LOOKS[kind] && Object.hasOwn(PROP_LOOKS[kind], look);
// Ships keep the token sizes of the sheet; a scene element scales freely (v2.73, «control de escala»).
export const PROP_SCALE = { min: 0.2, max: 12, step: 0.1 };
export const validSize = (kind, size) => Object.hasOwn(PROPS, kind)
  ? Number.isFinite(size) && size >= PROP_SCALE.min && size <= PROP_SCALE.max : SIZES.includes(size);
// The belt that surrounds every encounter. Scenes from before v2.73 drew it as a fixed backdrop: they
// show it as a contact (withScenery) and store it on their first change (materializeScenery).
function beltContact(contacts) {
  return { id: contacts.some(c => c.id === 'belt') ? freeId(contacts, 'belt') : 'belt', name: PROPS.belt, kind: 'belt',
    band: 'Standard', bearing: 0, locked: false, visibleDamage: false, pose: { x: 0, y: 0, z: 0, yaw: 0 } };
}
export function withScenery(n) {
  if (!n || n.scenery || !Array.isArray(n.contacts) || n.contacts.length >= 64) return n;
  return { ...n, contacts: [...n.contacts, beltContact(n.contacts)] };
}
export function materializeScenery(n) {
  if (!n || n.scenery) return n;
  if (n.contacts.length < 64) n.contacts.push(beltContact(n.contacts));
  n.scenery = 1;
  return n;
}
const short = x => typeof x === 'string' && x.length <= 200;
const obj = x => x && typeof x === 'object' && !Array.isArray(x);
const record = (x, accept) => obj(x) && Object.entries(x).every(([key, value]) => accept(key, value));
// Old saves already have a raw total. A new hit can also be waiting for its physical dice.
function validPendingDamage(p) {
  if (p.weaken !== undefined && typeof p.weaken !== 'boolean') return false;
  if (p.breach !== undefined && typeof p.breach !== 'boolean') return false;
  if (p.fireBonus !== undefined && (!p.weaken || !int(p.fireBonus,6) || !int(p.fireMR,3) || !int(p.fireRound,999999))) return false;
  if (p.tags !== undefined && !short(p.tags)) return false;
  if (p.secret !== undefined && typeof p.secret !== 'boolean') return false;
  if (p.pierceRegen !== undefined && typeof p.pierceRegen !== 'boolean') return false;
  const d = p.dice;
  if (d === undefined) return int(p.raw, 999) && (p.breakdown === undefined || short(p.breakdown));
  return p.raw === undefined && obj(d) && short(d.weapon) && physicalDamageDice(d) &&
    (int(d.flat, 999) || (p.damageType==='neural' && int(-d.flat,100))) && int(d.rating, 3) && d.rating > 0 &&
    typeof d.critical === 'boolean' && (p.source !== 'own' || short(d.actorId));
}
export function validEncounter(n) {
  if (!obj(n) || !validFlight(n) || n.version !== 1 || !int(n.revision, Number.MAX_SAFE_INTEGER) || !int(n.round, Number.MAX_SAFE_INTEGER) || n.round < 1 ||
      (n.heading != null && !Object.hasOwn(ARCS,n.heading)) || !(n.drive === null || Object.hasOwn(DRIVES, n.drive)) || !obj(n.crew) || !Object.keys(ROLES).every(k => n.crew[k] === undefined || short(n.crew[k])) ||
      !(n.maneuverDC == null || int(n.maneuverDC, 40) && n.maneuverDC > 0) || !(n.commandDice === undefined || int(n.commandDice, 20)) ||
      (n.lineHits !== undefined && !int(n.lineHits,2)) ||
      !(n.overclock === undefined || short(n.overclock)) || !(n.scenery === undefined || n.scenery === 1) || !(n.scale === undefined || validSceneScale(n.scale)) || !(n.stealth === undefined || typeof n.stealth === 'boolean') ||
      !(n.pending === undefined || Array.isArray(n.pending) && n.pending.length <= 12 && n.pending.every(p => obj(p) && short(p.id) && short(p.source) && short(p.target) &&
        Object.hasOwn(ARCS, p.arc) && validPendingDamage(p) && short(p.label) && (p.damageType===undefined || ['physical','void','energy','neural'].includes(p.damageType)))) ||
      !record(n.spent, (key, val) => Object.hasOwn(ROLES, key) && short(val)) || !obj(n.pilotEffect) ||
      typeof n.note !== 'string' || n.note.length > 500 || !Array.isArray(n.contacts) || n.contacts.length > 64 ||
      new Set(n.contacts.map(c => c?.id)).size !== n.contacts.length) return false;
  if (n.lockedBy !== undefined && !short(n.lockedBy)) return false;
  if (n.breach !== undefined && typeof n.breach !== 'boolean') return false;
  if (n.systemDamage !== undefined && n.systemDamage !== true) return false;
  for (const effect of [n.discipline, n.reading]) {
    if (effect !== undefined && (!obj(effect) || !short(effect.actorId) || !short(effect.id))) return false;
  }
  if (n.discipline && !int(n.discipline.bonus,6)) return false;
  if (n.disciplineRound !== undefined && !int(n.disciplineRound,n.round)) return false;
  if(n.repeatMount!==undefined && (!int(n.repeatMount,11)||n.overclock!=='Weapons'))return false;
  if(n.cover!==undefined && typeof n.cover!=='boolean')return false;
  if(n.thread!==undefined && (!obj(n.thread) || !short(n.thread.id) || !Object.hasOwn(ARCS,n.thread.denied) ||
    (n.thread.to!==undefined && !Object.hasOwn(ARCS,n.thread.to)) || (n.thread.next!==undefined && typeof n.thread.next!=='boolean')))return false;
  if(n.reserve!==undefined && (!Array.isArray(n.reserve)||n.reserve.length>64))return false;
  const all=[...n.contacts,...(n.reserve||[])];
  if(new Set(all.map(c=>c?.id)).size!==all.length)return false;
  const impact = n.impact;
  if (impact && (!int(impact.revision,n.revision) || !short(impact.target) || !short(impact.source) || !Object.hasOwn(ARCS,impact.arc) ||
      (impact.fx !== undefined && !WEAPON_FX.includes(impact.fx)) || (impact.hit !== undefined && typeof impact.hit !== 'boolean'))) return false;
  if (n.explosion !== undefined && !(obj(n.explosion) && int(n.explosion.revision,n.revision) && short(n.explosion.id))) return false;
  return all.every(c => {
    if (!obj(c) || !validFlight(c) || c.id === 'own' || !short(c.id) || !c.id || !short(c.name) || !KINDS.includes(c.kind) ||
        (c.tier !== undefined && (!int(c.tier,5) || c.tier<1)) || (c.mr !== undefined && (!int(c.mr,3) || c.mr<1)) ||
        (c.lockedBy !== undefined && (c.kind !== 'ship' || !short(c.lockedBy))) ||
        (c.model !== undefined && (c.kind !== 'ship' || !validModel(c.model))) ||
        (c.roundSpotlight !== undefined && !short(c.roundSpotlight)) || (c.roundOut !== undefined && typeof c.roundOut !== 'boolean') ||
        (c.scanned !== undefined && (c.kind !== 'ship' || c.scanned !== true)) ||
        !BANDS.includes(c.band) || (c.size !== undefined && !validSize(c.kind, c.size)) || (c.look !== undefined && !validLook(c.kind, c.look)) || (c.stealth !== undefined && (c.kind !== 'ship' || typeof c.stealth !== 'boolean')) || (c.detected !== undefined && (c.kind !== 'ship' || typeof c.detected !== 'boolean')) ||
        (c.residualEnergy !== undefined && (!isWreck(c.kind) || typeof c.residualEnergy !== 'boolean')) ||
        (c.pinned !== undefined && (!Object.hasOwn(PROPS, c.kind) || typeof c.pinned !== 'boolean')) || (c.side !== undefined && (c.kind !== 'ship' || typeof c.side !== 'string' || !Object.hasOwn(SHIP_SIDES, c.side))) || !Number.isFinite(c.bearing) || typeof c.locked !== 'boolean' || typeof c.visibleDamage !== 'boolean') return false;
    if(!validFauna(c))return false;
    for(const key of ['hp','stress']){
      if(c[key]!==undefined && !int(c[key],FAUNA[c.kind]?.[key]))return false;
    }
    const s = c.privateShip;
    if (s === undefined) return true; // players receive only the contact
    return obj(s) && (s.lineHits === undefined || int(s.lineHits,2)) && validThresholds(s) && int(s.maxHull,10000) && int(s.hull,s.maxHull) && int(s.evasion,100) && int(s.heat,10000) && int(s.heatCap,10000) &&
      int(s.mountRating,3) && s.mountRating > 0 && obj(s.shieldArcs) && int(s.shieldArcs.maxPerArc,100) &&
      Object.keys(ARCS).every(a => int(s.shieldArcs[a],100)) && record(s.systems, (key,val) => short(key) && int(val,3)) &&
      Array.isArray(s.weapons) && s.weapons.length <= 12 && s.weapons.every(w => Object.hasOwn(WEAPONS,w)) && obj(s.acted) &&
      (s.mountArcs === undefined || (Array.isArray(s.mountArcs) && s.mountArcs.length === s.weapons.length && s.mountArcs.every(a => MOUNT_ARCS.includes(a)))) &&
      (s.catalogId === undefined || short(s.catalogId)) &&
      (s.scanned === undefined || (Array.isArray(s.scanned) && s.scanned.length <= 64 && s.scanned.every(short)));
  });
}

// «Añadir nave» (v2.72): a ship of the books (Corebook common hulls, Rust & Steel catalog) or a
// custom one. Its numbers stay with the Keeper (privateShip); the table sees the name, the 3D
// model of its type and its miniature size.
const freeId = (contacts, base) => { let k = 1; while (contacts.some(c => c.id === base + '-' + k)) k++; return base + '-' + k; };
const slug = text => String(text || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'nave';
export function createShipContact(contacts, { catalogId, name, model, size, weapons, band, bearing, mountRating } = {}) {
  // Without a hull of the books, the ship takes the default sheet of its 3D model (a corvette's when
  // it names none). Only an explicit '' (« Nave personalizada ») enters with no book data.
  const book = catalogId === '' ? null : shipById(catalogId) || defaultSheetFor(validModel(model) ? model : 'corvette');
  const tier = book?.tier || 2, armor = Math.max(0, Math.min(100, book?.armor ?? 6)), hull = Math.max(1, Math.min(10000, book?.hull ?? 20));
  const picked = (Array.isArray(weapons) ? weapons : []).filter(w => Object.hasOwn(WEAPONS, w)).slice(0, 12);
  const count = contacts.filter(c => c.kind === 'ship').length;
  return {
    id: freeId(contacts, slug(book?.id || name)), name: String(name || book?.name || 'Nave').trim().slice(0, 80) || 'Nave', kind: 'ship',
    model: validModel(model) ? model : validModel(book?.model) ? book.model : 'corvette',
    size: SIZES.includes(size) ? size : sizeForTier(tier),
    band: BANDS.includes(band) ? band : 'Standard', locked: false, visibleDamage: false,
    bearing: Number.isFinite(bearing) ? bearing : count ? freeBearing(contacts, band) : 0.24,
    privateShip: { hull, maxHull: hull, tier, hullRevision: 2, major: book?.major ?? 6, severe: book?.severe ?? 12, evasion: Math.max(0, Math.min(100, book?.evasion ?? 12)), heat: 0, heatCap: Math.max(1, Math.min(10000, book?.heat ?? 12)),
      mountRating: validMountRating(mountRating) ? mountRating : book?.mr || mountRatingFor(tier), shieldArcs: { fore: armor, aft: armor, port: armor, starboard: armor, maxPerArc: armor },
      systems: { 'Primary Drive': 3, 'Sensor Array': 3, Weapons: 3 }, weapons: book?.hardpoints===0 ? [] : Array.isArray(weapons) ? picked : ['pulse'], acted: {}, firedThisRound: false,
      ...(book ? { catalogId: book.id } : {}) },
  };
}
// Where a new miniature goes: the bearing farthest from every other contact on its band, so it does
// not land on top of a ship (the Keeper then drags it where the scene needs it).
// `within` limits the candidates to an arc of bearings ([from, to], radians).
export function freeBearing(contacts, band = 'Standard', taken = null, within = [-Math.PI, Math.PI]) {
  const near = taken || contacts.filter(c => !c.pose && (c.band === band || !BANDS.includes(band))).map(c => c.bearing);
  const gap = a => near.reduce((min, b) => Math.min(min, Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))), Math.PI);
  let best = 0, bestGap = -1;
  for (let i = 0; i < 24; i++) { const a = -Math.PI + i * Math.PI / 12; if (a >= within[0] && a <= within[1] && gap(a) > bestGap + 1e-9) { best = a; bestGap = gap(a); } }
  return best;
}
// A scene element the Keeper places (chatarra, nave destruida, asteroide, campo de asteroides, baliza).
export function createPropContact(contacts, kind, { name, size, look, band, bearing, residualEnergy } = {}) {
  if (!Object.hasOwn(PROPS, kind)) throw new Error('Elemento de escena desconocido.');
  const count = contacts.filter(c => c.kind === kind).length;
  const fallbackLook = PROP_LOOKS[kind] && Object.keys(PROP_LOOKS[kind])[0];
  return { id: freeId(contacts, kind), name: String(name || PROPS[kind] + (count ? ' ' + (count + 1) : '')).trim().slice(0, 80), kind,
    ...(isWreck(kind) && residualEnergy===false ? {residualEnergy:false}:{}),
    ...(validSize(kind, size) ? { size: roundScale(size) } : {}), ...(fallbackLook ? { look: validLook(kind, look) ? look : fallbackLook } : {}),
    band: BANDS.includes(band) ? band : 'Standard',
    bearing: Number.isFinite(bearing) ? bearing : freeBearing(contacts, band), locked: false, visibleDamage: false };
}
export const roundScale = size => Math.round(size * 100) / 100;
export { MODEL_TYPES };
