/**
 * timeline.js — requestAnimationFrame playback engine.
 *
 * Matches last up to ~880 seconds. Default 50× speed finishes the longest
 * match in ~17.5 seconds of wall time.
 */
const Timeline = (() => {
  let currentTimeMs = 0;
  let durationMs = 0;
  let playing = false;
  let speed = 50;
  let lastTimestamp = null;
  let rafId = null;

  const btnPlay = document.getElementById('btn-play');
  const btnReset = document.getElementById('btn-reset');
  const scrubber = document.getElementById('scrubber');
  const timeDisplay = document.getElementById('time-display');
  const durationDisplay = document.getElementById('duration-display');
  const speedBtns = document.querySelectorAll('.speed-btn');

  function formatTime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  }

  function updateDisplays() {
    timeDisplay.textContent = formatTime(currentTimeMs);
    durationDisplay.textContent = formatTime(durationMs);
    if (durationMs > 0) {
      scrubber.value = (currentTimeMs / durationMs) * 100;
    }
  }

  function tick(timestamp) {
    if (!playing) return;

    if (lastTimestamp !== null) {
      const wallDt = timestamp - lastTimestamp;
      const matchDt = wallDt * speed;
      currentTimeMs += matchDt;

      if (currentTimeMs >= durationMs) {
        currentTimeMs = durationMs;
        playing = false;
        btnPlay.textContent = '▶';
        updateDisplays();
        MapView.renderFrame(currentTimeMs);
        return;
      }
    }

    lastTimestamp = timestamp;
    updateDisplays();
    MapView.renderFrame(currentTimeMs);
    rafId = requestAnimationFrame(tick);
  }

  function play() {
    if (currentTimeMs >= durationMs) currentTimeMs = 0;
    playing = true;
    lastTimestamp = null;
    btnPlay.textContent = '⏸';
    rafId = requestAnimationFrame(tick);
  }

  function pause() {
    playing = false;
    btnPlay.textContent = '▶';
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  }

  function reset() {
    pause();
    currentTimeMs = 0;
    updateDisplays();
    MapView.renderFrame(0);
  }

  function setMatch(matchData) {
    pause();
    durationMs = matchData.duration || 0;
    currentTimeMs = 0;
    updateDisplays();
    MapView.renderFrame(0);
  }

  // Event listeners
  btnPlay.addEventListener('click', () => { if (playing) pause(); else play(); });
  btnReset.addEventListener('click', reset);

  scrubber.addEventListener('input', () => {
    const wasPlaying = playing;
    pause();
    currentTimeMs = (parseFloat(scrubber.value) / 100) * durationMs;
    updateDisplays();
    MapView.renderFrame(currentTimeMs);
    if (wasPlaying) play();
  });

  speedBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      speed = parseFloat(btn.dataset.speed);
      speedBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  return { setMatch, play, pause, reset };
})();
