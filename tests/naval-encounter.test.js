import { flightCommand, movableShips } from '../src/naval/flight.js';
import { flightPoses, bandBetween } from '../src/naval/formation.js';
import { newCombatState, newContact, publicCombatView } from '../src/spaceCombatState.js';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createActor } from '../src/actors.js';
import { BANDS, WEAPONS, createEncounter, crewEvasion, inRange, publicEncounter, shipWeapons, validEncounter, sideOf } from '../src/naval/encounter.js';
import { layoutEncounter, headingYaw, boundaries } from '../src/naval/layout.js';
import { resolveNavalAction } from '../src/naval/actions.js';
import { nextSpotlightRound } from '../src/combatState.js';

const dom = new JSDOM('<body></body>', { url: 'http://localhost' });
for (const key of ['window','document','HTMLElement','customElements','MutationObserver','localStorage','Event','CustomEvent','FormData']) globalThis[key] = dom.window[key];
const { store: singleton } = await import('../src/state.js');
const { performGameAction } = await import('../src/gameActions.js');
const { NetworkManager } = await import('../src/networkManager.js');
const { validateCampaign } = await import('../src/validation.js');
await singleton.ready;
const fresh = structuredClone(singleton.state);
after(() => dom.window.close());

test('Veil-Sight tira 2d8 con Instinct y sin MR, atraviesa escudos y cobra los recursos una vez',async()=>{
  const {store,current,run}=await table();
  const id=current().crew.sensors;
  const actor=()=>store.state.tokens.find(x=>x.id===id);
  store.updateToken(id,{characterClass:'Mystic',path:'Awakened',hope:2,traits:{...actor().traits,instinct:2}});
  const shot=run('class',{station:'sensors',power:'neural',damage3D:true});
  assert.equal(shot.damageThrow.qty,2);
  assert.equal(shot.damageThrow.sides,8);
  assert.ok(validEncounter(current()));
  const {navalDamage}=run('rollDamage',{station:'sensors',pendingId:shot.damageThrow.id,faces:[4,4]});
  assert.equal(navalDamage.raw,10);
  run('applyDamage',{pendingId:navalDamage.id});
  const target=current().contacts[0].privateShip;
  assert.equal(target.hull,17);
  assert.equal(target.shieldArcs.fore,6);
  assert.deepEqual([actor().stress.current,actor().hope],[1,1]);
  assert.throws(()=>run('class',{station:'sensors',power:'restore',system:'Weapons'}),/dañado/);
  assert.equal(actor().hope,1);
  nextSpotlightRound(store);
  store.state.starship.systems.Weapons=1;
  run('class',{station:'sensors',power:'restore',system:'Weapons'});
  assert.equal(store.state.starship.systems.Weapons,2);
  assert.deepEqual([actor().stress.current,actor().hope],[2,0]);
  assert.throws(()=>run('class',{station:'sensors',power:'neural'}),/Hope/);
});

test('Thread the Needle niega el arco al enemigo y respeta torretas, la cobertura caduca',async()=>{
  const {store,current,run}=await table();
  store.updateToken(current().crew.pilot,{characterClass:'Pilot',hope:2});
  store.updateToken(current().crew.sensors,{characterClass:'Explorer'});
  current().pose={x:0,y:0,z:0,yaw:0};
  current().contacts[0].pose={x:5,y:0,z:0,yaw:Math.PI};
  const ev=()=>crewEvasion(store.state.starship,current(),store.state.tokens);
  const base=ev();
  run('class',{station:'sensors',power:'cover'});
  run('class',{station:'pilot'});
  assert.equal(ev(),base+2);
  assert.equal(publicEncounter(current()).thread.denied,'fore');
  assert.equal(publicEncounter(current()).cover,true);
  assert.throws(()=>run('enemyFire',{weapon:'missile',faces:[10]}),/arco/);
  run('enemyFire',{weapon:'pulse',faces:[10]});
  nextSpotlightRound(store);
  assert.equal(ev(),base);
  assert.equal(current().thread,undefined);
  run('enemyFire',{weapon:'missile',faces:[10]});
  run('class',{station:'pilot',greater:true,arc:'port'});
  const attack=()=>run('fire',{station:'gunner',weapon:0,faces:[12,12]});
  attack();
  assert.equal(current().pending.at(-1).arc,'port');
  assert.equal(current().pending.at(-1).pierceRegen,true);
  attack();
  assert.equal(current().pending.at(-1).pierceRegen,undefined);
  assert.ok(validEncounter(current()));
});

test('Overclock reserva una sola repetición para la montura seleccionada',async()=>{
  const {store,current,run}=await table();
  store.updateToken(current().crew.engineer,{characterClass:'Engineer'});
  store.state.starship.weapons=[{id:'mass-driver',arc:'Turret'},{id:'slug',arc:'Turret'}];
  assert.throws(()=>run('class',{station:'engineer',system:'Weapons',mount:0}),/Heavy/);
  run('class',{station:'engineer',system:'Weapons',mount:1});
  assert.equal(publicEncounter(current()).repeatMount,1);
  assert.ok(validEncounter(current()));
  const attack=()=>run('fire',{station:'gunner',weapon:1,faces:[2,3]});
  assert.equal(attack().repeatMount,1);
  assert.equal(attack().repeatMount,undefined);
  nextSpotlightRound(store);
  assert.equal(store.state.starship.systems.Weapons,2);
});


test('tamaño por Mount Rating, cancelación de ventaja y arcos por instalación',async()=>{
  const {store,current,run,command}=await table();
  const enemy=()=>current().contacts[0];
  current().pose={x:0,y:0,z:0,yaw:0};
  enemy().pose={x:5,y:0,z:0,yaw:Math.PI};
  // Capital ×3 at a Small ×1: two steps, −2 and Disadvantage.
  enemy().privateShip.mountRating=3;
  store.state.starship.mountRating=1;
  const fire=opts=>run('enemyFire',{weapon:'pulse',...opts});
  const down=fire({faces:[16,4]});
  assert.equal(down.total,10);
  assert.match(current().note,/Desventaja: MR 3 contra MR 1/);
  fire({faces:[20,5]});
  assert.equal(current().pending.at(-1).raw,51);
  assert.equal(down.disadvVal,4);
  assert.equal(fire({edge:'advantage',faces:[16]}).total,14);
  // One step (×2 at ×1): only −2. Equal: nothing. The Tier no longer decides it.
  enemy().privateShip.mountRating=2; enemy().privateShip.tier=4;
  assert.equal(fire({faces:[16]}).total,14);
  enemy().privateShip.mountRating=1;
  assert.equal(fire({faces:[16]}).total,16);
  enemy().privateShip.tier=2;
  enemy().privateShip.weapons=['pulse','pulse','spinal-weapon'];
  run('edit',{patch:{mount:{index:0,arc:'Port'}}});
  assert.throws(()=>fire({mount:0,faces:[16]}),/arco/);
  assert.equal(fire({mount:1,faces:[16]}).total,16);
  assert.throws(()=>run('edit',{patch:{mount:{index:2,arc:'Turret'}}}),/proa/);
  store.state.starship.mountRating=3;
  const view=publicEncounter(current()).contacts[0];
  assert.equal(view.tier,2);
  assert.equal(view.mr,1);
  assert.equal(view.privateShip,undefined);
  let seen;
  resolveNavalAction(store,command('fire',{station:'gunner',weapon:0}),act=>{seen=act.options;return {total:5}},()=>4);
  assert.equal(seen.customMod,-2);
  assert.equal(seen.hasDisadvantage,true);
});

test('la Corvette admite una montura de 2W de Rust & Steel, sin otra adicional',async()=>{
  const {run,current}=await table();
  const add=weapons=>run('addShip',{ship:{catalogId:'core-corvette',weapons}});
  assert.throws(()=>add(['twin-autocannon','pulse']),/hardpoints/);
  add(['twin-autocannon']);
  assert.deepEqual(current().contacts.at(-1).privateShip.weapons,['twin-autocannon']);
});

test('la versión intermedia de Hull se actualiza una vez conservando umbrales personalizados',async()=>{
  const {upgradeHull}=await import('../src/naval/migrateHull.js');
  const ship={catalogId:'core-corvette',hull:9,maxHull:17,major:7,severe:15};
  upgradeHull(ship);
  assert.deepEqual([ship.hull,ship.maxHull,ship.major,ship.severe],[11,20,7,15]);
  ship.maxHull=17;
  upgradeHull(ship);
  assert.equal(ship.maxHull,17);
});


test('una campaña antigua migra una sola vez, respetando reservas, ceros y máximos personalizados', async () => {
  const {store,current,run} = await table();
  run('addShip',{ship:{catalogId:'core-frigate',name:'Reserva'}});
  const n = current();
  n.reserve = [n.contacts.pop()];
  const legacy = (s,hull,maxHull) => {
    delete s.major;
    delete s.severe;
    Object.assign(s,{hull,maxHull});
  };
  legacy(store.state.starship,7,14);
  legacy(n.contacts[0].privateShip,0,22);
  legacy(n.reserve[0].privateShip,9,38);
  const old=store.serializeCampaign();
  const next=store.normalizeCampaign(old);
  const after=next.maps.find(m=>m.id===next.activeMapId).naval;
  const stats=s=>[s.hull,s.maxHull,s.major,s.severe];
  assert.deepEqual(stats(next.starship),[7,13,5,10]);
  assert.deepEqual(stats(after.contacts[0].privateShip),[0,20,6,12]);
  assert.deepEqual(stats(after.reserve[0].privateShip),[9,38,8,16]);
  assert.equal(old.starship.maxHull,14);
  assert.deepEqual(store.normalizeCampaign(next).starship,next.starship);
  next.starship.severe=next.starship.major;
  assert.throws(()=>store.normalizeCampaign(next));
});

test('el Keeper cambia umbrales de un contacto sin exponer los valores',async()=>{
  const {current,run}=await table();
  run('edit',{patch:{major:7,severe:13}});
  const s=current().contacts[0].privateShip;
  assert.deepEqual([s.major,s.severe],[7,13]);
  assert.doesNotMatch(JSON.stringify(publicEncounter(current())),/"major"|"severe"/);
  assert.throws(()=>run('edit',{patch:{major:13}}),/Umbrales/);
});

test('Artillería usa el rasgo y la Experiencia del PJ activo y cobra Hope solo por la invocación',async()=>{
  const {store,current,run}=await table();
  const id=current().crew.gunner;
  const pc=()=>store.state.tokens.find(x=>x.id===id);
  store.updateToken(id,{traits:{...pc().traits,knowledge:4,finesse:1},path:'Awakened',hope:1,
    sheetFields:{a_exp_0:'As orbital',a_exp_0_bonus:'+3',s_exp_1:'Veterano',s_exp_1_bonus:'+5'}});
  const fire=opts=>run('fire',{station:'gunner',weapon:1,faces:[3,5],...opts});
  assert.throws(()=>fire({trait:'strength'}),/Knowledge/);
  assert.throws(()=>fire({experienceKey:'s_exp_1'}),/Experiencia/);
  assert.equal(current().revision,0);
  assert.equal(fire({experienceMod:10}).total,9);
  const shot=fire({trait:'knowledge',experienceKey:'a_exp_0',experienceMod:10});
  assert.equal(shot.total,15);
  assert.equal(shot.experienceLabel,'As orbital');
  assert.equal(shot.experienceMod,3);
  assert.equal(shot.dc,undefined);
  assert.equal(pc().hope,0);
  assert.throws(()=>fire({experienceKey:'a_exp_0'}),/Hope/);
  assert.equal(current().pending.length,1);
  store.updateToken(id,{path:'Sleeping',effort:0});
  assert.equal(fire({experienceKey:'s_exp_1'}).total,14);
  assert.equal(pc().effort,0);
});

test('Read the Enemy se invoca por objetivo, conserva la lectura al gastar Lock y caduca en el siguiente Spotlight del Scholar',async()=>{
  const {store,current,run}=await table();
  store.updateToken(current().crew.sensors,{characterClass:'Scholar'});
  run('class',{station:'sensors'});
  assert.equal(publicEncounter(current()).reading.id,'skarrh');
  const publicView=publicEncounter(current());
  assert.equal(publicView.contacts.find(c=>c.id==='skarrh').privateShip,undefined);
  assert.ok(validEncounter(publicView));
  const hidden=structuredClone(current());
  hidden.contacts[0].hidden=true;
  assert.equal(publicEncounter(hidden).reading,undefined);
  const move=run('act',{station:'pilot',move:'flank',useReading:true,faces:[1,3,4]});
  assert.equal(move.advVal,4);
  current().contacts[0].locked=true;
  const shoot=useReading=>run('fire',{station:'gunner',weapon:1,useReading,faces:[4,6,3]});
  assert.equal(shoot(true).advVal,3);
  assert.equal(current().contacts[0].locked,false);
  assert.equal(shoot(false).advVal,0);
  assert.equal(shoot(true).advVal,3);
  nextSpotlightRound(store);
  run('sensorLock',{station:'sensors',faces:[2,3]});
  assert.equal(current().reading,undefined);
  assert.throws(()=>shoot(true),/lectura/);
});

test('Fire Discipline reduce los Slots efectivos y aplica Proficiency antes de MR solo al primer impacto que llega al casco',async()=>{
  const {store,current,run}=await table();
  store.updateToken(current().crew.engineer,{characterClass:'Soldier',proficiency:3});
  store.state.starship.mountRating=2;
  run('class',{station:'engineer'});
  const shoot=()=>run('fire',{station:'gunner',weapon:1,faces:[9,10]}).navalDamage.id;
  const ship=()=>current().contacts[0].privateShip;
  const a=shoot(),b=shoot(),c=shoot();
  assert.ok(validEncounter(current()));
  run('applyDamage',{pendingId:a,raw:4});
  assert.deepEqual([ship().shieldArcs.fore,ship().hull],[2,20]);
  assert.equal(current().disciplineRound,undefined);
  run('applyDamage',{pendingId:b,raw:6});
  assert.deepEqual([ship().shieldArcs.fore,ship().hull],[2,17]);
  assert.equal(current().pending[0].fireBonus,undefined);
  run('applyDamage',{pendingId:c,raw:6});
  assert.equal(ship().hull,15);
  nextSpotlightRound(store);
  assert.ok(current().discipline);
  run('cool',{station:'engineer'});
  assert.equal(current().discipline,undefined);
});

test('Breach and Board se reserva tras un fallo y sube una banda antes del blindaje al acertar',async()=>{
  const {store,current,run}=await table();
  store.updateToken(current().crew.pilot,{characterClass:'Vanguard'});
  current().contacts[0].privateShip.tier=4;
  run('class',{station:'pilot',power:'strike'});
  assert.throws(()=>run('class',{station:'pilot',power:'strike'}),/pendiente/);
  const shoot=faces=>run('fire',{station:'gunner',weapon:1,faces});
  assert.equal(shoot([1,2]).navalHit,false);
  assert.ok(current().breach);
  const a=shoot([9,10]).navalDamage.id;
  assert.equal(current().breach,undefined);
  const b=shoot([9,10]).navalDamage.id;
  run('applyDamage',{pendingId:a,raw:7});
  assert.equal(current().contacts[0].privateShip.hull,19);
  run('applyDamage',{pendingId:b,raw:1});
  assert.equal(current().contacts[0].privateShip.hull,19);
});

test('Take the Bridge solo desde Capitán, marca el coste y alivia una vez a los PJ de los puestos',async()=>{
  const {store,current,run}=await table();
  const captain=current().crew.pilot;
  store.updateToken(captain,{characterClass:'Diplomat'});
  assert.throws(()=>run('class',{station:'pilot',power:'steady'}),/Capitán/);
  current().crew.pilot='';
  current().crew.captain=captain;
  for (const pc of store.state.tokens)store.updateToken(pc.id,{stress:{current:2,max:6}});
  run('class',{station:'captain',power:'steady'});
  assert.deepEqual(store.state.tokens.map(t=>t.stress.current),[2,1,1,1]);
});

async function table() {
  const store = new singleton.constructor();
  await store.ready;
  store.state = structuredClone(fresh);
  store.state.userRole = 'keeper';
  store.saveToStorage = () => {};
  const id = store.state.activeMapId;
  const names = ['Maren','Saber','Vell','Tovel'];
  const tokens = names.map(name => createActor({ name, ownerId: name, controllerIds: [name] }, id));
  tokens[0].traits.instinct = 2;
  store.state.tokens = tokens;
  store.getActiveMap().naval = createEncounter(tokens, id, tokens[0].id);
  const current = () => store.getActiveMap().naval;
  const command = (order, options = {}) => {
    const { round, revision, crew } = current();
    return { type: options.station ? 'NAVAL_STATION' : 'NAVAL_KEEPER', actorId: crew[options.station],
      mapId: id, round, revision, order, contactId: 'skarrh', arc: 'fore', ...options };
  };
  const run = (order, options) => performGameAction(command(order,options),store);
  return {store, tokens, id, current, command, run};
}

test('alcances navales en el mapa y la autoridad: 100 m, 5, 50, 500 y 5.000 km incluida la altura',async()=>{
  const {store,current,run}=await table();
  const {weaponCards}=await import('../src/naval/stationCards.js');
  const ids=['boarding-torpedo','plasma','slug','light-railgun','missile-pod','kurogane-m90'];
  store.state.starship.weapons=ids.map(id=>({id,arc:'Turret'}));
  const probe=(x,z=0)=>{
    const n=current(), contact=n.contacts[0];
    n.pose={x:0,y:0,z:0,yaw:0};
    contact.pose={x,y:0,z,yaw:0};
    contact.locked=true;
    return weaponCards({role:'gunner',ship:store.state.starship,contact,n}).filter(c=>c.ready).map(c=>ids[c.play.weapon]);
  };
  // Closer than a weapon's minimum band it fires with Disadvantage (user decision); farther than its maximum, never.
  assert.deepEqual(probe(2.6),ids);
  const close=weaponCards({role:'gunner',ship:store.state.starship,contact:current().contacts[0],n:current()})[1].check;
  assert.equal(close.close,true); assert.equal(close.disadvantage,true);
  assert.equal(weaponCards({role:'gunner',ship:store.state.starship,contact:current().contacts[0],n:current()})[0].check.disadvantage,false);
  assert.ok(run('fire',{station:'gunner',weapon:0,faces:[5,5]}).navalHit);
  assert.deepEqual(probe(2.60001),['plasma','slug','light-railgun','missile-pod','kurogane-m90']);
  assert.deepEqual(probe(6.2),['plasma','slug','light-railgun','missile-pod','kurogane-m90']);
  assert.deepEqual(probe(6.2,.1),['slug','light-railgun','missile-pod']);
  assert.deepEqual(probe(10),['slug','light-railgun','missile-pod']);
  assert.deepEqual(probe(10.01),['light-railgun','missile-pod']);
  assert.deepEqual(probe(14.2),['light-railgun','missile-pod']);
  assert.deepEqual(probe(14.21),['missile-pod']);
  assert.deepEqual(probe(18),['missile-pod']);
  assert.deepEqual(probe(18,.01),[]);
  assert.throws(()=>run('fire',{station:'gunner',weapon:4,faces:[4,4]}),/alcance/);
  assert.throws(()=>run('act',{station:'sensors',faces:[4,4]}),/alcance/);
  assert.equal(current().pending.length,1);
});

test('sin Artillero sentado, el puesto que dispara también fija el Sensor Lock',async()=>{
  const {current,run}=await table();
  const target=()=>current().contacts[0];
  target().band='Extreme';
  assert.throws(()=>run('sensorLock',{station:'pilot',faces:[6,6]}),/Sensores o Artillería/);
  current().crew.gunner='';current().crew.gunner2='';
  run('sensorLock',{station:'pilot',faces:[6,6]});
  assert.ok(target().locked);
});

test('Extreme requiere guía y Sensor Lock de la propia nave, con desventaja para Long-Range',async()=>{
  const {store,current,run}=await table();
  const {weaponCards}=await import('../src/naval/stationCards.js');
  store.state.starship.weapons=[{id:'capital-missile'},{id:'light-railgun'},{id:'light-railgun',tags:'Guided'}];
  const target=()=>current().contacts[0];
  target().band='Extreme';
  const cards=()=>weaponCards({role:'gunner',n:current(),ship:store.state.starship,contact:target()});
  assert.equal(cards()[0].needsLock,true);
  assert.throws(()=>run('fire',{station:'gunner',weapon:0,faces:[9,9]}),/Sensor Lock/);
  const lock=run('sensorLock',{station:'gunner',faces:[4,4]});
  // The DC is the target's Tier, not the band: the Tier 2 Skarrh is DC 15 at Extreme too.
  assert.equal(lock.dc,15);
  assert.ok(target().locked);
  assert.deepEqual(cards().map(c=>c.ready),[true,false,true]);
  assert.throws(()=>run('fire',{station:'gunner',weapon:1}),/guiada/);
  const shot=run('fire',{station:'gunner',weapon:2,faces:[9,10,5]});
  assert.equal(shot.advVal,0);
  assert.equal(shot.disadvVal,0);
  assert.equal(target().locked,false);
  assert.equal(cards()[0].ready,false);
  run('act',{station:'sensors',faces:[8,8]});
  const guided=run('fire',{station:'gunner',weapon:0,faces:[9,10,5]});
  assert.equal(guided.advVal,5);
  assert.equal(target().locked,false);
  const contactId=run('addProp',{prop:'voidKraken'}).contactId;
  assert.throws(()=>run('act',{station:'sensors',contactId,faces:[8,8]}),/nave activa/);
});

test('el Keeper mide entre sus dos naves y no usa la fijación de la tripulación',async()=>{
  const {current,run}=await table();
  const {keeperCards}=await import('../src/naval/stationCards.js');
  const targetId=run('addFighter',{}).contactId;
  const source=()=>current().contacts.find(c=>c.id==='skarrh');
  const target=()=>current().contacts.find(c=>c.id===targetId);
  source().privateShip.weapons=['missile-pod'];
  source().pose={x:0,y:0,z:0,yaw:0};
  target().pose={x:15,y:0,z:1,yaw:0};
  target().locked=true;
  const card=()=>keeperCards({n:current(),contact:source(),targetId}).find(c=>c.weapon);
  const shoot=()=>run('enemyFire',{targetId,weapon:'missile-pod',faces:[19,2]});
  assert.ok(card().needsLock);
  assert.throws(shoot,/Sensor Lock/);
  const lock=run('sensorLock',{targetId,faces:[5,5]});
  assert.equal(lock.dc,10); // Tier 1 target
  assert.equal(target().locked,false);
  assert.equal(target().lockedBy,'skarrh');
  assert.equal(publicEncounter(current()).contacts.find(c=>c.id===targetId).lockedBy,undefined);
  assert.ok(card().ready && validEncounter(current()));
  assert.equal(shoot().advVal,2);
  assert.throws(shoot,/Sensor Lock/);
  run('sensorLock',{targetId,faces:[5,5]});
  run('enemyMove',{contactId:targetId,move:'evade',faces:[20]});
  assert.equal(target().lockedBy,undefined);
  assert.throws(shoot,/Sensor Lock/);
  target().pose.z=12;
  assert.ok(!card().ready);
  assert.throws(shoot,/alcance/);
});

test('impacto remoto: el artillero entrega las caras una sola vez, sin cambiar el arma ni el multiplicador', async t => {
  const {store, current, command, run, tokens} = await table();
  store.sessionRole='host'; store.state.isHosting=true;
  const host=new NetworkManager({stateStore:store});
  t.after(()=>clearTimeout(host.syncTimer));
  host.room='NAVAL';
  const messages=[];
  for(const token of tokens.slice(0,2)){
    const peer=token.name;
    host.members.set(peer,{id:token.ownerId});
    host.connections.set(peer,{peer,open:true,send:m=>messages.push(m)});
  }
  const submit=async (action,peer='Saber')=>{
    const requestId='order-'+messages.length;
    await host.handleIncomingMessage(host.envelope({type:'ACTION',action,requestId}),peer);
    return messages.find(m=>m.type==='ACTION_RESULT' && m.requestId===requestId);
  };
  store.state.starship.mountRating=2;
  const shot=await submit(command('fire',{station:'gunner',weapon:1,faces:[11,10],damage3D:true}));
  assert.equal(shot.result.navalHit,true);
  assert.equal(shot.result.navalDamage,undefined);
  const {id,qty,sides}=shot.result.damageThrow;
  assert.deepEqual([qty,sides],[2,8]);
  assert.ok(validEncounter(current()));
  assert.equal(current().pending[0].raw,undefined);
  assert.throws(()=>run('applyDamage',{pendingId:id,raw:55}),/faltan los dados/);
  assert.equal(host.snapshotFor('Saber').maps[0].naval.pending,undefined);
  const reply={type:'NAVAL_STATION',order:'rollDamage',actorId:tokens[1].id,mapId:store.state.activeMapId,pendingId:id,
    faces:[7,6],raw:777,rating:3,targetId:'own'};
  assert.ok((await submit({...reply,actorId:tokens[0].id},'Maren')).error);
  run('edit',{contactId:'own',patch:{mountRating:1}});
  const {navalDamage:d}=(await submit(reply)).result;
  assert.deepEqual(d.values,[7,6]);
  assert.equal(d.raw,26);
  assert.equal(d.target,'Crimson Skarrh');
  assert.equal(current().pending[0].raw,d.raw);
  assert.ok((await submit(reply)).error);
  const logs=store.state.logs.filter(row=>row.type==='DAMAGE');
  assert.equal(logs.length,1);
  assert.equal(logs[0].sender,store.state.starship.name);
  assert.ok(logs[0].details.includes(d.breakdown));
  assert.match(logs[0].calc.join(' '),/2d8 \[7, 6\] = 13.*Mount Rating ×2.*26/);
  run('applyDamage',{pendingId:id,raw:27,arc:'fore'});
  const guest=host.snapshotFor('Saber');
  assert.match(guest.logs.find(row=>row.type==='DAMAGE').details,/26 → 27/);
  assert.doesNotMatch(JSON.stringify(guest.logs),/Casco|absorbidos|Evasión|privateShip/);
  assert.ok(store.state.logs.some(row=>row.visibility==='keeper' && /6 absorbidos · −3 Casco · 21 vs 6\/12 · Severe/.test(row.title)));
  assert.equal(current().pending.length,0);
});

test('un fallo no tira daño y un crítico de la tripulación duplica dados, sin duplicar la parte fija', async () => {
  const {store,command,current,run}=await table();
  store.state.starship.weapons=[{name:'Rail',damage:'2d6+3',range:'Standard'}];
  store.state.starship.mountRating=2;
  const fire=faces=>run('fire',{station:'gunner',weapon:0,faces,damage3D:true});
  const miss=fire([1,2]);
  assert.equal(miss.navalHit,false);
  assert.equal(miss.damageThrow,undefined);
  assert.equal(miss.navalDamage,undefined);
  assert.equal(store.state.logs.filter(l=>l.type==='DAMAGE').length,0);
  const shot=fire([6,6]);
  assert.equal(shot.damageThrow.qty,4);
  const pendingId=shot.damageThrow.id;
  const action=command('rollDamage',{station:'gunner',pendingId,faces:[2,6,4,7]});
  let rolled=0;
  const {navalDamage:d}=resolveNavalAction(store,action,null,sides=>{assert.equal(sides,6);return ++rolled;});
  assert.deepEqual(d.values,[1,2,3,4]);
  assert.equal(d.raw,26);
  assert.match(d.rule,/dados dobles/);
  assert.equal(current().pending[0].raw,26);
  run('cancelDamage',{pendingId});
  assert.equal(current().contacts[0].privateShip.hull,20);
  assert.match(store.state.logs[0].title,/Daño cancelado/);
  assert.match(store.state.logs[0].details,/26 descartados/);
});

test('crítico enemigo, tiro secreto y recuperación del daño de una criatura sin 3D',async()=>{
  const {store,current,run,command}=await table();
  const shot=run('enemyFire',{weapon:'missile',faces:[20],damage3D:true,visibility:'keeper'});
  assert.equal(shot.damageThrow,undefined);
  const d=shot.navalDamage;
  assert.equal(d.secret,true);
  assert.deepEqual(d.values,[6,6,6]);
  assert.equal(d.raw,38);
  assert.match(d.rule,/daño máximo/);
  assert.equal(d.attacker,'Crimson Skarrh');
  assert.equal(d.target,store.state.starship.name);
  run('applyDamage',{pendingId:d.id,raw:2,arc:'port'});
  const visible=store.state.logs.filter(l=>l.visibility!=='keeper');
  assert.ok(!visible.some(l=>l.type==='DAMAGE'));
  assert.doesNotMatch(publicEncounter(current()).note,/38|20|absorbid/);
  assert.ok(store.state.logs.some(l=>l.type==='DAMAGE' && l.sender==='Crimson Skarrh' && /2 absorbidos · −0 Casco/.test(l.title)));
  const contactId=run('addProp',{prop:'voidKraken'}).contactId;
  current().contacts.find(c=>c.id===contactId).band='Standard';
  const {damageThrow}=run('faunaFire',{contactId,weapon:'tentacle',faces:[19],damage3D:true});
  assert.deepEqual([damageThrow.qty,damageThrow.sides],[2,10]);
  assert.doesNotThrow(()=>validateCampaign(store.serializeCampaign()));
  const recovered=resolveNavalAction(store,command('rollDamage',{pendingId:damageThrow.id}),null,()=>4);
  assert.equal(recovered.navalDamage.raw,14);
  assert.equal(recovered.navalDamage.secret,false);
  assert.ok(store.state.logs[0].details.includes('2d10 [4, 4] + 6 = 14'));
  assert.equal(current().pending[0].raw,14);
});

test('la tripulación dispara al Kraken y el Keeper aplica sus umbrales sin publicar sus HP',async()=>{
  const {store,command,current,run}=await table();
  const contactId=run('addProp',{prop:'voidKraken'}).contactId;
  const kraken=()=>current().contacts.find(c=>c.id===contactId);
  kraken().band='Engagement';
  const hit=resolveNavalAction(store,command('fire',{station:'gunner',contactId,weapon:0}),
    act=>{assert.equal(act.options.dc,15);return {total:20,dc:15};},()=>5);
  assert.ok(hit.navalHit);
  assert.equal(hit.dc,undefined);
  assert.equal(current().pending[0].target,contactId);
  assert.ok(validEncounter(current()));
  run('applyDamage',{pendingId:current().pending[0].id,raw:20});
  assert.equal(kraken().hp,58);
  const projected=publicEncounter(current()).contacts.find(c=>c.id===contactId);
  assert.equal(projected.hp,undefined);
  assert.ok(projected.visibleDamage);
  assert.ok(validEncounter(current()));
  run('edit',{contactId,patch:{hp:0}});
  assert.equal(publicEncounter(current()).contacts.find(c=>c.id===contactId).defeated,true);
  assert.throws(()=>run('faunaFire',{contactId,weapon:'tentacle'}),/activa/);
});

test('Multi-Limb conserva cada ataque y rechaza objetivos inválidos y fuera de alcance',async()=>{
  const {store,command,current,run}=await table();
  const contactId=run('addProp',{prop:'voidKraken'}).contactId;
  const kraken=()=>current().contacts.find(c=>c.id===contactId);
  const fire=targetId=>resolveNavalAction(store,command('faunaFire',{contactId,targetId,weapon:'multi',faces:[18]}),null,()=>4);
  kraken().band='Long';
  assert.throws(()=>fire('own'),/alcance/);
  assert.throws(()=>fire(contactId),/otra nave/);
  kraken().band='Standard';
  const other=current().contacts.find(c=>c.id==='skarrh');
  other.pose={x:2,y:0,z:0,yaw:0};
  kraken().pose={x:4,y:0,z:0,yaw:0};
  for(const [index,id] of ['own',other.id,'own'].entries()){
    const hit=fire(id);
    assert.equal(hit.navalHit,true);
    assert.equal(kraken().multiLeft,2-index);
    assert.equal(current().pending.at(-1).target,id);
    assert.equal(current().pending.at(-1).raw,14);
  }
  assert.ok(kraken().roundSpotlight);
  assert.equal(current().pending.length,3);
});

test('Star-Eater activa Phase Through, Ink Cloud y Gaze of the Void',async()=>{
  const {store,command,current,run}=await table();
  const {faunaDamage,hurtFauna}=await import('../src/naval/faunaCombat.js');
  const contactId=run('addProp',{prop:'starEater'}).contactId;
  const memberId=current().crew.pilot;
  const actor=()=>store.state.tokens.find(t=>t.id===memberId);
  const eater=()=>current().contacts.find(c=>c.id===contactId);
  const power=power=>{
    const dice=[1,2];
    return resolveNavalAction(store,command('faunaPower',{contactId,memberId,power}),null,()=>dice.shift()||1);
  };
  assert.throws(()=>power('ink'),/15/);
  power('phase');
  assert.equal(faunaDamage(eater(),22,'physical'),0);
  assert.equal(faunaDamage(eater(),22,'energy'),2);
  hurtFauna(current(),eater(),22,'energy');
  power('ink');
  assert.ok(eater().ink);
  const before=actor().stress.current;
  power('gaze');
  assert.equal(actor().stress.current,before+2);
  assert.ok(actor().effectClocks.some(c=>c.condition==='Stunned'));
  assert.ok(!eater().phase);
  power('gravity');
  assert.equal(eater().gravity,1);
  assert.throws(()=>power('gravity'),/resuelta/);
  assert.ok(validEncounter(current()));
});

test('Leviathan protege el exterior y tragar la nave abre el núcleo y el reloj de escape',async()=>{
  const {store,command,current,run}=await table();
  const contactId=run('addProp',{prop:'leviathan'}).contactId;
  const levi=()=>current().contacts.find(c=>c.id===contactId);
  const memberId=current().crew.pilot;
  const power=(power,dice)=>resolveNavalAction(store,command('faunaPower',{contactId,memberId,power,trait:'knowledge'}),null,()=>dice.shift()||1);
  levi().band='Engagement';
  assert.throws(()=>run('fire',{station:'gunner',contactId,weapon:0}),/núcleo/);
  const before=store.state.starship.hull;
  power('swallow',[2,3]);
  assert.equal(levi().escape,0);
  assert.equal(store.state.starship.hull,before-4);
  power('escape',[7,7]);
  assert.equal(levi().escape,2);
  assert.throws(()=>power('escape',[7,7]),/disponible/);
  assert.ok(validEncounter(current()));
  const pub=publicEncounter(current()).contacts.find(c=>c.id===contactId);
  assert.equal(pub.escape,2);
  assert.equal(pub.coreHP,undefined);
});

test('las bandas fijan la distancia y la altura solo cambia la previsualización', async () => {
  const {current} = await table();
  const low = layoutEncounter(current(),'skarrh','aggressive',-3,true);
  const high = layoutEncounter(current(),'skarrh','aggressive',3,true);
  assert.deepEqual(low.own,high.own);
  assert.equal(low.ghost[0], high.ghost[0]); assert.equal(low.ghost[2], high.ghost[2]);
  assert.equal(low.ghost[1],-3); assert.equal(high.ghost[1],3);
  const radius = Math.hypot(high.ghost[0]-high.center[0],high.ghost[2]-high.center[2]);
  assert.ok(radius > boundaries[0] && radius < boundaries[1]);
  assert.notDeepEqual(layoutEncounter(current(),'beacon','close',0,true).center,high.center);
  assert.equal(layoutEncounter(current(),'skarrh','close',2,false).ghost,null);
  assert.equal(headingYaw([0,0,0],[1,0,0],'aft'), Math.PI);
  assert.ok(!inRange(WEAPONS.plasma,'Standard') && inRange(WEAPONS.plasma,'Engagement'));
  assert.ok(!inRange(WEAPONS.pulse,'Standard') && inRange(WEAPONS.missile,'Standard'));
});

test('solo el Keeper despliega cazas y la campaña mantiene cada uno independiente al recargar', async () => {
  const { store, command, current, run } = await table();
  const original = structuredClone(current().contacts);
  const order = command('addFighter');
  store.state.userRole = 'player';
  assert.throws(()=>performGameAction(order,store),/Keeper/);
  store.state.userRole = 'keeper';
  const {contactId} = run('addFighter');
  assert.throws(()=>performGameAction(order,store),/cambiado/);
  const next = run('addFighter');
  assert.notEqual(contactId,next.contactId);
  const fighter = c => c.id.startsWith('fighter-');
  assert.deepEqual(current().contacts.filter(c=>!fighter(c)),original);
  const [a,b] = current().contacts.filter(fighter);
  assert.notEqual(a.bearing,b.bearing);
  assert.equal(a.privateShip.maxHull,9);
  assert.equal(a.privateShip.evasion,16);
  a.privateShip.shieldArcs.fore=1;
  assert.equal(b.privateShip.shieldArcs.fore,4);
  const guest=new NetworkManager({stateStore:store}).snapshotFor('visitor');
  const visible=guest.maps[0].naval.contacts.at(-1);
  assert.equal(visible.model,'fighter');
  assert.equal(visible.privateShip,undefined);
  assert.doesNotThrow(()=>validateCampaign(guest));
  const saved=store.serializeCampaign(), restored=await table();
  assert.equal(await restored.store.importCampaignJSON(JSON.stringify(saved)),true);
  assert.deepEqual(restored.current().contacts,current().contacts);
  restored.current().contacts[1].model='fighter';
  assert.equal(validEncounter(restored.current()),false);
});

test('la ronda del ejemplo: motor que se mantiene, acciones sin bloqueo, arco automático y daño que aplica el Keeper', async () => {
  const {current,run,store,tokens,command} = await table();
  run('drive',{drive:'Combat'});
  assert.throws(()=>run('drive',{drive:'Combat'}), /activo/);
  assert.equal(store.state.starship.heat,1); assert.equal(crewEvasion(store.state.starship,current(),tokens),15);
  assert.throws(()=>run('act',{station:'gunner',weapon:0}), /alcance/);
  const roll=run('act',{station:'pilot',move:'aggressive',faces:[8,4]});
  // Free flight: the maneuver does not move the ship; anyone aboard drags it into Engagement.
  assert.equal(roll.total,15); assert.equal(current().contacts[0].band,'Standard');
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:.71}),store);
  assert.equal(current().contacts[0].band,'Engagement');
  assert.equal(crewEvasion(store.state.starship,current(),tokens),14);
  const shot=resolveNavalAction(store,command('act',{station:'gunner',weapon:0,arc:'aft'}), act => {
    assert.equal(act.options.customMod,1); return {total:16,dc:act.options.dc};
  },()=>7);
  assert.equal(shot.dc,undefined);
  // The arc comes from the table (the Skarrh shows its bow to the crew), not from the order.
  const [pending]=current().pending;
  assert.deepEqual([pending.arc,pending.raw,pending.target],['fore',28,'skarrh']);
  assert.equal(current().contacts[0].privateShip.hull,20);
  assert.match(current().note,/Proa/);
  run('applyDamage',{pendingId:pending.id});
  assert.equal(current().contacts[0].privateShip.shieldArcs.fore,0);
  assert.equal(current().contacts[0].privateShip.hull,16);
  assert.equal(current().contacts[0].visibleDamage,true);
  assert.deepEqual(current().pending,[]);
  assert.throws(()=>run('applyDamage',{pendingId:pending.id}),/resolvió/);
  // A second action in the same round is allowed: the Keeper hands the Spotlight around.
  run('act',{station:'pilot',move:'evade',faces:[9,2]});
  assert.equal(current().pilotEffect.evasion,2);
  run('cool',{station:'engineer'}); assert.equal(store.state.starship.heat,0);
  const sensor=store.state.tokens.find(t=>t.id===current().crew.sensors);
  store.updateToken(sensor.id,{pendingCheckBonus:7,pendingAdvantage:true});
  const lock=run('act',{station:'sensors',faces:[9,6]});
  assert.equal(lock.total,15); assert.equal(current().contacts[0].locked,true);
  assert.equal(store.state.tokens.find(t=>t.id===sensor.id).pendingCheckBonus,7);
  nextSpotlightRound(store);
  assert.equal(current().contacts[0].privateShip.shieldArcs.fore,0, 'Plasma impide la siguiente regeneración');
  assert.equal(current().contacts[0].privateShip.plasmaArcs,undefined);
  // The drive stays engaged and charges its Heat as the round opens.
  assert.equal(current().drive,'Combat'); assert.equal(store.state.starship.heat,1); assert.deepEqual(current().spent,{});
  assert.equal(current().round,2); assert.equal(current().contacts[0].locked,true);
  const attack=run('act',{station:'gunner',weapon:0,faces:[9,4,5]});
  assert.equal(attack.advVal,5); assert.equal(current().contacts[0].locked,false);
});

test('el Keeper dispara con la nave enemiga al arco que mira hacia ella y ajusta o cancela el daño', async () => {
  const {current,run,store} = await table();
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:Math.PI}),store);
  const before=structuredClone(store.state.starship);
  let fired;
  for (let i=0;i<40 && !fired;i++) { run('enemyFire',{weapon:'pulse'}); fired=current().pending?.[0]; }
  assert.ok(fired, 'el Skarrh acierta alguna vez');
  // yaw π: the nose looks away from the Skarrh, so the shot lands on the stern.
  assert.equal(fired.arc,'aft'); assert.equal(fired.target,'own');
  assert.deepEqual(store.state.starship.shieldArcs,before.shieldArcs);
  run('applyDamage',{pendingId:fired.id,raw:3,arc:'port'});
  assert.equal(store.state.starship.shieldArcs.port,before.shieldArcs.port-3);
  assert.equal(store.state.starship.hull,before.hull);
  current().pending=[{...fired,id:'dmg-x'}];
  run('cancelDamage',{pendingId:'dmg-x'});
  assert.deepEqual(current().pending,[]);
});

test('el Keeper cambia la identidad y el modelo de la tripulación sin sustituir sus atributos', async () => {
  const {store,run,current}=await table();
  const edit=patch=>run('edit',{contactId:'own',patch});
  edit({hull:5,heat:3,arcs:{aft:1},systems:{Weapons:2},size:1.5});
  const ship=structuredClone(store.state.starship),crew=structuredClone(current().crew);
  edit({model:'gloria'});
  assert.deepEqual(store.state.starship,{...ship,model:'gloria'});
  assert.deepEqual(current().crew,crew);
  edit({hullClass:'Correo',registry:'  VF-018 ',homePort:'Marea'});
  assert.deepEqual(store.state.starship,{...ship,model:'gloria',hullClass:'Correo',registry:'VF-018',homePort:'Marea'});
  edit({registry:''});
  assert.equal(store.state.starship.registry,'');
  store.state.starship.catalogId='core-hauler';
  edit({model:'celeste'});
  const saved=structuredClone(store.state.starship),revision=current().revision;
  for(const patch of [{model:'???'},{model:['gloria']},{registry:3},{homePort:'a'.repeat(201)},{hullClass:'Otra'}])
    assert.throws(()=>edit(patch));
  assert.throws(()=>run('edit',{contactId:'beacon',patch:{model:'gloria'}}));
  assert.throws(()=>edit({model:'destroyer'}));
  store.state.userRole='player';
  assert.throws(()=>edit({model:'fighter'}),/Keeper/);
  assert.throws(()=>edit({homePort:'Otro'}),/Keeper/);
  assert.deepEqual(store.state.starship,saved);
  assert.equal(current().revision,revision);
});

test('el jugador recibe el modelo del Keeper y la campaña conserva los detalles al reabrir', async () => {
  const {store,tokens,command}=await table();
  const network=new NetworkManager({stateStore:store});
  const patch={model:'predator',registry:'VF-081',homePort:'Marea',hullClass:'Correo'};
  await network.performAction(command('edit',{contactId:'own',patch}));
  const guest=network.snapshotFor(tokens[0].ownerId);
  assert.doesNotThrow(()=>validateCampaign(guest));
  const restored=await table();
  assert.equal(await restored.store.importCampaignJSON(JSON.stringify(store.serializeCampaign())),true);
  for(const [key,value] of Object.entries(patch)){
    assert.equal(guest.starship[key],value);
    assert.equal(restored.store.state.starship[key],value);
  }
});

test('el Keeper edita cualquier nave desde su ficha', async () => {
  const {current,run,store,tokens} = await table();
  run('edit',{contactId:'skarrh',patch:{name:'Skarrh II',hull:10,heat:4,evasion:14,mountRating:3,size:2,arcs:{fore:1},systems:{Weapons:0}}});
  const skarrh=current().contacts[0], enemy=skarrh.privateShip;
  assert.deepEqual([skarrh.name,skarrh.size,enemy.hull,enemy.heat,enemy.evasion,enemy.mountRating,enemy.shieldArcs.fore,enemy.systems.Weapons],['Skarrh II',2,10,4,14,3,1,0]);
  assert.doesNotMatch(current().note,/10|14/);
  run('edit',{contactId:'own',patch:{name:'Aurora',hull:5,evasion:13,size:1.5,arcs:{aft:2}}});
  const ship=store.state.starship;
  assert.deepEqual([ship.name,ship.hull,ship.evasionBase,ship.size,ship.shieldArcs.aft],['Aurora',5,13,1.5,2]);
  assert.equal(crewEvasion(ship,current(),tokens),13+2);
  for (const patch of [{hull:999},{mountRating:4},{size:3},{arcs:{nose:1}},{systems:{Warp:1}},{name:''},{}]) assert.throws(()=>run('edit',{contactId:'skarrh',patch}));
  run('edit',{contactId:'beacon',patch:{hidden:true}});
  assert.equal(publicEncounter(current()).contacts.some(c=>c.id==='beacon'),false);
  run('edit',{contactId:'beacon',patch:{remove:true}});
  assert.deepEqual(current().contacts.map(c=>c.id),['skarrh','belt']);
  run('edit',{contactId:'belt',patch:{remove:true}});
  assert.throws(()=>run('edit',{contactId:'skarrh',patch:{remove:true}}),/al menos/);
  store.state.userRole='player';
  assert.throws(()=>run('edit',{contactId:'skarrh',patch:{hull:1}}),/Keeper/);
  assert.ok(validEncounter(current()));
});

test('una orden repetida no se aplica dos veces, la pausa bloquea y el Keeper reasigna puestos cuando quiere', async () => {
  const {store,command,current,run,tokens,id}=await table();
  const second=createActor({name:'Aliado',ownerId:'Maren'},id);
  store.state.tokens.push(second);
  const auto=createEncounter([tokens[0],second,...tokens.slice(1)],id,tokens[0].id);
  assert.equal(auto.crew.gunner,tokens[1].id);
  run('drive',{station:'pilot',drive:'Combat'});
  const pending=command('act',{station:'pilot',move:'aggressive',faces:[9,3]});
  performGameAction(pending,store);
  assert.throws(()=>performGameAction(pending,store),/escena o la ronda/);
  // One seat per player: seating Maren's second token frees the Pilot station.
  run('assign',{type:'NAVAL_KEEPER',station:'sensors',assignment:second.id});
  assert.equal(current().crew.sensors,second.id); assert.equal(current().crew.pilot,'');
  store.state.roomPaused=true;
  assert.throws(()=>run('cool',{station:'engineer'}),/pausa/);
  assert.equal(current().spent.engineer,undefined);
});

test('el Keeper aplica las órdenes del puesto asignado y un invitado reconectado recupera la banda y la ronda', async () => {
  const {store,run,current,command,tokens}=await table();
  store.sessionRole='host'; store.state.isHosting=true;
  const host=new NetworkManager({stateStore:store});
  host.room='NAVAL'; host.members.set('wire-a',{id:'Maren'});
  const messages=[];
  host.connections.set('wire-a',{peer:'wire-a',open:true,send:message=>messages.push(message)});
  const submit=async action=>{
    const requestId='request-'+messages.length;
    await host.handleIncomingMessage(host.envelope({type:'ACTION',action,requestId}),'wire-a');
    return messages.find(m=>m.type==='ACTION_RESULT' && m.requestId===requestId);
  };
  run('drive',{drive:'Combat'});
  const denied=await submit(command('act',{station:'gunner',weapon:0}));
  assert.ok(denied.error);
  const keeperOrder=await submit(command('round',{actorId:tokens[0].id}));
  assert.ok(keeperOrder.error);
  const order=command('act',{station:'pilot',move:'aggressive',faces:[8,4]});
  const accepted=await submit(order);
  assert.equal(accepted.result.total,15);
  assert.ok((await submit(order)).error); assert.equal(current().revision,2);
  host.members.delete('wire-a');
  host.members.set('wire-b',{id:'Maren'});
  const reconnect=host.snapshotFor('wire-b');
  assert.equal(reconnect.claimedTokenId,tokens[0].id);
  assert.equal(reconnect.maps[0].naval.contacts[0].band,'Standard');
  assert.equal(reconnect.maps[0].naval.spent.pilot,tokens[0].id);
  assert.equal(reconnect.maps[0].naval.contacts[0].privateShip,undefined);
  clearTimeout(host.syncTimer);
});

test('Fallos con Hope y Fear, Overdrive y dados iguales usan los resultados del Core', async () => {
  for(const [drive,faces,extraHeat,exposed,driveDamage] of [
    ['Combat',[3,1],0,false,0], ['Combat',[1,3],1,true,0], ['Overdrive',[1,2],1,false,1],
  ]) {
    const {run,store,current} = await table(); run('drive',{drive});
    const initialHeat=store.state.starship.heat, initialFear=store.state.fear;
    run('act',{station:'pilot',move:'aggressive',faces});
    assert.equal(store.state.starship.heat,initialHeat+extraHeat);
    assert.equal(current().contacts[0].band,'Standard');
    assert.equal(current().pilotEffect.exposed,exposed?'fore':undefined);
    assert.equal(store.state.starship.systems['Primary Drive'],3-driveDamage);
    assert.equal(store.state.fear,Math.min(12,initialFear+(faces[1]>faces[0]?1:0)));
  }
  const {run,current}=await table(); run('drive',{drive:'Cruise'});
  assert.ok(run('act',{station:'pilot',move:'aggressive',faces:[1,1]}).isCritical);
  assert.equal(current().pilotEffect.aim,true);
});

test('la sesión guarda el enemigo entero y los invitados reciben una proyección sin números privados', async () => {
  const {store,current,run,command,tokens}=await table();
  const network=new NetworkManager({stateStore:store});
  run('drive',{drive:'Combat'});
  run('act',{station:'pilot',move:'aggressive',faces:[9,3]});
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:.71}),store);
  current().contacts[0].privateShip.evasion=37;
  current().contacts.push({...current().contacts[1],id:'hidden-contact',name:'SECRET CONTACT',hidden:true});
  current().pilotEffect.privateFutureField='SECRET VALUE';
  const broadcasts=[];network.broadcast=message=>broadcasts.push(message);
  const reply=await network.performAction(command('act',{station:'gunner',weapon:0,faces:[1,1]}));
  const guest=network.snapshotFor(tokens[0].ownerId);
  assert.doesNotThrow(()=>validateCampaign(guest));
  assert.ok(validEncounter(current()) && validEncounter(guest.maps[0].naval));
  assert.deepEqual(guest.maps[0].naval,publicEncounter(current()));
  const onWire=JSON.stringify([guest.maps[0].naval,guest.logs,reply,broadcasts]);
  assert.doesNotMatch(onWire,/privateShip|SECRET CONTACT|SECRET VALUE|DC 37|Evasion 37|"dc":37|Pulse Cannon|absorbidos/);
  assert.ok(store.state.logs.some(entry=>entry.visibility==='keeper' && entry.type==='NAVAL'));
  const saved=structuredClone(store.serializeCampaign());
  assert.equal(saved.maps.find(m=>m.id===store.state.activeMapId).naval.contacts[0].privateShip.evasion,37);
  const restored=await table();
  assert.equal(await restored.store.importCampaignJSON(JSON.stringify(saved)),true);
  assert.equal(restored.current().contacts[0].privateShip.evasion,37);
  assert.equal(restored.current().contacts[0].band,'Engagement');
  assert.equal(restored.current().spent.gunner,tokens[1].id);
  const old=structuredClone(saved);delete old.maps.find(m=>m.id===old.activeMapId).naval;
  assert.doesNotThrow(()=>validateCampaign(old));
});

test('vuelo libre conserva el resto del tablero, recalcula las bandas 3D y persiste tras guardar', async () => {
  const {store,current,run,tokens}=await table();
  const poses=flightPoses(current());
  const go=(id,pose)=>performGameAction(flightCommand(store,current(),'naval',id,pose),store);
  const own={x:-3,y:0,z:0,yaw:.71};
  go('own',own);
  assert.deepEqual(current().pose,own);
  for(const c of current().contacts) assert.deepEqual(c.pose,poses.get(c.id));
  assert.equal(current().contacts[0].band,'Engagement');
  go('own',{...own,z:7});
  assert.equal(current().contacts[0].band,'Standard');
  go('own',{...own,z:7,yaw:-2.3});
  assert.deepEqual(current().spent,{});
  assert.equal(current().drive,null);
  assert.equal(current().contacts[0].band,'Standard');
  assert.equal(store.state.starship.rangeBand,'Standard');
  assert.deepEqual(validateCampaign(store.serializeCampaign()).maps.find(m=>m.id===store.state.activeMapId).naval.pose,current().pose);
  assert.deepEqual(layoutEncounter(current(),'beacon').own,[-3,7,-0]);
  run('drive',{drive:'Combat'});
  run('act',{station:'pilot',move:'aggressive',faces:[10,8]});
  assert.equal(current().contacts[0].band,'Standard');
  assert.equal(current().spent.pilot,tokens[0].id);
  assert.equal(current().flightSeq,3);
  assert.deepEqual(current().contacts[1].pose,poses.get('beacon'));
});

test('dos pilotos pueden soltar a la vez, sin mover balizas ni saltarse la pausa o la cesión del control', async () => {
  const {store,current,run,tokens}=await table();
  run('addFighter');
  run('assignPilot',{contactId:'fighter-1',assignment:tokens[1].id});
  const destination={x:4,y:3,z:-2,yaw:1};
  const fly=id=>flightCommand(store,current(),'naval',id,destination);
  store.state.userRole='player';
  store.state.claimedTokenId=tokens[0].id;
  assert.deepEqual(movableShips(store,current()),['own']);
  const a=fly('own');
  const b=fly('fighter-1');
  assert.throws(()=>performGameAction(b,store));
  assert.throws(()=>performGameAction({...a,shipId:'skarrh'},store));
  // A beacon is a scene element: a player never moves it.
  assert.throws(()=>performGameAction({...a,shipId:'beacon',seq:0},store),/ha cambiado/);
  store.state.roomPaused=true;
  assert.throws(()=>performGameAction(a,store));
  store.state.roomPaused=false;
  performGameAction(a,store);
  assert.throws(()=>performGameAction(a,store));
  store.state.claimedTokenId=tokens[1].id;
  // Anyone aboard moves the crew's ship; a fighter still answers only to its pilot.
  assert.deepEqual(movableShips(store,current()),['own','fighter-1']);
  assert.equal(flightCommand(store,current(),'naval','own',destination).actorId,tokens[1].id);
  performGameAction(b,store);
  assert.equal(current().contacts.find(c=>c.id==='fighter-1').band,'Adjacent');
  store.state.userRole='keeper';
  // The Keeper places scene elements (v2.72): the beacon moves.
  performGameAction(fly('beacon'),store);
  assert.equal(current().contacts.find(c=>c.id==='beacon').pose.x,4);
  for (const prop of [{yaw:Infinity},{x:NaN},{z:500},{y:'2'},{yaw:null}]) {
    assert.throws(()=>performGameAction({...fly('own'),pose:{...destination,...prop}},store));
  }
  assert.throws(()=>performGameAction({...fly('own'),mapId:'otra'},store));
  assert.equal(validEncounter({...current(),pose:{...destination,x:Infinity}}),false);
  assert.equal(validEncounter({...current(),flightSeq:-1}),false);
});

test('la autoridad valida pilotos por conexión y la reconexión no revela las fichas privadas', async () => {
  const {store,current,run,tokens,id}=await table();
  store.sessionRole='host';store.state.isHosting=true;
  run('addFighter');
  run('assignPilot',{contactId:'fighter-1',assignment:tokens[0].id});
  const host=new NetworkManager({stateStore:store});
  host.room='TEST';host.members.set('peer',{id:'Maren'});
  const replies=[];
  host.connections.set('peer',{peer:'peer',open:true,send:m=>replies.push(m)});
  const pose={x:1,y:2,z:5,yaw:.5};
  const send=async patch=>{
    const action={type:'SHIP_MOVE',mapId:id,scope:'naval',shipId:'fighter-1',round:1,seq:0,actorId:tokens[0].id,pose,...patch};
    const requestId='move-'+replies.length;
    await host.handleIncomingMessage(host.envelope({type:'ACTION',action,requestId}),'peer');
    return replies.find(m=>m.type==='ACTION_RESULT' && m.requestId===requestId);
  };
  assert.ok((await send({type:'KEEPER_SHIP_MOVE'})).error);
  assert.ok((await send({shipId:'skarrh',byKeeper:true})).error);
  assert.ok((await send({actorId:tokens[1].id})).error);
  assert.equal((await send({})).result.seq,1);
  assert.ok((await send({})).error);
  current().contacts.find(c=>c.id==='fighter-1').pose.privateNote='NO';
  const restored=validateCampaign(host.snapshotFor('peer')).maps[0].naval.contacts.find(c=>c.id==='fighter-1');
  assert.deepEqual(restored.pose,pose);
  assert.equal(restored.pilotId,tokens[0].id);
  assert.equal(restored.privateShip,undefined);
  clearTimeout(host.syncTimer);
});

test('ARES usa los mismos permisos y la misma altura sin modificar la escena naval', async () => {
  const {store,current,tokens}=await table();
  const combat={...newCombatState(),pilotId:tokens[0].id,contacts:[newContact({id:'caza',model:'fighter'})]};
  store.state.starship.combat=combat;
  const pose={x:2,y:4,z:1,yaw:-.32};
  performGameAction(flightCommand(store,combat,'ares','caza',pose),store);
  const next=store.state.starship.combat;
  assert.deepEqual(publicCombatView(next).contacts[0].pose,pose);
  assert.equal(publicCombatView(next).contacts[0].armorSlots,undefined);
  assert.equal(publicCombatView(next).pilotId,tokens[0].id);
  assert.equal(current().pose,undefined);
  assert.equal(current().revision,0);
  assert.doesNotThrow(()=>validateCampaign(store.serializeCampaign()));
});

test('puestos de la ficha: Capitán con dados de mando, Artillero 2, DC pedida por el Keeper y Ingeniería completa', async () => {
  const {store,current,run,command,tokens,id}=await table();
  assert.deepEqual(Object.keys(current().crew),['captain','pilot','gunner','gunner2','engineer','sensors']);
  const old=structuredClone(current()); delete old.crew.captain; delete old.crew.gunner2; delete old.maneuverDC; delete old.commandDice;
  assert.ok(validEncounter(old));
  const captain=createActor({name:'Iria',ownerId:'Iria',characterClass:'Engineer',traits:{presence:2}},id);
  store.state.tokens.push(captain);
  run('assign',{type:'NAVAL_KEEPER',station:'captain',assignment:captain.id});
  // The Keeper asks for the maneuver DC; the roll does not move the ship.
  run('dc',{dc:15});
  assert.throws(()=>run('dc',{dc:99}),/inválida/);
  run('drive',{drive:'Cruise'});
  const roll=run('act',{station:'pilot',move:'close',faces:[10,4]});
  assert.equal(roll.dc,15); assert.equal(current().contacts[0].band,'Standard');
  assert.match(current().note,/Cerrar distancia · éxito/);
  run('command',{station:'captain'});
  assert.equal(current().commandDice,2);
  assert.equal(store.state.tokens.find(t=>t.id===captain.id).stress.current,1);
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:.71}),store);
  let mod;
  resolveNavalAction(store,command('act',{station:'gunner',weapon:1,command:true}),act=>{mod=act.options.customMod;return {total:5,dc:act.options.dc};},()=>4);
  assert.equal(mod,4); assert.equal(current().commandDice,1);
  assert.throws(()=>run('cool',{station:'engineer',command:true}),/no tira dados/);
  run('reinforce',{station:'engineer',arc:'port'});
  assert.equal(store.state.starship.shieldArcs.port,6); assert.equal(store.state.starship.heat,2);
  nextSpotlightRound(store);
  assert.equal(current().maneuverDC,15); assert.equal(current().commandDice,0);
  store.state.starship.systems['Sensor Array']=0;
  assert.throws(()=>run('repair',{station:'engineer',system:'Weapons'}),/fuera de servicio/);
  run('repair',{station:'engineer',system:'Sensor Array',faces:[7,7]});
  assert.equal(store.state.starship.systems['Sensor Array'],3);
});

test('acción de clase, armas de la ficha y tamaño de la miniatura', async () => {
  const {store,current,run,id}=await table();
  const engineer=store.state.tokens.find(t=>t.id===current().crew.engineer);
  store.updateToken(engineer.id,{characterClass:'Engineer'});
  run('drive',{drive:'Cruise'});
  assert.throws(()=>run('class',{station:'engineer',system:'Nope'}),/sobrecargas/);
  run('class',{station:'engineer',system:'Weapons'});
  assert.equal(store.state.starship.heat,2);
  assert.equal(store.state.tokens.find(t=>t.id===engineer.id).stress.current,1);
  assert.equal(current().spent.engineer,engineer.id);
  nextSpotlightRound(store);
  assert.equal(store.state.starship.systems.Weapons,2);
  const weapons=shipWeapons({weapons:[{name:'Light Missile'},{name:'Rail',damage:'3d6 + 2',range:'long'},{name:'Broken',damage:'lots'}]});
  assert.deepEqual(weapons.map(w=>[w.damage,w.range,w.ready]),[['3d6+1','Standard',true],['3d6+2','Long',true],['','',false]]);
  assert.equal(shipWeapons({}).length,2);
  assert.deepEqual(shipWeapons({weapons:[]}),[]);
  run('size',{size:2.5});
  assert.equal(current().contacts[0].size,2.5);
  assert.equal(publicEncounter(current()).contacts[0].size,2.5);
  assert.throws(()=>run('size',{size:3}),/Tamaño/);
  current().contacts[0].size=7; assert.equal(validEncounter(current()),false);
  const { stationCards } = await import('../src/naval/stationCards.js');
  const n=current(); n.drive=null;
  const pilotHand=stationCards({role:'pilot',n,ship:store.state.starship,contact:n.contacts[0]});
  assert.deepEqual(pilotHand.map(c=>c.id),['drive:Cruise','drive:Combat','drive:Overdrive','move:aggressive','move:evade','move:flank','move:broadside','move:disengage']);
  assert.ok(pilotHand.every(c=>c.ready));
  assert.equal(stationCards({role:'pilot',n:{...n,drive:'Combat'},ship:store.state.starship}).find(c=>c.id==='drive:Combat').ready,false);
  // Targeted cards (weapons, lock) go to the action ring; the rest stay in the deck.
  assert.ok(stationCards({role:'sensors',n,ship:store.state.starship,contact:n.contacts[0]})[0].target);
  const gunner=store.state.tokens.find(t=>t.id===n.crew.gunner);
  assert.equal(stationCards({role:'gunner2',n:{...n,drive:'Cruise'},ship:store.state.starship,actor:gunner,contact:n.contacts[0]}).length,store.state.starship.weapons.length);
  assert.ok(stationCards({role:'engineer',n,ship:store.state.starship,actor:store.state.tokens.find(t=>t.id===engineer.id),contact:n.contacts[0]}).some(c=>c.id==='class'));
  void id;
});

test('el disparo confirmado se resuelve sin una ventana adicional ni elegir arco', async () => {
  const {store,current}=await table();
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:.71}),store);
  const { stationCards, keeperCards } = await import('../src/naval/stationCards.js');
  const n=current(), contact=n.contacts[0], ship=store.state.starship;
  const gunner=store.state.tokens.find(t=>t.id===n.crew.gunner);
  // A confirmed shot needs no extra parameters.
  const attacks=stationCards({role:'gunner',n,ship,actor:gunner,contact}).filter(c=>c.target);
  const shot=attacks.find(c=>c.ready);
  assert.ok(shot && shot.id.startsWith('weapon:'));
  assert.deepEqual(shot.params||[],[]);
  // Nothing in any hand waits for the drive or for a turn order.
  for (const role of ['captain','pilot','gunner','engineer','sensors']) {
    for (const c of stationCards({role,n:{...n,drive:null},ship,actor:gunner,contact})) assert.doesNotMatch(c.why||'',/motor|Spotlight/i);
  }
  // The Keeper's mount follows the same flow.
  const enemyShot=keeperCards({n,contact}).filter(c=>c.target).find(c=>c.ready);
  assert.ok(enemyShot); assert.deepEqual(enemyShot.params||[],[]);
});

test('una carta que cuesta Stress o Hope sale apagada si el tripulante no puede pagarla', async () => {
  const {store,current}=await table();
  const { stationCards } = await import('../src/naval/stationCards.js');
  const n=current(), ship=store.state.starship, contact=n.contacts[0];
  const full={...store.state.tokens[0],name:'Rufaraña Vex',characterClass:'Soldier',stress:{current:6,max:6}};
  const cls=stationCards({role:'gunner',n,ship,actor:full,contact}).find(c=>c.id==='class');
  assert.equal(cls.ready,false); assert.match(cls.why,/Rufaraña no tiene Stress libre/);
  assert.equal(cls.cost.stress,1); assert.ok(cls.target);
  const command=stationCards({role:'captain',n,ship,actor:full,contact}).find(c=>c.id==='command');
  assert.equal(command.ready,false);
  // Shooting costs nothing: the weapons stay playable with full Stress.
  assert.ok(stationCards({role:'gunner',n,ship,actor:full,contact}).some(c=>c.id.startsWith('weapon:') && c.cost && !c.cost.stress));
  const mystic={...full,characterClass:'Mystic',stress:{current:0,max:6},hope:0};
  assert.match(stationCards({role:'sensors',n,ship,actor:mystic,contact}).find(c=>c.id==='class').why,/no tiene Hope/);
  assert.equal(stationCards({role:'sensors',n,ship,actor:{...mystic,hope:2},contact}).find(c=>c.id==='class').ready,true);
});

test('ataque básico: con Artillero dispara él; sin Artillero sentado, cualquier tripulante dobla en las armas', async () => {
  const {store,current,run,command}=await table();
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:.71}),store);
  assert.throws(()=>run('fire',{station:'pilot',weapon:0,faces:[10,4]}),/Artillero/);
  run('assign',{type:'NAVAL_KEEPER',station:'gunner',assignment:''});
  const shot=resolveNavalAction(store,command('fire',{station:'pilot',weapon:0}),act=>{assert.equal(act.options.traitId,'finesse');return {total:30,dc:act.options.dc};},()=>5);
  assert.equal(shot.dc,undefined);
  assert.match(current().note,/impacto en Proa de Crimson Skarrh · el Keeper resuelve el daño/);
  assert.doesNotMatch(current().note,/DC/);
  // The shot is drawn on the table as its kind of weapon (the first mount is the Light Plasma).
  assert.deepEqual([current().impact.fx, current().impact.hit], ['plasma', undefined]);
  const miss=resolveNavalAction(store,command('fire',{station:'pilot',weapon:0}),act=>({total:1,dc:act.options.dc}),()=>5);
  assert.ok(miss); assert.equal(current().impact.hit,false); // a miss is seen too, passing beside the target
  assert.equal(current().pending.length,1);
  assert.equal(current().pending.length,1);
  const { weaponCards } = await import('../src/naval/stationCards.js');
  // Picked from the deck (no target yet) a weapon is ready to aim; the range is checked on the ship touched.
  const deck=weaponCards({role:'pilot',ship:store.state.starship});
  assert.ok(deck.every(c=>c.ready && c.weapon && c.play.order==='fire'));
  current().contacts[0].band='Long';
  assert.match(weaponCards({role:'pilot',ship:store.state.starship,contact:current().contacts[0]})[0].why,/Fuera de alcance/);
});

test('a Casco 0 la nave enemiga explota y deja chatarra espacial fija, que ya no es objetivo', async () => {
  const {store,current,run,command}=await table();
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:.71}),store);
  const enemy=current().contacts[0].privateShip;
  enemy.hull=1; Object.keys(enemy.shieldArcs).forEach(a=>{ if(a!=='maxPerArc') enemy.shieldArcs[a]=0; });
  run('assign',{type:'NAVAL_KEEPER',station:'gunner',assignment:''});
  resolveNavalAction(store,command('fire',{station:'pilot',weapon:0}),()=>({total:30}),()=>6);
  current().pending.push({...current().pending[0],id:'extra'});
  run('applyDamage',{pendingId:current().pending[0].id});
  const wreck=current().contacts[0];
  assert.equal(wreck.kind,'wreck');
  assert.equal(wreck.name,'Chatarra de Crimson Skarrh');
  assert.equal(wreck.privateShip,undefined);
  assert.equal(current().pending.length,0);
  assert.equal(current().explosion.id,'skarrh');
  assert.match(current().note,/Crimson Skarrh explota · queda chatarra espacial/);
  assert.ok(validEncounter(current()));
  assert.deepEqual(publicEncounter(current()).explosion,current().explosion);
  // The debris is a scene element: only the Keeper moves it, no player.
  assert.ok(movableShips(store,current()).includes('skarrh'));
  store.state.userRole='player';
  assert.ok(!movableShips(store,current()).includes('skarrh'));
  store.state.userRole='keeper';
  assert.throws(()=>run('fire',{station:'pilot',weapon:0}),/nave activa/);
  // Dropping a fighter's Hull to 0 from its sheet does the same.
  run('addFighter');
  const fighter=current().contacts.find(c=>c.model==='fighter');
  run('edit',{contactId:fighter.id,patch:{hull:0}});
  const debris=current().contacts.find(c=>c.id===fighter.id);
  assert.equal(debris.kind,'wreck'); assert.equal(debris.size,0.5);
  assert.equal(debris.look,'fighter'); assert.equal(debris.model,undefined);
});

test('atacar desde la ficha como con un token 2D: arma, Normal / Ventaja / Desventaja y disparo', async () => {
  const {store,current,run,command}=await table();
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:.71}),store);
  // The crew's shot carries the chosen edge to the Duality roll.
  const seen=[];
  const roll=act=>{seen.push(act.options);return {total:30,dc:act.options.dc};};
  for (const edge of [undefined,'normal','advantage','disadvantage']) {
    resolveNavalAction(store,command('fire',{station:'gunner',weapon:0,...(edge?{edge}:{})}),roll,()=>5);
    current().pending=[];
  }
  assert.deepEqual(seen.map(o=>[o.hasAdvantage,o.hasDisadvantage]),[[false,false],[false,false],[true,false],[false,true]]);
  assert.throws(()=>resolveNavalAction(store,command('fire',{station:'gunner',weapon:0,edge:'doble'}),roll,()=>5),/Ventaja inválida/);
  // The enemy's d20 adds or takes away the d6 rolled on the table.
  const plain=run('enemyFire',{weapon:'pulse',faces:[10]});
  assert.equal(plain.total,10); assert.equal(plain.advVal,0); assert.equal(plain.disadvVal,0);
  const up=run('enemyFire',{weapon:'pulse',edge:'advantage',faces:[10,4]});
  assert.equal(up.advVal,4); assert.equal(up.total,14);
  const down=run('enemyFire',{weapon:'pulse',edge:'disadvantage',faces:[10,4]});
  assert.equal(down.disadvVal,4); assert.equal(down.total,6);
  assert.throws(()=>run('enemyFire',{weapon:'pulse',edge:'x',faces:[10]}),/Ventaja inválida/);
});

test('todas las naves atacan a todas: una nave del Keeper dispara a otra nave y cada nave tiene bando', async () => {
  const {store,current,run}=await table();
  const ally=run('addShip',{ship:{name:'Vigía'}}).contactId;
  const skarrh=()=>current().contacts.find(c=>c.id==='skarrh'), other=()=>current().contacts.find(c=>c.id===ally);
  // The ally sits close to the enemy: Engagement between them, whatever their band to the crew.
  const at=flightPoses(current()).get('skarrh'), near=(boundaries[0]+boundaries[1])/2;
  performGameAction(flightCommand(store,current(),'naval',ally,{x:at.x+near,y:at.y,z:at.z,yaw:0}),store);
  assert.equal(bandBetween(current(),'skarrh',ally),'Engagement');
  assert.equal(bandBetween(current(),'own','skarrh'),skarrh().band);
  const before=current().pending?.length||0;
  const shot=run('enemyFire',{weapon:'pulse',targetId:ally,faces:[20]});
  assert.ok(shot.navalHit);
  const entry=current().pending.at(-1);
  assert.equal(current().pending.length,before+1);
  assert.deepEqual([entry.source,entry.target],['skarrh',ally]);
  assert.equal(current().impact.target,ally);
  // The ally answers the fire: any ship of the Keeper fires at any other, the crew's ship included.
  const close=other().privateShip.weapons.find(w=>inRange(WEAPONS[w],'Engagement'));
  assert.ok(close);
  run('enemyFire',{contactId:ally,weapon:close,targetId:'skarrh',faces:[1]});
  assert.equal(current().impact.source,ally);
  assert.throws(()=>run('enemyFire',{weapon:'pulse',targetId:'skarrh',faces:[10]}),/otra nave/);
  assert.throws(()=>run('enemyFire',{weapon:'pulse',targetId:'beacon',faces:[10]}),/nave activa/);
  // Far away, the same weapon no longer reaches.
  performGameAction(flightCommand(store,current(),'naval',ally,{x:at.x+60,y:at.y,z:at.z,yaw:0}),store);
  assert.throws(()=>run('enemyFire',{weapon:'pulse',targetId:ally,faces:[10]}),/fuera de alcance/);
  // The damage window settles a hit on a contact shot by another contact.
  run('applyDamage',{pendingId:entry.id});
  // The side: hostile by default, allied with a pilot; the Keeper marks it and the players see it.
  assert.equal(sideOf(skarrh()),'hostile');
  run('edit',{contactId:ally,patch:{side:'ally'}});
  assert.equal(other().side,'ally');
  assert.equal(publicEncounter(current()).contacts.find(c=>c.id===ally).side,'ally');
  assert.ok(validEncounter(current()));
  assert.throws(()=>run('edit',{contactId:ally,patch:{side:'amigo'}}),/Bando inválido/);
  assert.throws(()=>run('edit',{contactId:'beacon',patch:{side:'ally'}}),/Bando inválido/);
  assert.ok(!validEncounter({...current(),contacts:current().contacts.map(c=>c.id==='beacon'?{...c,side:'ally'}:c)}));
});

test('tamaño por Mount Rating: Heavy Cruiser ×3 contra S4M50N ×2 es −2; contra ×1, −2 y Desventaja, que dice su causa',async()=>{
  const {shotRange,disadvantageWhy}=await import('../src/naval/formation.js');
  const {contactWeapon}=await import('../src/naval/encounter.js');
  const enemy={catalogId:'core-heavy-cruiser',tier:4,mountRating:3,weapons:['pulse','missile'],systems:{}};
  const n={pose:{x:0,y:0,z:0,yaw:0},contacts:[{id:'hc',kind:'ship',band:'Standard',pose:{x:8,y:0,z:0,yaw:Math.PI},privateShip:enemy}],pilotEffect:{}};
  const missile=contactWeapon(enemy,1);
  // The user's case: a Tier 2 crew ship at ×2 (Standard scale) — one step, not two Tiers.
  const standard=shotRange(n,'hc','own',missile,{tier:2,mountRating:2});
  assert.equal(standard.why,'');
  assert.deepEqual([standard.modifier,standard.disadvantage,standard.sizes],[-2,false,[3,2]]);
  assert.equal(disadvantageWhy(standard,'disadvantage'),'elegida');
  const small=shotRange(n,'hc','own',missile,{tier:1,mountRating:1});
  assert.deepEqual([small.modifier,small.disadvantage,small.sizes],[-2,true,[3,1]]);
  assert.equal(disadvantageWhy(small,'normal'),'MR 3 contra MR 1');
  // Without a Mount Rating the scale of the Tier stands in (Tier 3: Standard ×2).
  assert.deepEqual(shotRange(n,'hc','own',missile,{tier:3}).sizes,[3,2]);
  // Upwards or equal there is no adjustment.
  assert.equal(shotRange(n,'own','hc',missile,{tier:2,mountRating:2}).modifier,0);
});

test('fuera de arco se avisa antes que el Sensor Lock, la zona verde es el arco del arma y la altura se señala',async()=>{
  const {current}=await table();
  const {arcFacing,arcSector,flatBand,bandBetween,shotRange}=await import('../src/naval/formation.js');
  const {shipWeapons}=await import('../src/naval/encounter.js');
  const n=current(), own={x:0,y:0,z:0,yaw:.7};n.pose=own;
  const crew={tier:2,weapons:[{id:'missile-pod',arc:'Fore'}]}, [pod]=shipWeapons(crew);
  const skarrh=n.contacts.find(c=>c.id==='skarrh');
  // The drawn sector agrees with the arc that decides the shot, all around the ship.
  for(let k=0;k<16;k++){
    const phi=k*Math.PI/8+.1;
    skarrh.pose={x:own.x+16*Math.cos(phi),y:own.y-16*Math.sin(phi),z:0,yaw:0};
    const [a0,a1]=arcSector('Fore',own.yaw), d=Math.atan2(Math.sin(phi-(a0+a1)/2),Math.cos(phi-(a0+a1)/2));
    assert.equal(arcFacing(n,'own','skarrh')==='fore',Math.abs(d)<Math.PI/4,'φ='+phi);
  }
  assert.equal(arcSector('Turret',1),null);
  // A ship at Extreme on the port side: the arc is the reason, not the missing lock.
  const [p0,p1]=arcSector('Port',own.yaw), port=(p0+p1)/2;
  skarrh.pose={x:own.x+16*Math.cos(port),y:own.y-16*Math.sin(port),z:0,yaw:0};
  const shot=shotRange(n,'own','skarrh',pod,crew);
  assert.equal(shot.band,'Extreme');
  assert.equal(shot.outOfArc,true);
  assert.equal(shot.needsLock,false);
  assert.equal(shot.why,'Fuera del arco de disparo (Proa) · objetivo a Babor');
  // Raised 12 u above a ship 9 u away on the plane: Standard flat, Extreme with the height.
  skarrh.pose={x:own.x+9,y:own.y,z:12,yaw:0};
  assert.equal(flatBand(n,'own','skarrh'),'Standard');
  assert.equal(bandBetween(n,'own','skarrh'),'Extreme');
});

test('escala del escenario: las naves no se mueven, cada banda ocupa más mesa y la regla mide a la otra nave',async()=>{
  const {current,run}=await table();
  const {bandBetween,distanceLabel,dragRange,flightPoses,shotRange}=await import('../src/naval/formation.js');
  const {distance,sceneScale}=await import('../src/naval/pose.js');
  const {publicEncounter,validEncounter,shipWeapons}=await import('../src/naval/encounter.js');
  // A spread-out table (the user's case): the Skarrh 26 u away is beyond Extreme at ×1.
  run('sceneScale',{scale:1.5});run('sceneScale',{scale:1});
  const n0=current(), own=n0.pose, far={...own,x:own.x+26};
  const crew={tier:2,weapons:[{id:'missile-pod',arc:'Turret'}]}, [pod]=shipWeapons(crew);
  n0.contacts.find(c=>c.id==='skarrh').pose=far;
  assert.equal(bandBetween(n0,'own','skarrh'),null);
  assert.match(shotRange(n0,'own','skarrh',pod,crew).why,/Fuera de alcance/);
  run('sceneScale',{scale:2});
  const n=current(), poses=flightPoses(n);
  assert.equal(sceneScale(n),2);
  assert.ok(validEncounter(n));
  assert.equal(publicEncounter(n).scale,2);
  assert.deepEqual(poses.get('skarrh'),far);
  assert.ok(Math.abs(distance(poses.get('own'),poses.get('skarrh'))-26)<1e-9);
  assert.equal(n.contacts.find(c=>c.id==='skarrh').band,'Long');
  assert.equal(bandBetween(n,'own','skarrh'),'Long');
  assert.match(distanceLabel(n,'own','skarrh'),/km · Long$/);
  assert.equal(shotRange(n,'own','skarrh',pod,crew).why,'');
  assert.throws(()=>run('sceneScale',{scale:2}),/ya tiene/);
  assert.throws(()=>run('sceneScale',{scale:5}),/inválida/);
  assert.throws(()=>run('sceneScale',{scale:1.1}),/inválida/);
  // The ruler of a drag measures the counterpart where the miniature would land, not the move.
  const r=dragRange(n,'skarrh',{...own,x:own.x+2*5});
  assert.equal(r.id,'own');
  assert.equal(r.band,'Engagement');
  assert.match(r.label,/km · Engagement$/);
  assert.equal(dragRange(n,'own',{...own},'skarrh').id,'skarrh');
  assert.equal(dragRange(n,'skarrh',{...own,x:own.x+2*19}).band,null);
  run('sceneScale',{scale:1});
  assert.equal(current().scale,undefined);
  assert.equal(current().contacts.find(c=>c.id==='skarrh').band,'Extreme');
});

test('una nave añadida cuando no queda otra en escena entra a su banda desde la nave de la tripulación',async()=>{
  const {current,run}=await table();
  const {distanceLabel,flightPoses}=await import('../src/naval/formation.js');
  const {distance}=await import('../src/naval/pose.js');
  const {radii}=await import('../src/naval/layout.js');
  run('reserve',{contactId:'skarrh'});
  const {contactId}=run('addShip',{contactId:undefined,ship:{name:'Nueva',band:'Engagement'}});
  const n=current(), poses=flightPoses(n);
  assert.equal(n.contacts.find(c=>c.id===contactId).band,'Engagement');
  assert.ok(Math.abs(distance(poses.get('own'),poses.get(contactId))-radii[1])<1e-9);
  assert.match(distanceLabel(n,'own',contactId),/Engagement$/);
});

test('regla opcional Daño de sistemas: un golpe de 3+ Casco daña un System, con datos lo elige el atacante, efectos escalonados',async()=>{
  const {store,current,command,run}=await table();
  const ship=()=>current().contacts[0].privateShip;
  // Off by default: a heavy hit costs no System.
  const quiet=run('fire',{station:'gunner',weapon:1,faces:[12,12]}).navalDamage.id;
  run('applyDamage',{pendingId:quiet,raw:20});
  assert.equal(ship().systems.Weapons,3);
  assert.equal(current().systemDamage,undefined);
  assert.equal(publicEncounter(current()).systemDamage,undefined);
  run('systemDamage',{on:true});
  assert.equal(current().systemDamage,true);
  assert.equal(publicEncounter(current()).systemDamage,true);
  assert.equal(ship().systems['FTL Drive'],3);
  assert.equal(store.state.starship.systems.Cargo,3);
  assert.ok(validEncounter(current()));
  // Without data: 1d8 picks the System (3 = Sensor Array); the crew doesn't see which one.
  const hull=ship().hull;
  const blind=run('fire',{station:'gunner',weapon:1,faces:[12,12]}).navalDamage.id;
  const rolled=[];
  const out=resolveNavalAction(store,command('applyDamage',{pendingId:blind,raw:20,system:'Weapons'}),null,sides=>{rolled.push(sides);return 3;});
  assert.ok(hull-ship().hull>=3);
  assert.deepEqual(rolled,[8]);
  assert.equal(ship().systems['Sensor Array'],2);
  assert.equal(ship().systems.Weapons,3);
  assert.doesNotMatch(out.navalOutcome,/Sensor Array/);
  // An 8 on the die: the attacker's choice.
  const eight=run('fire',{station:'gunner',weapon:1,faces:[12,12]}).navalDamage.id;
  resolveNavalAction(store,command('applyDamage',{pendingId:eight,raw:20,system:'Cargo'}),null,()=>8);
  assert.equal(ship().systems.Cargo,2);
  // A small hit (under 3 Hull) costs nothing.
  const small=run('fire',{station:'gunner',weapon:1,faces:[12,12]}).navalDamage.id;
  resolveNavalAction(store,command('applyDamage',{pendingId:small,raw:1}),null,()=>{throw new Error('sin tirada');});
  // With a Sensor Lock the crew has data and chooses: no die.
  ship().systems.Weapons=3; ship().hull=ship().maxHull;
  run('sensorLock',{station:'sensors',faces:[12,12]});
  assert.equal(current().contacts[0].scanned,true);
  assert.equal(publicEncounter(current()).contacts[0].scanned,true);
  assert.ok(validEncounter(current()));
  const aimed=run('fire',{station:'gunner',weapon:1,faces:[12,12]}).navalDamage.id;
  const told=resolveNavalAction(store,command('applyDamage',{pendingId:aimed,raw:20,system:'Weapons'}),null,()=>{throw new Error('sin tirada');});
  assert.equal(ship().systems.Weapons,2);
  assert.match(told.navalOutcome,/Weapons dañado/);
  assert.throws(()=>run('applyDamage',{pendingId:'x',system:'Bridge'}),/ya se resolvió/);
  // Staged effects on the Keeper's ship: Integrity 2 = −1, 1 = −1 and Disadvantage, 0 = no fire.
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:.71}),store);
  let seen;
  const enemy=faces=>run('enemyFire',{weapon:'pulse',faces});
  ship().systems.Weapons=3;
  const base=enemy([10]).total;
  ship().systems.Weapons=2;
  assert.equal(enemy([10]).total,base-1);
  ship().systems.Weapons=1;
  const strained=enemy([10,4]);
  assert.equal(strained.disadvVal,4); assert.equal(strained.total,base-1-4);
  ship().systems.Weapons=0;
  assert.throws(()=>enemy([10]),/fuera de servicio/);
  // And on the crew: Weapons 2 takes −1 from the gunner's roll.
  current().pending=[];
  const crewShot=()=>resolveNavalAction(store,command('fire',{station:'gunner',weapon:0}),act=>{seen=act.options;return {total:5};},()=>4);
  crewShot(); const crewBase=seen.customMod;
  store.state.starship.systems.Weapons=2; current().spent={};
  crewShot(); assert.equal(seen.customMod,crewBase-1);
  // Primary Drive offline: Cruise only, no maneuvers.
  store.state.starship.systems['Primary Drive']=1;
  assert.throws(()=>run('drive',{drive:'Overdrive'}),/no admite Overdrive/);
  store.state.starship.systems['Primary Drive']=0;
  assert.throws(()=>run('drive',{drive:'Combat'}),/solo Cruise/);
  assert.throws(()=>run('act',{station:'pilot',move:'evade',faces:[9,2]}),/no hay maniobras/);
  // Life Support offline: a reminder at the round's close.
  store.state.starship.systems['Life Support']=0;
  nextSpotlightRound(store);
  assert.match(current().note,/Life Support fuera de servicio/);
  run('systemDamage',{on:false});
  assert.equal(current().systemDamage,undefined);
});

test('Sensor Lock: la DC la fija el Tier del objetivo (10, 15, 20, 25, 30), no la banda',async()=>{
  const {lockDC,crewTier}=await import('../src/naval/mountRules.js');
  assert.deepEqual([1,2,3,4,5].map(lockDC),[10,15,20,25,30]);
  assert.equal(crewTier({tier:3}),3);
  const {store,current,command,run}=await table();
  // The Skarrh is Tier 2: DC 15 whatever its band.
  let seen;
  const lock=()=>resolveNavalAction(store,command('sensorLock',{station:'sensors'}),act=>{seen=act.options;return {total:5};},()=>4);
  lock(); assert.equal(seen.dc,15);
  current().contacts[0].privateShip.tier=4; current().spent={};
  lock(); assert.equal(seen.dc,25);
  // A Keeper ship locking the crew's ship rolls against the crew hull's Tier.
  store.state.starship.tier=1; delete store.state.starship.catalogId;
  const keeperLock=run('sensorLock',{targetId:'own',faces:[5,6]});
  assert.equal(keeperLock.dc,10);
});
