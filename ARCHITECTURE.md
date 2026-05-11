# Architecture — LILA Player Journey Visualization

## System Overview

```
Raw Parquet Data (.nakama-0)
   5 days × 3 maps × 1,243 files
        │
        ▼
  Python Pipeline (DuckDB CLI)
        │
  ┌─────┴─────────────┐
  │  public/data/      │
  │  manifest.json    │  ← Map calibration (scale, origin per map)
  │  matches.json     │  ← Match index for filtering (797 matches)
  │  matches/*.json   │  ← Per-match event data with UV coords
  │  heatmaps/*.json  │  ← Pre-aggregated 64×64 grids
  └─────┬─────────────┘
        │
        ▼
  Static Frontend (Leaflet.js)
  Vercel CDN → Shareable URL
```

## Data Pipeline

### Why DuckDB CLI?
The pipeline must run without duckdb/pyarrow Python packages (PyPI was unreachable in the
dev environment). DuckDB CLI v1.1.3 is a single binary (~100MB) that reads Parquet natively.
All pipeline scripts use `subprocess.run(['/tmp/duckdb', '-c', sql])` with `COPY ... TO JSON`
to export results as JSON arrays, avoiding brittle table-output parsing.

### File Format Discovery
The parquet files have `.nakama-0` extension (Nakama game server format), but DuckDB reads
them as standard Parquet because the magic bytes are `PAR1`. The glob pattern
`data/raw/player_data/**/*.nakama-0` works unchanged with `read_parquet()`.

### Data Scope
- **5 days**: February 10–14, 2026
- **1,243 parquet files** across 5 date folders
- **797 matches** across 3 maps
- **3 maps**: AmbroseValley, GrandRift, Lockdown

### Bot Detection
User IDs that are short purely-numeric strings (e.g. `"1379"`, `"1447"`) are bots.
Human players have UUID-format IDs (`"10648aa3-b215-4c52-9577-5c5689a08939"`).
This matches the event types: bots emit `BotPosition`/`BotKill`/`BotKilled`;
humans emit `Position`/`Kill`/`Death`.

### Event Type Mapping
| Parquet event  | Frontend type | Rendered as |
|---|---|---|
| Position       | position      | Player path + dot |
| BotPosition    | position      | Bot path + hollow dot |
| Loot           | loot          | Gold ◆ marker |
| BotKill        | kill          | Red ✕ marker |
| Kill           | kill          | Red ✕ marker |
| BotKilled      | death         | Purple ☠ marker |
| Killed         | death         | Purple ☠ marker |
| KilledByStorm  | storm         | Cyan ⚡ marker |

### Coordinate System (Critical)
The game world uses `x` and `z` as the 2D ground plane. The `y` column is elevation/height
and is **not** used for 2D map positioning. This is documented in the data README.

Coordinate conversion uses per-map scale and origin values from the README:

| Map | Scale | Origin X | Origin Z |
|---|---|---|---|
| AmbroseValley | 900 | -370 | -473 |
| GrandRift | 581 | -290 | -290 |
| Lockdown | 1000 | -500 | -500 |

**Pipeline formula** (world → UV):
```
u = (x - originX) / scale    → 0.0 to ~1.0
v = (z - originZ) / scale    → 0.0 to ~1.0
```

**Leaflet transform** (UV → Leaflet LatLng):
```
README pixel coords:  pixel_x = u * 1024,  pixel_y = (1-v) * 1024
Leaflet CRS.Simple:   lat = 1024 - pixel_y = v * 1024   (Leaflet Y is up, image Y is down)
                      lng = pixel_x = u * 1024

So:  leaflet_lat = v * 1024
     leaflet_lng = u * 1024
```

### Heatmap Grids
DuckDB computes 64×64 bucket grids using the same UV formula:
```sql
FLOOR(((x - originX) / scale) * 64) as bu
FLOOR(((z - originZ) / scale) * 64) as bv
```
Intensities are normalized to [0, 1] per grid (max cell count = 1.0).
Four heatmap types are generated per map: traffic, kills, deaths, loot.

## Frontend Architecture

### Module Dependency Graph
```
app.js
 ├── DataLoader.js   (fetch + in-memory cache)
 ├── Filters.js      (map tabs, date btns, match select)
 ├── MapView.js      (Leaflet map, rendering, coordinate transform)
 ├── Timeline.js     (rAF loop, scrubber, speed control)
 └── Heatmap.js      (toggle heatmap layers)
```

### Rendering Strategy
- **Paths**: `L.polyline` per player, drawn once on match load. Full path always visible.
- **Dots**: `L.circleMarker` per player, position updated every animation frame via
  binary search + linear interpolation.
- **Event markers**: `L.divIcon` markers, drawn once on match load.
- **Heatmap**: `L.heatLayer` from the leaflet.heat CDN plugin, drawn from pre-aggregated grids.

### Timeline Engine (`timeline.js`)
Matches span ~50–800ms of game time. A `baseRate` normalizes playback so 1× speed
always takes 15 seconds of wall-clock time:
```
baseRate = durationMs / 15000
matchDt = wallDt * baseRate * speed
```
Each frame:
```
requestAnimationFrame loop:
  dt = timestamp - lastTimestamp
  currentTimeMs += dt * baseRate * speed
  MapView.renderFrame(currentTimeMs)
  → binary search positions[] for each player
  → interpolate lat/lng between adjacent time points
  → circleMarker.setLatLng(interpolated)
```

### Performance Tradeoffs
- Pre-computed UV coordinates avoid per-frame transforms.
- Pre-computed heatmap grids eliminate client-side aggregation.
- Data is cached in-memory by DataLoader after first fetch.
- `L.circleMarker` is cheaper than `L.marker` for moving dots.

## Deployment

Static files in `public/` are deployed to Vercel. No server-side logic — everything
runs client-side. The pipeline must be re-run locally and outputs committed to git when
new telemetry data is available.

Pipeline prerequisites: Python 3.9+, DuckDB CLI binary at `/tmp/duckdb`.
