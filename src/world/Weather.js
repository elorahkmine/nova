import * as THREE from 'three';

// Pluie : un volume de gouttes qui suit la caméra. Tout le mouvement est calculé dans le
// vertex shader (aucun coût CPU par goutte), ce qui convient au mobile.
const BOX = 50, HEIGHT = 30;

export class Weather {
  constructor(scene, profile) {
    const n = profile.rain;
    const pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * BOX, y = Math.random() * HEIGHT, z = Math.random() * BOX;
      pos.set([x, y, z, x, y, z], i * 6);
      end[i * 2] = 0; end[i * 2 + 1] = 1; // 2e sommet = bas de la goutte
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('end', new THREE.BufferAttribute(end, 1));
    this.uniforms = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uIntensity: { value: 1 } };
    this.intensity = 1;   // 0 = temps sec, 1 = averse (lu aussi par l'audio)
    this.cover = 0;       // 1 = caméra à l'abri (intérieur) : pas de pluie affichée
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: `
        uniform float uTime; uniform vec3 uCenter; attribute float end; varying float vA;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * 22.0, ${HEIGHT.toFixed(1)});
          p.x = mod(p.x - uCenter.x + uTime * 1.5, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + uCenter.x;
          p.z = mod(p.z - uCenter.z, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + uCenter.z;
          p.y += uCenter.y - 8.0 - end * 0.55;
          p.x += end * 0.04;
          vA = 1.0 - end * 0.7;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `uniform float uIntensity; varying float vA; void main() { gl_FragColor = vec4(0.65, 0.75, 1.0, 0.34 * vA * uIntensity); }`,
    });
    this.mesh = new THREE.LineSegments(geo, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  update(t, cameraPos, dt = 0, sheltered = false, k = 1) {
    // l'averse va et vient lentement ; elle s'efface quand la caméra entre dans un intérieur
    this.intensity = (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t / 70))) * k;      /* k : météo locale (le val a ses éclaircies) */
    this.cover += ((sheltered ? 1 : 0) - this.cover) * Math.min(1, dt * 5);
    this.uniforms.uIntensity.value = this.intensity * (1 - this.cover);
    this.mesh.visible = this.cover < 0.98 && this.intensity > 0.02;
    this.uniforms.uTime.value = t;
    this.uniforms.uCenter.value.copy(cameraPos);
  }
}
