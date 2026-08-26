import * as THREE from 'three';
import { tex, canvas, fill, rect, fbm, paintNoise, grain, makeRng, posterize, texFromCtx, label, maskPaint } from '../engine/tex.js';
import { psxMaterial, spriteMaterial } from '../engine/material.js';

/*
  Subliminal horror.
  ------------------------------------------------------------------
  Two mechanisms, both built on the same idea: the player should never
  be completely certain they saw anything.

  1. FLASHES - a full-screen image composited for one to three frames.
     At 60fps a two-frame flash is about 33ms, which registers as a
     feeling rather than an image. Deniable, and much nastier than a
     jump scare you can look at.

  2. THE WATCHER - a figure that only ever moves while it is off
     screen or occluded. It never chases and never touches you. It is
     simply nearer each time you turn around.
*/

// ------------------------------------------------------------ flash art
const FLASH = {};

FLASH.face = () => tex('fl_face', 128, (c, rng) => {
  c.clearRect(0, 0, 128, 128);
  // pale, slightly asymmetric head
  c.fillStyle = '#9c9488';
  c.beginPath(); c.ellipse(64, 66, 33, 44, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#7d766c';
  c.beginPath(); c.ellipse(64, 100, 25, 20, 0, 0, Math.PI * 2); c.fill();
  // sockets - deep, empty, uneven
  c.fillStyle = '#0a0908';
  c.beginPath(); c.ellipse(51, 58, 9, 12, 0.1, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(78, 60, 10, 13, -0.15, 0, Math.PI * 2); c.fill();
  // a single wet highlight in one socket only
  c.fillStyle = '#cfc8bc';
  c.fillRect(79, 57, 3, 3);
  // mouth, open too wide
  c.fillStyle = '#100e0c';
  c.beginPath(); c.ellipse(65, 92, 11, 16, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#3a342c';
  c.fillRect(56, 86, 19, 2);
  grain(c, 60, rng);
}, { posterize: true, levels: 10 });

FLASH.figure = () => tex('fl_figure', 128, (c, rng) => {
  fill(c, '#08070a');
  c.fillStyle = '#141218';
  const f = fbm(128, rng, { octaves: 3, base: 4 });
  paintNoise(c, f, 0x0a090c, 0x1c1a22, { contrast: 1 });
  // a standing figure, back to you
  c.fillStyle = '#020203';
  c.beginPath(); c.ellipse(64, 40, 13, 16, 0, 0, Math.PI * 2); c.fill();
  c.fillRect(46, 54, 36, 62);
  c.beginPath(); c.moveTo(46, 56); c.lineTo(36, 116); c.lineTo(46, 116); c.fill();
  c.beginPath(); c.moveTo(82, 56); c.lineTo(92, 116); c.lineTo(82, 116); c.fill();
  grain(c, 34, rng);
}, { posterize: true, levels: 8 });

FLASH.eye = () => tex('fl_eye', 128, (c, rng) => {
  fill(c, '#0b0a0c');
  c.fillStyle = '#b8b0a2';
  c.beginPath();
  c.moveTo(10, 64); c.quadraticCurveTo(64, 16, 118, 64);
  c.quadraticCurveTo(64, 112, 10, 64); c.fill();
  c.fillStyle = '#4a4438';
  c.beginPath(); c.arc(64, 64, 24, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#060505';
  c.beginPath(); c.arc(64, 64, 12, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#d8d2c4'; c.fillRect(56, 54, 5, 5);
  // veins
  c.strokeStyle = 'rgba(120,60,50,0.5)'; c.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    let x = 64 + Math.cos(i) * 26, y = 64 + Math.sin(i) * 16;
    c.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (rng() - 0.5) * 14; y += (rng() - 0.5) * 8; c.lineTo(x, y); }
    c.stroke();
  }
  grain(c, 40, rng);
}, { posterize: true, levels: 12 });

FLASH.static = () => tex('fl_static', 128, (c, rng) => {
  const img = c.getImageData(0, 0, 128, 128);
  const d = img.data;
  for (let i = 0; i < 128 * 128; i++) {
    const v = rng() > 0.5 ? 210 + rng() * 45 : rng() * 60;
    d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
}, { posterize: false });

FLASH.words = () => tex('fl_words', 128, (c, rng) => {
  fill(c, '#0a0a0c');
  label(c, 'みてる', 64, 50, { size: 34, color: '#c8c0b0', weight: 'bold' });
  label(c, 'ずっと', 64, 90, { size: 26, color: '#7a746a', weight: 'bold' });
  grain(c, 30, rng);
}, { posterize: true, levels: 8 });

FLASH.hall = () => tex('fl_hall', 128, (c, rng) => {
  fill(c, '#0d0b0a');
  // a corridor receding, with something at the far end
  for (let i = 6; i >= 0; i--) {
    const s = 12 + i * 8;
    const v = 10 + i * 5;
    c.fillStyle = `rgb(${v + 8},${v + 5},${v})`;
    c.fillRect(64 - s, 64 - s * 0.8, s * 2, s * 1.6);
  }
  c.fillStyle = '#000';
  c.fillRect(56, 52, 16, 30);
  c.fillStyle = '#2a2620';
  c.fillRect(60, 56, 3, 3); c.fillRect(66, 56, 3, 3);
  grain(c, 44, rng);
}, { posterize: true, levels: 10 });

FLASH.roomEmpty = () => tex('fl_room', 128, (c, rng) => {
  fill(c, '#141118');
  c.fillStyle = '#1e1a22'; c.fillRect(0, 78, 128, 50);
  c.fillStyle = '#2a2430'; c.fillRect(14, 34, 40, 44);
  c.fillStyle = '#0a0810'; c.fillRect(20, 40, 28, 32);
  // a figure standing in the corner, barely separable from the wall
  c.fillStyle = '#0e0c12';
  c.fillRect(96, 40, 14, 46);
  c.beginPath(); c.arc(103, 36, 7, 0, Math.PI * 2); c.fill();
  grain(c, 40, rng);
}, { posterize: true, levels: 10 });

let _flashCache = null;
export function flashTexture(name) {
  if (!_flashCache) _flashCache = {};
  if (!_flashCache[name]) _flashCache[name] = FLASH[name]();
  return _flashCache[name];
}
export const FLASH_NAMES = Object.keys(FLASH);

// ------------------------------------------------------------ director
export class Subliminal {
  constructor(renderer) {
    this.R = renderer;
    this.queue = [];
    this.framesLeft = 0;
    this.current = null;
    this.cooldown = 0;
    this.intensity = 0;      // 0..1 - how willing the game is to do this
    this.rng = makeRng(0xC0FFEE);
  }

  /** Show `name` for `frames` frames. mode 0 = replace, 1 = additive. */
  flash(name, { frames = 2, amount = 0.92, mode = 0 } = {}) {
    this.queue.push({ name, frames, amount, mode });
  }

  /** A short burst of tape damage, used at scene seams. */
  glitch(dur = 0.35, strength = 1) {
    this._glitch = { t: 0, dur, strength };
  }

  update(dt) {
    const u = this.R.u;
    if (this.cooldown > 0) this.cooldown -= dt;

    if (this.framesLeft > 0) {
      this.framesLeft--;
      if (this.framesLeft === 0) { u.uFlash.value = 0; this.current = null; }
    } else if (this.queue.length) {
      const q = this.queue.shift();
      u.tFlash.value = flashTexture(q.name);
      u.uFlash.value = q.amount;
      u.uFlashMode.value = q.mode;
      this.framesLeft = q.frames;
      this.current = q;
    }

    if (this._glitch) {
      const g = this._glitch;
      g.t += dt;
      const k = 1 - g.t / g.dur;
      if (k <= 0) {
        this._glitch = null;
        u.uJitterLines.value = 0;
        u.uPixelate.value = 1;
        u.uAberr.value = this.baseAberr ?? 0.6;
      } else {
        u.uJitterLines.value = k * g.strength;
        u.uPixelate.value = 1 + k * g.strength * 2.4;
        u.uAberr.value = (this.baseAberr ?? 0.6) + k * g.strength * 5;
      }
    }
  }

  /** Randomly fire a flash, weighted by intensity. Called each second. */
  maybe(names = ['face', 'figure', 'eye']) {
    if (this.cooldown > 0 || this.intensity <= 0) return false;
    if (this.rng() > this.intensity * 0.16) return false;
    const n = names[(this.rng() * names.length) | 0];
    this.flash(n, { frames: 1 + ((this.rng() * 2) | 0), amount: 0.55 + this.rng() * 0.4 });
    this.cooldown = 7 + this.rng() * 22;
    return true;
  }
}

// ------------------------------------------------------------ the watcher
const HUMANOID = () => tex('sil_person', 64, (c, rng) => {
  c.clearRect(0, 0, 64, 128);
  c.fillStyle = '#0a0a0e';
  // head
  c.beginPath(); c.ellipse(32, 16, 7.5, 9, 0, 0, Math.PI * 2); c.fill();
  // shoulders / torso, slightly narrow - reads as an adult, badly fed
  c.beginPath();
  c.moveTo(21, 27); c.lineTo(43, 27); c.lineTo(41, 74); c.lineTo(23, 74); c.fill();
  c.fillRect(19, 29, 5, 40);
  c.fillRect(40, 29, 5, 40);
  // legs
  c.fillRect(24, 74, 7, 50);
  c.fillRect(33, 74, 7, 50);
  // a faint rim so the silhouette separates from a dark field
  c.strokeStyle = 'rgba(60,60,72,0.55)'; c.lineWidth = 1;
  c.beginPath(); c.ellipse(32, 16, 7.5, 9, 0, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.moveTo(21, 27); c.lineTo(43, 27); c.lineTo(41, 74); c.lineTo(23, 74);
  c.closePath(); c.stroke();
}, { posterize: false, height: 128 });

export class Watcher {
  constructor(scene, opts = {}) {
    this.scene = scene;
    const t = HUMANOID();
    this.mat = spriteMaterial(t, { alphaTest: 0.4, emissive: 1, name: 'watcher' });
    const g = new THREE.PlaneGeometry(0.9, 1.8);
    const n = g.attributes.position.count;
    g.setAttribute('vcol', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    g.setAttribute('wind', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    g.translate(0, 0.9, 0);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.visible = false;
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);

    this.active = false;
    this.pos = new THREE.Vector3();
    this.dist = opts.startDist ?? 34;
    this.minDist = opts.minDist ?? 6;
    this.stepMin = opts.stepMin ?? 3.5;
    this.stepMax = opts.stepMax ?? 9;
    this.seenT = 0;
    this.onClose = opts.onClose ?? null;
    this.onSeen = opts.onSeen ?? null;
    this.groundAt = opts.groundAt ?? (() => 0);
    this.fovCos = Math.cos(0.62);
    this._wasVisible = false;
    this._tmp = new THREE.Vector3();
  }

  spawn(x, z, y = null) {
    this.pos.set(x, y ?? this.groundAt(x, z), z);
    this.mesh.position.copy(this.pos);
    this.mesh.visible = true;
    this.active = true;
    this._wasVisible = false;
  }

  hide() { this.active = false; this.mesh.visible = false; }

  /** Visible means: in front of the camera AND not behind geometry. */
  isSeen(player, world) {
    const dx = this.pos.x - player.pos.x;
    const dz = this.pos.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.01) return true;
    const f = player.forward(this._tmp);
    const dot = (dx / d) * f.x + (dz / d) * f.z;
    if (dot < this.fovCos) return false;
    if (world && !world.clearLine(
      player.pos.x, player.pos.y + player.eye, player.pos.z,
      this.pos.x, this.pos.y + 1.5, this.pos.z)) return false;
    return true;
  }

  update(dt, player, world) {
    if (!this.active) return;
    // always face the player, but only on the horizontal
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = Math.atan2(
      player.pos.x - this.pos.x, player.pos.z - this.pos.z);

    const seen = this.isSeen(player, world);
    if (seen) {
      this.seenT += dt;
      if (!this._wasVisible) this.onSeen?.(this);
      this._wasVisible = true;
    } else {
      if (this._wasVisible && this.seenT > 0.25) {
        // stepped closer the instant you looked away
        this.step(player);
      }
      this._wasVisible = false;
      this.seenT = 0;
    }
  }

  step(player) {
    const dx = player.pos.x - this.pos.x;
    const dz = player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const move = this.stepMin + Math.random() * (this.stepMax - this.stepMin);
    const nd = Math.max(this.minDist, d - move);
    // approach with a sideways drift so the line is never straight
    const ang = Math.atan2(dz, dx) + (Math.random() - 0.5) * 0.5;
    this.pos.x = player.pos.x - Math.cos(ang) * nd;
    this.pos.z = player.pos.z - Math.sin(ang) * nd;
    this.pos.y = this.groundAt(this.pos.x, this.pos.z);
    if (nd <= this.minDist + 0.01) this.onClose?.(this);
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
  }
}
