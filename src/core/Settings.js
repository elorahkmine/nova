// Réglages joueur + profils graphiques. Persistés dans localStorage (petits, synchrones).
export const VERSION = '0.7.0-A';

// cheap : matériaux simplifiés ; lights : lampadaires éclairants ; npcs : passants simulés.
export const PROFILES = {
  performance: { label: 'Performance', pixelRatio: 1, shadows: false, shadowSize: 0, rain: 1200, far: 280, fog: 0.011, antialias: false, lights: 2, npcs: 8, cheap: true, bloom: false },
  balanced:    { label: 'Équilibré',   pixelRatio: 1.5, shadows: true, shadowSize: 1024, rain: 3500, far: 340, fog: 0.009, antialias: false, lights: 5, npcs: 14, cheap: false, bloom: true },
  max:         { label: 'Maximum',     pixelRatio: 2, shadows: true, shadowSize: 2048, rain: 8000, far: 420, fog: 0.0075, antialias: true, lights: 9, npcs: 20, cheap: false, bloom: true },
};

const KEY = 'nova.settings';
const DEFAULTS = { profile: 'auto', sensitivity: 1, camDistance: 3.6, invertY: false, showFps: false, autoResolved: null,
  volMaster: 0.8, volAmbience: 0.8, volEffects: 0.8, volMusic: 0.7,
  // confort visuel : 0 = effet coupé. Valeurs par défaut volontairement douces (pas d'éblouissement).
  bloom: 0.5, glow: 0.8, exposure: 1, reflections: 0.7, shadowQ: 'auto', texQ: 'auto' };
export const FX_DEFAULTS = { bloom: 0.5, glow: 0.8, exposure: 1, reflections: 0.7 };
export const FX_COMFORT = { bloom: 0, glow: 0.55, exposure: 0.9, reflections: 0.35 };
const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);

export class Settings {
  constructor() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { saved = {}; }
    Object.assign(this, DEFAULTS, saved);
    this.bloom = num(this.bloom, 0, 1, 0.5); this.glow = num(this.glow, 0.3, 1.2, 0.8); this.exposure = num(this.exposure, 0.6, 1.4, 1); this.reflections = num(this.reflections, 0, 1.3, 0.7);
    if (!['auto', 'off', 'low', 'high'].includes(this.shadowQ)) this.shadowQ = 'auto';
    if (!['auto', 'low', 'high'].includes(this.texQ)) this.texQ = 'auto';
  }
  save() {
    const out = {};
    for (const k of Object.keys(DEFAULTS)) out[k] = this[k];
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* stockage plein ou privé : on continue */ }
  }
  /** Profil effectif : le choix manuel, sinon le résultat de l'auto-détection, sinon une estimation matérielle. */
  resolvedProfile() {
    if (this.profile !== 'auto') return this.profile;
    return this.autoResolved || guessProfile();
  }
  /** Profil effectif, corrigé par les réglages indépendants (ombres, qualité des textures). */
  effective() {
    const p = { ...PROFILES[this.resolvedProfile()] };
    if (this.shadowQ === 'off') { p.shadows = false; p.shadowSize = 0; }
    else if (this.shadowQ !== 'auto') { p.shadows = true; p.shadowSize = this.shadowQ === 'high' ? 2048 : 1024; }
    p.aniso = this.texQ === 'low' ? 1 : this.texQ === 'high' ? 8 : p.cheap ? 2 : 4;
    return p;
  }
}

export function guessProfile() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (coarse && (cores <= 4 || mem <= 3)) return 'performance';
  if (coarse) return 'balanced';
  return cores >= 8 ? 'max' : 'balanced';
}
