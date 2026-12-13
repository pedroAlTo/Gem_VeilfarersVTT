import { navalRoster, bindNavalRoster } from './naval/roster.js';
import { actorPortrait } from './tokenAvatars.js';
import { openCharacterImport } from './characterManager.js';
import { dossierDialog } from './dossierDialog.js';
import { openDroneConsole } from './droneUI.js';
import { sanitizeHTML, escapeHTML, notify, confirmAction, deferWhileSelecting } from './ui.js';
import { isDrone } from './tokenPermissions.js';
import { droneControllerLimit } from './drones.js';
// src/rosterManager.js
// Operative Roster and NPC/Adversary Manager

import { store } from './state.js';
import { network } from './networkManager.js';

export class RosterManager {
  constructor(containerElement) {
    this.container = containerElement;
    this.render();
    store.subscribe((state, keys) => {
      if ((keys.includes('maps') && (store.getActiveMap()?.naval || this.container.querySelector('[data-fleet-map]'))) || (keys.includes('starship') && store.getActiveMap()?.naval) || ['tokens', 'selectedTokenId', 'userRole', 'activeMapId', 'players'].some(k => keys.includes(k))) {
        if (!deferWhileSelecting(this.container, () => this.render())) this.render();
      }
    });
  }

  render() {
    const state = store.getState();
    const tokens = store.getTokensForActiveMap();
    const reserveTokens = store.getReserveTokens ? store.getReserveTokens() : state.tokens.filter(t => t.inReserve || t.mapId === 'reserve');
    const isKeeper = state.userRole === 'keeper';

    const navalMap=store.getActiveMap();
    const naval=!!navalMap?.naval;
    const opened=key=>naval && this.container.querySelector('[data-list="'+key+'"][open]')?.dataset.mapId===navalMap.id?'open':'';
    const expanded = this.container.querySelector("[data-fleet-map] details[open]")?.closest("section").dataset.fleetMap;
    this.container.innerHTML = sanitizeHTML(`
      <div class="roster-sidebar-content">
        ${naval?`<details class="nv-group" data-list="fleet" data-map-id="${escapeHTML(navalMap.id)}" ${opened('fleet')}><summary>Flota</summary>
          ${navalRoster(navalMap,state.starship,isKeeper && store.sessionRole!=='player',state.tokens)}
        </details><details class="nv-group" data-list="tokens" data-map-id="${escapeHTML(navalMap.id)}" ${opened('tokens')}><summary>Tokens (${tokens.length})</summary>`:''}
        <div class="sidebar-header-row">
          <span class="sidebar-title">TACTICAL ROSTER (${tokens.length})</span>
          <div style="display: flex; gap: 4px;">
            <button class="hud-btn hud-btn-xs hud-btn-cyan" id="create_character_btn" title="Crear un personaje paso a paso: ancestry, clase, traits, poderes y equipo">+ PERSONAJE</button>
            <button class="hud-btn hud-btn-xs hud-btn-cyan" id="add_drone_btn" title="Montar un dron según el Corebook: Grado y Módulos">+ DRONE</button>
            ${isKeeper ? `
              <button class="hud-btn hud-btn-xs" id="add_token_btn">+ ACTOR</button>
              <button class="hud-btn hud-btn-xs" id="add_ship_btn" title="Añadir una nave del libro (o personalizada) o un elemento de escena a la escena de combate espacial">+ NAVE</button>
            ` : ''}
          </div>
        </div>

        ${isKeeper ? '<div class="roster-import-actions"><button class="hud-btn" id="bestiary_open">Biblioteca de adversarios</button><button class="hud-btn hud-btn-primary" id="import_actors_btn">IMPORTAR PERSONAJES JSON</button></div>' : ''}
        <div class="roster-tokens-list">
          ${tokens.map(tok => {
            const isSelected = tok.id === state.selectedTokenId;
            return `
              <div class="roster-token-card glass-panel ${isSelected ? 'selected' : ''}" data-id="${tok.id}">
                <img src="${escapeHTML(actorPortrait(tok))}" class="roster-token-avatar" alt="" />
                <div class="roster-token-info">
                  <div class="roster-name-row">
                    <span class="roster-name">${escapeHTML(tok.name)}</span>
                    <span class="roster-badge ${tok.isPlayer ? 'badge-pc' : 'badge-npc'}">
                      ${tok.isPlayer ? 'PC' : tok.actorType === 'drone' ? 'DRONE' : tok.actorType === 'npc' ? 'NPC' : 'THREAT'}
                    </span>
                  </div>
                  <div class="roster-stats-row">
                    <span>HP: ${tok.hp?.current ?? 0}/${tok.hp?.max ?? 0}</span>
                    <span>ARMOR: ${tok.armor?.current || 0}</span>
                    <span>${escapeHTML(tok.isPlayer ? (tok.path || '') : 'EVASION ' + (tok.evasion ?? '—'))}</span>
                  </div>
                </div>
                <div class="roster-card-actions">
                  <button class="hud-btn hud-btn-xs focus-token-btn" data-id="${tok.id}" title="Focus View on Token">🎯</button>
                  ${isKeeper ? `
                    <button class="hud-btn hud-btn-xs toggle-hide-btn ${tok.hidden ? 'text-purple' : ''}" data-id="${tok.id}" title="${tok.hidden ? 'Make Visible' : 'Hide from Players'}">
                      ${tok.hidden ? '👁️‍🗨️' : '👁️'}
                    </button>
                    <button class="hud-btn hud-btn-xs send-reserve-btn" data-id="${tok.id}" title="Mover a Reserva (Quitar del mapa)">📦</button>
                    <button class="hud-btn hud-btn-xs open-sheet-btn" data-id="${tok.id}" title="Abrir la ventana del token (ficha, controles y ajustes)">📄</button>
                  ` : ''}
                </div>
                ${controlRow(tok, isKeeper, state.players || [])}
              </div>
            `;
          }).join('')}
        </div>

        <!-- SECCIÓN BANCO DE RESERVA -->
        <div class="sidebar-header-row" style="margin-top: 14px; border-top: 1px solid rgba(0, 243, 255, 0.2); padding-top: 10px;">
          <span class="sidebar-title" style="color: #fbbf24;">BANCO DE RESERVA (${reserveTokens.length})</span>
        </div>

        ${reserveTokens.length === 0 ? `
          <div style="font-size: 11px; color: #64748b; padding: 6px 4px; font-style: italic;">
            No hay operativos en reserva. (Pulsa [Supr] o el botón 📦 para retirar tokens del mapa a la reserva).
          </div>
        ` : `
          <div class="roster-tokens-list roster-reserve-list">
            ${reserveTokens.map(tok => {
              return `
                <div class="roster-token-card glass-panel reserve-token-card" data-id="${tok.id}" style="border-color: rgba(245, 158, 11, 0.35); background: rgba(15, 23, 42, 0.7); cursor: pointer;" title="Haz clic para ver o editar su ficha">
                  <img src="${escapeHTML(actorPortrait(tok))}" class="roster-token-avatar" style="border: 2px solid #f59e0b;" alt="" />
                  <div class="roster-token-info">
                    <div class="roster-name-row">
                      <span class="roster-name" style="color: #fbbf24;">${escapeHTML(tok.name)}</span>
                      <span class="roster-badge" style="background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4);">
                        RESERVA
                      </span>
                    </div>
                    <div class="roster-stats-row">
                      <span>HP: ${tok.hp?.current ?? '?'}/${tok.hp?.max ?? '?'}</span>
                      <span>ARMOR: ${tok.armor?.current || 0}</span>
                      <span>${escapeHTML(tok.isPlayer ? tok.path || 'PC' : tok.actorType || 'NPC')}</span>
                    </div>
                  </div>
                  <div class="roster-card-actions" style="display: flex; gap: 4px; align-items: center;">
                    <button class="hud-btn hud-btn-xs hud-btn-primary deploy-reserve-btn" data-id="${tok.id}" title="Desplegar Operativo en el mapa actual">🚀</button>
                    ${isKeeper ? `
                      <button class="hud-btn hud-btn-xs hud-btn-danger delete-reserve-btn" data-id="${tok.id}" title="Eliminar definitivamente de la campaña">🗑️</button>
                    ` : ''}
                  </div>
                  ${controlRow(tok, isKeeper, state.players || [])}
                </div>
              `;
            }).join('')}
          </div>
        `}
        ${naval?'</details>':''}
      </div>
    `);

    const details = this.container.querySelector("[data-fleet-map] details");
    if (details && expanded === store.getActiveMap()?.id) details.open = true;
    bindNavalRoster(this.container,store,network);
    this.initEvents();
  }

  initEvents() {
    const isKeeper = store.getState().userRole === 'keeper';

    const library = this.container.querySelector('#bestiary_open');
    if (library) library.onclick = async () => {
      try { const { openAdversaryLibrary } = await import('./adversaryLibrary.js'); await openAdversaryLibrary(); }
      catch (error) { notify(error.message, 'error'); }
    };
    // Select & focus token
    this.container.querySelectorAll('.roster-tokens-list:not(.roster-reserve-list):not([data-fleet-map]) .roster-token-card').forEach(card => {
      card.onclick = (e) => {
        if (e.target.closest('.focus-token-btn, .toggle-hide-btn, .send-reserve-btn, .open-sheet-btn, .roster-control')) return;
        const tokId = card.dataset.id;
        store.update({ selectedTokenId: tokId });
      };
    });

    // Clicking reserve token card opens character sheet
    this.container.querySelectorAll('.reserve-token-card').forEach(card => {
      card.onclick = (e) => {
        if (e.target.closest('.deploy-reserve-btn, .delete-reserve-btn, .roster-control')) return;
        const tokId = card.dataset.id;
        const tok = store.getState().tokens.find(t => t.id === tokId);
        if (tok && window.veilTokenHUD) {
          window.veilTokenHUD.openCharacterSheetModal(tok);
        }
      };
    });

    this.container.querySelectorAll('.focus-token-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tokId = btn.dataset.id;
        const tok = store.getState().tokens.find(t => t.id === tokId);
        if (tok && window.veilCanvas) {
          const cv = window.veilCanvas;
          cv.panX = cv.displayWidth / 2 - tok.x * cv.zoom;
          cv.panY = cv.displayHeight / 2 - tok.y * cv.zoom;
          store.update({ selectedTokenId: tok.id });
        }
      };
    });

    // Send to reserve button in active list
    this.container.querySelectorAll('.send-reserve-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tokId = btn.dataset.id;
        const tok = store.getState().tokens.find(t => t.id === tokId);
        if (tok) {
          store.sendTokenToReserve(tokId);
          network.broadcast?.({ type: 'TOKEN_UPDATE', tokenId: tokId, partial: { mapId: 'reserve', inReserve: true } });
          network.syncAll?.();
          notify(`📦 "${tok.name}" retirado a la Reserva.`);
        }
      };
    });

    // Deploy from reserve button
    this.container.querySelectorAll('.deploy-reserve-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tokId = btn.dataset.id;
        const tok = store.getState().tokens.find(t => t.id === tokId);
        if (tok) {
          store.deployTokenFromReserve(tokId);
          network.broadcast?.({ type: 'TOKEN_UPDATE', tokenId: tokId, partial: { mapId: store.state.activeMapId, inReserve: false } });
          network.syncAll?.();
          const deployedTok = store.getState().tokens.find(t => t.id === tokId);
          if (deployedTok && window.veilCanvas) {
            const cv = window.veilCanvas;
            cv.panX = cv.displayWidth / 2 - deployedTok.x * cv.zoom;
            cv.panY = cv.displayHeight / 2 - deployedTok.y * cv.zoom;
          }
          notify(`🚀 "${tok.name}" desplegado en el mapa.`);
        }
      };
    });

    // Delete token in reserve permanently
    this.container.querySelectorAll('.delete-reserve-btn').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const tokId = btn.dataset.id;
        const tok = store.getState().tokens.find(t => t.id === tokId);
        if (tok && await confirmAction(`¿Eliminar definitivamente a "${tok.name}" de la campaña?`)) {
          store.deleteToken(tokId);
          network.broadcast?.({ type: 'TOKEN_DELETE', tokenId: tokId });
          network.syncAll?.();
          notify(`🗑️ "${tok.name}" eliminado definitivamente.`);
        }
      };
    });

    if (isKeeper) {
      this.container.querySelector('#import_actors_btn').onclick = openCharacterImport;
      // Assign a player to a character straight from its card (HANDOVER §1): one player per
      // character; a drone with Neural Network Control opens the shared-control window instead.
      this.container.querySelectorAll('.roster-control-select').forEach(select => {
        select.onchange = () => {
          const tok = store.getState().tokens.find(t => t.id === select.dataset.id);
          if (!tok) return;
          try {
            store.assignTokenControllers(tok.id, select.value ? [select.value] : []);
            const player = (store.getState().players || []).find(p => p.id === select.value);
            notify(player ? `🎮 ${player.name} controla a «${tok.name}».` : `🎮 «${tok.name}» queda sin jugador (solo Keeper).`);
          } catch (error) { notify(error.message, 'error'); this.render(); }
        };
      });
      // The token window (dossier: sheet, controls, token settings) from the card, also where the
      // map shows no tokens (naval combat).
      this.container.querySelectorAll('.open-sheet-btn').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const tok = store.getState().tokens.find(t => t.id === btn.dataset.id);
          if (tok) window.veilTokenHUD?.openCharacterSheetModal(tok);
        };
      });
      this.container.querySelectorAll('.roster-control-open').forEach(btn => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const { openTokenControl } = await import('./sessionLobby.js');
          openTokenControl(btn.dataset.id);
        };
      });
      // Toggle visibility
      this.container.querySelectorAll('.toggle-hide-btn').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const tokId = btn.dataset.id;
          const tok = store.getState().tokens.find(t => t.id === tokId);
          if (tok) {
            const newHidden = !tok.hidden;
            store.updateToken(tokId, { hidden: newHidden });
            network.broadcast({ type: 'TOKEN_UPDATE', tokenId: tokId, partial: { hidden: newHidden } });
          }
        };
      });

      // Deploy new token modal
      const addBtn = this.container.querySelector('#add_token_btn');
      if (addBtn) {
        addBtn.onclick = () => this.openDeployModal();
      }

      // Deploy new drone modal
      const createCharacterBtn = this.container.querySelector('#create_character_btn');
      if (createCharacterBtn) createCharacterBtn.onclick = async () => {
        try { const { openCharacterCreator } = await import('./creator/creatorUI.js'); await openCharacterCreator(); }
        catch (error) { notify(`No se pudo abrir el creador: ${error.message}`, 'error'); }
      };
      // «+ NAVE» (v2.72): a ship of the books into the naval scene, with its model, size and name.
      const addShipBtn = this.container.querySelector('#add_ship_btn');
      if (addShipBtn) addShipBtn.onclick = async () => {
        try { const { openAddShip } = await import('./naval/addShipDialog.js'); openAddShip(); }
        catch (error) { notify(`No se pudo abrir la ventana: ${error.message}`, 'error'); }
      };
      const addDroneBtn = this.container.querySelector('#add_drone_btn');
      if (addDroneBtn) {
        addDroneBtn.onclick = () => this.openDeployDroneModal();
      }
    }
  }

  // Drones are built by the book: a Grade plus Modules (Corebook ch. 14).
  openDeployDroneModal() {
    return openDroneConsole();
  }

  openDeployModal() {
    const modal = dossierDialog('CREAR ACTOR MANUAL', `
      <p class="dossier-muted">Introduce los valores de tu ficha. Los valores iniciales son editables, no una plantilla de clase o especie. Para una ficha del creador, usa Importar personajes JSON.</p>
      <form id="manual_actor"><div class="dossier-identity">
        <label class="dossier-field"><span>Nombre</span><input class="hud-input" name="actor_name" required value="Nuevo actor"></label>
        <label class="dossier-field"><span>Tipo</span><vf-select name="kind" id="manual_kind" class="hud-select"><option value="player">Personaje</option><option value="npc">PNJ</option><option value="drone">Drone · shared control</option><option value="adversary">Adversario</option></vf-select></label>
        ${[['hp', 'HP máximo', 6, 1], ['stress', 'Stress máximo', 6, 0], ['armor', 'Armor máximo', 0, 0], ['evasion', 'Evasion', 10, 0], ['major', 'Umbral Major', 5, 0], ['severe', 'Umbral Severe', 10, 0]].map(([key, label, value, min]) => `<label class="dossier-field"><span>${label}</span><input name="${key}" class="hud-input" type="number" required min="${min}" max="100" value="${value}"></label>`).join('')}
      </div><p class="dossier-error" role="alert"></p><footer class="dossier-footer"><button class="hud-btn hud-btn-primary">Crear y abrir ficha</button></footer></form>
    `);
    modal.querySelector('form').onsubmit = event => {
      event.preventDefault();
      try {
        const values = Object.fromEntries(new FormData(event.target));
        const kind = modal.querySelector('#manual_kind').value;
        const cv = window.veilCanvas, center = cv?.screenToWorld(cv.displayWidth / 2, cv.displayHeight / 2) || { x: 600, y: 400 };
        // The field is not called «name»: the sanitizer drops a field named «name» (it would clobber form.name) (v2.65.3).
        const token = store.addToken({ name: String(values.actor_name || '').trim() || 'Nuevo actor', actorType: kind, isPlayer: kind === 'player', path: kind === 'player' ? 'Awakened' : '', evasion: Number(values.evasion), hp: { current: Number(values.hp), max: Number(values.hp), majorThreshold: Number(values.major), severeThreshold: Number(values.severe) }, armor: { current: Number(values.armor), max: Number(values.armor) }, stress: { current: 0, max: Number(values.stress) }, ...center });
        if (!token) throw new Error('No se pudo crear el actor.');
        store.update({ selectedTokenId: token.id });
        modal.remove();
        window.veilTokenHUD?.openCharacterSheetModal(token);
      } catch (err) { modal.querySelector('.dossier-error').textContent = err.message; }
    };
  }
}

// Who controls a token, as a line of its Roster card. The Keeper picks the player right there; the
// players only read it. A shared drone (Neural Network Control) has several, so it gets a button.
function controlRow(tok, isKeeper, players) {
  const drone = isDrone(tok), ids = drone ? (tok.controllerIds || []) : (tok.ownerId && tok.ownerId !== 'keeper' ? [tok.ownerId] : []);
  const nameOf = id => players.find(p => p.id === id)?.name || 'Jugador desconectado';
  if (!isKeeper) return ids.length ? `<div class="roster-control" title="Jugador asignado">🎮 ${escapeHTML(ids.map(nameOf).join(', '))}</div>` : '';
  if (drone && droneControllerLimit(tok) > 1) {
    const label = ids.length ? ids.map(nameOf).join(', ') : 'Sin jugadores';
    return `<div class="roster-control"><button type="button" class="hud-btn hud-btn-xs roster-control-open" data-id="${tok.id}" title="Asignar jugadores al dron (control compartido)">🎮 ${escapeHTML(label)}</button></div>`;
  }
  const current = ids[0] || '';
  const options = [`<option value="" ${current ? '' : 'selected'}>Sin jugador (Keeper)</option>`,
    ...players.map(p => `<option value="${escapeHTML(p.id)}" ${p.id === current ? 'selected' : ''}>${escapeHTML(p.name)}</option>`),
    ...(current && !players.some(p => p.id === current) ? [`<option value="${escapeHTML(current)}" selected disabled>Jugador desconectado</option>`] : [])];
  return `<label class="roster-control" title="${players.length ? 'Asignar un jugador a este personaje' : 'Los jugadores aparecen aquí al unirse a la sesión'}"><span aria-hidden="true">🎮</span><vf-select class="hud-select roster-control-select" data-id="${tok.id}" aria-label="Jugador de ${escapeHTML(tok.name)}">${options.join('')}</vf-select></label>`;
}

// Fase 3: Modal automático para reclamar personaje al entrar a la sesión
export function openClaimCharacterModal() {
  const state = store.getState();
  const availablePCs = state.tokens.filter(t => t.isPlayer && !isDrone(t) && (!t.ownerId || t.ownerId === 'keeper' || t.ownerId === ''));

  const modal = dossierDialog('RECLAMAR PERSONAJE', `
    <span class="dossier-eyebrow">BIENVENIDO A BORDO / SELECCIÓN DE TRIPULANTE</span>
    <h2>Elige tu personaje para esta misión</h2>
    <p class="dossier-muted">Reclama un operativo disponible de la tripulación o importa tu ficha creada con el Character Creator.</p>

    <section class="claim-crew-section" style="margin-top: 14px;">
      <h3 class="dossier-eyebrow" style="color: #00f3ff; margin-bottom: 8px;">OPCIÓN A: TRIPULACIÓN DISPONIBLE (${availablePCs.length})</h3>
      <div class="claim-crew-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; margin-bottom: 16px;">
        ${availablePCs.map(tok => `
          <article class="roster-token-card glass-panel claim-card" style="padding: 10px; cursor: pointer; border: 1px solid rgba(0, 243, 255, 0.3); border-radius: 6px; display: flex; flex-direction: column; justify-content: space-between;" data-claim-id="${escapeHTML(tok.id)}">
            <div style="display: flex; gap: 8px; align-items: center;">
              <img src="${escapeHTML(actorPortrait(tok))}" style="width: 44px; height: 44px; border-radius: 50%; object-fit: cover; border: 2px solid #00f3ff;" alt="" />
              <div>
                <strong style="color: #fff; font-size: 13px; display: block;">${escapeHTML(tok.name)}</strong>
                <small style="color: var(--cyan-pearl); font-size: 11px;">${escapeHTML(tok.path || 'Operativo')}</small>
              </div>
            </div>
            <div style="margin-top: 8px; font-size: 10px; color: #94a3b8; display: flex; justify-content: space-between;">
              <span>HP: ${tok.hp.current}/${tok.hp.max}</span>
              <span>Armadura: ${tok.armor?.current || 0}</span>
              <span>Evasión: ${tok.evasion ?? '—'}</span>
            </div>
            <button class="hud-btn hud-btn-primary hud-btn-xs" style="width: 100%; margin-top: 8px;" data-claim-btn="${escapeHTML(tok.id)}">
              🎯 Reclamar
            </button>
          </article>
        `).join('') || '<p class="dossier-muted">No hay operativos libres en la escena actual.</p>'}
      </div>
    </section>

    <section class="claim-import-section" style="border-top: 1px solid rgba(0, 243, 255, 0.2); padding-top: 14px;">
      <h3 class="dossier-eyebrow" style="color: #00f3ff; margin-bottom: 6px;">OPCIÓN B: IMPORTAR MI VIAJERO</h3>
      <p class="dossier-muted" style="margin-bottom: 10px;">¿Tienes tu propio archivo de personaje exportado (.json)? Súbelo para saltar directamente a la acción.</p>
      <button class="hud-btn hud-btn-primary" id="btn_claim_import_file">
        📂 Importar mi Viajero (.JSON)
      </button>
    </section>

    <section class="claim-observer-section" style="border-top: 1px solid rgba(0, 243, 255, 0.2); padding-top: 14px; margin-top: 14px;">
      <h3 class="dossier-eyebrow" style="color: #fbbf24; margin-bottom: 6px;">OPCIÓN C: UNIRSE COMO OBSERVADOR</h3>
      <p class="dossier-muted" style="margin-bottom: 10px;">Únete a la mesa táctica para seguir la misión como observador. El Keeper te asignará tu personaje cuando sea oportuno.</p>
      <button class="hud-btn hud-btn-secondary" id="btn_claim_observer" style="width: 100%; border-color: rgba(251, 191, 36, 0.6); color: #fbbf24; font-weight: 600; padding: 8px 12px;">
        👁️ Unirse como Observador (El Keeper asignará el token)
      </button>
    </section>
  `);

  modal.querySelectorAll('[data-claim-btn], [data-claim-id]').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const tokenId = btn.dataset.claimBtn || btn.dataset.claimId;
      if (!tokenId) return;
      try {
        if (network.claimToken) {
          await network.claimToken(tokenId);
        } else {
          store.assignTokenControllers(tokenId, [store.memberId || 'player']);
        }
        store.update({ isObserver: false, selectedTokenId: tokenId, claimedTokenId: tokenId, activeTool: 'select', activeLayer: 'tokens' });
        let targetToken = store.getState().tokens.find(t => t.id === tokenId);
        if (targetToken && (targetToken.mapId === 'reserve' || targetToken.inReserve)) {
          store.deployTokenFromReserve(targetToken.id);
          targetToken = store.getState().tokens.find(t => t.id === tokenId);
        }
        if (targetToken && window.veilCanvas) {
          const cv = window.veilCanvas;
          cv.panX = cv.displayWidth / 2 - targetToken.x * cv.zoom;
          cv.panY = cv.displayHeight / 2 - targetToken.y * cv.zoom;
        }
        notify(`¡Has reclamado a ${targetToken?.name || 'tu personaje'}!`);
        modal.remove();
      } catch (err) {
        notify(err.message, 'error');
      }
    };
  });

  const importBtn = modal.querySelector('#btn_claim_import_file');
  if (importBtn) {
    importBtn.onclick = () => {
      modal.remove();
      openCharacterImport({
        single: true,
        onImport: async entries => {
          store.update({ isObserver: false });
          for (const entry of entries) {
            if (network.importCharacter) await network.importCharacter(entry.token);
          }
          notify('¡Personaje importado y asignado!');
          return entries.length;
        }
      });
    };
  }

  const observerBtn = modal.querySelector('#btn_claim_observer');
  if (observerBtn) {
    observerBtn.onclick = () => {
      store.update({
        isObserver: true,
        claimedTokenId: null,
        selectedTokenId: null,
        activeTool: 'select',
        activeLayer: 'tokens'
      });
      notify('👁️ Te has unido como Observador. El Keeper te asignará tu token en la sesión.');
      modal.remove();
    };
  }

  return modal;
}
