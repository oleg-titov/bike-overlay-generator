"""Cross-platform ffmpeg discovery, verification, and automatic installation."""

import os
import shutil
import zipfile
import subprocess
import urllib.request

from .config import (
    IS_WINDOWS,
    IS_MACOS,
    FFMPEG_BIN_NAME,
    FFMPEG_ZIP_URL,
    app_dir,
    no_window_kwargs,
)


def find_ffmpeg():
    """Look for a local ffmpeg binary next to the app first, then on PATH.

    Covers both bundled/auto-downloaded builds in ``./ffmpeg/`` and system
    installations (e.g. Homebrew on macOS).
    """
    base = app_dir()
    local_candidates = [
        os.path.join(base, "ffmpeg", "bin", FFMPEG_BIN_NAME),
        os.path.join(base, "ffmpeg", FFMPEG_BIN_NAME),
        os.path.join(base, FFMPEG_BIN_NAME),
    ]
    for candidate in local_candidates:
        if os.path.isfile(candidate):
            return candidate
    found = shutil.which("ffmpeg")
    if found:
        return found
    if IS_MACOS:
        # Apps launched from Finder do not inherit Homebrew paths in PATH.
        for candidate in (
            "/opt/homebrew/bin/ffmpeg",
            "/usr/local/bin/ffmpeg",
            "/opt/local/bin/ffmpeg",
        ):
            if os.path.isfile(candidate):
                return candidate
    return None


def sanity_check_ffmpeg(ffmpeg_path):
    """Verify that the ffmpeg binary is executable and responds to ``-version``.

    Returns a tuple ``(ok: bool, error_message: str)``.
    Does not reject small binaries upfront because Homebrew/system builds are
    dynamically linked and can legitimately be under 1 MB.
    """
    if not ffmpeg_path or not os.path.isfile(ffmpeg_path):
        return False, "ffmpeg binary path does not exist."

    try:
        file_size = os.path.getsize(ffmpeg_path)
    except OSError as e:
        return False, f"could not read the file ({e})."

    if not IS_WINDOWS and not os.access(ffmpeg_path, os.X_OK):
        try:
            os.chmod(ffmpeg_path, 0o755)
        except OSError as e:
            return (
                False,
                "the file isn't marked executable and couldn't be fixed automatically "
                f'({e}). Try running: chmod +x "{ffmpeg_path}"',
            )

    try:
        result = subprocess.run(
            [ffmpeg_path, "-version"],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=15,
            **no_window_kwargs(),
        )
    except FileNotFoundError:
        return False, "the file could not be launched at all."
    except OSError as e:
        size_hint = (
            f" The file is also only {file_size} bytes, well below a real ffmpeg "
            "build, which points to a corrupted/incomplete download rather than a "
            "permissions issue."
            if file_size < 300_000
            else ""
        )
        hint = (
            "Often caused by antivirus blocking a freshly downloaded .exe."
            if IS_WINDOWS
            else (
                "On macOS this can happen if Gatekeeper is blocking an unsigned "
                f'binary — try: xattr -d com.apple.quarantine "{ffmpeg_path}"'
            )
        )
        return False, f"the OS refused to start it ({e}). {hint}{size_hint}"
    except subprocess.TimeoutExpired:
        return False, "it did not respond (timed out) when asked for its version."

    if result.returncode != 0 or "ffmpeg version" not in (result.stdout or "").lower():
        size_hint = (
            f" (file size: only {file_size} bytes, which also looks like a "
            "corrupted/incomplete download)"
            if file_size < 300_000
            else ""
        )
        return (
            False,
            f"it ran but returned an unexpected result (exit code {result.returncode}){size_hint}.",
        )

    return True, ""


def download_and_install_ffmpeg(progress_cb=None, done_cb=None):
    """Download and extract a static ffmpeg build into ``<app_dir>/ffmpeg/``.

    Parameters
    ----------
    progress_cb : callable(str, int) | None
        Optional callback receiving ``(message, percent)``.
    done_cb : callable(bool, str) | None
        Optional callback receiving ``(ok, path_or_error_message)``.
    """
    def _progress(msg, pct):
        if progress_cb:
            progress_cb(msg, pct)

    def _done(ok, info):
        if done_cb:
            done_cb(ok, info)

    base = app_dir()
    target_dir = os.path.join(base, "ffmpeg")
    zip_path = os.path.join(base, "_ffmpeg_download.zip")

    try:
        os.makedirs(target_dir, exist_ok=True)
        _progress("Connecting...", 0)

        # Send a standard User-Agent because some hosts (e.g. evermeet.cx) may
        # reject default urllib requests with an HTML error page.
        request = urllib.request.Request(
            FFMPEG_ZIP_URL,
            headers={"User-Agent": "Mozilla/5.0 (compatible; overlay-generator/1.0)"},
        )

        downloaded_size = 0
        with urllib.request.urlopen(request, timeout=30) as resp, open(zip_path, "wb") as out:
            total_size = int(resp.headers.get("Content-Length", 0) or 0)
            while True:
                chunk = resp.read(262144)
                if not chunk:
                    break
                out.write(chunk)
                downloaded_size += len(chunk)
                if total_size > 0:
                    pct = min(100, int(downloaded_size * 100 / total_size))
                    _progress(f"Downloading ffmpeg... {pct}%", pct)
                else:
                    _progress(f"Downloading ffmpeg... {downloaded_size // 1024} KB", 0)

        if downloaded_size < 500_000:
            with open(zip_path, "r", encoding="utf-8", errors="replace") as f:
                preview = f.read(300)
            os.remove(zip_path)
            raise RuntimeError(
                f"the server returned only {downloaded_size} bytes instead of a real "
                f"archive (likely an error page, not ffmpeg). Server response started "
                f"with: {preview!r}"
            )

        if not zipfile.is_zipfile(zip_path):
            os.remove(zip_path)
            raise RuntimeError(
                f"downloaded {downloaded_size} bytes but it isn't a valid ZIP file "
                "(the download was likely interrupted or corrupted). Try again."
            )

        _progress("Extracting...", 100)

        if IS_MACOS:
            # evermeet.cx archives contain a flat "ffmpeg" binary at top level.
            with zipfile.ZipFile(zip_path, "r") as z:
                z.extractall(target_dir)
            os.remove(zip_path)
            ffmpeg_path = os.path.join(target_dir, FFMPEG_BIN_NAME)
            if os.path.isfile(ffmpeg_path):
                os.chmod(ffmpeg_path, 0o755)
                # Clear macOS Gatekeeper quarantine flag defensively if present.
                subprocess.run(
                    ["xattr", "-d", "com.apple.quarantine", ffmpeg_path],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
        else:
            with zipfile.ZipFile(zip_path, "r") as z:
                names = z.namelist()
                z.extractall(base)
                top_level = names[0].split("/")[0]

            extracted_root = os.path.join(base, top_level)
            src_bin = os.path.join(extracted_root, "bin")
            dst_bin = os.path.join(target_dir, "bin")
            if os.path.isdir(src_bin):
                if os.path.isdir(dst_bin):
                    shutil.rmtree(dst_bin)
                shutil.move(src_bin, dst_bin)

            shutil.rmtree(extracted_root, ignore_errors=True)
            os.remove(zip_path)
            ffmpeg_path = os.path.join(dst_bin, FFMPEG_BIN_NAME)

        if os.path.isfile(ffmpeg_path):
            _done(True, ffmpeg_path)
        else:
            _done(False, f"Download completed but {FFMPEG_BIN_NAME} was not found in the archive.")
    except Exception as e:
        if os.path.isfile(zip_path):
            try:
                os.remove(zip_path)
            except OSError:
                pass
        _done(False, str(e))
