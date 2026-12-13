import { isFauna } from './fauna.js';
import { crewEligible, isProp, isPinned, materializeScenery } from './encounter.js';
import { validPose } from './pose.js';
import { freezePositions, place } from './formation.js';
import { newCombatState } from '../spaceCombatState.js';
import { roundKeyOf } from '../roundTracker.js';

const isKeeper = store => store.sessionRole !== 'player' && store.state.userRole === 'keeper';
const pilotOf = (n,id) => id === 'own' ? n.crew?.pilot ?? n.pilotId : n.contacts.find(c=>c.id===id)?.pilotId;
// The crew's ship in the naval scene moves for anyone aboard (user decision): the Pilot's maneuvers
// give the tactical effects, not the right to fly. ARES keeps its single pilot.
const crewShip = (scope,id) => scope === 'naval' && id === 'own';
function moverOf(store,n,id,scope='naval') {
  if (!crewShip(scope,id)) return pilotOf(n,id);
  const mine = store.state.tokens.filter(t=>crewEligible(t,store.state.activeMapId) && store.canEditToken(t.id));
  const seated = Object.values(n.crew || {});
  return (mine.find(t=>t.id===store.state.claimedTokenId) || mine.find(t=>seated.includes(t.id)) || mine[0])?.id;
}
// Scene elements (beacons, debris, destroyed ships, asteroids) never fly: only the Keeper places them
// (v2.72, «el Keeper puede ponerlos para formar la escena»).
export function movableShips(store,n,scope='naval') {
  if (store.state.roomPaused || (store.sessionRole === 'player' && !store.state.isConnected)) return [];
  const ids = ['own', ...n.contacts.filter(c=>!isProp(c) && !c.hidden).map(c=>c.id)];
  if (isKeeper(store)) return [...ids, ...(scope === 'naval' ? n.contacts.filter(c=>isProp(c) && !c.hidden && !isPinned(c)).map(c=>c.id) : [])];
  return ids.filter(id=>{
    const actor = store.state.tokens.find(t=>t.id===moverOf(store,n,id,scope));
    return crewEligible(actor,store.state.activeMapId) && store.canEditToken(actor.id);
  });
}

export function flightCommand(store,n,scope,id,pose) {
  const item = id === 'own' ? n : n.contacts.find(c=>c.id===id);
  return {
    type:isKeeper(store) ? 'KEEPER_SHIP_MOVE' : 'SHIP_MOVE', scope, mapId:store.state.activeMapId,
    actorId:isKeeper(store) ? undefined : moverOf(store,n,id,scope), shipId:id, pose,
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
  if (!ares) materializeScenery(n); // a scene from before v2.73 stores its asteroid belt now
  if (!n || n.round !== a.round || !validPose(a.pose)) throw new Error('Comprueba la ronda y el destino.');
  const item = a.shipId === 'own' ? n : n.contacts.find(c=>c.id===a.shipId);
  if (!item || (isProp(item) && (ares || a.type !== 'KEEPER_SHIP_MOVE')) || item.hidden || (item.flightSeq || 0) !== a.seq)
    throw new Error('La nave ha cambiado. Selecciónala de nuevo.');
  if (isPinned(item)) throw new Error('Elemento bloqueado: desbloquéalo en su ficha para moverlo.');
  if (a.type === 'KEEPER_SHIP_MOVE') {
    if (!isKeeper(store)) throw new Error('Solo el Keeper puede recolocar naves.');
  } else {
    const actor = store.state.tokens.find(t=>t.id===a.actorId);
    if (!crewEligible(actor,map.id) || (!crewShip(a.scope,a.shipId) && pilotOf(n,a.shipId) !== actor.id) ||
        (store.sessionRole !== 'host' && !store.canEditToken(actor.id)))
      throw new Error(crewShip(a.scope,a.shipId) ? 'Tu personaje no está en la escena.' : 'No eres el piloto de esta nave.');
  }
  freezePositions(n,ares);
  place(n,item,a.pose,ares);
  // Moving a ship is its Spotlight in this round: the round control shows it in gold (v2.73).
  if (!ares && item !== n && (item.kind === 'ship' || isFauna(item))) { item.roundSpotlight = roundKeyOf(map); delete item.roundOut; }
  const reference = n.contacts.find(c=>c.id===n.targetContactId) ||
    n.contacts.find(c=>!c.hidden && !isProp(c));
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
