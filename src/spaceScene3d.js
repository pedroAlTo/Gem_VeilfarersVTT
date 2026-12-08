// src/spaceScene3d.js
// PROJECT ARES — Escena 3D del combate espacial (three.js, carga dinámica para no engordar el bundle).
// Cámaras Orbital y Cenital, anillos de banda centrados en el objetivo, arcos con Armor Slots,
// nave fantasma pre-maniobra, marca SENSOR LOCK y arco Exposed en ámbar.
// Coordenadas persistentes XY, altura Z y giro en el plano de la mesa.

import * as THREE from 'three';
import { createShipModels, disposeObjects } from './naval/models.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createFlightView } from './naval/flightView.js';
import { flightPoses } from './naval/formation.js';
import { RANGE_BANDS, scenePositionForBand } from './spaceCombatRules.js';

const BAND_RADIUS = { Adjacent: 1.2, Engagement: 3, Standard: 6, Long: 10, Extreme: 15 };
const COLORS = {
  ring: 0x1f3a52, targetRing: 0x00f3ff,
};

// El rumbo de la nave, incluida su burbuja, se aplica al grupo.
function shipGroup(model) {
  const group = new THREE.Group();

  model.scale.multiplyScalar(.72);
  group.add(model);
  return group;
}

function bandRings(radiusScale = 1) {
  const group = new THREE.Group();
  for (const band of RANGE_BANDS) {
    const r = BAND_RADIUS[band] * radiusScale;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.03, r + 0.03, 96),
      new THREE.MeshBasicMaterial({ color: COLORS.ring, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.userData.band = band;
    group.add(ring);
  }
  return group;
}

export class SpaceScene3D {
  constructor(container) {
    this.container = container;
    this.mode = 'orbital'; // 'orbital' | 'zenith'
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.32;
    this.scene.add(new THREE.HemisphereLight(0xc8deff, 0x554157, 2));
    const key = new THREE.DirectionalLight(0xffe0b7, 3);
    key.position.set(6, 12, 4);
    const rim = new THREE.DirectionalLight(0x919cff, 2);
    rim.position.set(-6, 3, -8);
    this.scene.add(key, rim);
    this.starfield = this._makeStarfield();
    this.scene.add(this.starfield);
    this.rings = bandRings();
    this.scene.add(this.rings);
    this.models = createShipModels();
    this.ownGroup = shipGroup(this.models.own);
    this.scene.add(this.ownGroup);
    this.ghostGroup = shipGroup(this.models.ghost);
    this.scene.add(this.ghostGroup);
    this.enemyGroups = new Map();
    this.lockSprite = null;
    this.flight = createFlightView({
      root:container, canvas:this.renderer.domElement, scene:this.scene, camera:()=>this.camera, ares:true,
      invalidate:()=>this._draw(), onPick:id=>this.view.onPick?.(id), onDrop:(id,pose)=>this.view.onDrop?.(id,pose)
    });
    this.resizeObserver = new ResizeObserver(() => this._onResize());
    this.resizeObserver.observe(container);
    this.controls.addEventListener('change', () => this._draw());
    this.setCamera(this.mode);
    this._onResize();
  }

  _makeStarfield() {
    const n = 600, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 160;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 160;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 160;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfd4ff, size: 0.18, sizeAttenuation: true }));
  }

  setCamera(mode) {
    this.flight.cancel();
    this.mode = mode;
    if (mode === 'zenith') {
      this.camera.position.set(0, 22, 0.01);
      this.controls.target.set(0, 0, 0);
    } else {
      this.camera.position.set(10, 7, 12);
      this.controls.target.set(0, 0, 0);
    }
    this.controls.update();
  }

  /** Pinta el estado. `view` es SIEMPRE una vista pública o de Keeper ya filtrada por quien mira. */
  render(view) {
    const { starship, combat, isKeeper } = view;
    this.view=view;
    const poses=flightPoses(combat,true);
    const targetBand=combat.contacts.find(c=>c.id===combat.targetContactId)?.band ?? starship.rangeBand;
    const exposed=id=>combat.exposedArcs.filter(e=>e.shipId===id).map(e=>e.arc);
    const items=[{id:'own',object:this.ownGroup,pose:poses.get('own'),seq:combat.flightSeq,
      scale:[1.48,.68,.97],slots:starship.shieldArcs,highlight:view.highlightArc,exposed:exposed('own')}];
    // Nave fantasma: solo antes de tirar el Piloto (desaparece tras el Spotlight usado).
    this.ghostGroup.visible = !!view.ghostBand && !combat?.stationsDone?.includes('pilot');
    if (this.ghostGroup.visible) {
      const p = scenePositionForBand(view.ghostBand, 180);
      const own=poses.get('own');
      this.ghostGroup.position.set(own.x+p.x, own.z, -own.y+p.z);
      this.ghostGroup.rotation.y=own.yaw;
    }

    // Las partidas antiguas derivan la posición inicial de la banda.
    const seen = new Set();
    if (this.lockSprite) this.lockSprite.visible = false;
    for (const c of combat?.contacts || []) {
      seen.add(c.id);
      let entry = this.enemyGroups.get(c.id);
      const model = c.model === 'fighter' ? 'fighter' : 'ship';
      if (entry?.model !== model) {
        if (entry) this._removeContact(entry);
        const group = shipGroup(this.models.contact(model));
        this.scene.add(group);
        entry = { group, model };
        this.enemyGroups.set(c.id, entry);
      }
      const selected = c.id === combat?.targetContactId;
      items.push({id:c.id,object:entry.group,pose:poses.get(c.id),seq:c.flightSeq,enemy:!c.pilotId,
        scale:model==='fighter'?[1,.52,.9]:[1.34,.68,1],slots:isKeeper?c.armorSlots:null,
        exposed:exposed(c.id),highlight:selected?view.targetArcByGunner:null});
      if (selected && (c.sensorLock || c.hasSensorLock)) {
        if (!this.lockSprite) {
          this.lockSprite = this._makeLockLabel();
          this.scene.add(this.lockSprite);
        }
        this.lockSprite.visible = true;
        this.lockSprite.position.copy(entry.group.position).add(new THREE.Vector3(0, 1.6, 0));
      }
    }
    for (const [id, entry] of this.enemyGroups) {
      if (!seen.has(id)) { this._removeContact(entry); this.enemyGroups.delete(id); }
    }
    this.flight.sync(items,view.movable || []);
    // Anillo del objetivo resaltado
    for (const ring of this.rings.children) {
      const isTarget = ring.userData.band === targetBand;
      ring.material.color.setHex(isTarget ? COLORS.targetRing : COLORS.ring);
      ring.material.opacity = isTarget ? 0.9 : 0.45;
    }
    this._draw();
  }

  _makeLockLabel() {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(10,16,28,0.85)';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#f5c04e'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 506, 122);
    ctx.fillStyle = '#f5c04e'; ctx.font = 'bold 56px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('⌖ SENSOR LOCK', 256, 64);
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(3.2, 0.8, 1);
    return sprite;
  }

  _removeContact({ group }) {
    this.scene.remove(group);
    group.remove(group.children[0]); // La malla pertenece al catálogo compartido.
    disposeObjects(group);
  }

  _onResize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._draw();
  }

  _draw() {
    if (!this.container.clientWidth || this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.flight.tick();
      this.rings.position.copy(this.ownGroup.position);
      this.ghostGroup.visible=!!this.view?.ghostBand && !this.view.combat.stationsDone.includes('pilot') && !this.flight.selected;
      const lock=this.enemyGroups.get(this.view?.combat.targetContactId);
      if (lock && this.lockSprite?.visible) this.lockSprite.position.copy(lock.group.position).y+=1.6;
      this.renderer.render(this.scene, this.camera);
    });
  }

  dispose() {
    this.flight.dispose();
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    for (const entry of this.enemyGroups.values()) this._removeContact(entry);
    this.enemyGroups.clear();
    this.ownGroup.remove(this.models.own);
    this.scene.remove(this.ghostGroup);
    this.models.dispose();
    this.lockSprite?.material.map.dispose();
    disposeObjects(this.scene);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** Carga diferida: la UI hace `const { mountSpaceScene } = await import('./spaceScene3d.js')`. */
export async function mountSpaceScene(container, view) {
  const scene = new SpaceScene3D(container);
  scene.render(view);
  return scene;
}
