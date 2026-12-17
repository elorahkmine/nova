// Boucle de jeu : pas de temps borné (évite les sauts après une mise en arrière-plan) + mesure FPS.
export class Loop {
  constructor(update) {
    this.update = update;
    this.last = 0;
    this.fps = 60;
    this._frames = 0; this._acc = 0;
    this.onFps = null;
    this._tick = this._tick.bind(this);
  }
  start() { this.last = performance.now(); requestAnimationFrame(this._tick); }
  _tick(now) {
    requestAnimationFrame(this._tick);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.1) dt = 0.1;
    this._frames++; this._acc += dt;
    if (this._acc >= 0.5) {
      this.fps = this._frames / this._acc;
      this._frames = 0; this._acc = 0;
      if (this.onFps) this.onFps(this.fps);
    }
    this.update(dt, now / 1000);
  }
}
