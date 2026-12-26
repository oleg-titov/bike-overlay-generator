import { state, dom } from '../state.js';
import { i18n } from '../i18n/locales.js';
import { drawFrame } from '../styles/registry.js';
import { projectToMapArea } from '../parsers/trackProcessor.js';

export function syncInputs(rangeEl, numEl, onChangeCallback) {
  rangeEl.addEventListener('input', () => {
    numEl.value = rangeEl.value;
    if (onChangeCallback) onChangeCallback();
  });
  numEl.addEventListener('input', () => {
    let val = parseFloat(numEl.value);
    if (isNaN(val)) val = rangeEl.min;
    val = Math.max(parseFloat(rangeEl.min), Math.min(parseFloat(rangeEl.max), val));
    rangeEl.value = val;
    if (onChangeCallback) onChangeCallback();
  });
}

export function recalculateHrZones() {
  const maxHr = parseInt(dom.maxHrInput.value) || 190;
  if (dom.z1MaxInput) dom.z1MaxInput.value = Math.round(maxHr * 0.60);
  if (dom.z2MaxInput) dom.z2MaxInput.value = Math.round(maxHr * 0.70);
  if (dom.z3MaxInput) dom.z3MaxInput.value = Math.round(maxHr * 0.80);
  if (dom.z4MaxInput) dom.z4MaxInput.value = Math.round(maxHr * 0.90);
  if (dom.z5Label && dom.z4MaxInput) dom.z5Label.textContent = `${dom.z4MaxInput.value}+`;
}

export function renderMetricsOrderList() {
  const container = document.getElementById('metricsOrderList');
  container.innerHTML = '';
  const dict = i18n[state.currentLang];

  state.metricsConfig.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'metric-item';

    const left = document.createElement('div');
    left.className = 'metric-item-left';

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = item.enabled;
    check.addEventListener('change', () => {
      item.enabled = check.checked;
      if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
    });

    const label = document.createElement('span');
    label.textContent = `${item.icon} ${dict[item.labelKey]}`;

    left.appendChild(check);
    left.appendChild(label);

    const btns = document.createElement('div');
    btns.style.display = 'flex';
    btns.style.gap = '2px';

    const upBtn = document.createElement('button');
    upBtn.className = 'btn-sort';
    upBtn.textContent = '▲';
    upBtn.disabled = index === 0;
    upBtn.addEventListener('click', () => {
      [state.metricsConfig[index - 1], state.metricsConfig[index]] = [state.metricsConfig[index], state.metricsConfig[index - 1]];
      renderMetricsOrderList();
      if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
    });

    const downBtn = document.createElement('button');
    downBtn.className = 'btn-sort';
    downBtn.textContent = '▼';
    downBtn.disabled = index === state.metricsConfig.length - 1;
    downBtn.addEventListener('click', () => {
      [state.metricsConfig[index + 1], state.metricsConfig[index]] = [state.metricsConfig[index], state.metricsConfig[index + 1]];
      renderMetricsOrderList();
      if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
    });

    btns.appendChild(upBtn);
    btns.appendChild(downBtn);

    row.appendChild(left);
    row.appendChild(btns);
    container.appendChild(row);
  });
}

export function initSettingsPanel() {
  if (dom.maxHrInput) {
    dom.maxHrInput.addEventListener('input', () => {
      recalculateHrZones();
      if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
    });
  }

  [dom.z1MaxInput, dom.z2MaxInput, dom.z3MaxInput, dom.z4MaxInput].forEach(inp => {
    if (inp) {
      inp.addEventListener('input', () => {
        if (dom.z5Label && dom.z4MaxInput) dom.z5Label.textContent = `${dom.z4MaxInput.value}+`;
        if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
      });
    }
  });

  if (dom.hrZonesEnabledInput && dom.hrZonesBlock) {
    dom.hrZonesEnabledInput.addEventListener('change', () => {
      dom.hrZonesBlock.style.display = dom.hrZonesEnabledInput.checked ? 'block' : 'none';
      if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
    });
  }

  const popularInlineColors = ['#00f0ff', '#ff007f', '#ffea00', '#00ff66', '#ff9f43', '#ffffff'];

  document.querySelectorAll('.color-palette-inline').forEach(container => {
    const targetId = container.getAttribute('data-target');
    const targetInput = document.getElementById(targetId);
    popularInlineColors.forEach(hex => {
      const swatch = document.createElement('div');
      swatch.className = 'color-swatch-sm';
      swatch.style.backgroundColor = hex;
      swatch.title = hex;
      swatch.addEventListener('click', () => {
        targetInput.value = hex;
        if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
      });
      container.appendChild(swatch);
    });
  });

  syncInputs(dom.mapBgOpacityRange, dom.mapBgOpacityNum, () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  syncInputs(dom.elevOpacityRange, dom.elevOpacityNum, () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  syncInputs(dom.elevScaleRange, dom.elevScaleNum, () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  syncInputs(dom.metricBgOpacityRange, dom.metricBgOpacityNum, () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  syncInputs(dom.spOpacityRange, dom.spOpacityNum, () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  syncInputs(dom.spScaleRange, dom.spScaleNum, () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  syncInputs(dom.trackScaleRange, dom.trackScaleNum, () => { projectToMapArea(); if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  syncInputs(dom.metricsScaleRange, dom.metricsScaleNum, () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });

  syncInputs(dom.trimStartRange, dom.trimStartNum, () => {
    if (parseInt(dom.trimStartRange.value) >= parseInt(dom.trimEndRange.value)) {
      dom.trimEndRange.value = Math.min(100, parseInt(dom.trimStartRange.value) + 1);
      dom.trimEndNum.value = dom.trimEndRange.value;
    }
    if (state.trackPoints.length > 0) {
      state.currentIndex = Math.floor((parseInt(dom.trimStartRange.value) / 100) * (state.trackPoints.length - 1));
      drawFrame(state.currentIndex);
    }
  });

  syncInputs(dom.trimEndRange, dom.trimEndNum, () => {
    if (parseInt(dom.trimEndRange.value) <= parseInt(dom.trimStartRange.value)) {
      dom.trimStartRange.value = Math.max(0, parseInt(dom.trimEndRange.value) - 1);
      dom.trimStartNum.value = dom.trimStartRange.value;
    }
  });

  renderMetricsOrderList();

  dom.showOverviewTrackInput.addEventListener('change', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.showElevationChartInput.addEventListener('change', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.showElevBgInput.addEventListener('change', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.elevMarkerColorInput.addEventListener('input', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.elevDistanceBarInput.addEventListener('change', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });

  [dom.spShowSpeedInput, dom.spShowPowerInput, dom.spBgInput].forEach(el => {
    el.addEventListener('change', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  });
  dom.spSpeedColorInput.addEventListener('input', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.spSpeedMaxInput.addEventListener('input', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.spPowerColorInput.addEventListener('input', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.spPowerMaxInput.addEventListener('input', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.distanceFormatSelect.addEventListener('change', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.hrZonesEnabledInput.addEventListener('change', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });
  dom.maxHrInput.addEventListener('change', () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); });

  [dom.showMapBgInput, dom.showMetricBgInput, dom.trackColorInput, dom.timerSubsecondsSelect].forEach(el => {
    el.addEventListener('input', () => {
      if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
    });
  });
}
