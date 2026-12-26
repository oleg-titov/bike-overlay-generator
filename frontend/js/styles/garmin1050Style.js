import { state, dom } from '../state.js';
import { registerStyle, drawFrame, hitWidget, widgetsFromSaved } from './registry.js';
import { getHrZoneColor, formatTime, formatTimeOfDay } from './drawUtils.js';
import { syncInputs } from '../ui/settingsPanel.js';

// ===================== Стиль "Garmin EDGE 1050" =====================
// Макет задан в единицах дизайна 1920x1080 (из HTML-макета). Положение блоков
// привязано к краям холста (left/right, top/bottom), смещения от перетаскивания
// хранятся в единицах дизайна, поэтому не зависят от разрешения экспорта.
// Размеры внутри карточки выражены через u (пикселей на единицу дизайна с учётом
// размера карточки), так что содержимое масштабируется вместе с ней.
// Разделы (метрики / карта / высота) имеют свои фон, прозрачность и масштаб, как в Default.
const G_FONT = '"Segoe UI", Arial, Helvetica, sans-serif';
const G_GRID = 10;
const G_SNAP = 10;
const G_LAYOUT = {
  speed:     { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 20,  dy: 230, w: 140, h: 90 },
  power:     { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 180, dy: 230, w: 140, h: 90 },
  gear:      { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 340, dy: 230, w: 140, h: 90 },
  heartRate: { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 20,  dy: 120, w: 140, h: 90 },
  cadence:   { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 180, dy: 120, w: 140, h: 90 },
  timer:     { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 20,  dy: 340, w: 140, h: 90 },
  distance:  { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 180, dy: 340, w: 140, h: 90 },
  timeOfDay: { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 340, dy: 340, w: 140, h: 90 },
  moving:    { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 500, dy: 340, w: 140, h: 90 },
  altitude:  { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 20,  dy: 450, w: 140, h: 90 },
  ascent:    { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 180, dy: 450, w: 140, h: 90 },
  grade:     { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 340, dy: 450, w: 140, h: 90 },
  gearViz:   { grp: 'metrics',   ax: 'left',  ay: 'bottom', dx: 340, dy: 120, w: 260, h: 90, portrait: { dx: 20, dy: 340 } },
  map:       { grp: 'map',       ax: 'right', ay: 'top',    dx: 20,  dy: 20,  w: 260, h: 180 },
  elevation: { grp: 'elevation', ax: 'right', ay: 'bottom', dx: 20,  dy: 20,  w: 410, h: 240 }
};
// Масштаб раздела растягивает раскладку вокруг его опорной точки (origin), поля от края холста не меняются
const G_GROUPS = { metrics: { origin: { x: 20, y: 120 } }, map: { origin: { x: 20, y: 20 } }, elevation: { origin: { x: 20, y: 20 } } };
// Размер по умолчанию: карточки метрик и профиль высот +20%, карта +50% относительно макета. Это встроенный
// коэффициент раздела; ползунок «Размер» (по умолчанию 1) умножает размер поверх него.
const G_BASE_SCALE = { metrics: 1.2, map: 1.5, elevation: 1.2 };
const G_IDS = ['gearViz', 'gear', 'cadence', 'heartRate', 'power', 'speed', 'timer', 'distance', 'timeOfDay', 'moving',
  'altitude', 'ascent', 'grade', 'elevation', 'map']; // порядок = приоритет хит-теста

const GC = {};
const G_CHECKS = ['gShowSpeed', 'gShowPower', 'gShowHr', 'gShowCadence', 'gShowGear', 'gShowGearViz', 'gShowTimer', 'gShowDistance',
  'gShowMoving', 'gShowTimeOfDay', 'gShowAltitude', 'gShowAscent', 'gShowGrade', 'gMBg',
  'gShowMap', 'gMapBg', 'gShowElev', 'gElevBg', 'gElevGrade', 'gElevAltitude', 'gElevAscent', 'gElevMinMax',
  'gElevProfile', 'gElevDistance', 'gElevProgress', 'gElevHideTitle'];
const G_VALUES = ['gSpeedColor', 'gPowerColor', 'gHrColor', 'gCadenceColor', 'gDistanceColor', 'gAltitudeColor',
  'gAscentColor', 'gGearColor', 'gGearChain', 'gGearCogs', 'gMOpacityRange', 'gMScaleRange', 'gMapTrackColor', 'gMapMarkerColor', 'gMapOpacityRange',
  'gMapScaleRange', 'gElevAccent', 'gElevOpacityRange', 'gElevScaleRange'];
const G_PAIRS = [['gMOpacityRange', 'gMOpacityNum'], ['gMScaleRange', 'gMScaleNum'], ['gMapOpacityRange', 'gMapOpacityNum'],
  ['gMapScaleRange', 'gMapScaleNum'], ['gElevOpacityRange', 'gElevOpacityNum'], ['gElevScaleRange', 'gElevScaleNum']];
G_CHECKS.concat(G_VALUES, G_PAIRS.map(p => p[1])).forEach(id => { GC[id] = document.getElementById(id); });

function collectGarminSettings() {
  const o = {};
  G_CHECKS.forEach(id => { o[id] = GC[id].checked; });
  G_VALUES.forEach(id => { o[id] = GC[id].value; });
  return o;
}

function applyGarminSettings(s) {
  if (!s) return;
  // Миграция настроек Шага 2: общий фон и прозрачность стали отдельными у метрик и высоты
  if (s.gBg != null && s.gMBg == null) { GC.gMBg.checked = !!s.gBg; GC.gElevBg.checked = !!s.gBg; }
  if (s.gBgOpacityRange != null && s.gMOpacityRange == null) { GC.gMOpacityRange.value = s.gBgOpacityRange; GC.gElevOpacityRange.value = s.gBgOpacityRange; }
  G_CHECKS.forEach(id => { if (s[id] != null) GC[id].checked = !!s[id]; });
  G_VALUES.forEach(id => { if (s[id] != null) GC[id].value = s[id]; });
  G_PAIRS.forEach(([r, n]) => { GC[n].value = GC[r].value; });
}

function gGroupBg(grp) {
  if (grp === 'metrics') return { on: GC.gMBg.checked, op: parseFloat(GC.gMOpacityRange.value) / 100 };
  if (grp === 'map') return { on: GC.gMapBg.checked, op: parseFloat(GC.gMapOpacityRange.value) / 100 };
  return { on: GC.gElevBg.checked, op: parseFloat(GC.gElevOpacityRange.value) / 100 };
}

function gScale(id) {
  const g = G_LAYOUT[id].grp;
  const v = parseFloat(g === 'metrics' ? GC.gMScaleRange.value : g === 'map' ? GC.gMapScaleRange.value : GC.gElevScaleRange.value);
  return (v > 0 ? v : 1) * G_BASE_SCALE[g];
}

// Масштаб дизайн -> пиксели: по площади, чтобы при другом соотношении сторон
// (например, вертикальное видео) карточки не становились гигантскими или крошечными.
function gDesign() {
  const k = Math.sqrt((dom.canvas.width * dom.canvas.height) / (1920 * 1080));
  return { k, w: dom.canvas.width / k, h: dom.canvas.height / k, portrait: dom.canvas.height > dom.canvas.width };
}

// Размер карточки без масштаба раздела (его меняет пользователь за края/углы) и с масштабом
// Минимальный размер карточки = её базовый размер: при уменьшении карточки шрифт не уменьшается,
// а чтобы текст не вылезал за края, меньше базового размера карточку сделать нельзя (на карте нет текста).
function gMinSize(id) {
  const L = G_LAYOUT[id];
  return id === 'map' ? { w: 0.35 * L.w, h: 0.35 * L.h } : { w: L.w, h: L.h };
}

function gBaseSize(id) {
  const raw = state.widgetState[id].size || { w: G_LAYOUT[id].w, h: G_LAYOUT[id].h }, m = gMinSize(id);
  return { w: Math.max(raw.w, m.w), h: Math.max(raw.h, m.h) }; // и сохранённые ранее меньшие размеры подтягиваются к минимуму
}

function gEffSize(id) {
  if (id === 'elevation') { const g = gElevGeom(); return { w: g.w, h: g.h }; }
  const b = gBaseSize(id), s = gScale(id);
  return { w: b.w * s, h: b.h * s };
}

// Левый верхний угол карточки без смещения от перетаскивания (единицы дизайна)
function gBasePos(id, D) {
  const L = G_LAYOUT[id], s = gScale(id), O = G_GROUPS[L.grp].origin, sz = gEffSize(id);
  const P = (D.portrait && L.portrait) || L; // в портретной ориентации у блока может быть своё положение по умолчанию
  const dx = O.x + (P.dx - O.x) * s, dy = O.y + (P.dy - O.y) * s;
  return { x: L.ax === 'left' ? dx : D.w - dx - sz.w, y: L.ay === 'top' ? dy : D.h - dy - sz.h };
}

function gRect(id, D) {
  const sz = gEffSize(id), b = gBasePos(id, D), o = state.widgetState[id].offset;
  return { x: (b.x + o.x) * D.k, y: (b.y + o.y) * D.k, w: sz.w * D.k, h: sz.h * D.k };
}

// Границы блока в том же формате {x,y,width,height}, что и у стиля Default (хит-тест читает width/height)
function gBoxOf(r) { return { x: r.x, y: r.y, width: r.w, height: r.h }; }

function gUnit(id, D) {
  if (id === 'elevation') return D.k * gElevGeom().cs;
  const sz = gEffSize(id), L = G_LAYOUT[id];
  return D.k * Math.min(sz.w / L.w, sz.h / L.h);
}

// Привязка значения к сетке 10 и краям соседних карточек (порог 10), в единицах дизайна
function gSnapValue(id, v, axis, D) {
  let r = Math.round(v / G_GRID) * G_GRID;
  G_IDS.forEach(oid => {
    if (oid === id) return;
    const b = state.widgetState[oid].box;
    if (!b) return;
    const a0 = (axis === 'x' ? b.x : b.y) / D.k, a1 = a0 + (axis === 'x' ? b.width : b.height) / D.k;
    if (Math.abs(r - a0) < G_SNAP) r = a0;
    else if (Math.abs(r - a1) < G_SNAP) r = a1;
  });
  return r;
}

// Примагничивание при перемещении: как в макете (левый/верхний край и правый/нижний к краям соседей)
function gSnap(id, off) {
  const D = gDesign(), base = gBasePos(id, D), sz = gEffSize(id);
  let left = Math.round((base.x + off.x) / G_GRID) * G_GRID;
  let top = Math.round((base.y + off.y) / G_GRID) * G_GRID;
  G_IDS.forEach(oid => {
    if (oid === id) return;
    const b = state.widgetState[oid].box;
    if (!b) return;
    const x0 = b.x / D.k, y0 = b.y / D.k, x1 = x0 + b.width / D.k, y1 = y0 + b.height / D.k;
    if (Math.abs(left - x0) < G_SNAP) left = x0;
    else if (Math.abs(left - x1) < G_SNAP) left = x1;
    else if (Math.abs(left + sz.w - x0) < G_SNAP) left = x0 - sz.w;
    else if (Math.abs(left + sz.w - x1) < G_SNAP) left = x1 - sz.w;
    if (Math.abs(top - y0) < G_SNAP) top = y0;
    else if (Math.abs(top - y1) < G_SNAP) top = y1;
    else if (Math.abs(top + sz.h - y0) < G_SNAP) top = y0 - sz.h;
    else if (Math.abs(top + sz.h - y1) < G_SNAP) top = y1 - sz.h;
  });
  return { x: left - base.x, y: top - base.y };
}

// Карточка не должна уходить за границы кадра (единицы дизайна); карточка больше кадра прижимается к левому/верхнему краю
function gClamp(id, off) {
  const D = gDesign(), base = gBasePos(id, D), sz = gEffSize(id);
  const left = Math.max(0, Math.min(base.x + off.x, D.w - sz.w));
  const top = Math.max(0, Math.min(base.y + off.y, D.h - sz.h));
  return { x: left - base.x, y: top - base.y };
}

// Задаёт абсолютный прямоугольник карточки (единицы дизайна): пересчитывает размер и смещение
function gSetAbsRect(id, D, x, y, w, h) {
  const s = gScale(id);
  state.widgetState[id].size = { w: w / s, h: h / s };
  const b = gBasePos(id, D); // зависит от нового размера
  state.widgetState[id].offset = { x: x - b.x, y: y - b.y };
}

// --- Изменение размера: зоны у краёв/углов, курсоры, перетаскивание ---
let gHoverId = null;

function gZone(id, pt) {
  const b = state.widgetState[id].box;
  if (!b) return null;
  const r = dom.canvas.getBoundingClientRect();
  const t = 9 * (dom.canvas.width / r.width); // ширина зоны захвата ~9 css-пикселей
  const dl = pt.x - b.x, dr = b.x + b.width - pt.x, dt = pt.y - b.y, db = b.y + b.height - pt.y;
  const h = Math.min(dl, dr) < t ? (dl < dr ? 'l' : 'r') : '';
  const v = Math.min(dt, db) < t ? (dt < db ? 't' : 'b') : '';
  return (h || v) ? { h, v } : null;
}

function gCursor(z) {
  if (!z) return null;
  if (z.h && z.v) return ((z.h === 'l') === (z.v === 't')) ? 'nwse-resize' : 'nesw-resize';
  return z.h ? 'ew-resize' : 'ns-resize';
}

function gHover(pt) {
  const id = hitWidget(pt);
  if (id !== gHoverId) {
    gHoverId = id;
    if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
  }
  return id ? gCursor(gZone(id, pt)) : null;
}

function gResizeStart(pt) {
  const id = hitWidget(pt);
  if (!id) return null;
  const z = gZone(id, pt);
  if (!z) return null;
  const D = gDesign(), sz = gEffSize(id), b = gBasePos(id, D), o = state.widgetState[id].offset;
  return { id, zone: z, startPt: { x: pt.x, y: pt.y }, rect: { x: b.x + o.x, y: b.y + o.y, w: sz.w, h: sz.h }, cursor: gCursor(z) };
}

function gResizeMove(rs, pt, alt) {
  const D = gDesign(), id = rs.id, z = rs.zone;
  const dx = (pt.x - rs.startPt.x) / D.k, dy = (pt.y - rs.startPt.y) / D.k;
  let x0 = rs.rect.x, y0 = rs.rect.y, x1 = x0 + rs.rect.w, y1 = y0 + rs.rect.h;
  if (z.h === 'l') x0 += dx; else if (z.h === 'r') x1 += dx;
  if (z.v === 't') y0 += dy; else if (z.v === 'b') y1 += dy;
  if (!alt) {
    if (z.h === 'l') x0 = gSnapValue(id, x0, 'x', D); else if (z.h === 'r') x1 = gSnapValue(id, x1, 'x', D);
    if (z.v === 't') y0 = gSnapValue(id, y0, 'y', D); else if (z.v === 'b') y1 = gSnapValue(id, y1, 'y', D);
  }
  x0 = Math.max(0, x0); x1 = Math.min(D.w, x1); y0 = Math.max(0, y0); y1 = Math.min(D.h, y1); // границы кадра
  if (id === 'elevation') { gResizeElevation(D, rs, x0, y0, x1, y1); return; }
  const mn = gMinSize(id), sg = gScale(id), minW = mn.w * sg, minH = mn.h * sg;
  if (x1 - x0 < minW) { if (z.h === 'l') x0 = x1 - minW; else x1 = x0 + minW; }
  if (y1 - y0 < minH) { if (z.v === 't') y0 = y1 - minH; else y1 = y0 + minH; }
  gSetAbsRect(id, D, x0, y0, x1 - x0, y1 - y0);
  state.widgetState[id].offset = gClamp(id, state.widgetState[id].offset);
}

// Рамка и маркеры изменения размера — только в превью (во время экспорта не рисуются)
function gDrawHandles(b, D, active) {
  const ctx = dom.ctx;
  const lw = Math.max(active ? 2 : 1.5, (active ? 2 : 1.5) * D.k);
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.width, b.height, 12 * D.k);
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#00d9ff';
  ctx.stroke();
  const hs = Math.max(6, 6 * D.k);
  const xs = [b.x, b.x + b.width / 2, b.x + b.width], ys = [b.y, b.y + b.height / 2, b.y + b.height];
  ctx.fillStyle = '#ffffff';
  xs.forEach((x, i) => ys.forEach((y, j) => {
    if (i === 1 && j === 1) return;
    ctx.fillRect(x - hs / 2, y - hs / 2, hs, hs);
    ctx.strokeRect(x - hs / 2, y - hs / 2, hs, hs);
  }));
}

// Максимумы из файла для шкал карточек (кэш на загруженный файл)
let gMaxCache = null;

function gMaxima() {
  if (gMaxCache && gMaxCache.src === state.rawTrackPoints) return gMaxCache;
  let s = 0, pw = 0, hr = 0, cad = 0;
  for (const pt of state.rawTrackPoints) {
    if (pt.speed > s) s = pt.speed;
    if ((pt.power || 0) > pw) pw = pt.power;
    if ((pt.hr || 0) > hr) hr = pt.hr;
    if ((pt.cadence || 0) > cad) cad = pt.cadence;
  }
  gMaxCache = {
    src: state.rawTrackPoints,
    speed: Math.max(1, s),
    power: Math.max(1, pw),
    hr: Math.max(1, hr),
    cadence: Math.max(1, cad),
    gain: Math.max(1, state.rawTrackPoints[state.rawTrackPoints.length - 1].elevGain || 0)
  };
  return gMaxCache;
}

function gFont(weight, px) { return `${weight} ${px}px ${G_FONT}`; }

// Текст с межбуквенным интервалом (как letter-spacing в макете); без поддержки
// ctx.letterSpacing рисуем по символам. Выравнивание считаем сами.
function gSpacedText(text, x, y, spacing, align) {
  const ctx = dom.ctx;
  ctx.textAlign = 'left';
  const hasLS = 'letterSpacing' in ctx;
  if (hasLS) ctx.letterSpacing = '0px';
  const total = ctx.measureText(text).width + spacing * text.length;
  const x0 = align === 'center' ? x - total / 2 : x;
  if (hasLS) {
    ctx.letterSpacing = spacing + 'px';
    ctx.fillText(text, x0, y);
    ctx.letterSpacing = '0px';
  } else {
    let cx = x0;
    for (const ch of text) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; }
  }
}

// Подгоняет размер шрифта, чтобы текст влез в maxW (число не вылезет за край карточки)
function gFitPx(text, weight, px, maxW) {
  dom.ctx.font = gFont(weight, px);
  const w = dom.ctx.measureText(text).width;
  return (w > maxW && w > 0) ? px * maxW / w : px;
}

function gPanel(r, u, bg) {
  if (!bg.on) return;
  const ctx = dom.ctx;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 12 * u);
  ctx.fillStyle = `rgba(0, 0, 0, ${bg.op})`;
  ctx.fill();
  const lw = Math.max(1, u);
  ctx.beginPath();
  ctx.roundRect(r.x + lw / 2, r.y + lw / 2, r.w - lw, r.h - lw, 12 * u - lw / 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = lw;
  ctx.stroke();
}

function gHeader(r, u, text) {
  const ctx = dom.ctx;
  ctx.font = gFont(400, 10 * u);
  ctx.fillStyle = '#9aa7b3';
  gSpacedText(text.toUpperCase(), r.x + 11 * u, r.y + 18 * u, 1.2 * u, 'left');
}

function gVBar(r, u, frac, color) {
  const ctx = dom.ctx;
  const bx = r.x + r.w - 15 * u, by = r.y + 9 * u, bw = 6 * u, bh = r.h - 18 * u;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, bw / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  const fh = bh * Math.max(0, Math.min(1, frac));
  if (fh > 0) {
    ctx.beginPath();
    ctx.roundRect(bx, by + bh - fh, bw, fh, Math.min(bw / 2, fh / 2));
    ctx.fillStyle = color;
    ctx.fill();
  }
}

// Карточка метрики: заголовок, крупное значение, единица и вертикальная шкала справа
function gMetricCard(r, u, bg, o) {
  const ctx = dom.ctx;
  gPanel(r, u, bg);
  gHeader(r, u, o.title);
  const px = gFitPx(o.value, 800, 28 * u, r.w - ((o.frac != null && o.color) ? 34 : 26) * u);
  ctx.font = gFont(800, px);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText(o.value, r.x + 13 * u, r.y + 52 * u);
  if (o.unit) {
    ctx.font = gFont(400, 11 * u);
    ctx.fillStyle = '#9aa7b3';
    ctx.textAlign = 'left';
    ctx.fillText(o.unit, r.x + 13 * u, r.y + 70 * u);
  }
  if (o.frac != null && o.color) gVBar(r, u, o.frac, o.color);
}

// --- Блок передач: столбики звёзд слева, текущая передача по центру, столбики кассеты справа ---
// Нумерация в данных идёт от лёгкой передачи к тяжёлой (у звёзд №1 = самая маленькая, у кассеты
// №1 = самая большая), поэтому зубья в настройках можно вводить в любом порядке: сортируем сами.
// Пустое поле — набор из данных заезда (только то, что реально включалось).
function gGearLists() {
  const parse = (s) => (s || '').split(/[^0-9]+/).map(Number).filter(n => n > 0);
  let chain = parse(GC.gGearChain.value), cogs = parse(GC.gGearCogs.value);
  if (!chain.length) chain = state.frontGearSet.map(g => g.teeth);
  if (!cogs.length) cogs = state.rearGearSet.map(g => g.teeth);
  return { chain: [...new Set(chain)].sort((a, b) => a - b), cogs: [...new Set(cogs)].sort((a, b) => b - a) };
}

function gTopBar(x, base, w, h, color, u) {
  const ctx = dom.ctx;
  const r = Math.min(1.6 * u, w / 2);
  ctx.beginPath();
  ctx.roundRect(x, base - h, w, h, [r, r, 0, 0]);
  ctx.fillStyle = color;
  ctx.fill();
}

function gGearViz(r, u, bg, p) {
  const ctx = dom.ctx;
  gPanel(r, u, bg);
  gHeader(r, u, 'Gear');
  const L = gGearLists();
  const fi = L.chain.indexOf(p.frontGearTeeth), ri = L.cogs.indexOf(p.rearGearTeeth);
  const accent = GC.gGearColor.value, off = 'rgba(255, 255, 255, 0.2)';
  const base = r.y + 78 * u;

  // ведущие звёзды — слева; чем больше зубьев, тем выше столбик
  const BW = 4.8 * u, FG = 2.4 * u, fx0 = r.x + 17 * u, nF = L.chain.length;
  const fMin = Math.min(...L.chain), fMax = Math.max(...L.chain);
  L.chain.forEach((t, i) => {
    const h = (nF > 1 && fMax > fMin ? 30 + (t - fMin) / (fMax - fMin) * 24 : 42) * u;
    gTopBar(fx0 + i * (BW + FG), base, BW, h, i === fi ? accent : off, u);
  });
  const frontEnd = fx0 + nF * BW + (nF - 1) * FG;

  // кассета — справа, от большой шестерни к малой (правее = тяжелее)
  const nC = L.cogs.length, cEnd = r.x + r.w - 13 * u, cg = 3 * u;
  const cw = Math.min(8 * u, (91 * u - cg * (nC - 1)) / nC);
  const cx0 = cEnd - (nC * cw + (nC - 1) * cg);
  const tMin = Math.min(...L.cogs), tMax = Math.max(...L.cogs);
  L.cogs.forEach((t, i) => {
    const h = (16 + (tMax === tMin ? 0.5 : (t - tMin) / (tMax - tMin)) * 40) * u;
    gTopBar(cx0 + i * (cw + cg), base, cw, h, i === ri ? accent : off, u);
  });

  // текущая передача — по центру между звёздами и кассетой (без подписи «teeth» и чисел над столбиками)
  const val = `${p.frontGearTeeth != null ? p.frontGearTeeth : '--'}\u00d7${p.rearGearTeeth != null ? p.rearGearTeeth : '--'}`;
  ctx.font = gFont(800, gFitPx(val, 800, 28 * u, Math.max(cx0 - frontEnd - 20 * u, 10 * u)));
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(val, (frontEnd + cx0) / 2, r.y + 64 * u);
}

// Все метрики Default + то, что было в макете. Включены по умолчанию только первые пять.
const G_CARDS = [
  { id: 'speed', show: 'gShowSpeed', color: 'gSpeedColor', title: 'Speed', ok: () => true,
    val: (f, M) => ({ value: f.p.speed.toFixed(1), unit: 'km/h', frac: f.p.speed / M.speed }) },
  { id: 'power', show: 'gShowPower', color: 'gPowerColor', title: 'Power', ok: () => state.hasPower,
    val: (f, M) => ({ value: String(f.p.power || 0), unit: 'W', frac: (f.p.power || 0) / M.power }) },
  { id: 'heartRate', show: 'gShowHr', color: 'gHrColor', title: 'Heart Rate', ok: () => state.hasHr,
    val: (f, M) => {
      const hr = f.p.hr;
      return { value: hr ? String(hr) : '--', unit: 'bpm', frac: (hr || 0) / M.hr,
        color: (dom.hrZonesEnabledInput.checked && hr) ? getHrZoneColor(hr) : null }; // зоны — тот же тумблер, что в Default
    } },
  { id: 'cadence', show: 'gShowCadence', color: 'gCadenceColor', title: 'Cadence', ok: () => state.hasCadence,
    val: (f, M) => ({ value: String(f.p.cadence || 0), unit: 'rpm', frac: (f.p.cadence || 0) / M.cadence }) },
  { id: 'gear', show: 'gShowGear', title: 'Gear', ok: () => state.hasGears,
    val: (f) => ({ value: `${f.p.frontGearTeeth != null ? f.p.frontGearTeeth : '--'}\u00d7${f.p.rearGearTeeth != null ? f.p.rearGearTeeth : '--'}` }) },
  { id: 'timer', show: 'gShowTimer', title: 'Timer', ok: () => true,
    val: (f) => ({ value: formatTime(f.totalElapsedSinceStart, 0) }) },
  { id: 'distance', show: 'gShowDistance', color: 'gDistanceColor', title: 'Distance', ok: () => true,
    val: (f) => ({ value: f.p.distance.toFixed(1), unit: 'km', frac: f.totalDist > 0 ? f.p.distance / f.totalDist : 0 }) },
  { id: 'moving', show: 'gShowMoving', title: 'Moving Time', ok: () => true,
    val: (f) => ({ value: formatTime(f.movingTime, 0) }) },
  { id: 'timeOfDay', show: 'gShowTimeOfDay', title: 'Time of Day', ok: () => true,
    val: (f) => ({ value: formatTimeOfDay(f.wallTime) }) },
  { id: 'altitude', show: 'gShowAltitude', color: 'gAltitudeColor', title: 'Altitude', ok: () => state.hasAltitude,
    val: (f) => ({ value: f.p.altitude != null ? String(Math.round(f.p.altitude)) : '--', unit: 'm',
      frac: f.p.altitude != null ? (f.p.altitude - state.minAltitude) / ((state.maxAltitude - state.minAltitude) || 1) : 0 }) },
  { id: 'ascent', show: 'gShowAscent', color: 'gAscentColor', title: 'Ascent', ok: () => state.hasAltitude,
    val: (f, M) => ({ value: String(Math.round(f.p.elevGain || 0)), unit: 'm', frac: (f.p.elevGain || 0) / M.gain }) },
  { id: 'grade', show: 'gShowGrade', title: 'Grade', ok: () => state.hasAltitude,
    val: (f) => ({ value: f.p.grade != null ? f.p.grade.toFixed(1) : '--', unit: '%' }) }
];

// --- Карта: без подписи; пройденная часть цветом, оставшаяся — тусклой (как в Default) ---
let gMapCache = null;

function gEnsureMapGeom() {
  if (gMapCache && gMapCache.src === state.rawTrackPoints) return gMapCache;
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const pt of state.rawTrackPoints) {
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
    if (pt.lon < minLon) minLon = pt.lon;
    if (pt.lon > maxLon) maxLon = pt.lon;
  }
  const kx = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
  const n = state.rawTrackPoints.length;
  const step = Math.max(1, Math.ceil(n / 4000));
  const idxs = [];
  for (let i = 0; i < n; i += step) idxs.push(i);
  if (idxs[idxs.length - 1] !== n - 1) idxs.push(n - 1);
  gMapCache = {
    src: state.rawTrackPoints, minLon, maxLat, kx, idxs,
    wDeg: Math.max((maxLon - minLon) * kx, 1e-9), hDeg: Math.max(maxLat - minLat, 1e-9),
    pathKey: '', path: null
  };
  return gMapCache;
}

function gMapCard(r, u, bg, index) {
  const ctx = dom.ctx;
  gPanel(r, u, bg);
  const g = gEnsureMapGeom();
  const pad = 8 * u, aw = r.w - 2 * pad, ah = r.h - 2 * pad;
  if (aw < 4 || ah < 4) return;
  const s = Math.min(aw / g.wDeg, ah / g.hDeg);
  const ox = (aw - g.wDeg * s) / 2, oy = (ah - g.hDeg * s) / 2;
  const X = (pt) => ox + (pt.lon - g.minLon) * g.kx * s, Y = (pt) => oy + (g.maxLat - pt.lat) * s;
  const key = aw.toFixed(1) + '|' + ah.toFixed(1);
  if (g.pathKey !== key) {
    const path = new Path2D();
    g.idxs.forEach((i, k) => { const pt = state.rawTrackPoints[i]; if (k === 0) path.moveTo(X(pt), Y(pt)); else path.lineTo(X(pt), Y(pt)); });
    g.path = path;
    g.pathKey = key;
  }
  // Пройденная часть строится по текущему индексу (до 4000 точек на кадр)
  const trav = new Path2D();
  let started = false;
  for (const i of g.idxs) {
    if (i > index) break;
    const pt = state.rawTrackPoints[i];
    if (!started) { trav.moveTo(X(pt), Y(pt)); started = true; } else trav.lineTo(X(pt), Y(pt));
  }
  const cp = state.rawTrackPoints[index];
  if (!started) trav.moveTo(X(cp), Y(cp)); else trav.lineTo(X(cp), Y(cp));

  ctx.save();
  ctx.translate(r.x + pad, r.y + pad);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 3 * u;
  ctx.strokeStyle = bg.on ? 'rgba(255, 255, 255, 0.3)' : '#555555'; // оставшаяся часть — как в Default
  ctx.stroke(g.path);
  ctx.lineWidth = 4 * u;
  ctx.strokeStyle = GC.gMapTrackColor.value;
  ctx.stroke(trav);
  ctx.beginPath();
  ctx.arc(X(cp), Y(cp), 5 * u, 0, Math.PI * 2);
  ctx.fillStyle = GC.gMapMarkerColor.value;
  ctx.fill();
  ctx.restore();
}

// --- Высота ---
// Минимальный размах шкалы 40 м: на плоском маршруте дрожание датчика высоты
// (шаг 0.2 м) иначе растягивается на всю высоту графика и выглядит как зубцы.
function gElevScaleInfo() {
  const span = Math.max(state.maxAltitude - state.minAltitude, 40);
  return { span, lo: (state.maxAltitude + state.minAltitude) / 2 - span / 2 };
}

let gElevCache = null;

function gElevPath(pw, ph) {
  const key = `${pw.toFixed(1)}|${ph.toFixed(1)}|${state.minAltitude}|${state.maxAltitude}`;
  if (gElevCache && gElevCache.src === state.rawTrackPoints && gElevCache.key === key) return gElevCache.path;
  const n = state.rawTrackPoints.length;
  const total = state.rawTrackPoints[n - 1].distance;
  const step = Math.max(1, Math.ceil(n / 2000));
  const { span, lo } = gElevScaleInfo();
  const yTop = 0.18 * ph, yBot = 0.86 * ph;
  const path = new Path2D();
  let lastAlt = state.minAltitude, first = true;
  // Усредняем точки внутри каждого интервала прореживания — без алиасинга выбросов
  for (let i = 0; i < n; i += step) {
    const end = Math.min(n, i + step);
    let sx = 0, sa = 0;
    for (let j = i; j < end; j++) {
      const pt = state.rawTrackPoints[j];
      if (pt.altitude != null) lastAlt = pt.altitude;
      sx += total > 0 ? pt.distance / total : j / (n - 1 || 1);
      sa += lastAlt;
    }
    const cnt = end - i;
    const x = (sx / cnt) * pw;
    const y = yBot - (((sa / cnt) - lo) / span) * (yBot - yTop);
    if (first) { path.moveTo(x, y); first = false; } else path.lineTo(x, y);
  }
  gElevCache = { src: state.rawTrackPoints, key, path };
  return path;
}

// --- Раскладка полос карточки высоты (в единицах содержимого) ---
// Номинал: все элементы включены, график 80 -> 410x240. Выключенные элементы убираются вместе с
// отступами, и карточка становится ниже; остальные элементы не растягиваются, а график сохраняет высоту.
const G_ELEV_NOM = { w: 410, h: 240, fixedAll: 160 };

function gElevBands() {
  const nStats = state.hasAltitude ? [GC.gElevGrade, GC.gElevAltitude, GC.gElevAscent].filter(c => c.checked).length : 0;
  const hasProfile = state.hasAltitude && GC.gElevProfile.checked;
  const items = [];
  if (nStats) items.push({ t: 'stats', h: 42 });
  if (hasProfile) items.push({ t: 'profile', h: 0, flex: true });
  if (GC.gElevDistance.checked) items.push({ t: 'dist', h: 32 });
  if (GC.gElevProgress.checked) items.push({ t: 'prog', h: 6 });
  const GAP = { 'stats>profile': 10, 'stats>dist': 10, 'stats>prog': 10, 'profile>dist': 12, 'profile>prog': 12, 'dist>prog': 8 };
  const gaps = items.slice(1).map((it, i) => GAP[items[i].t + '>' + it.t]);
  const top = GC.gElevHideTitle.checked ? 14 : 28, bottom = 22;
  const fixedUnits = top + bottom + items.reduce((s, it) => s + it.h, 0) + gaps.reduce((s, g) => s + g, 0);
  return { items, gaps, top, nStats, hasProfile, fixedUnits };
}

// Размер: номинальный (w, h как у остальных карточек: не меньше 410x240, шрифт при уменьшении не падает) задаёт
// масштаб содержимого cs; фактическая высота = полосы включённых элементов (+ растянутый график).
function gElevGeom() {
  const sg = gScale('elevation'), raw = state.widgetState.elevation.size || { w: G_ELEV_NOM.w, h: G_ELEV_NOM.h };
  const bw = Math.max(raw.w, G_ELEV_NOM.w), bh = Math.max(raw.h, G_ELEV_NOM.h);
  const cs = sg * Math.min(bw / G_ELEV_NOM.w, bh / G_ELEV_NOM.h);
  const B = gElevBands();
  const flexNom = Math.max(80, bh * sg / cs - G_ELEV_NOM.fixedAll);
  const units = B.fixedUnits + (B.hasProfile ? flexNom : 0);
  return { sg, bw, bh, cs, B, flexNom, units, w: bw * sg, h: units * cs };
}

// Подбирает номинальную высоту так, чтобы фактическая высота карточки с графиком стала h (единицы дизайна)
function gElevSolveBh(h, bw, sg, F) {
  const A = G_ELEV_NOM.h * h / (sg * (F + 80));
  if (A / G_ELEV_NOM.h <= bw / G_ELEV_NOM.w) return A;
  const cs = sg * bw / G_ELEV_NOM.w;
  return (h - cs * (F - G_ELEV_NOM.fixedAll)) / sg;
}

function gResizeElevation(D, rs, x0, y0, x1, y1) {
  const z = rs.zone, sg = gScale('elevation'), B = gElevBands();
  const raw = state.widgetState.elevation.size || { w: G_ELEV_NOM.w, h: G_ELEV_NOM.h };
  const bw = Math.max(G_ELEV_NOM.w, (x1 - x0) / sg);
  // высоту меняем только при включённом графике (он забирает добавленное место); без графика высоту задаёт набор элементов
  const bh = (B.hasProfile && z.v) ? Math.max(G_ELEV_NOM.h, gElevSolveBh(y1 - y0, bw, sg, B.fixedUnits)) : Math.max(G_ELEV_NOM.h, raw.h);
  state.widgetState.elevation.size = { w: bw, h: bh };
  const eff = gEffSize('elevation');
  if (z.h === 'l') x0 = x1 - eff.w; else x1 = x0 + eff.w;   // противоположные грани остаются на месте
  if (z.v === 't') y0 = y1 - eff.h; else y1 = y0 + eff.h;
  const b = gBasePos('elevation', D);
  state.widgetState.elevation.offset = gClamp('elevation', { x: x0 - b.x, y: y0 - b.y });
}

// Составная карточка: плитки (уклон/высота/набор), профиль с мин./макс. высотой слева,
// подписи дистанции, шкала дистанции. Название можно скрыть.
function gElevationCard(r, u, bg, p, totalDist) {
  const ctx = dom.ctx;
  gPanel(r, u, bg);
  if (!GC.gElevHideTitle.checked) gHeader(r, u, 'Elevation');
  const G = gElevGeom(), B = G.B;
  const W = r.w / u;
  const accent = GC.gElevAccent.value;

  const stats = [];
  if (state.hasAltitude) {
    if (GC.gElevGrade.checked) stats.push(['GRADE', p.grade != null ? p.grade.toFixed(1) + '%' : '--']);
    if (GC.gElevAltitude.checked) stats.push(['ALTITUDE', p.altitude != null ? Math.round(p.altitude) + 'm' : '--']);
    if (GC.gElevAscent.checked) stats.push(['ASCENT', Math.round(p.elevGain || 0) + 'm']);
  }
  const frac = totalDist > 0 ? Math.max(0, Math.min(1, p.distance / totalDist)) : 0;
  let y = B.top;
  B.items.forEach((it, i) => {
    if (i > 0) y += B.gaps[i - 1];
    const ih = it.flex ? G.flexNom : it.h;
    if (it.t === 'stats') {
      const N = stats.length, colW = ((W - 26) - 6 * (N - 1)) / N;
      stats.forEach(([label, value], k) => {
        const cx = 13 + k * (colW + 6) + colW / 2;
        ctx.font = gFont(800, gFitPx(value, 800, 28 * u, colW * u));
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(value, r.x + cx * u, r.y + (y + 26) * u);
        ctx.font = gFont(400, 9 * u);
        ctx.fillStyle = '#9aa7b3';
        gSpacedText(label, r.x + cx * u, r.y + (y + 40) * u, 0.72 * u, 'center');
      });
    } else if (it.t === 'profile') {
      const LW = GC.gElevMinMax.checked ? 40 : 0; // колонка под мин./макс. высоту слева
      const pw = (W - 26 - LW) * u, ph = ih * u;
      if (LW) {
        const { span, lo } = gElevScaleInfo();
        const yTop = 0.18 * ih, yBot = 0.86 * ih;
        let yMax = yBot - ((state.maxAltitude - lo) / span) * (yBot - yTop);
        let yMin = yBot - ((state.minAltitude - lo) / span) * (yBot - yTop);
        if (yMin - yMax < 13) { const c = (yMin + yMax) / 2; yMax = c - 6.5; yMin = c + 6.5; } // подписи не наезжают друг на друга
        const maxT = Math.round(state.maxAltitude) + 'm', minT = Math.round(state.minAltitude) + 'm';
        const px = Math.min(gFitPx(maxT, 400, 11 * u, (LW - 8) * u), gFitPx(minT, 400, 11 * u, (LW - 8) * u));
        ctx.font = gFont(400, px);
        ctx.fillStyle = '#9aa7b3';
        ctx.textAlign = 'right';
        ctx.fillText(maxT, r.x + (13 + LW - 6) * u, r.y + (y + yMax + 4) * u);
        ctx.fillText(minT, r.x + (13 + LW - 6) * u, r.y + (y + yMin + 4) * u);
      }
      ctx.save();
      ctx.translate(r.x + (13 + LW) * u, r.y + y * u);
      ctx.lineWidth = 3.2 * u;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffffff';
      ctx.stroke(gElevPath(pw, ph));
      ctx.beginPath();
      ctx.moveTo(frac * pw, 0);
      ctx.lineTo(frac * pw, ph);
      ctx.lineWidth = 4 * u;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = accent;
      ctx.stroke();
      ctx.restore();
    } else if (it.t === 'dist') {
      // Шрифт подписей дистанции — тот же, что у плиток сверху (жирный)
      const left = p.distance.toFixed(1) + ' km', right = totalDist.toFixed(1) + ' km';
      const half = ((W - 26) / 2 - 6) * u;
      const px = Math.min(gFitPx(left, 800, 28 * u, half), gFitPx(right, 800, 28 * u, half));
      ctx.font = gFont(800, px);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(left, r.x + 13 * u, r.y + (y + 26) * u);
      ctx.textAlign = 'right';
      ctx.fillText(right, r.x + (W - 13) * u, r.y + (y + 26) * u);
    } else if (it.t === 'prog') {
      const bx = r.x + 13 * u, by = r.y + y * u, bw = (W - 26) * u, bh = 6 * u;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, bh / 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      if (frac > 0) {
        ctx.beginPath();
        ctx.roundRect(bx, by, Math.max(bh, bw * frac), bh, bh / 2);
        ctx.fillStyle = accent;
        ctx.fill();
      }
    }
    y += ih;
  });
}

function drawGarminStyle(f) {
  const ctx = dom.ctx;
  const { p, index, totalDist } = f;
  const D = gDesign();
  G_IDS.forEach(id => { state.widgetState[id].box = null; });
  const M = gMaxima();
  const mBg = gGroupBg('metrics');

  ctx.save();
  // Явный сброс состояния контекста: результат не должен зависеть от того, что рисовалось
  // раньше (например, стиль Default оставляет round-соединения линий, а после смены
  // разрешения контекст чистый) — иначе кадры экспорта отличались бы на пару пикселей.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 10;
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.shadowColor = 'rgba(0, 0, 0, 0)';
  if ('filter' in ctx) ctx.filter = 'none';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  if ('fontKerning' in ctx) ctx.fontKerning = 'auto';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  G_CARDS.forEach(card => {
    if (!GC[card.show].checked || !card.ok()) return;
    const r = gRect(card.id, D);
    state.widgetState[card.id].box = gBoxOf(r);
    const v = card.val(f, M);
    gMetricCard(r, gUnit(card.id, D), mBg, {
      title: card.title, value: v.value, unit: v.unit, frac: v.frac,
      color: v.color || (card.color ? GC[card.color].value : null)
    });
  });
  if (GC.gShowGearViz.checked && state.hasGears) {
    const r = gRect('gearViz', D);
    state.widgetState.gearViz.box = gBoxOf(r);
    gGearViz(r, gUnit('gearViz', D), mBg, p);
  }
  if (GC.gShowMap.checked) {
    const r = gRect('map', D);
    state.widgetState.map.box = gBoxOf(r);
    gMapCard(r, gUnit('map', D), gGroupBg('map'), index);
  }
  if (GC.gShowElev.checked) {
    const r = gRect('elevation', D);
    state.widgetState.elevation.box = gBoxOf(r);
    gElevationCard(r, gUnit('elevation', D), gGroupBg('elevation'), p, totalDist);
  }

  // Рамка и маркеры у карточки под курсором / перетаскиваемой — только в превью, не при экспорте
  if (!state.exportInProgress) {
    const hid = state.dragTarget || gHoverId;
    if (hid && state.widgetState[hid] && state.widgetState[hid].box) gDrawHandles(state.widgetState[hid].box, D, !!state.dragTarget);
  }
  ctx.restore();
}

export function registerGarmin1050Style() {
  registerStyle({
    id: 'garmin1050',
    label: 'Garmin EDGE 1050 Style',
    widgets: G_IDS,
    layout: G_LAYOUT,
    draw: (f) => drawGarminStyle(f),
    collectSettings: () => collectGarminSettings(),
    applySettings: (s) => applyGarminSettings(s),
    offsetUnit: () => gDesign().k,
    snap: (id, off) => gSnap(id, off),
    clamp: (id, off) => gClamp(id, off),
    hover: (pt) => gHover(pt),
    resizeStart: (pt) => gResizeStart(pt),
    resizeMove: (rs, pt, alt) => gResizeMove(rs, pt, alt),
    defaults: null
  });

  const redraw = () => { if (state.trackPoints.length > 0) drawFrame(state.currentIndex); };
  G_CHECKS.forEach(id => GC[id].addEventListener('change', redraw));
  ['gSpeedColor', 'gPowerColor', 'gHrColor', 'gCadenceColor', 'gDistanceColor', 'gAltitudeColor', 'gAscentColor',
    'gMapTrackColor', 'gMapMarkerColor', 'gElevAccent', 'gGearColor'].forEach(id => GC[id].addEventListener('input', redraw));
  ['gGearChain', 'gGearCogs'].forEach(id => GC[id].addEventListener('input', redraw));
  G_PAIRS.forEach(([r, n]) => syncInputs(GC[r], GC[n], redraw));
  document.getElementById('gResetLayout').addEventListener('click', () => {
    state.widgetState = widgetsFromSaved('garmin1050', null);
    redraw();
  });
}
