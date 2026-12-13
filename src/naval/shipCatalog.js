// Book data for ships, read by the Starship Sheet selectors, the «Añadir nave» window and the
// naval rules. Sources: Corebook 12.7 ch. 17 (common hulls, Ship Weapons, Modular Systems, Quirks)
// and Rust & Steel 12.7 ch. 12–13 (hull catalog, hardpoint weapons, system modules).
// The hull catalog below is extracted from the stat blocks of Rust & Steel ch. 12 (Tier 1–4,
// Specialty Hulls, House Ship Catalog). Tier 5 set-pieces are never normal targets and stay out.

export const BANDS = ['Adjacent', 'Engagement', 'Standard', 'Long', 'Extreme'];

// Mount Rating belongs to the hull scale (Corebook ch. 17): Small Craft ×1, Standard ×2, Capital ×3.
export const SCALES = [
  { id: 'small', label: 'Small Craft', tiers: [1], evasion: 16, mr: 1 },
  { id: 'standard', label: 'Standard Vessel', tiers: [2, 3], evasion: 12, mr: 2 },
  { id: 'capital', label: 'Capital Vessel', tiers: [4, 5], evasion: 8, mr: 3 },
];
export const scaleOf = tier => SCALES.find(s => s.tiers.includes(Number(tier))) || SCALES[1];
export const mountRatingFor = tier => scaleOf(tier).mr;
// Mount capacity by hull scale: the weapon families a Tier can install.
export const FAMILIES = ['Light', 'Medium', 'Heavy', 'Spinal', 'Special'];
export const familiesFor = tier => ({ 1: ['Light'], 2: ['Light', 'Medium'], 3: ['Light', 'Medium', 'Heavy'] }[Number(tier)] || FAMILIES).concat(Number(tier) >= 4 ? [] : ['Special']);

// 3D model types, one per predefined hull type of the catalog. `file` is the glTF to load from
// /assets/space/models/ once it exists; until then the scene draws `fallback` (a model we already have)
// at the type's proportions. Models face +X, starboard +Z, and are normalised to the fallback length.
export const MODEL_TYPES = {
  shuttle: { label: 'Lanzadera', fallback: 'fighter', file: null },
  fighter: { label: 'Caza', fallback: 'fighter', file: null },
  aurum: { label: 'Aurum-Striker (Casa Solari)', fallback: 'fighter', build: 'aurum', file: null },
  gunship: { label: 'Cañonera · Kryx-Colmillo', build: 'gunship', fallback: 'fighter', file: null },
  courier: { label: 'Nave correo', fallback: 'fighter', file: null },
  mining: { label: 'Esquife minero', fallback: 'fighter', file: null },
  freighter: { label: 'Carguero ligero', fallback: 'freighter', file: null },
  yacht: { label: 'Yate', fallback: 'freighter', file: null },
  science: { label: 'Nave científica', fallback: 'freighter', file: null },
  hauler: { label: 'Carguero pesado', fallback: 'freighter', file: null },
  corvette: { label: 'Corbeta', fallback: 'corvette', file: null },
  krill: { label: 'Krill-Acantis (Kryllian)', fallback: 'corvette', build: 'krill', file: null },
  xiphos: { label: 'Kryx-Xiphos (Kryxx)', fallback: 'corvette', build: 'xiphos', file: null },
  aura: { label: 'Aura-Ω (Ethereal)', fallback: 'corvette', build: 'aura', file: null },
  arboris: { label: 'Brote-IX · Arboris (Bloomstrider)', fallback: 'corvette', build: 'arboris', file: null },
  errante: { label: 'Errante-VI (Voidborn)', fallback: 'freighter', build: 'errante', file: null },
  predator: { label: 'Predador-V (Ailurean)', fallback: 'corvette', build: 'predator', file: null },
  frigate: { label: 'Fragata', fallback: 'corvette', file: null },
  destroyer: { label: 'Destructor', fallback: 'corvette', file: null },
  gloria: { label: 'Solaris-Gloria (Casa Solari)', fallback: 'corvette', build: 'gloria', file: null },
  carrier: { label: 'Portanaves', fallback: 'freighter', file: null },
  cruiser: { label: 'Crucero', fallback: 'corvette', file: null },
  kryx: { label: 'Kryx-Titán (Flota Acorazada)', fallback: 'corvette', build: 'kryx', file: null },
  dreadnought: { label: 'Acorazado', fallback: 'corvette', file: null },
  platform: { label: 'Plataforma', fallback: 'freighter', file: null },
  // A vertical station: its shield bubble (radii x, y, z) is tall instead of the ships' flat one.
  celeste: { label: 'Estación Aguja-Celeste (humana)', fallback: 'freighter', build: 'celeste', file: null, shell: [1.2, 1.7, 1.2] },
};
export const validModel = id => Object.hasOwn(MODEL_TYPES, id);
// Old saves and book entries may still identify hull classes that share a miniature.
export const SHIP_MODELS = Object.fromEntries(Object.entries(MODEL_TYPES).filter(([id,m])=>m.build || m.file || id===m.fallback));
export const visibleModel = id => Object.hasOwn(SHIP_MODELS,id) ? id : MODEL_TYPES[id]?.fallback || 'freighter';
// Default table size by Tier (the Keeper changes it like a token's size).
export const sizeForTier = tier => ({ 1: 0.5, 2: 1, 3: 1.5, 4: 2 }[Number(tier)] || 2.5);

// Ship weapons. `range` is the printed maximum band and `min` the nearest band it can fire at.
const W = (id, name, family, damage, range, tags, source, extra = {}) => ({ id, name, family, damage, range, tags, source, min: 'Engagement', hardpoints: source === 'Rust & Steel' && family === 'Medium' ? 2 : 1, ...extra });
export const SHIP_WEAPONS = [
  // Corebook ch. 17 — Light, Medium, Heavy, Special.
  W('pulse', 'Pulse Cannon', 'Light', '2d8+1', 'Engagement', 'Energy', 'Corebook'),
  W('plasma', 'Light Plasma', 'Light', '2d10', 'Engagement', 'Energy, Plasma', 'Corebook'),
  W('missile', 'Light Missile', 'Light', '3d6+1', 'Standard', 'Guided', 'Corebook'),
  W('point-defense', 'Point Defense', 'Light', '1d8', 'Engagement', 'Anti-Fighter', 'Corebook'),
  W('slug', 'Light Slug Cannon', 'Light', '2d8', 'Standard', 'Kinetic', 'Corebook'),
  W('plasma-cannon', 'Plasma Cannon', 'Medium', '3d10+2', 'Standard', 'Energy, Plasma', 'Corebook'),
  W('disruptor-cannon', 'Disruptor Cannon', 'Medium', '2d8', 'Engagement', 'Energy, Disruptor', 'Corebook'),
  W('heavy-missile', 'Heavy Missile', 'Medium', '4d8+2', 'Long', 'Guided, Heavy', 'Corebook'),
  W('particle-lance', 'Particle Lance', 'Medium', '3d10', 'Standard', 'Energy, Shield-Piercing', 'Corebook'),
  W('medium-slug', 'Medium Slug Cannon', 'Medium', '3d10', 'Standard', 'Kinetic', 'Corebook'),
  W('mass-driver', 'Mass Driver', 'Heavy', '5d10+3', 'Long', 'Kinetic, Heavy', 'Corebook'),
  W('heavy-plasma-lance', 'Heavy Plasma Lance', 'Heavy', '4d12+2', 'Long', 'Energy, Plasma, Heavy', 'Corebook'),
  W('singularity-cannon', 'Singularity Cannon', 'Heavy', '4d12', 'Standard', 'Void, Veil', 'Corebook'),
  W('capital-missile', 'Capital Missile', 'Heavy', '6d8+4', 'Extreme', 'Guided, Heavy', 'Corebook'),
  W('spinal-weapon', 'Spinal Weapon', 'Spinal', '6d12', 'Long', 'Heavy, Fixed-Forward', 'Corebook'),
  W('boarding-torpedo', 'Boarding Torpedo', 'Special', '2d6', 'Adjacent', 'Boarding (delivers party)', 'Corebook', { min: 'Adjacent' }),
  W('emp-burst', 'EMP Burst', 'Special', '', 'Engagement', 'Disabling (System Damage)', 'Corebook'),
  W('tow-cable', 'Tow Cable', 'Special', '', 'Engagement', 'Restrain (next maneuver vs Strength)', 'Corebook'),
  W('salvage-beam', 'Salvage Beam', 'Special', '', 'Engagement', 'Disabling (drive only)', 'Corebook'),
  // Rust & Steel ch. 13 — Light, Medium, Heavy and Spinal hardpoints.
  W('light-autocannon', 'Light Autocannon', 'Light', '1d8', 'Standard', 'Rapid Fire', 'Rust & Steel'),
  W('pulse-laser', 'Pulse Laser', 'Light', '1d8', 'Long', 'Accurate', 'Rust & Steel'),
  W('point-defense-array', 'Point Defense Array', 'Light', '1d6', 'Engagement', 'Point Defense, Rapid Fire, Anti-Fighter', 'Rust & Steel'),
  W('flak-battery', 'Flak Battery', 'Light', '2d6', 'Standard', 'Blast, Anti-Fighter', 'Rust & Steel'),
  W('light-railgun', 'Light Railgun', 'Light', '1d10', 'Long', 'Long-Range', 'Rust & Steel', { min: 'Standard' }),
  W('missile-pod', 'Missile Pod', 'Light', '2d6', 'Extreme', 'Guided', 'Rust & Steel', { min: 'Long' }),
  W('ion-blaster', 'Ion Blaster', 'Light', '1d8', 'Standard', 'Ion, Accurate', 'Rust & Steel'),
  W('plasma-cutter', 'Plasma Cutter', 'Light', '1d10+2', 'Engagement', 'Engagement-Only', 'Rust & Steel'),
  W('scatter-gun', 'Scatter Gun', 'Light', '2d8', 'Engagement', 'Engagement-Only, Blast', 'Rust & Steel'),
  W('twin-autocannon', 'Twin Autocannon', 'Medium', '3d8+2', 'Standard', 'Kinetic, Twin-Linked, Reliable', 'Rust & Steel'),
  W('plasma-lance', 'Plasma Lance', 'Medium', '3d10', 'Standard', 'Energy, Penetrating 2, Overheat', 'Rust & Steel'),
  W('medium-railgun', 'Medium Railgun', 'Medium', '3d12', 'Long', 'Kinetic, Penetrating 3, Slow', 'Rust & Steel'),
  W('cluster-missile-battery', 'Cluster Missile Battery', 'Medium', '2d10', 'Long', 'Guided, Cluster (× d4), Ammunition', 'Rust & Steel'),
  W('phase-disruptor', 'Phase Disruptor', 'Medium', '2d8', 'Standard', 'Anti-Capital (+1d6 / Tier)', 'Rust & Steel'),
  W('spread-laser-array', 'Spread Laser Array', 'Medium', '2d6', 'Standard', 'Anti-Fighter, Wide-Arc (all in arc)', 'Rust & Steel'),
  W('tactical-torpedo-tube', 'Tactical Torpedo Tube', 'Medium', '4d8', 'Long', 'Kinetic, Guided, Heavy-Warhead, Ammunition', 'Rust & Steel'),
  W('coil-cannon', 'Coil Cannon', 'Medium', '4d6', 'Standard', 'Kinetic, Rapid Fire, Shield-Vulnerable', 'Rust & Steel'),
  W('bombard-launcher', 'Bombard Launcher', 'Medium', '6d6', 'Engagement', 'Kinetic, Indirect, Anti-Structure, Ammo', 'Rust & Steel'),
  W('heavy-railgun-battery', 'Heavy Railgun Battery', 'Heavy', '2d8', 'Long', 'Capital, Long-Range', 'Rust & Steel', { min: 'Standard' }),
  W('beam-cannon', 'Beam Cannon', 'Heavy', '2d6', 'Long', 'Accurate, Capital', 'Rust & Steel', { min: 'Standard' }),
  W('kurogane-m90', 'Kurogane M-90 Siege-Plasma', 'Heavy', '2d8+2', 'Standard', 'Volatile, Engagement-Only', 'Rust & Steel'),
  W('torpedo-launcher', 'Torpedo Launcher', 'Heavy', '3d8', 'Extreme', 'Guided, Capital, Slow', 'Rust & Steel', { min: 'Long' }),
  W('amaranth-mass-driver', 'Amaranth Long-Axis Mass Driver', 'Heavy', '2d10', 'Extreme', 'Capital, Long-Range, Slow', 'Rust & Steel', { min: 'Extreme' }),
  W('volkov-breach-disruptor', 'Volkov Breach Disruptor', 'Heavy', '2d8', 'Standard', 'Capital, Volatile, Penetrating 2', 'Rust & Steel'),
  W('boarding-cannon', 'Boarding Cannon', 'Heavy', '1d8', 'Engagement', 'Engagement-Only, Boarding', 'Rust & Steel'),
  W('particle-projector', 'Particle Projector', 'Heavy', '2d6', 'Long', 'Capital, EMP', 'Rust & Steel', { min: 'Standard' }),
  W('grav-shear-projector', 'Grav-Shear Projector', 'Heavy', '2d6', 'Standard', 'Capital, Shield-Bypass', 'Rust & Steel'),
  W('spinal-railgun', 'Spinal Railgun', 'Spinal', '3d10', 'Extreme', 'Spinal, Capital, Long-Range', 'Rust & Steel', { min: 'Extreme', hardpoints: 2 }),
  W('nova-cannon', 'Nova Cannon', 'Spinal', '4d8', 'Long', 'Spinal, Blast, Volatile, Slow', 'Rust & Steel', { min: 'Standard', hardpoints: 3 }),
  W('graviton-lance', 'Graviton Lance', 'Spinal', '2d12', 'Long', 'Spinal, Capital, Slow, Shield-Bypass', 'Rust & Steel', { min: 'Standard', hardpoints: 2 }),
  W('disintegration-beam', 'Disintegration Beam', 'Spinal', '4d10', 'Standard', 'Spinal, Volatile, Slow, Shield-Bypass', 'Rust & Steel', { hardpoints: 3 }),
];
export const weaponById = id => SHIP_WEAPONS.find(w => w.id === id);
const lower = value => String(value || '').trim().toLowerCase();
export const weaponByName = name => SHIP_WEAPONS.find(w => lower(w.name) === lower(name));

// Weapon arcs of a mount on the sheet.
export const MOUNT_ARCS = ['Fore', 'Aft', 'Port', 'Starboard', 'Turret'];

// Modular systems: Corebook ch. 17 and Rust & Steel 13.6.
const M = (id, name, type, slots, effect, source) => ({ id, name, type, slots, effect, source });
export const SHIP_MODULES = [
  M('reinforced-plating', 'Reinforced Plating', 'Defensive', 1, '+1 Hull', 'Corebook'),
  M('reactive-armor', 'Reactive Armor', 'Defensive', 1, 'First hit each round −2', 'Corebook'),
  M('adaptive-shield-matrix', 'Adaptive Shield Matrix', 'Defensive', 1, 'Shield recharge +1', 'Corebook'),
  M('veil-resistant-shielding', 'Veil-Resistant Shielding', 'Defensive', 1, 'Veil damage halved', 'Corebook'),
  M('point-defense-lasers', 'Point-Defense Lasers', 'Defensive', 1, '1d6 reduction vs incoming projectiles each round', 'Corebook'),
  M('stealth-cloaking', 'Stealth Cloaking System', 'Defensive', 2, 'Once per session undetectable for a scene · Heat 3', 'Corebook'),
  M('heavy-weapon-mount', 'Heavy Weapon Mount', 'Offensive', 1, "One Heavy weapon's capacity", 'Corebook'),
  M('targeting-computer-core', 'Targeting Computer', 'Offensive', 1, '+1 to weapon attacks', 'Corebook'),
  M('boarding-tube', 'Boarding Tube Assembly', 'Offensive', 1, 'Enables boarding', 'Corebook'),
  M('veil-aligned-weapons', 'Veil-Aligned Weapon System', 'Offensive', 1, 'Weapons gain Veil-Aligned', 'Corebook'),
  M('missile-bay', 'Missile Bay', 'Offensive', 1, 'Long-range missiles, limited ammo', 'Corebook'),
  M('extended-cargo-bay', 'Extended Cargo Bay', 'Utility', 1, '+50% cargo', 'Corebook'),
  M('long-range-sensor-array', 'Long-Range Sensor Array', 'Utility', 1, 'Detection +1 band, +1 Detection', 'Corebook'),
  M('quantum-comm-terminal', 'Quantum Comm Terminal', 'Utility', 1, 'Ship-mounted Quantum Comm', 'Corebook'),
  M('workshop-core', 'Workshop', 'Utility', 2, 'In-flight major repairs and module field-install', 'Corebook'),
  M('medical-bay-core', 'Medical Bay', 'Utility', 1, 'Faster Stress recovery; Stabilize DC 10', 'Corebook'),
  M('hydroponics-garden', 'Hydroponics Garden', 'Utility', 1, 'Life support and long-voyage morale', 'Corebook'),
  M('precursor-resonance-array', 'Precursor Resonance Array', 'Specialty', 2, 'Detects Precursor artifacts in range', 'Corebook'),
  M('veil-navigation-suite', 'Veil Navigation Suite', 'Specialty', 2, '+2 to Veil-jump navigation, fewer storm complications', 'Corebook'),
  M('independent-ai-core', 'Independent AI Core', 'Specialty', 2, 'Autonomous subsystems, has a personality', 'Corebook'),
  M('smugglers-holds', "Smuggler's Holds", 'Specialty', 1, '+5 vs cargo inspection', 'Corebook'),
  M('shield-generator', 'Shield Generator (Standard)', 'Defensive', 1, '+1 Armor Slot per arc', 'Rust & Steel'),
  M('shield-generator-heavy', 'Shield Generator (Heavy)', 'Defensive', 2, '+2 maximum Armor Slots per arc, absorb 1 hit (1/combat)', 'Rust & Steel'),
  M('shield-generator-capital', 'Shield Generator (Capital)', 'Defensive', 3, '+3 maximum Armor Slots per arc, absorb 2 hits (1/combat)', 'Rust & Steel'),
  M('armor-reinforcement', 'Armor Reinforcement', 'Defensive', 1, '+4 Hull', 'Rust & Steel'),
  M('heavy-armor-reinforcement', 'Heavy Armor Reinforcement', 'Defensive', 2, '+8 Hull', 'Rust & Steel'),
  M('damage-control', 'Damage Control System', 'Defensive', 1, 'Restore 1 System Integrity or vent 2 Heat as a free effect (1/combat)', 'Rust & Steel'),
  M('advanced-damage-control', 'Advanced Damage Control', 'Defensive', 2, 'Restore 2 System Integrity or vent 4 Heat as a free effect (1/combat)', 'Rust & Steel'),
  M('ablative-coating', 'Ablative Coating', 'Defensive', 1, 'First hit each combat deals half damage', 'Rust & Steel'),
  M('emergency-bulkheads', 'Emergency Bulkheads', 'Defensive', 1, 'The Dying ship does not break apart until it loses further Hull equal to half its maximum', 'Rust & Steel'),
  M('enhanced-sensors', 'Enhanced Sensors', 'Sensor', 1, '+2 Sensors', 'Rust & Steel'),
  M('military-sensors', 'Military Sensors', 'Sensor', 2, '+4 Sensors; ignore up to 2 points of Active Scan penalties', 'Rust & Steel'),
  M('targeting-computer', 'Targeting Computer', 'Sensor', 1, '+1 to all weapon attacks', 'Rust & Steel'),
  M('advanced-targeting', 'Advanced Targeting', 'Sensor', 2, '+2 to all weapon attacks', 'Rust & Steel'),
  M('ecm-suite', 'ECM Suite', 'Sensor', 1, '−2 to enemy attacks against this ship', 'Rust & Steel'),
  M('advanced-ecm', 'Advanced ECM', 'Sensor', 2, '−3 to enemy attacks, [Guided] weapons at −4', 'Rust & Steel'),
  M('stealth-package', 'Stealth Package', 'Sensor', 2, 'Advantage on opposed concealment Rolls; opposing Active Scan −4', 'Rust & Steel'),
  M('military-stealth', 'Military Stealth', 'Sensor', 3, 'Advantage on concealment; Active Scan −6; undetectable passively beyond Engagement', 'Rust & Steel'),
  M('sigint-suite', 'SIGINT Suite', 'Sensor', 1, 'Intercept enemy communications', 'Rust & Steel'),
  M('communications-array', 'Communications Array', 'Sensor', 1, 'System-wide comm, encryption', 'Rust & Steel'),
  M('engine-upgrade', 'Engine Upgrade', 'Propulsion', 1, '+1 Maneuver', 'Rust & Steel'),
  M('racing-engines', 'Racing Engines', 'Propulsion', 2, '+2 Maneuver', 'Rust & Steel'),
  M('ftl-upgrade', 'FTL Upgrade', 'Propulsion', 2, 'Transit time halved (Fast FTL)', 'Rust & Steel'),
  M('emergency-thrusters', 'Emergency Thrusters', 'Propulsion', 1, 'Change range 2 bands (1/combat)', 'Rust & Steel'),
  M('solar-sails', 'Solar Sails', 'Propulsion', 2, 'Unlimited fuel in-system', 'Rust & Steel'),
  M('afterburner', 'Afterburner', 'Propulsion', 1, '+3 Maneuver for 1 round (2 Heat)', 'Rust & Steel'),
  M('cargo-expansion', 'Cargo Expansion', 'Utility', 1, '+50% cargo capacity', 'Rust & Steel'),
  M('heavy-cargo-expansion', 'Heavy Cargo Expansion', 'Utility', 2, '+100% cargo capacity', 'Rust & Steel'),
  M('passenger-quarters', 'Passenger Quarters', 'Utility', 1, '10 passengers, comfortable', 'Rust & Steel'),
  M('luxury-quarters', 'Luxury Quarters', 'Utility', 1, '6 passengers, +2 social aboard', 'Rust & Steel'),
  M('barracks', 'Barracks', 'Utility', 2, '30 troops with equipment', 'Rust & Steel'),
  M('medical-bay', 'Medical Bay', 'Utility', 1, '+2 medical, stabilize patients', 'Rust & Steel'),
  M('surgical-bay', 'Surgical Bay', 'Utility', 2, '+4 medical, full surgery', 'Rust & Steel'),
  M('workshop', 'Workshop', 'Utility', 1, 'Basic repairs and maintenance', 'Rust & Steel'),
  M('advanced-workshop', 'Advanced Workshop', 'Utility', 2, 'Complex repairs, fabrication', 'Rust & Steel'),
  M('tractor-beam', 'Tractor Beam', 'Utility', 1, 'Tow objects, assist docking', 'Rust & Steel'),
  M('fighter-bay', 'Fighter Bay', 'Utility', 2, '2 Tier 1 craft', 'Rust & Steel'),
  M('expanded-fighter-bay', 'Expanded Fighter Bay', 'Utility', 3, '4 Tier 1 craft', 'Rust & Steel'),
  M('smuggling-compartments', 'Smuggling Compartments', 'Utility', 1, 'Hidden cargo (DC 20 to detect)', 'Rust & Steel'),
  M('brig', 'Brig', 'Utility', 1, 'Secure holding for 10 prisoners', 'Rust & Steel'),
  M('extended-life-support', 'Extended Life Support', 'Utility', 1, 'Double mission duration', 'Rust & Steel'),
  M('laboratory', 'Laboratory', 'Utility', 1, '+2 research checks', 'Rust & Steel'),
  M('mining-equipment', 'Mining Equipment', 'Utility', 1, '+2 extraction, ore processing', 'Rust & Steel'),
  M('salvage-equipment', 'Salvage Equipment', 'Utility', 1, '+2 salvage, cutting tools', 'Rust & Steel'),
  M('probe-launcher', 'Probe Launcher', 'Utility', 1, 'Deploy sensor probes', 'Rust & Steel'),
];
export const MODULE_STATUS = ['Online', 'Damaged', 'Offline'];
export const moduleById = id => SHIP_MODULES.find(m => m.id === id);

// Ship Quirks (Corebook ch. 17), d10 tables.
export const QUIRKS = {
  positive: [
    ['Lucky Star', "Once per session, halve a single incoming hit's damage"], ['Loyal Crew Memory', 'Crew sleeping aboard gain +1 Hope'],
    ['The Hum', '+1 to all repair rolls aboard'], ['Worn Grooves', '+1 to Maneuver rolls'],
    ['Ghost Signature', '+2 on Pilot Instinct Rolls opposed by Active Scan; sensors report inconsistent IDs'], ['Sun-Catcher', 'Heat regenerates one extra point per scene'],
    ["The Captain's Favor", 'A chosen crewmate gains Advantage on one roll per session aboard'], ['Veil-Sympathetic', 'Reduce Veil-jump complications by one level'],
    ['War Memory', "Once per session, ignore one critical hit's narrative effect"], ['Singing Hull', '+1 to all Veil-Touched Instinct Rolls aboard'],
  ],
  negative: [
    ['The Limp', '−1 to Maneuver rolls in tight quarters'], ['Cold Compartment', 'Sleep in one area and take 1 Stress per session'],
    ['The Whisper', 'Stress rolls aboard increase by 1 in dramatic moments'], ['Tired Engine', 'Heat Cap reduced by 1'],
    ['Lockup', 'A specific door sometimes will not open; tension in boarding'], ['The Lean', 'Visitors take 1 Stress on arrival (uneven gravity)'],
    ['Volatile Wiring', 'Once per session the Keeper may spend 1 Fear to make a successful repair reroll its Fear die'], ['Haunted Cargo Bay', 'Crew avoid going alone; unconfirmed movement'],
    ['Veil-Allergic', '+1 Stress per jump aboard'], ['The Mark', "+1 to relevant rivals' Detection rolls"],
  ],
};

// Common hulls of the Corebook first (the sheet's Ship Classes table), then the Rust & Steel catalog.
export const SHIP_CATALOG = [
  { id: 'core-courier', name: 'Courier / Shuttle', group: 'Corebook · Common Hulls', tier: 1, legacyHull: 10, previousHull: 8, hull: 9, major: 4, severe: 8, armor: 3, heat: 8, evasion: 16, mr: 1, hardpoints: 1, systemSlots: 2, maneuver: 0, sensors: 0, feature: '', featureText: '', crew: '', ftl: '', model: 'courier' },
  { id: 'core-hauler', name: 'Cargo Hauler / Light Freighter', group: 'Corebook · Common Hulls', tier: 2, legacyHull: 14, previousHull: 11, hull: 13, major: 5, severe: 10, armor: 4, heat: 10, evasion: 12, mr: 2, hardpoints: 1, systemSlots: 3, maneuver: 0, sensors: 0, feature: '', featureText: '', crew: '', ftl: '', model: 'freighter' },
  { id: 'core-transport', name: 'Armed Transport', group: 'Corebook · Common Hulls', tier: 2, legacyHull: 22, previousHull: 17, hull: 20, major: 6, severe: 12, armor: 6, heat: 12, evasion: 12, mr: 2, hardpoints: 2, systemSlots: 3, maneuver: 0, sensors: 0, feature: '', featureText: '', crew: '', ftl: '', model: 'corvette' },
  { id: 'core-corvette', name: 'Corvette', group: 'Corebook · Common Hulls', tier: 2, legacyHull: 22, previousHull: 17, hull: 20, major: 6, severe: 12, armor: 6, heat: 12, evasion: 12, mr: 2, hardpoints: 2, systemSlots: 3, maneuver: 0, sensors: 0, feature: '', featureText: '', crew: '', ftl: '', model: 'corvette' },
  { id: 'core-frigate', name: 'Frigate / Destroyer', group: 'Corebook · Common Hulls', tier: 3, legacyHull: 30, previousHull: 23, hull: 27, major: 8, severe: 16, armor: 9, heat: 16, evasion: 12, mr: 2, hardpoints: 3, systemSlots: 5, maneuver: 0, sensors: 0, feature: '', featureText: '', crew: '', ftl: '', model: 'frigate' },
  { id: 'core-heavy-cruiser', name: 'Heavy Cruiser', group: 'Corebook · Common Hulls', tier: 4, legacyHull: 40, previousHull: 30, hull: 36, major: 10, severe: 20, armor: 12, heat: 18, evasion: 8, mr: 3, hardpoints: 4, systemSlots: 7, maneuver: 0, sensors: 0, feature: '', featureText: '', crew: '', ftl: '', model: 'cruiser' },
  { id: 'core-dreadnought', name: 'Dreadnought', group: 'Corebook · Common Hulls', tier: 4, legacyHull: 52, previousHull: 39, hull: 47, major: 11, severe: 22, armor: 13, heat: 22, evasion: 8, mr: 3, hardpoints: 5, systemSlots: 7, maneuver: 0, sensors: 0, feature: '', featureText: '', crew: '', ftl: '', model: 'dreadnought' },
  {"id": "atmospheric-shuttle", "name": "Atmospheric Shuttle", "group": "Tier 1 · Small Craft", "tier": 1, "legacyHull": 10, "previousHull": 8, "hull": 9, "major": 3, "severe": 6, "armor": 0, "heat": 8, "evasion": 16, "mr": 1, "hardpoints": 0, "systemSlots": 2, "maneuver": 0, "sensors": 0, "feature": "Planetary Lander", "featureText": "Optimized for atmospheric entry and surface landing on any solid terrain.", "crew": "1 pilot, 6-8 passengers", "ftl": "None", "model": "shuttle"},
  {"id": "interceptor", "name": "Interceptor", "group": "Tier 1 · Small Craft", "tier": 1, "legacyHull": 10, "previousHull": 8, "hull": 9, "major": 4, "severe": 8, "armor": 3, "heat": 8, "evasion": 16, "mr": 1, "hardpoints": 2, "systemSlots": 1, "maneuver": 2, "sensors": 0, "feature": "Dogfighter", "featureText": "+1 to attack Rolls against other Small Craft.", "crew": "1", "ftl": "None", "model": "fighter"},
  {"id": "stealth-pod", "name": "Stealth Pod", "group": "Tier 1 · Small Craft", "tier": 1, "legacyHull": 6, "previousHull": 5, "hull": 5, "major": 3, "severe": 6, "armor": 0, "heat": 6, "evasion": 16, "mr": 1, "hardpoints": 0, "systemSlots": 3, "maneuver": 1, "sensors": 1, "feature": "Silent Running", "featureText": "Advantage on Pilot Instinct Rolls to evade detection. Cannot be detected by passive sensors at ranges beyond Close.", "crew": "1-2", "ftl": "None", "model": "shuttle"},
  {"id": "space-superiority-fighter", "name": "Space Superiority Fighter", "group": "Tier 1 · Small Craft", "tier": 1, "legacyHull": 10, "previousHull": 8, "hull": 9, "major": 4, "severe": 8, "armor": 4, "heat": 10, "evasion": 16, "mr": 1, "hardpoints": 2, "systemSlots": 2, "maneuver": 1, "sensors": 1, "feature": "Multi-Role", "featureText": "Can engage both Small Craft and Light Vessels without penalty.", "crew": "1 (can accommodate 2)", "ftl": "None", "model": "fighter"},
  {"id": "heavy-fighter-gunship", "name": "Heavy Fighter / Gunship", "group": "Tier 1 · Small Craft", "tier": 1, "legacyHull": 12, "previousHull": 9, "hull": 11, "major": 5, "severe": 10, "armor": 6, "heat": 10, "evasion": 16, "mr": 1, "hardpoints": 3, "systemSlots": 1, "maneuver": 0, "sensors": 0, "feature": "Strike Craft", "featureText": "+1d6 damage against ships of Tier 2 or higher.", "crew": "2 (pilot and gunner)", "ftl": "None", "model": "gunship"},
  {"id": "personal-transport", "name": "Personal Transport", "group": "Tier 1 · Small Craft", "tier": 1, "legacyHull": 10, "previousHull": 8, "hull": 9, "major": 4, "severe": 8, "armor": 3, "heat": 8, "evasion": 16, "mr": 1, "hardpoints": 1, "systemSlots": 3, "maneuver": 0, "sensors": 1, "feature": "Independent", "featureText": "Has FTL capability despite Tier 1 classification.", "crew": "1-2, passengers 2-4", "ftl": "Standard", "model": "shuttle"},
  {"id": "courier", "name": "Courier", "group": "Tier 1 · Small Craft", "tier": 1, "legacyHull": 10, "previousHull": 8, "hull": 9, "major": 4, "severe": 8, "armor": 3, "heat": 8, "evasion": 16, "mr": 1, "hardpoints": 1, "systemSlots": 2, "maneuver": 2, "sensors": 1, "feature": "Fast FTL", "featureText": "FTL transit time reduced by 50%.", "crew": "1-2, passengers 2", "ftl": "Fast", "model": "courier"},
  {"id": "mining-skiff", "name": "Mining Skiff", "group": "Tier 1 · Small Craft", "tier": 1, "legacyHull": 12, "previousHull": 9, "hull": 11, "major": 4, "severe": 8, "armor": 4, "heat": 8, "evasion": 16, "mr": 1, "hardpoints": 0, "systemSlots": 4, "maneuver": -1, "sensors": 1, "feature": "Extraction Suite", "featureText": "Integrated mining lasers, ore processor, storage. +2 on resource extraction checks.", "crew": "1-2", "ftl": "None", "model": "mining"},
  {"id": "patrol-boat", "name": "Patrol Boat", "group": "Tier 1 · Small Craft", "tier": 1, "legacyHull": 12, "previousHull": 9, "hull": 11, "major": 4, "severe": 8, "armor": 4, "heat": 10, "evasion": 16, "mr": 1, "hardpoints": 2, "systemSlots": 2, "maneuver": 1, "sensors": 1, "feature": "Authority", "featureText": "+2 to Presence Rolls when representing legitimate law enforcement.", "crew": "2-4", "ftl": "None", "model": "gunship"},
  {"id": "light-freighter", "name": "Light Freighter", "group": "Tier 2 · Light Vessels", "tier": 2, "legacyHull": 14, "previousHull": 11, "hull": 13, "major": 5, "severe": 10, "armor": 4, "heat": 10, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 4, "maneuver": 0, "sensors": 1, "feature": "Cargo King", "featureText": "Double standard cargo capacity for its size.", "crew": "2-4, passengers 4-6", "ftl": "Standard", "model": "freighter"},
  {"id": "patrol-corvette", "name": "Patrol Corvette", "group": "Tier 2 · Light Vessels", "tier": 2, "legacyHull": 22, "previousHull": 17, "hull": 20, "major": 6, "severe": 12, "armor": 6, "heat": 12, "evasion": 12, "mr": 2, "hardpoints": 2, "systemSlots": 2, "maneuver": 1, "sensors": 1, "feature": "Rapid Response", "featureText": "Once per scene, before a Pilot makes an Instinct Reaction Roll against an immediate hazard, add +1 to that Roll.", "crew": "4-8", "ftl": "Standard", "model": "corvette"},
  {"id": "surveyor", "name": "Surveyor", "group": "Tier 2 · Light Vessels", "tier": 2, "legacyHull": 16, "previousHull": 12, "hull": 14, "major": 5, "severe": 10, "armor": 4, "heat": 16, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 5, "maneuver": 0, "sensors": 2, "feature": "Deep Scanners", "featureText": "Advantage on all Scan actions. Can detect anomalies at extended range.", "crew": "3-6", "ftl": "Standard", "model": "science"},
  {"id": "armed-transport", "name": "Armed Transport", "group": "Tier 2 · Light Vessels", "tier": 2, "legacyHull": 22, "previousHull": 17, "hull": 20, "major": 6, "severe": 12, "armor": 6, "heat": 12, "evasion": 12, "mr": 2, "hardpoints": 2, "systemSlots": 3, "maneuver": 0, "sensors": 1, "feature": "Secure Cargo", "featureText": "Shielded cargo holds, +2 to resist scanning. Valuable cargo is protected against detection.", "crew": "4-8, passengers/troops 10-20", "ftl": "Standard", "model": "corvette"},
  {"id": "raider", "name": "Raider", "group": "Tier 2 · Light Vessels", "tier": 2, "legacyHull": 16, "previousHull": 12, "hull": 14, "major": 5, "severe": 10, "armor": 6, "heat": 13, "evasion": 12, "mr": 2, "hardpoints": 2, "systemSlots": 3, "maneuver": 2, "sensors": 1, "feature": "Ambush Predator", "featureText": "+1d6 damage on the first attack each combat.", "crew": "4-8, boarding party 10-15", "ftl": "Fast", "model": "corvette"},
  {"id": "yacht", "name": "Yacht", "group": "Tier 2 · Light Vessels", "tier": 2, "legacyHull": 12, "previousHull": 9, "hull": 11, "major": 4, "severe": 8, "armor": 4, "heat": 12, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 4, "maneuver": 1, "sensors": 1, "feature": "Luxury Accommodations", "featureText": "Presence Rolls made to host or negotiate with guests aboard have Advantage.", "crew": "2-4, passengers 6-10 (luxury)", "ftl": "Fast", "model": "yacht"},
  {"id": "salvage-hauler", "name": "Salvage Hauler", "group": "Tier 2 · Light Vessels", "tier": 2, "legacyHull": 22, "previousHull": 17, "hull": 20, "major": 6, "severe": 12, "armor": 6, "heat": 13, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 4, "maneuver": -1, "sensors": 2, "feature": "Salvage Suite", "featureText": "Cutting tools, tractor beams, drone complement. +2 to salvage operations.", "crew": "3-6", "ftl": "Standard", "model": "freighter"},
  {"id": "medical-cutter", "name": "Medical Cutter", "group": "Tier 2 · Light Vessels", "tier": 2, "legacyHull": 16, "previousHull": 12, "hull": 14, "major": 5, "severe": 10, "armor": 4, "heat": 13, "evasion": 12, "mr": 2, "hardpoints": 0, "systemSlots": 5, "maneuver": 1, "sensors": 2, "feature": "Hospital Ship", "featureText": "Full surgical capability, +3 to medical checks, can treat 20 patients.", "crew": "4-8 (medical staff)", "ftl": "Standard", "model": "science"},
  {"id": "line-frigate", "name": "Line Frigate", "group": "Tier 3 · Medium Vessels", "tier": 3, "legacyHull": 30, "previousHull": 23, "hull": 27, "major": 8, "severe": 16, "armor": 9, "heat": 16, "evasion": 12, "mr": 2, "hardpoints": 3, "systemSlots": 3, "maneuver": 0, "sensors": 1, "feature": "Rugged", "featureText": "Ignore the first point of Hull loss each scene. Built to take punishment.", "crew": "15-30", "ftl": "Standard", "model": "frigate"},
  {"id": "destroyer", "name": "Destroyer", "group": "Tier 3 · Medium Vessels", "tier": 3, "legacyHull": 30, "previousHull": 23, "hull": 27, "major": 8, "severe": 16, "armor": 9, "heat": 16, "evasion": 12, "mr": 2, "hardpoints": 4, "systemSlots": 2, "maneuver": 1, "sensors": 1, "feature": "Assault Vessel", "featureText": "+1d6 damage at Engagement range or closer. Aggression rewarded.", "crew": "20-40", "ftl": "Standard", "model": "destroyer"},
  {"id": "blockade-runner", "name": "Blockade Runner", "group": "Tier 3 · Medium Vessels", "tier": 3, "legacyHull": 22, "previousHull": 17, "hull": 20, "major": 6, "severe": 12, "armor": 6, "heat": 18, "evasion": 12, "mr": 2, "hardpoints": 2, "systemSlots": 4, "maneuver": 2, "sensors": 2, "feature": "Ghost Ship", "featureText": "Advantage on Pilot Instinct Rolls to evade detection. Fast FTL transit.", "crew": "8-15", "ftl": "Fast", "model": "frigate"},
  {"id": "heavy-freighter", "name": "Heavy Freighter", "group": "Tier 3 · Medium Vessels", "tier": 3, "legacyHull": 30, "previousHull": 23, "hull": 27, "major": 8, "severe": 16, "armor": 8, "heat": 16, "evasion": 12, "mr": 2, "hardpoints": 2, "systemSlots": 5, "maneuver": -1, "sensors": 0, "feature": "Bulk Hauler", "featureText": "Triple standard cargo capacity. When cargo matters, nothing else compares.", "crew": "10-20", "ftl": "Standard", "model": "hauler"},
  {"id": "escort-carrier", "name": "Escort Carrier", "group": "Tier 3 · Medium Vessels", "tier": 3, "legacyHull": 26, "previousHull": 20, "hull": 23, "major": 7, "severe": 14, "armor": 8, "heat": 17, "evasion": 12, "mr": 2, "hardpoints": 2, "systemSlots": 4, "maneuver": 0, "sensors": 1, "feature": "Carrier Operations", "featureText": "Can launch, recover, and maintain 6-8 Tier 1 craft.", "crew": "25-50 (including flight crews)", "ftl": "Standard", "model": "carrier"},
  {"id": "assault-ship", "name": "Assault Ship", "group": "Tier 3 · Medium Vessels", "tier": 3, "legacyHull": 30, "previousHull": 23, "hull": 27, "major": 8, "severe": 16, "armor": 9, "heat": 16, "evasion": 12, "mr": 2, "hardpoints": 3, "systemSlots": 3, "maneuver": 0, "sensors": 0, "feature": "Troop Deployment", "featureText": "Carries 40-60 troops with equipment plus 4 dropships.", "crew": "20-35 + troops", "ftl": "Standard", "model": "frigate"},
  {"id": "heavy-cruiser", "name": "Heavy Cruiser", "group": "Tier 4 · Capital Ships", "tier": 4, "legacyHull": 40, "previousHull": 30, "hull": 36, "major": 10, "severe": 20, "armor": 12, "heat": 18, "evasion": 8, "mr": 3, "hardpoints": 4, "systemSlots": 4, "maneuver": -1, "sensors": 2, "feature": "Ship of the Line", "featureText": "The first two hits that reach Hull each combat deal 1 less Hull loss. Built to absorb punishment.", "crew": "80-150", "ftl": "Standard", "model": "cruiser"},
  {"id": "fleet-carrier", "name": "Fleet Carrier", "group": "Tier 4 · Capital Ships", "tier": 4, "legacyHull": 34, "previousHull": 26, "hull": 31, "major": 9, "severe": 18, "armor": 10, "heat": 22, "evasion": 8, "mr": 3, "hardpoints": 2, "systemSlots": 6, "maneuver": -1, "sensors": 2, "feature": "Full Carrier Operations", "featureText": "Can launch, recover, and maintain 24-36 Tier 1 craft.", "crew": "150-300 (including air wing)", "ftl": "Standard", "model": "carrier"},
  {"id": "dreadnought", "name": "Dreadnought", "group": "Tier 4 · Capital Ships", "tier": 4, "legacyHull": 52, "previousHull": 39, "hull": 47, "major": 11, "severe": 22, "armor": 13, "heat": 22, "evasion": 8, "mr": 3, "hardpoints": 5, "systemSlots": 4, "maneuver": -2, "sensors": 2, "feature": "Overwhelming Firepower", "featureText": "Deal +1d6 damage with all weapons. Spinal mount weapon deals +2d6.", "crew": "200-500", "ftl": "Standard", "model": "dreadnought"},
  {"id": "bulk-carrier", "name": "Bulk Carrier", "group": "Tier 4 · Capital Ships", "tier": 4, "legacyHull": 40, "previousHull": 30, "hull": 36, "major": 9, "severe": 18, "armor": 9, "heat": 18, "evasion": 8, "mr": 3, "hardpoints": 2, "systemSlots": 6, "maneuver": -2, "sensors": 0, "feature": "Mega-Hauler", "featureText": "Cargo capacity equivalent to 10 Heavy Freighters.", "crew": "30-60", "ftl": "Standard", "model": "hauler"},
  {"id": "research-vessel", "name": "Research Vessel", "group": "Specialty Hulls", "tier": 2, "legacyHull": 16, "previousHull": 12, "hull": 14, "major": 5, "severe": 10, "armor": 4, "heat": 16, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 5, "maneuver": 0, "sensors": 3, "feature": "Laboratory Ship", "featureText": "Full scientific facilities, +3 to research and analysis checks.", "crew": "8-20", "ftl": "Standard", "model": "science"},
  {"id": "hospital-ship", "name": "Hospital Ship", "group": "Specialty Hulls", "tier": 3, "legacyHull": 26, "previousHull": 20, "hull": 23, "major": 7, "severe": 14, "armor": 8, "heat": 17, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 5, "maneuver": 0, "sensors": 1, "feature": "Medical Facility", "featureText": "Full hospital capability, 50-100 patients, +3 to medical checks.", "crew": "30-60 (medical staff)", "ftl": "Standard", "model": "science"},
  {"id": "prison-transport", "name": "Prison Transport", "group": "Specialty Hulls", "tier": 2, "legacyHull": 22, "previousHull": 17, "hull": 20, "major": 7, "severe": 14, "armor": 8, "heat": 12, "evasion": 12, "mr": 2, "hardpoints": 2, "systemSlots": 3, "maneuver": 0, "sensors": 1, "feature": "Containment", "featureText": "Holds 50-200 prisoners with internal suppression systems.", "crew": "15-30 (guards)", "ftl": "Standard", "model": "corvette"},
  {"id": "mining-platform", "name": "Mining Platform", "group": "Specialty Hulls", "tier": 3, "legacyHull": 30, "previousHull": 23, "hull": 27, "major": 8, "severe": 16, "armor": 8, "heat": 13, "evasion": 12, "mr": 2, "hardpoints": 0, "systemSlots": 6, "maneuver": -2, "sensors": 2, "feature": "Industrial Extraction", "featureText": "Processes asteroid-scale resources, supports 6 mining skiffs.", "crew": "30-80", "ftl": "Standard", "model": "platform"},
  {"id": "joric-sentinel-corvette", "name": "Joric \"Sentinel\" Corvette", "group": "House Ship Catalog", "tier": 2, "legacyHull": 26, "previousHull": 20, "hull": 23, "major": 7, "severe": 14, "armor": 8, "heat": 13, "evasion": 12, "mr": 2, "hardpoints": 2, "systemSlots": 3, "maneuver": 0, "sensors": 1, "feature": "Last Stand", "featureText": "When reduced to 8 Hull or below, gain +1 Armor Slot per arc until destroyed.", "crew": "", "ftl": "", "model": "corvette"},
  {"id": "joric-praetorian-frigate", "name": "Joric \"Praetorian\" Frigate", "group": "House Ship Catalog", "tier": 3, "legacyHull": 40, "previousHull": 30, "hull": 36, "major": 9, "severe": 18, "armor": 10, "heat": 16, "evasion": 12, "mr": 2, "hardpoints": 3, "systemSlots": 4, "maneuver": -1, "sensors": 1, "feature": "Unbreakable", "featureText": "Ignore the first 3 points of Heat gained each scene.", "crew": "", "ftl": "", "model": "frigate"},
  {"id": "joric-bastion-heavy-cruiser", "name": "Joric \"Bastion\" Heavy Cruiser", "group": "House Ship Catalog", "tier": 4, "legacyHull": 52, "previousHull": 39, "hull": 47, "major": 12, "severe": 24, "armor": 14, "heat": 20, "evasion": 8, "mr": 3, "hardpoints": 4, "systemSlots": 5, "maneuver": -2, "sensors": 2, "feature": "Fortress Ship", "featureText": "Can extend its shield array to protect adjacent allied vessels (-1 Armor Slot per arc to self, +1 Armor Slot per arc to the ally).", "crew": "", "ftl": "", "model": "cruiser"},
  {"id": "kurogane-ghost-scout", "name": "Kurogane \"Ghost\" Scout", "group": "House Ship Catalog", "tier": 2, "legacyHull": 12, "previousHull": 9, "hull": 11, "major": 4, "severe": 8, "armor": 4, "heat": 17, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 5, "maneuver": 2, "sensors": 4, "feature": "Electronic Ghost", "featureText": "+4 to avoid detection, can spoof sensor readings.", "crew": "", "ftl": "", "model": "science"},
  {"id": "kurogane-razor-destroyer", "name": "Kurogane \"Razor\" Destroyer", "group": "House Ship Catalog", "tier": 3, "legacyHull": 22, "previousHull": 17, "hull": 20, "major": 6, "severe": 12, "armor": 6, "heat": 18, "evasion": 12, "mr": 2, "hardpoints": 4, "systemSlots": 3, "maneuver": 2, "sensors": 2, "feature": "Precision Strike", "featureText": "+2 to attack Rolls when targeting specific systems (Target Sub-Systems maneuver costs no Heat).", "crew": "", "ftl": "", "model": "destroyer"},
  {"id": "kurogane-sovereign-heavy-cruiser", "name": "Kurogane \"Sovereign\" Heavy Cruiser", "group": "House Ship Catalog", "tier": 4, "legacyHull": 40, "previousHull": 30, "hull": 36, "major": 9, "severe": 18, "armor": 10, "heat": 22, "evasion": 8, "mr": 3, "hardpoints": 4, "systemSlots": 6, "maneuver": 0, "sensors": 4, "feature": "AI Integration", "featureText": "Minimum crew reduced to 40. Ship can operate autonomously for limited periods.", "crew": "", "ftl": "", "model": "cruiser"},
  {"id": "valerius-swift-courier", "name": "Valerius \"Swift\" Courier", "group": "House Ship Catalog", "tier": 1, "legacyHull": 10, "previousHull": 8, "hull": 9, "major": 4, "severe": 8, "armor": 3, "heat": 10, "evasion": 16, "mr": 1, "hardpoints": 1, "systemSlots": 3, "maneuver": 3, "sensors": 1, "feature": "Fastest FTL", "featureText": "FTL transit time reduced by 75%.", "crew": "", "ftl": "", "model": "courier"},
  {"id": "valerius-goldwing-light-freighter", "name": "Valerius \"Goldwing\" Light Freighter", "group": "House Ship Catalog", "tier": 2, "legacyHull": 16, "previousHull": 12, "hull": 14, "major": 5, "severe": 10, "armor": 4, "heat": 13, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 5, "maneuver": 1, "sensors": 1, "feature": "Premium Cargo", "featureText": "Triple cargo capacity, luxury passenger accommodations.", "crew": "", "ftl": "", "model": "freighter"},
  {"id": "valerius-majesty-yacht", "name": "Valerius \"Majesty\" Yacht", "group": "House Ship Catalog", "tier": 2, "legacyHull": 16, "previousHull": 12, "hull": 14, "major": 5, "severe": 10, "armor": 6, "heat": 13, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 5, "maneuver": 1, "sensors": 2, "feature": "Diplomatic Vessel", "featureText": "Presence Rolls made in formal diplomacy aboard have Advantage. Passengers have access to a VIP suite.", "crew": "", "ftl": "", "model": "yacht"},
  {"id": "volkov-fang-interceptor", "name": "Volkov \"Fang\" Interceptor", "group": "House Ship Catalog", "tier": 1, "legacyHull": 10, "previousHull": 8, "hull": 9, "major": 4, "severe": 8, "armor": 4, "heat": 8, "evasion": 16, "mr": 1, "hardpoints": 3, "systemSlots": 0, "maneuver": 1, "sensors": 0, "feature": "Overgunned", "featureText": "+1d6 damage with all weapons.", "crew": "", "ftl": "", "model": "fighter"},
  {"id": "volkov-reaver-raider", "name": "Volkov \"Reaver\" Raider", "group": "House Ship Catalog", "tier": 2, "legacyHull": 22, "previousHull": 17, "hull": 20, "major": 7, "severe": 14, "armor": 8, "heat": 12, "evasion": 12, "mr": 2, "hardpoints": 3, "systemSlots": 2, "maneuver": 1, "sensors": 0, "feature": "Terror Ship", "featureText": "Add +2d6 to the Reaver's first weapon hit each combat. At the start of combat, each opposing crew member makes an Instinct Reaction Roll, DC 15; on failure that character has Disadvantage on their first ship-station Roll, on success no effect applies. This is a fear effect and never removes a Spotlight.", "crew": "", "ftl": "", "model": "corvette"},
  {"id": "volkov-devastator-dreadnought", "name": "Volkov \"Devastator\" Dreadnought", "group": "House Ship Catalog", "tier": 4, "legacyHull": 46, "previousHull": 35, "hull": 41, "major": 10, "severe": 20, "armor": 10, "heat": 18, "evasion": 8, "mr": 3, "hardpoints": 6, "systemSlots": 3, "maneuver": -2, "sensors": 1, "feature": "Maximum Firepower", "featureText": "+2d6 damage with all weapons. Spinal mount deals +4d6.", "crew": "", "ftl": "", "model": "dreadnought"},
  {"id": "solari-sunlance-fighter", "name": "Solari \"Sunlance\" Fighter", "group": "House Ship Catalog", "tier": 1, "legacyHull": 10, "previousHull": 8, "hull": 9, "major": 4, "severe": 8, "armor": 4, "heat": 10, "evasion": 16, "mr": 1, "hardpoints": 2, "systemSlots": 2, "maneuver": 3, "sensors": 1, "feature": "Perfect Design", "featureText": "+1 to all checks made in this vessel.", "crew": "", "ftl": "", "model": "fighter"},
  {"id": "solari-daybreak-frigate", "name": "Solari \"Daybreak\" Frigate", "group": "House Ship Catalog", "tier": 3, "legacyHull": 30, "previousHull": 23, "hull": 27, "major": 8, "severe": 16, "armor": 9, "heat": 17, "evasion": 12, "mr": 2, "hardpoints": 3, "systemSlots": 4, "maneuver": 1, "sensors": 2, "feature": "Fleet Coordinator", "featureText": "Can coordinate up to 6 allied vessels, granting +1 to all their checks.", "crew": "", "ftl": "", "model": "frigate"},
  {"id": "solari-eternal-cruiser", "name": "Solari \"Eternal\" Cruiser", "group": "House Ship Catalog", "tier": 4, "legacyHull": 46, "previousHull": 35, "hull": 41, "major": 11, "severe": 22, "armor": 12, "heat": 20, "evasion": 8, "mr": 3, "hardpoints": 4, "systemSlots": 5, "maneuver": 0, "sensors": 3, "feature": "Solar Sails", "featureText": "unlimited fuel in-system. The Pilot gains +1 on Instinct maneuver Rolls while the ship is in-system and exposed to direct stellar light.", "crew": "", "ftl": "", "model": "cruiser"},
  {"id": "amaranth-seeker-research-frigate", "name": "Amaranth \"Seeker\" Research Frigate", "group": "House Ship Catalog", "tier": 3, "legacyHull": 22, "previousHull": 17, "hull": 20, "major": 6, "severe": 12, "armor": 6, "heat": 18, "evasion": 12, "mr": 2, "hardpoints": 1, "systemSlots": 6, "maneuver": 0, "sensors": 4, "feature": "Advanced Laboratory", "featureText": "+4 to research checks. Can analyze Precursor technology.", "crew": "", "ftl": "", "model": "science"},
];
// Old archives may omit both values. Partial or inverted thresholds are invalid.
export function validThresholds({ major, severe, plasmaArcs }) {
  if (plasmaArcs !== undefined && (!plasmaArcs || typeof plasmaArcs !== 'object' ||
      Array.isArray(plasmaArcs) || !Object.entries(plasmaArcs).every(([arc, active]) =>
        ['fore', 'aft', 'port', 'starboard'].includes(arc) && active === true))) return false;
  return (major === undefined && severe === undefined) ||
    (Number.isInteger(major) && Number.isInteger(severe) && major > 0 && severe > major && severe <= 10000);
}
export const shipById = id => SHIP_CATALOG.find(s => s.id === id);
// The book sheet a ship takes by default from its 3D model (user: «intenta aplicar fichas
// predefinidas por defecto a las naves creadas»). The hulls built from the user's blueprints take
// the closest hull of the books: Aurum-Striker a Solari fighter, Krill-Acantis a raider,
// Predador-V a stealthy blockade runner, Solaris-Gloria a Solari frigate, Kryx-Titán a heavy
// cruiser and the Aguja-Celeste station a platform.
export const MODEL_SHEETS = {
  xiphos: 'raider', aura: 'blockade-runner', arboris: 'research-vessel', errante: 'core-hauler',
  shuttle: 'atmospheric-shuttle', fighter: 'space-superiority-fighter', aurum: 'solari-sunlance-fighter', gunship: 'heavy-fighter-gunship',
  courier: 'core-courier', mining: 'mining-skiff', freighter: 'core-hauler', yacht: 'yacht', science: 'research-vessel',
  hauler: 'heavy-freighter', corvette: 'core-corvette', krill: 'raider', predator: 'blockade-runner', frigate: 'core-frigate',
  destroyer: 'destroyer', gloria: 'solari-daybreak-frigate', carrier: 'escort-carrier', cruiser: 'core-heavy-cruiser',
  kryx: 'heavy-cruiser', dreadnought: 'core-dreadnought', platform: 'mining-platform', celeste: 'mining-platform',
};
export const defaultSheetFor = model => shipById(MODEL_SHEETS[model]) || SHIP_CATALOG.find(s => s.model === model) || null;
// Mount Rating is chosen by the Keeper (1–3); the book or the hull's scale gives the default.
export const validMountRating = mr => Number.isInteger(mr) && mr >= 1 && mr <= 3;
export const MOUNT_RATINGS = [{ value: 1, label: '×1 · Small Craft' }, { value: 2, label: '×2 · Standard Vessel' }, { value: 3, label: '×3 · Capital Vessel' }];
export const CATALOG_GROUPS = [...new Set(SHIP_CATALOG.map(s => s.group))];
