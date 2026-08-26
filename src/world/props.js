import * as THREE from 'three';
import { Builder } from '../engine/geo.js';
import { texture } from '../game/textures.js';

/*
  Reusable set pieces.
  ------------------------------------------------------------------
  Each builder writes into a caller-supplied Builder keyed by material
  group, so a whole level collapses into a handful of draw calls. The
  group names map 1:1 onto textures.

  Polygon counts are kept deliberately mean. The house below is under
  400 triangles, which is roughly what a PS1 would have spent on a
  landmark you approach for two minutes.
*/

/** A level accumulates geometry into named groups, one per material. */
export class GroupSet {
  constructor() { this.groups = new Map(); }
  g(name) {
    let b = this.groups.get(name);
    if (!b) { b = new Builder(); this.groups.set(name, b); }
    return b;
  }
  forEach(fn) { for (const [k, v] of this.groups) if (!v.empty) fn(k, v); }
}

// ---------------------------------------------------------------- house
/**
 * The farmhouse from the reference photograph: squat, dark timber,
 * heavy hip roof with a deep overhang, and a row of paper windows lit
 * from inside by something that is not a person.
 */
export function farmhouse(G, {
  x = 0, y = 0, z = 0, rot = 0,
  w = 10.2, h = 3.0, d = 7.6,
  roofH = 2.45, overhang = 0.66,
  lit = [true, true, true],
  occluders = null, doorOpen = false, engawa = true,
} = {}) {
  const W = G.g('woodWeathered'), K = G.g('kawaraOld'), C = G.g('concrete');
  const WL = G.g('windowLit'), WD = G.g('windowDark'), P = G.g('woodPlank');
  const place = (b) => b.push().translate(x, y, z).rotateY(rot);

  // --- stone footing (dark, or it reads as a bright plinth at night) ---
  let b = place(C); b.setUvScale(2); b.setColorHex(0x8c8880);
  b.translate(0, 0.20, 0).box(w + 0.4, 0.40, d + 0.4, { sub: 0.4 });
  b.setColorHex(0xffffff).pop();

  // --- walls ---
  b = place(W); b.setUvScale(2.2);
  b.translate(0, 0.40 + h / 2, 0).box(w, h, d, { sub: 0.7, faces: { bottom: false } }).pop();

  // --- roof ---
  b = place(K); b.setUvScale(1.5);
  b.translate(0, 0.40 + h, 0).hipRoof(w, roofH, d, 0.24, { overhang, uvScale: 1.5 }).pop();
  // Ridge cap. Without it the hip roof reads as a smooth dark hill;
  // the capped ridge is what makes it read as a ROOF at fifty metres,
  // which is the only distance that matters here.
  b = place(K); b.setUvScale(0.8); b.setColorHex(0xc4c0b4);
  b.translate(0, 0.40 + h + roofH, 0).box(w * 0.24 + 0.5, 0.26, 0.42, { sub: 0.5 });
  b.setColorHex(0xffffff).pop();
  b = place(P); b.setUvScale(2); b.setColorHex(0x5a4a36);
  b.translate(0, 0.40 + h - 0.08, 0)
    .box(w + overhang * 2, 0.18, d + overhang * 2, { sub: 0.4, faces: { top: false } });
  b.setColorHex(0xffffff).pop();

  // --- the lit face (+Z): three paper windows, evenly spaced ---
  const wy = 0.40 + h * 0.56;
  const wW = 1.9, wH = 1.45;
  const winX = [-3.3, 0, 3.3];
  winX.forEach((wx, i) => {
    const tgt = lit[i] ? WL : WD;
    b = place(tgt);
    b.translate(wx, wy, d / 2 + 0.05).wall(wW, wH, { uvRect: [0, 0, 1, 1], sub: 1.6 }).pop();
    // frame as four thin bars around the opening, NOT a slab over it
    b = place(P); b.setUvScale(1.2); b.setColorHex(0x4e4030);
    b.translate(wx, wy, d / 2 + 0.055);
    const t = 0.11;
    b.push().translate(0, wH / 2 + t / 2, 0).box(wW + t * 2, t, 0.09, { sub: 0.5 }).pop();
    b.push().translate(0, -wH / 2 - t / 2, 0).box(wW + t * 2, t, 0.09, { sub: 0.5 }).pop();
    b.push().translate(-wW / 2 - t / 2, 0, 0).box(t, wH, 0.09, { sub: 0.5 }).pop();
    b.push().translate(wW / 2 + t / 2, 0, 0).box(t, wH, 0.09, { sub: 0.5 }).pop();
    b.setColorHex(0xffffff).pop();
  });

  // --- engawa: the covered veranda strip under the eaves ---
  if (engawa) {
    b = place(P); b.setUvScale(1.4); b.setColorHex(0x8a7a5e);
    b.translate(0, 0.52, d / 2 + 0.52).box(w - 0.4, 0.14, 1.0, { sub: 0.9 });
    for (const sx of [-0.42, 0, 0.42]) {
      b.push().translate(sx * (w - 1.2), -0.26, 0).box(0.14, 0.38, 0.14, { sub: 0.4 }).pop();
    }
    b.setColorHex(0xffffff).pop();
  }

  // --- entrance on the RIGHT side face: you have to leave the light ---
  const doorX = w / 2;
  b = place(P); b.setUvScale(1.5); b.setColorHex(0x463a2c);
  b.translate(doorX + 0.06, 0.40 + 1.02, -0.6).rotateY(Math.PI / 2)
    .box(1.5, 2.05, 0.10, { sub: 1.2 });
  b.setColorHex(0xffffff).pop();
  if (doorOpen) {
    b = place(G.g('void'));
    b.translate(doorX + 0.13, 0.40 + 0.98, -0.6).rotateY(Math.PI / 2)
      .wall(1.24, 1.9, { sub: 1 }).pop();
  }
  b = place(C); b.setUvScale(1.4); b.setColorHex(0x8a8680);
  b.translate(doorX + 0.62, 0.26, -0.6).box(0.95, 0.22, 1.7, { sub: 0.8 });
  b.setColorHex(0xffffff).pop();
  // small porch roof over the entrance
  b = place(K); b.setUvScale(1.2);
  b.translate(doorX + 0.55, 0.40 + 2.25, -0.6).rotateY(Math.PI / 2)
    .gable(2.3, 0.38, 1.5, { overhang: 0.12, uvScale: 1.2 }).pop();

  // one dark window on the far side, for when you walk around
  b = place(WD);
  b.translate(-w / 2 - 0.04, wy, -1.4).rotateY(-Math.PI / 2)
    .wall(1.2, 1.15, { uvRect: [0, 0, 1, 1], sub: 1.4 }).pop();

  if (occluders) {
    occluders.addBox(x, y + 0.40 + h / 2, z, w, h + 0.8, d);
    occluders.addBox(x, y + 0.40 + h + roofH * 0.4, z, w + overhang * 2, roofH * 0.85, d + overhang * 2);
  }
  return { x, y, z, w, d, h: h + roofH, doorX: x + doorX + 0.6, doorZ: z - 0.6 };
}

// ---------------------------------------------------------------- trees
/** Bare tree - a trunk and a few forks. Nothing on it lives. */
export function deadTree(G, { x = 0, y = 0, z = 0, h = 5.5, seed = 1, lean = 0.1, occluders = null } = {}) {
  const B = G.g('woodWeathered');
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };

  const b = B; b.push().translate(x, y, z).rotateZ(lean * (rnd() - 0.5) * 2);
  b.setUvScale(1.6); b.setColorHex(0xbdb0a0);
  b.cylinder(0.20, h * 0.62, 5, { taper: 0.55, cap: false });

  const limb = (px, py, pz, ang, tilt, len, r, depth) => {
    if (depth <= 0) return;
    b.push();
    b.translate(px, py, pz).rotateY(ang).rotateZ(tilt);
    b.cylinder(r, len, 4, { taper: 0.5, cap: false });
    const nx = 0, ny = len, nz = 0;
    // children in the rotated frame
    const n = depth > 1 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      limb(nx, ny, nz, rnd() * Math.PI * 2, (rnd() - 0.5) * 1.1, len * (0.6 + rnd() * 0.2),
        r * 0.55, depth - 1);
    }
    b.pop();
  };
  const forks = 3 + ((rnd() * 2) | 0);
  for (let i = 0; i < forks; i++) {
    limb(0, h * 0.55 + rnd() * h * 0.12, 0, (i / forks) * Math.PI * 2 + rnd(),
      (rnd() - 0.5) * 0.9, h * 0.3, 0.11, 3);
  }
  b.setColorHex(0xffffff);
  b.pop();
  if (occluders) occluders.addBox(x, y + h * 0.4, z, 0.6, h * 0.8, 0.6);
}

/** Live tree with a chunky low-poly canopy - town use. */
export function leafTree(G, { x = 0, y = 0, z = 0, h = 6, r = 2.2, seed = 5, occluders = null } = {}) {
  const B = G.g('woodWeathered'), L = G.g('leafCanopy');
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  let b = B; b.push().translate(x, y, z);
  b.setUvScale(1.6); b.cylinder(0.24, h * 0.6, 5, { taper: 0.6, cap: false }); b.pop();
  b = L; b.push().translate(x, y + h * 0.62, z);
  b.setColorHex(0xffffff);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd();
    const rr = r * (0.55 + rnd() * 0.5);
    b.push().translate(Math.cos(a) * r * 0.4, (rnd() - 0.3) * h * 0.15, Math.sin(a) * r * 0.4);
    for (let k = 0; k < 2; k++) {
      b.push().rotateY(k * Math.PI / 2 + rnd())
        .wall(rr * 2, rr * 1.7, { uvRect: [0, 0, 1, 1], sub: 1, doubleSided: true }).pop();
    }
    b.pop();
  }
  b.pop();
  if (occluders) occluders.addBox(x, y + h * 0.6, z, r * 1.4, h * 0.7, r * 1.4);
}

// ---------------------------------------------------------------- fence
/** Leaning post-and-wire fence, as on the right of the field photo. */
export function fenceRun(G, {
  x0 = 0, z0 = 0, x1 = 10, z1 = 0, y = 0, posts = 8, h = 1.35, seed = 9,
  wire = true, groundAt = null,
} = {}) {
  const W = G.g('woodWeathered');
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const pts = [];
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
    const py = groundAt ? groundAt(px, pz) : y;
    const ph = h * (0.82 + rnd() * 0.34);
    const lean = (rnd() - 0.5) * 0.22;
    const b = W;
    b.push().translate(px, py, pz).rotateZ(lean).rotateX((rnd() - 0.5) * 0.14);
    b.setUvScale(0.9); b.setColorHex(0xc8bcac);
    b.box(0.13, ph, 0.13, { sub: 1.5, anchor: [0, 1, 0] });
    b.setColorHex(0xffffff);
    b.pop();
    pts.push([px, py + ph, pz, lean]);
  }
  if (wire) {
    const b = W; b.setColorHex(0x9a9084); b.setUvScale(0.5);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], c = pts[i + 1];
      for (const drop of [0.18, 0.6]) {
        const ay = a[1] - drop, cy = c[1] - drop;
        const mx = (a[0] + c[0]) / 2, mz = (a[2] + c[2]) / 2;
        const my = (ay + cy) / 2 - 0.09;   // sag
        strand(b, a[0], ay, a[2], mx, my, mz);
        strand(b, mx, my, mz, c[0], cy, c[2]);
      }
    }
    b.setColorHex(0xffffff);
  }
}

function strand(b, ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.001) return;
  b.push();
  b.translate(ax, ay, az);
  b.rotateY(Math.atan2(dx, dz));
  b.rotateX(Math.atan2(Math.hypot(dx, dz), dy) - Math.PI / 2);
  // a flat cross so it reads from any angle without being a cylinder
  b.rotateX(Math.PI / 2);
  b.push().translate(0, len / 2, 0).box(0.035, len, 0.035, { sub: 0.2, uvScale: 1 }).pop();
  b.pop();
}

// ---------------------------------------------------------------- poles
export function utilityPole(G, {
  x = 0, y = 0, z = 0, h = 8.5, rot = 0, arms = 2, transformer = false, occluders = null,
} = {}) {
  const P = G.g('poleConcrete'), M = G.g('rustMetal');
  let b = P; b.push().translate(x, y, z).rotateY(rot);
  b.setUvScale(1.2); b.cylinder(0.16, h, 6, { taper: 0.72, cap: false });
  b.pop();
  b = M; b.setUvScale(1);
  for (let i = 0; i < arms; i++) {
    const ay = h - 0.5 - i * 0.85;
    b.push().translate(x, y + ay, z).rotateY(rot);
    b.box(2.4, 0.10, 0.10, { sub: 0.6 });
    for (const sx of [-1, 1]) {
      for (const o of [0.55, 1.0]) {
        b.push().translate(sx * o, 0.16, 0).box(0.07, 0.22, 0.07, { sub: 0.3 }).pop();
      }
    }
    b.pop();
  }
  if (transformer) {
    b.push().translate(x + 0.34, y + h - 2.1, z).rotateY(rot);
    b.cylinder(0.30, 0.85, 6, { cap: true }); b.pop();
  }
  if (occluders) occluders.addBox(x, y + h / 2, z, 0.4, h, 0.4);
  return { x, y: y + h - 0.5, z };
}

/** Catenary wire between two pole tops. Sags, because straight lines lie. */
export function powerLine(G, a, b2, { sag = 1.1, segs = 8, offsets = [[0, 0], [0.55, -0.1], [-0.55, -0.1]] } = {}) {
  const b = G.g('rustMetal');
  b.setColorHex(0x6a6660); b.setUvScale(1);
  for (const [ox, oy] of offsets) {
    const px = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const s = Math.sin(t * Math.PI) * sag;
      px.push([
        a.x + (b2.x - a.x) * t + ox * 0.6,
        a.y + (b2.y - a.y) * t - s + oy,
        a.z + (b2.z - a.z) * t + ox * 0.6,
      ]);
    }
    for (let i = 0; i < segs; i++) strand(b, px[i][0], px[i][1], px[i][2], px[i + 1][0], px[i + 1][1], px[i + 1][2]);
  }
  b.setColorHex(0xffffff);
}

// ---------------------------------------------------------------- bus stop
/** The pole sign you are left standing beside. */
export function busStop(G, { x = 0, y = 0, z = 0, rot = 0, occluders = null, bench = true } = {}) {
  const M = G.g('rustMetal'), S = G.g('signBusStop'), P = G.g('woodPlank'), C = G.g('concrete');
  let b = C; b.push().translate(x, y, z).setUvScale(1);
  b.translate(0, 0.06, 0).box(0.7, 0.12, 0.7, { sub: 0.6 }).pop();

  b = M; b.push().translate(x, y, z).rotateY(rot);
  b.setUvScale(1.1); b.setColorHex(0xa8a49c);
  b.cylinder(0.055, 2.35, 6, { cap: false });
  b.pop();

  b = S; b.push().translate(x, y + 2.05, z).rotateY(rot);
  b.wall(0.66, 0.66, { uvRect: [0, 0, 1, 1], sub: 1, doubleSided: true });
  b.pop();

  // timetable box
  b = M; b.push().translate(x, y + 1.35, z).rotateY(rot);
  b.setColorHex(0x8e8a82).box(0.42, 0.55, 0.05, { sub: 0.8, uvScale: 1 });
  b.setColorHex(0xffffff).pop();

  if (bench) {
    b = P; b.push().translate(x + 1.5, y, z).rotateY(rot); b.setUvScale(1.2);
    b.setColorHex(0xb4a894);
    b.translate(0, 0.44, 0).box(1.5, 0.08, 0.4, { sub: 1 });
    for (const sx of [-0.6, 0.6]) {
      b.push().translate(sx, -0.22, 0).box(0.09, 0.44, 0.34, { sub: 0.5 }).pop();
    }
    b.setColorHex(0xffffff).pop();
    if (occluders) occluders.addBox(x + 1.5, y + 0.3, z, 1.5, 0.6, 0.4);
  }
  if (occluders) occluders.addBox(x, y + 1.2, z, 0.2, 2.4, 0.2);
  return { x, y, z };
}

// ---------------------------------------------------------------- misc
export function guardrail(G, { x0, z0, x1, z1, y = 0, posts = 6 }) {
  const M = G.g('rustMetal');
  const b = M; b.setUvScale(1.2); b.setColorHex(0xa8a49c);
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    b.push().translate(x0 + (x1 - x0) * t, y + 0.35, z0 + (z1 - z0) * t)
      .box(0.09, 0.7, 0.09, { sub: 0.6 }).pop();
  }
  const len = Math.hypot(x1 - x0, z1 - z0);
  b.push().translate((x0 + x1) / 2, y + 0.62, (z0 + z1) / 2)
    .rotateY(Math.atan2(x1 - x0, z1 - z0))
    .box(0.06, 0.18, len, { sub: 0.5 }).pop();
  b.setColorHex(0xffffff);
}

/** Scatter tufts as crossed quads. Billboards rotate and betray the trick;
 *  crossed quads are what the era actually shipped. */
export function scatterTufts(G, {
  group = 'tuft', count = 400, area = [-40, 40, -40, 40], y = 0,
  scale = [0.6, 1.25], seed = 17, groundAt = null, reject = null, wind = 0.9,
  clump = 5, clumpRadius = 2.6,
} = {}) {
  const b = G.g(group);
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  b.setWind(wind);
  // Uniform scatter reads as polka dots. Real ground cover grows in
  // patches, so place clump centres and cluster around them.
  let cx = 0, cz = 0, inClump = 0;
  for (let i = 0; i < count; i++) {
    let x, z;
    if (inClump <= 0) {
      cx = area[0] + rnd() * (area[1] - area[0]);
      cz = area[2] + rnd() * (area[3] - area[2]);
      inClump = 1 + ((rnd() * clump) | 0);
      x = cx; z = cz;
    } else {
      const a = rnd() * Math.PI * 2;
      const r = Math.pow(rnd(), 0.6) * clumpRadius;
      x = cx + Math.cos(a) * r;
      z = cz + Math.sin(a) * r;
    }
    inClump--;
    if (x < area[0] || x > area[1] || z < area[2] || z > area[3]) continue;
    if (reject && reject(x, z)) continue;
    // lifted a touch: sitting exactly on the terrain plane makes the
    // cut-out base flicker against it
    const gy = (groundAt ? groundAt(x, z) : y) + 0.02;
    const sc = scale[0] + rnd() * (scale[1] - scale[0]);
    const tint = 0.72 + rnd() * 0.5;
    b.push().translate(x, gy, z).rotateY(rnd() * Math.PI);
    b.setColor(tint, tint, tint);
    for (let k = 0; k < 2; k++) {
      b.push().rotateY(k * Math.PI / 2);
      // anchored at the base: wind weight ramps from 0 at ground to 1 at tip
      quadWind(b, sc * 0.9, sc * 0.85);
      b.pop();
    }
    b.pop();
  }
  b.setColor(1, 1, 1); b.setWind(0);
}

/**
 * A vertical quad whose wind weight ramps up its height.
 *
 * Two details matter here. The UVs put v=0 at the base, matching the
 * flipped canvas so blades grow upward. And the normal points straight
 * UP rather than out of the quad: foliage lit by its own facing normal
 * catches almost no sky and turns into a black smear, so it borrows the
 * ground's normal instead. Standard vegetation trick, and the reason
 * grass in the reference photo reads as part of the field.
 */
function quadWind(b, w, h) {
  const hw = w / 2;
  const w0 = b.wind;
  b.setWind(0);
  const a = b.vert(-hw, 0, 0, 0, 1, 0, 0, 0);
  const c = b.vert(hw, 0, 0, 0, 1, 0, 1, 0);
  b.setWind(w0);
  const d = b.vert(hw, h, 0, 0, 1, 0, 1, 1);
  const e = b.vert(-hw, h, 0, 0, 1, 0, 0, 1);
  // single-sided winding; the material is DoubleSide so back faces are free
  b.tri(a, c, d); b.tri(a, d, e);
  b.setWind(w0);
}
