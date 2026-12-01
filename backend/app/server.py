"""HTTP server and routing for the Pixel Pet backend API."""

from __future__ import annotations

import json
import mimetypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.parse import unquote, urlparse

from .config import BackendConfig
from .services import PetService
from .store import PetStateStore


class PixelPetHTTPServer(ThreadingHTTPServer):
    """ThreadingHTTPServer carrying shared service and config instances."""

    allow_reuse_address = True

    def __init__(
        self,
        server_address: tuple[str, int],
        config: BackendConfig,
        service: PetService,
    ) -> None:
        self.config = config
        self.service = service
        super().__init__(server_address, PixelPetRequestHandler)


class PixelPetRequestHandler(BaseHTTPRequestHandler):
    """Handles REST JSON endpoints and static sprite assets."""

    server: PixelPetHTTPServer

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        # Concise request logging; silenced during unit tests if quiet flag set.
        if getattr(self.server, "quiet", False):
            return
        super().log_message(format, *args)

    def _send_cors_headers(self) -> None:
        origin = self.server.config.cors_origin
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _send_json(self, status_code: int, payload: Dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> Optional[Dict[str, Any]]:
        length_header = self.headers.get("Content-Length", "0")
        try:
            length = int(length_header)
        except ValueError:
            return None
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None

    def _serve_asset(self, url_path: str) -> None:
        rel_part = unquote(url_path[len("/assets/"):]).lstrip("/")
        assets_root = self.server.config.assets_dir.resolve()
        candidate = (assets_root / rel_part).resolve()

        # Prevent directory traversal outside assets/
        if assets_root not in candidate.parents or not candidate.is_file():
            self._send_json(404, {"ok": False, "error": "Asset not found."})
            return

        content_type, _ = mimetypes.guess_type(str(candidate))
        data = candidate.read_bytes()
        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Type", content_type or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "public, max-age=3600")
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        svc = self.server.service

        if path == "/api/health":
            self._send_json(200, svc.get_health())
        elif path == "/api/assets/manifest":
            self._send_json(200, svc.get_assets_manifest())
        elif path == "/api/pet/state":
            self._send_json(200, {"ok": True, "state": svc.get_state()})
        elif path.startswith("/assets/"):
            self._serve_asset(path)
        else:
            self._send_json(404, {"ok": False, "error": "Endpoint not found."})

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        svc = self.server.service

        if path == "/api/pet/spawn":
            code, body = svc.spawn_pet()
            self._send_json(code, body)
        elif path == "/api/pet/remove":
            code, body = svc.begin_remove()
            self._send_json(code, body)
        elif path == "/api/pet/exit-complete":
            code, body = svc.complete_exit()
            self._send_json(code, body)
        else:
            self._send_json(404, {"ok": False, "error": "Endpoint not found."})

    def do_PATCH(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path != "/api/pet/state":
            self._send_json(404, {"ok": False, "error": "Endpoint not found."})
            return

        payload = self._read_json_body()
        if payload is None:
            self._send_json(400, {"ok": False, "error": "Malformed JSON body."})
            return

        code, body = self.server.service.sync_state(payload)
        self._send_json(code, body)


def create_server(config: Optional[BackendConfig] = None) -> PixelPetHTTPServer:
    cfg = config or BackendConfig()
    store = PetStateStore(cfg.state_file)
    service = PetService(store, cfg.assets_dir)
    return PixelPetHTTPServer((cfg.host, cfg.port), cfg, service)
