import * as THREE from 'three';
import { canvas, fill, rect, fbm, paintNoise, grain, posterize, texFromCtx, makeRng, rgba } from './tex.js';
import { psxMaterial } from './material.js';

/*
  Sky.
  ------------------------------------------------------------------
  An inverted cylinder with a painted panorama: vertical gradient,
  chunky stars, and flat cloud slabs. Baking the stars into the texture
  rather than using points keeps them square and aliased, which is what
  they looked like on hardware that had no point sprites worth using.

  Drawn first with depth writes off, so it is always infinitely far.
*/

export function makeSkyTexture(pal, {
  seed = 7, w = 512, h = 256, stars = 190, clouds = 22, cloudBand = 0.52,
  starTwinkle = false,
} = {}) {
  const c = canvas(w, h);
  const rng = makeRng(seed);

  // --- vertical gradient ---
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.00, hex(pal.zenith));
  g.addColorStop(0.55, hex(pal.zenith));
  g.addColorStop(0.82, hex(pal.horizon));
  g.addColorStop(1.00, hex(pal.horizonWarm ?? pal.horizon));
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  // --- stars: only in the upper band, square, three sizes ---
  for (let i = 0; i < stars; i++) {
    const x = (rng() * w) | 0;
    const y = (Math.pow(rng(), 1.5) * h * 0.72) | 0;
    const b = 0.35 + rng() * 0.65;
    const s = rng() > 0.93 ? 3 : rng() > 0.7 ? 2 : 1;
    const col = pal.star;
    c.fillStyle = `rgba(${(col >> 16) & 255},${(col >> 8) & 255},${col & 255},${b})`;
    c.fillRect(x, y, s, s);
    if (s === 3) {  // the few bright ones get a one-pixel halo, no cross
      c.fillStyle = `rgba(${(col >> 16) & 255},${(col >> 8) & 255},${col & 255},${b * 0.22})`;
      c.fillRect(x - 1, y, 5, 3);
      c.fillRect(x, y - 1, 3, 5);
    }
  }

  // --- cloud slabs: soft, low contrast, sitting above the horizon ---
  const noise = fbm(w >= 256 ? 128 : 64, rng, { octaves: 4, base: 6 });
  for (let i = 0; i < clouds; i++) {
    const cx = rng() * w;
    const cy = h * (0.06 + rng() * cloudBand);
    const cw = 40 + rng() * 130;
    const ch = 10 + rng() * 22;
    const lit = rng() > 0.55;
    drawCloud(c, cx, cy, cw, ch, lit ? pal.cloudLit : pal.cloud, 0.55 + rng() * 0.3, rng, noise, w);
  }

  grain(c, 12, rng);
  posterize(c, 24);
  const t = texFromCtx(c, { repeat: [1, 1] });
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.name = 'sky';
  return t;
}

function drawCloud(c, cx, cy, cw, ch, color, alpha, rng, noise, nw) {
  const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
  const blobs = 5 + ((rng() * 5) | 0);
  for (let i = 0; i < blobs; i++) {
    const t = i / (blobs - 1);
    const bx = cx + (t - 0.5) * cw;
    const by = cy + (rng() - 0.5) * ch * 0.7;
    const br = ch * (0.5 + rng() * 0.7);
    // stepped radial fill -> banded, pixel-flavoured edges
    for (let k = 3; k >= 1; k--) {
      const a = alpha * (0.30 + 0.70 * (k / 3));
      c.fillStyle = `rgba(${r},${g},${b},${a})`;
      const rr = br * (1 - (k - 1) * 0.20);
      c.beginPath();
      c.ellipse(bx, by, rr * 1.9, rr * 0.72, 0, 0, Math.PI * 2);
      c.fill();
    }
    // a lighter lip along the top edge - the only thing that makes a
    // night cloud legible instead of a slightly different black
    c.fillStyle = `rgba(${Math.min(255, r + 26)},${Math.min(255, g + 24)},${Math.min(255, b + 30)},${alpha * 0.5})`;
    c.beginPath();
    c.ellipse(bx, by - br * 0.30, br * 1.6, br * 0.30, 0, 0, Math.PI * 2);
    c.fill();
  }
}

function hex(v) { return `#${(v >>> 0).toString(16).padStart(6, '0')}`; }

/**
 * Build the sky dome. `groundFade` extends a solid skirt below the
 * horizon so the world never shows a hard edge into the void.
 */
export function makeSky(pal, opts = {}) {
  const radius = opts.radius ?? 220;
  const height = opts.height ?? 150;
  const tex = opts.texture ?? makeSkyTexture(pal, opts);

  const geo = new THREE.CylinderGeometry(radius, radius, height, 24, 1, true);
  geo.scale(-1, 1, 1);   // face inward
  // custom attributes the PSX material expects
  const n = geo.attributes.position.count;
  geo.setAttribute('vcol', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  geo.setAttribute('wind', new THREE.Float32BufferAttribute(new Float32Array(n), 1));

  const mat = psxMaterial({
    map: tex, emissive: 1, name: 'sky', depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = height * 0.30;
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  mesh.userData.isSky = true;

  const group = new THREE.Group();
  group.add(mesh);

  // Cap: a flat disc at the top so looking up is not a hole.
  const cap = new THREE.Mesh(
    withAttrs(new THREE.CircleGeometry(radius, 24).rotateX(Math.PI / 2)),
    psxMaterial({ color: pal.zenith, emissive: 1, name: 'sky-cap', depthWrite: false }));
  cap.position.y = height * 0.80;
  cap.renderOrder = -100;
  cap.frustumCulled = false;
  group.add(cap);

  // Skirt: darkness below the horizon line.
  const skirt = new THREE.Mesh(
    withAttrs(new THREE.CylinderGeometry(radius, radius, 60, 24, 1, true).scale(-1, 1, 1)),
    psxMaterial({ color: opts.skirt ?? pal.fog, emissive: 1, name: 'sky-skirt', depthWrite: false }));
  skirt.position.y = height * 0.30 - height / 2 - 29.5;
  skirt.renderOrder = -100;
  skirt.frustumCulled = false;
  group.add(skirt);

  group.userData.follow = true;   // keeps the dome centred on the camera
  return group;
}

function withAttrs(geo) {
  const n = geo.attributes.position.count;
  geo.setAttribute('vcol', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  geo.setAttribute('wind', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  return geo;
}

/**
 * Distant mountain ridges - flat silhouettes on a ring, exactly as the
 * reference town photograph shows them. Two layers give cheap parallax.
 */
export function makeMountains(pal, {
  radius = 165, layers = [
    { color: 0x413c52, height: 34, count: 11, jitter: 0.55, r: 1.0 },
    { color: 0x352f45, height: 22, count: 14, jitter: 0.45, r: 0.82 },
  ], seed = 21, y = -4,
} = {}) {
  const group = new THREE.Group();
  const rng = makeRng(seed);
  layers.forEach((L, li) => {
    const pos = [], col = [], uv = [], wnd = [], idx = [];
    const rad = radius * L.r;
    let vi = 0;
    const c = new THREE.Color(L.color);
    for (let i = 0; i < L.count; i++) {
      const a0 = (i / L.count) * Math.PI * 2 + rng() * 0.12;
      const span = (Math.PI * 2 / L.count) * (1.15 + rng() * 0.7);
      const h = L.height * (0.45 + rng() * L.jitter + rng() * L.jitter);
      const a1 = a0 + span;
      const am = (a0 + a1) / 2;
      const p = (a, yy) => [Math.cos(a) * rad, yy, Math.sin(a) * rad];
      const A = p(a0, y), B = p(a1, y), C = p(am, y + h);
      // a shallow shoulder either side keeps the ridge from being a spike
      const L1 = p(a0 + span * 0.28, y + h * 0.52);
      const R1 = p(a1 - span * 0.28, y + h * 0.46);
      const verts = [A, L1, C, R1, B, [B[0], y - 40, B[2]], [A[0], y - 40, A[2]]];
      const base = vi;
      for (const v of verts) {
        pos.push(v[0], v[1], v[2]);
        col.push(c.r, c.g, c.b);
        uv.push(0, 0); wnd.push(0); vi++;
      }
      // fan the silhouette
      for (let k = 1; k < verts.length - 1; k++) idx.push(base, base + k + 1, base + k);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0), 3));
    geo.setAttribute('vcol', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('wind', new THREE.Float32BufferAttribute(wnd, 1));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, psxMaterial({
      emissive: 1, side: THREE.DoubleSide, name: `ridge${li}`, depthWrite: false,
    }));
    m.renderOrder = -90 + li;
    m.frustumCulled = false;
    group.add(m);
  });
  group.userData.follow = true;
  return group;
}
