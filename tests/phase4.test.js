// Tests de la version 0.5 : node tests/phase4.test.js   (NOVA_URL=https://… pour viser le site publié)
// Vérifie en jeu : morphologie féminine et masculine, visage, pièces modelées qui suivent le corps, aperçu 3D, migration des sauvegardes.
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
  // photographie du corps : hauteur, et mesures prises directement sur les sommets (mètres)
  const snap = () => E(() => {
    const c = NOVA.player.character, p = c.mesh.geometry.attributes.position.array, H = c.bodyHeight; let chest = 0, hips = 0, waist = 9, nose = 0, sum = 0;
    for (let i = 0; i < p.length; i += 3) { const x = Math.abs(p[i]), y = p[i + 1] / H, z = p[i + 2]; sum += p[i] * 3 + p[i + 1] * 5 + z * 7;
      if (y > 0.70 && y < 0.76 && x < 0.12 && z > chest) chest = z; if (y > 0.50 && y < 0.54 && x > hips && x < 0.3) hips = x; if (y > 0.9 && x < 0.01 && z > nose) nose = z; }
    return { H, chest, hips, nose, sum, outfit: c.parts.outfit ? Array.from(c.parts.outfit.mesh.geometry.attributes.position.array.slice(0, 600)).reduce((a, b) => a + Math.abs(b), 0) : 0, tris: c.mesh.geometry.index.count / 3 };
  });

  await page.goto(url); await ready();
  ok('démarrage sans erreur', errors.length === 0, errors.join(' | '));
  let s = await E(() => ({ v: NOVA.version, human: NOVA.player.character.constructor.name, bones: NOVA.player.character.skeleton?.bones.length, pieces: Object.keys(NOVA.player.character.parts || {}) }));
  ok('version 0.6.x et nouveau corps chargés', /^0\.([6-9]|\d\d)\./.test(s.v) && s.human === 'Human' && s.bones > 40, `${s.human}, ${s.bones} os, pièces : ${s.pieces.join(' ')}`);

  // --- morphologie féminine ---
  await page.tap('#btn-wardrobe'); await sleep(400); await chip('Féminine'); await sleep(400);
  await E(() => document.getElementById('wd-zero').click()); await sleep(300);
  const f0 = await snap();
  ok('corps féminin : curseurs de poitrine présents', await slide('bust', 1)); await sleep(250);
  const f1 = await snap();
  ok('poitrine : le volume change, la taille du corps non', f1.chest - f0.chest > 0.015 && Math.abs(f1.H - f0.H) < 0.002, `+${((f1.chest - f0.chest) * 100).toFixed(1)} cm`);
  await slide('hipsW', 1); await sleep(250);
  const f2 = await snap();
  ok('hanches : réglage indépendant de la poitrine', f2.hips - f1.hips > 0.008 && Math.abs(f2.chest - f1.chest) < 0.003, `+${((f2.hips - f1.hips) * 100).toFixed(1)} cm de demi-largeur`);
  await shot('p4-femme-corps');
  s = await E(() => ({ groups: [...document.querySelectorAll('#wardrobe .wd-body h3')].map((h) => h.firstChild.textContent), n: document.querySelectorAll('#wardrobe [data-morph]').length }));
  ok('créateur : groupes de réglages du corps', ['Torse', 'Poitrine', 'Taille', 'Hanches', 'Jambes', 'Bras'].every((g) => s.groups.some((x) => x.includes(g))), s.n + ' curseurs : ' + s.groups.join(', '));
  await page.locator('#wardrobe [data-reset=poitrine]').tap(); await sleep(300);
  const f4 = await snap();
  ok('réinitialiser un groupe ne touche pas aux autres', Math.abs(f4.chest - f0.chest) < 0.012 && f4.hips - f0.hips > 0.008);

  await slide('stature', 1); await sleep(250);
  const f3 = await snap();
  ok('stature : le corps grandit', f3.H - f4.H > 0.05 && f3.H < 2.0, `${f4.H.toFixed(2)} m → ${f3.H.toFixed(2)} m`);
  // --- pièces modelées : elles suivent la morphologie ---
  await page.tap('[data-tab=tenue]'); await sleep(200); await chip('Chemisier & jupe crayon'); await sleep(400); await chip('Bottines'); await sleep(600);
  const o0 = await snap();
  s = await E(() => { const c = NOVA.player.character; return { outfit: c.parts.outfit?.id, shoes: c.parts.shoes?.id, skinned: c.parts.outfit?.mesh.skeleton === c.skeleton }; });
  ok('tenue et chaussures modelées portées', s.outfit === 'female_elegant01' && s.shoes === 'shoes03' && s.skinned && o0.tris < f4.tris, `corps masqué sous la tenue : ${f4.tris} → ${o0.tris} triangles`);
  await page.tap('[data-tab=corps]'); await sleep(200); await slide('bust', 1); await slide('weight', 0.8); await sleep(300);
  const o1 = await snap();
  ok('la tenue épouse la nouvelle morphologie', Math.abs(o1.outfit - o0.outfit) > 0.5, 'écart ' + Math.abs(o1.outfit - o0.outfit).toFixed(2));
  await shot('p4-femme-tenue');

  // --- visage ---
  await page.tap('[data-tab=visage]'); await sleep(300);
  const v0 = await snap();
  ok('visage : curseur du nez présent', await slide('noseD', 1)); await sleep(250);
  const v1 = await snap();
  ok('nez : le visage change, le corps non', v1.nose - v0.nose > 0.002 && Math.abs(v1.chest - v0.chest) < 0.001 && Math.abs(v1.H - v0.H) < 0.003, `+${((v1.nose - v0.nose) * 1000).toFixed(1)} mm`);
  await slide('cheekB', 1); await slide('eyeS', 1); await slide('lipUp', 1); await sleep(250);
  ok('mâchoire, yeux, lèvres : réglages pris en compte', (await snap()).sum !== v1.sum && await E(() => NOVA.look.morphs.cheekB === 1 && NOVA.look.morphs.eyeS === 1));
  await chip('Tresse'); await chip('Arqués'); await sleep(400);
  s = await E(() => { const c = NOVA.player.character; return { hair: c.parts.hair?.id, brow: c.parts.brow?.id, lash: !!c.parts.lash }; });
  ok('coiffure, sourcils et cils modelés', s.hair === 'braid01' && s.brow === 'brow002' && s.lash);
  await E(() => document.querySelector('#wardrobe .wd-sw[data-v="#c8203a"]').click()); await sleep(200);
  s = await E(() => ({ lip: NOVA.look.lipColor, a: NOVA.player.character.skinMat.userData.cloth.uLips.value.w }));
  ok('maquillage : rouge à lèvres appliqué', s.lip === '#c8203a' && s.a > 0.5);
  await sleep(1500); await shot('p4-femme-visage');

  // --- aperçu 3D ---
  const cam = () => E(() => { const c = NOVA.gfx.camera.position, p = NOVA.player.pos; return { d: Math.hypot(c.x - p.x, c.z - p.z), y: c.y - p.y }; });
  await page.tap('[data-view=corps]'); await sleep(900); const c0 = await cam();
  await page.tap('[data-view=visage]'); await sleep(900); const c1 = await cam();
  ok('aperçu : vue du visage à hauteur des yeux', c1.d < c0.d * 0.5 && Math.abs(c1.y - await E(() => NOVA.player.character.eyeHeight)) < 0.12, `distance ${c0.d.toFixed(2)} → ${c1.d.toFixed(2)} m`);
  await page.locator('#wardrobe .wd-zoom').first().tap(); await page.locator('#wardrobe .wd-zoom').first().tap(); await sleep(900);
  ok('aperçu : zoom', (await cam()).d < c1.d * 0.85);
  s = await E(() => { const cam = NOVA.gfx.camera, c = NOVA.player.character, THREE_ = cam.position.constructor, eye = new THREE_(c.root.position.x, c.root.position.y + c.eyeHeight, c.root.position.z).project(cam); return { x: eye.x, y: eye.y, z: eye.z }; });
  ok('aperçu : le visage est dans le cadre', Math.abs(s.x) < 0.95 && Math.abs(s.y) < 0.95 && s.z < 1, `x ${s.x.toFixed(2)}, y ${s.y.toFixed(2)}`);

  // --- morphologie masculine ---
  await page.tap('[data-tab=corps]'); await sleep(300); await chip('Masculine'); await sleep(500); await E(() => document.getElementById('wd-zero').click()); await sleep(300);
  await page.tap('[data-tab=tenue]'); await sleep(200); await chip('Aucune \\(pièces près du corps\\)'); await sleep(300); await page.tap('[data-tab=corps]'); await sleep(300);
  const m0 = await snap();
  ok('corps masculin : pas de réglage de poitrine féminine', !(await slide('bust', 1)) && await E(() => NOVA.player.character.sex === 'm'));
  await slide('muscle', 1); await slide('pecs', 1); await slide('shoulders', 1); await sleep(300);
  const m1 = await snap();
  ok('musculature, pectoraux, épaules : le torse change', m1.sum !== m0.sum && m1.chest - m0.chest > 0.004, `torse +${((m1.chest - m0.chest) * 100).toFixed(1)} cm`);
  await slide('belly', 1); await slide('thighs', -1); await sleep(300);
  ok('ventre et cuisses réglables', (await snap()).sum !== m1.sum);
  await shot('p4-homme-corps');
  await E(() => document.getElementById('wd-random').click()); await sleep(400);
  ok('morphologie aléatoire', await E(() => Object.keys(NOVA.look.morphs).length > 8));

  // --- persistance et migration ---
  await slide('muscle', 0.5); await page.tap('#wd-close'); await sleep(400);
  const kept = await E(() => JSON.stringify(NOVA.look));
  await E(() => NOVA.save()); await sleep(400); await page.reload(); await ready();
  ok('apparence complète retrouvée après rechargement', await E((k) => JSON.stringify(NOVA.look) === k, kept));
  s = await E(async () => {
    const { normalizeLook } = await import('./src/character/Wardrobe.js');
    const old = normalizeLook({ sex: 'f', skin: 'clair', hair: 'hair_buns', hairColor: '#ff2bd6', height: 1.05, build: 1.1, parts: { top: { cut: 'crop', mat: 'resille', color: '#ff2bd6' } } });
    const v2 = normalizeLook({ jacket: 0x3a3f5c, pants: 0x22242c, hair: 0x101014 });
    return { hair: old.hair, w: old.morphs.weight, top: old.parts.top.cut, h: old.height, skin: old.skin, v2: v2.parts.top.color, brows: old.brows };
  });
  ok('sauvegardes 0.4 et antérieures : apparence convertie sans perte', s.hair === 'ponytail01' && s.w > 0.3 && s.top === 'crop' && s.h === 1.05 && s.skin === 'clair' && s.v2 === '#3a3f5c' && !!s.brows, JSON.stringify(s));

  // --- passants ---
  s = await E(() => { const l = NOVA.npcs.npcs.map((n) => n.c); return { n: l.length, human: l.filter((c) => c.parts).length, outfits: new Set(l.map((c) => c.parts?.outfit?.id || '-')).size, hairs: new Set(l.map((c) => c.parts?.hair?.id)).size, shapes: new Set(l.map((c) => c.shapeKey)).size }; });
  ok('passants : morphologies, coiffures et tenues variées', s.human === s.n && s.shapes === s.n && s.outfits >= 3 && s.hairs >= 3, JSON.stringify(s));
  await E(() => { NOVA.player.teleport({ x: 0, y: 0.15, z: 14 }, 0); NOVA.rig.yaw = 0; }); await page.keyboard.down('KeyW'); await sleep(1600);
  ok('animation de marche avec le nouveau squelette', /Walk|Jog|Sprint/.test(await E(() => NOVA.player.character.current)));
  await page.keyboard.up('KeyW'); await shot('p4-jeu');
  ok('aucune erreur pendant la session', errors.length === 0, errors.join(' | '));

  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent');
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
