import * as THREE from 'three';
import { Occluders, pointLight } from '../engine/light.js';
import { GroupSet } from './props.js';
import { assemble } from './assemble.js';
import { room, doorLeaf, doorFrame } from './interior.js';
import { lowTable, tv, futonSet, tansu, sink, stove, bulb, wallPaper, mirror, shelfUnit, cardboard } from './furniture.js';
import { INTERIOR, FOG } from '../game/palette.js';

/*
  YOUR ROOM
  ------------------------------------------------------------------
  Apartment 203, Fukugawa. Six mats, a kitchenette, a window onto the
  street. This is the game's anchor: every night begins here, and the
  small things that change in it between nights are the clearest
  evidence the player has that something is wrong.
*/

export const APT = {
  main: { cx: 0, cz: 0, w: 3.6, d: 4.2, h: 2.28 },
  kitchen: { cx: 0, cz: 3.6, w: 3.6, d: 2.6, h: 2.28 },
  door: { x: -1.3, z: 4.85 },
  futon: { x: 1.0, z: -1.0 },
  window: { x: 0, z: -2.05 },
};

export function buildApartment({ variant = 0, onProgress = null, lightOn = true } = {}) {
  const G = new GroupSet();
  const occ = new Occluders(2);
  const colliders = [];
  const M = APT.main, K = APT.kitchen;

  // ---------------------------------------------------------- rooms
  room(G, {
    cx: M.cx, cz: M.cz, w: M.w, d: M.d, h: M.h,
    floor: 'tatami', wall: 'wallpaper', ceiling: 'ceilingBoard',
    uvFloor: 1.82, uvWall: 2.0, colliders,
    openings: { s: [{ x: -0.6, y: 1.0, w: 1.1, h: 2.0 }], n: [{ x: 0, y: 1.35, w: 1.7, h: 1.15 }] },
  });
  room(G, {
    cx: K.cx, cz: K.cz, w: K.w, d: K.d, h: K.h,
    floor: 'woodFloor', wall: 'kitchenTile', ceiling: 'ceilingBoard',
    uvFloor: 1.6, uvWall: 1.4, colliders,
    openings: { n: [{ x: -0.6, y: 1.0, w: 1.1, h: 2.0 }], s: [{ x: -1.3, y: 1.0, w: 1.05, h: 2.05 }] },
  });

  // window onto the street - the town's light comes in through this
  {
    const w = G.g('windowDark');
    w.push().translate(APT.window.x, 1.35, APT.window.z - 0.04)
      .wall(1.68, 1.13, { uvRect: [0, 0, 1, 1], sub: 1.6 }).pop();
    const f = G.g('woodPlank'); f.setUvScale(1); f.setColorHex(0x5a4a34);
    f.push().translate(APT.window.x, 0.76, APT.window.z + 0.03)
      .box(1.9, 0.10, 0.16, { sub: 0.6 }).pop();
    f.setColorHex(0xffffff);
  }

  doorFrame(G, { x: APT.door.x, z: APT.door.z - 0.08, rot: 0, w: 0.95, h: 2.0 });
  doorLeaf(G, { x: APT.door.x, z: APT.door.z - 0.08, w: 0.95, h: 1.98, group: 'doorWood', colliders });

  // ---------------------------------------------------------- contents
  futonSet(G, { x: APT.futon.x, z: APT.futon.z, rot: 0, colliders, slept: true });
  lowTable(G, { x: -0.9, z: 0.6, rot: 0.15, w: 1.0, d: 0.7, colliders });
  tv(G, { x: -1.15, z: -1.55, rot: 1.15, on: false, colliders });
  tansu(G, { x: 1.35, z: 1.4, rot: -Math.PI / 2, w: 1.1, d: 0.45, h: 1.2, colliders });
  shelfUnit(G, { x: -1.5, z: 1.55, rot: Math.PI / 2, w: 0.9, d: 0.3, h: 1.3, shelves: 3, colliders });

  // Galley layout down the east wall. Anything on the south wall stands
  // in front of the front door, which is the one thing in the flat you
  // have to be able to reach.
  sink(G, { x: 1.42, z: K.cz + 0.3, rot: -Math.PI / 2, colliders });
  stove(G, { x: 1.46, z: K.cz - 0.9, rot: -Math.PI / 2, colliders });
  // out of the kitchen entirely: it is too narrow to hold anything on
  // the line between the doorway and the front door
  cardboard(G, { x: -1.42, z: -0.2, stack: 2, colliders, s: 0.42 });

  wallPaper(G, { x: 1.75, z: -0.4, y: 1.55, rot: -Math.PI / 2, w: 0.34, h: 0.46, group: 'calendar' });
  wallPaper(G, { x: -1.75, z: -0.9, y: 1.6, rot: Math.PI / 2, w: 0.4, h: 0.55, group: 'posterOld' });
  mirror(G, { x: -1.76, z: K.cz + 0.5, y: 1.5, rot: Math.PI / 2, w: 0.4, h: 0.6 });
  bulb(G, { x: 0, z: 0, y: M.h, drop: 0.42, on: lightOn });
  bulb(G, { x: 0, z: K.cz, y: K.h, drop: 0.3, on: lightOn });

  // ---------------------------------------------------------- lighting
  const lights = lightOn ? [
    pointLight(0, M.h - 0.5, 0, 0xffd9a0, 7.0, 1.55, { wrap: 0.55 }),
    pointLight(0, K.h - 0.4, K.cz, 0xe8e4c8, 5.0, 1.05, { wrap: 0.55 }),
  ] : [
    // street light leaking through the window, and nothing else
    pointLight(0, 1.5, -2.6, 0xc8b088, 6.5, 0.55, { wrap: 0.7, shadow: false }),
  ];
  lights.push(pointLight(0, 1.4, -2.4, 0x8a94b8, 4.0, 0.30, { wrap: 0.8, shadow: false }));

  occ.prepare();
  const group = assemble(G, {
    sky: INTERIOR.sky, bounce: INTERIOR.bounce, lights, occluders: occ,
    ao: { occluders: occ, radius: 1.4, strength: 0.45 }, onProgress,
  });

  return {
    group, occluders: occ, lights, colliders,
    groundAt: () => 0,
    surfaceAt: (x, z) => (z > 2.1 ? 'wood' : 'tatami'),
    fog: { color: INTERIOR.fog, density: FOG.interior },
    bounds: { x0: -1.6, x1: 1.6, z0: -1.9, z1: 4.7 },
    spawn: { x: APT.futon.x - 0.2, z: APT.futon.z, yaw: Math.PI },
    navGoal: { x: APT.door.x, z: APT.door.z - 0.6 },
    layout: APT,
  };
}
