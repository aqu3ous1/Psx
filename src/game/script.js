import * as THREE from 'three';
import { setTint } from '../engine/material.js';
import { materialFor } from './materials.js';
import { FIELD_LAYOUT } from '../world/field.js';
import { TOWN_LAYOUT } from '../world/town.js';
import { APT } from '../world/apartment.js';
import { HOUSE } from '../world/house.js';

/*
  THE SCRIPT
  ------------------------------------------------------------------
  Six chapters. The first four are the same journey repeated with the
  details drifting; the last two are what the journey was actually for.

  Written entirely against the Director, so each chapter reads roughly
  in the order the player experiences it.
*/

const HOUSE_Z = FIELD_LAYOUT.house.z;

// ---------------------------------------------------------------- helpers

/** Kill the lit-window material - used when the house goes dark. */
function windowsOut(on) {
  setTint(materialFor('windowLit'), on ? 0xffffff : 0x0a0a0c);
  setTint(materialFor('windowLitWarm'), on ? 0xffffff : 0x0a0a0c);
}

/** Ambient bed for the open field. */
function fieldAmbience(d, { insects = 0.10, wind = 0.16, drone = 0 } = {}) {
  d.audio.loop('wind', { gain: wind, fade: 3 });
  d.audio.loop('insects', { gain: insects, fade: 4 });
  if (drone > 0) d.audio.loop('drone', { gain: drone, fade: 6 });
  else d.audio.stopLoop('drone', 4);
}

/** The bus pulling away. The single most important sound in the game. */
async function busDeparts(d, level) {
  const g = level.busGroup;
  d.audio.loop('engine', { gain: 0.16, rate: 1, fade: 0.5 });
  d.audio.noiseHit({ dur: 1.1, freq: 900, q: 0.6, gain: 0.16, send: 0.3, attack: 0.02, sweep: 0.25 });
  await d.wait(1.0);
  d.audio.tone({ freq: 62, dur: 1.6, type: 'sawtooth', gain: 0.07, send: 0.2, slideTo: 96 });
  if (!g) { await d.wait(3); d.audio.stopLoop('engine', 4); return; }
  let v = 0;
  await d.tween(7.0, () => {
    v = Math.min(15, v + 0.16);
    g.position.x += v * 0.016;
  });
  d.audio.loop('engine', { gain: 0.02, fade: 4 });
  d.audio.stopLoop('engine', 4.5);
  g.visible = false;
}

/** Standard "wake up in your room" beat that ends the dream chapters. */
async function wakeInRoom(d, { violent = false, lightOn = true } = {}) {
  await d.load('apartment', { lightOn, spawn: { x: APT.futon.x - 0.15, z: APT.futon.z + 0.2, yaw: Math.PI * 0.9 } });
  d.setFade(1);
  d.audio.stopAllLoops(0.5);
  d.audio.loop('roomtone', { gain: 0.10, fade: 2 });
  d.player.eye = 0.42;             // lying down
  d.lock();
  if (violent) {
    d.audio.stinger({ gain: 0.5, dur: 2.0 });
    await d.fadeIn(0.25);
    await d.distress(0.8, 1.4);
  } else {
    await d.wakeUp(3.0);
  }
  await d.wait(0.8);
  // sit up
  await d.tween(2.0, (t) => { d.player.eye = 0.42 + t * (1.66 - 0.42); }, easeOut);
  d.player.eye = 1.66;
  d.unlock();
}

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

/** Board the bus from a stop. Shared by the town chapters. */
async function boardBus(d, x, z) {
  d.setObjective('Wait for the bus');
  await d.wait(1.2);
  d.say('The 23:40. It is always the 23:40.', { style: 'thought' });
  await d.wait(3.0);
  d.audio.loop('engine', { gain: 0.0, fade: 0.1 });
  await d.tween(5.0, (t) => d.audio.loop('engine', { gain: 0.02 + t * 0.14, fade: 0.2 }));
  d.audio.noiseHit({ dur: 1.4, freq: 700, q: 0.5, gain: 0.14, send: 0.3, attack: 0.4, sweep: 0.3 });
  await d.wait(1.2);
  d.audio.noiseHit({ dur: 0.7, freq: 1600, q: 0.8, gain: 0.13, send: 0.25, sweep: 0.3 });
  d.setObjective('Board the bus');
  d.interact({
    x, y: 1.4, z, radius: 3.2, label: 'Board', id: 'board',
    onUse: () => { },
  });
  await d.waitUse('board');
}

// ================================================================
//  CHAPTER 0 - THE LAST STOP
// ================================================================
async function ch0(d) {
  d.setFade(1);
  await d.load('bus');
  d.audio.init();
  d.audio.loop('engine', { gain: 0.18, fade: 0.1 });
  d.audio.loop('roomtone', { gain: 0.05, fade: 2 });
  d.lock();
  d.player.eye = 1.18;                       // seated
  d.player.pitch = -0.35;
  await d.wait(2.0);

  d.say('...', { speaker: 'DRIVER', dur: 1.6 });
  await d.wait(1.6);
  await d.wakeUp(3.4);
  await d.wait(0.4);

  await d.line('Sir. This is the last stop.', { speaker: 'DRIVER' });
  await d.line('End of the line. You have to get off here.', { speaker: 'DRIVER' });
  await d.wait(0.5);
  await d.line('I fell asleep.', { style: 'thought' });

  // stand up
  await d.tween(1.6, (t) => { d.player.eye = 1.18 + t * (1.66 - 1.18); }, easeOut);
  d.player.eye = 1.66;
  d.unlock();
  d.setObjective('Get off the bus');

  const door = d.level.doorPos;
  d.interact({
    x: door.x, y: 1.2, z: door.z, radius: 2.6, label: 'Get off', id: 'bus-door', priority: 2,
  });
  // the destination board, if the player thinks to look
  d.interact({
    x: 0, y: 1.95, z: d.level.dims.LEN / 2 - 0.3, radius: 3.0, label: 'Read',
    onUse: () => d.say('FUKUGAWA. That is where I live. That is where I got on.', { style: 'thought', dur: 4 }),
  });
  await d.waitUse('bus-door');

  d.lock();
  d.audio.noiseHit({ dur: 0.9, freq: 1400, q: 0.8, gain: 0.15, send: 0.2, sweep: 0.35 });
  await d.fadeOut(1.6);

  // ---- the field ----
  await d.load('field', { withBus: true, lit: [true, true, true] });
  d.player.teleport(FIELD_LAYOUT.stop.x + 2.8, FIELD_LAYOUT.stop.z + 0.8, Math.PI * 1.35);
  fieldAmbience(d, { insects: 0.0, wind: 0.10 });
  d.audio.loop('engine', { gain: 0.15, fade: 0.2 });
  await d.fadeIn(2.2);
  await d.wait(0.8);

  await busDeparts(d, d.level);
  await d.wait(1.0);
  fieldAmbience(d, { insects: 0.11, wind: 0.17 });
  d.unlock();

  await d.line('...', { style: 'thought', dur: 1.4 });
  await d.line('Where is this?', { style: 'thought' });
  d.setObjective('Look around');

  d.interact({
    x: FIELD_LAYOUT.stop.x, y: 1.35, z: FIELD_LAYOUT.stop.z, radius: 2.6,
    label: 'Read the timetable', id: 'timetable',
    onUse: (it, g) => g.readNote('timetable'),
  });
  d.interact({
    x: FIELD_LAYOUT.stop.x, y: 2.05, z: FIELD_LAYOUT.stop.z, radius: 3.0,
    label: 'Read the sign',
    onUse: () => d.say('FUKUGAWA. ...This is the name of my own town.', { style: 'thought', dur: 4.5 }),
  });

  await d.wait(9);
  d.setSubliminal(0.25);
  await d.line('There is no other bus tonight. There is no other bus at all.', { style: 'thought' });
  await d.wait(1.5);

  // notice the house
  d.freezeLook(true);
  d.lookAt(FIELD_LAYOUT.house.x, 3.0, HOUSE_Z, 0.9);
  d.audio.tone({ freq: 210, dur: 3.2, type: 'sine', gain: 0.05, bus: 'music', send: 0.6, slideTo: 140 });
  await d.wait(2.6);
  d.clearLook();
  d.freezeLook(false);
  await d.line('A light. Someone is awake.', { style: 'thought' });
  d.setObjective('Go to the house');

  // approach
  await d.waitPast('z', -18);
  d.setSubliminal(0.45);
  d.audio.loop('drone', { gain: 0.05, fade: 8 });
  await d.setFear(0.3, 6);

  await d.waitPast('z', -34);
  d.flash('figure', { frames: 1, amount: 0.5 });
  await d.line('It is further away than it looked.', { style: 'thought' });
  await d.setFear(0.55, 5);

  await d.waitPast('z', -46);
  d.lock();
  d.freezeLook(true);
  d.lookAt(FIELD_LAYOUT.house.x, 2.6, HOUSE_Z, 2.4);
  await d.wait(1.0);

  // the lights go out, one at a time
  d.audio.stopLoop('insects', 1.2);
  for (let i = 0; i < 3; i++) {
    await d.wait(0.9);
    d.audio.noiseHit({ dur: 0.14, freq: 260, q: 3, gain: 0.10, send: 0.4 });
    if (i === 2) windowsOut(false);
  }
  await d.wait(0.7);
  d.flash('face', { frames: 2, amount: 0.95 });
  d.audio.stinger({ gain: 0.62, dur: 2.6 });
  d.glitch(0.6, 1.2);
  await d.setFear(1, 0.4);
  await d.distress(1.2, 1.6);
  await d.fadeOut(0.9);
  d.setSubliminal(0);

  // ---- wake ----
  await wakeInRoom(d, { lightOn: true });
  windowsOut(true);
  await d.title('THE LAST STOP', 'I.  Sunday', 5.0);
  await d.wait(0.4);
  d.state.chapter = 1;
  await d.line('I have never had a dream that long.', { style: 'thought' });
  await d.wait(1.0);
  d.game.beginChapter(1);
}

// ================================================================
//  CHAPTER 1 - MONDAY
// ================================================================
async function ch1(d) {
  d.setFade(1);
  await d.load('apartment', { lightOn: true });
  d.audio.init();
  d.audio.loop('roomtone', { gain: 0.10, fade: 2 });
  await d.fadeIn(2.2);
  await d.title('MONDAY', null, 3.4);
  d.setObjective('Get ready to leave');

  setupRoom(d, { night: 1 });
  await d.waitUse('apt-door');

  d.lock();
  await d.fadeOut(1.2);
  d.audio.stopAllLoops(0.6);

  // ---- town ----
  await d.load('town', { variant: 0 });
  townAmbience(d, { insects: 0.10, wind: 0.12 });
  await d.fadeIn(2.0);
  d.unlock();
  await d.line('Fukugawa. Population, on paper, four hundred and eleven.', { style: 'thought' });
  setupTown(d, { night: 1 });
  d.setObjective('Get the last bus');

  await d.waitNear(TOWN_LAYOUT.stop.x, TOWN_LAYOUT.stop.z, 4.0);
  d.clearInteracts();
  await boardBus(d, TOWN_LAYOUT.stop.x, TOWN_LAYOUT.stop.z);

  d.lock();
  await d.fadeOut(1.4);

  // ---- bus ----
  await d.load('bus');
  d.audio.stopAllLoops(0.3);
  d.audio.loop('engine', { gain: 0.18, fade: 1 });
  d.player.eye = 1.18;
  d.player.pitch = -0.2;
  await d.fadeIn(1.6);
  await d.wait(1.5);
  await d.line('I will not sleep tonight.', { style: 'thought' });
  await d.wait(1.2);

  // someone is sitting three rows ahead
  d.flash('figure', { frames: 1, amount: 0.4 });
  await d.wait(2.4);
  d.audio.noiseHit({ dur: 0.5, freq: 500, q: 1.5, gain: 0.05, send: 0.4, pan: -0.3 });
  await d.wait(3.0);
  d.setSubliminal(0.4);
  await d.line('...', { speaker: 'DRIVER', dur: 1.4 });
  await d.line('Last stop.', { speaker: 'DRIVER' });
  d.setSubliminal(0);

  await d.fadeOut(1.2);
  await runNight(d, {
    night: 2, lit: [true, true, true], reachZ: -50, watcherStart: 42,
    intro: 'Again. The same road, the same dark.',
  });
}

// ================================================================
//  CHAPTER 2 - TUESDAY
// ================================================================
async function ch2(d) {
  d.setFade(1);
  await d.load('apartment', { lightOn: true });
  d.audio.init();
  d.audio.loop('roomtone', { gain: 0.10, fade: 2 });
  await d.fadeIn(2.0);
  await d.title('TUESDAY', null, 3.2);
  setupRoom(d, { night: 2 });
  d.setObjective('Get ready to leave');
  d.setSubliminal(0.2);
  await d.waitUse('apt-door');

  d.lock();
  await d.fadeOut(1.2);
  d.audio.stopAllLoops(0.6);

  await d.load('town', { variant: 1 });
  townAmbience(d, { insects: 0.06, wind: 0.14 });
  // the store light has developed a stutter
  d.game.addFlicker({
    x: TOWN_LAYOUT.store.x, y: 2.6, z: TOWN_LAYOUT.store.z + 6.2,
    color: 0xdcf5e2, range: 15, base: 0.55, amount: 0.35, rate: 11, dead: 0.05,
  });
  await d.fadeIn(2.0);
  d.unlock();
  setupTown(d, { night: 2 });
  await d.line('The shutter on the tobacco shop was down yesterday.', { style: 'thought' });
  d.setObjective('Get the last bus');
  d.setSubliminal(0.35);

  await d.waitNear(TOWN_LAYOUT.stop.x, TOWN_LAYOUT.stop.z, 4.0);
  d.clearInteracts();
  await boardBus(d, TOWN_LAYOUT.stop.x, TOWN_LAYOUT.stop.z);
  d.lock();
  await d.fadeOut(1.4);

  await runNight(d, {
    night: 3, lit: [true, false, true], reachZ: -54, watcherStart: 30,
    intro: 'I did not fall asleep. I did not fall asleep and I am here anyway.',
    knock: true,
  });
}

// ================================================================
//  CHAPTER 3 - WEDNESDAY
// ================================================================
async function ch3(d) {
  d.setFade(1);
  await d.load('apartment', { lightOn: false });
  d.audio.init();
  d.audio.loop('roomtone', { gain: 0.12, fade: 2 });
  await d.fadeIn(2.4);
  await d.title('WEDNESDAY', null, 3.2);
  setupRoom(d, { night: 3 });
  d.setObjective('Get ready to leave');
  d.setSubliminal(0.5);
  await d.waitUse('apt-door');

  d.lock();
  await d.fadeOut(1.2);
  d.audio.stopAllLoops(0.6);

  // ---- the town, wrong ----
  await d.load('town', { variant: 3, storeOpen: false });
  d.audio.loop('wind', { gain: 0.2, fade: 3 });
  d.audio.loop('drone', { gain: 0.06, fade: 8 });
  await d.fadeIn(2.4);
  d.unlock();
  await d.line('No insects tonight.', { style: 'thought' });
  await d.wait(2.0);
  await d.line('Not one.', { style: 'thought' });
  setupTown(d, { night: 3 });
  d.setObjective('Get the last bus');
  d.setSubliminal(0.6);

  await d.waitNear(TOWN_LAYOUT.stop.x, TOWN_LAYOUT.stop.z, 4.0);
  d.clearInteracts();
  await boardBus(d, TOWN_LAYOUT.stop.x, TOWN_LAYOUT.stop.z);
  d.lock();
  d.glitch(0.5, 1.0);
  await d.fadeOut(1.2);

  await runNight(d, {
    night: 4, lit: [false, true, false], reachZ: -56, watcherStart: 22,
    intro: 'Wednesday. It has been Wednesday for a while.',
    recede: true, porch: true, fog: 0.055,
  });
}

// ================================================================
//  CHAPTER 4 - THURSDAY
// ================================================================
async function ch4(d) {
  d.setFade(1);
  await d.load('bus');
  d.audio.init();
  d.audio.loop('engine', { gain: 0.17, fade: 1 });
  d.player.eye = 1.18;
  d.player.pitch = -0.1;
  d.lock();
  await d.fadeIn(2.6);
  await d.title('THURSDAY', null, 3.2);
  await d.wait(0.6);

  await d.line('I am awake. I have been awake the whole way.', { style: 'thought' });
  await d.wait(0.8);
  await d.tween(1.4, (t) => { d.player.eye = 1.18 + t * 0.48; }, easeOut);
  d.player.eye = 1.66;
  d.unlock();
  d.setObjective('Check your pockets');

  d.interact({
    x: 0.35, y: 1.1, z: -3.4, radius: 3.5, label: 'Your coat pocket', id: 'ticket', priority: 3,
    onUse: (it, g) => { g.readNote('ticket'); it.enabled = false; },
  });
  await d.waitUse('ticket');
  await d.wait(0.6);
  await d.line('This ticket is nineteen years old.', { style: 'thought' });
  await d.wait(1.4);
  d.setSubliminal(0.5);

  await d.line('Last stop.', { speaker: 'DRIVER' });
  await d.line('I know.', { style: 'thought' });
  d.setObjective('Get off the bus');
  const door = d.level.doorPos;
  d.interact({ x: door.x, y: 1.2, z: door.z, radius: 2.6, label: 'Get off', id: 'bus-door', priority: 2 });
  await d.waitUse('bus-door');

  d.lock();
  await d.fadeOut(1.5);

  // ---- the field, for real ----
  await d.load('field', { withBus: true, lit: [true, true, true], fogDensity: 0.030 });
  d.player.teleport(FIELD_LAYOUT.stop.x + 2.8, FIELD_LAYOUT.stop.z + 0.8, Math.PI * 1.4);
  fieldAmbience(d, { insects: 0.09, wind: 0.16, drone: 0.05 });
  d.audio.loop('engine', { gain: 0.15, fade: 0.2 });
  await d.fadeIn(2.2);
  await busDeparts(d, d.level);
  d.unlock();
  d.setSubliminal(0.35);

  await d.line('The bus is still there. I can still see its lights.', { style: 'thought' });
  await d.wait(3.0);
  await d.line('It is not going anywhere. It is just getting smaller.', { style: 'thought' });
  d.setObjective('Go to the house');

  const w = d.game.makeWatcher({ startDist: 28, minDist: 7, stepMin: 2.5, stepMax: 6 });
  w.spawn(FIELD_LAYOUT.house.x - 16, -30);
  w.onClose = () => {
    d.flash('face', { frames: 1, amount: 0.6 });
    d.audio.heartbeat({ gain: 0.6 });
  };

  await d.waitPast('z', -30);
  await d.setFear(0.4, 6);
  await d.waitPast('z', -48);
  await d.setFear(0.7, 5);
  d.audio.loop('drone', { gain: 0.09, fade: 6 });

  // The door. Registered up front rather than behind a proximity
  // trigger: a trigger the player can walk past is a trigger that
  // strands them, and this one gates the last two chapters.
  const dx = FIELD_LAYOUT.house.x + 10.2 / 2 + 0.6;
  const dz = HOUSE_Z - 0.6;
  d.interact({
    x: dx, y: 1.3, z: dz, radius: 3.2, label: 'Open the door', id: 'house-door', priority: 3,
  });

  // The arrival line runs alongside, and never blocks reaching the door.
  (async () => {
    try {
      await d.waitNear(FIELD_LAYOUT.house.x, HOUSE_Z + 2, 13);
      w.hide();
      await d.line('The door is around the side.', { style: 'thought' });
      d.setObjective('Find the way in');
    } catch (e) { /* chapter ended first */ }
  })();

  await d.waitUse('house-door');
  w.hide();

  d.lock();
  d.audio.doorCreak({ dur: 2.2, pitch: 0.7 });
  await d.wait(1.6);
  await d.line('It was not locked. It has never once been locked.', { style: 'thought' });
  await d.wait(1.0);
  await d.fadeOut(2.4);
  d.state.chapter = 5;
  d.game.beginChapter(5);
}

// ================================================================
//  CHAPTER 5 - FUKUGAWA
// ================================================================
async function ch5(d) {
  d.setFade(1);
  await d.load('house', { lightsOn: false });
  d.audio.init();
  d.audio.stopAllLoops(0.4);
  d.audio.loop('roomtone', { gain: 0.14, fade: 3 });
  d.audio.loop('drone', { gain: 0.05, fade: 8 });
  d.game.torch.has = true;
  d.game.torch.on = true;
  d.ui.flashNotice('TORCH   [ F ]', 4);
  d.setSubliminal(0.3);
  await d.fadeIn(3.0);
  await d.title('FUKUGAWA', 'V.  Home', 4.2);
  await d.line('My phone still has a little light in it. Not much.', { style: 'thought' });
  d.setObjective('Look through the house');

  setupHouse(d);

  // the corridor is the first thing that does not add up
  await d.waitPast('z', 5.0);
  await d.line('This hall is longer than the house.', { style: 'thought' });
  await d.wait(2.0);
  await d.setFear(0.35, 8);

  // Wait until the player has both found the way down and taken it.
  // Gating on the interaction alone would strand anyone who walked down
  // the stairs without pressing anything.
  await d.waitUntil(() => d.game.usedThisChapter.has('cellar-hatch') || d.player.pos.y < -0.6);

  // ---- the cellar ----
  d.setObjective('Go down');
  d.audio.loop('drone', { gain: 0.10, fade: 5 });
  await d.setFear(0.7, 8);
  await d.waitUntil(() => d.player.pos.y < -2.6);
  await d.line('It is the size of the whole house down here.', { style: 'thought' });
  d.setSubliminal(0.7);
  await d.wait(3.0);
  d.flash('roomEmpty', { frames: 1, amount: 0.5 });

  await d.waitUse('last-page');
  await d.wait(1.2);
  await d.setFear(1.0, 4);
  d.audio.loop('drone', { gain: 0.16, fade: 3 });
  d.setObjective('The wall has been dug through');

  const C = HOUSE.cellar;
  d.interact({
    x: 0, y: C.y + 1.0, z: C.cz - C.d / 2 + 0.3, radius: 2.6,
    label: 'Go through', id: 'hole', priority: 3,
  });
  await d.waitUse('hole');

  d.lock();
  d.glitch(1.2, 1.0);
  d.flash('hall', { frames: 3, amount: 0.9 });
  d.audio.stinger({ gain: 0.7, dur: 3.2, low: true });
  await d.distress(1.4, 2.0);
  await d.fadeOut(2.6);
  await d.wait(1.5);

  await ending(d);
}

// ---------------------------------------------------------------- endings
async function ending(d) {
  const full = d.state.noteCount >= 6;
  d.audio.stopAllLoops(1.2);

  await d.load('field', { withBus: true, lit: [false, false, false], fogDensity: 0.042 });
  d.player.teleport(FIELD_LAYOUT.stop.x + 2.2, FIELD_LAYOUT.stop.z + 0.6, Math.PI * 1.5);
  d.lock();
  windowsOut(false);
  d.audio.loop('wind', { gain: 0.18, fade: 4 });
  await d.fadeIn(4.0);
  await d.wait(2.0);
  await d.line('I came out at the bus stop.', { style: 'thought' });
  await d.wait(1.6);

  if (full) {
    // The player has read enough to understand.
    await d.lines([
      'Nineteen years of the 23:40.',
      'Getting on at a town that is under the water, and getting off at a field that is the same town.',
      'Mother. Grandmother. And me.',
      'I do not have to keep doing this.',
    ], { style: 'thought' });
    await d.wait(1.0);
    d.audio.loop('engine', { gain: 0.0, fade: 0.1 });
    await d.tween(6.0, (t) => d.audio.loop('engine', { gain: t * 0.16, fade: 0.2 }));
    await d.line('There it is. Right on time.', { style: 'thought' });
    await d.wait(2.5);
    await d.line('Not tonight.', { style: 'thought' });
    d.audio.stopLoop('engine', 8);
    // dawn
    const u = d.R.u;
    await d.tween(14.0, (t) => {
      u.uColorLift.value.set(t * 0.16, t * 0.13, t * 0.09);
      u.uBrightness.value = t * 0.10;
      u.uSat.value = 1 - t * 0.25;
    });
    await d.wait(1.0);
    await d.line('It got light. I had never once seen it get light out here.', { style: 'thought' });
    await d.wait(2.0);
    await d.fadeOut(5.0, 0xd8d0c0);
    d.state.addEnding('dawn');
    await d.title('THE LONG WAY ROUND', 'Ending II of II', 6.0);
  } else {
    // The loop closes.
    await d.wait(1.2);
    d.audio.loop('engine', { gain: 0.0, fade: 0.1 });
    await d.tween(6.0, (t) => d.audio.loop('engine', { gain: t * 0.17, fade: 0.2 }));
    await d.line('There it is. Right on time.', { style: 'thought' });
    await d.wait(2.0);
    d.audio.noiseHit({ dur: 1.2, freq: 700, q: 0.5, gain: 0.14, send: 0.3, attack: 0.4 });
    await d.wait(2.0);
    await d.fadeOut(3.0);
    d.audio.stopAllLoops(2);

    await d.load('bus');
    d.player.eye = 1.18;
    d.player.pitch = -0.3;
    d.audio.loop('engine', { gain: 0.18, fade: 1 });
    await d.fadeIn(2.6);
    await d.wait(2.0);
    await d.line('Last stop.', { speaker: 'DRIVER' });
    await d.wait(1.6);
    d.flash('face', { frames: 2, amount: 0.8 });
    d.audio.stinger({ gain: 0.5, dur: 3.0, low: true });
    await d.fadeOut(3.2);
    d.state.addEnding('loop');
    await d.title('THE LAST STOP', 'Ending I of II', 6.0);
    await d.wait(0.5);
    d.ui.say('Some of it is written down. Find it, and you can get off.', { style: 'thought', dur: 6 });
    await d.wait(6.5);
  }

  d.state.s.finished = true;
  d.state.save();
  d.game.mode = 'title';
  d.game.closeAllMenus();
  d.game.openMenu('credits');
}

// ================================================================
//  SHARED SET-UP
// ================================================================

function setupRoom(d, { night }) {
  const g = d.game;
  d.interact({
    x: APT.door.x, y: 1.2, z: APT.door.z - 0.5, radius: 2.2,
    label: 'Leave', id: 'apt-door', priority: 3,
  });
  d.interact({
    x: 1.7, y: 1.55, z: -0.4, radius: 1.8, label: 'The calendar',
    onUse: () => d.say(
      night <= 1 ? 'August. One day circled in red, weeks ago. I do not remember what it was.'
        : 'Every day this week has been circled now. I did not do that.',
      { style: 'thought', dur: 5 }),
  });
  d.interact({
    x: -1.15, y: 1.0, z: -1.55, radius: 1.8, label: 'The television',
    onUse: () => {
      g.audio.staticBurst({ dur: 0.5, gain: 0.22 });
      d.say('It has not worked since I moved in. I keep it for the noise it does not make.', { style: 'thought', dur: 5 });
    },
  });
  d.interact({
    x: -1.5, y: 1.3, z: 1.55, radius: 1.8, label: 'The shelf', id: 'relocation',
    onUse: (it, gg) => gg.readNote('relocation'),
  });
  d.interact({
    x: 0, y: 1.35, z: -1.95, radius: 2.2, label: 'The window',
    onUse: () => d.say(
      night >= 3 ? 'The street light is off. Every window on the block is off. Mine is the only one.'
        : 'The street. The vending machine. Nobody, as usual.',
      { style: 'thought', dur: 5 }),
  });
  if (night >= 2) {
    d.interact({
      x: -1.7, y: 1.5, z: APT.kitchen.cz + 0.5, radius: 1.8, label: 'The mirror',
      onUse: () => {
        d.flash('face', { frames: 1, amount: 0.75 });
        g.audio.staticBurst({ dur: 0.16, gain: 0.2 });
        d.say('...', { style: 'thought', dur: 2 });
      },
    });
  }
}

function townAmbience(d, { insects = 0.1, wind = 0.12 } = {}) {
  d.audio.loop('wind', { gain: wind, fade: 3 });
  d.audio.loop('insects', { gain: insects, fade: 4 });
  d.audio.loop('fluoro', { gain: 0.035, fade: 3 });
}

function setupTown(d, { night }) {
  const L = TOWN_LAYOUT;
  const S = d.level.store;
  // outside the door
  d.interact({
    x: S.doorX, y: 1.5, z: S.doorZ + 1.2, radius: 3.2, label: 'The shop',
    onUse: () => d.say(
      night >= 3 ? 'The door is still open. The lights are off. Everything is still on the shelves.'
        : 'The door stands open. It always does. No one behind the counter, and no one has been for a while.',
      { style: 'thought', dur: 5.5 }),
  });
  // inside
  d.interact({
    x: S.x - 4.2, y: 1.2, z: S.z + 3.1, radius: 2.6, label: 'The counter',
    onUse: () => d.say(
      night >= 3 ? 'The till drawer is open. There is money in it.'
        : 'A tray for the change. A card reader with its screen still lit. No one.',
      { style: 'thought', dur: 5 }),
  });
  d.interact({
    x: S.x, y: 1.3, z: S.z - 4.2, radius: 3.0, label: 'The coolers',
    onUse: () => d.say(
      'Cold. Everything in date. Everything in date for nineteen years.',
      { style: 'thought', dur: 5.5 }),
  });
  d.interact({
    x: S.x - 0.2, y: 1.0, z: S.z + 4.3, radius: 2.4, label: 'The magazines',
    onUse: () => d.say(
      'The date on the covers is the same date as the ticket in my coat.',
      { style: 'thought', dur: 5 }),
  });
  d.interact({
    x: 0.8, y: 1.6, z: -5.6, radius: 3.4, label: 'A handwritten sign', id: 'shopnote',
    onUse: (it, g) => g.readNote('shopnote'),
  });
  d.interact({
    x: -36, y: 1.0, z: 6.5, radius: 3.2, label: 'The jizo',
    onUse: () => d.say(
      night >= 2 ? 'There were three of them. I have counted three every day for nineteen years.'
        : 'Three little stone figures. Someone still puts a cloth on them.',
      { style: 'thought', dur: 5 }),
  });
  d.interact({
    x: -12.6, y: 1.4, z: -4.6, radius: 2.6, label: 'The vending machine',
    onUse: (it, g) => {
      g.audio.tone({ freq: 880, dur: 0.09, type: 'square', gain: 0.1, send: 0.2 });
      d.say('Out of order. The coin slot has been taped over for years.', { style: 'thought', dur: 4.5 });
    },
  });
  d.interact({
    x: L.home.x, y: 1.4, z: L.home.z - 5.0, radius: 4.0, label: 'Your building',
    onUse: () => d.say('Twelve flats. One light. Mine.', { style: 'thought', dur: 4 }),
  });
}

/** The repeated night walk, parameterised by how wrong it is this time. */
async function runNight(d, {
  night, lit, reachZ, watcherStart, intro, knock = false, recede = false,
  porch = false, fog = null,
}) {
  await d.load('field', {
    withBus: true, lit, variant: night, fogDensity: fog,
  });
  windowsOut(true);
  d.player.teleport(FIELD_LAYOUT.stop.x + 2.8, FIELD_LAYOUT.stop.z + 0.8, Math.PI * 1.35);
  d.lock();
  fieldAmbience(d, { insects: night >= 4 ? 0 : 0.10 - night * 0.015, wind: 0.14 + night * 0.02, drone: 0.03 * night });
  d.audio.loop('engine', { gain: 0.15, fade: 0.2 });
  await d.fadeIn(2.2);
  await busDeparts(d, d.level);
  d.unlock();
  d.setSubliminal(0.2 + night * 0.12);

  if (intro) await d.line(intro, { style: 'thought' });
  d.setObjective('Go to the house');

  const w = d.game.makeWatcher({
    startDist: watcherStart, minDist: 8, stepMin: 2.0, stepMax: 5.5,
  });
  w.spawn(FIELD_LAYOUT.house.x + (night % 2 ? 18 : -18), -24 - night * 2);
  let scared = 0;
  w.onSeen = () => {
    if (scared++ === 0) {
      d.audio.tone({ freq: 180, dur: 1.4, type: 'sine', gain: 0.05, bus: 'music', send: 0.7, slideTo: 120 });
    }
  };
  w.onClose = () => { d.flash('figure', { frames: 1, amount: 0.55 }); d.audio.heartbeat({ gain: 0.5 }); };

  await d.waitPast('z', -20);
  await d.setFear(0.35, 6);

  if (recede) {
    // The house pulls away as you walk at it. It stops when you stop.
    let moved = 0;
    const upd = d.game.addUpdater((dt, g) => {
      const p = g.player;
      const spd = Math.hypot(p.vel.x, p.vel.z);
      if (spd > 0.6 && moved < 26 && p.pos.z < -20 && p.pos.z > d.level.layout.house.z + 14) {
        const step = spd * dt * 0.55;
        d.level.moveHouse(-step);
        moved += step;
      }
    });
    await d.waitPast('z', -40);
    await d.line('I am walking. It is not getting closer.', { style: 'thought' });
    await d.wait(3);
    d.game.dynObjects.splice(d.game.dynObjects.indexOf(upd), 1);
    d.audio.noiseHit({ dur: 0.3, freq: 200, q: 2, gain: 0.14, send: 0.5 });
    d.flash('static', { frames: 2, amount: 0.6 });
    await d.line('...There.', { style: 'thought' });
  }

  await d.waitUntil(() => d.player.pos.z < reachZ ||
    Math.hypot(d.player.pos.x - d.level.layout.house.x, d.player.pos.z - d.level.layout.house.z) < 9);
  w.hide();
  d.lock();
  d.freezeLook(true);
  d.lookAt(d.level.layout.house.x, 2.4, d.level.layout.house.z, 2.0);
  await d.setFear(0.85, 2);
  await d.wait(1.2);

  if (knock) {
    await d.line('I knocked. I do not remember deciding to.', { style: 'thought' });
    d.audio.knock({ count: 3, gain: 0.8, spacing: 0.55 });
    await d.wait(2.4);
    d.audio.doorCreak({ dur: 2.0, pitch: 0.8 });
    await d.wait(1.8);
    d.flash('hall', { frames: 2, amount: 0.85 });
    await d.wait(0.6);
  }
  if (porch) {
    await d.line('This is where I wake up.', { style: 'thought' });
    await d.wait(3.0);
    await d.line('This is where I wake up.', { style: 'thought' });
    await d.wait(3.5);
    d.setSubliminal(0.9);
    await d.line('Wake up.', { style: 'thought' });
    await d.wait(2.0);
  }

  d.audio.stopLoop('insects', 0.8);
  windowsOut(false);
  await d.wait(0.6);
  d.flash(night >= 4 ? 'eye' : 'face', { frames: 2, amount: 0.95 });
  d.audio.stinger({ gain: 0.6, dur: 2.6, low: night >= 4 });
  d.glitch(0.7, 1.2);
  await d.setFear(1, 0.4);
  await d.distress(1.3, 1.7);
  await d.fadeOut(1.0);
  d.setSubliminal(0);

  await wakeInRoom(d, { violent: night >= 4, lightOn: night < 3 });
  windowsOut(true);
  await d.wait(0.8);

  const next = d.state.chapter + 1;
  d.state.chapter = next;
  d.game.beginChapter(next);
}

function setupHouse(d) {
  const H = HOUSE;
  const lvl = d.level;

  // The three sliding doors off the corridor. Without these the altar
  // room, the bathroom and the whole cellar are sealed off.
  const door = (id, x, z, label) => d.interact({
    x, y: 1.15, z, radius: 2.4, label, id: `door-${id}`, priority: 1,
    onUse: (it, g) => {
      if (lvl.openDoor(id)) {
        g.audio.slideDoor({ dur: 0.8, pan: 0 });
        it.label = 'Open';
        it.enabled = false;
      }
    },
  });
  door('butsuma', H.hall.cx + H.hall.w / 2 - 0.4, -3.5, 'Slide it open');
  door('bath', H.hall.cx - H.hall.w / 2 + 0.4, -3.5, 'Slide it open');
  door('back', H.hall.cx, H.hall.cz - H.hall.d / 2 + 0.5, 'Slide it open');

  d.interact({
    x: H.front.cx + 1.4, y: 1.7, z: H.front.cz - H.front.d / 2 + 0.3, radius: 2.4,
    label: 'A photograph', id: 'photo',
    onUse: (it, g) => g.readNote('photo'),
  });
  d.interact({
    x: H.butsuma.cx + 2.4, y: 1.2, z: H.butsuma.cz - H.butsuma.d / 2 + 0.7, radius: 2.6,
    label: 'The altar', id: 'diary',
    onUse: (it, g) => g.readNote('diary'),
  });
  d.interact({
    x: -2.6, y: 1.2, z: H.back.cz + 1.0, radius: 2.4,
    label: 'A folder on the shelf', id: 'register',
    onUse: (it, g) => g.readNote('register'),
  });
  d.interact({
    x: H.bath.cx - 1.0, y: 0.8, z: H.bath.cz - 0.8, radius: 2.2, label: 'The bath',
    onUse: () => {
      d.flash('eye', { frames: 1, amount: 0.55 });
      d.audio.noiseHit({ dur: 0.6, freq: 400, q: 1, gain: 0.09, send: 0.5, sweep: 2 });
      d.say('Full. Still warm. There is no one in this house.', { style: 'thought', dur: 5 });
    },
  });
  d.interact({
    x: H.kitchen.cx - 1.6, y: 1.0, z: H.kitchen.cz - H.kitchen.d / 2 + 0.9, radius: 2.4,
    label: 'The sink',
    onUse: () => d.say('Three cups on the drainer. Two of them are small.', { style: 'thought', dur: 4.5 }),
  });
  d.interact({
    x: H.front.cx, y: 1.45, z: H.front.cz + H.front.d / 2 - 0.4, radius: 3.2,
    label: 'The windows',
    onUse: () => d.say(
      'The light I walked towards for four nights was on the OUTSIDE of this glass. There has never been a lamp in this room.',
      { style: 'thought', dur: 7 }),
  });
  d.interact({
    x: H.hatch.x, y: 0.4, z: H.hatch.z + H.hatch.d / 2 + 0.5, radius: 2.6,
    label: 'Go down', id: 'cellar-hatch', priority: 2,
  });
  d.interact({
    x: 0.5, y: HOUSE.cellar.y + 0.6, z: HOUSE.cellar.cz - 2.0, radius: 2.8,
    label: 'A book on the floor', id: 'last-page',
    onUse: (it, g) => g.readNote('last'),
  });
}

// ================================================================
export const CHAPTERS = [
  { title: 'THE LAST STOP', run: ch0 },
  { title: 'MONDAY', run: ch1 },
  { title: 'TUESDAY', run: ch2 },
  { title: 'WEDNESDAY', run: ch3 },
  { title: 'THURSDAY', run: ch4 },
  { title: 'FUKUGAWA', run: ch5 },
];
