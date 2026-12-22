import { faunaDamage } from './faunaCombat.js';
import { visibleModel } from './shipCatalog.js';
import { FAUNA, faunaInfo, combatant, exposedCore, livingFauna, isFauna, faunaHP, tentacleRange } from './fauna.js';
import { movableShips, flightCommand } from './flight.js';
import './space.css';
import { escapeHTML as esc, sanitizeHTML, notify, deferWhileSelecting } from '../ui.js';
import { cardFace } from '../cardHandUI.js';
import { modelOptions } from './modelOptions.js';
import { SHIP_SIZES } from '../starshipSheetData.js';
import { fixedForward, contactTier, lockDC, crewTier } from './mountRules.js';
import { MOUNT_ARCS } from './shipCatalog.js';
import { contactWeapon, ARCS, DRIVES, ROLES, GUNNERS, SIZES, PROPS, PROP_LOOKS, PROP_SCALE, MODEL_TYPES, WEAPONS, shipWeapons, crewEvasion, SHIP_SIDES, sideOf, evasionSources, crewEligible, publicEncounter, withScenery, isProp, isWreck } from './encounter.js';
import { canUseReading, gunneryExperiences } from './crewPowers.js';
import { resolveHullHit } from './hull.js';
import { systemRule, stageLabel, hasData, SYSTEM_DIE, SYSTEM_DAMAGE_LOSS } from './systemDamage.js';
import { stationCards, keeperCards, weaponCards } from './stationCards.js';
import { createMap2D } from './map2d.js';
import { arcFacing, bandBetween, distanceLabel, flatBand, shotRange } from './formation.js';
import { MOUNT_RATINGS, shipById, mountRatingFor } from './shipCatalog.js';

// The map and the roster share one armed weapon and one explicit target.
const text = value => esc(String(value ?? ''));
const btn = (act,value,label,{active=false,disabled=false,title='',cls=''}={}) =>
  `<button type="button" data-nav="${act}" data-value="${text(value)}"${cls?` class="${cls}"`:''}${active?' aria-pressed="true"':''}${disabled?' disabled':''}${title?` title="${text(title)}"`:''}>${text(label)}</button>`;
const stat = (label,val,max,color) => `<div class="nv-stat"><span>${label}</span><i style="--fill:${Math.min(100,100*val/Math.max(1,max))}%;--ink:${color}"></i><b>${val}/${max}</b></div>`;
const SIZE_LABELS = Object.fromEntries(SHIP_SIZES.map(size => [size.value, size.label]));
const SIDES = { port: 'Babor', starboard: 'Estribor' };
const OVERCLOCK = ['Weapons', 'Drives', 'Shields', 'Sensors'];
const DC_STEPS = [10, 12, 15, 20, 25];
// The Mount Rating the book gives a ship: its hull's value, else its Tier's scale (Corebook ch. 17).
const bookMR = ship => { const book=shipById(ship?.catalogId); return book ? book.mr||mountRatingFor(book.tier) : Number.isInteger(ship?.tier) ? mountRatingFor(ship.tier) : 0; };
// Attack as with a 2D token (user request): pick the weapon, then Normal, Advantage or Disadvantage, and attack.
const EDGES = [['disadvantage', 'Desventaja'], ['normal', 'Normal'], ['advantage', 'Ventaja']];
const EDGE_LABEL = { advantage: 'con Ventaja', disadvantage: 'con Desventaja' };

export function mountNavalScreen(viewport, store, network) {
  const root=document.createElement('section');
  root.className='naval-screen';root.setAttribute('aria-label','Combate espacial');(viewport.querySelector('.map-safe-area') || viewport).append(root);
  root.innerHTML='<div class="nv-map"></div><div class="nv-hud"></div><div class="nv-live" role="status" aria-live="polite"></div>';
  const surface=root.querySelector('.nv-map'),hud=root.querySelector('.nv-hud'),live=root.querySelector('.nv-live');
  const pane=document.getElementById('tab_pane_roster');
  const dock=document.createElement('div');
  dock.className='nv-hud nv-sidebar';
  pane?.prepend(dock);
  function showSheet(){
    window.dispatchEvent(new CustomEvent('veil:open_sidebar_tab',{detail:{tab:'roster'}}));
    dock.scrollIntoView?.({block:'start'});
  }
  let selected='own', target='skarrh', pop=null, aim=null, advanced=false, member='', openDeck=null, deckTimer=0, crewOpen=false;
  let camera='orbital', underFire=false, greater=false, useCommand=false;
  const opt={arc:'fore',side:'port',from:'fore',to:'aft',system:'',overclock:'Weapons',vision:'foresee',explore:'cover',restore:'',mount:'',breach:'strike',bridge:'steady'};
  let recoveryTimer, waitingFor='', canRecover=false;
  let draft={id:'',raw:0,arc:'fore',system:'Weapons',informed:false}; // the Keeper's damage window
  let view=null,busy=false,disposed=false,fallback=false,lastMapKey='',lastLive='',lastHud='',typing=false;
  // V shows or hides the texts over the scene (names, arcs, distances), per screen (v2.73, user request).
  let labelsOff=false;
  try { labelsOff=localStorage.getItem('veil:naval-labels')==='off'; } catch { /* no storage: shown */ }
  root.classList.toggle('nv-no-labels',labelsOff);
  function toggleLabels() {
    labelsOff=!labelsOff;
    root.classList.toggle('nv-no-labels',labelsOff);
    try { localStorage.setItem('veil:naval-labels',labelsOff?'off':'on'); } catch { /* per session only */ }
    notify(labelsOff?'Textos de la escena ocultos (V para verlos).':'Textos de la escena visibles.','info',{duration:1200,key:'naval-labels'});
    lastMapKey='';refresh();
  }

  function read() {
    const s=store.state, map=store.getActiveMap(), keeper=store.sessionRole!=='player' && s.userRole==='keeper';
    const n=keeper?withScenery(map.naval):publicEncounter(map.naval), ship=s.starship;
    if (selected!=='own' && !n.contacts.some(c=>c.id===selected)) selected='own';
    if (!n.contacts.some(c=>c.id===target && combatant(c))) target=n.contacts.find(combatant)?.id || '';
    // A player sees only the seats of their own characters; the Keeper, every seat.
    const mine=Object.keys(ROLES).filter(id=>n.crew[id] && (keeper || store.canEditToken(n.crew[id])));
    const paused=!!s.roomPaused || (store.sessionRole==='player' && !s.isConnected);
    return {s,map,keeper,n,ship,paused,mine,contact:n.contacts.find(c=>c.id===target)};
  }
  const actorOf=(ctx,role)=>ctx.s.tokens.find(t=>t.id===ctx.n.crew[role]);
  function canAct(ctx,role) {
    if (busy || ctx.paused) return false;
    if (role==='keeper') return ctx.keeper;
    const actor=actorOf(ctx,role);
    return ctx.ship.hull>0 && !!actor && crewEligible(actor,ctx.map.id) && (ctx.keeper || store.canEditToken(actor.id));
  }
  function seatCards(ctx,role,contact=ctx.contact,targetId='own') {
    const cards=role==='keeper'?keeperCards({n:ctx.n,ship:ctx.ship,contact,targetId}):stationCards({role,n:ctx.n,ship:ctx.ship,actor:actorOf(ctx,role),contact,keeper:ctx.keeper,underFire});
    return cards.map(card=>({...card,role,contactId:contact?.id||''}));
  }
  // Who fires for me: my Gunner seat; with no Gunner seated, any seat of mine (doubling on the guns).
  function shooter(ctx) {
    const gunner=GUNNERS.find(role=>ctx.mine.includes(role));
    if (gunner) return gunner;
    return GUNNERS.some(role=>ctx.n.crew[role])?null:ctx.mine.find(role=>canAct(ctx,role)) || ctx.mine[0] || null;
  }
  function weapons(ctx,contact) {
    const role=shooter(ctx);
    return role?weaponCards({role,ship:ctx.ship,contact,n:ctx.n}).map(card=>({...card,role,contactId:contact?.id||''})):[];
  }
  // The decks at the table: the ship's weapons (the basic attack, always in sight), one per seat
  // of mine (the cards that aim at nobody) and, for the Keeper, the selected enemy ship's own.
  function decks(ctx) {
    const role=shooter(ctx);
    const out=role?[{role,id:'weapons',label:'Armas',who:actorOf(ctx,role)?.name?.split(' ')[0]||'',cards:weapons(ctx)}]:[];
    out.push(...ctx.mine.map(role=>({role,id:role,label:ROLES[role],who:actorOf(ctx,role)?.name?.split(' ')[0]||'',cards:seatCards(ctx,role).filter(c=>!c.weapon)})));
    const enemy=ctx.keeper && ctx.n.contacts.find(c=>c.id===selected && c.privateShip);
    if (enemy) out.push({role:'keeper',id:'keeper',label:enemy.name,who:'Keeper',cards:seatCards(ctx,'keeper',enemy,null)});
    return out.filter(d=>d.cards.length);
  }
  function shots(ctx,id,to=null) {
    const targetContact=ctx.n.contacts.find(c=>c.id===to);
    if(id==='own')return weapons(ctx,targetContact);
    const c=ctx.n.contacts.find(x=>x.id===id);
    if(!ctx.keeper || !combatant(c))return [];
    if(c.kind==='ship')return seatCards(ctx,'keeper',c,to).filter(card=>card.weapon);
    const f=FAUNA[c.kind];
    if(c.kind==='leviathan')return [{role:'keeper',id:'swallow',contactId:id,weapon:true,name:'Swallow Whole',
      ready:(!to||to==='own')&&c.band==='Engagement'&&c.escape==null,why:'Requiere Piloto y Engagement.',bands:[1,1],
      play:{order:'faunaPower',power:'swallow'}}];
    if(!f?.attack)return [];
    return ['tentacle','multi'].map(key=>({
      role:'keeper',id:key,contactId:id,weapon:true,
      name:key==='multi'?'Multi-Limb · '+(c.multiLeft||3):'Tentacle',
      rollText:`+${f.attack} · ${f.qty}d${f.sides}+${f.flat} ${f.type==='void'?'Void':'Impact'}`,
      range:'Standard',bands:[0,2],ready:!to||tentacleRange(bandBetween(ctx.n,id,to)),why:'Fuera de alcance',
      play:{order:'faunaFire',weapon:key,targetId:to}
    }));
  }
  function arm(id,cardId){
    const ctx=read(),card=shots(ctx,id).find(x=>x.id===cardId);
    if(!card?.ready||!canAct(ctx,card.role))return;
    if(aim?.from===id&&aim.cardId===cardId){aim=null;refresh();return;}
    selected=id;advanced=false;pop=null;openDeck=null;
    aim={from:id,role:card.role,cardId,name:card.name,edge:'normal',id:null,
      trait:'finesse',actorId:ctx.n.crew[card.role]};
    refresh();
  }
  function aiming(ctx){
    if(!aim)return null;
    // A weapon picked with no target yet still shows its reach on the map (user request).
    if(!aim.id){const card=shots(ctx,aim.from).find(x=>x.id===aim.cardId);return {from:aim.from,id:null,bands:card?.bands||null,mount:card?.mount||null};}
    const card=shots(ctx,aim.from,aim.id).find(x=>x.id===aim.cardId);
    return {from:aim.from,id:aim.id,weapon:aim.name,inRange:!!card?.ready,why:card?.why,check:card?.check,needsLock:card?.needsLock,bands:card?.bands||null,mount:card?.mount||null,outOfArc:!!card?.check?.outOfArc};
  }
  // The reach drawn on the map, always (user request): with a weapon picked, that weapon's zone;
  // otherwise every weapon of the selected ship together (the Keeper's enemy ship or creature,
  // else the crew's ship), fainter. Each zone is the weapon's bands within its mount's arc.
  function reachOf(ctx){
    const zone=c=>c?.weapon&&c.bands?{bands:c.bands,mount:c.mount||null}:null;
    if(aim){
      const card=(aim.id?shots(ctx,aim.from,aim.id):shots(ctx,aim.from)).find(x=>x.id===aim.cardId);
      return {from:aim.from,armed:true,zones:[zone(card)].filter(Boolean)};
    }
    const c=ctx.n.contacts.find(x=>x.id===selected);
    const from=ctx.keeper && combatant(c) && shots(ctx,selected).length ? selected : 'own';
    const cards=from==='own' ? weaponCards({role:'gunner',ship:ctx.ship,n:ctx.n}) : shots(ctx,from);
    const zones=[...new Map(cards.map(zone).filter(Boolean).map(z=>[JSON.stringify(z),z])).values()];
    return {from,armed:false,zones};
  }
  const pointIn=e=>{const r=root.getBoundingClientRect();return e&&Number.isFinite(e.clientX)?{x:e.clientX-r.left,y:e.clientY-r.top}:{x:r.width/2,y:r.height/2};};
  function pick(id){
    if(busy)return;
    const ctx=read(),c=ctx.n.contacts.find(x=>x.id===id);
    pop=null;
    if(id==null){aim=null;refresh();return;}
    if(!aim){
      selected=id;
      advanced=false;
      if(combatant(c))target=id;
      refresh();
      if(window.innerWidth>1024)showSheet();
      return;
    }
    if(id===aim.from || (id!=='own'&&!combatant(c))){aim=null;refresh();return;}
    if(c?.kind==='leviathan'&&!exposedCore(c)){
      notify('El exterior absorbe los impactos. Accede al núcleo.','info');return;
    }
    const card=shots(ctx,aim.from,id).find(x=>x.id===aim.cardId && x.role===aim.role);
    if(!card||!canAct(ctx,card.role)){aim=null;refresh();return;}
    if(aim.id!==id || !card.ready){
      aim.id=id;
      if(aim.from==='own')target=id;
      if(!card.ready)notify(card.why||'Fuera de alcance','info');
      refresh();return;
    }
    const shot=aim;
    aim=null;
    if(card.id==='swallow'){send('faunaPower',{contactId:shot.from,power:'swallow'});return;}
    play(card,shot.edge,shot);
  }
  function hint(ctx){
    if(!aim)return '';
    if(!aim.id)return 'Elige un objetivo en el mapa';
    const name=aim.id==='own'?ctx.ship.name:ctx.n.contacts.find(c=>c.id===aim.id)?.name;
    const shot=aiming(ctx);
    const message=shot?.inRange?'Vuelve a tocar para atacar':shot?.why||'Fuera de alcance';
    const atCrew=aim.id==='own';
    const advantage=aim.edge==='advantage' || shot?.check?.locked || (aim.from==='own'
      ? aim.reading===aim.id || ctx.n.pilotEffect.aim || ctx.n.pilotEffect.flankId===aim.id
      : atCrew && ctx.n.thread?.id!==aim.from && ctx.n.pilotEffect.exposed===arcFacing(ctx.n,'own',aim.from));
    const sizes=shot?.check?.sizes?`MR ${shot.check.sizes[0]} contra MR ${shot.check.sizes[1]} · `:'';
    const penalty=shot?.check?.modifier ? sizes+(shot.check.tierDisadvantage && !advantage?'−2 · Desventaja':'−2') : '';
    const close=shot?.inRange && shot.check?.close ? (advantage?'Más cerca que su alcance':'Más cerca que su alcance · Desventaja') : '';
    const blind=shot?.needsLock && !lockStation(ctx) && (aim.from==='own'?!(ctx.ship.systems?.['Sensor Array']>0):ctx.keeper) ? 'Sensor Array fuera de servicio' : '';
    // Height counts for range but the rings lie flat: say so when it changes the band.
    const flat=flatBand(ctx.n,aim.from,aim.id), band=bandBetween(ctx.n,aim.from,aim.id);
    const height=flat && flat!==band ? `Cuenta la altura (en plano: ${flat})` : '';
    return [message,blind,penalty,close,name,distanceLabel(ctx.n,aim.from,aim.id,!!shot?.inRange),height].filter(Boolean).join(' · ');
  }
  function lockStation(ctx){
    if(aim?.from!=='own')return ctx.keeper && ctx.n.contacts.find(c=>c.id===aim?.from)?.privateShip?.systems['Sensor Array']>0?'keeper':null;
    // Sensors, a Gunner, or with no Gunner seated the seat that doubles on the guns (as the server allows).
    return ctx.ship.systems?.['Sensor Array']>0 && (['sensors',...GUNNERS].find(role=>ctx.mine.includes(role)) || (aim.role!=='keeper' && GUNNERS.every(role=>!ctx.n.crew[role]) && ctx.mine.includes(aim.role) ? aim.role : null));
  }
  function gunnerOptions(ctx) {
    const actor=actorOf(ctx,aim.role);
    if(!actor)return '';
    const options=gunneryExperiences(actor);
    const free=actor.path==='Sleeping', paid=free || actor.hope>0;
    if(!paid || !options.some(x=>x.key===aim.experienceKey))delete aim.experienceKey;
    const cost=free?'Gratis':paid?'1 Hope':'Sin Hope';
    const traits=['finesse','knowledge'].map(trait=>{
      const mod=actor.traits?.[trait]||0;
      const name=trait==='knowledge'?'Knowledge':'Finesse';
      return btn('gunTrait',trait,`${name} ${mod>=0?'+':''}${mod}`,{active:aim.trait===trait});
    });
    const reading=ctx.n.reading, foe=ctx.n.contacts.find(c=>c.id===reading?.id);
    const assist=foe && canUseReading(ctx.n,actor.id,aim.id||foe.id);
    const discipline=ctx.n.contacts.find(c=>c.id===ctx.n.discipline?.id);
    return `<div class="nv-gunner">
      <div class="nv-traits">${traits.join('')}</div>
      ${options.length?`<label class="nv-size"><span>Experiencia · ${cost}</span>
        <vf-select class="hud-select" data-gun-exp>
          <option value="" ${!aim.experienceKey?'selected':''}>Sin experiencia</option>
          ${options.map(x=>`<option value="${text(x.key)}" ${x.key===aim.experienceKey?'selected':''} ${paid?'':'disabled'}>${text(x.name)} (+${x.bonus})</option>`).join('')}
        </vf-select></label>`:''}
      ${assist?btn('useReading','','Read the Enemy · '+foe.name+' · +1d6',{active:!!aim.reading}):''}
      ${discipline?`<small>Fire Discipline · ${text(discipline.name)}</small>`:''}
      ${ctx.n.breach?'<small>Breach and Board · +1</small>':''}
    </div>`;
  }
  function weaponPanel(ctx,id){
    const cards=shots(ctx,id);
    if(!cards.length)return id==='own'?'<p class="nv-tip">Sin puesto de artillería disponible.</p>':'';
    const list=cards.map(c=>{
      const active=aim?.from===id&&aim.cardId===c.id;
      const available=c.ready&&canAct(ctx,c.role);
      return `<button type="button" class="nv-weapon" data-nav="arm" data-value="${text(c.id)}" aria-pressed="${active}" ${available?'':'disabled'}>
        <b>${text(c.name)}</b><small>${text(c.ready?[c.rollText,c.range].filter(Boolean).join(' · '):c.why)}</small></button>
        ${active?`${id==='own'?gunnerOptions(ctx):''}<div class="nv-edge" role="group" aria-label="Ventaja">${EDGES.map(([v,label])=>btn('edge',v,label,{active:aim.edge===v,cls:'nv-edge-'+v})).join('')}</div>
          <div class="nv-action-note">${text(hint(ctx))} ${btn('aimCancel','','Cancelar')}</div>`:''}`;
    }).join('');
    return section('weapons','Armas',`<div class="nv-weapon-list">${list}</div>`);
  }

  async function fly(id,pose) {
    const {n}=read();
    try { await network.requestAction(flightCommand(store,n,'naval',id,pose)); }
    catch(error) { if(!disposed) notify(error.message,'error'); return false; }
  }
  function useFallback() {
    if(disposed)return;
    view?.dispose();fallback=true;camera='top';view=createMap2D(surface,pick);lastMapKey='';refresh();
  }

  // --- Sheet of the selected ship (the token HUD of the naval scene) ---
  const step=(field,value,{min=0,max=99,label=field,sub=''}={})=>`<span class="nv-step" data-field="${field}"${sub?` data-sub="${text(sub)}"`:''}><small>${text(label)}</small>${btn('edit',value-1,'−',{disabled:busy||value<=min,title:label+' −1'})}<b>${value}</b>${btn('edit',value+1,'+',{disabled:busy||value>=max,title:label+' +1'})}</span>`;
  // Mount Rating (×1 Small Craft, ×2 Standard Vessel, ×3 Capital Vessel): chosen with one touch;
  // the book's value is marked.
  const mrPick=ship=>{const book=bookMR(ship), now=ship.mountRating||1;
    return `<div class="nv-row-btns nv-mr" role="group" aria-label="Mount Rating"><small>Mount Rating</small>${MOUNT_RATINGS.map(m=>btn('mr',m.value,'×'+m.value,{active:now===m.value,disabled:busy,cls:book===m.value?'nv-book':'',title:m.label+(book===m.value?' · según el libro':'')})).join('')}${book&&book!==now?`<small class="nv-mr-note">libro ×${book}</small>`:''}</div>`;};
  // The compact sheet lists only the damaged systems; the Keeper's edit view, all of them.
  // With the optional System Damage each Integrity step shows what it costs (2: −1, 1: −1 and Disadvantage).
  const systemsView=(systems,edit,rule=false)=>{
    const rows=Object.entries(systems||{}).filter(([,v])=>edit||v<3);
    const stage=v=>rule&&stageLabel(v)?' · '+stageLabel(v):'';
    return rows.length?`<div class="nv-systems">${rows.map(([key,v])=>edit?step('systems',v,{max:3,label:key+stage(v),sub:key}):`<span class="${v?'':'down'}">${text(key)} <b>${v}/3</b>${rule&&v&&stageLabel(v)?` <small>${text(stageLabel(v))}</small>`:''}</span>`).join('')}</div>`:'';
  };
  // The optional rule, turned on per scene by the Keeper; the players see that it is on.
  const ruleBtn=on=>btn('systemRule',on?'':'on',on?'Daño de sistemas: activo':'Daño de sistemas: no',{active:!!on,disabled:busy,title:'Regla opcional: un impacto de 3 o más de Casco daña un sistema (d8, o lo elige quien tenga datos). Integrity 2: −1 · 1: −1 y Desventaja · 0: fuera de servicio'});
  // Stealth (v2.73): the ship stays on the table with a cloak; «Ocultar» takes it off the players' view.
  const stealthBtn=on=>btn('stealth',on?'':'on',on?'Salir de sigilo':'Sigilo',{active:!!on,disabled:busy,title:'Camuflaje: la nave se ve como un reflejo con su silueta'});
  // Detected or not: an enemy in stealth stays cloaked; undetected the players do not see it at all.
  const detectBtn=c=>c.stealth?btn('detect',c.detected?'':'on',c.detected?'👁 Visible: sí':'Visible: no',{active:!!c.detected,disabled:busy,title:c.detected?'Detectada: los jugadores la ven con el camuflaje. Pulsa para que vuelva a ser invisible para ellos':'No detectada: los jugadores no la ven. Pulsa cuando la descubran (sensores superan su ocultación, un poder de Lux la revela)'}):'';
  const nameField=name=>`<input class="nv-name" data-name value="${text(name)}" maxlength="60" aria-label="Nombre de la nave">`;
  const sizeSelect=value=>`<label class="nv-size">Tamaño<vf-select class="hud-select" data-size>${SIZES.map(v=>`<option value="${v}" ${(value||1)===v?'selected':''}>${text(SIZE_LABELS[v])} ×${v}</option>`).join('')}</vf-select></label>`;
  const tokenOptions=(ctx,current,empty)=>`<option value="">${empty}</option>${ctx.s.tokens.filter(t=>crewEligible(t,ctx.s.activeMapId)).map(t=>`<option value="${text(t.id)}" ${current===t.id?'selected':''}>${text(t.name)}</option>`).join('')}`;
  // The player who controls the seated character, chosen right here (as in the Roster): in naval
  // combat the characters are not on the table to be opened from the map.
  const playerSelect=(ctx,tokenId)=>{
    const tok=tokenId&&ctx.s.tokens.find(t=>t.id===tokenId); if(!tok)return '';
    const players=ctx.s.players||[], current=tok.ownerId&&tok.ownerId!=='keeper'?tok.ownerId:'';
    return `<vf-select data-player="${text(tok.id)}" class="hud-select nv-player" aria-label="Jugador de ${text(tok.name)}" title="Jugador que controla a ${text(tok.name)}"><option value="" ${current?'':'selected'}>🎮 Sin jugador</option>${players.map(p=>`<option value="${text(p.id)}" ${p.id===current?'selected':''}>🎮 ${text(p.name)}</option>`).join('')}${current&&!players.some(p=>p.id===current)?'<option value="'+text(current)+'" selected disabled>🎮 Jugador desconectado</option>':''}</vf-select>`;
  };
  const folds=new Set();
  function section(key,label,html){
    return `<details class="nv-group" data-fold="${key}" ${folds.has(key)?'':'open'}><summary>${text(label)}</summary><div class="nv-group-body">${html}</div></details>`;
  }
  for(const host of [hud,dock])host.addEventListener('toggle',e=>{
    const key=e.target.dataset?.fold;
    if(key && e.target.isConnected){
      if(e.target.open)folds.delete(key);else folds.add(key);
    }
  },true);
  function dashboard(ctx,ship,own){
    const ev=own?crewEvasion(ship,ctx.n,ctx.s.tokens):ship.evasion;
    const base=own?evasionSources(ship,ctx.n,ctx.s.tokens).base:ev;
    const mr=ship.mountRating||1, arcs=ship.shieldArcs;
    const number=(field,label,value,min,max)=>ctx.keeper?`<label class="nv-limit">${label}<input type="number" min="${min}" max="${max}" data-stat="${field}" value="${value}" ${busy||ctx.paused?'disabled':''}></label>`:'';
    const adjust=(field,val,max,sub='')=>ctx.keeper?`<div class="nv-adjust" data-field="${field}" data-sub="${sub}">${btn('edit',val-1,'−',{disabled:busy||ctx.paused||val<=0,title:(ARCS[sub]||field)+' −1'})}${btn('edit',val+1,'+',{disabled:busy||ctx.paused||val>=max,title:(ARCS[sub]||field)+' +1'})}</div>`:'';
    const metric=(value,max)=>`<strong>${value}${max!=null?`<em>/${max}</em>`:''}</strong>`;
    const health=Math.max(0,Math.min(100,ship.hull*100/Math.max(1,ship.maxHull)));
    const main=`<div class="nv-dials">
      <div>${metric(ev)}<b>Evasion</b><span>${own?'Escena naval':'Evasión'}</span>${number('evasion','Base',base,1,40)}</div>
      <div><div class="nv-hull-meter" style="--pct:${health}%">${metric(ship.hull,ship.maxHull)}</div><b>Hull</b>${ctx.keeper?'':`<small>Major ${ship.major} · Severe ${ship.severe}</small>`}${adjust('hull',ship.hull,ship.maxHull)}</div>
      <div class="nv-heat">${metric(ship.heat,ship.heatCap)}<b>Heat</b>${adjust('heat',ship.heat,10000)}</div>
      <div class="nv-rating">${metric('×'+mr)}<b>Mount Rating</b>${ctx.keeper?mrPick(ship):''}</div>
    </div>`;
    const shields=['fore','aft','port','starboard'].map(arc=>{
      const v=arcs[arc],count=Math.max(v,arcs.maxPerArc);
      const pips=Array.from({length:Math.min(count,16)},(_,i)=>`<i class="${i<v?'filled':''}"></i>`).join('');
      return `<div><b>${ARCS[arc]}</b>${metric(v,arcs.maxPerArc)}<div class="nv-pips" aria-hidden="true">${count>16?'':pips}</div>${adjust('arcs',v,arcs.maxPerArc,arc)}</div>`;
    }).join('');
    const thresholds=number('major','Major',ship.major,1,ship.severe-1)+number('severe','Severe',ship.severe,ship.major+1,10000);
    return section('metrics','Estado',main+thresholds)+section('shields','Shield Arcs — Armor Slots',
      `<div class="nv-dials nv-shield-grid">${shields}</div>${number('maxPerArc','Max Slots',arcs.maxPerArc,0,100)}`);
  }
  function sheet(ctx,c,movable){
    const own=!c, npc=c?.kind==='ship',f=FAUNA[c?.kind];
    const ship=own?ctx.ship:ctx.keeper&&c.privateShip;
    const name=own?ctx.ship.name:c.name;

    const title=own?'Nave de la tripulación':npc?SHIP_SIDES[sideOf(c)]+' · Tier '+contactTier(c):f?.tier||PROPS[c.kind];
    const header=`<nav class="nv-tabs">${btn('principal','','Principal',{active:!advanced})}${btn('editing','','Avanzado',{active:advanced})}</nav>
      <header><small>${text(title)}</small>${!own?btn('select','own','Nuestra nave'):''}<h3 data-no-i18n>${text(name)}</h3></header>`;
    if(advanced){
      const add=ctx.keeper?`<div class="nv-row-btns">${btn('addShip','ship','+ Nave',{disabled:busy||ctx.paused||ctx.n.contacts.length>=64})}${btn('addShip','prop','+ Elemento',{disabled:busy||ctx.paused||ctx.n.contacts.length>=64})}</div>`:'';
      return header+add+(own?ownSheet(ctx,movable):contactSheet(ctx,c));
    }
    const status=[c?.hidden?'Oculta':'',c?.locked?'Sensor Lock':'',(own?ctx.n.stealth:c?.stealth)?'Sigilo':'',c?.visibleDamage?'Daños visibles':'',c?distanceLabel(ctx.n,'own',c.id):''].filter(Boolean);
    let html=header+(status.length?`<div class="nv-meta">${text(status.join(' · '))}</div>`:'');
    if(ship)html+=dashboard(ctx,ship,own);
    if(f)html+=creaturePanel(ctx,c);
    if(ctx.keeper&&isWreck(c?.kind))html+=section('energy','Energía residual',
      `<label class="nv-power-switch"><input type="checkbox" data-energy ${c.residualEnergy===false?'':'checked'} ${busy||ctx.paused?'disabled':''}> <span>Rayos y chispas</span></label>`);
    if(own||npc&&ctx.keeper||f?.attack&&ctx.keeper&&livingFauna(c))html+=weaponPanel(ctx,selected);
    if(!own&&!ctx.keeper&&combatant(c))html+=btn('select','own','Elegir arma');
    return html;
  }

  function creaturePanel(ctx,c){
    const f=FAUNA[c.kind],lev=c.kind==='leviathan';
    const states=[c.phase?'Phase Through':'',c.ink?'Ink Cloud':'',c.gravity?(c.gravity>3?'Zero-G':'1 G'):'',c.escape!=null?'Escape '+c.escape+'/4':'',c.songSilenced?'Silence the Song':'',exposedCore(c)?'Núcleo expuesto':''].filter(Boolean);
    const status=`<div class="nv-meta">${text(states.join(' · '))}</div>`;
    if(!livingFauna(c))return '<b>Derrotado</b>';
    if(!ctx.keeper)return status+(lev&&!exposedCore(c)?'<span>El exterior absorbe los impactos. Accede al núcleo.</span>':'');
    const members=ctx.s.tokens.filter(t=>Object.values(ctx.n.crew).includes(t.id)&&crewEligible(t,ctx.map.id));
    const crew=`<label class="nv-size">Tripulante<vf-select class="hud-select" data-power-member>${members.map(t=>`<option value="${text(t.id)}" ${member===t.id?'selected':''}>${text(t.name)}</option>`).join('')}</vf-select></label>`;
    const power=(key,label,blocked=false)=>btn('power',key,label,{disabled:busy||ctx.paused||c.hidden||blocked});
    const info=lev?`${exposedCore(c)?stat('HP',faunaHP(c),f.core,'#9ceaf0'):'<span>El exterior absorbe los impactos. Accede al núcleo.</span>'}`:
      `${stat('HP',faunaHP(c),f.hp,'#9ceaf0')}${stat('Stress',c.stress||0,f.stress,'#ffb964')}`;
    const vitals=section('vitals','Estado',info+status+(!lev||exposedCore(c)?`<small>Evasion ${f.evasion} · ${f.major} / ${f.severe}</small>`:''));
    const rule=s=>`<p class="nv-tip">${s}</p>`;
    if(lev){
      const escape=c.escape==null?'':`${rule('Escape · DC 15 · 1 por ronda · Ácido −1 Hull')}${['knowledge','finesse','strength'].map(t=>power('escape:'+t,t,c.escapeRound===ctx.n.round||!members.length)).join('')}`;
      return vitals+section('powers','Poderes',`${crew}${rule('Psychic Song · Presence DC 15 · +1 Stress / Dazed')}
        ${power('song','Psychic Song',c.songSilenced||c.songRound===ctx.n.round||!members.length)}
        ${power('silence','Silence the Song · Knowledge 20',!members.length||c.songSilenced)}
        ${power('navigate','Navigate the Wake · Finesse 25',!ctx.n.crew.pilot)}
        ${rule('Veil Wake · Instinct DC 20 · Fallo con Miedo −2 Hull')}
        <div class="nv-row-btns">${power('wake:towards','Acercar')}${power('wake:away','Alejar')}</div>
        ${rule('Swallow Whole · Engagement · Instinct DC 20 · −4 Hull')}
        ${btn('arm','swallow','Swallow Whole',{disabled:busy||!ctx.n.crew.pilot||c.band!=='Engagement'||c.escape!=null})}
        ${aim?.from===c.id?`<span>${text(hint(ctx))}</span>${btn('aimCancel','','Cancelar')}`:''}
        ${escape}${rule('The Heart Run → Deploy the Payload · Core Organism')}
        ${power('core',c.coreOpen?'Proteger núcleo':'Exponer núcleo',c.escape!=null)}`);
    }
    const extra=c.kind==='starEater'?`${rule('Phase Through · Inmune a daño físico hasta su próximo turno')}
      ${power('phase','Phase Through',c.phase)}${rule('Ink Cloud · 15+ damage · Close')}${power('ink','Ink Cloud',!c.inkReady)}`:'';
    return vitals+section('powers','Poderes',`${rule('Multi-Limb · 3 × Tentacle · Far')}
      ${crew}${power('gaze','Gaze of the Void',!members.length)}
      ${rule('Presence DC 20 · Stunned · '+(c.kind==='starEater'?'2':'2d6')+' Stress')}
      ${rule('Reality Warping · Far · Terreno difícil · 1d6')}
      ${power('gravity',c.gravity?'Reality Warping · '+c.gravity:'Reality Warping',!!c.gravity)}${extra}`);
  }

  function crewDetails(ship,disabled) {
    const field=(key,label)=>`<label class="nv-size">${label}<input class="hud-input" data-crew-field="${key}" maxlength="200" value="${text(ship[key])}"${disabled?' disabled':''}></label>`;
    const book=shipById(ship.catalogId);
    return `<div class="nv-identity">
      <label class="nv-size">Modelo 3D<vf-select class="hud-select" data-crew-model aria-label="Modelo 3D"${disabled?' disabled':''}>${modelOptions(ship.model)}</vf-select></label>
      ${sizeSelect(ship.size)}
      ${book?`<span class="nv-meta">Nave del libro · <b data-no-i18n>${text(book.name)}</b></span>`:field('hullClass','Clase de nave')}
      ${field('registry','Matrícula')}${field('homePort','Puerto base')}
      ${btn('fullShip','','Ficha completa')}
    </div>`;
  }
  function ownSheet(ctx,movable) {
    const {s,n,ship,keeper}=ctx, ev=evasionSources(ship,n,s.tokens);
    const crew=Object.entries(ROLES).map(([id,label])=>ctx.keeper&&crewOpen
      ?`<label>${label}<vf-select data-seat="${id}" class="hud-select">${tokenOptions(ctx,n.crew[id],'Sin asignar')}</vf-select>${playerSelect(ctx,n.crew[id])}</label>`
      :`<span><small>${label}</small>${text(s.tokens.find(t=>t.id===n.crew[id])?.name||'—')}${n.spent[id]?' <i title="Ya actuó esta ronda">✓</i>':''}</span>`).join('');
    const drive=`<div class="nv-row-btns"><small>Motor</small>${Object.keys(DRIVES).map(id=>btn('drive',id,id,{active:n.drive===id,disabled:busy||ctx.paused||n.drive===id})).join('')}</div>`;
    const dc=keeper?`<div class="nv-row-btns"><small>DC maniobra</small>${btn('dc','','Carta',{active:!Number.isInteger(n.maneuverDC),disabled:busy})}${DC_STEPS.map(v=>btn('dc',v,v,{active:n.maneuverDC===v,disabled:busy})).join('')}</div>`:'';
    const identity=keeper?section('identity','Identidad',nameField(ship.name)+crewDetails(ship,busy||ctx.paused))
      :`<span class="nv-meta">${text(MODEL_TYPES[visibleModel(ship.model)]?.label)}</span>`;
    const systems=`${systemsView(ship.systems,keeper,systemRule(n))}
      <span class="nv-meta">Base ${ev.base} · Instinct ${ev.instinct} · Motor ${ev.drive}${ev.maneuver?' · Maniobra '+ev.maneuver:''}${n.pilotEffect.exposed?' · '+ARCS[n.pilotEffect.exposed]+' expuesto':''}</span>
      ${keeper?drive+dc+`<div class="nv-row-btns">${stealthBtn(n.stealth)}${ruleBtn(systemRule(n))}</div>`:`<span class="nv-meta">Motor ${text(n.drive||'Cruise')}${Number.isInteger(n.maneuverDC)?' · DC maniobra '+n.maneuverDC:''}${systemRule(n)?' · Daño de sistemas (regla opcional)':''}</span>`}`;
    const seats=`<div class="nv-crew-list">${keeper?btn('seats','',crewOpen?'Listo':'Asignar puestos',{active:crewOpen}):''}<div class="nv-crew-grid">${crew}</div></div>`;
    return identity+section('systems','Sistemas',systems)+section('crew','Tripulación',seats)+
      (movable.includes('own')&&!fallback?'<p class="nv-tip">Arrastra la nave para moverla · Z altura · ↻ giro</p>':'');
  }
  // A scene element (v2.73): the Keeper edits everything in place, with no «Editar» step: its name,
  // what it is, its look and its scale. Moving and turning it is done on the map.
  function creatureSheet(c){
    const f=FAUNA[c.kind];
    if(!f)return '';
    const info='<p>'+text(faunaInfo(c.kind))+'</p>';
    if(!f.hp)return info;
    const track=(key,label,start)=>{
      const v=c[key]??start;
      return `<div class="nv-row-btns">${label} ${v}/${f[key]}
        ${btn(key,v-1,'−',{disabled:busy||!v})}${btn(key,v+1,'+',{disabled:busy||v>=f[key]})}</div>`;
    };
    return info+`<small>Evasión ${f.evasion} · Umbrales ${f.thresholds}</small>`+track('hp','HP',f.hp)+track('stress','Estrés marcado',0);
  }
  function propSheet(ctx,c) {
    const {keeper}=ctx, scale=Number.isFinite(c.size)?c.size:1, looks=PROP_LOOKS[c.kind];
    if(!keeper)return `<span class="nv-meta">${text(distanceLabel(ctx.n,'own',c.id))}</span>`;
    const options=(list,value)=>Object.entries(list).map(([id,label])=>`<option value="${text(id)}" ${id===value?'selected':''}>${text(label)}</option>`).join('');
    return `<header><small>ELEMENTO DE ESCENA${c.pinned?' · BLOQUEADO':''}${c.hidden?' · OCULTO':''}</small><input class="nv-name" data-name value="${text(c.name)}" maxlength="60" aria-label="Nombre del elemento"></header>
      ${creatureSheet(c)}
      <div class="nv-prop-fields">
        <label class="nv-size">Tipo<vf-select class="hud-select" data-prop="kind">${options(PROPS,c.kind)}</vf-select></label>
        ${looks?`<label class="nv-size">Aspecto<vf-select class="hud-select" data-prop="look">${c.kind==='wreck'?modelOptions(c.look||'corvette'):options(looks,c.look)}</vf-select></label>`:''}
        <label class="nv-scale"><span>Escala <b data-scale-out>×${scale.toFixed(1)}</b></span>
          <span class="nv-scale-row">${btn('scale',Math.max(PROP_SCALE.min,Math.round((scale-.1)*10)/10),'−',{disabled:busy||scale<=PROP_SCALE.min,title:'Más pequeño'})}<input type="range" data-scale min="${PROP_SCALE.min}" max="${PROP_SCALE.max}" step="${PROP_SCALE.step}" value="${scale}" aria-label="Escala del elemento">${btn('scale',Math.min(PROP_SCALE.max,Math.round((scale+.1)*10)/10),'+',{disabled:busy||scale>=PROP_SCALE.max,title:'Más grande'})}</span></label>
      </div>
      <div class="nv-row-btns">${btn('pin',c.pinned?'':'on',c.pinned?'🔒 Desbloquear':'Bloquear',{active:!!c.pinned,disabled:busy,title:'Bloqueado: no se mueve ni se selecciona en el mapa (ábrelo desde la lista)'})}${btn('scale',1,'Escala ×1',{disabled:busy||scale===1})}${btn('hide','',c.hidden?'Mostrar':'Ocultar',{disabled:busy})}${btn('remove','','Retirar',{disabled:busy,cls:'danger'})}</div>
      <p class="nv-tip">${c.pinned?'Bloqueado: el mapa lo ignora. Se abre desde la flota.':'Arrástralo en el mapa para moverlo · Z altura · ↻ giro'}</p>`;
  }
  function contactSheet(ctx,c) {
    if(isProp(c))return section('scene','Elemento de escena',propSheet(ctx,c));
    const label=MODEL_TYPES[visibleModel(c.model||'corvette')]?.label;
    if(!ctx.keeper)return `<span class="nv-meta">${text(label)} · ${text(distanceLabel(ctx.n,'own',c.id))}</span>`;
    const identity=`${nameField(c.name)}
      <label class="nv-size">Modelo 3D<vf-select class="hud-select" data-model>${modelOptions(c.model||'corvette')}</vf-select></label>
      ${sizeSelect(c.size)}
      <label class="nv-size">Piloto<vf-select class="hud-select" data-seat="contact">${tokenOptions(ctx,c.pilotId,'Solo Keeper')}</vf-select></label>
      <div class="nv-row-btns"><small>Bando</small>${Object.entries(SHIP_SIDES).map(([id,label])=>btn('side',id,label,{active:sideOf(c)===id,disabled:busy,cls:'nv-side-'+id})).join('')}</div>`;
    const controls=`<div class="nv-row-btns">${stealthBtn(c.stealth)}${detectBtn(c)}${btn('hide','',c.hidden?'Mostrar':'Ocultar',{disabled:busy})}${btn('remove','','Retirar',{disabled:busy,cls:'danger'})}</div>`;
    const mounts=c.privateShip?.weapons.map((id,index)=>{
      const w=contactWeapon(c.privateShip,index);
      const opts=MOUNT_ARCS.map(a=>`<option value="${a}" ${w.arc===a?'selected':''}>${a}</option>`).join('');
      return `<label class="nv-size">${text(w.name)}<vf-select data-mount="${index}" class="hud-select" ${fixedForward(w)||busy||ctx.paused?'disabled':''}>${opts}</vf-select></label>`;
    }).join('');
    return section('identity','Identidad',identity)+(mounts?section('mounts','Arcos de disparo',mounts):'')+section('systems','Sistemas',(c.privateShip?systemsView(c.privateShip.systems,true,systemRule(ctx.n)):'')+controls);
  }
  // --- The Keeper's damage window (as on the 2D table) ---
  function damageWindow(ctx) {
    const entry=ctx.keeper && ctx.n.pending?.[0];
    const waiting=entry?.dice?entry.id:'';
    if(waiting!==waitingFor){
      clearTimeout(recoveryTimer);
      waitingFor=waiting;canRecover=false;
      if(waiting)recoveryTimer=setTimeout(()=>{canRecover=true;refresh();},12000);
    }
    if (!entry) return '';
    if (entry.dice) {
      // The Keeper can finish an interrupted throw (disconnect, reload) without firing again.
      return `<aside class="nv-damage nv-card" role="status"><small>Tirando daño · ${entry.dice.qty}d${entry.dice.sides}</small>
        <h3>${text(entry.label)}</h3>${busy||!canRecover?'':btn('recoverDamage',entry.id,'Resolver sin 3D',{title:'Completar la tirada si el atacante se ha desconectado'})}</aside>`;
    }
    if (draft.id!==entry.id) draft={id:entry.id,raw:entry.raw,arc:entry.arc,system:'Weapons',informed:false};
    const own=entry.target==='own', contact=!own&&ctx.n.contacts.find(c=>c.id===entry.target), ship=own?ctx.ship:contact?.privateShip;
    const creature=livingFauna(contact);
    const hit=ship && resolveHullHit(ship,draft.arc,draft.raw,entry.damageType,entry.tags,own?ctx.n:ship,entry.pierceRegen,entry);
    // Optional System Damage: 3+ Hull in one hit. With data the attacker names the System (the
    // Keeper picks what the crew says, or for his ship); without data the d8 rolls on «Aplicar».
    const heavy=!creature&&ship&&systemRule(ctx.n)&&hit.lost>=SYSTEM_DAMAGE_LOSS&&ship.hull-hit.lost>0;
    const data=heavy&&hasData(ctx.n,entry.source,entry.target);
    const informed=data||draft.informed;
    const systemLine=heavy?`<div class="nv-param"><small>Daño de sistemas · ${informed?(entry.source==='own'?'elige la tripulación':'elige el atacante'):'d8 al aplicar (8: elige el atacante)'}</small>
      ${data?'':`<div class="nv-row-btns">${btn('dmgData','',draft.informed?'Con datos previos ✓':'Datos previos',{active:draft.informed,title:'El atacante conoce la nave (planos, misma clase, informante): elige el sistema en lugar de tirar'})}</div>`}
      <div class="nv-options">${SYSTEM_DIE.map(id=>btn('dmgSystem',id,id,{active:draft.system===id})).join('')}</div></div>`:'';
    return `<aside class="nv-damage nv-card" role="dialog" aria-label="Aplicar daño"><small>DAÑO PENDIENTE${ctx.n.pending.length>1?' · '+ctx.n.pending.length:''}</small>
      <h3>${text(own?ctx.ship.name:contact?.name||'Nave')}</h3><span class="nv-meta">${text(entry.label)}</span>
      ${entry.breakdown?`<span class="nv-meta">${text(entry.breakdown)}</span>`:''}
      <div class="nv-row-btns"><small>Daño</small>${btn('raw',draft.raw-5,'−5',{disabled:draft.raw<5})}${btn('raw',draft.raw-1,'−1',{disabled:draft.raw<1})}<b class="nv-big">${draft.raw}</b>${btn('raw',draft.raw+1,'+1')}${btn('raw',draft.raw+5,'+5')}</div>
      ${creature?`<p class="nv-preview">HP −${faunaDamage(contact,draft.raw,entry.damageType)} · ${faunaHP(contact)} HP</p>`:`<div class="nv-row-btns"><small>Arco</small>${Object.entries(ARCS).map(([id,label])=>btn('dmgArc',id,label,{active:draft.arc===id})).join('')}</div>
      <p class="nv-preview">${ship?`${entry.weaken?`Fire Discipline −2 Slots${hit.discipline?` · +${entry.fireBonus} ×${entry.fireMR} = +${hit.discipline}`:''}<br>`:''}${entry.breach?'Breach and Board +1<br>':''}Escudos absorben <b>${hit.absorbed}</b> · ${hit.toHull} vs ${hit.effectiveMajor}/${hit.effectiveSevere}<br>${hit.severity}${hit.armor?' · <span>Blindaje −1</span>':''}${hit.line?' · Ship of the Line −1':''} · Casco <b>−${hit.lost}</b> (${ship.hull} → ${ship.hull-hit.lost})`:'La nave ya no está en la escena'}</p>`}
      ${systemLine}
      <div class="nv-row-btns">${btn('apply','','Aplicar',{disabled:busy||(!ship&&!creature),cls:'primary'})}${btn('cancelDamage','','Cancelar',{disabled:busy})}</div></aside>`;
  }
  // --- Card options, asked only when the card needs them ---
  function params(card,ship) {
    const systems=Object.keys(ship.systems||{}), offline=systems.filter(k=>ship.systems[k]===0);
    const row=(label,body)=>`<div class="nv-param"><small>${label}</small><div class="nv-options">${body}</div></div>`;
    const choice=(act,list,value,labels={})=>list.map(id=>btn(act,id,labels[id]||id,{active:id===value})).join('');
    let html='',missing='';
    for(const p of card.params||[]){
      if(p==='arc')html+=row('Arco de la nave objetivo',choice('arc',Object.keys(ARCS),opt.arc,ARCS));
      if(p==='shield')html+=row('Arco a reforzar',choice('arc',Object.keys(ARCS),opt.arc,ARCS));
      if(p==='side')html+=row('Costado',choice('side',Object.keys(SIDES),opt.side,SIDES));
      if(p==='from')html+=row('Desde',choice('from',Object.keys(ARCS),opt.from,ARCS));
      if(p==='to')html+=row('Hacia',choice('to',Object.keys(ARCS),opt.to,ARCS));
      if(p==='system'){if(!systems.includes(opt.system))opt.system=systems[0]||'';html+=row('Sistema',choice('system',systems,opt.system));}
      if(p==='repair'){if(!offline.includes(opt.system))opt.system=offline[0]||'';html+=row('Sistema caído',offline.length?choice('system',offline,opt.system):'<span class="nv-muted">Ninguno</span>');if(!opt.system)missing='Ningún sistema fuera de servicio';}
      if(p==='overclock'){
        html+=row('Sobrecargar',choice('overclock',OVERCLOCK,opt.overclock));
        if(opt.overclock==='Weapons'){
          const ready=shipWeapons(ship).filter(w=>w.ready&&!/\bHeavy\b/i.test(w.tags));
          if(!ready.some(w=>String(w.index)===opt.mount))opt.mount=ready.length?String(ready[0].index):'';
          if(!ready.length)missing='Elige una montura sin Heavy.';
          else html+=row('Disparo doble',ready.map(w=>btn('mount',w.index,(w.index+1)+' · '+w.name,{active:String(w.index)===opt.mount})).join(''));
        }
      }
      if(p==='greater')html+=row('Versión',btn('greater','',greater?'Mayor · +1 Hope ✓':'Mayor · +1 Hope',{active:greater}));
      if(p==='greater' && greater)html+=row('Arco de la nave objetivo',choice('arc',Object.keys(ARCS),opt.arc,ARCS));
      if(p==='vision'){
        html+=row('Veil-Sight',choice('vision',['foresee','neural','restore'],opt.vision,{foresee:'Previsión',neural:'Daño neural',restore:'Restaurar sistema'}));
        if(opt.vision==='restore'){
          const damaged=systems.filter(k=>ship.systems[k]<3);
          if(!damaged.includes(opt.restore))opt.restore=damaged[0]||'';
          if(!opt.restore)missing='Elige un sistema dañado.';
          else html+=row('Sistema',choice('restore',damaged,opt.restore));
        }
      }
      if(p==='breach')html+=row('Breach and Board',choice('breach',['strike','board'],opt.breach,{strike:'Potenciar impacto',board:'Abordaje'}));
      if(p==='bridge')html+=row('Take the Bridge',choice('bridge',['steady','hail'],opt.bridge,{steady:'Tripulación −1 Stress',hail:'Reacción en mesa'}));
      if(p==='explore')html+=row('Find the Angle',choice('explore',['cover','scene'],opt.explore,{cover:'Cobertura +2',scene:'Resolver en mesa'}));
      if(p==='underFire')html+=row('Situación',btn('fire','',underFire?'Bajo fuego ✓':'Bajo fuego',{active:underFire}));
    }
    if(card.id==='op:reroute' && opt.from===opt.to)missing='Elige dos arcos distintos';
    return {html,missing};
  }
  const pilotReading=(card,n)=>card.role==='pilot' && card.play?.move && canUseReading(n,n.crew.pilot,card.contactId);
  const needsPop=(card,n)=>pilotReading(card,n) || (card.params||[]).length>0 || (card.role!=='keeper' && card.rolls && n.commandDice>0);
  const findCard=(ctx,ref)=>{
    if(!ref)return null;
    const contact=ctx.n.contacts.find(c=>c.id===ref.contactId);
    return seatCards(ctx,ref.role,contact||ctx.contact).find(c=>c.id===ref.cardId)||null;
  };
  function popover(ctx) {
    const card=findCard(ctx,pop);
    if(!card){pop=null;return '';}
    const {html,missing}=params(card,ctx.ship);
    const needsShip=card.params?.includes('enemy') || card.params?.includes('greater') || (card.params?.includes('vision') && opt.vision!=='restore');
    const foe=ctx.n.contacts.find(c=>c.id===pop.contactId);
    const targetLine=needsShip?'<p class="nv-tip">'+(foe?.kind==='ship'?'→ '+text(foe.name):'Elige una nave activa como objetivo.')+'</p>':'';
    const reading=pilotReading(card,ctx.n)?btn('pilotReading','','Read the Enemy · '+foe.name+' · +1d6',{active:!!pop.reading}):'';
    const command=card.role!=='keeper' && card.rolls && ctx.n.commandDice>0 ? `<div class="nv-param">${btn('command','',useCommand?`Dado de mando ✓ (${ctx.n.commandDice})`:`Usar dado de mando (${ctx.n.commandDice})`,{active:useCommand})}</div>`:'';
    const ok=card.ready && canAct(ctx,card.role) && !missing && (!needsShip || foe?.kind==='ship');
    const why=!card.ready?card.why:missing||(!canAct(ctx,card.role)?'No puedes actuar ahora':'');
    return `<div class="nv-pop nv-card" style="left:${pop.x}px;top:${pop.y}px" role="dialog" aria-label="${text(card.name)}"><header><small>${text(card.foot)}</small><h3>${text(card.name)}</h3>${card.rollText?`<span class="nv-roll">${text(card.rollText)}</span>`:''}</header>
      <p class="nv-rule" data-no-i18n>${text(card.text)}</p>${targetLine}${html}${reading}${command}
      <div class="nv-row-btns">${btn('play','','Jugar',{disabled:!ok,cls:'primary'})}${btn('close','','Cerrar')}${why?`<span class="nv-why">${text(why)}</span>`:''}</div></div>`;
  }
  function deckHtml(ctx) {
    const list=decks(ctx);
    if(!list.length) return !ctx.keeper&&!ctx.mine.length?'<div class="nv-decks"><p class="nv-tip nv-card">Tu personaje no ocupa ningún puesto. El Keeper te lo asigna.</p></div>':'';
    return `<div class="nv-decks" role="group" aria-label="Cartas de la tripulación">${list.map(d=>{
      const usable=d.cards.filter(c=>c.ready&&canAct(ctx,c.role)).length;
      return `<div class="nv-deck ${openDeck===d.id?'open':''}" data-deck="${d.id}"><div class="nv-fan" style="--n:${d.cards.length}">${d.cards.map((c,i)=>
        `<button type="button" class="vf-card nv-hand-card ${c.ready&&canAct(ctx,c.role)?'':'unaffordable'}" data-nav="card" data-value="${text(c.role+'|'+c.id)}" style="--i:${i}" aria-label="${text(c.name)}${c.ready?'':' · '+text(c.why)}">${cardFace(c)}</button>`).join('')}</div>
        <button type="button" class="nv-pile" data-nav="deck" data-value="${text(d.id)}" aria-expanded="${openDeck===d.id}" style="--ink:${d.cards[0].color}"><span class="nv-stack" aria-hidden="true"><i></i><i></i><i></i></span><b>${text(d.label)}</b><small>${text(d.who)}${d.id===d.role&&ctx.n.spent[d.role]?' ✓':''} · ${usable}/${d.cards.length}</small></button></div>`;
    }).join('')}</div>`;
  }

  // Saving on blur must not replace the field or button being clicked before click fires.
  let sheetPress=false;
  function releaseSheet(){
    window.removeEventListener('pointerup',releaseSheet,true);
    window.removeEventListener('pointercancel',releaseSheet,true);
    window.removeEventListener('blur',releaseSheet);
    if(sheetPress && !disposed)setTimeout(()=>{sheetPress=false;refresh();},0);
  }
  dock.addEventListener('keydown',e=>{
    if(e.key==='Tab' && e.target.matches('input') && !sheetPress){
      sheetPress=true;
      releaseSheet();
    }
  });
  dock.addEventListener('pointerdown',()=>{
    if(!dock.contains(document.activeElement)||!document.activeElement.matches('input'))return;
    sheetPress=true;
    window.addEventListener('pointerup',releaseSheet,true);
    window.addEventListener('pointercancel',releaseSheet,true);
    window.addEventListener('blur',releaseSheet);
  },true);

  function refresh(){
    if(disposed || !store.getActiveMap()?.naval)return;
    const ctx=read(), {s,n,ship,keeper,paused}=ctx;
    if(aim?.from==='own' && aim.actorId!==n.crew[aim.role])aim=null;
    if(aim?.reading && !canUseReading(n,aim.actorId,aim.reading))delete aim.reading;
    if(aim && (aim.from!==selected || aim.role==='keeper'&&!keeper || aim.id && aim.id!=='own'&&!n.contacts.some(c=>c.id===aim.id&&combatant(c))))aim=null;
    const movable=movableShips(store,n);
    const aimed=aiming(ctx), reach=reachOf(ctx);
    const mapKey=JSON.stringify([movable,n,s.userRole,ship.name,ship.model,ship.shieldArcs,ship.size,ship.weapons,selected,target,keeper,labelsOff,aimed,reach]);
    if(view && lastMapKey!==mapKey){lastMapKey=mapKey;view.update({ n,ship,movable,selected,role:'',target,arc:null,keeper,labels:!labelsOff,aimed,reach });}
    root.classList.toggle('aiming',!!aim);
    if(aim?.id && window.innerWidth<=1024 && document.querySelector('#main_right_sidebar.open'))document.getElementById('sidebar_close_btn')?.click();
    if(deferWhileSelecting(dock,refresh)||deferWhileSelecting(hud,refresh))return; // the 3D view is up to date; the HUD waits for the open list
    if(sheetPress && keeper)return;
    // Keep typed names and registry details intact during room sync.
    if(keeper && (dock.contains(document.activeElement)||hud.contains(document.activeElement)) && document.activeElement.matches('input')){
      if(!typing){typing=true;document.activeElement.addEventListener('blur',()=>{typing=false;setTimeout(refresh);},{once:true});}
      return;
    }
    const focus=document.activeElement,focusKey=(dock.contains(focus)||hud.contains(focus))?[focus?.dataset?.nav,focus?.dataset?.value]:null;
    const sel=selected==='own'?null:n.contacts.find(c=>c.id===selected);
    const modes=[...n.contacts.filter(c=>c.escape!=null).map(c=>`Escape ${c.escape}/4`),n.drive&&n.drive!=='Cruise'?'Motor '+n.drive:'',n.commandDice?'Dados de mando '+n.commandDice:'',Number.isInteger(n.maneuverDC)?'DC maniobra '+n.maneuverDC:''].filter(Boolean).map(m=>`<span class="nv-mode">${text(m)}</span>`).join('');
    const note=paused?'Sala en pausa · esperando al Keeper':busy?'Resolviendo…':n.note;
    const html=sanitizeHTML(`<div class="nv-top"><div class="nv-top-left"><span class="nv-overline">Combate espacial · Ronda ${n.round}</span>${modes}
        <div class="nv-card">${btn('list','','Ficha y roster')}</div></div>
      <div class="nv-cam">${btn('camera','orbital','Orbital',{active:camera==='orbital',disabled:fallback})}${btn('camera','top','Cenital',{active:camera==='top'})}${fallback?'':btn('camera','detail','Enfocar',{active:camera==='detail'})}${btn('labels','','Textos',{active:!labelsOff,title:'Mostrar u ocultar los textos de la escena (V)'})}</div></div>
    ${aim?`<div class="nv-aim nv-card" role="status"><b>${text(aim.name)}</b> · <span>${text(hint(ctx))}</span> ${aimed?.needsLock && lockStation(ctx)?btn('lockTarget','','Sensor Lock · DC '+lockDC(aim.id==='own'?crewTier(ctx.ship):contactTier(ctx.n.contacts.find(c=>c.id===aim.id))),{disabled:busy||paused}):''} ${btn('aimCancel','','Cancelar')}</div>`:note?`<div class="nv-note">${text(note)}</div>`:''}
    <aside class="nv-sel nv-card ${sel?(sel.kind!=='ship'?'beacon':sideOf(sel)):'own'}" aria-label="Ficha de la nave seleccionada">${sheet(ctx,sel,movable)}</aside>
    ${damageWindow(ctx)}${deckHtml(ctx)}${pop?popover(ctx):''}`);
    // Nothing changed (another sync of the room): keep the HUD as it is, hover and all.
    if(html===lastHud && hud.childElementCount)return;
    lastHud=html;hud.innerHTML=html;
    if(pane) dock.replaceChildren(hud.querySelector('.nv-sel'));
    if(focusKey?.[0]) [...dock.querySelectorAll('button'),...hud.querySelectorAll('button')].find(b=>b.dataset.nav===focusKey[0] && b.dataset.value===focusKey[1])?.focus({preventScroll:true});
    if(n.note!==lastLive){live.textContent=n.note;lastLive=n.note;}
  }

  // The same roll banner as the 2D table (overlay over the 3D dice, and the callout for the rest
  // of the table). An attack says whether it landed without giving away the Evasion.
  function announce(result,{label,who,station,faces,creature,secret=false}) {
    const dice=window.veilDiceRoller;
    if(!dice?.announceRoll || result.hopeVal==null)return;
    const attack=result.dc==null && result.navalHit!=null, keeperRoll=!!result.keeperD20;
    const sign=v=>(v<0?' − ':' + ')+Math.abs(v);
    const edge=result.advVal?sign(result.advVal)+' (d6)':result.disadvVal?sign(-result.disadvVal)+' (d6)':'';
    const base=keeperRoll?`d20 [${result.d20}]`:`Hope [${result.hopeVal}] + Fear [${result.fearVal}]`;
    const mod=result.total-(keeperRoll?result.d20:result.hopeVal+result.fearVal)-(result.advVal||0)+(result.disadvVal||0);
    const outcome=result.isCritical?'CRÍTICO':attack||keeperRoll?(result.navalHit?'IMPACTO':'FALLO'):result.outcomeTitle;
    if(attack && station && result.traitName) {
      label+=' · '+(result.traitName==='knowledge'?'Knowledge':'Finesse');
      if(result.experienceMod)label+=' · '+result.experienceLabel+' +'+result.experienceMod;
    }
    dice.announceRoll({label,playerName:keeperRoll?'Keeper':store.state.userName||'Jugador',tokenName:who,actorName:who,skill:station?ROLES[station]:creature?'Criatura':'Nave enemiga',
      modifiers:`${base}${mod?sign(mod):''}${edge} = ${result.total}${result.dc!=null?' vs DC '+result.dc:''}`,value:result.total,total:result.total,outcome,
      ...(keeperRoll?{}:{hope:result.hopeVal,fear:result.fearVal}),crit:!!result.isCritical,
      rolls:keeperRoll?[{value:result.d20,sides:20,role:'Attack'},...(result.advVal||result.disadvVal?[{value:result.advVal||result.disadvVal,sides:6,role:result.advVal?'Advantage':'Disadvantage'}]:[])]
        :[{value:result.hopeVal,sides:12,role:'Hope'},{value:result.fearVal,sides:12,role:'Fear'},...(result.advVal||result.disadvVal?[{value:result.advVal||result.disadvVal,sides:6,role:result.advVal?'Advantage':'Disadvantage'}]:[])],
      style:'overlay'},{rolled3D:!!faces,secret});
  }
  function announceDamage(damage, rolled3D) {
    const { attacker, target, weapon, formula, values, sides, rule, raw, secret } = damage;
    window.veilDiceRoller?.announceRoll?.({
      label: `Daño · ${attacker} → ${target}`, actorName: attacker, tokenName: attacker,
      playerName: store.state.userName || (read().keeper ? 'Keeper' : 'Jugador'),
      skill: `Daño → ${target}`, outcome: [weapon, rule].filter(Boolean).join(' · '),
      modifiers: damage.breakdown, formula, value: raw, total: raw, navalDamageId: damage.id,
      rolls: values.map(value => ({ value, sides, role: 'Damage' })), style: 'overlay',
      ...(secret ? { visibility: 'keeper' } : {})
    }, { rolled3D, secret });
  }

  async function throwDamage(payload, spec) {
    const { id, qty, sides, weapon } = spec;
    const pause = window.veilDiceRoller?.attackToDamagePause ?? 1600;
    if (pause) await new Promise(resolve => setTimeout(resolve, pause));
    if (disposed || store.getActiveMap()?.id !== payload.mapId) return;
    const groups = [{ qty, sides, role: 'Damage', theme: 'vfDamage' }];
    const faces = await window.veilDiceRoller?.roll3D?.(groups, `Daño · ${weapon}`);
    if (disposed || store.getActiveMap()?.id !== payload.mapId) return;
    // The host uses only the faces. The weapon, multiplier and target belong to the hit.
    const { navalDamage } = await network.requestAction({
      type: payload.type, mapId: payload.mapId, order: 'rollDamage', pendingId: id,
      ...(payload.actorId ? { actorId: payload.actorId } : {}), ...(faces ? { faces } : {})
    });
    if (!disposed && navalDamage) announceDamage(navalDamage, !!faces);
  }

  async function send(order,extra={},{station=null,rolls=false,label=''}={}) {
    if(busy || disposed)return;
    const {map,n,ship}=read();
    const payload={type:station?'NAVAL_STATION':'NAVAL_KEEPER',mapId:map.id,round:n.round,revision:n.revision,order,contactId:target,
      ...(station?{station,actorId:n.crew[station]}:{}),...extra};
    let repeat=false;
    busy=true;refresh();
    try{
      const attack=['fire','enemyFire','faunaFire'].includes(order) || order==='act' && GUNNERS.includes(station);
      if((station && rolls) || order==='sensorLock'){
        const contact=n.contacts.find(c=>c.id===payload.contactId);
        const groups=[{qty:1,sides:12,role:'Hope',theme:'vfHope'},{qty:1,sides:12,role:'Fear',theme:'vfFear'}];
        // The d6 of Advantage or Disadvantage (they cancel each other, as the rules do).
        const weapon=attack && shipWeapons(ship)[payload.weapon];
        const range=weapon && contact && shotRange(n,'own',contact.id,weapon,ship);
        const adv=!!payload.useReading || !!(attack && (range?.locked || n.pilotEffect.aim || n.pilotEffect.flankId===contact?.id)) || payload.edge==='advantage';
        const dis=!!station && (ship.hull<=2 || !!range?.disadvantage || payload.edge==='disadvantage' ||
          ((station==='sensors'||order==='sensorLock')&&n.contacts.some(c=>c.escape!=null)));
        if(adv!==dis) groups.push({qty:1,sides:6,role:adv?'Advantage':'Disadvantage',theme:'vfNeutral'});
        const faces=await window.veilDiceRoller?.roll3D?.(groups,label||ROLES[station]);if(Array.isArray(faces))payload.faces=faces;
      }
      // The Keeper rolls an enemy ship's d20 in 3D too, with the d6 when it has the edge.
      if(!station && ['enemyMove','enemyFire','faunaFire'].includes(order)){
        const contact=n.contacts.find(c=>c.id===payload.contactId);
        const groups=[{qty:1,sides:20,role:'Attack',theme:'vfNeutral'}];
        const atCrew=!payload.targetId || payload.targetId==='own';
        const range=order==='enemyFire' && shotRange(n,contact.id,payload.targetId||'own',contactWeapon(contact.privateShip,payload.mount??contact.privateShip.weapons.indexOf(payload.weapon)),ship);
        const adv=order!=='enemyMove' && (!!range?.locked || (atCrew && contact && n.thread?.id!==contact.id && n.pilotEffect.exposed && n.pilotEffect.exposed===arcFacing(n,'own',contact.id)) || payload.edge==='advantage');
        const dis=order!=='enemyMove' && (!!range?.disadvantage || payload.edge==='disadvantage');
        if(adv!==dis) groups.push({qty:1,sides:6,role:adv?'Advantage':'Disadvantage',theme:'vfNeutral'});
        const faces=await window.veilDiceRoller?.roll3D?.(groups,(contact?.name||'')+' · '+label);if(Array.isArray(faces))payload.faces=faces;
      }
      if(disposed || store.getActiveMap()?.id!==map.id)return;
      if((attack && payload.faces) || (order==='class' && payload.power==='neural' && window.veilDiceRoller?.roll3D))payload.damage3D=true;
      if((attack || (order==='class' && payload.power==='neural') || order==='enemyMove' || order==='sensorLock') && window.veilDiceRoller?.rollVisibility?.()==='keeper')payload.visibility='keeper';
      const result=await network.requestAction(payload);
      if(disposed || store.getActiveMap()?.id!==map.id)return;
      if(order==='faunaFire' && payload.weapon==='multi' && selected===payload.contactId){
        const c=read().n.contacts.find(x=>x.id===selected);
        if(c?.multiLeft)aim={from:c.id,role:'keeper',cardId:'multi',name:'Multi-Limb · '+c.multiLeft,edge:'normal',id:null};
      }
      if(order==='addFighter' && result.contactId) selected=target=result.contactId;
      if(station)useCommand=false;
      if(result.hopeVal!=null && result.dc!=null)window.veilDiceRoller?.showResult?.(result);
      if(result.hopeVal!=null){
        const keeperRoll=!station, who=keeperRoll?n.contacts.find(c=>c.id===payload.contactId)?.name||'':store.state.tokens.find(t=>t.id===payload.actorId)?.name||'';
        const edgeLabel=attack && (result.advVal ? EDGE_LABEL.advantage : result.disadvVal ? EDGE_LABEL.disadvantage : '');
        announce(result,{label:(label||result.navalOutcome)+(edgeLabel?' · '+edgeLabel:''),who,station,faces:payload.faces,creature:order==='faunaFire',secret:result.visibility==='keeper' || payload.visibility==='keeper'});
      }
      if(result.damageThrow)await throwDamage(payload,result.damageThrow);
      else if(result.navalDamage)announceDamage(result.navalDamage,false);
      if(!disposed)live.textContent=result.navalOutcome;
      repeat=order==='fire' && Number.isInteger(result.repeatMount) && result.repeatMount===payload.weapon;
    }catch(error){notify(error.message,'error');if(!disposed)live.textContent=error.message;}
    finally{busy=false;refresh();}
    // A second independent roll consumes neither the first attack's Lock nor its Command Die again.
    if(repeat && !extra.secondShot && !disposed && store.getActiveMap()?.id===map.id){
      const ctx=read();
      if(ctx.n.round===payload.round && ctx.n.crew[station]===payload.actorId &&
         ctx.n.contacts.some(c=>c.id===payload.contactId && combatant(c)) &&
         shipWeapons(ctx.ship)[payload.weapon]?.name===shipWeapons(ship)[payload.weapon]?.name){
        await send('fire',{...extra,experienceKey:undefined,command:false,secondShot:true,
          useReading:!!extra.useReading && canUseReading(ctx.n,payload.actorId,payload.contactId)},{station,rolls:true,label:label+' · Overclock'});
      }
    }
  }
  function play(card,shotEdge='normal',shot=null) {
    aim=null;
    const ctx=read();
    if(!card || !card.ready || !canAct(ctx,card.role))return;
    const applyReading=pilotReading(card,ctx.n) && pop?.reading;
    pop=null;
    const p=card.play, contactId=card.contactId||target, withEdge=card.weapon&&shotEdge!=='normal'?{edge:shotEdge}:{};
    const label=card.name;
    if(card.role==='keeper'){send(p.order,{contactId,move:p.move,weapon:p.weapon,...(p.mount!=null?{mount:p.mount}:{}),...(p.targetId?{targetId:p.targetId}:{}),...withEdge},{label});return;}
    if(p.order==='drive'){send('drive',{drive:p.drive},{station:card.role});return;}
    const extra={...p,...withEdge,contactId,arc:card.params?.includes('side')?opt.side:opt.arc,from:opt.from,to:opt.to,underFire,command:useCommand&&!!card.rolls};
    if(card.params?.includes('system')||card.params?.includes('repair'))extra.system=opt.system;
    if(card.params?.includes('overclock')){
      extra.system=opt.overclock;
      if(opt.overclock==='Weapons')extra.mount=Number(opt.mount);
    }
    if(card.params?.includes('greater'))extra.greater=greater;
    if(card.params?.includes('vision')){
      extra.power=opt.vision;
      if(opt.vision==='restore')extra.system=opt.restore;
    }
    if(card.params?.includes('explore'))extra.power=opt.explore;
    if(card.params?.includes('breach'))extra.power=opt.breach;
    if(card.params?.includes('bridge'))extra.power=opt.bridge;
    if(applyReading)extra.useReading=true;
    if(p.order==='fire' && shot) {
      extra.trait=shot.trait;
      if(shot.experienceKey)extra.experienceKey=shot.experienceKey;
      if(shot.reading===contactId)extra.useReading=true;
    }
    send(p.order,extra,{station:card.role,rolls:!!card.rolls || extra.command,label});
  }
  // Pressing a card: straight to the table, or a small window first when it asks for options.
  function choose(ref,point) {
    const [role,cardId]=ref.split('|'), ctx=read();
    const card=decks(ctx).flatMap(d=>d.cards).find(c=>c.role===role && c.id===cardId);
    if(!card)return;
    if(!card.ready || !canAct(ctx,card.role)){notify(card.why||'No puedes actuar ahora','info');return;}
    if(card.weapon){arm(role==='keeper'?card.contactId:'own',card.id);showSheet();return;}
    aim=null;
    if(needsPop(card,ctx.n)){
      const w=root.clientWidth||800,h=root.clientHeight||600;
      pop={role,cardId,contactId:card.contactId,x:Math.min(Math.max(point.x-150,8),Math.max(8,w-316)),y:Math.min(Math.max(point.y-260,8),Math.max(8,h-330))};
      openDeck=null;refresh();return;
    }
    play(card);
  }
  function edit(button) {
    const stepper=button.closest('[data-field]'), field=stepper?.dataset.field, sub=stepper?.dataset.sub, value=Number(button.dataset.value);
    if(!field || !Number.isInteger(value))return;
    send('edit',{contactId:selected,patch:sub?{[field]:{[sub]:value}}:{[field]:value}});
  }
  hud.onclick=e=>{
    const b=e.target.closest('button[data-nav]');if(!b || b.disabled)return;
    const {nav,value}=b.dataset, point=pointIn(e);
    if(nav==='card'){choose(value,point);return;}
    if(nav==='play'){play(findCard(read(),pop));return;}
    if(nav==='close'){pop=null;useCommand=false;}
    if(nav==='lockTarget' && aim?.id){
      const ctx=read(), role=lockStation(ctx);
      if(!role||!aiming(ctx)?.needsLock)return;
      if(role==='keeper')send('sensorLock',{contactId:aim.from,targetId:aim.id},{label:'Sensor Lock'});
      else send('sensorLock',{contactId:aim.id},{station:role,rolls:true,label:'Sensor Lock'});
      return;
    }
    if(nav==='aimCancel')aim=null;
    if(nav==='arm'){arm(selected,value);return;}
    if(nav==='pilotReading' && pop)pop.reading=!pop.reading;
    if(nav==='gunTrait' && aim)aim.trait=value;
    if(nav==='useReading' && aim)aim.reading=aim.reading?null:read().n.reading?.id;
    if(nav==='edge' && aim){
      aim.edge=value;aim.id=null;
      if(window.innerWidth<=1024)document.getElementById('sidebar_close_btn')?.click();
    }
    if(nav==='power'){
      const [power,option]=value.split(':');
      const memberId=dock.querySelector('[data-power-member]')?.value;
      aim=null;
      send('faunaPower',{contactId:selected,power,...(memberId?{memberId}:{}),
        ...(power==='escape'?{trait:option}:power==='wake'?{direction:option}:{})});
      return;
    }
    if(nav==='side'){send('edit',{contactId:selected,patch:{side:value}});return;}
    if(nav==='deck')openDeck=openDeck===value?null:value;
    if(nav==='select'){aim=null;pick(value);return;}
    if(nav==='list'){showSheet();return;}
    if(nav==='principal'||nav==='editing'){
      advanced=nav==='editing';
      aim=null;pop=null;refresh();return;
    }
    if(nav==='addShip'){import('./addShipDialog.js').then(m=>m.openAddShip({tab:value})).catch(error=>notify(error.message,'error'));return;}
    if(nav==='camera'){camera=value;view?.camera(camera);}
    if(nav==='labels'){toggleLabels();return;}
    if(nav==='edit'){edit(b);return;}
    if(nav==='mr'){const ctx=read(),mr=Number(value),now=selected==='own'?ctx.ship:ctx.n.contacts.find(c=>c.id===selected)?.privateShip;
      if(now && (now.mountRating||1)!==mr)send('edit',{contactId:selected,patch:{mountRating:mr}});return;}
    if(nav==='scale'){send('edit',{contactId:selected,patch:{size:Number(value)}});return;}
    if((nav==='hp'||nav==='stress')&&FAUNA[read().n.contacts.find(c=>c.id===selected)?.kind]){send('edit',{contactId:selected,patch:{[nav]:Number(value)}});return;}
    if(nav==='pin'){send('edit',{contactId:selected,patch:{pinned:value==='on'}});return;}
    if(nav==='stealth'){send('edit',{contactId:selected,patch:{stealth:value==='on'}});return;}
    if(nav==='detect'){send('edit',{contactId:selected,patch:{detected:value==='on'}});return;}
    if(nav==='hide'){const c=read().n.contacts.find(x=>x.id===selected);send('edit',{contactId:selected,patch:{hidden:!c?.hidden}});return;}
    if(nav==='remove'){const id=selected;selected='own';send('reserve',{contactId:id});return;}
    if(nav==='seats')crewOpen=!crewOpen;
    if(nav==='fullShip' && selected==='own' && read().keeper){
      window.dispatchEvent(new CustomEvent('veil:open_sidebar_tab',{detail:{tab:'ship'}}));
      document.getElementById('sidebar_content_root')?.scrollTo?.(0,0);
      return;
    }
    if(nav==='drive'){send('drive',{drive:value});return;}
    if(nav==='dc'){send('dc',{dc:value===''?null:Number(value)});return;}
    if(nav==='raw')draft.raw=Math.max(0,Math.min(999,Number(value)||0));
    if(nav==='dmgArc')draft.arc=value;
    if(nav==='recoverDamage'){send('rollDamage',{pendingId:value});return;}
    if(nav==='apply'){send('applyDamage',{pendingId:draft.id,raw:draft.raw,arc:draft.arc,system:draft.system,informed:draft.informed});return;}
    if(nav==='dmgSystem')draft.system=value;
    if(nav==='dmgData')draft.informed=!draft.informed;
    if(nav==='systemRule'){send('systemDamage',{on:value==='on'});return;}
    if(nav==='cancelDamage'){send('cancelDamage',{pendingId:draft.id});return;}
    if(['arc','side','from','to','system','overclock','vision','restore','explore','mount','breach','bridge'].includes(nav))opt[nav]=value;
    if(nav==='greater')greater=!greater;
    if(nav==='command')useCommand=!useCommand;
    if(nav==='fire')underFire=!underFire;
    refresh();
  };
  // A deck opens while the pointer rests on it (like the 2D hand) and closes shortly after it leaves.
  hud.addEventListener('pointerover',e=>{
    const deck=e.target.closest?.('.nv-deck');if(!deck)return;
    clearTimeout(deckTimer);
    if(openDeck!==deck.dataset.deck){openDeck=deck.dataset.deck;hud.querySelectorAll('.nv-deck').forEach(d=>d.classList.toggle('open',d===deck));}
  });
  hud.addEventListener('pointerout',e=>{
    const deck=e.target.closest?.('.nv-deck');if(!deck || deck.contains(e.relatedTarget))return;
    clearTimeout(deckTimer);
    deckTimer=setTimeout(()=>{if(openDeck===deck.dataset.deck){openDeck=null;hud.querySelectorAll('.nv-deck.open').forEach(d=>d.classList.remove('open'));}},260);
  });
  // The scale slider shows its value while it moves and applies it on release.
  for(const host of [hud,dock])host.addEventListener('input',e=>{if(e.target.matches('[data-scale]')){const out=host.querySelector('[data-scale-out]');if(out)out.textContent='×'+Number(e.target.value).toFixed(1);}});
  hud.onchange=e=>{
    const experience=e.target.closest('[data-gun-exp]');
    if(experience && aim?.from==='own'){
      aim.experienceKey=experience.value||null;
      refresh();return;
    }
    lastHud=''; // the field now shows the new value: the next redraw must rewrite it (even if refused)
    if(e.target.matches('[data-scale]')){const size=Number(e.target.value);e.target.blur();send('edit',{contactId:selected,patch:{size}});return;}
    if(e.target.matches('[data-energy]')){send('edit',{contactId:selected,patch:{residualEnergy:e.target.checked}});return;}
    const prop=e.target.closest('[data-prop]');
    if(prop){send('edit',{contactId:selected,patch:{[prop.dataset.prop]:prop.value}});return;}
    if(e.target.closest('[data-size]')){send('edit',{contactId:selected,patch:{size:Number(e.target.closest('[data-size]').value)}});return;}
    const detail=e.target.closest('[data-crew-model],[data-crew-field]');
    if(detail){
      const ctx=read();
      if(selected!=='own'||!ctx.keeper||!advanced||ctx.paused||busy)return;
      const key=detail.hasAttribute('data-crew-model')?'model':detail.dataset.crewField;
      const value=detail.value.trim();
      if(value!==(ctx.ship[key]??''))send('edit',{contactId:'own',patch:{[key]:value}});
      return;
    }
    const mount=e.target.closest('[data-mount]');
    if(mount){send('edit',{contactId:selected,patch:{mount:{index:Number(mount.dataset.mount),arc:mount.value}}});return;}
    const npcModel=e.target.closest('[data-model]');
    if(npcModel){send('edit',{contactId:selected,patch:{model:npcModel.value}});return;}
    if(e.target.closest('[data-power-member]')){member=e.target.closest('[data-power-member]').value;return;}
    if(e.target.matches('[data-stat]')){
      const el=e.target;
      if(el.value && el.checkValidity())send('edit',{contactId:selected,patch:{[el.dataset.stat]:Number(el.value)}});
      else{el.blur();refresh();}
      return;
    }
    if(e.target.matches('[data-name]')){const name=e.target.value.trim();if(name)send('edit',{contactId:selected,patch:{name}});return;}
    const player=e.target.closest('[data-player]');
    if(player){const tok=store.state.tokens.find(t=>t.id===player.dataset.player);try{store.assignTokenControllers(player.dataset.player,player.value?[player.value]:[]);const p=(store.state.players||[]).find(x=>x.id===player.value);notify(p?`🎮 ${p.name} controla a «${tok?.name}».`:`🎮 «${tok?.name}» queda sin jugador (solo Keeper).`);}catch(error){notify(error.message,'error');}return;}
    const seat=e.target.closest('[data-seat]');
    if(seat?.dataset.seat==='contact')send('assignPilot',{contactId:selected,assignment:seat.value});
    else if(seat)send('assign',{station:seat.dataset.seat,assignment:seat.value});
  };
  hud.onkeydown=e=>{if(e.key==='Enter' && e.target.matches('[data-name],[data-stat],[data-crew-field]'))e.target.blur();};
  dock.onclick=hud.onclick;
  dock.onchange=hud.onchange;
  dock.onkeydown=hud.onkeydown;
  root.addEventListener('pointerdown',e=>{
    if(pop&&!e.target.closest?.('.nv-pop')){pop=null;lastHud='';hud.querySelector('.nv-pop')?.remove();}
  },true);
  const onKey=e=>{if(e.key==='Escape'&&(pop||aim)){pop=null;aim=null;refresh();}};
  window.addEventListener('keydown',onKey);
  // Captured before the table's shortcuts: in the naval scene V is the texts, not the 2D tools.
  const onLabels=e=>{
    if(e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.key?.toLowerCase()!=='v')return;
    if(document.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]') || e.target.closest?.('vf-select,.orbital-listbox,.veil-modal-backdrop'))return;
    e.preventDefault();toggleLabels();
  };
  window.addEventListener('keydown',onLabels,true);
  // Only decks and damage remain movable on the map.
  import('../movablePanel.js').then(({ makeMovable })=>{
    if(disposed)return;
    for(const [name,sel] of [['naval-decks','.nv-decks'],['naval-damage','.nv-damage']])
      makeMovable(()=>hud.querySelector(sel),name,{area:root,root:hud});
  }).catch(()=>{});
  const onSelect=e=>{const id=e.detail?.id;if(id!=='own'&&!read().n.contacts.some(c=>c.id===id))return;pick(id);if(!aim)showSheet();};
  window.addEventListener('veil:naval-select',onSelect);
  const unsubscribe=store.subscribe((_s,keys)=>{if(keys.some(k=>['maps','starship','tokens','userRole','isConnected','roomPaused','claimedTokenId','players'].includes(k)))refresh();});
  refresh();
  import('./map3d.js').then(({createMap3D})=>{
    if(disposed)return;
    view=createMap3D(surface,pick,useFallback,fly);view.camera(camera);lastMapKey='';refresh();
  }).catch(()=>{if(!disposed)useFallback();});
  return {dispose(){disposed=true;releaseSheet();clearTimeout(deckTimer);clearTimeout(recoveryTimer);window.removeEventListener('keydown',onKey);window.removeEventListener('keydown',onLabels,true);window.removeEventListener('veil:naval-select',onSelect);unsubscribe();view?.dispose();dock.remove();root.remove();}};
}
