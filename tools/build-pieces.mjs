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
  ['#nova_top_brassiere', 'top_brassiere', 'top'], ['#nova_top_crop', 'top_crop', 'top'], ['#nova_top_debardeur', 'top_debardeur', 'top'], ['#nova_top_tshirt', 'top_tshirt', 'top'], ['#nova_top_manches', 'top_manches', 'top'],
  ['#nova_top_brassiere_m', 'top_brassiere_m', 'top'], ['#nova_top_crop_m', 'top_crop_m', 'top'], ['#nova_top_debardeur_m', 'top_debardeur_m', 'top'], ['#nova_top_tshirt_m', 'top_tshirt_m', 'top'], ['#nova_top_manches_m', 'top_manches_m', 'top'],   // mêmes coupes, taillées sur la silhouette masculine
  ['#nova_mini_short', 'short_mini', 'short'], ['#nova_short_haut', 'short_haut', 'short'], ['#nova_short_ample', 'short_ample', 'short'], ['#nova_short_cyber', 'short_cyber', 'short'],
  ['#nova_pumps', 'pumps', 'shoes'], ['#nova_pumps_low', 'pumps_low', 'shoes'],
  ['#nova_bra_seamless', 'bra_seamless', 'bra'], ['#nova_bra_triangle', 'bra_triangle', 'bra'], ['#nova_bra_crop', 'bra_crop', 'bra'], ['#nova_brief_seamless', 'panty_seamless', 'panty'], ['#nova_brief_high', 'panty_high', 'panty'],                                                                // vrai mini-short, généré ici à partir du corps (« # » = pièce produite par cet outil)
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
function coveredBy(P, N, V, tris, maxD = 0.5, minD = -0.1) {
  const cell = 0.25, grid = new Map(), key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3, lo = [0, 1, 2].map((k) => Math.floor(Math.min(V[a + k], V[b + k], V[c + k]) / cell)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(V[a + k], V[b + k], V[c + k]) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = x + ',' + y + ',' + z; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(t); }
  }
  const out = new Uint8Array(NBODY);
  for (let v = 0; v < NBODY; v++) {
    const ox = P[v * 3], oy = P[v * 3 + 1], oz = P[v * 3 + 2], dx = N[v * 3], dy = N[v * 3 + 1], dz = N[v * 3 + 2], seen = new Set(); let hit = false;
    for (let s = minD; s <= maxD + 0.01 && !hit; s += cell * 0.5) {
      const l = grid.get(key(ox + dx * s, oy + dy * s, oz + dz * s)); if (!l) continue;
      for (const t of l) {
        if (seen.has(t)) continue; seen.add(t);
        const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
        const e1x = V[b] - V[a], e1y = V[b + 1] - V[a + 1], e1z = V[b + 2] - V[a + 2], e2x = V[c] - V[a], e2y = V[c + 1] - V[a + 1], e2z = V[c + 2] - V[a + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
        const tx = ox - V[a], ty = oy - V[a + 1], tz = oz - V[a + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < -0.02 || u > 1.02) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, w = (dx * qx + dy * qy + dz * qz) / det; if (w < -0.02 || u + w > 1.02) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) / det; if (d >= minD && d <= maxD) { hit = true; break; }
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
      else if (a[0] === 'obj_file') o.obj = a[1]; else if (a[0] === 'heel_pitch') o.heel = +a[1]; else if (a[0] === 'material') o.mat = a[1];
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
async function makeShort(dir, name, o) {
  fs.mkdirSync(dir, { recursive: true });
  const P = POS.f, N = NRM.f, own = new Set(boneIdx(/^(pelvis|thigh|spine_01|spine_02)/));
  const trunk = (v) => { let w = 0; for (let k = 0; k < 4; k++) if (own.has(bI[v * 4 + k])) w += bW[v * 4 + k]; return w >= 128; };
  let yc = Infinity; for (let v = 0; v < NBODY; v++) if (Math.abs(P[v * 3]) < 0.12 && trunk(v) && P[v * 3 + 1] < yc) yc = P[v * 3 + 1];
  const yHem = yc - o.hem, yTop = yc + o.top, yBand = yTop - o.band, yTurn = yHem + 0.22;          // 6 cm de jambe sous l'entrejambe, taille 20 cm au-dessus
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
    const th = o.base + 0.03 * sm((y - yBand) / 0.08) + o.flare * (1 - sm((y - yHem) / 0.5));
    verts.push([0, 1, 2].map((c) => lerp(P, p, c))); refs.push([p.a, p.b, p.a, 1 - p.t, p.t, 0, n[0] / l * th, n[1] / l * th * 0.4, n[2] / l * th]); return i; };
  let xmin = Infinity, xmax = -Infinity; for (const q of polys) for (const p of q) { const x = lerp(P, p, 0); if (x < xmin) xmin = x; if (x > xmax) xmax = x; }
  const uvs = [], faces = [], uvKey = new Map();
  for (const q of polys) {
    let nz = 0; for (const p of q) nz += lerp(N, p, 2); const front = nz >= 0;
    faces.push(q.map((p) => { const x = lerp(P, p, 0), u = (x - xmin) / (xmax - xmin), v = (Y(p) - yHem) / (yTop - yHem);
      const i = vid(p), k = i * 2 + (front ? 0 : 1); let t = uvKey.get(k); if (t === undefined) { t = uvs.length; uvKey.set(k, t); uvs.push([front ? 0.02 + 0.46 * u : 0.98 - 0.46 * u, 0.02 + 0.96 * v]); } return [i, t]; }));
  }
  fs.writeFileSync(path.join(dir, 'short.obj'), verts.map((v) => 'v ' + v.join(' ')).join('\n') + '\n' + uvs.map((u) => 'vt ' + u.join(' ')).join('\n') + '\n' + faces.map((f) => 'f ' + f.map(([a, b]) => (a + 1) + '/' + (b + 1)).join(' ')).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, name + '.mhclo'), '# author NOVA (pièce générée par tools/build-pieces.mjs)\n# license CC0\nname ' + name + '\nobj_file short.obj\nmaterial short.mhmat\nverts 0\n' + refs.map((r) => r.join(' ')).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'short.mhmat'), 'name ' + name + '\ndiffuseTexture short.png\n');
  // texture : gris clair (la teinte et la matière sont choisies en jeu) ; coutures, ceinture, passants, braguette, poches, ourlets
  const S = 512, px = Buffer.alloc(S * S * 4), at = (u, v) => ((Math.round((1 - v) * (S - 1)) * S) + Math.round(u * (S - 1))) * 4;
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < S * S; i++) { const y = 1 - Math.floor(i / S) / (S - 1), g = (y > 0.83 ? 196 : y < 0.1 ? 214 : 206) + (rnd() - 0.5) * 10; px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = g; px[i * 4 + 3] = 255; }
  const dot = (u, v, g, r = 1) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const uu = u + dx / S, vv = v + dy / S; if (uu < 0 || uu > 1 || vv < 0 || vv > 1) continue; const o = at(uu, vv); px[o] = px[o + 1] = px[o + 2] = g; } };
  const line = (u0, v0, u1, v1, g, r = 1, dash = 0) => { const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) * S * 1.5); for (let i = 0; i <= n; i++) { if (dash && Math.floor(i / dash) % 2) continue; dot(u0 + (u1 - u0) * i / n, v0 + (v1 - v0) * i / n, g, r); } };
  const SEAM = 132, THREAD = 250, B = 1 - o.band / (o.top + o.hem);            // B : bas de la ceinture dans le dépliage
  const acc = (u, v, r = 1) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const uu = u + dx / S, vv = v + dy / S; if (uu >= 0 && uu <= 1 && vv >= 0 && vv <= 1) px[at(uu, vv) + 3] = 0; } };   // liseré : repéré par la transparence, coloré et lumineux en jeu
  const accLine = (u0, v0, u1, v1, r = 1) => { const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) * S * 1.5); for (let i = 0; i <= n; i++) acc(u0 + (u1 - u0) * i / n, v0 + (v1 - v0) * i / n, r); };
  const fillBand = (v0, v1, f) => { for (let y = Math.round((1 - v1) * (S - 1)); y <= Math.round((1 - v0) * (S - 1)); y++) for (let x = 0; x < S; x++) { const o4 = (y * S + x) * 4, g = f(x, y); px[o4] = px[o4 + 1] = px[o4 + 2] = g; } };
  if (o.style === 'jean') {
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
  } else if (o.style === 'cuir') {                                   // taille haute : large ceinture à boucle, fermeture devant, pinces dans le dos
    fillBand(B, 0.985, () => 150 + (rnd() - 0.5) * 8);
    for (const [u0, u1] of [[0.02, 0.48], [0.52, 0.98]]) { line(u0, B, u1, B, 96, 1); line(u0, 0.985, u1, 0.985, 96, 1); line(u0, B + 0.012, u1, B + 0.012, 226, 0, 4); line(u0, 0.972, u1, 0.972, 226, 0, 4);
      line(u0, 0.07, u1, 0.07, SEAM, 1); line(u0, 0.05, u1, 0.05, THREAD, 0, 5); line(u0, 0.02, u0, 0.98, SEAM, 1); line(u1, 0.02, u1, 0.98, SEAM, 1); }
    { const c = (B + 0.985) / 2, hw = 0.04, hh = (0.985 - B) / 2 + 0.008; for (const r of [0, 1, 2]) { const q = r / S; line(0.25 - hw + q, c - hh + q, 0.25 + hw - q, c - hh + q, 246, 0); line(0.25 - hw + q, c + hh - q, 0.25 + hw - q, c + hh - q, 246, 0); line(0.25 - hw + q, c - hh + q, 0.25 - hw + q, c + hh - q, 246, 0); line(0.25 + hw - q, c - hh + q, 0.25 + hw - q, c + hh - q, 246, 0); }
      line(0.25 - hw, c, 0.25 + hw * 0.4, c, 246, 1); for (const u of [0.32, 0.345, 0.37]) dot(u, c, 70, 1); }
    line(0.25, B, 0.25, 0.3, SEAM, 1); line(0.262, B, 0.262, 0.34, THREAD, 0, 4);
    for (const u of [0.11, 0.39, 0.62, 0.88]) { for (let k = -3; k <= 3; k++) line(u + k / S, B - 0.01, u + k / S, 0.995, 120, 0); }
    for (const c of [0.66, 0.84]) line(c, B, c + (c < 0.75 ? 0.012 : -0.012), B - 0.3, SEAM, 0); line(0.75, B, 0.75, 0.3, SEAM, 1);
  } else if (o.style === 'ample') {                                  // short souple : ceinture élastique froncée, cordon, plis
    fillBand(B, 1, (x) => (Math.floor(x / 5) % 2 ? 190 : 218) + (rnd() - 0.5) * 6);
    for (const [u0, u1] of [[0.02, 0.48], [0.52, 0.98]]) { line(u0, B, u1, B, SEAM, 1); line(u0, 0.07, u1, 0.07, SEAM, 0); line(u0, 0.055, u1, 0.055, THREAD, 0, 5); line(u0, 0.02, u0, 0.98, SEAM, 1); line(u1, 0.02, u1, 0.98, SEAM, 1); }
    for (const sg of [-1, 1]) { line(0.25 + sg * 0.012, B + 0.03, 0.25 + sg * 0.03, B - 0.2, 240, 1); dot(0.25 + sg * 0.03, B - 0.2, 150, 2); }
    for (const u of [0.1, 0.18, 0.32, 0.4, 0.6, 0.68, 0.82, 0.9]) for (let i = 0; i <= 60; i++) { const v = 0.1 + (B - 0.14) * i / 60, g = 186 + 20 * Math.abs(i / 30 - 1); dot(u + 0.004 * Math.sin(i / 7), v, g, 0); }
    line(0.25, B, 0.25, 0.42, SEAM, 0); line(0.75, B, 0.75, 0.32, SEAM, 0);
  } else if (o.style === 'cyber') {                                  // empiècements techniques et liserés lumineux
    fillBand(B, 1, () => 168 + (rnd() - 0.5) * 8);
    for (const [u0, u1] of [[0.02, 0.48], [0.52, 0.98]]) { line(u0, B, u1, B, 110, 1); accLine(u0, B - 0.022, u1, B - 0.022, 1); accLine(u0, 0.1, u1, 0.1, 1); line(u0, 0.075, u1, 0.075, 120, 1);
      accLine(u0 + 0.035, 0.1, u0 + 0.035, B - 0.022, 1); accLine(u1 - 0.035, 0.1, u1 - 0.035, B - 0.022, 1); line(u0, 0.02, u0, 0.98, SEAM, 1); line(u1, 0.02, u1, 0.98, SEAM, 1); }
    for (const sg of [-1, 1]) { line(0.25 + sg * 0.05, B, 0.25 + sg * 0.17, 0.1, 120, 1); line(0.25 + sg * 0.062, B, 0.25 + sg * 0.182, 0.1, 232, 0, 4); accLine(0.75 + sg * 0.06, B - 0.022, 0.75 + sg * 0.19, 0.42, 1); }
    line(0.25, B, 0.25, 0.4, 110, 1); for (let i = 0; i < 9; i++) line(0.243, B - 0.03 - i * 0.045, 0.257, B - 0.03 - i * 0.045, 236, 0);
    for (const c of [0.12, 0.38]) { for (const r of [0, 1]) { line(c - 0.04, 0.5 - r / S, c + 0.04, 0.5 - r / S, 110, 0); line(c - 0.04, 0.34, c + 0.04, 0.34, 110, 0); line(c - 0.04, 0.34, c - 0.04, 0.5, 110, 0); line(c + 0.04, 0.34, c + 0.04, 0.5, 110, 0); } line(c - 0.03, 0.485, c + 0.03, 0.485, 236, 0, 3); }
    line(0.75, B, 0.75, 0.3, 110, 1);
  }
  await sharp(px, { raw: { width: S, height: S, channels: 4 } }).png().toFile(path.join(dir, 'short.png'));
  return { verts: verts.length, faces: faces.length, yc, yHem, yTop };
}



// ---------- découpe générique : n'importe quelle forme taillée dans la surface du corps ----------
// Un point de la surface = combinaison de trois sommets du corps (comme une ligne « verts » d'un .mhclo). Chaque triangle du corps est
// subdivisé puis coupé le long de la ligne où `field` s'annule : le bord obtenu est net, quelle que soit la finesse du maillage du corps.
const JP = (n, P = POS.f) => { const l = HH.bones.find((b) => b.name === n).head, o = [0, 0, 0]; for (const v of l) for (let k = 0; k < 3; k++) o[k] += P[v * 3 + k] / l.length; return o; };
const WOF = (re) => { const set = new Set(boneIdx(re)), o = new Float32Array(NBODY); for (let v = 0; v < NBODY; v++) { let w = 0; for (let k = 0; k < 4; k++) if (set.has(bI[v * 4 + k])) w += bW[v * 4 + k]; o[v] = w / 255; } return o; };
const SKIRTS = new Set(['female_elegant01']);
const MIRROR = HH.bones.map((b, i) => { const n = /_l$/.test(b.name) ? b.name.replace(/_l$/, '_r') : /_r$/.test(b.name) ? b.name.replace(/_r$/, '_l') : b.name, j = HH.bones.findIndex((q) => q.name === n); return j < 0 ? i : j; });
const SM = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
function cutSurface({ field, sub = 1, levels = [0], P = POS.f, N = NRM.f, real = null, apex = null }) {
  const mk = (ids, ws) => { const m = new Map(); ids.forEach((v, i) => { if (ws[i] > 1e-7) m.set(v, (m.get(v) || 0) + ws[i]); }); const e = [...m.entries()].sort((a, b) => a[0] - b[0]); return { v: e.map((q) => q[0]), w: e.map((q) => q[1]) }; };
  const mix = (p, q, t) => mk([...p.v, ...q.v], [...p.w.map((w) => w * (1 - t)), ...q.w.map((w) => w * t)]);
  const at = (arr, p, k) => { let o = 0; for (let i = 0; i < p.v.length; i++) o += arr[p.v[i] * 3 + k] * p.w[i]; return o; };
  const pos = (p) => [at(P, p, 0), at(P, p, 1), at(P, p, 2)], nrm = (p) => { const n = [at(N, p, 0), at(N, p, 1), at(N, p, 2)], l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
  const sc = (arr, p) => { let o = 0; for (let i = 0; i < p.v.length; i++) o += arr[p.v[i]] * p.w[i]; return o; };
  const F = (p) => { if (p.f === undefined) p.f = field(pos(p), p, sc); return p.f; };
  const clip = (poly, c, above) => { const out = [];
    for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], fp = F(p) - c, fq = F(q) - c, ip = above ? fp >= 0 : fp <= 0, iq = above ? fq >= 0 : fq <= 0;
      if (ip) out.push(p);
      if (ip !== iq) { let t0 = 0, t1 = 1, f0 = fp, f1 = fq, m = null; for (let n = 0; n < 4; n++) { const t = t0 + (t1 - t0) * (f0 / (f0 - f1)); m = mix(p, q, t); const fm = F(m) - c; if ((fm >= 0) === (f0 >= 0)) { t0 = t; f0 = fm; } else { t1 = t; f1 = fm; } if (Math.abs(fm) < 1e-4) break; } m.f = c; out.push(m); } }
    return out.length >= 3 ? out : null; };
  const polys = [];
  const emit = (tri) => { for (let k = 0; k < levels.length; k++) { let q = clip(tri, levels[k], true); if (q && k + 1 < levels.length) q = clip(q, levels[k + 1], false); if (q) polys.push(q); } };
  // subdivision conforme : une arête est coupée en deux dès qu'une de ses extrémités est proche du bord de la pièce ; le cœur garde le maillage du corps
  // (les deux triangles voisins d'une arête prennent la même décision : aucune fente entre zones fines et zones larges)
  const fine = (p) => F(p) < 0.5;
  for (let t = 0; t < IDX.length; t += 3) {
    const tri = [RV[IDX[t]], RV[IDX[t + 1]], RV[IDX[t + 2]]]; if (tri.some((v) => v >= NBODY)) continue;
    const [a, b, c] = tri.map((v) => mk([v], [1])); if (F(a) < -0.6 && F(b) < -0.6 && F(c) < -0.6) continue;   // loin de la pièce
    const fa = fine(a), fb = fine(b), fc = fine(c), ab = sub && (fa || fb) ? mix(a, b, 0.5) : null, bc = sub && (fb || fc) ? mix(b, c, 0.5) : null, ca = sub && (fc || fa) ? mix(c, a, 0.5) : null;
    const n = (ab ? 1 : 0) + (bc ? 1 : 0) + (ca ? 1 : 0);
    if (n === 0) emit([a, b, c]);
    else if (n === 3) { emit([a, ab, ca]); emit([ab, b, bc]); emit([ca, bc, c]); emit([ab, bc, ca]); }
    else if (n === 2) { const [x, y, z, xy, yz] = !ca ? [a, b, c, ab, bc] : !ab ? [b, c, a, bc, ca] : [c, a, b, ca, ab]; emit([xy, y, yz]); emit([x, xy, yz]); emit([x, yz, z]); }
    else { const [x, y, z, xy] = ab ? [a, b, c, ab] : bc ? [b, c, a, bc] : [c, a, b, ca]; emit([x, xy, z]); emit([xy, y, z]); }
  }
  return { polys, pos, nrm, F, P, N, real, apex };
}
/** Écrit une pièce générée (obj + mhclo + mhmat + texture). `offset(p, f, n, x)` : décalage du sommet par rapport à la peau (dm) ; `paint` : dessin de la texture. */
async function writePiece(name, { polys, pos, nrm, F, P: BP = null, N: BN = null, real = null, apex = null }, { offset, paint, size = 256, extra = null, smooth = 0, sink = 0.055, head = '', tail = '', skin = null }) {
  const dir = path.join(GEN, name); fs.mkdirSync(dir, { recursive: true });
  const keyV = new Map(), verts = [], refs = [];
  const vid = (p) => { const k = p.v.join('_') + ':' + p.w.map((w) => w.toFixed(5)).join('_'); let i = keyV.get(k); if (i !== undefined) return i;
    i = verts.length; keyV.set(k, i); const x = pos(p), o = offset(p, F(p), nrm(p), x), v = [p.v[0], p.v[1] ?? p.v[0], p.v[2] ?? p.v[0]], w = [p.w[0], p.w[1] ?? 0, p.w[2] ?? 0];
    verts.push(x); refs.push([...v, ...w, ...o]); return i; };
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (const q of polys) for (const p of q) { const x = pos(p); for (const k of [0, 1]) { if (x[k] < lo[k]) lo[k] = x[k]; if (x[k] > hi[k]) hi[k] = x[k]; } }
  const uvs = [], faces = [], uvKey = new Map();
  for (const q of polys) {
    let nz = 0; for (const p of q) nz += nrm(p)[2]; const front = nz >= 0;
    faces.push(q.map((p) => { const x = pos(p), u = (x[0] - lo[0]) / (hi[0] - lo[0]), v = (x[1] - lo[1]) / (hi[1] - lo[1]);
      const i = vid(p), k = i * 2 + (front ? 0 : 1); let t = uvKey.get(k); if (t === undefined) { t = uvs.length; uvKey.set(k, t); uvs.push([front ? 0.02 + 0.46 * u : 0.98 - 0.46 * u, 0.02 + 0.96 * v]); } return [i, t]; }));
  }
  if (smooth) {                                                      // tissu tendu : la pièce ne moule pas chaque détail du corps (elle reste à l'extérieur de la peau, bords inchangés)
    const n = verts.length, nb = Array.from({ length: n }, () => new Set()), X = refs.map((r, i) => [verts[i][0] + r[6], verts[i][1] + r[7], verts[i][2] + r[8]]), NR = new Array(n), FF = new Float32Array(n), TH = new Float32Array(n);
    for (const q of polys) q.forEach((p, k) => { const a = vid(p), b = vid(q[(k + 1) % q.length]); nb[a].add(b); nb[b].add(a); NR[a] = nrm(p); FF[a] = F(p); });
    for (let i = 0; i < n; i++) TH[i] = (X[i][0] - verts[i][0]) * NR[i][0] + (X[i][1] - verts[i][1]) * NR[i][1] + (X[i][2] - verts[i][2]) * NR[i][2];
    for (let it = 0; it < smooth; it++) {
      const Y = X.map((x, i) => { const k = SM((FF[i] - 0.05) / 0.25); if (!k || !nb[i].size) return x; const a = [0, 0, 0]; for (const j of nb[i]) for (let c = 0; c < 3; c++) a[c] += X[j][c] / nb[i].size; const d = ((a[0] - x[0]) * NR[i][0] + (a[1] - x[1]) * NR[i][1] + (a[2] - x[2]) * NR[i][2]) * k; return x.map((v, c) => v + NR[i][c] * d); });   /* déplacement le long de la normale seulement : pas de glissement du tissu sur la peau */
      for (let i = 0; i < n; i++) { const d = (Y[i][0] - verts[i][0]) * NR[i][0] + (Y[i][1] - verts[i][1]) * NR[i][1] + (Y[i][2] - verts[i][2]) * NR[i][2]; const lim = TH[i] - (typeof sink === 'function' ? sink(verts[i]) : sink) * SM((FF[i] - 0.15) / 0.3); if (d < lim) for (let c = 0; c < 3; c++) Y[i][c] += NR[i][c] * (lim - d); X[i] = Y[i]; }   // au cœur de la pièce, la peau est rentrée de 7 mm (ou retirée) : le tissu peut gommer les petits reliefs
    }
    // Dernière passe : après le lissage, un sommet a pu glisser au-dessus d'une autre zone de peau. On le remonte au-dessus de toute la peau voisine
    // (même orientation), sauf là où le tissu a le droit de passer dessous (pointe du galbe, retirée du corps).
    if (BP) { const cell = 0.3, grid = new Map(), key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
      for (let v = 0; v < NBODY; v++) { const k = key(BP[v * 3], BP[v * 3 + 1], BP[v * 3 + 2]); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(v); }
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < n; i++) { if (FF[i] < 0.04) continue; const ex = Math.max(0, (typeof sink === 'function' ? sink(verts[i]) : sink) - 0.055), x = X[i], m = Math.min(0.02, Math.max(0.008, TH[i])) * SM(FF[i] / 0.12) - ex, cx = Math.floor(x[0] / cell), cy = Math.floor(x[1] / cell), cz = Math.floor(x[2] / cell);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const l = grid.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)); if (!l) continue;
          for (const v of l) { const dx = x[0] - BP[v * 3], dy = x[1] - BP[v * 3 + 1], dz = x[2] - BP[v * 3 + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 > 0.0625) continue; const nx = BN[v * 3], ny = BN[v * 3 + 1], nz = BN[v * 3 + 2];
            if (nx * NR[i][0] + ny * NR[i][1] + nz * NR[i][2] < 0.4) continue; const w = 1 - Math.sqrt(d2) / 0.25, need = m * w - (dx * nx + dy * ny + dz * nz); if (need > 0 && w > 0.35 && ex < 0.02) { x[0] += nx * need; x[1] += ny * need; x[2] += nz * need; } } } } }
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) refs[i][6 + c] = X[i][c] - verts[i][c];
  }
  if (real) for (const r of refs) { let b = [0, 0, 0], q = [0, 0, 0]; for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) { b[c] += BP[r[k] * 3 + c] * r[3 + k]; q[c] += real[r[k] * 3 + c] * r[3 + k]; } for (let c = 0; c < 3; c++) r[6 + c] += b[c] - q[c]; }   /* la pièce a été construite sur le corps lissé : ses décalages sont ramenés au corps réel */
  // Sur la pointe lissée, le tissu ne s'attache pas aux sommets de la pointe (les réglages de silhouette la font saillir) mais à trois sommets de son pourtour :
  // le bonnet garde sa forme lisse sur toutes les morphologies.
  if (real && apex) for (const sg of [1, -1]) { const { c, R } = apex, ring = [], inP = new Uint8Array(NBODY), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (let v = 0; v < NBODY; v++) { if ((real[v * 3] >= 0 ? 1 : -1) !== sg) continue; const dx = Math.abs(real[v * 3]) - c[0], dy = real[v * 3 + 1] - c[1], d = Math.hypot(dx, dy, real[v * 3 + 2] - c[2]); if (d < R) inP[v] = 1; else if (d < R + 0.08) ring.push([Math.atan2(dy, dx), v]); }
    if (ring.length < 3) continue; const ang = (u, w) => { const d = Math.abs(u - w); return d > Math.PI ? Math.PI * 2 - d : d; }, pick = (t) => ring.reduce((a, b) => (ang(b[0], t) < ang(a[0], t) ? b : a))[1];
    const T = [pick(Math.PI / 2), pick(-Math.PI * 5 / 6), pick(-Math.PI / 6)], pt = (v) => [real[v * 3], real[v * 3 + 1], real[v * 3 + 2]], A = pt(T[0]), e1 = pt(T[1]).map((x, k) => x - A[k]), e2 = pt(T[2]).map((x, k) => x - A[k]);
    const d11 = dot(e1, e1), d12 = dot(e1, e2), d22 = dot(e2, e2), den = d11 * d22 - d12 * d12;
    for (const r of refs) { if (![0, 1, 2].some((k) => r[3 + k] > 0 && inP[r[k]])) continue; const X = [0, 0, 0], M = [0, 0, 0];
      for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) { X[q] += real[r[k] * 3 + q] * r[3 + k]; M[q] += BP[r[k] * 3 + q] * r[3 + k]; } for (let q = 0; q < 3; q++) X[q] += r[6 + q];
      const q = M.map((x, k) => x - A[k]), u = (d22 * dot(q, e1) - d12 * dot(q, e2)) / den, v = (d11 * dot(q, e2) - d12 * dot(q, e1)) / den, w = [1 - u - v, u, v];
      for (let k = 0; k < 3; k++) { r[k] = T[k]; r[3 + k] = w[k]; } for (let q2 = 0; q2 < 3; q2++) r[6 + q2] = X[q2] - (A[q2] + e1[q2] * u + e2[q2] * v); } }
  if (extra) extra({ verts, refs, uvs, faces });                      // géométrie ajoutée (talon, semelle…)
  if (skin) fs.writeFileSync(path.join(dir, 'skin.json'), JSON.stringify(refs.map((r, i) => skin([verts[i][0] + r[6], verts[i][1] + r[7], verts[i][2] + r[8]], verts[i]))));
  fs.writeFileSync(path.join(dir, 'piece.obj'), verts.map((v) => 'v ' + v.join(' ')).join('\n') + '\n' + uvs.map((u) => 'vt ' + u.join(' ')).join('\n') + '\n' + faces.map((f) => 'f ' + f.map(([a, b]) => (a + 1) + '/' + (b + 1)).join(' ')).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, name + '.mhclo'), '# author NOVA (pièce générée par tools/build-pieces.mjs)\n# license CC0\nname ' + name + '\nobj_file piece.obj\nmaterial piece.mhmat\n' + head + 'verts 0\n' + refs.map((r) => r.join(' ')).join('\n') + '\n' + tail);
  fs.writeFileSync(path.join(dir, 'piece.mhmat'), 'name ' + name + '\ndiffuseTexture piece.png\n');
  const S = size, px = Buffer.alloc(S * S * 4); let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < S * S; i++) { const g = paint ? paint((i % S) / (S - 1), 1 - Math.floor(i / S) / (S - 1), rnd) : 222 + (rnd() - 0.5) * 5; px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = g; px[i * 4 + 3] = 255; }
  await sharp(px, { raw: { width: S, height: S, channels: 4 } }).png().toFile(path.join(dir, 'piece.png'));
  console.log(name, 'généré :', verts.length, 'sommets,', faces.length, 'faces');
}

/** Escarpins : coque taillée dans la surface du pied (décolleté ouvert sur le cou-de-pied, bout fermé et affiné, semelle continue) + talon.
 *  Le pied est porté sur la pointe : `heel_pitch` est l'inclinaison que le jeu donne à l'os du pied ; le talon, penché au repos, est alors vertical. */
async function makePumps(name, h) {
  const P = POS.f, fw = WOF(/^(foot|ball)_/), A = JP('foot_l'), B = JP('ball_l');
  let y0 = Infinity, zH = Infinity, zT = -Infinity; for (let v = 0; v < NBODY; v++) if (fw[v] > 0.5) { const y = P[v * 3 + 1], z = P[v * 3 + 2]; if (y < y0) y0 = y; if (z < zH) zH = z; if (z > zT) zT = z; }
  const U = (z) => (z - zH) / (zT - zH), SOLE = 0.06, CAP = 0.69;   // CAP : début du bout fermé (la coque taillée dans le pied s'arrête là, avant les orteils)
  // enveloppe du bout : autour du centre de l'avant-pied, la distance la plus grande dans chaque direction (les orteils ne marquent pas le cuir)
  const toe = { 1: [], '-1': [] }, C = { 1: [0, 0, 0], '-1': [0, 0, 0] }, heelC = { 1: [0, 0, 0, 0], '-1': [0, 0, 0, 0] };
  for (let v = 0; v < NBODY; v++) if (fw[v] > 0.5) { const sg = P[v * 3] >= 0 ? 1 : -1, u = U(P[v * 3 + 2]); if (u > 0.6) toe[sg].push(v); if (u < 0.22 && P[v * 3 + 1] - y0 < 0.3) { heelC[sg][0] += P[v * 3]; heelC[sg][3]++; } }
  for (const sg of [1, -1]) { for (const v of toe[sg]) for (let k = 0; k < 3; k++) C[sg][k] += P[v * 3 + k] / toe[sg].length; heelC[sg] = [heelC[sg][0] / heelC[sg][3], y0 - SOLE, zH + 0.4]; }
  // inclinaison : le dessous du talon doit se trouver à `h` au-dessus de la semelle de l'avant-pied, qui reste à plat
  const rise = (a) => { const c = Math.cos(a), sn = Math.sin(a), ry = (y, z) => y * c - z * sn; return ry(heelC[1][1] - A[1], heelC[1][2] - A[2]) - ry(B[1] - A[1], B[2] - A[2]) + (B[1] - (y0 - SOLE)); };
  let a0 = 0, a1 = 1.1; for (let i = 0; i < 40; i++) { const m = (a0 + a1) / 2; if (rise(m) < h) a0 = m; else a1 = m; } const pitch = (a0 + a1) / 2;
  const ANCHOR = {}, ext = { x: [0, 0], y: [0, 0], z: [0, 0] };
  for (const sg of [1, -1]) { const Hc = heelC[sg]; let vr = -1, bd = Infinity; for (let v = 0; v < NBODY; v++) if (fw[v] > 0.5) { const d = Math.hypot(P[v * 3] - Hc[0], P[v * 3 + 1] - Hc[1], P[v * 3 + 2] - Hc[2]); if (d < bd) { bd = d; vr = v; } } ANCHOR[sg] = vr; }
  /* second point d'attache sous les orteils : l'avant de la chaussure suit l'os de l'avant-pied, la semelle plie à la naissance des orteils */
  const ANCHB = {}, wb = WOF(/^ball_/); for (const sg of [1, -1]) { let vr = -1, bd = Infinity; for (let v = 0; v < NBODY; v++) if (wb[v] > 0.9 && (P[v * 3] >= 0 ? 1 : -1) === sg) { const d = Math.hypot(P[v * 3] - C[sg][0], P[v * 3 + 1] - y0, P[v * 3 + 2] - (B[2] + 0.4)); if (d < bd) { bd = d; vr = v; } } ANCHB[sg] = vr; }
  { const L = []; for (let v = 0; v < NBODY; v++) if (fw[v] > 0.5 && P[v * 3] >= 0) L.push(v); const pick = (f) => L.reduce((a, b) => (f(b) > f(a) ? b : a));
    const ball = L.filter((v) => Math.abs(U(P[v * 3 + 2]) - 0.68) < 0.06), bx = (f) => ball.reduce((a, b) => (f(b) > f(a) ? b : a));
    ext.x = [bx((v) => P[v * 3]), bx((v) => -P[v * 3])]; ext.z = [pick((v) => P[v * 3 + 2]), pick((v) => -P[v * 3 + 2])]; const mid = L.filter((v) => Math.abs(U(P[v * 3 + 2]) - 0.52) < 0.07); ext.y = [mid.reduce((a, b) => (P[b * 3 + 1] > P[a * 3 + 1] ? b : a)), pick((v) => -P[v * 3 + 1])]; }
  const scaleLine = (ax, k, [a, b]) => `${ax}_scale ${a} ${b} ${Math.abs(P[a * 3 + k] - P[b * 3 + k]).toFixed(4)}\n`;
  const scales = scaleLine('x', 0, ext.x) + scaleLine('y', 1, ext.y) + scaleLine('z', 2, ext.z);
  const extra = ({ verts, refs, uvs, faces }) => {
    const uv = uvs.length; uvs.push([0.25, 0.01]); const uvTop = uvs.length; uvs.push([0.25, 0.5]);
    // Chaussure entière en une seule forme lissée : des anneaux posés sur l'enveloppe convexe du pied, du contrefort à la pointe.
    // Chaque anneau s'ouvre sur le dessus jusqu'au décolleté ; au-delà, le bout est fermé. Aucun raccord entre deux surfaces.
    const hull = (pts) => { pts = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
      for (const q of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); } for (const q of [...pts].reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
      return lo.slice(0, -1).concat(up.slice(0, -1)); };
    const reach = (H, c, d) => { let r = 0; for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length], ex = b[0] - a[0], ey = b[1] - a[1], den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - c[0]) * ey - (a[1] - c[1]) * ex) / den, w = ((a[0] - c[0]) * d[1] - (a[1] - c[1]) * d[0]) / den; if (t > r && w >= -1e-6 && w <= 1 + 1e-6) r = t; } return r; };
    for (const sg of [1, -1]) {
      const FV = []; for (let v = 0; v < NBODY; v++) if (fw[v] > 0.5 && (P[v * 3] >= 0 ? 1 : -1) === sg) FV.push(v);
      const M = 34, K = 34, NA = 72, zA = zH - 0.05, z1 = zT - 0.3, zEnd = zT + 0.22, zh1 = zH + 0.16, cy = y0 + 0.15, base = verts.length, TH = 0.04;
      // table des rayons (station, angle), lissée dans les deux sens : ni orteil ni malléole ne marque le cuir
      const zs = Array.from({ length: M }, (_, k) => zA + (zEnd - zA) * Math.pow(k / (M - 1), 0.92)), cxs = [], R = [];
      for (let k = 0; k < M; k++) { const z = zs[k], zq = Math.max(zh1, Math.min(z1, z)), sl = FV.filter((v) => Math.abs(P[v * 3 + 2] - zq) < 0.2 && P[v * 3 + 1] - y0 < 0.75);
        let cx = 0; for (const v of sl) cx += P[v * 3] / sl.length; cxs.push(cx); const H = hull(sl.map((v) => [P[v * 3], P[v * 3 + 1]])), row = [];
        for (let m = 0; m < NA; m++) { const an = m / NA * Math.PI * 2; row.push(reach(H, [cx, cy], [Math.cos(an), Math.sin(an)])); } R.push(row); }
      const blur = (get, set, n, wrap) => { const c = Array.from({ length: n }, (_, i) => get(i)); for (let i = 0; i < n; i++) { const a = wrap ? c[(i + n - 1) % n] : c[Math.max(0, i - 1)], b = wrap ? c[(i + 1) % n] : c[Math.min(n - 1, i + 1)]; set(i, (a + 2 * c[i] + b) / 4); } };
      for (let pass = 0; pass < 3; pass++) { for (let m = 0; m < NA; m++) blur((k) => R[k][m], (k, x) => { R[k][m] = x; }, M, false); for (let k = 0; k < M; k++) blur((m) => R[k][m], (m, x) => { R[k][m] = x; }, NA, true); }
      for (let pass = 0; pass < 3; pass++) blur((k) => cxs[k], (k, x) => { cxs[k] = x; }, M, false);
      const flat = y0 - SOLE;
      const pt = (k, an) => { const z = zs[k], f = ((an / (Math.PI * 2)) % 1 + 1) % 1 * NA, m0 = Math.floor(f) % NA, r0 = R[k][m0] + (R[k][(m0 + 1) % NA] - R[k][m0]) * (f - Math.floor(f));
        /* extrémités arrondies : pointe en amande, contrefort bombé */
        const sc = z > z1 ? Math.pow(Math.max(0, 1 - Math.pow((z - z1) / (zEnd - z1 + 0.004), 2.2)), 0.55) : z < zh1 ? Math.pow(Math.max(0, 1 - Math.pow((zh1 - z) / (zh1 - zA + 0.003), 2)), 0.5) : 1;
        const r = (r0 + TH) * sc, c = Math.cos(an), sn = Math.sin(an); const back = z < zh1; let y = cy + sn * (back ? (r0 + TH) * (sn > 0 ? 1 : Math.sqrt(sc)) : r);   /* le contrefort garde sa hauteur et ne s'arrondit qu'en plan */ const lift = (1 - sc) * 0.1, fl = flat + lift, e = 0.05; if (y < fl + e) y = fl + e * Math.exp((y - fl - e) / e);   /* le flanc rejoint la semelle par un arrondi, sans arête en escalier */   /* semelle plane, relevée d'un rien aux deux bouts */
        return [cxs[k] + c * r, y, z]; };
      // décolleté : contrefort haut, flancs échancrés, puis la ligne remonte et se referme en arrondi sur le cou-de-pied
      const topline = (u) => u < 0.56 ? 0.3 + 0.15 * SM((0.3 - u) / 0.3) : 0.3 + 0.2 * Math.pow((u - 0.56) / 0.13, 2);
      const PHI0 = Math.PI / K, phi = [];
      for (let k = 0; k < M; k++) { const yl = y0 + topline(U(zs[k])); let f = PHI0; for (let i = 0; i <= 200; i++) { const a = i / 200 * Math.PI * 0.98; if (Math.min(pt(k, Math.PI / 2 + a)[1], pt(k, Math.PI / 2 - a)[1]) <= yl) { f = Math.max(PHI0, a); break; } if (i === 200) f = Math.PI * 0.98; } phi.push(U(zs[k]) < 0.5 ? Math.max(f, 0.3) : f); }   /* à l'arrière, l'ouverture reste large : le contrefort s'arrondit sans se refermer */
      for (let pass = 0; pass < 4; pass++) blur((k) => phi[k], (k, x) => { phi[k] = Math.max(PHI0, x); }, M, false);
      const closed = phi.map((f, k) => f < PHI0 * 1.6 && U(zs[k]) > 0.5);
      const add = (q) => { const va = ANCHOR[sg], vb = ANCHB[sg], t = SM((q[2] - (B[2] - 0.25)) / 0.5), r = [0, 1, 2].map((k) => P[va * 3 + k] * (1 - t) + P[vb * 3 + k] * t);   /* la chaussure suit deux points du pied (talon, orteils), à l'échelle du pied : forme lisse, semelle qui plie */ verts.push(r); refs.push([va, vb, va, 1 - t, t, 0, q[0] - r[0], q[1] - r[1], q[2] - r[2]]); return q; };
      const Q = [];
      for (let k = 0; k < M; k++) { const f = closed[k] ? PHI0 : phi[k], row = []; for (let i = 0; i < K; i++) row.push(add(pt(k, Math.PI / 2 + f + (2 * Math.PI - 2 * f) * i / (K - 1)))); Q.push(row); }
      const tipA = verts.length; add([cxs[M - 1], y0 + 0.13, zEnd + 0.01]); const tipB = verts.length; add([cxs[0], Q[0][0][1], zA - 0.006]);   /* le sommet arrière monte au bord du contrefort : pas de fente */
      const tx = (a, b) => (Q[a[0]][a[1]][1] + Q[b[0]][b[1]][1]) / 2 < flat + 0.022 ? uv : uvTop;
      for (let k = 0; k + 1 < M; k++) { for (let i = 0; i + 1 < K; i++) { const t = tx([k, i], [k + 1, i + 1]); faces.push([[base + k * K + i, t], [base + k * K + i + 1, t], [base + (k + 1) * K + i + 1, t], [base + (k + 1) * K + i, t]]); }
        if (closed[k + 1]) faces.push([[base + k * K + K - 1, uvTop], [base + k * K, uvTop], [base + (k + 1) * K, uvTop], [base + (k + 1) * K + K - 1, uvTop]]); }   /* dessus du bout fermé et fond arrondi du décolleté */
      for (let i = 0; i < K; i++) { const j = (i + 1) % K; faces.push([[base + (M - 1) * K + i, uvTop], [base + (M - 1) * K + j, uvTop], [tipA, uvTop]]); if (i + 1 < K) faces.push([[base + i + 1, uvTop], [base + i, uvTop], [tipB, uvTop]]); }
    }
    for (const sg of [1, -1]) {
      const Hc = heelC[sg]; let vr = -1, bd = Infinity; for (let v = 0; v < NBODY; v++) if (fw[v] > 0.5) { const d = Math.hypot(P[v * 3] - Hc[0], P[v * 3 + 1] - Hc[1], P[v * 3 + 2] - Hc[2]); if (d < bd) { bd = d; vr = v; } }
      const d = [0, -Math.cos(pitch), Math.sin(pitch)], e2 = [0, d[2], -d[1]], SEG = 10, prof = [[-0.05, 0.19], [0.1, 0.15], [0.3, 0.09], [0.65, 0.062], [1, 0.05]], base = verts.length;
      const add = (q) => { verts.push([P[vr * 3], P[vr * 3 + 1], P[vr * 3 + 2]]); refs.push([vr, vr, vr, 1, 0, 0, q[0] - P[vr * 3], q[1] - P[vr * 3 + 1], q[2] - P[vr * 3 + 2]]); };
      for (const [t, r] of prof) for (let i = 0; i < SEG; i++) { const an = i / SEG * Math.PI * 2, cx = Math.cos(an) * r, cz = Math.sin(an) * r * (t < 0.1 ? 1.25 : 1); add([Hc[0] + cx, Hc[1] + d[1] * t * h + e2[1] * cz, Hc[2] + d[2] * t * h + e2[2] * cz]); }
      add([Hc[0], Hc[1] + d[1] * h, Hc[2] + d[2] * h]);
      for (let k = 0; k + 1 < prof.length; k++) for (let i = 0; i < SEG; i++) { const j = (i + 1) % SEG; faces.push([[base + k * SEG + i, uv], [base + k * SEG + j, uv], [base + (k + 1) * SEG + j, uv], [base + (k + 1) * SEG + i, uv]]); }
      for (let i = 0; i < SEG; i++) faces.push([[base + (prof.length - 1) * SEG + i, uv], [base + (prof.length - 1) * SEG + (i + 1) % SEG, uv], [base + prof.length * SEG, uv]]);
    }
  };
  // coque rigide : l'arrière suit l'os du pied, le bout celui de l'avant-pied ; la semelle plie entre les deux, sous l'articulation des orteils
  const iF = { 1: HH.bones.findIndex((b) => b.name === 'foot_l'), '-1': HH.bones.findIndex((b) => b.name === 'foot_r') }, iB = { 1: HH.bones.findIndex((b) => b.name === 'ball_l'), '-1': HH.bones.findIndex((b) => b.name === 'ball_r') }, uB = U(B[2]);
  const skin = (x) => { const sg = x[0] >= 0 ? 1 : -1, k = SM((U(x[2]) - (uB - 0.09)) / 0.18); return k <= 0.004 ? [[iF[sg], 1]] : k >= 0.996 ? [[iB[sg], 1]] : [[iF[sg], 1 - k], [iB[sg], k]]; };
  // la peau des orteils, enfermée dans le bout, n'est plus dessinée : elle ne peut pas traverser le cuir
  const del = []; for (let v = 0; v < NBODY; v++) if (fw[v] > 0.5 && U(P[v * 3 + 2]) > 0.77) del.push(v);
  await writePiece(name, { polys: [], pos: null, nrm: null, F: null }, { offset: null, extra, skin, smooth: 0, head: 'heel_pitch ' + pitch.toFixed(4) + '\n' + scales, tail: 'delete_verts\n' + del.join(' ') + '\n', paint: (u, v, rnd) => v < 0.07 ? 74 + (rnd() - 0.5) * 6 : 226 + (rnd() - 0.5) * 3 });
  console.log(name, ': talon', (h * 10).toFixed(1), 'cm, inclinaison du pied', (pitch * 180 / Math.PI).toFixed(1), '°');
}

/** Lingerie seamless : soutiens-gorge et culottes sans couture, bords fins collés à la peau, taillés par des formes simples. */
async function makeLingerie() {
  const P = POS.f, trunk = WOF(/^(pelvis|thigh|spine_0[12])/), bust = WOF(/^(spine_0[23]|clavicle|neck)/), arm = WOF(/^(upperarm|lowerarm)/);
  let yc = Infinity; for (let v = 0; v < NBODY; v++) if (Math.abs(P[v * 3]) < 0.12 && trunk[v] > 0.9 && P[v * 3 + 1] < yc) yc = P[v * 3 + 1];
  let ax = 0, ny = 0, nz = 0, best = 0; for (let j = 0; j < cupT.length; j++) { const m = Math.abs(cupD[j * 3 + 2]), v = cupT[j]; if (v < NBODY && m > best) { best = m; ax = Math.abs(P[v * 3]); ny = P[v * 3 + 1]; nz = P[v * 3 + 2]; } }
  const pel = JP('pelvis'), sh = JP('upperarm_l'), neck = JP('neck_01');
  /* pli de l'aine : part du bassin dans chaque sommet, lissée sur le maillage pour donner une ligne régulière (les poids bruts dessinent un bord en dents de scie) */
  const groin = Float32Array.from(WOF(/^(pelvis|spine)/)); for (let it = 0; it < 40; it++) { const g2 = Float32Array.from(groin); for (let v = 0; v < NBODY; v++) { let a = 0, n = 0; for (const q of NEI[v]) { a += g2[q]; n++; } if (n) groin[v] = 0.5 * g2[v] + 0.5 * a / n; } }
  // bord fin (2 mm) qui s'épaissit vers l'intérieur de la pièce (5 mm) : aucune arête visible, comme un tissu thermocollé
  const skinTight = (p, f, n) => { const th = 0.028 + 0.047 * SM(f / 0.16); return [n[0] * th, n[1] * th, n[2] * th]; };
  const plain = (u, v, rnd) => 224 + (rnd() - 0.5) * 4;
  // culottes : échancrure montante devant, plus couvrante derrière ; `rise` = hauteur de taille, `cut` = échancrure
  const brief = (rise, cut) => (x, p, sc) => {
    const fr = SM((x[2] - pel[2] + 0.45) / 0.9), ax_ = Math.abs(x[0]);
    const low = yc - 0.015 + Math.max(0, ax_ - (0.42 * fr + 0.72 * (1 - fr))) * ((1.15 + cut) * fr + (0.85 + cut * 0.6) * (1 - fr));
    return Math.min(pel[1] + rise - x[1], x[1] - low, (sc(groin, p) - 0.5) * 3);
  };
  await writePiece('nova_brief_seamless', cutSurface({ field: brief(0.62, 0.12), levels: [0, 0.14] }), { offset: skinTight, paint: plain, smooth: 60 });
  await writePiece('nova_brief_high', cutSurface({ field: brief(1.55, 0.3), levels: [0, 0.14] }), { offset: skinTight, paint: plain, smooth: 60 });
}

/** Pointe de la poitrine (sommet le plus déplacé par le galbe) : le tissu tendu la gomme au lieu de la mouler. */
const apexPoint = (P) => { let vN = 0, best = 0; for (let j = 0; j < cupT.length; j++) { const m = Math.abs(cupD[j * 3 + 2]), v = cupT[j]; if (v < NBODY && m > best) { best = m; vN = v; } }
  const c0 = [Math.abs(P[vN * 3]), P[vN * 3 + 1]]; let zm = -Infinity, vz = vN; for (let v = 0; v < NBODY; v++) if (Math.abs(P[v * 3 + 1] - c0[1]) < 1.2 && Math.abs(Math.abs(P[v * 3]) - c0[0]) < 1.2 && P[v * 3 + 2] > zm) { zm = P[v * 3 + 2]; vz = v; }   /* le point le plus en avant du galbe */
  return [Math.abs(P[vz * 3]), P[vz * 3 + 1], P[vz * 3 + 2]]; };
/* Corps « sans pointe » : autour de la pointe du galbe, la peau est remplacée par une membrane tendue sur son pourtour (positions et normales).
   Les pièces moulées sont construites sur ce corps lissé : le tissu ne garde aucune trace de la pointe, sans creux ni pli. */
const noApex = (P, N, R = 0.2) => { const c = apexPoint(P), patch = [], P2 = Float32Array.from(P), N2 = Float32Array.from(N);
  for (let v = 0; v < NBODY; v++) if (Math.hypot(Math.abs(P[v * 3]) - c[0], P[v * 3 + 1] - c[1], P[v * 3 + 2] - c[2]) < R) patch.push(v);
  for (let it = 0; it < 500; it++) for (const v of patch) { const a = [0, 0, 0, 0, 0, 0]; let n = 0; for (const q of NEI[v]) { for (let k = 0; k < 3; k++) { a[k] += P2[q * 3 + k]; a[3 + k] += N2[q * 3 + k]; } n++; }
    if (n) for (let k = 0; k < 3; k++) { P2[v * 3 + k] = a[k] / n; N2[v * 3 + k] = a[3 + k] / n; } }
  for (const v of patch) { const l = Math.hypot(N2[v * 3], N2[v * 3 + 1], N2[v * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N2[v * 3 + k] /= l; }
  return { P: P2, N: N2, real: P, apex: { c, R } }; };

/** Hauts modelés : une vraie pièce avec épaisseur et volume, taillée sur les mêmes lignes que la coupe peinte (hauteur, manche, encolure).
 *  Le tissu se tient à distance de la peau, se tend entre les reliefs (poitrine, omoplates) et finit par un ourlet roulé. */
async function makeTops(sx) {
  const P = POS[sx], JPs = (n) => JP(n, P), sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const trunk = WOF(/^(pelvis|thigh)/), armW = WOF(/^(upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)/), foreW = WOF(/^(lowerarm|hand|index|middle|pinky|ring|thumb)/);
  let sole = Infinity, yc = Infinity; for (let v = 0; v < NBODY; v++) { const y = P[v * 3 + 1]; if (y < sole) sole = y; if (Math.abs(P[v * 3]) < 0.12 && trunk[v] > 0.9 && y < yc) yc = y; }
  const neck = JPs('neck_01'), s3 = JPs('spine_03'), s2 = JPs('spine_02'), cl = JPs('clavicle_l'), ua = JPs('upperarm_l');
  const marks = [sole, JPs('foot_l')[1], JPs('calf_l')[1], yc, (s2[1] + s3[1]) / 2, s3[1] + 0.36 * (cl[1] - s3[1]), ua[1] - 0.75, neck[1]];
  const yOf = (h) => { const k = Math.min(6, Math.floor(h)); return marks[k] + (h - k) * (marks[k + 1] - marks[k]); };
  const S = ua, E = JPs('lowerarm_l'), W = JPs('hand_l'), T = JPs('middle_03_l'), d1 = sub3(E, S), l1 = len(d1), d2 = sub3(W, E), l2 = len(d2), d3 = sub3(T, W), l3 = len(d3) * 1.3;
  const u1 = d1.map((x) => x / l1), u2 = d2.map((x) => x / l2), u3 = d3.map((x) => x / (l3 / 1.3));
  const A = new Float32Array(NBODY);                                  // position le long du bras, comme dans le jeu (Human.garmentAttributes)
  for (let v = 0; v < NBODY; v++) { const x = [Math.abs(P[v * 3]), P[v * 3 + 1], P[v * 3 + 2]], aw = armW[v]; let a = -1;
    if (aw > 0.02) { const q = sub3(x, S), t = dot(q, u1), perp = Math.sqrt(Math.max(0, dot(q, q) - t * t)); a = t / l1 - Math.max(0, perp - 0.75) * 0.6;
      if (t > l1 && foreW[v] > 0.3) { const t2 = dot(sub3(x, E), u2); a = t2 <= l2 ? 1 + Math.max(0, t2) / l2 : 2 + dot(sub3(x, W), u3) / l3; }
      a = Math.max(-1, a) * SM(aw / 0.2) - (1 - SM(aw / 0.2)); }
    A[v] = a; }
  const paint = (u, v, rnd) => 222 + (rnd() - 0.5) * 7;
  const TOPS = { nova_top_brassiere: { h: 4.78, a: -0.1, n: 1.05, th: 0.05, ease: 0 }, nova_top_crop: { h: 4.5, a: 0.42, n: 0.8, th: 0.07, ease: 0.03 }, nova_top_debardeur: { h: 3.55, a: -0.1, n: 1.05, th: 0.06, ease: 0.05 },
    nova_top_tshirt: { h: 3.55, a: 0.5, n: 0.8, th: 0.08, ease: 0.08 }, nova_top_manches: { h: 3.55, a: 1.97, n: 0.8, th: 0.07, ease: 0.05 } };
  const flat = noApex(P, NRM[sx]);
  for (const name in TOPS) { const o = TOPS[name], yH = yOf(o.h), yB = marks[5];
    const field = (x, p, sc) => { const rad = Math.hypot(x[0], x[2] - neck[2]) + 2 * Math.max(0, neck[1] - 0.5 - x[1]) - 2.5 * Math.max(0, x[1] - neck[1]), bk = SM((neck[2] - x[2]) / 0.5), nv = rad + (Math.hypot(x[0], Math.max(0, neck[1] + 0.45 - x[1])) - 2.5 * Math.max(0, x[1] - neck[1] - 0.45) - rad) * bk;   /* dans le dos, l'encolure est un arrondi régulier vu de derrière (elle ne suit plus les creux du dos) */
      const ax = [Math.abs(x[0]), x[1], x[2]], arm = o.a < 0 ? Math.min(Math.hypot(ax[0] - S[0] + 0.1, ax[1] - S[1] + 0.25, ax[2] - S[2]) - 1.02, (0.3 - sc(A, p)) * l1) : (o.a - sc(A, p)) * l1;   /* sans manche : emmanchure ronde autour de l'épaule */
      return Math.min(x[1] - yH, arm, nv - o.n) + 0.03; };       /* 3 mm de plus que la coupe peinte : le tissu recouvre son bord */
    // épaisseur : le tissu se décolle de la peau dès le bord (on voit son revers), l'ourlet forme un léger bourrelet ; plus d'aisance vers le bas
    const offset = (p, f, n, x) => { const th = o.th * (0.55 + 0.45 * SM(f / 0.1)) + 0.018 * SM(f / 0.03) * (1 - SM((f - 0.05) / 0.06)) + o.ease * SM((yB - x[1]) / 1.6) * SM(f / 0.3); return [n[0] * th, n[1] * th, n[2] * th]; };
    await writePiece(name + (sx === 'm' ? '_m' : ''), cutSurface({ field, levels: [0, 0.14], ...flat }), { offset, paint, smooth: 90 }); }
  if (sx !== 'f') return;
  // Soutiens-gorge sans couture : taillés par des lignes géométriques lisses (encolure, emmanchure, dos), jamais par les poids des os.
  const c = apexPoint(P), ax0 = c[0], ny = c[1], skinTight = (p, f, n) => { const th = 0.028 + 0.047 * SM(f / 0.16); return [n[0] * th, n[1] * th, n[2] * th]; }, plain = (u, v, rnd) => 224 + (rnd() - 0.5) * 4;
  const armOut = (p, sc) => (0.15 - sc(A, p)) * l1;                    /* jamais sur le bras */
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };   /* intersection à angle arrondi */
  const fillet = (a, b, r) => Math.hypot(Math.max(a + r, 0), Math.max(b + r, 0)) - r;   /* pièce = a >= 0 ou b >= 0, angle rentrant arrondi */
  const scoop = (ax, y, a, yC, b) => -(y >= yC ? a - ax : (1 - Math.hypot(ax / a, (y - yC) / b)) * Math.min(a, b));   /* échancrure en U */
  const yC = Math.min(ny + 1.05, S[1] - 0.05), fb = (x) => SM((x[2] - (S[2] - 0.3)) / 0.6);
  const bra = (x, p, sc) => { const ax = Math.abs(x[0]), y = x[1], xs = ax0 + 0.08, hw = 0.17, yPit = ny + 0.36, f = fb(x);
    const xo = xs + hw + 0.06 * SM((yPit + 0.9 - y) / 0.9)   /* bord d'emmanchure presque vertical : il reste en deçà du pli du bras */, bottom = (ny - 0.3) + 0.65 * f;
    return Math.min(y - (ny - 1.02), smin(fillet(xo - ax, yPit - y, 0.3), armOut(p, sc), 0.3), scoop(ax, y, xs - hw, yC, yC - bottom)); };
  const strap = (ax, y, w, xs, y0) => y > y0 && y < neck[1] + 0.2 ? w / 2 - Math.abs(ax - xs) : -1;
  const tri = (x, p, sc) => { const ax = Math.abs(x[0]), y = x[1], top = [ax0 + 0.1, ny + 1.0], base = ny - 0.86;
    const side = (x0) => { const dx = top[0] - x0, dy = top[1] - base; return ((ax - x0) * dy - (y - base) * dx) / Math.hypot(dx, dy); };
    const cup = Math.min(y - base, side(0.1), -side(ax0 + 0.95), x[2] - (c[2] - 1.2)), band = Math.min(y - (ny - 1.0), (ny - 0.72) - y);
    return smin(armOut(p, sc), Math.max(-smin(-band, -cup, 0.3), strap(ax, y, 0.24, top[0], ny - 0.74)), 0.2); };   /* la jonction bonnet / bande est arrondie */
  const crop = (x, p, sc) => { const ax = Math.abs(x[0]), y = x[1], xs = ax0 + 0.25, f = fb(x), yPit = ny + 0.4;   /* brassière : devant plein, larges bretelles, dos nageur */
    const bottom = (ny + 0.55) + 0.2 * f;
    return Math.min(y - (ny - 1.1), smin(fillet(ax0 + 0.29 + 0.2 * SM((y - (yPit + 0.3)) / 0.6) - ax, yPit - y, 0.3), armOut(p, sc), 0.3), scoop(ax, y, xs - 0.26, yC, yC - bottom)); };
  for (const [name, field] of [['nova_bra_seamless', bra], ['nova_bra_triangle', tri], ['nova_bra_crop', crop]])
    await writePiece(name, cutSurface({ field, levels: [0, 0.14], ...flat }), { offset: skinTight, paint: plain, smooth: 60 });
}

const SHORTS = { nova_mini_short: { hem: 0.6, top: 2.05, band: 0.36, base: 0.08, flare: 0.09, style: 'jean' }, nova_short_haut: { hem: 0.5, top: 3.0, band: 0.52, base: 0.07, flare: 0.05, style: 'cuir' },
  nova_short_ample: { hem: 1.35, top: 2.2, band: 0.4, base: 0.13, flare: 0.24, style: 'ample' }, nova_short_cyber: { hem: 0.65, top: 2.0, band: 0.3, base: 0.07, flare: 0.06, style: 'cyber' } };
for (const n in SHORTS) console.log(n, 'généré :', JSON.stringify(await makeShort(path.join(GEN, n), n, SHORTS[n])));
await makeLingerie(); await makeTops('f'); await makeTops('m');
await makePumps('nova_pumps', 0.75); await makePumps('nova_pumps_low', 0.42);

const pieces = {}; let texBytes = 0;
for (const [dir, id, kind] of PIECES) {
  if (dir[0] === '@' && !EXTRA) { console.warn('pack communautaire absent, pièce ignorée :', id); continue; }
  const d = dir[0] === '#' ? path.join(GEN, dir.slice(1)) : dir[0] === '@' ? path.join(EXTRA, dir.slice(1)) : path.join(PACK, dir), cloFile = fs.readdirSync(d).find((f) => f.endsWith('.mhclo')), clo = readClo(path.join(d, cloFile));
  const obj = readObj(path.join(d, clo.obj));
  if (obj.v.length / 3 !== clo.refs.length) throw new Error(id + ' : ' + obj.v.length / 3 + ' sommets pour ' + clo.refs.length + ' attaches');
  const n = clo.refs.length, pr = new Uint16Array(n * 3), pw = new Float32Array(n * 3), po = new Float32Array(n * 3), ps = new Uint8Array(n * 4), pq = new Uint8Array(n * 4);
  // jupe : un seul pan de tissu pour deux jambes. Chaque sommet suit en partie la jambe opposée (moitié-moitié au milieu, de moins en moins vers le côté) :
  // le pan reste d'un seul tenant quand les jambes s'écartent (assise, marche) au lieu de se déchirer entre elles
  const skirt = SKIRTS.has(id) ? fitPiece(POS.f, clo) : null, hipX = skirt ? Math.abs(JP('thigh_l')[0]) : 1;
  clo.refs.forEach((r, i) => {
    for (let k = 0; k < 3; k++) { pr[i * 3 + k] = r[k]; pw[i * 3 + k] = r[3 + k]; po[i * 3 + k] = r[6 + k]; }
    const acc = new Float32Array(NB);
    for (let k = 0; k < 3; k++) { const w = Math.max(0, r[3 + k]); for (let j = 0; j < 4; j++) acc[bI[r[k] * 4 + j]] += w * bW[r[k] * 4 + j]; }
    if (skirt) { const t = 0.5 + 0.5 * SM(Math.abs(skirt[i * 3]) / (0.5 * hipX)), m = new Float32Array(NB); for (let b = 0; b < NB; b++) m[MIRROR[b]] = acc[b]; for (let b = 0; b < NB; b++) acc[b] = t * acc[b] + (1 - t) * m[b]; }
    const top = [...acc.keys()].filter((b) => acc[b] > 0).sort((a, b) => acc[b] - acc[a]).slice(0, 4), sum = top.reduce((s, b) => s + acc[b], 0) || 1; let left = 255;
    top.forEach((b, k) => { const q = k === top.length - 1 ? left : Math.min(left, Math.round(acc[b] / sum * 255)); ps[i * 4 + k] = b; pq[i * 4 + k] = q; left -= q; });
  });
  // pièce générée rigide (chaussure) : poids du squelette imposés par l'outil plutôt qu'hérités de la peau
  if (fs.existsSync(path.join(d, 'skin.json'))) JSON.parse(fs.readFileSync(path.join(d, 'skin.json'), 'utf8')).forEach((l, i) => { if (!l) return; let left = 255; for (let k = 0; k < 4; k++) { const e = l[k]; ps[i * 4 + k] = e ? e[0] : 0; const q = e ? (k === l.length - 1 ? left : Math.min(left, Math.round(e[1] * 255))) : 0; pq[i * 4 + k] = q; left -= q; } });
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
  const p = pieces[id] = { kind, n, scale: clo.scale, tris: pi.length / 3 }; if (covers) p.covers = covers; if (clo.heel) p.heel = clo.heel;   // talon : inclinaison du pied (rad)
  if (tex && fs.existsSync(path.join(d, tex))) {
    const size = kind === 'brow' || kind === 'lash' ? 256 : kind === 'outfit' || kind === 'hair' ? 1024 : 512, under = ['bra', 'panty', 'hose', 'belt', 'short', 'top'].includes(kind);
    texBytes += await texture(path.join(d, tex), id, size, { grey: kind === 'hair' || kind === 'brow' || under, level: under ? 228 : 185, solid: kind === 'bra' || kind === 'panty' }); p.tex = id;
    const st = await sharp(path.join(d, tex)).stats(); if (st.channels.length === 4 && st.channels[3].min < 200 && !['hair', 'brow', 'lash', 'bra', 'panty', 'short', 'top'].includes(kind)) p.alpha = true;
    if (kind === 'short' && st.channels.length === 4 && st.channels[3].min < 200) p.accent = true;          // liserés lumineux repérés par la transparence
  } else if (fs.existsSync(mat)) p.color = (matValue(mat, 'diffuseColor') || '1 1 1').split(/\s+/).map(Number);
  // lingerie : la peau située sous le tissu est repérée (« repli ») pour être légèrement rentrée en jeu, afin qu'elle ne traverse jamais ;
  // sous une pièce opaque, le cœur de la zone couverte est en plus retiré du corps
  if (kind === 'bra' || kind === 'panty' || kind === 'belt' || kind === 'short' || kind === 'top') {
    const tris = []; for (const f of obj.faces) for (let i = 1; i + 1 < f.length; i++) tris.push(f[0][0], f[i][0], f[i + 1][0]);
    const deep = kind === 'top' || (id.startsWith('bra_') && dir[0] === '#'), cf = coveredBy(POS.f, NRM.f, fitPiece(POS.f, clo), tris, 0.35), cm = coveredBy(POS.m, NRM.m, fitPiece(POS.m, clo), tris, 0.35);
    if (deep) for (const [c, P_, N_] of [[cf, POS.f, NRM.f], [cm, POS.m, NRM.m]]) { const d = coveredBy(P_, N_, fitPiece(P_, clo), tris, 0.35, -0.35), a = apexPoint(P_); for (let v = 0; v < NBODY; v++) if (d[v] && Math.hypot(Math.abs(P_[v * 3]) - a[0], P_[v * 3 + 1] - a[1], P_[v * 3 + 2] - a[2]) < 0.45) c[v] = 1; }   /* à la pointe du galbe, le tissu tendu passe sous la peau : elle y est retirée */
    const in1 = new Uint8Array(NBODY); for (let v = 0; v < NBODY; v++) if (cf[v] && cm[v] && [...NEI[v]].every((q) => cf[q] && cm[q])) in1[v] = 1;
    // le repli s'étend jusqu'au rang de bordure et sous les bandes étroites (bretelles, côtés) : sinon la peau ressort le long des bords et les déchiquette
    if (kind === 'top') { const own = id.endsWith('_m') ? cm : cf; for (let it = 0; it < 3; it++) { const c = own.slice(); for (let v = 0; v < NBODY; v++) if (!c[v]) { let k = 0, n = 0; for (const q of NEI[v]) { n++; if (c[q]) k++; } if (n && k / n >= 0.6) own[v] = 1; } }   /* îlots de peau isolés sous le tissu : comblés */ cf.set(own); cm.set(own); }   /* haut taillé pour une seule silhouette */
    const tuck = []; for (let v = 0; v < NBODY; v++) if (cf[v] && cm[v]) tuck.push(v);
    if (tuck.length) put('pt:' + id, new Uint16Array(tuck));
    if (!p.alpha) for (let v = 0; v < NBODY; v++) if (in1[v] && [...NEI[v]].every((q) => in1[q] && [...NEI[q]].every((z) => in1[z]))) delSet.add(v);
  }
  // jupe : toute la peau des cuisses et du bassin située au-dessus de l'ourlet est retirée, face interne comprise : assise, elle traversait le pan de tissu tendu entre les jambes
  if (skirt) { let hem = Infinity; for (let i = 0; i < n; i++) if (skirt[i * 3 + 1] < hem) hem = skirt[i * 3 + 1]; const lw = WOF(/^(pelvis|thigh)/); let add = 0;
    for (let v = 0; v < NBODY; v++) if (lw[v] > 0.5 && POS.f[v * 3 + 1] > hem + 0.05 && !delSet.has(v)) { delSet.add(v); add++; } console.log('jupe', id, ': ourlet', hem.toFixed(2), '| peau retirée en plus', add); }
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
