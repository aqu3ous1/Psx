import * as THREE from 'three';
import { Occluders, pointLight, spotLight } from '../engine/light.js';
import { GroupSet } from './props.js';
import { assemble } from './assemble.js';
import { room, doorLeaf, doorFrame, stairs, floorWithHole, stairHeight } from './interior.js';
import {
  lowTable, tansu, shelfUnit, butsudan, tv, futonSet, sink, stove, bathtub,
  ladder, cardboard, bulb, wallPaper, stainDecal, mirror, chair, desk,
} from './furniture.js';
import { INTERIOR, FOG } from '../game/palette.js';

/*
  INSIDE THE HOUSE
  ------------------------------------------------------------------
  The interior is larger than the exterior. Considerably larger. This
  is not a modelling error - it is the point, and the corridor is the
  first place the player can measure it: it runs thirteen metres in a
  building that is ten metres deep.

  Nothing in here moves on its own. The horror is architectural: rooms
  that should not fit, a light in the front room that is visible only
  from outside, and a cellar that is the real size of the house.
*/

export const HOUSE = {
  hall:    { cx: 0,    cz: 0,    w: 2.6,  d: 13,  h: 2.42 },
  genkan:  { cx: 0,    cz: 8.4,  w: 4.2,  d: 3.8, h: 2.42 },
  front:   { cx: 5.3,  cz: 2.5,  w: 8.2,  d: 7,   h: 2.55 },
  kitchen: { cx: -5.3, cz: 2.5,  w: 8.2,  d: 7,   h: 2.62 },
  butsuma: { cx: 4.8,  cz: -3.5, w: 7.2,  d: 5,   h: 2.42 },
  bath:    { cx: -3.8, cz: -3.5, w: 5.2,  d: 5,   h: 2.35 },
  back:    { cx: 0,    cz: -8.6, w: 7.2,  d: 4.2, h: 2.42 },
  cellar:  { cx: 0,    cz: -9.5, w: 11,   d: 9,   h: 2.62, y: -3.42 },
  hatch:   { x: 2.3,   z: -9.1,  w: 1.5,  d: 3.2 },   // meets back room's north wall
  entry:   { x: 0,     z: 10.2 },
};

export function buildHouse({
  variant = 0, onProgress = null, lightsOn = false, cellarOpen = false,
} = {}) {
  const G = new GroupSet();
  const occ = new Occluders(3);
  const colliders = [];
  const H = HOUSE;
  const interact = [];

  // ---------------------------------------------------------- shell
  room(G, {
    ...H.genkan, floor: 'earthFloor', wall: 'plasterOld', ceiling: 'ceilingBoard',
    uvFloor: 1.8, uvWall: 2.2, colliders,
    openings: {
      s: [{ x: 0, y: 1.05, w: 1.35, h: 2.05 }],
      n: [{ x: 0, y: 1.05, w: 1.4, h: 2.1 }],
    },
  });
  // step up from the earth floor into the house proper
  {
    const b = G.g('woodPlank'); b.setUvScale(1.2); b.setColorHex(0x6a5438);
    b.push().translate(0, 0.09, H.genkan.cz - H.genkan.d / 2 + 0.35)
      .box(H.genkan.w - 0.4, 0.18, 0.7, { sub: 0.8 }).pop();
    b.setColorHex(0xffffff);
  }

  /*
    Doorway alignment.
    ------------------------------------------------------------------
    An opening's local X maps to world Z on the e/w walls, and the sign
    of that mapping differs between the two sides. Getting it wrong
    leaves the corridor's doorway and the room's doorway offset from
    each other by five metres, with the result that the rooms simply
    cannot be entered - which is invisible until you try to walk in.

    Corridor doorways sit at world z = +2.5 (front room / kitchen) and
    z = -3.5 (altar room / bathroom), and every adjoining room opens at
    local x = 0 to meet them.
  */
  room(G, {
    ...H.hall, floor: 'woodFloor', wall: 'wallpaper', ceiling: 'ceilingBoard',
    uvFloor: 1.9, uvWall: 2.1, colliders,
    openings: {
      s: [{ x: 0, y: 1.05, w: 1.4, h: 2.1 }],
      n: [{ x: 0, y: 1.05, w: 1.3, h: 2.05 }],
      e: [{ x: 2.5, y: 1.05, w: 1.7, h: 2.1 }, { x: -3.5, y: 1.05, w: 1.6, h: 2.1 }],
      w: [{ x: -2.5, y: 1.05, w: 1.7, h: 2.1 }, { x: 3.5, y: 1.05, w: 1.1, h: 2.05 }],
    },
  });

  room(G, {
    ...H.front, floor: 'tatami', wall: 'plasterOld', ceiling: 'ceilingBoard',
    uvFloor: 1.82, uvWall: 2.3, colliders,
    openings: {
      w: [{ x: 0, y: 1.05, w: 1.7, h: 2.1 }],
      s: [{ x: -3.3, y: 1.45, w: 1.9, h: 1.45 },
          { x: 0, y: 1.45, w: 1.9, h: 1.45 },
          { x: 3.3, y: 1.45, w: 1.9, h: 1.45 }],
    },
  });
  // the three windows, seen from the wrong side
  {
    const g = G.g('windowShoji');
    for (const wx of [-3.3, 0, 3.3]) {
      g.push().translate(H.front.cx + wx, 1.45, H.front.cz + H.front.d / 2 - 0.03)
        .rotateY(Math.PI).wall(1.9, 1.45, { uvRect: [0, 0, 1.4, 1 ], sub: 1.6 }).pop();
    }
  }

  room(G, {
    ...H.kitchen, floor: 'earthFloor', wall: 'plasterOld', ceiling: 'ceilingBoard',
    uvFloor: 2.0, uvWall: 2.3, colliders,
    openings: {
      e: [{ x: 0, y: 1.05, w: 1.7, h: 2.1 }],
      n: [{ x: -1.4, y: 1.4, w: 1.0, h: 1.0 }],
    },
  });
  room(G, {
    ...H.butsuma, floor: 'tatami', wall: 'plasterOld', ceiling: 'ceilingBoard',
    uvFloor: 1.82, uvWall: 2.3, colliders,
    openings: { w: [{ x: 0, y: 1.05, w: 1.6, h: 2.1 }] },
  });
  room(G, {
    ...H.bath, floor: 'kitchenTile', wall: 'kitchenTile', ceiling: 'ceilingBoard',
    uvFloor: 1.2, uvWall: 1.3, colliders,
    openings: { e: [{ x: 0, y: 1.05, w: 1.1, h: 2.05 }] },
  });

  // back room: floor is punched for the cellar stair
  room(G, {
    ...H.back, floor: 'woodFloor', wall: 'plasterOld', ceiling: 'ceilingBoard',
    uvFloor: 1.9, uvWall: 2.2, colliders, skipFloor: true,
    openings: { s: [{ x: 0, y: 1.05, w: 1.3, h: 2.05 }] },
  });
  floorWithHole(G, {
    group: 'woodFloor', cx: H.back.cx, cz: H.back.cz, w: H.back.w, d: H.back.d,
    y: 0.01, hole: H.hatch, uvScale: 1.9,
  });

  // ---------------------------------------------------------- cellar
  room(G, {
    cx: H.cellar.cx, cz: H.cellar.cz, w: H.cellar.w, d: H.cellar.d,
    h: H.cellar.h, y0: H.cellar.y,
    floor: 'earthFloor', wall: 'concreteDamp', ceiling: 'concreteDamp',
    uvFloor: 2.0, uvWall: 2.0, colliders, skipCeiling: true,
  });
  // cellar ceiling, punched for the stair
  floorWithHole(G, {
    group: 'concreteDamp', cx: H.cellar.cx, cz: H.cellar.cz,
    w: H.cellar.w, d: H.cellar.d, y: H.cellar.y + H.cellar.h,
    hole: H.hatch, uvScale: 2.0, down: true,
  });

  /*
    The stair is anchored at its BOTTOM, in the cellar, and climbs south
    (+Z, hence rot = PI) to meet the floor opening. Two constraints fix
    its geometry:

      - the top must land exactly at the hatch's south edge, so stepping
        into the hole starts you on the first tread rather than dropping
        three metres;
      - by the time the descent reaches the back room's north wall, the
        player's HEAD must be below y=0, or that wall's collider stops
        them halfway down. Nineteen treads at 0.18 puts them 1.98 m down
        by then, with 0.28 m to spare.
  */
  const STEPS = 19, RUN = 0.28;
  const hatchS = H.hatch.z + H.hatch.d / 2;        // south edge of the opening
  const cellarStair = {
    x: H.hatch.x, z: hatchS - STEPS * RUN, y: H.cellar.y, rot: Math.PI,
    steps: STEPS, rise: (0 - H.cellar.y) / STEPS, run: RUN, width: 1.2,
  };
  stairs(G, { ...cellarStair, group: 'woodPlank', tint: 0x6a5236, colliders: null });
  // Side rails, but ONLY along the part of the stair that runs under the
  // back room floor. Extending them the full drop walls the stair in and
  // makes the cellar unreachable.
  {
    const t = 0.18, hw = H.hatch.w / 2;
    const z0 = H.hatch.z - H.hatch.d / 2, z1 = hatchS;
    colliders.push(
      { x0: H.hatch.x - hw - t, x1: H.hatch.x - hw, z0, z1, y0: -2.3, y1: 0.4 },
      { x0: H.hatch.x + hw, x1: H.hatch.x + hw + t, z0, z1, y0: -2.3, y1: 0.4 },
    );
  }

  /*
    Doors.
    ------------------------------------------------------------------
    These have to actually open, or two thirds of the house is sealed
    and the cellar - the whole point of the level - is unreachable.

    Each leaf is built into its own GroupSet so it becomes its own mesh
    and can be slid at runtime. They are sliding panels rather than
    hinged ones, which suits the building and means the animation is a
    translation along one axis instead of a hinge transform.
  */
  const doors = [];
  const doorSets = [];
  const addDoor = (x, z, rot, w, group, id, open = false) => {
    doorFrame(G, { x, z, rot, w: w + 0.1, h: 2.1, tint: 0x4a3c2a });
    const DG = new GroupSet();
    doorLeaf(DG, { x, z, rot, w, h: 2.05, group, colliders: null, open });
    const col = {
      x0: 0, x1: 0, z0: 0, z1: 0, y0: 0, y1: 2.05, disabled: open,
    };
    const c = Math.cos(rot), sn = Math.sin(rot);
    const hx = Math.abs(c * w / 2) + 0.06, hz = Math.abs(sn * w / 2) + 0.06;
    col.x0 = x - hx; col.x1 = x + hx; col.z0 = z - hz; col.z1 = z + hz;
    colliders.push(col);
    const d = {
      id, x, z, open, w, col,
      // the panel slides along its own local X, in world terms:
      axis: { x: Math.cos(rot), z: -Math.sin(rot) },
      mesh: null, t: open ? 1 : 0,
    };
    doorSets.push({ set: DG, door: d });
    doors.push(d);
    return d;
  };
  addDoor(H.hall.cx + H.hall.w / 2, -3.5, Math.PI / 2, 1.55, 'fusuma', 'butsuma', variant >= 2);
  addDoor(H.hall.cx - H.hall.w / 2, -3.5, Math.PI / 2, 1.05, 'doorWood', 'bath', false);
  addDoor(H.hall.cx, H.hall.cz - H.hall.d / 2, 0, 1.25, 'doorWood', 'back', cellarOpen);

  // ---------------------------------------------------------- contents
  // genkan - one pair of shoes, placed neatly, facing the door
  {
    const b = G.g('woodPlank'); b.setUvScale(0.5); b.setColorHex(0x2e2620);
    for (const sx of [-0.14, 0.14]) {
      b.push().translate(sx, 0.05, H.genkan.cz - 0.7).box(0.13, 0.10, 0.30, { sub: 0.4 }).pop();
    }
    b.setColorHex(0xffffff);
    shelfUnit(G, { x: -1.6, z: H.genkan.cz + 0.2, rot: Math.PI / 2, w: 0.9, d: 0.32, h: 1.5, shelves: 3, colliders });
  }

  // hall - talismans, one bulb, and a stain that goes to the back room
  for (let i = 0; i < 7; i++) {
    const z = 5.0 - i * 1.9;
    wallPaper(G, { x: H.hall.w / 2 - 0.06, z, y: 1.95, rot: -Math.PI / 2, w: 0.16, h: 0.38, group: 'paperOfuda' });
    if (i % 2 === 0) {
      wallPaper(G, { x: -H.hall.w / 2 + 0.06, z: z - 0.6, y: 1.95, rot: Math.PI / 2, w: 0.16, h: 0.38, group: 'paperOfuda' });
    }
  }
  bulb(G, { x: 0, z: 3.5, y: H.hall.h, drop: 0.5, on: lightsOn });
  bulb(G, { x: 0, z: -3.0, y: H.hall.h, drop: 0.5, on: false });
  for (let i = 0; i < 5; i++) {
    stainDecal(G, { x: (i % 2 ? 0.3 : -0.2), z: -1.5 - i * 1.3, y: 0.03, size: 0.9 + i * 0.14 });
  }

  // front room - the room whose windows you saw. Empty.
  lowTable(G, { x: H.front.cx, z: H.front.cz - 0.4, w: 1.4, d: 0.9, colliders });
  for (const [dx, dz] of [[-1.1, 0], [1.1, 0], [0, -1.0], [0, 0.9]]) {
    const b = G.g('futon'); b.setUvScale(0.9);
    b.push().translate(H.front.cx + dx, 0.05, H.front.cz - 0.4 + dz)
      .box(0.5, 0.09, 0.5, { sub: 0.6 }).pop();
  }
  tansu(G, { x: H.front.cx + 3.4, z: H.front.cz - 2.6, rot: Math.PI, w: 1.3, d: 0.5, h: 1.4, colliders });
  tv(G, { x: H.front.cx - 3.0, z: H.front.cz - 2.5, rot: 0.7, on: false, colliders });
  wallPaper(G, { x: H.front.cx + 1.4, z: H.front.cz - H.front.d / 2 + 0.06, y: 1.7, rot: Math.PI, w: 0.45, h: 0.34, group: 'photoFrame' });
  wallPaper(G, { x: H.front.cx - 1.6, z: H.front.cz - H.front.d / 2 + 0.06, y: 1.7, rot: Math.PI, w: 0.45, h: 0.34, group: 'photoFrame' });
  bulb(G, { x: H.front.cx, z: H.front.cz, y: H.front.h, drop: 0.55, on: false });

  // kitchen / doma
  sink(G, { x: H.kitchen.cx - 1.6, z: H.kitchen.cz - H.kitchen.d / 2 + 0.5, rot: 0, colliders });
  stove(G, { x: H.kitchen.cx - 0.2, z: H.kitchen.cz - H.kitchen.d / 2 + 0.45, rot: 0, colliders });
  shelfUnit(G, { x: H.kitchen.cx - H.kitchen.w / 2 + 0.25, z: H.kitchen.cz + 1.2, rot: -Math.PI / 2, w: 1.6, d: 0.35, h: 1.9, shelves: 4, colliders });
  lowTable(G, { x: H.kitchen.cx + 1.4, z: H.kitchen.cz + 1.4, w: 1.5, d: 1.0, h: 0.7, colliders });
  chair(G, { x: H.kitchen.cx + 1.4, z: H.kitchen.cz + 2.5, rot: Math.PI, colliders });
  chair(G, { x: H.kitchen.cx + 1.4, z: H.kitchen.cz + 0.3, rot: 0, colliders });
  cardboard(G, { x: H.kitchen.cx + 2.9, z: H.kitchen.cz - 2.4, stack: 3, colliders, s: 0.55 });
  bulb(G, { x: H.kitchen.cx, z: H.kitchen.cz, y: H.kitchen.h, drop: 0.6, on: lightsOn });

  // butsuma - the altar
  butsudan(G, { x: H.butsuma.cx + 2.4, z: H.butsuma.cz - H.butsuma.d / 2 + 0.4, rot: 0, colliders, lit: false });
  for (let i = 0; i < 5; i++) {
    wallPaper(G, {
      x: H.butsuma.cx - 2.6 + i * 1.05, z: H.butsuma.cz - H.butsuma.d / 2 + 0.05,
      y: 1.75, rot: 0, w: 0.4, h: 0.32, group: 'photoFrame',
    });
  }
  lowTable(G, { x: H.butsuma.cx, z: H.butsuma.cz + 0.6, w: 1.1, d: 0.7, colliders });

  // bathroom - the tub is full
  bathtub(G, { x: H.bath.cx - 1.0, z: H.bath.cz - 0.8, rot: 0, colliders });
  mirror(G, { x: H.bath.cx, z: H.bath.cz - H.bath.d / 2 + 0.05, y: 1.5, rot: 0, w: 0.6, h: 0.85 });
  sink(G, { x: H.bath.cx + 1.4, z: H.bath.cz - H.bath.d / 2 + 0.35, rot: 0, colliders });
  stainDecal(G, { x: H.bath.cx - 1.0, z: H.bath.cz + 1.4, y: 0.03, size: 1.5 });

  // back room - storage, and the way down
  shelfUnit(G, { x: -2.6, z: H.back.cz + 1.3, rot: 0, w: 1.6, d: 0.35, h: 1.9, shelves: 4, colliders });
  cardboard(G, { x: -1.2, z: H.back.cz - 1.3, stack: 3, colliders, s: 0.5 });
  cardboard(G, { x: -2.4, z: H.back.cz - 1.4, stack: 2, colliders, s: 0.45 });
  bulb(G, { x: -1.0, z: H.back.cz, y: H.back.h, drop: 0.45, on: false });

  // cellar - jars, a lot of them, and the shape at the far end
  {
    const C = H.cellar;
    for (let i = 0; i < 4; i++) {
      shelfUnit(G, {
        x: -C.w / 2 + 0.4, z: C.cz - 3 + i * 2.0, rot: -Math.PI / 2,
        w: 1.7, d: 0.4, h: 2.0, shelves: 4, colliders,
      });
    }
    const j = G.g('mirrorGlass'); j.setUvScale(0.4);
    for (let i = 0; i < 46; i++) {
      const sx = -C.w / 2 + 0.55 + (i % 2) * 0.22;
      const sz = C.cz - 3.6 + ((i * 0.41) % 7.2);
      const sy = C.y + 0.14 + ((i % 4) * 0.5);
      j.push().translate(sx, sy, sz).cylinder(0.09, 0.22, 6, { cap: true, uvRect: [0, 0, 1, 1] }).pop();
    }
    cardboard(G, { x: 3.2, z: C.cz + 2.4, y: C.y, stack: 3, colliders, s: 0.55 });
    stainDecal(G, { x: 0.5, z: C.cz - 2.0, y: C.y + 0.03, size: 3.0 });
    // the far wall has been dug through
    const v = G.g('void');
    v.push().translate(0, C.y + 0.95, C.cz - C.d / 2 + 0.06)
      .wall(1.5, 1.9, { sub: 1 }).pop();
    const e = G.g('earthFloor'); e.setUvScale(1.2); e.setColorHex(0x8a7a62);
    e.push().translate(0, C.y + 0.95, C.cz - C.d / 2 + 0.10)
      .box(2.0, 2.1, 0.1, { sub: 1 }).pop();
    e.setColorHex(0xffffff);
  }

  // ---------------------------------------------------------- lighting
  const lights = [];
  if (lightsOn) {
    lights.push(
      pointLight(0, H.hall.h - 0.6, 3.5, 0xffcf92, 6.5, 1.15, { wrap: 0.55 }),
      pointLight(H.kitchen.cx, H.kitchen.h - 0.7, H.kitchen.cz, 0xffcf92, 7.5, 0.95, { wrap: 0.55 }),
    );
  }
  // Light from OUTSIDE the front windows. The room itself is dark - the
  // glow the player walked towards was never coming from in here.
  for (const wx of [-3.3, 0, 3.3]) {
    lights.push(pointLight(
      H.front.cx + wx, 1.5, H.front.cz + H.front.d / 2 + 0.9,
      0xffb257, 8.0, 0.85, { wrap: 0.6, shadow: false }));
  }
  // a hint of moon down the hall from the genkan
  lights.push(pointLight(0, 1.7, H.genkan.cz + 1.6, 0x8ea0c8, 6.0, 0.5, { wrap: 0.7, shadow: false }));
  // the cellar is lit by nothing at all except the stairwell
  lights.push(pointLight(H.hatch.x, -0.3, H.hatch.z, 0x6a6858, 4.0, 0.35, { wrap: 0.8, shadow: false }));
  // The cellar has no light of its own, but pure black geometry reads as
  // a missing mesh rather than as darkness. This is just enough to give
  // the walls an edge.
  lights.push(pointLight(H.cellar.cx, H.cellar.y + 1.6, H.cellar.cz, 0x38404e,
    9.0, 0.28, { wrap: 0.9, shadow: false }));

  occ.prepare();
  const bakeOpts = {
    sky: 0x4a4854, bounce: 0x1a1820, skyIntensity: 0.42,
    lights, occluders: occ,
    ao: { occluders: occ, radius: 2.2, strength: 0.6 }, minLight: 0.035,
  };
  const group = assemble(G, { ...bakeOpts, onProgress });
  for (const { set, door } of doorSets) {
    const g = assemble(set, bakeOpts);
    door.mesh = g;
    if (door.open) {
      g.position.x = door.axis.x * door.w * 0.94;
      g.position.z = door.axis.z * door.w * 0.94;
    }
    group.add(g);
  }

  // ---------------------------------------------------------- queries
  /*
    Floor height. Resolved in a strict order, because the cellar sits
    directly beneath the ground floor and the two overlap in plan:

      1. over the floor opening  -> the stair (or the cellar floor)
      2. anywhere the ground floor has rooms -> y = 0
      3. north of the back room  -> the stair, then the cellar floor
  */
  const backN = H.back.cz - H.back.d / 2;
  const groundAt = (x, z) => {
    const overHatch = Math.abs(x - H.hatch.x) < H.hatch.w / 2 &&
      Math.abs(z - H.hatch.z) < H.hatch.d / 2;
    const sh = stairHeight(x, z, cellarStair);
    if (overHatch) return sh !== null ? sh : H.cellar.y;
    if (z > backN) return 0;                 // the whole ground floor
    if (sh !== null) return sh;              // stair continuing into the cellar
    const C = H.cellar;
    if (x > C.cx - C.w / 2 && x < C.cx + C.w / 2 &&
        z > C.cz - C.d / 2 && z < C.cz + C.d / 2) return C.y;
    return 0;
  };

  const surfaceAt = (x, z) => {
    if (groundAt(x, z) < -0.5) return 'gravel';
    if (Math.abs(x - H.genkan.cx) < H.genkan.w / 2 && z > H.hall.cz + H.hall.d / 2) return 'concrete';
    if (Math.abs(x - H.kitchen.cx) < H.kitchen.w / 2 && Math.abs(z - H.kitchen.cz) < H.kitchen.d / 2) return 'gravel';
    if (Math.abs(x - H.front.cx) < H.front.w / 2 && Math.abs(z - H.front.cz) < H.front.d / 2) return 'tatami';
    if (Math.abs(x - H.butsuma.cx) < H.butsuma.w / 2 && Math.abs(z - H.butsuma.cz) < H.butsuma.d / 2) return 'tatami';
    if (Math.abs(x - H.bath.cx) < H.bath.w / 2 && Math.abs(z - H.bath.cz) < H.bath.d / 2) return 'concrete';
    return 'wood';
  };

  // sliding animation state, ticked by the game loop
  const animating = [];

  return {
    group, occluders: occ, lights, colliders, doors, cellarStair,
    groundAt, surfaceAt,

    door(id) { return doors.find(d => d.id === id); },

    /** Start sliding a door open. Returns false if it already is. */
    openDoor(id) {
      const d = this.door(id);
      if (!d || d.open) return false;
      d.open = true;
      d.col.disabled = true;
      animating.push(d);
      return true;
    },

    update(dt) {
      for (let i = animating.length - 1; i >= 0; i--) {
        const d = animating[i];
        d.t = Math.min(1, d.t + dt * 1.15);
        const e = d.t * d.t * (3 - 2 * d.t);
        d.mesh.position.x = d.axis.x * d.w * 0.94 * e;
        d.mesh.position.z = d.axis.z * d.w * 0.94 * e;
        if (d.t >= 1) animating.splice(i, 1);
      }
    },
    fog: { color: 0x0b0910, density: FOG.interior },
    bounds: { x0: -12, x1: 12, z0: -16, z1: 11.4 },
    spawn: { x: H.entry.x, z: H.entry.z - 1.0, yaw: Math.PI },
    navGoal: { x: H.hatch.x, z: H.hatch.z + 1.3 },
    layout: H,
  };
}
