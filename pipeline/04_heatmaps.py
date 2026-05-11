"""
04_heatmaps.py — Pre-aggregate event grids for heatmap overlays.

Uses x and z (not y) per the README. Coordinates converted to UV space
using the same scale/origin formula, then bucketed into a 64x64 grid.
"""
import subprocess
import json
import os
import sys
import glob

DUCKDB = "/tmp/duckdb"
RAW_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "data", "raw", "player_data")
)
MANIFEST_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "public", "data", "manifest.json")
)
HEATMAPS_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "public", "data", "heatmaps")
)

os.makedirs(HEATMAPS_DIR, exist_ok=True)

GRID_SIZE = 64
ALL_GLOB = os.path.join(RAW_DIR, "**", "*.nakama-0")

HEATMAP_EVENTS = {
    "kills":   ["BotKill", "Kill"],
    "deaths":  ["BotKilled", "Killed", "Death", "KilledByStorm"],
    "traffic": ["Position", "BotPosition"],
    "loot":    ["Loot"],
}


def run_duckdb_to_json(sql: str, output_path: str):
    copy_sql = f"COPY ({sql}) TO '{output_path}' (FORMAT JSON, ARRAY true);"
    result = subprocess.run([DUCKDB, "-c", copy_sql], capture_output=True, text=True)
    if result.returncode != 0:
        print("DuckDB error:", result.stderr, file=sys.stderr)
        sys.exit(1)


def main():
    with open(MANIFEST_PATH) as f:
        manifest = json.load(f)

    for map_name, cfg in manifest["maps"].items():
        scale = cfg["scale"]
        originX = cfg["originX"]
        originZ = cfg["originZ"]

        print(f"\nMap: {map_name}")

        for heatmap_type, event_names in HEATMAP_EVENTS.items():
            event_list = ", ".join(f"'{e}'" for e in event_names)

            tmp_path = f"/tmp/lila_hm_{map_name}_{heatmap_type}.json"

            # Convert x,z to UV using README formula, then bucket into grid
            sql = f"""
            SELECT
                LEAST(FLOOR(((x - ({originX})) / {scale}) * {GRID_SIZE})::INTEGER, {GRID_SIZE - 1}) as bu,
                LEAST(FLOOR(((z - ({originZ})) / {scale}) * {GRID_SIZE})::INTEGER, {GRID_SIZE - 1}) as bv,
                count(*) as cnt
            FROM read_parquet('{ALL_GLOB}')
            WHERE map_id = '{map_name}'
              AND event::VARCHAR IN ({event_list})
            GROUP BY bu, bv
            HAVING bu >= 0 AND bu < {GRID_SIZE} AND bv >= 0 AND bv < {GRID_SIZE}
            ORDER BY cnt DESC
            """

            run_duckdb_to_json(sql, tmp_path)

            with open(tmp_path) as f:
                cells = json.load(f)

            max_cnt = max((c["cnt"] for c in cells), default=1)

            # Store as [bu, bv, intensity] — UV grid coords
            points = []
            for c in cells:
                norm_intensity = c["cnt"] / max_cnt
                points.append([int(c["bu"]), int(c["bv"]), round(norm_intensity, 4)])

            out = {
                "mapName": map_name,
                "type": heatmap_type,
                "gridSize": GRID_SIZE,
                "points": points,
                "totalEvents": sum(c["cnt"] for c in cells),
            }

            out_path = os.path.join(HEATMAPS_DIR, f"{map_name}_{heatmap_type}.json")
            with open(out_path, "w") as f:
                json.dump(out, f, separators=(",", ":"))

            size_kb = os.path.getsize(out_path) / 1024
            print(f"  {heatmap_type}: {len(points)} cells, {out['totalEvents']} events, {size_kb:.1f} KB")

            os.unlink(tmp_path)

    print("\nHeatmaps complete.")


if __name__ == "__main__":
    main()
