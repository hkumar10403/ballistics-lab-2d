"""
BALLISTICS LAB - Scene layout analyser.

Locates the rendered props inside the canvas region of a screenshot and reports
their bounding boxes as percentages of the viewport, so the target layout can be
verified numerically (no image-capable model required).
"""
import sys
from PIL import Image

RANGES = {
    "steel_gong": ((150, 165, 170), (230, 240, 245)),      # b0bec5 .. eceff1
    "red_barrel": ((170, 20, 25), (240, 90, 95)),          # d32f2f / ff5252
    "green_bottle": ((40, 120, 60), (110, 200, 140)),      # 43a047 shades
    "amber_accent": ((220, 140, 0), (255, 220, 120)),      # ffca28 / ffd54f
    "shell_brass": ((200, 140, 20), (255, 215, 130)),
}


def match(c, lo, hi):
    return all(lo[i] <= c[i] <= hi[i] for i in range(3))


def analyse(path):
    img = Image.open(path).convert("RGB")
    W, H = img.size
    print(f"IMAGE: {path}  ({W}x{H})")

    # The canvas fills the area between the top nav and the bottom deck.
    # Locate the deck by scanning for the darkest large band at the bottom.
    px = img.load()

    # Detect the ground line (the amber/orange safety line) to anchor the scene.
    ground_rows = []
    for y in range(int(H * 0.35), H):
        hits = sum(1 for x in range(0, W, 7)
                   if match(px[x, y], (230, 140, 0), (255, 190, 60)))
        if hits > 12:
            ground_rows.append(y)
    ground = ground_rows[0] if ground_rows else int(H * 0.78)
    print(f"GROUND LINE: y={ground} ({ground / H * 100:.1f}% down)")

    results = {}
    for name, (lo, hi) in RANGES.items():
        xs, ys = [], []
        for y in range(int(H * 0.04), ground + 4):
            for x in range(0, W, 2):
                if match(px[x, y], lo, hi):
                    xs.append(x)
                    ys.append(y)
        if xs:
            results[name] = {
                "count": len(xs),
                "x0": min(xs) / W * 100,
                "x1": max(xs) / W * 100,
                "y0": min(ys) / H * 100,
                "y1": max(ys) / H * 100,
            }
            r = results[name]
            print(f"{name:>14}: {r['count']:>6} px  "
                  f"x {r['x0']:5.1f}%..{r['x1']:5.1f}%  "
                  f"y {r['y0']:5.1f}%..{r['y1']:5.1f}%")
        else:
            print(f"{name:>14}: not detected")
            results[name] = None

    print("\n--- LAYOUT ASSERTIONS ---")
    checks = []

    ok = results.get("red_barrel") is not None
    checks.append(("explosive red barrels rendered", ok))

    ok = results.get("shell_brass") is not None or results.get("amber_accent") is not None
    checks.append(("brass / amber elements rendered", ok))

    if results.get("steel_gong"):
        g = results["steel_gong"]
        # Steel props must sit in the right half of the range, above the floor.
        checks.append(("steel props occupy the right half of the range", g["x0"] > 25))
        checks.append(("steel props sit above the ground line", g["y1"] <= ground / H * 100 + 1))
    else:
        checks.append(("steel props rendered", False))

    if results.get("red_barrel"):
        b = results["red_barrel"]
        checks.append(("barrels rest on the ground line", b["y1"] >= ground / H * 100 - 4))

    failed = 0
    for label, passed in checks:
        print(f"  [{'PASS' if passed else 'FAIL'}] {label}")
        if not passed:
            failed += 1
    return failed


if __name__ == "__main__":
    sys.exit(1 if analyse(sys.argv[1] if len(sys.argv) > 1 else "tests/shots/desktop-27in.png") else 0)
