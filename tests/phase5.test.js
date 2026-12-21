// Tests de la version 0.5.1 : node tests/phase5.test.js   (NOVA_URL=https://… pour viser le site publié)
// Vérifie en jeu : lingerie modelée, réglages extrêmes (taille adulte, peau sous le tissu), silhouettes types, tenues enregistrées, anciennes sauvegardes.
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let failed = 0;
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'ECHEC') + ' ' + name + (extra !== '' ? '  (' + extra + ')' : '')); if (!cond) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = (process.env.NOVA_URL || `http://localhost:${server.address().port}/`) + '?zone=cite';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  const ready = () => page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 120000 });
  const E = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const chip = (text, nth = 0) => page.locator('#wardrobe .wd-body button', { hasText: new RegExp('^' + text + '$') }).nth(nth).tap();
  const slide = (id, v) => E(([id, v]) => { const r = document.querySelector(`#wardrobe [data-morph=${id}]`); if (!r) return false; r.value = v; r.dispatchEvent(new Event('input')); return true; }, [id, v]);

  await page.goto(url); await ready();
  ok('démarrage sans erreur', errors.length === 0, errors.join(' | '));
  const parts = () => E(() => { const c = NOVA.player.character; return { ids: Object.fromEntries(Object.entries(c.parts).map(([k, v]) => [k, v.id])), safety: c.safety, painted: c.skinMat.userData.cloth.uUnder.value.w, H: c.bodyHeight * c.unit, tris: c.mesh.geometry.index.count / 3 }; });
  const allBody = (v) => E((v) => { for (const r of document.querySelectorAll('#wardrobe [data-morph]')) { r.value = v; r.dispatchEvent(new Event('input')); } }, v);

  // --- lingerie modelée (silhouette féminine) ---
  await page.tap('#btn-wardrobe'); await sleep(400); await chip('Féminine'); await sleep(500);
  await E(() => document.getElementById('wd-zero').click()); await sleep(300);
  await page.tap('[data-tab=tenue]'); await sleep(200); await chip('T-shirt & jean slim'); await sleep(500);
  let s = await parts();
  ok('sous une tenue couvrante, la lingerie n\'est pas dessinée', s.ids.outfit === 'female_casual01' && !s.ids.bra && !s.ids.panty && s.painted === 0, JSON.stringify(s.ids));
  await page.tap('[data-tab=lingerie]'); await sleep(500);
  s = await parts();
  const look0 = await E(() => NOVA.look.outfit.id);
  ok('onglet Lingerie : aperçu sans la tenue, la tenue reste enregistrée', !s.ids.outfit && s.ids.bra === 'bra_plain' && s.ids.panty === 'panty_plain' && await E(() => NOVA.look.panty.color === NOVA.look.bra.color) && look0 === 'female_casual01', JSON.stringify(s.ids));
  ok('lingerie = pièces modelées, plus aucun sous-vêtement peint', s.safety === false && s.painted === 0);
  s = await E(() => ({ h3: [...document.querySelectorAll('#wardrobe .wd-body h3')].map((h) => h.textContent), sets: document.querySelectorAll('#wardrobe [data-set]').length, chips: document.querySelectorAll('#wardrobe .wd-body .wd-chip').length }));
  ok('choix proposés : soutien-gorge, culotte, bas, ensembles coordonnés', ['Soutien-gorge', 'Culotte', 'Bas'].every((t) => s.h3.includes(t)) && s.sets >= 5, `${s.sets} ensembles, ${s.chips} choix`);
  await chip('Dentelle noire'); await sleep(500);
  s = await E(() => { const c = NOVA.player.character, l = NOVA.look, m = c.parts.bra.mesh.material; return { bra: c.parts.bra.id, panty: c.parts.panty.id, lb: l.bra, lp: l.panty, pat: m.userData.pat.value, col: m.color.getHexString(), skinned: c.parts.bra.mesh.skeleton === c.skeleton }; });
  ok('ensemble coordonné « Dentelle noire » : modèles, couleur et matière', s.bra === 'bra_lace' && s.panty === 'panty_lace' && s.lb.color === '#101014' && s.lp.finish === 'dentelle' && s.pat === 2 && s.skinned, JSON.stringify(s.lb));
  await chip('Push-up à nœud'); await sleep(300); await chip('Satin', 0); await sleep(200);
  await E(() => document.querySelector('#wardrobe .wd-sw[data-v="#c8203a"]').click()); await sleep(300);
  s = await E(() => ({ b: NOVA.look.bra, p: NOVA.look.panty }));
  ok('chaque pièce se règle séparément (modèle, matière, couleur)', s.b.id === 'bra_bow' && s.b.finish === 'satin' && s.b.color === '#c8203a' && s.p.id === 'panty_lace' && s.p.color === '#101014', JSON.stringify(s));
  await E(() => document.getElementById('wd-match').click()); await sleep(300);
  ok('« assortir » reporte couleur et matière sur la culotte', await E(() => NOVA.look.panty.color === '#c8203a' && NOVA.look.panty.finish === 'satin'));
  await chip('Bas & porte-jarretelles'); await sleep(600);
  s = await parts();
  ok('bas et porte-jarretelles modelés', s.ids.hose === 'hose_stockings' && s.ids.belt === 'hose_belt');
  await sleep(1500); await shot('p5-lingerie');

  // --- réglages extrêmes : le corps reste adulte et la peau reste sous le tissu ---
  const poke = () => E(async () => {      // plus grande avancée de la peau « repliée » au-delà du tissu, en mm (négatif = sous le tissu)
    const weld = (await import('./src/character/Human.js')).HumanAssets.data.weld, c = NOVA.player.character, bp = c.mesh.geometry.attributes.position.array, bn = c.mesh.geometry.attributes.normal.array, D = c.parts.bra, tk = D && D.pc.tuck; if (!tk) return null;
    const gp = D.mesh.geometry.attributes.position.array, set = new Set(tk); let worst = -1e9, n = 0;
    for (let r = 0; r < bp.length / 3; r++) { if (r >= weld.length || !set.has(weld[r])) continue; n++;
      let best = 1e9, bx = 0, by = 0, bz = 0; for (let j = 0; j < gp.length; j += 3) { const dx = gp[j] - bp[r * 3], dy = gp[j + 1] - bp[r * 3 + 1], dz = gp[j + 2] - bp[r * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; bx = dx; by = dy; bz = dz; } }
      const side = -(bx * bn[r * 3] + by * bn[r * 3 + 1] + bz * bn[r * 3 + 2]); if (side > worst) worst = side; }
    return { mm: worst * 1000, n };
  });
  await page.tap('[data-tab=corps]'); await sleep(300); await chip('Féminine'); await page.tap('[data-tab=lingerie]'); await sleep(300); await chip('Classique blanc'); await page.tap('[data-tab=corps]'); await sleep(300);
  const worn = await E(() => { const l = JSON.parse(JSON.stringify(NOVA.look)), b = JSON.parse(JSON.stringify(l)); b.outfit.id = ''; for (const k in b.parts) b.parts[k].cut = 'aucun'; NOVA.wardrobe.api.setLook(b); return l; }); await sleep(400);   // en lingerie seule pour mesurer
  const h0 = (await parts()).H;
  await allBody(1); await sleep(500); const hi = await parts(), pk1 = await poke(); await shot('p5-extreme-max');
  await allBody(-1); await sleep(500); const lo = await parts(), pk2 = await poke(); await shot('p5-extreme-min');
  ok('tous les curseurs au maximum : taille adulte plausible', hi.H <= 1.881 && hi.H > h0, `${h0.toFixed(2)} m → ${hi.H.toFixed(2)} m`);
  ok('tous les curseurs au minimum : taille adulte (pas de silhouette enfantine)', lo.H >= 1.499, `${lo.H.toFixed(2)} m`);
  ok('aux extrêmes, la peau ne dépasse pas du soutien-gorge', pk1 && pk2 && pk1.mm < 3 && pk2.mm < 3, pk1 && pk2 ? `max ${pk1.mm.toFixed(1)} mm / min ${pk2.mm.toFixed(1)} mm sur ${pk1.n} sommets` : 'mesure impossible');
  s = await E(async () => { const M = await import('./src/character/Morphs.js'); const w = M.morphWeights(Object.fromEntries(M.SLIDERS.filter((x) => x.tab === 'corps').map((x) => [x.id, 1])), 'f'); return { max: Math.max(...w.map((x) => x[1])), n: w.length }; });
  await E((w) => NOVA.wardrobe.api.setLook({ ...NOVA.look, outfit: w.outfit, parts: w.parts }), worn); await sleep(300);
  ok('amplitude des curseurs du corps bornée', s.max <= 0.8 + 1e-9 && s.n > 30, `${s.n} formes, poids maximal ${s.max}`);

  // --- silhouettes types ---
  await E(() => document.getElementById('wd-zero').click()); await sleep(300);
  await page.tap('[data-tab=visage]'); await sleep(300); await slide('noseW', 0.5); await page.tap('[data-tab=corps]'); await sleep(300);
  s = await E(() => document.querySelectorAll('#wardrobe [data-preset]').length);
  await page.locator('#wardrobe [data-preset=Sablier]').tap(); await sleep(400);
  const pr = await E(() => ({ m: NOVA.look.morphs, on: document.querySelector('#wardrobe [data-preset=Sablier]').classList.contains('on'), slider: +document.querySelector('#wardrobe [data-morph=waist]').value }));
  ok('silhouettes types : « Sablier » règle le corps sans toucher au visage', s >= 6 && pr.m.waist === -0.8 && pr.m.bust === 0.6 && pr.m.noseW === 0.5 && pr.on && pr.slider === -0.8, `${s} silhouettes`);
  await slide('waist', -0.2); await sleep(200);
  ok('personnalisation libre après une silhouette type', await E(() => NOVA.look.morphs.waist === -0.2 && NOVA.look.morphs.bust === 0.6));

  // --- tenues enregistrées : la lingerie en fait partie ---
  await page.tap('[data-tab=tenues]'); await sleep(200); await page.tap('#wd-save-outfit'); await sleep(300);
  await page.tap('[data-tab=lingerie]'); await sleep(300); await chip('Sport'); await sleep(300);
  await page.tap('[data-tab=tenues]'); await sleep(200); await page.locator('#wardrobe [data-wear]').last().tap(); await sleep(400);
  s = await E(() => ({ b: NOVA.look.bra.id, o: NOVA.look.outfit.id, saved: NOVA.wardrobe.api.getOutfits().at(-1) }));
  ok('une tenue enregistrée retient aussi la lingerie', s.b === 'bra_plain' && s.o === 'female_casual01' && s.saved.bra && s.saved.panty && s.saved.hose, s.b);
  await page.tap('#wd-close'); await sleep(500);
  s = await parts();
  ok('en quittant le vestiaire, la tenue est de nouveau portée', s.ids.outfit === 'female_casual01' && !s.ids.bra);
  const kept = await E(() => JSON.stringify(NOVA.look));
  await E(() => NOVA.save()); await sleep(400); await page.reload(); await ready();
  ok('lingerie et morphologie retrouvées après rechargement', await E((k) => JSON.stringify(NOVA.look) === k, kept));

  // --- silhouette masculine ---
  await page.tap('#btn-wardrobe'); await sleep(400); await chip('Masculine'); await sleep(600); await page.tap('[data-tab=lingerie]'); await sleep(500);
  s = await parts();
  const mh = await E(() => [...document.querySelectorAll('#wardrobe .wd-body h3')].map((h) => h.textContent));
  ok('silhouette masculine : sous-vêtement modelé, pas de soutien-gorge', !s.ids.bra && ['panty_shorty', 'panty_sport'].includes(s.ids.panty) && s.safety === false && mh.includes('Sous-vêtement') && !mh.includes('Soutien-gorge'), JSON.stringify(s.ids));
  await page.tap('[data-tab=corps]'); await sleep(300); await allBody(-1); await sleep(500); const mlo = await parts(); await allBody(1); await sleep(500); const mhi = await parts();
  ok('silhouette masculine aux extrêmes : taille adulte', mlo.H >= 1.599 && mhi.H <= 2.001, `${mlo.H.toFixed(2)} m … ${mhi.H.toFixed(2)} m`);
  await shot('p5-homme-max');
  await E(() => document.getElementById('wd-zero').click()); await sleep(300); await page.tap('#wd-close'); await sleep(400);

  // --- anciennes sauvegardes ---
  s = await E(async () => {
    const { normalizeLook } = await import('./src/character/Wardrobe.js');
    const a = normalizeLook({ v: 3, sex: 'f', parts: {}, under: { mat: 'dentelle', color: '#7a1420' }, height: 0.88, morphs: { weight: -1 } });
    const b = normalizeLook({ v: 3, sex: 'm', parts: {}, under: { mat: 'latex', color: '#101014' } });
    const c = normalizeLook({ sex: 'f', parts: {}, bra: { id: 'inconnu', color: 'x', finish: 'y' }, hose: { id: '__proto__', color: '#101014' } });
    return { a: [a.bra, a.panty, a.height, a.morphs.weight], b: [b.panty], c: [c.bra.id, c.hose.id] };
  });
  ok('sauvegardes 0.5.0 : couleur et matière des sous-vêtements conservées', s.a[0].color === '#7a1420' && s.a[0].finish === 'dentelle' && s.a[1].color === '#7a1420' && s.a[2] === 0.94 && s.a[3] === -1 && s.b[0].id === 'panty_shorty' && s.b[0].finish === 'vinyle', JSON.stringify(s.a.slice(0, 2)));
  ok('valeurs inconnues d\'une sauvegarde ignorées', s.c[0] === 'bra_plain' && s.c[1] === '');

  // --- passants et jeu ---
  s = await E(() => { const l = NOVA.npcs.npcs.map((n) => n.c); return { n: l.length, safe: l.filter((c) => c.safety === false).length, covered: l.filter((c) => c.parts.panty || c.parts.outfit || c.look.parts.bottom.cut !== 'aucun' || c.look.parts.top.cut === 'body' || c.look.parts.top.cut === 'combi').length, tall: l.every((c) => { const h = c.bodyHeight * c.unit / c.baseScale; return h >= 1.49 && h <= 2.01; }) }; });
  ok('passants : lingerie modelée, tailles adultes', s.safe === s.n && s.covered === s.n && s.tall, JSON.stringify(s));
  s = await E(() => { const c = NOVA.player.character; return { lift: c.lift, y: c.model.position.y }; });
  ok('pieds posés au sol (semelle ou pied nu)', s.lift >= 0 && s.lift < 0.06, `relevé de ${(s.lift * 1000).toFixed(0)} mm`);
  await E(() => { NOVA.player.teleport({ x: 0, y: 0.15, z: 14 }, 0); NOVA.rig.yaw = 0; }); await page.keyboard.down('KeyW');
  await page.waitForFunction(() => /Walk|Jog|Sprint/.test(NOVA.player.character.current), null, { timeout: 8000 }).catch(() => {});
  ok('marche', /Walk|Jog|Sprint/.test(await E(() => NOVA.player.character.current)));
  await page.keyboard.up('KeyW'); await sleep(600); await shot('p5-jeu');
  ok('aucune erreur pendant la session', errors.length === 0, errors.join(' | '));

  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent');
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
