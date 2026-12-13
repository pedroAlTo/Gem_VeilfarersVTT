// The table is XY, with Z up. Only the renderer uses Three's Y-up convention.
export const worldPoint = p => [p.x, p.z, -p.y];
export const poseAt = ([x, height, depth], yaw) => ({ x, y: -depth, z: height, yaw });
export const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
export const angleDelta = (a,b) => Math.atan2(Math.sin(b-a), Math.cos(b-a));
export const LIMIT = 80;
// The scale of a naval scene (user request): how far apart the range bands lie on the table. ×2 puts
// every band twice as far, so the miniatures look smaller against the distances. Bands stay the rule.
// ×3 at most keeps Extreme range (18 u ×3) inside the ±80 table.
export const SCENE_SCALE = { min: 0.5, max: 3, step: 0.25 };
export const validSceneScale = s => Number.isFinite(s) && s >= SCENE_SCALE.min && s <= SCENE_SCALE.max && Number.isInteger(s / SCENE_SCALE.step);
export const sceneScale = n => validSceneScale(n?.scale) ? n.scale : 1;
export const validPose = p => !!p && ['x','y','z','yaw'].every(k =>
  Number.isFinite(p[k]) && Math.abs(p[k]) <= (k === 'yaw' ? Math.PI*2 : LIMIT));
export const validFlight = item => (item.pose === undefined || validPose(item.pose)) &&
  (item.pilotId === undefined || (typeof item.pilotId === 'string' && item.pilotId.length <= 200)) &&
  (item.flightSeq === undefined || (Number.isSafeInteger(item.flightSeq) && item.flightSeq >= 0));

export function publicFlight({pose, pilotId, flightSeq}) {
  return {
    ...(validPose(pose) ? {pose: poseAt(worldPoint(pose), pose.yaw)} : {}),
    ...(pilotId ? {pilotId} : {}),
    ...(flightSeq ? {flightSeq} : {}),
  };
}
