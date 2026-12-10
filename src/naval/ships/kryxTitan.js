import * as T from 'three';
import { HullBuilder, chamferedBox, slab } from './geometry.js';
import { paint, alloy, lamp } from './materials.js';
import { driveBell } from './engines.js';

// Kryx-Titán: heavy assault cruiser of the Kryx armoured fleet, heavy military industrial
// architecture. Gunmetal plate streaked with rust and red trim; an armoured assault prow with a
// spinal gun battery in its jaw, heavy kinetic cannon turrets along the spine, stepped composite
// armour, the reinforced command citadel, heavy missile silos, a shielded quantum pearl core on
// each flank, heavy anchoring gear, ventral defence turrets, thermal grilles and six industrial
// drives in tandem (three across, two high). Bow at +X, starboard at +Z, up at +Y.
const gun = paint(0x56514e), dark = paint(0x44474a), plate = paint(0x77706a), rust = paint(0x7d4a32), red = paint(0x723a30);
const hazard = paint(0xc9a03a), steel = alloy(0x4a4d51), black = alloy(0x17181b);
const window_ = lamp(0xff5a36), core = lamp(0xff8a3c), ember = lamp(0xff6a2a), port = lamp(0xffb27a);

const lerp = (a, b, t) => a + (b - a) * t;
// Cross sections of the main hull, stern to bow: x, half breadth, half height, centre y.
const HULL = [
  [-1.62,.34,.28,0], [-1.48,.43,.33,0], [-1.22,.47,.37,.01], [-.5,.47,.37,.01], [-.22,.39,.3,0],
  [.08,.35,.3,0], [.5,.31,.26,0], [1.05,.27,.22,0],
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
// The prow: an upper armour wedge and a longer assault keel below it, the gun slot between them.
const UPPER = [[.9,.29,.08,.13],[1.4,.22,.07,.12],[1.85,.13,.05,.1],[2.3,.02,.016,.08]];
const LOWER = [[.9,.28,.1,-.13],[1.5,.2,.085,-.13],[2.0,.11,.06,-.13],[2.4,.012,.016,-.12]];
const wedgeAt = (list, x) => {
  for (let i=1; i<list.length; i++) if (x <= list[i][0] || i === list.length-1) {
    const a = list[i-1], c = list[i], t = Math.min(1, Math.max(0, (x-a[0])/(c[0]-a[0])));
    return { w: lerp(a[1],c[1],t), h: lerp(a[2],c[2],t), y: lerp(a[3],c[3],t) };
  }
};

const disc = (b, finish, at, r, height, rTop = r, sides = 20) => b.add(finish, new T.CylinderGeometry(rTop, r, height, sides).translate(...at));
const ring = (b, finish, at, r, tube) => b.add(finish, new T.TorusGeometry(r, tube, 5, 26).rotateX(Math.PI/2).translate(...at));
const path = (b, finish, points, r, sides = 5) => { for (let i=1; i<points.length; i++) b.strut(finish, points[i-1], points[i], r, sides); };
// A flat hexagon on a hull side (outward ±Z) or deck (outward +Y).
const hexagon = (r, cx, cy) => Array.from({ length: 6 }, (_, i) => [cx + r*Math.cos(i*Math.PI/3), cy + r*Math.sin(i*Math.PI/3)]);

// The main hull in stepped composite armour: collars of heavier plate with seams between them,
// rust-streaked bands, hexagonal side plates and the braced X panels amidships.
function hull(b) {
  b.loft(gun, HULL);
  // Independent stepped shoulder plates, with a seam and a recessed access strip.
  for(const side of [-1,1]){
    for(const [x,w,z,y] of [[-.923,.51,.451,.325],[-.365,.355,.393,.282],[.224,.47,.328,.255],[.706,.365,.255,.196]]){
      const offset=side*z;
      const shape=[[-.54,.032],[-.31,.115],[.23,.118],[.54,.044],[.38,-.089],[-.41,-.09]];
      for(const [tint,k,lift,height] of [[black,1,0,.117],[plate,.925,.058,.057]]){
        const outline=shape.map(([a,c])=>[a*w*k,c*side*k]);
        slab(b,tint,outline,height,[x,y+lift,offset],[0,0,0],.012);
      }
      b.box(dark,[x,y+.089,offset],w*.45,.009,.083);
      for(let j=-2;j<=2;j++)b.box(steel,[x+w*j*.08,y+.097,offset],.014,.01,.063);
      for(const d of [-1,1])b.box(rust,[x+w*d*.31,y+.087,offset],.021,.009,.076);
    }
  }
  // Armour collars: each a slightly larger shell, alternating plate and dark steel.
  [[-1.42,-1.1],[-1.02,-.62],[-.54,-.26],[-.18,.18],[.26,.62]].forEach(([a, c], i) => {
    const xs = [a, a+.03, c-.03, c];
    b.loft(i % 2 ? dark : plate, xs.map((x, j) => { const s = hullAt(x), grow = j === 0 || j === 3 ? .008 : .018; return [x, s.w+grow, s.h+grow, s.y]; }));
  });
  for (const side of [-1,1]) {
    // Hexagonal armour plates in two rows along the flanks, with their hatch pods.
    for (const x of [-1.25,-.85,-.4,.0,.4]) {
      const s = hullAt(x), z = side*(s.w+.022);
      for (const up of [.42,-.42]) {
        const cy = s.y + up*s.h;
        b.plate(dark, hexagon(.085, x, cy).map(([u,v]) => [u, v, z]), [0,0,side]);
        b.box(rust, [x, cy, z+side*.008], .1, .045, .012);
        b.box(black, [x, cy, z+side*.015], .07, .02, .004);
      }
    }
    // Braced X panels amidships.
    for (const x of [-.12,.1]) {
      const s = hullAt(x), z = side*(s.w+.024);
      b.box(black, [x, s.y, z], .2, .16, .008);
      path(b, steel, [[x-.09,s.y-.07,z+side*.006],[x+.09,s.y+.07,z+side*.006]], .008, 4);
      path(b, steel, [[x-.09,s.y+.07,z+side*.006],[x+.09,s.y-.07,z+side*.006]], .008, 4);
    }
    // Red trim along the lower strake and rust streaks running aft from the plates.
    path(b, red, HULL.slice(1).map(([x,w,h,y]) => [x, y-h*.72, side*(w+.012)]), .008, 4);
    for (const x of [-1.15,-.7,-.3,.3]) { const s = hullAt(x); b.box(rust, [x-.06, s.y+s.h*.1, side*(s.w+.021)], .16, .012, .004); }
    // Tracks on the forward neck.
    for (const up of [.25,-.25]) path(b, steel, [.2,.5,.8,1.0].map(x => { const s = hullAt(x); return [x, s.y+up*s.h, side*(s.w+.01)]; }), .012, 6);
  }
  // Rows of small lit ports along the upper shoulder of each armour collar (v2.75): the scale
  // of a crewed warship, not a solid block.
  for (const [a, c] of [[-1.42,-1.1],[-1.02,-.62],[-.54,-.26],[-.18,.18],[.26,.62]]) {
    for (let x = a + .06; x < c - .04; x += .045) {
      const s = hullAt(x), g = .019;
      for (const side of [-1,1]) b.box(port, [x, s.y + .74*(s.h+g), side*.835*(s.w+g)], .02, .01, .01);
    }
  }
  // Vent blocks and access hatches along the deck, either side of the spine.
  for (const x of [-.2,-.05,.1,.42,.55]) for (const side of [-1,1]) {
    const y = deck(x) + .018;
    b.box(dark, [x, y, side*.22], .08, .02, .06);
    for (let k = 0; k < 3; k++) b.box(black, [x - .024 + k*.024, y + .011, side*.22], .012, .004, .05);
  }
  // Deck spine with hazard stripes before the turrets of the waist.
  b.loft(dark, [[-1.5,.1,.012,deck(-1.5)],[.95,.08,.012,deck(.95)]]);
  for (let i=0; i<8; i++) {
    const x = .82 - i*.035;
    for (const side of [-1,1]) b.box(i % 2 ? black : hazard, [x, deck(x)+.012, side*.18], .03, .008, .08);
  }
}

// Armoured assault prow: the two wedges, their ridges and the spinal gun battery between them.
function prow(b) {
  b.loft(plate, UPPER);
  b.loft(gun, LOWER);
  // Ridges along the top of the wedge and the reinforced assault keel underneath.
  b.loft(dark, UPPER.slice(0,-1).map(([x,w,h,y]) => [x, w*.12, .01, y+h]));
  b.loft(steel, LOWER.map(([x,w,h,y]) => [x, w*.1+.006, .012, y-h]));
  for (const side of [-1,1]) {
    path(b, red, UPPER.map(([x,w,h,y]) => [x, y, side*(w+.006)]), .007, 4);
    path(b, rust, LOWER.slice(0,-1).map(([x,w,h,y]) => [x, y+h*.3, side*(w+.005)]), .006, 4);
    // Armour plates riveted onto the cheeks of the wedge.
    for (const x of [1.15,1.5]) { const s = wedgeAt(LOWER, x); b.box(dark, [x, s.y, side*(s.w+.008)], .24, s.h*1.2, .01); }
  }
  // The gun slot: a dark jaw with the spinal battery of three heavy barrels.
  b.loft(black, [[.9,.2,.05,0],[1.6,.13,.05,0],[2.05,.06,.04,0]]);
  b.box(steel, [1.3, 0, 0], .6, .08, .18);
  for (const z of [-.05,0,.05]) {
    b.strut(steel, [1.55,0,z], [2.5,0,z], .016, 8);
    b.strut(dark, [1.55,0,z], [1.8,0,z], .024, 8);
    b.strut(black, [2.46,0,z], [2.52,0,z], .02, 8);
  }
}

// A heavy kinetic turret: an armoured barbette, a slab-sided gun house and its barrels along yaw.
function turret(b, [x,y,z], r, yaw, barrels, flip = 1) {
  const dir = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), across = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  disc(b, dark, [x, y+flip*r*.15, z], r*1.15, r*.3, r*1.05, 16);
  ring(b, rust, [x, y+flip*r*.3, z], r*1.06, r*.06);
  const house = chamferedBox(r*1.55, r*.6, r*1.3);
  b.add(gun, house.translate(-r*.1, 0, 0).rotateY(yaw).translate(x, y+flip*r*.65, z));
  b.add(plate, chamferedBox(r*.5, r*.16, r*1.1).translate(r*.2, r*.32*flip, 0).rotateY(yaw).translate(x, y+flip*r*.65, z));
  // Sighting periscopes on the roof of the gun house.
  for (const k of [-1,1]) b.add(black, chamferedBox(r*.18, r*.14, r*.16).translate(-r*.45, r*.36*flip, k*r*.38).rotateY(yaw).translate(x, y+flip*r*.65, z));
  for (let i=0; i<barrels; i++) {
    const base = new T.Vector3(x, y+flip*r*.62, z).addScaledVector(across, (i-(barrels-1)/2)*r*.42).addScaledVector(dir, r*.6);
    b.strut(steel, base.toArray(), base.clone().addScaledVector(dir, r*2.1).toArray(), r*.11, 8);
    b.strut(dark, base.toArray(), base.clone().addScaledVector(dir, r*.55).toArray(), r*.17, 8);
    b.strut(black, base.clone().addScaledVector(dir, r*2).toArray(), base.clone().addScaledVector(dir, r*2.15).toArray(), r*.14, 8);
  }
}

function batteries(b) {
  // Heavy kinetic cannon batteries: two on the prow deck, two on the waist.
  for (const x of [1.6,1.15]) { const s = wedgeAt(UPPER, x); turret(b, [x, s.y+s.h, 0], .125, 0, 2); }
  turret(b, [.68, deck(.68)+.012, 0], .11, 0, 2);
  turret(b, [.24, deck(.24)+.016, 0], .11, 0, 2);
  // Lighter turrets on the shoulders either side of the citadel, firing outboard.
  for (const side of [-1,1]) for (const x of [-.35,-1.2]) turret(b, [x, deck(x)-.03, side*.33], .065, -side*Math.PI/2*.6, 2);
}

// The reinforced command citadel: stepped armoured blocks, red-lit command windows, sensor
// masts, a turret on the roof and the heavy missile silos behind it.
function citadel(b) {
  const top = deck(-.8);
  b.loft(dark, [[-1.15,.2,.05,top+.04],[-1.1,.24,.06,top+.05],[-.5,.22,.06,top+.05],[-.4,.15,.05,top+.04]]);
  b.loft(plate, [[-1.0,.13,.05,top+.14],[-.95,.16,.06,top+.15],[-.62,.15,.06,top+.15],[-.56,.1,.05,top+.14]]);
  b.loft(gun, [[-.92,.09,.035,top+.24],[-.88,.11,.04,top+.245],[-.7,.1,.04,top+.245],[-.66,.07,.035,top+.24]]);
  // Command windows: a red band across the front of each tier and down the sides.
  b.box(window_, [-.405, top+.06, 0], .006, .018, .2);
  b.box(window_, [-.565, top+.155, 0], .006, .016, .13);
  for (const side of [-1,1]) for (let x=-.98; x<-.6; x+=.045) b.box(window_, [x, top+.16, side*.162], .022, .012, .004);
  turret(b, [-.78, top+.285, 0], .06, 0, 2);
  // Sensor masts and antennas.
  for (const [x, z, h] of [[-.72,.06,.2],[-.75,-.05,.26],[-.86,0,.16]]) b.strut(steel, [x, top+.28, z], [x, top+.28+h, z], .006, 4);
  b.box(steel, [-.75, top+.47, -.05], .05, .008, .05);
  // Heavy missile silos: four tubes angled forward, in a 2 × 2 block behind the citadel.
  b.box(dark, [-1.28, deck(-1.28)+.03, 0], .2, .06, .22);
  for (const dx of [-.05,.05]) for (const z of [-.055,.055]) {
    const x = -1.28 + dx, y = deck(-1.28) + .06;
    b.strut(gun, [x-.03, y, z], [x+.03, y+.12, z], .03, 10);
    b.strut(black, [x+.028, y+.118, z], [x+.034, y+.13, z], .022, 10);
  }
}

// The shielded quantum pearl core: an armoured drum on each flank, its glowing heart in a port.
function pearlCore(b) {
  for (const side of [-1,1]) {
    const x = -1.32, s = hullAt(x), z = side*(s.w+.02);
    b.add(dark, new T.CylinderGeometry(.12, .13, .05, 8).rotateX(Math.PI/2).translate(x, s.y-.02, z));
    b.add(black, new T.CylinderGeometry(.07, .07, .02, 20).rotateX(Math.PI/2).translate(x, s.y-.02, z+side*.025));
    b.add(core, new T.SphereGeometry(.055, 18, 12).translate(x, s.y-.02, z+side*.02));
    ring(b, ember, [x, s.y-.02, z+side*.03], .075, .006);
    b.add(ember, new T.TorusGeometry(.075, .006, 5, 26).translate(x, s.y-.02, z+side*.034));
    for (let i=0; i<4; i++) {
      const a = Math.PI/4 + i*Math.PI/2;
      b.box(steel, [x+.1*Math.cos(a), s.y-.02+.1*Math.sin(a), z+side*.03], .04, .04, .012);
    }
  }
}

// The belly: heavy anchoring gear, the ventral defence turrets and the thermal grilles.
function ventral(b) {
  for (const side of [-1,1]) {
    // Heavy anchoring gear: a housing and two clamp arms folded under the hull.
    const x = .3, y = keel(x), z = side*.18;
    b.box(dark, [x, y-.03, z], .26, .06, .12);
    for (const dz of [-.035,.035]) {
      path(b, steel, [[x+.1, y-.05, z+dz], [x-.02, y-.11, z+dz], [x-.16, y-.1, z+dz]], .014, 6);
      b.box(gun, [x-.17, y-.1, z+dz], .05, .03, .03);
    }
    b.strut(steel, [x-.12, y-.06, z-.05], [x-.12, y-.06, z+.05], .012, 6);
    // Ventral defence turrets.
    for (const xx of [-.7,-1.0]) turret(b, [xx, keel(xx)+.02, side*.2], .055, -side*Math.PI/2*.5, 2, -1);
    // Thermal grilles: slanted vents with an ember glow behind the slats.
    for (const xx of [-1.3,-.55]) {
      const yy = keel(xx) - .002, zz = side*.3;
      b.box(ember, [xx, yy+.003, zz], .2, .004, .07);
      for (let i=0; i<6; i++) b.box(dark, [xx-.085+i*.034, yy-.006, zz], .014, .014, .08);
    }
  }
  // Belly hatches along the keel.
  for (const x of [-.3,-.05,.55]) b.box(black, [x, keel(x)-.006, 0], .14, .012, .1);
}

// Industrial drives in tandem: six heavy pods, three across and two high, in armoured cowlings.
function drives(b) {
  b.box(dark, [-1.62, 0, 0], .16, .5, .86);
  for (const dy of [.17,-.17]) for (const dz of [-.3,0,.3]) {
    const at = [-1.6, dy, dz];
    b.turned(gun, at, [[-.72,.12],[-.66,.14],[.02,.14],[.08,.11]], 20);
    // Armoured cowling over the front of the pod, with its red panel.
    b.box(plate, [-1.82, dy, dz], .3, .27, .27);
    b.box(red, [-1.82, dy + Math.sign(dy)*.137, dz], .22, .006, .16);
    for (const k of [-1.98,-2.12,-2.22]) b.turned(rust, [k, dy, dz], [[-.01,.141],[0,.147],[.01,.141]], 20);
    driveBell(b, [-2.48, dy, dz], .105, .2, steel, 0xff7a3a, 0xffe2c4);
  }
}

export function buildKryxTitan(materials) {
  const b = new HullBuilder(materials);
  hull(b);
  prow(b);
  batteries(b);
  citadel(b);
  pearlCore(b);
  ventral(b);
  drives(b);
  const model = b.finish('Kryx-Titán');
  model.scale.setScalar(.88);
  return model;
}

