"""Build public/data/galaxies.json (~24,500 real 3D galaxies) forming the Local Group,
Local Universe superclusters & voids, and deep Cosmic Web filaments out to z = 0.55:

  (A) Full-sky Nearby Universe (~13,500 galaxies):
      - Authoritative Local Group & Messier/NGC anchor galaxies (OpenNGC coords + NED/McConnachie/CF4 distances)
      - 2MASS Redshift Survey 2MRS (Huchra+2012, VizieR J/ApJS/199/26/table3, 43,533 full-sky galaxies)
      - Cosmicflows-4 (Tully+2023, VizieR J/ApJ/944/94/table2) redshift-independent distance moduli DM for z <= 0.006
  (B) Deep Cosmic Web (~11,000 galaxies, z = 0.04 to 0.55):
      - SDSS DR12 Galaxy Groups & Filaments (Tempel+2017, VizieR J/A+A/602/A100/table1): Sloan Great Wall & Northern Web
      - 2dFGRS (Colless+2003, VizieR VII/250/2dfgrs): SGP & NGP Cosmic Web wedges
      - GLADE+ Spectroscopic Galaxies (Dálya+2022, VizieR VII/291/gladep, Type=G, f_z=3): deep Cosmic Web z=0.18..0.55

Comoving distances dist_mpc for z > 0.006 computed with exact Planck 2018 ΛCDM
(H0=67.4, Om=0.315, Ol=0.685, Or=9.15e-5).

Schema:
{
  "meta": { "source": "...", "count": N, "z_max": ZMAX, "generated": "ISO" },
  "fields": ["ra", "dec", "z", "dist_mpc", "mag", "name"],
  "rows": [[ra, dec, z, dist_mpc, mag, name], ...]
}
"""
from __future__ import annotations

import csv
import io
import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    C_KM_S,
    DATA_DIR,
    comoving_distance_mpc,
    comoving_distance_mpc_vec,
    fetch_url_cached,
    fetch_vizier_tsv,
    norm_dec,
    norm_ra,
    parse_float,
    round_sig,
    utc_now_iso,
    write_compact_json,
)

OPENNGC_URL = "https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/NGC.csv"


def parse_hms_ra(s: str) -> float | None:
    parts = s.strip().split(":")
    if len(parts) != 3:
        return None
    try:
        return (float(parts[0]) + float(parts[1]) / 60.0 + float(parts[2]) / 3600.0) * 15.0
    except ValueError:
        return None


def parse_dms_dec(s: str) -> float | None:
    s = s.strip()
    if not s:
        return None
    sign = -1.0 if s.startswith("-") else 1.0
    parts = s.lstrip("+-").split(":")
    if len(parts) != 3:
        return None
    try:
        return sign * (float(parts[0]) + float(parts[1]) / 60.0 + float(parts[2]) / 3600.0)
    except ValueError:
        return None


def load_openngc_galaxies() -> tuple[dict[str, dict], dict[tuple[int, int], list[dict]]]:
    """Load OpenNGC galaxy entries indexed by name and by 0.5-deg sky grid for fast cross-matching."""
    raw = fetch_url_cached(OPENNGC_URL, cache_name="openngc.csv", timeout=60)
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8", errors="replace")), delimiter=";")
    by_key: dict[str, dict] = {}
    grid: dict[tuple[int, int], list[dict]] = defaultdict(list)

    for r in reader:
        gtype = (r.get("Type") or "").strip()
        if gtype not in ("G", "GGroup", "GPair", "GTrpl"):
            continue
        ra = parse_hms_ra(r.get("RA") or "")
        dec = parse_dms_dec(r.get("Dec") or "")
        if ra is None or dec is None:
            continue
        name = (r.get("Name") or "").strip()
        m_num = (r.get("M") or "").strip().lstrip("0")
        common = (r.get("Common names") or "").split(",")[0].strip()
        vmag = parse_float(r.get("V-Mag")) or parse_float(r.get("B-Mag")) or 12.0

        label = f"M{m_num}" if m_num else name
        if m_num and common and len(common) <= 24:
            label = f"M{m_num} {common}" if not common.startswith(f"M{m_num}") else common
        elif not m_num and common and len(common) <= 22:
            label = f"{name} {common}"

        entry = {"ra": ra, "dec": dec, "name": name, "messier": f"M{m_num}" if m_num else "", "label": label, "mag": vmag}
        by_key[name.upper().replace(" ", "")] = entry
        if m_num:
            by_key[f"M{m_num}"] = entry
        cell = (int(ra * 2), int((dec + 90.0) * 2))
        grid[cell].append(entry)

    return by_key, grid


def match_sky_grid(
    ra: float, dec: float, grid: dict[tuple[int, int], list[dict]], max_deg: float = 0.04
) -> dict | None:
    cx, cy = int(ra * 2), int((dec + 90.0) * 2)
    cos_d = max(0.05, math.cos(math.radians(dec)))
    best = None
    best_d2 = max_deg * max_deg
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for cand in grid.get(((cx + dx) % 720, cy + dy), ()):
                dra = abs(ra - cand["ra"])
                if dra > 180.0:
                    dra = 360.0 - dra
                d2 = (dra * cos_d) ** 2 + (dec - cand["dec"]) ** 2
                if d2 < best_d2:
                    best_d2 = d2
                    best = cand
    return best


def load_cf4_nearby_grid() -> dict[tuple[int, int], list[dict]]:
    """Load Cosmicflows-4 (J/ApJ/944/94/table2) nearby distance moduli for z <= 0.01."""
    print("[galaxies] Fetching Cosmicflows-4 nearby distance moduli (J/ApJ/944/94/table2)...")
    header, rows = fetch_vizier_tsv(
        source="J/ApJ/944/94/table2",
        columns=["_RAJ2000", "_DEJ2000", "Vcmb", "DM"],
        filters={"Vcmb": "<3000", "DM": ">15"},
        max_rows=15000,
        add_j2000=False,
        cache_name="vizier_cf4_near.tsv",
    )
    idx = {c: i for i, c in enumerate(header)}
    grid: dict[tuple[int, int], list[dict]] = defaultdict(list)
    count = 0
    for r in rows:
        ra = parse_float(r[idx["_RAJ2000"]])
        dec = parse_float(r[idx["_DEJ2000"]])
        dm = parse_float(r[idx["DM"]])
        if None in (ra, dec, dm) or dm < 18.0 or dm > 38.0:
            continue
        dist_mpc = 10.0 ** ((dm - 25.0) / 5.0)
        if not (0.05 <= dist_mpc <= 120.0):
            continue
        cell = (int(ra * 2), int((dec + 90.0) * 2))
        grid[cell].append({"ra": ra, "dec": dec, "dist_mpc": dist_mpc})
        count += 1
    print(f"[galaxies]   Cosmicflows-4 nearby anchors indexed: {count:,}")
    return grid


def build_iconic_anchors(ngc_by_key: dict[str, dict]) -> tuple[list[list], set[tuple[int, int]]]:
    """Authoritative Local Group + Messier/Cluster anchor galaxies with exact published distances."""
    # (name, ra, dec, z, dist_mpc, mag) — coordinates from ICRS/OpenNGC, distances from McConnachie 2012 / CF4 / NED
    anchors_spec = [
        # Local Group (0.05 - 1.5 Mpc)
        ("LMC (Large Magellanic Cloud)", 80.894, -69.756, 0.00093, 0.050, 0.9),
        ("SMC (Small Magellanic Cloud)", 13.158, -72.800, 0.00053, 0.061, 2.7),
        ("M31 Andromeda Galaxy", 10.685, 41.269, -0.00100, 0.778, 3.4),
        ("M32", 10.674, 40.865, -0.00067, 0.763, 8.1),
        ("M110", 10.092, 41.685, -0.00068, 0.820, 8.5),
        ("M33 Triangulum Galaxy", 23.462, 30.660, -0.00060, 0.840, 5.7),
        ("NGC 6822 Barnard's Galaxy", 296.236, -14.789, -0.00019, 0.490, 9.3),
        ("IC 10", 5.072, 59.304, -0.00116, 0.660, 10.4),
        ("NGC 185", 9.742, 48.337, -0.00067, 0.617, 9.2),
        ("NGC 147", 8.300, 48.509, -0.00064, 0.676, 9.5),
        ("WLM (Wolf-Lundmark-Melotte)", 0.492, -15.461, -0.00041, 0.933, 11.0),
        ("IC 1613", 16.199, 2.118, -0.00078, 0.755, 9.9),
        ("Fornax Dwarf Spheroidal", 39.997, -34.449, 0.00018, 0.147, 9.3),
        ("Sculptor Dwarf Spheroidal", 15.039, -33.709, 0.00037, 0.086, 10.1),
        ("Leo I Dwarf", 152.117, 12.306, 0.00095, 0.254, 11.2),
        # Nearby Groups & Iconic Messier/NGC Galaxies (2 - 250 Mpc)
        ("NGC 253 Sculptor Galaxy", 11.888, -25.288, 0.00081, 3.50, 7.2),
        ("M81 Bode's Galaxy", 148.888, 69.065, -0.00011, 3.63, 6.9),
        ("M82 Cigar Galaxy", 148.968, 69.680, 0.00068, 3.53, 8.4),
        ("Centaurus A (NGC 5128)", 201.365, -43.019, 0.00183, 3.80, 6.8),
        ("M83 Southern Pinwheel", 204.254, -29.866, 0.00171, 4.66, 7.5),
        ("M94 Croc's Eye Galaxy", 192.721, 41.120, 0.00103, 4.41, 8.2),
        ("M64 Black Eye Galaxy", 194.182, 21.683, 0.00136, 5.30, 8.5),
        ("M101 Pinwheel Galaxy", 210.802, 54.349, 0.00080, 6.40, 7.9),
        ("M106", 184.740, 47.304, 0.00149, 7.58, 8.4),
        ("M51 Whirlpool Galaxy", 202.470, 47.195, 0.00154, 8.58, 8.4),
        ("M63 Sunflower Galaxy", 198.956, 42.029, 0.00168, 8.99, 8.6),
        ("M74 Phantom Galaxy", 24.174, 15.783, 0.00219, 9.77, 9.4),
        ("M104 Sombrero Galaxy", 189.998, -11.623, 0.00342, 9.55, 8.0),
        ("M66 Leo Triplet", 170.062, 12.992, 0.00243, 11.1, 8.9),
        ("M65 Leo Triplet", 169.733, 13.092, 0.00269, 12.6, 9.3),
        ("M77 Cetus A", 40.670, -0.013, 0.00379, 14.4, 8.9),
        ("M87 Virgo A (M87* SMBH)", 187.706, 12.391, 0.00428, 16.4, 8.6),
        ("M49 Virgo Cluster", 187.445, 8.000, 0.00327, 16.7, 8.4),
        ("M86 Markarian's Chain", 186.549, 12.946, -0.00081, 16.8, 8.9),
        ("M84 Markarian's Chain", 186.266, 12.887, 0.00339, 18.4, 9.1),
        ("M60 Virgo Cluster", 190.917, 11.553, 0.00370, 16.4, 8.8),
        ("M100 Virgo Cluster", 185.729, 15.822, 0.00524, 16.5, 9.3),
        ("NGC 1365 Great Barred Spiral (Fornax)", 53.402, -36.140, 0.00546, 19.6, 9.6),
        ("NGC 1399 Fornax Cluster Core", 54.621, -35.451, 0.00475, 20.9, 9.6),
        ("NGC 4038 Antennae Galaxies", 180.471, -18.867, 0.00548, 22.0, 10.3),
        ("NGC 1275 Perseus A (Perseus Cluster)", 49.951, 41.512, 0.01756, 72.5, 11.9),
        ("ESO 137-001 (Norma / Great Attractor)", 243.366, -60.764, 0.01555, 68.0, 13.7),
        ("NGC 4889 Coma Cluster BCG", 195.034, 27.977, 0.02167, 94.0, 11.5),
        ("NGC 4874 Coma Cluster Core", 194.899, 27.959, 0.02394, 104.0, 11.7),
        ("Abell 3558 BCG (Shapley Supercluster)", 201.987, -31.495, 0.04800, 211.0, 12.6),
        ("Cygnus A (3C 405)", 299.868, 40.734, 0.05608, 246.0, 15.1),
    ]

    rows: list[list] = []
    occupied: set[tuple[int, int]] = set()
    for name, ra, dec, z, d_mpc, mag in anchors_spec:
        ra_r, dec_r = norm_ra(ra, 3), norm_dec(dec, 3)
        # Recompute dist_mpc with Planck 2018 for z > 0.006 unless explicitly a Local Group/cluster anchor
        dist = comoving_distance_mpc(z) if z > 0.02 else d_mpc
        rows.append([ra_r, dec_r, round(z, 5), round_sig(max(0.05, dist), 4), round(mag, 2), name])
        # Mark 0.1-deg neighborhood to avoid duplicate entries from 2MRS
        occupied.add((round(ra_r * 10), round(dec_r * 10)))

    return rows, occupied


def load_2mrs_nearby(
    cf4_grid: dict[tuple[int, int], list[dict]],
    ngc_grid: dict[tuple[int, int], list[dict]],
    occupied: set[tuple[int, int]],
    target_n: int = 13450,
) -> list[list]:
    print("[galaxies] Loading 2MASS Redshift Survey 2MRS (J/ApJS/199/26/table3)...")
    header, raw_rows = fetch_vizier_tsv(
        source="J/ApJS/199/26/table3",
        columns=["_RAJ2000", "_DEJ2000", "Ktmag", "cz", "ID", "SimbadName"],
        filters={"cz": ">-500"},
        max_rows=50000,
        add_j2000=False,
        cache_name="vizier_2mrs.tsv",
    )
    idx = {c: i for i, c in enumerate(header)}

    # Stratify into 4 radial shells so Local Sheet, Virgo/Fornax, Great Attractor/Perseus-Pisces,
    # Coma, and Shapley Supercluster are all richly represented across the full 360-deg sky!
    shells: dict[str, list[tuple[float, list]]] = {
        "s1": [],  # cz <= 2500 km/s (~0..37 Mpc: Virgo, Fornax, Local Sheet)
        "s2": [],  # 2500 < cz <= 6500 km/s (~37..96 Mpc: Great Attractor, Perseus-Pisces, Local Void)
        "s3": [],  # 6500 < cz <= 12500 km/s (~96..185 Mpc: Coma, Hercules, Hydra-Centaurus)
        "s4": [],  # cz > 12500 km/s (~185..730 Mpc: Shapley, Bootes Void, Horologium-Reticulum)
    }

    for r in raw_rows:
        ra = parse_float(r[idx["_RAJ2000"]])
        dec = parse_float(r[idx["_DEJ2000"]])
        kmag = parse_float(r[idx["Ktmag"]])
        cz = parse_float(r[idx["cz"]])
        if None in (ra, dec, kmag, cz):
            continue

        ra_r, dec_r = norm_ra(ra, 3), norm_dec(dec, 3)
        if (round(ra_r * 10), round(dec_r * 10)) in occupied:
            continue

        z = cz / C_KM_S
        if z > 0.25:
            continue

        # Distance calculation:
        # For z > 0.006 -> exact Planck 2018 ΛCDM comoving distance
        # For z <= 0.006 -> prefer Cosmicflows-4 DM if matched, else Hubble flow (skip negative unmatched)
        if z > 0.006:
            dist_mpc = -1.0  # compute vectorized below
        else:
            cf = match_sky_grid(ra_r, dec_r, cf4_grid, max_deg=0.04)
            if cf is not None:
                dist_mpc = cf["dist_mpc"]
            elif cz >= 150.0:
                dist_mpc = max(1.5, comoving_distance_mpc(z))
            else:
                continue

        # Attach concise Messier/NGC name for bright nearby galaxies (K <= 9.2)
        name = ""
        if kmag <= 9.2:
            m = match_sky_grid(ra_r, dec_r, ngc_grid, max_deg=0.03)
            if m is not None:
                name = m["messier"] if m["messier"] else m["name"]

        row = [ra_r, dec_r, round(z, 5), dist_mpc, round(kmag, 2), name]
        if cz <= 2500.0:
            shells["s1"].append((kmag, row))
        elif cz <= 6500.0:
            shells["s2"].append((kmag, row))
        elif cz <= 12500.0:
            shells["s3"].append((kmag, row))
        else:
            shells["s4"].append((kmag, row))

    quotas = {"s1": 2200, "s2": 4300, "s3": 4200, "s4": 2750}
    chosen: list[list] = []
    for k, q in quotas.items():
        items = shells[k]
        # Sort by K-band brightness so brightest cluster/filament members are kept uniformly across 360 deg
        items.sort(key=lambda x: x[0])
        take = items[:q]
        chosen.extend(x[1] for x in take)
        print(f"[galaxies]   2MRS shell {k}: kept {len(take):,} / {len(items):,}")

    # Fill Planck 2018 comoving distances for z > 0.006 in one vectorized call
    need_idx = [i for i, r in enumerate(chosen) if r[3] < 0]
    if need_idx:
        zs = np.array([chosen[i][2] for i in need_idx], dtype=np.float64)
        ds = comoving_distance_mpc_vec(zs)
        for i, d_val in zip(need_idx, ds):
            chosen[i][3] = round_sig(float(d_val), 4)
    for r in chosen:
        r[3] = round_sig(max(0.05, float(r[3])), 4)

    return chosen[:target_n]


def load_sdss_cosmic_web(target_n: int = 5200) -> list[list]:
    """Load SDSS DR12 galaxy groups & filaments (Tempel+2017, J/A+A/602/A100/table1) z=0.04..0.20,
    preserving the Sloan Great Wall and Northern Galactic Cap cosmic web filaments."""
    print("[galaxies] Loading SDSS DR12 Cosmic Web groups (Tempel+2017, J/A+A/602/A100/table1)...")
    header, raw_rows = fetch_vizier_tsv(
        source="J/A+A/602/A100/table1",
        columns=["RAJ2000", "DEJ2000", "zobs", "rmag", "Ngal"],
        filters={"Rank": "1", "Ngal": ">=3", "zobs": "0.04..0.20"},
        max_rows=35000,
        add_j2000=False,
        cache_name="vizier_tempel17_groups.tsv",
    )
    idx = {c: i for i, c in enumerate(header)}
    sgw: list[tuple[int, list]] = []
    other: list[tuple[int, list]] = []

    for r in raw_rows:
        ra = parse_float(r[idx["RAJ2000"]])
        dec = parse_float(r[idx["DEJ2000"]])
        z = parse_float(r[idx["zobs"]])
        rmag = parse_float(r[idx["rmag"]])
        ngal = parse_float(r[idx["Ngal"]])
        if None in (ra, dec, z, rmag) or not (0.04 <= z <= 0.20):
            continue
        row = [norm_ra(ra, 3), norm_dec(dec, 3), round(z, 5), 0.0, round(rmag, 2), ""]
        n_int = int(ngal or 3)
        # Highlight the Sloan Great Wall region (RA 140..235, Dec -4..+6, z 0.065..0.095)
        if 140.0 <= ra <= 235.0 and -4.0 <= dec <= 6.0 and 0.065 <= z <= 0.095:
            sgw.append((-n_int, row))
        else:
            other.append((-n_int, row))

    # Keep rich SGW groups (~900) + richest SDSS groups across the entire Northern cap (~4,300)
    sgw.sort(key=lambda x: x[0])
    other.sort(key=lambda x: x[0])
    chosen_sgw = [x[1] for x in sgw[:900]]
    need_other = target_n - len(chosen_sgw)
    # Take top richest groups + stride over remaining so filaments stay sharp across full z=0.04..0.20
    top_rich = [x[1] for x in other[: int(need_other * 0.65)]]
    rest = [x[1] for x in other[int(need_other * 0.65) :]]
    rem_need = need_other - len(top_rich)
    if len(rest) > rem_need and rem_need > 0:
        rest.sort(key=lambda r: (r[2], r[0]))
        step = len(rest) / rem_need
        sampled_rest = [rest[int(i * step)] for i in range(rem_need)]
    else:
        sampled_rest = rest[:rem_need]

    chosen = chosen_sgw + top_rich + sampled_rest
    zs = np.array([r[2] for r in chosen], dtype=np.float64)
    ds = comoving_distance_mpc_vec(zs)
    for r, d_val in zip(chosen, ds):
        r[3] = round_sig(float(d_val), 4)

    print(
        f"[galaxies]   SDSS DR12 selected: {len(chosen):,} "
        f"(incl. {len(chosen_sgw)} Sloan Great Wall groups)"
    )
    return chosen


def load_2dfgrs_cosmic_web(target_n: int = 3300) -> list[list]:
    """Load 2dFGRS Cosmic Web galaxies (VII/250/2dfgrs) across both SGP & NGP wedges (z=0.04..0.33)."""
    print("[galaxies] Loading 2dFGRS Cosmic Web galaxies (VII/250/2dfgrs)...")
    header, raw_rows = fetch_vizier_tsv(
        source="VII/250/2dfgrs",
        columns=["_RAJ2000", "_DEJ2000", "z", "Bjmag"],
        filters={"q_z": ">=4", "z": "0.04..0.35", "Bjmag": "<18.2"},
        max_rows=50000,
        add_j2000=False,
        cache_name="vizier_2dfgrs_bright.tsv",
    )
    idx = {c: i for i, c in enumerate(header)}
    bins: dict[str, list[list]] = {"z1": [], "z2": [], "z3": []}
    for r in raw_rows:
        ra = parse_float(r[idx["_RAJ2000"]])
        dec = parse_float(r[idx["_DEJ2000"]])
        z = parse_float(r[idx["z"]])
        bj = parse_float(r[idx["Bjmag"]])
        if None in (ra, dec, z, bj) or not (0.04 <= z <= 0.35):
            continue
        row = [norm_ra(ra, 3), norm_dec(dec, 3), round(z, 5), 0.0, round(bj, 2), ""]
        if z < 0.12:
            bins["z1"].append(row)
        elif z < 0.20:
            bins["z2"].append(row)
        else:
            bins["z3"].append(row)

    # Sort each bin by RA so deterministic stride preserves BOTH SGP & NGP wedges uniformly!
    quotas = {"z1": 1300, "z2": 1300, "z3": 700}
    chosen: list[list] = []
    for k, q in quotas.items():
        arr = bins[k]
        arr.sort(key=lambda r: (r[0], r[2]))
        if len(arr) > q:
            step = len(arr) / q
            take = [arr[int(i * step)] for i in range(q)]
        else:
            take = arr
        chosen.extend(take)
        print(f"[galaxies]   2dFGRS bin {k}: kept {len(take):,} / {len(arr):,}")

    zs = np.array([r[2] for r in chosen], dtype=np.float64)
    ds = comoving_distance_mpc_vec(zs)
    for r, d_val in zip(chosen, ds):
        r[3] = round_sig(float(d_val), 4)
    return chosen


def load_gladep_deep_web(target_n: int = 2500) -> list[list]:
    """Load deep full-sky spectroscopic galaxies (z=0.18..0.55) from GLADE+ (VII/291/gladep)."""
    print("[galaxies] Fetching GLADE+ deep spectroscopic galaxies z=0.18..0.55 (VII/291/gladep)...")
    # Query 3 redshift shells so z=0.18..0.55 is richly populated right up to z=0.55!
    shells = [
        ("0.18..0.30", 900, "vizier_gladep_z018_030.tsv"),
        ("0.30..0.42", 850, "vizier_gladep_z030_042.tsv"),
        ("0.42..0.55", 750, "vizier_gladep_z042_055.tsv"),
    ]
    chosen: list[list] = []
    for z_range, quota, cname in shells:
        header, raw_rows = fetch_vizier_tsv(
            source="VII/291/gladep",
            columns=["RAJ2000", "DEJ2000", "zhelio", "Bmag", "Kmag"],
            filters={"Type": "G", "f_z": "3", "zhelio": z_range},
            max_rows=6000,
            add_j2000=False,
            cache_name=cname,
        )
        idx = {c: i for i, c in enumerate(header)}
        valid: list[list] = []
        for r in raw_rows:
            ra = parse_float(r[idx["RAJ2000"]])
            dec = parse_float(r[idx["DEJ2000"]])
            z = parse_float(r[idx["zhelio"]])
            bmag = parse_float(r[idx["Bmag"]])
            kmag = parse_float(r[idx["Kmag"]])
            if None in (ra, dec, z) or not (0.18 <= z <= 0.55):
                continue
            mag = bmag if bmag is not None else (kmag + 3.5 if kmag is not None else 19.5)
            valid.append([norm_ra(ra, 3), norm_dec(dec, 3), round(z, 5), 0.0, round(mag, 2), ""])

        valid.sort(key=lambda r: (r[0], r[2]))
        if len(valid) > quota:
            step = len(valid) / quota
            take = [valid[int(i * step)] for i in range(quota)]
        else:
            take = valid
        chosen.extend(take)
        print(f"[galaxies]   GLADE+ z={z_range}: kept {len(take):,} / {len(valid):,}")

    zs = np.array([r[2] for r in chosen], dtype=np.float64)
    ds = comoving_distance_mpc_vec(zs)
    for r, d_val in zip(chosen, ds):
        r[3] = round_sig(float(d_val), 4)
    return chosen[:target_n]


def build_galaxies() -> Path:
    ngc_by_key, ngc_grid = load_openngc_galaxies()
    cf4_grid = load_cf4_nearby_grid()
    anchors, occupied = build_iconic_anchors(ngc_by_key)
    nearby = load_2mrs_nearby(cf4_grid, ngc_grid, occupied, target_n=13450)
    sdss = load_sdss_cosmic_web(target_n=5200)
    twodf = load_2dfgrs_cosmic_web(target_n=3300)
    deep = load_gladep_deep_web(target_n=2500)

    # Sort all galaxies by comoving distance so progressive radial slices stay coherent
    rows = anchors + nearby + sdss + twodf + deep
    rows.sort(key=lambda r: r[3])

    z_max = round(max(r[2] for r in rows), 4)
    d_min = min(r[3] for r in rows)
    d_max = max(r[3] for r in rows)
    named_cnt = sum(1 for r in rows if r[5])

    payload = {
        "meta": {
            "source": (
                "2MRS Full-Sky Survey (Huchra+2012, J/ApJS/199/26) + "
                "Cosmicflows-4 (Tully+2023, J/ApJ/944/94) + "
                "SDSS DR12 Groups (Tempel+2017, J/A+A/602/A100) + "
                "2dFGRS (Colless+2003, VII/250) + "
                "GLADE+ Spectroscopic (Dálya+2022, VII/291) + OpenNGC"
            ),
            "count": len(rows),
            "z_max": z_max,
            "cosmology": "Planck 2018 flat LCDM (H0=67.4, Om=0.315, Ol=0.685)",
            "generated": utc_now_iso(),
        },
        "fields": ["ra", "dec", "z", "dist_mpc", "mag", "name"],
        "rows": rows,
    }

    out_path = DATA_DIR / "galaxies.json"
    size = write_compact_json(out_path, payload)
    print(
        f"[galaxies] Wrote {out_path.name}: {len(rows):,} galaxies ({named_cnt} named), "
        f"z_max={z_max}, dist_mpc=[{d_min}, {d_max}], size={size/1024:.1f} KB"
    )
    return out_path


if __name__ == "__main__":
    build_galaxies()
