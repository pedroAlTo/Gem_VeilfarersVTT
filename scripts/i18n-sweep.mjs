// Language sweep (user: «las traducciones son inconsistentes, algunas cosas en español otras en
// inglés»). Walks the screens of the table in a real browser, once in Spanish and once in English,
// and lists the interface texts that stay in the other language: the ones the dictionary does not
// know (src/i18nDictionary.js, src/i18nMessages.js) and that read as Spanish in the English table
// or as English in the Spanish one. Rule terms of the Corebook stay in English in both languages
// (decision of 17 Nov 2026), and names, book text and what players write are never translated.
//
//   npm run test:i18n                 (starts Vite on port 5181 by itself)
//   I18N_URL=http://localhost:5173/ npm run test:i18n
//   I18N_REPORT=/tmp/i18n.json npm run test:i18n   (also writes every text it saw)
//
// It fails when a screen shows a text in the wrong language that is not on the allow list below.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright no está instalado: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}

const PORT = 5181;
let server = null;
async function startServer() {
  if (process.env.I18N_URL) return process.env.I18N_URL;
  server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
  const url = `http://localhost:${PORT}/`;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(url)).ok) return url; } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('Vite no arrancó en el puerto ' + PORT);
}
const stopServer = () => { if (server) try { process.kill(-server.pid); } catch {} };

// ── What reads as which language ────────────────────────────────────────────────────────────
// Corebook rule terms and other words that are the same in both tables.
const RULE_TERMS = ['Hope', 'Fear', 'Stress', 'Evasion', 'HP', 'Armor Slots', 'Armor', 'Thresholds', 'Threshold', 'Spotlight', 'Duality',
  'Effort', 'Resolve', 'Awakened', 'Sleeping', 'Sensor Lock', 'Melee', 'Very Close', 'Close', 'Far', 'Extreme', 'Adjacent', 'Engagement',
  'Standard', 'Long', 'Proficiency', 'Agility', 'Strength', 'Finesse', 'Instinct', 'Presence', 'Knowledge', 'Traits', 'Trait', 'Experiences',
  'Experience', 'Loadout', 'Vault', 'Recall', 'Domain', 'Tier', 'Minion', 'Major', 'Minor', 'Severe', 'Damage', 'Advantage', 'Disadvantage',
  'Keeper', 'Bear Down', 'Burnout', 'Blaze of Glory', 'Dying', 'Final', 'Critical', 'Heat', 'Hull', 'Mount Rating', 'MR', 'Shields', 'Overdrive', 'Cruise',
  // Condition names, connection slots, ship systems and drone module families of the books.
  'On Fire', 'Burned Out', 'First Bond', 'Open Debt', 'Friction', 'Weapons', 'Primary Drive', 'Sensor Array', 'Comms Array', 'Life Support',
  'Common', 'Signal and Control', 'Stealth and Evasion'];
const SPANISH = new Set(('de del la las el los con para sin una un y en al se su sus por que es no nave naves escena escenas tirada tiradas daño ficha '
  + 'añadir elige toca arma armas objetivo alcance jugador jugadores puesto mapa sesión partida personaje personajes cerrar guardar borrar crear '
  + 'editar listo ninguno ninguna nada ver mostrar ocultar más menos aquí ahora cada todo todos todas este esta estos estas hay tiene puede quitar '
  + 'mover girar altura nueva nuevo cancelar aplicar volver abrir usar tu tus mesa sala salas reparto relojes registro tripulación '
  + 'enemigo enemiga aliada aliado hostil fuera dentro tocar pulsa arrastra escala tipo nombre equipo estado estados condiciones '
  + 'casco calor babor estribor proa popa piloto artillero ingeniero sensores sigilo textos enfocar baliza bando retirar sistemas ronda '
  + 'rondas desconectado montura inicial defensa resistencia inmunidad pronombres rango subclase clase nivel cabecera planeta luna '
  + 'estrella nebulosa asteroide asteroides cinturón chatarra contacto elemento personalizada modelo libro sangrado cegado oculto').split(' '));
const ENGLISH = new Set(('the and of to with your you for from this that is are not on in at by all add remove close open save delete edit '
  + 'select choose show hide roll attack target ship player players scene map new none back next cancel apply yes no only here now each every '
  + 'move turn height type name drag tap click press out of range in your crew enemy ally hostile sheet card cards deck hand weapons weapon '
  + 'room rooms session sessions guest join create character characters list clocks log chat dice settings help sound').split(' '));
const RULE_RE = new RegExp(`\\b(${RULE_TERMS.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'g');
const words = text => text.replace(RULE_RE, ' ').toLowerCase().match(/[a-záéíóúñü]+/g) || [];
// A string reads as Spanish with an accent or ñ (outside a rule term) or a Spanish word; as English
// with English words and no Spanish one. Single words that exist in both («no», «total») are skipped.
function readsAs(text) {
  const plain = text.replace(RULE_RE, ' ');
  const list = words(text);
  const es = /[áéíóúñ¿¡]/i.test(plain) || list.some(w => SPANISH.has(w) && !ENGLISH.has(w));
  const en = list.some(w => ENGLISH.has(w) && !SPANISH.has(w));
  if (es && !en) return 'es';
  if (en && !es) return 'en';
  return null;
}

// Texts that read as the other language on purpose: proper names, book titles, codes.
const ALLOW = [
  /^VEILFARERS/i, /^Veilfarers/, /Corebook|Keeper.s Companion|Rust & Steel|Alien Species|Hearts in the Void/, /^v?\d+\.\d+/, /^VF-/,
  /^(USC |Crimson |Capt\.|Vea |Unit |Harker)/, /^(ES|EN|Español|English)$/, /^CHAT$/,
];
// Where the text is content, never interface: the table's campaign (arcs), the books' adversaries,
// ancestries and the rule text shown in a condition's tooltip.
const CONTENT = [/arc-header/, /bestiary-(source|item|heading)/, /creator-card/, /condition-choice/];
// The Starship Sheet reproduces the official sheet (HANDOVER §15), in English in both tables:
// only its Spanish additions are checked, in the English table.
const ENGLISH_SHEET = [/starship-sheet|\.ss-/];
const allowed = (t, lang) => ALLOW.some(re => re.test(t.text)) || (t.kind === 'title' || /arc-header|bestiary|creator-card/.test(t.where)) && CONTENT.some(re => re.test(t.where))
  || (lang === 'es' && ENGLISH_SHEET.some(re => re.test(t.where)));

// ── Collecting what is on screen ────────────────────────────────────────────────────────────
async function collect(page, screen) {
  return page.evaluate(async screen => {
    const { translate, EXCLUDED_ZONES } = await import('/src/i18n.js');
    const seen = new Map();
    const shown = el => {
      if (!el || !el.getClientRects().length) return false;
      const style = getComputedStyle(el);
      return style.visibility !== 'hidden' && Number(style.opacity) > 0.05;
    };
    const where = el => {
      const parts = [];
      for (let e = el; e && parts.length < 3 && e !== document.body; e = e.parentElement) {
        if (e.id) { parts.unshift('#' + e.id); break; }
        if (typeof e.className === 'string' && e.className.trim()) parts.unshift('.' + e.className.trim().split(/\s+/)[0]);
      }
      return parts.join(' ');
    };
    const add = (text, el, kind) => {
      const value = text.replace(/\s+/g, ' ').trim();
      if (!/[A-Za-zÁÉÍÓÚáéíóúñÑ]{2}/.test(value) || value.length > 300) return;
      const known = translate(value, 'en') !== null || translate(value, 'es') !== null;
      if (!seen.has(value)) seen.set(value, { text: value, known, kind, where: where(el), screen });
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.nodeType === 1 && node.closest(EXCLUDED_ZONES) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeType === 3) { if (shown(node.parentElement)) add(node.nodeValue, node.parentElement, 'text'); continue; }
      if (!shown(node)) continue;
      for (const name of ['title', 'placeholder', 'aria-label']) { const v = node.getAttribute(name); if (v) add(v, node, name); }
    }
    return [...seen.values()];
  }, screen);
}

// ── The screens ─────────────────────────────────────────────────────────────────────────────
const wait = (page, ms = 500) => page.waitForTimeout(ms);
const tryClick = async (page, selector, ms = 500) => {
  const target = page.locator(selector).first();
  if (!(await target.count()) || !(await target.isVisible().catch(() => false))) return false;
  await target.click({ timeout: 3000 }).catch(() => {});
  await wait(page, ms);
  return true;
};
const closeDialogs = async page => {
  await page.keyboard.press('Escape'); await wait(page, 250);
  await page.evaluate(() => document.querySelectorAll('.modal-close-btn, .veil-modal-close, [data-close], .dialog-close').forEach(b => { if (b.offsetParent) b.click(); }));
  await wait(page, 300);
};

const SCREENS = [
  ['Pantalla de inicio', async () => {}],
  ['Mesa · Keeper', async page => {
    await page.click('#vf-btn-guest'); await wait(page, 600);
    await page.click('#vf-btn-join-vtt'); await wait(page, 2500);
    await page.evaluate(async () => {
      const { store: s } = await import('/src/state.js'); window.__s = s; await s.ready;
      s.update({ userRole: 'keeper', dice3d: false });
    });
    await closeDialogs(page);
  }],
  ...['dice', 'sheet', 'clocks', 'ship', 'roster', 'scenes', 'handouts', 'log', 'chat'].map(tab => [`Panel · ${tab}`, async page => {
    await tryClick(page, `.tab-nav-btn[data-tab="${tab}"]`, 700);
  }]),
  ['Token seleccionado', async page => {
    await page.evaluate(() => { const s = window.__s, t = s.state.tokens.find(x => /Harker/.test(x.name)); s.update({ selectedTokenId: t.id }); });
    await wait(page, 800);
  }],
  ['Ficha completa', async page => { await tryClick(page, '#open_sheet_btn', 900); }],
  ...['Rasgos', 'Vínculos', 'Armas y equipo', 'JSON'].map(tab => [`Ficha · ${tab}`, async page => {
    await tryClick(page, `[role=tab]:has-text("${tab}"), button:has-text("${tab}")`, 600);
  }]),
  ['Estados', async page => { await closeDialogs(page); await tryClick(page, '#open_conditions_btn', 800); }],
  ['Equipo', async page => { await closeDialogs(page); await tryClick(page, '#open_equipment_btn', 800); }],
  ['Ayuda', async page => { await closeDialogs(page); await tryClick(page, '#help_btn', 900); }],
  ['Códice', async page => { await closeDialogs(page); await tryClick(page, '#rules_modal_btn', 900); }],
  ['Sesiones', async page => { await closeDialogs(page); await tryClick(page, '#network_modal_btn', 900); }],
  ['Biblioteca de adversarios', async page => {
    await closeDialogs(page); await tryClick(page, '.tab-nav-btn[data-tab="roster"]', 500);
    await tryClick(page, 'button:has-text("Biblioteca de adversarios"), button:has-text("Adversary library")', 1000);
  }],
  ['Creador de personajes', async page => {
    await closeDialogs(page); await tryClick(page, '.tab-nav-btn[data-tab="roster"]', 500);
    await tryClick(page, 'button:has-text("+ PERSONAJE"), button:has-text("+ CHARACTER")', 1200);
  }],
  ['Dron', async page => {
    await closeDialogs(page); await tryClick(page, '.tab-nav-btn[data-tab="roster"]', 500);
    await tryClick(page, 'button:has-text("+ DRON"), button:has-text("+ DRONE")', 1200);
  }],
  ['Vista de jugador', async page => {
    await closeDialogs(page);
    await page.evaluate(() => { const s = window.__s, t = s.state.tokens.find(x => /Harker/.test(x.name)); s.update({ userRole: 'player', claimedTokenId: t.id, selectedTokenId: t.id }); });
    await wait(page, 1200);
  }],
  ['Jugador · menú ⋯', async page => { await tryClick(page, '.header-hud button:has-text("⋯")', 600); }],
  ['Escena naval · Keeper', async page => {
    await closeDialogs(page);
    await page.evaluate(async () => {
      const s = window.__s; s.update({ userRole: 'keeper' });
      const { createNavalScene } = await import('/src/naval/createScene.js');
      const map = createNavalScene('Barrido de idioma');
      s.switchMap ? s.switchMap(map.id) : s.update({ activeMapId: map.id });
    });
    await wait(page, 4500);
  }],
  ['Naval · editar nave de la tripulación', async page => {
    await tryClick(page, 'button[data-nav="list"]', 400);
    await tryClick(page, '.nv-sel.own button[data-nav="editing"]', 700);
  }],
  ['Naval · nave enemiga', async page => {
    await tryClick(page, '.nv-sel.own button[data-nav="principal"]', 400);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('veil:naval-select', { detail: { id: 'skarrh' } })));
    await wait(page, 900);
  }],
  ['Naval · editar', async page => { await tryClick(page, '.nv-sel button[data-nav="editing"]', 700); }],
  ['Naval · lista', async page => {
    await tryClick(page, '.nv-sel button[data-nav="principal"]', 400);
    await tryClick(page, 'button[data-nav="list"]', 700);
    await tryClick(page, '[data-list="fleet"] > summary', 500);
  }],
  ['Naval · añadir nave', async page => {
    await tryClick(page, '.nv-sel button[data-nav="editing"]', 400);
    await tryClick(page, 'button[data-nav="addShip"]', 1200);
  }],
  ['Naval · jugador', async page => {
    await closeDialogs(page);
    await page.evaluate(() => { const s = window.__s, t = s.state.tokens.find(x => /Harker/.test(x.name)); s.update({ userRole: 'player', claimedTokenId: t.id }); });
    await wait(page, 1500);
  }],
];

async function sweep(browser, url, lang) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(lang => {
    try {
      localStorage.setItem('veil_lang', lang);
      localStorage.setItem('veil_guide_v1', JSON.stringify({ keeper: { closed: true, done: [], skipped: [] }, player: { closed: true, done: [], skipped: [] } }));
    } catch {}
  }, lang);
  await page.goto(url);
  await page.waitForSelector('#vf-btn-guest', { timeout: 30000 });
  await wait(page, 1500);
  const texts = new Map();
  for (const [screen, go] of SCREENS) {
    try { await go(page); } catch (error) { console.warn(`  ${lang} · ${screen}: ${error.message.split('\n')[0]}`); }
    for (const item of await collect(page, screen)) if (!texts.has(item.text)) texts.set(item.text, item);
  }
  await page.close();
  return { texts: [...texts.values()], errors };
}

const url = await startServer();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
let failed = false;
const report = {};
try {
  for (const lang of ['es', 'en']) {
    const { texts, errors } = await sweep(browser, url, lang);
    const other = lang === 'es' ? 'en' : 'es';
    const wrong = texts.filter(t => !t.known && !allowed(t, lang) && readsAs(t.text) === other);
    report[lang] = { seen: texts.length, wrong };
    console.log(`\n${lang.toUpperCase()}: ${texts.length} textos de interfaz · ${wrong.length} en ${other === 'es' ? 'español' : 'inglés'}`);
    for (const t of wrong) console.log(`  [${t.screen}] ${t.kind === 'text' ? '' : t.kind + ': '}${t.text}   (${t.where})`);
    if (errors.length) console.log('  errores de página:', errors.slice(0, 5));
    if (wrong.length) failed = true;
    report[lang].all = texts;
  }
  if (process.env.I18N_REPORT) writeFileSync(process.env.I18N_REPORT, JSON.stringify(report, null, 1));
} finally {
  await browser.close();
  stopServer();
}
process.exit(failed ? 1 : 0);
