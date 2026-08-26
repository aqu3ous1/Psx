import * as THREE from 'three';
import { Occluders, pointLight } from '../engine/light.js';
import { GroupSet } from './props.js';
import { assemble } from './assemble.js';
import { psxMaterial } from '../engine/material.js';
import { INTERIOR, FOG, NIGHT } from '../game/palette.js';

/*
  THE BUS
  ------------------------------------------------------------------
  The first thing the player sees. A rural service bus at the end of
  its run: fifteen empty seats, two flickering ceiling tubes, and a
  driver who does not turn around.

  Built along +Z, front of the vehicle at +Z. The player wakes in the
  rearmost seat, which is the furthest possible point from the door.
*/

// The aisle has to clear the player's 0.34 m radius with room to spare,
// or the whole opening scene is a wall you cannot walk through.
const LEN = 9.6, WID = 2.72, HGT = 2.18;
const SEAT_X = 0.86, SEAT_W = 0.86;

/** One double seat unit. */
function seat(G, { x, z, rot = 0, y = 0 }) {
  const S = G.g('busSeat'), M = G.g('rustMetal');
  let g = S; g.push().translate(x, y, z).rotateY(rot);
  g.setUvScale(0.7);
  g.translate(0, 0.46, 0).box(SEAT_W, 0.10, 0.80, { sub: 1 });          // cushion
  g.push().translate(0, 0.28, -0.36).box(SEAT_W, 0.60, 0.11, { sub: 1.2 }).pop();  // back
  g.pop();
  // a shallow squab lip and a divider, so a double seat reads as two
  g.push().translate(0, 0.06, 0.38).box(SEAT_W, 0.06, 0.06, { sub: 0.6 }).pop();
  g.push().translate(0, 0.20, -0.30).box(0.04, 0.44, 0.10, { sub: 0.5 }).pop();
  g.pop();

  g = M; g.push().translate(x, y, z).rotateY(rot);
  g.setUvScale(0.6); g.setColorHex(0x8a8880);
  for (const sx of [-SEAT_W * 0.4, SEAT_W * 0.4]) {
    g.push().translate(sx, 0.21, 0.16).box(0.06, 0.42, 0.06, { sub: 0.5 }).pop();
    g.push().translate(sx, 0.21, -0.28).box(0.06, 0.42, 0.06, { sub: 0.5 }).pop();
  }
  // grab bar on the seat back, and its two uprights
  g.push().translate(0, 0.64, -0.36).box(SEAT_W - 0.06, 0.05, 0.05, { sub: 0.4 }).pop();
  for (const sx of [-SEAT_W * 0.42, SEAT_W * 0.42]) {
    g.push().translate(sx, 0.50, -0.36).box(0.04, 0.28, 0.04, { sub: 0.4 }).pop();
  }
  // a coat hook on the aisle-side upright
  g.setColorHex(0x6e6a62);
  g.push().translate(SEAT_W * 0.42, 0.60, -0.30).box(0.03, 0.03, 0.08, { sub: 0.3 }).pop();
  g.setColorHex(0xffffff); g.pop();
}

export function buildBusInterior({ variant = 0, onProgress = null } = {}) {
  const G = new GroupSet();
  const occ = new Occluders(3);
  const colliders = [];
  const box = (cx, cz, hx, hz, y0 = 0, h = 3) =>
    colliders.push({ x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz, y0, y1: y0 + h });

  // ---------------------------------------------------------- shell
  {
    const f = G.g('busFloor'); f.setUvScale(1.2);
    f.push().translate(0, 0.02, 0).ground(WID, LEN, { sub: 1.2, uvScale: 1.2 }).pop();

    const w = G.g('busWall'); w.setUvScale(1.4);
    // side walls below the window line
    for (const sx of [-1, 1]) {
      w.push().translate(sx * WID / 2, 0.55, 0).rotateY(sx > 0 ? -Math.PI / 2 : Math.PI / 2)
        .wall(LEN, 1.1, { sub: 1.1 }).pop();
      // window pillars
      w.setColorHex(0x6e6a62);
      for (let i = -3; i <= 3; i++) {
        w.push().translate(sx * (WID / 2 - 0.03), 1.55, i * 1.35)
          .box(0.06, 0.92, 0.10, { sub: 0.6, uvScale: 1 }).pop();
      }
      w.setColorHex(0xffffff);
    }
    // rear wall and the bulkhead behind the driver
    w.push().translate(0, HGT / 2, -LEN / 2).wall(WID, HGT, { sub: 1 }).pop();

    const c = G.g('busCeiling'); c.setUvScale(1.6);
    c.push().translate(0, HGT, 0).ground(WID, LEN, { sub: 1, uvScale: 1.6, down: true }).pop();
  }

  // ---------------------------------------------------------- glass
  {
    const gl = G.g('busWindow'); gl.setUvScale(1.4);
    for (const sx of [-1, 1]) {
      gl.push().translate(sx * (WID / 2 - 0.02), 1.55, 0).rotateY(sx > 0 ? -Math.PI / 2 : Math.PI / 2)
        .wall(LEN - 0.2, 0.94, { sub: 1.4, uvRect: [0, 0, 7, 1] }).pop();
    }
    // rear window
    gl.push().translate(0, 1.5, -LEN / 2 + 0.03).rotateY(Math.PI)
      .wall(WID - 0.4, 0.85, { sub: 1, uvRect: [0, 0, 2, 1] }).pop();
  }

  // ---------------------------------------------------------- seating
  const rows = [-3.4, -2.5, -1.6, -0.7, 0.2, 1.1];
  for (const z of rows) {
    seat(G, { x: -SEAT_X, z, rot: 0 });
    seat(G, { x: SEAT_X, z, rot: 0 });
    box(-SEAT_X, z, 0.40, 0.42, 0, 0.9);
    box(SEAT_X, z, 0.40, 0.42, 0, 0.9);
  }
  // rear bench where the player wakes
  {
    const S = G.g('busSeat'); S.setUvScale(0.7);
    S.push().translate(0, 0.46, -LEN / 2 + 0.62).box(WID - 0.24, 0.10, 0.78, { sub: 1.4 });
    S.push().translate(0, 0.34, -0.36).box(WID - 0.24, 0.72, 0.11, { sub: 1.4 }).pop();
    S.pop();
    box(0, -LEN / 2 + 0.55, WID / 2, 0.37, 0, 0.9);
  }

  // ---------------------------------------------------------- front end
  {
    const M = G.g('rustMetal'), W = G.g('busWall'), V = G.g('void');
    // driver bulkhead, offset so the driver's shoulder is just visible
    W.push().translate(-0.55, HGT / 2, LEN / 2 - 1.5).wall(1.3, HGT, { sub: 1 }).pop();
    box(-0.55, LEN / 2 - 1.5, 0.7, 0.12, 0, HGT);

    // the driver: a slumped shape behind the partition, never detailed
    const D = G.g('woodPlank');
    D.setUvScale(1.4); D.setColorHex(0x1a1a20);
    D.push().translate(-0.62, 0.95, LEN / 2 - 1.0).box(0.62, 0.9, 0.5, { sub: 1 });
    D.push().translate(0, 0.62, 0.02).box(0.34, 0.34, 0.3, { sub: 1 }).pop();
    D.pop();
    D.setColorHex(0xffffff);
    // instrument glow spilling onto the bulkhead
    const DG = G.g('signTeishoku');
    DG.push().translate(-0.62, 1.15, LEN / 2 - 1.52)
      .wall(0.7, 0.16, { uvRect: [0, 0, 1, 0.3], sub: 1 }).pop();

    // fare box and windscreen glow
    M.setUvScale(0.8); M.setColorHex(0x8e8a80);
    M.push().translate(0.55, 0.5, LEN / 2 - 1.7).box(0.5, 1.0, 0.44, { sub: 0.8 }).pop();
    M.setColorHex(0xffffff);
    box(0.55, LEN / 2 - 1.7, 0.3, 0.28, 0, 1.0);

    // windscreen: pure black, the road ahead gives nothing away
    V.push().translate(0, 1.5, LEN / 2 - 0.02).wall(WID - 0.2, 1.3, { sub: 1 }).pop();
    box(0, LEN / 2 + 0.1, WID / 2, 0.2, 0, HGT);

    // destination sign, route board and the driver's mirror
    const SG = G.g('busSign');
    SG.push().translate(0, HGT - 0.22, LEN / 2 - 0.06).wall(1.5, 0.30, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
    const RT = G.g('busRoute');
    RT.push().translate(0.45, HGT - 0.55, LEN / 2 - 0.08)
      .wall(1.25, 0.34, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
    M.setUvScale(0.6); M.setColorHex(0x9a968e);
    M.push().translate(0.62, HGT - 0.30, LEN / 2 - 0.35).rotateY(0.5).rotateX(0.35)
      .box(0.34, 0.14, 0.03, { sub: 0.5 }).pop();
    // handrail and coin box detail
    M.push().translate(0.30, 1.05, LEN / 2 - 1.55).box(0.04, 1.1, 0.04, { sub: 0.5 }).pop();
    M.setColorHex(0x3a3833);
    M.push().translate(0.55, 1.02, LEN / 2 - 1.9).box(0.34, 0.10, 0.22, { sub: 0.5 }).pop();
    M.setColorHex(0xffffff);

    // the door, on the left at the front - where you have to go
    const DR = G.g('busWindow');
    DR.push().translate(-WID / 2 + 0.02, 1.05, LEN / 2 - 2.4).rotateY(Math.PI / 2)
      .wall(1.5, 1.9, { sub: 1.4, uvRect: [0, 0, 1.5, 1.5] }).pop();
    M.setUvScale(0.7); M.setColorHex(0xa8a49c);
    M.push().translate(-WID / 2 + 0.06, 1.05, LEN / 2 - 2.4)
      .box(0.05, 1.95, 0.06, { sub: 0.8 }).pop();
    M.setColorHex(0xffffff);
  }

  // ---------------------------------------------------------- fittings
  {
    const M = G.g('rustMetal'); M.setUvScale(0.9); M.setColorHex(0x9c9890);
    // ceiling grab rails, both sides
    for (const sx of [-1, 1]) {
      M.push().translate(sx * (WID / 2 - 0.36), HGT - 0.28, 0)
        .box(0.05, 0.05, LEN - 0.8, { sub: 0.3 }).pop();
      // hanging straps
      for (let i = -3; i <= 3; i++) {
        M.push().translate(sx * (WID / 2 - 0.36), HGT - 0.52, i * 1.2)
          .box(0.03, 0.42, 0.03, { sub: 0.3 })
          .translate(0, -0.26, 0).box(0.12, 0.12, 0.03, { sub: 0.3 }).pop();
      }
    }
    // vertical stanchions
    for (const [sx, sz] of [[-1, 2.4], [1, 2.4], [-1, -2.0], [1, -2.0]]) {
      M.push().translate(sx * (WID / 2 - 0.5), HGT / 2, sz)
        .box(0.05, HGT, 0.05, { sub: 0.5 }).pop();
    }
    M.setColorHex(0xffffff);
  }

  // ceiling light housings, vents and speaker grilles
  {
    const C = G.g('busCeiling'); C.setUvScale(1);
    for (const z of [-3.0, -0.4, 2.2]) {
      C.push().translate(0, HGT - 0.06, z).box(0.44, 0.10, 1.5, { sub: 0.6 }).pop();
    }
    C.setColorHex(0xb0ada2);
    for (const z of [-1.8, 1.0]) {
      C.push().translate(0, HGT - 0.05, z).box(0.30, 0.06, 0.30, { sub: 0.4 }).pop();
    }
    C.setColorHex(0xffffff);
    const M2 = G.g('rustMetal'); M2.setUvScale(0.6); M2.setColorHex(0x76736c);
    for (const sx of [-1, 1]) {
      for (const z of [-2.4, 1.6]) {
        M2.push().translate(sx * (WID / 2 - 0.18), HGT - 0.10, z)
          .box(0.12, 0.05, 0.22, { sub: 0.3 }).pop();
      }
    }
    M2.setColorHex(0xffffff);
  }

  // hanging advertisement cards strung above the windows
  {
    const A = G.g('busAd');
    A.setColorHex(0xb4ae9c);        // knocked back: white cards stole the frame
    for (const sx of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        A.push().translate(sx * (WID / 2 - 0.13), HGT - 0.30, i * 1.5)
          .rotateY(sx > 0 ? -Math.PI / 2 : Math.PI / 2)
          .wall(0.50, 0.28, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
      }
    }
    A.setColorHex(0xffffff); A.pop();
  }

  // stop-request buttons on every pillar - the most recognisable thing
  // in a Japanese bus, and they read even in the dark
  {
    const B = G.g('signRamen');            // deep red, already in the atlas
    const P2 = G.g('busWall'); P2.setUvScale(0.5); P2.setColorHex(0xd8d4c6);
    for (const sx of [-1, 1]) {
      for (let i = -3; i <= 2; i++) {
        const z = i * 1.35 + 0.2;
        P2.push().translate(sx * (WID / 2 - 0.06), 1.16, z)
          .box(0.03, 0.20, 0.15, { sub: 0.4 }).pop();
        B.push().translate(sx * (WID / 2 - 0.085), 1.16, z)
          .rotateY(sx > 0 ? -Math.PI / 2 : Math.PI / 2)
          .wall(0.09, 0.09, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
      }
    }
    P2.setColorHex(0xffffff); P2.pop(); B.pop();
  }

  // yellow non-slip nosing at the door well, and a step
  {
    const Y = G.g('signTabako'); Y.setUvScale(1);
    Y.push().translate(-WID / 2 + 0.45, 0.03, LEN / 2 - 2.4)
      .ground(0.85, 1.5, { sub: 0.5, uvScale: 1 }).pop();
    const F2 = G.g('busFloor'); F2.setUvScale(0.8); F2.setColorHex(0x8a8780);
    F2.push().translate(-WID / 2 + 0.30, -0.10, LEN / 2 - 2.4)
      .box(0.55, 0.20, 1.4, { sub: 0.6 }).pop();
    F2.setColorHex(0xffffff);
  }

  // fire extinguisher and a bin by the bulkhead
  {
    const R = G.g('signRamen');
    R.push().translate(WID / 2 - 0.22, 0.32, LEN / 2 - 2.9)
      .cylinder(0.075, 0.34, 6, { cap: true, uvRect: [0, 0, 1, 1] }).pop();
    const M3 = G.g('rustMetal'); M3.setUvScale(0.6); M3.setColorHex(0x5e5b54);
    M3.push().translate(WID / 2 - 0.24, 0.18, LEN / 2 - 3.5)
      .cylinder(0.13, 0.36, 6, { cap: false }).pop();
    M3.setColorHex(0xffffff);
  }

  // ---------------------------------------------------------- lighting
  const lights = [
    pointLight(0, HGT - 0.18, -3.0, 0xe4e0c8, 4.6, 1.05, { wrap: 0.6, shadow: false }),
    pointLight(0, HGT - 0.18, -0.4, 0xe4e0c8, 4.6, 1.05, { wrap: 0.6, shadow: false }),
    pointLight(0, HGT - 0.18, 2.2, 0xe4e0c8, 4.4, 0.85, { wrap: 0.6, shadow: false }),
    pointLight(0.4, 1.2, LEN / 2 - 1.6, 0x8ea0c0, 2.6, 0.4, { wrap: 0.7, shadow: false }),
  ];

  occ.prepare();
  const group = assemble(G, {
    sky: 0x2a2a30, bounce: 0x14141a, lights, occluders: occ,
    ao: { occluders: occ, radius: 1.6, strength: 0.42 }, onProgress,
  });

  // the shell keeps you inside
  colliders.push(
    { x0: -WID / 2 - 0.4, x1: -WID / 2 + 0.02, z0: -LEN, z1: LEN, y0: 0, y1: HGT },
    { x0: WID / 2 - 0.02, x1: WID / 2 + 0.4, z0: -LEN, z1: LEN, y0: 0, y1: HGT },
    { x0: -WID, x1: WID, z0: -LEN / 2 - 0.4, z1: -LEN / 2 + 0.02, y0: 0, y1: HGT },
  );

  return {
    group, occluders: occ, lights, colliders,
    groundAt: () => 0,
    surfaceAt: () => 'metal',
    fog: { color: 0x111016, density: FOG.bus },
    bounds: { x0: -WID / 2 + 0.3, x1: WID / 2 - 0.3, z0: -LEN / 2 + 0.4, z1: LEN / 2 - 1.9 },
    // yaw PI faces the front of the bus - you wake looking down the aisle
    spawn: { x: 0, z: -LEN / 2 + 1.25, yaw: Math.PI },
    doorPos: { x: -WID / 2 + 0.3, z: LEN / 2 - 2.4 },
    dims: { LEN, WID, HGT },
  };
}

/* ---------------------------------------------------------------- exterior
   Added into another level's GroupSet so the bus can physically pull
   away from the stop, which is the beat that strands the player.        */
export function busExterior(G, { x = 0, y = 0, z = 0, rot = 0, occluders = null } = {}) {
  const B = G.g('plasterWhite'), W = G.g('busWindow'), M = G.g('rustMetal');
  const S = G.g('busSign'), T = G.g('void'), R = G.g('signRamen');
  const L = 10.2, Wd = 2.5, H = 3.0;
  const FLOOR = 0.42;
  const place = (b) => b.push().translate(x, y, z).rotateY(rot);

  // ---------------------------------------------------------- body
  let b = place(B); b.setUvScale(2.4); b.setColorHex(0xd8d4c4);
  b.translate(0, H / 2 + FLOOR, 0).box(Wd, H, L, { sub: 0.6, faces: { bottom: false } });
  b.setColorHex(0xffffff).pop();

  // skirt below the window line, slightly inset, and the wheel arches
  b = place(B); b.setUvScale(2.0); b.setColorHex(0xc0bcae);
  b.translate(0, FLOOR + 0.42, 0).box(Wd + 0.04, 0.84, L - 0.1, { sub: 0.5 });
  b.setColorHex(0xffffff).pop();
  b = place(T);
  for (const sz of [3.1, -2.9]) {
    for (const sx of [-1, 1]) {
      b.push().translate(sx * (Wd / 2 - 0.02), FLOOR + 0.30, sz)
        .rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2)
        .box(1.5, 0.62, 0.10, { sub: 0.6 }).pop();
    }
  }
  b.pop();

  // livery stripes: one heavy, one hairline above it
  b = place(M); b.setUvScale(1.6); b.setColorHex(0x4a7a6a);
  b.translate(0, FLOOR + 0.95, 0).box(Wd + 0.06, 0.26, L + 0.02, { sub: 0.4 });
  b.setColorHex(0xc8a24a);
  b.push().translate(0, 0.22, 0).box(Wd + 0.06, 0.05, L + 0.02, { sub: 0.3 }).pop();
  b.setColorHex(0xffffff).pop();

  // ---------------------------------------------------------- glazing
  b = place(W); b.setUvScale(1.6);
  for (const sx of [-1, 1]) {
    b.push().translate(sx * (Wd / 2 + 0.02), FLOOR + 1.95, -0.6)
      .rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2)
      .wall(L - 1.6, 1.05, { sub: 1.2, uvRect: [0, 0, 8, 1] }).pop();
  }
  b.push().translate(0, FLOOR + 1.95, L / 2 + 0.03).wall(Wd - 0.3, 1.25, { sub: 1, uvRect: [0, 0, 2, 1] }).pop();
  b.push().translate(0, FLOOR + 1.9, -L / 2 - 0.03).rotateY(Math.PI)
    .wall(Wd - 0.3, 0.95, { sub: 1, uvRect: [0, 0, 2, 1] }).pop();
  b.pop();

  // window pillars, so the glass band is not one long slot
  b = place(M); b.setUvScale(1.0); b.setColorHex(0xcac6b8);
  for (const sx of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      b.push().translate(sx * (Wd / 2 + 0.03), FLOOR + 1.95, i * 1.25 - 0.6)
        .box(0.06, 1.1, 0.10, { sub: 0.5 }).pop();
    }
  }
  // and the frames top and bottom
  for (const sx of [-1, 1]) {
    b.push().translate(sx * (Wd / 2 + 0.03), FLOOR + 2.50, -0.6).box(0.06, 0.09, L - 1.5, { sub: 0.4 }).pop();
    b.push().translate(sx * (Wd / 2 + 0.03), FLOOR + 1.40, -0.6).box(0.06, 0.09, L - 1.5, { sub: 0.4 }).pop();
  }
  b.setColorHex(0xffffff).pop();

  // ---------------------------------------------------------- front
  b = place(S);
  b.translate(0, FLOOR + 2.72, L / 2 + 0.05).wall(1.5, 0.32, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
  // route number plate beside it
  b = place(G.g('busRoute'));
  b.translate(-0.85, FLOOR + 2.72, L / 2 + 0.05).wall(0.5, 0.3, { uvRect: [0.6, 0, 1, 1], sub: 1 }).pop();

  b = place(M); b.setUvScale(0.8);
  // bumpers
  b.setColorHex(0x8e8a82);
  b.push().translate(0, FLOOR - 0.06, L / 2 + 0.06).box(Wd + 0.06, 0.24, 0.16, { sub: 0.4 }).pop();
  b.push().translate(0, FLOOR - 0.06, -L / 2 - 0.06).box(Wd + 0.06, 0.24, 0.16, { sub: 0.4 }).pop();
  // headlights
  b.setColorHex(0xf0e8c8);
  for (const sx of [-1, 1]) {
    b.push().translate(sx * (Wd / 2 - 0.34), FLOOR + 0.42, L / 2 + 0.06)
      .box(0.42, 0.24, 0.10, { sub: 0.4 }).pop();
  }
  // indicators
  b.setColorHex(0xd8912e);
  for (const sx of [-1, 1]) {
    b.push().translate(sx * (Wd / 2 - 0.06), FLOOR + 0.42, L / 2 + 0.04)
      .box(0.16, 0.18, 0.08, { sub: 0.3 }).pop();
  }
  // wing mirrors on stalks
  b.setColorHex(0x6e6a62);
  for (const sx of [-1, 1]) {
    b.push().translate(sx * (Wd / 2 + 0.16), FLOOR + 2.40, L / 2 - 0.25)
      .box(0.30, 0.05, 0.05, { sub: 0.3 }).pop();
    b.push().translate(sx * (Wd / 2 + 0.30), FLOOR + 2.24, L / 2 - 0.25)
      .box(0.06, 0.34, 0.16, { sub: 0.4 }).pop();
  }
  // roof vents and exhaust
  b.setColorHex(0xa8a49a);
  for (const sz of [2.2, -1.6]) {
    b.push().translate(0, FLOOR + H + 0.06, sz).box(0.7, 0.14, 0.7, { sub: 0.4 }).pop();
  }
  b.setColorHex(0x3e3c38);
  b.push().translate(Wd / 2 - 0.4, FLOOR - 0.12, -L / 2 - 0.10).cylinder(0.05, 0.16, 6, { cap: true }).pop();
  b.setColorHex(0xffffff).pop();

  // folding entrance door on the left, glazed
  b = place(W); b.setUvScale(1.2);
  b.translate(-Wd / 2 - 0.02, FLOOR + 1.05, L / 2 - 2.4).rotateY(-Math.PI / 2)
    .wall(1.5, 1.9, { sub: 1.2, uvRect: [0, 0, 1.5, 1.6] }).pop();
  b = place(M); b.setUvScale(0.8); b.setColorHex(0xcac6b8);
  b.translate(-Wd / 2 - 0.04, FLOOR + 1.05, L / 2 - 2.4);
  b.push().box(0.05, 2.0, 0.06, { sub: 0.5 }).pop();
  for (const dz of [-0.75, 0.75]) {
    b.push().translate(0, 0, dz).box(0.05, 2.0, 0.06, { sub: 0.5 }).pop();
  }
  b.setColorHex(0xffffff).pop();

  // ---------------------------------------------------------- wheels
  b = place(T);
  for (const [sx, sz] of [[-1, 3.1], [1, 3.1], [-1, -2.9], [1, -2.9]]) {
    b.push().translate(sx * (Wd / 2 - 0.06), 0.44, sz).rotateZ(Math.PI / 2)
      .cylinder(0.44, 0.26, 8, { cap: true }).pop();
  }
  b.pop();
  b = place(M); b.setUvScale(0.5); b.setColorHex(0x8a8880);
  for (const [sx, sz] of [[-1, 3.1], [1, 3.1], [-1, -2.9], [1, -2.9]]) {
    b.push().translate(sx * (Wd / 2 + 0.02), 0.44, sz).rotateZ(Math.PI / 2)
      .cylinder(0.17, 0.06, 8, { cap: true }).pop();
  }
  b.setColorHex(0xffffff).pop();

  // tail lights
  b = place(R);
  for (const sx of [-1, 1]) {
    b.push().translate(sx * (Wd / 2 - 0.35), FLOOR + 1.05, -L / 2 - 0.04).rotateY(Math.PI)
      .wall(0.34, 0.20, { uvRect: [0, 0, 1, 1], sub: 1 }).pop();
  }
  b.pop();

  if (occluders) occluders.addBox(x, y + H / 2 + FLOOR, z, Wd, H, L);
  return { x, y, z, L, Wd, H };
}
