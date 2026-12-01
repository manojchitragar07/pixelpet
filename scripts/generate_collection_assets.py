#!/usr/bin/env python3
"""Generate distinct 32x32 pixel-art sprite sheets for the 8-pet collection.

Preserves Mochi's existing files in assets/character/, assets/animations/, and
assets/expressions/ untouched, adding Mochi's extra activity clips under
assets/pets/mochi/ and full sheets for Coco, Luna, Mochi Bunny, Piko, Chippy,
Kiwi, and Snowy under assets/pets/<id>/.
"""

from __future__ import annotations

import struct
import zlib
from pathlib import Path
from typing import Dict, List, Optional, Tuple

RGBA = Tuple[int, int, int, int]
ROOT_DIR = Path(__file__).resolve().parent.parent
PETS_DIR = ROOT_DIR / "assets" / "pets"

FRAME_W = 32
FRAME_H = 32

BASE_PALETTE: Dict[str, RGBA] = {
    ".": (0, 0, 0, 0),
    "O": (45, 35, 46, 255),      # Warm dark outline
    "W": (255, 255, 255, 255),   # Eye sparkle / pure white
    "K": (45, 35, 46, 255),      # Eyes
    "B": (255, 166, 188, 255),   # Cheek blush
    "R": (239, 71, 111, 255),    # Heart / exclamation
    "Z": (142, 202, 230, 255),   # Sleep Zzz
    "P": (242, 132, 130, 255),   # Pink inner ear / nose
}

# Per-species color themes: F=primary, H=highlight, S=shadow, C=belly/muzzle,
# E=ear/accent, L=collar/accessory, G=bell/beak/spike
SPECIES_THEMES: Dict[str, Dict[str, RGBA]] = {
    "mochi": {
        "F": (244, 162, 97, 255),
        "H": (249, 199, 132, 255),
        "S": (224, 122, 65, 255),
        "C": (255, 243, 224, 255),
        "E": (242, 132, 130, 255),
        "L": (78, 168, 222, 255),
        "G": (255, 209, 102, 255),
    },
    "coco": {
        "F": (169, 113, 66, 255),
        "H": (198, 139, 89, 255),
        "S": (121, 74, 40, 255),
        "C": (243, 213, 181, 255),
        "E": (110, 66, 35, 255),
        "L": (230, 57, 70, 255),
        "G": (255, 209, 102, 255),
    },
    "luna": {
        "F": (242, 244, 248, 255),
        "H": (255, 255, 255, 255),
        "S": (148, 159, 178, 255),
        "C": (223, 228, 236, 255),
        "E": (132, 143, 165, 255),
        "L": (155, 114, 207, 255),
        "G": (255, 224, 130, 255),
    },
    "mochi-bunny": {
        "F": (252, 248, 245, 255),
        "H": (255, 255, 255, 255),
        "S": (222, 214, 212, 255),
        "C": (255, 255, 255, 255),
        "E": (255, 175, 204, 255),
        "L": (116, 198, 157, 255),
        "G": (255, 209, 102, 255),
    },
    "piko": {
        "F": (255, 214, 68, 255),
        "H": (255, 238, 136, 255),
        "S": (238, 168, 28, 255),
        "C": (255, 244, 178, 255),
        "E": (247, 127, 0, 255),    # Orange beak & webbed feet
        "L": (142, 202, 230, 255),
        "G": (247, 127, 0, 255),
    },
    "chippy": {
        "F": (193, 135, 82, 255),
        "H": (221, 168, 118, 255),
        "S": (145, 92, 50, 255),
        "C": (255, 236, 209, 255),
        "E": (242, 148, 156, 255),
        "L": (128, 185, 114, 255),
        "G": (255, 209, 102, 255),
    },
    "kiwi": {
        "F": (106, 190, 95, 255),
        "H": (153, 222, 128, 255),
        "S": (68, 142, 71, 255),
        "C": (226, 245, 194, 255),
        "E": (244, 140, 6, 255),    # Back spikes
        "L": (244, 140, 6, 255),
        "G": (255, 209, 102, 255),
    },
    "snowy": {
        "F": (248, 250, 252, 255),
        "H": (255, 255, 255, 255),
        "S": (212, 222, 232, 255),
        "C": (255, 255, 255, 255),
        "E": (224, 232, 242, 255),
        "L": (72, 175, 235, 255),
        "G": (255, 209, 102, 255),
    },
}


def encode_png(width: int, height: int, pixels: List[RGBA]) -> bytes:
    raw_rows = bytearray()
    for y in range(height):
        raw_rows.append(0)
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
    def __init__(self, theme: Dict[str, RGBA]) -> None:
        self.grid: List[List[str]] = [["." for _ in range(FRAME_W)] for _ in range(FRAME_H)]
        self.palette = {**BASE_PALETTE, **theme}

    def put(self, x: int, y: int, ch: str) -> None:
        if 0 <= x < FRAME_W and 0 <= y < FRAME_H and ch != ".":
            self.grid[y][x] = ch

    def stamp(self, x0: int, y0: int, rows: List[str]) -> None:
        for dy, row in enumerate(rows):
            for dx, ch in enumerate(row):
                if ch != ".":
                    self.put(x0 + dx, y0 + dy, ch)

    def to_rgba(self) -> List[RGBA]:
        return [self.palette[ch] for row in self.grid for ch in row]


def draw_quadruped(
    species: str,
    *,
    head_dy: int = 0,
    head_dx: int = 0,
    body_dy: int = 0,
    squash: bool = False,
    sit_pose: bool = False,
    stretch_pose: bool = False,
    blink: bool = False,
    happy_eyes: bool = False,
    wide_eyes: bool = False,
    ear_twitch: int = 0,
    tail_pose: int = 0,
    leg_pose: str = "stand",
    extra: Optional[str] = None,
    paw_lick: bool = False,
) -> Canvas:
    """Draw cat, dog, or bunny species with distinct ears, tail, and accessories."""
    c = Canvas(SPECIES_THEMES[species])
    is_dog = species in ("coco", "snowy")
    is_bunny = species == "mochi-bunny"
    is_luna = species == "luna"

    # Tail
    ty = 18 + body_dy + (1 if sit_pose else 0)
    if is_bunny:
        # Fluffy cotton-ball tail
        c.stamp(5, ty + 1, [".OO.", "OCCO", "OCCO", ".OO."])
    else:
        if tail_pose == 0:
            c.stamp(5, ty, [".OO.", "OFHO", "OFFO", ".OO."])
        elif tail_pose == 1:
            c.stamp(4, ty - 2, [".OO.", "OHFO", "OFFO", ".OO."])
        else:
            c.stamp(5, ty + 1, [".OO.", "OFFO", "OFSO", ".OO."])

    # Torso
    by = 17 + body_dy + (1 if squash else 0)
    if stretch_pose:
        c.stamp(6, by + 1, [
            "..OOOOOOOOOOOOOO..",
            ".OHFFFFFFFFFFFFSO.",
            "OFFFFFFCCCCFFFFSSO",
            "OSSSSSSCCCCSSSSSSO",
            ".OOOOOOOOOOOOOOOO.",
        ])
        c.stamp(9, by + 4, ["OFO", "OOO"])
        c.stamp(20, by + 4, ["OCCO", "OOOO"])
    elif sit_pose:
        c.stamp(9, by, [
            "..OOOOOOOO..",
            ".OHFFFFFFSO.",
            "OFFFCCCCFFSO",
            "OFFFCCCCFFSO",
            "OSSCCCCCCSSO",
            ".OOOOOOOOOO.",
        ])
        c.stamp(11, by + 1, ["LLLLLLLL"])
        c.put(17, by + 2, "G")
        c.stamp(10, by + 5, ["OCCO", "OOOO"])
        c.stamp(17, by + 5, ["OCCO", "OOOO"])
    else:
        c.stamp(8, by, [
            "..OOOOOOOOOO..",
            ".OHFFFFFFFFSO.",
            "OFFFFCCCCFFFSO",
            "OFFFFCCCCFFFSO",
            "OSSSSCCCCSSSSO",
            ".OOOOOOOOOOOO.",
        ])
        c.stamp(11, by + 1, ["LLLLLLLL"])
        c.put(17, by + 2, "G")
        c.put(18, by + 2, "G")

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
        elif leg_pose in ("crouch", "air"):
            dy_l = 1 if leg_pose == "crouch" else -1
            c.stamp(8, ly + dy_l, ["OCCO", "OOOO"])
            c.stamp(19, ly + dy_l, ["OCCO", "OOOO"])

    # Head
    hy = 7 + head_dy + (1 if stretch_pose else 0)
    hx = 9 + head_dx + (2 if stretch_pose else 0)

    # Ears by species
    l_dy = 1 if ear_twitch == 1 else 0
    r_dy = 1 if ear_twitch == 2 else 0
    if is_bunny:
        # Tall bunny ears connected cleanly to head
        c.stamp(hx + 1, hy - 2 + l_dy, [".OO.", "OEEO", "OEEO", "OFEO", "OFEO"])
        c.stamp(hx + 9, hy - 2 + r_dy, [".OO.", "OEEO", "OEEO", "OEEO", "OFEO"])
    elif is_dog:
        # Floppy dog ears hanging beside head
        c.stamp(hx - 2, hy + 3 + l_dy, [".OO.", "OEEO", "OEEO", "OEEO", ".OO."])
        c.stamp(hx + 12, hy + 3 + r_dy, [".OO.", "OEEO", "OEEO", "OEEO", ".OO."])
    else:
        # Pointed cat ears
        c.stamp(hx + 1, hy + l_dy, [".OO.", "OEOO", "OFEO"])
        c.stamp(hx + 10, hy + r_dy, [".OO.", "OOEO", "OEFO"])

    # Head base
    c.stamp(hx, hy + 2, [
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

    # Luna grey forehead crescent/patches
    if is_luna:
        c.stamp(hx + 5, hy + 3, ["SSSS"])
        c.stamp(hx + 1, hy + 4, ["SS"])
        c.stamp(hx + 11, hy + 4, ["SS"])

    # Snowy extra fluff tuft on top
    if species == "snowy":
        c.stamp(hx + 5, hy + 1, [".OOOO.", "OHHHHO"])

    # Cheeks & nose
    c.put(hx + 3, hy + 8, "B")
    c.put(hx + 12, hy + 8, "B")
    c.put(hx + 8, hy + 7, "O" if is_dog else "P")
    c.put(hx + 9, hy + 7, "O" if is_dog else "P")
    c.put(hx + 7, hy + 8, "O")
    c.put(hx + 10, hy + 8, "O")

    # Eyes
    ey = hy + 6
    if blink:
        c.stamp(hx + 4, ey, ["KK"])
        c.stamp(hx + 10, ey, ["KK"])
    elif happy_eyes:
        c.put(hx + 4, ey, "K"); c.put(hx + 5, ey - 1, "K"); c.put(hx + 6, ey, "K")
        c.put(hx + 10, ey, "K"); c.put(hx + 11, ey - 1, "K"); c.put(hx + 12, ey, "K")
    elif wide_eyes:
        c.stamp(hx + 4, ey - 1, ["WW", "KK", "KK"])
        c.stamp(hx + 10, ey - 1, ["WW", "KK", "KK"])
    else:
        c.put(hx + 4, ey, "K"); c.put(hx + 4, ey - 1, "W"); c.put(hx + 5, ey, "K"); c.put(hx + 5, ey - 1, "K")
        c.put(hx + 10, ey, "K"); c.put(hx + 10, ey - 1, "W"); c.put(hx + 11, ey, "K"); c.put(hx + 11, ey - 1, "K")

    if paw_lick:
        c.stamp(hx + 10, hy + 9, [".OO.", "OCCO", ".OO."])

    _apply_extra(c, extra)
    return c


def draw_duck(
    *,
    head_dy: int = 0,
    head_dx: int = 0,
    body_dy: int = 0,
    wing_up: bool = False,
    sit_pose: bool = False,
    blink: bool = False,
    happy_eyes: bool = False,
    wide_eyes: bool = False,
    leg_pose: str = "stand",
    extra: Optional[str] = None,
) -> Canvas:
    """Draw Piko the yellow baby duck."""
    c = Canvas(SPECIES_THEMES["piko"])
    by = 17 + body_dy + (1 if sit_pose else 0)
    c.stamp(9, by, [
        "..OOOOOOOO..",
        ".OHFFFFFFSO.",
        "OFFFFCCCCFFO",
        "OFFFFCCCCFFO",
        "OSSSSCCCCSSO",
        ".OOOOOOOOOO.",
    ])
    # Wing
    if wing_up:
        c.stamp(8, by - 2, [".OOO.", "OHHFO", "OFFSO", ".OOO."])
    else:
        c.stamp(9, by + 2, [".OOO.", "OHFFO", ".OOO."])

    # Webbed orange feet
    if not sit_pose:
        ly = 23 + body_dy
        if leg_pose == "stand":
            c.stamp(11, ly, ["OEO", "OEEO"])
            c.stamp(17, ly, ["OEO", "OEEO"])
        elif leg_pose == "walk_a":
            c.stamp(9, ly, ["OEO", "OEEO"])
            c.stamp(18, ly - 1, ["OEO", "OEEO"])
        elif leg_pose == "walk_b":
            c.stamp(12, ly - 1, ["OEO", "OEEO"])
            c.stamp(16, ly, ["OEO", "OEEO"])
        else:
            c.stamp(10, ly - 1, ["OEO"])
            c.stamp(18, ly - 1, ["OEO"])

    # Round duck head + tuft + orange beak connected cleanly to body
    hy = 10 + head_dy
    hx = 10 + head_dx
    c.stamp(hx + 4, hy - 1, [".OO.", "OHFO"])
    c.stamp(hx, hy + 1, [
        "..OOOOOOOO..",
        ".OHHHHHHHSO.",
        "OHFFFFFFFFSO",
        "OFFFFFFFFFFO",
        "OFFFFFFFFFFO",
        ".OFFFFFFFFO.",
        "..OOOOOOOO..",
    ])
    # Orange beak sticking out right
    c.stamp(hx + 10, hy + 5, ["OOOO", "OEEO", "OOOO"])
    c.put(hx + 3, hy + 5, "B")

    ey = hy + 4
    if blink:
        c.stamp(hx + 4, ey, ["KK"])
        c.stamp(hx + 8, ey, ["KK"])
    elif happy_eyes:
        c.put(hx + 4, ey, "K"); c.put(hx + 5, ey - 1, "K"); c.put(hx + 6, ey, "K")
    elif wide_eyes:
        c.stamp(hx + 4, ey - 1, ["WW", "KK", "KK"])
    else:
        c.put(hx + 4, ey, "K"); c.put(hx + 4, ey - 1, "W"); c.put(hx + 5, ey, "K"); c.put(hx + 5, ey - 1, "K")
        c.put(hx + 8, ey, "K"); c.put(hx + 8, ey - 1, "W"); c.put(hx + 9, ey, "K"); c.put(hx + 9, ey - 1, "K")

    _apply_extra(c, extra)
    return c


def draw_hamster(
    *,
    head_dy: int = 0,
    body_dy: int = 0,
    standing_tall: bool = False,
    blink: bool = False,
    happy_eyes: bool = False,
    wide_eyes: bool = False,
    leg_pose: str = "stand",
    extra: Optional[str] = None,
) -> Canvas:
    """Draw Chippy the round chubby hamster."""
    c = Canvas(SPECIES_THEMES["chippy"])
    dy = -2 if standing_tall else 0
    by = 15 + body_dy + dy

    # Round ears
    c.stamp(10, by - 5 + head_dy, [".OO.", "OEEO", "OOOO"])
    c.stamp(19, by - 5 + head_dy, [".OO.", "OEEO", "OOOO"])

    # Chubby one-piece hamster silhouette
    c.stamp(8, by - 3 + head_dy, [
        "..OOOOOOOOOO..",
        ".OHHHHHHHHHSO.",
        "OHFFFFFFFFFFSO",
        "OFFFFFFFFFFFFO",
        "OFFCCCCCCCCFFO",
        "OFCCCCCCCCCCFO",
        "OFCCCCCCCCCCFO",
        "OFSCCCCCCCCSFO",
        "OFSCCCCCCCCSFO",
        ".OSSSSSSSSSSO.",
        "..OOOOOOOOOO..",
    ])
    # Cheek pouches & tiny pink nose
    c.stamp(10, by + 2 + head_dy, ["BB"])
    c.stamp(20, by + 2 + head_dy, ["BB"])
    c.put(16, by + 2 + head_dy, "E")
    c.put(17, by + 2 + head_dy, "E")

    # Eyes
    ey = by + 1 + head_dy
    if blink:
        c.stamp(13, ey, ["KK"]); c.stamp(19, ey, ["KK"])
    elif happy_eyes:
        c.put(13, ey, "K"); c.put(14, ey - 1, "K"); c.put(15, ey, "K")
        c.put(18, ey, "K"); c.put(19, ey - 1, "K"); c.put(20, ey, "K")
    elif wide_eyes:
        c.stamp(13, ey - 1, ["WW", "KK", "KK"])
        c.stamp(18, ey - 1, ["WW", "KK", "KK"])
    else:
        c.put(13, ey, "K"); c.put(13, ey - 1, "W"); c.put(14, ey, "K"); c.put(14, ey - 1, "K")
        c.put(19, ey, "K"); c.put(19, ey - 1, "W"); c.put(20, ey, "K"); c.put(20, ey - 1, "K")

    # Tiny pink paws
    py = by + 7
    if leg_pose == "walk_a":
        c.stamp(10, py, ["OEO", "OOO"])
        c.stamp(19, py - 1, ["OEO", "OOO"])
    elif leg_pose == "walk_b":
        c.stamp(12, py - 1, ["OEO", "OOO"])
        c.stamp(18, py, ["OEO", "OOO"])
    else:
        c.stamp(11, py, ["OEO", "OOO"])
        c.stamp(18, py, ["OEO", "OOO"])

    _apply_extra(c, extra)
    return c


def draw_dino(
    *,
    head_dy: int = 0,
    body_dy: int = 0,
    tail_pose: int = 0,
    blink: bool = False,
    happy_eyes: bool = False,
    wide_eyes: bool = False,
    leg_pose: str = "stand",
    extra: Optional[str] = None,
) -> Canvas:
    """Draw Kiwi the little green dinosaur with orange back spikes."""
    c = Canvas(SPECIES_THEMES["kiwi"])
    by = 16 + body_dy

    # Stout green dino tail
    if tail_pose == 0:
        c.stamp(4, by + 2, [".OOO.", "OHFFO", "OSSO.", ".OO.."])
    elif tail_pose == 1:
        c.stamp(4, by + 1, ["OO...", "OHFO.", "OSSO.", ".OOO."])
    else:
        c.stamp(4, by + 3, [".OOO.", "OFFSO", ".OOO."])

    # Back orange spikes
    c.stamp(10, 12 + head_dy, ["OEO", "OOO"])
    c.stamp(8, 16 + body_dy, ["OEO", "OOO"])
    c.stamp(7, 19 + body_dy, ["OEO", "OOO"])

    # Dino body
    c.stamp(9, by, [
        ".OOOOOOOOOO.",
        "OHFFFFFFFFSO",
        "OFFFCCCCFFSO",
        "OFFFCCCCFFSO",
        "OSSSCCCCSSSO",
        ".OOOOOOOOOO.",
    ])

    # Dino legs
    ly = 22 + body_dy
    if leg_pose == "walk_a":
        c.stamp(10, ly, ["OFO", "OFO", "OOO"])
        c.stamp(18, ly - 1, ["OFO", "OFO", "OOO"])
    elif leg_pose == "walk_b":
        c.stamp(11, ly - 1, ["OFO", "OFO", "OOO"])
        c.stamp(17, ly, ["OFO", "OFO", "OOO"])
    elif leg_pose == "stomp":
        c.stamp(10, ly, ["OFO", "OFO", "OOO"])
        c.stamp(18, ly - 2, ["OFO", "OOO"])
    else:
        c.stamp(10, ly, ["OFO", "OFO", "OOO"])
        c.stamp(18, ly, ["OFO", "OFO", "OOO"])

    # Dino head connected seamlessly to body
    hy = 10 + head_dy
    c.stamp(11, hy, [
        "..OOOOOOOOO..",
        ".OHHHHHHHHHSO",
        "OHFFFFFFFFFFO",
        "OFFFFFFFFFFFO",
        "OFFFFFCCCCCCF",
        "OSSSSSCCCCCCO",
        ".OOOOOOOOOOO.",
    ])
    c.put(22, hy + 4, "O")
    c.put(15, hy + 4, "B")

    ey = hy + 3
    if blink:
        c.stamp(15, ey, ["KK"]); c.stamp(20, ey, ["KK"])
    elif happy_eyes:
        c.put(15, ey, "K"); c.put(16, ey - 1, "K"); c.put(17, ey, "K")
    elif wide_eyes:
        c.stamp(15, ey - 1, ["WW", "KK", "KK"])
    else:
        c.put(15, ey, "K"); c.put(15, ey - 1, "W"); c.put(16, ey, "K"); c.put(16, ey - 1, "K")
        c.put(20, ey, "K"); c.put(20, ey - 1, "W"); c.put(21, ey, "K"); c.put(21, ey - 1, "K")

    _apply_extra(c, extra)
    return c


def _apply_extra(c: Canvas, extra: Optional[str]) -> None:
    if extra == "heart":
        c.stamp(24, 3, [".R.R.", "RRRRR", ".RRR.", "..R.."])
    elif extra == "heart_up":
        c.stamp(24, 1, [".R.R.", "RRRRR", ".RRR.", "..R.."])
    elif extra == "bang":
        c.stamp(25, 2, ["RR", "RR", "RR", "..", "RR"])


def draw_sleep(species: str, frame_idx: int) -> Canvas:
    c = Canvas(SPECIES_THEMES[species])
    dy = 1 if frame_idx in (1, 2) else 0
    c.stamp(6, 20 + dy, [
        "....OOOOOOOOOO....",
        "..OHFFFFFFFFFFSO..",
        ".OFFFFCCCCCCFFFSO.",
        "OFCCCCCCCCCCCCCFSO",
        "OFCCCCKKKKCCCCFFSO",
        "OFCCCCCCCCCCCCFFSO",
        ".OOOOOOOOOOOOOOOO.",
    ])
    if species == "mochi-bunny":
        c.stamp(9, 17 + dy, [".OO.", "OEEO", "OFEO"])
    elif species != "piko":
        c.stamp(9, 18 + dy, [".OO.", "OEOO"])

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


def save_sheet(path: Path, frames: List[Canvas]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    total_w = FRAME_W * len(frames)
    pixels: List[RGBA] = []
    for y in range(FRAME_H):
        for frame in frames:
            pal = frame.palette
            for x in range(FRAME_W):
                pixels.append(pal[frame.grid[y][x]])
    path.write_bytes(encode_png(total_w, FRAME_H, pixels))


def generate_species_sheets(species: str) -> None:
    out_dir = PETS_DIR / species

    if species == "mochi":
        # Only extra activity sheets; original base/idle/walk/jump/sleep/happy/surprised stay untouched in assets/
        save_sheet(out_dir / "run.png", [
            draw_quadruped("mochi", head_dy=0, body_dy=0, leg_pose="walk_a", tail_pose=1),
            draw_quadruped("mochi", head_dy=-1, body_dy=-1, leg_pose="air", tail_pose=1),
            draw_quadruped("mochi", head_dy=0, body_dy=0, leg_pose="walk_b", tail_pose=2),
            draw_quadruped("mochi", head_dy=-1, body_dy=-1, leg_pose="walk_a", tail_pose=0),
        ])
        save_sheet(out_dir / "sit.png", [
            draw_quadruped("mochi", sit_pose=True, tail_pose=0),
            draw_quadruped("mochi", sit_pose=True, tail_pose=1, blink=True),
            draw_quadruped("mochi", sit_pose=True, tail_pose=2),
            draw_quadruped("mochi", sit_pose=True, tail_pose=1),
        ])
        save_sheet(out_dir / "groom.png", [
            draw_quadruped("mochi", sit_pose=True, paw_lick=True, blink=True),
            draw_quadruped("mochi", sit_pose=True, head_dy=1, paw_lick=True, happy_eyes=True),
            draw_quadruped("mochi", sit_pose=True, paw_lick=True, blink=True),
            draw_quadruped("mochi", sit_pose=True, head_dy=1, paw_lick=True),
        ])
        save_sheet(out_dir / "stretch.png", [
            draw_quadruped("mochi", leg_pose="stand"),
            draw_quadruped("mochi", stretch_pose=True, happy_eyes=True),
            draw_quadruped("mochi", stretch_pose=True, blink=True),
            draw_quadruped("mochi", leg_pose="stand", tail_pose=1),
        ])
        save_sheet(out_dir / "look.png", [
            draw_quadruped("mochi", head_dx=-1, ear_twitch=1),
            draw_quadruped("mochi", head_dx=0),
            draw_quadruped("mochi", head_dx=1, ear_twitch=2),
            draw_quadruped("mochi", head_dx=0, blink=True),
        ])
        return

    def frame(kind: str, **kw):
        if species == "piko":
            return draw_duck(**{k: v for k, v in kw.items() if k in ("head_dy", "head_dx", "body_dy", "wing_up", "sit_pose", "blink", "happy_eyes", "wide_eyes", "leg_pose", "extra")})
        if species == "chippy":
            return draw_hamster(**{k: v for k, v in kw.items() if k in ("head_dy", "body_dy", "standing_tall", "blink", "happy_eyes", "wide_eyes", "leg_pose", "extra")})
        if species == "kiwi":
            return draw_dino(**{k: v for k, v in kw.items() if k in ("head_dy", "body_dy", "tail_pose", "blink", "happy_eyes", "wide_eyes", "leg_pose", "extra")})
        quad_keys = {"head_dy", "head_dx", "body_dy", "squash", "sit_pose", "stretch_pose", "blink", "happy_eyes", "wide_eyes", "ear_twitch", "tail_pose", "leg_pose", "extra", "paw_lick"}
        return draw_quadruped(species, **{k: v for k, v in kw.items() if k in quad_keys})

    save_sheet(out_dir / "base.png", [frame("base")])

    save_sheet(out_dir / "idle.png", [
        frame("idle", head_dy=0, body_dy=0, tail_pose=0),
        frame("idle", head_dy=0, body_dy=0, tail_pose=1, ear_twitch=1),
        frame("idle", head_dy=1, body_dy=1, tail_pose=1),
        frame("idle", head_dy=1, body_dy=1, tail_pose=0, blink=True),
        frame("idle", head_dy=0, body_dy=0, tail_pose=2, ear_twitch=2),
        frame("idle", head_dy=0, body_dy=0, tail_pose=0),
    ])

    save_sheet(out_dir / "walk.png", [
        frame("walk", leg_pose="walk_a", tail_pose=0),
        frame("walk", head_dy=-1, body_dy=-1, leg_pose="walk_b", tail_pose=1),
        frame("walk", leg_pose="walk_a", tail_pose=1),
        frame("walk", leg_pose="stand", tail_pose=2),
        frame("walk", leg_pose="walk_b", tail_pose=0),
        frame("walk", head_dy=-1, body_dy=-1, leg_pose="walk_a", tail_pose=1),
    ])

    save_sheet(out_dir / "run.png", [
        frame("run", leg_pose="walk_a", tail_pose=1, wing_up=True),
        frame("run", head_dy=-1, body_dy=-1, leg_pose="air", tail_pose=2, wing_up=False),
        frame("run", leg_pose="walk_b", tail_pose=1, wing_up=True),
        frame("run", head_dy=-1, body_dy=-1, leg_pose="walk_a", tail_pose=0, wing_up=False),
    ])

    save_sheet(out_dir / "jump.png", [
        frame("jump", head_dy=2, body_dy=2, squash=True, leg_pose="crouch", tail_pose=2),
        frame("jump", head_dy=-2, body_dy=-2, leg_pose="air", tail_pose=1, happy_eyes=True, wing_up=True),
        frame("jump", head_dy=-4, body_dy=-4, leg_pose="air", tail_pose=1, wide_eyes=True, wing_up=True),
        frame("jump", head_dy=-2, body_dy=-2, leg_pose="air", tail_pose=2),
        frame("jump", head_dy=2, body_dy=2, squash=True, leg_pose="crouch", tail_pose=0),
        frame("jump", head_dy=0, body_dy=0, leg_pose="stand", tail_pose=1),
    ])

    save_sheet(out_dir / "sleep.png", [draw_sleep(species, i) for i in range(4)])

    save_sheet(out_dir / "sit.png", [
        frame("sit", sit_pose=True, tail_pose=0),
        frame("sit", sit_pose=True, tail_pose=1, blink=True),
        frame("sit", sit_pose=True, tail_pose=2),
        frame("sit", sit_pose=True, tail_pose=1),
    ])

    save_sheet(out_dir / "happy.png", [
        frame("happy", happy_eyes=True, tail_pose=1, extra="heart", wing_up=True),
        frame("happy", head_dy=-1, body_dy=-1, happy_eyes=True, tail_pose=2, extra="heart_up"),
        frame("happy", happy_eyes=True, tail_pose=1, extra="heart", wing_up=True),
        frame("happy", head_dy=1, body_dy=1, squash=True, happy_eyes=True, tail_pose=0, extra="heart_up"),
    ])

    save_sheet(out_dir / "surprised.png", [
        frame("surprised", head_dy=-2, body_dy=-1, wide_eyes=True, tail_pose=1, extra="bang", wing_up=True),
        frame("surprised", head_dy=-1, body_dy=0, wide_eyes=True, tail_pose=1, extra="bang"),
        frame("surprised", head_dy=-2, body_dy=-1, wide_eyes=True, tail_pose=1, extra="bang"),
        frame("surprised", wide_eyes=True, tail_pose=0),
    ])

    # Species-specific custom clip
    if species in ("luna", "mochi-bunny"):
        save_sheet(out_dir / "groom.png", [
            frame("groom", sit_pose=True, paw_lick=True, blink=True),
            frame("groom", sit_pose=True, head_dy=1, paw_lick=True, happy_eyes=True),
            frame("groom", sit_pose=True, paw_lick=True, blink=True),
            frame("groom", sit_pose=True, head_dy=1, paw_lick=True),
        ])
    if species == "luna":
        save_sheet(out_dir / "stretch.png", [
            frame("stretch", leg_pose="stand"),
            frame("stretch", stretch_pose=True, happy_eyes=True),
            frame("stretch", stretch_pose=True, blink=True),
            frame("stretch", leg_pose="stand", tail_pose=1),
        ])
    if species == "piko":
        save_sheet(out_dir / "flap.png", [
            frame("flap", wing_up=False),
            frame("flap", head_dy=-1, wing_up=True, happy_eyes=True),
            frame("flap", wing_up=False),
            frame("flap", head_dy=-1, wing_up=True, happy_eyes=True),
        ])
    if species == "chippy":
        save_sheet(out_dir / "explore.png", [
            frame("explore", standing_tall=True, wide_eyes=True),
            frame("explore", standing_tall=True, head_dy=-1),
            frame("explore", standing_tall=False, blink=True),
            frame("explore", standing_tall=True, happy_eyes=True),
        ])
    if species == "kiwi":
        save_sheet(out_dir / "stomp.png", [
            frame("stomp", leg_pose="stomp", tail_pose=1),
            frame("stomp", head_dy=1, body_dy=1, leg_pose="stand", tail_pose=2),
            frame("stomp", leg_pose="stomp", tail_pose=0),
            frame("stomp", head_dy=1, body_dy=1, leg_pose="stand", tail_pose=1),
        ])
    if species in ("coco", "snowy"):
        save_sheet(out_dir / "play.png", [
            frame("play", leg_pose="crouch", tail_pose=1, happy_eyes=True),
            frame("play", head_dy=-1, body_dy=-1, leg_pose="air", tail_pose=2, happy_eyes=True),
            frame("play", leg_pose="crouch", tail_pose=0, happy_eyes=True),
            frame("play", head_dy=0, tail_pose=1, happy_eyes=True),
        ])

    save_sheet(out_dir / "look.png", [
        frame("look", head_dx=-1, ear_twitch=1),
        frame("look", head_dx=0),
        frame("look", head_dx=1, ear_twitch=2),
        frame("look", head_dx=0, blink=True),
    ])


def main() -> None:
    for sp in SPECIES_THEMES:
        generate_species_sheets(sp)
    print(f"Generated multi-pet sprite sheets for {len(SPECIES_THEMES)} species under {PETS_DIR}")


if __name__ == "__main__":
    main()
