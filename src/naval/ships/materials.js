import * as T from 'three';

const finish = (layer, hex) => ({ layer, tint: new T.Color(hex) });
export const paint = hex => finish('paint', hex);
export const alloy = hex => finish('alloy', hex);
export const glass = hex => finish('glass', hex);
export const lamp = hex => finish('lamp', hex);
// Clear glass you can see through (a station's dome): drawn after the solid parts, never hiding them.
export const clear = hex => finish('clear', hex);

// A linear HDR sky supplies broad planet and nebula reflections even with a transparent map background.
// Three soft studio lights (v2.75: an overhead key and two long side strips) put crisp highlights
// on the chamfered chines and the round engines, so the hulls read as machined metal, not card.
const SOFTBOXES = [
  { centre: [.18, 1, -.42], size: [.42, .24], tint: [2.5, 2.38, 2.2] },
  { centre: [-1, .3, -.25], size: [.07, .75], tint: [1.25, 1.45, 1.75] },
  { centre: [1, .22, -.5], size: [.06, .7], tint: [1.1, 1.2, 1.5] },
].map(({ centre, size, tint }) => {
  const c = new T.Vector3(...centre).normalize(), side = new T.Vector3(0, 1, 0).cross(c).normalize(), up = c.clone().cross(side).normalize();
  return { c, side, up, size, tint };
});
function reflectionSky() {
  const width=512, height=256, pixels=new Uint16Array(width*height*4);
  const half=T.DataUtils.toHalfFloat, world=new T.Vector3();
  const soft=(value, edge)=>{const t=Math.min(1,Math.max(0,(edge-Math.abs(value))/(edge*.35)));return t*t*(3-2*t);};
  for(let y=0; y<height; y++) {
    const latitude=(y+.5)/height*Math.PI, dy=-Math.cos(latitude), ring=Math.sin(latitude);
    for(let x=0; x<width; x++) {
      const a=(x+.5)/width*Math.PI*2, dx=Math.cos(a)*ring, dz=Math.sin(a)*ring;
      // A curved atmospheric limb and broken cloud reflections on glossy surfaces.
      const altitude=-.37*dx+.33*dy+.87*dz-.72;
      const limb=Math.exp(-Math.abs(altitude)*65);
      const clouds=.5+.5*Math.sin(61*dy+3*Math.sin(23*dx+5*dz)+Math.sin(80*dz));
      const daylight=Math.max(0,.35+dy-.4*dx);
      const planet=daylight*(limb*3.4+T.MathUtils.smoothstep(altitude,-.04,.04)*(.56+.36*clouds));
      const sun=Math.pow(Math.max(0,.52*dx+.74*dy-.42*dz),28);
      const rim=Math.pow(Math.max(0,-.74*dx+.24*dy-.62*dz),12);
      const horizon=Math.pow(1-Math.abs(dy),15);
      // The direction three.js samples for this texel (equirectangular, world space).
      world.set(-dx,dy,-dz);
      let lr=0, lg=0, lb=0;
      for (const box of SOFTBOXES) {
        const along=world.dot(box.c); if (along<=.2) continue;
        const w=soft(world.dot(box.side)/along,box.size[0])*soft(world.dot(box.up)/along,box.size[1]);
        lr+=box.tint[0]*w; lg+=box.tint[1]*w; lb+=box.tint[2]*w;
      }
      const i=(y*width+x)*4;
      pixels[i]=half(.065+planet*.22+sun*5.0+rim*.70+horizon*.30+lr);
      pixels[i+1]=half(.077+planet*.52+sun*3.4+rim*.64+horizon*.34+lg);
      pixels[i+2]=half(.14+planet*.90+sun*2.5+rim*1.9+horizon*.49+lb);
      pixels[i+3]=half(1);
    }
  }
  const texture=new T.DataTexture(pixels,width,height,T.RGBAFormat,T.HalfFloatType);
  texture.mapping=T.EquirectangularReflectionMapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// A cool light along the silhouette (Fresnel), so a hull stands out against black space and its
// curved plates show their shape even on the side away from the sun.
function rimLit(material, strength) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 eye = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(normal, eye)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += vec3(0.46, 0.6, 0.95) * rim * ${strength.toFixed(3)} * (0.35 + 0.65 * diffuseColor.rgb);
      }`);
  };
  material.customProgramCacheKey = () => 'veil-rim-' + strength;
  return material;
}

function exhaustMaterial() {
  return new T.ShaderMaterial({
    vertexColors:true, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide, forceSinglePass:true,
    vertexShader:`
      varying vec2 along;
      varying vec3 tint;
      varying float facing;
      #include <morphtarget_pars_vertex>
      void main() {
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vec4 eye = modelViewMatrix * vec4(transformed, 1.0);
        vec3 viewDirection = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-eye.xyz);
        facing = abs(dot(normalize(normalMatrix * normal), viewDirection));
        if (uv.x > 1.5) {
          // Boost stretches the exhaust along X only. Measure across the nozzle.
          float size = normal.x * length(modelViewMatrix[1].xyz);
          eye.xy += (uv - vec2(2.5, .5)) * 6. * size;
          facing = smoothstep(-.4,.85,dot(-normalize(modelViewMatrix[0].xyz),viewDirection));
        }
        along = uv; tint = color;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader:`
      varying vec2 along;
      varying vec3 tint;
      varying float facing;
      void main() {
        if (along.x > 1.5) {
          vec2 offset = (along - vec2(2.5,.5)) * 2.;
          float r2 = dot(offset,offset);
          float glow = .48*exp(-5.*r2) + .62*exp(-32.*r2);
          gl_FragColor = vec4(mix(tint, vec3(1.), exp(-64.*r2)), glow * (.36+.64*facing));
          #include <colorspace_fragment>
          return;
        }
        float distance = along.x, radius = abs(along.y * 2.0 - 1.0);
        float width = mix(0.66, 0.30, distance);
        float envelope = exp(-3.0 * pow(radius / width, 2.0));
        float falloff = pow(1.0 - distance, 1.55);
        float core = exp(-22.0 * radius * radius) * falloff;
        float alpha = envelope * falloff * facing * 0.93;
        gl_FragColor = vec4(mix(tint, vec3(1.0), core * 0.65), alpha);
        #include <colorspace_fragment>
      }`,
  });
}

export function createHullMaterials() {
  const sky=reflectionSky();
  const materials = {
    paint: rimLit(new T.MeshPhysicalMaterial({ vertexColors:true, roughness:.68, metalness:.4, envMap:sky, envMapIntensity:.62 }), .32),
    alloy: rimLit(new T.MeshStandardMaterial({ vertexColors:true, roughness:.3, metalness:.7, envMap:sky, envMapIntensity:1 }), .26),
    glass: rimLit(new T.MeshPhysicalMaterial({ vertexColors:true, roughness:.1, metalness:.45, envMap:sky, envMapIntensity:1.3 }), .2),
    lamp: new T.MeshBasicMaterial({ vertexColors:true, toneMapped:false }),
    clear: new T.MeshStandardMaterial({ vertexColors:true, transparent:true, opacity:.2, roughness:.06, metalness:.2, envMap:sky, envMapIntensity:1.5, depthWrite:false, side:T.DoubleSide }),
    plume: exhaustMaterial(),
    outline: new T.LineBasicMaterial({ color:0x74dce7, transparent:true, opacity:.56, toneMapped:false, depthWrite:false }),
    beacon: new T.MeshBasicMaterial({ color:0xf4dec2, wireframe:true }),
  };
  return { materials, dispose() { Object.values(materials).forEach(material=>material.dispose()); sky.dispose(); } };
}
