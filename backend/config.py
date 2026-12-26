"""Shared configuration, constants, and codec definitions for the backend."""

import os
import sys
import platform
import subprocess

APP_VERSION = "0.2.0"
APP_TITLE = f"Bike Overlay Generator {APP_VERSION}"
IMAGE_EXTS = (".png",)

IS_WINDOWS = sys.platform == "win32"
IS_MACOS = sys.platform == "darwin"
IS_APPLE_SILICON = IS_MACOS and platform.machine() == "arm64"
FFMPEG_BIN_NAME = "ffmpeg.exe" if IS_WINDOWS else "ffmpeg"

# Direct-download URLs for a self-contained, static ffmpeg build per OS.
# Windows: stable "essentials" build (nested in a folder with a bin/ subfolder).
# macOS: static Intel binary (also runs under Rosetta 2 on Apple Silicon).
if IS_MACOS:
    FFMPEG_ZIP_URL = "https://evermeet.cx/ffmpeg/getrelease/zip"
    FFMPEG_MANUAL_PAGE = "https://evermeet.cx/ffmpeg/"
else:
    FFMPEG_ZIP_URL = "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip"
    FFMPEG_MANUAL_PAGE = "https://www.gyan.dev/ffmpeg/builds/"

CODEC_OPTIONS = {
    "prores_4444": {
        "label": "Apple ProRes 4444 (.mov) - alpha channel, best quality",
        "type": "alpha",
        "ext": ".mov",
        "args": [
            "-c:v", "prores_ks",
            "-profile:v", "4444",
            "-pix_fmt", "yuva444p10le",
            "-alpha_bits", "16",
        ],
    },
    "qtrle": {
        "label": "QuickTime Animation / qtrle (.mov) - alpha channel, smaller file",
        "type": "alpha",
        "ext": ".mov",
        "args": [
            "-c:v", "qtrle",
            "-pix_fmt", "argb",
        ],
    },
    "h264_mp4": {
        "label": "H.264 MP4 - NO transparency, flattened onto a background color",
        "type": "flatten_mp4",
        "ext": ".mp4",
    },
}


def app_dir():
    """Return the application root directory (PyInstaller-compatible).

    - When running from source, this file lives in ``<root>/backend/config.py``,
      so we return the parent of ``backend/``.
    - When frozen as a macOS ``.app`` bundle (``Foo.app/Contents/MacOS/Foo``),
      we return the directory containing ``Foo.app`` so downloaded ``ffmpeg``
      lives next to the app instead of inside the signed bundle.
    - When frozen on Windows / Linux, we return the directory containing the exe.
    """
    if getattr(sys, "frozen", False):
        exe_dir = os.path.dirname(os.path.abspath(sys.executable))
        if IS_MACOS and exe_dir.endswith(os.path.join(".app", "Contents", "MacOS")):
            return os.path.dirname(os.path.dirname(os.path.dirname(exe_dir)))
        return exe_dir
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def frontend_dir():
    """Return the path to the frontend static assets directory."""
    if getattr(sys, "frozen", False):
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            bundled = os.path.join(meipass, "frontend")
            if os.path.isdir(bundled):
                return bundled
        if IS_MACOS:
            exe_dir = os.path.dirname(os.path.abspath(sys.executable))
            resources_dir = os.path.normpath(
                os.path.join(exe_dir, "..", "Resources", "frontend")
            )
            if os.path.isdir(resources_dir):
                return resources_dir
    return os.path.join(app_dir(), "frontend")


def no_window_kwargs():
    """Prevent a console window flash on Windows when launching subprocesses."""
    kwargs = {}
    if os.name == "nt":
        kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
    return kwargs
