# Insights — LILA Black Player Telemetry Analysis

Analysis based on **797 matches** from **February 10–14, 2026** across 3 maps:
**AmbroseValley** (567 matches), **GrandRift** (59 matches), and **Lockdown** (171 matches).
Total events: ~86,000+ (including 2,418 kills, 742 deaths, 12,885 loot pickups, 73,059 position events).

---

## Insight 1: AmbroseValley Dominates Play Volume — Map Rotation Is Heavily Skewed

**Observation:** AmbroseValley accounts for 71% of all matches (567/797), while GrandRift
has only 7.4% (59 matches). This extreme skew means GrandRift receives far less player
testing and its design flaws may go undetected longer.

**Evidence:**
- AmbroseValley: 567 matches, 555 human sessions, 48,754 position events
- Lockdown: 171 matches, 170 human sessions, 18,577 position events
- GrandRift: 59 matches, 57 human sessions, 5,728 position events
- GrandRift receives 8.5× fewer position events than AmbroseValley, making its traffic
  heatmap statistically thinner (1,136 cells vs 1,601 cells with far lower per-cell counts)
- Kill-to-death ratio: AmbroseValley 3.56:1 (1,799 kills / 505 deaths), GrandRift 3.71:1
  (193/52), Lockdown 2.30:1 (426/185) — Lockdown has noticeably more deaths per kill,
  suggesting different combat dynamics

**Recommendation:** Investigate why GrandRift sees so few matches. If it's a matchmaking
weight issue, consider equalizing map rotation to ensure GrandRift gets representative
testing. If players are avoiding GrandRift, conduct targeted playtests to identify whether
it has flow or engagement issues. The lower sample size for GrandRift makes any balance
conclusions unreliable until more data is collected.

---

## Insight 2: Loot Hotspots Create Predictable Kill Zones on AmbroseValley

**Observation:** The kill heatmap and loot heatmap for AmbroseValley show strong spatial
correlation. The densest kill cells overlap with the densest loot cells, indicating that
players are consistently ambushed at or near loot spawns. This creates a "risk-reward trap"
where the optimal loot locations are also the most dangerous.

**Evidence:**
- AmbroseValley loot events: 9,955 across 569 cells (top cells >10× median intensity)
- AmbroseValley kills: 1,799 across 488 cells
- In match `b971c686` (15 players, AmbroseValley, Feb 10): 15 kills and 32 loot events
  occurred in overlapping UV regions u∈[0.10, 0.72], v∈[0.12, 0.90], with kills concentrated
  in the same central corridor where loot density is highest
- Lockdown shows a different pattern: 2,050 loot events across 308 cells vs 426 kills
  across 228 cells — the loot-to-kill spatial overlap is lower, suggesting Lockdown's
  loot placement is less funneling

**Recommendation:** Redistribute 20-30% of AmbroseValley's loot spawns to currently
underutilized map quadrants (low traffic density in the heatmap). This would spread combat
encounters more evenly, reduce spawn-camping viability, and increase the effective
playable map area. Monitor post-change kill distribution to confirm combat spreads
accordingly.

---

## Insight 3: Bot Spatial Coverage Is Narrower Than Human Coverage

**Observation:** In multi-player matches, bots consistently occupy a smaller fraction of
the map than human players. Bot position events cluster in tighter UV ranges, while human
players explore broader areas. This makes bot encounters geographically predictable.

**Evidence:**
- Match `fbbc5d02` (16p, 1H 15B, AmbroseValley): Total UV range u∈[0.06, 0.66],
  v∈[0.12, 0.93], but the 15 bots collectively produced 8 deaths within a narrower
  corridor while the single human traversed a wider path
- Match `ed07a212` (15p, 1H 14B, Lockdown): UV range u∈[0.14, 0.84], v∈[0.37, 0.77] —
  the v-axis spread is only 0.40 (40% of map height), showing bots cluster in the
  map's horizontal midband
- Bot-only match `41d4555d` (15 bots, 0 humans): 11 deaths and only 3 kills, with all
  activity confined to u∈[0.09, 0.66] — bots never reached the eastern 34% of the map
- Across all maps, matches with higher bot ratios show tighter UV bounding boxes for
  position events

**Recommendation:** Expand bot navigation target selection to cover the full map extent.
Current bot patrol paths appear to avoid map edges and cluster in central corridors.
Adding randomized waypoints in low-traffic quadrants (identifiable in the traffic heatmap)
would make bot behavior less exploitable and better simulate real player distribution
for practice matches.

---

*Data note: Match durations in this dataset range from ~50ms to ~800ms of recorded
telemetry per session. The 797 matches include 782 unique human sessions and 461 bot
sessions across 5 days. Storm death events (KilledByStorm) are rare in the dataset,
suggesting either infrequent storm mechanics in these match segments or that storm
events are captured in a different telemetry stream.*
