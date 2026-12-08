import { crewEligible } from './encounter.js';
import { validPose } from './pose.js';
import { freezePositions, place } from './formation.js';
import { newCombatState } from '../spaceCombatState.js';

const isKeeper = store => store.sessionRole !== 'player' && store.state.userRole === 'keeper';
const pilotOf = (n,id) => id === 'own' ? n.crew?.pilot ?? n.pilotId : n.contacts.find(c=>c.id===id)?.pilotId;
export function movableShips(store,n) {
  if (store.state.roomPaused || (store.sessionRole === 'player' && !store.state.isConnected)) return [];
  const ids = ['own', ...n.contacts.filter(c=>c.kind !== 'beacon' && !c.hidden).map(c=>c.id)];
  if (isKeeper(store)) return ids;
  return ids.filter(id=>{
    const actor = store.state.tokens.find(t=>t.id===pilotOf(n,id));
    return crewEligible(actor,store.state.activeMapId) && store.canEditToken(actor.id);
  });
}

export function flightCommand(store,n,scope,id,pose) {
  const item = id === 'own' ? n : n.contacts.find(c=>c.id===id);
  return {
    type:isKeeper(store) ? 'KEEPER_SHIP_MOVE' : 'SHIP_MOVE', scope, mapId:store.state.activeMapId,
    actorId:isKeeper(store) ? undefined : pilotOf(n,id), shipId:id, pose,
    round:n.round, seq:item?.flightSeq || 0,
  };
}

// A single authority write on drop. Check the revision of this ship only, so another
// pilot's move in the same round can't invalidate a drag on a different ship.
export function resolveFlight(store,a) {
  const map = store.getActiveMap(), ship = store.state.starship, ares = a.scope === 'ares';
  if (!map || map.id !== a.mapId || (!ares && a.scope !== 'naval') ||
      store.sessionRole === 'player' || store.state.roomPaused) throw new Error('Mesa no disponible.');
  const n = structuredClone(ares ? ship.combat ?? newCombatState() : map.naval);
  if (!n || n.round !== a.round || !validPose(a.pose)) throw new Error('Comprueba la ronda y el destino.');
  const item = a.shipId === 'own' ? n : n.contacts.find(c=>c.id===a.shipId);
  if (!item || item.kind === 'beacon' || item.hidden || (item.flightSeq || 0) !== a.seq)
    throw new Error('La nave ha cambiado. Selecciónala de nuevo.');
  if (a.type === 'KEEPER_SHIP_MOVE') {
    if (!isKeeper(store)) throw new Error('Solo el Keeper puede recolocar naves.');
  } else {
    const actor = store.state.tokens.find(t=>t.id===a.actorId);
    if (!crewEligible(actor,map.id) || pilotOf(n,a.shipId) !== actor.id ||
        (store.sessionRole !== 'host' && !store.canEditToken(actor.id)))
      throw new Error('No eres el piloto de esta nave.');
  }
  freezePositions(n,ares);
  place(n,item,a.pose,ares);
  const reference = n.contacts.find(c=>c.id===n.targetContactId) ||
    n.contacts.find(c=>!c.hidden && c.kind !== 'beacon');
  const starship = {...ship,rangeBand:reference?.band ?? ship.rangeBand};
  const patch = {starship};
  if (ares) starship.combat = n;
  else {
    n.revision++;
    patch.maps = store.state.maps.map(m=>m.id===map.id ? {...m, naval:n} : m);
  }
  store._beforeTacticalMutation('Mover nave');
  store.update(patch);
  return {shipId:a.shipId,seq:item.flightSeq};
}
