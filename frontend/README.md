# Bike Overlay Generator (Betta 0.2)

<p align="center">
  <a href="#english">🇬🇧 English</a> | <a href="#russian">🇷🇺 Русский</a>
</p>

---

<a id="english"></a>
## 🇬🇧 English

A modular, zero-build web application for generating **transparent telemetry overlays** from cycling and sports activity files (`.fit` and `.gpx`). Preview your ride in real time on an HTML5 Canvas, customize layouts and styles interactively, and export a transparent PNG frame sequence (`.zip`) ready for video editors like **CapCut Desktop**, **DaVinci Resolve**, **Premiere Pro**, or **Final Cut Pro**.

### Features

- **Native `.fit` & `.gpx` parsing in the browser**
  - Built-in zero-dependency binary `.fit` decoder supporting GPS coordinates, speed, altitude (`altitude` & `enhanced_altitude`), distance, heart rate, cadence, power, lap markers, and electronic drivetrain shift events (**Shimano Di2 / SRAM AXS**).
  - `.gpx` XML support with heart rate, cadence, power, and elevation extensions.
  - Drag-and-drop file loading directly onto the preview canvas.
  - Hysteresis-based elevation gain calculation (`1.5 m` threshold) that filters barometric sensor jitter while accurately tracking gradual climbs.
- **Two Independent Overlay Styles**
  - **Default** — draggable blocks (Metrics panel with custom metric order, Overview Map, Elevation Profile with optional bottom distance bar, Speed & Power gauge bars) with grid & edge snapping (`Alt` to disable).
  - **Garmin EDGE 1050 Style** — 15 independently draggable **and resizable** cards (edges & corners with preview handles), area-scaled from a `1920×1080` design grid (adapts cleanly to landscape and vertical video), visual drivetrain gear block with custom chainring/cassette tooth inputs, and per-section background/opacity/scale/accent controls.
- **Rich Telemetry & Customization**
  - Metrics: Moving Time, Elapsed Time (with optional subseconds), Time of Day, Speed, Distance (`current` or `current / total`), Heart Rate (with configurable 5-zone coloring from Max HR), Power, Cadence, Gear (Di2/AXS), Altitude, Elevation Gain, and Grade (%).
  - Resolution presets: `720p (1280×720)`, `1080p (1920×1080)`, `4K (3840×2160)`, `Vertical (1080×1920)`, plus custom `W × H`.
  - Playback controls: `1x`–`100x` preview speed, scrubber with FIT lap markers, `Space` to play/pause, percentage trim range (`From %` – `To %`), and pause handling (real-time pauses vs. 3-second compression).
- **Presets & Localization**
  - Save and load `.json` presets (v2 format stores shared settings plus per-style settings, positions, and card sizes; backwards-compatible with v1).
  - 4 interface languages (**RU**, **EN**, **DE**, **UA**) with automatic browser language detection.
- **Transparent PNG Sequence Export**
  - Exports trimmed transparent PNG frames packaged into a `.zip` archive (1 FPS) with live progress bar and cancel support.
  - Pairs with `png2mov_converter.py` to convert the PNG sequence into a single **Apple ProRes 4444** / **QuickTime Animation (`qtrle`)** `.mov` with a real alpha channel, or a flattened **H.264 `.mp4`**.

### Tech Stack

- **Vanilla HTML5 + CSS3 + JavaScript (ES Modules)** — no Node.js, bundler, or build step required.
- **HTML5 Canvas 2D** with `Path2D` caching for smooth preview and crisp transparent rendering.
- **JSZip 3.10.1** (loaded via CDN) for client-side ZIP export.

### Project Structure

```text
frontend/
├── index.html                  # App markup and module entry point
├── css/
│   ├── base.css                # Base styles, buttons, inputs, typography
│   ├── layout.css              # Header groups, scrubber, trim bar, workspace layout
│   └── components.css          # Settings sections, HR zones, metric list, progress bar
└── js/
    ├── main.js                 # App bootstrap, file loading, toolbar bindings
    ├── state.js                # Shared application state and DOM references
    ├── i18n/
    │   ├── index.js            # Language detection and DOM localization
    │   └── locales.js          # RU / EN / DE / UA dictionaries
    ├── parsers/
    │   ├── fitDecoder.js       # Binary FIT decoder (records, laps, Di2/AXS gear events)
    │   ├── fitParser.js        # FIT track builder & gear state timeline
    │   ├── gpxParser.js        # GPX XML parser
    │   └── trackProcessor.js   # Speed smoothing, moving time, elevation gain/grade, map projection
    ├── playback/
    │   └── timeline.js         # Cumulative timeline, pause handling, animation loop
    ├── styles/
    │   ├── registry.js         # Style registry, state switching, frame rendering
    │   ├── drawUtils.js        # Time formatters, HR zone colors, path helpers
    │   ├── defaultStyle.js     # Default style renderer, snapping, settings
    │   └── garmin1050Style.js  # Garmin EDGE 1050 renderer, resize handles, gear & elevation cards
    ├── interaction/
    │   └── canvasControls.js   # Drag, resize, hover cursors, drag-and-drop, keyboard shortcuts
    ├── ui/
    │   ├── settingsPanel.js    # Input syncing, HR zones, color swatches, metric ordering
    │   └── presets.js          # JSON preset export/import (v1 & v2)
    └── export/
        └── exporter.js         # PNG frame rendering and ZIP generation
```

### Getting Started

Because the app uses native ES Modules (`<script type="module">`), open it through a local HTTP server rather than directly via `file://`:

```bash
python3 -m http.server 8000
```

Then open in your browser:
- If started from the repository root: `http://127.0.0.1:8000/frontend/index.html`
- If started from inside `frontend/`: `http://127.0.0.1:8000/index.html`

### Quick Usage

1. Click **Upload .gpx / .fit** or drag and drop a track file onto the preview canvas.
2. Choose an overlay style (**Default** or **Garmin EDGE 1050 Style**) and output resolution.
3. Toggle metrics, colors, transparency, and scale in the left settings panel.
4. Drag widgets directly on the preview (in Garmin style, also drag card edges/corners to resize; hold `Alt` to temporarily disable snapping).
5. Preview with **Start / Pause** (`Space`), optionally set the **Trim Range**, and click **Download ZIP PNG**.

### License

MIT (or replace with your preferred license).

---

<a id="russian"></a>
## 🇷🇺 Русский

Модульное веб-приложение без шага сборки для генерации **прозрачных телеметрических оверлеев** из файлов тренировок и велозаездов (`.fit` и `.gpx`). Позволяет в реальном времени настроить внешний вид и расположение виджетов на HTML5 Canvas и экспортировать последовательность прозрачных PNG-кадров (`.zip`) для видеоредакторов (**CapCut Desktop**, **DaVinci Resolve**, **Premiere Pro**, **Final Cut Pro**).

### Возможности

- **Парсинг `.fit` и `.gpx` прямо в браузере**
  - Встроенный бинарный декодер `.fit` без сторонних библиотек: GPS-трек, скорость, высота (`altitude` и `enhanced_altitude`), дистанция, пульс, каденс, мощность, метки кругов и события переключения передач (**Shimano Di2 / SRAM AXS**).
  - Поддержка `.gpx` (XML) с расширениями пульса, каденса, мощности и высоты.
  - Загрузка файлов через кнопку или перетаскиванием (Drag & Drop) прямо на превью.
  - Расчёт суммарного набора высоты с гистерезисом (`1.5 м`) — фильтрует мелкий дребезг барометра и при этом точно учитывает плавные подъёмы.
- **Два независимых стиля оверлея**
  - **Default** — перетаскиваемые блоки (панель метрик с настраиваемым порядком, схема трека, профиль высоты с опциональной полосой дистанции снизу, индикаторы скорости и мощности) с примагничиванием к сетке и соседним блокам (`Alt` отключает привязку).
  - **Garmin EDGE 1050 Style** — 15 независимо перетаскиваемых **и масштабируемых за края/углы** карточек, раскладка на основе дизайна `1920×1080` с адаптацией по площади кадра (включая вертикальное видео), графический блок трансмиссии с ручным заданием звёзд и кассеты, раздельные настройки фона, прозрачности, размера и цветов акцента.
- **Гибкая настройка телеметрии и превью**
  - Метрики: время в движении, общее время заезда (с долями секунд), время суток, скорость, дистанция (`текущая` или `текущая / общая`), пульс (с окрашиванием по 5 настраиваемым пульсовым зонам от макс. пульса), мощность, каденс, передача (Di2/AXS), высота, набор высоты, уклон (%).
  - Пресеты разрешения: `720p (1280×720)`, `1080p (1920×1080)`, `4K (3840×2160)`, `Vertical (1080×1920)` и произвольные размеры.
  - Управление воспроизведением: скорость `1x`–`100x`, скраббер с метками кругов из FIT, старт/пауза по `Пробелу`, обрезка отрезка (`От %` – `До %`), выбор режима пауз (в реальном времени или сжатие пауз до 3 секунд).
- **Пресеты и локализация**
  - Сохранение и загрузка пресетов в `.json` (версия v2 хранит общие настройки и состояние каждого стиля отдельно, с обратной совместимостью с v1).
  - 4 языка интерфейса (**RU**, **EN**, **DE**, **UA**) с автоопределением языка браузера.
- **Экспорт последовательности PNG**
  - Рендер прозрачных PNG-кадров (1 FPS) в `.zip`-архив с прогресс-баром и возможностью отмены.
  - Работает в связке с `png2mov_converter.py` для сборки PNG в единый видеофайл **Apple ProRes 4444** / **QuickTime Animation (`qtrle`)** `.mov` с настоящим альфа-каналом или в **H.264 `.mp4`** с выбранным фоном.

### Стек технологий

- **Чистые HTML5 + CSS3 + JavaScript (ES-модули)** — без Node.js, сборщиков и npm-зависимостей.
- **HTML5 Canvas 2D** с кэшированием `Path2D` для быстрого предпросмотра и чёткого рендера с альфа-каналом.
- **JSZip 3.10.1** (через CDN) для упаковки PNG-кадров в архив на стороне клиента.

### Структура проекта

```text
frontend/
├── index.html                  # Разметка приложения и точка входа модулей
├── css/
│   ├── base.css                # Базовые стили, кнопки, инпуты, типографика
│   ├── layout.css              # Группы шапки, скраббер, триммер, сетка рабочей области
│   └── components.css          # Секции настроек, пульсовые зоны, список метрик, прогресс-бар
└── js/
    ├── main.js                 # Инициализация приложения, загрузка файлов, тулбар
    ├── state.js                # Единое состояние приложения и ссылки на DOM
    ├── i18n/
    │   ├── index.js            # Определение языка и переключение локализации
    │   └── locales.js          # Словари RU / EN / DE / UA
    ├── parsers/
    │   ├── fitDecoder.js       # Бинарный декодер FIT (записи, круги, передачи Di2/AXS)
    │   ├── fitParser.js        # Сборка трека FIT и временной шкалы передач
    │   ├── gpxParser.js        # Парсер GPX XML
    │   └── trackProcessor.js   # Сглаживание скорости, время в движении, набор высоты/уклон, проекция карты
    ├── playback/
    │   └── timeline.js         # Шкала времени, обработка пауз, цикл анимации
    ├── styles/
    │   ├── registry.js         # Реестр стилей, переключение, отрисовка кадра
    │   ├── drawUtils.js        # Форматирование времени, цвета пульсовых зон, утилиты Canvas
    │   ├── defaultStyle.js     # Стиль Default: рендер, примагничивание, настройки
    │   └── garmin1050Style.js  # Стиль Garmin EDGE 1050: рендер, ресайз карточек, передачи и высота
    ├── interaction/
    │   └── canvasControls.js   # Перетаскивание, ресайз, курсоры, Drag & Drop, горячие клавиши
    ├── ui/
    │   ├── settingsPanel.js    # Синхронизация ползунков, пульсовые зоны, палитры, порядок метрик
    │   └── presets.js          # Сохранение и загрузка JSON-пресетов (v1 и v2)
    └── export/
        └── exporter.js         # Пошаговый рендер PNG-кадров и сборка ZIP
```

### Быстрый старт

Поскольку используются нативные ES-модули (`<script type="module">`), открывать приложение нужно через локальный HTTP-сервер, а не напрямую по `file://`:

```bash
python3 -m http.server 8000
```

Затем откройте в браузере:
- При запуске из корня репозитория: `http://127.0.0.1:8000/frontend/index.html`
- При запуске из папки `frontend/`: `http://127.0.0.1:8000/index.html`

### Как пользоваться

1. Нажмите **Загрузить .gpx / .fit** или перетащите файл трека прямо на область превью.
2. Выберите стиль (**Default** или **Garmin EDGE 1050 Style**) и нужное разрешение.
3. В левой панели настройте состав метрик, цвета, прозрачность и масштабы блоков.
4. Перетаскивайте виджеты прямо на превью (в стиле Garmin также можно менять размер карточек за края и углы; зажмите `Alt` для отключения примагничивания).
5. Проверьте анимацию кнопкой **Старт / Пауза** (`Пробел`), при необходимости задайте **Отрезок записи** и нажмите **Скачать ZIP с PNG**.

### Лицензия

MIT (или укажите подходящую вам лицензию).
