import { state, dom } from '../state.js';
import { resetProgressPath } from '../styles/drawUtils.js';

export function renderLapMarkers() {
  if (!dom.lapMarkersDatalist) return;
  dom.lapMarkersDatalist.innerHTML = '';
  state.lapStartIndices.forEach(idx => {
    const opt = document.createElement('option');
    opt.value = idx;
    dom.lapMarkersDatalist.appendChild(opt);
  });
}

export function getDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function projectToMapArea() {
  if (!state.rawTrackPoints.length) return;

  const resScale = dom.canvas.height / 720;
  const scaleFactor = parseFloat(dom.trackScaleRange.value) * resScale;
  const padding = 30 * resScale;
  const maxMapWidth = 400 * scaleFactor;
  const maxMapHeight = 220 * scaleFactor;

  let minLat = Infinity, maxLat = -Infinity;
  let minLon = Infinity, maxLon = -Infinity;

  state.rawTrackPoints.forEach(p => {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  });

  const latRange = maxLat - minLat || 0.0001;
  const lonRange = maxLon - minLon || 0.0001;

  const innerPadding = 25 * scaleFactor;
  const availWidth = maxMapWidth - innerPadding * 2;
  const availHeight = maxMapHeight - innerPadding * 2;

  const scale = Math.min(availWidth / lonRange, availHeight / latRange);

  const trackWidth = lonRange * scale;
  const trackHeight = latRange * scale;

  const mapWidth = trackWidth + innerPadding * 2;
  const mapHeight = trackHeight + innerPadding * 2;

  const mapBox = {
    x: dom.canvas.width - mapWidth - padding,
    y: padding,
    width: mapWidth,
    height: mapHeight
  };

  const offsetX = mapBox.x + innerPadding;
  const offsetY = mapBox.y + innerPadding;

  state.mapBounds = {
    mapX: mapBox.x,
    mapY: mapBox.y,
    mapWidth,
    mapHeight,
    trackX: offsetX,
    trackY: offsetY,
    trackWidth,
    trackHeight,
    scaleFactor
  };

  state.trackPoints = state.rawTrackPoints.map(p => ({
    ...p,
    canvasX: offsetX + (p.lon - minLon) * scale,
    canvasY: offsetY + trackHeight - (p.lat - minLat) * scale
  }));

  state.staticTrackPath = new Path2D();
  state.trackPoints.forEach((pt, i) => {
    if (i === 0) state.staticTrackPath.moveTo(pt.canvasX, pt.canvasY);
    else state.staticTrackPath.lineTo(pt.canvasX, pt.canvasY);
  });
  resetProgressPath();

  renderLapMarkers();
}

export function smoothSpeeds(points, windowSize = 5) {
  if (points.length === 0) return;
  const raw = points.map(p => p.speed);
  const half = Math.floor(windowSize / 2);
  for (let i = 0; i < points.length; i++) {
    let sum = 0, count = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(points.length - 1, i + half); j++) {
      sum += raw[j];
      count++;
    }
    points[i].speed = sum / count;
  }
}

export function computeMovingTime(points, speedThresholdKmh = 1, maxGapSec = 30) {
  let movingSec = 0;
  for (let i = 0; i < points.length; i++) {
    if (i > 0) {
      const dt = points[i].time - points[i - 1].time;
      if (points[i].speed > speedThresholdKmh && dt > 0 && dt <= maxGapSec) {
        movingSec += dt;
      }
    }
    points[i].movingTime = movingSec;
  }
}

// Расчёт набора высоты с гистерезисом по состоянию (подъём/спуск):
// - Предыдущая проверка `diff > 0.5` между соседними 1-секундными точками
//   отбрасывала плавные подъёмы (шаг барометра FIT обычно 0.2 м/с).
// - Гистерезис с порогом 1.5 м отфильтровывает мелкий дребезг датчика высоты,
//   но полностью учитывает плавные подъёмы и плавно обновляет набор в реальном времени.
export function computeElevationGainAndGrade(points, hysteresisMeters = 1.5) {
  let gain = 0;
  let minAlt = Infinity;
  let maxAlt = -Infinity;

  // 0 = начальное состояние, 1 = подтверждённый подъём, -1 = подтверждённый спуск
  let trend = 0;
  let lowAlt = null;
  let highAlt = null;

  for (let i = 0; i < points.length; i++) {
    const alt = points[i].altitude;
    if (alt != null) {
      if (alt < minAlt) minAlt = alt;
      if (alt > maxAlt) maxAlt = alt;

      if (lowAlt === null) {
        lowAlt = alt;
        highAlt = alt;
      } else if (trend === 0) {
        if (alt < lowAlt) lowAlt = alt;
        if (alt > highAlt) highAlt = alt;
        if (alt - lowAlt >= hysteresisMeters) {
          gain += (alt - lowAlt);
          highAlt = alt;
          trend = 1;
        } else if (highAlt - alt >= hysteresisMeters) {
          lowAlt = alt;
          trend = -1;
        }
      } else if (trend === 1) {
        if (alt > highAlt) {
          gain += (alt - highAlt);
          highAlt = alt;
        } else if (highAlt - alt >= hysteresisMeters) {
          lowAlt = alt;
          trend = -1;
        }
      } else {
        if (alt < lowAlt) {
          lowAlt = alt;
        } else if (alt - lowAlt >= hysteresisMeters) {
          gain += (alt - lowAlt);
          highAlt = alt;
          trend = 1;
        }
      }
    }
    points[i].elevGain = gain;

    let grade = 0;
    if (i > 0 && points[i].altitude != null) {
      let prevIdx = i - 1;
      while (prevIdx > 0 && (points[i].distance - points[prevIdx].distance) * 1000 < 25) {
        prevIdx--;
      }
      const distDiffMeters = (points[i].distance - points[prevIdx].distance) * 1000;
      const altDiffMeters = points[i].altitude - points[prevIdx].altitude;
      if (distDiffMeters > 5 && points[prevIdx].altitude != null) {
        grade = (altDiffMeters / distDiffMeters) * 100;
      }
    }
    points[i].grade = Math.max(-30, Math.min(30, grade));
  }

  state.minAltitude = minAlt !== Infinity ? minAlt : 0;
  state.maxAltitude = maxAlt !== -Infinity ? maxAlt : 100;
  if (state.maxAltitude === state.minAltitude) state.maxAltitude += 10;
}

export function computeLapIndices(points, laps) {
  if (!laps || laps.length === 0) return [];
  return laps
    .map(lap => points.findIndex(p => p.time >= lap.startTime))
    .filter(idx => idx > 0);
}
