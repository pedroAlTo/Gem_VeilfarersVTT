// Optional balance experiment. This never updates the VTT, campaigns or canon.
import assert from 'node:assert/strict';
import { shipById } from '../src/naval/shipCatalog.js';
import { fight } from './naval-cinema.mjs';

const scenarios=[
  ['xxx','h'],['xxxxxx','h'],['xxxxxx','hii'],['xxxxxx','hiiii'],
  ['xxxxxxxxxxxx','h'],['xxxxxx','d'],['xxxxxxxxxxxx','d'],
  ['cc','h'],['cccccc','d'],['h','h'],['d','d']
];
const n=10000;
const limit=60;
const percentage=(x,total=n)=>Math.round(10000*x/total)/100;
function simulate(attack,defend,h,d){
  const hullScale={'core-heavy-cruiser':h,'core-dreadnought':d};
  const frame=defend.startsWith('h')?'core-heavy-cruiser':'core-dreadnought';
  const hull=shipById(frame).hull*hullScale[frame];
  const rounds=[];
  let dead6=0,dead10=0,kills=0,unresolved=0,open3=0,disabled6=0,survivors6=0,remaining6=0;
  let breach,disabled,left,health;
  const cfg={attack,defend,limit,hullScale,
    afterVolley(t,r){
      if(r<=3 && t.hull>0 && t.shieldArcs[t.facing]===0)breach=true;
      if(r<=6 && t.hull>0 && t.mounts.some(g=>g.hp===0))disabled=true;
    },
    endRound(a,b,r){
      if(r>6)return;
      left=a.reduce((sum,s)=>sum+Number(s.hull>0),0);
      health=b[0].hull;
    }
  };
  for(let i=0;i<n;i++){
    breach=disabled=false;
    left=health=undefined;
    const [,r,kill,loss]=fight(i,cfg);
    assert.ok(health>=0 && health<=hull && left>=0 && left<=attack.length);
    rounds.push(r);
    dead6+=Number(kill && r<=6);
    dead10+=Number(kill && r<=10);
    kills+=Number(kill);
    unresolved+=Number(!loss && !kill);
    open3+=Number(breach);
    disabled6+=Number(disabled);
    survivors6+=left;
    remaining6+=health;
  }
  assert.ok(dead6<=dead10 && dead10<=kills && kills+unresolved<=n);
  rounds.sort((a,b)=>a-b);
  return {attack,defend,h,d,hull,n,open3:percentage(open3),disabled6:percentage(disabled6),
    left6:Math.round(100*survivors6/n)/100,hull6:percentage(remaining6,hull*n),
    dead6:percentage(dead6),dead10:percentage(dead10),dead60:percentage(kills),
    unfinished60:percentage(unresolved),median:rounds[n/2-1]};
}
const results=[];
for(const [h,d] of [[1,1],[3,4],[4,6],[6,8]]){
  for(const [a,b] of scenarios)results.push(simulate(a,b,h,d));
  console.error('Completed',h,d);
}
console.log(JSON.stringify(results));
