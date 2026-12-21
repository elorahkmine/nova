// Tests de la version 0.4 : node tests/phase3.test.js   (NOVA_URL=https://… pour viser le site publié)
// Vérifie en jeu : garde-robe (coupe, matière, couleur), apparence, tenues enregistrées, plusieurs personnages indépendants.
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
  const garb = (zone) => E((z) => { const u = NOVA.player.character.skinMat.userData.cloth, i = ['chest', 'belly', 'upperarm', 'lowerarm', 'hand', 'pelvis', 'thigh', 'calf', 'foot'].indexOf(z);
    return { a: u.uGarb.value[i].w, r: +u.uGarb.value[i].x.toFixed(2), rough: +u.uGarbMat.value[i].x.toFixed(2), pattern: u.uGarbMat.value[i].z }; }, zone);

  await page.goto(url); await ready();
  await E(() => { NOVA.player.teleport({ x: 0, y: 0.15, z: 14 }, 0); }); await sleep(300);
  ok('personnage humain disponible', await E(() => !!NOVA.player.character.applyLook));

  // --- ouverture et tenue ---
  await page.tap('#btn-wardrobe'); await sleep(600);
  ok('garde-robe ouverte, commandes de jeu suspendues', await E(() => NOVA.wardrobe.open && !NOVA.input.enabled));
  const p0 = await E(() => ({ x: NOVA.player.pos.x, z: NOVA.player.pos.z }));
  await page.tap('[data-tab=tenue]'); await sleep(200);
  ok('tenue par défaut : haut à manches longues (avant-bras couvert)', (await garb('lowerarm')).a === 1);
  await chip('Crop top'); await sleep(200);
  let g = { arm: await garb('lowerarm'), belly: await garb('belly'), chest: await garb('chest') };
  ok('coupe « crop top » : ventre et avant-bras découverts, poitrine couverte', g.arm.a === 0 && g.belly.a === 0 && g.chest.a === 1);
  await chip('Latex'); await sleep(200);
  ok('matière « latex » : surface brillante', (await garb('chest')).rough < 0.15, 'rugosité ' + (await garb('chest')).rough);
  await page.locator('#wardrobe .wd-sw[data-v="#c8203a"]').first().tap(); await sleep(200);
  ok('couleur appliquée à la pièce', (await garb('chest')).r > 0.5 && (await E(() => NOVA.look.parts.top.color)) === '#c8203a');
  await chip('Résille'); await sleep(200);
  ok('matière « résille » : motif ajouré', (await garb('chest')).pattern === 1);
  ok('les pièces sont indépendantes : le bas n\'a pas changé', await E(() => NOVA.look.parts.bottom.cut === 'pantalon' && NOVA.look.parts.bottom.mat === 'cuir'));
  // superposition : des cuissardes recouvrent le pantalon sur la jambe
  await chip('Cuissardes'); await sleep(200);
  ok('superposition : les cuissardes passent par-dessus le pantalon', await E(() => { const c = NOVA.player.character.look; return c.parts.shoes.cut === 'cuissardes' && c.parts.bottom.cut === 'pantalon'; })
    && (await garb('thigh')).rough === (await garb('foot')).rough);
  await shot('p3-tenue');

  // --- apparence ---
  await page.tap('[data-tab=corps]'); await sleep(200);
  const before = await E(() => NOVA.player.character);
  await chip('Féminine'); await sleep(500);
  let s = await E(() => ({ sex: NOVA.player.character.sex, look: NOVA.look.sex, same: NOVA.player.character.root.position.distanceTo(NOVA.player.pos) < 0.01, top: NOVA.look.parts.top.cut, n: NOVA.gfx.scene.children.filter((c) => c === NOVA.player.character.root).length }));
  ok('silhouette féminine : le corps est remplacé, la tenue et la position sont conservées', s.sex === 'f' && s.look === 'f' && s.same && s.top === 'crop' && s.n === 1);
  await chip('Clair'); await page.tap('[data-tab=visage]'); await sleep(200); await chip('Queue de cheval'); await sleep(300);
  s = await E(() => ({ hair: NOVA.player.character.parts.hair?.id, attached: !!NOVA.player.character.parts.hair?.mesh.parent, skin: NOVA.look.skin }));
  ok('coiffure et teint modifiés', s.hair === 'ponytail01' && s.attached && s.skin === 'clair');
  await page.tap('[data-tab=corps]'); await sleep(200);
  await E(() => { const r = document.querySelector('#wardrobe input[type=range]'); r.value = 1.05; r.dispatchEvent(new Event('input')); }); await sleep(200);
  ok('taille réglable', Math.abs(await E(() => NOVA.look.height) - 1.05) < 0.001);
  // rotation de l'aperçu
  const y0 = await E(() => NOVA.player.character.root.rotation.y);
  await page.mouse.move(150, 200); await page.mouse.down(); await page.mouse.move(250, 200, { steps: 5 }); await page.mouse.up(); await sleep(200);
  ok('aperçu 3D : le personnage tourne en glissant', Math.abs(await E(() => NOVA.player.character.root.rotation.y) - y0) > 0.5);
  await page.tap('[data-view=visage]'); await sleep(700); await shot('p3-visage');
  ok('aperçu du visage', await E(() => NOVA.gfx.camera.position.distanceTo(NOVA.player.pos) < 2.2));

  // --- tenues enregistrées ---
  await page.tap('[data-tab=tenues]'); await sleep(200); await page.tap('#wd-save-outfit'); await sleep(300);
  await page.tap('[data-tab=tenue]'); await sleep(200); await chip('Combinaison'); await sleep(200);
  ok('nouvelle tenue composée (combinaison)', (await garb('lowerarm')).a === 1);
  await page.tap('[data-tab=tenues]'); await sleep(200); await page.tap('[data-wear="0"]'); await sleep(300);
  ok('tenue enregistrée puis reportée', await E(() => NOVA.look.parts.top.cut === 'crop') && (await garb('lowerarm')).a === 0);
  await page.tap('#wd-close'); await sleep(400);
  s = await E(() => ({ open: NOVA.wardrobe.open, input: NOVA.input.enabled, x: NOVA.player.pos.x, z: NOVA.player.pos.z }));
  ok('fermeture : le jeu reprend au même endroit', !s.open && s.input && Math.hypot(s.x - p0.x, s.z - p0.z) < 0.05);
  await page.keyboard.down('KeyW'); await sleep(900); await page.keyboard.up('KeyW');
  ok('le personnage se déplace normalement après la garde-robe', await E((p) => Math.hypot(NOVA.player.pos.x - p.x, NOVA.player.pos.z - p.z) > 0.5, p0));

  // --- persistance ---
  await E(() => NOVA.save()); await sleep(300); await page.reload(); await ready();
  s = await E(() => ({ sex: NOVA.player.character.sex, top: NOVA.look.parts.top, hair: NOVA.look.hair, h: NOVA.look.height, slot: NOVA.slot }));
  ok('apparence et tenue retrouvées après rechargement', s.sex === 'f' && s.top.cut === 'crop' && s.top.mat === 'resille' && s.hair === 'ponytail01' && Math.abs(s.h - 1.05) < 0.001);
  await page.tap('#btn-wardrobe'); await sleep(400); await page.tap('[data-tab=tenues]'); await sleep(300);
  ok('tenues enregistrées conservées', await page.locator('[data-wear]').count() === 1);

  // --- plusieurs personnages ---
  await page.tap('[data-tab=persos]'); await page.waitForSelector('#wardrobe .wd-item', { timeout: 8000 }).catch(() => {}); await sleep(300);
  ok('liste des personnages : un seul au départ', await page.locator('#wardrobe .wd-item').count() === 1);
  const firstSlot = await E(() => NOVA.slot);
  await page.tap('[data-create=m]'); await sleep(1500); await ready();
  s = await E(() => ({ slot: NOVA.slot, sex: NOVA.look.sex, top: NOVA.look.parts.top.cut }));
  ok('nouveau personnage créé avec sa propre apparence', s.slot !== firstSlot && s.sex === 'm' && s.top === 'manches', s.slot);
  await E(() => { NOVA.player.teleport({ x: -6, y: 0.15, z: 20 }, 0); }); await sleep(200); await E(() => NOVA.save()); await sleep(300);
  await page.tap('#btn-wardrobe'); await sleep(400); await page.tap('[data-tab=persos]'); await page.waitForSelector('#wardrobe .wd-item', { timeout: 8000 }).catch(() => {}); await sleep(300);
  ok('deux personnages listés', await page.locator('#wardrobe .wd-item').count() === 2);
  await page.locator('#wardrobe .wd-item:not(.on) button', { hasText: 'Jouer' }).tap(); await sleep(1500); await ready();
  s = await E(() => ({ slot: NOVA.slot, sex: NOVA.look.sex, top: NOVA.look.parts.top.cut, x: NOVA.player.pos.x }));
  ok('retour au premier personnage : apparence et position intactes', s.slot === firstSlot && s.sex === 'f' && s.top === 'crop' && Math.abs(s.x + 6) > 1);
  await page.tap('#btn-wardrobe'); await sleep(400); await page.tap('[data-tab=persos]'); await page.waitForSelector('#wardrobe .wd-item', { timeout: 8000 }).catch(() => {}); await sleep(300);
  await page.locator('#wardrobe .wd-item:not(.on) button', { hasText: 'Supprimer' }).tap(); await page.waitForFunction(() => document.querySelectorAll('#wardrobe .wd-item').length === 1, null, { timeout: 8000 }).catch(() => {});
  ok('suppression d\'un autre personnage (avec confirmation), l\'actif est protégé', await page.locator('#wardrobe .wd-item').count() === 1 && await E(() => NOVA.look.sex === 'f'));

  // --- passants ---
  s = await E(() => { const l = NOVA.npcs.npcs.map((n) => n.c.look).filter(Boolean); return { n: l.length, cuts: new Set(l.map((k) => k.parts.top.cut + k.parts.bottom.cut + k.parts.top.color)).size, f: l.filter((k) => k.sex === 'f').length }; });
  ok('passants : tenues variées, hommes et femmes', s.n >= 10 && s.cuts >= 6 && s.f >= 3 && s.f < s.n, `${s.cuts} tenues différentes sur ${s.n}`);

  ok('aucune erreur pendant la session', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
