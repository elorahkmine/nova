// Garde-robe et apparence : données pures (aucun rendu). Un « look » décrit entièrement un personnage adulte ;
// il est sauvegardé tel quel et lu par Human.js. Chaque pièce de tenue est indépendante : coupe, matière, couleur.
// Les vêtements couvrent des zones du corps (déduites du squelette) ; sous toute tenue, le modèle porte toujours
// ses sous-vêtements de base : aucune nudité explicite n'est possible, quelle que soit la combinaison.

import { normalizeMorphs, randomMorphs } from './Morphs.js';

export const ZONES = ['chest', 'belly', 'upperarm', 'lowerarm', 'hand', 'pelvis', 'thigh', 'calf', 'foot'];

// [rugosité, métal, motif (0 uni, 1 résille, 2 dentelle, 3 lumineux, 4 voile fin, 5 voile à pois), tenue du relief du corps (1 = ample, 0 = moulant)]
export const MATERIALS = {
  coton:   { label: 'Coton',          v: [0.85, 0.0, 0, 0.85] },
  jean:    { label: 'Denim',          v: [0.75, 0.0, 0, 0.8] },
  cuir:    { label: 'Cuir',           v: [0.40, 0.05, 0, 0.6] },
  latex:   { label: 'Latex',          v: [0.08, 0.0, 0, 0.1] },
  vinyle:  { label: 'Vinyle brillant', v: [0.16, 0.25, 0, 0.3] },
  satin:   { label: 'Satin',          v: [0.30, 0.1, 0, 0.5] },
  chrome:  { label: 'Chrome',         v: [0.14, 1.0, 0, 0.3] },
  resille: { label: 'Résille',        v: [0.55, 0.0, 1, 0.1] },
  dentelle:{ label: 'Dentelle',       v: [0.60, 0.0, 2, 0.1] },
  neon:    { label: 'Fibre lumineuse', v: [0.40, 0.0, 3, 0.4] },
  voile:   { label: 'Voile fin',      v: [0.45, 0.0, 4, 0.1] },
  plumetis:{ label: 'Voile à pois',   v: [0.45, 0.0, 5, 0.1] },
};
/** Matière ajourée ou translucide : ce qui est porté dessous reste visible au travers. */
export const sheer = (mat) => { const p = MATERIALS[mat]?.v[2]; return p === 1 || p === 2 || p === 4 || p === 5; };

// Emplacements, du dessous vers le dessus : une pièce posée après recouvre la précédente.
// Chaque coupe est décrite par sa géométrie sur le corps, en repères anatomiques (et non par des listes d'os) :
//   h : [bas, haut] le long du corps — 0 plante du pied, 1 cheville, 2 genou, 3 entrejambe, 4 taille, 5 dessous de poitrine, 6 aisselle, 7 base du cou
//   a : longueur de manche — 0 emmanchure, 1 coude, 2 poignet, 3 bout des doigts (gants : [début, fin]) ; n : rayon de l'encolure (dm)
// Les bords sont donc des lignes nettes, identiques sur toutes les morphologies. `z` : zones couvertes (logique des couches et de la lingerie).
const HI = 99;
export const SLOTS = [
  { id: 'legs', label: 'Bas & collants', cuts: { aucun: { label: 'Aucun', z: [] }, bas: { label: 'Mi-bas', z: ['calf'], h: [-1, 1.88] }, hauts: { label: 'Bas hauts', z: ['calf', 'thigh'], h: [-1, 2.72] },
    collants: { label: 'Collants', z: ['calf', 'thigh', 'pelvis'], h: [-1, 4.0] } } },
  { id: 'bottom', label: 'Bas', cuts: { aucun: { label: 'Sous-vêtement seul', z: [] }, short: { label: 'Mini-short', z: ['pelvis'], h: [2.82, 3.92] }, short_haut: { label: 'Mini-short taille haute', z: ['pelvis'], h: [2.82, 4.25] },
    short_ample: { label: 'Short ample', z: ['pelvis'], h: [2.7, 3.95] }, short_cyber: { label: 'Mini-short cyber', z: ['pelvis'], h: [2.82, 3.92] },
    cuissard: { label: 'Cuissard', z: ['pelvis', 'thigh'], h: [2.12, 3.95] }, pantalon: { label: 'Pantalon moulant', z: ['pelvis', 'thigh', 'calf'], h: [0.95, 3.95] } } },
  { id: 'top', label: 'Haut', cuts: { aucun: { label: 'Sous-vêtement seul', z: [] }, brassiere: { label: 'Brassière', z: ['chest'], h: [4.78, HI], a: -0.1, n: 1.05 }, crop: { label: 'Crop top', z: ['chest', 'upperarm'], h: [4.5, HI], a: 0.42, n: 0.8 },
    debardeur: { label: 'Débardeur', z: ['chest', 'belly'], h: [3.55, HI], a: -0.1, n: 1.05 }, tshirt: { label: 'T-shirt', z: ['chest', 'belly', 'upperarm'], h: [3.55, HI], a: 0.5, n: 0.8 },
    manches: { label: 'Haut manches longues', z: ['chest', 'belly', 'upperarm', 'lowerarm'], h: [3.55, HI], a: 1.97, n: 0.8 },
    body: { label: 'Body', z: ['chest', 'belly', 'pelvis'], h: [3.0, HI], a: -0.1, n: 1.05 }, combi: { label: 'Combinaison', z: ['chest', 'belly', 'pelvis', 'upperarm', 'lowerarm', 'thigh', 'calf'], h: [0.95, HI], a: 1.97, n: 0.68 } } },
  { id: 'shoes', label: 'Chaussures', cuts: { aucun: { label: 'Pieds nus', z: [] }, baskets: { label: 'Baskets', z: ['foot'], h: [-1, 0.9] }, bottes: { label: 'Bottes', z: ['foot', 'calf'], h: [-1, 1.78] }, cuissardes: { label: 'Cuissardes', z: ['foot', 'calf', 'thigh'], h: [-1, 2.6] } } },
  { id: 'gloves', label: 'Gants', cuts: { aucun: { label: 'Aucun', z: [] }, courts: { label: 'Gants', z: ['hand'], a: [1.92, HI] }, longs: { label: 'Gants longs', z: ['hand', 'lowerarm'], a: [1.15, HI] } } },
];
/** Géométrie d'une coupe pour le rendu : [bas, haut, début de manche, fin de manche, encolure]. Hors des bras, une pièce sans `h` ne couvre rien. */
export function cutShape(c) {
  const arm = Array.isArray(c.a) ? c.a : [-HI, c.a ?? 0], h = c.h || [HI, HI];
  return [h[0], h[1], arm[0], arm[1], c.n ?? -HI];
}

export const PALETTE = ['#101014', '#2a2c38', '#6a6a78', '#e8e8f0', '#7a1420', '#c8203a', '#ff2bd6', '#ff7ab8', '#9a5bff', '#3a3f9c',
  '#3af0ff', '#1a8a90', '#7cff4f', '#2a6a40', '#ffb020', '#c08030', '#70583a', '#f4e2c0'];
export const HAIR_COLORS = ['#141018', '#2a1f3a', '#5a3420', '#9a6a3a', '#d8b878', '#e8e8f0', '#9a2040', '#ff2bd6', '#3af0ff', '#7cff4f', '#9a5bff'];
// c : nuance visée ; t : texture de peau MakeHuman dont on part
export const SKINS = [{ id: 'porcelaine', label: 'Porcelaine', c: '#f3d3bd', t: 'caucasian' }, { id: 'clair', label: 'Clair', c: '#e9bd9c', t: 'caucasian' }, { id: 'hale', label: 'Hâlé', c: '#d39f78', t: 'asian' },
  { id: 'mat', label: 'Mat', c: '#b57b54', t: 'asian' }, { id: 'fonce', label: 'Foncé', c: '#855233', t: 'african' }, { id: 'ebene', label: 'Ébène', c: '#56331f', t: 'african' }];
export const EYE_COLORS = ['#5a3a22', '#2e1d12', '#8a6a3a', '#4a7a4a', '#3a6a9a', '#7a8a96', '#7a4aff', '#3af0ff', '#ff2b6a'];
export const LIP_COLORS = ['', '#b8605a', '#c8203a', '#7a1420', '#ff7ab8', '#9a5bff', '#101014', '#3af0ff'];
export const LID_COLORS = ['', '#2a1f3a', '#101014', '#7a1420', '#9a5bff', '#3af0ff', '#c08030', '#ff2bd6'];
export const UNDER_MATS = ['coton', 'satin', 'dentelle', 'cuir', 'latex', 'neon'];   // ancien format (0.5.0), encore lu pour convertir les sauvegardes
// Lingerie modelée (packs communautaires MakeHuman, CC0 / CC BY : voir assets/mh/CREDITS.txt). Toujours portée : aucun réglage « sans ».
export const BRAS = [{ id: 'bra_seamless', label: 'Soutien-gorge seamless' }, { id: 'bra_triangle', label: 'Triangle seamless' }, { id: 'bra_crop', label: 'Brassière seamless' }, { id: 'bra_plain', label: 'Soutien-gorge classique' }, { id: 'bra_lace', label: 'Triangle dentelle' }, { id: 'bra_bow', label: 'Push-up à nœud' },
  { id: 'bra_sport', label: 'Brassière de sport' }, { id: 'bra_top', label: 'Brassière courte' }];
export const PANTIES = [{ id: 'panty_seamless', label: 'Culotte seamless' }, { id: 'panty_high', label: 'Culotte taille haute seamless' }, { id: 'panty_plain', label: 'Culotte classique' }, { id: 'panty_lace', label: 'Culotte dentelle' }, { id: 'panty_tanga', label: 'Tanga dentelle' },
  { id: 'panty_sport', label: 'Slip de sport' }, { id: 'panty_shorty', label: 'Shorty' }];
export const PANTIES_M = [{ id: 'panty_shorty', label: 'Boxer court' }, { id: 'panty_sport', label: 'Slip' }];   // silhouette masculine
export const HOSE = [{ id: '', label: 'Aucun' }, { id: 'hose_stockings', label: 'Bas & porte-jarretelles' }];
// finition du tissu : [rugosité, métal, motif (0 uni, 1 résille, 2 dentelle)] — le motif nuance la couleur, il n'ajoure jamais le tissu
export const FINISHES = { coton: { label: 'Coton', v: [0.9, 0, 0] }, satin: { label: 'Satin', v: [0.28, 0.06, 0] }, dentelle: { label: 'Dentelle', v: [0.7, 0, 2] },
  resille: { label: 'Résille', v: [0.6, 0, 1] }, cuir: { label: 'Cuir', v: [0.4, 0.05, 0] }, vinyle: { label: 'Vinyle', v: [0.14, 0.2, 0] } };
export const UNDER_COLORS = ['#f2f0ee', '#101014', '#c8203a', '#7a1420', '#ff7ab8', '#9a5bff', '#2a2c38', '#3af0ff', '#e8cfa8', '#2a6a40'];
export const UNDER_SETS = [{ label: 'Seamless noir', bra: 'bra_seamless', panty: 'panty_seamless', color: '#101014', finish: 'satin' }, { label: 'Seamless rose', bra: 'bra_triangle', panty: 'panty_seamless', color: '#ff7ab8', finish: 'coton' },
  { label: 'Classique blanc', bra: 'bra_plain', panty: 'panty_plain', color: '#f2f0ee', finish: 'coton' }, { label: 'Dentelle noire', bra: 'bra_lace', panty: 'panty_lace', color: '#101014', finish: 'dentelle' },
  { label: 'Satin rouge', bra: 'bra_bow', panty: 'panty_tanga', color: '#c8203a', finish: 'satin' }, { label: 'Sport', bra: 'bra_sport', panty: 'panty_sport', color: '#2a2c38', finish: 'coton' },
  { label: 'Résille néon', bra: 'bra_top', panty: 'panty_shorty', color: '#ff2bd6', finish: 'resille' }];
export const NAIL_COLORS = ['', '#101014', '#c8203a', '#7a1420', '#ff2bd6', '#9a5bff', '#3af0ff', '#e8e8f0', '#ffb020'];
// Pièces modelées (MakeHuman, CC0) : elles suivent la morphologie. Identifiants = ceux de assets/mh/pieces.bin.
const HAIR_LIST = ['short02', 'short01', 'short03', 'short04', 'long01', 'ponytail01', 'braid01', 'bob01', 'bob02', 'afro01', 'aucun'];
export const HAIRS = { m: HAIR_LIST, f: ['long01', 'ponytail01', 'braid01', 'bob01', 'bob02', 'short01', 'short02', 'short03', 'short04', 'afro01', 'aucun'] };
export const HAIR_LABELS = { short01: 'Courts ébouriffés', short02: 'Courts coiffés', short03: 'Courts à mèche', short04: 'Courts plaqués', long01: 'Longs', ponytail01: 'Queue de cheval',
  braid01: 'Tresse', bob01: 'Carré plongeant', bob02: 'Carré lisse', afro01: 'Afro', aucun: 'Crâne nu' };
const OLD_HAIRS = { hair_simpleparted: 'short02', hair_buzzed: 'short04', hair_long: 'long01', hair_buns: 'ponytail01' };   // coiffures de la version 0.4
export const BROWS = [{ id: 'brow001', label: 'Naturels' }, { id: 'brow002', label: 'Arqués' }, { id: 'brow003', label: 'Fins' }, { id: 'brow004', label: 'Droits' },
  { id: 'brow006', label: 'Épais' }, { id: 'brow008', label: 'Marqués' }, { id: 'brow010', label: 'Courts' }, { id: 'brow012', label: 'Froncés' }, { id: '', label: 'Aucun' }];
export const OUTFITS = [{ id: '', label: 'Aucune (pièces près du corps)' }, { id: 'female_casual01', label: 'T-shirt & jean slim' }, { id: 'female_casual02', label: 'T-shirt & mini-short' },
  { id: 'female_elegant01', label: 'Chemisier & jupe crayon' }, { id: 'female_sport01', label: 'Brassière & legging' }, { id: 'male_casual01', label: 'Chemise & jean' },
  { id: 'male_casual02', label: 'Manches longues & jean' }, { id: 'male_casual03', label: 'Chemise rayée & jean' }, { id: 'male_casual04', label: 'T-shirt & jean' },
  { id: 'male_casual05', label: 'Doudoune & jean' }, { id: 'male_casual06', label: 'T-shirt blanc & jean' }, { id: 'male_elegant01', label: 'Costume' }, { id: 'male_work01', label: 'Salopette' }];
export const FOOTWEAR = [{ id: '', label: 'Aucune' }, { id: 'shoes01', label: 'Derbies cuir' }, { id: 'shoes02', label: 'Baskets usées' }, { id: 'shoes03', label: 'Bottines' },
  { id: 'shoes04', label: 'Souliers noirs' }, { id: 'shoes05', label: 'Baskets blanches' }, { id: 'shoes06', label: 'Baskets bleues' }, { id: 'flats', label: 'Ballerines' }, { id: 'pumps', label: 'Escarpins talons hauts' }, { id: 'pumps_low', label: 'Escarpins petits talons' }, { id: 'boots_ankle_f', label: 'Bottines fines' },
  { id: 'boots_ankle_m', label: 'Bottines larges' }, { id: 'boots_heroine', label: 'Bottes hautes' }, { id: 'boots_hero', label: 'Bottes de combat' }, { id: 'boots_overknee', label: 'Cuissardes souples' }];
export const TINTS = ['#ffffff', '#c8c8d0', '#6a6a78', '#2a2c38', '#ff7ab8', '#c8203a', '#9a5bff', '#3af0ff', '#7cff4f', '#ffb020'];   // teinte appliquée par-dessus le tissu d'origine

const piece = (cut, mat, color) => ({ cut, mat, color });
export const DEFAULT_LOOK = {
  v: 4, sex: 'm', skin: 'hale', hair: 'short02', hairColor: '#2a1f3a', height: 1,
  morphs: {}, eyeColor: '#5a3a22', lipColor: '', lidColor: '', nailColor: '', brows: 'brow001', under: { mat: 'coton', color: '#101014' },
  bra: { id: 'bra_plain', color: '#f2f0ee', finish: 'coton' }, panty: { id: 'panty_shorty', color: '#2a2c38', finish: 'coton' }, hose: { id: '', color: '#101014' },
  outfit: { id: '', color: '#ffffff' }, footwear: { id: '', color: '#ffffff' },
  parts: { legs: piece('aucun', 'resille', '#101014'), bottom: piece('pantalon', 'cuir', '#22242c'), top: piece('manches', 'coton', '#3a3f5c'),
    shoes: piece('bottes', 'cuir', '#101014'), gloves: piece('aucun', 'cuir', '#101014') },
};

const COLOR = /^#[0-9a-f]{6}$/i;
export const HEIGHT = [0.94, 1.06];                        // course du curseur « Taille »
// Taille finale (m) toujours ramenée dans une plage adulte, quels que soient les curseurs : les personnages sont exclusivement adultes.
export const ADULT_HEIGHT = { f: [1.5, 1.88], m: [1.6, 2.0] };
const hex = (n) => typeof n === 'number' ? '#' + n.toString(16).padStart(6, '0') : n;

/** Rend n'importe quelle donnée (ancienne sauvegarde, look de passant 0.2, valeur absente) conforme au format actuel. */
export function normalizeLook(l) {
  const out = JSON.parse(JSON.stringify(DEFAULT_LOOK)); let pantyOk = false;
  if (!l) return out;
  if (l.parts) {
    for (const k of ['sex', 'skin', 'hair', 'hairColor']) if (typeof l[k] === 'string') out[k] = l[k];
    if (Number.isFinite(l.height)) out.height = Math.min(HEIGHT[1], Math.max(HEIGHT[0], l.height));
    out.morphs = normalizeMorphs(l.morphs);
    // sauvegardes 0.4 : l'ancienne « carrure » (largeur du corps entier) devient la corpulence
    if (!l.morphs && Number.isFinite(l.build) && Math.abs(l.build - 1) > 0.005) out.morphs = normalizeMorphs({ weight: (Math.min(1.12, Math.max(0.88, l.build)) - 1) / 0.12 * 0.6 });
    if (COLOR.test(l.eyeColor)) out.eyeColor = l.eyeColor;
    for (const k of ['lipColor', 'lidColor', 'nailColor']) if (l[k] === '' || COLOR.test(l[k])) out[k] = l[k];
    if (BROWS.some((b) => b.id === l.brows)) out.brows = l.brows;
    if (l.outfit && OUTFITS.some((o) => o.id === l.outfit.id) && COLOR.test(l.outfit.color)) out.outfit = { id: l.outfit.id, color: l.outfit.color };
    if (l.footwear && FOOTWEAR.some((o) => o.id === l.footwear.id) && COLOR.test(l.footwear.color)) out.footwear = { id: l.footwear.id, color: l.footwear.color };
    if (l.under && UNDER_MATS.includes(l.under.mat) && COLOR.test(l.under.color)) out.under = { mat: l.under.mat, color: l.under.color };
    // lingerie modelée ; les sauvegardes 0.5.0 (sous-vêtements peints) gardent leur couleur et leur matière
    const old = l.under ? { color: out.under.color, finish: Object.hasOwn(FINISHES, out.under.mat) ? out.under.mat : out.under.mat === 'latex' || out.under.mat === 'neon' ? 'vinyle' : 'coton' } : null;
    if (old) { out.bra = { ...out.bra, ...old }; out.panty = { ...out.panty, ...old }; }
    for (const [k, list] of [['bra', BRAS], ['panty', PANTIES]]) { const u = l[k]; if (u && list.some((o) => o.id === u.id) && COLOR.test(u.color) && Object.hasOwn(FINISHES, u.finish)) { out[k] = { id: u.id, color: u.color, finish: u.finish }; if (k === 'panty') pantyOk = true; } }
    if (l.hose && HOSE.some((o) => o.id === l.hose.id) && COLOR.test(l.hose.color)) out.hose = { id: l.hose.id, color: l.hose.color };
    for (const s of SLOTS) { const p = l.parts[s.id]; if (p && Object.hasOwn(s.cuts, p.cut) && Object.hasOwn(MATERIALS, p.mat) && /^#[0-9a-f]{6}$/i.test(p.color)) out.parts[s.id] = piece(p.cut, p.mat, p.color); }
  } else {                                               // format des passants 0.2 / 0.3.0 : { jacket, pants, hair, skin }
    if (l.jacket != null) out.parts.top.color = hex(l.jacket);
    if (l.pants != null) out.parts.bottom.color = hex(l.pants);
    if (l.hair != null) out.hairColor = hex(l.hair);
    if (l.sex) out.sex = l.sex;
  }
  if (out.sex !== 'f') out.sex = 'm';
  if (out.sex === 'm' && !PANTIES_M.some((o) => o.id === out.panty.id)) out.panty.id = 'panty_shorty';
  if (out.sex === 'f' && !pantyOk) out.panty = { ...out.panty, id: 'panty_plain', ...(l?.under ? {} : { color: '#f2f0ee' }) };
  if (!SKINS.some((s) => s.id === out.skin)) out.skin = 'hale';
  if (OLD_HAIRS[out.hair]) out.hair = OLD_HAIRS[out.hair];
  if (!HAIRS[out.sex].includes(out.hair)) out.hair = HAIRS[out.sex][0];
  return out;
}

/** Pour chaque zone du corps : la pièce visible (la dernière posée) ou null. */
/** Ordre réel des couches près du corps, du dessous vers le dessus : collants, body (porté comme un sous-vêtement), bas, haut, chaussures, gants. */
const LAYERS = [['legs'], ['top', (c) => c === 'body'], ['bottom'], ['top', (c) => c !== 'body'], ['shoes'], ['gloves']];
/** Couches peintes réellement portées, du dessous vers le dessus. `skip` : emplacements tenus par une pièce modelée (elle n'est donc pas peinte sur la peau). */
export function layers(look, skip = []) {
  const out = [];
  for (const [id, when] of LAYERS) {
    const p = look.parts[id], cut = SLOTS.find((s) => s.id === id).cuts[p.cut];
    if (skip.includes(id) || (when && !when(p.cut)) || !cut.z.length) continue;
    out.push({ slot: id, p, cut });
  }
  return out;
}
/** Pièce peinte visible sur chaque zone du corps (la dernière posée). */
export function coverage(look, skip = []) {
  const map = {};
  for (const { p, cut } of layers(look, skip)) for (const z of cut.z) map[z] = p;
  return ZONES.map((z) => map[z] || null);
}
/** Coupes confiées à une pièce modelée plutôt qu'à la peinture sur la peau : « emplacement:coupe » → pièce. */
export const CUT_PIECES = { 'bottom:short': 'short_mini', 'bottom:short_haut': 'short_haut', 'bottom:short_ample': 'short_ample', 'bottom:short_cyber': 'short_cyber',
  'top:brassiere': 'top_brassiere', 'top:crop': 'top_crop', 'top:debardeur': 'top_debardeur', 'top:tshirt': 'top_tshirt', 'top:manches': 'top_manches' };   // hauts modelés : volume posé sur la coupe peinte

/** Tenue aléatoire mais cohérente pour un passant (tirage reproductible). */
export function randomLook(r, sex) {
  const pick = (a) => a[Math.floor(r() * a.length)], l = normalizeLook({ parts: {}, sex });
  l.skin = pick(SKINS).id; l.hair = pick(HAIRS[sex].slice(0, sex === 'f' ? 7 : 4)); l.brows = pick(BROWS.slice(0, 8)).id; l.hairColor = pick(HAIR_COLORS); l.height = 0.96 + r() * 0.08;
  l.morphs = randomMorphs(r, sex); l.eyeColor = pick(EYE_COLORS.slice(0, 6));
  if (sex === 'f' && r() < 0.6) l.lipColor = pick(LIP_COLORS.slice(1)); if (sex === 'f' && r() < 0.4) l.lidColor = pick(LID_COLORS.slice(1));
  { const c = pick(['#101014', '#f2f0ee', '#7a1420', '#2a2c38']), f = pick(['coton', 'satin', 'dentelle']);
    l.bra = { id: pick(BRAS).id, color: c, finish: f }; l.panty = { id: sex === 'f' ? pick(PANTIES).id : pick(PANTIES_M).id, color: c, finish: f }; }
  const dark = ['#101014', '#2a2c38', '#22242c', '#3a3f5c', '#70583a', '#2a6a40', '#7a1420', '#3a3f9c'];
  l.parts.top = piece(pick(sex === 'f' ? ['crop', 'tshirt', 'manches', 'body', 'debardeur', 'manches'] : ['tshirt', 'manches', 'manches', 'debardeur']), pick(['coton', 'coton', 'cuir', 'satin', 'vinyle']), pick(r() < 0.3 ? PALETTE : dark));
  l.parts.bottom = piece(pick(sex === 'f' ? ['pantalon', 'pantalon', 'cuissard', 'short', 'short_haut', 'short_ample'] : ['pantalon', 'pantalon', 'pantalon', 'cuissard', 'short_ample']), pick(['jean', 'cuir', 'coton', 'latex']), pick(dark));
  l.parts.legs = piece(sex === 'f' && r() < 0.35 ? pick(['hauts', 'collants']) : 'aucun', pick(['resille', 'dentelle']), '#101014');
  l.parts.shoes = piece(pick(['baskets', 'bottes', 'bottes']), 'cuir', pick(['#101014', '#2a2c38', '#e8e8f0', '#7a1420']));
  // la moitié des passants porte une tenue modelée, les autres des pièces près du corps
  if (r() < 0.5) l.outfit = { id: pick(OUTFITS.filter((o) => o.id.startsWith(sex === 'f' ? 'female' : 'male'))).id, color: pick(['#ffffff', '#ffffff', '#c8c8d0', '#6a6a78', '#ff7ab8', '#3af0ff', '#9a5bff']) };
  if (l.outfit.id || r() < 0.5) l.footwear = { id: pick(FOOTWEAR.slice(1).filter((o) => sex === 'f' || !/^(pumps|flats)/.test(o.id))).id, color: '#ffffff' };
  if (/^pumps/.test(l.footwear.id)) l.footwear.color = pick(['#101014', '#c8203a', '#e8e8f0', '#7a1420']);          // escarpins : cuir uni, teinté
  if (sex === 'f' && r() < 0.4) l.nailColor = pick(NAIL_COLORS.slice(1));
  l.parts.gloves = piece(r() < 0.15 ? 'courts' : 'aucun', 'cuir', '#101014');
  return l;
}

/** Logique centrale des couches : pour un look donné, dit quelles pièces modelées sont portées (lingerie, short, bas) et ce qui est peint sur chaque zone.
 *  `pieces` : pièces disponibles (assets/mh/pieces.bin). Règles, du dessous vers le dessus :
 *   - la lingerie est toujours portée ; une tenue modelée qui couvre la zone la masque ;
 *   - sous un haut opaque près du corps, seul le galbe compte : un soutien-gorge lisse prend la matière du haut (aucun bord ne dépasse, aucun pli ne marque) ;
 *   - sous une matière ajourée (résille, dentelle, voile), la lingerie choisie reste visible au travers ;
 *   - un short modelé remplace la culotte visible ; les bas modelés disparaissent sous un vêtement opaque qui couvre la jambe. */
export function dress(look, pieces) {
  const oc = pieces[look.outfit.id]?.covers || {}, f = look.sex === 'f', zi = (z) => ZONES.indexOf(z);
  const shortId = CUT_PIECES['bottom:' + look.parts.bottom.cut], short = shortId && pieces[shortId] && !oc.pelvis ? shortId : '';
  const cov = coverage(look, short ? ['bottom'] : []);
  const hid = (z) => { const p = cov[zi(z)]; return !!p && !sheer(p.mat); };
  const topBase = CUT_PIECES['top:' + look.parts.top.cut], topId = topBase && !f && pieces[topBase + '_m'] ? topBase + '_m' : topBase, top = topId && pieces[topId] && !oc.chest && !sheer(look.parts.top.mat) ? topId : '';   /* matière ajourée : la coupe reste peinte, la lingerie se voit au travers */
  const want = { short, top, bra: !f || oc.chest || top ? '' : hid('chest') && pieces.bra_seamless ? 'bra_seamless' : look.bra.id, panty: !oc.pelvis && !short && !(hid('pelvis') && cov[zi('pelvis')] === look.parts.bottom) ? look.panty.id : '',   /* sous un pantalon ou un legging opaque, la culotte est entièrement cachée : elle n'est pas dessinée, elle ne marque donc pas le tissu (sous un collant, son relief reste) */
    hose: f && !oc.calf && !hid('calf') && !hid('thigh') ? look.hose.id : '' };
  want.belt = want.hose === 'hose_stockings' && !oc.pelvis && !hid('pelvis') ? 'hose_belt' : '';
  return { short, cov, want };
}
