import { scratchPanels } from './panelWear.js';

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
      const base = 209 + key * 3.2;
      const bevel = 4 + key % 6;
      for (let v = 0; v < height; v++) for (let u = 0; u < width; u++) {
        const x = (left + u) % size, y = top + v;
        const hash = Math.imul(x + 8111 * y, 1597334677);
        const grit = ((hash ^ (hash >>> 13)) & 255) / 255 - .5;
        const cloud = Math.sin(u * .063 + Math.sin(v * .14)) * Math.cos(v * .087 + Math.cos(u * .05));
        const dx = Math.min(u, width - u - 1), dy = Math.min(v, height - v - 1);
        const cut = Math.min(dx, dy, (dx + dy - bevel) * .71);
        const rivet = (dx - 10) ** 2 + (dy - 10) ** 2;
        // Dust gathers in the joint and washes aft of the two fasteners.
        const streak=Math.max(0,1-Math.abs(dy-10)/3.5)*Math.max(0,1-(width-u-10)/53);
        const pooling=Math.max(0,1-cut/13)**2;
        const dirt=pooling*(.64+.31*cloud+.42*grit)+streak*(.32+.34*grit)+Math.max(0,1-rivet/70)*.39;
        const abrasion=cloud*.6+.22*Math.sin(.63*u+.29*v)+grit*.84;
        const rub=cut>=2 && cut<9 && abrasion>cut*.076+(salvage?-.13:.09);
        let exposed=0;
        let tone = base + grit * 15 + cloud * (salvage ? 18 : 6) - dirt * (salvage ? 102 : 66);
        let relief = 148, rough = 169 + 4 * (key % 7), metal = 204, rust = 0;
        if (cut < 1 || rivet < 5) {
          tone = 52; relief = 69; rough = 234;
        } else if (cut < 2.5 || rivet < 8 || rub) {
          tone=241; relief=rub?127:162; rough=101; metal=255;
          exposed=rub?201+grit*70:50;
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
        } else if (key % 3 === 0 && u>=20 && u<63 && v>=20 && v<35) {
          // Stencilled caution triangle, two service lines and alignment ticks.
          const h=v-20, px=u-20;
          const edge=Math.min(h,13-h-Math.abs(px-8)*1.8);
          if(edge>=0 && (edge<2.6 || (px===8 && h>3 && h<9))){
            tone=100+grit*42; rust=88; rough=199;
          }else if(px>19 && ((h>=9 && h<12) || (h===6 && px<37) || (h===3 && px%4!==1))){
            tone=79+grit*55; rough=205;
          }
        } else if (key % 4 === 0 && dx > 17 && dy > 8 && dy < 11) {
          tone = 138; relief = 119;
        }
        if (salvage) rust += Math.max(0, dirt + cloud * .6 - .42) * 58;
        const tint=(key%5-2)*3.1+cloud*4;
        rust+=tint+dirt*9;
        const i = (y * size + x) * 4;
        pigment[i] = byte(tone + rust);
        pigment[i+1] = byte(tone);
        pigment[i+2] = byte(tone - rust * 1.34);
        pigment[i+3] = byte(exposed);
        surface[i] = byte(relief + grit * 4);
        surface[i+1] = byte(rough + grit * 32 + dirt * 47 + cloud * 26 + Math.sin(y * 2) * 5);
        surface[i+2] = metal;
        surface[i+3] = 0;
      }
      left += width;
    }
  }
  scratchPanels(pigment,surface,size,salvage);
}
