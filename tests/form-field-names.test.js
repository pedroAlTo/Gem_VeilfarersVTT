// Form fields the sanitizer keeps (v2.65.3, user report: «Cannot read properties of undefined
// (reading 'trim')» when creating an NPC). DOMPurify drops a name="…" that clobbers a property of
// the form or the document (name="name" would replace form.name), so that field never reached the
// form data: the manual actor lost its name and a new account its call sign.
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<body></body>', { url: 'http://localhost/', pretendToBeVisual: true });
for (const k of ['window', 'document', 'HTMLElement', 'customElements', 'MutationObserver', 'localStorage', 'Event', 'CustomEvent', 'MouseEvent', 'Image', 'FormData', 'Node', 'NodeFilter']) globalThis[k] = dom.window[k];
dom.window.HTMLCanvasElement.prototype.getContext = () => ({});
const { sanitizeHTML } = await import('../src/ui.js');

const files = dir => readdirSync(dir).flatMap(f => { const p = `${dir}/${f}`; return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : []; });

test('every form field name in the templates survives the sanitizer', () => {
  const src = fileURLToPath(new URL('../src', import.meta.url));
  const dropped = [];
  for (const file of files(src)) {
    for (const [, name] of readFileSync(file, 'utf8').matchAll(/\bname="([a-zA-Z_][\w-]*)"/g)) {
      if (!sanitizeHTML(`<form><input name="${name}"></form>`).includes(`name="${name}"`)) dropped.push(`${file.slice(src.length + 1)}: name="${name}"`);
    }
  }
  assert.deepEqual(dropped, [], 'rename these fields (the sanitizer removes them)');
});

test('the manual actor is created with the name typed in the form', async () => {
  const { store } = await import('../src/state.js'); await store.ready;
  const { RosterManager } = await import('../src/rosterManager.js');
  store.update({ userRole: 'keeper' });
  const roster = new RosterManager(document.createElement('div'));
  roster.openDeployModal();
  const form = document.querySelector('#manual_actor');
  form.querySelector('[name="actor_name"]').value = 'Oficial Reyes';
  form.querySelector('#manual_kind').value = 'npc';
  const before = store.state.tokens.length;
  form.dispatchEvent(new window.Event('submit', { cancelable: true }));
  assert.equal(document.querySelector('.dossier-error')?.textContent || '', '', 'no error');
  assert.equal(store.state.tokens.length, before + 1);
  assert.equal(store.state.tokens.at(-1).name, 'Oficial Reyes');
  document.querySelectorAll('.dossier-backdrop, .veil-modal-backdrop').forEach(n => n.remove());
});
