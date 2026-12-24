import { C, R_PLAY, RARITY, ZONES, QUESTS, SLOT_LABEL } from '../realm/Realm.js';
import { ROSTER, ROLES, partnerDef, RAR_NAME, RAR_COLOR, TEAM_MAX, PITY, TICKET_PRICE } from '../realm/Partners.js';

// Interface de MMORPG : plaque du héros (vie, mana, expérience), équipe, minimap, journal, barre de menus et fenêtre à onglets
// (héros, sac, quêtes, carte, équipe, social, menu principal). Pensée pour le téléphone en paysage et pour le PC (raccourcis clavier).
// Le multijoueur n'existe pas encore : les onglets de discussion, de groupe et de guilde le disent clairement au lieu de le simuler.
const TABS = [['hero', 'Héros', 'H'], ['bag', 'Sac', 'I'], ['quests', 'Quêtes', 'L'], ['map', 'Carte', 'M'], ['team', 'Équipe', 'P'], ['social', 'Social', 'O'], ['menu', 'Menu', 'Échap']];
const KEYS = { KeyH: 'hero', KeyI: 'bag', KeyL: 'quests', KeyM: 'map', KeyP: 'team', KeyO: 'social' };
const SKILL_KEYS = [['light', 'J', 'Attaque de base ; le troisième coup déséquilibre.'], ['heavy', 'K', 'Coup lourd : 15 de mana.'], ['dodge', 'Espace', 'Esquive invulnérable : 25 de mana. Seule parade au coup lourd d\'un boss.'],
  ['parry', 'Q', 'Pare un coup normal et déséquilibre l\'attaquant.'], ['wave', 'R', 'Frappe tous les ennemis proches et les repousse : 40 de mana.'], ['heal', 'T', 'Rend des points de vie : 30 de mana.']];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Mmo {
  constructor({ realm, combat, player, bus, version, getName, canOpen, onOpen }) {
    Object.assign(this, { realm, combat, player, bus, version, getName, canOpen, onOpen });
    this.open = false; this.tab = 'hero'; this.sel = -1; this.lines = []; this.mapT = 0; this.social = 'chat'; this.ptab = 'team'; this.pmsg = ''; this.cache = {};
    const hud = document.getElementById('hud'), mk = (tag, id, html = '') => { const e = document.createElement(tag); e.id = id; e.innerHTML = html; hud.appendChild(e); return e; };
    this.plate = mk('div', 'mm-plate', '<b class="av">⚔</b><div><span id="mm-name"></span><i class="hp"><em></em><u></u></i><i class="mp"><em></em><u></u></i><i class="xp"><em></em></i></div>');
    this.party = mk('div', 'mm-party'); this.party.hidden = true;
    this.mini = mk('div', 'mm-mini', '<canvas width="240" height="240"></canvas><span></span>'); this.miniCv = this.mini.firstChild;
    this.logEl = mk('div', 'mm-log');
    this.bar = mk('div', 'mm-bar', TABS.map(([id, label, key]) => `<button data-tab="${id}"${id === 'hero' ? ' id="btn-hero"' : ''}><span>${label}</span><small>${key}</small></button>`).join(''));
    this.win = mk('div', 'mm-win'); this.win.hidden = true;
    const stop = (e) => e.stopPropagation();
    for (const el of [this.bar, this.win, this.mini]) el.addEventListener('pointerdown', stop);
    this.bar.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) this.toggle(b.dataset.tab); });
    this.mini.addEventListener('click', () => this.toggle('map'));
    this.win.addEventListener('click', (e) => this.click(e));
    this.win.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && e.target.id === 'mm-say') this.say(); if (e.key === 'Escape') this.show(false); });
    addEventListener('keydown', (e) => { if (e.repeat || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '')) return;
      if (e.code === 'Escape') { if (this.open) this.show(false); else if (this.canOpen()) this.toggle('menu'); return; }
      const t = KEYS[e.code]; if (t && (this.open || this.canOpen())) this.toggle(t); });
    realm.onUi = (cmd) => { if (cmd === 'close') this.show(false); else if (this.open) this.render(); };
    this.log('Bienvenue dans NOVA EHK. Le journal garde la trace de vos quêtes, butins et combats.', 'sys');
  }

  /** Ajoute une ligne au journal (affichée quelques secondes à l'écran, conservée dans l'onglet Social). */
  log(text, kind = 'info') {
    if (!text || text === this._last) return; this._last = text; const d = new Date(), time = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    this.lines.push({ text, kind, time }); if (this.lines.length > 80) this.lines.shift();
    const el = document.createElement('p'); el.className = kind; el.textContent = text; this.logEl.appendChild(el); while (this.logEl.children.length > 3) this.logEl.firstChild.remove(); setTimeout(() => el.remove(), 9000);
    if (this.open && this.tab === 'social') this.render();
  }
  toggle(tab) { if (this.open && this.tab === tab) return this.show(false); if (!this.open && !this.canOpen()) return; this.tab = tab; this.sel = -1; this.show(true); if (tab === 'bag') this.realm.tutoEvent?.('bag'); }
  show(on) { if (on === this.open) { if (on) this.render(); return; } this.open = on; this.win.hidden = !on; for (const b of this.bar.children) b.classList.toggle('on', on && b.dataset.tab === this.tab); if (on) this.render(); this.onOpen(on); }

  click(e) {
    const t = e.target.closest('[data-do],[data-tab],[data-soc],[data-pt]'); if (!t) return; const R = this.realm, i = +t.dataset.i;
    if (t.dataset.tab) { this.tab = t.dataset.tab; this.sel = -1; for (const b of this.bar.children) b.classList.toggle('on', b.dataset.tab === this.tab); return this.render(); }
    if (t.dataset.soc) { this.social = t.dataset.soc; return this.render(); }
    if (t.dataset.pt) { this.ptab = t.dataset.pt; this.pmsg = ''; return this.render(); }
    const a = t.dataset.do;
    if (a === 'close' || a === 'resume') this.show(false);
    else if (a === 'pick') { this.sel = this.sel === i ? -1 : i; this.render(); }
    else if (a === 'equip') { this.sel = -1; R.equip(i); this.render(); }
    else if (a === 'sell') { const it = R.data.inv[i]; this.sel = -1; R.sell(i); if (it) this.log(`Vendu : ${it.name} (+${it.power * 2} crédits)`); this.render(); }
    else if (a === 'say') this.say();
    else if (a === 'pteam') { this.pmsg = R.party.toggle(t.dataset.id); this.render(); }
    else if (a === 'summon') { const r = R.party.summon(); this.pmsg = r.text; if (r.id) this.log('Invocation : ' + r.text); this.render(); }
    else if (a === 'ticket') { this.pmsg = R.party.buyTicket(); this.render(); }
    else if (a === 'settings' || a === 'wardrobe' || a === 'fullscreen') { this.show(false); document.getElementById('btn-' + a).click(); }
    else if (a === 'respawn') { this.show(false); this.bus.emit('player:respawn'); this.log('Retour au point de départ.'); }
  }
  say() { const f = this.win.querySelector('#mm-say'); if (!f) return; const v = f.value.trim().slice(0, 160); if (!v) return; this.log('[Vous] ' + v, 'me');
    if (!this.told) { this.told = true; this.log('Le multijoueur n\'est pas encore en service : personne d\'autre ne reçoit ce message.', 'sys'); } this.render(); this.win.querySelector('#mm-say')?.focus(); }

  // ---------- fenêtre ----------
  item(it) { return it ? `<b style="color:${RARITY[it.rar].color}">${esc(it.name)}</b><small>${RARITY[it.rar].name} · niv. ${it.lvl} · ${this.realm.effect(it)}</small>` : '<small>Emplacement vide</small>'; }
  render() {
    const R = this.realm, D = R.data, c = this.combat, d = c.data, L = R.lyra, tab = this.tab; let h = '';
    if (tab === 'hero') {
      h = `<h3>${esc(this.getName())} · ${this.realm.cls.name} niveau ${d.level}</h3><p class="xp"><i><em style="width:${Math.min(100, d.xp / (d.level * 100) * 100)}%"></em></i><span>${Math.floor(d.xp)} / ${d.level * 100} XP</span></p>
<div class="stats"><span>Points de vie<b>${c.maxHp}</b></span><span>Mana<b>${c.maxEn}</b></span><span>Dégâts<b>×${c.dmgK.toFixed(2)}</b></span><span>Crédits<b>${d.credits}</b></span><span>Victoires<b>${d.wins}</b></span><span>Monstres vaincus<b>${D.kills}</b></span></div>
<h4>Équipement</h4>${Object.keys(SLOT_LABEL).map((s) => `<div class="it"><span>${SLOT_LABEL[s]}</span><div>${this.item(D.eq[s])}</div></div>`).join('')}
<h4>Compétences du ${this.realm.cls.name}</h4>${SKILL_KEYS.map(([a, k, t]) => `<div class="it"><span><kbd>${k}</kbd></span><div><b>${this.realm.cls.labels[a]}</b><small>${t}</small></div></div>`).join('')}
<h4>Modes de combat</h4><p><small>Manuel · Semi-automatique (touche G : les frappes partent seules, vous gardez le reste) · Automatique (touche X, grade maximum Épique) · Vitesse x1, x2, x4 (touche B).</small></p>`;
    } else if (tab === 'bag') {
      const cells = []; for (let i = 0; i < 24; i++) { const it = D.inv[i]; cells.push(it ? `<button class="cell${i === this.sel ? ' sel' : ''}" data-do="pick" data-i="${i}" style="border-color:${RARITY[it.rar].color}"><span>${SLOT_LABEL[it.slot]}</span><b style="color:${RARITY[it.rar].color}">${it.power}</b></button>` : '<i class="cell"></i>'); }
      const it = D.inv[this.sel];
      h = `<h3>Sac · ${D.inv.length}/24 <small>${d.credits} crédits</small></h3><div class="grid">${cells.join('')}</div>
${it ? `<div class="it det"><span>${SLOT_LABEL[it.slot]}</span><div>${this.item(it)}<small>Porté : ${D.eq[it.slot] ? esc(D.eq[it.slot].name) + ' (' + this.realm.effect(D.eq[it.slot]) + ')' : 'rien'}</small></div><button data-do="equip" data-i="${this.sel}">Équiper</button><button data-do="sell" data-i="${this.sel}">Vendre ${it.power * 2}</button></div>`
        : `<p><small>${D.inv.length ? 'Touchez un objet pour l\'équiper ou le vendre.' : 'Le sac est vide. Les monstres laissent parfois tomber de l\'équipement.'}</small></p>`}
<h4>Équipement porté</h4>${Object.keys(SLOT_LABEL).map((s) => `<div class="it"><span>${SLOT_LABEL[s]}</span><div>${this.item(D.eq[s])}</div></div>`).join('')}`;
    } else if (tab === 'quests') {
      const q = QUESTS[D.quest.i];
      h = `<h3>Journal de quêtes</h3><h4>En cours</h4>${q ? `<div class="it"><span>${D.quest.on ? D.quest.n + '/' + q.n : 'Nouvelle'}</span><div><b>${esc(q.text)}</b><small>${D.quest.on ? (D.quest.n >= q.n ? 'Accomplie : retournez voir la doyenne Maëlle.' : 'Une colonne de lumière dorée marque la zone ; elle figure aussi sur la carte.') : 'À demander à la doyenne Maëlle, près du puits du hameau.'}</small><small>Récompense : ${q.xp} XP · ${q.gold} crédits · un objet ${RARITY[q.item[1]].name.toLowerCase()}</small></div></div>` : '<p>Le Val d\'Aurore est pacifié. Le sceau du col du Nord faiblit : la suite arrivera avec la prochaine région.</p>'}
<h4>Terminées (${D.quest.i}/${QUESTS.length})</h4>${QUESTS.slice(0, D.quest.i).map((x) => `<div class="it done"><span>✔</span><div><b>${esc(x.text)}</b></div></div>`).join('') || '<p><small>Aucune pour l\'instant.</small></p>'}
${D.lyra ? '' : '<h4>À découvrir</h4><p><small>Une mage attend près du puits du hameau. Elle cherche quelqu\'un à accompagner.</small></p>'}`;
    } else if (tab === 'map') {
      h = `<h3>Carte · Val d'Aurore</h3>${R.inside ? '<canvas id="mm-big" width="640" height="640"></canvas><p class="legend"><i style="background:#ffe9b0"></i>vous <i style="background:#c8a0ff"></i>Lyra <i style="background:#ffd040"></i>doyenne, quête <i style="background:#3af0ff"></i>portail <i style="background:#ff5a5a"></i>monstres</p>' : '<p>Vous êtes dans la Cité oubliée. La carte couvre le Val d\'Aurore : franchissez le portail pour y revenir.</p>'}`;
    } else if (tab === 'team') {
      const P = R.party, PD = P.data, card = (id, inTeam) => { const pd = partnerDef(id), o = PD.own[id], L = P.live[id], role = ROLES[pd.role];
        return `<div class="card"><b class="av ly" style="border-color:${RAR_COLOR[pd.rar]}">${pd.name[0]}</b><div><b>${pd.name} <i style="color:${RAR_COLOR[pd.rar]}">${RAR_NAME[pd.rar]}${'★'.repeat(o.stars)}</i></b><small>${pd.title} · ${role.name} · niveau ${o.lvl} · ${inTeam && L ? Math.ceil(L.hp) + '/' + L.max : P.maxHp(id)} PV${inTeam && L?.ko ? ' · à terre' : ''}</small><small>${role.text}</small><small><em>${pd.story}</em></small></div><button data-do="pteam" data-id="${id}">${inTeam ? 'Retirer' : 'Ajouter'}</button></div>`; };
      const reserve = Object.keys(PD.own).filter((id) => !PD.team.includes(id)), unknown = ROSTER.filter((x) => !PD.own[x.id]);
      h = `<h3>Équipe</h3><div class="sub">${[['team', 'Équipe'], ['invoc', 'Invocation']].map(([k, l]) => `<button data-pt="${k}" class="${this.ptab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
      if (this.ptab === 'invoc') h += `<p>Tickets d'invocation : <b id="pt-tickets">${PD.tickets}</b> · crédits : ${d.credits}</p>
<div class="say"><button data-do="summon" ${PD.tickets ? '' : 'disabled'}>Invoquer (1 ticket)</button><button data-do="ticket" ${d.credits >= TICKET_PRICE ? '' : 'disabled'}>Acheter un ticket · ${TICKET_PRICE} crédits</button></div>
${this.pmsg ? `<p class="pmsg">${esc(this.pmsg)}</p>` : ''}
<p><small>Garantie : une partenaire légendaire au plus tard à la ${PITY}ᵉ invocation (${PD.pity}/${PITY} depuis la dernière). Chances : légendaire 5 %, épique 25 %, rare 70 %. Une partenaire déjà recrutée gagne une étoile (+10 % de statistiques, 5 au plus).</small></p>
<p><small>Les tickets se gagnent en jouant : 1 par niveau du héros, 2 par quête accomplie, 1 par boss vaincu, ou ${TICKET_PRICE} crédits. Aucun achat réel n'existe dans le jeu.</small></p>
<h4>Partenaires à l'invocation</h4>${ROSTER.filter((x) => x.how === 'invoc').map((x) => `<div class="it ${PD.own[x.id] ? 'done' : ''}"><span style="color:${RAR_COLOR[x.rar]}">${RAR_NAME[x.rar]}</span><div><b>${x.name}</b><small>${x.title} · ${ROLES[x.role].name}${PD.own[x.id] ? ' · recrutée' : ''}</small></div></div>`).join('')}`;
      else h += `<div class="card"><b class="av">${this.realm.cls.name[0]}</b><div><b>${esc(this.getName())}</b><small>${this.realm.cls.name} · niveau ${d.level} · ${this.realm.cls.role}</small></div></div>
${PD.team.map((id) => card(id, true)).join('')}${Array.from({ length: TEAM_MAX - PD.team.length }, () => '<div class="card off"><b class="av">+</b><div><b>Place libre</b><small>Recrutez une partenaire ou ajoutez-en une depuis la réserve.</small></div></div>').join('')}
${this.pmsg ? `<p class="pmsg">${esc(this.pmsg)}</p>` : ''}
${reserve.length ? `<h4>Réserve</h4>${reserve.map((id) => card(id, false)).join('')}` : ''}
${unknown.length ? `<h4>À découvrir (${unknown.length})</h4>${unknown.map((x) => `<div class="it"><span>?</span><div><small>${x.how === 'talk' ? 'Une mage attend près du puits du hameau : parlez-lui.' : x.how === 'quest' ? 'La gardienne du hameau, au nord de la place, ne suit que ceux qui ont aidé la doyenne.' : 'Une partenaire ' + RAR_NAME[x.rar].toLowerCase() + ' répond aux invocations.'}</small></div></div>`).join('')}` : ''}`;
    } else if (tab === 'social') {
      const s = this.social; h = `<h3>Social</h3><div class="sub">${[['chat', 'Discussion'], ['group', 'Groupe'], ['guild', 'Guilde']].map(([k, l]) => `<button data-soc="${k}" class="${s === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
      if (s === 'chat') h += `<div id="mm-chat">${this.lines.map((l) => `<p class="${l.kind}"><time>${l.time}</time> ${esc(l.text)}</p>`).join('')}</div><div class="say"><input id="mm-say" maxlength="160" placeholder="Écrire un message…" autocomplete="off"><button data-do="say">Envoyer</button></div><p><small>Canal local uniquement : la discussion entre joueurs arrivera avec le multijoueur.</small></p>`;
      else if (s === 'group') h += `<div class="card"><b class="av">${this.realm.cls.name[0]}</b><div><b>${esc(this.getName())}</b><small>Chef de groupe</small></div></div>${R.party.data.team.map((id) => `<div class="card"><b class="av ly">${partnerDef(id).name[0]}</b><div><b>${partnerDef(id).name}</b><small>Partenaire</small></div></div>`).join('')}<p><small>Inviter d'autres joueurs dans le groupe sera possible avec le multijoueur, qui n'est pas encore en service.</small></p>`;
      else h += '<p>Vous n\'appartenez à aucune guilde.</p><p><small>Les guildes (création, rangs, coffre, quêtes de guilde) dépendent du multijoueur, qui n\'est pas encore en service. Rien n\'est simulé ici.</small></p>';
    } else {
      h = `<h3>NOVA EHK</h3><div class="menu"><button data-do="resume">Reprendre</button><button data-do="settings">Paramètres</button><button data-do="wardrobe">Apparence et garde-robe</button><button data-do="fullscreen">Plein écran</button><button data-do="respawn">Retour au hameau</button></div>
<h4>Commandes</h4><p><small><b>Téléphone</b> : moitié gauche pour se déplacer, moitié droite pour regarder, boutons à droite pour sauter, courir et agir.</small></p><p><small><b>PC</b> : ZQSD ou flèches, souris pour regarder, Maj courir, Espace sauter, E agir, V caméra. Fenêtres : H héros, I sac, L quêtes, M carte, P équipe, O social, Échap menu.</small></p>
<p><small>La partie est enregistrée automatiquement sur cet appareil. Version ${this.version}.</small></p>`;
    }
    const top = this.win.querySelector('.body')?.scrollTop || 0, keep = this.cache.tab === tab;
    this.win.innerHTML = `<nav>${TABS.map(([id, label]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}">${label}</button>`).join('')}</nav><div class="body">${h}</div><button class="x" data-do="close" aria-label="Fermer">✕</button>`;
    this.cache.tab = tab; const body = this.win.querySelector('.body'); if (tab === 'social' && this.social === 'chat') { const ch = body.querySelector('#mm-chat'); ch.scrollTop = ch.scrollHeight; } else if (keep) body.scrollTop = top;
    if (tab === 'map' && R.inside) this.draw(this.win.querySelector('#mm-big'), R_PLAY + 8, false);
  }

  // ---------- carte ----------
  /** Dessine le val vu de dessus (nord en haut). range : demi-largeur visible en mètres ; follow : centré sur le joueur (minimap). */
  draw(cv, range, follow) {
    const R = this.realm, p = this.player, x = cv.getContext('2d'), W = cv.width, k = W / (range * 2), px = p.pos.x - C.x, pz = p.pos.z - C.z, ox = follow ? px : 0, oz = follow ? pz : 0;
    const X = (v) => (v - ox) * k + W / 2, Y = (v) => (v - oz) * k + W / 2, dot = (wx, wz, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(X(wx), Y(wz), r, 0, 6.283); x.fill(); };
    x.clearRect(0, 0, W, W); x.save(); x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 2, 0, 6.283); x.clip();
    x.fillStyle = '#16301c'; x.fillRect(0, 0, W, W); dot(0, 0, R_PLAY * k, '#3f7a36');
    for (const [z, col] of [[ZONES[1], '#5a9a46'], [ZONES[2], '#27482a'], [ZONES[3], '#4a5a6a'], [ZONES[4], '#4a3a66']]) dot(z.x, z.z, z.r * k, col);
    x.strokeStyle = '#a88a5c'; x.lineWidth = Math.max(2, 3.2 * k); x.lineCap = 'round'; for (const z of ZONES.slice(1)) { x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(z.x), Y(z.z)); x.stroke(); }
    dot(0, 0, 11 * k, '#a88a5c'); x.fillStyle = '#d8c8a8'; for (const h of R.houses) x.fillRect(X(h.x - h.hw), Y(h.z - h.hd), h.hw * 2 * k, h.hd * 2 * k);
    const q = QUESTS[R.data.quest.i]; if (q && R.data.quest.on && R.data.quest.n < q.n) { const z = ZONES[q.zone]; x.strokeStyle = '#ffd040'; x.lineWidth = 3; x.beginPath(); x.arc(X(z.x), Y(z.z), Math.max(8, 9 * k), 0, 6.283); x.stroke(); }
    for (const m of R.monsters) if (m.respawn <= 0 && m.hp > 0) dot(m.pos.x - C.x, m.pos.z - C.z, m.F.boss ? 6 : 3.5, '#ff5a5a');
    dot(-6, 9, 4.5, '#3af0ff'); dot(3.2, 2.2, 4, '#ffd040'); for (const L of R.party.active) dot(L.pos.x - C.x, L.pos.z - C.z, 4, '#c8a0ff');
    if (!follow) { x.fillStyle = '#fff'; x.font = '600 15px system-ui, sans-serif'; x.textAlign = 'center'; x.shadowColor = '#000'; x.shadowBlur = 4; for (const z of ZONES) x.fillText(z.name, X(z.x), Y(z.z) - (z.id === 'hameau' ? 14 * k + 6 : 0)); x.shadowBlur = 0; }
    x.translate(X(px), Y(pz)); x.rotate(-p.yaw); x.fillStyle = '#ffe9b0'; x.strokeStyle = '#201808'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -9); x.lineTo(6.5, 7); x.lineTo(0, 3.5); x.lineTo(-6.5, 7); x.closePath(); x.fill(); x.stroke();
    x.restore(); x.strokeStyle = 'rgba(255,233,176,.7)'; x.lineWidth = 3; x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 2, 0, 6.283); x.stroke();
  }

  /** À appeler à chaque image : met à jour la plaque, l'équipe et la minimap (celle-ci cinq fois par seconde). */
  update(dt) {
    const R = this.realm, c = this.combat, d = c.data, k = this.cache, set = (key, v, f) => { if (k[key] !== v) { k[key] = v; f(v); } }, P = this.plate;
    const fight = c.active, hp = fight ? c.hp : (c.keepHp > 0 ? Math.min(c.maxHp, c.keepHp) : c.maxHp), en = fight ? c.en : c.maxEn;
    set('name', `${this.getName()} · ${this.realm.cls.name} niv. ${d.level}`, (v) => { P.querySelector('#mm-name').textContent = v; });
    set('hp', Math.ceil(hp) + ' / ' + c.maxHp, (v) => { P.querySelector('.hp u').textContent = v; P.querySelector('.hp em').style.width = Math.max(0, hp / c.maxHp * 100) + '%'; });
    set('mp', Math.floor(en) + ' / ' + c.maxEn, (v) => { P.querySelector('.mp u').textContent = v; P.querySelector('.mp em').style.width = Math.max(0, en / c.maxEn * 100) + '%'; });
    set('xp', Math.round(d.xp / (d.level * 100) * 100), (v) => { P.querySelector('.xp em').style.width = Math.min(100, v) + '%'; });
    const T = R.party.active; set('party', T.map((L) => `${L.d.id}/${Math.ceil(L.hp)}/${L.max}/${L.ko}`).join('|'), (v) => { this.party.hidden = !v; this.party.parentElement.style.setProperty('--pn', Math.max(1, T.length));
      if (v) this.party.innerHTML = T.map((L) => `<div class="row"><b class="av ly">${L.d.name[0]}</b><div><span>${L.d.name} · ${L.role.name.toLowerCase()}${L.ko ? ' · à terre' : ''}</span><i class="hp"><em style="width:${L.hp / L.max * 100}%"></em></i></div></div>`).join(''); });
    this.mapT -= dt; if (this.mapT <= 0 && R.inside) { this.mapT = 0.2; this.draw(this.miniCv, 46, true); set('zone', R.zone ? R.zone.name : 'Val d\'Aurore', (v) => { this.mini.lastChild.textContent = v; }); if (this.open && this.tab === 'map') { const b = this.win.querySelector('#mm-big'); if (b) this.draw(b, R_PLAY + 8, false); } }
  }
}
