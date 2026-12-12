import { bakeArms } from './tentacles.js';
import { leviathan } from './leviathan.js';
import * as T from 'three';
import { HullBuilder } from './geometry.js';
import { alloy, paint } from './materials.js';
import { starEater, voidKraken } from './voidFauna.js';
import { FAUNA } from '../fauna.js';

export function buildCreature(materials,kind,far=false){
  const b=new HullBuilder(materials);
  const sculpt={leviathan,voidKraken,starEater}[kind];
  const arms=[];
  sculpt(b,arms,far);
  const model=b.finish(FAUNA[kind].name);
  if(arms.length)bakeArms(model,arms);
  return model;
}

export function buildScrap(materials,look='debris'){
  const b=new HullBuilder(materials);
  const steel=alloy(0x82858b),rust=paint(0xbd6337),blue=paint(0x314d90);
  function piece(p,angle){
    const rotation=new T.Euler(angle*.6,angle,angle*.32);
    return (mat,x,y,z,l,h,w)=>b.add(mat,new T.BoxGeometry(l,h,w).translate(x,y,z).applyMatrix4(new T.Matrix4().makeRotationFromEuler(rotation)).translate(...p));
  }
  if(look==='solar'){
    const box=piece([-.27,0,0],.35);
    box(steel,0,0,0,.69,.66,.63);
    box(rust,0,0,0,.28,.7,.67);
    for(const s of [-1,1]){
      const wing=s<0?box:piece([1.37,.23,-.33],-.56);
      wing(s<0?steel:rust,s*.96,0,0,1.62,.066,.094);
      for(let i=0;i<(s<0?7:4);i++)for(const z of [-.25,.25])
        wing(blue,s*(.49+i*.19),0,z,.176,.045,.45);
    }
  }else if(look==='cargo'){
    for(let i=0;i<5;i++){
      const box=piece([(i-2)*.79,.37*Math.cos(4*i),.69*Math.sin(4*i)],i*1.67);
      box([rust,blue,steel][i%3],0,0,0,.85,.43,.48);
      for(const x of [-.39,-.27,.27,.39])box(steel,x,0,0,.031,.48,.52);
    }
  }else{
    for(let i=0;i<7;i++){
      const box=piece([1.43*Math.sin(i*4),.33*Math.sin(i*5),.66*Math.cos(i*3)],.4+i*2.7);
      box(steel,0,0,0,1.18,.08,.54);
      box(rust,.31,.05,0,.17,.02,.54);
      for(const z of [-.23,.23])box(steel,-.14,-.098,z,1.49,.12,.038);
    }
  }
  for(let i=0;i<31;i++){
    const r=.036+.075*(i%6)/5;
    piece([1.94*Math.sin(i*7),.51*Math.sin(i*4),1.04*Math.cos(i*2)],i)(i%3?steel:rust,0,0,0,r*2,r*.43,r);
  }
  return b.finish({debris:'Restos de casco',solar:'Satélite roto',cargo:'Carga a la deriva'}[look]);
}
