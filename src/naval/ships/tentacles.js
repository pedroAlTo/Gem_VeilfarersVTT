import * as T from 'three';

// Each appendage spans several batched materials (skin, suckers, markings).
// Record just the vertices added between its root and the last attachment.
export function beginArm(builder) {
  const starts = new Map(Array.from(builder.layers, ([key, layer]) => [key, layer.position.length / 3]));
  return (rings, angle, index, kraken) => {
    const spans = [];
    for (const [layer, data] of builder.layers) {
      const first = starts.get(layer) ?? 0, end = data.position.length / 3;
      if (end > first) spans.push({layer, first, end});
    }
    return {rings, angle, index, kraken, spans};
  };
}

// A travelling bend is a weighted sum of sine and cosine poses. Two wave
// speeds alternate around the animal. Integrate small rotations down the
// centreline so that each tip follows its root, including the curled ends.
function bend({rings, angle, index, kraken}, phase) {
  const side = new T.Vector3(0, Math.cos(angle), -Math.sin(angle));
  const radial = new T.Vector3(0, Math.sin(angle), Math.cos(angle));
  const offset = new T.Vector3(), segment = new T.Vector3();
  const frames = [];
  for (let i=0; i<rings.length; i++) {
    const t=i/(rings.length-1);
    const strength=T.MathUtils.smoothstep(t,.07,.85)*(kraken ? .45 : .31);
    const wave=phase+index*2.39-t*(kraken ? 5.2 : 4.3);
    const turn=side.clone().multiplyScalar(strength*Math.sin(wave))
      .addScaledVector(radial, .52*strength*Math.cos(wave));
    if (i) {
      segment.subVectors(rings[i].p,rings[i-1].p);
      offset.add(turn.clone().lerp(frames[i-1].turn,.5).cross(segment));
    }
    const rot=new T.Quaternion().setFromAxisAngle(turn.clone().normalize(),turn.length());
    frames.push({turn,rot,offset:offset.clone()});
  }
  return frames;
}

export function bakeArms(model, arms) {
  const v=new T.Vector3(), n=new T.Vector3();
  for (const arm of arms) {
    const poses=[bend(arm,0),bend(arm,Math.PI/2)];
    for (const {layer,first,end} of arm.spans) {
      const g=model.getObjectByName(layer).geometry;
      const {position,normal}=g.attributes;
      if (!g.morphAttributes.position) {
        g.morphTargetsRelative=true;
        const targets=()=>Array.from({length:4},()=>new T.BufferAttribute(new Float32Array(position.count*3),3));
        g.morphAttributes.position=targets();
        if (layer!=='lamp') g.morphAttributes.normal=targets();
      }
      for (let i=first;i<end;i++) {
        v.fromBufferAttribute(position,i);
        let nearest=0, best=Infinity;
        for (let k=0;k<arm.rings.length;k++) {
          const d=v.distanceToSquared(arm.rings[k].p);
          if (d<best) { best=d; nearest=k; }
        }
        for (let j=0;j<2;j++) {
          const slot=2*(arm.index%2)+j;
          const {rot,offset}=poses[j][nearest], pivot=arm.rings[nearest].p;
          v.fromBufferAttribute(position,i).sub(pivot).applyQuaternion(rot).add(pivot).add(offset);
          v.sub(n.fromBufferAttribute(position,i));
          g.morphAttributes.position[slot].setXYZ(i,v.x,v.y,v.z);
          if (g.morphAttributes.normal) {
            v.fromBufferAttribute(normal,i).applyQuaternion(rot);
            v.sub(n.fromBufferAttribute(normal,i));
            g.morphAttributes.normal[slot].setXYZ(i,v.x,v.y,v.z);
          }
        }
      }
    }
  }
  for (const mesh of model.children) {
    const g=mesh.geometry;
    if (!g.morphAttributes.position) continue;
    mesh.updateMorphTargets();
    // Raycasting and shadow culling must also include the moving tips.
    g.computeBoundingSphere();
  }
}

// Capture the existing meshes before faunaMotion parents them to the rolling body.
// Geometry is shared by the fleet, while phase and morph weights belong to each contact.
export function tentacleMotion(model, kind, distant) {
  const parts=model.children.map(mesh=>({mesh,near:mesh.geometry}));
  const kraken=kind==='voidKraken', seed=model.id*2.39;
  const frustum=new T.Frustum(), projection=new T.Matrix4(), bounds=new T.Sphere();
  let far=false, phase=0, effort=0, last;
  function sample(seconds, strength=0) {
    const t=seconds*(kraken ? 1.15 : .92), amplitude=.55+.45*strength;
    const a=seed+t, b=seed+.81*t;
    const x=amplitude*Math.cos(a), y=amplitude*Math.sin(a);
    const z=amplitude*Math.cos(b), w=amplitude*Math.sin(b);
    for(const {mesh} of parts) {
      const weights=mesh.morphTargetInfluences;
      if(!weights) continue;
      weights[0]=x; weights[1]=y; weights[2]=z; weights[3]=w;
    }
  }
  function setDetail(pixels) {
    // Separate thresholds prevent flicker when zoom settles near the boundary.
    const low=pixels < (far ? 185 : 145);
    if(low===far) return;
    far=low;
    const reduced=far && distant();
    for(const {mesh,near} of parts) {
      mesh.geometry=far ? reduced.getObjectByName(mesh.name).geometry : near;
      mesh.morphTargetInfluences=mesh.morphTargetDictionary=undefined;
      mesh.updateMorphTargets();
    }
    sample(phase,effort);
  }
  function update(camera, height, now, travelling, reducedMotion) {
    const dt=Math.max(0,Math.min(.1,(now-(last??now))*.001));
    last=now;
    if(!model.visible) return false;
    const diameter=(kraken ? 4.5 : 3.75)*model.scale.x;
    bounds.set(model.position,diameter*.72);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    if(!frustum.intersectsSphere(bounds)) return false;
    const depth=camera.isPerspectiveCamera ?
      Math.max(camera.near,-bounds.center.applyMatrix4(camera.matrixWorldInverse).z) : 1;
    const pixels=.5*height*camera.projectionMatrix.elements[5]*diameter/depth;
    setDetail(pixels);
    if(reducedMotion || pixels<40) return false;
    effort+=((travelling ? 1 : 0)-effort)*(1-Math.exp(-4*dt));
    phase+=dt*(1+.58*effort);
    sample(phase,effort);
    return true;
  }
  return {sample,update,setDetail,get far(){return far;}};
}
