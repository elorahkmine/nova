// Tests du correctif 0.7.1 (audit visuel du moteur vestimentaire) : node tests/phase9.test.js
// (NOVA_URL=https://… pour viser le site publié, SHOTS=dossier pour les captures)
// Un contrôle par défaut relevé dans l'audit : aperçu de la garde-robe dégagé, résille régulière dans les deux sens et jusqu'au pied,
// escarpins (avant-pied à plat, talon relevé), hauts modelés (pièce portée, lingerie cachée dessous, matière ajourée),
// bonnets des soutiens-gorge lisses sur plusieurs morphologies, changements rapides de tenue, écran portrait.
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let failed = 0;
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'ECHEC') + ' ' + name + (extra !== '' ? '  (' + extra + ')' : '')); if (!cond) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const N0 = { cut: 'aucun', mat: 'coton', color: '#101014' }, P = (cut, mat, color = '#101014') => ({ cut, mat, color });

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = (process.env.NOVA_URL || `http://localhost:${server.address().port}/`) + '?zone=cite';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];

  for (const profile of ['balanced', 'performance', 'max']) {
    const full = profile === 'balanced', tag = { balanced: 'Équilibré', performance: 'Performance', max: 'Maximum' }[profile];
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript((prof) => { if (!localStorage.getItem('nova.settings')) localStorage.setItem('nova.settings', JSON.stringify({ profile: prof })); }, profile);
    await page.goto(url);
    await page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 180000 });
    const E = (fn, arg) => page.evaluate(fn, arg);
    const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `9-${profile}-${n}.png`) }); };
    const T = (name, cond, extra) => ok(`[${tag}] ${name}`, cond, extra);
    T('démarrage, version 0.7 ou plus', /^0\.([7-9]|\d\d)\./.test(await E(() => NOVA.version)) && await E(() => NOVA.profileName) === profile, await E(() => NOVA.version));

    await E(async () => {
      const V = NOVA.player.pos.constructor, v = new V();
      NOVA.clock = 13 * 60;
      window.W = await import(new URL('src/character/Wardrobe.js', location.href).href);
      window.setLook = (o) => { const l = JSON.parse(JSON.stringify(NOVA.look)); Object.assign(l, o); NOVA.wardrobe.api.setLook(l); };
      window.place = (x, z, yaw) => { NOVA.player.teleport({ x, y: 0.15, z }, yaw); NOVA.rig.yaw = yaw; NOVA.rig.pitch = 0.1; };
      window.part = (k) => { const q = NOVA.player.character.parts[k]; if (!q || !q.mesh.visible) return null; const a = q.mesh.geometry.attributes.position.array; return { id: q.pc.id, n: a.length / 3, finite: a.every(Number.isFinite) }; };
      // position à l'écran (pixels CSS) d'un os du personnage
      window.onScreen = (bone) => { NOVA.player.character.root.updateMatrixWorld(true); NOVA.player.character.bones[bone].getWorldPosition(v); v.project(NOVA.gfx.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
      // lecture d'une capture d'écran : luminance en quelques points et part de pixels noirs dans un rectangle
      window.readShot = (b64, pts, rect) => new Promise((res) => { const im = new Image(); im.onload = () => { const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
        const sx = im.width / innerWidth, sy = im.height / innerHeight, lum = (d, i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
        const at = pts.map(([x, y]) => { const d = g.getImageData(Math.max(0, Math.round(x * sx) - 2), Math.max(0, Math.round(y * sy) - 2), 5, 5).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += lum(d, i); return s / 25; });
        const [x0, y0, x1, y1] = rect.map((q, i) => Math.round(q * (i % 2 ? sy : sx))), d = g.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (lum(d, i) < 10) dark++;
        res({ at, dark: dark / (d.length / 4) }); }; im.src = 'data:image/png;base64,' + b64; });
      // régularité d'un bonnet : écart (mm) entre la pièce et un dôme lisse ajusté sur un disque de 3 cm autour du galbe (un cône, un creux ou un pli s'en écartent nettement)
      window.dome = (k, R = 0.03) => { const q = NOVA.player.character.parts[k]; if (!q) return null; const a = q.mesh.geometry.attributes.position.array, n = a.length / 3;
        let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { lo = Math.min(lo, a[i * 3 + 1]); hi = Math.max(hi, a[i * 3 + 1]); }
        let tip = -1; for (let i = 0; i < n; i++) if (a[i * 3] > 0.03 && a[i * 3 + 1] < lo + (hi - lo) * 0.7 && (tip < 0 || a[i * 3 + 2] > a[tip * 3 + 2])) tip = i; if (tip < 0) return null;
        const cx = a[tip * 3] + 0.02, cy = a[tip * 3 + 1], pts = []; for (let i = 0; i < n; i++) { const x = a[i * 3] - cx, y = a[i * 3 + 1] - cy; if (Math.hypot(x, y) < R && a[i * 3 + 2] > a[tip * 3 + 2] - 0.03) pts.push([x, y, a[i * 3 + 2]]); }
        const f = (p) => [1, p[0], p[1], p[0] * p[0], p[0] * p[1], p[1] * p[1]], M = Array.from({ length: 6 }, () => new Float64Array(7)); for (const p of pts) { const b = f(p); for (let r = 0; r < 6; r++) { for (let c = 0; c < 6; c++) M[r][c] += b[r] * b[c]; M[r][6] += b[r] * p[2]; } }
        for (let c = 0; c < 6; c++) { let pv = c; for (let r = c + 1; r < 6; r++) if (Math.abs(M[r][c]) > Math.abs(M[pv][c])) pv = r; [M[c], M[pv]] = [M[pv], M[c]]; for (let r = 0; r < 6; r++) { if (r === c) continue; const m = M[r][c] / M[c][c]; for (let j = c; j < 7; j++) M[r][j] -= m * M[c][j]; } }
        const w = M.map((row, r) => row[6] / row[r]); let mx = 0, ss = 0; for (const p of pts) { const b = f(p); let z = 0; for (let m = 0; m < 6; m++) z += w[m] * b[m]; const d = Math.abs(p[2] - z); if (d > mx) mx = d; ss += d * d; }
        return { n: pts.length, max: mx * 1000, rms: Math.sqrt(ss / pts.length) * 1000 }; };
      // pas horizontal des mailles : variation de l'angle de trame par mètre le long des arêtes presque horizontales
      window.weaveH = (mesh, sel) => { const g = mesh.geometry, a = g.attributes.nvL.array, S = g.attributes.nvL.itemSize, p = g.attributes.position.array, ix = g.index.array, r = []; if (S < 4) return { n: 0 };
        const cu = (i) => Math.atan2(a[i * S], a[i * S + 1]);
        for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const i = ix[t + e], j = ix[t + (e + 1) % 3]; if (sel && !(sel(i) && sel(j))) continue; const dy = Math.abs(p[i * 3 + 1] - p[j * 3 + 1]), len = Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]);
          if (len < 0.004 || dy > len * 0.25) continue; let d = Math.abs(cu(i) - cu(j)); if (d > Math.PI) d = Math.PI * 2 - d; if (d > 0.8) continue; r.push(d * (a[i * S + 3] + a[j * S + 3]) / 2 / len); }
        r.sort((x, y) => x - y); return { n: r.length, p10: r[Math.floor(r.length * 0.1)], p50: r[Math.floor(r.length * 0.5)], p90: r[Math.floor(r.length * 0.9)] }; };
    });
    const look = (o) => E((o) => setLook(o), o);
    const base = { sex: 'f', morphs: {}, parts: { top: N0, bottom: N0, legs: N0, shoes: N0, gloves: N0 }, outfit: { id: '', color: '#ffffff' }, hose: { id: '', color: '#101014' }, footwear: { id: '', color: '#ffffff' },
      bra: { id: 'bra_lace', color: '#c8203a', finish: 'satin' }, panty: { id: 'panty_seamless', color: '#c8203a', finish: 'coton' } };
    const parts = (o) => ({ ...base.parts, ...o });

    // ================= 1. aperçu de la garde-robe : personnage entièrement visible, rien devant =================
    for (const [where, x, z] of (full ? [['rue', 0, 0], ['déplacé', 6, -4]] : [['rue', 0, 0]])) {
      if (where !== 'rue') await E(([x, z]) => { const p = NOVA.player.pos; place(p.x + x, p.z + z, 1.2); }, [x, z]);
      await look({ ...base, bra: { id: 'bra_seamless', color: '#c8203a', finish: 'satin' } }); await sleep(600);
      for (const tab of (full ? ['lingerie', 'tenue'] : ['lingerie'])) {
        await E((tab) => { try { NOVA.wardrobe.show(tab); } catch (e) { NOVA.wardrobe.show('lingerie'); } }, tab); await sleep(1800);
        const pts = await E(() => ['head', 'spine_02', 'pelvis', 'calf_l', 'foot_l'].map((b) => onScreen(b)));
        const b64 = (await page.screenshot()).toString('base64'); await shot(`apercu-${where === 'rue' ? 'rue' : 'deplace'}-${tab}`);
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), rect = [Math.min(...xs) - 30, Math.max(0, Math.min(...ys) - 10), Math.max(...xs) + 30, Math.min(390, Math.max(...ys) + 5)];
        const r = await E(([b64, pts, rect]) => readShot(b64, pts, rect), [b64, pts, rect]);
        const top = await E((pts) => pts.map(([x, y]) => { let e = document.elementFromPoint(x, y), opaque = ''; while (e && e !== document.body && e.tagName !== 'CANVAS') { const st = getComputedStyle(e); if (!/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(st.backgroundColor) || st.backgroundImage !== 'none' || st.backdropFilter !== 'none') opaque = e.className || e.id || e.tagName; e = e.parentElement; } return opaque || 'libre'; }), pts);
        const inView = pts.every(([x, y]) => x > 0 && x < 844 && y > 0 && y < 390);
        T(`aperçu ${where}, onglet ${tab} : personnage entier à l'écran, de la tête aux pieds`, inView, pts.map((q) => q.map((v) => Math.round(v)).join(',')).join(' '));
        T(`aperçu ${where}, onglet ${tab} : aucune zone noire sur le personnage`, r.at.every((l) => l > 18) && r.dark < 0.08, `luminance tête→pied ${r.at.map((l) => Math.round(l)).join('/')}, ${(r.dark * 100).toFixed(1)} % de pixels noirs`);
        T(`aperçu ${where}, onglet ${tab} : aucun panneau opaque posé sur le personnage`, top.every((t) => t === 'libre'), top.join(' '));
      }
      const hid = await E(() => { const s = NOVA.gfx.scene, c = NOVA.player.character.root; return { bg: s.background ? s.background.getHexString() : 'aucun', others: s.children.filter((o) => o.visible && o !== c && (o.isMesh || o.isInstancedMesh || o.isPoints)).length }; });
      T(`aperçu ${where} : fond neutre de studio, décor masqué`, hid.bg === '30333f' && hid.others === 0, `fond #${hid.bg}, ${hid.others} objet(s) de décor visibles`);
      await E(() => NOVA.wardrobe.hide()); await sleep(500);
      const back = await E(() => { const s = NOVA.gfx.scene; return { bg: s.background, n: s.children.filter((o) => o.visible).length }; });
      T(`aperçu ${where} : le décor revient à la fermeture`, back.bg === null && back.n > 3, `${back.n} objets visibles`);
    }

    // ================= 2. résille : régulière en hauteur, en largeur, et continue jusqu'au pied =================
    for (const [sex, morphs] of (full ? [['f', {}], ['f', { weight: 0.9, hipsW: 0.9 }], ['f', { weight: 0.1, stature: 0.9 }], ['m', { muscle: 0.8 }]] : [['f', {}]])) {
      await look({ ...base, sex, morphs, panty: { id: sex === 'f' ? 'panty_seamless' : 'panty_shorty', color: '#c8203a', finish: 'coton' }, parts: parts({ legs: P('collants', 'resille') }) }); await sleep(1500);
      const r = await E(() => { const c = NOVA.player.character, g = c.mesh.geometry.attributes.nvG.array, L = c.mesh.geometry.attributes.nvL, a = L.array, S = L.itemSize;
        const zone = (lo, hi) => (i) => g[i * 3] > lo && g[i * 3] < hi && g[i * 3 + 1] < 0;
        let foot = 0, bad = 0; for (let i = 0; i < L.count; i++) { if (!(g[i * 3] < 1 && g[i * 3 + 1] < 0)) continue; foot++; for (let k = 0; k < S; k++) if (!Number.isFinite(a[i * S + k])) bad++; if (S > 3 && !(a[i * S + 3] > 0)) bad++; }
        return { S, calf: weaveH(c.mesh, zone(1.15, 1.9)), thigh: weaveH(c.mesh, zone(2.15, 2.85)), hip: weaveH(c.mesh, zone(3.05, 3.45)), foot, bad }; });
      const name = `${sex === 'f' ? 'femme' : 'homme'}${Object.keys(morphs).length ? ' ' + JSON.stringify(morphs) : ''}`, f = (w) => (w.n ? w.p50.toFixed(0) : '—');
      T(`résille : mailles de même largeur au mollet, à la cuisse et aux hanches — ${name}`, r.S === 4 && r.calf.n > 100 && r.thigh.n > 100 && r.hip.n > 50 && Math.abs(r.thigh.p50 / r.calf.p50 - 1) < 0.12 && Math.abs(r.hip.p50 / r.calf.p50 - 1) < 0.15,
        `${f(r.calf)} / ${f(r.thigh)} / ${f(r.hip)} par mètre`);
      T(`résille : trame définie sur tout le pied — ${name}`, r.foot > 200 && r.bad === 0, `${r.foot} sommets du pied, ${r.bad} valeur(s) invalide(s)`);
    }
    if (full) await shot('resille');

    // ================= 3. escarpins : talon relevé, avant-pied à plat, plusieurs morphologies =================
    for (const [id, morphs] of (full ? [['pumps', {}], ['pumps', { weight: 0.9, hipsW: 0.9 }], ['pumps', { weight: 0.1, stature: 0.9 }], ['pumps_low', {}]] : [['pumps', {}]])) {
      await look({ ...base, morphs, footwear: { id, color: '#f2f0ee' } }); await sleep(1800);
      const r = await E(() => { const c = NOVA.player.character, V = NOVA.player.pos.constructor, v = new V(), b = new V(), a = new V(), m = c.parts.shoes?.mesh; if (!m || !m.visible) return null; c.root.updateMatrixWorld(true);
        c.bones.ball_l.getWorldPosition(b); c.bones.foot_l.getWorldPosition(a); const y0 = NOVA.player.pos.y, idx = m.geometry.index, seen = new Set(); for (let i = 0; i < idx.count; i++) seen.add(idx.array[i]);
        let lowToe = 1e9, n = 0, bad = 0; const under = []; for (const i of seen) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (!Number.isFinite(v.x + v.y + v.z)) bad++; if (Math.hypot(v.x - b.x, v.z - b.z) < 0.05) { n++; if (v.y < lowToe) lowToe = v.y; under.push(v.y); } }
        under.sort((p, q) => p - q); const sole = under.slice(0, Math.max(3, Math.floor(under.length * 0.15)));
        return { id: c.parts.shoes.pc.id, toe: (lowToe - y0) * 100, flat: (sole[sole.length - 1] - sole[0]) * 100, ankle: (a.y - y0) * 100, ball: (b.y - y0) * 100, n, bad }; });
      const name = `${id}${Object.keys(morphs).length ? ' ' + JSON.stringify(morphs) : ''}`;
      T(`escarpins ${name} : modèle porté, avant-pied posé à plat, talon relevé`, !!r && r.id === id && r.bad === 0 && r.n > 40 && Math.abs(r.toe) < 1.6 && r.flat < 1.2 && r.ankle - r.ball > (id === 'pumps' ? 4.5 : 2.5),
        r ? `semelle avant à ${r.toe.toFixed(1)} cm du sol, plate à ${r.flat.toFixed(1)} cm près, cheville ${r.ankle.toFixed(1)} cm, orteils ${r.ball.toFixed(1)} cm` : 'absents');
    }
    if (full) await shot('escarpins');

    // ================= 4. hauts modelés : pièce portée, lingerie cachée dessous, matière ajourée peinte =================
    for (const sex of (full ? ['f', 'm'] : ['f'])) for (const cut of (full ? ['brassiere', 'crop', 'debardeur', 'tshirt', 'manches'] : ['tshirt'])) {
      await look({ ...base, sex, parts: parts({ top: P(cut, 'coton', '#c8203a') }) }); await sleep(900);
      const r = await E(() => ({ top: part('top'), bra: part('bra') }));
      T(`haut ${cut} (${sex === 'f' ? 'femme' : 'homme'}) : vraie pièce modelée portée, aucune lingerie dessinée dessous`, !!r.top && r.top.id.startsWith('top_' + cut) && r.top.finite && r.top.n > 1500 && !r.bra, r.top ? `${r.top.id}, ${r.top.n} sommets${r.bra ? ', soutien-gorge encore dessiné' : ''}` : 'absente');
    }
    if (full) {
      await look({ ...base, parts: parts({ top: P('tshirt', 'resille', '#101014') }) }); await sleep(900);
      const r = await E(() => ({ top: part('top'), bra: part('bra') }));
      T('haut en matière ajourée : coupe peinte, la lingerie choisie reste visible au travers', !r.top && !!r.bra && r.bra.id === 'bra_lace', JSON.stringify(r));
      await look({ ...base, parts: parts({ top: P('tshirt', 'coton', '#c8203a') }) }); await sleep(900); await shot('haut');
    }

    // ================= 5. lingerie : bonnets lisses (aucun relief, pli ni cône), sur plusieurs morphologies =================
    for (const id of (full ? ['bra_seamless', 'bra_triangle', 'bra_crop'] : ['bra_seamless'])) for (const morphs of (full ? [{}, { weight: 0.9 }, { weight: 0.1, muscle: 0.8 }, { stature: 0.9, hipsW: 0.8 }] : [{}])) {
      await look({ ...base, morphs, bra: { id, color: '#6fa8dc', finish: 'coton' } }); await sleep(900);
      const r = await E(() => ({ p: part('bra'), r: dome('bra') }));
      T(`${id}${Object.keys(morphs).length ? ' ' + JSON.stringify(morphs) : ''} : pièce modelée, bonnet régulier (ni cône ni creux)`, !!r.p && r.p.id === id && r.p.finite && !!r.r && r.r.n > 60 && r.r.rms < 1.45 && r.r.max < 6, r.r ? `écart à un dôme lisse : ${r.r.rms.toFixed(2)} mm en moyenne, ${r.r.max.toFixed(1)} mm au plus, sur ${r.r.n} sommets` : 'absente');
    }
    if (full) await shot('lingerie');

    // ================= 5 bis. couches et jonctions : pantalon sur culotte, haut sur short, jupe d'un seul tenant =================
    if (full) {
      await look({ ...base, parts: parts({ top: P('tshirt', 'coton', '#e8e4dc'), bottom: P('pantalon', 'jean', '#33405c') }) }); await sleep(900);
      let r = await E(() => ({ panty: part('panty'), top: part('top') }));
      T('pantalon opaque : la culotte est entièrement cachée (elle n\'est pas dessinée, donc aucune marque sous le tissu)', !r.panty && !!r.top, JSON.stringify(r));
      await look({ ...base, parts: parts({ top: P('aucun', 'coton', '#101014'), legs: P('collants', 'voile', '#101014') }) }); await sleep(900);
      r = await E(() => ({ panty: part('panty') }));
      T('collants voile sans pantalon : la culotte reste portée sous le collant', !!r.panty, JSON.stringify(r));
      for (const morphs of [{}, { weight: 0.9 }, { weight: 0.1, muscle: 0.8 }]) {
        await look({ ...base, morphs, parts: parts({ top: P('debardeur', 'coton', '#c8203a'), bottom: P('short', 'jean', '#33405c') }) }); await sleep(900);
        r = await E(() => { const c = NOVA.player.character, s = c.parts.short, t = c.parts.top; if (!s || !t) return null; const sa = s.mesh.geometry.attributes.position.array, ta = t.mesh.geometry.attributes.position.array;
          let yS = -9; for (let i = 1; i < sa.length; i += 3) if (sa[i] > yS) yS = sa[i];
          let worst = 9, n = 0; for (let i = 0; i < sa.length; i += 3) { if (sa[i + 1] < yS - 0.03) continue; const an = Math.atan2(sa[i], sa[i + 2]), rs = Math.hypot(sa[i], sa[i + 2]); let bd = 0.08, rt = null;
            for (let j = 0; j < ta.length; j += 3) { if (Math.abs(ta[j + 1] - sa[i + 1]) > 0.012) continue; let d = Math.abs(Math.atan2(ta[j], ta[j + 2]) - an); if (d > Math.PI) d = 2 * Math.PI - d; if (d < bd) { bd = d; rt = Math.hypot(ta[j], ta[j + 2]); } }
            if (rt !== null) { n++; if (rt - rs < worst) worst = rt - rs; } }
          return { n, mm: worst * 1000 }; });
        T(`haut porté sur un short${Object.keys(morphs).length ? ' ' + JSON.stringify(morphs) : ''} : le bas du haut passe devant la ceinture, sans être traversé`, !!r && r.n > 20 && r.mm > -1.5, r ? `marge la plus faible ${r.mm.toFixed(1)} mm sur ${r.n} points de la ceinture` : 'pièces absentes');
      }
      await shot('haut-short');
      await look({ ...base, outfit: { id: 'female_elegant01', color: '#ffffff' } }); await sleep(1200);
      r = await E(() => { const c = NOVA.player.character, o = c.parts.outfit; if (!o) return null; const g = o.mesh.geometry, a = g.attributes.position.array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, nm = c.skeleton.bones.map((b) => b.name);
        let n = 0, worst = 0; for (let v = 0; v < a.length / 3; v++) { if (Math.abs(a[v * 3]) > 0.008 || a[v * 3 + 1] < 0.55 || a[v * 3 + 1] > 0.74) continue; let l = 0, rr = 0, t = 0; for (let k = 0; k < 4; k++) { const w = sw[v * 4 + k], b = nm[si[v * 4 + k]] || ''; t += w; if (/_l$/.test(b)) l += w; else if (/_r$/.test(b)) rr += w; } n++; worst = Math.max(worst, Math.abs(l - rr) / (t || 1)); }
        return { n, worst }; });
      T('jupe : au milieu, le tissu suit les deux jambes à parts égales (un seul pan, pas de déchirure entre les jambes)', !!r && r.n > 8 && r.worst < 0.2, r ? `${r.n} sommets au milieu, écart gauche/droite le plus fort ${(r.worst * 100).toFixed(0)} %` : 'tenue absente');
      await E(() => NOVA.player.character.root && 0); await shot('jupe');
      await look({ ...base }); await sleep(600);
    }

    // ================= 6. changements rapides de tenue : la dernière demande est bien celle affichée =================
    if (full) {
      const seq = [['tshirt', 'coton'], ['crop', 'cuir'], ['aucun', 'coton'], ['manches', 'resille'], ['debardeur', 'coton'], ['brassiere', 'vinyle'], ['tshirt', 'dentelle'], ['manches', 'coton']];
      for (let k = 0; k < 24; k++) { const [cut, mat] = seq[k % seq.length]; await look({ ...base, bra: { id: ['bra_seamless', 'bra_lace', 'bra_crop'][k % 3], color: '#101014', finish: 'satin' }, footwear: { id: k % 2 ? 'pumps' : '', color: '#f2f0ee' }, parts: parts({ top: P(cut, mat), legs: k % 3 ? P('collants', 'resille') : N0 }) }); await sleep(40); }
      await sleep(1500);
      const r = await E(() => ({ top: part('top'), bra: part('bra'), shoes: part('shoes') }));
      T('24 changements rapides : tenue finale cohérente (haut à manches modelé, escarpins, pas de lingerie dessous)', !!r.top && r.top.id === 'top_manches' && r.top.finite && !r.bra && !!r.shoes && r.shoes.id === 'pumps', JSON.stringify({ top: r.top && r.top.id, bra: r.bra && r.bra.id, shoes: r.shoes && r.shoes.id }));
    }

    // ================= 7. marche avec un haut modelé, des collants résille et des escarpins =================
    if (full) {
      await look({ ...base, parts: parts({ top: P('tshirt', 'coton', '#c8203a'), legs: P('collants', 'resille') }), footwear: { id: 'pumps', color: '#101014' } }); await sleep(800);
      const p0 = await E(() => [NOVA.player.pos.x, NOVA.player.pos.z]);
      await E(() => NOVA.input.keys.add('KeyW')); await sleep(2500); await shot('marche'); await E(() => NOVA.input.keys.delete('KeyW')); await sleep(400);
      const r = await E((p0) => { const c = NOVA.player.character, m = c.parts.top.mesh, V = NOVA.player.pos.constructor, v = new V(); let bad = 0, hi = -1e9, lo = 1e9; c.root.updateMatrixWorld(true);
        for (let i = 0; i < m.geometry.attributes.position.count; i += 7) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (!Number.isFinite(v.x + v.y + v.z)) bad++; hi = Math.max(hi, v.y); lo = Math.min(lo, v.y); }
        return { d: Math.hypot(NOVA.player.pos.x - p0[0], NOVA.player.pos.z - p0[1]), bad, hi: hi - NOVA.player.pos.y, lo: lo - NOVA.player.pos.y }; }, p0);
      T('marche avec haut modelé, collants résille et escarpins : la pièce suit le corps', r.d > 1 && r.bad === 0 && r.lo > 0.6 && r.hi < 1.8, `${r.d.toFixed(1)} m parcourus, haut entre ${r.lo.toFixed(2)} et ${r.hi.toFixed(2)} m`);
    }
    await ctx.close();
  }

  // ================= 8. écran portrait : invitation à tourner le téléphone (le jeu se joue en paysage) =================
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url); await page.waitForFunction(() => window.NOVA, null, { timeout: 180000 }); await sleep(800);
    const r = await page.evaluate(() => { const e = document.getElementById('rotate'), s = getComputedStyle(e), b = e.getBoundingClientRect(); return { shown: s.display !== 'none' && s.visibility !== 'hidden', w: b.width, h: b.height, text: e.textContent }; });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '9-portrait.png') });
    ok('portrait : écran « tourne ton téléphone » affiché en plein écran, sans erreur', r.shown && r.w >= 380 && r.h >= 800 && /paysage/.test(r.text), `${Math.round(r.w)}×${Math.round(r.h)}`);
    await ctx.close(); }

  ok('aucune erreur de page ou de console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests de la phase 9 passent');
  process.exit(failed ? 1 : 0);
})();
