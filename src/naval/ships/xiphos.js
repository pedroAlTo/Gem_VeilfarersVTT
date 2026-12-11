import * as T from 'three';
import { HullBuilder } from './geometry.js';
import { alloy, glass, lamp } from './materials.js';
import { bead, sweep, vein } from './sculpt.js';

const chitin=alloy(0x435253), shadow=alloy(0x201e30), ridge=alloy(0x5d4141);
const membrane=glass(0xa6aa57), bile=lamp(0xb3ed44);

export function buildXiphos(materials){
  const b=new HullBuilder(materials);
  sweep(b,shadow,[[-1.54,0,0,.01],[-.9,.015,0,.156],[-.32,0,0,.162],[.43,.04,0,.281],[1.09,0,0,.211],[1.52,-.08,0,.006]]);
  for(let i=0;i<14;i++){
    const x=1.18-i*.185, w=.12+.21*Math.exp(-((i-3)**2)/11)+.052*Math.sin(i*.68)**2;
    const h=w*.8;
    sweep(b,chitin,[[x-.21,.06,0,w*.51,h*.58],[x-.13,.06,0,w,h],[x,.043,0,w*.92,h*.94],[x+.07,.04,0,w*.55,h*.61]],22,24);
    sweep(b,ridge,[[x-.25,h+.11,0,.001],[x-.11,h+.046,0,.03,.044],[x+.022,h+.02,0,.005]]);
    for(const s of [-1,1]){
      const z=s*w*.71;
      sweep(b,bile,[[x-.17,h*.73+.05,z,.001],[x-.093,h*.786+.05,z,.016,.013],[x+.01,h*.65+.05,z,.001]],8);
      sweep(b,shadow,[[x-.22,0,s*w*1.16,.001],[x-.12,-.02,s*w*.86,.078,.115],[x+.05,.012,s*w*.53,.005]],9);
    }
  }
  for(const s of [-1,1]){
    sweep(b,chitin,[[1.055,0,s*.063,.111,.126],[1.29,-.001,s*.061,.088,.106],[1.48,-.067,0,.012]]);
    vein(b,bile,[[-.77,.111,s*.143],[-.51,.123,s*.146],[-.32,.063,s*.161],[-.11,.085,s*.189],[.079,.06,s*.226]],.012);
    for(let j=0;j<5;j++)bead(b,bile,[-.54+j*.072,-.081,s*.142],.026,.041,.016);
    sweep(b,ridge,[[1.11,-.06,s*.11,.05],[1.38,-.16,s*.24,.065,.044],[1.61,-.135,s*.196,.037],[1.79,-.063,s*.098,.001]]);
    for(let i=0;i<3;i++)bead(b,bile,[1.27+i*.061,.059-i*.021,s*(.122-i*.025)],.042,.024,.022);
    for(let i=0;i<3;i++){
      const x=.4+i*.29, z=s*(.295-i*.035);
      bead(b,ridge,[x,-.074,z],.086);
      vein(b,shadow,[[x,-.06,z],[x-.13,-.2,z*1.48],[x+.03,-.31,z*1.65]],.043);
      sweep(b,ridge,[[x+.01,-.31,z*1.65,.042],[x+.13,-.31,z*1.47,.023],[x+.23,-.27,z*1.26,.001]]);
    }
    sweep(b,membrane,[[-1.05,.289,s*.49,.001],[-.86,.19,s*.315,.079,.048],[-.67,.022,s*.16,.115,.051],[-.52,0,s*.14,.005]]);
    vein(b,ridge,[[-1.05,.29,s*.49],[-.815,.21,s*.34],[-.61,.062,s*.191]],.012);
    for(const t of [-1,1]){
      const z=s*(t>0?.184:.266),y=t*.074;
      sweep(b,ridge,[[-1.8,y,z*.66,.001],[-1.49,y,z,.043],[-1.14,y,z,.075],[-.67,0,s*.1,.01]]);
      for(let j=0;j<3;j++)bead(b,chitin,[-1.34+.16*j,y,z],.115,.086,.073);
      bead(b,bile,[-1.434,y,z],.023,.053,.048);
      b.exhaust([-1.45,y,z],.06,.39,new T.Color(0xc3ff56));
    }
  }
  return b.finish('Kryx-Xiphos');
}
