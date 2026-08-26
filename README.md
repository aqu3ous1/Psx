# THE LAST STOP

A PSX-style subliminal horror game. You fell asleep on the bus.

You live in Fukugawa, a rural town of four hundred and eleven people, most
of whom are no longer there. You take the 23:40 home. One night you fall
asleep on it, and the driver wakes you at the end of the line: a bus stop in
an empty field, with one house on the horizon and its windows lit.

There is no other bus tonight. There is no other bus at all.

It happens again the next night, and the night after that, and each time you
get a little closer to the house before you wake up. On the fifth night you
do not wake up.

**Roughly 60-90 minutes. Two endings.**

---

## Playing

```
npm install
npm run dev          # http://localhost:5173
```

To produce a distributable build (this is what you upload to itch.io as an
HTML5 game — zip the contents of `dist/`):

```
npm run build
```

The build is relative-pathed, so it also runs from a plain static host or
straight off disk.

### Controls

| | |
|---|---|
| `W A S D` | move |
| mouse | look |
| `E` / left click | interact, advance |
| `F` | torch (once you have one) |
| `Shift` | walk faster |
| `Tab` | notes |
| `Esc` | pause |

Menus are driven with `W`/`S` to select, `A`/`D` to adjust a value, and `E`
to confirm.

---

## The look

The renderer reproduces the four artefacts that actually define PlayStation 1
rasterisation, rather than just desaturating a modern image:

**Vertex snapping.** The console had no sub-pixel precision in its geometry
transform, so vertices landed on an integer screen grid and crawled between
pixels as the camera moved. Reproduced by quantising the position in NDC in
the vertex shader, guarded against `w <= 0` so geometry crossing the near
plane does not detonate.

**Affine texture mapping.** There was no perspective correction on UVs, so
textures visibly swim and shear across large triangles. The GPU interpolates
varyings with perspective correction — `interp(v) = affine(v/w) / affine(1/w)`
— so feeding it `uv * w` and `w` separately lets the fragment stage recover
pure `affine(uv)` as `vUvW.xy / vUvW.z`.

**Per-vertex Gouraud lighting.** No per-pixel lighting existed. Static light
here is baked into vertex colours on the CPU at level-build time, with real
shadow rays and hemisphere occlusion — things the hardware never had, folded
down into a single colour per vertex, which is exactly what studios shipped
inside their models. A small number of dynamic lights (the torch, flickering
signs) are added in the shader on top.

**Per-vertex fog, and a 15-bit output stage.** The scene renders into a
240-line buffer and is composited through an ordered 4×4 Bayer dither down to
32 levels per channel, then blown up by an exact integer factor so upscaling
never produces uneven pixel blocks.

Everything the renderer does can be dialled back individually in Options —
jitter, affine warp, scanlines, vignette, grain and colour fringing — for
players who find any of it uncomfortable.

### Lighting, and why the night is not just "dark"

The one rule the whole art direction follows is that **darkness lives in the
albedo, not in the light**. At 15-bit output there are only 32 levels per
channel; lighting bright textures by 0.1 to make night puts everything in the
bottom two levels and the image collapses into black mush. So textures are
painted at night values, the light multiplier sits near 1.0, and depth comes
from fog, vignette and colour temperature.

The palettes were graded numerically against the two reference photographs
rather than by eye — matching mean luminance and the per-channel ratios of
the sky, midground and ground bands.

---

## No assets

There are no images, models or sounds in this repository. There is no `assets/`
directory. Every texture is painted into a canvas at load time and then
deliberately degraded — posterised to a handful of levels per channel and
ordered-dithered, which is what art looked like once it had been squeezed
into palettised VRAM. Every model is built by a small immediate-mode
modeller with a transform stack. Every sound is synthesised in WebAudio:
the wind, the insects, the diesel idle, the mains hum, the footsteps for
each surface, the door creaks, the stingers.

The whole game is the JavaScript bundle.

---

## Layout

```
src/
  engine/
    material.js   PSX shader: snapping, affine UVs, vertex light, fog
    renderer.js   low-res buffer + 15-bit dithered output stage
    light.js      CPU vertex-light bake, shadow rays, hemisphere AO
    geo.js        immediate-mode low-poly modeller
    tex.js        procedural texture toolkit
    sky.js        sky dome, mountain ridges, ground mist
    audio.js      WebAudio synthesis for every sound in the game
    ui.js         interface drawn into the game's own 426x240 image
    collide.js    AABB collision, terrain query
    input.js      keyboard, pointer lock
  world/
    field.js      the bus stop, the field, the house on the horizon
    town.js       Fukugawa
    bus.js        the bus, inside and out
    apartment.js  your room
    house.js      inside the house, and the cellar
    props.js  buildings.js  furniture.js  interior.js  assemble.js
  game/
    game.js       shell: levels, loop, interaction, menus
    script.js     the six chapters
    director.js   async sequencing the chapters are written against
    horror.js     subliminal flashes, the watcher
    textures.js   the texture set
    materials.js  group name -> material
    palette.js    the art direction
    state.js      saves, options, the notes
    menus.js
tools/
  shot.mjs      boots the game and screenshots named camera presets
  play.mjs      drives a playthrough with synthetic input, reports errors
  analyze.py    luminance statistics, for grading against reference frames
```

`tools/shot.mjs` is how the art was actually reviewed. Reading shader source
tells you nothing about whether a scene looks frightening.
