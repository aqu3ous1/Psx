import * as THREE from 'three';
import { PSXRenderer } from './engine/renderer.js';
import { PSXGlobals, setDynLight, clearDynLights } from './engine/material.js';
import { buildField, groundHeight, FIELD_LAYOUT } from './world/field.js';
import { preloadAll } from './game/textures.js';

const canvas = document.getElementById('view');
const R = new PSXRenderer(canvas, { internalHeight: 240 });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 320);

preloadAll();
const level = buildField({});
scene.add(level.group);
PSXGlobals.fogColor.value.setHex(level.fog.color);
PSXGlobals.fogDensity.value = level.fog.density;

camera.position.set(level.spawn.x, groundHeight(level.spawn.x, level.spawn.z) + 1.66, level.spawn.z);
camera.rotation.order = 'YXZ';

function look(x, y, z, tx, ty, tz) {
  camera.position.set(x, y, z);
  const dx = tx - x, dy = ty - y, dz = tz - z;
  camera.rotation.y = Math.atan2(dx, dz) + Math.PI;
  camera.rotation.x = Math.atan2(dy, Math.hypot(dx, dz));
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (R.resize()) { camera.aspect = R.width / R.height; camera.updateProjectionMatrix(); }
  for (const c of scene.children) if (c.userData?.follow) c.position.setX(camera.position.x), c.position.setZ(camera.position.z);
  level.group.children.forEach(ch => { if (ch.userData?.follow) { ch.position.x = camera.position.x; ch.position.z = camera.position.z; } });
  R.render(scene, camera, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.getElementById('boot').classList.add('hidden');

const H = FIELD_LAYOUT.house;
const PRESETS = {
  // the reference shot: stand at the bus stop, look at the house
  ref:      () => look(1.0, groundHeight(1, 4) + 1.62, 4.5, H.x, 2.2, H.z),
  approach: () => look(2.5, groundHeight(2.5, -22) + 1.62, -22, H.x, 2.0, H.z),
  close:    () => look(0.5, groundHeight(0.5, -46) + 1.62, -46, H.x, 2.2, H.z),
  road:     () => look(6, groundHeight(6, 2) + 1.62, 2, -40, 1.6, 1),
  stop:     () => look(4.5, groundHeight(4.5, 6) + 1.62, 6, FIELD_LAYOUT.stop.x, 1.9, FIELD_LAYOUT.stop.z),
  ground:   () => look(3, groundHeight(3, -6) + 0.55, -6, -2, 0.2, -16),
  up:       () => look(2, groundHeight(2, -10) + 1.6, -10, 2, 30, -40),
};
window.__dbg = {
  ready: true,
  presets: () => Object.keys(PRESETS),
  preset: (n) => { if (!PRESETS[n]) return false; PRESETS[n](); return true; },
  settle: (n) => { for (let i = 0; i < n; i++) R.render(scene, camera, 1 / 60); },
  THREE, scene, camera, R, PSXGlobals, level,
};
