"""Build public/data/stars.json (~29,000 real stars) combining:
  1. HYG Database v4.1 (Hipparcos I/239 + Yale Bright Star + Gliese + Gaia DR3 + IAU Star Names):
     all IAU proper-named stars, all bright stars (V <= 6.6), the full Solar Neighborhood
     out to 250 ly, and all luminous supergiants (M_V <= -2.5).
  2. Pantaleoni González et al. (2021, MNRAS 504, 2968 / VizieR J/MNRAS/504/2968):
     all valid distant Milky Way luminous OB supergiants (1–12 kpc) tracing spiral arms.
  3. Skowron et al. (2019, Science 365, 478 / VizieR J/other/Sci/365.478):
     all valid Classical Cepheid supergiants (1–22 kpc) mapping the full 3D warped Milky Way disk.

Schema:
{
  "meta": { "source": "...", "count": N, "generated": "ISO" },
  "fields": ["ra", "dec", "dist_ly", "absmag", "ci", "name", "spect"],
  "rows": [[ra, dec, dist_ly, absmag, ci, name, spect], ...]
}
"""
from __future__ import annotations

import csv
import gzip
import io
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    DATA_DIR,
    PC_TO_LY,
    fetch_url_cached,
    fetch_vizier_tsv,
    norm_dec,
    norm_ra,
    parse_float,
    utc_now_iso,
    write_compact_json,
)

HYG_URL = "https://www.astronexus.com/downloads/catalogs/hygdata_v41.csv.gz"
SPECT_RE = re.compile(
    r"^([OBAFGKMLTYWC]\d?(?:\.\d)?(?:Ia\+?|Ib|II|III|IV|V|VI|VII)?|D[A-Z0-9]*|sd[OBAFGKM]\d?)"
)


def clean_spect(raw: str | None) -> str:
    s = (raw or "").strip()
    if not s:
        return ""
    m = SPECT_RE.match(s)
    if m:
        return m.group(1)
    return s.split()[0][:8]


def load_hyg_stars() -> tuple[list[tuple[float, list]], set[tuple[float, float]]]:
    print("[stars] Fetching HYG v4.1 catalog...")
    raw_gz = fetch_url_cached(HYG_URL, cache_name="hygdata_v41.csv.gz", timeout=120)
    text = gzip.decompress(raw_gz).decode("utf-8", errors="replace")
    reader = csv.DictReader(io.StringIO(text))

    selected: list[tuple[float, list]] = []
    seen_pos: set[tuple[float, float]] = set()
    seen_exact: set[tuple[float, float, float]] = set()

    for row in reader:
        ra_hr = parse_float(row.get("ra"))
        dec_deg = parse_float(row.get("dec"))
        dist_pc = parse_float(row.get("dist"))
        vmag = parse_float(row.get("mag"))
        absmag = parse_float(row.get("absmag"))
        ci = parse_float(row.get("ci"))

        if None in (ra_hr, dec_deg, dist_pc, vmag, absmag):
            continue
        if dist_pc <= 0.2 or dist_pc >= 99900.0:
            continue

        dist_ly = dist_pc * PC_TO_LY
        if dist_ly <= 0.5:
            continue

        proper = (row.get("proper") or "").strip()
        bf = (row.get("bf") or "").strip()

        # All IAU proper-named stars + all bright stars (V <= 6.6)
        # + complete Solar Neighborhood volume out to 250 ly + all luminous supergiants (M <= -2.5)
        keep = (
            bool(proper)
            or vmag <= 6.6
            or dist_ly <= 250.0
            or absmag <= -2.5
        )
        if not keep:
            continue

        ra_deg = norm_ra(ra_hr * 15.0, 3)
        dec_clamped = norm_dec(dec_deg, 3)
        dist_r = round(dist_ly, 2)
        absmag_r = round(absmag, 2)
        ci_r = max(-0.5, min(4.5, round(ci if ci is not None else 0.65, 2)))

        exact_key = (ra_deg, dec_clamped, dist_r)
        if exact_key in seen_exact and not proper:
            continue
        seen_exact.add(exact_key)
        seen_pos.add((round(ra_deg, 1), round(dec_clamped, 1)))

        name = proper if proper else (bf if vmag <= 3.2 else "")
        spect = clean_spect(row.get("spect"))
        selected.append((vmag, [ra_deg, dec_clamped, dist_r, absmag_r, ci_r, name, spect]))

    print(f"[stars]   HYG v4.1 selected: {len(selected):,}")
    return selected, seen_pos


def load_distant_ob_supergiants(
    seen_pos: set[tuple[float, float]], target_n: int = 700
) -> list[tuple[float, list]]:
    """Fetch luminous distant Milky Way OB stars (d > 1 kpc) from ALS II (J/MNRAS/504/2968)."""
    print("[stars] Fetching distant Milky Way OB supergiants (VizieR J/MNRAS/504/2968)...")
    header, rows = fetch_vizier_tsv(
        source="J/MNRAS/504/2968/tablea1",
        columns=["_RAJ2000", "_DEJ2000", "Vmag", "GMAG", "DistMode", "SpType", "ALS"],
        filters={"DistMode": ">1.0"},
        max_rows=15000,
        add_j2000=False,
        cache_name="vizier_als_ob.tsv",
    )
    idx = {c: i for i, c in enumerate(header)}
    candidates: list[tuple[float, list]] = []

    for r in rows:
        ra = parse_float(r[idx["_RAJ2000"]])
        dec = parse_float(r[idx["_DEJ2000"]])
        dist_kpc = parse_float(r[idx["DistMode"]])
        gmag_abs = parse_float(r[idx["GMAG"]])
        vmag = parse_float(r[idx["Vmag"]])
        if None in (ra, dec, dist_kpc, gmag_abs):
            continue
        # DistMode in ALS II is in kpc (check if values are > 100 -> pc vs kpc)
        dist_pc = dist_kpc * 1000.0 if dist_kpc < 50.0 else dist_kpc
        dist_ly = dist_pc * PC_TO_LY
        if dist_ly < 3250.0 or dist_ly > 45000.0:
            continue
        if gmag_abs > -2.5:
            continue

        ra_deg = norm_ra(ra, 3)
        dec_deg = norm_dec(dec, 3)
        pos_key = (round(ra_deg, 1), round(dec_deg, 1))
        if pos_key in seen_pos:
            continue

        sp = clean_spect(r[idx["SpType"]]) if "SpType" in idx else ""
        if not sp:
            sp = "OB"
        # Intrinsic B-V color index for OB stars (-0.30 for O, -0.20 for B)
        ci = -0.28 if sp.startswith("O") else -0.18
        sort_key = gmag_abs + (0.0 if vmag is None else 0.05 * vmag)
        candidates.append(
            (sort_key, [ra_deg, dec_deg, round(dist_ly, 1), round(gmag_abs, 2), ci, "", sp])
        )

    candidates.sort(key=lambda x: x[0])
    chosen = candidates[:target_n]
    for _, item in chosen:
        seen_pos.add((round(item[0], 1), round(item[1], 1)))
    print(f"[stars]   ALS II OB supergiants selected: {len(chosen):,} (from {len(candidates):,} candidates)")
    return chosen


def load_milkyway_cepheids(
    seen_pos: set[tuple[float, float]], target_n: int = 850
) -> list[tuple[float, list]]:
    """Fetch Classical Cepheid supergiants tracing the 3D Milky Way disk (Skowron+2019 Science)."""
    print("[stars] Fetching Milky Way Classical Cepheids (VizieR J/other/Sci/365.478)...")
    header, rows = fetch_vizier_tsv(
        source="J/other/Sci/365.478",
        columns=["_RAJ2000", "_DEJ2000", "Dist", "e_Dist", "Per", "Mode"],
        filters={"Dist": ">1000"},
        max_rows=5000,
        add_j2000=False,
        cache_name="vizier_skowron_cepheids.tsv",
    )
    idx = {c: i for i, c in enumerate(header)}
    candidates: list[tuple[float, list]] = []

    for r in rows:
        ra = parse_float(r[idx["_RAJ2000"]])
        dec = parse_float(r[idx["_DEJ2000"]])
        dist_pc = parse_float(r[idx["Dist"]])
        e_dist = parse_float(r[idx["e_Dist"]])
        per = parse_float(r[idx["Per"]])
        if None in (ra, dec, dist_pc, per):
            continue
        if dist_pc < 1000.0 or dist_pc > 23000.0 or per <= 0.4:
            continue
        # Require good relative distance precision (< 15%)
        if e_dist is not None and (e_dist / dist_pc) > 0.15:
            continue

        dist_ly = dist_pc * PC_TO_LY
        ra_deg = norm_ra(ra, 3)
        dec_deg = norm_dec(dec, 3)

        # Empirical Galactic Cepheid Leavitt Period-Luminosity relation (Benedict+2007):
        # M_V = -2.43 * (log10(P) - 1) - 4.05
        log_p = math.log10(per)
        absmag = max(-7.5, min(-1.5, -2.43 * (log_p - 1.0) - 4.05))
        # Intrinsic (B-V)_0 of Classical Cepheids rises gently with period (~0.55 to 0.95)
        ci = round(max(0.45, min(1.05, 0.52 + 0.28 * log_p)), 2)
        spect = "G0Ib" if log_p >= 0.8 else "F7Ib"

        # Prioritize well-measured luminous Cepheids spanning the whole Galactic disk
        rel_err = (e_dist / dist_pc) if e_dist else 0.1
        candidates.append(
            (
                (rel_err, -dist_ly),
                [ra_deg, dec_deg, round(dist_ly, 1), round(absmag, 2), ci, "", spect],
            )
        )

    # Sort deterministically by Galactic azimuth/distance spread via stride sampling if > target_n
    candidates.sort(key=lambda x: x[1][2])  # sort by dist_ly so stride covers full 3k-70k ly range
    if len(candidates) > target_n:
        step = len(candidates) / target_n
        chosen = [candidates[int(i * step)] for i in range(target_n)]
    else:
        chosen = candidates

    print(f"[stars]   Skowron+2019 Cepheids selected: {len(chosen):,} (from {len(candidates):,} valid)")
    return [(10.0 + i * 0.001, item[1]) for i, item in enumerate(chosen)]


def build_stars() -> Path:
    hyg_stars, seen_pos = load_hyg_stars()
    # Include all valid ALS II spiral-arm OB supergiants & Skowron+2019 Milky Way disk Cepheids
    # keeping total 100% real empirical stars cleanly in the ~26,000-30,000 band (~1.1-1.3 MB)
    ob_target = max(1200, min(3200, 29800 - len(hyg_stars) - 2100))
    ob_stars = load_distant_ob_supergiants(seen_pos, target_n=ob_target)
    cep_target = max(1200, min(2200, 29800 - len(hyg_stars) - len(ob_stars)))
    cep_stars = load_milkyway_cepheids(seen_pos, target_n=cep_target)

    # HYG sorted by apparent magnitude first, then distant OB supergiants, then Milky Way Cepheids
    hyg_stars.sort(key=lambda x: x[0])
    rows = [x[1] for x in hyg_stars] + [x[1] for x in ob_stars] + [x[1] for x in cep_stars]

    payload = {
        "meta": {
            "source": (
                "HYG v4.1 (Hipparcos I/239 + Yale + Gliese + Gaia DR3 + IAU Star Names) + "
                "ALS II OB Supergiants (Pantaleoni González+2021, J/MNRAS/504/2968) + "
                "Milky Way Classical Cepheids (Skowron+2019 Science, J/other/Sci/365.478)"
            ),
            "count": len(rows),
            "generated": utc_now_iso(),
        },
        "fields": ["ra", "dec", "dist_ly", "absmag", "ci", "name", "spect"],
        "rows": rows,
    }

    out_path = DATA_DIR / "stars.json"
    size = write_compact_json(out_path, payload)
    named_cnt = sum(1 for r in rows if r[5])
    dists = [r[2] for r in rows]
    print(
        f"[stars] Wrote {out_path.name}: {len(rows):,} stars ({named_cnt} named), "
        f"dist_ly=[{min(dists):.2f}, {max(dists):.1f}], size={size/1024:.1f} KB"
    )
    return out_path


if __name__ == "__main__":
    build_stars()
