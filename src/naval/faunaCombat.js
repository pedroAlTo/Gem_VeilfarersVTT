import { resolveDamage, rollVeilfarersCheck } from '../rulesEngine.js';
import { checkEdge } from '../combatState.js';
import { newClock, addClock } from '../effectClocks.js';
import { pathImmune } from '../statePowers.js';
import { roundKeyOf } from '../roundTracker.js';
import { FAUNA, faunaHP, exposedCore, livingFauna } from './fauna.js';
import { flyToBand } from './formation.js';
import { BANDS, crewEligible } from './encounter.js';

const requireThat=(ok,message)=>{if(!ok)throw new Error(message);};
const die=sides=>1+Math.floor(Math.random()*sides);
const crew=(store,n)=>store.state.tokens.filter(t=>Object.values(n.crew).includes(t.id) && crewEligible(t,store.getActiveMap().id));

export function faunaDamage(c,raw,type='physical') {
  if(c.kind==='leviathan'&&!exposedCore(c) || c.phase&&type==='physical' || !raw)return 0;
  const f=FAUNA[c.kind];
  return Math.min(faunaHP(c),resolveDamage({diceCount:0,flatModifier:raw,damageType:type,
    targetMajorThreshold:f.major,targetSevereThreshold:f.severe,currentArmorSlots:0}).finalHpDamage);
}
export function hurtFauna(n,c,raw,type) {
  const lost=faunaDamage(c,raw,type);
  const left=faunaHP(c)-lost;
  c[c.kind==='leviathan'?'coreHP':'hp']=left;
  if(lost)c.visibleDamage=true;
  if(c.kind==='starEater' && lost && raw>=15)c.inkReady=true;
  if(!left){
    n.pending=(n.pending||[]).filter(p=>p.target!==c.id);
    delete c.escape;
    delete c.multiLeft;
  }
  return {message:c.name+' · '+(!left?'derrotado':lost?'daño aplicado':'sin daño'),
    privateNote:c.name+' · '+raw+' → −'+lost+' HP · '+left+' HP'};
}

function test(actor,trait,dc,randomDie,edge='normal',reaction=true){
  const mods=checkEdge(actor,null,edge==='advantage',edge==='disadvantage',trait,{reaction});
  const result=rollVeilfarersCheck({actorName:actor.name,path:actor.path,traitName:trait,
    traitMod:actor.traits?.[trait]||0,dc,hasAdvantage:mods.advantage,hasDisadvantage:mods.disadvantage,
    forcedHope:randomDie(12),forcedFear:randomDie(12),...(mods.advantage||mods.disadvantage?{forcedAdv:randomDie(6)}:{})});
  return {success:result.isCritical||result.total>=dc,critical:result.isCritical,fear:result.dominance==='Fear',
    text:actor.name+' · '+trait+' '+result.total+' / '+dc+(result.isCritical?' · crítico':'')};
}

function afflict(store,actor,title,stress,condition){
  const track=actor.stress||{current:0,max:6};
  const patch={stress:{...track,current:Math.min(track.max,track.current+stress)}};
  if(condition&&!pathImmune(actor,condition)){
    const clock=newClock({name:title,segments:1,tick:'manual',scene:true});
    patch.effectClocks=addClock(actor.effectClocks||[],{...clock,condition,expiry:'spotlight-end'});
  }
  store.updateToken(actor.id,patch);
  return ' +'+(patch.stress.current-track.current)+' Stress'+(patch.effectClocks?' · '+condition:'');
}

function song(store,n,c,randomDie) {
  const members=crew(store,n);
  if(!members.length || c.songSilenced || c.songRound===n.round)return '';
  c.songRound=n.round;
  return 'Psychic Song · '+members.map(actor=>{
    const roll=test(actor,'presence',15,randomDie);
    const full=actor.stress?.current>=actor.stress?.max;
    return roll.text+(roll.success?'':afflict(store,actor,'Psychic Song',full?0:1,full?'Dazed':null));
  }).join(' / ');
}

export function faunaRound(store,n,ship,randomDie=die) {
  const notes=[];
  for(const c of n.contacts){
    if(c.hidden || !livingFauna(c))continue;
    delete c.multiLeft;
    if(c.kind!=='leviathan'){
      c.gravity=randomDie(6);
      notes.push(c.name+' · '+(c.gravity>3?'Zero-G':'1 G'));
      continue;
    }
    if(c.escape!=null){ship.hull=Math.max(0,ship.hull-1);notes.push('Ácido −1 Hull');}
    const result=song(store,n,c,randomDie);
    if(result)store.addLog({sender:c.name,type:'NAVAL',title:'Psychic Song',details:result});
  }
  return notes.join(' · ');
}

// The Keeper resolves the printed triggers. Crew reactions do not spend a normal action.
export function faunaPower({store,n,ship,contact:c,action:a,randomDie}){
  requireThat(livingFauna(c)&&!c.hidden,'Criatura no disponible.');
  const members=crew(store,n);
  const pilot=members.find(t=>t.id===n.crew.pilot);
  const actor=members.find(t=>t.id===a.memberId);
  const leviathan=c.kind==='leviathan';
  const power=a.power;
  const msg=text=>({message:(c.name+' · '+text).slice(0,490)});
  if(power==='gravity'&&!leviathan){
    requireThat(!c.gravity,'Gravedad ya resuelta.');
    c.gravity=randomDie(6);
    return msg('Reality Warping · '+c.gravity+' · '+(c.gravity>3?'Zero-G':'1 G'));
  }
  if(power==='ink'&&c.kind==='starEater'){
    requireThat(c.inkReady,'Ink Cloud requiere 15 de daño.');
    c.ink=true;delete c.inkReady;
    return msg('Ink Cloud · Close');
  }
  if(leviathan){
    if(power==='core'){
      c.coreOpen=!c.coreOpen;
      return msg(c.coreOpen?'Núcleo expuesto':'Núcleo protegido');
    }
    if(power==='song'){
      const result=song(store,n,c,randomDie);
      requireThat(result,'Sin tripulantes o canto ya resuelto.');
      return msg(result);
    }
    if(power==='swallow'){
      requireThat(pilot && c.band==='Engagement' && !n.contacts.some(x=>x.escape!=null),'Requiere Piloto y Engagement.');
      const r=test(pilot,'instinct',20,randomDie,a.edge);
      if(r.success)flyToBand(n,c,'Standard',true);
      else{ship.hull=Math.max(0,ship.hull-4);c.escape=0;delete c.escapeRound;}
      c.roundSpotlight=roundKeyOf(store.getActiveMap());delete c.roundOut;
      return msg('Swallow Whole · '+r.text+(r.success?' → Standard':' · −4 Hull · 0/4'));
    }
    if(power==='escape'){
      requireThat(actor && c.escape!=null && c.escapeRound!==n.round && ['knowledge','finesse','strength'].includes(a.trait),'Escape no disponible.');
      const r=test(actor,a.trait,15,randomDie,'normal',false);
      c.escapeRound=n.round;
      if(r.success)c.escape+=r.critical?2:1;
      else if(r.fear)ship.hull=Math.max(0,ship.hull-1);
      const left=c.escape>=4;
      if(left){delete c.escape;flyToBand(n,c,'Engagement',true);}
      n.spent[Object.keys(n.crew).find(k=>n.crew[k]===actor.id)]=actor.id;
      store.setTokenSpotlight(actor.id,true);
      return msg('Escape · '+r.text+' · '+(left?'4/4 → Engagement':c.escape+'/4')+(!r.success&&r.fear?' · −1 Hull':''));
    }
    if(power==='wake'||power==='navigate'||power==='silence'){
      const member=power==='silence'?actor:pilot;
      requireThat(member,'Selecciona un tripulante.');
      const key=roundKeyOf(store.getActiveMap());
      if(power==='wake')requireThat(c.escape==null&&c.wakeKey!==key&&['away','towards'].includes(a.direction),'Veil Wake ya resuelto o en el interior.');
      const r=test(member,power==='wake'?'instinct':power==='navigate'?'finesse':'knowledge',power==='navigate'?25:20,randomDie,'normal',false);
      if(power==='silence'&&r.success)c.songSilenced=true;
      if(power==='wake'){
        c.wakeKey=key;
        if(r.success){
          const step=a.direction==='away'?1:-1;
          const index=BANDS.indexOf(c.band)+step*(r.critical?2:1);
          flyToBand(n,c,BANDS[Math.min(BANDS.length-1,Math.max(0,index))],true);
        }else if(r.fear)ship.hull=Math.max(0,ship.hull-2);
      }
      return msg(r.text+' · '+(power==='wake'?c.band+(!r.success&&r.fear?' · −2 Hull':''):r.success?'Éxito':'Fallo'));
    }
  }else{
    c.roundSpotlight=roundKeyOf(store.getActiveMap());delete c.roundOut;
    delete c.phase;delete c.ink;delete c.multiLeft;
    if(power==='phase'&&c.kind==='starEater'){
      c.phase=true;
      return msg('Phase Through · inmunidad física');
    }
    if(power==='gaze'){
      requireThat(actor,'Selecciona un tripulante.');
      const r=test(actor,'presence',20,randomDie);
      const stress=c.kind==='starEater'?2:randomDie(6)+randomDie(6);
      return msg('Gaze of the Void · '+r.text+(r.success?'':afflict(store,actor,'Gaze of the Void',stress,'Stunned')));
    }
  }
  throw new Error('Poder no disponible.');
}
