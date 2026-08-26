import * as THREE from 'three';

/*
  Interface.
  ------------------------------------------------------------------
  Drawn into a canvas at the game's internal resolution and composited
  inside the post pass, so the UI is made of the same chunky pixels as
  the world. DOM text floating over a 426x240 image immediately breaks
  the illusion; this does not.

  Antialiased glyph edges are thresholded away after drawing, which
  turns any system font into a hard-edged bitmap font.
*/

const PAL = {
  text:    '#d6d2c4',
  dim:     '#8d8a7e',
  faint:   '#5e5c54',
  hi:      '#f2eee0',
  bad:     '#c06050',
  box:     'rgba(6,6,10,0.78)',
  boxLine: '#3a3830',
};

export class UI {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 426; this.canvas.height = 240;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.magFilter = THREE.NearestFilter;
    this.tex.minFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.colorSpace = THREE.NoColorSpace;
    this.tex.flipY = false;

    this.subtitle = null;     // {text, speaker, until, fade}
    this.prompt = null;       // string
    this.title = null;        // {text, sub, until, t}
    this.letterbox = 0;       // 0..1
    this.menu = null;         // {items, index, title, footer}
    this.notice = null;
    this.reticle = true;
    this.reticleHot = 0;
    this.hint = null;
    this.doc = null;          // {title, from, body}
    this.dirty = true;
    this.scale = 1;
    this.textSpeed = 1;      // multiplier on how long lines stay up
    this._lastKey = '';
  }

  resize(w, h) {
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w; this.canvas.height = h;
    this.dirty = true;
  }

  // ------------------------------------------------------- content API
  say(text, { speaker = null, dur = null, style = 'speech' } = {}) {
    const d = (dur ?? Math.max(1.8, 0.9 + text.length * 0.055)) * (this.textSpeed ?? 1);
    this.subtitle = { text, speaker, t: 0, dur: d, style };
    this.dirty = true;
  }
  clearSay() { this.subtitle = null; this.dirty = true; }

  setPrompt(p) {
    if (p === this.prompt) return;
    this.prompt = p; this.dirty = true;
  }
  setHint(h) { if (h !== this.hint) { this.hint = h; this.dirty = true; } }

  showTitle(text, sub = null, dur = 4) {
    this.title = { text, sub, t: 0, dur };
    this.dirty = true;
  }

  setLetterbox(v) {
    if (Math.abs(v - this.letterbox) < 0.004) return;
    this.letterbox = v; this.dirty = true;
  }

  showMenu(menu) { this.menu = menu; this.dirty = true; }
  hideMenu() { this.menu = null; this.dirty = true; }

  showDoc(doc) { this.doc = doc; this.dirty = true; }
  hideDoc() { this.doc = null; this.dirty = true; }

  flashNotice(text, dur = 2.6) { this.notice = { text, t: 0, dur }; this.dirty = true; }

  // ------------------------------------------------------- frame
  update(dt) {
    if (this.subtitle) {
      this.subtitle.t += dt;
      if (this.subtitle.t > this.subtitle.dur) { this.subtitle = null; this.dirty = true; }
      else if (this.subtitle.t < 0.35 || this.subtitle.dur - this.subtitle.t < 0.45) this.dirty = true;
    }
    if (this.title) {
      this.title.t += dt;
      this.dirty = true;
      if (this.title.t > this.title.dur) this.title = null;
    }
    if (this.notice) {
      this.notice.t += dt;
      this.dirty = true;
      if (this.notice.t > this.notice.dur) this.notice = null;
    }
    if (this.menu) this.dirty = true;
    if (this.dirty) { this.draw(); this.dirty = false; }
  }

  get active() {
    return !!(this.subtitle || this.prompt || this.title || this.menu || this.doc ||
      this.notice || this.hint || this.letterbox > 0.01 || this.reticleHot > 0);
  }

  // ------------------------------------------------------- drawing
  draw() {
    const c = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    c.clearRect(0, 0, W, H);
    c.textBaseline = 'middle';
    c.imageSmoothingEnabled = false;

    if (this.letterbox > 0.01) {
      const bh = Math.round(H * 0.115 * this.letterbox);
      c.fillStyle = '#000';
      c.fillRect(0, 0, W, bh);
      c.fillRect(0, H - bh, W, bh);
    }

    if (this.doc) this._drawDoc(c, W, H);
    else if (this.menu) this._drawMenu(c, W, H);
    else {
      if (this.reticle && this.reticleHot > 0) this._drawReticle(c, W, H);
      if (this.prompt) this._drawPrompt(c, W, H);
      if (this.hint) this._drawHint(c, W, H);
    }
    if (this.title) this._drawTitle(c, W, H);
    if (this.subtitle) this._drawSubtitle(c, W, H);
    if (this.notice) this._drawNotice(c, W, H);

    this._crispen();
    this.tex.needsUpdate = true;
  }

  /** Kill glyph antialiasing so everything is a hard pixel edge. */
  _crispen() {
    const c = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    const img = c.getImageData(0, 0, W, H);
    const d = img.data;
    for (let i = 3; i < d.length; i += 4) {
      const a = d[i];
      if (a === 0 || a === 255) continue;
      d[i] = a < 96 ? 0 : a > 200 ? 255 : a;
    }
    c.putImageData(img, 0, 0);
  }

  _font(c, size, weight = 'normal') {
    c.font = `${weight} ${size}px "Courier New", "DejaVu Sans Mono", monospace`;
  }

  _boxedText(c, lines, cx, y, { size = 10, pad = 5, align = 'center', color = PAL.text, maxW = 0 } = {}) {
    this._font(c, size, 'bold');
    let w = 0;
    for (const l of lines) w = Math.max(w, c.measureText(l).width);
    const lh = size + 4;
    const bw = Math.ceil(w) + pad * 2;
    const bh = lines.length * lh + pad * 2 - 4;
    const bx = align === 'center' ? Math.round(cx - bw / 2) : cx;
    c.fillStyle = PAL.box;
    c.fillRect(bx, y, bw, bh);
    c.strokeStyle = PAL.boxLine;
    c.lineWidth = 1;
    c.strokeRect(bx + 0.5, y + 0.5, bw - 1, bh - 1);
    c.fillStyle = color;
    c.textAlign = align === 'center' ? 'center' : 'left';
    lines.forEach((l, i) => {
      c.fillText(l, align === 'center' ? bx + bw / 2 : bx + pad, y + pad + i * lh + size / 2);
    });
    return { x: bx, y, w: bw, h: bh };
  }

  _drawSubtitle(c, W, H) {
    const s = this.subtitle;
    const fadeIn = Math.min(1, s.t / 0.22);
    const fadeOut = Math.min(1, (s.dur - s.t) / 0.35);
    const a = Math.max(0, Math.min(fadeIn, fadeOut));
    if (a <= 0) return;
    const size = 10;
    this._font(c, size, 'bold');
    const maxW = W - 60;
    const lines = wrap(c, s.text, maxW);
    const lh = size + 4;
    const bottom = H - Math.round(H * 0.115 * this.letterbox) - 12;
    let y = bottom - lines.length * lh;
    c.globalAlpha = a;
    if (s.speaker) {
      c.textAlign = 'center';
      this._font(c, 9, 'bold');
      c.fillStyle = PAL.faint;
      c.fillText(s.speaker.toUpperCase(), W / 2, y - 11);
      this._font(c, size, 'bold');
    }
    lines.forEach((l, i) => {
      const yy = y + i * lh + size / 2;
      c.textAlign = 'center';
      // hard 1px shadow instead of a blur - stays legible after crispening
      c.fillStyle = '#000';
      c.fillText(l, W / 2 + 1, yy + 1);
      c.fillStyle = s.style === 'thought' ? '#b9b6a8' : PAL.text;
      c.fillText(l, W / 2, yy);
    });
    c.globalAlpha = 1;
  }

  _drawPrompt(c, W, H) {
    const y = Math.round(H * 0.60);
    this._boxedText(c, [this.prompt], W / 2, y, { size: 9 });
  }

  _drawHint(c, W, H) {
    this._font(c, 9, 'bold');
    c.textAlign = 'left';
    c.fillStyle = '#000';
    c.fillText(this.hint, 11, 15);
    c.fillStyle = PAL.dim;
    c.fillText(this.hint, 10, 14);
  }

  /**
   * A single soft dot that opens into a thin ring when something is in
   * reach. Deliberately understated: corner brackets read as a shooter
   * HUD, which is the wrong game.
   */
  _drawReticle(c, W, H) {
    const cx = Math.round(W / 2), cy = Math.round(H / 2);
    const hot = Math.max(0, Math.min(1, this.reticleHot / 0.6));
    if (hot < 0.02) return;
    const r = Math.round(1 + hot * 2);
    c.fillStyle = '#000';
    c.fillRect(cx - r, cy, r * 2 + 1, 1);
    c.fillStyle = hot > 0.6 ? PAL.hi : PAL.dim;
    if (hot > 0.6) {
      // thin ring
      c.fillRect(cx - r, cy - 1, 2, 1); c.fillRect(cx + r - 1, cy - 1, 2, 1);
      c.fillRect(cx - r, cy + 1, 2, 1); c.fillRect(cx + r - 1, cy + 1, 2, 1);
      c.fillRect(cx - 1, cy - r, 1, 2); c.fillRect(cx - 1, cy + r - 1, 1, 2);
      c.fillRect(cx + 1, cy - r, 1, 2); c.fillRect(cx + 1, cy + r - 1, 1, 2);
    } else {
      c.fillRect(cx, cy, 1, 1);
    }
  }

  _drawTitle(c, W, H) {
    const t = this.title;
    const a = Math.min(1, t.t / 1.0) * Math.min(1, (t.dur - t.t) / 1.0);
    if (a <= 0) return;
    c.globalAlpha = Math.max(0, a);
    c.textAlign = 'center';
    this._font(c, 17, 'bold');
    const letters = [...t.text];
    // manual letterspacing; canvas letterSpacing is not universal
    const sp = 4;
    let total = 0;
    for (const ch of letters) total += c.measureText(ch).width + sp;
    let x = W / 2 - total / 2;
    for (const ch of letters) {
      const cw = c.measureText(ch).width;
      c.textAlign = 'left';
      c.fillStyle = '#000'; c.fillText(ch, x + 1, H * 0.44 + 1);
      c.fillStyle = PAL.hi; c.fillText(ch, x, H * 0.44);
      x += cw + sp;
    }
    if (t.sub) {
      this._font(c, 9, 'bold');
      c.textAlign = 'center';
      c.fillStyle = '#000'; c.fillText(t.sub, W / 2 + 1, H * 0.44 + 17);
      c.fillStyle = PAL.dim; c.fillText(t.sub, W / 2, H * 0.44 + 16);
    }
    c.globalAlpha = 1;
  }

  _drawNotice(c, W, H) {
    const n = this.notice;
    const a = Math.min(1, n.t / 0.3) * Math.min(1, (n.dur - n.t) / 0.6);
    c.globalAlpha = Math.max(0, a);
    this._font(c, 9, 'bold');
    c.textAlign = 'right';
    c.fillStyle = '#000'; c.fillText(n.text, W - 11, 15);
    c.fillStyle = PAL.text; c.fillText(n.text, W - 12, 14);
    c.globalAlpha = 1;
  }

  _drawMenu(c, W, H) {
    const m = this.menu;
    if (m.dim !== false) {
      c.fillStyle = `rgba(0,0,0,${m.dim ?? 0.72})`;
      c.fillRect(0, 0, W, H);
    }
    let y = m.top ?? Math.round(H * 0.30);

    if (m.title) {
      c.textAlign = 'center';
      this._font(c, 15, 'bold');
      const letters = [...m.title];
      const sp = 3;
      let total = 0;
      for (const ch of letters) total += c.measureText(ch).width + sp;
      let x = W / 2 - total / 2;
      c.textAlign = 'left';
      for (const ch of letters) {
        c.fillStyle = PAL.hi; c.fillText(ch, x, y);
        x += c.measureText(ch).width + sp;
      }
      y += 22;
    }
    if (m.subtitle) {
      this._font(c, 9, 'normal');
      c.textAlign = 'center';
      c.fillStyle = PAL.faint;
      for (const line of wrap(c, m.subtitle, W - 70)) { c.fillText(line, W / 2, y); y += 12; }
      y += 8;
    }

    this._font(c, 10, 'bold');
    const lh = m.lineHeight ?? 15;
    m.items.forEach((it, i) => {
      const sel = i === m.index;
      const dis = it.disabled;
      c.textAlign = 'center';
      const label = typeof it.label === 'function' ? it.label() : it.label;
      c.fillStyle = dis ? PAL.faint : sel ? PAL.hi : PAL.dim;
      c.fillText(label, W / 2, y + i * lh);
      if (sel && !dis) {
        const tw = c.measureText(label).width;
        c.fillStyle = PAL.hi;
        c.fillRect(Math.round(W / 2 - tw / 2 - 10), y + i * lh - 1, 3, 3);
        c.fillRect(Math.round(W / 2 + tw / 2 + 8), y + i * lh - 1, 3, 3);
      }
    });

    if (m.footer) {
      this._font(c, 8, 'normal');
      c.textAlign = 'center';
      c.fillStyle = PAL.faint;
      c.fillText(m.footer, W / 2, H - 12);
    }
    if (m.note) {
      this._font(c, 8, 'normal');
      c.textAlign = 'center';
      c.fillStyle = PAL.dim;
      let yy = y + m.items.length * lh + 10;
      for (const line of wrap(c, m.note, W - 60)) { c.fillText(line, W / 2, yy); yy += 10; }
    }
  }

  /** Full-screen reading panel for notes and documents. */
  _drawDoc(c, W, H) {
    const d = this.doc;
    c.fillStyle = 'rgba(0,0,0,0.86)';
    c.fillRect(0, 0, W, H);
    const pad = 26;
    const bx = pad, by = 18, bw = W - pad * 2, bh = H - 40;
    c.fillStyle = '#1a1712';
    c.fillRect(bx, by, bw, bh);
    c.strokeStyle = '#4a4438'; c.lineWidth = 1;
    c.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    let y = by + 16;
    this._font(c, 11, 'bold');
    c.textAlign = 'left';
    c.fillStyle = PAL.hi;
    c.fillText(d.title, bx + 12, y);
    if (d.from) {
      this._font(c, 8, 'normal');
      c.textAlign = 'right';
      c.fillStyle = PAL.faint;
      c.fillText(d.from, bx + bw - 12, y);
    }
    y += 10;
    c.fillStyle = '#3e3a30';
    c.fillRect(bx + 12, y, bw - 24, 1);
    y += 14;

    this._font(c, 9, 'normal');
    c.textAlign = 'left';
    c.fillStyle = PAL.text;
    for (const para of String(d.body).split('\n')) {
      if (!para.trim()) { y += 6; continue; }
      for (const l of wrap(c, para, bw - 26)) {
        c.fillText(l, bx + 13, y);
        y += 11;
        if (y > by + bh - 22) break;
      }
    }
    this._font(c, 8, 'normal');
    c.textAlign = 'center';
    c.fillStyle = PAL.faint;
    c.fillText(d.footer || '[ E ] CLOSE', W / 2, H - 12);
  }
}

function wrap(c, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(' ');
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (c.measureText(t).width > maxW && line) { out.push(line); line = w; }
      else line = t;
    }
    out.push(line);
  }
  return out;
}
