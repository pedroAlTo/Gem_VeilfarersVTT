// Card text for the printable Domain cards: each Power in plain, direct instructions (no flavour),
// in English and Spanish, keeping every mechanic of the Corebook 12.7 text. Rule terms stay in English.
import tech from './tech.mjs';
import synthesis from './synthesis.mjs';
import social from './social.mjs';
import neural from './neural.mjs';
import kinetic from './kinetic.mjs';
import voidDomain from './void.mjs';
import lux from './lux.mjs';

export const CARD_TEXT = { Tech: tech, Synthesis: synthesis, Social: social, Neural: neural, Kinetic: kinetic, Void: voidDomain, Lux: lux };
// [English, Spanish] for one Power, or null when it has no summary.
export const cardText = power => CARD_TEXT[power.d]?.[power.n] || null;
