// Tests de la version 0.2 : node tests/phase2.test.js   (NOVA_URL=https://… pour viser le site publié)
// Vérifie en jeu : quartier, cycle jour/nuit, passants, porte et intérieur du bar, sièges,
// véhicule (monter, conduire, collisions, descendre), audio, compatibilité des sauvegardes 0.1.
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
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
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const ready = () => page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 90000 });
  const E = (fn, arg) => page.evaluate(fn, arg);
  const until = (fn, ms = 8000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };

  // --- compatibilité : une sauvegarde au format 0.1.0 doit être reprise telle quelle ---
  await page.goto(url); await ready();
  await E(() => new Promise((res) => { const r = indexedDB.open('nova', 1); r.onsuccess = () => { const tx = r.result.transaction('characters', 'readwrite');
    tx.objectStore('characters').put({ id: 'slot-1', schema: 1, updatedAt: '2030-01-01T00:00:00.000Z', position: { x: 3, y: 0.15, z: 12 }, yaw: 1, camYaw: 1, cameraMode: 'third' });
    tx.oncomplete = res; }; }));
  await page.reload(); await ready();
  let s = await E(() => ({ x: NOVA.player.pos.x, z: NOVA.player.pos.z, v: NOVA.version, clock: NOVA.clock }));
  ok('sauvegarde 0.1.0 reprise (position conservée)', Math.hypot(s.x - 3, s.z - 12) < 0.5, `${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  ok('version', /^0\.([3-9]|\d\d)\./.test(s.v), s.v);
  ok('démarrage sans erreur', errors.length === 0, errors.join(' | '));

  // --- quartier ---
  const w = await E(() => ({ calls: NOVA.gfx.renderer.info.render.calls, tris: NOVA.gfx.renderer.info.render.triangles, colliders: NOVA.world.colliders.length,
    seats: NOVA.world.interactables.filter((i) => i.type === 'seat').length, npcs: NOVA.npcs.count, loops: NOVA.world.sidewalkLoops.length }));
  ok('quartier construit', w.colliders > 150 && w.loops === 9, `${w.colliders} colliders`);
  ok('appels de dessin contenus (géométrie fusionnée)', w.calls < 320, `${w.calls} appels, ${w.tris} triangles`);
  ok('sièges utilisables déclarés', w.seats >= 12, w.seats);

  // --- cycle jour / nuit ---
  await E(() => { NOVA.clock = 12 * 60; }); await sleep(400);
  const day = await E(() => ({ night: NOVA.sky.night, sun: NOVA.sky.sun.intensity, em: NOVA.world.nightMats[0].m.emissiveIntensity }));
  await shot('p2-jour');
  await E(() => { NOVA.clock = 23 * 60; }); await sleep(400);
  const night = await E(() => ({ night: NOVA.sky.night, sun: NOVA.sky.sun.intensity, em: NOVA.world.nightMats[0].m.emissiveIntensity }));
  ok('cycle jour/nuit : midi = jour, 23 h = nuit', day.night === 0 && night.night === 1);
  ok('cycle jour/nuit : soleil plus fort que la lune', day.sun > night.sun * 1.5, `${day.sun.toFixed(1)} / ${night.sun.toFixed(1)}`);
  ok('cycle jour/nuit : fenêtres allumées la nuit', night.em > day.em * 5, `${day.em.toFixed(2)} → ${night.em.toFixed(2)}`);
  const c0 = await E(() => NOVA.clock); await sleep(1200);
  ok('l\'heure avance', (await E(() => NOVA.clock)) > c0);

  // --- passants ---
  const n0 = await E(() => NOVA.npcs.npcs.filter((n) => n.kind === 'walk').map((n) => [n.pos.x, n.pos.z]));
  await sleep(2500);
  const n1 = await E(() => NOVA.npcs.npcs.filter((n) => n.kind === 'walk').map((n) => [n.pos.x, n.pos.z]));
  const moved = n0.filter((p, i) => Math.hypot(p[0] - n1[i][0], p[1] - n1[i][1]) > 0.3).length;
  ok('passants : ils se déplacent', moved >= n0.length / 2, `${moved}/${n0.length} en marche`);
  const inWall = await E(() => NOVA.npcs.npcs.filter((n) => n.kind === 'walk' && NOVA.world.blocked(n.pos)).length);
  ok('passants : aucun dans un mur', inWall === 0, inWall);
  ok('habitants du bar présents (barman + client)', await E(() => NOVA.npcs.npcs.some((n) => n.kind === 'stand') && NOVA.npcs.npcs.some((n) => n.kind === 'sit')));

  // --- porte automatique et intérieur ---
  await E(() => { NOVA.player.teleport({ x: 26, y: 0, z: 0 }); NOVA.rig.yaw = -Math.PI / 2; NOVA.rig.pitch = 0.1; });
  await sleep(600);
  ok('porte fermée à distance', await E(() => NOVA.world.barDoor.open === 0));
  await shot('p2-bar-facade');
  await page.keyboard.down('KeyW');
  ok('porte : s\'ouvre à l\'approche', await until(() => NOVA.world.barDoor.open > 0.9));
  ok('on entre dans le bar à pied', await until(() => NOVA.world.bar.inside(NOVA.player.pos) && NOVA.player.pos.x > 37));
  await page.keyboard.up('KeyW'); await sleep(600);
  s = await E(() => ({ x: NOVA.player.pos.x, inside: NOVA.world.bar.inside(NOVA.gfx.camera.position), rain: NOVA.gfx.scene.children.find((c) => c.isLineSegments).visible }));
  ok('intérieur : la pluie ne tombe pas dedans', s.inside ? !s.rain : true, 'caméra dedans : ' + s.inside);
  await shot('p2-bar-interieur');
  await page.keyboard.down('KeyW'); await sleep(3000); await page.keyboard.up('KeyW');
  ok('intérieur : mur du fond et comptoir infranchissables', await E(() => NOVA.player.pos.x < 45.2 && !NOVA.world.blocked(NOVA.player.pos)), 'x=' + (await E(() => NOVA.player.pos.x.toFixed(2))));
  await E(() => { NOVA.player.teleport({ x: 40, y: 0.15, z: 0 }); }); await page.keyboard.press('Space'); await sleep(900);
  ok('intérieur : saut sans traverser le plafond', await E(() => NOVA.player.pos.y < 2 && NOVA.world.bar.inside(NOVA.player.pos)));

  // --- s'asseoir (action contextuelle) ---
  await E(() => { NOVA.player.teleport({ x: 37.2, y: 0.15, z: 7.3 }); NOVA.rig.yaw = Math.PI; }); await sleep(400);
  const label = await E(() => document.getElementById('btn-act').hidden ? null : document.getElementById('btn-act').textContent);
  ok('bouton contextuel « S\'asseoir » près d\'un canapé', !!label && label.includes('asseoir'), label);
  await page.tap('#btn-act'); await sleep(700);
  ok('assis sur le canapé', await E(() => NOVA.player.seated && NOVA.player.pos.y > 0.4));
  await shot('p2-assis');
  ok('le bouton devient « Se lever »', (await E(() => document.getElementById('btn-act').textContent)).includes('lever'));
  await page.tap('#btn-act'); await until(() => !NOVA.player.seated, 5000); await sleep(300);
  ok('relevé, hors du canapé', await E(() => !NOVA.player.seated && !NOVA.world.blocked(NOVA.player.pos)));
  ok('sortie du bar par la porte', await (async () => { await E(() => { NOVA.player.teleport({ x: 38, y: 0.15, z: 0 }); NOVA.rig.yaw = Math.PI / 2; });
    await page.keyboard.down('KeyW'); const r = await until(() => NOVA.player.pos.x < 32); await page.keyboard.up('KeyW'); return r; })());

  // --- véhicule ---
  await E(() => { NOVA.player.teleport({ x: 18, y: 0.15, z: 9 }); NOVA.rig.yaw = -Math.PI / 2; }); await sleep(400);
  ok('voiture garée : obstacle pour le piéton', await (async () => { await page.keyboard.down('KeyW'); await sleep(1500); await page.keyboard.up('KeyW'); return E(() => NOVA.player.pos.x < 19.4); })());
  ok('bouton contextuel « Conduire »', ((await E(() => document.getElementById('btn-act').textContent)) || '').includes('Conduire'));
  await page.tap('#btn-act'); await sleep(500);
  ok('au volant', await E(() => !!NOVA.driving && NOVA.car.driver));
  const z0 = await E(() => NOVA.car.pos.z);
  await page.keyboard.down('KeyW');
  ok('la voiture accélère', await until(() => NOVA.car.speed > 6));
  await shot('p2-conduite');
  await sleep(1200); await page.keyboard.up('KeyW');
  ok('la voiture avance sur la chaussée', (await E(() => NOVA.car.pos.z)) < z0 - 5);
  // virage puis collision volontaire contre les immeubles
  await page.keyboard.down('KeyW'); await page.keyboard.down('KeyD'); await sleep(1800); await page.keyboard.up('KeyD');
  ok('la voiture tourne', Math.abs(await E(() => NOVA.car.yaw)) > 0.4, 'cap=' + (await E(() => NOVA.car.yaw.toFixed(2))));
  await sleep(6000); await page.keyboard.up('KeyW');
  const car = await E(() => { const c = NOVA.car, f = c.forward; let inside = 0;
    for (const o of [-1.35, 0, 1.35]) { const p = { x: c.pos.x + f.x * o, y: 0.2, z: c.pos.z + f.z * o };
      if (NOVA.world.colliders.some((k) => !k.off && k !== c.collider && k.box.max.y > 0.1 && p.x > k.box.min.x && p.x < k.box.max.x && p.z > k.box.min.z && p.z < k.box.max.z)) inside++; }
    return { inside, x: c.pos.x, z: c.pos.z, speed: c.speed }; });
  ok('la voiture ne traverse ni immeubles ni trottoirs', car.inside === 0 && Math.abs(car.x) < 80 && Math.abs(car.z) < 80, `${car.x.toFixed(1)}, ${car.z.toFixed(1)}`);
  await until(() => Math.abs(NOVA.car.speed) < 1.4, 6000);
  ok('bouton « Sortir » à l\'arrêt', ((await E(() => document.getElementById('btn-act').textContent)) || '').includes('Sortir'));
  // changement de caméra au volant
  await page.keyboard.press('KeyV'); await sleep(500);
  ok('caméra cockpit sans quitter le volant', await E(() => NOVA.rig.mode === 'first' && !!NOVA.driving));
  await shot('p2-cockpit');
  await page.keyboard.press('KeyV'); await sleep(400);
  await page.tap('#btn-act'); await sleep(500);
  s = await E(() => ({ driving: !!NOVA.driving, blocked: NOVA.world.blocked(NOVA.player.pos), d: Math.hypot(NOVA.player.pos.x - NOVA.car.pos.x, NOVA.player.pos.z - NOVA.car.pos.z), ground: NOVA.player.pos.y }));
  ok('descente : à pied, à côté de la voiture, hors obstacle', !s.driving && !s.blocked && s.d < 4, 'distance ' + s.d.toFixed(1));
  await sleep(600);
  ok('descente : le joueur retrouve le sol', await E(() => NOVA.player.onGround));

  // --- audio ---
  s = await E(() => ({ started: NOVA.audio.started, state: NOVA.audio.ctx && NOVA.audio.ctx.state, rain: NOVA.audio.started && NOVA.audio.rainGain.gain.value }));
  ok('audio : démarré après un geste du joueur', s.started && s.state === 'running', s.state);
  ok('audio : pluie audible à l\'extérieur', s.rain > 0.01, s.rain && s.rain.toFixed(3));
  await E(() => { NOVA.player.teleport({ x: 40, y: 0.15, z: 0 }); NOVA.rig.yaw = -Math.PI / 2; }); await sleep(1500);
  s = await E(() => ({ rain: NOVA.audio.rainGain.gain.value, music: NOVA.audio.musicGain.gain.value }));
  ok('audio : dans le bar, pluie étouffée et musique présente', s.music > 0.3 && s.rain < 0.12, `pluie ${s.rain.toFixed(3)}, musique ${s.music.toFixed(2)}`);
  await page.tap('#btn-settings'); await sleep(200);
  await E(() => { const e = document.getElementById('set-vol-master'); e.value = 0; e.dispatchEvent(new Event('input')); });
  ok('audio : le réglage de volume agit', await E(() => NOVA.audio.master.gain.value === 0 && NOVA.settings.volMaster === 0));
  await E(() => { const e = document.getElementById('set-vol-master'); e.value = 0.8; e.dispatchEvent(new Event('input')); });
  await page.tap('#set-close');

  // --- sauvegarde : heure et voiture retrouvées ---
  const before = await E(() => ({ clock: NOVA.clock, cx: NOVA.car.pos.x, cz: NOVA.car.pos.z }));
  await E(() => NOVA.save()); await sleep(300); await page.reload(); await ready();
  s = await E(() => ({ clock: NOVA.clock, cx: NOVA.car.pos.x, cz: NOVA.car.pos.z }));
  ok('sauvegarde : heure du monde conservée', Math.abs(s.clock - before.clock) < 5);
  ok('sauvegarde : voiture retrouvée là où elle a été laissée', Math.hypot(s.cx - before.cx, s.cz - before.cz) < 0.1);

  // --- transfert de sauvegarde (export → effacement → import) ---
  await page.tap('#btn-settings'); await sleep(200); await page.tap('#save-export'); await page.waitForFunction(() => document.getElementById('save-code').value.length > 10, null, { timeout: 15000 }).catch(() => {});
  const code = await E(() => document.getElementById('save-code').value);
  ok('export : un code de sauvegarde est produit', /^NOVA1:/.test(code), code.length + ' caractères');
  await E(() => { document.getElementById('save-code').value = 'NOVA1:abcd'; }); await page.tap('#save-import'); await sleep(300);
  ok('import : un code invalide est refusé', (await E(() => document.getElementById('save-note').textContent)).includes('invalide'));
  await E(() => new Promise((res) => { const r = indexedDB.open('nova', 1); r.onsuccess = () => { const tx = r.result.transaction('characters', 'readwrite'); tx.objectStore('characters').clear(); tx.oncomplete = res; }; }));
  await E((c) => { document.getElementById('save-code').value = c; }, code); await page.tap('#save-import');
  await sleep(1500); await ready();
  s = await E(() => ({ cx: NOVA.car.pos.x, cz: NOVA.car.pos.z }));
  ok('import : la partie exportée est retrouvée après effacement', Math.hypot(s.cx - before.cx, s.cz - before.cz) < 0.1);
  s = await E(() => ({ human: !!NOVA.player.character.mixer, npc: NOVA.npcs.npcs.filter((n) => n.c.mixer).length, all: NOVA.npcs.count, anim: NOVA.player.character.current }));
  ok('personnage humain animé chargé (joueur et passants)', s.human && s.npc === s.all, `${s.npc}/${s.all} passants, animation « ${s.anim} »`);
  await E(() => { NOVA.player.teleport({ x: 0, y: 0.15, z: 14 }, 0); NOVA.rig.yaw = 0; });
  await page.keyboard.down('KeyW'); await sleep(1600);
  ok('animation de marche pendant le déplacement', /Walk|Jog|Sprint/.test(await E(() => NOVA.player.character.current)), await E(() => NOVA.player.character.current));
  await page.keyboard.up('KeyW');
  ok('halo lumineux actif sur ce profil', await E(() => !!NOVA.gfx.composer === !!NOVA.gfx.profile.bloom));

  ok('aucune erreur pendant la session', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
