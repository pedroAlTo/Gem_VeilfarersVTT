import * as T from 'three';

// Central differences across the tile boundary keep the tangent-space normal seamless.
export function normalFromHeight(height, size, depth, name) {
  const pixels = new Uint8Array(size * size * 4);
  const heightAt = (x, y) => height[4 * (y * size + x)];
  const slope = depth * size / (2 * 255);
  for (let y = 0; y < size; y++) {
    const above = (y + 1) % size, below = (y + size - 1) % size;
    for (let x = 0; x < size; x++) {
      const dx = (heightAt((x + size - 1) % size, y) - heightAt((x + 1) % size, y)) * slope;
      const dy = (heightAt(x, below) - heightAt(x, above)) * slope;
      const length = Math.sqrt(1 + dx * dx + dy * dy);
      const i = 4 * (y * size + x);
      pixels[i] = Math.round(127.5 + 127.5 * dx / length);
      pixels[i+1] = Math.round(127.5 + 127.5 * dy / length);
      pixels[i+2] = Math.round(127.5 + 127.5 / length);
      pixels[i+3] = 255;
    }
  }
  const map = new T.DataTexture(pixels, size, size);
  map.name = name;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// Each slope belongs to its projection plane. Lift it into model space before
// blending and project onto the surface tangent plane. A flat map preserves the
// geometric normal, including on the negative faces and between planar axes.
export const triplanarNormals = `
  uniform sampler2D fineNormals;
  uniform mat3 normalMatrix;
  vec2 surfaceSlope(vec2 uv) {
    vec3 n = texture2D(fineNormals, uv).rgb * 2.0 - 1.0;
    return n.xy / max(n.z, .16);
  }
  vec3 fineNormal(vec3 p, vec3 geometryNormal, float strength) {
    vec3 n = normalize(geometryNormal);
    vec3 w = pow(abs(n), vec3(5.0));
    w /= max(dot(w,vec3(1.)),.00001);
    vec2 side = surfaceSlope(p.zy), top = surfaceSlope(p.xz), front = surfaceSlope(p.xy);
    vec3 slope = w.x * vec3(0.,side.y,side.x)
               + w.y * vec3(top.x,0.,top.y)
               + w.z * vec3(front.x,front.y,0.);
    slope -= n * dot(n,slope);
    return normalize(normalMatrix * (n + strength * slope));
  }
`;
