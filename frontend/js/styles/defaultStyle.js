import { state, dom } from '../state.js';
import { STYLES, registerStyle } from './registry.js';
import { getHrZoneColor, resetProgressPath, formatTime, formatTimeOfDay } from './drawUtils.js';

function drawMetricRow(x, y, icon, value, unit, accentColor, scale, maxValWidth) {
  const ctx = dom.ctx;
  const baseWidth = 205 * scale;
  const extraWidth = Math.max(0, (maxValWidth || 0) - (80 * scale));
  const rowWidth = baseWidth + extraWidth;
  const rowHeight = 36 * scale;

  ctx.textBaseline = 'middle';

  if (dom.showMetricBgInput.checked) {
    const alpha = parseFloat(dom.metricBgOpacityRange.value) / 100;
    ctx.fillStyle = `rgba(15, 15, 20, ${alpha})`;
    ctx.beginPath();
    ctx.roundRect(x, y, rowWidth, rowHeight, 8 * scale);
    ctx.fill();
  }

  const centerY = y + rowHeight / 2;

  ctx.font = `bold ${Math.round(26 * scale)}px system-ui`;
  ctx.textAlign = 'center';
  ctx.fillStyle = accentColor;
  ctx.fillText(icon, x + (18 * scale), centerY);

  const redLineX = x + (50 * scale);
  const blueLineX = redLineX + Math.max(88 * scale, (maxValWidth || 80 * scale) + (8 * scale));

  ctx.font = `bold ${Math.round(18 * scale)}px system-ui`;
  ctx.textAlign = 'left';

  if (unit) {
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, redLineX, centerY);

    ctx.font = `bold ${Math.round(14 * scale)}px system-ui`;
    ctx.fillStyle = accentColor;
    ctx.fillText(unit, blueLineX, centerY);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, redLineX, centerY);
  }

  return rowWidth;
}

// Восстановленная точная отрисовка передачи с двумя рядами точек и зубьями
function drawGearRow(x, y, scale, accentColor, p) {
  const ctx = dom.ctx;
  const rowHeight = 36 * scale;
  const rowWidth = 205 * scale; // Жёстко фиксируем ширину под стандартные метрики

  ctx.textBaseline = 'middle';

  if (dom.showMetricBgInput.checked) {
    const alpha = parseFloat(dom.metricBgOpacityRange.value) / 100;
    ctx.fillStyle = `rgba(15, 15, 20, ${alpha})`;
    ctx.beginPath();
    ctx.roundRect(x, y, rowWidth, rowHeight, 8 * scale);
    ctx.fill();
  }

  // Иконка шестерёнки
  ctx.font = `bold ${Math.round(26 * scale)}px system-ui`;
  ctx.textAlign = 'center';
  ctx.fillStyle = accentColor;
  ctx.fillText('⚙️', x + (18 * scale), y + rowHeight / 2);

  // Текст текущей передачи справа (например, "33×24") внутри блока
  const activeFront = state.frontGearSet.find(g => g.num === p.frontGearNum);
  const activeRear = state.rearGearSet.find(g => g.num === p.rearGearNum);
  const frontLabel = activeFront ? activeFront.teeth : '--';
  const rearLabel = activeRear ? activeRear.teeth : '--';
  const gearText = `${frontLabel}×${rearLabel}`;

  ctx.font = `bold ${Math.round(13 * scale)}px system-ui`;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  const textX = x + rowWidth - (10 * scale);
  ctx.fillText(gearText, textX, y + rowHeight / 2);

  // Точки передач аккуратно размещаем в оставшемся пространстве посередине
  const dotsStartX = x + (36 * scale);
  const availableWidth = textX - ctx.measureText(gearText).width - dotsStartX - (8 * scale);
  const dotsCount = Math.max(state.rearGearSet.length, state.frontGearSet.length, 1);
  const dotGap = Math.min(9 * scale, availableWidth / Math.max(1, dotsCount - 1));
  const dotR = 2.5 * scale;
  const inactiveColor = 'rgba(255, 255, 255, 0.28)';

  // Верхний ряд — передние звёзды
  const frontY = y + rowHeight * 0.32;
  if (state.frontGearSet.length > 0) {
    state.frontGearSet.forEach((g, i) => {
      const cx = dotsStartX + i * dotGap;
      const active = p.frontGearNum != null && p.frontGearNum === g.num;
      ctx.beginPath();
      ctx.arc(cx, frontY, active ? dotR * 1.3 : dotR, 0, Math.PI * 2);
      ctx.fillStyle = active ? accentColor : inactiveColor;
      ctx.fill();
    });
  }

  // Нижний ряд — кассета
  const rearY = y + rowHeight * 0.70;
  if (state.rearGearSet.length > 0) {
    state.rearGearSet.forEach((g, i) => {
      const cx = dotsStartX + i * dotGap;
      const active = p.rearGearNum != null && p.rearGearNum === g.num;
      ctx.beginPath();
      ctx.arc(cx, rearY, active ? dotR * 1.3 : dotR, 0, Math.PI * 2);
      ctx.fillStyle = active ? accentColor : inactiveColor;
      ctx.fill();
    });
  }

  return rowWidth;
}

function drawElevationChart(currentIndex) {
  if (!dom.showElevationChartInput.checked || !state.hasAltitude || !state.trackPoints.length) return;

  const ctx = dom.ctx;
  const canvas = dom.canvas;
  const resScale = canvas.height / 720;
  const scale = parseFloat(dom.elevScaleRange.value) * resScale;
  const opacity = parseFloat(dom.elevOpacityRange.value) / 100;

  // Полоса дистанции — опциональная дополнительная полоса снизу графика
  // высоты; сама область графика высоты (plotAreaHeight) остаётся прежней
  // по размеру, полоса просто добавляет общую высоту блока.
  const plotAreaHeight = 70 * scale;
  const distanceBarOn = dom.elevDistanceBarInput.checked;
  const distanceBarHeight = distanceBarOn ? (40 * scale) : 0;

  const chartWidth = 500 * scale;
  const chartHeight = plotAreaHeight + distanceBarHeight;
  const padding = 30 * resScale;

  const chartX = (canvas.width - chartWidth) / 2 + state.widgetState.elevation.offset.x;
  const chartY = canvas.height - chartHeight - padding + state.widgetState.elevation.offset.y;

  state.widgetState.elevation.box = { x: chartX, y: chartY, width: chartWidth, height: chartHeight };

  ctx.save();

  if (dom.showElevBgInput.checked) {
    ctx.fillStyle = `rgba(15, 15, 20, ${opacity})`;
    ctx.beginPath();
    ctx.roundRect(chartX, chartY, chartWidth, chartHeight, 8 * scale);
    ctx.fill();
  }

  const innerPadX = 50 * scale;
  const innerPadY = 12 * scale;
  const plotX = chartX + innerPadX;
  const plotY = chartY + innerPadY;
  const plotWidth = chartWidth - innerPadX - (15 * scale);
  const plotHeight = plotAreaHeight - (innerPadY * 2);

  const altRange = (state.maxAltitude - state.minAltitude) || 1;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = Math.max(1, 1 * resScale);
  ctx.setLineDash([3 * resScale, 3 * resScale]);

  ctx.beginPath();
  ctx.moveTo(plotX, plotY);
  ctx.lineTo(plotX + plotWidth, plotY);
  ctx.moveTo(plotX, plotY + plotHeight);
  ctx.lineTo(plotX + plotWidth, plotY + plotHeight);
  ctx.stroke();

  ctx.setLineDash([]);

  ctx.font = `bold ${Math.round(10 * scale)}px system-ui`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.round(state.maxAltitude)} m`, plotX - (6 * scale), plotY);
  ctx.fillText(`${Math.round(state.minAltitude)} m`, plotX - (6 * scale), plotY + plotHeight);

  const pointsCount = state.trackPoints.length;
  const getX = (i) => plotX + (i / (pointsCount - 1)) * plotWidth;
  const getY = (alt) => {
    const normalized = (alt - state.minAltitude) / altRange;
    return plotY + plotHeight - (normalized * plotHeight);
  };

  ctx.beginPath();
  ctx.moveTo(plotX, plotY + plotHeight);
  for (let i = 0; i < pointsCount; i++) {
    const alt = state.trackPoints[i].altitude != null ? state.trackPoints[i].altitude : state.minAltitude;
    ctx.lineTo(getX(i), getY(alt));
  }
  ctx.lineTo(plotX + plotWidth, plotY + plotHeight);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(plotX, plotY + plotHeight);
  for (let i = 0; i <= currentIndex; i++) {
    const alt = state.trackPoints[i].altitude != null ? state.trackPoints[i].altitude : state.minAltitude;
    ctx.lineTo(getX(i), getY(alt));
  }
  const currentX = getX(currentIndex);
  ctx.lineTo(currentX, plotY + plotHeight);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fill();

  const currentAlt = state.trackPoints[currentIndex].altitude != null ? state.trackPoints[currentIndex].altitude : state.minAltitude;
  const currentY = getY(currentAlt);

  ctx.fillStyle = dom.elevMarkerColorInput.value;
  const markerWidth = 4 * scale;
  ctx.fillRect(currentX - (markerWidth / 2), currentY, markerWidth, (plotY + plotHeight) - currentY);

  ctx.font = `bold ${Math.round(11 * scale)}px system-ui`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${Math.round(currentAlt)} m`, currentX, currentY - (3 * scale));

  // Полоса дистанции снизу (опционально, см. distanceBarOn выше)
  if (distanceBarOn) {
    const barPadX = 12 * scale;
    const barY = chartY + plotAreaHeight + (4 * scale);
    const barHeight = 10 * scale;
    const barX = chartX + barPadX;
    const barWidth = chartWidth - (barPadX * 2);

    const totalDistKm = state.trackPoints[state.trackPoints.length - 1].distance;
    const curDistKm = state.trackPoints[currentIndex].distance;
    const progress = totalDistKm > 0 ? Math.max(0, Math.min(1, curDistKm / totalDistKm)) : 0;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barWidth, barHeight, barHeight / 2);
    ctx.fill();

    if (progress > 0) {
      ctx.fillStyle = dom.elevMarkerColorInput.value;
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(barHeight, barWidth * progress), barHeight, barHeight / 2);
      ctx.fill();
    }

    ctx.font = `bold ${Math.round(18 * scale)}px system-ui`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`${curDistKm.toFixed(1)} / ${totalDistKm.toFixed(1)} km`, chartX + chartWidth / 2, barY + barHeight + (4 * scale));
  }

  ctx.restore();
}

// Блок "Скорость и мощность": строки оформлены один в один как в блоке метрик
// (иконка — значение — ...  — единица), только между значением и единицей
// стоит прямоугольная двухцветная шкала (закрашенная часть цветом метрики,
// остаток — белым), а не просто текст. Все размеры текста/иконки — те же
// формулы, что в drawMetricRow, поэтому строки визуально неотличимы от
// обычных строк панели метрик.
function measureValueText(value, scale, valueDecimals) {
  dom.ctx.font = `bold ${Math.round(18 * scale)}px system-ui`;
  return dom.ctx.measureText(value.toFixed(valueDecimals || 0)).width;
}

// Двухцветная шкала: закрашенная часть (color) слева, остаток белым, обе —
// в пределах одного скруглённого прямоугольника (клип даёт чистые углы).
function drawValueBar(x, y, width, height, fraction, color) {
  const ctx = dom.ctx;
  const radius = height / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.clip();

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, width, height);

  if (fraction > 0) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width * fraction, height);
  }

  ctx.restore();
}

function measureSpeedPowerRow(value, maxValue, unitLabel, scale, valueDecimals, valueColWidth) {
  const rowHeight = 36 * scale;
  const redLineX = 50 * scale; // как в drawMetricRow
  const barWidth = 90 * scale;
  const barGap = 10 * scale;
  const unitGap = 12 * scale;

  const barX = redLineX + (valueColWidth || 0) + barGap;
  dom.ctx.font = `bold ${Math.round(14 * scale)}px system-ui`;
  const unitWidth = dom.ctx.measureText(unitLabel).width;
  const unitX = barX + barWidth + unitGap;

  return { rowHeight, redLineX, barX, barWidth, unitX, width: unitX + unitWidth + (10 * scale) };
}

function drawSpeedPowerRow(x, y, scale, icon, value, maxValue, unitLabel, color, valueDecimals, valueColWidth) {
  const ctx = dom.ctx;
  const m = measureSpeedPowerRow(value, maxValue, unitLabel, scale, valueDecimals, valueColWidth);
  const centerY = y + m.rowHeight / 2;

  ctx.textBaseline = 'middle';

  // Иконка — как в блоке метрик
  ctx.font = `bold ${Math.round(26 * scale)}px system-ui`;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.fillText(icon, x + (18 * scale), centerY);

  // Значение — как в блоке метрик
  const valueText = value.toFixed(valueDecimals || 0);
  ctx.font = `bold ${Math.round(18 * scale)}px system-ui`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(valueText, x + m.redLineX, centerY);

  // Шкала
  const barHeight = 14 * scale;
  const t = maxValue > 0 ? Math.max(0, Math.min(1, value / maxValue)) : 0;
  drawValueBar(x + m.barX, centerY - barHeight / 2, m.barWidth, barHeight, t, color);

  // Единица — как в блоке метрик
  ctx.font = `bold ${Math.round(14 * scale)}px system-ui`;
  ctx.fillStyle = color;
  ctx.fillText(unitLabel, x + m.unitX, centerY);

  return m;
}

// Отрисовывает один или несколько рядов "Скорость/Мощность" в общем блоке,
// закреплённом за углом холста с учётом перетаскивания (cfg.offset).
// cfg.rows — массив {icon, value, maxValue, unitLabel, color, valueDecimals}.
function drawGaugeBlock(cfg) {
  if (!cfg.rows.length) return null;

  const ctx = dom.ctx;
  const canvas = dom.canvas;
  const rowGapY = 6 * cfg.scale;
  const innerPad = 14 * cfg.scale;

  // Выравниваем колонку значений по самому широкому значению — как делает
  // сам блок метрик для unit-колонки (maxValWidth).
  const valueColWidth = Math.max(...cfg.rows.map(r => measureValueText(r.value, cfg.scale, r.valueDecimals)));
  const measured = cfg.rows.map(r => measureSpeedPowerRow(r.value, r.maxValue, r.unitLabel, cfg.scale, r.valueDecimals, valueColWidth));

  const contentWidth = Math.max(...measured.map(m => m.width));
  const rowHeight = 36 * cfg.scale;
  const contentHeight = rowHeight * measured.length + rowGapY * (measured.length - 1);

  const boxWidth = contentWidth + innerPad * 2;
  const boxHeight = contentHeight + innerPad * 2;

  const offset = cfg.offset || { x: 0, y: 0 };
  let bx, by;
  if (cfg.corner === 'bottom-right') {
    bx = canvas.width - boxWidth - cfg.canvasPadding + offset.x;
    by = canvas.height - boxHeight - cfg.canvasPadding + offset.y;
  } else {
    bx = cfg.canvasPadding + offset.x;
    by = cfg.canvasPadding + offset.y;
  }

  ctx.save();

  if (cfg.bgOn) {
    ctx.fillStyle = `rgba(15, 15, 20, ${cfg.opacity})`;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxWidth, boxHeight, 10 * cfg.scale);
    ctx.fill();
  }

  let rowY = by + innerPad;
  cfg.rows.forEach((r) => {
    drawSpeedPowerRow(bx + innerPad, rowY, cfg.scale, r.icon, r.value, r.maxValue, r.unitLabel, r.color, r.valueDecimals, valueColWidth);
    rowY += rowHeight + rowGapY;
  });

  ctx.restore();

  return { x: bx, y: by, width: boxWidth, height: boxHeight };
}

// Примагничивание в стиле Default: сетка 10 (в единицах 720p, масштабируется вместе с разрешением) и края
// соседних блоков (порог — тот же шаг). Alt в обработчике драга отключает его целиком. Границы блоков
// Default уже включают смещение от перетаскивания, поэтому положение без смещения = box - offset.
function dSnap(id, off) {
  const w = state.widgetState[id], b = w.box;
  if (!b) return off;
  const G = 10 * (dom.canvas.height / 720);
  const bx = b.x - w.offset.x, by = b.y - w.offset.y;
  let left = Math.round((bx + off.x) / G) * G;
  let top = Math.round((by + off.y) / G) * G;
  STYLES.default.widgets.forEach(oid => {
    if (oid === id) return;
    const o = state.widgetState[oid].box;
    if (!o) return;
    const x0 = o.x, y0 = o.y, x1 = o.x + o.width, y1 = o.y + o.height;
    if (Math.abs(left - x0) < G) left = x0;
    else if (Math.abs(left - x1) < G) left = x1;
    else if (Math.abs(left + b.width - x0) < G) left = x0 - b.width;
    else if (Math.abs(left + b.width - x1) < G) left = x1 - b.width;
    if (Math.abs(top - y0) < G) top = y0;
    else if (Math.abs(top - y1) < G) top = y1;
    else if (Math.abs(top + b.height - y0) < G) top = y0 - b.height;
    else if (Math.abs(top + b.height - y1) < G) top = y1 - b.height;
  });
  return { x: left - bx, y: top - by };
}

// Блок Default не должен уходить за границы кадра: за краем холста его не видно (и в экспорте тоже)
function dClamp(id, off) {
  const w = state.widgetState[id], b = w.box;
  if (!b) return off;
  const bx = b.x - w.offset.x, by = b.y - w.offset.y;
  const minLeft = Math.min(0, dom.canvas.width - b.width);
  const maxLeft = Math.max(0, dom.canvas.width - b.width);
  const minTop = Math.min(0, dom.canvas.height - b.height);
  const maxTop = Math.max(0, dom.canvas.height - b.height);
  const left = Math.max(minLeft, Math.min(bx + off.x, maxLeft));
  const top = Math.max(minTop, Math.min(by + off.y, maxTop));
  return { x: left - bx, y: top - by };
}

// Отрисовка стиля Default (прежнее тело drawFrame без изменений)
function drawDefaultStyle(f) {
  const ctx = dom.ctx;
  const canvas = dom.canvas;
  const { index, p, totalDist, wallTime, totalElapsedSinceStart, movingTime, subdecimals, resScale, padding } = f;
  STYLES.default.widgets.forEach(id => { state.widgetState[id].box = null; }); // скрытые блоки не оставляют областей для хит-теста и примагничивания

  // Отрисовка схемы трека (если включен чекбокс)
  if (dom.showOverviewTrackInput.checked && state.mapBounds) {
    const trackScale = parseFloat(dom.trackScaleRange.value) * resScale;
    const mb = state.mapBounds;
    const mapX = mb.mapX + state.widgetState.map.offset.x;
    const mapY = mb.mapY + state.widgetState.map.offset.y;

    if (dom.showMapBgInput.checked) {
      const alpha = parseFloat(dom.mapBgOpacityRange.value) / 100;
      ctx.fillStyle = `rgba(15, 15, 20, ${alpha})`;
      ctx.beginPath();
      ctx.roundRect(mapX, mapY, mb.mapWidth, mb.mapHeight, 12 * trackScale);
      ctx.fill();
      state.widgetState.map.box = { x: mapX, y: mapY, width: mb.mapWidth, height: mb.mapHeight };
    } else {
      const markerMargin = 8 * trackScale;
      state.widgetState.map.box = {
        x: mb.trackX - markerMargin + state.widgetState.map.offset.x,
        y: mb.trackY - markerMargin + state.widgetState.map.offset.y,
        width: mb.trackWidth + markerMargin * 2,
        height: mb.trackHeight + markerMargin * 2
      };
    }

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.save();
    ctx.translate(state.widgetState.map.offset.x, state.widgetState.map.offset.y);

    if (state.staticTrackPath) {
      ctx.beginPath();
      ctx.lineWidth = Math.max(1, 3 * trackScale);
      ctx.strokeStyle = dom.showMapBgInput.checked ? 'rgba(255, 255, 255, 0.3)' : '#555555';
      ctx.stroke(state.staticTrackPath);
    }

    if (index < state.progressPathIndex) resetProgressPath();
    if (state.progressPathIndex === -1 && state.trackPoints.length) {
      state.progressPath.moveTo(state.trackPoints[0].canvasX, state.trackPoints[0].canvasY);
      state.progressPathIndex = 0;
    }
    for (let i = state.progressPathIndex + 1; i <= index; i++) {
      state.progressPath.lineTo(state.trackPoints[i].canvasX, state.trackPoints[i].canvasY);
    }
    state.progressPathIndex = index;

    ctx.beginPath();
    ctx.lineWidth = Math.max(1, 4 * trackScale);
    ctx.strokeStyle = dom.trackColorInput.value;
    ctx.stroke(state.progressPath);

    ctx.beginPath();
    ctx.arc(p.canvasX, p.canvasY, 6 * trackScale, 0, Math.PI * 2);
    ctx.fillStyle = '#ff0055';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.max(1, 2 * trackScale);
    ctx.stroke();

    ctx.restore();
  } else {
    state.widgetState.map.box = null;
  }

  drawElevationChart(index);

  // Блок "Скорость и мощность": один общий блок, строки включаются независимо.
  const spRows = [];
  if (dom.spShowSpeedInput.checked) {
    spRows.push({ icon: '⏱', value: p.speed, maxValue: parseFloat(dom.spSpeedMaxInput.value) || 80, unitLabel: 'KM/H', color: dom.spSpeedColorInput.value, valueDecimals: 1 });
  }
  if (dom.spShowPowerInput.checked) {
    spRows.push({ icon: '⚡', value: p.power || 0, maxValue: parseFloat(dom.spPowerMaxInput.value) || 1000, unitLabel: 'W', color: dom.spPowerColorInput.value, valueDecimals: 0 });
  }

  if (spRows.length) {
    state.widgetState.speedPower.box = drawGaugeBlock({
      rows: spRows,
      corner: 'bottom-right',
      canvasPadding: padding,
      offset: state.widgetState.speedPower.offset,
      scale: parseFloat(dom.spScaleRange.value) * resScale,
      bgOn: dom.spBgInput.checked,
      opacity: parseFloat(dom.spOpacityRange.value) / 100
    });
  } else {
    state.widgetState.speedPower.box = null;
  }

  // Метрики
  const mScale = parseFloat(dom.metricsScaleRange.value) * resScale;
  const startX = (30 * resScale) + state.widgetState.metrics.offset.x;
  const rowGap = 42 * mScale;

  const hrZonesOn = dom.hrZonesEnabledInput.checked;
  const maxHr = parseInt(dom.maxHrInput.value) || 190;
  const isTotalDistMode = dom.distanceFormatSelect.value === 'total';

  const distValStr = isTotalDistMode
    ? `${p.distance.toFixed(2)} / ${totalDist.toFixed(2)}`
    : p.distance.toFixed(2);

  const activeRows = [];
  state.metricsConfig.forEach(m => {
    if (!m.enabled) return;
    if (m.id === 'movingtime') activeRows.push({ icon: m.icon, val: formatTime(movingTime, subdecimals), unit: '', color: m.color });
    if (m.id === 'timer') activeRows.push({ icon: m.icon, val: formatTime(totalElapsedSinceStart, subdecimals), unit: '', color: m.color });
    if (m.id === 'timeofday') activeRows.push({ icon: m.icon, val: formatTimeOfDay(wallTime), unit: '', color: m.color });
    if (m.id === 'speed') activeRows.push({ icon: m.icon, val: p.speed.toFixed(1), unit: 'KM/H', color: m.color });
    if (m.id === 'distance') activeRows.push({ icon: m.icon, val: distValStr, unit: 'KM', color: m.color });
    if (m.id === 'hr' && state.hasHr) {
      let hrColor = m.color;
      if (hrZonesOn && p.hr) {
        const zoneColor = getHrZoneColor(p.hr, maxHr);
        if (zoneColor) hrColor = zoneColor;
      }
      activeRows.push({ icon: m.icon, val: (p.hr || '--').toString(), unit: 'BPM', color: hrColor });
    }
    if (m.id === 'power' && state.hasPower) activeRows.push({ icon: m.icon, val: (p.power || '--').toString(), unit: 'W', color: m.color });
    if (m.id === 'cadence' && state.hasCadence) activeRows.push({ icon: m.icon, val: (p.cadence || '--').toString(), unit: 'RPM', color: m.color });
    if (m.id === 'gear' && state.hasGears) activeRows.push({ icon: m.icon, val: '', unit: '', color: m.color, custom: 'gear' });
    if (m.id === 'altitude' && state.hasAltitude) activeRows.push({ icon: m.icon, val: (p.altitude != null ? Math.round(p.altitude) : '--').toString(), unit: 'M', color: m.color });
    if (m.id === 'elevgain' && state.hasAltitude) activeRows.push({ icon: m.icon, val: Math.round(p.elevGain || 0).toString(), unit: 'M', color: m.color });
    if (m.id === 'grade' && state.hasAltitude) activeRows.push({ icon: m.icon, val: (p.grade != null ? (p.grade >= 0 ? '+' : '') + p.grade.toFixed(1) : '0.0'), unit: '%', color: m.color });
  });

  ctx.font = `bold ${Math.round(18 * mScale)}px system-ui`;
  let maxValWidth = 0;
  activeRows.forEach(m => {
    const w = ctx.measureText(m.val).width;
    if (w > maxValWidth) maxValWidth = w;
  });

  let startY = canvas.height - padding - (activeRows.length * rowGap - (rowGap - (36 * mScale))) + state.widgetState.metrics.offset.y;

  let renderedBoxWidth = 205 * mScale;
  activeRows.forEach(m => {
    const widthUsed = (m.custom === 'gear')
      ? drawGearRow(startX, startY, mScale, m.color, p)
      : drawMetricRow(startX, startY, m.icon, m.val, m.unit, m.color, mScale, maxValWidth);
    if (widthUsed > renderedBoxWidth) renderedBoxWidth = widthUsed;
    startY += rowGap;
  });

  state.widgetState.metrics.box = activeRows.length ? {
    x: startX,
    y: canvas.height - padding - (activeRows.length * rowGap - (rowGap - (36 * mScale))) + state.widgetState.metrics.offset.y,
    width: renderedBoxWidth,
    height: activeRows.length * rowGap
  } : null;
}

export function collectDefaultSettings() {
  return {
    showOverviewTrack: dom.showOverviewTrackInput.checked,
    showMapBg: dom.showMapBgInput.checked,
    mapBgOpacity: dom.mapBgOpacityRange.value,
    trackScale: dom.trackScaleRange.value,
    trackColor: dom.trackColorInput.value,
    showElevationChart: dom.showElevationChartInput.checked,
    showElevBg: dom.showElevBgInput.checked,
    elevOpacity: dom.elevOpacityRange.value,
    elevScale: dom.elevScaleRange.value,
    elevMarkerColor: dom.elevMarkerColorInput.value,
    elevDistanceBar: dom.elevDistanceBarInput.checked,
    spShowSpeed: dom.spShowSpeedInput.checked,
    spSpeedColor: dom.spSpeedColorInput.value,
    spSpeedMax: dom.spSpeedMaxInput.value,
    spShowPower: dom.spShowPowerInput.checked,
    spPowerColor: dom.spPowerColorInput.value,
    spPowerMax: dom.spPowerMaxInput.value,
    spBg: dom.spBgInput.checked,
    spOpacity: dom.spOpacityRange.value,
    spScale: dom.spScaleRange.value,
    showMetricBg: dom.showMetricBgInput.checked,
    metricBgOpacity: dom.metricBgOpacityRange.value,
    metricsScale: dom.metricsScaleRange.value,
    distanceFormat: dom.distanceFormatSelect.value,
    timerSubseconds: dom.timerSubsecondsSelect.value,
    metricsConfig: state.metricsConfig.map(m => ({ id: m.id, enabled: m.enabled, color: m.color }))
  };
}

export function applyDefaultSettings(preset) {
  if (!preset) return;
  dom.showOverviewTrackInput.checked = preset.showOverviewTrack !== false;
  dom.showMapBgInput.checked = preset.showMapBg !== false;
  if (preset.mapBgOpacity != null) { dom.mapBgOpacityRange.value = preset.mapBgOpacity; dom.mapBgOpacityNum.value = preset.mapBgOpacity; }
  if (preset.trackScale != null) { dom.trackScaleRange.value = preset.trackScale; dom.trackScaleNum.value = preset.trackScale; }
  if (preset.trackColor) dom.trackColorInput.value = preset.trackColor;

  dom.showElevationChartInput.checked = preset.showElevationChart !== false;
  dom.showElevBgInput.checked = preset.showElevBg !== false;
  if (preset.elevOpacity != null) { dom.elevOpacityRange.value = preset.elevOpacity; dom.elevOpacityNum.value = preset.elevOpacity; }
  if (preset.elevScale != null) { dom.elevScaleRange.value = preset.elevScale; dom.elevScaleNum.value = preset.elevScale; }
  if (preset.elevMarkerColor) dom.elevMarkerColorInput.value = preset.elevMarkerColor;
  dom.elevDistanceBarInput.checked = !!preset.elevDistanceBar;

  dom.spShowSpeedInput.checked = !!preset.spShowSpeed;
  if (preset.spSpeedColor) dom.spSpeedColorInput.value = preset.spSpeedColor;
  if (preset.spSpeedMax != null) dom.spSpeedMaxInput.value = preset.spSpeedMax;
  dom.spShowPowerInput.checked = !!preset.spShowPower;
  if (preset.spPowerColor) dom.spPowerColorInput.value = preset.spPowerColor;
  if (preset.spPowerMax != null) dom.spPowerMaxInput.value = preset.spPowerMax;
  dom.spBgInput.checked = preset.spBg !== false;
  if (preset.spOpacity != null) { dom.spOpacityRange.value = preset.spOpacity; dom.spOpacityNum.value = preset.spOpacity; }
  if (preset.spScale != null) { dom.spScaleRange.value = preset.spScale; dom.spScaleNum.value = preset.spScale; }

  dom.showMetricBgInput.checked = preset.showMetricBg !== false;
  if (preset.metricBgOpacity != null) { dom.metricBgOpacityRange.value = preset.metricBgOpacity; dom.metricBgOpacityNum.value = preset.metricBgOpacity; }
  if (preset.metricsScale != null) { dom.metricsScaleRange.value = preset.metricsScale; dom.metricsScaleNum.value = preset.metricsScale; }
  if (preset.distanceFormat != null) dom.distanceFormatSelect.value = preset.distanceFormat;
  if (preset.timerSubseconds != null) dom.timerSubsecondsSelect.value = preset.timerSubseconds;

  if (Array.isArray(preset.metricsConfig)) {
    const ordered = [];
    preset.metricsConfig.forEach(saved => {
      const found = state.metricsConfig.find(m => m.id === saved.id);
      if (found) {
        found.enabled = !!saved.enabled;
        if (saved.color) found.color = saved.color;
        ordered.push(found);
      }
    });
    state.metricsConfig.forEach(m => { if (!ordered.includes(m)) ordered.push(m); });
    state.metricsConfig = ordered;
  }
}

export function registerDefaultStyle() {
  registerStyle({
    id: 'default',
    label: 'Default',
    widgets: ['map', 'metrics', 'elevation', 'speedPower'],
    draw: (f) => drawDefaultStyle(f),
    collectSettings: () => collectDefaultSettings(),
    applySettings: (s) => applyDefaultSettings(s),
    snap: (id, off) => dSnap(id, off),
    clamp: (id, off) => dClamp(id, off),
    defaults: null
  });
}
