import * as T from 'three';
import { addWreckEnergy } from './wreckEnergy.js';
import { HullBuilder } from './geometry.js';
import { alloy, lamp, paint } from './materials.js';
import { sweep, vein, bead } from './sculpt.js';

const obsidian=alloy(0x191927), ribs=alloy(0x4c5265), gold=alloy(0xd69c54);
const face=paint(0x597984), porcelain=paint(0xd7d3b9), dark=paint(0x30374c);
const remnant=lamp(0x54f3dc);
const tau=2*Math.PI;

// A torn annular gallery. The two lips have different radii so the exposed
// section has thickness even when viewed straight through the missing core.
function gallery(b,x,r,start,arc,finish,tilt=0) {
  const count=Math.ceil(48*arc/tau);
  const point=(a,d,depth)=>[x+depth+tilt*Math.sin(a), r*d*Math.cos(a),r*d*Math.sin(a)];
  for(let i=0;i<count;i++){
    const a=start+arc*i/count, c=start+arc*(i+1)/count;
    const edge=(f,d,h,e,k,out)=>b.plate(f,[point(a,d,h),point(c,d,h),point(c,e,k),point(a,e,k)],out);
    const y=Math.cos((a+c)/2),z=Math.sin((a+c)/2);
    edge(finish,1,-.052,1,.052,[0,y,z]);
    edge(obsidian,.84,-.052,.84,.052,[0,-y,-z]);
    for(const s of [-1,1]){
      edge(i%6===0?gold:ribs,.84,s*.052,.96,s*.066,[s,0,0]);
      edge(gold,.96,s*.066,1,s*.052,[s,0,0]);
    }
    if(i%4===0)b.strut(i%12===0?remnant:gold,point(a,1.005,-.05),point(a,1.005,.05),.012);
  }
  for(const a of [start,start+arc]){
    const s=a===start?-1:1;
    b.plate(ribs,[point(a,1,-.052),point(a,.84,-.052),point(a,.84,.052),point(a,1,.052)],
      [0,-s*Math.sin(a),s*Math.cos(a)]);
  }
}

// Plates peel away from a hollow spine. Stagger the broken ends individually
// so neither fracture reads as a clean cut, even from the tactical camera.
function fracture(b,side,links){
  const n=14;
  for(let i=0;i<n;i++){
    const a=tau*i/n, y=Math.cos(a), z=Math.sin(a);
    const torn=.49+.21*Math.sin(i*12.7+side*2)+.07*Math.cos(i*3.1);
    const point=(x,r,angle)=>[side*x,r*Math.cos(angle)+side*.09,r*Math.sin(angle)-side*.09];
    const band=(d,r)=>[point(d,r,a-.21),point(d+.08*Math.sin(i*3+side),r,a+.21)];
    const shell=[band(torn,.46),band(.87,.54),band(1.37,.35)];
    for(let k=1;k<shell.length;k++){
      const [p,q]=shell[k-1], [u,v]=shell[k];
      b.plate(i%3===0?porcelain:i%2?dark:face,[p,q,v,u],[0,y,z]);
      b.strut(gold,p,u,.011);
      b.strut(ribs,q,v,.018);
    }
    const root=point(1.27,.23,a);
    const end=point(torn+.02,.34,a+.09);
    if(i%4===0)links[i/4].push(end);
    b.strut(obsidian,root,end,.062,8);
    b.strut(ribs,point(.94,.38,a),point(torn-.09,.4,a+.18),.022);
    if(i%3===1)b.strut(remnant,point(.78,.385,a),point(.91,.36,a),.014);
    if(i%4===0)vein(b,ribs,[root,end,point(torn-.08,.22,a-.13),point(torn-.25,.29,a-.2)],.009);
  }
}

function relic(b,links) {
  // Forked prow and smaller, displaced tail. A broken astrolabe straddles the breach.
  for(const side of [-1,1]) fracture(b,side,links);
  gallery(b,-.95,.83,.33,tau-.85,dark,.24);
  gallery(b,-.91,1.04,1.61,4.52,face,.27);
  gallery(b,.87,.68,-1.34,4.73,porcelain,-.16);
  gallery(b,.97,.77,3.8,1.82,dark,-.16);
  for(const s of [-1,1]){
    sweep(b,porcelain,[[.68,.22,s*.45,.032],[1.24,.19,s*.47,.152,.19],
      [1.93,.11,s*.51,.135,.12],[2.65,.085,s*.29,.086,.07],[3.25,.04,s*.08,.006]],28);
    vein(b,gold,[[.7,.24,s*.45],[1.23,.38,s*.47],[1.93,.23,s*.51],[2.65,.155,s*.29],[3.21,.05,s*.085]],.014);
    sweep(b,face,[[-3.04,-.24,s*.78,.005],[-2.65,-.13,s*.53,.139,.11],
      [-1.76,-.15,s*.38,.225,.245],[-1.28,-.04,s*.42,.16,.17],[-1.03,0,s*.68,.03]]);
    sweep(b,dark,[[-2.86,-.16,s*.24,.016],[-2.13,-.08,s*.18,.18,.23],[-1.35,-.1,s*.24,.17,.22]]);
    for(let i=0;i<5;i++){
      const x=-1.52-i*.155;
      b.strut(gold,[x,.04,s*.18],[x-.2,.09,s*(.42+.013*i)],.019);
    }
    // Long split dorsal and ventral fins.
    sweep(b,gold,[[-2.83,-.1+s*.66,.08,.008],[-2.06,-.1+s*.43,.08,.052,.09],
      [-1.5,-.1+s*.28,.08,.1,.11],[-1.04,-.1+s*.5,.08,.025]]);
  }
  sweep(b,dark,[[.85,.1,-.08,.32,.28],[1.36,.1,0,.4,.32],[1.96,.07,0,.21,.17],[2.67,.04,0,.008]]);
  sweep(b,obsidian,[[-2.81,-.15,.1,.06],[-1.92,-.1,.07,.45,.32],[-1.04,-.1,.08,.36,.33]]);
  bead(b,gold,[1.44,.37,0],.36,.098,.16);
  bead(b,obsidian,[1.44,.39,0],.31,.1,.125);
  bead(b,remnant,[1.44,.476,0],.131,.019,.032);
  for(let i=0;i<9;i++){
    const a=tau*i/9;
    b.strut(ribs,[-1.1,.44*Math.cos(a),.44*Math.sin(a)],[-.95+.27*Math.sin(a),.93*Math.cos(a),.93*Math.sin(a)],.025);
  }
}

// A single draw for all fragments. Each vertex carries its shard's centre
// and phase. The whole cloud stays local to the Keeper's transform.
export function fragments(sky){
  const b=new HullBuilder({}), centres=[];
  const seed=n=>Math.abs(Math.sin(n*76.831+35.07)*1741.07)%1;
  for(let i=0;i<88;i++){
    const a=i*2.4, radius=.18+seed(i)*1.24;
    const x=(seed(i+8)-.5)*(radius>.75?4.5:1.42);
    const center=[x,radius*Math.cos(a)*.78,radius*Math.sin(a)];
    const size=.012+seed(i+20)**3*.13;
    const shape=i%3===0 ? new T.TetrahedronGeometry(size).scale(.7,.44,1)
      : new T.BoxGeometry(size*2,size*.21,size*(.28+seed(i+5))).toNonIndexed();
    const p=shape.attributes.position;
    for(let j=0;j<p.count;j++)p.setX(j,p.getX(j)+p.getZ(j)*.55);
    shape.computeVertexNormals();
    shape.rotateY(a).rotateZ(i).translate(...center);
    for(let j=0;j<shape.attributes.position.count;j++)centres.push(...center,i);
    b.add(alloy([0xc28b47,0x597984,0x60637a,0xd7d3b9,0x383b50][i%5]),shape);
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.65,envMap:sky,envMapIntensity:.48});
  const time={value:0};
  material.onBeforeRender=()=>{time.value=performance.now()*.001;};
  material.onBeforeCompile=shader=>{
    shader.uniforms.driftTime=time;
    shader.vertexShader='uniform float driftTime; attribute vec4 shard;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float phase=shard.w*2.4;
        float age=driftTime*(.083+.012*mod(shard.w,9.));
        float angle=phase+age*1.9;
        vec3 axis=normalize(vec3(cos(phase),.54,sin(phase)));
        mat3 skew=mat3(0.,axis.z,-axis.y,-axis.z,0.,axis.x,axis.y,-axis.x,0.);
        mat3 spin=mat3(1.)+sin(angle)*skew+(1.-cos(angle))*skew*skew;
        objectNormal=spin*objectNormal;
      `)
      .replace('#include <begin_vertex>',`
        vec3 offset=vec3(.11*sin(age+phase),.16*cos(age+phase),.18*sin(age*.8-phase));
        vec3 transformed=shard.xyz+spin*(position-shard.xyz)+offset;
      `);
  };
  const layer=b.layers.get('alloy');
  const g=new T.BufferGeometry();
  for(const name of ['position','normal','color'])g.setAttribute(name,new T.Float32BufferAttribute(layer[name],3));
  g.setAttribute('shard',new T.Float32BufferAttribute(centres,4));
  g.computeBoundingSphere();
  g.boundingSphere.radius+=.55;
  const mesh=new T.Mesh(g,material);
  mesh.name='drift';
  return mesh;
}

export function buildDerelict(materials){
  const b=new HullBuilder(materials);
  const links=[[],[],[],[]];
  relic(b,links);
  // Bake the list into the hull before the occlusion volume is sampled.
  // Leave the token pivot in the gap so both halves always move together.
  const aft=new T.Euler(.33,-.21,.16), bow=new T.Euler(-.15,.06,-.07);
  const left=new T.Vector3(-.44,-.17,0), right=new T.Vector3(.44,.17,0);
  const list=(v,x)=>v.applyEuler(x<0?aft:bow).add(x<0?left:right);
  for(const p of links.flat())list(new T.Vector3(...p),p[0]).toArray(p);
  for(const [name,{position,normal,color}] of b.layers){
    const v=new T.Vector3();
    for(let i=0;i<position.length;i+=3){
      const x=position[i], turn=x<0?aft:bow;
      list(v.fromArray(position,i),x);
      v.toArray(position,i);
      v.fromArray(normal,i).applyEuler(turn).toArray(normal,i);
      if(name!=='lamp'){
        const char=.14+.86*T.MathUtils.smoothstep(Math.abs(x),.31,.91);
        for(let j=0;j<3;j++)color[i+j]*=char;
      }
    }
  }
  const model=b.finish('Pecio precursor');
  const cloud=fragments(materials.alloy.envMap);
  model.add(cloud);
  const energy=addWreckEnergy(model,links);
  return {model,dispose(){energy.dispose();cloud.material.dispose();}};
}
