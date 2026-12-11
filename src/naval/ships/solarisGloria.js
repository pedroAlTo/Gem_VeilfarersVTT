import * as T from 'three';
import { HullBuilder, slab, chamferedBox } from './geometry.js';
import { paint, alloy, glass, lamp } from './materials.js';
import { driveBell } from './engines.js';

// Solaris-Gloria: heavy war destroyer of House Solari, aristocratic naval architecture.
// Ivory and navy hull with gold filigree, an armoured ram prow with a lance, the House
// blazon on the bow, broadside batteries along both flanks, heavy centreline turrets,
// the command cathedral and noble bridge with its spires, an imperial quantum pearl
// core, a fighter hangar, a ventral radiator fin and a high-capacity drive cluster.
// Bow at +X, starboard at +Z, up at +Y.
const ivory = paint(0xd3c5a9), cream = paint(0xb7aa93), navy = paint(0x263344);
const gold = alloy(0xe0b055), brass = alloy(0xb58936), graphite = alloy(0x2b303a), black = alloy(0x11131a);
const bridgeGlass = glass(0x4f8fae);
const window_ = lamp(0xffe2a6), pearl = lamp(0xffe39a), cyan = lamp(0x9fe6ff);

const lerp = (a, b, t) => a + (b - a) * t;
// Cross sections, stern to bow: x, half breadth, half height, centre y.
const HULL = [
  [-2.0,.34,.19,0], [-1.8,.47,.21,0], [-1.0,.5,.22,0], [-.55,.38,.21,0], [-.2,.31,.2,0],
  [.6,.28,.19,0], [1.3,.22,.17,0], [1.75,.15,.14,.01], [2.0,.07,.1,.02], [2.12,.015,.05,.03],
];
function hullAt(x) {
  for (let i=1; i<HULL.length; i++) {
    const a = HULL[i-1], c = HULL[i];
    if (x <= c[0] || i === HULL.length-1) {
      const t = Math.min(1, Math.max(0, (x-a[0])/(c[0]-a[0])));
      return { w: lerp(a[1],c[1],t), h: lerp(a[2],c[2],t), y: lerp(a[3],c[3],t) };
    }
  }
}
const deck = x => { const s = hullAt(x); return s.y + s.h; };
const keel = x => { const s = hullAt(x); return s.y - s.h; };

const disc = (b, finish, at, r, height, rTop = r) => b.add(finish, new T.CylinderGeometry(rTop, r, height, 22).translate(...at));
const ring = (b, finish, at, r, tube) => b.add(finish, new T.TorusGeometry(r, tube, 5, 28).rotateX(Math.PI/2).translate(...at));
const path = (b, finish, points, r, sides = 5) => { for (let i=1; i<points.length; i++) b.strut(finish, points[i-1], points[i], r, sides); };
// A navy inlay in a gold frame on a flat roof or deck at height y, with rows of skylights.
function inlay(b, x0, x1, y, halfWidth, rows = 3) {
  const x = (x0 + x1) / 2, length = x1 - x0;
  b.add(gold, chamferedBox(length, .006, halfWidth*2 + .012).translate(x, y, 0));
  b.add(navy, new T.BoxGeometry(length - .016, .007, halfWidth*2 - .004).translate(x, y + .0015, 0));
  const across = rows > 1 ? Array.from({ length: rows }, (_, i) => -halfWidth*.6 + i*halfWidth*1.2/(rows-1)) : [0];
  for (const z of across) for (let k = x0 + .03; k < x1 - .02; k += .035) b.box(window_, [k, y + .005, z], .018, .002, .016);
}

// Ivory strakes over a navy hull: the elevation's navy belt between ivory armour, an ivory
// centre deck and keel plate, gold filigree along the strakes and the House's windows.
function hull(b) {
  b.loft(navy, HULL);
  // Raised midnight-blue galleries around the cathedral, with gilded gunwales.
  for(const s of [-1,1]){
    const outline=[[-1.87,.24],[-1.5,.42],[-1.19,.56],[-.86,.56],[-.63,.425],[-.38,.338],[.4,.292],[1.23,.231],[1.69,.13],[1.18,.08],[-1.69,.1]];
    const edge=outline.map(([x,z])=>[x,s*z]);
    slab(b,navy,edge,.077,[0,.171,0],[0,0,0],.014);
    path(b,gold,edge.slice(0,9).map(([x,z])=>[x,.208,z]),.009);
    for(const x of [-1.12,-.94]){
      disc(b,brass,[x,.217,s*.469],.068,.022);
      disc(b,navy,[x,.233,s*.469],.054,.018);
      disc(b,cream,[x,.25,s*.469],.035,.021);
    }
    for(let i=0;i<9;i++){
      const x=-.48+i*.171,z=s*(.295-i*.012);
      b.box(gold,[x,.213,z],.086,.008,.026);
      b.box(bridgeGlass,[x,.219,z],.074,.006,.02);
    }
  }
  const body = HULL.slice(1, -2);
  for (const k of [1,-1]) b.loft(ivory, body.map(([x,w,h,y]) => [x, w+.004, h*.24, y+k*h*.64]));
  b.loft(cream, body.map(([x,w,h,y]) => [x, w*.46, .014, y+h]));
  // The forward deck (v2.75): gold rails along its edges, and between the centreline turrets
  // navy inlays in gold frames with rows of skylights, so it is not one blank cream sheet.
  for (const side of [-1,1]) path(b, gold, [-.5,-.2,.2,.6,1.0,1.3,1.55].map(x => { const s = hullAt(x); return [x, s.y+s.h+.016, side*s.w*.46]; }), .0045, 4);
  for (const x of [1.03,.69,.36]) inlay(b, x - .06, x + .06, deck(x) + .016, hullAt(x).w*.36);
  // Gold chevrons along the upper ivory strake, the House's filigree.
  for (const side of [-1,1]) for (let x = -1.45; x < 1.4; x += .24) {
    const s = hullAt(x), y = s.y + s.h*.64, z = side*(s.w + .009);
    for (const k of [-1,1]) b.add(gold, new T.BoxGeometry(.034, .007, .004).rotateZ(k*.5).translate(x + k*.013, y, z));
  }
  b.loft(cream, body.map(([x,w,h,y]) => [x, w*.5, .014, y-h]));
  // Reinforced combat keel in gold along the bow half.
  b.loft(gold, [[-.4,.02,.012,keel(-.4)-.008],[.6,.035,.016,keel(.6)-.01],[1.5,.03,.014,keel(1.5)-.01],[1.95,.01,.008,keel(1.95)-.004]]);
  for (const side of [-1,1]) {
    for (const k of [1,-1]) path(b, gold, body.map(([x,w,h,y]) => [x, y+k*h*.4, side*(w+.006)]), .006, 4);
    // Two rows of lit windows along the navy belt, broken into decks.
    for (let x=-1.6; x<1.55; x+=.048) {
      if (Math.round((x+2)/.048) % 7 === 0) continue;
      const s = hullAt(x);
      for (const up of [.18,-.18]) b.box(window_, [x, s.y+up*s.h, side*(s.w+.003)], .02, .012, .004);
    }
    // Ornate observation galleries: three long dark windows framed in gold.
    for (const x of [.95,.6,.25]) {
      const s = hullAt(x);
      b.box(gold, [x, s.y, side*(s.w+.004)], .3, .075, .006);
      b.box(black, [x, s.y, side*(s.w+.007)], .27, .055, .006);
      for (let i=0; i<4; i++) b.box(cyan, [x-.09+i*.06, s.y, side*(s.w+.0105)], .035, .02, .002);
    }
  }
}

// Armoured ram prow with a lance, the gold armour cap and the House blazon on both cheeks.
function prow(b) {
  const ram = [[1.1,-.12],[1.1,-.21],[1.8,-.23],[2.2,-.27],[2.47,-.33],[2.26,-.18],[2.08,-.04],[1.9,0]];
  slab(b, ivory, ram, .1, [0,0,0], [-Math.PI/2,0,0], .022);
  slab(b, cream, ram.slice(0,4).concat([[1.95,-.05],[1.6,-.02]]), .16, [0,0,0], [-Math.PI/2,0,0], .03);
  // Ivory bow armour, so the blazon stands on a light field.
  b.loft(ivory, [1.42,1.6,1.8,1.98,2.06].map(x => { const s = hullAt(x); return [x, s.w+.007, s.h*.78, s.y]; }));
  for (const side of [-1,1]) {
    path(b, gold, [1.42,1.6,1.8,1.98].map(x => { const s = hullAt(x); return [x, s.y+s.h*.78, side*(s.w*.98+.007)]; }), .006, 4);
    path(b, gold, [[1.1,-.21],[1.8,-.23],[2.2,-.27],[2.47,-.33],[2.26,-.18],[2.08,-.04]].map(([x,y]) => [x, y, side*.052]), .01, 5);
    // Blazon: a navy shield in gold with three gold stars.
    const s = hullAt(1.7), cx = 1.7, cy = s.y - .005, z = side*(s.w + .016);
    const shield = [[-.075,.07],[.075,.07],[.075,-.015],[0,-.085],[-.075,-.015]];
    b.plate(gold, shield.map(([u,v]) => [cx+u*1.25, cy+v*1.2, z-side*.002]), [0,0,side]);
    b.plate(navy, shield.map(([u,v]) => [cx+u, cy+v, z]), [0,0,side]);
    for (const [u,v] of [[-.033,.03],[.033,.03],[0,-.025]]) {
      b.plate(gold, Array.from({ length: 10 }, (_, i) => {
        const a = Math.PI/2 + i*Math.PI/5, r = i % 2 ? .008 : .02;
        return [cx+u+r*Math.cos(a), cy+v+r*Math.sin(a), z+side*.001];
      }), [0,0,side]);
    }
    // Scrollwork: gold lines sweeping back from the blazon.
    path(b, gold, [[1.82,cy+.05,z],[1.95,cy+.02,side*(hullAt(1.95).w+.006)],[2.05,cy-.03,side*(hullAt(2.05).w+.004)]], .005, 4);
  }
  b.loft(gold, [[1.3,.08,.012,deck(1.3)],[1.75,.1,.014,deck(1.75)],[2.05,.04,.01,deck(2.05)]]);
  b.turned(gold, [2.04,.05,0], [[0,.042],[.08,.038],[.12,.024],[.68,0]], 12);
  b.turned(brass, [2.04,.05,0], [[.08,.04],[.095,.046],[.11,.04]], 12);
}

// A turret: ivory barbette with a gold ring, a gun house and barrels along yaw (0 = forward).
function turret(b, [x,y,z], r, yaw, barrels, flip = 1) {
  const dir = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), across = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  disc(b, cream, [x, y+flip*r*.17, z], r*1.12, r*.36, r);
  ring(b, gold, [x, y+flip*r*.33, z], r*1.04, r*.07);
  const place = g => g.rotateY(yaw).translate(x, y+flip*r*.62, z);
  b.add(ivory, place(chamferedBox(r*1.5, r*.55, r*1.25).translate(-r*.12, 0, 0)));
  b.add(gold, place(chamferedBox(r*.12, r*.5, r*1.27).translate(r*.62, 0, 0)));
  // The mantlet the barrels leave through, and a sighting hood on the roof.
  b.add(cream, place(chamferedBox(r*.14, r*.38, r*1.05).translate(r*.72, -flip*r*.02, 0)));
  b.add(cream, place(chamferedBox(r*.4, r*.14, r*.3).translate(-r*.35, flip*r*.33, 0)));
  b.add(bridgeGlass, place(new T.BoxGeometry(r*.02, r*.07, r*.22).translate(-r*.14, flip*r*.34, 0)));
  for (let i=0; i<barrels; i++) {
    const base = new T.Vector3(x, y+flip*r*.6, z).addScaledVector(across, (i-(barrels-1)/2)*r*.4).addScaledVector(dir, r*.6);
    b.strut(graphite, base.toArray(), base.clone().addScaledVector(dir, r*2).toArray(), r*.09, 8);
    b.strut(gold, base.clone().addScaledVector(dir, r*.05).toArray(), base.clone().addScaledVector(dir, r*.3).toArray(), r*.14, 8);
    b.strut(brass, base.clone().addScaledVector(dir, r*1.9).toArray(), base.clone().addScaledVector(dir, r*2.05).toArray(), r*.12, 8);
  }
}

function batteries(b) {
  // Heavy centreline turrets ahead of the cathedral.
  for (const x of [1.2,.86,.52]) turret(b, [x, deck(x)+.012, 0], .1, 0, 3);
  turret(b, [.2, .28, 0], .085, 0, 2);
  for (const side of [-1,1]) {
    const out = -side*Math.PI/2;
    // Broadside batteries on the upper and lower strakes, firing outboard.
    for (const x of [1.42,1.08,.74,.4,.06,-.3]) {
      const s = hullAt(x);
      turret(b, [x, s.y+s.h*.86, side*s.w*.8], .055, out, 2);
      turret(b, [x+.17, s.y-s.h*.86, side*s.w*.8], .048, out, 2, -1);
    }
    for (const x of [-.85,-1.25]) {
      turret(b, [x, deck(x), side*.36], .075, out, 2);
      turret(b, [x, keel(x), side*.36], .06, out, 2, -1);
    }
  }
}

// A pinnacle: stacked drums under a slender spire.
function spire(b, [x,y,z], r, h) {
  disc(b, ivory, [x, y+h*.15, z], r, h*.3, r*.85);
  ring(b, gold, [x, y+h*.3, z], r*.88, r*.12);
  b.add(ivory, new T.ConeGeometry(r*.7, h*.7, 12).translate(x, y+h*.65, z));
  b.strut(gold, [x, y+h*.9, z], [x, y+h*1.12, z], r*.12, 5);
}

// The command cathedral and noble bridge on stepped tiers, and the armoured aft block.
function cathedral(b) {
  b.loft(ivory, [[-1.6,.2,.04,.24],[-1.5,.27,.05,.25],[.2,.26,.05,.25],[.3,.18,.04,.24]]);
  b.loft(cream, [[-1.5,.15,.04,.33],[-1.4,.2,.05,.34],[-.1,.19,.05,.34],[0,.12,.04,.33]]);
  for (const side of [-1,1]) {
    path(b, gold, [[-1.5,.3,side*.271],[.2,.3,side*.261]], .005, 4);
    for (let x=-1.35; x<-.1; x+=.045) b.box(cyan, [x, .345, side*.203], .022, .016, .004);
    // Warm windows along the first tier, broken into bays.
    for (let x=-1.42; x<.15; x+=.04) if (Math.round((x+1.42)/.04) % 6) b.box(window_, [x, .245, side*.272], .018, .012, .004);
    // Orbital missile silos either side of the tiers.
    for (const x of [.1,.02,-.06]) {
      disc(b, black, [x, .302, side*.2], .022, .008);
      ring(b, gold, [x, .306, side*.2], .024, .004);
    }
  }
  // The exposed fronts of the two tiers: framed inlays with skylights instead of bare roof.
  inlay(b, .03, .2, .302, .09, 2);
  inlay(b, -.21, -.03, .392, .085, 2);
  // Gallery windows across the front of each tier, in gold frames.
  for (const [x, y, half] of [[.302,.24,.13],[.002,.33,.09]]) {
    b.add(gold, chamferedBox(.006, .034, half*2+.012).translate(x, y, 0));
    b.add(navy, new T.BoxGeometry(.006, .024, half*2-.004).translate(x+.002, y, 0));
    for (let z = -half + .02; z < half - .01; z += .03) b.box(window_, [x+.0055, y, z], .002, .014, .016);
  }
  // Noble bridge: a drum with a band of blue glass under a gold crown.
  disc(b, ivory, [-.35, .43, 0], .12, .06, .11);
  disc(b, bridgeGlass, [-.35, .475, 0], .113, .03, .108);
  disc(b, gold, [-.35, .497, 0], .11, .014, .09);
  disc(b, ivory, [-.35, .52, 0], .08, .035, .06);
  // The cathedral: stacked drums under the tallest spire, with lesser spires around it.
  const cx = -.75;
  b.loft(cream, [[-1.02,.1,.04,.42],[-.95,.14,.05,.43],[-.5,.13,.05,.43],[-.44,.08,.04,.42]]);
  disc(b, ivory, [cx, .53, 0], .1, .12, .085);
  ring(b, gold, [cx, .59, 0], .088, .008);
  disc(b, cream, [cx, .64, 0], .07, .1, .06);
  disc(b, bridgeGlass, [cx, .655, 0], .063, .025, .063);
  spire(b, [cx, .69, 0], .055, .42);
  // Lancet windows around the drum: tall, narrow and lit.
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, r = .099;
    b.add(window_, new T.BoxGeometry(.006, .055, .016).rotateY(-a).translate(cx + r*Math.cos(a), .53, r*Math.sin(a)));
  }
  // Flying buttresses from the cathedral tier down to the tier below, each with a pinnacle.
  for (const side of [-1,1]) for (const x of [-.94,-.82,-.7,-.58]) {
    b.strut(ivory, [x, .5, side*.13], [x, .405, side*.215], .009, 6);
    b.strut(gold, [x, .508, side*.128], [x, .413, side*.213], .003, 4);
    spire(b, [x, .385, side*.218], .013, .08);
  }
  for (const [x, z, h] of [[-.6,.1,.22],[-.6,-.1,.22],[-.9,.09,.19],[-.9,-.09,.19],[-.52,0,.16],[-1.0,0,.17]]) spire(b, [x, .48, z], .032, h);
  for (const [x, z, h] of [[-.2,.12,.11],[-.2,-.12,.11],[-1.12,.15,.1],[-1.12,-.15,.1]]) spire(b, [x, .39, z], .028, h);
  // Aristocratic armour with gold filigree, behind the cathedral.
  b.loft(ivory, [[-1.52,.14,.05,.42],[-1.44,.17,.1,.46],[-1.16,.16,.11,.47],[-1.06,.1,.07,.44]]);
  for (const side of [-1,1]) {
    b.plate(gold, [[-1.42,.52,side*.172],[-1.18,.52,side*.162],[-1.18,.4,side*.162],[-1.42,.4,side*.172]], [0,0,side]);
    b.plate(navy, [[-1.4,.51,side*.174],[-1.2,.51,side*.164],[-1.2,.41,side*.164],[-1.4,.41,side*.174]], [0,0,side]);
    for (let i=0; i<4; i++) b.box(window_, [-1.37+i*.05, .46, side*.175], .018, .05, .004);
  }
  spire(b, [-1.3, .56, 0], .035, .12);
  for (const side of [-1,1]) path(b, gold, [[-1.44,.565,side*.12],[-1.16,.575,side*.115],[-1.07,.52,side*.075]], .004, 4);
  for (const x of [-1.4,-1.2]) b.box(window_, [x, .582, 0], .05, .004, .05);
}

// Imperial quantum pearl core: a glowing pearl in a gold cradle on the aft deck.
function pearlCore(b) {
  const at = [-1.75, deck(-1.75), 0];
  disc(b, gold, [at[0], at[1]+.015, 0], .12, .03, .1);
  b.add(pearl, new T.SphereGeometry(.085, 22, 14, 0, Math.PI*2, 0, Math.PI/2).translate(at[0], at[1]+.03, 0));
  for (let i=0; i<6; i++) {
    const a = i*Math.PI/3;
    b.strut(gold, [at[0]+.1*Math.cos(a), at[1]+.03, .1*Math.sin(a)], [at[0], at[1]+.13, 0], .005, 4);
  }
  ring(b, gold, [at[0], at[1]+.06, 0], .082, .006);
  // Grand drive doors: gold-framed navy hatches either side of the core.
  for (const side of [-1,1]) for (const x of [-1.55,-1.85]) {
    const y = deck(x) + .016, z = side*.3, c = [[x-.11,y,z-.07],[x+.11,y,z-.07],[x+.11,y,z+.07],[x-.11,y,z+.07]];
    b.plate(navy, c, [0,1,0]);
    path(b, gold, [...c, c[0]].map(p => [p[0], p[1]+.002, p[2]]), .005, 4);
    b.strut(gold, [x, y+.002, z-.07], [x, y+.002, z+.07], .004, 4);
  }
}

// Belly: the fighter hangar, the radiator fin, energy receivers and the ventral bomber batteries.
function ventral(b) {
  const y = keel(-.8) - .012;
  b.box(gold, [-.8, y, 0], .64, .026, .26);
  b.box(black, [-.8, y-.006, 0], .58, .02, .2);
  for (let i=0; i<9; i++) b.box(window_, [-1.05+i*.062, y-.017, 0], .03, .004, .16);
  const fin = [[-1.1,0],[-1.32,-.28],[-1.52,-.36],[-1.62,-.32],[-1.6,0]];
  slab(b, ivory, fin, .05, [0, keel(-1.35)+.03, 0], [-Math.PI/2,0,0]);
  path(b, gold, [[-1.1,0],[-1.32,-.28],[-1.52,-.36],[-1.62,-.32]].map(([x,v]) => [x, keel(-1.35)+.03+v, 0]), .012, 5);
  for (const side of [-1,1]) {
    // Energy receivers and radiators: dark grilles with a gold lattice.
    for (const [x, z] of [[-1.35,.3],[-1.0,.38]]) {
      const yy = keel(x) - .004;
      b.box(black, [x, yy, side*z], .26, .008, .09);
      for (let i=0; i<7; i++) b.strut(gold, [x-.13+i*.04, yy-.005, side*(z-.045)], [x-.09+i*.04, yy-.005, side*(z+.045)], .003, 4);
      for (let i=0; i<7; i++) b.strut(gold, [x-.09+i*.04, yy-.005, side*(z-.045)], [x-.13+i*.04, yy-.005, side*(z+.045)], .003, 4);
    }
    for (const x of [-.15,-.25,-.35]) {
      disc(b, black, [x, keel(x)-.006, side*.16], .02, .01);
      ring(b, gold, [x, keel(x)-.011, side*.16], .022, .004);
    }
  }
}

// High-capacity drive cluster: four great nacelles around a centre drive.
function drives(b) {
  for (const [dy, dz] of [[.15,.27],[.15,-.27],[-.15,.27],[-.15,-.27]]) {
    const at = [-1.95, dy, dz];
    b.turned(cream, at, [[-.4,.11],[-.36,.13],[.2,.135],[.35,.1],[.42,0]], 22);
    b.turned(navy, at, [[-.12,.137],[-.1,.14],[.06,.14],[.08,.137]], 22);
    for (const k of [-.3,-.12,.08]) b.turned(gold, at, [[k-.012,.136],[k,.145],[k+.012,.136]], 22);
    driveBell(b, [-2.42, dy, dz], .11, .2, gold, 0xffc46a, 0xfff1cf);
  }
  b.turned(navy, [-2.0,0,0], [[-.12,.15],[-.08,.17],[.04,.17]], 22);
  driveBell(b, [-2.25, 0, 0], .1, .18, gold, 0xffc46a, 0xfff1cf);
}

export function buildSolarisGloria(materials) {
  const b = new HullBuilder(materials);
  hull(b);
  prow(b);
  batteries(b);
  cathedral(b);
  pearlCore(b);
  ventral(b);
  drives(b);
  const model = b.finish('Solaris-Gloria');
  model.scale.setScalar(.88);
  return model;
}
