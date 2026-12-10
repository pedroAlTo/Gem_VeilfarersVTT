import * as T from 'three';
import { HullBuilder } from './geometry.js';
import { paint, alloy, glass, lamp } from './materials.js';
import { driveBell } from './engines.js';

// Aurum-Striker: elite interceptor of House Solari. Ivory hull over navy flanks,
// gold trim and filigree, lance nose with a pulse cannon, twin quantum drives
// with gold vectoring nozzles. Bow at +X, starboard at +Z, up at +Y.
const ivory = paint(0xddcfb4), cream = paint(0xbcae94), navy = paint(0x20324b);
const gold = alloy(0xe2b257), brass = alloy(0xb98a3a), graphite = alloy(0x2a2f3a);
const black = alloy(0x0f1118), canopyGlass = glass(0x3f2d0e);
const ember = lamp(0xff8a2a), beacon = lamp(0xffd9a0), pulse = lamp(0x9ff3ff);

const lerp = (a, b, t) => a + (b - a) * t;

// Fuselage cross-sections, stern to bow: x, half breadth, half height, centre y.
const BODY = [
  [-1.1,.10,.08,.02], [-.85,.16,.115,.03], [-.5,.19,.13,.035], [-.1,.185,.13,.035],
  [.3,.15,.115,.03], [.7,.11,.09,.02], [1.05,.07,.058,.005], [1.45,.034,.03,-.01], [1.72,.01,.01,-.015],
];
function body(x) {
  for (let i=1; i<BODY.length; i++) {
    const a = BODY[i-1], b = BODY[i];
    if (x <= b[0] || i === BODY.length-1) {
      const t = Math.min(1, Math.max(0, (x-a[0])/(b[0]-a[0])));
      return { w: lerp(a[1],b[1],t), h: lerp(a[2],b[2],t), y: lerp(a[3],b[3],t) };
    }
  }
}
const deck = x => { const s = body(x); return s.y + s.h; };

// A flat sunburst laid on a surface: rays, a navy field and a gold boss.
function crest(b, centre, radius, surface, axes = [[1,0,0],[0,0,1]], normal = [0,1,0], lift = .003) {
  const [u, v] = axes.map(a => new T.Vector3(...a));
  const n = new T.Vector3(...normal);
  const point = (r, a, extra) => {
    const p = new T.Vector3(...centre).addScaledVector(u, r*Math.cos(a)).addScaledVector(v, r*Math.sin(a));
    const at = surface ? surface(p) : p;
    return at.addScaledVector(n, lift + extra).toArray();
  };
  const ring = (r, k, extra, rays = 0) => Array.from({ length: k+1 }, (_, i) => {
    const a = 2*Math.PI*i/k;
    return point(rays && i % 2 ? r*rays : r, a, extra);
  });
  b.plate(gold, [point(0,0,0), ...ring(radius, 24, 0, .52)], normal);
  b.plate(navy, [point(0,0,.0012), ...ring(radius*.44, 18, .0012)], normal);
  b.plate(gold, [point(0,0,.0024), ...ring(radius*.25, 14, .0024)], normal);
}

function canopy(b) {
  // x, half width, sill elevation, rise.
  const hoops = [
    [.1,.04,.148,.012], [.18,.074,.145,.048], [.3,.094,.134,.074], [.44,.096,.124,.074],
    [.58,.084,.111,.056], [.7,.06,.098,.032], [.8,.028,.088,.008],
  ];
  b.loft(brass, hoops.map(([x,w,y]) => [x,w+.016,.026,y-.016]));
  const segments = 14, vertices = [], indices = [];
  const point = ([x,w,y,h], i) => {
    const a = (i/segments - .5) * Math.PI;
    return [x, y + h*Math.cos(a), w*Math.sin(a)];
  };
  hoops.forEach((row, j) => {
    for (let i=0; i<=segments; i++) {
      const vertex = vertices.length/3;
      vertices.push(...point(row,i));
      if (i && j) {
        const prev = vertex - segments - 1;
        indices.push(prev-1, prev, vertex, prev-1, vertex, vertex-1);
      }
      // Gold frame hoops at the windscreen, the mid bow and the seat back.
      if (i && (j === 0 || j === 3 || j === hoops.length-1)) b.strut(gold, point(row,i-1), point(row,i), j === 3 ? .004 : .007, 5);
    }
    if (!j) return;
    for (const i of [0, segments]) b.strut(gold, point(hoops[j-1],i), point(row,i), .009);
    b.strut(gold, point(hoops[j-1],segments/2), point(row,segments/2), .0035, 4);
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  b.add(canopyGlass, geometry);
}

function fuselage(b) {
  b.loft(ivory, BODY.map(([x,w,h,y]) => [x,w,h,y]));
  // Navy flanks and belly: the same stations, lower and a touch wider, so the ivory spine stays on top.
  const flank = BODY.slice(0,-1).map(([x,w,h,y]) => [x, w*1.04+.004, h*.85, y-.3*h]);
  b.loft(navy, flank);
  // Gold trim where ivory meets navy, and a gold spine line.
  for (const side of [-1,1]) {
    for (let i=1; i<flank.length; i++) {
      const p = ([x,w,h,y]) => [x, y+h*.48*.85*1.0 + .002, side*(w+.004)];
      const a = flank[i-1], c = flank[i];
      b.strut(gold, p(a), p(c), .0055, 5);
    }
  }
  const spine = x => [x, deck(x)+.002, 0];
  for (const [from, to] of [[-1.02,-.6],[-.6,-.1],[-.1,.08],[.82,1.0],[1.12,1.42]]) b.strut(gold, spine(from), spine(to), .005, 5);
  // Navy dorsal spine behind the cockpit, edged in gold.
  b.loft(navy, [[-.95,.026,.012,deck(-.95)],[-.6,.045,.018,deck(-.6)+.006],[-.1,.05,.02,deck(-.1)+.006],[.06,.034,.016,deck(.06)]]);
  for (const side of [-1,1]) {
    b.strut(gold, [-.95,deck(-.95)+.002,side*.028], [-.6,deck(-.6)+.012,side*.047], .004, 4);
    b.strut(gold, [-.6,deck(-.6)+.012,side*.047], [-.1,deck(-.1)+.012,side*.052], .004, 4);
  }
  // Lance nose: graphite muzzle shroud, pulse cannon and a cyan emitter.
  b.turned(graphite, [0,-.015,0], [[1.66,.016],[1.72,.019],[1.8,.017],[1.82,.013]], 12);
  b.turned(gold, [0,-.015,0], [[1.7,.0195],[1.71,.022],[1.725,.0195]], 12);
  b.turned(black, [0,-.015,0], [[1.82,.011],[1.96,.009],[1.97,.012],[1.99,.012],[1.99,0]], 10);
  b.turned(pulse, [0,-.015,0], [[1.991,.008],[1.995,.0]], 10);
  // Solari crest on the nose deck.
  crest(b, [1.0,0,0], .03, p => p.setY(deck(p.x)), [[1,0,0],[0,0,1]], [0,1,0], .0025);
  canopy(b);
  // A gold chevron ahead of the windscreen.
  for (const side of [-1,1]) b.strut(gold, [.84,deck(.84)+.002,0], [.74,deck(.74)+.002,side*.06], .004, 4);
}

// Under the belly: twin kinetic cannons, thermal vent grilles and landing gear doors.
function ventral(b) {
  for (const side of [-1,1]) {
    const z = side*.085, y = -.092;
    b.loft(graphite, [[-.1,.024,.02,y,z],[.4,.03,.026,y,z],[.62,.022,.018,y,z]]);
    b.turned(graphite, [0,y,z], [[.6,.012],[.98,.011],[.985,.015],[1.02,.015],[1.02,0]], 10);
    b.turned(brass, [0,y,z], [[.66,.014],[.675,.017],[.69,.014]], 10);
    b.turned(black, [0,y,z], [[1.021,.008],[1.022,0]], 10);
    // Vent grilles with gold frames.
    const vx = [-.78,-.42], vz = [side*.04, side*.13];
    const under = x => { const s = body(x); return s.y - .3*s.h - .85*s.h - .003; };
    for (let i=0; i<7; i++) {
      const x = lerp(vx[0]+.03, vx[1]-.03, i/6);
      b.box(black, [x, under(x)-.001, (vz[0]+vz[1])/2], .028, .006, .08);
    }
    const corner = (x, zz) => [x, under(x)-.003, zz];
    b.strut(gold, corner(vx[0],vz[0]), corner(vx[1],vz[0]), .003, 4);
    b.strut(gold, corner(vx[0],vz[1]), corner(vx[1],vz[1]), .003, 4);
    b.strut(gold, corner(vx[0],vz[0]), corner(vx[0],vz[1]), .003, 4);
    b.strut(gold, corner(vx[1],vz[0]), corner(vx[1],vz[1]), .003, 4);
    // Main gear doors under the drives.
    const ny = -.03 - .145 - .002, nz = side*.29;
    for (const [a, c] of [[[-.82,ny,nz-.045],[-.5,ny,nz-.045]],[[-.82,ny,nz+.045],[-.5,ny,nz+.045]],[[-.82,ny,nz-.045],[-.82,ny,nz+.045]],[[-.5,ny,nz-.045],[-.5,ny,nz+.045]]]) b.strut(black, a, c, .0025, 4);
  }
  // Nose gear door.
  const under = x => { const s = body(x); return s.y - .3*s.h - .85*s.h - .003; };
  for (const z of [-.03,.03]) b.strut(black, [.7,under(.7),z], [.95,under(.95),z], .0025, 4);
}

// Wing stations from root to tip: span z, leading x, trailing x, centre y, half thickness.
const WING = [
  [.12,.62,-.98,-.02,.04], [.3,.32,-.97,-.025,.036], [.5,-.02,-.95,-.032,.03],
  [.7,-.36,-.93,-.04,.023], [.88,-.66,-.91,-.047,.016], [1.0,-.84,-.9,-.052,.011],
];
function wingRow(z) {
  for (let i=1; i<WING.length; i++) {
    const a = WING[i-1], b = WING[i];
    if (z <= b[0] || i === WING.length-1) {
      const t = Math.min(1, Math.max(0, (z-a[0])/(b[0]-a[0])));
      return a.map((v,k) => lerp(v,b[k],t));
    }
  }
}

function wing(b, side) {
  const at = (row, chord, level, offset=0) => {
    const [z,front,rear,y,h] = row;
    return [front+(rear-front)*chord, y+h*level+offset, side*z];
  };
  for (const face of [1,-1]) {
    for (let i=1; i<WING.length; i++) {
      const a = WING[i-1], d = WING[i];
      const strip = (finish, start, end, left=1, right=1, offset=0) =>
        b.plate(finish, [at(a,start,face*left,face*offset), at(a,end,face*right,face*offset),
          at(d,end,face*right,face*offset), at(d,start,face*left,face*offset)], [0,face,0]);
      strip(ivory,0,.1,0,1);
      strip(gold,.1,.12,1,1,.001);
      strip(navy,.12,.88);
      strip(gold,.88,.9,1,1,.001);
      strip(cream,.9,.95);
      strip(graphite,.95,1,1,0);
    }
    const end = WING.at(-1);
    b.plate(gold, [at(end,0,0), at(end,.1,face), at(end,.95,face), at(end,1,0)], [0,0,side]);
  }
  // Gold edging along the leading edge and wingtip.
  for (let i=1; i<WING.length; i++) b.strut(gold, at(WING[i-1],0,0), at(WING[i],0,0), .006, 5);
  b.strut(gold, at(WING.at(-1),0,0), at(WING.at(-1),1,0), .006, 5);
  b.strut(beacon, at(WING.at(-1),.25,0,0), at(WING.at(-1),.6,0,0), .008, 5);

  // Filigree on the upper face: a vine along the span with scroll curls, around the crest.
  const surface = (x, z) => { const [,,,y,h] = wingRow(z); return [x, y+h+.0035, side*z]; };
  const chordX = (z, c) => { const [,f,r] = wingRow(z); return f+(r-f)*c; };
  const path = (points, radius = .0032) => {
    for (let i=1; i<points.length; i++) b.strut(gold, surface(...points[i-1]), surface(...points[i]), radius, 4);
  };
  const vine = Array.from({ length: 26 }, (_, i) => {
    const z = lerp(.24, .86, i/25);
    return [chordX(z, .36 + .1*Math.sin(i/25*Math.PI*2.4)), z];
  });
  path(vine, .0038);
  const curl = (x0, z0, radius, start, turn, dir) => path(Array.from({ length: 16 }, (_, i) => {
    const t = i/15, a = start + dir*turn*t, r = radius*(1-.75*t);
    return [x0 + r*Math.cos(a), z0 + r*Math.sin(a)];
  }));
  [[.3,1],[.44,-1],[.58,1],[.72,-1]].forEach(([z, dir], k) => {
    const x = chordX(z, .36 + .1*Math.sin((z-.24)/.62*Math.PI*2.4));
    curl(x - .045, z + dir*.012, .045 - k*.006, dir > 0 ? 0 : Math.PI, Math.PI*2.6, dir);
  });
  // A second, finer line echoing the trailing edge.
  path(Array.from({ length: 12 }, (_, i) => { const z = lerp(.2,.84,i/11); return [chordX(z,.8), z]; }), .0026);
  crest(b, [chordX(.42,.6), 0, side*.42], .065, p => new T.Vector3(...surface(p.x, Math.abs(p.z))), [[1,0,0],[0,0,1]], [0,1,0], .0025);

  // The crest is repeated on the underside, inboard of the pylons.
  const below = (x, z) => { const [,,,y,h] = wingRow(z); return [x, y-h-.001, side*z]; };
  crest(b, [chordX(.32,.62), 0, side*.32], .05, p => new T.Vector3(...below(p.x, Math.abs(p.z))), [[1,0,0],[0,0,1]], [0,-1,0], .0015);

  // Missile pylons underneath.
  for (const [z, length] of [[.5,.34],[.74,.26]]) {
    const [, f, r, y, h] = wingRow(z), x = (f+r)/2 + .05, my = y - h - .065;
    b.box(graphite, [x, y-h-.025, side*z], length*.5, .05, .012);
    b.turned(ivory, [0,my,side*z], [[x-length/2,.0],[x-length/2,.016],[x+length/2-.07,.019],[x+length/2-.02,.012],[x+length/2,0]], 10);
    b.turned(gold, [0,my,side*z], [[x+length/2-.07,.0195],[x+length/2-.065,.0205],[x+length/2-.06,.0195]], 10);
    b.turned(ember, [0,my,side*z], [[x-length/2-.004,.0],[x-length/2-.004,.011],[x-length/2,.011]], 10);
    for (let k=0; k<4; k++) {
      const a = Math.PI/4 + k*Math.PI/2, dy = Math.cos(a), dz = Math.sin(a);
      b.plate(navy, [[x-length/2+.005,my+dy*.016,side*z+dz*.016],[x-length/2+.05,my+dy*.016,side*z+dz*.016],
        [x-length/2+.03,my+dy*.042,side*z+dz*.042],[x-length/2+.005,my+dy*.042,side*z+dz*.042]], [0,-dz,dy]);
    }
  }
}

function fin(b, side) {
  const outline = [[-.42,.1],[-1.0,.1],[-1.2,.47],[-1.04,.49]];
  const pos = ([x,y], depth) => [x, y, side*(.27 + (y-.1)*.32 + depth)];
  const thickness = .011;
  for (const face of [-1,1]) {
    const mark = (finish, points, lift) => b.plate(finish, points.map(p => pos(p,(thickness+lift)*face)), [0,-.3*side,side*face]);
    mark(navy, outline, 0);
    mark(ivory, [[-.42,.1],[-.6,.1],[-1.1,.48],[-1.04,.49]], .001);
    mark(gold, [[-.6,.1],[-.64,.1],[-1.12,.48],[-1.1,.48]], .002);
    mark(gold, [[-1.0,.1],[-1.03,.1],[-1.2,.47],[-1.18,.47]], .002);
  }
  outline.forEach((p, i) => {
    const q = outline[(i+1)%outline.length];
    b.plate(i === 2 ? gold : brass, [pos(p,-thickness),pos(p,thickness),pos(q,thickness),pos(q,-thickness)], [p[1]-q[1],q[0]-p[0],0]);
  });
  b.strut(gold, pos(outline[3],0), pos(outline[0],0), .006, 5);
  b.strut(beacon, pos([-1.08,.487],0), pos([-1.16,.475],0), .006, 5);
}

// Quantum drive nacelle with gold vectoring petals and an orange core.
function nacelle(b, side) {
  const z = .27*side, y = -.03, at = [0,y,z];
  b.loft(navy, [[-1.0,.122,.122],[-.9,.138,.138],[-.6,.145,.145],[-.35,.132,.126],[-.12,.1,.088],[.02,.06,.05]], at);
  // Pearl intake border and a recessed slatted spine on the long nacelle.
  b.loft(brass,[[-.67,.022,.005,.143],[-.39,.068,.011,.123],[-.21,.041,.009,.098],[-.135,.002,.003,.085]],at);
  b.loft(graphite,[[-.62,.02,.005,.148],[-.39,.058,.009,.132],[-.208,.028,.006,.108]],at);
  for(let i=0;i<6;i++)b.box(gold,[-.522+i*.043,.118-i*.005,z],.009,.008,.071);
  b.loft(navy, [[-.86,.146,.146],[-.68,.15,.15]], at);
  b.loft(navy, [[-.6,.135,.04,-.1],[-.3,.12,.035,-.09],[-.12,.09,.025,-.07]], at);
  for (const x of [-.87,-.67]) b.turned(gold, at, [[x-.008,.149],[x,.156],[x+.008,.149]], 20);
  b.turned(gold, at, [[-1.01,.12],[-1.0,.13],[-.985,.13],[-.975,.125]], 20);
  driveBell(b, [-1.17,y,z], .118, .19, gold, 0xff7a1a, 0xffd08a);
  b.turned(ember, at, [[-1.16,.105],[-1.13,.108]], 22);
  // Vectoring petals around the bell.
  const petals = 14;
  for (let i=0; i<petals; i++) {
    const a0 = 2*Math.PI*(i+.08)/petals, a1 = 2*Math.PI*(i+.92)/petals;
    const p = (x, r, a) => [x, y + r*Math.cos(a), z + r*Math.sin(a)];
    b.plate(i % 2 ? brass : gold, [p(-.99,.134,a0), p(-.99,.134,a1), p(-1.19,.12,a1), p(-1.19,.12,a0)],
      [0, Math.cos((a0+a1)/2), Math.sin((a0+a1)/2)]);
  }
  // Side intake ahead of the drive: ivory lip around a dark well.
  const intake = [0,-.01,side*.2];
  b.loft(cream, [[-.3,.03,.05],[-.05,.05,.07],[.12,.048,.066]], intake);
  b.loft(black, [[.12,.04,.056],[.125,.04,.056]], intake);
  for (let i=-2; i<=2; i++) b.box(i ? graphite : brass, [.126,-.01+i*.02,intake[2]], .006,.006,.07);
}

export function buildAurumStriker(materials) {
  const b = new HullBuilder(materials);
  fuselage(b);
  ventral(b);
  for (const side of [-1,1]) {
    wing(b, side);
    nacelle(b, side);
    fin(b, side);
  }
  const model = b.finish('Aurum-Striker');
  model.scale.set(.7,.7,.52);
  return model;
}
