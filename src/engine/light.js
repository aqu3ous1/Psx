import * as THREE from 'three';

/*
  Offline vertex-lighting bake.
  ------------------------------------------------------------------
  PS1 hardware could not light a scene per pixel, so studios baked
  static light into vertex colours and shipped it in the model. We do
  the same, at level-build time, on the CPU - which buys us things the
  hardware never had: real shadow rays and hemisphere occlusion, all
  folded down into a single colour per vertex.

  The result is the difference between "untextured boxes with a torch on
  them" and a night scene that actually has pools of light in it.
*/

// ------------------------------------------------------- occluder set
const EPS = 1e-4;

export class Occluders {
  constructor(cell = 4) {
    this.boxes = [];       // [minx,miny,minz,maxx,maxy,maxz]
    this.cell = cell;
    this.grid = null;
  }

  addBox(cx, cy, cz, w, h, d) {
    this.boxes.push([cx - w / 2, cy - h / 2, cz - d / 2, cx + w / 2, cy + h / 2, cz + d / 2]);
    this.grid = null;
    return this;
  }
  addAABB(minx, miny, minz, maxx, maxy, maxz) {
    this.boxes.push([minx, miny, minz, maxx, maxy, maxz]);
    this.grid = null;
    return this;
  }

  /** Uniform grid over XZ - the scenes are all broadly horizontal. */
  buildGrid() {
    if (this.grid || this.boxes.length === 0) return;
    let minx = Infinity, minz = Infinity, maxx = -Infinity, maxz = -Infinity;
    for (const b of this.boxes) {
      if (b[0] < minx) minx = b[0];
      if (b[2] < minz) minz = b[2];
      if (b[3] > maxx) maxx = b[3];
      if (b[5] > maxz) maxz = b[5];
    }
    const c = this.cell;
    const nx = Math.max(1, Math.ceil((maxx - minx) / c) + 1);
    const nz = Math.max(1, Math.ceil((maxz - minz) / c) + 1);
    const cells = new Array(nx * nz);
    for (let i = 0; i < cells.length; i++) cells[i] = null;
    this.boxes.forEach((b, bi) => {
      const x0 = Math.max(0, Math.floor((b[0] - minx) / c));
      const x1 = Math.min(nx - 1, Math.floor((b[3] - minx) / c));
      const z0 = Math.max(0, Math.floor((b[2] - minz) / c));
      const z1 = Math.min(nz - 1, Math.floor((b[5] - minz) / c));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const k = z * nx + x;
        (cells[k] || (cells[k] = [])).push(bi);
      }
    });
    this.grid = { minx, minz, nx, nz, c, cells };
  }

  /** Any occluder along the segment? Walks the grid in XZ. */
  occluded(ox, oy, oz, dx, dy, dz, maxT) {
    if (this.boxes.length === 0) return false;
    this.buildGrid();
    const g = this.grid;
    // March the ray through XZ cells, testing each cell's boxes.
    const steps = Math.max(1, Math.ceil(maxT / g.c) * 2);
    const seen = _seen;
    _seenStamp++;
    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * maxT;
      const gx = Math.floor((ox + dx * t - g.minx) / g.c);
      const gz = Math.floor((oz + dz * t - g.minz) / g.c);
      if (gx < 0 || gz < 0 || gx >= g.nx || gz >= g.nz) continue;
      const list = g.cells[gz * g.nx + gx];
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const bi = list[i];
        if (seen[bi] === _seenStamp) continue;
        seen[bi] = _seenStamp;
        if (rayBox(this.boxes[bi], ox, oy, oz, dx, dy, dz, maxT)) return true;
      }
    }
    return false;
  }

  prepare() {
    _seen = new Int32Array(this.boxes.length);
    _seenStamp = 0;
    this.buildGrid();
  }
}

let _seen = new Int32Array(0);
let _seenStamp = 0;

function rayBox(b, ox, oy, oz, dx, dy, dz, maxT) {
  let t0 = EPS, t1 = maxT - EPS;
  // x
  if (Math.abs(dx) < 1e-8) { if (ox < b[0] || ox > b[3]) return false; }
  else {
    const inv = 1 / dx;
    let a = (b[0] - ox) * inv, bb = (b[3] - ox) * inv;
    if (a > bb) { const t = a; a = bb; bb = t; }
    if (a > t0) t0 = a; if (bb < t1) t1 = bb;
    if (t0 > t1) return false;
  }
  if (Math.abs(dy) < 1e-8) { if (oy < b[1] || oy > b[4]) return false; }
  else {
    const inv = 1 / dy;
    let a = (b[1] - oy) * inv, bb = (b[4] - oy) * inv;
    if (a > bb) { const t = a; a = bb; bb = t; }
    if (a > t0) t0 = a; if (bb < t1) t1 = bb;
    if (t0 > t1) return false;
  }
  if (Math.abs(dz) < 1e-8) { if (oz < b[2] || oz > b[5]) return false; }
  else {
    const inv = 1 / dz;
    let a = (b[2] - oz) * inv, bb = (b[5] - oz) * inv;
    if (a > bb) { const t = a; a = bb; bb = t; }
    if (a > t0) t0 = a; if (bb < t1) t1 = bb;
    if (t0 > t1) return false;
  }
  return true;
}

// ------------------------------------------------------- light types
export function pointLight(x, y, z, color, range, intensity = 1, opts = {}) {
  const c = new THREE.Color(color);
  return {
    type: 'point', x, y, z, range, intensity,
    r: c.r, g: c.g, b: c.b,
    shadow: opts.shadow !== false,
    wrap: opts.wrap ?? 0.25,
    ...opts,
  };
}
export function dirLight(dx, dy, dz, color, intensity = 1, opts = {}) {
  const c = new THREE.Color(color);
  const l = Math.hypot(dx, dy, dz) || 1;
  return {
    type: 'dir', x: dx / l, y: dy / l, z: dz / l, intensity,
    r: c.r, g: c.g, b: c.b,
    shadow: opts.shadow !== false,
    wrap: opts.wrap ?? 0.15,
    dist: opts.dist ?? 40,
    ...opts,
  };
}
/** Cone light - shop signs and street lamps throw down, not sideways. */
export function spotLight(x, y, z, dx, dy, dz, color, range, intensity = 1, opts = {}) {
  const l = pointLight(x, y, z, color, range, intensity, opts);
  const dl = Math.hypot(dx, dy, dz) || 1;
  l.type = 'spot';
  l.dx = dx / dl; l.dy = dy / dl; l.dz = dz / dl;
  l.cos = Math.cos((opts.angle ?? 0.9));
  l.soft = opts.soft ?? 0.35;
  return l;
}

// ------------------------------------------------------- the bake
const AO_DIRS = (() => {
  // 12 stratified hemisphere directions, reused for every vertex.
  const d = [];
  for (let i = 0; i < 12; i++) {
    const y = 0.15 + 0.85 * ((i + 0.5) / 12);
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963;                     // golden angle
    d.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return d;
})();

/**
 * Bake lighting into a geometry's `vcol` attribute (multiplied onto
 * whatever albedo tint the builder wrote).
 *
 *  sky / ground : hemisphere ambient, keyed off the vertex normal
 *  lights       : point / dir / spot, optionally shadow-traced
 *  ao           : { occluders, radius, strength }
 */
export function bakeLights(geometry, {
  sky = 0x1a1f30, ground = 0x07070c, skyIntensity = 1,
  lights = [], occluders = null, ao = null, matrix = null,
  clamp = 2.2, minLight = 0,
} = {}) {
  const pos = geometry.attributes.position;
  const nrm = geometry.attributes.normal;
  const col = geometry.attributes.vcol;
  if (!col) return geometry;

  const skyC = new THREE.Color(sky), grdC = new THREE.Color(ground);
  const n = pos.count;
  const P = new THREE.Vector3(), N = new THREE.Vector3();
  const aoOcc = ao?.occluders ?? occluders;
  const aoRadius = ao?.radius ?? 3.5;
  const aoStrength = ao?.strength ?? 0.55;
  if (occluders) occluders.prepare();
  if (aoOcc && aoOcc !== occluders) aoOcc.prepare();

  for (let i = 0; i < n; i++) {
    P.fromBufferAttribute(pos, i);
    N.fromBufferAttribute(nrm, i);
    if (matrix) { P.applyMatrix4(matrix); N.transformDirection(matrix); }

    // --- hemisphere ambient ---
    const up = N.y * 0.5 + 0.5;
    let r = (grdC.r + (skyC.r - grdC.r) * up) * skyIntensity;
    let g = (grdC.g + (skyC.g - grdC.g) * up) * skyIntensity;
    let b = (grdC.b + (skyC.b - grdC.b) * up) * skyIntensity;

    // --- ambient occlusion ---
    if (aoOcc && aoStrength > 0) {
      let hits = 0;
      // build a basis around the normal
      const [tx, ty, tz, bx, by, bz] = basis(N);
      for (let k = 0; k < AO_DIRS.length; k++) {
        const d = AO_DIRS[k];
        const dx = tx * d[0] + N.x * d[1] + bx * d[2];
        const dy = ty * d[0] + N.y * d[1] + by * d[2];
        const dz = tz * d[0] + N.z * d[1] + bz * d[2];
        if (aoOcc.occluded(P.x + N.x * 0.02, P.y + N.y * 0.02, P.z + N.z * 0.02,
          dx, dy, dz, aoRadius)) hits++;
      }
      const occ = 1 - aoStrength * (hits / AO_DIRS.length);
      r *= occ; g *= occ; b *= occ;
    }

    // --- direct lights ---
    for (let li = 0; li < lights.length; li++) {
      const L = lights[li];
      let dx, dy, dz, dist, att;
      if (L.type === 'dir') {
        dx = L.x; dy = L.y; dz = L.z; dist = L.dist; att = 1;
      } else {
        dx = L.x - P.x; dy = L.y - P.y; dz = L.z - P.z;
        dist = Math.hypot(dx, dy, dz);
        if (dist > L.range) continue;
        dx /= dist; dy /= dist; dz /= dist;
        att = 1 - dist / L.range;
        att *= att;
        if (L.type === 'spot') {
          const cd = -(dx * L.dx + dy * L.dy + dz * L.dz);
          if (cd < L.cos) continue;
          att *= smoothstep(L.cos, L.cos + L.soft, cd);
        }
      }
      let ndl = N.x * dx + N.y * dy + N.z * dz;
      ndl = (ndl + L.wrap) / (1 + L.wrap);
      if (ndl <= 0) continue;
      if (L.shadow && occluders && occluders.occluded(
        P.x + N.x * 0.05, P.y + N.y * 0.05, P.z + N.z * 0.05, dx, dy, dz, dist)) continue;
      const f = ndl * att * L.intensity;
      r += L.r * f; g += L.g * f; b += L.b * f;
    }

    if (minLight > 0) { r = Math.max(r, minLight); g = Math.max(g, minLight); b = Math.max(b, minLight); }

    col.setXYZ(i,
      Math.min(clamp, col.getX(i) * r),
      Math.min(clamp, col.getY(i) * g),
      Math.min(clamp, col.getZ(i) * b));
  }
  col.needsUpdate = true;
  return geometry;
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function basis(N) {
  // any orthonormal pair perpendicular to N
  let ax = 0, ay = 0, az = 0;
  if (Math.abs(N.y) < 0.9) { ay = 1; } else { ax = 1; }
  let tx = ay * N.z - az * N.y;
  let ty = az * N.x - ax * N.z;
  let tz = ax * N.y - ay * N.x;
  const tl = Math.hypot(tx, ty, tz) || 1;
  tx /= tl; ty /= tl; tz /= tl;
  const bx = N.y * tz - N.z * ty;
  const by = N.z * tx - N.x * tz;
  const bz = N.x * ty - N.y * tx;
  return [tx, ty, tz, bx, by, bz];
}

/** Multiply a flat tint over every vertex colour - fast mood shifts. */
export function tintGeometry(geometry, r, g, b) {
  const col = geometry.attributes.vcol;
  for (let i = 0; i < col.count; i++) {
    col.setXYZ(i, col.getX(i) * r, col.getY(i) * g, col.getZ(i) * b);
  }
  col.needsUpdate = true;
  return geometry;
}
