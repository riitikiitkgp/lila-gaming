/**
 * mapView.js — Leaflet CRS.Simple map with minimap image overlay.
 * Handles coordinate transforms, player rendering, and event markers.
 */
const MapView = (() => {
  const IMG_SIZE = 1024;

  let map = null;
  let imageOverlay = null;
  let currentMapMeta = null;
  let currentMatchData = null;

  // Layers
  const pathLayers = new Map();    // pid → L.Polyline
  const dotLayers = new Map();     // pid → L.CircleMarker
  const eventMarkers = [];         // L.Marker[]
  let heatLayer = null;

  // Player color palette (16 HSL hues for humans)
  const HUMAN_COLORS = [
    '#4fc3f7', '#81c784', '#ff8a65', '#ba68c8',
    '#4dd0e1', '#aed581', '#ffd54f', '#f06292',
    '#4db6ac', '#7986cb', '#ffb74d', '#a1887f',
    '#90a4ae', '#e57373', '#dce775', '#4fc3f7',
  ];
  const BOT_COLOR = '#78909c';

  // Player color assignment
  const playerColorMap = new Map();
  let colorIndex = 0;

  function getPlayerColor(player) {
    if (player.isBot) return BOT_COLOR;
    if (!playerColorMap.has(player.id)) {
      playerColorMap.set(player.id, HUMAN_COLORS[colorIndex % HUMAN_COLORS.length]);
      colorIndex++;
    }
    return playerColorMap.get(player.id);
  }

  /**
   * Convert UV coordinates to Leaflet LatLng.
   * UV comes from pipeline: u = (x - originX) / scale, v = (z - originZ) / scale
   *
   * README pixel formula: pixel_x = u * 1024, pixel_y = (1-v) * 1024
   * Leaflet CRS.Simple with bounds [[0,0],[1024,1024]]:
   *   lat = 1024 - pixel_y = 1024 - (1-v)*1024 = v * 1024
   *   lng = pixel_x = u * 1024
   */
  function uvToLatLng(u, v) {
    const lat = v * IMG_SIZE;
    const lng = u * IMG_SIZE;
    return L.latLng(lat, lng);
  }

  function initMap() {
    if (map) return;

    map = L.map('map', {
      crs: L.CRS.Simple,
      minZoom: -2,
      maxZoom: 4,
      zoomSnap: 0.25,
      attributionControl: false,
      zoomControl: true,
    });

    // Debug: click to log UV coordinates
    map.on('click', (e) => {
      const u = e.latlng.lng / IMG_SIZE;
      const v = e.latlng.lat / IMG_SIZE;
      if (currentMapMeta) {
        const worldX = currentMapMeta.originX + u * currentMapMeta.scale;
        const worldZ = currentMapMeta.originZ + v * currentMapMeta.scale;
        console.log(`[MapClick] u=${u.toFixed(3)} v=${v.toFixed(3)} worldX=${worldX.toFixed(1)} worldZ=${worldZ.toFixed(1)}`);
      }
    });
  }

  function loadMap(mapName, mapMeta) {
    initMap();
    currentMapMeta = mapMeta;
    colorIndex = 0;
    playerColorMap.clear();

    // Remove old image overlay
    if (imageOverlay) {
      map.removeLayer(imageOverlay);
      imageOverlay = null;
    }

    const bounds = [[0, 0], [IMG_SIZE, IMG_SIZE]];

    imageOverlay = L.imageOverlay(`minimaps/${mapMeta.minimapFile}`, bounds, {
      opacity: 1,
      interactive: false,
    }).addTo(map);

    map.setMaxBounds([[-IMG_SIZE * 0.2, -IMG_SIZE * 0.2], [IMG_SIZE * 1.2, IMG_SIZE * 1.2]]);
    map.fitBounds(bounds, { padding: [10, 10] });

    clearAllLayers();
  }

  function clearAllLayers() {
    pathLayers.forEach(l => map.removeLayer(l));
    pathLayers.clear();
    dotLayers.forEach(l => map.removeLayer(l));
    dotLayers.clear();
    eventMarkers.forEach(m => map.removeLayer(m));
    eventMarkers.length = 0;
    if (heatLayer) {
      map.removeLayer(heatLayer);
      heatLayer = null;
    }
  }

  function loadMatch(matchData) {
    currentMatchData = matchData;
    clearAllLayers();

    // Pre-build per-player position arrays and non-position events
    const playerPositions = new Map();  // pid → [{t, ll}]
    const nonPositionEvents = [];

    for (const evt of matchData.events) {
      const ll = uvToLatLng(evt.u, evt.v);

      if (evt.type === 'position') {
        if (!playerPositions.has(evt.pid)) playerPositions.set(evt.pid, []);
        playerPositions.get(evt.pid).push({ t: evt.t, ll });
      } else {
        nonPositionEvents.push({ ...evt, ll });
      }
    }

    // Store for timeline access
    matchData._playerPositions = playerPositions;
    matchData._nonPositionEvents = nonPositionEvents;

    // Create path and dot layer per player
    for (const player of matchData.players) {
      const color = getPlayerColor(player);
      const positions = playerPositions.get(player.id) || [];
      if (positions.length === 0) continue;

      // Path polyline
      const path = L.polyline(
        positions.map(p => p.ll),
        {
          color,
          weight: player.isBot ? 1.5 : 2,
          opacity: player.isBot ? 0.4 : 0.7,
          dashArray: player.isBot ? '4 4' : null,
        }
      ).addTo(map);
      pathLayers.set(player.id, path);

      // Current position dot (starts at first position)
      const dot = L.circleMarker(positions[0].ll, {
        radius: player.isBot ? 5 : 7,
        color: player.isBot ? BOT_COLOR : color,
        weight: player.isBot ? 2 : 0,
        fillColor: player.isBot ? 'transparent' : color,
        fillOpacity: player.isBot ? 0 : 0.9,
        className: 'player-dot',
      }).addTo(map);

      dot.bindTooltip(
        `<b>${player.isBot ? '🤖 Bot' : '👤 Human'}</b><br/>${player.id.substring(0, 8)}…`,
        { permanent: false, className: 'lila-tooltip' }
      );

      dotLayers.set(player.id, dot);
    }

    // Create event markers (kills, deaths, loot, storm) — static, always visible
    for (const evt of nonPositionEvents) {
      const marker = createEventMarker(evt);
      if (marker) {
        marker.addTo(map);
        eventMarkers.push(marker);
      }
    }
  }

  function createEventMarker(evt) {
    const icon = getEventIcon(evt.type);
    if (!icon) return null;

    const marker = L.marker(evt.ll, { icon, zIndexOffset: 100 })
      .bindTooltip(`${iconLabel(evt.type)} at t=${(evt.t / 1000).toFixed(2)}s`, {
        permanent: false,
        className: 'lila-tooltip',
      });
    marker._lilaEvtType = evt.type;
    return marker;
  }

  function getEventIcon(type) {
    const iconMap = {
      kill:  { html: '✕', cls: 'marker-kill' },
      death: { html: '☠', cls: 'marker-death' },
      loot:  { html: '◆', cls: 'marker-loot' },
      storm: { html: '⚡', cls: 'marker-storm' },
    };
    const def = iconMap[type];
    if (!def) return null;
    return L.divIcon({
      html: `<span class="${def.cls}">${def.html}</span>`,
      className: '',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
  }

  function iconLabel(type) {
    return { kill: 'Kill', death: 'Death', loot: 'Loot', storm: 'Storm Death' }[type] || type;
  }

  /**
   * renderFrame — called by timeline each animation frame.
   * Updates player dot positions to current time.
   */
  function renderFrame(currentTimeMs) {
    if (!currentMatchData) return;
    const { _playerPositions, players } = currentMatchData;

    for (const player of players) {
      const positions = _playerPositions.get(player.id);
      if (!positions || positions.length === 0) continue;

      const dot = dotLayers.get(player.id);
      if (!dot) continue;

      // Binary search for the position at or before currentTimeMs
      const ll = interpolatePosition(positions, currentTimeMs);
      if (ll) dot.setLatLng(ll);
    }
  }

  function interpolatePosition(positions, t) {
    if (positions.length === 0) return null;
    if (t <= positions[0].t) return positions[0].ll;
    if (t >= positions[positions.length - 1].t) return positions[positions.length - 1].ll;

    // Binary search
    let lo = 0, hi = positions.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (positions[mid].t <= t) lo = mid;
      else hi = mid;
    }

    // Interpolate between lo and hi
    const p0 = positions[lo];
    const p1 = positions[hi];
    const frac = (t - p0.t) / (p1.t - p0.t);
    return L.latLng(
      p0.ll.lat + (p1.ll.lat - p0.ll.lat) * frac,
      p0.ll.lng + (p1.ll.lng - p0.ll.lng) * frac,
    );
  }

  function setLayerVisibility(type, visible) {
    if (!map) return;
    if (type === 'paths') {
      pathLayers.forEach(l => visible ? l.addTo(map) : map.removeLayer(l));
    } else if (type === 'dots') {
      dotLayers.forEach(l => visible ? l.addTo(map) : map.removeLayer(l));
    } else {
      // Filter event markers by type
      const typeMap = { kills: 'kill', deaths: 'death', loot: 'loot', storm: 'storm' };
      const evtType = typeMap[type];
      if (!evtType) return;
      eventMarkers.forEach(m => {
        if (m._lilaEvtType === evtType) {
          visible ? m.addTo(map) : map.removeLayer(m);
        }
      });
    }
  }

  function showHeatLayer(points, mapMeta) {
    if (heatLayer) {
      map.removeLayer(heatLayer);
      heatLayer = null;
    }

    // Convert grid [bu, bv, intensity] to Leaflet [lat, lng, intensity]
    const GRID = 64;
    const latLngPoints = points.map(([bu, bv, intensity]) => {
      const u = (bu + 0.5) / GRID;
      const v = (bv + 0.5) / GRID;
      const ll = uvToLatLng(u, v);
      return [ll.lat, ll.lng, intensity];
    });

    heatLayer = L.heatLayer(latLngPoints, {
      radius: 25,
      blur: 20,
      maxZoom: 4,
      max: 1.0,
      gradient: { 0.2: 'blue', 0.5: 'lime', 0.8: 'yellow', 1.0: 'red' },
    }).addTo(map);
  }

  function hideHeatLayer() {
    if (heatLayer) {
      map.removeLayer(heatLayer);
      heatLayer = null;
    }
  }

  /**
   * Show or hide all journey layers (paths, dots, event markers).
   * Called when switching between Journey and Heatmap modes.
   */
  function setJourneyLayersVisible(visible) {
    if (!map) return;
    pathLayers.forEach(l => visible ? l.addTo(map) : map.removeLayer(l));
    dotLayers.forEach(l => visible ? l.addTo(map) : map.removeLayer(l));
    eventMarkers.forEach(m => visible ? m.addTo(map) : map.removeLayer(m));
  }

  function getMap() { return map; }
  function getCurrentMatch() { return currentMatchData; }

  return {
    initMap,
    loadMap,
    loadMatch,
    renderFrame,
    setLayerVisibility,
    setJourneyLayersVisible,
    showHeatLayer,
    hideHeatLayer,
    getMap,
    getCurrentMatch,
  };
})();
