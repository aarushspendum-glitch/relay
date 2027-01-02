#!/usr/bin/env python3
"""Generate Relay app icons from the approved 3-bubble sage/terracotta mark."""

from __future__ import annotations

import io
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
SIZE = 1024
PADDING = 102  # ~10% macOS safe area
SQUIRCLE_N = 5.0

TILE = "#1B4B3F"
SAGE = "#91B9A7"
TERRACOTTA = "#D97859"
WHITE = "#FFFFFF"

# Geometry on the 1024 master, measured from the approved mark and scaled into
# the padded macOS squircle. Left/right modules are mirrors of each other.
LEFT = dict(x=167.0, y=339.0, w=314.0, h=250.0, r=46.0)
RIGHT = dict(x=543.0, y=339.0, w=314.0, h=250.0, r=46.0)
CENTER = dict(x=357.0, y=400.0, w=310.0, h=235.0, r=46.0)

LEFT_TAIL = dict(inset=54.0, width=90.0, height=77.0)
RIGHT_TAIL = dict(inset=54.0, width=90.0, height=77.0)
CENTER_TAIL = dict(half_base=42.0, height=66.0)


def hex_rgba(value: str) -> tuple[int, int, int, int]:
    value = value.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16), 255)


def squircle_path(size: int = SIZE, padding: float = PADDING, n: float = SQUIRCLE_N, steps: int = 256) -> str:
    cx = cy = size / 2
    radius = (size - 2 * padding) / 2
    points: list[tuple[float, float]] = []
    for i in range(steps):
        t = 2 * math.pi * i / steps
        ct = math.cos(t)
        st = math.sin(t)
        x = cx + radius * math.copysign(abs(ct) ** (2 / n), ct)
        y = cy + radius * math.copysign(abs(st) ** (2 / n), st)
        points.append((x, y))
    cmds = [f"M{points[0][0]:.3f} {points[0][1]:.3f}"]
    cmds.extend(f"L{x:.3f} {y:.3f}" for x, y in points[1:])
    cmds.append("Z")
    return " ".join(cmds)


def squircle_mask(size: int, padding: float, n: float = SQUIRCLE_N) -> Image.Image:
    yy, xx = np.mgrid[0:size, 0:size]
    cx = cy = (size - 1) / 2
    radius = (size - 2 * padding) / 2
    nx = np.abs((xx - cx) / radius)
    ny = np.abs((yy - cy) / radius)
    field = nx**n + ny**n
    edge = np.clip((1.02 - field) / 0.04, 0, 1)
    return Image.fromarray((edge * 255).astype(np.uint8), mode="L")


def rounded_rect_path(x: float, y: float, w: float, h: float, r: float) -> str:
    r = min(r, w / 2, h / 2)
    return (
        f"M{x + r:.3f} {y:.3f} "
        f"H{x + w - r:.3f} "
        f"A{r:.3f} {r:.3f} 0 0 1 {x + w:.3f} {y + r:.3f} "
        f"V{y + h - r:.3f} "
        f"A{r:.3f} {r:.3f} 0 0 1 {x + w - r:.3f} {y + h:.3f} "
        f"H{x + r:.3f} "
        f"A{r:.3f} {r:.3f} 0 0 1 {x:.3f} {y + h - r:.3f} "
        f"V{y + r:.3f} "
        f"A{r:.3f} {r:.3f} 0 0 1 {x + r:.3f} {y:.3f} Z"
    )


def left_tail_path(bubble: dict[str, float], tail: dict[str, float]) -> str:
    bottom = bubble["y"] + bubble["h"]
    left = bubble["x"] + tail["inset"]
    right = left + tail["width"]
    tip_y = bottom + tail["height"]
    overlap = 2.0
    return f"M{left:.3f} {bottom - overlap:.3f} L{left:.3f} {tip_y:.3f} L{right:.3f} {bottom - overlap:.3f} Z"


def right_tail_path(bubble: dict[str, float], tail: dict[str, float]) -> str:
    bottom = bubble["y"] + bubble["h"]
    right = bubble["x"] + bubble["w"] - tail["inset"]
    left = right - tail["width"]
    tip_y = bottom + tail["height"]
    overlap = 2.0
    return f"M{right:.3f} {bottom - overlap:.3f} L{right:.3f} {tip_y:.3f} L{left:.3f} {bottom - overlap:.3f} Z"


def center_tail_path(bubble: dict[str, float], tail: dict[str, float]) -> str:
    bottom = bubble["y"] + bubble["h"]
    cx = bubble["x"] + bubble["w"] / 2
    overlap = 2.0
    return (
        f"M{cx - tail['half_base']:.3f} {bottom - overlap:.3f} "
        f"L{cx:.3f} {bottom + tail['height']:.3f} "
        f"L{cx + tail['half_base']:.3f} {bottom - overlap:.3f} Z"
    )


def svg_markup() -> str:
    squircle = squircle_path()
    left_body = rounded_rect_path(**LEFT)
    right_body = rounded_rect_path(**RIGHT)
    center_body = rounded_rect_path(**CENTER)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" fill="none">
  <path d="{squircle}" fill="{TILE}"/>
  <path d="{left_body}" fill="{SAGE}"/>
  <path d="{left_tail_path(LEFT, LEFT_TAIL)}" fill="{SAGE}"/>
  <path d="{right_body}" fill="{TERRACOTTA}"/>
  <path d="{right_tail_path(RIGHT, RIGHT_TAIL)}" fill="{TERRACOTTA}"/>
  <path d="{center_body}" fill="{WHITE}"/>
  <path d="{center_tail_path(CENTER, CENTER_TAIL)}" fill="{WHITE}"/>
</svg>
"""


def write_svg(path: Path) -> None:
    path.write_text(svg_markup(), encoding="utf-8")


def rasterize_svg(svg: str, size: int) -> Image.Image | None:
    try:
        import cairosvg
    except ImportError:
        return None
    png = cairosvg.svg2png(bytestring=svg.encode("utf-8"), output_width=size, output_height=size)
    return Image.open(io.BytesIO(png)).convert("RGBA")


def draw_round_rect(draw: ImageDraw.ImageDraw, bubble: dict[str, float], fill: tuple[int, int, int, int], scale: float) -> None:
    x = bubble["x"] * scale
    y = bubble["y"] * scale
    w = bubble["w"] * scale
    h = bubble["h"] * scale
    r = bubble["r"] * scale
    draw.rounded_rectangle((x, y, x + w, y + h), radius=r, fill=fill)


def render_pil(size: int = SIZE) -> Image.Image:
    scale = size / SIZE
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    pad = PADDING * scale
    mask = squircle_mask(size, pad)
    tile = Image.new("RGBA", (size, size), hex_rgba(TILE))
    tile.putalpha(mask)
    canvas = Image.alpha_composite(canvas, tile)

    mark = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(mark)
    draw_round_rect(draw, LEFT, hex_rgba(SAGE), scale)
    draw.polygon(
        [
            ((LEFT["x"] + LEFT_TAIL["inset"]) * scale, (LEFT["y"] + LEFT["h"] - 2) * scale),
            ((LEFT["x"] + LEFT_TAIL["inset"]) * scale, (LEFT["y"] + LEFT["h"] + LEFT_TAIL["height"]) * scale),
            ((LEFT["x"] + LEFT_TAIL["inset"] + LEFT_TAIL["width"]) * scale, (LEFT["y"] + LEFT["h"] - 2) * scale),
        ],
        fill=hex_rgba(SAGE),
    )
    draw_round_rect(draw, RIGHT, hex_rgba(TERRACOTTA), scale)
    right_edge = RIGHT["x"] + RIGHT["w"] - RIGHT_TAIL["inset"]
    draw.polygon(
        [
            (right_edge * scale, (RIGHT["y"] + RIGHT["h"] - 2) * scale),
            (right_edge * scale, (RIGHT["y"] + RIGHT["h"] + RIGHT_TAIL["height"]) * scale),
            ((right_edge - RIGHT_TAIL["width"]) * scale, (RIGHT["y"] + RIGHT["h"] - 2) * scale),
        ],
        fill=hex_rgba(TERRACOTTA),
    )
    draw_round_rect(draw, CENTER, hex_rgba(WHITE), scale)
    cx = (CENTER["x"] + CENTER["w"] / 2) * scale
    bottom = (CENTER["y"] + CENTER["h"]) * scale
    draw.polygon(
        [
            (cx - CENTER_TAIL["half_base"] * scale, bottom - 2 * scale),
            (cx, bottom + CENTER_TAIL["height"] * scale),
            (cx + CENTER_TAIL["half_base"] * scale, bottom - 2 * scale),
        ],
        fill=hex_rgba(WHITE),
    )
    canvas = Image.alpha_composite(canvas, mark)
    return canvas


def render_master(size: int = SIZE) -> Image.Image:
    svg = svg_markup()
    rendered = rasterize_svg(svg, size)
    if rendered is not None:
        return rendered
    return render_pil(size)


def png_bytes(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    return buf.getvalue()


def write_icns(path: Path, master: Image.Image) -> None:
    entries = [
        (b"icp4", 16),
        (b"icp5", 32),
        (b"icp6", 64),
        (b"ic07", 128),
        (b"ic08", 256),
        (b"ic09", 512),
        (b"ic10", 1024),
        (b"ic11", 32),
        (b"ic12", 64),
        (b"ic13", 256),
        (b"ic14", 512),
    ]
    chunks = []
    for ostype, dim in entries:
        data = png_bytes(master.resize((dim, dim), Image.Resampling.LANCZOS))
        chunks.append(ostype + struct.pack(">I", 8 + len(data)) + data)
    body = b"".join(chunks)
    path.write_bytes(b"icns" + struct.pack(">I", 8 + len(body)) + body)


def main() -> None:
    write_svg(ROOT / "icon.svg")
    master = render_master(SIZE)
    master.save(ROOT / "icon.png", format="PNG")
    master.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "icon-512.png", format="PNG")
    write_icns(ROOT / "icon.icns", master)
    ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    master.save(ROOT / "icon.ico", format="ICO", sizes=ico_sizes)

    favicon_dir = ROOT.parent / "src"
    master.resize((32, 32), Image.Resampling.LANCZOS).save(favicon_dir / "favicon.png", format="PNG")
    master.resize((180, 180), Image.Resampling.LANCZOS).save(favicon_dir / "apple-touch-icon.png", format="PNG")
    print("Wrote icon.svg, icon.png, icon-512.png, icon.icns, icon.ico, and renderer favicons")


if __name__ == "__main__":
    main()
