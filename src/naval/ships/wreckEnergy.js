import * as T from 'three';
import { lightningPaths } from '../../lightning.js';

export function addWreckEnergy(model,links){
  // One shared mesh per hull, including both the forked arcs and the trails
  // of sparks. Endpoints are local to the wreck so they follow every drag.
  const positions=[],deltas=[],params=[],uv=[],indices=[];
  let seed=723;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function ribbon(start,delta,width,delay,sparkLife=0){
    const base=positions.length/3;
    for(const u of [0,1])for(const v of [-1,1]){
      positions.push(start.x,start.y,start.z);
      deltas.push(delta.x,delta.y,delta.z);
      params.push(width,delay,sparkLife);
      uv.push(u,v);
    }
    indices.push(base,base+1,base+2,base+2,base+1,base+3);
  }
  links.forEach(([a,b],i)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const along=end.clone().sub(start).divideScalar(180);
    // Bow out from the breach; a straight span sits inside the torn plates.
    const lift=new T.Vector3(0,[.26,.16,.28,-.16][i],[.04,-.26,.24,.31][i]);
    const across=new T.Vector3(0,1,0).cross(along).normalize()
      .applyAxisAngle(along.clone().normalize(),i*1.7-1.25).multiplyScalar(Math.max(.005,along.length()*1.28));
    const point=p=>start.clone().addScaledVector(along,p.x).addScaledVector(across,p.y)
      .addScaledVector(lift,Math.sin(Math.PI*Math.min(1,p.x/180)));
    const {mainPoints,branches}=lightningPaths(0,0,180,0,random);
    const delay=[0,1.27,2.1,3.52][i];
    for(const path of [mainPoints,...branches]){
      let last=point(path[0]);
      for(const p of path.slice(1)){
        const next=point(p);
        ribbon(last,next.clone().sub(last),path===mainPoints ? .047 : .031,delay);
        last=next;
      }
    }
    // Ballistic trails drift out from each torn end in zero gravity.
    const junction=point(mainPoints[7]);
    for(let k=0;k<24;k++){
      const angle=random()*2*Math.PI,y=random()*2-1,r=Math.sqrt(1-y*y);
      const travel=new T.Vector3(Math.cos(angle)*r,y,Math.sin(angle)*r).multiplyScalar(.22+.57*random());
      ribbon(k%3===0?junction:k%2?start:end,travel,.015+.009*random(),delay+.14*random(),.43+.46*random());
    }
  });
  const geometry=new T.BufferGeometry();
  for(const [name,values] of [['position',positions],['delta',deltas],['params',params],['uv',uv]]){
    geometry.setAttribute(name,new T.Float32BufferAttribute(values,name==='uv'?2:3));
  }
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=1;
  const material=new T.ShaderMaterial({
    uniforms:{phase:{value:0}},transparent:true,side:T.DoubleSide,forceSinglePass:true,
    depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float phase;
      attribute vec3 delta,params;
      varying vec2 trail;
      varying float strength,spark;
      void main(){
        float age=mod(phase-params.y,4.7);
        spark=step(.01,params.z);
        float t=age/max(.01,params.z);
        float arc=smoothstep(0.,.065,age)*(1.-smoothstep(.16,.53,age));
        strength=mix(arc,smoothstep(0.,.1,t)*(1.-smoothstep(.24,1.,t)),spark);
        trail=uv;
        if(strength<=0.){gl_Position=vec4(0.,0.,2.,1.);return;}
        float along=mix(uv.x,max(0.,t-(1.-uv.x)*.13),spark);
        vec4 view=modelViewMatrix*vec4(position+delta*along,1.);
        vec2 axis=(mat3(modelViewMatrix)*delta).xy;
        axis/=max(.0001,length(axis));
        float w=params.x*length(modelViewMatrix[0].xyz);
        view.xy+=w*(vec2(-axis.y,axis.x)*uv.y+axis*(uv.x-.5)*.24);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec2 trail;
      varying float strength,spark;
      void main(){
        float d=trail.y*trail.y;
        float core=exp(-d*82.);
        float glow=.12*exp(-d*4.)+.66*exp(-d*31.);
        float opacity=strength*(1.-smoothstep(.20,1.,abs(trail.y)));
        float endFade=1.-smoothstep(.33,.51,abs(trail.x-.5));
        vec3 hue=mix(vec3(.01,.73,1.),vec3(1.,.34,.05),spark);
        gl_FragColor=vec4(hue*glow+core*vec3(.86,.95,1.),opacity*mix(.65+.35*endFade,trail.x,spark));
        #include <colorspace_fragment>
      }`
  });
  const energy=new T.Mesh(geometry,material);
  energy.name='residualEnergy';
  energy.userData.noPick=true;
  model.add(energy);
  return material;
}

export function setWreckEnergy(model,on){
  // Only change visibility on this scene instance. Materials are shared.
  model.traverse(part=>{
    if(part.name==='residualEnergy'||part.name==='lamp'||part.userData.ember)part.visible=on;
  });
}
