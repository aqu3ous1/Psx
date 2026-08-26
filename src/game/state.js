/*
  Persistent state.
  ------------------------------------------------------------------
  One localStorage slot. Chapters are checkpoints; nothing finer is
  saved, because a horror game that lets you save mid-corridor lets you
  save the tension away too.
*/

const KEY = 'laststop.save.v1';
const OPTKEY = 'laststop.opts.v1';

export const DEFAULT_STATE = {
  chapter: 0,
  night: 0,
  notes: [],
  seen: {},
  endings: [],
  playtime: 0,
  finished: false,
};

export const DEFAULT_OPTS = {
  internalHeight: 240,
  affine: 1,
  jitter: 1,
  scanlines: 0.06,
  vignette: 0.36,
  grain: 0.038,
  aberration: 0.6,
  sensitivity: 1.0,
  invertY: false,
  volMaster: 0.85,
  volSfx: 1.0,
  volAmb: 1.0,
  volMusic: 1.0,
  subtitles: true,
  fov: 62,
  headBob: 1,
};

export class GameState {
  constructor() {
    this.s = { ...DEFAULT_STATE };
    this.opts = { ...DEFAULT_OPTS };
    this.loadOptions();
  }

  // ------------------------------------------------------- save slot
  hasSave() {
    try { return !!localStorage.getItem(KEY); } catch (e) { return false; }
  }
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      this.s = { ...DEFAULT_STATE, ...d };
      this.s.notes = Array.isArray(d.notes) ? d.notes : [];
      return true;
    } catch (e) { return false; }
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (e) { /* private mode */ }
  }
  wipe() {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    this.s = { ...DEFAULT_STATE };
  }
  newGame() {
    this.s = { ...DEFAULT_STATE, notes: [] };
    this.save();
  }

  // ------------------------------------------------------- options
  loadOptions() {
    try {
      const raw = localStorage.getItem(OPTKEY);
      if (raw) this.opts = { ...DEFAULT_OPTS, ...JSON.parse(raw) };
    } catch (e) { /* defaults */ }
  }
  saveOptions() {
    try { localStorage.setItem(OPTKEY, JSON.stringify(this.opts)); } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------- progress
  get chapter() { return this.s.chapter; }
  set chapter(v) { this.s.chapter = v; this.save(); }

  hasNote(id) { return this.s.notes.includes(id); }
  addNote(id) {
    if (this.hasNote(id)) return false;
    this.s.notes.push(id);
    this.save();
    return true;
  }
  get noteCount() { return this.s.notes.length; }

  mark(k) { this.s.seen[k] = true; this.save(); }
  saw(k) { return !!this.s.seen[k]; }

  addEnding(id) {
    if (!this.s.endings.includes(id)) { this.s.endings.push(id); }
    this.s.finished = true;
    this.save();
  }
}

/*
  The notes. Eight of them, scattered across the whole game.
  Finding six unlocks the second ending.
*/
export const NOTES = {
  relocation: {
    title: 'RELOCATION NOTICE',
    from: 'Your room',
    body: `FUKUGAWA DAM PROJECT - PHASE II

To residents of the Fukugawa district:

Compensation payments will be finalised on the 30th. All households
must vacate before water testing begins.

We thank you for your long cooperation.

- Prefectural Water Bureau`,
  },
  timetable: {
    title: 'BUS TIMETABLE',
    from: 'The bus stop',
    body: `FUKUGAWA LINE - WEEKDAYS

The last service is marked in red.

Someone has drawn a line through every departure except
the last one, over and over, until the paper tore.

Below, in different ink:
"it doesn't come back"`,
  },
  shopnote: {
    title: 'HANDWRITTEN SIGN',
    from: 'The shopping street',
    body: `CLOSED FOR THE TIME BEING.

Thank you for forty-one years.

The tape holding it up has gone brown and brittle.
It has been there a long time.`,
  },
  ticket: {
    title: 'BUS TICKET',
    from: 'Your coat pocket',
    body: `Boarding number 3.
FUKUGAWA - fare 240 yen.

The date is printed faintly along the edge.

It is not this year. It is not close to this year.`,
  },
  photo: {
    title: 'FAMILY PHOTOGRAPH',
    from: 'The front room',
    body: `Three people on the step of this house, squinting into
the sun. A woman, an older woman, a boy of about nine.

The boy's face has been worn away - not torn, not cut.
Rubbed, patiently, by a thumb, over many years.`,
  },
  diary: {
    title: 'A PAGE FROM A DIARY',
    from: 'The altar room',
    body: `They say the water will come up to the second floor.
Mother will not sign. She says her mother is in this ground
and she will not have her under a lake.

Kaito asks every day when we are moving.
I have stopped answering him.`,
  },
  register: {
    title: 'HOUSEHOLD REGISTER',
    from: 'The back room',
    body: `MORI household - Fukugawa 4-2

MORI Sadako .......... deceased
MORI Yuki ............ deceased
MORI Kaito ........... 

The third line was never completed.
The ink of the first two is much older.`,
  },
  last: {
    title: 'THE LAST PAGE',
    from: 'The cellar',
    body: `We stayed. The three of us stayed.

The water came in November and it was very quiet.
It was not like being cold. It was like being told
something in a language you almost know.

Kaito, if you are reading this, you have come home
the long way round.

Stop taking the bus.`,
  },
};
