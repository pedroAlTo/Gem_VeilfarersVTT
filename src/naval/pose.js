// The table is XY, with Z up. Only the renderer uses Three's Y-up convention.
export const worldPoint = p => [p.x, p.z, -p.y];
export const poseAt = ([x, height, depth], yaw) => ({ x, y: -depth, z: height, yaw });
export const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
export const angleDelta = (a,b) => Math.atan2(Math.sin(b-a), Math.cos(b-a));
export const LIMIT = 80;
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
