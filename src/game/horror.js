import * as THREE from 'three';
import { tex, canvas, fill, rect, fbm, paintNoise, grain, makeRng, posterize, texFromCtx, label, maskPaint, speckle } from '../engine/tex.js';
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
/*
  These are shown for one to three frames, so they are built the way a
  frame of damaged tape looks rather than the way an illustration looks:
  no clean outlines, no centred subject on a flat plate. Everything is
  cropped, off-centre, eaten into by noise and pushed through a heavy
  vignette, so that what registers is a shape rather than a picture.
*/
const FLASH = {};

/** Irregular blob path - the opposite of an ellipse, which reads as a logo. */
function blob(c, cx, cy, rx, ry, rng, rough = 0.22, steps = 22) {
  c.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const k = 1 + (Math.sin(a * 3.1 + rng() * 0.2) * 0.5 + (rng() - 0.5)) * rough;
    const x = cx + Math.cos(a) * rx * k;
    const y = cy + Math.sin(a) * ry * k;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.closePath();
  c.fill();
}

/** Darken the frame edges hard, so nothing reads as a centred sticker. */
function vignetteHard(c, strength = 0.9, inner = 0.34) {
  const s = c.canvas.width, h = c.canvas.height;
  const g = c.createRadialGradient(s * 0.5, h * 0.46, s * inner, s * 0.5, h * 0.5, s * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.65, `rgba(0,0,0,${strength * 0.55})`);
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  c.fillStyle = g;
  c.fillRect(0, 0, s, h);
}

FLASH.face = () => tex('fl_face', 128, (c, rng) => {
  // ground: not flat black, but a dim room with something in it
  const f = fbm(128, rng, { octaves: 4, base: 4 });
  paintNoise(c, f, 0x07070a, 0x1a1820, { contrast: 1.4 });

  // head, off-centre and cropped by the bottom edge
  const cx = 58, cy = 62;
  c.fillStyle = '#8e887c';
  blob(c, cx, cy, 30, 40, rng, 0.16);
  // the plane of the face is lit from one side only
  c.fillStyle = 'rgba(20,18,18,0.55)';
  c.beginPath(); c.moveTo(cx + 6, 14); c.lineTo(112, 14); c.lineTo(112, 116); c.lineTo(cx + 14, 116);
  c.closePath(); c.fill();

  // sockets: not eyes, holes. Different sizes, neither quite level.
  c.fillStyle = '#050506';
  blob(c, cx - 12, cy - 11, 9, 11, rng, 0.35);
  blob(c, cx + 14, cy - 8, 11, 13, rng, 0.35);
  // one wet highlight, in one socket only
  c.fillStyle = '#b8b0a2'; c.fillRect(cx + 16, cy - 11, 3, 2);

  // mouth: open far too wide, and too low on the face
  c.fillStyle = '#040405';
  blob(c, cx + 2, cy + 27, 10, 15, rng, 0.4);

  // eat the silhouette with the background so the edge is never clean
  const f2 = fbm(128, rng, { octaves: 3, base: 9 });
  maskPaint(c, f2, 0x0a0a0c, { threshold: 0.60, softness: 0.08, alpha: 0.85 });

  vignetteHard(c, 0.95, 0.24);
  grain(c, 78, rng);
}, { posterize: true, levels: 7 });

FLASH.figure = () => tex('fl_figure', 128, (c, rng) => {
  // a doorway of dim light with someone standing in it, back turned
  const f = fbm(128, rng, { octaves: 4, base: 5 });
  paintNoise(c, f, 0x050508, 0x14131a, { contrast: 1.3 });
  const g = c.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#2e2a30'); g.addColorStop(1, '#191720');
  c.fillStyle = g;
  c.fillRect(38, 6, 54, 122);
  c.fillStyle = 'rgba(0,0,0,0.5)';
  c.fillRect(38, 6, 4, 122); c.fillRect(88, 6, 4, 122);

  c.fillStyle = '#030304';
  blob(c, 63, 34, 12, 14, rng, 0.14);                 // head
  c.beginPath();
  c.moveTo(48, 47); c.lineTo(78, 47); c.lineTo(82, 128); c.lineTo(44, 128);
  c.closePath(); c.fill();                             // body, widening to frame edge
  c.fillRect(43, 50, 6, 44); c.fillRect(77, 50, 6, 44); // arms held flat at the sides

  const f2 = fbm(128, rng, { octaves: 3, base: 11 });
  maskPaint(c, f2, 0x090910, { threshold: 0.66, softness: 0.08, alpha: 0.6 });
  vignetteHard(c, 0.85, 0.3);
  grain(c, 52, rng);
}, { posterize: true, levels: 7 });

FLASH.eye = () => tex('fl_eye', 128, (c, rng) => {
  // cropped hard: the eye runs off both edges of the frame
  const f = fbm(128, rng, { octaves: 4, base: 6 });
  paintNoise(c, f, 0x08070a, 0x1c1a1e, { contrast: 1.2 });

  c.fillStyle = '#a9a294';
  c.beginPath();
  c.moveTo(-10, 68); c.quadraticCurveTo(64, 6, 138, 62);
  c.quadraticCurveTo(64, 120, -10, 68); c.fill();
  // lid shadow across the top
  c.fillStyle = 'rgba(18,16,16,0.55)';
  c.beginPath();
  c.moveTo(-10, 68); c.quadraticCurveTo(64, 6, 138, 62);
  c.lineTo(138, 30); c.lineTo(-10, 36); c.fill();

  c.fillStyle = '#3f3a30';
  blob(c, 66, 66, 26, 26, rng, 0.10);
  c.fillStyle = '#040404';
  blob(c, 66, 66, 13, 13, rng, 0.12);
  c.fillStyle = '#cdc6b8'; c.fillRect(56, 55, 5, 4);

  c.strokeStyle = 'rgba(126,58,48,0.55)'; c.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    c.beginPath();
    let x = 66 + Math.cos(i * 1.7) * 30, y = 66 + Math.sin(i * 1.7) * 17;
    c.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (rng() - 0.5) * 16; y += (rng() - 0.5) * 8; c.lineTo(x, y); }
    c.stroke();
  }
  vignetteHard(c, 0.9, 0.3);
  grain(c, 64, rng);
}, { posterize: true, levels: 8 });

FLASH.static = () => tex('fl_static', 128, (c, rng) => {
  const img = c.getImageData(0, 0, 128, 128);
  const d = img.data;
  for (let y = 0; y < 128; y++) {
    // horizontal coherence, so it reads as tape rather than salt and pepper
    let run = 0, val = 0;
    for (let x = 0; x < 128; x++) {
      if (run <= 0) { run = 1 + ((rng() * 5) | 0); val = rng() > 0.5 ? 190 + rng() * 65 : rng() * 70; }
      run--;
      const o = (y * 128 + x) * 4;
      d[o] = val * 0.92; d[o + 1] = val * 0.96; d[o + 2] = val; d[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  for (let y = 0; y < 128; y += 2) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, y, 128, 1); }
}, { posterize: false });

FLASH.words = () => tex('fl_words', 128, (c, rng) => {
  const f = fbm(128, rng, { octaves: 3, base: 5 });
  paintNoise(c, f, 0x060608, 0x141218, { contrast: 1.2 });
  label(c, 'みてる', 60, 52, { size: 38, color: '#b8b0a0', weight: 'bold' });
  label(c, 'ずっと', 70, 92, { size: 27, color: '#6e685e', weight: 'bold' });
  const f2 = fbm(128, rng, { octaves: 3, base: 10 });
  maskPaint(c, f2, 0x08080a, { threshold: 0.62, softness: 0.1, alpha: 0.7 });
  vignetteHard(c, 0.85, 0.3);
  grain(c, 56, rng);
}, { posterize: true, levels: 6 });

FLASH.hall = () => tex('fl_hall', 128, (c, rng) => {
  // a corridor receding, with a shape at the far end
  const f = fbm(128, rng, { octaves: 4, base: 5 });
  paintNoise(c, f, 0x060507, 0x161318, { contrast: 1.2 });
  for (let i = 7; i >= 0; i--) {
    const s = 10 + i * 8.5;
    const v = 9 + i * 4.5;
    c.fillStyle = `rgb(${(v + 9) | 0},${(v + 6) | 0},${v | 0})`;
    c.fillRect(62 - s, 60 - s * 0.85, s * 2, s * 1.7);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fillRect(62 - s, 60 - s * 0.85, s * 2, 2);
  }
  c.fillStyle = '#020202';
  blob(c, 62, 56, 8, 10, rng, 0.2);
  c.fillRect(54, 64, 16, 34);
  vignetteHard(c, 0.92, 0.26);
  grain(c, 60, rng);
}, { posterize: true, levels: 7 });

FLASH.roomEmpty = () => tex('fl_room', 128, (c, rng) => {
  const f = fbm(128, rng, { octaves: 4, base: 4 });
  paintNoise(c, f, 0x0b0a10, 0x1e1a24, { contrast: 1.2 });
  c.fillStyle = '#16131c'; c.fillRect(0, 82, 128, 46);
  c.fillStyle = '#241f2c'; c.fillRect(10, 30, 44, 52);
  c.fillStyle = '#050409'; c.fillRect(16, 36, 32, 40);
  // the corner one, only just separable from the wall
  c.fillStyle = '#100d15';
  blob(c, 104, 38, 8, 10, rng, 0.18);
  c.fillRect(96, 48, 16, 44);
  vignetteHard(c, 0.9, 0.3);
  grain(c, 58, rng);
}, { posterize: true, levels: 7 });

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
/*
  The watcher's silhouette.

  Drawn tall and slightly wrong rather than as a neat symmetrical
  pictogram: the shoulders slope, the head sits a touch forward, the
  arms hang past where they should stop, and the outline is eaten by
  noise so it never reads as a cut-out sticker at distance.
*/
const HUMANOID = () => tex('sil_person', 64, (c, rng) => {
  c.clearRect(0, 0, 64, 128);

  const paint = (col) => {
    c.fillStyle = col;
    // head, pushed forward and off the centre line
    c.beginPath(); c.ellipse(31, 15, 7, 9.5, 0.06, 0, Math.PI * 2); c.fill();
    // neck
    c.fillRect(28, 22, 6, 6);
    // torso: shoulders sloped, waist narrow, hips slightly turned
    c.beginPath();
    c.moveTo(20, 30); c.lineTo(43, 28);
    c.lineTo(41, 58); c.lineTo(39, 78);
    c.lineTo(24, 78); c.lineTo(22, 58);
    c.closePath(); c.fill();
    // arms, hanging long
    c.beginPath();
    c.moveTo(19, 31); c.lineTo(24, 31); c.lineTo(26, 82); c.lineTo(20, 84);
    c.closePath(); c.fill();
    c.beginPath();
    c.moveTo(40, 30); c.lineTo(45, 30); c.lineTo(45, 84); c.lineTo(39, 82);
    c.closePath(); c.fill();
    // legs, together
    c.beginPath();
    c.moveTo(24, 76); c.lineTo(31, 76); c.lineTo(31, 126); c.lineTo(25, 126);
    c.closePath(); c.fill();
    c.beginPath();
    c.moveTo(32, 76); c.lineTo(39, 76); c.lineTo(39, 126); c.lineTo(33, 126);
    c.closePath(); c.fill();
  };

  // a faint cool rim first, then the body over it, leaving an edge
  c.save();
  c.translate(0.6, -0.6); paint('rgba(64,68,86,0.55)'); c.restore();
  paint('#0a0a0f');

  // chew the outline so it is never a clean vector shape
  const img = c.getImageData(0, 0, 64, 128);
  const d = img.data;
  for (let i = 0; i < 64 * 128; i++) {
    const a = d[i * 4 + 3];
    if (a > 0 && a < 255) d[i * 4 + 3] = a > 120 ? 255 : 0;
    if (a > 0 && rng() > 0.985) d[i * 4 + 3] = 0;
  }
  c.putImageData(img, 0, 0);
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
