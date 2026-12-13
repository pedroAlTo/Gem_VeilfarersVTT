import * as T from 'three';

// The tactical view uses the baked hull volumes. Close up, a single local
// shadow map resolves small cast shadows between fins, frames and plating.
export function lightFleet(scene, renderer) {
  const sun = new T.DirectionalLight(0xffe6ca, 5.2);
  const direction = new T.Vector3(2.6, 3.5, 6.6).setLength(24);
  sun.position.copy(direction);
  const rim = new T.DirectionalLight(0x84baff, 2.85);
  rim.position.set(-5, 1.4, -8);
  scene.add(new T.HemisphereLight(0xb7d8ff, 0x69597b, .52), sun, sun.target, rim);

  const shadow = sun.shadow;
  shadow.mapSize.set(1024, 1024);
  Object.assign(shadow.camera, {left:-4, right:4, top:4, bottom:-4, near:.1, far:48});
  shadow.camera.updateProjectionMatrix();
  shadow.autoUpdate = false;
  shadow.normalBias = .006;
  shadow.bias = -.00012;
  shadow.radius = 1.5;
  shadow.intensity = .9;
  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
  }
  let dirty = true;
  return {
    invalidate() { dirty = true; },
    update(target, close, moving = false) {
      // Orbiting changes only the eye, not the position of the shadows.
      if (!close) {
        sun.castShadow = false;
        dirty = true;
        return;
      }
      sun.castShadow = true;
      if (dirty || moving || !sun.target.position.equals(target)) {
        sun.target.position.copy(target);
        sun.position.copy(target).add(direction);
        shadow.needsUpdate = true;
        dirty = false;
      }
    },
    dispose() { shadow.dispose(); },
  };
}
