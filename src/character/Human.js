import * as THREE from 'three';
import { Character } from './Character.js';
import { ZONES, MATERIALS, SKINS, FINISHES, ADULT_HEIGHT, dress, layers, cutShape, sheer, normalizeLook } from './Wardrobe.js';
import { morphWeights } from './Morphs.js';

// Personnages humains à morphologie réglable.
// Corps, formes, squelette, peaux, coiffures et tenues : MakeHuman (CC0). Animations : Quaternius (CC0). Voir assets/mh/LICENCE.txt.
// Coiffures, sourcils, cils, tenues et chaussures sont des « pièces » : chaque sommet est attaché à trois sommets du corps,
// elles épousent donc la morphologie choisie, quelle qu'elle soit.
// Un seul maillage sert à tous les personnages : chaque « look » déplace ses sommets (corps et visage) au moment où il
// est appliqué, puis les articulations sont recalculées. En jeu, le coût est donc celui d'un personnage animé ordinaire.
// Même interface que l'ancien personnage géométrique (root, stepped, setFirstPerson, update), qui reste le modèle de secours.

const DIR = new URL('../../assets/mh/', import.meta.url).href;
// corrections de posture (radians) : resserrement des jambes et des bras au repos et à la marche, supplément pour la silhouette féminine
export const TRUNK = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'thigh_l', 'thigh_r'], GIRTH_N = 16, HAND_GAP = 0.05;   // la main (demi-épaisseur comprise) reste à 5 cm du gabarit
const SOLE_BONES = ['foot_l', 'ball_l', 'foot_r', 'ball_r'], SOLE_TIPS = ['ball_l', 'ball_r'];
const POSE = { leg: 0.09, legF: 0.03, arm: 0.16, armF: 0.04, walkLeg: 0.03, walkLegF: 0.02, walkArm: 0.08, armFwd: 0.34, elbow: 0.12 };   /* armFwd : les bras de l'animation d'origine pendent en arrière du corps, on les ramène le long des cuisses */
const QP = new THREE.Quaternion(), QW = new THREE.Quaternion(), QM = new THREE.Quaternion(), VA = new THREE.Vector3(), VB = new THREE.Vector3(), VC = new THREE.Vector3(), VT = new THREE.Vector3(), VX = new THREE.Vector3(), VY = new THREE.Vector3();
// vitesses de déplacement (m/s) pour lesquelles chaque cycle a été animé
const GAITS = [['Walk_Loop', 1.45], ['Jog_Fwd_Loop', 3.3], ['Sprint_Loop', 6.4]];
// zone du corps pilotée par chaque os (ordre de ZONES) ; 9 = tête et cou, jamais couverts
const ZONE_OF = (bone) => /^(head|neck)/.test(bone) ? 9 : /^(hand|index|middle|ring|pinky|thumb)/.test(bone) ? 4 : /^(spine_02|spine_03|clavicle)/.test(bone) ? 0
  : /^spine_01/.test(bone) ? 1 : /^upperarm/.test(bone) ? 2 : /^lowerarm/.test(bone) ? 3 : /^(pelvis|Root)/.test(bone) ? 5 : /^thigh/.test(bone) ? 6 : /^calf/.test(bone) ? 7 : 8;
const BODY_VERTS = 13380;                                            // au-delà : géométrie d'aide (yeux, repères d'articulation)
const SLOTS = ['hair', 'brow', 'lash', 'bra', 'panty', 'hose', 'belt', 'short', 'top', 'outfit', 'shoes'];
const Z = Object.fromEntries(ZONES.map((z, i) => [z, i]));
const LEG_KINDS = new Set(['panty', 'belt', 'short']);
const QA = new THREE.Quaternion(), AXZ = new THREE.Vector3(0, 0, 1), AXX = new THREE.Vector3(1, 0, 0);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function parseBin(buf) {
  const hl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const T = { Float32: Float32Array, Uint16: Uint16Array, Int16: Int16Array, Uint8: Uint8Array };
  return { H, buf, base: 4 + hl, has: (n) => !!H.sections[n], get: (n) => { const s = H.sections[n]; return new T[s.t](buf, 4 + hl + s.o, s.n); } };
}

export const HumanAssets = {
  ready: false, data: null, pieces: {}, skins: {}, clips: {}, eyeTex: {}, textures: {},
  async load(profile, progress = () => {}) {
    let done = 0; const total = 5, tick = (x) => { progress(++done / total); return x; };
    const bin = (f) => fetch(DIR + f).then((r) => { if (!r.ok) throw new Error(f + ' : ' + r.status); return r.arrayBuffer(); }).then(tick);
    const img = (f) => new THREE.ImageLoader().loadAsync(DIR + f).then(tick);
    const [hb, ab, pb, eye, masks] = await Promise.all([bin('human.bin'), bin('anims.bin'), bin('pieces.bin'), img('eye.webp'), img('tex/masks.webp')]);
    this.data = buildData(parseBin(hb));
    this.clips = buildClips(parseBin(ab));
    const pp = parseBin(pb); this.pieces = buildPieces(pp); this.skins = pp.H.skins;
    this.eyeImage = eye;
    this.masks = new THREE.Texture(masks); this.masks.needsUpdate = true;
    this.ready = true;
  },
  /** Texture d'une pièce ou d'une peau, chargée à la première utilisation puis partagée. */
  tex(name) {
    if (this.textures[name]) return this.textures[name];
    const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = HumanAssets.aniso || 4;
    // en cas d'échec (hors ligne, pièce jamais vue) : nouvel essai toutes les 8 s, sur le même objet
    const go = () => new THREE.ImageLoader().load(DIR + 'tex/' + name + '.webp', (img) => { t.image = img; t.needsUpdate = true; }, undefined, () => setTimeout(go, 8000));
    go();
    return (this.textures[name] = t);
  },
  /** Texture d'œil recolorée (l'iris d'origine est brun). */
  eye(color) {
    if (this.eyeTex[color]) return this.eyeTex[color];
    const ks = Object.keys(this.eyeTex); if (ks.length >= 16) { this.eyeTex[ks[0]].dispose(); delete this.eyeTex[ks[0]]; }
    const c = document.createElement('canvas'); c.width = c.height = this.eyeImage.width;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(this.eyeImage, 0, 0);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data, k = new THREE.Color(color).convertLinearToSRGB();
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gg = d[i + 1], b = d[i + 2], iris = clamp01((r - b - 40) / 50);                      // l'iris est la seule zone franchement brune
      if (iris <= 0) continue;
      const l = Math.min(1.6, (r * 0.6 + gg * 0.3 + b * 0.1) / 72);
      d[i] = r + (k.r * 255 * l - r) * iris; d[i + 1] = gg + (k.g * 255 * l - gg) * iris; d[i + 2] = b + (k.b * 255 * l - b) * iris;
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = HumanAssets.aniso || 4;
    return (this.eyeTex[color] = t);
  },
};

/** Données communes à tous les personnages : topologie, poids, zones de vêtements, formes. */
function buildData({ H, get, has }) {
  const N = H.count, rv = get('rv'), erv = get('eye_rv'), R = rv.length, V = R + erv.length;
  const weld = new Uint16Array(V); weld.set(rv); weld.set(erv, R);
  const uv = new Float32Array(V * 2); uv.set(get('uv')); uv.set(get('eye_uv'), R * 2);
  const index = (body) => { const e = get('eye_idx'), a = new Uint16Array(body.length + e.length); a.set(body); for (let i = 0; i < e.length; i++) a[body.length + i] = e[i] + R; return { attr: new THREE.BufferAttribute(a, 1), body: body.length, eyes: e.length }; };
  const sI = get('skinI'), sW = get('skinW'), skinI = new Uint8Array(V * 4), skinW = new Uint8Array(V * 4), zone = new Float32Array(V * 10);
  const zoneOf = H.bones.map((b) => ZONE_OF(b.name));
  for (let r = 0; r < V; r++) for (let k = 0; k < 4; k++) {
    const b = weld[r] * 4 + k; skinI[r * 4 + k] = sI[b]; skinW[r * 4 + k] = sW[b];
    if (sW[b]) zone[r * 10 + zoneOf[sI[b]]] += sW[b] / 255;
  }
  const sub = (o, n) => { const a = new Float32Array(V * n); for (let i = 0; i < V; i++) for (let k = 0; k < n; k++) a[i * n + k] = zone[i * 10 + o + k]; return new THREE.BufferAttribute(a, n); };
  const targets = {}; for (const n in H.targets) targets[n] = { ti: get('ti:' + n), td: get('td:' + n), scale: H.targets[n].scale };
  const bi = Object.fromEntries(H.bones.map((b, i) => [b.name, i])), headBone = bi.head;
  const headVerts = []; for (let i = 0; i < BODY_VERTS; i++) for (let k = 0; k < 4; k++) if (sI[i * 4 + k] === headBone && sW[i * 4 + k] >= 250) headVerts.push(i);
  const footVerts = []; for (let i = 0; i < BODY_VERTS; i++) { let w = 0; for (let k = 0; k < 4; k++) if (/^(foot|ball)/.test(H.bones[sI[i * 4 + k]].name)) w += sW[i * 4 + k]; if (w > 128) footVerts.push(i); }
  const D = { N, V, R, weld, bones: H.bones, bi, pos: { f: get('pos_f'), m: get('pos_m') }, targets, headVerts, footVerts, eyeVerts: [...new Set(erv)],
    joints: H.bones.map((b) => b.head), full: index(get('idx')), lod: index(has('idx_lod') ? get('idx_lod') : get('idx')),
    attrs: { uv: new THREE.BufferAttribute(uv, 2), skinIndex: new THREE.BufferAttribute(skinI, 4), skinWeight: new THREE.BufferAttribute(skinW, 4, true),
      clothA: sub(0, 4), clothB: sub(4, 4), clothC: sub(8, 2) }, under: {}, topo: new Map() };
  D.garb = {};
  for (const sex of ['f', 'm']) { D.under[sex] = underAttribute(D, sex, sI, sW); D.garb[sex] = garmentAttributes(D, sex, sI, sW); }
  return D;
}

/** Triangles du corps restant visibles sous une tenue : ceux que la tenue recouvre sont retirés (rien ne dépasse). Partagé entre personnages. */
function topology(D, detail, ids) {
  const key = (detail ? 'f' : 'l') + ids.join('+'); let t = D.topo.get(key); if (t) return t;
  const src = detail ? D.full : D.lod, hid = new Uint8Array(D.N); let any = false;
  for (const id of ids) { const d = HumanAssets.pieces[id]?.del; if (d) { any = true; for (const i of d) hid[i] = 1; } }
  if (!any) t = src;
  else {
    const a = src.attr.array, out = new Uint16Array(a.length), w = D.weld; let n = 0;
    // maillage allégé : triangles plus grands, on ne retire que ceux dont au moins deux sommets sont couverts
    for (let i = 0; i < src.body; i += 3) if (hid[w[a[i]]] + hid[w[a[i + 1]]] + hid[w[a[i + 2]]] < (detail ? 1 : 2)) { out[n++] = a[i]; out[n++] = a[i + 1]; out[n++] = a[i + 2]; }
    const body = n; for (let i = src.body; i < a.length; i++) out[n++] = a[i];
    t = { attr: new THREE.BufferAttribute(out.slice(0, n), 1), body, eyes: src.eyes };
  }
  if (D.topo.size > 80) D.topo.clear();
  D.topo.set(key, t); return t;
}

/** Pièces rapportées : attaches au corps, dépliage, poids du squelette. */
function buildPieces({ H, get, has }) {
  const out = {};
  for (const id in H.pieces) {
    const p = H.pieces[id], pv = get('pv:' + id), n = pv.length, ps = get('ps:' + id), pq = get('pq:' + id), sI = new Uint8Array(n * 4), sW = new Uint8Array(n * 4);
    for (let r = 0; r < n; r++) for (let k = 0; k < 4; k++) { sI[r * 4 + k] = ps[pv[r] * 4 + k]; sW[r * 4 + k] = pq[pv[r] * 4 + k]; }
    out[id] = { ...p, id, pv, pr: get('pr:' + id), pw: get('pw:' + id), po: get('po:' + id), del: has('pd:' + id) ? get('pd:' + id) : null, tuck: has('pt:' + id) ? get('pt:' + id) : null, index: new THREE.BufferAttribute(get('pi:' + id), 1), lod: has('pl:' + id) ? new THREE.BufferAttribute(get('pl:' + id), 1) : null,
      attrs: { uv: new THREE.BufferAttribute(get('pu:' + id), 2), skinIndex: new THREE.BufferAttribute(sI, 4), skinWeight: new THREE.BufferAttribute(sW, 4, true) } };
  }
  return out;
}

/** Coordonnées de vêtement, par sommet, calculées une fois par sexe sur le corps de base. Les coupes y sont des lignes droites :
 *  nvG = (hauteur en repères anatomiques, position le long du bras, encolure) ; nvL = (écart à l'axe de la jambe en x et z, hauteur) pour les mailles.
 *  Hauteur : 0 plante, 1 cheville, 2 genou, 3 entrejambe, 4 taille, 5 dessous de poitrine, 6 aisselle, 7 base du cou. Bras : 0 épaule, 1 coude, 2 poignet, 3 doigts (négatif sur le tronc). */
function garmentAttributes(D, sex, sI, sW) {
  const P = D.pos[sex], g = new Float32Array(D.N * 3), l = new Float32Array(D.N * 4);
  const jp = (n) => { const o = [0, 0, 0], q = D.joints[D.bi[n]]; for (const i of q) for (let k = 0; k < 3; k++) o[k] += P[i * 3 + k] / q.length; return o; };
  const wOf = (i, re) => { let t = 0; for (let k = 0; k < 4; k++) if (sW[i * 4 + k] && re.test(D.bones[sI[i * 4 + k]].name)) t += sW[i * 4 + k]; return t / 255; };
  let sole = Infinity, yc = Infinity;
  for (let i = 0; i < BODY_VERTS; i++) { const y = P[i * 3 + 1]; if (y < sole) sole = y; if (Math.abs(P[i * 3]) < 0.12 && y < yc && wOf(i, /^(pelvis|thigh)/) > 0.9) yc = y; }
  const neck = jp('neck_01'), s3 = jp('spine_03'), s2 = jp('spine_02'), cl = jp('clavicle_l'), ua = jp('upperarm_l');
  const marks = [sole, jp('foot_l')[1], jp('calf_l')[1], yc, (s2[1] + s3[1]) / 2, s3[1] + 0.36 * (cl[1] - s3[1]), ua[1] - 0.75, neck[1]];
  const hOf = (y) => { if (y <= marks[0]) return (y - marks[0]) / (marks[1] - marks[0]); for (let k = 1; k < marks.length; k++) if (y <= marks[k]) return k - 1 + (y - marks[k - 1]) / (marks[k] - marks[k - 1]); return 7 + (y - marks[7]) / (marks[7] - marks[6]); };
  const arms = {}, legs = {};
  for (const sd of ['l', 'r']) {
    const S = jp('upperarm_' + sd), E = jp('lowerarm_' + sd), W = jp('hand_' + sd), T = jp('middle_03_' + sd), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]);
    const d1 = sub(E, S), l1 = len(d1), d2 = sub(W, E), l2 = len(d2), d3 = sub(T, W), l3 = len(d3) * 1.3;
    arms[sd] = { S, E, W, d1: d1.map((x) => x / l1), l1, d2: d2.map((x) => x / l2), l2, d3: d3.map((x) => x / (l3 / 1.3)), l3 };
    legs[sd] = [jp('thigh_' + sd), jp('calf_' + sd), jp('foot_' + sd)];
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sm = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
  // tranches horizontales, de la plante à la taille : centre et rayon moyen d'une jambe, du tronc, et hauteur cumulée en mailles
  const SL = 0.2, y0 = sole, ns = Math.ceil((marks[4] + 1.2 - y0) / SL) + 1, acc = Array.from({ length: ns }, () => [0, 0, 0, 0, 0, 0]), ankleZ = legs.l[2][2];
  for (let i = 0; i < BODY_VERTS; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], k = Math.round((y - y0) / SL); if (k < 0 || k >= ns) continue;
    if (wOf(i, /^(thigh|calf)/) > 0.5) { acc[k][0] += Math.abs(x); acc[k][1] += z; acc[k][2]++; }   /* sans le pied : l'axe reste celui de la cheville jusqu'au sol */
    if (wOf(i, /^(pelvis|spine|thigh)/) > 0.5) { acc[k][3] += z; acc[k][4]++; }
  }
  const tab = acc.map((q) => ({ cx: q[2] ? q[0] / q[2] : NaN, cz: q[2] ? q[1] / q[2] : NaN, tz: q[4] ? q[3] / q[4] : NaN, r: 0, rt: 0, n: 0, nt: 0, v: 0 }));
  const fill = (key) => { let last = NaN; for (const t of tab) { if (Number.isFinite(t[key])) last = t[key]; else t[key] = last; } last = NaN; for (let k = ns - 1; k >= 0; k--) { if (Number.isFinite(tab[k][key])) last = tab[k][key]; else tab[k][key] = last; } };
  fill('cx'); fill('cz'); fill('tz');
  // axes lissés : le centre d'une tranche isolée varie de quelques millimètres, ce qui casserait les mailles d'une tranche à l'autre
  const smooth = (key, pass = 4) => { for (let n = 0; n < pass; n++) { const c = tab.map((t) => t[key]); for (let k = 0; k < ns; k++) { let a = 0, w = 0; for (let d = -3; d <= 3; d++) { const q = c[Math.min(ns - 1, Math.max(0, k + d))]; a += q * (4 - Math.abs(d)); w += 4 - Math.abs(d); } tab[k][key] = a / w; } } };
  smooth('cx'); smooth('cz'); smooth('tz');
  for (let i = 0; i < BODY_VERTS; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], k = Math.round((y - y0) / SL); if (k < 0 || k >= ns) continue; const t = tab[k];
    if (wOf(i, /^(thigh|calf)/) > 0.5) { t.r += Math.hypot(Math.abs(x) - t.cx, z - t.cz); t.n++; }
    if (wOf(i, /^(pelvis|spine|thigh)/) > 0.5) { t.rt += Math.hypot(x, z - t.tz); t.nt++; }
  }
  const kA = Math.round((marks[1] + 0.5 - y0) / SL);
  for (const t of tab) { t.r = t.n ? t.r / t.n : NaN; t.rt = t.nt ? t.rt / t.nt : NaN; } fill('r'); fill('rt');
  for (let k = 0; k < ns; k++) {                                     // rayon utile : celui de la jambe, puis du tronc au-dessus de l'entrejambe ; jamais plus fin que la cheville
    const t = tab[k], up = sm((y0 + k * SL - yc + 0.25) / 1.1); t.R = Math.max(tab[kA].r, t.r * (1 - up) + t.rt * up);
  }
  smooth('R', 2); for (const t of tab) t.Rs = t.R;
  // Résille : mailles de taille constante sur la peau. Autour de chaque demi-corps, on mesure la longueur d'arc réelle depuis la ligne
  // extérieure de la jambe (couture de côté) ; les deux moitiés se rejoignent en miroir à l'intérieur de la cuisse puis au milieu du bassin.
  const NB = 36, axisOf = (ye) => { const f = Math.min(ns - 1.001, Math.max(0, (ye - y0) / SL)), k = Math.floor(f), u = f - k, a = tab[k], b = tab[k + 1], up = sm((ye - yc + 1.2) / 3.0), m = (q) => a[q] + (b[q] - a[q]) * u; return [m('cx') * (1 - up), m('cz') * (1 - up) + m('tz') * up]; };
  const rad = Array.from({ length: ns }, () => ({ s: new Float64Array(NB), n: new Float64Array(NB), r: new Float64Array(NB) }));
  for (let i = 0; i < BODY_VERTS; i++) {
    const y = P[i * 3 + 1], k = Math.round((y - y0) / SL); if (k < kA || k >= ns || wOf(i, /^(thigh|calf|pelvis|spine)/) < 0.5) continue;
    const ax = axisOf(y), dx = Math.abs(P[i * 3]) - ax[0], dz = P[i * 3 + 2] - ax[1], b = Math.min(NB - 1, Math.floor((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI) * NB));
    rad[k].s[b] += Math.hypot(dx, dz); rad[k].n[b]++;
  }
  for (let k = kA; k < ns; k++) { const q = rad[k]; let any = false; for (let b = 0; b < NB; b++) if (q.n[b]) any = true;
    for (let b = 0; b < NB; b++) { if (q.n[b]) { q.r[b] = q.s[b] / q.n[b]; continue; } if (!any) { q.r[b] = tab[k].R; continue; }
      let lo = 1, hi = 1; while (!q.n[(b - lo + NB * 4) % NB]) lo++; while (!q.n[(b + hi) % NB]) hi++; const A = (b - lo + NB * 4) % NB, B = (b + hi) % NB; q.r[b] = (q.s[A] / q.n[A] * hi + q.s[B] / q.n[B] * lo) / (lo + hi); } }
  for (let k = 0; k < kA; k++) rad[k].r.set(rad[kA].r);
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 0; k < ns; k++) { const c = Array.from(rad[k].r); for (let b = 0; b < NB; b++) rad[k].r[b] = (c[(b + NB - 1) % NB] + 2 * c[b] + c[(b + 1) % NB]) / 4; }
    for (let b = 0; b < NB; b++) { const c = rad.map((q) => q.r[b]); for (let k = 0; k < ns; k++) rad[k].r[b] = (c[Math.max(0, k - 1)] + 2 * c[k] + c[Math.min(ns - 1, k + 1)]) / 4; }
  }
  // arc cumulé aux bords des secteurs, compté depuis l'extérieur (angle 0), positif vers l'avant
  const DP = 2 * Math.PI / NB, H2 = NB / 2;
  for (let k = 0; k < ns; k++) { const q = rad[k], A = q.A = new Float64Array(NB + 1); for (let b = H2; b < NB; b++) A[b + 1] = A[b] + q.r[b] * DP; for (let b = H2 - 1; b >= 0; b--) A[b] = A[b + 1] - q.r[b] * DP;
    const ring = 1 - sm((y0 + k * SL - yc + 0.1) / 0.6), Lf = A[NB], Lb = -A[0], Lm = (Lf + Lb) / 2;   /* anneau fermé sous l'entrejambe : les deux demi-tours sont égalisés, les mailles se raccordent à l'intérieur de la cuisse */
    q.af = 1 + (Lm / Lf - 1) * ring; q.ab = 1 + (Lm / Lb - 1) * ring; q.L = Lm * ring + Math.max(Lf, Lb) * (1 - ring); }
  const arcAt = (k, ph) => { const q = rad[k], f = Math.min(NB - 1e-6, Math.max(0, (ph + Math.PI) / DP)), b = Math.floor(f), a = q.A[b] + (q.A[b + 1] - q.A[b]) * (f - b); return a * (a >= 0 ? q.af : q.ab); };
  // trame des mailles en un point quelconque (corps de base) : sert à la peau et aux pièces portées sous des collants.
  // Sortie : un vecteur dont l'angle, multiplié par la longueur, donne le rang de la maille autour de la jambe ; puis le rang en hauteur.
  // Sous la cheville, le tube de la jambe se coude vers l'avant comme un bas : la hauteur se poursuit le long du pied, le tour se compte autour du pied.
  const Oy = marks[1] + 0.4, axO = axisOf(Oy), rho0 = 0.7, Oz = axO[1] + rho0, RV = 0.95;   /* pli du cou-de-pied : le coude tourne autour de lui */
  // centre du pied, tranche par tranche vers les orteils : le tour se compte autour du pied lui-même
  const FB = 0.2, fbox = []; for (let i = 0; i < BODY_VERTS; i++) { const z = P[i * 3 + 2], y = P[i * 3 + 1]; if (z < Oz || y > Oy || wOf(i, /^(foot|ball)/) < 0.5) continue; const b = Math.floor((z - Oz) / FB), q = fbox[b] || (fbox[b] = [1e9, -1e9, 0, 0]); q[0] = Math.min(q[0], y); q[1] = Math.max(q[1], y); q[2] += Math.abs(P[i * 3]); q[3]++; }
  const fmid = []; for (let b = 0; b < fbox.length; b++) { const q = fbox[b] || fbox[b - 1]; fbox[b] = q; fmid.push([(q[0] + q[1]) / 2, q[2] / q[3]]); }
  for (let pass = 0; pass < 2; pass++) { const c = fmid.map((q) => q.slice()); for (let b = 0; b < c.length; b++) for (let j = 0; j < 2; j++) fmid[b][j] = (c[Math.max(0, b - 1)][j] + 2 * c[b][j] + c[Math.min(c.length - 1, b + 1)][j]) / 4; }
  const footMid = (dz, j) => { const f = Math.min(fmid.length - 1.001, Math.max(0, dz / FB - 0.5)), b = Math.floor(f); return fmid[b][j] + (fmid[b + 1][j] - fmid[b][j]) * (f - b); };
  const legAt = (x, y, z, out, o) => {
    const dy = y - Oy, dz = z - Oz; let ye = y, zr, v, ax;
    if (dy >= 0) { ax = axisOf(y); zr = z - ax[1]; v = y - y0; }
    else { ye = Oy; ax = axO; if (dz <= 0) { const be = Math.atan2(-dy, -dz); zr = rho0 - Math.hypot(dy, dz); v = Oy - y0 - RV * be; } else { const t = sm(dz / 0.5); zr = y - ((Oy - rho0) * (1 - t) + footMid(dz, 0) * t); ax = [axO[0] * (1 - t) + footMid(dz, 1) * t, 0]; v = Oy - y0 - RV * Math.PI / 2 - dz; } }
    const ph = Math.atan2(zr, Math.abs(x) - ax[0]);
    const f = Math.min(ns - 1.001, Math.max(0, (ye - y0) / SL)), k = Math.floor(f), u = f - k, arc = arcAt(k, ph) * (1 - u) + arcAt(k + 1, ph) * u, L = rad[k].L * (1 - u) + rad[k + 1].L * u;
    const ps = Math.max(-1, Math.min(1, arc / L)) * Math.PI;
    out[o] = Math.sin(ps); out[o + 1] = Math.cos(ps); out[o + 2] = v / MESH_CELL; out[o + 3] = L / (Math.PI * MESH_CELL);
  };
  for (let i = 0; i < D.N; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], sd = x >= 0 ? 'l' : 'r', A = arms[sd];
    // bras : position le long de l'axe épaule → coude → poignet → doigts ; hors du bras (côtes, hanches), la valeur redevient négative
    let a = -1; const aw = i < BODY_VERTS ? wOf(i, /^(upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)/) : 0;
    if (aw > 0.02) {
      const q = [x - A.S[0], y - A.S[1], z - A.S[2]], t = dot(q, A.d1), perp = Math.sqrt(Math.max(0, dot(q, q) - t * t));
      a = t / A.l1 - Math.max(0, perp - 0.75) * 0.6;
      if (t > A.l1 && wOf(i, /^(lowerarm|hand|index|middle|pinky|ring|thumb)/) > 0.3) {
        const t2 = dot([x - A.E[0], y - A.E[1], z - A.E[2]], A.d2);
        a = t2 <= A.l2 ? 1 + Math.max(0, t2) / A.l2 : 2 + dot([x - A.W[0], y - A.W[1], z - A.W[2]], A.d3) / A.l3;
      }
      a = Math.max(-1, a) * sm(aw / 0.2) - (1 - sm(aw / 0.2));
    }
    // encolure : distance à l'axe du cou, qui décroît vers la tête et croît sous les clavicules (une boucle nette autour du cou)
    const n = Math.hypot(x, z - neck[2]) + 2 * Math.max(0, neck[1] - 0.5 - y) - 2.5 * Math.max(0, y - neck[1]);
    g[i * 3] = hOf(y); g[i * 3 + 1] = a; g[i * 3 + 2] = n;
    // mailles : angle autour de l'axe réel de la jambe (centre de chaque tranche) ; au-dessus de l'entrejambe l'axe rejoint celui du corps.
    // La hauteur est comptée en mailles, d'autant plus serrées que la jambe est fine : les losanges restent réguliers de la cheville à la hanche.
    legAt(x, y, z, l, i * 4);
  }
  const G = new Float32Array(D.V * 3), Lg = new Float32Array(D.V * 4);
  for (let r = 0; r < D.V; r++) { for (let k = 0; k < 3; k++) G[r * 3 + k] = g[D.weld[r] * 3 + k]; for (let k = 0; k < 4; k++) Lg[r * 4 + k] = l[D.weld[r] * 4 + k]; }
  return { g: new THREE.BufferAttribute(G, 3), l: new THREE.BufferAttribute(Lg, 4), raw: l, legAt, P };
}

/** Par sommet : étendue des sous-vêtements de base. Calculé une fois par sexe sur le corps de base. */
function underAttribute(D, sex, sI, sW) {
  const P = D.pos[sex], out = new Uint8Array(D.V), w = new Float32Array(D.N);
  const jy = (n) => { let y = 0; const l = D.joints[D.bi[n]]; for (const i of l) y += P[i * 3 + 1]; return y / l.length; };
  const wOf = (i, re) => { let s = 0; for (let k = 0; k < 4; k++) if (sW[i * 4 + k] && re.test(D.bones[sI[i * 4 + k]].name)) s += sW[i * 4 + k]; return s / 255; };
  // entrejambe : point le plus bas du bassin sur l'axe du corps
  let yc = Infinity; for (let i = 0; i < BODY_VERTS; i++) if (Math.abs(P[i * 3]) < 0.12 && P[i * 3 + 1] < yc && wOf(i, /^(pelvis|thigh)/) > 0.9) yc = P[i * 3 + 1];
  const top = jy('pelvis') + 0.55;
  // poitrine (corps féminin) : hauteur repérée par le sommet le plus déplacé par la forme « volume »
  let ny = 0, nz = 0; const cup = D.targets['f:cup+'];
  if (sex === 'f' && cup) { let best = 0; for (let j = 0; j < cup.ti.length; j++) { const m = Math.abs(cup.td[j * 3 + 2]); if (cup.ti[j] < BODY_VERTS && m > best) { best = m; ny = P[cup.ti[j] * 3 + 1]; nz = P[cup.ti[j] * 3 + 2]; } } }
  for (let i = 0; i < BODY_VERTS; i++) {
    const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2];
    // slip : échancré devant, plus couvrant derrière
    if (y < top + 0.1 && x < 2.4 && wOf(i, /^(pelvis|thigh|spine_01)/) > 0.6) {
      const low = yc - 0.12 + Math.max(0, x - (z > 0 ? 0.3 : 0.75)) * (z > 0 ? 1.15 : 0.9);
      w[i] = clamp01((y - low) / 0.08 + 0.5) * clamp01((top - y) / 0.08 + 0.5);
    }
    // brassière : bandeau autour du buste
    if (sex === 'f' && ny && y > ny - 1.1 && y < ny + 0.8 && wOf(i, /^(spine_0[23]|clavicle)/) > 0.5 && wOf(i, /^upperarm/) < 0.35) {
      const lo = ny - 0.95, hi = ny + (z > nz - 1.2 ? 0.62 : 0.45);
      const v = clamp01((y - lo) / 0.08 + 0.5) * clamp01((hi - y) / 0.08 + 0.5);
      if (v > w[i]) w[i] = v;
    }
  }
  for (let r = 0; r < D.V; r++) out[r] = Math.round(w[D.weld[r]] * 255);
  return new THREE.BufferAttribute(out, 1, true);
}

/** Animations : une piste de rotation par os + la position du bassin en « hauteurs de bassin » (propriété norm de l'os). */
function buildClips({ H, buf, base }) {
  const out = {}, B = H.bones.length;
  for (const c of H.clips) {
    const rot = new Int16Array(buf, base + c.rot, c.frames * B * 4), pos = new Float32Array(buf, base + c.pos, c.frames * 3);
    const times = new Float32Array(c.frames); for (let f = 0; f < c.frames; f++) times[f] = f / H.fps;
    const tracks = [];
    H.bones.forEach((b, bi) => {
      const v = new Float32Array(c.frames * 4); let still = true;
      for (let f = 0; f < c.frames; f++) for (let k = 0; k < 4; k++) { const x = rot[(f * B + bi) * 4 + k] / 32767; v[f * 4 + k] = x; if (Math.abs(x - (k === 3 ? 1 : 0)) > 2e-3) still = false; }
      if (!still) tracks.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', times, v));
    });
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.norm', times, new Float32Array(pos)));
    out[c.name] = new THREE.AnimationClip(c.name, c.duration, tracks);
  }
  return out;
}

const GLSL_LAYER = `
  // q : coordonnées des mailles (une unité = une maille). Motifs : 1 résille, 2 dentelle, 3 fibre lumineuse, 4 voile fin, 5 voile à pois.
  void nvLayer(vec4 g, vec4 m, vec2 q, float lum, inout vec3 col, inout float mask, inout vec4 mat, inout vec3 glow) {
    float a = g.a; if (a <= 0.0) return;
    if (m.z > 0.5 && m.z < 1.5) { vec2 f = abs(fract(q) - 0.5); a *= step(0.385, max(f.x, f.y)); }
    else if (m.z > 1.5 && m.z < 2.5) { vec2 f = abs(fract(q * 0.66) - 0.5); float d = length(f); a *= min(1.0, 0.5 + 0.5 * step(0.3, d) * step(d, 0.48) + 0.25 * step(0.44, max(f.x, f.y))); }
    else if (m.z > 2.5 && m.z < 3.5) { vec2 f = abs(fract(q * 0.43) - 0.5); glow = mix(glow, g.rgb * (0.25 + 0.9 * step(0.44, max(f.x, f.y))), a); }
    else if (m.z > 3.5 && m.z < 4.5) a *= 0.56;
    else if (m.z > 4.5) { vec2 f = fract(q * 0.5) - 0.5; a *= 0.5 + 0.5 * (1.0 - smoothstep(0.13, 0.17, length(f))); }
    col = mix(col, g.rgb * (0.78 + lum * 0.6), a); mat = mix(mat, m, a); mask = max(mask, a);
  }
  float nvEdge(float x, float t) { return clamp((x - t) / (fwidth(x) + 1e-5) + 0.5, 0.0, 1.0); }`;
const MESH_CELL = 0.125;   // résille : côté d'une maille sur la peau, en décimètres du corps de base (constant de la cheville à la taille)

function skinMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, envMapIntensity: 0.6 });
  const L6 = () => [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4());
  // uGarb / uGarbMat : résumé par zone de la pièce visible (lu par les tests et la logique de lingerie) ; le dessin passe par les couches uLay*
  const u = { uGarb: { value: ZONES.map(() => new THREE.Vector4()) }, uGarbMat: { value: ZONES.map(() => new THREE.Vector4()) }, uLay: { value: L6() }, uLayM: { value: L6() }, uLayR: { value: L6() }, uLayN: { value: [0, 0, 0, 0, 0, 0] }, uSkinTint: { value: new THREE.Color(1, 1, 1) },
    uUnder: { value: new THREE.Vector4() }, uUnderMat: { value: new THREE.Vector4() }, uLips: { value: new THREE.Vector4() }, uLids: { value: new THREE.Vector4() }, uNails: { value: new THREE.Vector4() }, uFaceMask: { value: HumanAssets.masks } };
  m.userData.cloth = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 nvG; attribute vec4 nvL; attribute float aUnder; varying vec3 vG; varying vec4 vL; varying float vUnder; varying vec2 vGUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = nvG; vL = nvL; vUnder = aUnder; vGUv = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying float vUnder; varying vec2 vGUv;
        uniform vec4 uLay[6]; uniform vec4 uLayM[6]; uniform vec4 uLayR[6]; uniform float uLayN[6]; varying vec3 vG; varying vec4 vL; uniform vec3 uSkinTint; uniform vec4 uUnder; uniform vec4 uUnderMat; uniform vec4 uLips; uniform vec4 uLids; uniform vec4 uNails; uniform sampler2D uFaceMask;${GLSL_LAYER}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= uSkinTint;
        vec3 cFm = texture2D(uFaceMask, vGUv).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, uLids.rgb, cFm.g * uLids.a);
        float cLip = cFm.r * uLips.a, cNail = cFm.b * uNails.a;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.25 + uLips.rgb * 0.85, cLip);
        diffuseColor.rgb = mix(diffuseColor.rgb, uNails.rgb, cNail);
        float cMask = 0.0; vec4 cMat = vec4(0.8, 0.0, 0.0, 0.0); vec3 cGlow = vec3(0.0);
        float cLum = dot(diffuseColor.rgb, vec3(0.3333));
        vec2 cUv = vec2(vGUv.x + vGUv.y, vGUv.x - vGUv.y) * 70.0;
        // jambes et bassin : mailles comptées autour de la jambe (nombre entier : aucun raccord) et le long de sa hauteur
        if (vG.x < 4.02 && vG.y < 0.0) { float cu = atan(vL.x, vL.y) * vL.w, cv = vL.z; cUv = vec2(cu + cv, cu - cv); }
        // sous-vêtements : une doublure opaque d'abord, le motif de la matière (dentelle…) se dessine dessus, jamais sur la peau
        float cU = uUnder.a * smoothstep(0.42, 0.58, vUnder);
        diffuseColor.rgb = mix(diffuseColor.rgb, uUnder.rgb * 0.5, cU);
        nvLayer(vec4(uUnder.rgb, cU), uUnderMat, cUv, cLum, diffuseColor.rgb, cMask, cMat, cGlow);
        // couches peintes, du dessous vers le dessus : chaque bord est une ligne nette (hauteur, manche, encolure), lissée au pixel
        for (int i = 0; i < 6; i++) {
          vec4 cg = uLay[i]; if (cg.a <= 0.0) continue; vec4 cr = uLayR[i];
          float cA = nvEdge(vG.y, cr.z) * (1.0 - nvEdge(vG.y, cr.w)), cH = nvEdge(vG.x, cr.x) * (1.0 - nvEdge(vG.x, cr.y)) * nvEdge(vG.z, uLayN[i]);
          nvLayer(vec4(cg.rgb, cg.a * cA * mix(cH, 1.0, step(0.0, vG.y))), uLayM[i], cUv, cLum, diffuseColor.rgb, cMask, cMat, cGlow);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor - max(cLip * 0.22, cNail * 0.35), cMat.x, cMask);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, cMat.y, cMask);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cGlow;');
  };
  m.customProgramCacheKey = () => 'nova-skin-5';
  return m;
}

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), C = new THREE.Color(), C2 = new THREE.Color();
const TUCK = 0.007; let TK = null;
let P = null, NS = null, J = null, PP = new Float32Array(0), PN = new Float32Array(0);   // tampons de travail partagés (un seul personnage est remodelé à la fois)

/** Libère les tampons propres à une géométrie sans toucher à ceux qu'elle partage avec les autres personnages. */
function freeGeometry(g, shared) { g.setIndex(null); for (const k in shared) g.deleteAttribute(k); g.dispose(); }

function pieceMaterial(pc) {
  const map = pc.tex ? HumanAssets.tex(pc.tex) : null, k = pc.kind;
  if (k === 'hair') return new THREE.MeshStandardMaterial({ map, alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.58, metalness: 0, envMapIntensity: 0.7 });
  if (k === 'brow' || k === 'lash') return new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const sheer = k === 'hose';                                       // bas : voile translucide posé sur la jambe
  const m = new THREE.MeshStandardMaterial({ map, side: sheer ? THREE.FrontSide : THREE.DoubleSide, roughness: k === 'shoes' ? 0.6 : 0.85, metalness: 0, alphaTest: pc.alpha && !sheer ? 0.45 : 0,
    transparent: sheer, depthWrite: !sheer, polygonOffset: sheer, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  if (k === 'bra' || k === 'panty' || k === 'hose' || k === 'belt' || k === 'short' || k === 'top') {      // lingerie et short : motif de tissu (résille, dentelle) dessiné dans la couleur, sans ajourer
    m.userData.pat = { value: 0 }; m.userData.over = { value: new THREE.Vector4(0, 0, 0, 0) }; m.userData.overPat = { value: 0 }; m.userData.flat = { value: 0 }; m.userData.accent = { value: new THREE.Vector4(0, 0, 0, 0) };
    m.onBeforeCompile = (s) => {
      s.uniforms.uAccent = m.userData.accent; s.uniforms.uPat = m.userData.pat; s.uniforms.uOver = m.userData.over; s.uniforms.uOverPat = m.userData.overPat; s.uniforms.uFlat = m.userData.flat;
      const leg = LEG_KINDS.has(k);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;' + (leg ? ' attribute vec4 nvL; varying float vObjL;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = ' + (leg ? 'nvL.xyz; vObjL = nvL.w' : 'position') + ';');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uPat; uniform vec4 uOver; uniform float uOverPat; uniform float uFlat; uniform vec4 uAccent; varying vec3 vObjPos;' + (leg ? ' varying float vObjL;' : '')).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uAccent.rgb * nvAcc * 1.6;').replace('#include <map_fragment>', `float nvAcc = 0.0;
        #include <map_fragment>
        #ifdef USE_MAP
        if (uFlat > 0.5) diffuseColor.rgb = diffuse;                  // sous un vêtement opaque : la pièce n'est plus que du relief, dans la matière du vêtement
        if (uAccent.a > 0.0) { nvAcc = (1.0 - sampledDiffuseColor.a) * uAccent.a; diffuseColor.rgb = mix(diffuseColor.rgb, uAccent.rgb, nvAcc); diffuseColor.a = 1.0; }   // liserés : couleur propre, lumineuse
        if (uPat > 0.5 && uPat < 1.5) { vec2 f = abs(fract(vec2(vMapUv.x + vMapUv.y, vMapUv.x - vMapUv.y) * 46.0) - 0.5); diffuseColor.rgb *= mix(0.42, 1.0, step(0.36, max(f.x, f.y))); }
        else if (uPat > 1.5 && uPat < 2.5) { vec2 f = abs(fract(vMapUv * 34.0) - 0.5); float d = length(f); diffuseColor.rgb *= 0.62 + 0.38 * step(0.3, d) * step(d, 0.47) + 0.2 * step(0.44, max(f.x, f.y)); }
        else if (uPat > 2.5) diffuseColor.rgb *= 0.9 + 0.1 * step(0.5, fract((vMapUv.x * 2.0 + vMapUv.y) * 150.0));   // sergé du denim
        #endif
        if (uOver.a > 0.0) {                                           // vêtement ajouré porté par-dessus (collants résille, haut en dentelle) : ses mailles passent sur la pièce
          ${LEG_KINDS.has(k) ? `float cu = atan(vObjPos.x, vObjPos.y) * vObjL; vec2 c = vec2(cu + vObjPos.z, cu - vObjPos.z)` : 'vec2 c0 = vec2(atan(vObjPos.x, vObjPos.z) * 0.13, vObjPos.y) / 0.034, c = vec2(c0.x + c0.y, c0.x - c0.y)'}, f = abs(fract(c) - 0.5); float a = uOver.a;
          if (uOverPat < 1.5) a *= step(0.385, max(f.x, f.y)); else if (uOverPat > 4.5) { vec2 h = fract(c * 0.5) - 0.5; a *= 0.5 + 0.5 * (1.0 - smoothstep(0.13, 0.17, length(h))); } else if (uOverPat > 3.5) a *= 0.56; else { float d = length(f); a *= min(1.0, 0.5 + 0.5 * step(0.3, d) * step(d, 0.48) + 0.25 * step(0.44, max(f.x, f.y))); }
          diffuseColor.rgb = mix(diffuseColor.rgb, uOver.rgb * 0.9, a);
        }`);
    };
    m.customProgramCacheKey = () => 'nova-under-3' + (LEG_KINDS.has(k) ? 'L' : '');
  }
  return m;
}

export class Human {
  constructor(scene, look, { scale = 1, shadows = true, detail = true, sex } = {}) {
    const A = HumanAssets, D = A.data; look = normalizeLook(sex ? { ...look, sex } : look);
    this.shadows = shadows; this.baseScale = scale; this.detail = detail;
    this.root = new THREE.Group(); this.model = new THREE.Group();
    this.model.rotation.y = Math.PI;                                // le modèle regarde +Z, le jeu avance vers -Z
    this.root.add(this.model); this.head = this.model;               // vue subjective : le corps entier est masqué
    this.bones = {};
    const list = D.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; this.bones[b.name] = o; return o; });
    D.bones.forEach((b, i) => { if (b.parent >= 0) list[b.parent].add(list[i]); });
    this.bones.pelvis.norm = new THREE.Vector3(0, 1, 0);
    this.skeleton = new THREE.Skeleton(list, list.map(() => new THREE.Matrix4()));
    const g = new THREE.BufferGeometry();
    for (const k in D.attrs) g.setAttribute(k, D.attrs[k]);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(D.V * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(D.V * 3), 3));
    this.skinMat = skinMaterial(); this.eyeMat = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0 });
    this.mesh = new THREE.SkinnedMesh(g, [this.skinMat, this.eyeMat]);
    this.mesh.frustumCulled = false; this.mesh.castShadow = shadows; this.mesh.userData.body = true;
    this.model.add(list[0], this.mesh); this.mesh.bind(this.skeleton, new THREE.Matrix4());
    this.parts = {};                                                 // pièces portées : emplacement → { id, mesh }
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const n in A.clips) this.actions[n] = this.mixer.clipAction(A.clips[n]);
    for (const n of ['Sitting_Enter', 'Sitting_Exit', 'Interact', 'Jump_Start', 'Jump_Land', 'PickUp_Table', 'Punch_Jab', 'Punch_Cross', 'Roll', 'Hit_Chest']) { const a = this.actions[n]; a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    this.current = null; this.once = null; this.wasSeated = false; this.stepped = false; this.sitY = 0; this.lastPhase = 0;
    this.mixer.addEventListener('finished', (e) => { if (this.once && e.action === this.actions[this.once]) this.once = null; });
    this.applyLook(look);
    this.play('Idle_Loop', 0); this.mixer.update(Math.random() * 2);
    scene.add(this.root);
  }

  /** Applique une apparence complète (morphologie, visage, teint, coiffure, tenue), à chaud. */
  applyLook(raw) {
    const A = HumanAssets, D = A.data, look = normalizeLook(raw);
    this.look = look; this.sex = look.sex;
    // pièces rapportées
    // quelles pièces modelées sont réellement portées, et lesquelles sont peintes : une seule règle, dans Wardrobe.dress()
    const { short, cov, want: worn } = dress(look, A.pieces), f = look.sex === 'f';
    const want = { hair: look.hair, brow: look.brows, lash: this.detail ? 'lash01' : '', outfit: look.outfit.id, shoes: look.footwear.id, ...worn };
    // filet de sécurité : si une pièce de lingerie manque dans les données, les sous-vêtements peints de la 0.5.0 reprennent le relais
    this.safety = !(A.pieces[look.panty.id] && (!f || A.pieces[look.bra.id]));
    for (const slot of SLOTS) {
      const id = A.pieces[want[slot]] ? want[slot] : '', cur = this.parts[slot];
      if (cur && cur.id === id) continue;
      if (cur) { cur.mesh.removeFromParent(); freeGeometry(cur.mesh.geometry, cur.pc.attrs); cur.mesh.material.dispose(); delete this.parts[slot]; }
      if (!id) continue;
      const pc = A.pieces[id], g = new THREE.BufferGeometry(), n = pc.pv.length;
      g.setIndex(this.detail || !pc.lod ? pc.index : pc.lod); for (const k in pc.attrs) g.setAttribute(k, pc.attrs[k]);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const mesh = new THREE.SkinnedMesh(g, pieceMaterial(pc));
      mesh.frustumCulled = false; mesh.castShadow = this.shadows && (slot === 'hair' || slot === 'outfit'); mesh.renderOrder = slot === 'brow' || slot === 'lash' ? 2 : slot === 'hose' || slot === 'belt' ? 1 : 0;
      this.model.add(mesh); mesh.bind(this.skeleton, new THREE.Matrix4());
      this.parts[slot] = { id, pc, mesh };
    }
    // tant que la texture d'une pièce de lingerie n'est pas arrivée (réseau lent, hors ligne), les sous-vêtements peints la remplacent
    this.mesh.onBeforeRender = () => {
      const wait = this.safety || (this.parts.panty && !this.parts.panty.mesh.material.map?.image) || (this.parts.bra && !this.parts.bra.mesh.material.map?.image);
      this.skinMat.userData.cloth.uUnder.value.w = wait ? 1 : 0;
    };
    // corps : les triangles recouverts par la tenue et les chaussures sont retirés
    const topo = topology(D, this.detail, ['outfit', 'shoes', 'bra', 'panty', 'belt', 'short', 'top'].map((sl) => this.parts[sl]?.id).filter(Boolean)), g = this.mesh.geometry;
    if (g.index !== topo.attr) { g.setIndex(topo.attr); g.clearGroups(); g.addGroup(0, topo.body, 0); g.addGroup(topo.body, topo.eyes, 1); }
    const key = look.sex + JSON.stringify(look.morphs) + SLOTS.map((sl) => this.parts[sl]?.id || '').join('|');
    if (key !== this.shapeKey) { this.shapeKey = key; this.reshape(); }
    // taille : celle du corps modelé × curseur, toujours ramenée dans une plage adulte
    const [h0, h1] = ADULT_HEIGHT[look.sex], hk = Math.min(h1, Math.max(h0, this.bodyHeight * look.height)) / this.bodyHeight;
    this.unit = this.baseScale * hk; this.model.scale.setScalar(this.unit);
    // peau : texture selon le teint, ramenée à la nuance choisie
    const u = this.skinMat.userData.cloth, sk = SKINS.find((x) => x.id === look.skin) || SKINS[2], texId = 'skin_' + sk.t + '_' + look.sex, avg = A.skins[texId]?.avg || [0.8, 0.6, 0.5];
    this.skinMat.map = A.tex(texId);
    C.set(sk.c); C2.setRGB(avg[0], avg[1], avg[2], THREE.SRGBColorSpace);
    u.uSkinTint.value.setRGB(Math.min(1.8, C.r / C2.r), Math.min(1.8, C.g / C2.g), Math.min(1.8, C.b / C2.b));
    cov.forEach((p, i) => {
      if (!p) { u.uGarb.value[i].set(0, 0, 0, 0); return; }
      C.set(p.color); u.uGarb.value[i].set(C.r, C.g, C.b, 1); u.uGarbMat.value[i].fromArray(MATERIALS[p.mat].v);
    });
    const lay = layers(look, [short && 'bottom', this.parts.top && 'top'].filter(Boolean));   /* une pièce modelée remplace la coupe peinte : rien ne dépasse de ses bords */
    for (let i = 0; i < 6; i++) {
      const y = lay[i]; if (!y) { u.uLay.value[i].set(0, 0, 0, 0); continue; }
      const sh = cutShape(y.cut); C.set(y.p.color); u.uLay.value[i].set(C.r, C.g, C.b, 1); u.uLayM.value[i].fromArray(MATERIALS[y.p.mat].v); u.uLayR.value[i].set(sh[0], sh[1], sh[2], sh[3]); u.uLayN.value[i] = sh[4];
    }
    C.set(look.panty.color); u.uUnder.value.set(C.r, C.g, C.b, this.safety ? 1 : 0); u.uUnderMat.value.set(0.85, 0, 0, 0.85);
    const tint = (v, hex, a) => { if (hex) { C.set(hex); v.set(C.r, C.g, C.b, a); } else v.set(0, 0, 0, 0); };
    tint(u.uLips.value, look.lipColor, 0.9); tint(u.uLids.value, look.lidColor, 0.6); tint(u.uNails.value, look.nailColor, 0.95);
    this.eyeMat.map = A.eye(look.eyeColor);
    const P_ = this.parts;
    if (P_.hair) P_.hair.mesh.material.color.set(look.hairColor).multiplyScalar(1.5);
    if (P_.brow) P_.brow.mesh.material.color.set(look.hairColor).multiplyScalar(0.55);
    for (const [slot, d, zone] of [['bra', look.bra, Z.chest], ['panty', look.panty, Z.pelvis], ['hose', look.hose, -1], ['belt', look.hose, Z.pelvis]]) {
      const pm = P_[slot]?.mesh.material; if (!pm) continue;
      const fin = FINISHES[d.finish || 'satin'].v, ud = pm.userData, g = zone >= 0 ? cov[zone] : null, gv = g && MATERIALS[g.mat].v, thin = g && sheer(g.mat);
      pm.color.set(d.color); pm.roughness = fin[0]; pm.metalness = fin[1]; ud.pat.value = fin[2]; ud.flat.value = 0; ud.over.value.set(0, 0, 0, 0);
      if (g && thin) { C.set(g.color); ud.over.value.set(C.r, C.g, C.b, 1); ud.overPat.value = gv[2]; }
      else if (g) { pm.color.set(g.color); pm.roughness = gv[0]; pm.metalness = gv[1]; ud.pat.value = 0; ud.flat.value = 1; }
    }
    if (P_.top) { const pm = P_.top.mesh.material, b = look.parts.top, v = MATERIALS[b.mat].v; pm.color.set(b.color); pm.roughness = v[0]; pm.metalness = v[1]; pm.userData.pat.value = v[2] === 1 || v[2] === 2 ? v[2] : b.mat === 'jean' ? 3 : 0; pm.userData.accent.value.set(0, 0, 0, 0); }
    if (P_.short) { const pm = P_.short.mesh.material, b = look.parts.bottom, v = MATERIALS[b.mat].v; pm.color.set(b.color); pm.roughness = v[0]; pm.metalness = v[1]; pm.userData.pat.value = v[2] === 1 || v[2] === 2 ? v[2] : b.mat === 'jean' ? 3 : 0;
      // liserés des coupes techniques : rouge néon, ou cyan si le short est déjà rouge
      if (P_.short.pc.accent) { C.set(b.color); const red = C.r > 0.5 && C.g < 0.35; C.set(red ? '#3af0ff' : '#ff2d4a'); pm.userData.accent.value.set(C.r, C.g, C.b, 1); } else pm.userData.accent.value.set(0, 0, 0, 0); }
    if (P_.outfit) P_.outfit.mesh.material.color.set(look.outfit.color);
    if (P_.shoes) P_.shoes.mesh.material.color.set(look.footwear.color);
    return true;
  }

  /** Recalcule sommets, normales et articulations pour la morphologie courante, puis rajuste les pièces portées. */
  reshape() {
    const D = HumanAssets.data, N = D.N, g = this.mesh.geometry, pa = g.attributes.position.array, na = g.attributes.normal.array, weld = D.weld;
    if (!P) { P = new Float32Array(N * 3); NS = new Float32Array(N * 3); J = new Float32Array(D.bones.length * 3); }
    if (g.attributes.aUnder !== D.under[this.sex]) { g.setAttribute('aUnder', D.under[this.sex]); g.setAttribute('nvG', D.garb[this.sex].g); g.setAttribute('nvL', D.garb[this.sex].l); }
    P.set(D.pos[this.sex]);
    for (const [name, w] of morphWeights(this.look.morphs, this.sex)) {
      const t = D.targets[name]; if (!t) continue;
      const k = t.scale * w, ti = t.ti, td = t.td;
      for (let j = 0, n = ti.length; j < n; j++) { const i = ti[j] * 3, o = j * 3; P[i] += td[o] * k; P[i + 1] += td[o + 1] * k; P[i + 2] += td[o + 2] * k; }
    }
    // décimètres → mètres, pieds au sol
    let ground = 0; for (const i of D.joints[0]) ground += P[i * 3 + 1]; ground /= D.joints[0].length;
    for (let i = 0; i < N * 3; i += 3) { P[i] *= 0.1; P[i + 1] = (P[i + 1] - ground) * 0.1; P[i + 2] *= 0.1; }
    for (let r = 0, n = D.V; r < n; r++) { const b = weld[r] * 3, o = r * 3; pa[o] = P[b]; pa[o + 1] = P[b + 1]; pa[o + 2] = P[b + 2]; }
    // normales lissées par-dessus les coutures de texture (sur le maillage complet, même si une tenue en masque une partie)
    NS.fill(0); const ix = (this.detail ? D.full : D.lod).attr.array;
    for (let t = 0, n = ix.length; t < n; t += 3) {
      const a = weld[ix[t]] * 3, b = weld[ix[t + 1]] * 3, c = weld[ix[t + 2]] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      NS[a] += nx; NS[a + 1] += ny; NS[a + 2] += nz; NS[b] += nx; NS[b + 1] += ny; NS[b + 2] += nz; NS[c] += nx; NS[c + 1] += ny; NS[c + 2] += nz;
    }
    for (let r = 0, n = D.V; r < n; r++) { const b = weld[r] * 3, o = r * 3, l = Math.hypot(NS[b], NS[b + 1], NS[b + 2]) || 1; na[o] = NS[b] / l; na[o + 1] = NS[b + 1] / l; na[o + 2] = NS[b + 2] / l; }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
    // articulations : centre des repères portés par le maillage → os alignés sur les axes, placés aux bons endroits
    D.joints.forEach((l, i) => { let x = 0, y = 0, z = 0; for (const v of l) { x += P[v * 3]; y += P[v * 3 + 1]; z += P[v * 3 + 2]; } J[i * 3] = x / l.length; J[i * 3 + 1] = y / l.length; J[i * 3 + 2] = z / l.length; });
    const bones = this.skeleton.bones;
    D.bones.forEach((b, i) => {
      const p = b.parent * 3, o = i * 3;
      if (b.parent >= 0) bones[i].position.set(J[o] - J[p], J[o + 1] - J[p + 1], J[o + 2] - J[p + 2]); else bones[i].position.set(J[o], J[o + 1], J[o + 2]);
      this.skeleton.boneInverses[i].makeTranslation(-J[o], -J[o + 1], -J[o + 2]);
    });
    this.hipY = J[D.bi.pelvis * 3 + 1];
    let ey = 0; for (const i of D.eyeVerts) ey += P[i * 3 + 1]; this.eyeY = ey / D.eyeVerts.length;
    let top = 0; for (const i of D.headVerts) if (P[i * 3 + 1] > top) top = P[i * 3 + 1];
    this.bodyHeight = top;
    for (const slot of SLOTS) if (this.parts[slot]) this.fit(this.parts[slot]);
    // sous la lingerie, la peau est rentrée de quelques millimètres : elle ne traverse pas le tissu, même sur une morphologie marquée
    if (!TK) TK = new Uint8Array(N); let tucked = false;
    for (const slot of ['bra', 'panty', 'belt', 'short', 'top', 'shoes']) { const tk = this.parts[slot]?.pc.tuck; if (tk) { if (!tucked) { TK.fill(0); tucked = true; } for (const i of tk) TK[i] = 1; } }
    if (tucked) for (let r = 0, n = D.R; r < n; r++) if (TK[weld[r]]) { const o = r * 3; pa[o] -= na[o] * TUCK; pa[o + 1] -= na[o + 1] * TUCK; pa[o + 2] -= na[o + 2] * TUCK; }
    // semelles : le point le plus bas (pied nu ou chaussure) repose sur le sol
    let low = Infinity;
    if (this.parts.shoes) { const a = this.parts.shoes.mesh.geometry.attributes.position.array; for (let i = 1; i < a.length; i += 3) if (a[i] < low) low = a[i]; }
    else for (const i of D.footVerts) if (P[i * 3 + 1] < low) low = P[i * 3 + 1];
    this.lift = Number.isFinite(low) ? -low : 0;
    // points d'appui : sous chaque os du pied, les sommets les plus bas (talon, plante, pointe) suivront l'animation
    const sm = this.parts.shoes ? this.parts.shoes.mesh : this.mesh, sp = sm.geometry.attributes.position.array, si = sm.geometry.attributes.skinIndex.array, sw = sm.geometry.attributes.skinWeight.array;
    this.soles = [];
    for (const n of SOLE_BONES) {
      const b = D.bi[n], own = []; let z0 = Infinity, z1 = -Infinity;
      for (let v = 0, c = sp.length / 3; v < c; v++) { let w = 0, t = 0; for (let k = 0; k < 4; k++) { t += sw[v * 4 + k]; if (si[v * 4 + k] === b) w += sw[v * 4 + k]; } if (w * 2 > t) { own.push(v); const z = sp[v * 3 + 2]; if (z < z0) z0 = z; if (z > z1) z1 = z; } }
      const best = [-1, -1, -1];
      for (const v of own) { const k = Math.min(2, Math.floor((sp[v * 3 + 2] - z0) / (z1 - z0 + 1e-6) * 3)); if (best[k] < 0 || sp[v * 3 + 1] < sp[best[k] * 3 + 1]) best[k] = v; }
      for (const v of best) if (v >= 0) this.soles.push({ bone: bones[b], x: sp[v * 3] - J[b * 3], y: sp[v * 3 + 1] - J[b * 3 + 1], z: sp[v * 3 + 2] - J[b * 3 + 2] });
    }
    // gabarit du tronc : demi-largeur du bassin, des cuisses et du buste par tranche de hauteur (les mains ne doivent jamais y entrer)
    const ba = this.mesh.geometry.attributes, bp = ba.position.array, bsi = ba.skinIndex.array, bsw = ba.skinWeight.array, trunk = TRUNK.map((n) => D.bi[n]);
    this.girth = new Float32Array(GIRTH_N); this.girthY = 0.4 * this.hipY; this.girthD = 1.1 * this.hipY / GIRTH_N;
    for (let v = 0, c = bp.length / 3; v < c; v++) {
      let m = 0; for (let k = 1; k < 4; k++) if (bsw[v * 4 + k] > bsw[v * 4 + m]) m = k;
      if (!trunk.includes(bsi[v * 4 + m])) continue;
      const k = Math.floor((bp[v * 3 + 1] - this.girthY) / this.girthD), x = Math.abs(bp[v * 3]); if (k >= 0 && k < GIRTH_N && x > this.girth[k]) this.girth[k] = x;
    }
    this.footY = NaN;                                                // repart de la hauteur de repos à la prochaine image
  }

  /** Pose une pièce sur le corps courant : chaque sommet suit ses trois sommets d'attache. */
  fit({ pc, mesh }) {
    const n = pc.n, pr = pc.pr, pw = pc.pw, po = pc.po, pv = pc.pv, g = mesh.geometry, pa = g.attributes.position.array, na = g.attributes.normal.array;
    if (PP.length < n * 3) { PP = new Float32Array(n * 3); PN = new Float32Array(n * 3); }
    // pièces portées sous des collants : elles reprennent la trame des mailles de la peau (mêmes coordonnées, lues aux points d'attache)
    if (LEG_KINDS.has(pc.kind) && mesh.userData.legSex !== this.sex) {
      // (calculée à la position de repos du sommet sur le corps de base, et non à ses points d'attache : une pièce lissée a glissé le long de la peau)
      mesh.userData.legSex = this.sex; const G = HumanAssets.data.garb[this.sex], B = G.P, m = pv.length, out = new Float32Array(m * 4), q = [0, 0, 0];
      const s0 = pc.scale.map((s, ax) => s ? Math.abs(B[s[0] * 3 + ax] - B[s[1] * 3 + ax]) / s[2] : 1);
      for (let r = 0; r < m; r++) { const o = pv[r] * 3; for (let k = 0; k < 3; k++) q[k] = B[pr[o] * 3 + k] * pw[o] + B[pr[o + 1] * 3 + k] * pw[o + 1] + B[pr[o + 2] * 3 + k] * pw[o + 2] + po[o + k] * s0[k]; G.legAt(q[0], q[1], q[2], out, r * 4); }
      g.setAttribute('nvL', new THREE.BufferAttribute(out, 4));
    }
    const sc = pc.scale.map((s, ax) => s ? Math.abs(P[s[0] * 3 + ax] - P[s[1] * 3 + ax]) / s[2] : 0.1);
    for (let i = 0; i < n; i++) {
      const o = i * 3, a = pr[o] * 3, b = pr[o + 1] * 3, c = pr[o + 2] * 3, wa = pw[o], wb = pw[o + 1], wc = pw[o + 2];
      PP[o] = P[a] * wa + P[b] * wb + P[c] * wc + po[o] * sc[0];
      PP[o + 1] = P[a + 1] * wa + P[b + 1] * wb + P[c + 1] * wc + po[o + 1] * sc[1];
      PP[o + 2] = P[a + 2] * wa + P[b + 2] * wb + P[c + 2] * wc + po[o + 2] * sc[2];
    }
    // un haut porté par-dessus un short tombe devant sa ceinture : son bas s'écarte du corps de l'épaisseur du short (sinon la ceinture le traverse)
    if (pc.kind === 'short') { let y = -1e9; for (let i = 0; i < n; i++) if (PP[i * 3 + 1] > y) y = PP[i * 3 + 1]; this.shortTop = y; }
    else if (pc.kind === 'top' && this.parts.short) { const yS = this.shortTop + 0.05;
      for (let i = 0; i < n; i++) { const o = i * 3, t = (yS - PP[o + 1]) / 0.03; if (t <= 0) continue; const l = Math.hypot(po[o], po[o + 1], po[o + 2]) || 1, e = 0.014 * (t >= 1 ? 1 : t * t * (3 - 2 * t)) / l; PP[o] += po[o] * e; PP[o + 1] += po[o + 1] * e; PP[o + 2] += po[o + 2] * e; } }
    PN.fill(0, 0, n * 3); const ix = pc.index.array;
    for (let t = 0, m = ix.length; t < m; t += 3) {
      const a = pv[ix[t]] * 3, b = pv[ix[t + 1]] * 3, c = pv[ix[t + 2]] * 3;
      const ux = PP[b] - PP[a], uy = PP[b + 1] - PP[a + 1], uz = PP[b + 2] - PP[a + 2], vx = PP[c] - PP[a], vy = PP[c + 1] - PP[a + 1], vz = PP[c + 2] - PP[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      PN[a] += nx; PN[a + 1] += ny; PN[a + 2] += nz; PN[b] += nx; PN[b + 1] += ny; PN[b + 2] += nz; PN[c] += nx; PN[c + 1] += ny; PN[c + 2] += nz;
    }
    for (let r = 0, m = pv.length; r < m; r++) {
      const b = pv[r] * 3, o = r * 3, l = Math.hypot(PN[b], PN[b + 1], PN[b + 2]) || 1;
      pa[o] = PP[b]; pa[o + 1] = PP[b + 1]; pa[o + 2] = PP[b + 2]; na[o] = PN[b] / l; na[o + 1] = PN[b + 1] / l; na[o + 2] = PN[b + 2] / l;
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
  }

  /** Hauteur des yeux au-dessus des pieds (mètres), pour les caméras. */
  get eyeHeight() { return this.eyeY * this.unit; }

  setFirstPerson(on) { this.model.visible = !on; }

  play(name, fade = 0.22, from = this.current) {
    if (this.current === name) return;
    const next = this.actions[name], prev = this.actions[from];
    next.reset(); next.enabled = true; next.setEffectiveWeight(1); next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
    // aucune autre animation ne doit rester mélangée : une boucle oubliée à plein poids déforme toutes les poses suivantes
    for (const n in this.actions) { const a = this.actions[n]; if (a !== next && a !== prev && a.isRunning() && a.getEffectiveWeight() > 0) a.fadeOut(fade); }
    this.current = name;
  }
  /** Joue une animation ponctuelle (interaction, s'asseoir…) et renvoie sa durée en secondes. */
  gesture(name) { if (!this.actions[name]) return 0; this.once = name; const from = this.current; this.current = null; this.play(name, 0.15, from); return this.actions[name].getClip().duration; }
  /** Se relever : renvoie la durée pendant laquelle le personnage doit rester sur le siège. */
  standUp() { return this.gesture('Sitting_Exit') * 0.8; }

  update(dt, s) {
    this.stepped = false;
    const seated = !!s.seated, moving = s.speed > 0.15 && !seated;
    if (seated && !this.wasSeated && !s.driving) this.gesture('Sitting_Enter');
    if (!seated && this.wasSeated) this.once = null;
    if (this.once && (moving || !s.onGround) && !/Sitting|Punch|Roll|Hit/.test(this.once)) this.once = null;
    this.wasSeated = seated;
    let name, rate = 1;
    if (s.driving && !s.passenger) name = 'Driving_Loop';
    else if (seated) name = s.talking ? 'Sitting_Talking_Loop' : 'Sitting_Idle_Loop';
    else if (!s.onGround) name = 'Jump_Loop';
    else if (s.crouch) { name = moving ? 'Crouch_Fwd_Loop' : 'Crouch_Idle_Loop'; rate = moving ? THREE.MathUtils.clamp(s.speed / 1.2, 0.6, 1.5) : 1; }
    else if (moving) {
      const g = s.speed < 1.9 ? GAITS[0] : s.speed < 4.4 ? GAITS[1] : GAITS[2];
      name = g[0]; rate = THREE.MathUtils.clamp(s.speed / g[1], 0.55, 1.5);
    } else name = s.dance ? 'Dance_Loop' : s.talking ? 'Idle_Talking_Loop' : 'Idle_Loop';
    if (!this.once) this.play(name, seated || this.current?.startsWith('Sitting') ? 0.3 : 0.22);
    const act = this.actions[this.current]; if (act && !this.once) act.timeScale = rate;
    // les retouches de posture de l'image précédente sont retirées avant l'animation : le mélangeur ne réécrit un os que si sa valeur change
    if (this.posed) { for (const n of this.posed) this.bones[n].quaternion.copy(this.poseQ[n]); this.posed.length = 0; } else { this.posed = []; this.poseQ = {}; }
    // (un os déjà retouché dans cette image n'est pas sauvegardé une seconde fois : c'est sa valeur d'animation qui doit être rendue)
    const keep = (n) => this.keep(n);
    this.mixer.update(dt);
    const pelvis = this.bones.pelvis; pelvis.position.copy(pelvis.norm).multiplyScalar(this.hipY);   // l'animation s'adapte à la longueur des jambes
    if (moving && s.onGround && act) {                               // un « pas » à chaque demi-cycle de marche
      const ph = Math.floor((act.time / act.getClip().duration) * 2 + 0.3);
      if (ph !== this.lastPhase) { this.lastPhase = ph; this.stepped = true; }
    }
    // assis : l'animation suppose une chaise ; on pose le bassin réel sur l'assise (root = dessus du siège)
    let want = 0;
    if (seated) {
      this.root.updateMatrixWorld(true);
      const py = pelvis.getWorldPosition(V).y - this.root.position.y - this.model.position.y;   // hauteur du bassin sans correction
      want = 0.12 - py;
      // les semelles ne passent jamais sous le sol : debout devant le siège (il s'assoit, il se relève), ce sont elles qui portent le personnage
      if (!s.driving && this.soles.length) {
        for (const n of SOLE_TIPS) this.bones[n].updateWorldMatrix(true, false);
        let lo = Infinity; for (const p of this.soles) { const e = p.bone.matrixWorld.elements, y = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]; if (y < lo) lo = y; }
        const floor = -(s.seatH || 0.43) - (lo - this.root.position.y - this.model.position.y); if (floor > want) want = floor;
      }
      if (!this.sat) this.sitY = want;                               // première image assise : pas de glissement depuis la position debout
    } else if (this.sat) { this.sitY = 0; this.footY = NaN; }
    this.sat = seated;
    this.sitY += (want - this.sitY) * Math.min(1, dt * 20); if (!Number.isFinite(this.footY)) { this.footY = this.lift * this.unit; this.footSnap = true; }
    this.model.position.y = this.sitY + (seated ? 0 : this.footY);
    // posture : au repos, jambes resserrées et bras le long du corps (l'animation d'origine campe le personnage jambes écartées)
    const rest = !this.once && !seated && !moving && s.onGround && !s.crouch ? 1 : 0, walk = moving && !s.crouch && s.speed < 1.9 ? 1 : 0;
    this.poseK = (this.poseK || 0) + (rest - (this.poseK || 0)) * Math.min(1, dt * 6); this.walkK = (this.walkK || 0) + (walk - (this.walkK || 0)) * Math.min(1, dt * 6);
    const fem = this.sex === 'f' ? 1 : 0, leg = this.poseK * (POSE.leg + fem * POSE.legF) + this.walkK * (POSE.walkLeg + fem * POSE.walkLegF), arm = this.poseK * (POSE.arm + fem * POSE.armF) + this.walkK * POSE.walkArm;
    if (Math.abs(leg) > 1e-3) for (const [sd, sg] of [['l', -1], ['r', 1]]) {
      keep('thigh_' + sd).quaternion.premultiply(QA.setFromAxisAngle(AXZ, sg * leg)); keep('foot_' + sd).quaternion.premultiply(QA.setFromAxisAngle(AXZ, -sg * leg));
    }
    // talons : le pied est porté sur la pointe (l'os du pied s'incline, l'avant-pied reste à plat) ; l'appui au sol qui suit en tient compte
    const heel = this.parts.shoes?.pc.heel || 0;
    if (heel) for (const sd of ['l', 'r']) { keep('foot_' + sd).quaternion.premultiply(QA.setFromAxisAngle(AXX, heel)); keep('ball_' + sd).quaternion.premultiply(QA.setFromAxisAngle(AXX, -heel)); }
    // bras : resserrés au repos, mais écartés autant qu'il le faut pour que la main reste hors du gabarit des hanches (toutes morphologies)
    const out = this.armOut || (this.armOut = [0, 0]), free = !seated && !s.driving;
    [['l', -1], ['r', 1]].forEach(([sd, sg], i) => {
      const ang = arm - out[i]; if (Math.abs(ang) > 1e-3) keep('upperarm_' + sd).quaternion.premultiply(QA.setFromAxisAngle(AXZ, sg * ang));
      let err = -0.5;
      if (free && this.girth) {
        const hb = this.bones['hand_' + sd]; hb.updateWorldMatrix(true, false);
        this.model.worldToLocal(V.setFromMatrixPosition(hb.matrixWorld)); this.model.worldToLocal(V2.setFromMatrixPosition(this.bones['upperarm_' + sd].matrixWorld));
        this.model.worldToLocal(V3.setFromMatrixPosition(pelvis.matrixWorld)); V.x -= V3.x; V.z -= V3.z;   // gabarit centré sur le bassin, qui se déhanche
        const k = Math.round((V.y - this.girthY) / this.girthD - 0.5), near = THREE.MathUtils.clamp((0.22 - Math.abs(V.z)) / 0.08, 0, 1);
        if (k >= 0 && k < GIRTH_N && near > 0) err = near * (Math.max(this.girth[k], this.girth[Math.max(0, k - 1)], this.girth[Math.min(GIRTH_N - 1, k + 1)]) + HAND_GAP - Math.abs(V.x)) / Math.max(0.3, V.distanceTo(V2));
      }
      out[i] = THREE.MathUtils.clamp(out[i] + err * Math.min(1, dt * 10), 0, 0.7);
    });
    // bras ramenés vers l'avant (repos, marche, discussion) : l'épaule pivote autour de l'axe latéral du personnage, le coude se détend
    // au repos, chaque main est posée à hauteur de cuisse, juste devant l'axe du bassin (les deux bras deviennent symétriques) ; en marche, l'épaule pivote simplement vers l'avant
    const calm = !seated && !s.driving && s.onGround && !s.crouch && !s.fight && !this.once, wk = calm && moving ? (s.speed < 1.9 ? 0.5 : s.speed < 4.4 ? 0.3 : 0.1) : 0;
    this.fwdK = (this.fwdK || 0) + (wk - (this.fwdK || 0)) * Math.min(1, dt * 6);
    if (this.fwdK > 0.01) for (const sd of ['l', 'r']) this.turn('upperarm_' + sd, AXX, -POSE.armFwd * this.fwdK);
    if (this.poseK > 0.01 && calm && !s.noRest) { this.model.updateWorldMatrix(true, false); this.model.worldToLocal(this.bonePos('pelvis', V3));
      for (const sd of ['l', 'r']) { this.model.worldToLocal(this.bonePos('hand_' + sd, V)); V.z = V3.z + 0.045; V.y -= 0.01; this.model.localToWorld(V); this.reach(sd, V2.copy(V), this.poseK); } }
    // appui au sol : la semelle la plus basse de la pose réellement jouée (animation + posture) repose sur le sol
    if (!seated && s.onGround && this.soles.length) {
      for (const n of SOLE_TIPS) this.bones[n].updateWorldMatrix(true, false);
      let lo = Infinity;
      for (const p of this.soles) { const e = p.bone.matrixWorld.elements, y = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]; if (y < lo) lo = y; }
      const base = this.lift * this.unit, goal = THREE.MathUtils.clamp(this.footY - (lo - this.root.position.y), base - 0.04, base + 0.15);
      if (Number.isFinite(goal)) this.footY += (goal - this.footY) * (this.footSnap ? 1 : Math.min(1, dt * 25));
      this.footSnap = false; this.model.position.y = this.sitY + this.footY;
    }
    const hy = THREE.MathUtils.clamp(s.headYaw || 0, -1.1, 1.1);
    this.headYaw = (this.headYaw || 0) + (hy - (this.headYaw || 0)) * Math.min(1, dt * 5);
    if (Math.abs(this.headYaw) > 0.01) { keep('neck_01').rotateY(this.headYaw * 0.4); keep('head').rotateY(this.headYaw * 0.6); }
  }

  /** Os que l'on va retoucher après l'animation : sa valeur animée est mémorisée pour être rendue à l'image suivante. */
  keep(n) { const b = this.bones[n]; if (!this.posed) { this.posed = []; this.poseQ = {}; } if (!this.posed.includes(n)) { (this.poseQ[n] || (this.poseQ[n] = new THREE.Quaternion())).copy(b.quaternion); this.posed.push(n); } return b; }
  /** Applique à un os une rotation exprimée dans le repère du monde. */
  turnWorld(n, q) { const b = this.keep(n); b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(QP); b.quaternion.premultiply(QP).premultiply(q).premultiply(QP.invert()); return b; }
  /** Rotation d'un os autour d'un axe du personnage (x = côté, y = haut, z = avant du modèle), quel que soit le repère propre de l'os. */
  turn(n, axis, ang) { this.model.getWorldQuaternion(QM); VX.copy(axis).applyQuaternion(QM); return this.turnWorld(n, QW.setFromAxisAngle(VX, ang)); }
  /** Position monde d'un os. */
  bonePos(n, out) { const b = this.bones[n]; b.updateWorldMatrix(true, false); return out.setFromMatrixPosition(b.matrixWorld); }
  /** Tend la main (côté 'l' ou 'r') vers un point du monde : épaule et coude sont résolus ensemble (k = dosage de 0 à 1). À appeler après update(). */
  reach(sd, target, k = 1, drop = 0) {
    if (k <= 0.001) return; const ua = this.bones['upperarm_' + sd], la = this.bones['lowerarm_' + sd], h = this.bones['hand_' + sd];
    this.keep('upperarm_' + sd); this.keep('lowerarm_' + sd); ua.updateWorldMatrix(true, true);
    VA.setFromMatrixPosition(ua.matrixWorld); VB.setFromMatrixPosition(la.matrixWorld); VC.setFromMatrixPosition(h.matrixWorld);
    const l1 = VA.distanceTo(VB), l2 = VB.distanceTo(VC), d = THREE.MathUtils.clamp(VA.distanceTo(target), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.995);
    VX.subVectors(VA, VB).normalize(); VY.subVectors(VC, VB).normalize();
    const cur = Math.acos(THREE.MathUtils.clamp(VX.dot(VY), -1, 1)), want = Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
    VT.crossVectors(VX, VY); if (VT.lengthSq() < 1e-6) { this.model.getWorldQuaternion(QM); VT.set(1, 0, 0).applyQuaternion(QM); } VT.normalize();
    this.turnWorld('lowerarm_' + sd, QW.setFromAxisAngle(VT, (want - cur) * k));
    ua.updateWorldMatrix(false, true); VC.setFromMatrixPosition(h.matrixWorld);
    VX.subVectors(VC, VA).normalize(); VY.subVectors(target, VA).normalize();
    QW.setFromUnitVectors(VX, VY); if (k < 1) QW.slerp(QM.identity(), 1 - k);
    this.turnWorld('upperarm_' + sd, QW);
    // drop : le coude pivote autour de l'axe épaule → main (la main ne bouge pas) pour retomber vers le bas au lieu de partir sur le côté
    if (drop > 0) { ua.updateWorldMatrix(false, true); VB.setFromMatrixPosition(la.matrixWorld); VC.setFromMatrixPosition(h.matrixWorld);
      VT.subVectors(VC, VA).normalize(); VX.subVectors(VB, VA); VY.copy(VT).multiplyScalar(VX.dot(VT)); VX.sub(VY); VY.crossVectors(VT, VX);
      const th = Math.atan2(-VY.y, -VX.y); this.turnWorld('upperarm_' + sd, QW.setFromAxisAngle(VT, th * drop * k)); }
  }

  /** Libère la géométrie propre à ce personnage (les données communes restent partagées). */
  dispose() {
    this.root.removeFromParent(); this.mixer.stopAllAction();
    for (const slot in this.parts) { const p = this.parts[slot]; freeGeometry(p.mesh.geometry, p.pc.attrs); p.mesh.material.dispose(); }
    this.parts = {};
    freeGeometry(this.mesh.geometry, { ...HumanAssets.data.attrs, aUnder: 1, nvG: 1, nvL: 1 }); this.skinMat.dispose(); this.eyeMat.dispose(); this.skeleton.dispose();
  }
}

/** Fabrique unique : humain si les ressources sont chargées, sinon l'ancien personnage géométrique. */
export function makeCharacter(scene, look, opts = {}) {
  if (HumanAssets.ready) { try { return new Human(scene, look, opts); } catch (e) { console.warn('[Human] repli sur le modèle simple', e); } }
  return new Character(scene, look, opts);
}
