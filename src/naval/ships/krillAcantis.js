import * as T from 'three';
import { HullBuilder } from './geometry.js';
import { paint, alloy, glass, lamp } from './materials.js';
import { driveBell } from './engines.js';

// Krill-Acantis: Kryllian reconnaissance and assault ship. Synthetic insectoid
// architecture: overlapping alloy shell segments, cutting mandibles, a faceted
// optical array, hydraulic legs, mechanical stabiliser fins and an articulated
// five-nozzle vectoring module. Bow at +X, starboard at +Z, up at +Y.
const armor = paint(0x6c727c), shade = paint(0x4b5059), membrane = paint(0x9a947f);
const joint = alloy(0x23262c), steel = alloy(0x8a919b), frame = alloy(0x2d3137), gold = alloy(0xc9963c);
const visor = glass(0xd08a1c), amber = lamp(0xffb43c), ember = lamp(0xff9a2e);

const ball = (b, finish, at, r) => b.add(finish, new T.SphereGeometry(r, 14, 10).translate(...at));
// A disc whose axis runs port–starboard: the hydraulic joints seen in elevation.
const disc = (b, finish, at, r, depth) => b.add(finish, new T.CylinderGeometry(r, r, depth, 18).rotateX(Math.PI/2).translate(...at));

// A flat part with thickness, drawn as an outline in (along, across) and laid flat
// (across → ±Z), then tilted and placed. The outline may be mirrored freely.
function slab(b, finish, outline, thickness, at, tilt = [0,0,0]) {
  const shape = new T.Shape(outline.map(([u,v]) => new T.Vector2(u,v)));
  const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(Math.PI/2).translate(0, thickness/2, 0);
  geometry.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...tilt)));
  geometry.translate(...at);
  geometry.deleteAttribute('uv');
  b.add(finish, geometry);
}

// A thin two-faced plate between four corners.
function panel(b, finish, corners, thickness = .01) {
  const [a, c, d] = corners.map(p => new T.Vector3(...p));
  const n = c.clone().sub(a).cross(d.clone().sub(a)).normalize();
  for (const s of [1,-1]) {
    b.plate(finish, corners.map(p => new T.Vector3(...p).addScaledVector(n, s*thickness/2).toArray()), n.clone().multiplyScalar(s).toArray());
  }
}

// A serrated claw: outer curve to the tip, teeth back along the inner edge.
function claw(length, width, teeth, side) {
  const outer = Array.from({ length: 9 }, (_, i) => {
    const t = i/8;
    return [length*t, side*(width*(1-t*t*.85) + width*.35*Math.sin(t*Math.PI))];
  });
  const inner = [];
  for (let i=teeth; i>=0; i--) {
    const t = i/teeth*.92;
    inner.push([length*t, side*width*(.05 + .25*t)]);
    if (i) inner.push([length*(t - .46/teeth), side*width*(-.12 + .25*t)]);
  }
  return [...outer, ...inner];
}

// Shell segments, stern to bow inside each run: centre x, half breadth, half height.
const THORAX = [[.1,.19,.155],[.34,.215,.17],[.58,.225,.18],[.82,.215,.175],[1.06,.19,.16]];
const ABDOMEN = [[-1.32,.115,.1],[-1.14,.135,.115],[-.94,.15,.125],[-.72,.165,.135],[-.5,.17,.14]];
const Y = .03;

function segment(b, [x, w, h], length) {
  const r = x - length/2, f = x + length/2;
  b.loft(armor, [[r,w,h,Y],[r+.025,w*1.05,h*1.05,Y],[f-.04,w*.94,h*.9,Y+.005],[f,w*.84,h*.78,Y+.005]]);
  // Dorsal keel plate and a darker belly plate.
  b.loft(shade, [[r+.01,.07,.012,Y+h*1.04],[f-.05,.045,.01,Y+h*.92]]);
  b.loft(shade, [[r+.03,w*.6,.012,Y-h*1.02],[f-.05,w*.5,.01,Y-h*.9]]);
  for (const side of [-1,1]) {
    // Flank skirt: an overlapping plate canted out and down.
    panel(b, armor, [[f-.04,Y+.01,side*w*.93],[r,Y+.015,side*w*1.04],[r-.035,Y-h-.04,side*(w+.1)],[f-.08,Y-h-.02,side*(w+.06)]], .012);
    b.strut(frame, [r,Y+.015,side*w*1.04], [r-.035,Y-h-.04,side*(w+.1)], .006, 5);
    // Amber slit in the seam ahead of the segment.
    b.box(amber, [f+.004, Y-.01, side*w*.84], .012, h*.45, .012);
  }
}

function head(b) {
  b.loft(armor, [[1.16,.18,.15,Y],[1.3,.215,.17,.04],[1.5,.2,.16,.035],[1.66,.16,.13,.02],[1.8,.095,.08,-.005],[1.9,.04,.04,-.03]]);
  b.loft(shade, [[1.2,.12,.03,-.11],[1.6,.12,.025,-.1],[1.82,.06,.02,-.06]]);
  // Faceted amber visor across the brow.
  b.loft(visor, [[1.5,.115,.025,.16],[1.64,.105,.022,.125],[1.76,.07,.018,.075],[1.86,.03,.012,.025]]);
  for (const side of [-1,1]) b.strut(gold, [1.5,.185,side*.11], [1.86,.04,side*.03], .006, 5);
  b.strut(gold, [1.5,.19,0], [1.86,.04,0], .005, 5);
  // Multifaceted optical array: amber domes in dark sockets on each cheek.
  for (const side of [-1,1]) {
    for (const [x,y,z,r] of [[1.56,.0,.19,.045],[1.47,.08,.18,.032],[1.66,.07,.145,.026],[1.47,-.06,.185,.03],[1.64,-.04,.15,.024]]) {
      ball(b, joint, [x,y,side*(z-.008)], r*1.25);
      ball(b, amber, [x,y,side*z], r);
    }
    // Cutting mandibles: a serrated pair below the visor, hooked inward.
    slab(b, steel, claw(.3,.07,6,side), .022, [1.8,-.07,side*.1], [0,-side*.1,-.12]);
    disc(b, joint, [1.8,-.07,side*.1], .035, .05);
    // Sensor antennae sweeping back from the crown.
    for (const k of [0]) {
      const base = [1.2-k*.08,.2,side*(.07+k*.03)], tip = [.36-k*.2,.74-k*.08,side*(.12+k*.05)];
      ball(b, joint, base, .03);
      b.strut(frame, base, tip, .011-k*.002, 6);
      b.strut(steel, base, new T.Vector3(...base).lerp(new T.Vector3(...tip),.2).toArray(), .02, 6);
    }
  }
}

// A hydraulic leg: hip on the flank, knee up and out, foot down, with a claw.
function leg(b, side, hip, knee, foot, grip = false) {
  const at = p => [p[0], p[1], side*p[2]];
  ball(b, joint, at(hip), .04);
  b.strut(shade, at(hip), at(knee), .034, 7);
  b.strut(steel, at(hip), new T.Vector3(...at(hip)).lerp(new T.Vector3(...at(knee)),.55).toArray(), .042, 7);
  disc(b, joint, at(knee), .04, .07);
  b.strut(shade, at(knee), at(foot), .028, 7);
  b.strut(gold, new T.Vector3(...at(knee)).lerp(new T.Vector3(...at(foot)),.3).toArray(),
    new T.Vector3(...at(knee)).lerp(new T.Vector3(...at(foot)),.34).toArray(), .026, 7);
  ball(b, joint, at(foot), .028);
  const d = new T.Vector3(...foot).sub(new T.Vector3(...knee)).normalize();
  const yaw = Math.atan2(-d.z, d.x);
  if (grip) {
    slab(b, steel, claw(.2,.05,4,1), .018, at(foot), [0,side*yaw - .2,-.1]);
    slab(b, steel, claw(.2,.05,4,-1), .018, at(foot), [0,side*yaw + .2,-.1]);
  } else {
    for (const s of [-1,1]) b.strut(steel, at(foot), at([foot[0]+d.x*.09+s*.03, foot[1]-.05, foot[2]+d.z*.09]), .01, 5);
  }
}

function fins(b, side) {
  const root = [-.42,.12,side*.16];
  disc(b, joint, [-.36,.02,side*.19], .085, .06);
  disc(b, steel, [-.36,.02,side*.225], .05, .03);
  ball(b, joint, root, .05);
  for (const [tip, chord, rear] of [[[-1.36,.5,.52],.22,.12],[[-1.18,.3,.66],.18,.1]]) {
    const t = [tip[0], tip[1], side*tip[2]];
    const a = [root[0]+.02, root[1]+.02, root[2]], c = [root[0]-chord, root[1]-.01, root[2]+side*.02];
    const d = [t[0]-rear, t[1]-.02, t[2]];
    panel(b, membrane, [a, c, d, t], .008);
    b.strut(frame, a, t, .012, 6);
    b.strut(frame, c, d, .008, 5);
    b.strut(frame, d, t, .008, 5);
    for (const k of [.3,.55,.8]) {
      const p = new T.Vector3(...a).lerp(new T.Vector3(...t),k), q = new T.Vector3(...c).lerp(new T.Vector3(...d),k);
      b.strut(frame, p.toArray(), q.toArray(), .005, 4);
    }
  }
  // Hydraulic ram from the flank to the fin root.
  b.strut(steel, [-.62,-.02,side*.16], root, .016, 6);
  b.strut(joint, [-.62,-.02,side*.16], [-.5,.05,side*.16], .022, 6);
}

// Ribbed waist between thorax and abdomen, with gold chevrons on top.
function waist(b) {
  b.loft(joint, [[-.4,.11,.1,Y],[-.02,.12,.11,Y]]);
  for (let i=0; i<6; i++) b.turned(i % 2 ? frame : steel, [0,Y,0], [[-.37+i*.06-.012,.115],[-.37+i*.06,.13],[-.37+i*.06+.012,.115]], 12);
  for (const x of [-.12,-.2]) for (const side of [-1,1]) b.strut(gold, [x,Y+.135,0], [x-.05,Y+.13,side*.05], .006, 4);
}

// Belly: synthetic energy conduits, the ventral analysis bay and twin turrets.
function ventral(b) {
  const under = x => Y - (x > -.4 ? .17 : .135) - .012;
  for (const side of [-1,1]) {
    const path = Array.from({ length: 10 }, (_, i) => {
      const x = .5 - i*.11;
      return [x, under(x) + (x < -.02 && x > -.4 ? .045 : 0), side*(.07 + .05*Math.sin(i*.7))];
    });
    for (let i=1; i<path.length; i++) b.strut(gold, path[i-1], path[i], .009, 5);
    for (let i=0; i<6; i++) b.box(amber, [.3-i*.06, under(.3)-.004, side*.025], .03, .006, .02);
    // Twin turrets with gold muzzles.
    const base = [-.72, Y-.15, side*.1];
    b.turned(joint, base, [[-.06,.05],[.0,.055],[.05,.045]], 12);
    for (const k of [-1,1]) {
      const from = [base[0]+k*.03, base[1]-.02, base[2]], to = [base[0]+k*.03+.04, base[1]-.09, base[2]+side*.06];
      b.strut(frame, from, to, .018, 8);
      b.strut(gold, new T.Vector3(...from).lerp(new T.Vector3(...to),.85).toArray(), to, .021, 8);
    }
  }
  // Analysis bay: a recessed frame with a dark sensor panel.
  const y = Y - .165;
  b.box(joint, [-.98, y, 0], .2, .02, .12);
  b.box(amber, [-.98, y-.011, 0], .12, .004, .05);
  for (const z of [-.065,.065]) b.strut(steel, [-1.09,y-.01,z], [-.87,y-.01,z], .006, 4);
}

// Articulated vectoring module: a hub and five nozzle pods on jointed arms.
function propulsion(b) {
  b.loft(joint, [[-1.48,.07,.07,Y],[-1.3,.1,.09,Y]]);
  b.turned(shade, [0,Y,0], [[-1.6,.06],[-1.56,.1],[-1.46,.1],[-1.42,.075]], 14);
  const pods = [[0,0,1],[.2,0,.95],[-.2,0,.95],[0,.2,.95],[0,-.2,.95]];
  for (const [dy, dz] of pods) {
    const outer = dy || dz;
    const elbow = [-1.56, Y+dy*.6, dz*.6], pod = [-1.7, Y+dy, dz];
    if (outer) {
      b.strut(shade, [-1.52,Y+dy*.2,dz*.2], elbow, .03, 7);
      ball(b, joint, elbow, .045);
      b.strut(shade, elbow, [pod[0]+.08,pod[1],pod[2]], .028, 7);
    }
    b.turned(shade, pod, [[-.2,.07],[-.16,.085],[.0,.085],[.08,.06],[.1,.035]], 14);
    b.turned(gold, pod, [[-.12,.086],[-.11,.092],[-.1,.086]], 14);
    for (const k of [-.06,-.02,.02]) b.turned(frame, pod, [[k-.008,.086],[k,.09],[k+.008,.086]], 14);
    driveBell(b, [pod[0]-.32,pod[1],pod[2]], .075, .13, gold, 0xff9a2e, 0xffe0a8);
    b.turned(ember, pod, [[-.31,.065],[-.3,.068]], 16);
  }
}

export function buildKrillAcantis(materials) {
  const b = new HullBuilder(materials);
  head(b);
  THORAX.forEach(s => segment(b, s, .27));
  waist(b);
  ABDOMEN.forEach(s => segment(b, s, .245));
  propulsion(b);
  ventral(b);
  for (const side of [-1,1]) {
    fins(b, side);
    // Front graspers point forward; the rest are folded walking anchors.
    leg(b, side, [1.18,-.06,.17], [1.28,.03,.34], [1.5,-.05,.33], true);
    leg(b, side, [.7,-.08,.2], [.62,.0,.42], [.44,-.2,.46]);
    leg(b, side, [.2,-.08,.18], [.08,.0,.4], [-.12,-.2,.44]);
    leg(b, side, [-.62,-.06,.15], [-.74,.02,.34], [-.96,-.17,.38]);
  }
  const model = b.finish('Krill-Acantis');
  model.scale.setScalar(.92);
  return model;
}
