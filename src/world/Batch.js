import * as THREE from 'three';

// Fusionne toute la géométrie statique par matériau : la ville entière tient en quelques
// appels de dessin, ce qui est le facteur de performance n°1 sur mobile.
const _v = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();

export class Batch {
  constructor() { this.groups = new Map(); }

  /** Ajoute une géométrie transformée par `matrix`, teintée par `color` (couleur de sommet). */
  add(key, geo, matrix, color = 0xffffff) {
    let b = this.groups.get(key);
    if (!b) this.groups.set(key, b = { p: [], n: [], u: [], c: [], i: [], count: 0 });
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    _nm.getNormalMatrix(matrix); _c.set(color);
    for (let k = 0; k < pos.count; k++) {
      _v.fromBufferAttribute(pos, k).applyMatrix4(matrix); b.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(nor, k).applyMatrix3(_nm).normalize(); b.n.push(_v.x, _v.y, _v.z);
      b.u.push(uv ? uv.getX(k) : 0, uv ? uv.getY(k) : 0);
      b.c.push(_c.r, _c.g, _c.b);
    }
    const idx = geo.index;
    if (idx) for (let k = 0; k < idx.count; k++) b.i.push(idx.getX(k) + b.count);
    else for (let k = 0; k < pos.count; k++) b.i.push(k + b.count);
    b.count += pos.count;
    geo.dispose();
  }

  /** Crée un maillage par matériau. `resolve(key)` → { material, cast, receive }. */
  build(scene, resolve) {
    const meshes = [];
    for (const [key, b] of this.groups) {
      const def = resolve(key);
      if (!def) { console.warn('[Batch] matériau inconnu', key); continue; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      const m = new THREE.Mesh(g, def.material);
      m.castShadow = !!def.cast; m.receiveShadow = !!def.receive;
      m.name = 'batch:' + key;
      scene.add(m); meshes.push(m);
    }
    this.groups.clear();
    return meshes;
  }
}

/** Boîte dont les UV sont exprimés en « tuiles » de tw × th mètres (nombre entier de répétitions). */
export function uvBox(w, h, d, tw = 1, th = 1) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  for (let f = 0; f < 6; f++) {
    const fw = f < 2 ? d : w, fh = (f === 2 || f === 3) ? d : h;
    const ru = Math.max(1, Math.round(fw / tw)), rv = Math.max(1, Math.round(fh / ((f === 2 || f === 3) ? tw : th)));
    for (let k = f * 4; k < f * 4 + 4; k++) uv.setXY(k, uv.getX(k) * ru, uv.getY(k) * rv);
  }
  return g;
}

/** Plan dont les UV visent une cellule (col, row) d'un atlas cols × rows. */
export function atlasPlane(w, h, col, row, cols, rows) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let k = 0; k < 4; k++) uv.setXY(k, (col + uv.getX(k)) / cols, 1 - (row + 1 - uv.getY(k)) / rows);
  return g;
}
