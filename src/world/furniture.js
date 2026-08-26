import * as THREE from 'three';

/*
  Furniture.
  ------------------------------------------------------------------
  Small set pieces for the interiors. Each takes the GroupSet and a
  transform, and optionally appends its collider.

  Rule followed throughout: an object in a horror game earns its
  polygons by casting a readable silhouette in near-darkness. Anything
  that would only read under good light is not built.
*/

/**
 * Append a collider for a rotated box.
 *
 * The collision world is axis-aligned, so a piece placed at 90 degrees
 * needs its extents swapped. Ignoring the rotation is how a shelf
 * standing against a side wall ends up with an invisible box lying
 * across the doorway next to it.
 */
const col = (c, x, z, hx, hz, y0, h, rot = 0) => {
  if (!c) return;
  const ca = Math.abs(Math.cos(rot)), sa = Math.abs(Math.sin(rot));
  const ex = ca * hx + sa * hz;
  const ez = sa * hx + ca * hz;
  c.push({ x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, y0, y1: y0 + h });
};

export function lowTable(G, { x, z, y = 0, rot = 0, w = 1.2, d = 0.8, h = 0.34, colliders = null, group = 'woodPlank' }) {
  const b = G.g(group);
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(1.1); b.setColorHex(0x6a5638);
  b.translate(0, h, 0).box(w, 0.06, d, { sub: 1 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.push().translate(sx * (w / 2 - 0.10), -h / 2, sz * (d / 2 - 0.10))
      .box(0.07, h, 0.07, { sub: 0.5 }).pop();
  }
  b.setColorHex(0xffffff); b.pop();
  col(colliders, x, z, w / 2, d / 2, y, h + 0.06, rot);
}

export function tansu(G, { x, z, y = 0, rot = 0, w = 1.1, d = 0.5, h = 1.5, colliders = null, group = 'woodPlank' }) {
  const b = G.g(group);
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(1.3); b.setColorHex(0x54432e);
  b.translate(0, h / 2, 0).box(w, h, d, { sub: 0.9 });
  b.setColorHex(0x6a5840);
  const rows = 4;
  for (let i = 0; i < rows; i++) {
    const dy = -h / 2 + (i + 0.5) * (h / rows);
    b.push().translate(0, dy, d / 2 + 0.015).box(w - 0.12, h / rows - 0.06, 0.03, { sub: 0.6 }).pop();
    b.push().translate(0, dy, d / 2 + 0.035).box(0.14, 0.05, 0.02, { sub: 0.3 }).pop();
  }
  b.setColorHex(0xffffff); b.pop();
  col(colliders, x, z, w / 2, d / 2, y, h, rot);
}

export function shelfUnit(G, { x, z, y = 0, rot = 0, w = 1.2, d = 0.34, h = 1.8, shelves = 4, colliders = null }) {
  const b = G.g('woodPlank');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(1.2); b.setColorHex(0x5e4c34);
  for (const sx of [-1, 1]) {
    b.push().translate(sx * (w / 2 - 0.03), h / 2, 0).box(0.06, h, d, { sub: 0.7 }).pop();
  }
  for (let i = 0; i <= shelves; i++) {
    b.push().translate(0, (i / shelves) * h, 0).box(w, 0.05, d, { sub: 0.6 }).pop();
  }
  b.setColorHex(0xffffff); b.pop();
  col(colliders, x, z, w / 2, d / 2, y, h, rot);
}

/** Family altar. The most loaded object in a Japanese house. */
export function butsudan(G, { x, z, y = 0, rot = 0, colliders = null, lit = false }) {
  const b = G.g('woodPlank');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(1.0); b.setColorHex(0x38291c);
  b.translate(0, 0.9, 0).box(1.0, 1.8, 0.55, { sub: 1, faces: { front: false } });
  // open doors
  for (const sx of [-1, 1]) {
    b.push().translate(sx * 0.62, 0, 0.18).rotateY(sx * 0.9)
      .box(0.44, 1.7, 0.05, { sub: 0.8 }).pop();
  }
  b.setColorHex(0x2a1f14);
  b.push().translate(0, -0.5, 0.1).box(0.9, 0.1, 0.34, { sub: 0.6 }).pop();
  b.setColorHex(0xffffff); b.pop();
  // gilt interior and a photo
  const g = G.g(lit ? 'signTeishoku' : 'photoFrame');
  g.push().translate(x, y + 1.15, z).rotateY(rot).translate(0, 0, 0.20)
    .wall(0.42, 0.5, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
  col(colliders, x, z, 0.55, 0.3, y, 1.8, rot);
}

export function tv(G, { x, z, y = 0, rot = 0, on = false, colliders = null, w = 0.68 }) {
  const b = G.g('woodPlank');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(0.9); b.setColorHex(0x4a4038);
  b.translate(0, 0.30, 0).box(w, 0.58, 0.56, { sub: 1, faces: { front: false } });
  b.setColorHex(0xffffff); b.pop();
  const s = G.g(on ? 'tvStatic' : 'mirrorGlass');
  s.push().translate(x, y + 0.32, z).rotateY(rot).translate(0, 0, 0.285)
    .wall(w - 0.12, 0.42, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
  col(colliders, x, z, w / 2, 0.3, y, 0.6, rot);
}

export function futonSet(G, { x, z, y = 0, rot = 0, colliders = null, slept = true }) {
  const b = G.g('futon');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(1.4);
  b.translate(0, 0.06, 0).box(1.0, 0.12, 2.0, { sub: 1.2 });
  if (slept) {
    b.push().translate(0, 0.11, -0.25).box(0.95, 0.16, 1.2, { sub: 1 }).pop();
    b.push().translate(0, 0.13, 0.78).box(0.55, 0.14, 0.32, { sub: 0.8 }).pop();  // pillow
  }
  b.pop();
  col(colliders, x, z, 0.5, 1.0, y, 0.2, rot);
}

export function sink(G, { x, z, y = 0, rot = 0, colliders = null }) {
  const b = G.g('kitchenTile');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(1.0);
  b.translate(0, 0.42, 0).box(1.4, 0.84, 0.6, { sub: 1 });
  b.pop();
  const m = G.g('rustMetal');
  m.push().translate(x, y + 0.86, z).rotateY(rot); m.setUvScale(0.8); m.setColorHex(0x9c9890);
  m.box(1.4, 0.06, 0.6, { sub: 0.8 });
  m.push().translate(-0.25, -0.06, 0).box(0.5, 0.10, 0.42, { sub: 0.6 }).pop();
  m.push().translate(0.42, 0.16, -0.2).box(0.05, 0.28, 0.05, { sub: 0.4 }).pop();
  m.setColorHex(0xffffff); m.pop();
  col(colliders, x, z, 0.7, 0.32, y, 0.92, rot);
}

export function stove(G, { x, z, y = 0, rot = 0, colliders = null }) {
  const b = G.g('rustMetal');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(0.9); b.setColorHex(0x6e6a62);
  b.translate(0, 0.38, 0).box(0.9, 0.76, 0.55, { sub: 0.9 });
  b.setColorHex(0x383632);
  b.push().translate(-0.2, 0.40, 0).cylinder(0.13, 0.03, 8, { cap: true }).pop();
  b.push().translate(0.2, 0.40, 0).cylinder(0.13, 0.03, 8, { cap: true }).pop();
  b.setColorHex(0xffffff); b.pop();
  col(colliders, x, z, 0.45, 0.3, y, 0.8, rot);
}

export function bathtub(G, { x, z, y = 0, rot = 0, colliders = null }) {
  const b = G.g('kitchenTile');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(1.0);
  b.translate(0, 0.32, 0).box(1.5, 0.64, 0.9, { sub: 1, faces: { top: false } });
  // rim
  for (const [dx, dz, w2, d2] of [[0, -0.42, 1.5, 0.08], [0, 0.42, 1.5, 0.08], [-0.71, 0, 0.08, 0.9], [0.71, 0, 0.08, 0.9]]) {
    b.push().translate(dx, 0.32, dz).box(w2, 0.06, d2, { sub: 0.5 }).pop();
  }
  b.pop();
  // the water surface, which should not be there
  const w = G.g('mirrorGlass');
  w.push().translate(x, y + 0.48, z).rotateY(rot)
    .ground(1.34, 0.76, { sub: 0.8, uvScale: 1 }).pop();
  col(colliders, x, z, 0.78, 0.48, y, 0.7, rot);
}

export function ladder(G, { x, z, y = 0, rot = 0, h = 2.6, colliders = null }) {
  const b = G.g('woodPlank');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(0.9); b.setColorHex(0x7a6448);
  for (const sx of [-1, 1]) {
    b.push().translate(sx * 0.22, h / 2, 0).box(0.07, h, 0.05, { sub: 0.6 }).pop();
  }
  const rungs = Math.floor(h / 0.3);
  for (let i = 1; i < rungs; i++) {
    b.push().translate(0, i * 0.3, 0).box(0.44, 0.045, 0.045, { sub: 0.4 }).pop();
  }
  b.setColorHex(0xffffff); b.pop();
  col(colliders, x, z, 0.26, 0.09, y, h, rot);
}

export function cardboard(G, { x, z, y = 0, rot = 0, stack = 2, colliders = null, s = 0.5 }) {
  const b = G.g('crate');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(0.6);
  let yy = 0;
  for (let i = 0; i < stack; i++) {
    const sc = s * (1 - i * 0.08);
    b.push().translate((i % 2) * 0.06, yy + sc / 2, (i % 3) * 0.05).rotateY(i * 0.22)
      .box(sc * 1.3, sc, sc * 1.05, { sub: 0.8 }).pop();
    yy += sc;
  }
  b.pop();
  col(colliders, x, z, s * 0.7, s * 0.6, y, yy, rot);
}

/** Bare bulb on a flex - the only light in most of this house. */
export function bulb(G, { x, z, y = 2.4, drop = 0.5, on = true }) {
  const b = G.g('rustMetal');
  b.push().translate(x, y - drop, z); b.setUvScale(0.5); b.setColorHex(0x4a4640);
  b.cylinder(0.006, drop, 4, { cap: false });
  b.setColorHex(0xffffff); b.pop();
  const g = G.g(on ? 'windowLit' : 'mirrorGlass');
  g.push().translate(x, y - drop - 0.05, z);
  g.setUvScale(0.2);
  g.cylinder(0.05, 0.1, 6, { cap: true, uvRect: [0, 0, 1, 1] });
  g.pop();
}

/** Wall-mounted paper: notes, talismans, photographs. */
export function wallPaper(G, { x, z, y = 1.5, rot = 0, w = 0.3, h = 0.42, group = 'paperNote' }) {
  const b = G.g(group);
  b.push().translate(x, y, z).rotateY(rot)
    .wall(w, h, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
}

/** A dark stain on a surface. Cheap, and it does a great deal of work. */
export function stainDecal(G, { x, z, y = 0.02, rot = 0, size = 1.2, vertical = false, rotZ = 0 }) {
  const b = G.g('stainDark');
  b.push().translate(x, y, z).rotateY(rot);
  if (vertical) b.wall(size, size * 1.4, { uvRect: [0, 0, 1, 1], sub: 1 });
  else b.ground(size, size, { sub: 1, uvScale: size });
  b.pop();
}

export function mirror(G, { x, z, y = 1.5, rot = 0, w = 0.7, h = 1.1 }) {
  const f = G.g('woodPlank');
  f.push().translate(x, y, z).rotateY(rot); f.setUvScale(0.8); f.setColorHex(0x4a3c2a);
  f.box(w + 0.12, h + 0.12, 0.06, { sub: 0.8 });
  f.setColorHex(0xffffff); f.pop();
  const g = G.g('mirrorGlass');
  g.push().translate(x, y, z).rotateY(rot).translate(0, 0, 0.04)
    .wall(w, h, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
}

export function desk(G, { x, z, y = 0, rot = 0, colliders = null }) {
  const b = G.g('woodPlank');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(1.1); b.setColorHex(0x6e5a3e);
  b.translate(0, 0.72, 0).box(1.2, 0.05, 0.6, { sub: 1 });
  b.push().translate(-0.45, -0.36, 0).box(0.28, 0.68, 0.55, { sub: 0.8 }).pop();
  for (const sz of [-1, 1]) {
    b.push().translate(0.52, -0.36, sz * 0.24).box(0.06, 0.68, 0.06, { sub: 0.5 }).pop();
  }
  b.setColorHex(0xffffff); b.pop();
  col(colliders, x, z, 0.6, 0.3, y, 0.78, rot);
}

export function chair(G, { x, z, y = 0, rot = 0, colliders = null }) {
  const b = G.g('woodPlank');
  b.push().translate(x, y, z).rotateY(rot); b.setUvScale(0.9); b.setColorHex(0x604e36);
  b.translate(0, 0.44, 0).box(0.42, 0.05, 0.42, { sub: 0.8 });
  b.push().translate(0, 0.26, -0.19).box(0.42, 0.48, 0.05, { sub: 0.7 }).pop();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.push().translate(sx * 0.17, -0.22, sz * 0.17).box(0.05, 0.44, 0.05, { sub: 0.4 }).pop();
  }
  b.setColorHex(0xffffff); b.pop();
  col(colliders, x, z, 0.24, 0.24, y, 0.5, rot);
}
