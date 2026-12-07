// Ancestry, Community, Class, Subclass and its rank on a character, chosen from the Corebook lists
// (user request, v2.67.0: «permite seleccionar clase / subclase en el token … ofrece un selector, no
// texto libre, lo mismo para community y ancestry»). The table builds the character's cards from
// these fields (loadoutCards.characterCards): the class feature, the Hope or Effort Feature, the
// subclass features up to the rank, the Resolve Moves of a Sleeping character, the Ancestry Gifts
// and the Community feature. The picker lists the cards the choice gives.
import { characterCards, classOf, ancestryOf, subclassRank } from './loadoutCards.js';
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
  const list = root.querySelector('[data-identity-cards]');
  const refreshCards = () => { if (list) list.innerHTML = grantedCardsHTML(token, readIdentity(root), data); };
  classSelect?.addEventListener('change', () => {
    const cls = find(data.classes, classSelect.value), names = subclassesOf(cls, token.path), keep = names.includes(subSelect.value) ? subSelect.value : '';
    subSelect.innerHTML = options(names, keep, cls ? '— Sin subclase —' : '— Elige primero la clase —');
    subSelect.value = keep;
    refreshCards();
  });
  for (const key of ['subclass', 'subclassRank', 'species', 'community']) root.querySelector(`[data-identity="${key}"]`)?.addEventListener('change', refreshCards);
  refreshCards();
}
