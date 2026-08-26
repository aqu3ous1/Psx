import * as THREE from 'three';
import { tex, canvas, makeRng } from '../engine/tex.js';
import { psxMaterial } from '../engine/material.js';

/*
  Small moving details.
  ------------------------------------------------------------------
  A night scene with practical lights in it and nothing moving around
  them reads as a photograph. Moths cost a few dozen triangles and fix
  that entirely.
*/

const mothTex = () => tex('moth', 16, (c, rng) => {
  c.clearRect(0, 0, 16, 16);
  // a pale smudge with a suggestion of wings, at the size it will
  // actually be seen: about three pixels
  c.fillStyle = '#cfc6a8';
  c.fillRect(7, 6, 3, 4);
  c.fillStyle = '#b6ad92';
  c.fillRect(5, 5, 2, 3);
  c.fillRect(10, 5, 2, 3);
  c.fillStyle = '#8e8672';
  c.fillRect(4, 7, 2, 2);
  c.fillRect(11, 7, 2, 2);
}, { posterize: false });

export class Moths {
  /**
   * @param clusters [{x,y,z,r}] - points to swarm around
   */
  constructor(scene, clusters, { perCluster = 8, size = 0.075, seed = 3 } = {}) {
    this.clusters = clusters;
    this.n = clusters.length * perCluster;
    this.perCluster = perCluster;
    const rng = makeRng(seed);

    const pos = new Float32Array(this.n * 4 * 3);
    const uv = new Float32Array(this.n * 4 * 2);
    const col = new Float32Array(this.n * 4 * 3).fill(1);
    const wind = new Float32Array(this.n * 4);
    const idx = [];
    for (let i = 0; i < this.n; i++) {
      const o = i * 4;
      uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n * 12).fill(0), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('vcol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('wind', new THREE.BufferAttribute(wind, 1));
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);

    this.geo = g;
    this.size = size;
    this.mesh = new THREE.Mesh(g, psxMaterial({
      map: mothTex(), emissive: 1, alphaTest: 0.35,
      side: THREE.DoubleSide, name: 'moths', depthWrite: false,
    }));
    this.mesh.renderOrder = 8;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    // per-moth orbital parameters
    this.p = [];
    for (let i = 0; i < this.n; i++) {
      const c = clusters[(i / perCluster) | 0];
      this.p.push({
        c,
        a: rng() * Math.PI * 2,
        speed: (0.5 + rng() * 1.4) * (rng() > 0.5 ? 1 : -1),
        rad: c.r * (0.25 + rng() * 0.85),
        ry: 0.15 + rng() * 0.5,
        ph: rng() * 6.28,
        wob: 1.5 + rng() * 4,
      });
    }
    this.t = 0;
  }

  update(dt, camera) {
    this.t += dt;
    const arr = this.geo.attributes.position.array;
    // billboard basis from the camera
    const e = camera.matrixWorld.elements;
    const rx = e[0] * this.size, ry = e[1] * this.size, rz = e[2] * this.size;
    const ux = e[4] * this.size, uy = e[5] * this.size, uz = e[6] * this.size;

    for (let i = 0; i < this.n; i++) {
      const m = this.p[i];
      const a = m.a + this.t * m.speed;
      // an erratic orbit: two frequencies, so it never looks like a circle
      const wob = Math.sin(this.t * m.wob + m.ph);
      const r = m.rad * (0.75 + 0.35 * wob);
      const x = m.c.x + Math.cos(a) * r;
      const z = m.c.z + Math.sin(a) * r;
      const y = m.c.y + Math.sin(this.t * m.wob * 0.7 + m.ph) * m.ry;
      const o = i * 12;
      arr[o + 0] = x - rx - ux; arr[o + 1] = y - ry - uy; arr[o + 2] = z - rz - uz;
      arr[o + 3] = x + rx - ux; arr[o + 4] = y + ry - uy; arr[o + 5] = z + rz - uz;
      arr[o + 6] = x + rx + ux; arr[o + 7] = y + ry + uy; arr[o + 8] = z + rz + uz;
      arr[o + 9] = x - rx + ux; arr[o + 10] = y - ry + uy; arr[o + 11] = z - rz + uz;
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.geo.dispose();
  }
}
