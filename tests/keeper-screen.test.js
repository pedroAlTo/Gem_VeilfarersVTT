import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<body></body>', { url: 'http://localhost/' });
for (const key of ['window', 'document', 'localStorage', 'CustomEvent', 'HTMLElement', 'Node', 'Event', 'KeyboardEvent', 'MutationObserver', 'requestAnimationFrame']) {
  if (dom.window[key] !== undefined) globalThis[key] = dom.window[key];
}
globalThis.requestAnimationFrame ||= callback => setTimeout(callback, 0);
const { openHelp } = await import('../src/help.js');
const { keeperScreenHTML } = await import('../src/keeperScreen.js');
const { CONDITIONS } = await import('../src/conditions.js');
after(() => dom.window.close());

test('the help has a Keeper screen tab with the quick reference of the Corebook 12.7', () => {
  const modal = openHelp();
  const tab = modal.querySelector('[data-help-tab="screen"]');
  assert.ok(tab, 'the tab exists');
  const panel = modal.querySelector('[data-help-panel="screen"]');
  assert.equal(panel.hidden, true, 'closed until chosen');
  tab.click();
  assert.equal(panel.hidden, false);
  assert.equal(modal.querySelector('[data-help-panel="guide"]').hidden, true);
  assert.equal(tab.getAttribute('aria-pressed'), 'true');
  const text = panel.textContent;
  for (const fact of ['Nearly Impossible', '1d4+2', 'Blaze of Glory', 'Overwhelmed', 'Long Bruise', 'Tend Wounds', 'Bear Down', 'Suppress']) assert.ok(text.includes(fact), fact);
  assert.equal(panel.querySelectorAll('[data-screen-conditions] tbody tr').length, CONDITIONS.length);
  assert.equal(CONDITIONS.length, 18);
  assert.match(modal.querySelector('.help-version').textContent, /Corebook 12\.7/);
  modal.remove();
});

test('the Keeper screen is written in both languages and every DC of the book is listed', () => {
  const es = keeperScreenHTML('es'), en = keeperScreenHTML('en');
  assert.match(es, /Dificultades/); assert.match(en, /Difficulty/);
  for (const dc of ['Routine', 'Easy', 'Challenging', 'Difficult', 'Extreme', 'Nearly Impossible']) { assert.match(es, new RegExp(dc)); assert.match(en, new RegExp(dc)); }
  // The same number of cards in both languages.
  assert.equal(es.match(/<article/g).length, en.match(/<article/g).length);
});

test('the Keeper screen is free of mojibake', () => {
  const source = readFileSync(new URL('../src/keeperScreen.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /Ã[¡©­³º±]|â€/);
});
