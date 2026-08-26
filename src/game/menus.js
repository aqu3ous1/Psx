import { NOTES, DEFAULT_OPTS } from './state.js';
import { CHAPTERS } from './script.js';

/*
  Menus.
  ------------------------------------------------------------------
  Built as plain data and rendered by the UI canvas, so the whole
  interface stays inside the game's own 426x240 image.

  The options list is long on purpose. This genre attracts people who
  want the vertex wobble at exactly their own preferred intensity, and
  it also lets anyone who finds the effects uncomfortable turn them
  off without giving up the game.
*/

function opt(label, get, set, { step = 0.1, min = 0, max = 1, fmt = null } = {}) {
  const show = fmt || ((v) => `${Math.round(v * 100)}%`);
  return {
    label: () => `${label}   ${show(get())}`,
    onLeft: () => set(clamp(round(get() - step, step), min, max)),
    onRight: () => set(clamp(round(get() + step, step), min, max)),
    onSelect: () => set(clamp(round(get() + step, step), min, max)),
  };
}
function toggle(label, get, set) {
  return {
    label: () => `${label}   ${get() ? 'ON' : 'OFF'}`,
    onLeft: () => set(!get()), onRight: () => set(!get()), onSelect: () => set(!get()),
  };
}
function choice(label, values, get, set, fmt = String) {
  return {
    label: () => `${label}   ${fmt(get())}`,
    onLeft: () => { const i = values.indexOf(get()); set(values[(i - 1 + values.length) % values.length]); },
    onRight: () => { const i = values.indexOf(get()); set(values[(i + 1) % values.length]); },
    onSelect: () => { const i = values.indexOf(get()); set(values[(i + 1) % values.length]); },
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round = (v, step) => Math.round(v / step) * step;

export function buildMenus(g) {
  const O = () => g.state.opts;
  const apply = () => g.applyOptions();

  return {
    // ------------------------------------------------------ title
    title: () => ({
      title: 'THE LAST STOP',
      subtitle: 'You fell asleep on the bus.',
      dim: 0.38,
      top: 46,
      canBack: false,
      footer: 'W / S  SELECT      E  CONFIRM',
      items: [
        {
          label: 'CONTINUE',
          disabled: !g.state.hasSave(),
          onSelect: () => { g.state.load(); g.beginChapter(g.state.chapter); },
        },
        {
          label: 'NEW GAME',
          onSelect: () => {
            if (g.state.hasSave()) g.openMenu('confirmNew');
            else { g.state.newGame(); g.beginChapter(0); }
          },
        },
        {
          label: 'CHAPTERS',
          disabled: !g.state.s.finished,
          onSelect: () => g.openMenu('chapters'),
        },
        { label: 'NOTES', disabled: g.state.noteCount === 0, onSelect: () => g.openMenu('notes') },
        { label: 'OPTIONS', onSelect: () => g.openMenu('options') },
      ],
    }),

    confirmNew: () => ({
      title: 'NEW GAME',
      subtitle: 'This will overwrite your saved progress.',
      top: 100,
      items: [
        { label: 'CANCEL', onSelect: () => g.closeMenu() },
        { label: 'OVERWRITE', onSelect: () => { g.state.newGame(); g.beginChapter(0); } },
      ],
    }),

    // ------------------------------------------------------ pause
    pause: () => ({
      title: 'PAUSED',
      dim: 0.68,
      top: 76,
      footer: 'ESC  RESUME',
      items: [
        { label: 'RESUME', onSelect: () => g.closeMenu() },
        { label: 'NOTES', disabled: g.state.noteCount === 0, onSelect: () => g.openMenu('notes') },
        { label: 'OPTIONS', onSelect: () => g.openMenu('options') },
        { label: 'RESTART CHAPTER', onSelect: () => g.beginChapter(g.state.chapter) },
        { label: 'QUIT TO TITLE', onSelect: () => g.toTitle() },
      ],
    }),

    // ------------------------------------------------------ options
    options: () => ({
      title: 'OPTIONS',
      top: 52,
      lineHeight: 13,
      footer: 'A / D  ADJUST      ESC  BACK',
      items: [
        choice('RESOLUTION', [180, 240, 288, 360, 480],
          () => O().internalHeight, (v) => { O().internalHeight = v; apply(); },
          (v) => `${Math.round(v * 16 / 9)} x ${v}`),
        opt('VERTEX JITTER', () => O().jitter, (v) => { O().jitter = v; apply(); },
          { step: 0.25, min: 0, max: 2 }),
        opt('AFFINE WARP', () => O().affine, (v) => { O().affine = v; apply(); },
          { step: 0.25, min: 0, max: 1 }),
        opt('SCANLINES', () => O().scanlines, (v) => { O().scanlines = v; apply(); },
          { step: 0.02, min: 0, max: 0.24, fmt: (v) => `${Math.round(v / 0.24 * 100)}%` }),
        opt('VIGNETTE', () => O().vignette, (v) => { O().vignette = v; apply(); },
          { step: 0.06, min: 0, max: 0.72, fmt: (v) => `${Math.round(v / 0.72 * 100)}%` }),
        opt('FILM GRAIN', () => O().grain, (v) => { O().grain = v; apply(); },
          { step: 0.012, min: 0, max: 0.12, fmt: (v) => `${Math.round(v / 0.12 * 100)}%` }),
        opt('COLOUR FRINGE', () => O().aberration, (v) => { O().aberration = v; apply(); },
          { step: 0.4, min: 0, max: 3.2, fmt: (v) => `${Math.round(v / 3.2 * 100)}%` }),
        { label: 'MORE...', onSelect: () => g.replaceMenu('options2') },
        { label: 'BACK', onSelect: () => g.closeMenu() },
      ],
    }),

    options2: () => ({
      title: 'OPTIONS',
      top: 52,
      lineHeight: 13,
      footer: 'A / D  ADJUST      ESC  BACK',
      items: [
        opt('LOOK SPEED', () => O().sensitivity, (v) => { O().sensitivity = v; apply(); },
          { step: 0.1, min: 0.2, max: 3 }),
        toggle('INVERT Y', () => O().invertY, (v) => { O().invertY = v; apply(); }),
        opt('FIELD OF VIEW', () => O().fov, (v) => { O().fov = v; apply(); },
          { step: 4, min: 50, max: 90, fmt: (v) => `${Math.round(v)}` }),
        opt('HEAD BOB', () => O().headBob, (v) => { O().headBob = v; apply(); },
          { step: 0.25, min: 0, max: 1.5 }),
        opt('MASTER VOLUME', () => O().volMaster, (v) => { O().volMaster = v; apply(); }, { step: 0.1 }),
        opt('AMBIENCE', () => O().volAmb, (v) => { O().volAmb = v; apply(); }, { step: 0.1 }),
        opt('EFFECTS', () => O().volSfx, (v) => { O().volSfx = v; apply(); }, { step: 0.1 }),
        opt('MUSIC', () => O().volMusic, (v) => { O().volMusic = v; apply(); }, { step: 0.1 }),
        opt('TEXT SPEED', () => O().textSpeed, (v) => { O().textSpeed = v; apply(); },
          { step: 0.25, min: 0.5, max: 2.5, fmt: (v) => (v === 1 ? 'NORMAL' : `${v.toFixed(2)}x`) }),
        {
          label: 'RESET TO DEFAULTS',
          onSelect: () => { Object.assign(O(), DEFAULT_OPTS); apply(); },
        },
        { label: 'BACK', onSelect: () => g.replaceMenu('options') },
      ],
    }),

    // ------------------------------------------------------ notes
    notes: () => {
      const found = Object.keys(NOTES).filter(k => g.state.hasNote(k));
      return {
        title: 'NOTES',
        subtitle: `${found.length} of ${Object.keys(NOTES).length} found`,
        top: 74,
        lineHeight: 13,
        footer: 'E  READ      ESC  BACK',
        items: [
          ...found.map(k => ({
            label: NOTES[k].title,
            onSelect: () => { g.closeMenu(); g.showDoc({ ...NOTES[k] }); },
          })),
          { label: 'BACK', onSelect: () => g.closeMenu() },
        ],
      };
    },

    // ------------------------------------------------------ chapters
    chapters: () => ({
      title: 'CHAPTERS',
      top: 70,
      lineHeight: 14,
      footer: 'E  PLAY      ESC  BACK',
      items: [
        ...CHAPTERS.map((c, i) => ({
          label: `${String(i + 1).padStart(2, '0')}   ${c.title}`,
          onSelect: () => g.beginChapter(i),
        })),
        { label: 'BACK', onSelect: () => g.closeMenu() },
      ],
    }),

    // ------------------------------------------------------ credits
    credits: () => ({
      title: 'THE LAST STOP',
      subtitle: 'Thank you for playing.',
      top: 96,
      canBack: false,
      note: 'Built with no external assets: every texture, every sound and every model in this game is generated at runtime.',
      items: [
        { label: 'RETURN TO TITLE', onSelect: () => g.toTitle() },
      ],
    }),
  };
}
