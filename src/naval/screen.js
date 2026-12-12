import { FAUNA, faunaInfo } from './fauna.js';
import { movableShips, flightCommand } from './flight.js';
import './space.css';
import { escapeHTML as esc, sanitizeHTML, notify, deferWhileSelecting } from '../ui.js';
import { cardFace } from '../cardHandUI.js';
import { SHIP_SIZES } from '../starshipSheetData.js';
import { ARCS, DRIVES, ROLES, GUNNERS, SIZES, PROPS, PROP_LOOKS, PROP_SCALE, MODEL_TYPES, bandLabel, crewEvasion, shipWeapons, inRange, WEAPONS, SHIP_SIDES, sideOf, evasionSources, crewEligible, publicEncounter, withScenery, isProp, hullLoss } from './encounter.js';
import { stationCards, keeperCards, weaponCards } from './stationCards.js';
import { createMap2D } from './map2d.js';
import { arcFacing, bandBetween } from './formation.js';
import { MOUNT_RATINGS, shipById, mountRatingFor } from './shipCatalog.js';

// The naval scene plays like the 2D table (user request): touch a ship to see its sheet (the
// Keeper edits it there), touch an enemy to open the action ring, and keep the rest of each
// crew member's cards in a small deck that fans out on hover.
const text = value => esc(String(value ?? ''));
const btn = (act,value,label,{active=false,disabled=false,title='',cls=''}={}) =>
  `<button type="button" data-nav="${act}" data-value="${text(value)}"${cls?` class="${cls}"`:''}${active?' aria-pressed="true"':''}${disabled?' disabled':''}${title?` title="${text(title)}"`:''}>${text(label)}</button>`;
const stat = (label,val,max,color) => `<div class="nv-stat"><span>${label}</span><i style="--fill:${Math.min(100,100*val/Math.max(1,max))}%;--ink:${color}"></i><b>${val}/${max}</b></div>`;
const SIZE_LABELS = Object.fromEntries(SHIP_SIZES.map(size => [size.value, size.label]));
const SIDES = { port: 'Babor', starboard: 'Estribor' };
const ARC_SHORT = { fore: 'Proa', starboard: 'Estr.', aft: 'Popa', port: 'Babor' };
const OVERCLOCK = ['Weapons', 'Drives', 'Shields', 'Sensors'];
const DC_STEPS = [10, 12, 15, 20, 25];
// The Mount Rating the book gives a ship: its hull's value, else its Tier's scale (Corebook ch. 17).
const bookMR = ship => { const book=shipById(ship?.catalogId); return book ? book.mr||mountRatingFor(book.tier) : Number.isInteger(ship?.tier) ? mountRatingFor(ship.tier) : 0; };
// Attack as with a 2D token (user request): pick the weapon, then Normal, Advantage or Disadvantage, and attack.
const EDGES = [['disadvantage', 'Desventaja'], ['normal', 'Normal'], ['advantage', 'Ventaja']];
const EDGE_LABEL = { advantage: 'con Ventaja', disadvantage: 'con Desventaja' };
const LIST_ICON = { wreck: '✕', hulk: '⌧', derelict: '◈', asteroid: '●', field: '⁘', belt: '◌', nebula: '☁', star: '✹', planet: '◍', moon: '◐', beacon: '◇' };

export function mountNavalScreen(viewport, store, network) {
  const root=document.createElement('section');
  root.className='naval-screen';root.setAttribute('aria-label','Combate espacial');(viewport.querySelector('.map-safe-area') || viewport).append(root);
  root.innerHTML='<div class="nv-map"></div><div class="nv-hud"></div><div class="nv-live" role="status" aria-live="polite"></div>';
  const surface=root.querySelector('.nv-map'),hud=root.querySelector('.nv-hud'),live=root.querySelector('.nv-live');
  let selected='own', target='skarrh', ring=null, pop=null, aim=null, intent=null, openDeck=null, deckTimer=0, listOpen=false, crewOpen=false, editing=false;
  let camera='orbital', underFire=false, greater=false, useCommand=false;
  // The weapon picked in each sheet (crew ship «own», or an enemy's id) and the edge of the next attack.
  const armed={}; let edge='normal';
  // The target of the crew's attack chosen in the sheet: a ship's id, 'map' (touch it on the map),
  // or null to follow the ship last selected.
  let shotAt=null;
  const npcShotAt={}; // the target each Keeper ship's sheet aims at (v2.74: any ship at any other)
  const opt={arc:'fore',side:'port',from:'fore',to:'aft',system:'',overclock:'Weapons'};
  let draft={id:'',raw:0,arc:'fore'}; // the Keeper's damage window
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
    if (!n.contacts.some(c=>c.id===target && c.kind==='ship')) target=n.contacts.find(c=>c.kind==='ship')?.id || '';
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
  function seatCards(ctx,role,contact=ctx.contact,targetId=role==='keeper'?npcAimed(ctx,contact):undefined) {
    const cards=role==='keeper'?keeperCards({n:ctx.n,contact,targetId}):stationCards({role,n:ctx.n,ship:ctx.ship,actor:actorOf(ctx,role),contact,keeper:ctx.keeper,underFire});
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
    return role?weaponCards({role,ship:ctx.ship,contact}).map(card=>({...card,role,contactId:contact?.id||''})):[];
  }
  // The decks at the table: the ship's weapons (the basic attack, always in sight), one per seat
  // of mine (the cards that aim at nobody) and, for the Keeper, the selected enemy ship's own.
  function decks(ctx) {
    const role=shooter(ctx);
    const out=role?[{role,id:'weapons',label:'Armas',who:actorOf(ctx,role)?.name?.split(' ')[0]||'',cards:weapons(ctx)}]:[];
    out.push(...ctx.mine.map(role=>({role,id:role,label:ROLES[role],who:actorOf(ctx,role)?.name?.split(' ')[0]||'',cards:seatCards(ctx,role).filter(c=>!c.weapon && (!c.target || c.classAction))})));
    const enemy=ctx.keeper && ctx.n.contacts.find(c=>c.id===selected && c.privateShip);
    if (enemy) out.push({role:'keeper',id:'keeper',label:enemy.name,who:'Keeper',cards:seatCards(ctx,'keeper',enemy)});
    return out.filter(d=>d.cards.length);
  }
  // The action ring: the crew's attacks on a ship, or (Keeper) an enemy's attacks on the crew.
  function ringCards(ctx,r) {
    const contact=ctx.n.contacts.find(c=>c.id===r?.contactId);
    if (!contact) return [];
    if (r.kind==='enemy') return seatCards(ctx,'keeper',contact,r.targetId||'own').filter(c=>c.target);
    return [...weapons(ctx,contact),...ctx.mine.flatMap(role=>seatCards(ctx,role,contact).filter(c=>c.target && !c.weapon))];
  }
  // Aiming (as with 2D tokens): a weapon picked from the deck waits for the ship it fires at.
  function fireAt(id) {
    const ctx=read(), a=aim;
    let card=null;
    if (a.role==='keeper') {
      // A Keeper ship fires at the crew's ship or at any other ship of the scene.
      const target=id==='own'?null:ctx.n.contacts.find(c=>c.id===id);
      // Anything else (itself, scenery, empty space) cancels the attack, as Esc does.
      if (id===a.contactId || (id!=='own' && target?.kind!=='ship')) { aim=null; intent=null; refresh(); return; }
      npcShotAt[a.contactId]=id;
      card=seatCards(ctx,'keeper',ctx.n.contacts.find(c=>c.id===a.contactId),id).find(c=>c.id===a.cardId);
    } else {
      const contact=ctx.n.contacts.find(c=>c.id===id);
      if (!contact || contact.kind!=='ship') { aim=null; intent=null; refresh(); return; }
      selected=target=id;
      card=weapons(ctx,contact).find(c=>c.id===a.cardId);
    }
    // A ship out of range keeps the aim, so another ship can be touched (elsewhere or Esc cancels).
    if (!card?.ready || !canAct(ctx,card.role)) { notify(card?.why||'No puedes disparar ahora','info'); refresh(); return; }
    aim=null;
    play(card,a.edge);
  }
  const pointIn=e=>{const r=root.getBoundingClientRect();return e&&Number.isFinite(e.clientX)?{x:e.clientX-r.left,y:e.clientY-r.top}:{x:r.width/2,y:r.height/2};};
  function pick(id,e) {
    if (aim) { fireAt(id); return; }
    // An empty touch closes what was open: the ring, the attack being prepared.
    if (id==null) { if (ring||intent) { ring=null; intent=null; refresh(); } return; }
    const ctx=read(), point=pointIn(e), previous=selected, contact=ctx.n.contacts.find(c=>c.id===id);
    const isShip=id==='own'||contact?.kind==='ship';
    pop=null;ring=null;
    // An attack being prepared in the selected ship's sheet: the ship touched is its target, and the
    // ring opens with that ship's attacks on it (the selection stays on the shooter).
    if (intent && intent===previous && id!==previous && isShip) {
      if (previous==='own') { target=id; shotAt=id; ring={...point,kind:'crew',contactId:id}; }
      else {
        const shooter=ctx.keeper && ctx.n.contacts.find(c=>c.id===previous && c.kind==='ship' && c.privateShip?.hull>0);
        if (shooter) { npcShotAt[shooter.id]=id; ring={...point,kind:'enemy',contactId:shooter.id,targetId:id}; }
      }
      if (ring && !ringCards(read(),ring).length) ring=null;
      refresh(); return;
    }
    // Otherwise a touch only selects. A player touching the selected enemy ship again opens the
    // crew's attacks on it (the quick way, two touches on purpose).
    selected=id; intent=null;
    if (contact?.kind==='ship') { target=id; if (sideOf(contact)==='hostile') shotAt=id; }
    if (id===previous && !ctx.keeper && contact?.kind==='ship') ring={...point,kind:'crew',contactId:id};
    if (ring && !ringCards(read(),ring).length) ring=null;
    refresh();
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
  const arcsView=(slots,edit)=>`<div class="nv-arcs">${Object.entries(ARCS).map(([id,label])=>edit?step('arcs',slots[id],{max:100,label:ARC_SHORT[id],sub:id}):`<span>${label}<b>${slots[id]}/${slots.maxPerArc}</b></span>`).join('')}</div>`;
  // The compact sheet lists only the damaged systems; the Keeper's edit view, all of them.
  const systemsView=(systems,edit)=>{
    const rows=Object.entries(systems||{}).filter(([,v])=>edit||v<3);
    return rows.length?`<div class="nv-systems">${rows.map(([key,v])=>edit?step('systems',v,{max:3,label:key,sub:key}):`<span class="${v?'':'down'}">${text(key)} <b>${v}/3</b></span>`).join('')}</div>`:'';
  };
  // Stealth (v2.73): the ship stays on the table with a cloak; «Ocultar» takes it off the players' view.
  const stealthBtn=on=>btn('stealth',on?'':'on',on?'Salir de sigilo':'Sigilo',{active:!!on,disabled:busy,title:'Camuflaje: la nave se ve como un reflejo con su silueta'});
  // Detected or not: an enemy in stealth stays cloaked; undetected the players do not see it at all.
  const detectBtn=c=>c.stealth?btn('detect',c.detected?'':'on',c.detected?'👁 Visible: sí':'Visible: no',{active:!!c.detected,disabled:busy,title:c.detected?'Detectada: los jugadores la ven con el camuflaje. Pulsa para que vuelva a ser invisible para ellos':'No detectada: los jugadores no la ven. Pulsa cuando la descubran (sensores superan su ocultación, un poder de Lux la revela)'}):'';
  const editToggle=()=>btn('editing','',editing?'Listo':'Editar',{active:editing,cls:'nv-edit-toggle',title:'Editar los valores de la nave'});
  const nameField=(name)=>editing?`<input class="nv-name" data-name value="${text(name)}" maxlength="60" aria-label="Nombre de la nave">`:`<h3>${text(name)}</h3>`;
  const sizeSelect=value=>`<label class="nv-size">Tamaño<vf-select class="hud-select" data-size>${SIZES.map(v=>`<option value="${v}" ${(value||1)===v?'selected':''}>${text(SIZE_LABELS[v])} ×${v}</option>`).join('')}</vf-select></label>`;
  const tokenOptions=(ctx,current,empty)=>`<option value="">${empty}</option>${ctx.s.tokens.filter(t=>crewEligible(t,ctx.s.activeMapId)).map(t=>`<option value="${text(t.id)}" ${current===t.id?'selected':''}>${text(t.name)}</option>`).join('')}`;
  // The player who controls the seated character, chosen right here (as in the Roster): in naval
  // combat the characters are not on the table to be opened from the map.
  const playerSelect=(ctx,tokenId)=>{
    const tok=tokenId&&ctx.s.tokens.find(t=>t.id===tokenId); if(!tok)return '';
    const players=ctx.s.players||[], current=tok.ownerId&&tok.ownerId!=='keeper'?tok.ownerId:'';
    return `<vf-select data-player="${text(tok.id)}" class="hud-select nv-player" aria-label="Jugador de ${text(tok.name)}" title="Jugador que controla a ${text(tok.name)}"><option value="" ${current?'':'selected'}>🎮 Sin jugador</option>${players.map(p=>`<option value="${text(p.id)}" ${p.id===current?'selected':''}>🎮 ${text(p.name)}</option>`).join('')}${current&&!players.some(p=>p.id===current)?'<option value="'+text(current)+'" selected disabled>🎮 Jugador desconectado</option>':''}</vf-select>`;
  };
  // The sheet's weapons: the one picked, the edge, and «Atacar». The crew then touches the enemy
  // (as when aiming from the deck); an enemy ship fires straight at the crew's ship.
  // Ships the crew can fire at (v2.74): every ship still in the fight, the hostile ones first.
  // Allies and neutrals can be shot too, but only when chosen on purpose.
  const RANK={hostile:0,neutral:1,ally:2};
  const foes=ctx=>ctx.n.contacts.filter(c=>c.kind==='ship' && !c.hidden && !(c.privateShip && c.privateShip.hull<=0)).sort((a,b)=>RANK[sideOf(a)]-RANK[sideOf(b)]);
  function aimedAt(ctx) {
    const list=foes(ctx), hostile=list.filter(c=>sideOf(c)==='hostile');
    if(shotAt==='map')return 'map';
    if(list.some(c=>c.id===shotAt))return shotAt;
    return hostile.some(c=>c.id===target)?target:hostile[0]?.id||'map';
  }
  // What a Keeper ship can fire at: the crew's ship and every other ship in the fight.
  const npcTargets=(ctx,c)=>[{id:'own',name:ctx.ship.name,side:'crew',band:c?.band},...foes(ctx).filter(o=>o.id!==c?.id).map(o=>({id:o.id,name:o.name,side:sideOf(o),band:bandBetween(ctx.n,c.id,o.id)}))];
  // The target a Keeper ship aims at: the one chosen in its sheet; else a hostile ship goes for the
  // crew, and an allied or neutral one for the first hostile ship (the crew if there is none).
  function npcAimed(ctx,c) {
    if(!c)return 'own';
    const list=npcTargets(ctx,c), chosen=npcShotAt[c.id];
    if(list.some(t=>t.id===chosen))return chosen;
    if(sideOf(c)==='hostile')return 'own';
    return list.find(t=>t.side==='hostile')?.id||'own';
  }
  // The weapon picked in a sheet: the one chosen, else the first that can fire, else the first.
  const pickOf=(ctx,cards,sheet)=>cards.find(c=>c.id===armed[sheet]) || cards.find(c=>c.ready&&canAct(ctx,c.role)) || cards[0];
  // Whether a weapon card reaches a ship (null when its data is incomplete).
  function reaches(ctx,card,toId) {
    if(!card || !toId || toId==='map')return null;
    const band=bandBetween(ctx.n,card.role==='keeper'?card.contactId:'own',toId);
    if(!band)return null;
    if(card.role==='keeper'){const w=WEAPONS[card.play?.weapon];return w?inRange(w,band):null;}
    const w=shipWeapons(ctx.ship)[card.play?.weapon];
    return w?.ready?inRange(w,band):null;
  }
  // The attack being prepared, as the map highlights it: who fires, at whom, and whether it reaches.
  // Only while an attack is being prepared in the selected ship's sheet (`intent`: a weapon or a
  // target picked there). Selecting a ship alone targets nothing (user, dic. 2026: «whenever I
  // select a token it automatically tries to target something»).
  function aiming(ctx) {
    if(intent!==selected)return null;
    const sel=ctx.n.contacts.find(c=>c.id===selected);
    if(ctx.keeper && sel?.kind==='ship' && sel.privateShip?.hull>0){
      const at=npcAimed(ctx,sel), cards=seatCards(ctx,'keeper',sel,at).filter(c=>c.weapon), pick=cards.length&&pickOf(ctx,cards,sel.id);
      return pick?{from:sel.id,id:at,weapon:pick.name,inRange:reaches(ctx,pick,at)}:null;
    }
    // A sheet of another ship shows it as the crew's target when it is hostile or chosen as one.
    const chosen=sel&&foes(ctx).some(c=>c.id===selected)&&(sideOf(sel)==='hostile'||shotAt===selected);
    const id=selected==='own'?aimedAt(ctx):chosen?selected:null, contact=ctx.n.contacts.find(c=>c.id===id);
    if(!contact)return null;
    const cards=crewWeapons(ctx,contact), pick=cards.length?pickOf(ctx,cards,'own'):null;
    return {from:'own',id,weapon:pick?.name||'',inRange:reaches(ctx,pick,id)};
  }
  function weaponPanel(ctx,cards,sheet,targets='') {
    if(!cards.length)return '';
    const pick=pickOf(ctx,cards,sheet);
    const ok=pick.ready&&canAct(ctx,pick.role), why=pick.ready?'No puedes actuar ahora':pick.why;
    const list=cards.map(c=>`<button type="button" data-nav="arm" data-value="${text(sheet+'|'+c.id)}" class="nv-weapon${c.ready?'':' off'}" aria-pressed="${intent===selected&&armed[sheet]===c.id}" title="${text(c.ready?c.text:c.why||'')}"><b>${text(c.name)}</b><small>${text([c.rollText,c.range].filter(Boolean).join(' · '))}</small></button>`).join('');
    const edges=EDGES.map(([id,label])=>btn('edge',id,label,{active:edge===id,cls:'nv-edge-'+id})).join('');
    return `<div class="nv-weapons"><small>Armas${sheet==='own'&&cards[0]?.role?' · '+text(actorOf(ctx,pick.role)?.name?.split(' ')[0]||ROLES[pick.role]):''}</small>
      <div class="nv-weapon-list" role="group" aria-label="Arma">${list}</div>
      <div class="nv-edge" role="group" aria-label="Ventaja">${edges}</div>${targets}
      <div class="nv-row-btns">${btn('attack',sheet+'|'+pick.id,sheet!=='own'?'Atacar':aimedAt(ctx)==='map'?'🎯 Atacar':'Atacar',{cls:'primary',disabled:!ok,title:ok?(sheet!=='own'?'Dispara contra el objetivo elegido':aimedAt(ctx)==='map'?'Después toca la nave enemiga':'Dispara contra el objetivo elegido'):why})}${ok?'':`<span class="nv-why">${text(why)}</span>`}</div></div>`;
  }
  // The crew's weapons as the sheet shows them: the shooter's, or (nobody of mine fires) the gunner's, off.
  const crewWeapons=(ctx,contact)=>{const own=weapons(ctx,contact);return own.length?own:weaponCards({role:'gunner',ship:ctx.ship}).map(c=>({...c,role:'gunner',ready:false,why:c.why||'Dispara el Artillero'}));};
  // The crew's attack: weapon, edge and target (a ship of the list, checked against its range, or the map).
  function crewAttack(ctx) {
    const at=aimedAt(ctx), contact=ctx.n.contacts.find(c=>c.id===at), cards=crewWeapons(ctx,contact), pick=cards.length?pickOf(ctx,cards,'own'):null;
    // Each target says whether the picked weapon reaches it.
    const chips=[...foes(ctx).map(c=>{const r=reaches(ctx,pick,c.id), side=sideOf(c);return btn('shotAt',c.id,c.name+(side==='hostile'?'':' · '+SHIP_SIDES[side])+' · '+bandLabel(c.band)+(r===true?' · ✓ en alcance':r===false?' · ✕ fuera de alcance':''),{active:at===c.id,cls:'nv-target nv-side-'+side+(r===false?' out':r===true?' in':''),title:pick?pick.name+(r===false?' no llega a esa distancia':r===true?' llega a esa distancia':''):''});}),btn('shotAt','map','🎯 Tocar en el mapa',{active:at==='map',cls:'nv-target'})].join('');
    return weaponPanel(ctx,cards,'own',`<div class="nv-targets" role="group" aria-label="Objetivo"><small>Objetivo</small>${chips}</div>`);
  }
  function ownSheet(ctx,movable) {
    const {s,n,ship}=ctx, keeper=ctx.keeper&&editing, ev=evasionSources(ship,n,s.tokens);
    const crew=Object.entries(ROLES).map(([id,label])=>ctx.keeper&&crewOpen
      ?`<label>${label}<vf-select data-seat="${id}" class="hud-select">${tokenOptions(ctx,n.crew[id],'Sin asignar')}</vf-select>${playerSelect(ctx,n.crew[id])}</label>`
      :`<span><small>${label}</small>${text(s.tokens.find(t=>t.id===n.crew[id])?.name||'—')}${n.spent[id]?' <i title="Ya actuó esta ronda">✓</i>':''}</span>`).join('');
    const drive=`<div class="nv-row-btns"><small>Motor</small>${Object.keys(DRIVES).map(id=>btn('drive',id,id,{active:n.drive===id,disabled:busy||ctx.paused||n.drive===id})).join('')}</div>`;
    const dc=keeper?`<div class="nv-row-btns"><small>DC maniobra</small>${btn('dc','','Carta',{active:!Number.isInteger(n.maneuverDC),disabled:busy})}${DC_STEPS.map(v=>btn('dc',v,v,{active:n.maneuverDC===v,disabled:busy})).join('')}</div>`:'';
    return `<header><small>NAVE DE LA TRIPULACIÓN</small>${ctx.keeper?editToggle():''}${nameField(ship.name)}</header>
      ${keeper?`<div class="nv-steps">${step('hull',ship.hull,{max:ship.maxHull,label:'Casco'})}${step('heat',ship.heat,{max:10000,label:'Calor'})}${step('evasion',ev.base,{min:1,max:40,label:'Evas. base'})}</div>${mrPick(ship)}`
        :`${stat('Casco',ship.hull,ship.maxHull,'#78edfa')}${stat('Calor',ship.heat,ship.heatCap,'#dfa2ce')}`}
      <span class="nv-meta" title="Base ${ev.base} · Instinct ${ev.instinct} · Motor ${ev.drive}${ev.maneuver?' · Maniobra '+ev.maneuver:''}">Evasión <b>${crewEvasion(ship,n,s.tokens)}</b>${keeper?'':` · MR ${ship.mountRating||1}`}${ship.visible?' · Visible':''}${n.stealth?' · Sigilo':''}${n.pilotEffect.exposed?' · '+ARCS[n.pilotEffect.exposed]+' expuesto':''}</span>
      ${arcsView(ship.shieldArcs,keeper)}${systemsView(ship.systems,keeper)}${keeper?'':crewAttack(ctx)}${keeper?drive+dc:`<span class="nv-meta">Motor ${text(n.drive||'Cruise')}${Number.isInteger(n.maneuverDC)?' · DC maniobra '+n.maneuverDC:''}</span>`}
      ${keeper?sizeSelect(ship.size):''}
      ${ctx.keeper?`<div class="nv-row-btns">${stealthBtn(n.stealth)}</div>`:''}
      <div class="nv-crew-list"><div class="nv-crew-head"><small>Tripulación</small>${ctx.keeper?btn('seats','',crewOpen?'Listo':'Asignar puestos',{active:crewOpen}):''}</div><div class="nv-crew-grid">${crew}</div></div>
      ${movable.includes('own')&&!fallback?'<p class="nv-tip">Arrastra la nave para moverla · Z altura · ↻ giro</p>':''}`;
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
    if(!keeper) return `<header><small>${text((PROPS[c.kind]||'Elemento').toUpperCase())}</small><h3>${text(c.name)}</h3></header>`;
    const options=(list,value)=>Object.entries(list).map(([id,label])=>`<option value="${text(id)}" ${id===value?'selected':''}>${text(label)}</option>`).join('');
    return `<header><small>ELEMENTO DE ESCENA${c.pinned?' · BLOQUEADO':''}${c.hidden?' · OCULTO':''}</small><input class="nv-name" data-name value="${text(c.name)}" maxlength="60" aria-label="Nombre del elemento"></header>
      ${creatureSheet(c)}
      <div class="nv-prop-fields">
        <label class="nv-size">Tipo<vf-select class="hud-select" data-prop="kind">${options(PROPS,c.kind)}</vf-select></label>
        ${looks?`<label class="nv-size">Aspecto<vf-select class="hud-select" data-prop="look">${options(looks,c.look)}</vf-select></label>`:''}
        <label class="nv-scale"><span>Escala <b data-scale-out>×${scale.toFixed(1)}</b></span>
          <span class="nv-scale-row">${btn('scale',Math.max(PROP_SCALE.min,Math.round((scale-.1)*10)/10),'−',{disabled:busy||scale<=PROP_SCALE.min,title:'Más pequeño'})}<input type="range" data-scale min="${PROP_SCALE.min}" max="${PROP_SCALE.max}" step="${PROP_SCALE.step}" value="${scale}" aria-label="Escala del elemento">${btn('scale',Math.min(PROP_SCALE.max,Math.round((scale+.1)*10)/10),'+',{disabled:busy||scale>=PROP_SCALE.max,title:'Más grande'})}</span></label>
      </div>
      <div class="nv-row-btns">${btn('pin',c.pinned?'':'on',c.pinned?'🔒 Desbloquear':'Bloquear',{active:!!c.pinned,disabled:busy,title:'Bloqueado: no se mueve ni se selecciona en el mapa (ábrelo desde la lista)'})}${btn('scale',1,'Escala ×1',{disabled:busy||scale===1})}${btn('hide','',c.hidden?'Mostrar':'Ocultar',{disabled:busy})}${btn('remove','','Retirar',{disabled:busy,cls:'danger'})}</div>
      <p class="nv-tip">${c.pinned?'Bloqueado: el mapa lo ignora. Se abre desde la lista «Naves».':'Arrástralo en el mapa para moverlo · Z altura · ↻ giro'}</p>`;
  }
  // A Keeper ship's attack: weapon, edge and target (v2.74): the crew's ship or any other ship,
  // each chip with its range from this ship. Touching a ship on the map picks it too.
  function enemyAttack(ctx,c) {
    const at=npcAimed(ctx,c), cards=seatCards(ctx,'keeper',c,at).filter(x=>x.weapon), pick=cards.length?pickOf(ctx,cards,c.id):null;
    const chips=npcTargets(ctx,c).map(t=>{
      const r=reaches(ctx,pick,t.id), tag=t.side==='crew'?'Tripulación':SHIP_SIDES[t.side];
      return btn('npcShotAt',c.id+'|'+t.id,t.name+' · '+tag+(t.band?' · '+bandLabel(t.band):'')+(r===true?' · ✓ en alcance':r===false?' · ✕ fuera de alcance':''),
        {active:at===t.id,cls:'nv-target nv-side-'+t.side+(r===false?' out':r===true?' in':''),title:pick?pick.name+(r===false?' no llega a esa distancia':r===true?' llega a esa distancia':''):''});
    }).join('');
    return weaponPanel(ctx,cards,c.id,`<div class="nv-targets" role="group" aria-label="Objetivo"><small>Objetivo</small>${chips}${btn('npcAim',c.id,'🎯 Tocar en el mapa',{cls:'nv-target',title:'Elige el arma y después toca la nave objetivo'})}</div>`);
  }
  function contactSheet(ctx,c) {
    if(isProp(c)) return propSheet(ctx,c);
    const {keeper}=ctx, enemy=keeper&&c.privateShip, edit=keeper&&editing;
    const tags=[bandLabel(c.band),c.locked?'Sensor Lock':'',c.stealth?(c.detected?'Sigilo · detectada':'Sigilo · invisible para los jugadores'):'',c.hidden?'Oculta':'',!enemy&&c.visibleDamage?'Daños visibles':''].filter(Boolean).join(' · ');
    const kind=c.kind==='ship'?'NAVE '+SHIP_SIDES[sideOf(c)].toUpperCase()+(MODEL_TYPES[c.model]?' · '+MODEL_TYPES[c.model].label.toUpperCase():''):(PROPS[c.kind]||'Contacto').toUpperCase();
    return `<header><small>${text(kind)}</small>${keeper?editToggle():''}${nameField(c.name)}</header>
      <span class="nv-meta">${text(tags)}</span>
      ${enemy&&edit?`<div class="nv-steps">${step('hull',enemy.hull,{max:enemy.maxHull,label:'Casco'})}${step('heat',enemy.heat,{max:10000,label:'Calor'})}${step('evasion',enemy.evasion,{min:1,max:40,label:'Evasión'})}</div>${mrPick(enemy)}`
        :enemy?`${stat('Casco',enemy.hull,enemy.maxHull,'#f196a2')}${stat('Calor',enemy.heat,enemy.heatCap,'#d9a0d4')}<span class="nv-meta">Evasión <b>${enemy.evasion}</b> · MR ${enemy.mountRating}</span>`:''}
      ${enemy?arcsView(enemy.shieldArcs,edit)+systemsView(enemy.systems,edit):''}
      ${enemy&&!edit&&enemy.hull>0?enemyAttack(ctx,c):''}
      ${edit&&c.kind==='ship'?`<div class="nv-row-btns"><small>Bando</small>${Object.entries(SHIP_SIDES).map(([id,label])=>btn('side',id,label,{active:sideOf(c)===id,disabled:busy,cls:'nv-side-'+id,title:'Quién es esta nave para la tripulación'})).join('')}</div>`:''}
      ${edit&&c.kind==='ship'?sizeSelect(c.size)+`<label class="nv-size">Piloto<vf-select class="hud-select" data-seat="contact">${tokenOptions(ctx,c.pilotId,'Solo Keeper')}</vf-select></label>`:''}
      ${keeper&&!edit&&c.kind==='ship'?`<div class="nv-row-btns">${stealthBtn(c.stealth)}${detectBtn(c)}</div>`:''}
      ${edit?`<div class="nv-row-btns">${stealthBtn(c.stealth)}${detectBtn(c)}${btn('hide','',c.hidden?'Mostrar':'Ocultar',{disabled:busy})}${btn('remove','','Retirar',{disabled:busy,cls:'danger'})}</div>`:''}
      ${!keeper&&c.kind==='ship'&&sideOf(c)==='hostile'?'<p class="nv-tip">Toca la nave en el mapa para atacarla.</p>':''}`;
  }
  // --- The Keeper's damage window (as on the 2D table) ---
  function damageWindow(ctx) {
    const entry=ctx.keeper && ctx.n.pending?.[0];
    if (!entry) return '';
    if (draft.id!==entry.id) draft={id:entry.id,raw:entry.raw,arc:entry.arc};
    const own=entry.target==='own', contact=!own&&ctx.n.contacts.find(c=>c.id===entry.target), ship=own?ctx.ship:contact?.privateShip;
    const absorbed=ship?Math.min(draft.raw,ship.shieldArcs[draft.arc]):0, lost=hullLoss(draft.raw-absorbed);
    return `<aside class="nv-damage nv-card" role="dialog" aria-label="Aplicar daño"><small>DAÑO PENDIENTE${ctx.n.pending.length>1?' · '+ctx.n.pending.length:''}</small>
      <h3>${text(own?ctx.ship.name:contact?.name||'Nave')}</h3><span class="nv-meta">${text(entry.label)}</span>
      <div class="nv-row-btns"><small>Daño</small>${btn('raw',draft.raw-5,'−5',{disabled:draft.raw<5})}${btn('raw',draft.raw-1,'−1',{disabled:draft.raw<1})}<b class="nv-big">${draft.raw}</b>${btn('raw',draft.raw+1,'+1')}${btn('raw',draft.raw+5,'+5')}</div>
      <div class="nv-row-btns"><small>Arco</small>${Object.entries(ARCS).map(([id,label])=>btn('dmgArc',id,label,{active:draft.arc===id})).join('')}</div>
      <p class="nv-preview">${ship?`Escudos absorben <b>${absorbed}</b> · Casco <b>−${lost}</b> (${ship.hull} → ${Math.max(0,ship.hull-lost)})`:'La nave ya no está en la escena'}</p>
      <div class="nv-row-btns">${btn('apply','','Aplicar',{disabled:busy||!ship,cls:'primary'})}${btn('cancelDamage','','Cancelar',{disabled:busy})}</div></aside>`;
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
      if(p==='overclock')html+=row('Sobrecargar',choice('overclock',OVERCLOCK,opt.overclock));
      if(p==='greater')html+=row('Versión',btn('greater','',greater?'Mayor · +1 Hope ✓':'Mayor · +1 Hope',{active:greater}));
      if(p==='underFire')html+=row('Situación',btn('fire','',underFire?'Bajo fuego ✓':'Bajo fuego',{active:underFire}));
    }
    if(card.id==='op:reroute' && opt.from===opt.to)missing='Elige dos arcos distintos';
    return {html,missing};
  }
  const needsPop=(card,n)=>(card.params||[]).length>0 || (card.role!=='keeper' && card.rolls && n.commandDice>0);
  const findCard=(ctx,ref)=>{
    if(!ref)return null;
    const contact=ctx.n.contacts.find(c=>c.id===ref.contactId);
    return seatCards(ctx,ref.role,contact||ctx.contact).find(c=>c.id===ref.cardId)||null;
  };
  function popover(ctx) {
    const card=findCard(ctx,pop);
    if(!card){pop=null;return '';}
    const {html,missing}=params(card,ctx.ship);
    const command=card.role!=='keeper' && card.rolls && ctx.n.commandDice>0 ? `<div class="nv-param">${btn('command','',useCommand?`Dado de mando ✓ (${ctx.n.commandDice})`:`Usar dado de mando (${ctx.n.commandDice})`,{active:useCommand})}</div>`:'';
    const ok=card.ready && canAct(ctx,card.role) && !missing;
    const why=!card.ready?card.why:missing||(!canAct(ctx,card.role)?'No puedes actuar ahora':'');
    return `<div class="nv-pop nv-card" style="left:${pop.x}px;top:${pop.y}px" role="dialog" aria-label="${text(card.name)}"><header><small>${text(card.foot)}</small><h3>${text(card.name)}</h3>${card.rollText?`<span class="nv-roll">${text(card.rollText)}</span>`:''}</header>
      <p class="nv-rule" data-no-i18n>${text(card.text)}</p>${html}${command}
      <div class="nv-row-btns">${btn('play','','Jugar',{disabled:!ok,cls:'primary'})}${btn('close','','Cerrar')}${why?`<span class="nv-why">${text(why)}</span>`:''}</div></div>`;
  }
  function ringHtml(ctx) {
    const cards=ringCards(ctx,ring);
    if(!cards.length){ring=null;return '';}
    const contact=ctx.n.contacts.find(c=>c.id===ring.contactId);
    // An ellipse: the options are wider than tall.
    const rx=Math.max(128,Math.min(190,cards.length*26)), ry=Math.max(76,Math.min(120,cards.length*15)), w=root.clientWidth||800, h=root.clientHeight||600;
    const x=Math.min(Math.max(ring.x,rx+80),w-rx-80), y=Math.min(Math.max(ring.y,ry+30),h-ry-30);
    const items=cards.map((c,i)=>{
      const a=-Math.PI/2+i*2*Math.PI/cards.length, ok=c.ready&&canAct(ctx,c.role);
      // The price goes first: a class action (1 Stress) must not read like a free shot.
      const price=[c.cost?.stress?c.cost.stress+' Stress':'',c.cost?.hope?c.cost.hope+' Hope':''].filter(Boolean).join(' + ');
      const who=(c.classAction?'Clase · ':'')+(c.role==='keeper'?'':ROLES[c.role]+' · ')+(price?price+' · ':'');
      return `<button type="button" class="nv-ring-item${ok?'':' off'}${c.classAction?' cls':''}" data-nav="ring" data-value="${text(c.role+'|'+c.id)}" style="left:${Math.round(Math.cos(a)*rx)}px;top:${Math.round(Math.sin(a)*ry)}px;--ink:${c.color}"${ok?'':' aria-disabled="true"'} title="${text(ok?c.text:c.why||'No puedes actuar ahora')}"><b>${text(c.name)}</b><small>${text(who+(ok?c.rollText||'':c.why||'—'))}</small></button>`;
    }).join('');
    // Only a ring that has just opened plays its entry: a redraw (a sync from the room) must not
    // replay it, or the options flicker under the pointer.
    const fresh=!ring.shown;ring.shown=true;
    return `<div class="nv-ring${fresh?' fresh':''}" style="left:${x}px;top:${y}px" role="menu" aria-label="Acciones contra ${text(contact?.name||'')}">${ring.kind==='enemy'?`<span class="nv-ring-core">${text((contact?.name||'')+' ataca')}</span>`:''}${items}<button type="button" class="nv-ring-close" data-nav="close" aria-label="Cerrar">×</button></div>`;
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

  function refresh(){
    if(disposed || !store.getActiveMap()?.naval)return;
    const ctx=read(), {s,n,ship,keeper,paused}=ctx;
    const movable=movableShips(store,n);
    const aimed=aim?null:aiming(ctx);
    const mapKey=JSON.stringify([movable,n,s.userRole,ship.name,ship.shieldArcs,ship.size,ship.weapons,selected,target,keeper,labelsOff,aimed]);
    if(view && lastMapKey!==mapKey){lastMapKey=mapKey;view.update({ n,ship,movable,role:'',target,arc:null,keeper,labels:!labelsOff,aimed });}
    root.classList.toggle('aiming',!!aim);
    if(deferWhileSelecting(hud,refresh))return; // the 3D view is up to date; the HUD waits for the open list
    // Typing a ship's name: redraw once the field loses focus.
    if(hud.contains(document.activeElement) && document.activeElement.matches('input')){
      if(!typing){typing=true;document.activeElement.addEventListener('blur',()=>{typing=false;setTimeout(refresh);},{once:true});}
      return;
    }
    const focus=document.activeElement,focusKey=hud.contains(focus)?[focus?.dataset?.nav,focus?.dataset?.value]:null;
    const sel=selected==='own'?null:n.contacts.find(c=>c.id===selected);
    const list=listOpen?`<div class="nv-list">${n.contacts.map(c=>`<button type="button" data-nav="select" data-value="${text(c.id)}" aria-pressed="${c.id===selected}" class="${c.kind}${c.hidden||(c.stealth&&!c.detected)?' hidden-contact':''}"><i>${c.model==='fighter'?'✧':c.kind==='ship'?'△':LIST_ICON[c.kind]||'◇'}</i><span>${text(c.name)}${c.pinned?' 🔒':''}<small>${c.locked?'LOCK · ':''}${text(c.band)}</small></span></button>`).join('')}${keeper?btn('addShip','ship','+ Nave',{disabled:busy||paused||n.contacts.length>=64})+btn('addShip','prop','+ Elemento',{disabled:busy||paused||n.contacts.length>=64}):''}</div>`:'';
    const modes=[n.drive&&n.drive!=='Cruise'?'Motor '+n.drive:'',n.commandDice?'Dados de mando '+n.commandDice:'',Number.isInteger(n.maneuverDC)?'DC maniobra '+n.maneuverDC:''].filter(Boolean).map(m=>`<span class="nv-mode">${text(m)}</span>`).join('');
    const note=paused?'Sala en pausa · esperando al Keeper':busy?'Resolviendo…':n.note;
    const html=sanitizeHTML(`<div class="nv-top"><div class="nv-top-left"><span class="nv-overline">Combate espacial · Ronda ${n.round}</span>${modes}
        <div class="nv-ships nv-card">${btn('list','',`Naves (${n.contacts.length}) ${listOpen?'▴':'▾'}`,{active:listOpen})}${list}</div></div>
      <div class="nv-cam">${btn('camera','orbital','Orbital',{active:camera==='orbital',disabled:fallback})}${btn('camera','top','Cenital',{active:camera==='top'})}${fallback?'':btn('camera','detail','Enfocar',{active:camera==='detail'})}${btn('labels','','Textos',{active:!labelsOff,title:'Mostrar u ocultar los textos de la escena (V)'})}</div></div>
    ${aim?`<div class="nv-aim nv-card" role="status">🎯 <b>${text(aim.name)}</b>${aim.edge&&EDGE_LABEL[aim.edge]?` <span>${EDGE_LABEL[aim.edge]}</span>`:''} · <span>${aim.role==='keeper'?'toca la nave objetivo (fuera o Esc cancela)':'toca la nave enemiga (fuera o Esc cancela)'}</span> ${btn('aimCancel','','Cancelar')}</div>`:note?`<div class="nv-note">${text(note)}</div>`:''}
    <aside class="nv-sel nv-card ${sel?(sel.kind!=='ship'?'beacon':sideOf(sel)):'own'}" aria-label="Ficha de la nave seleccionada">${sel?contactSheet(ctx,sel):ownSheet(ctx,movable)}${sel?btn('select','own','← Nuestra nave',{cls:'nv-back'}):''}</aside>
    ${damageWindow(ctx)}${deckHtml(ctx)}${ring?ringHtml(ctx):''}${pop?popover(ctx):''}`);
    // Nothing changed (another sync of the room): keep the HUD as it is, hover and all.
    if(html.replace(' fresh"','"')===lastHud && hud.childElementCount)return;
    lastHud=html.replace(' fresh"','"');hud.innerHTML=html;
    if(focusKey?.[0]) [...hud.querySelectorAll('button')].find(b=>b.dataset.nav===focusKey[0] && b.dataset.value===focusKey[1])?.focus({preventScroll:true});
    if(n.note!==lastLive){live.textContent=n.note;lastLive=n.note;}
  }

  // The same roll banner as the 2D table (overlay over the 3D dice, and the callout for the rest
  // of the table). An attack says whether it landed without giving away the Evasion.
  function announce(result,{label,who,station,faces,secret=false}) {
    const dice=window.veilDiceRoller;
    if(!dice?.announceRoll || result.hopeVal==null)return;
    const attack=result.dc==null && result.navalHit!=null, keeperRoll=!!result.keeperD20;
    const sign=v=>(v<0?' − ':' + ')+Math.abs(v);
    const edge=result.advVal?sign(result.advVal)+' (d6)':result.disadvVal?sign(-result.disadvVal)+' (d6)':'';
    const base=keeperRoll?`d20 [${result.d20}]`:`Hope [${result.hopeVal}] + Fear [${result.fearVal}]`;
    const mod=result.total-(keeperRoll?result.d20:result.hopeVal+result.fearVal)-(result.advVal||0)+(result.disadvVal||0);
    const outcome=result.isCritical?'CRÍTICO':attack||keeperRoll?(result.navalHit?'IMPACTO':'FALLO'):result.outcomeTitle;
    dice.announceRoll({label,playerName:keeperRoll?'Keeper':store.state.userName||'Jugador',tokenName:who,actorName:who,skill:station?ROLES[station]:'Nave enemiga',
      modifiers:`${base}${mod?sign(mod):''}${edge} = ${result.total}${result.dc!=null?' vs DC '+result.dc:''}`,value:result.total,total:result.total,outcome,
      ...(keeperRoll?{}:{hope:result.hopeVal,fear:result.fearVal}),crit:!!result.isCritical,
      rolls:keeperRoll?[{value:result.d20,sides:20,role:'Attack'},...(result.advVal||result.disadvVal?[{value:result.advVal||result.disadvVal,sides:6,role:result.advVal?'Advantage':'Disadvantage'}]:[])]
        :[{value:result.hopeVal,sides:12,role:'Hope'},{value:result.fearVal,sides:12,role:'Fear'},...(result.advVal||result.disadvVal?[{value:result.advVal||result.disadvVal,sides:6,role:result.advVal?'Advantage':'Disadvantage'}]:[])],
      style:'overlay'},{rolled3D:!!faces,secret});
  }
  async function send(order,extra={},{station=null,rolls=false,label=''}={}) {
    if(busy || disposed)return;
    const {map,n,ship}=read();
    const payload={type:station?'NAVAL_STATION':'NAVAL_KEEPER',mapId:map.id,round:n.round,revision:n.revision,order,contactId:target,
      ...(station?{station,actorId:n.crew[station]}:{}),...extra};
    busy=true;refresh();
    try{
      if(station && rolls){
        const contact=n.contacts.find(c=>c.id===payload.contactId);
        const groups=[{qty:1,sides:12,role:'Hope',theme:'vfHope'},{qty:1,sides:12,role:'Fear',theme:'vfFear'}];
        // The d6 of Advantage or Disadvantage (they cancel each other, as the rules do).
        const adv=((GUNNERS.includes(station) || order==='fire') && (contact?.locked || n.pilotEffect.aim || n.pilotEffect.flankId===contact?.id)) || payload.edge==='advantage';
        const dis=ship.hull<=2 || payload.edge==='disadvantage';
        if(adv!==dis) groups.push({qty:1,sides:6,role:adv?'Advantage':'Disadvantage',theme:'vfNeutral'});
        const faces=await window.veilDiceRoller?.roll3D?.(groups,label||ROLES[station]);if(Array.isArray(faces))payload.faces=faces;
      }
      // The Keeper rolls an enemy ship's d20 in 3D too, with the d6 when it has the edge.
      if(!station && (order==='enemyMove' || order==='enemyFire')){
        const contact=n.contacts.find(c=>c.id===payload.contactId);
        const groups=[{qty:1,sides:20,role:'Attack',theme:'vfNeutral'}];
        const atCrew=!payload.targetId || payload.targetId==='own';
        const adv=order==='enemyFire' && ((atCrew && contact && n.pilotEffect.exposed && n.pilotEffect.exposed===arcFacing(n,'own',contact.id)) || payload.edge==='advantage');
        const dis=order==='enemyFire' && payload.edge==='disadvantage';
        if(adv!==dis) groups.push({qty:1,sides:6,role:adv?'Advantage':'Disadvantage',theme:'vfNeutral'});
        const faces=await window.veilDiceRoller?.roll3D?.(groups,(contact?.name||'')+' · '+label);if(Array.isArray(faces))payload.faces=faces;
      }
      if(disposed || store.getActiveMap()?.id!==map.id)return;
      const result=await network.requestAction(payload);
      if(order==='addFighter' && result.contactId) selected=target=result.contactId;
      if(station)useCommand=false;
      if(result.hopeVal!=null && result.dc!=null)window.veilDiceRoller?.showResult?.(result);
      if(result.hopeVal!=null){
        const keeperRoll=!station, who=keeperRoll?n.contacts.find(c=>c.id===payload.contactId)?.name||'':store.state.tokens.find(t=>t.id===payload.actorId)?.name||'';
        announce(result,{label:label||result.navalOutcome,who,station,faces:payload.faces,secret:keeperRoll && window.veilDiceRoller?.rollVisibility?.()==='keeper'});
      }
      if(!disposed)live.textContent=result.navalOutcome;
    }catch(error){notify(error.message,'error');if(!disposed)live.textContent=error.message;}
    finally{busy=false;refresh();}
  }
  function play(card,shotEdge='normal') {
    intent=null; // the attack being prepared is done
    const ctx=read();
    if(!card || !card.ready || !canAct(ctx,card.role))return;
    ring=null;pop=null;
    const p=card.play, contactId=card.contactId||target, withEdge=card.weapon&&shotEdge!=='normal'?{edge:shotEdge}:{};
    const label=card.name+(withEdge.edge?' · '+EDGE_LABEL[shotEdge]:'');
    if(card.role==='keeper'){send(p.order,{contactId,move:p.move,weapon:p.weapon,...(p.targetId?{targetId:p.targetId}:{}),...withEdge},{label});return;}
    if(p.order==='drive'){send('drive',{drive:p.drive},{station:card.role});return;}
    const extra={...p,...withEdge,contactId,arc:card.params?.includes('side')?opt.side:opt.arc,from:opt.from,to:opt.to,underFire,command:useCommand&&!!card.rolls};
    if(card.params?.includes('system')||card.params?.includes('repair'))extra.system=opt.system;
    if(card.params?.includes('overclock'))extra.system=opt.overclock;
    if(card.params?.includes('greater'))extra.greater=greater;
    send(p.order,extra,{station:card.role,rolls:!!card.rolls || extra.command,label});
  }
  // Pressing a card: straight to the table, or a small window first when it asks for options.
  function choose(ref,point) {
    const [role,cardId]=ref.split('|'), ctx=read();
    const fromRing=ring && ringCards(ctx,ring).find(c=>c.role===role && c.id===cardId);
    const card=fromRing || decks(ctx).flatMap(d=>d.cards).find(c=>c.role===role && c.id===cardId);
    if(!card)return;
    if(!card.ready || !canAct(ctx,card.role)){notify(card.why||'No puedes actuar ahora','info');return;}
    // A weapon from the deck: aim, then touch the ship it fires at.
    if(!fromRing && card.weapon && aim?.role===card.role && aim.cardId===card.id){aim=null;refresh();return;}
    if(!fromRing && card.weapon){aim={role:card.role,cardId:card.id,contactId:card.contactId,name:card.name};ring=null;pop=null;openDeck=null;refresh();return;}
    if(needsPop(card,ctx.n)){
      const w=root.clientWidth||800,h=root.clientHeight||600;
      pop={role,cardId,contactId:card.contactId,x:Math.min(Math.max(point.x-150,8),Math.max(8,w-316)),y:Math.min(Math.max(point.y-260,8),Math.max(8,h-330))};
      ring=null;openDeck=null;refresh();return;
    }
    play(card);
  }
  // «Atacar» in a sheet: the crew aims and touches the enemy; the Keeper's enemy fires at the crew.
  function attack(ref) {
    const i=ref.indexOf('|'), sheet=ref.slice(0,i), cardId=ref.slice(i+1), ctx=read(), shotEdge=edge;
    if(aim && aim.cardId===cardId){aim=null;intent=null;refresh();return;}
    intent=null;
    if(sheet==='own'){
      const at=aimedAt(ctx), contact=ctx.n.contacts.find(c=>c.id===at);
      const card=weapons(ctx,contact).find(c=>c.id===cardId);
      if(!card?.ready || !canAct(ctx,card.role)){notify(card?.why||'No puedes disparar ahora','info');return;}
      if(contact){target=contact.id;play(card,shotEdge);}
      else{aim={role:card.role,cardId:card.id,contactId:'',name:card.name,edge:shotEdge};ring=null;pop=null;openDeck=null;}
    } else {
      const contact=ctx.n.contacts.find(c=>c.id===sheet), card=contact&&seatCards(ctx,'keeper',contact).find(c=>c.id===cardId);
      if(!card?.ready || !canAct(ctx,'keeper')){notify(card?.why||'No puedes disparar ahora','info');return;}
      play(card,shotEdge);
    }
    edge='normal';refresh();
  }
  function edit(button) {
    const stepper=button.closest('.nv-step'), field=stepper?.dataset.field, sub=stepper?.dataset.sub, value=Number(button.dataset.value);
    if(!field || !Number.isInteger(value))return;
    send('edit',{contactId:selected,patch:sub?{[field]:{[sub]:value}}:{[field]:value}});
  }
  hud.onclick=e=>{
    const b=e.target.closest('button[data-nav]');if(!b || b.disabled)return;
    const {nav,value}=b.dataset, point=pointIn(e);
    if(nav==='ring' || nav==='card'){choose(value,point);return;}
    if(nav==='play'){play(findCard(read(),pop));return;}
    if(nav==='close'){ring=null;pop=null;useCommand=false;intent=null;}
    if(nav==='aimCancel'){aim=null;intent=null;}
    // Picking a weapon or a target in a sheet prepares that ship's attack (the map shows it); the
    // same weapon again puts it away.
    if(nav==='arm'){const i=value.indexOf('|'),sheet=value.slice(0,i),id=value.slice(i+1);
      if(intent===selected && armed[sheet]===id){delete armed[sheet];intent=null;} else {armed[sheet]=id;intent=selected;}}
    if(nav==='edge'){edge=value;intent=selected;}
    if(nav==='shotAt' && value!=='own'){shotAt=value;intent=selected;}
    if(nav==='npcShotAt'){const i=value.indexOf('|');npcShotAt[value.slice(0,i)]=value.slice(i+1);intent=selected;}
    if(nav==='npcAim' && aim?.role==='keeper' && aim.contactId===value){aim=null;intent=null;refresh();return;}
    if(nav==='npcAim'){const ctx=read(),c=ctx.n.contacts.find(x=>x.id===value),cards=c?seatCards(ctx,'keeper',c).filter(x=>x.weapon):[],pick=cards.length&&pickOf(ctx,cards,c.id);
      if(pick){aim={role:'keeper',cardId:pick.id,contactId:c.id,name:c.name+' · '+pick.name,edge};ring=null;pop=null;openDeck=null;edge='normal';}}
    if(nav==='side'){send('edit',{contactId:selected,patch:{side:value}});return;}
    if(nav==='attack'){attack(value);return;}
    if(nav==='deck')openDeck=openDeck===value?null:value;
    if(nav==='select'){selected=value;ring=null;intent=null;const c=read().n.contacts.find(x=>x.id===value);if(c?.kind==='ship'){target=value;if(sideOf(c)==='hostile')shotAt=value;}}
    if(nav==='list')listOpen=!listOpen;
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
    if(nav==='editing')editing=!editing;
    if(nav==='drive'){send('drive',{drive:value});return;}
    if(nav==='dc'){send('dc',{dc:value===''?null:Number(value)});return;}
    if(nav==='raw')draft.raw=Math.max(0,Math.min(999,Number(value)||0));
    if(nav==='dmgArc')draft.arc=value;
    if(nav==='apply'){send('applyDamage',{pendingId:draft.id,raw:draft.raw,arc:draft.arc});return;}
    if(nav==='cancelDamage'){send('cancelDamage',{pendingId:draft.id});return;}
    if(['arc','side','from','to','system','overclock'].includes(nav))opt[nav]=value;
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
  hud.addEventListener('input',e=>{if(e.target.matches('[data-scale]')){const out=hud.querySelector('[data-scale-out]');if(out)out.textContent='×'+Number(e.target.value).toFixed(1);}});
  hud.onchange=e=>{
    lastHud=''; // the field now shows the new value: the next redraw must rewrite it (even if refused)
    if(e.target.matches('[data-scale]')){const size=Number(e.target.value);e.target.blur();send('edit',{contactId:selected,patch:{size}});return;}
    const prop=e.target.closest('[data-prop]');
    if(prop){send('edit',{contactId:selected,patch:{[prop.dataset.prop]:prop.value}});return;}
    if(e.target.closest('[data-size]')){send('edit',{contactId:selected,patch:{size:Number(e.target.closest('[data-size]').value)}});return;}
    if(e.target.matches('[data-name]')){const name=e.target.value.trim();if(name)send('edit',{contactId:selected,patch:{name}});return;}
    const player=e.target.closest('[data-player]');
    if(player){const tok=store.state.tokens.find(t=>t.id===player.dataset.player);try{store.assignTokenControllers(player.dataset.player,player.value?[player.value]:[]);const p=(store.state.players||[]).find(x=>x.id===player.value);notify(p?`🎮 ${p.name} controla a «${tok?.name}».`:`🎮 «${tok?.name}» queda sin jugador (solo Keeper).`);}catch(error){notify(error.message,'error');}return;}
    const seat=e.target.closest('[data-seat]');
    if(seat?.dataset.seat==='contact')send('assignPilot',{contactId:selected,assignment:seat.value});
    else if(seat)send('assign',{station:seat.dataset.seat,assignment:seat.value});
  };
  hud.onkeydown=e=>{if(e.key==='Enter' && e.target.matches('[data-name]'))e.target.blur();};
  // A press anywhere else closes the ring and the card window (a ship press reopens it on release).
  // They are removed in place: a full redraw here would swallow the click that follows.
  root.addEventListener('pointerdown',e=>{
    if((ring||pop) && !e.target.closest?.('.nv-ring,.nv-pop')){ring=null;pop=null;lastHud='';hud.querySelectorAll('.nv-ring,.nv-pop').forEach(x=>x.remove());}
  },true);
  const onKey=e=>{if(e.key==='Escape' && (ring||pop||aim||intent)){ring=null;pop=null;aim=null;intent=null;refresh();}};
  window.addEventListener('keydown',onKey);
  // Captured before the table's shortcuts: in the naval scene V is the texts, not the 2D tools.
  const onLabels=e=>{
    if(e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.key?.toLowerCase()!=='v')return;
    if(document.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]') || e.target.closest?.('vf-select,.orbital-listbox,.veil-modal-backdrop'))return;
    e.preventDefault();toggleLabels();
  };
  window.addEventListener('keydown',onLabels,true);
  // The round control at the top selects a ship of the scene (v2.72).
  // Movable panels (v2.73, user: «permite mover los paneles de sitio»): the selected ship's sheet, the
  // list of ships, the crew's decks and the Keeper's damage window move by pressing and dragging,
  // as the 2D table's character bar and deck do. Each place is remembered in this browser;
  // Alt + double click puts a panel back.
  import('../movablePanel.js').then(({ makeMovable })=>{
    if(disposed)return;
    for(const [name,sel] of [['naval-sheet','.nv-sel'],['naval-ships','.nv-ships'],['naval-decks','.nv-decks'],['naval-damage','.nv-damage']])
      makeMovable(()=>hud.querySelector(sel),name,{area:root,root:hud});
  }).catch(()=>{});
  const onSelect=e=>{const id=e.detail?.id;if(id!=='own' && !read().n.contacts.some(c=>c.id===id))return;selected=id;ring=null;pop=null;if(id!=='own')target=id;refresh();};
  window.addEventListener('veil:naval-select',onSelect);
  const unsubscribe=store.subscribe((_s,keys)=>{if(keys.some(k=>['maps','starship','tokens','userRole','isConnected','roomPaused','claimedTokenId','players'].includes(k)))refresh();});
  refresh();
  import('./map3d.js').then(({createMap3D})=>{
    if(disposed)return;
    view=createMap3D(surface,pick,useFallback,fly);view.camera(camera);lastMapKey='';refresh();
  }).catch(()=>{if(!disposed)useFallback();});
  return {dispose(){disposed=true;clearTimeout(deckTimer);window.removeEventListener('keydown',onKey);window.removeEventListener('keydown',onLabels,true);window.removeEventListener('veil:naval-select',onSelect);unsubscribe();view?.dispose();root.remove();}};
}
