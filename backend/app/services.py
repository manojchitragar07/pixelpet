"""Business logic services for Pixel Pet backend API."""

from __future__ import annotations

import time
from pathlib import Path
from typing import Any, Dict, Tuple

from .models import (
    SPRITE_CATALOG,
    VALID_STATES,
    VALID_STATUSES,
    PetSessionState,
)
from .store import PetStateStore


class PetService:
    """Encapsulates pet lifecycle rules, duplicate prevention, and asset metadata."""

    def __init__(self, store: PetStateStore, assets_dir: Path) -> None:
        self._store = store
        self._assets_dir = assets_dir
        self._started_at = time.monotonic()

    def get_health(self) -> Dict[str, Any]:
        manifest = self.get_assets_manifest()
        return {
            "status": "ok",
            "service": "pixel-pet-backend",
            "uptimeSeconds": round(time.monotonic() - self._started_at, 2),
            "assetsAvailable": manifest["availableCount"],
            "assetsTotal": manifest["totalCount"],
        }

    def get_assets_manifest(self) -> Dict[str, Any]:
        items: Dict[str, Any] = {}
        available_count = 0
        for spec in SPRITE_CATALOG:
            exists = (self._assets_dir / spec.relative_path).is_file()
            if exists:
                available_count += 1
            items[spec.key] = spec.to_dict(available=exists)

        return {
            "character": "Mochi",
            "frameSize": {"width": 32, "height": 32},
            "availableCount": available_count,
            "totalCount": len(SPRITE_CATALOG),
            "assets": items,
        }

    def get_state(self) -> Dict[str, Any]:
        return self._store.read().to_dict()

    def spawn_pet(self) -> Tuple[int, Dict[str, Any]]:
        current = self._store.read()
        if current.present:
            return 200, {
                "ok": True,
                "spawned": False,
                "reason": "already_exists",
                "state": current.to_dict(),
            }

        def _apply(s: PetSessionState) -> None:
            s.present = True
            s.status = "PLAYING"
            s.animation_state = "IDLE"
            s.spawn_count += 1

        updated = self._store.mutate(_apply)
        return 201, {
            "ok": True,
            "spawned": True,
            "state": updated.to_dict(),
        }

    def begin_remove(self) -> Tuple[int, Dict[str, Any]]:
        current = self._store.read()
        if not current.present:
            return 200, {
                "ok": True,
                "removing": False,
                "reason": "already_away",
                "state": current.to_dict(),
            }

        if current.status == "LEAVING":
            return 200, {
                "ok": True,
                "removing": True,
                "reason": "already_leaving",
                "state": current.to_dict(),
            }

        def _apply(s: PetSessionState) -> None:
            s.status = "LEAVING"
            s.animation_state = "EXITING"

        updated = self._store.mutate(_apply)
        return 200, {
            "ok": True,
            "removing": True,
            "state": updated.to_dict(),
        }

    def complete_exit(self) -> Tuple[int, Dict[str, Any]]:
        def _apply(s: PetSessionState) -> None:
            s.present = False
            s.status = "AWAY"
            s.animation_state = "IDLE"

        updated = self._store.mutate(_apply)
        return 200, {
            "ok": True,
            "removed": True,
            "state": updated.to_dict(),
        }

    def sync_state(self, payload: Dict[str, Any]) -> Tuple[int, Dict[str, Any]]:
        if not isinstance(payload, dict):
            return 400, {"ok": False, "error": "Invalid JSON object."}

        next_status = payload.get("status")
        next_anim = payload.get("animation_state")
        if next_status is not None and next_status not in VALID_STATUSES:
            return 400, {"ok": False, "error": f"Invalid status: {next_status}"}
        if next_anim is not None and next_anim not in VALID_STATES:
            return 400, {"ok": False, "error": f"Invalid animation_state: {next_anim}"}

        def _apply(s: PetSessionState) -> None:
            if "present" in payload:
                s.present = bool(payload["present"])
            if next_status is not None:
                s.status = next_status
            if next_anim is not None:
                s.animation_state = next_anim
            if "x" in payload and isinstance(payload["x"], (int, float)):
                s.x = int(payload["x"])
            if "facing" in payload and payload["facing"] in (-1, 1):
                s.facing = int(payload["facing"])

        updated = self._store.mutate(_apply)
        return 200, {"ok": True, "state": updated.to_dict()}
