import * as THREE from 'three';
import { psxMaterial } from '../engine/material.js';
import { texture } from './textures.js';

/*
  Material table.
  ------------------------------------------------------------------
  Geometry groups are named after their material. This table is the
  only place that decides what a name means - whether it is cut out,
  whether it ignores lighting, whether it sways.
*/

export const MAT = {
  // ground
  grass:        { tex: 'grass' },
  grassDry:     { tex: 'grassDry' },
  dirt:         { tex: 'dirt' },
  gravel:       { tex: 'gravel' },
  asphalt:      { tex: 'asphalt' },
  paving:       { tex: 'paving' },
  concrete:     { tex: 'concrete' },

  // architecture
  woodDark:     { tex: 'woodDark' },
  woodPlank:    { tex: 'woodPlank' },
  woodWeathered:{ tex: 'woodWeathered' },
  kawara:       { tex: 'kawara' },
  kawaraOld:    { tex: 'kawaraOld' },
  stucco:       { tex: 'stucco' },
  shutter:      { tex: 'shutter' },
  rustMetal:    { tex: 'rustMetal' },
  cinderblock:  { tex: 'cinderblock' },
  poleWood:     { tex: 'poleWood' },
  poleConcrete: { tex: 'poleConcrete' },

  // glass - lit windows ignore the light bake, that is the whole point
  windowLit:     { tex: 'windowLit', emissive: 1 },
  windowLitWarm: { tex: 'windowLitWarm', emissive: 1 },
  windowDark:    { tex: 'windowDark' },
  windowShoji:   { tex: 'windowShoji' },
  storeGlass:    { tex: 'storeGlass', emissive: 1 },
  glassPane:     { tex: 'glassPane', emissive: 1, transparent: true, doubleSided: true },

  // signage
  signStore:    { tex: 'signStore', emissive: 0.7 },
  signRamen:    { tex: 'signRamen', emissive: 0.5 },
  signTeishoku: { tex: 'signTeishoku', emissive: 0.35 },
  signTabako:   { tex: 'signTabako', emissive: 0.3 },
  signBusStop:  { tex: 'signBusStop', doubleSided: true },
  signKeepOut:  { tex: 'signKeepOut', doubleSided: true },
  vending:      { tex: 'vending', emissive: 0.8 },

  // foliage
  tuft:      { tex: 'tuft',      cutout: true, doubleSided: true, wind: 0.035 },
  tuftDry:   { tex: 'tuftDry',   cutout: true, doubleSided: true, wind: 0.04 },
  tuftTall:  { tex: 'tuftTall',  cutout: true, doubleSided: true, wind: 0.055 },
  deadBush:  { tex: 'deadBush',  cutout: true, doubleSided: true, wind: 0.02 },
  leafCanopy:{ tex: 'leafCanopy',cutout: true, doubleSided: true, wind: 0.03 },

  // town
  storeFront:  { tex: 'storeFront', emissive: 0.20 },
  plasterWhite:{ tex: 'plasterWhite' },
  tileWall:    { tex: 'tileWall' },
  roadLine:    { tex: 'roadLine' },
  railing:     { tex: 'railing', cutout: true, doubleSided: true },
  noren:       { tex: 'noren', doubleSided: true },
  acUnit:      { tex: 'acUnit' },
  stoneMossy:  { tex: 'stoneMossy' },
  paperOfuda:  { tex: 'paperOfuda', doubleSided: true },
  crate:       { tex: 'crate' },
  pylon:       { tex: 'pylon', cutout: true, doubleSided: true, emissive: 1 },
  treeline:    { tex: 'treeline', cutout: true, doubleSided: true },

  // convenience store interior. Its surfaces sit under fluorescent
  // light, so they carry a little emissive of their own.
  storeFloor:   { tex: 'storeFloor' },
  storeCeiling: { tex: 'storeCeiling', emissive: 0.1 },
  shelfGoods:   { tex: 'shelfGoods' },
  cooler:       { tex: 'cooler', emissive: 1 },
  counterFront: { tex: 'counterFront' },
  // bare emissive white: the fluorescent tubes, which are what actually
  // read as 'the shop is on' from across the junction
  fluoroTube:   { color: 0xf6f8f0, emissive: 1 },
  magazines:    { tex: 'magazines' },

  // interiors
  tatami:       { tex: 'tatami' },
  woodFloor:    { tex: 'woodFloor' },
  plasterOld:   { tex: 'plasterOld' },
  wallpaper:    { tex: 'wallpaper' },
  ceilingBoard: { tex: 'ceilingBoard' },
  fusuma:       { tex: 'fusuma' },
  doorWood:     { tex: 'doorWood' },
  kitchenTile:  { tex: 'kitchenTile' },
  concreteDamp: { tex: 'concreteDamp' },
  earthFloor:   { tex: 'earthFloor' },
  stainDark:    { tex: 'stainDark', cutout: true, doubleSided: true },
  mirrorGlass:  { tex: 'mirrorGlass' },
  futon:        { tex: 'futon' },
  photoFrame:   { tex: 'photoFrame', doubleSided: true },
  posterOld:    { tex: 'posterOld', doubleSided: true },
  calendar:     { tex: 'calendar', doubleSided: true },
  paperNote:    { tex: 'paperNote', doubleSided: true },
  tvStatic:     { tex: 'tvStatic', emissive: 1 },

  // bus
  busFloor:   { tex: 'busFloor' },
  busSeat:    { tex: 'busSeat' },
  busWall:    { tex: 'busWall' },
  busCeiling: { tex: 'busCeiling' },
  busWindow:  { tex: 'busWindow' },
  busSign:    { tex: 'busSign', emissive: 1 },
  busAd:      { tex: 'busAd', doubleSided: true },
  busRoute:   { tex: 'busRoute', emissive: 0.3, doubleSided: true },

  // pure black - doorways, holes, the inside of things
  void:      { color: 0x000000, emissive: 1 },
};

const _cache = new Map();

export function materialFor(name) {
  if (_cache.has(name)) return _cache.get(name);
  const def = MAT[name];
  if (!def) throw new Error(`no material definition for group "${name}"`);
  const m = psxMaterial({
    name,
    map: def.tex ? texture(def.tex) : null,
    color: def.color ?? 0xffffff,
    emissive: def.emissive ?? 0,
    alphaTest: def.cutout ? 0.5 : 0,
    transparent: !!def.transparent,
    depthWrite: def.transparent ? false : true,
    side: def.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    wind: def.wind ?? 0,
  });
  _cache.set(name, m);
  return m;
}

/** Render order nudges: cut-outs after opaque keeps the alpha test cheap. */
export function renderOrderFor(name) {
  const def = MAT[name];
  if (def?.transparent) return 12;   // after everything opaque
  if (def?.cutout) return 5;
  return 0;
}

export function resetMaterials() { _cache.clear(); }

/** Put every shared material back to its authored tint. */
export function resetMaterialTints() {
  for (const [name, m] of _cache) {
    const def = MAT[name] || {};
    const c = new THREE.Color(def.color ?? 0xffffff);
    m.uniforms.uTint.value.set(c.r, c.g, c.b, 1);
  }
}
