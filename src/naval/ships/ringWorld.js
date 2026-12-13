import * as T from 'three';
import { noise, pixels } from './regolith.js';

// Optical depth across the faint C ring, opaque B ring, Cassini division
// and striated A ring. Both passes sample the same radial profile.
function iceBands(){
  const w=2048, data=new Uint8ClampedArray(w*4);
  const smooth=T.MathUtils.smoothstep;
  for(let i=0;i<w;i++){
    const u=i/w, k=i*4;
    const dust=noise(52*u,2,7)*.4+noise(170*u,3,9)*.3+noise(723*u,7,9)*.3;
    const b=smooth(u,.215,.228)*(1-smooth(u,.615,.619));
    const a=smooth(u,.672,.676)*(1-smooth(u,.951,.962));
    const c=smooth(u,.03,.18)*(1-smooth(u,.215,.225));
    const outer=.57*Math.exp(-(((u-.986)*620)**2));
    const opacity=(b*.97+a*.73+c*.34+outer+.047)*(.56+.8*dust);
    const gap=Math.abs(u-.862)<.004 || Math.abs(u-.921)<.002;
    const brightness=(.6+.58*dust+.14*b-.15*c);
    data[k]=245*brightness;
    data[k+1]=(219+8*a-17*c)*brightness;
    data[k+2]=(186+26*a-26*c)*brightness;
    data[k+3]=255*(gap?.02:opacity)*smooth(u,.005,.052)*(1-smooth(u,.99,1));
  }
  const map=pixels(data,w,1);
  map.wrapS=T.ClampToEdgeWrapping; map.anisotropy=1;
  return map;
}

// The gas and orbital plane use the same local coordinates. Transform the
// fleet key light into that frame so the shadows survive zoom and rotation.
const vertexShader=`
  varying vec3 local, sun, eye;
  varying vec2 coord;
  void main(){
    local=position; coord=uv;
    sun=normalize(vec3(2.6,3.5,6.6)*mat3(modelMatrix));
    vec4 view=modelViewMatrix*vec4(position,1.);
    eye=(isOrthographic?vec3(0.,0.,1.):-view.xyz)*mat3(modelViewMatrix);
    gl_Position=projectionMatrix*view;
  }`;
const common=`
  varying vec3 local, sun, eye;
  varying vec2 coord;
  uniform sampler2D bands;
  vec4 ice(float radius){
    float u=(radius-2.14)/1.96;
    return textureLod(bands,vec2(u,.5),log2(max(1.,fwidth(u)*2048.)));
  }`;

export function ringWorld(map){
  const bands=iceBands();
  const globe=new T.ShaderMaterial({vertexShader, uniforms:{bands:{value:bands},sky:{value:map}},
    fragmentShader:common+`
    uniform sampler2D sky;
    void main(){
      vec3 n=normalize(local);
      float incidence=dot(n,sun);
      float altitude=-local.y/(abs(sun.y)<.001?.001:sun.y);
      float radius=length((local+sun*altitude).xz);
      float shadow=ice(radius).a*step(0.,altitude)*step(2.14,radius)*step(radius,4.1);
      float diffuse=pow(max(0.,incidence+.06),.65)*smoothstep(-.06,.12,incidence)*(1.-.84*shadow);
      float limb=pow(1.-clamp(dot(n,normalize(eye)),0.,1.),3.);
      vec3 day=texture2D(sky,coord).rgb;
      vec3 reflected=vec3(.030,.051,.098)*(1.-abs(n.y));
      vec3 color=day*(reflected+diffuse*1.23)+limb*vec3(.58,.68,.85)*(.035+.47*diffuse);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`});
  const disk=new T.ShaderMaterial({vertexShader,uniforms:{bands:{value:bands}},
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    fragmentShader:common+`
    void main(){
      vec4 grain=ice(length(local.xz));
      float dist=length(local-sun*min(0.,dot(local,sun)));
      float sunlight=smoothstep(1.63,1.89,dist);
      float scatter=.63+.42*sqrt(abs(sun.y));
      vec3 color=grain.rgb*mix(vec3(.032,.045,.072),vec3(scatter),sunlight);
      gl_FragColor=vec4(color,grain.a);
      #include <colorspace_fragment>
    }`});
  const model=new T.Group(), system=new T.Group();
  model.name='planet';
  const body=new T.Mesh(new T.SphereGeometry(1.8,96,64).scale(1,.907,1),globe);
  const rings=new T.Mesh(new T.RingGeometry(2.14,4.1,220,1).rotateX(-Math.PI/2),disk);
  rings.name='rings'; rings.userData.noPick=true;
  system.rotation.set(-.04,0,.37);
  system.add(body,rings);
  model.add(system);
  return {model,dispose(){map.dispose();bands.dispose();globe.dispose();disk.dispose();}};
}
