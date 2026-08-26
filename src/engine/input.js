/*
  Input.
  ------------------------------------------------------------------
  Pointer lock for looking, a held-key set for moving, and an action
  edge-buffer so a tap during a paused frame is never swallowed.
*/

const KEYMAP = {
  KeyW: 'fwd', ArrowUp: 'fwd',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
  KeyE: 'use', Enter: 'use', Space: 'use',
  KeyF: 'light',
  Escape: 'menu',
  Tab: 'journal',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.mouse = { dx: 0, dy: 0 };
    this.locked = false;
    this.sensitivity = 0.0022;
    this.invertY = false;
    this.enabled = true;
    this._onLock = null;
    this._blocked = false;   // set while a menu owns the keyboard

    addEventListener('keydown', (e) => {
      const a = KEYMAP[e.code];
      if (a === 'journal' || (a === 'use' && e.code === 'Space')) e.preventDefault();
      if (e.repeat) return;
      if (!a) return;
      this.held.add(a);
      this.pressed.add(a);
    });
    addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (a) this.held.delete(a);
    });
    addEventListener('blur', () => { this.held.clear(); });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      this._onLock?.(this.locked);
    });
    canvas.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      this.mouse.dx += e.movementX || 0;
      this.mouse.dy += e.movementY || 0;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (this.locked && e.button === 0) this.pressed.add('use');
    });
  }

  onLockChange(fn) { this._onLock = fn; }

  requestLock() {
    if (this.locked) return;
    const p = this.canvas.requestPointerLock?.();
    if (p && p.catch) p.catch(() => { /* browser refused; menu handles it */ });
  }
  releaseLock() { if (this.locked) document.exitPointerLock?.(); }

  /** Consume the look delta for this frame. */
  takeLook() {
    const d = { x: this.mouse.dx * this.sensitivity, y: this.mouse.dy * this.sensitivity * (this.invertY ? -1 : 1) };
    this.mouse.dx = 0; this.mouse.dy = 0;
    return d;
  }

  down(a) { return !this._blocked && this.held.has(a); }
  /** True once per press. */
  hit(a) {
    if (this.pressed.has(a)) { this.pressed.delete(a); return true; }
    return false;
  }
  clearPressed() { this.pressed.clear(); }
  block(v) { this._blocked = v; if (v) this.held.clear(); }

  /** Normalised movement vector in local space (x = strafe, z = forward). */
  moveAxis() {
    let x = 0, z = 0;
    if (this.down('fwd')) z += 1;
    if (this.down('back')) z -= 1;
    if (this.down('right')) x += 1;
    if (this.down('left')) x -= 1;
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    return { x, z };
  }
}
