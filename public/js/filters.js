/**
 * filters.js — Populate and manage map tabs, date filter, match dropdown.
 */
const Filters = (() => {
  let manifest = null;
  let allMatches = [];
  let activeMap = null;
  let activeDate = null;
  let onMatchSelected = null;
  let onMapChanged = null;

  const mapTabsEl = document.getElementById('map-tabs');
  const dateFilterEl = document.getElementById('date-filter');
  const matchSelectEl = document.getElementById('match-select');

  async function init(callbacks) {
    onMatchSelected = callbacks.onMatchSelected;
    onMapChanged = callbacks.onMapChanged;

    [manifest, allMatches] = await Promise.all([
      DataLoader.loadManifest(),
      DataLoader.loadMatches(),
    ]);

    buildMapTabs();
    buildDateFilter();

    // Select first map automatically
    const firstMap = Object.keys(manifest.maps)[0];
    if (firstMap) selectMap(firstMap);
  }

  function buildMapTabs() {
    mapTabsEl.innerHTML = '';
    for (const mapName of Object.keys(manifest.maps)) {
      const btn = document.createElement('button');
      btn.className = 'map-tab';
      btn.textContent = mapName;
      btn.dataset.map = mapName;
      btn.addEventListener('click', () => selectMap(mapName));
      mapTabsEl.appendChild(btn);
    }
  }

  function buildDateFilter() {
    const dates = [...new Set(allMatches.map(m => m.date))].sort();
    dateFilterEl.innerHTML = '';

    const allBtn = document.createElement('button');
    allBtn.className = 'date-btn active';
    allBtn.textContent = 'All';
    allBtn.dataset.date = '';
    allBtn.addEventListener('click', () => selectDate(''));
    dateFilterEl.appendChild(allBtn);

    for (const date of dates) {
      const btn = document.createElement('button');
      btn.className = 'date-btn';
      btn.textContent = formatDate(date);
      btn.dataset.date = date;
      btn.addEventListener('click', () => selectDate(date));
      dateFilterEl.appendChild(btn);
    }
  }

  function formatDate(dateStr) {
    if (!dateStr) return 'All';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function selectMap(mapName) {
    activeMap = mapName;

    // Update tab active state
    document.querySelectorAll('.map-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.map === mapName);
    });

    updateMatchDropdown();

    if (onMapChanged) onMapChanged(mapName, manifest.maps[mapName]);
  }

  function selectDate(date) {
    activeDate = date || null;

    document.querySelectorAll('.date-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.date === (date || ''));
    });

    updateMatchDropdown();
  }

  function updateMatchDropdown() {
    let filtered = allMatches;

    if (activeMap) {
      filtered = filtered.filter(m => m.mapName === activeMap);
    }
    if (activeDate) {
      filtered = filtered.filter(m => m.date === activeDate);
    }

    matchSelectEl.innerHTML = '<option value="">Select a match…</option>';

    for (const match of filtered) {
      const opt = document.createElement('option');
      opt.value = match.id;
      const dur = formatDuration(match.duration);
      const humans = match.humanCount;
      const bots = match.botCount;
      opt.textContent = `${match.id.substring(0, 8)}… | ${humans}H ${bots}B | ${dur}`;
      matchSelectEl.appendChild(opt);
    }
  }

  function formatDuration(ms) {
    if (!ms) return '?';
    if (ms < 60000) return (ms / 1000).toFixed(1) + 's';
    const sec = Math.floor(ms / 1000);
    return `${Math.floor(sec / 60)}m${(sec % 60).toString().padStart(2, '0')}s`;
  }

  matchSelectEl.addEventListener('change', async () => {
    const matchId = matchSelectEl.value;
    if (!matchId || !onMatchSelected) return;
    onMatchSelected(matchId);
  });

  function getActiveMapMeta() {
    return activeMap ? manifest.maps[activeMap] : null;
  }

  function getActiveMapName() {
    return activeMap;
  }

  return { init, getActiveMapMeta, getActiveMapName };
})();
