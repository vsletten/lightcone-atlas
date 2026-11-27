"""Build public/data/quasars.json (~6,600 real spectroscopic quasars from z=0.15 to z=7.64)
from the Million Quasars Catalog v8 (Milliquas v8, Flesch 2023, VizieR VII/294/catalog),
which aggregates SDSS DR16Q, DESI, 2QZ, 6dF, Pan-STARRS, and all known Reionization (z > 5.5) quasars.

Stratified across 5 redshift regimes (0.15-1, 1-2, 2-3, 3-4.5, 4.5-7.7) across the full 360-deg sky
so Cosmic Noon (z~2) and the Epoch of Reionization (z>5.5) are richly populated.

Schema:
{
  "meta": { "source": "...", "count": N, "z_min": ZMIN, "z_max": ZMAX, "generated": "ISO" },
  "fields": ["ra", "dec", "z", "mag", "name"],
  "rows": [[ra, dec, z, mag, name], ...]
}
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    DATA_DIR,
    fetch_vizier_tsv,
    norm_dec,
    norm_ra,
    parse_float,
    utc_now_iso,
    write_compact_json,
)

# Famous benchmark spectroscopic quasars (exact ICRS J2000 coords & published spectroscopic redshifts)
FAMOUS_QUASARS = [
    # (ra, dec, z, mag, display_name)
    (187.278, 2.052, 0.1583, 12.86, "3C 273"),
    (133.704, 20.109, 0.3060, 14.50, "OJ 287"),
    (24.422, 33.160, 0.3670, 16.20, "3C 48"),
    (150.336, 55.899, 1.4140, 16.70, "Twin Quasar (Q0957+561)"),
    (340.126, 3.359, 1.6950, 16.78, "Einstein Cross (Q2237+030)"),
    (187.104, 31.477, 2.2190, 15.90, "TON 618"),
    (4.455, 81.586, 3.3660, 16.50, "S5 0014+81"),
    (127.924, 52.755, 3.9110, 15.20, "APM 08279+5255"),
    (15.054, 28.041, 6.3270, 17.64, "SDSS J0100+2802"),
    (170.006, 6.690, 7.0850, 20.30, "ULAS J1120+0641"),
    (151.993, 21.258, 7.5150, 20.20, "J1007+2115 (Pōniuāʻena)"),
    (205.534, 9.477, 7.5410, 20.30, "J1342+0928 (ULAS J1342+0928)"),
    (48.433, -18.110, 7.6420, 20.80, "J0313-1806"),
]


def fetch_milliquas_bin(
    z_range: str,
    rmag_filter: str | None,
    quota: int | None,
    cache_name: str,
    keep_names_above_z: float = 6.2,
    occupied: set[tuple[int, int]] | None = None,
) -> list[list]:
    filters = {"z": z_range, "Type": "Q*"}
    if rmag_filter:
        filters["Rmag"] = rmag_filter
    header, raw_rows = fetch_vizier_tsv(
        source="VII/294/catalog",
        columns=["RAJ2000", "DEJ2000", "Name", "Type", "Rmag", "Bmag", "z", "rz"],
        filters=filters,
        max_rows=30000,
        add_j2000=False,
        cache_name=cache_name,
    )
    idx = {c: i for i, c in enumerate(header)}
    z_lo, z_hi = (float(x) for x in z_range.split(".."))

    valid: list[list] = []
    for r in raw_rows:
        qtype = r[idx["Type"]].strip()
        # Require uppercase 'Q' (confirmed spectroscopic Type-I QSO, excluding photometric 'q')
        if not qtype.startswith("Q"):
            continue
        ra = parse_float(r[idx["RAJ2000"]])
        dec = parse_float(r[idx["DEJ2000"]])
        z = parse_float(r[idx["z"]])
        if None in (ra, dec, z) or not (z_lo <= z <= z_hi):
            continue

        ra_r, dec_r = norm_ra(ra, 3), norm_dec(dec, 3)
        cell = (round(ra_r * 10), round(dec_r * 10))
        if occupied is not None and cell in occupied:
            continue

        rmag = parse_float(r[idx["Rmag"]]) if "Rmag" in idx else None
        bmag = parse_float(r[idx["Bmag"]]) if "Bmag" in idx else None
        if rmag is not None and 8.0 <= rmag <= 29.0:
            mag = rmag
        elif bmag is not None and 8.0 <= bmag <= 29.0:
            mag = bmag
        else:
            # High-z Ly-alpha dropout quasars (z > 5.5) are detected in NIR J/Y bands (~20-23 mag)
            mag = min(23.5, 19.8 + 0.55 * max(0.0, z - 4.5))

        raw_name = r[idx["Name"]].strip()
        # Keep names for ultra-high-z Reionization quasars or ultra-bright (R < 15.8) quasars
        name = raw_name if (z >= keep_names_above_z or mag <= 15.8) else ""
        valid.append([ra_r, dec_r, round(z, 4), round(mag, 2), name])

    # Sort by RA so deterministic stride sampling preserves full 360-deg sky distribution!
    valid.sort(key=lambda x: (x[0], x[2]))
    if quota is not None and len(valid) > quota:
        step = len(valid) / quota
        chosen = [valid[int(i * step)] for i in range(quota)]
    else:
        chosen = valid

    print(f"[quasars]   Milliquas z={z_range}: kept {len(chosen):,} / {len(valid):,}")
    return chosen


def build_quasars() -> Path:
    print("[quasars] Compiling stratified full-sky spectroscopic quasars (Milliquas v8, VII/294/catalog)...")

    rows: list[list] = []
    occupied: set[tuple[int, int]] = set()
    for ra, dec, z, mag, name in FAMOUS_QUASARS:
        ra_r, dec_r = norm_ra(ra, 3), norm_dec(dec, 3)
        rows.append([ra_r, dec_r, round(z, 4), round(mag, 2), name])
        occupied.add((round(ra_r * 10), round(dec_r * 10)))

    bins_spec = [
        ("0.15..1.0", "<17.4", 1250, "vizier_mq_z015_10.tsv"),
        ("1.0..2.0", "<17.8", 1650, "vizier_mq_z10_20.tsv"),
        ("2.0..3.0", "<18.2", 1650, "vizier_mq_z20_30.tsv"),
        ("3.0..4.5", "<19.0", 1150, "vizier_mq_z30_45.tsv"),
        ("4.5..5.5", None, 400, "vizier_mq_z45_55.tsv"),
        ("5.5..8.0", None, None, "vizier_mq_z55.tsv"),  # Keep ALL real z >= 5.5 Reionization quasars!
    ]
    for z_range, rcut, quota, cname in bins_spec:
        rows.extend(
            fetch_milliquas_bin(
                z_range=z_range,
                rmag_filter=rcut,
                quota=quota,
                cache_name=cname,
                occupied=occupied,
            )
        )

    # Sort ascending by redshift so cosmic epoch slicing is ordered
    rows.sort(key=lambda r: r[2])
    z_min = round(min(r[2] for r in rows), 4)
    z_max = round(max(r[2] for r in rows), 4)
    named_cnt = sum(1 for r in rows if r[4])
    reion_cnt = sum(1 for r in rows if r[2] >= 5.5)

    payload = {
        "meta": {
            "source": "Million Quasars Catalog v8 (Milliquas, Flesch 2023, VizieR VII/294/catalog — incl. SDSS DR16Q, DESI, Pan-STARRS & Reionization QSOs)",
            "count": len(rows),
            "z_min": z_min,
            "z_max": z_max,
            "reionization_z55_count": reion_cnt,
            "generated": utc_now_iso(),
        },
        "fields": ["ra", "dec", "z", "mag", "name"],
        "rows": rows,
    }

    out_path = DATA_DIR / "quasars.json"
    size = write_compact_json(out_path, payload)
    print(
        f"[quasars] Wrote {out_path.name}: {len(rows):,} quasars ({named_cnt} named, "
        f"{reion_cnt} at z>=5.5), z=[{z_min}, {z_max}], size={size/1024:.1f} KB"
    )
    return out_path


if __name__ == "__main__":
    build_quasars()
