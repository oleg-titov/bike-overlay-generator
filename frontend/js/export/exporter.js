import { state, dom, PAUSE_CAP } from '../state.js';
import { i18n } from '../i18n/locales.js';
import { buildCumTimeline } from '../playback/timeline.js';
import { drawFrame } from '../styles/registry.js';
import { bridge } from './bridge.js';
import { getExportSettings } from '../ui/exportPanel.js';

function canvasToBlob() {
  return new Promise(resolve => dom.canvas.toBlob(resolve, 'image/png'));
}

// Всегда интерполирует wallTime внутри текущего сегмента сжатой или реальной
// шкалы времени — аналогично resolvePlaybackState() в timeline.js.
// Раньше при includePauses=false возвращался null и кадр брал целую секунду
// предыдущей точки трека, из-за чего при FPS > 1 таймер и время суток
// отставали от времени видеоплеера в среднем на ~0.5 с.
function computeWallTime(currentTrackIdx, startIdx, endIdx, cumCompressed, compressedTime) {
  if (currentTrackIdx < endIdx) {
    const relIdx = currentTrackIdx - startIdx;
    const segStart = cumCompressed[relIdx];
    const segEnd = cumCompressed[relIdx + 1];
    const segLen = segEnd - segStart;
    const frac = segLen > 0 ? Math.min(1, Math.max(0, (compressedTime - segStart) / segLen)) : 0;
    const realStart = state.trackPoints[currentTrackIdx].time;
    const realEnd = state.trackPoints[currentTrackIdx + 1].time;
    return realStart + frac * (realEnd - realStart);
  }
  return state.trackPoints[endIdx].time;
}

function resetExportUI(statusMessage) {
  state.exportInProgress = false;
  dom.progressWrap.style.display = 'none';
  dom.startBtn.disabled = false;
  dom.exportPngBtn.disabled = false;
  if (statusMessage != null) dom.statusText.textContent = statusMessage;
}

export function initExporter() {
  dom.cancelExportBtn.addEventListener('click', () => {
    state.exportCancelled = true;
    if (bridge.isDesktop()) {
      bridge.cancelVideoExport().catch(() => {});
    }
  });

  dom.exportPngBtn.addEventListener('click', async () => {
    if (!state.trackPoints.length) return;
    const dict = i18n[state.currentLang] || i18n.ru;
    const settings = getExportSettings();
    const useStreaming = settings.isDesktop && settings.format !== 'zip_png';

    if (!useStreaming && typeof JSZip === 'undefined') {
      dom.statusText.textContent = 'JSZip не загружен.';
      return;
    }

    if (useStreaming && !settings.ffmpegReady) {
      dom.statusText.textContent = dict.installFfmpegFirst || 'Please install ffmpeg first.';
      return;
    }

    const startPct = parseInt(dom.trimStartRange.value) / 100;
    const endPct = parseInt(dom.trimEndRange.value) / 100;

    const startIdx = Math.floor(startPct * (state.trackPoints.length - 1));
    const endIdx = Math.floor(endPct * (state.trackPoints.length - 1));

    const includePauses = dom.includePausesInput.checked;
    const cumCompressed = buildCumTimeline(state.trackPoints, startIdx, endIdx, includePauses ? null : PAUSE_CAP);

    const totalDuration = cumCompressed[cumCompressed.length - 1];
    const targetFps = settings.fps;

    // Защита от дрейфа float-арифметики и корректный захват неполного хвоста трека
    const FRAME_EPSILON = 1e-6;
    const totalFrames = Math.max(0, Math.ceil(totalDuration * targetFps - FRAME_EPSILON));

    if (!useStreaming && totalFrames > 3000) {
      const proceed = confirm(dict.confirmLargeExport.replace('{n}', totalFrames));
      if (!proceed) return;
    }

    let outputPath = '';
    if (useStreaming) {
      const ext = settings.format === 'h264_mp4' ? '.mp4' : '.mov';
      const saveRes = await bridge.chooseSaveFile(settings.format, `telemetry-${targetFps}fps${ext}`);
      if (!saveRes.ok || !saveRes.path) return;
      outputPath = saveRes.path;
    }

    dom.startBtn.disabled = true;
    dom.exportPngBtn.disabled = true;
    state.exportCancelled = false;
    state.exportInProgress = true;
    dom.progressWrap.style.display = 'flex';
    dom.progressBarFill.style.width = '0%';
    dom.progressText.textContent = '0%';
    dom.statusText.textContent = dict.exportPreparing;

    if (useStreaming) {
      const startRes = await bridge.startVideoExport(
        outputPath,
        settings.format,
        targetFps,
        settings.bgColor,
        totalFrames + 1
      );
      if (!startRes.ok) {
        resetExportUI(`Ошибка запуска ffmpeg: ${startRes.error || ''}`);
        return;
      }

      let frameCounter = 0;
      let cancelled = false;
      let currentTrackIdx = startIdx;

      try {
        for (let frame = 0; frame <= totalFrames; frame++) {
          if (state.exportCancelled) {
            cancelled = true;
            break;
          }

          const compressedTime = frame / targetFps;
          while (currentTrackIdx < endIdx && cumCompressed[currentTrackIdx - startIdx + 1] <= compressedTime + FRAME_EPSILON) {
            currentTrackIdx++;
          }

          const overrideWallTime = computeWallTime(currentTrackIdx, startIdx, endIdx, cumCompressed, compressedTime);
          drawFrame(currentTrackIdx, overrideWallTime);

          const blob = await canvasToBlob();
          await bridge.sendFrame(blob);

          frameCounter++;
          if (frameCounter % 5 === 0 || frame === totalFrames) {
            const pct = Math.min(100, Math.round((frameCounter / Math.max(1, totalFrames + 1)) * 100));
            dom.progressBarFill.style.width = pct + '%';
            dom.progressText.textContent = pct + '%';
            dom.statusText.textContent = `${frameCounter} / ${totalFrames + 1}`;
            await new Promise(r => setTimeout(r, 0));
          }
        }
      } catch (err) {
        await bridge.cancelVideoExport().catch(() => {});
        resetExportUI(`Ошибка экспорта: ${err.message || err}`);
        return;
      }

      if (cancelled) {
        await bridge.cancelVideoExport().catch(() => {});
        resetExportUI(dict.exportCancelled);
        return;
      }

      dom.statusText.textContent = 'Финализация видео...';
      const finRes = await bridge.finishVideoExport();
      if (finRes.ok) {
        resetExportUI(`Готово: ${finRes.output_path}`);
      } else {
        const logHint = finRes.log_path ? ` (лог: ${finRes.log_path})` : '';
        resetExportUI(`Ошибка: ${finRes.error}${logHint}`);
      }
      return;
    }

    // Классический браузерный экспорт в ZIP/PNG (fallback)
    const zip = new JSZip();
    let frameCounter = 1;
    let cancelled = false;
    let currentTrackIdx = startIdx;

    for (let frame = 0; frame <= totalFrames; frame++) {
      if (state.exportCancelled) { cancelled = true; break; }

      const compressedTime = frame / targetFps;
      while (currentTrackIdx < endIdx && cumCompressed[currentTrackIdx - startIdx + 1] <= compressedTime + FRAME_EPSILON) {
        currentTrackIdx++;
      }

      const overrideWallTime = computeWallTime(currentTrackIdx, startIdx, endIdx, cumCompressed, compressedTime);
      drawFrame(currentTrackIdx, overrideWallTime);

      const blob = await canvasToBlob();
      const fileName = `frame_${frameCounter.toString().padStart(5, '0')}.png`;
      zip.file(fileName, blob);

      frameCounter++;

      if (frameCounter % 10 === 0 || frame === totalFrames) {
        const pct = Math.min(100, Math.round((frame / Math.max(1, totalFrames)) * 100));
        dom.progressBarFill.style.width = pct + '%';
        dom.progressText.textContent = pct + '%';
        dom.statusText.textContent = `${frameCounter} / ${totalFrames}`;
        await new Promise(r => setTimeout(r, 0));
      }
    }

    if (cancelled) {
      resetExportUI(dict.exportCancelled);
      return;
    }

    dom.statusText.textContent = 'ZIP...';
    const content = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    }, (metadata) => {
      dom.progressBarFill.style.width = metadata.percent.toFixed(0) + '%';
      dom.progressText.textContent = metadata.percent.toFixed(0) + '%';
    });

    const a = document.createElement('a');
    const objectUrl = URL.createObjectURL(content);
    a.href = objectUrl;
    a.download = `telemetry-${targetFps}fps.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);

    resetExportUI(`ZIP! ${frameCounter - 1} (${targetFps} FPS)`);
  });
}
