// Alien Species 12.06 and Keeper Companion 12.06 (#21, #25).
// The Leviathan is an objective encounter, with no ordinary damage track.
export const FAUNA = {
  starEater: { name:'Star-Eater', tier:'T4 · Solo', hp:55, stress:15, evasion:12, thresholds:'18 / 35',
    note:'Deriva en el vacío, devorando la luz de las estrellas.' },
  voidKraken: { name:'Void Kraken', tier:'T4 · Solo', hp:60, stress:10, evasion:15, thresholds:'20 / 40',
    note:'Sus tentáculos distorsionan la gravedad alrededor de la nave.' },
  leviathan: { name:'Void Leviathan', tier:'T5 · Mítico',
    note:'Serpiente de luz y sombra. El objetivo es cruzar su estela sin despertarla.' }
};
export const faunaInfo = kind => FAUNA[kind] ? FAUNA[kind].tier+' · '+FAUNA[kind].note : '';
