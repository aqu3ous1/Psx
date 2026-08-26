import * as THREE from 'three';

/*
  Procedural texture toolkit.
  ------------------------------------------------------------------
  Every texture in the game is painted at runtime into a small canvas
  (64-128px) and then deliberately degraded: posterised to a handful of
  levels per channel and ordered-dithered, which is how art actually
  looked once it had been squeezed into the PS1's 8-bit palettised VRAM.

  Nothing is loaded from disk. That keeps the build a single JS bundle
  and makes the whole art direction tweakable from one place.
*/

// ------------------------------------------------------------ rng
export function makeRng(seed = 1) {
  let s = seed >>> 0 || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;  s >>>= 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------ canvas
export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

export function fill(ctx, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

export function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x | 0, y | 0, Math.max(1, w | 0), Math.max(1, h | 0));
}

export function line(ctx, x0, y0, x1, y1, color, wdt = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = wdt;
  ctx.beginPath();
  ctx.moveTo(x0 + 0.5, y0 + 0.5);
  ctx.lineTo(x1 + 0.5, y1 + 0.5);
  ctx.stroke();
}

// ------------------------------------------------------------ colour
export function rgb(r, g, b) { return `rgb(${r | 0},${g | 0},${b | 0})`; }
export function rgba(r, g, b, a) { return `rgba(${r | 0},${g | 0},${b | 0},${a})`; }

export function hexToRgb(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}
export function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
}
export function shade(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  const f = amt >= 0 ? (v) => v + (255 - v) * amt : (v) => v * (1 + amt);
  return rgb(f(r), f(g), f(b));
}

// ------------------------------------------------------------ noise
/** Tileable value-noise lattice. */
export function lattice(n, rng) {
  const a = new Float32Array(n * n);
  for (let i = 0; i < a.length; i++) a[i] = rng();
  return { n, a };
}
function smooth(t) { return t * t * (3 - 2 * t); }

export function sampleLattice(L, x, y) {
  const n = L.n;
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = smooth(x - xi), yf = smooth(y - yi);
  const x0 = ((xi % n) + n) % n, y0 = ((yi % n) + n) % n;
  const x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
  const a = L.a[y0 * n + x0], b = L.a[y0 * n + x1];
  const c = L.a[y1 * n + x0], d = L.a[y1 * n + x1];
  return (a + (b - a) * xf) * (1 - yf) + (c + (d - c) * xf) * yf;
}

/** Tileable fbm over a `size`-wide texture. Returns Float32Array(size*size) in 0..1 */
export function fbm(size, rng, { octaves = 4, base = 4, gain = 0.5, lacunarity = 2 } = {}) {
  const out = new Float32Array(size * size);
  let amp = 1, tot = 0, freq = base;
  for (let o = 0; o < octaves; o++) {
    const n = Math.max(2, Math.round(freq));
    const L = lattice(n, rng);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        out[y * size + x] += amp * sampleLattice(L, (x / size) * n, (y / size) * n);
      }
    }
    tot += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

/** Paint an fbm field as a colour ramp between two hex colours. */
export function paintNoise(ctx, field, colA, colB, { contrast = 1, bias = 0, alpha = 1 } = {}) {
  const s = ctx.canvas.width;
  const img = ctx.getImageData(0, 0, s, s);
  const d = img.data;
  for (let i = 0; i < s * s; i++) {
    let t = (field[i] - 0.5) * contrast + 0.5 + bias;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const c = mixHex(colA, colB, t);
    const o = i * 4;
    d[o] = d[o] * (1 - alpha) + c[0] * alpha;
    d[o + 1] = d[o + 1] * (1 - alpha) + c[1] * alpha;
    d[o + 2] = d[o + 2] * (1 - alpha) + c[2] * alpha;
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Paint a flat colour through a mask derived from a noise field.
 * Use this for patches (dirt in grass, damp on plaster) - blending a
 * ramp toward black instead just darkens the whole albedo.
 */
export function maskPaint(ctx, field, color, {
  threshold = 0.55, softness = 0.12, alpha = 1, invert = false,
} = {}) {
  const s = ctx.canvas.width, h = ctx.canvas.height;
  const [cr, cg, cb] = hexToRgb(color);
  const img = ctx.getImageData(0, 0, s, h);
  const d = img.data;
  for (let i = 0; i < s * h; i++) {
    let m = (field[i] - threshold) / softness;
    m = m < 0 ? 0 : m > 1 ? 1 : m;
    if (invert) m = 1 - m;
    const a = m * alpha;
    if (a <= 0) continue;
    const o = i * 4;
    d[o] = d[o] * (1 - a) + cr * a;
    d[o + 1] = d[o + 1] * (1 - a) + cg * a;
    d[o + 2] = d[o + 2] * (1 - a) + cb * a;
  }
  ctx.putImageData(img, 0, 0);
}

/** Per-pixel monochrome grain - the single most "PS1 texture" operation. */
export function grain(ctx, amount, rng, { mono = true } = {}) {
  const s = ctx.canvas.width, h = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, s, h);
  const d = img.data;
  for (let i = 0; i < s * h; i++) {
    const o = i * 4;
    if (mono) {
      const n = (rng() - 0.5) * amount;
      d[o] = clamp255(d[o] + n);
      d[o + 1] = clamp255(d[o + 1] + n);
      d[o + 2] = clamp255(d[o + 2] + n);
    } else {
      d[o] = clamp255(d[o] + (rng() - 0.5) * amount);
      d[o + 1] = clamp255(d[o + 1] + (rng() - 0.5) * amount);
      d[o + 2] = clamp255(d[o + 2] + (rng() - 0.5) * amount);
    }
  }
  ctx.putImageData(img, 0, 0);
}

function clamp255(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }

/** Posterise with 4x4 ordered dithering. Levels per channel, PS1 style. */
const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];
export function posterize(ctx, levels = 16) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const q = levels - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const dth = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * (255 / q);
      for (let c = 0; c < 3; c++) {
        const v = d[o + c] + dth;
        d[o + c] = clamp255(Math.round(Math.round((v / 255) * q) / q * 255));
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Multiply darkening near the texture edges - fakes contact shadow / grime. */
export function edgeDarken(ctx, strength = 0.35, softness = 0.25) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = Math.min(x, w - 1 - x) / (w * softness);
      const dy = Math.min(y, h - 1 - y) / (h * softness);
      const e = Math.min(1, Math.min(dx, dy));
      const f = 1 - strength * (1 - e);
      const o = (y * w + x) * 4;
      d[o] *= f; d[o + 1] *= f; d[o + 2] *= f;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Blotchy stains - damp, rot, water damage. Used everywhere in the house. */
export function stains(ctx, rng, { count = 6, color = 'rgba(40,32,22,0.30)', min = 6, max = 22 } = {}) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const cx = rng() * w, cy = rng() * h;
    const r = min + rng() * (max - min);
    // draw offset copies so stains wrap across the seam
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const g = ctx.createRadialGradient(cx + ox * w, cy + oy * h, 0, cx + ox * w, cy + oy * h, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx + ox * w - r, cy + oy * h - r, r * 2, r * 2);
    }
  }
  ctx.restore();
}

/**
 * Vertical run-off streaks. The single most useful operation for
 * concrete and render: weathered Japanese exteriors are defined by the
 * dark tails that run down from every sill, joint and parapet, and a
 * flat noise fill without them reads as untextured plastic.
 */
export function streaks(ctx, rng, {
  count = 14, color = 'rgba(40,38,32,0.30)', minW = 1, maxW = 4,
  from = 0, len = 1, fade = true,
} = {}) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  for (let i = 0; i < count; i++) {
    const x = (rng() * w) | 0;
    const sw = minW + ((rng() * (maxW - minW)) | 0);
    const y0 = from * h + rng() * h * 0.25;
    const y1 = Math.min(h, y0 + h * len * (0.35 + rng() * 0.75));
    if (fade) {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, color);
      g.addColorStop(0.65, color.replace(/[\d.]+\)$/, '0.10)'));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
    } else ctx.fillStyle = color;
    ctx.fillRect(x, y0, sw, y1 - y0);
    // a lighter edge on one side sells it as a channel rather than a line
    if (rng() > 0.55) {
      ctx.fillStyle = 'rgba(190,186,176,0.07)';
      ctx.fillRect(x + sw, y0, 1, y1 - y0);
    }
  }
}

/** Random speckles / chips / dirt flecks. */
export function speckle(ctx, rng, { count = 120, colors = ['rgba(0,0,0,0.25)'], size = 1 } = {}) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[(rng() * colors.length) | 0];
    const s = 1 + ((rng() * size) | 0);
    ctx.fillRect((rng() * w) | 0, (rng() * h) | 0, s, s);
  }
}

// ------------------------------------------------------------ text
let _cjkOk = null;
/** Detect whether the browser can actually draw CJK, so we never ship tofu. */
export function cjkSupported() {
  if (_cjkOk !== null) return _cjkOk;
  try {
    const c = canvas(24, 24);
    c.font = '20px sans-serif';
    c.fillStyle = '#fff';
    c.fillText('商', 1, 20);                       // 商
    const a = c.getImageData(0, 0, 24, 24).data.join(',');
    c.clearRect(0, 0, 24, 24);
    c.fillText('\ue000', 1, 20);                       // private use = guaranteed tofu
    const b = c.getImageData(0, 0, 24, 24).data.join(',');
    _cjkOk = a !== b;
  } catch (e) { _cjkOk = false; }
  return _cjkOk;
}

const ROMAJI = {
  '商店': 'SHOTEN', 'ラーメン': 'RAMEN', '定食': 'TEISHOKU', '酒': 'SAKE',
  'たばこ': 'TABAKO', '営業中': 'OPEN', 'バス停': 'BUS', '危険': 'DANGER',
  '立入禁止': 'KEEP OUT', '出口': 'EXIT', '準備中': 'CLOSED', '自販機': 'JIHANKI',
  '民宿': 'MINSHUKU', '薬': 'KUSURI', '米': 'KOME', '電話': 'DENWA',
};

/**
 * Draw a label. Falls back to romaji when no CJK font exists so the sign
 * still reads as a sign instead of a row of empty rectangles.
 */
export function label(ctx, text, x, y, {
  size = 12, color = '#fff', align = 'center', vertical = false,
  font = 'sans-serif', weight = 'bold',
} = {}) {
  let t = text;
  if (!cjkSupported() && /[\u3000-\u9fff\uff00-\uffef]/.test(text)) {
    t = ROMAJI[text] || text.replace(/[\u3000-\u9fff\uff00-\uffef]/g, '');
    if (!t) return;
    vertical = false;
    size = Math.round(size * 0.8);
  }
  ctx.save();
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.font = `${weight} ${size}px ${font}`;
  if (vertical) {
    ctx.textAlign = 'center';
    const chars = [...t];
    const step = size + 1;
    let yy = y - ((chars.length - 1) * step) / 2;
    for (const ch of chars) { ctx.fillText(ch, x, yy); yy += step; }
  } else {
    ctx.textAlign = align;
    ctx.fillText(t, x, y);
  }
  ctx.restore();
}

// ------------------------------------------------------------ texture
const _cache = new Map();

export function texFromCtx(ctx, {
  repeat = [1, 1], wrap = THREE.RepeatWrapping, flipY = true,
} = {}) {
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;   // no mips: PS1 had none, and the
  t.generateMipmaps = false;           // shimmer at distance is the look
  t.wrapS = wrap; t.wrapT = wrap;
  t.repeat.set(repeat[0], repeat[1]);
  t.flipY = flipY;
  t.colorSpace = THREE.NoColorSpace;   // gamma-space pipeline, no decode
  t.anisotropy = 1;
  t.needsUpdate = true;
  return t;
}

/** Memoised texture builder. `fn(ctx, rng)` paints; result is cached by key. */
export function tex(key, size, fn, opts = {}) {
  if (_cache.has(key)) return _cache.get(key);
  const ctx = canvas(size, opts.height ?? size);
  const rng = makeRng(opts.seed ?? hashStr(key));
  fn(ctx, rng);
  if (opts.posterize !== false) posterize(ctx, opts.levels ?? 16);
  const t = texFromCtx(ctx, opts);
  t.name = key;
  _cache.set(key, t);
  return t;
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function clearTexCache() {
  for (const t of _cache.values()) t.dispose();
  _cache.clear();
}
export const texCache = _cache;
