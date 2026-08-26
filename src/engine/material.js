import * as THREE from 'three';

// The entire renderer works in gamma space, exactly as the hardware did.
// Three would otherwise convert every hex colour we hand it into linear
// working space and quietly halve the brightness of the art direction.
THREE.ColorManagement.enabled = false;

/*
  PSX material system.
  ------------------------------------------------------------------
  Reproduces the four defining artefacts of PlayStation 1 rasterisation:

  1. VERTEX SNAPPING  - the GS had no sub-pixel precision, vertices were
     snapped to an integer grid in screen space, producing the famous
     "wobble" as geometry crawls between pixels.
  2. AFFINE TEXTURE MAPPING - no perspective correction on UVs, so
     textures visibly swim and shear across large triangles.
  3. PER-VERTEX (GOURAUD) LIGHTING - no per-pixel lighting existed.
     Static lighting here is baked into vertex colours on the CPU;
     the shader adds a small number of dynamic lights on top.
  4. PER-VERTEX FOG - fog blend factor computed at vertices and
     interpolated, which makes it visibly band on low-poly geometry.
*/

export const MAX_DYN_LIGHTS = 4;

// ---------------------------------------------------------------- globals
// One shared uniform block so every material in the scene agrees about
// fog, dynamic lights and global tuning. Cheap, and it means changing the
// weather is a single assignment rather than a walk of the scene graph.
export const PSXGlobals = {
  snapRes:     { value: new THREE.Vector2(160, 120) },
  affine:      { value: 1.0 },
  fogColor:    { value: new THREE.Color(0x0b0a14) },
  fogDensity:  { value: 0.02 },
  fogHeight:   { value: 0.0 },   // extra fog below this world Y
  fogHeightFalloff: { value: 0.0 },
  grade:       { value: new THREE.Color(0xffffff) },
  lightPos:    { value: Array.from({ length: MAX_DYN_LIGHTS }, () => new THREE.Vector3()) },
  lightColor:  { value: Array.from({ length: MAX_DYN_LIGHTS }, () => new THREE.Color(0, 0, 0)) },
  lightRange:  { value: new Float32Array(MAX_DYN_LIGHTS) },
  lightDir:    { value: Array.from({ length: MAX_DYN_LIGHTS }, () => new THREE.Vector3(0, -1, 0)) },
  // x = cos(cone half-angle), y = softness. x <= -1 means omnidirectional.
  lightCone:   { value: Array.from({ length: MAX_DYN_LIGHTS }, () => new THREE.Vector2(-2, 0.2)) },
  numLights:   { value: 0 },
  time:        { value: 0 },
  exposure:    { value: 1.0 },
};

/**
 * Set one of the shared dynamic light slots.
 * `cone` turns it into a spot: { dx, dy, dz, angle, soft }.
 */
export function setDynLight(i, x, y, z, color, range, intensity = 1, cone = null) {
  if (i >= MAX_DYN_LIGHTS) return;
  PSXGlobals.lightPos.value[i].set(x, y, z);
  PSXGlobals.lightColor.value[i].set(color).multiplyScalar(intensity);
  PSXGlobals.lightRange.value[i] = range;
  if (cone) {
    PSXGlobals.lightDir.value[i].set(cone.dx, cone.dy, cone.dz).normalize();
    PSXGlobals.lightCone.value[i].set(Math.cos(cone.angle), cone.soft ?? 0.35);
  } else {
    PSXGlobals.lightCone.value[i].set(-2, 0.2);
  }
  if (i + 1 > PSXGlobals.numLights.value) PSXGlobals.numLights.value = i + 1;
}
export function clearDynLights() {
  PSXGlobals.numLights.value = 0;
  for (const c of PSXGlobals.lightColor.value) c.setRGB(0, 0, 0);
}

// ---------------------------------------------------------------- shaders
const VERT = /* glsl */`
precision highp float;

attribute vec3 vcol;      // baked static lighting / tint
attribute float wind;     // 0 = anchored, 1 = free to sway

uniform vec2  uSnapRes;
uniform vec3  uGrade;
uniform vec3  uLightPos[${MAX_DYN_LIGHTS}];
uniform vec3  uLightColor[${MAX_DYN_LIGHTS}];
uniform float uLightRange[${MAX_DYN_LIGHTS}];
uniform vec3  uLightDir[${MAX_DYN_LIGHTS}];
uniform vec2  uLightCone[${MAX_DYN_LIGHTS}];
uniform int   uNumLights;
uniform float uFogDensity;
uniform vec4  uTint;
uniform float uTime;
uniform float uWind;
uniform float uEmissive;
uniform vec2  uUvScroll;
uniform float uExposure;

varying vec3  vUvW;       // affine  (uv * w, w)
varying vec2  vUvP;       // perspective-correct uv
varying vec4  vColor;
varying float vFog;

void main() {
  vec3 pos = position;

  #ifdef USE_WIND
    // Foliage sway. Anchored at the base via the wind weight so tufts
    // bend rather than slide.
    float ph = dot(pos.xz, vec2(0.7, 1.3));
    float sway = sin(uTime * 1.7 + ph) * 0.5 + sin(uTime * 0.63 + ph * 2.1) * 0.5;
    pos.x += sway * uWind * wind;
    pos.z += sway * 0.6 * uWind * wind;
  #endif

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  vec4 clip  = projectionMatrix * mvPos;

  // --- 1. vertex snapping -------------------------------------------
  // Guard against w<=0: geometry crossing the near plane must not be
  // quantised or it detonates across the screen.
  if (clip.w > 0.0) {
    vec3 ndc = clip.xyz / clip.w;
    ndc.xy = floor(ndc.xy * uSnapRes + 0.5) / uSnapRes;
    clip.xyz = ndc * clip.w;
  }
  gl_Position = clip;

  // --- 2. affine texture mapping ------------------------------------
  // The GPU interpolates varyings with perspective correction:
  //   interp(v) = affine(v/w) / affine(1/w)
  // so feeding it (uv*w) and (w) lets us recover pure affine(uv)
  // as vUvW.xy / vUvW.z in the fragment stage.
  vec2 uv2 = uv + uUvScroll * uTime;
  vUvW = vec3(uv2 * clip.w, clip.w);
  vUvP = uv2;

  // --- 3. per-vertex lighting ---------------------------------------
  vec3 N = normalize(normalMatrix * normal);
  vec3 wp = (modelMatrix * vec4(pos, 1.0)).xyz;

  vec3 lit = vec3(0.0);
  for (int i = 0; i < ${MAX_DYN_LIGHTS}; i++) {
    if (i >= uNumLights) break;
    vec3 d = uLightPos[i] - wp;
    float dist = length(d);
    float att = clamp(1.0 - dist / max(uLightRange[i], 0.001), 0.0, 1.0);
    att *= att;
    if (att <= 0.0) continue;
    // spot cone, when this slot has one
    vec2 cone = uLightCone[i];
    if (cone.x > -1.5) {
      float cd = dot(normalize(-d), uLightDir[i]);
      att *= smoothstep(cone.x, cone.x + cone.y, cd);
      if (att <= 0.0) continue;
    }
    // Half-lambert wrap: PS1 lighting was blunt, and pitch-black backs
    // of objects read as holes rather than as shape.
    float ndl = dot(N, d / max(dist, 1e-4)) * 0.5 + 0.5;
    lit += uLightColor[i] * att * (ndl * ndl);
  }

  // vcol carries the CPU-baked static lighting (albedo x light).
  // uGrade is a global multiplier for mood shifts; dynamic lights add on
  // top and get modulated by the texture in the fragment stage.
  vec3 base = vcol * uGrade + lit;
  base = mix(base, vcol, uEmissive);
  vColor = vec4(base * uTint.rgb * uExposure, uTint.a);

  // --- 4. per-vertex fog --------------------------------------------
  float depth = max(-mvPos.z, 0.0);
  vFog = 1.0 - exp(-uFogDensity * depth);
  vFog = clamp(vFog * (1.0 - uEmissive * 0.35), 0.0, 1.0);
}
`;

const FRAG = /* glsl */`
precision highp float;

uniform sampler2D uMap;
uniform vec3  uFogColor;
uniform float uAffine;
uniform float uAlphaTest;
uniform float uTime;

varying vec3  vUvW;
varying vec2  vUvP;
varying vec4  vColor;
varying float vFog;

void main() {
  vec2 uvA = vUvW.xy / vUvW.z;
  vec2 uv  = mix(vUvP, uvA, uAffine);

  vec4 c = vColor;
  #ifdef USE_MAP
    vec4 t = texture2D(uMap, uv);
    c *= t;
  #endif

  #ifdef ALPHA_TEST
    if (c.a < uAlphaTest) discard;
  #endif

  c.rgb = mix(c.rgb, uFogColor, vFog);
  gl_FragColor = vec4(c.rgb, c.a);
}
`;

// ---------------------------------------------------------------- factory
const _registry = new Set();

/**
 * Create a PSX surface material.
 * Shares the global uniform objects, so fog/light changes are free.
 */
export function psxMaterial(opts = {}) {
  const {
    map = null,
    color = 0xffffff,
    opacity = 1,
    transparent = false,
    alphaTest = 0,
    side = THREE.FrontSide,
    depthWrite = true,
    emissive = 0,            // 1 = ignore lighting entirely (signs, screens)
    wind = 0,
    uvScroll = null,
    blending = THREE.NormalBlending,
    name = 'psx',
  } = opts;

  const defines = {};
  if (map) defines.USE_MAP = '';
  if (alphaTest > 0) defines.ALPHA_TEST = '';
  if (wind > 0) defines.USE_WIND = '';

  const mat = new THREE.ShaderMaterial({
    name,
    defines,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent,
    depthWrite,
    side,
    blending,
    uniforms: {
      uMap:        { value: map },
      uSnapRes:    PSXGlobals.snapRes,
      uAffine:     PSXGlobals.affine,
      uFogColor:   PSXGlobals.fogColor,
      uFogDensity: PSXGlobals.fogDensity,
      uGrade:      PSXGlobals.grade,
      uLightPos:   PSXGlobals.lightPos,
      uLightColor: PSXGlobals.lightColor,
      uLightRange: PSXGlobals.lightRange,
      uNumLights:  PSXGlobals.numLights,
      uTime:       PSXGlobals.time,
      uExposure:   PSXGlobals.exposure,
      uTint:       { value: new THREE.Vector4(1, 1, 1, opacity) },
      uAlphaTest:  { value: alphaTest },
      uEmissive:   { value: emissive },
      uWind:       { value: wind },
      uUvScroll:   { value: uvScroll ? new THREE.Vector2(uvScroll[0], uvScroll[1]) : new THREE.Vector2() },
    },
  });

  const c = new THREE.Color(color);
  mat.uniforms.uTint.value.set(c.r, c.g, c.b, opacity);
  mat.userData.psx = true;
  _registry.add(mat);
  return mat;
}

/** Tint helper - keeps alpha, used a lot by scripted sequences. */
export function setTint(mat, color, opacity) {
  const v = mat.uniforms.uTint.value;
  if (color !== undefined && color !== null) {
    const c = new THREE.Color(color);
    v.x = c.r; v.y = c.g; v.z = c.b;
  }
  if (opacity !== undefined) v.w = opacity;
}

/** Unlit billboard/sprite material (fog still applies - it must, or
 *  distant sprites float free of the scene). */
export function spriteMaterial(map, opts = {}) {
  return psxMaterial({
    map,
    transparent: opts.transparent ?? false,
    alphaTest: opts.alphaTest ?? 0.5,
    side: THREE.DoubleSide,
    emissive: opts.emissive ?? 0,
    depthWrite: opts.depthWrite ?? true,
    wind: opts.wind ?? 0,
    color: opts.color ?? 0xffffff,
    name: opts.name ?? 'psx-sprite',
  });
}

export function disposeMaterials() {
  for (const m of _registry) m.dispose();
  _registry.clear();
}
