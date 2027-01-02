#!/usr/bin/env python3
"""Generate Relay app icons from the user-supplied circular mark.

The source artwork in relay-mac-logo-user.png is preserved exactly: the dark
forest-green interlocking emblem is extracted with its original pixels and
placed on the original pale mint tile inside a macOS Big Sur+ squircle.
"""

from __future__ import annotations

import base64
import io
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "relay-mac-logo-user.png"
SIZE = 1024
PADDING = 100  # 824×824 squircle, ~10% transparent margin
SQUIRCLE_N = 5.0
MARK_SCALE = 0.65  # emblem size relative to the squircle
HAIRLINE = 2.4
SHADOW_BLUR = 22
SHADOW_OFFSET_Y = 12
SHADOW_OPACITY = 0.28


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
    cx = cy = (size - 1) / 2.0
    radius = (size - 2 * padding) / 2.0
    nx = np.abs((xx - cx) / radius)
    ny = np.abs((yy - cy) / radius)
    field = nx**n + ny**n
    # Soft 1px edge so the squircle stays crisp without jagged corners.
    edge = np.clip((1.012 - field) / 0.024, 0, 1)
    return Image.fromarray((edge * 255).astype(np.uint8), mode="L")


def sample_background(arr: np.ndarray) -> np.ndarray:
    corners = np.concatenate(
        [
            arr[:24, :24].reshape(-1, 3),
            arr[:24, -24:].reshape(-1, 3),
            arr[-24:, :24].reshape(-1, 3),
            arr[-24:, -24:].reshape(-1, 3),
        ]
    )
    return np.median(corners, axis=0)


def extract_mark(source: Image.Image) -> tuple[Image.Image, tuple[int, int, int]]:
    """Lift the original emblem pixels off the mint field with a soft alpha matte."""
    rgb = np.array(source.convert("RGB")).astype(np.float32)
    bg = sample_background(rgb)
    diff = np.linalg.norm(rgb - bg, axis=2)
    strong = diff > 80
    if not np.any(strong):
        raise RuntimeError("Could not find the logo mark in the source artwork")
    mark_color = np.median(rgb[strong], axis=0)
    vec = mark_color - bg
    denom = float(np.dot(vec, vec))
    blend = np.tensordot(rgb - bg, vec, axes=([2], [0])) / denom
    alpha = np.clip(blend, 0.0, 1.0)
    alpha[alpha < 0.015] = 0.0

    rgba = np.zeros((rgb.shape[0], rgb.shape[1], 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    rgba[..., 3] = np.round(alpha * 255).astype(np.uint8)
    tile = tuple(int(round(c)) for c in bg)
    return Image.fromarray(rgba, mode="RGBA"), tile


def mark_placement(mark: Image.Image, canvas: int, squircle: int, scale: float) -> tuple[Image.Image, tuple[int, int]]:
    alpha = np.array(mark.getchannel("A"))
    ys, xs = np.where(alpha > 8)
    if len(xs) == 0:
        raise RuntimeError("Extracted mark is empty")
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    cropped = mark.crop((x0, y0, x1 + 1, y1 + 1))
    crop_alpha = np.array(cropped.getchannel("A")).astype(np.float32)
    total = float(crop_alpha.sum())
    cy, cx = np.mgrid[0 : cropped.height, 0 : cropped.width]
    centroid_x = float((cx * crop_alpha).sum() / total)
    centroid_y = float((cy * crop_alpha).sum() / total)

    target = squircle * scale
    longest = max(cropped.width, cropped.height)
    factor = target / longest
    new_w = max(1, int(round(cropped.width * factor)))
    new_h = max(1, int(round(cropped.height * factor)))
    scaled = cropped.resize((new_w, new_h), Image.Resampling.LANCZOS)
    dest_x = int(round(canvas / 2 - centroid_x * factor))
    dest_y = int(round(canvas / 2 - centroid_y * factor))
    return scaled, (dest_x, dest_y)


def render_master(size: int = SIZE) -> tuple[Image.Image, Image.Image, tuple[int, int, int]]:
    source = Image.open(SOURCE)
    mark, tile = extract_mark(source)
    scale = size / SIZE
    pad = PADDING * scale
    squircle = size - 2 * pad

    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))

    shadow_mask = squircle_mask(size, pad)
    shadow_layer = Image.new("RGBA", (size, size), (18, 28, 24, int(round(255 * SHADOW_OPACITY))))
    shadow_layer.putalpha(
        shadow_mask.point(lambda v: int(round(v * SHADOW_OPACITY)))
    )
    shifted = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shifted.paste(shadow_layer, (0, int(round(SHADOW_OFFSET_Y * scale))), shadow_layer)
    blur = max(1, int(round(SHADOW_BLUR * scale)))
    shadow = shifted.filter(ImageFilter.GaussianBlur(radius=blur))
    canvas = Image.alpha_composite(canvas, shadow)

    hairline = max(1.0, HAIRLINE * scale)
    border_pad = max(0.0, pad - hairline)
    border_rgb = (
        max(0, tile[0] - 28),
        max(0, tile[1] - 22),
        max(0, tile[2] - 22),
        255,
    )
    border = Image.new("RGBA", (size, size), border_rgb)
    border.putalpha(squircle_mask(size, border_pad))
    canvas = Image.alpha_composite(canvas, border)

    fill = Image.new("RGBA", (size, size), (*tile, 255))
    fill.putalpha(squircle_mask(size, pad))
    canvas = Image.alpha_composite(canvas, fill)

    placed, (dx, dy) = mark_placement(mark, size, int(round(squircle)), MARK_SCALE)
    overlay = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    overlay.paste(placed, (dx, dy), placed)
    # Keep the emblem inside the squircle.
    overlay.putalpha(
        Image.fromarray(
            np.minimum(np.array(overlay.getchannel("A")), np.array(squircle_mask(size, pad))),
            mode="L",
        )
    )
    canvas = Image.alpha_composite(canvas, overlay)
    return canvas, mark, tile


def png_bytes(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    return buf.getvalue()


def write_svg(path: Path, master: Image.Image) -> None:
    encoded = base64.b64encode(png_bytes(master)).decode("ascii")
    path.write_text(
        (
            '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" '
            'viewBox="0 0 1024 1024" fill="none">\n'
            f'  <image href="data:image/png;base64,{encoded}" width="1024" height="1024"/>\n'
            "</svg>\n"
        ),
        encoding="utf-8",
    )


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


def write_in_app_mark(master: Image.Image, dest: Path) -> None:
    """Crop the macOS padding so the squircle tile fills the in-app logo box."""
    inset = max(0, int(round((PADDING - 4) * master.width / SIZE)))
    tile = master.crop((inset, inset, master.width - inset, master.height - inset))
    tile.resize((256, 256), Image.Resampling.LANCZOS).save(dest, format="PNG")


def main() -> None:
    master, _mark, _tile = render_master(SIZE)
    write_svg(ROOT / "icon.svg", master)
    master.save(ROOT / "icon.png", format="PNG")
    master.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "icon-512.png", format="PNG")
    write_icns(ROOT / "icon.icns", master)
    ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    master.save(ROOT / "icon.ico", format="ICO", sizes=ico_sizes)

    favicon_dir = ROOT.parent / "src"
    master.resize((32, 32), Image.Resampling.LANCZOS).save(favicon_dir / "favicon.png", format="PNG")
    master.resize((180, 180), Image.Resampling.LANCZOS).save(favicon_dir / "apple-touch-icon.png", format="PNG")
    write_in_app_mark(master, favicon_dir / "relay-mark.png")
    print("Wrote icon.svg, icon.png, icon-512.png, icon.icns, icon.ico, favicons, and src/relay-mark.png")


if __name__ == "__main__":
    main()
