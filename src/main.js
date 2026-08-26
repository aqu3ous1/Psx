import * as THREE from 'three';
import { Game } from './game/game.js';
import { preloadAll } from './game/textures.js';
import { FLASH_NAMES, flashTexture } from './game/horror.js';

/*
  Boot.
  ------------------------------------------------------------------
  Textures are painted before anything else so the first frame of the
  first level is not a stutter. Audio waits for a gesture, as browsers
  require.
*/

const canvas = document.getElementById('view');
const boot = document.getElementById('boot');
const fill = document.getElementById('bootfill');
const btext = document.getElementById('boottext');

function setProgress(p, label) {
  fill.style.width = `${Math.round(p * 100)}%`;
  if (label) btext.textContent = label;
}

async function idle() { return new Promise(r => requestAnimationFrame(() => r())); }

async function bootUp() {
  setProgress(0.04, 'PAINTING TEXTURES');
  await idle();

  // build in slices so the loading bar actually moves
  let n = 0;
  const total = 64;
  preloadAll((p) => {
    n = p;
    setProgress(0.05 + p * 0.7, 'PAINTING TEXTURES');
  });
  await idle();

  setProgress(0.80, 'PREPARING');
  for (const f of FLASH_NAMES) { flashTexture(f); }
  await idle();

  const game = new Game(canvas);
  setProgress(0.95, 'READY');
  await idle();

  boot.classList.add('hidden');
  // Awaited: start() builds the title scene, and anything that touches
  // the renderer before it finishes gets overwritten when it lands.
  await game.start();

  // Audio contexts need a gesture; take the first one we get.
  const wake = () => {
    game.audio.init();
    game.audio.resume();
  };
  addEventListener('pointerdown', wake, { once: true });
  addEventListener('keydown', wake, { once: true });

  canvas.addEventListener('click', () => {
    if (game.mode === 'play' && !game.paused && !game.menuStack.length && !game.ui.doc) {
      game.input.requestLock();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      game.audio.suspend();
      if (game.mode === 'play' && !game.paused) game.openMenu('pause');
    } else game.audio.resume();
  });

  window.__dbg = buildDebug(game);
}

// ------------------------------------------------------------ debug hook
function buildDebug(game) {
  const look = (x, y, z, tx, ty, tz) => {
    game.player.teleport(x, z, 0, y - game.player.eye);
    const dx = tx - x, dy = ty - y, dz = tz - z;
    game.player.yaw = Math.atan2(dx, dz) + Math.PI;
    game.player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    game.player.applyTo(game.camera);
  };
  const presets = {};
  const add = (name, level, opts, cam, torch = false) => {
    presets[name] = async () => {
      // The title scene's fade-in is a running tween; leave it alive and
      // it keeps driving uFade over whatever the preset just loaded.
      game.director.cancel();
      game.titleCam = null;
      await game.loadLevel(level, opts);
      game.mode = 'view';
      game.closeAllMenus();
      game.paused = true;
      game.R.u.uFade.value = 0;
      game.torch.has = torch;
      game.torch.on = torch;
      cam(look, game);
    };
  };

  add('field_ref', 'field', { withBus: true }, (l) => l(1.0, 1.62, 5.0, 0, 2.2, -58));
  add('field_approach', 'field', {}, (l) => l(2.5, 1.62, -22, 0, 2.0, -58));
  add('field_close', 'field', {}, (l) => l(0.5, 1.62, -46, 0, 2.2, -58));
  add('field_stop', 'field', { withBus: true }, (l) => l(14.5, 1.62, 7.5, 3.5, 1.7, 0.6));
  add('field_bus_side', 'field', { withBus: true }, (l) => l(2.0, 1.62, 8.5, 2.2, 1.6, 0.6));
  // ground-level looks, for checking the road/verge layering
  add('field_ground', 'field', {}, (l) => l(2.0, 1.62, 12, 2.0, 0.0, -6));
  add('town_ground', 'town', {}, (l) => l(6.0, 1.62, 10, 6.0, 0.0, -6));
  add('town_danchi', 'town', {}, (l) => l(44, 1.62, 2, 58, 5.0, -14));
  add('town_ref', 'town', {}, (l) => l(-3, 1.60, 21, 26, 3.4, -9));
  add('town_store', 'town', {}, (l) => l(20, 1.62, 6, 26, 2.4, -8));
  add('town_west', 'town', {}, (l) => l(14, 1.62, 8, -22, 3.0, -8));
  add('town_home', 'town', {}, (l) => l(-20, 1.62, 4, -28, 3.0, 12));
  add('store_door', 'town', {}, (l) => l(22.4, 1.62, -2.0, 22.4, 1.5, -12));
  add('store_in', 'town', {}, (l) => l(22.4, 1.62, -8.0, 24.5, 1.4, -16));
  add('store_in2', 'town', {}, (l) => l(20.2, 1.62, -14.8, 29, 1.5, -9.5));
  add('bus_seat', 'bus', {}, (l) => l(0, 1.18, -3.6, 0, 1.2, 4.5));
  add('bus_aisle', 'bus', {}, (l) => l(0, 1.66, -1.0, -1.0, 1.1, 2.6));
  add('apt_room', 'apartment', { lightOn: true }, (l) => l(0.2, 1.60, 1.7, 0.4, 1.2, -2.0));
  add('apt_dark', 'apartment', { lightOn: false }, (l) => l(0.2, 1.60, 1.7, 0.4, 1.2, -2.0));
  add('apt_door', 'apartment', { lightOn: true }, (l) => l(0.4, 1.60, 2.9, -1.3, 1.2, 5.0));
  add('apt_kitchen', 'apartment', { lightOn: true }, (l) => l(0.9, 1.60, 4.2, -0.9, 1.3, 1.0));
  add('house_hall', 'house', {}, (l) => l(0, 1.60, 5.2, 0, 1.4, -6), true);
  add('house_front', 'house', {}, (l) => l(2.0, 1.60, 2.5, 9.0, 1.5, 3.6), true);
  add('house_kitchen', 'house', {}, (l) => l(-2.0, 1.60, 2.5, -9.0, 1.4, 3.0), true);
  add('house_cellar', 'house', {}, (l) => l(2.0, -3.42 + 1.6, -7.4, -3, -3.42 + 1.2, -12), true);
  add('house_butsuma', 'house', {}, (l) => l(1.8, 1.60, -3.5, 7.5, 1.4, -5.0), true);
  add('house_genkan', 'house', {}, (l) => l(0, 1.60, 9.6, 0, 1.4, 0), true);
  // lit variants, for checking geometry rather than mood
  add('lit_genkan', 'house', { lightsOn: true }, (l) => l(0, 1.60, 9.6, 0, 1.4, 0), true);
  add('lit_hall', 'house', { lightsOn: true }, (l) => l(0, 1.60, 5.2, 0, 1.4, -6), true);
  add('lit_kitchen', 'house', { lightsOn: true }, (l) => l(-2.0, 1.60, 2.5, -9.0, 1.4, 3.0), true);

  presets.title = async () => {
    await game.showTitleScene();
    game.director.cancel();          // skip the 4s fade-in for the shot
    game.updateTitleCam(6);
    game.R.u.uFade.value = 0;
  };
  presets.pause = async () => {
    await game.loadLevel('field', {});
    game.mode = 'play';
    game.openMenu('pause');
    game.R.u.uFade.value = 0;
  };
  presets.options = async () => {
    await game.loadLevel('field', {});
    game.mode = 'play';
    game.openMenu('options');
    game.R.u.uFade.value = 0;
  };
  presets.note = async () => {
    await game.loadLevel('field', {});
    game.mode = 'play';
    game.readNote('last');
    game.R.u.uFade.value = 0;
  };

  return {
    ready: true,
    presets: () => Object.keys(presets),
    preset: async (n) => { if (!presets[n]) return false; await presets[n](); return true; },
    settle: (n) => { for (let i = 0; i < n; i++) game.R.render(game.scene, game.camera, 1 / 60); },
    game, THREE,
    torch: (on) => { game.torch.has = true; game.torch.on = on; },
    chapter: (n) => game.beginChapter(n),
  };
}

bootUp().catch((e) => {
  console.error(e);
  btext.textContent = 'FAILED TO START';
  btext.style.color = '#c06050';
});
