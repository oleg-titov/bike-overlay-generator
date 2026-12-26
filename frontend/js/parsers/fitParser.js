import { state } from '../state.js';
import { FitDecoder } from './fitDecoder.js';
import {
  getDistanceMeters,
  smoothSpeeds,
  computeMovingTime,
  computeElevationGainAndGrade,
  computeLapIndices,
  projectToMapArea
} from './trackProcessor.js';

export async function parseFIT(buffer) {
  const data = await FitDecoder.parse(buffer);
  let points = [];
  let totalDist = 0;
  state.hasPower = false;
  state.hasHr = false;
  state.hasCadence = false;
  state.hasGears = false;
  state.hasAltitude = false;

  const records = data.records || [];

  records.forEach((r, i) => {
    if (r.position_lat !== undefined && r.position_long !== undefined) {
      const lat = r.position_lat;
      const lon = r.position_long;
      const time = r.timestamp ? r.timestamp : i;
      const hr = r.heart_rate || 0;
      const cad = r.cadence || 0;
      const power = r.power || 0;
      const altitude = (r.altitude !== undefined) ? r.altitude : null;

      if (hr > 0) state.hasHr = true;
      if (cad > 0) state.hasCadence = true;
      if (power > 0) state.hasPower = true;
      if (altitude != null) state.hasAltitude = true;

      let dist = r.distance !== undefined ? r.distance / 1000 : 0;
      let speed = r.speed !== undefined ? r.speed : 0;

      if (points.length > 0) {
        const prev = points[points.length - 1];
        const dMeters = getDistanceMeters(prev.lat, prev.lon, lat, lon);

        if (dist === 0) {
          if (dMeters >= 0.5) totalDist += dMeters;
          dist = totalDist / 1000;
        } else {
          totalDist = dist * 1000;
        }

        if (speed === 0) {
          const dt = time - prev.time;
          speed = (dt > 0 && dMeters >= 0.5) ? (dMeters / dt) * 3.6 : 0;
        }
      }

      points.push({
        lat, lon, time, speed,
        distance: dist,
        power, hr, cadence: cad,
        altitude
      });
    }
  });

  if (points.length === 0) {
    throw new Error("В FIT-файле не найдено записей с GPS-координатами.");
  }

  smoothSpeeds(points, 5);
  computeMovingTime(points);
  computeElevationGainAndGrade(points);
  state.lapStartIndices = computeLapIndices(points, data.laps || []);

  const gearEvs = data.gearEvents || [];
  if (gearEvs.length > 0) {
    state.hasGears = true;
    const sorted = [...gearEvs].sort((a, b) => a.timestamp - b.timestamp);
    let gIdx = 0;
    let curFrontNum = null, curFrontTeeth = null, curRearNum = null, curRearTeeth = null;

    points.forEach(p => {
      while (gIdx < sorted.length && sorted[gIdx].timestamp <= p.time) {
        const ev = sorted[gIdx];
        curFrontNum = ev.frontGearNum;
        curFrontTeeth = ev.frontGearTeeth;
        curRearNum = ev.rearGearNum;
        curRearTeeth = ev.rearGearTeeth;
        gIdx++;
      }
      p.frontGearNum = curFrontNum;
      p.frontGearTeeth = curFrontTeeth;
      p.rearGearNum = curRearNum;
      p.rearGearTeeth = curRearTeeth;
    });

    const fMap = new Map();
    const rMap = new Map();
    sorted.forEach(ev => {
      if (ev.frontGearNum != null && ev.frontGearTeeth != null) fMap.set(ev.frontGearNum, ev.frontGearTeeth);
      if (ev.rearGearNum != null && ev.rearGearTeeth != null) rMap.set(ev.rearGearNum, ev.rearGearTeeth);
    });
    state.frontGearSet = [...fMap.entries()].map(([num, teeth]) => ({ num, teeth })).sort((a, b) => a.num - b.num);
    state.rearGearSet = [...rMap.entries()].map(([num, teeth]) => ({ num, teeth })).sort((a, b) => a.num - b.num);
  }

  state.rawTrackPoints = points;
  projectToMapArea();
}
