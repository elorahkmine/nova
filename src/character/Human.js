import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from '../../vendor/addons/utils/SkeletonUtils.js';
import { Character, LOOKS } from './Character.js';
import { ZONES, MATERIALS, coverage, normalizeLook } from './Wardrobe.js';

// Personnages humains : corps, cheveux et animations du domaine public (CC0, Quaternius — voir assets/human/LICENCE-*.txt).
// Même interface que l'ancien personnage géométrique (root, stepped, setFirstPerson, update) : le reste du jeu ne change pas,
// et l'ancien modèle sert de secours si les fichiers ne peuvent pas être chargés.
// Architecture prévue pour le futur créateur de personnage : un « look » décrit corps, teint, coiffure et couleurs de tenue ;
// chaque élément est un fichier indépendant qu'on pourra remplacer par un modèle plus détaillé.

const DIR = new URL('../../assets/human/', import.meta.url).href;
const HEIGHT = { m: 1.8, f: 1.69 };
// vitesses de déplacement (m/s) pour lesquelles chaque cycle a été animé
const GAITS = [['Walk_Loop', 1.45], ['Jog_Fwd_Loop', 3.3], ['Sprint_Loop', 6.4]];
// zone du corps pilotée par chaque os (ordre de ZONES) ; 9 = tête et cou, jamais couverts
const ZONE_OF = (bone) => /^(Head|neck)/.test(bone) ? 9 : /^(hand|index|middle|ring|pinky|thumb)/.test(bone) ? 4 : /^(spine_02|spine_03|clavicle)/.test(bone) ? 0
  : /^spine_01/.test(bone) ? 1 : /^upperarm/.test(bone) ? 2 : /^lowerarm/.test(bone) ? 3 : /^(pelvis|root)/.test(bone) ? 5 : /^thigh/.test(bone) ? 6 : /^calf/.test(bone) ? 7 : 8;
const SKIN_TINT = { clair: [0xffffff, true], hale: [0xe2b99a, true], mat: [0xffffff, false], fonce: [0x9a7868, false] };

export const HumanAssets = {
  ready: false, bodies: {}, hairs: {}, clips: {}, sit: {},
  async load(profile, progress = () => {}) {
    const loader = new GLTFLoader(), get = (f) => loader.loadAsync(DIR + f);
    const names = ['hair_simpleparted', 'hair_buzzed', 'hair_long', 'hair_buns'];
    const files = ['anims.glb', 'body_m.glb', 'body_f.glb', 'body_m_lod.glb', 'body_f_lod.glb', ...names.map((n) => n + '.glb')];
    let done = 0;
    const res = await Promise.all(files.map((f) => get(f).then((g) => { progress(++done / files.length); return g; })));
    for (const c of res[0].animations) {
      // on ne garde le déplacement que pour le bassin : les proportions du squelette restent celles du corps affiché
      c.tracks = c.tracks.filter((t) => !t.name.endsWith('.position') || t.name.startsWith('pelvis'));
      this.clips[c.name] = c;
    }
    for (const n of ['Sitting_Idle_Loop', 'Driving_Loop']) {          // hauteur du bassin en position assise (axe vertical = z du squelette)
      const t = this.clips[n].tracks.find((k) => k.name === 'pelvis.position');
      this.sit[n] = t ? t.values[2] : 0.5;
    }
    const prep = (g, key) => {
      const scene = g.scene; scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      scene.traverse((o) => {
        if (!o.isSkinnedMesh) return;
        o.frustumCulled = false;
        if (/Superhero|Retopology/.test(o.name) || o.material.name.startsWith('MI_Superhero')) { o.userData.body = true; clothAttribute(o); }
      });
      return { scene, height: box.max.y - box.min.y, key };
    };
    this.bodies = { m: prep(res[1]), f: prep(res[2]), m_lod: prep(res[3]), f_lod: prep(res[4]) };
    names.forEach((n, i) => { this.hairs[n] = res[5 + i].scene; });
    this.skins = {};
    if (!profile.cheap) for (const s of ['m', 'f']) {
      const t = await new THREE.TextureLoader().loadAsync(DIR + `skin_${s}_light.webp`); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; this.skins[s] = t;
    }
    this.ready = true;
  },
};

/** Poids par zone du corps déduits du squelette (3 attributs) : les vêtements n'ont besoin d'aucune texture ni d'aucun maillage. */
function clothAttribute(mesh) {
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = mesh.skeleton.bones;
  const w = new Float32Array(si.count * 10);
  for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) { const v = sw.getComponent(i, k); if (v) w[i * 10 + ZONE_OF(bones[si.getComponent(i, k)].name)] += v; }
  const mk = (o, n) => { const a = new Float32Array(si.count * n); for (let i = 0; i < si.count; i++) for (let k = 0; k < n; k++) a[i * n + k] = w[i * 10 + o + k]; return new THREE.BufferAttribute(a, n); };
  g.setAttribute('clothA', mk(0, 4)); g.setAttribute('clothB', mk(4, 4)); g.setAttribute('clothC', mk(8, 2));
}

function clothMaterial(base) {
  const m = base.clone();
  const u = { uGarb: { value: ZONES.map(() => new THREE.Vector4()) }, uGarbMat: { value: ZONES.map(() => new THREE.Vector4()) }, uSkinTint: { value: new THREE.Color(1, 1, 1) } };
  m.userData.cloth = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 clothA; attribute vec4 clothB; attribute vec2 clothC; varying vec4 vClothA; varying vec4 vClothB; varying vec2 vClothC;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClothA = clothA; vClothB = clothB; vClothC = clothC;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vClothA; varying vec4 vClothB; varying vec2 vClothC; uniform vec4 uGarb[9]; uniform vec4 uGarbMat[9]; uniform vec3 uSkinTint;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        int cZone = -1; float cW = vClothC.y;
        if (vClothA.x > cW) { cW = vClothA.x; cZone = 0; } if (vClothA.y > cW) { cW = vClothA.y; cZone = 1; }
        if (vClothA.z > cW) { cW = vClothA.z; cZone = 2; } if (vClothA.w > cW) { cW = vClothA.w; cZone = 3; }
        if (vClothB.x > cW) { cW = vClothB.x; cZone = 4; } if (vClothB.y > cW) { cW = vClothB.y; cZone = 5; }
        if (vClothB.z > cW) { cW = vClothB.z; cZone = 6; } if (vClothB.w > cW) { cW = vClothB.w; cZone = 7; }
        if (vClothC.x > cW) { cW = vClothC.x; cZone = 8; }
        float cMask = 0.0; vec4 cMat = vec4(0.8, 0.0, 0.0, 0.0); vec3 cGlow = vec3(0.0);
        diffuseColor.rgb *= uSkinTint;
        if (cZone >= 0) {
          vec4 cG = uGarb[cZone]; cMat = uGarbMat[cZone]; cMask = cG.a;
          vec2 cUv = vec2(vMapUv.x + vMapUv.y, vMapUv.x - vMapUv.y);
          if (cMat.z > 0.5 && cMat.z < 1.5) { vec2 f = abs(fract(cUv * 95.0) - 0.5); cMask *= step(0.36, max(f.x, f.y)); }
          else if (cMat.z > 1.5 && cMat.z < 2.5) { vec2 f = abs(fract(cUv * 60.0) - 0.5); float d = length(f); cMask *= 0.5 + 0.5 * step(0.3, d) * step(d, 0.48) + 0.25 * step(0.44, max(f.x, f.y)); cMask = min(cMask, 1.0) * cG.a; }
          else if (cMat.z > 2.5) { vec2 f = abs(fract(cUv * 40.0) - 0.5); cGlow = cG.rgb * (0.25 + 0.9 * step(0.44, max(f.x, f.y))) * cMask; }
          float cLum = dot(diffuseColor.rgb, vec3(0.3333));
          diffuseColor.rgb = mix(diffuseColor.rgb, cG.rgb * (0.78 + cLum * 0.6), cMask);
        }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, cMask * cMat.w));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, cMat.x, cMask);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, cMat.y, cMask);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cGlow;');
  };
  m.customProgramCacheKey = () => 'nova-garb';
  return m;
}

const V = new THREE.Vector3(), C = new THREE.Color();

export class Human {
  constructor(scene, look, { scale = 1, shadows = true, detail = true, sex } = {}) {
    const A = HumanAssets; look = normalizeLook(sex ? { ...look, sex } : look);
    const s = look.sex, body = A.bodies[detail ? s : s + '_lod'];
    this.sex = s; this.shadows = shadows; this.baseScale = scale; this.bodyHeight = body.height;
    this.root = new THREE.Group();
    this.model = cloneSkinned(body.scene);
    this.model.rotation.y = Math.PI;                                // le modèle regarde +Z, le jeu avance vers -Z
    this.root.add(this.model); this.head = this.model;      // vue subjective : le corps entier est masqué
    this.bones = {}; this.hairMats = [];
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isSkinnedMesh) return;
      o.castShadow = shadows; o.receiveShadow = false;
      if (o.userData.body || /Superhero|Retopology/.test(o.name)) { o.material = clothMaterial(o.material); this.skinMat = o.material; this.baseMap = o.material.map; }
      else if (/Hair/.test(o.material.name)) { o.material = o.material.clone(); this.hairMats.push(o.material); }
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const n in A.clips) this.actions[n] = this.mixer.clipAction(A.clips[n]);
    for (const n of ['Sitting_Enter', 'Sitting_Exit', 'Interact', 'Jump_Start', 'Jump_Land', 'PickUp_Table']) { const a = this.actions[n]; a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    this.current = null; this.once = null; this.wasSeated = false; this.stepped = false; this.sitY = 0; this.lastPhase = 0;
    this.mixer.addEventListener('finished', (e) => { if (this.once && e.action === this.actions[this.once]) this.once = null; });
    this.applyLook(look);
    this.play('Idle_Loop', 0); this.mixer.update(Math.random() * 2);
    scene.add(this.root);
  }

  /** Applique une apparence (teint, taille, coiffure, tenue). Tout sauf le sexe se change à chaud ; renvoie false s'il faut recréer le corps. */
  applyLook(raw) {
    const A = HumanAssets, look = normalizeLook(raw);
    if (look.sex !== this.sex) return false;
    this.look = look;
    this.unit = HEIGHT[this.sex] * this.baseScale * look.height / this.bodyHeight;
    this.model.scale.set(this.unit * look.build, this.unit, this.unit * look.build);
    const [tint, light] = SKIN_TINT[look.skin];
    this.skinMat.map = light && A.skins[this.sex] ? A.skins[this.sex] : this.baseMap;
    const u = this.skinMat.userData.cloth; u.uSkinTint.value.set(tint);
    coverage(look).forEach((p, i) => {
      if (!p) { u.uGarb.value[i].set(0, 0, 0, 0); return; }
      C.set(p.color); u.uGarb.value[i].set(C.r, C.g, C.b, 1); u.uGarbMat.value[i].fromArray(MATERIALS[p.mat].v);
    });
    for (const m of this.hairMats) m.color.set(look.hairColor).multiplyScalar(1.6);
    if (!this.headBind && this.bones.Head) {                         // pose de référence de la tête, capturée avant toute animation
      this.model.updateMatrixWorld(true);
      this.headBind = this.bones.Head.matrixWorld.clone().premultiply(this.model.matrixWorld.clone().invert());
    }
    if (this.hairName !== look.hair) {                               // coiffure : pièce indépendante accrochée à l'os de la tête
      if (this.hair) { this.hair.removeFromParent(); this.hair = null; }
      const src = A.hairs[look.hair], head = this.bones.Head;
      if (src && head) {
        const h = src.clone(true);
        h.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.castShadow = this.shadows; } });
        h.applyMatrix4(this.headBind.clone().invert()); head.add(h); this.hair = h;
      }
      this.hairName = look.hair;
    }
    this.hair?.traverse((o) => { if (o.isMesh) o.material.color.set(look.hairColor).multiplyScalar(1.8); });
    return true;
  }

  setFirstPerson(on) { this.model.visible = !on; }

  play(name, fade = 0.22) {
    if (this.current === name) return;
    const next = this.actions[name], prev = this.actions[this.current];
    next.reset(); next.enabled = true; next.setEffectiveWeight(1); next.play();
    if (prev) prev.crossFadeTo(next, fade, false);
    this.current = name;
  }
  /** Joue une animation ponctuelle (interaction, s'asseoir…) et renvoie sa durée en secondes. */
  gesture(name) { if (!this.actions[name]) return 0; this.once = name; this.current = null; this.play(name, 0.15); return this.actions[name].getClip().duration; }
  /** Se relever : renvoie la durée pendant laquelle le personnage doit rester sur le siège. */
  standUp() { return this.gesture('Sitting_Exit') * 0.8; }

  update(dt, s) {
    this.stepped = false;
    const seated = !!s.seated, moving = s.speed > 0.15 && !seated;
    if (seated && !this.wasSeated && !s.driving) this.gesture('Sitting_Enter');
    if (!seated && this.wasSeated) this.once = null;
    if (this.once && (moving || !s.onGround) && !/Sitting/.test(this.once)) this.once = null;
    this.wasSeated = seated;
    let name, rate = 1;
    if (s.driving) name = 'Driving_Loop';
    else if (seated) name = s.talking ? 'Sitting_Talking_Loop' : 'Sitting_Idle_Loop';
    else if (!s.onGround) name = 'Jump_Loop';
    else if (s.crouch) { name = moving ? 'Crouch_Fwd_Loop' : 'Crouch_Idle_Loop'; rate = moving ? THREE.MathUtils.clamp(s.speed / 1.2, 0.6, 1.5) : 1; }
    else if (moving) {
      const g = s.speed < 1.9 ? GAITS[0] : s.speed < 4.4 ? GAITS[1] : GAITS[2];
      name = g[0]; rate = THREE.MathUtils.clamp(s.speed / g[1], 0.55, 1.5);
    } else name = s.talking ? 'Idle_Talking_Loop' : 'Idle_Loop';
    if (!this.once) this.play(name, seated || this.current?.startsWith('Sitting') ? 0.3 : 0.22);
    const act = this.actions[this.current]; if (act && !this.once) act.timeScale = rate;
    this.mixer.update(dt);
    if (moving && s.onGround && act) {                               // un « pas » à chaque demi-cycle de marche
      const ph = Math.floor((act.time / act.getClip().duration) * 2 + 0.3);
      if (ph !== this.lastPhase) { this.lastPhase = ph; this.stepped = true; }
    }
    // assis : l'animation suppose une chaise ; on pose le bassin réel sur l'assise (root = dessus du siège)
    let want = 0;
    if (seated && this.bones.pelvis) {
      this.root.updateMatrixWorld(true);
      const py = this.bones.pelvis.getWorldPosition(V).y - this.root.position.y - this.sitY;   // hauteur du bassin sans correction
      want = 0.12 - py;
    }
    this.sitY += (want - this.sitY) * Math.min(1, dt * 7); this.model.position.y = this.sitY;
    const hy = THREE.MathUtils.clamp(s.headYaw || 0, -1.1, 1.1);
    this.headYaw = (this.headYaw || 0) + (hy - (this.headYaw || 0)) * Math.min(1, dt * 5);
    if (Math.abs(this.headYaw) > 0.01 && this.bones.Head) { this.bones.neck_01?.rotateY(this.headYaw * 0.4); this.bones.Head.rotateY(this.headYaw * 0.6); }
  }
}

/** Fabrique unique : humain si les ressources sont chargées, sinon l'ancien personnage géométrique. */
export function makeCharacter(scene, look, opts = {}) {
  if (HumanAssets.ready) { try { return new Human(scene, look, opts); } catch (e) { console.warn('[Human] repli sur le modèle simple', e); } }
  return new Character(scene, look, opts);
}
