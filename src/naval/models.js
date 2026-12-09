import * as T from 'three';
import { createHullMaterials } from './ships/materials.js';
import { buildVagrantStar } from './ships/vagrantStar.js';
import { buildCrimsonSkarrh } from './ships/crimsonSkarrh.js';
import { buildFighter } from './ships/fighter.js';
import { buildWreck } from './ships/wreck.js';

// Geometry, materials and the plating tile belong to this encounter. Contacts only own their transforms.
export function createShipModels() {
  const { materials, dispose } = createHullMaterials();
  const freighter = buildVagrantStar(materials);
  const templates = new Map([['freighter',freighter.model]]);
  let wreckMaterials = null;
  function contact(kind) {
    if (!templates.has(kind)) {
      let model;
      if (kind === 'fighter') model = buildFighter(materials);
      else if (kind === 'ship') model = buildCrimsonSkarrh(materials).model;
      else if (kind === 'wreck') { const wreck = buildWreck(); model = wreck.model; wreckMaterials = wreck.dispose; }
      else model = new T.Mesh(new T.OctahedronGeometry(.25),materials.beacon);
      templates.set(kind,model);
    }
    return templates.get(kind).clone();
  }
  return {
    own: freighter.model.clone(),
    ghost: freighter.outline,
    contact,
    dispose() {
      if (!templates.size) return;
      for (const template of templates.values()) template.traverse(part => part.geometry?.dispose());
      freighter.outline.geometry.dispose();
      templates.clear();
      wreckMaterials?.();
      dispose();
    },
  };
}

export function disposeObjects(group) {
  const gs = new Set(), ms = new Set();
  group.traverse(o => { if(o.geometry) gs.add(o.geometry); if(o.material) for(const m of Array.isArray(o.material)?o.material:[o.material]) ms.add(m); });
  gs.forEach(g=>g.dispose()); ms.forEach(m=>m.dispose());
}
