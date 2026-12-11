import * as T from 'three';
import { normalFromHeight } from './normalMaps.js';

// Map the streets into the gaps between the four concentric neighbourhoods.
export function cityRoads(radius) {
  const size = 512, pixels = new Uint8Array(size * size * 4);
  const relief = new Uint8Array(pixels.length);
  const sector = Math.PI / 4;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (2 * (x + .5) / size - 1) * radius;
    const v = (2 * (y + .5) / size - 1) * radius;
    const r = Math.hypot(u, v), angle = Math.atan2(v, u);
    const avenue = r < (.183 + .29) / 2 ? .183 : r < (.29 + .387) / 2 ? .29 : .387;
    const arc = Math.abs(r - avenue);
    const spoke = Math.abs(r * Math.sin(angle - Math.round(angle / sector) * sector));
    const distance = Math.min(arc, spoke);
    const i = 4 * (y * size + x);
    const hash = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
    const grain = ((hash ^ hash >>> 13) & 7) - 3;
    const road = distance < .012;
    const curb = !road && distance < .014;
    const along = arc < spoke ? (angle + Math.PI) / (Math.PI * 2) * Math.round(avenue * 200) : r * 31;
    const dash = road && distance < .0014 && Math.max(arc, spoke) > .016 && along % 1 < .48;
    const crossing = arc < .01 && spoke > .014 && spoke < .022 && Math.floor(arc / .002) % 2 === 0;
    const tone = (dash ? 118 : crossing ? 86 : curb ? 70 : road ? 28 : 44) + grain;
    pixels[i] = tone + (dash ? 15 : 0);
    pixels[i+1] = tone + (road ? 1 : 3);
    pixels[i+2] = tone + (dash ? -25 : 6);
    pixels[i+3] = 255;
    relief[i] = (road ? 90 : 124) + grain * 2;
  }
  const map = new T.DataTexture(pixels, size, size);
  map.name = 'City street plan';
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const normalMap = normalFromHeight(relief, size, .008, 'Asphalt aggregate');
  return new T.MeshStandardMaterial({map, normalMap, roughness: .96, metalness: .015,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1});
}
