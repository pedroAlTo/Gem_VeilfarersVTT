import { sanitizeHTML, escapeHTML as e } from './ui.js';
// src/combatLog.js
// Real-time Tactical Action and Roll Log for VeilVTT

import { beginCardSession, beginUnassignedArc, currentArc, hasUnassignedArcUses } from './cardLimits.js';
import { dossierDialog } from './dossierDialog.js';
import { openResolution, resolutionLabel } from './cardResolutionUI.js';
import { store } from './state.js';

export class CombatLogView {
  constructor(containerElement) {
    this.container = containerElement;
    // The calculations open stay open when the log is drawn again.
    this.openCalc = new Set();
    this.render();
    store.subscribe((state, keys) => {
      if (keys.some(key => ['logs', 'userRole', 'activeMapId', 'arcs', 'rest'].includes(key))) {
        this.render();
      }
    });
  }

  render() {
    const isKeeper = store.sessionRole !== 'player' && store.state.userRole === 'keeper';
    const logs = (store.getState().logs || []).filter(entry => isKeeper || entry.visibility !== 'keeper');

    this.container.innerHTML = sanitizeHTML(`
      <div class="combat-log-content">
        <div class="sidebar-header-row">
          <span class="sidebar-title">TACTICAL CHRONICLE (${logs.length})</span>
          ${isKeeper && store.state.tokens.some(t => t.isPlayer || t.actorType === 'player') ? '<button class="hud-btn hud-btn-xs" data-game-session title="Hope y Effort a 2 y renovar los usos por sesión">Nueva sesión de juego</button>' : ''}
          ${isKeeper && !store.state.rest && !currentArc(store.state) && store.state.tokens.some(hasUnassignedArcUses) ? '<button class="hud-btn hud-btn-xs" data-new-arc>Nuevo arco narrativo</button>' : ''}
          <button class="hud-btn hud-btn-xs hud-btn-secondary" id="clear_log_btn">CLEAR</button>
        </div>

        <div class="log-entries-list">
          ${logs.length === 0 ? `
            <div class="log-empty-state">No events recorded. Roll dice or trigger moves to populate telemetry.</div>
          ` : logs.map(entry => {
            const badgeClass = this.getBadgeClass(entry.resultType || entry.type);
            return `
              <div class="log-card glass-panel ${badgeClass}">
                <div class="log-card-header">
                  <span class="log-sender">${e(entry.sender || 'System')} ${entry.visibility === 'keeper' ? '<b class="keeper-log-label">SOLO KEEPER</b>' : ''}</span>
                  <span class="log-time">${e(entry.timestamp)}</span>
                </div>
                <div class="log-title">${e(entry.title)}</div>
                ${entry.resolution ? `<button type="button" class="hud-btn hud-btn-xs" data-resolution="${e(entry.resolution.id)}">${e(resolutionLabel(entry.resolution))} · ${e(entry.resolution.name)}</button>` : ''}
                ${entry.details ? `<div class="log-details">${e(entry.details)}</div>` : ''}
                ${Array.isArray(entry.calc) && entry.calc.length ? `<details class="log-calc" data-calc="${e(entry.id)}" ${this.openCalc.has(entry.id) ? 'open' : ''}><summary>Ver cálculo</summary><ol>${entry.calc.map(line => `<li>${e(line)}</li>`).join('')}</ol></details>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `);

    for (const btn of this.container.querySelectorAll('[data-resolution]')) btn.onclick = () => openResolution(btn.dataset.resolution);
    for (const box of this.container.querySelectorAll('[data-calc]')) box.addEventListener('toggle', () => { if (box.open) this.openCalc.add(box.dataset.calc); else this.openCalc.delete(box.dataset.calc); });
    const session = this.container.querySelector('[data-game-session]');
    if (session) session.onclick = () => {
      const modal = dossierDialog('Nueva sesión de juego','<p>Hope y Effort vuelven a 2 para todos los personajes y se renuevan los poderes de un uso por sesión.</p><label class="hud-checkbox-label"><input type="checkbox" data-keep-pools> La sesión continúa la misma escena sin tiempo entre medias (conservar Hope y Effort)</label><button class="hud-btn" data-renew>Empezar la sesión</button>');
      modal.querySelector('[data-renew]').onclick = () => { beginCardSession(store, { keepPools: modal.querySelector('[data-keep-pools]').checked }); modal.remove(); };
    };
    const arc = this.container.querySelector('[data-new-arc]');
    if (arc) arc.onclick = () => {
      const modal = dossierDialog('Nuevo arco narrativo', '<p>Todos los personajes recuperarán sus poderes por arco gastados en escenas sin arco asignado.</p><button class="hud-btn" data-renew>Iniciar arco y renovar usos</button><p class="dossier-error" role="alert"></p>');
      modal.querySelector('[data-renew]').onclick = () => {
        try { beginUnassignedArc(store); modal.remove(); }
        catch (error) { modal.querySelector('[role=alert]').textContent = error.message; }
      };
    };
    const clearBtn = this.container.querySelector('#clear_log_btn');
    if (clearBtn) {
      clearBtn.disabled = !isKeeper;
      clearBtn.onclick = () => {
        store.update({ logs: store.state.logs.filter(row => row.resolution?.phase === 'roll' || row.resolution?.replies?.some(r => !r.outcome)) });
      };
    }
  }

  getBadgeClass(type) {
    if (!type) return '';
    const t = type.toLowerCase();
    if (t.includes('critical')) return 'log-critical';
    if (t.includes('success_with_hope')) return 'log-success-hope';
    if (t.includes('success_with_fear')) return 'log-success-fear';
    if (t.includes('failure_with_hope')) return 'log-failure-hope';
    if (t.includes('failure_with_fear')) return 'log-failure-fear';
    if (t.includes('keeper_move') || t.includes('threat')) return 'log-keeper';
    if (t.includes('damage')) return 'log-damage';
    return '';
  }
}
