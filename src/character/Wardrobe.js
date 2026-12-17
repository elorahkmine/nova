// Garde-robe et apparence : données pures (aucun rendu). Un « look » décrit entièrement un personnage adulte ;
// il est sauvegardé tel quel et lu par Human.js. Chaque pièce de tenue est indépendante : coupe, matière, couleur.
// Les vêtements couvrent des zones du corps (déduites du squelette) ; sous toute tenue, le modèle porte toujours
// ses sous-vêtements de base : aucune nudité explicite n'est possible, quelle que soit la combinaison.

export const ZONES = ['chest', 'belly', 'upperarm', 'lowerarm', 'hand', 'pelvis', 'thigh', 'calf', 'foot'];

// [rugosité, métal, motif (0 uni, 1 résille, 2 voile/dentelle, 3 lumineux), tenue du relief du corps (1 = ample, 0 = moulant)]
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
};

// Emplacements, du dessous vers le dessus : une pièce posée après recouvre la précédente.
export const SLOTS = [
  { id: 'legs', label: 'Bas & collants', cuts: { aucun: { label: 'Aucun', z: [] }, bas: { label: 'Bas', z: ['calf'] }, hauts: { label: 'Bas hauts', z: ['calf', 'thigh'] }, collants: { label: 'Collants', z: ['calf', 'thigh', 'pelvis'] } } },
  { id: 'bottom', label: 'Bas', cuts: { aucun: { label: 'Sous-vêtement seul', z: [] }, short: { label: 'Mini-short', z: ['pelvis'] }, cuissard: { label: 'Cuissard', z: ['pelvis', 'thigh'] }, pantalon: { label: 'Pantalon moulant', z: ['pelvis', 'thigh', 'calf'] } } },
  { id: 'top', label: 'Haut', cuts: { aucun: { label: 'Sous-vêtement seul', z: [] }, brassiere: { label: 'Brassière', z: ['chest'] }, crop: { label: 'Crop top', z: ['chest', 'upperarm'] },
    debardeur: { label: 'Débardeur', z: ['chest', 'belly'] }, tshirt: { label: 'T-shirt', z: ['chest', 'belly', 'upperarm'] }, manches: { label: 'Haut manches longues', z: ['chest', 'belly', 'upperarm', 'lowerarm'] },
    body: { label: 'Body', z: ['chest', 'belly', 'pelvis'] }, combi: { label: 'Combinaison', z: ['chest', 'belly', 'pelvis', 'upperarm', 'lowerarm', 'thigh', 'calf'] } } },
  { id: 'shoes', label: 'Chaussures', cuts: { aucun: { label: 'Pieds nus', z: [] }, baskets: { label: 'Baskets', z: ['foot'] }, bottes: { label: 'Bottes', z: ['foot', 'calf'] }, cuissardes: { label: 'Cuissardes', z: ['foot', 'calf', 'thigh'] } } },
  { id: 'gloves', label: 'Gants', cuts: { aucun: { label: 'Aucun', z: [] }, courts: { label: 'Gants', z: ['hand'] }, longs: { label: 'Gants longs', z: ['hand', 'lowerarm'] } } },
];

export const PALETTE = ['#101014', '#2a2c38', '#6a6a78', '#e8e8f0', '#7a1420', '#c8203a', '#ff2bd6', '#ff7ab8', '#9a5bff', '#3a3f9c',
  '#3af0ff', '#1a8a90', '#7cff4f', '#2a6a40', '#ffb020', '#c08030', '#70583a', '#f4e2c0'];
export const HAIR_COLORS = ['#141018', '#2a1f3a', '#5a3420', '#9a6a3a', '#d8b878', '#e8e8f0', '#9a2040', '#ff2bd6', '#3af0ff', '#7cff4f', '#9a5bff'];
export const SKINS = [{ id: 'clair', label: 'Clair' }, { id: 'hale', label: 'Hâlé' }, { id: 'mat', label: 'Mat' }, { id: 'fonce', label: 'Foncé' }];
export const HAIRS = { m: ['hair_simpleparted', 'hair_buzzed', 'hair_long', 'hair_buns', 'aucun'], f: ['hair_long', 'hair_buns', 'hair_simpleparted', 'hair_buzzed', 'aucun'] };
export const HAIR_LABELS = { hair_simpleparted: 'Raie sur le côté', hair_buzzed: 'Rasé court', hair_long: 'Longs', hair_buns: 'Chignons', aucun: 'Crâne nu' };

const piece = (cut, mat, color) => ({ cut, mat, color });
export const DEFAULT_LOOK = {
  v: 1, sex: 'm', skin: 'hale', hair: 'hair_simpleparted', hairColor: '#2a1f3a', height: 1, build: 1,
  parts: { legs: piece('aucun', 'resille', '#101014'), bottom: piece('pantalon', 'cuir', '#22242c'), top: piece('manches', 'coton', '#3a3f5c'),
    shoes: piece('bottes', 'cuir', '#101014'), gloves: piece('aucun', 'cuir', '#101014') },
};

const hex = (n) => typeof n === 'number' ? '#' + n.toString(16).padStart(6, '0') : n;

/** Rend n'importe quelle donnée (ancienne sauvegarde, look de passant 0.2, valeur absente) conforme au format actuel. */
export function normalizeLook(l) {
  const out = JSON.parse(JSON.stringify(DEFAULT_LOOK));
  if (!l) return out;
  if (l.parts) {
    for (const k of ['sex', 'skin', 'hair', 'hairColor']) if (typeof l[k] === 'string') out[k] = l[k];
    for (const k of ['height', 'build']) if (Number.isFinite(l[k])) out[k] = Math.min(1.12, Math.max(0.88, l[k]));
    for (const s of SLOTS) { const p = l.parts[s.id]; if (p && s.cuts[p.cut] && MATERIALS[p.mat] && /^#[0-9a-f]{6}$/i.test(p.color)) out.parts[s.id] = piece(p.cut, p.mat, p.color); }
  } else {                                               // format des passants 0.2 / 0.3.0 : { jacket, pants, hair, skin }
    if (l.jacket != null) out.parts.top.color = hex(l.jacket);
    if (l.pants != null) out.parts.bottom.color = hex(l.pants);
    if (l.hair != null) out.hairColor = hex(l.hair);
    if (l.sex) out.sex = l.sex;
  }
  if (out.sex !== 'f') out.sex = 'm';
  if (!SKINS.some((s) => s.id === out.skin)) out.skin = 'hale';
  if (!HAIRS[out.sex].includes(out.hair)) out.hair = HAIRS[out.sex][0];
  return out;
}

/** Pour chaque zone du corps : la pièce visible (la dernière posée) ou null. */
export function coverage(look) {
  const map = {};
  for (const s of SLOTS) { const p = look.parts[s.id], cut = s.cuts[p.cut]; for (const z of cut.z) map[z] = p; }
  return ZONES.map((z) => map[z] || null);
}

/** Tenue aléatoire mais cohérente pour un passant (tirage reproductible). */
export function randomLook(r, sex) {
  const pick = (a) => a[Math.floor(r() * a.length)], l = normalizeLook({ parts: {}, sex });
  l.skin = pick(SKINS).id; l.hair = pick(HAIRS[sex].slice(0, 4)); l.hairColor = pick(HAIR_COLORS); l.height = 0.95 + r() * 0.1; l.build = 0.95 + r() * 0.1;
  const dark = ['#101014', '#2a2c38', '#22242c', '#3a3f5c', '#70583a', '#2a6a40', '#7a1420', '#3a3f9c'];
  l.parts.top = piece(pick(sex === 'f' ? ['crop', 'tshirt', 'manches', 'body', 'debardeur', 'manches'] : ['tshirt', 'manches', 'manches', 'debardeur']), pick(['coton', 'coton', 'cuir', 'satin', 'vinyle']), pick(r() < 0.3 ? PALETTE : dark));
  l.parts.bottom = piece(pick(sex === 'f' ? ['pantalon', 'pantalon', 'cuissard', 'short'] : ['pantalon', 'pantalon', 'pantalon', 'cuissard']), pick(['jean', 'cuir', 'coton', 'latex']), pick(dark));
  l.parts.legs = piece(sex === 'f' && r() < 0.35 ? pick(['hauts', 'collants']) : 'aucun', pick(['resille', 'dentelle']), '#101014');
  l.parts.shoes = piece(pick(['baskets', 'bottes', 'bottes']), 'cuir', pick(['#101014', '#2a2c38', '#e8e8f0', '#7a1420']));
  l.parts.gloves = piece(r() < 0.15 ? 'courts' : 'aucun', 'cuir', '#101014');
  return l;
}
