"""JS API bridge exposed to the frontend via pywebview."""

import json
import os
import threading

try:
    import webview
except ImportError:  # Allows importing backend.api for syntax/unit checks without pywebview
    webview = None

from .config import (
    CODEC_OPTIONS,
    IS_WINDOWS,
    IS_MACOS,
    IS_APPLE_SILICON,
    FFMPEG_MANUAL_PAGE,
)
from .ffmpeg_manager import (
    find_ffmpeg,
    sanity_check_ffmpeg,
    download_and_install_ffmpeg,
)
from .converter import StreamExporter, convert_png_folder


def _dialog_const(name, legacy_name):
    """Resolve pywebview dialog constant across 4.x/5.x/6.x versions."""
    if webview is None:
        return None
    file_dialog = getattr(webview, "FileDialog", None)
    if file_dialog is not None and hasattr(file_dialog, name):
        return getattr(file_dialog, name)
    return getattr(webview, legacy_name, None)


class DesktopApi:
    """Methods exposed to JavaScript as ``window.pywebview.api``."""

    def __init__(self, server):
        self._server = server
        self._window = None
        self._exporter = None
        self._export_lock = threading.Lock()
        self._downloading_ffmpeg = False
        self._folder_cancel_event = None

    def attach_window(self, window):
        """Attach the active pywebview window instance."""
        self._window = window

    def _emit(self, callback_name, payload):
        """Safely invoke a JS callback on ``window.__overlayBridge``."""
        if not self._window:
            return
        try:
            data = json.dumps(payload, ensure_ascii=False)
            self._window.evaluate_js(
                f"window.__overlayBridge && window.__overlayBridge.{callback_name} "
                f"&& window.__overlayBridge.{callback_name}({data});"
            )
        except Exception:
            pass

    # ------------------------------------------------------------------
    # ffmpeg status & installation
    # ------------------------------------------------------------------

    def get_ffmpeg_status(self):
        """Return ffmpeg availability, sanity check result, and codec options."""
        path = find_ffmpeg()
        ok = False
        error = ""
        if path:
            ok, error = sanity_check_ffmpeg(path)

        codecs = [
            {
                "id": codec_id,
                "label": entry["label"],
                "type": entry["type"],
                "ext": entry["ext"],
            }
            for codec_id, entry in CODEC_OPTIONS.items()
        ]
        return {
            "found": bool(path),
            "path": path or "",
            "ok": ok,
            "error": error,
            "is_windows": IS_WINDOWS,
            "is_macos": IS_MACOS,
            "is_apple_silicon": IS_APPLE_SILICON,
            "manual_page": FFMPEG_MANUAL_PAGE,
            "codecs": codecs,
        }

    def download_ffmpeg(self):
        """Download and install ffmpeg in a background thread."""
        if self._downloading_ffmpeg:
            return {"ok": False, "error": "Download is already in progress."}

        existing = find_ffmpeg()
        if existing:
            ok, _ = sanity_check_ffmpeg(existing)
            if ok:
                return {"ok": True, "already_installed": True, "path": existing}

        self._downloading_ffmpeg = True

        def progress_cb(msg, pct):
            self._emit("onFfmpegProgress", {"message": msg, "percent": pct})

        def done_cb(ok, info):
            self._downloading_ffmpeg = False
            self._emit("onFfmpegDone", {"ok": ok, "info": info})

        threading.Thread(
            target=download_and_install_ffmpeg,
            args=(progress_cb, done_cb),
            daemon=True,
        ).start()
        return {"ok": True, "started": True}

    # ------------------------------------------------------------------
    # Native dialogs
    # ------------------------------------------------------------------

    def choose_save_file(self, codec_id="prores_4444", default_name="overlay_output"):
        """Open a native Save dialog with the extension matching ``codec_id``."""
        if not self._window or webview is None:
            return {"ok": False, "path": "", "cancelled": True}

        entry = CODEC_OPTIONS.get(codec_id, CODEC_OPTIONS["prores_4444"])
        ext = entry["ext"]
        if not default_name.lower().endswith(ext):
            base, _ = os.path.splitext(default_name)
            default_name = f"{base}{ext}"

        label = "QuickTime Movie" if ext == ".mov" else "MP4 Video"
        file_types = (f"{label} (*{ext})",)
        save_dialog = _dialog_const("SAVE", "SAVE_DIALOG")

        result = self._window.create_file_dialog(
            save_dialog,
            save_filename=default_name,
            file_types=file_types,
        )
        if not result:
            return {"ok": False, "path": "", "cancelled": True}

        path = result if isinstance(result, str) else result[0]
        if path and not path.lower().endswith(ext):
            path = f"{path}{ext}"
        return {"ok": True, "path": path, "cancelled": False}

    def choose_folder(self):
        """Open a native folder selection dialog."""
        if not self._window or webview is None:
            return {"ok": False, "path": "", "cancelled": True}

        folder_dialog = _dialog_const("FOLDER", "FOLDER_DIALOG")
        result = self._window.create_file_dialog(folder_dialog)
        if not result:
            return {"ok": False, "path": "", "cancelled": True}

        path = result if isinstance(result, str) else result[0]
        return {"ok": True, "path": path, "cancelled": False}

    # ------------------------------------------------------------------
    # Streaming video export (image2pipe via LocalServer POST /api/export/frame)
    # ------------------------------------------------------------------

    def start_video_export(
        self,
        output_path,
        codec_id="prores_4444",
        fps=1,
        bg_color="#000000",
        total_frames=0,
    ):
        """Create a ``StreamExporter`` session and register it on ``LocalServer``."""
        ffmpeg_path = find_ffmpeg()
        if not ffmpeg_path:
            return {"ok": False, "error": "ffmpeg was not found."}

        ok, why = sanity_check_ffmpeg(ffmpeg_path)
        if not ok:
            return {"ok": False, "error": f"ffmpeg looks broken: {why}"}

        if not output_path:
            return {"ok": False, "error": "Output file path is empty."}

        with self._export_lock:
            if self._exporter and self._exporter.is_active:
                return {"ok": False, "error": "Another export session is already active."}

            def progress_cb(pct, cur, total):
                self._emit(
                    "onVideoProgress",
                    {"percent": pct, "current": cur, "total": total},
                )

            try:
                exporter = StreamExporter(
                    ffmpeg_path=ffmpeg_path,
                    out_file=output_path,
                    fps=fps,
                    codec_key=codec_id,
                    bg_color=bg_color,
                    total_frames=total_frames,
                    progress_cb=progress_cb,
                )
                exporter.start()
            except Exception as e:
                return {"ok": False, "error": str(e)}

            self._exporter = exporter
            self._server.set_exporter(exporter)

        return {"ok": True, "output_path": output_path}

    def finish_video_export(self):
        """Finalize the active ``StreamExporter`` and return status + log path."""
        with self._export_lock:
            exporter = self._exporter
            self._exporter = None
            self._server.set_exporter(None)

        if exporter is None:
            return {"ok": False, "error": "No active export session.", "log_path": ""}

        ok, info = exporter.finish()
        log_path = exporter.out_file + ".ffmpeg_log.txt"
        if not os.path.isfile(log_path):
            log_path = ""

        if ok:
            return {"ok": True, "output_path": info, "error": "", "log_path": log_path}
        return {"ok": False, "output_path": "", "error": info, "log_path": log_path}

    def cancel_video_export(self):
        """Cancel any active streaming export or folder conversion."""
        with self._export_lock:
            exporter = self._exporter
            self._exporter = None
            self._server.set_exporter(None)
            cancel_event = self._folder_cancel_event

        if exporter is not None:
            exporter.cancel()
        if cancel_event is not None:
            cancel_event.set()
        return {"ok": True}

    # ------------------------------------------------------------------
    # Classic PNG folder -> video conversion
    # ------------------------------------------------------------------

    def export_png_folder_to_video(
        self,
        folder_path,
        output_path,
        codec_id="prores_4444",
        fps=1,
        bg_color="#000000",
    ):
        """Convert an existing folder of PNG frames in a background thread."""
        ffmpeg_path = find_ffmpeg()
        if not ffmpeg_path:
            return {"ok": False, "error": "ffmpeg was not found."}

        ok, why = sanity_check_ffmpeg(ffmpeg_path)
        if not ok:
            return {"ok": False, "error": f"ffmpeg looks broken: {why}"}

        cancel_event = threading.Event()
        with self._export_lock:
            self._folder_cancel_event = cancel_event

        def progress_cb(pct, cur, total):
            self._emit(
                "onVideoProgress",
                {"percent": pct, "current": cur, "total": total},
            )

        def status_cb(msg):
            self._emit("onFolderConvertStatus", {"message": msg})

        def worker():
            try:
                ok_res, info = convert_png_folder(
                    ffmpeg_path=ffmpeg_path,
                    in_folder=folder_path,
                    out_file=output_path,
                    fps=fps,
                    codec_key=codec_id,
                    bg_color=bg_color,
                    status_cb=status_cb,
                    progress_cb=progress_cb,
                    cancel_event=cancel_event,
                )
                log_path = output_path + ".ffmpeg_log.txt"
                if not os.path.isfile(log_path):
                    log_path = ""
                self._emit(
                    "onFolderConvertDone",
                    {"ok": ok_res, "info": info, "log_path": log_path},
                )
            finally:
                with self._export_lock:
                    if self._folder_cancel_event is cancel_event:
                        self._folder_cancel_event = None

        threading.Thread(target=worker, daemon=True).start()
        return {"ok": True, "started": True}

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    def shutdown(self):
        """Stop active exports cleanly when the application window closes."""
        self.cancel_video_export()
