// Tests de la phase 1 : node tests/phase1.test.js  (Playwright + Chromium requis)
// Lance un petit serveur statique, charge le jeu en émulation mobile paysage et vérifie
// le comportement réel en jeu (déplacement, collisions, saut, caméras, tactile, sauvegarde).
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let failed = 0;
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'ECHEC') + ' ' + name + (extra ? '  (' + extra + ')' : '')); if (!cond) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = (process.env.NOVA_URL || `http://localhost:${server.address().port}/`) + '?zone=cite';   // NOVA_URL=https://… teste le site publié
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 60000 });
  const S = () => page.evaluate(() => { const n = window.NOVA; return { x: n.player.pos.x, y: n.player.pos.y, z: n.player.pos.z,
    ground: n.player.onGround, crouch: n.player.crouch, mode: n.rig.mode, yaw: n.rig.yaw, pitch: n.rig.pitch, speed: n.player.speed,
    cam: n.gfx.camera.position.toArray(), fps: n.loop.fps, colliders: n.world.colliders.length, head: n.player.character.head.visible }; });
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };

  let s = await S();
  ok('démarrage sans erreur', errors.length === 0, errors.join(' | '));
  ok('monde construit', s.colliders > 100, s.colliders + ' colliders');
  ok('joueur au sol au point de départ', s.ground && Math.abs(s.y - 0.15) < 0.01);
  ok('caméra 3e personne derrière le joueur', s.mode === 'third' && Math.hypot(s.cam[0] - s.x, s.cam[2] - s.z) > 1.5);
  await sleep(800); await shot('01-depart');

  // --- joystick tactile : avancer ---
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await touch('touchStart', [{ x: 150, y: 250, id: 1 }]);
  await touch('touchMove', [{ x: 150, y: 190, id: 1 }]);
  await sleep(1500);
  let a = await S();
  ok('joystick : le personnage avance', s.z - a.z > 1.5, 'dz=' + (s.z - a.z).toFixed(2));
  ok('vitesse de marche', Math.abs(a.speed - 2.3) < 0.4, a.speed.toFixed(2) + ' m/s');
  // --- second doigt : regard pendant le déplacement ---
  await touch('touchMove', [{ x: 150, y: 190, id: 1 }, { x: 600, y: 200, id: 2 }].slice(0, 1));
  await touch('touchStart', [{ x: 150, y: 190, id: 1 }, { x: 600, y: 200, id: 2 }]);
  await touch('touchMove', [{ x: 150, y: 190, id: 1 }, { x: 700, y: 200, id: 2 }]);
  await sleep(300);
  let b = await S();
  ok('regard tactile multi-doigts (yaw change)', Math.abs(b.yaw - a.yaw) > 0.3, 'dyaw=' + (b.yaw - a.yaw).toFixed(2));
  await touch('touchEnd', []);
  await sleep(500);
  ok('relâcher le joystick arrête le personnage', (await S()).speed < 0.2);

  // --- bouton saut ---
  await page.tap('#btn-jump'); await sleep(250);
  let j = await S(); ok('saut : décolle', !j.ground && j.y > 0.6, 'y=' + j.y.toFixed(2));
  await sleep(900); j = await S(); ok('saut : retombe au sol', j.ground);

  // --- accroupi ---
  await page.tap('#btn-crouch'); await sleep(400);
  ok('accroupissement', (await S()).crouch); await shot('02-accroupi');
  await page.tap('#btn-crouch'); await sleep(300);

  // --- changement de caméra sans réinitialisation ---
  const before = await S();
  await page.tap('#btn-cam'); await sleep(600);
  let f = await S();
  ok('1re personne : mode actif', f.mode === 'first');
  ok('1re personne : position du joueur conservée', Math.hypot(f.x - before.x, f.z - before.z) < 0.01);
  ok('1re personne : caméra dans la tête, tête masquée', Math.hypot(f.cam[0] - f.x, f.cam[2] - f.z) < 0.2 && !f.head);
  ok('1re personne : orientation conservée', Math.abs(f.yaw - before.yaw) < 1e-6);
  await shot('03-premiere-personne');
  await page.tap('#btn-cam'); await sleep(600);
  f = await S(); ok('retour 3e personne', f.mode === 'third' && f.head);

  // --- collisions : courir droit dans un immeuble ---
  await page.evaluate(() => { const n = window.NOVA; n.player.teleport({ x: 26, y: 0, z: 11.5 }); n.rig.yaw = -Math.PI / 2; n.rig.pitch = 0.2; });
  await page.tap('#btn-run');
  await touch('touchStart', [{ x: 150, y: 250, id: 1 }]); await touch('touchMove', [{ x: 150, y: 180, id: 1 }]);
  await sleep(600); const run = await S();
  ok('course', run.speed > 4.5, run.speed.toFixed(2) + ' m/s');
  await sleep(4000);
  const w = await S(); await shot('04-mur');
  const inside = await page.evaluate(() => { const n = window.NOVA, p = n.player.pos;
    return n.world.colliders.some((c) => c.box.max.y > 2 && p.x > c.box.min.x && p.x < c.box.max.x && p.z > c.box.min.z && p.z < c.box.max.z); });
  ok('collision : le joueur ne traverse pas l\'immeuble', !inside && w.x < 42, 'x=' + w.x.toFixed(2));
  ok('collision : monte sur le trottoir (marche)', Math.abs(w.y - 0.15) < 0.01, 'y=' + w.y.toFixed(2));
  const camInside = await page.evaluate(() => { const n = window.NOVA, p = n.gfx.camera.position; return n.world.colliders.some((c) => c.box.containsPoint(p)); });
  ok('caméra : ne traverse pas les murs', !camInside);
  await touch('touchEnd', []); await page.tap('#btn-run');

  // --- caméra dos au mur : la distance se réduit ---
  await page.evaluate(() => { const n = window.NOVA; n.rig.yaw = Math.PI / 2; });
  await sleep(500);
  const back = await page.evaluate(() => { const n = window.NOVA, p = n.gfx.camera.position;
    return { d: n.rig.curDist, inside: n.world.colliders.some((c) => c.box.containsPoint(p)) }; });
  ok('caméra dos au mur : rapprochée, hors du mur', back.d < 3 && !back.inside, 'dist=' + back.d.toFixed(2));

  // --- saut sur une caisse (1 m) : bloqué à pied, franchi en sautant ---
  await page.evaluate(() => { const n = window.NOVA; n.player.teleport({ x: 6, y: 0.15, z: 7 }); n.rig.yaw = 0; });
  // (avance au clavier : l'outil de test ne sait pas maintenir un doigt pendant un appui sur un bouton)
  await page.keyboard.down('KeyW');
  await sleep(1500); let c = await S();
  ok('caisse : bloque à pied', c.z > 4.9 && c.y < 0.2, 'z=' + c.z.toFixed(2));
  await page.tap('#btn-jump');
  await page.waitForFunction(() => window.NOVA.player.onGround && window.NOVA.player.pos.y > 1.1, null, { timeout: 4000 }).catch(() => {});
  await page.keyboard.up('KeyW'); await sleep(300); c = await S();
  ok('caisse : on monte dessus en sautant', Math.abs(c.y - 1.15) < 0.02, 'y=' + c.y.toFixed(2));
  await shot('05-caisse');

  // --- paramètres : le menu coupe les commandes ---
  await page.tap('#btn-settings'); await sleep(200);
  ok('paramètres : panneau ouvert, commandes coupées', await page.evaluate(() => !document.getElementById('settings').hidden && !window.NOVA.input.enabled));
  await shot('06-parametres');
  await page.tap('#set-close');
  ok('paramètres : fermeture rend les commandes', await page.evaluate(() => window.NOVA.input.enabled));

  // --- sauvegarde locale : position retrouvée après rechargement ---
  const pos = await S();
  await page.evaluate(() => window.NOVA.save()); await sleep(300);
  await page.reload();
  await page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 60000 });
  await sleep(300);
  const r = await S();
  ok('sauvegarde : position restaurée après rechargement', Math.hypot(r.x - pos.x, r.z - pos.z) < 0.3 && Math.abs(r.y - pos.y) < 0.3, `${r.x.toFixed(1)},${r.y.toFixed(1)},${r.z.toFixed(1)}`);

  // --- clavier (ordinateur) ---
  await page.evaluate(() => { const n = window.NOVA; n.player.teleport({ x: 0, y: 0.15, z: 14 }); n.rig.yaw = 0; });
  const k0 = await S(); await page.keyboard.down('KeyW'); await sleep(1000); await page.keyboard.up('KeyW');
  const k1 = await S(); ok('clavier : avancer', k0.z - k1.z > 1.2);
  await page.keyboard.press('KeyV'); await sleep(100);
  ok('clavier : V change de caméra', (await S()).mode === 'first');

  ok('aucune erreur pendant la session', errors.length === 0, errors.join(' | '));
  console.log('FPS mesurés (rendu logiciel, non représentatif d\'un téléphone) :', (await S()).fps.toFixed(0));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
