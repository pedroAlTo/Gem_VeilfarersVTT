// The silhouette on the printed Starship Sheet. The four arc values are independent.
export function shipIcon(){
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="44" fill="none" stroke="currentColor" stroke-dasharray="3 4" opacity=".4"/>
        ${[[-38, 38], [52, 128], [142, 218], [232, 308]].map(([a, b]) => { const p = d => [60 + 38 * Math.sin(d * Math.PI / 180), 60 - 38 * Math.cos(d * Math.PI / 180)].map(n => n.toFixed(1)).join(' ');
          return `<path d="M ${p(a)} A 38 38 0 0 1 ${p(b)}" fill="none" stroke="currentColor" stroke-width="5"/>`; }).join('')}
        <path d="M60 30 L74 80 L60 72 L46 80 Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M60 40 L66 70 L60 66 L54 70 Z" fill="none" stroke="currentColor"/></svg>`;
}
function shieldStrip(key,label,slots) {
  const count=slots[key], max=slots.maxPerArc;
  const pips=Array.from({length:Math.min(10,Math.max(max,count))},(_,i)=>`<i class="${i<count?'filled':''}"></i>`).join('');
  return `<span class="nv-compass-${key}" title="${label} ${count}/${max}"><b>${label}</b>
    <span class="nv-pips">${max>10||count>10?'':pips}</span><em>${count}/${max}</em></span>`;
}
export function silhouette(ship) {
  return `<div class="nv-compass">${shipIcon()}${['fore','aft','port','starboard'].map((id,i)=>
    shieldStrip(id,['Fore','Aft','Port','Stbd'][i],ship.shieldArcs)).join('')}</div>`;
}
export function rosterVitals(ship,evasion) {
  return `<div class="nv-glance">${silhouette(ship)}
    <div><span>Hull <b>${ship.hull}/${ship.maxHull}</b></span><span>Heat <b>${ship.heat}/${ship.heatCap}</b></span>
    <span>Evasion <b>${evasion}</b></span><span>MR <b>×${ship.mountRating||1}</b></span>
    <span title="Major / Severe">M/S <b>${ship.major}/${ship.severe}</b></span></div></div>`;
}
