import { sanitizeHTML, escapeHTML as esc, notify, deferWhileSelecting } from './ui.js';
// src/starshipManager.js
// The Starship tab: the Veilfarers Starship Sheet (two printed pages) as an editable panel.
// Every printed rule line comes from starshipSheetData.js; the Keeper edits, players read and roll.

import { store } from './state.js';
import { network } from './networkManager.js';
import { nextSpotlightRound, roundKey } from './combatState.js';
import { shipWithChanges } from './starshipJump.js';
import { audio } from './audioEngine.js';
import { shipIcon } from './naval/vitals.js';
import { modelOptions } from './naval/modelOptions.js';
import { mountArc, fixedForward } from './naval/mountRules.js';
import { recoverArcs, resolveHullHit } from './naval/hull.js';
import { crewEvasion } from './naval/encounter.js';
import {
  ARC_IDS, ARC_LABELS, ARC_NOTE, CLASS_ACTIONS, CLASS_ACTIONS_NOTE, CLASS_NOTE, DRIVE_MODES, ENGINEERING, ENGINEERING_NOTE,
  HEAT_NOTE, hullBands, HULL_NOTE, HULL_STATES, MANEUVERS, MANEUVER_NOTE, MODULES_NOTE, MODULE_SLOTS, MOVE_NOTE,
  QUIRKS_NOTE, RANGE_BANDS, SENSOR_LOCK, SHIP_CLASSES, SHIP_SIZES, STATIONS, SYSTEMS, SYSTEMS_NOTE, WEAPONS_NOTE,
  applyClass, applyCatalog, shipEvasion, shipSheet,
} from './starshipSheetData.js';
import { SHIP_CATALOG, CATALOG_GROUPS, SHIP_WEAPONS, SHIP_MODULES, MODULE_STATUS, MOUNT_ARCS, QUIRKS, MODEL_TYPES, visibleModel, FAMILIES,
  familiesFor, scaleOf, mountRatingFor, weaponById, moduleById, shipById, MOUNT_RATINGS, validMountRating } from './naval/shipCatalog.js';
// Where the Mount Rating comes from, when it is not the hull scale's: the book or the Keeper's choice.
const mrNote = ship => { const book = shipById(ship.catalogId)?.mr, scale = mountRatingFor(ship.tier); return ship.mountRating === (book || scale) ? (book && book !== scale ? ' (según el libro)' : '') : ' (elegido a mano)'; };

// Book selectors of the sheet (v2.72, user request: «añade selector para armas, componentes,
// tripulación, class, etc.… Todos los selectores tienen datos de los libros»). vf-select has no
// option groups: a disabled line names each group. «Personalizada» keeps the free-text fields.
const opt = (value, label, selected = false, disabled = false) => `<option value="${esc(value)}"${selected ? ' selected' : ''}${disabled ? ' disabled' : ''}>${esc(label)}</option>`;
const groupLine = label => opt('group:' + label, '── ' + label + ' ──', false, true);
const CUSTOM = 'custom';

const pips = (filled, total, cls = '') => Array.from({ length: total }, (_, i) =>
  `<i class="ss-pip ${cls} ${i < filled ? 'is-on' : ''}"></i>`).join('');
const title = text => `<h4 class="ss-title"><span>${text}</span></h4>`;
const note = text => `<p class="ss-note" data-no-i18n>${esc(text)}</p>`;
// Rule text from the printed sheet keeps its English rule terms, like the cards.
const rule = text => `<span data-no-i18n>${esc(text)}</span>`;

function setPath(target, path, value) {
  const keys = path.split('.');
  let node = target;
  keys.slice(0, -1).forEach((key, i) => {
    const next = keys[i + 1];
    node[key] = Array.isArray(node[key]) ? [...node[key]] : node[key] && typeof node[key] === 'object' ? { ...node[key] } :
      /^\d+$/.test(next) ? [] : {};
    node = node[key];
  });
  node[keys.at(-1)] = value;
}

export class StarshipManager {
  constructor(containerElement) {
    this.container = containerElement;
    this.page = 'combat';
    this.container.addEventListener('click', event => this.onClick(event));
    this.container.addEventListener('change', event => this.onChange(event));
    this.render();
    store.subscribe((state, keys) => {
      const shipKeys = ['starship', 'userRole', 'activeMapId', 'maps'];
      if (keys.some(key => shipKeys.includes(key))) return this.render();
      // Tokens move all the time: only the pilot's Instinct and the crew list matter here,
      // and a field being edited must not lose its text.
      if (keys.includes('tokens') && !this.container.contains(document.activeElement)) this.render();
    });
  }

  get keeper() { return store.state.userRole === 'keeper' && store.sessionRole !== 'player'; }

  crew() {
    const seen = new Set();
    return store.state.tokens.filter(t => t.isPlayer && t.actorType !== 'drone' && !seen.has(t.id) && seen.add(t.id));
  }

  text(path, value, { label = '', long = false, size = '' } = {}) {
    if (!this.keeper) return `<span class="ss-value" data-no-i18n>${esc(value) || '—'}</span>`;
    const attrs = `data-ship-text="${path}" aria-label="${esc(label)}" maxlength="${long ? 4000 : 200}"`;
    return long ? `<textarea class="hud-input ss-area" ${attrs}>${esc(value)}</textarea>` :
      `<input class="hud-input ss-input ${size}" ${attrs} value="${esc(value)}">`;
  }

  // A labelled field for list rows (weapons, modules): the label is the placeholder.
  cell(path, value, label) {
    return `<input class="hud-input ss-input is-cell" data-ship-text="${path}" placeholder="${label}" aria-label="${label}" maxlength="200" value="${esc(value || '')}">`;
  }

  number(path, value, max, label) {
    return this.keeper ? `<input class="hud-input ss-num" type="number" min="0" max="${max}" data-ship-int="${path}" data-max="${max}" aria-label="${esc(label)}" value="${value}">`
      : `<b>${value}</b>`;
  }

  // Class / Frame: a hull of the books fills the sheet; «Personalizada» leaves the name to write.
  classField(ship) {
    if (!this.keeper) return `<span class="ss-value" data-no-i18n>${esc(ship.hullClass) || '—'}</span>`;
    const book = shipById(ship.catalogId);
    const select = `<vf-select class="hud-select" data-ship-catalog aria-label="Nave del libro">${opt(CUSTOM, 'Personalizada', !book)}${CATALOG_GROUPS.map(group =>
      groupLine(group) + SHIP_CATALOG.filter(x => x.group === group).map(x => opt(x.id, `${x.name} · T${x.tier}`, x.id === book?.id)).join('')).join('')}</vf-select>`;
    return book ? select : `<span class="ss-pair">${select}${this.text('hullClass', ship.hullClass, { label: 'Class / Frame' })}</span>`;
  }

  // Captain: a member of the crew, the same seat as the Captain station.
  captainField(ship, crew) {
    if (!this.keeper) return `<span class="ss-value" data-no-i18n>${esc(ship.captain) || '—'}</span>`;
    const current = crew.find(t => t.id === ship.stations.captain) || crew.find(t => t.name === ship.captain);
    return `<vf-select class="hud-select" data-ship-captain aria-label="Captain">${opt('', '—', !current)}${crew.map(t => opt(t.id, t.name, t.id === current?.id)).join('')}</vf-select>`;
  }

  // A weapon row: the book's weapon (damage, range and tags filled in) and its mount arc.
  weaponRow(w, i, ship) {
    const book = weaponById(w.id) || SHIP_WEAPONS.find(x => x.name.toLowerCase() === String(w.name || '').trim().toLowerCase());
    const allowed = familiesFor(ship.tier);
    const options = opt(CUSTOM, 'Personalizada', !book) + FAMILIES.map(family => {
      const list = SHIP_WEAPONS.filter(x => x.family === family);
      return list.length ? groupLine(family + (allowed.includes(family) ? '' : ' · no cabe en este Tier')) + list.map(x => opt(x.id, `${x.name} · ${x.damage || 'especial'} · ${x.range}`, x.id === book?.id, !allowed.includes(family) && x.id !== book?.id)).join('') : '';
    }).join('');
    const currentArc = mountArc(book || w, i, w.arc);
    const arcs = MOUNT_ARCS.map(a => opt(a, a, a === currentArc)).join('');
    const stats = book ? `<span class="ss-weapon-book"><b>${esc(book.damage || '—')}</b> · ${esc(book.range)}${book.min && book.min !== 'Engagement' ? ' (mín. ' + esc(book.min) + ')' : ''} · ${esc(book.tags || '')} · <small>${esc(book.family)} · ${esc(book.source)}${book.hardpoints > 1 ? ' · ' + book.hardpoints + ' hardpoints' : ''}</small></span>`
      : `<div class="ss-weapon-stats">${[['range', 'Range'], ['damage', 'Damage'], ['tags', 'Tags']].map(([k, label]) => this.cell(`weapons.${i}.${k}`, w[k], label)).join('')}</div>`;
    return `<div class="ss-weapon"><div class="ss-weapon-name"><vf-select class="hud-select" data-ship-weapon="${i}" aria-label="Arma ${i + 1}">${options}</vf-select>
        <vf-select class="hud-select ss-arc-select" data-ship-text="weapons.${i}.arc" aria-label="Arco" ${fixedForward(book || w)?'disabled':''}>${arcs}</vf-select>
        <button type="button" class="ss-x" data-act="remove" data-list="weapons" data-index="${i}" aria-label="Quitar arma">×</button></div>
      ${book ? '' : this.cell(`weapons.${i}.name`, w.name, 'Name')}${stats}</div>`;
  }

  // A module row: the book's module (type, slots and effect) and its status.
  moduleRow(m, i) {
    const book = moduleById(m.id) || SHIP_MODULES.find(x => x.name.toLowerCase() === String(m.name || '').trim().toLowerCase());
    const types = [...new Set(SHIP_MODULES.map(x => x.type))];
    const options = opt(CUSTOM, 'Personalizado', !book) + types.map(type => groupLine(type) + SHIP_MODULES.filter(x => x.type === type).map(x => opt(x.id, `${x.name} · ${x.slots} slot${x.slots === 1 ? '' : 's'}`, x.id === book?.id)).join('')).join('');
    const status = MODULE_STATUS.map(x => opt(x, x, x === (m.status || 'Online'))).join('');
    return `<div class="ss-module"><div class="ss-weapon-name"><vf-select class="hud-select" data-ship-module="${i}" aria-label="Módulo ${i + 1}">${options}</vf-select>
        <vf-select class="hud-select ss-arc-select" data-ship-text="modules.${i}.status" aria-label="Estado">${status}</vf-select>
        <button type="button" class="ss-x" data-act="remove" data-list="modules" data-index="${i}" aria-label="Quitar módulo">×</button></div>
      ${book ? `<span class="ss-weapon-book"><b>${esc(book.type)}</b> · ${book.slots} slot${book.slots === 1 ? '' : 's'} · ${esc(book.effect)} <small>· ${esc(book.source)}</small></span>`
        : `<div class="ss-weapon-stats">${this.cell(`modules.${i}.name`, m.name, 'Module')}${this.cell(`modules.${i}.slots`, m.slots, 'Slots')}${this.cell(`modules.${i}.type`, m.type, 'Type')}</div>`}</div>`;
  }

  render() {
    if (deferWhileSelecting(this.container, () => this.render())) return;
    const state = store.getState();
    const ship = shipSheet(state.starship);
    const keeper = this.keeper, encounter = store.getActiveMap()?.naval;
    const crew = this.crew(), byId = id => state.tokens.find(t => t.id === id);
    const pilot = byId(ship.stations.pilot);
    const instinct = pilot?.traits?.instinct || 0;
    const evasion = encounter ? crewEvasion(ship, encounter, state.tokens) : shipEvasion(ship, instinct);
    const header = `<header class="ss-head">
      <div class="ss-brand"><b>VEILFARERS</b><small>STARSHIP SHEET</small></div>
      <div class="ss-tier"><span>Tier</span>${this.number('tier', ship.tier, 5, 'Tier')}</div>
      <label class="ss-field ss-wide"><small>Ship Name</small>${this.text('name', ship.name, { label: 'Ship Name' })}</label>
      <label class="ss-field ss-wide"><small>Class / Frame · nave del libro</small>${this.classField(ship)}</label>
      <label class="ss-field"><small>Registry / Transponder</small>${this.text('registry', ship.registry, { label: 'Registry / Transponder' })}</label>
      <label class="ss-field"><small>Captain</small>${this.captainField(ship, crew)}</label>
      <label class="ss-field"><small>Modelo 3D</small>${keeper
        ? `<vf-select class="hud-select" data-ship-model aria-label="Modelo 3D">${modelOptions(ship.model)}</vf-select>`
        : `<span class="ss-value">${esc(MODEL_TYPES[visibleModel(ship.model)]?.label || '—')}</span>`}</label>
      <label class="ss-field"><small>Home Port</small>${this.text('homePort', ship.homePort, { label: 'Home Port' })}</label>
      <label class="ss-field"><small>Tamaño en la mesa</small>${keeper
        ? `<vf-select class="hud-select" data-ship-size aria-label="Tamaño en la mesa">${SHIP_SIZES.map(z => `<option value="${z.value}" ${z.value === ship.size ? 'selected' : ''}>${z.label} ×${String(z.value).replace('.', ',')}</option>`).join('')}</vf-select>`
        : `<span class="ss-value">${SHIP_SIZES.find(z => z.value === ship.size).label} ×${String(ship.size).replace('.', ',')}</span>`}</label>
    </header>
    <nav class="ss-pages" role="tablist">
      <button type="button" role="tab" data-page="combat" aria-selected="${this.page === 'combat'}">Combate</button>
      <button type="button" role="tab" data-page="record" aria-selected="${this.page === 'record'}">Registro</button>
    </nav>`;
    this.container.innerHTML = sanitizeHTML(`<div class="starship-sheet">${header}${this.page === 'record'
      ? this.recordPage(ship, crew) : this.combatPage(ship, { evasion, instinct, crew, byId, encounter })}</div>`);
  }

  combatPage(ship, { evasion, instinct, crew, byId, encounter }) {
    const keeper = this.keeper;
    const critical = ship.hull > 0 && ship.hull <= 2, dying = ship.hull === 0;
    const vitals = `<section class="ss-vitals">
      <div class="ss-hex"><b>${evasion}</b><span>Evasion</span><small>${encounter ? 'Escena naval' : `Base ${ship.evasionBase} + Pilot ${instinct >= 0 ? '+' : ''}${instinct}`}</small>
        ${keeper ? `<label class="ss-mini">Base ${this.number('evasionBase', ship.evasionBase, 100, 'Base Evasion')}</label>` : ''}</div>
      <div class="ss-ring ${critical ? 'is-critical' : ''} ${dying ? 'is-dying' : ''}">
        <div class="ss-dial" style="--fill:${Math.min(100, ship.hull / Math.max(1, ship.maxHull) * 100)}%"><b>${ship.hull}<small>/${ship.maxHull}</small></b></div><span>Hull</span><small>Integrity · Max</small>
        ${keeper ? `<div class="ss-step"><button type="button" data-act="hull" data-delta="-1" aria-label="−1 Hull">−</button><button type="button" data-act="hull" data-delta="1" aria-label="+1 Hull">+</button></div>` : ''}</div>
      <div class="ss-heat ${ship.heat > ship.heatCap ? 'is-over' : ''}"><b>${ship.heat}<small>/${ship.heatCap}</small></b><span>Heat</span><small>Cap</small>
        ${keeper ? `<div class="ss-step"><button type="button" data-act="heat" data-delta="-1" aria-label="−1 Heat">−</button><button type="button" data-act="heat" data-delta="1" aria-label="+1 Heat">+</button></div>` : ''}</div>
      <div class="ss-mr" title="Mount Rating: el daño de cada arma de la nave se multiplica por este valor (escala del casco, Corebook cap. 17)"><b>×${ship.mountRating}</b><span>Mount Rating</span>
        <small>${esc(scaleOf(ship.tier).label)} · Tier ${ship.tier}</small><small>Daño de armas ×${ship.mountRating}${mrNote(ship)}</small>
        ${keeper ? `<div class="ss-mr-pick" role="group" aria-label="Mount Rating">${MOUNT_RATINGS.map(m => `<button type="button" data-act="mr" data-value="${m.value}" aria-pressed="${m.value === ship.mountRating}" title="${esc(m.label)}">×${m.value}</button>`).join('')}</div>` : ''}</div>
    </section>
    ${ship.feature ? `<p class="ss-feature"><b>${esc(ship.feature)}.</b> ${esc(ship.featureText)}</p>` : ''}
    ${critical || dying ? `<p class="ss-alert">${dying ? 'Hull 0 · Dying' : 'Critically Damaged · Disadvantage'}</p>` : ''}
    ${ship.visible ? '<p class="ss-alert is-heat">Visible · +2 to be hit</p>' : ''}`;

    const arcs = `<section class="ss-box">${title('Shield Arcs — Armor Slots')}
      <div class="ss-arcs">${ARC_IDS.map(arc => `<div class="ss-arc"><b>${ARC_LABELS[arc]}</b>
        <span class="ss-arc-count">${ship.shieldArcs[arc]}<small>/${ship.shieldArcs.maxPerArc}</small></span>
        <div class="ss-pips">${pips(ship.shieldArcs[arc], Math.max(ship.shieldArcs.maxPerArc, ship.shieldArcs[arc]), 'hex')}</div>
        ${keeper ? `<div class="ss-step"><button type="button" data-act="arc" data-arc="${arc}" data-delta="-1" aria-label="−1 ${arc}">−</button><button type="button" data-act="arc" data-arc="${arc}" data-delta="1" aria-label="+1 ${arc}">+</button></div>` : ''}</div>`).join('')}</div>
      ${keeper ? `<label class="ss-mini">Max Slots ${this.number('shieldArcs.maxPerArc', ship.shieldArcs.maxPerArc, 100, 'Max Slots')}</label>` : ''}
      ${note(ARC_NOTE)}</section>`;

    const damage = `<section class="ss-box">${title('Damage & Hull')}${note(HULL_NOTE)}
      <ol class="ss-bands">${hullBands(ship).map((band, i) => `<li style="--step:${i}"><b>${band.range}</b><small>${band.label}</small></li>`).join('')}</ol>
      <div class="ss-track"><span>Hull</span><div class="ss-pips">${pips(ship.hull, ship.maxHull, 'hex')}</div></div>
      <div class="ss-track"><span>Heat</span><div class="ss-pips">${pips(ship.heat, Math.max(ship.heatCap, ship.heat), 'hex heat')}</div><em>${esc(HEAT_NOTE)}</em></div>
      ${keeper ? `<div class="ss-row"><label class="ss-mini">Max Hull ${this.number('maxHull', ship.maxHull, 10000, 'Max Hull')}</label><label class="ss-mini">Heat Cap ${this.number('heatCap', ship.heatCap, 10000, 'Heat Cap')}</label></div>` : ''}
      ${keeper ? `<div class="ss-row"><label class="ss-mini">Major ${this.number('major', ship.major, 9999, 'Major')}</label><label class="ss-mini">Severe ${this.number('severe', ship.severe, 10000, 'Severe')}</label></div>` : ''}
      ${note(HULL_STATES)}
      ${keeper ? `<div class="ss-damage"><small>Daño entrante (tras Mount Rating)</small>
        <input id="naval_raw" class="hud-input ss-num" type="number" min="0" value="0" aria-label="Daño naval entrante">
        <vf-select id="naval_arc" class="hud-select">${ARC_IDS.map(a => `<option value="${a}">${ARC_LABELS[a]}</option>`).join('')}</vf-select>
        <vf-select id="naval_type" class="hud-select" aria-label="Tipo de daño"><option value="physical">Physical</option><option value="energy">Energy</option><option value="void">Void</option><option value="neural">Neural</option></vf-select>
        <vf-select id="naval_system" class="hud-select"><option value="">Sin sistema declarado</option>${SYSTEMS.map(s => `<option value="${esc(s.key)}">${esc(s.label)}</option>`).join('')}</vf-select>
        <label class="hud-checkbox-label"><input type="checkbox" id="naval_critical"> Crítico</label>
        <button type="button" class="hud-btn hud-btn-danger" data-act="damage">Aplicar a esta nave</button></div>` : ''}</section>`;

    const systems = `<section class="ss-box">${title('Systems')}${note(SYSTEMS_NOTE)}
      ${SYSTEMS.map(({ key, label }) => { const value = ship.systems?.[key] ?? 3; return `<div class="ss-system ${value === 0 ? 'is-off' : ''}"><span data-no-i18n>${esc(label)}</span>
        <div class="ss-pips">${[1, 2, 3].map(n => keeper ? `<button type="button" class="ss-pip hex ${n <= value ? 'is-on' : ''}" data-act="system" data-system="${esc(key)}" data-value="${n === value ? n - 1 : n}" aria-label="${esc(label)} ${n}"></button>` : `<i class="ss-pip hex ${n <= value ? 'is-on' : ''}"></i>`).join('')}</div>
        <small>${value === 0 ? 'offline' : ship.compensated === key ? 'Compensate' : ''}</small></div>`; }).join('')}
      ${ship.heatCheckPending ? '<button type="button" class="hud-btn hud-btn-danger" data-act="overheat">Resolver sobrecalentamiento · Pilot DC 15</button>' : ''}
      ${keeper ? `<label class="hud-checkbox-label"><input type="checkbox" data-ship-bool="firedThisRound" ${ship.firedThisRound ? 'checked' : ''}> Weapons fired this round</label>` : ''}</section>`;

    const stations = `<section class="ss-box">${title('Stations')}
      ${STATIONS.map(st => { const who = byId(ship.stations[st.id]); return `<div class="ss-station"><b class="ss-chip">${st.label}</b><small>${st.trait}</small>
        ${keeper ? `<vf-select class="hud-select" data-ship-text="stations.${st.id}" aria-label="${st.label}"><option value="">—</option>${crew.map(t => `<option value="${esc(t.id)}" ${t.id === ship.stations[st.id] ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</vf-select>`
          : `<span class="ss-value" data-no-i18n>${esc(who?.name || '—')}</span>`}</div>`; }).join('')}
      ${encounter ? '<p class="ss-note">En la escena naval los puestos se asignan sobre el mapa.</p>' : ''}</section>`;

    const mounts = ship.weapons.reduce((sum, w) => sum + (weaponById(w.id)?.hardpoints || 1), 0);
    const weapons = `<section class="ss-box">${title('Ship Weapons')}
      <p class="ss-mount"><b>Mount Rating ×${ship.mountRating}</b> · ${esc(scaleOf(ship.tier).label)} · Hardpoints <b class="${mounts > ship.hardpoints ? 'is-over' : ''}">${mounts}/${ship.hardpoints}</b> · familias: ${esc(familiesFor(ship.tier).join(', '))}</p>
      <div class="ss-weapons">${ship.weapons.map((w, i) => keeper ? this.weaponRow(w, i, ship)
        : `<div class="ss-weapon"><b data-no-i18n>${esc(w.name || '—')}</b><small data-no-i18n>${['arc', 'range', 'damage', 'tags'].map(k => esc(w[k] || '')).filter(Boolean).join(' · ')}</small></div>`).join('')}</div>
      ${keeper ? `<button type="button" class="hud-btn hud-btn-xs" data-act="add" data-list="weapons" ${ship.weapons.length >= 12 ? 'disabled' : ''}>+ Arma</button>` : ''}
      ${note(WEAPONS_NOTE)}</section>`;

    const lock = `<section class="ss-box">${title('Sensor Lock')}<p class="ss-rule">${rule(SENSOR_LOCK.intro)}</p>
      <div class="ss-dcs">${SENSOR_LOCK.dcs.map(([band, dc]) => `<div><small>${band}</small><b>${dc}</b></div>`).join('')}</div>${note(SENSOR_LOCK.footnote)}
      <p class="ss-rule">${rule(SENSOR_LOCK.success)}</p>
      <div class="ss-row"><label class="ss-field ss-grow"><small>Locked Target</small>${this.text('lockedTarget', ship.lockedTarget, { label: 'Locked Target' })}</label>
        <label class="hud-checkbox-label">${keeper ? `<input type="checkbox" data-ship-bool="lockSpent" ${ship.lockSpent ? 'checked' : ''}>` : ship.lockSpent ? '✓' : '○'} Lock Spent</label></div>
      <details class="ss-more"><summary>Breaking a lock</summary><p class="ss-rule">${rule(SENSOR_LOCK.breaking)}</p></details></section>`;

    const drive = `<section class="ss-box">${title('Drive Modes')}<div class="ss-drives">${DRIVE_MODES.map(mode =>
      `<button type="button" class="ss-drive" data-act="drive" data-mode="${mode.id}" aria-pressed="${ship.driveMode === mode.id}" ${keeper ? '' : 'disabled'}><b>${mode.id}</b>${rule(mode.text)}</button>`).join('')}</div></section>`;

    const arcOptions = selected => ARC_IDS.map(a => `<option value="${a}" ${a === selected ? 'selected' : ''}>${ARC_LABELS[a]}</option>`).join('');
    const params = {
      reinforce: `<vf-select class="hud-select" data-param="arc">${arcOptions('fore')}</vf-select>`,
      reroute: `<vf-select class="hud-select" data-param="from">${arcOptions('aft')}</vf-select>→<vf-select class="hud-select" data-param="to">${arcOptions('fore')}</vf-select>`,
      compensate: `<vf-select class="hud-select" data-param="system">${SYSTEMS.map(s => `<option value="${esc(s.key)}">${esc(s.label)}</option>`).join('')}</vf-select>`,
    };
    const engineering = `<section class="ss-box">${title('Engineering')}<div class="ss-eng">${ENGINEERING.map(op =>
      `<div class="ss-op"><div><b>${op.name}</b>${op.cost ? ` <small>(${op.cost})</small>` : ''} — ${rule(op.text)}</div>
        ${keeper ? `<div class="ss-op-do">${params[op.id] || ''}<button type="button" class="hud-btn hud-btn-xs" data-act="engineer" data-op="${op.id}">Aplicar</button></div>` : ''}</div>`).join('')}</div>
      ${note(ENGINEERING_NOTE)}
      ${keeper && !encounter ? '<button type="button" class="hud-btn hud-btn-secondary" data-act="end-round" title="Regenerate 2 per arc; idle Heat −1">Fin de ronda naval</button>' : ''}${encounter ? '<p class="ss-note">En la escena naval la ronda se cierra con el control de ronda de arriba.</p>' : ''}</section>`;

    const classActions = `<section class="ss-box">${title('Class Actions in Ship Combat')}${note(CLASS_ACTIONS_NOTE)}
      <ul class="ss-classes">${CLASS_ACTIONS.map(a => `<li><button type="button" class="ss-link" data-act="class-action" data-name="${esc(a.cls + ' · ' + a.name)}" data-text="${esc(a.text)}"><b>${a.cls} · ${a.name}</b>${a.cost ? ` (${a.cost})` : ''}</button> — ${rule(a.text)}</li>`).join('')}</ul></section>`;

    return vitals + arcs + damage + systems + stations + weapons + lock + drive + engineering + classActions;
  }

  recordPage(ship) {
    const keeper = this.keeper;
    const arcPips = arc => `<div class="ss-sil-pips ss-sil-${arc}">${pips(ship.shieldArcs[arc], ship.shieldArcs.maxPerArc, 'hex')}</div>`;
    const silhouette = `<section class="ss-box">${title('Ship Silhouette')}<div class="ss-silhouette">
      <span class="ss-sil-label is-fore">Fore</span><span class="ss-sil-label is-aft">Aft</span><span class="ss-sil-label is-port">Port</span><span class="ss-sil-label is-stbd">Stbd</span>
      ${ARC_IDS.map(arcPips).join('')}
      ${shipIcon()}
      </div>${note('Shield arc diagram — mark Armor Slot damage per arc (Fore / Aft / Port / Stbd)')}</section>`;

    // A quirk of the Corebook d10 tables, or written by hand.
    const quirk = (kind, i) => {
      const value = ship.quirks[kind][i], book = QUIRKS[kind].find(([name]) => name === value);
      const picker = keeper ? `<vf-select class="hud-select" data-ship-quirk="${kind}.${i}" aria-label="Quirk">${opt('', '—', !value)}${QUIRKS[kind].map(([name, effect], n) => opt(name, `${n + 1}. ${name}`, name === value)).join('')}${opt(CUSTOM, 'Personalizado…', !!value && !book)}</vf-select>` : '';
      return `<div class="ss-quirk"><b class="ss-chip">${kind === 'positive' ? 'Positive' : 'Negative'}</b>${keeper ? picker : `<span class="ss-value" data-no-i18n>${esc(value) || '—'}</span>`}
        ${keeper && value && !book ? this.text(`quirks.${kind}.${i}`, value, { label: kind }) : ''}${book ? `<small class="ss-quirk-text">${esc(book[1])}</small>` : ''}</div>`;
    };
    const quirks = `<section class="ss-box">${title('Ship Quirks')}${note(QUIRKS_NOTE)}${[0, 1].map(i => quirk('positive', i)).join('')}${[0, 1].map(i => quirk('negative', i)).join('')}</section>`;

    const used = ship.modules.reduce((sum, m) => sum + (moduleById(m.id)?.slots ?? (parseInt(m.slots, 10) || 0)), 0);
    const modules = `<section class="ss-box">${title('Modular Systems')}
      <div class="ss-slots"><small>Installation Slots</small>${MODULE_SLOTS.map(([tier, n]) => `<div class="${String(ship.tier) === tier.slice(-1) ? 'is-current' : ''}"><small>${tier}</small><b>${n}</b></div>`).join('')}</div>
      <p class="ss-mount">Slots usados <b class="${used > ship.systemSlots ? 'is-over' : ''}">${used}/${ship.systemSlots}</b></p>
      <div class="ss-weapons">${ship.modules.map((m, i) => keeper ? this.moduleRow(m, i)
        : `<div class="ss-weapon"><b data-no-i18n>${esc(m.name || '—')}</b><small data-no-i18n>${['slots', 'type', 'status'].map(k => esc(String(m[k] ?? ''))).filter(Boolean).join(' · ')}</small></div>`).join('')}</div>
      ${keeper ? `<button type="button" class="hud-btn hud-btn-xs" data-act="add" data-list="modules" ${ship.modules.length >= 16 ? 'disabled' : ''}>+ Módulo</button>` : ''}
      ${note(MODULES_NOTE)}</section>`;

    const classes = `<section class="ss-box">${title('Ship Classes')}
      <div class="ss-table ss-classes-table"><span>Class</span><span>Tier</span><span>Hull</span><span>Slots/Arc</span><span>Heat</span><span>Evasion</span><span>MR</span>
      ${SHIP_CLASSES.map(c => `<span>${keeper ? `<button type="button" class="ss-link" data-act="class" data-class="${c.id}" title="Aplicar a la nave">${c.name}</button>` : c.name}</span><span>${c.tier}</span>
        <span title="Major / Severe ${c.major}/${c.severe}">${c.hull}</span><span>${c.slots ?? '—'}</span><span>${c.heat ?? '—'}</span><span>${c.evasion}</span><span>×${c.mr}</span>`).join('')}</div>
      ${note(CLASS_NOTE)}${keeper ? '<p class="ss-note">Pulsa una clase para aplicar sus valores a la nave.</p>' : ''}</section>`;

    const cargo = `<section class="ss-box">${title('Cargo Hold')}${this.text('cargo', ship.cargo, { label: 'Cargo Hold', long: true })}</section>`;

    const ranges = `<section class="ss-box">${title('Range & Maneuvers')}
      <div class="ss-ranges">${RANGE_BANDS.map(b => `<button type="button" class="ss-range" data-act="band" data-band="${b.id}" aria-pressed="${ship.rangeBand === b.id}" ${keeper ? '' : 'disabled'}><b>${b.id}</b><small>${b.text}</small></button>`).join('')}</div>
      ${note(MOVE_NOTE)}
      <ul class="ss-maneuvers" data-no-i18n>${MANEUVERS.map(m => `<li><b>${m.name}</b> — ${rule(m.text)}${m.ftl ? '' : ` <button type="button" class="hud-btn hud-btn-xs" data-act="maneuver" data-name="${esc(m.name)}" data-dc="${m.dc}">Instinct DC ${m.dc}</button>`}</li>`).join('')}</ul>
      ${note(MANEUVER_NOTE)}
      <div class="ss-ftl"><b>Quantum Pearls ✦ ${ship.pearls}</b>
        ${ship.jump ? `<p>${esc(ship.jump.destination)} · ${ship.jump.phase === 'transit' ? 'En tránsito' : 'Solución lista'}</p>` :
          '<label class="ss-field"><small>Destino FTL</small><input id="ftl_destination" class="hud-input" maxlength="120"></label><label class="hud-checkbox-label"><input type="checkbox" id="ftl_under_fire"> Bajo fuego · DC 15</label>'}
        ${ship.jump?.phase !== 'transit' ? `<button type="button" class="hud-btn" data-act="ftl">${ship.jump ? 'Iniciar salto · Instinct DC 10' : 'Calcular ruta · Knowledge'}</button>` : ''}
        ${ship.jump && keeper ? `<button type="button" class="hud-btn" data-act="ftl-clear">${ship.jump.phase === 'transit' ? 'Finalizar tránsito' : 'Descartar solución'}</button>` : ''}
        ${keeper ? `<label class="ss-mini">Pearls ${this.number('pearls', ship.pearls, 10000, 'Pearls')}</label>` : ''}</div></section>`;

    const crew = `<section class="ss-box">${title('Crew & Passengers')}${this.text('crewNotes', ship.crewNotes, { label: 'Crew & Passengers', long: true })}</section>`;
    const notes = `<section class="ss-box">${title('Notes')}${this.text('notes', ship.notes, { label: 'Notes', long: true })}</section>`;
    return silhouette + quirks + modules + classes + cargo + ranges + crew + notes;
  }

  onChange(event) {
    const el = event.target.closest('[data-ship-text],[data-ship-int],[data-ship-bool],[data-ship-size],[data-ship-catalog],[data-ship-captain],[data-ship-model],[data-ship-weapon],[data-ship-module],[data-ship-quirk]');
    if (!el || !this.keeper) return;
    if (el.hasAttribute('data-ship-size')) return this.updateShip({ size: Number(el.value) });
    if (el.hasAttribute('data-ship-model')) return this.updateShip({ model: el.value });
    if (el.hasAttribute('data-ship-catalog')) {
      const current = shipSheet(store.state.starship);
      return this.updateShip(el.value === CUSTOM ? { catalogId: '' } : applyCatalog(current, el.value));
    }
    if (el.hasAttribute('data-ship-captain')) {
      const current = shipSheet(store.state.starship), who = store.state.tokens.find(t => t.id === el.value);
      return this.updateShip({ captain: who?.name || '', stations: { ...current.stations, captain: who?.id || '' } });
    }
    if (el.dataset.shipWeapon !== undefined || el.dataset.shipModule !== undefined) {
      const current = shipSheet(store.state.starship), weapon = el.dataset.shipWeapon !== undefined, list = weapon ? 'weapons' : 'modules';
      const i = Number(weapon ? el.dataset.shipWeapon : el.dataset.shipModule), rows = [...current[list]], old = rows[i] || {};
      const book = weapon ? weaponById(el.value) : moduleById(el.value);
      rows[i] = !book ? { ...old, id: '' } : weapon
        ? { id: book.id, name: book.name, arc: mountArc(book, i, old.arc), range: book.range, damage: book.damage, tags: book.tags }
        : { id: book.id, name: book.name, slots: String(book.slots), type: book.type, status: old.status || 'Online' };
      return this.updateShip({ [list]: rows });
    }
    if (el.dataset.shipQuirk) {
      const current = shipSheet(store.state.starship), [kind, i] = el.dataset.shipQuirk.split('.');
      const quirks = { positive: [...current.quirks.positive], negative: [...current.quirks.negative] };
      quirks[kind][Number(i)] = el.value === CUSTOM ? 'Personalizado' : el.value;
      return this.updateShip({ quirks });
    }
    const ship = shipSheet(store.state.starship), patch = {};
    const root = { ...ship };
    if (el.dataset.shipBool) return this.updateShip({ [el.dataset.shipBool]: el.checked });
    if (el.dataset.shipInt) {
      const value = Math.round(Number(el.value));
      if (!Number.isFinite(value) || value < 0 || value > Number(el.dataset.max)) { notify('Valor fuera de rango.', 'error'); return this.render(); }
      if ((el.dataset.shipInt === 'major' && (value < 1 || value >= root.severe)) ||
          (el.dataset.shipInt === 'severe' && value <= root.major)) {
        notify('Severe debe superar a Major.', 'error');
        return this.render();
      }
      setPath(root, el.dataset.shipInt, value);
      if (el.dataset.shipInt === 'maxHull') root.hull = Math.min(root.hull, value);
      // Mount Rating follows the hull's scale when the Tier changes (Small ×1 · Standard ×2 · Capital ×3).
      if (el.dataset.shipInt === 'tier') root.mountRating = mountRatingFor(value);
      if (el.dataset.shipInt === 'shieldArcs.maxPerArc') ARC_IDS.forEach(arc => { root.shieldArcs[arc] = Math.min(root.shieldArcs[arc], value); });
    } else setPath(root, el.dataset.shipText, String(el.value).slice(0, el.maxLength > 0 ? el.maxLength : 200));
    for (const key of Object.keys(root)) if (root[key] !== ship[key]) patch[key] = root[key];
    if (Object.keys(patch).length) this.updateShip(patch);
  }

  onClick(event) {
    const page = event.target.closest('[data-page]');
    if (page) { this.page = page.dataset.page; this.render(); return; }
    const button = event.target.closest('[data-act]');
    if (!button || button.disabled) return;
    const ship = shipSheet(store.state.starship), act = button.dataset.act, d = Number(button.dataset.delta);
    const log = (type, titleText, details) => store.addLog({ sender: ship.name, type, title: titleText, details });
    const playerActs = ['maneuver', 'ftl', 'class-action'];
    if (!this.keeper && !playerActs.includes(act)) return;
    switch (act) {
      case 'hull': this.updateShip({ hull: Math.max(0, Math.min(ship.maxHull, ship.hull + d)) }); if (d < 0) audio.playExplosion(); return;
      case 'heat': return this.updateShip({ heat: Math.max(0, ship.heat + d) });
      // Mount Rating chosen by the Keeper (×1–×3); the Tier or the book give the default.
      case 'mr': { const mr = Number(button.dataset.value); return validMountRating(mr) && mr !== ship.mountRating ? this.updateShip({ mountRating: mr }) : undefined; }
      case 'arc': return this.updateShip({ shieldArcs: { ...ship.shieldArcs, [button.dataset.arc]: Math.max(0, ship.shieldArcs[button.dataset.arc] + d) } });
      case 'system': return this.updateShip({ systems: { ...ship.systems, [button.dataset.system]: Number(button.dataset.value) } });
      case 'drive': {
        const mode = button.dataset.mode, heat = { Cruise: 0, Combat: 1, Overdrive: 3 }[mode];
        if (mode === ship.driveMode) return;
        this.updateShip({ driveMode: mode, heat: ship.heat + heat });
        return log('ENGINEER_ACTION', `Drive Mode: ${mode}`, heat ? `+${heat} Heat (${ship.heat + heat}/${ship.heatCap}).` : 'No Heat.');
      }
      case 'band':
        this.updateShip({ rangeBand: button.dataset.band });
        return log('SHIP_MOVE', `Range band: ${button.dataset.band}`, '');
      case 'class': return this.updateShip(applyClass(ship, button.dataset.class));
      case 'add': return this.updateShip({ [button.dataset.list]: [...ship[button.dataset.list], {}] });
      case 'remove': return this.updateShip({ [button.dataset.list]: ship[button.dataset.list].filter((_, i) => i !== Number(button.dataset.index)) });
      case 'engineer': return this.engineer(ship, button.dataset.op, button.closest('.ss-op'), log);
      case 'end-round': return this.endRound(ship, log);
      case 'damage': return this.damage(ship);
      case 'overheat': return this.overheat();
      case 'maneuver': return this.maneuver(button);
      case 'ftl': return this.ftl(ship, button);
      case 'ftl-clear': return this.updateShip({ jump: null });
      case 'class-action':
        log('CLASS_ACTION', `Naval class action: ${button.dataset.name}`, button.dataset.text);
        return audio.playSparkle();
    }
  }

  engineer(ship, op, row, log) {
    const param = name => row.querySelector(`[data-param="${name}"]`)?.value;
    const arcs = { ...ship.shieldArcs };
    let patch, detail;
    if (op === 'reinforce') { const arc = param('arc'); arcs[arc] += 2; patch = { shieldArcs: arcs, heat: ship.heat + 2 }; detail = `${ARC_LABELS[arc]} +2 Slots · +2 Heat`; }
    if (op === 'reroute') {
      const from = param('from'), to = param('to'), moved = Math.min(2, arcs[from]);
      if (from === to || !moved) { notify('Elige dos arcos distintos con Slots.', 'error'); return; }
      arcs[from] -= moved; arcs[to] += moved; patch = { shieldArcs: arcs }; detail = `${ARC_LABELS[from]} → ${ARC_LABELS[to]} · ${moved} Slots`;
    }
    if (op === 'boost') {
      ARC_IDS.forEach(arc => { arcs[arc] = Math.max(arcs[arc], arcs.maxPerArc); });
      patch = { shieldArcs: arcs, heat: 0, systems: Object.fromEntries(Object.entries(ship.systems).map(([k, v]) => [k, Math.max(0, v - 1)])) };
      detail = `Heat ${ship.heat} → 0 · all arcs restored · systems −1 Integrity`;
    }
    if (op === 'cool') { patch = { heat: Math.max(0, ship.heat - 3) }; detail = `Heat ${ship.heat} → ${patch.heat}`; }
    if (op === 'compensate') { patch = { compensated: param('system') }; detail = `${param('system')}: −1 Heat / round`; }
    if (op === 'vent') { patch = { heat: Math.max(0, ship.heat - 5), visible: true }; detail = `Heat ${ship.heat} → ${patch.heat} · Visible 1 round`; }
    if (!patch) return;
    this.updateShip(patch);
    log('ENGINEER_ACTION', `Engineer: ${ENGINEERING.find(e => e.id === op).name}`, detail);
    audio.playSparkle();
  }

  endRound(ship, log) {
    nextSpotlightRound(store);
    const arcs = recoverArcs(ship.shieldArcs, ship.plasmaArcs);
    const cooled = (ship.firedThisRound ? 0 : 1) + (ship.compensated ? 1 : 0);
    this.updateShip({ shieldArcs: arcs, plasmaArcs: undefined, heat: Math.max(0, ship.heat - cooled), firedThisRound: false, visible: false, lockSpent: false });
    log('ROUND_RESET', 'End of ship round', `Arcs +2 (max ${arcs.maxPerArc}) · Heat −${cooled}.`);
    audio.playClockTick();
  }

  damage(ship) {
    const raw = Number(this.container.querySelector('#naval_raw').value);
    if (!Number.isFinite(raw) || raw < 0 || raw > 100000) { notify('Introduce un daño válido.', 'error'); return; }
    const arc = this.container.querySelector('#naval_arc').value, system = this.container.querySelector('#naval_system').value;
    const critical = this.container.querySelector('#naval_critical').checked;
    const type = this.container.querySelector('#naval_type').value;
    const naval = store.getActiveMap()?.naval;
    const { lost: loss, spent, severity, armor, line } = resolveHullHit(ship, arc, raw, type, '', naval);
    const systems = { ...ship.systems };
    if (critical && loss > 0 && system in systems) systems[system] = Math.max(0, systems[system] - 1);
    this.updateShip({ shieldArcs: { ...ship.shieldArcs, [arc]: ship.shieldArcs[arc] - spent }, hull: Math.max(0, ship.hull - loss), systems }, !!line);
    notify(`Impacto naval · ${severity}${armor?' · Blindaje −1':''}${line?' · Ship of the Line −1':''} · −${loss} Hull.`);
  }

  async overheat() {
    const actor = store.getSelectedToken();
    if (!actor) { notify('Selecciona primero al piloto.'); return; }
    try {
      const r = await network.requestAction({ type: 'CHECK', actorId: actor.id, options: { traitId: 'instinct', dc: 15 } });
      const systems = { ...store.state.starship.systems };
      if (!r.isCritical && r.total < 15) systems['Primary Drive'] = Math.max(0, (systems['Primary Drive'] || 0) - 1);
      this.updateShip({ systems, heatCheckPending: false });
      window.veilDiceRoller?.showResult(r);
    } catch (e) { notify(e.message, 'error'); }
  }

  async maneuver(button) {
    const actor = store.getSelectedToken();
    if (!actor) { notify('Selecciona primero al piloto.'); return; }
    try {
      const result = await network.requestAction({ type: 'CHECK', actorId: actor.id, options: { traitId: 'instinct', dc: Number(button.dataset.dc) } });
      window.veilDiceRoller?.showResult(result);
      notify(`${button.dataset.name}: ${result.outcomeTitle}.`);
    } catch (e) { notify(e.message, 'error'); }
  }

  async ftl(ship, button) {
    const actor = store.getSelectedToken();
    if (!actor || !store.canEditToken(actor.id)) { notify('Selecciona el tripulante que actúa en este Spotlight.', 'error'); return; }
    button.disabled = true;
    try {
      const result = await network.requestAction({ type: 'FTL', actorId: actor.id, turn: roundKey(store.getActiveMap()), step: ship.jump ? 'initiate' : 'calculate',
        solutionId: ship.jump?.id, destination: this.container.querySelector('#ftl_destination')?.value,
        underFire: !!this.container.querySelector('#ftl_under_fire')?.checked });
      window.veilDiceRoller?.showResult(result);
      notify(result.jumpOutcome);
    } catch (e) { notify(e.message, 'error'); } finally { if (button.isConnected) button.disabled = false; }
  }

  updateShip(partial, spendLine = false) {
    if (store.sessionRole === 'player') { notify('La nave la gestiona el Keeper.'); return; }
    const cur = store.state.starship, updated = shipWithChanges(cur, partial);
    if (!cur.heatCheckPending && updated.heatCheckPending) notify('Heat por encima del Cap: cada sistema pierde 1 Integrity. Selecciona al piloto y resuelve Instinct DC 15.', 'error');
    store._beforeTacticalMutation('Update starship'); const map=store.getActiveMap();
    const maps=spendLine && map?.naval ? store.state.maps.map(m=>m.id===map.id
      ? {...m,naval:{...m.naval,lineHits:(m.naval.lineHits??0)+1,revision:m.naval.revision+1}} : m) : null;
    store.update({ starship: updated, ...(maps?{maps}:{}) }); network.broadcast({ type: 'STARSHIP_UPDATE', starship: updated });
  }
}
