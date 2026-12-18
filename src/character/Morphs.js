// Morphologie : données pures. Chaque réglage du créateur de personnage pilote une ou deux « formes » du corps
// (déplacements de sommets du modèle MakeHuman, domaine public CC0). Ce fichier est lu à la fois par le jeu
// et par l'outil tools/build-human.mjs, qui ne met dans assets/mh/human.bin que les formes citées ici.
// Convention des noms : « @nom » = forme gauche + droite réunies ; « $:nom » = forme propre à chaque sexe, calculée par l'outil.
// Tous les personnages sont adultes : aucune forme d'âge n'est utilisée (le corps de base est un adulte de 25 ans).

const s = (id, label, neg, pos, extra) => ({ id, label, neg, pos, min: neg ? -1 : 0, max: 1, ...extra });

export const MORPH_GROUPS = [
  { id: 'general', label: 'Silhouette', tab: 'corps', sliders: [
    s('weight', 'Corpulence', '$:weight-', '$:weight+'),
    s('muscle', 'Musculature', '$:muscle-', '$:muscle+'),
    s('stature', 'Stature', '$:height-', '$:height+'),
    s('ideal', 'Proportions élancées', null, '$:ideal'),
  ] },
  { id: 'torse', label: 'Torse', tab: 'corps', sliders: [
    s('shoulders', 'Largeur des épaules', 'measure-shoulder-dist-decr', 'measure-shoulder-dist-incr'),
    s('torsoW', 'Largeur du torse', 'torso-scale-horiz-decr', 'torso-scale-horiz-incr'),
    s('torsoD', 'Épaisseur du torse', 'torso-scale-depth-decr', 'torso-scale-depth-incr'),
    s('torsoH', 'Longueur du torse', 'torso-scale-vert-decr', 'torso-scale-vert-incr'),
    s('ribcage', 'Cage thoracique', 'measure-underbust-circ-decr', 'measure-underbust-circ-incr'),
    s('vshape', 'Carrure en V', 'torso-vshape-decr', 'torso-vshape-incr'),
    s('pecs', 'Pectoraux', 'torso-muscle-pectoral-decr', 'torso-muscle-pectoral-incr'),
    s('dorsi', 'Dos', 'torso-muscle-dorsi-decr', 'torso-muscle-dorsi-incr'),
    s('neckC', 'Tour de cou', 'measure-neck-circ-decr', 'measure-neck-circ-incr'),
    s('neckH', 'Longueur du cou', 'measure-neck-height-decr', 'measure-neck-height-incr'),
  ] },
  { id: 'poitrine', label: 'Poitrine', tab: 'corps', sex: 'f', sliders: [
    s('bust', 'Volume', 'f:cup-', 'f:cup+'),
    s('bustFirm', 'Fermeté', 'f:firm-', 'f:firm+'),
    s('bustShape', 'Forme (bas / haut)', 'breast-volume-vert-down', 'breast-volume-vert-up'),
    s('bustPoint', 'Projection', 'breast-point-decr', 'breast-point-incr'),
    s('bustDist', 'Écartement', 'breast-dist-decr', 'breast-dist-incr'),
    s('bustY', 'Hauteur', 'breast-trans-down', 'breast-trans-up'),
  ] },
  { id: 'taille', label: 'Taille & ventre', tab: 'corps', sliders: [
    s('waist', 'Tour de taille', 'measure-waist-circ-decr', 'measure-waist-circ-incr'),
    s('waistY', 'Hauteur de la taille', 'hip-waist-down', 'hip-waist-up'),
    s('belly', 'Ventre (tonique / rond)', 'stomach-tone-incr', 'stomach-tone-decr'),
  ] },
  { id: 'hanches', label: 'Hanches & fesses', tab: 'corps', sliders: [
    s('hipsW', 'Largeur des hanches', 'hip-scale-horiz-decr', 'hip-scale-horiz-incr'),
    s('hipsD', 'Épaisseur du bassin', 'hip-scale-depth-decr', 'hip-scale-depth-incr'),
    s('hipsC', 'Tour de hanches', 'measure-hips-circ-decr', 'measure-hips-circ-incr'),
    s('glutes', 'Volume des fesses', 'buttocks-volume-decr', 'buttocks-volume-incr'),
    s('glutesTone', 'Fermeté des fesses', 'pelvis-tone-decr', 'pelvis-tone-incr'),
  ] },
  { id: 'jambes', label: 'Jambes', tab: 'corps', sliders: [
    s('thighs', 'Épaisseur des cuisses', '@upperleg-fat-decr', '@upperleg-fat-incr'),
    s('thighsM', 'Muscle des cuisses', '@upperleg-muscle-decr', '@upperleg-muscle-incr'),
    s('calves', 'Mollets', '@lowerleg-muscle-decr', '@lowerleg-muscle-incr'),
    s('calvesF', 'Épaisseur du bas de jambe', '@lowerleg-fat-decr', '@lowerleg-fat-incr'),
    s('legsUp', 'Longueur des cuisses', 'upperlegs-height-decr', 'upperlegs-height-incr'),
    s('legsLow', 'Longueur des tibias', 'lowerlegs-height-decr', 'lowerlegs-height-incr'),
  ] },
  { id: 'bras', label: 'Bras', tab: 'corps', sliders: [
    s('deltoids', 'Épaules (muscle)', '@upperarm-shoulder-muscle-decr', '@upperarm-shoulder-muscle-incr'),
    s('biceps', 'Biceps', '@upperarm-muscle-decr', '@upperarm-muscle-incr'),
    s('armsF', 'Épaisseur des bras', '@upperarm-fat-decr', '@upperarm-fat-incr'),
    s('forearms', 'Avant-bras', '@lowerarm-muscle-decr', '@lowerarm-muscle-incr'),
    s('armsL', 'Longueur des bras', 'measure-upperarm-length-decr', 'measure-upperarm-length-incr'),
  ] },

  { id: 'origine', label: 'Type de visage', tab: 'visage', sliders: [
    s('raceA', 'Traits africains', null, '$:race-african'),
    s('raceS', 'Traits asiatiques', null, '$:race-asian'),
    s('raceC', 'Traits européens', null, '$:race-caucasian'),
  ] },
  { id: 'tete', label: 'Forme du visage', tab: 'visage', sliders: [
    s('hOval', 'Ovale', null, 'head-oval'), s('hRound', 'Rond', null, 'head-round'), s('hSquare', 'Carré', null, 'head-square'),
    s('hRect', 'Rectangulaire', null, 'head-rectangular'), s('hTri', 'Triangulaire', null, 'head-triangular'),
    s('hInv', 'Triangle inversé', null, 'head-invertedtriangular'), s('hDiam', 'Losange', null, 'head-diamond'),
    s('hFat', 'Joues pleines', 'head-fat-decr', 'head-fat-incr'),
    s('hW', 'Largeur de la tête', 'head-scale-horiz-decr', 'head-scale-horiz-incr'),
    s('hH', 'Hauteur de la tête', 'head-scale-vert-decr', 'head-scale-vert-incr'),
    s('hD', 'Profondeur du crâne', 'head-scale-depth-decr', 'head-scale-depth-incr'),
    s('fhH', 'Hauteur du front', 'forehead-scale-vert-decr', 'forehead-scale-vert-incr'),
    s('fhB', 'Front bombé', 'forehead-nubian-decr', 'forehead-nubian-incr'),
    s('fhT', 'Tempes', 'forehead-temple-decr', 'forehead-temple-incr'),
  ] },
  { id: 'yeux', label: 'Yeux & sourcils', tab: 'visage', sliders: [
    s('eyeS', 'Taille des yeux', '@eye-scale-decr', '@eye-scale-incr'),
    s('eyeX', 'Écartement', '@eye-trans-in', '@eye-trans-out'),
    s('eyeY', 'Hauteur', '@eye-trans-down', '@eye-trans-up'),
    s('eyeOpen', 'Ouverture', '@eye-height2-decr', '@eye-height2-incr'),
    s('eyeIn', 'Coin intérieur', '@eye-corner1-down', '@eye-corner1-up'),
    s('eyeOut', 'Coin extérieur', '@eye-corner2-down', '@eye-corner2-up'),
    s('eyeFold', 'Paupière', '@eye-eyefold-angle-down', '@eye-eyefold-angle-up'),
    s('eyeEpi', 'Pli de l\'œil', '@eye-epicanthus-out', '@eye-epicanthus-in'),
    s('eyeBag', 'Cernes', '@eye-bag-decr', '@eye-bag-incr'),
    s('browA', 'Inclinaison des sourcils', 'eyebrows-angle-down', 'eyebrows-angle-up'),
    s('browY', 'Hauteur des sourcils', 'eyebrows-trans-down', 'eyebrows-trans-up'),
    s('browZ', 'Arcade sourcilière', 'eyebrows-trans-backward', 'eyebrows-trans-forward'),
  ] },
  { id: 'nez', label: 'Nez', tab: 'visage', sliders: [
    s('noseW', 'Largeur', 'nose-scale-horiz-decr', 'nose-scale-horiz-incr'),
    s('noseH', 'Longueur', 'nose-scale-vert-decr', 'nose-scale-vert-incr'),
    s('noseD', 'Projection', 'nose-scale-depth-decr', 'nose-scale-depth-incr'),
    s('noseY', 'Hauteur', 'nose-trans-down', 'nose-trans-up'),
    s('noseHump', 'Bosse', 'nose-hump-decr', 'nose-hump-incr'),
    s('noseCurve', 'Courbure', 'nose-curve-concave', 'nose-curve-convex'),
    s('noseTip', 'Pointe (bas / haut)', 'nose-point-down', 'nose-point-up'),
    s('noseTipW', 'Largeur de la pointe', 'nose-point-width-decr', 'nose-point-width-incr'),
    s('noseBridge', 'Arête', 'nose-width2-decr', 'nose-width2-incr'),
    s('noseFlare', 'Narines', 'nose-flaring-decr', 'nose-flaring-incr'),
    s('noseVol', 'Volume', 'nose-volume-decr', 'nose-volume-incr'),
  ] },
  { id: 'bouche', label: 'Bouche', tab: 'visage', sliders: [
    s('mouthW', 'Largeur', 'mouth-scale-horiz-decr', 'mouth-scale-horiz-incr'),
    s('mouthY', 'Hauteur', 'mouth-trans-down', 'mouth-trans-up'),
    s('mouthD', 'Avancée', 'mouth-scale-depth-decr', 'mouth-scale-depth-incr'),
    s('lipUp', 'Lèvre supérieure', 'mouth-upperlip-volume-decr', 'mouth-upperlip-volume-incr'),
    s('lipLow', 'Lèvre inférieure', 'mouth-lowerlip-volume-decr', 'mouth-lowerlip-volume-incr'),
    s('lipUpH', 'Hauteur lèvre sup.', 'mouth-upperlip-height-decr', 'mouth-upperlip-height-incr'),
    s('lipLowH', 'Hauteur lèvre inf.', 'mouth-lowerlip-height-decr', 'mouth-lowerlip-height-incr'),
    s('cupid', 'Arc de Cupidon', 'mouth-cupidsbow-decr', 'mouth-cupidsbow-incr'),
    s('mouthA', 'Commissures', 'mouth-angles-down', 'mouth-angles-up'),
  ] },
  { id: 'machoire', label: 'Joues, mâchoire & menton', tab: 'visage', sliders: [
    s('cheekB', 'Pommettes', '@cheek-bones-decr', '@cheek-bones-incr'),
    s('cheekV', 'Volume des joues', '@cheek-volume-decr', '@cheek-volume-incr'),
    s('cheekI', 'Creux des joues', '@cheek-inner-decr', '@cheek-inner-incr'),
    s('jaw', 'Mâchoire', 'chin-bones-decr', 'chin-bones-incr'),
    s('jawDrop', 'Angle de la mâchoire', 'chin-jaw-drop-decr', 'chin-jaw-drop-incr'),
    s('chinW', 'Largeur du menton', 'chin-width-decr', 'chin-width-incr'),
    s('chinH', 'Hauteur du menton', 'chin-height-decr', 'chin-height-incr'),
    s('chinP', 'Menton avancé', 'chin-prominent-decr', 'chin-prominent-incr'),
    s('chinC', 'Fossette', 'chin-cleft-decr', 'chin-cleft-incr'),
  ] },
  { id: 'oreilles', label: 'Oreilles', tab: 'visage', sliders: [
    s('earS', 'Taille', '@ear-scale-decr', '@ear-scale-incr'),
    s('earW', 'Décollement', '@ear-wing-decr', '@ear-wing-incr'),
    s('earL', 'Lobe', '@ear-lobe-decr', '@ear-lobe-incr'),
    s('earP', 'Oreilles pointues', null, '@ear-shape-pointed'),
  ] },
];

export const SLIDERS = MORPH_GROUPS.flatMap((g) => g.sliders.map((x) => ({ ...x, group: g.id, sex: g.sex })));
const BY_ID = Object.fromEntries(SLIDERS.map((x) => [x.id, x]));

/** Noms de toutes les formes nécessaires (utilisé par l'outil de fabrication). */
export function targetNames() {
  const out = new Set();
  for (const x of SLIDERS) for (const t of [x.neg, x.pos]) {
    if (!t) continue;
    if (t.startsWith('$:')) { out.add('f:' + t.slice(2)); out.add('m:' + t.slice(2)); } else out.add(t);
  }
  return [...out];
}

/** Nettoie un jeu de réglages venu d'une sauvegarde : valeurs inconnues ignorées, bornes respectées, zéros omis. */
export function normalizeMorphs(m) {
  const out = {};
  if (m && typeof m === 'object') for (const k in m) {
    const d = BY_ID[k], v = +m[k];
    if (d && Number.isFinite(v) && v !== 0) out[k] = Math.round(Math.min(d.max, Math.max(d.min, v)) * 100) / 100;
  }
  return out;
}

/** Réglages → liste [nom de forme, poids] pour un sexe donné. */
export function morphWeights(morphs, sex) {
  const out = [];
  for (const k in morphs) {
    const d = BY_ID[k], v = morphs[k];
    if (!d || !v || (d.sex && d.sex !== sex)) continue;
    const t = v < 0 ? d.neg : d.pos; if (!t) continue;
    out.push([t.startsWith('$:') ? sex + ':' + t.slice(2) : t, Math.abs(v)]);
  }
  return out;
}

/** Morphologie aléatoire mais plausible pour un passant (tirage reproductible). */
export function randomMorphs(r, sex) {
  const g = (a) => Math.round((r() + r() + r() - 1.5) / 1.5 * a * 100) / 100, m = {};
  m.weight = g(0.45); m.muscle = g(0.4); m.stature = g(0.5);
  const o = r(); m[o < 0.34 ? 'raceA' : o < 0.67 ? 'raceS' : 'raceC'] = Math.round((0.5 + r() * 0.5) * 100) / 100;
  for (const k of ['hOval', 'hRound', 'hSquare', 'hTri', 'hInv', 'hDiam']) if (r() < 0.3) m[k] = Math.round(r() * 70) / 100;
  for (const k of ['shoulders', 'waist', 'hipsW', 'thighs', 'noseW', 'noseH', 'noseHump', 'noseTip', 'mouthW', 'lipUp', 'lipLow', 'eyeS', 'eyeX', 'eyeOut',
    'browY', 'cheekB', 'jaw', 'chinW', 'chinH', 'chinP', 'earW', 'hFat', 'fhH']) m[k] = g(0.6);
  if (sex === 'f') { m.bust = g(0.5); m.glutes = g(0.4); }
  return normalizeMorphs(m);
}
