import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SUMMARIES } from '../src/cardSummaries.js';
import { keeperScreenHTML } from '../src/keeperScreen.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = path => JSON.parse(read(path));

test('Tier DC: las fichas del VTT dicen lo mismo que los libros', () => {
  const powers = json('src/creator/data/powers.json');
  for (const name of ['Drone Whisper', 'System Jackknife']) {
    assert.match(powers.find(p => p.n === name).txt, /Tier DC/);
    assert.match(SUMMARIES[name], /Tier DC/);
  }
  assert.match(json('src/weaponGlossary.json').biometric.rule, /weapon's Tier DC/);
  const gear = read('src/creator/data/humanInheritance.json');
  assert.match(gear, /Sensor systems must beat its Tier DC \(20\)/);
  assert.match(gear, /bypass check against its Tier DC \(20\)/);
});

test('Tier DC: no queda la escala antigua en fichas, cartas ni en Hearts in the Void', () => {
  for (const path of ['src/creator/data/powers.json', 'src/cardSummaries.js', 'scripts/domain-card-text/tech.mjs',
    'public/campaigns/hearts-in-the-void.json', 'System/VeilFarers_Hearts_in_the_Void_12_7_FULL_SOURCE.md'])
    assert.doesNotMatch(read(path), /DC 10 for civilian|DC 10 civil|10\/15\/20 -Simple|Knowledge DC 10\/15\/20|DC 10 simple/, path);
});

test('Tier DC: la Pantalla del Keeper la lleva en los dos idiomas', () => {
  for (const lang of ['es', 'en']) assert.match(keeperScreenHTML(lang), /Tier DC<\/b>.*Tier 1 DC 10 · 2 DC 15 · 3 DC 20 · 4 DC 25 · 5 DC 30/);
});
