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
