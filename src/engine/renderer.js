import * as THREE from 'three';
import { PSXGlobals } from './material.js';

/*
  PSXRenderer
  ------------------------------------------------------------------
  Renders the scene into a small offscreen buffer (typically 240 lines)
  then blows it up with nearest sampling through a post pass that does
  the "output stage" work a PS1 did in hardware: 15-bit colour with
  ordered dithering, plus the CRT-ish grading modern players expect
  from the genre.

  The canvas backing store is always an exact integer multiple of the
  internal buffer, so upscaling never produces uneven pixel blocks.
*/

const POST_VERT = /* glsl */`
precision highp float;
attribute vec3 position;
varying vec2 vUv;
void main(){
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const POST_FRAG = /* glsl */`
precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D tFlash;
uniform vec2  uRes;
uniform float uTime;
uniform float uFade;
uniform vec3  uFadeColor;
uniform float uGrain;
uniform float uVignette;
uniform float uScanline;
uniform float uAberr;
uniform float uWarp;
uniform float uWarpFreq;
uniform float uFlash;
uniform float uFlashMode;
uniform float uLevels;
uniform float uSat;
uniform float uContrast;
uniform float uBrightness;
uniform vec3  uColorLift;
uniform float uJitterLines;
uniform float uPixelate;
uniform sampler2D tUI;
uniform float uUI;

varying vec2 vUv;

// Compact analytic 4x4 Bayer matrix (values in [0,1)).
float bayer2(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }

float hash(vec2 p){
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

void main(){
  vec2 uv = vUv;

  // --- geometric wobble (dream / distress) --------------------------
  if (uWarp > 0.0) {
    uv.x += sin(uv.y * uWarpFreq + uTime * 2.3) * 0.006 * uWarp;
    uv.y += cos(uv.x * uWarpFreq * 0.6 + uTime * 1.7) * 0.004 * uWarp;
  }

  // --- torn analogue scan lines -------------------------------------
  if (uJitterLines > 0.0) {
    float band = floor(uv.y * uRes.y * 0.5);
    float n = hash(vec2(band, floor(uTime * 14.0)));
    if (n > 1.0 - uJitterLines * 0.35) {
      uv.x += (n - 0.5) * 0.06 * uJitterLines;
    }
  }

  // extra chunking on top of the internal buffer, used for hard glitches
  if (uPixelate > 1.0) {
    vec2 g = uRes / uPixelate;
    uv = (floor(uv * g) + 0.5) / g;
  }

  // --- sample with optional channel separation ----------------------
  vec3 col;
  if (uAberr > 0.0) {
    vec2 dir = (uv - 0.5) * uAberr * 0.004;
    col.r = texture2D(tDiffuse, uv + dir).r;
    col.g = texture2D(tDiffuse, uv).g;
    col.b = texture2D(tDiffuse, uv - dir).b;
  } else {
    col = texture2D(tDiffuse, uv).rgb;
  }

  // --- grade --------------------------------------------------------
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(lum), col, uSat);
  col = (col - 0.5) * uContrast + 0.5 + uBrightness;
  col += uColorLift;

  // --- subliminal overlay -------------------------------------------
  if (uFlash > 0.0) {
    vec4 f = texture2D(tFlash, vUv);
    vec3 fc = f.rgb;
    if (uFlashMode > 0.5) col = col + fc * f.a * uFlash;            // screen/add
    else                  col = mix(col, fc, f.a * uFlash);          // replace
  }

  // --- CRT-ish shaping ----------------------------------------------
  if (uScanline > 0.0) {
    float s = step(1.0, mod(floor(vUv.y * uRes.y), 2.0));
    col *= 1.0 - uScanline * s;
  }
  if (uVignette > 0.0) {
    vec2 d = (vUv - 0.5) * vec2(1.0, 0.92);
    float v = 1.0 - uVignette * dot(d, d) * 2.2;
    col *= clamp(v, 0.0, 1.0);
  }
  if (uGrain > 0.0) {
    float n = hash(vUv * uRes + fract(uTime) * 137.0);
    col += (n - 0.5) * uGrain;
  }

  // --- fade to colour ------------------------------------------------
  col = mix(col, uFadeColor, uFade);

  // --- UI overlay ----------------------------------------------------
  // Composited before quantisation so the interface lives inside the
  // same 15-bit image as the world, but after the fade so text can be
  // read over black.
  if (uUI > 0.0) {
    // The UI canvas has row 0 at the top; sample it flipped.
    vec4 ui = texture2D(tUI, vec2(vUv.x, 1.0 - vUv.y));
    col = mix(col, ui.rgb, ui.a * uUI);
  }

  // --- 15-bit output with ordered dithering --------------------------
  col = clamp(col, 0.0, 1.0);
  float d = bayer4(vUv * uRes);
  col = floor(col * (uLevels - 1.0) + d) / (uLevels - 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

export class PSXRenderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: !!opts.preserveDrawingBuffer,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = true;
    this.renderer.sortObjects = true;
    this.renderer.setClearColor(0x000000, 1);
    // Retro pipeline: everything is authored and composited in gamma
    // space, exactly as a PS1 did. No linear workflow, no tone mapping.
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.internalHeight = opts.internalHeight ?? 240;
    this.maxScale = opts.maxScale ?? 5;

    this.rt = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    this.rt.texture.colorSpace = THREE.NoColorSpace;

    // fullscreen triangle-ish quad
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(
      new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
    this.postMat = new THREE.RawShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse:    { value: this.rt.texture },
        tFlash:      { value: null },
        uRes:        { value: new THREE.Vector2(1, 1) },
        uTime:       { value: 0 },
        uFade:       { value: 0 },
        uFadeColor:  { value: new THREE.Color(0x000000) },
        uGrain:      { value: 0.038 },
        uVignette:   { value: 0.36 },
        uScanline:   { value: 0.06 },
        uAberr:      { value: 0.6 },
        uWarp:       { value: 0 },
        uWarpFreq:   { value: 28 },
        uFlash:      { value: 0 },
        uFlashMode:  { value: 0 },
        uLevels:     { value: 32 },
        uSat:        { value: 1 },
        uContrast:   { value: 1.04 },
        uBrightness: { value: 0 },
        uColorLift:  { value: new THREE.Vector3(0, 0, 0) },
        uJitterLines:{ value: 0 },
        uPixelate:   { value: 1 },
        tUI:         { value: null },
        uUI:         { value: 0 },
      },
    });
    this.postScene = new THREE.Scene();
    const quad = new THREE.Mesh(g, this.postMat);
    quad.frustumCulled = false;
    this.postScene.add(quad);
    this.postCam = new THREE.Camera();

    this.width = 0; this.height = 0; this.scale = 1;
    this.resize();
  }

  get u() { return this.postMat.uniforms; }

  setInternalHeight(h) {
    this.internalHeight = h;
    this.resize(true);
  }

  resize(force = false) {
    const cw = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const ch = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const aspect = cw / ch;

    let ih = this.internalHeight;
    let iw = Math.max(2, Math.round(ih * aspect));
    if (iw % 2) iw += 1;

    const scale = Math.max(1, Math.min(this.maxScale, Math.floor(ch / ih) || 1));

    if (!force && iw === this.width && ih === this.height && scale === this.scale) return false;

    this.width = iw; this.height = ih; this.scale = scale;
    this.rt.setSize(iw, ih);
    this.u.uRes.value.set(iw, ih);
    this.renderer.setSize(iw * scale, ih * scale, false);
    return true;
  }

  render(scene, camera, dt) {
    PSXGlobals.time.value += dt;
    this.u.uTime.value = PSXGlobals.time.value;

    this.renderer.setRenderTarget(this.rt);
    this.renderer.clear(true, true, false);
    this.renderer.render(scene, camera);

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }

  dispose() {
    this.rt.dispose();
    this.postMat.dispose();
    this.renderer.dispose();
  }
}
