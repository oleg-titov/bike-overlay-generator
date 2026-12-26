import { state, dom } from '../state.js';
import { i18n } from './locales.js';
import { renderMetricsOrderList } from '../ui/settingsPanel.js';
import { drawFrame } from '../styles/registry.js';
import { updateExportButtonLabel, updateExportPanelLocale } from '../ui/exportPanel.js';

export function t(key) {
  const dict = i18n[state.currentLang] || i18n.en;
  return dict[key] != null ? dict[key] : (i18n.en[key] != null ? i18n.en[key] : key);
}

// Определяет язык браузера/ОС пользователя и сопоставляет его с одним из
// 4 поддерживаемых языков интерфейса. Если совпадения нет — откатываемся на EN.
// Важный нюанс: реальный ISO-код украинского языка — "uk", а не "ua"
// (внутренний ключ приложения — "ua", "ua" в стандарте ISO 639-1 не существует
// как код языка — это код страны), поэтому "uk" явно маппится на "ua".
export function detectBrowserLanguage() {
  const supported = ['ru', 'en', 'de', 'ua'];
  const candidates = (navigator.languages && navigator.languages.length)
    ? navigator.languages
    : [navigator.language || navigator.userLanguage || 'en'];

  for (const raw of candidates) {
    if (!raw) continue;
    const code = raw.toLowerCase().split('-')[0]; // 'ru-RU' -> 'ru', 'uk-UA' -> 'uk'
    if (code === 'uk') return 'ua';
    if (supported.includes(code)) return code;
  }
  return 'en';
}

export function setLanguage(lang) {
  state.currentLang = lang;
  dom.langSelect.value = lang;
  const dict = i18n[lang];

  document.getElementById('txtUploadBtn').textContent = dict.uploadBtn;
  document.getElementById('txtResLabel').textContent = dict.resLabel;
  document.getElementById('optCustom').textContent = dict.customRes;
  document.getElementById('txtSpeedLabel').textContent = dict.speedLabel;
  dom.startBtn.textContent = dict.startBtn;
  document.getElementById('txtStyleLabel').textContent = dict.styleLabel;
  document.getElementById('secSharedTitle').textContent = dict.secShared;
  document.getElementById('lblGElevHideTitle').textContent = dict.lblGElevHideTitle;
  document.getElementById('secGGearTitle').textContent = dict.secGGear;
  document.getElementById('lblGGearViz').textContent = dict.lblGGearViz;
  document.getElementById('lblGGearChain').textContent = dict.lblGGearChain;
  document.getElementById('lblGGearCogs').textContent = dict.lblGGearCogs;
  document.getElementById('gGearHint').textContent = dict.gGearHint;
  document.getElementById('secGCardsTitle').textContent = dict.secGCards;
  document.getElementById('secGMapTitle').textContent = dict.secGMap;
  document.getElementById('secGElevTitle').textContent = dict.secGElev;
  document.getElementById('txtGResetLayout').textContent = dict.btnGResetLayout;
  document.getElementById('lblGSpeed').textContent = dict.lblGSpeed;
  document.getElementById('lblGPower').textContent = dict.lblGPower;
  document.getElementById('lblGHr').textContent = dict.lblGHr;
  document.getElementById('lblGCadence').textContent = dict.lblGCadence;
  document.getElementById('lblGGear').textContent = dict.lblGGear;
  document.getElementById('lblGTimer').textContent = dict.lblGTimer;
  document.getElementById('lblGDistance').textContent = dict.lblGDistance;
  document.getElementById('lblGMoving').textContent = dict.lblGMoving;
  document.getElementById('lblGTimeOfDay').textContent = dict.lblGTimeOfDay;
  document.getElementById('lblGAltitude').textContent = dict.lblGAltitude;
  document.getElementById('lblGAscent').textContent = dict.lblGAscent;
  document.getElementById('lblGGrade').textContent = dict.lblGGrade;
  document.getElementById('lblGMBg').textContent = dict.lblGMBg;
  document.getElementById('lblGMOpacity').textContent = dict.lblGMOpacity;
  document.getElementById('lblGMScale').textContent = dict.lblGMScale;
  document.getElementById('gSnapHint').textContent = dict.gSnapHint;
  document.getElementById('lblGMapShow').textContent = dict.lblGMapShow;
  document.getElementById('lblGMapTrackColor').textContent = dict.lblGMapTrackColor;
  document.getElementById('lblGMapMarkerColor').textContent = dict.lblGMapMarkerColor;
  document.getElementById('lblGMapBg').textContent = dict.lblGMapBg;
  document.getElementById('lblGMapOpacity').textContent = dict.lblGMapOpacity;
  document.getElementById('lblGMapScale').textContent = dict.lblGMapScale;
  document.getElementById('lblGElevShow').textContent = dict.lblGElevShow;
  document.getElementById('lblGElevAccent').textContent = dict.lblGElevAccent;
  document.getElementById('lblGElevGrade').textContent = dict.lblGElevGrade;
  document.getElementById('lblGElevAltitude').textContent = dict.lblGElevAltitude;
  document.getElementById('lblGElevAscent').textContent = dict.lblGElevAscent;
  document.getElementById('lblGElevMinMax').textContent = dict.lblGElevMinMax;
  document.getElementById('lblGElevProfile').textContent = dict.lblGElevProfile;
  document.getElementById('lblGElevDistance').textContent = dict.lblGElevDistance;
  document.getElementById('lblGElevProgress').textContent = dict.lblGElevProgress;
  document.getElementById('lblGElevBg').textContent = dict.lblGElevBg;
  document.getElementById('lblGElevOpacity').textContent = dict.lblGElevOpacity;
  document.getElementById('lblGElevScale').textContent = dict.lblGElevScale;
  updateExportPanelLocale();
  updateExportButtonLabel();

  if (!state.trackPoints.length) {
    dom.statusText.textContent = dict.statusWait;
  } else {
    dom.statusText.textContent = dict.statusLoaded + state.trackPoints.length;
  }

  document.getElementById('txtTrimTitle').textContent = dict.trimTitle;
  document.getElementById('txtTrimStartLabel').textContent = dict.trimStart;
  document.getElementById('txtTrimEndLabel').textContent = dict.trimEnd;

  document.getElementById('secMapTitle').textContent = dict.secMap;
  document.getElementById('lblShowOverviewTrack').textContent = dict.lblShowOverviewTrack;
  document.getElementById('lblShowMapBg').textContent = dict.lblShowMapBg;
  document.getElementById('lblMapOpacity').textContent = dict.lblMapOpacity;
  document.getElementById('lblMapScale').textContent = dict.lblMapScale;
  document.getElementById('lblTrackColor').textContent = dict.lblTrackColor;

  document.getElementById('secElevationTitle').textContent = dict.secElevation;
  document.getElementById('lblShowElevChart').textContent = dict.lblShowElevChart;
  document.getElementById('lblShowElevBg').textContent = dict.lblShowElevBg;
  document.getElementById('lblElevOpacity').textContent = dict.lblElevOpacity;
  document.getElementById('lblElevScale').textContent = dict.lblElevScale;
  document.getElementById('lblElevMarkerColor').textContent = dict.lblElevMarkerColor;
  document.getElementById('lblElevDistanceBar').textContent = dict.lblElevDistanceBar;

  document.getElementById('secSpeedPowerTitle').textContent = dict.secSpeedPower;
  document.getElementById('lblSpShowSpeed').textContent = dict.lblSpShowSpeed;
  document.getElementById('lblSpSpeedColor').textContent = dict.lblSpSpeedColor;
  document.getElementById('lblSpSpeedMax').textContent = dict.lblSpSpeedMax;
  document.getElementById('lblSpShowPower').textContent = dict.lblSpShowPower;
  document.getElementById('lblSpPowerColor').textContent = dict.lblSpPowerColor;
  document.getElementById('lblSpPowerMax').textContent = dict.lblSpPowerMax;
  document.getElementById('lblSpBg').textContent = dict.lblSpBg;
  document.getElementById('lblSpOpacity').textContent = dict.lblSpOpacity;
  document.getElementById('lblSpScale').textContent = dict.lblSpScale;
  document.getElementById('spMaxAutoHint').textContent = dict.spMaxAutoHint;

  document.getElementById('secMetricsTitle').textContent = dict.secMetrics;
  document.getElementById('lblShowMetricBg').textContent = dict.lblShowMetricBg;
  document.getElementById('lblMetricOpacity').textContent = dict.lblMetricOpacity;
  document.getElementById('lblMetricScale').textContent = dict.lblMetricScale;
  document.getElementById('lblDistFormat').textContent = dict.lblDistFormat;
  document.getElementById('optDistCurrent').textContent = dict.optDistCurrent;
  document.getElementById('optDistTotal').textContent = dict.optDistTotal;
  document.getElementById('lblSubseconds').textContent = dict.lblSubseconds;

  document.getElementById('optSubNone').textContent = dict.optSubNone;
  document.getElementById('optSub1').textContent = dict.optSub1;
  document.getElementById('optSub2').textContent = dict.optSub2;
  document.getElementById('optSub3').textContent = dict.optSub3;

  document.getElementById('secOrderTitle').textContent = dict.secOrder;

  document.getElementById('lblHrZones').textContent = dict.lblHrZones;
  document.getElementById('lblMaxHr').textContent = dict.lblMaxHr;
  document.getElementById('lblIncludePauses').textContent = dict.lblIncludePauses;
  document.getElementById('dragHintText').textContent = dict.dragDropHint;
  document.getElementById('dragHintSettings').textContent = dict.dragHint;
  document.getElementById('txtSavePresetBtn').textContent = dict.btnSavePreset;
  document.getElementById('txtLoadPresetBtn').textContent = dict.btnLoadPreset;
  document.getElementById('txtCancelExportBtn').textContent = dict.btnCancelExport;

  renderMetricsOrderList();
  if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
}
