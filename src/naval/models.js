import { buildDerelict } from './ships/derelict.js';
import { FAUNA } from './fauna.js';
import { buildCreature, buildScrap } from './ships/encounters.js';
import { fleetFinishes } from './ships/finishes.js';
import { buildColmillo, buildErrante } from './ships/industrial.js';
import { buildAura } from './ships/aura.js';
import { buildArboris } from './ships/livingHulls.js';
import { buildXiphos } from './ships/xiphos.js';
import * as T from 'three';
import { createHullMaterials } from './ships/materials.js';
import { buildVagrantStar } from './ships/vagrantStar.js';
import { buildCrimsonSkarrh } from './ships/crimsonSkarrh.js';
import { buildFighter } from './ships/fighter.js';
import { buildAurumStriker } from './ships/aurumStriker.js';
import { buildKrillAcantis } from './ships/krillAcantis.js';
import { tentacleMotion } from './ships/tentacles.js';
import { buildPredatorV } from './ships/predatorV.js';
import { buildSolarisGloria } from './ships/solarisGloria.js';
import { buildKryxTitan } from './ships/kryxTitan.js';
import { buildAgujaCeleste } from './ships/agujaCeleste.js';
import { buildWreck, buildHulk } from './ships/wreck.js';
import { createRockKit, buildAsteroid, buildAsteroidField, buildBelt } from './ships/asteroid.js';
import { buildStar, buildPlanet, buildMoon, buildNebula } from './ships/celestial.js';
import { MODEL_TYPES } from './shipCatalog.js';

// Where the 3D models of each hull type live once they exist (v2.72, user: «vamos a añadir más
// modelos de nave, uno por tipo predefinido»). Conventions: public/assets/space/models/README.md.
export const MODEL_DIR = '/assets/space/models/';

// Geometry, materials and the plating tile belong to this encounter. Contacts only own their transforms.
// `onLoaded` is called when a hull type's glTF arrives, so the scene swaps the provisional model.
export function createShipModels(onLoaded = () => {}) {
  const { materials, dispose } = createHullMaterials();
  const rocks = createRockKit(), finishes = fleetFinishes();
  const freighter = buildVagrantStar(materials);
  const templates = new Map([['freighter',finishes.apply('freighter',freighter.model)]]);
  const cleanups = [];
  const distant = new Map(), tentacles = new WeakMap();
  const loaded = new Map(); // hull type → glTF scene (normalised), or null while loading / failed
  let gone = false;
  const built = kind => {
    if (Object.hasOwn(FAUNA,kind)) return buildCreature(materials,kind);
    if (kind.split(':')[0]==='scrap') return buildScrap(materials,kind.split(':')[1]);
    if (kind === 'gunship') return buildColmillo(materials);
    if (kind === 'errante') return buildErrante(materials);
    if (kind === 'aura') return buildAura(materials);
    if (kind === 'arboris') return buildArboris(materials);
    if (kind === 'xiphos') return buildXiphos(materials);
    if (kind === 'freighter') return freighter.model;
    if (kind === 'fighter') return buildFighter(materials);
    if (kind === 'aurum') return buildAurumStriker(materials);
    if (kind === 'krill') return buildKrillAcantis(materials);
    if (kind === 'predator') return buildPredatorV(materials);
    if (kind === 'gloria') return buildSolarisGloria(materials);
    if (kind === 'kryx') return buildKryxTitan(materials);
    if (kind === 'celeste') {
      const station = buildAgujaCeleste(materials);
      cleanups.push(station.dispose);
      return station.model;
    }
    if (kind === 'corvette' || kind === 'ship') return buildCrimsonSkarrh(materials).model;
    if (kind === 'derelict') {
      const relic = buildDerelict(materials);
      cleanups.push(relic.dispose);
      return relic.model;
    }
    if (kind.startsWith('wreck:')) {
      const wreck = buildWreck(template(kind.slice(6)),materials);
      cleanups.push(wreck.dispose);
      return wreck.model;
    }
    if (kind === 'hulk') { const hulk = buildHulk(template('corvette')); cleanups.push(hulk.dispose); return hulk.model; }
    if (kind === 'asteroid') return buildAsteroid(rocks);
    if (kind === 'field') return buildAsteroidField(rocks);
    if (kind === 'belt') return buildBelt(rocks);
    // Scenery with a look («planet:gas», «star:red»…): one template per look.
    const [base, look] = kind.split(':');
    const scenery = { star: buildStar, planet: buildPlanet, nebula: buildNebula, moon: () => buildMoon(rocks) }[base];
    if (scenery) { const made = scenery(look); cleanups.push(made.dispose); return made.model; }
    return new T.Mesh(new T.OctahedronGeometry(.25),materials.beacon);
  };
  function template(kind) {
    if (!templates.has(kind)) templates.set(kind, finishes.apply(kind, built(kind)));
    return templates.get(kind);
  }
  // A hull type with its own glTF: loaded once, turned to face +X and sized to the model it replaces.
  function load(type) {
    const file = MODEL_TYPES[type]?.file;
    if (!file || loaded.has(type)) return;
    loaded.set(type, null);
    import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new GLTFLoader().loadAsync(MODEL_DIR + file)).then(gltf => {
      if (gone) return;
      const scene = gltf.scene, box = new T.Box3().setFromObject(scene), size = box.getSize(new T.Vector3()), centre = box.getCenter(new T.Vector3());
      const holder = new T.Group(); holder.name = type;
      scene.position.sub(centre);
      holder.add(scene);
      const length = new T.Box3().setFromObject(template(MODEL_TYPES[type].fallback)).getSize(new T.Vector3()).x || 3;
      holder.scale.setScalar(length / Math.max(size.x, 1e-3));
      const model = new T.Group(); model.add(holder);
      loaded.set(type, model);
      onLoaded(type);
    }).catch(error => console.warn('Modelo 3D no disponible, se usa el provisional:', type, error?.message || error));
  }
  // What a contact draws: a hull type (its glTF, or its provisional model), a scene element, a beacon.
  function resolve(kind) {
    if (kind==='wreck' || kind.startsWith('wreck:')) {
      const type=MODEL_TYPES[kind.slice(6)];
      return 'wreck:'+(type?.build || type?.fallback || 'corvette');
    }
    return resolveHull(kind);
  }
  const resolveHull = kind => MODEL_TYPES[kind] ? (loaded.get(kind) ? kind + '@glb' : MODEL_TYPES[kind].build || MODEL_TYPES[kind].fallback) : kind;
  function contact(kind) {
    if (MODEL_TYPES[kind]) load(kind);
    const glb = MODEL_TYPES[kind] && loaded.get(kind);
    const model = (glb || template(resolve(kind))).clone();
    if (kind === 'voidKraken' || kind === 'starEater') {
      tentacles.set(model,tentacleMotion(model,kind,()=>{
        if (!distant.has(kind)) distant.set(kind,buildCreature(materials,kind,true));
        return distant.get(kind);
      }));
    }
    // Fragments move in the vertex shader. Only the stationary hull is pickable.
    const cloud=model.getObjectByName('drift');
    if (cloud) cloud.raycast = () => {};
    return model;
  }
  return {
    own: freighter.model.clone(),
    ghost: freighter.outline,
    contact,
    tentacles: model => tentacles.get(model),
    rocks,
    // Changes when a type's glTF arrives, so the scene knows to swap the miniature.
    key: kind => resolve(kind),
    dispose() {
      gone = true;
      if (!templates.size) return;
      for (const template of templates.values()) template.traverse(part => part.geometry?.dispose());
      for (const model of loaded.values()) model?.traverse(part => { part.geometry?.dispose(); for (const m of [part.material].flat()) m?.dispose?.(); });
      freighter.outline.geometry.dispose();
      for (const low of distant.values()) low.traverse(part => part.geometry?.dispose());
      distant.clear();
      templates.clear(); loaded.clear();
      cleanups.forEach(fn => fn());
      finishes.dispose();
      rocks.dispose();
      dispose();
    },
  };
}

export function disposeObjects(group) {
  const gs = new Set(), ms = new Set();
  group.traverse(o => { if(o.geometry) gs.add(o.geometry); if(o.material) for(const m of Array.isArray(o.material)?o.material:[o.material]) ms.add(m); });
  gs.forEach(g=>g.dispose()); ms.forEach(m=>m.dispose());
}
