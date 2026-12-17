import { SLOTS, MATERIALS, PALETTE, HAIR_COLORS, SKINS, HAIRS, HAIR_LABELS, normalizeLook } from '../character/Wardrobe.js';

// Écran « Personnage & garde-robe » : panneau à droite, personnage visible à gauche (on le fait tourner en glissant).
// L'écran ne connaît pas le rendu : il modifie un « look » et prévient via onChange ; main.js applique et sauvegarde.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const MAX_OUTFITS = 8;

export class WardrobeUI {
  /** api : { getLook, setLook(look), getOutfits, setOutfits, getName, setName, listCharacters, switchTo(id), create(sex), remove(id), activeId, onOpen, onClose, rotate(dx), setView(v) } */
  constructor(api) {
    this.api = api; this.open = false; this.tab = 'corps';
    const root = this.root = el('div'); root.id = 'wardrobe'; root.hidden = true;
    const drag = el('div', 'wd-drag'); root.append(drag);
    const hint = el('div', 'wd-hint', 'Glissez pour faire tourner'); drag.append(hint);
    const views = el('div', 'wd-views');
    for (const [v, t] of [['corps', 'Corps'], ['visage', 'Visage']]) { const b = el('button', null, t); b.dataset.view = v; b.addEventListener('click', () => api.setView(v)); views.append(b); }
    drag.append(views);
    let last = null;
    drag.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; last = e.clientX; drag.setPointerCapture(e.pointerId); });
    drag.addEventListener('pointermove', (e) => { if (last == null) return; api.rotate((e.clientX - last) * 0.012); last = e.clientX; });
    for (const n of ['pointerup', 'pointercancel']) drag.addEventListener(n, () => { last = null; });
    const panel = el('div', 'wd-panel'); root.append(panel);
    const head = el('div', 'wd-head'); panel.append(head);
    this.tabs = el('div', 'wd-tabs'); head.append(this.tabs);
    const close = el('button', 'wd-close', 'Terminer'); close.id = 'wd-close'; close.addEventListener('click', () => this.hide()); head.append(close);
    this.body = el('div', 'wd-body'); panel.append(this.body);
    document.body.append(root);
    for (const [id, label] of [['corps', 'Corps'], ['tenue', 'Tenue'], ['tenues', 'Mes tenues'], ['persos', 'Personnages']]) {
      const b = el('button', null, label); b.dataset.tab = id; b.addEventListener('click', () => { this.tab = id; this.render(); }); this.tabs.append(b);
    }
  }

  show(tab) { if (tab) this.tab = tab; this.open = true; this.root.hidden = false; this.api.onOpen(); this.render(); }
  hide() { this.open = false; this.root.hidden = true; this.api.onClose(); }

  change(fn) { const l = normalizeLook(this.api.getLook()); fn(l); this.api.setLook(normalizeLook(l)); this.render(); }

  row(label) { const r = el('div', 'wd-row'); r.append(el('div', 'wd-label', label)); const c = el('div', 'wd-opts'); r.append(c); this.body.append(r); return c; }
  chips(parent, items, current, onPick) {
    for (const [id, label] of items) { const b = el('button', 'wd-chip' + (id === current ? ' on' : ''), label); b.dataset.v = id; b.addEventListener('click', () => onPick(id)); parent.append(b); }
  }
  swatches(parent, colors, current, onPick) {
    for (const c of colors) { const b = el('button', 'wd-sw' + (c === current ? ' on' : '')); b.style.background = c; b.dataset.v = c; b.setAttribute('aria-label', c); b.addEventListener('click', () => onPick(c)); parent.append(b); }
    const custom = el('input', 'wd-color'); custom.type = 'color'; custom.value = current; custom.addEventListener('input', () => onPick(custom.value)); parent.append(custom);
  }
  slider(parent, min, max, value, onInput) {
    const s = el('input'); s.type = 'range'; s.min = min; s.max = max; s.step = 0.01; s.value = value;
    s.addEventListener('input', () => onInput(parseFloat(s.value))); parent.append(s); return s;
  }

  async render() {
    for (const b of this.tabs.children) b.classList.toggle('on', b.dataset.tab === this.tab);
    const look = normalizeLook(this.api.getLook()), body = this.body; body.textContent = ''; body.dataset.tab = this.tab;
    if (this.tab === 'corps') {
      const name = el('input', 'wd-name'); name.maxLength = 24; name.value = this.api.getName(); name.placeholder = 'Nom du personnage';
      name.addEventListener('change', () => this.api.setName(name.value.trim() || 'Personnage')); this.row('Nom').append(name);
      this.chips(this.row('Silhouette'), [['f', 'Féminine'], ['m', 'Masculine']], look.sex, (v) => this.change((l) => { l.sex = v; if (!HAIRS[v].includes(l.hair)) l.hair = HAIRS[v][0]; }));
      this.chips(this.row('Teint'), SKINS.map((s) => [s.id, s.label]), look.skin, (v) => this.change((l) => { l.skin = v; }));
      // les curseurs n'effacent pas le panneau pendant qu'on les déplace
      this.slider(this.row('Taille'), 0.88, 1.12, look.height, (v) => { const l = normalizeLook(this.api.getLook()); l.height = v; this.api.setLook(l); });
      this.slider(this.row('Carrure'), 0.88, 1.12, look.build, (v) => { const l = normalizeLook(this.api.getLook()); l.build = v; this.api.setLook(l); });
      this.chips(this.row('Coiffure'), HAIRS[look.sex].map((h) => [h, HAIR_LABELS[h]]), look.hair, (v) => this.change((l) => { l.hair = v; }));
      this.swatches(this.row('Couleur des cheveux'), HAIR_COLORS, look.hairColor, (v) => this.change((l) => { l.hairColor = v; }));
    } else if (this.tab === 'tenue') {
      for (const s of ['top', 'bottom', 'legs', 'shoes', 'gloves'].map((id) => SLOTS.find((k) => k.id === id))) {
        const p = look.parts[s.id]; body.append(el('h3', null, s.label));
        this.chips(this.row('Coupe'), Object.entries(s.cuts).map(([id, c]) => [id, c.label]), p.cut, (v) => this.change((l) => { l.parts[s.id].cut = v; }));
        if (s.cuts[p.cut].z.length) {
          this.chips(this.row('Matière'), Object.entries(MATERIALS).map(([id, m]) => [id, m.label]), p.mat, (v) => this.change((l) => { l.parts[s.id].mat = v; }));
          this.swatches(this.row('Couleur'), PALETTE, p.color, (v) => this.change((l) => { l.parts[s.id].color = v; }));
        }
      }
    } else if (this.tab === 'tenues') {
      const outfits = this.api.getOutfits();
      const add = el('button', 'wd-wide', 'Enregistrer la tenue portée'); add.id = 'wd-save-outfit'; add.disabled = outfits.length >= MAX_OUTFITS;
      add.addEventListener('click', () => { this.api.setOutfits([...outfits, { name: 'Tenue ' + (outfits.length + 1), parts: JSON.parse(JSON.stringify(look.parts)) }]); this.render(); });
      body.append(add);
      if (!outfits.length) body.append(el('p', 'wd-note', 'Aucune tenue enregistrée. Composez une tenue dans l\'onglet « Tenue », puis enregistrez-la ici (8 au maximum).'));
      outfits.forEach((o, i) => {
        const r = el('div', 'wd-item'); const n = el('input', 'wd-name'); n.value = o.name; n.maxLength = 20;
        n.addEventListener('change', () => { outfits[i] = { ...o, name: n.value.trim() || o.name }; this.api.setOutfits([...outfits]); });
        const wear = el('button', 'wd-chip', 'Porter'); wear.dataset.wear = i; wear.addEventListener('click', () => this.change((l) => { l.parts = JSON.parse(JSON.stringify(o.parts)); }));
        const del = el('button', 'wd-chip', 'Supprimer'); del.addEventListener('click', () => { this.api.setOutfits(outfits.filter((_, k) => k !== i)); this.render(); });
        r.append(n, wear, del); body.append(r);
      });
    } else {
      const list = await this.api.listCharacters(), active = this.api.activeId;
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
