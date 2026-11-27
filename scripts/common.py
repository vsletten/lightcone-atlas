"""Shared utilities, Planck 2018 ΛCDM cosmology, and VizieR/HTTP helpers for LIGHTCONE data scripts."""
from __future__ import annotations

import hashlib
import json
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "public" / "data"
CACHE_DIR = ROOT_DIR / "scripts" / "_cache"

DATA_DIR.mkdir(parents=True, exist_ok=True)
CACHE_DIR.mkdir(parents=True, exist_ok=True)

# Exact constants matching src/cosmology.js (Planck 2018 ΛCDM)
C_KM_S = 299792.458
PC_TO_LY = 3.261563777
MPC_TO_LY = 3.261563777e6
H0_PLANCK = 67.4
OM_PLANCK = 0.315
OL_PLANCK = 0.685
OR_PLANCK = 9.15e-5
OK_PLANCK = 1.0 - OM_PLANCK - OL_PLANCK - OR_PLANCK
DH_MPC = C_KM_S / H0_PLANCK

# Official Harvard CfA VizieR mirror (reliable HTTPS access to all CDS VizieR catalogs)
VIZIER_ASU_URL = "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv"

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "LIGHTCONE-Atlas-Pipeline/1.0 (empirical-astronomy)"})


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def comoving_distance_mpc(z: float) -> float:
    """Exact Planck 2018 ΛCDM comoving radial distance in Mpc via composite Simpson's rule."""
    if not math.isfinite(z) or z <= 0.0:
        return 0.0
    n = 200
    zs = np.linspace(0.0, float(z), n + 1)
    zp1 = 1.0 + zs
    e_z = np.sqrt(
        np.maximum(
            1e-12,
            OR_PLANCK * zp1**4 + OM_PLANCK * zp1**3 + OK_PLANCK * zp1**2 + OL_PLANCK,
        )
    )
    inv_e = 1.0 / e_z
    # Composite Simpson's rule (n is even)
    h = float(z) / n
    integral = (h / 3.0) * (
        inv_e[0] + inv_e[-1] + 4.0 * np.sum(inv_e[1:-1:2]) + 2.0 * np.sum(inv_e[2:-2:2])
    )
    return float(DH_MPC * integral)


def comoving_distance_mpc_vec(z_arr: np.ndarray) -> np.ndarray:
    """Vectorized Planck 2018 ΛCDM comoving distance via dense precomputed lookup table."""
    z_arr = np.asarray(z_arr, dtype=np.float64)
    z_max = float(np.nanmax(z_arr)) if z_arr.size else 1.0
    z_max = max(z_max, 0.1)
    # Build high-resolution grid from 0 to z_max
    n = 2000
    z_grid = np.linspace(0.0, z_max, n + 1)
    zp1 = 1.0 + z_grid
    inv_e = 1.0 / np.sqrt(
        np.maximum(
            1e-12,
            OR_PLANCK * zp1**4 + OM_PLANCK * zp1**3 + OK_PLANCK * zp1**2 + OL_PLANCK,
        )
    )
    dz = z_grid[1] - z_grid[0]
    # Cumulative trapezoid (with dz ~ 0.0003 error < 1e-9)
    cum = np.zeros_like(z_grid)
    cum[1:] = np.cumsum(0.5 * (inv_e[:-1] + inv_e[1:]) * dz) * DH_MPC
    return np.interp(np.maximum(0.0, z_arr), z_grid, cum)


def norm_ra(ra: float, decimals: int = 3) -> float:
    """Normalize RA to [0, 360) with safe rounding so 359.9999 never rounds to 360.0."""
    val = round(float(ra) % 360.0, decimals)
    if val >= 360.0 or val < 0.0:
        val = 0.0
    return val


def norm_dec(dec: float, decimals: int = 3) -> float:
    """Clamp and round Dec to [-90, 90]."""
    val = max(-90.0, min(90.0, float(dec)))
    return round(val, decimals)


def round_sig(val: float, sig: int = 4) -> float:
    """Round a positive finite number to `sig` significant figures cleanly."""
    val = float(val)
    if val == 0.0 or not math.isfinite(val):
        return 0.0
    exp = math.floor(math.log10(abs(val)))
    digits = max(0, sig - 1 - exp)
    res = round(val, digits)
    return int(res) if digits == 0 and abs(res) >= 10 ** (sig - 1) else res


def parse_float(s: str | None) -> float | None:
    if s is None:
        return None
    s = s.strip()
    if not s or s in ("--", "---", "null", "NULL", "NaN", "nan", "-"):
        return None
    try:
        v = float(s)
        return v if math.isfinite(v) else None
    except ValueError:
        return None


def fetch_url_cached(
    url: str,
    params: dict[str, Any] | None = None,
    cache_name: str | None = None,
    timeout: int = 90,
    retries: int = 3,
) -> bytes:
    """Download URL with optional local cache in scripts/_cache/ and exponential backoff."""
    if cache_name is None:
        key_str = url + "|" + json.dumps(params or {}, sort_keys=True)
        h = hashlib.sha256(key_str.encode()).hexdigest()[:16]
        cache_path = CACHE_DIR / f"url_{h}.bin"
    else:
        cache_path = CACHE_DIR / cache_name

    if cache_path.exists() and cache_path.stat().st_size > 0:
        return cache_path.read_bytes()

    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            r = SESSION.get(url, params=params, timeout=timeout)
            r.raise_for_status()
            data = r.content
            cache_path.write_bytes(data)
            return data
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(2.0 * attempt)
    raise RuntimeError(f"Failed fetching {url} ({params}): {last_err}")


def fetch_vizier_tsv(
    source: str,
    columns: list[str] | None = None,
    filters: dict[str, str] | None = None,
    max_rows: int = 100000,
    add_j2000: bool = True,
    cache_name: str | None = None,
    timeout: int = 120,
) -> tuple[list[str], list[list[str]]]:
    """Query CDS VizieR (via Harvard CfA mirror) in TSV format and parse cleanly."""
    params: dict[str, str] = {
        "-source": source,
        "-out.max": str(max_rows),
    }
    if columns:
        params["-out"] = ",".join(columns)
    if add_j2000:
        params["-out.add"] = "_RAJ2000,_DEJ2000"
    if filters:
        params.update(filters)

    raw = fetch_url_cached(VIZIER_ASU_URL, params=params, cache_name=cache_name, timeout=timeout)
    text = raw.decode("utf-8", errors="replace")

    header: list[str] | None = None
    rows: list[list[str]] = []
    skip_units_sep = 0

    for line in text.splitlines():
        if not line or line.startswith("#"):
            continue
        if header is None:
            header = [c.strip() for c in line.split("\t")]
            skip_units_sep = 2  # VizieR TSV has units line + dashed separator line
            continue
        if skip_units_sep > 0:
            skip_units_sep -= 1
            continue
        parts = line.split("\t")
        if len(parts) < len(header):
            parts.extend([""] * (len(header) - len(parts)))
        rows.append([p.strip() for p in parts[: len(header)]])

    if header is None:
        raise RuntimeError(f"Empty VizieR TSV response for {source} with filters={filters}")
    return header, rows


def write_compact_json(path: Path, payload: dict[str, Any]) -> int:
    """Write strictly valid JSON (allow_nan=False) with compact separators and return byte size."""
    text = json.dumps(payload, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    path.write_text(text, encoding="utf-8")
    return path.stat().st_size
