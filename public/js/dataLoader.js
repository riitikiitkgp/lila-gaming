/**
 * dataLoader.js — fetch() with in-memory cache for match and heatmap data.
 */
const DataLoader = (() => {
  const cache = new Map();

  async function fetchJSON(url) {
    if (cache.has(url)) return cache.get(url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
    const data = await res.json();
    cache.set(url, data);
    return data;
  }

  async function loadManifest() {
    return fetchJSON('data/manifest.json');
  }

  async function loadMatches() {
    return fetchJSON('data/matches.json');
  }

  async function loadMatch(matchId) {
    const matches = await loadMatches();
    const meta = matches.find(m => m.id === matchId);
    const filename = `${meta.mapName}_${meta.date}.json`;
    const mapData = await fetchJSON(`data/matches/${filename}`);
    return mapData[matchId];
  }

  async function loadHeatmap(mapName, type) {
    return fetchJSON(`data/heatmaps/${mapName}_${type}.json`);
  }

  return { loadManifest, loadMatches, loadMatch, loadHeatmap };
})();
