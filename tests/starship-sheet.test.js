import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIP_CLASSES, SHIP_SIZES, applyClass, shipEvasion, shipSheet, validSheetFields } from '../src/starshipSheetData.js';

const vagrant = { name: 'USC Vagrant Star', tier: 2, hull: 14, maxHull: 14, heat: 0, heatCap: 10,
  shieldArcs: { fore: 4, aft: 3, port: 4, starboard: 4, maxPerArc: 4 }, systems: {} };

test('la ficha rellena los campos que faltan sin cambiar los que ya existen', () => {
  const sheet = shipSheet(vagrant);
  assert.equal(sheet.name, 'USC Vagrant Star');
  assert.equal(sheet.evasionBase, 12, 'Tier 2 sin Base guardada: la del Corebook');
  assert.equal(sheet.driveMode, 'Cruise');
  assert.deepEqual(sheet.quirks, { positive: ['', ''], negative: ['', ''] });
  assert.equal(Object.keys(sheet.stations).length, 6);
  assert.ok(validSheetFields(sheet));
  assert.equal(shipEvasion(sheet, 2), 14, 'Base + Instinct del piloto');
});

test('aplicar una clase usa la tabla de la ficha y deja lo que se imprime como «—»', () => {
  const corvette = applyClass(vagrant, 'corvette');
  assert.equal(corvette.hullClass, 'Corvette');
  assert.equal(corvette.maxHull, 22);
  assert.equal(corvette.heatCap, 12);
  assert.equal(corvette.evasionBase, 12, 'Corebook: Standard Vessel, Evasion 12');
  assert.equal(corvette.mountRating, 2);
  assert.deepEqual(corvette.shieldArcs, { fore: 4, aft: 3, port: 4, starboard: 4, maxPerArc: 6 });
  const courier = applyClass(vagrant, 'courier');
  assert.equal(courier.hull, 10, 'el Hull actual no supera el nuevo máximo');
  assert.equal(courier.shieldArcs.fore, 3);
  assert.deepEqual([courier.tier, courier.evasionBase, courier.mountRating], [1, 16, 1]);
  const transport = applyClass(vagrant, 'transport');
  assert.equal(transport.heatCap, 10, 'Armed Transport no imprime Heat: se conserva');
  assert.equal(applyClass(vagrant, 'dreadnought').mountRating, 3);
  assert.equal(SHIP_CLASSES.length, 7);
});

test('el Keeper elige el tamaño del token de nave: caza ×0,5 a gigante ×2,5, estándar ×1', () => {
  assert.deepEqual(SHIP_SIZES.map(size => size.value), [.5, 1, 1.5, 2, 2.5]);
  assert.equal(shipSheet(vagrant).size, 1);
  assert.equal(shipSheet({ ...vagrant, size: 2 }).size, 2);
  assert.equal(validSheetFields({ size: 3 }), false);
  assert.equal(SHIP_CLASSES.length, 7);
});

test('la validación rechaza campos de ficha mal formados', () => {
  assert.equal(validSheetFields({ driveMode: 'Warp' }), false);
  assert.equal(validSheetFields({ stations: { helm: 'x' } }), false);
  assert.equal(validSheetFields({ weapons: [{ name: 'x'.repeat(201) }] }), false);
  assert.equal(validSheetFields({ notes: 'x'.repeat(4001) }), false);
  assert.ok(validSheetFields({ weapons: [{ name: 'Light Plasma', damage: '2d10' }], modules: [{ name: 'Workshop', slots: '2' }] }));
});
