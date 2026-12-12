import * as T from 'three';
import { HullBuilder } from './geometry.js';
import { paint, alloy, glass, lamp } from './materials.js';
import { sweep, bead, vein } from './sculpt.js';

const bark=alloy(0xd19c68), moss=alloy(0x98603f), leaf=paint(0x96bd53);
const sap=lamp(0x87edb2), jade=glass(0x236e4c);

export function buildArboris(materials){
  const b=new HullBuilder(materials);
  sweep(b,moss,[[-1.35,0,0,.01],[-.84,0,0,.28,.21],[-.45,0,0,.2,.17],[0,0,0,.125],[.65,0,0,.245,.21],[1.26,0,0,.18,.135],[1.72,0,0,.002]],42);
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      const petal=[[-.03,0,s*.09,.01],[.22,t*.16,s*.24,.12,.055],[.49,t*.32,s*.37,.109,.041],[.78,t*.43,s*.49,.001]];
      sweep(b,leaf,petal);
      vein(b,bark,petal.map(([x,y,z,w,h])=>[x,y+t*(h??w),z]),.008);
      for(const d of [-1,1])vein(b,moss,petal.map(([x,y,z,w])=>[x,y,z+d*w]),.006);
      for(let i=0;i<4;i++){
        const a=i*.08;
        vein(b,moss,[[.17+a,t*(.135+a*.57),s*(.215+a*.55)],[.24+a,t*(.194+a*.49),s*(.292+a*.45)],[.31+a,t*(.218+a*.51),s*(.392+a*.32)]],.004);
      }
      sweep(b,bark,[[-1.78,t*.11,s*.07,.001],[-1.43,t*.16,s*.15,.039],[-1.11,t*.096,s*.18,.047],[-.72,t*.06,s*.23,.048],[-.11,0,s*.09,.005]]);
      vein(b,bark,[[-1.29,0,0],[-.84,t*.16,s*.19],[-.4,t*.11,s*.11],[0,t*.13,0],[.64,t*.16,s*.155],[1.22,t*.107,s*.12],[1.7,0,0]],.025);
    }
    for(const t of [-1,1]){
      vein(b,bark,[[-1.27,0,s*.015],[-.86,t*.204,s*.094],[-.46,t*.161,s*.076],[.01,t*.124,s*.046],[.61,t*.092,s*.218],[1.14,t*.086,s*.167],[1.7,0,0]],.013);
    }
    for(let i=0;i<4;i++){
      const x=.29+i*.276, y=[.156,.20,.205,.168][i];
      bead(b,leaf,[x,y*.68,s*.067],.19,.075,.096);
      vein(b,bark,[[x-.13,y+.015,0],[x-.03,y,s*.13],[x+.11,y*.51,s*(i===3?.135:.185)],[x+.18,0,s*(i===3?.11:.19)]],.013);
    }
    for(const x of [-.9,-.47,.84]){
      const z=x<-.7?.22:.176;
      bead(b,jade,[x,-.018,s*z],.176,.119,.1);
      // The seed is visible through a narrow opening in a lattice of woody ribs.
      for (const sign of [-1,1]) {
        const points = [];
        for (let i=0;i<=8;i++) {
          const a=Math.PI*i/8;
          points.push([x+.176*Math.cos(a),-.018+sign*.068*Math.sin(a),s*(z+.084*Math.sin(a))]);
        }
        vein(b,bark,points,.009);
        for(let j=0;j<3;j++){
          const a=.87+j*.64;
          vein(b,moss,[[x+.176*Math.cos(a),-.018+sign*.068*Math.sin(a),s*(z+.084*Math.sin(a))],
            [x+.163*Math.cos(a+.07),-.018+sign*.101*Math.sin(a),s*(z+.059*Math.sin(a))],
            [x+.146*Math.cos(a+.16),-.018+sign*.12*Math.sin(a),s*z]],.005);
        }
      }
      bead(b,sap,[x,-.018,s*(z+.091)],.105,.037,.014);
      for(const d of [-1,1])bead(b,sap,[x+d*.112,-.018,s*(z+.079)],.014,.012,.01);
    }
    vein(b,bark,[[-.2,0,s*.14],[0,-.18,s*.22],[.2,-.37,s*.235],[.46,-.44,s*.35]],.012);
    b.exhaust([-1.21,0,s*.084],.09,.52,new T.Color(0x61ffbf));
  }
  bead(b,jade,[-.81,.153,0],.22,.136,.172);
  for(let k=0;k<8;k++){
    const a=k*Math.PI/4;
    vein(b,bark,[0,.35,.72,1.14,1.57].map(u=>[-.81+.222*Math.cos(a)*Math.cos(u),.153+.137*Math.sin(u),.173*Math.sin(a)*Math.cos(u)]),.006);
  }
  for(const h of [.46,.91,1.22]) {
    const arc=Array.from({length:25},(_,i)=>[-.81+.222*Math.cos(h)*Math.cos(i*Math.PI/12),
      .153+.137*Math.sin(h),.173*Math.cos(h)*Math.sin(i*Math.PI/12)]);
    vein(b,bark,arc,.004);
  }
  bead(b,sap,[-.81,.286,0],.054,.014,.042);
  vein(b,bark,[[0,.133,0],[.55,.222,0],[1,.211,0],[1.4,.13,0],[1.71,0,0]],.018);
  return b.finish('Brote-IX · Arboris');
}
