/*
  Audio.
  ------------------------------------------------------------------
  Every sound in the game is synthesised at runtime. No samples, no
  files. Beyond keeping the build self-contained, it means the wind can
  actually respond to where you are and the drone can be detuned by the
  script at the exact moment it needs to feel wrong.

  The master chain ends in a quantiser and a low-pass, which gives
  everything the slightly gritty, band-limited character of a disc-era
  sound driver.
*/

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.buses = {};
    this.volume = { master: 0.85, sfx: 1, amb: 1, music: 1 };
    this._loops = new Map();
    this._noise = null;
  }

  /** Must be called from a user gesture. */
  init() {
    if (this.ctx) { this.resume(); return this.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = this.ctx = new AC();

    this.master = ctx.createGain();
    this.master.gain.value = this.volume.master;

    // --- lo-fi output stage ---
    const crush = ctx.createWaveShaper();
    crush.curve = quantCurve(1 << 9);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 11500;
    lp.Q.value = 0.4;

    this.master.connect(crush); crush.connect(lp); lp.connect(ctx.destination);

    // --- reverb send ---
    this.verb = ctx.createConvolver();
    this.verb.buffer = impulse(ctx, 2.4, 2.6);
    this.verbGain = ctx.createGain();
    this.verbGain.gain.value = 0.30;
    this.verb.connect(this.verbGain); this.verbGain.connect(this.master);

    for (const name of ['sfx', 'amb', 'music', 'ui']) {
      const g = ctx.createGain();
      g.gain.value = this.volume[name] ?? 1;
      g.connect(this.master);
      this.buses[name] = g;
    }

    this._noise = noiseBuffer(ctx, 4);
    this.ready = true;
    return ctx;
  }

  resume() { if (this.ctx?.state === 'suspended') this.ctx.resume(); }
  suspend() { if (this.ctx?.state === 'running') this.ctx.suspend(); }
  get t() { return this.ctx ? this.ctx.currentTime : 0; }

  setVolume(kind, v) {
    this.volume[kind] = v;
    if (!this.ready) return;
    if (kind === 'master') this.master.gain.value = v;
    else if (this.buses[kind]) this.buses[kind].gain.value = v;
  }

  bus(name) { return this.buses[name] || this.master; }

  /** Route a node to a bus with an optional reverb send. */
  out(node, { bus = 'sfx', send = 0, pan = 0 } = {}) {
    let last = node;
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      last.connect(p); last = p;
    }
    last.connect(this.bus(bus));
    if (send > 0) {
      const s = this.ctx.createGain();
      s.gain.value = send;
      last.connect(s); s.connect(this.verb);
    }
    return last;
  }

  // ------------------------------------------------------- primitives
  noiseSource({ loop = true, rate = 1 } = {}) {
    const s = this.ctx.createBufferSource();
    s.buffer = this._noise;
    s.loop = loop;
    s.playbackRate.value = rate;
    return s;
  }

  env(gain, t0, a, d, peak = 1, sustain = 0, rel = 0) {
    const g = gain.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    if (sustain > 0) {
      g.exponentialRampToValueAtTime(Math.max(0.0002, peak * sustain), t0 + a + d);
      g.exponentialRampToValueAtTime(0.0001, t0 + a + d + rel);
    } else {
      g.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    }
  }

  // ------------------------------------------------------- one-shots
  /** Generic filtered-noise hit: footsteps, impacts, rustles. */
  noiseHit({
    dur = 0.16, freq = 900, q = 1.2, type = 'bandpass', gain = 0.4,
    bus = 'sfx', send = 0.1, pan = 0, attack = 0.004, rate = 1, sweep = 0,
  } = {}) {
    if (!this.ready) return;
    const t0 = this.t;
    const src = this.noiseSource({ loop: true, rate });
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * sweep), t0 + dur);
    const g = this.ctx.createGain();
    src.connect(f); f.connect(g);
    this.out(g, { bus, send, pan });
    this.env(g, t0, attack, dur, gain);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  /** Pitched blip / tone. */
  tone({
    freq = 440, dur = 0.3, type = 'sine', gain = 0.25, bus = 'sfx',
    send = 0.15, pan = 0, attack = 0.01, detune = 0, slideTo = 0,
  } = {}) {
    if (!this.ready) return;
    const t0 = this.t;
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const g = this.ctx.createGain();
    o.connect(g);
    this.out(g, { bus, send, pan });
    this.env(g, t0, attack, dur, gain);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // ------------------------------------------------------- game sounds
  footstep(surface = 'grass', { run = false, pan = 0 } = {}) {
    const v = run ? 1.35 : 1;
    const j = 0.85 + Math.random() * 0.3;
    switch (surface) {
      case 'grass':
        this.noiseHit({ dur: 0.13, freq: 1750 * j, q: 0.7, gain: 0.09 * v, pan, send: 0.06, sweep: 0.45 });
        this.noiseHit({ dur: 0.07, freq: 380 * j, q: 1.4, gain: 0.06 * v, pan, send: 0.04 });
        break;
      case 'gravel':
        this.noiseHit({ dur: 0.11, freq: 3000 * j, q: 0.5, gain: 0.11 * v, pan, send: 0.08, sweep: 0.35 });
        this.noiseHit({ dur: 0.05, freq: 620 * j, q: 2, gain: 0.07 * v, pan });
        break;
      case 'road':
      case 'concrete':
        this.noiseHit({ dur: 0.08, freq: 1300 * j, q: 1.6, gain: 0.10 * v, pan, send: 0.16, sweep: 0.4 });
        this.tone({ freq: 150 * j, dur: 0.06, type: 'triangle', gain: 0.05 * v, pan, send: 0.12 });
        break;
      case 'wood':
        this.noiseHit({ dur: 0.10, freq: 900 * j, q: 1.1, gain: 0.09 * v, pan, send: 0.2, sweep: 0.5 });
        this.tone({ freq: 108 * j, dur: 0.12, type: 'triangle', gain: 0.09 * v, pan, send: 0.2, slideTo: 70 * j });
        break;
      case 'tatami':
        this.noiseHit({ dur: 0.14, freq: 700 * j, q: 0.8, gain: 0.055 * v, pan, send: 0.1, sweep: 0.5 });
        break;
      case 'metal':
        this.noiseHit({ dur: 0.12, freq: 2600 * j, q: 2.5, gain: 0.08 * v, pan, send: 0.3 });
        this.tone({ freq: 320 * j, dur: 0.18, type: 'square', gain: 0.03 * v, pan, send: 0.3, slideTo: 180 });
        break;
      case 'water':
        this.noiseHit({ dur: 0.22, freq: 1100 * j, q: 0.6, gain: 0.10 * v, pan, send: 0.18, sweep: 2.2 });
        break;
      default:
        this.noiseHit({ dur: 0.11, freq: 1200 * j, q: 1, gain: 0.08 * v, pan });
    }
  }

  doorCreak({ dur = 1.4, pan = 0, pitch = 1 } = {}) {
    if (!this.ready) return;
    const t0 = this.t;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(150 * pitch, t0);
    // stepped, uneven glide - a smooth ramp sounds like a slide whistle
    for (let i = 1; i <= 9; i++) {
      const t = t0 + (i / 9) * dur;
      o.frequency.setValueAtTime((150 + i * 26 + (Math.random() - 0.5) * 40) * pitch, t);
    }
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
    const g = this.ctx.createGain();
    o.connect(f); f.connect(g);
    this.out(g, { send: 0.4, pan });
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.15);
    g.gain.exponentialRampToValueAtTime(0.02, t0 + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.start(t0); o.stop(t0 + dur + 0.1);
    this.noiseHit({ dur: 0.3, freq: 300, q: 0.8, gain: 0.05, pan, send: 0.4, attack: 0.05 });
  }

  slideDoor({ pan = 0, dur = 0.7 } = {}) {
    this.noiseHit({ dur, freq: 420, q: 1.1, gain: 0.10, pan, send: 0.3, attack: 0.12, sweep: 1.7 });
    setTimeout(() => this.noiseHit({ dur: 0.09, freq: 220, q: 2, gain: 0.13, pan, send: 0.35 }), dur * 900);
  }

  knock({ count = 3, pan = 0, gain = 0.5, spacing = 0.42 } = {}) {
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        this.tone({ freq: 92 + Math.random() * 16, dur: 0.16, type: 'triangle', gain: 0.22 * gain, pan, send: 0.5, slideTo: 60 });
        this.noiseHit({ dur: 0.09, freq: 640, q: 1.4, gain: 0.16 * gain, pan, send: 0.45 });
      }, i * spacing * 1000);
    }
  }

  stinger({ gain = 0.5, dur = 2.4, low = false } = {}) {
    if (!this.ready) return;
    const t0 = this.t;
    const base = low ? 42 : 128;
    for (const [mul, det] of [[1, 0], [1.0595, 9], [1.414, -7], [2.02, 4]]) {
      const o = this.ctx.createOscillator();
      o.type = low ? 'sine' : 'sawtooth';
      o.frequency.value = base * mul;
      o.detune.value = det;
      const g = this.ctx.createGain();
      o.connect(g);
      this.out(g, { bus: 'music', send: 0.5 });
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain * 0.22, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.start(t0); o.stop(t0 + dur + 0.1);
    }
    this.noiseHit({ dur: 0.5, freq: 2600, q: 0.4, gain: gain * 0.28, send: 0.5, bus: 'music' });
  }

  heartbeat({ gain = 0.5, pan = 0 } = {}) {
    this.tone({ freq: 58, dur: 0.17, type: 'sine', gain: 0.28 * gain, pan, send: 0.1, slideTo: 34 });
    setTimeout(() => this.tone({ freq: 52, dur: 0.22, type: 'sine', gain: 0.19 * gain, pan, send: 0.1, slideTo: 30 }), 190);
  }

  staticBurst({ dur = 0.24, gain = 0.3 } = {}) {
    this.noiseHit({ dur, freq: 3400, q: 0.25, type: 'highpass', gain, send: 0.05, attack: 0.002 });
  }

  chime({ root = 523.25, gain = 0.3 } = {}) {
    [0, 4, 7].forEach((s, i) => setTimeout(() => {
      this.tone({ freq: root * Math.pow(2, s / 12), dur: 1.6, type: 'sine', gain: gain * 0.3, send: 0.6, bus: 'ui' });
    }, i * 130));
  }

  // ------------------------------------------------------- loops
  /**
   * Persistent layers (wind, insects, engine, hum). Named so the script
   * can cross-fade them: `audio.loop('wind', {gain: 0})` silences it.
   */
  loop(name, opts = {}) {
    if (!this.ready) return null;
    let L = this._loops.get(name);
    if (!L) {
      L = this._build(name, opts);
      if (!L) return null;
      this._loops.set(name, L);
    }
    if (opts.gain !== undefined) {
      const t = this.t;
      L.gain.gain.cancelScheduledValues(t);
      L.gain.gain.setValueAtTime(Math.max(0.0001, L.gain.gain.value), t);
      L.gain.gain.linearRampToValueAtTime(Math.max(0.0001, opts.gain), t + (opts.fade ?? 1.2));
    }
    if (opts.rate !== undefined && L.rate) {
      L.rate.forEach(p => p.linearRampToValueAtTime(opts.rate, this.t + (opts.fade ?? 1.0)));
    }
    if (opts.freq !== undefined && L.filter) {
      L.filter.frequency.linearRampToValueAtTime(opts.freq, this.t + (opts.fade ?? 1.0));
    }
    return L;
  }

  stopLoop(name, fade = 1.0) {
    const L = this._loops.get(name);
    if (!L) return;
    const t = this.t;
    L.gain.gain.cancelScheduledValues(t);
    L.gain.gain.setValueAtTime(Math.max(0.0001, L.gain.gain.value), t);
    L.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
    setTimeout(() => {
      try { L.nodes.forEach(n => n.stop?.()); } catch (e) { /* already stopped */ }
      this._loops.delete(name);
    }, fade * 1000 + 120);
  }

  stopAllLoops(fade = 0.8) {
    for (const k of [...this._loops.keys()]) this.stopLoop(k, fade);
  }

  _build(name, opts) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    const nodes = [];
    const rate = [];
    let filter = null;

    const start = (n) => { n.start(); nodes.push(n); return n; };

    switch (name) {
      case 'wind': {
        const s = this.noiseSource({ rate: 0.35 });
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 480; f.Q.value = 0.6;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
        const lg = ctx.createGain(); lg.gain.value = 260;
        lfo.connect(lg); lg.connect(f.frequency);
        s.connect(f); f.connect(g);
        this.out(g, { bus: 'amb', send: 0.2 });
        start(s); start(lfo);
        filter = f;
        break;
      }
      case 'roomtone': {
        const s = this.noiseSource({ rate: 0.2 });
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 170; f.Q.value = 0.4;
        s.connect(f); f.connect(g);
        this.out(g, { bus: 'amb', send: 0.1 });
        start(s);
        filter = f;
        break;
      }
      case 'insects': {
        // Two detuned pulse trains: reads as a night field, not a synth.
        for (const [f0, r] of [[4200, 11.3], [5100, 13.7]]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth'; o.frequency.value = f0;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass'; bp.frequency.value = f0; bp.Q.value = 14;
          const am = ctx.createGain(); am.gain.value = 0;
          const lfo = ctx.createOscillator();
          lfo.type = 'square'; lfo.frequency.value = r;
          const la = ctx.createGain(); la.gain.value = 0.5;
          lfo.connect(la); la.connect(am.gain);
          o.connect(bp); bp.connect(am); am.connect(g);
          start(o); start(lfo);
          rate.push(lfo.frequency);
        }
        this.out(g, { bus: 'amb', send: 0.35 });
        break;
      }
      case 'engine': {
        // Diesel bus: a low saw stack plus filtered noise for the body.
        for (const [f0, gainv, t] of [[41, 0.5, 'sawtooth'], [82, 0.22, 'sawtooth'], [27, 0.4, 'sine']]) {
          const o = ctx.createOscillator();
          o.type = t; o.frequency.value = f0;
          const og = ctx.createGain(); og.gain.value = gainv;
          o.connect(og); og.connect(g);
          start(o);
          rate.push(o.frequency);
        }
        const s = this.noiseSource({ rate: 0.5 });
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 320;
        const ng = ctx.createGain(); ng.gain.value = 0.5;
        s.connect(f); f.connect(ng); ng.connect(g);
        start(s);
        // idle wobble
        const lfo = ctx.createOscillator(); lfo.frequency.value = 2.3;
        const lg = ctx.createGain(); lg.gain.value = 26;
        lfo.connect(lg); lg.connect(f.frequency);
        start(lfo);
        this.out(g, { bus: 'amb', send: 0.12 });
        filter = f;
        break;
      }
      case 'fluoro': {
        // 100Hz mains buzz with a sputtering harmonic
        for (const [f0, gv] of [[100, 0.5], [200, 0.18], [300, 0.09]]) {
          const o = ctx.createOscillator();
          o.type = 'square'; o.frequency.value = f0;
          const og = ctx.createGain(); og.gain.value = gv;
          o.connect(og); og.connect(g);
          start(o);
        }
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 60;
        this.out(g, { bus: 'amb', send: 0.25 });
        break;
      }
      case 'drone': {
        for (const [f0, det] of [[55, 0], [55, 7], [82.5, -5], [110, 3]]) {
          const o = ctx.createOscillator();
          o.type = 'sine'; o.frequency.value = f0; o.detune.value = det;
          const og = ctx.createGain(); og.gain.value = 0.3;
          o.connect(og); og.connect(g);
          start(o);
          rate.push(o.detune);
        }
        this.out(g, { bus: 'music', send: 0.5 });
        break;
      }
      case 'rain': {
        const s = this.noiseSource({ rate: 1 });
        const f = ctx.createBiquadFilter();
        f.type = 'highpass'; f.frequency.value = 900;
        s.connect(f); f.connect(g);
        this.out(g, { bus: 'amb', send: 0.3 });
        start(s);
        filter = f;
        break;
      }
      case 'hum': {
        const o = ctx.createOscillator();
        o.type = 'sine'; o.frequency.value = 62;
        const o2 = ctx.createOscillator();
        o2.type = 'sine'; o2.frequency.value = 62.7;
        o.connect(g); o2.connect(g);
        this.out(g, { bus: 'amb', send: 0.2 });
        start(o); start(o2);
        rate.push(o.frequency, o2.frequency);
        break;
      }
      default: return null;
    }
    return { gain: g, nodes, rate, filter };
  }
}

// ------------------------------------------------------------ helpers
function noiseBuffer(ctx, seconds) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;   // very slight brown tilt
    d[i] = w * 0.85 + last * 1.6;
  }
  return b;
}

function impulse(ctx, seconds, decay) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
  }
  return b;
}

/** Bit-depth reduction curve for the master stage. */
function quantCurve(levels) {
  const n = 4096;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.round(x * levels) / levels;
  }
  return c;
}
