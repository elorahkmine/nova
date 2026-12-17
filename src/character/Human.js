import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from '../../vendor/addons/utils/SkeletonUtils.js';
import { Character, LOOKS } from './Character.js';

// Personnages humains : corps, cheveux et animations du domaine public (CC0, Quaternius — voir assets/human/LICENCE-*.txt).
// Même interface que l'ancien personnage géométrique (root, stepped, setFirstPerson, update) : le reste du jeu ne change pas,
// et l'ancien modèle sert de secours si les fichiers ne peuvent pas être chargés.
// Architecture prévue pour le futur créateur de personnage : un « look » décrit corps, teint, coiffure et couleurs de tenue ;
// chaque élément est un fichier indépendant qu'on pourra remplacer par un modèle plus détaillé.

const DIR = new URL('../../assets/human/', import.meta.url).href;
const HAIRS = { m: ['hair_simpleparted', 'hair_buzzed', 'hair_long'], f: ['hair_long', 'hair_buns', 'hair_simpleparted'] };
const HEIGHT = { m: 1.8, f: 1.69 };
// vitesses de déplacement (m/s) pour lesquelles chaque cycle a été animé
const GAITS = [['Walk_Loop', 1.45], ['Jog_Fwd_Loop', 3.3], ['Sprint_Loop', 6.4]];
const REGION = (bone) => /^(Head|neck|hand|index|middle|ring|pinky|thumb)/.test(bone) ? -1
  : /^(spine|clavicle|upperarm|lowerarm)/.test(bone) ? 0 : /^(pelvis|thigh|calf|root)/.test(bone) ? 1 : 2;

export const HumanAssets = {
  ready: false, bodies: {}, hairs: {}, clips: {}, sit: {},
  async load(profile, progress = () => {}) {
    const loader = new GLTFLoader(), get = (f) => loader.loadAsync(DIR + f);
    const names = [...new Set([...HAIRS.m, ...HAIRS.f])];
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

/** Poids par zone de vêtement (veste, pantalon, chaussures) déduits du squelette : aucune texture supplémentaire. */
function clothAttribute(mesh) {
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = mesh.skeleton.bones;
  const out = new Float32Array(si.count * 3);
  for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) {
    const w = sw.getComponent(i, k); if (!w) continue;
    const r = REGION(bones[si.getComponent(i, k)].name); if (r >= 0) out[i * 3 + r] += w;
  }
  g.setAttribute('cloth', new THREE.BufferAttribute(out, 3));
}

function clothMaterial(base, look, skinMap) {
  const m = base.clone();
  if (skinMap) m.map = skinMap;
  const u = { uJacket: { value: new THREE.Color(look.jacket) }, uPants: { value: new THREE.Color(look.pants) },
    uShoes: { value: new THREE.Color(look.shoes ?? 0x16161c) }, uTrim: { value: new THREE.Color(look.neon) } };
  m.userData.cloth = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 cloth; varying vec3 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = cloth;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCloth; uniform vec3 uJacket, uPants, uShoes, uTrim;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float cJ = vCloth.x, cP = vCloth.y, cS = vCloth.z, cAll = cJ + cP + cS, cMask = step(0.5, cAll);
        vec3 cCol = cS > max(cJ, cP) ? uShoes : (cJ >= cP ? uJacket : uPants);
        float cLum = dot(diffuseColor.rgb, vec3(0.3333));
        diffuseColor.rgb = mix(diffuseColor.rgb, cCol * (0.75 + cLum * 0.7), cMask);
        float cHem = cMask * (1.0 - smoothstep(0.0, 0.045, abs(cAll - 0.56))) + (1.0 - smoothstep(0.0, 0.02, abs(cJ - cP))) * step(0.3, min(cJ, cP));`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, cMask * 0.75));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.72, cMask);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uTrim * cHem * 0.9;');
  };
  m.customProgramCacheKey = () => 'nova-cloth';
  return m;
}

const V = new THREE.Vector3();

export class Human {
  constructor(scene, look = LOOKS[0], { scale = 1, shadows = true, detail = true, sex, hair } = {}) {
    const A = HumanAssets, s = sex || look.sex || 'm', body = A.bodies[detail ? s : s + '_lod'];
    this.root = new THREE.Group();
    this.model = cloneSkinned(body.scene);
    this.unit = HEIGHT[s] * scale / body.height;                    // mètres par unité du modèle
    this.model.scale.setScalar(this.unit); this.model.rotation.y = Math.PI;   // le modèle regarde +Z, le jeu avance vers -Z
    this.root.add(this.model); this.head = this.model;      // vue subjective : le corps entier est masqué
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isSkinnedMesh) return;
      o.castShadow = shadows; o.receiveShadow = false;
      if (o.userData.body || /Superhero|Retopology/.test(o.name)) {
        const light = new THREE.Color(look.skin).getHSL({}).l > 0.6;
        o.material = clothMaterial(o.material, look, light ? A.skins[s] : null);
      } else if (/Hair/.test(o.material.name)) { o.material = o.material.clone(); o.material.color.set(look.hair).multiplyScalar(1.6); }
    });
    // coiffure : pièce indépendante accrochée à l'os de la tête
    const list = HAIRS[s], hname = hair || list[(look.hairStyle ?? LOOKS.indexOf(look) + 6) % list.length], src = A.hairs[hname];
    if (src && this.bones.Head) {
      const h = src.clone(true);
      h.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(look.hair).multiplyScalar(1.8); o.castShadow = shadows; } });
      this.model.add(h); this.root.updateMatrixWorld(true); this.bones.Head.attach(h); this.hair = h;
    }
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const n in A.clips) this.actions[n] = this.mixer.clipAction(A.clips[n]);
    for (const n of ['Sitting_Enter', 'Sitting_Exit', 'Interact', 'Jump_Start', 'Jump_Land', 'PickUp_Table']) { const a = this.actions[n]; a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    this.current = null; this.once = null; this.wasSeated = false; this.stepped = false; this.sitY = 0; this.lastPhase = 0;
    this.mixer.addEventListener('finished', (e) => { if (this.once && e.action === this.actions[this.once]) this.once = null; });
    this.play('Idle_Loop', 0); this.mixer.update(Math.random() * 2);
    scene.add(this.root);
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
