import { registerHooks } from 'node:module';
import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import test from 'node:test';

const dom = new JSDOM('<div id="tab_pane_roster"></div><main></main>', { url: 'http://localhost/' });
for (const k of ['window','document','HTMLElement','customElements','MutationObserver','localStorage','Event','CustomEvent','MouseEvent','Image','FormData','Node','NodeFilter']) globalThis[k]=dom.window[k];
registerHooks({
  load(url,context,next){
    if(url.endsWith('.css'))return {format:'module',source:'',shortCircuit:true};
    if(url.endsWith('/naval/map3d.js'))return {format:'module',shortCircuit:true,source:
      'export function createMap3D(el,pick){el.pick=pick;return {camera(){},update(){},dispose(){}}}'};
    return next(url,context);
  }
});
const { mountNavalScreen } = await import('../src/naval/screen.js');
const { createEncounter } = await import('../src/naval/encounter.js');
test('naval roster keeps the prepared weapon and edge when picking a target', async () => {
  const naval=createEncounter([], 'scene');
  const starship={...naval.contacts[0].privateShip,name:'Test ship'};
  const store={state:{starship,tokens:[],userRole:'keeper'},getActiveMap:()=>({id:'scene',naval}),subscribe:()=>()=>{}};
  const screen=mountNavalScreen(document.querySelector('main'),store,{});
  await new Promise(resolve=>setImmediate(resolve));
  const find=s=>document.querySelector(s);
  assert.ok(find('#tab_pane_roster .nv-sel.own'));
  assert.equal(find('main .nv-sel'),null);
  window.dispatchEvent(new CustomEvent('veil:naval-select',{detail:{id:'skarrh'}}));
  const weapon=find('.nv-sel [data-nav="arm"]');
  weapon.click();
  find('[data-nav="edge"][data-value="advantage"]').click();
  find('.nv-map').pick('own');
  assert.equal(find('.nv-sel [data-nav="arm"][aria-pressed="true"]').dataset.value,weapon.dataset.value);
  assert.ok(find('[data-value="advantage"][aria-pressed="true"]'));
  assert.equal(find('.nv-ring'),null);
  screen.dispose();
  assert.equal(find('.nv-sidebar'),null);
});
