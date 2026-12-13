import { HullBuilder } from './geometry.js';
import { paint, alloy, glass, lamp } from './materials.js';
import { driveBell } from './engines.js';

const pearl = paint(0xe4d7bc), bone = paint(0xf1e7cf), violet = paint(0x51426c);
const cargoPaint = [paint(0x615169), paint(0x735a75), paint(0x837283)];
const iron = alloy(0x414652), shadow = alloy(0x252936), steel = alloy(0x899598);
const bronze = alloy(0xb5874e), gold = paint(0xe5b463), canopy = glass(0x164557);
const cyan = lamp(0x79dfec), warm = lamp(0xffcc82);
const shell = [[-.26,.114,.138],[-.20,.168,.191],[.18,.168,.191],[.255,.112,.142]];

function cargoBay(b, x, side, index) {
  const z = side*.438, y = -.052;
  b.loft(cargoPaint[index],shell,[x,y,z],true);
  for (const shift of [-.167,.156]) {
    b.loft(shadow,[[-.03,.169,.193],[.03,.169,.193]],[x+shift,y,z]);
    b.loft(bronze,[[-.014,.174,.197],[.014,.174,.197]],[x+shift,y,z]);
    b.box(steel,[x+shift,y-.014,z+side*.175],.045,.050,.016);
  }
  const outer = z+side*.169;
  b.box(shadow,[x,y,outer],.206,.132,.012);
  b.box(cargoPaint[index],[x+.007,y+.005,outer+side*.008],.172,.103,.013);
  b.box(bronze,[x-.045,y-.024,outer+side*.018],.058,.012,.010);
  b.box(iron,[x,y+.194,z],.164,.012,.12);
  for (let i=0;i<5;i++) b.box(i<=index ? bone : steel,[x-.064+i*.032,y+.202,z],.014,.009,.105);
  // Locking rails, two grab handles and recessed service panels on the outward hatch.
  b.strut(steel,[x-.109,y-.065,outer+side*.019],[x+.113,y-.065,outer+side*.019],.010,6);
  for(const a of [-.082,.082]) {
    b.box(iron,[x+a,y+.031,outer+side*.019],.024,.034,.012);
    b.box(steel,[x+a,y+.034,outer+side*.026],.009,.020,.008);
  }
  if(index===1) {
    for(let i=0;i<5;i++) b.box(iron,[x-.061+i*.030,y,outer+side*.018],.013,.030,.006);
  } else {
    b.box(shadow,[x+.024,y+.100,outer-side*.018],.102,.020,.018);
    b.box(gold,[x+.031,y+.104,outer-side*.009],.065,.008,.006);
  }
  // The crane lugs bridge the inset lid and its edge rather than floating over the cargo.
  for(const a of [-.10,.10]) b.strut(steel,[x+a,y+.180,z+side*.095],[x+a,y+.117,z+side*.156],.010,6);
}

function engineShoulder(b, side) {
  const p = [0,0,side*.305];
  b.loft(iron,[[-1.40,.205,.199],[-1.20,.222,.220],[-.86,.192,.202],[-.68,.157,.155]],p,true);
  b.loft(pearl,[[-1.25,.213,.207,.018],[-1.10,.244,.236,.018],[-.89,.219,.224,.016],[-.76,.173,.174,.015]],p,true);
  b.loft(violet,[[-1.22,.115,.021,.227],[-1.08,.151,.041,.248],[-.89,.138,.033,.252],[-.81,.086,.017,.225]],p);
  for (const x of [-1.29,-1.22]) {
    b.loft(bronze,[[x-.012,.226,.222],[x+.012,.235,.238]],p);
  }
  driveBell(b,[-1.60,-.025,side*.313],.191,.35,bronze,0x21aeca,0xdcffff);
  for(let i=0;i<4;i++) {
    const x=-1.53+i*.052;
    b.turned(i===1?bronze:iron,[x,-.025,side*.313],[[0,.194],[.007,.210],[.026,.210],[.032,.192]],22);
  }
  // Armour cheeks flank the exposed engine core. The recess is framed by paired coolant lines.
  const s=side;
  b.loft(violet,[[-1.26,.031,.066],[-1.12,.047,.087],[-.90,.038,.073],[-.83,.012,.041]], [0,-.031,s*.514]);
  for(const dy of [-.070,-.030]) {
    b.strut(steel,[-1.24,dy,s*.550],[-1.12,dy+.025,s*.564],.010,6);
    b.strut(steel,[-1.12,dy+.025,s*.564],[-.90,dy+.025,s*.551],.010,6);
  }
  // Radiator louvres sit between the plated shoulder and the cargo cradles.
  for(let i=0;i<5;i++) {
    const x=-1.13+i*.066;
    b.box(shadow,[x,.292,side*.300],.040,.014,.171);
    b.box(steel,[x+.018,.299,side*.300],.009,.010,.161);
  }
}

function commandDeck(b) {
  const p=[0,0,-.064];
  b.loft(iron,[[-.31,.179,.060,.274],[-.20,.217,.084,.301],[.37,.190,.087,.310],[.55,.135,.056,.288]],p,true);
  b.loft(pearl,[[-.23,.158,.085,.355],[-.12,.187,.100,.379],[.31,.181,.096,.379],[.51,.110,.065,.339]],p,true);
  b.loft(canopy,[[-.12,.170,.040,.445],[.02,.184,.048,.457],[.26,.183,.048,.455],[.443,.114,.033,.400]],p);
  b.loft(bone,[[-.11,.139,.015,.492],[.02,.165,.020,.503],[.24,.161,.019,.502],[.359,.124,.013,.468]],p);
  for(const side of [-1,1]) {
    for(let i=0;i<4;i++) {
      b.box(cyan,[-.031+i*.068,.454,side*.184-.064],.047,.019,.006);
    }
  }
  b.plate(cyan,[[.280,.457,-.228],[.394,.418,-.177],[.405,.409,-.161],[.297,.444,-.220]],[1,1,-1]);
  b.strut(iron,[-.15,.456,-.138],[-.19,.676,-.122],.010);
  b.strut(steel,[-.19,.676,-.122],[-.18,.741,-.122],.0045);
  b.strut(steel,[-.195,.652,-.166],[-.186,.652,-.078],.005);
}

// The builder's stencil is painted on the flat inspection deck, beside its hatch.
function yardMark(b) {
  const letters=[['101','101','101','101','111'],['111','100','111','001','111'],['111','100','100','100','111']];
  const pixel=.014;
  for(const [letter,rows] of letters.entries()) rows.forEach((row,v)=>{
    for(let u=0;u<row.length;u++) {
      if(row[u]==='0') continue;
      const x=-.713+(letter*4+u)*pixel, z=.091+v*pixel;
      b.plate(violet,[[x,.319,z],[x+pixel,.319,z],[x+pixel,.319,z+pixel],[x,.319,z+pixel]]);
    }
  });
}

export function buildVagrantStar(materials) {
  const b=new HullBuilder(materials,true);
  // Continuous keel; three removable cargo bays hang below the armoured spine on each side.
  b.loft(iron,[[-1.43,.28,.205],[-1.17,.383,.256],[-.78,.378,.248],[.75,.333,.242],[1.23,.278,.200],[1.61,.139,.113,-.006]],[0,0,0],true);
  b.loft(shadow,[[-1.26,.220,.073,-.214],[-.81,.281,.118,-.230],[.76,.220,.104,-.213],[1.32,.133,.055,-.129]],[0,0,0],true);
  for (const side of [-1,1]) {
    engineShoulder(b,side);
    for(const [i,x] of [-.58,-.025,.53].entries()) cargoBay(b,x,side,i);
    b.strut(steel,[-.86,-.215,side*.346],[.84,-.215,side*.346],.032,8);
    b.strut(bronze,[-.85,-.254,side*.298],[.85,-.254,side*.298],.018,8);
  }
  // The third, raised drive sits between the twin engine shrouds.
  b.loft(violet,[[-1.44,.156,.135,.117],[-1.12,.181,.190,.142],[-.73,.145,.151,.145]], [0,0,0],true);
  driveBell(b,[-1.49,.170,0],.132,.29,steel,0x38bdd3,0xe7ffff);

  const deck=[[-.26,.273,.080],[-.19,.326,.110],[.195,.325,.109],[.257,.269,.083]];
  for(const [i,x] of [-.625,-.09,.448].entries()) {
    b.loft(i===1?violet:pearl,deck,[x,.207,0],i!==1);
    for(const side of [-1,1]) {
      b.strut(bronze,[x-.190,.301,side*.231],[x+.194,.301,side*.231],.011,5);
    }
  }
  yardMark(b);
  // Sloped forward casting, inset underside and the split ivory prow.
  b.loft(shadow,[[.71,.326,.229],[.96,.351,.244],[1.31,.263,.187],[1.60,.171,.125]],[0,0,0],true);
  b.loft(pearl,[[.74,.280,.125,.095],[.95,.337,.162,.093],[1.29,.269,.124,.075],[1.62,.149,.075,.036]],[0,0,0],true);
  b.loft(violet,[[.80,.096,.014,.237],[.98,.111,.017,.256],[1.29,.076,.012,.204],[1.54,.040,.010,.126]]);
  b.loft(bronze,[[1.285,.272,.188],[1.307,.269,.188]],[0,0,0]);
  for(const side of [-1,1]) {
    const s=side;
    b.plate(gold,[[1.040,.250,s*.130],[1.071,.245,s*.135],[1.217,.213,s*.080],[1.190,.218,s*.077]]);
    b.box(cyan,[1.573,.006,s*.152],.052,.020,.016);
    b.box(warm,[.800,.108,s*.320],.045,.023,.016);
  }
  // Recessed grey cheeks form a second jaw under the ivory bow. Running lights sit in a dark longitudinal slot.
  for(const side of [-1,1]) {
    const s=side;
    b.loft(iron,[[.83,.056,.088,-.087,s*.260],[.98,.071,.105,-.088,s*.276],
      [1.29,.055,.088,-.074,s*.228],[1.55,.027,.048,-.054,s*.138]]);
    b.loft(pearl,[[.87,.030,.056,-.074,s*.284],[1.03,.060,.078,-.081,s*.281],
      [1.27,.050,.065,-.067,s*.230],[1.48,.028,.035,-.046,s*.163]]);
    b.strut(shadow,[1.02,-.065,s*.342],[1.25,-.053,s*.284],.014,6);
    b.strut(steel,[1.06,-.072,s*.337],[1.23,-.063,s*.289],.005,5);
    b.box(cyan,[1.006,-.055,s*.343],.032,.012,.006);
  }
  // The recessed docking face has a dark gasket, service teeth and a pair
  // of illuminated guides. The long keels run back into the casting.
  b.loft(shadow,[[1.592,.167,.116,-.005],[1.637,.148,.098,-.005]]);
  b.loft(steel,[[1.637,.128,.081,-.005],[1.65,.119,.074,-.005]]);
  b.loft(iron,[[1.65,.111,.066,-.005],[1.658,.105,.061,-.005]]);
  for (const side of [-1,1]) {
    b.box(shadow,[1.66,0,side*.052],.008,.099,.094);
    b.box(steel,[1.666,-.004,side*.052],.007,.085,.081);
    b.box(cyan,[1.671,.025,side*.055],.004,.009,.054);
    b.strut(iron,[1.16,.22,side*.161],[1.55,.125,side*.088],.011,6);
    b.strut(bronze,[1.18,.225,side*.157],[1.53,.14,side*.091],.005,5);
    for(let i=0;i<5;i++){
      const x=.987+i*.048, z=side*(.248-i*.009);
      b.strut(shadow,[x,.249-i*.008,z-side*.041],[x+.017,.198-i*.005,z+side*.048],.009,5);
    }
  }
  commandDeck(b);
  // An exposed service line and its saddle brackets give the port silhouette a working-ship asymmetry.
  const line=[[-.90,.257,-.391],[-.76,.318,-.405],[.46,.318,-.405],[.65,.236,-.391]];
  for(let i=1;i<line.length;i++) b.strut(bronze,line[i-1],line[i],.021,8);
  for(const x of [-.62,-.23,.20]) b.strut(iron,[x,.179,-.391],[x,.321,-.405],.020,6);
  // Cable trunk and inspection wells along the ship's exposed starboard service deck.
  b.strut(iron,[-.81,.166,.340],[.66,.166,.340],.024,8);
  for(const x of [-.69,-.15,.39]) {
    b.box(iron,[x,.314,.012],.200,.021,.136);
    b.box(violet,[x,.329,.012],.161,.019,.104);
    for(const a of [-.058,.058]) b.box(steel,[x+a,.341,.012],.011,.006,.091);
  }
  b.box(shadow,[.54,.323,.031],.194,.016,.123);
  for(let i=0;i<4;i++) b.box(steel,[.47+i*.044,.337,.031],.016,.011,.095);
  return { model:b.finish('Vagrant Star'), outline:b.wireframe() };
}
