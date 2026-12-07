import { dossierDialog } from './dossierDialog.js';
export { dossierDialog } from './dossierDialog.js';
import { isEncounterMarker } from './bestiaryProfiles.js';
import { adversaryDescription } from './adversaryDescription.js';
import { openActorPortrait, portraitGenderOptions } from './portraitPicker.js';
import { actorPortrait, sheetGender } from './tokenAvatars.js';
import { escapeHTML as e, sanitizeHTML, notify } from './ui.js';
import { guideEvent } from './onboarding.js';
import { store } from './state.js';
import { validateActor } from './validation.js';
import { characterDetails, setAffiliation, setConnection, exportSystemCharacter, exportNativeCharacter, downloadJSON, TRAIT_IDS } from './characterImport.js';
import { mountEquipmentPanel } from './equipmentUI.js';
import { conditionBadges, openConditions } from './conditionUI.js';
import { isPath, pathBadge } from './statePowers.js';
import { clockPieHTML, editClock, tickClocks, MAX_SEGMENTS } from './effectClocks.js';
import { cardData, loadCardData } from './cardData.js';
import { identityFieldsHTML, readIdentity, identityPatch, bindIdentity, RANKS, readDomainPowers, applyDomainPowers } from './identityPicker.js';

// Effect clocks (Path to Nirvana, Rapid Regeneration…): mark, unmark, resize or end them.
function effectClocksEditorHTML(token) {
  const list = token.effectClocks || [];
  if (!list.length) return '';
  return `<h4 class="dossier-label">Efectos con duración</h4>${list.map(c => `<div class="effect-clock-row" data-fx="${e(c.id)}">${clockPieHTML(c, 24)}<strong>${e(isPath(c.name) ? pathBadge(c) : c.name)}</strong>
    <span class="effect-clock-count">${c.filled} / ${c.segments}</span>
    <button type="button" class="hud-btn hud-btn-xs" data-fx-act="unmark" aria-label="Desmarcar un segmento de ${e(c.name)}">−</button>
    <button type="button" class="hud-btn hud-btn-xs" data-fx-act="mark" aria-label="Marcar un segmento de ${e(c.name)}">+</button>
    <label class="effect-clock-size">Segmentos <input type="number" min="1" max="${MAX_SEGMENTS}" value="${c.segments}" data-fx-act="size"></label>
    <button type="button" class="hud-btn hud-btn-xs hud-btn-danger" data-fx-act="end">Terminar</button></div>`).join('')}`;
}
function bindEffectClocksEditor(box, tokenId) {
  if (!box) return;
  const save = list => {
    const before = store.tableActing; if (store.sessionRole !== 'player') store.tableActing = true;
    try { if (store.updateToken(tokenId, { effectClocks: list }) === false) notify('No puedes cambiar los efectos de este personaje.', 'error'); } finally { store.tableActing = before; }
  };
  const current = () => store.state.tokens.find(t => t.id === tokenId)?.effectClocks || [];
  box.addEventListener('click', event => {
    const button = event.target.closest('[data-fx-act]'), row = event.target.closest('[data-fx]');
    if (!button || !row || button.tagName === 'INPUT') return;
    const id = row.dataset.fx, list = current(), clock = list.find(c => c.id === id);
    if (!clock) return;
    if (button.dataset.fxAct === 'end') save(list.filter(c => c.id !== id));
    else if (button.dataset.fxAct === 'unmark') save(editClock(list, id, { filled: clock.filled - 1 }));
    else if (button.dataset.fxAct === 'mark') save(tickClocks(list, { id }).list);
  });
  box.addEventListener('change', event => {
    const input = event.target.closest('[data-fx-act="size"]'), row = event.target.closest('[data-fx]');
    if (input && row) save(editClock(current(), row.dataset.fx, { segments: Number(input.value) }));
  });
}

const field = (label, key, value, type = 'text', attrs = '') => `<label class="dossier-field"><span>${e(label)}</span><input class="hud-input" name="${key}" type="${type}" value="${e(value)}" ${attrs}></label>`;
const stat = (label, key, value, min = 0, max = 10000) => field(label, key, value ?? 0, 'number', `min="${min}" max="${max}" step="1" required`);
const narrative = (title, value) => `<article class="dossier-narrative"><h4>${e(title)}</h4><p>${e(value).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')}</p></article>`;

const SHEET_VIEW_KEY = 'veil_sheet_view';
// A Power on the sheet: name, its tags (Domain, level, type, cost, roll) and the full text.
// Sheets made by the VTT creator keep the tags on the first line of the description.
function powerCard(power) {
  const [first, ...rest] = String(power.description ?? '').split('\n');
  const tagged = rest.length > 0 && first.includes(' · ');
  const tags = tagged ? first.split(' · ').map(t => t.trim()).filter(Boolean) : [];
  const text = tagged ? rest.join('\n').trim() : String(power.description ?? '').trim();
  return `<article class="dossier-power"><header><h4>${e(power.name)}</h4><span>${tags.map(t => `<b>${e(t)}</b>`).join('')}${power.recall !== '' && power.recall != null ? `<b>Recall ${e(power.recall)}</b>` : ''}</span></header><p>${e(text).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')}</p></article>`;
}
export function openDossier(token, openSettings, initialTab = 'stats') {
  guideEvent('sheet');
  const face = `<img class="dossier-portrait" src="${e(actorPortrait(token))}" alt="">`;
  const portrait = store.canEditToken(token.id) ? `<button type="button" class="actor-portrait-button" data-portrait title="Cambiar retrato" aria-label="Cambiar retrato">${face}<span aria-hidden="true">✎</span></button>` : face;
  function bindPortrait(root) {
    const button = root.querySelector('[data-portrait]');
    if (button) button.onclick = () => openActorPortrait(token.id, url => { button.querySelector('img').src = url; });
  }
  if (isEncounterMarker(token)) {
    if (!store.canEditToken(token.id)) return;
    const marker = dossierDialog('Ficha de encuentro', `
      <div class="dossier-hero">${portrait}<div>
      <span class="dossier-eyebrow">Encuentro por objetivos</span><h2>${e(token.name)}</h2><p>${e(token.roleTag || '')}</p></div></div>
      <p>${e(adversaryDescription(token))}</p><div class="bestiary-source" style="white-space:pre-wrap">${e(token.featureNotes || '')}</div>
      ${store.sessionRole !== 'player' && store.state.userRole === 'keeper' ? '<label><input type="checkbox" data-hidden> Oculto para los jugadores</label>' : ''}`);
    bindPortrait(marker);
    const hidden = marker.querySelector('[data-hidden]');
    if (hidden) {
      hidden.checked = !!token.hidden;
      hidden.onchange = () => store.updateToken(token.id, { hidden: hidden.checked });
    }
    return marker;
  }
  const pc = token.actorType === 'player' || (!token.actorType && token.isPlayer);
  const threshold = (label, key) => token.bestiaryMode === 'minion'
    ? field(label, key, token.hp[key] ?? '', 'number', 'min="1" max="10000" placeholder="—"')
    : stat(label, key, token.hp[key]);
  const d = characterDetails(token), imported = !!token.sourceCharacter;
  const hasBackground = pc;
  const modal = dossierDialog(pc ? 'ARCHIVO DE PERSONAJE' : 'ARCHIVO DE ADVERSARIO / PNJ', `
    <div class="dossier-hero">${portrait}<div><span class="dossier-eyebrow">${imported ? e(token.sourceCharacter.document.app + ' · ' + token.sourceCharacter.document.version) : 'ACTOR LOCAL · DATOS EDITABLES'}${pc ? ' · Nivel ' + e(token.level ?? 1) : ''}</span><h2>${e(token.name)}</h2><p>${e([token.species, token.characterClass, token.subclass, pc ? token.path : token.roleTag].filter(Boolean).join(' / '))}</p></div></div>
    <nav class="dossier-tabs" aria-label="Secciones de ficha"><button class="hud-btn active" data-tab="stats">Ficha</button><button class="hud-btn" data-tab="reference">Rasgos</button>${hasBackground ? '<button class="hud-btn" data-tab="background">Vínculos</button>' : ''}${pc ? '<button class="hud-btn" data-tab="loadout">Loadout</button>' : ''}<button class="hud-btn" data-tab="equipment">Armas y equipo</button>${imported ? '<button class="hud-btn sheet-full" data-tab="source">JSON original</button>' : ''}<span class="dossier-view" role="group" aria-label="Detalle de la ficha"><button type="button" class="hud-btn" data-view="basic" title="Lo que se usa durante la partida">Básica</button><button type="button" class="hud-btn" data-view="full" title="Todos los campos, máximos y exportación">Completa</button></span><button class="hud-btn hud-btn-primary hud-btn-sm" type="submit" form="dossier_form" style="font-weight:600;">💾 Guardar ficha</button></nav>
    <form id="dossier_form">
      <div data-panel="stats">
        ${!pc && token.actorType !== 'drone' ? '<label class="dossier-field"><span>Descripción</span><textarea class="hud-input" name="description" rows="3" maxlength="10000">' + e(adversaryDescription(token)) + '</textarea></label>' : ''}
        <div class="dossier-condition-summary"><button type="button" class="hud-btn" data-open-conditions>Condiciones</button><div class="condition-badges" data-condition-badges>${conditionBadges(token)}</div></div>
        <div class="effect-clock-editor" data-effect-clocks>${effectClocksEditorHTML(token)}</div>
        <div class="dossier-identity">${field('Nombre', 'actorName', token.name)}${pc ? `<div class="dossier-identity-picker" data-identity-box>${identityFieldsHTML(token, cardData())}</div>` : field('Rol', 'roleTag', token.roleTag || '') + field('Ancestry / especie', 'species', token.species || '')}${pc ? field('Pronombres', 'portraitPronouns', token.pronouns || '') + `<label class="dossier-field"><span>Género del retrato</span><vf-select class="hud-select" data-gender>${portraitGenderOptions(sheetGender(token, token.sourceCharacter?.document?.fields))}</vf-select></label>` + stat('Nivel', 'level', token.level ?? 1, 1, 100) + stat('Proficiency', 'proficiency', token.proficiency ?? 1, 1, 100) : ''}${stat('Evasion', 'evasion', token.evasion ?? 10, 0, 100)}</div>
        ${pc ? '<div class="dossier-identity-cards sheet-full" data-identity-cards></div><div class="dossier-identity-cards identity-domain-powers sheet-full" data-domain-powers hidden></div>' : ''}
        <div class="dossier-resources">
          ${[['hp', 'HP · disponibles'], ['armor', 'Armor · disponibles'], ['stress', 'Stress · marcado']].map(([k, label]) => `<section class="dossier-resource ${k}"><h4>${label}</h4><div>${stat('Actual', `${k}_current`, token[k]?.current)}${stat('Máximo', `${k}_max`, token[k]?.max, k === 'hp' ? 1 : 0)}</div></section>`).join('')}
          ${pc ? `<section class="dossier-resource path"><h4>${e(token.path || 'Awakened')}</h4><div>${token.path === 'Sleeping' ? stat('Effort', 'effort', token.effort, 0, token.effortMax ?? 6) + stat('Resolve', 'resolve_current', token.resolve?.current, 0, token.resolve?.max ?? 2) : stat('Hope', 'hope', token.hope, 0, token.hopeMax ?? 6)}</div></section>` : ''}
        </div>
        <div class="dossier-thresholds"><span>UMBRALES FINALES<br><small>Incluyen los ajustes de la ficha</small></span>${threshold('Major', 'majorThreshold')}${threshold('Severe', 'severeThreshold')}</div>
        ${pc ? `<h4 class="dossier-label">TRAITS · VALORES FINALES</h4><div class="dossier-traits">${TRAIT_IDS.map(k => stat(k, `trait_${k}`, token.traits?.[k], -100, 100)).join('')}</div>${token.path === 'Sleeping' ? `<div class="dossier-identity">${stat('Resolve máximo', 'resolve_max', token.resolve?.max, 0, 100)}${field('Dado Resolve', 'resolve_die', token.resolve?.dieType || 'd4', 'text', 'pattern="d[46]" required')}${stat('Honed Edge', 'honedEdgeBonus', token.honedEdgeBonus, 0, 100)}${field('Recovery Anchor', 'recoveryAnchor', token.recoveryAnchor || '')}</div>` : ''}` : `<h4 class="dossier-label">BLOQUE DE COMBATE</h4><div class="dossier-identity">${stat('Modificador de ataque', 'attackModifier', token.attackModifier, -100, 100)}${field('Daño (expresión completa)', 'damageExpression', token.damageExpression || '', 'text', 'placeholder="Ej.: 1d8+1 Phys + 1d4 Shock"')}${field('Alcance', 'attackRange', token.attackRange || '')}</div><p class="dossier-muted">Las expresiones y habilidades se muestran como referencia; los efectos especiales se resuelven según su texto.</p>`}
        <label class="dossier-field"><span>${pc ? 'Notas y habilidades de la sesión' : 'Notas y habilidades del adversario'}</span><textarea class="hud-input" name="featureNotes" rows="2">${e(token.featureNotes || '')}</textarea></label>
      </div>
      <div data-panel="reference" hidden>
        ${imported ? '<p class="dossier-muted">Referencia del archivo importado. Las especializaciones, propiedades de armas y costes no se activan automáticamente.</p>' : '<p class="dossier-muted">Importa una ficha del creador para ver sus experiencias, poderes y equipo. Puedes registrar las habilidades manuales en Notas.</p>'}
        ${d.experiences.length ? `<h4 class="dossier-label">EXPERIENCIAS · ${e(token.path)}</h4><div class="dossier-experiences">${d.experiences.map(x => `<article><span>${e(x.name)}</span><strong>${e(x.bonus)}</strong></article>`).join('')}</div>` : ''}
        ${d.armor ? narrative('Armadura', d.armor) : ''}
        ${d.features.map(([k, v]) => narrative(k, v)).join('')}
        ${d.signatureTrait ? `<h4 class="dossier-label">SIGNATURE TRAIT · ${e(d.signatureTrait)}</h4>` : ''}
        ${d.domains ? `<h4 class="dossier-label">DOMINIOS · ${e(d.domains)}</h4>` : ''}
        ${d.powers.length ? `<h4 class="dossier-label">LOADOUT · ${d.powers.length}${d.loadoutCap ? ' / ' + e(d.loadoutCap) : ''} PODERES EQUIPADOS</h4>` : ''}
        ${d.powers.length ? `<div class="dossier-powers">${d.powers.map(powerCard).join('')}</div>` : ''}
        ${d.vault ? narrative('Vault · poderes conocidos sin equipar', d.vault) : ''}
        ${token.advancement?.log?.length ? `<h4 class="dossier-label">HISTORIAL DE AVANCE</h4>${token.advancement.log.map(row => narrative(`Nivel ${row.level} · Tier ${row.tier}`, row.summary.join('\n'))).join('')}` : ''}
        ${d.notes.map(([k, v]) => narrative(k, v)).join('')}
      </div>
      ${hasBackground ? `<div data-panel="background" hidden>
        <p class="dossier-muted">Afiliaciones y conexiones del personaje (Corebook, cap. 8). El Keeper las actualiza durante la partida; se guardan con la ficha y se conservan al exportar.</p>
        <h4 class="dossier-label">AFILIACIONES Y STANDING</h4>
        <div class="dossier-affiliations">${d.affiliationSlots.map((a, i) => `<article><input type="hidden" name="aff_${i}_prefix" value="${e(a.prefix)}"><label>Afiliación ${i + 1} <input class="hud-input" name="aff_${i}_name" value="${e(a.name)}" maxlength="120" placeholder="Facción, casa o gremio"></label><label>Standing <input class="hud-input" name="aff_${i}_standing" value="${e(a.standing)}" maxlength="40"></label><label>Reputation <input class="hud-input" name="aff_${i}_reputation" value="${e(a.reputation)}" maxlength="120"></label><label class="dossier-check"><input type="checkbox" name="aff_${i}_call" ${a.callUsed ? 'checked' : ''}> Call usada</label></article>`).join('')}</div>
        ${d.affiliationTokens ? `<h4 class="dossier-label">TOKENS DE FACCIÓN · ${e(d.affiliationTokens)}</h4>` : ''}
        ${d.factionNotes ? narrative('Notas de facción', d.factionNotes) : ''}
        <h4 class="dossier-label">CONEXIONES</h4>
        <div class="dossier-connections">${d.connectionSlots.map(c => `<label class="dossier-field"><span>${e(c.label)}</span><textarea class="hud-input" name="${c.key}" rows="2" maxlength="2000">${e(c.value)}</textarea></label>`).join('')}</div>
        ${d.seeds.length ? `<h4 class="dossier-label">SEMILLAS DEL PERSONAJE</h4>${d.seeds.map(([k, v]) => narrative(k, v)).join('')}` : ''}
      </div>` : ''}
      ${pc ? '<div data-panel="loadout" hidden></div>' : ''}
      <div data-panel="equipment" hidden></div>
      ${imported ? `<div data-panel="source" hidden><p class="dossier-muted">Original íntegro para consulta, incluidos campos de otras sendas. Exportar al creador conserva esos campos y actualiza los valores editables de esta ficha.</p><pre class="dossier-json">${e(JSON.stringify(token.sourceCharacter.document, null, 2))}</pre></div>` : ''}
      <p class="dossier-error" role="alert"></p>
      <footer class="dossier-footer">${token.actorType === 'drone' ? '<button type="button" class="hud-btn hud-btn-primary" id="dossier_drone" title="Grado, módulos, señal y complicaciones (Corebook, cap. 14)">Dron · módulos y señal</button>' : ''}${!pc ? '<button type="button" class="hud-btn" id="dossier_boss">Boss · estados</button>' : ''}${pc ? '<button type="button" class="hud-btn" id="dossier_level_up" title="Subida de nivel según el Corebook, cap. 12">Subir de nivel</button>' : ''}${pc && token.advancement?.refundSlots ? `<button type="button" class="hud-btn" id="dossier_respend" title="Slots devueltos por el Awakening">Gastar Slots devueltos (${token.advancement.refundSlots})</button>` : ''}${pc && token.path === 'Sleeping' ? '<button type="button" class="hud-btn" id="dossier_awaken" title="Awakening en juego: de Sleeping a Awakened (Corebook, cap. 7)">Despertar</button>' : ''}<button type="button" class="hud-btn" id="dossier_controls">Player controls</button><button type="button" class="hud-btn" id="dossier_token">Ajustes del token</button><button type="button" class="hud-btn" id="dossier_export">Exportar actor VTT</button>${imported ? '<button type="button" class="hud-btn" id="dossier_system">Exportar al creador</button>' : ''}<button class="hud-btn hud-btn-primary" type="submit">Guardar ficha</button></footer>
    </form>
  `);
  // Loadout (v2.30.0): the character's deck (Loadout, Vault, Recall), as on the table, drawn
  // the first time the tab is opened.
  const mountLoadout = () => {
    const panel = modal.querySelector('[data-panel="loadout"]');
    if (!panel || panel.dataset.mounted) return;
    panel.dataset.mounted = '1';
    if (window.veilCardHand?.openLoadoutIn) window.veilCardHand.openLoadoutIn(panel, token.id);
    else panel.innerHTML = sanitizeHTML('<p class="dossier-muted">El mazo se abre desde la mesa.</p>');
  };
  modal.querySelectorAll('[data-tab]').forEach(button => button.onclick = () => {
    modal.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b === button));
    modal.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== button.dataset.tab; });
    if (button.dataset.tab === 'loadout') mountLoadout();
  });
  modal.querySelector(`[data-tab="${['stats', 'reference', 'background', 'loadout', 'equipment', 'source'].includes(initialTab) && modal.querySelector(`[data-tab="${initialTab}"]`) ? initialTab : 'stats'}"]`)?.click();
  mountEquipmentPanel(modal.querySelector('[data-panel="equipment"]'), token.id);
  // Básica keeps what is used at the table; Completa adds identity, maximums, exports and tools.
  for (const name of ['actorName', 'characterClass', 'roleTag', 'subclass', 'species', 'community', 'level', 'hp_max', 'armor_max', 'stress_max', 'resolve_max', 'resolve_die', 'honedEdgeBonus'])
    modal.querySelector(`[name="${name}"]`)?.closest('label')?.classList.add('sheet-full');
  for (const id of ['dossier_boss', 'dossier_respend', 'dossier_awaken', 'dossier_level_up', 'dossier_controls', 'dossier_token', 'dossier_export', 'dossier_system']) modal.querySelector('#' + id)?.classList.add('sheet-full');
  const setView = view => {
    view = view === 'full' ? 'full' : 'basic';
    modal.dataset.sheetView = view;
    try { localStorage.setItem(SHEET_VIEW_KEY, view); } catch {}
    modal.querySelectorAll('[data-view]').forEach(b => { b.classList.toggle('active', b.dataset.view === view); b.setAttribute('aria-pressed', String(b.dataset.view === view)); });
    if (view === 'basic' && modal.querySelector('[data-tab="source"].active')) modal.querySelector('[data-tab="stats"]').click();
  };
  modal.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => setView(b.dataset.view); });
  let storedView = ''; try { storedView = localStorage.getItem(SHEET_VIEW_KEY) || ''; } catch {}
  setView(storedView || (store.sessionRole === 'player' || store.state.userRole === 'player' ? 'basic' : 'full'));
  modal.querySelector('[data-open-conditions]').onclick = () => openConditions(token.id);
  bindEffectClocksEditor(modal.querySelector('[data-effect-clocks]'), token.id);
  const unsubscribeConditions = store.subscribe((_, keys) => {
    if (!modal.isConnected) { unsubscribeConditions(); return; }
    if (keys.includes('tokens')) {
      const fresh = store.state.tokens.find(t => t.id === token.id) || token;
      modal.querySelector('[data-condition-badges]').innerHTML = conditionBadges(fresh);
      const box = modal.querySelector('[data-effect-clocks]'), html = effectClocksEditorHTML(fresh);
      if (box && box.dataset.sig !== html) { box.dataset.sig = html; box.innerHTML = sanitizeHTML(html); }
    }
  });
  const observer = new MutationObserver(() => { if (!modal.isConnected) { unsubscribeConditions(); observer.disconnect(); } }); observer.observe(document.body, { childList: true });
  const levelButton = modal.querySelector('#dossier_level_up');
  if (levelButton) {
    const keeper = store.sessionRole !== 'player' && store.state.userRole === 'keeper';
    levelButton.disabled = !keeper || (token.level || 1) >= 10;
    if (!keeper) levelButton.title = 'El Keeper sube de nivel a los personajes.';
    levelButton.onclick = async () => {
      const { openLevelUp } = await import('./levelUpUI.js');
      // The sheet is reopened with the new values once the level is applied.
      modal.remove();
      await openLevelUp(token.id, () => { const fresh = store.state.tokens.find(t => t.id === token.id); if (fresh) openDossier(fresh, openSettings, 'reference'); });
    };
  }
  // Awakening and re-spending refunded Slots are the Keeper's call, like levelling up.
  const reopen = () => { const fresh = store.state.tokens.find(t => t.id === token.id); if (fresh) openDossier(fresh, openSettings, 'reference'); };
  const keeperOnly = (id, open) => {
    const button = modal.querySelector('#' + id); if (!button) return;
    button.disabled = !(store.sessionRole !== 'player' && store.state.userRole === 'keeper');
    button.onclick = async () => { const ui = await import('./levelUpUI.js'); modal.remove(); await open(ui); };
  };
  keeperOnly('dossier_awaken', ui => ui.openAwakening(token.id, reopen));
  keeperOnly('dossier_respend', ui => ui.openLevelUp(token.id, reopen, { respend: true }));
  modal.querySelector('#dossier_controls').onclick = async () => { const { openTokenControl } = await import('./sessionLobby.js'); openTokenControl(token.id); };
  modal.querySelector('#dossier_token').onclick = () => { modal.remove(); openSettings(store.state.tokens.find(t => t.id === token.id) || token); };
  const droneButton = modal.querySelector('#dossier_drone');
  if (droneButton) droneButton.onclick = async () => { modal.remove(); const { openDroneConsole } = await import('./droneUI.js'); openDroneConsole(token.id); };
  if (!pc) { const bossButton = modal.querySelector('#dossier_boss'); bossButton.disabled = store.sessionRole === 'player' || store.state.userRole !== 'keeper'; bossButton.onclick = async () => { modal.remove(); const { openBossEditor } = await import('./bossUI.js'); openBossEditor(token.id); }; }
  bindPortrait(modal);
  const playerView = store.sessionRole === 'player' || store.state.userRole === 'player';
  const readPlayerPatch = () => {
    const current = store.state.tokens.find(t => t.id === token.id);
    if (!current || !store.canEditToken(token.id)) throw new Error('This token is not assigned to you.');
    const form = modal.querySelector('form'), patch = {};
    for (const key of ['hp', 'armor', 'stress', 'resolve']) {
      const input = form.elements.namedItem(`${key}_current`);
      if (input && current[key] && input.value !== input.defaultValue) patch[key] = { ...current[key], current: Number(input.value) };
    }
    for (const key of ['hope', 'effort']) { const input = form.elements.namedItem(key); if (input && input.value !== input.defaultValue) patch[key] = Number(input.value); }
    validateActor({ ...current, ...patch });
    return patch;
  };
  const read = () => {
    if (playerView) { const current = store.state.tokens.find(t => t.id === token.id) || token; return { ...current, ...(store.canEditToken(token.id) ? readPlayerPatch() : {}) }; }
    const current = store.state.tokens.find(t => t.id === token.id);
    if (!current) throw new Error('Este actor ya no existe.');
    const form = modal.querySelector('form');
    if (!form.reportValidity()) throw new Error('Revisa los campos de la ficha.');
    const data = Object.fromEntries(new FormData(form)), updated = structuredClone(current);
    for (const key of ['name', 'species', 'characterClass', 'subclass', 'community', 'roleTag', 'damageExpression', 'attackRange', 'featureNotes', 'description', 'recoveryAnchor']) if (key in data) updated[key] = data[key].trim();
    if (pc) {
      const original = updated.sourceCharacter?.document;
      const gender = modal.querySelector('[data-gender]').value;
      if (gender !== sheetGender(current, original?.fields)) {
        for (const source of [updated, original?.fields, original].filter(Boolean)) {
          for (const key of ['gender', 'sex', 'sexo', 'género', 'genero', 'character_gender']) delete source[key];
        }
        updated.gender = gender;
      }
      if (data.portraitPronouns.trim() !== (current.pronouns || '')) {
        for (const source of [updated, original?.fields, original].filter(Boolean)) {
          for (const key of ['pron', 'pronouns', 'pronombres']) delete source[key];
        }
        updated.pronouns = data.portraitPronouns.trim();
      }
    }
    if ('actorName' in data) updated.name = data.actorName.trim();
    if (!updated.name) throw new Error('El nombre no puede estar vacío.');
    for (const key of ['level', 'proficiency', 'evasion', 'hope', 'effort', 'honedEdgeBonus', 'attackModifier']) if (key in data) updated[key] = Number(data[key]);
    for (const key of ['hp', 'armor', 'stress']) updated[key] = { ...current[key], current: Number(data[`${key}_current`]), max: Number(data[`${key}_max`]) };
    for (const key of ['majorThreshold', 'severeThreshold']) updated.hp[key] = data[key] === '' ? null : Number(data[key]);
    if (pc) {
      // Class, Subclass, its rank, Ancestry and Community come from the Corebook lists; only what
      // changed is written, so an imported free text nobody touched stays as it was.
      const identity = identityPatch(current, readIdentity(modal), cardData());
      Object.assign(updated, identity);
      if ('subclassRank' in identity) updated.advancement = { ...(updated.advancement || {}), subclassUpgrades: Math.max(0, RANKS.indexOf(identity.subclassRank)) };
      updated.roleTag = [updated.characterClass, updated.subclass].filter(Boolean).join(' · ');
      // A new Class (or Veil Alignment, or Vanguard branch) brings the Powers of its Domains.
      const domainChoice = readDomainPowers(modal, current, cardData());
      if (domainChoice) { const next = applyDomainPowers(updated, cardData(), domainChoice); if (next.sourceCharacter) updated.sourceCharacter = next.sourceCharacter; if (next.sheetFields) updated.sheetFields = next.sheetFields; }
      updated.traits = Object.fromEntries(TRAIT_IDS.map(k => [k, Number(data[`trait_${k}`])]));
      if (token.path === 'Sleeping') updated.resolve = { current: Number(data.resolve_current), max: Number(data.resolve_max), dieType: data.resolve_die };
    }
    for (let i = 0; `aff_${i}_prefix` in data; i++)
      setAffiliation(updated, data[`aff_${i}_prefix`], { name: data[`aff_${i}_name`], standing: data[`aff_${i}_standing`], reputation: data[`aff_${i}_reputation`], callUsed: `aff_${i}_call` in data });
    for (const key of ['conn_first', 'conn_debt', 'conn_friction']) if (key in data) setConnection(updated, key, data[key]);
    return validateActor(updated);
  };
  const run = action => { try { action(); } catch (err) { modal.querySelector('.dossier-error').textContent = err.message; } };
  modal.querySelector('form').onsubmit = event => {
    event.preventDefault(); run(() => { store.updateToken(token.id, playerView ? readPlayerPatch() : read()); modal.remove(); notify(store.sessionRole === 'player' ? 'Cambios enviados al Keeper.' : 'Ficha guardada.'); });
  };
  modal.querySelector('#dossier_export').onclick = () => run(() => downloadJSON(exportNativeCharacter(read()), `${token.name}-VTT.json`));
  if (imported) modal.querySelector('#dossier_system').onclick = () => run(() => downloadJSON(exportSystemCharacter(read()), `${token.name}.json`));
  // The Corebook lists load in the background the first time; the picker fills in when they arrive.
  const mountIdentity = rules => {
    const box = modal.querySelector('[data-identity-box]');
    if (!box) return;
    if (rules && !box.dataset.ready) { box.innerHTML = identityFieldsHTML(store.state.tokens.find(t => t.id === token.id) || token, rules); box.dataset.ready = '1'; }
    if (rules) bindIdentity(modal, token, rules);
    if (playerView) box.querySelectorAll('vf-select').forEach(el => { el.disabled = true; });
  };
  if (pc) { if (cardData()) { modal.querySelector('[data-identity-box]').dataset.ready = '1'; mountIdentity(cardData()); } else loadCardData().then(rules => { if (modal.isConnected) mountIdentity(rules); }).catch(() => {}); }
  if (playerView) {
    modal.querySelectorAll('form input, form textarea, form vf-select, form button[type=submit], #dossier_token').forEach(el => el.disabled = true);
    if (store.canEditToken(token.id)) {
      for (const name of ['hp_current', 'armor_current', 'stress_current', 'resolve_current', 'hope', 'effort']) { const input = modal.querySelector('form').elements.namedItem(name); if (input) input.disabled = false; }
      modal.querySelector('button[type=submit]').disabled = false;
    }
  }
  return modal;
}
