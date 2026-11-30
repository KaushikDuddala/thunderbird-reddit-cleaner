#!/usr/bin/env python3
"""Generate the add-on icons (Reddit orange tile with a white outbound arrow)."""

import struct
import zlib
from pathlib import Path

ORANGE = (255, 69, 0)
WHITE = (255, 255, 255)
SUPERSAMPLE = 4


def point_segment_distance(px, py, ax, ay, bx, by):
    abx, aby = bx - ax, by - ay
    apx, apy = px - ax, py - ay
    length_sq = abx * abx + aby * aby
    if length_sq == 0:
        return (apx * apx + apy * apy) ** 0.5
    t = max(0.0, min(1.0, (apx * abx + apy * aby) / length_sq))
    cx, cy = ax + t * abx, ay + t * aby
    return ((px - cx) ** 2 + (py - cy) ** 2) ** 0.5


def point_in_triangle(px, py, a, b, c):
    def sign(p1, p2, p3):
        return (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])

    p = (px, py)
    d1 = sign(p, a, b)
    d2 = sign(p, b, c)
    d3 = sign(p, c, a)
    has_neg = d1 < 0 or d2 < 0 or d3 < 0
    has_pos = d1 > 0 or d2 > 0 or d3 > 0
    return not (has_neg and has_pos)


def render(size):
    scale = size * SUPERSAMPLE
    hi = [[ORANGE for _ in range(scale)] for _ in range(scale)]

    shaft_a = (0.27 * scale, 0.73 * scale)
    shaft_b = (0.645 * scale, 0.355 * scale)
    shaft_radius = 0.048 * scale

    head = [
        (0.775 * scale, 0.225 * scale),
        (0.515 * scale, 0.225 * scale),
        (0.775 * scale, 0.485 * scale),
    ]

    for y in range(scale):
        for x in range(scale):
            px, py = x + 0.5, y + 0.5
            if (
                point_segment_distance(px, py, *shaft_a, *shaft_b) <= shaft_radius
                or point_in_triangle(px, py, *head)
            ):
                hi[y][x] = WHITE

    rows = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r = g = b = 0
            for sy in range(SUPERSAMPLE):
                for sx in range(SUPERSAMPLE):
                    pr, pg, pb = hi[y * SUPERSAMPLE + sy][x * SUPERSAMPLE + sx]
                    r += pr
                    g += pg
                    b += pb
            n = SUPERSAMPLE * SUPERSAMPLE
            row += bytes((r // n, g // n, b // n, 255))
        rows.append(bytes(row))
    return rows


def write_png(path, rows):
    height = len(rows)
    width = len(rows[0]) // 4

    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    raw = b"".join(b"\x00" + row for row in rows)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    Path(path).write_bytes(png)


def main():
    icons = Path(__file__).resolve().parent.parent / "icons"
    icons.mkdir(parents=True, exist_ok=True)
    for size in (48, 96):
        write_png(icons / f"icon-{size}.png", render(size))
        print(f"wrote {icons / f'icon-{size}.png'}")


if __name__ == "__main__":
    main()
