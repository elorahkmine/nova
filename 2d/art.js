// NOVA EHK 2D — dessins. Tout est tracé par le code (aucune image externe) : personnages de style anime, monstres, décors isométriques.
// Convention : le contexte est placé au pied du sujet (0,0), y vers le bas, 1 unité = 1 pixel « monde » (une case mesure 96 × 48).
export const TW = 96, TH = 48;
const O = '#1b1424';
const rr = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
const limb = (c, x0, y0, x1, y1, w, col) => { c.strokeStyle = O; c.lineWidth = w + 3; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
const blob = (c, fill, path) => { c.beginPath(); path(); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = O; c.lineWidth = 2; c.stroke(); };

/** Personnage. p : { dir 0..3 (0 bas-droite, 1 bas-gauche, 2 haut-gauche, 3 haut-droite), walk, moving, atk 0..1, cast 0..1, hit 0..1, guard,
 *  skin, hair, eye, top, bottom, accent, cape, long (cheveux longs), robe, weapon 'sword'|'staff', wcol } */
export function drawHuman(c, p) {
  const front = p.dir < 2, flip = p.dir === 1 || p.dir === 2, sw = Math.sin(p.walk) * p.moving, bob = Math.abs(Math.cos(p.walk)) * 2.2 * p.moving;
  c.save(); if (flip) c.scale(-1, 1); c.translate(p.hit ? -4 * p.hit : 0, -bob); c.lineCap = c.lineJoin = 'round';
  const lean = p.atk ? Math.sin(p.atk * Math.PI) * 4 : 0; c.translate(lean, 0);
  const cape = () => { if (!p.cape) return; blob(c, p.cape, () => { c.moveTo(-9, -53); c.lineTo(9, -53); c.quadraticCurveTo(13 + sw * 2, -30, 11 - sw * 3, -9); c.quadraticCurveTo(0, -5 + sw, -12 - sw * 3, -10); c.quadraticCurveTo(-14, -30, -9, -53); });
    c.strokeStyle = shade(p.cape, 0.75); c.lineWidth = 1.5; c.beginPath(); c.moveTo(-3, -48); c.quadraticCurveTo(-5, -28, -4 - sw * 2, -10); c.moveTo(4, -48); c.quadraticCurveTo(6, -28, 5 - sw * 2, -9); c.stroke(); };
  const backHair = () => { if (!p.long) return; blob(c, p.hair, () => { c.moveTo(-11, -68); c.quadraticCurveTo(-17, -48, -12 - sw * 2, -30); c.quadraticCurveTo(0, -25, 12 - sw * 2, -31); c.quadraticCurveTo(16, -50, 11, -68); }); };
  // arme : main droite ; l'angle suit l'attaque
  const hand = { x: 12, y: -32 }; let wa = -0.5;
  if (p.atk) { const k = p.atk; wa = -2.1 + k * 3.3; hand.x = 13 + Math.sin(k * Math.PI) * 8; hand.y = -40 + k * 12; }
  else if (p.guard) { wa = -1.75; hand.x = 9; hand.y = -40; }
  else if (p.cast) { wa = -1.3; hand.x = 14; hand.y = -42 - Math.sin(p.cast * Math.PI) * 5; }
  const weapon = () => {
    if (p.weapon === 'none') return; c.save(); c.translate(hand.x, hand.y); c.rotate(wa);
    if (p.weapon === 'staff') { limb(c, -10, 0, 34, 0, 3, '#6a4a2c'); c.shadowColor = p.wcol; c.shadowBlur = 12 + (p.cast ? 14 : 0); c.fillStyle = p.wcol; c.beginPath(); c.arc(37, 0, 5.5, 0, 7); c.fill(); c.shadowBlur = 0; c.strokeStyle = O; c.lineWidth = 1.5; c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(35.5, -1.5, 1.6, 0, 7); c.fill(); }
    else { blob(c, '#e9edf5', () => { c.moveTo(6, -3); c.lineTo(36, -2.4); c.lineTo(42, 0); c.lineTo(36, 2.4); c.lineTo(6, 3); }); c.strokeStyle = p.wcol; c.lineWidth = 1.6; c.beginPath(); c.moveTo(8, 0); c.lineTo(38, 0); c.stroke();
      blob(c, '#c9a040', () => { c.rect(3, -6.5, 3.5, 13); }); limb(c, -5, 0, 3, 0, 3, '#3a2a1c'); }
    c.restore(); };
  const arm = (sx, hx, hy, col) => { limb(c, sx, -49, hx, hy, 5.5, col); c.fillStyle = p.skin; c.strokeStyle = O; c.lineWidth = 1.5; c.beginPath(); c.arc(hx, hy, 3.2, 0, 7); c.fill(); c.stroke(); };
  if (front) { backHair(); cape(); } else { arm(9, hand.x, hand.y, shade(p.top, 0.8)); weapon(); }
  // jambes et bottes
  const boot = shade(p.bottom, 0.55);
  for (const [s, k] of [[-1, 1], [1, -1]]) { const fx = s * 4.5 + sw * 7 * k, fy = -Math.max(0, sw * k) * 3; limb(c, s * 4.5, -27, fx, fy - 9, 7, p.bottom); limb(c, fx, fy - 9, fx + 1, fy - 1, 7.5, boot); }
  if (front) arm(-9, -12 - sw * 3, -31 + Math.abs(sw) * 2, shade(p.top, 0.8));
  // buste
  if (p.robe) blob(c, p.top, () => { c.moveTo(-9, -53); c.lineTo(9, -53); c.lineTo(8, -34); c.lineTo(13 + sw, -13); c.quadraticCurveTo(0, -9, -13 + sw, -13); c.lineTo(-8, -34); });
  else blob(c, p.top, () => { c.moveTo(-11, -53); c.lineTo(11, -53); c.lineTo(8.5, -25); c.lineTo(-8.5, -25); });
  c.fillStyle = p.accent; c.fillRect(-8.5, -33, 17, 3.2); c.strokeStyle = p.accent; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-10, -51); c.lineTo(0, -45); c.lineTo(10, -51); c.stroke();
  if (p.armor) { blob(c, p.armor, () => { c.moveTo(-12, -54); c.quadraticCurveTo(-15, -49, -11, -46); c.lineTo(-6, -52); }); blob(c, p.armor, () => { c.moveTo(12, -54); c.quadraticCurveTo(15, -49, 11, -46); c.lineTo(6, -52); }); }
  if (!front) cape();
  // tête
  c.fillStyle = p.skin; c.strokeStyle = O; c.lineWidth = 2; c.beginPath(); c.ellipse(0, -65, 11, 11.5, 0, 0, 7); c.fill(); c.stroke();
  if (front) {
    for (const ex of [0.5, 7.2]) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, -63.5, 2.5, 3.5, 0, 0, 7); c.fill(); c.fillStyle = p.eye; c.beginPath(); c.ellipse(ex + 0.4, -63, 1.9, 2.9, 0, 0, 7); c.fill(); c.fillStyle = O; c.beginPath(); c.ellipse(ex + 0.5, -62.8, 1, 1.7, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - 0.3, -64.4, 0.8, 0, 7); c.fill();
      c.strokeStyle = O; c.lineWidth = 1.2; c.beginPath(); c.moveTo(ex - 2.6, -67); c.quadraticCurveTo(ex, -68.4, ex + 2.8, -66.8); c.stroke(); }
    c.strokeStyle = '#8a3a3a'; c.lineWidth = 1.1; c.beginPath(); if (p.hit) c.arc(4, -57, 1.6, 0, 7); else { c.moveTo(2.4, -57.6); c.quadraticCurveTo(4, -56.6, 5.8, -57.6); } c.stroke();
    blob(c, p.hair, () => { c.moveTo(-12, -62); c.quadraticCurveTo(-14, -80, 1, -78.5); c.quadraticCurveTo(14, -78, 12, -64); c.lineTo(9, -70); c.lineTo(6, -66); c.lineTo(2.5, -71); c.lineTo(-1, -66.5); c.lineTo(-5, -71); c.lineTo(-8, -64); c.lineTo(-10, -56); });
    if (p.long) { blob(c, p.hair, () => { c.moveTo(-11, -66); c.quadraticCurveTo(-15, -52, -10, -42); c.lineTo(-7, -52); c.lineTo(-8, -64); }); blob(c, p.hair, () => { c.moveTo(11, -66); c.quadraticCurveTo(14, -54, 10, -44); c.lineTo(8.5, -60); }); }
  } else {
    blob(c, p.hair, () => { c.moveTo(-12, -62); c.quadraticCurveTo(-14, -80, 0, -78.5); c.quadraticCurveTo(14, -80, 12, -62); c.quadraticCurveTo(10, -52, 5, -53); c.lineTo(2, -50); c.lineTo(-2, -53.5); c.lineTo(-6, -51); c.quadraticCurveTo(-12, -54, -12, -62); });
    if (p.long) blob(c, p.hair, () => { c.moveTo(-11, -66); c.quadraticCurveTo(-16, -44, -9 - sw * 2, -27); c.quadraticCurveTo(0, -23, 9 - sw * 2, -27); c.quadraticCurveTo(16, -44, 11, -66); });
  }
  c.strokeStyle = shade(p.hair, 1.45); c.lineWidth = 1.5; c.beginPath(); c.moveTo(-6, -75); c.quadraticCurveTo(0, -78, 6, -74.5); c.stroke();
  if (front) { arm(9, hand.x, hand.y, p.top); weapon(); }
  c.restore();
}

export function drawSlime(c, m) {
  const hop = Math.abs(Math.sin(m.t * 2.6)), a = m.atk ? Math.sin(m.atk * Math.PI) : 0, sx = 1 + 0.1 * (1 - hop) + (m.hit || 0) * 0.2, sy = 1 - 0.12 * (1 - hop) - (m.hit || 0) * 0.18 + a * 0.25;
  c.save(); c.translate(0, -hop * 5 * (0.4 + m.moving) - a * 10); c.scale(sx, sy);
  const g = c.createRadialGradient(-6, -24, 3, 0, -14, 26); g.addColorStop(0, '#c8ffd0'); g.addColorStop(0.45, '#5fdc80'); g.addColorStop(1, '#249a52');
  c.beginPath(); c.moveTo(-22, 0); c.quadraticCurveTo(-26, -30, 0, -32); c.quadraticCurveTo(26, -30, 22, 0); c.quadraticCurveTo(0, 6, -22, 0); c.fillStyle = g; c.globalAlpha = 0.93; c.fill(); c.globalAlpha = 1; c.strokeStyle = '#12502c'; c.lineWidth = 2.2; c.stroke();
  for (const x of [-7, 7]) { c.fillStyle = '#10202a'; c.beginPath(); c.ellipse(x, -14, 3, 4.4, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 1, -15.6, 1.2, 0, 7); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-10, -24, 5, 2.6, -0.5, 0, 7); c.fill(); c.restore();
}
export function drawWolf(c, m) {
  const flip = m.dir === 1 || m.dir === 2, sw = Math.sin(m.t * 6) * (0.15 + m.moving), a = m.atk ? Math.sin(m.atk * Math.PI) : 0;
  c.save(); if (flip) c.scale(-1, 1); c.translate(a * 12 - (m.hit || 0) * 4, -Math.abs(sw) * 2 - a * 5); c.lineCap = c.lineJoin = 'round';
  for (const [x, k] of [[-13, 1], [13, -1], [-8, -1], [17, 1]]) limb(c, x, -18, x + sw * 8 * k, 0, 4.5, '#22242e');
  limb(c, -20, -24, -34, -30 + sw * 4, 5, '#2c2e3a');
  blob(c, '#343746', () => { c.ellipse(0, -24, 22, 11, 0, 0, 7); }); blob(c, '#4a4e60', () => { c.ellipse(-2, -29, 14, 5, 0, 0, 7); });
  blob(c, '#343746', () => { c.moveTo(12, -34); c.lineTo(14, -48); c.lineTo(20, -40); c.lineTo(25, -47); c.lineTo(27, -38); c.lineTo(40, -29 + a * 4); c.lineTo(28, -22); c.lineTo(14, -22); });
  c.fillStyle = '#ff3a3a'; c.shadowColor = '#ff3a3a'; c.shadowBlur = 8; c.beginPath(); c.arc(26, -34, 2.2, 0, 7); c.fill(); c.shadowBlur = 0;
  c.fillStyle = '#f4f4f4'; c.beginPath(); c.moveTo(31, -25); c.lineTo(33, -20 + a * 3); c.lineTo(35, -25); c.fill(); c.restore();
}
export function drawGolem(c, m) {
  const flip = m.dir === 1 || m.dir === 2, sw = Math.sin(m.t * 2.4) * m.moving, k = m.atk || 0, up = k ? Math.min(1, k * 1.6) : 0, slam = k > 0.65, st = '#7a8090', dk = '#565c6c';
  c.save(); if (flip) c.scale(-1, 1); c.translate(-(m.hit || 0) * 3, -Math.abs(sw) * 3); c.lineJoin = 'round';
  const blk = (x, y, w, h, col) => { c.fillStyle = col; c.strokeStyle = O; c.lineWidth = 2.5; c.beginPath(); c.rect(x, y, w, h); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x + 2, y + 2, w - 4, 4); };
  const armY = slam ? -62 : -100 - up * 34;
  blk(-52, slam ? -92 : armY, 20, slam ? 70 : 62 + up * 20, dk);
  blk(-22 + sw * 6, -44, 18, 44, dk); blk(6 - sw * 6, -44, 18, 44, dk);
  blk(-30, -112, 62, 72, st); blk(-14, -136, 30, 26, st);
  c.shadowColor = '#3af0ff'; c.shadowBlur = 16; c.fillStyle = '#3af0ff'; c.fillRect(-8, -126, 18, 4); c.beginPath(); c.moveTo(2, -96); c.lineTo(12, -84); c.lineTo(2, -72); c.lineTo(-8, -84); c.fill(); c.fillRect(-26, -60, 54, 3); c.shadowBlur = 0;
  blk(34, slam ? -92 : armY, 20, slam ? 70 : 62 + up * 20, st); blk(31, slam ? -26 : armY - 4 + (62 + up * 20), 26, 22, dk);
  c.restore();
}

// ---------- décors : chacun renvoie { cv, ax, ay } (toile et point d'ancrage au sol) ----------
const sprite = (w, h, ax, ay, f, R = 2) => { const cv = document.createElement('canvas'); cv.width = w * R; cv.height = h * R; const c = cv.getContext('2d'); c.scale(R, R); c.translate(ax, ay); c.lineJoin = c.lineCap = 'round'; f(c); return { cv, ax, ay, w, h }; };
const leafBall = (c, x, y, r, col) => { const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, shade(col, 1.5)); g.addColorStop(0.6, col); g.addColorStop(1, shade(col, 0.6)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = shade(col, 0.4); c.lineWidth = 1.6; c.stroke(); };
export function makeProps() {
  const P = {};
  P.tree = [0, 1, 2].map((v) => sprite(120, 170, 60, 160, (c) => { const col = ['#3f8a3a', '#4a9a44', '#35793a'][v];
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(4, 0, 34, 12, 0, 0, 7); c.fill();
    blob(c, '#5a3d24', () => { c.moveTo(-7, 0); c.lineTo(-5, -60); c.lineTo(6, -60); c.lineTo(8, 0); }); c.strokeStyle = '#3d2814'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-1, -6); c.lineTo(0, -50); c.stroke();
    for (const [x, y, r] of [[-22, -80, 26], [22, -84, 25], [0, -70, 28], [-10, -112, 27], [14, -116, 24], [0, -134, 20 + v * 2]]) leafBall(c, x, y, r, col); }));
  P.pine = [0, 1].map((v) => sprite(100, 180, 50, 172, (c) => { c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(3, 0, 28, 10, 0, 0, 7); c.fill(); blob(c, '#4a3220', () => { c.rect(-5, -30, 10, 30); });
    for (let i = 0; i < 4; i++) { const y = -24 - i * 32, w = 40 - i * 8, col = v ? '#1f5a3c' : '#25664a'; const g = c.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, shade(col, 1.35)); g.addColorStop(1, shade(col, 0.6)); blob(c, g, () => { c.moveTo(-w, y); c.lineTo(0, y - 50); c.lineTo(w, y); c.quadraticCurveTo(0, y + 9, -w, y); }); } }));
  P.rock = [0, 1].map((v) => sprite(90, 70, 45, 58, (c) => { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(2, 0, 34, 10, 0, 0, 7); c.fill(); const g = c.createLinearGradient(-30, -40, 30, 0); g.addColorStop(0, '#b4bac4'); g.addColorStop(1, '#5e6470');
    blob(c, g, () => { c.moveTo(-30, 0); c.lineTo(-24, -22 - v * 8); c.lineTo(-6, -36 - v * 6); c.lineTo(16, -30); c.lineTo(30, -10); c.lineTo(26, 2); c.lineTo(-10, 6); }); c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-6, -36); c.lineTo(0, -12); c.lineTo(16, -30); c.stroke(); }));
  // maison isométrique : emprise 3 × 3 cases, deux murs visibles, toit à deux pans
  P.house = ['#e2d3b0', '#d6c8b4', '#e8dcc0'].map((wall, v) => sprite(330, 330, 165, 250, (c) => { const W = 3 * TW / 2, H = 3 * TH / 2, h = 86, roof = ['#a8402e', '#8a4a34', '#3f5f8a'][v];
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.moveTo(0, H + 10); c.lineTo(W + 16, 4); c.lineTo(0, -H); c.lineTo(-W - 6, 0); c.fill();
    blob(c, shade(wall, 0.78), () => { c.moveTo(-W, 0); c.lineTo(0, H); c.lineTo(0, H - h); c.lineTo(-W, -h); }); blob(c, wall, () => { c.moveTo(W, 0); c.lineTo(0, H); c.lineTo(0, H - h); c.lineTo(W, -h); });
    c.strokeStyle = '#5a3d24'; c.lineWidth = 5; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * W, -2); c.lineTo(s * W, -h); c.moveTo(s * W, -h * 0.5); c.lineTo(0, H - h * 0.5); c.moveTo(s * W * 0.5, H * 0.5 - 2); c.lineTo(s * W * 0.5, H * 0.5 - h); c.stroke(); } c.beginPath(); c.moveTo(0, H); c.lineTo(0, H - h); c.stroke();
    blob(c, '#4a2f1c', () => { c.moveTo(W * 0.62, H * 0.38); c.lineTo(W * 0.88, H * 0.12); c.lineTo(W * 0.88, H * 0.12 - 50); c.lineTo(W * 0.62, H * 0.38 - 50); });
    for (const [s, a] of [[-1, 0.25], [-1, 0.75], [1, 0.25]]) { const x = s * W * a, y = H * (1 - a) - h * 0.62; c.fillStyle = '#ffd27a'; c.shadowColor = '#ffb040'; c.shadowBlur = 10; c.beginPath(); c.moveTo(x - 11, y + s * -5.5); c.lineTo(x + 11, y + s * 5.5); c.lineTo(x + 11, y + s * 5.5 + 22); c.lineTo(x - 11, y - s * 5.5 + 22); c.closePath(); c.fill(); c.shadowBlur = 0; c.strokeStyle = '#5a3d24'; c.lineWidth = 3; c.stroke(); }
    const e = 12, rh = 62; blob(c, shade(roof, 0.72), () => { c.moveTo(-W - e, -h + 4); c.lineTo(0, H - h + e); c.lineTo(W * 0.5, H * 0.5 - h - rh + e * 0.5); c.lineTo(-W * 0.5, -H * 0.5 - h - rh); });
    blob(c, roof, () => { c.moveTo(W + e, -h + 4); c.lineTo(0, H - h + e); c.lineTo(-W * 0.02, H - h + e); c.lineTo(W * 0.5, H * 0.5 - h - rh + e * 0.5); c.lineTo(W * 0.98, -H * 0.2 - h - rh * 0.72); });
    blob(c, shade(roof, 0.9), () => { c.moveTo(W + e, -h + 4); c.lineTo(W * 0.5, H * 0.5 - h - rh + e * 0.5); c.lineTo(-W * 0.5, -H * 0.5 - h - rh); c.lineTo(0, -H - h - 2); });
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1.5; for (let i = 1; i < 5; i++) { const t = i / 5; c.beginPath(); c.moveTo(-W - e + (W * 0.5 + e) * t, -h + 4 + (-H * 0.5 - rh - 4) * t); c.lineTo((W * 0.5) * t, H - h + e + (-H * 0.5 - rh - e * 0.5) * t); c.stroke(); } }));
  P.well = sprite(110, 130, 55, 100, (c) => { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(3, 2, 40, 16, 0, 0, 7); c.fill(); blob(c, '#8a909c', () => { c.ellipse(0, -8, 32, 15, 0, 0, 7); }); blob(c, '#9aa0ac', () => { c.moveTo(-32, -8); c.lineTo(-32, -26); c.ellipse(0, -26, 32, 15, 0, Math.PI, 0, true); c.lineTo(32, -8); c.ellipse(0, -8, 32, 15, 0, 0, Math.PI); });
    blob(c, '#2a6a9a', () => { c.ellipse(0, -26, 25, 11, 0, 0, 7); }); for (const x of [-30, 30]) limb(c, x, -22, x, -78, 5, '#6a4a2c'); blob(c, '#a8402e', () => { c.moveTo(-40, -76); c.lineTo(0, -98); c.lineTo(40, -76); c.lineTo(0, -66); }); });
  P.portal = sprite(170, 190, 85, 170, (c) => { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 2, 60, 18, 0, 0, 7); c.fill(); blob(c, '#8a8e9a', () => { c.ellipse(0, 0, 58, 16, 0, 0, 7); });
    c.strokeStyle = O; c.lineWidth = 22; c.beginPath(); c.ellipse(0, -76, 44, 70, 0, 0, 7); c.stroke(); c.strokeStyle = '#8f94a2'; c.lineWidth = 17; c.stroke(); c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 3; c.beginPath(); c.ellipse(-3, -78, 48, 74, 0, 3.4, 5); c.stroke(); });
  P.pillar = [0, 1, 2].map((v) => sprite(90, 200, 45, 185, (c) => { const h = 90 + v * 36, tilt = v === 1 ? 0.12 : 0; c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(4, 2, 34, 12, 0, 0, 7); c.fill(); c.rotate(tilt);
    blob(c, '#59616f', () => { c.moveTo(-26, 0); c.lineTo(0, 13); c.lineTo(0, 13 - h); c.lineTo(-26, -h); }); blob(c, '#7a8494', () => { c.moveTo(26, 0); c.lineTo(0, 13); c.lineTo(0, 13 - h); c.lineTo(26, -h); }); blob(c, '#98a2b2', () => { c.moveTo(-26, -h); c.lineTo(0, 13 - h); c.lineTo(26, -h); c.lineTo(4, -h - 12 - v * 3); });
    c.shadowColor = '#3af0ff'; c.shadowBlur = 12; c.strokeStyle = '#3af0ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(13, 3); c.lineTo(13, -h * 0.4); c.lineTo(20, -h * 0.5); c.lineTo(20, -h + 8); c.moveTo(-13, -8); c.lineTo(-13, -h * 0.7); c.stroke(); }));
  P.torch = sprite(40, 90, 20, 82, (c) => { limb(c, 0, 0, 0, -56, 4, '#5a3d24'); c.shadowColor = '#ffa040'; c.shadowBlur = 18; c.fillStyle = '#ffb040'; c.beginPath(); c.moveTo(-6, -56); c.quadraticCurveTo(0, -80, 6, -56); c.fill(); c.fillStyle = '#fff2b0'; c.beginPath(); c.arc(0, -59, 3, 0, 7); c.fill(); });
  P.seal = sprite(330, 300, 165, 250, (c) => { for (const s of [-1, 1]) { blob(c, '#6c7280', () => { c.rect(s * 96 - 22, -210, 44, 215); }); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(s * 96 - 18, -206, 8, 205); } blob(c, '#7c8290', () => { c.rect(-130, -236, 260, 36); });
    const g = c.createLinearGradient(0, -200, 0, 0); g.addColorStop(0, 'rgba(181,107,255,.75)'); g.addColorStop(1, 'rgba(90,60,200,.35)'); c.fillStyle = g; c.fillRect(-74, -200, 148, 204); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(0, -100, 14 + i * 12, i, i + 4); c.stroke(); } });
  return P;
}

/** Tuile de sol (losange 96 × 48) ; `r` : tirage reproductible par case. */
export function drawTile(c, type, seed) {
  const r = rr(seed), dia = () => { c.beginPath(); c.moveTo(0, -TH / 2); c.lineTo(TW / 2, 0); c.lineTo(0, TH / 2); c.lineTo(-TW / 2, 0); c.closePath(); };
  const base = { grass: ['#57a046', '#5aa64a', '#539a43'], dark: ['#3f7e3c', '#3b763a', '#437f40'], dirt: ['#b08a5a', '#a88252', '#b69060'], stone: ['#a4a8b2', '#9a9ea8', '#aeb2bc'], metal: ['#5a6474', '#525c6c', '#626c7c'], water: ['#2f7fb8', '#2c78b0', '#3486c0'], snow: ['#dfe8f0', '#d4dfea', '#e8eef4'], cliff: ['#2c4a34', '#28442f', '#305038'] }[type];
  dia(); c.fillStyle = base[Math.floor(r() * 3)]; c.fill(); c.save(); dia(); c.clip();
  if (type === 'grass' || type === 'dark' || type === 'cliff') { for (let i = 0; i < 16; i++) { const x = (r() - 0.5) * TW, y = (r() - 0.5) * TH; c.strokeStyle = r() < 0.5 ? 'rgba(20,60,20,.35)' : 'rgba(190,240,140,.4)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 4); c.stroke(); }
    if (type === 'grass' && r() < 0.22) for (let i = 0; i < 3; i++) { const x = (r() - 0.5) * 60, y = (r() - 0.5) * 26; c.fillStyle = ['#ffe060', '#ff8ac8', '#ffffff', '#b890ff'][Math.floor(r() * 4)]; c.beginPath(); c.arc(x, y, 2.1, 0, 7); c.fill(); c.fillStyle = '#ffb020'; c.beginPath(); c.arc(x, y, 0.8, 0, 7); c.fill(); } }
  else if (type === 'dirt') for (let i = 0; i < 9; i++) { c.fillStyle = r() < 0.5 ? 'rgba(80,50,20,.28)' : 'rgba(255,230,180,.25)'; c.beginPath(); c.ellipse((r() - 0.5) * TW, (r() - 0.5) * TH, 2 + r() * 4, 1 + r() * 2, 0, 0, 7); c.fill(); }
  else if (type === 'stone') { c.strokeStyle = 'rgba(40,40,60,.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-TW / 4, -TH / 4); c.lineTo(TW / 4, TH / 4); c.moveTo(TW / 4, -TH / 4); c.lineTo(-TW / 4, TH / 4); c.stroke(); }
  else if (type === 'metal') { c.strokeStyle = 'rgba(58,240,255,.55)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-TW / 4, -TH / 4); c.lineTo(TW / 4, TH / 4); if (r() < 0.5) { c.moveTo(0, -TH / 2); c.lineTo(0, 0); } c.stroke(); }
  else if (type === 'water') for (let i = 0; i < 4; i++) { c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 1.5; const x = (r() - 0.5) * 60, y = (r() - 0.5) * 26; c.beginPath(); c.moveTo(x - 8, y); c.quadraticCurveTo(x, y - 3, x + 8, y); c.stroke(); }
  c.restore(); dia(); c.strokeStyle = 'rgba(0,0,0,.07)'; c.lineWidth = 1; c.stroke();
}
