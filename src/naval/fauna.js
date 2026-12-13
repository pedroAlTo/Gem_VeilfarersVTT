// Alien Species 12.7 and Keeper Companion 12.7 (#21, #25).
// The Leviathan is an objective encounter, with no ordinary damage track.
export const FAUNA = {
  starEater: { name:'Star-Eater', tier:'T4 · Solo', attack:8, qty:3, sides:8, flat:4, type:'void', major:18, severe:35, hp:55, stress:15, evasion:12, thresholds:'18 / 35',
    note:'Deriva en el vacío, devorando la luz de las estrellas.' },
  voidKraken: { name:'Void Kraken', tier:'T4 · Solo', attack:7, qty:2, sides:10, flat:6, type:'physical', major:20, severe:40, hp:60, stress:10, evasion:15, thresholds:'20 / 40',
    note:'Sus tentáculos distorsionan la gravedad alrededor de la nave.' },
  leviathan: { name:'Void Leviathan', tier:'T5 · Mítico', core:30, evasion:10, major:15, severe:28,
    note:'Serpiente de luz y sombra. El objetivo es cruzar su estela sin despertarla.' }
};
export const faunaInfo = kind => FAUNA[kind] ? FAUNA[kind].tier+' · '+FAUNA[kind].note : '';


// Keeper's Companion #25 is an objective encounter. Only the exposed Rust & Steel
// Core Organism has HP. Private tracks never travel in a player's scene projection.
export const isFauna = c => !!c && Object.hasOwn(FAUNA,c.kind);
export const faunaHP = c => c.kind === 'leviathan' ? c.coreHP ?? FAUNA.leviathan.core : c.hp ?? FAUNA[c.kind].hp;
export const livingFauna = c => isFauna(c) && !c.defeated && faunaHP(c)>0;
export const combatant = c => !!c && !c.hidden && (c.kind==='ship' ? !c.privateShip || c.privateShip.hull>0 : livingFauna(c));
export const exposedCore = c => c?.kind==='leviathan' && (c.coreOpen || c.escape!=null);
export const tentacleRange = band => ['Adjacent','Engagement','Standard'].includes(band);

export function publicFauna(c) {
  return {
    ...(c.hp===0 || c.coreHP===0 || c.defeated ? {defeated:true}:{}),
    ...(c.phase ? {phase:true}:{}), ...(c.ink ? {ink:true}:{}),
    ...(c.gravity ? {gravity:c.gravity}:{}),
    ...(c.coreOpen ? {coreOpen:true}:{}), ...(c.escape!=null ? {escape:c.escape}:{})
  };
}
export function validFauna(c) {
  const valid=(key,max)=>c[key]===undefined || Number.isInteger(c[key]) && c[key]>=0 && c[key]<=max;
  if(!['phase','ink','coreOpen','defeated','inkReady','songSilenced'].every(k=>c[k]===undefined||typeof c[k]==='boolean'))return false;
  if(c.wakeKey!==undefined && (typeof c.wakeKey!=='string' || c.wakeKey.length>200))return false;
  if(!valid('gravity',6)||!valid('multiLeft',2)||!valid('songRound',Number.MAX_SAFE_INTEGER)||!valid('escapeRound',Number.MAX_SAFE_INTEGER))return false;
  return (c.kind==='leviathan' || (c.coreHP===undefined && c.escape===undefined && !c.coreOpen)) && valid('coreHP',30) && valid('escape',3);
}
export function clearFauna(c) {
  for(const key of ['hp','stress','coreHP','coreOpen','defeated','escape','escapeRound','phase','ink','inkReady','gravity','multiLeft','songRound','songSilenced','wakeKey'])delete c[key];
}
