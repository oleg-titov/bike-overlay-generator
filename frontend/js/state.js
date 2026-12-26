export const PAUSE_CAP = 3; // секунд

const canvas = document.getElementById('overlayCanvas');

export const dom = {
  canvas,
  ctx: canvas ? canvas.getContext('2d', { alpha: true }) : null,

  fileInput: document.getElementById('fileInput'),
  startBtn: document.getElementById('startBtn'),
  exportPngBtn: document.getElementById('exportPngBtn'),
  speedSelect: document.getElementById('speedSelect'),
  langSelect: document.getElementById('langSelect'),
  styleSwitcher: document.getElementById('styleSwitcher'),
  styleSelect: document.getElementById('styleSelect'),
  statusText: document.getElementById('statusText'),
  scrubber: document.getElementById('scrubber'),
  currentTimeEl: document.getElementById('currentTime'),
  totalTimeEl: document.getElementById('totalTime'),
  resPreset: document.getElementById('resPreset'),
  resWidth: document.getElementById('resWidth'),
  resHeight: document.getElementById('resHeight'),
  scrubberWrapper: document.getElementById('scrubberWrapper'),

  trimStartRange: document.getElementById('trimStartRange'),
  trimStartNum: document.getElementById('trimStartNum'),
  trimEndRange: document.getElementById('trimEndRange'),
  trimEndNum: document.getElementById('trimEndNum'),
  trimWrapper: document.getElementById('trimWrapper'),

  showOverviewTrackInput: document.getElementById('showOverviewTrack'),
  showMapBgInput: document.getElementById('showMapBg'),
  mapBgOpacityRange: document.getElementById('mapBgOpacityRange'),
  mapBgOpacityNum: document.getElementById('mapBgOpacityNum'),

  showElevationChartInput: document.getElementById('showElevationChart'),
  showElevBgInput: document.getElementById('showElevBg'),
  elevOpacityRange: document.getElementById('elevOpacityRange'),
  elevOpacityNum: document.getElementById('elevOpacityNum'),
  elevScaleRange: document.getElementById('elevScaleRange'),
  elevScaleNum: document.getElementById('elevScaleNum'),
  elevMarkerColorInput: document.getElementById('elevMarkerColor'),
  elevDistanceBarInput: document.getElementById('elevDistanceBar'),

  spShowSpeedInput: document.getElementById('spShowSpeed'),
  spSpeedColorInput: document.getElementById('spSpeedColor'),
  spSpeedMaxInput: document.getElementById('spSpeedMax'),
  spShowPowerInput: document.getElementById('spShowPower'),
  spPowerColorInput: document.getElementById('spPowerColor'),
  spPowerMaxInput: document.getElementById('spPowerMax'),
  spBgInput: document.getElementById('spBg'),
  spOpacityRange: document.getElementById('spOpacityRange'),
  spOpacityNum: document.getElementById('spOpacityNum'),
  spScaleRange: document.getElementById('spScaleRange'),
  spScaleNum: document.getElementById('spScaleNum'),

  showMetricBgInput: document.getElementById('showMetricBg'),
  metricBgOpacityRange: document.getElementById('metricBgOpacityRange'),
  metricBgOpacityNum: document.getElementById('metricBgOpacityNum'),

  trackScaleRange: document.getElementById('trackScaleRange'),
  trackScaleNum: document.getElementById('trackScaleNum'),
  trackColorInput: document.getElementById('trackColor'),
  distanceFormatSelect: document.getElementById('distanceFormatSelect'),
  metricsScaleRange: document.getElementById('metricsScaleRange'),
  metricsScaleNum: document.getElementById('metricsScaleNum'),
  timerSubsecondsSelect: document.getElementById('timerSubseconds'),

  hrZonesEnabledInput: document.getElementById('hrZonesEnabled'),
  hrZonesBlock: document.getElementById('hrZonesBlock'),
  maxHrInput: document.getElementById('maxHrInput'),
  z1MaxInput: document.getElementById('z1MaxInput'),
  z2MaxInput: document.getElementById('z2MaxInput'),
  z3MaxInput: document.getElementById('z3MaxInput'),
  z4MaxInput: document.getElementById('z4MaxInput'),
  z5Label: document.getElementById('z5Label'),

  includePausesInput: document.getElementById('includePauses'),

  savePresetBtn: document.getElementById('savePresetBtn'),
  presetFileInput: document.getElementById('presetFileInput'),

  progressWrap: document.getElementById('progressWrap'),
  progressBarFill: document.getElementById('progressBarFill'),
  progressText: document.getElementById('progressText'),
  cancelExportBtn: document.getElementById('cancelExportBtn'),
  previewContainer: document.querySelector('.preview-container'),
  lapMarkersDatalist: document.getElementById('lapMarkers')
};

export const state = {
  currentLang: 'ru',

  rawTrackPoints: [],
  trackPoints: [],
  currentIndex: 0,
  isAnimating: false,
  lastAnimTime: 0,
  playbackSpeed: 1,

  playbackTimeline: null,
  playbackElapsed: 0,

  hasPower: false,
  hasHr: false,
  hasCadence: false,
  hasGears: false,
  frontGearSet: [],
  rearGearSet: [],
  hasAltitude: false,
  lapStartIndices: [],

  minAltitude: 0,
  maxAltitude: 100,

  activeStyleId: 'default',
  styleStates: {},
  widgetState: {},

  dragTarget: null,
  dragStart: null,
  resizing: null,
  exportInProgress: false,

  staticTrackPath: null,
  progressPath: null,
  progressPathIndex: -1,
  mapBounds: null,

  exportCancelled: false,

  metricsConfig: [
    { id: 'movingtime', labelKey: 'mMovingTime', icon: '🏃', enabled: true, color: '#ffea00' },
    { id: 'speed', labelKey: 'mSpeed', icon: '⏱', enabled: true, color: '#00f0ff' },
    { id: 'distance', labelKey: 'mDistance', icon: '📍', enabled: true, color: '#33ffaa' },
    { id: 'hr', labelKey: 'mHr', icon: '♥', enabled: true, color: '#ff4d4d' },
    { id: 'power', labelKey: 'mPower', icon: '⚡', enabled: true, color: '#ffaa00' },
    { id: 'cadence', labelKey: 'mCadence', icon: '🔄', enabled: true, color: '#00ff88' },
    { id: 'timer', labelKey: 'mTimer', icon: '⏳', enabled: false, color: '#ffea00' },
    { id: 'timeofday', labelKey: 'mTimeOfDay', icon: '🕒', enabled: false, color: '#00d2d3' },
    { id: 'gear', labelKey: 'mGear', icon: '⚙️', enabled: true, color: '#e056fd' },
    { id: 'altitude', labelKey: 'mAltitude', icon: '⛰️', enabled: false, color: '#7bd3ea' },
    { id: 'elevgain', labelKey: 'mElevGain', icon: '📈', enabled: false, color: '#a29bfe' },
    { id: 'grade', labelKey: 'mGrade', icon: '📐', enabled: false, color: '#ff7675' }
  ]
};
