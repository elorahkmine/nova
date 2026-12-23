// Ambiance sonore entièrement synthétisée (Web Audio) : aucun fichier à télécharger.
// Trois bus à volume indépendant : ambiance (pluie, rumeur de la ville), effets (pas, saut,
// porte, moteur) et musique (boucle générative du bar, spatialisée par la distance).
// Le contexte audio ne démarre qu'au premier geste du joueur (règle des navigateurs).
export class AudioManager {
  constructor(settings) {
    this.settings = settings; this.ctx = null; this.started = false;
    const start = () => this.start();
    for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, start, { once: false, passive: true });
    this._start = start;
    document.addEventListener('visibilitychange', () => { if (this.ctx) document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
  }

  start() {
    if (this.started) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { return; }
    this.started = true;
    const c = this.ctx, g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.master = g(1, c.destination);
    this.bus = { ambience: g(1, this.master), effects: g(1, this.master), music: g(1, this.master) };
    this.applyVolumes();
    // bruit blanc et bruit brun partagés
    const len = c.sampleRate * 2, white = c.createBuffer(1, len, c.sampleRate), brown = c.createBuffer(1, len, c.sampleRate);
    const w = white.getChannelData(0), b = brown.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { w[i] = Math.random() * 2 - 1; last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5; }
    this.white = white;
    const loop = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    // pluie : bruit filtré, assourdi à l'intérieur
    this.rainLow = c.createBiquadFilter(); this.rainLow.type = 'lowpass'; this.rainLow.frequency.value = 9000;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    this.rainGain = g(0, this.bus.ambience);
    loop(white).connect(hp); hp.connect(this.rainLow); this.rainLow.connect(this.rainGain);
    // rumeur urbaine : grave continu + deux bourdons désaccordés
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170;
    this.cityGain = g(0, this.bus.ambience);
    loop(brown).connect(lp); lp.connect(this.cityGain);
    for (const f of [54.5, 82]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g(0.05, this.cityGain)); o.start(); }
    // moteur
    this.engine = c.createOscillator(); this.engine.type = 'sawtooth'; this.engine.frequency.value = 45;
    this.engineFilter = c.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 300;
    this.engineGain = g(0, this.bus.effects);
    this.engine.connect(this.engineFilter); this.engineFilter.connect(this.engineGain); this.engine.start();
    // musique du bar
    this.musicFilter = c.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 400;
    this.musicGain = g(0, this.bus.music); this.musicFilter.connect(this.musicGain);
    this.nextBeat = c.currentTime + 0.1; this.beat = 0;
    // thème du monde (écran-titre, Val d'Aurore) : harpe et nappes, entièrement synthétisées
    this.themeGain = g(0, this.bus.music); this.themeNext = c.currentTime + 0.2; this.themeBeat = 0;
  }

  applyVolumes() {
    if (!this.started) return;
    const s = this.settings;
    this.master.gain.value = s.volMaster; this.bus.ambience.gain.value = s.volAmbience;
    this.bus.effects.gain.value = s.volEffects; this.bus.music.gain.value = s.volMusic;
  }

  // ---------- effets ponctuels ----------
  burst(freq, q, dur, vol, type = 'bandpass') {
    if (!this.started) return;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.white; s.loopStart = Math.random(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.bus.effects); s.start(t, Math.random() * 1.5, dur + 0.05);
    return f;
  }
  tone(f0, f1, dur, vol, type = 'sine', dest = null) {
    if (!this.started) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || this.bus.effects); o.start(t); o.stop(t + dur + 0.05);
  }
  step(indoor, run) { this.burst(indoor ? 420 : 900 + Math.random() * 500, 1.2, 0.07, run ? 0.2 : 0.12); if (!indoor) this.burst(3800, 0.7, 0.05, 0.04); }
  jump() { this.tone(160, 260, 0.12, 0.08, 'triangle'); }
  land() { this.tone(110, 42, 0.16, 0.3); this.burst(500, 0.8, 0.1, 0.15); }
  door() { const f = this.burst(500, 3, 0.55, 0.16); if (f) f.frequency.exponentialRampToValueAtTime(2600, this.ctx.currentTime + 0.5); }
  click() { this.tone(880, 660, 0.05, 0.08, 'square'); }
  carDoor() { this.tone(90, 50, 0.12, 0.3); this.burst(1400, 2, 0.06, 0.1); }
  bump() { this.tone(70, 35, 0.2, 0.4); this.burst(300, 0.7, 0.15, 0.25); }

  /** state : { rain 0..1, indoor 0..1 (à l'abri : bar ou logement), inBar 0..1, barDist (m), doorOpen 0..1, driving, speed (m/s), night 0..1 } */
  update(dt, state) {
    if (!this.started || this.ctx.state !== 'running') return;
    const c = this.ctx, t = c.currentTime, set = (param, v, k = 0.15) => param.setTargetAtTime(v, t, k);
    const cabin = state.driving ? 0.5 : 0, muffle = Math.max(state.indoor, cabin);
    set(this.rainGain.gain, state.rain * (0.24 - 0.17 * muffle));
    set(this.rainLow.frequency, 9000 - 8200 * muffle);
    set(this.cityGain.gain, state.realm ? 0 : 0.5 * (1 - 0.6 * state.indoor));
    const th = state.theme === 'title' ? 0.55 : state.theme === 'realm' ? 0.2 : 0; set(this.themeGain.gain, th, 0.6); if (th > 0) this.fantasy(state.theme === 'title'); else this.themeNext = Math.max(this.themeNext, t + 0.05);
    const sp = Math.abs(state.speed || 0);
    set(this.engineGain.gain, state.driving ? 0.07 + Math.min(0.09, sp * 0.006) : 0, 0.1);
    set(this.engine.frequency, 42 + sp * 5.2, 0.08); set(this.engineFilter.frequency, 260 + sp * 55, 0.1);
    // musique : pleine à l'intérieur, étouffée derrière la vitrine, plus nette porte ouverte
    const near = Math.max(0, 1 - state.barDist / 26);
    const inBar = (state.inBar ?? state.indoor) > 0.5;
    set(this.musicGain.gain, inBar ? 0.5 : near * near * (0.1 + 0.14 * state.doorOpen), 0.25);
    set(this.musicFilter.frequency, inBar ? 9000 : 260 + 1400 * state.doorOpen, 0.25);
    if (near > 0 || inBar) this.sequence(); else this.nextBeat = Math.max(this.nextBeat, t + 0.05);
  }

  /** Thème du monde : ré mineur, 66 à la noire ; harpe en arpèges, nappe de cordes, basse tenue, cloche sur l'écran-titre. */
  fantasy(full) {
    const c = this.ctx, spb = 60 / 66 / 2, hz = (m) => 440 * Math.pow(2, (m - 69) / 12), out = this.themeGain;
    const CH = [[50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67]], MEL = [74, 72, 69, 72, 77, 76, 72, 69, 70, 69, 65, 69, 72, 74, 76, 72];
    while (this.themeNext < c.currentTime + 0.3) {
      const t = this.themeNext, i = this.themeBeat, bar = Math.floor(i / 8) % 4, ch = CH[bar];
      const note = (freq, type, att, dur, vol, cutoff) => { const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cutoff;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05); };
      if (i % 8 === 0) { note(hz(ch[0] - 12), 'sine', 0.4, spb * 8.2, 0.34, 400); for (const k of [1, 2, 3]) note(hz(ch[k]) * (1 + (k - 2) * 0.002), 'sawtooth', 1.2, spb * 8.4, 0.045, 900); }
      note(hz(ch[[1, 2, 3, 4, 3, 2, 4, 3][i % 8]] + 12), 'triangle', 0.008, spb * 2.6, 0.11, 2600);
      if (full && i % 4 === 0 && Math.floor(i / 32) % 2 === 1) note(hz(MEL[Math.floor(i / 4) % 16]), 'sine', 0.05, spb * 4.5, 0.12, 3000);
      if (full && i % 32 === 0) { note(hz(86), 'sine', 0.005, 3.2, 0.05, 6000); note(hz(98), 'sine', 0.005, 2.4, 0.02, 7000); }
      this.themeNext += spb; this.themeBeat++;
    }
  }

  /** Boucle générative du bar : 96 BPM, basse, nappe, charleston et arpège en la mineur. */
  sequence() {
    const c = this.ctx, spb = 60 / 96 / 2;                          // croches
    const BASS = [45, 45, 48, 43], ARP = [69, 72, 76, 79, 76, 72, 81, 76];
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    while (this.nextBeat < c.currentTime + 0.25) {
      const t = this.nextBeat, i = this.beat, bar = Math.floor(i / 8) % 4, out = this.musicFilter;
      const note = (freq, type, dur, vol, cutoff) => {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
        o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cutoff;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
      };
      if (i % 2 === 0) note(hz(BASS[bar] - 12), 'sawtooth', spb * 1.8, 0.3, 380);
      if (i % 8 === 0) for (const k of [0, 3, 7]) note(hz(BASS[bar] + 12 + k), 'triangle', spb * 7.5, 0.07, 1800);
      note(hz(ARP[(i + bar * 3) % 8] + (bar === 3 ? -2 : 0)), 'square', spb * 0.9, 0.035, 2400);
      if (i % 2 === 1) { const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = this.white; f.type = 'highpass'; f.frequency.value = 7000;
        g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random(), 0.08); }
      if (i % 4 === 0) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
        g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.2); }
      this.nextBeat += spb; this.beat++;
    }
  }
}
