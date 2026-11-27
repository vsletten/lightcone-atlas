"""Build public/data/dso.json (~2,200 real Milky Way Deep-Sky Objects) combining:
  - GC  (~157): Harris (2010) Milky Way Globular Clusters (VizieR VII/202/catalog)
  - OC  (~1,100): Hunt & Reffert (2023) Gaia DR3 Galactic Open Clusters (VizieR J/A+A/673/A114/clusters)
  - PN  (~400): Chornay & Walton (2021) Gaia EDR3 Planetary Nebulae (VizieR J/A+A/656/A51/tablea1 + tablea2)
  - SNR (~215): Ranasinghe & Leahy (2023) Galactic SNRs (VizieR J/ApJS/265/53/table1) + Green (2019, VII/284/snrs)
  - HII (~380): Reid+ (2019) VLBI Maser Parallax HII Regions (J/ApJ/885/131/table1)
                + WISE Galactic HII Regions (Anderson+2014, J/ApJS/212/1/wisecat)
  - Neb (~40): Iconic Messier / NGC / IC Milky Way & LMC emission/reflection nebulae via OpenNGC
               with published Gaia/astrophysical distances.

Cross-matched with OpenNGC (mattiaverga/OpenNGC) for Messier numbers, common names, V-mag, and angular sizes.

Schema:
{
  "meta": { "source": "...", "count": N, "counts_by_type": {...}, "generated": "ISO" },
  "fields": ["id", "name", "type", "ra", "dec", "dist_ly", "mag", "size_arcmin"],
  "rows": [[id, name, type, ra, dec, dist_ly, mag, size_arcmin], ...]
}
"""
from __future__ import annotations

import csv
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
    round_sig,
    utc_now_iso,
    write_compact_json,
)

OPENNGC_URL = "https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/NGC.csv"
KPC_TO_LY = 1000.0 * PC_TO_LY


def normalize_cat_key(s: str) -> str:
    """Normalize catalog ID like 'NGC 104', 'NGC_0104', 'NGC0104' -> 'NGC104'."""
    s = re.sub(r"[\s_\-]+", "", s.upper().strip())
    m = re.match(r"^(NGC|IC|M)0*(\d+[A-Z]?)$", s)
    if m:
        return f"{m.group(1)}{m.group(2)}"
    return s


def parse_hms_ra(s: str) -> float | None:
    parts = s.strip().split(":")
    if len(parts) != 3:
        return None
    try:
        h, m, sec = float(parts[0]), float(parts[1]), float(parts[2])
        return (h + m / 60.0 + sec / 3600.0) * 15.0
    except ValueError:
        return None


def parse_dms_dec(s: str) -> float | None:
    s = s.strip()
    if not s:
        return None
    sign = -1.0 if s.startswith("-") else 1.0
    s = s.lstrip("+-")
    parts = s.split(":")
    if len(parts) != 3:
        return None
    try:
        d, m, sec = float(parts[0]), float(parts[1]), float(parts[2])
        return sign * (d + m / 60.0 + sec / 3600.0)
    except ValueError:
        return None


def load_openngc() -> dict[str, dict]:
    print("[dso] Fetching OpenNGC catalog for Messier/common names, mags & sizes...")
    raw = fetch_url_cached(OPENNGC_URL, cache_name="openngc.csv", timeout=60)
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8", errors="replace")), delimiter=";")
    lookup: dict[str, dict] = {}
    for r in reader:
        name = (r.get("Name") or "").strip()
        if not name:
            continue
        m_num = (r.get("M") or "").strip().lstrip("0")
        common = (r.get("Common names") or "").split(",")[0].strip()
        vmag = parse_float(r.get("V-Mag")) or parse_float(r.get("B-Mag"))
        majax = parse_float(r.get("MajAx"))
        ra = parse_hms_ra(r.get("RA") or "")
        dec = parse_dms_dec(r.get("Dec") or "")
        entry = {
            "ngc": name,
            "messier": f"M{m_num}" if m_num else "",
            "common": common,
            "vmag": vmag,
            "majax": majax,
            "ra": ra,
            "dec": dec,
            "type": (r.get("Type") or "").strip(),
        }
        lookup[normalize_cat_key(name)] = entry
        if m_num:
            lookup[f"M{m_num}"] = entry
    print(f"[dso]   OpenNGC entries indexed: {len(lookup):,}")
    return lookup


def build_label(base_id: str, ngc_info: dict | None, fallback_common: str = "") -> tuple[str, str]:
    """Return compact (id, display_name) prioritizing Messier + common name."""
    cid = base_id.strip()
    common = fallback_common.strip()
    if ngc_info:
        if ngc_info["messier"]:
            cid = ngc_info["messier"]
        if ngc_info["common"] and not common:
            common = ngc_info["common"]
        if common:
            return cid, f"{cid} {common}" if not common.lower().startswith(cid.lower()) else common
        return cid, f"{cid} ({ngc_info['ngc']})" if cid != ngc_info["ngc"] else cid
    if common:
        return cid, common
    return cid, cid


def load_globular_clusters(ngc: dict[str, dict]) -> list[list]:
    print("[dso] Fetching Harris (2010) Milky Way Globular Clusters (VII/202/catalog)...")
    header, rows = fetch_vizier_tsv(
        source="VII/202/catalog",
        columns=["_RAJ2000", "_DEJ2000", "ID", "Rsun", "Vt"],
        max_rows=500,
        add_j2000=False,
        cache_name="vizier_harris_gc.tsv",
    )
    idx = {c: i for i, c in enumerate(header)}
    out: list[list] = []
    for r in rows:
        ra = parse_float(r[idx["_RAJ2000"]])
        dec = parse_float(r[idx["_DEJ2000"]])
        rsun_kpc = parse_float(r[idx["Rsun"]])
        vt = parse_float(r[idx["Vt"]])
        gid = r[idx["ID"]].strip()
        if None in (ra, dec, rsun_kpc) or rsun_kpc <= 0:
            continue
        dist_ly = rsun_kpc * KPC_TO_LY
        info = ngc.get(normalize_cat_key(gid))
        cid, name = build_label(gid, info)
        mag = vt if vt is not None else (info["vmag"] if info and info["vmag"] is not None else 11.5)
        size = info["majax"] if (info and info["majax"] and info["majax"] > 0) else max(1.5, round(60.0 / rsun_kpc, 1))
        out.append([
            cid,
            name,
            "GC",
            norm_ra(ra, 3),
            norm_dec(dec, 3),
            round_sig(dist_ly, 4),
            round(mag, 2),
            round(max(0.5, min(120.0, size)), 1),
        ])
    print(f"[dso]   GC loaded: {len(out)}")
    return out


def load_open_clusters(ngc: dict[str, dict], target_n: int = 1100) -> list[list]:
    print("[dso] Fetching Hunt & Reffert (2023) Gaia DR3 Open Clusters (J/A+A/673/A114/clusters)...")
    header, rows = fetch_vizier_tsv(
        source="J/A+A/673/A114/clusters",
        columns=["_RAJ2000", "_DEJ2000", "Name", "Type", "N", "r50", "dist50"],
        filters={"Type": "o"},
        max_rows=10000,
        add_j2000=False,
        cache_name="vizier_hunt_oc.tsv",
    )
    idx = {c: i for i, c in enumerate(header)}
    # Famous open clusters common-name map
    oc_common = {
        "MELOTTE22": ("M45", "M45 Pleiades"),
        "MELOTTE25": ("Mel 25", "Hyades"),
        "NGC2632": ("M44", "M44 Beehive Cluster"),
        "NGC869": ("NGC 869", "Double Cluster (h Persei)"),
        "NGC884": ("NGC 884", "Double Cluster (χ Persei)"),
        "NGC4755": ("NGC 4755", "Jewel Box Cluster"),
        "NGC3532": ("NGC 3532", "Wishing Well Cluster"),
        "NGC6475": ("M7", "M7 Ptolemy Cluster"),
        "NGC6405": ("M6", "M6 Butterfly Cluster"),
        "NGC6705": ("M11", "M11 Wild Duck Cluster"),
    }

    candidates: list[tuple[tuple[int, int], list]] = []
    for r in rows:
        ra = parse_float(r[idx["_RAJ2000"]])
        dec = parse_float(r[idx["_DEJ2000"]])
        dist_pc = parse_float(r[idx["dist50"]])
        n_mem = parse_float(r[idx["N"]])
        r50_deg = parse_float(r[idx["r50"]])
        raw_name = r[idx["Name"]].strip()
        if None in (ra, dec, dist_pc) or dist_pc < 40.0 or dist_pc > 20000.0:
            continue
        dist_ly = dist_pc * PC_TO_LY
        clean_id = raw_name.replace("_", " ")
        key = normalize_cat_key(clean_id)
        info = ngc.get(key)

        if key in oc_common:
            cid, name = oc_common[key]
            priority = 0
        elif info and info["messier"]:
            cid, name = build_label(clean_id, info)
            priority = 0
        elif info:
            cid, name = build_label(clean_id, info)
            priority = 1
        elif clean_id.startswith(("NGC ", "IC ", "Melotte ", "Collinder ", "Berkeley ", "Ruprecht ", "Trumpler ")):
            cid, name = clean_id, clean_id
            priority = 2
        else:
            cid, name = clean_id, clean_id
            priority = 3

        # Angular diameter in arcmin: 2 * r50 (r50 is half-number radius in deg)
        size = (
            info["majax"]
            if (info and info["majax"] and info["majax"] > 0)
            else (2.0 * r50_deg * 60.0 if (r50_deg and r50_deg > 0) else 8.0)
        )
        # Integrated visual magnitude: OpenNGC V-mag if known, else empirical estimate from N & distance
        if info and info["vmag"] is not None:
            mag = info["vmag"]
        else:
            dm = 5.0 * math.log10(dist_pc) - 5.0
            n_val = max(15.0, n_mem or 40.0)
            # Empirical cluster absolute integrated magnitude M_V ~ 0.5 - 2.2 * log10(N)
            mag = max(2.0, min(15.5, dm + 0.5 - 2.2 * math.log10(n_val)))

        n_int = int(n_mem or 0)
        candidates.append((
            (priority, -n_int),
            [
                cid,
                name,
                "OC",
                norm_ra(ra, 3),
                norm_dec(dec, 3),
                round_sig(dist_ly, 4),
                round(mag, 2),
                round(max(0.5, min(300.0, size)), 1),
            ],
        ))

    candidates.sort(key=lambda x: x[0])
    chosen = [c[1] for c in candidates[:target_n]]
    print(f"[dso]   OC selected: {len(chosen)} (from {len(candidates):,} Gaia DR3 clusters)")
    return chosen


def load_planetary_nebulae(ngc: dict[str, dict]) -> list[list]:
    print("[dso] Fetching Chornay & Walton (2021) Gaia EDR3 Planetary Nebulae (J/A+A/656/A51)...")
    h1, r1 = fetch_vizier_tsv(
        source="J/A+A/656/A51/tablea1",
        columns=["_RAJ2000", "_DEJ2000", "PNG", "OName", "Dang", "Gmag"],
        max_rows=3000,
        add_j2000=False,
        cache_name="vizier_chornay_t1_slim.tsv",
    )
    h2, r2 = fetch_vizier_tsv(
        source="J/A+A/656/A51/tablea2",
        columns=["PNG", "Dist", "Radang"],
        max_rows=2000,
        add_j2000=False,
        cache_name="vizier_chornay_t2_slim.tsv",
    )
    i1 = {c: i for i, c in enumerate(h1)}
    i2 = {c: i for i, c in enumerate(h2)}

    t1_map = {}
    for r in r1:
        png = r[i1["PNG"]].strip()
        if png:
            t1_map[png] = r

    out: list[list] = []
    seen_ids: set[str] = set()
    for r in r2:
        png = r[i2["PNG"]].strip()
        dist_pc = parse_float(r[i2["Dist"]])
        rad_arcsec = parse_float(r[i2["Radang"]])
        if not png or dist_pc is None or dist_pc < 100.0 or dist_pc > 30000.0:
            continue
        meta_r = t1_map.get(png)
        if meta_r is None:
            continue
        ra = parse_float(meta_r[i1["_RAJ2000"]])
        dec = parse_float(meta_r[i1["_DEJ2000"]])
        if None in (ra, dec):
            continue
        oname = meta_r[i1["OName"]].strip()
        gmag = parse_float(meta_r[i1["Gmag"]])
        dang = parse_float(meta_r[i1["Dang"]])

        info = ngc.get(normalize_cat_key(oname)) if oname else None
        base_id = oname if oname else png
        cid, name = build_label(base_id, info)
        if cid in seen_ids:
            continue
        seen_ids.add(cid)

        mag = (
            info["vmag"]
            if (info and info["vmag"] is not None)
            else (gmag if gmag is not None else 13.5)
        )
        if info and info["majax"] and info["majax"] > 0:
            size = info["majax"]
        elif rad_arcsec and rad_arcsec > 0:
            size = (2.0 * rad_arcsec) / 60.0
        elif dang and dang > 0:
            size = dang / 60.0
        else:
            size = 0.5

        out.append([
            cid,
            name,
            "PN",
            norm_ra(ra, 3),
            norm_dec(dec, 3),
            round_sig(dist_pc * PC_TO_LY, 4),
            round(mag, 2),
            round(max(0.05, min(60.0, size)), 2),
        ])

    # Ensure iconic Messier/NGC PNs are present even if Gaia central star wasn't in tablea2
    iconic_pns = [
        # (id, name, ra, dec, dist_ly, mag, size_arcmin) — Gaia DR3 / Bailer-Jones / literature distances
        ("M57", "M57 Ring Nebula", 283.396, 33.029, 2567.0, 8.8, 1.4),
        ("M27", "M27 Dumbbell Nebula", 299.902, 22.721, 1227.0, 7.5, 8.0),
        ("NGC 7293", "Helix Nebula", 337.411, -20.837, 655.0, 7.6, 16.0),
        ("NGC 6543", "Cat's Eye Nebula", 269.639, 66.633, 3300.0, 8.1, 0.4),
        ("M97", "M97 Owl Nebula", 168.699, 55.019, 2030.0, 9.9, 3.4),
        ("M76", "M76 Little Dumbbell Nebula", 25.582, 51.575, 2500.0, 10.1, 2.7),
        ("NGC 2392", "Eskimo Nebula", 112.295, 20.912, 6500.0, 9.1, 0.8),
        ("NGC 3242", "Ghost of Jupiter", 156.192, -18.642, 4800.0, 7.7, 0.7),
        ("NGC 6302", "Bug Nebula", 258.435, -37.103, 3400.0, 9.6, 1.5),
    ]
    existing_norm = {normalize_cat_key(x[0]) for x in out}
    for cid, name, ra, dec, dly, mag, sz in iconic_pns:
        if normalize_cat_key(cid) not in existing_norm:
            out.append([cid, name, "PN", round(ra, 3), round(dec, 3), round_sig(dly, 4), mag, sz])

    print(f"[dso]   PN loaded: {len(out)}")
    return out


def load_supernova_remnants() -> list[list]:
    print("[dso] Fetching Ranasinghe & Leahy (2023) + Green (2019) Galactic SNRs...")
    h_r, r_r = fetch_vizier_tsv(
        source="J/ApJS/265/53/table1",
        columns=["_RAJ2000", "_DEJ2000", "Set", "SNR", "Size1", "Size2", "X", "S1GHz"],
        max_rows=600,
        add_j2000=False,
        cache_name="vizier_ranasinghe_snr_slim.tsv",
    )
    h_g, r_g = fetch_vizier_tsv(
        source="VII/284/snrs",
        columns=["SNR", "Names"],
        max_rows=500,
        add_j2000=False,
        cache_name="vizier_green_snr_names.tsv",
    )
    ig = {c: i for i, c in enumerate(h_g)}
    green_names = {
        r[ig["SNR"]].strip(): r[ig["Names"]].strip()
        for r in r_g
        if r[ig["SNR"]].strip() and r[ig["Names"]].strip()
    }

    ir = {c: i for i, c in enumerate(h_r)}
    out: list[list] = []
    seen: set[str] = set()
    for r in r_r:
        snr_id = r[ir["SNR"]].strip()
        if not snr_id or snr_id in seen:
            continue
        ra = parse_float(r[ir["_RAJ2000"]])
        dec = parse_float(r[ir["_DEJ2000"]])
        # Note: in Ranasinghe & Leahy (2023) Table 1, column 'X' is heliocentric distance in kpc
        dist_kpc = parse_float(r[ir["X"]])
        size1 = parse_float(r[ir["Size1"]])
        s1ghz = parse_float(r[ir["S1GHz"]])
        if None in (ra, dec, dist_kpc) or dist_kpc <= 0.08 or dist_kpc > 35.0:
            continue
        seen.add(snr_id)

        common = green_names.get(snr_id, "")
        # Give Crab Nebula its Messier ID & well-established 2.0 kpc (6,500 ly) distance
        if snr_id == "G184.6-05.8":
            cid, name, dist_kpc, mag = "M1", "M1 Crab Nebula", 2.0, 8.4
        else:
            cid = snr_id
            name = f"{snr_id} ({common})" if common else f"SNR {snr_id}"
            # Radio-flux proxy magnitude (SNRs are mostly optical-faint radio sources)
            flux = max(0.1, s1ghz or 2.0)
            mag = max(7.0, min(15.5, 13.5 - 2.0 * math.log10(flux)))

        size = size1 if (size1 and size1 > 0) else 10.0
        out.append([
            cid,
            name,
            "SNR",
            norm_ra(ra, 3),
            norm_dec(dec, 3),
            round_sig(dist_kpc * KPC_TO_LY, 4),
            round(mag, 2),
            round(max(0.5, min(300.0, size)), 1),
        ])

    print(f"[dso]   SNR loaded: {len(out)}")
    return out


def load_hii_regions(target_wise: int = 240) -> list[list]:
    print("[dso] Fetching Reid+ (2019) VLBI Maser Parallax HII Regions (J/ApJ/885/131/table1)...")
    h1, r1 = fetch_vizier_tsv(
        source="J/ApJ/885/131/table1",
        columns=["_RAJ2000", "_DEJ2000", "Name", "OName", "plx", "Arm"],
        max_rows=500,
        add_j2000=False,
        cache_name="vizier_reid2019_hii_slim.tsv",
    )
    i1 = {c: i for i, c in enumerate(h1)}
    out: list[list] = []
    seen_pos: set[tuple[float, float]] = set()

    for r in r1:
        ra = parse_float(r[i1["_RAJ2000"]])
        dec = parse_float(r[i1["_DEJ2000"]])
        plx = parse_float(r[i1["plx"]])
        if None in (ra, dec, plx) or plx <= 0.04 or plx > 10.0:
            continue
        dist_kpc = 1.0 / plx
        cid = r[i1["Name"]].strip()
        oname = r[i1["OName"]].strip()
        name = oname if oname else cid
        ra_r, dec_r = norm_ra(ra, 3), norm_dec(dec, 3)
        seen_pos.add((round(ra_r, 1), round(dec_r, 1)))
        out.append([
            cid,
            name,
            "HII",
            ra_r,
            dec_r,
            round_sig(dist_kpc * KPC_TO_LY, 4),
            10.5,
            5.0,
        ])
    reid_n = len(out)

    print("[dso] Fetching WISE Galactic HII Regions (Anderson+2014, J/ApJS/212/1/wisecat)...")
    h2, r2 = fetch_vizier_tsv(
        source="J/ApJS/212/1/wisecat",
        columns=["_RAJ2000", "_DEJ2000", "WISE", "Cl", "Rad", "Name", "Dist"],
        filters={"Cl": "K", "Dist": ">0.2"},
        max_rows=3000,
        add_j2000=False,
        cache_name="vizier_wise_hii_known.tsv",
    )
    i2 = {c: i for i, c in enumerate(h2)}
    wise_cands: list[tuple[tuple[int, float], list]] = []
    for r in r2:
        ra = parse_float(r[i2["_RAJ2000"]])
        dec = parse_float(r[i2["_DEJ2000"]])
        dist_kpc = parse_float(r[i2["Dist"]])
        rad_arcsec = parse_float(r[i2["Rad"]])
        if None in (ra, dec, dist_kpc) or dist_kpc < 0.2 or dist_kpc > 25.0:
            continue
        ra_r, dec_r = norm_ra(ra, 3), norm_dec(dec, 3)
        if (round(ra_r, 1), round(dec_r, 1)) in seen_pos:
            continue
        wise_id = r[i2["WISE"]].strip()
        common = r[i2["Name"]].strip()
        size_arcmin = (2.0 * rad_arcsec / 60.0) if (rad_arcsec and rad_arcsec > 0) else 4.0
        prio = 0 if common else 1
        wise_cands.append((
            (prio, -size_arcmin),
            [
                wise_id,
                common if common else f"WISE {wise_id}",
                "HII",
                ra_r,
                dec_r,
                round_sig(dist_kpc * KPC_TO_LY, 4),
                11.0,
                round(max(0.5, min(180.0, size_arcmin)), 1),
            ],
        ))

    wise_cands.sort(key=lambda x: x[0])
    out.extend([c[1] for c in wise_cands[:target_wise]])
    print(f"[dso]   HII loaded: {len(out)} ({reid_n} Reid+2019 VLBI + {len(out)-reid_n} WISE Known)")
    return out


def load_famous_nebulae(ngc: dict[str, dict]) -> list[list]:
    """Iconic Messier/NGC/IC Milky Way & Magellanic emission/reflection nebulae using exact
    OpenNGC J2000 coordinates, V-mags, and sizes paired with published Gaia/astrophysical distances."""
    # (OpenNGC lookup key, display_id, display_name, dist_ly, fallback_mag, fallback_size_arcmin)
    curated = [
        ("M42", "M42", "M42 Orion Nebula", 1344.0, 4.0, 85.0),
        ("M43", "M43", "M43 De Mairan's Nebula", 1344.0, 9.0, 20.0),
        ("M78", "M78", "M78 Reflection Nebula", 1350.0, 8.3, 8.0),
        ("M8", "M8", "M8 Lagoon Nebula", 4100.0, 6.0, 90.0),
        ("M16", "M16", "M16 Eagle Nebula (Pillars of Creation)", 5700.0, 6.0, 35.0),
        ("M17", "M17", "M17 Omega / Swan Nebula", 5500.0, 6.0, 20.0),
        ("M20", "M20", "M20 Trifid Nebula", 4100.0, 6.3, 28.0),
        ("NGC3372", "NGC 3372", "Carina Nebula", 8500.0, 3.0, 120.0),
        ("NGC7000", "NGC 7000", "North America Nebula", 2590.0, 4.0, 120.0),
        ("IC5070", "IC 5070", "Pelican Nebula", 1800.0, 8.0, 60.0),
        ("NGC2237", "NGC 2237", "Rosette Nebula", 5200.0, 9.0, 80.0),
        ("NGC1499", "NGC 1499", "California Nebula", 1000.0, 6.0, 145.0),
        ("IC434", "IC 434", "Horsehead Nebula Region", 1375.0, 7.3, 60.0),
        ("NGC2024", "NGC 2024", "Flame Nebula", 1350.0, 10.0, 30.0),
        ("NGC281", "NGC 281", "Pacman Nebula", 9200.0, 7.4, 35.0),
        ("NGC6888", "NGC 6888", "Crescent Nebula", 5000.0, 7.4, 18.0),
        ("NGC7635", "NGC 7635", "Bubble Nebula", 7100.0, 10.0, 15.0),
        ("IC1805", "IC 1805", "Heart Nebula", 7500.0, 6.5, 150.0),
        ("IC1848", "IC 1848", "Soul Nebula", 7500.0, 6.5, 150.0),
        ("IC1396", "IC 1396", "Elephant's Trunk Nebula", 2400.0, 3.5, 170.0),
        ("NGC2264", "NGC 2264", "Cone Nebula", 2350.0, 3.9, 20.0),
        ("NGC6334", "NGC 6334", "Cat's Paw Nebula", 4370.0, 5.5, 40.0),
        ("NGC6357", "NGC 6357", "Lobster Nebula", 5500.0, 8.0, 40.0),
        ("NGC6188", "NGC 6188", "Fighting Dragons of Ara", 4000.0, 9.0, 20.0),
        ("NGC7023", "NGC 7023", "Iris Nebula", 1300.0, 6.8, 18.0),
        ("IC5146", "IC 5146", "Cocoon Nebula", 2500.0, 7.2, 12.0),
        ("NGC2359", "NGC 2359", "Thor's Helmet", 11960.0, 11.4, 8.0),
        ("IC2118", "IC 2118", "Witch Head Nebula", 900.0, 13.0, 180.0),
        ("NGC1999", "NGC 1999", "Keyhole Reflection Nebula", 1350.0, 9.5, 2.0),
        ("NGC2070", "NGC 2070", "Tarantula Nebula (30 Doradus, LMC)", 160000.0, 8.0, 40.0),
        ("NGC346", "NGC 346", "NGC 346 Star-Forming Region (SMC)", 200000.0, 10.3, 14.0),
        ("NGC604", "NGC 604", "NGC 604 Giant HII Nebula (M33)", 2720000.0, 12.0, 2.0),
    ]
    out: list[list] = []
    for key, cid, name, dly, fmag, fsz in curated:
        # Keep within Milky Way + Magellanic Clouds (<= 450,000 ly)
        if dly > 450000.0:
            continue
        info = ngc.get(key)
        if not info or info["ra"] is None or info["dec"] is None:
            continue
        mag = info["vmag"] if info["vmag"] is not None else fmag
        sz = info["majax"] if (info["majax"] and info["majax"] > 0) else fsz
        out.append([
            cid,
            name,
            "Neb",
            norm_ra(info["ra"], 3),
            norm_dec(info["dec"], 3),
            round_sig(dly, 4),
            round(mag, 2),
            round(max(0.5, min(240.0, sz)), 1),
        ])
    print(f"[dso]   Neb loaded (via OpenNGC coords): {len(out)}")
    return out


def build_dso() -> Path:
    ngc = load_openngc()
    gc = load_globular_clusters(ngc)
    oc = load_open_clusters(ngc, target_n=1100)
    pn = load_planetary_nebulae(ngc)
    snr = load_supernova_remnants()
    hii = load_hii_regions(target_wise=240)
    neb = load_famous_nebulae(ngc)

    # Place iconic/bright objects first, then remaining catalog sorted by brightness
    rows = neb + gc + snr + pn + hii + oc

    counts_by_type: dict[str, int] = {}
    for r in rows:
        counts_by_type[r[2]] = counts_by_type.get(r[2], 0) + 1

    payload = {
        "meta": {
            "source": (
                "Harris 2010 Globular Clusters (VII/202) + "
                "Hunt & Reffert 2023 Gaia DR3 Open Clusters (J/A+A/673/A114) + "
                "Chornay & Walton 2021 Gaia EDR3 Planetary Nebulae (J/A+A/656/A51) + "
                "Ranasinghe & Leahy 2023 / Green 2019 SNRs (J/ApJS/265/53, VII/284) + "
                "Reid+2019 VLBI Maser HII (J/ApJ/885/131) + WISE HII (J/ApJS/212/1) + OpenNGC"
            ),
            "count": len(rows),
            "counts_by_type": counts_by_type,
            "generated": utc_now_iso(),
        },
        "fields": ["id", "name", "type", "ra", "dec", "dist_ly", "mag", "size_arcmin"],
        "rows": rows,
    }

    out_path = DATA_DIR / "dso.json"
    size = write_compact_json(out_path, payload)
    dists = [r[5] for r in rows]
    print(
        f"[dso] Wrote {out_path.name}: {len(rows):,} DSOs {counts_by_type}, "
        f"dist_ly=[{min(dists):.1f}, {max(dists):.1f}], size={size/1024:.1f} KB"
    )
    return out_path


if __name__ == "__main__":
    build_dso()
