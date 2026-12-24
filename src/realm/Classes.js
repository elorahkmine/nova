// NOVA EHK — classes de départ du héros. Chaque classe a ses statistiques, sa portée, son arme, ses noms de compétences.
// Les classes sont appelées à évoluer et à se combiner plus tard : tout passe par cette table.
const L = (light, heavy, dodge, parry, wave, heal) => ({ light, heavy, dodge, parry, wave, heal });
export const CLASSES = [
  { id: 'guerrier', name: 'Guerrier', role: 'Mêlée · robuste', weapon: 'epee', color: '#c8a050', hp: 1.15, dmg: 1, range: 0, tempo: 1, heal: 0.35,
    desc: 'Combattant de première ligne. Il encaisse, tient la mêlée et brise la garde adverse à l\'épée.',
    labels: L('Frappe', 'Fendoir', 'Roulade', 'Garde', 'Tourbillon', 'Souffle'),
    skills: ['Frappe : enchaînement de trois coups d\'épée', 'Fendoir : coup lourd qui déséquilibre', 'Tourbillon : frappe tous les ennemis proches', 'Souffle : récupère 35 % de sa vie'],
    kit: { armure: 'acier', cape: 'rouge', coiffe: '' }, tenue: 'voyageur' },
  { id: 'mage', name: 'Mage', role: 'Distance · puissance', weapon: 'baton', color: '#9a7aff', bolt: 0xb090ff, hp: 0.85, dmg: 1.18, range: 5.5, tempo: 1.1, heal: 0.35,
    desc: 'Maître des arcanes. Fragile mais redoutable : ses traits frappent à distance, avant que l\'ennemi n\'arrive.',
    labels: L('Trait', 'Déflagration', 'Transfert', 'Bouclier', 'Nova', 'Régénération'),
    skills: ['Trait : projectile d\'arcane à distance', 'Déflagration : décharge lourde', 'Nova : onde qui repousse les ennemis proches', 'Régénération : récupère 35 % de sa vie'],
    kit: { armure: 'arcane', cape: 'nuit', coiffe: 'diademe' }, tenue: 'erudit' },
  { id: 'assassin', name: 'Assassin', role: 'Mêlée · vitesse', weapon: 'dagues', color: '#b04a6a', hp: 0.9, dmg: 1.05, range: 0, tempo: 0.72, heal: 0.3,
    desc: 'Tueur de l\'ombre. Ses dagues frappent bien plus vite que toute autre arme ; il esquive plutôt qu\'il n\'encaisse.',
    labels: L('Entaille', 'Estocade', 'Pas d\'ombre', 'Feinte', 'Danse des lames', 'Second souffle'),
    skills: ['Entaille : coups de dague très rapides', 'Estocade : coup perforant', 'Danse des lames : tranche tout autour de lui', 'Second souffle : récupère 30 % de sa vie'],
    kit: { armure: 'cuir', cape: 'noir', coiffe: 'bandeau' }, tenue: 'ombre' },
  { id: 'archer', name: 'Archer', role: 'Distance · précision', weapon: 'arc', color: '#5aa860', bolt: 0xe8d8a0, hp: 0.95, dmg: 1.02, range: 7.5, tempo: 1, heal: 0.35,
    desc: 'Tireur des lisières. La plus longue portée du jeu : il use l\'ennemi avant le contact et se replie.',
    labels: L('Tir', 'Tir puissant', 'Bond', 'Parade', 'Pluie de flèches', 'Onguent'),
    skills: ['Tir : flèche à longue portée', 'Tir puissant : flèche lourde qui déséquilibre', 'Pluie de flèches : touche les ennemis proches', 'Onguent : récupère 35 % de sa vie'],
    kit: { armure: 'cuir', cape: 'foret', coiffe: '' }, tenue: 'rodeur' },
  { id: 'paladin', name: 'Paladin', role: 'Mêlée · soutien', weapon: 'masse', color: '#e8d890', hp: 1.3, dmg: 0.9, range: 0, tempo: 1.05, heal: 0.5,
    desc: 'Chevalier de la lumière. Le plus résistant ; son soin rend la moitié de sa vie, mais il frappe moins fort.',
    labels: L('Coup de masse', 'Jugement', 'Charge', 'Rempart', 'Consécration', 'Imposition'),
    skills: ['Coup de masse : frappe à la masse d\'armes', 'Jugement : coup lourd sacré', 'Consécration : onde de lumière autour de lui', 'Imposition : récupère 50 % de sa vie'],
    kit: { armure: 'or', cape: 'blanc', coiffe: '' }, tenue: 'ecuyer' },
  { id: 'polyvalent', name: 'Polyvalent', role: 'Mêlée et distance', weapon: 'epee', color: '#4ac8c0', bolt: 0x80f0e8, hp: 1, dmg: 1, range: 3, tempo: 0.95, heal: 0.4,
    desc: 'Touche-à-tout. Lame en main et arcanes au bout des doigts : aucune faiblesse marquée, aucune spécialité. Ses coups portent à mi-distance.',
    labels: L('Lame d\'arcane', 'Rupture', 'Esquive', 'Garde', 'Onde', 'Récupération'),
    skills: ['Lame d\'arcane : frappe qui porte à mi-distance', 'Rupture : coup lourd qui déséquilibre', 'Onde : repousse les ennemis proches', 'Récupération : récupère 40 % de sa vie'],
    kit: { armure: 'cuir', cape: 'nuit', coiffe: 'bandeau' }, tenue: 'voyageur' },
];
export const classOf = (id) => CLASSES.find((c) => c.id === id) || CLASSES[0];

const P = (cut, mat, color) => ({ cut, mat, color });
/** Vêtements de départ : pièces près du corps du système d'apparence, en matières et teintes médiévales. */
export const TENUES = [
  { id: 'voyageur', label: 'Voyageur', parts: { top: P('manches', 'coton', '#7a5a3a'), bottom: P('pantalon', 'cuir', '#3a2c22'), shoes: P('bottes', 'cuir', '#2a1c14'), gloves: P('courts', 'cuir', '#3a2a1c'), legs: P('aucun', 'resille', '#101014') } },
  { id: 'erudit', label: 'Érudit', parts: { top: P('manches', 'satin', '#3a3f8c'), bottom: P('pantalon', 'coton', '#22243a'), shoes: P('bottes', 'cuir', '#1c1a2a'), gloves: P('aucun', 'cuir', '#101014'), legs: P('aucun', 'resille', '#101014') } },
  { id: 'ombre', label: 'Ombre', parts: { top: P('manches', 'cuir', '#1c1c24'), bottom: P('pantalon', 'cuir', '#141418'), shoes: P('bottes', 'cuir', '#0c0c10'), gloves: P('longs', 'cuir', '#1c1c24'), legs: P('aucun', 'resille', '#101014') } },
  { id: 'rodeur', label: 'Rôdeur', parts: { top: P('manches', 'coton', '#3a5a34'), bottom: P('pantalon', 'cuir', '#4a3a26'), shoes: P('bottes', 'cuir', '#30241a'), gloves: P('courts', 'cuir', '#4a3a26'), legs: P('aucun', 'resille', '#101014') } },
  { id: 'ecuyer', label: 'Écuyer', parts: { top: P('manches', 'coton', '#d8d0c0'), bottom: P('pantalon', 'coton', '#5a5a66'), shoes: P('bottes', 'cuir', '#3a2c22'), gloves: P('courts', 'cuir', '#6a5a44'), legs: P('aucun', 'resille', '#101014') } },
  { id: 'paysan', label: 'Tunique simple', parts: { top: P('tshirt', 'coton', '#9a8a6a'), bottom: P('pantalon', 'coton', '#5a4a3a'), shoes: P('baskets', 'cuir', '#3a2c22'), gloves: P('aucun', 'cuir', '#101014'), legs: P('aucun', 'resille', '#101014') } },
];
export const TEINTES = ['#7a5a3a', '#3a2c22', '#d8d0c0', '#5a5a66', '#1c1c24', '#7a1420', '#3a3f8c', '#3a5a34', '#6a3a7a', '#b08a3a'];
export const ARMURES = [{ id: '', label: 'Aucune' }, { id: 'cuir', label: 'Cuir clouté' }, { id: 'acier', label: 'Plates d\'acier' }, { id: 'or', label: 'Plates dorées' }, { id: 'ebene', label: 'Plates d\'ébène' }, { id: 'arcane', label: 'Mantelet arcanique' }];
export const CAPES = [{ id: '', label: 'Aucune', c: null }, { id: 'rouge', label: 'Rouge', c: 0x8a1c24 }, { id: 'nuit', label: 'Bleu nuit', c: 0x1c2450 }, { id: 'noir', label: 'Noire', c: 0x141418 }, { id: 'foret', label: 'Vert forêt', c: 0x24442a }, { id: 'blanc', label: 'Blanche', c: 0xd8d4c8 }, { id: 'pourpre', label: 'Pourpre', c: 0x4a2466 }];
export const COIFFES = [{ id: '', label: 'Aucune' }, { id: 'diademe', label: 'Diadème' }, { id: 'bandeau', label: 'Bandeau' }, { id: 'couronne', label: 'Cercle de fer' }];
export const CHEVEUX = ['#141018', '#2a1c14', '#5a3420', '#9a6a3a', '#d8b878', '#e8e8f0', '#9a2a20', '#6a8aff', '#8a6ad8', '#3a8a7a'];
export const YEUX = ['#5a3a22', '#2e1d12', '#8a6a3a', '#4a7a4a', '#3a6a9a', '#7a8a96', '#7a4aff', '#c8a030', '#b03040'];
/** Visages prêts à l'emploi (réglages des curseurs du visage). */
export const VISAGES = [
  { label: 'Noble', m: { hOval: 0.6, cheekB: 0.3, jaw: 0.2, noseBridge: 0.3 } },
  { label: 'Rude', m: { hSquare: 0.8, jaw: 0.8, browZ: 0.7, noseW: 0.4, chinW: 0.5, cheekI: 0.3 } },
  { label: 'Fin', m: { hInv: 0.7, chinH: 0.3, cheekB: 0.5, noseW: -0.4, eyeS: 0.3, jaw: -0.3 } },
  { label: 'Sévère', m: { hRect: 0.7, browA: -0.6, browY: -0.4, cheekI: 0.6, mouthA: -0.4, noseHump: 0.4 } },
  { label: 'Juvénile', m: { hRound: 0.6, cheekV: 0.4, eyeS: 0.4, eyeOpen: 0.3, noseH: -0.3, jaw: -0.4 } },
  { label: 'Vétéran', m: { hDiam: 0.6, eyeBag: 0.7, browZ: 0.5, jaw: 0.5, chinP: 0.4, noseHump: 0.6, cheekI: 0.4 } },
];
export const FACE_KEYS = ['raceA', 'raceS', 'raceC', 'hOval', 'hRound', 'hSquare', 'hRect', 'hTri', 'hInv', 'hDiam', 'hFat', 'eyeS', 'eyeOpen', 'eyeBag', 'browA', 'browY', 'browZ', 'noseW', 'noseH', 'noseHump', 'noseBridge', 'mouthA', 'cheekB', 'cheekV', 'cheekI', 'jaw', 'chinW', 'chinH', 'chinP'];
export const normalizeKit = (k) => ({ ...(/^#[0-9a-f]{6}$/i.test(k?.tunique || '') ? { tunique: k.tunique } : {}), armure: ARMURES.some((a) => a.id === k?.armure) ? k.armure : '', cape: CAPES.some((a) => a.id === k?.cape) ? k.cape : '', coiffe: COIFFES.some((a) => a.id === k?.coiffe) ? k.coiffe : '' });
/** Une armure se porte par-dessus la tunique : elle habille le torse et les avant-bras (cuirasse ajustée), les épaulières et la ceinture sont posées en volume. */
export const ARMOR_PARTS = {
  cuir: { top: P('manches', 'cuir', '#4a3220'), gloves: P('longs', 'cuir', '#2a1c14') },
  acier: { top: P('tshirt', 'chrome', '#aeb6c2'), gloves: P('longs', 'cuir', '#3a3c44') },
  or: { top: P('tshirt', 'chrome', '#d8c890'), gloves: P('longs', 'cuir', '#6a5a3a') },
  ebene: { top: P('tshirt', 'chrome', '#2c2e38'), gloves: P('longs', 'cuir', '#141418') },
  arcane: { top: P('manches', 'satin', '#3a3080'), gloves: P('courts', 'satin', '#2a2460') },
};
