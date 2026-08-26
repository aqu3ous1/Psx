import * as THREE from 'three';
import { Builder, terrain } from '../engine/geo.js';
import { Occluders, pointLight, dirLight, spotLight } from '../engine/light.js';
import { GroupSet, farmhouse, deadTree, fenceRun, scatterTufts, utilityPole, powerLine, busStop, guardrail } from './props.js';
import { busExterior } from './bus.js';
import { assemble } from './assemble.js';
import { makeSky, makeMist, makeTreeline } from '../engine/sky.js';
import { FIELD, FOG } from '../game/palette.js';
import { texture } from '../game/textures.js';
import { Moths } from './fx.js';

/*
  THE FIELD
  ------------------------------------------------------------------
  Where the bus leaves you. A road along z=0, nothing in every
  direction, and one house at z=-58 with its windows lit.

  Composition is copied from the reference photograph: the house sits
  small and dead centre, dead trees flank it, a fence line runs out of
  the right foreground to give the emptiness a scale.
*/

export const FIELD_LAYOUT = {
  roadZ: 0,
  roadHalf: 3.4,
  stop: { x: 1.5, z: 3.2 },
  house: { x: 0, z: -58, rot: 0, w: 9.4, d: 7.6 },
  bounds: { x0: -62, x1: 62, z0: -84, z1: 26 },
};

export function groundHeight(x, z) {
  // Broad swells plus a fine ripple. Flat near the road so the asphalt
  // does not visibly bend.
  const roadFade = Math.min(1, Math.abs(z - FIELD_LAYOUT.roadZ) / 9);
  const broad = Math.sin(x * 0.031) * 0.85 + Math.cos(z * 0.024) * 0.7
    + Math.sin((x + z) * 0.017) * 0.55;
  const fine = Math.sin(x * 0.21 + z * 0.13) * 0.12;
  return (broad + fine) * roadFade * 0.55;
}

/** Distance from the dirt track that runs from the road to the house. */
function pathDist(x, z) {
  const h = FIELD_LAYOUT.house;
  // gentle S-curve from the roadside to the front step
  const t = THREE.MathUtils.clamp((z - 2) / (h.z + 5 - 2), 0, 1);
  const cx = FIELD_LAYOUT.stop.x + (h.x - FIELD_LAYOUT.stop.x) * t
    + Math.sin(t * Math.PI) * 5.5;
  return Math.abs(x - cx);
}

export function buildField({
  variant = 0,          // which night this is - drives the small wrongnesses
  lit = [true, true, true],
  doorOpen = false,
  onProgress = null,
  houseZ = null,        // override the house distance per night
  withBus = false,      // park a bus at the stop so it can drive away
  fogDensity = null,
  tufts = 1,
} = {}) {
  const G = new GroupSet();
  // The house and the bus live in their own groups so the script can
  // move them at runtime - the house quietly changing its distance is
  // one of the game's better tricks, and it costs one Group.
  const GH = new GroupSet();
  const GB = new GroupSet();
  const occ = new Occluders(6);
  const H = { ...FIELD_LAYOUT.house };
  if (houseZ !== null) H.z = houseZ;
  const B = FIELD_LAYOUT.bounds;

  // ---------------------------------------------------------- terrain
  {
    const b = G.g('grass');
    b.setUvScale(3.0);
    terrain(b, 190, 190, 62, 62,
      (x, z) => groundHeight(x, z),
      (x, z) => {
        // Vertex-colour mottling: broad darker/lighter patches, plus a
        // subtle brightening near the house so the eye is led there.
        const n = Math.sin(x * 0.07) * Math.cos(z * 0.055) * 0.5 + 0.5;
        const n2 = Math.sin(x * 0.19 + 1.7) * Math.cos(z * 0.16) * 0.5 + 0.5;
        const v = 0.72 + n * 0.30 + n2 * 0.16;
        const dry = THREE.MathUtils.clamp((n2 - 0.55) * 1.8, 0, 1);
        return [v * (1 + dry * 0.14), v * (1 - dry * 0.05), v * (1 - dry * 0.18)];
      }, 3.0);
  }

  // ---------------------------------------------------------- the road
  {
    const b = G.g('asphalt');
    b.setUvScale(4.0);
    const R = FIELD_LAYOUT.roadHalf;
    b.push().translate(0, 0.05, FIELD_LAYOUT.roadZ);
    b.ground(150, R * 2, { sub: 0.55, uvScale: 4.0 });
    b.pop();
    // shoulder gravel
    const g2 = G.g('gravel'); g2.setUvScale(2.0);
    for (const s of [-1, 1]) {
      g2.push().translate(0, 0.028, FIELD_LAYOUT.roadZ + s * (R + 0.85));
      g2.ground(150, 1.8, { sub: 0.5, uvScale: 2.0 });
      g2.pop();
    }
    // centre line, dashed and faded
    const cl = G.g('concrete'); cl.setUvScale(1);
    cl.setColorHex(0xd8d2b8);
    for (let i = -18; i <= 18; i++) {
      cl.push().translate(i * 4, 0.105, FIELD_LAYOUT.roadZ)
        .ground(2.0, 0.14, { sub: 0.5, uvScale: 1 }).pop();
    }
    cl.setColorHex(0xffffff);
  }

  // ---------------------------------------------------------- the track
  {
    const b = G.g('dirt');
    b.setUvScale(2.2);
    const segs = 30;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const z0 = 2 + (H.z + 5 - 2) * t0, z1 = 2 + (H.z + 5 - 2) * t1;
      const x0 = FIELD_LAYOUT.stop.x + (H.x - FIELD_LAYOUT.stop.x) * t0 + Math.sin(t0 * Math.PI) * 5.5;
      const x1 = FIELD_LAYOUT.stop.x + (H.x - FIELD_LAYOUT.stop.x) * t1 + Math.sin(t1 * Math.PI) * 5.5;
      const w = 0.62 + Math.sin(t0 * Math.PI) * 0.22 + Math.sin(t0 * 21.0) * 0.10;
      quadStrip(b, x0, z0, x1, z1, w, (x, z) => groundHeight(x, z) + 0.06);
    }
  }

  // ---------------------------------------------------------- the house
  const house = farmhouse(GH, {
    x: H.x, y: groundHeight(H.x, H.z), z: H.z, rot: H.rot,
    w: H.w, d: H.d, lit, doorOpen, occluders: occ,
  });

  // low stone wall / hedge line marking the yard
  {
    const b = GH.g('concrete'); b.setUvScale(1.6); b.setColorHex(0xa8a49a);
    for (const sx of [-1, 1]) {
      b.push().translate(H.x + sx * 8.6, groundHeight(H.x + sx * 8.6, H.z + 4) + 0.35, H.z + 4)
        .box(0.5, 0.7, 9, { sub: 0.5 }).pop();
    }
    b.setColorHex(0xffffff);
  }

  // ---------------------------------------------------------- dead trees
  const treeSpots = [
    [-7.5, -52, 6.2], [-11.5, -63, 5.0], [8.2, -53.5, 5.8],
    [12.6, -61, 6.6], [-16, -70, 4.4], [15.5, -71, 4.8],
    [-3.0, -70.5, 5.2], [5.0, -72.5, 4.6],
  ];
  // Trees belong to the house group, so they travel with it.
  const dz = H.z + 58;
  treeSpots.forEach(([tx, tz, th], i) => {
    deadTree(GH, { x: tx, y: groundHeight(tx, tz + dz), z: tz + dz, h: th, seed: 100 + i * 37, occluders: occ });
  });

  // a lone tree close to the road - the first thing you see resolve
  deadTree(G, { x: -13.5, y: groundHeight(-13.5, -9), z: -9, h: 6.4, seed: 909, occluders: occ });

  // ---------------------------------------------------------- fences
  // These start north of the verge. Running them down to z=+8 put a line
  // of posts straight across the road, which the departing bus drove
  // through.
  fenceRun(G, {
    x0: 24.8, z0: -7.5, x1: 30, z1: -46, posts: 18, h: 1.3, seed: 55,
    groundAt: (x, z) => groundHeight(x, z),
  });
  fenceRun(G, {
    x0: -26.6, z0: -7.5, x1: -31, z1: -40, posts: 15, h: 1.25, seed: 77,
    groundAt: (x, z) => groundHeight(x, z),
  });
  // a short run along the far verge, parallel to the road, never across it
  fenceRun(G, {
    x0: 10, z0: 8.6, x1: 24, z1: 9.4, posts: 6, h: 1.2, seed: 91,
    groundAt: (x, z) => groundHeight(x, z),
  });

  // ---------------------------------------------------------- roadside
  const stop = busStop(G, {
    x: FIELD_LAYOUT.stop.x, y: groundHeight(FIELD_LAYOUT.stop.x, FIELD_LAYOUT.stop.z),
    z: FIELD_LAYOUT.stop.z, rot: Math.PI, occluders: occ,
  });

  const poles = [];
  for (let i = -3; i <= 3; i++) {
    const px = i * 22 + 6, pz = FIELD_LAYOUT.roadZ + 5.4;
    poles.push(utilityPole(G, {
      x: px, y: groundHeight(px, pz), z: pz, h: 8.2, rot: Math.PI / 2,
      arms: 1, transformer: i === 0, occluders: occ,
    }));
  }
  for (let i = 0; i < poles.length - 1; i++) powerLine(G, poles[i], poles[i + 1], { sag: 1.35 });

  guardrail(G, { x0: -40, z0: -4.4, x1: -18, z1: -4.4, y: groundHeight(-30, -4.4), posts: 9 });

  // ---------------------------------------------------------- foliage
  const rejectPath = (x, z) => {
    if (Math.abs(z - FIELD_LAYOUT.roadZ) < FIELD_LAYOUT.roadHalf + 2.2) return true;
    if (z < 2 && z > H.z + 4 && pathDist(x, z) < 0.75) return true;
    if (Math.abs(x - H.x) < H.w / 2 + 1.4 && Math.abs(z - H.z) < H.d / 2 + 1.4) return true;
    return false;
  };
  if (withBus) {
    // rot +PI/2 puts the front of the bus at +X, which is the way it drives
    busExterior(GB, { x: 2.2, y: groundHeight(2.2, 0.6), z: 0.6, rot: Math.PI / 2, occluders: null });
  }

  scatterTufts(G, {
    group: 'tuft', count: 2600, area: [B.x0, B.x1, B.z0, B.z1], seed: 4001,
    scale: [0.32, 0.78], groundAt: groundHeight, reject: rejectPath,
  });
  scatterTufts(G, {
    group: 'tuftDry', count: 1300, area: [B.x0, B.x1, B.z0, B.z1], seed: 4002,
    scale: [0.28, 0.66], groundAt: groundHeight, reject: rejectPath,
  });
  scatterTufts(G, {
    group: 'tuftTall', count: 420, area: [B.x0, B.x1, B.z0, B.z1], seed: 4003,
    scale: [0.5, 1.05], groundAt: groundHeight, reject: rejectPath,
  });
  // denser weeds hugging the road edge, as in the photograph
  scatterTufts(G, {
    group: 'tuft', count: 700, area: [-60, 60, -12, 14], seed: 4004,
    scale: [0.35, 0.9], groundAt: groundHeight, reject: rejectPath,
  });

  // ---------------------------------------------------------- lighting
  const hy = groundHeight(H.x, H.z);
  const lights = [
    dirLight(0.28, 0.86, 0.42, FIELD.moon, 0.28, { dist: 60, shadow: true }),
  ];
  const winY = hy + 0.44 + 3.3 * 0.55;
  lit.forEach((on, i) => {
    if (!on) return;
    const wx = H.x + (i - 1) * 2.5;
    lights.push(pointLight(wx, winY, H.z + H.d / 2 + 0.4, FIELD.sodium, 13, 1.5, { wrap: 0.4 }));
  });
  // spill pooling on the ground in front of the house
  if (lit.some(Boolean)) {
    lights.push(spotLight(H.x, winY + 0.4, H.z + H.d / 2 + 1.2, 0, -0.55, 1,
      FIELD.sodium, 15, 1.1, { angle: 1.15, soft: 0.5, shadow: false }));
  }

  occ.prepare();
  const bakeOpts = {
    sky: FIELD.sky, bounce: FIELD.bounce, lights, occluders: occ,
    ao: { occluders: occ, radius: 4.5, strength: 0.5 },
  };
  const group = assemble(G, { ...bakeOpts, onProgress });
  const houseGroup = assemble(GH, bakeOpts);
  group.add(houseGroup);
  let busGroup = null;
  if (withBus) {
    busGroup = assemble(GB, {
      ...bakeOpts,
      lights: [...lights, pointLight(2.2, 2.2, 0.6, 0xe4e0c8, 7, 0.7, { wrap: 0.6, shadow: false })],
    });
    group.add(busGroup);
  }

  // ---------------------------------------------------------- sky
  const skyGroup = makeSky(FIELD, { seed: 7 + variant * 13, stars: 200, clouds: 15, skirt: FIELD.fogFar });
  group.add(skyGroup);
  // A wooded horizon, far enough out to be almost entirely fog.
  group.add(makeTreeline(texture('treeline'), {
    radius: 104, height: 13, y: -1.6, repeat: 16, color: 0x7c86a0,
  }));
  group.add(makeMist(FIELD, {
    layers: 4, radius: 80, y: 0.35, spread: 1.4, seed: 5 + variant,
    opacity: 0.22 + variant * 0.035,
  }));

  // ---------------------------------------------------------- colliders
  const colliders = [
    // house
    aabb(H.x, H.z, H.w / 2 + 0.35, H.d / 2 + 0.35, hy, 4.2),
    aabb(FIELD_LAYOUT.stop.x, FIELD_LAYOUT.stop.z, 0.22, 0.22, 0, 2.4),
    aabb(FIELD_LAYOUT.stop.x + 1.5, FIELD_LAYOUT.stop.z, 0.8, 0.25, 0, 0.6),
  ];
  for (const [tx, tz] of treeSpots) colliders.push(aabb(tx, tz + dz, 0.35, 0.35, 0, 6));
  colliders.push(aabb(-13.5, -9, 0.35, 0.35, 0, 6));
  for (const p of poles) colliders.push(aabb(p.x, p.z, 0.25, 0.25, 0, 8));

  const litWin = lit.map((on, i) => on ? { x: H.x + (i - 1) * 3.3, y: winY, z: H.z + H.d / 2 + 0.7, r: 1.1 } : null)
    .filter(Boolean);
  const moths = litWin.length ? new Moths(houseGroup, litWin, { perCluster: 6, size: 0.05, seed: 23 }) : null;

  return {
    group, houseGroup, busGroup, occluders: occ, lights, colliders,
    update(dt, camera) { moths?.update(dt, camera); },
    groundAt: groundHeight,
    surfaceAt: (x, z) => {
      if (Math.abs(z - FIELD_LAYOUT.roadZ) < FIELD_LAYOUT.roadHalf) return 'road';
      if (Math.abs(z - FIELD_LAYOUT.roadZ) < FIELD_LAYOUT.roadHalf + 2.2) return 'gravel';
      if (z < 2 && z > H.z + 4 && pathDist(x, z) < 1.1) return 'dirt';
      return 'grass';
    },
    layout: { ...FIELD_LAYOUT, house: H },
    house,
    /**
     * Slide the house (and its trees, and its colliders) along Z.
     * Used when the approach needs to stop making sense.
     */
    moveHouse(delta) {
      houseGroup.position.z += delta;
      colliders[0].z0 += delta; colliders[0].z1 += delta;
      for (let i = 0; i < treeSpots.length; i++) {
        const c = colliders[3 + i];
        if (c) { c.z0 += delta; c.z1 += delta; }
      }
      H.z += delta;
    },
    fog: { color: FIELD.fog, density: fogDensity ?? FOG.field },
    bounds: B,
    spawn: { x: FIELD_LAYOUT.stop.x + 2.4, z: FIELD_LAYOUT.stop.z + 1.2, yaw: Math.PI },
    navGoal: { x: H.x + 6.0, z: H.z + 1.0 },
  };
}

function aabb(cx, cz, hx, hz, y0, h) {
  return { x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz, y0, y1: y0 + h };
}

/** A ribbon segment laid on the terrain - used for the dirt track. */
function quadStrip(b, x0, z0, x1, z1, w, hAt) {
  const dx = x1 - x0, dz = z1 - z0;
  const l = Math.hypot(dx, dz) || 1;
  const nx = -dz / l * w, nz = dx / l * w;
  const p = (x, z) => [x, hAt(x, z), z];
  b.quad(
    p(x0 - nx, z0 - nz), p(x0 + nx, z0 + nz),
    p(x1 + nx, z1 + nz), p(x1 - nx, z1 - nz),
    { subU: 2, subV: 2, uv0: [0, z0 / 2.2], uv1: [w * 2 / 2.2, z1 / 2.2] });
}
