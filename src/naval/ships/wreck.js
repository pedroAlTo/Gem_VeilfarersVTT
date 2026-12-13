import * as T from 'three';
import { addWreckEnergy } from './wreckEnergy.js';
import { fragments } from './derelict.js';
import { HullBuilder } from './geometry.js';
import { alloy, lamp } from './materials.js';

// Space debris left by a destroyed ship: scorched hull plates, a broken spar and a few embers,
// laid out the same way every time so all the table sees the same wreck. Faces +X like the ships.
const PLATES = [
  [.62,.02,.12, .5,.06,.34, .3,.9,.2], [-.3,.08,-.36, .62,.05,.28, -.4,.2,.7], [-.72,-.04,.3, .38,.07,.42, .9,-.3,.1],
  [.1,-.06,.48, .3,.05,.22, .2,1.4,-.5], [.2,.12,-.08, .44,.16,.3, .5,.4,.3], [-.95,.06,-.22, .28,.08,.2, -.6,.8,.9],
];
// A destroyed ship the Keeper places to build the scene (v2.72): a dead, scorched hull listing in
// space, its lights out, with debris drifting around it. Built from the corvette's own geometry.
export function buildHulk(hull) {
  const scorched = new T.MeshStandardMaterial({ vertexColors:true, color:0x4c4448, roughness:.9, metalness:.35, flatShading:false });
  const ember = new T.MeshBasicMaterial({ color:0xff7a32, toneMapped:false });
  const metal = new T.MeshStandardMaterial({ color:0x5d5760, roughness:.8, metalness:.5, flatShading:true });
  const model = new T.Group(), body = hull.clone();
  model.name = 'hulk';
  body.traverse(part => {
    if (!part.isMesh && !part.isLine) return;
    if (part.name === 'plume' || part.material?.isShaderMaterial) { part.visible = false; return; }
    // Its lights are dead: the lamps glow faintly like embers, the hull is burnt dark.
    part.material = part.material?.isMeshBasicMaterial ? ember : scorched;
    if(part.material===ember)part.userData.ember=true;
  });
  body.rotation.set(.32, 0, .42); body.position.y = -.05;
  model.add(body);
  const links=[];
  const hullPoints=[[-.36,.3,.1],[.12,.2,-.12],[-.39,.23,.22],[-.72,.23,-.09]];
  PLATES.slice(0, 4).forEach(([x,y,z,w,h,d,rx,ry,rz], i) => {
    const plate = new T.Mesh(new T.BoxGeometry(w*.7,h,d*.7), metal);
    plate.position.set(x*1.5 + (i % 2 ? .4 : -.3), y + .25, z*1.8); plate.rotation.set(rx,ry,rz); model.add(plate);
    const origin=new T.Vector3(...hullPoints[i]).applyEuler(body.rotation).add(body.position);
    links.push([origin.toArray(),plate.position.toArray()]);
  });
  const energy=addWreckEnergy(model,links);
  const dispose = () => { energy.dispose(); scorched.dispose(); ember.dispose(); metal.dispose(); };
  return { model, dispose };
}

// Break an independent copy of the actual hull. Collapse crossing triangles
// onto a torn edge, omitting faces entirely on the missing side.
function fracture(source,side,rotation,shift,batch) {
  const {position,normal,color}=source.attributes;
  const soot=new T.Color(0x403832), remap=new Map(), p=new T.Vector3(), n=new T.Vector3(), c=new T.Color();
  const vertex=i=>{
    if(remap.has(i))return remap.get(i);
    p.fromBufferAttribute(position,i);
    const edge=.14+.083*Math.sin(37*p.z+8*p.y)+.043*Math.cos(63*p.y-18*p.z);
    const depth=side*p.x-edge;
    if(depth<0)p.x=side*edge;
    const char=T.MathUtils.smoothstep(depth,0,.47);
    if(color)c.fromBufferAttribute(color,i);else c.setHex(0x677381);
    c.lerp(soot,.21).multiplyScalar(.1+.54*char);
    p.applyEuler(rotation).add(shift);
    n.fromBufferAttribute(normal,i).applyEuler(rotation);
    const id=batch.position.length/3;
    batch.position.push(p.x,p.y,p.z);
    batch.normal.push(n.x,n.y,n.z);
    batch.color.push(c.r,c.g,c.b);
    remap.set(i,id);
    return id;
  };
  const id=i=>source.index ? source.index.getX(i) : i;
  for(let i=0;i<(source.index?.count??position.count);i+=3){
    const a=id(i),b=id(i+1),c=id(i+2);
    if(Math.max(side*position.getX(a),side*position.getX(b),side*position.getX(c))<.09)continue;
    batch.indices.push(vertex(a),vertex(b),vertex(c));
  }
}

export function buildWreck(hull,materials) {
  const b=new HullBuilder(materials);
  const links=[[],[],[],[]];
  const kelvin=lamp(0xff6a22),iron=alloy(0x342c30),rim=alloy(0x92725a);
  for(const side of [-1,1]){
    const turn=side<0 ? new T.Euler(.38,-.29,.15) : new T.Euler(-.27,.14,-.24);
    const shift=new T.Vector3(.2*side,.105*side,.12*side);
    const at=(x,y,z)=>new T.Vector3(x*side,y,z).applyEuler(turn).add(shift).toArray();
    // Exposed decks and snapped spars inside the breach.
    const disc=new T.CylinderGeometry(.24,.25,.2,12).rotateZ(Math.PI/2)
      .scale(1,.68,1.08).translate(.265*side,0,0).applyMatrix4(new T.Matrix4().makeRotationFromEuler(turn)).translate(...shift.toArray());
    b.add(iron,disc);
    for(let i=0;i<24;i++){
      const a=i*2.4, y=Math.sin(a)*.135,z=Math.cos(a)*.219;
      const end=.035+.116*Math.sin(i*12.7+side);
      b.strut(i%3?iron:rim,at(.32,y,z),at(end,y*1.14,z*1.15),i%4?.012:.024,6);
      if(i%6===3)links[(i-3)/6].push(at(end-.043,y*1.15,z*1.18));
      if(i%3===0) b.strut(kelvin,at(end,y*1.14,z*1.15),at(end-.043,y*1.15,z*1.18),.011,5);
    }
    hull.traverse(mesh=>{
      if(!mesh.isMesh || !['paint','alloy','glass'].includes(mesh.name)) return;
      fracture(mesh.geometry,side,turn,shift,b.layers.get('alloy'));
    });
  }
  const model=b.finish('wreck');
  model.scale.copy(hull.scale);
  const drift=fragments(materials.alloy.envMap);
  drift.scale.set(.77,.71,.83);
  model.add(drift);
  const energy=addWreckEnergy(model,links);
  return {model,dispose(){energy.dispose();drift.material.dispose();}};
}
