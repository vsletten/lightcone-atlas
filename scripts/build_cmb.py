"""Build public/data/cmb_planck_dt.png and public/data/cmb_meta.json from the real
ESA Planck Release 3 (2018) full-sky CMB temperature anisotropy map via CDS Aladin HiPS2FITS
(HiPS ID: CDS/P/PLANCK/R3/CMB).

Output:
  - public/data/cmb_planck_dt.png: 1024x512 8-bit grayscale PNG (128 = 0 uK, [-300, +300] uK)
  - public/data/cmb_meta.json: exact Galactic equirectangular (CAR) projection & calibration metadata
"""
from __future__ import annotations

import io
import sys
from pathlib import Path

import numpy as np
from astropy.coordinates import SkyCoord
from astropy.io import fits
from astropy.wcs import WCS
import astropy.units as u
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATA_DIR, fetch_url_cached, utc_now_iso, write_compact_json

HIPS2FITS_URL = "https://alasky.cds.unistra.fr/hips-image-services/hips2fits"
PLANCK_HIPS_ID = "CDS/P/PLANCK/R3/CMB"
WIDTH = 1024
HEIGHT = 512
DT_MIN_UK = -300.0
DT_MAX_UK = 300.0


def build_cmb() -> tuple[Path, Path]:
    print(f"[cmb] Fetching ESA Planck PR3 CMB map ({PLANCK_HIPS_ID}) via CDS HiPS2FITS...")
    # hips2fits takes (ra, dec) in ICRS even when coordsys=galactic -> compute exact Galactic Center ICRS
    gc_icrs = SkyCoord(l=0.0 * u.deg, b=0.0 * u.deg, frame="galactic").icrs

    params = {
        "hips": PLANCK_HIPS_ID,
        "width": WIDTH,
        "height": HEIGHT,
        "fov": 360,
        "projection": "CAR",
        "coordsys": "galactic",
        "ra": f"{gc_icrs.ra.deg:.6f}",
        "dec": f"{gc_icrs.dec.deg:.6f}",
        "format": "fits",
    }
    raw_fits = fetch_url_cached(
        HIPS2FITS_URL,
        params=params,
        cache_name="planck_r3_cmb_1024x512_gal_car.fits",
        timeout=90,
    )

    with fits.open(io.BytesIO(raw_fits)) as hdul:
        header = hdul[0].header
        data_k = np.asarray(hdul[0].data, dtype=np.float64)
        wcs = WCS(header)

    if data_k.shape != (HEIGHT, WIDTH):
        raise RuntimeError(f"Unexpected FITS shape {data_k.shape}, expected {(HEIGHT, WIDTH)}")

    # Verify WCS orientation: FITS bottom (y=0) is b=-90, top (y=H-1) is b=+90, CDELT1 < 0 (l increases left)
    center_coord = wcs.pixel_to_world(WIDTH / 2.0 - 0.5, HEIGHT / 2.0 - 0.5)
    left_coord = wcs.pixel_to_world(WIDTH / 4.0, HEIGHT / 2.0 - 0.5)
    top_coord = wcs.pixel_to_world(WIDTH / 2.0 - 0.5, HEIGHT - 1)
    bot_coord = wcs.pixel_to_world(WIDTH / 2.0 - 0.5, 0)

    assert abs(((center_coord.l.deg + 180) % 360) - 180) < 1.0, f"Center l={center_coord.l.deg}"
    assert abs(center_coord.b.deg) < 1.0, f"Center b={center_coord.b.deg}"
    assert 85.0 < left_coord.l.deg < 95.0, f"Left quarter l={left_coord.l.deg} (expected ~90)"
    assert top_coord.b.deg > 88.0 and bot_coord.b.deg < -88.0, (
        f"Unexpected FITS lat orientation: top={top_coord.b.deg}, bot={bot_coord.b.deg}"
    )

    # Convert Kelvin -> microkelvin (Planck PR3 FITS data is in K_CMB, RMS ~ 94 uK)
    dt_uk = data_k * 1.0e6
    finite_mask = np.isfinite(dt_uk)
    if not np.all(finite_mask):
        dt_uk = np.where(finite_mask, dt_uk, 0.0)

    # Sanity-check astrophysical CMB amplitude (Planck 2018 RMS is ~70-110 uK)
    rms_uk = float(np.std(dt_uk))
    if not (40.0 <= rms_uk <= 250.0):
        raise RuntimeError(f"Unexpected CMB RMS amplitude: {rms_uk:.2f} uK (expected ~94 uK)")

    # Flip vertically: FITS row 0 is South (b=-90), PNG row 0 must be North (b=+90)
    dt_uk_png = np.flipud(dt_uk)

    # Linearly map [-300, +300] uK -> [0, 255] with 0 uK mapped to exact 128
    scaled = 128.0 + dt_uk_png * (127.5 / DT_MAX_UK)
    img_u8 = np.clip(np.round(scaled), 0, 255).astype(np.uint8)

    png_path = DATA_DIR / "cmb_planck_dt.png"
    img = Image.fromarray(img_u8, mode="L")
    img.save(png_path, format="PNG", optimize=True)
    png_size = png_path.stat().st_size

    meta = {
        "source": "ESA Planck Release 3 (PR3, 2018) CMB Temperature Anisotropy Map via CDS Aladin HiPS2FITS (CDS/P/PLANCK/R3/CMB)",
        "width": WIDTH,
        "height": HEIGHT,
        "coordsys": "galactic",
        "projection": "CAR",
        "l_center_deg": 0,
        "l_increases_left": True,
        "b_top_deg": 90,
        "b_bottom_deg": -90,
        "dt_min_uk": DT_MIN_UK,
        "dt_max_uk": DT_MAX_UK,
        "zero_pixel": 128,
        "rms_uk": round(rms_uk, 2),
        "p01_uk": round(float(np.percentile(dt_uk, 1)), 2),
        "p99_uk": round(float(np.percentile(dt_uk, 99)), 2),
        "pixel_std_u8": round(float(np.std(img_u8)), 2),
        "generated": utc_now_iso(),
    }
    meta_path = DATA_DIR / "cmb_meta.json"
    write_compact_json(meta_path, meta)

    print(
        f"[cmb] Wrote {png_path.name} ({WIDTH}x{HEIGHT} L, {png_size/1024:.1f} KB) + {meta_path.name}: "
        f"RMS={rms_uk:.1f} uK, uint8_std={meta['pixel_std_u8']:.1f}, "
        f"p01/p99=[{meta['p01_uk']}, {meta['p99_uk']}] uK"
    )
    return png_path, meta_path


if __name__ == "__main__":
    build_cmb()
