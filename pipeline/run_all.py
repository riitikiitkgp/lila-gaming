"""
run_all.py — Single entry point to run the full data pipeline.

Usage:
    python pipeline/run_all.py

Runs in order:
    1. 02_calibrate.py  → public/data/manifest.json
    2. 03_extract.py    → public/data/matches.json + public/data/matches/*.json
    3. 04_heatmaps.py   → public/data/heatmaps/*.json

Skips 01_explore.py (diagnostic only, not needed for data generation).
"""
import subprocess
import sys
import os
import time

PIPELINE_DIR = os.path.dirname(os.path.abspath(__file__))
STEPS = [
    ("02_calibrate.py", "Generating manifest.json with map calibration"),
    ("03_extract.py",   "Extracting match data from parquet files"),
    ("04_heatmaps.py",  "Building heatmap grids"),
]


def run_step(script, description):
    path = os.path.join(PIPELINE_DIR, script)
    print(f"\n{'='*60}")
    print(f"  {description}")
    print(f"  Running: {script}")
    print(f"{'='*60}\n")

    result = subprocess.run(
        [sys.executable, path],
        cwd=os.path.join(PIPELINE_DIR, ".."),
    )

    if result.returncode != 0:
        print(f"\nERROR: {script} failed with exit code {result.returncode}")
        sys.exit(1)


def main():
    start = time.time()
    print("LILA Pipeline — Full Run")
    print(f"Python: {sys.executable}")

    for script, desc in STEPS:
        run_step(script, desc)

    elapsed = time.time() - start
    print(f"\n{'='*60}")
    print(f"  Pipeline complete in {elapsed:.1f}s")
    print(f"{'='*60}")
    print("\nOutputs:")
    print("  public/data/manifest.json   — Map calibration")
    print("  public/data/matches.json    — Match index")
    print("  public/data/matches/*.json  — Per-match event data")
    print("  public/data/heatmaps/*.json — Heatmap grids")
    print("\nServe locally:  cd public && python3 -m http.server 8787")


if __name__ == "__main__":
    main()
