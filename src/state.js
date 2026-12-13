// src/state.js
// Centralized reactive state store for VeilVTT with Layers, Water, Handouts, and Sleeping Moves

import { activeCampaignId, readCampaign, writeCampaign, selectCampaign, newId, listCampaigns } from './persistence.js';
import { actorPortrait } from './tokenAvatars.js';
import { createActor, replaceActorSheet } from './actors.js';
import { controlsToken, assignControls, movePartyToScene } from './tokenPermissions.js';
import { upgradeFleet } from './naval/migrateHull.js';
import { CAMPAIGN_KEYS, validateCampaign } from './validation.js';
import { confirmAction, notify } from './ui.js';
import { combatTransition, lifeStage, roundKey, keeperSpotlightPrice, KEEPER_SPOTLIGHT_WHY, runRoundHooks } from './combatState.js';
import { roundComplete, advanceRoundState, touchedPatch } from './roundTracker.js';
import { isPartyToken } from './tokenPermissions.js';
import { waterGeometry } from './waterGeometry.js';

import { INITIAL_MAPS, INITIAL_TOKENS, INITIAL_CLOCKS, INITIAL_HANDOUTS } from './defaultData.js';

class StateStore {
  constructor() {
    this.listeners = new Set();
    this.undoManager = null;
    this._skipNextUndoSnapshot = false;

    // Initial Fear: 1d4 + 2 (Rolls at session start)
    const initialFear = Math.floor(Math.random() * 4) + 1 + 2;

    this.state = {
      // Game Data
      campaignId: activeCampaignId(),
      saveStatus: 'loading',
      campaignName: 'USC Vagrant Star // Frontier Expedition',
      optionalEfforts:false,
      fear: initialFear, // 0 to 12
      fearMax: 12,
      activeMapId: 'map_bridge_01',
      maps: structuredClone(INITIAL_MAPS),
      tokens: structuredClone(INITIAL_TOKENS),
      clocks: structuredClone(INITIAL_CLOCKS),
      handouts: structuredClone(INITIAL_HANDOUTS),
      activeTransmission: null, // Broadcasted handout currently popped up
      logs: [],
      chatMessages: [],
      keeperPortrait: '',
      arcs: [
        {
          id: 'arc_main',
          name: 'Arco 1: La Deriva // Vagrant Star',
          description: 'Campaña principal e investigaciones del núcleo cuántico.',
          sceneIds: INITIAL_MAPS.map(m => m.id),
          tokenIds: INITIAL_TOKENS.map(t => t.id),
          images: []
        }
      ],

      // Layers System
      // 'map' | 'water' | 'walls_lights' | 'tokens' | 'overlay'
      activeLayer: 'tokens',
      layerVisibility: {
        map: true,
        water: true,
        walls_lights: true,
        tokens: true,
        overlay: true,
        keeper_notes: true
      },
      layerLocked: {
        map: true,
        water: false,
        walls_lights: false,
        tokens: false,
        overlay: false,
        keeper_notes: false
      },
      // Where the drawing tool writes: 'table' (everyone) or 'keeper' (the Keeper's notes, v2.65.6).
      drawingLayer: 'table',

      // Client / User context
      userRole: 'keeper', // 'keeper' or 'player'
      userName: 'Keeper',
      isObserver: false,
      claimedTokenId: 'tok_harker',
      selectedTokenId: 'tok_harker',
      selectedWallId: null,
      selectedLightId: null,
      selectedSwitchId: null,
      selectedWaterId: null,
      selectedEffectId: null,
      selectedTemplateId: null,

      // UI / Interaction
      activeTool: 'select', // 'select', 'measure', 'template', 'wall', 'light', 'water', 'fog_brush', 'fx', 'ping'
      waterDrawMode: 'box',
      waterKind: 'water', // V3: the Clima tool draws water or lava zones
      fogBrushMode: 'hide', fogBrushSize: 2, // v2.63.0: the Keeper's fog brush (darken or explore, radius in squares)
      activeFxType: 'lightning', // 'lightning', 'sparkle', 'explosion', 'radiant', 'void_rift', 'emp'
      templateShape: 'circle', // 'circle', 'cone', 'line', 'box'
      templateRadius: 4, // grid units
      gmVision: true, // If true, Keeper sees all without fog/darkness
      fogOfWar: true, // If true, unexplored areas are completely dark, explored areas out of vision are shrouded
      rest: null, // V3: a Short/Long Rest in progress pauses the table (rest.js)
      fogExploredOpacity: 0.50, // Darkness opacity for explored areas out of vision (50% default, adjustable)
      targetTokenId: null, // Selected target token for combat targeting & tactical LOS
      showGrid: true,
      gridSnap: true,
      snapToGrid: true,
      snapToAnchors: true,
      snapToObjects: true,
      showRain: false,
      audioMuted: false,

      // Multiplayer
      isHosting: false,
      isConnected: false,
      roomCode: '',
      connectedPeers: [],
      players: [],

      // Starship State (Veilfarers Chapter 17 Naval Combat)
      starship: {
        name: 'USC Vagrant Star',
        hullClass: 'Light Freighter (Tier 2)',
        tier: 2,
        hull: 13,
        maxHull: 13, hullRevision: 2,
        major: 5, severe: 10,
        evasion: 14,
        mountRating: 2,
        heat: 0,
        heatCap: 10,
        systems: { 'Primary Drive':3, 'FTL Drive':3, 'Sensor Array':3, 'Comms Array':3, 'Life Support':3, 'Weapons':3 },
        firedThisRound:false,
        visible:false,
        heatCheckPending:false,
        rangeBand: 'Engagement', // 'Adjacent' | 'Engagement' | 'Standard' | 'Long' | 'Extreme'
        pearls: 3,
        shieldArcs: {
          fore: 4,
          aft: 4,
          port: 4,
          starboard: 4,
          maxPerArc: 4
        },
        // Starship Sheet fields. The Vagrant Star is the Corebook's worked example (ch. 17):
        // Base Evasion 12, Light Plasma and Light Slug Cannon.
        evasionBase: 12,
        driveMode: 'Cruise',
        weapons: [
          { name: 'Light Plasma', arc: '', range: 'Engagement', damage: '2d10', tags: 'Energy, Plasma' },
          { name: 'Light Slug Cannon', arc: '', range: 'Standard', damage: '2d8', tags: 'Kinetic' }
        ]
      }
    };

    // Load persisted state if exists
    this.sessionRole = 'local';
    this.remoteApplying = false;
    this.saveQueue = Promise.resolve();
    this.initialCampaign = this.serializeCampaign();
    this.ready = this.loadFromStorage();
  }

  getState() {
    return this.state;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(changedKeys = []) {
    if (changedKeys.some(k=>CAMPAIGN_KEYS.includes(k))) this.saveToStorage();
    for (const listener of this.listeners) {
      listener(this.state, changedKeys);
    }
  }

  update(partialState) {
    if (this.sessionBusy) return false;
    let roundOpened = null;
    if (this.sessionRole === 'player' && !this.remoteApplying) {
      if (Object.keys(partialState).some(k=>CAMPAIGN_KEYS.includes(k))) return false;
      if (partialState.userRole === 'keeper') return false;
    }
    if (partialState.tokens && !this.undoManager?.isRestoring && !partialState.campaignId && !partialState.activeMapId && !this.remoteApplying && this.sessionRole !== 'player') {
      const previous = new Map(this.state.tokens.map(t => [t.id, t]));
      let map = this.getActiveMap();
      // The round tracker (v2.68.0): the Keeper touching an adversary brings it into the round, and
      // the first Spotlight taken after everybody has acted opens the next round by itself.
      if (map) {
        partialState = { ...partialState, tokens: partialState.tokens.map(t => { const patch = touchedPatch(previous.get(t.id), t, map); return patch ? { ...t, ...patch } : t; }) };
        const opener = partialState.tokens.find(t => t.mapId === map.id && t.hasSpotlight && !previous.get(t.id)?.hasSpotlight);
        if (opener && roundComplete(map, this.state.tokens)) {
          const next = advanceRoundState(map, partialState.maps || this.state.maps, partialState.tokens, opener.id);
          partialState = { ...partialState, maps: next.maps, tokens: next.tokens };
          map = next.maps.find(m => m.id === map.id);
          roundOpened = { round: next.round, name: map.name };
        }
      }
      partialState = { ...partialState, tokens: partialState.tokens.map(t => combatTransition(previous.get(t.id), t, map)) };
      // Who took the Spotlight last on this scene: a character's next Spotlight is the next time it
      // takes it after somebody else (effect clocks such as Rapid Regeneration advance then).
      const gained = map && partialState.tokens.find(t => t.mapId === map.id && t.hasSpotlight && !previous.get(t.id)?.hasSpotlight);
      if (gained && map.lastSpotlightId !== gained.id) partialState.maps = (partialState.maps || this.state.maps).map(m => m.id === map.id ? { ...m, lastSpotlightId: gained.id } : m);
      // A player character taking the Spotlight closes the Keeper's block and any free handoff.
      if (gained && isPartyToken(gained)) {
        const live = (partialState.maps || this.state.maps).find(m => m.id === map.id);
        if (live?.keeperBlock || live?.keeperFree) partialState.maps = (partialState.maps || this.state.maps).map(m => m.id === map.id ? { ...m, keeperBlock: null, keeperFree: false } : m);
      }
    }
    Object.assign(this.state, partialState);
    this.notify(Object.keys(partialState));
    if (roundOpened) {
      this.addLog({ sender: 'Keeper', type: 'ROUND', title: `Ronda ${roundOpened.round}`, details: `${roundOpened.name} · todos habían actuado` });
      runRoundHooks(this, roundOpened.round);
    }
  }

  _beforeTacticalMutation(description, groupKey = null) {
    if (this._skipNextUndoSnapshot) {
      this._skipNextUndoSnapshot = false;
      return;
    }
    if (this.undoManager && !this.undoManager.isRestoring) {
      this.undoManager.pushCurrentState(description, groupKey);
    }
  }

  validateSelections() {
    const map = this.getActiveMap();
    if (this.state.selectedDrawingId && !(map?.drawings || []).some(d => d.id === this.state.selectedDrawingId)) this.state.selectedDrawingId = null;
    if (this.state.selectedTokenId && !this.state.tokens.some(t => t.id === this.state.selectedTokenId)) {
      this.state.selectedTokenId = null;
    }
    if (map) {
      if (this.state.selectedWallId && !(map.walls || []).some(w => w.id === this.state.selectedWallId)) {
        this.state.selectedWallId = null;
      }
      if (this.state.selectedLightId && !(map.lights || []).some(l => l.id === this.state.selectedLightId)) {
        this.state.selectedLightId = null;
      }
      if (this.state.selectedWaterId && !(map.waterZones || []).some(w => w.id === this.state.selectedWaterId)) {
        this.state.selectedWaterId = null;
      }
      if (this.state.selectedEffectId && !(map.effects || []).some(e => e.id === this.state.selectedEffectId)) {
        this.state.selectedEffectId = null;
      }
    }
  }

  getActiveMap() {
    return this.state.maps.find(m => m.id === this.state.activeMapId) || this.state.maps[0];
  }

  getTokensForActiveMap() {
    const isPlayer = this.state.userRole === 'player';
    return this.state.tokens.filter(t => {
      if (t.inReserve || t.mapId === 'reserve' || t.mapId !== this.state.activeMapId) return false;
      if (isPlayer && t.hidden) return false;
      return true;
    });
  }

  getReserveTokens() {
    return this.state.tokens.filter(t => t.inReserve || t.mapId === 'reserve');
  }

  getSelectedToken() {
    return this.state.tokens.find(t => t.id === this.state.selectedTokenId) || null;
  }

  // --- Layer Management ---
  setActiveLayer(layerName) {
    this.update({
      activeLayer: layerName,
      // Deselect elements on other layers
      selectedWallId: layerName === 'walls_lights' ? this.state.selectedWallId : null,
      selectedLightId: layerName === 'walls_lights' ? this.state.selectedLightId : null,
      selectedWaterId: layerName === 'water' ? this.state.selectedWaterId : null,
      selectedTokenId: layerName === 'tokens' ? this.state.selectedTokenId : null
    });
  }

  toggleLayerVisibility(layerName) {
    const layerVisibility = { ...this.state.layerVisibility, [layerName]: this.state.layerVisibility[layerName] === false };
    this.update({ layerVisibility });
  }

  toggleLayerLock(layerName) {
    const layerLocked = { ...this.state.layerLocked, [layerName]: !this.state.layerLocked[layerName] };
    this.update({ layerLocked });
  }

  // --- Fear Management ---
  setFear(newVal) {
    this._beforeTacticalMutation('Ajustar Miedo / Fear', 'fear_change');
    const clamped = Math.max(0, Math.min(12, Number.isFinite(newVal) ? Math.round(newVal) : this.state.fear));
    this.update({ fear: clamped });
  }

  addFear(delta = 1) {
    this._beforeTacticalMutation(delta > 0 ? 'Aumentar Miedo' : 'Reducir Miedo', 'fear_change');
    this.setFear(this.state.fear + delta);
  }

  spendFear(amount, moveName = 'Keeper Move') {
    this._beforeTacticalMutation('Gasto de Miedo: ' + moveName);
    if (this.state.fear >= amount) {
      this.setFear(this.state.fear - amount);
      this.addLog({
        sender: 'Keeper',
        type: 'KEEPER_MOVE',
        title: `SPENT ${amount} FEAR: ${moveName}`,
        details: `Keeper pool reduced to ${this.state.fear} / 12`
      });
      return true;
    }
    return false;
  }

  resetFearSession() {
    this._beforeTacticalMutation('Reiniciar Miedo de Sesión');
    const rolled = Math.floor(Math.random() * 4) + 1 + 2;
    this.setFear(rolled);
    this.addLog({
      sender: 'Keeper',
      type: 'SESSION_START',
      title: 'SESSION RESET: FEAR ENGINE INITIALIZED',
      details: `Rolled 1d4 + 2 -> Fear initialized to ${rolled} / 12 tokens.`
    });
  }

  // --- Clocks Management ---
  addClock(clockData) {
    this._beforeTacticalMutation('Añadir Reloj de Misión');
    const newClock = {
      id: 'clock_' + Date.now(),
      title: clockData.title || 'New Mission Clock',
      segments: clockData.segments || 6,
      filled: 0,
      category: clockData.category || 'danger',
      isKeeperOnly: clockData.isKeeperOnly ?? false,
      // Its scenes (v2.62.3): the active one unless said otherwise; null = every scene.
      ...(clockData.mapIds === null ? {} : { mapIds: Array.isArray(clockData.mapIds) ? [...clockData.mapIds] : [this.state.activeMapId] }),
      posX: 80,
      posY: 100 + (this.state.clocks.length * 80),
      collapsed: false
    };
    this.update({ clocks: [...this.state.clocks, newClock] });
    return newClock;
  }

  updateClock(clockId, partial) {
    this._beforeTacticalMutation('Modificar Reloj', 'clock_' + clockId);
    const clocks = this.state.clocks.map(c => {
      if (c.id === clockId) {
        return { ...c, ...partial };
      }
      return c;
    });
    this.update({ clocks });
  }

  advanceClock(clockId, delta = 1) {
    this._beforeTacticalMutation('Avanzar Reloj', 'clock_' + clockId);
    const clock = this.state.clocks.find(c => c.id === clockId);
    if (!clock) return;
    const newFilled = Math.max(0, Math.min(clock.segments, clock.filled + delta));
    this.updateClock(clockId, { filled: newFilled });

    if (newFilled === clock.segments) {
      this.addLog({
        sender: 'System',
        type: 'CLOCK_COMPLETED',
        title: `CLOCK COMPLETED: [${clock.title.toUpperCase()}]`,
        details: `All ${clock.segments} segments filled! Trigger event is now imminent!`
      });
    }
  }

  deleteClock(clockId) {
    this._beforeTacticalMutation('Eliminar Reloj');
    this.update({ clocks: this.state.clocks.filter(c => c.id !== clockId) });
  }

  // --- Token Management ---
  canEditToken(tokenId) {
    const token = this.state.tokens.find(t => t.id === tokenId);
    if (!token) return false;
    if (this.sessionRole !== 'player' && this.state.userRole === 'keeper') return true;
    if (token.hidden) return false;
    if (this.sessionRole === 'player') return !!this.state.isConnected && controlsToken(token, this.memberId || this.peerId);
    // Local Player view previews the claimed character, not every PC on the map.
    return token.id === this.state.claimedTokenId || controlsToken(token, this.memberId || this.peerId);
  }
  getControlledTokens() { return this.getTokensForActiveMap().filter(token => this.canEditToken(token.id)); }

  setTokenSpotlight(tokenId, active = true) {
    return this.updateToken(tokenId, { hasSpotlight: Boolean(active) });
  }

  updateToken(tokenId, partial) {
    if (this.sessionBusy) return false;
    if (this.state.userRole === 'player' && !this.tableActing && !this.remoteApplying && ('x' in partial || 'y' in partial)) {
      const actor = this.state.tokens.find(t => t.id === tokenId);
      if (lifeStage(actor) && (('x' in partial && partial.x !== actor.x) || ('y' in partial && partial.y !== actor.y))) return false;
    }
    if (!this.remoteApplying && !this.tableActing && this.state.userRole === 'player' && !this.canEditToken(tokenId)) return false;
    if (this.sessionRole === 'player' && !this.remoteApplying) {
      // A rest pauses the table: the Keeper would refuse the change anyway.
      if (this.state.rest) return false;
      if (this.canEditToken(tokenId)) return this.sendTokenPatch?.(tokenId, partial);
      return false;
    }
    const target = this.state.tokens.find(t => t.id === tokenId);
    if (!target) return false;
    if (['avatarUrl', 'species', 'name', 'pronouns', 'gender', 'tokenArchetype', 'characterClass', 'roleTag', 'actorType'].some(key => key in partial)) {
      partial = { ...partial, avatarUrl: actorPortrait({ ...target, ...partial }) };
    }
    const setsSpotlight = 'hasSpotlight' in partial || partial.spotlight?.enabled != null;
    const turningOnSpotlight = setsSpotlight && Boolean(partial.hasSpotlight ?? partial.spotlight.enabled);
    if (setsSpotlight) {
      partial = { ...partial, hasSpotlight: turningOnSpotlight, spotlight: {
        ...(target.spotlight || { radius: 140, color: '#fbbf24', intensity: 0.85 }), ...partial.spotlight, enabled: turningOnSpotlight
      } };
    }
    const adversary = (target.actorType === 'adversary' || target.isPlayer === false) && target.actorType !== 'drone';
    let keeperMaps = null;
    if (!this.remoteApplying && turningOnSpotlight && !target.hasSpotlight && !target.spotlight?.enabled && adversary) {
      // The Keeper's Spotlight (Corebook 12.7): free after a player's failed or Fear roll, inside the
      // Keeper's current block or to close the round's sweep; 1 Fear otherwise (HANDOVER §12).
      const map = this.getActiveMap(), price = keeperSpotlightPrice(map, this.state.tokens);
      if (price.fear && (this.state.fear ?? 0) < 1) {
        notify('Se requiere 1 Fear para tomar el Spotlight del Keeper (es gratis tras un fallo o una tirada con Fear de un jugador).', 'error');
        return false;
      }
      if (price.fear) this.spendFear(1, 'Spotlight del Keeper: ' + target.name);
      else if (price.why !== 'block') this.addLog({ sender: 'Keeper', type: 'SPOTLIGHT', title: 'Spotlight del Keeper', details: `${target.name}: ${KEEPER_SPOTLIGHT_WHY[price.why]}.` });
      if (map) keeperMaps = this.state.maps.map(m => m.id === map.id ? { ...m, keeperBlock: roundKey(map), keeperRound: roundKey(map), keeperFree: false } : m);
    }
    this._beforeTacticalMutation('Modificar Operativo', 'tok_' + tokenId);
    // The Keeper's own hand (v2.60.0, user decision): HP for a character in any state. Not a game
    // action (tableActing) nor a player's change arriving (remoteApplying).
    const keeperHand = this.sessionRole !== 'player' && this.state.userRole === 'keeper' && !this.tableActing && !this.remoteApplying;
    const tokens = this.state.tokens.map(t => {
      if (t.id === tokenId) {
        return { ...t, ...partial, ...(keeperHand ? { keeperOverride: true } : {}) };
      }
      if (turningOnSpotlight && (t.hasSpotlight || t.spotlight?.enabled)) {
        return { ...t, hasSpotlight: false, spotlight: { ...(t.spotlight || {}), enabled: false } };
      }
      return t;
    });
    this.update(keeperMaps ? { tokens, maps: keeperMaps } : { tokens });
    return true;
  }

  addToken(tokenData) {
    if (this.sessionRole === 'player' || this.sessionBusy) return null;
    const token = createActor(tokenData, this.state.activeMapId);
    this._beforeTacticalMutation('Crear actor: ' + token.name);
    this.update({ tokens: [...this.state.tokens, token] });
    return token;
  }

  importActors(entries) {
    if (this.sessionRole === 'player' || this.sessionBusy) throw new Error('Only the Keeper can import directly.');
    // Validate the whole batch before a single live mutation or undo snapshot.
    let tokens = structuredClone(this.state.tokens);
    const seen = new Set();
    let selectedTokenId;
    for (const entry of entries) {
      if (entry.updateId) {
        if (seen.has(entry.updateId)) throw new Error('Dos archivos intentan actualizar el mismo personaje.');
        seen.add(entry.updateId);
        const index = tokens.findIndex(t => t.id === entry.updateId);
        if (index < 0) throw new Error('El personaje que se iba a actualizar ya no existe.');
        tokens[index] = replaceActorSheet(tokens[index], entry.token);
        selectedTokenId = entry.updateId;
      } else {
        const token = createActor(entry.token, this.state.activeMapId);
        tokens.push(token); selectedTokenId = token.id;
      }
    }
    validateCampaign({ ...this.serializeCampaign(), tokens });
    this._beforeTacticalMutation('Importar personajes');
    this.update({ tokens, selectedTokenId });
    return entries.length;
  }

  deleteToken(tokenId) {
    this._beforeTacticalMutation('Eliminar Operativo');
    this.update({
      tokens: this.state.tokens.filter(t => t.id !== tokenId),
      selectedTokenId: this.state.selectedTokenId === tokenId ? null : this.state.selectedTokenId
    });
  }

  sendTokenToReserve(tokenId) {
    const token = this.state.tokens.find(t => t.id === tokenId);
    if (!token) return false;
    this._beforeTacticalMutation(`Retirar a reserva: ${token.name}`);
    const lastMapId = token.mapId && token.mapId !== 'reserve' ? token.mapId : (token.lastMapId || this.state.activeMapId);
    const tokens = this.state.tokens.map(t => {
      if (t.id === tokenId) {
        return { ...t, mapId: 'reserve', inReserve: true, lastMapId };
      }
      return t;
    });
    this.update({
      tokens,
      selectedTokenId: this.state.selectedTokenId === tokenId ? null : this.state.selectedTokenId
    });
    return true;
  }

  deployTokenFromReserve(tokenId, x = null, y = null) {
    const token = this.state.tokens.find(t => t.id === tokenId);
    if (!token) return false;
    this._beforeTacticalMutation(`Desplegar desde reserva: ${token.name}`);

    let targetX = x;
    let targetY = y;
    if (targetX === null || targetY === null) {
      if (typeof window !== 'undefined' && window.veilCanvas) {
        const cv = window.veilCanvas;
        const center = cv.screenToWorld ? cv.screenToWorld(cv.displayWidth / 2, cv.displayHeight / 2) : { x: 600, y: 400 };
        targetX = Math.round(center.x);
        targetY = Math.round(center.y);
      } else {
        const map = this.getActiveMap();
        targetX = map ? Math.round((map.width || 2000) / 2) : 600;
        targetY = map ? Math.round((map.height || 2000) / 2) : 400;
      }
    }

    const tokens = this.state.tokens.map(t => {
      if (t.id === tokenId) {
        return {
          ...t,
          mapId: this.state.activeMapId,
          inReserve: false,
          x: targetX,
          y: targetY
        };
      }
      return t;
    });

    this.update({
      tokens,
      selectedTokenId: tokenId
    });
    return true;
  }

  // --- Sleeping Character Mechanics ---
  async spendEffort(tokenId, amount, moveName) {
    this._beforeTacticalMutation('Gasto de Esfuerzo');
    const token = this.state.tokens.find(t => t.id === tokenId);
    if (!token) return false;

    if (token.effort >= amount) {
      const newEffort = token.effort - amount;
      this.updateToken(tokenId, { effort: newEffort });
      this.addLog({
        sender: token.name,
        type: 'EFFORT_MOVE',
        title: `${token.name}: Spent ${amount} Effort on [${moveName}]`,
        details: `Remaining Effort: ${newEffort} / 6`
      });
      return true;
    } else if (token.effort === 0) {
      // Burnout option: Pay 1 HP instead
      if (await confirmAction(`At 0 Effort: Spend 1 HP to enter BURNOUT and activate [${moveName}]? (Reduces max stress by 1 until recovery)`)) {
        const newHp = Math.max(0, token.hp.current - 1);
        const curMaxStress = token.stress?.max || 6;
        const newMaxStress = Math.max(1, curMaxStress - 1);
        this.updateToken(tokenId, {
          hp: { ...token.hp, current: newHp },
          stress: { ...token.stress, max: newMaxStress },
          isBurnedOut: true
        });
        this.addLog({
          sender: token.name,
          type: 'BURNOUT',
          title: `BURNOUT! ${token.name} paid 1 HP for [${moveName}]`,
          details: `Current HP: ${newHp}/${token.hp.max}. Max Stress temporarily reduced to ${newMaxStress}.`
        });
        return true;
      }
    }
    return false;
  }

  spendResolve(tokenId, count = 1, moveName = 'Bear Down') {
    this._beforeTacticalMutation('Gasto de Temple (Resolve)');
    const token = this.state.tokens.find(t => t.id === tokenId);
    if (!token) return { success: false, totalBonus: 0 };
    if ((token.resolve?.current || 0) >= count) {
      const sides = token.resolve.dieType === 'd6' ? 6 : 4;
      let totalRoll = 0;
      let rolls = [];
      for (let i = 0; i < count; i++) {
        const r = Math.floor(Math.random() * sides) + 1;
        rolls.push(r);
        totalRoll += r;
      }
      const newResolve = token.resolve.current - count;
      this.updateToken(tokenId, { resolve: { ...token.resolve, current: newResolve } });
      this.addLog({
        sender: token.name,
        type: 'RESOLVE_MOVE',
        title: `${token.name}: Resolve [${moveName}] (${count}${token.resolve.dieType})`,
        details: `Rolled [${rolls.join(', ')}] -> Added +${totalRoll} to total! Remaining Resolve: ${newResolve}/${token.resolve.max}`
      });
      return { success: true, totalBonus: totalRoll, rolls };
    }
    return { success: false, totalBonus: 0 };
  }

  // --- Water Zones ---
  addWaterZone(zoneData) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper') return null;
    const geometry = waterGeometry(zoneData);
    const map = this.getActiveMap();
    this._beforeTacticalMutation('Añadir Zona Acuática');
    const newZone = {
      id: 'water_' + newId(),
      name: zoneData.name || 'Water Hazard',
      ...geometry,
      depth: zoneData.depth ?? 2, // 0 to 5
      color: zoneData.color || 'rgba(0, 243, 255, 0.45)',
      flowSpeed: zoneData.flowSpeed ?? 1.0,
      ...((zoneData.kind ?? this.state.waterKind) === 'lava' ? { kind: 'lava' } : {})
    };
    if (newZone.kind === 'lava' && !zoneData.name) newZone.name = 'Lava';
    const waterZones = [...(map.waterZones || []), newZone];
    this.updateActiveMap({ waterZones });
    this.update({ selectedWaterId: newZone.id });
    return newZone;
  }

  updateWaterZone(zoneId, partial) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper') return;
    const map = this.getActiveMap();
    const zone = (map.waterZones || []).find(w => w.id === zoneId);
    if (!zone) return;
    const updated = { ...zone, ...partial, ...waterGeometry({ ...zone, ...partial }, { requireArea:false }) };
    this._beforeTacticalMutation('Modificar Zona Acuática', 'water_' + zoneId);
    const waterZones = map.waterZones.map(w => w.id === zoneId ? updated : w);
    this.updateActiveMap({ waterZones });
  }

  deleteWaterZone(zoneId) {
    this._beforeTacticalMutation('Eliminar Zona Acuática');
    const map = this.getActiveMap();
    const waterZones = (map.waterZones || []).filter(w => w.id !== zoneId);
    this.updateActiveMap({ waterZones });
    if (this.state.selectedWaterId === zoneId) this.update({ selectedWaterId: null });
  }

  // --- Walls & Lights Interactive ---
  updateWall(wallId, partial) {
    this._beforeTacticalMutation('Modificar Muro', 'wall_' + wallId);
    const map = this.getActiveMap();
    const walls = (map.walls || []).map(w => w.id === wallId ? { ...w, ...partial } : w);
    this.updateActiveMap({ walls });
  }

  deleteWall(wallId) {
    this._beforeTacticalMutation('Eliminar Muro');
    const map = this.getActiveMap();
    const walls = (map.walls || []).filter(w => w.id !== wallId);
    this.updateActiveMap({ walls });
    if (this.state.selectedWallId === wallId) this.update({ selectedWallId: null });
  }

  updateLight(lightId, partial) {
    this._beforeTacticalMutation('Modificar Luz', 'light_' + lightId);
    const map = this.getActiveMap();
    const lights = (map.lights || []).map(l => l.id === lightId ? { ...l, ...partial } : l);
    this.updateActiveMap({ lights });
  }

  deleteLight(lightId) {
    this._beforeTacticalMutation('Eliminar Luz');
    const map = this.getActiveMap();
    const lights = (map.lights || []).filter(l => l.id !== lightId);
    // A switch no longer controls a light that is gone.
    const switches = (map.switches || []).map(sw => (sw.lightIds || []).includes(lightId) ? { ...sw, lightIds: sw.lightIds.filter(id => id !== lightId) } : sw);
    this.updateActiveMap({ lights, ...(map.switches ? { switches } : {}) });
    if (this.state.selectedLightId === lightId) this.update({ selectedLightId: null });
  }

  // --- Light switches (V3): like doors, they turn a group of lights on and off. `usable`: a
  // player may use it (otherwise it is locked); `secret`: only the Keeper sees it.
  addSwitch(data = {}) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper') return null;
    this._beforeTacticalMutation('Añadir interruptor');
    const map = this.getActiveMap();
    const sw = { id: 'switch_' + newId(), x: Math.round(data.x ?? 300), y: Math.round(data.y ?? 300), label: String(data.label || 'Interruptor').slice(0, 60), on: data.on ?? true, lightIds: [...new Set(data.lightIds || [])], usable: data.usable ?? true, secret: !!data.secret };
    this.updateActiveMap({ switches: [...(map.switches || []), sw] });
    this.update({ selectedSwitchId: sw.id, selectedLightId: null });
    return sw;
  }
  updateSwitch(switchId, partial) {
    if (this.sessionRole === 'player' && !this.remoteApplying) return;
    this._beforeTacticalMutation('Modificar interruptor', 'switch_' + switchId);
    const map = this.getActiveMap();
    this.updateActiveMap({ switches: (map.switches || []).map(sw => sw.id === switchId ? { ...sw, ...partial } : sw) });
  }
  deleteSwitch(switchId) {
    this._beforeTacticalMutation('Eliminar interruptor');
    const map = this.getActiveMap();
    this.updateActiveMap({ switches: (map.switches || []).filter(sw => sw.id !== switchId) });
    if (this.state.selectedSwitchId === switchId) this.update({ selectedSwitchId: null });
  }
  // Flips a switch and every light it controls (on → the lights light up; off → they go dark).
  toggleSwitch(switchId) {
    const map = this.getActiveMap(), sw = (map.switches || []).find(x => x.id === switchId);
    if (!sw) return null;
    const on = !sw.on, ids = new Set(sw.lightIds || []);
    this._beforeTacticalMutation(on ? 'Encender luces' : 'Apagar luces');
    this.updateActiveMap({
      switches: map.switches.map(x => x.id === switchId ? { ...x, on } : x),
      lights: (map.lights || []).map(l => ids.has(l.id) ? { ...l, off: !on } : l),
    });
    return { on, count: ids.size };
  }

  // --- Persistent Particle FX Emitter Elements ---
  addEffect(fxData) {
    this._beforeTacticalMutation('Crear Anomalía FX');
    const map = this.getActiveMap();
    const isLaser = fxData.type === 'laser';
    const newFx = {
      id: 'fx_' + Date.now(),
      type: fxData.type || 'void_rift', // 'laser', 'void_rift', 'toxic', 'radioactive', 'fire', 'lightning', 'emp', 'radiant', 'sparkle'
      shape: isLaser ? 'line' : (fxData.shape || 'circle'), // 'circle' | 'polygon' | 'line'
      points: fxData.points || [],
      label: fxData.label || (isLaser ? 'Tactical Laser Beam' : 'Anomaly Emitter'),
      x: fxData.x || 400,
      y: fxData.y || 400,
      x2: fxData.x2 || ((fxData.x || 400) + (isLaser ? 260 : 160)),
      y2: fxData.y2 || (fxData.y || 400),
      radius: fxData.radius || 120,
      beamWidth: fxData.beamWidth || (isLaser ? 6 : 4),
      intensity: fxData.intensity ?? 1.0,
      particleIntensity: fxData.particleIntensity ?? 1.0,
      lightIntensity: fxData.lightIntensity ?? 1.0,
      frequency: fxData.frequency ?? 1.0,
      lightningMode: fxData.lightningMode || (fxData.shape === 'polygon' ? 'polygon' : (fxData.shape === 'line' ? 'line' : 'circle')),
      active: fxData.active ?? true,
      color: fxData.color || (isLaser ? '#ef4444' : '#00f3ff'),
      color2: fxData.color2 || '#3b82f6'
    };
    const effects = [...(map.effects || []), newFx];
    this.updateActiveMap({ effects });
    this.update({ selectedEffectId: newFx.id });
    return newFx;
  }

  updateEffect(fxId, partial) {
    this._beforeTacticalMutation('Modificar Anomalía FX', 'fx_' + fxId);
    const map = this.getActiveMap();
    const current = (map.effects || []).find(f => f.id === fxId);
    if (current && (partial.type && partial.type !== current.type || partial.active === false)) {
      if (typeof window !== 'undefined' && window.veilCanvas?.fx) {
        window.veilCanvas.fx.removeEffect(fxId);
      }
    }
    const effects = (map.effects || []).map(f => f.id === fxId ? { ...f, ...partial } : f);
    this.updateActiveMap({ effects });
  }

  deleteEffect(fxId) {
    this._beforeTacticalMutation('Eliminar Anomalía FX');
    const map = this.getActiveMap();
    const effects = (map.effects || []).filter(f => f.id !== fxId);
    this.updateActiveMap({ effects });
    if (this.state.selectedEffectId === fxId) this.update({ selectedEffectId: null });
    // Guarantee cleanup in canvas FXEngine
    if (typeof window !== 'undefined' && window.veilCanvas?.fx) {
      window.veilCanvas.fx.removeEffect(fxId);
    }
  }

  // --- Fog of War & Exploration Shroud ---
  toggleFogOfWar() {
    this.update({ fogOfWar: !this.state.fogOfWar });
  }

  setFogExploredOpacity(opacity) {
    const val = Number.isFinite(opacity) ? Math.max(0.05, Math.min(0.95, opacity)) : 0.50;
    this.update({ fogExploredOpacity: val });
  }

  updateMap(mapId, partial) {
    const maps = this.state.maps.map(m => m.id === mapId ? { ...m, ...partial } : m);
    this.update({ maps });
  }

  resetMapFog(mapId = null) {
    const targetMapId = mapId || this.state.activeMapId;
    if (typeof window !== 'undefined' && window.veilCanvas?.fog) {
      window.veilCanvas.fog.resetExploration(`${this.state.campaignId}:${targetMapId}`);
    }
    this.updateMap(targetMapId, { fogExplored: 'none', fogResetAt: Date.now() });
    this.update({ fogLastReset: Date.now() });
    if (typeof window !== 'undefined' && window.veilNetwork) {
      window.veilNetwork.broadcast({ type: 'FOG_SYNC', mapId: targetMapId, fogExplored: 'none' });
    }
  }

  revealMapFog(mapId = null) {
    const targetMapId = mapId || this.state.activeMapId;
    const map = this.getActiveMap();
    if (typeof window !== 'undefined' && window.veilCanvas?.fog && map) {
      window.veilCanvas.fog.revealAll(`${this.state.campaignId}:${targetMapId}`, window.veilCanvas.mapImage?.width || 2000, window.veilCanvas.mapImage?.height || 1200);
    }
    this.updateMap(targetMapId, { fogExplored: 'all', fogResetAt: Date.now() });
    this.update({ fogLastReveal: Date.now() });
    if (typeof window !== 'undefined' && window.veilNetwork) {
      window.veilNetwork.broadcast({ type: 'FOG_SYNC', mapId: targetMapId, fogExplored: 'all' });
    }
  }

  // --- Handouts / Classified Transmissions ---
  addHandout(handoutData) {
    const newDoc = {
      id: 'doc_' + Date.now(),
      title: handoutData.title || 'Classified Intelligence File',
      sender: handoutData.sender || 'Keeper Transmission',
      timestamp: new Date().toLocaleDateString() + ' // ' + new Date().toLocaleTimeString(),
      contentHtml: handoutData.contentHtml || '<p>Transmitted telemetry intelligence...</p>',
      imageUrl: handoutData.imageUrl || '',
      sharedWithPlayers: false
    };
    this.update({ handouts: [...this.state.handouts, newDoc] });
    return newDoc;
  }

  updateHandout(handoutId, partial) {
    const handouts = this.state.handouts.map(h => h.id === handoutId ? { ...h, ...partial } : h);
    this.update({ handouts });
  }

  deleteHandout(handoutId) {
    this.update({ handouts: this.state.handouts.filter(h => h.id !== handoutId) });
  }

  // --- Map Management (Up to 6000x6000px) ---
  assignTokenControllers(tokenId, playerIds) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper') throw new Error('Only the Keeper can assign tokens.');
    const tokens = assignControls(this.state.tokens, tokenId, playerIds, (this.state.players || []).map(p => p.id));
    this._beforeTacticalMutation('Assign token control');
    this.update({ tokens });
  }

  switchScene(mapId) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper' || this.sessionBusy) return false;
    const map = this.state.maps.find(m => m.id === mapId);
    if (!map) throw new Error('Scene no longer exists.');
    if (mapId === this.state.activeMapId) return true;
    this._beforeTacticalMutation('Move party to ' + map.name);
    this.update({ activeMapId: mapId, tokens: movePartyToScene(this.state.tokens, map), selectedWallId: null, selectedLightId: null, selectedSwitchId: null, selectedWaterId: null, selectedEffectId: null });
    this.validateSelections();
    return true;
  }

  addMap(mapData) {
    if (this.sessionRole === 'player' || this.sessionBusy) return null;
    this._beforeTacticalMutation('Añadir Mapa Táctico');
    const newMap = {
      id: 'map_' + newId(),
      storagePath: mapData.storagePath || '',
      ...(mapData.naval ? { naval: mapData.naval } : {}),
      name: mapData.name || 'New Tactical Map',
      imageUrl: mapData.imageUrl,
      width: mapData.width || 2000,
      height: mapData.height || 2000,
      gridSize: mapData.gridSize || 64,
      gridType: mapData.gridType || 'square',
      gridColor: 'rgba(0, 243, 255, 0.2)',
      ambientLight: mapData.ambientLight ?? 0.3,
      ambientColor: '#0a1220',
      walls: [],
      lights: [],
      waterZones: []
    };

    const targetArcId = mapData.arcId || this.state.arcs?.[0]?.id;
    const arcs = (this.state.arcs || []).map(arc => {
      if (arc.id === targetArcId) {
        return { ...arc, sceneIds: [...(arc.sceneIds || []), newMap.id] };
      }
      return arc;
    });

    this.update({
      maps: [...this.state.maps, newMap],
      activeMapId: newMap.id,
      arcs,
      tokens: movePartyToScene(this.state.tokens, newMap)
    });
    return newMap;
  }

  deleteScene(mapId) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper' || this.sessionBusy) return false;
    const maps = this.state.maps || [];
    if (maps.length <= 1) {
      throw new Error('No se puede eliminar la única escena. Crea otra escena antes.');
    }
    const targetMap = maps.find(m => m.id === mapId);
    if (!targetMap) throw new Error('La escena no existe o ya ha sido eliminada.');

    this._beforeTacticalMutation('Eliminar Escena: ' + targetMap.name);

    let nextActiveMapId = this.state.activeMapId;
    let updatedTokens = this.state.tokens;

    if (mapId === this.state.activeMapId) {
      const remainingMap = maps.find(m => m.id !== mapId);
      nextActiveMapId = remainingMap.id;
      updatedTokens = movePartyToScene(this.state.tokens, remainingMap);
    }

    updatedTokens = updatedTokens.map(t => t.mapId === mapId ? { ...t, mapId: 'reserve', inReserve: true } : t);
    const remainingMaps = maps.filter(m => m.id !== mapId);

    // Its clocks lose that scene; a clock left with none is shown on every scene (never lost).
    const updatedClocks = (this.state.clocks || []).map(c => Array.isArray(c.mapIds) && c.mapIds.includes(mapId) ? { ...c, mapIds: c.mapIds.filter(id => id !== mapId) } : c);
    const updatedArcs = (this.state.arcs || []).map(arc => ({
      ...arc,
      sceneIds: (arc.sceneIds || []).filter(id => id !== mapId)
    }));

    this.update({
      maps: remainingMaps,
      activeMapId: nextActiveMapId,
      tokens: updatedTokens,
      arcs: updatedArcs,
      clocks: updatedClocks,
      selectedWallId: null,
      selectedLightId: null,
      selectedWaterId: null
    });
    this.validateSelections();
    return true;
  }

  getArcs() {
    let arcs = this.state.arcs;
    if (!Array.isArray(arcs)) {
      arcs = [
        {
          id: 'arc_main',
          name: 'Arco 1: Operaciones Activas',
          description: 'Campaña principal e investigaciones en curso.',
          sceneIds: (this.state.maps || []).map(m => m.id),
          tokenIds: (this.state.tokens || []).map(t => t.id),
          images: []
        }
      ];
      this.state.arcs = arcs;
    }
    return arcs;
  }

  createArc({ name, description = '', sceneIds = [], tokenIds = [], images = [] } = {}) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper') return null;
    this._beforeTacticalMutation('Crear Arco Argumental');
    const newArc = {
      id: 'arc_' + newId(),
      name: name?.trim() || 'Nuevo Arco Argumental',
      description: description?.trim() || '',
      sceneIds: Array.isArray(sceneIds) ? sceneIds : [],
      tokenIds: Array.isArray(tokenIds) ? tokenIds : [],
      images: Array.isArray(images) ? images : []
    };
    const arcs = [...(this.getArcs()), newArc];
    this.update({ arcs });
    return newArc;
  }

  deleteArc(arcId) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper') return false;
    const arcs = this.getArcs();
    if (arcs.length <= 1) {
      throw new Error('No se puede eliminar el único arco activo.');
    }
    this._beforeTacticalMutation('Eliminar Arco');
    const targetArc = arcs.find(a => a.id === arcId);
    const remainingArcs = arcs.filter(a => a.id !== arcId);
    if (targetArc?.sceneIds?.length && remainingArcs[0]) {
      remainingArcs[0].sceneIds = [...new Set([...(remainingArcs[0].sceneIds || []), ...targetArc.sceneIds])];
    }
    this.update({ arcs: remainingArcs });
    return true;
  }

  updateArc(arcId, partial) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper') return false;
    this._beforeTacticalMutation('Actualizar Arco');
    const arcs = this.getArcs().map(arc => {
      if (arc.id === arcId) {
        return { ...arc, ...partial };
      }
      return arc;
    });
    this.update({ arcs });
    return true;
  }

  moveSceneToArc(mapId, targetArcId) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper') return false;
    if (!this.state.maps.some(m => m.id === mapId)) return false;
    if (targetArcId && !this.getArcs().some(a => a.id === targetArcId)) return false;
    this._beforeTacticalMutation('Mover Escena a Arco');
    const arcs = this.getArcs().map(arc => {
      const sceneIds = (arc.sceneIds || []).filter(id => id !== mapId);
      if (arc.id === targetArcId) {
        sceneIds.push(mapId);
      }
      return { ...arc, sceneIds };
    });
    this.update({ arcs });
    return true;
  }

  reorderScenes(arcId, direction, mapId) {
    if (this.sessionRole === 'player' || this.state.userRole !== 'keeper') return false;
    const arc = this.getArcs().find(a => a.id === arcId);
    if (!arc || !arc.sceneIds) return false;
    const ids = [...arc.sceneIds];
    const index = ids.indexOf(mapId);
    if (index === -1) return false;

    if (direction === 'up' && index > 0) {
      const temp = ids[index - 1];
      ids[index - 1] = ids[index];
      ids[index] = temp;
    } else if (direction === 'down' && index < ids.length - 1) {
      const temp = ids[index + 1];
      ids[index + 1] = ids[index];
      ids[index] = temp;
    } else {
      return false;
    }
    return this.updateArc(arcId, { sceneIds: ids });
  }

  attachImageToArc(arcId, imageObj) {
    const arc = this.getArcs().find(a => a.id === arcId);
    if (!arc) return false;
    const images = [...(arc.images || []), { id: 'img_' + newId(), ...imageObj }];
    return this.updateArc(arcId, { images });
  }

  detachImageFromArc(arcId, imageId) {
    const arc = this.getArcs().find(a => a.id === arcId);
    if (!arc) return false;
    const images = (arc.images || []).filter(img => img.id !== imageId);
    return this.updateArc(arcId, { images });
  }

  updateActiveMap(partial) {
    this._beforeTacticalMutation('Modificar Mapa Activo');
    const maps = this.state.maps.map(m => {
      if (m.id === this.state.activeMapId) {
        return { ...m, ...partial };
      }
      return m;
    });
    this.update({ maps });
  }

  // --- Logs ---
  addLog(entry) {
    const newEntry = {
      id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      ...entry
    };
    const logs = [newEntry, ...this.state.logs];
    // Keep paid checks and unanswered target rolls available through long sessions.
    if (logs.length > 150) {
      let index = logs.findLastIndex(row => row.resolution?.phase !== 'roll' && !row.resolution?.replies?.some(r => !r.outcome));
      logs.splice(index <= 0 ? logs.length - 1 : index, 1);
    }
    this.update({ logs });
  }

  addCombatLog(entry) {
    return this.addLog(entry);
  }

  // Complete versioned snapshots; guest replicas never overwrite a local campaign.
  serializeCampaign() {
    const data={schemaVersion:3, savedAt: this.state.savedAt};
    for(const key of CAMPAIGN_KEYS)data[key]=structuredClone(this.state[key]);
    return data;
  }
  async saveToStorage() {
    if(this.sessionRole==='player'||this.remoteApplying||this.storageReadFailed)return;
    const data=this.serializeCampaign(); data.savedAt=new Date().toISOString(); this.state.saveStatus='saving'; this._storageEvent();
    const write=this.saveQueue.catch(()=>{}).then(()=>writeCampaign(data.campaignId,data));this.saveQueue=write;
    try {
      await write;
      if (this.saveQueue === write) {
        this.state.saveStatus = 'saved';
        this.state.savedAt = data.savedAt;
        delete this.state.saveError;
        // Automatic rolling snapshot in localStorage for recovery
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem('veilfarers_auto_backup', JSON.stringify({
              campaignId: data.campaignId,
              name: data.campaignName,
              savedAt: data.savedAt,
              data
            }));
            localStorage.setItem('veilfarers_auto_backup_timestamp', String(Date.now()));
          } catch {}
        }
      }
    }
    catch(e){this.state.saveStatus='error';this.state.saveError=e.message;}
    this._storageEvent();
  }
  _storageEvent(){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('veil:save-status',{detail:{status:this.state.saveStatus,error:this.state.saveError}}));}
  async loadFromStorage() {
    try {
      const id = this.state.campaignId;
      const saved = await readCampaign(id, { migrateLegacy: true });
      if (saved) {
        const merged = this.normalizeCampaign({ ...saved, campaignId: id });
        for (const key of CAMPAIGN_KEYS) this.state[key] = merged[key];
        this.state.savedAt = saved.savedAt;
      }
      this.state.saveStatus = 'saved';
      // Persist a legacy snapshot under its own identity once; no other ID inherits it.
      if (!saved || !saved.campaignId) await this.saveToStorage();
    } catch (e) {
      this.storageReadFailed = true; this.state.saveStatus = 'error'; this.state.saveError = e.message;
      notify(`Saved campaign unavailable: ${e.message} Original data has not been overwritten.`, 'error');
    }
    this._storageEvent();
  }
  normalizeCampaign(input) {
    // Old archives may omit optional fields, never borrow maps/actors/logs from the open session.
    const base = structuredClone(this.initialCampaign);
    const legacyArcs = [{ id: 'arc_main', name: 'Arco 1: Operaciones Activas', description: '', sceneIds: (input.maps || base.maps).map(m => m.id), tokenIds: [], images: [] }];
    // Do not fill legacy thresholds before we can recognize the original frame.
    if (input.starship) {
      delete base.starship.hullRevision;
      delete base.starship.major;
      delete base.starship.severe;
    }
    const data = validateCampaign({ ...base, ...input, arcs: input.arcs ?? legacyArcs, keeperPortrait: input.keeperPortrait ?? '', logs: input.logs ?? [], chatMessages: input.chatMessages ?? [], starship: { ...base.starship, ...input.starship } });
    upgradeFleet(data);
    data.tokens = data.tokens.map(token => ({ ...token, avatarUrl: actorPortrait(token) }));
    if (!data.maps.some(m => m.id === data.activeMapId)) data.activeMapId = data.maps[0].id;
    if (data.fogExploredOpacity === undefined || data.fogExploredOpacity === 0.88) {
      data.fogExploredOpacity = 0.50;
    }
    return data;
  }
  async savedSessions() {
    await this.ready;
    await this.saveQueue;
    return listCampaigns();
  }
  async changeSession(prepare) {
    await this.ready;
    if (this.sessionBusy) throw new Error('Espera a que termine el cambio de sesión.');
    if (this.sessionRole !== 'local' || this.state.isHosting || this.state.isConnected) throw new Error('Las sesiones guardadas se gestionan en modo local.');
    if (this.storageReadFailed) throw new Error('No se pudo leer el guardado. Exporta una copia y recarga antes de cambiar de sesión.');
    this.sessionBusy = true;
    try {
      await this.saveToStorage();
      await this.saveQueue; // A failed save must not switch or erase the current session.
      const prepared = await prepare();
      const data = this.normalizeCampaign(prepared);
      data.savedAt = new Date().toISOString();
      await writeCampaign(data.campaignId, data);
      selectCampaign(data.campaignId);
      for (const key of CAMPAIGN_KEYS) this.state[key] = data[key];
      Object.assign(this.state, { selectedDrawingId: null, selectedTokenId: null, claimedTokenId: null, selectedWallId: null, selectedLightId: null, selectedWaterId: null, selectedEffectId: null, selectedTemplateId: null, activeTransmission: null, activeTool: 'select', activeLayer: 'tokens', saveStatus: 'saved', savedAt: data.savedAt });
      this.undoManager?.clear?.();
      this._storageEvent();
      for (const listener of this.listeners) listener(this.state, [...CAMPAIGN_KEYS, 'selectedTokenId', 'selectedWallId', 'selectedLightId', 'selectedWaterId', 'selectedEffectId', 'selectedTemplateId', 'activeTransmission', 'activeTool', 'activeLayer']);
      return data.campaignId;
    } finally { this.sessionBusy = false; }
  }
  openSession(id) {
    return this.changeSession(async () => {
      const data = await readCampaign(id);
      if (!data) throw new Error('No se encuentra esta sesión.');
      return { ...data, campaignId: id };
    });
  }
  createSession(name, duplicate = false) {
    name = String(name || '').trim();
    if (!name || name.length > 500) return Promise.reject(new Error('Escribe un nombre de 1 a 500 caracteres.'));
    return this.changeSession(() => {
      const data = structuredClone(duplicate ? this.serializeCampaign() : this.initialCampaign);
      data.campaignId = newId(); data.campaignName = name;
      if (!duplicate) {
        const id = 'map_' + newId();
        data.maps = [{ id, name: 'Escena inicial', imageUrl: '/assets/maps/blank-grid.svg', gridSize: 64, gridType: 'square', gridColor: 'rgba(0,243,255,.18)', ambientLight: 1, ambientColor: '#080d18', walls: [], lights: [], effects: [], waterZones: [] }];
        data.arcs = [{ id: 'arc_' + newId(), name: 'Arco 1', description: '', sceneIds: [id], tokenIds: [], images: [] }];
        data.activeMapId = id; data.tokens = []; data.clocks = []; data.handouts = []; data.logs = []; data.chatMessages = []; data.keeperPortrait = '';
        data.fear = 0; data.fogOfWar = false; data.starship.visible = false; data.starship.name = 'Nave sin asignar';
      }
      return data;
    });
  }
  renameSession(name) {
    name = String(name || '').trim();
    if (!name || name.length > 500) return Promise.reject(new Error('Escribe un nombre de 1 a 500 caracteres.'));
    return this.changeSession(() => ({ ...this.serializeCampaign(), campaignName: name }));
  }
  exportCampaignJSON(){
    const blob=new Blob([JSON.stringify(this.serializeCampaign(),null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');
    a.href=url;a.download=`veilfarers_campaign_${Date.now()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async importCampaignJSON(jsonString) {
    if (this.sessionRole === 'player') return false;
    try {
      const input = JSON.parse(jsonString.replace(/^\uFEFF/, ''));
      if (!input || !Array.isArray(input.maps) || !Array.isArray(input.tokens) || !Array.isArray(input.clocks) || !Array.isArray(input.handouts)) throw new Error('Se necesita un archivo de sesión completo.');
      const parsed = this.normalizeCampaign({ ...input, campaignId: newId() });
      await this.changeSession(() => parsed);
      return true;
    } catch (e) { notify(`Import failed: ${e.message}`, 'error'); return false; }
  }
}
export const store = new StateStore();
