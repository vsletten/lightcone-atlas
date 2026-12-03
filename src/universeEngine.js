// ============================================================================
// LIGHTCONE // 4-D WEBGL2 + HIDPI CANVAS2D OBSERVABLE UNIVERSE ENGINE
// ============================================================================
// Renders 40,000+ real empirical celestial objects across FOUR interactive 4-D modes:
//   1. 'log'  — 3D Log-Sphere (16 orders of magnitude: Earth -> Voyager -> Milky Way -> CMB)
//   2. 'cone' — 4D Spacetime Lightcone (GPU-morphed Comoving 45° Cone <-> Proper Teardrop!)
//   3. 'web'  — Linear Comoving Mpc 3D Cosmic Web (true unwarped filaments & voids)
//   4. 'sky'  — Full-Sky 2D Astronomical Mollweide Projection (with real Planck CMB)

import * as THREE from 'three';
import {
  LOG_SPAN_DECADES,
  MOON_ORBIT_SCENE_R,
  MPC_TO_LY,
  SCENE_MAX_R,
  SOLAR_BOUNDARY_R,
  auToSolarSceneRadius,
  bvToRgb,
  eqToGalactic,
  eqVecToThreeDir,
  galacticDegToThreeUnit,
  galacticToEq,
  galacticToSupergalactic,
  logRadiusToLy,
  lyToLogRadius,
  redshiftToRgb,
  skyToThreeUnit,
  formatDistanceLy,
  formatLookbackYr,
  formatRedshift,
} from './cosmology.js';
import { computeSolarSystemEphemeris } from './ephemeris.js';
import { getCosmicEra } from './data/cosmicHistory.js';
import { generateSpiralArmPolylines } from './data/milkyWay.js';
import { drawPilotAvionics, drawCockpitMfds, updateCanopyParallax } from './cockpitHud.js';
import { CelestialBodiesManager, SOLAR_BODY_SPECS } from './celestialBodies.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const CONE_HALF_H = 46.0; // Vertical Y half-height of 4-D lightcone (+46 NOW -> -46 Big Bang)
const CONE_MAX_COM_R = 56.0; // Base radius of 45° Comoving Minkowski Cone
const CONE_MAX_PROP_R = 44.0; // Belly radius of Relativistic Proper-Distance Teardrop
const WEB_MPC_PER_UNIT = 7.5; // 1 scene unit = 7.5 Mpc in Linear Comoving Web mode

// ============================================================================
// CUSTOM GLSL SHADERS — GPU-MORPHED 4-D POINT CLOUDS
// ============================================================================
const COSMIC_POINT_VERT = /* glsl */ `
  attribute vec3 aPosLog;
  attribute vec3 aPosConeCom;
  attribute vec3 aPosConeProp;
  attribute vec3 aPosWeb;
  attribute vec3 aColorNatural;
  attribute vec3 aColorRedshift;
  attribute vec3 aColorEpoch;
  attribute float aSize;
  attribute float aLookbackLog;
  attribute float aLookbackGyr;
  attribute float aWebVis;

  uniform float uWLog;
  uniform float uWConeCom;
  uniform float uWConeProp;
  uniform float uWWeb;
  uniform float uColorMode;      // 0 = natural, 1 = redshift, 2 = epoch
  uniform float uSliceMode;      // 0 = full + wavefront, 1 = cumulative <= t, 2 = shell around t
  uniform float uSliceLogYr;     // log10(max(1e-5, activeLookbackYr))
  uniform float uSliceGyr;       // activeLookbackGyr
  uniform float uPixelRatio;
  uniform float uPointScale;
  uniform float uTime;
  uniform vec3 uWaveAccent;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vWaveBoost;

  void main() {
    vec3 pos = aPosLog * uWLog
             + aPosConeCom * uWConeCom
             + aPosConeProp * uWConeProp
             + aPosWeb * uWWeb;

    // Color selection
    vec3 baseCol = aColorNatural;
    if (uColorMode > 0.5 && uColorMode < 1.5) {
      baseCol = aColorRedshift;
    } else if (uColorMode >= 1.5) {
      baseCol = aColorEpoch;
    }

    // 4-D Lightcone time-slice visibility & luminous wavefront boost
    float dLog = aLookbackLog - uSliceLogYr;
    float dGyr = aLookbackGyr - uSliceGyr;

    // Wavefront ring highlights objects right at the scrubbed lookback epoch!
    float waveDist = (uSliceGyr > 0.5)
      ? abs(dGyr) / max(0.35, uSliceGyr * 0.08)
      : abs(dLog) / 0.35;
    float waveBoost = exp(-waveDist * waveDist * 2.4);

    float sliceAlpha = 1.0;
    if (uSliceMode > 0.5 && uSliceMode < 1.5) {
      // Cumulative lightcone: objects beyond active lookback horizon fade softly
      float beyond = (uSliceGyr > 0.5)
        ? smoothstep(0.0, max(0.3, uSliceGyr * 0.06), dGyr)
        : smoothstep(0.0, 0.28, dLog);
      sliceAlpha = mix(1.0, 0.04, beyond);
    } else if (uSliceMode >= 1.5) {
      // Epoch onion-shell: isolate objects near the scrubbed time slice
      float band = (uSliceGyr > 0.5)
        ? abs(dGyr) / max(0.65, uSliceGyr * 0.16)
        : abs(dLog) / 0.72;
      sliceAlpha = mix(0.035, 1.0, exp(-band * band * 1.4));
    }

    // In Linear Comoving Web mode, fade out sub-galactic/ultra-high-z points smoothly
    float webFactor = mix(1.0, aWebVis, uWWeb);

    // Subtle scintillation for high-energy glow
    float pulse = 0.94 + 0.06 * sin(uTime * 1.8 + aLookbackLog * 5.0 + pos.x * 0.15);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(1.0, -mvPos.z);

    float sizePx = aSize * uPointScale * uPixelRatio * (118.0 / dist);
    sizePx *= (1.0 + waveBoost * 0.65);
    gl_PointSize = clamp(sizePx, 1.2 * uPixelRatio, 30.0 * uPixelRatio);

    vColor = mix(baseCol, mix(baseCol, uWaveAccent, 0.65) * 1.35, waveBoost * 0.75);
    vAlpha = clamp(sliceAlpha * webFactor * pulse, 0.0, 1.0);
    vWaveBoost = waveBoost;

    gl_Position = projectionMatrix * mvPos;
  }
`;

const COSMIC_POINT_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vWaveBoost;

  void main() {
    if (vAlpha < 0.015) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float r2 = dot(uv, uv);
    if (r2 > 0.25) discard;

    // Crisp natural astronomical pinpoint core + delicate optical Airy halo
    float core = exp(-r2 * 34.0);
    float halo = exp(-r2 * 8.5) * 0.46;
    float intensity = core + halo;

    vec3 col = vColor * (0.90 + core * 0.90) + vec3(core * 0.42);
    float alpha = clamp(intensity * vAlpha * uOpacity * (1.0 + vWaveBoost * 0.35), 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

// ============================================================================
// CUSTOM GLSL SHADER — REAL ESA PLANCK 2018 CMB OUTER CELESTIAL SPHERE
// ============================================================================
const CMB_SPHERE_VERT = /* glsl */ `
  varying vec3 vLocalDir;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vLocalDir = normalize(position);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CMB_SPHERE_FRAG = /* glsl */ `
  uniform sampler2D uCmbTex;
  uniform float uHasTex;
  uniform float uOpacity;
  uniform float uPalette;        // 0 = Planck Blue-Gold, 1 = Theme Phosphor, 2 = High-Contrast Thermal
  uniform float uLIncreasesLeft; // 1.0 if x=0 is l=+180 -> x=0.5 is l=0 -> x=1 is l=-180
  uniform vec3 uThemeAccent;
  uniform vec3 uThemeSecondary;
  uniform float uCamDist;
  uniform float uTime;

  varying vec3 vLocalDir;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  const float PI = 3.14159265359;

  // Classic ESA Planck Blue -> Ice Cyan -> Pale -> Gold -> Deep Red-Orange CMB ramp
  vec3 planckPalette(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.02, 0.08, 0.34);
    vec3 c1 = vec3(0.08, 0.38, 0.72);
    vec3 c2 = vec3(0.45, 0.82, 0.90);
    vec3 c3 = vec3(0.96, 0.89, 0.56);
    vec3 c4 = vec3(0.95, 0.50, 0.14);
    vec3 c5 = vec3(0.58, 0.08, 0.06);
    if (t < 0.22) return mix(c0, c1, t / 0.22);
    if (t < 0.46) return mix(c1, c2, (t - 0.22) / 0.24);
    if (t < 0.58) return mix(c2, c3, (t - 0.46) / 0.12);
    if (t < 0.80) return mix(c3, c4, (t - 0.58) / 0.22);
    return mix(c4, c5, (t - 0.80) / 0.20);
  }

  vec3 phosphorPalette(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 dark = uThemeAccent * 0.08;
    vec3 mid = mix(uThemeSecondary, uThemeAccent, 0.5) * 0.65;
    vec3 hot = mix(uThemeAccent, vec3(1.0, 0.96, 0.84), 0.55);
    return t < 0.5 ? mix(dark, mid, t * 2.0) : mix(mid, hot, (t - 0.5) * 2.0);
  }

  vec3 thermalPalette(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.03, 0.02, 0.14);
    vec3 c1 = vec3(0.32, 0.06, 0.48);
    vec3 c2 = vec3(0.84, 0.22, 0.34);
    vec3 c3 = vec3(0.99, 0.68, 0.18);
    vec3 c4 = vec3(1.00, 0.97, 0.78);
    if (t < 0.25) return mix(c0, c1, t / 0.25);
    if (t < 0.55) return mix(c1, c2, (t - 0.25) / 0.30);
    if (t < 0.82) return mix(c2, c3, (t - 0.55) / 0.27);
    return mix(c3, c4, (t - 0.82) / 0.18);
  }

  void main() {
    // Convert Three.js Galactic local unit vector (+X=l0, +Y=NGP, +Z=-sin(l)) -> Galactic (l, b)
    vec3 d = normalize(vLocalDir);
    float b = asin(clamp(d.y, -1.0, 1.0));
    float l = atan(-d.z, d.x); // [-PI, +PI], 0 at Galactic Center (+X)

    // Map to equirectangular UV
    float u = (uLIncreasesLeft > 0.5)
      ? fract(0.5 - l / (2.0 * PI))
      : fract(0.5 + l / (2.0 * PI));
    float v = 0.5 + b / PI;

    // Only render verified ESA Planck PR3 (2018) CMB data — zero procedural fallback!
    if (uHasTex < 0.5) discard;
    float dt = texture2D(uCmbTex, vec2(u, v)).r;

    // Gentle contrast curve centered at 0.5
    float ct = clamp(0.5 + (dt - 0.5) * 1.18, 0.0, 1.0);
    vec3 col = planckPalette(ct);
    if (uPalette > 0.5 && uPalette < 1.5) col = phosphorPalette(ct);
    else if (uPalette >= 1.5) col = thermalPalette(ct);

    // Subtle Galactic coordinate grid etched onto CMB shell
    float lDeg = mod(l * 180.0 / PI + 360.0, 360.0);
    float bDeg = b * 180.0 / PI;
    float gL = abs(fract(lDeg / 30.0 + 0.5) - 0.5) * 30.0;
    float gB = abs(fract(bDeg / 30.0 + 0.5) - 0.5) * 30.0;
    float gridLine = max(smoothstep(0.38, 0.0, gL), smoothstep(0.38, 0.0, gB));
    col = mix(col, uThemeAccent, gridLine * 0.14);

    // Distance-aware real outer-space atmosphere:
    // Deep inside Solar System/Milky Way (uCamDist < 75), dim CMB interior so outer space is
    // genuinely velvet-black & star-studded; when viewing cosmological scales, show glowing CMB horizon!
    float deepSpaceFade = smoothstep(26.0, 118.0, uCamDist);
    float ndv = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
    float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 1.8);
    float baseInterior = mix(0.025, 0.12, deepSpaceFade);
    float limbBoost = mix(0.08, 0.56, deepSpaceFade);
    float alpha = uOpacity * (baseInterior + limbBoost * fresnel);

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
  }
`;

// ============================================================================
// CUSTOM GLSL SHADER — FRESNEL HORIZON WAVEFRONT & ISOCHRONE SHELLS
// ============================================================================
const WAVEFRONT_VERT = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WAVEFRONT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;

  varying vec3 vWorldNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    float ndv = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
    float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.4);
    float scan = 0.72 + 0.28 * sin(vLocalPos.y * 28.0 - uTime * 2.5);
    float eqBand = exp(-vLocalPos.y * vLocalPos.y * 160.0) * 0.65;
    float alpha = clamp((fresnel * 0.85 + eqBand * 0.55) * uOpacity * scan, 0.0, 0.78);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(uColor * (1.1 + eqBand * 0.6), alpha);
  }
`;

// ============================================================================
// THEME PALETTE HELPER
// ============================================================================
function getThemeColors() {
  const cs = getComputedStyle(document.documentElement);
  const accent = cs.getPropertyValue('--accent').trim() || '#00e5ff';
  const secondary = cs.getPropertyValue('--secondary').trim() || '#f5b841';
  const ok = cs.getPropertyValue('--ok').trim() || '#00ff9c';
  const warn = cs.getPropertyValue('--warn').trim() || '#ffb000';
  const crit = cs.getPropertyValue('--crit').trim() || '#ff3b6b';
  const textDim = cs.getPropertyValue('--text-dim').trim() || '#7fa6c4';
  return { accent, secondary, ok, warn, crit, textDim };
}

function hexToRgb01(hex) {
  const c = new THREE.Color(hex || '#00e5ff');
  return [c.r, c.g, c.b];
}

// ============================================================================
// MOLLWEIDE EQUAL-AREA PROJECTION MATH (EXACT NEWTON-RAPHSON ITERATION)
// ============================================================================
function mollweideProject(lonRad, latRad) {
  // Solve 2*theta + sin(2*theta) = pi * sin(lat)
  const target = Math.PI * Math.sin(Math.max(-Math.PI / 2, Math.min(Math.PI / 2, latRad)));
  let theta = latRad;
  for (let i = 0; i < 6; i++) {
    const f = 2 * theta + Math.sin(2 * theta) - target;
    const df = 2 + 2 * Math.cos(2 * theta);
    if (Math.abs(df) < 1e-6) break;
    theta -= f / df;
  }
  const x = (2 * Math.SQRT2 / Math.PI) * lonRad * Math.cos(theta);
  const y = Math.SQRT2 * Math.sin(theta);
  // Normalized to [-1, 1] x [-0.5, 0.5]
  return [x / (2 * Math.SQRT2), y / (2 * Math.SQRT2)];
}

function mollweideInverse(nx, ny) {
  // nx in [-1, 1], ny in [-0.5, 0.5]
  const y = ny * 2 * Math.SQRT2;
  const sinTheta = y / Math.SQRT2;
  if (Math.abs(sinTheta) > 1) return null;
  const theta = Math.asin(sinTheta);
  const cosTheta = Math.cos(theta);
  if (Math.abs(cosTheta) < 1e-5) return null;
  const x = nx * 2 * Math.SQRT2;
  const lon = (Math.PI * x) / (2 * Math.SQRT2 * cosTheta);
  if (Math.abs(lon) > Math.PI) return null;
  const sinLat = (2 * theta + Math.sin(2 * theta)) / Math.PI;
  if (Math.abs(sinLat) > 1) return null;
  return [lon, Math.asin(sinLat)];
}

// ============================================================================
// UNIVERSE ENGINE CLASS
// ============================================================================
export class UniverseEngine {
  constructor({
    stageEl,
    glCanvas,
    hudCanvas,
    canopyEl,
    leftMfdCanvas,
    rightMfdCanvas,
    cosmology,
    anchors,
    onSelectObject,
    onHoverObject,
    onCursorSky,
    onShipTelemetry,
    onWarpChange,
    onFps,
  }) {
    this.stageEl = stageEl;
    this.glCanvas = glCanvas;
    this.hudCanvas = hudCanvas;
    this.canopyEl = canopyEl || null;
    this.leftMfdCanvas = leftMfdCanvas || null;
    this.rightMfdCanvas = rightMfdCanvas || null;
    this.hudCtx = hudCanvas.getContext('2d');
    this.cosmo = cosmology;
    this.anchors = anchors || [];
    this.onSelectObject = onSelectObject;
    this.onHoverObject = onHoverObject;
    this.onCursorSky = onCursorSky;
    this.onShipTelemetry = onShipTelemetry;
    this.onWarpChange = onWarpChange;
    this.onFps = onFps;

    // Core visualization state
    this.mode = 'log'; // 'log' | 'cone' | 'web' | 'sky'
    this.coneMetric = 'comoving'; // 'comoving' (45° Minkowski) | 'proper' (Relativistic Teardrop)
    this.coordFrame = 'galactic'; // 'galactic' | 'equatorial' | 'supergalactic'
    this.colorMode = 'natural'; // 'natural' | 'redshift' | 'epoch'
    this.cmbPalette = 0; // 0 = Planck Classic, 1 = Theme Phosphor, 2 = Thermal
    this.sliceMode = 'full'; // 'full' | 'cumulative' | 'shell'
    this.activeLookbackYr = this.cosmo.cmbLookbackGyr * 1e9; // Default: CMB Surface of Last Scattering (z=1089.8)

    // Toggleable empirical layers
    this.layers = {
      stars: true,
      dso: true,
      exoplanets: true,
      galaxies: true,
      quasars: true,
      jwst: true,
      multimessenger: true,
      cmb: true,
      shells: true,
      labels: true,
    };

    // Smooth GPU morph weights
    this.morphWeights = { log: 1, coneCom: 0, coneProp: 0, web: 0 };
    this.targetMorph = { log: 1, coneCom: 0, coneProp: 0, web: 0 };

    // Camera spherical orbit state (with smooth exponential damping)
    this.cam = {
      yaw: 0.65,
      pitch: 0.34,
      radius: 236,
      target: new THREE.Vector3(0, 0, 0),
    };
    this.camTarget = {
      yaw: 0.65,
      pitch: 0.34,
      radius: 236,
      target: new THREE.Vector3(0, 0, 0),
    };
    this.autoRotate = true;
    this.cinemaPlaying = false;

    // 6-DOF Starship Pilot Flight State
    this.pilot = {
      active: false,
      canopyVisible: true,
      canopyMode: 'full', // 'full' | 'visor' | 'off'
      pos: new THREE.Vector3(0, 8, 52),
      quat: new THREE.Quaternion(),
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(), // (pitch, yaw, roll) rad/s
      throttleMul: 1.6,
      warpFactor: 0,
      wasWarping: false,
      autopilot: null, // { obj, targetPos, standoff, phase }
      keys: new Set(),
      pointerLocked: false,
      parallaxX: 0,
      parallaxY: 0,
      lastTelemetry: null,
      lastTimeSync: 0,
    };

    // 2D All-Sky Mollweide pan/zoom state
    this.sky2D = {
      zoom: 1.0,
      panX: 0,
      panY: 0,
      cmbCacheCanvas: null,
      cmbCacheKey: '',
    };

    // Loaded empirical catalog storage
    this.catalogs = {
      stars: null,
      dso: null,
      exoplanets: null,
      galaxies: null,
      quasars: null,
      cmbImage: null,
      cmbMeta: null,
    };

    // Screen-projected pickable objects cache
    this.enrichedAnchors = [];
    this.pickablePoints = [];
    this.selectedObject = null;
    this.hoveredObject = null;
    this.pings = []; // { obj, startTime }
    this.lastHitIndex = 0;
    this.lastHitPos = { x: -999, y: -999 };

    // Runtime metrics & adaptive GPU power state
    this.width = 1200;
    this.height = 760;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.glDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.startTime = performance.now();
    this.lastFrameTime = this.startTime;
    this.lastRenderTime = 0;
    this.lastInteractTime = this.startTime;
    this.fpsFrames = 0;
    this.fpsLastCheck = this.startTime;
    this.paused = false;
    this._rafId = null;
    this._sky2DDirty = true;

    // Three.js scene groups & cloud references
    this.pointClouds = {};
    this.cloudMaterials = [];
    this.sharedUniforms = {
      uWLog: { value: 1.0 },
      uWConeCom: { value: 0.0 },
      uWConeProp: { value: 0.0 },
      uWWeb: { value: 0.0 },
      uColorMode: { value: 0.0 },
      uSliceMode: { value: 0.0 },
      uSliceLogYr: { value: Math.log10(this.activeLookbackYr) },
      uSliceGyr: { value: this.activeLookbackYr / 1e9 },
      uPixelRatio: { value: this.dpr },
      uTime: { value: 0.0 },
      uWaveAccent: { value: new THREE.Color('#00e5ff') },
    };

    this.ephemerisDate = new Date();
    this.ephemeris = computeSolarSystemEphemeris(this.ephemerisDate);

    this._initThree();
    this._buildAnchorRecords();
    this._buildLogReferenceScene();
    this._buildLightconeScene();
    this._buildWebReferenceScene();
    this._buildAnchorCloud();
    this.bodies = new CelestialBodiesManager(this.rootGroup, (obj) => this.getLive3DPosition(obj));
    this.bodies.initFromAnchors(this.enrichedAnchors);
    this.bodies.updateOrbits(this.ephemeris, this.coordFrame);
    this._bindInteractions();
    this.resize();
    this.syncThemeColors();
    this._startLoop();
  }

  // --------------------------------------------------------------------------
  // THREE.JS INITIALIZATION (PURE EMPIRICAL DATA — ZERO DECORATIVE STARS)
  // --------------------------------------------------------------------------
  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.glCanvas,
      antialias: true,
      alpha: true,
      powerPreference: 'default',
    });
    this.renderer.setPixelRatio(this.glDpr);
    this.renderer.setClearColor(0x010206, 1);
    this.renderer.sortObjects = true;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.02, 1600);
    this.scene.add(this.camera);
    this._initWarpStreaks();
    this._applyCamera();

    // Master containers
    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.logRefGroup = new THREE.Group();
    this.coneRefGroup = new THREE.Group();
    this.webRefGroup = new THREE.Group();
    this.rootGroup.add(this.logRefGroup, this.coneRefGroup, this.webRefGroup);
  }

  // --------------------------------------------------------------------------
  // 4-D POSITION PROJECTION HELPERS (SINGLE SOURCE OF TRUTH!)
  // --------------------------------------------------------------------------
  _computeAll4DPositions(ra, dec, distLy, z) {
    const desc = this.cosmo.describePoint({ z, distLy });
    const unit = skyToThreeUnit(ra, dec, this.coordFrame);

    // 1. 3D Log-Sphere position
    const rLog = desc.logRadius;
    const posLog = [unit[0] * rLog, unit[1] * rLog, unit[2] * rLog];

    // 2. 4-D Lightcone coordinates:
    //    Vertical Y = Cosmic Time (+CONE_HALF_H at NOW, -CONE_HALF_H at Big Bang)
    //    Azimuth in XZ plane = frame longitude (Galactic l or RA)
    //    Wait: use true 3D sky azimuth + gentle latitude ripple so northern/southern sky separate cleanly!
    const age = Math.max(1, this.cosmo.ageGyr);
    const tFrac = Math.max(0, Math.min(1, desc.lookbackGyr / age));
    const yCone = CONE_HALF_H * (1 - 2 * tFrac);

    const az = Math.atan2(-unit[2], unit[0]);
    const cosAz = Math.cos(az);
    const sinAz = Math.sin(az);

    // 2a. Comoving 45° Minkowski Cone radius
    const maxComGly = Math.max(1, this.cosmo.particleHorizonGly);
    const rCom = (desc.comovingGly / maxComGly) * CONE_MAX_COM_R;
    // Slight latitude jitter around surface thickness only for visualization readability? Keep EXACT on lightcone!
    const posConeCom = [rCom * cosAz, yCone, -rCom * sinAz];

    // 2b. Proper-Distance Relativistic Teardrop radius
    // Proper distance at emission d_A(z) peaks around z ~ 1.6 (~5.8 Gly in Planck 2018)
    const peakProperGly = Math.max(1.0, (this.cosmo.angularDiameterMpc(1.6) * MPC_TO_LY) / 1e9);
    const rProp = Math.min(1.18, desc.properEmitGly / peakProperGly) * CONE_MAX_PROP_R;
    const posConeProp = [rProp * cosAz, yCone, -rProp * sinAz];

    // 3. Linear 3D Comoving Web (in Mpc, 1 unit = 7.5 Mpc)
    const rWebRaw = desc.comovingMpc / WEB_MPC_PER_UNIT;
    // Soft compression only past 800 Mpc so deep quasars stay in far halo without blowing frustum
    const rWeb = rWebRaw <= 110 ? rWebRaw : 110 + Math.log10(1 + (rWebRaw - 110) * 0.1) * 42;
    const posWeb = [unit[0] * rWeb, unit[1] * rWeb, unit[2] * rWeb];

    return { desc, unit, posLog, posConeCom, posConeProp, posWeb };
  }

  /**
   * Compute live interpolated 3D position matching the GPU morph weights.
   */
  getLive3DPosition(obj) {
    const w = this.morphWeights;
    return new THREE.Vector3(
      obj.posLog[0] * w.log + obj.posConeCom[0] * w.coneCom + obj.posConeProp[0] * w.coneProp + obj.posWeb[0] * w.web,
      obj.posLog[1] * w.log + obj.posConeCom[1] * w.coneCom + obj.posConeProp[1] * w.coneProp + obj.posWeb[1] * w.web,
      obj.posLog[2] * w.log + obj.posConeCom[2] * w.coneCom + obj.posConeProp[2] * w.coneProp + obj.posWeb[2] * w.web
    );
  }

  // --------------------------------------------------------------------------
  // ENRICH CURATED ANCHORS (WITH LIVE JPL KEPLERIAN SOLAR SYSTEM EPHEMERIS!)
  // --------------------------------------------------------------------------
  _buildAnchorRecords() {
    const eph = this.ephemeris || computeSolarSystemEphemeris(this.ephemerisDate || new Date());
    const earthEph = eph.bodies?.earth;
    let earthPosLog = [0, 0, 0];
    if (earthEph) {
      const eDir = eqVecToThreeDir(...earthEph.helioEqAU, this.coordFrame);
      const eR = auToSolarSceneRadius(earthEph.helioAU);
      earthPosLog = [eDir[0] * eR, eDir[1] * eR, eDir[2] * eR];
    }

    this.enrichedAnchors = this.anchors.map((a) => {
      const bodyEph = eph.bodies?.[a.id];
      const liveRa = bodyEph ? bodyEph.ra : a.ra;
      const liveDec = bodyEph ? bodyEph.dec : a.dec;
      const liveDistLy = bodyEph ? bodyEph.geoDistLy : a.distLy;

      const p = this._computeAll4DPositions(liveRa, liveDec, liveDistLy, a.z);

      // In 3D LOG mode, place Solar System worlds on their true live heliocentric Keplerian orbits
      // around the Sun at (0,0,0), with the Moon tightly orbiting Earth along its live Meeus vector!
      if (bodyEph) {
        if (a.id === 'sun') {
          p.posLog = [0, 0, 0];
        } else if (a.id === 'earth') {
          p.posLog = [...earthPosLog];
        } else if (a.id === 'moon') {
          const mDir = eqVecToThreeDir(...bodyEph.geoEqAU, this.coordFrame);
          p.posLog = [
            earthPosLog[0] + mDir[0] * MOON_ORBIT_SCENE_R,
            earthPosLog[1] + mDir[1] * MOON_ORBIT_SCENE_R,
            earthPosLog[2] + mDir[2] * MOON_ORBIT_SCENE_R,
          ];
        } else {
          const dir = eqVecToThreeDir(...bodyEph.helioEqAU, this.coordFrame);
          const r = auToSolarSceneRadius(bodyEph.helioAU);
          p.posLog = [dir[0] * r, dir[1] * r, dir[2] * r];
        }
      }

      // Dynamically update live ephemeris note for Solar System bodies
      let liveMetrics = a.metrics;
      if (bodyEph && a.metrics) {
        let liveNote = a.metrics.note;
        if (a.id === 'moon') {
          liveNote = `Live ${eph.isoDate} UT: ${Math.round(bodyEph.distKm).toLocaleString()} km (${bodyEph.lightSec.toFixed(2)} s) · ${bodyEph.phaseName} (${bodyEph.illumPct}% lit)`;
        } else if (a.id === 'sun') {
          liveNote = `Live ${eph.isoDate} UT: ${bodyEph.geoAU.toFixed(4)} AU (${(bodyEph.lightSec / 60).toFixed(2)} light-min) · Heliocentric Origin`;
        } else if (a.id === 'earth') {
          liveNote = `Live ${eph.isoDate} UT: ${bodyEph.helioAU.toFixed(4)} AU from Sun · Axial tilt 23.44° · Lightcone Apex (NOW)`;
        } else {
          const ltStr = bodyEph.lightSec >= 3600
            ? `${(bodyEph.lightSec / 3600).toFixed(2)} light-hr`
            : `${(bodyEph.lightSec / 60).toFixed(1)} light-min`;
          liveNote = `Live ${eph.isoDate} UT: Earth range ${bodyEph.geoAU.toFixed(2)} AU (${ltStr}) · Sun ${bodyEph.helioAU.toFixed(2)} AU`;
        }
        liveMetrics = { ...a.metrics, note: liveNote };
      }

      const gal = eqToGalactic(liveRa, liveDec);
      const era = getCosmicEra(p.desc.lookbackGyr, p.desc.z);
      return {
        ...a,
        ra: liveRa,
        dec: liveDec,
        distLy: liveDistLy,
        metrics: liveMetrics,
        ephemeris: bodyEph || null,
        ...p,
        galL: gal.l,
        galB: gal.b,
        era,
        isAnchor: true,
      };
    });
  }

  /**
   * Jump Solar System ephemeris to any Date (e.g., today, Apollo 11 1969-07-20, Great Conjunction 2020-12-21)!
   */
  setEphemerisDate(date = new Date()) {
    this.ephemerisDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    this.ephemeris = computeSolarSystemEphemeris(this.ephemerisDate);
    this._rebuildAllPositions();
    this.markActivity();
    return this.ephemeris;
  }

  // --------------------------------------------------------------------------
  // CREATE GPU-MORPHED POINT CLOUD FROM RAW ARRAY RECORDS
  // --------------------------------------------------------------------------
  _createMorphedCloud({ key, count, fillItem, pointScale = 1.0, opacity = 0.92 }) {
    if (this.pointClouds[key]) {
      this.rootGroup.remove(this.pointClouds[key]);
      this.pointClouds[key].geometry.dispose();
      this.pointClouds[key].material.dispose();
    }

    const posLog = new Float32Array(count * 3);
    const posConeCom = new Float32Array(count * 3);
    const posConeProp = new Float32Array(count * 3);
    const posWeb = new Float32Array(count * 3);
    const colNat = new Float32Array(count * 3);
    const colZ = new Float32Array(count * 3);
    const colEpoch = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const lbLog = new Float32Array(count);
    const lbGyr = new Float32Array(count);
    const webVis = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const item = fillItem(i);
      const idx = i * 3;
      posLog[idx] = item.posLog[0];
      posLog[idx + 1] = item.posLog[1];
      posLog[idx + 2] = item.posLog[2];

      posConeCom[idx] = item.posConeCom[0];
      posConeCom[idx + 1] = item.posConeCom[1];
      posConeCom[idx + 2] = item.posConeCom[2];

      posConeProp[idx] = item.posConeProp[0];
      posConeProp[idx + 1] = item.posConeProp[1];
      posConeProp[idx + 2] = item.posConeProp[2];

      posWeb[idx] = item.posWeb[0];
      posWeb[idx + 1] = item.posWeb[1];
      posWeb[idx + 2] = item.posWeb[2];

      colNat[idx] = item.colNat[0];
      colNat[idx + 1] = item.colNat[1];
      colNat[idx + 2] = item.colNat[2];

      colZ[idx] = item.colZ[0];
      colZ[idx + 1] = item.colZ[1];
      colZ[idx + 2] = item.colZ[2];

      colEpoch[idx] = item.colEpoch[0];
      colEpoch[idx + 1] = item.colEpoch[1];
      colEpoch[idx + 2] = item.colEpoch[2];

      sizes[i] = item.size;
      lbLog[i] = Math.log10(Math.max(1e-5, item.lookbackYr));
      lbGyr[i] = item.lookbackGyr;
      webVis[i] = item.webVis;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posLog, 3));
    geo.setAttribute('aPosLog', new THREE.BufferAttribute(posLog, 3));
    geo.setAttribute('aPosConeCom', new THREE.BufferAttribute(posConeCom, 3));
    geo.setAttribute('aPosConeProp', new THREE.BufferAttribute(posConeProp, 3));
    geo.setAttribute('aPosWeb', new THREE.BufferAttribute(posWeb, 3));
    geo.setAttribute('aColorNatural', new THREE.BufferAttribute(colNat, 3));
    geo.setAttribute('aColorRedshift', new THREE.BufferAttribute(colZ, 3));
    geo.setAttribute('aColorEpoch', new THREE.BufferAttribute(colEpoch, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aLookbackLog', new THREE.BufferAttribute(lbLog, 1));
    geo.setAttribute('aLookbackGyr', new THREE.BufferAttribute(lbGyr, 1));
    geo.setAttribute('aWebVis', new THREE.BufferAttribute(webVis, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 250);

    const mat = new THREE.ShaderMaterial({
      vertexShader: COSMIC_POINT_VERT,
      fragmentShader: COSMIC_POINT_FRAG,
      uniforms: {
        ...this.sharedUniforms,
        uPointScale: { value: pointScale },
        uOpacity: { value: opacity },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = key === 'anchors' ? 12 : 6;
    this.pointClouds[key] = pts;
    this.rootGroup.add(pts);
    this._syncLayerVisibility();
    return pts;
  }

  _buildAnchorCloud() {
    const list = this.enrichedAnchors;
    this._createMorphedCloud({
      key: 'anchors',
      count: list.length,
      pointScale: 1.4,
      opacity: 1.0,
      fillItem: (i) => {
        const a = list[i];
        const colNat = hexToRgb01(a.color || '#00e5ff');
        const colZ = redshiftToRgb(a.desc.z);
        const colEpoch = hexToRgb01(a.era?.color || '#00e5ff');
        const webVis = a.desc.comovingMpc > 0.2 && a.desc.comovingMpc < 2800 ? 1.0 : 0.35;
        // Real 3D NASA planetary globes replace flat colored point-dots in 3D LOG mode!
        const has3DGlobe = Boolean(SOLAR_BODY_SPECS[a.id]);
        return {
          posLog: a.posLog,
          posConeCom: a.posConeCom,
          posConeProp: a.posConeProp,
          posWeb: a.posWeb,
          colNat,
          colZ,
          colEpoch,
          size: has3DGlobe ? 0.01 : (a.featured ? 4.8 : 3.5),
          lookbackYr: a.desc.lookbackYr,
          lookbackGyr: a.desc.lookbackGyr,
          webVis,
        };
      },
    });
  }

  // --------------------------------------------------------------------------
  // INGEST REAL EMPIRICAL DATASETS (CALLED ASYNC AFTER FETCH)
  // --------------------------------------------------------------------------
  setEmpiricalCatalog(type, data) {
    if (!data || !Array.isArray(data.rows)) return;
    this.catalogs[type] = data;
    this._rebuildCatalogCloud(type);
    this.markActivity();
  }

  _rebuildCatalogCloud(type) {
    const data = this.catalogs[type];
    if (!data || !data.rows?.length) return;
    const rows = data.rows;

    if (type === 'stars') {
      const eraCol = hexToRgb01('#64d8ff');
      this._createMorphedCloud({
        key: 'stars',
        count: rows.length,
        pointScale: 0.78,
        opacity: 0.94,
        fillItem: (i) => {
          const [ra, dec, distLy, absmag, ci] = rows[i];
          const p = this._computeAll4DPositions(ra, dec, distLy, 0);
          const colNat = bvToRgb(ci);
          const colZ = redshiftToRgb(0);
          // Natural astronomical magnitude contrast: crisp fine pinpoints for faint stars, luminous jewels for supergiants!
          const m = Number.isFinite(absmag) ? absmag : 4.5;
          const magBoost = m < 0
            ? Math.min(3.8, 2.2 + (-m) * 0.26)
            : Math.max(0.75, 2.1 - m * 0.14);
          return {
            posLog: p.posLog,
            posConeCom: p.posConeCom,
            posConeProp: p.posConeProp,
            posWeb: p.posWeb,
            colNat,
            colZ,
            colEpoch: eraCol,
            size: magBoost,
            lookbackYr: p.desc.lookbackYr,
            lookbackGyr: p.desc.lookbackGyr,
            webVis: 0.08,
          };
        },
      });
    } else if (type === 'dso') {
      const typeColors = {
        GC: [1.0, 0.86, 0.52],
        OC: [0.42, 0.85, 1.0],
        Neb: [1.0, 0.42, 0.68],
        HII: [1.0, 0.38, 0.62],
        PN: [0.22, 0.96, 0.84],
        SNR: [1.0, 0.54, 0.24],
      };
      const eraCol = hexToRgb01('#38bdf8');
      this._createMorphedCloud({
        key: 'dso',
        count: rows.length,
        pointScale: 1.12,
        opacity: 0.88,
        fillItem: (i) => {
          const [, , kind, ra, dec, distLy] = rows[i];
          const p = this._computeAll4DPositions(ra, dec, distLy, 0);
          return {
            posLog: p.posLog,
            posConeCom: p.posConeCom,
            posConeProp: p.posConeProp,
            posWeb: p.posWeb,
            colNat: typeColors[kind] || [0.45, 0.9, 1.0],
            colZ: redshiftToRgb(0),
            colEpoch: eraCol,
            size: kind === 'GC' || kind === 'Neb' || kind === 'SNR' ? 3.2 : 2.1,
            lookbackYr: p.desc.lookbackYr,
            lookbackGyr: p.desc.lookbackGyr,
            webVis: 0.14,
          };
        },
      });
    } else if (type === 'exoplanets') {
      const eraCol = hexToRgb01('#00ff9c');
      this._createMorphedCloud({
        key: 'exoplanets',
        count: rows.length,
        pointScale: 1.0,
        opacity: 0.85,
        fillItem: (i) => {
          const [, ra, dec, distLy, nPl, hz] = rows[i];
          const p = this._computeAll4DPositions(ra, dec, distLy, 0);
          const colNat = hz ? [0.18, 1.0, 0.62] : [0.20, 0.78, 0.88];
          return {
            posLog: p.posLog,
            posConeCom: p.posConeCom,
            posConeProp: p.posConeProp,
            posWeb: p.posWeb,
            colNat,
            colZ: redshiftToRgb(0),
            colEpoch: eraCol,
            size: hz ? 3.3 : Math.min(2.8, 1.45 + (nPl || 1) * 0.25),
            lookbackYr: p.desc.lookbackYr,
            lookbackGyr: p.desc.lookbackGyr,
            webVis: 0.05,
          };
        },
      });
    } else if (type === 'galaxies') {
      this._createMorphedCloud({
        key: 'galaxies',
        count: rows.length,
        pointScale: 0.96,
        opacity: 0.84,
        fillItem: (i) => {
          const [ra, dec, z, distMpc, mag] = rows[i];
          const distLy = (distMpc || 1) * MPC_TO_LY;
          const p = this._computeAll4DPositions(ra, dec, distLy, z > 0.008 ? z : null);
          const era = getCosmicEra(p.desc.lookbackGyr, p.desc.z);
          // Natural galaxy color: warm ivory-gold for local clusters transitioning to soft violet-blue in deep filaments
          const zNorm = Math.min(1, p.desc.z / 0.45);
          const colNat = [
            0.96 - 0.18 * zNorm,
            0.84 - 0.22 * zNorm,
            0.64 + 0.34 * zNorm,
          ];
          const size = Math.max(1.2, Math.min(3.4, (17.5 - (mag ?? 14)) * 0.28 + 1.3));
          return {
            posLog: p.posLog,
            posConeCom: p.posConeCom,
            posConeProp: p.posConeProp,
            posWeb: p.posWeb,
            colNat,
            colZ: redshiftToRgb(p.desc.z),
            colEpoch: hexToRgb01(era.color),
            size,
            lookbackYr: p.desc.lookbackYr,
            lookbackGyr: p.desc.lookbackGyr,
            webVis: 1.0,
          };
        },
      });
    } else if (type === 'quasars') {
      this._createMorphedCloud({
        key: 'quasars',
        count: rows.length,
        pointScale: 1.08,
        opacity: 0.9,
        fillItem: (i) => {
          const [ra, dec, z, mag] = rows[i];
          const p = this._computeAll4DPositions(ra, dec, null, z);
          const era = getCosmicEra(p.desc.lookbackGyr, p.desc.z);
          // Quasars: luminous magenta-amber-crimson energy gradient
          const u = Math.min(1, z / 6.5);
          const colNat = [
            0.78 + 0.22 * u,
            0.42 + 0.18 * (1 - Math.abs(u - 0.4) * 2),
            1.00 - 0.68 * u,
          ];
          const size = Math.max(1.5, Math.min(3.8, (22 - (mag ?? 19)) * 0.26 + 1.65));
          return {
            posLog: p.posLog,
            posConeCom: p.posConeCom,
            posConeProp: p.posConeProp,
            posWeb: p.posWeb,
            colNat,
            colZ: redshiftToRgb(z),
            colEpoch: hexToRgb01(era.color),
            size,
            lookbackYr: p.desc.lookbackYr,
            lookbackGyr: p.desc.lookbackGyr,
            webVis: z < 0.7 ? 0.85 : 0.35,
          };
        },
      });
    }
  }

  /**
   * Load the real ESA Planck 2018 CMB ΔT image onto the outer celestial sphere & 2D Mollweide cache.
   */
  setPlanckCmbTexture(img, meta) {
    this.catalogs.cmbImage = img;
    this.catalogs.cmbMeta = meta || {};
    const tex = new THREE.Texture(img);
    tex.needsUpdate = true;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    if (this.cmbMaterial) {
      this.cmbMaterial.uniforms.uCmbTex.value = tex;
      this.cmbMaterial.uniforms.uHasTex.value = 1.0;
      this.cmbMaterial.uniforms.uLIncreasesLeft.value = meta?.l_increases_left === false ? 0.0 : 1.0;
    }
    this.sky2D.cmbCacheKey = ''; // Force regenerate Mollweide CMB cache
    this.markActivity();
  }

  // --------------------------------------------------------------------------
  // REFERENCE GEOMETRIES: 3D LOG-SPHERE (PLANCK CMB + ISOCHRONE SHELLS + WAVEFRONT)
  // --------------------------------------------------------------------------
  _buildLogReferenceScene() {
    this._clearGroup(this.logRefGroup);

    // 1. Real ESA Planck 2018 CMB Celestial Boundary Shell (r = 99.6 ~ 45.7 Gly comoving)
    const cmbR = lyToLogRadius(this.cosmo.cmbComovingGly * 1e9);
    const cmbGeo = new THREE.SphereGeometry(cmbR, 96, 48);
    this.cmbMaterial = new THREE.ShaderMaterial({
      vertexShader: CMB_SPHERE_VERT,
      fragmentShader: CMB_SPHERE_FRAG,
      uniforms: {
        uCmbTex: { value: null },
        uHasTex: { value: 0.0 },
        uOpacity: { value: 0.78 },
        uPalette: { value: this.cmbPalette },
        uLIncreasesLeft: { value: 1.0 },
        uThemeAccent: { value: new THREE.Color('#00e5ff') },
        uThemeSecondary: { value: new THREE.Color('#f5b841') },
        uCamDist: { value: 236.0 },
        uTime: this.sharedUniforms.uTime,
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cmbMesh = new THREE.Mesh(cmbGeo, this.cmbMaterial);
    this.cmbMesh.renderOrder = 2;
    this._orientCmbMesh();
    this.logRefGroup.add(this.cmbMesh);

    // 2. Nested Lookback-Time Isochrone Rings (Equatorial + Meridian geodesic circles;
    //    inner Solar System uses real tilted heliocentric Keplerian orbits instead!)
    this.isochroneGroup = new THREE.Group();
    const shellDefs = [
      { ly: 1, label: '1 ly', opacity: 0.12 },
      { ly: 1e3, label: '1 kly', opacity: 0.13 },
      { ly: 1e5, label: '100 kly', opacity: 0.18 },
      { ly: 1e7, label: '10 Mly', opacity: 0.15 },
      { ly: 5e8, label: '500 Mly', opacity: 0.15 },
      { ly: 1e10, label: '10 Gly', opacity: 0.17 },
      { ly: 3.35e10, label: 'Cosmic Dawn', opacity: 0.20 },
      { ly: 4.57e10, label: 'CMB', opacity: 0.30 },
    ];
    for (const s of shellDefs) {
      const r = lyToLogRadius(s.ly);
      const ring = this._makeCircleLine(r, 128, 0x38bdf8, s.opacity);
      ring.rotation.x = Math.PI / 2; // Lies in Galactic XZ plane
      this.isochroneGroup.add(ring);

      if (s.ly >= 1e5) {
        const merid1 = this._makeCircleLine(r, 96, 0x38bdf8, s.opacity * 0.42);
        const merid2 = this._makeCircleLine(r, 96, 0x38bdf8, s.opacity * 0.42);
        merid2.rotation.y = Math.PI / 2;
        this.isochroneGroup.add(merid1, merid2);
      }
    }
    // Radial Galactic longitude spokes starting cleanly outside the Solar System orrery (r >= 37)
    for (let deg = 0; deg < 360; deg += 45) {
      const rad = deg * DEG2RAD;
      const pts = [
        new THREE.Vector3(Math.cos(rad) * 37, 0, -Math.sin(rad) * 37),
        new THREE.Vector3(Math.cos(rad) * cmbR, 0, -Math.sin(rad) * cmbR),
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: deg === 0 ? 0.24 : 0.09,
        depthWrite: false,
      });
      this.isochroneGroup.add(new THREE.Line(geo, mat));
    }
    this.logRefGroup.add(this.isochroneGroup);

    // 3. Milky Way VLBA Spiral Arm Curves (in 3D Log-Sphere)
    this.mwArmLinesGroup = new THREE.Group();
    const armPolys = generateSpiralArmPolylines();
    this.mwArmLabels = [];
    for (const arm of armPolys) {
      const vecs = arm.points.map((pt) => {
        const u = galacticDegToThreeUnit(pt.lDeg, pt.bDeg, this.coordFrame);
        const r = lyToLogRadius(pt.distLy);
        return new THREE.Vector3(u[0] * r, u[1] * r, u[2] * r);
      });
      const geo = new THREE.BufferGeometry().setFromPoints(vecs);
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(arm.color),
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      });
      this.mwArmLinesGroup.add(new THREE.Line(geo, mat));
      if (arm.labelPoint) {
        const lu = galacticDegToThreeUnit(arm.labelPoint.lDeg, arm.labelPoint.bDeg, this.coordFrame);
        const lr = lyToLogRadius(arm.labelPoint.distLy);
        this.mwArmLabels.push({
          label: arm.shortLabel,
          color: arm.color,
          pos: new THREE.Vector3(lu[0] * lr, lu[1] * lr, lu[2] * lr),
        });
      }
    }
    this.logRefGroup.add(this.mwArmLinesGroup);

    // 4. Dynamic Active 4-D Lightcone Wavefront Sphere (sweeps with timeline scrubber!)
    const wfGeo = new THREE.SphereGeometry(1, 64, 32);
    this.wavefrontMat = new THREE.ShaderMaterial({
      vertexShader: WAVEFRONT_VERT,
      fragmentShader: WAVEFRONT_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color('#00e5ff') },
        uOpacity: { value: 0.52 },
        uTime: this.sharedUniforms.uTime,
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.wavefrontMesh = new THREE.Mesh(wfGeo, this.wavefrontMat);
    this.wavefrontMesh.renderOrder = 10;
    this.logRefGroup.add(this.wavefrontMesh);

    this._updateWavefrontScale();
  }

  _orientCmbMesh() {
    if (!this.cmbMesh) return;
    // The CMB fragment shader evaluates Galactic coordinates directly in local space.
    // When viewing in Equatorial or Supergalactic frames, rotate the CMB sphere cleanly!
    const m = new THREE.Matrix4();
    if (this.coordFrame === 'galactic') {
      m.identity();
    } else {
      // Map Galactic basis vectors (+X=l0, +Y=NGP, +Z=-l90) into target Three.js frame
      const bx = galacticDegToThreeUnit(0, 0, this.coordFrame);
      const by = galacticDegToThreeUnit(0, 90, this.coordFrame);
      const bz = galacticDegToThreeUnit(270, 0, this.coordFrame);
      m.makeBasis(
        new THREE.Vector3(bx[0], bx[1], bx[2]),
        new THREE.Vector3(by[0], by[1], by[2]),
        new THREE.Vector3(bz[0], bz[1], bz[2])
      );
    }
    this.cmbMesh.quaternion.setFromRotationMatrix(m);
  }

  // --------------------------------------------------------------------------
  // REFERENCE GEOMETRIES: 4-D SPACETIME LIGHTCONE (COMOVING 45° & PROPER TEARDROP)
  // --------------------------------------------------------------------------
  _buildLightconeScene() {
    this._clearGroup(this.coneRefGroup);

    const age = Math.max(1, this.cosmo.ageGyr);
    const maxComGly = Math.max(1, this.cosmo.particleHorizonGly);
    const peakProperGly = Math.max(1.0, (this.cosmo.angularDiameterMpc(1.6) * MPC_TO_LY) / 1e9);
    const isProper = this.coneMetric === 'proper';

    const radiusAtLookback = (tlGyr) => {
      const z = this.cosmo.zFromLookbackGyr(tlGyr);
      const d = this.cosmo.describePoint({ z });
      if (isProper) {
        return Math.min(1.18, d.properEmitGly / peakProperGly) * CONE_MAX_PROP_R;
      }
      return (d.comovingGly / maxComGly) * CONE_MAX_COM_R;
    };

    // 1. Translucent Glowing Lightcone Surface Lathe
    const profileSteps = 72;
    const lathePts = [];
    for (let i = 0; i <= profileSteps; i++) {
      const f = i / profileSteps; // 0 = NOW (+46), 1 = Big Bang (-46)
      const tlGyr = f * age * 0.9999;
      const y = CONE_HALF_H * (1 - 2 * f);
      const r = i === 0 ? 0.05 : radiusAtLookback(tlGyr);
      lathePts.push(new THREE.Vector2(Math.max(0.05, r), y));
    }
    const latheGeo = new THREE.LatheGeometry(lathePts, 72);
    const latheMat = new THREE.MeshBasicMaterial({
      color: isProper ? 0xffb000 : 0x00e5ff,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.coneRefGroup.add(new THREE.Mesh(latheGeo, latheMat));

    // 2. Isochrone Lookback Rings along the Lightcone (every 2 Gyr + Cosmic Dawn + CMB)
    const ringLookbacks = [2, 4, 6, 8, 10, 12, Math.min(age * 0.98, 13.5), age * 0.9998];
    for (const tl of ringLookbacks) {
      if (tl > age) continue;
      const f = tl / age;
      const y = CONE_HALF_H * (1 - 2 * f);
      const r = radiusAtLookback(tl);
      const isCmb = tl > age * 0.995;
      const col = isCmb ? 0xff6b4a : isProper ? 0xffb84d : 0x38bdf8;
      const ring = this._makeCircleLine(r, 96, col, isCmb ? 0.65 : 0.26);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      this.coneRefGroup.add(ring);
    }

    // 3. 16 Photon Geodesic Meridians tracing light paths from Big Bang / CMB to Earth NOW!
    for (let k = 0; k < 16; k++) {
      const az = (k / 16) * Math.PI * 2;
      const ca = Math.cos(az);
      const sa = Math.sin(az);
      const pts = [];
      for (let i = 0; i <= profileSteps; i++) {
        const p = lathePts[i];
        pts.push(new THREE.Vector3(p.x * ca, p.y, -p.x * sa));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: isProper ? 0xffb000 : 0x00e5ff,
        transparent: true,
        opacity: k % 4 === 0 ? 0.30 : 0.12,
        depthWrite: false,
      });
      this.coneRefGroup.add(new THREE.Line(geo, mat));
    }

    // 4. Hubble Sphere Contour (where recession velocity v_rec(t) = c -> R_H(t) = c / H(t))
    const hubblePtsL = [];
    const hubblePtsR = [];
    for (let i = 1; i <= 48; i++) {
      const f = i / 48;
      const tlGyr = f * age * 0.995;
      const z = this.cosmo.zFromLookbackGyr(tlGyr);
      const y = CONE_HALF_H * (1 - 2 * f);
      // Hubble radius in Gly: proper = d_H / E(z), comoving = (1+z) * d_H / E(z)
      const rHProperGly = this.cosmo.dH_Gly / this.cosmo.E(z);
      const rH = isProper
        ? Math.min(1.4, rHProperGly / peakProperGly) * CONE_MAX_PROP_R
        : Math.min(1.2, ((1 + z) * rHProperGly) / maxComGly) * CONE_MAX_COM_R;
      hubblePtsL.push(new THREE.Vector3(rH, y, 0));
      hubblePtsR.push(new THREE.Vector3(-rH, y, 0));
    }
    const hMat = new THREE.LineDashedMaterial({
      color: 0xffb000,
      dashSize: 1.8,
      gapSize: 1.2,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    for (const hPts of [hubblePtsL, hubblePtsR]) {
      const hGeo = new THREE.BufferGeometry().setFromPoints(hPts);
      const hLine = new THREE.Line(hGeo, hMat);
      hLine.computeLineDistances();
      this.coneRefGroup.add(hLine);
    }

    // 5. Earth Worldline Vertical Axis (Big Bang t=0 -> NOW t=13.8 Gyr)
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -CONE_HALF_H - 3, 0),
      new THREE.Vector3(0, CONE_HALF_H + 3, 0),
    ]);
    const axisMat = new THREE.LineBasicMaterial({
      color: 0x00ff9c,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.coneRefGroup.add(new THREE.Line(axisGeo, axisMat));

    // Apex Earth NOW beacon & Big Bang base marker
    const nowMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0x00ff9c })
    );
    nowMesh.position.set(0, CONE_HALF_H, 0);
    this.coneRefGroup.add(nowMesh);

    const bbMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xff4d6d })
    );
    bbMesh.position.set(0, -CONE_HALF_H, 0);
    this.coneRefGroup.add(bbMesh);

    // 6. Active Horizontal Time-Slice Ring on the Lightcone
    this.coneSliceRing = this._makeCircleLine(1, 96, 0x00e5ff, 0.92);
    this.coneSliceRing.rotation.x = Math.PI / 2;
    this.coneRefGroup.add(this.coneSliceRing);

    const sliceDiscGeo = new THREE.CircleGeometry(1, 72);
    this.coneSliceDisc = new THREE.Mesh(
      sliceDiscGeo,
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.coneSliceDisc.rotation.x = -Math.PI / 2;
    this.coneRefGroup.add(this.coneSliceDisc);

    this._updateConeSliceVisual();
  }

  // --------------------------------------------------------------------------
  // REFERENCE GEOMETRIES: LINEAR COMOVING MPC COSMIC WEB
  // --------------------------------------------------------------------------
  _buildWebReferenceScene() {
    this._clearGroup(this.webRefGroup);

    // Concentric linear Mpc rings (100, 200, 300, 500 Mpc)
    for (const mpc of [50, 100, 200, 350, 500]) {
      const r = mpc / WEB_MPC_PER_UNIT;
      const ring = this._makeCircleLine(r, 128, 0x38bdf8, mpc === 100 || mpc === 500 ? 0.25 : 0.13);
      ring.rotation.x = Math.PI / 2;
      this.webRefGroup.add(ring);
    }

    // Subtle 3D Cartesian coordinate axes (±500 Mpc)
    const span = 500 / WEB_MPC_PER_UNIT;
    const axes = [
      [[-span, 0, 0], [span, 0, 0], 0x38bdf8],
      [[0, -span * 0.65, 0], [0, span * 0.65, 0], 0x00ff9c],
      [[0, 0, -span], [0, 0, span], 0x38bdf8],
    ];
    for (const [a, b, col] of axes) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
      const mat = new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.20, depthWrite: false });
      this.webRefGroup.add(new THREE.Line(geo, mat));
    }

    // Cosmic Web Filament Skeleton connecting landmark superclusters (Laniakea / Shapley / Coma / Sloan)
    const anchorMap = new Map(this.enrichedAnchors.map((a) => [a.id, a]));
    const filamentPairs = [
      ['sagittarius-a-star', 'andromeda'],
      ['andromeda', 'm87-virgo'],
      ['m87-virgo', 'great-attractor'],
      ['great-attractor', 'shapley-supercluster'],
      ['m87-virgo', 'coma-cluster'],
      ['coma-cluster', 'cfa2-great-wall'],
      ['cfa2-great-wall', 'sloan-great-wall'],
      ['m87-virgo', 'fornax-cluster'],
      ['great-attractor', 'perseus-cluster'],
    ];
    for (const [idA, idB] of filamentPairs) {
      const a = anchorMap.get(idA);
      const b = anchorMap.get(idB);
      if (!a || !b) continue;
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(...a.posWeb),
        new THREE.Vector3(...b.posWeb),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: 0xffb84d,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      this.webRefGroup.add(new THREE.Line(geo, mat));
    }
  }

  _makeCircleLine(radius, segments, colorHex, opacity) {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    return new THREE.Line(geo, mat);
  }

  _clearGroup(group) {
    while (group.children.length) {
      const child = group.children.pop();
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
  }

  // --------------------------------------------------------------------------
  // PUBLIC STATE MUTATORS
  // --------------------------------------------------------------------------
  setMode(nextMode) {
    if (!['log', 'cone', 'web', 'sky'].includes(nextMode)) return;
    this.mode = nextMode;
    this.markActivity();

    if (nextMode === 'sky') {
      this.glCanvas.style.opacity = '0';
      this.autoRotate = false;
    } else {
      this.glCanvas.style.opacity = '1';
      this._updateMorphTargets();
      if (this.pilot.active) {
        // Place ship on a breathtaking bridge approach facing the new 4-D structure!
        this.pilot.vel.set(0, 0, 0);
        this.pilot.autopilot = null;
        if (nextMode === 'cone') {
          this._pointShipAt(new THREE.Vector3(0, 14, 132), new THREE.Vector3(0, -4, 0));
        } else if (nextMode === 'web') {
          this._pointShipAt(new THREE.Vector3(16, 20, 88), new THREE.Vector3(0, 0, 0));
        } else {
          this._pointShipAt(new THREE.Vector3(-14, 7.5, 44), new THREE.Vector3(52, 0, 0));
        }
      } else if (nextMode === 'cone') {
        this.camTarget.pitch = 0.24;
        this.camTarget.radius = 158;
        this.camTarget.target.set(0, 0, 0);
      } else if (nextMode === 'web') {
        this.camTarget.pitch = 0.38;
        this.camTarget.radius = 128;
        this.camTarget.target.set(0, 0, 0);
      } else if (nextMode === 'log') {
        this.camTarget.pitch = 0.34;
        this.camTarget.radius = Math.min(210, Math.max(35, this.camTarget.radius));
        this.camTarget.target.set(0, 0, 0);
      }
    }
    this._syncLayerVisibility();
  }

  setConeMetric(metric) {
    if (!['comoving', 'proper'].includes(metric)) return;
    this.coneMetric = metric;
    this._buildLightconeScene();
    this._updateMorphTargets();
    this.syncThemeColors();
  }

  setCoordFrame(frame) {
    if (!['galactic', 'equatorial', 'supergalactic'].includes(frame)) return;
    this.coordFrame = frame;
    this._rebuildAllPositions();
    this._orientCmbMesh();
    this.sky2D.cmbCacheKey = '';
  }

  setColorMode(mode) {
    this.colorMode = mode;
    this.sharedUniforms.uColorMode.value = mode === 'redshift' ? 1.0 : mode === 'epoch' ? 2.0 : 0.0;
  }

  setCmbPalette(idx) {
    this.cmbPalette = idx % 3;
    if (this.cmbMaterial) {
      this.cmbMaterial.uniforms.uPalette.value = this.cmbPalette;
    }
    this.sky2D.cmbCacheKey = '';
  }

  setSliceMode(mode) {
    this.sliceMode = mode;
    this.sharedUniforms.uSliceMode.value = mode === 'cumulative' ? 1.0 : mode === 'shell' ? 2.0 : 0.0;
  }

  setActiveLookbackYr(yr) {
    const maxYr = this.cosmo.ageGyr * 1e9;
    this.activeLookbackYr = Math.max(0, Math.min(maxYr, yr));
    this.sharedUniforms.uSliceLogYr.value = Math.log10(Math.max(1e-5, this.activeLookbackYr));
    this.sharedUniforms.uSliceGyr.value = this.activeLookbackYr / 1e9;
    this._updateWavefrontScale();
    this._updateConeSliceVisual();
    this.markActivity();
  }

  setLayerEnabled(layerKey, enabled) {
    if (!(layerKey in this.layers)) return;
    this.layers[layerKey] = Boolean(enabled);
    this._syncLayerVisibility();
    this.markActivity();
  }

  setAutoRotate(flag) {
    this.autoRotate = Boolean(flag);
  }

  /**
   * Recompute all 4-D coordinates when cosmological parameters (H0, Om, Ol) change in Relativity Lab!
   */
  onCosmologyChanged() {
    this._rebuildAllPositions();
    this._buildLightconeScene();
    this._updateWavefrontScale();
    this.syncThemeColors();
  }

  _rebuildAllPositions() {
    this._buildAnchorRecords();
    this._buildAnchorCloud();
    this.bodies?.refreshAnchors(this.enrichedAnchors);
    this.bodies?.updateOrbits(this.ephemeris, this.coordFrame);
    for (const key of ['stars', 'dso', 'exoplanets', 'galaxies', 'quasars']) {
      if (this.catalogs[key]) this._rebuildCatalogCloud(key);
    }
    this._buildWebReferenceScene();
    // Re-link selectedObject reference if it was an anchor
    if (this.selectedObject?.isAnchor) {
      const updated = this.enrichedAnchors.find((a) => a.id === this.selectedObject.id);
      if (updated) this.selectedObject = updated;
    }
  }

  _updateMorphTargets() {
    this.targetMorph = {
      log: this.mode === 'log' ? 1 : 0,
      coneCom: this.mode === 'cone' && this.coneMetric === 'comoving' ? 1 : 0,
      coneProp: this.mode === 'cone' && this.coneMetric === 'proper' ? 1 : 0,
      web: this.mode === 'web' ? 1 : 0,
    };
  }

  _syncLayerVisibility() {
    if (this.pointClouds.stars) this.pointClouds.stars.visible = this.layers.stars;
    if (this.pointClouds.dso) this.pointClouds.dso.visible = this.layers.dso;
    if (this.pointClouds.exoplanets) this.pointClouds.exoplanets.visible = this.layers.exoplanets;
    if (this.pointClouds.galaxies) this.pointClouds.galaxies.visible = this.layers.galaxies;
    if (this.pointClouds.quasars) this.pointClouds.quasars.visible = this.layers.quasars;

    if (this.cmbMesh) this.cmbMesh.visible = this.layers.cmb && this.mode === 'log';
    if (this.isochroneGroup) this.isochroneGroup.visible = this.layers.shells && this.mode === 'log';
    if (this.mwArmLinesGroup) this.mwArmLinesGroup.visible = this.layers.shells && this.mode === 'log';
    if (this.wavefrontMesh) this.wavefrontMesh.visible = this.layers.shells && this.mode === 'log' && !this.pilot.active;

    this.logRefGroup.visible = this.mode === 'log';
    this.coneRefGroup.visible = this.mode === 'cone';
    this.webRefGroup.visible = this.mode === 'web';
  }

  _updateWavefrontScale() {
    if (!this.wavefrontMesh) return;
    const z = this.activeLookbackYr > 5e6
      ? this.cosmo.zFromLookbackGyr(this.activeLookbackYr / 1e9)
      : 0;
    const desc = this.cosmo.describePoint({
      z: z > 0.002 ? z : null,
      distLy: this.activeLookbackYr,
    });
    const r = Math.max(0.6, desc.logRadius);
    this.wavefrontMesh.scale.setScalar(r);
    // Subtle hide if wavefront is right at 100% CMB edge in 'full' mode so it doesn't double-glow CMB
    const nearEdge = this.sliceMode === 'full' && this.activeLookbackYr >= this.cosmo.ageGyr * 0.992e9;
    this.wavefrontMat.uniforms.uOpacity.value = nearEdge ? 0.16 : 0.56;
  }

  _updateConeSliceVisual() {
    if (!this.coneSliceRing || !this.coneSliceDisc) return;
    const age = Math.max(1, this.cosmo.ageGyr);
    const tlGyr = Math.min(age * 0.9998, this.activeLookbackYr / 1e9);
    const f = tlGyr / age;
    const y = CONE_HALF_H * (1 - 2 * f);
    const z = this.cosmo.zFromLookbackGyr(tlGyr);
    const d = this.cosmo.describePoint({ z });
    const maxComGly = Math.max(1, this.cosmo.particleHorizonGly);
    const peakProperGly = Math.max(1.0, (this.cosmo.angularDiameterMpc(1.6) * MPC_TO_LY) / 1e9);
    const r = this.coneMetric === 'proper'
      ? Math.min(1.18, d.properEmitGly / peakProperGly) * CONE_MAX_PROP_R
      : (d.comovingGly / maxComGly) * CONE_MAX_COM_R;

    const rr = Math.max(0.6, r);
    this.coneSliceRing.position.y = y;
    this.coneSliceRing.scale.set(rr, rr, 1);
    this.coneSliceDisc.position.y = y;
    this.coneSliceDisc.scale.set(rr, rr, 1);
  }

  syncThemeColors() {
    const t = getThemeColors();
    this.themeColors = t;
    const accentCol = new THREE.Color(t.accent);
    const secCol = new THREE.Color(t.secondary);
    this.sharedUniforms.uWaveAccent.value.copy(accentCol);
    if (this.cmbMaterial) {
      this.cmbMaterial.uniforms.uThemeAccent.value.copy(accentCol);
      this.cmbMaterial.uniforms.uThemeSecondary.value.copy(secCol);
    }
    if (this.wavefrontMat) {
      this.wavefrontMat.uniforms.uColor.value.copy(accentCol);
    }
    if (this.coneSliceRing?.material) {
      this.coneSliceRing.material.color.copy(accentCol);
    }
    if (this.coneSliceDisc?.material) {
      this.coneSliceDisc.material.color.copy(accentCol);
    }
    this.sky2D.cmbCacheKey = '';
  }

  // --------------------------------------------------------------------------
  // 3D RELATIVISTIC HYPERSPACE WARP-STREAK TUNNEL (ATTACHED TO SHIP CAMERA)
  // --------------------------------------------------------------------------
  _initWarpStreaks() {
    const count = 320;
    const positions = new Float32Array(count * 6);
    const colors = new Float32Array(count * 6);
    const seeds = [];
    let s = 918273;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 2.4 + Math.pow(rand(), 0.65) * 26.0;
      const z = -2 - rand() * 88;
      const speed = 0.75 + rand() * 0.9;
      seeds.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, z, speed, hue: rand() });

      // Head (bright blue-white) & tail (theme cyan/gold fade)
      const ci = i * 6;
      colors[ci] = 0.85; colors[ci + 1] = 0.97; colors[ci + 2] = 1.0;
      colors[ci + 3] = 0.08; colors[ci + 4] = 0.45; colors[ci + 5] = 0.85;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.warpLines = new THREE.LineSegments(geo, mat);
    this.warpLines.frustumCulled = false;
    this.warpLines.renderOrder = 20;
    this.warpSeeds = seeds;
    this.camera.add(this.warpLines);
  }

  _updateWarpStreaks(dt, forwardSpeed, warpFactor) {
    if (!this.warpLines) return;
    const intensity = Math.max(0, Math.min(1, warpFactor * 0.95 + Math.max(0, (forwardSpeed - 6) / 36) * 0.45));
    this.warpLines.visible = this.pilot.active && intensity > 0.02;
    if (!this.warpLines.visible) return;

    this.warpLines.material.opacity = Math.min(0.88, intensity * 0.85);
    const posAttr = this.warpLines.geometry.attributes.position;
    const arr = posAttr.array;
    const streakLen = 1.2 + intensity * 16.5;
    const travel = (24 + intensity * 165) * dt;

    for (let i = 0; i < this.warpSeeds.length; i++) {
      const st = this.warpSeeds[i];
      st.z += travel * st.speed;
      if (st.z > 2) st.z -= 90;
      const idx = i * 6;
      arr[idx] = st.x;
      arr[idx + 1] = st.y;
      arr[idx + 2] = st.z;
      arr[idx + 3] = st.x * 1.02;
      arr[idx + 4] = st.y * 1.02;
      arr[idx + 5] = st.z - streakLen * st.speed;
    }
    posAttr.needsUpdate = true;
  }

  // --------------------------------------------------------------------------
  // 6-DOF STARSHIP PILOT MODE CONTROLS & AUTOPILOT WARP
  // --------------------------------------------------------------------------
  _pointShipAt(posVec, lookTargetVec) {
    this.pilot.pos.copy(posVec);
    this.camera.position.copy(posVec);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(lookTargetVec);
    this.pilot.quat.copy(this.camera.quaternion);
    this.camera.updateMatrixWorld();
  }

  setPilotMode(active) {
    const next = Boolean(active);
    if (next === this.pilot.active) return;

    if (next) {
      if (this.mode === 'sky') this.setMode('log');
      this.autoRotate = false;
      this.pilot.active = true;
      this.pilot.vel.set(0, 0, 0);
      this.pilot.angVel.set(0, 0, 0);
      this.pilot.autopilot = null;
      this.pilot.warpFactor = 0;
      this.pilot.keys.clear();

      // If camera is outside the Planck CMB sphere, swoop cleanly inside the Milky Way cruise corridor!
      if (this.mode === 'log' && this.camera.position.length() > 96) {
        const lookTarget = this.selectedObject
          ? this.getLive3DPosition(this.selectedObject)
          : new THREE.Vector3(52, 0, 0);
        this._pointShipAt(new THREE.Vector3(-14, 7.5, 42), lookTarget);
      } else if (this.mode === 'cone') {
        this._pointShipAt(new THREE.Vector3(0, 14, 132), new THREE.Vector3(0, -4, 0));
      } else {
        this.pilot.pos.copy(this.camera.position);
        this.pilot.quat.copy(this.camera.quaternion);
        this.camera.position.copy(this.pilot.pos);
        this.camera.quaternion.copy(this.pilot.quat);
      }
      this._syncLayerVisibility();
    } else {
      this.pilot.active = false;
      this.pilot.autopilot = null;
      this.pilot.keys.clear();
      this.pilot.warpFactor = 0;
      if (this.warpLines) this.warpLines.visible = false;
      if (document.pointerLockElement === this.stageEl) {
        document.exitPointerLock?.();
      }
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
      this._syncLayerVisibility();
      this.resetView();
    }
  }

  warpToObject(obj) {
    if (!obj) return;
    this.selectedObject = obj;
    if (!this.pilot.active) {
      this.flyToObject(obj);
      return;
    }
    const targetPos = this.getLive3DPosition(obj);
    const dist = this.pilot.pos.distanceTo(targetPos);
    const closeUp = this.bodies?.getCloseUpDistance(obj.id);
    const standoff = closeUp !== null && closeUp !== undefined
      ? closeUp
      : Math.max(4.5, Math.min(14, dist * 0.14));
    const approachPos = this.mode === 'log'
      ? this.bodies?.getSunlitApproachPos(obj.id, standoff)
      : null;
    this.pilot.autopilot = {
      obj,
      targetPos,
      approachPos,
      standoff,
      startTime: performance.now(),
    };
    this.triggerPing(obj);
    this.onWarpChange?.(true, obj);
  }

  cancelAutopilot() {
    if (this.pilot.autopilot) {
      this.pilot.autopilot = null;
      this.onWarpChange?.(false, null);
    }
  }

  togglePointerLock() {
    if (!this.pilot.active) return;
    if (document.pointerLockElement === this.stageEl) {
      document.exitPointerLock?.();
    } else {
      this.stageEl.requestPointerLock?.();
    }
  }

  _updatePilotFlight(dt, now) {
    const p = this.pilot;
    const keys = p.keys;

    // 1. Check if manual thrust/steering interrupts Autopilot
    const manualInput =
      keys.has('KeyW') || keys.has('KeyS') || keys.has('KeyA') || keys.has('KeyD') ||
      keys.has('Space') || keys.has('KeyC') || keys.has('KeyQ') || keys.has('KeyE');
    if (manualInput && p.autopilot) {
      this.cancelAutopilot();
    }

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(p.quat);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(p.quat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.quat);

    let wantWarp = false;
    let forwardSpeed = 0;

    if (p.autopilot) {
      // Refresh target position dynamically in case of GPU morph
      const targetPos = this.getLive3DPosition(p.autopilot.obj);
      const destPos = p.autopilot.approachPos || targetPos;
      const toDest = destPos.clone().sub(p.pos);
      const dist = toDest.length();
      const dir = dist > 0.001 ? toDest.clone().divideScalar(dist) : forward.clone();

      // Smoothly slew ship nose toward destination, pivoting cleanly onto the planet itself during final approach!
      const lookTarget = (p.autopilot.approachPos && dist < p.autopilot.standoff * 1.65)
        ? targetPos
        : destPos;
      const lookMat = new THREE.Matrix4().lookAt(p.pos, lookTarget, up);
      const goalQuat = new THREE.Quaternion().setFromRotationMatrix(lookMat);
      p.quat.slerp(goalQuat, 1 - Math.exp(-dt * 4.8));

      const alignDot = forward.dot(dir);
      const remaining = p.autopilot.approachPos
        ? dist
        : Math.max(0, dist - p.autopilot.standoff);

      if (remaining < 0.85) {
        p.vel.set(0, 0, 0);
        // Aim dead-center at the planet's sunlit hemisphere with level horizon!
        const finalLook = new THREE.Matrix4().lookAt(p.pos, targetPos, new THREE.Vector3(0, 1, 0));
        p.quat.copy(new THREE.Quaternion().setFromRotationMatrix(finalLook));
        p.autopilot = null;
        this.onWarpChange?.(false, null);
      } else {
        const cruise = Math.min(72, Math.max(7, remaining * 1.6));
        const thrustScale = p.autopilot.approachPos ? 1.0 : (alignDot > 0.72 ? 1.0 : 0.25);
        const desiredVel = dir.multiplyScalar(cruise * thrustScale);
        p.vel.lerp(desiredVel, 1 - Math.exp(-dt * 4.2));
        wantWarp = remaining > 14 && alignDot > 0.72;
      }
      p.pos.addScaledVector(p.vel, dt);
      forwardSpeed = p.vel.dot(forward);
    } else {
      // Keyboard Pitch / Yaw / Roll inputs
      const pitchInput = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
      const yawInput = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
      const rollInput = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0);

      const rotAccel = 4.6;
      p.angVel.x += pitchInput * 1.35 * rotAccel * dt;
      p.angVel.y += yawInput * 1.35 * rotAccel * dt;
      p.angVel.z += rollInput * 2.1 * rotAccel * dt;

      // Smooth rotational damping
      const angDamp = Math.exp(-dt * 6.5);
      p.angVel.multiplyScalar(angDamp);

      // Apply local quaternion rotation (true 6-DOF, zero gimbal lock!)
      const dq = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(p.angVel.x * dt, p.angVel.y * dt, p.angVel.z * dt, 'YXZ')
      );
      p.quat.multiply(dq).normalize();

      // Thrust vectors
      const fwdIn = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      const strafeIn = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      const vertIn = (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 1 : 0);
      const boosting = keys.has('ShiftLeft') || keys.has('ShiftRight');

      // Subtle automatic banking roll when strafing!
      if (Math.abs(strafeIn) > 0.1) {
        p.angVel.z += -strafeIn * 0.55 * dt;
      }

      wantWarp = boosting && (fwdIn >= 0);
      const baseSpeed = 14.0 * p.throttleMul * (wantWarp ? 3.8 : 1.0);
      const accel = new THREE.Vector3();
      if (fwdIn !== 0) accel.addScaledVector(forward, fwdIn * baseSpeed);
      else if (wantWarp) accel.addScaledVector(forward, baseSpeed * 0.85); // Holding Shift cruises forward in Hyperdrive!
      if (strafeIn !== 0) accel.addScaledVector(right, strafeIn * baseSpeed * 0.65);
      if (vertIn !== 0) accel.addScaledVector(up, vertIn * baseSpeed * 0.65);

      const hasThrust = accel.lengthSq() > 0.001;
      if (hasThrust) {
        p.vel.lerp(accel, 1 - Math.exp(-dt * 4.2));
      } else {
        // Inertial fly-by-wire damping
        p.vel.multiplyScalar(Math.exp(-dt * 3.8));
      }

      p.pos.addScaledVector(p.vel, dt);

      // Keep starship inside the glowing Planck CMB Surface of Last Scattering (r <= 98.2 in 3D LOG!)
      const maxR = this.mode === 'log' ? 98.2 : 175;
      if (p.pos.length() > maxR) {
        p.pos.setLength(maxR);
        p.vel.multiplyScalar(0.45);
      }

      forwardSpeed = p.vel.dot(forward);
    }

    // Smooth Hyperdrive warp factor + Dynamic Relativistic FOV Stretch!
    const targetWarp = wantWarp ? 1.0 : 0.0;
    p.warpFactor += (targetWarp - p.warpFactor) * (1 - Math.exp(-dt * 4.5));
    if (wantWarp !== p.wasWarping) {
      p.wasWarping = wantWarp;
      if (!p.autopilot) this.onWarpChange?.(wantWarp, null);
    }

    const targetFov = 46 + p.warpFactor * 23 + Math.min(6, Math.abs(forwardSpeed) * 0.12);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-dt * 6));
      this.camera.updateProjectionMatrix();
    }

    // Apply ship position & attitude (+ tiny hyperdrive micro-vibration!)
    this.camera.position.copy(p.pos);
    if (p.warpFactor > 0.2) {
      const vib = p.warpFactor * 0.032;
      this.camera.position.x += Math.sin(now * 0.053) * vib;
      this.camera.position.y += Math.cos(now * 0.067) * vib;
    }
    this.camera.quaternion.copy(p.quat);
    this.camera.updateMatrixWorld();

    // Update 3D Warp Streaks
    this._updateWarpStreaks(dt, forwardSpeed, p.warpFactor);

    // Compute smooth cockpit canopy inertial parallax
    const targetPx = Math.max(-18, Math.min(18, -p.angVel.y * 16 - p.vel.dot(right) * 0.35));
    const targetPy = Math.max(-14, Math.min(14, p.angVel.x * 16 + p.vel.dot(up) * 0.35));
    const pk = 1 - Math.exp(-dt * 8);
    p.parallaxX += (targetPx - p.parallaxX) * pk;
    p.parallaxY += (targetPy - p.parallaxY) * pk;

    // Compute live 4-D Spacetime Telemetry from the ship's actual coordinates!
    const shipDesc = this._describeShipPosition(p.pos);
    const era = getCosmicEra(shipDesc.lookbackGyr, shipDesc.z);

    // Physical speed conversion (handles 16-decade log scale cleanly!)
    const sceneSpeed = p.vel.length();
    let speedLabel = 'STATION-KEEP';
    if (sceneSpeed > 0.08) {
      let physLyPerSec = 0;
      if (this.mode === 'log') {
        const dLogPerUnit = LOG_SPAN_DECADES / SCENE_MAX_R;
        physLyPerSec = Math.max(1e-8, shipDesc.comovingLy) * Math.LN10 * dLogPerUnit * sceneSpeed;
      } else if (this.mode === 'web') {
        physLyPerSec = sceneSpeed * WEB_MPC_PER_UNIT * MPC_TO_LY;
      } else {
        physLyPerSec = (sceneSpeed / (CONE_HALF_H * 2)) * this.cosmo.ageGyr * 1e9;
      }
      speedLabel = `${formatDistanceLy(physLyPerSec)}/s`;
    }

    // Galactic heading & pitch of ship nose
    const nose = new THREE.Vector3(0, 0, -1).applyQuaternion(p.quat);
    let headingDeg = Math.atan2(-nose.z, nose.x) * RAD2DEG;
    if (headingDeg < 0) headingDeg += 360;
    const pitchDeg = Math.asin(Math.max(-1, Math.min(1, nose.y))) * RAD2DEG;
    const euler = new THREE.Euler().setFromQuaternion(p.quat, 'YXZ');

    const invQ = p.quat.clone().invert();

    // Ship-local velocity vector (for real Newtonian Flight-Path Vector marker on glass combiner!)
    const localVelVec = p.vel.clone().applyQuaternion(invQ);
    const localVel = [localVelVec.x, localVelVec.y, localVelVec.z];

    // Live solar specular glare direction (makes canopy glass & metallic glare-shield react to Sun!)
    let sunGlare = { x: 0.25, y: 0.22, strength: 0.14 };
    if (this.mode === 'log' && this.bodies?.sunWorldPos) {
      const toSun = this.bodies.sunWorldPos.clone().sub(p.pos);
      const sunDist = toSun.length();
      if (sunDist > 0.01) {
        const sunLocal = toSun.normalize().applyQuaternion(invQ);
        const facing = Math.max(0, -sunLocal.z);
        const proximity = Math.max(0.15, Math.min(1, 36 / Math.max(4, sunDist)));
        sunGlare = {
          x: Math.max(-1, Math.min(1, sunLocal.x)),
          y: Math.max(-1, Math.min(1, -sunLocal.y)),
          strength: Math.min(1, 0.12 + facing * proximity * 0.88),
        };
      }
    }

    // Camera-local vector to locked target (for off-screen steering chevron & heading diamond!)
    let targetDirLocal = null;
    let targetBearingDeg = null;
    let targetRangeScene = null;
    if (this.selectedObject) {
      const tWorld = this.getLive3DPosition(this.selectedObject);
      const delta = tWorld.clone().sub(p.pos);
      const dLen = delta.length();
      targetRangeScene = dLen;
      if (dLen > 0.01) {
        const normWorld = delta.clone().divideScalar(dLen);
        targetBearingDeg = ((Math.atan2(-normWorld.z, normWorld.x) * RAD2DEG) % 360 + 360) % 360;
        const localDir = normWorld.applyQuaternion(invQ);
        targetDirLocal = [localDir.x, localDir.y, localDir.z];
      }
    }

    // 3D Proximity Spatial Scanner blips for Left Cockpit MFD (up to 16 nearest landmarks in ship-local coords!)
    const radarBlips = [];
    const scanRadius = this.mode === 'log' ? (p.pos.length() < 36 ? 34 : 72) : 95;
    for (let i = 0; i < this.enrichedAnchors.length; i++) {
      const a = this.enrichedAnchors[i];
      const pos3 = this.getLive3DPosition(a);
      const delta = pos3.clone().sub(p.pos);
      const d = delta.length();
      const isTarget = a === this.selectedObject;
      if (!isTarget && d > scanRadius) continue;
      const loc = delta.applyQuaternion(invQ);
      // Compress radial distance smoothly so nearby worlds & distant locked targets both sit inside the scanner sphere
      const rNorm = Math.min(0.96, d / Math.max(8, scanRadius));
      const invD = d > 1e-4 ? 1 / d : 0;
      radarBlips.push({
        x: loc.x * invD * rNorm,
        y: loc.y * invD * rNorm,
        z: loc.z * invD * rNorm, // -Z is straight ahead of nose!
        dist: d,
        color: a.color || '#00e5ff',
        isTarget,
        isSolar: a.category === 'SOLAR',
        name: a.name,
      });
    }
    radarBlips.sort((a, b) => (b.isTarget - a.isTarget) || (a.dist - b.dist));
    if (radarBlips.length > 16) radarBlips.length = 16;

    const telemetry = {
      headingDeg,
      pitchDeg,
      rollRad: euler.z,
      rollVelDeg: p.angVel.z * RAD2DEG,
      parallaxX: p.parallaxX,
      parallaxY: p.parallaxY,
      throttleMul: p.throttleMul,
      warpFactor: p.warpFactor,
      autopilot: Boolean(p.autopilot),
      speedNorm: Math.min(1, sceneSpeed / 48),
      speedLabel,
      localVel,
      sunGlare,
      shipLookbackYr: shipDesc.lookbackYr,
      shipComovingLy: shipDesc.comovingLy,
      shipZ: shipDesc.z,
      shipRecessionC: shipDesc.recessionVoverC,
      shipCmbTempK: shipDesc.cmbTempK,
      lookbackFrac: Math.min(1, shipDesc.lookbackGyr / Math.max(1, this.cosmo.ageGyr)),
      eraName: era.shortName,
      targetDirLocal,
      targetBearingDeg,
      targetRangeScene,
      radarBlips,
      canopyMode: p.canopyMode || 'full',
      now,
    };

    p.lastTelemetry = telemetry;
    if (this.canopyEl) updateCanopyParallax(this.canopyEl, telemetry);

    // Throttle external HUD / Timeline sync to ~15 Hz so DOM updates stay buttery smooth at 120 FPS!
    if (now - p.lastTimeSync > 65) {
      p.lastTimeSync = now;
      this.onShipTelemetry?.(telemetry);
    }
  }

  _describeShipPosition(pos) {
    if (this.mode === 'cone') {
      const frac = Math.max(0, Math.min(1, (CONE_HALF_H - pos.y) / (CONE_HALF_H * 2)));
      const lbGyr = frac * this.cosmo.cmbLookbackGyr;
      const z = lbGyr > 0.005 ? this.cosmo.zFromLookbackGyr(lbGyr) : 0;
      return this.cosmo.describePoint({ z: z > 0.002 ? z : null, distLy: lbGyr * 1e9 });
    }
    if (this.mode === 'web') {
      const mpc = pos.length() * WEB_MPC_PER_UNIT;
      const distLy = mpc * MPC_TO_LY;
      return this.cosmo.describePoint({ distLy });
    }
    // 3D Log-Sphere: exact inverse of hybrid Solar + Cosmic radial mapping!
    const r = Math.min(SCENE_MAX_R, pos.length());
    if (r <= SOLAR_BOUNDARY_R) {
      const earthAnchor = this.enrichedAnchors.find((a) => a.id === 'earth');
      if (earthAnchor) {
        const dEarth = pos.distanceTo(new THREE.Vector3(...earthAnchor.posLog));
        if (dEarth < MOON_ORBIT_SCENE_R * 1.45) {
          // Earth–Moon local zone: map tightly so hovering at Earth reads NOW and at Moon reads ~1.3s!
          const distLy = (dEarth / MOON_ORBIT_SCENE_R) * 4.063e-8;
          return this.cosmo.describePoint({ distLy });
        }
        // Interplanetary zone: true radial heliocentric/geocentric scale
        const distLy = logRadiusToLy(Math.min(SOLAR_BOUNDARY_R, dEarth));
        return this.cosmo.describePoint({ distLy });
      }
    }
    const distLy = logRadiusToLy(r);
    return this.cosmo.describePoint({ distLy });
  }

  // --------------------------------------------------------------------------
  // CAMERA NAVIGATION, FLY-TO & PINGS
  // --------------------------------------------------------------------------
  flyToObject(obj) {
    if (!obj) return;
    if (this.pilot.active) {
      this.warpToObject(obj);
      return;
    }
    this.selectedObject = obj;
    this.autoRotate = false;

    if (this.mode === 'sky') {
      const { lonRad, latRad } = this._getSkyLonLat(obj.ra, obj.dec);
      const [nx, ny] = mollweideProject(lonRad, latRad);
      this.sky2D.zoom = Math.max(1.8, this.sky2D.zoom);
      this.sky2D.panX = -nx * this.width * 0.44 * this.sky2D.zoom;
      this.sky2D.panY = ny * this.height * 0.44 * this.sky2D.zoom;
      this.triggerPing(obj);
      return;
    }

    const pos = this.getLive3DPosition(obj);
    const closeUp = this.bodies?.getCloseUpDistance(obj.id);
    if (this.mode === 'log') {
      if (closeUp !== null && closeUp !== undefined) {
        // Heroic close-up orbit around real 3D NASA planet/Moon or Hubble/JWST/EHT observatory plate!
        this.camTarget.target.copy(pos);
        // Aim from sunlit side for Solar System worlds!
        const sunObj = this.enrichedAnchors.find((a) => a.id === 'sun');
        const sunPos = sunObj ? this.getLive3DPosition(sunObj) : new THREE.Vector3(17, 0, 0);
        const toSun = sunPos.clone().sub(pos);
        if (obj.id !== 'sun' && toSun.lengthSq() > 0.01 && SOLAR_BODY_SPECS[obj.id]) {
          this.camTarget.yaw = Math.atan2(toSun.x, toSun.z) + 0.58;
          this.camTarget.pitch = 0.24;
        } else {
          this.camTarget.yaw = Math.atan2(pos.x, pos.z) + 0.42;
          this.camTarget.pitch = 0.24;
        }
        this.camTarget.radius = closeUp;
      } else {
        const r = pos.length();
        // Frame non-globe distant landmark cleanly
        this.camTarget.target.copy(pos.clone().multiplyScalar(0.45));
        this.camTarget.yaw = Math.atan2(pos.x, pos.z) + 0.35;
        this.camTarget.pitch = Math.max(-1.1, Math.min(1.1, Math.asin(Math.max(-1, Math.min(1, pos.y / Math.max(1, r)))) + 0.22));
        this.camTarget.radius = Math.max(8, Math.min(220, r * 1.15 + 14));
      }
    } else if (this.mode === 'cone') {
      this.camTarget.target.set(0, pos.y * 0.65, 0);
      this.camTarget.yaw = Math.atan2(pos.x, pos.z) + 0.45;
      this.camTarget.pitch = 0.26;
      this.camTarget.radius = Math.max(58, Math.min(175, Math.hypot(pos.x, pos.z) * 2.1 + 52));
    } else if (this.mode === 'web') {
      this.camTarget.target.copy(pos);
      this.camTarget.radius = closeUp ? Math.max(8, closeUp * 1.35) : Math.max(18, Math.min(160, pos.length() * 0.8 + 26));
    }

    this.markActivity();
    this.triggerPing(obj);
  }

  flyToBookmark(bm) {
    if (!bm) return;
    if (this.pilot.active) {
      if (bm.targetId) {
        const tgt = this.enrichedAnchors.find((a) => a.id === bm.targetId);
        if (tgt) { this.warpToObject(tgt); return; }
      }
      const r = Math.max(6, Math.min(98, lyToLogRadius(bm.distLy || bm.lookbackYr)));
      this.pilot.pos.set(0, r * 0.25, r * 0.96);
      this.pilot.vel.set(0, 0, 0);
      return;
    }
    if (this.mode === 'sky') {
      this.sky2D.zoom = 1.0;
      this.sky2D.panX = 0;
      this.sky2D.panY = 0;
      return;
    }
    if (this.mode === 'log') {
      this.camTarget.target.set(0, 0, 0);
      this.camTarget.radius = bm.camRadius || 165;
      if (bm.id === 'solar-system') {
        // Aim from an oblique vantage above the real Ecliptic North Pole so the whole
        // tilted heliocentric planetary system + Keplerian ellipses spread cleanly across view!
        const eclNorth = eqVecToThreeDir(0, -Math.sin(23.439 * DEG2RAD), Math.cos(23.439 * DEG2RAD), this.coordFrame);
        const vN = new THREE.Vector3(eclNorth[0], eclNorth[1], eclNorth[2]).normalize();
        const yawN = Math.atan2(vN.x, vN.z);
        const pitchN = Math.asin(Math.max(-0.95, Math.min(0.95, vN.y)));
        this.camTarget.yaw = yawN + 0.38;
        this.camTarget.pitch = Math.max(-1.25, Math.min(1.25, pitchN + 0.22));
      } else {
        this.camTarget.pitch = bm.pitch ?? 0.36;
      }
    } else if (this.mode === 'cone') {
      const age = Math.max(1, this.cosmo.ageGyr);
      const y = CONE_HALF_H * (1 - 2 * Math.min(1, (bm.lookbackYr / 1e9) / age));
      this.camTarget.target.set(0, y * 0.5, 0);
      this.camTarget.radius = bm.lookbackYr > 13.7e9 ? 165 : 122;
      this.camTarget.pitch = 0.24;
    } else if (this.mode === 'web') {
      this.camTarget.target.set(0, 0, 0);
      this.camTarget.radius = Math.max(25, Math.min(185, bm.camRadius || 115));
    }
  }

  resetView() {
    this.camTarget.target.set(0, 0, 0);
    if (this.mode === 'cone') {
      this.camTarget.yaw = 0.55;
      this.camTarget.pitch = 0.24;
      this.camTarget.radius = 158;
    } else if (this.mode === 'web') {
      this.camTarget.yaw = 0.6;
      this.camTarget.pitch = 0.38;
      this.camTarget.radius = 128;
    } else {
      this.camTarget.yaw = 0.65;
      this.camTarget.pitch = 0.34;
      this.camTarget.radius = 236;
    }
    this.sky2D.zoom = 1.0;
    this.sky2D.panX = 0;
    this.sky2D.panY = 0;
  }

  zoomBy(factor) {
    this.markActivity();
    if (this.mode === 'sky') {
      this.sky2D.zoom = Math.max(0.85, Math.min(14, this.sky2D.zoom / factor));
      return;
    }
    this.camTarget.radius = Math.max(0.55, Math.min(340, this.camTarget.radius * factor));
  }

  triggerPing(obj) {
    if (!obj) return;
    this.pings.push({ obj, startTime: performance.now() });
    if (this.pings.length > 6) this.pings.shift();
  }

  // --------------------------------------------------------------------------
  // POINTER & WHEEL INTERACTION + SCREEN-SPACE PICKING
  // --------------------------------------------------------------------------
  _bindInteractions() {
    let dragging = false;
    let panning = false;
    let moved = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;

    const el = this.stageEl;

    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, .feed-switchboard, .timeline-dock, .spectra-drawer, .map-hud-tr, .map-hud-tl, .cockpit-bar')) return;
      this.markActivity();
      dragging = true;
      panning = e.button === 2 || e.shiftKey;
      moved = false;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
      this.autoRotate = false;
      el.setPointerCapture?.(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      // Pointer-Lock FPS steering in Pilot Mode!
      if (this.pilot.active && document.pointerLockElement === el) {
        this.cancelAutopilot();
        this.pilot.angVel.y -= (e.movementX || 0) * 0.011;
        this.pilot.angVel.x -= (e.movementY || 0) * 0.011;
        return;
      }

      if (dragging) {
        this.markActivity();
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 4) moved = true;

        if (this.pilot.active) {
          this.cancelAutopilot();
          this.pilot.angVel.y -= dx * 0.014;
          this.pilot.angVel.x -= dy * 0.014;
        } else if (this.mode === 'sky') {
          this.sky2D.panX += dx;
          this.sky2D.panY += dy;
        } else if (panning) {
          const panScale = this.cam.radius * 0.0014;
          const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
          const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
          this.camTarget.target.addScaledVector(right, -dx * panScale);
          this.camTarget.target.addScaledVector(up, dy * panScale);
        } else {
          this.camTarget.yaw -= dx * 0.0055;
          this.camTarget.pitch = Math.max(-1.46, Math.min(1.46, this.camTarget.pitch + dy * 0.0055));
        }
        return;
      }

      // Hover hit-testing & sky coordinate cursor readout
      this._updateHoverAndCursor(sx, sy);
    });

    el.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      try { el.releasePointerCapture?.(e.pointerId); } catch {}
      if (!moved) {
        const rect = el.getBoundingClientRect();
        this._handleClick(e.clientX - rect.left, e.clientY - rect.top);
      }
    });

    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('wheel', (e) => {
      if (e.target.closest('.feed-switchboard, .spectra-drawer, .timeline-dock, .cockpit-bar')) return;
      e.preventDefault();
      this.markActivity();
      if (this.pilot.active) {
        const step = e.deltaY < 0 ? 1.18 : 0.85;
        this.pilot.throttleMul = Math.max(0.2, Math.min(12.0, this.pilot.throttleMul * step));
        return;
      }
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      this.zoomBy(factor);
    }, { passive: false });

    // 6-DOF Starship keyboard state listeners
    window.addEventListener('keydown', (e) => {
      if (!this.pilot.active || e.target.matches('input, textarea')) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyC', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.pilot.keys.add(e.code);
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      this.pilot.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.pilot.keys.clear();
    });
    document.addEventListener('pointerlockchange', () => {
      this.pilot.pointerLocked = document.pointerLockElement === el;
    });
  }

  _updateHoverAndCursor(sx, sy) {
    // Emit live sky coordinates under pointer
    if (this.mode === 'sky') {
      const sky = this._screenToSky2D(sx, sy);
      if (sky) this.onCursorSky?.(sky);
    } else {
      // Cast ray onto celestial unit direction
      const ndc = new THREE.Vector2((sx / this.width) * 2 - 1, -(sy / this.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, this.camera);
      const d = ray.ray.direction;
      // Convert Three.js Galactic (+X=l0, +Y=NGP, +Z=-l90) -> l, b -> RA, Dec
      let l = Math.atan2(-d.z, d.x) * RAD2DEG;
      if (l < 0) l += 360;
      const b = Math.asin(Math.max(-1, Math.min(1, d.y))) * RAD2DEG;
      const eq = galacticToEq(l, b);
      this.onCursorSky?.({ ra: eq.ra, dec: eq.dec, l, b });
    }

    const hit = this._findHits(sx, sy, 16)[0] || null;
    if (hit !== this.hoveredObject) {
      this.hoveredObject = hit;
      this.stageEl.style.cursor = hit ? 'pointer' : 'grab';
      this.onHoverObject?.(hit, sx, sy);
    } else if (hit) {
      this.onHoverObject?.(hit, sx, sy);
    }
  }

  _handleClick(sx, sy) {
    const hits = this._findHits(sx, sy, 18);
    if (!hits.length) return;
    if (Math.hypot(sx - this.lastHitPos.x, sy - this.lastHitPos.y) < 10 && hits.length > 1) {
      this.lastHitIndex = (this.lastHitIndex + 1) % hits.length;
    } else {
      this.lastHitIndex = 0;
    }
    this.lastHitPos = { x: sx, y: sy };
    const picked = hits[this.lastHitIndex];
    this.selectedObject = picked;
    this.triggerPing(picked);
    this.onSelectObject?.(picked);
  }

  _findHits(sx, sy, radiusPx) {
    const matches = [];
    for (const pt of this.pickablePoints) {
      const dx = pt.sx - sx;
      const dy = pt.sy - sy;
      const d2 = dx * dx + dy * dy;
      const effR = Math.max(radiusPx, pt.hitRadius || 0);
      if (d2 <= effR * effR) {
        matches.push({ obj: pt.obj, d2: d2 - (pt.obj.featured ? 18 : 0) });
      }
    }
    matches.sort((a, b) => a.d2 - b.d2);
    return matches.map((m) => m.obj);
  }

  // --------------------------------------------------------------------------
  // RESIZE & ANIMATION LOOP
  // --------------------------------------------------------------------------
  resize() {
    const rect = this.stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.width = Math.max(100, Math.round(rect.width));
    this.height = Math.max(100, Math.round(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.glDpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer.setPixelRatio(this.glDpr);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.hudCanvas.width = Math.round(this.width * this.dpr);
    this.hudCanvas.height = Math.round(this.height * this.dpr);
    this.hudCanvas.style.width = `${this.width}px`;
    this.hudCanvas.style.height = `${this.height}px`;
    this.sharedUniforms.uPixelRatio.value = this.glDpr;
    this._sky2DDirty = true;
  }

  markActivity() {
    this.lastInteractTime = performance.now();
    this._sky2DDirty = true;
  }

  setPaused(flag) {
    const next = Boolean(flag);
    if (next === this.paused) return;
    this.paused = next;
    if (this.paused) {
      if (this._rafId !== null) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    } else {
      this.lastFrameTime = performance.now();
      this.lastRenderTime = 0;
      this.fpsFrames = 0;
      this.fpsLastCheck = this.lastFrameTime;
      this._sky2DDirty = true;
      this._startLoop();
    }
  }

  _applyCamera() {
    const cp = Math.cos(this.cam.pitch);
    const sp = Math.sin(this.cam.pitch);
    const x = this.cam.target.x + this.cam.radius * cp * Math.sin(this.cam.yaw);
    const y = this.cam.target.y + this.cam.radius * sp;
    const z = this.cam.target.z + this.cam.radius * cp * Math.cos(this.cam.yaw);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.cam.target);
    this.camera.updateMatrixWorld();
  }

  _startLoop() {
    if (this._rafId !== null || this.paused) return;
    const tick = (now) => {
      if (this.paused) {
        this._rafId = null;
        return;
      }
      this._rafId = requestAnimationFrame(tick);

      // Adaptive GPU frame pacing (zero visual degradation, massive ProMotion/multi-window savings!)
      const hasFocus = document.hasFocus();
      const recentActivity = (now - this.lastInteractTime) < 1500;
      const isAnimating =
        this.pilot.active ||
        this.pings.length > 0 ||
        recentActivity ||
        Math.abs(this.targetMorph.log - this.morphWeights.log) > 0.002 ||
        Math.abs(this.targetMorph.coneCom - this.morphWeights.coneCom) > 0.002 ||
        Math.abs(this.targetMorph.coneProp - this.morphWeights.coneProp) > 0.002 ||
        Math.abs(this.targetMorph.web - this.morphWeights.web) > 0.002 ||
        Math.abs(this.camTarget.yaw - this.cam.yaw) > 0.001 ||
        Math.abs(this.camTarget.pitch - this.cam.pitch) > 0.001 ||
        Math.abs(this.camTarget.radius - this.cam.radius) > 0.05;

      // Sky 2D is static unless panning/zooming/pinging/scrubbing -> ~0% GPU when idle!
      if (this.mode === 'sky' && !this._sky2DDirty && this.pings.length === 0) {
        return;
      }

      const nearPlanets = this.mode === 'log' && this.camera.position.length() < 48;
      let minFrameMs = 15.8; // Crisp 60 FPS cap when active/focused (avoids burning 120 FPS on ProMotion)
      if (!hasFocus && !recentActivity) {
        minFrameMs = 83; // ~12 FPS when unfocused behind another window or on second monitor
      } else if (!isAnimating && !this.autoRotate && !nearPlanets) {
        minFrameMs = 48; // ~20 FPS for gentle resting reticle pulse
      } else if (!isAnimating && (this.autoRotate || nearPlanets)) {
        minFrameMs = 24; // ~40 FPS silky slow orbital drift or close-up spinning planet globes
      }

      if (this.lastRenderTime > 0 && (now - this.lastRenderTime) < minFrameMs) {
        return;
      }

      const dt = Math.min(0.08, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.lastRenderTime = now;
      this.sharedUniforms.uTime.value = (now - this.startTime) / 1000;

      // FPS counter
      this.fpsFrames++;
      if (now - this.fpsLastCheck >= 650) {
        const fps = Math.round((this.fpsFrames * 1000) / (now - this.fpsLastCheck));
        this.onFps?.(fps);
        this.fpsFrames = 0;
        this.fpsLastCheck = now;
      }

      if (this.mode !== 'sky') {
        if (this.pilot.active) {
          this._updatePilotFlight(dt, now);
        } else {
          // Gentle observatory auto-orbit
          if (this.autoRotate) {
            this.camTarget.yaw += dt * 0.085;
          }

          // Smooth camera damping
          const k = 1 - Math.exp(-dt * 7.2);
          this.cam.yaw += (this.camTarget.yaw - this.cam.yaw) * k;
          this.cam.pitch += (this.camTarget.pitch - this.cam.pitch) * k;
          this.cam.radius += (this.camTarget.radius - this.cam.radius) * k;
          this.cam.target.lerp(this.camTarget.target, k);
          this._applyCamera();
        }

        // Smooth GPU morph weights
        const mk = 1 - Math.exp(-dt * 5.8);
        this.morphWeights.log += (this.targetMorph.log - this.morphWeights.log) * mk;
        this.morphWeights.coneCom += (this.targetMorph.coneCom - this.morphWeights.coneCom) * mk;
        this.morphWeights.coneProp += (this.targetMorph.coneProp - this.morphWeights.coneProp) * mk;
        this.morphWeights.web += (this.targetMorph.web - this.morphWeights.web) * mk;

        this.sharedUniforms.uWLog.value = this.morphWeights.log;
        this.sharedUniforms.uWConeCom.value = this.morphWeights.coneCom;
        this.sharedUniforms.uWConeProp.value = this.morphWeights.coneProp;
        this.sharedUniforms.uWWeb.value = this.morphWeights.web;

        // Keep CMB depth fade & 3D NASA planets + observatory DSO plates synced every frame!
        if (this.cmbMaterial?.uniforms?.uCamDist) {
          this.cmbMaterial.uniforms.uCamDist.value = this.camera.position.length();
        }
        this.bodies?.update(dt, this.camera, {
          mode: this.mode,
          layers: this.layers,
          selectedId: this.selectedObject?.id || null,
          isInSliceFn: (yr) => this._isInActiveTimeSlice(yr),
        });

        this.renderer.render(this.scene, this.camera);
        this._render3DHudOverlay(now);
      } else {
        this._sky2DDirty = false;
        this._renderSky2DMollweide(now);
      }
    };
    this._rafId = requestAnimationFrame(tick);
  }

  // --------------------------------------------------------------------------
  // HIDPI CANVAS2D TACTICAL HUD OVERLAY FOR 3D MODES
  // --------------------------------------------------------------------------
  _project3DToScreen(vec3) {
    const v = vec3.clone().project(this.camera);
    if (v.z > 1.0 || v.z < -1.0) return null;
    const sx = (v.x * 0.5 + 0.5) * this.width;
    const sy = (-v.y * 0.5 + 0.5) * this.height;
    if (sx < -60 || sx > this.width + 60 || sy < -60 || sy > this.height + 60) return null;
    return { sx, sy, depth: v.z };
  }

  _isAnchorLayerEnabled(a) {
    if (a.category === 'JWST') return this.layers.jwst;
    if (a.category === 'MULTIMESSENGER') return this.layers.multimessenger;
    if (a.category === 'CMB') return this.layers.cmb;
    if (a.category === 'QUASAR') return this.layers.quasars;
    if (a.category === 'GALAXY' || a.category === 'WEB') return this.layers.galaxies;
    if (a.category === 'DSO') return this.layers.dso;
    if (a.category === 'STAR') return this.layers.stars;
    return true;
  }

  _isInActiveTimeSlice(lookbackYr) {
    if (this.sliceMode === 'full') return true;
    if (this.sliceMode === 'cumulative') return lookbackYr <= this.activeLookbackYr * 1.06 + 1;
    // Shell mode
    const activeGyr = this.activeLookbackYr / 1e9;
    if (activeGyr > 0.5) {
      return Math.abs(lookbackYr / 1e9 - activeGyr) <= Math.max(0.9, activeGyr * 0.22);
    }
    const dLog = Math.abs(Math.log10(Math.max(1e-5, lookbackYr)) - Math.log10(Math.max(1e-5, this.activeLookbackYr)));
    return dLog <= 0.85;
  }

  _render3DHudOverlay(now) {
    const ctx = this.hudCtx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this.pickablePoints = [];

    const theme = this.themeColors || getThemeColors();
    const occupied = []; // Collision avoidance bounding boxes for crisp non-overlapping labels!

    const tryPlaceLabel = (x, y, w, h) => {
      // Keep labels cleanly inside stage safe-zone (avoid top HUD, right controls, bottom timeline & DATA LAYERS tray)
      if (x < 10 || x + w > this.width - 44 || y < 52 || y + h > this.height - 72) return false;
      const trayEl = document.getElementById('layerSwitchboard');
      if (trayEl && !trayEl.classList.contains('collapsed')) {
        if (x < 424 && y + h > this.height - 178) return false;
      }
      for (const box of occupied) {
        if (x < box.x + box.w && x + w > box.x && y < box.y + box.h && y + h > box.y) return false;
      }
      occupied.push({ x, y, w, h });
      return true;
    };

    // 1. Mode-specific spatial / temporal axis annotations
    if (this.mode === 'log' && this.layers.shells) {
      this._drawLogShellLabels(ctx, theme);
    } else if (this.mode === 'cone') {
      this._drawConeAxisLabels(ctx, theme);
    } else if (this.mode === 'web') {
      this._drawWebScaleLabels(ctx, theme);
    }

    // Milky Way VLBA spiral arm labels ONLY at Galactic scale (never cluttering close-up Solar System planets!)
    const camPos = this.camera.position;
    const camOriginR = camPos.length();
    if (this.mode === 'log' && this.layers.dso && this.layers.labels && camOriginR > 36 && camOriginR < 120 && this.mwArmLabels?.length) {
      ctx.save();
      ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
      ctx.globalAlpha = Math.min(0.75, (120 - camOriginR) / 55, (camOriginR - 36) / 22);
      for (const arm of this.mwArmLabels) {
        const sc = this._project3DToScreen(arm.pos);
        if (!sc) continue;
        ctx.fillStyle = arm.color;
        ctx.fillText(`✦ ${arm.label}`, sc.sx + 4, sc.sy);
      }
      ctx.restore();
    }

    // 2. Project & render Anchor markers + clean scale-aware labels (so outer space breathes!)
    const projectedAnchors = [];
    for (const a of this.enrichedAnchors) {
      if (!this._isAnchorLayerEnabled(a)) continue;
      const pos3 = this.getLive3DPosition(a);
      const sc = this._project3DToScreen(pos3);
      if (!sc) continue;
      const distToCam = camPos.distanceTo(pos3);
      const inSlice = this._isInActiveTimeSlice(a.desc.lookbackYr);
      // Scale relevance score: favor landmarks matching the camera's active cosmic depth!
      let scaleRelevance = 0;
      if (this.mode === 'log') {
        const objR = pos3.length();
        if (camOriginR < 68) {
          scaleRelevance = a.category === 'SOLAR' ? -320 : 420;
        } else if (camOriginR < 110) {
          scaleRelevance = (a.category === 'STAR' || a.category === 'DSO') ? -80 : a.category === 'SOLAR' ? 90 : 0;
        } else {
          scaleRelevance = (a.category === 'GALAXY' || a.category === 'WEB' || a.category === 'QUASAR' || a.category === 'JWST' || a.category === 'CMB')
            ? -80
            : a.category === 'SOLAR' ? 140 : 20;
        }
        scaleRelevance += Math.abs(objR - Math.min(100, camOriginR * 0.65)) * 0.5;
      }
      // Apparent on-screen radius for 3D NASA planetary globes so labels, reticles & click hitboxes frame the limb cleanly!
      let screenR = 0;
      const bodySpec = this.mode === 'log' ? SOLAR_BODY_SPECS[a.id] : null;
      if (bodySpec) {
        const distScale = camOriginR < 62 ? 1.0 : Math.max(0.18, Math.min(1.0, 62 / camOriginR));
        const boost = a === this.selectedObject ? 1.16 : 1.0;
        const worldR = bodySpec.radius * distScale * boost;
        const focalPx = this.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)));
        screenR = Math.min(115, (worldR * focalPx) / Math.max(0.35, distToCam));
      }
      projectedAnchors.push({ a, sc, distToCam, inSlice, scaleRelevance, screenR });
      this.pickablePoints.push({ sx: sc.sx, sy: sc.sy, obj: a, hitRadius: Math.max(18, screenR) });
    }

    // Priority sort: selected -> hovered -> scale-relevant featured -> closer to camera
    projectedAnchors.sort((p1, p2) => {
      if (p1.a === this.selectedObject) return -1;
      if (p2.a === this.selectedObject) return 1;
      if (p1.a === this.hoveredObject) return -1;
      if (p2.a === this.hoveredObject) return 1;
      const s1 = p1.scaleRelevance - (p1.a.featured ? 45 : 0) + p1.distToCam * 0.25;
      const s2 = p2.scaleRelevance - (p2.a.featured ? 45 : 0) + p2.distToCam * 0.25;
      return s1 - s2;
    });

    ctx.font = '600 9.5px "SF Mono", "JetBrains Mono", Menlo, monospace';
    let placedLabels = 0;
    const maxLabels = this.pilot.active ? 8 : 14;

    // Track large foreground planetary disks so distant background labels never stamp over the planet's face!
    const foregroundDisks = projectedAnchors
      .filter((p) => p.screenR > 32)
      .map((p) => ({ sx: p.sc.sx, sy: p.sc.sy, r: p.screenR * 1.15, dist: p.distToCam }));

    for (const { a, sc, distToCam, inSlice, screenR } of projectedAnchors) {
      const isSel = a === this.selectedObject;
      const isHov = a === this.hoveredObject;
      const has3DGlobe = this.mode === 'log' && Boolean(SOLAR_BODY_SPECS[a.id]);
      const alpha = isSel || isHov ? 1.0 : inSlice ? 0.84 : 0.14;

      // Skip background labels visually occluded behind a close-up foreground planet globe!
      if (!isSel && !isHov && foregroundDisks.some((d) => distToCam > d.dist + 1.5 && Math.hypot(sc.sx - d.sx, sc.sy - d.sy) < d.r)) {
        continue;
      }

      // Crisp category glyph (skip clutter rings on realistic 3D NASA planets unless hovered/selected!)
      ctx.save();
      ctx.globalAlpha = alpha;
      const col = a.color || theme.accent;
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = isSel ? 1.4 : 0.9;

      if (!has3DGlobe && (a.category === 'JWST' || a.category === 'MULTIMESSENGER')) {
        const r = isSel ? 6.0 : 3.8;
        ctx.beginPath();
        ctx.moveTo(sc.sx, sc.sy - r);
        ctx.lineTo(sc.sx + r, sc.sy);
        ctx.lineTo(sc.sx, sc.sy + r);
        ctx.lineTo(sc.sx - r, sc.sy);
        ctx.closePath();
        ctx.stroke();
      } else if (!has3DGlobe && (a.category === 'QUASAR' || a.category === 'CMB')) {
        const r = isSel ? 6.0 : 3.6;
        ctx.beginPath();
        ctx.arc(sc.sx, sc.sy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Keep floating landmark labels clear of the physical lower cockpit flight deck in Full Cockpit mode!
      if (this.pilot.active && this.pilot.canopyMode === 'full' && !isSel && sc.sy > this.height - 178) {
        continue;
      }

      // When zoomed inside the Solar System orrery, suppress distant extragalactic clutter labels over the orbits!
      if (this.mode === 'log' && camOriginR < 68 && !isSel && !isHov && a.category !== 'SOLAR' && a.category !== 'STAR') {
        continue;
      }

      const wantLabel = isSel || isHov || (this.layers.labels && inSlice && placedLabels < maxLabels);
      if (wantLabel) {
        const label = a.name.toUpperCase();
        const sub = a.desc.z >= 0.05 ? `z=${formatRedshift(a.desc.z)}` : formatLookbackYr(a.desc.lookbackYr);
        const text = `${label} ${sub}`;
        const tw = ctx.measureText(text).width + 8;
        let lx;
        let ly;
        if (this.pilot.active && has3DGlobe && screenR > 38) {
          // In Pilot Mode close-up, tuck planet title cleanly above the top limb so it never touches cockpit HUD arcs!
          lx = sc.sx - tw * 0.5;
          ly = Math.max(58, sc.sy - Math.min(108, screenR * 0.85) - 10);
        } else {
          const offsetPx = has3DGlobe && screenR > 10 ? Math.min(126, screenR + 14) : 9;
          lx = sc.sx + offsetPx;
          ly = sc.sy - 5;
        }
        if (isSel || isHov || tryPlaceLabel(lx, ly - 9, tw, 16)) {
          if (isSel || isHov) occupied.push({ x: lx, y: ly - 9, w: tw, h: 16 });
          else placedLabels++;

          // Clean floating space typography: dark backing pill ONLY for selected/hovered; whisper-light shadow for others!
          if (isSel || isHov) {
            ctx.fillStyle = 'rgba(2, 8, 18, 0.86)';
            ctx.fillRect(lx - 3, ly - 8, tw, 13);
          }
          ctx.fillStyle = isSel ? '#ffffff' : col;
          ctx.fillText(label, lx, ly + 1);
          ctx.fillStyle = theme.textDim;
          ctx.fillText(` ${sub}`, lx + ctx.measureText(label).width, ly + 1);
        }
      }
      ctx.restore();
    }

    // 3. Draw tactical target-lock reticle & active locator pings
    let selectedScreen = null;
    if (this.selectedObject) {
      const pos3 = this.getLive3DPosition(this.selectedObject);
      const sc = this._project3DToScreen(pos3);
      selectedScreen = sc;
      if (sc) {
        let reticleR = 13;
        if (this.mode === 'log' && SOLAR_BODY_SPECS[this.selectedObject.id]) {
          const spec = SOLAR_BODY_SPECS[this.selectedObject.id];
          const distScale = camOriginR < 62 ? 1.0 : Math.max(0.18, Math.min(1.0, 62 / camOriginR));
          const worldR = spec.radius * distScale * 1.16 * (spec.ringOuter ? 1.42 : 1.12);
          const focalPx = this.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)));
          const apparentR = (worldR * focalPx) / Math.max(0.35, camPos.distanceTo(pos3));
          reticleR = Math.max(15, Math.min(118, apparentR));
        }
        this._drawTargetReticle(ctx, sc.sx, sc.sy, theme, now, reticleR);
      }
    }

    this._drawActivePings(ctx, theme, now, (obj) => this._project3DToScreen(this.getLive3DPosition(obj)));

    // 4. Holographic 6-DOF Starship Pilot Avionics Overlay + Diegetic Cockpit MFDs
    if (this.pilot.active && this.pilot.lastTelemetry) {
      if (this.pilot.canopyMode !== 'off') {
        drawPilotAvionics(ctx, this.width, this.height, this.pilot.lastTelemetry, selectedScreen, this.selectedObject, now);
      }
      if (this.pilot.canopyMode === 'full') {
        drawCockpitMfds(this.leftMfdCanvas, this.rightMfdCanvas, this.pilot.lastTelemetry, this.selectedObject, this.cosmo, now);
      }
    }
  }

  _drawLogShellLabels(ctx, theme) {
    const shells = [
      { ly: 1, txt: '1 ly · OORT' },
      { ly: 1e3, txt: '1 kly · ORION' },
      { ly: 1e5, txt: '100 kly · MILKY WAY' },
      { ly: 1e7, txt: '10 Mly · LOCAL GROUP' },
      { ly: 5e8, txt: '500 Mly · LANIAKEA' },
      { ly: 1e10, txt: '10 Gly · COSMIC NOON' },
      { ly: 4.57e10, txt: '45.7 Gly · PLANCK CMB (z=1090)' },
    ];
    ctx.save();
    ctx.font = '500 9px "SF Mono", "JetBrains Mono", Menlo, monospace';
    ctx.fillStyle = theme.textDim;
    for (const s of shells) {
      const r = lyToLogRadius(s.ly);
      const sc = this._project3DToScreen(new THREE.Vector3(r, 0, 0));
      if (!sc) continue;
      ctx.globalAlpha = 0.68;
      ctx.fillText(s.txt, sc.sx + 5, sc.sy + 3);
    }
    ctx.restore();
  }

  _drawConeAxisLabels(ctx, theme) {
    const age = Math.max(1, this.cosmo.ageGyr);
    const marks = [
      { f: 0.0, txt: `NOW (t=${age.toFixed(2)} Gyr · EARTH)`, col: theme.ok },
      { f: 2 / age, txt: '2 Gyr AGO (z≈0.16)', col: theme.textDim },
      { f: 5 / age, txt: '5 Gyr AGO · PRE-SOLAR', col: theme.textDim },
      { f: 10.2 / age, txt: '10.2 Gyr AGO · COSMIC NOON (z≈2.0)', col: theme.warn },
      { f: 13.0 / age, txt: '13.0 Gyr AGO · REIONIZATION (z≈7.5)', col: theme.secondary },
      { f: 0.998, txt: `BIG BANG / CMB (z=1090 · ${this.coneMetric === 'proper' ? '42 Mly EMIT' : this.cosmo.cmbComovingGly.toFixed(1) + ' Gly NOW'})`, col: theme.crit },
    ];

    ctx.save();
    ctx.font = '600 9.5px "SF Mono", "JetBrains Mono", Menlo, monospace';
    const peakProperGly = Math.max(1.0, (this.cosmo.angularDiameterMpc(1.6) * MPC_TO_LY) / 1e9);
    const maxComGly = Math.max(1, this.cosmo.particleHorizonGly);

    for (const m of marks) {
      if (m.f > 1) continue;
      const tlGyr = m.f * age * 0.999;
      const y = CONE_HALF_H * (1 - 2 * m.f);
      const z = this.cosmo.zFromLookbackGyr(tlGyr);
      const d = this.cosmo.describePoint({ z });
      const r = m.f === 0
        ? 2
        : this.coneMetric === 'proper'
          ? Math.min(1.18, d.properEmitGly / peakProperGly) * CONE_MAX_PROP_R + 3
          : (d.comovingGly / maxComGly) * CONE_MAX_COM_R + 3;
      const sc = this._project3DToScreen(new THREE.Vector3(r, y, 0));
      if (!sc) continue;
      ctx.fillStyle = m.col;
      ctx.globalAlpha = 0.88;
      ctx.fillText(m.txt, sc.sx + 6, sc.sy + 3);
    }

    // Label the Hubble Sphere dashed contour!
    const scHubble = this._project3DToScreen(
      new THREE.Vector3(
        this.coneMetric === 'proper' ? CONE_MAX_PROP_R + 4 : CONE_MAX_COM_R * 0.44,
        -18,
        0
      )
    );
    if (scHubble) {
      ctx.fillStyle = theme.warn;
      ctx.globalAlpha = 0.9;
      ctx.fillText(`HUBBLE SPHERE (v = c · z≈${this.cosmo.hubbleSphereZ.toFixed(2)})`, scHubble.sx + 4, scHubble.sy);
    }
    ctx.restore();
  }

  _drawWebScaleLabels(ctx, theme) {
    ctx.save();
    ctx.font = '500 9.5px "SF Mono", "JetBrains Mono", Menlo, monospace';
    ctx.fillStyle = theme.textDim;
    for (const mpc of [100, 200, 350, 500]) {
      const r = mpc / WEB_MPC_PER_UNIT;
      const sc = this._project3DToScreen(new THREE.Vector3(r, 0, 0));
      if (!sc) continue;
      ctx.globalAlpha = 0.72;
      ctx.fillText(`${mpc} Mpc (${Math.round(mpc * 3.26)} Mly)`, sc.sx + 5, sc.sy + 3);
    }
    ctx.restore();
  }

  _drawTargetReticle(ctx, sx, sy, theme, now, baseRadius = 13) {
    const pulse = 1 + (baseRadius > 32 ? 0.04 : 0.14) * Math.sin(now * 0.006);
    const r = baseRadius * pulse;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = baseRadius > 36 ? 1.15 : 1.4;
    ctx.globalAlpha = baseRadius > 36 ? 0.62 : 0.95;

    // 4 tactical corner brackets framing the silhouette cleanly
    const b = Math.min(14, Math.max(5, baseRadius * 0.22));
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(dx * r, dy * (r - b));
      ctx.lineTo(dx * r, dy * r);
      ctx.lineTo(dx * (r - b), dy * r);
      ctx.stroke();
    }

    // Rotating subtle outer ring (omitted on huge close-up planetary frames so planet shines unobstructed!)
    if (baseRadius <= 42) {
      ctx.rotate(now * 0.0012);
      ctx.setLineDash([4, 5]);
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawActivePings(ctx, theme, now, projectFn) {
    this.pings = this.pings.filter((p) => now - p.startTime < 1400);
    for (const p of this.pings) {
      const sc = projectFn(p.obj);
      if (!sc) continue;
      const u = (now - p.startTime) / 1400;
      const rad = 6 + u * 54;
      ctx.save();
      ctx.strokeStyle = p.obj.color || theme.accent;
      ctx.lineWidth = 1.6 * (1 - u);
      ctx.globalAlpha = (1 - u) * 0.85;
      ctx.beginPath();
      ctx.arc(sc.sx, sc.sy, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --------------------------------------------------------------------------
  // MODE 4: ALL-SKY 2D ASTRONOMICAL MOLLWEIDE PROJECTION (WITH REAL PLANCK CMB!)
  // --------------------------------------------------------------------------
  _getSkyLonLat(ra, dec) {
    if (this.coordFrame === 'equatorial') {
      // Astronomical convention: RA increases to the LEFT, centered on RA=0h
      let lon = ((ra + 180) % 360) - 180;
      return { lonRad: -lon * DEG2RAD, latRad: dec * DEG2RAD };
    }
    const g = eqToGalactic(ra, dec);
    if (this.coordFrame === 'supergalactic') {
      const sg = galacticToSupergalactic(g.x, g.y, g.z);
      let lon = ((sg.sgl + 180) % 360) - 180;
      return { lonRad: -lon * DEG2RAD, latRad: sg.sgb * DEG2RAD };
    }
    // Galactic: l=0° (Sgr A*) at center, l increases to the LEFT (astronomical convention!)
    let lon = ((g.l + 180) % 360) - 180;
    return { lonRad: -lon * DEG2RAD, latRad: g.b * DEG2RAD };
  }

  _sky2DToScreen(lonRad, latRad) {
    const [nx, ny] = mollweideProject(lonRad, latRad);
    const scale = Math.min((this.width * 0.90) / 4, (this.height * 0.58) / 2) * this.sky2D.zoom;
    const cx = this.width * 0.5 + this.sky2D.panX;
    const cy = this.height * 0.44 + this.sky2D.panY;
    return { sx: cx + nx * scale * 2, sy: cy - ny * scale * 2, scale, cx, cy };
  }

  _screenToSky2D(sx, sy) {
    const scale = Math.min((this.width * 0.90) / 4, (this.height * 0.58) / 2) * this.sky2D.zoom;
    const cx = this.width * 0.5 + this.sky2D.panX;
    const cy = this.height * 0.44 + this.sky2D.panY;
    const nx = (sx - cx) / (scale * 2);
    const ny = -(sy - cy) / (scale * 2);
    const inv = mollweideInverse(nx, ny);
    if (!inv) return null;
    const [lonRad, latRad] = inv;
    const lonDeg = ((-lonRad * RAD2DEG) % 360 + 360) % 360;
    const latDeg = latRad * RAD2DEG;
    if (this.coordFrame === 'equatorial') {
      const g = eqToGalactic(lonDeg, latDeg);
      return { ra: lonDeg, dec: latDeg, l: g.l, b: g.b };
    }
    const eq = galacticToEq(lonDeg, latDeg);
    return { ra: eq.ra, dec: eq.dec, l: lonDeg, b: latDeg };
  }

  _ensureSky2DCmbCache() {
    const key = `${this.coordFrame}|${this.cmbPalette}|${Boolean(this.catalogs.cmbImage)}|${this.themeColors?.accent}`;
    if (this.sky2D.cmbCacheKey === key && this.sky2D.cmbCacheCanvas) return this.sky2D.cmbCacheCanvas;

    const W = 680;
    const H = 340;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const octx = off.getContext('2d');
    const imgData = octx.createImageData(W, H);
    const out = imgData.data;

    // Sample raw pixels from real Planck CMB image if loaded
    let srcData = null;
    let srcW = 0;
    let srcH = 0;
    if (this.catalogs.cmbImage) {
      const tmp = document.createElement('canvas');
      srcW = this.catalogs.cmbImage.width;
      srcH = this.catalogs.cmbImage.height;
      tmp.width = srcW;
      tmp.height = srcH;
      const tctx = tmp.getContext('2d');
      tctx.drawImage(this.catalogs.cmbImage, 0, 0);
      srcData = tctx.getImageData(0, 0, srcW, srcH).data;
    }

    const theme = this.themeColors || getThemeColors();
    const acc = hexToRgb01(theme.accent);
    const lLeft = this.catalogs.cmbMeta?.l_increases_left !== false;

    const paletteSample = (t) => {
      const ct = Math.max(0, Math.min(1, 0.5 + (t - 0.5) * 1.2));
      if (this.cmbPalette === 1) {
        return [
          Math.round((acc[0] * (0.12 + 0.88 * ct)) * 255),
          Math.round((acc[1] * (0.12 + 0.88 * ct)) * 255),
          Math.round((acc[2] * (0.12 + 0.88 * ct)) * 255),
        ];
      }
      if (this.cmbPalette === 2) {
        return [
          Math.round(Math.min(1, ct * 1.4) * 255),
          Math.round(Math.max(0, (ct - 0.25) * 1.35) * 255),
          Math.round((0.15 + Math.sin(ct * Math.PI) * 0.45) * 255),
        ];
      }
      // Classic Planck Blue-Gold
      if (ct < 0.25) {
        const f = ct / 0.25;
        return [Math.round((0.02 + 0.08 * f) * 255), Math.round((0.08 + 0.32 * f) * 255), Math.round((0.35 + 0.40 * f) * 255)];
      }
      if (ct < 0.5) {
        const f = (ct - 0.25) / 0.25;
        return [Math.round((0.10 + 0.45 * f) * 255), Math.round((0.40 + 0.44 * f) * 255), Math.round((0.75 + 0.15 * f) * 255)];
      }
      if (ct < 0.75) {
        const f = (ct - 0.5) / 0.25;
        return [Math.round((0.55 + 0.42 * f) * 255), Math.round((0.84 - 0.20 * f) * 255), Math.round((0.90 - 0.65 * f) * 255)];
      }
      const f = (ct - 0.75) / 0.25;
      return [Math.round((0.97 - 0.35 * f) * 255), Math.round((0.64 - 0.52 * f) * 255), Math.round((0.25 - 0.18 * f) * 255)];
    };

    for (let py = 0; py < H; py++) {
      const ny = 0.5 - (py + 0.5) / H;
      for (let px = 0; px < W; px++) {
        const nx = ((px + 0.5) / W) * 2 - 1;
        const inv = mollweideInverse(nx, ny);
        if (!inv) continue;
        const [lonRad, latRad] = inv;
        // Convert to Galactic (l, b) to sample the Planck Galactic map
        let lRad = -lonRad;
        let bRad = latRad;
        if (this.coordFrame === 'equatorial') {
          const g = eqToGalactic(((-lonRad * RAD2DEG) % 360 + 360) % 360, latRad * RAD2DEG);
          lRad = g.l * DEG2RAD;
          bRad = g.b * DEG2RAD;
        }
        let dt = 0.5;
        if (srcData) {
          let lNorm = ((lRad / (2 * Math.PI)) % 1 + 1) % 1;
          // Shift so l=0 is at u=0.5
          let u = lLeft ? (0.5 - lNorm + 1) % 1 : (0.5 + lNorm) % 1;
          let v = 0.5 - bRad / Math.PI;
          const sx = Math.max(0, Math.min(srcW - 1, Math.floor(u * srcW)));
          const sy = Math.max(0, Math.min(srcH - 1, Math.floor(v * srcH)));
          dt = srcData[(sy * srcW + sx) * 4] / 255;
        }
        const [r, g, b] = paletteSample(dt);
        const idx = (py * W + px) * 4;
        out[idx] = r;
        out[idx + 1] = g;
        out[idx + 2] = b;
        out[idx + 3] = 165;
      }
    }
    octx.putImageData(imgData, 0, 0);
    this.sky2D.cmbCacheCanvas = off;
    this.sky2D.cmbCacheKey = key;
    return off;
  }

  _renderSky2DMollweide(now) {
    const ctx = this.hudCtx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#02040a';
    ctx.fillRect(0, 0, this.width, this.height);
    this.pickablePoints = [];

    const theme = this.themeColors || getThemeColors();
    const scale = Math.min((this.width * 0.90) / 4, (this.height * 0.58) / 2) * this.sky2D.zoom;
    const cx = this.width * 0.5 + this.sky2D.panX;
    const cy = this.height * 0.44 + this.sky2D.panY;

    // 1. Mollweide outer ellipse backdrop
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, scale * 2, scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#040914';
    ctx.fill();
    ctx.clip();

    // 2. Real Planck 2018 CMB Mollweide layer
    if (this.layers.cmb) {
      const cmbOff = this._ensureSky2DCmbCache();
      ctx.globalAlpha = 0.72;
      ctx.drawImage(cmbOff, cx - scale * 2, cy - scale, scale * 4, scale * 2);
      ctx.globalAlpha = 1.0;
    }

    // 3. Astronomical Graticule Grid (30° intervals)
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 0.8;
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      for (let lon = -180; lon <= 180; lon += 6) {
        const p = this._sky2DToScreen(lon * DEG2RAD, lat * DEG2RAD);
        if (lon === -180) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }
    for (let lon = -150; lon <= 150; lon += 30) {
      ctx.beginPath();
      for (let lat = -88; lat <= 88; lat += 4) {
        const p = this._sky2DToScreen(lon * DEG2RAD, lat * DEG2RAD);
        if (lat === -88) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }

    // 4. Plot Empirical Catalogs (Respecting 4-D Lookback Time Slice!)
    const drawCatalog2D = (rows, layerKey, getPt) => {
      if (!rows || !this.layers[layerKey]) return;
      const step = rows.length > 10000 ? 2 : 1;
      for (let i = 0; i < rows.length; i += step) {
        const info = getPt(rows[i]);
        if (!this._isInActiveTimeSlice(info.lookbackYr)) continue;
        const { lonRad, latRad } = this._getSkyLonLat(info.ra, info.dec);
        const p = this._sky2DToScreen(lonRad, latRad);
        ctx.fillStyle = info.color;
        ctx.fillRect(p.sx - info.sz * 0.5, p.sy - info.sz * 0.5, info.sz, info.sz);
      }
    };

    ctx.globalAlpha = 0.72;
    drawCatalog2D(this.catalogs.galaxies?.rows, 'galaxies', (r) => ({
      ra: r[0], dec: r[1], lookbackYr: (r[3] || 1) * MPC_TO_LY, color: '#f6d28b', sz: 1.4,
    }));
    drawCatalog2D(this.catalogs.quasars?.rows, 'quasars', (r) => ({
      ra: r[0], dec: r[1], lookbackYr: this.cosmo.lookbackTimeGyr(r[2]) * 1e9, color: '#d870ff', sz: 1.5,
    }));
    drawCatalog2D(this.catalogs.stars?.rows, 'stars', (r) => ({
      ra: r[0], dec: r[1], lookbackYr: r[2], color: '#cceeff', sz: r[3] < 1 ? 2.1 : 1.15,
    }));
    drawCatalog2D(this.catalogs.exoplanets?.rows, 'exoplanets', (r) => ({
      ra: r[1], dec: r[2], lookbackYr: r[3], color: r[5] ? '#00ff9c' : '#38bdf8', sz: r[5] ? 2.6 : 1.5,
    }));
    drawCatalog2D(this.catalogs.dso?.rows, 'dso', (r) => ({
      ra: r[3], dec: r[4], lookbackYr: r[5], color: '#ff6ca8', sz: 1.9,
    }));

    ctx.restore();

    // Outer glowing Mollweide rim
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(cx, cy, scale * 2, scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    // 5. Curated Anchors & Labels in Mollweide
    const occupied = [];
    ctx.font = '600 10px "SF Mono", "JetBrains Mono", Menlo, monospace';
    for (const a of this.enrichedAnchors) {
      if (!this._isAnchorLayerEnabled(a)) continue;
      if (!this._isInActiveTimeSlice(a.desc.lookbackYr) && a !== this.selectedObject) continue;
      const { lonRad, latRad } = this._getSkyLonLat(a.ra, a.dec);
      const p = this._sky2DToScreen(lonRad, latRad);
      this.pickablePoints.push({ sx: p.sx, sy: p.sy, obj: a });

      const isSel = a === this.selectedObject;
      ctx.fillStyle = a.color || theme.accent;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, isSel ? 4.8 : a.featured ? 3.2 : 2.2, 0, Math.PI * 2);
      ctx.fill();

      if (this.layers.labels || isSel) {
        const label = a.name.toUpperCase();
        const tw = ctx.measureText(label).width + 6;
        const lx = p.sx + 7;
        const ly = p.sy + 3;
        let clash = false;
        if (!isSel) {
          for (const b of occupied) {
            if (lx < b.x + b.w && lx + tw > b.x && ly - 9 < b.y + b.h && ly + 3 > b.y) { clash = true; break; }
          }
        }
        if (!clash) {
          occupied.push({ x: lx, y: ly - 9, w: tw, h: 13 });
          ctx.fillStyle = isSel ? '#ffffff' : a.color || theme.accent;
          ctx.fillText(label, lx, ly);
        }
      }
    }

    if (this.selectedObject) {
      const { lonRad, latRad } = this._getSkyLonLat(this.selectedObject.ra, this.selectedObject.dec);
      const p = this._sky2DToScreen(lonRad, latRad);
      this._drawTargetReticle(ctx, p.sx, p.sy, theme, now);
    }

    this._drawActivePings(ctx, theme, now, (obj) => {
      const { lonRad, latRad } = this._getSkyLonLat(obj.ra, obj.dec);
      return this._sky2DToScreen(lonRad, latRad);
    });
  }

  // --------------------------------------------------------------------------
  // STATS & SEARCH HELPER
  // --------------------------------------------------------------------------
  getLoadedCounts() {
    return {
      stars: this.catalogs.stars?.rows?.length || 0,
      dso: this.catalogs.dso?.rows?.length || 0,
      exoplanets: this.catalogs.exoplanets?.rows?.length || 0,
      galaxies: this.catalogs.galaxies?.rows?.length || 0,
      quasars: this.catalogs.quasars?.rows?.length || 0,
      anchors: this.enrichedAnchors.length,
    };
  }

  /**
   * Search across BOTH curated anchors AND named empirical stars/DSOs/exoplanets/galaxies/quasars!
   */
  searchAnyObject(query) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return null;

    // 1. Exact, then primary name, then altName/id/scaleTag match in curated anchors
    const exact = this.enrichedAnchors.find(
      (a) => a.id.toLowerCase() === q || a.name.toLowerCase() === q
    );
    if (exact) return exact;

    const nameMatch = this.enrichedAnchors.find(
      (a) => a.name.toLowerCase().includes(q)
    );
    if (nameMatch) return nameMatch;

    const partial = this.enrichedAnchors.find(
      (a) =>
        a.altName.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        a.scaleTag.toLowerCase().includes(q)
    );
    if (partial) return partial;

    // 2. Search real named stars
    if (this.catalogs.stars?.rows) {
      for (const r of this.catalogs.stars.rows) {
        if (r[5] && r[5].toLowerCase().includes(q)) {
          return this._wrapEmpiricalRecord('STAR', r[5], r[0], r[1], r[2], 0, r[6] || 'Hipparcos Star', '#7dd3fc');
        }
      }
    }
    // 3. Search real named exoplanet hosts
    if (this.catalogs.exoplanets?.rows) {
      for (const r of this.catalogs.exoplanets.rows) {
        if (r[0] && r[0].toLowerCase().includes(q)) {
          return this._wrapEmpiricalRecord('STAR', r[0], r[1], r[2], r[3], 0, `${r[4]}-Planet System (${r[7] || 'Host'})`, '#00ff9c');
        }
      }
    }
    // 4. Search real DSOs
    if (this.catalogs.dso?.rows) {
      for (const r of this.catalogs.dso.rows) {
        if ((r[0] && r[0].toLowerCase().includes(q)) || (r[1] && r[1].toLowerCase().includes(q))) {
          return this._wrapEmpiricalRecord('DSO', r[1] || r[0], r[3], r[4], r[5], 0, `Milky Way ${r[2]}`, '#ff6ca8');
        }
      }
    }
    // 5. Search named galaxies
    if (this.catalogs.galaxies?.rows) {
      for (const r of this.catalogs.galaxies.rows) {
        if (r[5] && r[5].toLowerCase().includes(q)) {
          return this._wrapEmpiricalRecord('GALAXY', r[5], r[0], r[1], r[3] * MPC_TO_LY, r[2], 'Empirical Galaxy Catalog', '#f5b841');
        }
      }
    }
    // 6. Search named quasars
    if (this.catalogs.quasars?.rows) {
      for (const r of this.catalogs.quasars.rows) {
        if (r[4] && r[4].toLowerCase().includes(q)) {
          return this._wrapEmpiricalRecord('QUASAR', r[4], r[0], r[1], null, r[2], 'High-z Quasar', '#c084fc');
        }
      }
    }
    return null;
  }

  _wrapEmpiricalRecord(category, name, ra, dec, distLy, z, subType, color) {
    const p = this._computeAll4DPositions(ra, dec, distLy, z > 0.002 ? z : null);
    const gal = eqToGalactic(ra, dec);
    const era = getCosmicEra(p.desc.lookbackGyr, p.desc.z);
    return {
      id: `emp-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name,
      altName: subType,
      category,
      subType,
      ra,
      dec,
      distLy,
      z,
      galL: gal.l,
      galB: gal.b,
      scaleTag: era.shortName,
      color,
      discovery: 'Empirical Catalog Archive',
      earthSync: '',
      summary: `Empirical astrophysical catalog entry at J2000 (${ra.toFixed(3)}°, ${dec.toFixed(3)}°), comoving distance ${formatDistanceLy(p.desc.comovingLy)}.`,
      metrics: { mass: '—', size: '—', note: subType },
      sourceUrl: `https://simbad.cds.unistra.fr/simbad/sim-coo?Coord=${ra.toFixed(4)}+${dec >= 0 ? '%2B' : ''}${dec.toFixed(4)}&Radius=2&Radius.unit=arcmin`,
      sourceLabel: 'CDS SIMBAD',
      featured: false,
      isAnchor: false,
      era,
      ...p,
    };
  }
}
