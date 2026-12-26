#!/usr/bin/env python3
"""Desktop application entry point (pywebview + local HTTP server)."""

import sys

import webview

from backend.config import APP_TITLE
from backend.server import LocalServer
from backend.api import DesktopApi


def main():
    server = LocalServer()
    url = server.start()
    api = DesktopApi(server)

    window = webview.create_window(
        title=APP_TITLE,
        url=url,
        js_api=api,
        width=1440,
        height=900,
        min_size=(1024, 700),
    )
    api.attach_window(window)

    def _on_closing():
        api.shutdown()

    def _on_closed():
        api.shutdown()
        server.stop()

    window.events.closing += _on_closing
    window.events.closed += _on_closed

    try:
        webview.start()
    finally:
        api.shutdown()
        server.stop()


if __name__ == "__main__":
    sys.exit(main() or 0)
