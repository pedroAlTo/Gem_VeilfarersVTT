import * as T from 'three';

// HullBuilder batches all solid parts in one local coordinate system. Bake their
// coverage and lamp colours once per design. The same volume follows every copy,
// including the Leviathan, whose shader keeps its original skin coordinates.
export function hullLight(model) {
  const layers = model.children.filter(m => ['paint','glass','alloy','lamp'].includes(m.name));
  const bounds = new T.Box3();
  for (const {geometry} of layers) {
    geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox);
  }
  const span = bounds.getSize(new T.Vector3());
  const density = 160 / Math.max(span.x, span.y, span.z);
  const size = span.multiplyScalar(density).addScalar(16).divideScalar(8).ceil().multiplyScalar(8);
  const origin = bounds.getCenter(new T.Vector3()).multiplyScalar(-density).addScaledVector(size, .5);
  const data = new Uint8Array(size.x * size.y * size.z * 4);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  const edge = new T.Vector3(), across = new T.Vector3();
  const cross = new T.Vector3();
  const tint = new T.Color();

  for (const {name, geometry} of layers) {
    const {position, color} = geometry.attributes;
    const index = geometry.index;
    const point = (p, i) => p.fromBufferAttribute(position, index ? index.getX(i) : i)
      .multiplyScalar(density).add(origin);
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      point(a, i);
      point(b, i + 1);
      point(c, i + 2);
      if (name === 'lamp') tint.fromBufferAttribute(color, index ? index.getX(i) : i);
      // Sweep parallel to the longest edge, so narrow ribs need very few rows.
      const ab = a.distanceToSquared(b), ac = a.distanceToSquared(c), bc = b.distanceToSquared(c);
      if (ac > ab && ac >= bc) { edge.copy(b); b.copy(c); c.copy(edge); }
      else if (bc > ab) { edge.copy(a); a.copy(c); c.copy(edge); }
      edge.subVectors(b, a);
      across.subVectors(c, a);
      const length = edge.length();
      if (length < 1e-6) continue;
      const rows = Math.max(1, Math.ceil(cross.crossVectors(across, edge).length() / length * 1.4));
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        const steps = Math.max(1, Math.ceil(length * (1 - t) * 1.4));
        const startX = a.x + across.x * t, startY = a.y + across.y * t, startZ = a.z + across.z * t;
        for (let k = 0; k <= steps; k++) {
          const u = (1 - t) * k / steps;
          const x = Math.floor(startX + edge.x * u), y = Math.floor(startY + edge.y * u);
          const z = Math.floor(startZ + edge.z * u);
          const pixel = 4 * (x + size.x * (y + size.y * z));
          if (name === 'lamp') {
            data[pixel] = tint.r * 255;
            data[pixel+1] = tint.g * 255;
            data[pixel+2] = tint.b * 255;
          } else data[pixel+3] = 255;
        }
      }
    }
  }
  const texture = new T.Data3DTexture(data, size.x, size.y, size.z);
  texture.name = model.name + ' · light volume';
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return {texture, origin, density, size};
}

export function shadeHull(shader, volume) {
  Object.assign(shader.uniforms, {
    hullVolume: {value: volume.texture},
    hullOrigin: {value: volume.origin},
    hullDensity: {value: volume.density},
    hullSize: {value: volume.size},
  });
  shader.fragmentShader = `
    uniform highp sampler3D hullVolume;
    uniform vec3 hullOrigin, hullSize;
    uniform float hullDensity;
  ` + shader.fragmentShader.replace('#include <aomap_fragment>', `
    #include <aomap_fragment>
    vec3 surface = hullP * hullDensity + hullOrigin;
    vec3 outward = normalize(hullN);
    vec4 nearShell = textureLod(hullVolume, (surface + outward * 2.5) / hullSize, 1.0);
    vec4 midShell = textureLod(hullVolume, (surface + outward * 5.0) / hullSize, 2.0);
    vec4 farShell = textureLod(hullVolume, (surface + outward * 10.) / hullSize, 3.0);
    float cavity = min(.91, nearShell.a * .95 + midShell.a * 1.15 + farShell.a * 1.3);
    // Sample a widening cone towards the key light. The view and normal
    // transforms cancel, so the shadow moves with the heading, never the camera.
    #if NUM_DIR_LIGHTS > 0
      if (NUM_DIR_LIGHT_SHADOWS == 0 || !receiveShadow) {
        vec3 sun = normalize(directionalLights[0].direction * normalMatrix);
        vec3 start = surface + outward * 1.45;
        float shade = textureLod(hullVolume, (start + sun * 2.5) / hullSize, 1.).a
                    + textureLod(hullVolume, (start + sun * 5.) / hullSize, 1.6).a
                    + textureLod(hullVolume, (start + sun * 9.) / hullSize, 2.3).a
                    + textureLod(hullVolume, (start + sun * 15.) / hullSize, 3.).a;
        float direct = 1. - smoothstep(.015,.54,shade) * smoothstep(.04,.48,dot(outward,sun)) * .87;
        reflectedLight.directDiffuse *= direct;
        reflectedLight.directSpecular *= direct;
      }
    #endif
    reflectedLight.indirectDiffuse *= 1. - cavity;
    reflectedLight.indirectSpecular *= 1. - cavity;
    reflectedLight.directDiffuse *= 1. - cavity * .64;
    reflectedLight.directSpecular *= 1. - cavity * .74;
    vec3 localLight = textureLod(hullVolume, surface / hullSize, 1.3).rgb;
    totalEmissiveRadiance += (localLight * .7 + midShell.rgb * 1.5 + farShell.rgb) * (.44 + diffuseColor.rgb);
  `);
}
