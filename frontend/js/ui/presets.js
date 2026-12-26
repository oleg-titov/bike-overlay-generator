import { state, dom } from '../state.js';
import {
  STYLES,
  captureActiveStyleState,
  restoreStyleState,
  widgetsFromSaved,
  updateStyleUI,
  drawFrame
} from '../styles/registry.js';
import { projectToMapArea } from '../parsers/trackProcessor.js';
import { renderMetricsOrderList } from './settingsPanel.js';
import { setLanguage } from '../i18n/index.js';
import { rebuildPlaybackTimeline, syncPlaybackElapsedToIndex } from '../playback/timeline.js';

// Общие настройки (не зависят от стиля): зоны пульса и учёт пауз — это параметры
// спортсмена/экспорта, а не оформления, поэтому лежат вне состояния стилей.
export function collectSharedSettings() {
  return {
    hrZonesEnabled: dom.hrZonesEnabledInput.checked,
    maxHr: dom.maxHrInput.value,
    z1Max: dom.z1MaxInput.value, z2Max: dom.z2MaxInput.value, z3Max: dom.z3MaxInput.value, z4Max: dom.z4MaxInput.value,
    includePauses: dom.includePausesInput.checked
  };
}

export function applySharedSettings(s) {
  if (!s) return;
  dom.hrZonesEnabledInput.checked = !!s.hrZonesEnabled;
  dom.hrZonesBlock.style.display = dom.hrZonesEnabledInput.checked ? 'block' : 'none';
  if (s.maxHr != null) dom.maxHrInput.value = s.maxHr;
  if (s.z1Max != null) dom.z1MaxInput.value = s.z1Max;
  if (s.z2Max != null) dom.z2MaxInput.value = s.z2Max;
  if (s.z3Max != null) dom.z3MaxInput.value = s.z3Max;
  if (s.z4Max != null) dom.z4MaxInput.value = s.z4Max;
  if (dom.z5Label && dom.z4MaxInput) dom.z5Label.textContent = `${dom.z4MaxInput.value}+`;
  dom.includePausesInput.checked = !!s.includePauses;
}

export function refreshAfterSettingsChange() {
  projectToMapArea();
  renderMetricsOrderList();
  setLanguage(dom.langSelect.value);
  if (state.trackPoints.length > 0) {
    rebuildPlaybackTimeline();
    syncPlaybackElapsedToIndex(state.currentIndex);
    drawFrame(state.currentIndex);
  }
}

export function switchStyle(id) {
  if (!STYLES[id] || id === state.activeStyleId) return;
  captureActiveStyleState();
  state.activeStyleId = id;
  restoreStyleState(id);
  updateStyleUI();
  refreshAfterSettingsChange();
}

// Пресет версии 2: настройки и позиции каждого стиля + активный стиль.
export function collectPreset() {
  captureActiveStyleState();
  const styles = {};
  Object.keys(STYLES).forEach(id => { if (state.styleStates[id]) styles[id] = state.styleStates[id]; });
  return { version: 2, lang: state.currentLang, activeStyle: state.activeStyleId, shared: collectSharedSettings(), styles };
}

export function applyPreset(preset) {
  if (!preset) return;
  if (preset.lang) dom.langSelect.value = preset.lang;

  let states, target;
  if (preset.version >= 2 && preset.styles) {
    states = preset.styles;
    target = STYLES[preset.activeStyle] ? preset.activeStyle : 'default';
  } else {
    // Пресеты версии 1 (до появления стилей) — это настройки стиля Default
    states = { default: { settings: preset, widgets: {
      map: preset.mapOffset, metrics: preset.metricsOffset,
      elevation: preset.elevationOffset, speedPower: preset.speedPowerOffset
    } } };
    target = 'default';
  }

  // Общие настройки: в v2 лежат в preset.shared, в v1 — прямо в корне пресета
  applySharedSettings(preset.version >= 2 && preset.styles ? preset.shared : preset);

  // Применение пресета заменяет состояние всех стилей целиком
  Object.keys(state.styleStates).forEach(id => delete state.styleStates[id]);
  Object.keys(STYLES).forEach(id => { if (states[id] && id !== target) state.styleStates[id] = states[id]; });

  state.activeStyleId = target;
  STYLES[target].applySettings(states[target] ? states[target].settings : (STYLES[target].defaults || {}));
  state.widgetState = widgetsFromSaved(target, states[target] ? states[target].widgets : null);

  updateStyleUI();
  refreshAfterSettingsChange();
}

export function initPresets() {
  dom.styleSelect.addEventListener('change', () => switchStyle(dom.styleSelect.value));

  dom.savePresetBtn.addEventListener('click', () => {
    const preset = collectPreset();
    const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    const objectUrl = URL.createObjectURL(blob);
    a.href = objectUrl;
    a.download = 'telemetry-preset.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
  });

  dom.presetFileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const preset = JSON.parse(text);
      applyPreset(preset);
    } catch (err) {
      console.error(err);
      dom.statusText.textContent = 'Error: ' + (err.message || err);
    }
    dom.presetFileInput.value = '';
  });
}
