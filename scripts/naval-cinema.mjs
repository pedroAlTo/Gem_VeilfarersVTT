// Run node scripts/naval-cinema.mjs from the repository root.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { profile, launch, check, warm, pilot, engineer, volley } from './naval-duels.mjs';
import { covers } from '../src/naval/mountRules.js';
import { inRange } from '../src/naval/encounter.js';
import { recoverArcs } from '../src/naval/hull.js';

const seed=1271214;
const n=10000;
const profiles={
  x:profile('space-superiority-fighter'),
  i:profile('interceptor'),
  c:profile('core-corvette'),
  f:profile('core-frigate'),
  h:profile('core-heavy-cruiser'),
  d:profile('core-dreadnought'),
  b:profile('fleet-carrier'),
};
const standard={band:2};
const repeat=(size,fn)=>Array.from({length:size},(_,i)=>fn(i));
const live=s=>s.hull>0;
const any=ships=>ships.some(live);
const first=ships=>ships.find(live);

function make(type,slot,arc='fore',bare=false) {
  const s=launch(profiles[type],false,false);
  s.slot=slot;
  s.facing=arc;
  s.mode=1;
  if(bare)s.shieldArcs={fore:0,aft:0,port:0,starboard:0,maxPerArc:0};
  return s;
}

// Stable per-hull dice across paired variants, independent of deaths and initiative.
function keyFor(trial,round,ship){
  return seed+Math.imul(trial,1000003)+Math.imul(round,100003)+ship.slot*3000;
}
function start(ships,i,r){
  for(const s of ships)if(live(s)){
    s.start=s.shots;
    s.mode=Number(!!s.drive);
    if(s.mode)warm(s,1,keyFor(i,r,s),r);
  }
}
function recover(ships){
  for(const s of ships)if(live(s)){
    s.shieldArcs=recoverArcs(s.shieldArcs,s.plasma);
    s.plasma={};
    if(s.start===s.shots)s.heat=Math.max(0,s.heat-1);
  }
}
function maneuver(s,k,dc){
  s.evade=0;
  if(!s.drive)return false;
  const roll=check(s,k+10,dc,1+s.h.maneuver+s.mode);
  if(roll.crit)s.aim=true;
  return roll.hit;
}
function act(s,t,i,r,mode='evade',band=2){
  if(!live(s))return false;
  const k=keyFor(i,r,s);
  let ok=false;
  if(mode==='evade')pilot(s,k+10,standard,{},r);
  else if(mode==='turn'){
    if(maneuver(s,k,10))s.facing='fore';
  } else if(typeof mode==='number')ok=maneuver(s,k,mode);
  else s.evade=0;
  if(t && live(t))volley(s,t,{band},r,k,{facing:s.facing},false);
  if(mode!=='calculate')engineer(s,k+2000,r,{});
  return ok;
}

// Opposite blocks alternate by trial. Within a block one ship focuses one target.
// Escorted objectives count as won as soon as the principal hull reaches zero.
export function fight(i,cfg){
  const a=cfg.attack.split('').map((id,j)=>make(id,j,'fore',cfg.bare));
  const b=cfg.defend.split('').map((id,j)=>make(id,16+j,cfg.rear?'aft':'fore',cfg.bare));
  const all=[...a,...b],order=i%2?[b,a]:[a,b];
  // Counterfactual hull sizes apply only to fresh ships in the scale study.
  if(cfg.hullScale)for(const s of all){
    const factor=cfg.hullScale[s.h.id]??1;
    s.hull=Math.round(s.hull*factor);
  }
  let window=false, closed=false, progress=false;
  const limit=cfg.limit??30;
  for(let r=1;r<=limit;r++){
    start(all,i,r);
    for(const side of order){
      for(const s of side){
        if(!live(s)||!any(a)||!live(b[0])||closed)continue;
        const isA=side===a;
        const t=isA?b[0]:first(a);
        if(cfg.split)b[0].facing=['fore','port','starboard'][(isA?s:t).slot%3];
        if(cfg.hold && isA && s!==a[0] && live(a[0]) && b[0].hull<=cfg.hold){
          act(s,null,i,r);
          continue;
        }
        if(cfg.board && s===a[0]){
          // Commit one corvette to closing from Standard. The others cover it.
          const advance=act(s,null,i,r,10);
          if(advance && progress)closed=true;
          else if(advance)progress=true;
          continue;
        }
        const band=cfg.board && t===a[0] && progress?1:2;
        act(s,t,i,r,cfg.turn && s.facing==='aft'?'turn':'evade',band);
        if(isA)cfg.afterVolley?.(t,r);
        // Record even a short opening between volleys, before a later Hull kill.
        if(cfg.window && isA && live(t) && !t.shieldArcs[t.facing] &&
           a.some(ship=>live(ship) && ship.h.tier===1))window=true;
      }
    }
    cfg.endRound?.(a,b,r);
    const killed=!live(b[0]);
    if(closed||killed||!any(a)||r===limit){
      const win=cfg.board?closed:cfg.window?window:killed;
      return [win,r,killed,!any(a),live(a[0])];
    }
    recover(all);
  }
}

// A single pass. Escorting fighters can engage pursuing interceptors while the
// lead fighter concentrates on the trench. The port is a scenario DC, not Hull.
function trench(i,cfg){
  const leader=make('x',0,'aft');
  const wings=repeat(cfg.wing,j=>make('x',1+j));
  const pursuers=repeat(3,j=>make('i',16+j,'aft'));
  const all=[leader,...wings,...pursuers];
  for(let r=1;r<=3;r++){
    start(all,i,r);
    for(const side of (i%2?[pursuers,wings]:[wings,pursuers])){
      for(const s of side)if(live(s)){
        if(side===wings)act(s,first(pursuers),i,r);
        else {
          // Pursuers point forward at the leader. Incoming wing fire hits their aft.
          s.facing='fore';
          const cover=cfg.divert && wings[s.slot-16];
          const target=cover && live(cover)?cover:leader;
          if(target!==leader)target.facing='aft';
          act(s,target,i,r);
          if(target!==leader)target.facing='fore';
          s.facing='aft';
        }
      }
    }
    if(!live(leader))return [false,r,false,true,false];
    if(r===3){
      leader.facing='fore';
      const approach=act(leader,null,i,r,15);
      const g=leader.mounts[0];
      const available=approach && g.hp>0 && covers(g.arc,'fore') && inRange(g.w,'Standard',false);
      const aim=k=>check(leader,keyFor(i,r,leader)+k,cfg.dc,0,leader.aim,leader.sensors<3).hit;
      const shot=available && (aim(100)||(g.guided && aim(105)));
      return [shot,r,false,false,available];
    }
    act(leader,null,i,r);
    recover(all);
  }
}

// A disabled target is already present. The guard holds Standard range.
// Scenario success ends at alignment, before the fictional chain reaction.
function tow(i,cfg){
  const tug=make('c',0);
  const guards=repeat(cfg.guards,j=>make('h',16+j));
  const all=[tug,...guards];
  let bands=2;
  for(let r=1;r<=5;r++){
    start(all,i,r);
    for(const s of (i%2?[...guards,tug]:all)){
      if(s===tug){
        if(act(tug,null,i,r,bands?10:cfg.dc)){
          if(!bands)return [true,r,false,false,true];
          bands--;
        }
      } else act(s,tug,i,r);
      if(!live(tug))return [false,r,false,true,!bands];
    }
    recover(all);
  }
  return [false,5,false,false,!bands];
}

// Two Spotlight steps for a prepared jump. No automatic rescue on arrival.
function rescue(i,cfg){
  const gal=make('d',0),peg=make('d',1);
  const cyl=repeat(cfg.count??4,j=>make('b',16+j));
  let solution=false, jump=false;
  for(let r=1;r<=8;r++){
    const help=!!cfg.arrive && r>=cfg.arrive;
    const allies=help?[gal,peg]:[gal],all=[...allies,...cyl];
    start(all,i,r);
    for(const side of (i%2?[cyl,allies]:[allies,cyl])){
      for(const s of side){
        if(!live(s)||jump||!live(gal))continue;
        if(s===gal && r>=3){
          if(!solution){
            act(s,first(cyl),i,r,'calculate');
            solution=!!s.sensors && check(s,keyFor(i,r,s)+2400,15,1).hit;
          }else{
            jump=!!s.drive && check(s,keyFor(i,r,s)+10,10,1).hit;
            if(!jump)act(s,first(cyl),i,r,'wait');
          }
        } else if(side===allies)act(s,first(cyl),i,r);
        else act(s,help && cfg.divert && live(peg)?peg:gal,i,r);
      }
    }
    if(jump||!live(gal)||r===8)return [jump,r,!any(cyl),!live(gal),!!help && !live(peg)];
    recover(all);
  }
}

const cases=[
  ['Yavin','Sin cobertura',trench,{wing:0,dc:20}],
  ['Yavin','Dos escoltas',trench,{wing:2,dc:20}],
  ['Yavin','Dos escoltas y DC 15',trench,{wing:2,dc:15}],
  ['Yavin','Dos escoltas atraen a dos perseguidores',trench,{wing:2,dc:20,divert:true}],
  ['Endor','Un caza',fight,{attack:'x',defend:'d',limit:3,window:true}],
  ['Endor','Tres cazas',fight,{attack:'xxx',defend:'d',limit:3,window:true}],
  ['Endor','Tres cazas y una fragata',fight,{attack:'xxxf',defend:'d',limit:3,window:true}],
  ['Scarif','Sin oposición',tow,{guards:0,dc:20}],
  ['Scarif','Un crucero de guardia',tow,{guards:1,dc:20}],
  ['Scarif','Un guardia y DC 15',tow,{guards:1,dc:15}],
  ['Mutara','Frente a frente con escudos',fight,{attack:'f',defend:'f'}],
  ['Mutara','Frente a frente sin escudos',fight,{attack:'f',defend:'f',bare:true}],
  ['Mutara','Por popa sin escudos',fight,{attack:'f',defend:'f',bare:true,rear:true,turn:true}],
  ['Mutara','Por popa con escudos',fight,{attack:'f',defend:'f',rear:true,turn:true}],
  ['Donnager','Dos corbetas al ataque',fight,{attack:'cc',defend:'d'}],
  ['Donnager','Seis corbetas al ataque',fight,{attack:'cccccc',defend:'d'}],
  ['Donnager','Seis cazas en lugar de corbetas',fight,{attack:'xxxxxx',defend:'d'}],
  ['Donnager','Una de seis intenta abordar',fight,{attack:'cccccc',defend:'d',board:true,limit:5}],
  ['Donnager','Contener el fuego a 24 Hull',fight,{attack:'cccccc',defend:'d',board:true,hold:24,limit:5}],
  ['Nueva Cáprica','Solo dos bases enemigas',rescue,{count:2}],
  ['Nueva Cáprica','Sin Pegasus',rescue,{}],
  ['Nueva Cáprica','Pegasus en R2, sin desvío',rescue,{arrive:2}],
  ['Nueva Cáprica','Pegasus en R2, atrae el fuego',rescue,{arrive:2,divert:true}],
  ['Nueva Cáprica','Pegasus en R3, atrae el fuego',rescue,{arrive:3,divert:true}],
  ...[1,3,6,12].map(k=>['Escuadrón',k===1?'Un caza':k+' cazas',fight,{attack:'x'.repeat(k),defend:'h'}]),
  ['Escuadrón','Tres cazas por tres arcos',fight,{attack:'xxx',defend:'h',split:true}],
  ['Escuadrón','Tres contra crucero y dos interceptores',fight,{attack:'xxx',defend:'hii'}],
  ['Escuadrón','Seis contra crucero y dos interceptores',fight,{attack:'xxxxxx',defend:'hii'}],
  ['Escuadrón','Seis contra crucero y cuatro interceptores',fight,{attack:'xxxxxx',defend:'hiiii'}],
];
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const results=cases.map(([scene,variant,run,cfg])=>{
    let wins=0,destroyed=0,lost=0,aux=0,odd=0;
    const rounds=[];
    for(let i=0;i<n;i++){
      const [win,r,kill,loss,extra]=run(i,cfg);
      assert.ok(r>=1 && r<=30 && !(kill && loss));
      wins+=Number(win);
      odd+=Number(!!win && i%2===1);
      destroyed+=Number(kill);
      lost+=Number(loss);
      aux+=Number(!!extra);
      rounds.push(r);
    }
    rounds.sort((a,b)=>a-b);
    assert.ok(wins>=0 && wins<=n && odd<=wins);
    if(run===fight && !cfg.window && !cfg.board)assert.equal(wins,destroyed);
    if(run===trench || run===tow)assert.ok(wins<=aux);
    if(run===rescue || cfg.board)assert.ok(wins+lost<=n);
    const pct=x=>Math.round(x*10000/n)/100;
    return {scene,variant,cfg,n,wins,success:pct(wins),first:pct(2*(wins-odd)),second:pct(2*odd),
      p50:rounds[n/2-1],kill:pct(destroyed),loss:pct(lost),extra:pct(aux)};
  });
  console.log(JSON.stringify({seed,profiles:Object.fromEntries(Object.entries(profiles).map(([k,{h,guns}])=>
    [k,{name:h.name,tier:h.tier,mr:h.mr,hull:h.hull,major:h.major,severe:h.severe,armor:h.armor,guns:guns.map(w=>w.name)}])),results}));
}
