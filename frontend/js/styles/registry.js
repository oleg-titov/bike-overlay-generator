import { state, dom } from '../state.js';
import { formatTime } from './drawUtils.js';

// ===== Стили и реестр блоков =====
// Стиль — именованный пакет: список блоков (порядок = приоритет хит-теста при
// перетаскивании), функция отрисовки и функции сохранения/применения СВОИХ настроек.
// Состояние неактивных стилей лежит в styleStates, поэтому при переключении
// туда-обратно настройки не теряются, а между стилями ничего не "протекает".
export const STYLES = {};

export function registerStyle(styleDef) {
  STYLES[styleDef.id] = styleDef;
}

// У каждого блока активного стиля: offset — результат перетаскивания,
// box — последний нарисованный прямоугольник (для хит-теста при драге).
export function makeWidgetState(ids, layout) {
  const s = {};
  ids.forEach(id => {
    s[id] = { offset: { x: 0, y: 0 }, box: null };
    if (layout && layout[id]) s[id].size = { w: layout[id].w, h: layout[id].h }; // размер в единицах дизайна
  });
  return s;
}

export function drawFrame(index, overrideWallTime) {
  dom.ctx.clearRect(0, 0, dom.canvas.width, dom.canvas.height);

  if (!state.trackPoints.length) return;

  const p = state.trackPoints[index];
  const totalDist = state.trackPoints[state.trackPoints.length - 1].distance;

  // overrideWallTime задаётся только из animate() (живое воспроизведение) —
  // для скраббинга, экспорта и первичной отрисовки используется реальное
  // время самой точки, как и раньше.
  const wallTime = (overrideWallTime != null) ? overrideWallTime : p.time;

  dom.scrubber.value = index;
  const totalElapsedSinceStart = wallTime - state.trackPoints[0].time;
  let movingTime = p.movingTime || 0;
  if (overrideWallTime != null && index < state.trackPoints.length - 1) {
    const next = state.trackPoints[index + 1];
    const realDt = next.time - p.time;
    const nextMoving = next.movingTime != null ? next.movingTime : movingTime;
    if (realDt > 0 && nextMoving > movingTime) {
      const frac = Math.min(1, Math.max(0, (wallTime - p.time) / realDt));
      movingTime += frac * (nextMoving - movingTime);
    }
  }
  const subdecimals = parseInt(dom.timerSubsecondsSelect.value);
  dom.currentTimeEl.textContent = formatTime(totalElapsedSinceStart, subdecimals);

  const resScale = dom.canvas.height / 720;
  const padding = 30 * resScale;

  STYLES[state.activeStyleId].draw({ index, p, totalDist, wallTime, totalElapsedSinceStart, movingTime, subdecimals, resScale, padding });
}

export function pointInBox(pt, box) {
  return !!box && pt.x >= box.x && pt.x <= box.x + box.width && pt.y >= box.y && pt.y <= box.y + box.height;
}

// Какой блок активного стиля лежит под точкой (порядок в STYLES[..].widgets = приоритет)
export function hitWidget(pt) {
  for (const id of STYLES[state.activeStyleId].widgets) {
    if (pointInBox(pt, state.widgetState[id].box)) return id;
  }
  return null;
}

export function resetAllWidgetOffsets() {
  Object.values(state.widgetState).forEach(w => { w.offset = { x: 0, y: 0 }; });
  Object.values(state.styleStates).forEach(st => {
    if (st.widgets) {
      Object.keys(st.widgets).forEach(id => {
        st.widgets[id] = { ...st.widgets[id], x: 0, y: 0 };
      });
    }
  });
}

export function serializeWidgets(ws) {
  const o = {};
  Object.keys(ws).forEach(id => {
    o[id] = { x: ws[id].offset.x, y: ws[id].offset.y };
    if (ws[id].size) { o[id].w = ws[id].size.w; o[id].h = ws[id].size.h; }
  });
  return o;
}

export function widgetsFromSaved(styleId, saved) {
  const s = makeWidgetState(STYLES[styleId].widgets, STYLES[styleId].layout);
  if (saved) {
    Object.keys(s).forEach(id => {
      if (!saved[id]) return;
      s[id].offset = { x: saved[id].x || 0, y: saved[id].y || 0 };
      if (s[id].size && saved[id].w > 0 && saved[id].h > 0) s[id].size = { w: saved[id].w, h: saved[id].h };
    });
  }
  return s;
}

// Запоминает текущие настройки и позиции блоков активного стиля
export function captureActiveStyleState() {
  state.styleStates[state.activeStyleId] = {
    settings: STYLES[state.activeStyleId].collectSettings(),
    widgets: serializeWidgets(state.widgetState)
  };
}

// Поднимает сохранённое состояние стиля (или его настройки по умолчанию)
export function restoreStyleState(id) {
  const st = state.styleStates[id];
  STYLES[id].applySettings(st ? st.settings : (STYLES[id].defaults || {}));
  state.widgetState = widgetsFromSaved(id, st ? st.widgets : null);
}

// Показывает только секции настроек активного стиля; переключатель стилей
// виден, только если в реестре больше одного стиля.
export function updateStyleUI() {
  document.querySelectorAll('[data-style]').forEach(el => {
    el.style.display = (el.dataset.style === state.activeStyleId || el.dataset.style === '*') ? '' : 'none';
  });
  document.querySelectorAll('.settings-column').forEach(col => {
    const secs = [...col.querySelectorAll(':scope > [data-style]')];
    col.style.display = (secs.length === 0 || secs.some(sec => sec.style.display !== 'none')) ? '' : 'none';
  });
  dom.styleSwitcher.style.display = Object.keys(STYLES).length > 1 ? '' : 'none';
  dom.styleSelect.value = state.activeStyleId;
}

export function initStyleSwitcher() {
  dom.styleSelect.innerHTML = '';
  Object.values(STYLES).forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.label;
    dom.styleSelect.appendChild(opt);
  });
  dom.styleSelect.value = state.activeStyleId;
}
