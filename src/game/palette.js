/*
  Art direction.
  ------------------------------------------------------------------
  One rule governs the whole look, and it is the rule the reference
  photographs follow: darkness lives in the ALBEDO, not in the light.

  At 15-bit output there are only 32 levels per channel. If you light a
  night scene by multiplying bright textures by 0.1, everything lands in
  the bottom two levels and the image collapses into black mush. So the
  textures are painted at night values, the light multiplier sits near
  1.0, and depth comes from fog, vignette and colour temperature.
*/

export const NIGHT = {
  // sky - measured against the reference frames: the night sky there sits
  // around RGB 21,15,24. Purple, and much darker than instinct suggests.
  zenith:      0x1a1424,
  horizon:     0x271e2e,
  horizonWarm: 0x2e2431,
  cloud:       0x211a2c,
  cloudLit:    0x2d2439,
  star:        0x9c98ab,

  // fog / atmosphere
  fog:         0x1e1a28,
  fogFar:      0x241f30,

  // hemisphere bake. Deliberately NOT very blue: the reference ground
  // reads green (B/G ~ 0.67), which a blue moon wash would destroy.
  sky:         0x5c6a5e,
  bounce:      0x22242a,
  moon:        0x8fa0b4,

  // practical light colours
  sodium:      0xffb257,   // old street lamps, house windows
  fluoro:      0xdcf5e2,   // convenience store, vending machines
  neonGreen:   0x63e08a,
  neonRed:     0xff5a4a,
  tungsten:    0xffc98a,
  tv:          0x8fb6d8,
};

// The field is colder and emptier than the town.
export const FIELD = {
  ...NIGHT,
  fog:      0x1e1a28,
  fogFar:   0x241f30,
  sky:      0x5c6a5e,
  bounce:   0x212228,
};

export const TOWN = {
  ...NIGHT,
  fog:      0x231d2e,
  sky:      0x646c72,
  bounce:   0x282730,
};

export const INTERIOR = {
  fog:      0x120e16,
  fogFar:   0x160f1a,
  sky:      0x3a3644,
  bounce:   0x1a1720,
  tungsten: 0xffc98a,
};

/** Density values tuned per space - interiors need almost none. */
export const FOG = {
  field:     0.032,
  fieldDeep: 0.045,
  town:      0.030,
  bus:       0.055,
  interior:  0.075,
  void:      0.14,
};
