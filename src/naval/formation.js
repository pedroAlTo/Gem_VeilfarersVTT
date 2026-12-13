import { contactTier, covers, tierPenalty } from './mountRules.js';
import { BANDS, BAND_KM, rangeIssue } from './encounter.js';
import { headingYaw, layoutEncounter, radii, boundaries } from './layout.js';
import { distance, poseAt, validPose, worldPoint } from './pose.js';
import { scenePositionForBand } from '../spaceCombatRules.js';

const aresRadii = BANDS.map(b => scenePositionForBand(b).radius);
const aresLimits = aresRadii.slice(1).map((r,i) => (r+aresRadii[i])/2);
export function bandAt(length, ares = false) {
  const index = (ares ? aresLimits : boundaries).findIndex(limit => length <= limit);
  return BANDS[index < 0 ? BANDS.length-1 : index];
}

// Interpolate only the ruler. Bands remain the authority for rules. Anchor the
// scale at the miniature radii and at each band boundary in the Corebook.
const scaleFor = (r,limits) => [[0,0], ...r.flatMap((v,i)=>[
  [v,BAND_KM[i]], [limits[i],[.1,5,50,500,5000][i]]
])];
const scales = [scaleFor(radii,boundaries),scaleFor(aresRadii,[...aresLimits,20])];
export function rangeKm(length,ares=false) {
  const scale=scales[Number(ares)];
  const i=scale.findIndex(([r])=>r>=length);
  if(i===0) return 0;
  const j=i<0?scale.length-1:i;
  const [a,low]=scale[j-1], [b,high]=scale[j];
  return low+(length-a)*(high-low)/(b-a);
}

// Old encounters only stored range bands. Freeze every initial position together so that
// dragging the flagship never drags the rest of the board along with it.
export function flightPoses(n, ares = false) {
  const poses = new Map();
  if (ares) {
    const own = n.pose || {x:0, y:0, z:0, yaw:Math.PI/2};
    poses.set('own', own);
    for (const c of n.contacts) {
      const p = scenePositionForBand(c.band, c.heading ?? 0);
      poses.set(c.id, c.pose || {x:own.x+p.x,y:own.y-p.z,z:own.z,yaw:Math.atan2(p.x,p.z)+Math.PI/2});
    }
  } else {
    const first = n.contacts.find(c => c.kind === 'ship');
    const { points, own, center } = layoutEncounter(n, first?.id);
    poses.set('own', n.pose || poseAt(own, headingYaw(own,center,n.heading)));
    for (const c of n.contacts) poses.set(c.id, c.pose || poseAt(points.get(c.id), Math.PI+.22));
  }
  return poses;
}

export function freezePositions(n, ares) {
  const poses = flightPoses(n,ares);
  n.pose = poses.get('own');
  for (const c of n.contacts) c.pose = poses.get(c.id);
}

export function place(n, item, pose, ares) {
  if (!validPose(pose) || !validPose(n.pose) || n.contacts.some(c=>!validPose(c.pose))) {
    throw new Error('Destino fuera de la mesa.');
  }
  item.pose = poseAt(worldPoint(pose), pose.yaw);
  item.flightSeq = (item.flightSeq || 0) + 1;
  for (const c of n.contacts) {
    if (item === n || c === item) c.band = bandAt(distance(n.pose,c.pose), ares);
  }
}

// A rules-based maneuver still moves the miniature after a manual placement.
export function flyToBand(n, contact, band, ownMoves, arc, ares = false) {
  freezePositions(n,ares);
  const item = ownMoves ? n : contact;
  const anchor = ownMoves ? contact.pose : n.pose;
  const p = item.pose;
  const length = distance(p,anchor);
  const r = (ares ? aresRadii : radii)[BANDS.indexOf(band)];
  const pose = {...p};
  for (const k of ['x','y','z']) {
    pose[k] = anchor[k] + r * (length ? (p[k]-anchor[k])/length : k === 'x' ? -1 : 0);
  }
  if (arc) pose.yaw = headingYaw(worldPoint(pose),worldPoint(anchor),arc) % (2*Math.PI);
  place(n,item,pose,ares);
}

// The shield arc of `targetId` that faces `sourceId` on the table: the arc a shot from there hits
// (Corebook: an attack strikes the arc it comes from). Model noses face +X, starboard +Z.
export function arcFacing(n, targetId, sourceId) {
  const poses = flightPoses(n), target = poses.get(targetId), source = poses.get(sourceId);
  if (!target || !source) return 'fore';
  const [tx,,tz] = worldPoint(target), [sx,,sz] = worldPoint(source);
  const bearing = Math.atan2(sz - tz, sx - tx);
  const index = ((Math.round((target.yaw + bearing) / (Math.PI / 2)) % 4) + 4) % 4;
  return ['fore','starboard','aft','port'][index];
}

// Until a miniature has a pose, its saved band is authoritative. Once placed,
// use the actual 3D separation, including height, just like the ruler.
function separation(n, aId, bId) {
  if (aId === bId) return 0;
  const other = aId === 'own' ? bId : bId === 'own' ? aId : null;
  if (other) {
    const c = n.contacts.find(c => c.id === other);
    return c?.pose && n.pose ? distance(c.pose, n.pose) : radii[BANDS.indexOf(c?.band)];
  }
  const poses = flightPoses(n), a = poses.get(aId), b = poses.get(bId);
  return a && b ? distance(a, b) : null;
}

export function bandBetween(n, aId, bId) {
  const length = separation(n, aId, bId);
  return length == null || length > boundaries.at(-1) ? null : bandAt(length);
}

export function distanceLabel(n, aId, bId, showLimit = true) {
  const length = separation(n, aId, bId);
  if (length == null) return '';
  const km = rangeKm(length);
  const value = km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('es-ES', { maximumFractionDigits: 2 })} km`;
  if (length > boundaries.at(-1)) return showLimit ? value + ' · Fuera de alcance' : value;
  return value + ' · ' + bandAt(length);
}

// A lock belongs to the firing ship. Another ship never gets its bonus.
export function shotRange(n, source, target, weapon, crewShip) {
  const band = bandBetween(n, source, target);
  const victim = target === 'own' ? n : n.contacts.find(c => c.id === target);
  const ship = target === 'own' || victim?.kind === 'ship';
  const locked = ship && (source === 'own' ? !!victim?.locked : victim?.lockedBy === source);
  const needsLock = band === 'Extreme' && weapon.guided && weapon.maxBand === 4 && !locked;
  const tier = id => id === 'own' ? crewShip?.tier ?? 2 : contactTier(n.contacts.find(c => c.id === id));
  const size = tierPenalty(tier(source), tier(target));
  const thread=target==='own' && n.thread?.id===source?n.thread:null;
  const facing=thread?.to || arcFacing(n,source,target);
  const blocked=weapon.arc && (!covers(weapon.arc,facing) ||
    (!thread?.to && thread?.denied===facing && weapon.arc!=='Turret'));
  const why = (needsLock && !ship ? 'Las criaturas no admiten Sensor Lock' : rangeIssue(weapon, band, locked))
    || (blocked ? 'Fuera del arco de disparo' : '');
  return { band, locked, why, facing, needsLock: needsLock && ship && !blocked,
    modifier: size.modifier, tierDisadvantage: size.disadvantage,
    disadvantage: size.disadvantage || (band === 'Extreme' && weapon.longRange && !(source==='own' && n.overclock==='Sensor Array')) };
}
