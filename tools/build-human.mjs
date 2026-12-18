// Fabrique assets/mh/human.bin à partir des données MakeHuman (domaine public CC0).
// Usage : node tools/build-human.mjs <dossier data de mpfb2> <dossier data de makehuman>
//   mpfb2     : https://github.com/makehumancommunity/mpfb2      (src/mpfb/data)  — maillage, formes, squelette
//   makehuman : https://github.com/makehumancommunity/makehuman  (makehuman/data) — yeux
// Le fichier produit contient : le corps de base de chaque sexe, la topologie, les poids du squelette, la définition
// des articulations, les yeux, et uniquement les formes citées dans src/character/Morphs.js.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { targetNames } from '../src/character/Morphs.js';

const [MP, MK] = process.argv.slice(2);
if (!MP || !MK) { console.error('usage: node tools/build-human.mjs <mpfb2/src/mpfb/data> <makehuman/makehuman/data>'); process.exit(1); }
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'mh');
fs.mkdirSync(OUT, { recursive: true });

// ---------- lecture des sources ----------
function readObj(file) {
  const v = [], vt = [], faces = []; let g = '';
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (l.startsWith('v ')) { const a = l.split(/\s+/); v.push(+a[1], +a[2], +a[3]); }
    else if (l.startsWith('vt ')) { const a = l.split(/\s+/); vt.push(+a[1], +a[2]); }
    else if (l.startsWith('g ')) g = l.slice(2).trim();
    else if (l.startsWith('f ')) faces.push({ g, c: l.trim().split(/\s+/).slice(1).map((p) => { const [a, b] = p.split('/'); return [a - 1, b - 1]; }) });
  }
  return { v, vt, faces };
}
const base = readObj(path.join(MP, '3dobjs/base.obj'));
const N = base.v.length / 3;

const targetFiles = {};
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (f.name.endsWith('.target.gz')) targetFiles[f.name.slice(0, -10)] = p; } })(path.join(MP, 'targets'));
function readTarget(name) {
  const p = targetFiles[name]; if (!p) throw new Error('forme introuvable : ' + name);
  const d = new Float32Array(N * 3);
  for (const l of zlib.gunzipSync(fs.readFileSync(p)).toString('utf8').split('\n')) {
    if (!l || l[0] === '#') continue;
    const a = l.trim().split(/\s+/); if (a.length < 4) continue;
    const i = +a[0]; d[i * 3] = +a[1]; d[i * 3 + 1] = +a[2]; d[i * 3 + 2] = +a[3];
  }
  return d;
}
const add = (a, b, k = 1) => { const o = new Float32Array(a); for (let i = 0; i < o.length; i++) o[i] += b[i] * k; return o; };
const sub = (a, b) => add(a, b, -1);
const ZERO = new Float32Array(N * 3);

// ---------- formes ----------
const AVG = 'young-averagemuscle-averageweight';
const macro = {};
for (const sx of ['female', 'male']) {
  const k = sx[0], U = (m, w) => readTarget(`universal-${sx}-young-${m}muscle-${w}weight`);
  const u0 = U('average', 'average');
  const races = ['african', 'asian', 'caucasian'].map((r) => readTarget(`${r}-${sx}-young`));
  let mean = ZERO; for (const r of races) mean = add(mean, r, 1 / 3);
  macro[k + ':base'] = add(u0, mean);
  macro[k + ':muscle+'] = sub(U('max', 'average'), u0); macro[k + ':muscle-'] = sub(U('min', 'average'), u0);
  macro[k + ':weight+'] = sub(U('average', 'max'), u0); macro[k + ':weight-'] = sub(U('average', 'min'), u0);
  // stature : les extrêmes de MakeHuman (géant / très petit) sont ramenés à environ ± 25 cm
  macro[k + ':height+'] = add(ZERO, readTarget(`${sx}-${AVG}-maxheight`), 0.35); macro[k + ':height-'] = add(ZERO, readTarget(`${sx}-${AVG}-minheight`), 0.35);
  macro[k + ':ideal'] = readTarget(`${sx}-${AVG}-idealproportions`);
  ['african', 'asian', 'caucasian'].forEach((r, i) => { macro[`${k}:race-${r}`] = sub(races[i], mean); });
}
macro['f:cup+'] = readTarget(`female-${AVG}-maxcup-averagefirmness`); macro['f:cup-'] = readTarget(`female-${AVG}-mincup-averagefirmness`);
macro['f:firm+'] = readTarget(`female-${AVG}-averagecup-maxfirmness`); macro['f:firm-'] = readTarget(`female-${AVG}-averagecup-minfirmness`);

function resolve(name) {
  if (macro[name]) return macro[name];
  if (name[0] === '@') return add(readTarget('l-' + name.slice(1)), readTarget('r-' + name.slice(1)));
  return readTarget(name);
}

// ---------- conteneur binaire ----------
const chunks = []; let offset = 0; const sections = {};
function put(name, arr, extra = {}) {
  const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
  sections[name] = { o: offset, n: arr.length, t: arr.constructor.name.replace('Array', ''), ...extra };
  chunks.push(buf); offset += buf.length;
  const pad = (4 - offset % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
}

// corps de base par sexe (unités MakeHuman : décimètres, Y vers le haut, face vers +Z)
const basePos = new Float32Array(base.v);
put('pos_f', add(basePos, macro['f:base'])); put('pos_m', add(basePos, macro['m:base']));

// topologie du corps visible (sans la géométrie d'aide), sommets dédoublés aux coutures de texture
const key = new Map(), rv = [], uv = [], idx = [];
const vert = ([a, b]) => { const k = a + '/' + b; let i = key.get(k); if (i === undefined) { i = rv.length; key.set(k, i); rv.push(a); uv.push(base.vt[b * 2], base.vt[b * 2 + 1]); } return i; };
const groups = new Set();
for (const f of base.faces) {
  if (/^(helper|joint)/.test(f.g)) continue;
  groups.add(f.g);
  const c = f.c.map(vert);
  for (let i = 1; i + 1 < c.length; i++) idx.push(c[0], c[i], c[i + 1]);
}
console.log('groupes du corps :', [...groups].join(', '), '| sommets', rv.length, '| triangles', idx.length / 3);
put('rv', new Uint16Array(rv)); put('uv', new Float32Array(uv)); put('idx', new Uint16Array(idx));

// version allégée pour les passants : mêmes sommets, moins de triangles (meshoptimizer, facultatif)
try {
  const { createRequire } = await import('node:module'); const { pathToFileURL } = await import('node:url');
  const { MeshoptSimplifier } = await import(pathToFileURL(createRequire(path.join(process.cwd(), 'x.js')).resolve('meshoptimizer')).href);
  await MeshoptSimplifier.ready;
  const pf = add(basePos, macro['f:base']), rp = new Float32Array(rv.length * 3);
  rv.forEach((b, i) => { rp[i * 3] = pf[b * 3]; rp[i * 3 + 1] = pf[b * 3 + 1]; rp[i * 3 + 2] = pf[b * 3 + 2]; });
  const [lod, err] = MeshoptSimplifier.simplify(new Uint32Array(idx), rp, 3, Math.floor(idx.length * 0.3 / 3) * 3, 0.02);
  put('idx_lod', new Uint16Array(lod)); console.log('version allégée : triangles', lod.length / 3, '| erreur', err.toFixed(4));
} catch (e) { console.warn('meshoptimizer absent : pas de version allégée (' + e.message + ')'); }

// squelette « game_engine » (noms d'os de type Unreal) et poids
const rig = JSON.parse(fs.readFileSync(path.join(MP, 'rigs/standard/rig.game_engine.json'), 'utf8'));
const vgroups = JSON.parse(fs.readFileSync(path.join(MP, 'mesh_metadata/basemesh_vertex_groups.json'), 'utf8'));
const expand = (ranges) => { const o = []; for (const [a, b] of ranges) for (let i = a; i <= b; i++) o.push(i); return o; };
const jointVerts = (j) => j.strategy === 'CUBE' ? expand(vgroups[j.cube_name]) : j.vertex_indices;
const order = []; (function rec(parent) { for (const b in rig) if (rig[b].parent === parent) { order.push(b); rec(b); } })('');
const bones = order.map((b) => ({ name: b, parent: order.indexOf(rig[b].parent), head: jointVerts(rig[b].head), tail: jointVerts(rig[b].tail) }));
const W = JSON.parse(fs.readFileSync(path.join(MP, 'rigs/standard/weights.game_engine.json'), 'utf8')).weights;
const per = Array.from({ length: N }, () => []);
for (const b in W) { const bi = order.indexOf(b); for (const [i, w] of W[b]) per[i].push([bi, w]); }
const skinI = new Uint8Array(N * 4), skinW = new Uint8Array(N * 4);
per.forEach((l, i) => {
  l.sort((a, b) => b[1] - a[1]); l = l.slice(0, 4); const sum = l.reduce((s, x) => s + x[1], 0) || 1; let left = 255;
  l.forEach(([b, w], k) => { const q = k === l.length - 1 ? left : Math.min(left, Math.round(w / sum * 255)); skinI[i * 4 + k] = b; skinW[i * 4 + k] = q; left -= q; });
});
put('skinI', skinI); put('skinW', skinW);

// zones du visage (lèvres, paupières, cuir chevelu) : faces désignées par les calques UV de MPFB → masque par sommet
{
  const mask = new Uint8Array(N * 4), first = []; let acc = 0; for (const f of base.faces) { first.push(acc); acc += f.c.length; }
  ['lips_solid', 'eyelids_solid', 'scalp_solid'].forEach((layer, ch) => {
    const uvl = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(MP, 'uv_layers', layer + '.json.gz'))).toString('utf8'));
    for (const fi in uvl) for (const li in uvl[fi]) mask[base.faces[+fi].c[+li - first[+fi]][0] * 4 + ch] = 255;
  });
  put('mask', mask); console.log('masques du visage : lèvres', mask.filter((x, i) => i % 4 === 0 && x).length, '| paupières', mask.filter((x, i) => i % 4 === 1 && x).length, '| cuir chevelu', mask.filter((x, i) => i % 4 === 2 && x).length);
}

// yeux : chaque sommet est un sommet d'aide du corps (ils suivent donc toutes les formes)
function readProxy(dir, name) {
  const lines = fs.readFileSync(path.join(dir, name + '.mhclo'), 'utf8').split('\n'); const refs = []; let on = false;
  for (const l of lines) { if (l.startsWith('verts')) { on = true; continue; } if (on && /^\d+\s*$/.test(l)) refs.push(+l); else if (on && l.trim() && !/^\d/.test(l)) on = false; }
  const o = readObj(path.join(dir, name + '.obj'));
  const k2 = new Map(), prv = [], puv = [], pidx = [];
  const pv = ([a, b]) => { const k = a + '/' + b; let i = k2.get(k); if (i === undefined) { i = prv.length; k2.set(k, i); prv.push(refs[a]); puv.push(o.vt[b * 2], o.vt[b * 2 + 1]); } return i; };
  for (const f of o.faces) { const c = f.c.map(pv); for (let i = 1; i + 1 < c.length; i++) pidx.push(c[0], c[i], c[i + 1]); }
  return { rv: new Uint16Array(prv), uv: new Float32Array(puv), idx: new Uint16Array(pidx) };
}
const eyes = readProxy(path.join(MK, 'eyes/low-poly'), 'low-poly');
put('eye_rv', eyes.rv); put('eye_uv', eyes.uv); put('eye_idx', eyes.idx);
console.log('yeux : sommets', eyes.rv.length, '| triangles', eyes.idx.length / 3);

// formes : stockage creux (indice + déplacement sur 16 bits)
const targets = {}; let total = 0;
for (const name of [...new Set(targetNames())]) {
  const d = resolve(name); const ii = []; let max = 0;
  for (let i = 0; i < N; i++) { const m = Math.max(Math.abs(d[i * 3]), Math.abs(d[i * 3 + 1]), Math.abs(d[i * 3 + 2])); if (m > 2e-4) { ii.push(i); if (m > max) max = m; } }
  const q = new Int16Array(ii.length * 3), sc = max / 32767 || 1;
  ii.forEach((i, k) => { for (let c = 0; c < 3; c++) q[k * 3 + c] = Math.round(d[i * 3 + c] / sc); });
  put('ti:' + name, new Uint16Array(ii)); put('td:' + name, q);
  targets[name] = { scale: sc, n: ii.length }; total += ii.length * 8;
}
console.log('formes :', Object.keys(targets).length, '|', (total / 1e6).toFixed(2), 'Mo');

const header = Buffer.from(JSON.stringify({ v: 1, count: N, bones, targets, sections }), 'utf8');
const hpad = Buffer.alloc((4 - (4 + header.length) % 4) % 4, 0x20);
const len = Buffer.alloc(4); len.writeUInt32LE(header.length + hpad.length);
fs.writeFileSync(path.join(OUT, 'human.bin'), Buffer.concat([len, header, hpad, ...chunks]));
console.log('écrit', path.join(OUT, 'human.bin'), ((4 + header.length + hpad.length + offset) / 1e6).toFixed(2), 'Mo');
