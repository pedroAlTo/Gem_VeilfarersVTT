import test, { beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { parseCharacterJSON, initializeImportedResources, characterDetails, setAffiliation, characterKey, exportSystemCharacter, exportNativeCharacter, TRAIT_IDS } from '../src/characterImport.js';
import { createActor, replaceActorSheet } from '../src/actors.js';
import { readCampaign, writeCampaign, listCampaigns } from '../src/persistence.js';

const fixture = () => ({
  app: 'Veilfarers Character Sheet', version: '2.80-RC3.2', exportedAt: 'original',
  future: { preserved: true },
  fields: { name: 'Test Scholar', chosen_path: 'Awakened', ancestry: 'Synthetic', class: 'Scholar', subclass: 'Archaeologist', community: 'Station', level: '1', prof: '1', evasion: '10', thr_major: '5', thr_severe: '11', armor_thr: '4 / 10', s_honed: 'HONED EDGE +0 DAMAGE',
    ...Object.fromEntries(TRAIT_IDS.map((k, i) => [`tr_${k}`, String([-1, 0, 1, 2, 1, 0][i])])),
    base_tr_knowledge: '0', a_exp_0: 'Pattern hunter', a_exp_0_bonus: '+2', a_exp_1: '', a_exp_1_bonus: '+2', s_exp_0: 'Inactive experience', s_exp_0_bonus: '+2',
    wpri_name: 'Net Launcher', wpri_dmg: 'n/a', wpri_dmg_final_aw: 'n/a', wsec_name: 'Laser Rifle', wsec_dmg: 'd8 ene.', a_featname: 'Eureka', a_feattext: 'Hope feature', s_featname: 'Inactive', s_feattext: 'Effort feature', unknown_future_field: 'Keep this',
  },
  tracks: { max: { hp: 5, armor_slots: 3, stress: 6, s_resolve: 2 }, current: {} },
});

test('final Traits and thresholds are imported once; ancestry never rewrites Stress', () => {
  const { token, missing } = parseCharacterJSON(fixture());
  assert.equal(token.traits.knowledge, 2); assert.equal(token.traits.agility, -1);
  assert.deepEqual(token.hp, { current: 5, max: 5, majorThreshold: 5, severeThreshold: 11 });
  assert.equal(token.stress.max, 6); assert.deepEqual(missing.map(x => x.key), ['hp', 'armor_slots', 'stress', 'a_hope']);
  assert.throws(() => initializeImportedResources(parseCharacterJSON(fixture()), {}));
  const initialized = initializeImportedResources(parseCharacterJSON(fixture()), { hp: 4, armor_slots: 2, stress: 1, a_hope: 2 });
  assert.equal(initialized.hp.current, 4); assert.equal(initialized.hope, 2);
});
test('current creator exports (2.84, schema 2) import without a version warning; unknown families still warn', () => {
  const f = fixture(); f.version = '2.84-RC3.2'; f.schema = 'veilfarers.character/2'; f.characterId = 'abc'; f.fields.character_id = 'abc';
  const p = parseCharacterJSON(f);
  assert.ok(!p.warnings.some(w => w.startsWith('Versión')));
  assert.equal(characterKey(p.token), 'system:abc');
  const old = fixture(); old.version = '3.10';
  assert.ok(parseCharacterJSON(old).warnings.some(w => w.startsWith('Versión')));
});
test('current resource zeros survive import and no-damage weapons stay no-damage', () => {
  const f = fixture(); f.tracks.current = { hp: 0, stress: 0, armor_slots: 0, a_hope: 0, s_effort: 0, s_resolve: 0 };
  const p = parseCharacterJSON(f); assert.equal(p.missing.length, 0); assert.equal(p.token.hp.current, 0);
  assert.equal(characterDetails(p.token).weapons[0].damage, 'n/a');
});
test('only active Path experiences and features are shown, empty experience slots are not invented', () => {
  const token = parseCharacterJSON(fixture()).token, d = characterDetails(token);
  assert.deepEqual(d.experiences, [{ name: 'Pattern hunter', bonus: '+2' }]);
  assert.ok(d.features.some(([k]) => k === 'Eureka')); assert.ok(!d.features.some(([k]) => k === 'Inactive'));
  token.path = 'Sleeping'; assert.equal(characterDetails(token).experiences[0].name, 'Inactive experience');
});
test('creator export preserves unrecognized fields and updates edited current/final stats', () => {
  const original = fixture(), token = parseCharacterJSON(original).token;
  token.hp.current = 2; token.traits.strength = 3; token.hope = 4;
  const exported = exportSystemCharacter(token), reimport = parseCharacterJSON(exported);
  assert.deepEqual(exported.future, original.future); assert.equal(exported.fields.unknown_future_field, 'Keep this');
  assert.equal(exported.fields.s_exp_0, 'Inactive experience'); assert.equal(exported.fields.base_tr_knowledge, '0');
  assert.equal(reimport.token.hp.current, 2); assert.equal(reimport.token.traits.strength, 3); assert.equal(reimport.token.hope, 4);
  assert.equal(original.tracks.current.hp, undefined);
});
test('duplicate matching ignores export timestamp, uses source ID when supplied', () => {
  const a = fixture(), b = fixture(); b.exportedAt = 'later';
  assert.equal(characterKey(parseCharacterJSON(a).token), characterKey(parseCharacterJSON(b).token));
  a.fields.character_id = 'VF-23'; b.fields.character_id = 'VF-23'; b.fields.name = 'Renamed';
  assert.equal(characterKey(parseCharacterJSON(a).token), characterKey(parseCharacterJSON(b).token));
});
test('bad schemas, invalid numbers and inverted thresholds fail before a token exists', () => {
  for (const mutate of [f => { f.fields.tr_agility = 'n/a'; }, f => { f.tracks.current.hp = 500; }, f => { f.fields.thr_major = 99; }, f => { f.fields.chosen_path = 'Other'; }]) {
    const f = fixture(); mutate(f); assert.throws(() => parseCharacterJSON(f));
  }
  assert.throws(() => parseCharacterJSON('{broken')); assert.throws(() => parseCharacterJSON({ app: 'Other' }));
});
test('actor creation honors supplied stats and coordinates zero; batch IDs are unique', () => {
  const imported = parseCharacterJSON(fixture()).token;
  const a = createActor({ ...imported, x: 0, y: 0 }, 'm'), b = createActor(imported, 'm');
  assert.equal(a.x, 0); assert.equal(a.y, 0); assert.notEqual(a.id, b.id); assert.equal(a.hp.max, 5);
});
test('reimport preserves token placement, portrait, visibility and tactical overlays', () => {
  const old = createActor({ ...parseCharacterJSON(fixture()).token, x: 0, y: 42, hidden: true, avatarUrl: 'portrait.png', displayOverlays: [{ statKey: 'hp' }] }, 'other-map');
  const next = parseCharacterJSON(fixture()).token; next.hp.max = 8;
  const result = replaceActorSheet(old, next);
  for (const k of ['id', 'mapId', 'x', 'y', 'hidden', 'avatarUrl', 'displayOverlays']) assert.deepEqual(result[k], old[k]);
  assert.equal(result.hp.max, 8);
});
test('native adversary export/import preserves real combat fields without PC Path inference', () => {
  const token = createActor({ actorType: 'adversary', isPlayer: false, attackModifier: 3, evasion: 13, damageExpression: '1d8+1 Phys + 1d4 Shock', hp: { current: 12, max: 12, majorThreshold: 10, severeThreshold: 18 }, featureNotes: 'Overclock' }, 'm');
  const result = createActor(parseCharacterJSON(exportNativeCharacter(token)).token, 'new-map');
  assert.equal(result.path, ''); assert.equal(result.attackModifier, 3); assert.equal(result.hp.max, 12); assert.equal(result.damageExpression, token.damageExpression); assert.notEqual(result.id, token.id);
});

const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost' });
for (const k of ['window', 'document', 'HTMLElement', 'customElements', 'MutationObserver', 'localStorage', 'Event', 'CustomEvent', 'FormData']) globalThis[k] = dom.window[k];
const { store } = await import('../src/state.js'); await store.ready;
const { openDossier } = await import('../src/dossierUI.js');
const { TokenHUD } = await import('../src/tokenSheet.js');
const { DiceRollerSidebar } = await import('../src/diceRoller.js');
const { performGameAction } = await import('../src/gameActions.js');
const original = structuredClone(store.state);
beforeEach(async () => {
  await store.saveQueue.catch(() => {}); localStorage.clear(); document.body.replaceChildren();
  store.state = structuredClone(original); store.listeners.clear(); store.sessionRole = 'local'; store.storageReadFailed = false; store.sessionBusy = false;
  localStorage.setItem('veilvtt.activeCampaign', store.state.campaignId);
});
after(async () => { await store.saveQueue.catch(() => {}); dom.window.close(); });

test('multi-actor import is atomic and a duplicate update cannot overwrite silently', () => {
  const before = structuredClone(store.state.tokens), good = parseCharacterJSON(fixture()).token;
  assert.throws(() => store.importActors([{ token: good }, { token: { ...good, hp: { current: 5, max: 1 } } }]));
  assert.deepEqual(store.state.tokens, before);
  assert.throws(() => store.importActors([{ token: good, updateId: before[0].id }, { token: good, updateId: before[0].id }]));
  assert.deepEqual(store.state.tokens, before);
  store.importActors([{ token: good }]); assert.equal(store.state.tokens.at(-1).hp.max, 5);
});
test('saved sessions isolate maps, actors, logs, clocks and ship state; reload opens the selected identity', async () => {
  store.state.logs = [{ title: 'Preserve log' }]; store.state.clocks[0].position = { x: 0, y: 55 }; store.state.starship.pearls = 0;
  await store.saveToStorage(); await store.saveQueue;
  const id = store.state.campaignId, before = store.serializeCampaign();
  await store.createSession('Empty'); const emptyId = store.state.campaignId;
  assert.notEqual(emptyId, id); assert.equal(store.state.tokens.length, 0); assert.equal(store.state.logs.length, 0); assert.equal(store.state.maps.length, 1);
  assert.notEqual(store.state.maps[0].id, before.maps[0].id);
  await store.openSession(id);
  for (const key of ['maps', 'tokens', 'clocks', 'logs', 'starship']) assert.deepEqual(store.state[key], before[key]);
  const reloaded = new store.constructor(); await reloaded.ready;
  assert.equal(reloaded.state.campaignId, id); assert.equal(reloaded.state.logs[0].title, 'Preserve log');
  assert.equal((await listCampaigns()).length, 2);
});
test('duplicate and rename retain independent identities and export/import creates another copy', async () => {
  await store.saveToStorage(); const first = store.state.campaignId;
  await store.createSession('Copy', true); const copy = store.state.campaignId;
  assert.notEqual(first, copy); assert.equal(store.state.tokens.length, original.tokens.length);
  await store.renameSession('Renamed'); assert.equal(store.state.campaignId, copy);
  assert.equal((await readCampaign(copy)).campaignName, 'Renamed');
  assert.equal(await store.importCampaignJSON(JSON.stringify(store.serializeCampaign())), true);
  assert.notEqual(store.state.campaignId, copy); assert.equal((await listCampaigns()).length, 3);
});
test('failed save blocks a session switch and retains current actor data and active ID', async () => {
  const proto = Object.getPrototypeOf(localStorage), set = proto.setItem;
  const id = store.state.campaignId, before = structuredClone(store.state.tokens);
  proto.setItem = () => { throw new Error('Quota exceeded'); };
  try { await assert.rejects(store.createSession('Must not open'), /Quota/); }
  finally { proto.setItem = set; }
  assert.equal(store.state.campaignId, id); assert.deepEqual(store.state.tokens, before); assert.equal(store.sessionBusy, false);
});
test('unknown saved ID does not inherit the legacy campaign; malformed archive does not replace active', async () => {
  localStorage.setItem('veilvtt_campaign_data_v1207', JSON.stringify(store.serializeCampaign()));
  assert.equal(await readCampaign('missing'), null);
  const id = store.state.campaignId;
  assert.equal(await store.importCampaignJSON(JSON.stringify(fixture())), false); assert.equal(store.state.campaignId, id);
  await writeCampaign('bad', { ...store.serializeCampaign(), maps: null });
  await assert.rejects(store.openSession('bad')); assert.equal(store.state.campaignId, id);
});
test('ficha renders active references safely, saves Evasion and keeps Resolve maximum independent', () => {
  const token = createActor(parseCharacterJSON(fixture()).token, store.state.activeMapId);
  token.name = '<img src=x onerror=alert(1)>'; token.path = 'Sleeping'; token.resolve.current = 1;
  store.state.tokens.push(token);
  const modal = openDossier(token, () => {});
  assert.equal(modal.querySelectorAll('.dossier-hero img').length, 1);
  assert.equal(modal.querySelector('.dossier-portrait').getAttribute('src'), token.avatarUrl);
  assert.equal(modal.querySelector('.dossier-hero [onerror]'), null);
  assert.equal(modal.querySelector('[name=resolve_max]').value, '2');
  modal.querySelector('[name=evasion]').value = '14';
  modal.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  const saved = store.state.tokens.find(t => t.id === token.id);
  assert.equal(saved.evasion, 14); assert.equal(saved.resolve.max, 2); assert.equal(saved.resolve.current, 1);
});
test('NPC quickbar shows Evasion and attack instead of Hope/Effort', () => {
  const token = store.addToken({ actorType: 'adversary', isPlayer: false, evasion: 13, attackModifier: 3 });
  store.state.selectedTokenId = token.id;
  const root = document.createElement('div'); document.body.append(root); const hud = new TokenHUD(root);
  assert.match(root.textContent, /EVASION 13/); assert.doesNotMatch(root.textContent, /HOPE|EFFORT/);
  hud.isExpanded = true; hud.render(); assert.doesNotMatch(root.textContent, /BURNOUT|BEAR DOWN/);
});
test('an NPC check adds its printed Trait with the d20 (canon 12.7 + decision 6); +0 when unprinted', () => {
  const token = store.addToken({ actorType: 'adversary', isPlayer: false, attackModifier: 3, traits: { agility: -1 } });
  const result = performGameAction({ type: 'CHECK', actorId: token.id, options: { traitId: 'agility', dc: 15 } });
  assert.equal(result.traitMod, -1); assert.equal(result.traitName, 'agility'); assert.equal(result.keeperD20, true);
  const unprinted = performGameAction({ type: 'CHECK', actorId: token.id, options: { traitId: 'presence', dc: 15 } });
  assert.equal(unprinted.traitMod, 0);
});
test('dice actor and experiences reset when switching into an empty session', async () => {
  const token = store.addToken(parseCharacterJSON(fixture()).token); store.state.selectedTokenId = token.id;
  const root = document.createElement('div'); document.body.append(root); new DiceRollerSidebar(root);
  const select = root.querySelector('#dice_experience_select'); select.value = '0'; select.onchange();
  assert.equal(root.querySelector('#dice_exp_mod').value, '2');
  await store.createSession('No stale actor');
  assert.equal(root.querySelector('#dice_actor_name').textContent, 'Selecciona un actor');
  assert.equal(root.querySelector('#roll_check_btn').disabled, true);
  assert.equal(root.querySelector('#dice_exp_mod').value, '0');
});

test('affiliations with Standing, connections, seeds, loadout and vault are read from the imported sheet', () => {
  const doc = fixture();
  Object.assign(doc.fields, {
    affiliation: 'House Joric', aff_standing: '2', aff_reputation: 'Trusted', aff_call: true,
    aff_2_affiliation: 'Free Traders', aff_2_standing: '0', aff_2_reputation: '', aff_2_call: '',
    aff_3_affiliation: '', aff_3_standing: '', aff_tokens: '3', aff_notes: 'Owes the quartermaster.',
    conn_first: 'Vea pulled me out of the wreck.', conn_debt: '', conn_friction: 'Harker distrusts my methods.',
    seed_motive: 'The map my mother left.', seed_loss: 'My first ship.',
    signature_trait: 'Knowledge', a_loadout_cap: '5', a_vault: 'Spark of Hope\nSilver Tongue',
    a_pwr_0_n: 'Veil Sensitivity', a_pwr_0_d: 'Sense the Veil.', a_pwr_0_rc: '1',
  });
  const token = parseCharacterJSON(doc).token, d = characterDetails(token);
  assert.deepEqual(d.affiliations, [
    { name: 'House Joric', standing: '2', reputation: 'Trusted', callUsed: true, prefix: 'aff_' },
    { name: 'Free Traders', standing: '0', reputation: '', callUsed: false, prefix: 'aff_2_' },
  ]);
  assert.equal(d.affiliationTokens, '3'); assert.equal(d.factionNotes, 'Owes the quartermaster.');
  assert.deepEqual(d.connections.map(([k]) => k), ['First Bond', 'Friction']);
  assert.deepEqual(d.seeds.map(([k]) => k), ['What keeps you flying?', 'What did the road take?']);
  assert.equal(d.signatureTrait, 'Knowledge'); assert.equal(d.loadoutCap, '5'); assert.match(d.vault, /Silver Tongue/);
  assert.equal(d.powers[0].name, 'Veil Sensitivity');
  // A Sleeping character has no power loadout, and a local actor has none of these.
  token.path = 'Sleeping'; assert.equal(characterDetails(token).vault, ''); assert.equal(characterDetails(token).affiliations.length, 2);
  const local = characterDetails({ name: 'Local', path: 'Awakened' });
  assert.deepEqual([local.affiliations, local.connections, local.seeds], [[], [], []]);
});

test('every player character has a Vínculos tab; affiliations and connections are edited, escaped, saved and exported', () => {
  const doc = fixture();
  Object.assign(doc.fields, { affiliation: '"><b>House Joric</b>', aff_standing: '2', conn_first: 'Vea pulled me out.', a_vault: 'Spark of Hope', a_loadout_cap: '5', a_pwr_0_n: 'Veil Sensitivity', a_pwr_0_d: 'Sense.' });
  const token = createActor(parseCharacterJSON(doc).token, store.state.activeMapId); store.state.tokens.push(token);
  const modal = openDossier(token, () => {});
  const tab = modal.querySelector('[data-tab="background"]'), panel = modal.querySelector('[data-panel="background"]');
  assert.ok(tab && panel.hidden);
  tab.click(); assert.equal(panel.hidden, false);
  assert.equal(panel.querySelectorAll('.dossier-affiliations article').length, 3, 'the three slots of the sheet');
  assert.equal(panel.querySelector('[name=aff_0_name]').value, '"><b>House Joric</b>'); assert.equal(panel.querySelectorAll('b').length, 0);
  assert.match(modal.querySelector('[data-panel="reference"]').textContent, /LOADOUT · 1 \/ 5/);
  assert.match(modal.querySelector('[data-panel="reference"]').textContent, /Spark of Hope/);
  assert.ok(modal.querySelector('.dossier-footer button[type=submit], .dossier-tabs button[type=submit]'), 'save stays reachable (HANDOVER §4)');
  // The Keeper raises Standing, spends the Call, adds a second affiliation and rewrites a connection.
  panel.querySelector('[name=aff_0_standing]').value = '3';
  panel.querySelector('[name=aff_0_call]').checked = true;
  panel.querySelector('[name=aff_1_name]').value = 'Free Traders';
  panel.querySelector('[name=conn_friction]').value = 'Harker distrusts my methods.';
  modal.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  const saved = store.state.tokens.find(t => t.id === token.id), d = characterDetails(saved);
  assert.equal(d.affiliations[0].standing, '3'); assert.equal(d.affiliations[0].callUsed, true);
  assert.equal(d.affiliations[1].name, 'Free Traders');
  assert.deepEqual(d.connections.map(([k]) => k), ['First Bond', 'Friction']);
  const exported = exportSystemCharacter(saved).fields;
  assert.equal(exported.aff_standing, '3'); assert.equal(exported.aff_2_affiliation, 'Free Traders'); assert.equal(exported.conn_friction, 'Harker distrusts my methods.');
  assert.throws(() => setAffiliation(saved, 'name', {}), /afiliación/);
});

test('a character made in the VTT, with no imported sheet, also keeps affiliations and connections', () => {
  const local = store.state.tokens.find(t => t.isPlayer && !t.sourceCharacter);
  assert.ok(local, 'a default crew member');
  const modal = openDossier(local, () => {});
  const panel = modal.querySelector('[data-panel="background"]');
  assert.ok(modal.querySelector('[data-tab="background"]') && panel);
  panel.querySelector('[name=aff_0_name]').value = 'House Kurogane';
  panel.querySelector('[name=aff_0_standing]').value = '1';
  panel.querySelector('[name=conn_debt]').value = 'A favour owed to Vea.';
  modal.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  const saved = store.state.tokens.find(t => t.id === local.id), d = characterDetails(saved);
  assert.deepEqual(d.affiliations.map(a => [a.name, a.standing]), [['House Kurogane', '1']]);
  assert.deepEqual(d.connections, [['Open Debt', 'A favour owed to Vea.']]);
  assert.equal(saved.sourceCharacter, undefined);
  // Adversaries have no such tab.
  const npc = store.state.tokens.find(t => !t.isPlayer);
  if (npc) { const other = openDossier(npc, () => {}); assert.equal(other.querySelector('[data-tab="background"]'), null); other.remove(); }
});

test('the sheet opens in Básica for players and Completa for the Keeper, remembers the choice and never loses data', () => {
  localStorage.removeItem('veil_sheet_view');
  const token = store.state.tokens.find(t => t.isPlayer);
  const keeperModal = openDossier(token, () => {});
  assert.equal(keeperModal.dataset.sheetView, 'full');
  const maxLabel = keeperModal.querySelector('[name=hp_max]').closest('label');
  assert.ok(maxLabel.classList.contains('sheet-full'));
  for (const name of ['hp_current', 'evasion', 'majorThreshold', 'trait_agility', 'featureNotes'])
    assert.equal(keeperModal.querySelector(`[name=${name}]`).closest('.sheet-full'), null, name + ' stays in Básica');
  assert.equal(keeperModal.querySelector('.dossier-footer button[type=submit]').closest('.sheet-full'), null);
  keeperModal.querySelector('[data-view="basic"]').click();
  assert.equal(keeperModal.dataset.sheetView, 'basic'); assert.equal(localStorage.getItem('veil_sheet_view'), 'basic');
  // Hidden fields still travel with the form: saving in Básica keeps maximums and identity.
  const before = structuredClone(store.state.tokens.find(t => t.id === token.id));
  keeperModal.querySelector('[name=hp_current]').value = String(before.hp.max - 1);
  keeperModal.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  const saved = store.state.tokens.find(t => t.id === token.id);
  assert.equal(saved.hp.current, before.hp.max - 1); assert.equal(saved.hp.max, before.hp.max); assert.equal(saved.name, before.name);
  const again = openDossier(saved, () => {});
  assert.equal(again.dataset.sheetView, 'basic', 'remembered');
  again.remove(); localStorage.removeItem('veil_sheet_view');
  const css = readFileSync(new URL('../src/dossiers.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-sheet-view='basic'\] \.sheet-full \{ display:none !important; \}/);
});

test('the compact Sleeper bar spends and regains Resolve with the recorded die and respects control', () => {
  const token = store.addToken({ name: 'Lucy Fer', actorType: 'player', path: 'Sleeping', resolve: { current: 1, max: 2, dieType: 'd6' } });
  store.state.selectedTokenId = token.id;
  const root = document.createElement('div');
  document.body.append(root);
  const hud = new TokenHUD(root);
  const button = delta => root.querySelector('[data-quick-stat="resolve"][data-delta="' + delta + '"]');
  const meter = () => root.querySelector('[role=meter][aria-label="Resolve · d6"]');
  assert.ok(root.querySelector('[role=meter][aria-label="EFFORT"]'));
  assert.equal(meter().getAttribute('aria-valuetext'), '1 / 2');
  button(-1).click(); assert.equal(button(-1).disabled, true);
  button(1).click(); button(1).click(); assert.equal(button(1).disabled, true);
  assert.deepEqual(store.getSelectedToken().resolve, { current: 2, max: 2, dieType: 'd6' });
  // A player sees only their own character's numbers (v2.58.0): not one they do not play.
  store.state.userRole = 'player'; store.state.claimedTokenId = null; hud.render();
  assert.equal(meter(), null); assert.equal(button(-1), null);
  assert.equal(root.querySelector('[role=meter]'), null, 'no numbers of a character that is not theirs');
  store.state.claimedTokenId = token.id; hud.render();
  assert.ok(meter()); assert.ok(button(-1), 'their own: they can change it');
  store.getSelectedToken().path = 'Awakened'; hud.render();
  assert.equal(meter(), null); assert.ok(root.querySelector('[role=meter][aria-label="HOPE"]'));
  store.state.claimedTokenId = null;
});

test('the Ficha picks Class, Subclass, rank, Ancestry and Community from the Corebook lists and gives their cards (v2.67.0)', async () => {
  const { loadCardData } = await import('../src/cardData.js');
  const { grantedCards, currentIdentity, identityPatch } = await import('../src/identityPicker.js');
  const rules = await loadCardData();
  const local = store.state.tokens.find(t => t.isPlayer && !t.sourceCharacter);
  Object.assign(local, { path: 'Awakened', characterClass: 'Homebrew', subclass: '', species: '', community: '' });
  const modal = openDossier(local, () => {});
  const pick = key => modal.querySelector(`[data-identity="${key}"]`);
  for (const key of ['characterClass', 'subclass', 'subclassRank', 'species', 'community']) assert.equal(pick(key)?.tagName, 'VF-SELECT', `${key} is a selector, not free text`);
  assert.equal(modal.querySelector('input[name=characterClass], input[name=species], input[name=community], input[name=subclass]'), null);
  assert.match(modal.querySelector('[data-identity-box]').textContent, /Ahora: «Homebrew»/, 'an unknown free text is shown, not lost');
  assert.equal(pick('characterClass').querySelectorAll('option').length, rules.classes.length + 1);
  // Choosing a class lists its subclasses on this Path; the card list follows.
  pick('characterClass').value = 'Mystic'; pick('characterClass').dispatchEvent(new Event('change'));
  const mystic = rules.classes.find(c => c.name === 'Mystic');
  assert.deepEqual([...pick('subclass').querySelectorAll('option')].slice(1).map(o => o.value), mystic.awakenedSubclasses.map(b => b.name));
  pick('subclass').value = mystic.awakenedSubclasses[0].name; pick('subclass').dispatchEvent(new Event('change'));
  pick('species').value = rules.ancestries[0].name; pick('species').dispatchEvent(new Event('change'));
  pick('community').value = rules.communities[0].name; pick('community').dispatchEvent(new Event('change'));
  const list = modal.querySelector('[data-identity-cards]').textContent;
  assert.match(list, /Cartas que recibe/);
  for (const name of [rules.communities[0].name]) assert.match(list, new RegExp(name.split(' ')[0]));
  modal.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  const saved = store.state.tokens.find(t => t.id === local.id);
  assert.equal(saved.characterClass, 'Mystic'); assert.equal(saved.subclass, mystic.awakenedSubclasses[0].name);
  assert.equal(saved.species, rules.ancestries[0].name); assert.equal(saved.community, rules.communities[0].name);
  assert.equal(saved.roleTag, `Mystic · ${mystic.awakenedSubclasses[0].name}`);
  assert.deepEqual(currentIdentity(saved, rules), { species: rules.ancestries[0].name, community: rules.communities[0].name, characterClass: 'Mystic', subclass: mystic.awakenedSubclasses[0].name, subclassRank: 'Foundation' });
  // The rank raises the subclass features given; nothing touched writes nothing.
  const foundation = grantedCards(saved, currentIdentity(saved, rules), rules), mastery = grantedCards(saved, { ...currentIdentity(saved, rules), subclassRank: 'Mastery' }, rules);
  assert.ok(foundation.some(c => c.kind === 'Clase') && foundation.some(c => c.kind === 'Ancestry') && foundation.some(c => c.kind === 'Community'));
  assert.ok(mastery.length > foundation.length, 'Specialization and Mastery add subclass features');
  assert.deepEqual(identityPatch(saved, currentIdentity(saved, rules), rules), {});
  // A Sleeping character sees the Sleeping subclasses and gets its Resolve Moves.
  const sleeper = { ...saved, path: 'Sleeping', subclass: '' };
  const again = openDossier(sleeper, () => {});
  assert.deepEqual([...again.querySelector('[data-identity="subclass"]').querySelectorAll('option')].slice(1).map(o => o.value), mystic.sleepingSubclasses.map(b => b.name));
  again.remove();
  const soldier = rules.classes.find(c => c.name === 'Soldier');
  const moves = grantedCards({ path: 'Sleeping' }, { characterClass: 'Soldier', subclass: soldier.sleepingSubclasses[0].name, subclassRank: 'Foundation', species: '', community: '' }, rules);
  assert.ok(moves.some(c => c.kind === 'Resolve Move'), 'a Sleeping class gives its Resolve Moves');
  assert.ok(moves.some(c => /Effort Feature/.test(c.subtitle)), 'and its Effort Feature');
});

test('a new Class brings the Powers of its Domains, in the Ficha and in the token settings (v2.68.4)', async () => {
  const { loadCardData } = await import('../src/cardData.js');
  const { domainPowerChoice, applyDomainPowers, currentIdentity } = await import('../src/identityPicker.js');
  const { loadoutNames, vaultNames } = await import('../src/loadoutCards.js');
  const rules = await loadCardData();
  const l1 = d => rules.powers.filter(p => p.d === d && p.l === 1);
  const local = store.state.tokens.find(t => t.isPlayer && !t.sourceCharacter);
  const [k, s] = [l1('Kinetic')[0], l1('Synthesis')[0]];
  Object.assign(local, { path: 'Awakened', level: 1, characterClass: 'Soldier', subclass: '', advancement: {}, sheetFields: {
    a_domain_ref: 'Kinetic & Synthesis', a_loadout_cap: '5', a_vault: '',
    a_pwr_0_n: k.n, a_pwr_0_d: 'Kinetic · L1', a_pwr_0_rc: '0', a_pwr_1_n: s.n, a_pwr_1_d: 'Synthesis · L1', a_pwr_1_rc: '0' } });
  // Same Domains: nothing to choose.
  assert.equal(domainPowerChoice(local, currentIdentity(local, rules), rules), null);
  const pilot = domainPowerChoice(local, { ...currentIdentity(local, rules), characterClass: 'Pilot' }, rules);
  assert.deepEqual(pilot.domains, ['Void', 'Tech']);
  assert.equal(pilot.ticked.length, 2, 'as many Powers as it had, in level order');
  assert.ok(pilot.ticked.every(n => ['Void', 'Tech'].includes(rules.powers.find(p => p.n === n).d)));
  assert.deepEqual(new Set(pilot.ticked.map(n => rules.powers.find(p => p.n === n).d)), new Set(['Void', 'Tech']), 'one of each Domain');
  assert.deepEqual(pilot.removed, [k.n, s.n]);
  assert.ok(pilot.candidates.every(p => p.l <= 1), 'up to the character level');
  // In the Ficha: the Class selector shows the Domain Powers; saving rewrites Loadout and Domains.
  const modal = openDossier(local, () => {});
  const pick = key => modal.querySelector(`[data-identity="${key}"]`);
  const powers = modal.querySelector('[data-domain-powers]');
  assert.equal(powers.hidden, true, 'hidden while the Domains stay');
  pick('characterClass').value = 'Pilot'; pick('characterClass').dispatchEvent(new Event('change'));
  assert.equal(powers.hidden, false);
  assert.match(powers.textContent, /Poderes de dominio · Void & Tech/);
  assert.match(powers.textContent, new RegExp(`Salen: ${k.n}`));
  assert.equal(powers.querySelectorAll('[data-domain-power]:checked').length, 2);
  modal.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  let saved = store.state.tokens.find(t => t.id === local.id);
  assert.equal(saved.characterClass, 'Pilot');
  assert.deepEqual(loadoutNames(saved).sort(), [...pilot.ticked].sort());
  assert.equal(saved.sheetFields.a_domain_ref, 'Void & Tech');
  // A Mystic needs its Veil Alignment first; Void gives Neural & Void.
  const mystic = domainPowerChoice(saved, { ...currentIdentity(saved, rules), characterClass: 'Mystic' }, rules, '');
  assert.equal(mystic.complete, false);
  // In the token settings the same selectors replace the free text of a character.
  const { TokenHUD } = await import('../src/tokenSheet.js');
  const root = document.createElement('div'); document.body.append(root);
  new TokenHUD(root).openTokenSettingsModal(saved);
  const sheet = document.querySelector('.sheet-modal-box').closest('.veil-modal-backdrop');
  assert.equal(sheet.querySelector('#sheet_role'), null, 'no free text for a character');
  const sel = key => sheet.querySelector(`[data-identity="${key}"]`);
  sel('characterClass').value = 'Mystic'; sel('characterClass').dispatchEvent(new Event('change'));
  const veil = sheet.querySelector('[data-identity-veil]');
  assert.equal(sheet.querySelector('[data-veil-field]').hidden, false, 'a Mystic shows its Veil Alignment');
  assert.match(sheet.querySelector('[data-domain-powers]').textContent, /Veil Alignment/);
  veil.value = 'Void'; veil.dispatchEvent(new Event('change'));
  const boxes = [...sheet.querySelectorAll('[data-domain-power]')];
  assert.ok(boxes.length && boxes.every(b => ['Neural', 'Void'].includes(rules.powers.find(p => p.n === b.dataset.domainPower).d)));
  // A third Power ticked by hand: with a cap of 5 all go to the Loadout.
  boxes.find(b => !b.checked).click();
  const chosen = [...sheet.querySelectorAll('[data-domain-power]:checked')].map(b => b.dataset.domainPower);
  assert.equal(chosen.length, 3);
  sheet.querySelector('#sheet_save_btn').click();
  saved = store.state.tokens.find(t => t.id === local.id);
  assert.equal(saved.characterClass, 'Mystic'); assert.equal(saved.roleTag, 'Mystic');
  assert.equal(saved.sheetFields.a_domain_ref, 'Neural & Void · Veil Alignment — Void');
  assert.deepEqual(loadoutNames(saved).sort(), chosen.sort());
  // Over the cap, the rest goes to the Vault.
  const capped = applyDomainPowers({ ...saved, sheetFields: { ...saved.sheetFields, a_loadout_cap: '2' } }, rules, { domains: ['Neural', 'Void'], veil: 'Void', chosen });
  assert.equal(loadoutNames(capped).length, 2); assert.equal(vaultNames(capped).length, 1);
  assert.throws(() => applyDomainPowers(saved, rules, { domains: ['Neural'], chosen }), /Veil Alignment/);
});
