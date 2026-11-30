r"""
update_dashboard.py

Runs the dashboard data pipeline in order and reports what was done.

Run from the project root:
    cd C:\Users\airli\Drought_Ghana_Thesis
    conda activate drought_ghana
    python update_dashboard.py

Pipeline steps:
    1. SPI recomputation  (Colab notebook — MANUAL, not scripted here)
    2. extract_spi_grid.py           -> per-month JSON for the map grid
    3. extract_region_zone_spi.py    -> region/zone CSVs
    4. ML prediction generation      (Colab notebook — MANUAL, not scripted here)

The dashboard reads the outputs of steps 2 and 3 immediately after this
script completes. Steps 1 and 4 must be run in Colab before this script.
"""

import subprocess
import sys
import time

STEPS = [
    ("extract_spi_grid.py",        "Per-month SPI grid JSON"),
    ("extract_region_zone_spi.py", "Region and zone SPI CSVs"),
]


def run_step(script, description):
    print(f"\n=== {description} ({script}) ===")
    started = time.time()
    result = subprocess.run([sys.executable, script], cwd=".")
    elapsed = time.time() - started
    if result.returncode != 0:
        print(f"FAILED with exit code {result.returncode} after {elapsed:.1f}s")
        return False
    print(f"OK ({elapsed:.1f}s)")
    return True


def main():
    print("Ghana Drought Dashboard — data pipeline")
    print("=" * 60)
    print("Note: SPI recomputation and ML prediction generation")
    print("are run in Colab before this script, and are not scripted here.")
    print("=" * 60)

    for script, description in STEPS:
        if not run_step(script, description):
            print("\nPipeline stopped.")
            sys.exit(1)

    print("\n" + "=" * 60)
    print("Pipeline complete.")
    print("Reload http://localhost:8000 to see the updated data.")
    print("=" * 60)


if __name__ == "__main__":
    main()