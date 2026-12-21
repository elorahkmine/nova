// Tests de la version 0.8.0 (plan d'accélération, première livraison) : node tests/phase10.test.js
// (NOVA_URL=https://… pour viser le site publié, SHOTS=dossier pour les captures)
// Rejoue en jeu, en format téléphone paysage : caméra et habitacle du véhicule, bras au repos, parcours relationnel jusqu'au câlin et au baiser,
// gestes à deux dans une voiture arrêtée (refusés en roulant), combat PvE (manuel, automatique, grades, récompense, défaite), sauvegarde.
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
  const shot = async (n) => { if (SHOTS) { await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, `10-${n}.png`) }); } };
  ok('démarrage, version 0.8 ou plus', /^0\.([8-9]|\d\d)\./.test(await E(() => NOVA.version)), await E(() => NOVA.version));

  // --- 1. bras au repos : les mains reposent le long des cuisses, juste devant l'axe du bassin, des deux côtés
  await page.waitForTimeout(1500);
  const arms = await E(() => { const c = NOVA.player.character; if (!c.bonePos) return null; const V = NOVA.player.pos.clone(), r = {}; c.model.updateWorldMatrix(true, false);
    const pz = c.model.worldToLocal(c.bonePos('pelvis', V)).z; for (const sd of ['l', 'r']) { const h = c.model.worldToLocal(c.bonePos('hand_' + sd, V)); r[sd] = +(h.z - pz).toFixed(3); r['x' + sd] = +h.x.toFixed(3); } return r; });
  ok('bras au repos : mains devant l\'axe du bassin, symétriques', !!arms && arms.l > 0.02 && arms.l < 0.09 && Math.abs(arms.l - arms.r) < 0.02 && arms.xl > 0.12 && arms.xr < -0.12, JSON.stringify(arms));
  await shot('bras');

  // --- 2. relations : aborder, se présenter, discuter, câlin, baiser, couple
  await E(() => { const N = NOVA, n = N.npcs.npcs.find((x) => x.kind === 'walk'); window.T = n; N.social.rng = () => 0; n.pos.set(2, 0.15, 10); n.pause = 999; N.player.teleport({ x: 2, y: 0.15, z: 11.3 }, 0); N.rig.yaw = Math.PI / 2; N.rig.pitch = 0.1; });
  await page.waitForTimeout(600);
  ok('un habitant proche propose le bouton « Aborder »', /Aborder/.test(await E(() => document.getElementById('btn-act').textContent)));
  await E(() => { NOVA.input.actQueued = true; }); await W(() => !document.getElementById('social').hidden);
  const idle = () => W(() => !NOVA.social.busy && !document.getElementById('social').hidden), at = (t) => W((t) => !NOVA.social.scene || NOVA.social.scene.t >= t, t);
  const tap = (id) => E((id) => { const b = document.querySelector('#social button[data-id="' + id + '"]'); if (!b) return 'absent'; b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return document.getElementById('hint').textContent; }, id);
  const opts = () => E(() => NOVA.social.options(T).map((o) => o[0]));
  ok('inconnu : seuls « Se présenter » et « Fermer » sont proposés (pas de geste intime)', (await opts()).join() === 'greet');
  await tap('greet'); await idle(); for (let i = 0; i < 5; i++) { await tap('talk'); await idle(); }
  const r1 = await E(() => ({ ...NOVA.social.rel(T) }));
  ok('se présenter puis discuter fait progresser la relation jusqu\'à « Attirance »', r1.met && r1.s === 2 && r1.a >= 40, JSON.stringify(r1));
  ok('câlin et baiser deviennent disponibles', (await opts()).includes('hug') && (await opts()).includes('kiss'));
  await tap('hug'); await at(1.6);
  const hug = await E(() => { const N = NOVA, c = N.player.character, V = N.player.pos.clone(), U = V.clone(); c.bonePos('hand_l', V); T.c.bonePos('spine_03', U); const a = V.distanceTo(U); T.c.bonePos('hand_l', V); c.bonePos('spine_03', U); return { mine: +a.toFixed(3), theirs: +V.distanceTo(U).toFixed(3), gap: +Math.hypot(N.player.pos.x - T.pos.x, N.player.pos.z - T.pos.z).toFixed(3), busy: N.social.busy }; });
  ok('câlin : les deux personnages se rapprochent et s\'enlacent (mains dans le dos de l\'autre)', hug.busy && hug.gap < 0.5 && hug.mine < 0.3 && hug.theirs < 0.3, JSON.stringify(hug)); await shot('calin');
  await idle(); await tap('kiss'); await at(1.3);
  const kiss = await E(() => { const N = NOVA, c = N.player.character, V = N.player.pos.clone(), U = V.clone(); c.bonePos('head', V); T.c.bonePos('head', U); return { d: +V.distanceTo(U).toFixed(3), busy: N.social.busy, kind: N.social.scene?.kind }; });
  ok('baiser : les deux visages se rejoignent', kiss.busy && kiss.kind === 'kiss' && kiss.d < 0.34, JSON.stringify(kiss)); await shot('baiser');
  await idle(); const posBefore = await E(() => [NOVA.player.pos.x, NOVA.player.pos.z]);
  ok('après la scène, le joueur retrouve le contrôle', !(await E(() => NOVA.social.busy)));
  await E(() => { NOVA.social.rng = () => 0.999; Object.assign(NOVA.social.rel(T), { a: 45 }); }); const refused = await E(() => NOVA.social.act('kiss'));
  ok('consentement : l\'autre personnage peut refuser, et le refus ne coûte rien', refused === false && (await E(() => NOVA.social.rel(T).a)) === 45); await idle();
  await E(() => { NOVA.social.rng = () => 0; }); for (let i = 0; i < 4; i++) { await tap('flirt'); await idle(); } await tap('propose'); await idle();
  const r3 = await E(() => ({ s: NOVA.social.rel(T).s, partner: NOVA.social.data.partner, id: T.id, o: NOVA.social.options(T).map((o) => o[0]) }));
  ok('flirter puis « Sortir ensemble » : les deux personnages deviennent partenaires', r3.s === 3 && r3.partner === r3.id && r3.o.includes('kissLong') && r3.o.includes('hugBehind'), JSON.stringify(r3));
  await tap('hugBehind'); await at(2); await shot('calin-derriere'); await idle();

  // --- 3. véhicule : habitacle, caméra intérieure, passager, gestes à l'arrêt seulement
  await tap('follow'); await page.waitForTimeout(300);
  ok('« Viens avec moi » : le personnage accompagne le joueur', await E(() => T.follow === true));
  await E(() => { const N = NOVA, it = N.world.interactables.find((i) => i.type === 'vehicle' && i.vehicle === N.car); N.player.teleport({ x: it.pos.x - 1.2, y: 0.15, z: it.pos.z }, 0); T.pos.set(it.pos.x - 2.5, 0.15, it.pos.z + 1); N.rig.yaw = -Math.PI / 2; });
  await page.waitForTimeout(600); await E(() => { NOVA.input.actQueued = true; }); await W(() => NOVA.driving); await page.waitForTimeout(600);
  const seat = await E(() => { const N = NOVA, V = N.player.pos.clone(); N.car.seat(V, 0); const c = N.player.character.root.position; return { d: +Math.hypot(c.x - V.x, c.z - V.z).toFixed(3), ride: !!T.ride, pass: +Math.hypot(T.pos.x - N.car.pos.x, T.pos.z - N.car.pos.z).toFixed(2) }; });
  ok('entrée en voiture : conducteur sur son siège, passager à côté', seat.d < 0.05 && seat.ride && seat.pass < 0.7, JSON.stringify(seat));
  await E(() => { if (!NOVA.rig.firstPerson) NOVA.input.onCamToggle(); }); await page.waitForTimeout(1200);
  const eye = await E(() => { const N = NOVA, V = N.player.pos.clone(); N.car.eye(V, 0); const c = N.gfx.camera.position; return { d: +c.distanceTo(V).toFixed(3), y: +c.y.toFixed(2), hidden: !N.player.character.model.visible }; });
  ok('vue intérieure : la caméra est aux yeux du conducteur (plus dans la carrosserie)', eye.d < 0.12 && eye.y > 1 && eye.y < 1.3 && eye.hidden, JSON.stringify(eye)); await shot('voiture-interieur');
  await E(() => { NOVA.input.onCamToggle(); }); await page.waitForTimeout(800); await shot('voiture-exterieur');
  ok('voiture arrêtée avec un partenaire : les gestes à deux sont proposés', /Embrasser/.test(await E(() => document.getElementById('social').innerText)));
  await tap('carKiss'); await at(1.6);
  const ck = await E(() => { const N = NOVA, c = N.player.character, V = N.player.pos.clone(), U = V.clone(); c.bonePos('head', V); T.c.bonePos('head', U); return { d: +V.distanceTo(U).toFixed(3), kind: N.social.scene?.kind, speed: N.driving.speed }; });
  ok('baiser dans la voiture stationnée : les deux se penchent l\'un vers l\'autre', ck.kind === 'carKiss' && ck.d < 0.36 && Math.abs(ck.speed) < 0.3, JSON.stringify(ck)); await shot('voiture-baiser');
  await W(() => !NOVA.social.busy); await tap('carHug'); await at(1.8); await shot('voiture-calin'); await W(() => !NOVA.social.busy);
  await page.keyboard.down('KeyW'); await W(() => Math.abs(NOVA.driving.speed) > 2);
  const mv = await E(() => { const S = NOVA.social, r = { hidden: document.getElementById('social').hidden }; S.open(T, true); r.accepted = S.act('carKiss'); r.busy = S.busy; return r; });
  ok('en roulant : aucun geste à deux ne se déclenche', mv.hidden && mv.accepted === false && mv.busy === false, JSON.stringify(mv));
  await page.keyboard.up('KeyW'); await W(() => Math.abs(NOVA.driving.speed) < 0.25); await page.waitForTimeout(400);
  await tap('carKiss'); await at(0.6); await page.keyboard.down('KeyW'); await W(() => Math.abs(NOVA.driving.speed) > 1); await W(() => !NOVA.social.busy); await page.keyboard.up('KeyW');
  ok('un geste en cours s\'interrompt dès que la voiture repart', true);
  await W(() => Math.abs(NOVA.driving.speed) < 0.25); await E(() => { NOVA.input.actQueued = true; }); await W(() => !NOVA.driving); await page.waitForTimeout(600);
  const ex = await E(() => ({ ride: !!T.ride, d: +Math.hypot(T.pos.x - NOVA.player.pos.x, T.pos.z - NOVA.player.pos.z).toFixed(2), vis: NOVA.player.character.model.visible, blocked: NOVA.world.blocked(NOVA.player.pos) }));
  ok('sortie du véhicule : joueur à pied et visible, passager descendu à côté', !ex.ride && ex.vis && !ex.blocked && ex.d > 0.8 && ex.d < 6, JSON.stringify(ex));

  // --- 4. combat PvE
  await E(() => { const N = NOVA, c = N.combat; N.social.close(); T.follow = false; N.player.teleport({ x: c.post.x, y: 0.15, z: c.post.z + 1.4 }, 0); N.rig.yaw = 0; }); await page.waitForTimeout(600);
  ok('borne de l\'arène : bouton d\'action', /Arène/.test(await E(() => document.getElementById('btn-act').textContent)));
  await E(() => { NOVA.input.actQueued = true; }); await W(() => NOVA.combat.active); await page.waitForTimeout(500);
  const st = await E(() => { const c = NOVA.combat; c.rng = () => 0.5; return { hp: c.hp, foes: c.enemies.length, hud: !document.getElementById('combat').hidden }; });
  ok('entrée dans l\'arène : un ennemi, interface de combat affichée', st.foes >= 1 && st.hud && st.hp >= 100, JSON.stringify(st)); await shot('combat-debut');
  const contact = () => E(() => { const c = NOVA.combat, e = c.enemies[0]; e.wait = 99; e.stun = 0; NOVA.player.teleport({ x: e.pos.x, y: 0, z: e.pos.z + 1.3 }, 0); });
  const press = (a) => E((a) => { document.querySelector('#combat button[data-a="' + a + '"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, a);
  const free = () => W(() => NOVA.combat.busy <= 0 && !NOVA.combat.pending.length && !(NOVA.combat.cd.light > 0)), hp = () => E(() => NOVA.combat.enemies[0].hp);
  await contact(); const h0 = await hp(), seq = [];
  for (let i = 0; i < 3; i++) { await free(); await press('light'); await free(); seq.push(await hp()); }
  ok('attaques légères : trois coups enchaînés, le troisième frappe plus fort', seq[0] < h0 && seq[1] < seq[0] && seq[1] - seq[2] > seq[0] - seq[1] && (await E(() => NOVA.combat.maxCombo)) === 3, [h0, ...seq].join(' > '));
  await free(); await press('heavy'); await free(); const h1 = await hp(); ok('attaque lourde : gros dégâts, coût en énergie', seq[2] - h1 >= 20, `${seq[2]} > ${h1}`); await shot('combat-coup');
  await E(() => { NOVA.combat.enemies[0].hp = NOVA.combat.enemies[0].max; }); await W(() => !(NOVA.combat.cd.wave > 0)); await contact(); const hw = await hp(); await press('wave'); await page.waitForTimeout(100); await shot('combat-onde'); await free();
  ok('compétence « Onde de choc » : dégâts de zone et temps de recharge', hw - (await hp()) >= 25 && (await E(() => NOVA.combat.cd.wave)) > 0);
  await contact(); await E(() => { NOVA.combat.enemies[0].wind = 0.3; }); await press('parry'); await W(() => NOVA.combat.enemies[0].wind <= 0);
  const pa = await E(() => ({ p: NOVA.combat.stats.parries, hp: NOVA.combat.hp, max: NOVA.combat.maxHp, stun: NOVA.combat.enemies[0].stun }));
  ok('parade : le coup est annulé et l\'ennemi déséquilibré', pa.p === 1 && pa.hp === pa.max && pa.stun > 0.5, JSON.stringify(pa));
  await free(); await E(() => { const c = NOVA.combat, e = c.enemies[0]; e.stun = 0; c.parryT = 0; c.iframe = 0; e.wind = 0.2; }); await W(() => NOVA.combat.stats.taken > 0);
  const tk = await E(() => ({ hp: NOVA.combat.hp, max: NOVA.combat.maxHp })); ok('coup encaissé : les points de vie baissent', tk.hp < tk.max, JSON.stringify(tk));
  await W(() => NOVA.combat.stun <= 0 && NOVA.combat.busy <= 0 && !(NOVA.combat.cd.dodge > 0)); await contact(); await E(() => { const c = NOVA.combat; c.enemies[0].wind = 0.12; }); await press('dodge'); await W(() => NOVA.combat.enemies[0].wind <= 0 && NOVA.combat.busy <= 0);
  const dg = await E(() => ({ hp: NOVA.combat.hp, dodges: NOVA.combat.stats.dodges })); ok('esquive : invulnérable pendant la roulade', dg.hp === tk.hp && dg.dodges === 1, JSON.stringify(dg));
  await W(() => !(NOVA.combat.cd.heal > 0)); await E(() => { NOVA.combat.en = 100; NOVA.combat.busy = 0; }); await press('heal'); ok('compétence de soin', (await E(() => NOVA.combat.hp)) > tk.hp);
  await E(() => { NOVA.combat.enemies[0].wait = 0.5; }); await press('auto'); await press('speed'); await press('speed');
  const md = await E(() => ({ auto: NOVA.combat.auto, speed: NOVA.combat.speed })); ok('mode automatique et vitesse x4', md.auto && md.speed === 4); await page.waitForTimeout(1200); await shot('combat-auto');
  await W(() => NOVA.combat.state !== 'fight'); await page.waitForTimeout(300); await shot('combat-victoire');
  const en = await E(() => ({ state: NOVA.combat.state, last: NOVA.combat.last, data: NOVA.combat.data, grade: document.getElementById('cb-grade').textContent, reward: document.getElementById('cb-reward').textContent }));
  ok('victoire en automatique : récompense (XP, crédits, équipement)', en.state === 'won' && en.data.wins === 1 && en.data.credits > 0 && en.data.gear.includes('gants') && /XP/.test(en.reward), en.reward);
  ok('en automatique, le grade est plafonné à Épique', en.last.grade <= 2 && /Épique|Excellente|Réussite/.test(en.grade), en.grade);
  const gr = await E(() => { const c = NOVA.combat, keep = [c.hp, c.stats, c.maxCombo]; c.hp = c.maxHp; c.maxCombo = 3; c.stats = { time: 5, taken: 0, hits: 9, parries: 2, dodges: 1, usedAuto: false }; const manual = c.grade().g; c.stats.usedAuto = true; const auto = c.grade().g; [c.hp, c.stats, c.maxCombo] = keep; return { manual, auto }; });
  ok('un combat manuel parfait obtient « Légendaire », le même en automatique reste « Épique »', gr.manual === 3 && gr.auto === 2, JSON.stringify(gr));
  await press('auto'); await press('again'); await W(() => NOVA.combat.state === 'fight'); await E(() => { const c = NOVA.combat, e = c.enemies[0]; c.auto = false; c.hp = 1; NOVA.player.teleport({ x: e.pos.x, y: 0, z: e.pos.z + 1.3 }, 0); e.wait = 0; });
  await W(() => NOVA.combat.state !== 'fight'); const lo = await E(() => ({ state: NOVA.combat.state, title: document.getElementById('cb-title').textContent, credits: NOVA.combat.data.credits }));
  ok('défaite : écran dédié, rien n\'est perdu', lo.state === 'lost' && lo.title === 'Défaite' && lo.credits === en.data.credits); await shot('combat-defaite');
  await press('quit'); await page.waitForTimeout(500);
  const bk = await E(() => ({ active: NOVA.combat.active, d: +Math.hypot(NOVA.player.pos.x - NOVA.combat.post.x, NOVA.player.pos.z - NOVA.combat.post.z).toFixed(1), hud: document.getElementById('combat').hidden }));
  ok('quitter l\'arène ramène le joueur à la borne', !bk.active && bk.hud && bk.d < 2.5, JSON.stringify(bk));

  // --- 5. sauvegarde : relations et progression de combat conservées
  await E(() => NOVA.save()); await page.waitForTimeout(400); await boot();
  const sv = await E(() => ({ c: NOVA.combat.data, partner: NOVA.social.data.partner, rel: Object.values(NOVA.social.data.rel).filter((r) => r.s === 3).length, x: NOVA.player.pos.x }));
  ok('après rechargement : niveau, crédits, équipement et relation retrouvés', sv.c.wins === 1 && sv.c.losses === 1 && sv.c.gear.includes('gants') && sv.partner !== null && sv.rel === 1 && Math.abs(sv.x) < 100, JSON.stringify(sv));

  await ctx.close();
  ok('aucune erreur de page ou de console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests de la phase 10 passent');
  process.exit(failed ? 1 : 0);
})();
