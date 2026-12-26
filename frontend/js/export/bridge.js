// Обёртка над window.pywebview.api и локальным POST /api/export/frame.
// В обычном браузере корректно определяет отсутствие pywebview, позволяя
// использовать классический экспорт в ZIP как fallback.

const listeners = {
  onFfmpegProgress: new Set(),
  onFfmpegDone: new Set(),
  onVideoProgress: new Set(),
  onFolderConvertStatus: new Set(),
  onFolderConvertDone: new Set()
};

window.__overlayBridge = {
  onFfmpegProgress: (payload) => listeners.onFfmpegProgress.forEach(fn => fn(payload)),
  onFfmpegDone: (payload) => listeners.onFfmpegDone.forEach(fn => fn(payload)),
  onVideoProgress: (payload) => listeners.onVideoProgress.forEach(fn => fn(payload)),
  onFolderConvertStatus: (payload) => listeners.onFolderConvertStatus.forEach(fn => fn(payload)),
  onFolderConvertDone: (payload) => listeners.onFolderConvertDone.forEach(fn => fn(payload))
};

export function onBridgeEvent(eventName, handler) {
  if (!listeners[eventName]) return () => {};
  listeners[eventName].add(handler);
  return () => listeners[eventName].delete(handler);
}

export function isDesktop() {
  return Boolean(window.pywebview && window.pywebview.api);
}

export function waitForDesktopReady(timeoutMs = 1500) {
  if (isDesktop()) return Promise.resolve(true);
  return new Promise(resolve => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = setTimeout(() => finish(isDesktop()), timeoutMs);
    window.addEventListener('pywebviewready', () => {
      clearTimeout(timer);
      finish(isDesktop());
    }, { once: true });
  });
}

function requireApi() {
  if (!isDesktop()) {
    throw new Error('Desktop backend (pywebview) is not available.');
  }
  return window.pywebview.api;
}

export const bridge = {
  isDesktop,
  waitForDesktopReady,
  on: onBridgeEvent,

  getFfmpegStatus() {
    return requireApi().get_ffmpeg_status();
  },

  downloadFfmpeg() {
    return requireApi().download_ffmpeg();
  },

  chooseSaveFile(codecId, defaultName) {
    return requireApi().choose_save_file(codecId, defaultName);
  },

  chooseFolder() {
    return requireApi().choose_folder();
  },

  startVideoExport(outputPath, codecId, fps, bgColor, totalFrames) {
    return requireApi().start_video_export(outputPath, codecId, fps, bgColor, totalFrames);
  },

  async sendFrame(pngBlob) {
    const res = await fetch('/api/export/frame', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: pngBlob
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const data = await res.json();
        if (data && data.error) msg = data.error;
      } catch (_) {}
      throw new Error(msg);
    }
    return res.json();
  },

  finishVideoExport() {
    return requireApi().finish_video_export();
  },

  cancelVideoExport() {
    return requireApi().cancel_video_export();
  },

  exportPngFolderToVideo(folderPath, outputPath, codecId, fps, bgColor) {
    return requireApi().export_png_folder_to_video(folderPath, outputPath, codecId, fps, bgColor);
  }
};
