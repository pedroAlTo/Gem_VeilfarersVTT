import * as T from 'three';

export function lightFleet(scene) {
  const sun = new T.DirectionalLight(0xffe1bc, 3.65);
  sun.position.set(7, 4.5, 2);
  const rim = new T.DirectionalLight(0x80b6ff, 2.25);
  rim.position.set(-5, 1.4, -8);
  scene.add(new T.HemisphereLight(0xb7d8ff, 0x69597b, .84), sun, rim);
}
