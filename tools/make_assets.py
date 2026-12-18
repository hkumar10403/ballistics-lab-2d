"""
BALLISTICS LAB - Custom banner + PWA icon renderer (Python Pillow).

Generates:
  assets/banner.png  - 1200x420 dark-industrial showcase banner
  assets/icon-192.png - 192x192 PWA icon
  assets/icon-512.png - 512x512 PWA icon

Run:  python tools/make_assets.py
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")

AMBER = (255, 179, 0)
GOLD = (255, 213, 79)
CYAN = (0, 229, 255)
GREEN = (0, 230, 118)
RED = (255, 23, 68)
INK = (10, 14, 18)


def font(size, bold=True, mono=False):
    candidates = []
    if mono:
        candidates = [
            r"C:\Windows\Fonts\consolab.ttf",
            r"C:\Windows\Fonts\cour.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
        ]
    else:
        candidates = [
            r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
            r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold
            else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return ImageFont.load_default()


def gradient(size, top, bottom):
    w, h = size
    img = Image.new("RGB", (1, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        d.point((0, y), fill=(
            int(top[0] + (bottom[0] - top[0]) * t),
            int(top[1] + (bottom[1] - top[1]) * t),
            int(top[2] + (bottom[2] - top[2]) * t),
        ))
    return img.resize((w, h), Image.BILINEAR)


def draw_backdrop(img, w, h):
    """Industrial grid, ceiling baffles, hazard stripes and a soft light pool."""
    d = ImageDraw.Draw(img, "RGBA")

    # Faint measurement grid
    for x in range(0, w, 40):
        d.line([(x, 0), (x, h)], fill=(255, 255, 255, 8))
    for y in range(0, h, 40):
        d.line([(0, y), (w, y)], fill=(255, 255, 255, 8))

    # Stronger lane lines
    for x in range(0, w, 200):
        d.line([(x, 0), (x, h)], fill=(255, 179, 0, 14))

    # Diagonal hazard stripes bottom-left
    stripe = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stripe)
    for i in range(-h, 260, 64):
        sd.polygon([(i, h), (i + 26, h), (i + 26 + h, 0), (i + h, 0)],
                   fill=(255, 179, 0, 26))
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rectangle([0, int(h * 0.72), 360, h], fill=120)
    img.paste(stripe, (0, 0), Image.composite(stripe.split()[3], Image.new("L", (w, h), 0), mask))

    # Overhead range baffles
    d.rectangle([0, 0, w, 26], fill=(24, 32, 40, 255))
    for x in range(40, w, 120):
        d.rectangle([x, 0, x + 14, 34], fill=(34, 46, 56, 255))

    # Warm light pool behind the title
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([60, 40, 760, 400], fill=(255, 179, 0, 34))
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    img.paste(Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB"), (0, 0))


def draw_target_glyph(img, cx, cy, r):
    """Concentric target rings + crosshair used as the banner's right-hand motif."""
    d = ImageDraw.Draw(img, "RGBA")
    for i, (rad, col, width) in enumerate([
        (r, (255, 255, 255, 26), 3),
        (r * 0.78, (255, 179, 0, 60), 3),
        (r * 0.56, (255, 255, 255, 42), 3),
        (r * 0.34, (255, 23, 68, 90), 4),
    ]):
        d.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], outline=col, width=width)
    d.ellipse([cx - r * 0.14, cy - r * 0.14, cx + r * 0.14, cy + r * 0.14], fill=(255, 179, 0, 210))

    # Crosshair ticks
    gap, length = r * 0.28, r * 0.34
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        d.line([(cx + dx * gap, cy + dy * gap),
                (cx + dx * (gap + length), cy + dy * (gap + length))],
               fill=(255, 213, 79, 190), width=3)

    # Impact sparks
    random.seed(7)
    for _ in range(26):
        a = random.uniform(0, math.tau)
        d0 = r * random.uniform(0.95, 1.5)
        d1 = r * random.uniform(1.5, 2.1)
        d.line([(cx + math.cos(a) * d0, cy + math.sin(a) * d0),
                (cx + math.cos(a) * d1, cy + math.sin(a) * d1)],
               fill=(255, 213, 79, random.randint(40, 150)), width=2)


def draw_bullet_tracers(img):
    """A few motion-blurred tracer streaks for the 'live range' feel."""
    d = ImageDraw.Draw(img, "RGBA")
    streaks = [(700, 330, 980, 250, GOLD, 170), (640, 300, 900, 214, AMBER, 110),
               (760, 366, 1060, 288, CYAN, 80)]
    for x0, y0, x1, y1, col, alpha in streaks:
        for i in range(6):
            t = i / 6
            xa = x0 + (x1 - x0) * t
            ya = y0 + (y1 - y0) * t
            d.ellipse([xa - 4, ya - 4, xa + 4, ya + 4], fill=col + (alpha,))


def build_banner(path, w=1200, h=420):
    img = gradient((w, h), (13, 18, 24), (8, 11, 15)).convert("RGBA")
    draw_backdrop(img, w, h)

    d = ImageDraw.Draw(img, "RGBA")
    d.rectangle([0, 0, w - 1, h - 1], outline=(255, 179, 0, 210), width=3)
    d.rectangle([10, 10, w - 11, h - 11], outline=(255, 179, 0, 60), width=1)

    # Accent bar
    d.rectangle([56, 86, 64, 214], fill=AMBER + (255,))

    title_font = font(78, bold=True)
    sub_font = font(26, bold=True)
    mono = font(20, mono=True)
    small = font(17, mono=True)

    d.text((92, 78), "BALLISTICS", font=title_font, fill=(255, 255, 255, 255))
    title_w = d.textlength("BALLISTICS", font=title_font)
    d.text((92 + title_w + 18, 78), "LAB", font=title_font, fill=AMBER + (255,))

    d.text((95, 172), "2D  FIREARMS  &  BALLISTICS  SIMULATOR", font=sub_font, fill=(255, 213, 79, 235))
    d.text((95, 222), "PHYSICS-DRIVEN  •  PROCEDURAL WEB AUDIO  •  ZERO API KEYS",
           font=small, fill=(144, 164, 174, 255))

    # Feature chips
    chips = [("P226  9MM", GREEN), ("M870  12GA", AMBER), ("M24  .308", RED)]
    x = 95
    for label, col in chips:
        tw = d.textlength(label, font=mono)
        d.rounded_rectangle([x, 262, x + tw + 28, 294], radius=4, fill=(col[0], col[1], col[2], 26),
                            outline=col + (190,), width=2)
        d.text((x + 14, 269), label, font=mono, fill=col + (255,))
        x += tw + 44

    # Bottom status strip
    d.rectangle([56, 320, w - 56, 356], fill=(255, 255, 255, 8))
    d.text((72, 328), "4 RANGE MODES", font=small, fill=(207, 216, 220, 255))
    d.text((232, 328), "BULLET-TIME SLOW-MO", font=small, fill=(0, 229, 255, 255))
    d.text((432, 328), "ACTIVE TACTICAL RELOAD", font=small, fill=(0, 230, 118, 255))
    d.text((676, 328), "DESTRUCTIBLE TARGETS", font=small, fill=(255, 213, 79, 255))

    # Live-range motifs
    draw_bullet_tracers(img)
    draw_target_glyph(img, 985, 168, 96)

    img.convert("RGB").save(path, "PNG", optimize=True)
    print(f"wrote {path} ({os.path.getsize(path)} bytes)")


def build_icon(path, size=512):
    img = gradient((size, size), (16, 22, 29), (7, 10, 13)).convert("RGBA")
    d = ImageDraw.Draw(img, "RGBA")
    for x in range(0, size, size // 12):
        d.line([(x, 0), (x, size)], fill=(255, 255, 255, 10))
    for y in range(0, size, size // 12):
        d.line([(0, y), (size, y)], fill=(255, 255, 255, 10))
    d.rectangle([0, 0, size - 1, size - 1], outline=AMBER + (255,), width=max(4, size // 48))

    draw_target_glyph(img, size / 2, size / 2, size * 0.3)

    # Corner ticks
    t = size * 0.12
    for (cx, cy, dx, dy) in ((t, t, 1, 1), (size - t, t, -1, 1),
                              (t, size - t, 1, -1), (size - t, size - t, -1, -1)):
        d.line([(cx, cy), (cx + dx * t * 0.7, cy)], fill=GOLD + (220,), width=max(3, size // 64))
        d.line([(cx, cy), (cx, cy + dy * t * 0.7)], fill=GOLD + (220,), width=max(3, size // 64))

    img.convert("RGB").save(path, "PNG", optimize=True)
    print(f"wrote {path} ({os.path.getsize(path)} bytes)")


if __name__ == "__main__":
    os.makedirs(ASSETS, exist_ok=True)
    build_banner(os.path.join(ASSETS, "banner.png"))
    build_icon(os.path.join(ASSETS, "icon-192.png"), 192)
    build_icon(os.path.join(ASSETS, "icon-512.png"), 512)
    # Legacy single-icon referenced by manifest.json
    build_icon(os.path.join(ASSETS, "icon.png"), 512)
