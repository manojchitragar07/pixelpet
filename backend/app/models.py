"""Domain models and sprite asset catalog metadata."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any, Dict, List


VALID_STATUSES = ("AWAY", "PLAYING", "LEAVING")
VALID_STATES = (
    "IDLE",
    "WALKING",
    "JUMPING",
    "SLEEPING",
    "HAPPY",
    "EATING",
    "EXITING",
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class PetSessionState:
    present: bool = False
    status: str = "AWAY"
    animation_state: str = "IDLE"
    x: int = 160
    facing: int = 1
    spawn_count: int = 0
    updated_at: str = ""

    def __post_init__(self) -> None:
        if not self.updated_at:
            self.updated_at = utc_now_iso()

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class SpriteAssetSpec:
    key: str
    category: str
    relative_path: str
    frame_width: int
    frame_height: int
    frame_count: int
    fps: int
    loop: bool

    def to_dict(self, available: bool) -> Dict[str, Any]:
        return {
            "key": self.key,
            "category": self.category,
            "path": f"/assets/{self.relative_path}",
            "frameWidth": self.frame_width,
            "frameHeight": self.frame_height,
            "frameCount": self.frame_count,
            "fps": self.fps,
            "loop": self.loop,
            "available": available,
        }


SPRITE_CATALOG: List[SpriteAssetSpec] = [
    SpriteAssetSpec("base", "character", "character/base.png", 32, 32, 1, 0, False),
    SpriteAssetSpec("bodyParts", "character", "character/body-parts.png", 32, 32, 4, 0, False),
    SpriteAssetSpec("idle", "animations", "animations/idle.png", 32, 32, 6, 5, True),
    SpriteAssetSpec("walk", "animations", "animations/walk.png", 32, 32, 8, 10, True),
    SpriteAssetSpec("jump", "animations", "animations/jump.png", 32, 32, 6, 10, False),
    SpriteAssetSpec("sleep", "animations", "animations/sleep.png", 32, 32, 4, 3, True),
    SpriteAssetSpec("eat", "animations", "animations/eat.png", 32, 32, 6, 7, True),
    SpriteAssetSpec("happy", "expressions", "expressions/happy.png", 32, 32, 4, 7, True),
    SpriteAssetSpec("sad", "expressions", "expressions/sad.png", 32, 32, 4, 4, True),
    SpriteAssetSpec("surprised", "expressions", "expressions/surprised.png", 32, 32, 4, 8, False),
]
