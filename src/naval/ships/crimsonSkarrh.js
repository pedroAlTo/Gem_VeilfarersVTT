import { HullBuilder } from './geometry.js';
import { paint, alloy, glass, lamp } from './materials.js';
import { driveBell } from './engines.js';

const garnet=paint(0xa12641), scarlet=paint(0xc83c4d), oxblood=paint(0x63243a);
const carapace=paint(0x493245), graphite=alloy(0x292a3a), gunmetal=alloy(0x515363);
const copper=alloy(0xc28472), glassBlack=glass(0x372939);
const ember=lamp(0xff784f), ivory=paint(0xe0bcae);

// The two separate claws sweep inward at the bow. Their centreline stays open ahead of the bridge.
function claw(b, side) {
  const sections = rows => rows.map(([x,w,h,y,z]) => [x,w,h,y,z*side]);
  b.loft(graphite,sections([
    [-1.24,.096,.094,-.008,.415],[-1.02,.191,.171,.010,.491],[-.69,.193,.160,.005,.563],
    [-.20,.138,.104,-.006,.573],[.38,.115,.087,-.027,.467],
    [1.04,.085,.068,-.055,.311],[1.62,.013,.023,-.073,.175],
  ]),[0,0,0],true);
  b.loft(garnet,sections([
    [-1.16,.105,.075,.072,.464],[-.91,.184,.112,.100,.527],[-.59,.159,.106,.093,.578],
    [-.18,.123,.081,.047,.574],[.27,.112,.060,.018,.496],
    [.88,.077,.043,-.005,.355],[1.48,.021,.020,-.043,.196],
  ]),[0,0,0],true);
  // Separated armour leaves expose the dark spar between each cast shell.
  const leaves = [
    [[-.98,.102,.033,.181,.514],[-.77,.130,.048,.191,.561],[-.48,.066,.022,.171,.595]],
    [[-.55,.083,.025,.160,.580],[-.33,.099,.039,.139,.589],[.02,.046,.018,.095,.556]],
    [[-.08,.073,.021,.100,.561],[.16,.077,.026,.088,.530],[.56,.029,.011,.051,.439]],
  ];
  for(const leaf of leaves) b.loft(scarlet,sections(leaf));
  b.loft(copper,sections([
    [-.43,.010,.012,.083,.729],[-.13,.012,.011,.053,.695],[.36,.011,.008,.011,.583],
    [.88,.009,.007,-.014,.436],[1.37,.005,.005,-.049,.266],
  ]));
  // Recessed ribbing under the armour, with a bright lip on the outboard chine.
  for(const [x,y,z,run,drop,drift] of [[-.36,.161,.64,.27,.048,-.025],[.18,.103,.565,.24,.037,-.053]]) {
    for(let j=0;j<6;j++) {
      const t=j/6, u=x+t*run, v=y-t*drop, w=z+t*drift;
      b.strut(graphite,[u,v,side*(w-.027)],[u+.044,v-.045,side*(w+.043)],.011,5);
      b.strut(copper,[u+.009,v+.002,side*(w-.027)],[u+.053,v-.043,side*(w+.043)],.003,4);
    }
  }
  b.loft(oxblood,sections([[.54,.028,.009,.062,.437],[.71,.035,.012,.052,.395],
    [1.01,.023,.009,.025,.315],[1.32,.006,.003,-.009,.238]]));
  b.strut(copper,[.7,.062,side*.392],[1.24,.006,side*.256],.004,5);
  // A light well runs along the inner edge, leaving the void between the claws legible.
  b.strut(ember,[.32,.012,side*.396],[.88,-.015,side*.290],.009,5);
  b.strut(copper,[.90,-.032,side*.392],[1.54,-.070,side*.207],.010,5);
  for(let i=0;i<3;i++) {
    const x=-.86+i*.079,z=side*(.584+i*.009),y=.231-i*.003;
    b.plate(ivory,[[x,y,z],[x+.021,y,z],[x+.074,y, z+side*.042],[x+.050,y,z+side*.042]]);
  }
  // Raised armour lips above the outer chine cover a visible line of cooling slits.
  b.loft(oxblood,sections([[ -.94,.023,.041,.013,.700],[-.70,.032,.054,.017,.737],
    [-.43,.021,.040,-.003,.715],[-.25,.010,.018,-.012,.695]]));
  for(let i=0;i<5;i++) {
    const x=-.85+i*.064, z=side*(.734+.014*Math.sin(i*.85));
    b.strut(gunmetal,[x,-.011,z],[x+.034,.037,z],.010,5);
  }
  b.strut(copper,[-1.13,.102,side*.582],[-.94,.151,side*.655],.015,6);
  b.strut(gunmetal,[-1.15,-.106,side*.467],[-.68,-.142,side*.587],.020,7);
  driveBell(b,[-1.356,.003,side*.416],.134,.29,copper,0xf44749,0xffe5b7);
}

function tailFin(b, side) {
  // A canted vertical fin with a copper leading edge. The unequal section heights shape the rake.
  const s=side;
  b.loft(oxblood,[
    [-1.21,.038,.041,.159,s*.363],[-1.10,.043,.196,.278,s*.397],
    [-.94,.044,.157,.267,s*.415],[-.62,.028,.038,.177,s*.454],
  ],[0,0,0],true);
  b.strut(copper,[-1.10,.474,s*.397],[-.94,.424,s*.415],.009,5);
  b.strut(gunmetal,[-.94,.424,s*.415],[-.62,.217,s*.454],.011,5);
}

export function buildCrimsonSkarrh(materials) {
  const b=new HullBuilder(materials);
  b.loft(graphite,[[-1.25,.155,.099],[-1.01,.335,.184],[-.59,.373,.208],[-.03,.296,.186],
    [.32,.224,.132],[.67,.116,.083],[.85,.036,.042,-.025]],[0,0,0],true);
  b.loft(carapace,[[-1.18,.122,.096,.072],[-.90,.283,.151,.113],[-.44,.294,.146,.119],
    [.00,.237,.128,.111],[.34,.160,.093,.087],[.63,.052,.048,.041]],[0,0,0],true);
  for(const side of [-1,1]) {
    const s=side;
    // Partly exposed transverse spars physically join the booms to the central hull.
    for(const x of [-.88,-.47,-.12]) {
      b.loft(gunmetal,[[-.074,.143,.056],[.085,.160,.058]],[x,-.022,s*.354]);
      b.strut(copper,[x-.046,.038,s*.326],[x+.052,.046,s*.472],.012,6);
    }
    claw(b,side);
    tailFin(b,side);
    // Engine intake and its closely spaced heat-exchanger blades.
    b.loft(graphite,[[-.51,.063,.019],[-.39,.078,.035],[-.01,.054,.019]],[0,.203,s*.226]);
    for(let i=0;i<5;i++) {
      const x=-.40+i*.064;
      b.strut(gunmetal,[x,.232,s*.187],[x+.034,.233,s*.278],.010,5);
    }
  }
  // Stepped dorsal plates taper to a low, smoked bridge with a single split amber visor.
  b.loft(garnet,[[-1.13,.125,.043,.168],[-.91,.218,.075,.204],[-.69,.189,.066,.222],[-.53,.097,.032,.221]]);
  b.loft(scarlet,[[-.76,.093,.051,.239],[-.55,.161,.074,.249],[-.31,.119,.057,.245],[-.19,.056,.029,.227]]);
  b.loft(oxblood,[[-.42,.106,.034,.245],[-.22,.160,.063,.236],[.08,.118,.046,.210],[.26,.042,.028,.169]]);
  b.loft(glassBlack,[[.00,.112,.034,.228],[.12,.116,.041,.209],[.31,.074,.032,.163],[.405,.022,.018,.129]]);
  for (const side of [-1,1]) {
    b.strut(ember,[.126,.224,side*.113],[.292,.178,side*.077],.012,7);
    b.strut(copper,[.294,.176,side*.080],[.383,.143,side*.035],.008,6);
  }
  for(const side of [-1,1]) {
    // Short segments keep the raised trim flush with the changing crown of the dorsal armour.
    const line=[[-1.02,.231,side*.107],[-.91,.275,side*.138],[-.72,.285,side*.110]];
    for(let i=1;i<line.length;i++) b.strut(copper,line[i-1],line[i],.008,5);
    b.loft(graphite,[[-.086,.028,.018],[-.055,.043,.025],[.078,.031,.021]],[-.36,.297,side*.080]);
    for(let j=0;j<3;j++) b.box(gunmetal,[-.398+j*.036,.325,side*.080],.013,.009,.042);
  }
  // An armoured belly and a recessed central exhaust remain visible from low orbital angles.
  b.loft(gunmetal,[[-1.16,.108,.057,-.092],[-.74,.240,.086,-.144],[-.07,.205,.085,-.143],[.50,.061,.048,-.080]]);
  driveBell(b,[-1.305,-.078,0],.107,.23,gunmetal,0xe74450,0xffb184);
  return { model:b.finish('Crimson Skarrh') };
}
