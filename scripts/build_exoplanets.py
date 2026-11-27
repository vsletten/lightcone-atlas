"""Build public/data/exoplanets.json from the live NASA Exoplanet Archive TAP API (pscomppars).

Schema:
{
  "meta": { "source": "NASA Exoplanet Archive (pscomppars)", "count": N, "total_planets": M, "generated": "ISO" },
  "fields": ["host", "ra", "dec", "dist_ly", "n_planets", "hz_flag", "min_mass_e", "spect"],
  "rows": [[host, ra, dec, dist_ly, n_planets, hz_flag, min_mass_e, spect], ...]
}
"""
from __future__ import annotations

import csv
import io
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (
    DATA_DIR,
    PC_TO_LY,
    fetch_url_cached,
    norm_dec,
    norm_ra,
    parse_float,
    round_sig,
    utc_now_iso,
    write_compact_json,
)

NASA_TAP_URL = "https://exoplanetarchive.ipac.caltech.edu/TAP/sync"
ADQL = (
    "select hostname,ra,dec,sy_dist,pl_bmasse,pl_eqt,pl_insol,st_spectype "
    "from pscomppars where sy_dist is not null and sy_dist > 0"
)
SPECT_RE = re.compile(r"^([OBAFGKMLTY]\d?(?:\.\d)?(?:Ia\+?|Ib|II|III|IV|V|VI)?|D[A-Z0-9]*|PSR|sd[OBAFGKM])")


def clean_spect(raw: str | None) -> str:
    s = (raw or "").strip()
    if not s:
        return ""
    m = SPECT_RE.match(s)
    return m.group(1) if m else s.split()[0][:8]


def build_exoplanets() -> Path:
    print("[exoplanets] Querying NASA Exoplanet Archive TAP (pscomppars)...")
    raw = fetch_url_cached(
        NASA_TAP_URL,
        params={"query": ADQL, "format": "csv"},
        cache_name="nasa_pscomppars.csv",
        timeout=120,
    )
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8", errors="replace")))

    hosts: dict[str, dict] = {}
    total_planets = 0

    for row in reader:
        host = (row.get("hostname") or "").strip()
        ra = parse_float(row.get("ra"))
        dec = parse_float(row.get("dec"))
        sy_dist = parse_float(row.get("sy_dist"))
        if not host or None in (ra, dec, sy_dist) or sy_dist <= 0:
            continue

        total_planets += 1
        mass_e = parse_float(row.get("pl_bmasse"))
        eqt = parse_float(row.get("pl_eqt"))
        insol = parse_float(row.get("pl_insol"))
        spect = clean_spect(row.get("st_spectype"))

        in_hz = (eqt is not None and 180.0 <= eqt <= 320.0) or (
            insol is not None and 0.25 <= insol <= 1.8
        )

        entry = hosts.get(host)
        if entry is None:
            hosts[host] = {
                "host": host,
                "ra": ra,
                "dec": dec,
                "dist_ly": sy_dist * PC_TO_LY,
                "n_planets": 1,
                "hz_flag": 1 if in_hz else 0,
                "min_mass_e": mass_e if (mass_e is not None and mass_e > 0) else None,
                "spect": spect,
            }
        else:
            entry["n_planets"] += 1
            if in_hz:
                entry["hz_flag"] = 1
            if mass_e is not None and mass_e > 0:
                if entry["min_mass_e"] is None or mass_e < entry["min_mass_e"]:
                    entry["min_mass_e"] = mass_e
            if not entry["spect"] and spect:
                entry["spect"] = spect

    # Sort closest systems first (Proxima Cen, Barnard, TRAPPIST-1, etc. at front)
    sorted_hosts = sorted(hosts.values(), key=lambda h: h["dist_ly"])
    rows = [
        [
            h["host"],
            norm_ra(h["ra"], 3),
            norm_dec(h["dec"], 3),
            round_sig(h["dist_ly"], 4),
            int(h["n_planets"]),
            int(h["hz_flag"]),
            round_sig(h["min_mass_e"], 4) if h["min_mass_e"] is not None else 0,
            h["spect"],
        ]
        for h in sorted_hosts
    ]

    hz_count = sum(1 for r in rows if r[5] == 1)
    payload = {
        "meta": {
            "source": "NASA Exoplanet Archive (pscomppars)",
            "count": len(rows),
            "total_planets": total_planets,
            "hz_systems": hz_count,
            "generated": utc_now_iso(),
        },
        "fields": ["host", "ra", "dec", "dist_ly", "n_planets", "hz_flag", "min_mass_e", "spect"],
        "rows": rows,
    }

    out_path = DATA_DIR / "exoplanets.json"
    size = write_compact_json(out_path, payload)
    dists = [r[3] for r in rows]
    print(
        f"[exoplanets] Wrote {out_path.name}: {len(rows):,} host systems "
        f"({total_planets:,} confirmed planets, {hz_count} HZ systems), "
        f"dist_ly=[{min(dists):.2f}, {max(dists):.1f}], size={size/1024:.1f} KB"
    )
    return out_path


if __name__ == "__main__":
    build_exoplanets()
