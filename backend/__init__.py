"""Backend package for the Bike Overlay Generator desktop application."""

from .config import APP_TITLE, CODEC_OPTIONS, app_dir
from .ffmpeg_manager import find_ffmpeg, sanity_check_ffmpeg, download_and_install_ffmpeg
from .converter import StreamExporter, convert_png_folder, natural_sort_key
from .server import LocalServer

__all__ = [
    "APP_TITLE",
    "CODEC_OPTIONS",
    "app_dir",
    "find_ffmpeg",
    "sanity_check_ffmpeg",
    "download_and_install_ffmpeg",
    "StreamExporter",
    "convert_png_folder",
    "natural_sort_key",
    "LocalServer",
]
