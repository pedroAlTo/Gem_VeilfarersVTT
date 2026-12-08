import * as T from 'three';

export const sectors = ['fore','starboard','aft','port'];
// Share the curved panels and their materials across the fleet. Each panel spans
// both hemispheres, leaving only a narrow seam between its two neighbours.
export function createShields() {
  const panel = new T.SphereGeometry(1,24,28,3*Math.PI/4+.012,Math.PI/2-.024);
  const materials = new Map();
  function surface(color, depleted) {
    const key = color + ':' + depleted;
    if (!materials.has(key)) materials.set(key,new T.ShaderMaterial({
      transparent:true, depthWrite:false, toneMapped:false,
      uniforms:{ tint:{value:new T.Color(color)}, strength:{value:depleted ? .13 : 1} },
      vertexShader:`
        varying vec3 normalV, eye;
        varying vec2 coord;
        void main() {
          vec4 p=modelViewMatrix*vec4(position,1.);
          coord=uv;
          normalV=normalMatrix*normal;
          eye=isOrthographic ? vec3(0.,0.,1.) : -p.xyz;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        uniform vec3 tint;
        uniform float strength;
        varying vec3 normalV, eye;
        varying vec2 coord;
        void main(){
          float grazing=1.-abs(dot(normalize(normalV), normalize(eye)));
          float edge=min(coord.x,1.-coord.x);
          float seam=1.-smoothstep(.0,.012+fwidth(edge),edge);
          float rim=pow(clamp(grazing,0.,1.),2.5);
          float a=.048+.12*grazing+.55*rim+.42*seam;
          gl_FragColor=vec4(tint*(1.+.62*rim+.45*seam),min(a,.86)*strength);
          #include <colorspace_fragment>
        }`
    }));
    return materials.get(key);
  }

  function make(scale) {
    const group = new T.Group();
    group.name = 'Escudos';
    group.scale.set(...scale);
    sectors.forEach((arc,i)=>{
      const part = new T.Mesh(panel,surface(0x67deff,false));
      part.name=arc;
      part.rotation.y=-i*Math.PI/2;
      part.renderOrder=2;
      group.add(part);
    });
    return group;
  }
  function paint(group, {slots,enemy,highlight,exposed=[]}) {
    for (const [i,part] of group.children.entries()) {
      const color = exposed.includes(part.name) ? 0xff774a : highlight===part.name ? 0xffce65
        : enemy ? [0xfc739b,0xff9078,0xda679d,0xff9078][i] : [0x79faff,0x55caff,0x918dff,0x55caff][i];
      part.material=surface(color,slots?.[part.name]===0);
    }
  }
  return {make,paint,dispose(){panel.dispose();for(const m of materials.values()) m.dispose();}};
}
