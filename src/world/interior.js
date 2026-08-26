import * as THREE from 'three';
import { Builder } from '../engine/geo.js';

/*
  Interior construction.
  ------------------------------------------------------------------
  Rooms are built from the inside: floor, ceiling and four walls, with
  rectangular openings punched for doors and windows. The builder has
  no CSG, so an opening is handled by emitting the panels AROUND it -
  which is how you would model it by hand anyway, and keeps the
  triangle count honest.

  Every wall segment also emits a collider, so a room is airtight the
  moment it is built.
*/

/**
 * Emit a wall of `W` x `H` in the XY plane (facing +Z), minus openings.
 * Openings are {x, y, w, h} measured from the wall's CENTRE in both
 * axes. Callers author them floor-relative; room() converts.
 */
export function panelWall(b, W, H, openings = [], opts = {}) {
  const { sub = 1, uvScale = b.uvScale, uOff = 0 } = opts;
  const hw = W / 2;
  if (!openings.length) {
    b.wall(W, H, { sub, uvScale });
    return;
  }
  // sort and clamp
  const ops = openings
    .map(o => ({ x0: o.x - o.w / 2, x1: o.x + o.w / 2, y0: o.y - o.h / 2, y1: o.y + o.h / 2 }))
    .filter(o => o.x1 > -hw && o.x0 < hw)
    .sort((a, b2) => a.x0 - b2.x0);

  let cursor = -hw;
  for (const o of ops) {
    const x0 = Math.max(-hw, o.x0), x1 = Math.min(hw, o.x1);
    // full-height column to the left of this opening
    if (x0 > cursor + 1e-4) {
      panel(b, cursor, x0, -H / 2, H / 2, uvScale, sub, uOff);
    }
    // strip below and above the opening
    if (o.y0 > -H / 2 + 1e-4) panel(b, x0, x1, -H / 2, o.y0, uvScale, sub, uOff);
    if (o.y1 < H / 2 - 1e-4) panel(b, x0, x1, o.y1, H / 2, uvScale, sub, uOff);
    cursor = Math.max(cursor, x1);
  }
  if (cursor < hw - 1e-4) panel(b, cursor, hw, -H / 2, H / 2, uvScale, sub, uOff);
}

function panel(b, x0, x1, y0, y1, uvScale, sub, uOff) {
  const w = x1 - x0, h = y1 - y0;
  if (w <= 1e-4 || h <= 1e-4) return;
  const u0 = (x0 + uOff) / uvScale, u1 = (x1 + uOff) / uvScale;
  const v0 = y0 / uvScale, v1 = y1 / uvScale;
  b.quad([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], {
    subU: Math.max(1, Math.min(10, Math.round(w * sub))),
    subV: Math.max(1, Math.min(10, Math.round(h * sub))),
    uv0: [u0, v0], uv1: [u1, v1],
  });
}

/*
  Each entry places a wall on one side of the room and turns it to face
  INWARD. The builder adds a further PI to the rot, so `rot` here is the
  rotation that leaves the quad's +Z normal pointing at the room centre.
  Getting e/w the wrong way round makes both side walls back-facing and
  invisible - the room becomes a corridor with two holes in it.
*/
const SIDES = {
  s: { rot: 0, sign: [0, 1] },              // +Z wall, faces -Z
  n: { rot: Math.PI, sign: [0, -1] },       // -Z wall, faces +Z
  e: { rot: Math.PI / 2, sign: [1, 0] },    // +X wall, faces -X
  w: { rot: -Math.PI / 2, sign: [-1, 0] },  // -X wall, faces +X
};

/*
  Build a rectangular room.

  openings: { n:[{x,y,w,h}], s:[...], e:[...], w:[...] }

  An opening's `x` is its offset from the ROOM CENTRE measured in world
  space: along world X for the north/south walls, along world Z for the
  east/west walls. `y` is measured up from the floor.

  This matters more than it looks. Each wall is built by rotating a
  quad into place, and two of those rotations mirror the wall's local X
  against the world axis. Authoring in local space meant a doorway could
  be drawn on one side of a wall while its gap in the collision data sat
  on the other - you would see a door, walk into it, and find the way
  through a metre to the left. Fixing the convention once here removes a
  whole class of that bug.
*/
const WALL_SIGN = { n: 1, s: -1, e: 1, w: -1 };
export function room(G, {
  cx = 0, cz = 0, y0 = 0, w = 6, d = 6, h = 2.5,
  floor = 'woodFloor', wall = 'plasterOld', ceiling = 'ceilingBoard',
  openings = {}, colliders = null, walls = 'nsew', skipCeiling = false,
  skipFloor = false, uvFloor = 2.2, uvWall = 2.4, wallThickness = 0.16,
  tint = null, sub = 1,
} = {}) {
  if (!skipFloor) {
    const f = G.g(floor); f.setUvScale(uvFloor);
    if (tint) f.setColorHex(tint);
    f.push().translate(cx, y0 + 0.01, cz).ground(w, d, { sub: sub * 0.9, uvScale: uvFloor }).pop();
    f.setColorHex(0xffffff);
  }
  if (!skipCeiling) {
    const c = G.g(ceiling); c.setUvScale(uvFloor);
    c.push().translate(cx, y0 + h, cz).ground(w, d, { sub: sub * 0.7, uvScale: uvFloor, down: true }).pop();
  }

  const W = G.g(wall); W.setUvScale(uvWall);
  if (tint) W.setColorHex(tint);
  for (const side of walls) {
    const S = SIDES[side];
    if (!S) continue;
    const along = (side === 'n' || side === 's') ? w : d;
    const px = cx + S.sign[0] * (w / 2);
    const pz = cz + S.sign[1] * (d / 2);
    // Convert from the world-space authoring convention into the wall's
    // own local frame: floor-relative Y becomes centre-relative, and the
    // along-wall axis is flipped on the walls whose rotation mirrors it.
    const sgn = WALL_SIGN[side];
    const src = openings[side] || [];
    const ops = src.map(o => ({ ...o, x: o.x * sgn, y: o.y - h / 2 }));
    W.push().translate(px, y0 + h / 2, pz).rotateY(S.rot + Math.PI);
    panelWall(W, along, h, ops, { sub: sub * 1.1, uvScale: uvWall });
    W.pop();

    if (colliders) {
      const t = wallThickness;
      // Solid runs computed in the SAME world-space frame the openings
      // were authored in, so the gap is always where the hole is.
      const runs = solidRuns(along, src);
      for (const [a, bnd] of runs) {
        if (side === 'n' || side === 's') {
          colliders.push({ x0: cx + a, x1: cx + bnd, z0: pz - t, z1: pz + t, y0, y1: y0 + h });
        } else {
          colliders.push({ x0: px - t, x1: px + t, z0: cz + a, z1: cz + bnd, y0, y1: y0 + h });
        }
      }
    }
  }
  W.setColorHex(0xffffff);
  return { cx, cz, w, d, h, y0 };
}

/** Spans of a wall that are NOT an opening. */
function solidRuns(len, ops) {
  const hw = len / 2;
  const sorted = ops.map(o => [o.x - o.w / 2, o.x + o.w / 2]).sort((a, b) => a[0] - b[0]);
  const runs = [];
  let cur = -hw;
  for (const [a, b] of sorted) {
    if (a > cur) runs.push([cur, Math.min(a, hw)]);
    cur = Math.max(cur, b);
  }
  if (cur < hw) runs.push([cur, hw]);
  return runs.filter(([a, b]) => b - a > 0.02);
}

/**
 * Floor with a rectangular hole punched in it - stair wells, hatches.
 * Emitted as up to four strips around the opening.
 */
export function floorWithHole(G, {
  group = 'woodFloor', cx = 0, cz = 0, w = 6, d = 6, y = 0,
  hole = { x: 0, z: 0, w: 1.2, d: 1.2 }, uvScale = 2.2, down = false,
}) {
  const b = G.g(group); b.setUvScale(uvScale);
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  const hx0 = Math.max(x0, hole.x - hole.w / 2), hx1 = Math.min(x1, hole.x + hole.w / 2);
  const hz0 = Math.max(z0, hole.z - hole.d / 2), hz1 = Math.min(z1, hole.z + hole.d / 2);
  const strip = (a, bb, c, e) => {
    if (bb - a < 0.02 || e - c < 0.02) return;
    b.push().translate((a + bb) / 2, y, (c + e) / 2)
      .ground(bb - a, e - c, { sub: 0.9, uvScale, down }).pop();
  };
  strip(x0, x1, z0, hz0);      // south of hole
  strip(x0, x1, hz1, z1);      // north of hole
  strip(x0, hx0, hz0, hz1);    // west
  strip(hx1, x1, hz0, hz1);    // east
}

/** A door leaf standing in an opening. Sliding panels never swing. */
export function doorLeaf(G, {
  x, z, y = 0, rot = 0, w = 1.0, h = 1.95, group = 'fusuma', thickness = 0.06,
  colliders = null, open = false, slide = 0,
}) {
  const b = G.g(group);
  const off = open ? (slide || w * 0.95) : 0;
  b.push().translate(x, y + h / 2, z).rotateY(rot).translate(off, 0, 0);
  b.setUvScale(1.2);
  b.box(w, h, thickness, { sub: 1.4, uvScale: 1.2 });
  b.pop();
  if (colliders && !open) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const hx = Math.abs(c * w / 2) + Math.abs(s * thickness / 2);
    const hz = Math.abs(s * w / 2) + Math.abs(c * thickness / 2);
    colliders.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0: y, y1: y + h });
  }
}

/** Door frame trim - cheap, and it makes an opening look built. */
export function doorFrame(G, { x, z, y = 0, rot = 0, w = 1.1, h = 2.0, group = 'woodPlank', tint = 0x4e4030 }) {
  const b = G.g(group);
  b.push().translate(x, y, z).rotateY(rot);
  b.setUvScale(1); b.setColorHex(tint);
  b.push().translate(0, h + 0.05, 0).box(w + 0.2, 0.10, 0.20, { sub: 0.5 }).pop();
  for (const sx of [-1, 1]) {
    b.push().translate(sx * (w / 2 + 0.05), h / 2, 0).box(0.10, h, 0.20, { sub: 0.5 }).pop();
  }
  b.setColorHex(0xffffff);
  b.pop();
}

/** Straight run of stairs. Returns the landing position. */
export function stairs(G, {
  x, z, y = 0, rot = 0, steps = 10, rise = 0.19, run = 0.26, width = 1.0,
  group = 'woodPlank', colliders = null, tint = 0x7a6448,
}) {
  const b = G.g(group);
  b.push().translate(x, y, z).rotateY(rot);
  b.setUvScale(1.1); b.setColorHex(tint);
  for (let i = 0; i < steps; i++) {
    b.push().translate(0, i * rise + rise / 2, -i * run)
      .box(width, rise, run, { sub: 0.9 }).pop();
    // riser face
    b.push().translate(0, i * rise + rise / 2, -i * run + run / 2)
      .box(width, rise, 0.03, { sub: 0.6 }).pop();
  }
  b.setColorHex(0xffffff);
  b.pop();
  if (colliders) {
    // a ramp approximated by a few steps of collider, so you can walk it
    for (let i = 0; i < steps; i++) {
      const lx = 0, lz = -i * run;
      const wx = x + Math.cos(rot) * lx + Math.sin(rot) * lz;
      const wz = z - Math.sin(rot) * lx + Math.cos(rot) * lz;
      colliders.push({
        x0: wx - width / 2, x1: wx + width / 2,
        z0: wz - run / 2, z1: wz + run / 2,
        y0: y, y1: y + i * rise + rise, stair: true,
      });
    }
  }
  return {
    x: x + Math.sin(rot) * (-steps * run), z: z + Math.cos(rot) * (-steps * run),
    y: y + steps * rise,
  };
}

/** Height query for a staircase, used by the level's groundAt. */
export function stairHeight(x, z, s) {
  // s = {x, z, rot, steps, rise, run, width, y}
  const dx = x - s.x, dz = z - s.z;
  const lx = dx * Math.cos(-s.rot) + dz * Math.sin(-s.rot);
  const lz = -dx * Math.sin(-s.rot) + dz * Math.cos(-s.rot);
  if (Math.abs(lx) > s.width / 2 + 0.1) return null;
  const t = -lz / s.run;
  if (t < -0.5 || t > s.steps + 0.5) return null;
  return s.y + Math.max(0, Math.min(s.steps, Math.round(t))) * s.rise;
}
