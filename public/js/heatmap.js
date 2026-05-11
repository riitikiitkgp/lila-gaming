/**
 * heatmap.js — Toggle heatmap mode, load grid data, render L.heatLayer.
 */
const Heatmap = (() => {
  let activeType = 'traffic';
  let activeMapName = null;

  const hmBtns = document.querySelectorAll('.hm-btn');

  async function show(mapName) {
    activeMapName = mapName;
    await renderHeatmap();
  }

  function hide() {
    MapView.hideHeatLayer();
  }

  async function renderHeatmap() {
    if (!activeMapName) return;

    try {
      const data = await DataLoader.loadHeatmap(activeMapName, activeType);
      if (!data || !data.points || data.points.length === 0) {
        MapView.hideHeatLayer();
        return;
      }
      MapView.showHeatLayer(data.points, null);
    } catch (err) {
      console.warn('Heatmap load error:', err);
      MapView.hideHeatLayer();
    }
  }

  hmBtns.forEach(btn => {
    btn.addEventListener('click', async () => {
      hmBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeType = btn.dataset.type;
      await renderHeatmap();
    });
  });

  return { show, hide, renderHeatmap };
})();
