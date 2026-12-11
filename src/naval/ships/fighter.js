import * as T from 'three';
import { HullBuilder } from './geometry.js';
import { paint, alloy, glass, lamp } from './materials.js';
import { driveBell } from './engines.js';

const ceramic = paint(0xfffcf6), pearl = paint(0xdde2e6), red = paint(0xee2331);
const graphite = alloy(0x303542), black = alloy(0x121521), steel = alloy(0x737b88);
const amber = glass(0x301c13), copper = alloy(0xf19b43), ice = lamp(0xa8eaff);

// The cockpit has a separate coaming and a continuous curved glass surface. Sections
// run from the seat back to the windscreen: x, half width, sill elevation, rise.
function canopy(b) {
  const hoops = [
    [.04,.072,.177,.028], [.105,.122,.178,.079], [.23,.166,.173,.116],
    [.39,.17,.161,.13], [.55,.154,.145,.115], [.7,.123,.129,.087],
    [.835,.086,.111,.051], [.936,.055,.092,.016],
  ];
  b.loft(graphite, hoops.map(([x,w,y]) => [x,w+.024,.038,y-.023]));
  const segments = 24, vertices = [], indices = [];
  function point([x,w,y,h], i) {
    const a = (i / segments - .5) * Math.PI;
    return [x, y + h * Math.cos(a), w * Math.sin(a)];
  }
  hoops.forEach((row, j) => {
    for (let i = 0; i <= segments; i++) {
      const vertex = vertices.length / 3;
      vertices.push(...point(row, i));
      if (i && j) {
        const prev = vertex - segments - 1;
        indices.push(prev-1, prev, vertex, prev-1, vertex, vertex-1);
      }
      if (i && j !== 2 && j !== 5) {
        const frame = j === 0 || j === hoops.length-1;
        b.strut(frame ? graphite : copper, point(row,i-1), point(row,i), frame ? .009 : .003, 5);
      }
    }
    if (!j) return;
    for (const i of [0, segments]) b.strut(graphite, point(hoops[j-1],i), point(row,i), .013);
    for (const i of [5, segments-5]) b.strut(copper, point(hoops[j-1],i), point(row,i), .0022, 4);
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  b.add(amber,geometry);
}

// Cross-sections from the root to the dropped wingtip: span, leading and
// trailing edge, elevation, half thickness. Both faces follow the same crank.
const wingSections = [
  [.32,.535,-.554,.011,.066], [.526,.471,-.536,.003,.054],
  [.706,.094,-.45,-.01,.046], [.833,.012,-.393,-.019,.035],
  [.948,-.065,-.48,-.027,.028], [1.08,-.145,-.405,-.04,.023],
  [1.165,-.094,-.356,-.069,.019], [1.231,-.03,-.302,-.098,.012],
];
function wing(b, side) {
  // A chord coordinate of 0 is the leading edge, 1 is the trailing edge.
  const at = (row, chord, level, offset=0) => {
    const [z,front,rear,y,h] = row;
    return [front+(rear-front)*chord,y+h*level+offset,side*z];
  };
  for (const face of [1,-1]) {
    for (let i=1; i<wingSections.length; i++) {
      const a = wingSections[i-1], d = wingSections[i];
      const tip = i > 5;
      const strip = (finish, start, end, left=1, right=1, offset=0) => {
        b.plate(finish,[at(a,start,face*left,face*offset),at(a,end,face*right,face*offset),
          at(d,end,face*right,face*offset),at(d,start,face*left,face*offset)], [0,face,0]);
      };
      strip(tip ? steel : pearl,0,.065,0,1);
      strip(tip ? graphite : ceramic,.065,.79);
      strip(black,.79,.815);
      strip(graphite,.815,1,1,0);
      if (tip) {
        if (i === 7) {
          const light = f => new T.Vector3(...at(a,f,face,.003*face))
            .lerp(new T.Vector3(...at(d,f,face,.003*face)),.72).toArray();
          b.strut(ice,light(.12),light(.45),.006);
        }
      } else {
        strip(red,.10,.246,1,1,.002);
        strip(steel,.735,.744,1,1,.001);
        if (i === 2 || i === 4) {
          const seam = [at(a,.32,face,.002*face),at(a,.52,face,.002*face),at(d,.69,face,.002*face)];
          b.strut(steel,seam[0],seam[1],.002,4);
          b.strut(steel,seam[1],seam[2],.002,4);
        }
        if (i === 3) {
          for (const f of [.39,.49]) {
            const corner = (u,v) => new T.Vector3(...at(a,u,face,.003*face))
              .lerp(new T.Vector3(...at(d,u,face,.003*face)),v).toArray();
            b.plate(graphite,[corner(f,.12),corner(f+.052,.12),corner(f+.165,.82),corner(f+.113,.82)],[0,face,0]);
          }
        }
      }
    }
    const end = wingSections.at(-1);
    b.plate(graphite,[at(end,0,0),at(end,.065,face),at(end,.79,face),at(end,1,0)],[0,0,side]);
  }
}

function fin(b, side) {
  const vs = [[-.51,.028],[-1.03,.018],[-1.50,.518],[-1.265,.555]];
  const pos = ([x,y], depth) => [x,y,side*(.411+y*.108+depth)];
  const thickness = .015;
  b.loft(graphite,[[-1.065,.022,.032,.014],[-.84,.043,.062,.048],[-.535,.05,.068,.045],
    [-.403,.029,.023,.034]],[0,0,.393*side]);
  for (const face of [-1,1]) {
    const mark = (finish, outline, lift) =>
      b.plate(finish,outline.map(p=>pos(p,(thickness+lift)*face)),[0,0,side*face]);
    mark(ceramic,vs,0);
    mark(graphite,[[-.613,.07],[-1.03,.058],[-1.37,.422],[-1.177,.439]],.002);
    mark(red,[[-1.13,.458],[-1.423,.436],vs[2],vs[3]],.003);
    mark(red,[[-.787,.012],[-1.063,.049],[-1.126,.121],[-.862,.107]],.004);
    for (const y of [.20,.26]) {
      const x = -.943-y*.9;
      mark(ceramic,[[x,y],[x+.143,y+.012],[x+.113,y+.036],[x-.028,y+.024]],.004);
    }
  }
  vs.forEach((p,i)=>{
    const q=vs[(i+1)%vs.length];
    b.plate(i===2 ? red : pearl,[pos(p,-thickness),pos(p,thickness),pos(q,thickness),pos(q,-thickness)],
      [p[1]-q[1],q[0]-p[0],0]);
  });
}

function nacelle(b, side) {
  const z = .25*side, at = [0,0,z];
  b.loft(graphite,[[-.87,.141,.138],[-.797,.149,.148],[-.42,.211,.174],[-.2,.234,.153],
    [.21,.202,.125],[.49,.147,.11]],at);
  b.loft(ceramic,[[-.885,.126,.058,.112],[-.69,.159,.093,.112],[-.50,.169,.093,.115],
    [-.35,.115,.066,.10],[-.26,.082,.05,.096]],at);
  b.loft(black,[[-.535,.065,.015,.202],[-.404,.079,.016,.187],[-.32,.067,.012,.167]],at);
  for (let i=0;i<5;i++) b.box(steel,[-.516+i*.039,.219-i*.005,z],.012,.009,.097);
  b.loft(steel,[[-.303,.036,.012,.168],[-.236,.087,.014,.158],[.02,.086,.013,.15],[.158,.069,.01,.132]],at);
  b.loft(graphite,[[-.257,.036,.01,.168],[-.2,.068,.012,.166],[-.018,.052,.01,.155],[.097,.047,.009,.147]],at);
  for (let i=0;i<3;i++) b.box(black,[-.179+i*.04,.178-i*.002,z],.019,.007,.076);
  b.loft(steel,[[-.93,.116,.05,-.107],[-.35,.148,.07,-.111],[.232,.112,.052,-.098]],at);
  b.loft(red,[[-.46,.061,.009,-.176],[-.31,.079,.012,-.179],[.061,.061,.012,-.164]],at);
  b.turned(black,at,[[-1.16,.126],[-1.12,.161],[-.902,.159],[-.834,.129]],18);
  for (const x of [-1.114,-1.006,-.902]) b.turned(steel,at,[[x-.008,.159],[x,.166],[x+.011,.16]],18);
  for (let i=0; i<12; i++) {
    const a = i*Math.PI/6;
    b.strut(graphite,[-1.113,.16*Math.cos(a),z+.16*Math.sin(a)],[-.903,.16*Math.cos(a),z+.16*Math.sin(a)],.009,5);
  }
  driveBell(b,[-1.232,0,z],.145,.197,steel,0x3a9aff,0xb7faff);
  b.turned(black,at,[[-1.217,.151],[-1.174,.155],[-1.121,.16]],22);
  b.turned(lamp(0x409bff),at,[[-1.217,.152],[-1.201,.155]],22);
  for (let i=0; i<24; i++) {
    const a = i*Math.PI/12;
    const petal = (x,r,angle) => [x,r*Math.cos(angle),z+r*Math.sin(angle)];
    b.plate(i%3 ? graphite : steel,[
      petal(-1.21,.154,a),petal(-1.153,.163,a+.03),
      petal(-1.153,.163,a+.245),petal(-1.21,.154,a+.20)
    ],[0,Math.cos(a),Math.sin(a)]);
  }
  b.turned(ice,at,[[-1.151,.16],[-1.139,.163]],22);
  b.turned(lamp(0x70c8ff),at,[[-1.233,.135],[-1.232,.143]],22);

  // A pair of inspection panels over the intake and their flush catches.
  b.loft(graphite,[[-.115,.037,.006,.118],[.095,.071,.009,.165],[.262,.055,.006,.147]],[0,0,side*.388]);
  for(let i=0;i<6;i++) {
    const x=.096+i*.024;
    b.strut(steel,[x,.173-i*.002,side*.35],[x+.014,.173-i*.002,side*.425],.004,5);
  }
  for(const x of [-.815,-.72,-.625]){
    const y=.18+(x+.815)*.17;
    b.strut(graphite,[x,y,side*.348],[x+.024,y+.014,side*.333],.006,5);
  }

  // Polygonal intake rim, dark well and recessed vanes, outside the cockpit.
  const intake = [0,0,.372*side];
  b.loft(pearl,[[-.136,.101,.092,.021],[.111,.157,.141,.022],[.443,.132,.112,.009],[.509,.105,.084]],intake);
  b.loft(black,[[.5,.094,.073],[.514,.093,.071]],intake);
  for (let i=-2;i<=2;i++) b.box(i===2 ? copper : graphite,[.516,i*.023,intake[2]],.008,.008,.143);
  b.strut(lamp(0xff9e43),[-.248,.13,side*.36],[-.218,.146,side*.283],.006);
}

function fuselage(b) {
  b.loft(ceramic,[[-1.06,.027,.048,.006],[-.79,.108,.13,.023],[-.402,.172,.176,.02],
    [-.108,.224,.191,.013],[.285,.241,.179,.003],[.578,.21,.146,-.007],[.93,.163,.122,-.026],
    [1.13,.111,.086,-.054],[1.316,.065,.054,-.078]]);
  b.loft(graphite,[[1.095,.099,.073,-.05],[1.299,.078,.057,-.077],[1.50,.027,.019,-.101]]);
  b.loft(graphite,[[.91,.079,.019,.095],[1.089,.062,.016,.041],[1.299,.04,.011,-.021]]);
  b.loft(graphite,[[-1.014,.018,.019,.06],[-.626,.048,.025,.159],
    [-.335,.073,.025,.196],[.037,.101,.026,.192],[.123,.093,.022,.166]]);
  b.loft(red,[[-.638,.039,.009,.184],[-.335,.051,.01,.223],[.025,.055,.01,.219]]);
  b.plate(pearl,[[-.168,.235,-.034],[-.168,.235,.034],[-.103,.235,0]]);
  b.loft(graphite,[[-1.013,.025,.026,-.033],[-.528,.058,.041,-.13],[.6,.06,.034,-.141],[1.261,.034,.02,-.111]]);
  for (let i=0;i<12;i++) b.box(steel,[-.43+i*.087,-.175,0],.066,.008,.078);
  for (const side of [-1,1]) {
    b.strut(red,[.947,.099,.078*side],[1.256,-.003,.051*side],.009);
    b.strut(ice,[1.117,-.043,.113*side],[1.272,-.065,.081*side],.006);
    const pod=[0,-.027,.233*side];
    b.loft(pearl,[[.308,.066,.084],[.573,.083,.101],[.773,.081,.084],[.829,.071,.068]],pod);
    b.turned(graphite,pod,[[.81,.066],[.852,.062],[.877,.037],[.98,.031],[.997,.024],[1.142,.02],[1.145,0]],10);
    b.turned(copper,pod,[[.938,.032],[.947,.035],[.956,.032]],10);
    b.loft(pearl,[[-.198,.035,.037,.15,side*.153],[.012,.054,.049,.146,side*.178],[.29,.032,.029,.13,side*.207]]);
  }
  canopy(b);
}

export function buildFighter(materials) {
  const b = new HullBuilder(materials);
  fuselage(b);
  for (const side of [-1,1]) {
    wing(b,side);
    nacelle(b,side);
    fin(b,side);
  }
  const model = b.finish('Caza de superioridad espacial');
  model.scale.setScalar(.79);
  return model;
}
