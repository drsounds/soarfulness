#!/usr/bin/env python3
"""Render the Microsoft Store tile images for one edition.

Usage: python3 windows/scripts/make-tiles.py <edition>

Reads the Android adaptive icon layers resources/<edition>/icon_bg.png and
icon_fg.png (512x512), composes them like the legacy launcher icon (the
centre 67% of bg + fg, the adaptive icon safe zone) and writes the images
electron-builder's AppX target picks up from windows/build/<edition>/appx/,
plus the exe icon windows/build/<edition>/icon.png. Re-run it when an
edition's icon changes and commit the output.
"""
import sys
from pathlib import Path

from PIL import Image

edition = sys.argv[1] if len(sys.argv) > 1 else "aquafulness"
root = Path(__file__).resolve().parents[2]
src = root / "resources" / edition
out = root / "windows" / "build" / edition
(out / "appx").mkdir(parents=True, exist_ok=True)

bg = Image.open(src / "icon_bg.png").convert("RGBA")
fg = Image.open(src / "icon_fg.png").convert("RGBA")
full = Image.alpha_composite(bg, fg)
s = full.size[0]
crop = round(s * 0.67)
o = (s - crop) // 2
square = full.crop((o, o, o + crop, o + crop))


def sq(size: int) -> Image.Image:
    return square.resize((size, size), Image.LANCZOS)


def wide(w: int, h: int) -> Image.Image:
    # The square icon centred, its left and right edge columns stretched
    # out to the sides so the waves and sky carry on without a seam.
    icon = square.resize((h, h), Image.LANCZOS)
    canvas = Image.new("RGBA", (w, h))
    side = (w - h) // 2
    left = icon.crop((0, 0, 1, h)).resize((side, h))
    right = icon.crop((h - 1, 0, h, h)).resize((w - h - side, h))
    canvas.paste(left, (0, 0))
    canvas.paste(icon, (side, 0))
    canvas.paste(right, (side + h, 0))
    return canvas


sq(512).save(out / "icon.png")
sq(50).save(out / "appx" / "StoreLogo.png")
sq(44).save(out / "appx" / "Square44x44Logo.png")
sq(150).save(out / "appx" / "Square150x150Logo.png")
sq(71).save(out / "appx" / "SmallTile.png")
sq(310).save(out / "appx" / "LargeTile.png")
wide(310, 150).save(out / "appx" / "Wide310x150Logo.png")
wide(620, 300).save(out / "appx" / "SplashScreen.png")
print(f"Wrote tiles for {edition} to {out}")
