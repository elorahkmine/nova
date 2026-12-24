import { normalizeLook, SKINS, HAIRS, HAIR_LABELS, BROWS } from '../character/Wardrobe.js';
import { BODY_PRESETS } from '../character/Morphs.js';
import { CLASSES, classOf, TENUES, TEINTES, ARMURES, ARMOR_PARTS, CAPES, COIFFES, CHEVEUX, YEUX, VISAGES, normalizeKit } from '../realm/Classes.js';

// Écran d'accueil de NOVA EHK : menu principal, choix du personnage, création du héros (apparence, classe, récapitulatif).
// Ce module ne touche ni au rendu ni à la sauvegarde : il passe par l'interface `api` fournie par main.js.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MAX_HEROES = 6;
const TABS = [['visage', 'Visage'], ['cheveux', 'Cheveux'], ['yeux', 'Yeux'], ['corps', 'Corps'], ['teint', 'Teint'], ['tenue', 'Tenue'], ['armure', 'Armure']];
const hairsM = HAIRS.m.filter((h) => !/^(bob|braid)/.test(h));

export class Title {
  constructor(api) {
    this.api = api; this.open = false; this.mode = 'menu'; this.view = 'corps'; this.screen = 'main'; this.tab = 'visage'; this.step = 0; this.msg = '';
    const el = this.el = document.createElement('div'); el.id = 'title'; el.hidden = true;
    el.innerHTML = '<div class="t-shade"></div><div class="t-stage"></div><div class="t-body"></div>'; document.body.appendChild(el);
    this.body = el.querySelector('.t-body'); const stage = el.querySelector('.t-stage'); let drag = null;
    stage.addEventListener('pointerdown', (e) => { drag = e.clientX; stage.setPointerCapture?.(e.pointerId); });
    stage.addEventListener('pointermove', (e) => { if (drag === null || this.mode !== 'creator') return; this.api.rotate((e.clientX - drag) * 0.012); drag = e.clientX; });
    for (const ev of ['pointerup', 'pointercancel']) stage.addEventListener(ev, () => { drag = null; });
    this.body.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { this.api.click?.(); this.act(b.dataset.a, b.dataset.v, b); } });
    this.body.addEventListener('input', (e) => { const i = e.target.closest('[data-i]'); if (i) this.input(i.dataset.i, i.value); });
    addEventListener('keydown', (e) => { if (!this.open || e.target.tagName === 'INPUT') return; if (e.code === 'Escape') this.back(); else if (e.code === 'Enter' && this.screen === 'main') this.act(this.info.hasSave ? 'continue' : 'new'); });
  }

  async show() { this.open = true; this.el.hidden = false; this.info = await this.api.info(); this.go('main'); }
  hide() { this.open = false; this.el.hidden = true; this.mode = 'menu'; }
  go(screen) { this.screen = screen; this.mode = screen === 'create' ? 'creator' : 'menu'; this.el.dataset.screen = screen; this.msg = ''; if (screen !== 'create') this.view = 'corps'; this.render(); }
  back() { if (this.screen === 'main') return; if (this.screen === 'create') { if (this.step > 0) { this.step--; return this.render(); } this.api.restore(); } this.go('main'); }

  // ---------- création : état → apparence ----------
  fresh() {
    return { name: '', visage: 0, hair: hairsM[0], hairColor: CHEVEUX[1], eye: YEUX[0], brows: BROWS[0].id, body: 2, muscle: 0, weight: 0, height: 1, skin: SKINS[Math.min(2, SKINS.length - 1)].id,
      tenue: 'voyageur', teinte: '', kit: normalizeKit(CLASSES[0].kit), cls: CLASSES[0].id, custom: false };
  }
  look() {
    const s = this.st, l = normalizeLook({ parts: {}, sex: 'm' }), body = BODY_PRESETS.m[s.body] || BODY_PRESETS.m[0], face = VISAGES[s.visage] || VISAGES[0];
    l.skin = s.skin; l.hair = s.hair; l.hairColor = s.hairColor; l.eyeColor = s.eye; l.brows = s.brows; l.height = s.height;
    l.morphs = { ...body.m, ...face.m }; l.morphs.muscle = Math.max(-1, Math.min(1, (body.m.muscle || 0) + s.muscle)); l.morphs.weight = Math.max(-1, Math.min(1, (body.m.weight || 0) + s.weight));
    const t = TENUES.find((x) => x.id === s.tenue) || TENUES[0]; for (const k in t.parts) l.parts[k] = { ...t.parts[k] }; if (s.teinte) l.parts.top.color = s.teinte;
    const ar = ARMOR_PARTS[s.kit.armure]; if (ar) for (const k in ar) l.parts[k] = { ...ar[k] };
    l.outfit = { id: '', color: '#ffffff' }; l.footwear = { id: '', color: '#ffffff' };
    return normalizeLook(l);
  }
  /** Le pan de tunique garde la couleur de la tunique, même sous une armure. */
  apply() { const s = this.st; s.kit.tunique = s.teinte || (TENUES.find((x) => x.id === s.tenue) || TENUES[0]).parts.top.color; this.api.preview(this.look(), s.kit, s.cls); }
  random() { const s = this.st, r = (a) => a[Math.floor(Math.random() * a.length)], n = (a) => Math.floor(Math.random() * a.length);
    Object.assign(s, { visage: n(VISAGES), hair: r(hairsM), hairColor: r(CHEVEUX), eye: r(YEUX), brows: r(BROWS.slice(0, 8)).id, body: n(BODY_PRESETS.m.slice(0, 6)), muscle: 0, weight: 0, height: +(0.96 + Math.random() * 0.08).toFixed(2), skin: r(SKINS).id }); }

  act(a, v, b) {
    const s = this.st, api = this.api;
    if (a === 'continue') api.enter();
    else if (a === 'new') { if (this.info.count >= MAX_HEROES) { this.msg = `Vous avez déjà ${MAX_HEROES} héros : supprimez-en un dans « Choisir son personnage ».`; return this.render(); } api.list().then((l) => { this.taken = l.map((x) => x.cls || 'guerrier'); this.st = this.fresh(); const free = CLASSES.find((x) => !this.taken.includes(x.id)); if (!free) { this.msg = 'Vous avez déjà un héros de chaque classe.'; return this.render(); } this.st.cls = free.id; this.st.kit = normalizeKit(free.kit); this.st.tenue = free.tenue; this.step = 0; this.tab = 'visage'; this.view = 'corps'; this.go('create'); this.apply(); }); }
    else if (a === 'slots') this.slots();
    else if (a === 'settings' || a === 'gfx') api.settings(a);
    else if (a === 'account') this.go('account');
    else if (a === 'back') this.back();
    else if (a === 'play') api.play(v);
    else if (a === 'del') { if (b.dataset.sure) api.remove(v).then(() => this.slots()); else { b.dataset.sure = 1; b.textContent = 'Confirmer la suppression'; b.classList.add('danger'); } }
    else if (a === 'tab') { this.tab = v; this.view = v === 'visage' || v === 'cheveux' || v === 'yeux' || v === 'teint' ? 'visage' : 'corps'; this.render(); }
    else if (a === 'view') { this.view = v; this.render(); }
    else if (a === 'turn') api.rotate(+v);
    else if (a === 'random') { this.random(); this.apply(); this.render(); }
    else if (a === 'set') { const [k, val] = v.split('='); if (k.startsWith('kit.')) { s.kit[k.slice(4)] = val; s.custom = true; } else { s[k] = /^(visage|body)$/.test(k) ? +val : val; if (k === 'tenue') { s.teinte = ''; s.custom = true; } if (k === 'body') { s.muscle = 0; s.weight = 0; } } this.apply(); this.render(); }
    else if (a === 'cls') { if (this.taken?.includes(v)) return; s.cls = v; if (!s.custom) { const c = classOf(v); s.kit = normalizeKit(c.kit); s.tenue = c.tenue; s.teinte = ''; } this.view = 'corps'; this.apply(); this.render(); }
    else if (a === 'next') { if (this.step === 0 && !s.custom) { const c = classOf(s.cls); s.kit = normalizeKit(c.kit); s.tenue = c.tenue; this.apply(); } this.step++; this.view = 'corps'; this.render(); }
    else if (a === 'step') { this.step = +v; this.render(); }
    else if (a === 'create') { const name = (s.name || '').trim(); if (name.length < 2) { this.msg = 'Donnez un nom à votre héros (2 caractères au moins).'; return this.render(); }
      b.disabled = true; b.textContent = 'Création…'; api.create({ name: name.slice(0, 16), look: this.look(), cls: s.cls, kit: normalizeKit(s.kit) }).catch((e) => { this.msg = 'Création impossible : ' + (e?.message || e); this.render(); }); }
  }
  input(k, v) { const s = this.st; if (k === 'name') { s.name = v; return; } s[k] = +v; this.apply(); const o = this.body.querySelector(`[data-o="${k}"]`); if (o) o.textContent = k === 'height' ? Math.round(178 * v) + ' cm' : (v > 0 ? '+' : '') + Math.round(v * 100) + ' %'; }

  async slots() { this.list = await this.api.list(); this.info = await this.api.info(); this.go('slots'); }

  // ---------- rendu ----------
  render() {
    const i = this.info, B = (a, t, sub = '', extra = '') => `<button class="t-btn" data-a="${a}" ${extra}><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
    let h = '';
    if (this.screen === 'main') {
      h = `<div class="t-main"><div class="t-logo"><i>NOVA</i><em>EHK</em><span>Les Royaumes d'Élyndor</span></div>
<nav>${i.hasSave ? B('continue', 'Continuer', `${esc(i.name)} · ${classOf(i.cls).name} niveau ${i.level}`) : ''}${B('new', 'Nouvelle partie', 'Créer un héros')}${B('slots', 'Choisir son personnage', i.count ? `${i.count} héros enregistré${i.count > 1 ? 's' : ''}` : 'Aucun héros pour l\'instant')}
${B('settings', 'Paramètres', 'Commandes et son')}${B('gfx', 'Options graphiques', 'Qualité, ombres, confort visuel')}${B('account', 'Compte', 'Disponible avec le multijoueur')}</nav>
${this.msg ? `<p class="t-msg">${esc(this.msg)}</p>` : ''}<p class="t-foot">Version ${esc(this.api.version)} · sauvegarde sur cet appareil</p></div>`;
    } else if (this.screen === 'slots') {
      h = `<div class="t-panel"><h2>Choisir son personnage</h2><div class="t-list">${this.list.length ? this.list.map((r) => `<div class="t-slot${r.id === i.slot ? ' on' : ''}"><b class="av" style="--c:${classOf(r.cls).color}">${esc(classOf(r.cls).name[0])}</b><div><b>${esc(r.name)}</b><small>${classOf(r.cls).name} · niveau ${r.level}${r.id === i.slot ? ' · dernier joué' : ''}</small></div>
<button data-a="play" data-v="${esc(r.id)}">Jouer</button><button class="ghost" data-a="del" data-v="${esc(r.id)}">Supprimer</button></div>`).join('') : '<p>Aucun héros enregistré. Créez-en un avec « Nouvelle partie ».</p>'}</div>
<p class="t-note">${this.list.length} / ${MAX_HEROES} héros. La suppression est définitive.</p><div class="t-nav"><button data-a="back">Retour</button><button data-a="new">Nouvelle partie</button></div></div>`;
    } else if (this.screen === 'account') {
      h = `<div class="t-panel"><h2>Compte</h2><p>Les comptes en ligne arriveront avec le multijoueur : ils ne sont pas encore en service, et rien n'est simulé.</p><p>Aujourd'hui, vos héros sont enregistrés sur cet appareil, dans ce navigateur. Pour les emporter sur un autre appareil : « Paramètres », puis « Transférer ma sauvegarde ».</p>
<div class="t-nav"><button data-a="back">Retour</button><button data-a="settings">Ouvrir les paramètres</button></div></div>`;
    } else h = this.creator();
    this.body.innerHTML = h;
  }

  creator() {
    const s = this.st, sw = (k, list, cur) => `<div class="t-sw">${list.map((c) => `<button data-a="set" data-v="${k}=${c}" class="${c === cur ? 'on' : ''}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>`;
    const ch = (k, list, cur) => `<div class="t-ch">${list.map(([v, t]) => `<button data-a="set" data-v="${k}=${v}" class="${String(v) === String(cur) ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>`;
    const sl = (k, t, min, max, step, val, out) => `<label class="t-sl">${t}<input type="range" data-i="${k}" min="${min}" max="${max}" step="${step}" value="${val}"><output data-o="${k}">${out}</output></label>`;
    const head = `<div class="t-steps">${['Apparence', 'Classe', 'Récapitulatif'].map((t, n) => `<span class="${n === this.step ? 'on' : n < this.step ? 'done' : ''}">${n + 1}. ${t}</span>`).join('')}</div>`;
    const tools = `<div class="t-tools"><button data-a="turn" data-v="-0.6" aria-label="Tourner à gauche">⟲</button><button data-a="view" data-v="${this.view === 'visage' ? 'corps' : 'visage'}">${this.view === 'visage' ? 'Voir le corps' : 'Voir le visage'}</button><button data-a="turn" data-v="0.6" aria-label="Tourner à droite">⟳</button></div>`;
    let c = '';
    if (this.step === 0) {
      const t = this.tab;
      c = `<div class="t-tabs">${TABS.map(([id, l]) => `<button data-a="tab" data-v="${id}" class="${id === t ? 'on' : ''}">${l}</button>`).join('')}</div><div class="t-scroll">` + (
        t === 'visage' ? `<h4>Visage</h4>${ch('visage', VISAGES.map((v, n) => [n, v.label]), s.visage)}<h4>Sourcils</h4>${ch('brows', BROWS.slice(0, 8).map((b) => [b.id, b.label]), s.brows)}`
        : t === 'cheveux' ? `<h4>Coiffure</h4>${ch('hair', hairsM.map((id) => [id, HAIR_LABELS[id] || id]), s.hair)}<h4>Couleur des cheveux</h4>${sw('hairColor', CHEVEUX, s.hairColor)}`
        : t === 'yeux' ? `<h4>Couleur des yeux</h4>${sw('eye', YEUX, s.eye)}`
        : t === 'corps' ? `<h4>Silhouette</h4>${ch('body', BODY_PRESETS.m.map((b, n) => [n, b.label]), s.body)}${sl('muscle', 'Musculature', -0.6, 0.6, 0.05, s.muscle, (s.muscle > 0 ? '+' : '') + Math.round(s.muscle * 100) + ' %')}${sl('weight', 'Corpulence', -0.6, 0.6, 0.05, s.weight, (s.weight > 0 ? '+' : '') + Math.round(s.weight * 100) + ' %')}${sl('height', 'Taille', 0.94, 1.06, 0.01, s.height, Math.round(178 * s.height) + ' cm')}`
        : t === 'teint' ? `<h4>Teint</h4><div class="t-sw big">${SKINS.map((k) => `<button data-a="set" data-v="skin=${k.id}" class="${k.id === s.skin ? 'on' : ''}" style="background:${k.c}" title="${esc(k.label)}"></button>`).join('')}</div>`
        : t === 'tenue' ? `<h4>Vêtements de départ</h4>${ch('tenue', TENUES.map((x) => [x.id, x.label]), s.tenue)}<h4>Couleur de la tunique</h4>${sw('teinte', TEINTES, s.teinte)}`
        : `<h4>Armure</h4>${ch('kit.armure', ARMURES.map((x) => [x.id, x.label]), s.kit.armure)}<h4>Cape</h4>${ch('kit.cape', CAPES.map((x) => [x.id, x.label]), s.kit.cape)}<h4>Coiffe</h4>${ch('kit.coiffe', COIFFES.map((x) => [x.id, x.label]), s.kit.coiffe)}<p class="t-note">L'armure se porte par-dessus la tunique. D'autres armures, coiffures et accessoires s'ajouteront en jeu.</p>`) + '</div>';
    } else if (this.step === 1) {
      const k = classOf(s.cls);
      c = `<div class="t-cls">${CLASSES.map((x) => `<button data-a="cls" data-v="${x.id}" class="${x.id === s.cls ? 'on' : ''}" style="--c:${x.color}" ${this.taken?.includes(x.id) ? 'disabled' : ''}><b>${x.name}</b><small>${this.taken?.includes(x.id) ? 'Déjà créé' : x.role}</small></button>`).join('')}</div>
<div class="t-scroll"><h3 style="color:${k.color}">${k.name}</h3><p>${esc(k.desc)}</p><div class="t-stats">${[['Vie', k.hp / 1.3], ['Dégâts', k.dmg / 1.18], ['Portée', (1.9 + k.range) / 9.4], ['Vitesse', 0.72 / k.tempo]].map(([n, v]) => `<span>${n}<i><em style="width:${Math.round(v * 100)}%;background:${k.color}"></em></i></span>`).join('')}</div>
<h4>Compétences</h4><ul>${k.skills.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><p class="t-note">Un seul héros par classe. Les classes évolueront par la suite ; des classes secrètes sont prévues.</p></div>`;
    } else {
      const k = classOf(s.cls), lab = (list, id) => (list.find((x) => x.id === id) || list[0]).label;
      c = `<div class="t-scroll"><label class="t-name">Nom du héros<input type="text" data-i="name" maxlength="16" value="${esc(s.name)}" placeholder="Votre nom" autocomplete="off" spellcheck="false"></label>
<dl class="t-sum"><dt>Classe</dt><dd style="color:${k.color}">${k.name} · ${k.role}</dd><dt>Visage</dt><dd>${VISAGES[s.visage].label} · sourcils ${lab(BROWS, s.brows).toLowerCase()}</dd><dt>Coiffure</dt><dd>${HAIR_LABELS[s.hair] || s.hair}</dd>
<dt>Morphologie</dt><dd>${BODY_PRESETS.m[s.body].label} · ${Math.round(178 * s.height)} cm</dd><dt>Teint</dt><dd>${lab(SKINS, s.skin)}</dd><dt>Vêtements</dt><dd>${lab(TENUES, s.tenue)}</dd>
<dt>Armure</dt><dd>${lab(ARMURES, s.kit.armure)} · cape ${lab(CAPES, s.kit.cape).toLowerCase()} · coiffe ${lab(COIFFES, s.kit.coiffe).toLowerCase()}</dd></dl>
<div class="t-edit"><button data-a="step" data-v="0">Modifier l'apparence</button><button data-a="step" data-v="1">Changer de classe</button></div>${this.msg ? `<p class="t-msg">${esc(this.msg)}</p>` : ''}</div>`;
    }
    const nav = `<div class="t-nav"><button data-a="back">${this.step ? 'Retour' : 'Annuler'}</button>${this.step === 0 ? '<button data-a="random">Aléatoire</button>' : ''}${this.step < 2 ? '<button class="go" data-a="next">Suivant</button>' : '<button class="go" data-a="create">Commencer l\'aventure</button>'}</div>`;
    return `${tools}<div class="t-panel t-create">${head}${c}${nav}</div>`;
  }
}
