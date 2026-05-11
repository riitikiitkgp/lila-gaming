"""
01_explore.py — Schema and data exploration using DuckDB CLI via subprocess.
Prints schema, event types, coordinate ranges, match info, and player ID patterns.
"""
import subprocess
import os
import sys

DUCKDB = "/tmp/duckdb"
DATA_GLOB = os.path.join(
    os.path.dirname(__file__), "..", "data", "raw", "player_data", "**", "*.nakama-0"
)

# Resolve absolute path for glob
DATA_GLOB = os.path.abspath(DATA_GLOB)


def run_query(sql: str) -> str:
    result = subprocess.run(
        [DUCKDB, "-c", sql],
        capture_output=True, text=True
    )
    if result.returncode != 0:
        print("ERROR:", result.stderr, file=sys.stderr)
    return result.stdout


def main():
    print("=" * 60)
    print("SCHEMA")
    print("=" * 60)
    print(run_query(f"DESCRIBE SELECT * FROM read_parquet('{DATA_GLOB}');"))

    print("=" * 60)
    print("SAMPLE ROWS (10)")
    print("=" * 60)
    print(run_query(f"SELECT * FROM read_parquet('{DATA_GLOB}') LIMIT 10;"))

    print("=" * 60)
    print("EVENT TYPES")
    print("=" * 60)
    print(run_query(f"""
        SELECT event::VARCHAR as event_type, count(*) as count
        FROM read_parquet('{DATA_GLOB}')
        GROUP BY event_type ORDER BY count DESC;
    """))

    print("=" * 60)
    print("COORDINATE BOUNDS PER MAP")
    print("=" * 60)
    print(run_query(f"""
        SELECT map_id,
               MIN(x) as xMin, MAX(x) as xMax,
               MIN(y) as yMin, MAX(y) as yMax,
               MIN(z) as zMin, MAX(z) as zMax,
               count(*) as total_events
        FROM read_parquet('{DATA_GLOB}')
        GROUP BY map_id;
    """))

    print("=" * 60)
    print("MATCH SUMMARY")
    print("=" * 60)
    print(run_query(f"""
        SELECT match_id, map_id,
               MIN(ts) as start_ts, MAX(ts) as end_ts,
               count(DISTINCT user_id) as players,
               count(*) as events
        FROM read_parquet('{DATA_GLOB}')
        GROUP BY match_id, map_id
        ORDER BY start_ts;
    """))

    print("=" * 60)
    print("USER_ID PATTERNS (bot detection)")
    print("=" * 60)
    print(run_query(f"""
        SELECT DISTINCT user_id,
               CASE WHEN regexp_matches(user_id, '^[0-9]+$') THEN 'BOT' ELSE 'HUMAN' END as player_type
        FROM read_parquet('{DATA_GLOB}')
        ORDER BY player_type, user_id;
    """))

    print("=" * 60)
    print("TIMESTAMP RANGE")
    print("=" * 60)
    print(run_query(f"""
        SELECT MIN(ts) as earliest, MAX(ts) as latest,
               DATEDIFF('day', MIN(ts), MAX(ts)) as span_days
        FROM read_parquet('{DATA_GLOB}');
    """))


if __name__ == "__main__":
    main()
