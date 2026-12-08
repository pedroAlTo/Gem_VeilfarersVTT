export const DRAWING_WIDTHS = [2, 5, 10];
export const MAX_DRAWING_POINTS = 2000;
// Text on the map (v2.65.6, user request: «a la herramienta de dibujo hay que añadir la opción de
// poner texto»): its size follows the three widths (fino, medio, grueso).
export const TEXT_SIZES = { 2: 18, 5: 28, 10: 44 };
export const MAX_TEXT_LENGTH = 200;
export const KEEPER_LAYER = 'keeper_notes';
export function validateDrawing(drawing) {
  if (!drawing || typeof drawing.id !== 'string' || !drawing.id || drawing.id.length > 200 ||
      typeof drawing.authorId !== 'string' || drawing.authorId.length > 200 ||
      !/^#[\da-f]{6}$/i.test(drawing.color) || !DRAWING_WIDTHS.includes(drawing.width) ||
      !Array.isArray(drawing.points) || !drawing.points.length || drawing.points.length > MAX_DRAWING_POINTS ||
      drawing.points.some(p => !p || ![p.x, p.y].every(n => Number.isFinite(n) && Math.abs(n) <= 1e6)) ||
      (drawing.keeperOnly !== undefined && typeof drawing.keeperOnly !== 'boolean') ||
      (drawing.kind !== undefined && drawing.kind !== 'text') ||
      (drawing.kind === 'text' && (typeof drawing.text !== 'string' || !drawing.text.trim() || drawing.text.length > MAX_TEXT_LENGTH || drawing.points.length !== 1))) {
    throw new Error('Trazo no válido. Usa un color y uno de los tres grosores disponibles.');
  }
  return drawing;
}
const distance = (p, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
function segmentDistance(a, b, c, d) {
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const ac = cross(a, b, c), ad = cross(a, b, d), ca = cross(c, d, a), cb = cross(c, d, b);
  if (ac * ad < 0 && ca * cb < 0) return 0;
  return Math.min(distance(a, c, d), distance(b, c, d), distance(c, a, b), distance(d, a, b));
}
// The box a text takes on the map: it starts at its point and is one line tall.
export function textBox(drawing) {
  const size = TEXT_SIZES[drawing.width] || 28, at = drawing.points[0];
  const lines = String(drawing.text || '').split('\n');
  const width = Math.max(...lines.map(l => l.length)) * size * 0.56;
  return { x: at.x, y: at.y - size, width, height: size * 1.25 * lines.length, size };
}
export function strokeHit(drawing, point, radius = 8, previous = point) {
  if (drawing.kind === 'text') {
    const box = textBox(drawing), inside = p => p.x >= box.x - radius && p.x <= box.x + box.width + radius && p.y >= box.y - radius && p.y <= box.y + box.height + radius;
    return inside(point) || inside(previous);
  }
  const points = drawing.points, tolerance = radius + drawing.width / 2;
  return points.length === 1 ? distance(points[0], previous, point) <= tolerance :
    points.some((p, i) => i > 0 && segmentDistance(points[i - 1], p, previous, point) <= tolerance);
}
export function paintDrawing(ctx, drawing, selected = false) {
  const points = drawing.points; if (!points.length) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = drawing.color; ctx.fillStyle = drawing.color; ctx.lineWidth = drawing.width;
  // The Keeper's own notes glow amber on the Keeper's screen: players never receive them.
  if (drawing.keeperOnly) { ctx.shadowColor = '#f5b942'; ctx.shadowBlur = 10; }
  if (selected) { ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 8; }
  if (drawing.kind === 'text') {
    const box = textBox(drawing);
    ctx.font = `600 ${box.size}px "Rajdhani", "Inter", system-ui, sans-serif`; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = Math.max(2, box.size / 8); ctx.strokeStyle = 'rgba(5, 8, 15, 0.85)';
    String(drawing.text).split('\n').forEach((line, i) => {
      const y = points[0].y + i * box.size * 1.25;
      ctx.strokeText(line, points[0].x, y); ctx.fillText(line, points[0].x, y);
    });
  } else if (points.length === 1) { ctx.beginPath(); ctx.arc(points[0].x, points[0].y, drawing.width / 2, 0, Math.PI * 2); ctx.fill(); }
  else { ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y); for (const p of points.slice(1)) ctx.lineTo(p.x, p.y); ctx.stroke(); }
  ctx.restore();
}
// Whether this screen draws on the Keeper's own layer (only the Keeper can).
export const onKeeperLayer = stateStore => stateStore.state.userRole === 'keeper' && stateStore.sessionRole !== 'player' && stateStore.state.drawingLayer === 'keeper';
export function canAnnotate(stateStore, keeper = onKeeperLayer(stateStore)) {
  const s = stateStore.state, layer = keeper ? KEEPER_LAYER : 'overlay';
  return !stateStore.sessionBusy && (!s.persistentRoomId || !s.roomPaused) &&
    (stateStore.sessionRole !== 'player' || s.isConnected) && s.layerVisibility[layer] !== false && !s.layerLocked[layer];
}
const DRAW_TOOLS = ['draw', 'erase_draw', 'draw_text'];

export class FreehandTool {
  constructor(engine, stateStore, networkManager, report) {
    Object.assign(this, { engine, store: stateStore, network: networkManager, report });
    this.eraseIds = new Set(); this.pending = new Map(); this.context = this.key();
    this.unsubscribe = stateStore.subscribe(() => { const key = this.key(); if (key !== this.context) { this.context = key; this.cancel(); } });
  }
  key() { const s = this.store.state; return JSON.stringify([s.campaignId, s.activeMapId, s.activeTool, s.userRole, this.store.sessionRole, s.isConnected, s.roomPaused, s.layerVisibility.overlay, s.layerLocked.overlay, s.drawingLayer, s.layerVisibility[KEEPER_LAYER], s.layerLocked[KEEPER_LAYER]]); }
  owns(drawing) { return this.store.sessionRole !== 'player' || drawing.authorId === this.store.memberId; }
  // What this screen shows: the Keeper's notes only on the Keeper's screen and with their layer on.
  shown(drawing) {
    const s = this.store.state;
    if (drawing.keeperOnly) return s.userRole === 'keeper' && this.store.sessionRole !== 'player' && s.layerVisibility[KEEPER_LAYER] !== false;
    return s.layerVisibility.overlay !== false;
  }
  cancel() { this.draft = null; this.erasing = false; this.previous = null; this.drag = null; this.eraseIds.clear(); this.pending.clear(); }
  // The drawing under the pointer that this screen may change: its own, shown and, unless any layer
  // will do, on the layer being drawn on (v2.65.7: texts are edited, moved and erased by hand).
  editableAt(point, { textOnly = false, anyLayer = false } = {}) {
    const keeper = onKeeperLayer(this.store);
    return [...(this.store.getActiveMap().drawings || [])].reverse().find(d => (!textOnly || d.kind === 'text') && (anyLayer || !!d.keeperOnly === keeper) &&
      this.shown(d) && this.owns(d) && strokeHit(d, point, 7 / this.engine.zoom));
  }
  // Pressing on a drawing picks it up: dragging moves it, a plain click (with Texto) edits it.
  grab(drawing, point, editOnClick) { this.drag = { drawing, start: { ...point }, dx: 0, dy: 0, moved: false, editOnClick }; }
  start(point) {
    const s = this.store.state;
    if (!DRAW_TOOLS.includes(s.activeTool)) return false;
    const keeper = onKeeperLayer(this.store);
    if (!canAnnotate(this.store, keeper)) { this.report(keeper ? 'La capa «Notas del Keeper» está oculta o bloqueada.' : 'No puedes dibujar ahora. Comprueba la conexión y la capa de superposición.', 'error'); return true; }
    this.store.update({ selectedDrawingId: null });
    if (s.activeTool === 'draw_text') {
      const text = this.editableAt(point, { textOnly: true, anyLayer: true });
      if (text && canAnnotate(this.store, !!text.keeperOnly)) { this.store.update({ selectedDrawingId: text.id }); this.grab(text, point, true); return true; }
    }
    if (s.activeTool === 'draw') this.draft = { color: s.drawingColor || '#00dfff', width: s.drawingWidth || 5, points: [{ ...point }], ...(keeper ? { keeperOnly: true } : {}) };
    else if (s.activeTool === 'draw_text') this.askText(point, keeper);
    else { this.erasing = true; this.previous = point; this.move(point); }
    return true;
  }
  // A short dialog for the text, placed where the map was clicked.
  async askText(point, keeper, existing = null) {
    const { dossierDialog } = await import('./dossierDialog.js');
    const s = this.store.state, mapId = s.activeMapId;
    const modal = dossierDialog(existing ? 'EDITAR TEXTO' : keeper ? 'NOTA DEL KEEPER' : 'TEXTO EN EL MAPA', `
      <form id="map_text_form">
        <label class="dossier-field">${keeper ? 'Texto (solo lo ves tú)' : 'Texto (lo ve toda la mesa)'}<textarea class="hud-input" id="map_text_value" rows="2" maxlength="${MAX_TEXT_LENGTH}" required></textarea></label>
        <p class="dossier-error" role="alert"></p>
        <div class="session-actions">${existing ? '<button type="button" class="hud-btn" id="map_text_delete">🗑️ Borrar</button>' : ''}<button type="submit" class="hud-btn hud-btn-primary">${existing ? 'Guardar' : 'Poner en el mapa'}</button></div>
      </form>`);
    const input = modal.querySelector('#map_text_value');
    if (existing) input.value = existing.text;
    setTimeout(() => { input?.focus(); input?.select(); }, 30);
    const fail = e => { const box = modal.querySelector('.dossier-error'); if (box && modal.isConnected) box.textContent = e.message; else this.report(e.message, 'error'); };
    const deleteButton = modal.querySelector('#map_text_delete');
    if (deleteButton) deleteButton.onclick = () => this.network.editDrawing('erase', { mapId, ids: [existing.id] }).then(() => modal.remove()).catch(fail);
    input.onkeydown = event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); modal.querySelector('form').requestSubmit(); } };
    modal.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const text = input.value.trim().slice(0, MAX_TEXT_LENGTH);
      if (!text) return;
      if (existing) { this.network.editDrawing('update', { mapId, id: existing.id, text }).then(() => modal.remove()).catch(fail); return; }
      const drawing = { kind: 'text', text, color: s.drawingColor || '#00dfff', width: s.drawingWidth || 5, points: [{ x: point.x, y: point.y }], ...(keeper ? { keeperOnly: true } : {}) };
      modal.remove();
      const key = crypto.randomUUID(); this.pending.set(key, drawing);
      this.network.editDrawing('add', { mapId, drawing }).then(({ id }) => this.store.update({ selectedDrawingId: id })).catch(e => this.report(e.message, 'error')).finally(() => this.pending.delete(key));
    };
    return modal;
  }
  move(point) {
    if (this.drag) {
      const d = this.drag; d.dx = point.x - d.start.x; d.dy = point.y - d.start.y;
      if (Math.hypot(d.dx, d.dy) > 4 / this.engine.zoom) d.moved = true;
      return true;
    }
    if (this.draft) {
      const last = this.draft.points.at(-1);
      if (Math.hypot(point.x - last.x, point.y - last.y) > 2 / this.engine.zoom && this.draft.points.length < MAX_DRAWING_POINTS) this.draft.points.push({ ...point });
      return true;
    }
    if (this.erasing) {
      // The eraser works on the layer being drawn on: the table's drawings, or the Keeper's notes.
      const keeper = onKeeperLayer(this.store);
      for (const drawing of this.store.getActiveMap().drawings || []) if (!!drawing.keeperOnly === keeper && this.shown(drawing) && this.owns(drawing) && strokeHit(drawing, point, 12 / this.engine.zoom, this.previous)) this.eraseIds.add(drawing.id);
      this.previous = point; return true;
    }
    return false;
  }
  finish() {
    if (this.drag) {
      const { drawing, dx, dy, moved, editOnClick } = this.drag, mapId = this.store.state.activeMapId;
      this.drag = null;
      if (moved) {
        const points = drawing.points.map(p => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) }));
        const key = crypto.randomUUID(); this.pending.set(key, { ...drawing, points }); this.eraseIds.add(drawing.id);
        this.network.editDrawing('update', { mapId, id: drawing.id, points }).catch(e => this.report(e.message, 'error'))
          .finally(() => { this.pending.delete(key); this.eraseIds.delete(drawing.id); });
      } else if (editOnClick) this.askText(drawing.points[0], !!drawing.keeperOnly, drawing);
      return true;
    }
    if (!this.draft && !this.erasing) return false;
    const draft = this.draft, ids = [...this.eraseIds], mapId = this.store.state.activeMapId;
    this.draft = null; this.erasing = false;
    if (!canAnnotate(this.store)) { this.cancel(); return true; }
    if (draft) {
      const key = crypto.randomUUID(); this.pending.set(key, draft);
      this.network.editDrawing('add', { mapId, drawing: draft }).then(({ id }) => this.store.update({ selectedDrawingId: id })).catch(e => this.report(e.message, 'error')).finally(() => this.pending.delete(key));
    } else if (ids.length) this.network.editDrawing('erase', { mapId, ids }).catch(e => this.report(e.message, 'error')).finally(() => this.eraseIds.clear());
    return true;
  }
  select(point) {
    const drawing = [...(this.store.getActiveMap().drawings || [])].reverse().find(d => this.shown(d) && strokeHit(d, point, 7 / this.engine.zoom));
    if (!drawing) return false;
    // Its author (or the Keeper) can drag it somewhere else straight away.
    if (this.owns(drawing) && canAnnotate(this.store, !!drawing.keeperOnly)) this.grab(drawing, point, false);
    this.store.update({ selectedDrawingId: drawing.id, selectedTokenId: null, selectedWallId: null, selectedLightId: null, selectedWaterId: null, selectedEffectId: null, selectedTemplateId: null }); return true;
  }
  render(ctx) {
    for (const drawing of this.store.getActiveMap().drawings || []) if (!this.eraseIds.has(drawing.id) && !(this.drag?.moved && this.drag.drawing.id === drawing.id) && this.shown(drawing)) paintDrawing(ctx, drawing, drawing.id === this.store.state.selectedDrawingId);
    for (const draft of this.pending.values()) paintDrawing(ctx, draft);
    if (this.draft) paintDrawing(ctx, this.draft);
    if (this.drag?.moved) { const { drawing, dx, dy } = this.drag; paintDrawing(ctx, { ...drawing, points: drawing.points.map(p => ({ x: p.x + dx, y: p.y + dy })) }, true); }
  }
  // Double-clicking a text with the selection tool opens it to edit.
  editAt(point) {
    if (this.store.state.activeTool !== 'select') return false;
    const text = this.editableAt(point, { textOnly: true, anyLayer: true });
    if (!text || !canAnnotate(this.store, !!text.keeperOnly)) return false;
    this.drag = null; this.store.update({ selectedDrawingId: text.id }); this.askText(text.points[0], !!text.keeperOnly, text); return true;
  }
}
