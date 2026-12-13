import * as T from 'three';

// Stealth (v2.73, user: «si entran en sigilo deberían verse con camuflaje, efecto de invisibilidad
// parecido al de la película Predator, con un reborde dibujando la silueta»). A cloaked hull turns
// almost clear: heat-haze bands ripple across it, its surface wobbles a little, and a bright rim
// traces the silhouette so the table still knows where the ship is.
const vertexShader = `
uniform float time;
varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main() {
  vec3 p = position + normal * 0.014 * sin(time * 6.0 + position.x * 14.0 + position.z * 9.0 + position.y * 5.0);
  vec4 world = modelMatrix * vec4(p, 1.0);
  vW = world.xyz;
  vec4 mv = viewMatrix * world;
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const fragmentShader = `
uniform float time; uniform vec3 edge; uniform vec3 tint;
varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main() {
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float f = pow(1.0 - facing, 2.0);
  // Moving bands of distortion, like hot air over the hull.
  float band = sin(vW.y * 24.0 + vW.x * 7.0 - time * 5.0) * sin(vW.z * 17.0 + vW.x * 3.0 + time * 3.3);
  float shimmer = smoothstep(.55, 1.0, band);
  float rim = smoothstep(.62, .97, f) * (.82 + .18 * sin(time * 11.0 + vW.x * 3.0));
  vec3 color = mix(tint, edge, clamp(rim + shimmer * .4, 0.0, 1.0));
  gl_FragColor = vec4(color, clamp(.035 + f * .2 + shimmer * .16 + rim * .85, 0.0, 1.0));
}`;

export function createCloak() {
  const uniforms = { time: { value: 0 }, edge: { value: new T.Color(0xaef8ff) }, tint: { value: new T.Color(0xd8ecff) } };
  const material = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: T.FrontSide });
  material.name = 'cloak';
  const cloaked = new Set(), originals = new WeakMap(); // not in userData: clones copy userData as JSON
  // Swap every mesh of a model to the cloak (and back). Glows and sparks vanish while cloaked.
  function apply(model, on) {
    if (!model || !!model.userData.cloaked === !!on) return;
    model.userData.cloaked = !!on;
    model.traverse(part => {
      if (!(part.isMesh || part.isPoints || part.isSprite)) return;
      if (on) {
        originals.set(part, { material: part.material, visible: part.visible, castShadow: part.castShadow });
        part.castShadow = false;
        if (part.isMesh) part.material = material; else part.visible = false;
      } else if (originals.has(part)) {
        const was = originals.get(part);
        part.castShadow = was.castShadow;
        part.material = was.material; if (!part.isMesh) part.visible = was.visible;
        originals.delete(part);
      }
    });
    if (on) cloaked.add(model); else cloaked.delete(model);
  }
  return {
    apply,
    // True while something is cloaked: the scene keeps animating.
    tick(now = performance.now()) {
      for (const model of cloaked) if (!model.parent) cloaked.delete(model);
      uniforms.time.value = now / 1000;
      return cloaked.size > 0;
    },
    dispose() { cloaked.clear(); material.dispose(); },
  };
}
