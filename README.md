# LIGHTCONE // 4-D Observable Universe & Deep-Time Cosmos Atlas

An interactive, 100% client-side **4-D map of the observable universe** powered by Three.js WebGL2 custom GLSL shaders, exact numerical FLRW ΛCDM relativistic cosmology, **66,877 real empirical celestial objects** (with **zero decorative or synthetic stars**), **12 real NASA/USGS/JPL planetary orbital maps**, **24 real Hubble/JWST/EHT/ESO/DESI/DSS2 observatory plates**, and the **ESA Planck PR3 (2018) Cosmic Microwave Background** — zero API keys and zero backend servers required.

Because light travels at a finite speed $c$, moving outward from Earth through space is moving backward through cosmic time along humanity's **past light cone** — spanning **18.7 orders of magnitude** from Earth and the Moon (1.3 light-seconds) through all major Solar System worlds, Voyager 1 (23 light-hours), the Milky Way, Laniakea, the 3D Cosmic Web, Cosmic Noon quasars, and JWST Cosmic Dawn galaxies (`MoM-z14` at $z = 14.44$, `JADES-GS-z14-0` at $z = 14.32$) all the way to the Surface of Last Scattering ($z = 1089.8$, $45.7\text{ Gly}$ comoving radius).

---

## Features

### 1. Live JPL Heliocentric Solar System & Observatory Deep-Sky Plates
- **Live NASA JPL Keplerian Ephemeris & Heliocentric Orbits (`SOLAR` filter / `date YYYY-MM-DD`):** Every Solar System world (**Sun**, **Mercury**, **Venus**, **Earth**, **The Moon**, **Mars**, **Jupiter**, **Saturn**, **Uranus**, **Neptune**, and **Pluto**) is computed live for the current UTC date using **NASA JPL Standish Keplerian orbital elements** + **Meeus analytical lunar orbit** (verified to `0.105°` on the Dec 21, 2020 Jupiter–Saturn Great Conjunction!). Rendered on crisp inclined 3-D Keplerian orbital ellipses around the Sun (`0 → 52 AU` smooth power-law spacing transitioning seamlessly into the cosmic logarithmic ruler from `52 AU → 46.8 Gly`) with a tight lunar orbit ring around Earth showing the live lunar phase, real NASA/USGS/JPL orbital textures, Rayleigh atmospheric limb scattering, and Saturn's Cassini rings with analytic curved planetary shadow. Type `date 2020-12-21`, `date 1969-07-20`, or `date now` in the CLI to jump all planetary orbits to any historical or future epoch!
- **24 Real Observatory Deep-Sky Plates in 3D Space:** Iconic nebulae, globular clusters, black holes, and galaxies (**Orion Nebula M42**, **Crab Nebula**, **JWST Pillars of Creation**, **JWST Ring Nebula**, **Helix Nebula**, **Eta Carinae**, **Pleiades**, **Omega Centauri**, **M13**, **EHT Sagittarius A\***, **EHT M87\***, **Andromeda M31**, **Triangulum M33**, **Whirlpool M51**, **Sombrero M104**, **M81**, **M82**, **Centaurus A**, **LMC/SMC**, **Coma Cluster**, **Chandra+Hubble Bullet Cluster**, **3C 273**, and **JWST JADES-GS-z14-0**) rendered seamlessly in 3D space with luminance-keyed radial feathering, inclined 3D galaxy disks, and mission provenance previews inside each Target Dossier.
- **Zero Synthetic / Decorative Filler:** Every single star, cluster, nebula, galaxy, quasar, and CMB pixel is backed strictly by real empirical astronomical catalogs and observatories, set against a true velvet-black deep-space sky (`#010206`) with distance-aware CMB dimming inside the Milky Way and Solar System.

### 2. Four GPU-Morphed 4-D Cosmic Projections (`V` or Top Bar)
All 66,877 real celestial objects morph smoothly on the GPU between four distinct physical views:

- **`3D LOG` (Logarithmic 4-D Cosmic Hypersphere):** Continuous invertible logarithmic radial mapping across **18.7 orders of magnitude** (`10⁻⁸ ly` → `46.8 Gly`), centered on Earth, featuring 3D NASA Solar System worlds, real observatory DSO/galaxy plates, Reid et al. (2019) VLBA Milky Way spiral-arm reference splines, nested lookback-time isochrone shells, a live sweeping **4-D Horizon Wavefront**, and the real **ESA Planck 2018 CMB ΔT map** rendered as a translucent outer celestial boundary sphere (3 live palettes: Classic Planck Blue-Gold, Theme Phosphor, Thermal ΔT).
- **`4D CONE` (True 2+1D Relativistic Past Lightcone):** Unfolds the observable universe along **Cosmic Time** (vertical axis: `NOW` at the apex down to the `Big Bang` at the base). Toggle live between two General Relativity metrics right on stage:
  - **`COMOVING 45° CONE`:** Comoving spatial distance vs. cosmic time — light rays trace a classic 45° Minkowski cone flaring to the 45.7 Gly CMB rim.
  - **`PROPER TEARDROP (GR)`:** True physical distance *at the moment photons were emitted* ($d_A(z) = d_C(z)/(1+z)$) — watch all 66,877 stars, galaxies, and quasars deform live into General Relativity's famous **closed cosmological teardrop**, peaking at its widest belly at $z \approx 1.6$ (right where the **Hubble Sphere** $v_{\text{rec}} = c$ crosses our past light cone!) before curving back inward toward the Big Bang singularity (CMB emitted at only `42 Mly`!).
- **`WEB 3D` (True-Scale Linear Comoving Mpc Cosmic Web):** Unwarped linear Cartesian megaparsecs displaying the actual 3D filaments, clusters, superclusters, and voids of the Local Universe (Virgo, Great Attractor, Norma, Coma, Perseus-Pisces, Shapley, CfA2 Great Wall, Sloan Great Wall, Local Void, Boötes Void).
- **`SKY 2D` (All-Sky Equal-Area Mollweide Projection):** Full-sky astronomical Mollweide map with real Planck 2018 CMB background, Galactic/Equatorial/Supergalactic graticules, and real-time lookback-time slicing.

### 2. Synchronized 4-D Time & Horizon Scrubber + Powers-of-Ten Cinema (`Space`)
- Drag across the non-linear **4-D Cosmic Time & Horizon Scrubber** (plotted over the **Madau & Dickinson 2014 Cosmic Star Formation Rate** curve and Earth/Cosmic history milestones) to sweep a luminous photon wavefront outward from `NOW` to `13.79 Gyr (CMB)`.
- Switch **4-D Time Slice Modes** live on the GPU:
  - **`FULL`** — Entire 13.8 Gyr observable universe with glowing wavefront highlight
  - **`CONE ≤t`** — Cumulative lightcone revealing space outward only to your scrubbed lookback horizon
  - **`SHELL ≈t`** — Epoch onion-shell isolating a narrow cosmic time slice layer by layer
- Press **`Space`** for **4-D Powers-of-Ten Cinema** sweeping continuously from Earth outward through the Milky Way, Laniakea, Cosmic Web, Cosmic Noon, Reionization, and Cosmic Dawn to the CMB.
- Toggle color encoding on the GPU between **`SPECTRAL`** (natural blackbody & astrophysical colors), **`REDSHIFT z`** (cosmological stretch gradient), and **`EPOCH`** (8 contiguous cosmic eras).

### 3. Slide-In Spectra, FLRW Relativity Sandbox & Multi-Wavelength Sky Lab (`S`)
- **Cosmological Redshift Spectrum Simulator:** Scrub redshift $z \in [0, 1090]$ (or click `SYNC TARGET`) and watch real atomic spectral lines (`Lyα 121.6nm`, `C IV`, `Mg II`, `[O II]`, `Hβ`, `[O III]`, `Hα`, `Paα`) stretch across the visible rainbow into **HST**, **JWST NIRCam**, and **JWST MIRI** passbands — alongside live cosmic scale-factor cubes ($a = 1/(1+z)$), superluminal recession velocity ($v/c$), and ambient CMB blackbody temperature $T(z) = 2.7255(1+z)\text{ K}$.
- **Live Multi-Wavelength Real Sky Survey Cutouts:** Streams real astronomical sky cutouts centered on any locked object's exact `(RA, Dec)` via **CDS Aladin HiPS2FITS** (`DSS2 Optical`, `2MASS NIR`, `AllWISE IR`, `Planck CMB`, selectable `5'`–`4°` FOV).
- **Interactive FLRW Universe Sandbox:** Switch live between **Planck 2018 ΛCDM**, **SH0ES Hubble Tension ($H_0=73$)**, **Einstein–de Sitter ($\Omega_\Lambda=0$)**, and **Milne Empty** — or drag $H_0$, $\Omega_m$, and $\Omega_\Lambda$ sliders directly to watch the age of the universe, particle/event horizons, Hubble chart, $a(t)$ expansion curve, and 4-D Teardrop geometry update in real time!

### 5. 6-DOF Futuristic Starship Cockpit & Live 3D MFD Flight Deck (`✦ PILOT` / `P`)
- **Free-Flight 6-DOF Starship Physics:** Fly freely like a space sim through **3D Log-Cosmos**, **4-D Relativistic Lightcone**, or **3D Comoving Web** using `W/A/S/D` thrust & strafe, `Q/E` roll, `Space/C` vertical thrusters, `Drag` / `Arrows` / optional Pointer-Lock **`MOUSE LOOK` (`L`)** steering, `Scroll` throttle, and **`Shift` Hyperdrive** (with dynamic FOV stretch, 320 3D relativistic star-streaks, cockpit micro-vibration, and amber-gold overdrive shift!).
- **Dual-Depth Sculpted Panoramic Armored Canopy (`K` cycles `FULL` / `VISOR` / `OFF`):** Machined titanium beveled A-pillars, overhead recessed status annunciators (`PRESS | 6-DOF | LC-IV // BRIDGE | 4D-NAV | WARP`), optical glass reflections reactive to sunlight, and foreground sculpted titanium glare-shield with `1.45×` parallax depth.
- **Twin Live 3D-Canted Multi-Function Displays (MFDs) & Flight-Path HUD:** Left MFD runs a live Elite-style **3D Holographic Proximity Scanner** (with vertical target/planet elevation stalks + segmented Drive Core capacitor); Right MFD runs a live **4-D Past Lightcone Worldline & Target Lock Scope**; forward armored glass combiner projects a curved Galactic compass ribbon, real **3D Newtonian Flight-Path Vector (`-o-`)**, bank scale, pitch ladder, and Autopilot **`⚡ WARP TO TARGET` (`G`)**.

### 5. Celestial Target Dossiers, 4-D Spacetime Minimap & Diagnostic Charts
- Click any object in the 3D/2D viewport or search across all 49,677 objects to open its **Celestial Dossier** featuring an animated **4-D Lightcone Radar** (showing the photon's live path from emission to Earth), **"When This Light Departed"** Earth-history synchronicity, 6 relativistic FLRW telemetry readouts, and direct deep-links to **CDS SIMBAD / NASA NED / ESA Webb / LIGO GWOSC**.
- **4 Switchable Cosmological Charts:** `HUBBLE` (highlighting the Angular-Diameter turnaround peak at $z \approx 1.6$), `SFR` (Madau-Dickinson Cosmic Noon + Planck Reionization H I fog), `a(t)` (past & future FLRW scale factor), and `CENSUS` (live 15-decade logarithmic catalog histogram).
- **Observatory HUD:** Sliding & resizable sidebars, collapsible panels, vertical/horizontal splitters, 4 astrophysical themes (**Cosmos**, **JWST Gold**, **Emerald**, **Redshift**), optional redshift-shifted Web Audio SFX (`M`), CRT scanlines, URL state sync, and interactive CLI (`LIGHTCONE://CMD >`).

---

## Real Empirical Astronomical Datasets & Imagery

All empirical archives (`public/data/`, **3.04 MB**) and real planetary/observatory textures (`public/textures/`, **1.17 MB**, **4.21 MB combined**) are built by reproducible Python pipelines in `scripts/` (zero synthetic filler):

| Dataset | Verified Count | Archive Size | Primary Authoritative Sources |
|---|---:|---:|---|
| **Bright, Nearby & Galactic Stars** | **29,045** (512 named) | `stars.json` (1.19 MB) | **HYG v4.1** (Hipparcos `I/239` + Gaia DR3 + Gliese + IAU Star Names; all V≤6.6 + complete ≤250 ly neighborhood + supergiants) + **ALS II OB Supergiants** (`J/MNRAS/504/2968`) + **Milky Way Classical Cepheids** (Skowron+2019 *Science*, `J/other/Sci/365.478`) |
| **Milky Way DSOs & Globulars** | **2,342** | `dso.json` (150 KB) | **Harris 2010 Globular Clusters** (`VII/202`) + **Hunt & Reffert 2023 Gaia DR3 Open Clusters** (`J/A+A/673/A114`) + **Gaia EDR3 PNe** (`J/A+A/656/A51`) + **Galactic SNRs** (`J/ApJS/265/53`, `VII/284`) + **Reid+2019 VLBI HII** (`J/ApJ/885/131`) + **OpenNGC** |
| **Confirmed Exoplanet Hosts** | **4,837 hosts** (6,445 planets; 405 HZ) | `exoplanets.json` (226 KB) | **NASA Exoplanet Archive TAP** (`pscomppars`, live empirical query) |
| **3D Local Universe & Cosmic Web Galaxies** | **23,926** (1,486 named) | `galaxies.json` (922 KB) | **2MRS** (`J/ApJS/199/26`) + **Cosmicflows-4** (`J/ApJ/944/94`) + **SDSS DR12 Groups / Sloan Great Wall** (`J/A+A/602/A100`) + **2dFGRS** (`VII/250`) + **GLADE+** (`VII/291`) |
| **High-Redshift Quasars** | **6,640** ($z = 0.15\text{–}7.64$) | `quasars.json` (208 KB) | **Milliquas v8** (Flesch 2023, VizieR `VII/294/catalog`, confirmed spectroscopic QSOs incl. SDSS DR16Q, DESI & 533 Reionization quasars at $z \ge 5.5$) |
| **Cosmic Microwave Background** | **1024×512** Galactic ΔT | `cmb_planck_dt.png` (382 KB) | **ESA Planck Release 3 (PR3, 2018)** CMB Temperature Anisotropy Map (`CDS/P/PLANCK/R3/CMB`, `94.4 μK` RMS) |
| **NASA / USGS / JPL Planetary Orbital Maps** | **12 textures** (`1024×512` + ring strip) | `public/textures/bodies/` (776 KB) | **NASA SDO**, **MESSENGER**, **Magellan**, **Visible Earth Blue Marble**, **LRO LROC**, **Viking/MGS**, **Cassini/Hubble** (+ Cassini RGBA ring profile), **Voyager 2**, **New Horizons LORRI+MVIC** (`PIA11707`) |
| **Real Observatory Deep-Sky Plates** | **24 plates** (`320×320`) | `public/textures/dso/` (400 KB) | **NASA/ESA Hubble**, **NASA/ESA/CSA JWST NIRCam**, **Event Horizon Telescope**, **ESO WFI/APEX**, **Chandra X-ray**, **DESI Legacy DR10**, **DSS2 Color** & **Mellinger All-Sky** via CDS Aladin (`manifest.json`) |
| **Curated Cosmic Landmarks & Multi-Messenger** | **87** | `src/data/anchors.js` | Peer-reviewed coordinates & redshifts from Earth, Moon & all 8 planets + Pluto + Voyager 1/2 to Sgr A*, M87*, Great Attractor, Boötes Void, LIGO `GW150914`/`GW170817`, `GRB 221009A`, IceCube `TXS 0506+056`, `GN-z11`, `JADES-GS-z14-0`, `MoM-z14`, and CMB Cold Spot |

---

## Running Locally & Building

```bash
npm install
npm run dev
```

Open **http://127.0.0.1:5177/**.

Production build & preview (served at **http://127.0.0.1:4177/**, cleanly alongside `world-monitor` on `5173`/`4173` and `deep-time-atlas` on `5175`/`4175`):

```bash
npm run build
npm run preview
```

### Rebuilding Datasets from Upstream Astronomical Archives

All static datasets are already committed in `public/data/`. To rebuild and verify every archive from scratch using `uv`:

```bash
uv run --with requests --with numpy --with pillow --with astropy python3 scripts/build_all.py
```

---

## Keyboard Shortcuts & CLI

- `P` — Toggle **6-DOF Starship Pilot Mode** (`WASD` Move, `Q/E` Roll, `Space/C` Up/Down, `Shift` Hyperdrive, `K` Toggle Falcon Canopy, `L` Pointer-Lock Mouse Look, `G` Autopilot Warp to Target)
- `V` — Cycle 4-D Projection Mode (`3D LOG` → `4D CONE` → `WEB 3D` → `SKY 2D`)
- `Space` — Play / Pause 4-D Powers-of-Ten Lightcone Cinema
- `←` / `→` — Scrub backward / forward along the 4-D lookback-time axis
- `S` — Toggle Slide-In **Spectra, FLRW Relativity Sandbox & Multi-Wavelength Sky Lab**
- `1`–`0` — Toggle astrophysical layers (`1` Stars, `2` MW & DSO, `3` Exoplanets, `4` Galaxies, `5` Quasars, `6` JWST High-z, `7` Multi-Messenger, `8` Planck CMB, `9` 4-D Shells, `0` Labels)
- `H` — Toggle Focus (Cosmos-Only) mode · `[` / `]` — Slide left / right sidebar · `R` — Reset view · `M` — Toggle SFX · `F` — Fullscreen · `/` — Focus CLI (`Tab` autocomplete, `↑`/`↓` history) · `Esc` — Close Spectra Lab
- **CLI Examples (`LIGHTCONE://CMD >`):**
  - `pilot` · `canopy off` · `warp andromeda` · `warp jades` · `warp sgr`
  - `fly m87` · `fly jades` · `fly sgr` · `fly ton 618` · `fly voyager` · `fly gw170817` · `fly boot`
  - `mode cone` · `metric proper` · `metric comoving` · `mode web` · `mode sky` · `mode log`
  - `z 14.32` · `age 10.5` · `slice shell` · `slice cone` · `slice full` · `color redshift`
  - `spectra` · `cosmo shoes` · `cosmo eds` · `cosmo planck2018` · `cinema` · `theme jwst` · `cmb`
