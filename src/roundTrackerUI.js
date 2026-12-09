// The round tracker in the header (v2.68.0, user decision 7 Dec 2026): the round number, then one
// portrait per participant: grey still to act, gold already acted, glowing ✨ holding the Spotlight.
// Characters first, then the adversaries in the round (identical Minions grouped). An adversary the
// party has not discovered is a «?» named «?????» on the players' screens. The Keeper: click to
// select and centre, right click for the menu (Spotlight, acted/pending, take out), «+» to bring a
// token in, ⚙ for how adversaries enter on this scene, and «Nueva ronda». The rules live in
// roundTracker.js; this file draws them and, on the table that holds the game, brings adversaries
// into the round when the party sees them or they stand in the agro area.
import './roundTracker.css';
import { store } from './state.js';
import { escapeHTML as e, notify } from './ui.js';
import { network } from './networkManager.js';
import { actorPortrait } from './tokenAvatars.js';
import { nextSpotlightRound, keeperSpotlightPrice } from './combatState.js';
import { roundRoster, roundRules, roundActivations, roundKeyOf, resetRoundState, roundEligible, inCurrentRound, roundTogglePatch, endOfRoundEffects, roundShips, DEFAULT_ROUND_RULES } from './roundTracker.js';
import { partyEyes } from './canvas/helpers.js';

const isKeeper = () => store.state.userRole === 'keeper' && store.sessionRole !== 'player';
const holdsTable = () => store.sessionRole !== 'player';
const tokensById = ids => store.state.tokens.filter(t => ids.includes(t.id));

// A ship of a naval scene (v2.72): a silhouette instead of a portrait; the crew's ship in teal.
const SHIP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12 L19 6 L22 12 L19 18 Z M8 12 L3 8 M8 12 L3 16" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
function shipChipHTML(entry, keeper) {
  const own = entry.kind === 'own', name = own ? (store.state.starship?.name || entry.name) : entry.name;
  const state = entry.now ? 'is-now' : entry.done ? 'is-done' : 'is-pending';
  const status = own ? (entry.done ? 'toda la tripulación ha actuado' : 'la tripulación actúa en sus puestos') : entry.done ? 'ya ha actuado' : 'todavía no ha actuado';
  return `<button type="button" class="rt-chip ${state} rt-${own ? 'own' : 'ship'}" data-rt-key="${e(entry.key)}" title="${e(name)} · ${status}${keeper && !own ? ' · clic derecho: opciones' : ''}" aria-label="${e(name)}, ${status}">
    <span class="rt-face"><span class="rt-ship-face">${SHIP_ICON}</span></span><span class="rt-name">${e(name)}</span></button>`;
}
function chipHTML(entry, keeper, map) {
  if (entry.kind === 'ship' || entry.kind === 'own') return shipChipHTML(entry, keeper);
  const t = entry.token, hidden = !keeper && !entry.seen;
  const name = hidden || (!keeper && t.hideName) ? '?????' : entry.name;
  const state = entry.down ? 'is-down' : entry.now ? 'is-now' : entry.done ? 'is-done' : 'is-pending';
  const portrait = hidden ? '<span class="rt-unknown" aria-hidden="true">?</span>' : `<img src="${e(actorPortrait(t))}" alt="" loading="lazy" decoding="async">`;
  const count = entry.count > 1 ? `<small class="rt-count">×${entry.live}${keeper || entry.seen ? ` · ${entry.doneCount}/${entry.live}` : ''}</small>` : '';
  const status = entry.down ? 'derrotado' : entry.now ? 'tiene el foco' : entry.done ? 'ya ha actuado' : 'todavía no ha actuado';
  return `<button type="button" class="rt-chip ${state} rt-${entry.kind}" data-rt-key="${e(entry.key)}" title="${e(name)} · ${status}${keeper ? ' · clic derecho: opciones' : ''}" aria-label="${e(name)}, ${status}">
    <span class="rt-face">${portrait}${entry.dying ? '<span class="rt-dying">DYING</span>' : ''}</span>
    <span class="rt-name">${e(name)}</span>${count}${keeper && !entry.seen && entry.kind === 'foe' ? '<span class="rt-unseen" title="Los jugadores aún no lo han descubierto: lo ven como «?»">🚫👁</span>' : ''}</button>`;
}

export class RoundTrackerBar {
  constructor(root) {
    this.root = root;
    this.signature = '';
    this.root.addEventListener('click', event => this.onClick(event));
    this.root.addEventListener('contextmenu', event => this.onMenu(event));
    document.addEventListener('pointerdown', event => { if (this.pop && !this.pop.contains(event.target) && !event.target.closest?.('[data-rt-open]')) this.closePop(); }, true);
    store.subscribe((_, keys = []) => {
      if (!keys.length || keys.some(k => ['tokens', 'maps', 'activeMapId', 'userRole', 'gmVision', 'starship'].includes(k))) { this.render(); this.scheduleScan(); }
    });
    this.render();
    this.scheduleScan();
  }

  render() {
    const map = store.getActiveMap(), keeper = isKeeper();
    const roster = roundRoster(map, store.state.tokens);
    const effects = endOfRoundEffects(map, store.state.tokens, { forPlayers: !keeper });
    const signature = JSON.stringify([keeper, effects, map?.id, roster.round, roster.done, roster.total, roster.entries.map(x => [x.key, x.name, x.done, x.doneCount, x.live, x.now, x.down, x.seen, x.dying, x.token?.hideName, x.token ? actorPortrait(x.token) : x.kind === 'own' ? store.state.starship?.name : x.model])]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.roster = roster; this.effects = effects;
    if (!map) { this.root.innerHTML = ''; this.root.hidden = true; return; }
    this.root.hidden = false;
    // Many in the round: portraits only (the name is in the tooltip), the one acting keeps its name.
    this.root.classList.toggle('is-compact', roster.entries.length > 5);
    const pcs = roster.entries.filter(x => x.kind === 'pc' || x.kind === 'own'), foes = roster.entries.filter(x => x.kind === 'foe' || x.kind === 'ship');
    this.root.innerHTML = `<span class="rt-round" title="Ronda de Spotlight de esta escena"><b>RONDA</b><span>${roster.round}</span></span>
      <div class="rt-list">${pcs.map(x => chipHTML(x, keeper, map)).join('')}${pcs.length && foes.length ? '<span class="rt-sep" aria-hidden="true"></span>' : ''}${foes.map(x => chipHTML(x, keeper, map)).join('')}
      ${keeper ? '<button type="button" class="rt-add" data-rt-open="add" title="Añadir un token de la escena a la ronda" aria-label="Añadir a la ronda">+</button>' : ''}</div>
      ${effects.length ? `<button type="button" class="rt-end" data-rt-open="end" title="Al final de la ronda: ${e(effects.map(x => `${x.label} (${x.token}) · ${x.detail}`).join(' · '))}" aria-label="Efectos de fin de ronda: ${effects.length}"><b>FIN</b><span class="rt-end-icons">${[...new Set(effects.map(x => x.icon))].join('')}</span><small>${effects.length}</small></button>` : ''}
      <span class="rt-progress ${roster.complete ? 'is-complete' : ''}" title="${roster.complete ? 'Ronda completa: el próximo foco abre la siguiente' : 'Participantes que ya han actuado'}">${roster.done} / ${roster.total}${roster.complete ? ' ✓' : ''}</span>
      ${keeper ? `<button type="button" class="rt-gear rt-reset" data-rt-open="reset" title="Reiniciar la ronda o el combate" aria-label="Reiniciar la ronda">↺</button>
      <button type="button" class="rt-gear" data-rt-open="rules" title="Cómo entran los enemigos en la ronda (esta escena)" aria-label="Reglas de entrada en la ronda">⚙</button>
      <button type="button" class="rt-next ${roster.complete ? 'is-ready' : ''}" data-rt-next title="${roster.complete ? 'Ronda completa: abrir ya la siguiente' : 'Abrir ya la siguiente ronda (se abre sola cuando todos han actuado)'}">Nueva ronda ▸</button>` : ''}`;
  }

  entry(key) { return this.roster?.entries.find(x => x.key === key); }

  onClick(event) {
    const next = event.target.closest('[data-rt-next]');
    if (next) { try { nextSpotlightRound(store); } catch (error) { console.warn(error); } return; }
    const open = event.target.closest('[data-rt-open]');
    if (open) { this.openPop(open.dataset.rtOpen, open); return; }
    const chip = event.target.closest('[data-rt-key]');
    if (!chip) return;
    const entry = this.entry(chip.dataset.rtKey);
    if (!entry || (!isKeeper() && !entry.seen)) return;
    if (entry.kind === 'ship' || entry.kind === 'own') { this.focusShip(entry); return; }
    this.focusToken(entry);
  }
  // A ship of the naval scene: the scene selects it (naval/screen.js listens).
  focusShip(entry) { window.dispatchEvent(new CustomEvent('veil:naval-select', { detail: { id: entry.kind === 'own' ? 'own' : entry.contactId } })); }
  // The Keeper's marks on a ship go through the naval scene's authority (one write, with its revision).
  shipMark(contactId, mark) {
    const map = store.getActiveMap(), n = map?.naval;
    if (!n) return;
    network.requestAction({ type: 'NAVAL_KEEPER', order: 'roundMark', mark, contactId, mapId: map.id, round: n.round, revision: n.revision })
      .catch(error => notify(error.message, 'error'));
  }

  onMenu(event) {
    const chip = event.target.closest('[data-rt-key]');
    if (!chip || !isKeeper() || this.entry(chip.dataset.rtKey)?.kind === 'own') return;
    event.preventDefault();
    this.openPop('menu', chip, chip.dataset.rtKey);
  }

  // Select it and bring it to the middle of the map.
  focusToken(entry) {
    const token = entry.token, engine = window.veilCanvas;
    store.update({ selectedTokenId: token.id });
    if (engine && Number.isFinite(engine.zoom)) { engine.panX = engine.displayWidth / 2 - token.x * engine.zoom; engine.panY = engine.displayHeight / 2 - token.y * engine.zoom; }
  }

  closePop() { this.pop?.remove(); this.pop = null; }
  openPop(kind, anchor, key) {
    this.closePop();
    const map = store.getActiveMap();
    if (!map) return;
    const pop = document.createElement('div');
    pop.className = 'rt-pop';
    pop.setAttribute('role', 'menu');
    if (kind === 'menu' && this.entry(key)?.kind === 'ship') {
      const entry = this.entry(key);
      pop.innerHTML = `<div class="rt-pop-title">${e(entry.name)} · nave</div>
        <button type="button" data-act="center">🎯 Seleccionar en la escena</button>
        ${entry.done ? '<button type="button" data-act="pending">↺ Marcar como pendiente</button>' : '<button type="button" data-act="acted">✔ Marcar como ya actuado</button>'}
        <hr><button type="button" data-act="out">⏏ Quitar de la ronda (huye o sale de rango)</button>
        <p class="rt-pop-note">Actuar con ella (maniobra, disparo, sistemas) la marca sola.</p>`;
      pop.onclick = event => {
        const act = event.target.closest('[data-act]')?.dataset.act;
        if (!act) return;
        this.closePop();
        if (act === 'center') this.focusShip(entry); else this.shipMark(entry.contactId, act);
      };
    } else if (kind === 'menu') {
      const entry = this.entry(key);
      if (!entry) return;
      const price = entry.kind === 'foe' ? keeperSpotlightPrice(map, store.state.tokens) : null;
      pop.innerHTML = `<div class="rt-pop-title">${e(entry.name)}${entry.count > 1 ? ' ×' + entry.live : ''} · ${entry.kind === 'pc' ? 'personaje' : 'enemigo / PNJ'}</div>
        <button type="button" data-act="center">🎯 Centrar en el mapa</button>
        ${entry.down ? '' : `<button type="button" data-act="spotlight">✨ Dar el foco${price ? ` (${price.fear ? '1 Fear' : 'gratis'})` : ''}</button>`}
        ${entry.done ? '<button type="button" data-act="pending">↺ Marcar como pendiente</button>' : '<button type="button" data-act="acted">✔ Marcar como ya actuado</button>'}
        <hr><button type="button" data-act="out">⏏ Quitar de la ronda${entry.kind === 'foe' ? ' (huye o sale de rango)' : ' (ausente)'}</button>`;
      pop.onclick = event => {
        const act = event.target.closest('[data-act]')?.dataset.act;
        if (!act) return;
        this.closePop();
        const round = roundKeyOf(map), ids = entry.ids;
        if (act === 'center') this.focusToken(entry);
        if (act === 'spotlight') { const who = tokensById(ids).find(t => !t.roundSpotlight || t.roundSpotlight !== round) || entry.token; store.setTokenSpotlight(who.id, true); }
        if (act === 'acted' || act === 'pending') store.update({ tokens: store.state.tokens.map(t => ids.includes(t.id) ? { ...t, roundSpotlight: act === 'acted' ? round : null } : t) });
        if (act === 'out') store.update({ tokens: store.state.tokens.map(t => { const patch = ids.includes(t.id) && inCurrentRound(t, map) ? roundTogglePatch(t, map) : null; return patch ? { ...t, ...patch } : t; }) });
      };
    } else if (kind === 'add') {
      const outside = store.state.tokens.filter(t => roundEligible(t, map) && !inCurrentRound(t, map));
      const ships = roundShips(map).filter(c => c.roundOut);
      pop.innerHTML = `<div class="rt-pop-title">Añadir a la ronda</div>${outside.length || ships.length ? outside.map(t => `<button type="button" data-add="${e(t.id)}"><img src="${e(actorPortrait(t))}" alt="">${e(t.name)}${t.hidden ? ' <small>(oculto)</small>' : ''}</button>`).join('') +
        ships.map(c => `<button type="button" data-add-ship="${e(c.id)}"><span class="rt-ship-face">${SHIP_ICON}</span>${e(c.name)}</button>`).join('') : '<p class="rt-pop-empty">Todos los tokens de la escena ya están en la ronda.</p>'}`;
      pop.onclick = event => {
        const ship = event.target.closest('[data-add-ship]')?.dataset.addShip;
        if (ship) { this.closePop(); this.shipMark(ship, 'in'); return; }
        const id = event.target.closest('[data-add]')?.dataset.add;
        if (!id) return;
        this.closePop();
        store.update({ tokens: store.state.tokens.map(t => { const patch = t.id === id ? roundTogglePatch(t, map) : null; return patch ? { ...t, ...patch } : t; }) });
      };
    } else if (kind === 'end') {
      const list = this.effects || [];
      pop.innerHTML = `<div class="rt-pop-title">Al final de la ronda ${map.spotlightRound || 1}</div>
        ${list.map(x => `<button type="button" class="rt-end-row" data-token="${e(x.tokenId)}"><span class="rt-end-icon">${x.icon}</span><span><b>${e(x.label)}</b> · ${e(x.token)}<small>${e(x.detail)}</small></span></button>`).join('')}
        <p class="rt-pop-note">Se resuelven solos al abrirse la ronda siguiente, salvo los marcados «a mano», que aplica el Keeper. Clic: centrar el token.</p>`;
      pop.onclick = event => {
        const id = event.target.closest('[data-token]')?.dataset.token, token = id && store.state.tokens.find(t => t.id === id);
        if (!token) return;
        this.closePop();
        this.focusToken({ token });
      };
    } else if (kind === 'reset') {
      const round = map.spotlightRound || 1;
      pop.innerHTML = `<div class="rt-pop-title">Reiniciar · ronda ${round}</div>
        <button type="button" data-reset="round">↺ Reiniciar esta ronda<small>Todos vuelven a pendiente y nadie tiene el foco. Siguen los mismos participantes.</small></button>
        <button type="button" data-reset="combat">⟲ Reiniciar el combate (Ronda 1)<small>Vuelve a la Ronda 1 solo con los personajes: los enemigos salen y entran de nuevo al verlos, tocarlos o por agro.</small></button>`;
      pop.onclick = event => {
        const mode = event.target.closest('[data-reset]')?.dataset.reset;
        if (!mode) return;
        this.closePop();
        const live = store.getActiveMap();
        if (!live) return;
        const next = resetRoundState(live, store.state.maps, store.state.tokens, mode);
        store.update({ maps: next.maps, tokens: next.tokens });
        store.addLog({ sender: 'Keeper', type: 'ROUND', title: mode === 'combat' ? 'Combate reiniciado · Ronda 1' : `Ronda ${next.round} reiniciada`, details: mode === 'combat' ? 'Solo los personajes; los enemigos vuelven a entrar al verlos, tocarlos o por agro.' : 'Todos vuelven a pendiente; nadie tiene el foco.' });
        this.scheduleScan();
      };
    } else if (kind === 'rules') {
      const r = roundRules(map);
      const toggle = (key, label) => `<label class="rt-switch"><span>${label}</span><input type="checkbox" data-rule="${key}" ${r[key] ? 'checked' : ''}></label>`;
      pop.innerHTML = `<div class="rt-pop-title">Entran en la ronda · esta escena</div>
        ${toggle('seen', 'Al verlos algún PJ (línea de visión)')}
        ${toggle('touched', 'Al moverlos, darles el foco o actuar con ellos')}
        ${toggle('agro', 'Área de agro alrededor de los PJ')}
        <label class="rt-switch ${r.agro ? '' : 'is-off'}"><span>Radio del agro</span><input type="range" min="1" max="60" step="1" value="${r.agroMeters}" data-rule="agroMeters"><output>${r.agroMeters} m</output></label>
        ${toggle('agroWalls', 'Los muros sólidos cortan el agro')}
        <p class="rt-pop-note">Una vez dentro se quedan aunque dejen de verse; salen al quitarlos o al caer (tachados hasta el final de la ronda).</p>`;
      pop.oninput = event => {
        const input = event.target.closest('[data-rule]');
        if (!input) return;
        const key = input.dataset.rule, value = input.type === 'range' ? Number(input.value) : input.checked;
        if (input.type === 'range') input.nextElementSibling.textContent = `${value} m`;
        const live = store.getActiveMap();
        store.update({ maps: store.state.maps.map(m => m.id === live.id ? { ...m, roundRules: { ...DEFAULT_ROUND_RULES, ...(m.roundRules || {}), [key]: value } } : m) });
        if (key === 'agro') pop.querySelector('[data-rule="agroMeters"]').closest('label').classList.toggle('is-off', !value);
        this.scheduleScan();
      };
    }
    document.body.append(pop);
    const box = anchor.getBoundingClientRect();
    pop.style.top = `${Math.round(box.bottom + 6)}px`;
    pop.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - pop.offsetWidth - 8, box.left)))}px`;
    this.pop = pop;
    pop.querySelector('button, input')?.focus();
  }

  // On the table that holds the game: bring in what the party sees or what stands in the agro area.
  scheduleScan() {
    if (!holdsTable() || this.scanTimer) return;
    this.scanTimer = setTimeout(() => { this.scanTimer = null; this.scan(); }, 250);
  }
  scan() {
    const map = store.getActiveMap(), engine = window.veilCanvas;
    if (!map || !holdsTable()) return;
    const viewers = engine?.visionTokens ? engine.visionTokens().filter(partyEyes) : [];
    const sees = foe => !!engine?.partySees && viewers.length > 0 && engine.partySees(viewers, foe.x, foe.y, map);
    let patches;
    try { patches = roundActivations(map, store.state.tokens, sees); } catch (error) { console.warn('Round tracker:', error); return; }
    if (!patches.size) return;
    store.update({ tokens: store.state.tokens.map(t => patches.has(t.id) ? { ...t, ...patches.get(t.id) } : t) });
  }
}

export function mountRoundTracker() {
  const header = document.querySelector('.header-hud');
  if (!header || header.querySelector('#round_tracker')) return null;
  const root = document.createElement('nav');
  root.id = 'round_tracker';
  root.className = 'round-tracker';
  root.setAttribute('aria-label', 'Control de rondas');
  const left = header.querySelector('.header-left');
  if (left) left.after(root); else header.prepend(root);
  return new RoundTrackerBar(root);
}
