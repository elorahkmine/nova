import * as THREE from 'three';

// Toutes les textures de NOVA sont générées par canvas au démarrage : aucun téléchargement,
// quelques Ko de mémoire, et une identité visuelle propre au jeu.

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
let ANISO = 4;
/** Qualité du filtrage des textures (réglage « Qualité des textures »). */
export function setAnisotropy(n) { ANISO = n; }
function tex(c, repeat = true, aniso = ANISO) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function noise(g, w, h, r, n, lo, hi, a = 1) {
  for (let i = 0; i < n; i++) { const v = lo + r() * (hi - lo); g.fillStyle = `rgba(${v},${v},${v + 4},${a})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
}

const LIGHTS = ['#ffd9a0', '#ffc37a', '#ffe9c8', '#9fe8ff', '#ff9ad8', '#c9b0ff', '#fff2d8'];

/** Façades : renvoie { map, emissive }. Une tuile = 8 m de large × 6,4 m de haut (2 étages). */
export function facade(style, seed) {
  const r = rng(seed), S = 256;
  const [c, g] = canvas(S, S), [ce, e] = canvas(S, S);
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  const lit = (x, y, w, h, col, a = 1) => {            // fenêtre allumée : dessinée sur les deux calques
    for (const k of [g, e]) {
      const gr = k.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, col); gr.addColorStop(1, '#000');
      k.globalAlpha = a; k.fillStyle = col; k.fillRect(x, y, w, h);
      k.globalAlpha = a * 0.35; k.fillStyle = gr; k.fillRect(x, y, w, h);
      k.globalAlpha = a * 0.55; k.fillStyle = '#000';     // silhouettes d'intérieur : meubles, stores
      if (r() < 0.5) k.fillRect(x + r() * w * 0.5, y + h * (0.55 + r() * 0.2), w * (0.2 + r() * 0.3), h * 0.45);
      if (r() < 0.4) for (let i = 0; i < h * (0.2 + r() * 0.5); i += 3) k.fillRect(x, y + i, w, 1);
      if (r() < 0.25) k.fillRect(x, y, w * (0.25 + r() * 0.3), h);
      k.globalAlpha = 1;
    }
  };
  if (style === 'tower') {                               // mur-rideau en verre
    g.fillStyle = '#070b14'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) {
      const px = x * 64 + 3, py = y * 128 + 3, w = 58, h = 122;
      const gr = g.createLinearGradient(px, py, px + w, py + h);
      gr.addColorStop(0, '#16263a'); gr.addColorStop(0.5, '#0c1624'); gr.addColorStop(1, '#1a2c40');
      g.fillStyle = gr; g.fillRect(px, py, w, h);
      g.fillStyle = 'rgba(120,190,255,0.07)'; g.fillRect(px, py, w * 0.35, h);
      if (r() < 0.34) lit(px, py + 8, w, h - 30, LIGHTS[Math.floor(r() * LIGHTS.length)], 0.55 + r() * 0.45);
      g.fillStyle = '#04060a'; g.fillRect(px, py + h - 20, w, 3);
    }
  } else if (style === 'resid') {                        // béton + fenêtres individuelles
    g.fillStyle = '#2c2a33'; g.fillRect(0, 0, S, S);
    noise(g, S, S, r, 2600, 26, 58, 0.5);
    for (let i = 0; i < 9; i++) { const x = r() * S; const gr = g.createLinearGradient(0, 0, 0, S);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)'); g.fillStyle = gr; g.fillRect(x, 0, 3 + r() * 6, S); }
    g.fillStyle = '#1d1c23'; g.fillRect(0, 124, S, 6); g.fillRect(0, 252, S, 4);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) {
      const px = x * 64 + 13, py = y * 128 + 26, w = 38, h = 62;
      g.fillStyle = '#0c0c11'; g.fillRect(px - 3, py - 3, w + 6, h + 6);
      g.fillStyle = '#10131c'; g.fillRect(px, py, w, h);
      if (r() < 0.42) lit(px, py, w, h, LIGHTS[Math.floor(r() * LIGHTS.length)], 0.6 + r() * 0.4);
      g.fillStyle = '#0c0c11'; g.fillRect(px + w / 2 - 1, py, 2, h);
      g.fillStyle = '#3a3842'; g.fillRect(px - 5, py + h + 3, w + 10, 4);
      if (r() < 0.3) { g.fillStyle = '#4a4852'; g.fillRect(px + 6, py + h + 10, 24, 14); g.fillStyle = '#22212a'; g.fillRect(px + 9, py + h + 13, 18, 8); }
    }
  } else if (style === 'shop') {                         // bandeaux vitrés horizontaux
    g.fillStyle = '#23252e'; g.fillRect(0, 0, S, S);
    noise(g, S, S, r, 1500, 30, 52, 0.5);
    for (let y = 0; y < 2; y++) {
      const py = y * 128 + 30;
      g.fillStyle = '#0a0c12'; g.fillRect(0, py - 4, S, 76);
      for (let x = 0; x < 4; x++) { const px = x * 64 + 2;
        g.fillStyle = '#121a26'; g.fillRect(px, py, 60, 68);
        if (r() < 0.5) lit(px, py, 60, 68, LIGHTS[Math.floor(r() * LIGHTS.length)], 0.5 + r() * 0.5); }
      g.fillStyle = '#3b3e4a'; g.fillRect(0, py + 76, S, 5);
    }
  } else {                                               // 'tech' : plaques métalliques et fentes lumineuses
    g.fillStyle = '#20232e'; g.fillRect(0, 0, S, S);
    noise(g, S, S, r, 1800, 22, 46, 0.6);
    g.strokeStyle = '#090a0e'; g.lineWidth = 2;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g.strokeRect(x * 64 + 1, y * 64 + 1, 62, 62);
    for (let x = 0; x < 4; x++) if (r() < 0.85) {
      const col = r() < 0.5 ? '#3af0ff' : (r() < 0.5 ? '#ff2bd6' : '#ffb020'), px = x * 64 + 28, h = 60 + r() * 150, py = r() * (S - h);
      for (const k of [g, e]) { k.fillStyle = col; k.fillRect(px, py, 5, h); k.globalAlpha = 0.25; k.fillRect(px - 4, py, 13, h); k.globalAlpha = 1; }
    }
  }
  return { map: tex(c), emissive: tex(ce) };
}

/** Vitrine de rez-de-chaussée (8 m × 4,5 m), intérieur éclairé suggéré. */
export function storefront(seed, glow) {
  const r = rng(seed), [c, g] = canvas(512, 288);
  g.fillStyle = '#0b0b10'; g.fillRect(0, 0, 512, 288);
  g.fillStyle = '#191a22'; g.fillRect(0, 0, 512, 44);                     // bandeau d'enseigne
  const win = (x, w) => {
    const gr = g.createLinearGradient(0, 56, 0, 262); gr.addColorStop(0, glow); gr.addColorStop(1, '#1a0f14');
    g.fillStyle = gr; g.fillRect(x, 56, w, 206);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    for (let s = 0; s < 3; s++) { const y = 96 + s * 48; g.fillRect(x + 8, y, w - 16, 4);       // étagères et produits
      for (let i = x + 12; i < x + w - 20; i += 10 + r() * 12) { g.fillStyle = `hsla(${r() * 360},70%,${30 + r() * 40}%,0.9)`; g.fillRect(i, y - 8 - r() * 16, 6 + r() * 5, 8 + r() * 16); g.fillStyle = 'rgba(0,0,0,0.55)'; } }
    g.fillRect(x, 232, w, 30);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.moveTo(x, 56); g.lineTo(x + w * 0.4, 56); g.lineTo(x + w * 0.15, 262); g.lineTo(x, 262); g.fill();
  };
  win(14, 200); win(226, 150);
  g.fillStyle = '#0e0e14'; g.fillRect(392, 60, 104, 216);                  // porte
  const gr = g.createLinearGradient(0, 70, 0, 270); gr.addColorStop(0, glow); gr.addColorStop(1, '#120a10');
  g.fillStyle = gr; g.globalAlpha = 0.6; g.fillRect(402, 70, 84, 196); g.globalAlpha = 1;
  g.fillStyle = '#0b0b10'; g.fillRect(443, 70, 3, 196);
  g.fillStyle = '#23242e'; g.fillRect(0, 268, 512, 20);
  return tex(c);
}

/** Atlas d'enseignes : cellules de 512 × 128 (2 colonnes × 8 lignes). */
export function signAtlas(items) {
  const [c, g] = canvas(1024, 1024);
  items.forEach((it, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128, hex = '#' + it.color.toString(16).padStart(6, '0');
    g.fillStyle = 'rgba(6,4,14,0.92)'; g.fillRect(x + 4, y + 4, 504, 120);
    g.strokeStyle = hex; g.lineWidth = 5; g.shadowColor = hex; g.shadowBlur = 14; g.strokeRect(x + 12, y + 12, 488, 104);
    g.font = `bold ${it.size || 62}px system-ui, "Noto Sans CJK JP", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowBlur = 22; g.fillStyle = '#fff'; g.fillText(it.text, x + 256, y + 68, 460);
    g.shadowBlur = 0; g.globalAlpha = 0.4; g.fillStyle = hex; g.fillText(it.text, x + 256, y + 68, 460); g.globalAlpha = 1;
  });
  return tex(c, false, Math.min(16, ANISO * 2));
}

/** Atlas d'enseignes verticales : 8 cellules de 128 × 512. */
export function bladeAtlas(items) {
  const [c, g] = canvas(1024, 512);
  items.forEach((it, i) => {
    const x = i * 128, hex = '#' + it.color.toString(16).padStart(6, '0'), chars = [...it.text];
    g.fillStyle = 'rgba(6,4,14,0.92)'; g.fillRect(x + 6, 4, 116, 504);
    g.strokeStyle = hex; g.lineWidth = 4; g.shadowColor = hex; g.shadowBlur = 12; g.strokeRect(x + 12, 10, 104, 492);
    const step = Math.min(92, 470 / chars.length);
    g.font = `bold ${Math.min(78, step * 0.9)}px system-ui, "Noto Sans CJK JP", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    chars.forEach((ch, k) => { const cy = 256 - (chars.length - 1) * step / 2 + k * step;
      g.shadowBlur = 20; g.fillStyle = '#fff'; g.fillText(ch, x + 64, cy); g.shadowBlur = 0; g.globalAlpha = 0.4; g.fillStyle = hex; g.fillText(ch, x + 64, cy); g.globalAlpha = 1; });
  });
  return tex(c, false, Math.min(16, ANISO * 2));
}

/** Bruit de valeur raccordable (période = taille de la texture), 0..1. */
function tileNoise(S, cells, r) {
  const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(S * S), f = cells / S, sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = x * f, fy = y * f, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
    const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
    const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
    out[y * S + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  }
  return out;
}
const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function dataTex(S, fill) {
  const [c, g] = canvas(S, S), img = g.createImageData(S, S); fill(img.data); g.putImageData(img, 0, 0);
  const t = tex(c, true, Math.min(16, ANISO * 2)); t.colorSpace = THREE.NoColorSpace; return t;
}
/** Carte de normales à partir d'un champ de hauteur raccordable. */
function normalTex(S, h, strength, mask) {
  return dataTex(S, (d) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, k = strength * (mask ? mask[i] : 1);
      const dx = (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * k, dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      d[i * 4] = (-dx * l * 0.5 + 0.5) * 255; d[i * 4 + 1] = (dy * l * 0.5 + 0.5) * 255; d[i * 4 + 2] = l * 255; d[i * 4 + 3] = 255;
    }
  });
}

/** Chaussée mouillée : { map, rough, normal }. Les flaques suivent les creux d'un relief (formes irrégulières),
 *  l'enrobé autour reste humide ; la surface des flaques est lisse, donc elle reflète le ciel et les néons. */
export function asphalt() {
  const r = rng(7), S = 512;
  const low = tileNoise(S, 5, r), mid = tileNoise(S, 13, r), fine = tileNoise(S, 128, r), grain = new Float32Array(S * S);
  const pud = new Float32Array(S * S), dry = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const n = low[i] * 0.68 + mid[i] * 0.32;
    pud[i] = sstep(0.58, 0.67, n); dry[i] = 1 - pud[i];
    grain[i] = fine[i] * 0.7 + r() * 0.3;
  }
  const [c, g] = canvas(S, S), img = g.createImageData(S, S), d = img.data;
  for (let i = 0; i < S * S; i++) {
    const n = low[i] * 0.68 + mid[i] * 0.32, wet = sstep(0.42, 0.6, n);
    const v = (30 + grain[i] * 34) * (1 - 0.3 * wet) * (1 - 0.15 * pud[i]);
    d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v * 1.12 + 2; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(8,8,12,0.55)'; g.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) { g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
  const rough = dataTex(S, (q) => {
    for (let i = 0; i < S * S; i++) {
      const n = low[i] * 0.68 + mid[i] * 0.32, wet = sstep(0.42, 0.6, n);
      const v = ((0.78 - 0.3 * wet) + (grain[i] - 0.5) * 0.25) * dry[i] + 0.06 * pud[i];
      q[i * 4] = 0; q[i * 4 + 1] = Math.max(0, Math.min(1, v)) * 255; q[i * 4 + 2] = 0; q[i * 4 + 3] = 255;
    }
  });
  return { map: tex(c, true, Math.min(16, ANISO * 2)), rough, normal: normalTex(S, grain, 1.0, dry) };
}

/** Relief et brillance déduits d'une façade dessinée : les vitres (sombres ou allumées) sont lisses et en retrait,
 *  les murs sont mats. Renvoie { normal, rough } raccordés comme la texture d'origine. */
export function relief(mapTex, emissiveTex, { wall = 0.8, glass = 0.12, strength = 3 } = {}) {
  const c = mapTex.image, S = c.width, a = c.getContext('2d').getImageData(0, 0, S, S).data;
  const e = emissiveTex ? emissiveTex.image.getContext('2d').getImageData(0, 0, S, S).data : null;
  const h = new Float32Array(S * S), gl = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const lum = (a[i * 4] * 0.3 + a[i * 4 + 1] * 0.59 + a[i * 4 + 2] * 0.11) / 255;
    const lit = e ? (e[i * 4] + e[i * 4 + 1] + e[i * 4 + 2]) / 765 : 0;
    gl[i] = Math.max(sstep(0.16, 0.07, lum), sstep(0.12, 0.3, lit));        // 1 = vitre
    h[i] = (1 - gl[i]) * (0.6 + lum * 0.8);
  }
  const rough = dataTex(S, (q) => { for (let i = 0; i < S * S; i++) { q[i * 4 + 1] = (wall + (glass - wall) * gl[i]) * 255; q[i * 4 + 3] = 255; } });
  const normal = normalTex(S, h, strength);
  for (const t of [rough, normal]) { t.anisotropy = ANISO; }
  return { normal, rough };
}

export function pavement() {
  const r = rng(11), S = 256, [c, g] = canvas(S, S);
  g.fillStyle = '#3a3a46'; g.fillRect(0, 0, S, S); noise(g, S, S, r, 3000, 40, 78, 0.5);
  g.strokeStyle = '#1c1c24'; g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, S); g.moveTo(0, i * 64); g.lineTo(S, i * 64); g.stroke(); }
  return tex(c, true, Math.min(16, ANISO * 2));
}

export function plain(color, seed, grain = 1200, lo = -14, hi = 14) {
  const r = rng(seed), S = 128, [c, g] = canvas(S, S);
  g.fillStyle = color; g.fillRect(0, 0, S, S);
  for (let i = 0; i < grain; i++) { const v = lo + r() * (hi - lo); g.fillStyle = v > 0 ? `rgba(255,255,255,${v / 255})` : `rgba(0,0,0,${-v / 255})`; g.fillRect(r() * S, r() * S, 2, 2); }
  return tex(c);
}

/** Halo doux (reflets de néon au sol, lueurs). */
export function glow() {
  const [c, g] = canvas(64, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  const side = g.createLinearGradient(0, 0, 64, 0); side.addColorStop(0, 'rgba(0,0,0,1)'); side.addColorStop(0.3, 'rgba(0,0,0,0)'); side.addColorStop(0.7, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = side; g.fillRect(0, 0, 64, 256);
  return tex(c, false);
}

/** Visuels des grands panneaux holographiques (formes abstraites, aucun personnage). */
export function billboard(kind, seed) {
  const r = rng(seed), [c, g] = canvas(512, 512);
  const pal = [['#ff2bd6', '#3af0ff'], ['#ffb020', '#ff4060'], ['#3af0ff', '#7cff4f'], ['#9a5bff', '#ff2bd6']][kind % 4];
  const bg = g.createLinearGradient(0, 0, 0, 512); bg.addColorStop(0, '#0a0618'); bg.addColorStop(1, pal[0] + '55'); g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  if (kind % 4 === 0) {                                   // soleil rétro + grille
    const s = g.createLinearGradient(0, 120, 0, 330); s.addColorStop(0, '#ffe08a'); s.addColorStop(1, pal[0]);
    g.fillStyle = s; g.beginPath(); g.arc(256, 250, 120, 0, 7); g.fill();
    g.fillStyle = '#0a0618'; for (let i = 0; i < 6; i++) g.fillRect(120, 250 + i * 20, 272, 4 + i * 1.5);
    g.strokeStyle = pal[1]; g.lineWidth = 2; for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(256 + i * 14, 372); g.lineTo(256 + i * 80, 512); g.stroke(); }
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 372 + i * i * 4.5); g.lineTo(512, 372 + i * i * 4.5); g.stroke(); }
  } else if (kind % 4 === 1) {                            // flacon stylisé
    g.fillStyle = pal[0]; g.fillRect(206, 150, 100, 250); g.fillRect(232, 100, 48, 60);
    g.fillStyle = '#fff'; g.globalAlpha = 0.25; g.fillRect(216, 160, 20, 230); g.globalAlpha = 1;
    g.strokeStyle = pal[1]; g.lineWidth = 6; g.beginPath(); g.arc(256, 275, 170, 0, 7); g.stroke();
  } else if (kind % 4 === 2) {                            // réseau de données
    g.strokeStyle = pal[0]; g.lineWidth = 2; const pts = [];
    for (let i = 0; i < 26; i++) pts.push([40 + r() * 432, 60 + r() * 330]);
    for (const a of pts) for (const b of pts) if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 110) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    g.fillStyle = pal[1]; for (const p of pts) { g.beginPath(); g.arc(p[0], p[1], 5, 0, 7); g.fill(); }
  } else {                                                // tours stylisées
    for (let i = 0; i < 9; i++) { const h = 120 + r() * 240; g.fillStyle = i % 2 ? pal[0] : pal[1]; g.globalAlpha = 0.75; g.fillRect(30 + i * 52, 440 - h, 40, h); }
    g.globalAlpha = 1;
  }
  g.font = 'bold 54px system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = pal[1]; g.shadowBlur = 20;
  g.fillText(['NOVA TRANSIT', 'ZERO KELVIN', 'DATA BAZAAR', 'ORBITAL LINES'][kind % 4], 256, 480, 480);
  return tex(c, false);
}
