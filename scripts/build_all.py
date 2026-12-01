"""Run all LIGHTCONE empirical astronomical catalog builders and validate all outputs.

Usage:
  uv run --with requests --with numpy --with pillow --with astropy python3 scripts/build_all.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_cmb import build_cmb
from build_dso import build_dso
from build_exoplanets import build_exoplanets
from build_galaxies import build_galaxies
from build_quasars import build_quasars
from build_stars import build_stars
from build_textures import build_textures
from verify_datasets import verify_all


def main() -> None:
    print("=" * 72)
    print("LIGHTCONE // Empirical Astronomical Data Pipeline")
    print("=" * 72)
    build_stars()
    build_dso()
    build_exoplanets()
    build_galaxies()
    build_quasars()
    build_cmb()
    build_textures()
    print("-" * 72)
    ok = verify_all()
    if not ok:
        sys.exit(1)


if __name__ == "__main__":
    main()
