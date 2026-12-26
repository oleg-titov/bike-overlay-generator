import { state, dom } from './state.js';
import { i18n } from './i18n/locales.js';
import { detectBrowserLanguage, setLanguage } from './i18n/index.js';
import { parseGPX } from './parsers/gpxParser.js';
import { parseFIT } from './parsers/fitParser.js';
import { projectToMapArea } from './parsers/trackProcessor.js';
import {
  rebuildPlaybackTimeline,
  syncPlaybackElapsedToIndex,
  animate
} from './playback/timeline.js';
import {
  STYLES,
  makeWidgetState,
  drawFrame,
  resetAllWidgetOffsets,
  updateStyleUI,
  initStyleSwitcher
} from './styles/registry.js';
import { formatTime } from './styles/drawUtils.js';
import { registerDefaultStyle } from './styles/defaultStyle.js';
import { registerGarmin1050Style } from './styles/garmin1050Style.js';
import { initSettingsPanel } from './ui/settingsPanel.js';
import { initPresets } from './ui/presets.js';
import { initCanvasControls } from './interaction/canvasControls.js';
import { initExporter } from './export/exporter.js';
import { initExportPanel } from './ui/exportPanel.js';

function updateResolution(w, h) {
  dom.canvas.width = w;
  dom.canvas.height = h;

  projectToMapArea();
  if (state.trackPoints.length > 0) {
    drawFrame(state.currentIndex);
  }
}

async function loadFile(file) {
  if (!file) return;
  const dict = i18n[state.currentLang];
  dom.statusText.textContent = dict.statusReading + file.name + '...';

  try {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.gpx') && !lowerName.endsWith('.fit')) {
      dom.statusText.textContent = dict.statusError;
      return;
    }

    if (lowerName.endsWith('.gpx')) {
      const text = await file.text();
      parseGPX(text);
    } else {
      const buffer = await file.arrayBuffer();
      await parseFIT(buffer);
    }

    resetAllWidgetOffsets();

    if (state.trackPoints.length > 0) {
      // Подставляем макс. скорость/мощность из файла в настройки блока
      // "Скорость и мощность" (ручной ввод цикла с reduce — без spread на
      // Math.max, чтобы не упереться в лимит аргументов на длинных треках).
      let maxSpeedInFile = 0, maxPowerInFile = 0;
      for (const pt of state.trackPoints) {
        if (pt.speed > maxSpeedInFile) maxSpeedInFile = pt.speed;
        const pw = pt.power || 0;
        if (pw > maxPowerInFile) maxPowerInFile = pw;
      }
      dom.spSpeedMaxInput.value = Math.max(1, Math.ceil(maxSpeedInFile));
      dom.spPowerMaxInput.value = Math.max(1, Math.ceil(maxPowerInFile));

      state.currentIndex = 0;
      dom.scrubber.max = state.trackPoints.length - 1;
      dom.scrubber.disabled = false;
      dom.trimStartRange.disabled = false; dom.trimStartNum.disabled = false;
      dom.trimEndRange.disabled = false; dom.trimEndNum.disabled = false;

      const totalDuration = state.trackPoints[state.trackPoints.length - 1].time - state.trackPoints[0].time;
      dom.totalTimeEl.textContent = formatTime(totalDuration, 0);

      state.playbackElapsed = 0;
      rebuildPlaybackTimeline();

      drawFrame(0);
      dom.startBtn.disabled = false;
      dom.exportPngBtn.disabled = false;
      dom.statusText.textContent = dict.statusLoaded + state.trackPoints.length;
    } else {
      dom.statusText.textContent = dict.statusError;
    }
  } catch (err) {
    console.error(err);
    dom.statusText.textContent = 'Error: ' + (err.message || err);
  }
}

// Регистрация стилей и первичное состояние виджетов
registerDefaultStyle();
state.widgetState = makeWidgetState(STYLES.default.widgets);
registerGarmin1050Style();

// Инициализация подсистем UI, интеракций и экспорта
initSettingsPanel();
initCanvasControls(loadFile);
initExportPanel();
initExporter();
initPresets();

dom.langSelect.addEventListener('change', (e) => setLanguage(e.target.value));

// Переключение режима пауз меняет сам "домен" накопленного времени
// (реальный ⇄ сжатый) — пересобираем шкалу и синхронизируем playbackElapsed
// с текущим индексом, чтобы воспроизведение не прыгнуло вперёд/назад.
dom.includePausesInput.addEventListener('change', () => {
  rebuildPlaybackTimeline();
  syncPlaybackElapsedToIndex(state.currentIndex);
  if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
});

dom.resPreset.addEventListener('change', (e) => {
  if (e.target.value === 'custom') return;
  const [w, h] = e.target.value.split('x').map(Number);
  dom.resWidth.value = w;
  dom.resHeight.value = h;
  updateResolution(w, h);
});

dom.resWidth.addEventListener('change', () => {
  dom.resPreset.value = 'custom';
  updateResolution(parseInt(dom.resWidth.value) || 1280, parseInt(dom.resHeight.value) || 720);
});

dom.resHeight.addEventListener('change', () => {
  dom.resPreset.value = 'custom';
  updateResolution(parseInt(dom.resWidth.value) || 1280, parseInt(dom.resHeight.value) || 720);
});

dom.scrubber.addEventListener('input', (e) => {
  state.currentIndex = parseInt(e.target.value);
  syncPlaybackElapsedToIndex(state.currentIndex);
  drawFrame(state.currentIndex);
});

dom.speedSelect.addEventListener('change', (e) => {
  state.playbackSpeed = parseFloat(e.target.value);
});

dom.fileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  await loadFile(file);
});

dom.startBtn.addEventListener('click', () => {
  state.isAnimating = !state.isAnimating;
  dom.startBtn.textContent = i18n[state.currentLang].startBtn;
  if (state.isAnimating) {
    state.lastAnimTime = 0;
    requestAnimationFrame(animate);
  }
});

// Первичная настройка языка, снимков настроек по умолчанию и UI стилей
setLanguage(detectBrowserLanguage());
STYLES.default.defaults = STYLES.default.collectSettings();
STYLES.garmin1050.defaults = STYLES.garmin1050.collectSettings();
initStyleSwitcher();
updateStyleUI();
