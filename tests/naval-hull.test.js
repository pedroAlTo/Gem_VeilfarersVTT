import test from 'node:test';
import assert from 'node:assert/strict';
import { applyImpact } from '../src/naval/encounter.js';
import { navalType, resolveHullHit } from '../src/naval/hull.js';
import { SHIP_CATALOG } from '../src/naval/shipCatalog.js';
import { applyCatalog } from '../src/starshipSheetData.js';
import { upgradeHull } from '../src/naval/migrateHull.js';
import { resolveNavalDamage } from '../src/spaceCombatRules.js';

const corvette = fore => ({ major: 6, severe: 12, hull: 20, shieldArcs: { fore } });

test('el blindaje se aplica una vez tras Overkill y Ship of the Line solo se gasta al aplicar daño',()=>{
  const ship=applyCatalog({},'heavy-cruiser'),n={};
  delete ship.tier; // Legacy contacts only stored the catalog ID.
  assert.equal(resolveHullHit(ship,'fore',21,'physical','',n).loss,0);
  assert.equal(applyImpact(ship,'fore',21,'physical','',n).lost,0);
  assert.equal(n.lineHits,undefined);
  assert.equal(ship.shieldArcs.fore,0);
  assert.equal(resolveHullHit(ship,'fore',30,'physical','',n).loss,2);
  assert.equal(n.lineHits,undefined);
  assert.deepEqual([1,2,3].map(()=>applyImpact(ship,'fore',30,'physical','',n).lost),[2,2,3]);
  assert.equal(n.lineHits,2);
  assert.equal(ship.hull,29);
  const crit=resolveNavalDamage({rawDice:9,mountRating:1,tier:4,major:10,severe:20,isCritical:true,declaredSystem:'Weapons'});
  assert.deepEqual([crit.hullLoss,crit.systemIntegrityLoss],[0,0]);
  const s=corvette(4);
  s.regenerated={fore:2};
  assert.equal(resolveHullHit(s,'fore',12,'physical','',null,true).spent,2);
  assert.equal(s.shieldArcs.fore,4);
});


test('todos los perfiles comparten los límites inclusivos y Overkill sin tope', () => {
  assert.equal(SHIP_CATALOG.length,54);
  for (const book of SHIP_CATALOG) {
    const ship = applyCatalog({}, book.id);
    const { major: m, severe: s } = book;
    assert.deepEqual([ship.hull,ship.major,ship.severe],[book.hull,m,s]);
    assert.ok(m>1 && s>m);
    const cases = [0,1,m-1,m,s-1,s,s+9,s+10,s+19,s+20,s+100];
    assert.deepEqual(cases.map(n=>resolveHullHit(ship,'fore',n+book.armor).loss),book.tier===4?[0,0,0,1,1,2,2,3,3,4,12]:[0,1,1,2,2,3,3,4,4,5,13],book.id);
    const legacy={catalogId:book.id,hull:book.legacyHull,maxHull:book.legacyHull};
    upgradeHull(legacy);
    assert.deepEqual([legacy.hull,legacy.maxHull,legacy.major,legacy.severe],[book.hull,book.hull,m,s]);
  }
});

test('el cambio de ficha parte a plena capacidad solo si no había daño', () => {
  const original=applyCatalog({},'core-hauler');
  const next=applyCatalog(original,'core-corvette');
  assert.deepEqual([next.hull,next.shieldArcs.aft],[20,6]);
  original.hull=7;
  assert.equal(applyCatalog(original,'core-corvette').hull,7);
});

test('Light Missile 22 bruto, escudos, previsualización, ARES y Hull actual', () => {
  for (const [slots,expected] of [[0,4],[6,3],[22,0]]) {
    const ship=corvette(slots);
    const view=resolveHullHit(ship,'fore',22);
    assert.deepEqual(ship,corvette(slots));
    assert.deepEqual(applyImpact(ship,'fore',22),view);
    assert.equal(view.lost,expected);
    assert.equal(ship.hull,20-expected);
    assert.equal(ship.shieldArcs.fore,0);
    assert.equal(resolveNavalDamage({rawDice:11,armorSlots:slots}).hullLoss,expected);
  }
  const last = {...corvette(0),hull:2};
  assert.equal(applyImpact(last,'fore',122).lost,2);
  assert.equal(last.hull,0);
});

test('la penetración se aplica después del arco y los tipos no dependen de la animación', () => {
  for(const [tags,type,m,s] of [['Guided','physical',6,12],['Energy, Plasma','energy',4,10],['Void','void',2,8],['Neural','neural',2,8]]){
    assert.equal(navalType(tags),type);
    const hit=resolveHullHit(corvette(6),'fore',s+16,type);
    assert.deepEqual([hit.spent,hit.effectiveMajor,hit.effectiveSevere,hit.loss],[6,m,s,4]);
  }
  const small={...corvette(0),major:3,severe:6};
  assert.equal(resolveHullHit(small,'fore',1,'void').loss,2);
});

test('propiedades navales distinguen Slots retirados y daño que llega al casco', () => {
  for(const [tags,spent,net] of [['Shield-Bypass',0,13],['Shield-Piercing',2,11],
    ['Penetrating 2',5,10],['Shield-Vulnerable',5,1],['Disruptor',5,5]]) {
    const ship=corvette(5);
    const hit=applyImpact(ship,'fore',13,'physical',tags);
    assert.deepEqual([hit.spent,hit.toHull,ship.shieldArcs.fore],[spent,net,5-spent],tags);
  }
});
