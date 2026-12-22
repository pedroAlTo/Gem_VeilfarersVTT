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
      'export function createMap3D(el,pick){el.pick=pick;return {camera(){},update({ship}){el.model=ship.model},dispose(){}}}'};
    return next(url,context);
  }
});
const { mountNavalScreen } = await import('../src/naval/screen.js');
const { createEncounter } = await import('../src/naval/encounter.js');
test('naval roster keeps the prepared weapon and edge when picking a target', async () => {
  const naval=createEncounter([], 'scene');
  const starship={...naval.contacts[0].privateShip,name:'Test ship'};
  const store={state:{starship,tokens:[],userRole:'keeper'},getActiveMap:()=>({id:'scene',naval}),subscribe:()=>()=>{}};
  const calls=[];
  const screen=mountNavalScreen(document.querySelector('main'),store,{async requestAction(action){
    calls.push(action);
    return {navalOutcome:'ok'};
  }});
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
  assert.equal(calls.length,0);
  assert.match(find('.nv-aim').textContent,/Fuera de alcance/);
  find('.nv-map').pick('own');
  assert.equal(calls.length,0);
  naval.contacts.find(c=>c.id==='skarrh').band='Engagement';
  find('.nv-map').pick(null);
  assert.equal(find('.nv-aim'),null);
  find('.nv-sel [data-nav="arm"]').click();
  find('[data-nav="edge"][data-value="advantage"]').click();
  find('.nv-map').pick('own');
  assert.equal(calls.length,0);
  assert.match(find('.nv-aim').textContent,/Vuelve a tocar/);
  find('.nv-map').pick('own');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,1);
  assert.equal(calls[0].order,'enemyFire');
  assert.equal(calls[0].edge,'advantage');
  assert.equal(calls[0].contactId,'skarrh');
  assert.equal(find('.nv-aim'),null);
  screen.dispose();
  assert.equal(find('.nv-sidebar'),null);
});

test('el segundo toque encadena ataque y daño 3D, y deja los dos resultados en el overlay',async t=>{
  const naval=createEncounter([], 'scene');
  naval.contacts[0].band='Engagement';
  const starship={...naval.contacts[0].privateShip,name:'Test ship'};
  const store={state:{starship,tokens:[],userRole:'keeper'},getActiveMap:()=>({id:'scene',naval}),subscribe:()=>()=>{}};
  const calls=[], rolls=[], cards=[];
  window.veilDiceRoller={
    attackToDamagePause:0, rollVisibility:()=> 'keeper',
    roll3D:async groups=>{rolls.push(groups);return groups[0].role==='Damage'?[6,3]:[18];},
    announceRoll:(card,opts)=>cards.push({card,opts})
  };
  const screen=mountNavalScreen(document.querySelector('main'),store,{async requestAction(action){
    calls.push(action);
    if(action.order==='enemyFire')return {
      keeperD20:true,d20:18,hopeVal:18,total:18,navalHit:true,navalOutcome:'Impacto',
      damageThrow:{id:'dmg',weapon:'Pulse',qty:2,sides:6}
    };
    return {navalDamage:{id:'dmg',attacker:'Crimson Skarrh',target:'Test ship',weapon:'Pulse',
      formula:'2d6',sides:6,values:action.faces,breakdown:'(2d6 [6, 3]) ×2 = 18',raw:18,secret:true}};
  }});
  t.after(()=>{screen.dispose();delete window.veilDiceRoller;});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  await tick();
  const find=s=>document.querySelector(s);
  window.dispatchEvent(new CustomEvent('veil:naval-select',{detail:{id:'skarrh'}}));
  find('.nv-sel [data-nav="arm"]').click();
  find('[data-nav="edge"][data-value="normal"]').click();
  find('.nv-map').pick('own');
  assert.equal(calls.length,0);
  find('.nv-map').pick('own');
  await tick();
  assert.deepEqual(rolls.map(r=>r[0].role),['Attack','Damage']);
  assert.deepEqual(rolls[1],[{qty:2,sides:6,role:'Damage',theme:'vfDamage'}]);
  assert.equal(calls[0].damage3D,true);
  assert.equal(calls[0].visibility,'keeper');
  assert.equal(calls[1].order,'rollDamage');
  assert.equal(calls[1].pendingId,'dmg');
  assert.deepEqual(calls[1].faces,[6,3]);
  assert.equal(cards.length,2);
  assert.equal(cards[0].card.outcome,'IMPACTO');
  assert.deepEqual(cards[1].opts,{rolled3D:true,secret:true});
  assert.match(cards[1].card.skill,/Daño → Test ship/);
  assert.equal(cards[1].card.total,18);
  assert.deepEqual(cards[1].card.rolls.map(r=>r.value),[6,3]);
});

test('solo el Keeper edita la nave de la tripulación y el mapa refleja un cambio aislado de modelo',async t=>{
  const naval=createEncounter([], 'scene');
  let refresh;
  const state={starship:{...naval.contacts[0].privateShip,name:'Faro'},tokens:[],userRole:'keeper'};
  const store={state,getActiveMap:()=>({id:'scene',naval}),subscribe(fn){refresh=fn;return ()=>{};}};
  const calls=[];
  const network={async requestAction(action){
    calls.push(action);
    state.starship={...state.starship,...action.patch};
    return {navalOutcome:'ok'};
  }};
  const screen=mountNavalScreen(document.querySelector('main'),store,network);
  t.after(()=>screen.dispose());
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  await tick();
  const find=s=>document.querySelector(s);
  find('.nv-sel.own [data-nav="editing"]').click();
  const model=find('#tab_pane_roster [data-crew-model]');
  assert.equal(model.value,'freighter');
  model.value='predator';
  model.dispatchEvent(new Event('change',{bubbles:true}));
  await tick();
  assert.equal(calls[0].type,'NAVAL_KEEPER');
  assert.equal(calls[0].contactId,'own');
  assert.deepEqual(calls[0].patch,{model:'predator'});
  assert.equal(find('.nv-map').model,'predator');
  for(const key of ['registry','homePort','hullClass']){
    const el=find(`[data-crew-field="${key}"]`);
    el.value='  Prueba ';
    el.dispatchEvent(new Event('change',{bubbles:true}));
    await tick();
    assert.deepEqual(calls.at(-1).patch,{[key]:'Prueba'});
  }
  let tab;
  window.addEventListener('veil:open_sidebar_tab',e=>{tab=e.detail.tab;},{once:true});
  find('[data-nav="fullShip"]').click();
  assert.equal(tab,'ship');
  state.starship={...state.starship,model:'kryx'};
  refresh(state,['starship']);
  assert.equal(find('.nv-map').model,'kryx');
  assert.equal(find('[data-crew-model]').value,'kryx');
  store.sessionRole='player';
  refresh(state,['userRole']);
  assert.equal(find('.nv-sel [data-nav="edit"],[data-crew-model],.nv-sel [data-name],.nv-sel [data-crew-field]'),null);
  assert.match(find('.nv-sel.own').textContent,/Kryx-Titán/);
});

test('regla opcional Daño de sistemas: interruptor del Keeper y elección del sistema en la ventana de daño', async () => {
  document.querySelector('#tab_pane_roster').innerHTML=''; document.querySelector('main').innerHTML='';
  const naval=createEncounter([], 'scene');
  naval.systemDamage=true;
  naval.pending=[{id:'p1',raw:30,arc:'fore',target:'skarrh',source:'own',label:'Disparo',damageType:'kinetic',tags:''}];
  const starship={...naval.contacts[0].privateShip,name:'Test ship'};
  const store={state:{starship,tokens:[],userRole:'keeper'},getActiveMap:()=>({id:'scene',naval}),subscribe:()=>()=>{}};
  const calls=[];
  const screen=mountNavalScreen(document.querySelector('main'),store,{async requestAction(action){calls.push(action);return {navalOutcome:'ok'};}});
  await new Promise(resolve=>setImmediate(resolve));
  const find=s=>document.querySelector(s);
  // Without data the d8 rolls on «Aplicar»; «Datos previos» lets the attacker name the System.
  assert.match(find('.nv-damage').textContent,/d8 al aplicar/);
  assert.equal(document.querySelectorAll('[data-nav="dmgSystem"]').length,7);
  find('[data-nav="dmgSystem"][data-value="Cargo"]').click();
  find('[data-nav="dmgData"]').click();
  assert.match(find('.nv-damage').textContent,/elige la tripulación/);
  find('[data-nav="apply"]').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual([calls.at(-1).order,calls.at(-1).system,calls.at(-1).informed],['applyDamage','Cargo',true]);
  // The own ship's advanced sheet carries the Keeper's switch.
  find('.nv-sel.own [data-nav="editing"]').click();
  const rule=find('[data-nav="systemRule"]');
  assert.match(rule.textContent,/activo/);
  rule.click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual([calls.at(-1).order,calls.at(-1).on],['systemDamage',false]);
  screen.dispose();
});
