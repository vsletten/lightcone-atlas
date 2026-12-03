// ============================================================================
// LIGHTCONE // EXACT FLRW ΛCDM RELATIVISTIC COSMOLOGY & 4-D METRIC ENGINE
// ============================================================================
// Implements exact numerical integration of the Friedmann-Lemaître-Robertson-Walker
// (FLRW) metric for arbitrary (H0, Omega_m, Omega_Lambda, Omega_r), invertible
// lookback time <-> redshift <-> comoving/proper/luminosity/angular distances,
// astronomical coordinate transforms (ICRS J2000 <-> Galactic <-> Supergalactic),
// continuous logarithmic radial mapping across 16 orders of magnitude,
// and 4-D Spacetime Lightcone projections (Comoving 45° Cone & Proper Teardrop).

export const C_KM_S = 299792.458; // Speed of light in km/s
export const MPC_TO_LY = 3.261563777e6; // Light-years per Megaparsec
export const PC_TO_LY = 3.261563777;
export const AU_TO_LY = 1.58125074e-5;
export const KM_PER_MPC = 3.085677581e19;
export const SEC_PER_GYR = 3.15576e16;
export const T_CMB_0 = 2.7255; // Kelvin (Fixsen 2009 / Planck 2018)

// Cosmological model presets for interactive FLRW Relativity Sandbox
export const COSMOLOGY_PRESETS = {
  planck2018: {
    id: 'planck2018',
    name: 'Planck 2018 ΛCDM',
    shortName: 'PLANCK 2018',
    H0: 67.4,
    Om: 0.315,
    Ol: 0.685,
    Or: 9.15e-5,
    desc: 'Standard flat ΛCDM concordance cosmology (Planck Collaboration VI, 2018). Age 13.80 Gyr.',
  },
  shoes: {
    id: 'shoes',
    name: 'SH0ES Local H₀ (Tension)',
    shortName: 'SH0ES H₀=73',
    H0: 73.04,
    Om: 0.30,
    Ol: 0.70,
    Or: 7.8e-5,
    desc: 'Local Cepheid + Type Ia Supernova distance ladder (Riess et al., 2022). Faster expansion, younger ~12.8 Gyr universe.',
  },
  eds: {
    id: 'eds',
    name: 'Einstein–de Sitter (ΩΛ=0)',
    shortName: 'EINSTEIN-dS',
    H0: 67.4,
    Om: 1.0,
    Ol: 0.0,
    Or: 9.15e-5,
    desc: 'Classic flat matter-only universe with zero dark energy. Decelerating forever; age ~9.67 Gyr.',
  },
  milne: {
    id: 'milne',
    name: 'Empty Milne Coasting',
    shortName: 'MILNE EMPTY',
    H0: 67.4,
    Om: 0.001,
    Ol: 0.0,
    Or: 1e-6,
    desc: 'Negatively curved empty coasting universe (Ωk ≈ 1). Pure linear expansion; no teardrop turnback in comoving.',
  },
};

// Hybrid Heliocentric-Solar + Logarithmic Cosmic radial mapping for 3D LOG-SPHERE:
//   - Inner Solar System (0 .. 52 AU): smooth power-law r = 8.4 * (AU^0.365) -> [0 .. 35.51]
//     gives natural heliocentric orbital spacing (Mercury 6.0, Earth 8.4, Mars 9.8,
//     Jupiter 15.3, Saturn 19.1, Uranus 24.7, Neptune 29.1, Pluto 28.9–34.8) while
//     keeping Earth–Moon compact (1.45 scene units)!
//   - Interstellar -> Observable Horizon (52 AU .. 46.8 Gly): smooth log10 -> [35.51 .. 100.0]
export const LOG_MIN_LY = -8.0; // Legacy reference floor (10^-8 ly)
export const LOG_MAX_LY = 10.67; // ~4.677e10 ly (~46.8 Gly)
export const LOG_SPAN_DECADES = LOG_MAX_LY - LOG_MIN_LY;
export const SCENE_MAX_R = 100.0;

export const SOLAR_BOUNDARY_AU = 52.0; // Covers 100% of Pluto's eccentric orbit (aphelion 49.3 AU)
export const SOLAR_BOUNDARY_LY = SOLAR_BOUNDARY_AU * AU_TO_LY;
export const SOLAR_LOG_BOUNDARY = Math.log10(SOLAR_BOUNDARY_LY); // ~ -3.085
export const SOLAR_SCALE = 8.4;
export const SOLAR_POWER = 0.365;
export const SOLAR_BOUNDARY_R = SOLAR_SCALE * Math.pow(SOLAR_BOUNDARY_AU, SOLAR_POWER); // ~ 35.512
export const COSMIC_LOG_SPAN = LOG_MAX_LY - SOLAR_LOG_BOUNDARY; // ~ 13.755 decades
export const MOON_ORBIT_SCENE_R = 1.45; // Crisp tight lunar orbit around Earth

/**
 * Convert heliocentric distance (AU) directly to 3D Log-Sphere scene radius.
 * Matches lyToLogRadius(au * AU_TO_LY) continuously across the 52 AU boundary.
 */
export function auToSolarSceneRadius(au) {
  if (!Number.isFinite(au) || au <= 0) return 0;
  if (au <= SOLAR_BOUNDARY_AU) {
    return SOLAR_SCALE * Math.pow(au, SOLAR_POWER);
  }
  return lyToLogRadius(au * AU_TO_LY);
}

/**
 * Convert comoving distance (light-years) to 3D Log-Sphere scene radius [0..100].
 * Smooth, strictly monotonic, continuous & invertible from 0 AU to 46.8 Gly.
 */
export function lyToLogRadius(distLy) {
  if (!Number.isFinite(distLy) || distLy <= 0) return 0;
  if (distLy <= SOLAR_BOUNDARY_LY) {
    const au = distLy / AU_TO_LY;
    return SOLAR_SCALE * Math.pow(au, SOLAR_POWER);
  }
  const logD = Math.log10(distLy);
  const t = (logD - SOLAR_LOG_BOUNDARY) / COSMIC_LOG_SPAN;
  return Math.max(
    SOLAR_BOUNDARY_R,
    Math.min(SCENE_MAX_R + 2, SOLAR_BOUNDARY_R + t * (SCENE_MAX_R - SOLAR_BOUNDARY_R))
  );
}

/**
 * Inverse of lyToLogRadius: 3D Log-Sphere scene radius -> distance in light-years.
 */
export function logRadiusToLy(r) {
  if (!Number.isFinite(r) || r <= 0) return 0;
  if (r <= SOLAR_BOUNDARY_R) {
    const au = Math.pow(r / SOLAR_SCALE, 1 / SOLAR_POWER);
    return au * AU_TO_LY;
  }
  const clamped = Math.min(SCENE_MAX_R * 1.05, r);
  const t = (clamped - SOLAR_BOUNDARY_R) / (SCENE_MAX_R - SOLAR_BOUNDARY_R);
  const logD = SOLAR_LOG_BOUNDARY + t * COSMIC_LOG_SPAN;
  return Math.pow(10, logD);
}

/**
 * Convert comoving distance in light-years to normalized [0..1] log scale.
 */
export function lyToLogNorm(distLy) {
  return Math.max(0, Math.min(1, lyToLogRadius(distLy) / SCENE_MAX_R));
}

// ============================================================================
// ASTRONOMICAL COORDINATE TRANSFORMS (ICRS J2000 <-> GALACTIC <-> SUPERGALACTIC)
// ============================================================================
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

// Exact IAU / Hipparcos J2000 Equatorial -> Galactic rotation matrix
// (North Galactic Pole: RA=192.85948°, Dec=+27.12825°, l_NCP=122.93192°)
const EQ_TO_GAL = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.4448296300, 0.7469822445],
  [-0.8676661490, -0.1980763734, 0.4559837762],
];

// Exact Galactic -> Supergalactic rotation matrix (de Vaucouleurs)
// North Supergalactic Pole: l = 47.37°, b = +6.32°; SGL=0 at l=137.37°, b=0°
const GAL_TO_SGAL = [
  [-0.7357425748, 0.6772612964, 0.0],
  [-0.0745537784, -0.0809914713, 0.9939225904],
  [0.6731453021, 0.7312711658, 0.1100812622],
];

/**
 * Convert Equatorial J2000 (raDeg, decDeg) to unit vector in Equatorial Cartesian.
 */
export function eqToUnitVec(raDeg, decDeg) {
  const ra = raDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const cosDec = Math.cos(dec);
  return [cosDec * Math.cos(ra), cosDec * Math.sin(ra), Math.sin(dec)];
}

/**
 * Convert Equatorial J2000 (raDeg, decDeg) to Galactic (lDeg, bDeg) and Galactic unit vector [gx, gy, gz].
 * Galactic convention: +X toward Galactic Center (Sgr A*, l=0, b=0), +Y toward l=90°, +Z toward NGP (b=+90°).
 */
export function eqToGalactic(raDeg, decDeg) {
  const [ex, ey, ez] = eqToUnitVec(raDeg, decDeg);
  const gx = EQ_TO_GAL[0][0] * ex + EQ_TO_GAL[0][1] * ey + EQ_TO_GAL[0][2] * ez;
  const gy = EQ_TO_GAL[1][0] * ex + EQ_TO_GAL[1][1] * ey + EQ_TO_GAL[1][2] * ez;
  const gz = EQ_TO_GAL[2][0] * ex + EQ_TO_GAL[2][1] * ey + EQ_TO_GAL[2][2] * ez;
  let l = Math.atan2(gy, gx) * RAD2DEG;
  if (l < 0) l += 360;
  const b = Math.asin(Math.max(-1, Math.min(1, gz))) * RAD2DEG;
  return { l, b, x: gx, y: gy, z: gz };
}

/**
 * Convert Galactic (lDeg, bDeg) back to Equatorial J2000 (raDeg, decDeg) using transpose of EQ_TO_GAL.
 */
export function galacticToEq(lDeg, bDeg) {
  const l = lDeg * DEG2RAD;
  const b = bDeg * DEG2RAD;
  const cosB = Math.cos(b);
  const gx = cosB * Math.cos(l);
  const gy = cosB * Math.sin(l);
  const gz = Math.sin(b);
  const ex = EQ_TO_GAL[0][0] * gx + EQ_TO_GAL[1][0] * gy + EQ_TO_GAL[2][0] * gz;
  const ey = EQ_TO_GAL[0][1] * gx + EQ_TO_GAL[1][1] * gy + EQ_TO_GAL[2][1] * gz;
  const ez = EQ_TO_GAL[0][2] * gx + EQ_TO_GAL[1][2] * gy + EQ_TO_GAL[2][2] * gz;
  let ra = Math.atan2(ey, ex) * RAD2DEG;
  if (ra < 0) ra += 360;
  const dec = Math.asin(Math.max(-1, Math.min(1, ez))) * RAD2DEG;
  return { ra, dec };
}

/**
 * Convert Galactic unit vector [gx, gy, gz] to Supergalactic (sgl, sgb) and unit vector.
 */
export function galacticToSupergalactic(gx, gy, gz) {
  const sx = GAL_TO_SGAL[0][0] * gx + GAL_TO_SGAL[0][1] * gy + GAL_TO_SGAL[0][2] * gz;
  const sy = GAL_TO_SGAL[1][0] * gx + GAL_TO_SGAL[1][1] * gy + GAL_TO_SGAL[1][2] * gz;
  const sz = GAL_TO_SGAL[2][0] * gx + GAL_TO_SGAL[2][1] * gy + GAL_TO_SGAL[2][2] * gz;
  let sgl = Math.atan2(sy, sx) * RAD2DEG;
  if (sgl < 0) sgl += 360;
  const sgb = Math.asin(Math.max(-1, Math.min(1, sz))) * RAD2DEG;
  return { sgl, sgb, x: sx, y: sy, z: sz };
}

/**
 * Convert an Equatorial ICRS J2000 Cartesian vector [ex, ey, ez] into a Three.js
 * Y-up unit direction vector in the active coordinate frame ('galactic' | 'equatorial' | 'supergalactic').
 */
export function eqVecToThreeDir(ex, ey, ez, frame = 'galactic') {
  const len = Math.hypot(ex, ey, ez);
  if (len < 1e-12) return [1, 0, 0];
  const ux = ex / len;
  const uy = ey / len;
  const uz = ez / len;
  if (frame === 'equatorial') {
    return [ux, uz, -uy];
  }
  const gx = EQ_TO_GAL[0][0] * ux + EQ_TO_GAL[0][1] * uy + EQ_TO_GAL[0][2] * uz;
  const gy = EQ_TO_GAL[1][0] * ux + EQ_TO_GAL[1][1] * uy + EQ_TO_GAL[1][2] * uz;
  const gz = EQ_TO_GAL[2][0] * ux + EQ_TO_GAL[2][1] * uy + EQ_TO_GAL[2][2] * uz;
  if (frame === 'supergalactic') {
    const sg = galacticToSupergalactic(gx, gy, gz);
    return [sg.x, sg.z, -sg.y];
  }
  return [gx, gz, -gy];
}

/**
 * Convert sky coordinates (raDeg, decDeg) to Three.js Y-up unit vector in chosen frame ('galactic' | 'equatorial' | 'supergalactic').
 * Three.js Y-up mapping: +X = frame X, +Y = frame Z (North Pole UP!), +Z = -frame Y (right-handed sky orientation).
 */
export function skyToThreeUnit(raDeg, decDeg, frame = 'galactic') {
  if (frame === 'equatorial') {
    const [ex, ey, ez] = eqToUnitVec(raDeg, decDeg);
    return [ex, ez, -ey];
  }
  const g = eqToGalactic(raDeg, decDeg);
  if (frame === 'supergalactic') {
    const sg = galacticToSupergalactic(g.x, g.y, g.z);
    return [sg.x, sg.z, -sg.y];
  }
  // Default: Galactic frame — Milky Way disk lies flat in horizontal XZ plane, NGP is +Y!
  return [g.x, g.z, -g.y];
}

/**
 * Convert Galactic (lDeg, bDeg) directly to Three.js Y-up unit vector in chosen frame.
 */
export function galacticDegToThreeUnit(lDeg, bDeg, frame = 'galactic') {
  if (frame === 'galactic') {
    const l = lDeg * DEG2RAD;
    const b = bDeg * DEG2RAD;
    const cb = Math.cos(b);
    const gx = cb * Math.cos(l);
    const gy = cb * Math.sin(l);
    const gz = Math.sin(b);
    return [gx, gz, -gy];
  }
  const { ra, dec } = galacticToEq(lDeg, bDeg);
  return skyToThreeUnit(ra, dec, frame);
}

// ============================================================================
// EXACT FLRW COSMOLOGY ENGINE CLASS (LOOKUP-ACCELERATED + LIVE SANDBOXABLE)
// ============================================================================
export class CosmologyEngine {
  constructor(params = COSMOLOGY_PRESETS.planck2018) {
    this.setParams(params);
  }

  setParams({ H0 = 67.4, Om = 0.315, Ol = 0.685, Or = 9.15e-5, name = 'Custom FLRW', id = 'custom' } = {}) {
    this.id = id;
    this.name = name;
    this.H0 = Math.max(20, Math.min(120, Number(H0) || 67.4));
    this.Om = Math.max(0.0005, Math.min(2.0, Number(Om) || 0.315));
    this.Ol = Math.max(-0.5, Math.min(1.5, Number(Ol)));
    this.Or = Math.max(1e-7, Number(Or) || 9.15e-5);
    this.Ok = 1.0 - this.Om - this.Ol - this.Or;

    // Hubble distance d_H = c / H0 (Mpc) and Hubble time t_H = 1 / H0 (Gyr)
    this.dH_Mpc = C_KM_S / this.H0;
    this.dH_Gly = (this.dH_Mpc * MPC_TO_LY) / 1e9;
    this.tH_Gyr = KM_PER_MPC / (this.H0 * SEC_PER_GYR);

    this._buildLookupTables();
  }

  /**
   * Dimensionless Hubble parameter E(z) = H(z) / H0
   */
  E(z) {
    const zp1 = 1 + z;
    const zp1_2 = zp1 * zp1;
    const zp1_3 = zp1_2 * zp1;
    const zp1_4 = zp1_2 * zp1_2;
    const val = this.Or * zp1_4 + this.Om * zp1_3 + this.Ok * zp1_2 + this.Ol;
    return Math.sqrt(Math.max(1e-10, val));
  }

  /**
   * Build high-resolution log-spaced lookup table from z = 0 to z = 1e5
   * so all queries (forward AND inverse) run in O(log N) microseconds!
   */
  _buildLookupTables() {
    const N = 640;
    const zGrid = new Float64Array(N);
    const dcGrid = new Float64Array(N); // Comoving radial distance in Mpc
    const tlGrid = new Float64Array(N); // Lookback time in Gyr

    // Smooth non-linear spacing: fine at low-z (0..0.1), medium (0.1..20), log to 1e5
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      if (i === 0) {
        zGrid[i] = 0;
      } else {
        // log10(1 + z) from 0 to 5
        const log1p = 5.0 * Math.pow(u, 1.55);
        zGrid[i] = Math.pow(10, log1p) - 1;
      }
    }

    // Simpson's rule integration between adjacent grid points
    let dcAcc = 0;
    let tlAcc = 0;
    for (let i = 1; i < N; i++) {
      const z0 = zGrid[i - 1];
      const z1 = zGrid[i];
      const zm = 0.5 * (z0 + z1);
      const dz = z1 - z0;

      const fDc0 = 1 / this.E(z0);
      const fDcM = 1 / this.E(zm);
      const fDc1 = 1 / this.E(z1);
      dcAcc += (dz / 6) * (fDc0 + 4 * fDcM + fDc1);

      const fTl0 = 1 / ((1 + z0) * this.E(z0));
      const fTlM = 1 / ((1 + zm) * this.E(zm));
      const fTl1 = 1 / ((1 + z1) * this.E(z1));
      tlAcc += (dz / 6) * (fTl0 + 4 * fTlM + fTl1);

      dcGrid[i] = dcAcc * this.dH_Mpc;
      tlGrid[i] = tlAcc * this.tH_Gyr;
    }

    this._zGrid = zGrid;
    this._dcGrid = dcGrid;
    this._tlGrid = tlGrid;

    // Universe age (t_LB as z -> inf), Particle Horizon, CMB distance, Event Horizon
    this.ageGyr = tlGrid[N - 1];
    this.particleHorizonMpc = dcGrid[N - 1];
    this.particleHorizonGly = (this.particleHorizonMpc * MPC_TO_LY) / 1e9;
    this.cmbComovingGly = (this.comovingDistanceMpc(1089.8) * MPC_TO_LY) / 1e9;
    this.cmbLookbackGyr = this.lookbackTimeGyr(1089.8);
    this.eventHorizonGly = this._computeEventHorizonGly();
    this.hubbleSphereZ = this._findHubbleSphereZ();
  }

  _computeEventHorizonGly() {
    // d_event(now) = c * int_0^inf dt / a(t) = dH * int_1^inf da / (a^2 * E(a))
    if (this.Ol <= 0.001) return Infinity; // No cosmic event horizon without dark energy
    const steps = 300;
    // Transform a = 1 / u, u in (0, 1], da = -du / u^2 -> int_0^1 du / E(a=1/u)
    // E(a) = sqrt(Or/a^4 + Om/a^3 + Ok/a^2 + Ol) = sqrt(Or u^4 + Om u^3 + Ok u^2 + Ol)
    let acc = 0;
    const du = 1 / steps;
    const f = (u) => {
      const val = this.Or * u ** 4 + this.Om * u ** 3 + this.Ok * u ** 2 + this.Ol;
      return 1 / Math.sqrt(Math.max(1e-10, val));
    };
    for (let i = 0; i < steps; i++) {
      const u0 = i * du;
      const u1 = (i + 1) * du;
      acc += (du / 6) * (f(u0) + 4 * f(0.5 * (u0 + u1)) + f(u1));
    }
    return (acc * this.dH_Mpc * MPC_TO_LY) / 1e9;
  }

  _findHubbleSphereZ() {
    // Redshift where recession velocity v_rec(now) = H0 * d_C(z) equals c (i.e. d_C(z) = d_H)
    return this.zFromComovingMpc(this.dH_Mpc);
  }

  _interp(gridX, gridY, x) {
    const n = gridX.length;
    if (x <= gridX[0]) return gridY[0];
    if (x >= gridX[n - 1]) return gridY[n - 1];
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (gridX[mid] <= x) lo = mid;
      else hi = mid;
    }
    const span = gridX[hi] - gridX[lo];
    const t = span > 0 ? (x - gridX[lo]) / span : 0;
    return gridY[lo] + t * (gridY[hi] - gridY[lo]);
  }

  /**
   * Comoving line-of-sight distance χ(z) in Mpc.
   */
  comovingDistanceMpc(z) {
    if (!Number.isFinite(z) || z <= 0) return 0;
    return this._interp(this._zGrid, this._dcGrid, z);
  }

  /**
   * Transverse comoving distance d_M(z) in Mpc (accounts for spatial curvature Ωk).
   */
  transverseComovingMpc(z) {
    const dc = this.comovingDistanceMpc(z);
    if (Math.abs(this.Ok) < 1e-5) return dc;
    const sqrtOk = Math.sqrt(Math.abs(this.Ok));
    const arg = (sqrtOk * dc) / this.dH_Mpc;
    if (this.Ok > 0) return (this.dH_Mpc / sqrtOk) * Math.sinh(arg);
    return (this.dH_Mpc / sqrtOk) * Math.sin(arg);
  }

  /**
   * Angular diameter distance d_A(z) = d_M(z) / (1 + z) in Mpc.
   * For a flat universe, d_A(z) equals the PROPER DISTANCE WHEN THE PHOTON WAS EMITTED!
   * Famously peaks around z ≈ 1.6 (~5.8 Gly) and then SHRINKS for higher z!
   */
  angularDiameterMpc(z) {
    if (!Number.isFinite(z) || z <= 0) return 0;
    return this.transverseComovingMpc(z) / (1 + z);
  }

  /**
   * Luminosity distance d_L(z) = d_M(z) * (1 + z) in Mpc.
   */
  luminosityDistanceMpc(z) {
    if (!Number.isFinite(z) || z <= 0) return 0;
    return this.transverseComovingMpc(z) * (1 + z);
  }

  /**
   * Lookback time t_LB(z) in Gyr.
   */
  lookbackTimeGyr(z) {
    if (!Number.isFinite(z) || z <= 0) return 0;
    return this._interp(this._zGrid, this._tlGrid, z);
  }

  /**
   * Invert comoving distance (Mpc) -> redshift z.
   */
  zFromComovingMpc(dcMpc) {
    if (!Number.isFinite(dcMpc) || dcMpc <= 0) return 0;
    return this._interp(this._dcGrid, this._zGrid, dcMpc);
  }

  /**
   * Invert lookback time (Gyr) -> redshift z.
   */
  zFromLookbackGyr(tlGyr) {
    if (!Number.isFinite(tlGyr) || tlGyr <= 0) return 0;
    return this._interp(this._tlGrid, this._zGrid, Math.min(this.ageGyr, tlGyr));
  }

  /**
   * Complete relativistic 4-D cosmological state from either redshift `z` OR local `distLy`.
   * Handles both Solar-System/Galactic objects (where peculiar velocity dominates over Hubble flow)
   * and cosmological objects cleanly!
   */
  describePoint({ z = null, distLy = null } = {}) {
    let effZ = 0;
    let comovingLy = 0;
    let properEmitLy = 0;
    let luminosityLy = 0;
    let lookbackYr = 0;

    if (z !== null && Number.isFinite(z) && z > 0.002) {
      effZ = z;
      const dcMpc = this.comovingDistanceMpc(effZ);
      const daMpc = this.angularDiameterMpc(effZ);
      const dlMpc = this.luminosityDistanceMpc(effZ);
      comovingLy = dcMpc * MPC_TO_LY;
      properEmitLy = daMpc * MPC_TO_LY;
      luminosityLy = dlMpc * MPC_TO_LY;
      lookbackYr = this.lookbackTimeGyr(effZ) * 1e9;
    } else if (distLy !== null && Number.isFinite(distLy) && distLy >= 0) {
      comovingLy = distLy;
      if (distLy > 5e6) {
        // Above ~5 Mly, compute consistent Hubble-flow redshift
        const dcMpc = distLy / MPC_TO_LY;
        effZ = this.zFromComovingMpc(dcMpc);
        properEmitLy = this.angularDiameterMpc(effZ) * MPC_TO_LY;
        luminosityLy = this.luminosityDistanceMpc(effZ) * MPC_TO_LY;
        lookbackYr = this.lookbackTimeGyr(effZ) * 1e9;
      } else {
        // Local universe (< 5 Mly): Euclidean light travel time
        effZ = z !== null && Number.isFinite(z) ? z : (distLy / (this.dH_Mpc * MPC_TO_LY));
        properEmitLy = distLy;
        luminosityLy = distLy;
        lookbackYr = distLy; // 1 light-year = 1 year lookback
      }
    }

    const scaleFactor = 1 / (1 + Math.max(0, effZ));
    const lookbackGyr = lookbackYr / 1e9;
    const universeAgeGyr = Math.max(0, this.ageGyr - lookbackGyr);
    const comovingMpc = comovingLy / MPC_TO_LY;
    const comovingGly = comovingLy / 1e9;
    const properEmitGly = properEmitLy / 1e9;
    const luminosityGly = luminosityLy / 1e9;

    // Present-day recession velocity v_rec(now) / c = H0 * d_C / c = d_C / d_H
    const recessionVoverC = comovingMpc / this.dH_Mpc;
    // Recession velocity AT EMISSION v_rec(emit) / c = H(z) * d_proper(emit) / c
    const hubbleAtZ = this.H0 * this.E(Math.max(0, effZ));
    const recessionEmitVoverC = (hubbleAtZ * (properEmitLy / MPC_TO_LY)) / C_KM_S;
    const cmbTempK = T_CMB_0 * (1 + Math.max(0, effZ));

    return {
      z: effZ,
      scaleFactor,
      lookbackYr,
      lookbackGyr,
      universeAgeGyr,
      comovingLy,
      comovingMpc,
      comovingGly,
      properEmitLy,
      properEmitGly,
      luminosityLy,
      luminosityGly,
      recessionVoverC,
      recessionEmitVoverC,
      hubbleAtZ,
      cmbTempK,
      beyondHubbleSphere: recessionVoverC > 1.0,
      beyondEventHorizon: Number.isFinite(this.eventHorizonGly) && comovingGly > this.eventHorizonGly,
      logRadius: lyToLogRadius(comovingLy),
    };
  }

  /**
   * Sample expansion history a(t) from Big Bang (t=0) into the future (t=28 Gyr)
   * for the EXPANSION diagnostic chart & Relativity Lab!
   */
  sampleExpansionHistory(numPast = 70, numFuture = 40) {
    const pts = [];
    // Past: z from 1000 down to 0
    for (let i = 0; i < numPast; i++) {
      const u = i / (numPast - 1);
      const z = i === numPast - 1 ? 0 : Math.pow(10, 3.0 * (1 - u)) - 1;
      const a = 1 / (1 + z);
      const t = this.ageGyr - this.lookbackTimeGyr(z);
      const ez2 = this.E(z) ** 2;
      const zp1 = 1 + z;
      pts.push({
        tGyr: t,
        a,
        z,
        omFrac: (this.Om * zp1 ** 3) / ez2,
        olFrac: this.Ol / ez2,
        orFrac: (this.Or * zp1 ** 4) / ez2,
      });
    }
    // Future: integrate dt = da / (a * H0 * E(a)) for a from 1.0 up to 3.5
    let tFut = this.ageGyr;
    const aMax = 3.5;
    const da = (aMax - 1.0) / numFuture;
    for (let i = 1; i <= numFuture; i++) {
      const a0 = 1.0 + (i - 1) * da;
      const a1 = 1.0 + i * da;
      const am = 0.5 * (a0 + a1);
      const f = (a) => {
        const val = this.Or / a ** 4 + this.Om / a ** 3 + this.Ok / a ** 2 + this.Ol;
        if (val <= 1e-6) return 0;
        return 1 / (a * Math.sqrt(val));
      };
      const dt = (da / 6) * (f(a0) + 4 * f(am) + f(a1)) * this.tH_Gyr;
      if (dt <= 0) break;
      tFut += dt;
      const val = this.Or / a1 ** 4 + this.Om / a1 ** 3 + this.Ok / a1 ** 2 + this.Ol;
      pts.push({
        tGyr: tFut,
        a: a1,
        z: 1 / a1 - 1,
        omFrac: (this.Om / a1 ** 3) / Math.max(1e-6, val),
        olFrac: this.Ol / Math.max(1e-6, val),
        orFrac: (this.Or / a1 ** 4) / Math.max(1e-6, val),
      });
    }
    return pts;
  }
}

// ============================================================================
// HUMAN-READABLE COSMIC FORMATTING HELPERS
// ============================================================================

export function formatDistanceLy(ly) {
  if (!Number.isFinite(ly) || ly <= 0) return '0 ly';
  if (ly < 1e-4) {
    // AU or light-minutes
    const au = ly / AU_TO_LY;
    if (au < 0.05) {
      const km = au * 1.4959787e8;
      return `${(km / 1e3).toFixed(0)}k km`;
    }
    return `${au.toFixed(au < 10 ? 2 : 1)} AU`;
  }
  if (ly < 0.1) {
    const au = ly / AU_TO_LY;
    return `${au.toFixed(0)} AU`;
  }
  if (ly < 1e3) return `${ly < 10 ? ly.toFixed(2) : ly < 100 ? ly.toFixed(1) : Math.round(ly)} ly`;
  if (ly < 1e6) return `${(ly / 1e3).toFixed(ly < 1e4 ? 2 : 1)} kly`;
  if (ly < 1e9) return `${(ly / 1e6).toFixed(ly < 1e7 ? 2 : 1)} Mly`;
  return `${(ly / 1e9).toFixed(ly < 1e10 ? 2 : 1)} Gly`;
}

export function formatLookbackYr(yr) {
  if (!Number.isFinite(yr) || yr <= 0) return 'NOW';
  if (yr < 1 / 365.25) {
    const mins = yr * 525960;
    if (mins < 2) return `${(mins * 60).toFixed(1)} sec`;
    if (mins < 120) return `${mins.toFixed(1)} min`;
    return `${(mins / 60).toFixed(1)} hr`;
  }
  if (yr < 1) return `${(yr * 365.25).toFixed(1)} d`;
  if (yr < 1e3) return `${yr < 10 ? yr.toFixed(2) : yr < 100 ? yr.toFixed(1) : Math.round(yr)} yr`;
  if (yr < 1e6) return `${(yr / 1e3).toFixed(yr < 1e4 ? 2 : 1)} kyr`;
  if (yr < 1e9) return `${(yr / 1e6).toFixed(yr < 1e7 ? 2 : 1)} Myr`;
  return `${(yr / 1e9).toFixed(2)} Gyr`;
}

export function formatRedshift(z) {
  if (!Number.isFinite(z) || z <= 0) return '0.000';
  if (z < 0.0001) return z.toExponential(1);
  if (z < 0.1) return z.toFixed(4);
  if (z < 10) return z.toFixed(3);
  if (z < 100) return z.toFixed(2);
  if (z < 1e4) return z.toFixed(1);
  return z.toExponential(1);
}

export function formatRA(raDeg) {
  const norm = ((raDeg % 360) + 360) % 360;
  const totalSec = (norm / 15) * 3600;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function formatDec(decDeg) {
  const sign = decDeg >= 0 ? '+' : '−';
  const abs = Math.abs(decDeg);
  const d = Math.floor(abs);
  const m = Math.floor((abs - d) * 60);
  const s = Math.floor(((abs - d) * 60 - m) * 60);
  return `${sign}${String(d).padStart(2, '0')}° ${String(m).padStart(2, '0')}' ${String(s).padStart(2, '0')}"`;
}

/**
 * Physically-grounded B-V Color Index -> RGB [0..1] (Ballesteros / Mitchell blackbody ramp).
 */
export function bvToRgb(bv = 0.65) {
  const ci = Math.max(-0.4, Math.min(2.0, Number.isFinite(bv) ? bv : 0.65));
  let r = 1, g = 1, b = 1;
  if (ci < 0.0) {
    const t = (ci + 0.4) / 0.4;
    r = 0.60 + 0.40 * t;
    g = 0.74 + 0.26 * t;
    b = 1.0;
  } else if (ci < 0.4) {
    const t = ci / 0.4;
    r = 0.92 + 0.08 * t;
    g = 0.95 + 0.05 * t;
    b = 1.0 - 0.06 * t;
  } else if (ci < 0.8) {
    const t = (ci - 0.4) / 0.4;
    r = 1.0;
    g = 0.96 - 0.14 * t;
    b = 0.94 - 0.34 * t;
  } else if (ci < 1.4) {
    const t = (ci - 0.8) / 0.6;
    r = 1.0;
    g = 0.82 - 0.28 * t;
    b = 0.60 - 0.36 * t;
  } else {
    const t = (ci - 1.4) / 0.6;
    r = 1.0;
    g = 0.54 - 0.24 * t;
    b = 0.24 - 0.14 * t;
  }
  return [r, g, b];
}

/**
 * Cosmological Redshift z -> Spectral Doppler/Relativistic Color RGB [0..1]
 * Local (z≈0) -> cool ice-blue/cyan; Cosmic Noon (z≈2) -> warm gold;
 * Reionization (z≈7) -> fiery orange; Cosmic Dawn (z≈14) -> deep JWST crimson; CMB -> violet-crimson!
 */
export function redshiftToRgb(z) {
  const u = Math.max(0, Math.min(1, Math.log10(1 + Math.max(0, z) * 6) / Math.log10(1 + 15 * 6)));
  // Multi-stop astrophysical gradient: #45d8ff -> #58f6c4 -> #ffd166 -> #ff7b3a -> #ff2e63
  const stops = [
    [0.00, [0.27, 0.85, 1.00]],
    [0.24, [0.35, 0.96, 0.77]],
    [0.52, [1.00, 0.82, 0.40]],
    [0.78, [1.00, 0.48, 0.23]],
    [1.00, [1.00, 0.18, 0.39]],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (u <= stops[i][0]) {
      const [u0, c0] = stops[i - 1];
      const [u1, c1] = stops[i];
      const t = (u - u0) / (u1 - u0);
      return [
        c0[0] + (c1[0] - c0[0]) * t,
        c0[1] + (c1[1] - c0[1]) * t,
        c0[2] + (c1[2] - c0[2]) * t,
      ];
    }
  }
  return stops[stops.length - 1][1];
}

/**
 * Piecewise 4-D Timeline Scrub Mapping: u in [0, 1] <-> Lookback Time (years)
 * Gives smooth control over ALL 16 orders of magnitude AND generous precision in
 * the rich extragalactic / Cosmic Dawn / CMB regimes!
 *   u = 0.00 -> 0 yr (NOW)
 *   u = 0.12 -> 100 yr (Solar Neighborhood)
 *   u = 0.24 -> 50 kyr (Milky Way)
 *   u = 0.38 -> 200 Myr (Local Group & Laniakea)
 *   u = 0.56 -> 3.0 Gyr (Cosmic Web & Solar System history)
 *   u = 0.76 -> 10.5 Gyr (Cosmic Noon z~2)
 *   u = 0.88 -> 13.0 Gyr (Reionization z~7.5)
 *   u = 0.95 -> 13.55 Gyr (JWST Cosmic Dawn z~14.4)
 *   u = 1.00 -> 13.797 Gyr (CMB / Big Bang)
 */
const TIMELINE_KNOTS = [
  [0.00, 0],
  [0.06, 1],          // 1 yr (Oort/Voyager)
  [0.14, 1e3],        // 1 kyr (Orion)
  [0.24, 1e5],        // 100 kyr (Milky Way)
  [0.36, 5e7],        // 50 Myr (Virgo / M87*)
  [0.48, 1e9],        // 1 Gyr (Cosmic Web)
  [0.64, 5e9],        // 5 Gyr (Pre-Solar)
  [0.78, 10.5e9],     // 10.5 Gyr (Cosmic Noon)
  [0.89, 13.0e9],     // 13.0 Gyr (Reionization)
  [0.955, 13.55e9],   // 13.55 Gyr (JWST Cosmic Dawn)
  [1.00, 13.797e9],   // 13.797 Gyr (CMB / Big Bang)
];

export function timelineNormToLookbackYr(u, ageGyr = 13.797) {
  const clamped = Math.max(0, Math.min(1, u));
  const scale = ageGyr / 13.797;
  for (let i = 1; i < TIMELINE_KNOTS.length; i++) {
    const [u0, y0] = TIMELINE_KNOTS[i - 1];
    const [u1, y1] = TIMELINE_KNOTS[i];
    if (clamped <= u1) {
      const f = (clamped - u0) / (u1 - u0);
      // Log-interp for the early logarithmic decades, linear for Gyr cosmic epochs
      if (y0 > 0 && y1 / y0 > 20) {
        return Math.pow(10, Math.log10(y0) + f * (Math.log10(y1) - Math.log10(y0))) * scale;
      }
      return (y0 + f * (y1 - y0)) * scale;
    }
  }
  return ageGyr * 1e9;
}

export function lookbackYrToTimelineNorm(yr, ageGyr = 13.797) {
  if (!Number.isFinite(yr) || yr <= 0) return 0;
  const normYr = yr * (13.797 / Math.max(1, ageGyr));
  for (let i = 1; i < TIMELINE_KNOTS.length; i++) {
    const [u0, y0] = TIMELINE_KNOTS[i - 1];
    const [u1, y1] = TIMELINE_KNOTS[i];
    if (normYr <= y1) {
      let f = 0;
      if (y0 > 0 && y1 / y0 > 20) {
        f = (Math.log10(Math.max(y0, normYr)) - Math.log10(y0)) / (Math.log10(y1) - Math.log10(y0));
      } else {
        f = (normYr - y0) / Math.max(1e-9, y1 - y0);
      }
      return Math.max(0, Math.min(1, u0 + f * (u1 - u0)));
    }
  }
  return 1.0;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const defaultCosmology = new CosmologyEngine(COSMOLOGY_PRESETS.planck2018);
