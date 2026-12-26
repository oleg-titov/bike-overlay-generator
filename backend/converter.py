"""Video conversion engines: streaming image2pipe and classic PNG folder."""

import os
import re
import shutil
import threading
import subprocess

from .config import CODEC_OPTIONS, IMAGE_EXTS, no_window_kwargs


def natural_sort_key(name):
    """Split a filename into text/number chunks for numeric order
    (frame_2.png before frame_10.png)."""
    return [
        int(chunk) if chunk.isdigit() else chunk.lower()
        for chunk in re.split(r"(\d+)", name)
    ]


def _resolve_codec(codec_key):
    """Look up a codec config by key (or legacy label)."""
    if codec_key in CODEC_OPTIONS:
        return CODEC_OPTIONS[codec_key]
    for entry in CODEC_OPTIONS.values():
        if entry["label"] == codec_key:
            return entry
    raise ValueError(f"Unknown codec option: {codec_key}")


def _build_ffmpeg_cmd(ffmpeg_path, input_args, fps_val, codec_entry, bg_color, out_file):
    """Construct the ffmpeg command line for alpha MOV or flattened H.264 MP4."""
    if codec_entry["type"] == "alpha":
        return [
            ffmpeg_path, "-y",
            "-framerate", str(fps_val),
            *input_args,
            *codec_entry["args"],
            "-progress", "pipe:1",
            "-nostats",
            out_file,
        ]

    # flatten_mp4: composite transparent PNGs onto a solid background color
    # using scale2ref so the output resolution doesn't need to be known upfront.
    return [
        ffmpeg_path, "-y",
        "-framerate", str(fps_val),
        *input_args,
        "-f", "lavfi",
        "-i", f"color=c={bg_color}:s=64x64:r={fps_val}",
        "-filter_complex",
        "[1:v][0:v]scale2ref[bg][fg];[bg]setsar=1[bg2];"
        "[bg2][fg]overlay=shortest=1,format=yuv420p",
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-crf", "18",
        "-progress", "pipe:1",
        "-nostats",
        out_file,
    ]


def _write_log_file(out_file, log_lines):
    """Disabled: do not create sidecar .ffmpeg_log.txt files."""
    return None


class StreamExporter:
    """Streams raw PNG frames directly into ffmpeg stdin via ``image2pipe``.

    Reads ffmpeg output on a background thread so pipes never deadlock while
    the caller writes frame bytes. Supports clean finish, cancellation, and
    diagnostic log generation.
    """

    def __init__(
        self,
        ffmpeg_path,
        out_file,
        fps,
        codec_key="prores_4444",
        bg_color="#000000",
        total_frames=0,
        progress_cb=None,
    ):
        self.ffmpeg_path = ffmpeg_path
        self.out_file = out_file
        self.fps = float(fps)
        if self.fps <= 0:
            raise ValueError("Frame rate must be a positive number.")
        self.codec_entry = _resolve_codec(codec_key)
        self.bg_color = bg_color or "#000000"
        self.total_frames = max(0, int(total_frames or 0))
        self.progress_cb = progress_cb

        self._proc = None
        self._reader_thread = None
        self._log_lines = []
        self._write_lock = threading.Lock()
        self._cancelled = False
        self._closed = False
        self._frames_written = 0
        self._last_encoded_frame = 0

    @property
    def is_active(self):
        return self._proc is not None and not self._closed and not self._cancelled

    @property
    def frames_written(self):
        return self._frames_written

    @property
    def cancelled(self):
        return self._cancelled

    def start(self):
        """Launch the ffmpeg subprocess and background output reader."""
        if self._proc is not None:
            raise RuntimeError("StreamExporter session has already been started.")

        out_dir = os.path.dirname(os.path.abspath(self.out_file))
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)

        cmd = _build_ffmpeg_cmd(
            self.ffmpeg_path,
            ["-f", "image2pipe", "-vcodec", "png", "-i", "pipe:0"],
            self.fps,
            self.codec_entry,
            self.bg_color,
            self.out_file,
        )

        self._proc = subprocess.Popen(
            cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            bufsize=0,
            **no_window_kwargs(),
        )
        self._reader_thread = threading.Thread(target=self._read_output, daemon=True)
        self._reader_thread.start()

    def _read_output(self):
        if not self._proc or not self._proc.stdout:
            return
        for raw_line in iter(self._proc.stdout.readline, b""):
            line = raw_line.decode("utf-8", errors="replace").rstrip("\r\n")
            self._log_lines.append(line)
            stripped = line.strip()
            if stripped.startswith("frame="):
                try:
                    cur = int(stripped.split("=", 1)[1])
                    self._last_encoded_frame = cur
                    if self.progress_cb and self.total_frames > 0:
                        pct = min(100, int(cur * 100 / self.total_frames))
                        self.progress_cb(pct, cur, self.total_frames)
                except ValueError:
                    pass

    def write_frame(self, png_bytes):
        """Write one raw PNG frame into ffmpeg stdin (thread-safe)."""
        if not png_bytes:
            raise ValueError("Empty PNG frame payload.")
        with self._write_lock:
            if self._cancelled:
                raise RuntimeError("Export was cancelled.")
            if self._closed or self._proc is None or self._proc.stdin is None:
                raise RuntimeError("StreamExporter session is not active.")
            if self._proc.poll() is not None:
                raise RuntimeError(
                    f"ffmpeg terminated unexpectedly with exit code {self._proc.returncode}."
                )
            try:
                self._proc.stdin.write(png_bytes)
                self._proc.stdin.flush()
                self._frames_written += 1
            except (BrokenPipeError, OSError) as e:
                raise RuntimeError(f"Failed to write frame to ffmpeg stdin: {e}") from e

    def finish(self):
        """Close stdin, wait for ffmpeg to finalize the output file, and write log.

        Returns a tuple ``(ok: bool, info: str)`` where ``info`` is the output
        file path on success or an error description on failure.
        """
        with self._write_lock:
            if self._closed:
                return False, "StreamExporter session is already closed."
            self._closed = True
            proc = self._proc
            if proc and proc.stdin:
                try:
                    proc.stdin.close()
                except OSError:
                    pass

        if not proc:
            return False, "ffmpeg process was never started."

        proc.wait()
        if self._reader_thread:
            self._reader_thread.join(timeout=10)

        log_path = _write_log_file(self.out_file, self._log_lines)

        if self._cancelled:
            if os.path.isfile(self.out_file):
                try:
                    os.remove(self.out_file)
                except OSError:
                    pass
            return False, "Export cancelled."

        if proc.returncode == 0 and os.path.isfile(self.out_file):
            return True, self.out_file

        tail = "\n".join(self._log_lines[-15:]) if self._log_lines else "(ffmpeg produced no output at all)"
        msg = f"ffmpeg exited with code {proc.returncode}.\n\nLast lines from ffmpeg:\n{tail}"
        if log_path:
            msg += f"\n\nFull log saved to:\n{log_path}"
        return False, msg

    def cancel(self):
        """Cancel the active export and terminate the ffmpeg subprocess."""
        with self._write_lock:
            self._cancelled = True
            self._closed = True
            proc = self._proc
            if proc and proc.stdin:
                try:
                    proc.stdin.close()
                except OSError:
                    pass

        if proc and proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)
            except OSError:
                pass

        if self._reader_thread:
            self._reader_thread.join(timeout=5)

        if os.path.isfile(self.out_file):
            try:
                os.remove(self.out_file)
            except OSError:
                pass


def convert_png_folder(
    ffmpeg_path,
    in_folder,
    out_file,
    fps,
    codec_key="prores_4444",
    bg_color="#000000",
    status_cb=None,
    progress_cb=None,
    cancel_event=None,
):
    """Convert an existing folder of PNG frames into MOV/MP4.

    Preserves the natural sorting and temporary hardlink sequence approach from
    ``png2mov_converter.py`` (with file copy fallback across drives).

    Returns ``(ok: bool, info: str)``.
    """
    fps_val = float(fps)
    if fps_val <= 0:
        return False, "Frame rate must be a positive number."
    if not os.path.isdir(in_folder):
        return False, "Input folder does not exist."

    frames = [f for f in os.listdir(in_folder) if f.lower().endswith(IMAGE_EXTS)]
    if not frames:
        return False, "No PNG files were found in that folder."
    frames.sort(key=natural_sort_key)

    codec_entry = _resolve_codec(codec_key)
    seq_dir = os.path.join(in_folder, "_seq_tmp_for_export")
    if os.path.isdir(seq_dir):
        shutil.rmtree(seq_dir)
    os.makedirs(seq_dir)

    try:
        for i, fname in enumerate(frames):
            if cancel_event and cancel_event.is_set():
                return False, "Export cancelled."
            src = os.path.join(in_folder, fname)
            dst = os.path.join(seq_dir, f"seq_{i:08d}.png")
            try:
                os.link(src, dst)
            except OSError:
                shutil.copyfile(src, dst)

        total_frames = len(frames)
        pattern = os.path.join(seq_dir, "seq_%08d.png")
        cmd = _build_ffmpeg_cmd(
            ffmpeg_path,
            ["-i", pattern],
            fps_val,
            codec_entry,
            bg_color or "#000000",
            out_file,
        )

        if status_cb:
            status_cb(f"Encoding {total_frames} frames...")

        log_lines = []
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            **no_window_kwargs(),
        )

        for line in proc.stdout:
            if cancel_event and cancel_event.is_set():
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait(timeout=5)
                return False, "Export cancelled."

            line = line.rstrip("\n")
            log_lines.append(line)
            stripped = line.strip()
            if stripped.startswith("frame="):
                try:
                    cur = int(stripped.split("=", 1)[1])
                    pct = min(100, int(cur * 100 / total_frames))
                    if progress_cb:
                        progress_cb(pct, cur, total_frames)
                except ValueError:
                    pass

        proc.wait()
        log_path = _write_log_file(out_file, log_lines)

        if proc.returncode == 0 and os.path.isfile(out_file):
            return True, out_file

        tail = "\n".join(log_lines[-15:]) if log_lines else "(ffmpeg produced no output at all)"
        msg = f"ffmpeg exited with code {proc.returncode}.\n\nLast lines from ffmpeg:\n{tail}"
        if log_path:
            msg += f"\n\nFull log saved to:\n{log_path}"
        return False, msg
    finally:
        shutil.rmtree(seq_dir, ignore_errors=True)
