"""Comprehensive verification suite for LIGHTCONE empirical catalogs in public/data/.

Validates:
  - File presence & total payload budget
  - Exact JSON schemas, field ordering, and meta.count consistency
  - Zero NaN/Inf/null values in all numeric fields & strict type checking
  - Strict astronomical coordinate bounds (RA in [0, 360), Dec in [-90, 90], positive distances)
  - Astrophysical landmark presence & Planck 2018 ΛCDM comoving distance consistency
  - ESA Planck PR3 CMB PNG dimensions, mode, calibration mean (~128), and acoustic speckle variance
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATA_DIR, ROOT_DIR, comoving_distance_mpc


def is_finite_num(val) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(val)


def load_strict_json(path: Path) -> dict:
    def reject_const(c):
        raise ValueError(f"Illegal JSON constant {c!r} in {path.name}")

    return json.loads(path.read_text(encoding="utf-8"), parse_constant=reject_const)


def verify_all() -> bool:
    errors: list[str] = []
    report_lines: list[str] = []
    total_bytes = 0

    def fail(msg: str) -> None:
        errors.append(msg)
        print(f"  [FAIL] {msg}")

    # 1. stars.json
    p_stars = DATA_DIR / "stars.json"
    if not p_stars.exists():
        fail("Missing stars.json")
    else:
        sz = p_stars.stat().st_size
        total_bytes += sz
        d = load_strict_json(p_stars)
        exp_fields = ["ra", "dec", "dist_ly", "absmag", "ci", "name", "spect"]
        if d.get("fields") != exp_fields:
            fail(f"stars.json fields mismatch: {d.get('fields')}")
        rows = d.get("rows", [])
        if d.get("meta", {}).get("count") != len(rows):
            fail(f"stars.json meta.count={d.get('meta',{}).get('count')} != len={len(rows)}")
        if not (25000 <= len(rows) <= 32000):
            fail(f"stars.json count {len(rows)} out of expected ~26,000-30,000 range")
        ras, decs, dists = [], [], []
        names = set()
        for i, r in enumerate(rows):
            if len(r) != 7:
                fail(f"stars.json row {i} len={len(r)}")
                break
            ra, dec, dist_ly, absmag, ci, name, spect = r
            if not all(is_finite_num(x) for x in (ra, dec, dist_ly, absmag, ci)):
                fail(f"stars.json row {i} non-finite numeric: {r}")
                break
            if not (0.0 <= ra < 360.0 and -90.0 <= dec <= 90.0 and dist_ly > 0.5):
                fail(f"stars.json row {i} bounds violation: {r}")
                break
            if not (isinstance(name, str) and isinstance(spect, str)):
                fail(f"stars.json row {i} string type violation: {r}")
                break
            ras.append(ra)
            decs.append(dec)
            dists.append(dist_ly)
            if name:
                names.add(name)
        for lm in ["Sirius", "Proxima Centauri", "Betelgeuse", "Deneb", "Vega", "Polaris", "Rigel"]:
            if lm not in names:
                fail(f"stars.json missing landmark star {lm!r}")
        report_lines.append(
            f"stars.json      | {len(rows):6,d} rows | {sz/1024:6.1f} KB | "
            f"RA=[{min(ras):.3f},{max(ras):.3f}] Dec=[{min(decs):.3f},{max(decs):.3f}] "
            f"dist_ly=[{min(dists):.2f},{max(dists):.1f}] | src={d['meta']['source']}"
        )

    # 2. dso.json
    p_dso = DATA_DIR / "dso.json"
    if not p_dso.exists():
        fail("Missing dso.json")
    else:
        sz = p_dso.stat().st_size
        total_bytes += sz
        d = load_strict_json(p_dso)
        exp_fields = ["id", "name", "type", "ra", "dec", "dist_ly", "mag", "size_arcmin"]
        if d.get("fields") != exp_fields:
            fail(f"dso.json fields mismatch: {d.get('fields')}")
        rows = d.get("rows", [])
        if d.get("meta", {}).get("count") != len(rows):
            fail(f"dso.json meta.count mismatch")
        if not (1500 <= len(rows) <= 2600):
            fail(f"dso.json count {len(rows)} out of expected ~1,500-2,500 range")
        valid_types = {"GC", "OC", "Neb", "PN", "SNR", "HII"}
        type_counts = {t: 0 for t in valid_types}
        ras, decs, dists = [], [], []
        ids = set()
        for i, r in enumerate(rows):
            if len(r) != 8:
                fail(f"dso.json row {i} len={len(r)}")
                break
            cid, name, typ, ra, dec, dist_ly, mag, sz_am = r
            if typ not in valid_types:
                fail(f"dso.json row {i} invalid type {typ!r}")
                break
            if not all(is_finite_num(x) for x in (ra, dec, dist_ly, mag, sz_am)):
                fail(f"dso.json row {i} non-finite numeric: {r}")
                break
            if not (0.0 <= ra < 360.0 and -90.0 <= dec <= 90.0 and 100.0 <= dist_ly <= 450000.0 and sz_am > 0):
                fail(f"dso.json row {i} bounds violation: {r}")
                break
            if not (isinstance(cid, str) and isinstance(name, str)):
                fail(f"dso.json row {i} string type violation")
                break
            type_counts[typ] += 1
            ras.append(ra)
            decs.append(dec)
            dists.append(dist_ly)
            ids.add(cid)
        for t, c in type_counts.items():
            if c == 0:
                fail(f"dso.json has 0 entries of type {t!r}")
        for lm in ["M42", "M13", "M1", "M57", "M27", "M45"]:
            if lm not in ids:
                fail(f"dso.json missing landmark DSO {lm!r}")
        report_lines.append(
            f"dso.json        | {len(rows):6,d} rows | {sz/1024:6.1f} KB | "
            f"RA=[{min(ras):.3f},{max(ras):.3f}] Dec=[{min(decs):.3f},{max(decs):.3f}] "
            f"dist_ly=[{min(dists):.1f},{max(dists):.1f}] types={type_counts}"
        )

    # 3. exoplanets.json
    p_exo = DATA_DIR / "exoplanets.json"
    if not p_exo.exists():
        fail("Missing exoplanets.json")
    else:
        sz = p_exo.stat().st_size
        total_bytes += sz
        d = load_strict_json(p_exo)
        exp_fields = ["host", "ra", "dec", "dist_ly", "n_planets", "hz_flag", "min_mass_e", "spect"]
        if d.get("fields") != exp_fields:
            fail(f"exoplanets.json fields mismatch: {d.get('fields')}")
        rows = d.get("rows", [])
        if d.get("meta", {}).get("count") != len(rows):
            fail(f"exoplanets.json meta.count mismatch")
        if "total_planets" not in d.get("meta", {}):
            fail("exoplanets.json missing meta.total_planets")
        if len(rows) < 3000:
            fail(f"exoplanets.json count {len(rows)} < 3000")
        ras, decs, dists = [], [], []
        hosts = set()
        hz_cnt = 0
        for i, r in enumerate(rows):
            if len(r) != 8:
                fail(f"exoplanets.json row {i} len={len(r)}")
                break
            host, ra, dec, dist_ly, n_pl, hz, min_m, spect = r
            if not all(is_finite_num(x) for x in (ra, dec, dist_ly, n_pl, hz, min_m)):
                fail(f"exoplanets.json row {i} non-finite numeric: {r}")
                break
            if not (0.0 <= ra < 360.0 and -90.0 <= dec <= 90.0 and dist_ly > 1.0 and n_pl >= 1 and hz in (0, 1) and min_m >= 0):
                fail(f"exoplanets.json row {i} bounds violation: {r}")
                break
            if not (isinstance(host, str) and isinstance(spect, str)):
                fail(f"exoplanets.json row {i} string type violation")
                break
            ras.append(ra)
            decs.append(dec)
            dists.append(dist_ly)
            hosts.add(host)
            hz_cnt += int(hz)
        for lm in ["Proxima Cen", "TRAPPIST-1", "51 Peg"]:
            if lm not in hosts:
                fail(f"exoplanets.json missing landmark host {lm!r}")
        report_lines.append(
            f"exoplanets.json | {len(rows):6,d} rows | {sz/1024:6.1f} KB | "
            f"RA=[{min(ras):.3f},{max(ras):.3f}] Dec=[{min(decs):.3f},{max(decs):.3f}] "
            f"dist_ly=[{min(dists):.2f},{max(dists):.1f}] planets={d['meta']['total_planets']} HZ={hz_cnt}"
        )

    # 4. galaxies.json
    p_gal = DATA_DIR / "galaxies.json"
    if not p_gal.exists():
        fail("Missing galaxies.json")
    else:
        sz = p_gal.stat().st_size
        total_bytes += sz
        d = load_strict_json(p_gal)
        exp_fields = ["ra", "dec", "z", "dist_mpc", "mag", "name"]
        if d.get("fields") != exp_fields:
            fail(f"galaxies.json fields mismatch: {d.get('fields')}")
        rows = d.get("rows", [])
        if d.get("meta", {}).get("count") != len(rows):
            fail("galaxies.json meta.count mismatch")
        if not (20000 <= len(rows) <= 26000):
            fail(f"galaxies.json count {len(rows)} out of expected 20,000-26,000 range")
        ras, decs, zs, ds = [], [], [], []
        names = set()
        cosmo_checked = 0
        for i, r in enumerate(rows):
            if len(r) != 6:
                fail(f"galaxies.json row {i} len={len(r)}")
                break
            ra, dec, z, dist_mpc, mag, name = r
            if not all(is_finite_num(x) for x in (ra, dec, z, dist_mpc, mag)):
                fail(f"galaxies.json row {i} non-finite numeric: {r}")
                break
            if not (0.0 <= ra < 360.0 and -90.0 <= dec <= 90.0 and dist_mpc >= 0.05):
                fail(f"galaxies.json row {i} bounds violation: {r}")
                break
            if not isinstance(name, str):
                fail(f"galaxies.json row {i} name not str")
                break
            # Spot-check Planck 2018 comoving distance agreement (< 1% error) for z > 0.02
            if z > 0.02 and i % 500 == 0:
                ref_d = comoving_distance_mpc(z)
                rel_err = abs(dist_mpc - ref_d) / ref_d
                if rel_err > 0.01:
                    fail(f"galaxies.json row {i} comoving dist mismatch: {dist_mpc} vs Planck {ref_d:.2f} at z={z}")
                cosmo_checked += 1
            ras.append(ra)
            decs.append(dec)
            zs.append(z)
            ds.append(dist_mpc)
            if name:
                names.add(name)
        for substr in ["M31", "M33", "M87", "LMC", "SMC"]:
            if not any(substr in n for n in names):
                fail(f"galaxies.json missing landmark matching {substr!r}")
        if max(zs) < 0.50:
            fail(f"galaxies.json z_max={max(zs)} < 0.50")
        report_lines.append(
            f"galaxies.json   | {len(rows):6,d} rows | {sz/1024:6.1f} KB | "
            f"RA=[{min(ras):.3f},{max(ras):.3f}] Dec=[{min(decs):.3f},{max(decs):.3f}] "
            f"z=[{min(zs):.4f},{max(zs):.4f}] dist_mpc=[{min(ds)},{max(ds)}] (cosmo checks={cosmo_checked})"
        )

    # 5. quasars.json
    p_qso = DATA_DIR / "quasars.json"
    if not p_qso.exists():
        fail("Missing quasars.json")
    else:
        sz = p_qso.stat().st_size
        total_bytes += sz
        d = load_strict_json(p_qso)
        exp_fields = ["ra", "dec", "z", "mag", "name"]
        if d.get("fields") != exp_fields:
            fail(f"quasars.json fields mismatch: {d.get('fields')}")
        rows = d.get("rows", [])
        if d.get("meta", {}).get("count") != len(rows):
            fail("quasars.json meta.count mismatch")
        if not (5500 <= len(rows) <= 7500):
            fail(f"quasars.json count {len(rows)} out of expected 5,500-7,500 range")
        ras, decs, zs = [], [], []
        names = set()
        bins = {"0.15-1": 0, "1-2": 0, "2-3": 0, "3-4.5": 0, "4.5-7.7": 0}
        for i, r in enumerate(rows):
            if len(r) != 5:
                fail(f"quasars.json row {i} len={len(r)}")
                break
            ra, dec, z, mag, name = r
            if not all(is_finite_num(x) for x in (ra, dec, z, mag)):
                fail(f"quasars.json row {i} non-finite numeric: {r}")
                break
            if not (0.0 <= ra < 360.0 and -90.0 <= dec <= 90.0 and 0.15 <= z <= 7.8):
                fail(f"quasars.json row {i} bounds violation: {r}")
                break
            if not isinstance(name, str):
                fail(f"quasars.json row {i} name not str")
                break
            ras.append(ra)
            decs.append(dec)
            zs.append(z)
            if name:
                names.add(name)
            if z < 1.0:
                bins["0.15-1"] += 1
            elif z < 2.0:
                bins["1-2"] += 1
            elif z < 3.0:
                bins["2-3"] += 1
            elif z < 4.5:
                bins["3-4.5"] += 1
            else:
                bins["4.5-7.7"] += 1
        for substr in ["3C 273", "TON 618", "ULAS J1120+0641", "J0313-1806", "J1342+0928"]:
            if not any(substr in n for n in names):
                fail(f"quasars.json missing landmark quasar matching {substr!r}")
        for bk, bv in bins.items():
            if bv < 300:
                fail(f"quasars.json bin {bk} underpopulated: {bv}")
        report_lines.append(
            f"quasars.json    | {len(rows):6,d} rows | {sz/1024:6.1f} KB | "
            f"RA=[{min(ras):.3f},{max(ras):.3f}] Dec=[{min(decs):.3f},{max(decs):.3f}] "
            f"z=[{min(zs):.4f},{max(zs):.4f}] bins={bins}"
        )

    # 6. cmb_planck_dt.png + cmb_meta.json
    p_cmb_png = DATA_DIR / "cmb_planck_dt.png"
    p_cmb_meta = DATA_DIR / "cmb_meta.json"
    if not p_cmb_png.exists() or not p_cmb_meta.exists():
        fail("Missing cmb_planck_dt.png or cmb_meta.json")
    else:
        sz_png = p_cmb_png.stat().st_size
        sz_meta = p_cmb_meta.stat().st_size
        total_bytes += sz_png + sz_meta
        meta = load_strict_json(p_cmb_meta)
        req_keys = [
            "source", "width", "height", "coordsys",
            "l_center_deg", "l_increases_left", "b_top_deg", "b_bottom_deg",
            "dt_min_uk", "dt_max_uk",
        ]
        for k in req_keys:
            if k not in meta:
                fail(f"cmb_meta.json missing key {k!r}")
        with Image.open(p_cmb_png) as im:
            if im.size != (1024, 512):
                fail(f"cmb_planck_dt.png size={im.size} != (1024, 512)")
            if im.mode != "L":
                fail(f"cmb_planck_dt.png mode={im.mode} != 'L'")
            arr = np.asarray(im, dtype=np.float64)
            std_val = float(np.std(arr))
            mean_val = float(np.mean(arr))
            min_val, max_val = float(np.min(arr)), float(np.max(arr))
            if std_val <= 20.0:
                fail(f"cmb_planck_dt.png std={std_val:.2f} <= 20 (blank or low-contrast!)")
            if not (118.0 <= mean_val <= 138.0):
                fail(f"cmb_planck_dt.png mean={mean_val:.2f} not centered near 128")
        report_lines.append(
            f"cmb_planck_dt   | 1024x512 L  | {sz_png/1024:6.1f} KB | "
            f"mean={mean_val:.1f} std={std_val:.1f} range=[{int(min_val)},{int(max_val)}] + cmb_meta.json ({sz_meta} B)"
        )

    # 7. Real NASA/ESA planetary orbital textures & observatory DSO plates (public/textures/)
    tex_dir = ROOT_DIR / "public" / "textures"
    p_manifest = tex_dir / "manifest.json"
    tex_bytes = 0
    if not p_manifest.exists():
        fail("Missing public/textures/manifest.json")
    else:
        manifest = load_strict_json(p_manifest)
        req_bodies = [
            "sun", "mercury", "venus", "earth", "moon", "mars",
            "jupiter", "saturn", "uranus", "neptune", "pluto", "saturn_ring",
        ]
        req_dso = [
            "orion-nebula", "crab-nebula", "pillars-of-creation", "helix-nebula",
            "ring-nebula", "pleiades", "eta-carinae", "omega-centauri",
            "m13-hercules", "sagittarius-a-star", "lmc", "smc",
            "andromeda", "triangulum", "m81-bode", "m82-cigar",
            "centaurus-a", "whirlpool-m51", "sombrero-m104", "m87-virgo",
            "coma-cluster", "bullet-cluster", "3c-273", "jades-gs-z14-0",
        ]
        bodies_map = manifest.get("bodies", {})
        dso_map = manifest.get("dso", {})

        for bid in req_bodies:
            entry = bodies_map.get(bid)
            if not entry or not entry.get("path"):
                fail(f"manifest.json missing body texture {bid!r}")
                continue
            fp = ROOT_DIR / "public" / entry["path"].lstrip("/")
            if not fp.exists():
                fail(f"Missing body texture file {fp}")
                continue
            tex_bytes += fp.stat().st_size
            with Image.open(fp) as im:
                if bid == "saturn_ring":
                    if im.size != (1024, 64) or im.mode != "RGBA":
                        fail(f"saturn_ring.png invalid: {im.size} {im.mode}")
                    arr = np.asarray(im, dtype=np.float64)
                    if float(arr[:, :, 3].std()) <= 30.0:
                        fail("saturn_ring.png alpha channel has insufficient variance")
                else:
                    if im.size != (1024, 512) or im.mode != "RGB":
                        fail(f"{fp.name} invalid: {im.size} {im.mode}")
                    arr = np.asarray(im, dtype=np.float64)
                    min_std = 4.0 if bid in ("uranus", "neptune") else 10.0
                    if float(arr.std()) <= min_std:
                        fail(f"{fp.name} std={float(arr.std()):.1f} <= {min_std}")

        dso_stds: list[float] = []
        for did in req_dso:
            entry = dso_map.get(did)
            if not entry or not entry.get("path"):
                fail(f"manifest.json missing DSO plate {did!r}")
                continue
            fp = ROOT_DIR / "public" / entry["path"].lstrip("/")
            if not fp.exists():
                fail(f"Missing DSO plate file {fp}")
                continue
            tex_bytes += fp.stat().st_size
            with Image.open(fp) as im:
                if im.size != (320, 320) or im.mode != "RGB":
                    fail(f"{fp.name} invalid: {im.size} {im.mode}")
                arr = np.asarray(im, dtype=np.float64)
                std_val = float(arr.std())
                dso_stds.append(std_val)
                if std_val <= 12.0:
                    fail(f"{fp.name} std={std_val:.1f} <= 12 (blank or low-contrast!)")

        tex_bytes += p_manifest.stat().st_size
        if tex_bytes > 3.0 * 1024 * 1024:
            fail(f"Total textures size {tex_bytes/1024/1024:.2f} MB exceeds 3.0 MB budget")
        report_lines.append(
            f"textures/bodies | 11x 1024x512 RGB + 1024x64 RGBA | "
            f"24x 320x320 DSO (std=[{min(dso_stds):.1f},{max(dso_stds):.1f}]) | "
            f"{tex_bytes/1024/1024:.2f} MB total"
        )

    print("\n=== LIGHTCONE DATASET VERIFICATION REPORT ===")
    for line in report_lines:
        print(" ", line)
    print(f"  DATA PAYLOAD    | {total_bytes/1024/1024:.2f} MB ({total_bytes:,} bytes)")
    print(f"  TEXTURE PAYLOAD | {tex_bytes/1024/1024:.2f} MB ({tex_bytes:,} bytes)")
    print(f"  COMBINED TOTAL  | {(total_bytes + tex_bytes)/1024/1024:.2f} MB ({total_bytes + tex_bytes:,} bytes)")

    if total_bytes > 6.5 * 1024 * 1024:
        fail(f"Total data payload {total_bytes/1024/1024:.2f} MB exceeds 6.5 MB budget")

    if errors:
        print(f"\nVERIFICATION FAILED with {len(errors)} error(s).")
        return False
    print("\nALL CHECKS PASSED WITH ZERO ERRORS!")
    return True


if __name__ == "__main__":
    ok = verify_all()
    sys.exit(0 if ok else 1)
