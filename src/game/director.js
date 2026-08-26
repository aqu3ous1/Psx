import * as THREE from 'three';

/*
  Scripted sequencing.
  ------------------------------------------------------------------
  Chapters are written as plain async functions against this object:

      await d.fadeIn(3);
      d.say('Last stop.', { speaker: 'DRIVER' });
      await d.wait(2.5);
      await d.waitUse('bus-door');

  Every await is resolved from the game loop, and every one of them
  checks a cancellation token first, so leaving to the title screen
  mid-chapter unwinds the whole script instead of leaving half a
  cutscene running underneath the menu.
*/

export class Cancelled extends Error {
  constructor() { super('cancelled'); this.cancelled = true; }
}

export class Director {
  constructor(game) {
    this.game = game;
    this.waiters = [];
    this.token = { cancelled: false };
    this.running = null;
    this.objective = null;
  }

  get player() { return this.game.player; }
  get ui() { return this.game.ui; }
  get audio() { return this.game.audio; }
  get state() { return this.game.state; }
  get sub() { return this.game.sub; }
  get R() { return this.game.R; }

  // ------------------------------------------------------- lifecycle
  cancel() {
    this.token.cancelled = true;
    for (const w of this.waiters) w.reject?.(new Cancelled());
    this.waiters.length = 0;
    this.token = { cancelled: false };
    this.running = null;
  }

  run(fn) {
    this.cancel();
    const tok = this.token;
    this.running = (async () => {
      try { await fn(this); }
      catch (e) {
        if (!e?.cancelled) { console.error('[script]', e); }
      }
    })();
    return this.running;
  }

  check() { if (this.token.cancelled) throw new Cancelled(); }

  /** Called once per frame by the game loop. */
  update(dt) {
    if (!this.waiters.length) return;
    for (let i = this.waiters.length - 1; i >= 0; i--) {
      const w = this.waiters[i];
      if (w.kind === 'time') {
        w.t -= dt;
        if (w.t <= 0) { this.waiters.splice(i, 1); w.resolve(); }
      } else if (w.kind === 'pred') {
        if (w.fn()) { this.waiters.splice(i, 1); w.resolve(); }
      }
    }
  }

  // ------------------------------------------------------- waiting
  wait(sec) {
    this.check();
    return new Promise((resolve, reject) => {
      this.waiters.push({ kind: 'time', t: sec, resolve, reject });
    });
  }
  waitUntil(fn) {
    this.check();
    if (fn()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      this.waiters.push({ kind: 'pred', fn, resolve, reject });
    });
  }
  /** Wait for the player to use a specific interactable. */
  waitUse(id) {
    const g = this.game;
    g.usedThisChapter.delete(id);
    return this.waitUntil(() => g.usedThisChapter.has(id));
  }
  /** Wait until the player is within `r` of a point. */
  waitNear(x, z, r = 2.5) {
    const p = this.player;
    return this.waitUntil(() => Math.hypot(p.pos.x - x, p.pos.z - z) < r);
  }
  waitPast(axis, value, dir = -1) {
    const p = this.player;
    return this.waitUntil(() => dir < 0 ? p.pos[axis] < value : p.pos[axis] > value);
  }

  // ------------------------------------------------------- presentation
  say(text, opts = {}) { this.ui.say(text, opts); }
  /** Say it and wait for it to finish. */
  async line(text, opts = {}) {
    const d = opts.dur ?? Math.max(1.9, 1.0 + text.length * 0.055);
    this.ui.say(text, { ...opts, dur: d });
    await this.wait(d + (opts.gap ?? 0.35));
  }
  async lines(arr, opts = {}) {
    for (const l of arr) {
      if (typeof l === 'string') await this.line(l, opts);
      else await this.line(l.t, { ...opts, ...l });
    }
  }
  async title(text, sub = null, dur = 4.5) {
    this.ui.showTitle(text, sub, dur);
    await this.wait(dur);
  }
  setObjective(t) { this.objective = t; this.ui.setHint(t); }
  clearObjective() { this.objective = null; this.ui.setHint(null); }

  // ------------------------------------------------------- camera / fade
  async fadeOut(dur = 1.2, color = 0x000000) {
    const u = this.R.u;
    u.uFadeColor.value.setHex(color);
    await this.tween(dur, (t) => { u.uFade.value = t; });
    u.uFade.value = 1;
  }
  async fadeIn(dur = 1.6, color = 0x000000) {
    const u = this.R.u;
    u.uFadeColor.value.setHex(color);
    await this.tween(dur, (t) => { u.uFade.value = 1 - t; });
    u.uFade.value = 0;
  }
  setFade(v, color = 0x000000) {
    this.R.u.uFadeColor.value.setHex(color);
    this.R.u.uFade.value = v;
  }

  /** Eyes opening: a couple of slow blinks out of black. */
  async wakeUp(dur = 3.2) {
    const u = this.R.u;
    u.uFadeColor.value.setHex(0x000000);
    u.uFade.value = 1;
    const blinks = [[0.35, 0.55], [0.15, 0.35], [0.55, 0.0]];
    for (const [hold, to] of blinks) {
      await this.tween(dur / 4, (t) => { u.uFade.value = lerp(u.uFade.value, to, t * 0.6); });
      await this.wait(hold);
      this.check();
    }
    await this.tween(dur / 3, (t) => { u.uFade.value = (1 - t) * 0.35; });
    u.uFade.value = 0;
  }

  async tween(dur, fn, ease = null) {
    this.check();
    const steps = Math.max(1, Math.round(dur * 60));
    for (let i = 1; i <= steps; i++) {
      await this.wait(dur / steps);
      let t = i / steps;
      if (ease) t = ease(t);
      fn(t);
    }
  }

  // ------------------------------------------------------- player control
  lock() { this.player.locked = true; this.player.canMove = false; }
  unlock() { this.player.locked = false; this.player.canMove = true; this.player.canLook = true; }
  freezeLook(v) { this.player.canLook = !v; }

  async walkTo(x, z, opts = {}) {
    this.check();
    return new Promise((resolve, reject) => {
      const w = { kind: 'pred', fn: () => !this.player.walkTarget, resolve, reject };
      this.player.walkTo(x, z, opts);
      // give the target a frame to be picked up
      this.waiters.push({ kind: 'time', t: 0.05, resolve: () => this.waiters.push(w), reject });
    });
  }
  lookAt(x, y, z, speed = 1.6) { this.player.lookAt(new THREE.Vector3(x, y, z), speed); }
  clearLook() { this.player.clearLookAt(); }

  setFear(v, over = 1.5) {
    const p = this.player;
    const from = p.fear;
    return this.tween(over, (t) => { p.fear = from + (v - from) * t; });
  }

  // ------------------------------------------------------- horror
  flash(name, opts) { this.sub.flash(name, opts); }
  glitch(dur, s) { this.sub.glitch(dur, s); }
  setSubliminal(v) { this.sub.intensity = v; }

  /** Screen-space distress: warp, desaturation, chromatic split. */
  async distress(amount = 1, dur = 2.0) {
    const u = this.R.u;
    const baseW = u.uWarp.value, baseS = u.uSat.value, baseA = u.uAberr.value;
    await this.tween(dur * 0.4, (t) => {
      u.uWarp.value = baseW + amount * t;
      u.uSat.value = baseS - amount * 0.4 * t;
      u.uAberr.value = baseA + amount * 3 * t;
    });
    await this.tween(dur * 0.6, (t) => {
      u.uWarp.value = baseW + amount * (1 - t);
      u.uSat.value = baseS - amount * 0.4 * (1 - t);
      u.uAberr.value = baseA + amount * 3 * (1 - t);
    });
    u.uWarp.value = baseW; u.uSat.value = baseS; u.uAberr.value = baseA;
  }

  // ------------------------------------------------------- world
  async load(name, opts = {}) {
    this.check();
    await this.game.loadLevel(name, opts);
    this.check();
  }
  get level() { return this.game.level; }
  get scene() { return this.game.scene; }

  interact(def) { return this.game.interacts.add(def); }
  clearInteracts() { this.game.interacts.clear(); }

  note(id) {
    const added = this.state.addNote(id);
    if (added) this.ui.flashNotice('NOTE FOUND');
    return added;
  }
}

function lerp(a, b, t) { return a + (b - a) * t; }
