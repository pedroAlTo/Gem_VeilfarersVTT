import { shipById, mountRatingFor, validModel } from './naval/shipCatalog.js';
// The Veilfarers Starship Sheet (two pages) as data: every value and line here is printed on the
// sheet the user supplied (VeilFarers_Starship_Sheet.pdf). The panel in starshipManager.js draws it.

export const ARC_IDS = ['fore', 'aft', 'port', 'starboard'];
export const ARC_LABELS = { fore: 'Fore', aft: 'Aft', port: 'Port', starboard: 'Stbd' };

// Ship Classes table (page 2). null = printed as "—".
// Corebook ch. 17 (user decision, 9 Dec 2026: the book wins over the printed sheet): common hulls
// with their Hull, Armor Slots per arc, Heat Cap, base Evasion and Mount Rating by scale.
export const SHIP_CLASSES = [
  { id: 'courier', name: 'Courier / Shuttle', tier: '1', hull: 10, slots: 3, heat: 8, evasion: 16, mr: 1 },
  { id: 'hauler', name: 'Cargo Hauler / Light Freighter', tier: '2', hull: 14, slots: 4, heat: 10, evasion: 12, mr: 2 },
  { id: 'transport', name: 'Armed Transport', tier: '2', hull: 22, slots: null, heat: null, evasion: 12, mr: 2 },
  { id: 'corvette', name: 'Corvette', tier: '2', hull: 22, slots: 6, heat: 12, evasion: 12, mr: 2 },
  { id: 'frigate', name: 'Frigate / Destroyer', tier: '3', hull: 30, slots: 9, heat: 16, evasion: 12, mr: 2 },
  { id: 'heavy-cruiser', name: 'Heavy Cruiser', tier: '4', hull: 40, slots: 12, heat: 18, evasion: 8, mr: 3 },
  { id: 'dreadnought', name: 'Dreadnought', tier: '4', hull: 52, slots: 13, heat: 22, evasion: 8, mr: 3 },
];
// Size of a ship token on the table, chosen by the Keeper like a 2D token's size (user decision,
// 9 Dec 2026): it suggests the real scale without following it, so a fighter stays visible next to a
// giant. A standard ship (a Corvette, 3–5 crew) is ×1.
export const SHIP_SIZES = [
  { value: .5, label: 'Caza' }, { value: 1, label: 'Nave estándar' }, { value: 1.5, label: 'Carguero grande' },
  { value: 2, label: 'Crucero estelar' }, { value: 2.5, label: 'Gigante espacial' },
];
export const validShipSize = value => SHIP_SIZES.some(size => size.value === value);
export const CLASS_NOTE = 'Pilot adds +1 Evasion per +1 Instinct modifier, up to the class maximum';

// Damage & Hull: ship-scale thresholds.
export const HULL_BANDS = [
  { range: '1–5', label: 'Mark 1 Hull' }, { range: '6–12', label: 'Mark 2 Hull' },
  { range: '13–20', label: 'Mark 3 Hull' }, { range: '21–30', label: 'Mark 4 Hull' },
  { range: '31+', label: 'Mark 5 · +1 / 10' },
];
export const HULL_NOTE = 'Armor Slots absorb damage first; when damage reaches Hull, apply ship-scale thresholds.';
export const HULL_STATES = 'Hull 1–2 Critically Damaged — all actions at Disadvantage · Hull 0 Dying — emergency reserves only; one more major hit ends it · 0 + major hit: Destruction — crew to escape pods / EVA';
export const HEAT_NOTE = '~1 / shot · idle −1 / round';
export const ARC_NOTE = 'Regenerate 2 per arc at end of round · a hit reduces the arc it comes from';

// Systems: the state keeps its keys (the rules read them); the sheet prints these names.
export const SYSTEMS = [
  { key: 'Primary Drive', label: 'Primary Drive' },
  { key: 'FTL Drive', label: 'FTL (Pearl) Drive' },
  { key: 'Sensor Array', label: 'Sensor Array' },
  { key: 'Comms Array', label: 'Comms Array' },
  { key: 'Life Support', label: 'Life Support' },
  { key: 'Weapons', label: 'Weapons' },
];
export const SYSTEMS_NOTE = 'Integrity 3 each · at 0: offline until repaired (Knowledge DC 15)';

export const STATIONS = [
  { id: 'captain', label: 'Captain', trait: 'Presence · Cmd Dice' },
  { id: 'pilot', label: 'Pilot', trait: 'Instinct' },
  { id: 'gunner', label: 'Gunner', trait: 'Finesse / Know.' },
  { id: 'gunner2', label: 'Gunner 2', trait: 'Finesse / Know.' },
  { id: 'engineer', label: 'Engineer', trait: 'Knowledge' },
  { id: 'sensors', label: 'Sensors / Comms', trait: 'Knowledge' },
];

export const CLASS_ACTIONS_NOTE = "In place of the station's ordinary action · 1 Stress each unless noted";
export const CLASS_ACTIONS = [
  { cls: 'Soldier', name: 'Fire Discipline', text: 'targeted arc counts 2 Slots weaker; first Hull hit +Proficiency.' },
  { cls: 'Pilot', name: 'Thread the Needle', text: 'cancel enemy positional Advantage; greater (+1 Hope/Effort): any arc, ignore shield regen.' },
  { cls: 'Engineer', name: 'Overclock', cost: '+2 Heat', text: 'mount fires twice / 2 bands / arc ≥ half / ignore Disadvantage; system −1 Integrity.' },
  { cls: 'Scholar', name: 'Read the Enemy', text: 'ask one true thing; crew Advantage acting on it. Stacks with Sensor Lock.' },
  { cls: 'Scoundrel', name: 'Cut the Cord', text: 'contested Finesse vs Evasion: −1 Integrity and jammed (offline) until cleared.' },
  { cls: 'Diplomat', name: 'Take the Bridge', text: 'Reaction Roll vs your Presence, or crew clears 1 Stress and repositions one band.' },
  { cls: 'Explorer', name: 'Find the Angle', text: 'scene feature becomes +2 Evasion cover, a hazard, or a free band.' },
  { cls: 'Mystic', name: 'Veil-Sight', cost: '+1 Hope', text: 'foresee next move / 2d8 + Spellcast Neural ignores shields / restore 1 Integrity at range.' },
  { cls: 'Vanguard', name: 'Breach and Board', text: 'cross first, no counterattack; or next friendly hit +1 damage band.' },
];

export const WEAPONS_NOTE = "Damage × the firing ship's Mount Rating (Small Craft ×1 · Standard ×2 · Capital ×3), never character Proficiency · hits the targeted arc's Armor Slots first, then Hull";

export const SENSOR_LOCK = {
  intro: 'Sensors station, ordinary action (Sensor Officer, or a Gunner doubling on sensors) — no Stress or path resource. Spend your Spotlight, name one ship in sensor range, and make an unmodified Knowledge Duality Roll against its current band:',
  dcs: [['Adjacent', '5'], ['Engagement', '10'], ['Standard', '15'], ['Long', '20'], ['Extreme', '25*']],
  footnote: '* Extreme: only Guided or explicitly sensor-guided weapons can exploit the lock',
  success: 'Success: the next Gunner attack against that target made from the locking ship gains Advantage, then the lock is spent. A target holds one lock at a time. Requires a working Sensor Array. Stacks with a Scholar’s Read the Enemy (that buff persists for the crew; the lock is single-use).',
  breaking: 'Breaking a lock. The locked ship sheds a pending lock with an evasive Pilot maneuver (Evasive Pattern, Disengage, or opening a band): Long / Extreme — breaks automatically · Standard — Pilot rolls Instinct + Duality vs DC 15 · Engagement / Adjacent — it holds. The lock also drops if the locking ship’s Sensor Array goes offline before the shot lands.',
};

export const DRIVE_MODES = [
  { id: 'Cruise', text: 'Neutral — no modifiers, no Heat' },
  { id: 'Combat', text: '+1 Evasion · +1 maneuver · 1 Heat / round' },
  { id: 'Overdrive', text: '+2 Evasion · +2 maneuver · 3 Heat / round · Failure may damage the Primary Drive' },
];

export const ENGINEERING = [
  { id: 'reinforce', name: 'Reinforce Arc', cost: '+2 Heat', text: 'one arc +2 Slots this round' },
  { id: 'reroute', name: 'Reroute Shields', text: 'move 2 Slots between arcs' },
  { id: 'boost', name: 'Emergency Boost', text: 'spend all Heat, restore all arcs; systems −1 Integrity' },
  { id: 'cool', name: 'Cool Systems', text: 'dissipate 3 Heat' },
  { id: 'compensate', name: 'Compensate', text: 'one system: −1 Heat / round (encounter)' },
  { id: 'vent', name: 'Vent', text: 'dump 5 Heat; ship Visible (+2 to be hit) 1 round' },
];
export const ENGINEERING_NOTE = 'One major Engineer action per round · repair offline system: Knowledge DC 15';

// Page 2.
export const QUIRKS_NOTE = 'A new ship begins with 1 Positive + 1 Negative; surviving major events grants more';
export const MODULE_SLOTS = [['Tier 2', 3], ['Tier 3', 5], ['Tier 4', 7], ['Tier 5', 10]];
export const MODULES_NOTE = 'Installed at a shipyard refit (Wealth Check by module Tier), or field-installed by an Engineer with a Workshop';
export const RANGE_BANDS = [
  { id: 'Adjacent', text: '0–100 m · boarding' }, { id: 'Engagement', text: '100 m – 5 km' },
  { id: 'Standard', text: '5 – 50 km' }, { id: 'Long', text: '50 – 500 km' },
  { id: 'Extreme', text: '500 – 5,000 km · sensor-only' },
];
export const MOVE_NOTE = 'A ship moves 1 band per pilot maneuver (Couriers: 2)';
export const MANEUVERS = [
  { name: 'Close Range', text: 'one band in', dc: 10 },
  { name: 'Open Range', text: 'one band out', dc: 10 },
  { name: 'Evasive Pattern', text: 'hold range, +2 Evasion this round', dc: 10 },
  { name: 'Aggressive Approach', text: 'close 1 band, prow forward: Gunners +1, Evasion −1', dc: 10 },
  { name: 'Broadside', text: 'hold; one arc fires all its weapons, arc highly exposed', dc: 10 },
  { name: 'Flanking', text: 'Instinct DC 15; move to the target’s weaker arc', dc: 15 },
  { name: 'Disengage', text: 'Instinct DC 10; one band out, break contact', dc: 10 },
  { name: 'FTL Jump', text: 'Pearl-Drive only: Calculation Knowledge DC 15, then Initiation Instinct DC 10', ftl: true },
];
export const MANEUVER_NOTE = 'Pilot maneuvers: Instinct + Duality vs a DC set by the Keeper · Critical Success: Advantage on the next Gunner attack against that target';

const TEXT = 200, LONG = 4000;
const str = (value, max = TEXT) => typeof value === 'string' ? value.slice(0, max) : '';
const fallbackEvasionBase = tier => tier === 1 ? 16 : tier >= 4 ? 8 : 12;

// Fills the sheet fields an older save does not have. Never changes a field that exists.
export function shipSheet(ship = {}) {
  const tier = Number(ship.tier) || 2;
  return {
    ...ship,
    hullClass: str(ship.hullClass),
    registry: str(ship.registry),
    captain: str(ship.captain),
    homePort: str(ship.homePort),
    evasionBase: Number.isFinite(ship.evasionBase) ? ship.evasionBase : fallbackEvasionBase(tier),
    driveMode: DRIVE_MODES.some(mode => mode.id === ship.driveMode) ? ship.driveMode : 'Cruise',
    size: validShipSize(ship.size) ? ship.size : 1,
    stations: Object.fromEntries(STATIONS.map(({ id }) => [id, str(ship.stations?.[id])])),
    weapons: Array.isArray(ship.weapons) ? ship.weapons : [],
    lockedTarget: str(ship.lockedTarget),
    lockSpent: ship.lockSpent === true,
    compensated: str(ship.compensated),
    quirks: { positive: [0, 1].map(i => str(ship.quirks?.positive?.[i])), negative: [0, 1].map(i => str(ship.quirks?.negative?.[i])) },
    modules: Array.isArray(ship.modules) ? ship.modules : [],
    // Book data of the hull (v2.72): Mount Rating comes from the Tier's scale unless the book says otherwise.
    catalogId: str(ship.catalogId),
    mountRating: Number.isInteger(ship.mountRating) && ship.mountRating >= 1 && ship.mountRating <= 3 ? ship.mountRating : mountRatingFor(tier),
    hardpoints: Number.isInteger(ship.hardpoints) ? ship.hardpoints : ({ 1: 2, 2: 3, 3: 5 }[tier] || 7),
    systemSlots: Number.isInteger(ship.systemSlots) ? ship.systemSlots : ({ 1: 2, 2: 3, 3: 5, 4: 7 }[tier] || 10),
    feature: str(ship.feature), featureText: str(ship.featureText, LONG),
    model: validModel(ship.model) ? ship.model : 'freighter',
    cargo: str(ship.cargo, LONG),
    crewNotes: str(ship.crewNotes, LONG),
    notes: str(ship.notes, LONG),
  };
}

// The class table fills the printed values; "—" leaves the current value.
export function applyClass(ship, classId) {
  const entry = SHIP_CLASSES.find(c => c.id === classId);
  if (!entry) return ship;
  const next = { ...ship, hullClass: entry.name, tier: parseInt(entry.tier, 10) };
  next.maxHull = entry.hull;
  next.hull = Math.min(ship.hull ?? entry.hull, entry.hull);
  if (entry.slots != null) next.shieldArcs = Object.fromEntries([...ARC_IDS.map(a => [a, Math.min(ship.shieldArcs?.[a] ?? entry.slots, entry.slots)]), ['maxPerArc', entry.slots]]);
  if (entry.heat != null) next.heatCap = entry.heat;
  if (entry.evasion != null) next.evasionBase = entry.evasion;
  if (entry.mr != null) next.mountRating = entry.mr;
  return next;
}

// A hull of the books (Corebook common hulls, Rust & Steel catalog) fills the whole sheet: Tier,
// Hull, Armor Slots per arc, Heat Cap, base Evasion, Mount Rating, hardpoints, module slots, its
// feature and its 3D model. Damage already taken stays (Hull and arcs never rise above the new max).
export function applyCatalog(ship, catalogId) {
  const book = shipById(catalogId);
  if (!book) return { ...ship, catalogId: '' };
  const slots = book.armor;
  return {
    ...ship, catalogId: book.id, hullClass: book.name, tier: book.tier,
    maxHull: book.hull, hull: Math.min(ship.hull ?? book.hull, book.hull),
    shieldArcs: Object.fromEntries([...ARC_IDS.map(a => [a, Math.min(ship.shieldArcs?.[a] ?? slots, slots)]), ['maxPerArc', slots]]),
    heatCap: book.heat, evasionBase: book.evasion, mountRating: book.mr || mountRatingFor(book.tier),
    hardpoints: book.hardpoints, systemSlots: book.systemSlots, feature: book.feature || '', featureText: book.featureText || '',
    ...(validModel(book.model) ? { model: book.model } : {}),
  };
}
export const shipEvasion = (ship, instinct = 0) => (Number.isFinite(ship.evasionBase) ? ship.evasionBase : fallbackEvasionBase(ship.tier)) + (Number(instinct) || 0);

const short = (x, max = TEXT) => typeof x === 'string' && x.length <= max;
const row = (x, keys) => x && typeof x === 'object' && !Array.isArray(x) && keys.every(k => x[k] === undefined || short(x[k]));
// Validation of the sheet's own fields (validation.js already checks hull, heat, arcs and systems).
export function validSheetFields(s) {
  const count = (x, max) => x === undefined || (Number.isInteger(x) && x >= 0 && x <= max);
  return ['hullClass', 'registry', 'captain', 'homePort', 'lockedTarget', 'compensated', 'catalogId', 'feature'].every(k => s[k] === undefined || short(s[k])) &&
    ['cargo', 'crewNotes', 'notes', 'featureText'].every(k => s[k] === undefined || short(s[k], LONG)) &&
    count(s.hardpoints, 30) && count(s.systemSlots, 30) && (s.model === undefined || validModel(s.model)) &&
    (s.mountRating === undefined || (Number.isInteger(s.mountRating) && s.mountRating >= 1 && s.mountRating <= 3)) &&
    (s.evasionBase === undefined || (Number.isInteger(s.evasionBase) && s.evasionBase >= 0 && s.evasionBase <= 100)) &&
    (s.driveMode === undefined || DRIVE_MODES.some(mode => mode.id === s.driveMode)) &&
    (s.size === undefined || validShipSize(s.size)) &&
    (s.lockSpent === undefined || typeof s.lockSpent === 'boolean') &&
    (s.stations === undefined || row(s.stations, Object.keys(s.stations)) && Object.keys(s.stations).every(k => STATIONS.some(st => st.id === k))) &&
    (s.weapons === undefined || Array.isArray(s.weapons) && s.weapons.length <= 12 && s.weapons.every(w => row(w, ['id', 'name', 'arc', 'range', 'damage', 'tags']))) &&
    (s.modules === undefined || Array.isArray(s.modules) && s.modules.length <= 16 && s.modules.every(m => row(m, ['id', 'name', 'slots', 'type', 'status']))) &&
    (s.quirks === undefined || ['positive', 'negative'].every(k => Array.isArray(s.quirks[k]) && s.quirks[k].length <= 2 && s.quirks[k].every(q => short(q))));
}
