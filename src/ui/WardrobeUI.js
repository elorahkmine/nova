import { SLOTS, MATERIALS, PALETTE, HAIR_COLORS, SKINS, HAIRS, HAIR_LABELS, EYE_COLORS, LIP_COLORS, LID_COLORS, NAIL_COLORS, BRAS, PANTIES, PANTIES_M, HOSE, FINISHES, UNDER_COLORS, UNDER_SETS, HEIGHT, BROWS, OUTFITS, FOOTWEAR, TINTS, normalizeLook } from '../character/Wardrobe.js';
import { MORPH_GROUPS, BODY_PRESETS, applyBodyPreset, randomMorphs } from '../character/Morphs.js';

// Écran « Personnage & garde-robe » : panneau à droite, personnage visible à gauche (on le fait tourner en glissant).
// L'écran ne connaît pas le rendu : il modifie un « look » et prévient via onChange ; main.js applique et sauvegarde.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const MAX_OUTFITS = 8;
const same = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => a[x] === b[x]); };

export class WardrobeUI {
  /** api : { getLook, setLook(look), setBare(oui) (aperçu en lingerie seule), zoom(facteur), getOutfits, setOutfits, getName, setName, listCharacters, switchTo(id), create(sex), remove(id), activeId, onOpen, onClose, rotate(dx), setView(v) } */
  constructor(api) {
    this.api = api; this.open = false; this.tab = 'corps';
    const root = this.root = el('div'); root.id = 'wardrobe'; root.hidden = true;
    const drag = el('div', 'wd-drag'); root.append(drag);
    const hint = el('div', 'wd-hint', 'Glissez pour faire tourner'); drag.append(hint);
    const views = el('div', 'wd-views');
    for (const [v, t] of [['corps', 'Corps'], ['buste', 'Buste'], ['visage', 'Visage'], ['jambes', 'Jambes']]) { const b = el('button', null, t); b.dataset.view = v; b.addEventListener('click', () => this.view(v)); views.append(b); }
    for (const [a, t] of [[0, 'Face'], [Math.PI / 2, 'Profil'], [Math.PI, 'Dos']]) { const b = el('button', 'wd-turn', t); b.dataset.turn = t; b.addEventListener('click', () => api.face(a)); views.append(b); }
    for (const [f, t, l] of [[0.87, '+', 'Zoom avant'], [1.15, '−', 'Zoom arrière']]) { const b = el('button', 'wd-zoom', t); b.setAttribute('aria-label', l); b.addEventListener('click', () => api.zoom(f)); views.append(b); }
    drag.append(views); this.views = views;
    // un doigt : rotation ; deux doigts ou molette : zoom
    const pts = new Map(); let pinch = 0;
    drag.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; pts.set(e.pointerId, e.clientX + ',' + e.clientY); drag.setPointerCapture(e.pointerId); pinch = 0; });
    drag.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const [px] = pts.get(e.pointerId).split(',').map(Number); pts.set(e.pointerId, e.clientX + ',' + e.clientY);
      if (pts.size === 1) { api.rotate((e.clientX - px) * 0.012); return; }
      const [a, b] = [...pts.values()].map((v) => v.split(',').map(Number)), d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch && d > 1) api.zoom(pinch / d); pinch = d;
    });
    for (const n of ['pointerup', 'pointercancel']) drag.addEventListener(n, (e) => { pts.delete(e.pointerId); pinch = 0; });
    drag.addEventListener('wheel', (e) => { e.preventDefault(); api.zoom(Math.exp(Math.max(-0.25, Math.min(0.25, e.deltaY * (e.deltaMode === 1 ? 16 : 1) * 0.0015)))); }, { passive: false });
    const panel = el('div', 'wd-panel'); root.append(panel);
    const head = el('div', 'wd-head'); panel.append(head);
    this.tabs = el('div', 'wd-tabs'); head.append(this.tabs);
    const close = el('button', 'wd-close', 'Terminer'); close.id = 'wd-close'; close.addEventListener('click', () => this.hide()); head.append(close);
    this.body = el('div', 'wd-body'); panel.append(this.body);
    document.body.append(root);
    for (const [id, label] of [['corps', 'Corps'], ['visage', 'Visage'], ['tenue', 'Tenue'], ['lingerie', 'Lingerie'], ['tenues', 'Mes tenues'], ['persos', 'Personnages']]) {
      const b = el('button', null, label); b.dataset.tab = id; b.addEventListener('click', () => { this.tab = id; if (id === 'visage' || id === 'corps') this.view(id); if (id === 'lingerie') this.bare = true; this.render(); }); this.tabs.append(b);
    }
  }

  /** arm : ouvert par le bouton d'action du jeu. Le doigt est encore posé : rien n'est cliquable avant qu'il se lève. */
  show(tab, arm = false) {
    if (tab) this.tab = tab; this.open = true; this.root.hidden = false;
    if (arm) {
      const root = this.root, off = () => { root.classList.remove('arming'); removeEventListener('pointerup', late, true); removeEventListener('touchend', late, true); removeEventListener('keyup', late, true); clearTimeout(timer); };
      const late = () => setTimeout(off, 120), timer = setTimeout(off, 1500);
      root.classList.add('arming'); addEventListener('pointerup', late, true); addEventListener('touchend', late, true); addEventListener('keyup', late, true);
    }
 this.api.onOpen(); this.view(this.tab === 'visage' ? 'visage' : 'corps'); this.bare = this.tab === 'lingerie'; this.render(); }
  view(v) { this.api.setView(v); for (const b of this.views.children) b.classList.toggle('on', b.dataset.view === v); }
  hide() { this.open = false; this.root.hidden = true; this.api.setBare(false); this.api.onClose(); }

  change(fn) { const l = normalizeLook(this.api.getLook()); fn(l); this.api.setLook(normalizeLook(l)); this.render(); }

  row(label) { const r = el('div', 'wd-row'); r.append(el('div', 'wd-label', label)); const c = el('div', 'wd-opts'); r.append(c); this.body.append(r); return c; }
  chips(parent, items, current, onPick) {
    for (const [id, label] of items) { const b = el('button', 'wd-chip' + (id === current ? ' on' : ''), label); b.dataset.v = id; b.addEventListener('click', () => onPick(id)); parent.append(b); }
  }
  swatches(parent, colors, current, onPick) {
    for (const c of colors) { const b = el('button', 'wd-sw' + (c === current ? ' on' : '')); b.style.background = c; b.dataset.v = c; b.setAttribute('aria-label', c); b.addEventListener('click', () => onPick(c)); parent.append(b); }
    const custom = el('input', 'wd-color'); custom.type = 'color'; custom.value = current; custom.addEventListener('input', () => onPick(custom.value)); parent.append(custom);
  }
  /** Curseur encadré de boutons − / + : précis au doigt, sans viser la poignée. Le pas des boutons (environ un
   *  quarantième de la course) est un multiple exact du pas du curseur : + puis − revient au point de départ. */
  slider(parent, min, max, value, onInput) {
    const unit = max - min <= 0.2 ? 0.002 : 0.01, jump = Math.max(1, Math.round((max - min) / 40 / unit)) * unit;
    const s = el('input'); s.type = 'range'; s.min = min; s.max = max; s.step = unit; s.value = value; parent.classList.add('wd-slide');
    s.addEventListener('input', () => onInput(parseFloat(s.value)));
    const step = (d) => { s.value = Math.min(max, Math.max(min, Math.round((parseFloat(s.value) + d * jump) * 1000) / 1000)); s.dispatchEvent(new Event('input')); };
    const minus = el('button', 'wd-step', '−'), plus = el('button', 'wd-step', '+'); minus.setAttribute('aria-label', 'Diminuer'); plus.setAttribute('aria-label', 'Augmenter');
    minus.addEventListener('click', () => step(-1)); plus.addEventListener('click', () => step(1));
    parent.append(minus, s, plus); return s;
  }
  /** Curseurs de morphologie d'un onglet, groupe par groupe. Les déplacer ne reconstruit pas le panneau. */
  morphs(tab, look) {
    for (const g of MORPH_GROUPS) {
      if (g.tab !== tab || (g.sex && g.sex !== look.sex)) continue;
      const h = el('h3', null, g.label), reset = el('button', 'wd-mini', 'Réinitialiser'); reset.dataset.reset = g.id;
      reset.addEventListener('click', () => this.change((l) => { for (const x of g.sliders) delete l.morphs[x.id]; })); h.append(reset); this.body.append(h);
      for (const x of g.sliders) {
        const row = this.row(x.label), out = el('span', 'wd-val'), show = (v) => { out.textContent = Math.round((v - x.min) / (x.max - x.min) * 100) + ' %'; };   // curseurs bilatéraux : 50 % = neutre
        const s = this.slider(row, x.min, x.max, look.morphs[x.id] || 0, (v) => { const l = normalizeLook(this.api.getLook()); l.morphs[x.id] = v; this.api.setLook(l); show(v);
          for (const b of this.body.querySelectorAll('[data-preset].on')) b.classList.remove('on'); });
        s.dataset.morph = x.id; s.addEventListener('dblclick', () => { s.value = 0; s.dispatchEvent(new Event('input')); });
        show(look.morphs[x.id] || 0); row.append(out);
      }
    }
  }

  async render() {
    const gen = this.gen = (this.gen || 0) + 1;                       // un rendu plus récent annule celui-ci
    for (const b of this.tabs.children) b.classList.toggle('on', b.dataset.tab === this.tab);
    const look = normalizeLook(this.api.getLook()), body = this.body; body.textContent = ''; body.dataset.tab = this.tab;
    this.api.setBare(this.tab === 'lingerie' && this.bare);
    if (this.tab === 'corps') {
      const name = el('input', 'wd-name'); name.maxLength = 24; name.value = this.api.getName(); name.placeholder = 'Nom du personnage';
      name.addEventListener('change', () => this.api.setName(name.value.trim() || 'Personnage')); this.row('Nom').append(name);
      this.chips(this.row('Silhouette'), [['f', 'Féminine'], ['m', 'Masculine']], look.sex, (v) => this.change((l) => { if (l.sex === v) return; l.sex = v; if (!HAIRS[v].includes(l.hair)) l.hair = HAIRS[v][0];
        if (v === 'f') l.panty = { id: 'panty_plain', color: l.bra.color, finish: l.bra.finish }; }));   // la culotte s'assortit au soutien-gorge
      this.chips(this.row('Teint'), SKINS.map((s) => [s.id, s.label]), look.skin, (v) => this.change((l) => { l.skin = v; }));
      { const row = this.row('Taille'), out = el('span', 'wd-val'), pc = (v) => { out.textContent = Math.round((v - HEIGHT[0]) / (HEIGHT[1] - HEIGHT[0]) * 100) + ' %'; };
        this.slider(row, HEIGHT[0], HEIGHT[1], look.height, (v) => { const l = normalizeLook(this.api.getLook()); l.height = v; this.api.setLook(l); pc(v); }); pc(look.height); row.append(out); }
      const pre = this.row('Silhouette type');
      const hidden = new Set(MORPH_GROUPS.filter((g) => g.sex && g.sex !== look.sex).flatMap((g) => g.sliders.map((x) => x.id)));   // curseurs de l'autre silhouette : ignorés
      const vis = (m) => Object.fromEntries(Object.entries(m).filter(([k]) => !hidden.has(k)));
      for (const p of BODY_PRESETS[look.sex]) {
        const on = same(vis(applyBodyPreset(look.morphs, p)), vis(look.morphs));
        const b = el('button', 'wd-chip' + (on ? ' on' : ''), p.label); b.dataset.preset = p.label; b.addEventListener('click', () => this.change((l) => { l.morphs = applyBodyPreset(l.morphs, p); })); pre.append(b);
      }
      const tools = this.row('Morphologie');
      const rnd = el('button', 'wd-chip', 'Aléatoire'); rnd.id = 'wd-random'; rnd.addEventListener('click', () => this.change((l) => { l.morphs = randomMorphs(Math.random, l.sex); })); tools.append(rnd);
      const zero = el('button', 'wd-chip', 'Proportions naturelles'); zero.id = 'wd-zero'; zero.addEventListener('click', () => this.change((l) => { l.morphs = {}; })); tools.append(zero);
      this.morphs('corps', look);
      body.append(el('p', 'wd-note', 'Choisissez une silhouette type, puis affinez. Chaque curseur est indépendant et borné pour que le corps reste crédible ; 50 % correspond aux proportions naturelles (0 % pour les curseurs à sens unique) ; double-cliquez sur un curseur pour y revenir. Tous les personnages sont des adultes.'));
    } else if (this.tab === 'visage') {
      this.chips(this.row('Coiffure'), HAIRS[look.sex].map((h) => [h, HAIR_LABELS[h]]), look.hair, (v) => this.change((l) => { l.hair = v; }));
      this.swatches(this.row('Cheveux'), HAIR_COLORS, look.hairColor, (v) => this.change((l) => { l.hairColor = v; }));
      this.chips(this.row('Sourcils'), BROWS.map((b) => [b.id, b.label]), look.brows, (v) => this.change((l) => { l.brows = v; }));
      this.swatches(this.row('Yeux'), EYE_COLORS, look.eyeColor, (v) => this.change((l) => { l.eyeColor = v; }));
      body.append(el('h3', null, 'Maquillage'));
      for (const [key, label, colors] of [['lipColor', 'Lèvres', LIP_COLORS], ['lidColor', 'Paupières', LID_COLORS], ['nailColor', 'Ongles', NAIL_COLORS]]) {
        const row = this.row(label), none = el('button', 'wd-chip' + (look[key] ? '' : ' on'), 'Naturel'); none.dataset.v = ''; none.addEventListener('click', () => this.change((l) => { l[key] = ''; })); row.append(none);
        this.swatches(row, colors.filter(Boolean), look[key] || '#c8203a', (v) => this.change((l) => { l[key] = v; }));
        if (!look[key]) for (const b of row.querySelectorAll('.wd-sw.on')) b.classList.remove('on');
      }
      this.morphs('visage', look);
    } else if (this.tab === 'tenue') {
      body.append(el('h3', null, 'Tenue modelée'));
      this.chips(this.row('Modèle'), OUTFITS.map((o) => [o.id, o.label]), look.outfit.id, (v) => this.change((l) => { l.outfit.id = v; }));
      if (look.outfit.id) this.swatches(this.row('Teinte'), TINTS, look.outfit.color, (v) => this.change((l) => { l.outfit.color = v; }));
      body.append(el('h3', null, 'Chaussures modelées'));
      this.chips(this.row('Modèle'), FOOTWEAR.map((o) => [o.id, o.label]), look.footwear.id, (v) => this.change((l) => { l.footwear.id = v; }));
      if (look.footwear.id) this.swatches(this.row('Teinte'), TINTS, look.footwear.color, (v) => this.change((l) => { l.footwear.color = v; }));
      body.append(el('p', 'wd-note', 'Les tenues modelées suivent la morphologie. Les pièces près du corps ci-dessous se portent seules ou en dessous.'));
      for (const s of ['top', 'bottom', 'legs', 'shoes', 'gloves'].map((id) => SLOTS.find((k) => k.id === id))) {
        const p = look.parts[s.id]; body.append(el('h3', null, s.label));
        this.chips(this.row('Coupe'), Object.entries(s.cuts).map(([id, c]) => [id, c.label]), p.cut, (v) => this.change((l) => { l.parts[s.id].cut = v; }));
        if (s.cuts[p.cut].z.length) {
          this.chips(this.row('Matière'), Object.entries(MATERIALS).map(([id, m]) => [id, m.label]), p.mat, (v) => this.change((l) => { l.parts[s.id].mat = v; }));
          this.swatches(this.row('Couleur'), PALETTE, p.color, (v) => this.change((l) => { l.parts[s.id].color = v; }));
        }
      }
      body.append(el('p', 'wd-note', 'La lingerie se choisit dans l\'onglet « Lingerie ».'));
    } else if (this.tab === 'lingerie') {
      const f = look.sex === 'f', fins = Object.entries(FINISHES).map(([id, x]) => [id, x.label]);
      this.chips(this.row('Aperçu'), [['1', 'Lingerie seule'], ['', 'Avec la tenue']], this.bare ? '1' : '', (v) => { this.bare = !!v; this.render(); });
      if (f) {
        const sets = this.row('Ensembles');
        for (const s of UNDER_SETS) {
          const on = look.bra.id === s.bra && look.panty.id === s.panty && look.bra.color === s.color && look.panty.color === s.color && look.bra.finish === s.finish && look.panty.finish === s.finish;
          const b = el('button', 'wd-chip' + (on ? ' on' : ''), s.label); b.dataset.set = s.label;
          b.addEventListener('click', () => this.change((l) => { l.bra = { id: s.bra, color: s.color, finish: s.finish }; l.panty = { id: s.panty, color: s.color, finish: s.finish }; })); sets.append(b);
        }
      }
      const block = (key, title, list) => {
        body.append(el('h3', null, title));
        this.chips(this.row('Modèle'), list.map((o) => [o.id, o.label]), look[key].id, (v) => this.change((l) => { l[key].id = v; }));
        this.chips(this.row('Matière'), fins, look[key].finish, (v) => this.change((l) => { l[key].finish = v; }));
        this.swatches(this.row('Couleur'), UNDER_COLORS, look[key].color, (v) => this.change((l) => { l[key].color = v; }));
      };
      if (f) block('bra', 'Soutien-gorge', BRAS);
      block('panty', f ? 'Culotte' : 'Sous-vêtement', f ? PANTIES : PANTIES_M);
      if (f) {
        const match = el('button', 'wd-chip', 'Assortir la culotte au soutien-gorge'); match.id = 'wd-match';
        match.addEventListener('click', () => this.change((l) => { l.panty.color = l.bra.color; l.panty.finish = l.bra.finish; })); this.row('Coordonner').append(match);
        body.append(el('h3', null, 'Bas'));
        this.chips(this.row('Modèle'), HOSE.map((o) => [o.id, o.label]), look.hose.id, (v) => this.change((l) => { l.hose.id = v; }));
        if (look.hose.id) this.swatches(this.row('Couleur'), UNDER_COLORS, look.hose.color, (v) => this.change((l) => { l.hose.color = v; }));
      }
      body.append(el('p', 'wd-note', 'Pièces modelées, ajustées à la morphologie. Elles sont toujours portées sous la tenue ; un vêtement qui les recouvre entièrement les cache.'));
    } else if (this.tab === 'tenues') {
      const outfits = this.api.getOutfits();
      const add = el('button', 'wd-wide', 'Enregistrer la tenue portée'); add.id = 'wd-save-outfit'; add.disabled = outfits.length >= MAX_OUTFITS;
      add.addEventListener('click', () => { this.api.setOutfits([...outfits, JSON.parse(JSON.stringify({ name: 'Tenue ' + (outfits.length + 1), parts: look.parts, outfit: look.outfit, footwear: look.footwear, bra: look.bra, panty: look.panty, hose: look.hose }))]); this.render(); });
      body.append(add);
      if (!outfits.length) body.append(el('p', 'wd-note', 'Aucune tenue enregistrée. Composez une tenue dans l\'onglet « Tenue », puis enregistrez-la ici (8 au maximum).'));
      outfits.forEach((o, i) => {
        const r = el('div', 'wd-item'); const n = el('input', 'wd-name'); n.value = o.name; n.maxLength = 20;
        n.addEventListener('change', () => { outfits[i] = { ...o, name: n.value.trim() || o.name }; this.api.setOutfits([...outfits]); });
        const wear = el('button', 'wd-chip', 'Porter'); wear.dataset.wear = i; wear.addEventListener('click', () => this.change((l) => { const c = JSON.parse(JSON.stringify(o)); if (!c.parts) return; l.parts = c.parts; for (const k of ['outfit', 'footwear']) l[k] = c[k] || { id: '', color: '#ffffff' }; for (const k of ['bra', 'panty', 'hose']) if (c[k]) l[k] = c[k]; }));   // une tenue enregistrée avant la 0.5.1 ne contient pas de lingerie : celle qui est portée est gardée
        const del = el('button', 'wd-chip', 'Supprimer'); del.addEventListener('click', () => { this.api.setOutfits(outfits.filter((_, k) => k !== i)); this.render(); });
        r.append(n, wear, del); body.append(r);
      });
    } else {
      const list = await this.api.listCharacters(), active = this.api.activeId; if (gen !== this.gen) return;
      for (const c of list) {
        const r = el('div', 'wd-item' + (c.id === active ? ' on' : '')); r.dataset.id = c.id;
        r.append(el('div', 'wd-label', c.name + (c.id === active ? ' — en jeu' : '')));
        if (c.id !== active) {
          const go = el('button', 'wd-chip', 'Jouer'); go.addEventListener('click', () => this.api.switchTo(c.id));
          const del = el('button', 'wd-chip', 'Supprimer'); del.addEventListener('click', () => { if (confirm(`Supprimer définitivement « ${c.name} » ?`)) this.api.remove(c.id).then(() => this.render()); });
          r.append(go, del);
        }
        body.append(r);
      }
      body.append(el('h3', null, 'Nouveau personnage'));
      const row = this.row('Silhouette');
      for (const [sex, label] of [['f', 'Féminine'], ['m', 'Masculine']]) { const b = el('button', 'wd-chip', label); b.dataset.create = sex; b.addEventListener('click', () => this.api.create(sex)); row.append(b); }
      body.append(el('p', 'wd-note', 'Chaque personnage garde sa propre apparence, ses tenues, sa position et sa progression. Tous les personnages sont des adultes.'));
    }
  }
}
