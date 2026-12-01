#!/usr/bin/env python3
"""Generate crisp, consistent 32x32 pixel-art sprite sheets for Pixel Pet.

Creates all required character, animation, and expression PNG assets with
zero external dependencies using standard-library PNG encoding.
"""

from __future__ import annotations

import os
import struct
import zlib
from pathlib import Path
from typing import Dict, List, Optional, Tuple

RGBA = Tuple[int, int, int, int]

ROOT_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT_DIR / "assets"

FRAME_W = 32
FRAME_H = 32

# Warm retro pixel palette
PALETTE: Dict[str, RGBA] = {
    ".": (0, 0, 0, 0),            # Transparent
    "O": (45, 35, 46, 255),       # Dark plum-brown outline
    "F": (244, 162, 97, 255),     # Primary warm apricot fur
    "H": (249, 199, 132, 255),    # Fur highlight
    "S": (224, 122, 65, 255),     # Fur shadow
    "C": (255, 243, 224, 255),    # Cream muzzle / belly / paw tips
    "E": (242, 132, 130, 255),    # Inner ear / nose pink
    "B": (255, 166, 188, 255),    # Rosy cheek blush
    "W": (255, 255, 255, 255),    # Eye sparkle / Zzz / highlights
    "K": (45, 35, 46, 255),       # Eyes / pupils
    "L": (78, 168, 222, 255),     # Collar blue
    "G": (255, 209, 102, 255),    # Collar bell gold
    "R": (239, 71, 111, 255),     # Heart / exclamation red-pink
    "T": (114, 204, 245, 255),    # Tear / water drop blue
    "D": (163, 177, 138, 255),    # Food bowl / ground accent
    "M": (188, 108, 37, 255),     # Kibble brown
    "Z": (142, 202, 230, 255),    # Sleep Zzz soft blue
}


def encode_png(width: int, height: int, pixels: List[RGBA]) -> bytes:
    """Encode an RGBA pixel buffer (row-major) into PNG bytes."""
    raw_rows = bytearray()
    for y in range(height):
        raw_rows.append(0)  # Filter type 0 (None)
        row_start = y * width
        for r, g, b, a in pixels[row_start : row_start + width]:
            raw_rows.extend((r, g, b, a))

    compressed = zlib.compress(bytes(raw_rows), level=9)

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", compressed)
        + chunk(b"IEND", b"")
    )


class Canvas:
    """Simple 32x32 pixel canvas with helper primitives."""

    def __init__(self, width: int = FRAME_W, height: int = FRAME_H) -> None:
        self.width = width
        self.height = height
        self.grid: List[List[str]] = [["." for _ in range(width)] for _ in range(height)]

    def put(self, x: int, y: int, ch: str) -> None:
        if 0 <= x < self.width and 0 <= y < self.height and ch != ".":
            self.grid[y][x] = ch

    def rect(self, x: int, y: int, w: int, h: int, ch: str) -> None:
        for py in range(y, y + h):
            for px in range(x, x + w):
                self.put(px, py, ch)

    def stamp(self, x0: int, y0: int, rows: List[str]) -> None:
        for dy, row in enumerate(rows):
            for dx, ch in enumerate(row):
                if ch != ".":
                    self.put(x0 + dx, y0 + dy, ch)

    def to_rgba(self) -> List[RGBA]:
        out: List[RGBA] = []
        for row in self.grid:
            for ch in row:
                out.append(PALETTE[ch])
        return out


def draw_pet(
    *,
    head_dy: int = 0,
    body_dy: int = 0,
    squash_body: bool = False,
    blink: bool = False,
    happy_eyes: bool = False,
    sad_eyes: bool = False,
    wide_eyes: bool = False,
    sleep_eyes: bool = False,
    mouth_open: bool = False,
    ear_twitch: int = 0,
    tail_pose: int = 0,
    leg_pose: str = "stand",
    facing_extra: Optional[str] = None,
) -> Canvas:
    """Draw a consistent 32x32 pixel-art pet facing right by default."""
    c = Canvas()

    # Subtle ground shadow (only when grounded)
    if leg_pose != "air":
        for sx in range(9, 23):
            pass  # Keep sprite shadow separate or crisp transparent; renderer draws soft ground shadow.

    # Tail (connects cleanly to left side of body)
    ty = 18 + body_dy
    if tail_pose == 0:
        c.stamp(5, ty, [
            ".OO.",
            "OFHO",
            "OFFO",
            ".OO.",
        ])
    elif tail_pose == 1:
        c.stamp(4, ty - 2, [
            ".OO.",
            "OHFO",
            "OFFO",
            ".OO.",
        ])
    elif tail_pose == 2:
        c.stamp(5, ty + 1, [
            ".OO.",
            "OFFO",
            "OFSO",
            ".OO.",
        ])

    # Torso (x: 9..22, y: 17..24) - seamlessly connects under head & collar
    by = 17 + body_dy + (1 if squash_body else 0)
    if squash_body:
        c.stamp(8, by, [
            "..OOOOOOOOOO..",
            ".OHFFFFFFFFSO.",
            "OFFFFCCCCFFSSO",
            "OFFFFCCCCFFSSO",
            "OSSSSCCCCSSSSO",
            ".OOOOOOOOOOOO.",
        ])
        c.stamp(11, by + 1, ["LLLLLLLL"])
        c.put(17, by + 2, "G")
        c.put(18, by + 2, "G")
    else:
        c.stamp(8, by, [
            "..OOOOOOOOOO..",
            ".OHFFFFFFFFSO.",
            "OFFFFCCCCFFFSO",
            "OFFFFCCCCFFFSO",
            "OSSSSCCCCSSSSO",
            ".OOOOOOOOOOOO.",
        ])
        # Collar & bell
        c.stamp(11, by + 1, ["LLLLLLLL"])
        c.put(17, by + 2, "G")
        c.put(18, by + 2, "G")

    # Legs (attached cleanly to bottom of torso, baseline feet at y=25..26)
    ly = 22 + body_dy
    if leg_pose == "stand":
        c.stamp(9, ly, ["OFO", "OCO", "OOO"])
        c.stamp(12, ly, ["OFO", "OFO", "OOO"])
        c.stamp(17, ly, ["OFO", "OFO", "OOO"])
        c.stamp(20, ly, ["OFO", "OCO", "OOO"])
    elif leg_pose == "walk_a":
        c.stamp(8, ly, ["OFO", "OCO", "OOO"])
        c.stamp(13, ly - 1, ["OFO", "OFO", "OOO"])
        c.stamp(16, ly, ["OFO", "OFO", "OOO"])
        c.stamp(21, ly - 1, ["OFO", "OCO", "OOO"])
    elif leg_pose == "walk_b":
        c.stamp(10, ly - 1, ["OFO", "OCO", "OOO"])
        c.stamp(12, ly, ["OFO", "OFO", "OOO"])
        c.stamp(18, ly - 1, ["OFO", "OFO", "OOO"])
        c.stamp(19, ly, ["OFO", "OCO", "OOO"])
    elif leg_pose == "walk_c":
        c.stamp(9, ly - 1, ["OFO", "OCO", "OOO"])
        c.stamp(13, ly, ["OFO", "OFO", "OOO"])
        c.stamp(17, ly - 1, ["OFO", "OFO", "OOO"])
        c.stamp(20, ly, ["OFO", "OCO", "OOO"])
    elif leg_pose == "crouch":
        c.stamp(8, ly + 1, ["OCCO", "OOOO"])
        c.stamp(19, ly + 1, ["OCCO", "OOOO"])
    elif leg_pose == "air":
        c.stamp(8, ly - 1, ["OCCO", "OOOO"])
        c.stamp(19, ly - 1, ["OCCO", "OOOO"])

    # Head (x: 9..24, y: 7..18) - sits snugly on collar
    hy = 7 + head_dy
    # Left & Right pointed ears
    left_ear_dy = 1 if ear_twitch == 1 else 0
    right_ear_dy = 1 if ear_twitch == 2 else 0
    c.stamp(10, hy + left_ear_dy, [
        ".OO.",
        "OEOO",
        "OFEO",
    ])
    c.stamp(19, hy + right_ear_dy, [
        ".OO.",
        "OOEO",
        "OEFO",
    ])

    # Main head silhouette
    c.stamp(9, hy + 2, [
        "..OOOOOOOOOO..",
        ".OHHHHHHHHHSO.",
        "OHFFFFFFFFFFSO",
        "OFFFFFFFFFFFFO",
        "OFFFCCCCCCFFFO",
        "OFFCCCCCCCCFFO",
        "OFCCCCCCCCCCFO",
        ".OCCCCCCCCCCO.",
        "..OOOOOOOOOO..",
    ])

    # Cheeks
    c.put(12, hy + 8, "B")
    c.put(21, hy + 8, "B")

    # Cute pink nose
    c.put(17, hy + 7, "E")
    c.put(18, hy + 7, "E")

    # Mouth
    if mouth_open:
        c.put(17, hy + 8, "O")
        c.put(18, hy + 8, "E")
        c.put(17, hy + 9, "O")
    else:
        c.put(16, hy + 8, "O")
        c.put(19, hy + 8, "O")

    # Eyes
    ey = hy + 6
    if blink or sleep_eyes:
        c.put(13, ey, "K")
        c.put(14, ey, "K")
        c.put(19, ey, "K")
        c.put(20, ey, "K")
    elif happy_eyes:
        c.put(13, ey, "K")
        c.put(14, ey - 1, "K")
        c.put(15, ey, "K")
        c.put(19, ey, "K")
        c.put(20, ey - 1, "K")
        c.put(21, ey, "K")
    elif sad_eyes:
        c.put(13, ey - 1, "K")
        c.put(14, ey, "K")
        c.put(19, ey, "K")
        c.put(20, ey - 1, "K")
        c.put(13, ey + 1, "T")
    elif wide_eyes:
        c.stamp(13, ey - 1, ["WW", "KK", "KK"])
        c.stamp(19, ey - 1, ["WW", "KK", "KK"])
    else:
        c.put(13, ey, "K")
        c.put(13, ey - 1, "W")
        c.put(14, ey, "K")
        c.put(14, ey - 1, "K")
        c.put(19, ey, "K")
        c.put(19, ey - 1, "W")
        c.put(20, ey, "K")
        c.put(20, ey - 1, "K")

    # Optional overlays
    if facing_extra == "heart":
        c.stamp(24, 3, [
            ".R.R.",
            "RRRRR",
            ".RRR.",
            "..R..",
        ])
    elif facing_extra == "heart_up":
        c.stamp(24, 1, [
            ".R.R.",
            "RRRRR",
            ".RRR.",
            "..R..",
        ])
    elif facing_extra == "bang":
        c.stamp(25, 2, [
            "RR",
            "RR",
            "RR",
            "..",
            "RR",
        ])
    elif facing_extra == "tear":
        c.stamp(12, 16, ["T", "T"])

    return c


def draw_sleep_frame(frame_idx: int) -> Canvas:
    """Draw curled-up sleeping pose with animated Zzz."""
    c = Canvas()
    dy = 1 if frame_idx in (1, 2) else 0
    # Curled body on ground
    c.stamp(6, 20 + dy, [
        "....OOOOOOOOOO....",
        "..OHFFFFFFFFFFSO..",
        ".OFFFFCCCCCCFFFSO.",
        "OFCCCCCCCCCCCCCFSO",
        "OFCCCCKKKKCCCCFFSO",
        "OFCCCCCCCCCCCCFFSO",
        ".OOOOOOOOOOOOOOOO.",
    ])
    # Ear peeking on curled head
    c.stamp(9, 18 + dy, [".OO.", "OEOO"])
    # Animated Zzz
    if frame_idx == 0:
        c.stamp(22, 12, ["ZZZ", "..Z", ".Z.", "ZZZ"])
    elif frame_idx == 1:
        c.stamp(23, 9, ["ZZZ", "..Z", ".Z.", "ZZZ"])
        c.stamp(19, 15, ["ZZ", ".Z", "ZZ"])
    elif frame_idx == 2:
        c.stamp(24, 6, ["ZZZ", "..Z", ".Z.", "ZZZ"])
        c.stamp(20, 12, ["ZZ", ".Z", "ZZ"])
    else:
        c.stamp(21, 13, ["ZZ", ".Z", "ZZ"])
    return c


def draw_eat_frame(frame_idx: int) -> Canvas:
    """Draw eating pose with a kibble bowl on the right."""
    bob = 1 if frame_idx % 2 == 1 else 0
    c = draw_pet(
        head_dy=2 + bob,
        body_dy=1,
        happy_eyes=(frame_idx % 2 == 1),
        mouth_open=(frame_idx % 2 == 0),
        tail_pose=1 if frame_idx % 2 == 0 else 0,
    )
    # Food bowl at bottom right (x: 24..30, y: 25..28)
    c.stamp(24, 24, [
        ".MMMM.",
        "OOOOOO",
        "ODDDDO",
        ".OOOO.",
    ])
    return c


def draw_body_parts_sheet() -> List[Canvas]:
    """Create 4 modular 32x32 cells: head, torso, ears+tail, paws."""
    head = Canvas()
    head.stamp(9, 9, [
        "..OOOOOOOOOO..",
        ".OHHHHHHHHHSO.",
        "OHFFFFFFFFFFSO",
        "OFFFFFFFFFFFFO",
        "OFFFCCCCCCFFFO",
        "OFFCCCCCCCCFFO",
        "OFCCCCCCCCCCFO",
        ".OCCCCCCCCCCO.",
        "..OOOOOOOOOO..",
    ])
    head.put(13, 13, "K")
    head.put(20, 13, "K")
    head.put(17, 14, "E")

    torso = Canvas()
    torso.stamp(9, 11, [
        ".OOOOOOOOOO.",
        "OHFFFFFFFFSO",
        "OFFFCCCCFFSO",
        "OFFFCCCCFFSO",
        "OSSSCCCCSSSO",
        ".OOOOOOOOOO.",
    ])
    torso.stamp(11, 12, ["LLLLLLLL"])
    torso.put(17, 13, "G")

    ears_tail = Canvas()
    ears_tail.stamp(6, 10, [".OO.", "OEOO", "OFEO"])
    ears_tail.stamp(20, 10, [".OO.", "OOEO", "OEFO"])
    ears_tail.stamp(13, 18, [".OO.", "OFHO", "OFSO", ".OO."])

    paws = Canvas()
    paws.stamp(7, 14, ["OO", "CO", "OO"])
    paws.stamp(13, 14, ["OO", "FO", "OO"])
    paws.stamp(19, 14, ["OO", "FO", "OO"])
    paws.stamp(24, 14, ["OO", "CO", "OO"])

    return [head, torso, ears_tail, paws]


def save_sheet(path: Path, frames: List[Canvas]) -> None:
    """Concatenate 32x32 frames horizontally and write PNG."""
    path.parent.mkdir(parents=True, exist_ok=True)
    total_w = FRAME_W * len(frames)
    pixels: List[RGBA] = []
    for y in range(FRAME_H):
        for frame in frames:
            for x in range(FRAME_W):
                pixels.append(PALETTE[frame.grid[y][x]])
    path.write_bytes(encode_png(total_w, FRAME_H, pixels))


def generate_all() -> None:
    # character/base.png
    save_sheet(ASSETS_DIR / "character" / "base.png", [draw_pet()])

    # character/body-parts.png
    save_sheet(ASSETS_DIR / "character" / "body-parts.png", draw_body_parts_sheet())

    # animations/idle.png (6 frames: breathing, ear twitch, blink)
    idle_frames = [
        draw_pet(head_dy=0, body_dy=0, tail_pose=0),
        draw_pet(head_dy=0, body_dy=0, tail_pose=1, ear_twitch=1),
        draw_pet(head_dy=1, body_dy=1, tail_pose=1),
        draw_pet(head_dy=1, body_dy=1, tail_pose=0, blink=True),
        draw_pet(head_dy=0, body_dy=0, tail_pose=2, ear_twitch=2),
        draw_pet(head_dy=0, body_dy=0, tail_pose=0),
    ]
    save_sheet(ASSETS_DIR / "animations" / "idle.png", idle_frames)

    # animations/walk.png (8 frames: smooth walk cycle)
    walk_frames = [
        draw_pet(head_dy=0, body_dy=0, leg_pose="walk_a", tail_pose=0),
        draw_pet(head_dy=-1, body_dy=-1, leg_pose="walk_b", tail_pose=1),
        draw_pet(head_dy=0, body_dy=0, leg_pose="walk_c", tail_pose=1),
        draw_pet(head_dy=0, body_dy=0, leg_pose="stand", tail_pose=2),
        draw_pet(head_dy=0, body_dy=0, leg_pose="walk_b", tail_pose=0),
        draw_pet(head_dy=-1, body_dy=-1, leg_pose="walk_a", tail_pose=1),
        draw_pet(head_dy=0, body_dy=0, leg_pose="walk_c", tail_pose=2),
        draw_pet(head_dy=0, body_dy=0, leg_pose="stand", tail_pose=0),
    ]
    save_sheet(ASSETS_DIR / "animations" / "walk.png", walk_frames)

    # animations/jump.png (6 frames: crouch -> launch -> apex -> descend -> land -> recover)
    jump_frames = [
        draw_pet(head_dy=2, body_dy=2, squash_body=True, leg_pose="crouch", tail_pose=2),
        draw_pet(head_dy=-2, body_dy=-2, leg_pose="air", tail_pose=1, happy_eyes=True),
        draw_pet(head_dy=-4, body_dy=-4, leg_pose="air", tail_pose=1, wide_eyes=True),
        draw_pet(head_dy=-2, body_dy=-2, leg_pose="air", tail_pose=2),
        draw_pet(head_dy=2, body_dy=2, squash_body=True, leg_pose="crouch", tail_pose=0),
        draw_pet(head_dy=0, body_dy=0, leg_pose="stand", tail_pose=1),
    ]
    save_sheet(ASSETS_DIR / "animations" / "jump.png", jump_frames)

    # animations/sleep.png (4 frames)
    sleep_frames = [draw_sleep_frame(i) for i in range(4)]
    save_sheet(ASSETS_DIR / "animations" / "sleep.png", sleep_frames)

    # animations/eat.png (6 frames)
    eat_frames = [draw_eat_frame(i) for i in range(6)]
    save_sheet(ASSETS_DIR / "animations" / "eat.png", eat_frames)

    # expressions/happy.png (4 frames)
    happy_frames = [
        draw_pet(head_dy=0, body_dy=0, happy_eyes=True, tail_pose=1, facing_extra="heart"),
        draw_pet(head_dy=-1, body_dy=-1, happy_eyes=True, tail_pose=2, facing_extra="heart_up"),
        draw_pet(head_dy=0, body_dy=0, happy_eyes=True, tail_pose=1, facing_extra="heart"),
        draw_pet(head_dy=1, body_dy=1, squash_body=True, happy_eyes=True, tail_pose=0, facing_extra="heart_up"),
    ]
    save_sheet(ASSETS_DIR / "expressions" / "happy.png", happy_frames)

    # expressions/sad.png (4 frames)
    sad_frames = [
        draw_pet(head_dy=1, body_dy=1, sad_eyes=True, ear_twitch=1, tail_pose=2),
        draw_pet(head_dy=2, body_dy=1, sad_eyes=True, ear_twitch=2, tail_pose=2, facing_extra="tear"),
        draw_pet(head_dy=1, body_dy=1, sad_eyes=True, ear_twitch=1, tail_pose=2),
        draw_pet(head_dy=2, body_dy=1, sad_eyes=True, ear_twitch=2, tail_pose=2, facing_extra="tear"),
    ]
    save_sheet(ASSETS_DIR / "expressions" / "sad.png", sad_frames)

    # expressions/surprised.png (4 frames)
    surprised_frames = [
        draw_pet(head_dy=-2, body_dy=-1, wide_eyes=True, mouth_open=True, tail_pose=1, facing_extra="bang"),
        draw_pet(head_dy=-1, body_dy=0, wide_eyes=True, mouth_open=True, tail_pose=1, facing_extra="bang"),
        draw_pet(head_dy=-2, body_dy=-1, wide_eyes=True, mouth_open=True, tail_pose=1, facing_extra="bang"),
        draw_pet(head_dy=0, body_dy=0, wide_eyes=True, mouth_open=False, tail_pose=0),
    ]
    save_sheet(ASSETS_DIR / "expressions" / "surprised.png", surprised_frames)

    print(f"Generated all pixel-art sprite sheets under {ASSETS_DIR}")


if __name__ == "__main__":
    generate_all()
