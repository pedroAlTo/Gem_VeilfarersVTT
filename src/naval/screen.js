import { movableShips, flightCommand } from './flight.js';
import './space.css';
import { escapeHTML as esc, sanitizeHTML, notify, deferWhileSelecting } from '../ui.js';
import { cardFace } from '../cardHandUI.js';
import { SHIP_SIZES } from '../starshipSheetData.js';
import { ARCS, DRIVES, ROLES, GUNNERS, SIZES, bandLabel, crewEvasion, evasionSources, crewEligible, publicEncounter } from './encounter.js';
import { stationCards, keeperCards } from './stationCards.js';
import { createMap2D } from './map2d.js';

const text = value => esc(String(value ?? ''));
const btn = (act,value,label,active=false,disabled=false) =>
  `<button type="button" data-nav="${act}" data-value="${text(value)}" ${active?'aria-pressed="true"':''} ${disabled?'disabled':''}>${text(label)}</button>`;
const chips = (items,act,value) => Object.entries(items).map(([id,name])=>btn(act,id,name,id===value)).join('');
const stat = (label,val,max,color) => `<div class="nv-stat"><span>${label}</span><i style="--fill:${Math.min(100,100*val/Math.max(1,max))}%;--ink:${color}"></i><b>${val}/${max}</b></div>`;
const arcs = shield => `<div class="nv-arcs">${Object.entries(ARCS).map(([id,label])=>`<span>${label}<b>${shield[id]}/${shield.maxPerArc}</b></span>`).join('')}</div>`;

const SIZE_LABELS = Object.fromEntries(SHIP_SIZES.map(size => [size.value, size.label]));
const OVERCLOCK = ['Weapons', 'Drives', 'Shields', 'Sensors'];
const DC_STEPS = [10, 12, 15, 20, 25];

export function mountNavalScreen(viewport, store, network) {
  const root=document.createElement('section');
  root.className='naval-screen';root.setAttribute('aria-label','Combate espacial');(viewport.querySelector('.map-safe-area') || viewport).append(root);
  root.innerHTML='<div class="nv-map"></div><div class="nv-hud"></div><div class="nv-live" role="status" aria-live="polite"></div>';
  const surface=root.querySelector('.nv-map'),hud=root.querySelector('.nv-hud'),live=root.querySelector('.nv-live');
  let role='pilot',target='skarrh',arc='fore',from='fore',to='aft',system='',overclock='Weapons',camera='orbital',underFire=false,greater=false,useCommand=false;
  const chosen={}; // the card picked in each station's hand
  let view=null,busy=false,disposed=false,fallback=false,settings=false,lastMapKey='',lastLive='';
  function read() {
    const s=store.state, map=store.getActiveMap(), keeper=store.sessionRole!=='player' && s.userRole==='keeper';
    const n=keeper?map.naval:publicEncounter(map.naval);
    const ship=s.starship;
    if (!n.contacts.some(c=>c.id===target)) target=n.contacts[0]?.id || '';
    // A player sees only the seats of their own characters.
    const mine=Object.keys(ROLES).filter(id=>n.crew[id] && (keeper || store.canEditToken(n.crew[id])));
    if (!keeper && !mine.includes(role)) role=mine[0]||'pilot';
    const contact=n.contacts.find(c=>c.id===target), actor=s.tokens.find(t=>t.id===n.crew[role]);
    const paused=!!s.roomPaused || (store.sessionRole==='player' && !s.isConnected);
    const allowed=!busy && !paused && actor && crewEligible(actor,map.id) && (keeper || store.canEditToken(actor.id)) && !n.spent[role];
    return {s,map,keeper,n,ship,contact,actor,paused,allowed,mine};
  }
  function pick(id){if(id!=='own'){target=id;refresh();}}
  async function fly(id,pose) {
    const {n}=read();
    try { await network.requestAction(flightCommand(store,n,'naval',id,pose)); }
    catch(error) { if(!disposed) notify(error.message,'error'); return false; }
  }
  function useFallback() {
    if(disposed)return;
    view?.dispose();fallback=true;camera='top';view=createMap2D(surface,pick);lastMapKey='';refresh();
  }
  // The cards of the open station and the one picked (the first playable one by default).
  function hand(ctx) {
    const cards=role==='keeper'?keeperCards(ctx):stationCards(ctx);
    let card=cards.find(c=>c.id===chosen[role]);
    if(!card){card=cards.find(c=>c.ready)||cards[0];if(card)chosen[role]=card.id;}
    return {cards,card};
  }
  // The options a card asks for before it is played.
  function params(card,ship) {
    const systems=Object.keys(ship.systems||{}), offline=systems.filter(k=>ship.systems[k]===0);
    const row=(label,body)=>`<div class="nv-param"><small>${label}</small><div class="nv-options">${body}</div></div>`;
    const choice=(act,list,value)=>list.map(id=>btn(act,id,ARCS[id]||id,id===value)).join('');
    let out='',missing='';
    for(const p of card?.params||[]){
      if(p==='heading')out+=row('Rumbo',chips(ARCS,'arc',arc));
      if(p==='arc')out+=row('Arco objetivo',chips(ARCS,'arc',arc));
      if(p==='shield')out+=row('Arco a reforzar',chips(ARCS,'arc',arc));
      if(p==='from')out+=row('Desde',chips(ARCS,'from',from));
      if(p==='to')out+=row('Hacia',chips(ARCS,'to',to));
      if(p==='system'){if(!systems.includes(system))system=systems[0]||'';out+=row('Sistema',choice('system',systems,system));}
      if(p==='repair'){if(!offline.includes(system))system=offline[0]||'';out+=row('Sistema caído',offline.length?choice('system',offline,system):'<span class="nv-muted">Ninguno</span>');if(!system)missing='Ningún sistema fuera de servicio';}
      if(p==='overclock')out+=row('Sobrecargar',choice('overclock',OVERCLOCK,overclock));
      if(p==='greater')out+=row('Versión',btn('greater','',greater?'Mayor · +1 Hope ✓':'Mayor · +1 Hope',greater));
      if(p==='underFire')out+=row('Situación',btn('fire','',underFire?'Bajo fuego ✓':'Bajo fuego',underFire));
    }
    if(card?.play?.move==='broadside' && !['port','starboard'].includes(arc))missing='La andanada requiere Babor o Estribor';
    if(card?.id==='op:reroute' && from===to)missing='Elige dos arcos distintos';
    return {html:out,missing};
  }
  function refresh(){
    if(disposed || !store.getActiveMap()?.naval)return;
    const {s,n,ship,contact,actor,keeper,paused,allowed,mine}=read();
    const movable=movableShips(store,n);
    const mapKey=JSON.stringify([movable,n,s.userRole,ship.name,ship.shieldArcs,ship.size,role,target,arc,keeper]);
    if(view && lastMapKey!==mapKey){lastMapKey=mapKey;view.update({ n,ship,movable,role,target,arc,keeper });}
    if(deferWhileSelecting(hud,refresh))return; // the 3D view is up to date; the HUD waits for the open list
    const focus=document.activeElement,focusKey=hud.contains(focus)?[focus?.dataset?.nav,focus?.dataset?.value]:null;
    const evasion=evasionSources(ship,n,s.tokens);
    const enemy=role==='keeper', enemyShip=keeper && contact?.privateShip;
    // Each crew member has their own hand: the cards of their seat plus their class action. The
    // Keeper picks whose hand to see (or the enemy ship's); a player sees only their characters.
    const who=id=>s.tokens.find(t=>t.id===n.crew[id]);
    const people=mine.map(id=>btn('role',id,(n.spent[id]?'✓ ':'')+who(id).name.split(' ')[0]+' · '+ROLES[id],role===id)).join('');
    const seated=!enemy&&actor&&mine.includes(role);
    const sheet=enemy?`<div class="nv-sheet"><small>KEEPER</small><h3>${text(contact?.privateShip?contact.name:'Nave enemiga')}</h3></div>`
      :seated?`<div class="nv-sheet"><small>${text(ROLES[role])}${n.spent[role]?' · Spotlight usado':''}</small><h3>${text(actor.name)}</h3><span>${text(actor.characterClass||'Sin clase')}</span></div>`:'';
    const {cards,card}=hand({role,n,ship,actor,contact,keeper,underFire});
    const {html:paramHtml,missing}=params(card,ship);
    const canDrive=!busy&&!paused&&(keeper || (role==='pilot' && allowed));
    const ready=enemy?!busy&&!paused:card?.drive?canDrive:!!allowed && ship.hull>0;
    const playable=!!card && card.ready && ready && !missing;
    const command=!enemy && card?.rolls && n.commandDice>0 ? btn('command','',useCommand?`Dado de mando ✓ (${n.commandDice})`:`Usar dado de mando (${n.commandDice})`,useCommand) : '';
    const face=(c,i)=>`<button type="button" class="vf-card nv-hand-card ${c.ready?'':'unaffordable'}" data-nav="card" data-value="${text(c.id)}" aria-pressed="${c.id===card?.id}" aria-label="${text(c.name)}${c.ready?'':' · '+text(c.why)}" style="--i:${i}">${cardFace(c)}</button>`;
    const handHtml=!enemy&&!seated?`<div class="nv-hand-empty">${keeper?'Asigna los puestos para ver la mano de cada tripulante.':'Tu personaje no ocupa ningún puesto de la nave. El Keeper te lo asigna.'}</div>`:cards.length?`<div class="nv-hand" role="group" aria-label="Cartas de ${text(enemy?'la nave enemiga':ROLES[role])}" style="--n:${cards.length}">${cards.map(face).join('')}</div>`
      :`<div class="nv-hand-empty">${enemy?'Selecciona una nave enemiga para ver sus cartas.':'Este puesto no tiene cartas.'}</div>`;
    const why=!card?'':!card.ready?card.why:missing||(enemy||card.drive?'':n.spent[role]?'Spotlight usado':!actor?'Puesto sin asignar':!allowed?'No es tu puesto':'');
    const play=card&&(enemy||seated)?`<div class="nv-play"><div class="nv-play-head"><small>${text(card.foot)}</small><h3>${text(card.name)}</h3>${card.rollText?`<span class="nv-roll">${text(card.rollText)}</span>`:''}</div>
      <p class="nv-rule" data-no-i18n>${text(card.text)}</p>${paramHtml}${command?`<div class="nv-param">${command}</div>`:''}
      ${!enemy&&card.play?.move&&Number.isInteger(n.maneuverDC)?`<small class="nv-muted">DC pedida por el Keeper: ${n.maneuverDC}</small>`:''}
      <div class="nv-submit">${btn('play','','Jugar carta',false,!playable)}${why?`<span class="nv-why">${text(why)}</span>`:''}</div></div>`:'';
    const keeperBar=keeper?`<div class="nv-keeper"><span><small>DC de maniobra</small>${btn('dc','','Carta',!Number.isInteger(n.maneuverDC),busy||paused)}${DC_STEPS.map(v=>btn('dc',v,v,n.maneuverDC===v,busy||paused)).join('')}</span>
      ${!n.drive?`<span><small>Motor</small>${Object.keys(DRIVES).map(id=>btn('drive',id,id+' +'+DRIVES[id].heat,false,!canDrive)).join('')}</span>`:''}
      </div>`:'';
    const crewControls=keeper&&settings?'<div class="nv-crew">'+Object.entries(ROLES).map(([id,label])=>`<label>${label}<vf-select data-seat="${id}" class="hud-select"><option value="">Sin asignar</option>${s.tokens.filter(t=>crewEligible(t,s.activeMapId)).map(t=>`<option value="${text(t.id)}" ${n.crew[id]===t.id?'selected':''}>${text(t.name)}</option>`).join('')}</vf-select></label>`).join('')+'</div>':'';
    const contactList=n.contacts.map(c=>`<button type="button" data-nav="target" data-value="${text(c.id)}" aria-pressed="${c.id===target}" class="${c.kind}"><i>${c.model==='fighter'?'✧':c.kind==='ship'?'△':'◇'}</i><span>${text(c.name)}<small>${c.locked?'SENSOR LOCK':c.pilotId?(movable.includes(c.id)&&!keeper?'Tu nave':'Con piloto'):c.kind==='ship'?'Hostil':'Neutral'}</small></span><b>${bandLabel(c.band)}</b></button>`).join('');
    const contactPilot=keeper && contact?.kind==='ship' && settings
      ? `<label class="nv-contact-pilot">Piloto de ${text(contact.name)}<vf-select class="hud-select" data-seat="contact"><option value="">Solo Keeper</option>${s.tokens.filter(t=>crewEligible(t,s.activeMapId)).map(t=>`<option value="${text(t.id)}" ${contact.pilotId===t.id?'selected':''}>${text(t.name)}</option>`).join('')}</vf-select></label>`
      : '';
    const sizeSelect=keeper && contact?.kind==='ship' ? `<label class="nv-size">Tamaño<vf-select class="hud-select" data-size>${SIZES.map(v=>`<option value="${v}" ${(contact.size||1)===v?'selected':''}>${text(SIZE_LABELS[v])} ×${v}</option>`).join('')}</vf-select></label>` : '';
    const deploy=keeper?btn('addFighter','','+ Caza',false,busy||paused||n.contacts.length>=64):'';
    const detail=fallback?'':btn('camera','detail','Enfocar',camera==='detail',!contact);
    hud.innerHTML=sanitizeHTML(`<div class="nv-top"><div><span class="nv-overline">Combate espacial</span>${n.drive?`<span class="nv-mode">Motor ${n.drive}</span>`:''}${n.commandDice?`<span class="nv-mode">Dados de mando ${n.commandDice}</span>`:''}${Number.isInteger(n.maneuverDC)?`<span class="nv-mode">DC maniobra ${n.maneuverDC}</span>`:''}</div><div class="nv-cam">${btn('camera','orbital','Orbital',camera==='orbital',fallback)}${btn('camera','top','Cenital',camera==='top')}${detail}</div></div>
    <aside class="nv-contacts nv-card"><header><h3>Contactos</h3>${deploy}</header><div class="nv-list">${contactList}</div></aside>
    ${contact?.kind==='ship'?`<aside class="nv-target nv-card"><small>OBJETIVO</small><h3>${text(contact.name)}</h3><span>${bandLabel(contact.band)} · ${contact.locked?'Sensor Lock':'Sin fijar'}</span>${enemyShip?`${stat('Casco',enemyShip.hull,enemyShip.maxHull,'#f196a2')}${stat('Calor',enemyShip.heat,enemyShip.heatCap,'#d9a0d4')}<span>Evasión ${enemyShip.evasion}</span>${arcs(enemyShip.shieldArcs)}`:`<small>${contact.visibleDamage?'Daños visibles':'Sin daños visibles'}</small>`}${sizeSelect}</aside>`:''}
    <div class="nv-bottom"><section class="nv-own nv-card"><small>NAVE</small><h3>${text(ship.name)}</h3>${stat('Casco',ship.hull,ship.maxHull,'#78edfa')}${stat('Calor',ship.heat,ship.heatCap,'#dfa2ce')}<span>Evasión <b>${crewEvasion(ship,n,s.tokens)}</b></span><div class="nv-evade">Base ${evasion.base} · Instinct ${evasion.instinct} · Motor ${evasion.drive}${evasion.maneuver?' · Maniobra '+evasion.maneuver:''}</div>${arcs(ship.shieldArcs)}${n.pilotEffect.exposed?`<small>Expuesto · ${ARCS[n.pilotEffect.exposed]}</small>`:''}</section>
    <section class="nv-dock nv-card">${keeper||mine.length>1?`<nav aria-label="Tripulación">${people}${keeper?btn('role','keeper','Nave enemiga',enemy)+btn('seats','','Asignar puestos',settings):''}</nav>`:''}${crewControls}${contactPilot}${keeperBar}
      <div class="nv-table">${sheet}${handHtml}${play}</div>
      ${!fallback&&movable.length?'<div class="nv-flight-tip">Movimiento libre: arrastra la nave en XY · Z altura · ↻ giro · Esc cancelar</div>':''}
      <div class="nv-feedback">${text(paused?'Sala en pausa · esperando al Keeper':busy?'Resolviendo…':n.note)}</div>
    </section></div>`);
    if(focusKey?.[0]) [...hud.querySelectorAll('button')].find(b=>b.dataset.nav===focusKey[0] && b.dataset.value===focusKey[1])?.focus({preventScroll:true});
    if(n.note!==lastLive){live.textContent=n.note;lastLive=n.note;}
  }
  async function send(order,extra={},stationAction=false,rolls=false) {
    if(busy || disposed)return;
    const {map,n,actor,ship,contact}=read();
    const payload={type:stationAction?'NAVAL_STATION':'NAVAL_KEEPER',mapId:map.id,round:n.round,revision:n.revision,order,station:role,
      actorId:actor?.id,contactId:target,arc,underFire,...extra};
    busy=true;refresh();
    try{
      if(stationAction && rolls){
        const groups=[{qty:1,sides:12,role:'Hope',theme:'vfHope'},{qty:1,sides:12,role:'Fear',theme:'vfFear'}];
        if(ship.hull<=2 || (GUNNERS.includes(role) && (contact?.locked || n.pilotEffect.aim || (n.pilotEffect.flankId===target&&n.pilotEffect.flankArc===arc)))) groups.push({qty:1,sides:6,role:'Edge',theme:'vfNeutral'});
        const faces=await window.veilDiceRoller?.roll3D?.(groups,ROLES[role]);if(Array.isArray(faces))payload.faces=faces;
      }
      if(disposed || store.getActiveMap()?.id!==map.id)return;
      const result=await network.requestAction(payload);
      if(order==='addFighter' && result.contactId) target=result.contactId;
      if(stationAction)useCommand=false;
      if(result.hopeVal!=null && result.dc!=null)window.veilDiceRoller?.showResult?.(result);
      if(!disposed)live.textContent=result.navalOutcome;
    }catch(error){notify(error.message,'error');if(!disposed)live.textContent=error.message;}
    finally{busy=false;refresh();}
  }
  function playCard() {
    const {n,ship,actor,contact,keeper}=read();
    const {card}=hand({role,n,ship,actor,contact,keeper,underFire});
    if(!card)return;
    const p=card.play;
    if(p.order==='drive'){send('drive',{drive:p.drive},!keeper);return;}
    if(role==='keeper'){send(p.order,{move:p.move,weapon:p.weapon});return;}
    const extra={...p,from,to,command:useCommand&&!!card.rolls};
    if(card.params?.includes('system')||card.params?.includes('repair'))extra.system=system;
    if(card.params?.includes('overclock'))extra.system=overclock;
    if(card.params?.includes('greater'))extra.greater=greater;
    send(p.order,extra,true,!!card.rolls || extra.command);
  }
  hud.onclick=e=>{
    const b=e.target.closest('button[data-nav]');if(!b || b.disabled)return;
    const {nav,value}=b.dataset;
    if(nav==='target'){pick(value);return;}
    if(nav==='addFighter'){send('addFighter');return;}
    if(nav==='camera'){camera=value;view?.camera(camera);}
    if(nav==='role'){role=value;useCommand=false;}
    if(nav==='card')chosen[role]=value;
    if(nav==='arc')arc=value;
    if(nav==='from')from=value;
    if(nav==='to')to=value;
    if(nav==='system')system=value;
    if(nav==='overclock')overclock=value;
    if(nav==='greater')greater=!greater;
    if(nav==='command')useCommand=!useCommand;
    if(nav==='seats')settings=!settings;
    if(nav==='fire')underFire=!underFire;
    if(nav==='play'){playCard();return;}
    if(nav==='dc'){send('dc',{dc:value===''?null:Number(value)});return;}
    if(nav==='drive'){send('drive',{drive:value},!read().keeper);return;}
    refresh();
  };
  // A double click plays a card straight away when it needs no further choice.
  hud.ondblclick=e=>{const b=e.target.closest('button[data-nav="card"]');if(b && !b.disabled && !hud.querySelector('.nv-play .nv-param'))playCard();};
  hud.onchange=e=>{
    if(e.target.closest('[data-size]')){send('size',{size:Number(e.target.closest('[data-size]').value)});return;}
    const seat=e.target.closest('[data-seat]');if(seat?.dataset.seat==='contact')send('assignPilot',{assignment:seat.value});else if(seat)send('assign',{station:seat.dataset.seat,assignment:seat.value});
  };
  const first=read();
  role=first.mine[0]||(first.keeper?'keeper':'pilot');
  const unsubscribe=store.subscribe((_s,keys)=>{if(keys.some(k=>['maps','starship','tokens','userRole','isConnected','roomPaused','claimedTokenId'].includes(k)))refresh();});
  refresh();
  import('./map3d.js').then(({createMap3D})=>{
    if(disposed)return;
    view=createMap3D(surface,pick,useFallback,fly);view.camera(camera);lastMapKey='';refresh();
  }).catch(()=>{if(!disposed)useFallback();});
  return {dispose(){disposed=true;unsubscribe();view?.dispose();root.remove();}};
}
