import * as T from 'three';
import { paint, alloy, lamp } from './materials.js';

const ceramic = paint(0xfffcf6), pearl = paint(0xdde2e6), red = paint(0xee2331);
const graphite = alloy(0x303542), black = alloy(0x121521), steel = alloy(0x737b88);
const ice = lamp(0xa8eaff);

// Span, leading edge, end of the white skin, end of flap, height, half thickness.
// A broken trailing edge and dropped tips follow the plan and elevation together.
const wingSections = [
  [.33,.293,-.43,-.556,.009,.063], [.463,.351,-.452,-.555,.003,.055],
  [.514,.425,-.405,-.528,.001,.052], [.699,.067,-.317,-.441,-.012,.045],
  [.819,-.005,-.278,-.38,-.016,.036], [.918,-.066,-.259,-.44,-.021,.031],
  [1.073,-.147,-.237,-.374,-.033,.026], [1.153,-.109,-.24,-.335,-.064,.021],
  [1.227,-.038,-.257,-.287,-.094,.012],
];

// A continuous tangent from the steel leading edge into the painted skin.
// The stripe changes material without introducing a ridge. Keep the rear
// bevel and flap sharp. Reversing the underside also mirrors the winding.
function wingSkin(b, vertex, finishes, side, face) {
  const points=[0,1].map(k=>finishes.map((_,j)=>new T.Vector3(...vertex(k,j,face))));
  const normals=points.map(row=>row.map((p,j)=>{
    const span=points[1][j].clone().sub(points[0][j]);
    const chord=j===0 ? new T.Vector3(0,face,0)
      : j>=4 ? row[5].clone().sub(row[4])
      : p.clone().sub(row[j-1]).normalize().add(row[j+1].clone().sub(p).normalize());
    return chord.cross(span).normalize().multiplyScalar(face*side);
  }));
  for (let j=0;j<5;j++) {
    const corners=[[0,j],[0,j+1],[1,j+1],[1,j]];
    const g=new T.BufferGeometry();
    g.setFromPoints(corners.map(([k,t])=>points[k][t]));
    g.setAttribute('normal',new T.Float32BufferAttribute(corners.flatMap(([k,t])=>normals[k][t].toArray()),3));
    g.setIndex(face===side ? [0,1,2,0,2,3] : [0,2,1,0,3,2]);
    b.add(finishes[j],g);
  }
  b.plate(finishes[5],[vertex(0,5,face),vertex(0,6,face),vertex(1,6,face),vertex(1,5,face)],[0,face,0]);
}

export function wing(b, side) {
  for (let i=1;i<wingSections.length;i++) {
    const tip=i>6;
    const a=wingSections[i-1].slice(), d=wingSections[i];
    if(i===5) a[3]=-.481;
    // The paint stripe is part of the skin. Keeping these vertices shared in
    // space avoids a decal flickering or disappearing on an oblique wing.
    const station=([,x,back,rear])=>{
      const edge=tip?rear:back;
      const stripe=Math.min(.076,(x-edge-.046)*.46);
      return [[x,0],[x-.012,.61],[x-.026,.94],[x-.033,1],
        [x-.033-stripe,1],[edge+.012,.88],[edge,.65]];
    };
    const cross=tip ? [steel,steel,graphite,graphite,graphite,black]
      : [steel,pearl,ceramic,red,ceramic,pearl];
    const section=[station(a),station(d)];
    const vertex=(k,j,face)=>{
      const [z,,,,y,h]=k?d:a,[x,rise]=section[k][j];
      return [x,y+face*h*rise,side*z];
    };
    for(const face of [-1,1]){
      wingSkin(b,vertex,cross,side,face);
      // Interpolate on the same ruled panel for seams, chevrons and lights.
      const surface=(k,t,off=.002)=>{
        const along=j=>new T.Vector3(...vertex(j,4,face)).lerp(new T.Vector3(...vertex(j,5,face)),t);
        const p=along(0).lerp(along(1),k);
        p.y+=off*face;
        return p.toArray();
      };
      if(i===3 || i===5){
        b.plate(steel,[surface(.01,.01),surface(.033,.01),surface(.033,1),surface(.01,1)],[0,face,0]);
      }
      if(i===4) for(const t of [.22,.42]){
        b.plate(graphite,[surface(.08,t),surface(.08,t+.105),surface(.84,t+.32),surface(.84,t+.215)],[0,face,0]);
      }
      if(i===8){
        const point=t=>new T.Vector3(...vertex(0,2,face)).lerp(new T.Vector3(...vertex(1,2,face)),t);
        const end=point(.84);end.x-=.07;
        b.strut(ice,point(.84).toArray(),end.toArray(),.006);
      }
    }
    const edge=(row,x,w,f)=>[x,row[4]+row[5]*w*f,side*row[0]];
    const close=(k,j)=>[vertex(k,j,1),vertex(k,j,-1)];
    b.plate(black,[...close(0,6),...close(1,6).reverse()],[-1,0,0]);
    if (tip) {
      // Close both ends of the raked tip.
      const k=i===7?0:1;
      for(let j=0;j<6;j++){
        const points=[...close(k,j),...close(k,j+1).reverse()];
        if(!j)points.shift();
        b.plate(graphite,points,[0,0,k?side:-side]);
      }
      continue;
    }
    // A recessed hinge and an individually bevelled flap between adjacent ribs.
    const flap=(row,f)=>[edge(row,row[2],.54,f),edge(row,row[2]-.017,.54,f),
      edge(row,row[2]-.027,.76,f),edge(row,row[3]+.013,.32,f),edge(row,row[3],.09,f)];
    for(const face of [-1,1]){
      const left=flap(a,face),right=flap(d,face);
      for(const [j,m] of [black,steel,graphite,black].entries()){
        b.plate(m,[left[j],left[j+1],right[j+1],right[j]],[0,face,0]);
      }
    }
    for (const [k,row] of [a,d].entries()) {
      // At the crank the outer flap starts further aft than its neighbour.
      if(k===0 && i!==1 && i!==5)continue;
      if(k===1 && i!==4 && i!==6)continue;
      const upper=flap(row,1), lower=flap(row,-1);
      for(let j=0;j<4;j++) b.plate(black,[upper[j],upper[j+1],lower[j+1],lower[j]],[0,0,k?side:-side]);
    }
    b.plate(black,[flap(a,1)[4],flap(d,1)[4],flap(d,-1)[4],flap(a,-1)[4]],[-1,0,0]);
  }
}
