// Tests de la version 0.6.0 : node tests/phase6.test.js   (NOVA_URL=https://… pour viser le site publié)
// Vérifie en jeu : réglages de confort visuel (halo, exposition, reflets, éclat), logement du joueur,
// dressing et miroir qui ouvrent le vestiaire sur place, ambiance lumineuse, persistance.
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = (process.env.NOVA_URL || `http://localhost:${server.address().port}/`) + '?zone=cite';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  const open = async (profile) => {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript((prof) => { if (!localStorage.getItem('nova.settings')) localStorage.setItem('nova.settings', JSON.stringify({ profile: prof })); }, profile);
    return { ctx, page };
  };
  const ready = (page) => page.waitForFunction(() => window.NOVA && !document.getElementById('hud').hidden, null, { timeout: 180000 });

  // ================= profil Équilibré : halo, miroir à reflet =================
  let { ctx, page } = await open('balanced');
  const E = (fn, arg) => page.evaluate(fn, arg);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const go = (x, z, yaw) => E(([x, z, yaw]) => { NOVA.player.teleport({ x, y: 0.15, z }, yaw); NOVA.rig.yaw = yaw; NOVA.rig.pitch = 0.1; }, [x, z, yaw]);
  const fx = () => E(() => { const g = NOVA.gfx; return { exp: g.renderer.toneMappingExposure, bloom: g.bloom ? { on: g.bloom.enabled, s: g.bloom.strength, t: g.bloom.threshold } : null,
    env: g.scene.environmentIntensity, lamp: NOVA.world.lampLights[0]?.intensity ?? 0, neon: NOVA.world.mats.neon.material.color.r }; });
  const set = (id, v) => E(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input')); }, [id, v]);
  await page.goto(url); await ready(page);
  ok('démarrage sans erreur, version 0.6.x', errors.length === 0 && /^0\.([6-9]|\d\d)\./.test(await E(() => NOVA.version)), errors.join(' | '));
  // empreinte de tous les volumes du quartier hors lot du logement. Relevée sur la 0.5.1 (188 volumes, 3003513102), puis de nouveau sur la 0.6.1,
  // qui creuse trois rez-de-chaussée (commerce, boutique, restaurant) et écarte deux jardinières de leurs entrées : le reste du tirage n'a pas été décalé
  const fp = await E(() => { const out = []; for (const c of NOVA.world.colliders) { const b = c.box, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    if (c.extra || (cx > 47.4 && cx < 62.6 && cz > -14.6 && cz < 14.6)) continue;      // c.extra : mobilier posé par un système de jeu (borne d'arène), hors tirage du quartier
    out.push([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map((v) => Math.round(v * 20)).join(',')); }
    out.sort(); let h = 2166136261; for (const ch of out.join(';')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return { n: out.length, h }; });
  ok('le quartier n\'a pas bougé : volumes attendus hors logement', fp.n === 234 && fp.h === 1319574607 && await E(() => !NOVA.world.blocked(NOVA.world.spawn) && !!NOVA.world.bar), `${fp.n} volumes, empreinte ${fp.h}`);

  // --- confort visuel, de nuit ---
  await E(() => { NOVA.clock = 23 * 60; }); await sleep(900);
  const d = await fx();
  ok('nuit : exposition modérée par défaut', d.exp <= 1.02, d.exp.toFixed(2));
  ok('nuit : halo discret par défaut (force divisée par deux)', d.bloom && d.bloom.on && d.bloom.s <= 0.32 && d.bloom.t >= 0.45, d.bloom && `force ${d.bloom.s.toFixed(2)}, seuil ${d.bloom.t.toFixed(2)}`);
  ok('reflets d\'environnement atténués par défaut', d.env <= 0.72, d.env.toFixed(2));
  await shot('6-rue-defaut');
  await E(() => document.getElementById('fx-comfort').click()); await sleep(700);
  const c = await fx();
  ok('anti-éblouissement : halo coupé', c.bloom && !c.bloom.on);
  ok('anti-éblouissement : néons, lampadaires, exposition et reflets baissés', c.neon < d.neon && c.lamp < d.lamp && c.exp < d.exp && c.env < d.env, `néons ${c.neon.toFixed(2)}, lampadaire ${c.lamp.toFixed(0)}, exposition ${c.exp.toFixed(2)}, reflets ${c.env.toFixed(2)}`);
  await shot('6-rue-confort');
  await set('set-exposure', 1.3); await set('set-bloom', 1); await set('set-glow', 1.2); await set('set-refl', 1.2); await sleep(700);
  const m = await fx();
  ok('chaque curseur agit seul et à chaud', m.exp > d.exp && m.bloom.on && m.bloom.s > d.bloom.s && m.neon > d.neon && m.env > d.env, `exposition ${m.exp.toFixed(2)}, halo ${m.bloom.s.toFixed(2)}`);
  ok('réglages enregistrés', await E(() => { const s = JSON.parse(localStorage.getItem('nova.settings')); return s.exposure === 1.3 && s.bloom === 1 && s.glow === 1.2 && s.reflections === 1.2; }));
  await E(() => document.getElementById('fx-default').click()); await sleep(600);
  const b = await fx();
  ok('retour aux valeurs par défaut', Math.abs(b.exp - d.exp) < 0.01 && Math.abs(b.bloom.s - d.bloom.s) < 0.01 && Math.abs(b.neon - d.neon) < 0.01);
  await page.tap('#btn-settings'); await sleep(400); await shot('6-reglages');
  ok('panneau : six réglages indépendants + préréglages', await E(() => ['set-bloom', 'set-glow', 'set-exposure', 'set-refl', 'set-shadows', 'set-tex', 'fx-comfort', 'fx-default', 'set-profile'].every((id) => document.getElementById(id))));
  await page.tap('#set-close'); await sleep(300);

  // --- logement ---
  const H = await E(() => { const h = NOVA.world.home, t = (n) => NOVA.world.interactables.find((i) => i.type === n && (n !== 'dressing' || i.label.startsWith('Accéder'))); /* le dressing du logement, pas la cabine de la boutique */ return h && { c: h.center.toArray(), dress: t('dressing')?.pos.toArray(), mirror: t('mirror')?.pos.toArray(), mood: t('mood')?.pos.toArray(), door: h.door.toArray() }; });
  ok('logement présent : dressing, miroir, commande d\'ambiance', !!(H && H.dress && H.mirror && H.mood));
  await E(() => document.getElementById('set-home').click()); await sleep(1200);
  ok('« Aller à mon logement » : le joueur est dans l\'appartement', await E(() => NOVA.world.home.inside(NOVA.player.pos) && !NOVA.world.blocked(NOVA.player.pos)));
  ok('miroir à reflet réel sur ce profil', await E(() => NOVA.gfx.scene.children.some((o) => o.type === 'Reflector' && o.visible)));
  await shot('6-logement');
  ok('chez soi : halo réduit, musique du bar non jouée comme à l\'intérieur du bar', await E(() => NOVA.gfx.soft === true && !NOVA.world.bar.inside(NOVA.gfx.camera.position)));
  await E(() => { NOVA.rig.pitch = 1.2; }); await sleep(900);
  ok('caméra plongeante : reste sous le plafond', await E(() => NOVA.world.home.inside(NOVA.gfx.camera.position)), await E(() => NOVA.gfx.camera.position.y.toFixed(2)));
  await E(() => { NOVA.rig.toggle(); }); await sleep(900);
  ok('vue à la première personne : le corps reste visible dans le miroir', await E(() => { const c = NOVA.player.character, s = NOVA.world.reflectShow(); const seen = c.model.visible; NOVA.world.reflectHide(s); return seen && c.model.visible === false; }));
  await E(() => { NOVA.rig.toggle(); }); await sleep(600);
  // depuis le bar, à travers le mur mitoyen : rien n'est proposé
  await go(47.3, 7.9, -Math.PI / 2); await sleep(800);
  ok('depuis le bar : le dressing n\'est pas proposé à travers le mur', !(await page.textContent('#btn-act')).startsWith('Accéder'), await page.textContent('#btn-act'));
  await go(H.mood[0], H.door[2] + 0.4, Math.PI); await sleep(800);
  ok('depuis la rue : la commande d\'ambiance n\'est pas proposée', !(await page.textContent('#btn-act')).startsWith('Changer'), await page.textContent('#btn-act'));
  // porte : on sort à pied puis on rentre
  await go(H.door[0], H.door[2] + 1.3, 0); await sleep(1500);
  const doorway = () => E(() => !NOVA.world.blocked({ x: NOVA.world.home.door.x, y: 0.2, z: NOVA.world.home.door.z - 0.15 }));
  ok('porte d\'entrée battante : fermée, elle barre le passage et propose « Ouvrir la porte »', !(await doorway()) && (await page.textContent('#btn-act')).startsWith('Ouvrir la porte'), await page.textContent('#btn-act'));
  await page.tap('#btn-act'); await sleep(2500);
  ok('porte d\'entrée battante : ouverte par le bouton d\'action, le passage est libre', await doorway() && await E(() => NOVA.world.home.entry.open > 0.95));
  await page.tap('#btn-act'); await sleep(2500);
  ok('porte d\'entrée battante : refermée par le bouton d\'action', !(await doorway()) && await E(() => NOVA.world.home.entry.open < 0.05));

  // dressing
  await go(H.dress[0] + 0.6, H.dress[2] - 1.4, Math.PI / 2); await sleep(900);                    // extrémité du dressing, près du mur du fond
  ok('près du dressing : bouton « Accéder au dressing »', (await page.textContent('#btn-act')).startsWith('Accéder au dressing'), await page.textContent('#btn-act'));
  const before = await E(() => ({ x: NOVA.player.pos.x, z: NOVA.player.pos.z, look: JSON.stringify(NOVA.look) }));
  await E(() => { NOVA.input.actQueued = true; }); await sleep(700);
  ok('ouverture par le bouton d\'action : panneau inerte tant que le doigt n\'est pas levé', await E(() => NOVA.wardrobe.open && document.getElementById('wardrobe').classList.contains('arming')));
  await E(() => dispatchEvent(new PointerEvent('pointerup'))); await sleep(500);
  ok('doigt levé : le panneau redevient utilisable', await E(() => !document.getElementById('wardrobe').classList.contains('arming')));
  await sleep(1500);
  const st = await E(() => ({ open: NOVA.wardrobe.open, tab: NOVA.wardrobe.tab, x: NOVA.player.pos.x, z: NOVA.player.pos.z, cam: NOVA.world.home.inside(NOVA.gfx.camera.position), look: JSON.stringify(NOVA.look), vis: NOVA.player.character.root.visible !== false, calm: NOVA.gfx.calm }));
  ok('dressing : la garde-robe s\'ouvre sur l\'onglet Tenue', st.open && st.tab === 'tenue');
  ok('dressing : le joueur se place devant le meuble, la caméra reste dans la pièce', Math.hypot(st.x - before.x, st.z - before.z) < 3.5 && await E(() => NOVA.world.home.inside(NOVA.player.pos)) && st.cam && st.vis);
  await E(() => { for (let i = 0; i < 6; i++) NOVA.wardrobe.api.zoom(1.15); }); await sleep(1500);
  ok('dressing : zoom arrière maximal, la caméra reste dans la pièce', await E(() => NOVA.world.home.inside(NOVA.gfx.camera.position)));
  await E(() => { NOVA.wardrobe.api.setView('corps'); }); await sleep(600);
  ok('dressing : le toucher d\'ouverture ne modifie rien', st.look === before.look);
  ok('vestiaire : éclairage neutre (halo et reflets réduits)', st.calm === true);
  await shot('6-dressing');
  await page.locator('#wardrobe .wd-body button', { hasText: /^Costume$/ }).first().tap(); await sleep(1500);
  ok('dressing : changer de tenue est visible aussitôt', await E(() => NOVA.look.outfit.id !== '' && NOVA.player.character.parts.outfit?.id === NOVA.look.outfit.id), await E(() => NOVA.look.outfit.id));
  await page.tap('[data-tab=tenues]'); await sleep(400); await page.tap('#wd-save-outfit'); await sleep(500);
  ok('dressing : tenue enregistrée', await E(() => NOVA.wardrobe.api.getOutfits().length >= 1));
  await page.tap('#wd-close'); await sleep(500);
  const after = await E(() => ({ en: NOVA.input.enabled, x: NOVA.player.pos.x, z: NOVA.player.pos.z, calm: NOVA.gfx.calm }));
  ok('fermeture : contrôle et position retrouvés', after.en && Math.abs(after.x - before.x) < 0.01 && Math.abs(after.z - before.z) < 0.01 && after.calm === false);

  // miroir
  await go(H.mirror[0] + 0.5, H.mirror[2], Math.PI / 2); await sleep(900);
  ok('près du miroir : bouton « Se regarder dans le miroir »', (await page.textContent('#btn-act')).startsWith('Se regarder dans le miroir'), await page.textContent('#btn-act'));
  await page.tap('#btn-act'); await sleep(2200);
  ok('miroir : personnalisation complète (onglet Corps), six onglets', await E(() => NOVA.wardrobe.open && NOVA.wardrobe.tab === 'corps' && document.querySelectorAll('#wardrobe .wd-tabs button').length === 6));
  const y0 = await E(() => NOVA.player.character.root.rotation.y);
  await page.locator('#wardrobe .wd-views button', { hasText: 'Profil' }).tap(); await sleep(500);
  const y1 = await E(() => NOVA.player.character.root.rotation.y);
  ok('vue de profil : le personnage tourne d\'un quart de tour', Math.abs(Math.abs(y1 - y0) - Math.PI / 2) < 0.02, (y1 - y0).toFixed(2));
  await page.locator('#wardrobe .wd-views button', { hasText: 'Face' }).tap(); await sleep(400);
  const s0 = await E(() => +document.querySelector('#wardrobe [data-morph]').value);
  await page.locator('#wardrobe .wd-row:has([data-morph]) .wd-step').nth(1).tap(); await sleep(400);
  const s1 = await E(() => ({ v: +document.querySelector('#wardrobe [data-morph]').value, id: document.querySelector('#wardrobe [data-morph]').dataset.morph, txt: document.querySelector('#wardrobe .wd-row:has([data-morph]) .wd-val').textContent }));
  ok('boutons − / + : un pas fixe, valeur affichée en %', Math.abs(s1.v - s0 - 0.05) < 0.011 && /%/.test(s1.txt) && Math.abs((await E((id) => NOVA.look.morphs[id], s1.id)) - s1.v) < 0.011, `${s0} → ${s1.v}, « ${s1.txt} »`);
  await page.locator('#wardrobe .wd-row:has([data-morph]) .wd-step').nth(0).tap(); await sleep(300);
  ok('− après + : retour exact au point de départ', Math.abs(await E(() => +document.querySelector('#wardrobe [data-morph]').value) - s0) < 1e-6);
  const h0 = await E(() => NOVA.look.height);
  await page.locator('#wardrobe .wd-row', { hasText: 'Taille' }).locator('.wd-step').nth(1).tap(); await sleep(400);
  const h1 = await E(() => NOVA.look.height);
  ok('boutons − / + du curseur Taille', h1 > h0 + 0.001, `${h0} → ${h1}`);
  await page.locator('#wardrobe .wd-row', { hasText: 'Taille' }).locator('.wd-step').nth(0).tap(); await sleep(300);
  ok('Taille : − après + revient à la valeur de départ', Math.abs(await E(() => NOVA.look.height) - h0) < 1e-6);
  await shot('6-miroir');
  ok('aperçu plus grand que le panneau', await E(() => document.querySelector('.wd-drag').getBoundingClientRect().width > document.querySelector('.wd-panel').getBoundingClientRect().width));
  await page.tap('#wd-close'); await sleep(400);

  // ambiance lumineuse
  await go(H.mood[0], H.mood[2] - 0.6, Math.PI); await sleep(900);
  const lab = await page.textContent('#btn-act');
  ok('commande d\'ambiance proposée', lab.startsWith('Changer l\'ambiance'), lab);
  const mood0 = await E(() => NOVA.world.home.mood); await page.tap('#btn-act'); await sleep(500);
  const mood1 = await E(() => ({ m: NOVA.world.home.mood, c: NOVA.world.home.lights[0].color.getHexString() }));
  ok('ambiance lumineuse changée', mood1.m !== mood0, `${mood0} → ${mood1.m}`);
  await shot('6-ambiance');

  // le bouton du HUD reste utilisable partout (aucune fonction retirée)
  await page.tap('#btn-wardrobe'); await sleep(700);
  ok('bouton personnage du HUD toujours disponible', await E(() => NOVA.wardrobe.open)); await page.tap('#wd-close'); await sleep(300);

  // persistance après rechargement
  await E(() => NOVA.save()); await sleep(700); await page.reload(); await ready(page);
  const r = await E(() => ({ inside: NOVA.world.home.inside(NOVA.player.pos), mood: NOVA.world.home.mood, outfit: NOVA.look.outfit.id, n: NOVA.wardrobe.api.getOutfits().length, worn: NOVA.player.character.parts.outfit?.id }));
  ok('après rechargement : toujours chez soi, tenue portée et tenue enregistrée conservées', r.inside && r.outfit !== '' && r.worn === r.outfit && r.n >= 1, JSON.stringify(r));
  ok('après rechargement : ambiance lumineuse conservée', r.mood === mood1.m, r.mood);

  // ombres et textures : réglages indépendants du profil
  await Promise.all([page.waitForNavigation({ timeout: 60000 }), E(() => { const e = document.getElementById('set-shadows'); e.value = 'off'; e.dispatchEvent(new Event('change')); }).catch(() => {})]);
  await ready(page);
  ok('ombres désactivées indépendamment du profil', await E(() => NOVA.gfx.renderer.shadowMap.enabled === false && NOVA.profileName === 'balanced'));
  await Promise.all([page.waitForNavigation({ timeout: 60000 }), E(() => { const e = document.getElementById('set-tex'); e.value = 'high'; e.dispatchEvent(new Event('change')); }).catch(() => {})]);
  await ready(page);
  ok('qualité des textures : haute', await E(() => NOVA.world.mats.sidewalk.material.map.anisotropy === 16 && NOVA.world.mats.plaster.material.map.anisotropy === 8));
  await ctx.close();

  // ================= profil Performance : téléphone modeste =================
  ({ ctx, page } = await open('performance'));
  await page.goto(url); await ready(page);
  const P = (fn, arg) => page.evaluate(fn, arg);
  ok('Performance : pas de halo ; miroir à reflet réel en définition réduite', await P(() => !NOVA.gfx.composer && NOVA.gfx.scene.children.some((o) => o.type === 'Reflector') && NOVA.world.home.mirror.quality.w <= 400), await P(() => JSON.stringify(NOVA.world.home.mirror.quality)));
  await P(() => document.getElementById('fx-comfort').click()); await sleep(500);
  ok('Performance : l\'intensité lumineuse et l\'exposition se règlent aussi', await P(() => NOVA.world.mats.neon.material.color.r < 0.6 && NOVA.gfx.renderer.toneMappingExposure < 1));
  await P(() => document.getElementById('set-home').click()); await sleep(1000);
  await P(() => { const i = NOVA.world.interactables.find((q) => q.type === 'mirror'); NOVA.player.teleport({ x: i.pos.x + 0.5, y: 0.15, z: i.pos.z }, Math.PI / 2); NOVA.rig.yaw = Math.PI / 2; }); await sleep(900);
  await page.tap('#btn-act'); await sleep(1500);
  ok('Performance : le miroir ouvre aussi la personnalisation', await P(() => NOVA.wardrobe.open && NOVA.wardrobe.tab === 'corps'));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '6-performance.png') });
  await page.tap('#wd-close'); await sleep(300);
  await ctx.close();

  ok('aucune erreur pendant la session', errors.length === 0, errors.slice(0, 4).join(' | '));
  await browser.close(); server.close();
  console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
