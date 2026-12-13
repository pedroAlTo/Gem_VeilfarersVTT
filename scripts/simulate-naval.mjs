// Historical single-mount fit. Use naval-duels.mjs --scan for the current multi-mount comparison.
// npm run simulate:naval. No writes. Same attack stream for every candidate.
import { SHIP_CATALOG as ships } from '../src/naval/shipCatalog.js';
import { WEAPONS } from '../src/naval/encounter.js';
import { hullDamage } from '../src/naval/hull.js';
import assert from 'node:assert/strict';

const original = s => s.legacyHull ?? s.hull;
const mean = xs => xs.reduce((a,b)=>a+b,0)/xs.length;
const round = x => Math.round(x*100)/100;
function dice(seed) {
  return sides => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return 1 + Math.floor(seed / 4294967296 * sides);
  };
}
function shot(die, target, pc, weapon, mr) {
  const a = die(pc ? 12 : 20), b = pc ? die(12) : 0;
  const crit = pc ? a === b : a === 20;
  if (!crit && a + b < target.evasion) return 0;
  let points = weapon.flat;
  for (let i=0; i<weapon.qty*(pc && crit ? 2 : 1); i++)
    points += !pc && crit ? weapon.sides : die(weapon.sides);
  return points * mr;
}
// One incoming shot per round at the same arc, with +2 regeneration. Alternate
// the two attack systems. No maneuver, specialist crew, mods, repairs or rerolls.
const oldLoss = x => x<=0 ? 0 : x<=5 ? 1 : x<=12 ? 2 : x<=20 ? 3 : x<=30 ? 4 : 5+Math.floor((x-31)/10);
const trials = 360;
const weapons = ['slug','missile','pulse'];
function stream(s, mr, seed) {
  const die = dice(seed), pool = [];
  for (let i=0; i<trials; i++) {
    const id = weapons[i % weapons.length];
    const hits = [];
    let shields = s.armor, remaining = original(s), base;
    for(let turn=1; turn<=500; turn++){
      const damage = shot(die,s,i%2===0,WEAPONS[id],mr);
      const net = Math.max(0,damage-shields);
      shields = Math.min(s.armor,Math.max(0,shields-damage)+2);
      if(!net) continue;
      remaining -= oldLoss(net);
      if(remaining<=0 && !base) base = turn;
      hits.push([turn,net]);
      if (base && hits.length >= original(s)) break;
    }
    assert.ok(base);
    pool.push({hits,base,type:id==='pulse'?'energy':'physical'});
  }
  return pool;
}
function evaluate(pool, profile) {
  const {hull,major,severe}=profile;
  return mean(pool.map(({hits,type})=>{
    let left=hull;
    for (const [turn,net] of hits) {
      left -= hullDamage(net,major,severe,type);
      if (left<=0) return turn;
    }
    throw Error('Run longer trials');
  }));
}
const candidates=[];
for(const keep of Array.from({length:21},(_,i)=>60+i)) for(const slope of [12,14,16,18,20,22,24]){
  candidates.push({keep,slope,errors:[],ratios:[],rows:[]});
}
function proposal(s,{keep,slope}) {
  const major = Math.round(2+original(s)*slope/100+s.armor/4);
  return {hull:Math.round(original(s)*keep/100),major,severe:major*2};
}
// Equal weight for each target and each MR. Fit one curve, never a bonus per MR.
for (const s of ships) {
  const samples = [1,2,3].map(mr => stream(s,mr,12700+mr));
  const baseline = samples.map(p=>mean(p.map(x=>x.base)));
  for (const c of candidates) {
    const fit = proposal(s,c);
    const turns = samples.map(p=>evaluate(p,fit));
    for (let j=0;j<3;j++){
      const ratio = turns[j]/baseline[j];
      c.errors.push((ratio-.8)**2);
      c.ratios.push(ratio);
    }
    c.rows.push({id:s.id,old:original(s),...fit,turns:turns.map(round),baseline:baseline.map(round)});
  }
}
candidates.sort((a,b)=>mean(a.errors)-mean(b.errors));
const best=candidates[0];
console.log('Trials',ships.length*trials*3,'per candidate. Hull %, slope %, mean ratio %, RMS error (pp)');
for (const c of candidates.slice(0,12)) console.log(c.keep,c.slope,round(100*mean(c.ratios)),round(100*Math.sqrt(mean(c.errors))));
console.log('Hull, Major/Severe and average rounds under MR ×1 / ×2 / ×3');
for(const row of best.rows) {
  console.log(row.id,row.old,'→',row.hull,`${row.major}/${row.severe}`,row.turns.join(' / '));
  const s = ships.find(s=>s.id===row.id);
  if (s.legacyHull) assert.deepEqual([s.previousHull ?? s.hull,s.major,s.severe],[row.hull,row.major,row.severe]);
}
// Independent cross-check. Play each armed pairing in both roles at Standard.
// A single legal kinetic mount fires per side. Unarmed hulls remain targets only.
function duel(a,b,die) {
  const hp=[a.hull,b.hull], slots=[a.armor,b.armor], pair=[a,b];
  for(let turn=1;turn<=500;turn++){
    for(let i=0;i<2;i++){
      const actor=pair[i], enemy=pair[1-i], j=1-i;
      const gun=WEAPONS[actor.tier===4?'mass-driver':actor.tier===3?'medium-slug':'slug'];
      const raw=shot(die,enemy,i===0,gun,actor.mr);
      hp[j]-=hullDamage(Math.max(0,raw-slots[j]),enemy.major,enemy.severe);
      slots[j]=Math.min(enemy.armor,Math.max(0,slots[j]-raw)+2);
      if(hp[j]<=0)return {turn,winner:i};
    }
  }
  throw Error('Unresolved duel');
}
const armed=ships.map((s,i)=>({...s,...best.rows[i]})).filter(s=>s.hardpoints>0);
const random=dice(12132026);
let count=0;
for(const tier of [1,2,3,4]){
  const lengths=[];
  for(const a of armed.filter(s=>s.tier===tier)) for(const b of armed) {
    for(let i=0;i<100;i++){
      const fight=duel(a,b,random);
      count++;
      if(b.tier===tier)lengths.push(fight.turn);
    }
  }
  lengths.sort((a,b)=>a-b);
  console.log('Same-tier duels',tier,'n',lengths.length,'rounds p10/50/90',...[.1,.5,.9].map(p=>lengths[Math.floor(lengths.length*p)]));
}
console.log('Total duels',count);
if(process.argv.includes('--json'))console.log(JSON.stringify(best.rows));
