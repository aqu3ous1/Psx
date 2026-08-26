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
  x = 0, y = 0, z = 0, rot = 0, w = 13, d = 10, h = 4.0, occluders = null,
} = {}) {
  const P = G.g('plasterWhite'), F = G.g('storeFront'), GL = G.g('storeGlass');
  const S = G.g('signStore'), C = G.g('concrete'), M = G.g('rustMetal');
  const place = (b) => b.push().translate(x, y, z).rotateY(rot);

  // body
  let b = place(P); b.setUvScale(2.4);
  b.translate(0, h / 2, 0).box(w, h, d, { sub: 0.6, faces: { bottom: false } }).pop();

  // parapet + fascia band running the full front and one return
  b = place(F); b.setUvScale(3);
  b.translate(0, h + 0.42, 0).box(w + 0.30, 0.95, d + 0.30, { sub: 0.5, uvScale: 3 }).pop();
  b = place(C); b.setUvScale(2); b.setColorHex(0x9a968c);
  b.translate(0, h + 0.95, 0).box(w + 0.42, 0.16, d + 0.42, { sub: 0.4 });
  b.setColorHex(0xffffff).pop();

  // --- glass front (+Z) : this is the light source of the whole town ---
  const glassH = 2.55, glassY = 1.42;
  b = place(GL);
  b.translate(0, glassY, d / 2 + 0.04).wall(w - 1.4, glassH, { uvRect: [0, 0, 1, 1], sub: 2 }).pop();
  // return wall of glass on the -X side, so the corner glows
  b = place(GL);
  b.translate(-w / 2 - 0.04, glassY, 0.6).rotateY(-Math.PI / 2)
    .wall(d - 3.0, glassH, { uvRect: [0, 0, 1, 1], sub: 2 }).pop();

  // mullions
  b = place(M); b.setUvScale(1.4); b.setColorHex(0xb8b4aa);
  for (let i = -3; i <= 3; i++) {
    b.push().translate(i * ((w - 1.4) / 7), glassY, d / 2 + 0.09)
      .box(0.12, glassH, 0.06, { sub: 0.6 }).pop();
  }
  b.push().translate(0, glassY + glassH / 2, d / 2 + 0.09).box(w - 1.2, 0.16, 0.08, { sub: 0.5 }).pop();
  b.push().translate(0, glassY - glassH / 2, d / 2 + 0.09).box(w - 1.2, 0.20, 0.08, { sub: 0.5 }).pop();
  b.setColorHex(0xffffff).pop();

  // --- signage: front and return, as in the photograph ---
  b = place(S);
  b.translate(-w * 0.22, h + 0.45, d / 2 + 0.22).wall(4.4, 1.05, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
  b = place(S);
  b.translate(w * 0.26, h + 0.45, d / 2 + 0.22).wall(4.4, 1.05, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
  b = place(S);
  b.translate(-w / 2 - 0.22, h + 0.45, 0).rotateY(-Math.PI / 2)
    .wall(4.4, 1.05, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();

  // apron slab, roof plant, a stack of crates by the door
  b = place(C); b.setUvScale(2.5);
  b.translate(0, 0.05, d / 2 + 1.5).box(w + 1.5, 0.12, 3.4, { sub: 0.5 }).pop();
  b = place(M); b.setUvScale(1.5); b.setColorHex(0x8e8a80);
  b.translate(w * 0.25, h + 1.4, -1.5).box(1.5, 0.85, 1.1, { sub: 0.7 });
  b.setColorHex(0xffffff).pop();
  b = place(G.g('crate')); b.setUvScale(0.7);
  b.translate(w / 2 - 1.2, 0.36, d / 2 + 1.0).rotateY(0.3).box(0.7, 0.55, 0.5, { sub: 0.8 });
  b.translate(0, 0.55, 0).rotateY(0.4).box(0.66, 0.5, 0.48, { sub: 0.8 }).pop();

  if (occluders) {
    occluders.addBox(x, y + h / 2, z, w, h + 1.4, d);
  }
  return { x, y, z, w, d, h, doorX: x, doorZ: z + d / 2 };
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
