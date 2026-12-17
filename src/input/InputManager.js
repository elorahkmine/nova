// Entrées unifiées : clavier + souris (verrouillage du pointeur) et tactile multi-doigts
// (joystick dynamique à gauche, regard à droite, boutons d'action).
// Les autres modules ne lisent que : move {x,y}, run, consumeLook(), consumeJump(),
// consumeCrouch(), et les callbacks onCamToggle / onZoom.
const JOY_RADIUS = 50;

export class InputManager {
  constructor() {
    this.enabled = true;
    this.move = { x: 0, y: 0 };
    this.run = false;
    this.keys = new Set();
    this.joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
    this.lookId = null; this.lx = 0; this.ly = 0;
    this.look = { dx: 0, dy: 0 };
    this.jumpQueued = false; this.crouchQueued = false; this.actQueued = false;
    this.runToggle = false;
    this.onCamToggle = () => {}; this.onZoom = () => {};

    const $ = (id) => document.getElementById(id);
    this.el = { joyZone: $('joy-zone'), base: $('joy-base'), knob: $('joy-knob'), lookZone: $('look-zone'),
      act: $('btn-act'), jump: $('btn-jump'), run: $('btn-run'), crouch: $('btn-crouch'), cam: $('btn-cam') };
    this.keyboard(); this.touch(); this.buttons();
    addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
    addEventListener('contextmenu', (e) => e.preventDefault());
  }

  reset() {
    this.keys.clear(); this.endJoy(); this.lookId = null;
    this.look.dx = this.look.dy = 0; this.jumpQueued = this.crouchQueued = this.actQueued = false;
  }

  keyboard() {
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') { this.jumpQueued = true; e.preventDefault(); }
      else if (e.code === 'KeyC' || e.code === 'ControlLeft') this.crouchQueued = true;
      else if (e.code === 'KeyV') this.onCamToggle();
      else if (e.code === 'KeyE' || e.code === 'KeyF') this.actQueued = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled || document.pointerLockElement !== this.el.lookZone) return;
      this.look.dx += e.movementX * 0.0022; this.look.dy += e.movementY * 0.0022;
    });
    addEventListener('wheel', (e) => { if (this.enabled) this.onZoom(Math.sign(e.deltaY) * 0.4); }, { passive: true });
  }

  touch() {
    const { joyZone, lookZone, base } = this.el;
    joyZone.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.joy.id !== null) return;
      joyZone.setPointerCapture(e.pointerId);
      Object.assign(this.joy, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      base.style.display = 'block'; base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px';
      this.drawKnob();
    });
    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joy.id) return;
      let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
      const d = Math.hypot(dx, dy);
      if (d > JOY_RADIUS) { dx *= JOY_RADIUS / d; dy *= JOY_RADIUS / d; }
      this.joy.x = dx / JOY_RADIUS; this.joy.y = -dy / JOY_RADIUS;
      this.drawKnob();
    });
    const endJoy = (e) => { if (e.pointerId === this.joy.id) this.endJoy(); };
    joyZone.addEventListener('pointerup', endJoy); joyZone.addEventListener('pointercancel', endJoy);

    lookZone.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'mouse') { try { lookZone.requestPointerLock()?.catch?.(() => {}); } catch { /* non supporté */ } }
      if (this.lookId !== null) return;
      lookZone.setPointerCapture(e.pointerId);
      this.lookId = e.pointerId; this.lx = e.clientX; this.ly = e.clientY;
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId || document.pointerLockElement) return;
      const k = e.pointerType === 'mouse' ? 0.004 : 0.0055;
      this.look.dx += (e.clientX - this.lx) * k; this.look.dy += (e.clientY - this.ly) * k;
      this.lx = e.clientX; this.ly = e.clientY;
    });
    const endLook = (e) => { if (e.pointerId === this.lookId) this.lookId = null; };
    lookZone.addEventListener('pointerup', endLook); lookZone.addEventListener('pointercancel', endLook);
  }

  drawKnob() {
    this.el.knob.style.transform = `translate(${this.joy.x * JOY_RADIUS}px, ${-this.joy.y * JOY_RADIUS}px)`;
  }
  endJoy() { this.joy.id = null; this.joy.x = this.joy.y = 0; this.el.base.style.display = 'none'; }

  buttons() {
    const press = (el, fn) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.enabled) fn(); });
    press(this.el.jump, () => { this.jumpQueued = true; });
    press(this.el.act, () => { this.actQueued = true; });
    press(this.el.crouch, () => { this.crouchQueued = true; });
    press(this.el.cam, () => this.onCamToggle());
    press(this.el.run, () => { this.runToggle = !this.runToggle; this.el.run.classList.toggle('on', this.runToggle); });
  }

  /** À appeler une fois par frame avant de lire move / run. */
  update() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (this.joy.id !== null) { x = this.joy.x; y = this.joy.y; }
    if (Math.hypot(x, y) < 0.12) x = y = 0;   // zone morte
    this.move.x = this.enabled ? x : 0; this.move.y = this.enabled ? y : 0;
    this.run = this.runToggle || k.has('ShiftLeft') || k.has('ShiftRight');
  }
  consumeLook() { const l = { dx: this.look.dx, dy: this.look.dy }; this.look.dx = this.look.dy = 0; return l; }
  consumeJump() { const j = this.jumpQueued; this.jumpQueued = false; return j; }
  consumeAct() { const a = this.actQueued; this.actQueued = false; return a; }
  consumeCrouch() { const c = this.crouchQueued; this.crouchQueued = false; return c; }
}
