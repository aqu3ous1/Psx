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

/*
  Ground mist.
  ------------------------------------------------------------------
  A handful of large horizontal quads with a soft alpha cloud on them,
  drifting slowly a metre or so above the ground. Costs nothing, and it
  is the single cheapest way to make an empty field feel like it has
  air in it.

  Deliberately unlit and tinted off the fog colour so it reads as haze
  catching the sky rather than as geometry.
*/
export function makeMist(pal, {
  layers = 4, radius = 90, y = 0.5, spread = 1.1, seed = 5,
  color = null, opacity = 0.26, speed = 0.004,
} = {}) {
  const rng = makeRng(seed);
  const tex = mistTexture(seed);
  const group = new THREE.Group();
  for (let i = 0; i < layers; i++) {
    const t = i / Math.max(1, layers - 1);
    const mat = psxMaterial({
      map: tex, emissive: 1, transparent: true, depthWrite: false,
      color: color ?? pal.fogFar ?? pal.fog,
      name: `mist${i}`, side: THREE.DoubleSide,
      uvScroll: [speed * (0.6 + rng()), speed * (0.4 + rng()) * (i % 2 ? -1 : 1)],
    });
    mat.uniforms.uTint.value.w = opacity * (1 - t * 0.45);
    const g = withAttrs(new THREE.PlaneGeometry(radius * 2, radius * 2, 18, 18).rotateX(-Math.PI / 2));
    const m = new THREE.Mesh(g, mat);
    m.position.y = y + t * spread;
    m.renderOrder = 20 + i;
    m.frustumCulled = false;
    // each layer samples the cloud at a different scale and offset
    const r = 2.2 + i * 1.3;
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(k, uv.getX(k) * r + rng(), uv.getY(k) * r + rng());
    }
    uv.needsUpdate = true;
    group.add(m);
  }
  group.userData.follow = true;
  group.userData.isMist = true;
  return group;
}

function mistTexture(seed) {
  const c = canvas(128, 128);
  const rng = makeRng(seed * 7 + 3);
  const f = fbm(128, rng, { octaves: 5, base: 3, gain: 0.55 });
  const img = c.getImageData(0, 0, 128, 128);
  const d = img.data;
  for (let i = 0; i < 128 * 128; i++) {
    let a = (f[i] - 0.42) * 2.6;
    a = a < 0 ? 0 : a > 1 ? 1 : a;
    const o = i * 4;
    d[o] = 255; d[o + 1] = 255; d[o + 2] = 255;
    d[o + 3] = Math.round(a * 255);
  }
  c.putImageData(img, 0, 0);
  const t = texFromCtx(c, { repeat: [1, 1] });
  t.name = 'mist';
  return t;
}

/**
 * A wooded horizon: an open cylinder wrapped with a tree-row cut-out.
 * Baked flat rather than lit, and fogged like everything else so it
 * sits at the right depth.
 */
export function makeTreeline(texture, {
  radius = 96, height = 11, y = -1.4, repeat = 14, color = 0x8e9aa4, segments = 40,
} = {}) {
  const geo = new THREE.CylinderGeometry(radius, radius, height, segments, 1, true);
  geo.scale(-1, 1, 1);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * repeat);
  uv.needsUpdate = true;
  withAttrs(geo);
  const mat = psxMaterial({
    map: texture, color, alphaTest: 0.5, side: THREE.DoubleSide,
    name: 'treeline', depthWrite: true,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y + height / 2;
  m.renderOrder = -50;
  m.frustumCulled = false;
  const g = new THREE.Group();
  g.add(m);
  g.userData.follow = true;
  return g;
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
