"""Unit and HTTP integration tests for the Pixel Pet backend."""

from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import BackendConfig  # noqa: E402
from app.server import create_server  # noqa: E402


class BackendApiTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        state_file = Path(self._tmp.name) / "pet_state.json"
        cfg = BackendConfig(
            host="127.0.0.1",
            port=0,  # OS-assigned ephemeral port
            assets_dir=PROJECT_ROOT / "assets",
            state_file=state_file,
        )
        self.server = create_server(cfg)
        self.server.quiet = True
        self.port = self.server.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self._tmp.cleanup()

    def _request(self, method: str, path: str, body: dict | None = None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Content-Type": "application/json"} if body is not None else {}
        req = Request(f"{self.base_url}{path}", data=data, headers=headers, method=method)
        opener = build_opener(ProxyHandler({}))
        try:
            with opener.open(req, timeout=3) as resp:
                raw = resp.read()
                return resp.status, dict(resp.headers), raw
        except HTTPError as err:
            with err:
                return err.code, dict(err.headers), err.read()

    def test_health_and_asset_manifest(self) -> None:
        status, headers, raw = self._request("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "*")
        health = json.loads(raw)
        self.assertEqual(health["status"], "ok")
        self.assertEqual(health["assetsAvailable"], 10)
        self.assertEqual(health["assetsTotal"], 10)

        status, _, raw = self._request("GET", "/api/assets/manifest")
        self.assertEqual(status, 200)
        manifest = json.loads(raw)
        self.assertIn("idle", manifest["assets"])
        self.assertIn("walk", manifest["assets"])
        self.assertIn("jump", manifest["assets"])
        self.assertTrue(manifest["assets"]["idle"]["available"])

    def test_spawn_duplicate_prevention_and_remove_lifecycle(self) -> None:
        # Initially away
        status, _, raw = self._request("GET", "/api/pet/state")
        self.assertEqual(status, 200)
        self.assertFalse(json.loads(raw)["state"]["present"])

        # Removing while away does not error
        status, _, raw = self._request("POST", "/api/pet/remove")
        self.assertEqual(status, 200)
        self.assertFalse(json.loads(raw)["removing"])

        # Spawn pet -> 201 Created
        status, _, raw = self._request("POST", "/api/pet/spawn")
        self.assertEqual(status, 201)
        payload = json.loads(raw)
        self.assertTrue(payload["spawned"])
        self.assertTrue(payload["state"]["present"])
        self.assertEqual(payload["state"]["status"], "PLAYING")

        # Duplicate spawn -> safely ignored
        status, _, raw = self._request("POST", "/api/pet/spawn")
        self.assertEqual(status, 200)
        dup = json.loads(raw)
        self.assertFalse(dup["spawned"])
        self.assertEqual(dup["reason"], "already_exists")
        self.assertEqual(dup["state"]["spawn_count"], 1)

        # Sync state validation
        status, _, _ = self._request("PATCH", "/api/pet/state", {"animation_state": "WALKING", "x": 220})
        self.assertEqual(status, 200)
        status, _, _ = self._request("PATCH", "/api/pet/state", {"animation_state": "FLYING"})
        self.assertEqual(status, 400)

        # Begin remove -> LEAVING
        status, _, raw = self._request("POST", "/api/pet/remove")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(raw)["state"]["status"], "LEAVING")

        # Complete exit -> AWAY
        status, _, raw = self._request("POST", "/api/pet/exit-complete")
        self.assertEqual(status, 200)
        end_state = json.loads(raw)["state"]
        self.assertFalse(end_state["present"])
        self.assertEqual(end_state["status"], "AWAY")

    def test_static_asset_serving_and_path_traversal_guard(self) -> None:
        status, headers, raw = self._request("GET", "/assets/animations/idle.png")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("Content-Type"), "image/png")
        self.assertTrue(raw.startswith(b"\x89PNG"))

        status, _, _ = self._request("GET", "/assets/../../backend/main.py")
        self.assertEqual(status, 404)


if __name__ == "__main__":
    unittest.main()
