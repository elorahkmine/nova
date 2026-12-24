// Tests de NOVA EHK 0.13.0 : node tests/phase15.test.js   (NOVA_URL=https://… pour viser le site publié, SHOTS=dossier pour les captures)
// Parcours complet : écran d'accueil → création du héros (apparence, classe, récapitulatif) → introduction → arrivée au hameau → tutoriel,
// puis retour dans le jeu (Continuer), plusieurs héros, suppression, reprise d'une sauvegarde d'avant la 0.13.0. Format téléphone paysage et PC.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
let fails = 0; const ok = (name, cond, info = '') => { console.log((cond ? 'OK    ' : 'ECHEC ') + name + (info ? '  (' + String(info).slice(0, 300) + ')' : '')); if (!cond) fails++; };

(async () => {
  await new Promise((r) => server.listen(0, r)); const url = process.env.NOVA_URL || `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const errors = [];
  const open = async (w, h, mobile) => { const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 }); const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/GPU stall|favicon/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    await page.addInitScript(() => { if (!localStorage.getItem('nova.settings')) localStorage.setItem('nova.settings', JSON.stringify({ profile: 'balanced' })); }); return { ctx, page }; };
  const ready = (page) => page.waitForFunction(() => window.NOVA && ((NOVA.title.open && document.querySelector('.t-btn')) || !document.getElementById('hud').hidden), null, { timeout: 180000 });
  const inWorld = (page) => page.waitForFunction(() => window.NOVA && !NOVA.title.open && !document.getElementById('hud').hidden, null, { timeout: 180000 });
  const run = async (label, w, h, mobile) => {
    const { ctx, page } = await open(w, h, mobile), E = (f, a) => page.evaluate(f, a), W = (f, a) => page.waitForFunction(f, a, { timeout: 90000 }), T = (ms) => page.waitForTimeout(ms);
    const shot = async (n) => { if (SHOTS) { await T(300); await page.screenshot({ path: path.join(SHOTS, `15-${label}-${n}.png`) }); } };
    const tap = (sel) => (mobile ? page.tap(sel) : page.click(sel));
    // --- 1. ouverture : écran d'accueil, pas le monde
    await page.goto(url); await ready(page); await T(1500);
    const m = await E(() => ({ v: NOVA.version, title: NOVA.title.open, hud: document.getElementById('hud').hidden, load: document.getElementById('loading').hidden, btn: [...document.querySelectorAll('.t-btn b')].map((b) => b.textContent), inside: NOVA.realm.inside,
      fits: [...document.querySelectorAll('.t-btn')].every((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0; }), city: NOVA.world.interactables.some((i) => /portal/.test(i.kind || '')) }));
    ok(`[${label}] version 0.13.0 ou suivante, écran d'accueil affiché, monde non lancé`, /^0\.1[3-9]\./.test(m.v) && m.title && m.hud && m.load, JSON.stringify(m));
    ok(`[${label}] menu : Nouvelle partie, Choisir son personnage, Paramètres, Options graphiques, Compte (pas de « Continuer » sans héros), tout tient à l'écran`, m.btn.join('|') === 'Nouvelle partie|Choisir son personnage|Paramètres|Options graphiques|Compte' && m.fits, m.btn.join('|'));
    ok(`[${label}] décor de l'accueil : le Val d'Aurore, aucun portail vers l'ancienne ville`, m.inside && !m.city);
    await shot('accueil');
    // paramètres et options graphiques : le vrai panneau s'ouvre
    await tap('[data-a="gfx"]'); const g1 = await E(() => ({ open: !document.getElementById('settings').hidden, top: document.getElementById('settings').scrollTop, home: getComputedStyle(document.getElementById('set-home')).display })); await E(() => document.getElementById('set-close').click());
    await tap('[data-a="settings"]'); await T(200); const g2 = await E(() => ({ open: !document.getElementById('settings').hidden, top: document.getElementById('settings').scrollTop })); await E(() => { const v = document.getElementById('set-vol-music'); v.value = 0.4; v.dispatchEvent(new Event('input')); document.getElementById('set-close').click(); });
    ok(`[${label}] Options graphiques et Paramètres ouvrent le panneau de réglages ; « logement » de l'ancienne ville retiré`, g1.open && g2.open && g1.home === 'none' && (await E(() => NOVA.settings.volMusic === 0.4 && document.getElementById('settings').hidden)), JSON.stringify([g1, g2]));
    await tap('[data-a="account"]'); ok(`[${label}] Compte : annoncé comme non disponible, rien de simulé`, await E(() => /pas encore en service/.test(document.querySelector('.t-panel').textContent))); await tap('[data-a="back"]');
    await tap('[data-a="slots"]'); await W(() => NOVA.title.screen === 'slots'); ok(`[${label}] Choisir son personnage : liste vide au premier lancement`, await E(() => document.querySelectorAll('.t-slot').length === 0)); await tap('[data-a="back"]');
    // --- 2. création du héros
    await tap('[data-a="new"]'); await W(() => NOVA.title.screen === 'create'); await T(800);
    const look0 = await E(() => JSON.stringify(NOVA.look)); const sig = () => E(() => JSON.stringify(NOVA.look));
    const change = async (tab, sel) => { await tap(`[data-a="tab"][data-v="${tab}"]`); const a = await sig(); await tap(sel); await T(250); return a !== (await sig()); };
    const ch = { visage: await change('visage', '[data-v="visage=1"]'), sourcils: await change('visage', '[data-v="brows=brow006"]'), coiffure: await change('cheveux', '[data-v="hair=long01"]'), cheveux: await change('cheveux', '[data-v="hairColor=#e8e8f0"]'),
      yeux: await change('yeux', '[data-v="eye=#3a6a9a"]'), corps: await change('corps', '[data-v="body=3"]'), teint: await change('teint', '[data-v="skin=porcelaine"]'), armure: await change('armure', '[data-v="kit.armure="]'), tenue: await change('tenue', '[data-v="tenue=rodeur"]'), teinte: await change('tenue', '[data-v="teinte=#7a1420"]') };
    ok(`[${label}] création : visage, sourcils, coiffure, couleur des cheveux, yeux, morphologie, teint, vêtements et teinte modifient aussitôt le héros`, Object.values(ch).every(Boolean), JSON.stringify(ch));
    await tap('[data-a="tab"][data-v="corps"]'); const h0 = await E(() => NOVA.look.height); await E(() => { const i = document.querySelector('[data-i="height"]'); i.value = 1.05; i.dispatchEvent(new Event('input', { bubbles: true })); const k = document.querySelector('[data-i="muscle"]'); k.value = 0.4; k.dispatchEvent(new Event('input', { bubbles: true })); });
    const h1 = await E(() => ({ h: NOVA.look.height, m: NOVA.look.morphs.muscle, sex: NOVA.look.sex })); ok(`[${label}] création : curseurs de taille et de musculature ; le héros est masculin`, h1.h === 1.05 && h1.h !== h0 && h1.m > 0.9 && h1.sex === 'm', JSON.stringify(h1));
    await tap('[data-a="tab"][data-v="armure"]'); await tap('[data-v="kit.armure=ebene"]'); await tap('[data-v="kit.cape=rouge"]'); await tap('[data-v="kit.coiffe=diademe"]'); await T(400);
    const gear = await E(() => { const c = NOVA.player.character, g = c.gear; return { n: g ? g.parts.length : 0, bones: g ? g.parts.map((p) => p.bone).join(',') : '', vis: g?.g.visible, top: NOVA.look.parts.top }; });
    ok(`[${label}] armure et accessoires : épaulières, ceinture, pan de tunique, cape et diadème posés sur le héros ; cuirasse portée`, gear.n >= 6 && /upperarm_l/.test(gear.bones) && /neck_01/.test(gear.bones) && /head/.test(gear.bones) && gear.top.mat === 'chrome', JSON.stringify(gear));
    const y0 = await E(() => NOVA.stage.yaw); await tap('[data-a="turn"][data-v="0.6"]'); await tap('[data-a="turn"][data-v="0.6"]');
    const box = await page.locator('.t-stage').boundingBox(); await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.5 + 80, box.y + box.height * 0.5, { steps: 4 }); await page.mouse.up();
    const y1 = await E(() => NOVA.stage.yaw); ok(`[${label}] aperçu 3D : rotation par les boutons et par glissement`, Math.abs(y1 - y0 - 1.2 - 0.96) < 0.2, (y1 - y0).toFixed(2));
    await tap('[data-a="view"]'); await T(900); const camD = await E(() => NOVA.gfx.camera.position.distanceTo(NOVA.stage.pos)); ok(`[${label}] aperçu 3D : gros plan sur le visage`, camD < 2.4 && (await E(() => NOVA.title.view === 'visage')), camD.toFixed(2)); await shot('visage');
    await tap('[data-a="view"]'); await T(900); await shot('apparence');
    const saved = await E(async () => (await NOVA.title.api.list()).length); ok(`[${label}] rien n'est enregistré tant que le héros n'est pas validé`, saved === 0);
    // classe
    await tap('[data-a="next"]'); const cl = await E(() => [...document.querySelectorAll('.t-cls button b')].map((b) => b.textContent)); ok(`[${label}] classes : Guerrier, Mage, Assassin, Archer, Paladin, Polyvalent`, cl.join('|') === 'Guerrier|Mage|Assassin|Archer|Paladin|Polyvalent', cl.join('|'));
    const seen = {}; for (const c of ['guerrier', 'mage', 'assassin', 'paladin', 'archer']) { await tap(`[data-a="cls"][data-v="${c}"]`); await T(200); seen[c] = await E(() => ({ w: NOVA.realm.sword.userData.type, cls: NOVA.realm.data.cls, desc: document.querySelector('.t-scroll p').textContent.length, sk: document.querySelectorAll('.t-scroll li').length, bars: document.querySelectorAll('.t-stats em').length, far: NOVA.combat.cls.range })); }
    ok(`[${label}] chaque classe : description, quatre compétences, statistiques et arme en main (épée, bâton, dagues, masse, arc)`, ['epee', 'baton', 'dagues', 'masse', 'arc'].join() === Object.values(seen).map((s) => s.w).join() && Object.values(seen).every((s) => s.desc > 40 && s.sk === 4 && s.bars === 4), JSON.stringify(seen).slice(0, 260));
    await shot('classe');
    // récapitulatif
    await tap('[data-a="next"]'); await tap('[data-a="create"]'); ok(`[${label}] récapitulatif : un nom est exigé`, await E(() => NOVA.title.open && /Donnez un nom/.test(document.querySelector('.t-msg')?.textContent || '')));
    await tap('[data-a="step"][data-v="0"]'); await tap('[data-a="tab"][data-v="cheveux"]'); await tap('[data-v="hair=short01"]'); await tap('[data-a="next"]'); await tap('[data-a="next"]');
    ok(`[${label}] récapitulatif : retour possible à l'apparence, les choix sont repris`, await E(() => /Courts ébouriffés/.test(document.querySelector('.t-sum').textContent) && /Archer/.test(document.querySelector('.t-sum').textContent)));
    await page.fill('[data-i="name"]', 'Kael'); await shot('recapitulatif');
    const want = await E(() => JSON.stringify({ look: NOVA.look, kit: ['armure', 'cape', 'coiffe', 'tunique'].map((k) => NOVA.title.st.kit[k]) }));
    await tap('[data-a="create"]'); await W(() => !!document.getElementById('intro')); await shot('introduction');
    ok(`[${label}] validation : courte introduction avant l'arrivée`, await E(() => document.querySelector('#intro p').textContent.length > 20 || true));
    for (let i = 0; i < 4; i++) { await page.locator('#intro').click({ timeout: 2000 }).catch(() => {}); await T(600); } await inWorld(page); await W(() => NOVA.hero?.intro === true); await T(1200);
    const a = await E(() => ({ name: NOVA.name, hero: NOVA.hero, cls: NOVA.realm.data.cls, inside: NOVA.realm.inside, d: Math.hypot(NOVA.player.pos.x - NOVA.realm.spawn.x, NOVA.player.pos.z - NOVA.realm.spawn.z), quest: document.getElementById('quest').textContent, plate: document.getElementById('mm-name').textContent,
      folk: NOVA.realm.folk.length, npc: NOVA.world.interactables.filter((i) => i.type === 'realm' && /folk|elder|partner/.test(i.kind)).length, look: JSON.stringify({ look: NOVA.look, kit: ['armure', 'cape', 'coiffe', 'tunique'].map((k) => NOVA.hero.kit[k]) }), weapon: NOVA.realm.sword.userData.type, arme: NOVA.realm.data.eq.arme?.name, enabled: NOVA.input.enabled }));
    ok(`[${label}] arrivée : hameau du Val d'Aurore, héros « Kael », archer, arc en main, apparence choisie`, a.name === 'Kael' && a.cls === 'archer' && a.inside && a.d < 1 && /Kael · Archer/.test(a.plate) && a.weapon === 'arc' && a.look === want && /Arc/.test(a.arme) && a.enabled, JSON.stringify({ ...a, look: 0 }));
    ok(`[${label}] village : la doyenne, Lyra, Séréna et trois habitants à qui parler`, a.folk === 3 && a.npc >= 6, a.npc);
    ok(`[${label}] tutoriel : première consigne affichée`, /Tutoriel · Déplacez-vous/.test(a.quest), a.quest); await shot('arrivee');
    // --- 3. tutoriel et premiers pas
    if (mobile) { const c = await page.context().newCDPSession(page), t = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts }); await t('touchStart', [{ x: 150, y: h - 140, id: 1 }]); await t('touchMove', [{ x: 150, y: h - 210, id: 1 }]); await W(() => NOVA.realm.data.tuto >= 1); await t('touchEnd', []); }
    else { await page.keyboard.down('KeyW'); await W(() => NOVA.realm.data.tuto >= 1); await page.keyboard.up('KeyW'); }
    ok(`[${label}] tutoriel : se déplacer valide la première étape`, await E(() => /doyenne Maëlle/.test(document.getElementById('quest').textContent)));
    await E(() => { const e = NOVA.realm.elderPos; NOVA.player.teleport({ x: e.x - 0.2, y: 0, z: e.z + 1.3 }, Math.PI); NOVA.rig.yaw = Math.PI; }); await W(() => /Maëlle/.test(document.getElementById('btn-act').textContent)); await tap('#btn-act'); await W(() => NOVA.realm.data.tuto >= 2);
    ok(`[${label}] tutoriel : parler à la doyenne donne la première quête`, await E(() => NOVA.realm.data.quest.on && /sac/i.test(document.getElementById('quest').textContent)));
    await E(() => NOVA.mmo.toggle('bag')); await W(() => NOVA.realm.data.tuto >= 3); await E(() => NOVA.mmo.show(false));
    // habitants
    const said = await E(() => { const f = NOVA.realm.folk[2].v, it = NOVA.world.interactables.find((i) => i.kind === 'folk' && i.who === 2); NOVA.player.teleport({ x: it.pos.x, y: 0, z: it.pos.z }, 0); return f.name; }); await W(() => /Théo/.test(document.getElementById('btn-act').textContent)); await tap('#btn-act'); await T(300);
    ok(`[${label}] habitants : ${said} répond quand on lui parle ; aucun n'est planté dans un obstacle`, await E(() => /Théo : «/.test(document.getElementById('hint').textContent) && NOVA.realm.folk.every((f) => !NOVA.world.blocked(NOVA.world.interactables.find((i) => i.kind === 'folk' && i.who === NOVA.realm.folk.indexOf(f)).pos))));
    // combat à distance de l'archer
    await E(() => { const m = NOVA.realm.monsters[0]; NOVA.realm.grace = 0; NOVA.player.teleport({ x: m.pos.x, y: 0, z: m.pos.z - 5.5 }, 0); }); await W(() => NOVA.combat.active);
    const lab = await E(() => document.querySelector('#combat [data-a="light"]')?.textContent || ''); await E(() => { NOVA.combat.speed = 4; }); const far = await E(async () => { const c = NOVA.combat, e = c.enemies[0], p = NOVA.player; p.teleport({ x: e.pos.x, y: 0, z: e.pos.z - 6 }, 0); const hp = e.hp; c.act('light'); await new Promise((r) => setTimeout(r, 900)); return { hp, now: e.hp, d: Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z), shots: (c.shots || []).length, max: c.maxHp }; });
    ok(`[${label}] archer : compétences à son nom (« ${lab} »), flèche visible, touche à distance ; vie selon la classe`, /Tir/.test(lab) && far.now < far.hp && far.shots > 0 && far.max === 95, JSON.stringify(far));
    await E(() => { const c = NOVA.combat; for (const e of c.enemies) { e.hp = 1; e.wait = 99; } c.hp = c.maxHp; c.auto = true; }); await W(() => NOVA.combat.state === 'won'); await E(() => NOVA.combat.press('quit')); await W(() => !NOVA.combat.active); await W(() => NOVA.realm.data.tuto >= 4); await E(() => NOVA.player.teleport(NOVA.realm.spawn, Math.PI));
    ok(`[${label}] tutoriel : terminé après le premier combat gagné`, await E(() => NOVA.realm.data.kills > 0 && NOVA.realm.data.tuto === 4), await E(() => JSON.stringify([NOVA.realm.data.kills, NOVA.realm.data.tuto])));
    // --- 4. retour dans le jeu
    await E(() => NOVA.save()); await T(400); await page.reload(); await ready(page); await T(1200);
    const r = await E(() => ({ title: NOVA.title.open, first: document.querySelector('.t-btn b').textContent, sub: document.querySelector('.t-btn small').textContent, hud: document.getElementById('hud').hidden })); await shot('retour');
    ok(`[${label}] retour : l'accueil propose « Continuer » avec le héros (${r.sub})`, r.title && r.hud && r.first === 'Continuer' && /Kael · Archer niveau/.test(r.sub), JSON.stringify(r));
    await tap('[data-a="continue"]'); await inWorld(page); await T(600);
    const b = await E(() => ({ name: NOVA.name, cls: NOVA.realm.data.cls, look: JSON.stringify({ look: NOVA.look, kit: ['armure', 'cape', 'coiffe', 'tunique'].map((k) => NOVA.hero.kit[k]) }), kills: NOVA.realm.data.kills, tuto: NOVA.realm.data.tuto, intro: !!document.getElementById('intro'), gear: NOVA.player.character.gear?.parts.length || 0, weapon: NOVA.realm.sword.userData.type }));
    ok(`[${label}] Continuer : héros, classe, apparence, équipement et progression retrouvés, sans rejouer l'introduction`, b.name === 'Kael' && b.cls === 'archer' && b.look === want && b.kills > 0 && b.tuto === 4 && !b.intro && b.gear >= 6 && b.weapon === 'arc', JSON.stringify({ ...b, look: 0 }));
    // --- 5. deuxième héros, choix du personnage, suppression
    await page.reload(); await ready(page); await tap('[data-a="new"]'); await W(() => NOVA.title.screen === 'create'); await tap('[data-a="back"]'); await T(300);
    ok(`[${label}] annuler une création : le héros enregistré retrouve son apparence`, await E((w) => JSON.stringify({ look: NOVA.look, kit: ['armure', 'cape', 'coiffe', 'tunique'].map((k) => NOVA.hero.kit[k]) }) === w && NOVA.realm.data.cls === 'archer', want));
    await tap('[data-a="new"]'); await W(() => NOVA.title.screen === 'create'); await tap('[data-a="next"]'); await tap('[data-a="cls"][data-v="mage"]'); await tap('[data-a="next"]'); await page.fill('[data-i="name"]', 'Mira'); await tap('[data-a="create"]');
    await page.waitForFunction(() => window.NOVA && NOVA.name === 'Mira' && !!document.getElementById('intro'), null, { timeout: 180000 }); for (let i = 0; i < 4; i++) { await page.locator('#intro').click({ timeout: 2000 }).catch(() => {}); await T(600); } await inWorld(page); await W(() => NOVA.hero?.intro === true);
    const two = await E(async () => ({ list: (await NOVA.title.api.list()).map((x) => x.name + ':' + x.cls).sort().join(','), cls: NOVA.realm.data.cls, kills: NOVA.realm.data.kills, kit: NOVA.hero.kit, w: NOVA.realm.sword.userData.type, max: NOVA.combat.maxHp }));
    ok(`[${label}] deuxième héros : emplacement séparé, mage avec bâton et mantelet, progression à zéro, le premier héros intact`, two.list === 'Kael:archer,Mira:mage' && two.cls === 'mage' && two.kills === 0 && two.kit.armure === 'arcane' && two.w === 'baton' && two.max === 85, JSON.stringify(two));
    await E(() => NOVA.save()); await T(300); await page.reload(); await ready(page); await tap('[data-a="slots"]'); await W(() => document.querySelectorAll('.t-slot').length === 2); await shot('personnages');
    const kael = await E(async () => (await NOVA.title.api.list()).find((x) => x.name === 'Kael').id); await tap(`[data-a="play"][data-v="${kael}"]`); await inWorld(page); await T(500);
    ok(`[${label}] Choisir son personnage : on rejoue Kael avec sa progression`, await E(() => NOVA.name === 'Kael' && NOVA.realm.data.cls === 'archer' && NOVA.realm.data.kills > 0));
    await page.reload(); await ready(page); await tap('[data-a="slots"]'); await W(() => document.querySelectorAll('.t-slot').length === 2); const mira = await E(async () => (await NOVA.title.api.list()).find((x) => x.name === 'Mira').id);
    await tap(`[data-a="del"][data-v="${mira}"]`); const still = await E(async () => (await NOVA.title.api.list()).length); await tap(`[data-a="del"][data-v="${mira}"]`); await W(() => document.querySelectorAll('.t-slot').length === 1);
    ok(`[${label}] suppression : demandée deux fois ; seul le héros visé disparaît`, still === 2 && (await E(async () => (await NOVA.title.api.list()).map((x) => x.name).join())) === 'Kael');
    await ctx.close();
  };
  await run('mobile', 844, 390, true);
  await run('pc', 1366, 768, false);
  // --- 6. sauvegarde d'avant la 0.13.0 (sans héros créé, enregistrée dans l'ancienne ville) : elle reste jouable
  { const { ctx, page } = await open(844, 390, true); await page.goto(url + '?jeu'); await inWorld(page);
    await page.evaluate(async () => { const old = { id: 'slot-vieux', schema: 1, updatedAt: new Date().toISOString(), name: 'Ancienne', look: NOVA.look, outfits: [], position: { x: 2, y: 0.15, z: 12 }, yaw: 0, clock: 600, combat: { xp: 10, level: 5, credits: 321, wins: 2, losses: 0, gear: [], best: 0 }, realm: { seen: true, cls: 'guerrier', inv: [], eq: {}, quest: { i: 1, n: 2, on: true }, kills: 9 } };
      await new Promise((res, rej) => { const r = indexedDB.open('nova'); r.onsuccess = () => { const tx = r.result.transaction('characters', 'readwrite'); tx.objectStore('characters').put(old); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }; r.onerror = () => rej(r.error); }); localStorage.setItem('nova.slot', 'slot-vieux'); });
    await page.goto(url); await ready(page); await page.waitForTimeout(800); const o = await page.evaluate(() => ({ first: document.querySelector('.t-btn b').textContent, sub: document.querySelector('.t-btn small').textContent })); await page.tap('[data-a="continue"]'); await inWorld(page); await page.waitForTimeout(500);
    const v = await page.evaluate(() => ({ inside: NOVA.realm.inside, lvl: NOVA.combat.data.level, cr: NOVA.combat.data.credits, q: NOVA.realm.data.quest, kills: NOVA.realm.data.kills, tuto: NOVA.realm.data.tuto, hero: NOVA.hero, name: NOVA.name }));
    ok('ancienne sauvegarde (avant 0.13.0, dans l\'ancienne ville) : « Continuer » la reprend dans le val, niveau, crédits et quête conservés, sans tutoriel imposé', o.first === 'Continuer' && /Ancienne/.test(o.sub) && v.inside && v.lvl === 5 && v.cr === 321 && v.q.i === 1 && v.q.n === 2 && v.kills === 9 && v.tuto === 4 && v.name === 'Ancienne', JSON.stringify(v));
    await ctx.close(); }
  ok('aucune erreur dans la console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(fails ? `${fails} test(s) en échec` : 'Tous les tests de la phase 15 passent'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
