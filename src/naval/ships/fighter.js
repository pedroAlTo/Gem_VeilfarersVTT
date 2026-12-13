import { wing } from './fighterWing.js';
import { HullBuilder } from './geometry.js';
import { paint, alloy, lamp } from './materials.js';
import { cockpit } from './fighterCockpit.js';
import { driveBell } from './engines.js';

const ceramic = paint(0xfffcf6), pearl = paint(0xdde2e6), red = paint(0xee2331);
const graphite = alloy(0x303542), black = alloy(0x121521), steel = alloy(0x737b88);
const copper = alloy(0xf19b43), ice = lamp(0xa8eaff);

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
    mark(red,[[-1.126,.454],[-1.418,.431],vs[2],vs[3]],.003);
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
    [.18,.202,.125],[.324,.147,.098]],at);
  b.loft(ceramic,[[-.903,.126,.058,.112],[-.866,.137,.073,.112],[-.69,.159,.093,.112],[-.50,.169,.093,.115],
    [-.35,.115,.066,.10],[-.26,.082,.05,.096]],at);
  for (const [x,y,w] of [[-.859,.187,.081],[-.789,.196,.091],[-.626,.208,.101]]){
    b.box(steel,[x,y,z],.006,.005,w*2);
    for(const sign of [-1,1]) b.box(graphite,[x+.018,y+.002,z+sign*w*.82],.009,.004,.012);
  }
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
  // Segmented heat shields and the annular blue iris.
  for(let i=0;i<16;i++){
    const angle=i*Math.PI/8;
    const shell=(x,r,offset)=>[x,r*Math.cos(angle+offset),z+r*Math.sin(angle+offset)];
    b.plate(i%4===0?steel:graphite,[shell(-1.111,.165,.016),shell(-1.019,.168,.026),
      shell(-1.019,.168,.369),shell(-1.111,.165,.36)],[0,Math.cos(angle),Math.sin(angle)]);
    b.plate(i%2?steel:graphite,[shell(-1.211,.069,0),shell(-1.217,.097,.14),
      shell(-1.217,.097,.29),shell(-1.211,.069,.23)],[-1,0,0]);
  }
  b.turned(graphite,at,[[-1.202,.037],[-1.199,.045],[-1.192,.048]],22);
  b.turned(lamp(0x70c8ff),at,[[-1.233,.135],[-1.232,.143]],22);

  intake(b,side);
}

// The upper lip sweeps back towards the wing root. Separate inner and outer
// rings leave a real recess in front of the dark vanes.
function intake(b, side) {
  const shape=[[-.109,.112],[-.074,.146],[.093,.082],[.113,.036],
    [.093,-.064],[.045,-.09],[-.092,-.069],[-.118,-.029]];
  const point=([z,y],x,scale)=>[x-.26*z+.1*y,y*scale,side*(.376+scale*z)];
  const ring=(x,s)=>shape.map(p=>point(p,x,s));
  const wall=(finish,start,end,inner=false)=>{
    for(let i=0;i<shape.length;i++){
      const j=(i+1)%shape.length, p=shape[i], q=shape[j], sign=inner?-1:1;
      b.plate(finish,[start[i],start[j],end[j],end[i]],
        [1,(p[1]+q[1])*sign*30,(p[0]+q[0])*sign*side*30]);
    }
  };
  const lip=ring(.502,1), outer=ring(.487,1.08), throat=ring(.502,.876);
  wall(pearl,ring(.076,1.19),outer);
  wall(ceramic,outer,lip);
  wall(steel,lip,throat);
  wall(graphite,throat,ring(.474,.822),true);
  wall(black,ring(.474,.822),ring(.372,.79),true);
  b.plate(black,ring(.372,.79),[1,0,0]);
  for(let i=0;i<5;i++){
    const y=-.046+.027*i, p=(z,dx,dy)=>point([z,y+dy-z*.14],.458+dx,1);
    const w=i===0?.054:.077;
    b.plate(graphite,[p(-w,0,0),p(w,0,0),p(w,-.039,.014),p(-w,-.039,.014)]);
    b.plate(steel,[p(-w,0,0),p(w,0,0),p(w,0,-.004),p(-w,0,-.004)],[1,0,0]);
  }
  b.strut(lamp(0xffa43e),point([-.041,.094],.478,1),point([.064,.051],.478,1),.004,5);
  // Root fairing, inset panel, and a narrow stripe beside the canopy.
  const pad=(m,outline,h)=>b.plate(m,outline.map(([x,z])=>
    [x,.174-(z-.292)*.38-.086*(x-.15)+h,z*side]));
  pad(graphite,[[.465,.305],[.11,.303],[.028,.393],[.084,.461],[.428,.455]],.002);
  pad(ceramic,[[.452,.309],[.118,.31],[.045,.39],[.093,.452],[.419,.448]],.006);
  pad(steel,[[.279,.31],[.272,.31],[.252,.451],[.258,.451]],.008);
  b.loft(pearl,[[.171,.028,.04,.122],[.348,.047,.039,.127],[.55,.026,.032,.099],[.664,.012,.024,.076]],[0,0,.209*side]);
  b.loft(red,[[.294,.012,.007,.172],[.4,.015,.007,.154],[.534,.003,.004,.126]],
    [0,0,.203*side]);
}

function belly(b) {
  // The keel is broken into recessed bays with a stepped cover at the rear.
  b.loft(graphite,[[-1.02,.024,.026,-.036],[-.534,.057,.04,-.137],
    [.328,.069,.032,-.156],[.744,.044,.026,-.149],[1.26,.034,.02,-.111]]);
  b.loft(black,[[-.26,.051,.011,-.184],[.302,.053,.009,-.187],[.537,.043,.009,-.178]]);
  for(let i=0;i<10;i++){
    const x=-.219+i*.053;
    b.box(i%3===0?steel:graphite,[x,-.197,0],.038,.009,.087);
  }
  b.loft(red,[[-.58,.025,.009,-.163],[-.475,.05,.01,-.18],[-.302,.052,.009,-.181]]);
  for(const side of [-1,1]){
    const z=side*.247;
    b.loft(steel,[[-.902,.108,.036,-.117],[-.757,.139,.043,-.131],[-.492,.143,.044,-.139]], [0,0,z]);
    for(const x of [-.808,-.6]){
      b.box(graphite,[x,-.178,z],.15,.016,.149);
      b.box(steel,[x,-.187,z],.119,.008,.123);
      for(const k of [-1,1]) b.box(black,[x-.034,-.192,z+k*.036],.024,.004,.018);
    }
    b.loft(pearl,[[-.346,.031,.011,-.171],[.146,.053,.014,-.168],[.573,.04,.011,-.142],
      [.967,.019,.011,-.123]],[0,0,.106*side]);
  }
}

function fuselage(b) {
  b.loft(ceramic,[[-1.06,.027,.048,.006],[-.79,.108,.13,.023],[-.402,.172,.176,.02],
    [-.108,.224,.191,.013],[.09,.232,.17,-.003],[.285,.241,.151,-.025],
    [.578,.21,.13,-.023],[.93,.163,.115,-.033],
    [1.13,.111,.086,-.054],[1.316,.065,.054,-.078]]);
  b.loft(graphite,[[1.095,.099,.073,-.05],[1.299,.078,.057,-.077],[1.50,.027,.019,-.101]]);
  b.loft(graphite,[[.91,.079,.019,.095],[1.089,.062,.016,.041],[1.299,.04,.011,-.021]]);
  b.loft(graphite,[[-1.014,.018,.019,.06],[-.626,.048,.025,.159],
    [-.335,.073,.025,.196],[.037,.101,.026,.192],[.123,.093,.022,.166]]);
  b.loft(red,[[-.638,.039,.009,.184],[-.335,.051,.01,.223],[.025,.055,.01,.219]]);
  b.plate(pearl,[[-.168,.235,-.034],[-.168,.235,.034],[-.103,.235,0]]);
  belly(b);
  for (const side of [-1,1]) {
    b.strut(red,[.947,.099,.078*side],[1.256,-.003,.051*side],.009);
    b.strut(ice,[1.117,-.043,.113*side],[1.272,-.065,.081*side],.006);
    const pod=[0,-.027,.233*side];
    b.loft(pearl,[[.308,.066,.084],[.573,.083,.101],[.773,.081,.084],[.829,.071,.068]],pod);
    b.turned(graphite,pod,[[.81,.066],[.852,.062],[.877,.037],[.98,.031],[.997,.024],[1.142,.02],[1.145,0]],10);
    b.turned(copper,pod,[[.938,.032],[.947,.035],[.956,.032]],10);
    b.loft(pearl,[[-.198,.035,.037,.15,side*.153],[.012,.054,.049,.146,side*.178],[.29,.032,.029,.13,side*.207]]);
  }
  cockpit(b);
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
