#!/usr/bin/env python3
"""Lightweight static server for the Pixel Pet frontend."""

from __future__ import annotations

import argparse
import mimetypes
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

FRONTEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = FRONTEND_DIR.parent

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")


class FrontendHandler(SimpleHTTPRequestHandler):
    """Serves frontend/ plus shared /packages and fallback /assets directories."""

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/packages/"):
            rel = clean[len("/"):]
            return str((PROJECT_ROOT / rel).resolve())
        if clean.startswith("/assets/"):
            rel = clean[len("/"):]
            return str((PROJECT_ROOT / rel).resolve())
        if clean == "/":
            return str((FRONTEND_DIR / "index.html").resolve())
        rel = clean.lstrip("/")
        return str((FRONTEND_DIR / rel).resolve())


def main() -> None:
    parser = argparse.ArgumentParser(description="Pixel Pet Frontend Server")
    parser.add_argument("--host", default=os.environ.get("PIXEL_PET_FE_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PIXEL_PET_FE_PORT", "3000")))
    args = parser.parse_args()

    handler = partial(FrontendHandler, directory=str(FRONTEND_DIR))
    server = ThreadingHTTPServer((args.host, args.port), handler)
    print(f"Pixel Pet Frontend listening on http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Pixel Pet Frontend...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
