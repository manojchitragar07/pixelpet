#!/usr/bin/env python3
"""Entrypoint for the Pixel Pet backend API & sprite asset server."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import BackendConfig  # noqa: E402
from app.server import create_server  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Pixel Pet Backend Server")
    parser.add_argument("--host", default=BackendConfig.host)
    parser.add_argument("--port", type=int, default=BackendConfig.port)
    args = parser.parse_args()

    cfg = BackendConfig(host=args.host, port=args.port)
    server = create_server(cfg)
    print(f"Pixel Pet Backend listening on http://{cfg.host}:{cfg.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Pixel Pet Backend...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
