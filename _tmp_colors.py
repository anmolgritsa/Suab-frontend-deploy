"""Average the dark-pixel colours in each card's label region of the mockup."""
from PIL import Image

img = Image.open(r"C:\Users\Anmol Bajpai\.jiva\uploads\image.png").convert("RGB")

regions = {
    "card1 blue (Apply for Half Day)": (33, 120, 328, 374),
    "card2 amber (Apply for Overtime)": (215, 310, 347, 374),
    "card3 crimson (Report Machine Maintenance)": (33, 160, 493, 559),
    "card4 purple (Update Other Work Activities)": (215, 360, 516, 559),
}

for name, (x0, x1, y0, y1) in regions.items():
    px = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            p = img.getpixel((x, y))
            lum = 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]
            if lum < 110:  # solid stroke pixels only
                px.append(p)
    if px:
        r = sum(p[0] for p in px) // len(px)
        g = sum(p[1] for p in px) // len(px)
        b = sum(p[2] for p in px) // len(px)
        print(f"{name}: n={len(px)} avg=#{r:02x}{g:02x}{b:02x}")

# badge interior averages (avoid icon strokes: sample ring near circle edge)
badges = {
    "card1 blue badge": (63, 255, 22),
    "card2 amber badge": (240, 256, 22),
    "card3 crimson badge": (80, 444, 22),
    "card4 purple badge": (240, 446, 22),
}
print()
for name, (cx, cy, rad) in badges.items():
    px = []
    for dy in range(-rad, rad + 1, 2):
        for dx in range(-rad, rad + 1, 2):
            if dx * dx + dy * dy > (rad - 4) ** 2 or dx * dx + dy * dy < 8**2:
                continue  # keep the ring between icon and rim
            px.append(img.getpixel((cx + dx, cy + dy)))
    r = sum(p[0] for p in px) // len(px)
    g = sum(p[1] for p in px) // len(px)
    b = sum(p[2] for p in px) // len(px)
    print(f"{name}: n={len(px)} avg=#{r:02x}{g:02x}{b:02x}")

# horizontal gap between the two cards at y=310 and y=500
def isbg(p):
    r, g, b = p
    return abs(r - 0xF4) < 5 and abs(g - 0xF9) < 5 and abs(b - 0xFF) < 5

print()
for y in (310, 500):
    runs = []
    start = None
    for x in range(20, 371):
        bg = isbg(img.getpixel((x, y)))
        if bg and start is None:
            start = x
        if not bg and start is not None:
            runs.append((start, x - 1))
            start = None
    if start is not None:
        runs.append((start, 370))
    print(f"y={y}: bg runs inside card band = {runs}")
