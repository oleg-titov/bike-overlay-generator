# Bike Overlay Generator 0.2.0

<p align="center">
  <a href="#english">🇬🇧 English</a> | <a href="#russian">🇷🇺 Русский</a>
</p>

---

<a id="english"></a>
## 🇬🇧 English

A unified cross-platform desktop application (`pywebview` + local HTTP server + `ffmpeg`) that generates **transparent telemetry overlays** from `.fit` and `.gpx` activity files and streams frames directly into a single video file — no intermediate ZIP archives or thousands of loose PNGs required.

### Download

| Platform | Direct Download (Latest Release) |
|---|---|
| **macOS** (`.app`) | [Bike-Overlay-Generator-macOS.zip](https://github.com/oleg-titov/Bike-overlay-generator/releases/latest/download/Bike-Overlay-Generator-macOS.zip) |
| **Windows** (`.exe`) | [Bike-Overlay-Generator-Windows.zip](https://github.com/oleg-titov/Bike-overlay-generator/releases/latest/download/Bike-Overlay-Generator-Windows.zip) |

All releases: [Latest Release on GitHub](https://github.com/oleg-titov/Bike-overlay-generator/releases/latest)

> **Notice — Unsigned App:**
> - **macOS (Gatekeeper):** On first launch macOS may block the app because it is not code-signed. Right-click the app → **Open** (or allow it in *System Settings → Privacy & Security → Open Anyway*). Alternatively, remove the quarantine attribute in Terminal:
>   ```bash
>   xattr -cr "/Applications/OverlayGenerator.app"
>   ```
> - **Windows (SmartScreen):** On first launch Windows Defender SmartScreen may warn about an unknown publisher. Click **More info** → **Run anyway**.

### Output Formats

| Format | Container | Codec | Transparency | Notes |
|---|---|---|---|---|
| **Apple ProRes 4444** | `.mov` | `prores_ks` (profile 4444) | ✅ Yes | Best quality and compatibility with CapCut, DaVinci Resolve, Premiere Pro |
| **QuickTime Animation** | `.mov` | `qtrle` (`argb`) | ✅ Yes | Lossless, typically smaller than ProRes |
| **H.264** | `.mp4` | `libx264` | ❌ No (flattened) | Composites frames onto a chosen solid background color |
| **ZIP with PNG** | `.zip` | PNG | ✅ Yes | Classic browser fallback export |

### Project Structure

```text
├── app.py                      # Desktop app entry point (pywebview + LocalServer)
├── requirements.txt            # Runtime dependencies (pywebview)
├── build/
│   └── OverlayGenerator.spec   # PyInstaller spec for macOS .app / Windows .exe
├── backend/
│   ├── config.py               # app_dir() (PyInstaller-aware), frontend_dir(), CODEC_OPTIONS
│   ├── ffmpeg_manager.py       # Auto-discovery, sanity check, and auto-download of ffmpeg
│   ├── converter.py            # Streaming image2pipe encoder & classic PNG folder converter
│   ├── server.py               # Local ThreadingHTTPServer (frontend static + POST /api/export/frame)
│   └── api.py                  # JS API bridge exposed to window.pywebview.api
├── frontend/
│   ├── index.html              # UI markup (ES module entry point)
│   ├── css/                    # Modular styles (base, layout, components)
│   └── js/                     # Parsers (.fit/.gpx), styles (Default, Garmin 1050), i18n, exporter
└── Overlay_Generator_Betta_0.2.html, png2mov_converter.py, Run_Converter.command  # Legacy backups
```

### Run from Source

```bash
python3 -m pip install -r requirements.txt
python3 app.py
```

*(You can also open `frontend/index.html` via `python3 -m http.server 8000` in a regular browser — native video export is automatically disabled and ZIP/PNG export remains available.)*

### Build Standalone App (PyInstaller)

```bash
python3 -m pip install pyinstaller
python3 -m PyInstaller --clean --noconfirm build/OverlayGenerator.spec
```

- **macOS**: outputs `dist/OverlayGenerator.app` (windowed, no terminal window). Launch by double-clicking in Finder.
- **Windows**: outputs `dist/OverlayGenerator/OverlayGenerator.exe` (windowed, no console flash).

### How `ffmpeg` Works

1. On startup, the app checks for a local `ffmpeg` binary next to the app (`./ffmpeg/bin/` or `./ffmpeg/`) and then on your system `PATH` (including Homebrew on macOS: `brew install ffmpeg`).
2. If not found, click **Download ffmpeg** in the Export panel — the app downloads a static build (`evermeet.cx` on macOS, `gyan.dev` on Windows), verifies the ZIP archive, sets executable permissions, and clears macOS Gatekeeper quarantine (`xattr -d com.apple.quarantine`) automatically.
3. Downloaded `ffmpeg` is stored in `ffmpeg/` right next to the app (`dist/ffmpeg/` next to `OverlayGenerator.app` on macOS).

### Direct Video Export Workflow

1. Drag and drop a `.fit` or `.gpx` file onto the preview canvas (or click **Upload .gpx / .fit**).
2. Choose a style (**Default** or **Garmin EDGE 1050 Style**), resolution, metrics, and widget layout.
3. In the Export panel, pick a format (`ProRes 4444`, `qtrle`, `H.264 MP4`, or `ZIP/PNG`) and FPS (`1 / 24 / 25 / 30 / 60` or custom).
4. Click **Export MOV** / **Export MP4**, choose where to save the file, and wait for encoding to complete.
5. You can also convert an existing folder of PNG frames with the **PNG folder → video** button.

---

<a id="russian"></a>
## 🇷🇺 Русский

Единое кроссплатформенное десктопное приложение (`pywebview` + локальный HTTP-сервер + `ffmpeg`) для генерации **прозрачных телеметрических оверлеев** из файлов `.fit` и `.gpx` с потоковым экспортом напрямую в видеофайл — без промежуточных ZIP-архивов и тысяч отдельных PNG.

### Скачать

| Платформа | Прямая ссылка (последний релиз) |
|---|---|
| **macOS** (`.app`) | [Bike-Overlay-Generator-macOS.zip](https://github.com/oleg-titov/Bike-overlay-generator/releases/latest/download/Bike-Overlay-Generator-macOS.zip) |
| **Windows** (`.exe`) | [Bike-Overlay-Generator-Windows.zip](https://github.com/oleg-titov/Bike-overlay-generator/releases/latest/download/Bike-Overlay-Generator-Windows.zip) |

Все релизы: [Последний релиз на GitHub](https://github.com/oleg-titov/Bike-overlay-generator/releases/latest)

> **Важно — приложение не имеет цифровой подписи (Unsigned App):**
> - **macOS (Gatekeeper):** при первом запуске система может заблокировать приложение. Кликните по нему правой кнопкой мыши → **«Открыть»** (либо разрешите запуск в *Системные настройки → Конфиденциальность и безопасность → Всё равно открыть*). Альтернатива через Терминал:
>   ```bash
>   xattr -cr "/Applications/OverlayGenerator.app"
>   ```
> - **Windows (SmartScreen):** при первом запуске Windows Defender SmartScreen может показать предупреждение о неизвестном издателе. Нажмите **«Подробнее» (More info)** → **«Выполнить в любом случае» (Run anyway)**.

### Поддерживаемые форматы

| Формат | Контейнер | Кодек | Прозрачность | Примечания |
|---|---|---|---|---|
| **Apple ProRes 4444** | `.mov` | `prores_ks` (профиль 4444) | ✅ Да | Лучшее качество и совместимость (CapCut, DaVinci Resolve, Premiere Pro) |
| **QuickTime Animation** | `.mov` | `qtrle` (`argb`) | ✅ Да | Без потерь, обычно компактнее ProRes |
| **H.264** | `.mp4` | `libx264` | ❌ Нет (сплющено) | Накладывает кадры на выбранный сплошной цвет фона |
| **ZIP с PNG** | `.zip` | PNG | ✅ Да | Классический экспорт (доступен и в обычном браузере) |

### Структура проекта

```text
├── app.py                      # Точка входа десктопного приложения (pywebview + LocalServer)
├── requirements.txt            # Зависимости (pywebview)
├── build/
│   └── OverlayGenerator.spec   # Конфигурация сборки PyInstaller (.app для macOS / .exe для Windows)
├── backend/
│   ├── config.py               # app_dir() (с учётом PyInstaller), frontend_dir(), CODEC_OPTIONS
│   ├── ffmpeg_manager.py       # Автопоиск, проверка и автозагрузка ffmpeg
│   ├── converter.py            # Потоковый энкодер image2pipe и конвертер папки PNG
│   ├── server.py               # Локальный ThreadingHTTPServer (статика frontend/ + POST /api/export/frame)
│   └── api.py                  # JS-API мост для window.pywebview.api
├── frontend/
│   ├── index.html              # Разметка UI (точка входа ES-модулей)
│   ├── css/                    # Модульные стили (base, layout, components)
│   └── js/                     # Парсеры (.fit/.gpx), стили (Default, Garmin 1050), i18n, экспорт
└── Overlay_Generator_Betta_0.2.html, png2mov_converter.py, Run_Converter.command  # Резервные копии
```

### Запуск из исходников

```bash
python3 -m pip install -r requirements.txt
python3 app.py
```

*(Также можно открыть `frontend/index.html` через `python3 -m http.server 8000` в обычном браузере — в этом режиме остаётся доступен экспорт в ZIP/PNG.)*

### Сборка автономного приложения (PyInstaller)

```bash
python3 -m pip install pyinstaller
python3 -m PyInstaller --clean --noconfirm build/OverlayGenerator.spec
```

- **macOS**: создаётся `dist/OverlayGenerator.app` (оконный режим без терминала). Запускается двойным кликом в Finder.
- **Windows**: создаётся `dist/OverlayGenerator/OverlayGenerator.exe` (оконный режим без консоли).

### Как работает `ffmpeg`

1. При запуске приложение ищет локальный `ffmpeg` рядом с собой (`./ffmpeg/bin/` или `./ffmpeg/`), а затем в системном `PATH` (включая установку Homebrew на macOS: `brew install ffmpeg`).
2. Если `ffmpeg` не найден, нажмите **Скачать ffmpeg** в панели экспорта — приложение скачает статическую сборку (`evermeet.cx` для macOS, `gyan.dev` для Windows), проверит целостность ZIP, выставит права на запуск и на macOS автоматически снимет карантин Gatekeeper (`xattr -d com.apple.quarantine`).
3. Скачанный `ffmpeg` хранится в папке `ffmpeg/` рядом с приложением (на macOS — рядом с `OverlayGenerator.app`).

### Прямой экспорт в видео

1. Перетащите `.fit` или `.gpx` файл на область превью (или нажмите **Загрузить .gpx / .fit**).
2. Выберите стиль (**Default** или **Garmin EDGE 1050 Style**), разрешение, состав метрик и расположение блоков.
3. В панели экспорта выберите формат (`ProRes 4444`, `qtrle`, `H.264 MP4` или `ZIP с PNG`) и FPS (`1 / 24 / 25 / 30 / 60` или своё значение).
4. Нажмите **Экспорт MOV** / **Экспорт MP4**, укажите путь сохранения и дождитесь завершения кодирования.
5. Также доступна конвертация уже готовой папки PNG кнопкой **Папка PNG → видео**.
