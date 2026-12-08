import { store } from '../state.js';
import { createEncounter, NAVAL_SKY } from './encounter.js';

export function createNavalScene(name, arcId) {
  if (store.sessionRole === 'player' || store.state.userRole !== 'keeper') throw new Error('Solo el Keeper puede crear una escena.');
  const { tokens, activeMapId, selectedTokenId } = store.state;
  return store.addMap({
    name: name?.trim() || 'Vagrant Star · Crimson Skarrh',
    arcId, imageUrl: NAVAL_SKY, width: 1600, height: 900,
    naval: createEncounter(tokens, activeMapId, selectedTokenId),
  });
}
