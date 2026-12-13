// «Añadir nave» (v2.72, user request: «Añadir una nave abre una ventana donde se elige: modelo 3d,
// tamaño, nombre, y un selector para las naves actualmente en el libro»). Opened from the Roster
// («+ NAVE») and from the contact list of the naval scene. A second tab places scene elements
// (space debris, a destroyed ship, asteroids, a belt, nebulae, stars, planets, moons, a beacon) to build the scene.
// The ship enters through the naval scene's authority (NAVAL_KEEPER · addShip / addProp).
import { faunaInfo } from './fauna.js';
import './space.css';
import { store } from '../state.js';
import { network } from '../networkManager.js';
import { dossierDialog } from '../dossierDialog.js';
import { escapeHTML as e, notify } from '../ui.js';
import { modelOptions } from './modelOptions.js';
import { SHIP_SIZES } from '../starshipSheetData.js';
import { mountArc } from './mountRules.js';
import { SHIP_CATALOG, CATALOG_GROUPS, visibleModel, shipById, sizeForTier, familiesFor, scaleOf, mountRatingFor, weaponById, defaultSheetFor, MOUNT_RATINGS } from './shipCatalog.js';
import { WEAPONS, PROPS, isWreck, PROP_LOOKS, PROP_SCALE, BANDS } from './encounter.js';

const keeper = () => store.sessionRole !== 'player' && store.state.userRole === 'keeper';
const option = (value, label, selected = false, disabled = false) => `<option value="${e(value)}"${selected ? ' selected' : ''}${disabled ? ' disabled' : ''}>${e(label)}</option>`;
// vf-select has no option groups: a disabled line names each group.
export function catalogOptions(selectedId = '') {
  return option('', 'Nave personalizada (sin datos del libro)', !selectedId) + CATALOG_GROUPS.map(group =>
    option('group:' + group, '── ' + group + ' ──', false, true) +
    SHIP_CATALOG.filter(s => s.group === group).map(s => option(s.id, `${s.name} · Tier ${s.tier}`, s.id === selectedId)).join('')).join('');
}
// The enemy mounts a ship can carry: the book's weapons with dice damage, by the families its Tier installs.
export function weaponOptions(tier, selectedId = '') {
  const families = familiesFor(tier);
  return option('', '— sin arma —', !selectedId) + families.map(family => {
    const list = Object.entries(WEAPONS).filter(([, w]) => w.family === family);
    return list.length ? option('fam:' + family, '── ' + family + ' ──', false, true) +
      list.map(([id, w]) => { const book = weaponById(id); return option(id, `${w.name} · ${book?.damage || ''} · ${book?.range || ''} · ${book?.hardpoints || 1}W`, id === selectedId); }).join('') : '';
  }).join('');
}
const sizeOptions = value => SHIP_SIZES.map(s => option(String(s.value), `${s.label} ×${s.value}`, s.value === value)).join('');
const mrOptions = value => MOUNT_RATINGS.map(m => option(String(m.value), m.label, m.value === value)).join('');
const bandOptions = value => BANDS.slice(1).map(b => option(b, b, b === value)).join('');

function statsHTML(book) {
  if (!book) return '<p class="dossier-muted">Sin datos del libro: la nave entra con Casco 20, Major 6, Severe 12, Armor 6 por arco y Evasion 12 (corbeta estándar), con el Mount Rating elegido. El Keeper la ajusta luego desde su ficha en la escena.</p>';
  const scale = scaleOf(book.tier);
  const cell = (label, value) => `<div class="nv-add-stat"><small>${e(label)}</small><b>${e(String(value))}</b></div>`;
  return `<div class="nv-add-stats">${cell('Tier', book.tier)}${cell('Casco', book.hull)}${cell('Major / Severe', book.major + '/' + book.severe)}${cell('Armor / arco', book.armor)}${cell('Heat Cap', book.heat)}${cell('Evasion', book.evasion)}
    ${cell('Mount Rating', '×' + (book.mr || mountRatingFor(book.tier)))}${cell('Hardpoints', book.hardpoints)}${cell('Sistemas', book.systemSlots)}</div>
    <p class="nv-add-scale">${e(scale.label)} · daño de armas × MR ${book.mr || scale.mr}</p>
    ${book.feature ? `<p class="nv-add-feature"><b>${e(book.feature)}.</b> ${e(book.featureText || '')}</p>` : ''}
    ${book.crew ? `<p class="dossier-muted">Tripulación: ${e(book.crew)}${book.ftl ? ' · FTL: ' + e(book.ftl) : ''}</p>` : ''}`;
}

export function openAddShip({ tab = 'ship' } = {}) {
  if (!keeper()) return null;
  const map = store.getActiveMap();
  if (!map?.naval) {
    notify('Abre primero una escena de combate espacial (Escenas → Crear escena de combate espacial 3D).', 'info');
    return null;
  }
  const modal = dossierDialog('AÑADIR A LA ESCENA', `
    <div class="nv-add-tabs" role="tablist"><button type="button" role="tab" data-tab="ship">Nave</button><button type="button" role="tab" data-tab="prop">Elemento de escena</button></div>
    <form class="nv-add-form" data-pane="ship">
      <label class="dossier-field"><span>Nave del libro</span><vf-select class="hud-select" data-f="catalog">${catalogOptions('core-corvette')}</vf-select></label>
      <div class="nv-add-book"></div>
      <div class="form-row">
        <label class="dossier-field"><span>Nombre</span><input class="hud-input" data-f="name" maxlength="60" required></label>
        <label class="dossier-field"><span>Banda inicial</span><vf-select class="hud-select" data-f="band">${bandOptions('Standard')}</vf-select></label>
      </div>
      <div class="form-row">
        <label class="dossier-field"><span>Modelo 3D</span><vf-select class="hud-select" data-f="model"></vf-select></label>
        <label class="dossier-field"><span>Tamaño en la mesa</span><vf-select class="hud-select" data-f="size"></vf-select></label>
      </div>
      <label class="dossier-field" title="El daño de cada arma de la nave se multiplica por este valor. Por defecto, el del libro (o la escala del casco)."><span>Mount Rating</span><vf-select class="hud-select" data-f="mr"></vf-select></label>
      <fieldset class="nv-add-weapons"><legend>Armas montadas <small></small></legend><div></div></fieldset>
      <p class="dossier-error" role="alert"></p>
      <div class="session-actions"><button type="submit" class="hud-btn hud-btn-primary">Añadir nave</button></div>
    </form>
    <form class="nv-add-form" data-pane="prop" hidden>
      <p class="dossier-muted">El Keeper coloca y edita los elementos. Las criaturas pueden atacar y recibir daño.</p>
      <p data-f="fauna" hidden></p>
      <div class="nv-add-props">${Object.entries(PROPS).map(([id, label], i) => `<label class="nv-add-prop"><input type="radio" name="prop" value="${e(id)}"${i === 0 ? ' checked' : ''}><span>${e(label)}</span></label>`).join('')}</div>
      <div class="form-row">
        <label class="dossier-field"><span>Nombre (opcional)</span><input class="hud-input" data-f="propName" maxlength="60"></label>
        <label class="dossier-field" data-look-field><span>Aspecto</span><vf-select class="hud-select" data-f="propLook"></vf-select></label>
      </div>
      <label data-energy-field hidden><input type="checkbox" data-f="residualEnergy" checked> <span>Rayos y chispas</span></label>
      <label class="dossier-field"><span>Escala <b data-f="propScaleOut">×1.0</b></span>
        <span class="nv-add-scale-row"><input type="range" data-f="propScale" min="${PROP_SCALE.min}" max="${PROP_SCALE.max}" step="${PROP_SCALE.step}" value="1"></span></label>
      <p class="dossier-error" role="alert"></p>
      <div class="session-actions"><button type="submit" class="hud-btn hud-btn-primary">Colocar en la escena</button></div>
    </form>`, 'nv-add-dialog');
  const $ = sel => modal.querySelector(sel);
  const field = name => modal.querySelector(`[data-f="${name}"]`);
  let weapons = [], nameTouched = false, bookByHand = false;
  const showTab = id => {
    modal.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
    modal.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== id; });
  };
  modal.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => showTab(b.dataset.tab); });
  // Choosing a ship of the book fills everything: name, model, size, its weapons up to its hardpoints.
  // A 3D model picked by hand is kept (the model's default sheet brought that ship).
  function applyBook(keepModel = '') {
    const book = shipById(field('catalog').value);
    const tier = book?.tier || 2, slots = book?.hardpoints ?? 2, model = visibleModel(keepModel || book?.model || 'corvette');
    if (!nameTouched) field('name').value = book?.name || 'Nave';
    // A vf-select keeps the last value picked by hand: set it as well as the options.
    field('model').innerHTML = modelOptions(model); field('model').value = model;
    const mr = book?.mr || mountRatingFor(tier);
    field('mr').innerHTML = mrOptions(mr); field('mr').value = String(mr);
    field('size').innerHTML = sizeOptions(sizeForTier(tier)); field('size').value = String(sizeForTier(tier));
    $('.nv-add-book').innerHTML = statsHTML(book);
    const allowed = familiesFor(tier);
    const usable = Object.keys(WEAPONS).filter(id => allowed.includes(WEAPONS[id].family));
    weapons = Array.from({ length: Math.max(0, Math.min(6, slots)) }, (_, i) => i === 0 ? (usable.includes('pulse') ? 'pulse' : usable[0] || '') : i === 1 && usable.includes('missile') ? 'missile' : '');
    renderWeapons(tier);
  }
  const usedSlots = () => weapons.reduce((n,id)=>n+(weaponById(id)?.hardpoints || 0),0);
  function renderWeapons(tier) {
    $('.nv-add-weapons legend small').textContent = `· ${usedSlots()}/${weapons.length} hardpoints · familias ${familiesFor(tier).join(', ')}`;
    $('.nv-add-weapons > div').innerHTML = weapons.map((id, i) => `<label class="dossier-field"><span>Montura ${i + 1}${id ? ' · '+mountArc(WEAPONS[id],weapons.slice(0,i).filter(Boolean).length) : ''}</span><vf-select class="hud-select" data-weapon="${i}">${weaponOptions(tier, id)}</vf-select></label>`).join('');
  }
  // The look of a star, a planet or a nebula; other elements have none.
  function applyProp() {
    const kind = modal.querySelector('input[name="prop"]:checked')?.value, looks = PROP_LOOKS[kind];
    $('[data-energy-field]').hidden=!isWreck(kind);
    field('fauna').textContent=faunaInfo(kind);
    field('fauna').hidden=!faunaInfo(kind);
    $('[data-look-field]').hidden = !looks;
    if (looks) { const first = Object.keys(looks)[0]; field('propLook').innerHTML = kind==='wreck'?modelOptions(first):Object.entries(looks).map(([id, label]) => option(id, label, id === first)).join(''); field('propLook').value = first; }
  }
  modal.addEventListener('input', event => { if (event.target.dataset.f === 'name') nameTouched = !!event.target.value.trim(); if (event.target.dataset.f === 'propScale') field('propScaleOut').textContent = '×' + Number(event.target.value).toFixed(1); });
  modal.addEventListener('change', event => {
    if (event.target.name === 'prop') { applyProp(); return; }
    const target = event.target.closest('[data-f], [data-weapon]');
    if (!target) return;
    if (target.dataset.f === 'catalog') { bookByHand = true; applyBook(); }
    // Choosing the 3D model brings its predefined sheet. A ship of the book picked by hand stays:
    // then the model only changes its look.
    if (target.dataset.f === 'model' && !bookByHand) {
      const model = target.value, sheet = defaultSheetFor(model);
      if (sheet && sheet.id !== field('catalog').value) { field('catalog').value = sheet.id; applyBook(model); }
    }
    if (target.dataset.weapon !== undefined) { weapons[Number(target.dataset.weapon)] = target.value; renderWeapons(shipById(field('catalog').value)?.tier || 2); }
  });
  const send = async (form, payload) => {
    const live = store.getActiveMap(), n = live?.naval, error = form.querySelector('.dossier-error');
    if (!n) { error.textContent = 'La escena de combate espacial ya no está activa.'; return; }
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true; error.textContent = '';
    try {
      const result = await network.requestAction({ type: 'NAVAL_KEEPER', mapId: live.id, round: n.round, revision: n.revision, ...payload });
      notify(result.navalOutcome || 'Añadido a la escena', 'success');
      if (result.contactId) window.dispatchEvent(new CustomEvent('veil:naval-select', { detail: { id: result.contactId } }));
      modal.remove();
    } catch (err) { error.textContent = err.message; submit.disabled = false; }
  };
  $('[data-pane="ship"]').onsubmit = event => {
    event.preventDefault();
    const name = field('name').value.trim();
    if (!name) { $('[data-pane="ship"] .dossier-error').textContent = 'Ponle un nombre.'; return; }
    if (usedSlots()>weapons.length) {
      $('[data-pane="ship"] .dossier-error').textContent = 'Se superan los hardpoints disponibles.';
      return;
    }
    const catalogId = field('catalog').value;
    send(event.target, { order: 'addShip', ship: { catalogId, name, model: field('model').value, size: Number(field('size').value),
      band: field('band').value, weapons: weapons.filter(Boolean), mountRating: Number(field('mr').value) } });
  };
  $('[data-pane="prop"]').onsubmit = event => {
    event.preventDefault();
    const prop = modal.querySelector('input[name="prop"]:checked')?.value, name = field('propName').value.trim(), size = Number(field('propScale').value);
    const look = PROP_LOOKS[prop] ? field('propLook').value : undefined;
    send(event.target, { order: 'addProp', prop, ...(isWreck(prop)?{residualEnergy:field('residualEnergy').checked}:{}), ...(name ? { name } : {}), ...(size !== 1 ? { size } : {}), ...(look ? { look } : {}) });
  };
  applyBook();
  applyProp();
  showTab(tab);
  return modal;
}
