import { HullBuilder, slab } from './geometry.js';
import { alloy, paint, lamp, glass } from './materials.js';
import { driveBell } from './engines.js';
import { bead, vein } from './sculpt.js';

const iron=paint(0x494a51), steel=paint(0x85817c), soot=alloy(0x23252e), rim=alloy(0xaaa79c);
const ochre=paint(0xd38c39), red=paint(0xa34c32), frost=paint(0xc6c7bd), copper=alloy(0xae7044);
const ember=lamp(0xff7143), blue=lamp(0x87e8ff);

export function buildColmillo(materials){
  const b=new HullBuilder(materials);
  b.loft(iron,[[-1.04,.105,.12,0],[-.66,.19,.175,.012],[.07,.205,.2,0],[.47,.2,.17,0],[.92,.083,.086,-.035]]);
  b.loft(soot,[[.13,.14,.047,.165],[.29,.155,.091,.165],[.58,.133,.079,.138],[.79,.069,.024,.091]]);
  b.loft(glass(0x662a21),[[.17,.126,.047,.174],[.3,.14,.092,.17],[.57,.12,.08,.146],[.76,.063,.024,.108]]);
  for(const [x,y,w] of [[.33,.17,.145],[.564,.145,.125]]) b.box(iron,[x,y+.053,0],.024,.084,w*2);
  for(const s of [-1,1]){
    const plate=(mat,path,y,h)=>slab(b,mat,path.map(([x,z])=>[x,z*s]),h,[0,y,0],[0,0,0],.009);
    plate(iron,[[-.97,.1],[-.57,.51],[-.27,.51],[.17,.145]],.016,.12);
    plate(steel,[[-.83,.24],[-.56,.49],[-.29,.49],[.01,.24]],.081,.028);
    plate(steel,[[.06,.14],[.31,.32],[1.13,.152],[1.18,.117],[.73,.112]],-.018,.087);
    plate(iron,[[.126,.165],[.315,.30],[1.048,.154],[.735,.14]],.028,.018);
    // Separate inset plates, hinge covers and a continuous wing perimeter.
    plate(iron,[[-.774,.288],[-.548,.462],[-.32,.462],[-.11,.288]],.099,.014);
    for(const x of [-.54,-.48,-.42,-.36])b.box(soot,[x,.108,s*.405],.025,.008,.082);
    for(const x of [-.602,-.276])b.box(rim,[x,.107,s*.315],.039,.012,.045);
    for(let i=0;i<4;i++)b.box(soot,[.42+.069*i,.041,s*.181],.024,.012,.06);
    b.box(ember,[-.428,.11,s*.458],.094,.013,.008);
    const z=s*.169;
    b.loft(soot,[[-1.02,.105,.167,0],[-.63,.133,.197,0],[-.1,.116,.156,0],[.13,.065,.09,0]],[0,0,z]);
    for(const [x,l] of [[-.8,.29],[-.364,.493]]){
      b.loft(iron,[[x-l/2,.095,.16,0],[x-l*.37,.126,.191,0],[x+l*.39,.117,.18,0],[x+l/2,.081,.152,0]],[0,0,z]);
      b.box(steel,[x,.187,z],l*.62,.018,.104);
    }
    b.box(ember,[-.636,.174,z],.021,.025,.104);
    for(let i=0;i<5;i++)b.box(soot,[-.21-i*.042,.201,z],.024,.013,.082);
    for(let i=0;i<3;i++)b.box(ochre,[.35+i*.042,.042,s*(.278-i*.008)],.02,.009,.035);
    slab(b,iron,[[-1.06,.337],[-.952,.344],[-.71,.132],[-.962,.121]],.032,[0,0,s*.249],[-Math.PI/2,0,0],.008);
    for(const t of [-1,1])driveBell(b,[-1.12,t*.091,z],.08,.177,rim,0xff682f,0xffdda8);
  }
  b.box(soot,[-.41,.2,0],.53,.022,.129);
  for(let i=0;i<9;i++)b.box(rim,[-.62+i*.052,.214,0],.018,.012,.114);
  b.box(ember,[-.91,.145,0],.047,.015,.083);
  return b.finish('Kryx · Colmillo');
}

export function buildErrante(materials){
  const b=new HullBuilder(materials);
  b.loft(soot,[[-1.58,.119,.135,0],[-1.07,.255,.226,0],[.98,.239,.184,0],[1.63,.128,.089,-.035]]);
  b.loft(frost,[[.99,.224,.19,0],[1.051,.217,.207,0],[1.34,.192,.177,0],[1.634,.112,.09,-.028]]);
  b.loft(glass(0x306782),[[1.275,.171,.044,.124],[1.42,.156,.065,.085],[1.626,.093,.028,.052]]);
  for(const x of [1.36,1.52])b.box(steel,[x,x>1.5?.104:.161,0],.021,.026,x>1.5?.248:.336);
  for(const [x,w] of [[.856,.218],[.499,.462],[.103,.278],[-.281,.441],[-.712,.38],[-1.064,.282]]){
    b.box(frost,[x,0,0],w,.42,.49);
    b.box(steel,[x,.213,0],w*.81,.017,.26);
    b.box(iron,[x,-.213,0],w*.74,.024,.31);
  }
  for(const s of [-1,1]){
    for(let j=0;j<2;j++){
      const x=.316+j*.289,z=.304*s, tint=(s>0?[red,ochre]:[steel,paint(0x476879)])[j];
      b.box(soot,[x,0,z],.278,.38,.182);
      for(const t of [-1,1]){
        b.box(tint,[x,t*.117,z],.246,.155,.186);
        for(let i=-3;i<=3;i++)b.box(tint,[x+.032*i,t*.119,z],.013,.16,.193);
        for(const d of [-1,1])b.box(rim,[x+.117*d,t*.12,z],.011,.166,.201);
      }
    }
    for(let i=-1;i<=1;i++)vein(b,i===0?copper:rim,[[.861,.021*i,s*.245],[.65,.021*i,s*.41],[.18,.021*i,s*.41],[-.08,.021*i,s*.274],[-.54,.021*i,s*.342]],.009);
    const z=s*.307;
    bead(b,rim,[-.392,0,z],.27,.095,.096);
    for(const x of [-.51,-.283]){
      b.turned(copper,[x,0,z],[[-.018,.086],[-.014,.104],[.014,.104],[.018,.086]]);
      b.strut(copper,[x,.089,z],[x,.204,s*.151],.02);
    }
    for(let i=0;i<5;i++)b.box(i%2?red:iron,[-.714-i*.051,0,z],.035,.345,.11);
    b.loft(frost,[[-1.495,.102,.107,0],[-1.31,.128,.165,0],[-1.08,.126,.161,0],[-.936,.071,.103,0]],[0,0,z]);
    b.box(ochre,[-1.271,0,z],.042,.336,.238);
    driveBell(b,[-1.628,0,z],.094,.202,steel,0x52ccff,0xd5feff);
    for(let j=0;j<7;j++)b.box(soot,[-.63-j*.044,.226,s*.079],.028,.019,.113);
  }
  b.loft(iron,[[-1.61,.12,.136,0],[-1.47,.15,.166,0],[-1.02,.16,.201,0]]);
  for(const x of [.835,.456,.1,-.28]){
    b.box(soot,[x,.228,0],.145,.018,.151);
    b.box(frost,[x,.242,0],.124,.016,.133);
    for(const s of [-1,1]) b.box(copper,[x,.25,s*.047],.089,.008,.009);
  }
  for(const s of [-1,1]){
    for(let i=0;i<3;i++)b.box(iron,[1.09+i*.07,.203,s*.061],.036,.016,.071);
    for(const x of [.33,.61])for(const d of [-1,1])
      b.strut(rim,[x-.113,.206,s*(.302+d*.082)],[x+.113,.206,s*(.302-d*.082)],.009);
    b.box(iron,[-.172,.237,s*.18],.261,.045,.086);
    b.box(blue,[-.167,.262,s*.18],.167,.008,.012);
  }
  driveBell(b,[-1.723,0,0],.148,.31,rim,0x54dcff,0xe7ffff);
  bead(b,glass(0x59abc7),[-1.16,.204,0],.119,.088,.084);
  b.box(blue,[1.633,.019,0],.012,.013,.154);
  return b.finish('Errante-VI');
}
