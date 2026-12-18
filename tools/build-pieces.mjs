// Fabrique assets/mh/pieces.bin et assets/mh/tex/*.webp à partir du pack « system assets » de MakeHuman (CC0).
// Usage (depuis un dossier où `sharp` est installé) :
//   node tools/build-pieces.mjs <pack décompressé> <dossier data de mpfb2>
//   pack  : https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
// Chaque pièce (coiffure, sourcils, cils, tenue, chaussures) est décrite par rapport au corps : chacun de ses sommets
// est une combinaison de trois sommets du corps plus un décalage. Elle suit donc toutes les morphologies.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [PACK, MP] = process.argv.slice(2);
if (!PACK || !MP) { console.error('usage: node tools/build-pieces.mjs <pack> <mpfb2/src/mpfb/data>'); process.exit(1); }
const need = createRequire(path.join(process.cwd(), 'x.js')), sharp = need('sharp');
const { MeshoptSimplifier } = await import(pathToFileURL(need.resolve('meshoptimizer')).href); await MeshoptSimplifier.ready;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'mh');
const TEX = path.join(OUT, 'tex'); fs.mkdirSync(TEX, { recursive: true });

// pièces retenues : [dossier du pack, identifiant en jeu, genre]
const PIECES = [
  ...['afro01', 'bob01', 'bob02', 'braid01', 'long01', 'ponytail01', 'short01', 'short02', 'short03', 'short04'].map((n) => ['hair/' + n, n, 'hair']),
  ...['001', '002', '003', '004', '006', '008', '010', '012'].map((n) => ['eyebrows/eyebrow' + n, 'brow' + n, 'brow']),
  ['eyelashes/eyelashes01', 'lash01', 'lash'], ['eyelashes/eyelashes04', 'lash04', 'lash'],
  ...['female_casualsuit01', 'female_casualsuit02', 'female_elegantsuit01', 'female_sportsuit01', 'male_casualsuit01', 'male_casualsuit02', 'male_casualsuit03',
    'male_casualsuit04', 'male_casualsuit05', 'male_casualsuit06', 'male_elegantsuit01', 'male_worksuit01'].map((n) => ['clothes/' + n, n.replace('suit', ''), 'outfit']),
  ...['shoes01', 'shoes02', 'shoes03', 'shoes04', 'shoes05', 'shoes06'].map((n) => ['clothes/' + n, n, 'shoes']),
];
const SKINS = ['young_caucasian_female', 'young_caucasian_male', 'young_asian_female', 'young_asian_male', 'young_african_female', 'young_african_male'];

// poids du squelette du corps (déjà réduits à 4 os par sommet)
const hb = fs.readFileSync(path.join(OUT, 'human.bin')), hl = hb.readUInt32LE(0), HH = JSON.parse(hb.subarray(4, 4 + hl).toString('utf8'));
const sec = (n) => { const s = HH.sections[n]; return new Uint8Array(hb.buffer, hb.byteOffset + 4 + hl + s.o, s.n); };
const bI = sec('skinI'), bW = sec('skinW'), NB = HH.bones.length;

function readObj(file) {
  const v = [], vt = [], faces = [];
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (l.startsWith('v ')) { const a = l.split(/\s+/); v.push(+a[1], +a[2], +a[3]); }
    else if (l.startsWith('vt ')) { const a = l.split(/\s+/); vt.push(+a[1], +a[2]); }
    else if (l.startsWith('f ')) faces.push(l.trim().split(/\s+/).slice(1).map((p) => { const [a, b] = p.split('/'); return [a - 1, b - 1]; }));
  }
  return { v, vt, faces };
}
function readClo(file) {
  const o = { refs: [], del: [], scale: [null, null, null] }; let mode = '';
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const l = raw.trim(); if (!l || l[0] === '#') continue;
    const a = l.split(/\s+/);
    if (a[0] === 'verts') { mode = 'v'; continue; }
    if (a[0] === 'delete_verts') { mode = 'd'; continue; }
    if (/^[a-z]/i.test(a[0])) {
      const ax = ['x_scale', 'y_scale', 'z_scale'].indexOf(a[0]); if (ax >= 0) o.scale[ax] = [+a[1], +a[2], +a[3]];
      else if (a[0] === 'obj_file') o.obj = a[1]; else if (a[0] === 'material') o.mat = a[1];
      continue;
    }
    if (mode === 'v') o.refs.push(a.length >= 9 ? a.map(Number) : [+a[0], +a[0], +a[0], 1, 0, 0, 0, 0, 0]);
    else if (mode === 'd') for (let i = 0; i < a.length; i++) { if (a[i + 1] === '-') { for (let k = +a[i]; k <= +a[i + 2]; k++) o.del.push(k); i += 2; } else o.del.push(+a[i]); }
  }
  return o;
}
const matValue = (file, key) => { const m = fs.readFileSync(file, 'utf8').split('\n').find((l) => l.startsWith(key + ' ')); return m ? m.slice(key.length + 1).trim() : null; };

const chunks = []; let offset = 0; const sections = {};
function put(name, arr) {
  const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
  sections[name] = { o: offset, n: arr.length, t: arr.constructor.name.replace('Array', '') };
  chunks.push(buf); offset += buf.length;
  const pad = (4 - offset % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
}

/** Image → WebP. `grey` : ne garde que le relief (clair/sombre) pour que la couleur soit choisie en jeu. */
async function texture(src, name, size, { grey = false, q = 80 } = {}) {
  let im = sharp(src).resize(size, size, { fit: 'fill' });
  if (grey) {
    const { data, info } = await im.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let s = 0, n = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) { s += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11; n++; }
    const k = 185 / (s / (n || 1) || 1);
    for (let i = 0; i < data.length; i += 4) { const l = Math.min(255, (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) * k); data[i] = data[i + 1] = data[i + 2] = l; }
    im = sharp(data, { raw: info });
  }
  await im.webp({ quality: q, alphaQuality: 90, effort: 6 }).toFile(path.join(TEX, name + '.webp'));
  return fs.statSync(path.join(TEX, name + '.webp')).size;
}

const pieces = {}; let texBytes = 0;
for (const [dir, id, kind] of PIECES) {
  const d = path.join(PACK, dir), cloFile = fs.readdirSync(d).find((f) => f.endsWith('.mhclo')), clo = readClo(path.join(d, cloFile));
  const obj = readObj(path.join(d, clo.obj));
  if (obj.v.length / 3 !== clo.refs.length) throw new Error(id + ' : ' + obj.v.length / 3 + ' sommets pour ' + clo.refs.length + ' attaches');
  const n = clo.refs.length, pr = new Uint16Array(n * 3), pw = new Float32Array(n * 3), po = new Float32Array(n * 3), ps = new Uint8Array(n * 4), pq = new Uint8Array(n * 4);
  clo.refs.forEach((r, i) => {
    for (let k = 0; k < 3; k++) { pr[i * 3 + k] = r[k]; pw[i * 3 + k] = r[3 + k]; po[i * 3 + k] = r[6 + k]; }
    const acc = new Float32Array(NB);
    for (let k = 0; k < 3; k++) { const w = Math.max(0, r[3 + k]); for (let j = 0; j < 4; j++) acc[bI[r[k] * 4 + j]] += w * bW[r[k] * 4 + j]; }
    const top = [...acc.keys()].filter((b) => acc[b] > 0).sort((a, b) => acc[b] - acc[a]).slice(0, 4), sum = top.reduce((s, b) => s + acc[b], 0) || 1; let left = 255;
    top.forEach((b, k) => { const q = k === top.length - 1 ? left : Math.min(left, Math.round(acc[b] / sum * 255)); ps[i * 4 + k] = b; pq[i * 4 + k] = q; left -= q; });
  });
  const key = new Map(), pv = [], pu = [], pi = [];
  const vert = ([a, b]) => { const k = a + '/' + b; let i = key.get(k); if (i === undefined) { i = pv.length; key.set(k, i); pv.push(a); pu.push(obj.vt[b * 2] || 0, obj.vt[b * 2 + 1] || 0); } return i; };
  for (const f of obj.faces) { const c = f.map(vert); for (let i = 1; i + 1 < c.length; i++) pi.push(c[0], c[i], c[i + 1]); }
  if (pv.length > 65535) throw new Error(id + ' : trop de sommets');
  put('pr:' + id, pr); put('pw:' + id, pw); put('po:' + id, po); put('ps:' + id, ps); put('pq:' + id, pq);
  put('pv:' + id, new Uint16Array(pv)); put('pu:' + id, new Float32Array(pu)); put('pi:' + id, new Uint16Array(pi));
  let lodTris = 0;
  if (kind === 'outfit' || kind === 'shoes') {                      // version allégée pour les passants : mêmes sommets, moins de triangles
    const rp = new Float32Array(pv.length * 3); pv.forEach((b, i) => { rp[i * 3] = obj.v[b * 3]; rp[i * 3 + 1] = obj.v[b * 3 + 1]; rp[i * 3 + 2] = obj.v[b * 3 + 2]; });
    const [lod] = MeshoptSimplifier.simplify(new Uint32Array(pi), rp, 3, Math.floor(pi.length * 0.4 / 3) * 3, 0.03);
    put('pl:' + id, new Uint16Array(lod)); lodTris = lod.length / 3;
  }
  const del = [...new Set(clo.del)].filter((i) => i < 13380); if (del.length) put('pd:' + id, new Uint16Array(del));
  const mat = path.join(d, clo.mat || cloFile.replace('.mhclo', '.mhmat')), tex = fs.existsSync(mat) ? matValue(mat, 'diffuseTexture') : null;
  const p = pieces[id] = { kind, n, scale: clo.scale, tris: pi.length / 3 };
  if (tex && fs.existsSync(path.join(d, tex))) {
    const size = kind === 'brow' || kind === 'lash' ? 256 : kind === 'shoes' ? 512 : 1024;
    texBytes += await texture(path.join(d, tex), id, size, { grey: kind === 'hair' || kind === 'brow' }); p.tex = id;
  } else if (fs.existsSync(mat)) p.color = (matValue(mat, 'diffuseColor') || '1 1 1').split(/\s+/).map(Number);
  console.log(kind.padEnd(7), id.padEnd(16), 'sommets', String(pv.length).padStart(5), '| triangles', String(pi.length / 3).padStart(5), '| allégé', String(lodTris).padStart(5), '| masqués', String(del.length).padStart(5), p.tex ? '' : '| sans texture');
}

// peaux : texture + couleur moyenne (pour ramener chaque teint du jeu à la bonne nuance)
const skins = {};
for (const s of SKINS) {
  const d = path.join(PACK, 'skins', s), src = path.join(d, fs.readdirSync(d).find((f) => f.endsWith('.png')));
  const id = 'skin_' + s.replace('young_', '').replace('female', 'f').replace('male', 'm');
  const st = await sharp(src).stats(); skins[id] = { avg: st.channels.slice(0, 3).map((c) => +(c.mean / 255).toFixed(4)) };
  texBytes += await texture(src, id, 1024, { q: 84 });
}

// masques du maquillage, dans le dépliage UV du corps : rouge = lèvres, vert = paupières, bleu = ongles
{
  const g = (n) => sharp(path.join(MP, 'textures', 'mpfb_' + n + '.jpg')).resize(512, 512).greyscale().raw().toBuffer();
  const [lips, lids, fn, tn] = await Promise.all(['lips', 'eyelids', 'fingernails', 'toenails'].map(g));
  const out = Buffer.alloc(512 * 512 * 3);
  for (let i = 0; i < 512 * 512; i++) { out[i * 3] = lips[i]; out[i * 3 + 1] = lids[i]; out[i * 3 + 2] = Math.max(fn[i], tn[i]); }
  await sharp(out, { raw: { width: 512, height: 512, channels: 3 } }).webp({ quality: 90 }).toFile(path.join(TEX, 'masks.webp'));
  texBytes += fs.statSync(path.join(TEX, 'masks.webp')).size;
}

const header = Buffer.from(JSON.stringify({ v: 1, pieces, skins, sections }), 'utf8');
const hpad = Buffer.alloc((4 - (4 + header.length) % 4) % 4, 0x20);
const len = Buffer.alloc(4); len.writeUInt32LE(header.length + hpad.length);
fs.writeFileSync(path.join(OUT, 'pieces.bin'), Buffer.concat([len, header, hpad, ...chunks]));
console.log('écrit pieces.bin', ((4 + header.length + hpad.length + offset) / 1e6).toFixed(2), 'Mo | textures', (texBytes / 1e6).toFixed(2), 'Mo');
