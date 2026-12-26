import { state, dom, PAUSE_CAP } from '../state.js';
import { i18n } from '../i18n/locales.js';
import { drawFrame } from '../styles/registry.js';

// Строит массив накопленного времени по точкам трека. capSeconds=null — без
// сжатия (реальное время); иначе гэпы длиннее capSeconds укорачиваются до него.
export function buildCumTimeline(points, startIdx, endIdx, capSeconds) {
  const cum = [0];
  for (let i = startIdx; i < endIdx; i++) {
    const realDt = points[i + 1].time - points[i].time;
    const dt = (capSeconds != null) ? Math.min(realDt, capSeconds) : realDt;
    cum.push(cum[cum.length - 1] + dt);
  }
  return cum;
}

export function rebuildPlaybackTimeline() {
  if (!state.trackPoints.length) { state.playbackTimeline = null; return; }
  const capSeconds = dom.includePausesInput.checked ? null : PAUSE_CAP;
  state.playbackTimeline = { cum: buildCumTimeline(state.trackPoints, 0, state.trackPoints.length - 1, capSeconds) };
}

// Пересчитывает playbackElapsed так, чтобы он соответствовал заданному индексу
// в ТЕКУЩЕЙ временной шкале — нужно после скраббинга или переключения режима пауз,
// чтобы воспроизведение продолжилось без прыжка.
export function syncPlaybackElapsedToIndex(index) {
  if (!state.playbackTimeline) rebuildPlaybackTimeline();
  if (state.playbackTimeline) state.playbackElapsed = state.playbackTimeline.cum[index] || 0;
}

// Единый механизм для обоих режимов пауз: по накопленному "прошедшему" времени
// (в реальном или сжатом домене — см. rebuildPlaybackTimeline) находит индекс
// точки и плавно интерполирует "время суток" внутри текущего сегмента.
// - includePauses=true: capSeconds=null → segLen = реальный гэп → интерполяция
//   идёт с реальной скоростью — маркер стоит, часы тикают в реальном времени.
// - includePauses=false: capSeconds=3 → segLen = 3 сек → та же интерполяция
//   "прокручивает" часы за 3 секунды вместо всего гэпа — без прыжка, но быстро.
export function resolvePlaybackState(elapsed) {
  const cum = state.playbackTimeline.cum;
  const n = cum.length;

  if (elapsed >= cum[n - 1]) {
    return { index: n - 1, wallTime: state.trackPoints[n - 1].time, finished: true };
  }

  let idx = 0;
  while (idx < n - 2 && cum[idx + 1] <= elapsed) idx++;

  const segStart = cum[idx];
  const segEnd = cum[idx + 1];
  const segLen = segEnd - segStart;
  const frac = segLen > 0 ? Math.min(1, Math.max(0, (elapsed - segStart) / segLen)) : 0;

  const realStart = state.trackPoints[idx].time;
  const realEnd = state.trackPoints[idx + 1].time;
  const wallTime = realStart + frac * (realEnd - realStart);

  return { index: idx, wallTime, finished: false };
}

export function animate(timestamp) {
  if (!state.isAnimating) return;

  if (!state.lastAnimTime) state.lastAnimTime = timestamp;
  const deltaSec = (timestamp - state.lastAnimTime) / 1000;
  state.lastAnimTime = timestamp;

  if (!state.playbackTimeline) rebuildPlaybackTimeline();

  state.playbackElapsed += deltaSec * state.playbackSpeed;

  const playState = resolvePlaybackState(state.playbackElapsed);
  state.currentIndex = playState.index;

  if (playState.finished) {
    state.isAnimating = false;
    dom.startBtn.textContent = i18n[state.currentLang].startBtn;
    drawFrame(state.currentIndex, playState.wallTime);
    return;
  }

  drawFrame(state.currentIndex, playState.wallTime);
  requestAnimationFrame(animate);
}
