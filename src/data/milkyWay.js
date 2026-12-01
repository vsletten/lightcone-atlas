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
 * Generate smooth centerline polylines & anchor label coordinates for all five
 * Reid et al. (2019) Milky Way spiral arms in Earth-centered Galactic spherical
 * coordinates (lDeg, bDeg, distLy) for subtle 3-D reference splines.
 * Note: Zero synthetic/procedural stars are generated — all visible stars come
 * strictly from empirical catalogs (HYG v4.1 / Gaia / Hipparcos / ALS II / Cepheids).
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
