// Réglages joueur + profils graphiques. Persistés dans localStorage (petits, synchrones).
export const VERSION = '0.1.0';

export const PROFILES = {
  performance: { label: 'Performance', pixelRatio: 1, shadows: false, shadowSize: 0, rain: 1200, far: 150, fog: 0.022, antialias: false, lights: 4 },
  balanced:    { label: 'Équilibré',   pixelRatio: 1.5, shadows: true, shadowSize: 1024, rain: 3500, far: 220, fog: 0.016, antialias: false, lights: 8 },
  max:         { label: 'Maximum',     pixelRatio: 2, shadows: true, shadowSize: 2048, rain: 8000, far: 320, fog: 0.012, antialias: true, lights: 14 },
};

const KEY = 'nova.settings';
const DEFAULTS = { profile: 'auto', sensitivity: 1, camDistance: 3.6, invertY: false, showFps: false, autoResolved: null };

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
