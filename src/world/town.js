import * as THREE from 'three';
import { Builder, terrain } from '../engine/geo.js';
import { Occluders, pointLight, dirLight, spotLight } from '../engine/light.js';
import { GroupSet, scatterTufts, utilityPole, powerLine, busStop, deadTree, leafTree, fenceRun, guardrail } from './props.js';
import { conbini, shophouse, machiya, apartmentBlock, vendingMachine, jizo, transmissionPylon } from './buildings.js';
import { assemble } from './assemble.js';
import { makeSky, makeMountains, makeMist } from '../engine/sky.js';
import { TOWN, FOG } from '../game/palette.js';
import { Moths } from './fx.js';

/*
  FUKUGAWA
  ------------------------------------------------------------------
  The town you live in. A crossroads, a dead shopping street, and one
  convenience store that is the only lit thing for miles - which is
  exactly the composition of the reference photograph.

  It is deliberately empty. There are no NPCs anywhere in this game.
  The town having lights on and nobody in it is the first thing that
  should feel wrong, long before anything actually happens.
*/

export const TOWN_LAYOUT = {
  roadZ: 0, roadHalf: 4.6,
  sideX: 14, sideHalf: 4.0,
  stop: { x: 9.0, z: 5.9 },
  home: { x: -26, z: 13.5, doorX: -30.4, doorZ: 15.6 },
  store: { x: 25, z: -11.5, w: 13, d: 10 },
  bounds: { x0: -52, x1: 72, z0: -30, z1: 30 },
};

export function townGround(x, z) {
  // Almost flat. A town street that undulates reads as a bad mesh.
  const away = Math.max(0, Math.abs(z) - 8) * 0.02;
  return -Math.min(0.55, away * away * 3) + Math.sin(x * 0.05) * 0.06;
}

export function townSurface(x, z) {
  const L = TOWN_LAYOUT;
  if (Math.abs(z - L.roadZ) < L.roadHalf) return 'road';
  if (Math.abs(x - L.sideX) < L.sideHalf && z < L.roadZ) return 'road';
  if (Math.abs(z - L.roadZ) < L.roadHalf + 2.4) return 'concrete';
  if (z > 8 || z < -22) return 'grass';
  return 'concrete';
}

export function buildTown({ variant = 0, onProgress = null, storeOpen = true } = {}) {
  const G = new GroupSet();
  const occ = new Occluders(7);
  const L = TOWN_LAYOUT;
  const B = L.bounds;
  const colliders = [];
  const box = (cx, cz, hx, hz, y0 = 0, h = 6) =>
    colliders.push({ x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz, y0, y1: y0 + h });

  // ---------------------------------------------------------- ground
  {
    const b = G.g('grassDry');
    b.setUvScale(3.0);
    terrain(b, 200, 150, 50, 40,
      (x, z) => townGround(x, z) - 0.02,
      (x, z) => {
        const n = Math.sin(x * 0.09) * Math.cos(z * 0.07) * 0.5 + 0.5;
        const n2 = Math.sin(x * 0.23 + 2.1) * Math.cos(z * 0.19) * 0.5 + 0.5;
        const v = 0.52 + n * 0.24 + n2 * 0.12;
        // warmer than the field: the reference town frame reads R > G
        return [v * 1.12, v, v * 0.84];
      }, 3.0);
  }

  // roads - stone paving, as in the photograph, with a raised kerb
  {
    const p = G.g('paving'); p.setUvScale(2.2);
    p.push().translate(0, 0.06, L.roadZ).ground(180, L.roadHalf * 2, { sub: 0.75, uvScale: 2.2 }).pop();
    p.push().translate(L.sideX, 0.062, -22).ground(L.sideHalf * 2, 46, { sub: 0.75, uvScale: 2.2 }).pop();

    const c = G.g('concrete'); c.setUvScale(2.0);
    for (const s of [-1, 1]) {
      c.push().translate(0, 0.10, L.roadZ + s * (L.roadHalf + 1.4))
        .box(180, 0.20, 2.8, { sub: 0.35 }).pop();
    }
    c.push().translate(L.sideX + L.sideHalf + 1.4, 0.10, -24).box(2.8, 0.20, 40, { sub: 0.35 }).pop();
    c.push().translate(L.sideX - L.sideHalf - 1.4, 0.10, -24).box(2.8, 0.20, 40, { sub: 0.35 }).pop();

    // faded centre line, broken by the junction
    const cl = G.g('roadLine'); cl.setUvScale(1);
    for (let i = -22; i <= 22; i++) {
      const lx = i * 4;
      if (Math.abs(lx - L.sideX) < L.sideHalf + 1) continue;
      cl.push().translate(lx, 0.125, L.roadZ).ground(2.1, 0.16, { sub: 0.5, uvScale: 1 }).pop();
    }
    // stop bar on the side road
    cl.push().translate(L.sideX, 0.125, -L.roadHalf - 0.9).ground(L.sideHalf * 1.8, 0.34, { sub: 0.5, uvScale: 1 }).pop();
  }

  // ---------------------------------------------------------- north side
  const shops = [
    { x: -17.5, z: -9.5, w: 8.5, d: 7, sign: 'signRamen', signW: 5.0, shutter: false, litUpstairs: false, noren: false, wall: 'woodDark' },
    { x: -8.0, z: -9.5, w: 8.0, d: 7, sign: 'signTeishoku', signW: 2.2, shutter: true, litUpstairs: variant >= 2, noren: true, wall: 'woodWeathered' },
    { x: 0.8, z: -9.2, w: 7.5, d: 6.5, sign: 'signTabako', signW: 2.0, shutter: true, litUpstairs: false, noren: false, wall: 'woodDark' },
  ];
  for (const s of shops) {
    shophouse(G, { ...s, y: townGround(s.x, s.z), occluders: occ });
    box(s.x, s.z, s.w / 2 + 0.2, s.d / 2 + 0.2, 0, 6);
  }

  // The store is walk-in: its own walls and fittings supply the
  // colliders, with the sliding door left open.
  const store = conbini(G, {
    x: L.store.x, y: townGround(L.store.x, L.store.z), z: L.store.z,
    // always walk-in; storeOpen only decides whether the lights are on
    w: L.store.w, d: L.store.d, occluders: occ, colliders, interior: true,
  });

  const mach = machiya(G, { x: 41, z: -13, y: townGround(41, -13), w: 10, d: 9, occluders: occ, lit: variant >= 3 });
  box(41, -13, 5.4, 4.9, 0, 7);

  const apt = apartmentBlock(G, {
    x: 57, z: -15, y: townGround(57, -15), w: 14, d: 10, floors: 3,
    litRooms: variant >= 1 ? [[1, 0], [2, 2]] : [[1, 0]], occluders: occ,
  });
  box(57, -15, 7.2, 5.2, 0, 9);
  box(57 - 8.1, -15 + 5.4, 1.2, 1.4, 0, 9);

  // a walled yard closing the west end of the street
  {
    const c = G.g('cinderblock'); c.setUvScale(1.8);
    c.push().translate(-34, townGround(-34, -8) + 0.9, -8).box(0.4, 1.8, 16, { sub: 0.6 }).pop();
    c.push().translate(-27, townGround(-27, -15.6) + 0.9, -15.6).box(14.6, 1.8, 0.4, { sub: 0.6 }).pop();
    box(-34, -8, 0.3, 8, 0, 1.8);
    box(-27, -15.6, 7.3, 0.3, 0, 1.8);
  }
  deadTree(G, { x: -30, y: townGround(-30, -12), z: -12, h: 6.2, seed: 71, occluders: occ });
  leafTree(G, { x: -22, y: townGround(-22, -13.5), z: -13.5, h: 6.6, r: 2.6, seed: 88, occluders: occ });
  box(-30, -12, 0.4, 0.4, 0, 6); box(-22, -13.5, 0.5, 0.5, 0, 6);

  // ---------------------------------------------------------- south side
  const home = apartmentBlock(G, {
    x: L.home.x, z: L.home.z, y: townGround(L.home.x, L.home.z), rot: Math.PI,
    w: 12, d: 9, floors: 2, litRooms: [[1, 1]], occluders: occ, stair: true,
  });
  box(L.home.x, L.home.z, 6.2, 4.7, 0, 6);
  box(L.home.x + 6.1, L.home.z - 4.9, 1.2, 1.4, 0, 6);

  // These sit clear of the sight line from the south-west corner to the
  // store: that view is the town's establishing shot and nothing is
  // allowed to stand in it.
  shophouse(G, {
    x: -14, z: 15, y: townGround(-14, 15), rot: Math.PI, w: 9, d: 7.5,
    sign: null, shutter: true, wall: 'woodWeathered', occluders: occ,
  });
  box(-14, 15, 4.7, 4.0, 0, 6);

  machiya(G, { x: 20, z: 20, y: townGround(20, 20), rot: Math.PI, w: 9, d: 8, occluders: occ });
  box(20, 20, 4.9, 4.4, 0, 7);

  // an empty lot opposite the store: gravel, weeds, a leaning fence
  {
    const g = G.g('gravel'); g.setUvScale(2.2); g.setColorHex(0x9a968c);
    g.push().translate(33, 0.05, 12).ground(14, 12, { sub: 0.6, uvScale: 2.2 }).pop();
    g.setColorHex(0xffffff);
    fenceRun(G, { x0: 27, z0: 6.2, x1: 40, z1: 6.2, y: townGround(33, 6.2), posts: 7, h: 1.15, seed: 33 });
    fenceRun(G, { x0: 40, z0: 6.2, x1: 40, z1: 18, y: townGround(40, 12), posts: 6, h: 1.15, seed: 34 });
  }

  jizo(G, { x: -36, y: townGround(-36, 6.5), z: 6.5, rot: -0.5, count: 3, occluders: occ });
  box(-36, 6.5, 1.3, 0.8, 0, 1.6);

  // ---------------------------------------------------------- street kit
  const stop = busStop(G, {
    x: L.stop.x, y: townGround(L.stop.x, L.stop.z), z: L.stop.z, rot: 0, occluders: occ,
  });
  box(L.stop.x, L.stop.z, 0.25, 0.25, 0, 2.4);
  box(L.stop.x + 1.5, L.stop.z, 0.85, 0.3, 0, 0.7);

  const vm1 = vendingMachine(G, { x: -12.6, y: townGround(-12.6, -5.2), z: -5.2, rot: 0, occluders: occ });
  box(-12.6, -5.2, 0.7, 0.5, 0, 2);
  const vm2 = vendingMachine(G, { x: 33.4, y: townGround(33.4, -6.4), z: -6.4, rot: 0, occluders: occ });
  box(33.4, -6.4, 0.7, 0.5, 0, 2);

  const poles = [];
  for (const px of [-38, -26, -14, -2, 10, 22, 34, 46, 58, 70]) {
    const pz = L.roadZ - (L.roadHalf + 2.2);
    poles.push(utilityPole(G, {
      x: px, y: townGround(px, pz), z: pz, h: 8.6, rot: Math.PI / 2,
      arms: 2, transformer: px === 10 || px === 46, occluders: occ,
    }));
    box(px, pz, 0.3, 0.3, 0, 8);
  }
  for (let i = 0; i < poles.length - 1; i++) powerLine(G, poles[i], poles[i + 1], { sag: 1.5 });
  // a spur crossing the road, which is what makes the sky look inhabited
  const spur = utilityPole(G, {
    x: 6, y: townGround(6, L.roadZ + L.roadHalf + 2.0), z: L.roadZ + L.roadHalf + 2.0,
    h: 8.0, rot: 0, arms: 1, occluders: occ,
  });
  box(6, L.roadZ + L.roadHalf + 2.0, 0.3, 0.3, 0, 8);
  powerLine(G, poles[4], spur, { sag: 0.9, offsets: [[0, 0], [0.4, -0.15]] });
  const spur2 = utilityPole(G, {
    x: L.sideX + L.sideHalf + 2.0, y: townGround(L.sideX + 6, -26), z: -26, h: 8.0, rot: 0, arms: 1, occluders: occ,
  });
  box(L.sideX + L.sideHalf + 2.0, -26, 0.3, 0.3, 0, 8);
  powerLine(G, poles[5], spur2, { sag: 1.2, offsets: [[0, 0], [0.4, -0.15]] });

  guardrail(G, { x0: 40, z0: L.roadZ + L.roadHalf + 1.0, x1: 62, z1: L.roadZ + L.roadHalf + 1.0, y: townGround(50, 6), posts: 10 });

  // ---------------------------------------------------------- distance
  transmissionPylon(G, { x: 96, y: -2, z: -74, h: 30, w: 8 });
  transmissionPylon(G, { x: 128, y: -3, z: -96, h: 26, w: 7 });
  transmissionPylon(G, { x: 62, y: -1, z: -58, h: 24, w: 6.5 });

  // ---------------------------------------------------------- foliage
  const rejectTown = (x, z) => {
    if (Math.abs(z - L.roadZ) < L.roadHalf + 3.0) return true;
    if (Math.abs(x - L.store.x) < L.store.w / 2 + 2 &&
        Math.abs(z - L.store.z) < L.store.d / 2 + 3) return true;
    if (Math.abs(x - L.sideX) < L.sideHalf + 3.0 && z < L.roadZ + 2) return true;
    for (const c of colliders) {
      if (x > c.x0 - 1.2 && x < c.x1 + 1.2 && z > c.z0 - 1.2 && z < c.z1 + 1.2) return true;
    }
    return false;
  };
  scatterTufts(G, { group: 'tuftDry', count: 900, area: [B.x0, B.x1, 6, B.z1], seed: 5001, scale: [0.26, 0.6], groundAt: townGround, reject: rejectTown });
  scatterTufts(G, { group: 'tuft', count: 620, area: [B.x0, B.x1, 6, B.z1], seed: 5002, scale: [0.24, 0.55], groundAt: townGround, reject: rejectTown });
  scatterTufts(G, { group: 'tuftDry', count: 420, area: [B.x0, B.x1, B.z0, -18], seed: 5003, scale: [0.3, 0.7], groundAt: townGround, reject: rejectTown });
  scatterTufts(G, { group: 'tuftTall', count: 150, area: [16, 40, 6, 22], seed: 5004, scale: [0.5, 1.0], groundAt: townGround, reject: rejectTown });

  // ---------------------------------------------------------- lighting
  const S = L.store;
  const lights = [
    dirLight(0.3, 0.85, 0.4, TOWN.moon, 0.30, { dist: 70 }),
    // a broad, very dim fill from the sky so unlit facades keep their
    // shape instead of becoming holes in the frame
    dirLight(-0.5, 0.5, -0.7, 0x525a72, 0.16, { dist: 70, shadow: false, wrap: 0.7 }),
  ];
  if (storeOpen) {
    // Inside: fluorescent, flat and total. Outside: several lights rather
    // than one, so the pool on the road has shape.
    lights.push(
      pointLight(S.x - 3.6, 2.85, S.z - 1.5, TOWN.fluoro, 12, 2.05, { wrap: 0.85, shadow: false }),
      pointLight(S.x, 2.85, S.z - 1.5, TOWN.fluoro, 12, 2.05, { wrap: 0.85, shadow: false }),
      pointLight(S.x + 3.6, 2.85, S.z - 1.5, TOWN.fluoro, 12, 2.05, { wrap: 0.85, shadow: false }),
      pointLight(S.x - 3.6, 2.85, S.z + 2.4, TOWN.fluoro, 11, 1.55, { wrap: 0.85, shadow: false }),
      pointLight(S.x + 3.6, 2.85, S.z + 2.4, TOWN.fluoro, 11, 1.55, { wrap: 0.85, shadow: false }),
      // a wash up the fascia, so the shopfront itself reads as lit rather
      // than as a grey box with bright windows in it
      spotLight(S.x, 1.2, S.z + S.d / 2 + 1.6, 0, 0.75, -0.5, TOWN.fluoro, 9, 0.85,
        { angle: 1.15, soft: 0.5, shadow: false }),
      pointLight(S.x - 2, 2.4, S.z + S.d / 2 + 1.2, TOWN.fluoro, 15, 0.92, { wrap: 0.5 }),
      pointLight(S.x + 3, 2.4, S.z + S.d / 2 + 1.2, TOWN.fluoro, 13, 0.78, { wrap: 0.5 }),
      pointLight(S.x - S.w / 2 - 1.2, 2.3, S.z + 1.0, TOWN.fluoro, 11, 0.62, { wrap: 0.5 }),
      spotLight(S.x, 4.2, S.z + S.d / 2 + 2.0, 0, -0.75, 0.55, TOWN.fluoro, 18, 0.60,
        { angle: 1.2, soft: 0.5, shadow: true }),
      pointLight(S.x, 4.9, S.z + S.d / 2 + 0.4, 0xe8f0d8, 8, 0.34, { wrap: 0.6, shadow: false }),
    );
  }
  lights.push(
    pointLight(vm1.x, 1.5, vm1.z + 0.6, TOWN.fluoro, 6.0, 0.62, { wrap: 0.5 }),
    pointLight(vm2.x, 1.5, vm2.z + 0.6, TOWN.fluoro, 6.0, 0.62, { wrap: 0.5 }),
    // ramen sign, barely alive
    pointLight(-17.5, 3.6, -5.6, 0xd8503c, 6.5, 0.65, { wrap: 0.6 }),
    // a single working street lamp far to the west
    spotLight(-33, 6.2, 2.0, 0, -1, 0, TOWN.sodium, 12, 0.78, { angle: 1.0, soft: 0.4 }),
    // the lit window in your own building
    pointLight(L.home.x + 2, 4.3, L.home.z - 5.2, TOWN.tungsten, 8, 0.75, { wrap: 0.5 }),
    pointLight(57 - 2.3, 4.3, -15 + 5.4, TOWN.tungsten, 7, 0.6, { wrap: 0.5 }),
  );

  // street lamp post for that western light
  {
    const m = G.g('rustMetal'); m.setUvScale(1.2); m.setColorHex(0x8e8a80);
    m.push().translate(-33, townGround(-33, 2.6), 2.6).cylinder(0.09, 6.2, 6, { cap: false });
    m.push().translate(0, 6.2, -0.3).box(0.5, 0.16, 0.9, { sub: 0.5 }).pop();
    m.pop(); m.setColorHex(0xffffff);
    box(-33, 2.6, 0.2, 0.2, 0, 6);
  }

  occ.prepare();
  const group = assemble(G, {
    sky: TOWN.sky, bounce: TOWN.bounce, lights, occluders: occ,
    ao: { occluders: occ, radius: 4.0, strength: 0.55 }, onProgress,
  });

  group.add(makeSky(TOWN, { seed: 31 + variant * 7, stars: 210, clouds: 14, skirt: TOWN.fogFar }));
  group.add(makeMist(TOWN, {
    layers: 3, radius: 70, y: 0.4, spread: 1.0, seed: 11 + variant, opacity: 0.16,
  }));
  group.add(makeMountains(TOWN, {
    radius: 170, y: -3, seed: 12,
    layers: [
      { color: 0x3a3446, height: 40, count: 10, jitter: 0.6, r: 1.0 },
      { color: 0x2e2938, height: 26, count: 13, jitter: 0.5, r: 0.84 },
    ],
  }));

  // Moths, around every practical light. Cheap, and the difference
  // between a lit street and a photograph of one.
  const moths = storeOpen ? new Moths(group, [
    { x: S.x - 1.5, y: 2.6, z: S.z + S.d / 2 + 1.1, r: 1.5 },
    { x: S.x + 3.0, y: 2.4, z: S.z + S.d / 2 + 1.0, r: 1.2 },
    { x: vm1.x, y: 1.7, z: vm1.z + 0.7, r: 0.7 },
    { x: vm2.x, y: 1.7, z: vm2.z + 0.7, r: 0.7 },
  ], { perCluster: 7, size: 0.055, seed: 19 }) : null;

  return {
    group, occluders: occ, lights, colliders,
    groundAt: townGround, surfaceAt: townSurface,
    update(dt, camera) { moths?.update(dt, camera); },
    layout: L, store, bounds: B,
    fog: { color: TOWN.fog, density: FOG.town },
    spawn: { x: L.home.doorX, z: L.home.doorZ, yaw: 0 },
    navGoal: { x: L.stop.x, z: L.stop.z },
  };
}
