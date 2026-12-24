// Tests de NOVA EHK 0.14.0 : node tests/phase16.test.js   (NOVA_URL=https://… pour viser le site publié, SHOTS=dossier pour les captures)
// Partenaires : recrutement, invocation et garantie, équipe de quatre en combat, progression jusqu'au niveau 5 000, pénalité de défaite, classe Polyvalent.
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
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); let page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('ERR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/GPU stall/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(() => { if (!localStorage.getItem('nova.settings')) localStorage.setItem('nova.settings', JSON.stringify({ profile: 'balanced' })); });
  const inWorld = () => page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 180000 });
  await page.goto(url + '?jeu'); await inWorld();
  const E = (f, a) => page.evaluate(f, a), W = (f, a) => page.waitForFunction(f, a, { timeout: 90000 });
  const shot = async (n) => { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '16-' + n + '.png') }); } };
  const press = (a) => E((a) => NOVA.combat.press(a), a);
  await page.waitForTimeout(1200);

  // --- 1. départ : aucune partenaire, deux d'entre elles attendent au hameau
  const s0 = await E(() => { const P = NOVA.realm.party; return { v: NOVA.version, own: Object.keys(P.data.own).length, team: P.data.team.length, tickets: P.data.tickets, ia: NOVA.world.interactables.filter((i) => i.kind === 'partner' && i.available()).map((i) => i.label), frame: document.getElementById('mm-party').hidden }; });
  ok('version 0.14.x ; nouvelle partie : aucune partenaire, 1 ticket d\'invocation, Lyra et Séréna attendent au hameau', /^0\.1[4-9]\./.test(s0.v) && s0.own === 0 && s0.team === 0 && s0.tickets === 1 && s0.ia.length === 2 && /Lyra/.test(s0.ia[0]) && /Séréna/.test(s0.ia[1]) && s0.frame, JSON.stringify(s0));

  // --- 2. recrutement : rencontre (Lyra, bouton d'action) et quête (Séréna)
  await E(() => { NOVA.realm.grace = 999; NOVA.player.teleport({ x: 1600 - 3.2, y: 0, z: 1600 + 4.6 }, 0); NOVA.rig.yaw = 0; }); await W(() => /Lyra/.test(document.getElementById('btn-act').textContent));
  await page.locator('#btn-act').tap(); await W(() => NOVA.realm.party.has('lyra'));
  const r1 = await E(() => { const P = NOVA.realm.party; P.talk('serena'); const refused = !P.has('serena'); NOVA.realm.data.quest.i = 1; P.talk('serena'); return { refused, serena: P.has('serena'), team: P.data.team.join(','), lyraFlag: NOVA.realm.data.lyra }; });
  ok('Lyra rejoint l\'équipe par le bouton d\'action ; Séréna refuse avant la première quête, puis rejoint l\'équipe', r1.refused && r1.serena && r1.team === 'lyra,serena' && r1.lyraFlag, JSON.stringify(r1));

  // --- 3. invocation par l'interface : un ticket, une partenaire ; sans ticket, bouton inactif ; achat en crédits du jeu
  await E(() => { NOVA.realm.rng = NOVA.combat.rng = () => 0.5; NOVA.realm.party.rng = () => 0.5; NOVA.mmo.toggle('team'); }); await page.locator('[data-pt="invoc"]').tap(); await shot('invocation');
  await page.locator('[data-do="summon"]').tap();
  const i1 = await E(() => { const P = NOVA.realm.party; return { tickets: P.data.tickets, own: Object.keys(P.data.own).length, team: P.data.team.length, msg: document.querySelector('.pmsg')?.textContent || '', off: document.querySelector('[data-do="summon"]').disabled, buyOff: document.querySelector('[data-do="ticket"]').disabled }; });
  ok('invocation : le ticket est dépensé, une troisième partenaire rejoint l\'équipe ; sans ticket ni crédits, les boutons sont inactifs', i1.tickets === 0 && i1.own === 3 && i1.team === 3 && /répond à l'appel/.test(i1.msg) && i1.off && i1.buyOff, JSON.stringify(i1));
  await E(() => { NOVA.combat.data.credits = 400; NOVA.mmo.render(); }); await page.locator('[data-do="ticket"]').tap();
  const i2 = await E(() => ({ cr: NOVA.combat.data.credits, t: NOVA.realm.party.data.tickets }));
  ok('un ticket s\'achète 150 crédits gagnés en jeu (aucun achat réel)', i2.cr === 250 && i2.t === 1, JSON.stringify(i2));

  // --- 4. garantie : sans chance du tout, la 20e invocation est légendaire ; doublons = étoiles ; cinquième partenaire en réserve
  const g = await E(() => { const P = NOVA.realm.party; P.data.pity = 0; P.addTickets(40); const r = []; for (let i = 0; i < 40; i++) r.push(P.summon().rar); return { r: r.join(''), own: Object.keys(P.data.own).length, team: P.data.team.length, stars: Object.values(P.data.own).reduce((a, o) => a + o.stars, 0), maxStar: Math.max(...Object.values(P.data.own).map((o) => o.stars)), pity: P.data.pity }; });
  ok('garantie légendaire : exactement à la 20e et à la 40e invocation quand la chance ne donne rien', g.r.indexOf('3') === 19 && g.r.lastIndexOf('3') === 39 && g.r.split('3').length === 3 && g.pity === 0, g.r);
  ok('équipe plafonnée à 4 partenaires ; les doublons donnent des étoiles (5 au plus)', g.team === 4 && g.own >= 4 && g.stars > 0 && g.maxStar <= 5, JSON.stringify(g));

  // --- 5. gestion de l'équipe par l'interface
  await page.locator('[data-pt="team"]').tap(); await shot('equipe');
  const t0 = await E(() => NOVA.realm.party.data.team.slice()); await page.locator('[data-do="pteam"]').first().tap();
  const t1 = await E(() => { const P = NOVA.realm.party; return { team: P.data.team.slice(), vis: P.live[P.data.team.length ? Object.keys(P.data.own).find((id) => !P.data.team.includes(id) && P.live[id]) : ''].c.root.visible, rows: document.querySelectorAll('#mm-party .row').length }; });
  ok('« Retirer » envoie la partenaire en réserve : elle quitte le monde et le cadre d\'équipe', t1.team.length === 3 && !t1.team.includes(t0[0]) && !t1.vis && t1.rows === 3, JSON.stringify(t1));
  await E((id) => { const P = NOVA.realm.party; for (const x of P.data.team.slice()) P.toggle(x); for (const x of ['serena', 'lyra', 'kaelia', 'nyx', 'mirelle']) { if (!P.has(x)) P.recruit(x, true); if (P.data.team.includes(x) !== (x !== 'mirelle')) P.toggle(x); } NOVA.mmo.show(false); }, t0[0]);
  const t2 = await E(() => { const P = NOVA.realm.party; return { team: P.data.team.join(','), full: P.toggle('mirelle'), reserve: !P.data.team.includes('mirelle') && P.has('mirelle') }; });
  ok('équipe recomposée (Séréna, Lyra, Kaelia, Nyx) ; la cinquième partenaire est refusée et reste en réserve', t2.team === 'serena,lyra,kaelia,nyx' && /complète/.test(t2.full) && t2.reserve, JSON.stringify(t2));

  // --- 6. combat : les quatre partenaires agissent réellement
  await E(() => { NOVA.realm.grace = 0; NOVA.player.teleport({ x: 1600, y: 0, z: 1600 + 43.5 }, Math.PI); NOVA.rig.yaw = Math.PI; }); await W(() => NOVA.combat.active);
  await E(() => { const c = NOVA.combat; for (const e of c.enemies) { e.wait = 99; e.hp = e.max = 5000; } });
  await W(() => NOVA.realm.party.active.every((L) => L.shots >= 2)); await shot('combat');
  const f = await E(() => { const c = NOVA.combat, P = NOVA.realm.party, e = c.target || c.living[0]; const d = (id) => +Math.hypot(e.pos.x - P.live[id].pos.x, e.pos.z - P.live[id].pos.z).toFixed(1);
    const S = P.live.serena, near = P.guard(e), keep = S.pos.clone(); S.pos.set(e.pos.x + 30, 0, e.pos.z); const far = P.guard(e); S.pos.copy(keep);
    return { hurt: c.enemies.some((x) => x.hp < x.max), heroHits: c.stats.hits - P.active.reduce((a, L) => a + L.shots, 0), shots: P.active.map((L) => L.shots), dS: d('serena'), dN: d('nyx'), dL: d('lyra'), dK: d('kaelia'), near, far }; });
  ok('sans que le héros frappe, les quatre partenaires attaquent et blessent l\'ennemi', f.hurt && f.shots.every((n) => n >= 2) && f.heroHits <= 0, JSON.stringify(f));
  ok('la gardienne et la lame vont au contact, la mage et l\'archère restent à distance', f.dS < 3.2 && f.dN < 3.2 && f.dL > 3.5 && f.dK > 4.5, JSON.stringify(f));
  ok('gardienne près de l\'ennemi : le héros subit 25 % de dégâts en moins ; loin : aucun effet', f.near === 0.75 && f.far === 1, JSON.stringify(f));
  const h = await E(() => { const c = NOVA.combat, P = NOVA.realm.party, e = c.living[0], L = P.live.nyx, hp = L.hp; e.heavy = true; e.pos.set(L.pos.x + 1, 0, L.pos.z); L.hp = 1; P.hit(e); e.heavy = false; return { ko: L.ko, hp: L.hp }; });
  const lv0 = await E(() => { const c = NOVA.combat, P = NOVA.realm.party; for (const e of c.enemies) { e.hp = 1; e.wait = 99; } return { xp: P.data.own.lyra.xp + P.data.own.lyra.lvl * 1000 }; });
  await W(() => NOVA.combat.state === 'won'); await press('quit'); await W(() => !NOVA.combat.active);
  const lv1 = await E(() => { const P = NOVA.realm.party; NOVA.realm.grace = 999; return { xp: P.data.own.lyra.xp + P.data.own.lyra.lvl * 1000, ko: P.live.nyx.ko, hp: P.live.nyx.hp }; });
  ok('une partenaire peut tomber, se relève après le combat ; la victoire lui donne de l\'expérience', h.ko === 1 && h.hp === 0 && lv1.ko === 0 && lv1.hp > 0 && lv1.xp > lv0.xp, JSON.stringify([h, lv0, lv1]));

  // --- 7. progression : niveau maximum 5 000, tickets par niveau, pénalité de défaite
  const p = await E(() => { const R = NOVA.realm, d = NOVA.combat.data, P = R.party; d.level = 4998; d.xp = 0; const t = P.data.tickets; R.gainXp(1e9); const cap = { lvl: d.level, xp: d.xp, tk: P.data.tickets - t }; R.gainXp(1e9); cap.again = d.level; P.data.own.lyra.lvl = 4999; P.gainXp(1e9); cap.lyra = P.data.own.lyra.lvl; cap.lxp = P.data.own.lyra.xp;
    d.level = 7; d.xp = 200; d.credits = 1000; const txt = R.reward(false, 0, []); return { cap, xp: d.xp, cr: d.credits, lvl: d.level, txt }; });
  ok('niveau maximum 5 000 pour le héros et les partenaires ; chaque niveau gagné donne un ticket', p.cap.lvl === 5000 && p.cap.again === 5000 && p.cap.xp === 0 && p.cap.tk === 2 && p.cap.lyra === 5000 && p.cap.lxp === 0, JSON.stringify(p.cap));
  ok('défaite : petite pénalité (5 % de l\'XP en cours et des crédits), jamais de perte de niveau', p.xp === 190 && p.cr === 950 && p.lvl === 7 && /Pénalité/.test(p.txt), JSON.stringify(p));

  // --- 8. sauvegarde
  const norm = (D) => JSON.stringify([Object.keys(D.own).sort().map((k) => [k, D.own[k].lvl, D.own[k].xp, D.own[k].stars]), D.team, D.tickets, D.pity, D.pulls]);
  const b = await E(async () => { const P = NOVA.realm.party; P.data.own.lyra.lvl = 12; P.data.own.lyra.xp = 40; await NOVA.save(); return P.data; }).then(norm);
  await page.reload(); await inWorld(); await page.waitForTimeout(800);
  const a = await E(() => { const P = NOVA.realm.party; return { data: P.data, rows: document.querySelectorAll('#mm-party .row').length, near: P.active.every((L) => L.pos.distanceTo(NOVA.player.pos) < 6), max: P.live.lyra.max }; });
  ok('après rechargement : partenaires, équipe, niveaux, étoiles, tickets et compteur de garantie conservés', norm(a.data) === b && a.rows === 4 && a.near && a.max > 150, JSON.stringify(a));

  // --- 9. sauvegarde 0.12/0.13 (Lyra recrutée, pas d'équipe enregistrée) : Lyra reste dans l'équipe
  await E(async () => { const old = { id: 'slot-013', schema: 1, updatedAt: new Date().toISOString(), name: 'Vétéran', look: NOVA.look, outfits: [], position: { x: 1601, y: 0, z: 1607 }, yaw: 0, clock: 600, combat: { xp: 10, level: 6, credits: 50, wins: 2, losses: 0, gear: [], best: 0 }, realm: { seen: true, cls: 'guerrier', inv: [], eq: {}, quest: { i: 2, n: 0, on: false }, kills: 9, lyra: true, tuto: 4 }, hero: { cls: 'guerrier', kit: {}, created: 1, intro: true } };
    await new Promise((res, rej) => { const r = indexedDB.open('nova'); r.onsuccess = () => { const tx = r.result.transaction('characters', 'readwrite'); tx.objectStore('characters').put(old); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }; r.onerror = () => rej(r.error); }); localStorage.setItem('nova.slot', 'slot-013'); });
  await page.reload(); await inWorld(); await page.waitForTimeout(600);
  const o = await E(() => { const P = NOVA.realm.party; return { name: NOVA.name, team: P.data.team.join(','), lvl: P.data.own.lyra?.lvl, flag: NOVA.realm.data.lyra, hero: NOVA.combat.data.level, ia: NOVA.world.interactables.filter((i) => i.kind === 'partner' && i.available()).length }; });
  ok('sauvegarde antérieure avec Lyra : elle est toujours dans l\'équipe, au niveau du héros ; Séréna reste à recruter', o.name === 'Vétéran' && o.team === 'lyra' && o.lvl === 6 && o.flag && o.hero === 6 && o.ia === 1, JSON.stringify(o));

  // --- 10. accueil : classe Polyvalent, un seul héros par classe
  await E(() => sessionStorage.removeItem('nova.enter')); await page.goto(url); await page.waitForFunction(() => window.NOVA && NOVA.title.open && document.querySelector('.t-btn'), null, { timeout: 180000 });
  await page.locator('[data-a="new"]').tap(); await page.waitForFunction(() => NOVA.title.screen === 'create'); await page.locator('[data-a="next"]').tap();
  const c0 = await E(() => ({ names: [...document.querySelectorAll('.t-cls button b')].map((x) => x.textContent).join('|'), off: [...document.querySelectorAll('.t-cls button:disabled b')].map((x) => x.textContent).join('|'), cls: NOVA.title.st.cls }));
  await page.locator('.t-cls [data-v="polyvalent"]').tap(); await page.waitForTimeout(400); await shot('polyvalent');
  const c1 = await E(() => { document.querySelector('.t-cls [data-v="guerrier"]').click(); return { cls: NOVA.title.st.cls, h3: document.querySelector('.t-scroll h3').textContent, n: document.querySelectorAll('.t-scroll li').length }; });
  ok('six classes dont Polyvalent ; les classes déjà prises (Guerrier ×2 héros existants) sont grisées et la première libre est proposée', c0.names === 'Guerrier|Mage|Assassin|Archer|Paladin|Polyvalent' && c0.off === 'Guerrier' && c0.cls === 'mage', JSON.stringify(c0));
  ok('Polyvalent se choisit (description, 4 compétences) ; une classe déjà prise ne peut pas l\'être', c1.cls === 'polyvalent' && c1.h3 === 'Polyvalent' && c1.n === 4, JSON.stringify(c1));

  ok('aucune erreur de console', errors.length === 0, errors.slice(0, 4).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `${failed} test(s) en échec` : 'Tous les tests de la phase 16 passent'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
