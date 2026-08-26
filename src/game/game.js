import * as THREE from 'three';
import { PSXRenderer } from '../engine/renderer.js';
import { PSXGlobals, setDynLight, clearDynLights, MAX_DYN_LIGHTS } from '../engine/material.js';
import { Input } from '../engine/input.js';
import { World } from '../engine/collide.js';
import { UI } from '../engine/ui.js';
import { AudioEngine } from '../engine/audio.js';
import { Player, Interactables } from './player.js';
import { Subliminal, Watcher } from './horror.js';
import { Director } from './director.js';
import { GameState, NOTES } from './state.js';
import { preloadAll } from './textures.js';
import { resetMaterialTints, materialFor } from './materials.js';
import { buildField } from '../world/field.js';
import { buildTown } from '../world/town.js';
import { buildBusInterior } from '../world/bus.js';
import { buildApartment } from '../world/apartment.js';
import { buildHouse } from '../world/house.js';
import { CHAPTERS } from './script.js';
import { buildMenus } from './menus.js';

/*
  The game shell.
  ------------------------------------------------------------------
  Owns the renderer, the scene, the current level and the script that
  is running over it. Levels are built on demand and thrown away
  wholesale; there is never more than one in memory.
*/

const BUILDERS = {
  field: buildField,
  town: buildTown,
  bus: buildBusInterior,
  apartment: buildApartment,
  house: buildHouse,
};

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = new GameState();
    const o = this.state.opts;

    this.R = new PSXRenderer(canvas, { internalHeight: o.internalHeight });
    this.scene = new THREE.Scene();
    // near plane kept as far out as first-person allows: depth precision
    // is dominated by it, and the ground layers are what suffer.
    this.camera = new THREE.PerspectiveCamera(o.fov, 16 / 9, 0.16, 320);
    this.camera.rotation.order = 'YXZ';

    this.ui = new UI();
    this.R.u.tUI.value = this.ui.tex;
    this.audio = new AudioEngine();
    this.input = new Input(canvas);
    this.player = new Player({ input: this.input, audio: this.audio, ui: this.ui });
    this.interacts = new Interactables();
    this.sub = new Subliminal(this.R);
    this.director = new Director(this);
    this.world = new World();

    this.level = null;
    this.levelName = null;
    this.watcher = null;
    this.usedThisChapter = new Set();
    this.mode = 'boot';          // boot | title | play | menu | doc
    this.menuStack = [];
    this.torch = { on: false, energy: 1, has: false };
    this.flicker = [];
    this.ambient = {};
    this.paused = false;
    this.time = 0;

    this.menus = buildMenus(this);
    this.applyOptions();

    this.input.onLockChange((locked) => {
      // Esc both exits pointer lock AND fires a keydown, so guard against
      // stacking two pause menus from the one press.
      if (!locked && this.mode === 'play' && !this.paused && !this.menuStack.length) {
        this.openMenu('pause');
      }
    });
    addEventListener('resize', () => this.onResize());
    this.onResize();
  }

  // ------------------------------------------------------- options
  applyOptions() {
    const o = this.state.opts;
    const u = this.R.u;
    this.R.setInternalHeight(o.internalHeight);
    PSXGlobals.affine.value = o.affine;
    PSXGlobals.snapRes.value.set(160 / Math.max(0.001, o.jitter), 120 / Math.max(0.001, o.jitter));
    if (o.jitter <= 0.001) PSXGlobals.snapRes.value.set(100000, 100000);
    u.uScanline.value = o.scanlines;
    u.uVignette.value = o.vignette;
    u.uGrain.value = o.grain;
    u.uAberr.value = o.aberration;
    this.sub.baseAberr = o.aberration;
    this.input.sensitivity = 0.0022 * o.sensitivity;
    this.input.invertY = o.invertY;
    this.player.fovBase = o.fov;
    this.player.bobScale = o.headBob;
    this.ui.textSpeed = 1 / Math.max(0.25, o.textSpeed);
    this.audio.setVolume('master', o.volMaster);
    this.audio.setVolume('sfx', o.volSfx);
    this.audio.setVolume('amb', o.volAmb);
    this.audio.setVolume('music', o.volMusic);
    this.state.saveOptions();
  }

  onResize() {
    if (this.R.resize()) {
      this.camera.aspect = this.R.width / this.R.height;
      this.camera.updateProjectionMatrix();
      this.ui.resize(this.R.width, this.R.height);
    }
  }

  // ------------------------------------------------------- levels
  disposeLevel() {
    if (!this.level) return;
    this.scene.remove(this.level.group);
    this.level.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    if (this.watcher) { this.watcher.dispose(); this.watcher = null; }
    this.level = null;
    this.flicker.length = 0;
    this.dynObjects = [];
  }

  /** Build and install a level. Yields a frame so the loading text paints. */
  async loadLevel(name, opts = {}) {
    const build = BUILDERS[name];
    if (!build) throw new Error(`no level "${name}"`);
    this.ui.setPrompt(null);
    this.ui.clearSay();
    this.interacts.clear();
    this.disposeLevel();
    resetMaterialTints();
    await frame(); await frame();

    const lvl = build({ ...opts });
    this.level = lvl;
    this.levelName = name;
    this.scene.add(lvl.group);

    PSXGlobals.fogColor.value.setHex(lvl.fog.color);
    PSXGlobals.fogDensity.value = lvl.fog.density;
    PSXGlobals.grade.value.setHex(0xffffff);

    this.world.clear();
    for (const c of lvl.colliders || []) this.world.add(c);
    this.world.groundAt = lvl.groundAt || (() => 0);
    this.world.bounds = lvl.bounds || null;

    this.player.setLevel({
      world: this.world,
      groundAt: lvl.groundAt,
      surfaceAt: lvl.surfaceAt || (() => 'grass'),
    });
    const sp = opts.spawn || lvl.spawn;
    this.player.teleport(sp.x, sp.z, sp.yaw ?? 0);
    this.player.fear = 0;
    this.camera.far = name === 'field' || name === 'town' ? 320 : 60;
    this.camera.updateProjectionMatrix();
    this.dynObjects = [];
    await frame();
    return lvl;
  }

  /** Register a per-frame updater tied to the current level. */
  addUpdater(fn) { (this.dynObjects ||= []).push(fn); return fn; }

  /** A light that stutters. Occupies one of the dynamic slots. */
  addFlicker(cfg) {
    this.flicker.push({
      x: cfg.x, y: cfg.y, z: cfg.z, color: cfg.color ?? 0xffd0a0,
      range: cfg.range ?? 6, base: cfg.base ?? 1, amount: cfg.amount ?? 0.5,
      rate: cfg.rate ?? 9, t: Math.random() * 10, dead: cfg.dead ?? 0,
      _v: 1,
    });
  }

  makeWatcher(opts = {}) {
    if (this.watcher) this.watcher.dispose();
    this.watcher = new Watcher(this.scene, {
      groundAt: this.level?.groundAt, ...opts,
    });
    return this.watcher;
  }

  // ------------------------------------------------------- flow
  async start() {
    this.loop();
    await this.showTitleScene();
  }

  /**
   * The title screen is not a black rectangle with a menu on it. It is
   * the field, at a slow crawl toward the house, which is the image the
   * whole game is about.
   */
  async showTitleScene() {
    this.mode = 'title';
    this.paused = true;
    this.resetPost();
    this.director.cancel();
    await this.loadLevel('field', { withBus: false, lit: [true, true, true] });
    this.titleCam = { t: 0 };
    this.player.teleport(3.4, -22, 0.06);
    this.player.eye = 1.62;
    this.R.u.uFade.value = 1;
    this.openMenu('title');
    this.audio.loop('wind', { gain: 0.10, fade: 6 });
    this.audio.loop('insects', { gain: 0.055, fade: 8 });
    this.director.run(async (d) => {
      await d.fadeIn(4.0);
    });
  }

  updateTitleCam(dt) {
    if (!this.titleCam || this.mode !== 'title') return;
    const t = (this.titleCam.t += dt);
    // a long slow dolly with a touch of drift, looped
    const loop = 64;
    const k = (t % loop) / loop;
    this.player.pos.x = 3.4 + Math.sin(t * 0.045) * 2.2;
    this.player.pos.z = -22 - k * 24;
    this.player.pos.y = this.level ? this.level.groundAt(this.player.pos.x, this.player.pos.z) : 0;
    // aim at the house rather than straight down the axis
    const hz = this.level?.layout?.house?.z ?? -58;
    const hx = this.level?.layout?.house?.x ?? 0;
    const aim = Math.atan2(-(hx - this.player.pos.x), -(hz - this.player.pos.z));
    // swing the aim left so the house sits in the right third, clear of
    // the centred menu block
    this.player.yaw = aim + 0.34 + Math.sin(t * 0.03) * 0.04;
    // aim a little high so the house sits below the menu block
    this.player.pitch = 0.055 + Math.sin(t * 0.021) * 0.012;
    this.player.bobAmount = 0.12;
    this.player.bobPhase = t * 1.1;
    // fade the loop seam
    const edge = Math.min(k, 1 - k);
    if (edge < 0.04) this.R.u.uFade.value = 1 - edge / 0.04;
    else if (this.R.u.uFade.value > 0 && this.director.waiters.length === 0) this.R.u.uFade.value = 0;
  }

  async beginChapter(n) {
    this.titleCam = null;
    this.state.chapter = n;
    this.usedThisChapter.clear();
    this.closeAllMenus();
    this.mode = 'play';
    this.paused = false;
    this.director.clearObjective();
    this.ui.setLetterbox(0);
    this.resetPost();
    this.audio.init();
    this.audio.stopAllLoops(0.4);
    const ch = CHAPTERS[n];
    if (!ch) { this.toTitle(); return; }
    this.director.run(ch.run);
  }

  resetPost() {
    const u = this.R.u, o = this.state.opts;
    u.uWarp.value = 0; u.uSat.value = 1; u.uAberr.value = o.aberration;
    u.uJitterLines.value = 0; u.uPixelate.value = 1; u.uFlash.value = 0;
    u.uBrightness.value = 0; u.uContrast.value = 1.04;
    u.uColorLift.value.set(0, 0, 0);
    u.uFade.value = 0;
    this.sub.intensity = 0;
    this.player.tiltZ = 0; this.player.extraPitch = 0; this.player.fear = 0;
    this.player.eye = 1.66;
    // Chapters hand over while the player is locked for a fade. Without
    // clearing it here the next chapter starts frozen, which silently
    // makes the finale unplayable.
    this.player.frozen = false;
    this.player.canLook = true;
    this.player.locked = false;
    this.player.canMove = true;
    this.player.walkTarget = null;
    this.player.lookTarget = null;
    this.player.vel.set(0, 0, 0);
    this.torch.has = false; this.torch.on = false;
    PSXGlobals.exposure.value = 1;
    PSXGlobals.grade.value.setHex(0xffffff);
    clearDynLights();
  }

  toTitle() {
    this.director.cancel();
    this.audio.stopAllLoops(0.6);
    this.input.releaseLock();
    this.closeAllMenus();
    this.showTitleScene();
  }

  // ------------------------------------------------------- menus
  openMenu(name, ctx) {
    const m = this.menus[name]?.(ctx);
    if (!m) return;
    m.name = name;
    m.index = m.index ?? 0;
    // never open with a disabled row selected
    if (m.items[m.index]?.disabled) {
      const i = m.items.findIndex(it => !it.disabled);
      m.index = i >= 0 ? i : 0;
    }
    this.menuStack.push(m);
    this.ui.showMenu(m);
    this.paused = true;
    this.input.releaseLock();
    this.input.clearPressed();
    if (this.mode === 'play') this.audio.setVolume('amb', this.state.opts.volAmb * 0.35);
  }
  closeMenu() {
    const m = this.menuStack.pop();
    m?.onClose?.();
    if (this.menuStack.length) this.ui.showMenu(this.menuStack[this.menuStack.length - 1]);
    else {
      this.ui.hideMenu();
      if (this.mode === 'play') {
        this.paused = false;
        this.audio.setVolume('amb', this.state.opts.volAmb);
        this.input.requestLock();
      }
    }
  }
  closeAllMenus() {
    this.menuStack.length = 0;
    this.ui.hideMenu();
    this.ui.hideDoc();
    this.paused = this.mode !== 'play';
  }
  replaceMenu(name, ctx) { this.menuStack.pop(); this.openMenu(name, ctx); }

  showDoc(doc, onClose) {
    this.ui.showDoc(doc);
    this._docClose = onClose;
    this.paused = true;
    this.input.releaseLock();
    this.input.clearPressed();
  }
  hideDoc() {
    this.ui.hideDoc();
    const cb = this._docClose; this._docClose = null;
    this.paused = this.menuStack.length > 0;
    if (!this.paused && this.mode === 'play') this.input.requestLock();
    cb?.();
  }

  handleMenuInput() {
    const inp = this.input;
    if (this.ui.doc) {
      if (inp.hit('use') || inp.hit('menu') || inp.hit('journal')) this.hideDoc();
      return;
    }
    const m = this.menuStack[this.menuStack.length - 1];
    if (!m) return;
    const step = (d) => {
      let i = m.index;
      for (let k = 0; k < m.items.length; k++) {
        i = (i + d + m.items.length) % m.items.length;
        if (!m.items[i].disabled) break;
      }
      m.index = i;
      this.audio.tone({ freq: 620, dur: 0.05, type: 'square', gain: 0.05, bus: 'ui', send: 0 });
    };
    if (inp.hit('fwd')) step(-1);
    if (inp.hit('back')) step(1);
    const it = m.items[m.index];
    if (inp.hit('left') && it?.onLeft) { it.onLeft(); this.ui.dirty = true; this.blip(); }
    if (inp.hit('right') && it?.onRight) { it.onRight(); this.ui.dirty = true; this.blip(); }
    if (inp.hit('use') && it && !it.disabled) {
      this.blip(1);
      it.onSelect?.();
    }
    if (inp.hit('menu')) {
      if (m.onBack) m.onBack();
      else if (m.canBack !== false) this.closeMenu();
    }
  }
  blip(hi = 0) {
    this.audio.tone({ freq: hi ? 880 : 520, dur: 0.07, type: 'square', gain: 0.06, bus: 'ui', send: 0.1 });
  }

  // ------------------------------------------------------- interaction
  updateInteraction(dt) {
    const it = this.interacts.find(this.player);
    this.hot = it;
    const want = it ? 0.6 : 0;
    this.ui.reticleHot += (want - this.ui.reticleHot) * Math.min(1, dt * 14);
    if (Math.abs(this.ui.reticleHot - want) > 0.02) this.ui.dirty = true;
    this.ui.setPrompt(it ? `[ E ]  ${it.label}` : null);
    if (it && this.input.hit('use')) {
      it.used = true;
      if (it.id) this.usedThisChapter.add(it.id);
      it.onUse?.(it, this);
    } else if (this.input.hit('use')) {
      this.input.clearPressed();
    }
  }

  readNote(id) {
    const n = NOTES[id];
    if (!n) return;
    this.state.addNote(id);
    this.showDoc({ ...n });
  }

  // ------------------------------------------------------- lights
  updateDynLights(dt) {
    clearDynLights();
    let slot = 0;
    if (this.torch.has && this.torch.on && slot < MAX_DYN_LIGHTS) {
      const p = this.player;
      const f = p.forward();
      // Hand-held: sits ahead of and below the eye, and the aim lags the
      // turn a touch so it feels carried rather than welded to the skull.
      const t = this._torchDir || (this._torchDir = { x: f.x, y: f.y, z: f.z });
      const k = Math.min(1, dt * 9);
      t.x += (f.x - t.x) * k; t.y += (f.y - t.y) * k; t.z += (f.z - t.z) * k;
      const ox = p.pos.x + f.x * 0.35, oy = p.pos.y + p.eye - 0.22, oz = p.pos.z + f.z * 0.35;
      setDynLight(slot++, ox, oy, oz, 0xffd8a8, 9.5, 1.95 * this.torch.energy,
        { dx: t.x, dy: t.y, dz: t.z, angle: 0.62, soft: 0.55 });
      // a weak omni bleed so the beam is not a hole cut in nothing
      if (slot < MAX_DYN_LIGHTS) {
        setDynLight(slot++, ox, oy, oz, 0xd8c0a0, 4.2, 0.52 * this.torch.energy);
      }
    }
    for (const f of this.flicker) {
      if (slot >= MAX_DYN_LIGHTS) break;
      f.t += dt * f.rate;
      // two-rate noise: a fast buzz plus occasional dropouts
      const n = Math.sin(f.t) * 0.5 + Math.sin(f.t * 2.7 + 1.3) * 0.3 + Math.sin(f.t * 0.31) * 0.2;
      let v = f.base + n * f.amount;
      if (f.dead > 0 && Math.sin(f.t * 0.13) > 1 - f.dead) v *= 0.12;
      f._v += (v - f._v) * Math.min(1, dt * 30);
      setDynLight(slot++, f.x, f.y, f.z, f.color, f.range, Math.max(0, f._v));
    }
  }

  // ------------------------------------------------------- loop
  loop() {
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.time += dt;
      this.onResize();

      const inMenu = this.menuStack.length > 0 || !!this.ui.doc;
      this.input.block(inMenu);

      if (inMenu) {
        this.handleMenuInput();
      } else if (this.mode === 'play') {
        if (this.input.hit('menu')) this.openMenu('pause');
        else if (this.input.hit('journal')) this.openMenu('notes');
        else {
          if (this.input.hit('light') && this.torch.has) {
            this.torch.on = !this.torch.on;
            this.audio.noiseHit({ dur: 0.05, freq: 2400, q: 3, gain: 0.12, send: 0.1 });
          }
          this.player.update(dt);
          this.updateInteraction(dt);
        }
        this.director.update(dt);
        this.level?.update?.(dt, this.camera);
        for (const f of this.dynObjects || []) f(dt, this);
        if (this.watcher) this.watcher.update(dt, this.player, this.world);
        this.sub.update(dt);
      } else {
        this.director.update(dt);
        this.updateTitleCam(dt);
      }

      this.updateDynLights(dt);
      this.player.applyTo(this.camera);

      // sky follows the camera so it stays infinitely distant
      if (this.level) {
        for (const c of this.level.group.children) {
          if (c.userData?.follow) { c.position.x = this.camera.position.x; c.position.z = this.camera.position.z; }
        }
      }

      // Tell the player how to get mouse look back, rather than leaving
      // them waggling a dead mouse.
      if (this.mode === 'play' && !this.paused && !inMenu && !this.input.locked) {
        this.ui.setHint('CLICK TO LOOK');
      } else if (this.ui.hint === 'CLICK TO LOOK') {
        this.ui.setHint(this.director.objective);
      }

      this.ui.update(dt);
      this.R.u.uUI.value = this.ui.active ? 1 : 0;
      this.R.render(this.scene, this.camera, dt);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

function frame() { return new Promise(r => requestAnimationFrame(() => r())); }
