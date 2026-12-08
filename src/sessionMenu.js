// The session menu (v2.68.0, user request: «todos estos indicadores metelos en el botón de estado
// de sesión, con desplegable, y opción de archivo personal que abriría la actual ventana»).
// The header's account button shows the session state and opens a drop-down with everything the
// session strip had (state, room, invitation, Copiar, Invitar, Tripulación, Tokens, Unirse) and
// «Archivo personal», the window the button opened before. The strip's buttons are moved, not
// copied: every handler the app already has keeps working. The middle of the header is left to
// the round tracker.
import { store } from './state.js';
import { account } from './cloudAccount.js';
import { connectionDisplay } from './runtimeMode.js';

let current = null;

export function mountSessionMenu({ openArchive } = {}) {
  const button = document.getElementById('session_account'), strip = document.querySelector('.session-strip');
  if (!button || !strip || button.dataset.sessionMenu) return current;
  button.dataset.sessionMenu = 'true';
  button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-controls', 'session_menu');
  if (!button.querySelector('.account-caret')) button.insertAdjacentHTML('beforeend', '<span class="account-caret" aria-hidden="true">▾</span>');
  const copy = button.querySelector('.account-copy small');
  if (copy && !copy.querySelector('[data-session-badge]')) copy.insertAdjacentHTML('beforeend', '<span class="account-session" data-session-badge></span>');

  const pop = document.createElement('div');
  pop.id = 'session_menu'; pop.className = 'session-menu-pop'; pop.hidden = true;
  pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Sesión');
  pop.innerHTML = '<div class="sm-eyebrow">Sesión</div><div class="sm-body"></div><div class="sm-foot"><button type="button" class="hud-btn sm-archive" data-sm-archive><span aria-hidden="true">📁</span> <span data-sm-archive-label>Archivo personal</span></button></div>';
  strip.classList.remove('session-strip-inline'); strip.classList.add('session-strip-menu');
  pop.querySelector('.sm-body').append(strip);
  document.body.append(pop);
  // The map must not take the clicks and the wheel of the menu.
  for (const type of ['pointerdown', 'mousedown', 'dblclick']) pop.addEventListener(type, event => event.stopPropagation());
  pop.addEventListener('wheel', event => event.stopPropagation(), { passive: true });

  const place = () => {
    const rect = button.getBoundingClientRect(), width = Math.min(360, window.innerWidth - 16);
    pop.style.width = width + 'px';
    pop.style.top = Math.round(rect.bottom + 6) + 'px';
    pop.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width))) + 'px';
  };
  const open = () => { place(); pop.hidden = false; button.setAttribute('aria-expanded', 'true'); };
  const close = () => { if (pop.hidden) return; pop.hidden = true; button.setAttribute('aria-expanded', 'false'); };
  const toggle = () => (pop.hidden ? open() : close());
  button.onclick = event => { event.preventDefault(); toggle(); };
  pop.querySelector('[data-sm-archive]').onclick = () => { close(); (openArchive || (() => import('./accountUI.js').then(m => m.openAccount())))(); };
  // The buttons that open a window close the menu; Copiar and the invitation field keep it open.
  pop.addEventListener('click', event => { if (event.target.closest('#session_state, #session_crew, #session_join, #session_my_tokens, #session_map_sync')) close(); });
  window.addEventListener('pointerdown', event => { if (!pop.hidden && !pop.contains(event.target) && !button.contains(event.target)) close(); }, true);
  window.addEventListener('keydown', event => { if (event.key === 'Escape' && !pop.hidden) { close(); button.focus(); } });
  window.addEventListener('resize', () => { if (!pop.hidden) place(); });

  const badge = button.querySelector('[data-session-badge]'), archiveLabel = pop.querySelector('[data-sm-archive-label]');
  const paint = () => {
    const s = store.state, { label, detail } = connectionDisplay(s, store.sessionRole);
    if (badge) { badge.textContent = label; badge.dataset.online = String(!!s.isConnected); }
    button.dataset.session = s.isConnected ? 'online' : 'offline';
    if (badge) badge.title = `Sesión: ${label}${detail ? ` · ${detail}` : ''}`;
    archiveLabel.textContent = account.user ? 'Archivo personal' : 'Iniciar sesión · Archivo personal';
  };
  store.subscribe(paint);
  account.subscribe?.(paint);
  paint();
  current = { button, pop, open, close, toggle };
  return current;
}
