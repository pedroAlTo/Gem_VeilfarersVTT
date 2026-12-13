import * as T from 'three';
import { HullBuilder } from './geometry.js';
import { paint, alloy, glass, lamp } from './materials.js';
import { sweep, vein } from './sculpt.js';

const gold=alloy(0xf3b65b), silver=alloy(0xe4ddff), shadow=alloy(0x443765);
const pearl=paint(0xdfdeff), azure=paint(0x8dddfa), lilac=paint(0xb9a1f2);
const crystal=glass(0x69beff), ice=lamp(0xbbfaff);

// Loft a closed lenticular sail. Each station gives x, rise, span, half
// chord, thickness, and twist. The trim follows the very same surface.
function sail(b, material, stations, side, up, edge) {
  const spline = rows => new T.CatmullRomCurve3(rows.map(row=>new T.Vector3(...row)),false,'catmullrom',.36);
  const path=spline(stations.map(a=>a.slice(0,3)));
  const shape=spline(stations.map(a=>a.slice(3)));
  const pos=[], index=[], leading=[], trailing=[];
  const sides=16, steps=28;
  for(let i=0;i<=steps;i++){
    const p=path.getPoint(i/steps), r=shape.getPoint(i/steps);
    for(let j=0;j<sides;j++){
      const a=2*Math.PI*j/sides;
      const span=Math.max(.0005,r.x)*Math.sin(a), height=Math.max(.0004,r.y)*Math.cos(a);
      const y=p.y+span*Math.sin(r.z)+height*Math.cos(r.z);
      const z=p.z+span*Math.cos(r.z)-height*Math.sin(r.z);
      pos.push(p.x,up*y,side*z);
      if(j===sides/4)leading.push([p.x,up*y,side*z]);
      if(j===3*sides/4)trailing.push([p.x,up*y,side*z]);
      const k=i*sides+j, n=i*sides+(j+1)%sides;
      if(i)index.push(k-sides,n-sides,k,n-sides,n,k);
    }
  }
  const last=steps*sides;
  for(let i=1;i<sides-1;i++)index.push(0,i+1,i,last,last+i,last+i+1);
  if(side*up<0)index.reverse();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(index);
  g.computeVertexNormals();
  b.add(material,g);
  const trim = (points, finish, radius) => {
    const curve=spline(points);
    b.add(finish,new T.TubeGeometry(curve,steps, radius,5,false));
  };
  trim(leading,edge,.007);
  trim(trailing,ice,.003);
}

const bow=[
  [.015,0,.135,.015,.009,.15],[.29,.012,.248,.085,.045,.36],
  [.63,.047,.343,.111,.056,.22],[.95,.055,.342,.081,.05,.04],
  [1.32,.031,.216,.054,.03,-.23],[1.61,.011,.107,.041,.018,-.22],
  [1.84,0,.059,.001,.001,0],
];
const wing=[
  [-1.76,.17,.12,.001,.001,.47],[-1.45,.19,.207,.061,.025,.75],
  [-1.15,.235,.284,.119,.039,.86],[-.91,.222,.29,.161,.048,.8],
  [-.63,.153,.216,.137,.062,.64],[-.32,.06,.127,.054,.026,.29],
  [-.12,.01,.084,.005,.004,0],
];

export function buildAura(materials){
  const b=new HullBuilder(materials);
  sweep(b,shadow,[[-1.45,0,0,.001],[-.89,0,0,.145,.105],[-.45,0,0,.089,.059],
    [.09,0,0,.147,.089],[.54,0,0,.068,.058],[1.05,0,0,.13,.087],[1.49,0,0,.001]],44,20);
  for(const s of [-1,1]){
    sail(b,pearl,bow,s,1,gold);
    // Crescent returns leave a pair of pierced windows ahead of the rings.
    sweep(b,silver,[[.25,0,s*.068,.027],[.48,.018,s*.131,.056,.032],[.64,.036,s*.23,.041,.032],[.61,.056,s*.34,.006]]);
    sweep(b,lilac,[[.24,0,s*.17,.01],[.55,0,s*.315,.064,.043],[.87,0,s*.351,.032,.016],[1.1,0,s*.265,.001]]);
    for(const t of [-1,1]){
      // Inside the crescent, a second arc flows round the forward lens.
      vein(b,gold,[[.27,.011*t,.085*s],[.44,.038*t,.137*s],[.59,.055*t,.2*s],[.66,.064*t,.31*s]],.005);
      sail(b,t>0?azure:lilac,wing,s,t,silver);
      sweep(b,pearl,[[-1.25,t*.413,s*.407,.001],[-.96,t*.36,s*.36,.049,.028],
        [-.69,t*.19,s*.226,.048,.033],[-.32,t*.061,s*.125,.039,.023],[-.06,0,s*.06,.001]]);
      vein(b,gold,[[-1.25,t*.413,s*.407],[-.96,t*.385,s*.368],[-.69,t*.22,s*.226],
        [-.32,t*.083,s*.125],[-.06,0,s*.06]],.006);
      // Raised outlines around the three lenses, mirrored on the belly.
      const rail=[[-1.34,0,0],[-.96,.081,.084],[-.79,.084,.087],[-.48,.064,.025],
        [-.21,.077,.044],[.08,.085,.151],[.366,.063,.056],[.63,.06,.026],
        [1.02,.068,.103],[1.19,.06,.083],[1.43,.015,0]];
      const ribbon=rail.map(([x,y,z])=>[x,y*t,z*s]);
      sweep(b,silver,ribbon.map(([x,y,z],i)=>[x,y,z,i===0||i===10?.002:.029,.025]),36,10);
      vein(b,gold,ribbon.map(([x,y,z])=>[x,y+t*.024,z]),.008);
    }
    sweep(b,azure,[[-1.58,0,0,.001],[-.97,0,s*.119,.096,.06],[-.59,0,s*.128,.05,.04],[-.21,0,s*.08,.001]]);
    b.exhaust([-1.16,0,s*.083],.084,.65,new T.Color(0x81dfff));
  }
  for(const [x,r] of [[.105,.34],[-.13,.263]]){
    for(const [mat,offset,width] of [[pearl,0,.019],[ice,.019,.005],[gold,-.019,.005]])
      b.add(mat,new T.TorusGeometry(r+offset,width,8,64).rotateY(Math.PI/2).translate(x,0,0));
    for(let i=0;i<8;i++){
      const arc=new T.TorusGeometry(r+.017,.008,5,7,Math.PI*.13);
      b.add(gold,arc.rotateZ(i*Math.PI/4).rotateY(Math.PI/2).translate(x,0,0));
    }
  }
  for(const [x,w,h,d] of [[.08,.188,.181,.151],[-.86,.178,.123,.09],[1.059,.275,.117,.095]]){
    b.add(crystal,new T.SphereGeometry(1,32,18).scale(w,h,d).translate(x,0,0));
  }
  return b.finish('Aura-Ω');
}
