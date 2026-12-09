import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createActor } from '../src/actors.js';
import { SHIP_CATALOG, SHIP_WEAPONS, MODEL_TYPES, mountRatingFor, familiesFor, shipById, validModel } from '../src/naval/shipCatalog.js';
import { WEAPONS, createEncounter, createShipContact, createPropContact, publicEncounter, validEncounter, inRange, shipWeapons, PROPS } from '../src/naval/encounter.js';
import { roundRoster, resetRoundState } from '../src/roundTracker.js';
import { applyCatalog, shipSheet, validSheetFields } from '../src/starshipSheetData.js';
import { movableShips } from '../src/naval/flight.js';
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
  // A weapon with a minimum band cannot fire closer than it.
  assert.ok(inRange({ minBand: 2, maxBand: 4 }, 'Long') && !inRange({ minBand: 2, maxBand: 4 }, 'Engagement'));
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
  assert.equal(plain.model, 'corvette'); assert.equal(plain.privateShip.maxHull, 22);
  // The new ship fires its catalog weapon.
  store.state.tokens.forEach(t => { t.mapId = store.state.activeMapId; });
  const fired = run('enemyFire', { contactId: added.id, weapon: 'heavy-missile', faces: [20] });
  assert.ok(fired.navalOutcome);
  assert.throws(() => run('addShip', { ship: { name: 'x'.repeat(81) } }), /Nombre/);
  assert.ok(validateCampaign({ ...store.state }) !== false);
});

test('el Keeper coloca elementos de escena que solo él mueve y nunca son objetivo', async () => {
  const { store, current, run } = await table();
  for (const prop of Object.keys(PROPS)) run('addProp', { prop, size: 1.5 });
  const props = current().contacts.filter(c => c.kind !== 'ship');
  assert.equal(props.length, Object.keys(PROPS).length + 1); // + the scene's beacon
  assert.ok(validEncounter(current()));
  const field = props.find(c => c.kind === 'field');
  assert.equal(field.name, 'Campo de asteroides'); assert.equal(field.size, 1.5);
  assert.ok(movableShips(store, current()).includes(field.id));
  store.state.userRole = 'player';
  assert.ok(!movableShips(store, current()).includes(field.id));
  store.state.userRole = 'keeper';
  assert.throws(() => run('addProp', { prop: 'planet' }), /desconocido/);
  assert.throws(() => run('enemyFire', { contactId: field.id, weapon: 'pulse' }), /nave enemiga activa/);
  // A prop's size is edited like a ship's.
  run('edit', { contactId: field.id, patch: { size: 2.5 } });
  assert.equal(current().contacts.find(c => c.id === field.id).size, 2.5);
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
  for (const kind of [...Object.keys(MODEL_TYPES), ...Object.keys(PROPS)]) {
    const model = fleet.contact(kind);
    const size = new Box3().setFromObject(model).getSize(new Vector3());
    assert.ok(size.x > .3 && Number.isFinite(size.x), kind);
    if (MODEL_TYPES[kind]) assert.equal(fleet.key(kind), MODEL_TYPES[kind].fallback);
  }
  // The asteroid is lumpy rock: its vertices are not all at the same distance.
  const rock = fleet.contact('asteroid').children[0].geometry.attributes.position;
  const radii = Array.from({ length: rock.count }, (_, i) => Math.hypot(rock.getX(i), rock.getY(i), rock.getZ(i)));
  assert.ok(Math.max(...radii) - Math.min(...radii) > .3);
  assert.ok(fleet.contact('field').children.length >= 10);
});
