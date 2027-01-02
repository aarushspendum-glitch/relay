#!/usr/bin/env python3
"""Generate Relay Everyday Mac app icons from the geometric source mark."""

from __future__ import annotations

import io
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
SIZE = 1024
PADDING = 102  # ~10% macOS Big Sur+ safe area
SQUIRCLE_N = 5.0

OBSIDIAN_TOP = (38, 37, 34, 255)  # #262522
OBSIDIAN_BOTTOM = (26, 26, 24, 255)  # #1A1A18
IVORY = (250, 249, 246, 255)  # #FAF9F6
SAGE = (155, 197, 179, 255)  # #9BC5B3
HIGHLIGHT = (250, 249, 246, 46)


def squircle_mask(size: int, padding: float, n: float = SQUIRCLE_N) -> Image.Image:
    yy, xx = np.mgrid[0:size, 0:size]
    cx = cy = (size - 1) / 2
    radius = (size - 2 * padding) / 2
    nx = np.abs((xx - cx) / radius)
    ny = np.abs((yy - cy) / radius)
    field = nx**n + ny**n
    # Soft edge for anti-aliasing.
    edge = np.clip((1.02 - field) / 0.04, 0, 1)
    return Image.fromarray((edge * 255).astype(np.uint8), mode="L")


def vertical_gradient(size: int, top: tuple[int, int, int, int], bottom: tuple[int, int, int, int]) -> Image.Image:
    t = np.linspace(0, 1, size, dtype=np.float32)[:, None]
    top_a = np.array(top, dtype=np.float32)
    bot_a = np.array(bottom, dtype=np.float32)
    row = top_a * (1 - t) + bot_a * t
    arr = np.repeat(row[:, None, :], size, axis=1).astype(np.uint8)
    return Image.fromarray(arr, mode="RGBA")


def draw_mark(draw: ImageDraw.ImageDraw, scale: float, origin: tuple[float, float]) -> None:
    """Dual-node handoff: ivory source node, ivory relay bar, sage destination node."""
    ox, oy = origin

    def box(x: float, y: float, w: float, h: float) -> tuple[float, float, float, float]:
        return (ox + x * scale, oy + y * scale, ox + (x + w) * scale, oy + (y + h) * scale)

    radius = 50 * scale
    # Left node
    draw.rounded_rectangle(box(0, 78, 160, 160), radius=radius, fill=IVORY)
    # Relay bar
    draw.rounded_rectangle(box(140, 140, 128, 36), radius=18 * scale, fill=IVORY)
    # Right node
    draw.rounded_rectangle(box(248, 78, 160, 160), radius=radius, fill=SAGE)
    # Forward chevron cut into the destination node
    chevron = [
        (ox + 304 * scale, oy + 118 * scale),
        (ox + 356 * scale, oy + 158 * scale),
        (ox + 304 * scale, oy + 198 * scale),
        (ox + 324 * scale, oy + 158 * scale),
    ]
    draw.polygon(chevron, fill=OBSIDIAN_BOTTOM)


def render_master(size: int = SIZE) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    pad = PADDING * size / SIZE
    mask = squircle_mask(size, pad)

    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shadow_mask = mask.filter(ImageFilter.GaussianBlur(radius=max(8, size * 0.018)))
    shadow_layer = Image.new("RGBA", (size, size), (0, 0, 0, 90))
    shadow.paste(shadow_layer, (0, int(size * 0.018)), shadow_mask)
    canvas = Image.alpha_composite(canvas, shadow)

    tile = vertical_gradient(size, OBSIDIAN_TOP, OBSIDIAN_BOTTOM)
    tile.putalpha(mask)
    canvas = Image.alpha_composite(canvas, tile)

    # Delicate inner highlight border, about 2px on the 1024 master.
    inset = pad + max(1.6, size * 0.0022)
    inner = squircle_mask(size, inset)
    ring = Image.fromarray(
        np.clip(np.array(mask, dtype=np.int16) - np.array(inner, dtype=np.int16), 0, 255).astype(np.uint8),
        mode="L",
    )
    highlight = Image.new("RGBA", (size, size), HIGHLIGHT)
    canvas.paste(highlight, (0, 0), ring)

    mark = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(mark)
    mark_scale = size / 1024 * 1.22
    mark_w = 408 * mark_scale
    mark_h = 316 * mark_scale
    origin = ((size - mark_w) / 2, (size - mark_h) / 2 + size * 0.01)
    draw_mark(draw, mark_scale, origin)
    canvas = Image.alpha_composite(canvas, mark)
    return canvas


def png_bytes(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    return buf.getvalue()


def write_icns(path: Path, master: Image.Image) -> None:
    # PNG-backed ICNS types used by modern macOS.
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


def write_svg(path: Path) -> None:
    path.write_text(
        """<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" fill="none">
  <defs>
    <linearGradient id="tile" x1="512" y1="102" x2="512" y2="922" gradientUnits="userSpaceOnUse">
      <stop stop-color="#262522"/>
      <stop offset="1" stop-color="#1A1A18"/>
    </linearGradient>
    <filter id="shadow" x="40" y="70" width="944" height="944" filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#000000" flood-opacity="0.28"/>
    </filter>
    <clipPath id="squircle">
      <path d="M512 102c168 0 268 18 328 78s78 160 78 332-18 272-78 332-160 78-328 78-268-18-328-78-78-160-78-332 18-272 78-332 160-78 328-78Z"/>
    </clipPath>
  </defs>
  <g filter="url(#shadow)">
    <path d="M512 102c168 0 268 18 328 78s78 160 78 332-18 272-78 332-160 78-328 78-268-18-328-78-78-160-78-332 18-272 78-332 160-78 328-78Z" fill="url(#tile)"/>
  </g>
  <path d="M512 114c160 0 256 17 312 73s73 152 73 325-17 269-73 325-152 73-325 73-256-17-312-73-73-152-73-325 17-269 73-325 152-73 312-73Z" fill="none" stroke="#FAF9F6" stroke-opacity="0.18" stroke-width="2"/>
  <g transform="translate(263 354)">
    <rect x="0" y="78" width="160" height="160" rx="50" fill="#FAF9F6"/>
    <rect x="140" y="140" width="128" height="36" rx="18" fill="#FAF9F6"/>
    <rect x="248" y="78" width="160" height="160" rx="50" fill="#9BC5B3"/>
    <path d="M304 118 356 158 304 198 324 158Z" fill="#1A1A18"/>
  </g>
</svg>
""",
        encoding="utf-8",
    )


def main() -> None:
    master = render_master(SIZE)
    master.save(ROOT / "icon.png", format="PNG")
    master.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "icon-512.png", format="PNG")
    write_icns(ROOT / "icon.icns", master)
    ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    master.save(ROOT / "icon.ico", format="ICO", sizes=ico_sizes)
    write_svg(ROOT / "icon.svg")

    favicon_dir = ROOT.parent / "src"
    master.resize((32, 32), Image.Resampling.LANCZOS).save(favicon_dir / "favicon.png", format="PNG")
    master.resize((180, 180), Image.Resampling.LANCZOS).save(favicon_dir / "apple-touch-icon.png", format="PNG")
    print("Wrote icon.png, icon-512.png, icon.icns, icon.ico, icon.svg, and renderer favicons")


if __name__ == "__main__":
    main()
