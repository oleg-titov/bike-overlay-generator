import { state } from '../state.js';
import {
  getDistanceMeters,
  smoothSpeeds,
  computeMovingTime,
  computeElevationGainAndGrade,
  projectToMapArea
} from './trackProcessor.js';

export function parseGPX(xmlText) {
  const xmlDoc = new DOMParser().parseFromString(xmlText, "text/xml");
  const trkpts = xmlDoc.querySelectorAll("trkpt");

  let points = [];
  let totalDist = 0;
  state.hasPower = false;
  state.hasHr = false;
  state.hasCadence = false;
  state.hasGears = false;
  state.hasAltitude = false;

  trkpts.forEach((pt, i) => {
    const lat = parseFloat(pt.getAttribute("lat"));
    const lon = parseFloat(pt.getAttribute("lon"));
    const timeStr = pt.querySelector("time")?.textContent;
    const time = timeStr ? new Date(timeStr).getTime() / 1000 : i;

    const hr = parseInt(pt.querySelector("hr, ns3\\:hr")?.textContent || 0);
    const cad = parseInt(pt.querySelector("cad, ns3\\:cad")?.textContent || 0);
    const power = parseInt(pt.querySelector("power")?.textContent || 0);
    const eleStr = pt.querySelector("ele")?.textContent;
    const altitude = (eleStr !== undefined && eleStr !== null && eleStr !== '') ? parseFloat(eleStr) : null;

    if (hr > 0) state.hasHr = true;
    if (cad > 0) state.hasCadence = true;
    if (power > 0) state.hasPower = true;
    if (altitude != null && !isNaN(altitude)) state.hasAltitude = true;

    let speed = 0;
    if (points.length > 0) {
      const prev = points[points.length - 1];
      const dist = getDistanceMeters(prev.lat, prev.lon, lat, lon);
      const dt = time - prev.time;
      if (dist >= 0.5) {
        totalDist += dist;
        speed = dt > 0 ? (dist / dt) * 3.6 : 0;
      } else {
        speed = 0;
      }
    }

    points.push({
      lat, lon, time, speed,
      distance: totalDist / 1000,
      power, hr, cadence: cad,
      altitude: (altitude != null && !isNaN(altitude)) ? altitude : null
    });
  });

  smoothSpeeds(points, 5);
  computeMovingTime(points);
  computeElevationGainAndGrade(points);
  state.lapStartIndices = [];
  state.frontGearSet = [];
  state.rearGearSet = [];

  state.rawTrackPoints = points;
  projectToMapArea();
}
