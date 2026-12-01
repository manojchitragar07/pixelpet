#!/usr/bin/env python3
"""Run Pixel Pet backend (:8000) and frontend (:3000) as separate processes."""

from __future__ import annotations

import signal
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main() -> None:
    backend_cmd = [sys.executable, str(ROOT / "backend" / "main.py")]
    frontend_cmd = [sys.executable, str(ROOT / "frontend" / "server.py")]

    backend_proc = subprocess.Popen(backend_cmd, cwd=str(ROOT))
    frontend_proc = subprocess.Popen(frontend_cmd, cwd=str(ROOT))

    def shutdown(*_args: object) -> None:
        for proc in (frontend_proc, backend_proc):
            if proc.poll() is None:
                proc.terminate()
        for proc in (frontend_proc, backend_proc):
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    print("Pixel Pet dev environment running:")
    print("  Frontend -> http://127.0.0.1:3000")
    print("  Backend  -> http://127.0.0.1:8000")
    print("Press Ctrl+C to stop both services.")

    backend_proc.wait()
    frontend_proc.wait()


if __name__ == "__main__":
    main()
