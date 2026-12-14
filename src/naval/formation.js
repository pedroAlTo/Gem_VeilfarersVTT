import { contactScale, covers, crewScale, tierPenalty } from './mountRules.js';
import { ARCS, BANDS, BAND_KM, rangeIssue, tooClose, isProp } from './encounter.js';
import { headingYaw, layoutEncounter, radii, boundaries } from './layout.js';
import { distance, poseAt, validPose, worldPoint, sceneScale } from './pose.js';
import { scenePositionForBand } from '../spaceCombatRules.js';

const aresRadii = BANDS.map(b => scenePositionForBand(b).radius);
const aresLimits = aresRadii.slice(1).map((r,i) => (r+aresRadii[i])/2);
// `scale` is the naval scene's scale (×1 by default): its bands lie that much farther apart.
export function bandAt(length, ares = false, scale = 1) {
  if (!ares) length /= scale;
  const index = (ares ? aresLimits : boundaries).findIndex(limit => length <= limit);
  return BANDS[index < 0 ? BANDS.length-1 : index];
}

// Interpolate only the ruler. Bands remain the authority for rules. Anchor the
// scale at the miniature radii and at each band boundary in the Corebook.
const scaleFor = (r,limits) => [[0,0], ...r.flatMap((v,i)=>[
  [v,BAND_KM[i]], [limits[i],[.1,5,50,500,5000][i]]
])];
const scales = [scaleFor(radii,boundaries),scaleFor(aresRadii,[...aresLimits,20])];
export function rangeKm(length,ares=false,sceneK=1) {
  if (!ares) length /= sceneK;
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
    if (item === n || c === item) c.band = bandAt(distance(n.pose,c.pose), ares, sceneScale(n));
  }
}

// A rules-based maneuver still moves the miniature after a manual placement.
export function flyToBand(n, contact, band, ownMoves, arc, ares = false) {
  freezePositions(n,ares);
  const item = ownMoves ? n : contact;
  const anchor = ownMoves ? contact.pose : n.pose;
  const p = item.pose;
  const length = distance(p,anchor);
  const r = (ares ? aresRadii : radii)[BANDS.indexOf(band)] * (ares ? 1 : sceneScale(n));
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
    return c?.pose && n.pose ? distance(c.pose, n.pose) : radii[BANDS.indexOf(c?.band)] * sceneScale(n);
  }
  const poses = flightPoses(n), a = poses.get(aId), b = poses.get(bId);
  return a && b ? distance(a, b) : null;
}

// The scene scale (×0.5–×4, set by the Keeper) spreads the bands over the table: lengths are
// measured in table units and read at the scene's scale.
const bandOf = (length, k) => length > boundaries.at(-1) * k ? null : bandAt(length, false, k);
function distanceText(length, k, showLimit = true) {
  const km = rangeKm(length, false, k), band = bandOf(length, k);
  const value = km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('es-ES', { maximumFractionDigits: 2 })} km`;
  if (!band) return showLimit ? value + ' · Fuera de alcance' : value;
  return value + ' · ' + band;
}

export function bandBetween(n, aId, bId) {
  const length = separation(n, aId, bId);
  return length == null ? null : bandOf(length, sceneScale(n));
}

// The sector a mount covers around a ship of heading `yaw`, as world angles on the plane
// (atan2 of depth over x, the same reading as `arcFacing`); null for a Turret (all around).
export function arcSector(mount, yaw = 0) {
  const index = ['fore','starboard','aft','port'].indexOf(String(mount || '').toLowerCase());
  if (index < 0) return null;
  const middle = index * Math.PI / 2 - yaw;
  return [middle - Math.PI / 4, middle + Math.PI / 4];
}

// The band two placed miniatures would be in without their difference in height. Height counts
// for range (decision of the table), but the rings lie on the plane: when the two differ, the aim
// says so (user report: a raised Corvette looked inside Long and was Extreme).
export function flatBand(n, aId, bId) {
  const poses = flightPoses(n), a = poses.get(aId), b = poses.get(bId);
  if (!a || !b || !validPose(a) || !validPose(b)) return null;
  return bandOf(Math.hypot(a.x - b.x, a.y - b.y), sceneScale(n));
}

export function distanceLabel(n, aId, bId, showLimit = true) {
  const length = separation(n, aId, bId);
  return length == null ? '' : distanceText(length, sceneScale(n), showLimit);
}

// A lock belongs to the firing ship. Another ship never gets its bonus.
export function shotRange(n, source, target, weapon, crewShip) {
  const band = bandBetween(n, source, target);
  const victim = target === 'own' ? n : n.contacts.find(c => c.id === target);
  const ship = target === 'own' || victim?.kind === 'ship';
  const locked = ship && (source === 'own' ? !!victim?.locked : victim?.lockedBy === source);
  const needsLock = band === 'Extreme' && weapon.guided && weapon.maxBand === 4 && !locked;
  // Size by Mount Rating scale (user decision): one step smaller −2, two −2 and Disadvantage.
  const scale = id => id === 'own' ? crewScale(crewShip) : contactScale(n.contacts.find(c => c.id === id));
  const size = tierPenalty(scale(source), scale(target));
  const thread=target==='own' && n.thread?.id===source?n.thread:null;
  const facing=thread?.to || arcFacing(n,source,target);
  const blocked=weapon.arc && (!covers(weapon.arc,facing) ||
    (!thread?.to && thread?.denied===facing && weapon.arc!=='Turret'));
  // Out of arc goes first: no Sensor Lock nor range fixes it, only turning the ship (user report:
  // a Fore Missile Pod asked for a lock at a ship on its port side).
  const mount = ARCS[String(weapon.arc || '').toLowerCase()] || weapon.arc;
  const arcWhy = blocked ? `Fuera del arco de disparo (${mount}) · objetivo a ${ARCS[facing]}` : '';
  const why = arcWhy || (needsLock && !ship ? 'Las criaturas no admiten Sensor Lock' : rangeIssue(weapon, band, locked));
  // Closer than the weapon's minimum band: it fires with Disadvantage (user decision).
  const close = tooClose(weapon, band);
  return { band, locked, why, facing, close, outOfArc: !!blocked, sizes: [scale(source), scale(target)], needsLock: needsLock && ship && !blocked,
    modifier: size.modifier, tierDisadvantage: size.disadvantage,
    disadvantage: size.disadvantage || close || (band === 'Extreme' && weapon.longRange && !(source==='own' && n.overclock==='Sensor Array')) };
}

// Why a shot rolls with Disadvantage, said in the log and the aim (user report: a Heavy Cruiser
// fired with Disadvantage and nothing said it came from the size gap of the ship it fired at).
export function disadvantageWhy(range, edge) {
  if (!range) return edge === 'disadvantage' ? 'elegida' : '';
  const out = [];
  if (range.tierDisadvantage) out.push(`MR ${range.sizes[0]} contra MR ${range.sizes[1]}`);
  if (range.close) out.push('más cerca que su alcance');
  if (range.disadvantage && !range.tierDisadvantage && !range.close) out.push('Long-Range en Extreme');
  if (edge === 'disadvantage') out.push('elegida');
  return out.join(', ');
}

// While a miniature is dragged, the ruler measures it against its counterpart, at the spot it would
// land: a contact against the crew's ship; the crew's ship against the target (or the nearest ship).
export function dragRange(n, id, pose, targetId) {
  const poses = flightPoses(n);
  const ships = n.contacts.filter(c => !c.hidden && !isProp(c));
  let other = 'own';
  if (id === 'own') {
    const target = ships.find(c => c.id === targetId);
    const near = (a, b) => distance(pose, poses.get(a.id)) - distance(pose, poses.get(b.id));
    other = target?.id ?? [...ships].sort(near)[0]?.id;
  }
  const at = poses.get(other);
  if (!at || other === id) return null;
  const length = distance(pose, at), k = sceneScale(n);
  return { id: other, band: bandOf(length, k), label: distanceText(length, k) };
}

// The Keeper changes the scale of the scene, like the metres per square of a 2D map: the
// miniatures stay where they are and each band takes that much more (or less) of the table, so
// the bands are measured again (user request: ships spread over a wide table reach Long at ×2).
export function rescaleScene(n, scale) {
  freezePositions(n, false);
  if (scale === 1) delete n.scale; else n.scale = scale;
  for (const c of n.contacts) c.band = bandAt(distance(n.pose, c.pose), false, scale);
}
