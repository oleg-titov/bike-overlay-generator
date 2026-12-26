import { state, dom } from '../state.js';

export const HR_ZONE_COLORS = ['#00bcd4', '#4caf50', '#ffeb3b', '#ff9800', '#f44336'];

export function getHrZoneColor(hr) {
  if (!hr) return null;
  const z1 = (dom.z1MaxInput && parseInt(dom.z1MaxInput.value)) ? parseInt(dom.z1MaxInput.value) : 114;
  const z2 = (dom.z2MaxInput && parseInt(dom.z2MaxInput.value)) ? parseInt(dom.z2MaxInput.value) : 133;
  const z3 = (dom.z3MaxInput && parseInt(dom.z3MaxInput.value)) ? parseInt(dom.z3MaxInput.value) : 152;
  const z4 = (dom.z4MaxInput && parseInt(dom.z4MaxInput.value)) ? parseInt(dom.z4MaxInput.value) : 171;

  if (hr < z1) return HR_ZONE_COLORS[0];
  if (hr < z2) return HR_ZONE_COLORS[1];
  if (hr < z3) return HR_ZONE_COLORS[2];
  if (hr < z4) return HR_ZONE_COLORS[3];
  return HR_ZONE_COLORS[4];
}

export function resetProgressPath() {
  state.progressPath = new Path2D();
  state.progressPathIndex = -1;
}

export function formatTime(seconds, decimals) {
  const dec = Math.max(0, Math.min(3, decimals | 0));
  const safe = Math.max(0, seconds + 1e-6);
  const scale = Math.pow(10, dec);
  const totalTicks = Math.floor(safe * scale);
  const wholeSeconds = Math.floor(totalTicks / scale);
  const fracTicks = totalTicks % scale;

  const h = Math.floor(wholeSeconds / 3600);
  const m = Math.floor((wholeSeconds % 3600) / 60);
  const s = wholeSeconds % 60;

  let base = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  if (h > 0) {
    base = `${h.toString().padStart(2, '0')}:${base}`;
  }

  if (dec > 0) {
    base += `.${fracTicks.toString().padStart(dec, '0')}`;
  }

  return base;
}

export function formatTimeOfDay(timestampSec) {
  if (!timestampSec) return '--:--:--';
  const d = new Date(timestampSec * 1000);
  const h = d.getHours().toString().padStart(2, '0');
  const m = d.getMinutes().toString().padStart(2, '0');
  const s = d.getSeconds().toString().padStart(2, '0');
  return `${h}:${m}:${s}`;
}
