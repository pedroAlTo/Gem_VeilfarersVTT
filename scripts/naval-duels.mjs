// Run from the repository root with node scripts/naval-duels.mjs [--json].
// Scenario analysis, not a change to the live VTT. Assumptions in HANDOVER.md.
import { pathToFileURL } from 'node:url';
import { covers, mountArc, tierPenalty } from '../src/naval/mountRules.js';
import assert from 'node:assert/strict';
import { shipById, SHIP_CATALOG, SHIP_WEAPONS, familiesFor, BANDS, mountRatingFor } from '../src/naval/shipCatalog.js';
import { WEAPONS, inRange } from '../src/naval/encounter.js';
import { navalType, recoverArcs, resolveHullHit } from '../src/naval/hull.js';

const seed = 1271213;
// Optional System Damage (12.8): a single hit that removes 3+ Hull costs one System 1 Integrity
// (d8; `--system-choose` = the attacker has data and names Weapons). Staged: Integrity 2 = -1,
// 1 = -1 and Disadvantage, 0 = offline. Weapons Integrity is the struck mount's.
const systemDamage = process.argv.includes('--system-damage');
const systemChoose = process.argv.includes('--system-choose');
// Sensor Lock DC by the target's Tier since 14 Dec 2026 (10/15/20/25/30); `--band-lock` reproduces the
// earlier DC by range band (Adjacent 5 ... Extreme 25).
const lockDC = (band, tier) => process.argv.includes('--band-lock') ? 5+5*band : 5+5*Math.min(5,tier);
const strain = value => systemDamage && value > 0 && value < 3 ? { mod: -1, dis: value === 1 } : { mod: 0, dis: false };
const trials = 10000;
const standard = ['core-courier','core-corvette','core-frigate','core-heavy-cruiser'];
const corvette = standard[1], cruiser = standard[3];
const kits = [
  [],
  ['missile','slug','missile'],
  ['plasma-cannon','medium-slug','missile'],
  ['mass-driver','plasma-cannon','medium-slug','mass-driver'],
  ['mass-driver','heavy-plasma-lance','capital-missile','singularity-cannon','mass-driver','heavy-plasma-lance'],
];
const weapons = new Map(SHIP_WEAPONS.filter(w => WEAPONS[w.id]).map(w => {
  const cost = w.hardpoints;
  const type = ['phase-disruptor','spread-laser-array','kurogane-m90','beam-cannon','pulse-laser'].includes(w.id)
    ? 'energy' : navalType(w.tags);
  return [w.id,{...WEAPONS[w.id],id:w.id,cost,type,
    heat:1+Number(type==='energy')+Number(w.tags.includes('Overheat')),
    rapid:w.tags.includes('Rapid Fire'),slow:w.tags.includes('Slow'),
    capital:/\bCapital\b/.test(w.tags) && !w.tags.includes('Anti-Capital'),
    anti:w.tags.includes('Anti-Fighter'),accurate:w.tags.includes('Accurate'),
    ion:w.tags.includes('Ion'),emp:w.tags.includes('EMP'),jam:/Volatile|Overheat/.test(w.tags)}];
}));

// Counter-based dice. A reroll or an early knockout does not advance the other
// gunner's stream. The two damage rules get identical rolls for identical actions.
function die(key, sides) {
  key = Math.imul(key ^ (key >>> 16), 0x7feb352d);
  key = Math.imul(key ^ (key >>> 15), 0x846ca68b);
  return 1+Math.floor(((key ^ (key >>> 16))>>>0)*sides/4294967296);
}
function profile(id, ids, simple) {
  const h=shipById(id);
  const guns=(ids || kits[h.tier].slice(0,h.hardpoints)).map(k=>weapons.get(k));
  assert.ok(guns.every(w=>w && familiesFor(h.tier).includes(w.family)),id);
  assert.equal(guns.reduce((n,w)=>n+w.cost,0),simple?1:h.hardpoints,id);
  return {h,guns};
}
function launch({h,guns},pc,old) {
  const a=h.armor;
  return {h,pc, tier:old || process.argv.includes('--pre-armor')?undefined:h.tier, hull:old?(h.previousHull??h.hull):h.hull,major:h.major,severe:h.severe,
    shieldArcs:{fore:a,port:a,starboard:a,aft:a,maxPerArc:a},plasma:{},
    mounts:guns.map((w,index)=>({w,arc:mountArc(w,index),hp:3,ready:1,guided:w.guided,jammed:false})),
    drive:3,sensors:3,heat:0,mode:0,evade:0,exposed:false,aim:false,visible:0,
    plates:h.id==='heavy-cruiser'?2:0,shots:0,hits:0,overflows:0,repairs:0,fixes:0,peak:0,first:0};
}
function check(s, key, dc, mod, adv=false, dis=false, simple=false) {
  const a=die(key,s.pc?12:20), b=s.pc?die(key+1,12):0;
  const crit=s.pc?a===b:a===20;
  const edge=Number(adv)-Number(dis || (!simple && s.hull<=2));
  return {crit,hit:crit || a+b+mod+edge*die(key+2,6)>=dc, fear:b>a};
}
const dec=x=>Math.max(0,x-1);
function warm(s, amount, key, round) {
  const prev=s.heat;
  s.heat+=amount;
  s.peak=Math.max(s.peak,s.heat);
  if(prev>s.h.heat || s.heat<=s.h.heat)return;
  s.overflows++;
  s.visible=round+1;
  s.drive=dec(s.drive);
  s.sensors=dec(s.sensors);
  for(const g of s.mounts)g.hp=dec(g.hp);
  if(!check(s,key,15,s.pc?2:1).hit)s.drive=dec(s.drive);
}
function engineer(s,key,round,settings) {
  const dead=s.mounts.find(g=>!g.hp);
  if(!settings.noRepair && (dead || !s.drive || !s.sensors)) {
    s.repairs++;
    const r=check(s,key,15,s.pc?2:1);
    if(r.hit) {
      s.fixes++;
      const hp=r.crit?3:1;
      if(dead)dead.hp=hp;
      else if(!s.drive)s.drive=hp;
      else s.sensors=hp;
    }
    return;
  }
  if(s.heat>=s.h.heat-1) {
    s.heat=Math.max(0,s.heat-5);
    s.visible=round+1;
  } else if(s.heat>=Math.ceil(s.h.heat/2)) {
    s.heat-=3;
  } else if(s.shieldArcs[s.facing]<=s.h.armor-2 && s.shieldArcs[s.facing==='aft'?'fore':'aft']>=2) {
    s.shieldArcs[s.facing]+=2;
    s.shieldArcs[s.facing==='aft'?'fore':'aft']-=2;
  } else if(s.heat>=3)s.heat-=3;
}
function pilot(s,key,battle,settings,round) {
  s.evade=0;
  s.exposed=false;
  s.boost=0;
  if(!s.drive || settings.noPilot)return;
  const needClose=s.pc && settings.prefer!=null && battle.band>settings.prefer;
  const flank=!needClose && (s.pc?settings.flank:settings.npcFlank);
  const hurt=strain(s.drive);
  const r=check(s,key,needClose?10:15,(s.pc?2:1)+s.h.maneuver+s.mode+hurt.mod,false,hurt.dis);
  if(r.hit) {
    if(needClose){battle.band--;s.evade=-1;s.boost=1;}
    else if(flank)s.aim=true;
    else s.evade=2;
    if(r.crit)s.aim=true;
  } else if(r.fear) {
    if(s.mode===2)s.drive=dec(s.drive);
    else {s.exposed=true;if(!settings.noHeat)warm(s,1,key+4,round);}
  }
}
function pool(g,s,t,crit,key) {
  const w=g.w;
  let bonus=Number(w.anti && t.h.tier===1)+Number(w.capital && t.h.tier===4);
  if(w.id==='phase-disruptor')bonus+=t.h.tier-1;
  if(s.h.id==='dreadnought')bonus+=w.family==='Spinal'?2:1;
  if(s.h.id==='volkov-devastator-dreadnought')bonus+=w.family==='Spinal'?4:2;
  const count=crit && s.pc?2:1;
  let points=w.flat;
  for(let i=0;i<w.qty*count;i++)points+=crit&&!s.pc?w.sides:die(key+i,w.sides);
  for(let i=0;i<bonus*count;i++)points+=crit&&!s.pc?6:die(key+20+i,6);
  return points*s.h.mr;
}
function impact(t,w,raw,crit,key=0) {
  const hit=resolveHullHit(t,t.facing,raw,w.type,w.tags);
  t.shieldArcs[t.facing]-=hit.spent;
  let loss=w.ion?0:hit.loss;
  if(loss && t.plates){loss--;t.plates--;}
  if(w.tags.includes('Plasma') && (hit.spent || loss))t.plasma[t.facing]=true;
  t.hull=Math.max(0,t.hull-loss);
  let struck=null;
  if(systemDamage && loss>=3 && t.hull>0) {
    // d8: 1 Primary Drive, 2 FTL, 3 Sensor Array, 4 Comms, 5 Life Support, 6 Weapons, 7 Cargo, 8 attacker's choice.
    const d=systemChoose?6:die(key,8);
    t.systemHits=(t.systemHits||0)+1;
    if(d===1)t.drive=dec(t.drive);
    else if(d===3)t.sensors=dec(t.sensors);
    else if(d===6 || d===8)struck=t.mounts.find(g=>g.hp);
    if(struck)struck.hp=dec(struck.hp);
  }
  // Forward batteries are in arc. Declare the first operating one before each shot.
  const exposed=t.mounts.find(g=>g.hp);
  const damage=Number(crit && loss>0)+Number(w.emp)+(w.ion?Math.floor(hit.toHull/10):0);
  if(exposed)exposed.hp=Math.max(0,exposed.hp-damage);
}

function volley(s,t,battle,round,key,cfg,old) {
  const band=BANDS[battle.band];
  const penalty=!old && !cfg.noGap;
  const blur=strain(s.sensors);
  let lock=!cfg.simple && s.pc && s.sensors>0 &&
    check(s,key+20,lockDC(battle.band,t.h.tier),2+s.h.sensors+blur.mod,false,blur.dis).hit;
  const slots=s.pc?Math.min(2,cfg.crew??2):(cfg.npcLimit??s.mounts.length);
  let used=0;
  for(let i=0;i<s.mounts.length && t.hull && used<slots;i++){
    const g=s.mounts[i],w=g.w;
    const minTier={Light:1,Medium:2,Heavy:3,Spinal:4}[w.family]??s.h.tier;
    // Size by Mount Rating scale since 12.8 (×3 at ×2: −2; ×3 at ×1: −2 and Disadvantage).
    // `--tier-gap` reproduces the 12.7 studies, which compared Tier.
    const scale=h=>process.argv.includes('--tier-gap')?h.tier:(h.mr||mountRatingFor(h.tier));
    const gap=cfg.byWeapon?tierPenalty(minTier,t.h.tier):tierPenalty(scale(s.h),scale(t.h));
    if(!g.hp || g.ready>round)continue;
    const facing = s.pc ? 'fore' : cfg.facing ?? 'fore';
    if(!old && !cfg.concentrated && !covers(g.arc,facing))continue;
    if(g.jammed){g.jammed=false;used++;continue;}
    if(!inRange(w,band,lock))continue;
    used++;
    for(let j=0;j<(w.rapid?2:1) && t.hull && g.hp;j++){
      const k=key+100+i*200+j*100;
      const adv=!cfg.simple && (lock || t.exposed || s.aim);
      // With the optional rule the VTT's reading holds: Sensor Array only blinds the guns at 0.
      const worn=strain(g.hp);
      const dis=(penalty && gap.disadvantage) || worn.dis || !cfg.simple && ((systemDamage?s.sensors<1:s.sensors<3) || (band==='Extreme' && w.longRange));
      const ev=t.h.evasion+(cfg.simple?0:(t.pc?2:0)+t.mode+t.evade);
      const mod=(s.pc && !cfg.simple?2:0)+worn.mod+(s.boost||0)+(t.visible>=round?2:0)
        +Number(w.accurate)+Number(w.anti && t.h.tier===1)+(penalty?gap.modifier:-2*Number(w.capital && t.h.tier===1))-2*j
        +Number(s.h.id==='interceptor' && t.h.tier===1);
      const roll=offset=>check(s,k+offset,ev,mod,adv,dis,cfg.simple);
      let r=roll(0);
      s.aim=false;
      lock=false;
      s.shots++;
      if(!r.hit && g.guided){g.guided=false;r=roll(5);}
      if(w.slow)g.ready=round+2;
      if(r.hit){s.hits++;impact(t,w,pool(g,s,t,r.crit,k+10),r.crit,k+90);}
      else if(w.jam && r.fear)g.jammed=true;
      if(!cfg.simple && !cfg.noHeat)warm(s,w.heat,k+60,round);
    }
  }
}
function duel(pair,index,cfg,old) {
  const pc=launch(pair[0],true,old),npc=launch(pair[1],false,old);
  pc.facing='fore';npc.facing=cfg.facing??'fore';
  if(!old && cfg.keep)for(const s of [pc,npc])s.hull=Math.round(s.h.legacyHull*cfg.keep/100);
  if(!old && cfg.testHull)pc.hull=cfg.testHull;
  const ships=cfg.initiative==='npc' || (!cfg.initiative && index%2) ? [npc,pc]:[pc,npc];
  const battle={band:cfg.start??2};
  // Focus-fire scenario. Crew commits to the capital, escorts spend their own blocks.
  const escorts=Array.from({length:cfg.escorts||0},()=>launch(profile('interceptor'),false,old));
  for(let round=1;round<=60;round++){
    const base=seed+Math.imul(index,1000003)+round*6000;
    for(const s of ships) {
      s.start=s.shots;
      s.mode=cfg.simple || !s.drive || cfg.noPilot ? 0 :
        s.pc && cfg.overdrive && s.heat+3<=s.h.heat ? 2 : 1;
      if(s.mode && !cfg.noHeat)warm(s,s.mode===2?3:1,base+(s.pc?0:3000),round);
    }
    for(const s of ships){
      const t=s===pc?npc:pc, key=base+(s.pc?0:3000);
      if(!cfg.simple)pilot(s,key+10,battle,cfg,round);
      volley(s,t,battle,round,key,cfg,old);
      if(!t.hull)break;
      if(!cfg.simple)engineer(s,key+2000,round,cfg);
      if(!s.pc)for(const [i,f] of escorts.entries()){
        const fk=base+9000000+i*3000;
        f.mode=1;
        warm(f,1,fk,round);
        pilot(f,fk+10,battle,cfg,round);
        volley(f,t,battle,round,fk,cfg,old);
        engineer(f,fk+2000,round,cfg);
        if(!t.hull)break;
      }
      if(!t.hull)break;
    }
    for(const s of ships) {
      if(round===1)s.first=s.hull;
      s.shieldArcs=recoverArcs(s.shieldArcs,s.plasma);
      s.plasma={};
      if(s.start===s.shots)s.heat=dec(s.heat);
    }
    if(!pc.hull || !npc.hull || round===60){
      for(const f of escorts){
        npc.shots+=f.shots;npc.hits+=f.hits;npc.overflows+=f.overflows;
        npc.repairs+=f.repairs;npc.fixes+=f.fixes;
        if(f.peak>=f.h.heat)npc.peak=Math.max(npc.peak,npc.h.heat);
      }
      return {round,pc,npc};
    }
  }
}
const pct=(x,n)=>Math.round(10000*x/n)/100;
function simulate(id,a,b,cfg={},n=trials) {
  const pair=[profile(a,cfg.a,cfg.simple),profile(b,cfg.b,cfg.simple)];
  const common={id,player:a,keeper:b,n,crew:pair[0].guns.map(g=>g.id).join('+'),enemy:pair[1].guns.map(g=>g.id).join('+')};
  const rows=[];
  for(const old of cfg.scan ? [false] : [true,false]){
    let hits=0,win=0,draw=0,unanswered=0,first=0,pcHull=0,enemyHull=0,third=0,shots=0,enemyShots=0;
    let overflow=0,repair=0,fix=0,hot=0;
    const losses=[],all=[];
    for(let i=0;i<n;i++){
      const {round,pc,npc}=duel(pair,i,cfg,old);
      assert.ok(round>=1 && pc.hull>=0 && npc.hull>=0);
      if(!npc.hull)win++;
      else if(!pc.hull)losses.push(round);
      else draw++;
      if(!pc.first)first++;
      if(!pc.hull && pc.shots===0)unanswered++;
      if(!pc.hull && round<=3)third++;
      pcHull+=pc.first;
      enemyHull+=npc.first;
      shots+=pc.shots;
      enemyShots+=npc.shots;hits+=npc.hits;
      hot+=Number(pc.peak>=pc.h.heat || npc.peak>=npc.h.heat);
      overflow+=Number(pc.overflows+npc.overflows>0);
      repair+=Number(pc.repairs+npc.repairs>0);
      fix+=Number(pc.fixes+npc.fixes>0);
      all.push(round);
    }
    const quant=(x,p)=>x[Math.floor((x.length-1)*p)]??null;
    const avg=x=>Math.round(x*100/n)/100;
    losses.sort((x,y)=>x-y);
    all.sort((x,y)=>x-y);
    rows.push({...common,rules:old?'antes':'ahora',win:pct(win,n),draw:pct(draw,n),
      noReply:pct(unanswered,n),zero1:pct(first,n),zero3:pct(third,n),p10:quant(losses,.1),p50:quant(losses,.5),p90:quant(losses,.9),
      length:quant(all,.5),left1:avg(pcHull),enemy1:avg(enemyHull),shots:avg(shots),enemyShots:avg(enemyShots),
      cap:pct(hot,n),overflow:pct(overflow,n),repair:pct(repair,n),fix:pct(fix,n),enemyAccuracy:enemyShots?pct(hits,enemyShots):null});
  }
  return rows;
}
// The cinema study uses the same checks, heat, damage and mount state as the duels.
export { profile, launch, check, warm, pilot, engineer, volley };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Stratify the hull sweep by opponent. Unarmed ships participate as targets.
  if(process.argv.includes('--scan')){
    const rows=[];
    for(const keep of [75,80,85,90,95,100]){
      for(const h of SHIP_CATALOG) for(const b of standard){
        const [r]=simulate('scan',h.id,b,{keep,scan:true},500);
        rows.push({...r,keep,tier:h.tier,hull:Math.round(h.legacyHull*keep/100),major:h.major,severe:h.severe});
      }
    }
    console.log(JSON.stringify(rows));
    process.exitCode=0;
  } else {
  const results=[];
  function add(...args){results.push(...simulate(...args));}
  for(const a of standard)for(const b of standard){
    if(a!==b)add('tiers',a,b);
  }
  for(const b of SHIP_CATALOG.filter(h=>h.mr===3 && h.id!==cruiser))add('capital',corvette,b.id);
  for(const [id,cfg] of Object.entries({
    original:{simple:true,a:['slug'],b:['mass-driver'],initiative:'pc'},
    preserved:{keep:75},concentrated:{concentrated:true},port:{facing:'port'},aft:{facing:'aft'},
    single:{npcLimit:1},two:{npcLimit:2},oneGunner:{crew:1},
    playerFirst:{initiative:'pc'},enemyFirst:{initiative:'npc'},
    noPilot:{noPilot:true},overdrive:{overdrive:true},flank:{flank:true},enemyFlank:{npcFlank:true},
    npcThree:{npcLimit:3,concentrated:true},
    noHeat:{noHeat:true},noRepair:{noRepair:true},
    long:{start:3,prefer:2},light:{a:['plasma','slug'],prefer:1},
    mixed:{b:['mass-driver','plasma-cannon','medium-slug','missile']},
    equalGuns:{b:['plasma-cannon','medium-slug','plasma-cannon','medium-slug']},
    rail:{b:Array(4).fill('mass-driver')},spinal:{b:['disintegration-beam','mass-driver']},
    missiles:{b:Array(4).fill('capital-missile')},duellist:{a:['heavy-missile','heavy-missile']},
    attrition:{a:['light-autocannon','light-autocannon'],b:Array(4).fill('light-autocannon')},
  }))add(id,corvette,cruiser,cfg);
  for(const id of ['core-frigate','core-dreadnought','volkov-devastator-dreadnought']){
    add('preserved',corvette,id,{keep:75});
    add('two',corvette,id,{npcLimit:2});
  }
  // Sensitivity only. Leave both catalog files and the opponent untouched.
  for(const hp of [19,20,22]){
    for(const id of ['core-frigate',cruiser,'core-dreadnought']){
      add('trial-'+hp,corvette,id,{testHull:hp});
    }
  }
  for(const b of [cruiser,'core-dreadnought','core-frigate','interceptor']){
    for(const a of [corvette,'core-courier']){
      add('noGap',a,b,{noGap:true});
      add('flankControl',a,b,{npcFlank:true});
      if(b==='interceptor')add('intercept',a,b);
    }
  }
  for(const a of [corvette,'core-courier']){
    for(const b of [cruiser,'core-frigate','core-dreadnought'])add('byWeapon',a,b,{byWeapon:true});
    for(const escorts of [1,2,4])add('escorts-'+escorts,a,cruiser,{escorts});
  }
  const skipped=[];
  for(const w of SHIP_WEAPONS) {
    const weapon=weapons.get(w.id);
    if(!weapon){skipped.push([w.id,'sin dados de daño']);continue;}
    const start=[2,1,3,0].find(i=>inRange(weapon,BANDS[i],false));
    if(start==null){skipped.push([w.id,'Extreme sin Guided']);continue;}
    if(start===0){skipped.push([w.id,'abordaje']);continue;}
    const b=[w.id,...Array(4-weapon.cost).fill('mass-driver')];
    add('test-'+w.id,corvette,cruiser,{b,start,prefer:2},1500);
  }
  // Every weapon must be accounted for. The early knockout metric is unconditional.
  assert.equal(skipped.length+results.filter(r=>r.id.startsWith('test-') && r.rules==='ahora').length,SHIP_WEAPONS.length);
  for(const row of results){
    assert.ok(row.zero1<=row.zero3 && row.zero3+row.win<=100.001);
    assert.ok(row.fix<=row.repair && row.overflow<=row.cap);
  }
  if(process.argv.includes('--json'))console.log(JSON.stringify({seed,results,skipped}));
  else console.table(results.filter(r=>!r.id.startsWith('test-')).map(({id,player,keeper,rules,win,zero1,zero3,p50,overflow,repair})=>
    ({id,player,keeper,rules,win,zero1,zero3,p50,overflow,repair})));
  }
}
