// The round tracker (v2.68.0): who takes part in the round, who has acted, when it ends.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<body></body>', { url: 'http://localhost/', pretendToBeVisual: true });
for (const key of ['window', 'document', 'HTMLElement', 'customElements', 'MutationObserver', 'localStorage', 'Event', 'CustomEvent', 'FormData', 'NodeFilter']) globalThis[key] = dom.window[key];
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

const { roundRoster, roundComplete, roundActivations, touchedPatch, advanceRoundState, resetRoundState, roundKeyOf, roundEligible, inCurrentRound, roundTogglePatch, endOfRoundEffects } = await import('../src/roundTracker.js');
const { unarmedStrike } = await import('../src/attackFlow.js');

const map = { id: 'm', spotlightRound: 1, gridSize: 64, walls: [] };
const key = roundKeyOf(map);
const pc = (id, extra = {}) => ({ id, name: id, mapId: 'm', isPlayer: true, x: 0, y: 0, hp: { current: 10, max: 10 }, ...extra });
const foe = (id, extra = {}) => ({ id, name: id, mapId: 'm', isPlayer: false, x: 640, y: 0, hp: { current: 5, max: 5 }, ...extra });

test('the roster: characters always, adversaries once in, identical Minions grouped, the dead out', () => {
  const tokens = [pc('Harker'), pc('Vea', { roundSpotlight: key }), pc('Fallen', { conditions: ['Dead'] }), pc('Drone', { actorType: 'drone' }),
    foe('Stalker', { inRound: true }), foe('Lurker'), foe('Mite 1', { bestiaryMode: 'minion', inRound: true }), foe('Mite 2', { bestiaryMode: 'minion', inRound: true, roundSpotlight: key }),
    foe('Note', { bestiaryMode: 'narrative', inRound: true }), foe('Other map', { mapId: 'x', inRound: true })];
  const roster = roundRoster(map, tokens);
  assert.deepEqual(roster.entries.map(e => e.name), ['Harker', 'Vea', 'Stalker', 'Mite']);
  const mites = roster.entries.find(e => e.name === 'Mite');
  assert.deepEqual([mites.count, mites.doneCount, mites.done], [2, 1, false]);
  assert.equal(roster.entries.find(e => e.name === 'Vea').done, true);
  assert.deepEqual([roster.done, roster.total, roster.complete], [2, 5, false]);
});

test('the round is complete when everyone in it has acted; a fallen adversary does not hold it', () => {
  const tokens = [pc('A', { roundSpotlight: key }), foe('B', { inRound: true, roundSpotlight: key }), foe('C', { inRound: true, hp: { current: 0, max: 5 } })];
  const roster = roundRoster(map, tokens);
  assert.equal(roster.complete, true);
  assert.equal(roster.entries.find(e => e.name === 'C').down, true, 'struck through until the round ends');
  assert.equal(roundComplete(map, [pc('A')]), false);
  assert.equal(roundComplete(map, []), false, 'nobody: no round to complete');
});

test('adversaries come in when seen or in the agro area, never through a solid wall or when taken out', () => {
  const tokens = [pc('A'), foe('Seen'), foe('Hidden', { hidden: true }), foe('Out', { roundOut: true }), foe('In', { inRound: true }), foe('Far', { x: 6400 })];
  const seen = roundActivations(map, tokens, t => ['Seen', 'Hidden', 'Out', 'In'].includes(t.id));
  assert.deepEqual(Object.fromEntries(seen), { Seen: { inRound: true, roundSeen: true }, In: { roundSeen: true } });
  // Agro: 20 m around a character; a wall between them keeps the room closed.
  const agro = { ...map, roundRules: { seen: false, agro: true, agroMeters: 20, agroWalls: true } };
  assert.deepEqual([...roundActivations(agro, tokens, () => false).keys()], ['Seen']);
  const walled = { ...agro, walls: [{ x1: 320, y1: -500, x2: 320, y2: 500 }] };
  assert.deepEqual([...roundActivations(walled, tokens, () => false).keys()], []);
  assert.deepEqual([...roundActivations({ ...walled, roundRules: { ...walled.roundRules, agroWalls: false } }, tokens, () => false).keys()], ['Seen']);
});

test('the Keeper touching an adversary brings it in; a move does not bring back one taken out', () => {
  const before = foe('B');
  assert.deepEqual(touchedPatch(before, { ...before, x: 700 }, map), { inRound: true });
  assert.deepEqual(touchedPatch(before, { ...before, hasSpotlight: true }, map), { inRound: true, roundOut: false });
  assert.equal(touchedPatch({ ...before, roundOut: true }, { ...before, roundOut: true, x: 700 }, map), null);
  assert.deepEqual(touchedPatch({ ...before, roundOut: true }, { ...before, roundOut: true, hasSpotlight: true }, map), { inRound: true, roundOut: false });
  assert.equal(touchedPatch(pc('A'), { ...pc('A'), x: 9 }, map), null, 'characters are always in');
  assert.equal(touchedPatch(before, { ...before, x: 700 }, { ...map, roundRules: { touched: false } }), null);
});

test('a new round: the number goes up, the Spotlight clears but for who opens it, the fallen leave, clocks count down', () => {
  const tokens = [pc('A', { hasSpotlight: true, roundSpotlight: key, effectClocks: [{ id: 'c1', expiry: 'round', rounds: 2 }, { id: 'c2', expiry: 'round', endStress: 2 }], stress: { current: 1, max: 6 } }),
    foe('B', { inRound: true, roundSpotlight: key, hasSpotlight: true }), foe('C', { inRound: true, hp: { current: 0, max: 5 } })];
  const next = advanceRoundState({ ...map, keeperBlock: key }, [{ ...map, keeperBlock: key }], tokens, 'B');
  assert.equal(next.round, 2);
  assert.equal(next.maps[0].spotlightRound, 2);
  assert.equal(next.maps[0].keeperBlock, 'm/2', 'the Keeper block goes on with the adversary that opens the round');
  const get = id => next.tokens.find(t => t.id === id);
  assert.equal(get('A').hasSpotlight, false); assert.equal(get('B').hasSpotlight, true);
  assert.deepEqual([get('C').inRound, get('C').roundSeen], [false, false]);
  assert.deepEqual(get('A').effectClocks, [{ id: 'c1', expiry: 'round', rounds: 1 }]);
  assert.equal(get('A').stress.current, 3, 'a clock that ends with a cost (Solar Avatar) marks it');
});

test('the round opens by itself on the table when the last one has acted', async () => {
  const { store } = await import('../src/state.js');
  await store.ready;
  const m = store.getActiveMap();
  const others = store.state.tokens.filter(t => t.mapId !== m.id);
  store.update({ maps: store.state.maps.map(x => x.id === m.id ? { ...x, spotlightRound: 1, keeperBlock: null, keeperRound: null } : x),
    tokens: [...others, pc('P1', { mapId: m.id }), pc('P2', { mapId: m.id })] });
  const round = () => store.getActiveMap().spotlightRound || 1;
  store.setTokenSpotlight('P1', true);
  store.setTokenSpotlight('P2', true);
  assert.equal(round(), 1, 'everyone has acted: the round is complete, the next Spotlight opens the next one');
  store.setTokenSpotlight('P1', true);
  assert.equal(round(), 2);
  assert.ok(store.state.logs.some(l => l.type === 'ROUND' && l.title === 'Ronda 2'));
  assert.equal(store.state.tokens.find(t => t.id === 'P1').hasSpotlight, true, 'who opens the round keeps the Spotlight');
});

test('unarmed strikes: d4 Physical; Kryx and Celestiari d6 Void; a Sleeping Vanguard trains it', () => {
  assert.equal(unarmedStrike({ species: 'Human' }).formula, '1d4 Physical');
  assert.equal(unarmedStrike({ species: 'Kryx' }).formula, '1d6 Void');
  assert.match(unarmedStrike({ species: 'Kryx' }).label, /Biolume Howl/);
  assert.equal(unarmedStrike({ species: 'Celestiari' }).formula, '1d6 Void');
  assert.equal(unarmedStrike({ path: 'Sleeping', characterClass: 'Vanguard', level: 5 }).die, 'd8');
  assert.equal(unarmedStrike({ path: 'Sleeping', characterClass: 'Vanguard', level: 8, traits: { agility: 3, strength: 1 } }).die, 'd10');
});

test('the Keeper resets the round (all pending again) or the combat (Round 1, only the characters)', () => {
  const m3 = { ...map, spotlightRound: 3, keeperBlock: 'm/3', keeperRound: 'm/3', keeperFree: true, lastSpotlightId: 'A' }, k3 = roundKeyOf(m3);
  const tokens = [pc('A', { roundSpotlight: k3, hasSpotlight: true }), pc('B', { roundSpotlight: 'm/2' }), foe('C', { inRound: true, roundSeen: true, roundSpotlight: k3 }), foe('D', { roundOut: true }), foe('E', { mapId: 'x', inRound: true, roundSpotlight: 'x/1' })];
  const round = resetRoundState(m3, [m3], tokens, 'round');
  assert.equal(round.round, 3);
  assert.deepEqual([round.maps[0].spotlightRound, round.maps[0].keeperBlock, round.maps[0].keeperRound], [3, null, null]);
  const r = id => round.tokens.find(t => t.id === id);
  assert.deepEqual([r('A').roundSpotlight, r('A').hasSpotlight, r('C').roundSpotlight, r('C').inRound], [null, false, null, true]);
  assert.equal(r('B').roundSpotlight, 'm/2', 'marks of other rounds are left (they do not count)');
  assert.equal(roundRoster(round.maps[0], round.tokens).done, 0);
  const combat = resetRoundState(m3, [m3], tokens, 'combat');
  const c = id => combat.tokens.find(t => t.id === id);
  assert.deepEqual([combat.round, combat.maps[0].spotlightRound, combat.maps[0].keeperFree, 'lastSpotlightId' in combat.maps[0]], [1, 1, false, false]);
  assert.equal(c('B').roundSpotlight, null, 'an old «m/1» mark cannot count in the new Round 1');
  assert.deepEqual([c('C').inRound, c('C').roundSeen, c('D').roundOut], [false, false, false]);
  assert.deepEqual(roundRoster(combat.maps[0], combat.tokens).entries.map(e => e.name), ['A', 'B']);
  assert.equal(c('E'), tokens[4], 'other scenes are not touched');
});

test('the Keeper adds a token to the round or takes it out from its bar, also a character', () => {
  const hero = pc('A'), stalker = foe('B'), note = foe('N', { bestiaryMode: 'narrative' }), drone = pc('D', { actorType: 'drone' });
  assert.deepEqual([roundEligible(note, map), roundEligible(drone, map), roundEligible(pc('X', { conditions: ['Dead'] }), map)], [false, false, false]);
  // An adversary: in, then out (it does not come back by itself), then in again.
  assert.equal(inCurrentRound(stalker, map), false);
  const added = { ...stalker, ...roundTogglePatch(stalker, map) };
  assert.deepEqual([added.inRound, added.roundOut, inCurrentRound(added, map)], [true, false, true]);
  const out = { ...added, ...roundTogglePatch(added, map) };
  assert.deepEqual([out.inRound, out.roundSeen, out.roundOut], [false, false, true]);
  assert.equal(roundActivations(map, [hero, out], () => true).size, 0, 'taken out: seeing it does not bring it back');
  // A character (a player who is away): out of the bar and of the count, back with the button or the Spotlight.
  const away = { ...hero, ...roundTogglePatch(hero, map) };
  assert.equal(away.roundOut, true);
  assert.deepEqual(roundRoster(map, [away, pc('C')]).entries.map(e => e.name), ['C']);
  assert.equal(roundComplete(map, [away, pc('C', { roundSpotlight: key })]), true, 'the round does not wait for who is away');
  assert.deepEqual(roundTogglePatch(away, map), { roundOut: false });
  assert.deepEqual(touchedPatch(away, { ...away, hasSpotlight: true }, map), { roundOut: false });
  assert.equal(resetRoundState(map, [map], [away], 'combat').tokens[0].roundOut, false, 'a new combat brings every character back');
});

test('the effects that act when the round ends, last in the bar', () => {
  const tokens = [
    pc('A', { conditions: ['On Fire'], effectClocks: [{ id: 'sa', name: 'Solar Avatar', expiry: 'round', rounds: 1, endStress: 2 }] }),
    pc('B', { conditions: ['Poisoned'], effectClocks: [{ id: 'st', name: 'Stunned', condition: 'Stunned', expiry: 'round', rounds: 3 }] }),
    foe('C', { inRound: true, roundSeen: true, effectClocks: [{ id: 'ec', name: 'Energy Cascade', cascade: true }] }),
    foe('Hidden', { hidden: true, conditions: ['On Fire'] }), foe('Unseen', { inRound: true, conditions: ['Poisoned'] }),
    pc('Down', { conditions: ['On Fire'], hp: { current: 0, max: 5 } }), pc('Other', { mapId: 'x', conditions: ['On Fire'] }),
  ];
  const keeper = endOfRoundEffects(map, tokens);
  assert.deepEqual(keeper.map(x => `${x.icon} ${x.label} · ${x.token} · ${x.detail}`), [
    '🔥 On Fire · A · 1d4 Energy (Fire)', '☠️ Poisoned · B · +1 Stress', '⚡ Energy Cascade · C · Agility DC 15 o daño',
    '🔥 On Fire · Hidden · 1d4 Energy (Fire)', '☠️ Poisoned · Unseen · +1 Stress',
    '⌛ Solar Avatar · A · termina · +2 Stress', '⏳ Stunned · B · quedan 2 rondas']);
  const players = endOfRoundEffects(map, tokens, { forPlayers: true }).map(x => x.token);
  assert.ok(!players.includes('Hidden') && !players.includes('Unseen'), 'players do not see hidden or undiscovered tokens');
  assert.deepEqual(endOfRoundEffects(map, [pc('A')]), []);
});

test('turns, per-round powers and manual states at the end of the round (v2.68.5)', async () => {
  const { store } = await import('../src/state.js');
  await store.ready;
  await import('../src/effectClockRuntime.js');
  await import('../src/cardResolution.js');
  const { nextSpotlightRound } = await import('../src/combatState.js');
  const { cardDuration, newClock } = await import('../src/effectClocks.js');
  // Rapid Regeneration is counted in turns; Path to Nirvana stays in Spotlights.
  const rr = cardDuration({ name: 'Rapid Regeneration', text: 'Roll 1d4: the result is the number of additional turns the effect lasts. At the start of the target\'s turn, they recover +1 HP.' }, {}, () => 3);
  assert.equal(newClock(rr).unit, 'turn');
  assert.equal(newClock(cardDuration({ name: 'Nirvana', text: 'It lasts a number of Spotlights equal to your Proficiency.' }, { proficiency: 2 })).unit, undefined);
  store.update({ userRole: 'keeper' });
  const m = store.getActiveMap(), others = store.state.tokens.filter(t => t.mapId !== m.id);
  const regen = { ...newClock(rr, { id: 'rr1' }) };
  store.update({ maps: store.state.maps.map(x => x.id === m.id ? { ...x, spotlightRound: 1, keeperBlock: null, keeperRound: null, lastSpotlightId: undefined } : x),
    tokens: [...others,
      pc('P1', { mapId: m.id, x: 3000, hp: { current: 5, max: 10 }, effectClocks: [regen] }),
      pc('P2', { mapId: m.id, x: 6000, conditions: ['Bleeding', 'Stunned'], effectClocks: [{ id: 'old', name: 'Rapid Regeneration', segments: 2, filled: 0, tick: 'spotlight', perTick: { hp: 1 } }], hp: { current: 4, max: 10 } }),
      pc('Dome', { mapId: m.id, x: 64, hp: { current: 3, max: 10 }, effectClocks: [{ id: 'dm', name: 'Protective Dome', segments: 1, filled: 0, tick: 'manual', scene: true, dome: true, domeHeal: true }] })] });
  const get = id => store.state.tokens.find(t => t.id === id);
  const fin = () => endOfRoundEffects(store.getActiveMap(), store.state.tokens).map(x => `${x.icon} ${x.label} · ${x.token} · ${x.detail}`);
  assert.ok(fin().includes('💚 Rapid Regeneration · P1 · +1 HP · quedan 2 turnos · si no toma el foco antes'), fin().join('\n'));
  assert.ok(fin().includes('🩸 Bleeding · P2 · +1 Stress · a mano (decisión 18)'));
  assert.ok(fin().includes('💫 Stunned · P2 · se quita tras la ronda siguiente · a mano'));
  assert.ok(fin().includes('🫧 Protective Dome · Dome · +1 HP a quien esté dentro (Very Close)'));
  // Round 1 closes and nobody took the Spotlight: the turn counts now, +1 HP.
  nextSpotlightRound(store);
  assert.equal(get('P1').hp.current, 6); assert.equal(get('P1').effectClocks[0].filled, 1);
  assert.equal(get('P2').hp.current, 5, 'a clock saved before turns existed counts too (by name)');
  assert.equal(get('Dome').hp.current, 4, 'Protective Dome: everyone inside clears 1 HP');
  assert.ok(store.state.logs.some(l => l.title === 'Rapid Regeneration' && /Recupera 1 HP \(5 → 6\)/.test(l.details)));
  // Round 2: P1 takes the Spotlight, the turn counts then, and the close does not count it again.
  store.setTokenSpotlight('P1', true);
  assert.equal(get('P1').hp.current, 7); assert.equal(get('P1').effectClocks[0].filled, 2);
  assert.ok(!fin().some(x => x.startsWith('💚 Rapid Regeneration · P1')), 'already counted this round');
  nextSpotlightRound(store);
  assert.equal(get('P1').hp.current, 7, 'once per round');
  assert.equal(get('P2').effectClocks.length, 0, 'the old clock of two turns has ended');
  // Round 3 closes without its Spotlight: the last turn, and the effect ends.
  nextSpotlightRound(store);
  assert.equal(get('P1').hp.current, 8); assert.equal(get('P1').effectClocks.length, 0);
  assert.ok(store.state.logs.some(l => l.title === 'Fin de Rapid Regeneration'));
});
