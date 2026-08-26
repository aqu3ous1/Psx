import * as THREE from 'three';

/*
  Low-poly mesh builder.
  ------------------------------------------------------------------
  A tiny immediate-mode modeller with a transform stack. Everything in
  the game - buildings, furniture, the bus, the house - is authored
  through this, which keeps polygon budgets honest and means all
  geometry arrives with the custom `vcol` / `wind` attributes the PSX
  shader expects.

  Surfaces get subdivided on purpose: per-vertex lighting has nothing
  to say about a wall that is two triangles, so walls and floors carry
  a modest grid. That is exactly what PS1-era artists did.
*/

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();

export class Builder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.col = [];
    this.wnd = [];
    this.idx = [];
    this.count = 0;
    this.mat = new THREE.Matrix4();
    this.stack = [];
    this.color = [1, 1, 1];
    this.wind = 0;
    this.uvScale = 1;       // world units per texture repeat
    this.uvOffset = [0, 0];
  }

  // ---------------------------------------------------------- transform
  push() { this.stack.push(this.mat.clone()); return this; }
  pop() { this.mat = this.stack.pop() || new THREE.Matrix4(); return this; }
  translate(x, y, z) { this.mat.multiply(_m.makeTranslation(x, y, z)); return this; }
  rotateY(a) { this.mat.multiply(_m.makeRotationY(a)); return this; }
  rotateX(a) { this.mat.multiply(_m.makeRotationX(a)); return this; }
  rotateZ(a) { this.mat.multiply(_m.makeRotationZ(a)); return this; }
  scale(x, y = x, z = x) { this.mat.multiply(_m.makeScale(x, y, z)); return this; }
  setColor(r, g, b) { this.color = [r, g, b]; return this; }
  setColorHex(hex, mul = 1) {
    this.color = [((hex >> 16) & 255) / 255 * mul, ((hex >> 8) & 255) / 255 * mul, (hex & 255) / 255 * mul];
    return this;
  }
  setWind(w) { this.wind = w; return this; }
  setUvScale(s) { this.uvScale = s; return this; }

  // ---------------------------------------------------------- primitives
  vert(x, y, z, nx, ny, nz, u, v) {
    _v.set(x, y, z).applyMatrix4(this.mat);
    this.pos.push(_v.x, _v.y, _v.z);
    _v.set(nx, ny, nz).transformDirection(this.mat);
    this.nrm.push(_v.x, _v.y, _v.z);
    this.uv.push(u, v);
    this.col.push(this.color[0], this.color[1], this.color[2]);
    this.wnd.push(this.wind);
    return this.count++;
  }

  tri(a, b, c) { this.idx.push(a, b, c); return this; }

  /**
   * Subdivided quad from four corners (CCW seen from the front).
   * uv0/uv1 give the UV rectangle; `sub` divides both axes.
   */
  quad(p0, p1, p2, p3, opts = {}) {
    const { sub = 1, uv0 = [0, 0], uv1 = [1, 1], flip = false } = opts;
    const su = opts.subU ?? sub, sv = opts.subV ?? sub;

    // normal from the corner triangle
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }

    const base = this.count;
    for (let j = 0; j <= sv; j++) {
      const tv = j / sv;
      for (let i = 0; i <= su; i++) {
        const tu = i / su;
        // bilinear across the quad
        const x = (p0[0] * (1 - tu) + p1[0] * tu) * (1 - tv) + (p3[0] * (1 - tu) + p2[0] * tu) * tv;
        const y = (p0[1] * (1 - tu) + p1[1] * tu) * (1 - tv) + (p3[1] * (1 - tu) + p2[1] * tu) * tv;
        const z = (p0[2] * (1 - tu) + p1[2] * tu) * (1 - tv) + (p3[2] * (1 - tu) + p2[2] * tu) * tv;
        const u = uv0[0] + (uv1[0] - uv0[0]) * tu;
        const v = uv0[1] + (uv1[1] - uv0[1]) * tv;
        this.vert(x, y, z, nx, ny, nz, u, v);
      }
    }
    for (let j = 0; j < sv; j++) {
      for (let i = 0; i < su; i++) {
        const a = base + j * (su + 1) + i;
        const b = a + 1;
        const c = a + su + 1;
        const d = c + 1;
        if (flip) { this.tri(a, c, b); this.tri(b, c, d); }
        else { this.tri(a, b, c); this.tri(b, d, c); }
      }
    }
    return this;
  }

  /**
   * Axis-aligned box in local space, centred on the origin unless
   * `anchor` shifts it. `faces` can disable sides you will never see -
   * culling invisible geometry by hand is very much the era's spirit.
   */
  box(w, h, d, opts = {}) {
    const {
      sub = 1, uvScale = this.uvScale, faces = null, anchor = [0, 0, 0],
      uvRect = null, inward = false,
    } = opts;
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const ox = anchor[0] * hw, oy = anchor[1] * hh, oz = anchor[2] * hd;
    const X0 = -hw + ox, X1 = hw + ox;
    const Y0 = -hh + oy, Y1 = hh + oy;
    const Z0 = -hd + oz, Z1 = hd + oz;

    const uvFor = (a, b) => uvRect
      ? { uv0: [uvRect[0], uvRect[1]], uv1: [uvRect[2], uvRect[3]] }
      : { uv0: [0, 0], uv1: [a / uvScale, b / uvScale] };
    const S = (a, b) => ({
      subU: Math.max(1, Math.min(8, Math.round(a * sub))),
      subV: Math.max(1, Math.min(8, Math.round(b * sub))),
    });
    const want = (k) => !faces || faces[k] !== false;
    const f = inward;

    // +Z / -Z
    if (want('front')) this.quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1],
      { ...uvFor(w, h), ...S(w, h), flip: f });
    if (want('back')) this.quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0],
      { ...uvFor(w, h), ...S(w, h), flip: f });
    // +X / -X
    if (want('right')) this.quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1],
      { ...uvFor(d, h), ...S(d, h), flip: f });
    if (want('left')) this.quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0],
      { ...uvFor(d, h), ...S(d, h), flip: f });
    // +Y / -Y
    if (want('top')) this.quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0],
      { ...uvFor(w, d), ...S(w, d), flip: f });
    if (want('bottom')) this.quad([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1],
      { ...uvFor(w, d), ...S(w, d), flip: f });
    return this;
  }

  /** Horizontal plane on the XZ axis, centred, facing +Y (or -Y). */
  ground(w, d, opts = {}) {
    const { sub = 1, uvScale = this.uvScale, y = 0, down = false } = opts;
    const hw = w / 2, hd = d / 2;
    const su = Math.max(1, Math.min(64, Math.round(w * sub)));
    const sv = Math.max(1, Math.min(64, Math.round(d * sub)));
    const p = down
      ? [[-hw, y, -hd], [hw, y, -hd], [hw, y, hd], [-hw, y, hd]]
      : [[-hw, y, hd], [hw, y, hd], [hw, y, -hd], [-hw, y, -hd]];
    return this.quad(p[0], p[1], p[2], p[3], {
      subU: su, subV: sv, uv0: [0, 0], uv1: [w / uvScale, d / uvScale],
    });
  }

  /** Vertical plane facing +Z. */
  wall(w, h, opts = {}) {
    const { sub = 1, uvScale = this.uvScale, uvRect = null, doubleSided = false } = opts;
    const hw = w / 2, hh = h / 2;
    const uv = uvRect
      ? { uv0: [uvRect[0], uvRect[1]], uv1: [uvRect[2], uvRect[3]] }
      : { uv0: [0, 0], uv1: [w / uvScale, h / uvScale] };
    const su = Math.max(1, Math.min(24, Math.round(w * sub)));
    const sv = Math.max(1, Math.min(24, Math.round(h * sub)));
    this.quad([-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0], { subU: su, subV: sv, ...uv });
    if (doubleSided) {
      this.quad([hw, -hh, 0], [-hw, -hh, 0], [-hw, hh, 0], [hw, hh, 0],
        { subU: su, subV: sv, ...uv, });
    }
    return this;
  }

  /** Gable roof: a triangular prism lying along X, ridge at +Y. */
  gable(w, h, d, opts = {}) {
    const { uvScale = this.uvScale, overhang = 0, sub = 1 } = opts;
    const hw = w / 2 + overhang, hd = d / 2 + overhang;
    const slope = Math.hypot(h, hd);
    const su = Math.max(1, Math.round(w * sub));
    const sv = Math.max(1, Math.round(slope * sub));
    // two slopes
    this.quad([-hw, 0, hd], [hw, 0, hd], [hw, h, 0], [-hw, h, 0],
      { subU: su, subV: sv, uv0: [0, 0], uv1: [w / uvScale, slope / uvScale] });
    this.quad([hw, 0, -hd], [-hw, 0, -hd], [-hw, h, 0], [hw, h, 0],
      { subU: su, subV: sv, uv0: [0, 0], uv1: [w / uvScale, slope / uvScale] });
    // gable ends
    const tri = (sx) => {
      const a = this.vert(sx * hw, 0, hd, sx, 0, 0, 0, 0);
      const b = this.vert(sx * hw, 0, -hd, sx, 0, 0, d / uvScale, 0);
      const c = this.vert(sx * hw, h, 0, sx, 0, 0, d / uvScale / 2, h / uvScale);
      if (sx > 0) this.tri(a, b, c); else this.tri(b, a, c);
    };
    tri(1); tri(-1);
    return this;
  }

  /** Hip roof - the four-sided pyramid-ish roof on the field house. */
  hipRoof(w, h, d, ridge = 0.4, opts = {}) {
    const { uvScale = this.uvScale, overhang = 0 } = opts;
    const hw = w / 2 + overhang, hd = d / 2 + overhang;
    const rw = (w / 2) * ridge;
    const U = 1 / uvScale;
    // front & back slopes (trapezoids)
    this.quad([-hw, 0, hd], [hw, 0, hd], [rw, h, 0], [-rw, h, 0],
      { subU: 4, subV: 2, uv0: [0, 0], uv1: [w * U, Math.hypot(h, hd) * U] });
    this.quad([hw, 0, -hd], [-hw, 0, -hd], [-rw, h, 0], [rw, h, 0],
      { subU: 4, subV: 2, uv0: [0, 0], uv1: [w * U, Math.hypot(h, hd) * U] });
    // side triangles
    const side = (sx) => {
      const a = this.vert(sx * hw, 0, sx * hd, sx, 0.4, 0, 0, 0);
      const b = this.vert(sx * hw, 0, -sx * hd, sx, 0.4, 0, d * U, 0);
      const c = this.vert(sx * rw, h, 0, sx, 0.4, 0, d * U * 0.5, h * U);
      if (sx > 0) this.tri(a, b, c); else this.tri(b, a, c);
    };
    side(1); side(-1);
    return this;
  }

  /** N-sided prism along Y. Used for poles, cans, trunks. */
  cylinder(r, h, seg = 6, opts = {}) {
    const { uvScale = this.uvScale, cap = true, taper = 1, uvRect = null } = opts;
    const base = this.count;
    const circ = 2 * Math.PI * r;
    for (let j = 0; j <= 1; j++) {
      const rr = r * (j === 1 ? taper : 1);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        const u = uvRect ? uvRect[0] + (uvRect[2] - uvRect[0]) * (i / seg) : (i / seg) * circ / uvScale;
        const v = uvRect ? uvRect[1] + (uvRect[3] - uvRect[1]) * j : (j * h) / uvScale;
        this.vert(x, j * h, z, Math.cos(a), 0, Math.sin(a), u, v);
      }
    }
    for (let i = 0; i < seg; i++) {
      const a = base + i, b = a + 1;
      const c = base + (seg + 1) + i, d = c + 1;
      this.tri(a, b, c); this.tri(b, d, c);
    }
    if (cap) {
      const topC = this.vert(0, h, 0, 0, 1, 0, 0.5, 0.5);
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, a2 = ((i + 1) / seg) * Math.PI * 2;
        const rr = r * taper;
        const p1 = this.vert(Math.cos(a) * rr, h, Math.sin(a) * rr, 0, 1, 0, 0, 0);
        const p2 = this.vert(Math.cos(a2) * rr, h, Math.sin(a2) * rr, 0, 1, 0, 1, 0);
        this.tri(topC, p1, p2);
      }
    }
    return this;
  }

  /** Merge another builder's contents through the current transform. */
  merge(other) {
    const off = this.count;
    for (let i = 0; i < other.pos.length; i += 3) {
      _v.set(other.pos[i], other.pos[i + 1], other.pos[i + 2]).applyMatrix4(this.mat);
      this.pos.push(_v.x, _v.y, _v.z);
      _v.set(other.nrm[i], other.nrm[i + 1], other.nrm[i + 2]).transformDirection(this.mat);
      this.nrm.push(_v.x, _v.y, _v.z);
    }
    for (const u of other.uv) this.uv.push(u);
    for (const c of other.col) this.col.push(c);
    for (const w of other.wnd) this.wnd.push(w);
    for (const i of other.idx) this.idx.push(i + off);
    this.count += other.count;
    return this;
  }

  get empty() { return this.count === 0; }

  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('vcol', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('wind', new THREE.Float32BufferAttribute(this.wnd, 1));
    g.setIndex(this.idx.length > 65535
      ? new THREE.Uint32BufferAttribute(this.idx, 1)
      : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** Convenience: run a builder callback and return a finished geometry. */
export function build(fn) {
  const b = new Builder();
  fn(b);
  return b.toGeometry();
}

/**
 * Undulating ground patch. `height(x,z)` and `tint(x,z)->[r,g,b]` let a
 * level paint its terrain in one pass; the reference photographs both
 * show grass mottled with dirt, which is pure vertex-colour work.
 */
export function terrain(b, w, d, segX, segZ, height, tint, uvScale = 4) {
  const base = b.count;
  for (let j = 0; j <= segZ; j++) {
    for (let i = 0; i <= segX; i++) {
      const x = (i / segX - 0.5) * w;
      const z = (j / segZ - 0.5) * d;
      const y = height ? height(x, z) : 0;
      if (tint) { const c = tint(x, z, y); b.setColor(c[0], c[1], c[2]); }
      // finite-difference normal keeps lighting believable on slopes
      let nx = 0, nz = 0;
      if (height) {
        const e = Math.max(w / segX, 0.5);
        nx = (height(x - e, z) - height(x + e, z)) / (2 * e);
        nz = (height(x, z - e) - height(x, z + e)) / (2 * e);
      }
      const nl = Math.hypot(nx, 1, nz);
      b.vert(x, y, z, nx / nl, 1 / nl, nz / nl, x / uvScale, z / uvScale);
    }
  }
  for (let j = 0; j < segZ; j++) {
    for (let i = 0; i < segX; i++) {
      const a = base + j * (segX + 1) + i;
      const bb = a + 1, c = a + segX + 1, dd = c + 1;
      b.tri(a, c, bb); b.tri(bb, c, dd);
    }
  }
  b.setColor(1, 1, 1);
  return b;
}
