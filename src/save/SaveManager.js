// Sauvegarde locale IndexedDB, une entrée par personnage (préparation multi-personnages et cloud).
// Règle : on n'écrase jamais une sauvegarde plus récente que celle qu'on a chargée.
const DB = 'nova', STORE = 'characters', SCHEMA = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB indisponible'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function get(db, id) {
  return new Promise((res, rej) => {
    const r = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
    r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error);
  });
}

export class SaveManager {
  constructor() { this.db = null; this.loadedAt = null; this.available = false; }

  async init() {
    try { this.db = await openDb(); this.available = true; }
    catch (e) { console.warn('[Save] stockage local indisponible', e); }
  }

  async load(id) {
    if (!this.available) return null;
    const rec = await get(this.db, id);
    if (rec && rec.schema !== SCHEMA) { console.warn('[Save] schéma inconnu, ignoré', rec.schema); return null; }
    this.loadedAt = rec ? rec.updatedAt : null;
    return rec;
  }

  /** Sauvegarde → code texte transportable (changement d'appareil ou d'adresse du jeu). */
  async exportCode(id) {
    const rec = this.available ? await get(this.db, id) : null;
    if (!rec) throw new Error('aucune sauvegarde');
    return 'NOVA1:' + btoa(unescape(encodeURIComponent(JSON.stringify(rec))));
  }
  /** Code texte → sauvegarde. Refuse tout ce qui n'est pas une sauvegarde NOVA du bon schéma. */
  async importCode(id, code) {
    if (!this.available) throw new Error('stockage indisponible');
    const m = /^NOVA1:([A-Za-z0-9+/=]+)$/.exec(String(code).trim());
    if (!m) throw new Error('format inconnu');
    let rec; try { rec = JSON.parse(decodeURIComponent(escape(atob(m[1])))); } catch { throw new Error('code abîmé'); }
    const p = rec && rec.position;
    if (!rec || rec.schema !== SCHEMA || !p || ![p.x, p.y, p.z].every(Number.isFinite)) throw new Error('contenu inattendu');
    rec = { ...rec, id, updatedAt: new Date().toISOString() };
    await new Promise((res, rej) => {
      const tx = this.db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    this.loadedAt = '';            // la sauvegarde automatique de cette session ne doit plus écraser l'import
  }

  /** Tous les personnages enregistrés (résumé), du plus récent au plus ancien. */
  async list() {
    if (!this.available) return [];
    const all = await new Promise((res, rej) => { const r = this.db.transaction(STORE, 'readonly').objectStore(STORE).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error); });
    return all.filter((r) => r.schema === SCHEMA).map((r) => ({ id: r.id, name: r.name || 'Personnage', updatedAt: r.updatedAt, sex: r.look?.sex || 'm', cls: r.hero?.cls || r.realm?.cls || 'guerrier', level: r.combat?.level || 1 })).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }
  /** Crée un nouveau personnage sans toucher à celui en cours. */
  async create(id, data) {
    if (!this.available) throw new Error('stockage indisponible');
    const rec = { ...data, id, schema: SCHEMA, updatedAt: new Date().toISOString() };
    await new Promise((res, rej) => { const tx = this.db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).add(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  }
  async remove(id) {
    if (!this.available) return;
    await new Promise((res, rej) => { const tx = this.db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  }

  async save(id, data) {
    if (!this.available) return false;
    const current = await get(this.db, id).catch(() => null);
    // Un autre onglet a écrit après notre chargement : on n'écrase pas sa sauvegarde.
    if (current && current.updatedAt > (this.loadedAt || '')) {
      console.warn('[Save] sauvegarde plus récente détectée, écriture annulée');
      return false;
    }
    const rec = { ...data, id, schema: SCHEMA, updatedAt: new Date().toISOString() };
    await new Promise((res, rej) => {
      const tx = this.db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(rec);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    this.loadedAt = rec.updatedAt;
    return true;
  }
}
