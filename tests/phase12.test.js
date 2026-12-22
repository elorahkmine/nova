// Tests de NOVA EHK 0.10.0 : node tests/phase12.test.js   (NOVA_URL=https://… pour viser le site publié, SHOTS=dossier pour les captures)
// Première région (Val d'Aurore) : arrivée, déplacement, quêtes de la doyenne, combat en monde ouvert (manuel, automatique, fuite, défaite, gardien),
// butin et équipement, portail vers la Cité oubliée et retour, sauvegarde, reprise d'une sauvegarde d'avant la refonte.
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
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/GPU stall/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { if (!localStorage.getItem('nova.settings')) localStorage.setItem('nova.settings', JSON.stringify({ profile: 'balanced' })); });
  const boot = async () => { await page.goto(url); await page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 180000 }); };
  await boot();
  const E = (fn, arg) => page.evaluate(fn, arg), W = (f, a) => page.waitForFunction(f, a, { timeout: 120000, polling: 50 }).catch(async (e) => { console.log('ATTENTE ECHOUEE', String(f).slice(0, 120), errors.slice(0, 3), await page.evaluate(() => JSON.stringify({ act: document.getElementById('btn-act').textContent, cur: NOVA.interactions.current?.kind || NOVA.interactions.current?.type, fwd: NOVA.rig.forward, p: NOVA.player.pos.toArray(), combat: NOVA.combat.active, busy: NOVA.social.busy, hud: document.getElementById('hud').className }))); throw e; });
  const shot = async (n) => { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, `12-${n}.png`) }); } };
  const press = (a) => E((a) => { [...document.querySelectorAll('#combat button[data-a="' + a + '"]')].find((b) => b.offsetParent).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, a);
  const act = () => E(() => { NOVA.input.actQueued = true; });
  const label = () => E(() => { const b = document.getElementById('btn-act'); return b.hidden ? '' : b.textContent; });
  const at = (x, z, yaw = 0) => E(([x, z, yaw]) => { NOVA.player.teleport({ x: 1600 + x, y: 0, z: 1600 + z }, yaw); NOVA.rig.yaw = yaw; }, [x, z, yaw]);
  const near = (i, d = 4) => E(([i, d]) => { const m = NOVA.realm.monsters[i]; NOVA.realm.grace = 0; NOVA.player.teleport({ x: m.pos.x, y: 0, z: m.pos.z + d }, 0); NOVA.rig.yaw = 0; }, [i, d]);
  const contact = () => E(() => { const c = NOVA.combat, e = c.living[0]; if (e) NOVA.player.teleport({ x: e.pos.x, y: 0, z: e.pos.z + e.reach - 0.2 }, 0); });
  const free = () => W(() => NOVA.combat.state !== 'fight' || (NOVA.combat.busy <= 0 && !NOVA.combat.pending.length && !(NOVA.combat.cd.light > 0)));

  // --- 1. arrivée
  const s0 = await E(() => ({ v: NOVA.version, title: document.title, inside: NOVA.realm.inside, d: Math.hypot(NOVA.player.pos.x - NOVA.realm.spawn.x, NOVA.player.pos.z - NOVA.realm.spawn.z), clock: NOVA.clock, quest: document.getElementById('quest').textContent, sword: !!NOVA.realm.sword.parent, n: NOVA.realm.monsters.length, eq: NOVA.realm.data.eq.arme?.name }));
  ok('version 0.10 ou plus, titre NOVA EHK', /^0\.\d\d\./.test(s0.v) && s0.title === 'NOVA EHK', s0.v + ' ' + s0.title);
  ok('nouvelle partie : arrivée au hameau du Val d\'Aurore, de jour', s0.inside && s0.d < 1 && s0.clock >= 420 && s0.clock <= 1080, JSON.stringify(s0));
  ok('guerrier : épée en main, épée d\'apprenti équipée', s0.sword && /apprenti/.test(s0.eq), s0.eq);
  ok('14 monstres présents dans la région', s0.n === 14, s0.n);
  await page.waitForTimeout(1200); await shot('arrivee');
  const p0 = await E(() => NOVA.player.pos.z); await page.keyboard.down('KeyW'); await W((z) => Math.abs(NOVA.player.pos.z - z) > 2.5, p0); await page.keyboard.up('KeyW');
  ok('le héros se déplace dans la région', true);
  await at(0, 140); await page.waitForTimeout(600); const lim = await E(() => Math.hypot(NOVA.player.pos.x - 1600, NOVA.player.pos.z - 1600));
  ok('limites du val : le héros est retenu', lim <= 128.5, lim.toFixed(1));

  // --- 2. quête de la doyenne
  await at(3.0, 3.6, 0); await W(() => /Doyenne/.test(document.getElementById('btn-act').textContent)); const l1 = await label();
  await act(); await W(() => NOVA.realm.data.quest.on); await page.waitForTimeout(300); await shot('doyenne');
  const q1 = await E(() => ({ t: document.getElementById('quest').textContent, mk: NOVA.realm.marker.visible }));
  ok('la doyenne propose une quête ; suivi et repère affichés', /nouvelle quête/.test(l1) && /gelées/.test(q1.t) && /0\/3/.test(q1.t) && q1.mk, l1 + ' | ' + q1.t);

  // --- 3. combat manuel contre une gelée
  await near(0, 4); await W(() => NOVA.combat.active);
  const c0 = await E(() => { const c = NOVA.combat; c.rng = () => 0.5; NOVA.realm.rng = () => 0.5; c.enemies.forEach((e) => { e.wait = 99; }); const p = NOVA.player.pos, e = c.enemies[0];
    return { field: !!c.field, type: e.type, name: e.name, d: Math.hypot(p.x - e.pos.x, p.z - e.pos.z), lab: [...document.querySelectorAll('.cb-bar button span')].map((s) => s.textContent).join(','), arena: c.arena.visible, flee: document.querySelector('.cb-top [data-a="quit"]').textContent }; });
  ok('un monstre proche engage le combat sur place (pas d\'arène)', c0.field && c0.type === 'slime' && c0.d < 7 && !c0.arena, JSON.stringify(c0));
  ok('compétences du guerrier affichées', c0.lab === 'Frappe,Fendoir,Roulade,Garde,Tourbillon,Souffle' && c0.flee === 'Fuir', c0.lab);
  await contact(); const h0 = await E(() => NOVA.combat.enemies[0].hp); await free(); await press('light'); await free(); const h1 = await E(() => NOVA.combat.enemies[0].hp);
  ok('la frappe blesse le monstre', h1 < h0, h0 + ' → ' + h1); await shot('combat');
  await E(() => { const c = NOVA.combat, e = c.enemies[0]; e.wait = 0; e.wind = 0.25; c.parryT = 0; c.iframe = 0; }); await W(() => NOVA.combat.stats.taken > 0);
  ok('le monstre attaque et blesse le héros', await E(() => NOVA.combat.hp < NOVA.combat.maxHp)); await E(() => { NOVA.combat.enemies[0].wait = 99; });
  for (let i = 0; i < 14 && await E(() => NOVA.combat.state === 'fight'); i++) { await contact(); await free(); await press(i % 3 === 2 ? 'heavy' : 'light'); await free(); }
  await W(() => NOVA.combat.state === 'won'); await page.waitForTimeout(300); await shot('victoire');
  const w1 = await E(() => ({ txt: document.getElementById('cb-reward').textContent, kills: NOVA.realm.data.kills, q: NOVA.realm.data.quest.n, cr: NOVA.combat.data.credits, xp: NOVA.combat.data.xp, hidden: document.querySelector('#cb-end [data-a="again"]').hidden }));
  ok('victoire : expérience, crédits et quête comptée', /XP/.test(w1.txt) && w1.kills === 1 && w1.q === 1 && w1.cr > 0 && w1.xp > 0 && w1.hidden, JSON.stringify(w1));
  const pb = await E(() => [NOVA.player.pos.x, NOVA.player.pos.z]); await press('quit'); await W(() => !NOVA.combat.active);
  const a1 = await E((pb) => { const m = NOVA.realm.monsters[0], p = NOVA.player.pos; return { moved: Math.hypot(p.x - pb[0], p.z - pb[1]), respawn: m.respawn, vis: m.c.root.visible, inside: NOVA.realm.inside, keep: NOVA.combat.keepHp }; }, pb);
  ok('après le combat : le héros reste sur place, le monstre disparaît et réapparaîtra', a1.moved < 0.5 && a1.respawn > 0 && !a1.vis && a1.inside, JSON.stringify(a1));
  ok('les points de vie restants sont conservés entre deux combats', a1.keep > 0 && a1.keep < await E(() => NOVA.combat.maxHp), a1.keep);

  // --- 4. combat automatique contre un groupe de deux
  await near(1, 4); await W(() => NOVA.combat.active); const n2 = await E(() => NOVA.combat.enemies.length);
  await press('auto'); await press('speed'); await press('speed'); await W(() => NOVA.combat.state !== 'fight');
  const w2 = await E(() => ({ st: NOVA.combat.state, auto: NOVA.combat.stats.usedAuto, q: NOVA.realm.data.quest.n, grade: document.getElementById('cb-grade').textContent, quest: document.getElementById('quest').textContent }));
  ok('mode automatique x4 : le groupe de deux gelées est vaincu', n2 === 2 && w2.st === 'won' && w2.auto && w2.q === 3, JSON.stringify(w2));
  await press('quit'); await W(() => !NOVA.combat.active); ok('quête accomplie : retour à la doyenne demandé', /retournez/.test(await E(() => document.getElementById('quest').textContent)));
  await at(3.0, 3.6, 0); await W(() => /rendre la quête/.test(document.getElementById('btn-act').textContent)); const lv0 = await E(() => NOVA.combat.data.level); await act(); await W(() => NOVA.realm.data.quest.i === 1);
  const r1 = await E(() => ({ eq: NOVA.realm.data.eq.arme, inv: NOVA.realm.data.inv.length, lvl: NOVA.combat.data.level, dmg: NOVA.combat.dmgK }));
  ok('récompense de quête : arme rare équipée, ancienne arme au sac, niveau gagné', r1.eq.rar === 1 && r1.inv === 1 && r1.lvl > lv0 && r1.dmg > 1.1, JSON.stringify(r1));

  // --- 5. fiche du héros : équiper, vendre
  await E(() => document.getElementById('btn-hero').click()); await page.waitForTimeout(200); await shot('heros');
  const h = await E(() => { const w = document.getElementById('mm-win'), a = w.textContent; NOVA.mmo.toggle('bag'); return { open: !w.hidden, txt: a + w.textContent }; });
  ok('fiche du héros : classe, niveau, équipement, sac, quête', h.open && /Guerrier niveau/.test(h.txt) && /Équipement/.test(h.txt) && /Sac · 1\/24/.test(h.txt) && /Rare/.test(h.txt), h.txt.slice(0, 80));
  await E(() => { document.querySelector('#mm-win [data-do="pick"]').click(); document.querySelector('#mm-win [data-do="equip"]').click(); }); const e1 = await E(() => ({ eq: NOVA.realm.data.eq.arme.rar, inv: NOVA.realm.data.inv[0].rar }));
  ok('équiper un objet du sac échange les deux objets', e1.eq === 0 && e1.inv === 1, JSON.stringify(e1));
  await E(() => { document.querySelector('#mm-win [data-do="pick"]').click(); document.querySelector('#mm-win [data-do="equip"]').click(); }); const cr0 = await E(() => NOVA.combat.data.credits);
  await E(() => { document.querySelector('#mm-win [data-do="pick"]').click(); document.querySelector('#mm-win [data-do="sell"]').click(); }); const s1 = await E(() => ({ cr: NOVA.combat.data.credits, inv: NOVA.realm.data.inv.length, eq: NOVA.realm.data.eq.arme.rar }));
  ok('vendre un objet rapporte des crédits', s1.cr > cr0 && s1.inv === 0 && s1.eq === 1, JSON.stringify(s1));
  await E(() => document.querySelector('#mm-win [data-do="close"]').click());

  // --- 6. fuite, puis défaite face aux loups
  const keepAuto = await E(() => { const c = NOVA.combat, k = c.auto && c.speed === 4; c.auto = false; c.speed = 1; NOVA.realm.data.quest.on = true; return k; });
  ok('le mode automatique et la vitesse restent actifs d\'un combat au suivant', keepAuto); await near(8, 5); await W(() => NOVA.combat.active); const wf = await E(() => NOVA.combat.enemies[0].type);
  await E(() => { NOVA.combat.enemies[0].hp -= 10; }); await press('quit'); await W(() => !NOVA.combat.active);
  const fl = await E(() => { const m = NOVA.realm.monsters[8]; return { hp: m.hp, max: m.max, grace: NOVA.realm.grace, inside: NOVA.realm.inside, vis: m.c.root.visible }; });
  ok('fuir un combat : le monstre récupère, un répit empêche le réengagement immédiat', wf === 'wolf' && fl.hp === fl.max && fl.grace > 0 && fl.vis, JSON.stringify(fl));
  await near(8, 5); await W(() => NOVA.combat.active); await shot('loup');
  await E(() => { const c = NOVA.combat; c.hp = 1; c.parryT = 0; c.iframe = 0; const e = c.enemies[0]; NOVA.player.teleport({ x: e.pos.x, y: 0, z: e.pos.z + 1.2 }, 0); e.wait = 0; e.wind = 0.2; });
  await W(() => NOVA.combat.state === 'lost'); const lt = await E(() => document.getElementById('cb-title').textContent + ' · ' + document.getElementById('cb-reward').textContent);
  await press('quit'); await W(() => !NOVA.combat.active);
  const df = await E(() => { const p = NOVA.player.pos, s = NOVA.realm.spawn, m = NOVA.realm.monsters[8]; return { d: Math.hypot(p.x - s.x, p.z - s.z), hp: m.hp === m.max, cr: NOVA.combat.data.credits, losses: NOVA.combat.data.losses }; });
  ok('défaite : réveil au hameau, rien n\'est perdu', /Vaincu/.test(lt) && df.d < 1 && df.hp && df.cr === s1.cr && df.losses === 1, lt + ' ' + JSON.stringify(df));

  // --- 7. le gardien des ruines
  await near(13, 8); await W(() => NOVA.combat.active); await page.waitForTimeout(500); await shot('golem');
  const g0 = await E(() => { const c = NOVA.combat, e = c.enemies[0]; c.hp = c.maxHp; e.wait = 99; NOVA.player.teleport({ x: e.pos.x, y: 0, z: e.pos.z + 2.2 }, 0); return { type: e.type, boss: !!e.F.boss, hp: e.max, reach: e.reach }; });
  await free(); await press('parry'); await E(() => { const e = NOVA.combat.enemies[0]; e.heavy = true; e.wind = 0.2; }); await W(() => NOVA.combat.enemies[0].wind <= 0);
  const g1 = await E(() => ({ taken: NOVA.combat.stats.taken, parries: NOVA.combat.stats.parries }));
  ok('gardien : golem d\'Aethel, son coup lourd traverse la garde', g0.type === 'golem' && g0.boss && g0.hp > 500 && g1.taken > 0 && g1.parries === 0, JSON.stringify({ g0, g1 }));
  await E(() => { const c = NOVA.combat; c.hp = c.maxHp; c.enemies[0].hp = 5; c.stun = 0; }); await W(() => NOVA.combat.stun <= 0); await free(); await E(() => { const c = NOVA.combat, e = c.enemies[0]; NOVA.player.teleport({ x: e.pos.x, y: 0, z: e.pos.z + 2.2 }, 0); }); await press('light');
  await W(() => NOVA.combat.state === 'won'); await page.waitForTimeout(300); await shot('butin');
  const g2 = await E(() => ({ drops: NOVA.realm.lastDrops.map((d) => d.rar), golem: NOVA.realm.data.golem, txt: document.getElementById('cb-reward').textContent }));
  ok('gardien vaincu : butin au moins Épique à la première victoire', g2.golem && g2.drops.length === 1 && g2.drops[0] >= 2 && /Épique|Légendaire|Mythique/.test(g2.txt), g2.txt);
  await press('quit'); await W(() => !NOVA.combat.active);
  await E(() => { NOVA.realm.grace = 99; NOVA.realm.monsters[13].respawn = 0.05; }); await W(() => NOVA.realm.monsters[13].respawn <= 0 && NOVA.realm.monsters[13].c.root.visible);
  ok('les monstres vaincus réapparaissent', await E(() => { const m = NOVA.realm.monsters[13]; return m.hp === m.max; }));

  // --- 8. portail : la Cité oubliée (l'ancienne ville) et retour
  await E(() => { const p = NOVA.realm.portalPos; NOVA.realm.grace = 99; NOVA.player.teleport({ x: p.x + 1.2, y: 0, z: p.z + 1.2 }, 0); NOVA.rig.yaw = 0; }); await W(() => /Cité oubliée/.test(document.getElementById('btn-act').textContent));
  await act(); await W(() => !NOVA.realm.inside && !NOVA.realm.busy); await page.waitForTimeout(900); await shot('cite');
  const ct = await E(() => { const p = NOVA.player.pos; return { x: p.x, z: p.z, blocked: NOVA.world.blocked(p), sword: !!NOVA.realm.sword.parent, quest: document.getElementById('quest').hidden, car: !!NOVA.car, npcs: NOVA.npcs.npcs.length }; });
  ok('portail : arrivée dans l\'ancienne ville, intacte (voiture, passants), épée rangée', Math.abs(ct.x) < 30 && Math.abs(ct.z) < 30 && !ct.blocked && !ct.sword && ct.quest && ct.car && ct.npcs > 0, JSON.stringify(ct));
  await E(() => { const s = NOVA.realm.cityGate; NOVA.player.teleport({ x: s.x, y: 0, z: s.z + 1.5 }, 0); NOVA.rig.yaw = 0; }); await W(() => /Val d'Aurore/.test(document.getElementById('btn-act').textContent)); await act(); await W(() => NOVA.realm.inside && !NOVA.realm.busy);
  ok('portail de la ville : retour au Val d\'Aurore', await E(() => NOVA.realm.inside && !!NOVA.realm.data.seen));

  // --- 9. sauvegarde
  const norm = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
  const before = await E(() => ({ q: NOVA.realm.data.quest, eq: NOVA.realm.data.eq, kills: NOVA.realm.data.kills, lvl: NOVA.combat.data.level, cr: NOVA.combat.data.credits }));
  await E(() => NOVA.save()); await page.waitForTimeout(400); await boot();
  const after = await E(() => ({ q: NOVA.realm.data.quest, eq: NOVA.realm.data.eq, kills: NOVA.realm.data.kills, lvl: NOVA.combat.data.level, cr: NOVA.combat.data.credits, inside: NOVA.realm.inside }));
  ok('après rechargement : région, quête, équipement, niveau et crédits conservés', after.inside && norm({ ...after, inside: undefined }) === norm({ ...before, inside: undefined }), JSON.stringify(after).slice(0, 160));

  // --- 10. sauvegarde d'avant la refonte : le personnage est conservé et rejoint la région
  await E(() => new Promise((res) => { localStorage.setItem('nova.slot', 'slot-ancien'); const r = indexedDB.open('nova', 1); r.onsuccess = () => { const tx = r.result.transaction('characters', 'readwrite');
    tx.objectStore('characters').put({ id: 'slot-ancien', schema: 1, updatedAt: '2030-01-01T00:00:00.000Z', name: 'Ancien', position: { x: 3, y: 0.15, z: 12 }, yaw: 1, camYaw: 1, cameraMode: 'third', clock: 1300,
      combat: { xp: 20, level: 4, credits: 777, wins: 9, losses: 1, gear: ['gants'], best: 2 }, social: { rel: { 2: { a: 40, s: 1, met: true } }, partner: null }, activities: { deliveries: 3, drinks: 1, dances: 0, earned: 200 } }); tx.oncomplete = res; }; }));
  await boot();
  const mg = await E(() => ({ slot: NOVA.slot, inside: NOVA.realm.inside, lvl: NOVA.combat.data.level, cr: NOVA.combat.data.credits, gear: NOVA.combat.data.gear, rel: NOVA.social.data.rel[2]?.a, del: NOVA.activities.data.deliveries }));
  ok('ancienne sauvegarde : niveau, crédits, équipement, relations et activités conservés, arrivée dans la région', mg.slot === 'slot-ancien' && mg.inside && mg.lvl === 4 && mg.cr === 777 && mg.gear[0] === 'gants' && mg.rel === 40 && mg.del === 3, JSON.stringify(mg));
  await ctx.close();
  ok('aucune erreur de page ou de console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests de la phase 12 passent');
  process.exit(failed ? 1 : 0);
})();
