"""Configuration settings for the Pixel Pet backend service."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent
DEFAULT_ASSETS_DIR = PROJECT_ROOT / "assets"
DEFAULT_DATA_FILE = BACKEND_DIR / "data" / "pet_state.json"


@dataclass(frozen=True)
class BackendConfig:
    host: str = os.environ.get("PIXEL_PET_HOST", "127.0.0.1")
    port: int = int(os.environ.get("PIXEL_PET_PORT", "8000"))
    cors_origin: str = os.environ.get("PIXEL_PET_CORS_ORIGIN", "*")
    assets_dir: Path = DEFAULT_ASSETS_DIR
    state_file: Path = DEFAULT_DATA_FILE
