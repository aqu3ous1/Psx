import * as THREE from 'three';
import {
  tex, canvas, fill, rect, line, fbm, paintNoise, grain, speckle, stains,
  edgeDarken, posterize, texFromCtx, makeRng, rgb, rgba, label, shade, hexToRgb, maskPaint, streaks,
} from '../engine/tex.js';

/*
  The game's entire texture set, painted at load time.
  ------------------------------------------------------------------
  Albedos are authored at roughly overcast-daylight reflectance. Night
  is applied by the light bake, not by painting everything black - that
  keeps one texture set usable both in the pitch-dark field and under a
  convenience store's fluorescent glare.

  Sizes stay at 64 or 128 px. Anything sharper stops reading as PS1.
*/

// ----------------------------------------------------------- helpers
/** Horizontal or vertical plank courses with per-board tonal variation. */
function boards(c, rng, {
  n = 6, vertical = false, base = 0x6b5a44, vary = 0.16, gap = '#2a2118',
  gapW = 1, grainAmt = 0.5,
} = {}) {
  const S = c.canvas.width, H = c.canvas.height;
  const span = vertical ? S : H;
  const step = span / n;
  for (let i = 0; i < n; i++) {
    const t = (rng() - 0.5) * 2 * vary;
    const col = shade(base, t);
    if (vertical) rect(c, i * step, 0, Math.ceil(step), H, col);
    else rect(c, 0, i * step, S, Math.ceil(step), col);
    // wood grain streaks
    const lines = 3 + ((rng() * 4) | 0);
    for (let k = 0; k < lines; k++) {
      const o = (rng() * step) | 0;
      const a = 0.10 + rng() * 0.16 * grainAmt;
      c.fillStyle = `rgba(0,0,0,${a})`;
      if (vertical) c.fillRect(i * step + o, 0, 1, H);
      else c.fillRect(0, i * step + o, S, 1);
    }
    if (vertical) rect(c, i * step, 0, gapW, H, gap);
    else rect(c, 0, i * step, S, gapW, gap);
  }
}

/** Offset course masonry / paving. */
function bricks(c, rng, {
  rows = 8, cols = 4, base = 0x8a857c, vary = 0.14, mortar = '#3b3833', mw = 1, offset = 0.5,
} = {}) {
  const S = c.canvas.width, H = c.canvas.height;
  const bh = H / rows, bw = S / cols;
  fill(c, mortar);
  for (let r = 0; r < rows; r++) {
    const ox = (r % 2) * bw * offset;
    for (let i = -1; i <= cols; i++) {
      const x = i * bw + ox;
      rect(c, x + mw, r * bh + mw, bw - mw, bh - mw, shade(base, (rng() - 0.5) * 2 * vary));
    }
  }
}

/** Japanese roof tiles: rounded ridges running down the slope. */
function kawara(c, rng, { cols = 6, base = 0x4a4c56, vary = 0.1 } = {}) {
  const S = c.canvas.width, H = c.canvas.height;
  fill(c, shade(base, -0.3));
  const bw = S / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * bw;
    const t = (rng() - 0.5) * 2 * vary;
    // pan
    rect(c, x, 0, bw, H, shade(base, t - 0.10));
    // raised ridge with a bright crown and a hard shadow either side
    rect(c, x + bw * 0.66, 0, Math.max(1, bw * 0.30), H, shade(base, t + 0.26));
    rect(c, x + bw * 0.70, 0, Math.max(1, bw * 0.14), H, shade(base, t + 0.42));
    rect(c, x + bw * 0.62, 0, 2, H, shade(base, t - 0.5));
    rect(c, x + bw * 0.96, 0, 2, H, shade(base, t - 0.45));
  }
  // horizontal course breaks - the overlapping lip of each row
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const y = (r / rows) * H;
    c.fillStyle = 'rgba(0,0,0,0.48)';
    c.fillRect(0, y, S, 2);
    c.fillStyle = 'rgba(255,255,255,0.13)';
    c.fillRect(0, y + 2, S, 1);
  }
}

/** Corrugated metal - shutters, sheds, roofing. */
function corrugate(c, rng, { cols = 16, base = 0x7b7a74, vary = 0.05, rust = 0 } = {}) {
  const S = c.canvas.width, H = c.canvas.height;
  const bw = S / cols;
  for (let i = 0; i < cols; i++) {
    const p = i / cols;
    const shadeAmt = Math.sin(p * Math.PI * 2 * cols / cols) * 0;
    rect(c, i * bw, 0, Math.ceil(bw), H, shade(base, (rng() - 0.5) * vary));
    rect(c, i * bw, 0, 1, H, shade(base, -0.35));
    rect(c, i * bw + Math.floor(bw / 2), 0, 1, H, shade(base, 0.18));
  }
  if (rust > 0) stains(c, rng, { count: 5 * rust, color: 'rgba(112,58,28,0.35)', min: 4, max: 14 });
}

/** Window grid: mullions over a fill, used for every lit/dark window. */
function windowGrid(c, rng, {
  cols = 2, rows = 2, frame = 0x3a3128, frameW = 3, glass = '#1b2028',
  glow = null, inner = null,
} = {}) {
  const S = c.canvas.width, H = c.canvas.height;
  fill(c, glass);
  if (inner) inner(c, rng);
  if (glow) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, glow[0]); g.addColorStop(1, glow[1]);
    c.fillStyle = g; c.fillRect(0, 0, S, H);
  }
  c.fillStyle = `#${frame.toString(16).padStart(6, '0')}`;
  c.fillRect(0, 0, S, frameW); c.fillRect(0, H - frameW, S, frameW);
  c.fillRect(0, 0, frameW, H); c.fillRect(S - frameW, 0, frameW, H);
  const mw = Math.max(1, frameW - 1);
  for (let i = 1; i < cols; i++) c.fillRect((i / cols) * S - mw / 2, 0, mw, H);
  for (let j = 1; j < rows; j++) c.fillRect(0, (j / rows) * H - mw / 2, S, mw);
}

// =====================================================================
//  GROUND & NATURE
// =====================================================================

export const T = {};

T.grass = () => tex('grass', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 5 });
  paintNoise(c, f, 0x36492c, 0x6d8046, { contrast: 1.55 });
  const dirt = fbm(64, rng, { octaves: 3, base: 3, gain: 0.55 });
  maskPaint(c, dirt, 0x6a5a3c, { threshold: 0.60, softness: 0.13, alpha: 0.9 });
  const patch = fbm(64, rng, { octaves: 3, base: 2, gain: 0.6 });
  maskPaint(c, patch, 0x2a3822, { threshold: 0.56, softness: 0.20, alpha: 0.55 });
  const blades = fbm(64, rng, { octaves: 2, base: 22 });
  maskPaint(c, blades, 0x39492c, { threshold: 0.58, softness: 0.16, alpha: 0.4 });
  speckle(c, rng, { count: 260, colors: ['rgba(26,36,20,.5)', 'rgba(122,140,84,.35)', 'rgba(88,74,48,.4)'] });
  grain(c, 24, rng);
}, { levels: 20 });

T.grassDry = () => tex('grassDry', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 5 });
  paintNoise(c, f, 0x4c4a2c, 0x7d7549, { contrast: 1.4 });
  const dirt = fbm(64, rng, { octaves: 3, base: 4 });
  maskPaint(c, dirt, 0x6f5d3e, { threshold: 0.58, softness: 0.12, alpha: 0.8 });
  speckle(c, rng, { count: 220, colors: ['rgba(36,32,18,.5)', 'rgba(140,132,84,.3)'] });
  grain(c, 26, rng);
}, { levels: 20 });

T.dirt = () => tex('dirt', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 6 });
  paintNoise(c, f, 0x4b3f2d, 0x7a6848, { contrast: 1.5 });
  speckle(c, rng, { count: 300, colors: ['rgba(30,24,16,.5)', 'rgba(140,124,94,.35)', 'rgba(70,62,44,.5)'] });
  // scattered pebbles
  for (let i = 0; i < 26; i++) {
    const x = (rng() * 64) | 0, y = (rng() * 64) | 0, s = 1 + ((rng() * 2) | 0);
    rect(c, x, y, s, s, rng() > 0.5 ? 'rgba(150,142,124,.5)' : 'rgba(44,38,30,.6)');
  }
  grain(c, 22, rng);
}, { levels: 18 });

T.gravel = () => tex('gravel', 64, (c, rng) => {
  fill(c, '#5a564d');
  for (let i = 0; i < 900; i++) {
    const x = (rng() * 64) | 0, y = (rng() * 64) | 0;
    const s = 1 + ((rng() * 2.4) | 0);
    const v = 0.45 + rng() * 0.55;
    rect(c, x, y, s, s, rgb(120 * v, 116 * v, 104 * v));
  }
  grain(c, 20, rng);
}, { levels: 16 });

T.asphalt = () => tex('asphalt', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 8 });
  paintNoise(c, f, 0x33333a, 0x4a4a52, { contrast: 1.2 });
  speckle(c, rng, { count: 700, colors: ['rgba(20,20,24,.5)', 'rgba(112,112,120,.3)', 'rgba(70,68,74,.4)'] });
  // cracks
  for (let i = 0; i < 3; i++) {
    let x = rng() * 64, y = rng() * 64;
    c.strokeStyle = 'rgba(18,18,22,.6)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (rng() - 0.5) * 16; y += (rng() - 0.5) * 16; c.lineTo(x, y); }
    c.stroke();
  }
  grain(c, 18, rng);
}, { levels: 16 });

T.paving = () => tex('paving', 64, (c, rng) => {
  bricks(c, rng, { rows: 4, cols: 4, base: 0x4f4d48, vary: 0.06, mortar: '#36342f', mw: 1, offset: 0.5 });
  const wear = fbm(64, rng, { octaves: 3, base: 4 });
  maskPaint(c, wear, 0x5a5852, { threshold: 0.58, softness: 0.18, alpha: 0.4 });
  speckle(c, rng, { count: 260, colors: ['rgba(30,29,26,.3)', 'rgba(104,102,96,.16)'] });
  stains(c, rng, { count: 3, color: 'rgba(22,22,26,0.3)', min: 8, max: 20 });
  grain(c, 12, rng);
}, { levels: 18 });

T.concrete = () => tex('concrete', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 5 });
  paintNoise(c, f, 0x585550, 0x7a776e, { contrast: 1.15 });
  // form-work joints: poured concrete always carries the panel grid
  c.fillStyle = 'rgba(30,29,26,0.35)';
  c.fillRect(0, 31, 64, 1); c.fillRect(31, 0, 1, 64);
  c.fillStyle = 'rgba(190,186,178,0.10)';
  c.fillRect(0, 32, 64, 1); c.fillRect(32, 0, 1, 64);
  for (const [tx, ty] of [[15, 15], [47, 15], [15, 47], [47, 47]]) {
    rect(c, tx, ty, 2, 2, 'rgba(36,34,30,0.5)');   // tie-rod holes
  }
  streaks(c, rng, { count: 10, color: 'rgba(40,38,34,0.30)', maxW: 4 });
  stains(c, rng, { count: 5, color: 'rgba(46,44,40,0.3)', min: 6, max: 22 });
  speckle(c, rng, { count: 240, colors: ['rgba(44,42,38,.32)', 'rgba(176,172,164,.22)'] });
  grain(c, 18, rng);
}, { levels: 18 });

// =====================================================================
//  ARCHITECTURE - exterior
// =====================================================================

T.woodDark = () => tex('woodDark', 64, (c, rng) => {
  boards(c, rng, { n: 7, vertical: true, base: 0x4c3a28, vary: 0.2, gap: '#1d1610' });
  stains(c, rng, { count: 4, color: 'rgba(18,14,10,0.35)', min: 6, max: 18 });
  grain(c, 22, rng);
}, { levels: 18 });

T.woodPlank = () => tex('woodPlank', 64, (c, rng) => {
  boards(c, rng, { n: 6, vertical: false, base: 0x7a6446, vary: 0.18, gap: '#2b2118' });
  speckle(c, rng, { count: 90, colors: ['rgba(30,22,14,.35)'] });
  grain(c, 20, rng);
}, { levels: 18 });

T.woodWeathered = () => tex('woodWeathered', 64, (c, rng) => {
  boards(c, rng, { n: 8, vertical: true, base: 0x574c40, vary: 0.22, gap: '#221c16', grainAmt: 1.4 });
  stains(c, rng, { count: 7, color: 'rgba(28,22,16,0.4)', min: 5, max: 20 });
  speckle(c, rng, { count: 140, colors: ['rgba(24,18,12,.45)', 'rgba(120,110,96,.2)'] });
  grain(c, 26, rng);
}, { levels: 16 });

T.kawara = () => tex('kawara', 64, (c, rng) => {
  kawara(c, rng, { cols: 8, base: 0x4d505c });
  stains(c, rng, { count: 4, color: 'rgba(28,30,26,0.35)', min: 6, max: 18 });
  speckle(c, rng, { count: 120, colors: ['rgba(24,26,30,.4)', 'rgba(120,124,134,.2)'] });
  grain(c, 18, rng);
}, { levels: 18 });

T.kawaraOld = () => tex('kawaraOld', 64, (c, rng) => {
  kawara(c, rng, { cols: 8, base: 0x3f4048, vary: 0.16 });
  stains(c, rng, { count: 8, color: 'rgba(40,44,30,0.4)', min: 5, max: 16 });
  speckle(c, rng, { count: 200, colors: ['rgba(20,22,18,.45)', 'rgba(78,88,60,.3)'] });
  grain(c, 24, rng);
}, { levels: 16 });

T.stucco = () => tex('stucco', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 5, base: 8 });
  paintNoise(c, f, 0x948d7e, 0xb6af9e, { contrast: 0.95 });
  const damp = fbm(64, rng, { octaves: 3, base: 4 });
  maskPaint(c, damp, 0x746c5c, { threshold: 0.6, softness: 0.18, alpha: 0.55 });
  streaks(c, rng, { count: 13, color: 'rgba(56,52,42,0.30)', maxW: 5 });
  stains(c, rng, { count: 7, color: 'rgba(60,56,46,0.3)', min: 8, max: 24 });
  speckle(c, rng, { count: 220, colors: ['rgba(66,62,54,.28)', 'rgba(174,168,154,.18)'] });
  grain(c, 17, rng);
}, { levels: 18 });

T.shutter = () => tex('shutter', 64, (c, rng) => {
  corrugate(c, rng, { cols: 20, base: 0x6d6a62, vary: 0.08, rust: 1 });
  grain(c, 16, rng);
}, { levels: 16 });

T.rustMetal = () => tex('rustMetal', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 6 });
  paintNoise(c, f, 0x5b4a3a, 0x7d6a52, { contrast: 1.3 });
  stains(c, rng, { count: 10, color: 'rgba(120,58,26,0.4)', min: 4, max: 16 });
  speckle(c, rng, { count: 260, colors: ['rgba(40,28,18,.5)', 'rgba(150,80,40,.35)'] });
  grain(c, 22, rng);
}, { levels: 16 });

T.cinderblock = () => tex('cinderblock', 64, (c, rng) => {
  bricks(c, rng, { rows: 4, cols: 2, base: 0x76726a, vary: 0.13, mortar: '#403d37', mw: 2, offset: 0.5 });
  // relief: a lit top edge and a shadowed underside on every course
  for (let r = 0; r < 4; r++) {
    const y = r * 16;
    c.fillStyle = 'rgba(206,202,192,0.16)'; c.fillRect(0, y + 2, 64, 1);
    c.fillStyle = 'rgba(24,22,20,0.30)'; c.fillRect(0, y + 14, 64, 2);
  }
  const blotch = fbm(64, rng, { octaves: 4, base: 4 });
  maskPaint(c, blotch, 0x5e5b52, { threshold: 0.55, softness: 0.2, alpha: 0.55 });
  maskPaint(c, blotch, 0x8e8a80, { threshold: 0.30, softness: 0.18, alpha: 0.30, invert: true });
  streaks(c, rng, { count: 12, color: 'rgba(38,36,30,0.34)', maxW: 5 });
  speckle(c, rng, { count: 340, colors: ['rgba(44,42,38,.35)', 'rgba(158,154,146,.22)'] });
  stains(c, rng, { count: 5, color: 'rgba(46,52,38,0.32)', min: 8, max: 22 });
  grain(c, 20, rng);
}, { levels: 18 });

T.poleWood = () => tex('poleWood', 32, (c, rng) => {
  boards(c, rng, { n: 3, vertical: true, base: 0x5b4a36, vary: 0.14, gap: '#3a2e22', gapW: 1 });
  // banding for the pole's cylindrical shading, baked in
  const g = c.createLinearGradient(0, 0, 32, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(0.35, 'rgba(255,255,255,0.10)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  grain(c, 18, rng);
}, { levels: 16 });

T.poleConcrete = () => tex('poleConcrete', 32, (c, rng) => {
  const f = fbm(32, rng, { octaves: 3, base: 5 });
  paintNoise(c, f, 0x767268, 0x928d82, { contrast: 0.8 });
  const g = c.createLinearGradient(0, 0, 32, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(0.35, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0.55)');
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  stains(c, rng, { count: 3, color: 'rgba(50,46,40,0.35)', min: 4, max: 12 });
  grain(c, 14, rng);
}, { levels: 16 });

// =====================================================================
//  WINDOWS
// =====================================================================

T.windowLit = () => tex('windowLit', 64, (c, rng) => {
  windowGrid(c, rng, {
    cols: 2, rows: 2, frame: 0x2e2419, frameW: 4, glass: '#ffd489',
    glow: ['rgba(255,236,190,0.95)', 'rgba(240,176,86,0.85)'],
    inner: (cc) => {
      // suggestion of a room behind the paper screen
      rect(cc, 0, 0, 64, 64, '#f7d79a');
      cc.fillStyle = 'rgba(150,96,40,0.30)';
      cc.fillRect(0, 40, 64, 24);
    },
  });
  grain(c, 10, rng);
}, { levels: 20 });

T.windowLitWarm = () => tex('windowLitWarm', 64, (c, rng) => {
  windowGrid(c, rng, {
    cols: 3, rows: 2, frame: 0x241c14, frameW: 3, glass: '#e8b866',
    glow: ['rgba(255,214,150,0.9)', 'rgba(206,140,60,0.9)'],
  });
  // a shadow crossing the glass - never explained
  c.fillStyle = 'rgba(60,32,10,0.35)';
  c.fillRect(20, 0, 14, 64);
  grain(c, 12, rng);
}, { levels: 20 });

T.windowDark = () => tex('windowDark', 64, (c, rng) => {
  windowGrid(c, rng, {
    cols: 2, rows: 2, frame: 0x2a2219, frameW: 4, glass: '#16181f',
    inner: (cc, r) => {
      const f = fbm(64, r, { octaves: 3, base: 4 });
      paintNoise(cc, f, 0x0d0f14, 0x252a34, { contrast: 1.2 });
      // faint sky reflection across the top
      cc.fillStyle = 'rgba(90,100,130,0.18)';
      cc.fillRect(0, 0, 64, 22);
    },
  });
  grain(c, 12, rng);
}, { levels: 18 });

T.windowShoji = () => tex('windowShoji', 64, (c, rng) => {
  fill(c, '#d8cfae');
  const f = fbm(64, rng, { octaves: 3, base: 6 });
  paintNoise(c, f, 0xc4b894, 0xe6dcbc, { contrast: 0.7, alpha: 0.8 });
  c.fillStyle = '#5c4c34';
  for (let i = 0; i <= 4; i++) c.fillRect((i / 4) * 64 - 1, 0, 2, 64);
  for (let j = 0; j <= 5; j++) c.fillRect(0, (j / 5) * 64 - 1, 64, 2);
  c.fillRect(0, 0, 64, 3); c.fillRect(0, 61, 64, 3);
  c.fillRect(0, 0, 3, 64); c.fillRect(61, 0, 3, 64);
  stains(c, rng, { count: 4, color: 'rgba(90,70,40,0.25)', min: 5, max: 14 });
  grain(c, 14, rng);
}, { levels: 18 });

// =====================================================================
//  FOLIAGE SPRITES  (alpha cut-outs)
// =====================================================================

/** The spiky tufts that carpet both reference photographs. */
function tuftSprite(key, { blades = 9, h = 0.92, color = 0x4a6034, tip = 0x7d9450, seed = 3, w = 32, hh = 32 }) {
  return tex(key, w, (c, rng) => {
    c.clearRect(0, 0, w, hh);
    const cx = w / 2;
    for (let i = 0; i < blades; i++) {
      const t = i / (blades - 1);
      const baseX = cx + (t - 0.5) * w * 0.78 + (rng() - 0.5) * 2;
      const lean = (t - 0.5) * w * 0.55 + (rng() - 0.5) * 5;
      const len = hh * h * (0.42 + rng() * 0.58);
      const segs = 8;
      let px = baseX, py = hh - 1;
      const col = i % 3 === 0 ? tip : color;
      for (let s = 1; s <= segs; s++) {
        const f = s / segs;
        const nx = baseX + lean * f * f;
        const ny = hh - 1 - len * f;
        const thick = Math.max(1, Math.round(2.1 * (1 - f * 0.85)));
        const shadeF = 1 - f * 0.15;
        c.fillStyle = rgb(((col >> 16) & 255) * shadeF, ((col >> 8) & 255) * shadeF, (col & 255) * shadeF);
        // draw a short run between the two points
        const steps = Math.max(1, Math.round(Math.hypot(nx - px, ny - py)));
        for (let k = 0; k <= steps; k++) {
          const xx = px + (nx - px) * (k / steps);
          const yy = py + (ny - py) * (k / steps);
          c.fillRect(Math.round(xx), Math.round(yy), thick, 1);
        }
        px = nx; py = ny;
      }
    }
    // Darken only where blades already exist, so tufts sit into the
    // ground without stamping an opaque bar across the base.
    const img = c.getImageData(0, 0, w, hh);
    const px = img.data;
    for (let y = hh - 5; y < hh; y++) {
      const f = 0.45 + 0.55 * ((hh - 1 - y) / 5);
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        if (px[o + 3] < 8) continue;
        px[o] *= f; px[o + 1] *= f; px[o + 2] *= f;
      }
    }
    c.putImageData(img, 0, 0);
  }, { seed, posterize: true, levels: 14, height: hh });
}

T.tuft = () => tuftSprite('tuft', { blades: 11, color: 0x5c7440, tip: 0x8aa851, seed: 11 });
T.tuftDry = () => tuftSprite('tuftDry', { blades: 9, color: 0x726c3c, tip: 0xa09a58, seed: 23 });
T.tuftTall = () => tuftSprite('tuftTall', { blades: 13, h: 1.0, color: 0x4e6838, tip: 0x7d994a, seed: 37, w: 48, hh: 48 });

T.deadBush = () => tex('deadBush', 32, (c, rng) => {
  c.clearRect(0, 0, 32, 32);
  const cx = 16, cy = 31;
  const branch = (x, y, ang, len, depth) => {
    if (depth <= 0 || len < 1.5) return;
    const nx = x + Math.cos(ang) * len, ny = y + Math.sin(ang) * len;
    const steps = Math.ceil(len);
    c.fillStyle = depth > 2 ? '#3b3226' : '#4b4030';
    for (let k = 0; k <= steps; k++) {
      c.fillRect(Math.round(x + (nx - x) * k / steps), Math.round(y + (ny - y) * k / steps),
        depth > 2 ? 2 : 1, 1);
    }
    branch(nx, ny, ang - 0.35 - rng() * 0.4, len * 0.7, depth - 1);
    branch(nx, ny, ang + 0.35 + rng() * 0.4, len * 0.7, depth - 1);
  };
  branch(cx, cy, -Math.PI / 2, 11, 4);
  branch(cx - 3, cy, -Math.PI / 2 - 0.4, 8, 3);
  branch(cx + 3, cy, -Math.PI / 2 + 0.4, 8, 3);
}, { posterize: false });

T.leafCanopy = () => tex('leafCanopy', 64, (c, rng) => {
  c.clearRect(0, 0, 64, 64);
  const f = fbm(64, rng, { octaves: 3, base: 5 });
  const img = c.getImageData(0, 0, 64, 64);
  const d = img.data;
  for (let i = 0; i < 64 * 64; i++) {
    const x = i % 64, y = (i / 64) | 0;
    const r = Math.hypot(x - 32, y - 34) / 30;
    const v = f[i] - r * 0.75;
    const o = i * 4;
    if (v > 0.14) {
      const l = 0.55 + f[i] * 0.7;
      d[o] = 46 * l; d[o + 1] = 66 * l; d[o + 2] = 34 * l; d[o + 3] = 255;
    } else d[o + 3] = 0;
  }
  c.putImageData(img, 0, 0);
}, { posterize: false });

T.treeline = () => tex('treeline', 256, (c, rng) => {
  // A row of trees as one alpha cut-out. Wrapped around a distant ring
  // this reads as a wooded horizon for the price of two triangles per
  // segment, which is exactly the trade the era made.
  c.clearRect(0, 0, 256, 64);
  const H = 64;
  const skyline = new Float32Array(256);
  for (let i = 0; i < 12; i++) {
    const cx = rng() * 256;
    const w = 12 + rng() * 34;
    const h = 18 + rng() * 34;
    for (let x = -w; x <= w; x++) {
      const px = ((cx + x) | 0 + 256) % 256;
      const t = 1 - Math.abs(x) / w;
      const bump = h * Math.pow(t, 0.55) * (0.82 + rng() * 0.36);
      if (bump > skyline[px]) skyline[px] = bump;
    }
  }
  const img = c.getImageData(0, 0, 256, 64);
  const d = img.data;
  for (let x = 0; x < 256; x++) {
    const top = H - Math.max(6, skyline[x] + (rng() - 0.5) * 3);
    for (let y = 0; y < H; y++) {
      const o = (y * 256 + x) * 4;
      if (y < top) { d[o + 3] = 0; continue; }
      // slightly lighter at the crown so the mass is not a flat block
      const f = 0.72 + ((y - top) / Math.max(1, H - top)) * 0.28 + (rng() - 0.5) * 0.10;
      d[o] = 34 * f; d[o + 1] = 40 * f; d[o + 2] = 34 * f; d[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
}, { posterize: true, levels: 10, height: 64 });

// =====================================================================
//  SIGNAGE
// =====================================================================

T.signStore = () => tex('signStore', 128, (c, rng) => {
  fill(c, '#e8e6d8');
  rect(c, 0, 0, 128, 4, '#1a6640');
  rect(c, 0, 4, 128, 2, '#c04828');
  rect(c, 0, 26, 128, 6, '#1a6640');
  label(c, 'STORE', 40, 16, { size: 15, color: '#17583a', weight: 'bold', font: 'Arial, sans-serif' });
  label(c, '商店', 96, 16, { size: 15, color: '#17583a', weight: 'bold' });
  speckle(c, rng, { count: 40, colors: ['rgba(120,120,110,.2)'] });
  grain(c, 8, rng);
}, { levels: 24, height: 32 });

T.signRamen = () => tex('signRamen', 128, (c, rng) => {
  fill(c, '#8e1c1c');
  rect(c, 0, 0, 128, 4, '#f0d8a0');
  rect(c, 0, 124, 128, 4, '#f0d8a0');
  label(c, 'ラーメン', 64, 60, { size: 40, color: '#f6e6c0', weight: 'bold' });
  stains(c, rng, { count: 5, color: 'rgba(30,8,8,0.4)', min: 6, max: 20 });
  grain(c, 12, rng);
}, { levels: 20, height: 128 });

T.signTeishoku = () => tex('signTeishoku', 64, (c, rng) => {
  fill(c, '#233042');
  rect(c, 2, 2, 60, 60, '#2e3f56');
  label(c, '定食', 32, 24, { size: 24, color: '#e9dcb4', weight: 'bold' });
  label(c, '酒', 32, 48, { size: 20, color: '#d8b45c', weight: 'bold' });
  grain(c, 12, rng);
}, { levels: 20 });

T.signTabako = () => tex('signTabako', 64, (c, rng) => {
  fill(c, '#e3ddc8');
  rect(c, 0, 0, 64, 5, '#b02c22');
  label(c, 'たばこ', 32, 32, { size: 20, color: '#2b2b2b', weight: 'bold' });
  stains(c, rng, { count: 4, color: 'rgba(90,80,50,0.3)', min: 4, max: 12 });
  grain(c, 12, rng);
}, { levels: 20 });

T.signBusStop = () => tex('signBusStop', 64, (c, rng) => {
  fill(c, '#dcdcd2');
  c.strokeStyle = '#2b3a4a'; c.lineWidth = 3;
  c.strokeRect(3, 3, 58, 58);
  label(c, 'バス停', 32, 20, { size: 15, color: '#243444', weight: 'bold' });
  c.fillStyle = '#243444';
  c.fillRect(12, 32, 40, 2);
  label(c, '福川', 32, 46, { size: 13, color: '#3a4a5a', weight: 'normal' });
  stains(c, rng, { count: 5, color: 'rgba(70,70,60,0.28)', min: 4, max: 12 });
  grain(c, 14, rng);
}, { levels: 20 });

T.signKeepOut = () => tex('signKeepOut', 64, (c, rng) => {
  fill(c, '#d8cf9e');
  rect(c, 0, 0, 64, 64, '#cdc394');
  c.strokeStyle = '#7a2018'; c.lineWidth = 2; c.strokeRect(4, 4, 56, 56);
  label(c, '立入禁止', 32, 26, { size: 15, color: '#7a2018', weight: 'bold' });
  label(c, '危険', 32, 46, { size: 15, color: '#3a3020', weight: 'bold' });
  stains(c, rng, { count: 8, color: 'rgba(60,50,30,0.35)', min: 4, max: 14 });
  grain(c, 18, rng);
}, { levels: 18 });

T.vending = () => tex('vending', 64, (c, rng) => {
  fill(c, '#c8453a');
  rect(c, 0, 0, 64, 10, '#e8e4d8');
  rect(c, 3, 12, 58, 30, '#f2efe4');
  // product rows
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 5; i++) {
      const x = 5 + i * 11, y = 14 + r * 9;
      rect(c, x, y, 8, 7, ['#3a6ec0', '#d8b03a', '#4aa060', '#c04a4a', '#e0e0d8'][(rng() * 5) | 0]);
      rect(c, x, y, 8, 1, 'rgba(255,255,255,.4)');
    }
  }
  rect(c, 3, 44, 58, 9, '#2a2a2e');
  rect(c, 6, 46, 20, 5, '#5a6a7a');
  rect(c, 3, 55, 58, 6, '#8a8a84');
  grain(c, 10, rng);
}, { levels: 22 });

/**
 * Actual glazing. Now that the shop has a real interior behind it, the
 * front cannot be a painted picture of one - it has to be see-through,
 * with just enough dirt and reflection on it to read as glass.
 */
T.glassPane = () => tex('glassPane', 64, (c, rng) => {
  c.clearRect(0, 0, 64, 64);
  const img = c.getImageData(0, 0, 64, 64);
  const d = img.data;
  const f = fbm(64, rng, { octaves: 3, base: 5 });
  for (let i = 0; i < 64 * 64; i++) {
    const o = i * 4;
    d[o] = 196; d[o + 1] = 202; d[o + 2] = 206;
    d[o + 3] = 12 + f[i] * 26;                 // faint, uneven bloom
  }
  c.putImageData(img, 0, 0);
  // a couple of diagonal highlight bands, and grime along the bottom
  c.save();
  c.translate(0, -8); c.rotate(-0.5);
  c.fillStyle = 'rgba(226,232,236,0.22)';
  c.fillRect(-20, 10, 90, 5);
  c.fillStyle = 'rgba(226,232,236,0.13)';
  c.fillRect(-20, 20, 90, 2);
  c.restore();
  c.fillStyle = 'rgba(120,124,116,0.20)';
  c.fillRect(0, 56, 64, 8);
  for (let i = 0; i < 40; i++) {
    c.fillStyle = 'rgba(150,152,146,0.22)';
    c.fillRect((rng() * 64) | 0, (rng() * 64) | 0, 1, 1);
  }
}, { posterize: false });

T.storeGlass = () => tex('storeGlass', 128, (c, rng) => {
  // the fluorescent interior seen through the shopfront
  fill(c, '#c9c6b2');
  const g = c.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#8d8b7c'); g.addColorStop(0.16, '#d8d5c0');
  g.addColorStop(0.62, '#b6b3a0'); g.addColorStop(1, '#6e6c60');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  rect(c, 0, 0, 128, 7, '#4a4842');
  // ceiling strip lights
  for (let i = 0; i < 3; i++) rect(c, 8 + i * 40, 9, 30, 4, '#ffffff');
  // shelving silhouettes
  for (let i = 0; i < 4; i++) {
    const x = 6 + i * 31;
    rect(c, x, 44, 24, 62, '#8e8b78');
    rect(c, x + 24, 44, 7, 62, '#4e4c44');
    for (let r = 0; r < 4; r++) {
      rect(c, x, 48 + r * 15, 24, 2, '#8e8b78');
      const hue = ['#a86050', '#5e7896', '#b0a060', '#6a8a70', '#b8b4a4'][(rng() * 5) | 0];
      for (let k = 0; k < 4; k++) {
        rect(c, x + 1 + k * 6, 50 + r * 15, 4, 9, hue);
        rect(c, x + 1 + k * 6, 50 + r * 15, 4, 2, 'rgba(255,255,255,.18)');
      }
    }
  }
  rect(c, 0, 106, 128, 22, '#7a786a');
  rect(c, 0, 106, 128, 2, '#3e3c36');
  grain(c, 8, rng);
}, { levels: 24, height: 128 });


// =====================================================================
//  TOWN EXTRAS
// =====================================================================

T.storeFront = () => tex('storeFront', 128, (c, rng) => {
  // The banded shopfront panel: white field, green band top and bottom.
  fill(c, '#cdcbbe');
  rect(c, 0, 0, 128, 16, '#1a6640');
  rect(c, 0, 16, 128, 4, '#c04828');
  rect(c, 0, 108, 128, 20, '#1a6640');
  rect(c, 0, 104, 128, 4, '#c04828');
  speckle(c, rng, { count: 90, colors: ['rgba(120,120,110,.18)'] });
  grain(c, 8, rng);
}, { levels: 24, height: 128 });

T.plasterWhite = () => tex('plasterWhite', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 7 });
  paintNoise(c, f, 0xafa898, 0xcdc6b3, { contrast: 0.75 });
  const damp = fbm(64, rng, { octaves: 3, base: 3 });
  maskPaint(c, damp, 0x8e8574, { threshold: 0.58, softness: 0.2, alpha: 0.5 });
  streaks(c, rng, { count: 11, color: 'rgba(66,60,46,0.26)', maxW: 4 });
  stains(c, rng, { count: 6, color: 'rgba(70,64,50,0.24)', min: 8, max: 22 });
  speckle(c, rng, { count: 140, colors: ['rgba(80,74,60,.2)'] });
  grain(c, 15, rng);
}, { levels: 20 });

T.tileWall = () => tex('tileWall', 64, (c, rng) => {
  bricks(c, rng, { rows: 8, cols: 8, base: 0xcfcabb, vary: 0.05, mortar: '#8e8a7e', mw: 1, offset: 0 });
  grain(c, 8, rng);
}, { levels: 20 });

T.roadLine = () => tex('roadLine', 32, (c, rng) => {
  fill(c, '#8c8a7a');
  speckle(c, rng, { count: 110, colors: ['rgba(52,50,46,.5)', 'rgba(120,118,106,.3)'] });
  grain(c, 16, rng);
}, { levels: 14 });

T.railing = () => tex('railing', 32, (c, rng) => {
  c.clearRect(0, 0, 32, 32);
  c.fillStyle = '#8e8a80';
  c.fillRect(0, 1, 32, 3);
  c.fillRect(0, 27, 32, 3);
  for (let i = 0; i < 8; i++) c.fillRect(i * 4 + 1, 4, 2, 23);
  c.fillStyle = 'rgba(40,34,28,0.45)';
  for (let i = 0; i < 8; i++) if (rng() > 0.6) c.fillRect(i * 4 + 1, 4 + rng() * 18, 2, 4);
}, { posterize: false });

T.noren = () => tex('noren', 64, (c, rng) => {
  fill(c, '#2c3446');
  rect(c, 0, 0, 64, 5, '#1b2230');
  for (const x of [21, 43]) rect(c, x, 6, 2, 58, '#151a24');
  label(c, '定食', 32, 26, { size: 17, color: '#e2d8b8', weight: 'bold' });
  label(c, '酒', 32, 48, { size: 15, color: '#d8b45c', weight: 'bold' });
  grain(c, 12, rng);
}, { levels: 18 });

T.acUnit = () => tex('acUnit', 32, (c, rng) => {
  fill(c, '#a8a49a');
  rect(c, 2, 2, 28, 28, '#b6b2a6');
  c.strokeStyle = '#7e7a70'; c.lineWidth = 1;
  for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(16, 16, 3 + i * 2, 0, Math.PI * 2); c.stroke(); }
  rect(c, 0, 0, 32, 2, '#8a867c');
  stains(c, rng, { count: 3, color: 'rgba(90,60,30,0.3)', min: 3, max: 9 });
  grain(c, 14, rng);
}, { levels: 16 });

T.stoneMossy = () => tex('stoneMossy', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 6 });
  paintNoise(c, f, 0x6a675e, 0x8e8b80, { contrast: 1.0 });
  const moss = fbm(64, rng, { octaves: 3, base: 5 });
  maskPaint(c, moss, 0x4c5a38, { threshold: 0.58, softness: 0.14, alpha: 0.7 });
  speckle(c, rng, { count: 180, colors: ['rgba(40,44,32,.35)', 'rgba(150,148,138,.2)'] });
  grain(c, 18, rng);
}, { levels: 18 });

T.paperOfuda = () => tex('paperOfuda', 32, (c, rng) => {
  fill(c, '#ddd2b0');
  rect(c, 0, 0, 32, 2, '#b8ab86');
  label(c, '\u798a', 16, 12, { size: 13, color: '#3a2a1a', weight: 'bold' });
  label(c, '\u5c01', 16, 24, { size: 13, color: '#7a2018', weight: 'bold' });
  stains(c, rng, { count: 4, color: 'rgba(120,100,60,0.3)', min: 3, max: 9 });
  grain(c, 16, rng);
}, { levels: 16, height: 64 });

T.crate = () => tex('crate', 32, (c, rng) => {
  boards(c, rng, { n: 4, vertical: false, base: 0x8a7550, vary: 0.14, gap: '#4a3d28' });
  rect(c, 0, 0, 2, 32, '#5e5038'); rect(c, 30, 0, 2, 32, '#5e5038');
  grain(c, 16, rng);
}, { levels: 16 });

T.pylon = () => tex('pylon', 32, (c, rng) => {
  c.clearRect(0, 0, 32, 32);
  c.strokeStyle = '#5a5a64'; c.lineWidth = 1;
  c.strokeRect(4.5, 0.5, 23, 31);
  for (let i = 0; i < 4; i++) {
    const y = i * 8;
    c.beginPath(); c.moveTo(5, y); c.lineTo(27, y + 8); c.stroke();
    c.beginPath(); c.moveTo(27, y); c.lineTo(5, y + 8); c.stroke();
    c.beginPath(); c.moveTo(5, y); c.lineTo(27, y); c.stroke();
  }
}, { posterize: false });



// =====================================================================
//  CONVENIENCE STORE INTERIOR
// =====================================================================

T.storeFloor = () => tex('storeFloor', 64, (c, rng) => {
  // speckled vinyl tile, the universal konbini floor
  fill(c, '#c2beae');
  for (let i = 0; i < 1400; i++) {
    const v = rng();
    const col = v > 0.7 ? 'rgba(150,146,134,.5)' : v > 0.4 ? 'rgba(190,186,172,.5)' : 'rgba(120,116,104,.35)';
    rect(c, (rng() * 64) | 0, (rng() * 64) | 0, 1, 1, col);
  }
  c.fillStyle = 'rgba(120,116,104,0.5)';
  c.fillRect(0, 0, 64, 1); c.fillRect(0, 0, 1, 64);
  c.fillStyle = 'rgba(232,228,214,0.4)';
  c.fillRect(0, 1, 64, 1); c.fillRect(1, 0, 1, 64);
  stains(c, rng, { count: 3, color: 'rgba(90,86,74,0.16)', min: 8, max: 20 });
  grain(c, 10, rng);
}, { levels: 22 });

T.storeCeiling = () => tex('storeCeiling', 64, (c, rng) => {
  fill(c, '#c2beb0');
  // grid of acoustic panels with a shallow shadow line
  for (const p of [0, 32]) {
    c.fillStyle = 'rgba(140,136,126,0.45)';
    c.fillRect(0, p, 64, 1); c.fillRect(p, 0, 1, 64);
  }
  const f = fbm(64, rng, { octaves: 3, base: 12 });
  maskPaint(c, f, 0xc4c0b2, { threshold: 0.5, softness: 0.3, alpha: 0.4 });
  speckle(c, rng, { count: 200, colors: ['rgba(160,156,146,.2)'] });
  grain(c, 8, rng);
}, { levels: 20 });

/** Shelf face packed with product. Read at a distance as colour bands. */
T.shelfGoods = () => tex('shelfGoods', 64, (c, rng) => {
  fill(c, '#5e5a50');
  // Muted, and busier than it looks: real shelves read as dense noise
  // with the odd bright package, not as rows of pastel blocks.
  const palette = ['#7e4038', '#36506e', '#7a6a34', '#3e6248', '#8a8474',
                   '#5e3c58', '#8a5626', '#464244', '#6e6656'];
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const y = r * 16;
    rect(c, 0, y, 64, 16, '#4e4a42');
    rect(c, 0, y + 13, 64, 3, '#3a3730');
    rect(c, 0, y + 13, 64, 1, '#8e8a7e');
    let x = 0;
    while (x < 64) {
      const w = 2 + ((rng() * 4) | 0);
      const h = 7 + ((rng() * 5) | 0);
      const col = palette[(rng() * palette.length) | 0];
      rect(c, x, y + 13 - h, w, h, col);
      rect(c, x, y + 13 - h, w, 1, 'rgba(255,255,255,0.16)');
      // a label band, which is what actually reads at this size
      if (h > 8) rect(c, x, y + 13 - h + 3, w, 2, 'rgba(226,220,200,0.30)');
      rect(c, x + w - 1, y + 13 - h, 1, h, 'rgba(0,0,0,0.35)');
      x += w + 1;
    }
    // shadow under each shelf plate
    rect(c, 0, y + 11, 64, 2, 'rgba(0,0,0,0.22)');
  }
  grain(c, 16, rng);
}, { levels: 22 });

/** Upright glass-door drinks cooler. */
T.cooler = () => tex('cooler', 64, (c, rng) => {
  fill(c, '#2a3038');
  // cold interior glow behind the glass
  const g = c.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#c8d8dc'); g.addColorStop(1, '#8ea0a8');
  c.fillStyle = g; c.fillRect(3, 3, 58, 58);
  for (let r = 0; r < 4; r++) {
    const y = 5 + r * 14;
    rect(c, 3, y + 11, 58, 3, '#6e7a80');
    for (let i = 0; i < 12; i++) {
      const col = ['#3a6a9a', '#8a3a3a', '#3a7a4a', '#c8c4b0', '#7a5a2a'][(rng() * 5) | 0];
      rect(c, 4 + i * 5, y, 4, 11, col);
      rect(c, 4 + i * 5, y, 4, 2, 'rgba(255,255,255,0.25)');
    }
  }
  // frame and a vertical highlight on the glass
  c.strokeStyle = '#4a5058'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, 61, 61);
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(14, 3, 3, 58);
  grain(c, 8, rng);
}, { levels: 22 });

T.counterFront = () => tex('counterFront', 64, (c, rng) => {
  fill(c, '#b6b0a0');
  rect(c, 0, 0, 64, 6, '#8e8878');
  rect(c, 0, 6, 64, 2, '#1a6640');
  for (let i = 0; i < 5; i++) rect(c, 2 + i * 13, 14, 10, 40, '#a8a292');
  stains(c, rng, { count: 3, color: 'rgba(70,66,56,0.2)', min: 5, max: 14 });
  grain(c, 10, rng);
}, { levels: 20 });

T.magazines = () => tex('magazines', 64, (c, rng) => {
  fill(c, '#6e6a60');
  for (let r = 0; r < 3; r++) {
    const y = 2 + r * 21;
    rect(c, 0, y + 17, 64, 4, '#4a4740');
    for (let i = 0; i < 5; i++) {
      const col = ['#c85a4a', '#4a7ab0', '#d0b84a', '#8a5a9a', '#d8d2c0'][(rng() * 5) | 0];
      rect(c, 1 + i * 13, y, 11, 17, col);
      rect(c, 1 + i * 13, y, 11, 4, 'rgba(255,255,255,0.30)');
      rect(c, 2 + i * 13, y + 7, 8, 1, 'rgba(0,0,0,0.35)');
      rect(c, 2 + i * 13, y + 10, 6, 1, 'rgba(0,0,0,0.25)');
    }
  }
  grain(c, 10, rng);
}, { levels: 22 });

// =====================================================================
//  INTERIORS
// =====================================================================

T.tatami = () => tex('tatami', 64, (c, rng) => {
  // Two mats per tile, woven along alternating axes, cloth edge binding.
  fill(c, '#9a9256');
  for (let half = 0; half < 2; half++) {
    const y0 = half * 32;
    for (let i = 0; i < 32; i++) {
      const v = 0.88 + (i % 2) * 0.12 + (rng() - 0.5) * 0.06;
      const col = rgb(154 * v, 146 * v, 86 * v);
      if (half === 0) rect(c, 0, y0 + i, 64, 1, col);
      else rect(c, i * 2, y0, 2, 32, col);
    }
    rect(c, 0, y0, 64, 2, '#2e2a1c');
    rect(c, 0, y0 + 30, 64, 2, '#2e2a1c');
  }
  stains(c, rng, { count: 5, color: 'rgba(70,58,30,0.28)', min: 6, max: 18 });
  speckle(c, rng, { count: 120, colors: ['rgba(50,44,24,.3)'] });
  grain(c, 14, rng);
}, { levels: 18 });

T.woodFloor = () => tex('woodFloor', 64, (c, rng) => {
  boards(c, rng, { n: 5, vertical: false, base: 0x6a5238, vary: 0.16, gap: '#241a12', grainAmt: 1.2 });
  // plank end joints
  for (let i = 0; i < 5; i++) {
    if (rng() > 0.5) rect(c, (rng() * 64) | 0, i * 12.8, 1, 13, '#241a12');
  }
  stains(c, rng, { count: 4, color: 'rgba(30,20,12,0.3)', min: 6, max: 16 });
  grain(c, 18, rng);
}, { levels: 18 });

T.plasterOld = () => tex('plasterOld', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 5, base: 6 });
  paintNoise(c, f, 0x8e8674, 0xa89f89, { contrast: 0.65 });
  const damp = fbm(64, rng, { octaves: 3, base: 3 });
  maskPaint(c, damp, 0x6a5f48, { threshold: 0.60, softness: 0.16, alpha: 0.6 });
  stains(c, rng, { count: 7, color: 'rgba(58,48,32,0.28)', min: 8, max: 24 });
  // hairline cracks
  for (let i = 0; i < 2; i++) {
    let x = rng() * 64, y = rng() * 64;
    c.strokeStyle = 'rgba(50,44,34,.5)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 7; k++) { x += (rng() - 0.5) * 14; y += rng() * 10; c.lineTo(x, y); }
    c.stroke();
  }
  grain(c, 14, rng);
}, { levels: 18 });

T.wallpaper = () => tex('wallpaper', 64, (c, rng) => {
  fill(c, '#a89c80');
  for (let i = 0; i < 8; i++) {
    rect(c, i * 8, 0, 4, 64, shade(0xa89c80, i % 2 ? 0.07 : -0.06));
  }
  // sun-bleached band across the top, damp bloom rising from the bottom
  const bleach = c.createLinearGradient(0, 0, 0, 64);
  bleach.addColorStop(0, 'rgba(214,204,178,0.30)');
  bleach.addColorStop(0.45, 'rgba(214,204,178,0.0)');
  bleach.addColorStop(0.78, 'rgba(70,58,38,0.10)');
  bleach.addColorStop(1, 'rgba(52,42,26,0.34)');
  c.fillStyle = bleach; c.fillRect(0, 0, 64, 64);
  const damp = fbm(64, rng, { octaves: 4, base: 3 });
  maskPaint(c, damp, 0x6b5c42, { threshold: 0.56, softness: 0.18, alpha: 0.6 });
  const mould = fbm(64, rng, { octaves: 3, base: 9 });
  maskPaint(c, mould, 0x4a4634, { threshold: 0.70, softness: 0.10, alpha: 0.5 });
  stains(c, rng, { count: 7, color: 'rgba(64,48,28,0.30)', min: 6, max: 22 });
  // a seam where two lengths meet, lifting at one edge
  rect(c, 40, 0, 1, 64, 'rgba(40,32,22,.55)');
  rect(c, 41, 0, 2, 64, 'rgba(196,186,160,.35)');
  for (let y = 0; y < 64; y += 2) {
    if (rng() > 0.72) rect(c, 41, y, 3 + ((rng() * 3) | 0), 2, 'rgba(150,140,116,.5)');
  }
  grain(c, 18, rng);
}, { levels: 18 });

T.ceilingBoard = () => tex('ceilingBoard', 64, (c, rng) => {
  boards(c, rng, { n: 7, vertical: false, base: 0x5a4a34, vary: 0.10, gap: '#241c14' });
  stains(c, rng, { count: 5, color: 'rgba(46,34,18,0.35)', min: 6, max: 20 });
  grain(c, 16, rng);
}, { levels: 16 });

T.fusuma = () => tex('fusuma', 64, (c, rng) => {
  fill(c, '#a89a78');
  const f = fbm(64, rng, { octaves: 3, base: 7 });
  paintNoise(c, f, 0x9c8e6e, 0xb6a882, { contrast: 0.5, alpha: 0.8 });
  // faint reed/pine motif, mostly worn away
  c.strokeStyle = 'rgba(90,78,54,0.42)'; c.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const x = 8 + i * 9;
    c.beginPath(); c.moveTo(x, 60);
    c.quadraticCurveTo(x + 5, 34, x + 1, 12);
    c.stroke();
  }
  rect(c, 0, 0, 64, 3, '#3e3222'); rect(c, 0, 61, 64, 3, '#3e3222');
  rect(c, 0, 0, 3, 64, '#3e3222'); rect(c, 61, 0, 3, 64, '#3e3222');
  stains(c, rng, { count: 5, color: 'rgba(70,56,32,0.3)', min: 5, max: 16 });
  grain(c, 14, rng);
}, { levels: 18 });

T.doorWood = () => tex('doorWood', 64, (c, rng) => {
  fill(c, '#4e3e2a');
  boards(c, rng, { n: 3, vertical: true, base: 0x54432e, vary: 0.12, gap: '#2a2016' });
  rect(c, 0, 0, 64, 4, '#33281a'); rect(c, 0, 60, 64, 4, '#33281a');
  rect(c, 0, 30, 64, 3, '#33281a');
  rect(c, 48, 33, 4, 4, '#8e8a7a');   // handle
  stains(c, rng, { count: 4, color: 'rgba(24,16,10,0.35)', min: 5, max: 14 });
  grain(c, 18, rng);
}, { levels: 16 });

T.kitchenTile = () => tex('kitchenTile', 64, (c, rng) => {
  bricks(c, rng, { rows: 8, cols: 8, base: 0xa8a290, vary: 0.06, mortar: '#6a6656', mw: 1, offset: 0 });
  stains(c, rng, { count: 8, color: 'rgba(60,50,28,0.3)', min: 4, max: 14 });
  speckle(c, rng, { count: 160, colors: ['rgba(50,46,36,.3)'] });
  grain(c, 12, rng);
}, { levels: 18 });

T.concreteDamp = () => tex('concreteDamp', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 5, base: 5 });
  paintNoise(c, f, 0x494741, 0x66635a, { contrast: 1.0 });
  const damp = fbm(64, rng, { octaves: 3, base: 3 });
  maskPaint(c, damp, 0x33322e, { threshold: 0.5, softness: 0.22, alpha: 0.7 });
  stains(c, rng, { count: 10, color: 'rgba(24,26,20,0.35)', min: 8, max: 26 });
  speckle(c, rng, { count: 240, colors: ['rgba(20,20,18,.4)', 'rgba(110,108,100,.15)'] });
  grain(c, 18, rng);
}, { levels: 16 });

T.earthFloor = () => tex('earthFloor', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 5 });
  paintNoise(c, f, 0x352c22, 0x544734, { contrast: 1.3 });
  speckle(c, rng, { count: 340, colors: ['rgba(18,14,10,.5)', 'rgba(100,88,68,.25)'] });
  grain(c, 22, rng);
}, { levels: 16 });

T.stainDark = () => tex('stainDark', 64, (c, rng) => {
  c.clearRect(0, 0, 64, 64);
  const f = fbm(64, rng, { octaves: 4, base: 4 });
  const img = c.getImageData(0, 0, 64, 64);
  const d = img.data;
  for (let i = 0; i < 64 * 64; i++) {
    const x = i % 64, y = (i / 64) | 0;
    const r = Math.hypot(x - 32, y - 32) / 30;
    const v = f[i] - r * 0.85;
    const o = i * 4;
    if (v > 0.12) {
      d[o] = 34; d[o + 1] = 20; d[o + 2] = 16;
      d[o + 3] = Math.min(255, (v - 0.12) * 900);
    } else d[o + 3] = 0;
  }
  c.putImageData(img, 0, 0);
}, { posterize: false });

// ---------------------------------------------------------------- bus
T.busFloor = () => tex('busFloor', 64, (c, rng) => {
  fill(c, '#3a3a38');
  for (let i = 0; i < 16; i++) rect(c, i * 4, 0, 2, 64, '#454543');
  speckle(c, rng, { count: 300, colors: ['rgba(24,24,22,.5)', 'rgba(90,90,86,.2)'] });
  stains(c, rng, { count: 5, color: 'rgba(18,18,16,0.4)', min: 6, max: 18 });
  grain(c, 16, rng);
}, { levels: 16 });

T.busSeat = () => tex('busSeat', 64, (c, rng) => {
  fill(c, '#26344c');
  // the abstract confetti moquette every bus in the world has
  for (let i = 0; i < 70; i++) {
    const x = (rng() * 64) | 0, y = (rng() * 64) | 0;
    const w = 2 + ((rng() * 4) | 0), h = 1 + ((rng() * 2) | 0);
    rect(c, x, y, w, h, ['#4e4260', '#2f4c68', '#5c5238', '#66383e'][(rng() * 4) | 0]);
  }
  const f = fbm(64, rng, { octaves: 3, base: 16 });
  maskPaint(c, f, 0x1e2c44, { threshold: 0.6, softness: 0.2, alpha: 0.35 });
  grain(c, 20, rng);
}, { levels: 18 });

T.busWall = () => tex('busWall', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 3, base: 8 });
  paintNoise(c, f, 0x9c9a90, 0xb2b0a4, { contrast: 0.5 });
  rect(c, 0, 0, 64, 3, '#7a786e');
  speckle(c, rng, { count: 90, colors: ['rgba(70,68,62,.2)'] });
  grain(c, 12, rng);
}, { levels: 18 });

T.busCeiling = () => tex('busCeiling', 64, (c, rng) => {
  fill(c, '#c2c0b4');
  for (let i = 0; i < 4; i++) rect(c, 0, i * 16, 64, 2, '#a4a298');
  grain(c, 10, rng);
}, { levels: 18 });

T.busWindow = () => tex('busWindow', 64, (c, rng) => {
  // Night glass: mostly your own reflection over nothing.
  const g = c.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#191c24'); g.addColorStop(0.55, '#12141a'); g.addColorStop(1, '#1c1e26');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  c.fillStyle = 'rgba(150,150,140,0.10)';
  c.fillRect(4, 6, 56, 2);
  c.fillStyle = 'rgba(120,124,140,0.07)';
  for (let i = 0; i < 5; i++) c.fillRect(0, 20 + i * 8, 64, 1);
  stains(c, rng, { count: 4, color: 'rgba(90,94,104,0.10)', min: 6, max: 18 });
  grain(c, 10, rng);
}, { levels: 16 });

/** Hanging advertisement card, of the kind strung above the windows. */
T.busAd = () => tex('busAd', 64, (c, rng) => {
  const bg = ['#d8d2bc', '#c8d6d8', '#dcd0c0'][(rng() * 3) | 0];
  fill(c, bg);
  rect(c, 0, 0, 64, 3, '#8e8a78');
  const accent = ['#a8402e', '#2e5a8a', '#2e7a4a'][(rng() * 3) | 0];
  rect(c, 0, 5, 64, 9, accent);
  for (let i = 0; i < 5; i++) rect(c, 4 + i * 12, 7, 8, 5, 'rgba(255,255,255,.55)');
  rect(c, 4, 20, 26, 22, '#a8a494');
  for (let i = 0; i < 6; i++) rect(c, 34, 20 + i * 4, 12 + rng() * 14, 2, '#5a564c');
  for (let i = 0; i < 4; i++) rect(c, 4, 46 + i * 4, 30 + rng() * 24, 2, '#6a665c');
  stains(c, rng, { count: 3, color: 'rgba(90,80,56,0.2)', min: 4, max: 12 });
  grain(c, 12, rng);
}, { levels: 20 });

/** Route diagram board above the windscreen. */
T.busRoute = () => tex('busRoute', 128, (c, rng) => {
  fill(c, '#e2ddc8');
  rect(c, 0, 0, 128, 5, '#2e5a8a');
  c.strokeStyle = '#2e5a8a'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(8, 34); c.lineTo(120, 34); c.stroke();
  for (let i = 0; i < 8; i++) {
    const x = 10 + i * 15.5;
    c.fillStyle = i === 7 ? '#a8402e' : '#2e5a8a';
    c.beginPath(); c.arc(x, 34, i === 7 ? 4 : 3, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#4a4638';
    c.fillRect(x - 4, 42, 8, 2);
    c.fillRect(x - 3, 46, 6, 2);
  }
  label(c, '福川線', 64, 15, { size: 12, color: '#2e3a4a', weight: 'bold' });
  stains(c, rng, { count: 3, color: 'rgba(100,90,60,0.18)', min: 5, max: 14 });
  grain(c, 10, rng);
}, { levels: 20, height: 64 });

T.busSign = () => tex('busSign', 128, (c, rng) => {
  fill(c, '#100e0a');
  label(c, '福川　行', 64, 16, { size: 18, color: '#e8a838', weight: 'bold' });
  for (let y = 0; y < 32; y += 2) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, y, 128, 1); }
}, { levels: 12, height: 32 });

// ---------------------------------------------------------------- props
T.tvStatic = () => tex('tvStatic', 64, (c, rng) => {
  const img = c.getImageData(0, 0, 64, 64);
  const d = img.data;
  for (let i = 0; i < 64 * 64; i++) {
    const v = rng() * 255;
    d[i * 4] = v * 0.85; d[i * 4 + 1] = v * 0.92; d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  for (let y = 0; y < 64; y += 2) { c.fillStyle = 'rgba(0,0,0,0.30)'; c.fillRect(0, y, 64, 1); }
}, { posterize: true, levels: 8 });

T.photoFrame = () => tex('photoFrame', 64, (c, rng) => {
  fill(c, '#3a2e20');
  rect(c, 5, 5, 54, 54, '#c8bfa4');
  // a family, faces rubbed away
  rect(c, 5, 40, 54, 19, '#8e8a70');
  for (let i = 0; i < 3; i++) {
    const x = 15 + i * 15;
    c.fillStyle = '#6a6250';
    c.beginPath(); c.arc(x, 30, 5, 0, Math.PI * 2); c.fill();
    c.fillRect(x - 5, 35, 10, 14);
  }
  c.fillStyle = 'rgba(200,192,164,0.85)';
  c.beginPath(); c.arc(30, 30, 6, 0, Math.PI * 2); c.fill();
  stains(c, rng, { count: 6, color: 'rgba(90,74,40,0.35)', min: 4, max: 14 });
  grain(c, 16, rng);
}, { levels: 16 });

T.posterOld = () => tex('posterOld', 64, (c, rng) => {
  fill(c, '#b8ae90');
  rect(c, 0, 0, 64, 20, '#6a2f2c');
  label(c, '\u5b89\u5168\u7b2c\u4e00', 32, 10, { size: 12, color: '#e8dcb8', weight: 'bold' });
  for (let i = 0; i < 6; i++) rect(c, 6, 26 + i * 5, 40 + rng() * 14, 2, '#5a5040');
  stains(c, rng, { count: 6, color: 'rgba(80,66,36,0.3)', min: 4, max: 14 });
  grain(c, 16, rng);
}, { levels: 16 });

T.calendar = () => tex('calendar', 64, (c, rng) => {
  fill(c, '#ddd6bc');
  rect(c, 0, 0, 64, 14, '#8e2f2c');
  label(c, '\u516b\u6708', 32, 7, { size: 10, color: '#f0e8cc', weight: 'bold' });
  c.fillStyle = '#4a4438';
  for (let r = 0; r < 5; r++) for (let i = 0; i < 7; i++) {
    c.fillRect(4 + i * 8, 20 + r * 8, 4, 4);
  }
  c.fillStyle = '#a02c22';
  c.fillRect(4 + 4 * 8 - 1, 20 + 2 * 8 - 1, 6, 6);
  grain(c, 12, rng);
}, { levels: 16 });

T.mirrorGlass = () => tex('mirrorGlass', 64, (c, rng) => {
  const f = fbm(64, rng, { octaves: 4, base: 5 });
  paintNoise(c, f, 0x30343e, 0x474c58, { contrast: 0.9 });
  stains(c, rng, { count: 8, color: 'rgba(20,22,26,0.4)', min: 6, max: 20 });
  speckle(c, rng, { count: 120, colors: ['rgba(120,126,140,.2)', 'rgba(16,16,20,.4)'] });
  grain(c, 14, rng);
}, { levels: 16 });

T.futon = () => tex('futon', 64, (c, rng) => {
  fill(c, '#8c8474');
  const f = fbm(64, rng, { octaves: 3, base: 9 });
  paintNoise(c, f, 0x7e7666, 0x9a927e, { contrast: 0.7, alpha: 0.85 });
  for (let i = 0; i < 4; i++) rect(c, 0, i * 16 + 6, 64, 2, 'rgba(90,84,70,0.5)');
  stains(c, rng, { count: 4, color: 'rgba(70,62,46,0.25)', min: 6, max: 16 });
  grain(c, 14, rng);
}, { levels: 16 });

T.paperNote = () => tex('paperNote', 64, (c, rng) => {
  fill(c, '#d8cfae');
  for (let i = 0; i < 9; i++) rect(c, 8, 10 + i * 5, 30 + rng() * 18, 1, '#4a4030');
  stains(c, rng, { count: 5, color: 'rgba(120,100,60,0.3)', min: 4, max: 12 });
  grain(c, 14, rng);
}, { levels: 16 });

// =====================================================================
//  registry
// =====================================================================

const _built = {};
/** Lazily build (and cache) a named texture. */
export function texture(name) {
  if (_built[name]) return _built[name];
  const f = T[name];
  if (!f) throw new Error(`unknown texture: ${name}`);
  return (_built[name] = f());
}
export function preloadAll(onProgress) {
  const names = Object.keys(T);
  names.forEach((n, i) => { texture(n); onProgress?.((i + 1) / names.length, n); });
  return names.length;
}
