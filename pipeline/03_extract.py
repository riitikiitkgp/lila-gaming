"""
03_extract.py — Extract per-match JSON files and matches index from all 5 days.

Key corrections from README:
- Use x and z for 2D map coords (y is elevation, not a map axis)
- Coordinate formula: u = (x - originX) / scale, v = (z - originZ) / scale
- Dates derived from folder names (February_10 → 2026-02-10)
- Reconstruct full match by combining all files with same match_id
"""
import subprocess
import json
import os
import sys
import re
import glob

DUCKDB = "/tmp/duckdb"
RAW_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "data", "raw", "player_data")
)
MANIFEST_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "public", "data", "manifest.json")
)
MATCHES_OUT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "public", "data", "matches.json")
)
MATCHES_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "public", "data", "matches")
)

os.makedirs(MATCHES_DIR, exist_ok=True)

EVENT_MAP = {
    "Position":      "position",
    "BotPosition":   "position",
    "Loot":          "loot",
    "BotKill":       "kill",
    "Kill":          "kill",
    "BotKilled":     "death",
    "Killed":        "death",
    "KilledByStorm": "storm",
}


def is_bot(user_id: str) -> bool:
    return bool(re.match(r'^\d+$', user_id.strip()))


def run_duckdb_to_json(sql: str, output_path: str):
    copy_sql = f"COPY ({sql}) TO '{output_path}' (FORMAT JSON, ARRAY true);"
    result = subprocess.run([DUCKDB, "-c", copy_sql], capture_output=True, text=True)
    if result.returncode != 0:
        print("DuckDB error:", result.stderr, file=sys.stderr)
        sys.exit(1)


def folder_to_date(folder_name: str) -> str:
    """February_10 → 2026-02-10"""
    m = re.match(r'February_(\d+)', folder_name)
    if m:
        return f"2026-02-{int(m.group(1)):02d}"
    return "2026-02-14"


def main():
    with open(MANIFEST_PATH) as f:
        manifest = json.load(f)

    # Collect all day folders and their glob patterns
    day_folders = sorted(glob.glob(os.path.join(RAW_DIR, "February_*")))
    print(f"Found {len(day_folders)} day folders")

    # Build glob for ALL parquet files across all days
    all_glob = os.path.join(RAW_DIR, "**", "*.nakama-0")

    # Step 1: Get all match metadata with date info
    # We need the folder name to derive the date, so we'll process per-folder
    all_match_metas = []

    for day_dir in day_folders:
        folder_name = os.path.basename(day_dir)
        date_str = folder_to_date(folder_name)
        day_glob = os.path.join(day_dir, "*.nakama-0")

        file_count = len(glob.glob(day_glob))
        if file_count == 0:
            continue

        print(f"  {folder_name} ({date_str}): {file_count} files")

        tmp_meta = f"/tmp/lila_meta_{folder_name}.json"
        run_duckdb_to_json(f"""
            SELECT
                split_part(match_id, '.nakama', 1) as match_id,
                map_id,
                MIN(epoch_ms(ts)) * 1000 as start_ts_ms,
                MAX(epoch_ms(ts)) * 1000 as end_ts_ms,
                count(DISTINCT user_id) as player_count,
                count(*) as event_count
            FROM read_parquet('{day_glob}')
            GROUP BY match_id, map_id
            ORDER BY start_ts_ms
        """, tmp_meta)

        with open(tmp_meta) as f:
            day_metas = json.load(f)

        for m in day_metas:
            m["date"] = date_str
            m["folder"] = folder_name
        all_match_metas.extend(day_metas)
        os.unlink(tmp_meta)

    print(f"\nTotal matches: {len(all_match_metas)}")

    matches_index = []
    # Accumulate matches grouped by (mapName, date) for consolidated output
    grouped = {}  # key: (map_name, date_str) → { match_id: match_data }

    for i, meta in enumerate(all_match_metas):
        match_id = meta["match_id"]
        map_name = meta["map_id"]
        date_str = meta["date"]
        folder = meta["folder"]

        map_cfg = manifest["maps"].get(map_name)
        if not map_cfg:
            continue

        scale = map_cfg["scale"]
        originX = map_cfg["originX"]
        originZ = map_cfg["originZ"]

        day_glob = os.path.join(RAW_DIR, folder, "*.nakama-0")

        # Extract events — use x and z (NOT y) for 2D map coordinates
        tmp_events = f"/tmp/lila_evt_{match_id[:8]}.json"
        run_duckdb_to_json(f"""
            SELECT
                user_id,
                event::VARCHAR as event_type,
                x, z,
                epoch_ms(ts) as ts_ms
            FROM read_parquet('{day_glob}')
            WHERE split_part(match_id, '.nakama', 1) = '{match_id}'
            ORDER BY ts_ms
        """, tmp_events)

        with open(tmp_events) as f:
            raw_events = json.load(f)

        if not raw_events:
            os.unlink(tmp_events)
            continue

        # epoch_ms(ts) returns values in seconds (game stores ts as seconds,
        # but parquet TIMESTAMP type causes DuckDB to interpret as ms timestamp).
        # Multiply by 1000 to get true milliseconds.
        start_ms = raw_events[0]["ts_ms"] * 1000
        end_ms = raw_events[-1]["ts_ms"] * 1000
        duration_ms = end_ms - start_ms

        # Unique players
        all_uids = list({e["user_id"] for e in raw_events})
        players = [{"id": uid, "isBot": is_bot(uid)} for uid in all_uids]

        # Convert to UV coordinates using README formula
        events = []
        for raw in raw_events:
            uid = raw["user_id"]
            etype_raw = raw["event_type"]
            etype = EVENT_MAP.get(etype_raw, "position")
            t = raw["ts_ms"] * 1000 - start_ms

            # README formula: u = (x - originX) / scale, v = (z - originZ) / scale
            u = (raw["x"] - originX) / scale
            v = (raw["z"] - originZ) / scale

            events.append({
                "t": t,
                "pid": uid,
                "type": etype,
                "u": round(u, 5),
                "v": round(v, 5),
            })

        match_data = {
            "matchId": match_id,
            "mapName": map_name,
            "date": date_str,
            "startTime": start_ms,
            "duration": duration_ms,
            "players": players,
            "events": events,
        }

        key = (map_name, date_str)
        if key not in grouped:
            grouped[key] = {}
        grouped[key][match_id] = match_data

        if (i + 1) % 50 == 0 or i < 5:
            print(f"  [{i+1}/{len(all_match_metas)}] {match_id[:8]}… {map_name} {date_str} → {len(players)}p {len(events)}e")

        matches_index.append({
            "id": match_id,
            "mapName": map_name,
            "date": date_str,
            "playerCount": len(players),
            "humanCount": sum(1 for p in players if not p["isBot"]),
            "botCount": sum(1 for p in players if p["isBot"]),
            "duration": duration_ms,
        })

        os.unlink(tmp_events)

    # Write one consolidated JSON per (mapName, date)
    for (map_name, date_str), matches in sorted(grouped.items()):
        out_path = os.path.join(MATCHES_DIR, f"{map_name}_{date_str}.json")
        with open(out_path, "w") as f:
            json.dump(matches, f, separators=(",", ":"))
        size_kb = os.path.getsize(out_path) / 1024
        print(f"  → {os.path.basename(out_path)}  ({len(matches)} matches, {size_kb:.0f} KB)")

    with open(MATCHES_OUT, "w") as f:
        json.dump(matches_index, f, indent=2)

    print(f"\nWrote {len(matches_index)} matches to {MATCHES_OUT}")
    # Stats
    maps = set(m["mapName"] for m in matches_index)
    dates = set(m["date"] for m in matches_index)
    print(f"Maps: {maps}")
    print(f"Dates: {sorted(dates)}")
    print(f"Output files: {len(grouped)} match files (one per map+date)")


if __name__ == "__main__":
    main()
