import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createActor } from '../src/actors.js';
import { SHIP_CATALOG, SHIP_WEAPONS, MODEL_TYPES, mountRatingFor, familiesFor, shipById, validModel, MODEL_SHEETS, defaultSheetFor, validMountRating } from '../src/naval/shipCatalog.js';
import { WEAPONS, createEncounter, createShipContact, createPropContact, publicEncounter, validEncounter, inRange, tooClose, shipWeapons, PROPS, PROP_LOOKS, withScenery } from '../src/naval/encounter.js';
import { roundRoster, resetRoundState } from '../src/roundTracker.js';
import { applyCatalog, shipSheet, validSheetFields } from '../src/starshipSheetData.js';
import { movableShips, flightCommand } from '../src/naval/flight.js';
import { createShipModels } from '../src/naval/models.js';
import { Box3, Vector3 } from 'three';

const dom = new JSDOM('<body></body>', { url: 'http://localhost' });
for (const key of ['window','document','HTMLElement','customElements','MutationObserver','localStorage','Event','CustomEvent','FormData']) globalThis[key] = dom.window[key];
const { store: singleton } = await import('../src/state.js');
const { performGameAction } = await import('../src/gameActions.js');
const { validateCampaign } = await import('../src/validation.js');
await singleton.ready;
const fresh = structuredClone(singleton.state);
after(() => dom.window.close());

async function table() {
  const store = new singleton.constructor();
  await store.ready;
  store.state = structuredClone(fresh);
  store.state.userRole = 'keeper';
  store.saveToStorage = () => {};
  const id = store.state.activeMapId;
  const tokens = ['Maren','Saber'].map(name => createActor({ name, ownerId: name, controllerIds: [name] }, id));
  store.state.tokens = tokens;
  store.getActiveMap().naval = createEncounter(tokens, id, tokens[0].id);
  const current = () => store.getActiveMap().naval;
  const run = (order, options = {}) => { const { round, revision } = current();
    return performGameAction({ type: 'NAVAL_KEEPER', mapId: id, round, revision, order, contactId: 'skarrh', ...options }, store); };
  return { store, id, current, run, tokens };
}

test('el Keeper cambia la energía residual de un solo pecio y se conserva al desplegar y recargar',async()=>{
  const {store,current,run}=await table();
  const prop=(kind,on)=>run('addProp',{prop:kind,residualEnergy:on}).contactId;
  const visible=id=>publicEncounter(current()).contacts.find(c=>c.id===id);
  const a=prop('wreck',false),b=prop('wreck',true);
  assert.equal(visible(a).residualEnergy,false);
  assert.equal(visible(b).residualEnergy,undefined);
  run('reserve',{contactId:a});
  assert.equal(visible(a),undefined);
  run('deploy',{contactId:a});
  assert.equal(visible(a).residualEnergy,false);
  assert.ok(validEncounter(JSON.parse(JSON.stringify(current()))));
  assert.ok(validEncounter(publicEncounter(current())));
  const toggle=(contactId,residualEnergy)=>run('edit',{contactId,patch:{residualEnergy}});
  toggle(a,true);
  assert.equal(visible(a).residualEnergy,undefined);
  assert.throws(()=>toggle('skarrh',false),/residual/);
  assert.throws(()=>toggle(a,'sí'),/residual/);
  assert.throws(()=>prop('asteroid',false),/residual/);
  run('edit',{contactId:'skarrh',patch:{hull:0}});
  assert.equal(visible('skarrh').kind,'wreck');
  toggle('skarrh',false);
  assert.equal(visible('skarrh').residualEnergy,false);
  run('edit',{contactId:'skarrh',patch:{kind:'asteroid'}});
  assert.equal(current().contacts.find(c=>c.id==='skarrh').residualEnergy,undefined);
  store.state.userRole='player';
  assert.throws(()=>toggle(b,false));
  assert.equal(visible(b).residualEnergy,undefined);
});

test('el catálogo trae las naves y armas de los libros con datos completos', () => {
  assert.ok(SHIP_CATALOG.length >= 50);
  for (const s of SHIP_CATALOG) {
    assert.ok(s.id && s.name && s.group, s.id);
    assert.ok([1,2,3,4].includes(s.tier), s.id);
    assert.ok(s.hull > 0 && s.armor >= 0 && s.heat > 0 && s.evasion > 0, s.id);
    assert.ok(s.mr >= 1 && s.mr <= 3, s.id);
    assert.ok(validModel(s.model), s.id + ' · ' + s.model);
  }
  assert.equal(new Set(SHIP_CATALOG.map(s => s.id)).size, SHIP_CATALOG.length);
  assert.deepEqual([1,2,3,4,5].map(mountRatingFor), [1,2,2,3,3]);
  assert.deepEqual(familiesFor(1), ['Light','Special']);
  assert.ok(familiesFor(4).includes('Spinal'));
  // Every weapon with dice can be an enemy mount; the four old ids keep their numbers.
  assert.ok(Object.keys(WEAPONS).length >= SHIP_WEAPONS.length - 5);
  assert.deepEqual(['plasma','slug','pulse','missile'].map(id => [WEAPONS[id].qty, WEAPONS[id].sides, WEAPONS[id].flat, WEAPONS[id].maxBand]),
    [[2,10,0,1],[2,8,0,2],[2,8,1,1],[3,6,1,2]]);
  // Closer than its minimum band a weapon still fires, with Disadvantage (user decision); never beyond its maximum.
  assert.ok(inRange({ minBand: 2, maxBand: 4 }, 'Long') && inRange({ minBand: 2, maxBand: 4 }, 'Engagement') && !inRange({ minBand: 0, maxBand: 1 }, 'Standard'));
  assert.ok(tooClose({ minBand: 2, maxBand: 4 }, 'Engagement') && !tooClose({ minBand: 2, maxBand: 4 }, 'Long'));
  // A sheet row picked from the book carries its id and reads its numbers.
  const [row] = shipWeapons({ weapons: [{ id: 'heavy-missile', name: 'Heavy Missile', arc: 'Fore' }] });
  assert.equal(row.damage, '4d8+2'); assert.equal(row.range, 'Long'); assert.ok(row.ready);
});

test('«Añadir nave» crea una nave del libro con su modelo, tamaño y armas, y los jugadores no ven sus números', async () => {
  const { store, current, run } = await table();
  const book = SHIP_CATALOG.find(s => s.tier === 3);
  const result = run('addShip', { ship: { catalogId: book.id, name: 'La Implacable', model: 'destroyer', size: 2, band: 'Long', weapons: ['heavy-missile','pulse','nope'] } });
  const added = current().contacts.find(c => c.id === result.contactId);
  assert.equal(added.name, 'La Implacable');
  assert.equal(added.model, 'destroyer'); assert.equal(added.size, 2); assert.equal(added.band, 'Long');
  assert.equal(added.privateShip.maxHull, book.hull);
  assert.equal(added.privateShip.evasion, book.evasion);
  assert.equal(added.privateShip.mountRating, book.mr);
  assert.equal(added.privateShip.shieldArcs.maxPerArc, book.armor);
  assert.deepEqual(added.privateShip.weapons, ['heavy-missile','pulse']);
  assert.ok(validEncounter(current()));
  const seen = publicEncounter(current()).contacts.find(c => c.id === added.id);
  assert.equal(seen.model, 'destroyer');
  assert.equal(seen.privateShip, undefined);
  // A custom ship takes a standard corvette's numbers and the book's default model.
  const custom = run('addShip', { ship: { name: 'Sin nombre' } });
  const plain = current().contacts.find(c => c.id === custom.contactId);
  assert.equal(plain.model, 'corvette'); assert.equal(plain.privateShip.maxHull, 20);
  // The new ship fires its catalog weapon.
  store.state.tokens.forEach(t => { t.mapId = store.state.activeMapId; });
  const fired = run('enemyFire', { contactId: added.id, weapon: 'heavy-missile', faces: [20] });
  assert.ok(fired.navalOutcome);
  assert.throws(() => run('addShip', { ship: { name: 'x'.repeat(81) } }), /Nombre/);
  // With only a 3D model, the ship takes that model's predefined sheet; '' is an explicit custom ship.
  const added2 = order => { const { contactId } = run('addShip', order); return current().contacts.find(c => c.id === contactId); };
  const kryx = added2({ ship: { name: 'Titán', model: 'kryx' } });
  const heavy = shipById(MODEL_SHEETS.kryx);
  assert.equal(kryx.model, 'kryx'); assert.equal(kryx.privateShip.catalogId, heavy.id);
  assert.equal(kryx.privateShip.maxHull, heavy.hull); assert.equal(kryx.privateShip.mountRating, 3);
  const bare = added2({ ship: { catalogId: '', name: 'Casco suelto', model: 'kryx' } });
  assert.equal(bare.privateShip.catalogId, undefined); assert.equal(bare.privateShip.maxHull, 20);
  // The Keeper chooses the Mount Rating, over the book's.
  const light = added2({ ship: { catalogId: book.id, name: 'Ligera', mountRating: 1 } });
  assert.equal(light.privateShip.mountRating, 1);
  assert.throws(() => run('addShip', { ship: { name: 'Mala', mountRating: 4 } }), /MR/);
  assert.ok(validateCampaign({ ...store.state }) !== false);
});

test('cada modelo 3D tiene una ficha del libro por defecto', () => {
  for (const model of Object.keys(MODEL_TYPES)) {
    const sheet = defaultSheetFor(model);
    assert.ok(sheet, model + ' sin ficha por defecto');
    assert.ok(validMountRating(sheet.mr), model);
  }
  assert.equal(defaultSheetFor('nope'), null);
});

test('el Keeper coloca elementos de escena que solo él mueve y nunca son objetivo', async () => {
  const { store, current, run } = await table();
  for (const prop of Object.keys(PROPS)) run('addProp', { prop, size: 1.5 });
  const props = current().contacts.filter(c => c.kind !== 'ship');
  assert.equal(props.length, Object.keys(PROPS).length + 2); // + the scene's beacon and asteroid belt
  assert.ok(validEncounter(current()));
  const field = props.find(c => c.kind === 'field');
  assert.equal(field.name, 'Campo de asteroides'); assert.equal(field.size, 1.5);
  assert.ok(movableShips(store, current()).includes(field.id));
  store.state.userRole = 'player';
  assert.ok(!movableShips(store, current()).includes(field.id));
  store.state.userRole = 'keeper';
  assert.throws(() => run('addProp', { prop: 'galaxy' }), /desconocido/);
  assert.throws(() => run('enemyFire', { contactId: field.id, weapon: 'pulse' }), /nave enemiga activa/);
  // A prop's size is edited like a ship's.
  run('edit', { contactId: field.id, patch: { size: 2.5 } });
  assert.equal(current().contacts.find(c => c.id === field.id).size, 2.5);
});

test('estrellas, planetas y nebulosas con aspecto, escala libre y todo editable por el Keeper', async () => {
  const { store, current, run } = await table();
  const { contactId } = run('addProp', { prop: 'planet', look: 'gas', size: 3.4, name: 'Kharon' });
  let planet = current().contacts.find(c => c.id === contactId);
  assert.deepEqual([planet.kind, planet.look, planet.size, planet.name], ['planet', 'gas', 3.4, 'Kharon']);
  const machine = run('addProp', { prop: 'planet', look: 'cyber' }).contactId;
  assert.equal(publicEncounter(current()).contacts.find(c=>c.id===machine).look,'cyber');
  run('edit',{contactId,patch:{look:'cyber'}});
  assert.equal(publicEncounter(current()).contacts.find(c=>c.id===contactId).look,'cyber');
  assert.ok(validEncounter(current()));
  const star = run('addProp', { prop: 'star' }).contactId;
  assert.equal(current().contacts.find(c => c.id === star).look, 'yellow'); // a default look
  assert.throws(() => run('addProp', { prop: 'planet', look: 'red' }), /Aspecto/);
  assert.throws(() => run('addProp', { prop: 'nebula', size: 40 }), /Escala/);
  // Everything is editable: type, look and scale (free, not the ship sizes).
  run('edit', { contactId, patch: { look: 'ocean' } });
  run('edit', { contactId, patch: { size: 0.73 } });
  planet = current().contacts.find(c => c.id === contactId);
  assert.deepEqual([planet.look, planet.size], ['ocean', 0.73]);
  run('edit', { contactId, patch: { kind: 'nebula' } });
  planet = current().contacts.find(c => c.id === contactId);
  assert.deepEqual([planet.kind, planet.look], ['nebula', Object.keys(PROP_LOOKS.nebula)[0]]);
  run('edit', { contactId, patch: { kind: 'moon' } });
  assert.equal(current().contacts.find(c => c.id === contactId).look, undefined);
  assert.throws(() => run('edit', { contactId, patch: { kind: 'ship' } }), /desconocido/);
  assert.throws(() => run('edit', { contactId, patch: { size: 0.05 } }), /Escala/);
  // A ship keeps the sheet's sizes.
  assert.throws(() => run('edit', { contactId: 'skarrh', patch: { size: 0.73 } }), /Tamaño/);
  assert.ok(validEncounter(current()));
  const seen = publicEncounter(current()).contacts.find(c => c.id === contactId);
  assert.equal(seen.size, 0.73);
  assert.ok(validateCampaign({ ...store.state }) !== false);
});

test('un elemento bloqueado no se mueve ni se selecciona en el mapa hasta desbloquearlo', async () => {
  const { store, current, run } = await table();
  const { contactId } = run('addProp', { prop: 'nebula' });
  run('edit', { contactId, patch: { pinned: true } });
  assert.equal(current().contacts.find(c => c.id === contactId).pinned, true);
  assert.ok(validEncounter(current()));
  assert.equal(publicEncounter(current()).contacts.find(c => c.id === contactId).pinned, true);
  assert.ok(!movableShips(store, current()).includes(contactId));
  assert.throws(() => performGameAction(flightCommand(store, current(), 'naval', contactId, { x: 1, y: 1, z: 0, yaw: 0 }), store), /bloqueado/);
  // Its sheet (opened from the list) still edits it.
  run('edit', { contactId, patch: { size: 3 } });
  assert.throws(() => run('edit', { contactId: 'skarrh', patch: { pinned: true } }), /Nada que cambiar/);
  run('edit', { contactId, patch: { pinned: false } });
  assert.equal(current().contacts.find(c => c.id === contactId).pinned, undefined);
  assert.ok(movableShips(store, current()).includes(contactId));
});

test('sigilo: la nave queda en la mesa camuflada y moverla cuenta como su Spotlight', async () => {
  const { store, current, run } = await table();
  run('edit', { contactId: 'skarrh', patch: { stealth: true } });
  assert.equal(current().contacts.find(c => c.id === 'skarrh').stealth, true);
  // Undetected: the players do not see it, nor can the crew aim at it.
  assert.equal(publicEncounter(current()).contacts.find(c => c.id === 'skarrh'), undefined);
  assert.throws(() => run('edit', { contactId: 'beacon', patch: { detected: true } }), /Solo una nave en sigilo/);
  run('edit', { contactId: 'skarrh', patch: { detected: true } });
  const seen = publicEncounter(current()).contacts.find(c => c.id === 'skarrh');
  assert.deepEqual([seen.stealth, seen.detected], [true, true]); // detected: seen, still cloaked
  assert.ok(validEncounter(publicEncounter(current())));
  run('edit', { contactId: 'skarrh', patch: { detected: false } });
  assert.equal(publicEncounter(current()).contacts.find(c => c.id === 'skarrh'), undefined);
  run('edit', { contactId: 'skarrh', patch: { detected: true } });
  run('edit', { contactId: 'own', patch: { stealth: true } });
  assert.equal(current().stealth, true);
  assert.ok(validEncounter(current()));
  assert.throws(() => run('edit', { contactId: 'beacon', patch: { stealth: true } }), /Solo una nave/);
  run('edit', { contactId: 'skarrh', patch: { stealth: false } });
  assert.equal(current().contacts.find(c => c.id === 'skarrh').stealth, undefined);
  assert.equal(current().contacts.find(c => c.id === 'skarrh').detected, undefined); // leaving stealth clears detection
  // The Keeper moves an enemy ship: it has acted this round (gold on the round control).
  const map = () => store.getActiveMap();
  assert.ok(!roundRoster(map(), store.state.tokens).entries.find(x => x.contactId === 'skarrh').done);
  const skarrh = current().contacts.find(c => c.id === 'skarrh');
  performGameAction(flightCommand(store, current(), 'naval', 'skarrh', { x: 3, y: 2, z: 0, yaw: 1 }), store);
  assert.ok(roundRoster(map(), store.state.tokens).entries.find(x => x.contactId === 'skarrh').done);
  assert.equal(skarrh.roundSpotlight, undefined); // the stored scene changed, not the old copy
});

test('el cinturón de asteroides es un elemento de escena, también en escenas anteriores', async () => {
  const { store, current, run } = await table();
  assert.ok(current().contacts.some(c => c.kind === 'belt'));
  // A scene from before v2.73: no belt stored, it is shown and stored on the first change.
  const old = store.getActiveMap().naval = structuredClone(current());
  old.contacts = old.contacts.filter(c => c.kind !== 'belt'); delete old.scenery;
  assert.ok(validEncounter(old));
  assert.ok(withScenery(old).contacts.some(c => c.kind === 'belt'));
  assert.ok(publicEncounter(old).contacts.some(c => c.kind === 'belt'));
  assert.ok(movableShips(store, withScenery(old)).includes('belt'));
  run('edit', { contactId: 'belt', patch: { size: 1.6 } });
  assert.equal(current().scenery, 1);
  assert.equal(current().contacts.find(c => c.id === 'belt').size, 1.6);
  // Removed, it stays gone (also for the players).
  run('edit', { contactId: 'belt', patch: { remove: true } });
  assert.ok(!publicEncounter(current()).contacts.some(c => c.kind === 'belt'));
  assert.ok(!withScenery(current()).contacts.some(c => c.kind === 'belt'));
});

test('cada nave aparece en el control de ronda y queda marcada al actuar con ella', async () => {
  const { store, current, run } = await table();
  store.state.tokens.forEach(t => { t.mapId = store.state.activeMapId; t.isPlayer = true; });
  const map = () => store.getActiveMap();
  let roster = roundRoster(map(), store.state.tokens);
  assert.ok(roster.entries.some(x => x.kind === 'own'));
  const ship = roster.entries.find(x => x.kind === 'ship' && x.contactId === 'skarrh');
  assert.ok(ship && !ship.done);
  assert.ok(!roster.entries.some(x => x.contactId === 'beacon')); // scene elements never take part
  const total = roster.total;
  run('enemyCool');
  roster = roundRoster(map(), store.state.tokens);
  assert.ok(roster.entries.find(x => x.contactId === 'skarrh').done);
  assert.equal(roster.total, total);
  assert.equal(publicEncounter(current()).contacts.find(c => c.id === 'skarrh').roundSpotlight, current().contacts[0].roundSpotlight);
  // The Keeper's marks: pending, out, back in.
  run('roundMark', { mark: 'pending' });
  assert.ok(!roundRoster(map(), store.state.tokens).entries.find(x => x.contactId === 'skarrh').done);
  run('roundMark', { mark: 'out' });
  assert.ok(!roundRoster(map(), store.state.tokens).entries.some(x => x.contactId === 'skarrh'));
  assert.equal(roundRoster(map(), store.state.tokens).total, total - 1);
  run('roundMark', { mark: 'in' });
  run('roundMark', { mark: 'acted' });
  assert.throws(() => run('roundMark', { mark: 'nope' }), /inválida/);
  assert.ok(validEncounter(current()));
  // Resetting the round clears this round's marks; resetting the combat clears everything.
  const again = resetRoundState(map(), store.state.maps, store.state.tokens, 'round');
  assert.equal(again.maps.find(m => m.id === map().id).naval.contacts[0].roundSpotlight, undefined);
  run('roundMark', { mark: 'out' });
  const combat = resetRoundState(map(), store.state.maps, store.state.tokens, 'combat');
  assert.equal(combat.maps.find(m => m.id === map().id).naval.contacts[0].roundOut, undefined);
  // A wreck leaves the round.
  run('edit', { patch: { hull: 0 } });
  assert.ok(!roundRoster(map(), store.state.tokens).entries.some(x => x.contactId === 'skarrh'));
});

test('la ficha aplica una nave del libro con su Mount Rating y valida los campos nuevos', () => {
  const ship = shipSheet({ tier: 2, hull: 10, maxHull: 14, shieldArcs: { fore: 4, aft: 4, port: 4, starboard: 4, maxPerArc: 4 } });
  assert.equal(ship.mountRating, 2);
  const book = shipById('core-dreadnought') || SHIP_CATALOG.find(s => s.tier === 4);
  const next = applyCatalog(ship, book.id);
  assert.equal(next.catalogId, book.id); assert.equal(next.hullClass, book.name);
  assert.equal(next.tier, book.tier); assert.equal(next.maxHull, book.hull);
  assert.equal(next.hull, 10); // damage already taken stays
  assert.equal(next.mountRating, 3); assert.equal(next.hardpoints, book.hardpoints);
  assert.equal(next.model, book.model);
  assert.ok(validSheetFields(next));
  assert.ok(validSheetFields({ ...next, weapons: [{ id: 'pulse', name: 'Pulse Cannon', arc: 'Fore', range: 'Engagement', damage: '2d8+1', tags: 'Energy' }],
    modules: [{ id: 'reactive-armor', name: 'Reactive Armor', slots: '1', type: 'Defensive', status: 'Online' }] }));
  assert.ok(!validSheetFields({ ...next, model: 'banana' }));
  assert.ok(!validSheetFields({ ...next, mountRating: 4 }));
  assert.equal(applyCatalog(ship, 'nope').catalogId, '');
});

test('cada tipo de casco y cada elemento de escena tiene modelo 3D (provisional mientras no haya archivo)', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  const looks = Object.entries(PROP_LOOKS).flatMap(([kind, list]) => Object.keys(list).map(look => kind + ':' + look));
  for (const kind of [...Object.keys(MODEL_TYPES), ...Object.keys(PROPS), ...looks]) {
    const model = fleet.contact(kind);
    const size = new Box3().setFromObject(model).getSize(new Vector3());
    assert.ok(size.x > .3 && Number.isFinite(size.x), kind);
    if (MODEL_TYPES[kind]) assert.equal(fleet.key(kind), MODEL_TYPES[kind].build || MODEL_TYPES[kind].fallback);
  }
  // The asteroid is lumpy rock: its vertices are not all at the same distance.
  const rock = fleet.contact('asteroid').children[0].geometry.attributes.position;
  const radii = Array.from({ length: rock.count }, (_, i) => Math.hypot(rock.getX(i), rock.getY(i), rock.getZ(i)));
  assert.ok(Math.max(...radii) - Math.min(...radii) > .3);
  assert.ok(fleet.contact('field').children.length >= 10);
});

test('cada arma se ve en la mesa como lo que es: láser, misiles, plasma o trazadoras', async () => {
  const { weaponFx, WEAPON_FX } = await import('../src/naval/encounter.js');
  const { SHIP_WEAPONS } = await import('../src/naval/shipCatalog.js');
  const fx = name => weaponFx(SHIP_WEAPONS.find(w => w.name === name));
  assert.deepEqual(['Pulse Laser', 'Particle Lance', 'Beam Cannon', 'Light Missile', 'Torpedo Launcher', 'Light Plasma', 'Heavy Plasma Lance', 'Mass Driver', 'Light Railgun'].map(fx),
    ['laser', 'laser', 'laser', 'missile', 'missile', 'plasma', 'plasma', 'kinetic', 'kinetic']);
  assert.ok(SHIP_WEAPONS.every(w => WEAPON_FX.includes(weaponFx(w))));
  // The point where a shot meets a ship's shield bubble (an ellipsoid turned with the ship).
  const T = await import('three');
  const { shellHit } = await import('../src/naval/weaponFx.js');
  const shell = { center: new T.Vector3(10, 0, 0), quaternion: new T.Quaternion(), scale: new T.Vector3(2, 1, 1.3) };
  const front = shellHit(new T.Vector3(0, 0, 0), shell);
  assert.ok(front.at.distanceTo(new T.Vector3(8, 0, 0)) < 1e-6 && front.normal.distanceTo(new T.Vector3(-1, 0, 0)) < 1e-6);
  shell.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2); // turned: the narrow side faces the shot
  assert.ok(Math.abs(shellHit(new T.Vector3(0, 0, 0), shell).at.x - 8.7) < 1e-6);
});

test('el Aurum-Striker tiene modelo propio y conserva la silueta y el escudo de caza', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  assert.equal(MODEL_TYPES.aurum.fallback, 'fighter');
  assert.ok(validModel('aurum'));
  assert.equal(fleet.key('aurum'), 'aurum');
  const model = fleet.contact('aurum');
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  // Slender interceptor: a little longer than the fighter, much longer than wide or tall.
  assert.ok(size.x > 2 && size.x < 3, String(size.x));
  assert.ok(size.x > size.z * 1.5 && size.x > size.y * 4);
  const layers = new Set(model.children.map(part => part.name));
  for (const layer of ['paint', 'alloy', 'glass', 'lamp', 'plume']) assert.ok(layers.has(layer), layer);
});

test('la Krill-Acantis kryllian tiene modelo propio con silueta y escudo de corbeta', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  assert.equal(MODEL_TYPES.krill.fallback, 'corvette');
  assert.equal(fleet.key('krill'), 'krill');
  const model = fleet.contact('krill');
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  // Long segmented hull, about as long as the corvette and freighter miniatures.
  assert.ok(size.x > 3.2 && size.x < 4.5, String(size.x));
  assert.ok(size.x > size.z * 2.5);
  const layers = new Set(model.children.map(part => part.name));
  for (const layer of ['paint', 'alloy', 'glass', 'lamp', 'plume']) assert.ok(layers.has(layer), layer);
});

test('el Predador-V ailurean tiene modelo propio con silueta y escudo de corbeta', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  assert.equal(MODEL_TYPES.predator.fallback, 'corvette');
  assert.ok(validModel('predator'));
  assert.equal(fleet.key('predator'), 'predator');
  const model = fleet.contact('predator');
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  // Fast assault hull with swept wings: corvette length, broad span, low profile.
  assert.ok(size.x > 3 && size.x < 4, String(size.x));
  assert.ok(size.x > size.z * 2 && size.z > size.y * 1.2, `${size.x} ${size.y} ${size.z}`);
  const layers = new Set(model.children.map(part => part.name));
  for (const layer of ['paint', 'alloy', 'glass', 'lamp', 'plume']) assert.ok(layers.has(layer), layer);
});

test('el destructor Solaris-Gloria de la Casa Solari tiene modelo propio con silueta y escudo de corbeta', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  assert.equal(MODEL_TYPES.gloria.fallback, 'corvette');
  assert.ok(validModel('gloria'));
  assert.equal(fleet.key('gloria'), 'gloria');
  const model = fleet.contact('gloria');
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  // Heavy destroyer: the longest miniature, slender, with the cathedral rising above the hull.
  assert.ok(size.x > 4.2 && size.x < 5.2, String(size.x));
  assert.ok(size.x > size.z * 3.5 && size.y > size.z * .8, `${size.x} ${size.y} ${size.z}`);
  const layers = new Set(model.children.map(part => part.name));
  for (const layer of ['paint', 'alloy', 'glass', 'lamp', 'plume']) assert.ok(layers.has(layer), layer);
});

test('el crucero pesado Kryx-Titán de la flota acorazada tiene modelo propio con silueta y escudo de corbeta', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  assert.equal(MODEL_TYPES.kryx.fallback, 'corvette');
  assert.ok(validModel('kryx'));
  assert.equal(fleet.key('kryx'), 'kryx');
  const model = fleet.contact('kryx');
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  // Heavy cruiser: long, broad and deep, the citadel and its masts above the hull.
  assert.ok(size.x > 4.2 && size.x < 5.2, String(size.x));
  assert.ok(size.x > size.z * 3.5 && size.y > size.z * .8, `${size.x} ${size.y} ${size.z}`);
  const layers = new Set(model.children.map(part => part.name));
  for (const layer of ['paint', 'alloy', 'lamp', 'plume']) assert.ok(layers.has(layer), layer);
});

test('la estación Aguja-Celeste tiene modelo propio, cúpula transparente y burbuja de escudo alta', t => {
  const fleet = createShipModels();
  t.after(() => fleet.dispose());
  assert.ok(validModel('celeste'));
  assert.equal(fleet.key('celeste'), 'celeste');
  assert.deepEqual(MODEL_TYPES.celeste.shell, [1.2, 1.7, 1.2]);
  const model = fleet.contact('celeste');
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  // A vertical city: taller than wide, its solar wings within the bubble.
  assert.ok(size.y > size.x * 1.2 && size.y < 2 * 1.7, `${size.x} ${size.y} ${size.z}`);
  assert.ok(size.x < 2 * 1.2 && size.z < 2 * 1.2, `${size.x} ${size.z}`);
  // The dome is drawn see-through, after the city it covers.
  const dome = model.children.find(part => part.name === 'clear');
  assert.ok(dome && dome.material.transparent && dome.material.opacity < .5 && !dome.material.depthWrite);
  assert.equal(dome.renderOrder, 2);
});

test('reserva naval privada por escena, conserva posición, ficha e identificadores',async()=>{
  const {store,current,run}=await table();
  const id=run('addShip',{ship:{name:'Rescate',model:'errante'}}).contactId;
  run('reserve',{contactId:id});
  const saved=structuredClone(current().reserve[0]);
  assert.ok(saved.pose && saved.privateShip);
  assert.ok(!JSON.stringify(publicEncounter(current())).includes('Rescate'));
  assert.ok(validEncounter(current()));
  assert.notEqual(run('addShip',{ship:{name:'Rescate',model:'errante'}}).contactId,id);
  run('deploy',{contactId:id});
  assert.deepEqual(current().contacts.find(c=>c.id===id),saved);
  assert.throws(()=>run('deploy',{contactId:id}));
  assert.throws(()=>run('reserve',{contactId:'own'}));
  for(const c of [...current().contacts])run('reserve',{contactId:c.id});
  assert.equal(current().contacts.length,0);
  assert.ok(validEncounter(current()) && validEncounter(publicEncounter(current())));
  assert.ok(validateCampaign({...store.state})!==false);
  run('deploy',{contactId:id});
  assert.equal(current().contacts.length,1);
});

test('cada modelo de nave real tiene una única opción y una ficha seleccionable',async t=>{
  const {modelOptions}=await import('../src/naval/modelOptions.js');
  const {SHIP_MODELS,visibleModel}=await import('../src/naval/shipCatalog.js');
  const fleet=createShipModels();
  t.after(()=>fleet.dispose());
  const select=document.createElement('select');
  const keys=[...new Set(Object.keys(MODEL_TYPES).map(id=>fleet.key(id)))];
  assert.deepEqual(Object.keys(SHIP_MODELS).sort(),keys.sort());
  for(const id of Object.keys(MODEL_TYPES)){
    const model=visibleModel(id);
    select.innerHTML=modelOptions(id);
    assert.equal(select.value,fleet.key(id));
    assert.deepEqual(Array.from(select.options,o=>o.value).sort(),keys);
    assert.equal(select.selectedOptions.length,1);
    assert.ok(defaultSheetFor(model),model);
  }
});

test('roster naval saneado permite retirar y desplegar solo al Keeper',async()=>{
  const {navalRoster,bindNavalRoster}=await import('../src/naval/roster.js');
  const {sanitizeHTML}=await import('../src/ui.js');
  const {store,current}=await table();
  const panel=document.createElement('div');
  const render=keeper=>{
    panel.innerHTML=sanitizeHTML(navalRoster(store.getActiveMap(),store.state.starship,keeper));
    bindNavalRoster(panel,store,{requestAction:a=>performGameAction(a,store)});
  };
  render(true);
  const metrics=panel.querySelector('[data-contact="skarrh"] .nv-glance');
  assert.ok(metrics.querySelector('svg'));
  assert.equal(metrics.querySelectorAll('.nv-compass > span').length,4);
  assert.match(metrics.textContent,/Hull.*Heat.*Evasion.*MR/s);
  panel.querySelector('[data-contact="skarrh"] [data-fleet="reserve"]').click();
  assert.equal(current().reserve[0].id,'skarrh');
  render(false);
  assert.equal(panel.querySelector('.nv-glance'),null);
  assert.equal(panel.querySelector('[data-contact="skarrh"],[data-fleet="reserve"]'),null);
  render(true);
  panel.querySelector('[data-fleet="deploy"]').click();
  assert.ok(current().contacts.some(c=>c.id==='skarrh'));
});

test('fauna espacial y restos tienen ficha, escala y reserva independientes',async()=>{
  const {current,run}=await table();
  for(const [prop,max] of [['starEater',55],['voidKraken',60],['leviathan',0]]){
    const contactId=run('addProp',{prop}).contactId;
    assert.throws(()=>run('edit',{contactId,patch:{hp:max+1}}));
    if(!max)continue;
    run('edit',{contactId,patch:{hp:max-3,stress:2}});
    assert.equal(publicEncounter(current()).contacts.find(c=>c.id===contactId).hp,undefined);
    run('reserve',{contactId});
    run('deploy',{contactId});
    const c=current().contacts.find(c=>c.id===contactId);
    assert.deepEqual([c.hp,c.stress],[max-3,2]);
    run('edit',{contactId,patch:{kind:'scrap',look:'solar',size:2}});
    assert.equal(current().contacts.find(c=>c.id===contactId).hp,undefined);
  }
  for(const look of ['solar','cargo','debris']){
    const id=run('addProp',{prop:'scrap',look,size:2}).contactId;
    const c=publicEncounter(current()).contacts.find(c=>c.id===id);
    assert.deepEqual([c.look,c.size],[look,2]);
  }
  assert.ok(validEncounter(current()));
});

test('el pecio precursor se despliega y retira como escenografía independiente', async () => {
  const { current, run } = await table();
  const { contactId } = run('addProp', { prop: 'derelict', size: 2 });
  const visible = () => publicEncounter(current()).contacts.find(c => c.id === contactId);
  assert.equal(visible().kind, 'derelict');
  run('reserve', { contactId });
  assert.equal(visible(), undefined);
  run('deploy', { contactId });
  assert.equal(visible().size, 2);
  assert.ok(validEncounter(current()));
});
