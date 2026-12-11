import * as T from 'three';
import { alloy, glass, lamp } from './materials.js';

const seal = alloy(0x191b24), frame = alloy(0x454954), brass = alloy(0xbe7938);
const lining = alloy(0x34272a), screen = lamp(0x42c8ee), amber = glass(0x723619);

// Cross sections along +X. Each row gives the breadth, sill height and arch rise.
const hoops = [
  [.038,.068,.186,.012], [.095,.115,.182,.065], [.164,.15,.177,.105],
  [.252,.169,.17,.13], [.36,.174,.16,.145], [.486,.166,.151,.142],
  [.614,.147,.136,.128], [.735,.12,.121,.1], [.838,.09,.107,.068],
  [.912,.068,.096,.037], [.962,.049,.09,.012],
];

function arch([x,w,y,h], u, offset=0) {
  const a = (u-.5)*Math.PI;
  return [x,y+(h+offset)*Math.cos(a),(w+offset)*Math.sin(a)];
}

// Weld the rows so highlights travel across the windscreen. The frame follows
// the same surface, including its taper, instead of intersecting it with rods.
function glazing(b) {
  const vertices=[], indices=[], segments=28;
  for (const [j,row] of hoops.entries()) {
    const last=j===hoops.length-1;
    for (let i=0;i<=segments;i++) {
      const n=vertices.length/3, prev=n-segments-1;
      vertices.push(...arch(row,i/segments));
      if (i && j) indices.push(prev-1,prev,n,prev-1,n,n-1);
      if (!i || ![0,2,4,6,8,hoops.length-1].includes(j)) continue;
      const end=!j || last, width=end?.009:.0018;
      const edge=(u,s)=>{
        const [x,y,z]=arch(row,u/segments,end?.004:.0014);
        return [x+s*width,y,z];
      };
      b.plate(end?frame:brass,[edge(i-1,-1),edge(i,-1),edge(i,1),edge(i-1,1)],[0,1,0]);
    }
    if (!j) continue;
    for (const side of [-1,1]) {
      const pt=(k,u)=>arch(hoops[k],side>0?1-u:u,.003);
      const band=(finish,start,end)=>b.plate(finish,
        [pt(j-1,start),pt(j,start),pt(j,end),pt(j-1,end)],[0,1,side]);
      band(seal,0,.051);
      band(frame,.051,.079);
      band(brass,.079,.086);
      band(brass,.19,.196);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  b.add(amber,geometry);
}

export function cockpit(b) {
  // Dark tub, headrest, helmet, visor and instrument hood are real opaque
  // geometry behind the tinted glass, batched with the existing hull layers.
  b.loft(seal,hoops.map(([x,w,y])=>[x,w+.022,.05,y-.048]));
  b.loft(frame,[[.114,.062,.025,.201],[.205,.09,.052,.21],[.25,.085,.044,.208]]);
  b.box(lining,[.245,.23,0],.074,.069,.119);
  for (const s of [-1,1]) {
    b.box(frame,[.351,.18,.082*s],.18,.043,.033);
    b.box(brass,[.293,.205,.082*s],.019,.009,.027);
    b.box(seal,[.489,.154,.106*s],.16,.038,.038);
    for(let i=0;i<4;i++) b.box(i===2?screen:brass,[.441+i*.024,.175,.105*s],.013,.003,.018);
  }
  b.loft(lining,[[.274,.079,.023,.188],[.32,.081,.028,.185],[.416,.053,.012,.171]]);
  b.add(frame,new T.SphereGeometry(.062,16,12).scale(1.03,1,.92).translate(.364,.216,0));
  b.add(brass,new T.SphereGeometry(.059,16,8).scale(.76,.64,.96).translate(.393,.218,0));
  b.loft(seal,[[.569,.1,.036,.16],[.616,.117,.045,.162],[.742,.074,.019,.146]]);
  b.box(screen,[.594,.204,0],.016,.005,.087);
  b.box(frame,[.639,.201,0],.057,.012,.064);
  glazing(b);
}
