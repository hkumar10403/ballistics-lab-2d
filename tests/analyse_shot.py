"""
BALLISTICS LAB - Headless screenshot analysis helper.

Renders a coarse ASCII/colour map of a captured Chrome screenshot so the
canvas layout can be verified without an image-capable model, and asserts
objective pixel-level facts (non-blank viewport, palette presence, layout bands).
"""
import sys
from collections import Counter

from PIL import Image

RAMP = " .:-=+*#%@"  # dark -> bright


def analyse(path, ascii_rows=46):
    img = Image.open(path).convert("RGB")
    W, H = img.size
    print(f"IMAGE: {path}")
    print(f"SIZE: {W} x {H}")

    pixels = list(img.getdata())
    counter = Counter(pixels)
    print(f"UNIQUE COLORS: {len(counter)}")
    print("TOP 10 COLORS:")
    for color, count in counter.most_common(10):
        print(f"   rgb{color}  {count:>8}  {count / len(pixels) * 100:5.2f}%")

    # --- Objective assertions -------------------------------------------------
    header_band = img.crop((0, 0, W, 60))
    deck_band = img.crop((0, H - 110, W, H))
    viewport = img.crop((0, 60, W, H - 110))

    def band_stats(band, label):
        px = list(band.getdata())
        uniq = len(set(px))
        bright = sum(1 for r, g, b in px if (r + g + b) / 3 > 90)
        print(f"{label}: unique={uniq} bright_px={bright} ({bright / len(px) * 100:.2f}%)")
        return uniq, bright

    print("\n--- BAND ANALYSIS ---")
    h_uniq, h_bright = band_stats(header_band, "HEADER")
    v_uniq, v_bright = band_stats(viewport, "VIEWPORT")
    d_uniq, d_bright = band_stats(deck_band, "DECK")

    # Palette checks (allow tolerance)
    def near(c, target, tol=26):
        return all(abs(c[i] - target[i]) <= tol for i in range(3))

    amber = (255, 179, 0)
    gold = (255, 213, 79)
    red = (211, 47, 47)

    has_amber = any(near(c, amber) for c in counter)
    has_gold = any(near(c, gold) for c in counter)
    has_red = any(near(c, red) for c in counter)

    print("\n--- PALETTE CHECKS ---")
    checks = [
        ("header band is non-empty (unique colors > 8)", h_uniq > 8),
        ("viewport band is non-empty (unique colors > 40)", v_uniq > 40),
        ("viewport contains lit pixels (rendered scene)", v_bright > 500),
        ("bottom deck rendered (unique colors > 8)", d_uniq > 8),
        ("tactical amber accent present", has_amber),
        ("gold HUD accent present", has_gold),
        ("explosive-barrel red present", has_red),
    ]
    ok = True
    for label, passed in checks:
        print(f"  [{'PASS' if passed else 'FAIL'}] {label}")
        ok = ok and passed

    # --- ASCII map of the viewport --------------------------------------------
    print("\n--- ASCII VIEWPORT MAP (luminance ramp) ---")
    vw, vh = viewport.size
    cols = 150
    rows = ascii_rows
    ascii_img = viewport.resize((cols, rows), Image.BILINEAR)
    for y in range(rows):
        line = []
        for x in range(cols):
            r, g, b = ascii_img.getpixel((x, y))
            lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
            idx = min(len(RAMP) - 1, int(lum * len(RAMP)))
            line.append(RAMP[idx])
        print("".join(line))

    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(analyse(sys.argv[1] if len(sys.argv) > 1 else "tests/shot-desktop.png"))
