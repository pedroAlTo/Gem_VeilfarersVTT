import * as T from 'three';

// Space debris left by a destroyed ship: scorched hull plates, a broken spar and a few embers,
// laid out the same way every time so all the table sees the same wreck. Faces +X like the ships.
const PLATES = [
  [.62,.02,.12, .5,.06,.34, .3,.9,.2], [-.3,.08,-.36, .62,.05,.28, -.4,.2,.7], [-.72,-.04,.3, .38,.07,.42, .9,-.3,.1],
  [.1,-.06,.48, .3,.05,.22, .2,1.4,-.5], [.2,.12,-.08, .44,.16,.3, .5,.4,.3], [-.95,.06,-.22, .28,.08,.2, -.6,.8,.9],
];
export function buildWreck() {
  const metal = new T.MeshStandardMaterial({ color:0x6b6570, roughness:.72, metalness:.55, flatShading:true });
  const burnt = new T.MeshStandardMaterial({ color:0x2e2a31, roughness:.9, metalness:.3, flatShading:true });
  const ember = new T.MeshBasicMaterial({ color:0xff8a3d, toneMapped:false });
  // The scene scales the outer group to the token size; the inner one sizes the debris to a corvette.
  const model = new T.Group(), field = new T.Group();
  model.name = 'wreck'; field.scale.setScalar(1.45); model.add(field);
  PLATES.forEach(([x,y,z,w,h,d,rx,ry,rz], i) => {
    const plate = new T.Mesh(new T.BoxGeometry(w,h,d), i % 2 ? burnt : metal);
    plate.position.set(x,y,z); plate.rotation.set(rx,ry,rz); field.add(plate);
  });
  const spar = new T.Mesh(new T.CylinderGeometry(.05,.07,1.3,6), metal);
  spar.position.set(-.1,0,.05); spar.rotation.set(.3,.2,1.35); field.add(spar);
  for (const [x,y,z,r] of [[.32,.1,-.1,.07],[-.5,.1,.18,.05],[.05,0,.42,.045],[-.82,.12,-.1,.04]]) {
    const rock = new T.Mesh(new T.IcosahedronGeometry(r,0), ember);
    rock.position.set(x,y,z); field.add(rock);
  }
  const dispose = () => { metal.dispose(); burnt.dispose(); ember.dispose(); };
  return { model, dispose };
}
