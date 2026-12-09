import { flightCommand, movableShips } from '../src/naval/flight.js';
import { flightPoses } from '../src/naval/formation.js';
import { newCombatState, newContact, publicCombatView } from '../src/spaceCombatState.js';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createActor } from '../src/actors.js';
import { BANDS, WEAPONS, createEncounter, crewEvasion, hullLoss, inRange, publicEncounter, sensorDC, shipWeapons, validEncounter } from '../src/naval/encounter.js';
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

test('las bandas fijan la distancia y la altura solo cambia la previsualización', async () => {
  const {current} = await table();
  assert.deepEqual(BANDS.map(sensorDC), [5,10,15,20,25]);
  assert.deepEqual([0,5,6,12,13,20,21,30,31,40,41].map(hullLoss), [0,1,2,2,3,3,4,4,5,5,6]);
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
  assert.deepEqual(current().contacts.slice(0,2),original);
  const [a,b] = current().contacts.slice(2);
  assert.notEqual(a.bearing,b.bearing);
  assert.equal(a.privateShip.maxHull,10);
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

test('la ronda del ejemplo resuelve motor, maniobra, escudos, casco, sensores y regeneración', async () => {
  const {current,run,store,tokens,command} = await table();
  assert.throws(()=>run('act',{station:'pilot',move:'aggressive'}), /motor/);
  run('drive',{drive:'Combat'});
  assert.equal(store.state.starship.heat,1); assert.equal(crewEvasion(store.state.starship,current(),tokens),15);
  assert.throws(()=>run('act',{station:'gunner',weapon:0}), /alcance/);
  const roll=run('act',{station:'pilot',move:'aggressive',faces:[8,4]});
  // Free flight: the maneuver does not move the ship; the pilot drags it into Engagement.
  assert.equal(roll.total,15); assert.equal(current().contacts[0].band,'Standard');
  performGameAction(flightCommand(store,current(),'naval','own',{x:-3,y:0,z:0,yaw:.71}),store);
  assert.equal(current().contacts[0].band,'Engagement');
  assert.equal(crewEvasion(store.state.starship,current(),tokens),14);
  assert.throws(()=>run('act',{station:'pilot',move:'aggressive'}), /Spotlight/);
  const shot=resolveNavalAction(store,command('act',{station:'gunner',weapon:0}), act => {
    assert.equal(act.options.customMod,1); return {total:16,dc:act.options.dc};
  },()=>7);
  assert.equal(shot.dc,undefined);
  assert.equal(current().contacts[0].privateShip.shieldArcs.fore,0);
  assert.equal(current().contacts[0].privateShip.hull,18);
  assert.equal(current().contacts[0].visibleDamage,true);
  run('cool',{station:'engineer'}); assert.equal(store.state.starship.heat,0);
  const sensor=store.state.tokens.find(t=>t.id===current().crew.sensors);
  store.updateToken(sensor.id,{pendingCheckBonus:7,pendingAdvantage:true});
  const lock=run('act',{station:'sensors',faces:[8,6]});
  assert.equal(lock.total,14); assert.equal(current().contacts[0].locked,true);
  assert.equal(store.state.tokens.find(t=>t.id===sensor.id).pendingCheckBonus,7);
  nextSpotlightRound(store);
  assert.equal(current().contacts[0].privateShip.shieldArcs.fore,2);
  assert.equal(current().drive,null); assert.deepEqual(current().spent,{});
  assert.equal(current().round,2); assert.equal(current().contacts[0].locked,true);
  run('drive',{drive:'Cruise'});
  const attack=run('act',{station:'gunner',weapon:0,faces:[9,4,5]});
  assert.equal(attack.advVal,5); assert.equal(current().contacts[0].locked,false);
});

test('el puesto no se puede gastar dos veces, tampoco con un segundo token del jugador', async () => {
  const {store,command,current,run,tokens,id}=await table();
  const second=createActor({name:'Aliado',ownerId:'Maren'},id);
  store.state.tokens.push(second);
  const auto=createEncounter([tokens[0],second,...tokens.slice(1)],id,tokens[0].id);
  assert.equal(auto.crew.gunner,tokens[1].id);
  run('drive',{station:'pilot',drive:'Combat'});
  const pending=command('act',{station:'pilot',move:'aggressive',faces:[9,3]});
  performGameAction(pending,store);
  assert.throws(()=>performGameAction(pending,store),/escena o la ronda/);
  assert.throws(()=>run('assign',{type:'NAVAL_KEEPER',station:'sensors',assignment:second.id}),/ya actuó/);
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
  store.state.roomPaused=true;
  assert.throws(()=>performGameAction(a,store));
  store.state.roomPaused=false;
  performGameAction(a,store);
  assert.throws(()=>performGameAction(a,store));
  store.state.claimedTokenId=tokens[1].id;
  assert.deepEqual(movableShips(store,current()),['fighter-1']);
  performGameAction(b,store);
  assert.equal(current().contacts[2].band,'Adjacent');
  store.state.userRole='keeper';
  assert.throws(()=>performGameAction(fly('beacon'),store));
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
  current().contacts[2].pose.privateNote='NO';
  const restored=validateCampaign(host.snapshotFor('peer')).maps[0].naval.contacts[2];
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
  assert.match(current().note,/mueve la nave una banda/);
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
  assert.equal(current().maneuverDC,null); assert.equal(current().commandDice,0);
  run('drive',{drive:'Cruise'});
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
  run('size',{size:2.5});
  assert.equal(current().contacts[0].size,2.5);
  assert.equal(publicEncounter(current()).contacts[0].size,2.5);
  assert.throws(()=>run('size',{size:3}),/Tamaño/);
  current().contacts[0].size=7; assert.equal(validEncounter(current()),false);
  const { stationCards } = await import('../src/naval/stationCards.js');
  const n=current(); n.drive=null;
  assert.deepEqual(stationCards({role:'pilot',n,ship:store.state.starship,contact:n.contacts[0]}).map(c=>c.id),['drive:Cruise','drive:Combat','drive:Overdrive']);
  const gunner=store.state.tokens.find(t=>t.id===n.crew.gunner);
  assert.equal(stationCards({role:'gunner2',n:{...n,drive:'Cruise'},ship:store.state.starship,actor:gunner,contact:n.contacts[0]}).length,store.state.starship.weapons.length);
  assert.ok(stationCards({role:'engineer',n,ship:store.state.starship,actor:store.state.tokens.find(t=>t.id===engineer.id),contact:n.contacts[0]}).some(c=>c.id==='class'));
  void id;
});
