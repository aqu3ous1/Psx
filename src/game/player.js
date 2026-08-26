import * as THREE from 'three';

/*
  First-person controller.
  ------------------------------------------------------------------
  Walking pace is slow on purpose - the field takes about a minute to
  cross, and that minute is the whole point of the level.

  The controller can be driven by the script: locked, walked to a
  point, or turned to face something, which is how the scripted beats
  are staged without cutting to a separate camera.
*/

const EYE = 1.66;

export class Player {
  constructor({ input, audio, ui }) {
    this.input = input;
    this.audio = audio;
    this.ui = ui;

    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.eye = EYE;

    this.walkSpeed = 2.05;
    this.runSpeed = 3.5;
    this.accel = 14;
    this.damp = 11;

    this.bobPhase = 0;
    this.bobAmount = 0;
    this.stepDist = 0;
    this.stepLen = 0.78;
    this.surface = 'grass';

    // script control
    this.locked = false;
    this.canMove = true;
    this.canLook = true;
    this.lookTarget = null;      // THREE.Vector3
    this.lookSpeed = 2.2;
    this.walkTarget = null;      // {x,z,onArrive,speed}
    this.frozen = false;

    // state that the horror leans on
    this.fear = 0;               // 0..1, drives bob, fov, breathing
    this.staminaFx = 0;
    this.fovBase = 62;
    this.fov = 62;
    this.bobScale = 1;
    this.tiltZ = 0;
    this.extraPitch = 0;

    this.world = null;
    this.surfaceAt = null;
    this.groundAt = () => 0;
    this._stepSide = 1;
    this._breathT = 0;
  }

  setLevel({ world, groundAt, surfaceAt }) {
    this.world = world;
    this.groundAt = groundAt || (() => 0);
    this.surfaceAt = surfaceAt || (() => 'grass');
  }

  teleport(x, z, yaw = this.yaw, y = null) {
    this.pos.set(x, y ?? this.groundAt(x, z), z);
    this.yaw = yaw;
    this.pitch = 0;
    this.vel.set(0, 0, 0);
    this.walkTarget = null;
    this.lookTarget = null;
  }

  /** Turn to face a world point over time (script use). */
  lookAt(v, speed = 2.2) { this.lookTarget = v.clone ? v.clone() : new THREE.Vector3(v.x, v.y, v.z); this.lookSpeed = speed; }
  clearLookAt() { this.lookTarget = null; }

  /** Walk the body to a spot; resolves through collision like normal input. */
  walkTo(x, z, { speed = 1.5, onArrive = null, tol = 0.5 } = {}) {
    this.walkTarget = { x, z, speed, onArrive, tol };
  }

  update(dt) {
    const inp = this.input;

    // ---------------------------------------------------------- look
    if (this.canLook && !this.frozen) {
      const d = inp.takeLook();
      this.yaw -= d.x;
      this.pitch -= d.y;
    } else {
      inp.takeLook();
    }

    if (this.lookTarget) {
      const dx = this.lookTarget.x - this.pos.x;
      const dy = this.lookTarget.y - (this.pos.y + this.eye);
      const dz = this.lookTarget.z - this.pos.z;
      const tYaw = Math.atan2(-dx, -dz);
      const tPitch = Math.atan2(dy, Math.hypot(dx, dz));
      this.yaw = angleTo(this.yaw, tYaw, this.lookSpeed * dt);
      this.pitch += (tPitch - this.pitch) * Math.min(1, this.lookSpeed * dt);
    }
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch));

    // ---------------------------------------------------------- move
    let ax = 0, az = 0, speed = this.walkSpeed;
    if (this.walkTarget) {
      const dx = this.walkTarget.x - this.pos.x;
      const dz = this.walkTarget.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < this.walkTarget.tol) {
        const cb = this.walkTarget.onArrive;
        this.walkTarget = null;
        cb?.();
      } else {
        ax = dx / dist; az = dz / dist;
        speed = this.walkTarget.speed;
      }
    } else if (this.canMove && !this.frozen && !this.locked) {
      const m = inp.moveAxis();
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      // forward is -Z in view space
      ax = m.x * c - m.z * s;
      az = -m.x * s - m.z * c;
      if (inp.down('run')) speed = this.runSpeed;
    }

    const target = new THREE.Vector3(ax * speed, 0, az * speed);
    const k = 1 - Math.exp(-(target.lengthSq() > 0.001 ? this.accel : this.damp) * dt);
    this.vel.x += (target.x - this.vel.x) * k;
    this.vel.z += (target.z - this.vel.z) * k;

    const dx = this.vel.x * dt, dz = this.vel.z * dt;
    const moved = Math.hypot(dx, dz);
    if (this.world) this.world.move(this.pos, dx, dz, 0.34, 1.7);
    else { this.pos.x += dx; this.pos.z += dz; }
    this.pos.y = this.groundAt(this.pos.x, this.pos.z);

    // ---------------------------------------------------------- bob
    const spd = Math.hypot(this.vel.x, this.vel.z);
    this.bobAmount += (Math.min(1, spd / this.walkSpeed) - this.bobAmount) * Math.min(1, dt * 8);
    this.stepDist += moved;
    this.bobPhase += moved * (Math.PI / this.stepLen);
    if (this.stepDist >= this.stepLen) {
      this.stepDist -= this.stepLen;
      this._stepSide *= -1;
      if (this.surfaceAt) this.surface = this.surfaceAt(this.pos.x, this.pos.z) || this.surface;
      this.audio?.footstep(this.surface, {
        run: spd > this.walkSpeed * 1.2,
        pan: this._stepSide * 0.18,
      });
    }

    // ---------------------------------------------------------- fear
    this._breathT += dt * (1.1 + this.fear * 2.4);
    this.fov += (this.fovBase - this.fear * 3.2 - this.fov) * Math.min(1, dt * 2.2);
  }

  /** Write the current state into a camera. */
  applyTo(camera) {
    const bs = this.bobScale;
    const bobY = Math.sin(this.bobPhase * 2) * 0.030 * this.bobAmount * bs;
    const bobX = Math.sin(this.bobPhase) * 0.022 * this.bobAmount * bs;
    const breath = Math.sin(this._breathT) * (0.006 + this.fear * 0.020);
    const jitter = this.fear > 0.5 ? (Math.random() - 0.5) * 0.0016 * this.fear : 0;

    camera.rotation.order = 'YXZ';
    camera.position.set(
      this.pos.x + Math.cos(this.yaw) * bobX,
      this.pos.y + this.eye + bobY + breath,
      this.pos.z - Math.sin(this.yaw) * bobX,
    );
    camera.rotation.y = this.yaw + jitter;
    camera.rotation.x = this.pitch + this.extraPitch + jitter;
    camera.rotation.z = Math.sin(this.bobPhase) * 0.006 * this.bobAmount * bs + this.tiltZ;
    if (Math.abs(camera.fov - this.fov) > 0.01) {
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }
  }

  forward(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }
  eyePos(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.eye, this.pos.z); }
}

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

function angleTo(a, b, maxStep) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  if (Math.abs(d) <= maxStep) return b;
  return a + Math.sign(d) * maxStep;
}

/*
  Interactables.
  ------------------------------------------------------------------
  A flat list, scored by distance and by how close it is to the centre
  of the screen. No physics raycast: a forgiving cone feels far better
  in a game where you are often walking in near-darkness.
*/
export class Interactables {
  constructor() { this.list = []; }
  clear() { this.list.length = 0; }

  add(o) {
    const it = {
      x: o.x, y: o.y ?? 1.2, z: o.z,
      radius: o.radius ?? 2.0,
      label: o.label ?? 'Look',
      verb: o.verb ?? null,
      onUse: o.onUse ?? null,
      once: o.once ?? false,
      used: false,
      enabled: o.enabled ?? true,
      cone: o.cone ?? 0.55,
      priority: o.priority ?? 0,
      id: o.id ?? null,
      data: o.data ?? null,
    };
    this.list.push(it);
    return it;
  }
  remove(it) {
    const i = this.list.indexOf(it);
    if (i >= 0) this.list.splice(i, 1);
  }
  byId(id) { return this.list.find(i => i.id === id); }

  /**
   * Best candidate in front of the player, or null.
   *
   * The cone requirement relaxes as you get close. Without this, walking
   * right up to a sign puts it mostly ABOVE the view direction, the dot
   * product falls below the threshold, and the thing you are standing
   * in front of becomes impossible to interact with - which is
   * infuriating, and easy to miss until you watch someone play.
   */
  find(player) {
    const ex = player.pos.x, ey = player.pos.y + player.eye, ez = player.pos.z;
    const f = player.forward();
    let best = null, bestScore = -Infinity;
    for (const it of this.list) {
      if (!it.enabled || (it.once && it.used)) continue;
      const dx = it.x - ex, dy = it.y - ey, dz = it.z - ez;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > it.radius) continue;
      const dot = (dx * f.x + dy * f.y + dz * f.z) / (dist || 1);
      const need = it.cone * clamp01((dist - 0.7) / 1.5);
      if (dot < need) continue;
      // something not yet read wins over something already read
      const fresh = it.used ? 0 : 3;
      const score = it.priority * 10 + fresh + dot * 4 - dist * 0.35;
      if (score > bestScore) { bestScore = score; best = it; }
    }
    return best;
  }
}
