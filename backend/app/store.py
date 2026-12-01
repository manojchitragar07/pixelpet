"""Thread-safe JSON persistence store for Pixel Pet session state."""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Callable

from .models import PetSessionState, utc_now_iso


class PetStateStore:
    """Persists pet companion state atomically to disk."""

    def __init__(self, state_file: Path) -> None:
        self._state_file = state_file
        self._lock = threading.RLock()
        self._state = self._load_initial()

    def _load_initial(self) -> PetSessionState:
        if not self._state_file.exists():
            return PetSessionState()
        try:
            raw = json.loads(self._state_file.read_text(encoding="utf-8"))
            return PetSessionState(
                present=bool(raw.get("present", False)),
                status=str(raw.get("status", "AWAY")),
                animation_state=str(raw.get("animation_state", "IDLE")),
                x=int(raw.get("x", 160)),
                facing=1 if int(raw.get("facing", 1)) >= 0 else -1,
                spawn_count=int(raw.get("spawn_count", 0)),
                updated_at=str(raw.get("updated_at", utc_now_iso())),
            )
        except (OSError, ValueError, TypeError):
            return PetSessionState()

    def _persist(self) -> None:
        self._state_file.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = self._state_file.with_suffix(".tmp")
        tmp_path.write_text(
            json.dumps(self._state.to_dict(), indent=2),
            encoding="utf-8",
        )
        tmp_path.replace(self._state_file)

    def read(self) -> PetSessionState:
        with self._lock:
            return PetSessionState(**self._state.to_dict())

    def mutate(self, mutator: Callable[[PetSessionState], None]) -> PetSessionState:
        with self._lock:
            mutator(self._state)
            self._state.updated_at = utc_now_iso()
            self._persist()
            return PetSessionState(**self._state.to_dict())
