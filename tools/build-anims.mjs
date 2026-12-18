// Transpose les animations (Universal Animation Library de Quaternius, CC0) sur le squelette du corps MakeHuman.
// Usage (depuis un dossier où @gltf-transform/core, @gltf-transform/extensions et meshoptimizer sont installés) :
//   node <nova>/tools/build-anims.mjs
// Principe : pour chaque image, on calcule l'orientation de chaque os de la source dans l'espace du modèle, on en déduit
// la rotation par rapport à la pose de repos de la source, et on l'applique au squelette cible après avoir corrigé
// l'écart entre les deux poses de repos (bras à l'horizontale d'un côté, bras baissés de l'autre). Le squelette cible
// est construit dans le jeu avec des os alignés sur les axes du monde : la rotation locale se déduit donc directement.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE = await import(pathToFileURL(path.join(ROOT, 'vendor/three.module.min.js')).href);
const req = createRequire(path.join(process.cwd(), 'x.js'));
const load = (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS } = await load('@gltf-transform/extensions');
const { MeshoptDecoder } = await load('meshoptimizer');
const FPS = 30;

// ---------- squelette cible : positions de repos des articulations ----------
const bin = fs.readFileSync(path.join(ROOT, 'assets/mh/human.bin'));
const hlen = bin.readUInt32LE(0), H = JSON.parse(bin.subarray(4, 4 + hlen).toString('utf8'));
const sec = (n) => { const s = H.sections[n]; return new Float32Array(bin.buffer.slice(bin.byteOffset + 4 + hlen + s.o, bin.byteOffset + 4 + hlen + s.o + s.n * 4)); };
const pf = sec('pos_f'), pm = sec('pos_m');
const mean = (ids) => { const v = new THREE.Vector3(); for (const i of ids) { v.x += (pf[i * 3] + pm[i * 3]) / 2; v.y += (pf[i * 3 + 1] + pm[i * 3 + 1]) / 2; v.z += (pf[i * 3 + 2] + pm[i * 3 + 2]) / 2; } return v.multiplyScalar(1 / ids.length); };
const T = {}; H.bones.forEach((b, i) => { T[b.name] = { i, parent: b.parent, head: mean(b.head), tail: mean(b.tail) }; });

// ---------- source ----------
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.join(ROOT, 'assets/human/anims.glb')), root = doc.getRoot();
const nodes = root.listNodes(), nidx = new Map(nodes.map((n, i) => [n, i]));
const parentOf = nodes.map(() => -1); nodes.forEach((n, i) => { for (const c of n.listChildren()) parentOf[nidx.get(c)] = i; });
const srcName = (b) => b === 'Root' ? 'root' : b === 'head' ? 'Head' : b;
const S = {}; for (const b in T) { const n = nodes.findIndex((x) => x.getName() === srcName(b)); if (n >= 0) S[b] = n; }
const depth = (i) => { let d = 0; while (parentOf[i] >= 0) { i = parentOf[i]; d++; } return d; };
const sorted = nodes.map((_, i) => i).sort((a, b) => depth(a) - depth(b));
const rest = nodes.map((n) => ({ t: new THREE.Vector3().fromArray(n.getTranslation()), r: new THREE.Quaternion().fromArray(n.getRotation()), s: new THREE.Vector3().fromArray(n.getScale()) }));
const M = nodes.map(() => new THREE.Matrix4()), Q = nodes.map(() => new THREE.Quaternion()), tmpM = new THREE.Matrix4();
function pose(local) {                                             // local : tableau {t, r, s} par nœud → matrices et rotations monde
  for (const i of sorted) {
    tmpM.compose(local[i].t, local[i].r, local[i].s);
    if (parentOf[i] >= 0) { M[i].multiplyMatrices(M[parentOf[i]], tmpM); Q[i].multiplyQuaternions(Q[parentOf[i]], local[i].r); } else { M[i].copy(tmpM); Q[i].copy(local[i].r); }
  }
}
pose(rest);
const restQ = Q.map((q) => q.clone()), restP = M.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
const sp = (b) => restP[S[b]];

// ---------- correction de pose de repos : C(os) amène la direction de repos de la cible sur celle de la source ----------
const CHILD = { spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', neck_01: 'head' };
for (const s of ['l', 'r']) {
  Object.assign(CHILD, { ['clavicle_' + s]: 'upperarm_' + s, ['upperarm_' + s]: 'lowerarm_' + s, ['lowerarm_' + s]: 'hand_' + s, ['hand_' + s]: 'middle_01_' + s,
    ['thigh_' + s]: 'calf_' + s, ['calf_' + s]: 'foot_' + s, ['foot_' + s]: 'ball_' + s });
  for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) CHILD[`${f}_01_${s}`] = `${f}_02_${s}`;
}
const frame = (d, u) => { const z = d.clone().normalize(), x = new THREE.Vector3().crossVectors(u, z).normalize(), y = new THREE.Vector3().crossVectors(z, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
const C = {};
for (const b in T) {
  const c = CHILD[b]; C[b] = new THREE.Quaternion();
  if (!c || S[b] === undefined || S[c] === undefined) continue;
  const dt = T[c].head.clone().sub(T[b].head), ds = sp(c).clone().sub(sp(b));
  if (/^hand_/.test(b)) {                                           // main : on aligne aussi le plan de la paume
    const s = b.slice(-1), ut = T['index_01_' + s].head.clone().sub(T['pinky_01_' + s].head), us = sp('index_01_' + s).clone().sub(sp('pinky_01_' + s));
    C[b].multiplyQuaternions(frame(ds, us), frame(dt, ut).invert());
  } else C[b].setFromUnitVectors(dt.normalize(), ds.normalize());
}
for (const s of ['l', 'r']) {
  C['ball_' + s].copy(C['foot_' + s]);
  for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const k of ['02', '03']) C[`${f}_${k}_${s}`].copy(C[`${f}_01_${s}`]);   // phalanges : même correction que la première
}

// ---------- échantillonnage ----------
const OUT = H.bones.map((b) => b.name).filter((b) => b !== 'Root' && S[b] !== undefined);   // os animés, parents avant enfants
const chunks = [], clips = []; let off = 0;
const hS = sp('pelvis').y, q = new THREE.Quaternion(), inv = new THREE.Quaternion(), W = {};
for (const anim of root.listAnimations()) {
  const chans = anim.listChannels().map((c) => ({ n: nidx.get(c.getTargetNode()), path: c.getTargetPath(), t: c.getSampler().getInput().getArray(), v: c.getSampler().getOutput().getArray(), step: c.getSampler().getInterpolation() === 'STEP' }));
  let dur = 0; for (const c of chans) dur = Math.max(dur, c.t[c.t.length - 1]);
  const frames = Math.max(2, Math.round(dur * FPS) + 1);
  const rot = new Int16Array(frames * OUT.length * 4), pos = new Float32Array(frames * 3), prev = OUT.map(() => null);
  const local = rest.map((r) => ({ t: r.t.clone(), r: r.r.clone(), s: r.s.clone() }));
  for (let f = 0; f < frames; f++) {
    const time = Math.min(dur, f / FPS);
    for (const c of chans) {
      let k = 0; while (k < c.t.length - 2 && c.t[k + 1] <= time) k++;
      const a = c.t.length > 1 ? THREE.MathUtils.clamp((time - c.t[k]) / (c.t[k + 1] - c.t[k] || 1), 0, 1) : 0, k1 = Math.min(k + 1, c.t.length - 1), u = c.step ? 0 : a;
      if (c.path === 'rotation') local[c.n].r.fromArray(c.v, k * 4).slerp(q.fromArray(c.v, k1 * 4), u);
      else if (c.path === 'translation') local[c.n].t.fromArray(c.v, k * 3).lerp(new THREE.Vector3().fromArray(c.v, k1 * 3), u);
    }
    pose(local);
    OUT.forEach((b, bi) => {
      const n = S[b];
      W[b] = (W[b] || new THREE.Quaternion()).multiplyQuaternions(Q[n], inv.copy(restQ[n]).invert()).multiply(C[b]);   // monde cible = D · C
      let p = H.bones[T[b].i].parent; while (p > 0 && !W[H.bones[p].name]) p = H.bones[p].parent;
      const pn = p > 0 ? H.bones[p].name : null;
      q.copy(W[b]); if (pn) q.premultiply(inv.copy(W[pn]).invert());
      q.normalize(); if (prev[bi] && prev[bi].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev[bi] = (prev[bi] || new THREE.Quaternion()).copy(q);
      rot.set([q.x, q.y, q.z, q.w].map((x) => Math.round(x * 32767)), (f * OUT.length + bi) * 4);
    });
    const pp = new THREE.Vector3().setFromMatrixPosition(M[S.pelvis]);
    pos.set([pp.x / hS, pp.y / hS, pp.z / hS], f * 3);                 // bassin en « hauteurs de bassin » : s'adapte à la longueur des jambes
  }
  const push = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const o = off; chunks.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
  clips.push({ name: anim.getName(), frames, duration: (frames - 1) / FPS, rot: push(rot), pos: push(pos) });
}
const header = Buffer.from(JSON.stringify({ v: 1, fps: FPS, bones: OUT, clips }), 'utf8');
const hpad = Buffer.alloc((4 - (4 + header.length) % 4) % 4, 0x20), len = Buffer.alloc(4); len.writeUInt32LE(header.length + hpad.length);
fs.writeFileSync(path.join(ROOT, 'assets/mh/anims.bin'), Buffer.concat([len, header, hpad, ...chunks]));
console.log('animations :', clips.length, '| os :', OUT.length, '|', ((off + header.length) / 1e3).toFixed(0), 'ko');
