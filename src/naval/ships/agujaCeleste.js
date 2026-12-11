import { cityRoads } from './cityRoads.js';
import { vein } from './sculpt.js';
import * as T from 'three';
import { HullBuilder, chamferedBox } from './geometry.js';
import { paint, alloy, glass, lamp, clear } from './materials.js';

// Aguja-Celeste: human vertical orbital metropolis. A tall parabolic dome of reinforced glass
// (transparent: the city shows through it) over a multilevel city of towers and skyscrapers
// with the central telemetry needle, gardens, walkways and a monorail; a narrow, compact base
// with filtration and gravity supports, thermal vents, resource tanks and the ventral drive
// core; slender solar wings and concentrated docking piers. Up at +Y; the city deck at DECK.
const white = paint(0xc0ccd6), pale = paint(0x8194a2), grey = paint(0x8e959e), green = paint(0x6f9a6a);
const steel = alloy(0xb8c0ca), dark = alloy(0x3b414a), solar = alloy(0x23406e);
const window_ = lamp(0x89dcfc), warm = lamp(0xffe2a8), cyan = lamp(0x8fe7ff);
const dome = clear(0xcdeeff);

const DECK = -.3, R = .52, H = 1.9; // the dome: radius at the deck and height above it
// The dome's profile, a tall bullet between a paraboloid and an ellipsoid: its radius at a height h.
const domeAt = h => R * Math.sqrt(Math.max(0, 1 - (h / H) ** 1.5));
// The highest a tower standing at radius r may rise, clear of the glass.
const ceiling = r => H * Math.max(0, 1 - (r / R) ** 2) ** (1 / 1.5) - .08;

const disc = (b, finish, y, r, height, rTop = r, sides = 32) => b.add(finish, new T.CylinderGeometry(rTop, r, height, sides).translate(0, y, 0));
const ring = (b, finish, y, r, tube, sides = 48) => b.add(finish, new T.TorusGeometry(r, tube, 6, sides).rotateX(Math.PI/2).translate(0, y, 0));
const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
// A fixed scatter of towers, so every miniature of the station is the same city.
function seeded(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); }

// Recessed windows are emissive texels, not a separate mesh per floor.
const basalt=glass(0x15213c), midnight=glass(0x243853);
function tower(b, x, z, w, h, rnd) {
  const round = rnd() < .3;
  const shaft = round ? new T.CylinderGeometry(w*.55, w*.6, h, 16) : chamferedBox(w, h, w*(.75 + rnd()*.4));
  b.add(rnd() < .75 ? basalt : midnight, shaft.translate(x, DECK + h/2, z));
  if(h>.65)b.add(rnd()>.5?warm:cyan,new T.CylinderGeometry(w*.44,w*.44,.005,12).translate(x,DECK+h,z));
  if (h > .45) {
    const cap=rnd()>.5?warm:cyan;
    for(const side of [-1,1]){
      const dx=x+side*w*.53;
      b.strut(cap,[dx,DECK+h*.62,z],[dx,DECK+h,z],.0018,4);
    }
    b.add(dark,new T.CylinderGeometry(.003,w*.42,.067,8).translate(x,DECK+h+.1,z));
    b.box(dark, [x, DECK + h + .04, z], w*.65, .08, w*.55);
    if (rnd() < .6) b.strut(steel, [x, DECK + h + .08, z], [x, DECK + h + .08 + .05 + rnd()*.12, z], .006, 4);
  }
}

// The city: the telemetry needle at the centre, rings of towers falling away towards the glass,
// garden terraces, sky bridges and the monorail loop.
function city(b) {
  const rnd = seeded(7);
  // The cathedral crown is visible above the staggered skyline from every side.
  disc(b,midnight,DECK+.7,.119,1.4,.071,8);
  disc(b,basalt,DECK+1.43,.071,.18,.009,8);
  b.strut(steel,[0,DECK+1.5,0],[0,DECK+1.781,0],.004,6);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const arc=[[.116,.41],[.089,1.04],[.079,1.36],[.064,1.42],[.008,1.53]];
    vein(b,cyan,arc.map(([r,y])=>[r*Math.cos(a),DECK+y,r*Math.sin(a)]),.006);
  }
  for(const y of [.82,1.04,1.13])ring(b,cyan,DECK+y,.101-y*.01,.004);
  for(let i=0;i<38;i++){
    const a=i*Math.PI/19,[x,z]=polar(.46,a);
    const h=.12+.09*(.5+.5*Math.sin(i*9));
    b.add(basalt,new T.BoxGeometry(.061,h,.072).rotateY(-a).translate(x,DECK+h*.5,z));
    b.add(i%4?warm:cyan,new T.BoxGeometry(.061,.003,.055).rotateY(-a).translate(x,DECK+h,z));
  }
  const spots = [];
  for (const [r, count, size] of [[.13, 6, .07], [.24, 9, .065], [.34, 12, .055], [.43, 14, .045]]) {
    for (let i = 0; i < count; i++) {
      const a = (i + rnd()*.5) / count * Math.PI * 2, rr = r + (rnd() - .5) * .04;
      const [x, z] = polar(rr, a), top = ceiling(rr + size*.6);
      const h = Math.max(.08, top * (.35 + rnd()*.43));
      tower(b, x, z, size * (.8 + rnd()*.4), h, rnd);
      spots.push([x, z, h]);
    }
  }
  // Garden terraces on the shoulders of the towers.
  for (let i = 0; i < spots.length; i += 3) {
    const [x, z, h] = spots[i];
    b.add(green, new T.CylinderGeometry(.04, .045, .02, 10).translate(x * 1.06, DECK + h * .55, z * 1.06));
  }
  // Sky bridges between neighbours and to the needle.
  for (let i = 0; i < 9; i++) {
    const [x, z, h] = spots[i + 6], y = DECK + Math.min(h, .5) * .7;
    b.strut(steel, [x, y, z], [x * .2, y, z * .2], .007, 4);
  }
  // Monorail loop and the city's ground ring with its avenues.
  ring(b, steel, DECK + .2, .3, .008);
  ring(b, cyan, DECK + .2, .3, .003);
  disc(b, dark, DECK + .01, R - .01, .02);
}

// The dome: the clear parabola and its faint ribs of reinforced frame.
function glassDome(b) {
  const points = [];
  // Denser near the top, so the crown is round and not a cone.
  for (let i = 0; i <= 32; i++) { const h = H * (1 - (1 - i / 32) ** 2); points.push(new T.Vector2(domeAt(h) + .002, DECK + h)); }
  b.add(dome, new T.LatheGeometry(points, 48));
  for (const h of [.45, 1.05, 1.55]) ring(b, dark, DECK + h, domeAt(h), .0015);
  const rib = (a, h) => { const r = domeAt(h) + .003; return [r*Math.cos(a), DECK + h, r*Math.sin(a)]; };
  const at = i => H * (1 - (1 - i / 16) ** 2);
  for (let k = 0; k < 8; k++) for (let i = 1; i <= 16; i++) b.strut(k%2?steel:cyan, rib(k*Math.PI/4, at(i-1)), rib(k*Math.PI/4, at(i)), .0016, 3);
  ring(b, steel, DECK + .015, R + .01, .02);
}

// The platform under the dome and the narrow, compact base beneath it.
function base(b) {
  // Concentric transit decks and four segmented docking aprons read from overhead.
  disc(b,dark,DECK+.007,.617,.022);
  for(const radius of [.558,.609,.657])ring(b,steel,DECK+.023,radius,.007);
  for(let k=0;k<32;k++){
    const a=k*Math.PI/16, [x,z]=polar(.586,a);
    b.add(k%4===0?white:pale,chamferedBox(.043,.027,.099).rotateY(-a).translate(x,DECK+.027,z));
    const [u,v]=polar(.628,a);
    b.add(k%4===0?warm:cyan,new T.BoxGeometry(.012,.009,.056).rotateY(-a).translate(u,DECK+.024,v));
  }
  disc(b, white, DECK - .04, .66, .08, .62);
  ring(b, pale, DECK - .04, .69, .035);
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2, [x, z] = polar(.715, a);
    b.add(window_, new T.BoxGeometry(.012, .018, .03).rotateY(-a).translate(x, DECK - .04, z));
  }
  disc(b, grey, DECK - .12, .55, .08, .64);
  // Filtration and gravity supports: struts from the platform down to the hub.
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8, [x0, z0] = polar(.55, a), [x1, z1] = polar(.26, a);
    b.strut(steel, [x0, DECK - .15, z0], [x1, DECK - .5, z1], .018, 6);
  }
  disc(b, white, DECK - .3, .38, .3, .5);
  disc(b, pale, DECK - .52, .3, .16, .37);
  // Thermal vents around the hub and the compact resource tanks.
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, [x, z] = polar(.34, a);
    b.add(dark, chamferedBox(.02, .1, .07).rotateY(-a).translate(x, DECK - .5, z));
  }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + Math.PI / 6, [x, z] = polar(.33, a);
    b.add(grey, new T.SphereGeometry(.06, 24, 16).translate(x, DECK - .66, z));
    b.add(steel, new T.TorusGeometry(.061, .006, 6, 24).rotateX(Math.PI/2).translate(x, DECK - .66, z));
  }
  disc(b, white, DECK - .72, .2, .24, .3);
  disc(b, grey, DECK - .9, .14, .14, .2);
  // Ventral drive core: a glowing ring and nozzle at the very bottom.
  disc(b, dark, DECK - 1.02, .1, .1, .14);
  ring(b, cyan, DECK - 1.07, .09, .012);
  b.add(cyan, new T.CylinderGeometry(.06, .06, .01, 18).translate(0, DECK - 1.075, 0));
  // Concentrated docking piers: slender blades reaching down from the hub.
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, [x, z] = polar(.17, a), [x1, z1] = polar(.12, a);
    b.add(pale, chamferedBox(.05, .42, .018).rotateY(-a).translate(x, DECK - .98, z));
    b.strut(steel, [x1, DECK - 1.18, z1], [x1, DECK - 1.32, z1], .008, 4);
    b.box(warm, [x1, DECK - 1.2, z1], .015, .015, .015);
  }
}

// Slender solar collection wings at the four quarters of the platform, on masts with docking spars.
// Each wing (v2.75) is two thin arrays of dark cells in a light frame, tilted to the sun about the
// radial spar, so they read as panels both from above and from the side.
const TILT = .7;
function array(b, mast, a, up) {
  const place = g => b.add(g.finish, g.geometry.translate(...g.at).rotateX(TILT).rotateY(-a).translate(mast[0], mast[1] + up, mast[2]));
  const L = .24, Hh = .26, x0 = .03;
  place({ finish: solar, geometry: new T.BoxGeometry(L, Hh, .006), at: [x0 + L/2, 0, 0] });
  for (const y of [-Hh/2, Hh/2]) place({ finish: steel, geometry: new T.BoxGeometry(L + .012, .01, .012), at: [x0 + L/2, y, 0] });
  for (const x of [x0, x0 + L]) place({ finish: steel, geometry: new T.BoxGeometry(.01, Hh, .012), at: [x, 0, 0] });
  for (let k = 1; k < 4; k++) place({ finish: steel, geometry: new T.BoxGeometry(.003, Hh, .009), at: [x0 + L*k/4, 0, 0] });
  place({ finish: steel, geometry: new T.BoxGeometry(L, .003, .009), at: [x0 + L/2, 0, 0] });
  // The hinge on the mast.
  place({ finish: dark, geometry: new T.CylinderGeometry(.012, .012, .05, 10).rotateZ(Math.PI/2), at: [x0 - .01, 0, 0] });
}
function wings(b) {
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, dir = new T.Vector3(Math.cos(a), 0, Math.sin(a));
    const at = r => dir.clone().multiplyScalar(r).add(new T.Vector3(0, DECK - .06, 0)).toArray();
    b.strut(steel, at(.68), at(.86), .02, 8);
    const mast = at(.9);
    b.strut(steel, [mast[0], mast[1] - .34, mast[2]], [mast[0], mast[1] + .3, mast[2]], .012, 8);
    b.add(dark, new T.CylinderGeometry(.022, .022, .05, 12).translate(...mast));
    for (const up of [.15, -.17]) array(b, mast, a, up);
    b.box(warm, [mast[0], mast[1] + .31, mast[2]], .016, .016, .016);
  }
}

export function buildAgujaCeleste(materials) {
  const b = new HullBuilder(materials);
  city(b);
  base(b);
  wings(b);
  glassDome(b);
  const model = b.finish('Aguja-Celeste');
  const roadRadius = R - .01;
  const surface = cityRoads(roadRadius);
  const ground = new T.Mesh(new T.CircleGeometry(roadRadius, 96).rotateX(-Math.PI/2), surface);
  ground.name = 'Calzada urbana';
  ground.position.y = DECK + .021;
  model.add(ground);
  model.scale.setScalar(.95);
  return {model, dispose() {
    surface.map.dispose();
    surface.normalMap.dispose();
    surface.dispose();
  }};
}
