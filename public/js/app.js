/**
 * app.js — Init, wires all modules together.
 * Manages mode (journey/heatmap), display checkboxes, loading state.
 */
(async () => {
  const loadingOverlay = document.getElementById('loading-overlay');
  const placeholder = document.getElementById('map-placeholder');
  const statsContent = document.getElementById('stats-content');
  const journeyControls = document.getElementById('journey-controls');
  const heatmapControls = document.getElementById('heatmap-controls');

  let currentMode = 'journey';
  let currentMatchData = null;
  let currentMapName = null;

  function showLoading() { loadingOverlay.classList.remove('hidden'); }
  function hideLoading() { loadingOverlay.classList.add('hidden'); }

  // ===== MODE TOGGLE =====
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (mode === currentMode) return;
      currentMode = mode;

      document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      if (mode === 'journey') {
        journeyControls.classList.remove('hidden');
        heatmapControls.classList.add('hidden');
        Heatmap.hide();
        MapView.setJourneyLayersVisible(true);
      } else {
        journeyControls.classList.add('hidden');
        heatmapControls.classList.remove('hidden');
        MapView.setJourneyLayersVisible(false);
        if (currentMapName) Heatmap.show(currentMapName);
      }
    });
  });

  // ===== DISPLAY CHECKBOXES =====
  function bindCheckbox(id, type) {
    const el = document.getElementById(id);
    el.addEventListener('change', () => {
      MapView.setLayerVisibility(type, el.checked);
    });
  }
  bindCheckbox('show-paths', 'paths');
  bindCheckbox('show-dots', 'dots');
  bindCheckbox('show-kills', 'kills');
  bindCheckbox('show-deaths', 'deaths');
  bindCheckbox('show-loot', 'loot');
  bindCheckbox('show-storm', 'storm');

  // ===== MAP CHANGED =====
  async function onMapChanged(mapName, mapMeta) {
    currentMapName = mapName;
    showLoading();
    try {
      MapView.loadMap(mapName, mapMeta);
      placeholder.classList.add('hidden');
      clearStats();

      if (currentMode === 'heatmap') {
        await Heatmap.show(mapName);
      }
    } finally {
      hideLoading();
    }
  }

  // ===== MATCH SELECTED =====
  async function onMatchSelected(matchId) {
    showLoading();
    try {
      const matchData = await DataLoader.loadMatch(matchId);
      currentMatchData = matchData;

      // Ensure map is loaded for this match
      if (matchData.mapName !== currentMapName) {
        // Shouldn't happen if filter is working, but handle gracefully
        console.warn('Match map differs from active map');
      }

      MapView.loadMatch(matchData);
      Timeline.setMatch(matchData);
      updateStats(matchData);
      placeholder.classList.add('hidden');

      if (currentMode === 'heatmap') {
        MapView.setJourneyLayersVisible(false);
        if (matchData.mapName) await Heatmap.show(matchData.mapName);
      }
    } catch (err) {
      console.error('Failed to load match:', err);
      alert('Failed to load match data. Check console for details.');
    } finally {
      hideLoading();
    }
  }

  function updateStats(matchData) {
    const dur = formatDuration(matchData.duration);
    const humans = matchData.players.filter(p => !p.isBot).length;
    const bots = matchData.players.filter(p => p.isBot).length;
    const kills = matchData.events.filter(e => e.type === 'kill').length;
    const deaths = matchData.events.filter(e => e.type === 'death').length;
    const loots = matchData.events.filter(e => e.type === 'loot').length;
    const storms = matchData.events.filter(e => e.type === 'storm').length;

    statsContent.innerHTML = `
      <div class="stat-row"><span class="stat-label">Map</span><span class="stat-value">${matchData.mapName}</span></div>
      <div class="stat-row"><span class="stat-label">Duration</span><span class="stat-value">${dur}</span></div>
      <div class="stat-row"><span class="stat-label">Humans</span><span class="stat-value">${humans}</span></div>
      <div class="stat-row"><span class="stat-label">Bots</span><span class="stat-value">${bots}</span></div>
      <div class="stat-row"><span class="stat-label">Kills</span><span class="stat-value">${kills}</span></div>
      <div class="stat-row"><span class="stat-label">Deaths</span><span class="stat-value">${deaths}</span></div>
      <div class="stat-row"><span class="stat-label">Loot events</span><span class="stat-value">${loots}</span></div>
      <div class="stat-row"><span class="stat-label">Storm deaths</span><span class="stat-value">${storms}</span></div>
      <div class="stat-row"><span class="stat-label">Match ID</span><span class="stat-value" title="${matchData.matchId}">${matchData.matchId.substring(0, 8)}…</span></div>
    `;
  }

  function clearStats() {
    statsContent.innerHTML = '<p class="muted">Select a match to view stats.</p>';
  }

  function formatDuration(ms) {
    if (!ms) return '?';
    if (ms < 60000) return (ms / 1000).toFixed(1) + 's';
    const sec = Math.floor(ms / 1000);
    return `${Math.floor(sec / 60)}m${(sec % 60).toString().padStart(2, '0')}s`;
  }

  // ===== INIT =====
  showLoading();
  try {
    await Filters.init({ onMatchSelected, onMapChanged });
    MapView.initMap();
  } catch (err) {
    console.error('Init failed:', err);
    alert('Failed to initialize. Make sure the pipeline has been run and data/ files exist.');
  } finally {
    hideLoading();
  }
})();
