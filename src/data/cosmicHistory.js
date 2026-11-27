// ============================================================================
// LIGHTCONE // DEEP-TIME COSMIC HISTORY, SCALE BOOKMARKS & ASTROPHYSICS MODELS
// ============================================================================
// Provides the 12 logarithmic scale & lookback-time jump presets, the 8 ordered
// cosmological eras (Planck 2018 flat ΛCDM: H0=67.4, Ωm=0.315, ΩΛ=0.685,
// age 13.791 Gyr), the Madau & Dickinson (2014) + JWST cosmic star formation
// history ψ(z), the Planck 2018 tanh reionization history x_HI(z), and a
// continuous Earth/cosmic synchronicity generator across all 16 orders of
// magnitude of lookback time.

export const SCALE_BOOKMARKS = [
  {
    id: 'solar-system',
    num: '01',
    label: 'Solar System',
    subtitle: 'Sun, planets & Voyager interstellar probes (~23 light-hours)',
    lookbackYr: 0.00263,
    z: 0,
    distLy: 0.00263,
    camRadius: 28,
    modeHint: 'log-sphere',
    targetId: 'voyager-1',
    eraTag: 'SOLAR SYSTEM',
  },
  {
    id: 'solar-neighborhood',
    num: '02',
    label: 'Solar Neighborhood',
    subtitle: 'Proxima Centauri, Sirius & TRAPPIST-1 within 50 ly',
    lookbackYr: 40.66,
    z: 0,
    distLy: 40.66,
    camRadius: 56,
    modeHint: 'log-sphere',
    targetId: 'proxima-centauri',
    eraTag: 'LOCAL INTERSTELLAR',
  },
  {
    id: 'orion-nebulae',
    num: '03',
    label: 'Orion & Nebulae',
    subtitle: 'Orion M42, Betelgeuse, Pleiades & Orion Spur nurseries',
    lookbackYr: 1344,
    z: 0,
    distLy: 1344,
    camRadius: 68,
    modeHint: 'log-sphere',
    targetId: 'orion-nebula',
    eraTag: 'ORION SPUR',
  },
  {
    id: 'milky-way',
    num: '04',
    label: 'Milky Way',
    subtitle: 'Sgr A*, 27° Galactic bar & five Reid 2019 spiral arms',
    lookbackYr: 26670,
    z: 0,
    distLy: 26670,
    camRadius: 88,
    modeHint: 'log-sphere',
    targetId: 'sagittarius-a-star',
    eraTag: 'MILKY WAY',
  },
  {
    id: 'local-group',
    num: '05',
    label: 'Local Group',
    subtitle: 'Andromeda (M31), Triangulum & Magellanic satellites',
    lookbackYr: 2.537e6,
    z: 0,
    distLy: 2.537e6,
    camRadius: 108,
    modeHint: 'log-sphere',
    targetId: 'andromeda',
    eraTag: 'LOCAL GROUP',
  },
  {
    id: 'laniakea-virgo',
    num: '06',
    label: 'Laniakea & Virgo',
    subtitle: 'M87*, Virgo Cluster, GW170817 & Great Attractor watershed',
    lookbackYr: 2.294e8,
    z: 0.016,
    distLy: 2.31e8,
    camRadius: 132,
    modeHint: 'log-sphere',
    targetId: 'm87-virgo',
    eraTag: 'LANIAKEA',
  },
  {
    id: 'cosmic-web',
    num: '07',
    label: 'Cosmic Web & Voids',
    subtitle: 'Coma, Shapley, Boötes Void, Sloan Wall & Bullet Cluster',
    lookbackYr: 1.004e9,
    z: 0.073,
    distLy: 1.04e9,
    camRadius: 152,
    modeHint: 'log-sphere',
    targetId: 'sloan-great-wall',
    eraTag: 'COSMIC WEB',
  },
  {
    id: 'cosmic-noon',
    num: '08',
    label: 'Cosmic Noon',
    subtitle: 'Peak star formation & ultramassive quasars (TON 618, z ≈ 2.2)',
    lookbackYr: 1.0843e10,
    z: 2.219,
    distLy: 1.832e10,
    camRadius: 175,
    modeHint: 'lightcone',
    targetId: 'ton-618',
    eraTag: 'COSMIC NOON',
  },
  {
    id: 'reionization',
    num: '09',
    label: 'Reionization Era',
    subtitle: 'First quasars & lensed stars clearing neutral fog (z ≈ 6–8)',
    lookbackYr: 1.3116e10,
    z: 7.642,
    distLy: 2.941e10,
    camRadius: 192,
    modeHint: 'lightcone',
    targetId: 'j0313-1806',
    eraTag: 'REIONIZATION',
  },
  {
    id: 'cosmic-dawn',
    num: '10',
    label: 'Cosmic Dawn (JWST)',
    subtitle: 'MoM-z14 (z = 14.44) & JADES galaxies < 300 Myr post-Big Bang',
    lookbackYr: 1.3509e10,
    z: 14.44,
    distLy: 3.383e10,
    camRadius: 204,
    modeHint: 'lightcone',
    targetId: 'mom-z14',
    eraTag: 'COSMIC DAWN',
  },
  {
    id: 'cmb-last-scattering',
    num: '11',
    label: 'CMB Last Scattering',
    subtitle: '2.7255 K relic glow from t = 379 kyr (z = 1089.8, 45.2 Gly)',
    lookbackYr: 1.3791e10,
    z: 1089.8,
    distLy: 4.522e10,
    camRadius: 220,
    modeHint: 'log-sphere',
    targetId: 'cmb-last-scattering',
    eraTag: 'SURFACE OF LAST SCATTERING',
  },
  {
    id: 'observable-universe',
    num: '12',
    label: 'Full Observable Universe',
    subtitle: 'Complete 93-Gly diameter particle horizon & 4-D lightcone',
    lookbackYr: 1.3791e10,
    z: 1089.8,
    distLy: 4.612e10,
    camRadius: 245,
    modeHint: 'log-sphere',
    targetId: null,
    eraTag: 'PARTICLE HORIZON',
  },
];

// Ordered cosmological eras from NOW (z = 0) back to the Big Bang (z -> ∞)
// Bounds strictly contiguous in both redshift z and Planck 2018 lookback time.
export const COSMIC_ERAS = [
  {
    id: 'present-dark-energy',
    name: 'Present / Dark Energy Era',
    shortName: 'DARK ENERGY ERA',
    zMin: 0,
    zMax: 0.35,
    lookbackMinGyr: 0,
    lookbackMaxGyr: 4.0,
    universeAgeMinGyr: 9.79,
    universeAgeMaxGyr: 13.791,
    color: '#45d8ff',
    summary: 'Dark energy (ΩΛ = 0.685) drives accelerating cosmic expansion, pulling galaxy superclusters apart while star formation slows to ~10% of its ancient peak. Earth\'s entire biosphere evolved during this tranquil epoch.',
  },
  {
    id: 'solar-system-epoch',
    name: 'Solar System Epoch',
    shortName: 'SOLAR SYSTEM EPOCH',
    zMin: 0.35,
    zMax: 1.2,
    lookbackMinGyr: 4.0,
    lookbackMaxGyr: 8.6,
    universeAgeMinGyr: 5.19,
    universeAgeMaxGyr: 9.79,
    color: '#58f6c4',
    summary: 'Cosmic expansion pivoted from matter-driven deceleration to dark-energy acceleration around 6 Gyr ago (z ≈ 0.67). Amid mature spiral disks enriched by earlier supernovae, our Sun and Earth condensed 4.6 billion years ago (z ≈ 0.43).',
  },
  {
    id: 'cosmic-noon',
    name: 'Cosmic Noon (Peak SFR)',
    shortName: 'COSMIC NOON',
    zMin: 1.2,
    zMax: 5.5,
    lookbackMinGyr: 8.6,
    lookbackMaxGyr: 12.75,
    universeAgeMinGyr: 1.04,
    universeAgeMaxGyr: 5.19,
    color: '#ffd166',
    summary: 'The golden age of galaxy assembly: cold gas streams flooded dark-matter halos, driving cosmic star formation and quasar accretion to an all-time peak around z ≈ 1.9 (~3.5 Gyr after the Big Bang). Half of all stars ever born formed here.',
  },
  {
    id: 'reionization',
    name: 'Epoch of Reionization',
    shortName: 'REIONIZATION',
    zMin: 5.5,
    zMax: 10.0,
    lookbackMinGyr: 12.75,
    lookbackMaxGyr: 13.32,
    universeAgeMinGyr: 0.47,
    universeAgeMaxGyr: 1.04,
    color: '#ff7b3a',
    summary: 'Fierce ionizing ultraviolet light from young starburst galaxies and the earliest billion-solar-mass quasars carved growing ionized bubbles through neutral intergalactic hydrogen, turning the cosmos transparent by z ≈ 5.5 (midpoint z_re = 7.68).',
  },
  {
    id: 'cosmic-dawn',
    name: 'Cosmic Dawn (First Galaxies)',
    shortName: 'COSMIC DAWN',
    zMin: 10.0,
    zMax: 30.0,
    lookbackMinGyr: 13.32,
    lookbackMaxGyr: 13.69,
    universeAgeMinGyr: 0.10,
    universeAgeMaxGyr: 0.47,
    color: '#ff2e63',
    summary: 'Gravity collapsed pristine hydrogen and helium into the first Population III stars and surprisingly bright, compact early galaxies (GN-z11, JADES-GS-z14-0, MoM-z14) observed by JWST less than 300 million years after the Big Bang.',
  },
  {
    id: 'dark-ages',
    name: 'Cosmic Dark Ages',
    shortName: 'DARK AGES',
    zMin: 30.0,
    zMax: 1000.0,
    lookbackMinGyr: 13.69,
    lookbackMaxGyr: 13.7906,
    universeAgeMinGyr: 0.0004,
    universeAgeMaxGyr: 0.10,
    color: '#7c3aed',
    summary: 'After recombination light redshifted into the infrared, the universe grew completely dark for ~100 million years. Invisible dark-matter halos quietly grew from tiny CMB density ripples, laying the scaffolding for the first stars.',
  },
  {
    id: 'recombination-cmb',
    name: 'Recombination / CMB',
    shortName: 'RECOMBINATION / CMB',
    zMin: 1000.0,
    zMax: 1500.0,
    lookbackMinGyr: 13.7906,
    lookbackMaxGyr: 13.7908,
    universeAgeMinGyr: 0.00025,
    universeAgeMaxGyr: 0.00045,
    color: '#c77dff',
    summary: 'At t = 379,000 years (z = 1089.8), expansion cooled the primordial plasma below ~3,000 K so electrons bound to protons into neutral hydrogen. Photons decoupled abruptly, streaming freely across space as today\'s 2.7255 K Cosmic Microwave Background.',
  },
  {
    id: 'primordial-plasma',
    name: 'Primordial Plasma & Inflation',
    shortName: 'PRIMORDIAL PLASMA',
    zMin: 1500.0,
    zMax: 1e12,
    lookbackMinGyr: 13.7908,
    lookbackMaxGyr: 13.80,
    universeAgeMinGyr: 0,
    universeAgeMaxGyr: 0.00025,
    color: '#e879f9',
    summary: 'Before recombination, the universe was an opaque, ringing photon-baryon plasma forged by cosmic inflation (10⁻³⁶ s), quark–gluon freeze-out (10⁻⁵ s), Cosmic Neutrino Background decoupling (1 s, z ≈ 6 × 10⁹), and Big Bang nucleosynthesis (3 min).',
  },
];

/**
 * Cosmic Star Formation Rate Density ψ(z) in M☉ yr⁻¹ Mpc⁻³.
 * Exact Madau & Dickinson (2014, ARA&A 52, 415, Eq. 15) from z = 0..8:
 *   ψ_MD14(z) = 0.015 * (1 + z)^2.7 / (1 + ((1 + z) / 2.9)^5.6)
 * seamlessly blended above z ≈ 8 into the gentler high-z decline revealed by
 * JWST UV luminosity functions (Donnan et al. 2024; Harikane et al. 2024;
 * Naidu et al. 2025), with a smooth Population III ignition cutoff near z ≈ 22.
 */
export function madauDickinsonSFR(z) {
  if (!Number.isFinite(z) || z < 0) return 0;
  if (z > 40) return 0;

  const zp1 = 1 + z;
  const md14 = (0.015 * Math.pow(zp1, 2.7)) / (1 + Math.pow(zp1 / 2.9, 5.6));

  if (z <= 6.5) return md14;

  // Smooth C∞ continuation matching JWST z = 9..15 SFRD observations
  // Anchored continuously at z = 8 where md14(8) ≈ 0.00996 M☉/yr/Mpc³
  const mdAt8 = (0.015 * Math.pow(9, 2.7)) / (1 + Math.pow(9 / 2.9, 5.6));
  const jwstTail = mdAt8 * Math.pow(10, -0.22 * (z - 8.0));
  const pop3Envelope = 0.5 * (1 - Math.tanh((z - 22.0) / 3.5));
  const jwstBranch = jwstTail * pop3Envelope;

  // Blend smoothly across z ∈ [6.5, 10.5]
  const blend = 0.5 * (1 + Math.tanh((z - 8.5) / 1.1));
  return md14 * (1 - blend) + jwstBranch * blend;
}

/**
 * Planck 2018 neutral hydrogen fraction x_HI(z) across cosmic history.
 * Uses the standard Planck 2018 / CAMB symmetric hyperbolic-tangent profile
 * in y(z) = (1 + z)^(3/2), centered at z_re = 7.68 with width Δz = 0.5:
 *   - Drops cleanly to ~0 below z = 5.5 (fully ionized IGM today)
 *   - Passes through 0.50 at z_re = 7.68 (Planck 2018 TT,TE,EE+lowE+lensing)
 *   - Rises smoothly to 1.0 in the Cosmic Dark Ages (z = 10..1090)
 *   - Transitions back to 0 above z > 1200 in the ionized pre-recombination plasma.
 */
export function neutralHydrogenFraction(z) {
  if (!Number.isFinite(z) || z <= 0) return 0;

  const zRe = 7.68;
  const deltaZ = 0.5;
  const yRe = Math.pow(1 + zRe, 1.5);
  const deltaY = 1.5 * Math.sqrt(1 + zRe) * deltaZ;
  const y = Math.pow(1 + Math.min(z, 2000), 1.5);

  const reionProfile = 0.5 * (1 + Math.tanh((y - yRe) / deltaY));
  if (z <= 1100) {
    return reionProfile < 1e-4 ? 0 : reionProfile > 0.9999 ? 1 : reionProfile;
  }

  // Pre-recombination Saha/Peebles plasma ionization above z ~ 1250
  const plasmaDrop = 0.5 * (1 - Math.tanh((z - 1280) / 85));
  const val = reionProfile * plasmaDrop;
  return val < 1e-4 ? 0 : val;
}

/**
 * Return the matching COSMIC_ERAS entry for a given (lookbackGyr, z).
 * Prefers spectroscopic redshift z when z > 0.05 to preserve full resolution
 * across the compressed final 1 Gyr near Reionization, Cosmic Dawn, and the CMB.
 */
export function getCosmicEra(lookbackGyr = 0, z = null) {
  if (z !== null && Number.isFinite(z) && z > 0.05) {
    for (let i = 0; i < COSMIC_ERAS.length; i++) {
      const era = COSMIC_ERAS[i];
      if (z >= era.zMin && z < era.zMax) return era;
    }
    return COSMIC_ERAS[COSMIC_ERAS.length - 1];
  }

  const lb = Number.isFinite(lookbackGyr) ? Math.max(0, lookbackGyr) : 0;
  for (let i = 0; i < COSMIC_ERAS.length; i++) {
    const era = COSMIC_ERAS[i];
    if (lb >= era.lookbackMinGyr && lb < era.lookbackMaxGyr) return era;
  }
  return COSMIC_ERAS[COSMIC_ERAS.length - 1];
}

/**
 * Generate a vivid, scientifically accurate Earth-history or cosmic-history
 * synchronicity sentence for ANY arbitrary lookback time (years) and redshift z,
 * spanning all 16 orders of magnitude from sub-second lunar light travel to
 * 1-second post-Big Bang neutrino decoupling!
 */
export function getEarthSynchronicity(lookbackYr = 0, z = 0) {
  const effZ = Number.isFinite(z) ? z : 0;
  const lb = Number.isFinite(lookbackYr) ? Math.max(0, lookbackYr) : 0;

  // Ultra-high-z relativistic regimes (resolved by z first to avoid 13.79 Gyr rounding)
  if (effZ >= 1e5) {
    return 'Decoupled just ~1 second after the Big Bang — 379,000 years before the CMB — when the entire observable universe burned at 10 billion Kelvin.';
  }
  if (effZ >= 1200) {
    return 'Inside the opaque primordial plasma before neutral atoms existed — acoustic sound waves were ringing through a glowing sea of protons, electrons, and light.';
  }
  if (effZ >= 900) {
    return 'Emitted 379,000 years after the Big Bang as the 3,000 K primordial plasma cooled into neutral hydrogen — the oldest electromagnetic light the universe will ever release.';
  }
  if (effZ >= 30) {
    return 'During the Cosmic Dark Ages: zero stars had yet ignited, and invisible dark-matter filaments were silently gathering neutral hydrogen in pitch darkness.';
  }
  if (effZ >= 13.8) {
    return 'Just ~280–300 million years after the Big Bang (2% of cosmic history) — the earliest luminous JWST galaxies like MoM-z14 and JADES-GS-z14-0 were blazing into existence.';
  }
  if (effZ >= 10.0) {
    return 'Less than 470 million years after the Big Bang — Cosmic Dawn galaxies and heavy direct-collapse black holes were igniting amid a dense neutral hydrogen fog.';
  }
  if (effZ >= 5.5) {
    return 'During the Epoch of Reionization (500 Myr to 1 Gyr after the Big Bang) — ultraviolet starlight and early quasars were burning away the universe\'s primordial neutral fog.';
  }
  if (effZ >= 1.4 || lb >= 9.3e9) {
    return 'At Cosmic Noon (~2–4.5 billion years after the Big Bang) — galaxies were forging stars nearly ten times faster than today, more than 5 billion years before Earth existed.';
  }

  // Sub-year Solar System & Heliosphere timescales
  const sec = lb * 31557600;
  if (sec < 0.05) {
    return 'Present-day Earth — zero light-travel lag, right at the apex of our observable 4-D lightcone.';
  }
  if (sec < 10) {
    return `Light departed ${sec.toFixed(1)} seconds ago — roughly the span of a few human heartbeats across the Earth–Moon neighborhood.`;
  }
  if (sec < 3600) {
    const mins = sec / 60;
    return `Photons left ${mins.toFixed(1)} minutes ago — light-travel scale of the Sun and inner planets across the Solar System.`;
  }
  if (sec < 86400 * 2) {
    const hrs = sec / 3600;
    return `Radio and light signals departed ${hrs.toFixed(1)} hours ago — spanning Pluto, the Kuiper Belt, and NASA's Voyager probes in interstellar space.`;
  }
  if (lb < 1.0) {
    const days = lb * 365.25;
    return `Light left ${Math.round(days)} days ago — crossing the frozen outer reaches of the Solar System toward the Oort Cloud.`;
  }

  // Human historical timescales (1 yr to 12 kyr)
  if (lb < 10) {
    return `Starlight departed ${lb.toFixed(1)} years ago — while modern humanity was launching JWST and imaging black holes for the very first time.`;
  }
  if (lb < 60) {
    const year = Math.round(2026 - lb);
    return `Photons left around ${year} CE — within living human memory, as personal computers, the World Wide Web, and space telescopes transformed Earth.`;
  }
  if (lb < 160) {
    const year = Math.round(2026 - lb);
    return `Light departed around ${year} CE — during the age of early aviation, relativity, and the birth of modern astrophysics.`;
  }
  if (lb < 450) {
    const year = Math.round(2026 - lb);
    return `Starlight left around ${year} CE — as Galileo pointed his first telescope skyward and the Scientific Revolution reshaped human understanding.`;
  }
  if (lb < 1000) {
    const year = Math.round(2026 - lb);
    return `Photons departed around ${year} CE — during the High Middle Ages, Song Dynasty astronomy, and the Islamic Golden Age of star catalogs.`;
  }
  if (lb < 2026) {
    const year = Math.round(2026 - lb);
    return `Light left around ${year} CE — during Late Antiquity and the classical empires of Rome, Tang China, and Maya Mesoamerica.`;
  }
  if (lb < 5500) {
    const bce = Math.round(lb - 2026);
    return `Starlight departed around ${bce.toLocaleString('en-US')} BCE — as Bronze Age civilizations built the Great Pyramids, Stonehenge, and the first cities.`;
  }
  if (lb < 12000) {
    return `Photons left ~${(lb / 1000).toFixed(1)} thousand years ago — as Neolithic agriculture emerged across the Fertile Crescent and the Sahara bloomed green.`;
  }

  // Ice Ages & Human Evolution (12 kyr to 5 Myr)
  if (lb < 30000) {
    return `Light departed ~${Math.round(lb / 1000)} thousand years ago — near the height of the Last Glacial Maximum, when Ice Age artists painted Lascaux and mammoths roamed northern steppes.`;
  }
  if (lb < 350000) {
    return `Starlight left ~${Math.round(lb / 1000)} thousand years ago — as anatomically modern Homo sapiens emerged in Africa alongside Neanderthals across Eurasia.`;
  }
  if (lb < 2.6e6) {
    return `Photons departed ${(lb / 1e6).toFixed(2)} million years ago — during the Pleistocene Ice Ages, as early genus Homo crafted stone tools and migrated out of Africa.`;
  }
  if (lb < 6e6) {
    return `Light left ${(lb / 1e6).toFixed(2)} million years ago — in the Pliocene, when Australopithecus walked upright across East African savannas.`;
  }

  // Deep Geological & Paleontological Time (6 Myr to 4.6 Gyr)
  if (lb < 23e6) {
    return `Photons departed ${Math.round(lb / 1e6)} million years ago — during the Miocene epoch, as early great apes diversified and giant megalodon sharks patrolled warm seas.`;
  }
  if (lb < 66e6) {
    return `Light left ${Math.round(lb / 1e6)} million years ago — in the early Cenozoic aftermath of the dinosaur extinction, as mammals radiated across lush greenhouse forests.`;
  }
  if (lb < 145e6) {
    return `Photons departed ${Math.round(lb / 1e6)} million years ago — during the Cretaceous period, when Tyrannosaurus, Triceratops, and Earth's first flowering plants flourished.`;
  }
  if (lb < 201e6) {
    return `Light left ${Math.round(lb / 1e6)} million years ago — during the Jurassic period, as giant sauropods and early feathered birds roamed breaking supercontinent Pangaea.`;
  }
  if (lb < 252e6) {
    return `Photons departed ${Math.round(lb / 1e6)} million years ago — in the Triassic period, as Earth recovered from the Great Dying and the very first dinosaurs appeared.`;
  }
  if (lb < 420e6) {
    return `Light left ${Math.round(lb / 1e6)} million years ago — during the Paleozoic era, as ancient coal forests, jawed fish, and the first land vertebrates colonized Earth's continents.`;
  }
  if (lb < 541e6) {
    return `Photons departed ${Math.round(lb / 1e6)} million years ago — right around the Cambrian Explosion, when complex animal body plans and eyes burst into Earth's oceans.`;
  }
  if (lb < 800e6) {
    return `Light left ${Math.round(lb / 1e6)} million years ago — during the Cryogenian "Snowball Earth" glaciations, before the rise of macroscopic animals.`;
  }
  if (lb < 2.4e9) {
    return `Photons departed ${(lb / 1e9).toFixed(2)} billion years ago — in Earth's Proterozoic eon, after the Great Oxidation Event filled the atmosphere with oxygen and early eukaryotes arose.`;
  }
  if (lb < 4.0e9) {
    return `Light left ${(lb / 1e9).toFixed(2)} billion years ago — in the Archean eon, when Earth's young oceans teemed exclusively with microbial stromatolites and cyanobacteria.`;
  }
  if (lb < 4.65e9) {
    return `Photons departed ${(lb / 1e9).toFixed(2)} billion years ago — right as our Sun ignited and molten proto-Earth accreted from the solar nebula!`;
  }

  // Pre-Solar Cosmos (4.65 Gyr to 9.3 Gyr)
  if (lb < 6.5e9) {
    const preSolar = (lb - 4.6e9) / 1e9;
    return `Light left ${(lb / 1e9).toFixed(2)} billion years ago — ${preSolar.toFixed(1)} billion years BEFORE the Sun and Earth existed, right as dark energy began accelerating cosmic expansion.`;
  }
  const preSolar = (lb - 4.6e9) / 1e9;
  return `Photons departed ${(lb / 1e9).toFixed(2)} billion years ago — ${preSolar.toFixed(1)} billion years before the Solar System condensed, while the Milky Way's disk was still actively assembling.`;
}
