// Printable Domain Power cards: every Power of the seven Domains (Corebook 12.7, ch. 19), as
// poker-size cards (63 × 88 mm), nine to an A4 sheet with cut marks, and one A4 sheet of backs.
// The card text is a direct summary of each Power (scripts/domain-card-text/, English and
// Spanish, every mechanic kept, no flavour); the paintings are the VTT's card art (powerArt).
//
//   node scripts/print-domain-cards.mjs [output folder] [--lang en|es]   (default: print/, both)
//
// Writes Veilfarers_Domain_Cards_A4_EN.pdf and _ES.pdf (fronts, each Domain starts on its own
// page) and Veilfarers_Domain_Cards_Backs_A4.pdf (one sheet of nine backs, for the reverse).
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { CREATOR_DATA } from '../src/creator/creatorData.js';
import { powerArt, DOMAIN_COLORS } from '../src/loadoutCards.js';
import { cardText } from './domain-card-text/index.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = resolve(new URL('..', import.meta.url).pathname);
const args = process.argv.slice(2);
const langArg = args.includes('--lang') ? args[args.indexOf('--lang') + 1] : null;
const LANGS = langArg ? [langArg] : ['en', 'es'];
const outDir = resolve(args.find((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--lang') || join(root, 'print'));
mkdirSync(outDir, { recursive: true });
const asset = path => pathToFileURL(join(root, 'public', path)).href;

const DOMAINS = Object.keys(DOMAIN_COLORS);
// Light Domain colours carry dark lettering.
const INK = { Lux: '#1b1606', Social: '#2a0c13' };
const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// The summaries: one paragraph per line, **bold** labels.
const rich = value => esc(value).split('\n').filter(line => line.trim()).map(line => `<p>${line.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p>`).join('');
// Card furniture per language. Rule terms (Spell, Hope, Stress, DC…) stay in English.
const WORDS = {
  en: { level: 'Level', continued: 'continued', cost: value => value },
  es: { level: 'Nivel', continued: 'continúa', cost: value => ({
    '5 Hope + 5 Stress to begin': '5 Hope + 5 Stress al empezar',
    '1 Stress per day of maintenance': '1 Stress al día de mantenimiento',
    '1 Stress per week of maintenance': '1 Stress a la semana de mantenimiento',
    'Requires materials worth 25 Credits (WT5).': 'Materiales: 25 Credits (WT5)',
    '3 Hope + 1 HP per participant per week': '3 Hope + 1 HP por participante y semana',
    '2 Hope to begin': '2 Hope al empezar',
    'All remaining Hope (minimum 5)': 'Toda tu Hope (mín. 5)',
  })[value] || value },
};

function picture(power) {
  const art = powerArt(power);
  if (!art.illustration) return '';
  // A 3 × 3 painted sheet shows one square cell; a single painting is already square.
  const cell = Number.isInteger(art.cell) ? art.cell : -1;
  return `<div class="art"><img src="${asset(art.illustration)}" data-cell="${cell}"></div>`;
}

function card(power, lang) {
  const words = WORDS[lang], text = cardText(power)?.[lang === 'es' ? 1 : 0];
  if (!text) throw new Error(`Sin resumen: ${power.d} · ${power.n}`);
  const color = DOMAIN_COLORS[power.d], ink = INK[power.d] || '#ffffff';
  const type = lang === 'es' ? power.t.replace('segments', 'segmentos') : power.t;
  const meta = [type, words.cost(power.cost), power.dc, `RC ${power.rc}`].filter(value => value && value !== '—').map(esc).join(' · ');
  return `<article class="card" data-domain="${esc(power.d)}" style="--domain:${color};--ink:${ink}">
    <header><img class="flag" src="${asset(`/assets/cards/domain-${power.d.toLowerCase()}-flag.png`)}"><h2><span class="name">${esc(power.n)}</span><small class="part"></small></h2><span class="level">${power.l}</span></header>
    ${picture(power)}
    <div class="meta">${meta}</div>
    <div class="text">${rich(text)}</div>
    <footer><span>${esc(power.d)} · ${words.level} ${power.l} · ${esc(power.tier)}</span><span>Veilfarers · Corebook 12.7</span></footer>
  </article>`;
}

// The cards go to a staging area; the page fits each one, splits the longest, then lays out the
// A4 sheets (each Domain starts on a new sheet).
const powers = DOMAINS.flatMap(domain => CREATOR_DATA.powers.filter(power => power.d === domain).sort((a, b) => a.l - b.l));
const staging = lang => `<div id="staging" data-continued="${esc(WORDS[lang].continued)}">${powers.map(power => card(power, lang)).join('')}</div>`;

const style = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Rajdhani:wght@600;700&display=swap');
@page { size: A4; margin: 0 }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact }
html, body { margin: 0; background: #fff }
.sheet { width: 210mm; height: 297mm; position: relative; page-break-after: always; overflow: hidden }
.grid { position: absolute; left: 10.5mm; top: 16.5mm; width: 189mm; height: 264mm; display: grid; grid-template-columns: repeat(3, 63mm); grid-template-rows: repeat(3, 88mm) }
/* Cut marks: lines along every card edge, outside the grid. */
.sheet::before, .sheet::after { content: ''; position: absolute; pointer-events: none }
.sheet::before { left: 0; right: 0; top: 16.5mm; height: 264mm; background:
  linear-gradient(#999,#999) 0 0/8mm .2mm no-repeat, linear-gradient(#999,#999) 0 88mm/8mm .2mm no-repeat, linear-gradient(#999,#999) 0 176mm/8mm .2mm no-repeat, linear-gradient(#999,#999) 0 264mm/8mm .2mm no-repeat,
  linear-gradient(#999,#999) 100% 0/8mm .2mm no-repeat, linear-gradient(#999,#999) 100% 88mm/8mm .2mm no-repeat, linear-gradient(#999,#999) 100% 176mm/8mm .2mm no-repeat, linear-gradient(#999,#999) 100% calc(264mm - .2mm)/8mm .2mm no-repeat }
.sheet::after { top: 0; bottom: 0; left: 10.5mm; width: 189mm; background:
  linear-gradient(#999,#999) 0 0/.2mm 14mm no-repeat, linear-gradient(#999,#999) 63mm 0/.2mm 14mm no-repeat, linear-gradient(#999,#999) 126mm 0/.2mm 14mm no-repeat, linear-gradient(#999,#999) calc(189mm - .2mm) 0/.2mm 14mm no-repeat,
  linear-gradient(#999,#999) 0 100%/.2mm 14mm no-repeat, linear-gradient(#999,#999) 63mm 100%/.2mm 14mm no-repeat, linear-gradient(#999,#999) 126mm 100%/.2mm 14mm no-repeat, linear-gradient(#999,#999) calc(189mm - .2mm) 100%/.2mm 14mm no-repeat }
.card { width: 63mm; height: 88mm; position: relative; display: flex; flex-direction: column; overflow: hidden; background: #fbfaf7;
  border: 1.6mm solid var(--domain); outline: .1mm solid #c8c8c8; font-family: Inter, sans-serif; color: #17151c }
header { position: relative; flex: none; min-height: 8.2mm; padding: .9mm 7mm .9mm 9.4mm; background: var(--domain); color: var(--ink); display: flex; align-items: center }
header h2 small { font-size: 7.5pt; margin-left: 1.2mm; opacity: .85 }
#staging { width: 63mm }
header h2 { margin: 0; font: 700 11pt/1 Rajdhani, sans-serif; letter-spacing: .02em; text-transform: uppercase }
header .flag { position: absolute; left: .2mm; top: -.3mm; height: 12.5mm; z-index: 2 }
header .level { position: absolute; right: 1mm; top: 50%; transform: translateY(-50%); width: 5.4mm; height: 5.4mm; border-radius: 50%; border: .3mm solid var(--ink);
  display: grid; place-items: center; font: 700 9pt/1 Rajdhani, sans-serif }
.art { position: relative; flex: none; height: var(--art-h); overflow: hidden; border-bottom: .3mm solid var(--domain); background: #222 }
.art img { position: absolute; display: block }
.card:not(:has(.art)) .meta { padding-left: 9.6mm }
.meta { flex: none; padding: .9mm 1.8mm .5mm; font: 600 6pt/1.25 Inter, sans-serif; color: var(--domain); text-transform: uppercase; letter-spacing: .03em; filter: brightness(.8) }
.text { flex: 1 1 auto; min-height: 0; padding: .4mm 1.8mm 0; font-size: var(--fs); line-height: 1.24; hyphens: auto; text-align: left }
.text p { margin: 0 0 .32em }
.text b { font-weight: 700 }
footer { flex: none; display: flex; justify-content: space-between; gap: 1mm; padding: .5mm 1.8mm .7mm; font: 600 4.6pt/1 Inter, sans-serif; color: #6c6875; text-transform: uppercase; letter-spacing: .04em; border-top: .2mm solid #ddd }
.back { width: 63mm; height: 88mm; outline: .1mm solid #c8c8c8; background: #0b0717 url('${asset('/assets/cards/card-back.webp')}') center/cover no-repeat }
`;

// Each card gets the biggest painting and lettering that still fit, so long Powers stay readable.
// A Power that would need lettering below 6 pt is split into numbered cards (1/2, 2/2…): the
// painting and the opening on the first, the rest of the text on the next one.
const layout = () => {
  const ART = [30, 27, 24, 21, 18, 15, 12], SIZES = [8.2, 7.8, 7.4, 7, 6.6, 6.3, 6];
  const continued = document.getElementById('staging').dataset.continued;
  const fits = card => { const text = card.querySelector('.text'); return text.scrollHeight <= text.clientHeight + 0.5; };
  const setArt = (card, height) => {
    const art = card.querySelector('.art');
    if (!art) return;
    if (!height) { art.remove(); return; }
    card.style.setProperty('--art-h', height + 'mm');
    // The visible slice is the middle of the square painting.
    const img = art.querySelector('img'), side = art.clientWidth, cell = Number(img.dataset.cell), shift = (side - art.clientHeight) / 2;
    if (cell >= 0) { img.style.width = side * 3 + 'px'; img.style.left = -(cell % 3) * side + 'px'; img.style.top = -(Math.floor(cell / 3) * side + shift) + 'px'; }
    else { img.style.width = side + 'px'; img.style.left = '0'; img.style.top = -shift + 'px'; }
  };
  const tryFit = (card, arts) => {
    // Lettering first: the largest size that fits with some painting, then the tallest painting.
    for (const size of SIZES) { card.style.setProperty('--fs', size + 'pt'); for (const height of arts) { setArt(card, height); if (fits(card)) return true; } }
    return false;
  };
  // Sentence pieces of the text, keeping its paragraphs; a cut never falls inside <b> or <i>.
  const pieces = card => [...card.querySelectorAll('.text p')].flatMap((p, index) => {
    const out = []; let start = 0; const html = p.innerHTML;
    for (const match of html.matchAll(/[.!?:](?:<\/[bi]>)?\s+/g)) {
      const end = match.index + match[0].length, head = html.slice(0, end);
      if ((head.match(/<[bi]>/g) || []).length !== (head.match(/<\/[bi]>/g) || []).length) continue;
      out.push({ index, html: html.slice(start, end) }); start = end;
    }
    out.push({ index, html: html.slice(start) });
    return out.filter(piece => piece.html.trim());
  });
  const write = (card, list) => {
    const text = card.querySelector('.text'); text.innerHTML = '';
    let last = null, p = null;
    for (const piece of list) { if (piece.index !== last) { p = document.createElement('p'); text.append(p); last = piece.index; } p.innerHTML += piece.html; }
  };
  const result = [];
  for (const card of [...document.querySelectorAll('#staging .card')]) {
    if (tryFit(card, ART)) { result.push(card); continue; }
    // Split: the first card keeps a 21 mm painting at 6.6 pt; each next card is text only.
    const all = pieces(card), parts = [];
    let rest = all, current = card;
    while (rest.length) {
      const first = !parts.length;
      if (!first) { const previous = current; current = card.cloneNode(true); previous.after(current); current.querySelector('.art')?.remove(); current.querySelector('.meta').textContent = continued; }
      // The part label is set before fitting: it can make a long title take two lines.
      current.querySelector('.part').textContent = `${parts.length + 1}/${parts.length + 2}`;
      if (first) { setArt(current, 21); current.style.setProperty('--fs', '6.6pt'); }
      else current.style.setProperty('--fs', '6.6pt');
      let count = rest.length;
      write(current, rest);
      while (count > 1 && !fits(current)) write(current, rest.slice(0, --count));
      parts.push(current); rest = rest.slice(count);
    }
    parts.forEach((part, index) => { part.querySelector('.part').textContent = `${index + 1}/${parts.length}`; if (index || !fits(part)) tryFit(part, index ? [0] : [21, 18, 15, 12]); result.push(part); });
  }
  // Sheets of nine, a new sheet for each Domain.
  const body = document.body; let grid = null, domain = null, count = 0;
  for (const card of result) {
    if (card.dataset.domain !== domain || count === 9) {
      const sheet = document.createElement('section'); sheet.className = 'sheet';
      grid = document.createElement('div'); grid.className = 'grid'; sheet.append(grid); body.append(sheet);
      domain = card.dataset.domain; count = 0;
    }
    grid.append(card); count++;
  }
  document.getElementById('staging').remove();
  return result.map(card => ({ name: card.querySelector('.name').textContent, part: card.querySelector('.part').textContent, fs: getComputedStyle(card.querySelector('.text')).fontSize, art: !!card.querySelector('.art'), overflow: !fits(card) }));
};

async function render(html, file, adjust, lang = 'en') {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const tab = await browser.newPage();
  // Loaded from a file, so the page may read the card art from public/ (file:// URLs).
  const page = join(outDir, '.print-' + Date.now() + '.html');
  writeFileSync(page, `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>${style}</style></head><body>${html}</body></html>`);
  await tab.goto(pathToFileURL(page).href, { waitUntil: 'networkidle' });
  await tab.evaluate(() => Promise.all([...document.images].map(img => img.decode().catch(() => { throw new Error('No carga ' + img.src); }))));
  unlinkSync(page);
  // Each painting becomes its own JPEG (a cell of a 3 × 3 sheet is cut out), so the PDF does not
  // carry the whole sheet once per card.
  await tab.evaluate(() => {
    const cache = new Map();
    for (const img of document.querySelectorAll('.art img')) {
      const cell = Number(img.dataset.cell), key = img.src + '#' + cell;
      if (!cache.has(key)) {
        const side = cell >= 0 ? img.naturalWidth / 3 : img.naturalWidth, out = Math.min(side, 520);
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = out;
        const x = cell >= 0 ? (cell % 3) * side : 0, y = cell >= 0 ? Math.floor(cell / 3) * side : 0;
        canvas.getContext('2d').drawImage(img, x, y, side, side, 0, 0, out, out);
        cache.set(key, canvas.toDataURL('image/jpeg', 0.86));
      }
      img.src = cache.get(key); img.dataset.cell = '-1';
    }
  });
  await tab.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
  await tab.evaluate(() => document.fonts.ready);
  const report = adjust ? await tab.evaluate(layout) : null;
  const sheets = await tab.evaluate(() => document.querySelectorAll('.sheet').length);
  await tab.pdf({ path: file, format: 'A4', printBackground: true, preferCSSPageSize: true });
  await browser.close();
  return { report, sheets };
}

for (const lang of LANGS) {
  const file = `Veilfarers_Domain_Cards_A4_${lang.toUpperCase()}.pdf`;
  const { report, sheets } = await render(staging(lang), join(outDir, file), true, lang);
  const small = report.filter(card => parseFloat(card.fs) < 9.8), split = report.filter(card => card.part);
  const overflow = report.filter(card => card.overflow);
  writeFileSync(join(outDir, `domain-cards-report-${lang}.json`), JSON.stringify(report, null, 1));
  console.log(`${file}: ${powers.length} Poderes, ${report.length} cartas en ${sheets} hojas A4`);
  console.log(`  Letra: ${Object.entries(report.reduce((all, card) => ({ ...all, [card.fs]: (all[card.fs] || 0) + 1 }), {})).map(([size, n]) => `${(parseFloat(size) * 0.75).toFixed(1)} pt ×${n}`).join(', ')}; menos de 7.4 pt: ${small.length}; desbordadas: ${overflow.length}`);
  console.log(`  Partidas en varias cartas: ${split.map(card => `${card.name} ${card.part}`).join(', ') || 'ninguna'}`);
  if (overflow.length) { console.log(overflow.map(card => card.name).join(', ')); process.exitCode = 1; }
}
await render(`<section class="sheet"><div class="grid">${'<div class="back"></div>'.repeat(9)}</div></section>`, join(outDir, 'Veilfarers_Domain_Cards_Backs_A4.pdf'), false);
console.log(`→ ${outDir}`);
