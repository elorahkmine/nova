// Tests de NOVA EHK 2D (prototype 0.11.0) : node tests/phase13.test.js   (NOVA_URL=https://…/ pour viser le site publié, SHOTS=dossier pour les captures)
// Rendu isométrique, déplacements (clavier, souris, tactile), collisions, ordre de profondeur, quête, combat manuel / semi-automatique / automatique, partenaire,
// gardien, défaite, butin, équipement, et sauvegarde commune avec la version 3D (rien d'autre n'est modifié dans l'enregistrement).
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
let failed = 0;
const ok = (name, cond, extra = '') => { console.log((cond ? 'OK   ' : 'ECHEC') + ' ' + name + (extra !== '' ? '  (' + extra + ')' : '')); if (!cond) failed++; };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = (process.env.NOVA_URL || `http://localhost:${server.address().port}/`) + '2d/';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  const run = async (opts, fn) => { const ctx = await browser.newContext(opts); const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const boot = async () => { await page.goto(url); await page.waitForFunction(() => window.EHK, null, { timeout: 60000 }); }; await boot();
    await fn(page, (f, a) => page.evaluate(f, a), (f, a) => page.waitForFunction(f, a, { timeout: 90000, polling: 30 }), boot, async (n) => { if (SHOTS) { await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, `13-${n}.png`) }); } }); await ctx.close(); };

  await run({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, async (page, E, W, boot, shot) => {
    const key = (a) => E((a) => EHK.press(a), a), free = () => W(() => EHK.hero.busy <= 0 && !EHK.hero.pending.length && !(EHK.hero.cd.light > 0));
    const put = (x, y) => E(([x, y]) => { EHK.hero.x = x; EHK.hero.y = y; EHK.hero.goal = null; EHK.cam.x = x; EHK.cam.y = y; }, [x, y]);
    const s0 = await E(() => ({ v: EHK.version, title: document.title, n: EHK.monsters.length, props: EHK.props.length, hp: EHK.hero.hp, arme: EHK.realm.eq.arme.name, quest: document.getElementById('quest').textContent, cw: document.getElementById('view').width }));
    ok('prototype 2D : version 0.11, 14 monstres, décor en place, rendu haute définition', /^0\.11\./.test(s0.v) && s0.n === 14 && s0.props > 500 && s0.cw === 1688, JSON.stringify(s0));
    await page.waitForTimeout(600); const px = await E(() => { const c = document.getElementById('view'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, set = new Set(); for (let i = 0; i < d.length; i += 4 * 997) set.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); return set.size; });
    ok('l\'image est réellement dessinée (nombreuses couleurs distinctes)', px > 40, px + ' couleurs'); await page.waitForTimeout(700); await shot('hameau');
    // déplacements
    let p0 = await E(() => [EHK.hero.x, EHK.hero.y]); await page.keyboard.down('KeyD'); await W((p) => EHK.hero.x - p[0] > 0.8, p0); await page.keyboard.up('KeyD'); let p1 = await E(() => [EHK.hero.x, EHK.hero.y, EHK.hero.dir]);
    ok('clavier : « droite » déplace le héros vers la droite de l\'écran', p1[0] > p0[0] && p1[1] < p0[1], p1.map((v) => +v.toFixed(2)).join(' '));
    p0 = p1; await page.touchscreen.tap(700, 100); const j = await page.context().newCDPSession(page);
    await j.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 250, id: 1 }] }); await j.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 150, y: 310, id: 1 }] });
    await W((p) => EHK.hero.y - p[1] > 0.8 && EHK.hero.x - p[0] > 0.8, p0); const joyOn = await E(() => getComputedStyle(document.getElementById('joy')).display); await j.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    ok('tactile : la manette virtuelle déplace le héros vers le bas de l\'écran', joyOn === 'block');
    await put(58, 56.5); await E(() => { EHK.hero.x = 57; EHK.hero.y = 56; }); await page.keyboard.down('KeyA'); await page.waitForTimeout(700); await page.keyboard.up('KeyA'); const wl = await E(() => Math.hypot(EHK.hero.x - 56, EHK.hero.y - 56));
    ok('collisions : le puits arrête le héros', wl > 0.9, wl.toFixed(2));
    const lim = await E(() => !EHK.free(56, 110) && !EHK.free(69, 57) && !EHK.free(51, 46) && EHK.free(58, 60)); ok('limites du val, eau et maisons infranchissables', lim);
    // quête et partenaire
    await put(57.4, 56.2); await W(() => /nouvelle quête/.test(document.getElementById('act').textContent)); await page.locator('#act').tap(); await W(() => EHK.realm.quest.on);
    ok('la doyenne donne la quête des gelées', /gelées/.test(await E(() => document.getElementById('quest').textContent)));
    await put(54.9, 58.6); await W(() => /Lyra/.test(document.getElementById('act').textContent)); await page.locator('#act').tap(); await W(() => EHK.lyra.joined); await page.waitForTimeout(400); await shot('lyra');
    ok('Lyra, mage, rejoint l\'équipe', true);
    // combat manuel
    await E(() => { EHK.S.rng = () => 0.5; EHK.S.grace = 0; }); await put(78, 80.6); await W(() => EHK.monsters[0].aggro); await E(() => { EHK.monsters[0].wait = 99; EHK.hero.x = 78; EHK.hero.y = 78.9; EHK.hero.goal = null; });
    const h0 = await E(() => EHK.monsters[0].hp); await free(); await key('light'); await free(); const h1 = await E(() => EHK.monsters[0].hp); ok('un monstre proche attaque ; la frappe le blesse', h1 < h0, h0 + ' → ' + h1); await shot('combat');
    await E(() => { const m = EHK.monsters[0]; m.heavy = false; m.wait = 0; m.wind = m.windLen = 0.25; EHK.hero.iframe = 0; EHK.hero.guardT = 0; }); await W(() => EHK.hero.hp < EHK.maxHp()); ok('le monstre blesse le héros', true);
    await E(() => { EHK.monsters[0].wait = 99; }); await W(() => EHK.lyra.cast > 0 || EHK.S.shots.length > 0 || EHK.monsters[0].hp <= 0); ok('Lyra lance ses traits d\'arcane sur la cible', true);
    for (let i = 0; i < 12 && await E(() => EHK.monsters[0].hp > 0); i++) { await E(() => { EHK.hero.x = EHK.monsters[0].x; EHK.hero.y = EHK.monsters[0].y + 0.9; }); await free(); await key(i % 3 === 2 ? 'heavy' : 'light'); await free(); }
    const k1 = await E(() => ({ dead: EHK.monsters[0].hp <= 0, kills: EHK.realm.kills, q: EHK.realm.quest.n, xp: EHK.data.xp, cr: EHK.data.credits })); ok('monstre vaincu : expérience, crédits, quête comptée', k1.dead && k1.kills >= 1 && k1.q >= 1 && k1.xp > 0 && k1.cr > 0, JSON.stringify(k1));
    // semi-automatique puis automatique x4
    await E(() => document.getElementById('b-mode').click()); await put(74, 86.4); await W(() => EHK.monsters[1].aggro); await E(() => { EHK.hero.x = EHK.monsters[1].x; EHK.hero.y = EHK.monsters[1].y + 0.9; }); const sh = await E(() => EHK.monsters[1].hp + EHK.monsters[2].hp);
    await W((h) => EHK.monsters[1].hp + EHK.monsters[2].hp < h - 15, sh); ok('semi-automatique : les frappes partent seules', await E(() => EHK.S.mode === 'semi'));
    await E(() => { document.getElementById('b-mode').click(); document.getElementById('b-speed').click(); document.getElementById('b-speed').click(); });
    await W(() => EHK.monsters[1].hp <= 0 && EHK.monsters[2].hp <= 0); const au = await E(() => ({ mode: EHK.S.mode, sp: EHK.S.speed, q: EHK.realm.quest.n, hp: EHK.hero.hp })); ok('automatique x4 : le groupe est vaincu sans intervention', au.mode === 'auto' && au.sp === 4 && au.q === 3 && au.hp > 0, JSON.stringify(au));
    await key('guard'); ok('toute action reprend la main', await E(() => EHK.S.mode === 'manuel')); await E(() => { document.getElementById('b-speed').click(); EHK.S.grace = 99; });
    // rendu de la quête, butin, fiche
    await put(57.4, 56.2); await W(() => /rendre/.test(document.getElementById('act').textContent)); await page.locator('#act').tap(); await W(() => EHK.realm.quest.i === 1);
    const r1 = await E(() => ({ arme: EHK.realm.eq.arme.rar, inv: EHK.realm.inv.length, lvl: EHK.data.level })); ok('récompense : arme rare équipée, niveau gagné', r1.arme === 1 && r1.inv >= 1 && r1.lvl >= 2, JSON.stringify(r1));
    await page.locator('#b-hero').tap(); await W(() => !document.getElementById('panel').hidden && /Lyra/.test(document.getElementById('panel').textContent)); await shot('heros'); const inv0 = r1.inv, cr0 = await E(() => EHK.data.credits);
    await page.locator('#panel [data-do="sell"]').first().tap(); await W((n) => EHK.realm.inv.length === n - 1, inv0); ok('fiche du héros : équipe, équipement, sac ; vendre rapporte des crédits', await E((c) => EHK.data.credits > c, cr0)); await page.locator('#panel [data-do="close"]').tap();
    // gardien : frappe lourde à travers la garde, puis victoire et butin
    await E(() => { EHK.S.grace = 0; EHK.hero.hp = EHK.maxHp(); }); await put(80, 28); await W(() => EHK.monsters[13].aggro); await page.waitForTimeout(500); await shot('golem');
    await E(() => { const m = EHK.monsters[13]; m.wait = 99; EHK.hero.x = m.x; EHK.hero.y = m.y + 1.5; }); await free(); const hb = await E(() => EHK.hero.hp); await key('guard'); await E(() => { const m = EHK.monsters[13]; m.heavy = true; m.wind = m.windLen = 0.2; }); await W((h) => EHK.hero.hp < h, hb);
    ok('gardien : sa frappe lourde traverse la garde', true); await E(() => { EHK.monsters[13].hp = 4; EHK.hero.stun = 0; EHK.hero.hp = EHK.maxHp(); }); await free(); await E(() => { const m = EHK.monsters[13]; EHK.hero.x = m.x; EHK.hero.y = m.y + 1.5; }); await key('light'); await W(() => EHK.monsters[13].hp <= 0);
    const g = await E(() => ({ golem: EHK.realm.golem, rar: EHK.S.lastDrop?.rar })); ok('gardien vaincu : butin au moins Épique', g.golem && g.rar >= 2, JSON.stringify(g));
    // défaite
    await E(() => { EHK.S.grace = 0; }); await put(32, 82.6); await W(() => EHK.monsters[8].aggro); await E(() => { const m = EHK.monsters[8]; EHK.hero.hp = 1; EHK.lyra.healCd = 99; EHK.hero.x = m.x; EHK.hero.y = m.y + 0.8; EHK.hero.iframe = 0; EHK.hero.guardT = 0; m.heavy = false; m.wait = 0; m.wind = m.windLen = 0.15; });
    await W(() => EHK.data.losses === 1); const df = await E(() => ({ d: Math.hypot(EHK.hero.x - 57.5, EHK.hero.y - 59.5), hp: EHK.hero.hp === EHK.maxHp(), cr: EHK.data.credits })); ok('défaite : réveil au hameau, rien n\'est perdu', df.d < 1 && df.hp && df.cr > 0, JSON.stringify(df));
    // sauvegarde commune : les champs de la version 3D ne sont pas touchés
    await E(() => new Promise((res) => { const r = indexedDB.open('nova', 1); r.onsuccess = () => { const s = r.result.transaction('characters', 'readwrite').objectStore('characters'), g2 = s.get('slot-1'); g2.onsuccess = () => { const rec = g2.result; rec.look = { sex: 'm', marque: 'test' }; rec.social = { rel: { 2: { a: 40 } } }; rec.position = { x: 3, y: 0.15, z: 12 }; rec.combat.gear = ['gants']; s.put(rec).onsuccess = res; }; }; }));
    const before = await E(() => ({ lvl: EHK.data.level, cr: EHK.data.credits, q: EHK.realm.quest.i, kills: EHK.realm.kills, lyra: EHK.lyra.joined })); await E(() => EHK.save()); await boot();
    const after = await E(() => new Promise((res) => { const r = indexedDB.open('nova', 1); r.onsuccess = () => { const g2 = r.result.transaction('characters').objectStore('characters').get('slot-1'); g2.onsuccess = () => { const c = g2.result; res({ lvl: EHK.data.level, cr: EHK.data.credits, q: EHK.realm.quest.i, kills: EHK.realm.kills, lyra: EHK.lyra.joined, look: c.look?.marque, rel: c.social?.rel?.[2]?.a, pos: c.position?.z, gear: c.combat.gear[0], schema: c.schema }); }; }; }));
    ok('après rechargement : progression 2D conservée', after.lvl === before.lvl && after.cr === before.cr && after.q === before.q && after.kills === before.kills && after.lyra, JSON.stringify(before));
    ok('enregistrement commun : apparence, relations, position 3D et équipement d\'arène intacts', after.look === 'test' && after.rel === 40 && after.pos === 12 && after.gear === 'gants' && after.schema === 1, JSON.stringify(after));
  });

  // PC : souris et ordre de profondeur
  await run({ viewport: { width: 1366, height: 768 } }, async (page, E, W, boot, shot) => {
    const z = await E(() => EHK.zoom); await E(() => { EHK.S.grace = 99; EHK.hero.x = 58; EHK.hero.y = 60; EHK.cam.x = 58; EHK.cam.y = 60; }); await page.waitForTimeout(500); const p0 = await E(() => [EHK.hero.x, EHK.hero.y]);
    await page.mouse.click(683 + 180, 430 + 90); await W((p) => Math.hypot(EHK.hero.x - p[0], EHK.hero.y - p[1]) > 1.5 && !EHK.hero.goal, p0); const p1 = await E(() => [EHK.hero.x, EHK.hero.y]);
    ok('PC : un clic déplace le héros vers le point visé (bas-droite de l\'écran)', p1[0] > p0[0] + 1 && Math.abs(p1[1] - p0[1]) < 1.2, p1.map((v) => v.toFixed(1)).join(' ') + ' zoom ' + z.toFixed(2)); await shot('pc');
    const order = await E(() => { const t = EHK.props.find((p) => p.kind === 'tree' && EHK.free(p.x + 0.8, p.y + 0.8) && EHK.free(p.x - 0.8, p.y - 0.8)); return { front: t.x + 0.8 + t.y + 0.8 > t.key, back: t.x - 0.8 + t.y - 0.8 < t.key }; });
    ok('ordre de profondeur : devant un arbre le héros est dessiné après lui, derrière il est dessiné avant', order.front && order.back);
    await page.keyboard.press('KeyC'); await W(() => !document.getElementById('panel').hidden); ok('PC : la touche C ouvre la fiche du héros', true);
    const fps = await E(() => new Promise((r) => setTimeout(() => r(EHK.S.fps), 2500))); console.log('     images par seconde (rendu logiciel de test, non représentatif) : ' + fps);
  });
  ok('aucune erreur de page ou de console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests de la phase 13 passent');
  process.exit(failed ? 1 : 0);
})();
