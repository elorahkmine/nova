// Fabrique assets/mh/pieces.bin et assets/mh/tex/*.webp à partir du pack « system assets » de MakeHuman (CC0).
// Usage (depuis un dossier où `sharp` est installé) :
//   node tools/build-pieces.mjs <pack décompressé> <dossier data de mpfb2> <dossier des packs communautaires décompressés>
//   packs communautaires (underwear01-03, shoes01) : https://files.makehumancommunity.org/asset_packs/<nom>/
//   Seules les pièces dont l'en-tête déclare CC0 ou CC BY sont retenues ; auteurs et licences : assets/mh/CREDITS.txt (produit ici).
//   pack  : https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
// Chaque pièce (coiffure, sourcils, cils, tenue, chaussures) est décrite par rapport au corps : chacun de ses sommets
// est une combinaison de trois sommets du corps plus un décalage. Elle suit donc toutes les morphologies.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [PACK, MP, EXTRA] = process.argv.slice(2);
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
  // packs communautaires (« @ » = dossier EXTRA)
  ['@underwear03/clothes/joepal_plain_bra', 'bra_plain', 'bra'], ['@underwear01/clothes/wolgade_female_top_01', 'bra_top', 'bra'], ['@underwear02/clothes/punkduck_sport_bra', 'bra_sport', 'bra'],
  ['@underwear02/clothes/punkduck_bikini02_bra', 'bra_lace', 'bra'], ['@underwear02/clothes/elvs_bow_front_bra', 'bra_bow', 'bra'],
  ['@underwear01/clothes/wolgade_female_panties_01', 'panty_plain', 'panty'], ['@underwear02/clothes/punkduck_french_lingerie_mini_briefs', 'panty_lace', 'panty'],
  ['@underwear02/clothes/punkduck_sport_briefs', 'panty_sport', 'panty'], ['@underwear02/clothes/elvs_crude_bootyshorts', 'panty_shorty', 'panty'], ['@underwear02/clothes/elvs_lace_panty', 'panty_tanga', 'panty'],
  ['#nova_mini_short', 'short_mini', 'short'],                                                                // vrai mini-short, généré ici à partir du corps (« # » = pièce produite par cet outil)
  ['@underwear02/clothes/punkduck_french_lingerie_stockings', 'hose_stockings', 'hose'], ['@underwear02/clothes/punkduck_french_lingerie_suspender_belt', 'hose_belt', 'belt'],
  ['@shoes01/clothes/toigo_ankle_boots_female', 'boots_ankle_f', 'shoes'], ['@shoes01/clothes/toigo_ankle_boots_male', 'boots_ankle_m', 'shoes'], ['@shoes01/clothes/toigo_ballet_flats', 'flats', 'shoes'],
  ['@shoes01/clothes/culturalibre_heroine_boots_1', 'boots_heroine', 'shoes'], ['@shoes01/clothes/culturalibre_hero_boots_1', 'boots_hero', 'shoes'], ['@shoes01/clothes/cortu_floppy_overknee_shoes', 'boots_overknee', 'shoes'],
];
const SKINS = ['young_caucasian_female', 'young_caucasian_male', 'young_asian_female', 'young_asian_male', 'young_african_female', 'young_african_male'];

// poids du squelette du corps (déjà réduits à 4 os par sommet)
const hb = fs.readFileSync(path.join(OUT, 'human.bin')), hl = hb.readUInt32LE(0), HH = JSON.parse(hb.subarray(4, 4 + hl).toString('utf8'));
const sec = (n) => { const s = HH.sections[n]; return new Uint8Array(hb.buffer, hb.byteOffset + 4 + hl + s.o, s.n); };
const bI = sec('skinI'), bW = sec('skinW'), NB = HH.bones.length;
const secT = (n, T) => { const q = HH.sections[n], o = hb.byteOffset + 4 + hl + q.o; return new T(hb.buffer.slice(o, o + q.n * T.BYTES_PER_ELEMENT)); };

// ---------- corps de base : sert à savoir ce que chaque vêtement recouvre ----------
const NBODY = 13380, POS = { f: secT('pos_f', Float32Array), m: secT('pos_m', Float32Array) }, RV = secT('rv', Uint16Array), IDX = secT('idx', Uint16Array);
const NEI = Array.from({ length: NBODY }, () => new Set());
for (let t = 0; t < IDX.length; t += 3) { const a = RV[IDX[t]], b = RV[IDX[t + 1]], c = RV[IDX[t + 2]]; NEI[a].add(b).add(c); NEI[b].add(a).add(c); NEI[c].add(a).add(b); }
function bodyNormals(P) {
  const n = new Float32Array(NBODY * 3);
  for (let t = 0; t < IDX.length; t += 3) {
    const a = RV[IDX[t]] * 3, b = RV[IDX[t + 1]] * 3, c = RV[IDX[t + 2]] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { n[i] += x; n[i + 1] += y; n[i + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
const NRM = { f: bodyNormals(POS.f), m: bodyNormals(POS.m) };
/** Position des sommets d'une pièce posée sur un corps (même calcul que Human.fit, en décimètres). */
function fitPiece(P, clo) {
  const n = clo.refs.length, out = new Float32Array(n * 3), sc = clo.scale.map((q, ax) => q ? Math.abs(P[q[0] * 3 + ax] - P[q[1] * 3 + ax]) / q[2] : 1);
  clo.refs.forEach((r, i) => { for (let ax = 0; ax < 3; ax++) out[i * 3 + ax] = P[r[0] * 3 + ax] * r[3] + P[r[1] * 3 + ax] * r[4] + P[r[2] * 3 + ax] * r[5] + r[6 + ax] * sc[ax]; });
  return out;
}
/** Sommets du corps recouverts : un rayon partant du sommet le long de sa normale rencontre la pièce à moins de `maxD` (dm). */
function coveredBy(P, N, V, tris, maxD = 0.5) {
  const cell = 0.25, grid = new Map(), key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3, lo = [0, 1, 2].map((k) => Math.floor(Math.min(V[a + k], V[b + k], V[c + k]) / cell)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(V[a + k], V[b + k], V[c + k]) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = x + ',' + y + ',' + z; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(t); }
  }
  const out = new Uint8Array(NBODY);
  for (let v = 0; v < NBODY; v++) {
    const ox = P[v * 3], oy = P[v * 3 + 1], oz = P[v * 3 + 2], dx = N[v * 3], dy = N[v * 3 + 1], dz = N[v * 3 + 2], seen = new Set(); let hit = false;
    for (let s = -0.1; s <= maxD + 0.01 && !hit; s += cell * 0.5) {
      const l = grid.get(key(ox + dx * s, oy + dy * s, oz + dz * s)); if (!l) continue;
      for (const t of l) {
        if (seen.has(t)) continue; seen.add(t);
        const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
        const e1x = V[b] - V[a], e1y = V[b + 1] - V[a + 1], e1z = V[b + 2] - V[a + 2], e2x = V[c] - V[a], e2y = V[c + 1] - V[a + 1], e2z = V[c + 2] - V[a + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
        const tx = ox - V[a], ty = oy - V[a + 1], tz = oz - V[a + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < -0.02 || u > 1.02) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, w = (dx * qx + dy * qy + dz * qz) / det; if (w < -0.02 || u + w > 1.02) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) / det; if (d >= -0.1 && d <= maxD) { hit = true; break; }
      }
    }
    out[v] = hit ? 1 : 0;
  }
  return out;
}
// zones du corps servant à dire si une tenue couvre la poitrine, le bassin, les mollets
const boneIdx = (re) => HH.bones.map((b, i) => re.test(b.name) ? i : -1).filter((i) => i >= 0);
const zoneVerts = (re, min = 128) => { const set = new Set(boneIdx(re)), o = []; for (let v = 0; v < NBODY; v++) { let w = 0; for (let k = 0; k < 4; k++) if (set.has(bI[v * 4 + k])) w += bW[v * 4 + k]; if (w >= min) o.push(v); } return o; };
const cupT = HH.sections['ti:f:cup+'] ? secT('ti:f:cup+', Uint16Array) : new Uint16Array(0), cupD = HH.sections['td:f:cup+'] ? secT('td:f:cup+', Int16Array) : new Int16Array(0);
let cupMax = 0; for (let j = 0; j < cupT.length; j++) cupMax = Math.max(cupMax, Math.abs(cupD[j * 3 + 2]));
const ZV = { chest: [...cupT].filter((v, j) => v < NBODY && Math.abs(cupD[j * 3 + 2]) > cupMax * 0.3), pelvis: zoneVerts(/^pelvis$/), calf: zoneVerts(/^calf/), thigh: zoneVerts(/^thigh/) };
const credits = [];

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
async function texture(src, name, size, { grey = false, q = 80, level = 185, solid = false } = {}) {
  let im = sharp(src).resize(size, size, { fit: 'fill' });
  if (grey) {
    const { data, info } = await im.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let s = 0, n = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) { s += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11; n++; }
    const k = level / (s / (n || 1) || 1);
    for (let i = 0; i < data.length; i += 4) { const l = Math.min(255, (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) * k); data[i] = data[i + 1] = data[i + 2] = l; }
    // tissu plein : les zones ajourées de la texture d'origine sont comblées par la teinte moyenne (aucune peau visible au travers)
    if (solid) for (let i = 0; i < data.length; i += 4) { const a = data[i + 3] / 255; data[i] = data[i + 1] = data[i + 2] = Math.round(data[i] * a + level * 0.8 * (1 - a)); data[i + 3] = 255; }
    im = sharp(data, { raw: info });
  }
  await im.webp({ quality: q, alphaQuality: 90, effort: 6 }).toFile(path.join(TEX, name + '.webp'));
  return fs.statSync(path.join(TEX, name + '.webp')).size;
}


// ---------- pièces générées : une vraie coupe taillée dans la surface du corps, qui suit donc toutes les morphologies ----------
const GEN = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-gen-'));
/** Mini-short : deux jambes distinctes, ceinture, ourlets évasés. Le corps est découpé entre l'ourlet et la taille (arêtes nettes),
 *  puis décalé vers l'extérieur ; chaque sommet reste attaché à une arête du corps, comme dans un fichier .mhclo de MakeHuman. */
async function makeShort(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const P = POS.f, N = NRM.f, own = new Set(boneIdx(/^(pelvis|thigh|spine_01|spine_02)/));
  const trunk = (v) => { let w = 0; for (let k = 0; k < 4; k++) if (own.has(bI[v * 4 + k])) w += bW[v * 4 + k]; return w >= 128; };
  let yc = Infinity; for (let v = 0; v < NBODY; v++) if (Math.abs(P[v * 3]) < 0.12 && trunk(v) && P[v * 3 + 1] < yc) yc = P[v * 3 + 1];
  const yHem = yc - 0.6, yTop = yc + 2.05, yBand = yTop - 0.36, yTurn = yHem + 0.22;          // 6 cm de jambe sous l'entrejambe, taille 20 cm au-dessus
  const Y = (p) => P[p.a * 3 + 1] * (1 - p.t) + P[p.b * 3 + 1] * p.t, vtx = (v) => ({ a: v, b: v, t: 0 });
  const cross = (p, q, y) => {                                       // point d'une arête d'origine à la hauteur y
    let A, B;
    if (p.a === p.b && q.a === q.b) { A = p.a; B = q.a; } else if (p.a === p.b) { A = q.a; B = q.b; } else if (q.a === q.b) { A = p.a; B = p.b; } else if (p.a === q.a && p.b === q.b) { A = p.a; B = p.b; } else return null;
    if (A > B) [A, B] = [B, A]; const ya = P[A * 3 + 1], yb = P[B * 3 + 1]; return Math.abs(yb - ya) < 1e-9 ? null : { a: A, b: B, t: (y - ya) / (yb - ya) };
  };
  const clip = (poly, y, above) => { const out = [];
    for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], ip = above ? Y(p) >= y - 1e-7 : Y(p) <= y + 1e-7, iq = above ? Y(q) >= y - 1e-7 : Y(q) <= y + 1e-7;
      if (ip) out.push(p); if (ip !== iq) { const c = cross(p, q, y); if (c) out.push(c); } }
    return out.length >= 3 ? out : null; };
  const polys = [];
  for (let t = 0; t < IDX.length; t += 3) {
    const tri = [RV[IDX[t]], RV[IDX[t + 1]], RV[IDX[t + 2]]]; if (tri.some((v) => v >= NBODY || !trunk(v))) continue;
    let poly = clip(tri.map(vtx), yHem, true); poly = poly && clip(poly, yTop, false); if (!poly) continue;
    for (const [lo, hi] of [[yHem, yTurn], [yTurn, yBand], [yBand, yTop]]) { let q = clip(poly, lo, true); q = q && clip(q, hi, false); if (q) polys.push(q); }   // boucles d'arêtes à l'ourlet et à la ceinture
  }
  const lerp = (arr, p, k) => arr[p.a * 3 + k] * (1 - p.t) + arr[p.b * 3 + k] * p.t, sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const keyV = new Map(), verts = [], refs = [];
  const vid = (p) => { const k = p.a + '_' + p.b + '_' + p.t.toFixed(5); let i = keyV.get(k); if (i !== undefined) return i;
    i = verts.length; keyV.set(k, i); const y = Y(p), n = [0, 1, 2].map((c) => lerp(N, p, c)), l = Math.hypot(...n) || 1;
    // épaisseur : toile à 8 mm de la peau, ceinture un peu plus forte, ourlet évasé (l'ouverture de jambe se détache de la cuisse)
    const th = 0.08 + 0.03 * sm((y - yBand) / 0.08) + 0.09 * (1 - sm((y - yHem) / 0.5));
    verts.push([0, 1, 2].map((c) => lerp(P, p, c))); refs.push([p.a, p.b, p.a, 1 - p.t, p.t, 0, n[0] / l * th, n[1] / l * th * 0.4, n[2] / l * th]); return i; };
  let xmin = Infinity, xmax = -Infinity; for (const q of polys) for (const p of q) { const x = lerp(P, p, 0); if (x < xmin) xmin = x; if (x > xmax) xmax = x; }
  const uvs = [], faces = [], uvKey = new Map();
  for (const q of polys) {
    let nz = 0; for (const p of q) nz += lerp(N, p, 2); const front = nz >= 0;
    faces.push(q.map((p) => { const x = lerp(P, p, 0), u = (x - xmin) / (xmax - xmin), v = (Y(p) - yHem) / (yTop - yHem);
      const i = vid(p), k = i * 2 + (front ? 0 : 1); let t = uvKey.get(k); if (t === undefined) { t = uvs.length; uvKey.set(k, t); uvs.push([front ? 0.02 + 0.46 * u : 0.98 - 0.46 * u, 0.02 + 0.96 * v]); } return [i, t]; }));
  }
  fs.writeFileSync(path.join(dir, 'short.obj'), verts.map((v) => 'v ' + v.join(' ')).join('\n') + '\n' + uvs.map((u) => 'vt ' + u.join(' ')).join('\n') + '\n' + faces.map((f) => 'f ' + f.map(([a, b]) => (a + 1) + '/' + (b + 1)).join(' ')).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'nova_mini_short.mhclo'), '# author NOVA (pièce générée par tools/build-pieces.mjs)\n# license CC0\nname nova_mini_short\nobj_file short.obj\nmaterial short.mhmat\nverts 0\n' + refs.map((r) => r.join(' ')).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'short.mhmat'), 'name nova_mini_short\ndiffuseTexture short.png\n');
  // texture : gris clair (la teinte et la matière sont choisies en jeu) ; coutures, ceinture, passants, braguette, poches, ourlets
  const S = 512, px = Buffer.alloc(S * S * 4), at = (u, v) => ((Math.round((1 - v) * (S - 1)) * S) + Math.round(u * (S - 1))) * 4;
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < S * S; i++) { const y = 1 - Math.floor(i / S) / (S - 1), g = (y > 0.83 ? 196 : y < 0.1 ? 214 : 206) + (rnd() - 0.5) * 10; px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = g; px[i * 4 + 3] = 255; }
  const dot = (u, v, g, r = 1) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const uu = u + dx / S, vv = v + dy / S; if (uu < 0 || uu > 1 || vv < 0 || vv > 1) continue; const o = at(uu, vv); px[o] = px[o + 1] = px[o + 2] = g; } };
  const line = (u0, v0, u1, v1, g, r = 1, dash = 0) => { const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) * S * 1.5); for (let i = 0; i <= n; i++) { if (dash && Math.floor(i / dash) % 2) continue; dot(u0 + (u1 - u0) * i / n, v0 + (v1 - v0) * i / n, g, r); } };
  const SEAM = 132, THREAD = 250;
  for (const [u0, u1] of [[0.02, 0.48], [0.52, 0.98]]) {
    line(u0, 0.83, u1, 0.83, SEAM, 1); line(u0, 0.85, u1, 0.85, THREAD, 0, 5); line(u0, 0.965, u1, 0.965, THREAD, 0, 5);      // ceinture
    line(u0, 0.1, u1, 0.1, SEAM, 1); line(u0, 0.075, u1, 0.075, THREAD, 0, 5); line(u0, 0.045, u1, 0.045, THREAD, 0, 5);       // ourlet retourné
    line(u0, 0.02, u0, 0.98, SEAM, 1); line(u1, 0.02, u1, 0.98, SEAM, 1);                                                      // coutures de côté
  }
  for (const u of [0.09, 0.17, 0.33, 0.41, 0.6, 0.75, 0.9]) { for (let k = -3; k <= 3; k++) line(u + k / S, 0.835, u + k / S, 0.975, 176, 0); line(u - 4 / S, 0.835, u - 4 / S, 0.975, SEAM, 0); line(u + 4 / S, 0.835, u + 4 / S, 0.975, SEAM, 0); }   // passants
  line(0.25, 0.83, 0.25, 0.36, SEAM, 1); line(0.285, 0.83, 0.285, 0.5, THREAD, 0, 5); for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI / 2; dot(0.25 + 0.035 * Math.cos(a), 0.5 - 0.06 * Math.sin(a), THREAD, 0); }   // braguette
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (dx * dx + dy * dy <= 25) dot(0.25 + dx / S, 0.9 + dy / S, dx * dx + dy * dy > 12 ? 150 : 238, 0);                                                    // bouton
  for (const s of [-1, 1]) for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI / 2; dot(0.25 + s * (0.215 - 0.13 * Math.cos(a)), 0.83 - 0.3 * Math.sin(a), i % 3 ? THREAD : 206, 0); }                             // poches avant
  for (const c of [0.635, 0.865]) { const w = 0.07; line(c - w, 0.74, c + w, 0.74, THREAD, 0, 5); line(c - w, 0.74, c - w, 0.46, THREAD, 0, 5); line(c + w, 0.74, c + w, 0.46, THREAD, 0, 5); line(c - w, 0.46, c, 0.4, THREAD, 0, 5); line(c + w, 0.46, c, 0.4, THREAD, 0, 5); }   // poches arrière
  line(0.75, 0.83, 0.75, 0.3, SEAM, 1); line(0.52, 0.8, 0.75, 0.75, THREAD, 0, 5); line(0.98, 0.8, 0.75, 0.75, THREAD, 0, 5);                                                                                             // couture du dos et empiècement
  await sharp(px, { raw: { width: S, height: S, channels: 4 } }).png().toFile(path.join(dir, 'short.png'));
  return { verts: verts.length, faces: faces.length, yc, yHem, yTop };
}
console.log('mini-short généré :', JSON.stringify(await makeShort(path.join(GEN, 'nova_mini_short'))));

const pieces = {}; let texBytes = 0;
for (const [dir, id, kind] of PIECES) {
  if (dir[0] === '@' && !EXTRA) { console.warn('pack communautaire absent, pièce ignorée :', id); continue; }
  const d = dir[0] === '#' ? path.join(GEN, dir.slice(1)) : dir[0] === '@' ? path.join(EXTRA, dir.slice(1)) : path.join(PACK, dir), cloFile = fs.readdirSync(d).find((f) => f.endsWith('.mhclo')), clo = readClo(path.join(d, cloFile));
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
  // licence déclarée dans le fichier d'origine : seules CC0 et CC BY sont admises
  const head = fs.readFileSync(path.join(d, cloFile), 'utf8').split('\n').filter((l) => l[0] === '#').join('\n');
  const lic = dir[0] !== '@' ? 'CC0' : /\bcc[ _-]?0\b/i.test(head) ? 'CC0' : (/\bcc[ _-]?by(?![ _-]?(?:nc|sa|nd))(?:[ _-]?\d[\d.]*)?/i.exec(head) || [])[0];
  if (!lic) throw new Error(id + ' : licence non reconnue dans ' + cloFile);
  credits.push([id, dir.split('/').pop().replace('#', ''), dir[0] === '#' ? 'NOVA (pièce générée)' : dir[0] !== '@' ? 'MakeHuman team' : ((/author:?\s+(.+)/i.exec(head) || [])[1] || '').trim().replace(/^unknown$/i, '') || dir.split('/').pop().split('_')[0], lic.replace(/_/g, ' ').toUpperCase()]);
  // corps masqué sous la pièce : liste de l'auteur + sommets réellement recouverts sur les deux corps de base (bord exclu)
  // (la lingerie et les bas ne masquent rien : la peau reste dessous)
  const delSet = new Set(kind === 'outfit' || kind === 'shoes' ? clo.del.filter((i) => i < NBODY) : []); let covers = null;
  if (kind === 'outfit' || kind === 'shoes') {
    const tris = []; for (const f of obj.faces) for (let i = 1; i + 1 < f.length; i++) tris.push(f[0][0], f[i][0], f[i + 1][0]);
    const cf = coveredBy(POS.f, NRM.f, fitPiece(POS.f, clo), tris), cm = coveredBy(POS.m, NRM.m, fitPiece(POS.m, clo), tris), cov = (v) => (cf[v] && cm[v]) || delSet.has(v);
    const add = []; for (let v = 0; v < NBODY; v++) if (cf[v] && cm[v] && !delSet.has(v) && [...NEI[v]].every(cov)) add.push(v);
    for (const v of add) delSet.add(v);
    const share = (l) => l.filter((v) => delSet.has(v)).length / (l.length || 1);
    covers = { chest: share(ZV.chest) > 0.6, pelvis: share(ZV.pelvis) > 0.6, calf: share(ZV.calf) > 0.5, thigh: share(ZV.thigh) > 0.5 };
  }
  const mat = path.join(d, clo.mat || cloFile.replace('.mhclo', '.mhmat')), tex = fs.existsSync(mat) ? matValue(mat, 'diffuseTexture') : null;
  const p = pieces[id] = { kind, n, scale: clo.scale, tris: pi.length / 3 }; if (covers) p.covers = covers;
  if (tex && fs.existsSync(path.join(d, tex))) {
    const size = kind === 'brow' || kind === 'lash' ? 256 : kind === 'outfit' || kind === 'hair' ? 1024 : 512, under = ['bra', 'panty', 'hose', 'belt', 'short'].includes(kind);
    texBytes += await texture(path.join(d, tex), id, size, { grey: kind === 'hair' || kind === 'brow' || under, level: under ? 228 : 185, solid: kind === 'bra' || kind === 'panty' }); p.tex = id;
    const st = await sharp(path.join(d, tex)).stats(); if (st.channels.length === 4 && st.channels[3].min < 200 && !['hair', 'brow', 'lash', 'bra', 'panty'].includes(kind)) p.alpha = true;
  } else if (fs.existsSync(mat)) p.color = (matValue(mat, 'diffuseColor') || '1 1 1').split(/\s+/).map(Number);
  // lingerie : la peau située sous le tissu est repérée (« repli ») pour être légèrement rentrée en jeu, afin qu'elle ne traverse jamais ;
  // sous une pièce opaque, le cœur de la zone couverte est en plus retiré du corps
  if (kind === 'bra' || kind === 'panty' || kind === 'belt' || kind === 'short') {
    const tris = []; for (const f of obj.faces) for (let i = 1; i + 1 < f.length; i++) tris.push(f[0][0], f[i][0], f[i + 1][0]);
    const cf = coveredBy(POS.f, NRM.f, fitPiece(POS.f, clo), tris, 0.35), cm = coveredBy(POS.m, NRM.m, fitPiece(POS.m, clo), tris, 0.35);
    const in1 = new Uint8Array(NBODY); for (let v = 0; v < NBODY; v++) if (cf[v] && cm[v] && [...NEI[v]].every((q) => cf[q] && cm[q])) in1[v] = 1;
    // le repli s'étend jusqu'au rang de bordure et sous les bandes étroites (bretelles, côtés) : sinon la peau ressort le long des bords et les déchiquette
    const tuck = []; for (let v = 0; v < NBODY; v++) if (cf[v] && cm[v]) tuck.push(v);
    if (tuck.length) put('pt:' + id, new Uint16Array(tuck));
    if (!p.alpha) for (let v = 0; v < NBODY; v++) if (in1[v] && [...NEI[v]].every((q) => in1[q] && [...NEI[q]].every((z) => in1[z]))) delSet.add(v);
  }
  // chaussures : la peau couverte que l'auteur n'a pas retirée (bord de l'ouverture, cou-de-pied) est rentrée elle aussi : rien ne traverse le cuir en mouvement
  if (kind === 'shoes') {
    const tris = []; for (const f of obj.faces) for (let i = 1; i + 1 < f.length; i++) tris.push(f[0][0], f[i][0], f[i + 1][0]);
    const cf = coveredBy(POS.f, NRM.f, fitPiece(POS.f, clo), tris, 0.35), cm = coveredBy(POS.m, NRM.m, fitPiece(POS.m, clo), tris, 0.35);
    // un triangle disparaît dès qu'un de ses sommets est retiré : le rang de bordure reste donc en place (et rentré), sinon un trou s'ouvre au-dessus du bord
    const border = [...delSet].filter((v) => [...NEI[v]].some((q) => !delSet.has(q))); for (const v of border) delSet.delete(v);
    const tk = new Set(border); for (let v = 0; v < NBODY; v++) if (cf[v] && cm[v] && !delSet.has(v)) tk.add(v);
    if (tk.size) put('pt:' + id, new Uint16Array([...tk])); p.tucked = tk.size;
  }
  const del = [...delSet]; if (del.length) put('pd:' + id, new Uint16Array(del));
  console.log(kind.padEnd(7), id.padEnd(16), 'sommets', String(pv.length).padStart(5), '| triangles', String(pi.length / 3).padStart(5), '| allégé', String(lodTris).padStart(5), '| masqués', String(del.length).padStart(5), p.tex ? '' : '| sans texture');
}

// peaux : texture + couleur moyenne (pour ramener chaque teint du jeu à la bonne nuance)
const skins = {};
for (const s of SKINS) {
  const d = path.join(PACK, 'skins', s), src = path.join(d, fs.readdirSync(d).find((f) => f.endsWith('.png')));
  const id = 'skin_' + s.replace('young_', '').replace('female', 'f').replace('male', 'm');
  const st = await sharp(src).stats(); skins[id] = { avg: st.channels.slice(0, 3).map((c) => +(c.mean / 255).toFixed(4)) };
  // Peau neutre : les détails anatomiques peints (aréoles sur les peaux féminines, entrejambe sur toutes) sont fondus dans la peau voisine.
  // Le jeu n'affiche donc jamais de nudité explicite, quelle que soit la lingerie portée.
  const S = 1024, g = (n) => sharp(path.join(MP, 'textures', 'mpfb_' + n + '.jpg')).resize(S, S).greyscale().raw().toBuffer();
  const ms = await Promise.all((s.endsWith('female') ? ['aureolae', 'genitals', 'crotch'] : ['genitals', 'crotch']).map(g)), m0 = Buffer.alloc(S * S);
  for (let i = 0; i < S * S; i++) { let v = 0; for (const b of ms) if (b[i] > v) v = b[i]; m0[i] = v > 40 ? 255 : 0; }
  const mask = await sharp(m0, { raw: { width: S, height: S, channels: 1 } }).blur(9).linear(2.4, 0).extractChannel(0).raw().toBuffer();   // élargi puis adouci
  if (mask.length !== S * S) throw new Error('masque de peau : un seul canal attendu');
  const base = await sharp(src).resize(S, S).removeAlpha().raw().toBuffer(), avg = st.channels.slice(0, 3).map((c) => c.mean), hole = Buffer.from(base);
  for (let i = 0; i < S * S; i++) if (mask[i] > 20) { hole[i * 3] = avg[0]; hole[i * 3 + 1] = avg[1]; hole[i * 3 + 2] = avg[2]; }
  // couleur de remplissage : la peau environnante, très floutée (les zones à effacer n'y contribuent pas)
  const wsum = await sharp(Buffer.from(mask.map((v) => v > 20 ? 0 : 255)), { raw: { width: S, height: S, channels: 1 } }).blur(28).extractChannel(0).raw().toBuffer();
  const blur = await sharp(Buffer.from(hole.map((v, i) => mask[(i / 3) | 0] > 20 ? 0 : v)), { raw: { width: S, height: S, channels: 3 } }).blur(28).raw().toBuffer();
  for (let i = 0; i < S * S; i++) { const a = Math.min(1, mask[i] / 255); if (a <= 0) continue; const w = wsum[i] / 255; for (let k = 0; k < 3; k++) { const fill = w > 0.04 ? Math.min(255, blur[i * 3 + k] / w) : avg[k]; base[i * 3 + k] = base[i * 3 + k] * (1 - a) + fill * a; } }
  await sharp(base, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 84, effort: 6 }).toFile(path.join(TEX, id + '.webp')); texBytes += fs.statSync(path.join(TEX, id + '.webp')).size;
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

fs.writeFileSync(path.join(OUT, 'CREDITS.txt'), 'Pièces de personnage : origine, auteur, licence (fichier produit par tools/build-pieces.mjs)\n'
  + 'Source : https://files.makehumancommunity.org/asset_packs/ — CC0 : https://creativecommons.org/publicdomain/zero/1.0/ — CC BY : https://creativecommons.org/licenses/by/4.0/ (ou 3.0 selon la pièce)\n'
  + 'Les textures ont été réduites et, pour la lingerie et les coiffures, converties en niveaux de gris afin d\'être teintées en jeu.\n\n'
  + credits.map((c) => c[0].padEnd(18) + c[1].padEnd(44) + c[2].padEnd(22) + c[3]).join('\n') + '\n');
const header = Buffer.from(JSON.stringify({ v: 1, pieces, skins, sections }), 'utf8');
const hpad = Buffer.alloc((4 - (4 + header.length) % 4) % 4, 0x20);
const len = Buffer.alloc(4); len.writeUInt32LE(header.length + hpad.length);
fs.writeFileSync(path.join(OUT, 'pieces.bin'), Buffer.concat([len, header, hpad, ...chunks]));
console.log('écrit pieces.bin', ((4 + header.length + hpad.length + offset) / 1e6).toFixed(2), 'Mo | textures', (texBytes / 1e6).toFixed(2), 'Mo');
