import { probabilityDefense } from './adversaryPassives.js';
import { activePath, pathImmune } from './statePowers.js';
import { isPartyToken } from './tokenPermissions.js';
import { distanceInfo, netEdge } from './attackFlow.js';
import { normalizeConditions, visibleConditions } from './conditions.js';
import { tickClocks, isTurnClock } from './effectClocks.js';
import { advanceRoundState } from './roundTracker.js';

export const LIFE_STATES = ['Dead', 'Last Act', 'Final', 'Dying', 'Stabilized'];
export const BLAZE_CHOICES = ['Overload a Power', 'Reach beyond your grasp', 'A perfect final act', 'A killing blow'];
const character = token => token && token.isPlayer !== false && token.actorType !== 'drone';

export function lifeStage(token) {
  if (!character(token)) return '';
  const states = token.conditions || [];
  return LIFE_STATES.find(stage => states.includes(stage)) || (token.hp?.current === 0 ? 'Dying' : '');
}

export function canChooseBlaze(actor, memberId) {
  if (actor?.ownerId && actor.ownerId !== 'keeper') return actor.ownerId === memberId;
  const players = (actor?.controllerIds || []).filter(id => id !== 'keeper');
  return !players.length || players.includes(memberId);
}

export function canReceiveHealing(token) {
  const stage = lifeStage(token);
  return !stage || stage === 'Stabilized';
}

export function requireActive(token) {
  const stage = lifeStage(token);
  if (visibleConditions(token).includes('Stunned')) throw new Error(token.name + ' · Stunned. Resuelve la duración de la condición.');
  // Incapacitated (v2.53.0, fase 5): no actions, reactions or movement.
  if (visibleConditions(token).includes('Incapacitated')) throw new Error(token.name + ' · Incapacitated: no puede actuar hasta que alguien lo reanime (Knowledge o Instinct DC 10).');
  if (stage) throw new Error(`${token.name} · ${stage}. Consulta el procedimiento en Condiciones.`);
}
// Why a token cannot move by itself now (its player moving it): Restrained, or it cannot act.
// The Keeper may still move anyone (forced movement, the fiction).
export function movementBlock(token) {
  try { requireActive(token); } catch (error) { return error.message; }
  if (visibleConditions(token).includes('Restrained')) return token.name + ' · Restrained: no puede moverse (un aliado lo libera con una Acción, o Strength DC 15 en su Spotlight).';
  return '';
}

// Frightened (v2.55.0, Corebook ch. 10): «Disadvantage on rolls made against the source of the
// fear, and you cannot willingly move closer to it». The source is the token the Keeper names when
// marking the condition (`frightenedBy`), or the caster of a clock that carries it (`sourceId`).
export function fearSource(token) {
  if (!visibleConditions(token).includes('Frightened') || pathImmune(token, 'Frightened')) return '';
  if ((token.conditions || []).includes('Frightened') && token.frightenedBy) return token.frightenedBy;
  return (token.effectClocks || []).find(c => c.condition === 'Frightened' && c.sourceId)?.sourceId || '';
}
// Why a player's character cannot go from where it is to (x, y): closer to what frightens it.
export function approachBlock(token, x, y, tokens = []) {
  const id = fearSource(token), source = id && tokens.find(t => t.id === id && t.mapId === token.mapId && !t.inReserve);
  if (!source) return '';
  const before = Math.hypot(token.x - source.x, token.y - source.y), after = Math.hypot(x - source.x, y - source.y);
  return after < before - 0.5 ? `${token.name} · Frightened: no puede acercarse voluntariamente a ${source.name}.` : '';
}

// Attacks against a target's conditions (v2.53.0, Corebook ch. 10): an Incapacitated target is
// hit automatically; a Hidden one cannot be targeted directly by a ranged attack.
export const helplessTarget = target => visibleConditions(target).includes('Incapacitated');
export const rangedTargetBlock = (target, ranged) => ranged && visibleConditions(target).includes('Hidden')
  ? `${target.name} está Hidden: no se le puede apuntar con un ataque a distancia (sí cuerpo a cuerpo o con un área).` : '';

export function lifePatch(token, stage) {
  const conditions = (token.conditions || []).filter(name => !LIFE_STATES.includes(name));
  if (stage) conditions.push(stage);
  return { conditions: normalizeConditions(conditions), lifeProgress: 0 };
}

// ranged: the attack is not a melee one (a Prone target gives it Advantage). reaction: a Reaction
// Roll, not an action, so «Disadvantage on the next action» (Dazed, Stagger) does not count.
export function checkEdge(actor, target, advantage = false, disadvantage = false, trait = '', { ranged = false, reaction = false } = {}) {
  const overwhelmed = actor?.conditions?.includes('Overwhelmed') ||
    (actor?.stress?.max > 0 && actor.stress.current >= actor.stress.max);
  const conditions = visibleConditions(actor);
  // Conditions that count by themselves (v2.53.0, Plan de UX V3, fase 5, Corebook ch. 10):
  // Restrained, Disadvantage on Agility and Strength; Weakened, on Strength; Prone, on attacks;
  // Dazed (the plain condition), on the next single action, which spends it.
  const plainDazed = !reaction && (actor?.conditions || []).includes('Dazed') && !pathImmune(actor, 'Dazed');
  const conditionPenalty = (conditions.includes('Blinded') && (!!target || trait === 'instinct')) ||
    (conditions.includes('Cornered') && ['agility','finesse'].includes(trait)) ||
    (conditions.includes('Restrained') && ['agility','strength'].includes(trait)) ||
    (conditions.includes('Weakened') && trait === 'strength') ||
    (conditions.includes('Prone') && !!target) || plainDazed ||
    (!!target && !!fearSource(actor) && fearSource(actor) === target.id) ||
    (!!trait && ['knowledge','instinct'].includes(trait) && actor?.effectClocks?.some(c => c.condition === 'Dazed') && !pathImmune(actor, 'Dazed'));
  const jolt = ['agility', 'finesse'].includes(trait) && actor?.effectClocks?.some(c => c.name === 'Slipstream Jolt');
  const field = actor?.effectClocks?.find(c => c.name === 'Global Stimulus Field');
  // «Disadvantage on their next attack» (Blinding Flash…): only an attack, and it is spent by it.
  const nextAttack = !!target && actor?.effectClocks?.some(c => c.nextAttack && c.edge === 'disadvantage');
  // «Disadvantage on its next action» (Stagger, Disorienting → Dazed): any roll, spent by it.
  const nextAction = !reaction && actor?.effectClocks?.some(c => c.nextAction && c.edge === 'disadvantage');
  // An edge on all rolls while a clock lasts (Psychic Collapse: Disadvantage on all rolls for 1 round).
  const allRollsDis = actor?.effectClocks?.some(c => c.allRolls && c.edge === 'disadvantage'), allRollsAdv = actor?.effectClocks?.some(c => c.allRolls && c.edge === 'advantage');
  // Attacking from stealth (v2.43.5, user note): a Hidden or invisible attacker has Advantage
  // (Corebook ch. 10: Hidden gives Advantage on the next attack; a Hidden attacker surprises).
  const unseen = !!target && conditions.some(c => c === 'Hidden' || /invisib/i.test(c));
  // A Prone target: ranged attackers gain Advantage against it.
  const proneTarget = !!target && ranged && visibleConditions(target).includes('Prone');
  return netEdge(advantage || unseen || proneTarget || allRollsAdv || field?.edge === 'advantage' || (!!trait && activePath(actor)?.trait === trait) || !!actor?.pendingAdvantage || !!target?.conditions?.includes('Vulnerable'), disadvantage || field?.edge === 'disadvantage' || nextAttack || nextAction || allRollsDis || probabilityDefense(target) || conditionPenalty || jolt || !!overwhelmed);
}

// The table that resolves an action (the Keeper's, local or hosting) applies it even while its
// own screen previews the Player view, whose edit guard would otherwise drop the change silently.
// tableActing lifts only that guard; saving and broadcasting work as usual.
// A player who finishes an active action (an attack, a Power or Move played, a move on the map)
// takes the Spotlight. Only the table gives it; a cancelled action never reaches here.
// (User decision, 18 Nov 2026.)
export function grantSpotlight(store, tokenId) {
  const token = store.state.tokens.find(t => t.id === tokenId);
  if (!token || token.isPlayer === false || token.actorType === 'drone' || token.hasSpotlight || typeof store.setTokenSpotlight !== 'function') return false;
  const before = store.tableActing; store.tableActing = true;
  try { return store.setTokenSpotlight(tokenId, true) !== false; } finally { store.tableActing = before; }
}
// Whoever acts takes the Spotlight (v2.43.2, user decision): moving a drone is its operator acting.
export function grantActorSpotlight(store, tokenId) {
  const token = store.state.tokens.find(t => t.id === tokenId);
  const operatorId = token?.actorType === 'drone' ? token.drone?.operatorId : '';
  return grantSpotlight(store, operatorId || tokenId);
}

export const roundKey = (map = {}) => `${map.id}/${map.spotlightRound || 1}`;

// The Keeper's Spotlight (Corebook 12.7, the SRD handoff). It is free right after a player's action
// Roll fails or resolves with Fear (map.keeperFree), and costs 1 Fear at any other moment. One
// Keeper Spotlight is one block of actions: while it lasts (map.keeperBlock = this round), other
// adversaries act in it for free. A player character taking the Spotlight closes the block. The
// round is a bookkeeping sweep: it is complete when every eligible character has held the
// Spotlight and the Keeper has taken one; if the characters have all held it and the Keeper none,
// the Keeper takes one at no cost to close the sweep.
export const sweepHeroes = (tokens = [], map = {}) => tokens.filter(t => t.mapId === map.id && isPartyToken(t) && t.actorType !== 'drone' && !t.inReserve && !t.hidden && (t.hp?.current ?? 1) > 0);
export function keeperSpotlightPrice(map, tokens) {
  if (!map) return { fear: 1, why: 'fear' };
  const round = roundKey(map);
  if (map.keeperBlock === round) return { fear: 0, why: 'block' };
  if (map.keeperFree) return { fear: 0, why: 'free' };
  const heroes = sweepHeroes(tokens, map);
  if (heroes.length && map.keeperRound !== round && heroes.every(t => t.roundSpotlight === round)) return { fear: 0, why: 'sweep' };
  return { fear: 1, why: 'fear' };
}
export function sweepComplete(map, tokens) {
  const round = roundKey(map || {}), heroes = sweepHeroes(tokens, map || {});
  return !!map && heroes.length > 0 && map.keeperRound === round && heroes.every(t => t.roundSpotlight === round);
}
export const KEEPER_SPOTLIGHT_WHY = { block: 'mismo bloque del Keeper', free: 'gratis tras un fallo o una tirada con Fear', sweep: 'gratis para cerrar la ronda', fear: '1 Fear' };

export function disciplinedDefense(target, attacker, map, tokens) {
  const state = activePath(target);
  if (!map || !state || !/refused/i.test(state.name) || isPartyToken(attacker) === isPartyToken(target) || target.mapId !== map.id) return null;
  const round = roundKey(map);
  const engaged = tokens.filter(t => t.id !== target.id && t.mapId === map.id && t.hp?.current > 0 && isPartyToken(t) !== isPartyToken(target) && distanceInfo(t,target,map).band === 'Melee').length;
  return { clockId: state.id, round, penalty: state.meleeRound === round && engaged >= 2 };
}
export function markMeleeDefense(store, target, guard) {
  const current = store.state.tokens.find(t => t.id === target.id);
  if (current?.effectClocks?.some(c => c.id === guard.clockId && c.meleeRound !== guard.round)) {
    store.updateToken(target.id, { effectClocks: current.effectClocks.map(c => c.id === guard.clockId ? { ...c, meleeRound: guard.round } : c) });
  }
}
// Run on the authoritative table, as part of the token write. Reconnecting or
// toggling the visual marker cannot replay healing or consume another turn.
export function combatTransition(previous, next, map) {
  if (next && 'keeperOverride' in next) {
    const { keeperOverride, ...rest } = next;
    next = rest;
    // The Keeper gives HP to a character in any state (v2.60.0): the life stages go, the HP stays.
    if (keeperOverride && previous && character(next) && (previous.hp?.current ?? 0) === 0 && (next.hp?.current ?? 0) > 0 && !canReceiveHealing(previous)) {
      next = { ...next, ...lifePatch(next, ''), lifeRollRound: null };
      previous = { ...previous, conditions: next.conditions, hp: next.hp };
    }
  }
  if (!previous || next === previous) return next;
  if (previous.stress?.current >= previous.stress?.max && next.stress?.current < next.stress?.max && next.conditions?.includes('Overwhelmed')) {
    next = { ...next, conditions: next.conditions.filter(name => name !== 'Overwhelmed') };
  }
  if (next.conditions?.some(c => pathImmune(next, c))) next = { ...next, conditions: next.conditions.filter(c => !pathImmune(next, c)) };
  if (next.frightenedBy && !next.conditions?.includes('Frightened')) next = { ...next, frightenedBy: null };
  if (character(next) && previous.hp?.current > 0 && next.hp?.current === 0) {
    next = { ...next, ...lifePatch(next, 'Dying'), lifeRollRound: null };
  }
  // A new Spotlight (v2.43.1, user report): the first one of the round, or taking it back after
  // somebody else held it (the Spotlight is dynamic, Corebook 12.06). Turning the marker off and on
  // again with nobody in between is not a new Spotlight, so it cannot replay healing.
  const newSpotlight = map && (next.roundSpotlight !== roundKey(map) || (!!map.lastSpotlightId && map.lastSpotlightId !== next.id));
  if (map && next.mapId === map.id && !previous.hasSpotlight && next.hasSpotlight && newSpotlight) {
    next = { ...next, roundSpotlight: roundKey(map) };
    if (next.effectClocks?.some(c => c.expiry === 'spotlight-end')) next.effectClocks = next.effectClocks.map(c => c.expiry === 'spotlight-end' ? { ...c, seenSpotlight:true } : c);
    if (next.effectClocks?.some(c => c.tick === 'spotlight')) {
      const { list, ticked } = tickClocks(next.effectClocks, { kind: 'spotlight' });
      // A clock counted in turns remembers the round of this turn (the round's close skips it).
      next.effectClocks = list.map(c => isTurnClock(c) ? { ...c, turnRound: roundKey(map) } : c);
      const heal = ticked.reduce((n, c) => n + (c.perTick?.hp || 0), 0);
      if (heal && next.hp && canReceiveHealing(next)) next.hp = { ...next.hp, current: Math.min(next.hp.max, next.hp.current + heal) };
      // Continuous (a weapon): the target marks Stress at the start of its next Spotlight.
      const strain = ticked.reduce((n, c) => n + (c.perTick?.stress || 0), 0);
      if (strain && next.stress) next.stress = { ...next.stress, current: next.stress.max > 0 ? Math.min(next.stress.max, (next.stress.current || 0) + strain) : (next.stress.current || 0) + strain };
    }
  }
  // A turn clock that starts after its target already had this round's turn begins next round.
  if (map && next.mapId === map.id && next.roundSpotlight === roundKey(map) && next.effectClocks?.some(c => isTurnClock(c) && !c.turnRound && !previous.effectClocks?.some(p => p.id === c.id)))
    next = { ...next, effectClocks: next.effectClocks.map(c => isTurnClock(c) && !c.turnRound && !previous.effectClocks?.some(p => p.id === c.id) ? { ...c, turnRound: roundKey(map) } : c) };
  if (previous.hasSpotlight && !next.hasSpotlight && next.effectClocks?.some(c => c.seenSpotlight)) next = { ...next, effectClocks:next.effectClocks.filter(c => !(c.expiry === 'spotlight-end' && c.seenSpotlight)) };
  if (character(next) && previous.hp?.current === 0 && next.hp?.current > 0) {
    if (!canReceiveHealing(previous)) return { ...next, hp: { ...next.hp, current: 0 } };
    const recovery = lifePatch(next, '');
    next = { ...next, ...recovery, lifeRollRound: null, hp: { ...next.hp, current: 1 },
      conditions: normalizeConditions([...recovery.conditions, 'Long Bruise']),
      stress: { ...next.stress, current: Math.min(next.stress?.max ?? 6, (next.stress?.current || 0) + 1) } };
  }
  if (next.conditions?.includes('Long Bruise') && next.stress?.current === 0) next = { ...next, stress: { ...next.stress, current: 1 } };
  // Prone: standing up is free when moving one band (v2.53.0): a token that moves is no longer Prone.
  if (previous.conditions?.includes('Prone') && next.conditions?.includes('Prone') && (next.x !== previous.x || next.y !== previous.y)) next = { ...next, conditions: next.conditions.filter(c => c !== 'Prone') };
  // Charge-Up (Rust & Steel 12.06): the charge is lost if the wielder loses HP, moves, or becomes
  // Dazed, Stunned, Prone or Restrained.
  if (next.inventory?.weapons?.some(w => w.charged)) {
    const hurt = (next.hp?.current ?? 0) < (previous.hp?.current ?? 0), moved = next.x !== previous.x || next.y !== previous.y;
    const was = visibleConditions(previous), now = visibleConditions(next);
    const struck = ['Dazed', 'Stunned', 'Prone', 'Restrained'].some(c => now.includes(c) && !was.includes(c));
    if (hurt || moved || struck) next = { ...next, inventory: { ...next.inventory, weapons: next.inventory.weapons.map(w => w.charged ? { ...w, charged: false } : w) } };
  }
  return next;
}

// What happens when the round changes besides clearing clocks (v2.51.0): Power effects that act
// each round (Energy Cascade, Inviolable Sanctum) register here (cardResolution.js).
const roundHooks = new Set();
export const onRoundChange = fn => { roundHooks.add(fn); return () => roundHooks.delete(fn); };
export const runRoundHooks = (store, round) => { for (const hook of roundHooks) { try { hook(store, round); } catch (error) { console.warn('Round effect:', error); } } };
export function nextSpotlightRound(store) {
  if (store.sessionRole === 'player' || store.state.userRole !== 'keeper') throw new Error('Solo el Keeper puede cerrar la ronda.');
  const map = store.getActiveMap();
  // The same step as a round that ends by itself (roundTracker.js): clocks, fallen adversaries out.
  const next = advanceRoundState(map, store.state.maps, store.state.tokens);
  store.update({ maps: next.maps, tokens: next.tokens });
  store.addLog({ sender: 'Keeper', type: 'ROUND', title: `Ronda ${next.round}`, details: map.name });
  runRoundHooks(store, next.round);
}
