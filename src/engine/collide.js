/*
  Collision.
  ------------------------------------------------------------------
  Axis-aligned boxes plus a terrain height function. The player is a
  vertical cylinder resolved by push-out, iterated a few times so
  corners do not trap you. Deliberately simple: this is a walking
  simulator, not a physics showcase.
*/

export class World {
  constructor({ boxes = [], groundAt = null, bounds = null } = {}) {
    this.boxes = boxes.slice();
    this.groundAt = groundAt || (() => 0);
    this.bounds = bounds;   // {x0,x1,z0,z1}
  }

  add(box) { this.boxes.push(box); return this; }
  addBox(cx, cy, cz, w, h, d) {
    return this.add({
      x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2,
      y0: cy - h / 2, y1: cy + h / 2,
    });
  }
  clear() { this.boxes.length = 0; }

  /**
   * Slide `p` by (dx,dz). Boxes whose vertical span misses the body are
   * ignored, so you can walk under an eave and over a low step.
   */
  move(p, dx, dz, radius = 0.32, height = 1.7, step = 0.42) {
    let nx = p.x + dx, nz = p.z + dz;
    const feet = p.y;
    const head = p.y + height;

    for (let iter = 0; iter < 3; iter++) {
      let hit = false;
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        if (b.disabled) continue;
        if (b.y1 <= feet + step || b.y0 >= head) continue;
        const cx = Math.max(b.x0, Math.min(nx, b.x1));
        const cz = Math.max(b.z0, Math.min(nz, b.z1));
        const ox = nx - cx, oz = nz - cz;
        const d2 = ox * ox + oz * oz;
        if (d2 >= radius * radius) continue;
        hit = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          nx = cx + (ox / d) * radius;
          nz = cz + (oz / d) * radius;
        } else {
          // centre is inside the box: eject along the shallowest axis
          const dl = nx - b.x0, dr = b.x1 - nx, db = nz - b.z0, df = b.z1 - nz;
          const m = Math.min(dl, dr, db, df);
          if (m === dl) nx = b.x0 - radius;
          else if (m === dr) nx = b.x1 + radius;
          else if (m === db) nz = b.z0 - radius;
          else nz = b.z1 + radius;
        }
      }
      if (!hit) break;
    }

    if (this.bounds) {
      nx = Math.max(this.bounds.x0 + radius, Math.min(this.bounds.x1 - radius, nx));
      nz = Math.max(this.bounds.z0 + radius, Math.min(this.bounds.z1 - radius, nz));
    }
    p.x = nx; p.z = nz;
    return p;
  }

  /** Is this spot free? Used to validate scripted teleports. */
  free(x, z, y, radius = 0.32, height = 1.7) {
    for (const b of this.boxes) {
      if (b.disabled) continue;
      if (b.y1 <= y + 0.2 || b.y0 >= y + height) continue;
      const cx = Math.max(b.x0, Math.min(x, b.x1));
      const cz = Math.max(b.z0, Math.min(z, b.z1));
      if ((x - cx) ** 2 + (z - cz) ** 2 < radius * radius) return false;
    }
    return true;
  }

  /** Line-of-sight test against the boxes - used by the watcher AI. */
  clearLine(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return true;
    const steps = Math.max(2, Math.ceil(len / 0.6));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = ax + dx * t, y = ay + dy * t, z = az + dz * t;
      for (const b of this.boxes) {
        if (b.disabled || b.noOcclude) continue;
        if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > b.y0 && y < b.y1) return false;
      }
    }
    return true;
  }
}

/** Build a rectangular room's four walls as boxes. */
export function roomWalls(cx, cz, w, d, y0, h, t = 0.3) {
  return [
    { x0: cx - w / 2 - t, x1: cx + w / 2 + t, z0: cz - d / 2 - t, z1: cz - d / 2, y0, y1: y0 + h },
    { x0: cx - w / 2 - t, x1: cx + w / 2 + t, z0: cz + d / 2, z1: cz + d / 2 + t, y0, y1: y0 + h },
    { x0: cx - w / 2 - t, x1: cx - w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1: y0 + h },
    { x0: cx + w / 2, x1: cx + w / 2 + t, z0: cz - d / 2, z1: cz + d / 2, y0, y1: y0 + h },
  ];
}
