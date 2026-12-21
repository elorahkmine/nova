// Tests de la version 0.6.1 : node tests/phase7.test.js   (NOVA_URL=https://… pour viser le site publié, SHOTS=dossier pour les captures)
// Rejoue en jeu, en format téléphone paysage, le tableau de la passe de correction : marcher pieds nus, chaussé, en talons ;
// s'asseoir, se relever, répéter ; bras et mains ; sous-vêtements, collants, body, mini-short ; porte battante ; miroir ;
// entrer, sortir, changer de bâtiment. Profils Équilibré puis Performance, plusieurs morphologies.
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
const GROUND = 0.15, N0 = { cut: 'aucun', mat: 'coton', color: '#101014' };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = (process.env.NOVA_URL || `http://localhost:${server.address().port}/`) + '?zone=cite';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];

  for (const profile of ['balanced', 'performance']) {
    const full = profile === 'balanced', tag = full ? 'Équilibré' : 'Performance';
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript((prof) => { if (!localStorage.getItem('nova.settings')) localStorage.setItem('nova.settings', JSON.stringify({ profile: prof })); }, profile);
    await page.goto(url);
    await page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 180000 });
    const E = (fn, arg) => page.evaluate(fn, arg);
    const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `7-${profile}-${n}.png`) }); };
    const T = (name, cond, extra) => ok(`[${tag}] ${name}`, cond, extra);
    T('démarrage, version 0.6.1', /^0\.(6\.1|[7-9]\.|\d\d\.)/.test(await E(() => NOVA.version)) && await E(() => NOVA.profileName) === profile, await E(() => NOVA.version));

    // --- outils de mesure, dans la page ---
    await E(() => {
      const V = NOVA.player.pos.constructor, v = new V(), w = new V();
      NOVA.clock = 13 * 60;
      // point le plus bas du corps et des chaussures réellement dessinés (sommets après animation), par rapport au sol sous le joueur
      window.lowY = () => { const c = NOVA.player.character; let lo = 1e9; c.root.updateMatrixWorld(true);
        for (const m of [c.mesh, c.parts.shoes?.mesh]) { if (!m || !m.visible) continue; const idx = m.geometry.index, seen = new Set(); for (let i = 0; i < idx.count; i++) seen.add(idx.array[i]);
          for (const i of seen) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < lo) lo = v.y; } } return lo - NOVA.player.pos.y; };
      window.pelvisY = () => { NOVA.player.character.bones.pelvis.getWorldPosition(w); return w.y; };
      // marge latérale entre chaque main et le gabarit du tronc à sa hauteur (négative : la main est dans le corps)
      window.handGap = () => { const c = NOVA.player.character, p = new V(), out = []; c.root.updateMatrixWorld(true); c.model.worldToLocal(p.setFromMatrixPosition(c.bones.pelvis.matrixWorld));
        for (const sd of ['l', 'r']) { c.model.worldToLocal(v.setFromMatrixPosition(c.bones['hand_' + sd].matrixWorld)); v.x -= p.x; v.z -= p.z;
          const k = Math.round((v.y - c.girthY) / c.girthD - 0.5); out.push(k < 0 || k >= c.girth.length || Math.abs(v.z) > 0.2 ? 9 : Math.abs(v.x) - c.girth[k]); } return Math.min(...out); };
      window.setLook = (o) => { const l = JSON.parse(JSON.stringify(NOVA.look)); Object.assign(l, o); NOVA.wardrobe.api.setLook(l); };
      window.place = (x, z, yaw) => { NOVA.player.teleport({ x, y: 0.15, z }, yaw); NOVA.rig.yaw = yaw; NOVA.rig.pitch = 0.1; };
    });
    const look = (o) => E((o) => setLook(o), o);
    const place = (x, z, yaw) => E(([x, z, yaw]) => place(x, z, yaw), [x, z, yaw]);
    const walk = async (ms, fn) => { await E(() => NOVA.input.keys.add('KeyW')); const t0 = Date.now(); let r; while (Date.now() - t0 < ms) { await sleep(200); if (fn && (r = await fn())) break; } await E(() => NOVA.input.keys.delete('KeyW')); return r; };
    // le jeu peut tourner au ralenti (navigateur sans carte graphique) : on attend l'état, pas une durée fixe
    const until = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn)) return true; await sleep(150); } return false; };
    const base = { parts: { top: N0, bottom: N0, legs: N0, shoes: N0, gloves: N0 }, outfit: { id: '', color: '#ffffff' }, hose: { id: '', color: '#101014' } };

    // ================= 1. pieds, jambes, chaussures =================
    const feet = full
      ? [['f', '', {}], ['f', 'flats', {}], ['f', 'boots_ankle_f', {}], ['f', 'boots_overknee', { weight: 0.9, hipsW: 0.9 }], ['f', 'boots_ankle_f', { weight: 0.1, stature: 0.9 }], ['m', '', { weight: 0.85 }], ['m', 'shoes01', {}], ['m', 'boots_ankle_m', { muscle: 0.9 }]]
      : [['f', '', {}], ['f', 'boots_ankle_f', { weight: 0.8 }], ['m', 'shoes01', {}]];
    for (const [sex, fw, morphs] of feet) {
      await look({ ...base, sex, footwear: { id: fw, color: '#ffffff' }, morphs }); await place(4, 6, 0); await sleep(1600);
      const idle = await E(() => lowY()), x0 = await E(() => NOVA.player.pos.z);
      let lo = 9, hi = -9; await walk(2600, async () => { const y = await E(() => lowY()); lo = Math.min(lo, y); hi = Math.max(hi, y); });
      const moved = Math.abs(await E(() => NOVA.player.pos.z) - x0), name = `${sex === 'f' ? 'femme' : 'homme'}, ${fw || 'pieds nus'}${Object.keys(morphs).length ? ', morphologie ' + JSON.stringify(morphs) : ''}`;
      T(`pieds au sol à l'arrêt — ${name}`, idle > -0.012 && idle < 0.02, `point le plus bas ${(idle * 100).toFixed(1)} cm`);
      T(`pieds au sol en marche — ${name}`, moved > 1 && lo > -0.03 && lo < 0.03, `${moved.toFixed(1)} m parcourus, point le plus bas entre ${(lo * 100).toFixed(1)} et ${(hi * 100).toFixed(1)} cm`);
      if (fw === 'boots_ankle_f' && !morphs.weight) await shot('talons');
    }
    T('bottines à talon : la chaussure porte le pied (peau du pied retirée sous la tige)', await E(() => { const c = NOVA.player.character; return !!c.soles; }));

    // ================= 2. s'asseoir, se relever, répéter =================
    await look({ ...base, sex: 'f', footwear: { id: 'flats', color: '#ffffff' }, morphs: {} }); await sleep(800);
    const seats = await E(() => { const all = NOVA.world.interactables.filter((i) => i.type === 'seat'), id = (s) => all.indexOf(s), h = NOVA.world.home, b = NOVA.world.bar, vn = NOVA.world.venues || [];
      return [['banc de la place', all.find((s) => !h.inside(s.pos) && !b.inside(s.pos) && !vn.some((q) => q.inside(s.pos)) && s.pos.y < 0.7)], ['canapé du logement', all.find((s) => h.inside(s.pos))],
        ['tabouret du bar', all.find((s) => b.inside(s.pos) && s.pos.y > 0.8)], ['banquette du restaurant', all.find((s) => vn.some((q) => q.id === 'noodles' && q.inside(s.pos)) && s.pos.y < 0.7)]]
        .filter((x) => x[1]).map(([n, s]) => ({ n, i: id(s), y: s.pos.y })); });
    for (const s of (full ? seats : seats.slice(0, 2))) {
      await E((i) => { const it = NOVA.world.interactables.filter((q) => q.type === 'seat')[i]; place(it.pos.x - Math.sin(it.yaw) * 1.0, it.pos.z - Math.cos(it.yaw) * 1.0, it.yaw + Math.PI); }, s.i);
      await sleep(1500);
      const stand0 = await E(() => pelvisY() - NOVA.player.pos.y), cycles = full ? 3 : 2, res = [];
      for (let k = 0; k < cycles; k++) {
        const lab = await page.textContent('#btn-act');
        await E(() => { NOVA.input.actQueued = true; }); await until(() => NOVA.player.seated && NOVA.player.seatIn >= 1); await sleep(1500);
        const a = await E(() => ({ seated: NOVA.player.seated, low: lowY() + NOVA.player.pos.y, floor: NOVA.player.pos.y - (NOVA.player.seat?.seatH ?? 0), pel: pelvisY(), sy: NOVA.player.seat?.pos.y ?? 0, lab: document.getElementById('btn-act').textContent }));
        if (k === 0) await shot('assis-' + s.i);
        await E(() => { NOVA.input.actQueued = true; }); const up = await until(() => !NOVA.player.seated); await sleep(900);
        const b = await E(() => ({ seated: NOVA.player.seated, pel: pelvisY() - NOVA.player.pos.y, low: lowY(), ground: NOVA.player.onGround, up: true, anim: NOVA.player.character.current, en: NOVA.input.enabled, blocked: NOVA.world.blocked(NOVA.player.pos), z: NOVA.player.pos.z, x: NOVA.player.pos.x }));
        // contrôle rendu : on repart aussitôt. Devant un comptoir ou une table, « droit devant » est occupé par le meuble : on essaie les quatre directions
        let moved = 0; for (const q of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
          await E(([i, q]) => { NOVA.rig.yaw = NOVA.world.interactables.filter((it) => it.type === 'seat')[i].yaw + q; }, [s.i, q]);
          await walk(800); const c = await E(() => ({ x: NOVA.player.pos.x, z: NOVA.player.pos.z })); moved = Math.max(moved, Math.hypot(c.x - b.x, c.z - b.z)); if (moved > 0.25) break; }
        b.up = up; res.push({ lab, a, b, moved });
        await E((i) => { const it = NOVA.world.interactables.filter((q) => q.type === 'seat')[i]; place(it.pos.x - Math.sin(it.yaw) * 1.0, it.pos.z - Math.cos(it.yaw) * 1.0, it.yaw + Math.PI); }, s.i); await sleep(900);
      }
      const A = res.map((r) => r.a), B = res.map((r) => r.b);
      T(`${s.n} : « S'asseoir » proposé, puis « Se lever » (${cycles} cycles)`, res.every((r) => /asseoir/i.test(r.lab) && r.a.seated && /lever/i.test(r.a.lab)), res[0].lab);
      T(`${s.n} : assis, les pieds ne traversent pas le sol`, A.every((a) => a.low - GROUND > -0.03), A.map((a) => ((a.low - GROUND) * 100).toFixed(1) + ' cm').join(', '));
      T(`${s.n} : assis, le bassin repose sur l'assise`, A.every((a) => a.pel - a.sy > 0.02 && a.pel - a.sy < 0.3), A.map((a) => ((a.pel - a.sy) * 100).toFixed(0) + ' cm au-dessus').join(', '));
      T(`${s.n} : relevé, debout au sol, posture d'origine retrouvée`, B.every((b) => b.up && !b.seated && b.ground && !b.blocked && Math.abs(b.pel - stand0) < 0.04 && b.low > -0.03), B.map((b) => `bassin ${(b.pel * 100).toFixed(0)} cm (départ ${(stand0 * 100).toFixed(0)})`).join(', '));
      T(`${s.n} : relevé, animation de repos et contrôle immédiat`, B.every((b) => b.en) && res.every((r) => r.moved > 0.25), B.map((b) => b.anim).join(', ') + ' ; ' + res.map((r) => r.moved.toFixed(2) + ' m').join(', '));
    }

    // ================= 3. bras et mains =================
    for (const [sex, morphs] of full ? [['f', {}], ['f', { weight: 0.95, hipsW: 1 }], ['f', { weight: 0.05 }], ['m', { muscle: 1, weight: 0.8 }], ['m', {}]] : [['f', { weight: 0.95, hipsW: 1 }], ['m', {}]]) {
      await look({ ...base, sex, footwear: { id: '', color: '#ffffff' }, morphs }); await place(4, 6, 0); await sleep(2200);
      const idle = await E(() => handGap()); let lo = 9; await walk(2400, async () => { lo = Math.min(lo, await E(() => handGap())); });
      T(`mains hors du corps — ${sex === 'f' ? 'femme' : 'homme'} ${JSON.stringify(morphs)}`, idle > 0.015 && lo > -0.005, `marge à l'arrêt ${(idle * 100).toFixed(1)} cm, minimum en marche ${(lo * 100).toFixed(1)} cm`);
    }

    // ================= 6-7. couches de vêtements, lingerie, collants, body, mini-short =================
    const wear = async (o) => { await look({ ...base, sex: 'f', morphs: {}, footwear: { id: '', color: '#ffffff' }, ...o, parts: { ...base.parts, ...(o.parts || {}) } }); await sleep(1200);
      return E(() => { const c = NOVA.player.character, P = c.parts, u = (s) => P[s] && { id: P[s].id, flat: P[s].mesh.material.userData.flat?.value, over: P[s].mesh.material.userData.over?.value.w, pat: P[s].mesh.material.userData.pat?.value, rough: P[s].mesh.material.roughness, col: P[s].mesh.material.color.getHexString(), n: P[s].mesh.geometry.attributes.position.count };
        const g = c.skinMat.userData.cloth.uGarb.value;
        return { bra: u('bra'), panty: u('panty'), short: u('short'), hose: u('hose'), pelvis: g[5].w, thigh: g[6].w, chest: g[0].w, pelvisCol: [g[5].x, g[5].y, g[5].z].map((q) => +q.toFixed(3)) }; }); };
    await place(4, 6, 0);
    const bare = await wear({ bra: { id: 'bra_plain', color: '#f2f0ee', finish: 'coton' }, panty: { id: 'panty_plain', color: '#f2f0ee', finish: 'coton' } });
    T('sous-vêtements : soutien-gorge et culotte modelés portés sur le corps', bare.bra?.id === 'bra_plain' && bare.panty?.id === 'panty_plain' && bare.bra.flat === 0 && !bare.pelvis, JSON.stringify([bare.bra?.id, bare.panty?.id]));
    await shot('lingerie');
    const mats = []; for (const fin of ['coton', 'satin', 'dentelle', 'resille', 'vinyle']) mats.push((await wear({ bra: { id: 'bra_top', color: '#c8203a', finish: fin }, panty: { id: 'panty_shorty', color: '#c8203a', finish: fin } })).panty);
    T('lingerie : cinq matières distinctes (coton, satin, dentelle, résille, vinyle), pas un même brillant partout', new Set(mats.map((m) => m.rough + '/' + m.pat)).size === 5 && mats[0].rough > 0.8 && mats[4].rough < 0.2, mats.map((m) => `rugosité ${m.rough}, motif ${m.pat}`).join(' | '));
    const tights = await wear({ panty: { id: 'panty_lace', color: '#c8203a', finish: 'satin' }, bra: { id: 'bra_lace', color: '#c8203a', finish: 'satin' }, parts: { legs: { cut: 'collants', mat: 'resille', color: '#101014' } } });
    T('collants résille : la culotte reste portée dessous, les mailles passent par-dessus', tights.panty?.id === 'panty_lace' && tights.panty.over === 1 && tights.panty.flat === 0 && tights.pelvis === 1 && tights.thigh === 1);
    await shot('collants');
    const opaque = await wear({ parts: { legs: { cut: 'collants', mat: 'coton', color: '#2a2c38' } } });
    T('collants opaques : la culotte ne garde que son relief, dans la matière du collant', opaque.panty && opaque.panty.flat === 1 && opaque.panty.col === '2a2c38', JSON.stringify(opaque.panty));
    const body = await wear({ parts: { top: { cut: 'body', mat: 'satin', color: '#9a5bff' }, bottom: { cut: 'pantalon', mat: 'cuir', color: '#101014' } } });
    const black = await E(() => { const c = new (NOVA.player.character.skinMat.color.constructor)('#101014'); return [c.r, c.g, c.b].map((q) => +q.toFixed(3)); });
    T('body + pantalon : le pantalon passe par-dessus le body au bassin, le soutien-gorge reste dessous', body.pelvis === 1 && body.pelvisCol.join() === black.join() && body.chest === 1 && body.bra && body.bra.flat === 1, JSON.stringify(body.pelvisCol));
    const sj = await wear({ parts: { top: { cut: 'body', mat: 'satin', color: '#9a5bff' }, bottom: { cut: 'short', mat: 'jean', color: '#3a5a9c' } } });
    const sc = await wear({ parts: { legs: { cut: 'collants', mat: 'resille', color: '#101014' }, bottom: { cut: 'short', mat: 'cuir', color: '#7a1420' } } });
    const sk = await wear({ parts: { bottom: { cut: 'short', mat: 'coton', color: '#e8e8f0' } } });
    T('mini-short : une vraie pièce modelée (et non la culotte agrandie)', sj.short?.id === 'short_mini' && sj.short.n > 600 && !sj.panty && sj.short.id !== bare.panty.id, `${sj.short?.n} sommets`);
    T('mini-short : denim, cuir et tissu distincts', sj.short.pat === 3 && sc.short.pat === 0 && sc.short.rough < 0.5 && sk.short.rough > 0.8 && new Set([sj.short.col, sc.short.col, sk.short.col]).size === 3, [sj, sc, sk].map((s) => `rugosité ${s.short.rough}, motif ${s.short.pat}`).join(' | '));
    T('mini-short : porté par-dessus le body et les collants', sj.chest === 1 && sc.thigh === 1 && !!sc.short);
    await shot('mini-short');
    if (full) for (const morphs of [{ weight: 0.95, hipsW: 1 }, { weight: 0.05 }]) {
      const s = await wear({ morphs, parts: { bottom: { cut: 'short', mat: 'jean', color: '#3a5a9c' } } });
      const fit = await E(() => { const c = NOVA.player.character, m = c.parts.short.mesh, V = NOVA.player.pos.constructor, v = new V(); let lo = 9, hi = -9, w = 0; c.root.updateMatrixWorld(true);
        for (let i = 0; i < m.geometry.attributes.position.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); w = Math.max(w, Math.abs(v.x - NOVA.player.pos.x)); } return { lo: lo - 0.15, hi: hi - 0.15, w, hip: pelvisY() - 0.15 }; });
      T(`mini-short : suit la morphologie ${JSON.stringify(morphs)}`, !!s.short && fit.hi > fit.hip && fit.lo < fit.hip - 0.12 && fit.lo > 0.45, `de ${(fit.lo * 100).toFixed(0)} à ${(fit.hi * 100).toFixed(0)} cm, demi-largeur ${(fit.w * 100).toFixed(0)} cm`);
    }
    await look({ ...base, sex: 'f', morphs: {}, footwear: { id: 'flats', color: '#ffffff' } });

    // ================= 4. porte battante du logement =================
    const H = await E(() => { const h = NOVA.world.home; return { x: h.door.x, z: h.door.z }; });
    await place(H.x, H.z + 1.3, 0); await sleep(1500);
    const closed = await E(() => ({ open: NOVA.world.home.entry.open, blocked: NOVA.world.blocked({ x: NOVA.world.home.door.x, y: 0.2, z: NOVA.world.home.door.z - 0.15 }), lab: document.getElementById('btn-act').textContent }));
    await walk(1500); const zc = await E(() => NOVA.player.pos.z);
    T('porte fermée : elle arrête le joueur, « Ouvrir la porte » est proposé', closed.open === 0 && closed.blocked && /Ouvrir la porte/.test(closed.lab) && zc > H.z + 0.2, `joueur arrêté à ${(zc - H.z).toFixed(2)} m`);
    await place(H.x, H.z + 1.3, 0); await sleep(600);
    await page.tap('#btn-act'); const angles = []; for (let k = 0; k < 8; k++) { await sleep(150); angles.push(await E(() => { const e = NOVA.world.home.entry; return [e.open, e.angle]; })); }
    await until(() => NOVA.world.home.entry.open > 0.97, 9000);
    const opened = await E(() => { const e = NOVA.world.home.entry; return { open: e.open, angle: e.angle, lab: document.getElementById('btn-act').textContent }; });
    T('porte : pivote progressivement autour de ses charnières jusqu\'à 90°', angles.some(([o]) => o > 0.05 && o < 0.95) && opened.open > 0.97 && Math.abs(Math.abs(opened.angle) - Math.PI / 2) < 0.06, `angle final ${(opened.angle * 180 / Math.PI).toFixed(0)}°, étapes ${angles.map(([o]) => o.toFixed(2)).join(' ')}`);
    await shot('porte-ouverte');
    const inHome = await walk(9000, () => E(() => NOVA.world.home.inside(NOVA.player.pos) && NOVA.player.pos.z < NOVA.world.home.door.z - 1.55));
    T('porte ouverte : on entre à pied dans le logement', !!inHome);
    await E(() => { NOVA.rig.yaw = Math.PI; NOVA.player.yaw = Math.PI; }); await sleep(900);
    const labIn = await page.textContent('#btn-act');
    await page.tap('#btn-act'); await until(() => NOVA.world.home.entry.open < 0.03, 9000);
    const reclosed = await E(() => ({ open: NOVA.world.home.entry.open, blocked: NOVA.world.blocked({ x: NOVA.world.home.door.x, y: 0.2, z: NOVA.world.home.door.z - 0.15 }) }));
    T('porte : se referme depuis l\'intérieur et barre de nouveau le passage', /Fermer la porte/.test(labIn) && reclosed.open < 0.03 && reclosed.blocked, labIn);
    await page.tap('#btn-act'); await until(() => NOVA.world.home.entry.open > 0.97, 9000);
    const outHome = await walk(9000, () => E(() => !NOVA.world.home.inside(NOVA.player.pos) && NOVA.player.pos.z > NOVA.world.home.door.z + 1));
    T('porte : rouverte de l\'intérieur, on ressort à pied', !!outHome);

    // ================= 5. miroir =================
    const mir = await E(() => { const i = NOVA.world.interactables.find((q) => q.type === 'mirror'), m = NOVA.world.home.mirror; place(i.pos.x + 0.5, i.pos.z, Math.PI / 2);
      return { q: m.quality, rt: m.getRenderTarget ? [m.getRenderTarget().width, m.getRenderTarget().height, m.getRenderTarget().samples] : null, type: m.type }; });
    await sleep(1500);
    T('miroir : vrai reflet, définition adaptée au profil', mir.type === 'Reflector' && mir.rt && mir.rt[0] === mir.q.w && mir.rt[1] === mir.q.h && (full ? mir.q.w >= 512 && mir.rt[2] >= 4 : mir.q.w >= 384), JSON.stringify(mir.rt));
    await shot('miroir');
    await page.tap('#btn-act'); await sleep(1800);
    T('miroir : ouvre la personnalisation du corps', await E(() => NOVA.wardrobe.open && NOVA.wardrobe.tab === 'corps'));
    await page.tap('#wd-close'); await sleep(500);

    // ================= 8. entrer, sortir, changer de bâtiment =================
    const places = await E(() => [...NOVA.world.venues.map((v, i) => ({ n: v.name, i, e: [v.entry.x, v.entry.z], s: [v.spot.x, v.spot.z], yaw: v.yawIn })),
      { n: 'SYNTH//BAR', i: -1, e: [NOVA.world.bar.door.x - 1.8, NOVA.world.bar.door.z], s: [NOVA.world.bar.door.x + 1.8, NOVA.world.bar.door.z], yaw: -Math.PI / 2 }]);
    T('audit : quatre lieux publics visitables en plus du logement', places.length === 4 && await E(() => NOVA.world.lots.length === 14 && NOVA.world.lots.filter((l) => l.use).length === 5));
    for (const v of (full ? places : places.slice(0, 2))) {
      const inside = (i) => E((i) => (i < 0 ? NOVA.world.bar : NOVA.world.venues[i]).inside(NOVA.player.pos), i);
      const ox = v.e[0] + (v.e[0] - v.s[0]) * 0.9, oz = v.e[1] + (v.e[1] - v.s[1]) * 0.9;
      await place(ox, oz, v.yaw); await sleep(700);
      const wasOut = !(await inside(v.i));
      const entered = await walk(14000, async () => (await inside(v.i)) && await E(([x, z]) => Math.hypot(NOVA.player.pos.x - x, NOVA.player.pos.z - z) > 4.5, [ox, oz]));
      const st = await E(() => ({ blocked: NOVA.world.blocked(NOVA.player.pos), y: NOVA.player.pos.y, ground: NOVA.player.onGround }));
      T(`${v.n} : on entre à pied par la porte`, wasOut && !!entered && !st.blocked && st.ground && Math.abs(st.y - GROUND) < 0.05);
      await sleep(700); await shot('lieu-' + (v.i < 0 ? 'bar' : v.i));
      T(`${v.n} : intérieur aménagé (sièges, comptoir ou cabine, personnel)`, await E((i) => { const q = i < 0 ? NOVA.world.bar : NOVA.world.venues[i]; return q.npcSpots.length >= 1 && NOVA.world.interactables.some((it) => (it.type === 'seat' || it.type === 'dressing') && q.inside(it.pos)); }, v.i));
      T(`${v.n} : caméra à l'intérieur, sous le plafond`, await E(() => NOVA.gfx.camera.position.y < 4.6 && NOVA.gfx.camera.position.y > 0.3), await E(() => NOVA.gfx.camera.position.y.toFixed(2)));
      await E((yaw) => { NOVA.rig.yaw = yaw + Math.PI; }, v.yaw); await sleep(500);
      const left = await walk(16000, async () => !(await inside(v.i)) && await E(([x, z]) => Math.hypot(NOVA.player.pos.x - x, NOVA.player.pos.z - z) < 2.5, [ox, oz]));
      T(`${v.n} : on ressort à pied`, !!left);
    }
    if (full) {
      const b = await E(() => { const it = NOVA.world.interactables.find((q) => q.type === 'dressing' && q.label.startsWith('Essayer')); place(it.stand.x, it.stand.z, it.camYaw); return { x: it.stand.x, z: it.stand.z }; }); await sleep(1200);
      const lab = await page.textContent('#btn-act'); await page.tap('#btn-act'); await sleep(2000);
      T('boutique : la cabine d\'essayage ouvre la garde-robe', /Essayer/.test(lab) && await E(() => NOVA.wardrobe.open && NOVA.wardrobe.tab === 'tenue'), lab);
      await shot('cabine'); await page.tap('#wd-close'); await sleep(500);
      T('boutique : fermeture, contrôle rendu sur place', await E(([x, z]) => NOVA.input.enabled && Math.hypot(NOVA.player.pos.x - x, NOVA.player.pos.z - z) < 0.2, [b.x, b.z]));
    }
    await ctx.close();
  }

  ok('aucune erreur pendant les deux sessions', errors.length === 0, errors.slice(0, 4).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
