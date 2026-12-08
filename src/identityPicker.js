// Ancestry, Community, Class, Subclass and its rank on a character, chosen from the Corebook lists
// (user request, v2.67.0: «permite seleccionar clase / subclase en el token … ofrece un selector, no
// texto libre, lo mismo para community y ancestry»). The table builds the character's cards from
// these fields (loadoutCards.characterCards): the class feature, the Hope or Effort Feature, the
// subclass features up to the rank, the Resolve Moves of a Sleeping character, the Ancestry Gifts
// and the Community feature. The picker lists the cards the choice gives.
import { characterCards, classOf, ancestryOf, subclassRank, loadoutNames, vaultNames, loadoutCap } from './loadoutCards.js';
import { powerDomains } from './advancement.js';
import { escapeHTML as e } from './ui.js';

export const RANKS = ['Foundation', 'Specialization', 'Mastery'];
export const IDENTITY_KEYS = ['species', 'community', 'characterClass', 'subclass', 'subclassRank'];
const lower = value => String(value ?? '').trim().toLowerCase();
const find = (list = [], value) => list.find(item => lower(item.name) === lower(value) || lower(item.id) === lower(value)) || null;

// The subclasses of a class on that Path (the Sleeping list for a Sleeping character).
export function subclassesOf(cls, path) {
  if (!cls) return [];
  const list = path === 'Sleeping' ? cls.sleepingSubclasses || cls.sleepingRules?.subclasses : cls.awakenedSubclasses;
  return (list || []).map(b => b.name).filter(Boolean);
}

// The token's current choices, as the names the lists use ('' when not set or unknown).
export function currentIdentity(token, data) {
  const cls = classOf(token, data);
  const subclass = subclassesOf(cls, token?.path).find(name => lower(name) === lower(token?.subclass) || lower(token?.subclass).startsWith(lower(name) + ' (')) || '';
  return {
    species: ancestryOf(token, data)?.name || '',
    community: find(data.communities, token?.community)?.name || '',
    characterClass: cls?.name || '',
    subclass,
    subclassRank: RANKS[Math.min(2, subclassRank(token))],
  };
}

const options = (names, chosen, none) => [`<option value="" ${chosen ? '' : 'selected'}>${e(none)}</option>`,
  ...names.map(name => `<option value="${e(name)}" ${name === chosen ? 'selected' : ''}>${e(name)}</option>`)].join('');
const select = (label, key, inner, extra = '') => `<label class="dossier-field sheet-full"><span>${e(label)}</span><vf-select class="hud-select" data-identity="${key}" aria-label="${e(label)}">${inner}</vf-select>${extra}</label>`;

// The fields for the dossier. `data` null (the rules are still loading): the current values only.
export function identityFieldsHTML(token, data) {
  if (!data) {
    const only = key => `<option value="${e(token[key] || '')}" selected>${e(token[key] || '…')}</option>`;
    return select('Clase', 'characterClass', only('characterClass')) + select('Subclase', 'subclass', only('subclass')) + select('Rango de subclase', 'subclassRank', `<option value="${RANKS[Math.min(2, subclassRank(token))]}" selected>${RANKS[Math.min(2, subclassRank(token))]}</option>`)
      + select('Ancestry', 'species', only('species')) + select('Community', 'community', only('community'));
  }
  const now = currentIdentity(token, data), cls = find(data.classes, now.characterClass);
  // A free text the lists do not know is kept until another choice replaces it.
  const keep = (key, known) => token[key] && !known ? `<small class="dossier-muted">Ahora: «${e(token[key])}» (no está en el Corebook)</small>` : '';
  return select('Clase', 'characterClass', options(data.classes.map(c => c.name), now.characterClass, '— Sin clase —'), keep('characterClass', now.characterClass))
    + veilFieldHTML(token, now.characterClass, data)
    + select('Subclase', 'subclass', options(subclassesOf(cls, token.path), now.subclass, cls ? '— Sin subclase —' : '— Elige primero la clase —'), keep('subclass', now.subclass))
    + select('Rango de subclase', 'subclassRank', RANKS.map(r => `<option value="${r}" ${r === now.subclassRank ? 'selected' : ''}>${r}</option>`).join(''))
    + select('Ancestry', 'species', options(data.ancestries.map(a => a.name), now.species, '— Sin ancestry —'), keep('species', now.species))
    + select('Community', 'community', options(data.communities.map(c => c.name), now.community, '— Sin community —'), keep('community', now.community));
}

// What the picker says now.
export function readIdentity(root) {
  return Object.fromEntries(IDENTITY_KEYS.map(key => [key, root.querySelector(`[data-identity="${key}"]`)?.value ?? '']));
}

// The patch for the token: only what changed, so a free text nobody touched is kept.
export function identityPatch(token, picked, data) {
  if (!data) return {};
  const now = currentIdentity(token, data), patch = {};
  for (const key of IDENTITY_KEYS) if (key in picked && picked[key] !== now[key]) patch[key] = picked[key];
  return patch;
}

// The cards these choices give (class, subclass, moves, Gifts, Community).
export function grantedCards(token, picked, data) {
  if (!data) return [];
  const rank = Math.max(0, RANKS.indexOf(picked.subclassRank));
  const draft = { ...token, ...picked, isPlayer: true, advancement: { ...(token.advancement || {}), subclassUpgrades: rank } };
  const kinds = { feature: 'Clase', move: 'Resolve Move', ancestry: 'Ancestry', community: 'Community' };
  const cards = characterCards(draft, data).filter(c => kinds[c.kind]).map(c => ({ name: c.name, kind: kinds[c.kind], subtitle: c.subtitle }));
  // Passive Gifts are not cards in the hand, but the character has them too.
  const ancestry = find(data.ancestries, picked.species);
  for (const gift of ancestry?.gifts || []) if (!cards.some(c => c.kind === 'Ancestry' && c.name === gift.name)) cards.push({ name: gift.name, kind: 'Ancestry', subtitle: `Ancestry · ${ancestry.name} · pasivo` });
  return cards;
}
export function grantedCardsHTML(token, picked, data) {
  const cards = grantedCards(token, picked, data);
  return cards.length
    ? `<span>Cartas que recibe</span><ul>${cards.map(c => `<li><b>${e(c.name)}</b> <small class="dossier-muted">${e(c.subtitle || c.kind)}</small></li>`).join('')}</ul>`
    : '<p class="dossier-muted">Elige clase, ancestry y community para ver las cartas que reciben.</p>';
}

// Wires the picker: the subclass list follows the class; the card list follows every choice.
export function bindIdentity(root, token, data) {
  if (!data) return;
  const classSelect = root.querySelector('[data-identity="characterClass"]'), subSelect = root.querySelector('[data-identity="subclass"]');
  const list = root.querySelector('[data-identity-cards]'), powers = root.querySelector('[data-domain-powers]');
  const veilField = root.querySelector('[data-veil-field]'), veilSelect = root.querySelector('[data-identity-veil]');
  let shownDomains = '';
  const refreshPowers = () => {
    if (veilField) veilField.hidden = !isMystic(classSelect?.value, data);
    if (!powers) return;
    const picked = readIdentity(root), veil = veilSelect?.value || '', key = identityDomains(picked, data, token.path, veil).join('&');
    // The ticks are kept while the Domains stay the same.
    const ticks = key === shownDomains ? [...powers.querySelectorAll('[data-domain-power]:checked')].map(i => i.dataset.domainPower) : null;
    powers.innerHTML = domainPowersHTML(token, picked, data, veil, ticks);
    powers.hidden = !powers.innerHTML;
    shownDomains = key;
  };
  powers?.addEventListener('change', () => { const count = powers.querySelector('[data-domain-count]'); if (count) count.textContent = `Marcados: ${powers.querySelectorAll('[data-domain-power]:checked').length}`; });
  veilSelect?.addEventListener('change', refreshPowers);
  const refreshCards = () => { if (list) list.innerHTML = grantedCardsHTML(token, readIdentity(root), data); refreshPowers(); };
  classSelect?.addEventListener('change', () => {
    const cls = find(data.classes, classSelect.value), names = subclassesOf(cls, token.path), keep = names.includes(subSelect.value) ? subSelect.value : '';
    subSelect.innerHTML = options(names, keep, cls ? '— Sin subclase —' : '— Elige primero la clase —');
    subSelect.value = keep;
    refreshCards();
  });
  for (const key of ['subclass', 'subclassRank', 'species', 'community']) root.querySelector(`[data-identity="${key}"]`)?.addEventListener('change', refreshCards);
  refreshCards();
}

// ---------------------------------------------------------------------------------------------
// Domain Powers follow the Class (v2.68.4, user report: «cambiar la clase no cambia los poderes de
// dominio al modificar un token»). An Awakened character draws its Powers from two Domains, as in
// the creator: the Class's pair; a Mystic, Neural and its Veil Alignment (Lux or Void); a Vanguard,
// Neural and the Domain of its branch. When the choice changes those Domains, the picker lists the
// Powers of the new ones (up to the character's level): those it already knows stay ticked, the
// rest of the count is ticked in level order, and the Keeper adjusts it. Saving rewrites the
// Domain line, the Loadout (up to its cap) and the Vault; Powers outside the new Domains go.
export const VEILS = ['Lux', 'Void'];
const VANGUARD_BRANCH = { 'Ghost Blade': 'Void', 'Kinetic Echo': 'Kinetic', 'Pure Conduit': 'Lux' };
const baseSub = name => String(name ?? '').replace(/\s*\(.*\)\s*$/, '').trim();
const fieldsOf = token => token?.sourceCharacter?.document?.fields || token?.sheetFields || {};
const writable = token => token.sourceCharacter?.document?.fields || (token.sheetFields ||= {});

// The Veil Alignment written on the sheet (Mystic), '' when none.
export function currentVeil(token) {
  const ref = String(fieldsOf(token).a_domain_ref ?? '');
  // Without the explicit line, the Lux or Void of a Mystic's Domains (another Class's do not count).
  const mystic = /\bmystic\b/i.test(`${token?.characterClass || ''} ${token?.roleTag || ''}`);
  return (/Veil Alignment\s*[—-]\s*(Lux|Void)/i.exec(ref)?.[1] || (mystic && /\b(Lux|Void)\b/i.exec(ref.split(' · ')[0])?.[1]) || '').replace(/^./, c => c.toUpperCase());
}
const isMystic = (name, data) => find(data?.classes, name)?.id === 'mystic';
function veilFieldHTML(token, className, data) {
  if (token?.path === 'Sleeping') return '';
  const veil = currentVeil(token);
  return `<label class="dossier-field sheet-full" data-veil-field ${isMystic(className, data) ? '' : 'hidden'}><span>Veil Alignment</span><vf-select class="hud-select" data-identity-veil aria-label="Veil Alignment">${options(VEILS, veil, '— Elige Lux o Void —')}</vf-select></label>`;
}

// The two Domains of a choice ([] for a Sleeping character, who has no Loadout).
export function identityDomains(picked, data, path, veil = '') {
  if (path === 'Sleeping' || !data) return [];
  const cls = find(data.classes, picked.characterClass);
  if (!cls) return [];
  if (cls.id === 'mystic') return ['Neural', VEILS.includes(veil) ? veil : ''].filter(Boolean);
  if (cls.id === 'vanguard') return ['Neural', VANGUARD_BRANCH[baseSub(picked.subclass)]].filter(Boolean);
  return (cls.domainList || []).slice(0, 2);
}
const sameDomains = (a, b) => a.length === b.length && a.every(d => b.includes(d));

// The Powers the character knows (Loadout, then Vault), as the catalog has them.
function knownPowers(token, data) {
  const names = [...loadoutNames(token), ...vaultNames(token)].map(lower);
  return names.map(n => data.powers.find(p => lower(p.n) === n)).filter(Boolean);
}

// What the picker offers for these choices, or null when the Domains do not change.
export function domainPowerChoice(token, picked, data, veil = currentVeil(token)) {
  if (!data || token?.path === 'Sleeping') return null;
  const domains = identityDomains(picked, data, token.path, veil);
  const extra = token.advancement?.multiclass?.domain;
  const current = powerDomains(token, data).filter(d => d !== extra);
  if (!domains.length || sameDomains(domains, current)) return null;
  const level = Number(token.level) || 1, allowed = extra && !domains.includes(extra) ? [...domains, extra] : domains;
  const candidates = data.powers.filter(p => allowed.includes(p.d) && p.l <= (p.d === extra && !domains.includes(extra) ? Math.ceil(level / 2) : level))
    .sort((a, b) => a.l - b.l || domains.indexOf(a.d) - domains.indexOf(b.d) || a.n.localeCompare(b.n));
  const known = knownPowers(token, data), kept = known.filter(p => allowed.includes(p.d)).map(p => p.n);
  const need = Math.max(2, known.length);
  // Fill the count in level order, alternating the two Domains.
  const ticked = [...kept];
  for (let l = 1; ticked.length < need && l <= level; l++) {
    const pools = domains.map(d => candidates.filter(p => p.d === d && p.l === l && !ticked.includes(p.n)));
    for (let i = 0; ticked.length < need && pools.some(pool => pool.length); i++) { const pool = pools[i % pools.length]; if (pool.length) ticked.push(pool.shift().n); }
  }
  return { domains, complete: domains.length === 2, candidates, ticked, need, cap: loadoutCap(token), removed: known.filter(p => !allowed.includes(p.d)).map(p => p.n) };
}

export function domainPowersHTML(token, picked, data, veil = currentVeil(token), keepTicked = null) {
  const choice = domainPowerChoice(token, picked, data, veil);
  if (!choice) return '';
  if (!choice.complete) return `<span>Poderes de dominio</span><p class="dossier-muted">${isMystic(picked.characterClass, data) ? 'Elige el Veil Alignment (Lux o Void) para ver los Poderes de sus Dominios.' : 'Elige la subclase para saber su segundo Dominio.'}</p>`;
  const ticked = keepTicked ? choice.candidates.map(p => p.n).filter(n => keepTicked.includes(n)) : choice.ticked;
  return `<span>Poderes de dominio · ${e(choice.domains.join(' & '))}</span>
    <p class="dossier-muted">Al guardar, los Poderes marcados sustituyen a los actuales: los primeros ${choice.cap} van al Loadout y el resto al Vault.${choice.removed.length ? ` Salen: ${e(choice.removed.join(', '))}.` : ''}</p>
    <div class="identity-powers">${choice.candidates.map(p => `<label class="identity-power"><input type="checkbox" data-domain-power="${e(p.n)}" ${ticked.includes(p.n) ? 'checked' : ''}> <b>${e(p.n)}</b> <small class="dossier-muted">${e(p.d)} · L${p.l}${p.t ? ' · ' + e(p.t) : ''}</small></label>`).join('')}</div>
    <p class="dossier-muted" data-domain-count>Marcados: ${ticked.length}</p>`;
}

// What the Domain section says now: null when the Domains do not change.
export function readDomainPowers(root, token, data) {
  const box = root.querySelector('[data-domain-powers]');
  if (!box || !box.querySelector('[data-domain-power]')) return null;
  const veil = root.querySelector('[data-identity-veil]')?.value || '';
  const domains = identityDomains(readIdentity(root), data, token.path, veil);
  return { domains, veil, chosen: [...box.querySelectorAll('[data-domain-power]:checked')].map(input => input.dataset.domainPower) };
}

// Writes the new Domains and Powers on a copy of the actor (its sheet fields).
export function applyDomainPowers(source, data, { domains, veil = '', chosen = [] }) {
  const token = structuredClone(source), f = writable(token);
  if (domains.length < 2) throw new Error('Faltan los Dominios del personaje (elige el Veil Alignment o la subclase).');
  const loadout = loadoutNames(source).map(lower), cap = loadoutCap(source);
  const powers = [...new Set(chosen)].map(name => data.powers.find(p => p.n === name)).filter(Boolean)
    // What was in the Loadout stays there first.
    .sort((a, b) => Number(!loadout.includes(lower(a.n))) - Number(!loadout.includes(lower(b.n))));
  for (const key of Object.keys(f).filter(k => /^a_pwr_\d+_/.test(k))) delete f[key];
  powers.slice(0, cap).forEach((p, i) => Object.assign(f, { [`a_pwr_${i}_n`]: p.n, [`a_pwr_${i}_d`]: [p.d, `L${p.l}`, p.t, p.cost, p.dc].filter(Boolean).join(' · ') + `\n${String(p.txt ?? '').trim()}`, [`a_pwr_${i}_rc`]: String(p.rc ?? 0).trim() }));
  f.a_vault = powers.slice(cap).map(p => `${p.d} · L${p.l} · ${p.n}`).join('\n');
  const multi = token.advancement?.multiclass?.domain;
  f.a_domain_ref = [domains.join(' & '), domains[0] === 'Neural' && VEILS.includes(veil) && domains[1] === veil && `Veil Alignment — ${veil}`, multi && `Multiclass Domain — ${multi}`].filter(Boolean).join(' · ');
  return token;
}
