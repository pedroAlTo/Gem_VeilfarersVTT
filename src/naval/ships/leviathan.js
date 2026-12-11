import { alloy, paint, lamp, glass } from './materials.js';
import { sweep, vein, bead } from './sculpt.js';

const hide=paint(0x243761), pearl=alloy(0x749abb), fin=paint(0x455998);
const ice=lamp(0x7decfc), star=lamp(0xffe6a1), socket=glass(0x07142a);

// Run the continuous body from the fork to the brow. The lateral fins and
// the luminous organ beneath each gill follow the same curved centreline.
export function leviathan(b){
  const sections=[
    [-2.06,.02,.28,.036,.031],[-1.8,.07,.29,.066,.059],
    [-1.52,.11,.08,.092,.084],[-1.14,.09,-.26,.118,.103],
    [-.82,.012,-.39,.14,.123],[-.44,-.096,-.31,.164,.143],
    [0,-.165,.02,.206,.18],[.4,-.115,.28,.231,.211],
    [.8,.032,.347,.268,.232],[1.14,.134,.251,.31,.248],
    [1.45,.17,.081,.303,.246],[1.73,.125,-.04,.245,.18],
    [1.99,.062,-.088,.177,.104],[2.15,.048,-.1,.084,.052],[2.19,.045,-.1,.012,.014]
  ];
  sweep(b,hide,sections,108,32);
  const back=sections.slice(0,12);
  sweep(b,fin,back.map(([x,y,z,w,h],i)=>[x-.06,y+h*.89,z,w*.26,h*(.18+.08*Math.sin(i))]),72);
  for(const s of [-1,1]){
    const flank=sections.slice(1,12).map(([x,y,z,w,h])=>[x,y-.12*h,z+s*w]);
    vein(b,ice,flank,.005);
    for(let i=1;i<11;i++){
      const [x,y,z,w,h]=sections[i];
      for(let j=0;j<4;j++){
        const a=.27+.18*j;
        bead(b,j===1?star:ice,[x+.032*j,y+h*Math.sin(a),z+s*w*Math.cos(a)],.009+.003*j,.008,.009);
      }
    }
    // Broad swept pectoral sails with fine branching rays, and two trailing flukes.
    for(let k=0;k<3;k++){
      const ray=[
        [-.53+k*.18,.12-k*.096,.22+s*(1.01-k*.139),.001,.001],
        [-.05+k*.13,.09-k*.078,.245+s*(.73-k*.142),.084,.018],
        [.43+k*.093,.096-k*.067,.28+s*(.56-k*.13),.154,.039],
        [.84+k*.062,.083-k*.055,.31+s*(.365-k*.088),.166,.066],
        [1.25,.134,.21+s*.16,.024,.021]
      ];
      sweep(b,k===0?pearl:fin,ray,30,12);
      vein(b,k===0?ice:pearl,ray.map(([x,y,z,w,h])=>[x,y+h,z]),.005);
    }
    const tail=[[-2.64,.28,.28+s*.49,.001,.001],[-2.31,.127,.28+s*.287,.077,.037],
      [-2.1,.044,.28+s*.116,.115,.045],[-1.78,.07,.292,.034,.036]];
    sweep(b,fin,tail,24);
    vein(b,ice,tail.map(([x,y,z,w,h])=>[x,y+h,z]),.005);
    // Swept cheek crest, eye slit and tapering sensory whiskers.
    sweep(b,pearl,[[.43,.42,.3+s*.49,.001],[.94,.37,.31+s*.34,.066,.048],
      [1.42,.321,.10+s*.222,.121,.072],[1.86,.193,-.06+s*.101,.006]],34);
    for(let i=0;i<4;i++){
      const x=1.09+i*.098,z=.26-i*.05;
      vein(b,i===3?ice:pearl,[[x-.09,.02,z+s*.24],[x,.15,z+s*.318],[x+.08,.28,z+s*.203]],.012);
    }
    bead(b,socket,[1.745,.182,-.034+s*.211],.108,.049,.043);
    bead(b,star,[1.75,.194,-.034+s*.24],.074,.022,.021);
    vein(b,ice,[[1.65,.094,-.01+s*.22],[1.96,.053,-.08+s*.178],[2.139,.04,-.10+s*.084]],.006);
    sweep(b,fin,[[.41,-.22,.16+s*.62,.001],[1,-.194,.211+s*.43,.016],
      [1.56,-.119,.04+s*.33,.024],[1.97,.027,-.08+s*.13,.019]],32);
  }
  sweep(b,pearl,[[1.05,.34,.27,.005],[1.48,.384,.063,.12,.038],[1.86,.231,-.07,.076,.023],[2.176,.068,-.1,.005]],28);
}
