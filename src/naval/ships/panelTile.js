// Service markings and joints in a seamless sheet. Long plates alternate with
// short ones to break up repeating rows, especially on the capital ships.
const rows = [
  [0, 94, 0, [180, 122, 210]],
  [94, 158, 69, [104, 264, 144]],
  [158, 310, 14, [144, 210, 158]],
  [310, 397, 131, [218, 112, 182]],
  [397, 512, 97, [151, 252, 109]],
];
const byte = value => Math.max(0, Math.min(255, value));

export function panelTile(family, pigment, surface) {
  const size = 512;
  const salvage = family === 'salvage';
  for (const [top, bottom, shift, widths] of rows) {
    let left = shift;
    for (const width of widths) {
      const height = bottom - top;
      const key = (top + width) % 13;
      const base = 214 + key * 2.8;
      for (let v = 0; v < height; v++) for (let u = 0; u < width; u++) {
        const x = (left + u) % size, y = top + v;
        const hash = Math.imul(x + 8111 * y, 1597334677);
        const grit = ((hash ^ (hash >>> 13)) & 255) / 255 - .5;
        const cloud = Math.sin(x * .063 + Math.sin(y * .14)) * Math.cos(y * .087 + Math.cos(x * .05));
        const dx = Math.min(u, width - u - 1), dy = Math.min(v, height - v - 1);
        const cut = Math.min(dx, dy, (dx + dy - 11) * .71);
        const rivet = (dx - 10) ** 2 + (dy - 10) ** 2;
        const dirt = Math.max(0, .8 - cut * .09 + grit * .72 + cloud * .4);
        const rub = cut < 6 && grit > .31;
        let tone = base + grit * 15 + cloud * (salvage ? 18 : 6) - dirt * (salvage ? 65 : 38);
        let relief = 148, rough = 169 + 4 * (key % 7), metal = 204, rust = 0;
        if (cut < 1 || rivet < 5) {
          tone = 52; relief = 69; rough = 234;
        } else if (cut < 2.5 || rivet < 8 || rub) {
          tone = 251; relief = 164; rough = 100; metal = 255;
        } else if (key % 3 === 1 && dx > 23 && dy > 16) {
          const inset = Math.min(dx - 23, dy - 16);
          tone -= inset < 2 ? 110 : 16;
          relief -= inset < 2 ? 54 : 13;
          if (dx > 31 && dy > 22 && u < width * .52 && v < 39 && u % 7 < 4) {
            tone = 102; relief = 91; rough = 228;
          }
        } else if (key % 3 === 2 && v > 12 && v < 23 && u > 20 && u < 64) {
          // Faded chevrons and the small barcode next to the inspection hatch.
          if ((u + v) % 10 < 5) {tone = 145; rust = 66; rough = 228;}
        } else if (key % 2 && u > width - 49 && u < width - 17 && v > 13 && v < 24) {
          if (v % 4 < 2 && (u * 7 + v) % 13 > 1) tone = 88;
        } else if (key % 4 === 0 && dx > 17 && dy > 8 && dy < 11) {
          tone = 138; relief = 119;
        }
        if (salvage) rust += Math.max(0, dirt + cloud * .6 - .42) * 55;
        const i = (y * size + x) * 4;
        pigment[i] = byte(tone + rust);
        pigment[i+1] = byte(tone);
        pigment[i+2] = byte(tone - rust * 1.34);
        pigment[i+3] = 255;
        surface[i] = byte(relief + grit * 4);
        surface[i+1] = byte(rough + grit * 29 + dirt * 39 + Math.sin(y * 2) * 5);
        surface[i+2] = metal;
        surface[i+3] = 0;
      }
      left += width;
    }
  }
}
