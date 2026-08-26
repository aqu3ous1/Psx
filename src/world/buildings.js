import * as THREE from 'three';
import { Builder } from '../engine/geo.js';

/*
  Buildings.
  ------------------------------------------------------------------
  The town from the reference photograph, broken into the five things
  actually in it: a lit convenience store, a row of dead shopfronts, a
  two-storey timber machiya, a concrete apartment block, and the poles
  and wires that stitch them together.

  Every one of these is a box with a roof and some carefully chosen
  detail on the silhouette. Detail on the SKYLINE is what sells a
  low-poly town; detail on a flat wall is wasted.
*/

// ------------------------------------------------------- convenience store
/**
 * The only genuinely bright thing in the game. Its glass front is an
 * emissive plane, so it lights the street without costing a real light.
 */
export function conbini(G, {
  x = 0, y = 0, z = 0, rot = 0, w = 13, d = 10, h = 4.0,
  occluders = null, colliders = null, interior = true,
} = {}) {
  const P = G.g('plasterWhite'), F = G.g('storeFront'), GL = G.g('glassPane');
  const S = G.g('signStore'), C = G.g('concrete'), M = G.g('rustMetal');
  const place = (b) => b.push().translate(x, y, z).rotateY(rot);

  const DOOR_W = 1.9;                 // sliding entrance, on the +Z face
  const DOOR_X = w / 2 - 2.6;         // offset to the right of the glass run
  const glassH = 2.55, glassY = 1.42;
  const WALL = 0.22;

  // ---------------------------------------------------------- shell
  // Built as four walls rather than a solid box, so the inside is a room.
  let b = place(P); b.setUvScale(2.4);
  b.translate(0, h / 2, 0);
  b.push().translate(0, 0, -d / 2).box(w, h, WALL, { sub: 0.6 }).pop();          // back
  b.push().translate(-w / 2, 0, 0).box(WALL, h, d, { sub: 0.6 }).pop();          // left
  b.push().translate(w / 2, 0, 0).box(WALL, h, d, { sub: 0.6 }).pop();           // right
  // front: solid only above the glass band
  b.push().translate(0, h / 2 - (h - glassY - glassH / 2) / 2, d / 2)
    .box(w, h - glassY - glassH / 2, WALL, { sub: 0.6 }).pop();
  b.pop();

  // ---------------------------------------------------------- glass front
  // Two runs of glazing with the sliding door between them.
  const runL = (w - 1.4) / 2 - DOOR_W / 2 + (DOOR_X - w / 2 + 2.6) * 0;
  const leftW = (DOOR_X - DOOR_W / 2) - (-(w - 1.4) / 2);
  const rightW = ((w - 1.4) / 2) - (DOOR_X + DOOR_W / 2);
  const glassRun = (cx2, ww) => {
    if (ww <= 0.05) return;
    b = place(GL);
    b.translate(cx2, glassY, d / 2 + 0.04).wall(ww, glassH, { uvRect: [0, 0, ww / 1.6, 1.6], sub: 2 }).pop();
  };
  glassRun(-(w - 1.4) / 2 + leftW / 2, leftW);
  glassRun(DOOR_W / 2 + DOOR_X + rightW / 2, rightW);
  // glazed return on the -X corner
  b = place(GL);
  b.translate(-w / 2 - 0.04, glassY, 0.6).rotateY(-Math.PI / 2)
    .wall(d - 3.0, glassH, { uvRect: [0, 0, (d - 3.0) / 1.6, 1.6], sub: 2 }).pop();

  // sliding door leaves, parked open
  b = place(M); b.setUvScale(1.2); b.setColorHex(0xb8b4aa);
  for (const sx of [-1, 1]) {
    b.push().translate(DOOR_X + sx * (DOOR_W / 2 + 0.06), 1.05, d / 2 + 0.05)
      .box(0.10, 2.1, 0.12, { sub: 0.8 }).pop();
  }
  b.push().translate(DOOR_X, 2.16, d / 2 + 0.05).box(DOOR_W + 0.3, 0.18, 0.14, { sub: 0.5 }).pop();
  b.setColorHex(0xffffff).pop();

  // mullions across the glazing only
  b = place(M); b.setUvScale(1.4); b.setColorHex(0xb8b4aa);
  for (let i = -3; i <= 3; i++) {
    const mx = i * ((w - 1.4) / 7);
    if (Math.abs(mx - DOOR_X) < DOOR_W / 2 + 0.2) continue;
    b.push().translate(mx, glassY, d / 2 + 0.09).box(0.12, glassH, 0.06, { sub: 0.6 }).pop();
  }
  b.setColorHex(0xffffff).pop();

  // ---------------------------------------------------------- parapet + signs
  b = place(F); b.setUvScale(3);
  b.translate(0, h + 0.42, 0).box(w + 0.30, 0.95, d + 0.30, { sub: 0.5, uvScale: 3 }).pop();
  b = place(C); b.setUvScale(2); b.setColorHex(0x9a968c);
  b.translate(0, h + 0.95, 0).box(w + 0.42, 0.16, d + 0.42, { sub: 0.4 });
  b.setColorHex(0xffffff).pop();
  for (const [sx, sz, r] of [[-w * 0.24, d / 2 + 0.22, 0], [w * 0.26, d / 2 + 0.22, 0]]) {
    b = place(S);
    b.translate(sx, h + 0.45, sz).rotateY(r).wall(4.4, 1.05, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
  }
  b = place(S);
  b.translate(-w / 2 - 0.22, h + 0.45, 0).rotateY(-Math.PI / 2)
    .wall(4.4, 1.05, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();

  // ---------------------------------------------------------- apron + kit
  b = place(C); b.setUvScale(2.5);
  b.translate(0, 0.05, d / 2 + 1.5).box(w + 1.5, 0.12, 3.4, { sub: 0.5 }).pop();
  b = place(M); b.setUvScale(1.5); b.setColorHex(0x8e8a80);
  b.translate(w * 0.25, h + 1.4, -1.5).box(1.5, 0.85, 1.1, { sub: 0.7 });
  b.setColorHex(0xffffff).pop();
  b = place(G.g('crate')); b.setUvScale(0.7);
  b.translate(-w / 2 + 1.2, 0.36, d / 2 + 1.0).rotateY(0.3).box(0.7, 0.55, 0.5, { sub: 0.8 });
  b.translate(0, 0.55, 0).rotateY(0.4).box(0.66, 0.5, 0.48, { sub: 0.8 }).pop();

  // ---------------------------------------------------------- inside
  if (interior) {
    const iw = w - WALL * 2, id = d - WALL * 2, ih = 3.1;
    b = place(G.g('storeFloor')); b.setUvScale(1.4);
    b.translate(0, 0.02, 0).ground(iw, id, { sub: 0.8, uvScale: 1.4 }).pop();
    b = place(G.g('storeCeiling')); b.setUvScale(2.0);
    b.translate(0, ih, 0).ground(iw, id, { sub: 0.6, uvScale: 2.0, down: true }).pop();
    // inward faces of the walls
    b = place(G.g('plasterWhite')); b.setUvScale(2.2);
    b.push().translate(0, ih / 2, -id / 2).wall(iw, ih, { sub: 0.7 }).pop();
    b.push().translate(-iw / 2, ih / 2, 0).rotateY(Math.PI / 2).wall(id, ih, { sub: 0.7 }).pop();
    b.push().translate(iw / 2, ih / 2, 0).rotateY(-Math.PI / 2).wall(id, ih, { sub: 0.7 }).pop();
    b.pop();
    // light fittings: a diffuser tray plus a genuinely emissive tube
    b = place(G.g('storeCeiling')); b.setUvScale(0.9); b.setColorHex(0xdedac8);
    for (let i = -1; i <= 1; i++) {
      b.push().translate(i * 3.6, ih - 0.05, 0).box(0.74, 0.10, id - 1.6, { sub: 0.5 }).pop();
    }
    b.setColorHex(0xffffff); b.pop();
    b = place(G.g('fluoroTube'));
    for (let i = -1; i <= 1; i++) {
      b.push().translate(i * 3.6, ih - 0.11, 0).box(0.56, 0.05, id - 1.7, { sub: 0.4 }).pop();
    }
    b.pop();

    // drinks coolers along the back wall - the brightest thing in town
    b = place(G.g('cooler'));
    for (let i = -2; i <= 2; i++) {
      b.push().translate(i * 2.0, 1.05, -id / 2 + 0.06)
        .wall(1.9, 2.0, { uvRect: [0, 0, 1, 1], sub: 1.2 }).pop();
    }
    b.pop();
    if (colliders) colliders.push(rotBox(x, z, rot, 0, -id / 2 + 0.35, iw, 0.7, y, 2.1));

    // two gondolas of shelving, running front to back
    const SH_W = 1.0, SH_H = 1.55, SH_L = id - 3.6;
    for (const sx of [-2.6, 1.1]) {
      b = place(G.g('shelfGoods')); b.setUvScale(1.1);
      b.push().translate(sx, SH_H / 2, -0.4)
        .box(SH_W, SH_H, SH_L, { sub: 0.9, faces: { bottom: false } }).pop();
      b.pop();
      b = place(G.g('rustMetal')); b.setUvScale(0.8); b.setColorHex(0x9a968c);
      b.push().translate(sx, SH_H + 0.04, -0.4).box(SH_W + 0.1, 0.08, SH_L, { sub: 0.5 }).pop();
      b.setColorHex(0xffffff).pop();
      if (colliders) colliders.push(rotBox(x, z, rot, sx, -0.4, SH_W, SH_L, y, SH_H));
    }

    // Counter on the far side of the entrance, not in front of it: put it
    // opposite the door and you walk straight into it on the way in.
    const CTX = -iw / 2 + 2.2, CTZ = id / 2 - 1.7;
    b = place(G.g('counterFront')); b.setUvScale(1.3);
    b.push().translate(CTX, 0.5, CTZ).box(2.8, 1.0, 0.8, { sub: 0.9 }).pop();
    b.pop();
    b = place(G.g('rustMetal')); b.setUvScale(0.8); b.setColorHex(0xa8a49a);
    b.push().translate(CTX, 1.03, CTZ).box(2.9, 0.07, 0.9, { sub: 0.5 }).pop();
    b.push().translate(CTX + 0.8, 1.22, CTZ).box(0.42, 0.32, 0.36, { sub: 0.6 }).pop();  // register
    b.push().translate(CTX - 0.9, 1.14, CTZ).box(0.26, 0.16, 0.3, { sub: 0.5 }).pop();   // card reader
    b.setColorHex(0xffffff).pop();
    if (colliders) colliders.push(rotBox(x, z, rot, CTX, CTZ, 2.9, 0.9, y, 1.05));

    // magazine rack along the window, between the counter and the door
    b = place(G.g('magazines')); b.setUvScale(1.2);
    b.push().translate(-0.2, 0.85, id / 2 - 0.42)
      .box(2.4, 1.5, 0.4, { sub: 0.9 }).pop();
    b.pop();
    if (colliders) colliders.push(rotBox(x, z, rot, -0.2, id / 2 - 0.42, 2.4, 0.4, y, 1.5));

    // --- colliders for the shell, leaving the doorway open ---
    if (colliders) {
      const t = WALL;
      colliders.push(rotBox(x, z, rot, 0, -d / 2, w, t, y, h));
      colliders.push(rotBox(x, z, rot, -w / 2, 0, t, d, y, h));
      colliders.push(rotBox(x, z, rot, w / 2, 0, t, d, y, h));
      // front wall in two runs either side of the sliding door
      const fl0 = -w / 2, fl1 = DOOR_X - DOOR_W / 2;
      const fr0 = DOOR_X + DOOR_W / 2, fr1 = w / 2;
      colliders.push(rotBox(x, z, rot, (fl0 + fl1) / 2, d / 2, fl1 - fl0, t, y, h));
      colliders.push(rotBox(x, z, rot, (fr0 + fr1) / 2, d / 2, fr1 - fr0, t, y, h));
    }
  } else if (colliders) {
    colliders.push(rotBox(x, z, rot, 0, 0, w, d, y, h));
  }

  if (occluders) {
    if (interior) {
      // Shadow-cast from the WALLS, not from a solid block. A solid block
      // seals the interior lights out of their own room and the shop goes
      // black inside while still glowing on the street.
      const wall = (lx, lz, lw, ld) => {
        const bb = rotBox(x, z, rot, lx, lz, lw, ld, y, h);
        occluders.addAABB(bb.x0, bb.y0, bb.z0, bb.x1, bb.y1, bb.z1);
      };
      wall(0, -d / 2, w, WALL);
      wall(-w / 2, 0, WALL, d);
      wall(w / 2, 0, WALL, d);
      const fl0 = -w / 2, fl1 = DOOR_X - DOOR_W / 2;
      const fr0 = DOOR_X + DOOR_W / 2, fr1 = w / 2;
      wall((fl0 + fl1) / 2, d / 2, fl1 - fl0, WALL);
      wall((fr0 + fr1) / 2, d / 2, fr1 - fr0, WALL);
      occluders.addBox(x, y + h + 0.3, z, w + 0.4, 0.6, d + 0.4);
    } else {
      occluders.addBox(x, y + h / 2, z, w, h + 1.4, d);
    }
  }
  return {
    x, y, z, w, d, h,
    doorX: x + Math.cos(rot) * DOOR_X + Math.sin(rot) * (d / 2),
    doorZ: z - Math.sin(rot) * DOOR_X + Math.cos(rot) * (d / 2),
    insideX: x + Math.cos(rot) * DOOR_X + Math.sin(rot) * (d / 2 - 2.2),
    insideZ: z - Math.sin(rot) * DOOR_X + Math.cos(rot) * (d / 2 - 2.2),
    doorLocalX: DOOR_X,
  };
}

/** World-space AABB for a box placed at a local offset under rotation. */
function rotBox(ox, oz, rot, lx, lz, lw, ld, y0, h) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const wx = ox + c * lx + s * lz;
  const wz = oz - s * lx + c * lz;
  const ex = Math.abs(c) * lw / 2 + Math.abs(s) * ld / 2;
  const ez = Math.abs(s) * lw / 2 + Math.abs(c) * ld / 2;
  return { x0: wx - ex, x1: wx + ex, z0: wz - ez, z1: wz + ez, y0, y1: y0 + h };
}

// ------------------------------------------------------- shophouse row
/**
 * A dead shopfront: shuttered ground floor, living quarters above,
 * tiled roof. `sign` picks the material for its board.
 */
export function shophouse(G, {
  x = 0, y = 0, z = 0, rot = 0, w = 8, d = 7, h1 = 3.0, h2 = 2.7,
  sign = 'signRamen', signW = 4.6, shutter = true, litUpstairs = false,
  noren = false, occluders = null, wall = 'woodDark',
} = {}) {
  const W = G.g(wall), K = G.g('kawara'), SH = G.g('shutter');
  const SG = G.g(sign), P = G.g('woodPlank'), C = G.g('concrete');
  const WD = G.g(litUpstairs ? 'windowLitWarm' : 'windowDark');
  const place = (b) => b.push().translate(x, y, z).rotateY(rot);
  const H = h1 + h2;

  let b = place(C); b.setUvScale(2); b.setColorHex(0x8e8a80);
  b.translate(0, 0.12, 0).box(w + 0.3, 0.24, d + 0.3, { sub: 0.4 });
  b.setColorHex(0xffffff).pop();

  b = place(W); b.setUvScale(2.2);
  b.translate(0, 0.24 + H / 2, 0).box(w, H, d, { sub: 0.6, faces: { bottom: false } }).pop();

  // ground floor: roller shutter or a dark recessed entrance
  if (shutter) {
    b = place(SH); b.setUvScale(2.0);
    b.translate(0, 0.24 + h1 * 0.48, d / 2 + 0.05).wall(w - 1.0, h1 * 0.86, { sub: 1.4 }).pop();
    b = place(P); b.setUvScale(1.2); b.setColorHex(0x4a3e2c);
    b.translate(0, 0.24 + h1 * 0.92, d / 2 + 0.10).box(w - 0.8, 0.22, 0.12, { sub: 0.5 });
    b.setColorHex(0xffffff).pop();
  } else {
    b = place(G.g('void'));
    b.translate(0, 0.24 + h1 * 0.45, d / 2 + 0.04).wall(w - 2.4, h1 * 0.8, { sub: 1 }).pop();
  }

  // upstairs windows
  const wy = 0.24 + h1 + h2 * 0.5;
  for (const sx of [-1, 1]) {
    b = place(WD);
    b.translate(sx * w * 0.24, wy, d / 2 + 0.04)
      .wall(w * 0.34, h2 * 0.55, { uvRect: [0, 0, 1, 1], sub: 1.4 }).pop();
  }
  // balcony rail on the upper floor - excellent silhouette value
  b = place(G.g('railing')); b.setUvScale(1);
  b.translate(0, 0.24 + h1 + 0.42, d / 2 + 0.26)
    .wall(w - 0.6, 0.82, { uvRect: [0, 0, (w - 0.6) / 1.1, 1], sub: 1 }).pop();

  // roof
  b = place(K); b.setUvScale(1.4);
  b.translate(0, 0.24 + H, 0).gable(w + 0.5, 1.25, d + 0.7, { overhang: 0.3, uvScale: 1.4 }).pop();

  // shop board over the entrance
  if (sign) {
    b = place(SG);
    b.translate(0, 0.24 + h1 + 0.05, d / 2 + 0.30)
      .wall(signW, 0.95, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
  }
  if (noren) {
    b = place(G.g('noren'));
    b.translate(0, 0.24 + h1 * 0.78, d / 2 + 0.16)
      .wall(2.3, 1.0, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
  }
  // aircon box on the flank, because every one of these has one
  b = place(G.g('acUnit')); b.setUvScale(0.9);
  b.translate(w / 2 + 0.28, 0.24 + h1 + 0.7, -1.2).box(0.5, 0.6, 0.85, { sub: 0.7 }).pop();

  if (occluders) occluders.addBox(x, y + 0.24 + H / 2, z, w, H + 1.2, d);
  return { x, y, z, w, d, h: H };
}

// ------------------------------------------------------- machiya
/** Two-storey timber townhouse with a deep tiled roof. */
export function machiya(G, {
  x = 0, y = 0, z = 0, rot = 0, w = 10, d = 9, occluders = null, lit = false,
} = {}) {
  const W = G.g('woodDark'), K = G.g('kawara'), P = G.g('woodPlank');
  const SJ = G.g(lit ? 'windowLitWarm' : 'windowShoji'), C = G.g('concrete');
  const place = (b) => b.push().translate(x, y, z).rotateY(rot);
  const h1 = 3.1, h2 = 2.5, H = h1 + h2;

  let b = place(C); b.setUvScale(2); b.setColorHex(0x8a8680);
  b.translate(0, 0.16, 0).box(w + 0.4, 0.32, d + 0.4, { sub: 0.4 });
  b.setColorHex(0xffffff).pop();

  b = place(W); b.setUvScale(2.0);
  b.translate(0, 0.32 + H / 2, 0).box(w, H, d, { sub: 0.6, faces: { bottom: false } }).pop();

  // lattice front (koushi) - a band of vertical slats on the ground floor
  b = place(P); b.setUvScale(0.8); b.setColorHex(0x3e3226);
  for (let i = 0; i < 16; i++) {
    b.push().translate(-w / 2 + 0.7 + i * ((w - 1.4) / 15), 0.32 + h1 * 0.5, d / 2 + 0.07)
      .box(0.07, h1 * 0.82, 0.07, { sub: 0.6 }).pop();
  }
  b.setColorHex(0xffffff).pop();

  // upper shoji band
  b = place(SJ);
  b.translate(0, 0.32 + h1 + h2 * 0.45, d / 2 + 0.05)
    .wall(w - 1.6, h2 * 0.62, { uvRect: [0, 0, 3, 1], sub: 2 }).pop();

  // eave between floors, then the main roof
  b = place(K); b.setUvScale(1.3);
  b.translate(0, 0.32 + h1 + 0.05, d / 2 + 0.4).rotateX(-0.32)
    .box(w + 0.8, 0.14, 1.3, { sub: 0.5, uvScale: 1.3 }).pop();
  b = place(K); b.setUvScale(1.4);
  b.translate(0, 0.32 + H, 0).gable(w + 0.6, 1.5, d + 1.0, { overhang: 0.45, uvScale: 1.4 }).pop();
  // ridge cap
  b = place(K); b.setUvScale(1.0); b.setColorHex(0xb0aca0);
  b.translate(0, 0.32 + H + 1.5, 0).box(w + 0.7, 0.22, 0.34, { sub: 0.4 });
  b.setColorHex(0xffffff).pop();

  if (occluders) occluders.addBox(x, y + 0.32 + H / 2, z, w, H + 1.6, d);
  return { x, y, z, w, d, h: H };
}

// ------------------------------------------------------- apartment block
/** Post-war concrete danchi. Balconies do all the work. */
export function apartmentBlock(G, {
  x = 0, y = 0, z = 0, rot = 0, w = 14, d = 10, floors = 3, floorH = 2.9,
  litRooms = [], occluders = null, stair = true,
} = {}) {
  const C = G.g('cinderblock'), CC = G.g('concrete'), R = G.g('railing');
  const WD = G.g('windowDark'), WL = G.g('windowLitWarm'), M = G.g('rustMetal');
  const place = (b) => b.push().translate(x, y, z).rotateY(rot);
  const H = floors * floorH;

  let b = place(C); b.setUvScale(2.6);
  b.translate(0, H / 2, 0).box(w, H, d, { sub: 0.5, faces: { bottom: false } }).pop();

  // roof slab + parapet
  b = place(CC); b.setUvScale(2.4); b.setColorHex(0x8e8a82);
  b.translate(0, H + 0.14, 0).box(w + 0.4, 0.28, d + 0.4, { sub: 0.4 });
  b.push().translate(0, 0.44, d / 2 + 0.1).box(w + 0.4, 0.6, 0.18, { sub: 0.4 }).pop();
  b.setColorHex(0xffffff).pop();

  const perFloor = 3;
  for (let f = 0; f < floors; f++) {
    const fy = f * floorH;
    // continuous balcony deck
    b = place(CC); b.setUvScale(2); b.setColorHex(0x8a8680);
    b.translate(0, fy + floorH - 0.5, d / 2 + 0.62).box(w - 0.6, 0.20, 1.3, { sub: 0.5 });
    b.setColorHex(0xffffff).pop();
    b = place(R); b.setUvScale(1);
    b.translate(0, fy + floorH - 0.06, d / 2 + 1.24)
      .wall(w - 0.6, 0.92, { uvRect: [0, 0, (w - 0.6) / 1.1, 1], sub: 1 }).pop();

    for (let i = 0; i < perFloor; i++) {
      const wx = (i - (perFloor - 1) / 2) * (w / perFloor);
      const isLit = litRooms.some(([lf, li]) => lf === f && li === i);
      b = place(isLit ? WL : WD);
      b.translate(wx, fy + floorH * 0.52, d / 2 + 0.04)
        .wall(w / perFloor - 1.1, floorH * 0.5, { uvRect: [0, 0, 1, 1], sub: 1.3 }).pop();
      // door slot beside each window
      b = place(G.g('woodPlank')); b.setUvScale(1.2); b.setColorHex(0x5a4e3c);
      b.translate(wx + (w / perFloor) * 0.32, fy + floorH * 0.42, d / 2 + 0.04)
        .box(0.85, 1.95, 0.08, { sub: 0.8 });
      b.setColorHex(0xffffff).pop();
    }
  }

  /*
    Flank detail. A concrete block with nothing on its sides reads as an
    untextured box no matter how good the material is - what sells it is
    the plumbing: downpipes, the vertical expansion joint, extract vents,
    and the aircon boxes on every floor.
  */
  {
    const M2 = G.g('rustMetal');
    for (const sx of [-1, 1]) {
      const px = sx * (w / 2 + 0.10);
      // downpipe running the full height, with brackets
      b = place(M2); b.setUvScale(1.2); b.setColorHex(0x8a867e);
      b.push().translate(px, H / 2, d / 2 - 1.1).cylinder(0.09, H, 6, { cap: false }).pop();
      for (let f = 0; f < floors; f++) {
        b.push().translate(px, f * floorH + 1.2, d / 2 - 1.1)
          .box(0.16, 0.07, 0.16, { sub: 0.3 }).pop();
      }
      // a shorter waste stack toward the back
      b.push().translate(px, H / 2, -d / 2 + 1.4).cylinder(0.07, H - 0.6, 6, { cap: false }).pop();
      b.setColorHex(0xffffff).pop();

      // extract vents, one per floor, staggered
      b = place(G.g('acUnit')); b.setUvScale(0.8);
      for (let f = 0; f < floors; f++) {
        b.push().translate(px + sx * 0.16, f * floorH + floorH * 0.62, (f % 2 ? 1 : -1) * 1.9)
          .box(0.34, 0.44, 0.62, { sub: 0.6 }).pop();
      }
      b.pop();

      // small obscure-glazed stair/bathroom windows
      b = place(G.g('windowDark'));
      for (let f = 0; f < floors; f++) {
        b.push().translate(px + sx * 0.02, f * floorH + floorH * 0.58, 0.2)
          .rotateY(sx > 0 ? -Math.PI / 2 : Math.PI / 2)
          .wall(0.75, 0.6, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
      }
      b.pop();
    }
    // vertical expansion joint down the middle of each flank
    b = place(G.g('concrete')); b.setUvScale(1.0); b.setColorHex(0x6a665e);
    for (const sx of [-1, 1]) {
      b.push().translate(sx * (w / 2 + 0.03), H / 2, -0.8)
        .box(0.06, H, 0.14, { sub: 0.5 }).pop();
    }
    // floor bands, which break the flank up horizontally
    b.setColorHex(0x8e8a82);
    for (let f = 1; f < floors; f++) {
      b.push().translate(0, f * floorH - 0.1, 0).box(w + 0.12, 0.16, d + 0.12, { sub: 0.4 }).pop();
    }
    b.setColorHex(0xffffff).pop();

    // rear: a run of vents and a fire escape ladder
    b = place(M2); b.setUvScale(0.9); b.setColorHex(0x7e7a72);
    b.push().translate(w * 0.28, H / 2, -d / 2 - 0.12);
    for (let i = 1; i < Math.floor(H / 0.34); i++) {
      b.push().translate(0, -H / 2 + i * 0.34, 0).box(0.5, 0.05, 0.05, { sub: 0.3 }).pop();
    }
    for (const sx2 of [-0.24, 0.24]) {
      b.push().translate(sx2, 0, 0).box(0.06, H, 0.06, { sub: 0.4 }).pop();
    }
    b.pop();
    b.setColorHex(0xffffff).pop();
  }

  // external stair tower on the -X end
  if (stair) {
    b = place(CC); b.setUvScale(2.2); b.setColorHex(0x807c74);
    b.translate(-w / 2 - 1.1, H / 2, d / 2 + 0.4).box(2.2, H, 2.6, { sub: 0.5 });
    b.setColorHex(0xffffff).pop();
    b = place(R); b.setUvScale(1);
    for (let f = 1; f <= floors; f++) {
      b.push().translate(-w / 2 - 1.1, f * floorH - 0.5, d / 2 + 1.72)
        .wall(2.1, 0.9, { uvRect: [0, 0, 2, 1], sub: 1 }).pop();
    }
    b.pop();
    if (occluders) occluders.addBox(x - w / 2 - 1.1, y + H / 2, z + d / 2 + 0.4, 2.2, H, 2.6);
  }

  if (occluders) occluders.addBox(x, y + H / 2, z, w, H + 0.6, d);
  return { x, y, z, w, d, h: H };
}

// ------------------------------------------------------- street furniture
export function vendingMachine(G, { x = 0, y = 0, z = 0, rot = 0, occluders = null } = {}) {
  const V = G.g('vending'), M = G.g('rustMetal');
  let b = M; b.push().translate(x, y, z).rotateY(rot);
  b.setUvScale(1.2); b.setColorHex(0x6e6a62);
  b.translate(0, 0.92, 0).box(1.15, 1.85, 0.78, { sub: 0.7, faces: { front: false } });
  b.setColorHex(0xffffff).pop();
  b = V; b.push().translate(x, y, z).rotateY(rot);
  b.translate(0, 0.92, 0.40).wall(1.10, 1.80, { uvRect: [0, 0, 1, 1], sub: 1.6 }).pop();
  if (occluders) occluders.addBox(x, y + 0.9, z, 1.2, 1.85, 0.8);
  return { x, y: y + 1.3, z };
}

/** Roadside jizo shrine. Small, old, and impossible to ignore. */
export function jizo(G, { x = 0, y = 0, z = 0, rot = 0, count = 3, occluders = null } = {}) {
  const S = G.g('stoneMossy'), P = G.g('woodPlank'), K = G.g('kawaraOld');
  let b = S; b.push().translate(x, y, z).rotateY(rot);
  b.setUvScale(1.2);
  b.translate(0, 0.16, 0).box(2.2, 0.32, 1.1, { sub: 0.6 });
  for (let i = 0; i < count; i++) {
    const sx = (i - (count - 1) / 2) * 0.62;
    b.push().translate(sx, 0.16, 0);
    b.cylinder(0.17, 0.52, 6, { taper: 0.85, cap: true });
    b.push().translate(0, 0.60, 0).box(0.26, 0.26, 0.24, { sub: 0.5 }).pop();
    b.pop();
  }
  b.pop();
  // little roof over them
  b = P; b.push().translate(x, y + 1.35, z).rotateY(rot);
  b.setUvScale(1); b.setColorHex(0x6a5a44);
  for (const sx of [-1, 1]) b.push().translate(sx * 1.0, -0.5, 0).box(0.10, 1.1, 0.10, { sub: 0.5 }).pop();
  b.setColorHex(0xffffff).pop();
  b = K; b.push().translate(x, y + 1.35, z).rotateY(rot);
  b.setUvScale(1).gable(2.4, 0.36, 1.4, { overhang: 0.15, uvScale: 1 }).pop();
  if (occluders) occluders.addBox(x, y + 0.5, z, 2.2, 1.0, 1.1);
  return { x, y, z };
}

/** Distant transmission pylon - pure silhouette, drawn as cut-out planes. */
export function transmissionPylon(G, { x = 0, y = 0, z = 0, h = 26, w = 7 } = {}) {
  const b = G.g('pylon');
  b.push().translate(x, y, z);
  for (let k = 0; k < 2; k++) {
    b.push().rotateY(k * Math.PI / 2);
    b.translate(0, h / 2, 0).wall(w, h, { uvRect: [0, 0, 1, 4], sub: 1 });
    b.pop();
  }
  // cross arms
  for (const [ay, aw] of [[h * 0.62, w * 1.5], [h * 0.78, w * 1.25], [h * 0.93, w * 0.9]]) {
    b.push().translate(0, ay, 0).wall(aw, 1.5, { uvRect: [0, 0, 2, 0.3], sub: 1 }).pop();
  }
  b.pop();
}
