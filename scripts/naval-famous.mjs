// Run node scripts/naval-famous.mjs from the repository root (add --csv for System/Batallas_famosas.csv).
// Five famous screen battles with the current rules (12.8: size by Mount Rating, capital armor).
// Both sides roll as NPCs, as in naval-cinema.mjs. Profiles, surprise and shields are study
// assumptions, not book rules: the surprised side skips round 1 and is Exposed; with `bare`
// it also starts without shields (attack from inside the hull).
import { profile, launch, check, warm, pilot, engineer, volley } from './naval-duels.mjs';
import { pathToFileURL } from 'node:url';
import { recoverArcs } from '../src/naval/hull.js';
const seed=1281214, n=10000;
const P={x:'space-superiority-fighter',i:'interceptor',c:'core-corvette',f:'core-frigate',h:'core-heavy-cruiser',d:'core-dreadnought',b:'fleet-carrier'};
const prof=Object.fromEntries(Object.entries(P).map(([k,id])=>[k,profile(id)]));
const live=s=>s.hull>0, any=x=>x.some(live);
function make(t,slot){const s=launch(prof[t],false,false);s.slot=slot;s.facing='fore';s.mode=1;return s;}
const key=(i,r,s)=>seed+Math.imul(i,1000003)+Math.imul(r,100003)+s.slot*3000;
function pick(s,foes){const L=foes.filter(live);const same=L.find(t=>(t.h.tier===1)===(s.h.tier===1));return same||L[0];}
function battle(i,cfg){
  const A=cfg.a.split('').map((t,j)=>make(t,j)), B=cfg.b.split('').map((t,j)=>make(t,40+j)), all=[...A,...B];
  const order=cfg.first==='a'?[A,B]:cfg.first==='b'?[B,A]:(i%2?[B,A]:[A,B]);
  const limit=cfg.limit??30;
  for(let r=1;r<=limit;r++){
    for(const s of all)if(live(s)){s.start=s.shots;s.mode=Number(!!s.drive);if(s.mode)warm(s,1,key(i,r,s),r);}
    if(r===1&&cfg.surprise)for(const s of B){s.exposed=true;if(cfg.bare)s.shieldArcs={fore:0,aft:0,port:0,starboard:0,maxPerArc:0};}
    for(const side of order){
      if(r===1&&cfg.surprise&&side===B)continue; // caught unaware: no reply in the opening round
      for(const s of side){
        if(!live(s))continue;
        const t=pick(s,side===A?B:A); if(!t)break;
        const k=key(i,r,s);
        const keepExposed=r===1&&cfg.surprise&&side===A;
        if(!keepExposed||s.h.tier!==1) pilot(s,k+10,{band:2},{},r);
        if(keepExposed)t.exposed=true;
        volley(s,t,{band:cfg.band??2},r,k,{facing:s.facing},false);
        engineer(s,k+2000,r,{});
      }
    }
    if(!any(A)||!any(B)||r===limit){
      // The protagonist is side A unless cfg.hero is 'b' (an ambush by the antagonist).
      const [H,F]=cfg.hero==='b'?[B,A]:[A,B];
      return {winA:!any(F),winB:!any(H),r,leadA:live(H[0]),capsA:H.filter(s=>s.h.tier>1&&!live(s)).length,leadAhull:H[0].hull/H[0].h.hull};
    }
    for(const s of all)if(live(s)){s.shieldArcs=recoverArcs(s.shieldArcs,s.plasma);s.plasma={};if(s.start===s.shots)s.heat=Math.max(0,s.heat-1);}
  }
}
export const cases=[
 ['Star Wars · Tantive IV (Una nueva esperanza)','Corvette contra Star Destroyer, el destructor dispara primero',{a:'c',b:'d',first:'b'}],
 ['Star Wars · Tantive IV (Una nueva esperanza)','Orden alterno',{a:'c',b:'d'}],
 ['BSG · Resurrection Ship','Galactica, Pegasus y 6 Vipers contra 2 basestars y 6 raiders',{a:'ddxxxxxx',b:'bbiiiiii'}],
 ['BSG · Resurrection Ship','Con emboscada (salto encima, primera ronda sin respuesta)',{a:'ddxxxxxx',b:'bbiiiiii',first:'a',surprise:true}],
 ['Farscape · Talyn contra el Command Carrier','Combate convencional',{a:'f',b:'d'}],
 ['Farscape · Talyn contra el Command Carrier','Dentro del hangar: sin escudos ni respuesta la primera ronda',{a:'f',b:'d',first:'a',surprise:true,bare:true}],
 ['Star Trek · Balance of Terror','Enterprise contra Bird of Prey, orden alterno',{a:'h',b:'f'}],
 ['Star Trek · Balance of Terror','El Bird of Prey ataca camuflado (primera ronda sin respuesta)',{a:'f',b:'h',first:'a',surprise:true,hero:'b'}],
 ['Macross · Daedalus Attack','SDF-1 contra acorazado zentradi de frente',{a:'d',b:'d'}],
 ['Macross · Daedalus Attack','Ataque Daedalus: embestida, sin escudos ni respuesta la primera ronda',{a:'d',b:'d',first:'a',surprise:true,bare:true}],
];
export function run([scene,variant,cfg]){
  let wa=0,wb=0,lead=0,caps=0,hull=0,rs=[];
  for(let i=0;i<n;i++){const o=battle(i,cfg);wa+=o.winA;wb+=o.winB;lead+=o.leadA;caps+=o.capsA;hull+=o.winA?o.leadAhull:0;rs.push(o.r);}
  rs.sort((x,y)=>x-y);const p=x=>(100*x/n).toFixed(2);
  return {scene,variant,cfg,n,winA:p(wa),winB:p(wb),leadAlive:p(lead),capsLostAvg:(caps/n).toFixed(2),leadHullLeftOnWin:wa?(100*hull/wa).toFixed(1):null,r50:rs[n/2]};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=cases.map(run);
  if(process.argv.includes('--csv')){
    const c=x=>String(x).replace('.',',');
    console.log('\ufeffBatalla;Variante;Partidas;Gana el protagonista %;Gana el rival %;Nave principal en pie %;Capitales perdidas (media);Hull restante al ganar %;Rondas mediana');
    for(const r of rows)console.log([r.scene,r.variant,r.n,c(r.winA),c(r.winB),c(r.leadAlive),c(r.capsLostAvg),c(r.leadHullLeftOnWin),r.r50].join(';'));
  } else console.log(JSON.stringify({seed,profiles:P,results:rows}));
}
