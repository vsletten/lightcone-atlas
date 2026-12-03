// ============================================================================
// LIGHTCONE // 3D NASA PLANETARY GLOBES & REAL OBSERVATORY DEEP-SKY PLATES
// ============================================================================
// Renders:
//   1. Photorealistic 3D Solar System worlds (Sun, Mercury, Venus, Earth, Moon,
//      Mars, Jupiter, Saturn + Cassini Rings, Uranus + Rings, Neptune, Pluto)
//      using real NASA/USGS/JPL orbital albedo textures, real solar lighting,
//      atmospheric Fresnel scattering rims, axial tilts, and sidereal rotation.
//   2. Real Hubble / JWST / EHT / DSS2 observatory photography plates placed
//      at exact 3D coordinates for iconic nebulae, globular clusters, black
//      holes, and spiral galaxies (with inclined 3D galaxy disks, black-sky
//      luminance keying, radial feathering, and distance-adaptive LOD).

import * as THREE from 'three';
import {
  MOON_ORBIT_SCENE_R,
  auToSolarSceneRadius,
  eqVecToThreeDir,
} from './cosmology.js';

// ============================================================================
// SOLAR SYSTEM PHYSICAL & VISUAL SPECS (REAL AXIAL TILTS, OBLATENESS & MAPS)
// ============================================================================
export const SOLAR_BODY_SPECS = {
  earth: {
    tex: '/textures/bodies/earth.jpg',
    radius: 0.46,
    tiltDeg: 23.44,
    spinRadPerSec: 0.12,
    oblate: 0.996,
    roughness: 0.78,
    atmoColor: '#48b8ff',
    atmoStrength: 0.65,
    isSun: false,
  },
  moon: {
    tex: '/textures/bodies/moon.jpg',
    radius: 0.18,
    tiltDeg: 6.68,
    spinRadPerSec: 0.03,
    oblate: 1.0,
    roughness: 0.96,
    atmoColor: null,
    isSun: false,
  },
  mercury: {
    tex: '/textures/bodies/mercury.jpg',
    radius: 0.24,
    tiltDeg: 0.03,
    spinRadPerSec: 0.04,
    oblate: 1.0,
    roughness: 0.95,
    atmoColor: null,
    isSun: false,
  },
  venus: {
    tex: '/textures/bodies/venus.jpg',
    radius: 0.42,
    tiltDeg: 177.36,
    spinRadPerSec: -0.04,
    oblate: 1.0,
    roughness: 0.85,
    atmoColor: '#ffd685',
    atmoStrength: 0.58,
    isSun: false,
  },
  sun: {
    tex: '/textures/bodies/sun.jpg',
    radius: 1.65,
    tiltDeg: 7.25,
    spinRadPerSec: 0.045,
    oblate: 1.0,
    atmoColor: '#ffb732',
    atmoStrength: 0.95,
    isSun: true,
  },
  mars: {
    tex: '/textures/bodies/mars.jpg',
    radius: 0.34,
    tiltDeg: 25.19,
    spinRadPerSec: 0.11,
    oblate: 0.994,
    roughness: 0.92,
    atmoColor: '#ff8a5c',
    atmoStrength: 0.34,
    isSun: false,
  },
  jupiter: {
    tex: '/textures/bodies/jupiter.jpg',
    radius: 1.15,
    tiltDeg: 3.13,
    spinRadPerSec: 0.24,
    oblate: 0.935,
    roughness: 0.82,
    atmoColor: '#f5cfa0',
    atmoStrength: 0.28,
    isSun: false,
  },
  saturn: {
    tex: '/textures/bodies/saturn.jpg',
    ringTex: '/textures/bodies/saturn_ring.png',
    ringInner: 1.26,
    ringOuter: 2.38,
    radius: 0.96,
    tiltDeg: 26.73,
    spinRadPerSec: 0.21,
    oblate: 0.902,
    roughness: 0.84,
    atmoColor: '#f2ddab',
    atmoStrength: 0.25,
    isSun: false,
  },
  uranus: {
    tex: '/textures/bodies/uranus.jpg',
    ringInner: 1.48,
    ringOuter: 1.88,
    ringColor: '#9ee8f5',
    radius: 0.64,
    tiltDeg: 97.77,
    spinRadPerSec: -0.15,
    oblate: 0.977,
    roughness: 0.80,
    atmoColor: '#7be8ff',
    atmoStrength: 0.44,
    isSun: false,
  },
  neptune: {
    tex: '/textures/bodies/neptune.jpg',
    radius: 0.62,
    tiltDeg: 28.32,
    spinRadPerSec: 0.16,
    oblate: 0.983,
    roughness: 0.78,
    atmoColor: '#4d88ff',
    atmoStrength: 0.52,
    isSun: false,
  },
  pluto: {
    tex: '/textures/bodies/pluto.jpg',
    radius: 0.22,
    tiltDeg: 122.53,
    spinRadPerSec: 0.05,
    oblate: 1.0,
    roughness: 0.92,
    atmoColor: '#8dc6ff',
    atmoStrength: 0.18,
    isSun: false,
  },
};

// Default 3D presentation parameters for observatory deep-sky plates
const DSO_PLATE_DEFAULTS = {
  // Inclined 3D spiral/elliptical galaxy disks (real 3D parallax when orbiting/piloting!)
  andromeda: { size: 5.8, inclined: true, tiltX: 1.15, tiltY: 0.42, tiltZ: 0.62, skyFloor: 0.07, gain: 1.25 },
  triangulum: { size: 3.8, inclined: true, tiltX: 0.92, tiltY: -0.35, tiltZ: 0.45, skyFloor: 0.07, gain: 1.22 },
  'whirlpool-m51': { size: 4.2, inclined: true, tiltX: 0.38, tiltY: 0.22, tiltZ: 0.18, skyFloor: 0.06, gain: 1.28 },
  'sombrero-m104': { size: 4.4, inclined: true, tiltX: 1.38, tiltY: -0.25, tiltZ: 0.22, skyFloor: 0.06, gain: 1.32 },
  'centaurus-a': { size: 4.2, inclined: true, tiltX: 1.05, tiltY: 0.65, tiltZ: -0.45, skyFloor: 0.07, gain: 1.22 },
  'm81-bode': { size: 3.9, inclined: true, tiltX: 1.02, tiltY: 0.32, tiltZ: -0.3, skyFloor: 0.07, gain: 1.24 },
  'm82-cigar': { size: 3.4, inclined: true, tiltX: 1.32, tiltY: -0.4, tiltZ: 0.48, skyFloor: 0.06, gain: 1.3 },

  // Volumetric camera-facing nebulae, black holes, clusters & deep-field targets
  'orion-nebula': { size: 4.6, inclined: false, skyFloor: 0.05, gain: 1.25 },
  'crab-nebula': { size: 3.4, inclined: false, skyFloor: 0.05, gain: 1.3 },
  'pillars-of-creation': { size: 4.0, inclined: false, skyFloor: 0.05, gain: 1.22 },
  'helix-nebula': { size: 3.6, inclined: false, skyFloor: 0.05, gain: 1.28 },
  'ring-nebula': { size: 3.2, inclined: false, skyFloor: 0.05, gain: 1.32 },
  pleiades: { size: 4.2, inclined: false, skyFloor: 0.08, gain: 1.18 },
  'eta-carinae': { size: 4.6, inclined: false, skyFloor: 0.06, gain: 1.22 },
  'omega-centauri': { size: 3.8, inclined: false, skyFloor: 0.08, gain: 1.2 },
  'm13-hercules': { size: 3.4, inclined: false, skyFloor: 0.08, gain: 1.2 },
  'sagittarius-a-star': { size: 4.8, inclined: false, skyFloor: 0.03, gain: 1.35 },
  'm87-virgo': { size: 4.8, inclined: false, skyFloor: 0.03, gain: 1.35 },
  lmc: { size: 5.2, inclined: true, tiltX: 0.58, tiltY: -0.25, tiltZ: 0.4, skyFloor: 0.08, gain: 1.15 },
  smc: { size: 3.8, inclined: true, tiltX: 0.72, tiltY: 0.4, tiltZ: -0.2, skyFloor: 0.08, gain: 1.15 },
  'coma-cluster': { size: 4.4, inclined: false, skyFloor: 0.07, gain: 1.2 },
  'bullet-cluster': { size: 4.2, inclined: false, skyFloor: 0.06, gain: 1.28 },
  '3c-273': { size: 3.2, inclined: false, skyFloor: 0.07, gain: 1.25 },
  'jades-gs-z14-0': { size: 3.6, inclined: false, skyFloor: 0.04, gain: 1.35 },
};

// ============================================================================
// CUSTOM GLSL SHADERS — ATMOSPHERE FRESNEL HALO & SOLAR CORONA
// ============================================================================
const ATMO_VERT = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ATMO_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  uniform float uIsSun;
  uniform vec3 uSunPos;

  varying vec3 vWorldNormal;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    // Smooth Rayleigh limb scattering: peaks right along the planet's horizon and feathers cleanly to 0 at outer edge!
    float rim = uIsSun > 0.5
      ? pow(1.0 - ndv, 2.2)
      : pow(1.0 - ndv, 2.6) * smoothstep(0.0, 0.36, ndv) * 2.55;

    float daySide = 1.0;
    if (uIsSun < 0.5) {
      vec3 L = normalize(uSunPos - vWorldPos);
      daySide = smoothstep(-0.22, 0.55, dot(N, L));
    }

    float alpha = rim * uStrength * (0.24 + 0.76 * daySide);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(uColor * (uIsSun > 0.5 ? 1.45 : 1.15), clamp(alpha, 0.0, 0.85));
  }
`;

// ============================================================================
// CUSTOM GLSL SHADER — SATURN RINGS WITH REAL CASSINI TEXTURE + PLANET SHADOW
// ============================================================================
const RING_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RING_FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec3 uSunPos;
  uniform vec3 uPlanetCenter;
  uniform float uPlanetRadius;
  uniform float uPlanetOblate;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec4 texel = texture2D(uTex, vUv);
    if (texel.a < 0.02) discard;

    // Analytic planet shadow cast by Saturn onto its own rings!
    vec3 toSun = normalize(uSunPos - uPlanetCenter);
    vec3 rel = vWorldPos - uPlanetCenter;
    float alongSun = dot(rel, toSun);
    float shadow = 1.0;
    if (alongSun < 0.0) {
      // Closest perpendicular distance from ring point to anti-solar shadow axis
      vec3 perp = rel - toSun * alongSun;
      // Account slightly for Saturn oblateness along local Y
      float d = length(perp);
      shadow = smoothstep(uPlanetRadius * 0.94, uPlanetRadius * 1.04, d);
    }

    // Ice particles scatter sunlight brightly across the full ring plane + faint starlight in shadow
    vec3 lit = texel.rgb * (0.14 + 0.98 * shadow);
    gl_FragColor = vec4(lit, texel.a * 0.94);
    #include <colorspace_fragment>
  }
`;

// ============================================================================
// CUSTOM GLSL SHADER — LUMINANCE-KEYED, RADIAL-FEATHERED OBSERVATORY PLATES
// ============================================================================
const ASTRO_PLATE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ASTRO_PLATE_FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uOpacity;
  uniform float uSkyFloor;
  uniform float uGain;

  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - vec2(0.5);
    float r = length(centered);
    if (r > 0.5) discard;

    vec3 raw = texture2D(uTex, vUv).rgb;
    // Strip dark observatory sky background pedestal cleanly so zero square card ever shows!
    vec3 clean = max(vec3(0.0), raw - vec3(uSkyFloor)) / max(0.2, 1.0 - uSkyFloor);
    clean = pow(clean, vec3(0.92)) * uGain;

    // Smooth circular radial vignette feathering to zero at rim
    float radialFade = smoothstep(0.50, 0.18, r);
    float luma = dot(clean, vec3(0.299, 0.587, 0.114));
    float alpha = clamp(radialFade * smoothstep(0.015, 0.20, luma) * uOpacity, 0.0, 1.0);
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(clean * radialFade, alpha);
    #include <colorspace_fragment>
  }
`;

// ============================================================================
// PLANETARY & OBSERVATORY PLATE MANAGER CLASS
// ============================================================================
export class CelestialBodiesManager {
  constructor(rootGroup, getLive3DPosFn) {
    this.rootGroup = rootGroup;
    this.getLive3DPos = getLive3DPosFn;
    this.loader = new THREE.TextureLoader();

    // Dedicated scene containers
    this.solarGroup = new THREE.Group();
    this.orbitLinesGroup = new THREE.Group();
    this.dsoPlateGroup = new THREE.Group();
    this.rootGroup.add(this.solarGroup, this.orbitLinesGroup, this.dsoPlateGroup);

    // Real solar lighting radiating outward from the Sun at the heliocentric center!
    this.sunPointLight = new THREE.PointLight(0xfff6e5, 6.8, 180, 0.22);
    this.sunFillLight = new THREE.AmbientLight(0x3a4d70, 0.42); // Soft starlight/earthshine fill so night side reveals faint lunar/planetary relief
    this.solarGroup.add(this.sunPointLight, this.sunFillLight);

    this.solarMeshes = new Map(); // id -> { anchor, group, mesh, spin, spec, atmoMat }
    this.orbitMaterials = []; // { id, mat, baseOpacity }
    this.dsoPlates = new Map(); // id -> { anchor, mesh, mat, cfg }
    this.manifest = null;
    this.onManifestLoaded = null;
    this.sunWorldPos = new THREE.Vector3(0, 0, 0);
    this._initialized = false;
  }

  /**
   * Build all 11 3D NASA Solar System globes from enriched anchors & mount available real DSO observatory plates.
   */
  initFromAnchors(enrichedAnchors) {
    this._clearSolar();
    this._anchorMap = new Map(enrichedAnchors.map((a) => [a.id, a]));

    // 1. Mount 3D Solar System worlds (Sun, Mercury, Venus, Earth, Moon, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto)
    for (const [id, spec] of Object.entries(SOLAR_BODY_SPECS)) {
      const anchor = this._anchorMap.get(id);
      if (!anchor) continue;
      this._createSolarBody(anchor, spec);
    }

    // 2. Load observatory DSO plate manifest asynchronously and mount every verified real Hubble/JWST/EHT/DSS2 plate!
    this._loadDsoPlates();
    this._initialized = true;
  }

  _clearSolar() {
    for (const entry of this.solarMeshes.values()) {
      this.solarGroup.remove(entry.group);
      entry.group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (obj.material.map) obj.material.map.dispose();
          obj.material.dispose();
        }
      });
    }
    this.solarMeshes.clear();
  }

  _createSolarBody(anchor, spec) {
    const group = new THREE.Group();
    const tiltWrap = new THREE.Group();
    tiltWrap.rotation.z = THREE.MathUtils.degToRad(spec.tiltDeg || 0);
    group.add(tiltWrap);

    const geo = new THREE.SphereGeometry(spec.radius, 48, 32);
    const tex = this.loader.load(spec.tex);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    let mat;
    if (spec.isSun) {
      mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(1.15, 1.05, 0.92),
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: spec.roughness ?? 0.85,
        metalness: 0.02,
      });
    }

    const sphere = new THREE.Mesh(geo, mat);
    if (spec.oblate && spec.oblate < 1) {
      sphere.scale.set(1, spec.oblate, 1);
    }
    sphere.renderOrder = 8;
    tiltWrap.add(sphere);

    // Optional Atmospheric Fresnel Scattering Rim or Solar Corona Halo
    let atmoMat = null;
    if (spec.atmoColor) {
      const haloScale = spec.isSun ? 1.36 : 1.032;
      const atmoGeo = new THREE.SphereGeometry(spec.radius * haloScale, 40, 28);
      atmoMat = new THREE.ShaderMaterial({
        vertexShader: ATMO_VERT,
        fragmentShader: ATMO_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color(spec.atmoColor) },
          uStrength: { value: spec.atmoStrength ?? 0.5 },
          uIsSun: { value: spec.isSun ? 1.0 : 0.0 },
          uSunPos: { value: this.sunWorldPos },
        },
        transparent: true,
        depthWrite: false,
        side: spec.isSun ? THREE.BackSide : THREE.FrontSide,
        blending: THREE.AdditiveBlending,
      });
      const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
      if (spec.oblate && spec.oblate < 1) atmoMesh.scale.set(1, spec.oblate, 1);
      atmoMesh.renderOrder = 9;
      tiltWrap.add(atmoMesh);
    }

    // Optional Planetary Ring System (Saturn with real Cassini radial alpha map + curved planet shadow; Uranus ice rings!)
    let ringShaderMat = null;
    if (spec.ringInner && spec.ringOuter) {
      const ringGeo = this._buildRadialRingGeometry(spec.radius * spec.ringInner, spec.radius * spec.ringOuter, 128);
      let ringMat;
      if (spec.ringTex) {
        const ringTex = this.loader.load(spec.ringTex);
        ringTex.colorSpace = THREE.SRGBColorSpace;
        ringShaderMat = new THREE.ShaderMaterial({
          vertexShader: RING_VERT,
          fragmentShader: RING_FRAG,
          uniforms: {
            uTex: { value: ringTex },
            uSunPos: { value: this.sunWorldPos },
            uPlanetCenter: { value: new THREE.Vector3(...anchor.posLog) },
            uPlanetRadius: { value: spec.radius },
            uPlanetOblate: { value: spec.oblate || 1.0 },
          },
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        ringMat = ringShaderMat;
      } else {
        ringMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(spec.ringColor || '#9ee8f5'),
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
      }
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.renderOrder = 9;
      tiltWrap.add(ringMesh);
    }

    // Place initially at anchor log position
    group.position.set(...anchor.posLog);
    this.solarGroup.add(group);

    this.solarMeshes.set(anchor.id, {
      anchor,
      group,
      sphere,
      spin: spec.spinRadPerSec || 0.08,
      spec,
      atmoMat,
      ringShaderMat,
    });
  }

  /**
   * Build RingGeometry with radial UVs (u = 0 at inner edge -> u = 1 at outer edge)
   * so real Cassini radial ring texture strips map cleanly all around Saturn!
   */
  _buildRadialRingGeometry(innerR, outerR, segments = 96) {
    const geo = new THREE.RingGeometry(innerR, outerR, segments, 1);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const v3 = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v3.fromBufferAttribute(pos, i);
      const r = v3.length();
      const u = (r - innerR) / Math.max(1e-5, outerR - innerR);
      uv.setXY(i, Math.max(0, Math.min(1, u)), 0.5);
    }
    uv.needsUpdate = true;
    return geo;
  }

  async _loadDsoPlates() {
    try {
      const res = await fetch('/textures/manifest.json');
      if (!res.ok) return;
      const manifest = await res.json();
      this.manifest = manifest;
      const dsoMap = manifest.dso || {};

      for (const [id, meta] of Object.entries(dsoMap)) {
        const anchor = this._anchorMap.get(id);
        if (!anchor || !meta?.path) continue;
        this._createDsoPlate(anchor, meta);
      }
      this.onManifestLoaded?.(manifest);
    } catch {
      // Manifest optional; fail silently if not yet built
    }
  }

  /**
   * Look up verified NASA orbital map or Observatory DSO plate metadata for the Target Dossier!
   */
  getImageryMeta(anchorId) {
    if (!anchorId) return null;
    if (this.manifest?.bodies?.[anchorId]) {
      const m = this.manifest.bodies[anchorId];
      return { kind: 'body', path: m.path, source: m.source || 'NASA Orbital Global Mosaic', width: m.width, height: m.height };
    }
    if (this.manifest?.dso?.[anchorId]) {
      const m = this.manifest.dso[anchorId];
      return { kind: 'dso', path: m.path, source: m.source || 'Observatory Plate', width: m.width, height: m.height };
    }
    if (SOLAR_BODY_SPECS[anchorId]) {
      return { kind: 'body', path: SOLAR_BODY_SPECS[anchorId].tex, source: 'NASA / USGS Planetary Orbital Mosaic' };
    }
    return null;
  }

  _createDsoPlate(anchor, meta) {
    if (this.dsoPlates.has(anchor.id)) return;
    const defaults = DSO_PLATE_DEFAULTS[anchor.id] || {
      size: 3.6,
      inclined: false,
      skyFloor: 0.06,
      gain: 1.24,
    };
    const cfg = {
      size: meta.size || defaults.size,
      inclined: meta.inclined ?? defaults.inclined,
      tiltX: meta.tiltX ?? defaults.tiltX ?? 0,
      tiltY: meta.tiltY ?? defaults.tiltY ?? 0,
      tiltZ: meta.tiltZ ?? defaults.tiltZ ?? 0,
      skyFloor: meta.skyFloor ?? defaults.skyFloor,
      gain: meta.gain ?? defaults.gain,
    };

    const tex = this.loader.load(meta.path);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const geo = new THREE.PlaneGeometry(cfg.size, cfg.size);
    const mat = new THREE.ShaderMaterial({
      vertexShader: ASTRO_PLATE_VERT,
      fragmentShader: ASTRO_PLATE_FRAG,
      uniforms: {
        uTex: { value: tex },
        uOpacity: { value: 0.5 },
        uSkyFloor: { value: cfg.skyFloor },
        uGain: { value: cfg.gain },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...anchor.posLog);
    if (cfg.inclined) {
      mesh.rotation.set(cfg.tiltX, cfg.tiltY, cfg.tiltZ);
    }
    mesh.renderOrder = 7;
    this.dsoPlateGroup.add(mesh);

    this.dsoPlates.set(anchor.id, { anchor, mesh, mat, cfg });
  }

  /**
   * Build crisp 3-D heliocentric Keplerian orbital ellipses for all 9 planets around the Sun
   * plus the Moon's inclined orbital ring around Earth, aligned to the active coordinate frame!
   */
  updateOrbits(ephemeris, coordFrame = 'galactic') {
    while (this.orbitLinesGroup.children.length) {
      const ch = this.orbitLinesGroup.children.pop();
      ch.geometry?.dispose();
      ch.material?.dispose();
    }
    this.orbitMaterials = [];
    if (!ephemeris?.orbits) return;

    // 1. Nine Keplerian planetary orbital ellipses around the Sun at (0, 0, 0)
    for (const orb of ephemeris.orbits) {
      const vecs = orb.pointsEqAU.map(([ex, ey, ez]) => {
        const au = Math.hypot(ex, ey, ez);
        const r = auToSolarSceneRadius(au);
        const dir = eqVecToThreeDir(ex, ey, ez, coordFrame);
        return new THREE.Vector3(dir[0] * r, dir[1] * r, dir[2] * r);
      });
      const geo = new THREE.BufferGeometry().setFromPoints(vecs);
      const baseOpacity = orb.id === 'earth' ? 0.46 : orb.id === 'pluto' ? 0.24 : 0.30;
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(orb.color),
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.renderOrder = 4;
      this.orbitLinesGroup.add(line);
      this.orbitMaterials.push({ id: orb.id, mat, baseOpacity });
    }

    // 2. Inclined Lunar Orbital Ring centered on Earth's live 3-D heliocentric position!
    const earthBody = ephemeris.bodies?.earth;
    if (earthBody && ephemeris.moonOrbitUnitEq?.length) {
      const eDir = eqVecToThreeDir(...earthBody.helioEqAU, coordFrame);
      const eR = auToSolarSceneRadius(earthBody.helioAU);
      const ex0 = eDir[0] * eR;
      const ey0 = eDir[1] * eR;
      const ez0 = eDir[2] * eR;

      const moonPts = ephemeris.moonOrbitUnitEq.map(([mx, my, mz]) => {
        const md = eqVecToThreeDir(mx, my, mz, coordFrame);
        return new THREE.Vector3(
          ex0 + md[0] * MOON_ORBIT_SCENE_R,
          ey0 + md[1] * MOON_ORBIT_SCENE_R,
          ez0 + md[2] * MOON_ORBIT_SCENE_R
        );
      });
      const mGeo = new THREE.BufferGeometry().setFromPoints(moonPts);
      const mBaseOp = 0.36;
      const mMat = new THREE.LineBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: mBaseOp,
        depthWrite: false,
      });
      const mLine = new THREE.Line(mGeo, mMat);
      mLine.renderOrder = 4;
      this.orbitLinesGroup.add(mLine);
      this.orbitMaterials.push({ id: 'moon', mat: mMat, baseOpacity: mBaseOp });
    }
  }

  /**
   * Re-bind enriched anchor references after coordinate frame / cosmology / ephemeris rebuilds.
   */
  refreshAnchors(enrichedAnchors) {
    this._anchorMap = new Map(enrichedAnchors.map((a) => [a.id, a]));
    for (const [id, entry] of this.solarMeshes.entries()) {
      const a = this._anchorMap.get(id);
      if (a) entry.anchor = a;
    }
    for (const [id, entry] of this.dsoPlates.entries()) {
      const a = this._anchorMap.get(id);
      if (a) entry.anchor = a;
    }
  }

  /**
   * Returns recommended close-up orbital standoff distance for a 3D NASA body or DSO plate!
   */
  getCloseUpDistance(anchorId) {
    const body = this.solarMeshes.get(anchorId);
    if (body) {
      return Math.max(0.95, body.spec.radius * (body.spec.ringOuter ? 6.6 : 5.0));
    }
    const plate = this.dsoPlates.get(anchorId);
    if (plate) {
      return Math.max(5.5, plate.cfg.size * 2.1);
    }
    return null;
  }

  /**
   * Returns a heroic 3/4 sunlit vantage point for approaching a 3D Solar System planet
   * (slightly elevated above any ring plane so Saturn/Uranus rings gleam dramatically!).
   */
  getSunlitApproachPos(anchorId, standoff) {
    const body = this.solarMeshes.get(anchorId);
    if (!body) return null;
    const pos = this.getLive3DPos(body.anchor);
    const toSun = this.sunWorldPos.clone().sub(pos);
    if (toSun.lengthSq() < 0.001) {
      toSun.set(0.75, 0.25, 0.62);
    } else {
      toSun.normalize();
    }
    // Rotate ~34° off the direct sub-solar axis for dramatic terminator relief + slight elevation above ring plane
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3().crossVectors(up, toSun);
    if (side.lengthSq() < 0.001) side.set(1, 0, 0);
    side.normalize();
    const dir = toSun.clone().multiplyScalar(0.80)
      .addScaledVector(side, 0.50)
      .addScaledVector(up, body.spec.ringOuter ? 0.36 : 0.16)
      .normalize();
    return pos.clone().addScaledVector(dir, standoff);
  }

  /**
   * Per-frame update: sync live GPU-morphed positions, spin planets, orient solar light,
   * adaptively scale planets & fade observatory plates by camera distance for seamless realism!
   */
  update(dt, camera, { mode, layers, selectedId, isInSliceFn }) {
    const isLog = mode === 'log';
    const isWeb = mode === 'web';
    const camPos = camera.position;
    const camDistOrigin = camPos.length();

    // 1. Update 3D NASA Solar System Worlds & Heliocentric Keplerian Orbits (shown in 3D LOG mode!)
    this.solarGroup.visible = isLog;
    if (!isLog) {
      this.orbitLinesGroup.visible = false;
    } else {
      // Update Sun's live world position for real directional sunlight across all planets & Moon!
      const sunEntry = this.solarMeshes.get('sun');
      if (sunEntry) {
        const sPos = this.getLive3DPos(sunEntry.anchor);
        this.sunWorldPos.copy(sPos);
        this.sunPointLight.position.copy(sPos);
      }

      // Fade Keplerian orbital ellipses gracefully as camera pulls out past Solar System to deep space!
      const orbitFade = !layers.shells
        ? 0
        : camDistOrigin < 64
          ? 1.0
          : Math.max(0, Math.min(1, (112 - camDistOrigin) / (112 - 64)));
      this.orbitLinesGroup.visible = orbitFade > 0.015;
      if (this.orbitLinesGroup.visible) {
        for (const item of this.orbitMaterials) {
          const boost = item.id === selectedId ? 1.85 : 1.0;
          item.mat.opacity = Math.min(0.88, item.baseOpacity * boost * orbitFade);
        }
      }

      // Gently shrink Solar System globes when zoomed way out to Milky Way / Cosmic Web
      // so they feel true-to-scale from deep space and bloom into heroic globes when inside!
      const distScale = camDistOrigin < 62
        ? 1.0
        : Math.max(0.18, Math.min(1.0, 62 / camDistOrigin));

      for (const [id, entry] of this.solarMeshes.entries()) {
        const pos = this.getLive3DPos(entry.anchor);
        entry.group.position.copy(pos);
        entry.sphere.rotation.y += entry.spin * dt;
        const boost = id === selectedId ? 1.16 : 1.0;
        const scaleNow = distScale * boost;
        entry.group.scale.setScalar(scaleNow);
        if (entry.atmoMat) {
          entry.atmoMat.uniforms.uSunPos.value.copy(this.sunWorldPos);
        }
        if (entry.ringShaderMat) {
          entry.ringShaderMat.uniforms.uSunPos.value.copy(this.sunWorldPos);
          entry.ringShaderMat.uniforms.uPlanetCenter.value.copy(pos);
          entry.ringShaderMat.uniforms.uPlanetRadius.value = entry.spec.radius * scaleNow;
        }
      }
    }

    // 2. Update Real Observatory Deep-Sky Plates (visible in 3D LOG, WEB 3D, and softly in 4D CONE!)
    this.dsoPlateGroup.visible = mode !== 'sky';
    for (const [id, entry] of this.dsoPlates.entries()) {
      const a = entry.anchor;
      // Respect layer toggles cleanly
      let layerOn = true;
      if (a.category === 'DSO') layerOn = layers.dso;
      else if (a.category === 'GALAXY' || a.category === 'WEB') layerOn = layers.galaxies;
      else if (a.category === 'QUASAR') layerOn = layers.quasars;
      else if (a.category === 'JWST') layerOn = layers.jwst;

      if (!layerOn) {
        entry.mesh.visible = false;
        continue;
      }

      const pos = this.getLive3DPos(a);
      entry.mesh.position.copy(pos);

      // Camera-facing billboard for spherical nebulae/clusters/black holes;
      // inclined 3D galactic plane stays fixed in 3D orientation for real fly-around parallax!
      if (!entry.cfg.inclined) {
        entry.mesh.quaternion.copy(camera.quaternion);
      }

      const distToCam = camPos.distanceTo(pos);
      const isSelected = id === selectedId;
      const inSlice = isInSliceFn ? isInSliceFn(a.desc.lookbackYr) : true;

      // Distance-adaptive LOD: subtle cosmic bloom from afar, vivid Hubble/JWST detail up close!
      let lodAlpha;
      if (isSelected) {
        lodAlpha = 0.96;
      } else if (distToCam < 42) {
        lodAlpha = 0.92;
      } else if (distToCam < 110) {
        const u = (distToCam - 42) / (110 - 42);
        lodAlpha = 0.92 - u * 0.56;
      } else {
        lodAlpha = isWeb ? 0.34 : 0.24;
      }

      // In 4D CONE mode keep plates subtly smaller & refined so they never crowd the cone surface
      const modeScale = mode === 'cone' ? 0.48 : isSelected && distToCam < 35 ? 1.15 : 1.0;
      entry.mesh.scale.setScalar(modeScale);

      const finalAlpha = lodAlpha * (inSlice ? 1.0 : 0.06);
      entry.mesh.visible = finalAlpha > 0.015;
      entry.mat.uniforms.uOpacity.value = finalAlpha;
    }
  }
}
