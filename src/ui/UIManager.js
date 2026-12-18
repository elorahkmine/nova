import { PROFILES, VERSION, FX_DEFAULTS, FX_COMFORT } from '../core/Settings.js';

// Interface : écran de chargement, HUD, panneau de paramètres, messages d'erreur.
const $ = (id) => document.getElementById(id);
const FX = [['set-bloom', 'bloom', 'out-bloom'], ['set-glow', 'glow', 'out-glow'], ['set-exposure', 'exposure', 'out-exposure'], ['set-refl', 'reflections', 'out-refl']];
const VOLUMES = [['set-vol-master', 'volMaster'], ['set-vol-ambience', 'volAmbience'], ['set-vol-effects', 'volEffects'], ['set-vol-music', 'volMusic']];

export class UIManager {
  constructor(settings, bus) {
    this.settings = settings; this.bus = bus;
    $('ver').textContent = VERSION;
    this.bindSettings();
    $('btn-fullscreen').addEventListener('click', () => this.fullscreen());
  }

  progress(v, text) { $('loadbar').style.width = Math.round(v * 100) + '%'; if (text) $('loadtext').textContent = text; }

  ready() {
    $('loading').hidden = true; $('hud').hidden = false;
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.hint(coarse ? 'Gauche : se déplacer · Droite : regarder'
      : 'ZQSD / WASD : bouger · Souris : regarder · Espace : sauter · Maj : courir · C : s\'accroupir · V : caméra · E : agir', 9000);
  }

  hint(text, ms = 4000) {
    const h = $('hint'); h.textContent = text;
    clearTimeout(this._hint); this._hint = setTimeout(() => { h.textContent = ''; }, ms);
  }

  /** Bouton d'action contextuel : libellé ou null pour le masquer. */
  action(label) {
    if (label === this._act) return; this._act = label;
    const b = $('btn-act'); b.hidden = !label;
    if (label) b.textContent = matchMedia('(pointer: coarse)').matches ? label : label + '  [E]';
  }
  speed(kmh) { const e = $('speed'); e.hidden = kmh === null; if (kmh !== null) e.textContent = Math.round(kmh) + ' km/h'; }

  fps(v) { $('fps').textContent = this.settings.showFps ? Math.round(v) + ' FPS' : ''; }
  clock(text) { $('clock').textContent = text; }

  error(message) { const e = $('error'); e.hidden = false; e.textContent = 'NOVA n\'a pas pu démarrer.\n\n' + message; $('loading').hidden = true; }

  async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else { await document.documentElement.requestFullscreen(); await screen.orientation?.lock?.('landscape').catch(() => {}); }
    } catch { this.hint('Plein écran indisponible : installe NOVA sur l\'écran d\'accueil'); }
  }

  bindSettings() {
    const s = this.settings, panel = $('settings');
    const sync = () => {
      $('set-profile').value = s.profile; $('set-sens').value = s.sensitivity; $('set-dist').value = s.camDistance;
      $('set-invert').checked = s.invertY; $('set-fps').checked = s.showFps;
      for (const [id, key] of VOLUMES) $(id).value = s[key];
      for (const [id, key, out] of FX) { $(id).value = s[key]; $(out).textContent = s[key] <= 0.001 ? 'coupé' : Math.round(s[key] * 100) + ' %'; }
      $('set-shadows').value = s.shadowQ; $('set-tex').value = s.texQ;
      $('fx-note').textContent = PROFILES[s.resolvedProfile()].bloom ? 'Ombres et textures : appliquées après un court rechargement.'
        : 'Profil Performance : le halo est déjà désactivé. Ombres et textures : appliquées après un court rechargement.';
      $('profile-note').textContent = 'Profil actif : ' + PROFILES[s.resolvedProfile()].label;
    };
    const open = (on) => { panel.hidden = !on; if (on) sync(); this.bus.emit('ui:menu', on); };
    $('btn-settings').addEventListener('click', () => open(panel.hidden));
    $('set-close').addEventListener('click', () => open(false));
    $('set-sens').addEventListener('input', (e) => { s.sensitivity = +e.target.value; s.save(); });
    $('set-dist').addEventListener('input', (e) => { s.camDistance = +e.target.value; s.save(); });
    $('set-invert').addEventListener('change', (e) => { s.invertY = e.target.checked; s.save(); });
    $('set-fps').addEventListener('change', (e) => { s.showFps = e.target.checked; s.save(); if (!s.showFps) $('fps').textContent = ''; });
    for (const [id, key] of VOLUMES) $(id).addEventListener('input', (e) => { s[key] = +e.target.value; s.save(); this.bus.emit('settings:volume'); });
    $('set-profile').addEventListener('change', (e) => {
      s.profile = e.target.value; s.autoResolved = null; s.save();
      this.bus.emit('settings:profile'); // rechargement propre après sauvegarde de la partie
    });
    $('set-reset').addEventListener('click', () => { this.bus.emit('player:respawn'); open(false); });
    $('set-home').addEventListener('click', () => { this.bus.emit('player:home'); open(false); });
    for (const [id, key] of FX) $(id).addEventListener('input', (e) => { s[key] = +e.target.value; s.save(); sync(); this.bus.emit('settings:fx'); });
    const preset = (p) => { Object.assign(s, p); s.save(); sync(); this.bus.emit('settings:fx'); };
    $('fx-comfort').addEventListener('click', () => preset(FX_COMFORT));
    $('fx-default').addEventListener('click', () => preset(FX_DEFAULTS));
    $('set-shadows').addEventListener('change', (e) => { s.shadowQ = e.target.value; s.save(); this.bus.emit('settings:profile'); });
    $('set-tex').addEventListener('change', (e) => { s.texQ = e.target.value; s.save(); this.bus.emit('settings:profile'); });
  }
}
