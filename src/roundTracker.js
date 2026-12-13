// The round tracker (v2.68.0, user decision 7 Dec 2026): who takes part in the round and who has
// already acted. A round ends when everybody in it has held the Spotlight at least once; the next
// Spotlight then opens the following round by itself (the Keeper can also open it with a button).
//   · Player characters always take part, unless dead.
//   · Adversaries and NPCs enter when the party sees them, when the Keeper moves them, gives them
//     the Spotlight or acts with them, or (optional, per scene) when they stand in the agro area
//     around a character with no solid wall in between. Once in, they stay until the Keeper takes
//     them out or they fall: a fallen one is struck through until the round ends, then leaves.
//   · Identical Minions are shown as one group.
//   · A participant the party has not discovered yet is shown to the players as «?» / «?????».
// Fields: token.inRound, token.roundSeen (discovered), token.roundOut (taken out by the Keeper:
// it does not come back by itself; v2.68.2, also a character, e.g. a player who is away);
// map.roundRules (how adversaries enter, per scene).
import { isPartyToken } from './tokenPermissions.js';
import { isEncounterMarker } from './bestiaryProfiles.js';
import { distanceInfo } from './attackFlow.js';
import { visibleConditions } from './conditions.js';
import { isTurnClock } from './effectClocks.js';

export const DEFAULT_ROUND_RULES = Object.freeze({ seen: true, touched: true, agro: false, agroMeters: 20, agroWalls: true });
export const roundRules = map => ({ ...DEFAULT_ROUND_RULES, ...(map?.roundRules || {}) });
export const roundKeyOf = (map = {}) => `${map.id}/${map.spotlightRound || 1}`;

const dead = token => (token.conditions || []).includes('Dead');
// A character who can be in the round (the Keeper may have taken it out).
const heroEligible = (token, map) => token.mapId === map?.id && isPartyToken(token) && token.actorType !== 'drone' && !token.inReserve && !token.hidden && !dead(token);
export const isRoundHero = (token, map) => heroEligible(token, map) && !token.roundOut;
// Adversaries, NPCs and enemy drones; never an encounter marker (a narrative note on the map).
export const isRoundFoe = (token, map) => token.mapId === map?.id && !isPartyToken(token) && !token.inReserve && !isEncounterMarker(token);
// Who the Keeper can add to or take out of the round (the button on the token's bar, v2.68.2).
export const roundEligible = (token, map) => !!token && (heroEligible(token, map) || (isRoundFoe(token, map) && !dead(token)));
export const inCurrentRound = (token, map) => !!token && (isRoundHero(token, map) || (isRoundFoe(token, map) && !!token.inRound));
// The Keeper's add / take out: a character takes `roundOut`; an adversary also leaves (or enters)
// `inRound`, and one taken out does not come back by itself (it flees or is out of range).
export function roundTogglePatch(token, map) {
  if (!roundEligible(token, map)) return null;
  const hero = heroEligible(token, map);
  if (inCurrentRound(token, map)) return hero ? { roundOut: true } : { inRound: false, roundSeen: false, roundOut: true };
  return hero ? { roundOut: false } : { inRound: true, roundOut: false };
}
export const isDown = token => (token.hp?.max ?? 0) > 0 && (token.hp?.current ?? 1) <= 0;
export const acted = (token, map) => token.roundSpotlight === roundKeyOf(map);

// Identical Minions form one group: the name without its number («Cinder-Mite 3» → «Cinder-Mite»).
const baseName = name => String(name || '').replace(/\s*(?:#\s*)?\(?\d+\)?\s*$/, '').trim() || String(name || '');
const groupKey = token => token.bestiaryMode === 'minion' ? 'minion:' + baseName(token.name).toLowerCase() : 'one:' + token.id;

// Ships of a naval scene (v2.72, user request: «cada nave ha de aparecer en el control de ronda»).
// The crew's ship opens the bar as a summary of its crew (the characters, who are the ones who act);
// every other ship of the scene is in the round like an adversary: it has acted once the Keeper acts
// with it (maneuver, fire, systems) or marks it, and the Keeper can take it out. Scene elements
// (debris, asteroids, beacons) never take part.
import { combatant, isFauna } from './naval/fauna.js';
export const roundShips = map => (map?.naval?.contacts || []).filter(combatant);
const shipEntry = (contact, map) => {
  const done = contact.roundSpotlight === roundKeyOf(map);
  return { kind: 'ship', key: 'ship:' + contact.id, contactId: contact.id, ids: [], token: null, name: contact.name, model: contact.model || 'corvette',
    count: 1, live: 1, doneCount: done ? 1 : 0, done, down: false, now: false, seen: true, dying: false };
};
// Everybody in the round, in the order of the bar: characters first, then adversaries.
export function roundRoster(map, tokens = []) {
  if (!map) return { entries: [], done: 0, total: 0, complete: false, round: 1 };
  const heroes = tokens.filter(t => isRoundHero(t, map));
  const foes = tokens.filter(t => isRoundFoe(t, map) && t.inRound);
  const entry = (kind, members) => {
    const live = members.filter(t => !isDown(t)), first = members[0];
    const doneCount = live.filter(t => acted(t, map)).length;
    return {
      kind, key: kind === 'pc' ? first.id : groupKey(first), ids: members.map(t => t.id), token: first,
      name: kind === 'foe' && members.length > 1 ? baseName(first.name) : first.name,
      count: members.length, live: live.length, doneCount,
      done: live.length > 0 && doneCount === live.length, down: live.length === 0,
      now: members.some(t => t.hasSpotlight || t.spotlight?.enabled),
      seen: kind === 'pc' || members.some(t => t.roundSeen && !t.hidden),
      dying: kind === 'pc' && ((t => t.hp?.current === 0 || (t.conditions || []).some(c => ['Dying', 'Final', 'Last Act'].includes(c))))(first),
    };
  };
  const groups = new Map();
  for (const foe of foes) { const key = groupKey(foe); groups.set(key, [...(groups.get(key) || []), foe]); }
  const ships = roundShips(map).filter(c => !c.roundOut).map(c => shipEntry(c, map));
  const own = map.naval ? [{ kind: 'own', key: 'ship:own', ids: heroes.map(t => t.id), token: null, name: map.naval.shipName || 'Nave de la tripulación', model: 'own',
    count: 1, live: 1, doneCount: 0, done: heroes.length > 0 && heroes.every(t => acted(t, map)), down: false,
    now: heroes.some(t => t.hasSpotlight || t.spotlight?.enabled), seen: true, dying: false }] : [];
  const entries = [...own, ...heroes.map(t => entry('pc', [t])), ...[...groups.values()].map(list => entry('foe', list)), ...ships];
  const counted = [...heroes, ...foes.filter(t => !isDown(t))];
  const done = counted.filter(t => acted(t, map)).length + ships.filter(x => x.done).length;
  const total = counted.length + ships.length;
  return { entries, done, total, complete: total > 0 && done === total, round: map.spotlightRound || 1 };
}
export const roundComplete = (map, tokens) => roundRoster(map, tokens).complete;

// Which adversaries the table should bring in (or mark as discovered) now. `sees(token)` says
// whether the party sees it (the same sight as the fog of war). Hidden tokens (the Keeper keeps
// them off the players' table) and those the Keeper took out never come in by themselves.
export function roundActivations(map, tokens = [], sees = () => false) {
  const rules = roundRules(map), heroes = tokens.filter(t => isRoundHero(t, map));
  const patches = new Map();
  for (const foe of tokens.filter(t => isRoundFoe(t, map) && !t.hidden && !isDown(t))) {
    const seen = rules.seen && sees(foe);
    if (foe.inRound) { if (seen && !foe.roundSeen) patches.set(foe.id, { roundSeen: true }); continue; }
    if (foe.roundOut) continue;
    const agro = rules.agro && heroes.some(h => { const gap = distanceInfo(h, foe, map); return gap.meters <= rules.agroMeters && !(rules.agroWalls && gap.blocked); });
    if (seen || agro) patches.set(foe.id, { inRound: true, ...(seen ? { roundSeen: true } : {}) });
  }
  return patches;
}

// The Keeper touched an adversary (moved it, gave it the Spotlight or acted with it): it enters.
// A move does not bring back one the Keeper took out (it is fleeing); the Spotlight does.
export function touchedPatch(previous, next, map) {
  // A character the Keeper took out comes back when it takes the Spotlight.
  if (previous && next && next.roundOut && heroEligible(next, map) && !previous.hasSpotlight && next.hasSpotlight) return { roundOut: false };
  if (!previous || !next || !isRoundFoe(next, map) || next.inRound || !roundRules(map).touched) return null;
  const spotlight = !previous.hasSpotlight && next.hasSpotlight;
  const moved = next.x !== previous.x || next.y !== previous.y;
  if (spotlight) return { inRound: true, roundOut: false };
  if (moved && !next.roundOut) return { inRound: true };
  return null;
}

// The table's state after a round ends: the next round number, the Spotlight cleared (but for
// `keepId`, who opens the new round), clocks that last «rounds» counted down, and the fallen
// adversaries out of the round. The Keeper's block carries on if it was open (rounds are only
// bookkeeping; a block ends when a character takes the Spotlight).
export function advanceRoundState(map, maps, tokens, keepId = null) {
  const oldKey = roundKeyOf(map), round = (map.spotlightRound || 1) + 1, newKey = `${map.id}/${round}`;
  const keeper = keepId && tokens.find(t => t.id === keepId && !isPartyToken(t));
  const nextMaps = maps.map(m => m.id !== map.id ? m : {
    ...m, spotlightRound: round,
    ...(m.keeperBlock === oldKey ? { keeperBlock: keeper ? newKey : null } : {}),
    ...(keeper && m.keeperRound === oldKey ? { keeperRound: newKey } : {}),
  });
  const nextTokens = tokens.map(t => {
    if (t.mapId !== map.id) return t;
    let next = t;
    if (t.id !== keepId && (t.hasSpotlight || t.spotlight?.enabled)) next = { ...next, hasSpotlight: false, spotlight: { ...next.spotlight, enabled: false } };
    if (next.inRound && isRoundFoe(next, map) && isDown(next)) next = { ...next, inRound: false, roundSeen: false };
    if (!next.effectClocks?.some(c => c.expiry === 'round')) return next;
    // A clock that ends with a cost (Solar Avatar: 2 Stress when the transformation ends).
    const cost = next.effectClocks.filter(c => c.expiry === 'round' && !(c.rounds > 1) && c.endStress).reduce((n, c) => n + c.endStress, 0);
    return { ...next, effectClocks: next.effectClocks.flatMap(c => c.expiry !== 'round' ? [c] : c.rounds > 1 ? [{ ...c, rounds: c.rounds - 1 }] : []),
      ...(cost && next.stress ? { stress: { ...next.stress, current: next.stress.max > 0 ? Math.min(next.stress.max, (next.stress.current || 0) + cost) : (next.stress.current || 0) + cost } } : {}) };
  });
  return { maps: nextMaps, tokens: nextTokens, round };
}

// Reset (v2.68.1, user request: «añade la opción de resetear la ronda»), for the Keeper.
//   · 'round': the same round starts over: nobody has acted, nobody holds the Spotlight, and the
//     Keeper's block of this round is closed. Who is in the round stays.
//   · 'combat': back to Round 1 with only the characters (all of them): every mark of the past rounds is cleared
//     and the adversaries leave (also those the Keeper took out); they come back as usual (seen,
//     touched, agro). Clocks and conditions are not touched.
export function resetRoundState(map, maps, tokens, mode = 'round') {
  const key = roundKeyOf(map), combat = mode === 'combat';
  const nextMaps = maps.map(m => {
    if (m.id !== map.id) return m;
    const { lastSpotlightId, ...rest } = m; // nobody holds the Spotlight now
    // The ships of a naval scene start over too (combat: every mark, also those taken out).
    const naval = m.naval && { ...m.naval, contacts: m.naval.contacts.map(c => {
      if (c.kind !== 'ship' && !isFauna(c)) return c;
      const { roundSpotlight, roundOut, ...other } = c;
      return combat ? other : roundSpotlight === key ? { ...other, ...(roundOut ? { roundOut } : {}) } : c;
    }) };
    return { ...rest, ...(naval ? { naval } : {}), ...(combat ? { spotlightRound: 1, keeperBlock: null, keeperRound: null, keeperFree: false }
      : { ...(m.keeperBlock === key ? { keeperBlock: null } : {}), ...(m.keeperRound === key ? { keeperRound: null } : {}) }) };
  });
  const nextTokens = tokens.map(t => {
    if (t.mapId !== map.id) return t;
    let next = t;
    if (t.roundSpotlight && (combat || t.roundSpotlight === key)) next = { ...next, roundSpotlight: null };
    if (t.hasSpotlight || t.spotlight?.enabled) next = { ...next, hasSpotlight: false, spotlight: { ...next.spotlight, enabled: false } };
    if (combat && isRoundFoe(t, map) && (t.inRound || t.roundSeen || t.roundOut)) next = { ...next, inRound: false, roundSeen: false, roundOut: false };
    if (combat && t.roundOut && heroEligible(t, map)) next = { ...next, roundOut: false }; // every character is back
    return next;
  });
  return { maps: nextMaps, tokens: nextTokens, round: combat ? 1 : (map.spotlightRound || 1) };
}

// What happens when the round ends (v2.68.3, user request: «pon los efectos que activan al final de
// la ronda al final»): shown at the end of the round bar (conditions and Powers, then durations).
//   · On Fire: 1d4 Energy (Fire); Poisoned: 1 Stress (roundConditions.js).
//   · Energy Cascade: Agility DC 15 or its damage; Inviolable Sanctum: allies Close clear 1 Stress
//     (cardResolution.roundEffects).
//   · Effects that last rounds (Stunned, Blinded, Solar Avatar…): one round less, or they end
//     (with their cost, e.g. Solar Avatar's 2 Stress) (advanceRoundState).
// `forPlayers`: only what the players can see (no hidden tokens, no undiscovered adversaries).
export function endOfRoundEffects(map, tokens = [], { forPlayers = false } = {}) {
  if (!map) return [];
  const out = [];
  const shown = t => t.mapId === map.id && !t.inReserve && !(forPlayers && (t.hidden || (!isPartyToken(t) && !(t.inRound && t.roundSeen))));
  const alive = t => (t.hp?.current ?? 1) > 0 && !dead(t);
  for (const t of tokens.filter(shown)) {
    const now = visibleConditions(t);
    if (alive(t) && t.hp && now.includes('On Fire')) out.push({ tokenId: t.id, token: t.name, kind: 'fire', icon: '🔥', label: 'On Fire', detail: '1d4 Energy (Fire)' });
    if (alive(t) && t.hp && now.includes('Poisoned')) out.push({ tokenId: t.id, token: t.name, kind: 'poison', icon: '☠️', label: 'Poisoned', detail: '+1 Stress' });
    // v2.68.5 (user: «revisa el resto de poderes y estados»): what the rules make act at the end of
    // the round but the table leaves to the Keeper, shown so it is not forgotten.
    if (alive(t) && now.includes('Bleeding')) out.push({ tokenId: t.id, token: t.name, kind: 'bleed', icon: '🩸', label: 'Bleeding', detail: '+1 Stress · a mano (decisión 18)' });
    if (alive(t) && now.includes('Infected')) out.push({ tokenId: t.id, token: t.name, kind: 'infected', icon: '🦠', label: 'Infected', detail: 'lo que diga su fuente (a menudo +1 Stress) · a mano' });
    if ((t.conditions || []).includes('Stunned') && !(t.effectClocks || []).some(c => c.condition === 'Stunned')) out.push({ tokenId: t.id, token: t.name, kind: 'stunned', icon: '💫', label: 'Stunned', detail: 'se quita tras la ronda siguiente · a mano' });
    for (const c of t.effectClocks || []) {
      if (c.cascade) out.push({ tokenId: t.id, token: t.name, kind: 'cascade', icon: '⚡', label: 'Energy Cascade', detail: 'Agility DC 15 o daño' });
      if (c.sanctum) out.push({ tokenId: t.id, token: t.name, kind: 'sanctum', icon: '🛡️', label: 'Inviolable Sanctum', detail: '−1 Stress a los aliados cerca' });
      if (c.dome && c.domeHeal) out.push({ tokenId: t.id, token: t.name, kind: 'dome', icon: '🫧', label: 'Protective Dome', detail: '+1 HP a quien esté dentro (Very Close)' });
    }
  }
  // Effects counted in turns (Rapid Regeneration…) whose target has not had this round's turn: the
  // turn counts when the round closes (effectClockRuntime.closeRoundTurns).
  for (const t of tokens.filter(shown)) for (const c of t.effectClocks || []) {
    if (!isTurnClock(c) || c.turnRound === roundKeyOf(map)) continue;
    const left = c.segments - (c.filled || 0) - 1, name = String(c.name || 'Efecto');
    const what = [c.perTick?.hp && `+${c.perTick.hp} HP`, c.perTick?.stress && `+${c.perTick.stress} Stress`].filter(Boolean).join(' · ');
    out.push({ tokenId: t.id, token: t.name, kind: left > 0 ? 'turn' : 'ends', icon: c.perTick?.hp ? '💚' : left > 0 ? '⏳' : '⌛', label: name,
      detail: [what || 'cuenta un turno', left > 0 ? (left > 1 ? `quedan ${left} turnos` : 'queda 1 turno') : 'termina', 'si no toma el foco antes'].join(' · ') });
  }
  for (const t of tokens.filter(shown)) for (const c of t.effectClocks || []) {
    if (c.expiry !== 'round') continue;
    const last = !(Number(c.rounds) > 1), name = String(c.name || c.condition || 'Efecto');
    out.push({ tokenId: t.id, token: t.name, kind: last ? 'ends' : 'clock', icon: last ? '⌛' : '⏳', label: name,
      detail: last ? `termina${c.endStress ? ` · +${c.endStress} Stress` : ''}` : Number(c.rounds) - 1 > 1 ? `quedan ${Number(c.rounds) - 1} rondas` : 'queda 1 ronda' });
  }
  return out;
}
