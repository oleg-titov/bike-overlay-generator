import { dom, state } from '../state.js';
import { t } from '../i18n/index.js';
import { bridge } from '../export/bridge.js';

let ffmpegReady = false;
let isDesktopMode = false;
let ffmpegStatusKey = 'ffmpegChecking';

export function getExportSettings() {
  const formatEl = document.getElementById('exportFormatSelect');
  const fpsEl = document.getElementById('exportFpsInput');
  const bgEl = document.getElementById('exportBgColor');

  const format = formatEl ? formatEl.value : 'zip_png';
  const fpsRaw = fpsEl ? parseFloat(fpsEl.value) : 1;
  const fps = (!isNaN(fpsRaw) && fpsRaw > 0) ? fpsRaw : 1;
  const bgColor = bgEl ? bgEl.value : '#000000';

  return { format, fps, bgColor, isDesktop: isDesktopMode, ffmpegReady };
}

export function updateExportButtonLabel() {
  const btn = dom.exportPngBtn;
  if (!btn) return;
  const { format } = getExportSettings();
  if (!isDesktopMode || format === 'zip_png') {
    btn.textContent = t('exportPngBtn');
  } else if (format === 'h264_mp4') {
    btn.textContent = t('exportMp4Btn');
  } else {
    btn.textContent = t('exportMovBtn');
  }
}

export function updateExportPanelLocale() {
  const map = {
    lblExportFormat: 'exportFormatLabel',
    lblExportBg: 'exportBgLabel',
    optFmtProres: 'optFmtProres',
    optFmtQtrle: 'optFmtQtrle',
    optFmtH264: 'optFmtH264',
    optFmtZip: 'optFmtZip',
    downloadFfmpegBtn: 'downloadFfmpegBtn',
    convertFolderBtn: 'convertFolderBtn'
  };
  Object.entries(map).forEach(([elId, key]) => {
    const el = document.getElementById(elId);
    if (el) el.textContent = t(key);
  });

  const statusEl = document.getElementById('ffmpegStatusText');
  if (statusEl && ffmpegStatusKey) {
    statusEl.textContent = t(ffmpegStatusKey);
  }
}

function updateBgColorVisibility() {
  const formatEl = document.getElementById('exportFormatSelect');
  const bgWrap = document.getElementById('exportBgWrap');
  if (!formatEl || !bgWrap) return;
  bgWrap.style.display = formatEl.value === 'h264_mp4' ? '' : 'none';
}

function setFfmpegBadge(key, ok, neutral = false) {
  ffmpegStatusKey = key;
  const statusEl = document.getElementById('ffmpegStatusText');
  const dlBtn = document.getElementById('downloadFfmpegBtn');
  if (statusEl) {
    statusEl.textContent = t(key);
    statusEl.style.color = neutral ? '#aaa' : (ok ? '#4caf50' : '#ff9800');
  }
  if (dlBtn) {
    dlBtn.style.display = (ok || neutral) ? 'none' : '';
  }
}

async function refreshFfmpegStatus() {
  if (!isDesktopMode) return;
  try {
    const info = await bridge.getFfmpegStatus();
    if (info.found && info.ok) {
      ffmpegReady = true;
      setFfmpegBadge('ffmpegReady', true);
    } else if (info.found && !info.ok) {
      ffmpegReady = false;
      setFfmpegBadge('ffmpegBroken', false);
    } else {
      ffmpegReady = false;
      setFfmpegBadge('ffmpegNotFound', false);
    }
  } catch (err) {
    ffmpegReady = false;
    setFfmpegBadge('ffmpegCheckError', false);
  }
}

export async function initExportPanel() {
  const formatEl = document.getElementById('exportFormatSelect');
  const fpsEl = document.getElementById('exportFpsInput');
  const dlBtn = document.getElementById('downloadFfmpegBtn');
  const folderBtn = document.getElementById('convertFolderBtn');

  if (formatEl) {
    formatEl.addEventListener('change', () => {
      updateBgColorVisibility();
      updateExportButtonLabel();
    });
  }

  document.querySelectorAll('[data-fps-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!fpsEl) return;
      fpsEl.value = btn.getAttribute('data-fps-preset');
    });
  });

  updateBgColorVisibility();
  updateExportPanelLocale();

  isDesktopMode = await bridge.waitForDesktopReady(1200);

  if (!isDesktopMode) {
    // В обычном браузере оставляем только ZIP/PNG
    if (formatEl) {
      Array.from(formatEl.options).forEach(opt => {
        if (opt.value !== 'zip_png') opt.disabled = true;
      });
      formatEl.value = 'zip_png';
    }
    setFfmpegBadge('browserModeOnly', false, true);
    if (folderBtn) folderBtn.style.display = 'none';
    updateBgColorVisibility();
    updateExportButtonLabel();
    return;
  }

  // Десктопный режим (pywebview)
  if (formatEl) formatEl.value = 'prores_4444';
  if (folderBtn) folderBtn.style.display = '';
  updateBgColorVisibility();
  updateExportButtonLabel();

  bridge.on('onFfmpegProgress', ({ message, percent }) => {
    dom.progressWrap.style.display = 'flex';
    dom.progressBarFill.style.width = `${percent || 0}%`;
    dom.progressText.textContent = `${percent || 0}%`;
    dom.statusText.textContent = message;
  });

  bridge.on('onFfmpegDone', async ({ ok, info }) => {
    if (dlBtn) dlBtn.disabled = false;
    dom.progressWrap.style.display = 'none';
    if (ok) {
      dom.statusText.textContent = t('ffmpegReady');
      await refreshFfmpegStatus();
    } else {
      dom.statusText.textContent = `${t('ffmpegCheckError')}: ${info}`;
      setFfmpegBadge('ffmpegNotFound', false);
    }
  });

  bridge.on('onVideoProgress', ({ percent, current, total }) => {
    dom.progressBarFill.style.width = `${percent}%`;
    dom.progressText.textContent = `${percent}%`;
    dom.statusText.textContent = `${current} / ${total}`;
  });

  bridge.on('onFolderConvertStatus', ({ message }) => {
    dom.statusText.textContent = message;
  });

  bridge.on('onFolderConvertDone', ({ ok, info, log_path }) => {
    dom.progressWrap.style.display = 'none';
    if (folderBtn) folderBtn.disabled = false;
    dom.exportPngBtn.disabled = !state.trackPoints.length;
    if (ok) {
      dom.statusText.textContent = info;
    } else {
      const extra = log_path ? ` (log: ${log_path})` : '';
      dom.statusText.textContent = `${info}${extra}`;
    }
  });

  if (dlBtn) {
    dlBtn.addEventListener('click', async () => {
      dlBtn.disabled = true;
      const res = await bridge.downloadFfmpeg();
      if (!res.ok) {
        dlBtn.disabled = false;
        dom.statusText.textContent = res.error || t('ffmpegCheckError');
      }
    });
  }

  if (folderBtn) {
    folderBtn.addEventListener('click', async () => {
      if (!ffmpegReady) {
        dom.statusText.textContent = t('ffmpegNotFound');
        return;
      }
      const { format, fps, bgColor } = getExportSettings();
      const codecId = format === 'zip_png' ? 'prores_4444' : format;

      const folderRes = await bridge.chooseFolder();
      if (!folderRes.ok || !folderRes.path) return;

      const saveRes = await bridge.chooseSaveFile(codecId, 'overlay_output');
      if (!saveRes.ok || !saveRes.path) return;

      folderBtn.disabled = true;
      dom.progressWrap.style.display = 'flex';
      dom.progressBarFill.style.width = '0%';
      dom.progressText.textContent = '0%';

      const startRes = await bridge.exportPngFolderToVideo(
        folderRes.path,
        saveRes.path,
        codecId,
        fps,
        bgColor
      );
      if (!startRes.ok) {
        folderBtn.disabled = false;
        dom.progressWrap.style.display = 'none';
        dom.statusText.textContent = startRes.error || '';
      }
    });
  }

  await refreshFfmpegStatus();
}
