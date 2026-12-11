import * as T from 'three';

const waveCode=`
uniform float swimPhase, swimAmplitude;
float wave(float x) {
  float tail=clamp((2.2-x)/4.85,0.,1.);
  return swimAmplitude*(.19+.57*tail)*sin(swimPhase+1.57*x);
}
float slope(float x) {return (wave(x+.005)-wave(x-.005))/.01;}
vec3 bend(vec3 p){
  float a=atan(slope(p.x)), c=cos(a), s=sin(a);
  return vec3(p.x-s*p.z,p.y,wave(p.x)+c*p.z);
}
vec3 bendNormal(vec3 p,vec3 n){
  float a=atan(slope(p.x));
  return vec3(cos(a)*n.x-sin(a)*n.z,n.y,sin(a)*n.x+cos(a)*n.z);
}
`;

function swimmingSkin(base, phase, amplitude) {
  const material = base.clone();
  material.customProgramCacheKey = () => base.customProgramCacheKey() + '-swimming';
  material.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer);
    shader.uniforms.swimPhase = phase;
    shader.uniforms.swimAmplitude = amplitude;
    shader.vertexShader = waveCode + shader.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=bendNormal(position,objectNormal);')
      .replace('#include <project_vertex>', 'transformed=bend(transformed);\n#include <project_vertex>');
    // Fine detail and eyes are sampled on the rest pose. Rotate the resulting normal with the skin.
    if (shader.fragmentShader.includes('vec3 fineNormal(')) {
      shader.vertexShader = 'varying vec3 swimRest;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nswimRest=position;');
      shader.fragmentShader = 'varying vec3 swimRest;\n' + waveCode + shader.fragmentShader
        .replace('normalMatrix * (n + strength * slope)', 'normalMatrix * bendNormal(swimRest,n + strength * slope)');
    }
  };
  return material;
}

export function faunaMotion(kind, object) {
  if (!['leviathan', 'voidKraken', 'starEater'].includes(kind)) return null;
  const swimming = kind === 'leviathan';
  const body = new T.Group();
  body.name = 'Fauna body';
  body.add(...object.children.slice());
  object.add(body);
  if (kind === 'voidKraken') body.rotation.y = Math.PI;
  const phase = {value: 0}, amplitude = {value: 0}, originals = new Map();
  if (swimming) body.traverse(mesh => {
    if (!mesh.isMesh) return;
    originals.set(mesh, mesh.material);
    mesh.material = swimmingSkin(mesh.material, phase, amplitude);
  });
  const resetSwim = () => { amplitude.value = 0; body.position.z = 0; };
  return {
    resetSwim,
    start(length) {
      const duration = Math.min(7800, 900 + length * 950);
      const stride = Math.min(1, length / 1.5);
      const advances = duration / 7550 * stride * 2 * Math.PI;
      const startRoll = body.rotation.x, startPhase = phase.value;
      const startOffset = body.position.z, startAmplitude = amplitude.value;
      return {duration, sample(t, travel) {
        if (swimming) {
          const rise = T.MathUtils.smoothstep(t, 0, .15);
          const settle = 1 - T.MathUtils.smoothstep(t, .85, 1);
          phase.value = startPhase + travel * advances * 1.65;
          amplitude.value = T.MathUtils.lerp(startAmplitude, stride, rise) * settle;
          body.position.z = T.MathUtils.lerp(startOffset, stride * .54 * Math.sin(phase.value + 2.6), rise) * settle;
        } else {
          body.rotation.x = startRoll + travel * advances * (kind === 'voidKraken' ? 1.12 : .72);
        }
      }};
    },
    dispose() {
      for (const [mesh, base] of originals) {
        mesh.material.dispose();
        mesh.material = base;
      }
      object.add(...body.children.slice());
      object.remove(body);
    }
  };
}
