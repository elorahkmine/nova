// Tests de la version 0.9.0 : node tests/phase11.test.js   (NOVA_URL=https://… pour viser le site publié, SHOTS=dossier pour les captures)
// Caméra du véhicule sous tous les angles, livraison en voiture, bar (verre, danse avec son partenaire), interactions avec les passants (offrir, danser), types d'ennemis et boss, sauvegarde.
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
  const url = (process.env.NOVA_URL || `http://localhost:${server.address().port}/`) + '?zone=cite';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/GPU stall/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { if (!localStorage.getItem('nova.settings')) localStorage.setItem('nova.settings', JSON.stringify({ profile: 'balanced' })); });
  const boot = async () => { await page.goto(url); await page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 180000 }); };
  await boot();
  const E = (fn, arg) => page.evaluate(fn, arg), W = (f, a) => page.waitForFunction(f, a, { timeout: 180000, polling: 50 });
  const shot = async (n) => { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, `11-${n}.png`) }); } };
  ok('démarrage, version 0.9 ou plus', /^0\.(9|\d\d)\./.test(await E(() => NOVA.version)), await E(() => NOVA.version));
  await E(() => { NOVA.clock = 13 * 60; NOVA.combat.data.credits = 100; NOVA.activities.refresh(); });

  // --- 1. caméra du véhicule : vérifiée sous tous les angles, à l'arrêt et en roulant
  await E(() => { const N = NOVA; N.player.teleport({ x: N.car.pos.x - 1.2, y: 0.15, z: N.car.pos.z }, 0); N.rig.yaw = -Math.PI / 2; N.input.actQueued = true; }); await W(() => NOVA.driving); await page.waitForTimeout(800);
  const inBody = () => E(() => { const N = NOVA, c = N.gfx.camera.position, s = Math.sin(N.car.yaw), co = Math.cos(N.car.yaw), dx = c.x - N.car.pos.x, dz = c.z - N.car.pos.z;
    const lx = dx * co - dz * s, lz = dx * s + dz * co; return { lx: +lx.toFixed(2), lz: +lz.toFixed(2), y: +c.y.toFixed(2), inside: Math.abs(lx) < 0.95 && Math.abs(lz) < 2.2 && c.y < 1.4 }; });
  let bad3 = []; for (let i = 0; i < 8; i++) { await E((a) => { NOVA.rig.yaw = NOVA.car.yaw + a; NOVA.rig.pitch = 0.2; }, i * Math.PI / 4); await page.waitForTimeout(500); const r = await inBody(); if (r.inside) bad3.push(i); if (i === 0) await shot('cam-3p-arriere'); if (i === 4) await shot('cam-3p-avant'); }
  ok('3e personne : sur 8 angles autour de la voiture, la caméra ne rentre jamais dans la carrosserie', bad3.length === 0, bad3.join());
  await E(() => NOVA.input.onCamToggle()); await page.waitForTimeout(900);
  let bad1 = []; for (let i = 0; i < 8; i++) { await E((a) => { NOVA.rig.yaw = NOVA.car.yaw + a; NOVA.rig.pitch = 0.05; }, i * Math.PI / 4); await page.waitForTimeout(400);
    const r = await E(() => { const N = NOVA, V = N.player.pos.clone(); N.car.eye(V, 0); return +N.gfx.camera.position.distanceTo(V).toFixed(3); }); if (r > 0.12) bad1.push(i + ':' + r); if (i === 0) await shot('cam-1p-route'); if (i === 2) await shot('cam-1p-cote'); }
  ok('1re personne : la caméra reste aux yeux du conducteur, quel que soit le regard', bad1.length === 0, bad1.join());
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await E(() => { NOVA.rig.yaw = NOVA.car.yaw; }); await page.waitForTimeout(600); await shot('cam-1p-roulant');
  const run1 = await E(() => { const N = NOVA, V = N.player.pos.clone(); N.car.eye(V, 0); return { d: +N.gfx.camera.position.distanceTo(V).toFixed(3), v: +N.driving.speed.toFixed(1) }; }); await page.keyboard.up('KeyW');
  ok('1re personne en roulant : la caméra suit le siège', run1.d < 0.25 && run1.v > 2, JSON.stringify(run1));
  await E(() => NOVA.input.onCamToggle()); await W(() => Math.abs(NOVA.driving.speed) < 1); await page.waitForTimeout(700);
  await E(() => { NOVA.rig.yaw = NOVA.car.yaw; }); await page.waitForTimeout(500); const back = await inBody();
  ok('retour en 3e personne : la caméra ressort derrière la voiture', !back.inside && back.lz > 2, JSON.stringify(back));

  // --- 2. livraison en voiture
  await E(() => { NOVA.input.actQueued = true; }); await W(() => !NOVA.driving);
  await E(() => { const k = NOVA.activities.kiosk; NOVA.player.teleport({ x: k.x, y: 0.15, z: k.z + 1.2 }, 0); }); await page.waitForTimeout(500);
  ok('borne de livraison : bouton d\'action', /Livraisons/.test(await E(() => document.getElementById('btn-act').textContent)));
  await E(() => { NOVA.input.actQueued = true; }); await page.waitForTimeout(400);
  const job = await E(() => ({ ...NOVA.activities.job, marker: NOVA.activities.marker.visible, task: document.getElementById('task').textContent }));
  ok('une livraison démarre : destination, temps, récompense, repère visible', job.d > 50 && job.time > 30 && job.reward > 30 && job.marker && /m ·/.test(job.task), JSON.stringify(job)); await shot('livraison-depart');
  const c0 = await E(() => NOVA.activities.credits);
  await E(() => { const N = NOVA, j = N.activities.job, it = N.world.interactables.find((i) => i.type === 'vehicle' && i.vehicle === N.car); N.player.teleport({ x: it.pos.x - 1.2, y: 0.15, z: it.pos.z }, 0); N.input.actQueued = true; }); await W(() => NOVA.driving);
  await E(() => { const N = NOVA, j = N.activities.job; j.time = 999; N.car.pos.set(j.x - 3, 0, j.z); N.car.yaw = -Math.PI / 2; N.car.sync?.(); N.rig.yaw = N.car.yaw; });   // la voiture est placée à l'adresse (le trajet lui-même se joue à la main) : on vérifie l'arrivée au volant
  await W(() => !NOVA.activities.job); await shot('livraison-livree');
  const dl = await E(() => ({ c: NOVA.activities.credits, n: NOVA.activities.data.deliveries, hint: document.getElementById('hint').textContent }));
  ok('livraison réussie en voiture : crédits gagnés', dl.n === 1 && dl.c > c0 && /Livré/.test(dl.hint), `${c0} → ${dl.c} · ${dl.hint}`);
  await W(() => Math.abs(NOVA.driving.speed) < 1); await E(() => { NOVA.input.actQueued = true; }); await W(() => !NOVA.driving);

  // --- 3. bar : commander un verre, danser avec son partenaire
  const keeper = await E(() => { const it = NOVA.world.interactables.find((i) => i.type === 'drink'); return it && { x: it.pos.x, y: it.pos.y, z: it.pos.z }; });
  ok('bar : comptoir utilisable', !!keeper);
  await E(() => { const N = NOVA, n = N.npcs.npcs.find((x) => x.kind === 'walk'); window.T = n; N.social.rng = () => 0; Object.assign(N.social.rel(n), { a: 50, s: 2, met: true }); n.follow = true; });
  await E((k) => { NOVA.player.teleport(k, 0); T.pos.set(k.x + 0.8, k.y, k.z + 0.8); }, keeper); await page.waitForTimeout(600);
  const c1 = await E(() => NOVA.activities.credits); ok('le bouton propose de commander', /verre/.test(await E(() => document.getElementById('btn-act').textContent)));
  await E(() => { NOVA.input.actQueued = true; }); await page.waitForTimeout(500);
  const dr = await E(() => ({ c: NOVA.activities.credits, a: NOVA.social.rel(T).a, hint: document.getElementById('hint').textContent }));
  ok('commander un verre : 15 crédits, on trinque avec son partenaire', dr.c === c1 - 15 && dr.a > 50 && /trinquez/.test(dr.hint), JSON.stringify(dr)); await shot('bar-verre');
  const fl = await E(() => { const it = NOVA.world.interactables.find((i) => i.type === 'dance'); return it && { x: it.pos.x, y: it.pos.y, z: it.pos.z }; });
  ok('bar : piste de danse', !!fl);
  await E((f) => { NOVA.player.teleport(f, 0); T.pos.set(f.x + 1, f.y, f.z); NOVA.rig.yaw = Math.PI / 2; }, fl); await page.waitForTimeout(600); await E(() => { NOVA.input.actQueued = true; }); await page.waitForTimeout(1500);
  const dn = await E(() => ({ me: NOVA.activities.dancing, clip: NOVA.player.character.current, partner: T.dance, pclip: T.c.current }));
  ok('danser : le joueur et son partenaire dansent', dn.me && dn.clip === 'Dance_Loop' && dn.partner && dn.pclip === 'Dance_Loop', JSON.stringify(dn)); await shot('bar-danse');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(500); await page.keyboard.up('KeyW');
  ok('bouger arrête la danse', !(await E(() => NOVA.activities.dancing)));

  // --- 4. interactions avec les passants : offrir un verre, danser ensemble
  await E(() => { const N = NOVA; T.follow = false; T.dance = false; const n = N.npcs.npcs.filter((x) => x.kind === 'walk')[2]; window.U = n; N.social.rng = () => 0; Object.assign(N.social.rel(n), { a: 15, s: 1, met: true });
    n.pos.set(2, 0.15, 10); n.pause = 999; N.player.teleport({ x: 2, y: 0.15, z: 11.3 }, 0); N.rig.yaw = Math.PI / 2; N.social.open(n); });
  const a0 = await E(() => NOVA.social.rel(U).a), c2 = await E(() => NOVA.activities.credits);
  await E(() => NOVA.social.act('gift')); await page.waitForTimeout(700); await shot('pnj-offrir'); await W(() => !NOVA.social.busy);
  const gf = await E(() => ({ a: NOVA.social.rel(U).a, c: NOVA.activities.credits }));
  ok('offrir un verre à un passant : 20 crédits, l\'affinité monte', gf.c === c2 - 20 && gf.a > a0, JSON.stringify(gf));
  ok('« Danser ensemble » devient disponible', (await E(() => NOVA.social.options(U).map((o) => o[0]))).includes('dance'));
  await E(() => NOVA.social.act('dance')); await W(() => NOVA.social.scene && NOVA.social.scene.state === 'hold'); await page.waitForTimeout(600);
  const dd = await E(() => ({ a: NOVA.player.character.current, b: U.c.current })); ok('danser ensemble dans la rue', dd.a === 'Dance_Loop' && dd.b === 'Dance_Loop', JSON.stringify(dd)); await shot('pnj-danse'); await W(() => !NOVA.social.busy);
  await E(() => { NOVA.combat.data.credits = 0; NOVA.social.open(U); }); const poor = await E(() => NOVA.social.act('gift'));
  ok('sans crédits, on ne peut pas offrir', poor === false); await E(() => NOVA.social.close());

  // --- 5. combat : types d'ennemis, coup lourd imparable, boss
  await E(() => { const N = NOVA, c = N.combat; c.data.wins = 2; N.player.teleport({ x: c.post.x, y: 0.15, z: c.post.z + 1.4 }, 0); N.input.actQueued = true; }); await W(() => NOVA.combat.active); await page.waitForTimeout(500);
  const t2 = await E(() => NOVA.combat.enemies.map((e) => e.type)); ok('troisième combat : un Colosse (type différent)', t2[0] === 'colossus', t2.join()); await shot('combat-colosse');
  await E(() => { const c = NOVA.combat, e = c.enemies[0]; c.rng = () => 0.1; e.wait = 99; NOVA.player.teleport({ x: e.pos.x, y: 0, z: e.pos.z + 1.3 }, 0); e.heavy = true; e.wind = 0.3; c.parryT = 0.6; });
  await W(() => NOVA.combat.enemies[0].wind <= 0); const hv = await E(() => ({ hp: NOVA.combat.hp, max: NOVA.combat.maxHp, parries: NOVA.combat.stats.parries }));
  ok('le coup lourd du Colosse ne se pare pas : il faut l\'esquiver', hv.hp < hv.max && hv.parries === 0, JSON.stringify(hv));
  await E(() => { const c = NOVA.combat; c.hp = c.maxHp; c.auto = true; c.speed = 4; c.enemies[0].wait = 0.5; }); await W(() => NOVA.combat.state !== 'fight');
  ok('le Colosse se bat jusqu\'au bout (victoire ou défaite)', ['won', 'lost'].includes(await E(() => NOVA.combat.state)));
  await E(() => { const c = NOVA.combat; c.data.wins = 4; document.querySelector('#combat button[data-a="again"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); await W(() => NOVA.combat.state === 'fight');
  const bs = await E(() => ({ t: NOVA.combat.enemies.map((e) => e.type).join(), hp: NOVA.combat.enemies[0].max, name: document.getElementById('cb-foe-name').textContent }));
  ok('cinquième combat : le boss, plus résistant', bs.t === 'boss' && bs.hp > 150 && /Champion/.test(bs.name), JSON.stringify(bs)); await page.waitForTimeout(400); await shot('combat-boss');
  await E(() => { const c = NOVA.combat; c.auto = true; c.speed = 4; c.hp = c.maxHp * 3; }); await W(() => NOVA.combat.state !== 'fight'); await shot('combat-boss-fin');
  ok('combat contre le boss terminé', ['won', 'lost'].includes(await E(() => NOVA.combat.state)));
  await E(() => document.querySelector('#combat button[data-a="quit"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));

  // --- 6. sauvegarde
  await E(() => NOVA.save()); await page.waitForTimeout(400); await boot();
  const sv = await E(() => ({ a: NOVA.activities.data, wins: NOVA.combat.data.wins }));
  ok('après rechargement : livraisons, verres, danses et combats conservés', sv.a.deliveries === 1 && sv.a.drinks === 1 && sv.a.dances === 1 && sv.wins >= 4, JSON.stringify(sv));
  await ctx.close();
  ok('aucune erreur de page ou de console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests de la phase 11 passent');
  process.exit(failed ? 1 : 0);
})();
