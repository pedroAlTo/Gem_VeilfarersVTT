import { sweep, vein } from './sculpt.js';
import * as T from 'three';
import { HullBuilder, slab, chamferedBox } from './geometry.js';
import { paint, alloy, glass, lamp } from './materials.js';
import { driveBell } from './engines.js';

// Predator-V: Ailurean fast assault and reconnaissance ship. A low feline hull in
// bronze and gunmetal with copper seams: a sensor prow flanked by serrated claws,
// a dorsal optical stealth matrix, a quantum pearl core, swept blade wings with
// tip pods, vectoring stabilisers over twin drives and a ribbed ventral radiator.
// Bow at +X, starboard at +Z, up at +Y.
// Two tones (v2.75): warm bronze above, a dark smoked belly and inset plates below, so the
// hull, the wings and the nacelles read apart instead of melting into one bronze shape.
const bronze = paint(0x665747), umber = paint(0x433938), dusk = paint(0x34302b), slate = paint(0x3c3e43), iron = paint(0x45474d);
const copper = alloy(0xb98140), gunmetal = alloy(0x2c2e33), steel = alloy(0x88847e), black = alloy(0x141519);
const smoked = glass(0x2e2416), cabin = glass(0x4a2a0c), pearl = glass(0xe4dccb);
const amber = lamp(0xffa53a), ember = lamp(0xff8a24);

const lerp = (a, b, t) => a + (b - a) * t;
// Cross sections, stern to bow: x, half breadth, half height, centre y.
function along(table, x) {
  for (let i=1; i<table.length; i++) {
    const a = table[i-1], c = table[i];
    if (x <= c[0] || i === table.length-1) {
      const t = Math.min(1, Math.max(0, (x-a[0])/(c[0]-a[0])));
      return { w: lerp(a[1],c[1],t), h: lerp(a[2],c[2],t), y: lerp(a[3],c[3],t) };
    }
  }
}
const SPINE = [
  [-1.42,.13,.085,0], [-1.25,.17,.11,.01], [-.9,.19,.13,.02], [-.45,.2,.145,.03], [0,.19,.15,.035],
  [.45,.16,.13,.03], [.85,.13,.105,.02], [1.2,.105,.085,.01], [1.45,.08,.065,0], [1.62,.045,.04,-.01], [1.72,.012,.014,-.015],
];
// The dorsal ridge that carries the stealth matrix and the pearl core.
const COWL = [[-1.0,.04,.02,0], [-.85,.09,.05,0], [-.3,.11,.07,0], [.3,.1,.065,0], [.7,.06,.035,0], [.9,.02,.012,0]];
const spine = x => along(SPINE, x);
const deck = x => { const s = spine(x); return s.y + s.h; };
const keel = x => { const s = spine(x); return s.y - s.h; };
const cowlTop = x => deck(x) - .005 + along(COWL, x).h;

const ball = (b, finish, at, r) => b.add(finish, new T.SphereGeometry(r, 20, 14).translate(...at));
const ring = (b, finish, at, r, tube) => b.add(finish, new T.TorusGeometry(r, tube, 6, 28).rotateX(Math.PI/2).translate(...at));
const path = (b, finish, points, r, sides = 5) => { for (let i=1; i<points.length; i++) b.strut(finish, points[i-1], points[i], r, sides); };

function hull(b) {
  b.loft(bronze, SPINE);
  // The smoked belly: a dark band over the lower third of the hull, and the keel plate.
  b.loft(dusk, SPINE.slice(0,-1).map(([x,w,h,y]) => [x, w+.003, h*.36, y-h*.6]));
  b.loft(umber, SPINE.slice(1,-2).map(([x,w,h,y]) => [x, w*.7, .014, y-h*.94]));
  b.loft(iron, COWL.map(([x,w,h]) => [x, w, h, deck(x)-.005]));
  // Optical stealth matrix: a long smoked teardrop in a copper rim along the ridge.
  const matrix = [[-.6,.02,.008],[-.45,.06,.024],[-.05,.075,.032],[.25,.05,.022],[.38,.015,.006]];
  b.loft(copper, matrix.map(([x,w]) => [x, w+.012, .008, cowlTop(x)-.004]));
  b.loft(smoked, matrix.map(([x,w,h]) => [x, w, h, cowlTop(x)-.004]));
  for (const x of [-.35,-.1,.15]) b.strut(copper, [x, cowlTop(x)+.02, -.07], [x, cowlTop(x)+.02, .07], .0035, 4);
  // Quantum pearl core: a pearl dome in a copper collar with an amber ring.
  const core = [-.82, cowlTop(-.82), 0];
  b.add(copper, new T.CylinderGeometry(.07, .085, .03, 22).translate(core[0], core[1]+.005, 0));
  b.add(pearl, new T.SphereGeometry(.058, 22, 12, 0, Math.PI*2, 0, Math.PI/2).scale(1,.85,1).translate(core[0], core[1]+.018, 0));
  ring(b, amber, [core[0], core[1]+.021, 0], .064, .004);
  // Cockpit pod behind the sensor prow, its canopy framed in copper.
  const canopy = [[.92,.02,.012],[1.02,.056,.042],[1.22,.052,.038],[1.4,.018,.012]];
  b.loft(copper, canopy.map(([x,w]) => [x, w+.01, .008, deck(x)-.012]));
  b.loft(cabin, canopy.map(([x,w,h]) => [x, w, h, deck(x)-.012]));
  for (const x of [1.04, 1.13, 1.22, 1.31]) {
    const c = along(canopy.map(([cx,w,h]) => [cx,w,h,0]), x), y = deck(x)-.012;
    path(b, copper, [[x, y+.004, -c.w-.002], [x, y+c.h*.82, -c.w*.66], [x, y+c.h+.003, 0], [x, y+c.h*.82, c.w*.66], [x, y+.004, c.w+.002]], .0032, 4);
  }
  b.strut(copper, [.96, deck(.96)+.02, 0], [1.38, deck(1.38)+.004, 0], .0032, 4);
  // Venting louvres either side of the pearl core.
  for (const side of [-1,1]) for (let i=0; i<5; i++) {
    const x = -1.12 + i*.045;
    b.box(black, [x, deck(x)+.004, side*.1], .022, .008, .05);
  }
  for (const side of [-1,1]) {
    // Segmented armour strakes along the upper chine, alternating tones with copper edges.
    [[-1.1,-.78],[-.72,-.38],[-.32,.02],[.08,.42],[.48,.8]].forEach(([a, c], i) => {
      const xs = [a, a+.03, c-.04, c];
      b.loft(i % 2 ? iron : umber, xs.map((x, j) => { const sp = spine(x), grow = j === 0 || j === 3 ? .002 : .008;
        return [x, .045, .009+grow, sp.y+sp.h*.83, side*sp.w*.78]; }));
      const sp = spine(c-.02);
      b.box(amber, [c-.02, sp.y+sp.h*.83+.012, side*sp.w*.78], .006, .006, .05);
    });
    // Dorsal intake scoops on the wing roots, beside the cockpit: a dark mouth in a copper lip.
    const intake = [[.22,.02,.018],[.32,.036,.038],[.7,.04,.042],[.84,.038,.04]];
    b.loft(bronze, intake.map(([x,w,h]) => [x, w, h, spine(x).y+.05, side*(spine(x).w+.028)]));
    const mouth = spine(.84);
    b.add(copper, chamferedBox(.012, .09, .085).translate(.846, mouth.y+.05, side*(mouth.w+.028)));
    b.add(black, new T.BoxGeometry(.008, .066, .062).translate(.853, mouth.y+.05, side*(mouth.w+.028)));
    for (let k = 0; k < 3; k++) b.box(gunmetal, [.856, mouth.y+.03+k*.02, side*(mouth.w+.028)], .006, .004, .06);
    // Copper seam along the upper chine and amber running lights on the flank.
    path(b, copper, SPINE.slice(1,-1).map(([x,w,h,y]) => [x, y+h*.48+.002, side*(w+.002)]), .005);
    path(b, copper, SPINE.slice(2,-2).map(([x,w,h,y]) => [x, y-h*.3, side*(w+.002)]), .0035, 4);
    for (const x of [1.28, .98, .6, -.25, -.7]) {
      const s = spine(x);
      b.box(amber, [x, s.y+s.h*.1, side*(s.w+.003)], .07, .012, .006);
    }
    // Sensor prow: an amber eye slit on each cheek.
    const s = spine(1.5);
    b.box(amber, [1.5, s.y+.01, side*(s.w*.82)], .14, .012, .03);
    b.strut(copper, [1.08, deck(1.08)-.012, side*.06], [1.62, deck(1.62)-.008, side*.015], .004, 4);
  }
}

// A serrated claw beside the prow: an outer curve hooking in to the tip, teeth back along the inner edge.
function claw(side) {
  const outer = t => .2 + .045*Math.sin(Math.PI*t) - .13*t**2.4;
  const width = t => .075*(1-t) + .012;
  const points = [];
  for (let i=0; i<=12; i++) { const t = i/12; points.push([.9*t, outer(t)]); }
  for (let i=12; i>=0; i--) {
    const t = i/12*.96;
    points.push([.9*t, outer(t) - width(t)]);
    if (i % 2 === 0 && t > .22 && t < .9) points.push([.9*t - .03, outer(t) - width(t) - .03]);
  }
  return points.map(([u,v]) => [u, side*v]);
}

function prow(b) {
  for (const side of [-1,1]) {
    // Knuckle housing on the cheek that drives each claw.
    b.loft(bronze, [[.9,.02,.025,-.005,side*.13],[1.0,.04,.04,-.01,side*.15],[1.14,.035,.035,-.015,side*.16],[1.2,.015,.018,-.015,side*.16]]);
    ball(b, copper, [1.1, -.016, side*.205], .03);
    slab(b, steel, claw(side), .026, [1.08, -.016, 0], [side*.08, 0, -.07]);
    slab(b, umber, claw(side).slice(0, 7).concat([[.38, side*.17], [.05, side*.15]]), .034, [1.08, -.016, 0], [side*.08, 0, -.07]);
  }
  // Chin blade under the prow, hooked down at the tip.
  const blade = [[0,0],[.35,-.01],[.65,-.04],[.82,-.1],[.86,-.17],[.76,-.11],[.55,-.085],[.25,-.08],[0,-.07]];
  slab(b, steel, blade, .02, [1.1, keel(1.1)+.03, 0], [-Math.PI/2, 0, 0]);
}

// Swept blade wings, drooping a little: base plate, armoured top and a dark belly plate.
const WING = [[.75,.1],[.35,.215],[.04,.302],[-.21,.416],[-.4,.542],[-.5,.62],[-.78,.64],[-.92,.5],[-1.15,.34],[-1.32,.1]];
const WING_TOP = [[.5,.1],[.15,.23],[-.25,.397],[-.55,.56],[-.8,.52],[-1.0,.36],[-1.18,.1]];
const WING_Y = -.01, DROOP = .07;
function wingPoint(x, z, up) {
  return [x, WING_Y + up*Math.cos(DROOP) - Math.abs(z)*Math.sin(DROOP), up*Math.sign(z)*Math.sin(DROOP) + z*Math.cos(DROOP)];
}

// The part of a wing outline between two spans (|z| from lo to hi): a clip of the polygon.
function clipSpan(outline, lo, hi) {
  const cut = (points, inside, edge) => {
    const out = [];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length], a = inside(p), c = inside(q);
      if (a) out.push(p);
      if (a !== c) { const t = (edge - p[1]) / (q[1] - p[1]); out.push([p[0] + (q[0]-p[0])*t, edge]); }
    });
    return out;
  };
  return cut(cut(outline, p => p[1] >= lo, lo), p => p[1] <= hi, hi);
}

function wing(b, side) {
  // Scalloped shoulders joining the forebody to the wing roots.
  const pad=[[-1.25,0,.13,.01],[-.83,.028,.213,.137,.106],[-.59,.056,.241,.15,.115],[-.17,.037,.179,.104,.082],[.28,.04,.145,.066,.059],[.71,.045,.147,.105,.068],[1.16,.025,.092,.032,.031],[1.44,.012,.06,.001]];
  sweep(b,bronze,pad.map(([x,y,z,w,h])=>[x,y,side*z,w,h]),36);
  vein(b,copper,pad.map(([x,y,z,w,h])=>[x,y+(h??w)*.79,side*(z+w*.61)]),.005);
  sweep(b,gunmetal,[[-.99,.092,side*.235,.001],[-.74,.145,side*.245,.051,.011],[-.55,.17,side*.245,.046,.017],[-.422,.144,side*.232,.002]]);
  for(let i=0;i<5;i++)b.strut(iron,[-.76+i*.041,.153+i*.006,side*.205],[-.8+i*.041,.148+i*.006,side*.274],.006);
  const tilt = [side*DROOP, 0, 0], at = [0, WING_Y, 0], mirror = outline => outline.map(([x,z]) => [x, side*z]);
  slab(b, bronze, mirror(WING), .04, at, tilt, .012);
  // The top in three inset panels with seams between them (v2.75), the underside smoked dark.
  for (const [lo, hi, finish] of [[.1,.26,iron],[.28,.42,umber],[.44,.6,iron]]) {
    const piece = clipSpan(WING_TOP, lo, hi);
    if (piece.length > 2) slab(b, finish, mirror(piece), .014, wingPoint(0, 0, .026), tilt, .004);
  }
  slab(b, dusk, mirror(WING_TOP), .014, wingPoint(0, 0, -.026), tilt, .004);
  // Rounded leading edge and copper seams across the top.
  path(b, gunmetal, WING.slice(0,6).map(([x,z]) => wingPoint(x, side*z, 0)), .021, 7);
  for (const [a, c] of [[[.05,.15],[-.48,.52]], [[-.4,.15],[-.76,.5]], [[-.8,.14],[-.96,.38]]]) {
    b.strut(copper, wingPoint(a[0], side*a[1], .034), wingPoint(c[0], side*c[1], .034), .004, 4);
  }
  // Missile and kinetic launch bays: dark hatches on the wing root.
  for (const x of [.08,-.08,-.24,-.4]) {
    b.box(black, wingPoint(x, side*.28, .034), .11, .006, .06);
    b.box(amber, wingPoint(x+.065, side*.28, .034), .01, .007, .04);
  }
  // Stealth intake grilles on the underside.
  b.box(black, wingPoint(-.05, side*.28, -.034), .24, .006, .1);
  for (let i=0; i<6; i++) b.box(copper, wingPoint(-.14+i*.036, side*.28, -.037), .008, .004, .09);
  // Wingtip pod with an amber lamp at its nose.
  const pod = wingPoint(-.64, side*.655, 0);
  b.turned(bronze, pod, [[-.26,0],[-.24,.022],[-.1,.031],[.12,.028],[.24,.012],[.27,0]], 14);
  b.turned(copper, pod, [[-.05,.031],[-.04,.035],[-.03,.031]], 14);
  ball(b, amber, [pod[0]+.255, pod[1], pod[2]], .011);
  slab(b, gunmetal, [[-.2,0],[-.32,.07],[-.27,.075],[-.05,0]], .01, pod, [-Math.PI/2 + side*.2, 0, 0]);
  // High-manoeuvre thruster slung under the trailing edge.
  const thruster = wingPoint(-.98, side*.36, -.05);
  b.turned(gunmetal, thruster, [[-.1,.032],[-.08,.04],[.08,.036],[.13,0]], 14);
  driveBell(b, [thruster[0]-.15, thruster[1], thruster[2]], .032, .07, copper, 0xff9a2e, 0xffe0a8);
  // Folded landing gear: an articulated leg and pad under each wing.
  const hip = wingPoint(-.5, side*.3, -.035), knee = [hip[0]+.05, hip[1]-.04, hip[2]], foot = [hip[0]-.05, hip[1]-.06, hip[2]];
  b.strut(steel, hip, knee, .01, 6);
  b.strut(steel, knee, foot, .009, 6);
  ball(b, gunmetal, knee, .014);
  b.box(gunmetal, foot, .08, .012, .05);
}

// Twin main drives with vectoring stabilisers above them and a small centre drive.
function drives(b) {
  for (const side of [-1,1]) {
    const at = [-1.25, 0, side*.22];
    b.turned(bronze, at, [[-.32,.095],[-.28,.11],[.1,.115],[.25,.09],[.32,.05],[.34,0]], 18);
    for (const k of [-.2,-.12]) b.turned(gunmetal, at, [[k-.012,.112],[k,.118],[k+.012,.112]], 18);
    b.turned(copper, at, [[.02,.116],[.03,.12],[.04,.116]], 18);
    b.turned(dusk, at, [[.1,.116],[.12,.119],[.24,.094],[.26,.088]], 18);
    for (const k of [-.04,.06]) b.turned(black, at, [[k-.004,.114],[k,.117],[k+.004,.114]], 18);
    driveBell(b, [-1.6, 0, side*.22], .09, .15, copper, 0xff9a2e, 0xffe0a8);
    // Coolant energy intake ahead of the nacelle.
    b.box(black, [-.94, .02, side*.32], .06, .05, .03);
    b.box(ember, [-.915, .02, side*.336], .006, .036, .012);
    // Vectoring stabiliser: tall, swept and canted out.
    const fin = [[-.92,0],[-1.2,.22],[-1.38,.42],[-1.48,.43],[-1.46,.3],[-1.42,0]];
    const tilt = [-Math.PI/2 + side*.25, 0, 0], root = [0, .08, side*.22];
    slab(b, bronze, fin, .024, root, tilt, .008);
    slab(b, iron, [[-1.0,.04],[-1.2,.2],[-1.34,.36],[-1.4,.36],[-1.39,.04]], .03, root, tilt, .004);
    const tip = new T.Vector3(-1.38, 0, .42).applyEuler(new T.Euler(...tilt)).add(new T.Vector3(...root));
    b.strut(copper, [-.92, root[1], root[2]], tip.toArray(), .008, 5);
    ball(b, amber, tip.toArray(), .012);
  }
  driveBell(b, [-1.5, .005, 0], .055, .1, copper, 0xff9a2e, 0xffe0a8);
  // Ventral fin under the stern.
  slab(b, dusk, [[-.9,0],[-1.15,-.12],[-1.32,-.26],[-1.42,-.26],[-1.4,-.12],[-1.38,0]], .02, [0, keel(-1.1)+.02, 0], [-Math.PI/2, 0, 0], .007);
}

// Belly: heat-dissipation fins, ventral sensor arrays and the nose gear.
function ventral(b) {
  const y = keel(-.08);
  b.box(gunmetal, [-.08, y-.005, 0], .62, .03, .13);
  for (let i=0; i<11; i++) {
    const x = -.36 + i*.056;
    b.add(i % 2 ? gunmetal : copper, new T.BoxGeometry(.01, .05, .12).rotateZ(.35).translate(x, y-.035, 0));
  }
  for (const side of [-1,1]) {
    const s = keel(.5);
    b.box(black, [.5, s-.002, side*.055], .22, .012, .06);
    for (let i=0; i<5; i++) b.box(amber, [.42+i*.04, s-.009, side*.055], .012, .004, .045);
  }
  const hip = [.75, keel(.75), 0];
  b.strut(steel, hip, [.8, hip[1]-.06, 0], .01, 6);
  b.box(gunmetal, [.8, hip[1]-.065, 0], .05, .012, .06);
}

export function buildPredatorV(materials) {
  const b = new HullBuilder(materials);
  hull(b);
  prow(b);
  for (const side of [-1,1]) wing(b, side);
  drives(b);
  ventral(b);
  const model = b.finish('Predador-V');
  model.scale.setScalar(.9);
  return model;
}
