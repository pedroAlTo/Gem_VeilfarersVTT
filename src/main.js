import './encounters.css';
import './sessionUI.css';
import './diceTray.css';
import './vtt-integration/styles/lobby.css';
import './vtt-integration/styles/lobby-fates.css';
import './theme-violet.css';
import './card-hand.css';
import { CardHand, CardFeed } from './cardHandUI.js';
import './language.css';
import './account.css';
import './onboarding.css';
import './mobile.css';
import './connect.css';
import './playerActionBar.css';
import './diceDock.css';
import './groupMenu.css';
import './a11y.css';
import { startTranslation } from './i18n.js';
import { mountHeaderControls, mountStatusbarLanguage } from './languageUI.js';
import './colorPicker.css';
import { openColorPickerPopover } from './colorPicker.js';
import './chat.css';
import './spaceCombat.css';
import { ChatPanel, entersTableChat } from './chatPanel.js';
import { initWaterControls } from './waterControls.js';
import './waterControls.css';
import { initVeilfarersApp } from './vtt-integration/vttIntegrationInit.js';
import './help.css';
import { APP_LABEL } from './version.js';
import { initSessionBar, openSessionLobby } from './sessionLobby.js';
import { subtitleOverlay } from './subtitleOverlay.js';
import './dossiers.css';
import './tableActions.css';
import { checkBackupReminder } from './sessionManager.js';
import { LOCAL_ONLY, LAN_SESSIONS } from './runtimeMode.js';
import { cloudConfigured } from './cloudAccount.js';
import { sanitizeHTML, confirmAction, notify, escapeHTML } from './ui.js';
// src/main.js
// Application entry point for VEILVTT

import { initOrbitalUI } from './orbitalUI.js';
import { mountFullbleed } from './fullbleedLayout.js';
import { mountSettingsMenu } from './settingsMenu.js';
import { applyFontSet } from './fontSets.js';
import './fontSets.css';
import { store } from './state.js';
// On Fire and Poisoned act when the Keeper closes the round (v2.54.0).
import './roundConditions.js';
import { audio } from './audioEngine.js';
import { network, getActiveSession, clearActiveSession } from './networkManager.js';
import { bindNavalScene } from './naval/sceneView.js';
import { CanvasEngine } from './canvasEngine.js';
import { FearMeterHUD } from './fearMeter.js';
import { ClocksManager } from './clocksManager.js';
import { clockOnScene, clockScenesLabel, openClockScenes } from './clockScenes.js';
import { TokenHUD } from './tokenSheet.js';
import { DiceRollerSidebar } from './diceRoller.js';
import { SceneManager } from './sceneManager.js';
import { RosterManager } from './rosterManager.js';
import { CombatLogView } from './combatLog.js';
import { LayerManagerHUD } from './layerManager.js';
import { HandoutManager } from './handoutManager.js';
import { ElementInspectorHUD } from './inspectorHUD.js';
import { GridScalerHUD } from './gridScalerHUD.js';
import { RulesCompendiumModal } from './rulesCompendium.js';
import { undoManager } from './undoManager.js';

// Global resilience for dynamic chunk updates on Netlify / SPA deployments
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    console.warn('[Vite] Dynamic chunk preload error, reloading for latest deploy...', event);
    window.location.reload();
  });
  window.addEventListener('unhandledrejection', (event) => {
    if (event.reason?.message?.includes('Failed to fetch dynamically imported module')) {
      console.warn('[Vite] Chunk hash mismatch detected, auto-reloading page...', event.reason);
      window.location.reload();
    }
  });
}

window.addEventListener('DOMContentLoaded', async () => {
  setupVeilfarersIntegration();
  // One interface language (ES / EN), and the Home button and language switch.
  applyFontSet();
  mountHeaderControls();
  startTranslation(document.body);
  await store.ready;
  initOrbitalUI();
  // The map fills the window and the panels float over it (desktop; v2.28.2).
  mountFullbleed();
  import('./layoutLock.js').then(({ lockLayoutScroll }) => lockLayoutScroll()).catch(() => {});
  import('./mobileUI.js').then(({ mountMobileNotice }) => mountMobileNotice()).catch(() => {});
  import('./onboardingUI.js').then(({ mountOnboarding }) => mountOnboarding({ cloud: !LOCAL_ONLY && !LAN_SESSIONS && cloudConfigured })).catch(error => console.warn('Guide unavailable:', error));
  // Ajustes: Sesiones, Sonido, Ayuda, idioma, fuentes y panel lateral (v2.29.0).
  mountSettingsMenu();
  mountStatusbarLanguage();
  const helpButton = document.getElementById('help_btn');
  helpButton.title = `Ayuda y changelog · ${APP_LABEL}`;
  helpButton.onclick = () => import('./help.js').then(({ openHelp }) => openHelp()).catch(error => notify(`No se pudo abrir la ayuda: ${error.message}`, 'error'));
  // 1. Initialize Canvas Engine
  const canvasEl = document.getElementById('tactical_canvas');
  const canvasEngine = new CanvasEngine(canvasEl);
  window.veilCanvas = canvasEngine;
  bindNavalScene({ store, network, canvas: canvasEngine, viewport: canvasEl.parentElement, notify });
  // 2. Initialize Header Fear Meter
  const fearContainer = document.getElementById('fear_meter_container');
  new FearMeterHUD(fearContainer);
  // Round tracker in the header (v2.68.0): who has acted this round.
  import('./roundTrackerUI.js').then(({ mountRoundTracker }) => mountRoundTracker()).catch(error => console.warn('Round tracker unavailable:', error));

  // 3. Initialize Floating Clocks Overlay
  const clocksOverlay = document.getElementById('clocks_layer_overlay');
  const clocksManager = new ClocksManager(clocksOverlay);

  // 4. Initialize Token Floating Quickbar
  const quickbarContainer = document.getElementById('token_quickbar_root');
  window.veilTokenHUD = new TokenHUD(quickbarContainer);
  // 4b. The card hand: the selected character's Loadout, beside its stats
  window.veilCardHand = new CardHand(quickbarContainer);
  import('./playerActionBar.js').then(({ PlayerActionBar }) => { window.veilActionBar = new PlayerActionBar(document.getElementById('tab_pane_sheet')); import('./groupMenus.js').then(({ mountPlayerGroups }) => { window.veilGroupMenus = mountPlayerGroups(); }); import('./effectClockRuntime.js').then(({ startEffectClocks }) => startEffectClocks()); import('./droneControl.js').then(({ startDroneAutoControl }) => startDroneAutoControl()); import('./keeperTray.js').then(({ mountKeeperTray }) => { window.veilKeeperTray = mountKeeperTray(); }); import('./restUI.js').then(({ mountRestUI }) => mountRestUI()); import('./actionRing.js').then(({ mountActionRing }) => { window.veilActionRing = mountActionRing({ bar: window.veilActionBar, hand: window.veilCardHand }); }); }).catch(error => console.warn('Action bar unavailable:', error));
  window.veilCardFeed = new CardFeed(quickbarContainer.parentElement);
  // The character bar and the deck icon move by pressing on them and dragging (V3).
  import('./movablePanel.js').then(({ makeMovable }) => { const area = document.querySelector('.map-safe-area') || document.getElementById('canvas_viewport_root'); makeMovable(quickbarContainer, 'quickbar', { area }); const hand = document.getElementById('card_hand_root'); if (hand) makeMovable(() => hand.querySelector('.card-deck'), 'deck', { area, root: hand }); });

  // 5. Initialize Tactical Layers HUD
  const layerContainer = document.getElementById('layer_hud_container');
  new LayerManagerHUD(layerContainer);

  // 6. Initialize Element Inspector HUD (Walls, Lights, Water, Anomalies)
  const inspectorContainer = document.getElementById('element_inspector_root');
  new ElementInspectorHUD(inspectorContainer);

  // 6b. Initialize Tactical Grid Scaler & Calibration HUD
  const gridScalerContainer = document.getElementById('grid_scaler_root');
  if (gridScalerContainer) new GridScalerHUD(gridScalerContainer);

  // 7. Initialize Sidebar Tabs
  const dicePane = document.getElementById('tab_pane_dice');
  new DiceRollerSidebar(dicePane);
  // The dice live behind an icon in the top corner of the map (V3).
  import('./diceDock.js').then(({ DiceDock }) => { window.veilDiceDock = new DiceDock(document.getElementById('canvas_viewport_root'), dicePane); }).catch(error => console.warn('Dice dock unavailable:', error));

  const rosterPane = document.getElementById('tab_pane_roster');
  new RosterManager(rosterPane);

  const scenesPane = document.getElementById('tab_pane_scenes');
  new SceneManager(scenesPane);

  const handoutsPane = document.getElementById('tab_pane_handouts');
  new HandoutManager(handoutsPane);

  const logPane = document.getElementById('tab_pane_log');
  new CombatLogView(logPane);
  new ChatPanel(document.getElementById('tab_pane_chat'));

  // Starship tab inside sidebar: its panel loads the first time the tab is opened (v2.65.2; the 3D
  // ship combat will hang from it too, and nobody needs it to enter the table).
  const shipPane = document.getElementById('tab_pane_ship');
  if (shipPane) window.veilMountShip = () => (window.veilShipReady ??= import('./starshipManager.js').then(({ StarshipManager }) => new StarshipManager(shipPane)));

  // PROJECT ARES — pestaña de combate espacial 3D (carga perezosa: three.js solo al abrir la pestaña)
  const aresPane = document.getElementById('tab_pane_ares');
  if (aresPane) window.veilMountAres = () => (window.veilAresReady ??= import('./spaceCombatUI.js')
    .then(({ SpaceCombatUI }) => { window.veilSpaceCombat = new SpaceCombatUI(aresPane); })
    .catch(error => { window.veilAresReady = null; console.warn('Space combat unavailable:', error); }));

  // Clocks tab inside sidebar
  const clocksPane = document.getElementById('tab_pane_clocks');
  renderClocksSidebarPane(clocksPane, clocksManager);

  // Rules Compendium Modal
  const rulesBtn = document.getElementById('rules_modal_btn');
  const compendium = new RulesCompendiumModal();
  if (rulesBtn) {
    rulesBtn.onclick = () => compendium.open();
  }

  // 8. Setup UI Event Listeners
  setupUndoRedoEvents();
  setupHeaderEvents();
  setupToolbarEvents();
  setupSidebarTabNavigation();
  setupKeyboardShortcuts();
  initSessionBar();
  import('./sessionMenu.js').then(({ mountSessionMenu }) => mountSessionMenu({ openArchive: () => import('./accountUI.js').then(m => m.openAccount()) })).catch(error => console.warn('Session menu unavailable:', error));
  subtitleOverlay.init();
  setupVeilfarersIntegration();
  if (typeof window !== 'undefined') {
    if (window.VFDice3D && typeof window.VFDice3D.preload === 'function') {
      window.VFDice3D.preload().catch(() => {});
    } else if (window.VFDice3D && typeof window.VFDice3D.init === 'function') {
      window.VFDice3D.init().catch(() => {});
    }
  }
  window.addEventListener("veil:remote-roll", event => {
    if (window.veilDiceEngine && typeof window.veilDiceEngine.showCallout === 'function') {
      window.veilDiceEngine.showCallout(event.detail);
    }
  });
  setupSessionPersistence().catch(error => notify(error.message, 'error'));
  window.addEventListener('veil:cloud-fallback', () => notify('No se pudo guardar en la nube: el cambio queda SOLO en este navegador. Revisa tu conexión o las reglas de Firebase.', 'error'));
});

// --- Clocks Tab Pane ---
function renderClocksSidebarPane(paneEl, clocksManager) {
  function update() {
    const state = store.getState();
    const isKeeper = state.userRole === 'keeper';
    // This scene's clocks; the Keeper also sees, apart, those of the other scenes (v2.62.3).
    const visibleClocks = state.clocks.filter(c => (isKeeper || !c.isKeeperOnly) && clockOnScene(c, state.activeMapId));
    const otherClocks = isKeeper ? state.clocks.filter(c => !clockOnScene(c, state.activeMapId)) : [];

    paneEl.innerHTML = sanitizeHTML(`
      <div class="clocks-sidebar-content">
        <div class="sidebar-header-row">
          <span class="sidebar-title">MISSION CLOCKS (${visibleClocks.length})</span>
          ${isKeeper ? `
            <button class="hud-btn hud-btn-xs hud-btn-primary" id="deploy_new_clock_btn">+ DEPLOY CLOCK</button>
          ` : ''}
        </div>

        <p class="modal-intro" style="margin: 8px 0;">
          Drag any clock freely. Use arrow keys for precise movement. Expand it to adjust progress.
        </p>

        <button class="hud-btn clock-arrange-btn" id="arrange_clocks_btn">ARRANGE ON MAP</button>
        <div class="scene-cards-list">
          ${[...visibleClocks, ...otherClocks].map((c, i) => `
            ${i === visibleClocks.length && otherClocks.length ? `<h5 class="clock-other-scenes">EN OTRAS ESCENAS · ${otherClocks.length}</h5>` : ''}
            <div class="log-card glass-panel ${i >= visibleClocks.length ? 'clock-elsewhere' : ''}" style="border-left: 3px solid ${c.isKeeperOnly ? 'var(--purple-void)' : 'var(--cyan-pearl)'};">
              <div class="log-card-header">
                <span style="font-weight: 700; color: #fff;">${c.title}</span>
                ${isKeeper ? `
                  <button class="clock-badge-btn ${c.isKeeperOnly ? 'clock-badge-keeper' : 'clock-badge-shared'} clock-sidebar-toggle-vis" data-id="${c.id}" title="Click to Toggle GM Private vs Shared">
                    ${c.isKeeperOnly ? '🔒 PRIVATE' : '📡 SHARED'}
                  </button>
                ` : `
                  <span class="clock-badge-shared">SHARED</span>
                `}
              </div>
              ${isKeeper ? `<div class="clock-scenes-line"><span>📍 ${escapeHTML(clockScenesLabel(c, state.maps))}</span><button class="hud-btn hud-btn-xs clock-sidebar-scenes" data-id="${c.id}">Escenas</button></div>` : ''}
              <div style="display: flex; justify-content: space-between; width: 100%; align-items: center; margin-top: 6px;">
                <span style="font-family: var(--font-display); font-size: 14px; font-weight: 700;">${c.filled} / ${c.segments} SEGMENTS</span>
                ${isKeeper ? `
                  <div style="display: flex; gap: 4px;">
                    <button class="hud-btn hud-btn-xs clock-sidebar-step-up" data-id="${c.id}">+1</button>
                    <button class="hud-btn hud-btn-xs hud-btn-danger clock-sidebar-del" data-id="${c.id}">✕</button>
                  </div>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `);

    paneEl.querySelector('#arrange_clocks_btn').onclick = () => clocksManager.arrangeClocks();
    if (isKeeper) {
      const deployBtn = paneEl.querySelector('#deploy_new_clock_btn');
      if (deployBtn) {
        deployBtn.onclick = () => clocksManager.openCreateModal();
      }

      paneEl.querySelectorAll('.clock-sidebar-toggle-vis').forEach(btn => {
        btn.onclick = () => {
          const clock = store.getState().clocks.find(c => c.id === btn.dataset.id);
          if (clock) {
            const newPrivate = !clock.isKeeperOnly;
            store.updateClock(btn.dataset.id, { isKeeperOnly: newPrivate });
            network.broadcast({ type: 'CLOCK_UPDATE', clockId: btn.dataset.id, partial: { isKeeperOnly: newPrivate } });
            audio.playClockTick();
          }
        };
      });

      paneEl.querySelectorAll('.clock-sidebar-scenes').forEach(btn => { btn.onclick = () => openClockScenes(btn.dataset.id); });

      paneEl.querySelectorAll('.clock-sidebar-step-up').forEach(btn => {
        btn.onclick = () => {
          store.advanceClock(btn.dataset.id, 1);
          audio.playClockTick();
        };
      });

      paneEl.querySelectorAll('.clock-sidebar-del').forEach(btn => {
        btn.onclick = async () => {
          if (await confirmAction('Delete this progress clock?')) {
            store.deleteClock(btn.dataset.id);
          }
        };
      });
    }
  }

  update();
  store.subscribe((state, keys) => {
    if (keys.includes('clocks') || keys.includes('userRole') || keys.includes('activeMapId') || keys.includes('maps')) {
      update();
    }
  });
}

// --- Header Events ---
function setupHeaderEvents() {
  const sceneSelect = document.getElementById('quick_scene_select');
  const roleKeeperBtn = document.getElementById('role_keeper_btn');
  const rolePlayerBtn = document.getElementById('role_player_btn');
  const netBtn = document.getElementById('network_modal_btn');
  const audioBtn = document.getElementById('audio_toggle_btn');

  // Populate Scenes dropdown
  function updateScenesList() {
    const state = store.getState();
    sceneSelect.innerHTML = sanitizeHTML(state.maps.map(m => `
      <option value="${m.id}" ${m.id === state.activeMapId ? 'selected' : ''}>
        SCENE: ${m.name}
      </option>
    `).join(''));
  }
  updateScenesList();

  sceneSelect.onchange = (e) => {
    const id = e.target.value;
    store.switchScene(id);
    network.broadcast({ type: 'MAP_CHANGE', mapId: id });
  };

  store.subscribe((state, keys) => {
    if (keys.includes('maps') || keys.includes('activeMapId')) {
      updateScenesList();
    }
  });

  // Role toggle
  roleKeeperBtn.onclick = () => {
    if(store.sessionRole==='player'){notify('Only the host can use Keeper controls.');return;}
    roleKeeperBtn.classList.add('active');
    rolePlayerBtn.classList.remove('active');
    store.update({ userRole: 'keeper', gmVision: true });
    updateKeeperUIVisibility(true);
  };

  const previewPlayer = () => {
    rolePlayerBtn.classList.add('active');
    roleKeeperBtn.classList.remove('active');
    store.update({ userRole: 'player', gmVision: false, activeTool: 'select', activeLayer: 'tokens', ...(store.sessionRole !== 'player' ? { claimedTokenId: store.state.selectedTokenId || store.state.claimedTokenId } : {}) });
    updateKeeperUIVisibility(false);
  };
  rolePlayerBtn.onclick = () => {
    if (!LOCAL_ONLY && store.sessionRole === 'local') {
      openSessionLobby('', { joinOnly: true, previewPlayer });
    } else {
      previewPlayer();
    }
  };

  // Audio Toggle
  audioBtn.onclick = () => {
    const isMuted = audio.toggleMute();
    audioBtn.textContent = isMuted ? '🔇' : '🔊';
    audioBtn.classList.toggle('hud-btn-danger', isMuted);
  };

  // Multiplayer Modal
  netBtn.onclick = () => openMultiplayerModal();

}

function updateKeeperUIVisibility(isKeeper) {
  document.querySelectorAll('.keeper-only-tool').forEach(el => {
    el.style.display = isKeeper ? 'flex' : 'none';
  });
}

// --- Toolbar Events ---
function setupToolbarEvents() {
  const tools = ['select', 'measure', 'template', 'fx', 'ping', 'wall', 'light', 'fx_emitter', 'water', 'fog_brush', 'draw', 'erase_draw', 'draw_text'];
  const templateFlyout = document.getElementById('template_flyout');
  const fxFlyout = document.getElementById('fx_flyout');
  const waterFlyout = document.getElementById('water_flyout');
  // Fog brush (v2.63.0): mode and radius.
  const fogBrushFlyout = document.getElementById('fog_brush_flyout');
  fogBrushFlyout?.querySelectorAll('[data-fog-brush-mode]').forEach(button => button.onclick = () => {
    store.update({ fogBrushMode: button.dataset.fogBrushMode });
    fogBrushFlyout.querySelectorAll('[data-fog-brush-mode]').forEach(b => b.classList.toggle('active', b === button));
  });
  // The explored veil of this scene (v2.64.0, user request: «en fog of war debería poder definir el
  // % de oscurecimiento de las zonas ya exploradas»): the Keeper sets it for everyone at the table.
  const veil = document.getElementById('fog_veil'), veilValue = document.getElementById('fog_veil_value');
  const showVeil = () => {
    if (!veil) return;
    const value = Math.round((store.getActiveMap()?.fogExploredOpacity ?? store.state.fogExploredOpacity ?? 0.5) * 100);
    if (document.activeElement !== veil) veil.value = value;
    veilValue.textContent = `${value} %`;
  };
  if (veil) {
    veil.oninput = () => { veilValue.textContent = `${veil.value} %`; store.updateActiveMap({ fogExploredOpacity: Number(veil.value) / 100 }); };
    store.subscribe((state, keys) => { if (!Array.isArray(keys) || keys.includes('maps') || keys.includes('activeMapId') || keys.includes('fogExploredOpacity')) showVeil(); });
    showVeil();
  }
  fogBrushFlyout?.querySelectorAll('[data-fog-brush-size]').forEach(button => button.onclick = () => {
    store.update({ fogBrushSize: Number(button.dataset.fogBrushSize) });
    fogBrushFlyout.querySelectorAll('[data-fog-brush-size]').forEach(b => b.classList.toggle('active', b === button));
  });
  const drawingFlyout = document.getElementById('drawing_flyout');
  const drawingColor = document.getElementById('drawing_color');
  drawingColor.onclick = () => openColorPickerPopover(drawingColor, store.state.drawingColor || '#00dfff', color => {
    store.update({ drawingColor: color }); drawingColor.style.backgroundColor = color; drawingColor.querySelector('span').textContent = color;
  });
  drawingFlyout.querySelectorAll('[data-drawing-width]').forEach(button => button.onclick = () => {
    const width = Number(button.dataset.drawingWidth); store.update({ drawingWidth: width });
    drawingFlyout.querySelectorAll('[data-drawing-width]').forEach(b => { const active = Number(b.dataset.drawingWidth) === width; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); });
  });
  drawingFlyout.querySelectorAll('[data-drawing-mode]').forEach(button => button.onclick = () => {
    const mode = button.dataset.drawingMode;
    store.update({ activeTool: mode });
  });
  // The Keeper's own layer (v2.65.6): what is drawn or written there never reaches the players.
  const showDrawingLayer = () => {
    const keeper = store.state.userRole === 'keeper' && store.sessionRole !== 'player';
    const row = document.getElementById('drawing_layer_row');
    if (row) row.hidden = !keeper;
    const layer = keeper ? store.state.drawingLayer || 'table' : 'table';
    drawingFlyout.querySelectorAll('[data-drawing-layer]').forEach(b => { const active = b.dataset.drawingLayer === layer; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); });
  };
  drawingFlyout.querySelectorAll('[data-drawing-layer]').forEach(button => button.onclick = () => {
    const layer = button.dataset.drawingLayer;
    store.update({ drawingLayer: layer, ...(layer === 'keeper' ? { layerVisibility: { ...store.state.layerVisibility, keeper_notes: true } } : {}) });
  });
  store.subscribe((state, keys) => { if (!Array.isArray(keys) || keys.includes('drawingLayer') || keys.includes('userRole')) showDrawingLayer(); });
  showDrawingLayer();

  tools.forEach(toolName => {
    const btn = document.getElementById(`tool_${toolName}`);
    if (btn) {
      btn.onclick = () => {
        document.querySelectorAll('.left-toolbar .tool-btn').forEach(b => {
          if (b.dataset.tool) b.classList.remove('active');
        });
        btn.classList.add('active');
        store.update({ activeTool: toolName });

        // Show/hide flyouts
        if (templateFlyout) {
          templateFlyout.style.display = toolName === 'template' ? 'flex' : 'none';
        }
        if (fxFlyout) {
          fxFlyout.style.display = toolName === 'fx' ? 'flex' : 'none';
        }
        if (waterFlyout) {
          waterFlyout.style.display = toolName === 'water' ? 'flex' : 'none';
        }
        if (fogBrushFlyout) {
          fogBrushFlyout.style.display = toolName === 'fog_brush' ? 'flex' : 'none';
          if (toolName === 'fog_brush') fogBrushFlyout.style.top = `${Math.max(8, btn.offsetTop - 24)}px`;
        }
      };
    }
  });

  // Grid Scaler & Calibration HUD Toggle Button
  const gridScaleBtn = document.getElementById('tool_grid_scale');
  if (gridScaleBtn) {
    gridScaleBtn.onclick = () => {
      const state = store.getState();
      const isCurrentlyScale = state.activeTool === 'grid_scale';
      const nextTool = isCurrentlyScale ? 'select' : 'grid_scale';
      store.update({ activeTool: nextTool });

      document.querySelectorAll('.left-toolbar .tool-btn').forEach(b => {
        if (b.dataset.tool) b.classList.toggle('active', b.dataset.tool === nextTool);
      });
      gridScaleBtn.classList.toggle('active', nextTool === 'grid_scale');

      window.dispatchEvent(new CustomEvent('veil:toggle_grid_scaler', { detail: { force: nextTool === 'grid_scale' } }));
      audio.playClockTick();
    };
  }

  // Template Shape Selector Buttons
  if (templateFlyout) {
    templateFlyout.querySelectorAll('.flyout-btn').forEach(btn => {
      btn.onclick = () => {
        templateFlyout.querySelectorAll('.flyout-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const shape = btn.dataset.shape;
        store.update({ activeTool: 'template', templateShape: shape, activeTemplateType: shape });

        // Activate template tool in toolbar UI
        document.querySelectorAll('.left-toolbar .tool-btn').forEach(b => {
          if (b.dataset.tool) b.classList.toggle('active', b.dataset.tool === 'template');
        });

        // Transform currently active or selected template immediately
        const cv = window.veilCanvas;
        if (cv) {
          if (cv.activeTemplate) {
            cv.activeTemplate.type = shape;
          } else {
            const s = store.getState();
            const tmpl = cv.templates.find(t => t.id === s.selectedTemplateId);
            if (tmpl) {
              tmpl.type = shape;
              cv.activeTemplate = tmpl;
            }
          }
        }
      };
    });
  }

  // FX Type Selector Buttons
  if (fxFlyout) {
    fxFlyout.querySelectorAll('.flyout-btn').forEach(btn => {
      if (btn.id === 'btn_fx_quality') return;
      btn.onclick = () => {
        fxFlyout.querySelectorAll('.flyout-btn').forEach(b => {
          if (b.id !== 'btn_fx_quality') b.classList.remove('active');
        });
        btn.classList.add('active');
        const fxType = btn.dataset.fx;
        store.update({ activeFxType: fxType });
      };
    });

    // FX Performance Quality Toggle (Eco / Balanced / Ultra)
    const fxQualityBtn = document.getElementById('btn_fx_quality');
    if (fxQualityBtn) {
      let currentQuality = store.getState().fxQuality || 'balanced';
      window.veilCanvas?.fx.setQuality(currentQuality);
      fxQualityBtn.textContent = currentQuality === 'eco' ? 'Eco' : currentQuality === 'ultra' ? 'Ultra' : 'Balanced';
      fxQualityBtn.onclick = (e) => {
        e.stopPropagation();
        if (currentQuality === 'balanced') currentQuality = 'eco';
        else if (currentQuality === 'eco') currentQuality = 'ultra';
        else currentQuality = 'balanced';

        window.veilCanvas?.fx.setQuality(currentQuality);
        store.update({ fxQuality: currentQuality });
        const labels = {
          eco: '⚡ Eco (Mínimo Consumo de CPU/GPU)',
          balanced: 'Balanced (Equilibrado)',
          ultra: 'Ultra (Mayor detalle)'
        };
        fxQualityBtn.textContent = currentQuality === 'eco' ? '⚡ Eco' : currentQuality === 'balanced' ? '⚡ Bal' : '⚡ Max';
        fxQualityBtn.title = `Rendimiento de Efectos: ${labels[currentQuality]}`;
        audio.playClockTick();
      };
    }
  }

  initWaterControls();

  // GM Vision Toggle
  const gmVisionBtn = document.getElementById('toggle_gm_vision');
  if (gmVisionBtn) {
    gmVisionBtn.onclick = () => {
      const state = store.getState();
      const newVal = !state.gmVision;
      store.update({ gmVision: newVal });
      gmVisionBtn.classList.toggle('active', newVal);
      gmVisionBtn.title = newVal ? '[Keeper] GM Vision Active (Full Brightness)' : '[Keeper] Player Perspective Active (Dynamic Fog)';
    };
  }

  // «Borrar todo lo descubierto» (v2.64.4): the whole scene undiscovered again, for everyone.
  const fogClearAll = document.getElementById('fog_clear_all');
  if (fogClearAll) fogClearAll.onclick = async () => {
    if (!await confirmAction('¿Borrar todo lo descubierto en esta escena? Vuelve a estar a oscuras para todos los jugadores.')) return;
    store.resetMapFog();
    audio.playClockTick();
  };

  // Grid Toggle
  const gridBtn = document.getElementById('toggle_grid');
  if (gridBtn) {
    gridBtn.onclick = () => {
      const state = store.getState();
      const newVal = !state.showGrid;
      store.update({ showGrid: newVal });
      gridBtn.classList.toggle('active', newVal);
      audio.playClockTick();
    };
  }

  // Snap Controls and Sub-Flyout
  const snapBtn = document.getElementById('toggle_snap');
  const snapFlyout = document.getElementById('snap_flyout');
  const snapToggleGrid = document.getElementById('snap_toggle_grid');
  const snapToggleAnchors = document.getElementById('snap_toggle_anchors');
  const snapToggleObjects = document.getElementById('snap_toggle_objects');

  const updateSnapUI = () => {
    const s = store.getState();
    const hasAny = (s.snapToGrid !== false && s.gridSnap !== false) || s.snapToAnchors !== false || !!s.snapToObjects;
    if (snapBtn) snapBtn.classList.toggle('active', hasAny);
    if (snapToggleGrid) snapToggleGrid.classList.toggle('active', s.snapToGrid !== false && s.gridSnap !== false);
    if (snapToggleAnchors) snapToggleAnchors.classList.toggle('active', s.snapToAnchors !== false);
    if (snapToggleObjects) snapToggleObjects.classList.toggle('active', !!s.snapToObjects);
  };

  if (snapBtn && snapFlyout) {
    snapBtn.onclick = (e) => {
      e.stopPropagation();
      const isVisible = snapFlyout.style.display === 'flex';
      snapFlyout.style.display = isVisible ? 'none' : 'flex';
      updateSnapUI();
    };

    if (snapToggleGrid) {
      snapToggleGrid.onclick = (e) => {
        e.stopPropagation();
        const s = store.getState();
        const cur = s.snapToGrid !== false && s.gridSnap !== false;
        store.update({ snapToGrid: !cur, gridSnap: !cur });
        audio.playClockTick();
        updateSnapUI();
      };
    }

    if (snapToggleAnchors) {
      snapToggleAnchors.onclick = (e) => {
        e.stopPropagation();
        const s = store.getState();
        const cur = s.snapToAnchors !== false;
        store.update({ snapToAnchors: !cur });
        audio.playClockTick();
        updateSnapUI();
      };
    }

    if (snapToggleObjects) {
      snapToggleObjects.onclick = (e) => {
        e.stopPropagation();
        const s = store.getState();
        const cur = !!s.snapToObjects;
        store.update({ snapToObjects: !cur });
        audio.playClockTick();
        updateSnapUI();
      };
    }

    // Close flyout when clicking outside
    document.addEventListener('click', (e) => {
      if (!snapFlyout.contains(e.target) && e.target !== snapBtn) {
        snapFlyout.style.display = 'none';
      }
    });

    updateSnapUI();
  }

  // Reactive toolbar synchronization
  store.subscribe((state, keys) => {
    if (keys.includes('showGrid') && gridBtn) {
      gridBtn.classList.toggle('active', !!state.showGrid);
    }
    if (keys.includes('snapToGrid') || keys.includes('gridSnap') || keys.includes('snapToAnchors') || keys.includes('snapToObjects')) {
      updateSnapUI();
    }
    if (keys.includes('activeTool')) {
      const isDrawing = ['draw', 'erase_draw', 'draw_text'].includes(state.activeTool);
      drawingFlyout.style.display = isDrawing ? 'flex' : 'none';
      document.querySelectorAll('.left-toolbar .tool-btn').forEach(b => {
        if (b.dataset.tool === 'draw') b.classList.toggle('active', isDrawing);
        else if (b.dataset.tool) b.classList.toggle('active', b.dataset.tool === state.activeTool);
      });
      drawingFlyout.querySelectorAll('[data-drawing-mode]').forEach(b => {
        const active = b.dataset.drawingMode === state.activeTool;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      if (gridScaleBtn) gridScaleBtn.classList.toggle('active', state.activeTool === 'grid_scale');
    }
  });

  // Mobile Toolbar Collapse / Expand
  const mobToggle = document.getElementById('toggle_mobile_toolbar');
  const leftToolbar = document.getElementById('main_left_toolbar');
  if (mobToggle && leftToolbar) {
    mobToggle.onclick = (e) => {
      e.stopPropagation();
      leftToolbar.classList.toggle('collapsed');
      mobToggle.classList.toggle('active', leftToolbar.classList.contains('collapsed'));
    };
  }
}

// --- Sidebar Tab Navigation & Tablet/Mobile Drawer ---
function setupSidebarTabNavigation() {
  const tabs = document.querySelectorAll('.tab-nav-btn');
  const panes = {
    dice: document.getElementById('tab_pane_dice'),
    sheet: document.getElementById('tab_pane_sheet'),
    clocks: document.getElementById('tab_pane_clocks'),
    ship: document.getElementById('tab_pane_ship'),
    ares: document.getElementById('tab_pane_ares'),
    roster: document.getElementById('tab_pane_roster'),
    scenes: document.getElementById('tab_pane_scenes'),
    handouts: document.getElementById('tab_pane_handouts'),
    log: document.getElementById('tab_pane_log'),
    chat: document.getElementById('tab_pane_chat')
  };

  const sidebarEl = document.getElementById('main_right_sidebar');
  const sidebarBackdrop = document.getElementById('sidebar_backdrop');
  const sidebarToggleBtn = document.getElementById('btn_toggle_sidebar');
  const sidebarCloseBtn = document.getElementById('sidebar_close_btn');

  const openSidebarDrawer = () => {
    if (sidebarEl) sidebarEl.classList.add('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.remove('hidden');
    if (sidebarToggleBtn) sidebarToggleBtn.classList.add('active');
  };

  const closeSidebarDrawer = () => {
    if (sidebarEl) sidebarEl.classList.remove('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('hidden');
    if (sidebarToggleBtn) sidebarToggleBtn.classList.remove('active');
  };

  if (sidebarToggleBtn) {
    sidebarToggleBtn.onclick = (e) => {
      e.stopPropagation();
      if (sidebarEl && sidebarEl.classList.contains('open')) {
        closeSidebarDrawer();
      } else {
        openSidebarDrawer();
      }
    };
  }

  if (sidebarCloseBtn) {
    sidebarCloseBtn.onclick = (e) => {
      e.stopPropagation();
      closeSidebarDrawer();
    };
  }

  if (sidebarBackdrop) {
    sidebarBackdrop.onclick = () => {
      closeSidebarDrawer();
    };
  }

  window.addEventListener('veil:open_sidebar_tab', (e) => {
    const tabName = e.detail?.tab;
    if (tabName === 'dice' && window.veilDiceDock) { window.veilDiceDock.open(); return; }
    if (tabName) {
      const targetTabBtn = document.querySelector(`.tab-nav-btn[data-tab="${tabName}"]`);
      if (targetTabBtn) targetTabBtn.click();
      if (window.innerWidth <= 1024) {
        openSidebarDrawer();
      }
    }
  });

  tabs.forEach(tab => {
    tab.onclick = () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const targetKey = tab.dataset.tab;
      if (targetKey === 'ship') window.veilMountShip?.();
      if (targetKey === 'ares') window.veilMountAres?.();

      Object.keys(panes).forEach(k => {
        if (panes[k]) {
          panes[k].style.display = k === targetKey ? 'block' : 'none';
        }
      });
    };
  });
}

// --- Keyboard Shortcuts ---
function setupKeyboardShortcuts() {
  window.addEventListener('keydown', (e) => {
    if(e.defaultPrevented || e.target.closest?.('vf-select,.orbital-listbox,.veil-modal-backdrop,[contenteditable="true"]'))return;
    if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'SELECT') {
      return;
    }

    if (entersTableChat(e)) {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent('veil:open_chat', { detail: { recipientId: 'table' } }));
      return;
    }

    const key = e.key.toLowerCase();
    // Undo & Redo Shortcuts (up to 20 steps)
    if ((e.ctrlKey || e.metaKey) && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        undoManager.redo();
      } else {
        undoManager.undo();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && key === 'y') {
      e.preventDefault();
      undoManager.redo();
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // V for a player: the tokens' names on or off on this screen (v2.59.0); for the Keeper it stays «Mover».
    if (key === 'v' && store.getState().userRole !== 'keeper') {
      // A short toast (v2.62.1, user request: «hazlo desaparecer mucho más rápido»), one at a time.
      import('./tokenLayout.js').then(({ toggleNames }) => notify(toggleNames() ? 'Nombres de los tokens ocultos (V para verlos).' : 'Nombres de los tokens visibles.', 'info', { duration: 1200, key: 'names' }));
      return;
    }
    if (key === 'b') store.update({ activeTool: 'draw' });
    if (key === 'd') store.update({ activeTool: 'erase_draw' });
    if (key === 'm' || key === 'v') document.getElementById('tool_select')?.click();
    if (key === 'r') document.getElementById('tool_measure')?.click();
    if (key === 't') document.getElementById('tool_template')?.click();
    if (key === 'x') document.getElementById('tool_fx')?.click();
    if (key === 'p') document.getElementById('tool_ping')?.click();
    if (key === 'w' && store.getState().userRole === 'keeper') document.getElementById('tool_wall')?.click();
    if (key === 'l' && store.getState().userRole === 'keeper') document.getElementById('tool_light')?.click();
    if (key === 'e' && store.getState().userRole === 'keeper') document.getElementById('tool_fx_emitter')?.click();
    if (key === 'u' && store.getState().userRole === 'keeper') document.getElementById('tool_water')?.click();
    if (e.shiftKey && key === 'g' && store.getState().userRole === 'keeper') {
      document.getElementById('tool_grid_scale')?.click();
      return;
    }
    if (e.shiftKey && key === 'f' && store.getState().userRole === 'keeper') {
      document.getElementById('tool_fog_brush')?.click();
      return;
    }
    if (key === 'g') document.getElementById('toggle_grid')?.click();
  });
}

// --- Multiplayer Modal ---
function openMultiplayerModal() { return openSessionLobby(); }
async function setupSessionPersistence() {
  if (LOCAL_ONLY) return;
  if (!LAN_SESSIONS && cloudConfigured) {
    const { initAccount } = await import('./accountUI.js');
    await initAccount();
    const { rooms } = await import('./roomController.js');
    const { account } = await import('./cloudAccount.js');
    const { startGameRecording } = await import('./gameRecord.js');
    startGameRecording({ rooms, store, account });
    import('./keeperInvite.js').then(({ mountKeeperInvite }) => { window.veilKeeperInvite = mountKeeperInvite(rooms); }).catch(() => {});
    let invitation = new URLSearchParams(location.hash.slice(1)).get('roomInvite') || new URLSearchParams(location.search).get('roomInvite');
    // An invitation link is used once: it opens the rooms window and leaves the address, so a
    // later sign-in or token refresh does not open it again.
    // Without an account yet, the code waits in the home screen's «join» box (no window on top
    // of the sign-in); once signed in, the person goes straight into the room.
    const clearInvitation = () => { try { const url = new URL(location.href); url.searchParams.delete('roomInvite'); const hash = new URLSearchParams(url.hash.slice(1)); hash.delete('roomInvite'); url.hash = hash.toString(); history.replaceState(null, '', url); } catch {} };
    const useInvitation = () => {
      if (!account.user) {
        // Without a session the code waits in both boxes; the invited form asks only for a name (V3).
        for (const id of ['vf-join-code-input', 'vf-invite-code']) { const box = document.getElementById(id); if (box) box.value = invitation; }
        document.getElementById('vf-auth-screen')?.setAttribute('data-invited', 'true');
        document.getElementById('vf-invite-name')?.focus();
        return;
      }
      const code = invitation; invitation = '';
      clearInvitation();
      if (window.veilLobby?.joinWithCode) window.veilLobby.joinWithCode(code); else openSessionLobby(code);
    };
    // Back to the room you were in: straight to the table (the home screen is hidden, Cancel
    // brings it back). Only when there is a room to go back to.
    let returning = false;
    const autoReturn = () => {
      if (returning || rooms.room || rooms.entering || !rooms.rememberedRoom?.(account.user?.uid)) return;
      returning = true;
      window.veilLobby?.hideLobby?.();
      import('./connectRetryUI.js').then(({ retryUntilConnected }) => retryUntilConnected(() => rooms.restore(), { label: 'Volviendo a tu sala', onCancel: () => window.veilLobby?.showHubScreen?.() }))
        .catch(error => { notify(error.message, 'error'); window.veilLobby?.showHubScreen?.(); })
        .finally(() => { returning = false; });
    };
    account.subscribe(user => {
      if (!user || rooms.room) return;
      if (invitation) useInvitation(); else autoReturn();
    });
    if (invitation) useInvitation();
    else if (account.user) autoReturn();
    import('./connectRetryUI.js').then(({ mountRoomConnectionBanner }) => import('./roomService.js').then(({ roomOnline }) => mountRoomConnectionBanner(rooms, store, { roomOnline }))).catch(() => {});
    return;
  }
  const searchParams = new URLSearchParams(location.search);
  const joinParam = searchParams.get('join') || searchParams.get('room');
  const hashInvite = new URLSearchParams(location.hash.slice(1)).get('invite');
  const searchInvite = searchParams.get('invite');
  const active = getActiveSession();

  if (joinParam) {
    store.update({ userRole: 'player' });

    let fullCode = joinParam;
    if (joinParam.includes('.')) {
      fullCode = joinParam;
    } else if (hashInvite || searchInvite) {
      fullCode = `${joinParam}.${hashInvite || searchInvite}`;
    }

    const rawRoom = joinParam.split('.')[0].trim().toUpperCase();
    if (active && active.role === 'player' && active.room?.toUpperCase() === rawRoom) {
      notify(`Reconectando automáticamente a la sesión [${rawRoom}]...`);
      network.joinSession(active.room, active.playerName || 'Player', active.invite || active.room)
        .catch(err => {
          console.warn('Seamless auto-join failed, opening lobby:', err);
          openSessionLobby(fullCode, { joinOnly: true });
        });
      return;
    }

    openSessionLobby(fullCode, { joinOnly: true });
    return;
  }

  // Si no hay parámetro de URL pero el usuario estaba en una sesión activa antes de F5
  if (active && active.room) {
    if (active.role === 'host') {
      notify(`Restaurando sesión de Keeper [${active.room}] tras recargar...`);
      network.hostSession(active.room).catch(err => {
        console.warn('Auto-rehost falló:', err);
        clearActiveSession();
      });
    } else if (active.role === 'player') {
      notify(`Reconectando sesión como ${active.playerName} [${active.room}]...`);
      network.joinSession(active.room, active.playerName || 'Player', active.invite || active.room).catch(err => {
        console.warn('Auto-rejoin falló:', err);
        clearActiveSession();
      });
    }
  }
}

// --- Data Export / Import Modal ---

// --- Undo & Redo System (Up to 20 Tactical Steps) ---
function setupUndoRedoEvents() {
  const headerUndoBtn = document.getElementById('header_btn_undo');
  const headerRedoBtn = document.getElementById('header_btn_redo');
  const headerBadge = document.getElementById('header_undo_badge');
  const toolUndoBtn = document.getElementById('tool_undo');
  const toolRedoBtn = document.getElementById('tool_redo');

  const handleUndo = () => {
    undoManager.undo();
  };

  const handleRedo = () => {
    undoManager.redo();
  };

  if (headerUndoBtn) headerUndoBtn.onclick = handleUndo;
  if (headerRedoBtn) headerRedoBtn.onclick = handleRedo;
  if (toolUndoBtn) toolUndoBtn.onclick = handleUndo;
  if (toolRedoBtn) toolRedoBtn.onclick = handleRedo;

  function updateUndoRedoUI(e) {
    const detail = e?.detail || {
      undoCount: undoManager.getUndoCount(),
      redoCount: undoManager.getRedoCount(),
      maxSteps: undoManager.maxSteps,
      canUndo: undoManager.canUndo(),
      canRedo: undoManager.canRedo(),
      lastUndoDesc: undoManager.getLastUndoDescription()
    };

    const undoCount = detail.undoCount;
    const redoCount = detail.redoCount;
    const canUndo = detail.canUndo;
    const canRedo = detail.canRedo;
    const max = detail.maxSteps || 20;

    const undoTitle = canUndo
      ? `Deshacer: ${detail.lastUndoDesc || 'Acción táctica'} [Ctrl+Z] (${undoCount}/${max})`
      : `Deshacer [Ctrl+Z] (0/${max})`;

    const redoTitle = canRedo
      ? `Rehacer: ${detail.lastRedoDesc || 'Acción táctica'} [Ctrl+Y / Ctrl+Shift+Z] (${redoCount})`
      : `Rehacer [Ctrl+Y / Ctrl+Shift+Z]`;

    if (headerUndoBtn) {
      headerUndoBtn.disabled = !canUndo;
      headerUndoBtn.title = undoTitle;
      headerUndoBtn.classList.toggle('has-undo-actions', canUndo);
    }

    if (headerBadge) {
      headerBadge.textContent = `${undoCount}/${max}`;
      headerBadge.classList.toggle('active', canUndo);
    }

    if (headerRedoBtn) {
      headerRedoBtn.disabled = !canRedo;
      headerRedoBtn.title = redoTitle;
      headerRedoBtn.style.display = canRedo ? 'inline-flex' : 'none';
    }

    if (toolUndoBtn) {
      toolUndoBtn.disabled = !canUndo;
      toolUndoBtn.title = undoTitle;
      toolUndoBtn.classList.toggle('disabled', !canUndo);
    }

    if (toolRedoBtn) {
      toolRedoBtn.disabled = !canRedo;
      toolRedoBtn.title = redoTitle;
      toolRedoBtn.style.display = canRedo ? 'inline-flex' : 'none';
      toolRedoBtn.classList.toggle('disabled', !canRedo);
    }
  }

  window.addEventListener('veil:undo_stack_changed', updateUndoRedoUI);
  updateUndoRedoUI();

  // Periodic Campaign Backup Reminder for Testers (Alpha protection)
  setTimeout(() => {
    checkBackupReminder();
    setInterval(checkBackupReminder, 20 * 60 * 1000);
  }, 15 * 60 * 1000);
}

// --- Veilfarers Integration (3D Dice, Player HUD Drawer & Keeper HUD Console) ---
let veilfarersAppInitialized = false;
function setupVeilfarersIntegration() {
  if (veilfarersAppInitialized) return;
  veilfarersAppInitialized = true;
  // Initialize the Lobby Suite (Auth + Character Vault + Room Gateway)
  try {
    initVeilfarersApp({
      onEnterRoom: ({ roomId, currentUser, activeCharId }) => {
        console.log(`Sesión iniciada en sala ${roomId} como ${currentUser.role}`);
        store.update({
          persistentRoomId: roomId,
          userRole: currentUser.role,
          claimedTokenId: activeCharId
        });
      }
    });
  } catch (err) {
    console.warn('[Veilfarers VTT] Error al inicializar Lobby Gateway:', err);
  }

  let initializedKey = '';
  const checkAndInit = async () => {
    const s = store.getState();
    const roomId = s.persistentRoomId || s.roomCode;
    if (!s.isConnected || !roomId) return;
    const isKeeper = s.userRole === 'keeper';
    const role = isKeeper ? 'keeper' : 'player';
    const charId = isKeeper ? null : (s.claimedTokenId || s.selectedTokenId || null);
    const key = `${roomId}_${role}_${charId || 'none'}`;
    if (key === initializedKey) return;
    initializedKey = key;

    try {
      const { initVeilfarersVTTModules } = await import('./vtt-integration/vttIntegrationInit.js');
      const { account } = await import('./cloudAccount.js');
      const accountUser = account.user;
      await initVeilfarersVTTModules({
        roomId,
        currentUser: {
          uid: accountUser?.uid || accountUser?.id || s.userName || 'user_' + Date.now(),
          displayName: accountUser?.displayName || accountUser?.name || s.userName || 'Viajero',
          role
        },
        activeCharId: charId
      });
    } catch (err) {
      console.warn('[Veilfarers VTT] Error al inicializar módulos de integración:', err);
    }
  };

  store.subscribe((state, keys) => {
    if (keys.includes('isConnected') || keys.includes('roomCode') || keys.includes('persistentRoomId') || keys.includes('userRole') || keys.includes('claimedTokenId')) {
      checkAndInit();
    }
  });

  checkAndInit();
}

