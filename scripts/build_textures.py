"""Build REAL NASA/USGS/ESA/JPL/Hubble/JWST/EHT/CDS Aladin textures and manifest:

  1. public/textures/bodies/
     - 11 equirectangular 1024x512 RGB JPEGs (quality 84) of Solar System worlds:
       sun, mercury, venus, earth, moon, mars, jupiter, saturn, uranus, neptune, pluto
     - saturn_ring.png: 1024x64 RGBA PNG radial ring profile (inner C ring at u=0 -> outer A/F ring at u=1)
  2. public/textures/dso/
     - 24 real observatory 320x320 RGB JPEG plates (quality 84) matching exact anchor IDs in src/data/anchors.js
  3. public/textures/manifest.json
     - Complete inventory with source attribution, dimensions, byte sizes, and 3D presentation parameters.

Usage:
  uv run --with requests --with numpy --with pillow python3 scripts/build_textures.py
"""
from __future__ import annotations

import io
import json
import sys
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CACHE_DIR, ROOT_DIR, SESSION, utc_now_iso

TEXTURES_DIR = ROOT_DIR / "public" / "textures"
BODIES_DIR = TEXTURES_DIR / "bodies"
DSO_DIR = TEXTURES_DIR / "dso"
TEX_CACHE_DIR = CACHE_DIR / "textures"

BODIES_DIR.mkdir(parents=True, exist_ok=True)
DSO_DIR.mkdir(parents=True, exist_ok=True)
TEX_CACHE_DIR.mkdir(parents=True, exist_ok=True)

# Clean academic User-Agent for Wikimedia Commons, ESO, ESA/Webb, ESA/Hubble & CDS Aladin
SESSION.headers.update(
    {"User-Agent": "LightconeAtlas/1.0 (https://github.com/vsletten/lightcone-atlas; astronomical-education)"}
)

HIPS2FITS_BASE = "https://alasky.cds.unistra.fr/hips-image-services/hips2fits"


def hips_url(hips: str, ra: float, dec: float, fov: float, size: int = 320) -> str:
    params = {
        "hips": hips,
        "width": size,
        "height": size,
        "fov": fov,
        "projection": "TAN",
        "coordsys": "icrs",
        "ra": ra,
        "dec": dec,
        "format": "jpg",
    }
    return f"{HIPS2FITS_BASE}?{urlencode(params)}"


# ============================================================================
# REAL NASA / USGS / JPL / ESA PLANETARY ORBITAL TEXTURES
# ============================================================================
PLANETARY_SPECS: list[dict[str, Any]] = [
    {
        "id": "sun",
        "filename": "sun.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_sun.jpg"],
        "source": "NASA SDO Solar Photosphere Map via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 7.25,
        "radius": 1.78,
    },
    {
        "id": "mercury",
        "filename": "mercury.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_mercury.jpg"],
        "source": "NASA MESSENGER MDIS Global Mosaic via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 0.03,
        "radius": 0.34,
    },
    {
        "id": "venus",
        "filename": "venus.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_venus_atmosphere.jpg"],
        "source": "NASA Magellan / Mariner 10 Global Cloud Map via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 177.36,
        "radius": 0.56,
    },
    {
        "id": "earth",
        "filename": "earth.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg"],
        "source": "NASA Visible Earth Blue Marble Next Generation via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 23.44,
        "radius": 0.62,
    },
    {
        "id": "moon",
        "filename": "moon.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_moon.jpg"],
        "source": "NASA LRO LROC WAC Global Mosaic via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 6.68,
        "radius": 0.25,
    },
    {
        "id": "mars",
        "filename": "mars.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_mars.jpg"],
        "source": "NASA Viking / Mars Global Surveyor Color Mosaic via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 25.19,
        "radius": 0.44,
    },
    {
        "id": "jupiter",
        "filename": "jupiter.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_jupiter.jpg"],
        "source": "NASA Cassini / Hubble Global Cylindrical Mosaic via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 3.13,
        "radius": 1.24,
    },
    {
        "id": "saturn",
        "filename": "saturn.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_saturn.jpg"],
        "source": "NASA Cassini Global Cylindrical Mosaic via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 26.73,
        "radius": 1.04,
    },
    {
        "id": "uranus",
        "filename": "uranus.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_uranus.jpg"],
        "source": "NASA Voyager 2 Global Map via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 97.77,
        "radius": 0.72,
    },
    {
        "id": "neptune",
        "filename": "neptune.jpg",
        "urls": ["https://www.solarsystemscope.com/textures/download/2k_neptune.jpg"],
        "source": "NASA Voyager 2 Global Map via Solar System Scope (CC BY 4.0)",
        "tiltDeg": 28.32,
        "radius": 0.70,
    },
    {
        "id": "pluto",
        "filename": "pluto.jpg",
        "urls": [
            "https://upload.wikimedia.org/wikipedia/commons/a/ad/Pluto_color_mapmosaic.jpg",
        ],
        "source": "NASA/JHUAPL/SwRI New Horizons LORRI+MVIC Global Color Mosaic (PIA11707, Public Domain)",
        "tiltDeg": 122.53,
        "radius": 0.27,
        "fill_unimaged_south_pole": True,
    },
]

SATURN_RING_SPEC: dict[str, Any] = {
    "id": "saturn_ring",
    "filename": "saturn_ring.png",
    "urls": ["https://www.solarsystemscope.com/textures/download/2k_saturn_ring_alpha.png"],
    "source": "NASA/JPL Cassini Radial Ring Albedo & Optical Depth Map via Solar System Scope (CC BY 4.0)",
    "ringInner": 1.26,
    "ringOuter": 2.38,
}


# ============================================================================
# REAL OBSERVATORY DEEP-SKY PLATES (24 EXACT ANCHOR IDS FROM src/data/anchors.js)
# ============================================================================
DSO_SPECS: list[dict[str, Any]] = [
    {
        "id": "orion-nebula",
        "urls": [
            "https://cdn.esahubble.org/archives/images/screen/heic0601a.jpg",
            hips_url("CDS/P/DSS2/color", 83.8221, -5.3911, 1.1),
        ],
        "sources": [
            "NASA, ESA, M. Robberto (STScI/ESA) & HST Orion Treasury Project Team (heic0601a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 4.6,
        "inclined": False,
        "skyFloor": 0.05,
        "gain": 1.25,
    },
    {
        "id": "crab-nebula",
        "urls": [
            "https://cdn.esahubble.org/archives/images/screen/heic0515a.jpg",
            hips_url("CDS/P/DSS2/color", 83.6331, 22.0145, 0.16),
        ],
        "sources": [
            "NASA, ESA, J. Hester & A. Loll (Arizona State University) — HST Crab Nebula (heic0515a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "fit",
        "size": 3.4,
        "inclined": False,
        "skyFloor": 0.05,
        "gain": 1.30,
    },
    {
        "id": "pillars-of-creation",
        "urls": [
            "https://cdn.esawebb.org/archives/images/screen/weic2216b.jpg",
            hips_url("CDS/P/DSS2/color", 274.7000, -13.8070, 0.28),
        ],
        "sources": [
            "NASA, ESA, CSA, STScI — JWST NIRCam Pillars of Creation (weic2216b)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 4.0,
        "inclined": False,
        "skyFloor": 0.05,
        "gain": 1.22,
    },
    {
        "id": "helix-nebula",
        "urls": [
            "https://cdn.eso.org/images/screen/eso0907a.jpg",
            "https://cdn.esahubble.org/archives/images/screen/opo0432d.jpg",
            hips_url("CDS/P/DSS2/color", 337.4106, -20.8371, 0.36),
        ],
        "sources": [
            "ESO Wide Field Imager (La Silla 2.2m) — Helix Nebula NGC 7293 (eso0907a)",
            "NASA, NOAO, ESA, HST Helix Nebula Team (opo0432d)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "fit",
        "size": 3.6,
        "inclined": False,
        "skyFloor": 0.05,
        "gain": 1.28,
    },
    {
        "id": "ring-nebula",
        "urls": [
            "https://cdn.esawebb.org/archives/images/screen/weic2320b.jpg",
            hips_url("CDS/P/DSS2/color", 283.3962, 33.0292, 0.06),
        ],
        "sources": [
            "ESA/Webb, NASA, CSA, M. Barlow, N. Cox, R. Wesson — JWST NIRCam Ring Nebula M57 (weic2320b)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "fit",
        "size": 3.2,
        "inclined": False,
        "skyFloor": 0.05,
        "gain": 1.32,
    },
    {
        "id": "pleiades",
        "urls": [
            hips_url("CDS/P/DSS2/color", 56.7500, 24.1167, 2.2),
        ],
        "sources": [
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS — M45 Pleiades (FOV 2.2°)",
        ],
        "frame": "crop",
        "size": 4.2,
        "inclined": False,
        "skyFloor": 0.08,
        "gain": 1.18,
    },
    {
        "id": "eta-carinae",
        "urls": [
            "https://cdn.esahubble.org/archives/images/screen/heic1912a.jpg",
            "https://cdn.esahubble.org/archives/images/screen/opo9623a.jpg",
            hips_url("CDS/P/DSS2/color", 161.2648, -59.6845, 0.85),
        ],
        "sources": [
            "NASA, ESA, N. Smith (Univ. of Arizona) & J. Morse (BoldlyGo) — HST Eta Carinae Homunculus (heic1912a)",
            "NASA/ESA Hubble Space Telescope — Eta Carinae (opo9623a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 4.6,
        "inclined": False,
        "skyFloor": 0.06,
        "gain": 1.22,
    },
    {
        "id": "omega-centauri",
        "urls": [
            "https://cdn.eso.org/images/screen/eso0844a.jpg",
            hips_url("CDS/P/DSS2/color", 201.6970, -47.4795, 0.75),
        ],
        "sources": [
            "ESO Wide Field Imager (La Silla 2.2m) — Globular Cluster Omega Centauri NGC 5139 (eso0844a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 3.8,
        "inclined": False,
        "skyFloor": 0.08,
        "gain": 1.20,
    },
    {
        "id": "m13-hercules",
        "urls": [
            hips_url("CDS/P/DSS2/color", 250.4235, 36.4613, 0.42),
        ],
        "sources": [
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS — M13 Hercules Globular Cluster (FOV 0.42°)",
        ],
        "frame": "crop",
        "size": 3.4,
        "inclined": False,
        "skyFloor": 0.08,
        "gain": 1.20,
    },
    {
        "id": "sagittarius-a-star",
        "urls": [
            "https://cdn.eso.org/images/screen/eso2208-eht-mwa.jpg",
            hips_url("CDS/P/2MASS/color", 266.4168, -29.0078, 0.45),
        ],
        "sources": [
            "Event Horizon Telescope Collaboration (2022) via ESO — First Image of Sagittarius A* (eso2208-eht-mwa)",
            "2MASS Near-Infrared All-Sky Survey via CDS Aladin HiPS2FITS",
        ],
        "frame": "fit",
        "pad_frac": 0.22,
        "size": 4.8,
        "inclined": False,
        "skyFloor": 0.03,
        "gain": 1.35,
    },
    {
        "id": "lmc",
        "urls": [
            hips_url("CDS/P/Mellinger/color", 80.8942, -69.7561, 11.5),
            hips_url("CDS/P/DSS2/color", 80.8942, -69.7561, 11.5),
        ],
        "sources": [
            "Axel Mellinger All-Sky Optical Mosaic via CDS Aladin HiPS2FITS — Large Magellanic Cloud (FOV 11.5°)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 5.2,
        "inclined": True,
        "tiltX": 0.58,
        "tiltY": -0.25,
        "tiltZ": 0.40,
        "skyFloor": 0.08,
        "gain": 1.15,
    },
    {
        "id": "smc",
        "urls": [
            hips_url("CDS/P/Mellinger/color", 13.1583, -72.8003, 5.5),
            hips_url("CDS/P/DSS2/color", 13.1583, -72.8003, 5.5),
        ],
        "sources": [
            "Axel Mellinger All-Sky Optical Mosaic via CDS Aladin HiPS2FITS — Small Magellanic Cloud (FOV 5.5°)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 3.8,
        "inclined": True,
        "tiltX": 0.72,
        "tiltY": 0.40,
        "tiltZ": -0.20,
        "skyFloor": 0.08,
        "gain": 1.15,
    },
    {
        "id": "andromeda",
        "urls": [
            hips_url("CDS/P/DSS2/color", 10.6847, 41.2687, 3.4),
        ],
        "sources": [
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS — M31 Andromeda Galaxy (FOV 3.4°)",
        ],
        "frame": "crop",
        "size": 5.8,
        "inclined": True,
        "tiltX": 1.15,
        "tiltY": 0.42,
        "tiltZ": 0.62,
        "skyFloor": 0.07,
        "gain": 1.25,
    },
    {
        "id": "triangulum",
        "urls": [
            hips_url("CDS/P/DSS2/color", 23.4621, 30.6599, 1.3),
        ],
        "sources": [
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS — M33 Triangulum Galaxy (FOV 1.3°)",
        ],
        "frame": "crop",
        "size": 3.8,
        "inclined": True,
        "tiltX": 0.92,
        "tiltY": -0.35,
        "tiltZ": 0.45,
        "skyFloor": 0.07,
        "gain": 1.22,
    },
    {
        "id": "m81-bode",
        "urls": [
            "https://cdn.esahubble.org/archives/images/screen/heic0710a.jpg",
            hips_url("CDS/P/DSS2/color", 148.8882, 69.0653, 0.50),
        ],
        "sources": [
            "NASA, ESA & Hubble Heritage Team (STScI/AURA) — HST Spiral Galaxy M81 (heic0710a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "fit",
        "size": 3.9,
        "inclined": True,
        "tiltX": 1.02,
        "tiltY": 0.32,
        "tiltZ": -0.30,
        "skyFloor": 0.07,
        "gain": 1.24,
    },
    {
        "id": "m82-cigar",
        "urls": [
            "https://cdn.esahubble.org/archives/images/screen/heic0604a.jpg",
            hips_url("CDS/P/DSS2/color", 148.9685, 69.6797, 0.24),
        ],
        "sources": [
            "NASA, ESA & Hubble Heritage Team (STScI/AURA) — HST Starburst Galaxy M82 (heic0604a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "fit",
        "size": 3.4,
        "inclined": True,
        "tiltX": 1.32,
        "tiltY": -0.40,
        "tiltZ": 0.48,
        "skyFloor": 0.06,
        "gain": 1.30,
    },
    {
        "id": "centaurus-a",
        "urls": [
            "https://cdn.eso.org/images/screen/eso0903a.jpg",
            hips_url("CDS/P/DSS2/color", 201.3651, -43.0191, 0.55),
        ],
        "sources": [
            "ESO/WFI (Optical) + MPIfR/ESO/APEX + NASA/CXC/CfA — Centaurus A NGC 5128 (eso0903a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "fit",
        "size": 4.2,
        "inclined": True,
        "tiltX": 1.05,
        "tiltY": 0.65,
        "tiltZ": -0.45,
        "skyFloor": 0.07,
        "gain": 1.22,
    },
    {
        "id": "whirlpool-m51",
        "urls": [
            "https://cdn.esahubble.org/archives/images/screen/heic0506a.jpg",
            hips_url("CDS/P/DSS2/color", 202.4696, 47.1953, 0.26),
        ],
        "sources": [
            "NASA, ESA, S. Beckwith (STScI) & Hubble Heritage Team — HST Whirlpool Galaxy M51 (heic0506a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "fit",
        "size": 4.2,
        "inclined": True,
        "tiltX": 0.38,
        "tiltY": 0.22,
        "tiltZ": 0.18,
        "skyFloor": 0.06,
        "gain": 1.28,
    },
    {
        "id": "sombrero-m104",
        "urls": [
            "https://cdn.esahubble.org/archives/images/screen/opo0328a.jpg",
            hips_url("CDS/P/DSS2/color", 189.9976, -11.6231, 0.22),
        ],
        "sources": [
            "NASA & Hubble Heritage Team (STScI/AURA) — HST Sombrero Galaxy M104 (opo0328a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "fit",
        "size": 4.4,
        "inclined": True,
        "tiltX": 1.38,
        "tiltY": -0.25,
        "tiltZ": 0.22,
        "skyFloor": 0.06,
        "gain": 1.32,
    },
    {
        "id": "m87-virgo",
        "urls": [
            "https://cdn.eso.org/images/screen/eso1907a.jpg",
            hips_url("CDS/P/DSS2/color", 187.7059, 12.3911, 0.15),
        ],
        "sources": [
            "Event Horizon Telescope Collaboration (2019) via ESO — First Image of Black Hole M87* (eso1907a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "zoom": 1.45,
        "size": 4.8,
        "inclined": False,
        "skyFloor": 0.03,
        "gain": 1.35,
    },
    {
        "id": "coma-cluster",
        "urls": [
            hips_url("CDS/P/DESI-Legacy-Surveys/DR10/color", 194.9530, 27.9807, 0.45),
            hips_url("CDS/P/DSS2/color", 194.9530, 27.9807, 0.65),
        ],
        "sources": [
            "DESI Legacy Imaging Surveys DR10 (DECam/BASS/MzLS) via CDS Aladin HiPS2FITS — Coma Cluster Abell 1656",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 4.4,
        "inclined": False,
        "skyFloor": 0.07,
        "gain": 1.20,
    },
    {
        "id": "bullet-cluster",
        "urls": [
            "https://cdn.esahubble.org/archives/images/screen/opo0639a.jpg",
            hips_url("CDS/P/DSS2/color", 104.6579, -55.9500, 0.16),
        ],
        "sources": [
            "NASA/CXC/CfA (M. Markevitch et al.) + NASA/STScI/Magellan (D. Clowe et al.) — Bullet Cluster 1E 0657-56 (opo0639a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 4.2,
        "inclined": False,
        "skyFloor": 0.06,
        "gain": 1.28,
    },
    {
        "id": "3c-273",
        "urls": [
            "https://cdn.esahubble.org/archives/images/screen/potw1346a.jpg",
            hips_url("CDS/P/DSS2/color", 187.2779, 2.0524, 0.08),
        ],
        "sources": [
            "ESA/Hubble & NASA — Quasar 3C 273 (potw1346a)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 3.2,
        "inclined": False,
        "skyFloor": 0.07,
        "gain": 1.25,
    },
    {
        "id": "jades-gs-z14-0",
        "urls": [
            "https://cdn.esawebb.org/archives/images/screen/jades5.jpg",
            hips_url("CDS/P/DSS2/color", 53.0829, -27.8556, 0.06),
        ],
        "sources": [
            "NASA, ESA, CSA, STScI, B. Robertson (UC Santa Cruz), B. Johnson (CfA), S. Tacchella (Cambridge), P. Cargile (CfA) — JWST NIRCam JADES-GS-z14-0 Deep Field (jades5)",
            "Digitized Sky Survey 2 (DSS2 Color) via CDS Aladin HiPS2FITS",
        ],
        "frame": "crop",
        "size": 3.6,
        "inclined": False,
        "skyFloor": 0.04,
        "gain": 1.35,
    },
]


def fetch_image_with_fallback(
    cache_stem: str, urls: list[str], sources: list[str], timeout: int = 45
) -> tuple[Image.Image, str, str]:
    """Download first valid real image from candidate URLs with local cache in scripts/_cache/textures/."""
    last_err: Exception | None = None
    for idx, url in enumerate(urls):
        src_label = sources[idx] if idx < len(sources) else sources[-1]
        cache_file = TEX_CACHE_DIR / f"{cache_stem}_src{idx}.bin"
        raw: bytes | None = None
        if cache_file.exists() and cache_file.stat().st_size > 1000:
            raw = cache_file.read_bytes()
        else:
            for attempt in range(1, 4):
                try:
                    r = SESSION.get(url, timeout=timeout)
                    r.raise_for_status()
                    ct = (r.headers.get("Content-Type") or "").lower()
                    if "image" not in ct and not r.content[:4].startswith((b"\xff\xd8", b"\x89PNG")):
                        raise ValueError(f"Non-image Content-Type={ct!r}")
                    raw = r.content
                    cache_file.write_bytes(raw)
                    break
                except Exception as exc:
                    last_err = exc
                    if attempt < 3:
                        time.sleep(1.5 * attempt)
        if raw is not None:
            try:
                im = Image.open(io.BytesIO(raw))
                im.load()
                return im, url, src_label
            except Exception as exc:
                last_err = exc
                if cache_file.exists():
                    cache_file.unlink()
    raise RuntimeError(f"All URLs failed for {cache_stem}: {last_err}")


def fill_pluto_unimaged_south_pole(im: Image.Image) -> Image.Image:
    """Smoothly extrapolate ONLY the zero-data black winter-night southern polar cap of NASA PIA11707.

    Every single observed NASA New Horizons LORRI+MVIC pixel is preserved 100% verbatim; only
    the un-illuminated southern polar winter blackout (pure black no-data mask below ~38°S and the
    narrow black mosaic slit) is gently blended from the adjacent observed southern-boundary albedo
    toward a muted dark polar dusk so the 3D sphere renders cleanly without a jagged black cutout.
    """
    arr = np.asarray(im.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape

    # Identify exact no-data black mask in southern hemisphere (y >= 55% height)
    luma = arr.max(axis=2)
    mask = np.zeros((h, w), dtype=bool)
    south_start = int(h * 0.55)
    mask[south_start:, :] = luma[south_start:, :] < 5.0

    # Dilate mask slightly (2 px) only where adjacent to pure-black blackout to avoid dark JPEG halo
    from PIL import Image as _Img

    mask_im = _Img.fromarray((mask.astype(np.uint8) * 255))
    mask_dil = np.asarray(mask_im.filter(ImageFilter.MaxFilter(5))) > 127
    # Restrict strictly to southern hemisphere
    mask_dil[:south_start, :] = False

    # Build smooth longitudinal boundary color just above the un-imaged south polar cap
    out = arr.copy()
    # Compute dark dusty tholin polar dusk target from median of the lowest observed southern latitudes
    valid_south = arr[south_start:, :][~mask_dil[south_start:, :]]
    polar_target = np.percentile(valid_south, 22, axis=0) * 0.62 if valid_south.size else np.array([48.0, 38.0, 34.0])

    # Pass 1: fill internal narrow slits (valid pixels both above and below) by vertical linear interp
    # Pass 2: extrapolate below the last valid pixel downward toward polar_target
    for x in range(w):
        col_mask = mask_dil[:, x]
        valid_ys = np.where(~col_mask)[0]
        if valid_ys.size == 0:
            continue
        last_y = int(valid_ys[-1])
        # Fill any black gap above last_y (e.g. narrow horizontal seam below Cthulhu Macula)
        gap_ys = np.where(col_mask[:last_y])[0]
        if gap_ys.size > 0:
            # Interpolate each channel vertically across valid rows
            for c in range(3):
                out[gap_ys, x, c] = np.interp(gap_ys, valid_ys, arr[valid_ys, x, c])
        # Smoothly taper from last valid row downward to uniform dark polar dusk (zero vertical streaks)
        if last_y < h - 1:
            sample_top = max(south_start, last_y - 8)
            edge_rows = valid_ys[(valid_ys >= sample_top) & (valid_ys <= last_y)]
            edge_col = arr[edge_rows, x, :].mean(axis=0) if edge_rows.size else polar_target
            ys = np.arange(last_y + 1, h, dtype=np.float32)
            # Exponentially decay longitudinal detail within ~48 rows into smooth polar dusk
            decay = 1.0 - np.exp(-(ys - last_y) / 36.0)
            out[last_y + 1 :, x, :] = (
                edge_col[None, :] * (1.0 - decay[:, None])
                + polar_target[None, :] * decay[:, None]
            )

    # Apply smooth wide Gaussian blur strictly inside the filled un-imaged cap (periodic wrap in longitude)
    pad_x = 64
    wrapped = np.concatenate([out[:, -pad_x:, :], out, out[:, :pad_x, :]], axis=1)
    blurred_wrap = np.asarray(
        Image.fromarray(np.clip(wrapped, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=26.0)),
        dtype=np.float32,
    )
    blurred = blurred_wrap[:, pad_x : pad_x + w, :]

    # Keep exact crisp original NASA pixels everywhere outside mask_dil; softly blend just inside the cap
    cap_interior = np.asarray(
        Image.fromarray((mask_dil.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=6.0)),
        dtype=np.float32,
    ) / 255.0
    blend = np.where(mask_dil, np.clip((cap_interior - 0.35) / 0.65, 0.0, 1.0), 0.0)
    cap_filled = out * (1.0 - blend[:, :, None]) + blurred * blend[:, :, None]
    final = np.where(mask_dil[:, :, None], cap_filled, arr)
    return Image.fromarray(np.clip(final, 0, 255).astype(np.uint8), mode="RGB")


def frame_square_plate(
    im: Image.Image,
    target_size: int = 320,
    mode: str = "crop",
    zoom: float = 1.0,
    pad_frac: float = 0.0,
) -> Image.Image:
    """Convert real observatory image to clean square 320x320 RGB plate without stretching."""
    rgb = im.convert("RGB")
    w, h = rgb.size

    if mode == "fit" or pad_frac > 0.0:
        # Compute dark outer sky pedestal from perimeter pixels so padding blends invisibly in WebGL
        arr = np.asarray(rgb, dtype=np.float64)
        border = np.concatenate(
            [arr[0, :, :], arr[-1, :, :], arr[:, 0, :], arr[:, -1, :]], axis=0
        )
        bg = tuple(int(np.clip(np.percentile(border[:, c], 25), 0, 24)) for c in range(3))
        base_side = max(w, h) if mode == "fit" else min(w, h)
        if mode != "fit":
            left = (w - base_side) // 2
            top = (h - base_side) // 2
            rgb = rgb.crop((left, top, left + base_side, top + base_side))
            w, h = rgb.size
        side = int(round(base_side * (1.0 + 2.0 * pad_frac)))
        canvas = Image.new("RGB", (side, side), bg)
        ox = (side - w) // 2
        oy = (side - h) // 2
        canvas.paste(rgb, (ox, oy))
        if zoom > 1.0:
            crop_s = int(round(side / zoom))
            c0 = (side - crop_s) // 2
            canvas = canvas.crop((c0, c0, c0 + crop_s, c0 + crop_s))
        return canvas.resize((target_size, target_size), Image.Resampling.LANCZOS)

    # Centered square crop (with optional center zoom)
    side = int(round(min(w, h) / max(1.0, zoom)))
    left = (w - side) // 2
    top = (h - side) // 2
    cropped = rgb.crop((left, top, left + side, top + side))
    if cropped.size == (target_size, target_size):
        return cropped
    return cropped.resize((target_size, target_size), Image.Resampling.LANCZOS)


def verify_rgb_image(path: Path, expected_size: tuple[int, int], min_std: float) -> dict[str, Any]:
    with Image.open(path) as im:
        if im.size != expected_size:
            raise ValueError(f"{path.name}: size {im.size} != {expected_size}")
        if im.mode != "RGB":
            raise ValueError(f"{path.name}: mode {im.mode} != RGB")
        arr = np.asarray(im, dtype=np.float64)
        std_val = float(arr.std())
        mean_val = float(arr.mean())
        if std_val <= min_std:
            raise ValueError(f"{path.name}: std={std_val:.2f} <= {min_std} (blank or low-contrast!)")
        return {
            "width": im.size[0],
            "height": im.size[1],
            "mode": im.mode,
            "bytes": path.stat().st_size,
            "mean": round(mean_val, 1),
            "std": round(std_val, 1),
        }


def build_textures() -> Path:
    print("=" * 72)
    print("LIGHTCONE // Building Real NASA/ESA/Hubble/JWST/EHT/DSS2 Textures")
    print("=" * 72)

    manifest_bodies: dict[str, Any] = {}
    manifest_dso: dict[str, Any] = {}
    total_bytes = 0

    # 1. Planetary Orbital Maps (1024x512 RGB JPEG q=84)
    print("\n[textures] Building 11 planetary orbital maps (1024x512 RGB JPEG)...")
    for spec in PLANETARY_SPECS:
        bid = spec["id"]
        im, used_url, used_src = fetch_image_with_fallback(
            f"body_{bid}", spec["urls"], [spec["source"]]
        )
        rgb = im.convert("RGB")
        if spec.get("fill_unimaged_south_pole"):
            # Resize to 1024x512 first? No, inpaint at 2048x1024 for razor-sharp edge then downsample cleanly
            rgb = rgb.resize((2048, 1024), Image.Resampling.LANCZOS)
            rgb = fill_pluto_unimaged_south_pole(rgb)
        out_im = rgb.resize((1024, 512), Image.Resampling.LANCZOS)
        out_path = BODIES_DIR / spec["filename"]
        out_im.save(out_path, format="JPEG", quality=84, optimize=True, progressive=True)

        # Uranus/Neptune are genuinely smooth ice-giant atmospheres -> allow min_std >= 4.0
        min_std = 4.0 if bid in ("uranus", "neptune") else 10.0
        stats = verify_rgb_image(out_path, (1024, 512), min_std=min_std)
        total_bytes += stats["bytes"]
        manifest_bodies[bid] = {
            "path": f"/textures/bodies/{spec['filename']}",
            "width": stats["width"],
            "height": stats["height"],
            "mode": stats["mode"],
            "bytes": stats["bytes"],
            "mean": stats["mean"],
            "std": stats["std"],
            "tiltDeg": spec["tiltDeg"],
            "radius": spec["radius"],
            "source": used_src,
            "upstreamUrl": used_url,
        }
        print(
            f"  [body] {spec['filename']:16s} | {stats['width']}x{stats['height']} RGB  | "
            f"{stats['bytes']/1024:6.1f} KB | mean={stats['mean']:5.1f} std={stats['std']:5.1f}"
        )

    # 2. Saturn's Cassini Radial Ring Alpha Map (1024x64 RGBA PNG)
    ring_im, ring_url, ring_src = fetch_image_with_fallback(
        "body_saturn_ring", SATURN_RING_SPEC["urls"], [SATURN_RING_SPEC["source"]]
    )
    ring_rgba = ring_im.convert("RGBA").resize((1024, 64), Image.Resampling.LANCZOS)
    ring_path = BODIES_DIR / SATURN_RING_SPEC["filename"]
    ring_rgba.save(ring_path, format="PNG", optimize=True)
    with Image.open(ring_path) as chk:
        if chk.size != (1024, 64) or chk.mode != "RGBA":
            raise ValueError(f"saturn_ring.png invalid: {chk.size} {chk.mode}")
        rarr = np.asarray(chk, dtype=np.float64)
        alpha_std = float(rarr[:, :, 3].std())
        if alpha_std <= 30.0:
            raise ValueError(f"saturn_ring.png alpha_std={alpha_std:.1f} too flat!")
        r_bytes = ring_path.stat().st_size
        total_bytes += r_bytes
        manifest_bodies["saturn_ring"] = {
            "path": f"/textures/bodies/{SATURN_RING_SPEC['filename']}",
            "width": 1024,
            "height": 64,
            "mode": "RGBA",
            "bytes": r_bytes,
            "alphaStd": round(alpha_std, 1),
            "ringInner": SATURN_RING_SPEC["ringInner"],
            "ringOuter": SATURN_RING_SPEC["ringOuter"],
            "source": ring_src,
            "upstreamUrl": ring_url,
        }
        print(
            f"  [body] {'saturn_ring.png':16s} | 1024x64  RGBA | "
            f"{r_bytes/1024:6.1f} KB | alpha_std={alpha_std:5.1f}"
        )

    # 3. 24 Real Observatory Deep-Sky Plates (320x320 RGB JPEG q=84)
    print("\n[textures] Building 24 real observatory deep-sky plates (320x320 RGB JPEG)...")
    for spec in DSO_SPECS:
        did = spec["id"]
        im, used_url, used_src = fetch_image_with_fallback(
            f"dso_{did}", spec["urls"], spec["sources"]
        )
        sq = frame_square_plate(
            im,
            target_size=320,
            mode=spec.get("frame", "crop"),
            zoom=float(spec.get("zoom", 1.0)),
            pad_frac=float(spec.get("pad_frac", 0.0)),
        )
        out_path = DSO_DIR / f"{did}.jpg"
        sq.save(out_path, format="JPEG", quality=84, optimize=True, progressive=True)

        stats = verify_rgb_image(out_path, (320, 320), min_std=12.0)
        total_bytes += stats["bytes"]
        entry: dict[str, Any] = {
            "path": f"/textures/dso/{did}.jpg",
            "width": stats["width"],
            "height": stats["height"],
            "mode": stats["mode"],
            "bytes": stats["bytes"],
            "mean": stats["mean"],
            "std": stats["std"],
            "size": spec["size"],
            "inclined": spec["inclined"],
            "skyFloor": spec["skyFloor"],
            "gain": spec["gain"],
            "source": used_src,
            "upstreamUrl": used_url,
        }
        if spec["inclined"]:
            entry["tiltX"] = spec.get("tiltX", 0.0)
            entry["tiltY"] = spec.get("tiltY", 0.0)
            entry["tiltZ"] = spec.get("tiltZ", 0.0)
        manifest_dso[did] = entry
        print(
            f"  [dso ] {did+'.jpg':24s} | 320x320  RGB  | "
            f"{stats['bytes']/1024:5.1f} KB | mean={stats['mean']:5.1f} std={stats['std']:5.1f} | {used_src[:54]}"
        )

    # 4. Write public/textures/manifest.json
    manifest_payload = {
        "generated": utc_now_iso(),
        "totalBodies": len(manifest_bodies),
        "totalDso": len(manifest_dso),
        "totalBytes": total_bytes,
        "bodies": manifest_bodies,
        "dso": manifest_dso,
    }
    manifest_path = TEXTURES_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest_payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(
        f"\n[textures] Wrote {manifest_path.relative_to(ROOT_DIR)} | "
        f"{len(manifest_bodies)} body maps + {len(manifest_dso)} DSO plates | "
        f"TOTAL = {total_bytes/1024/1024:.2f} MB ({total_bytes:,} bytes)"
    )
    return manifest_path


if __name__ == "__main__":
    build_textures()
