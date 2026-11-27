// ============================================================================
// LIGHTCONE // MILKY WAY 3-D SPIRAL ARCHITECTURE (REID ET AL. 2019, BeSSeL VLBA)
// ============================================================================
// Deterministic Galactocentric model of the Milky Way's central bar, triaxial
// bulge, exponential disk, and five Reid et al. (2019, ApJ 885, 131) VLBA maser
// logarithmic spiral arms, projected into Earth-centered Galactic spherical
// coordinates (lDeg, bDeg, distLy) for seamless rendering in BOTH the 3-D
// Log-Sphere and Comoving views.
//
// Coordinate Convention (matches src/cosmology.js):
//   - Earth / Sun at origin (0, 0, 0); Galactic Center (Sgr A*) at (+R0, 0, 0)
//     where R0 = 26,670 ly (8.178 kpc, GRAVITY 2019 / Reid 2019 = 8.15 kpc).
//   - +X_gal points toward Galactic Center (l = 0°, b = 0°).
//   - +Y_gal points toward Galactic rotation at the Sun (l = 90°, b = 0°).
//   - +Z_gal points toward North Galactic Pole (b = +90°).
//   - Galactocentric azimuth β = 0° points from GC toward Sun (-X_gal) and
//     increases CLOCKWISE viewed from NGP (direction of Galactic rotation):
//       x_gc = -R * cos(β),   y_gc = +R * sin(β)
//       gx   = R0 + x_gc,     gy   = y_gc,        gz = z_gc - Z_sun
//   - Trailing log-spiral equation (Reid et al. 2019, Eq. 1):
//       R(β) = R_ref * exp(-(β - β_ref) * tan(ψ))   with ψ > 0

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export const MILKY_WAY_PARAMS = {
  sunGalactocentricLy: 26670, // 8.178 kpc (GRAVITY Collaboration 2019; Reid 2019 = 8.15 kpc)
  sunGalactocentricKpc: 8.178,
  sunHeightAbovePlaneLy: 65, // ~20 pc north of Galactic midplane (Bennett & Bovy 2019)
  barAngleDeg: 27, // Near bar end in 1st quadrant (l ≈ +27°), Reid 2019 / Wegg et al. 2015
  barHalfLenLy: 14500, // ~4.45 kpc half-length of long Galactic bar
  barMinorHalfLenLy: 4200, // ~1.3 kpc semi-minor bar width
  bulgeRadiusLy: 8500, // ~2.6 kpc triaxial central bulge radius
  diskRadiusLy: 52850, // ~16.2 kpc stellar disk radius (~105,700 ly diameter)
  thinDiskScaleHeightLy: 550, // Young OB/H-II thin disk vertical scale height
  thickDiskScaleHeightLy: 1450, // Older disk vertical thickness
  solarOrbitalSpeedKmS: 236, // Reid et al. (2019) Θ0 = 236 ± 7 km/s
  solarOrbitPeriodMyr: 225, // One Galactic year (~225 Myr)
};

// Five Reid et al. (2019, Table 2) BeSSeL VLBA logarithmic spiral arms.
// Reference radii (R_ref at β_ref) and pitch angles ψ reproduce the real
// observed Galactic longitude tangencies: Norma (l≈328°), Scutum (l≈30°),
// Centaurus (l≈308°), Sagittarius (l≈49°), Carina (l≈285°), Perseus (l≈180°),
// and the Local Orion Spur cradling the Sun (R≈8.26 kpc at β=0°).
export const MILKY_WAY_ARMS = [
  {
    id: 'norma-outer',
    name: 'Norma–Outer Arm',
    shortLabel: 'NORMA–OUTER',
    role: 'major',
    pitchAngleDeg: 11.2,
    refRadiusLy: 39920, // 12.24 kpc Outer arm kink (Reid 2019 Table 2)
    refRadiusKpc: 12.24,
    refBetaDeg: 18,
    betaMinDeg: -65, // Sweeps out to ~52 kly in 3rd quadrant
    betaMaxDeg: 355, // Wraps inward 360° through Norma tangency (l≈328°) to ~12.4 kly
    widthLy: 1850,
    weight: 0.24,
    color: '#5ecbff',
    labelBetaDeg: 42,
    description: 'Major arm tracing from the inner Norma tangency (l ≈ 328°) across the far side of the Galaxy into the distant Outer Arm (12.24 kpc).',
  },
  {
    id: 'scutum-centaurus',
    name: 'Scutum–Centaurus Arm',
    shortLabel: 'SCUTUM–CENTAURUS',
    role: 'major',
    pitchAngleDeg: 12.1,
    refRadiusLy: 16014, // 4.91 kpc Scutum kink (Reid 2019 Table 2)
    refRadiusKpc: 4.91,
    refBetaDeg: 23,
    betaMinDeg: -275, // Wraps around far side as Outer Scutum–Centaurus (OSC) to ~50 kly
    betaMaxDeg: 45, // Anchors cleanly onto the near end of the Galactic Bar (l ≈ 27°)
    widthLy: 1750,
    weight: 0.28,
    color: '#6ea8ff',
    labelBetaDeg: -65,
    description: 'Primary grand-design arm emerging from the near end of the Galactic Bar in Scutum, sweeping past Centaurus (l ≈ 308°) into the Outer Scutum–Centaurus arm.',
  },
  {
    id: 'sagittarius-carina',
    name: 'Sagittarius–Carina Arm',
    shortLabel: 'SAGITTARIUS–CARINA',
    role: 'major',
    pitchAngleDeg: 11.5,
    refRadiusLy: 19700, // 6.04 kpc Sagittarius kink (Reid 2019 Table 2)
    refRadiusKpc: 6.04,
    refBetaDeg: 24,
    betaMinDeg: -245, // Sweeps through Carina (l ≈ 285°) & outer far side
    betaMaxDeg: 105, // Inner Sagittarius wrap toward inner ring
    widthLy: 1550,
    weight: 0.20,
    color: '#7ee0ff',
    labelBetaDeg: -28,
    description: 'Luminous inner spiral arm passing ~5,200 ly sunward of the Galactic Center, hosting the Lagoon, Trifid, Eagle (M16), and Carina (Eta Carinae) nebulae.',
  },
  {
    id: 'perseus',
    name: 'Perseus Arm',
    shortLabel: 'PERSEUS',
    role: 'major',
    pitchAngleDeg: 10.6,
    refRadiusLy: 32290, // 9.90 kpc at β=0° (~8.87 kpc at β=40°, Reid 2019 Table 2)
    refRadiusKpc: 9.90,
    refBetaDeg: 0,
    betaMinDeg: -145, // Trails outward into 3rd quadrant (~50 kly)
    betaMaxDeg: 205, // Traces back to the far end of the Galactic Bar (β ≈ 207°)
    widthLy: 1900,
    weight: 0.22,
    color: '#52e5c5',
    labelBetaDeg: 12,
    description: 'Primary grand-design arm emerging from the far end of the Galactic Bar and sweeping ~6,000 ly outside our Sun toward Cassiopeia, Perseus, and the Crab Nebula.',
  },
  {
    id: 'local-orion',
    name: 'Local (Orion) Spur',
    shortLabel: 'ORION SPUR',
    role: 'spur',
    pitchAngleDeg: 11.4,
    refRadiusLy: 26940, // 8.26 kpc at β=0° (Reid 2019 Table 2) — Sun sits just inside spine!
    refRadiusKpc: 8.26,
    refBetaDeg: 0,
    betaMinDeg: -34, // Extends through Orion, Monoceros & Vela toward Perseus
    betaMaxDeg: 40, // Extends through Cygnus X & Vulpecula toward Sagittarius
    widthLy: 1200,
    weight: 0.06,
    color: '#ffd166',
    labelBetaDeg: 18,
    description: 'Substantial local spiral bridge cradling our Solar System, Orion Nebula (M42), Cygnus X-1, and the Pleiades between the Sagittarius and Perseus arms.',
  },
];

// ============================================================================
// DETERMINISTIC SEEDED PRNG (Mulberry32 + Box-Muller Gaussian)
// ============================================================================
function createRng(seed = 20190885) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nextGaussian(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/**
 * Evaluate exact Reid et al. (2019) log-spiral Galactocentric radius R(β) in ly.
 */
function armRadiusLy(arm, betaDeg) {
  const dBetaRad = (betaDeg - arm.refBetaDeg) * DEG2RAD;
  const tanPsi = Math.tan(arm.pitchAngleDeg * DEG2RAD);
  return arm.refRadiusLy * Math.exp(-dBetaRad * tanPsi);
}

/**
 * Convert Galactocentric Cartesian (x_gc, y_gc, z_gc) [ly] to Earth-centered
 * Galactic spherical (lDeg, bDeg, distLy).
 */
function galactocentricToEarthGalactic(xGc, yGc, zGc) {
  const gx = MILKY_WAY_PARAMS.sunGalactocentricLy + xGc;
  const gy = yGc;
  const gz = zGc - MILKY_WAY_PARAMS.sunHeightAbovePlaneLy;
  const distLy = Math.hypot(gx, gy, gz);
  let lDeg = Math.atan2(gy, gx) * RAD2DEG;
  if (lDeg < 0) lDeg += 360;
  const bDeg = distLy > 1e-6 ? Math.asin(Math.max(-1, Math.min(1, gz / distLy))) * RAD2DEG : 0;
  return { lDeg, bDeg, distLy };
}

/**
 * Subtle observed outer-disk warp (rising slightly toward +Z near l≈90°,
 * dipping toward -Z near l≈270° beyond R > 30 kly; Skowron et al. 2019).
 */
function galacticWarpLy(R, betaDeg) {
  if (R <= 30000) return 0;
  const excess = (R - 30000) / 22850;
  const betaRad = betaDeg * DEG2RAD;
  return 1150 * excess * excess * Math.sin(betaRad);
}

/**
 * Parse hex color string (#rrggbb) into normalized [r, g, b] in [0..1].
 */
function hexToRgb01(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Deterministic generator of Milky Way 3-D stellar / H-II / bar / bulge clouds
 * in Earth-centered Galactic spherical coordinates (lDeg, bDeg, distLy).
 *
 * Returns Float32Arrays: { count, lDeg, bDeg, distLy, r, g, b, size }
 */
export function generateMilkyWayStructure(seedCount = 6500) {
  const count = Math.max(256, Math.floor(seedCount));
  const rng = createRng(0x4d572019); // Fixed deterministic seed ("MW 2019")

  const lDeg = new Float32Array(count);
  const bDeg = new Float32Array(count);
  const distLy = new Float32Array(count);
  const r = new Float32Array(count);
  const g = new Float32Array(count);
  const b = new Float32Array(count);
  const size = new Float32Array(count);

  const {
    barAngleDeg,
    barHalfLenLy,
    barMinorHalfLenLy,
    bulgeRadiusLy,
    diskRadiusLy,
    thinDiskScaleHeightLy,
    thickDiskScaleHeightLy,
  } = MILKY_WAY_PARAMS;

  const barRad = barAngleDeg * DEG2RAD;
  const cosBar = Math.cos(barRad);
  const sinBar = Math.sin(barRad);

  // Partition point budget across astrophysical Milky Way components
  const nBulge = Math.floor(count * 0.11); // Warm nuclear star cluster + triaxial bulge
  const nBar = Math.floor(count * 0.13); // Long 27° Galactic Bar
  const nArms = Math.floor(count * 0.62); // Five Reid 2019 spiral arms + H-II knots
  const nDisk = count - nBulge - nBar - nArms; // Smooth exponential inter-arm disk + halo

  // Precompute normalized cumulative weights for the 5 spiral arms
  const armColors = MILKY_WAY_ARMS.map((arm) => hexToRgb01(arm.color));
  const totalWeight = MILKY_WAY_ARMS.reduce((acc, a) => acc + a.weight, 0);
  const armCumWeights = [];
  let wAcc = 0;
  for (let i = 0; i < MILKY_WAY_ARMS.length; i++) {
    wAcc += MILKY_WAY_ARMS[i].weight / totalWeight;
    armCumWeights.push(wAcc);
  }

  let idx = 0;

  // 1. CENTRAL TRIAXIAL BULGE & NUCLEAR CORE
  for (let i = 0; i < nBulge; i++, idx++) {
    // Power-law concentration toward Sgr A* core
    const radScale = bulgeRadiusLy * Math.pow(rng(), 1.65);
    const theta = rng() * Math.PI * 2;
    const uZ = rng() * 2 - 1;
    const sinPhi = Math.sqrt(Math.max(0, 1 - uZ * uZ));

    // Slightly elongated along bar axis, flattened vertically
    const bx = radScale * sinPhi * Math.cos(theta) * 1.15;
    const by = radScale * sinPhi * Math.sin(theta) * 0.78;
    const bz = radScale * uZ * 0.56;

    // Align major axis along barAngleDeg (near end toward -x_gc, +y_gc)
    const xGc = -(bx * cosBar - by * sinBar);
    const yGc = bx * sinBar + by * cosBar;
    const zGc = bz;

    const sph = galactocentricToEarthGalactic(xGc, yGc, zGc);
    lDeg[idx] = sph.lDeg;
    bDeg[idx] = sph.bDeg;
    distLy[idx] = Math.max(120, sph.distLy);

    // Warm ivory core transitioning to golden-amber bulge giants
    const coreFrac = Math.max(0, 1 - radScale / bulgeRadiusLy);
    r[idx] = 1.0;
    g[idx] = 0.76 + 0.20 * coreFrac + (rng() - 0.5) * 0.06;
    b[idx] = 0.44 + 0.38 * coreFrac + (rng() - 0.5) * 0.06;
    size[idx] = 1.05 + 1.35 * coreFrac + rng() * 0.45;
  }

  // 2. LONG GALACTIC BAR (27° orientation, ~29,000 ly tip-to-tip)
  for (let i = 0; i < nBar; i++, idx++) {
    // Tapered profile along the bar axis
    const along = (rng() * 2 - 1) * barHalfLenLy * Math.pow(rng(), 0.25);
    const taper = Math.max(0.28, 1 - 0.65 * Math.abs(along / barHalfLenLy));
    const across = nextGaussian(rng) * (barMinorHalfLenLy * 0.48 * taper);
    const zGc = nextGaussian(rng) * (1050 * taper);

    // Near end (along > 0) at x_gc = -along*cos(27°), y_gc = +along*sin(27°) -> l ≈ +26°!
    const xGc = -(along * cosBar - across * sinBar);
    const yGc = along * sinBar + across * cosBar;

    const sph = galactocentricToEarthGalactic(xGc, yGc, zGc);
    lDeg[idx] = sph.lDeg;
    bDeg[idx] = sph.bDeg;
    distLy[idx] = Math.max(120, sph.distLy);

    const endBoost = Math.abs(along) / barHalfLenLy;
    r[idx] = 1.0 - 0.04 * endBoost;
    g[idx] = 0.79 - 0.08 * endBoost + (rng() - 0.5) * 0.06;
    b[idx] = 0.50 + 0.14 * endBoost + (rng() - 0.5) * 0.06;
    size[idx] = 0.95 + rng() * 0.75;
  }

  // 3. FIVE REID ET AL. (2019) LOG-SPIRAL ARMS + OB / H-II STAR-FORMING KNOTS
  for (let i = 0; i < nArms; i++, idx++) {
    // Pick spiral arm according to astrophysical mass/luminosity weight
    const pick = rng();
    let armIdx = MILKY_WAY_ARMS.length - 1;
    for (let k = 0; k < armCumWeights.length; k++) {
      if (pick <= armCumWeights[k]) {
        armIdx = k;
        break;
      }
    }
    const arm = MILKY_WAY_ARMS[armIdx];
    const [ar, ag, ab] = armColors[armIdx];

    // Sample azimuth β along arm with gentle radial taper toward outer disk
    let betaDeg = arm.betaMinDeg + rng() * (arm.betaMaxDeg - arm.betaMinDeg);
    let baseR = armRadiusLy(arm, betaDeg);

    // Keep within Galactic stellar disk (retry once if beyond disk edge)
    if (baseR > diskRadiusLy * 0.98) {
      betaDeg = arm.betaMinDeg + (0.25 + 0.75 * rng()) * (arm.betaMaxDeg - arm.betaMinDeg);
      baseR = Math.min(diskRadiusLy * 0.97, armRadiusLy(arm, betaDeg));
    }

    // Reid 2019 intrinsic arm width widens smoothly with Galactocentric radius
    const widthScale = arm.widthLy * (0.68 + 0.55 * (baseR / diskRadiusLy));
    const isHiiKnot = rng() < 0.115; // Rose/magenta H-II nebulae tightly tracing spine
    const isObCluster = !isHiiKnot && rng() < 0.26; // Hot blue OB stars along ridge
    const scatterMult = isHiiKnot ? 0.42 : isObCluster ? 0.62 : 1.08;

    const radialOffset = nextGaussian(rng) * widthScale * scatterMult;
    const R = Math.max(9500, Math.min(diskRadiusLy * 1.03, baseR + radialOffset));
    const betaRad = betaDeg * DEG2RAD;

    const xGc = -R * Math.cos(betaRad);
    const yGc = R * Math.sin(betaRad);
    const hScale = isHiiKnot ? thinDiskScaleHeightLy * 0.48 : isObCluster ? thinDiskScaleHeightLy * 0.75 : thinDiskScaleHeightLy * 1.45;
    const zGc = nextGaussian(rng) * hScale + galacticWarpLy(R, betaDeg);

    const sph = galactocentricToEarthGalactic(xGc, yGc, zGc);

    // Keep Solar Neighborhood (< 95 ly) clean so real nearby stars stand out clearly
    if (sph.distLy < 95) {
      distLy[idx] = 280 + rng() * 650;
      lDeg[idx] = sph.lDeg;
      bDeg[idx] = sph.bDeg * 0.4;
    } else {
      lDeg[idx] = sph.lDeg;
      bDeg[idx] = sph.bDeg;
      distLy[idx] = sph.distLy;
    }

    const outerFade = Math.max(0.55, 1.0 - 0.42 * (R / diskRadiusLy));
    if (isHiiKnot) {
      // Luminous H-alpha / ionized magenta-rose H-II star-forming complex
      r[idx] = Math.min(1, 0.96 + rng() * 0.04);
      g[idx] = 0.36 + rng() * 0.22;
      b[idx] = 0.66 + rng() * 0.20;
      size[idx] = (1.45 + rng() * 1.05) * outerFade;
    } else if (isObCluster) {
      // Crisp blue-white young OB associations
      r[idx] = Math.min(1, 0.58 + 0.30 * ar + rng() * 0.10);
      g[idx] = Math.min(1, 0.78 + 0.16 * ag + rng() * 0.06);
      b[idx] = 1.0;
      size[idx] = (1.05 + rng() * 0.85) * outerFade;
    } else {
      // Spiral arm starlight tinted gently by arm identity
      const mix = 0.52;
      r[idx] = Math.min(1, (0.76 * (1 - mix) + ar * mix) * (0.85 + 0.25 * outerFade));
      g[idx] = Math.min(1, (0.84 * (1 - mix) + ag * mix) * (0.85 + 0.25 * outerFade));
      b[idx] = Math.min(1, (0.96 * (1 - mix) + ab * mix) * (0.85 + 0.25 * outerFade));
      size[idx] = (0.72 + rng() * 0.68) * outerFade;
    }
  }

  // 4. DIFFUSE EXPONENTIAL INTER-ARM DISK & SUBTLE STELLAR HALO
  for (let i = 0; i < nDisk; i++, idx++) {
    const isHalo = rng() < 0.12;
    let R;
    let zGc;
    const betaDeg = rng() * 360 - 180;
    const betaRad = betaDeg * DEG2RAD;

    if (isHalo) {
      // Smooth old spheroidal stellar halo
      R = diskRadiusLy * 0.82 * Math.pow(rng(), 1.35);
      const phi = (rng() - 0.5) * Math.PI;
      zGc = R * Math.sin(phi) * 0.52;
      R = Math.max(2500, R * Math.cos(phi));
    } else {
      // Exponential disk (scale length R_d ≈ 10,500 ly ≈ 3.2 kpc)
      const u = Math.max(1e-5, rng());
      R = Math.min(diskRadiusLy * 1.02, -10500 * Math.log(1 - u * 0.993) + 3200);
      zGc = nextGaussian(rng) * thickDiskScaleHeightLy + galacticWarpLy(R, betaDeg);
    }

    const xGc = -R * Math.cos(betaRad);
    const yGc = R * Math.sin(betaRad);
    const sph = galactocentricToEarthGalactic(xGc, yGc, zGc);

    lDeg[idx] = sph.lDeg;
    bDeg[idx] = sph.bDeg;
    distLy[idx] = Math.max(140, sph.distLy);

    if (isHalo) {
      r[idx] = 0.86 + rng() * 0.12;
      g[idx] = 0.80 + rng() * 0.12;
      b[idx] = 0.66 + rng() * 0.18;
      size[idx] = 0.58 + rng() * 0.55;
    } else {
      const coolTint = rng();
      r[idx] = 0.72 + 0.22 * coolTint;
      g[idx] = 0.78 + 0.14 * coolTint;
      b[idx] = 0.95 - 0.22 * coolTint;
      size[idx] = 0.55 + rng() * 0.58;
    }
  }

  return { count, lDeg, bDeg, distLy, r, g, b, size };
}

/**
 * Generate smooth centerline polylines & anchor label coordinates for all five
 * Reid et al. (2019) Milky Way spiral arms in Earth-centered Galactic spherical
 * coordinates (lDeg, bDeg, distLy) for subtle glowing 3-D arm tracers & labels.
 */
export function generateSpiralArmPolylines(samplesPerArm = 96) {
  const n = Math.max(16, Math.floor(samplesPerArm));
  const { diskRadiusLy } = MILKY_WAY_PARAMS;

  return MILKY_WAY_ARMS.map((arm) => {
    const points = [];
    const lArr = [];
    const bArr = [];
    const dArr = [];

    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const betaDeg = arm.betaMinDeg + t * (arm.betaMaxDeg - arm.betaMinDeg);
      const R = armRadiusLy(arm, betaDeg);
      if (R > diskRadiusLy * 1.01 || R < 8500) continue;

      const betaRad = betaDeg * DEG2RAD;
      const xGc = -R * Math.cos(betaRad);
      const yGc = R * Math.sin(betaRad);
      const zGc = galacticWarpLy(R, betaDeg);
      const sph = galactocentricToEarthGalactic(xGc, yGc, zGc);

      points.push({
        lDeg: sph.lDeg,
        bDeg: sph.bDeg,
        distLy: sph.distLy,
        betaDeg,
        R_ly: R,
      });
      lArr.push(sph.lDeg);
      bArr.push(sph.bDeg);
      dArr.push(sph.distLy);
    }

    // Compute exact label anchor point on the arm spine
    const labelR = Math.min(diskRadiusLy * 0.95, armRadiusLy(arm, arm.labelBetaDeg));
    const labelRad = arm.labelBetaDeg * DEG2RAD;
    const labelSph = galactocentricToEarthGalactic(
      -labelR * Math.cos(labelRad),
      labelR * Math.sin(labelRad),
      galacticWarpLy(labelR, arm.labelBetaDeg)
    );

    return {
      id: arm.id,
      name: arm.name,
      shortLabel: arm.shortLabel,
      role: arm.role,
      color: arm.color,
      pitchAngleDeg: arm.pitchAngleDeg,
      points,
      lDeg: new Float32Array(lArr),
      bDeg: new Float32Array(bArr),
      distLy: new Float32Array(dArr),
      labelPoint: {
        lDeg: labelSph.lDeg,
        bDeg: labelSph.bDeg,
        distLy: labelSph.distLy,
      },
    };
  });
}
