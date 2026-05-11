# LILA Black — Player Journey Visualization

A web-based tool for Level Designers to explore player behavior on LILA Black maps.
Visualizes movement paths, kills, deaths, loot events, and storm deaths from telemetry data.

## Live Demo

**[View on Vercel →](https://lila-jade.vercel.app)** _(deployed from this repo)_

## Features

- **Journey Mode** — Animated player paths with timeline playback (½×, 1×, 2×, 4× speed)
- **Heatmap Mode** — Pre-aggregated density overlays: traffic, kills, deaths, loot
- **3 Maps** — AmbroseValley, GrandRift, Lockdown with 1024×1024 minimap backgrounds
- **797 Matches** — 5 days of telemetry (Feb 10–14, 2026), 1,243 parquet files
- **Human vs Bot** — Solid colored dots (humans) vs hollow gray dots (bots)
- **Event Markers** — Kill ✕, Death ☠, Loot ◆, Storm Death ⚡
- **Filters** — Filter by map, date, and match

## Quick Start (View Only)

Open the live URL above. No setup required.

## Running the Pipeline (Process New Data)

### Prerequisites

- Python 3.9+
- DuckDB CLI binary at `/tmp/duckdb`
  ```bash
  curl -L https://github.com/duckdb/duckdb/releases/download/v1.1.3/duckdb_cli-osx-universal.zip -o /tmp/duckdb.zip
  unzip /tmp/duckdb.zip -d /tmp/
  chmod +x /tmp/duckdb
  ```
- Pillow for image processing:
  ```bash
  pip install pillow
  ```

### Steps

```bash
# 1. Place player_data.zip in project root, then unzip
unzip player_data.zip -d data/raw/

# 2. Run the full pipeline (calibrate → extract → heatmaps)
python pipeline/run_all.py
```

Or run individual steps:
```bash
python pipeline/01_explore.py    # (Optional) Inspect schema
python pipeline/02_calibrate.py  # Scale/origin calibration → manifest.json
python pipeline/03_extract.py    # Parquet → per-match JSON
python pipeline/04_heatmaps.py   # Aggregate heatmap grids
```

### Serve Locally

```bash
cd public/
python3 -m http.server 8000
# Open http://localhost:8000
```

## Project Structure

```
LILA/
├── data/                  # gitignored — raw parquet files
├── pipeline/
│   ├── run_all.py         # Single entry point — runs full pipeline
│   ├── 01_explore.py      # Schema inspection (diagnostic)
│   ├── 02_calibrate.py    # Scale/origin calibration → manifest.json
│   ├── 03_extract.py      # Parquet → per-match JSON
│   └── 04_heatmaps.py     # Pre-aggregate heatmap grids
├── public/                # Static site (deployed to Vercel)
│   ├── index.html
│   ├── css/style.css
│   ├── js/
│   │   ├── app.js         # Init + wiring
│   │   ├── mapView.js     # Leaflet map + rendering
│   │   ├── dataLoader.js  # fetch + cache
│   │   ├── timeline.js    # rAF playback engine
│   │   ├── heatmap.js     # Heatmap layer toggle
│   │   └── filters.js     # Map/date/match filters
│   ├── data/              # Pipeline outputs (committed)
│   └── minimaps/          # 1024×1024 minimap JPEGs
├── ARCHITECTURE.md
├── INSIGHTS.md
└── README.md
```

## No Environment Variables Required

All configuration is derived from the data during pipeline runs.
The frontend reads only local static files — no API keys, no backend.

## Tech Stack

| Layer | Choice |
|---|---|
| Data pipeline | Python + DuckDB CLI + Pillow |
| Frontend | Vanilla HTML/CSS/JS |
| Map rendering | Leaflet.js 1.9 + CRS.Simple |
| Heatmaps | leaflet.heat 0.2 |
| Hosting | Vercel (static) |
