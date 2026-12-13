import { rosterVitals } from './vitals.js';
import { visibleModel } from './shipCatalog.js';
import { crewEvasion, MODEL_TYPES, PROPS, publicEncounter, withScenery, sideOf, SHIP_SIDES } from './encounter.js';
import { escapeHTML as esc, notify } from '../ui.js';

export function navalRoster(map,ship,keeper,tokens=[]){
  if(!map?.naval)return '';
  const n=keeper?withScenery(map.naval):publicEncounter(map.naval);
  const ships=n.contacts.filter(c=>c.kind==='ship');
  const props=n.contacts.filter(c=>c.kind!=='ship');
  const reserve=keeper?n.reserve||[]:[];
  function row(c,stored=false){
    const own=c.id==='own';
    const kind=own?'Tripulación':c.kind==='ship'?SHIP_SIDES[sideOf(c)]:PROPS[c.kind];
    const label=own||c.kind==='ship'?MODEL_TYPES[visibleModel(c.model|| (own?'freighter':'corvette'))]?.label:'';
    const stats=keeper && (own?ship:c.privateShip);
    const glance=stats?.shieldArcs?rosterVitals(stats,own?crewEvasion(ship,n,tokens):stats.evasion):'';
    const action=(key,title)=>`<button type="button" class="hud-btn hud-btn-xs" data-fleet="${key}" aria-label="${title} · ${esc(c.name)}">${title}</button>`;
    return `<div class="roster-token-card glass-panel nv-roster-contact" data-contact="${esc(c.id)}">
      <div class="roster-token-info" style="min-width:0;overflow-wrap:anywhere">
        <div class="roster-name">${esc(c.name)}</div>
        <div class="roster-stats-row">${[kind,label,c.hidden?'Oculta':'',c.pinned?'Fijo':''].filter(Boolean).map(s=>'<span>'+esc(s)+'</span>').join(' · ')}</div>
      </div>
      <div class="roster-card-actions">${stored?action('deploy','Desplegar'):action('select','Ver')+(keeper&&!own?action('reserve','Retirar'):'')}</div>
      ${glance}
    </div>`;
  }
  return `<section class="roster-tokens-list" data-fleet-map="${esc(map.id)}" data-revision="${n.revision}">
    <div class="sidebar-title">NAVES EN ESCENA · ${ships.length+1}</div>
    ${row({id:'own',name:ship?.name||'Nuestra nave',model:ship?.model})}
    ${ships.map(c=>row(c)).join('')}
    ${reserve.length?`<div class="sidebar-title">RESERVA DE ESCENA · ${reserve.length}</div>${reserve.map(c=>row(c,true)).join('')}`:''}
    ${props.length?`<details><summary style="cursor:pointer">Criaturas y elementos · ${props.length}</summary>${props.map(c=>row(c)).join('')}</details>`:''}
  </section>`;
}

export function bindNavalRoster(container,store,network){
  const panel=container.querySelector('[data-fleet-map]');
  if(!panel)return;
  panel.onclick=async event=>{
    const button=event.target.closest('[data-fleet]');
    if(!button||button.disabled)return;
    const map=store.getActiveMap(),n=map?.naval;
    if(!n||map.id!==panel.dataset.fleetMap||String(n.revision)!==panel.dataset.revision)return;
    const id=button.closest('[data-contact]').dataset.contact,order=button.dataset.fleet;
    const select=()=>window.dispatchEvent(new CustomEvent('veil:naval-select',{detail:{id}}));
    if(order==='select'){select();return;}
    button.disabled=true;
    try{
      await network.requestAction({type:'NAVAL_KEEPER',order,contactId:id,mapId:map.id,round:n.round,revision:n.revision});
      if(order==='deploy'&&store.getActiveMap()?.id===map.id)select();
    }catch(error){notify(error.message,'error');}
    finally{button.disabled=false;}
  };
}
