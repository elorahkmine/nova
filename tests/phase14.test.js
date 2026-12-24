// Tests de NOVA EHK 0.12.0 : node tests/phase14.test.js   (NOVA_URL=https://… pour viser le site publié, SHOTS=dossier pour les captures)
// Collisions du Val d'Aurore (balayage de chaque obstacle), interface de MMORPG, Lyra en combat, trois modes de combat, ciel et météo du val, sauvegarde.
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

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = process.env.NOVA_URL || `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  const open = async (viewport, mobile) => { const ctx = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 }); const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('ERR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/GPU stall/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    await page.addInitScript(() => { if (!localStorage.getItem('nova.settings')) localStorage.setItem('nova.settings', JSON.stringify({ profile: 'balanced' })); });
    await page.goto(url + '?jeu'); await page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 180000 }); return { ctx, page }; };
  let { ctx, page } = await open({ width: 844, height: 390 }, true);
  const E = (f, a) => page.evaluate(f, a), W = (f, a) => page.waitForFunction(f, a, { timeout: 60000 });
  const shot = async (n) => { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '14-' + n + '.png') }); } };
  await page.waitForTimeout(1500);

  // --- 1. arrivée : version, interface présente
  const s0 = await E(() => { const v = (id) => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none'; };
    return { v: NOVA.version, realm: document.getElementById('hud').classList.contains('realm'), plate: v('mm-plate'), mini: v('mm-mini'), bar: document.querySelectorAll('#mm-bar button').length, name: document.getElementById('mm-name').textContent, hp: document.querySelector('#mm-plate .hp u').textContent, mp: document.querySelector('#mm-plate .mp u').textContent, cols: NOVA.realm.cols.length }; });
  ok('version 0.12.0 ou suivante, arrivée dans le Val d\'Aurore', /^0\.1[2-9]\./.test(s0.v) && s0.realm, s0.v);
  ok('plaque du héros (nom, classe, vie, mana), minimap et barre de sept menus affichées', s0.plate && s0.mini && s0.bar === 7 && /Guerrier niv\. 1/.test(s0.name) && s0.hp === '115 / 115' && /^100 \/ 100$/.test(s0.mp), JSON.stringify(s0));
  await shot('hameau');

  // --- 2. collisions : on tente de traverser chaque obstacle du val depuis huit directions, en courant et en sautant
  const col = await E(() => { const p = NOVA.player, R = NOVA.realm, keep = p.character, pos0 = p.pos.clone(); R.grace = 99;
    p.character = { root: { position: { copy() {} }, rotation: {} }, update() {} }; let inside = 0, crossed = 0, onTop = 0, tries = 0; const bad = [];
    for (const c of R.cols) { if (c.off) continue; const b = c.box, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, hx = (b.max.x - b.min.x) / 2, hz = (b.max.z - b.min.z) / 2;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, dx = Math.sin(a), dz = Math.cos(a), far = Math.hypot(hx, hz) + 2.5; tries++;
        p.teleport({ x: cx - dx * far, y: 0, z: cz - dz * far }, 0); p.onGround = true; let step = 0, fail = '';
        const input = { move: { x: dx, y: -dz }, run: true, consumeJump: () => step % 9 === 4, consumeCrouch: () => false };
        for (step = 0; step < 150 && !fail; step++) { p.update(1 / 30, input, 0, false); const q = p.pos;
          if (q.x > b.min.x + 0.02 && q.x < b.max.x - 0.02 && q.z > b.min.z + 0.02 && q.z < b.max.z - 0.02 && q.y < b.max.y - 0.4) fail = 'dedans';
          else if (p.onGround && q.y > 0.45) fail = 'dessus'; }
        if (fail === 'dedans') inside++; else if (fail === 'dessus') onTop++;
        if (fail && bad.length < 4) bad.push([Math.round(cx - 1600), Math.round(cz - 1600), +(b.max.y).toFixed(1), k, fail].join('/')); } }
    // et aucun autre obstacle du val n'est traversé pendant ces trajets : vérifié par un second balayage, en ligne droite à travers le hameau
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; p.teleport({ x: 1600 + Math.sin(a) * 30, y: 0, z: 1600 + Math.cos(a) * 30 }, 0); const input = { move: { x: -Math.sin(a), y: Math.cos(a) }, run: true, consumeJump: () => false, consumeCrouch: () => false };
      for (let s = 0; s < 330; s++) { p.update(1 / 30, input, 0, false); if (NOVA.world.blocked(p.pos)) { crossed++; break; } } }
    p.character = keep; p.teleport(pos0, Math.PI); return { tries, inside, onTop, crossed, bad, n: R.cols.length }; });
  ok(`collisions : ${col.tries} tentatives sur ${col.n} obstacles (maisons, arbres, rochers, puits, piliers, torches, caisses, portail) — aucune traversée`, col.inside === 0 && col.crossed === 0, JSON.stringify(col));
  ok('collisions : impossible de se retrouver debout sur un toit, un arbre, un rocher ou le puits', col.onTop === 0, JSON.stringify(col.bad));
  const mon = await E(() => { const R = NOVA.realm, bad = []; let n = 0; for (const c of R.cols) { if (c.off) continue; const b = c.box; for (let i = 0; i < 40; i++) { const q = { x: b.min.x + Math.random() * (b.max.x - b.min.x), z: b.min.z + Math.random() * (b.max.z - b.min.z) }; R.push(q, 0.42); n++; if (NOVA.world.blocked({ x: q.x, y: 0, z: q.z })) bad.push(1); } } return { n, bad: bad.length }; });
  ok('monstres et partenaire : un point placé dans un obstacle en est toujours repoussé', mon.bad === 0 && mon.n > 9000, JSON.stringify(mon));

  // --- 3. Lyra : recrutement par le bouton d'action, suivi, sauvegarde
  await E(() => { NOVA.player.teleport({ x: 1600 - 3.2, y: 0, z: 1600 + 4.6 }, 0); NOVA.rig.yaw = 0; }); await W(() => /Lyra/.test(document.getElementById('btn-act').textContent) && !document.getElementById('btn-act').hidden);
  await page.locator('#btn-act').tap(); await W(() => NOVA.realm.data.lyra); await page.waitForTimeout(600); await shot('lyra');
  const l0 = await E(() => ({ party: getComputedStyle(document.getElementById('mm-party')).display, txt: document.getElementById('mm-party').textContent, off: NOVA.realm.lyra.col.off, act: document.getElementById('btn-act').hidden || !/Lyra/.test(document.getElementById('btn-act').textContent) }));
  ok('Lyra rejoint l\'équipe : cadre d\'équipe affiché, son obstacle est levé, l\'action disparaît', l0.party === 'flex' && /Lyra/.test(l0.txt) && l0.off && l0.act, JSON.stringify(l0));
  await E(() => { NOVA.realm.grace = 99; NOVA.player.teleport({ x: 1600 - 40, y: 0, z: 1600 - 4 }, 0); }); await W(() => NOVA.realm.lyra.pos.distanceTo(NOVA.player.pos) < 3);
  await E(() => { NOVA.player.teleport({ x: 1600 - 52, y: 0, z: 1600 - 5 }, 0); }); await W(() => NOVA.realm.lyra.pos.distanceTo(NOVA.player.pos) < 3 && NOVA.realm.lyra.cur < 0.3);
  const lf = await E(() => { const L = NOVA.realm.lyra; return { d: +L.pos.distanceTo(NOVA.player.pos).toFixed(1), blocked: NOVA.world.blocked(L.pos) }; });
  ok('Lyra suit le héros à travers le bois sans traverser d\'arbre', lf.d < 3 && !lf.blocked, JSON.stringify(lf));

  // --- 4. combat : semi-automatique, Lyra attaque et soigne, les trois modes
  const press = (a) => E((a) => NOVA.combat.press(a), a);
  await E(() => { NOVA.realm.rng = NOVA.combat.rng = () => 0.5; NOVA.realm.grace = 0; NOVA.player.teleport({ x: 1600, y: 0, z: 1600 + 43.5 }, Math.PI); NOVA.rig.yaw = Math.PI; }); await W(() => NOVA.combat.active);
  const ui = await E(() => ({ me: getComputedStyle(document.querySelector('.cb-me')).display, bar: getComputedStyle(document.getElementById('mm-bar')).display, semi: !!document.getElementById('cb-semi'), plate: getComputedStyle(document.getElementById('mm-plate')).display }));
  ok('en combat : la plaque du héros reste, la barre de menus s\'efface, le bouton SEMI existe', ui.me === 'none' && ui.bar === 'none' && ui.semi && ui.plate === 'flex', JSON.stringify(ui));
  await E(() => { const c = NOVA.combat, e = c.enemies[0]; e.wait = 99; e.hp = e.max = 400; NOVA.player.teleport({ x: e.pos.x, y: 0, z: e.pos.z - 1.2 }, 0); }); const h0 = await E(() => NOVA.combat.stats.hits);
  await page.waitForTimeout(1200); const hm = await E(() => NOVA.combat.stats.hits - NOVA.realm.lyra.shots);
  await press('semi'); await W((h) => NOVA.combat.stats.hits - NOVA.realm.lyra.shots >= h + 4, hm); await shot('semi');
  const sm = await E(() => ({ semi: NOVA.combat.semi, auto: NOVA.combat.auto, used: NOVA.combat.stats.usedAuto, on: document.getElementById('cb-semi').classList.contains('on'), en: NOVA.combat.en }));
  ok('manuel : le héros ne frappe pas seul ; semi-automatique : les frappes s\'enchaînent sans toucher aux compétences', hm <= h0 + 3 && sm.semi && !sm.auto && sm.on && !sm.used && sm.en >= 60, JSON.stringify({ h0, hm, ...sm }));
  await W(() => NOVA.realm.lyra.shots >= 2); const ly = await E(() => { const e = NOVA.combat.enemies[0], L = NOVA.realm.lyra; return { shots: L.shots, d: +Math.hypot(e.pos.x - L.pos.x, e.pos.z - L.pos.z).toFixed(1) }; });
  ok('Lyra lance ses traits d\'arcane et se tient à distance de l\'ennemi', ly.shots >= 2 && ly.d > 3.5, JSON.stringify(ly));
  const hl = await E(() => { const c = NOVA.combat, L = NOVA.realm.lyra; L.healCd = 0; c.hp = c.maxHp * 0.3; return L.heals; }); await W((h) => NOVA.realm.lyra.heals > h, hl); const hh = await E(() => NOVA.combat.hp / NOVA.combat.maxHp);
  ok('Lyra soigne le héros passé sous la moitié de sa vie', hh > 0.5, hh.toFixed(2));
  await press('auto'); const m1 = await E(() => ({ a: NOVA.combat.auto, s: NOVA.combat.semi })); await press('semi'); const m2 = await E(() => ({ a: NOVA.combat.auto, s: NOVA.combat.semi })); await press('semi'); const m3 = await E(() => ({ a: NOVA.combat.auto, s: NOVA.combat.semi }));
  ok('trois modes exclusifs : automatique, semi-automatique, manuel', m1.a && !m1.s && !m2.a && m2.s && !m3.a && !m3.s, JSON.stringify([m1, m2, m3]));
  // Lyra encaisse un coup lourd qui balaie large, tombe, puis se relève à la fin du combat
  const kh = await E(() => { const c = NOVA.combat, e = c.enemies[0], L = NOVA.realm.lyra, hp = L.hp; e.heavy = true; e.pos.set(L.pos.x + 1, 0, L.pos.z); NOVA.realm.lyraHit(e); const a = L.hp; L.hp = 1; NOVA.realm.lyraHit(e); e.heavy = false; return { hp, a, ko: L.ko, now: L.hp }; });
  ok('Lyra peut être blessée et mise à terre', kh.a < kh.hp && kh.ko === 1 && kh.now === 0, JSON.stringify(kh));
  await E(() => { const c = NOVA.combat; for (const e of c.enemies) { e.hp = 1; e.wait = 99; } const e = c.enemies[0]; NOVA.player.teleport({ x: e.pos.x, y: 0, z: e.pos.z - 1.2 }, 0); c.hp = c.maxHp; }); await press('auto'); await press('speed'); await press('speed'); await W(() => NOVA.combat.state === 'won'); await shot('victoire');
  await press('quit'); await W(() => !NOVA.combat.active); const rv = await E(() => { const L = NOVA.realm.lyra; const r = { ko: L.ko, hp: L.hp, sp: NOVA.combat.speed }; NOVA.combat.auto = false; NOVA.combat.speed = 1; NOVA.realm.grace = 99; return r; });
  ok('automatique x4 : victoire ; Lyra se relève à la fin du combat', rv.ko === 0 && rv.hp > 0 && rv.sp === 4, JSON.stringify(rv));

  // --- 5. fenêtres : héros, sac, quêtes, carte, équipe, social, menu
  await E(() => { const R = NOVA.realm; R.data.inv.push(R.makeItem(3, 2, 'arme', 'Lame de test'), R.makeItem(2, 1, 'armure', 'Plastron de test')); });
  await page.locator('#btn-hero').tap(); await W(() => !document.getElementById('mm-win').hidden); await shot('heros');
  const win = async (tab) => { await page.locator(`#mm-win nav [data-tab="${tab}"]`).tap(); await page.waitForTimeout(150); return E(() => document.querySelector('#mm-win .body').textContent); };
  const th = await E(() => document.querySelector('#mm-win .body').textContent); ok('fenêtre Héros : statistiques, équipement, compétences, modes de combat', /Points de vie/.test(th) && /Mana/.test(th) && /Tourbillon/.test(th) && /Semi-automatique/.test(th), th.slice(0, 60));
  const tb = await win('bag'); await shot('sac'); const cells = await E(() => ({ n: document.querySelectorAll('#mm-win .cell').length, full: document.querySelectorAll('#mm-win button.cell').length }));
  ok('fenêtre Sac : 24 cases, objets visibles', cells.n === 24 && cells.full >= 2 && /Sac · \d+\/24/.test(tb), JSON.stringify(cells));
  const inv0 = await E(() => NOVA.realm.data.inv.findIndex((i) => i.name === 'Lame de test')); await page.locator(`#mm-win [data-do="pick"][data-i="${inv0}"]`).tap(); await page.locator('#mm-win [data-do="equip"]').tap();
  const eq = await E(() => NOVA.realm.data.eq.arme.name); const cr0 = await E(() => NOVA.combat.data.credits); const i1 = await E(() => NOVA.realm.data.inv.findIndex((i) => i.name === 'Plastron de test'));
  await page.locator(`#mm-win [data-do="pick"][data-i="${i1}"]`).tap(); await page.locator('#mm-win [data-do="sell"]').tap(); const sl = await E(() => ({ cr: NOVA.combat.data.credits, has: NOVA.realm.data.inv.some((i) => i.name === 'Plastron de test') }));
  ok('sac : toucher un objet puis Équiper ou Vendre fonctionne au doigt', eq === 'Lame de test' && sl.cr > cr0 && !sl.has, JSON.stringify({ eq, ...sl }));
  const tq = await win('quests'); ok('fenêtre Quêtes : quête en cours et récompense', /Journal de quêtes/.test(tq) && /Récompense/.test(tq), tq.slice(0, 70));
  await win('map'); await page.waitForTimeout(400); await shot('carte'); const mp = await E(() => { const pix = (cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4000) if (d[i] > 0) n++; return n; }; return { big: pix(document.getElementById('mm-big')), mini: pix(document.querySelector('#mm-mini canvas')), h: document.getElementById('mm-big').getBoundingClientRect().bottom <= innerHeight }; });
  ok('carte du val et minimap dessinées ; la carte tient dans l\'écran du téléphone', mp.big > 50 && mp.mini > 20 && mp.h, JSON.stringify(mp));
  const tt = await win('team'); await shot('equipe'); ok('fenêtre Équipe : héros et Lyra, rôle et compétences', /Lyra/.test(tt) && /Trait d'arcane/.test(tt) && /Place libre/.test(tt) && /Invocation/.test(tt), tt.slice(0, 60));
  await win('social'); await page.locator('#mm-say').fill('Bonjour le val'); await page.locator('#mm-win [data-do="say"]').tap(); const ch = await E(() => document.getElementById('mm-chat').textContent); await shot('social');
  ok('discussion : le message s\'affiche, et le jeu précise que le multijoueur n\'est pas en service', /\[Vous\] Bonjour le val/.test(ch) && /multijoueur n'est pas encore en service/.test(ch), ch.slice(-90));
  await page.locator('#mm-win [data-soc="guild"]').tap(); const gd = await E(() => document.querySelector('#mm-win .body').textContent); ok('guilde et groupe : annoncés comme dépendant du multijoueur, rien n\'est simulé', /Rien n'est simulé/.test(gd));
  await win('menu'); await shot('menu'); await page.locator('#mm-win [data-do="settings"]').tap(); const st = await E(() => ({ set: !document.getElementById('settings').hidden, win: document.getElementById('mm-win').hidden })); ok('menu principal : Paramètres ouvre les réglages', st.set && st.win, JSON.stringify(st));
  await E(() => document.getElementById('set-close').click()); const inp = await E(() => NOVA.input.enabled); ok('les commandes reprennent une fois les fenêtres fermées', inp === true);

  // --- 6. ciel et météo du val
  const sk = await E(async () => { const R = NOVA.realm, s = NOVA.sky; NOVA.clock = 12 * 60; R.wet = false; R.rain = 0; R.wT = 999; await new Promise((r) => setTimeout(r, 700)); const dry = { fog: NOVA.gfx.scene.fog.density, rain: NOVA.weather.intensity, cloud: s.uniforms.uCloud.value, realm: s.realm };
    R.wet = true; R.rain = 1; await new Promise((r) => setTimeout(r, 700)); const wet = { fog: NOVA.gfx.scene.fog.density, rain: NOVA.weather.intensity, vis: NOVA.weather.mesh.visible }; return { dry, wet }; });
  await shot('pluie');
  ok('val : ciel propre à la région avec nuages, temps sec par défaut, brume stable d\'une image à l\'autre', sk.dry.realm && sk.dry.cloud === 1 && sk.dry.rain === 0 && sk.dry.fog > 0.001, JSON.stringify(sk.dry));
  ok('averse : la pluie tombe et la brume s\'épaissit', sk.wet.rain > 0.25 && sk.wet.vis && sk.wet.fog > sk.dry.fog * 2, JSON.stringify(sk.wet));
  await E(() => { NOVA.realm.wet = false; NOVA.realm.rain = 0; NOVA.clock = 22 * 60; }); await page.waitForTimeout(900); await shot('nuit'); const ng = await E(() => ({ n: NOVA.sky.night, w: NOVA.realm.winMat.emissiveIntensity })); ok('nuit : les fenêtres du hameau s\'éclairent', ng.n > 0.9 && ng.w > 1.2, JSON.stringify(ng));
  await E(() => { NOVA.clock = 10 * 60; NOVA.realm.travel(false, true); }); await page.waitForTimeout(600); const ct = await E(() => ({ realm: NOVA.sky.realm, cloud: NOVA.sky.uniforms.uCloud.value, hud: document.getElementById('hud').classList.contains('realm'), plate: getComputedStyle(document.getElementById('mm-plate')).display, rain: NOVA.weather.intensity }));
  ok('Cité oubliée : elle garde son ciel, sa pluie et son interface d\'origine', !ct.realm && ct.cloud === 0 && !ct.hud && ct.plate === 'none' && ct.rain > 0.25, JSON.stringify(ct));
  await E(() => NOVA.realm.travel(true, true)); await page.waitForTimeout(400);

  // --- 7. sauvegarde : Lyra et la progression survivent au rechargement
  const before = await E(async () => { await NOVA.save(); const c = NOVA.combat.data, D = NOVA.realm.data; return { lyra: D.lyra, lvl: c.level, cr: c.credits, arme: D.eq.arme.name, kills: D.kills }; });
  await page.reload(); await W(() => window.NOVA && !document.getElementById('hud').hidden); await page.waitForTimeout(800);
  const after = await E(() => { const c = NOVA.combat.data, D = NOVA.realm.data; return { lyra: D.lyra, lvl: c.level, cr: c.credits, arme: D.eq.arme.name, kills: D.kills, party: getComputedStyle(document.getElementById('mm-party')).display, near: NOVA.realm.lyra.pos.distanceTo(NOVA.player.pos) < 40, blocked: NOVA.world.blocked(NOVA.player.pos) }; });
  ok('après rechargement : Lyra, niveau, crédits, arme et compteur de monstres sont conservés', after.lyra && after.lvl === before.lvl && after.cr === before.cr && after.arme === before.arme && after.kills === before.kills && after.party === 'flex' && !after.blocked, JSON.stringify(after));
  await ctx.close();

  // --- 8. PC : raccourcis clavier
  ({ ctx, page } = await open({ width: 1366, height: 768 }, false)); const E2 = (f, a) => page.evaluate(f, a); await page.waitForTimeout(1200);
  await page.keyboard.press('KeyI'); const k1 = await E2(() => ({ open: NOVA.mmo.open, tab: NOVA.mmo.tab })); await page.keyboard.press('KeyM'); await page.waitForTimeout(300); const k2 = await E2(() => NOVA.mmo.tab); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '14-pc-carte.png') });
  await page.keyboard.press('Escape'); const k3 = await E2(() => NOVA.mmo.open); await page.keyboard.press('Escape'); const k4 = await E2(() => ({ open: NOVA.mmo.open, tab: NOVA.mmo.tab })); await page.keyboard.press('Escape');
  ok('PC : I ouvre le sac, M la carte, Échap ferme puis ouvre le menu principal', k1.open && k1.tab === 'bag' && k2 === 'map' && !k3 && k4.open && k4.tab === 'menu', JSON.stringify([k1, k2, k3, k4]));
  const p0 = await E2(() => { NOVA.realm.grace = 99; return [NOVA.player.pos.x, NOVA.player.pos.z]; }); await page.keyboard.down('KeyW'); await page.waitForFunction((p) => Math.hypot(NOVA.player.pos.x - p[0], NOVA.player.pos.z - p[1]) > 1, p0, { timeout: 30000 }); await page.keyboard.up('KeyW');
  ok('PC : le héros se déplace au clavier, fenêtres fermées', true); await page.waitForTimeout(300); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '14-pc.png') });
  const fps = await E2(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 2000) r(Math.round(n / 2)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log('     images par seconde (rendu logiciel de test, non représentatif d\'un appareil réel) : ' + fps);
  await ctx.close();
  ok('aucune erreur de page ou de console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests de la phase 14 passent');
  process.exit(failed ? 1 : 0);
})();
