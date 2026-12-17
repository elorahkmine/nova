// Réglages joueur + profils graphiques. Persistés dans localStorage (petits, synchrones).
export const VERSION = '0.3.0-dev';

// cheap : matériaux simplifiés ; lights : lampadaires éclairants ; npcs : passants simulés.
export const PROFILES = {
  performance: { label: 'Performance', pixelRatio: 1, shadows: false, shadowSize: 0, rain: 1200, far: 280, fog: 0.011, antialias: false, lights: 2, npcs: 8, cheap: true, bloom: false },
  balanced:    { label: 'Équilibré',   pixelRatio: 1.5, shadows: true, shadowSize: 1024, rain: 3500, far: 340, fog: 0.009, antialias: false, lights: 5, npcs: 14, cheap: false, bloom: true },
  max:         { label: 'Maximum',     pixelRatio: 2, shadows: true, shadowSize: 2048, rain: 8000, far: 420, fog: 0.0075, antialias: true, lights: 9, npcs: 20, cheap: false, bloom: true },
};

const KEY = 'nova.settings';
const DEFAULTS = { profile: 'auto', sensitivity: 1, camDistance: 3.6, invertY: false, showFps: false, autoResolved: null,
  volMaster: 0.8, volAmbience: 0.8, volEffects: 0.8, volMusic: 0.7 };

export class Settings {
  constructor() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { saved = {}; }
    Object.assign(this, DEFAULTS, saved);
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
}

export function guessProfile() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (coarse && (cores <= 4 || mem <= 3)) return 'performance';
  if (coarse) return 'balanced';
  return cores >= 8 ? 'max' : 'balanced';
}
