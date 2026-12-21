// Tests de la version 0.7.0, phase A (stabilisation du personnage et de la garde-robe) : node tests/phase8.test.js
// (NOVA_URL=https://… pour viser le site publié, SHOTS=dossier pour les captures)
// Rejoue en jeu, en format téléphone paysage : le moteur de couches, les coupes de mini-short, la lingerie seamless,
// la régularité de la résille, les escarpins (posture, appui à l'arrêt, en marche, assis), la reprise d'une tenue 0.6.1.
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
    const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `8-${profile}-${n}.png`) }); };
    const T = (name, cond, extra) => ok(`[${tag}] ${name}`, cond, extra);
    T('démarrage, version 0.7 ou plus', /^0\.([7-9]|\d\d)\./.test(await E(() => NOVA.version)) && await E(() => NOVA.profileName) === profile, await E(() => NOVA.version));

    await E(async () => {
      const V = NOVA.player.pos.constructor, v = new V(), w = new V();
      NOVA.clock = 13 * 60;
      window.W = await import(new URL('src/character/Wardrobe.js', location.href).href);
      window.lowY = () => { const c = NOVA.player.character; let lo = 1e9; c.root.updateMatrixWorld(true);
        for (const m of [c.mesh, c.parts.shoes?.mesh]) { if (!m || !m.visible) continue; const idx = m.geometry.index, seen = new Set(); for (let i = 0; i < idx.count; i++) seen.add(idx.array[i]);
          for (const i of seen) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < lo) lo = v.y; } } return lo - NOVA.player.pos.y; };
      window.boneY = (n) => { NOVA.player.character.bones[n].getWorldPosition(w); return w.y - NOVA.player.pos.y; };
      window.setLook = (o) => { const l = JSON.parse(JSON.stringify(NOVA.look)); Object.assign(l, o); NOVA.wardrobe.api.setLook(l); };
      window.place = (x, z, yaw) => { NOVA.player.teleport({ x, y: 0.15, z }, yaw); NOVA.rig.yaw = yaw; NOVA.rig.pitch = 0.1; };
      // étendue verticale d'une pièce portée, au repos (géométrie posée sur le corps courant, en mètres)
      window.span = (k) => { const m = NOVA.player.character.parts[k]?.mesh; if (!m || !m.visible) return null; const a = m.geometry.attributes.position.array; let lo = 1e9, hi = -1e9, wx = 0; for (let i = 0; i < a.length; i += 3) { if (a[i + 1] < lo) lo = a[i + 1]; if (a[i + 1] > hi) hi = a[i + 1]; if (Math.abs(a[i]) > wx) wx = Math.abs(a[i]); } return { lo, hi, wx, n: a.length / 3, id: NOVA.player.character.parts[k].pc.id, finite: a.every(Number.isFinite) }; };
      // régularité d'une trame : rapport entre le pas vertical des mailles (cellules par mètre) le plus fort et le plus faible, le long des arêtes assez hautes
      window.weave = (mesh, sel) => { const g = mesh.geometry, a = g.attributes.nvL.array, S = g.attributes.nvL.itemSize, p = g.attributes.position.array, ix = g.index.array, r = [];
        for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const i = ix[t + e], j = ix[t + (e + 1) % 3], dy = p[i * 3 + 1] - p[j * 3 + 1]; if (Math.abs(dy) < 0.004 || (sel && !(sel(i) && sel(j)))) continue; r.push((a[i * S + 2] - a[j * S + 2]) / dy); }
        r.sort((x, y) => x - y); return { n: r.length, p10: r[Math.floor(r.length * 0.1)], p50: r[Math.floor(r.length * 0.5)], p90: r[Math.floor(r.length * 0.9)] }; };
    });
    const look = (o) => E((o) => setLook(o), o);
    const place = (x, z, yaw) => E(([x, z, yaw]) => place(x, z, yaw), [x, z, yaw]);
    const walk = async (ms, fn) => { await E(() => NOVA.input.keys.add('KeyW')); const t0 = Date.now(); let r; while (Date.now() - t0 < ms) { await sleep(200); if (fn && (r = await fn())) break; } await E(() => NOVA.input.keys.delete('KeyW')); return r; };
    const until = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn)) return true; await sleep(150); } return false; };
    const base = { sex: 'f', morphs: {}, parts: { top: N0, bottom: N0, legs: N0, shoes: N0, gloves: N0 }, outfit: { id: '', color: '#ffffff' }, hose: { id: '', color: '#101014' }, footwear: { id: '', color: '#ffffff' },
      bra: { id: 'bra_lace', color: '#c8203a', finish: 'satin' }, panty: { id: 'panty_seamless', color: '#c8203a', finish: 'coton' } };
    const parts = (o) => ({ ...base.parts, ...o });

    // ================= 1. moteur de couches (logique centrale) =================
    if (full) {
      const d = await E(([base, N0]) => { const pcs = NOVA.player.character.constructor.assets?.pieces || null, L = (o) => W.normalizeLook({ ...JSON.parse(JSON.stringify(NOVA.look)), ...base, ...o });
        const all = new Proxy({}, { get: () => ({}), has: () => true }), D = (o) => W.dress(L(o), all).want, top = (cut, mat) => ({ ...base.parts, top: { cut, mat, color: '#101014' } });
        const ord = W.layers(L({ parts: { ...base.parts, legs: { cut: 'collants', mat: 'resille', color: '#101014' }, bottom: { cut: 'pantalon', mat: 'cuir', color: '#101014' }, top: { cut: 'tshirt', mat: 'coton', color: '#101014' }, gloves: { cut: 'courts', mat: 'cuir', color: '#101014' } } })).map((y) => y.slot || y.id || y.s);
        return { opaque: D({ parts: top('tshirt', 'coton') }).bra, topPiece: D({ parts: top('tshirt', 'coton') }).top, topSheer: D({ parts: top('tshirt', 'dentelle') }).top, sheer: D({ parts: top('tshirt', 'dentelle') }).bra, none: D({}).bra, male: D({ sex: 'm' }).bra,
          shortPanty: D({ parts: { ...base.parts, bottom: { cut: 'short', mat: 'jean', color: '#101014' } } }).panty, shorts: ['short', 'short_haut', 'short_ample', 'short_cyber'].map((c) => W.dress(L({ parts: { ...base.parts, bottom: { cut: c, mat: 'cuir', color: '#101014' } } }), all).short),
          hoseUnder: D({ hose: { id: 'hose_stockings', color: '#101014' }, parts: { ...base.parts, bottom: { cut: 'pantalon', mat: 'cuir', color: '#101014' } } }), hoseOpen: D({ hose: { id: 'hose_stockings', color: '#101014' } }),
          ord, shape: W.cutShape(W.SLOTS.find((s) => s.id === 'top').cuts.crop), sheerFn: [W.sheer('resille'), W.sheer('voile'), W.sheer('plumetis'), W.sheer('coton'), W.sheer('cuir')], mats: Object.keys(W.MATERIALS) }; }, [base, N0]);
      T('couches : un haut opaque est une pièce modelée qui cache la lingerie (aucun relief de dentelle sous le tissu)', d.opaque === '' && d.topPiece === 'top_tshirt' && d.topSheer === '', JSON.stringify([d.opaque, d.topPiece, d.topSheer]));
      T('couches : sous un haut ajouré ou sans haut, le soutien-gorge choisi reste visible', d.sheer === 'bra_lace' && d.none === 'bra_lace', `${d.sheer}, ${d.none}`);
      T('couches : silhouette masculine sans soutien-gorge', d.male === '', d.male);
      T('couches : la culotte disparaît sous un short modélisé', d.shortPanty === '', d.shortPanty);
      T('couches : quatre coupes de mini-short, quatre modèles distincts', new Set(d.shorts).size === 4 && d.shorts.every(Boolean), d.shorts.join(', '));
      T('couches : bas et porte-jarretelles masqués sous un pantalon, portés sinon', !d.hoseUnder.hose && !d.hoseUnder.belt && !!d.hoseOpen.hose && !!d.hoseOpen.belt, JSON.stringify([d.hoseUnder.hose, d.hoseOpen.hose, d.hoseOpen.belt]));
      T('couches : ordre peint collants → bas → haut → gants, six couches au plus', d.ord.length === 4 && d.ord.length <= 6, d.ord.join(' → '));
      T('coupes : chaque coupe porte sa géométrie (ourlet, manche, encolure)', d.shape.length === 5 && d.shape[0] > 4 && d.shape[3] > 0.3 && d.shape[4] > 0.5, d.shape.map((x) => +x.toFixed(2)).join(', '));
      T('matières : résille, voile et plumetis sont ajourés ; coton et cuir opaques', d.sheerFn.join() === 'true,true,true,false,false' && d.mats.includes('voile') && d.mats.includes('plumetis'), d.sheerFn.join());
    }

    // ================= 2. mini-shorts : de vrais shorts, jamais une culotte =================
    await place(4, 6, 0);
    await look({ ...base }); await sleep(1500);
    const panty = await E(() => span('panty'));
    T('culotte seamless portée et posée', !!panty && panty.finite && panty.n > 300 && panty.id === 'panty_seamless', panty ? `${panty.n} sommets` : 'absente');
    const cuts = full ? ['short', 'short_haut', 'short_ample', 'short_cyber'] : ['short', 'short_ample'], sp = {};
    for (const c of cuts) {
      await look({ ...base, parts: parts({ bottom: P(c, 'cuir', '#2a2c38') }) }); await sleep(1300);
      const s = sp[c] = await E(() => ({ s: span('short'), panty: !!NOVA.player.character.parts.panty?.mesh.visible }));
      T(`${c} : modèle porté, jambes plus longues que la culotte (${s.s ? ((panty.lo - s.s.lo) * 100).toFixed(1) : '?'} cm), culotte masquée`, !!s.s && s.s.finite && panty.lo - s.s.lo > 0.015 && s.s.hi - s.s.lo > 0.15 && !s.panty, s.s ? `${s.s.id}, hauteur ${((s.s.hi - s.s.lo) * 100).toFixed(1)} cm` : 'absent');
      if (full) await shot('short-' + c);
    }
    if (full) {
      T('taille haute : monte plus haut que le mini-short', sp.short_haut.s.hi - sp.short.s.hi > 0.02, `${((sp.short_haut.s.hi - sp.short.s.hi) * 100).toFixed(1)} cm`);
      T('short ample : plus large que le mini-short', sp.short_ample.s.wx - sp.short.s.wx > 0.004, `${((sp.short_ample.s.wx - sp.short.s.wx) * 100).toFixed(1)} cm par côté`);
      T('mini-short cyber : liserés lumineux actifs', await E(() => { const c = NOVA.player.character; return c.parts.short.pc.id === 'short_cyber' && c.parts.short.mesh.material.userData.accent.value.w > 0; }));
    }

    // ================= 3. lingerie seamless =================
    for (const [k, id] of (full ? [['bra', 'bra_seamless'], ['bra', 'bra_triangle'], ['bra', 'bra_crop'], ['panty', 'panty_high'], ['panty', 'panty_seamless']] : [['bra', 'bra_seamless']])) {
      await look({ ...base, [k]: { id, color: k === 'bra' ? '#101014' : '#ff7ab8', finish: 'satin' } }); await sleep(1200);
      const s = await E((k) => span(k), k);
      T(`lingerie ${id} : pièce modélisée portée`, !!s && s.id === id && s.finite && s.n > 250, s ? `${s.n} sommets` : 'absente');
    }
    if (full) await shot('lingerie');

    // ================= 4. résille : mailles régulières, sur la peau et sur la culotte =================
    for (const [sex, morphs] of (full ? [['f', {}], ['f', { weight: 0.9, hipsW: 0.9 }], ['m', { muscle: 0.8 }]] : [['f', {}]])) {
      await look({ ...base, sex, morphs, panty: { id: sex === 'f' ? 'panty_seamless' : 'panty_shorty', color: '#c8203a', finish: 'coton' }, parts: parts({ legs: P('collants', 'resille') }) }); await sleep(1500);
      const r = await E(() => { const c = NOVA.player.character, g = c.mesh.geometry.attributes.nvG.array, u = c.skinMat.userData.uniforms || null;
        const calf = weave(c.mesh, (i) => g[i * 3] > 1.15 && g[i * 3] < 1.9 && g[i * 3 + 1] < 0), thigh = weave(c.mesh, (i) => g[i * 3] > 2.15 && g[i * 3] < 2.85 && g[i * 3 + 1] < 0), pt = weave(c.parts.panty.mesh);
        return { calf, thigh, pt, over: c.parts.panty.mesh.material.userData.over.value.w }; });
      const name = `${sex === 'f' ? 'femme' : 'homme'}${Object.keys(morphs).length ? ' ' + JSON.stringify(morphs) : ''}`, q = (w) => w.p90 / w.p10;
      T(`résille régulière sur le mollet et la cuisse — ${name}`, r.calf.n > 200 && r.thigh.n > 200 && r.calf.p10 > 0 && r.thigh.p10 > 0 && q(r.calf) < 1.6 && q(r.thigh) < 1.6, `pas des mailles : mollet ×${q(r.calf).toFixed(2)}, cuisse ×${q(r.thigh).toFixed(2)}`);
      T(`mailles de même taille du mollet à la cuisse (losanges réguliers) — ${name}`, Math.abs(r.calf.p50 / r.thigh.p50 - 1) < 0.08, `${r.calf.p50.toFixed(0)} mailles/m au mollet, ${r.thigh.p50.toFixed(0)} à la cuisse`);
      T(`résille continue sur la culotte portée dessous — ${name}`, r.over > 0 && r.pt.n > 100 && r.pt.p10 > 0 && q(r.pt) < 1.6, `pas des mailles ×${q(r.pt).toFixed(2)}`);
      if (full && !Object.keys(morphs).length) await shot('resille-' + sex);
    }

    // ================= 5. escarpins : vrai talon, posture, appui =================
    await look({ ...base, parts: parts({ bottom: P('short_haut', 'cuir') }) }); await sleep(1300);
    const bare = await E(() => ({ ankle: boneY('foot_l'), ball: boneY('ball_l') }));
    for (const [id, minLift] of (full ? [['pumps', 0.04], ['pumps_low', 0.015]] : [['pumps', 0.04]])) {
      for (const morphs of (full && id === 'pumps' ? [{}, { weight: 0.9, hipsW: 0.9 }, { weight: 0.1, stature: 0.9 }] : [{}])) {
        await look({ ...base, morphs, footwear: { id, color: '#101014' }, parts: parts({ bottom: P('short_haut', 'cuir') }) }); await place(4, 6, 0); await sleep(1700);
        const s = await E(() => ({ heel: NOVA.player.character.parts.shoes?.pc.heel || 0, id: NOVA.player.character.parts.shoes?.pc.id, ankle: boneY('foot_l'), ball: boneY('ball_l'), low: lowY() })), z0 = await E(() => NOVA.player.pos.z);
        let lo = 9, hi = -9; await walk(2600, async () => { const y = await E(() => lowY()); lo = Math.min(lo, y); hi = Math.max(hi, y); });
        const moved = Math.abs(await E(() => NOVA.player.pos.z) - z0), name = `${id}${Object.keys(morphs).length ? ', morphologie ' + JSON.stringify(morphs) : ''}`;
        if (!Object.keys(morphs).length) T(`${name} : talon réel, cheville relevée de ${((s.ankle - bare.ankle) * 100).toFixed(1)} cm, pied sur la pointe`, s.id === id && s.heel > 0.2 && s.ankle - bare.ankle > minLift && s.ankle - s.ball > bare.ankle - bare.ball + minLift * 0.5, `inclinaison ${(s.heel * 57.3).toFixed(0)}°`);
        T(`${name} : appui au sol à l'arrêt`, s.low > -0.012 && s.low < 0.02, `point le plus bas ${(s.low * 100).toFixed(1)} cm`);
        T(`${name} : appui au sol en marche`, moved > 1 && lo > -0.03 && lo < 0.03, `${moved.toFixed(1)} m parcourus, point le plus bas entre ${(lo * 100).toFixed(1)} et ${(hi * 100).toFixed(1)} cm`);
        if (full && id === 'pumps' && !Object.keys(morphs).length) await shot('escarpins');
      }
    }
    if (full) {
      const h = await E(() => { const r = () => Math.random(); let bad = 0, hi = 0, lo = 0; for (let i = 0; i < 300; i++) { const l = W.randomLook(r, 'm'); if (/^(pumps|flats)/.test(l.footwear?.id || '')) bad++; } const P = NOVA.player.character.constructor; return { bad }; });
      T('passants masculins : jamais d\'escarpins', h.bad === 0, `${h.bad} sur 300`);
    }
    // assise en talons : banc de la place, deux cycles
    await look({ ...base, morphs: {}, footwear: { id: 'pumps', color: '#101014' }, parts: parts({ bottom: P('short_haut', 'cuir') }) }); await sleep(800);
    const seat = await E(() => { const all = NOVA.world.interactables.filter((i) => i.type === 'seat'), h = NOVA.world.home, b = NOVA.world.bar, vn = NOVA.world.venues || []; return all.findIndex((s) => !h.inside(s.pos) && !b.inside(s.pos) && !vn.some((q) => q.inside(s.pos)) && s.pos.y < 0.7); });
    const toSeat = () => E((i) => { const it = NOVA.world.interactables.filter((q) => q.type === 'seat')[i]; place(it.pos.x - Math.sin(it.yaw) * 1.0, it.pos.z - Math.cos(it.yaw) * 1.0, it.yaw + Math.PI); }, seat);
    for (let k = 0; k < 2; k++) {
      await toSeat(); await sleep(1500);
      await E(() => { NOVA.input.actQueued = true; }); const sat = await until(() => NOVA.player.seated && NOVA.player.seatIn >= 1); await sleep(1500);
      const a = await E(() => ({ low: lowY() + NOVA.player.pos.y, floor: 0.15 }));   /* niveau du sol de la place */
      if (k === 0 && full) await shot('assis-talons');
      await E(() => { NOVA.input.actQueued = true; }); const up = await until(() => !NOVA.player.seated); await sleep(900);
      const b = await E(() => ({ low: lowY(), en: NOVA.input.enabled, x: NOVA.player.pos.x, z: NOVA.player.pos.z }));
      let moved = 0; for (const q of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) { await E(([i, q]) => { NOVA.rig.yaw = NOVA.world.interactables.filter((it) => it.type === 'seat')[i].yaw + q; }, [seat, q]); await walk(800); const c = await E(() => ({ x: NOVA.player.pos.x, z: NOVA.player.pos.z })); moved = Math.max(moved, Math.hypot(c.x - b.x, c.z - b.z)); if (moved > 0.25) break; }
      T(`assise en escarpins, cycle ${k + 1} : assise, pieds au-dessus du sol, relevée, contrôle rendu`, sat && a.low - a.floor > -0.03 && a.low - a.floor < 0.12 && up && b.low > -0.02 && b.low < 0.03 && b.en && moved > 0.25, `assis : point le plus bas ${((a.low - a.floor) * 100).toFixed(1)} cm ; debout ${(b.low * 100).toFixed(1)} cm ; reparti de ${moved.toFixed(2)} m`);
    }

    // ================= 6. reprise d'une tenue 0.6.1 et garde-robe =================
    if (full) {
      const old = { sex: 'f', morphs: {}, bra: { id: 'bra_plain', color: '#f2f0ee', finish: 'coton' }, panty: { id: 'panty_plain', color: '#f2f0ee', finish: 'coton' }, footwear: { id: 'boots_ankle_f', color: '#ffffff' }, hose: { id: '', color: '#101014' }, outfit: { id: '', color: '#ffffff' },
        parts: { top: N0, bottom: P('short', 'jean', '#3a3f9c'), legs: P('collants', 'resille'), shoes: N0, gloves: N0 } };
      await look(old); await sleep(1500);
      const o = await E(() => { const c = NOVA.player.character; return { bra: c.parts.bra?.pc.id, braV: !!c.parts.bra?.mesh.visible, short: c.parts.short?.pc.id, shoes: c.parts.shoes?.pc.id, look: NOVA.look.bra.id + '/' + NOVA.look.panty.id + '/' + NOVA.look.parts.bottom.cut }; });
      T('tenue enregistrée en 0.6.1 : reprise telle quelle (soutien-gorge, mini-short, bottines)', o.bra === 'bra_plain' && o.braV && o.short === 'short_mini' && o.shoes === 'boots_ankle_f' && o.look === 'bra_plain/panty_plain/short', JSON.stringify(o));
      await E(() => NOVA.wardrobe.show('tenue')); await sleep(600);
      const ui1 = await E(() => document.querySelector('.wd-tabs').parentElement.parentElement.innerText);
      await E(() => NOVA.wardrobe.show('lingerie')); await sleep(600);
      const ui2 = await E(() => document.querySelector('.wd-tabs').parentElement.parentElement.innerText); await shot('garde-robe');
      await E(() => NOVA.wardrobe.hide());
      const need1 = ['Mini-short taille haute', 'Short ample', 'Mini-short cyber', 'Escarpins talons hauts'], need2 = ['Culotte seamless', 'Soutien-gorge seamless', 'Triangle seamless'];
      const miss = [...need1.filter((s) => !ui1.includes(s)), ...need2.filter((s) => !ui2.includes(s))];
      T('garde-robe : nouvelles coupes, escarpins et lingerie seamless proposés', miss.length === 0, miss.length ? 'manquants : ' + miss.join(', ') : '');
    }
    await ctx.close();
  }
  ok('aucune erreur de page ou de console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests de la phase 8 passent');
  process.exit(failed ? 1 : 0);
})();
