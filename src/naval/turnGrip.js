import * as T from 'three';

// Below this elevation the table is seen almost edge-on: a ray hits it far away and
// the drawn ellipse is squashed, so the grip keeps a minimum aspect instead.
export const GRAZING = .28;
// Sine of the camera elevation over the table. Negative when the camera is under it.
export const elevationOf = camera => camera.matrixWorld.elements[9];

// Reads the table bearing of the pointer around a ship for the ↻ grip. Above a grazing
// angle the pointer ray is cut with the ship's own plane, which is exact at any orbit;
// otherwise the screen ellipse is used, keeping its sign so that from below the table
// a turn is not mirrored.
export function turnGrip(camera, pose, center) {
  const elevation = elevationOf(camera);
  const exact = Math.abs(elevation) >= GRAZING;
  const aspect = (elevation < 0 ? -1 : 1) * Math.max(GRAZING, Math.abs(elevation));
  const plane = new T.Plane(new T.Vector3(0,1,0), -pose.z), hit = new T.Vector3();
  return (pointer, ray) => {
    const offset = pointer.clone().sub(center);
    if (offset.length() < 16) return null;
    if (!exact) return Math.atan2(-offset.y/aspect, offset.x);
    if (!ray.intersectPlane(plane, hit)) return null;
    return Math.atan2(-hit.z-pose.y, hit.x-pose.x);
  };
}
