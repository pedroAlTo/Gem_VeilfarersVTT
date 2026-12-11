import * as T from 'three';
import { HullBuilder } from './geometry.js';
import { alloy, paint, lamp, glass } from './materials.js';
import { bead, sweep, vein } from './sculpt.js';
import { FAUNA } from '../fauna.js';

function tendril(b, skin, light, points, radius) {
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const tube=new T.TubeGeometry(path,32,1,9,false);
  const pos=tube.attributes.position, normal=tube.attributes.normal;
  const centre=new T.Vector3(), offset=new T.Vector3(), line=[];
  for(let i=0;i<=32;i++){
    path.getPointAt(i/32,centre);
    const r=radius*(1-i/33)**1.25;
    for(let j=0;j<=9;j++){
      const index=i*10+j;
      offset.fromBufferAttribute(normal,index).multiplyScalar(r).add(centre);
      pos.setXYZ(index,offset.x,offset.y,offset.z);
      if(j===2 && i<27)line.push(offset.toArray());
    }
  }
  b.add(skin,tube);
  vein(b,light,line,.007);
}

export function buildCreature(materials,kind){
  const b=new HullBuilder(materials);
  const kraken=kind==='voidKraken', serpent=kind==='leviathan';
  const skin=paint(serpent?0x253359:kraken?0x593477:0x432141);
  const crest=alloy(serpent?0x739bbf:kraken?0xb171ab:0xb96345);
  const glow=lamp(serpent?0x8befff:kraken?0xe190ff:0xffaf35);
  const dark=glass(0x100d22);
  if(serpent){
    const spine=t=>[2.15-4.3*t,.24*Math.sin(10*t),.47*Math.sin(8*t)];
    const knots=Array.from({length:25},(_,i)=>{
      const t=1-i/24;
      return [...spine(t),.012+.28*(1-t),.012+.23*(1-t)];
    });
    sweep(b,skin,knots,90,16);
    for(let i=1;i<23;i++){
      const [x,y,z]=spine(i/24),r=1-i/24;
      bead(b,crest,[x,y+.14*r,z],.17*r,.12*r,.22*r);
      bead(b,glow,[x,y+.25*r,z],.036*r);
      for(const s of [-1,1]){
        const end=[x-.53*r,y+.36*r,z+s*.58*r];
        sweep(b,i%3?crest:glow,[[...end,.001],[x-.2*r,y+.19*r,z+s*.27*r,.09*r,.045*r],[x+.07*r,y,z,.008]],10,7);
      }
    }
    for(const s of [-1,1])vein(b,glow,knots.map(([x,y,z,w])=>[x,y,z+s*w]),.009);
    bead(b,skin,[1.99,0,0],.4,.225,.32);
    for(const s of [-1,1])bead(b,glow,[2.16,.11,s*.219],.13,.05,.052);
  }else{
    const count=kraken?8:14;
    bead(b,skin,[-.45,0,0],kraken?1.09:.86,.62,.65);
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count, curl=i%2?1:-1;
      const at=(x,r,phase=0)=>[x,r*Math.sin(a+phase),r*Math.cos(a+phase)];
      const root=at(-.52,.47);
      if(kraken){
        tendril(b,skin,glow,[root,at(.34,.61),at(1,.86,.27),at(1.48,.78,.66),at(1.95+.25*curl,1.26,.79),at(2.14+.26*Math.cos(i*4),1.45+.32*Math.sin(i*5),.54*curl)],.21);
        sweep(b,crest,[[-1.73,0,0,.001],at(-1.04,.47).concat(.12),root.concat(.045)],14,8);
      }else{
        tendril(b,skin,glow,[root,at(-1,.74),at(-1.6,1,.46),at(-2.16,.95,.94),at(-2.35+.3*Math.cos(i*5),.63+.23*curl,1.36)],.126);
        tendril(b,crest,glow,[root,at(.07,.62),at(.68,.47,.12),at(.92,.33,.2)],.14);
      }
      const eye=at(kraken?-.12:.47,kraken?.69:.54);
      bead(b,dark,eye,.14);
      bead(b,glow,[eye[0]+.064,eye[1]*1.09,eye[2]*1.09],.087);
    }
    if(!kraken){
      bead(b,dark,[.26,0,0],.48);
      for(const r of [.32,.39,.45])b.add(glow,new T.TorusGeometry(r,.012,6,40).rotateY(Math.PI/2).translate(.63,0,0));
    }
  }
  return b.finish(FAUNA[kind].name);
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
