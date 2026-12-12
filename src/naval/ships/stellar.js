import * as T from 'three';
import { noise, pixels, terrain } from './regolith.js';

// Independent channels for convection, magnetic filaments, fine cells and
// active regions. All four are sampled on the sphere, including the poles.
function plasmaField(seed){
  const w=1024,h=w/2,data=new Uint8ClampedArray(w*h*4);
  for(let j=0;j<h;j++){
    const latitude=Math.PI*((j+.5)/h-.5),r=Math.cos(latitude),y=Math.sin(latitude);
    for(let i=0;i<w;i++){
      const a=i/w*2*Math.PI,x=r*Math.cos(a),z=r*Math.sin(a),k=4*(j*w+i);
      const eddy=terrain(x,y,z,4.2,seed,5);
      const drift=terrain(z,x,y,8,7,4)-.45;
      const u=x+.19*eddy, v=y+.16*drift, t=z+.2*drift;
      const flux=terrain(u,v,t,12,25,5);
      const cells=noise(u*117,v*111,t*135);
      data[k]=255*flux;
      data[k+1]=255*Math.exp(-30*Math.abs(flux-.53));
      data[k+2]=255*cells;
      data[k+3]=255*eddy;
    }
  }
  return pixels(data,w,h,true);
}

const vertexShader=`
  varying vec3 local, eye;
  varying vec2 coord;
  void main(){
    local=position; coord=uv;
    vec4 view=modelViewMatrix*vec4(position,1.);
    eye=(isOrthographic?vec3(0.,0.,1.):-view.xyz)*mat3(modelViewMatrix);
    gl_Position=projectionMatrix*view;
  }`;
const common=`
  varying vec3 local, eye;
  varying vec2 coord;
  uniform sampler2D field;
  uniform vec3 hot, warm, cold;
`;
const surfaceShader=common+`
  void main(){
    vec4 f=texture2D(field,coord);
    vec2 uv=coord+vec2(f.a,f.r)*.008;
    float granules=texture2D(field,vec2(uv.x*3.,uv.y)).b;
    float mu=clamp(dot(normalize(local),normalize(eye)),0.,1.);
    float activeRegion=smoothstep(.57,.84,f.a+.18*(f.r-.5));
    float lanes=f.g*(.08+activeRegion*.37);
    float temperature=.19+.53*f.r+.21*(f.b-.5)+.2*(granules-.5)+lanes+.18*activeRegion;
    float spots=smoothstep(.72,.81,f.a*.84+f.r*.16);
    vec3 surface=mix(cold,warm,smoothstep(.13,.5,temperature));
    surface=mix(surface,hot,smoothstep(.50,.83,temperature));
    surface*=mix(vec3(.65,.32,.23),vec3(1.),pow(mu,.73));
    surface*=1.-.94*spots;
    surface+=warm*.62*pow(1.-mu,8.)*(f.b+.6);
    gl_FragColor=vec4(surface,1.);
    #include <colorspace_fragment>
  }`;

// Back faces fall behind the opaque photosphere. Measure the actual
// distance of the sightline to the centre, also in orthographic view.
const coronaShader=common+`
  void main(){
    vec3 ray=normalize(eye);
    vec3 closest=local-ray*dot(ray,local);
    vec3 n=normalize(closest);
    float d=max(0.,length(closest)/1.6-1.);
    vec2 p=vec2(atan(n.z,n.x)*.15915494+.5,asin(clamp(n.y,-1.,1.))*.31830989+.5);
    vec4 a=texture2D(field,p+vec2(d*.035,0.));
    float plume=texture2D(field,vec2(2.*p.x+a.r*.012,p.y+d*.054)).b;
    float rays=.15+1.6*a.r*a.r+.52*plume;
    float bright=exp(-d*32./rays)*(.48+a.g)+.42*exp(-d*6./rays);
    vec3 color=mix(cold,warm,.6)*bright+warm*.11*exp(-d*2.8);
    gl_FragColor=vec4(color,1.-smoothstep(.59,.98,d));
    #include <colorspace_fragment>
  }`;

// Staggered bundles of strands, each following a tilted magnetic loop.
// Fade both the sparse outer filaments and their high, cooling tips.
function prominences(tone,seed){
  const positions=[],colors=[];
  const tint=new T.Color(tone.glow);
  const random=(i,j)=>noise(i*3.23,j*2.14,seed);
  for(let i=0;i<27;i++){
    const a=2.4*i+seed, b=(i+.5)*2/27-1, r=Math.sqrt(1-b*b);
    const radial=new T.Vector3(r*Math.cos(a),b,r*Math.sin(a));
    const tangent=new T.Vector3(-Math.sin(a),0,Math.cos(a));
    const side=radial.clone().cross(tangent);
    const size=.048+.32*random(i,3)**2;
    const tilt=(random(i,7)-.5)*1.3;
    for(let n=0;n<21;n++){
      const width=random(i+n,11)-.5, height=1+.64*width;
      const flux=.09+.26*random(i+n,5);
      for(let j=0;j<21;j++)for(const t of [j/21,(j+1)/21]){
        const arch=Math.sin(Math.PI*t), curl=Math.cos(Math.PI*t);
        const kink=noise(6*t,i,n*.18)-.5;
        const point=radial.clone().multiplyScalar(1.565+size*(arch*height+.15*kink))
          .addScaledVector(tangent,size*(.71*curl+.16*kink+tilt*arch))
          .addScaledVector(side,size*(width*.5+arch*.38*curl+tilt*.3));
        positions.push(...point.toArray());
        colors.push(...tint.toArray(),flux*(1-.63*arch)*(.77+kink));
      }
    }
  }
  const lines=new T.BufferGeometry();
  lines.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  lines.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  return new T.LineSegments(lines,new T.LineBasicMaterial({
    vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false
  }));
}

export function stellarPlasma(tone){
  const seed=tone.glow%61;
  const map=plasmaField(seed);
  const uniforms={field:{value:map},cold:{value:new T.Color(tone.cool)},
    warm:{value:new T.Color(tone.core)},hot:{value:new T.Color(tone.hot)}};
  const body=new T.Mesh(new T.SphereGeometry(1.6,112,72),
    new T.ShaderMaterial({vertexShader,fragmentShader:surfaceShader,uniforms}));
  const corona=new T.Mesh(new T.SphereGeometry(3.2,64,40),new T.ShaderMaterial({
    vertexShader,fragmentShader:coronaShader,uniforms,side:T.BackSide,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending
  }));
  const arcs=prominences(tone,seed);
  corona.userData.noPick=arcs.userData.noPick=true;
  const light=new T.PointLight(tone.light,34,36,1.3);
  const model=new T.Group();
  model.name='star';
  model.add(body,corona,arcs,light);
  return {model,dispose(){map.dispose();body.material.dispose();corona.material.dispose();arcs.material.dispose();}};
}
