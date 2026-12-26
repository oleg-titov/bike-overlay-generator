"""Lightweight local HTTP server for frontend assets and binary frame upload."""

import json
import os
import threading
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from .config import frontend_dir


class _OverlayRequestHandler(SimpleHTTPRequestHandler):
    """Serves static files from ``frontend/`` and accepts PNG frame POSTs."""

    # Explicit MIME types so ES modules always load cleanly on all platforms.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".css": "text/css",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".wasm": "application/wasm",
    }

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path != "/api/export/frame":
            self._send_json(404, {"ok": False, "error": "Not found"})
            return

        exporter = self.server.get_exporter()
        if exporter is None or not exporter.is_active:
            self._send_json(409, {"ok": False, "error": "No active export session."})
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"ok": False, "error": "Invalid Content-Length header."})
            return

        if content_length <= 0:
            self._send_json(400, {"ok": False, "error": "Empty request body."})
            return

        png_bytes = self.rfile.read(content_length)
        try:
            exporter.write_frame(png_bytes)
        except Exception as e:
            self._send_json(500, {"ok": False, "error": str(e)})
            return

        self._send_json(200, {"ok": True, "frames": exporter.frames_written})

    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        # Avoid stale cached JS/CSS modules during development and updates.
        if self.command == "GET":
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format, *args):
        # Silence per-request access logs to keep desktop app output clean.
        pass


class _OverlayHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, server_address, handler_class, exporter_getter):
        self._exporter_getter = exporter_getter
        super().__init__(server_address, handler_class)

    def get_exporter(self):
        return self._exporter_getter() if self._exporter_getter else None


class LocalServer:
    """Manages a ``ThreadingHTTPServer`` bound to a free port on ``127.0.0.1``."""

    def __init__(self, static_dir=None, host="127.0.0.1", port=0):
        self.static_dir = static_dir or frontend_dir()
        if not os.path.isdir(self.static_dir):
            raise FileNotFoundError(f"Frontend directory not found: {self.static_dir}")
        self.host = host
        self.port = port
        self._exporter = None
        self._lock = threading.Lock()
        self._httpd = None
        self._thread = None

    @property
    def url(self):
        if not self._httpd:
            return None
        host, port = self._httpd.server_address[:2]
        return f"http://{host}:{port}"

    def set_exporter(self, exporter):
        """Set or clear the active ``StreamExporter`` receiving POST frames."""
        with self._lock:
            self._exporter = exporter

    def get_exporter(self):
        with self._lock:
            return self._exporter

    def start(self):
        """Start serving in a background daemon thread and return the base URL."""
        if self._httpd is not None:
            return self.url

        handler = functools.partial(_OverlayRequestHandler, directory=self.static_dir)
        self._httpd = _OverlayHTTPServer(
            (self.host, self.port),
            handler,
            exporter_getter=self.get_exporter,
        )
        self.port = self._httpd.server_address[1]
        self._thread = threading.Thread(target=self._httpd.serve_forever, daemon=True)
        self._thread.start()
        return self.url

    def stop(self):
        """Shut down the HTTP server cleanly."""
        if self._httpd is None:
            return
        httpd = self._httpd
        self._httpd = None
        httpd.shutdown()
        httpd.server_close()
        if self._thread:
            self._thread.join(timeout=5)
            self._thread = None
