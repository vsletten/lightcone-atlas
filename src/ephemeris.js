// ============================================================================
// LIGHTCONE // LIVE NASA JPL KEPLERIAN EPHEMERIS & MEEUS LUNAR ORBIT ENGINE
// ============================================================================
// Computes real-time 3-D heliocentric & geocentric J2000 positions and exact
// Keplerian orbital ellipses for all major Solar System bodies (Sun, Mercury,
// Venus, Earth, Moon, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto) for any
// JavaScript Date (defaults to live current UT).
//
// Primary Authoritative Sources:
//   - Standish, E. M. (1992/2006), NASA JPL Solar System Dynamics,
//     "Keplerian Elements for Approximate Positions of the Major Planets"
//     Table 1 (1800 AD – 2050 AD, J2000 ecliptic frame + outer-planet
//     secular perturbation terms b, c, s, f for Jupiter through Pluto).
//   - Meeus, J. (1998), "Astronomical Algorithms" (2nd ed.), Ch. 47
//     truncated ELP-2000/82 analytical lunar orbit for Earth's Moon.

import { AU_TO_LY } from './cosmology.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const OBLIQUITY_J2000_RAD = 23.4392911 * DEG2RAD;
const COS_OBL = Math.cos(OBLIQUITY_J2000_RAD);
const SIN_OBL = Math.sin(OBLIQUITY_J2000_RAD);

// ============================================================================
// NASA JPL TABLE 1 KEPLERIAN ELEMENTS (J2000.0, RATES PER JULIAN CENTURY)
// Columns: a (AU), e, I (deg), L (deg), varpi (deg), Omega (deg)
// Extra perturbation terms (b, c, s, f) apply to Jupiter–Pluto for M(T)
// ============================================================================
export const JPL_PLANET_ELEMENTS = {
  mercury: {
    a0: 0.38709927, aDot: 0.00000037,
    e0: 0.20563593, eDot: 0.00001906,
    I0: 7.00497902, IDot: -0.00594749,
    L0: 252.25032350, LDot: 149472.67411175,
    wBar0: 77.45779628, wBarDot: 0.16047689,
    O0: 48.33076593, ODot: -0.12534081,
    color: '#b8b2a6',
    periodDays: 87.969,
  },
  venus: {
    a0: 0.72333566, aDot: 0.00000390,
    e0: 0.00677672, eDot: -0.00004107,
    I0: 3.39467605, IDot: -0.00078890,
    L0: 181.97909950, LDot: 58517.81538729,
    wBar0: 131.60246718, wBarDot: 0.00268329,
    O0: 76.67984255, ODot: -0.27769418,
    color: '#f5d08a',
    periodDays: 224.701,
  },
  earth: {
    a0: 1.00000261, aDot: 0.00000562,
    e0: 0.01671123, eDot: -0.00004392,
    I0: -0.00001531, IDot: -0.01294668,
    L0: 100.46457166, LDot: 35999.37244981,
    wBar0: 102.93768193, wBarDot: 0.32327364,
    O0: 0.0, ODot: 0.0,
    color: '#38bdf8',
    periodDays: 365.256,
  },
  mars: {
    a0: 1.52371034, aDot: 0.00001847,
    e0: 0.09339410, eDot: 0.00007882,
    I0: 1.84969142, IDot: -0.00813131,
    L0: -4.55343205, LDot: 19140.30268499,
    wBar0: -23.94362959, wBarDot: 0.44441088,
    O0: 49.55953891, ODot: -0.29257343,
    color: '#ff6b4a',
    periodDays: 686.980,
  },
  jupiter: {
    a0: 5.20288700, aDot: -0.00011607,
    e0: 0.04838624, eDot: -0.00013253,
    I0: 1.30439695, IDot: -0.00183714,
    L0: 34.39644051, LDot: 3034.74612775,
    wBar0: 14.72847983, wBarDot: 0.21252668,
    O0: 100.47390909, ODot: 0.20469106,
    b: -0.00012452, c: 0.06064060, s: -0.35635438, f: 38.35125000,
    color: '#f4a261',
    periodDays: 4332.59,
  },
  saturn: {
    a0: 9.53667594, aDot: -0.00125060,
    e0: 0.05386179, eDot: -0.00050991,
    I0: 2.48599187, IDot: 0.00193609,
    L0: 49.95424423, LDot: 1222.49362201,
    wBar0: 92.59887831, wBarDot: -0.41897216,
    O0: 113.66242448, ODot: -0.28867794,
    b: 0.00025899, c: -0.13434469, s: 0.87320147, f: 38.35125000,
    color: '#e9c46a',
    periodDays: 10759.22,
  },
  uranus: {
    a0: 19.18916464, aDot: -0.00196176,
    e0: 0.04725744, eDot: -0.00004397,
    I0: 0.77263783, IDot: -0.00242939,
    L0: 313.23810451, LDot: 428.48202785,
    wBar0: 170.95427630, wBarDot: 0.40805281,
    O0: 74.01692503, ODot: 0.04240589,
    b: 0.00058331, c: -0.97731848, s: 0.17689245, f: 7.67025000,
    color: '#7ee8fa',
    periodDays: 30688.5,
  },
  neptune: {
    a0: 30.06992276, aDot: 0.00026291,
    e0: 0.00859048, eDot: 0.00005105,
    I0: 1.77004347, IDot: 0.00035372,
    L0: -55.12002969, LDot: 218.45945325,
    wBar0: 44.96476227, wBarDot: -0.32241464,
    O0: 131.78422574, ODot: -0.00508664,
    b: -0.00041348, c: 0.68346318, s: -0.10162547, f: 7.67025000,
    color: '#4f7cff',
    periodDays: 60195.0,
  },
  pluto: {
    a0: 39.48211675, aDot: -0.00031596,
    e0: 0.24882730, eDot: 0.00005170,
    I0: 17.14001206, IDot: 0.00004818,
    L0: 238.92903833, LDot: 145.20780515,
    wBar0: 224.06891629, wBarDot: -0.04062942,
    O0: 110.30393684, ODot: -0.01183482,
    b: -0.01262724, c: 0.0, s: 0.0, f: 0.0,
    color: '#d8b4a0',
    periodDays: 90560.0,
  },
};

export const PLANET_IDS = [
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
];

/**
 * Convert JavaScript Date (UTC) to Julian Ephemeris Date (JD).
 */
export function dateToJulianDate(date = new Date()) {
  const ms = date instanceof Date ? date.getTime() : Date.now();
  return ms / 86400000 + 2440587.5;
}

/**
 * Rotate J2000 Ecliptic Cartesian vector (AU) -> Equatorial ICRS J2000 (AU).
 */
export function eclipticToEquatorial(xe, ye, ze) {
  return [
    xe,
    ye * COS_OBL - ze * SIN_OBL,
    ye * SIN_OBL + ze * COS_OBL,
  ];
}

/**
 * Convert Equatorial ICRS J2000 Cartesian (AU) -> (raDeg, decDeg, distAU).
 */
export function eqVecToRaDecDist(x, y, z) {
  const distAU = Math.hypot(x, y, z);
  if (distAU < 1e-12) return { ra: 0, dec: 0, distAU: 0 };
  let ra = Math.atan2(y, x) * RAD2DEG;
  if (ra < 0) ra += 360;
  const dec = Math.asin(Math.max(-1, Math.min(1, z / distAU))) * RAD2DEG;
  return { ra, dec, distAU };
}

/**
 * Solve Kepler's Equation M = E - e * sin(E) via Newton-Raphson (radians).
 */
function solveKepler(Mrad, e) {
  let E = Mrad + e * Math.sin(Mrad);
  for (let i = 0; i < 8; i++) {
    const dE = (E - e * Math.sin(E) - Mrad) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

/**
 * Compute osculating orbital frame matrices & heliocentric J2000 Equatorial
 * position (in AU) for a planet at Julian centuries T from J2000.0.
 */
function computePlanetStateAtT(el, T) {
  const a = el.a0 + el.aDot * T;
  const e = el.e0 + el.eDot * T;
  const I = (el.I0 + el.IDot * T) * DEG2RAD;
  const L = el.L0 + el.LDot * T;
  const wBar = el.wBar0 + el.wBarDot * T;
  const O = (el.O0 + el.ODot * T) * DEG2RAD;
  const w = (wBar - (el.O0 + el.ODot * T)) * DEG2RAD; // Argument of perihelion ω

  // Mean anomaly M with JPL outer-planet extra terms
  let Mdeg = L - wBar;
  if (el.b) Mdeg += el.b * T * T;
  if (el.c || el.s) {
    const fT = (el.f || 0) * T * DEG2RAD;
    Mdeg += (el.c || 0) * Math.cos(fT) + (el.s || 0) * Math.sin(fT);
  }
  // Wrap M to [-180, 180]
  Mdeg = ((((Mdeg + 180) % 360) + 360) % 360) - 180;
  const E = solveKepler(Mdeg * DEG2RAD, e);

  // Orbital plane coordinates (x', y')
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E);

  const cosO = Math.cos(O);
  const sinO = Math.sin(O);
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cosI = Math.cos(I);
  const sinI = Math.sin(I);

  // Heliocentric ecliptic J2000 transformation basis (P, Q vectors)
  const Px = cosW * cosO - sinW * sinO * cosI;
  const Py = cosW * sinO + sinW * cosO * cosI;
  const Pz = sinW * sinI;

  const Qx = -sinW * cosO - cosW * sinO * cosI;
  const Qy = -sinW * sinO + cosW * cosO * cosI;
  const Qz = cosW * sinI;

  const xe = Px * xp + Qx * yp;
  const ye = Py * xp + Qy * yp;
  const ze = Pz * xp + Qz * yp;

  const helioEqAU = eclipticToEquatorial(xe, ye, ze);
  const helioAU = Math.hypot(xe, ye, ze);

  return {
    a,
    e,
    I_deg: I * RAD2DEG,
    helioEclAU: [xe, ye, ze],
    helioEqAU,
    helioAU,
    basis: { P: [Px, Py, Pz], Q: [Qx, Qy, Qz] },
  };
}

/**
 * Sample N points around a planet's exact inclined 3-D Keplerian orbital ellipse
 * in Heliocentric Equatorial J2000 AU coordinates.
 */
export function samplePlanetOrbitEqAU(planetState, segments = 128) {
  const { a, e, basis } = planetState;
  const bSemi = a * Math.sqrt(Math.max(0, 1 - e * e));
  const [Px, Py, Pz] = basis.P;
  const [Qx, Qy, Qz] = basis.Q;

  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const E = (i / segments) * Math.PI * 2;
    const xp = a * (Math.cos(E) - e);
    const yp = bSemi * Math.sin(E);
    const xe = Px * xp + Qx * yp;
    const ye = Py * xp + Qy * yp;
    const ze = Pz * xp + Qz * yp;
    pts.push(eclipticToEquatorial(xe, ye, ze));
  }
  return pts;
}

/**
 * Analytical Meeus (ELP-2000 truncated) geocentric Lunar ephemeris in J2000 Equatorial AU.
 * Returns geocentric position, distance (km / AU), and illuminated fraction (phase!).
 */
function computeMoonGeocentricAtT(T, sunGeoEclLonRad) {
  const wrap360 = (deg) => ((deg % 360) + 360) % 360;

  // Fundamental lunar arguments (degrees)
  const Lp = wrap360(218.3164477 + 481267.88123421 * T); // Moon mean longitude
  const D = wrap360(297.8501921 + 445267.1114034 * T); // Mean elongation from Sun
  const M = wrap360(357.5291092 + 35999.0502909 * T); // Sun mean anomaly
  const Mp = wrap360(134.9633964 + 477198.8675055 * T); // Moon mean anomaly
  const F = wrap360(93.2720950 + 483202.0175233 * T); // Argument of latitude

  const Dr = D * DEG2RAD;
  const Mr = M * DEG2RAD;
  const Mpr = Mp * DEG2RAD;
  const Fr = F * DEG2RAD;

  // Principal ecliptic longitude perturbations (degrees)
  const dLon =
    6.288774 * Math.sin(Mpr) +
    1.274027 * Math.sin(2 * Dr - Mpr) +
    0.658314 * Math.sin(2 * Dr) +
    0.213618 * Math.sin(2 * Mpr) -
    0.185116 * Math.sin(Mr) -
    0.114332 * Math.sin(2 * Fr) +
    0.058793 * Math.sin(2 * Dr - 2 * Mpr) +
    0.057066 * Math.sin(2 * Dr - Mr - Mpr) +
    0.053322 * Math.sin(2 * Dr + Mpr) +
    0.045758 * Math.sin(2 * Dr - Mr);

  // Principal ecliptic latitude perturbations (degrees)
  const latDeg =
    5.128122 * Math.sin(Fr) +
    0.280602 * Math.sin(Mpr + Fr) +
    0.277693 * Math.sin(Mpr - Fr) +
    0.173237 * Math.sin(2 * Dr - Fr) +
    0.055413 * Math.sin(2 * Dr - Mpr + Fr) +
    0.046271 * Math.sin(2 * Dr - Mpr - Fr);

  // Distance perturbations (km)
  const distKm =
    385000.56 -
    20905.355 * Math.cos(Mpr) -
    3699.111 * Math.cos(2 * Dr - Mpr) -
    2955.968 * Math.cos(2 * Dr) -
    569.925 * Math.cos(2 * Mpr) +
    246.158 * Math.cos(2 * Dr - 2 * Mpr);

  const lonRad = wrap360(Lp + dLon) * DEG2RAD;
  const latRad = latDeg * DEG2RAD;
  const distAU = distKm / 149597870.7;

  const cosLat = Math.cos(latRad);
  const xe = distAU * cosLat * Math.cos(lonRad);
  const ye = distAU * cosLat * Math.sin(lonRad);
  const ze = distAU * Math.sin(latRad);
  const geoEqAU = eclipticToEquatorial(xe, ye, ze);

  // Lunar phase angle & illumination fraction
  let elong = ((lonRad - sunGeoEclLonRad) * RAD2DEG) % 360;
  if (elong < 0) elong += 360;
  const illumPct = Math.round(((1 - Math.cos(elong * DEG2RAD)) * 0.5) * 100);
  let phaseName = 'Waxing Crescent';
  if (elong < 14 || elong >= 346) phaseName = 'New Moon';
  else if (elong < 76) phaseName = 'Waxing Crescent';
  else if (elong < 104) phaseName = 'First Quarter';
  else if (elong < 166) phaseName = 'Waxing Gibbous';
  else if (elong < 194) phaseName = 'Full Moon';
  else if (elong < 256) phaseName = 'Waning Gibbous';
  else if (elong < 284) phaseName = 'Last Quarter';
  else phaseName = 'Waning Crescent';

  // Approximate inclined lunar orbital plane node & inclination for 3D lunar ring around Earth
  const nodeRad = (125.04452 - 1934.136261 * T) * DEG2RAD;
  const incRad = 5.145 * DEG2RAD;

  return {
    geoEqAU,
    distKm,
    distAU,
    illumPct,
    phaseName,
    nodeRad,
    incRad,
  };
}

/**
 * Sample N unit-radius points around the Moon's inclined orbital ring in Equatorial J2000!
 */
export function sampleMoonOrbitUnitEq(nodeRad, incRad, segments = 64) {
  const cosO = Math.cos(nodeRad);
  const sinO = Math.sin(nodeRad);
  const cosI = Math.cos(incRad);
  const sinI = Math.sin(incRad);
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const u = (i / segments) * Math.PI * 2;
    const cu = Math.cos(u);
    const su = Math.sin(u);
    const xe = cu * cosO - su * sinO * cosI;
    const ye = cu * sinO + su * cosO * cosI;
    const ze = su * sinI;
    pts.push(eclipticToEquatorial(xe, ye, ze));
  }
  return pts;
}

/**
 * Compute complete live Solar System ephemeris snapshot for any Date!
 * Returns:
 *   - date, isoDate (YYYY-MM-DD UT), jd
 *   - bodies: Map-like object keyed by anchor id ('sun', 'mercury', ..., 'pluto', 'moon')
 *     each with { helioEqAU, helioAU, geoEqAU, geoAU, geoDistLy, ra, dec, lightSec, ... }
 *   - orbits: array of { id, color, pointsEqAU } for all 9 planets
 *   - moonOrbitUnitEq: array of unit Equatorial J2000 ring vectors around Earth
 */
export function computeSolarSystemEphemeris(date = new Date()) {
  const dt = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const jd = dateToJulianDate(dt);
  const T = (jd - 2451545.0) / 36525.0;
  const isoDate = dt.toISOString().slice(0, 10);

  // 1. Compute heliocentric state for all 9 planets (incl. Earth)
  const rawPlanets = {};
  for (const id of PLANET_IDS) {
    rawPlanets[id] = computePlanetStateAtT(JPL_PLANET_ELEMENTS[id], T);
  }

  const earthHelio = rawPlanets.earth.helioEqAU;
  const earthHelioEcl = rawPlanets.earth.helioEclAU;
  const sunGeoEclLonRad = Math.atan2(-earthHelioEcl[1], -earthHelioEcl[0]);

  const bodies = {};

  // 2. The Sun (at heliocentric origin [0, 0, 0]!)
  const sunGeoEq = [-earthHelio[0], -earthHelio[1], -earthHelio[2]];
  const sunSky = eqVecToRaDecDist(...sunGeoEq);
  bodies.sun = {
    id: 'sun',
    helioEqAU: [0, 0, 0],
    helioAU: 0,
    geoEqAU: sunGeoEq,
    geoAU: sunSky.distAU,
    geoDistLy: sunSky.distAU * AU_TO_LY,
    ra: sunSky.ra,
    dec: sunSky.dec,
    lightSec: sunSky.distAU * 499.004784,
  };

  // 3. All 9 Planets (Mercury -> Pluto)
  const orbits = [];
  for (const id of PLANET_IDS) {
    const p = rawPlanets[id];
    const geoEq = [
      p.helioEqAU[0] - earthHelio[0],
      p.helioEqAU[1] - earthHelio[1],
      p.helioEqAU[2] - earthHelio[2],
    ];
    const sky = eqVecToRaDecDist(...geoEq);
    bodies[id] = {
      id,
      helioEqAU: p.helioEqAU,
      helioAU: p.helioAU,
      geoEqAU: geoEq,
      geoAU: id === 'earth' ? 0 : sky.distAU,
      geoDistLy: id === 'earth' ? 0 : sky.distAU * AU_TO_LY,
      ra: id === 'earth' ? 0 : sky.ra,
      dec: id === 'earth' ? 0 : sky.dec,
      lightSec: id === 'earth' ? 0 : sky.distAU * 499.004784,
      semiMajorAU: p.a,
      eccentricity: p.e,
      inclinationDeg: p.I_deg,
      periodDays: JPL_PLANET_ELEMENTS[id].periodDays,
    };

    orbits.push({
      id,
      color: JPL_PLANET_ELEMENTS[id].color,
      pointsEqAU: samplePlanetOrbitEqAU(p, 128),
    });
  }

  // 4. The Moon (orbiting Earth!)
  const moon = computeMoonGeocentricAtT(T, sunGeoEclLonRad);
  const moonSky = eqVecToRaDecDist(...moon.geoEqAU);
  const moonHelioEq = [
    earthHelio[0] + moon.geoEqAU[0],
    earthHelio[1] + moon.geoEqAU[1],
    earthHelio[2] + moon.geoEqAU[2],
  ];
  bodies.moon = {
    id: 'moon',
    helioEqAU: moonHelioEq,
    helioAU: Math.hypot(...moonHelioEq),
    geoEqAU: moon.geoEqAU,
    geoAU: moon.distAU,
    distKm: moon.distKm,
    geoDistLy: moon.distAU * AU_TO_LY,
    ra: moonSky.ra,
    dec: moonSky.dec,
    lightSec: moon.distAU * 499.004784,
    illumPct: moon.illumPct,
    phaseName: moon.phaseName,
  };

  const moonOrbitUnitEq = sampleMoonOrbitUnitEq(moon.nodeRad, moon.incRad, 64);

  return {
    date: dt,
    isoDate,
    jd,
    bodies,
    orbits,
    moonOrbitUnitEq,
  };
}
