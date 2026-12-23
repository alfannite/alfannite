"""Draws assets/dino.gif, an original pixel-art runner, plus a still for reduced motion.

    pip install pillow && python scripts/build-dino.py
"""
import math
import random
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "assets"
W, H, SCALE = 240, 72, 5
FRAMES, SPEED, DELAY = 160, 3, 40  # 160 * 3 = one 480 px lap, so the loop has no seam
LAP = FRAMES * SPEED
GROUND = 58
MOON = (140, 22, 11)

C = {
    "sky0": (9, 11, 20), "sky1": (17, 21, 38), "sky2": (28, 35, 64), "sky3": (42, 52, 92),
    "star": (223, 230, 255), "dim": (110, 122, 165), "amber": (255, 210, 140), "amber2": (214, 140, 74),
    "moon": (240, 236, 220), "moon2": (190, 196, 220), "hill": (22, 28, 50), "hill2": (15, 19, 34),
    "line": (150, 163, 205), "dirt": (78, 89, 128),
    "G": (126, 208, 138), "D": (62, 141, 96), "B": (243, 227, 184), "W": (255, 255, 255), "K": (12, 14, 24),
    "cac": (92, 176, 128), "cac2": (48, 112, 84), "rack": (60, 70, 108), "rack2": (34, 41, 68), "red": (255, 100, 90),
}

BODY = """
..............GGGGGGGGG...
.............GGGGGGGGGGG..
.............GGWKGGGGGGG..
.............GGKKGGGGGGG..
.............GGGGGGGGGGG..
.............GGGGGGGGGGG..
.............GGGGGGKKKK...
.............GGGGGGGGG....
D...........GGGGGB........
D..........GGGGGGB........
DG.......GGGGGGGBB........
DGG....GGGGGGGGGBBGG......
DGGG.GGGGGGGGGGBBB.G......
DGGGGGGGGGGGGGGBBB........
.DGGGGGGGGGGGGGBBB........
..DGGGGGGGGGGGGBB.........
...DGGGGGGGGGGGBB.........
....DDGGGGGGGGGB..........
......DGGGGGGGG...........
.......DGGGGGD............
""".split()
LEGS = {
    "stand": """
.......GGG.DDD............
.......GG...DD............
.......GG...DD............
.......G.....D............
.......GG....DD...........
""".split(),
    "a": """
.......GGG.DDD............
.......GG...DD............
........GG..DD............
............D.............
............DD............
""".split(),
    "b": """
.......GGG.DDD............
.......GG...DDD...........
.......GG.................
.......G..................
.......GG.................
""".split(),
}
SPINES = [(12, 1), (12, 4), (11, 7), (9, 9), (6, 10), (4, 11)]
CACTUS = """
....CC....
....Cc....
C...Cc..C.
Cc..Cc..Cc
Cc..Cc..Cc
Cc..CcCCCc
CCCCCcccc.
.ccCCc....
....Cc....
....Cc....
....Cc....
....Cc....
....Cc....
....Cc....
""".split()
SMALL = """
...CC...
C..Cc...
Cc.Cc..C
CCCCc.Cc
.ccCcCCc
...Cccc.
...Cc...
...Cc...
...Cc...
""".split()
FONT = {
    "0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001111001111",
    "4": "101101111001001", "5": "111100111001111", "6": "111100111101111", "7": "111001001001001",
    "8": "111101111101111", "9": "111101111001111", "H": "101101111101101", "I": "111010010010111",
}


def put(im, x, y, color):
    if 0 <= x < W and 0 <= y < H:
        im.putpixel((x, y), C[color] if isinstance(color, str) else color)


def sprite(im, rows, x, y, remap=None):
    cells = set()
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch != ".":
                put(im, x + i, y + j, (remap or {}).get(ch, ch))
                cells.add((x + i, y + j))
    return cells


def text(im, s, x, y, color):
    for ch in s:
        if ch in FONT:
            for k, bit in enumerate(FONT[ch]):
                if bit == "1":
                    put(im, x + k % 3, y + k // 3, color)
        x += 4


BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def backdrop():
    im = Image.new("RGB", (W, H))
    ramp = ["sky0", "sky1", "sky2", "sky3"]
    for y in range(H):
        t = (y / GROUND) ** 1.5 * 2.7
        for x in range(W):
            k = min(3, int(t + (BAYER[y % 4][x % 4] + 0.5) / 16))
            put(im, x, y, ramp[k])
    mx, my, r = MOON
    for y in range(-r, r + 1):
        for x in range(-r, r + 1):
            if x * x + y * y <= r * r + 4:
                shade = (x - 4) ** 2 + (y - 4) ** 2 < 9 or (x + 5) ** 2 + (y + 3) ** 2 < 6 or x + y > 9
                put(im, mx + x, my + y, "moon2" if shade else "moon")
    return im


rnd = random.Random(8)
STARS = [(rnd.randrange(6, W - 6), rnd.randrange(5, 38), rnd.randrange(FRAMES), rnd.random() > 0.86) for _ in range(44)]
# keep stars clear of the moon and the score
STARS = [s for s in STARS if (s[0] - MOON[0]) ** 2 + (s[1] - MOON[1]) ** 2 > 260 and not (s[0] > W - 80 and s[1] < 16)]
PEBBLES = [(rnd.randrange(LAP), rnd.randrange(GROUND + 3, H - 3), rnd.choice([1, 2, 2, 4])) for _ in range(70)]
BUMPS = [rnd.randrange(LAP) for _ in range(12)]
DINO_X = 34
OBSTACLES = [(150, "cactus"), (310, "rack"), (470, "small")]  # lap positions
AIR = 26


def hill(x, seed):
    p = 160  # hills move 1 px a frame, so 160 px brings them back to the start
    a = 2 * math.pi * x / p
    return 7 + 4 * math.sin(a + seed) + 2.5 * math.sin(2 * a + seed * 2) + 1.5 * math.sin(3 * a + seed)


def draw_obstacle(im, kind, x, f):
    if kind == "rack":
        cells = set()
        for j in range(16):
            for i in range(13):
                edge = i in (0, 12) or j in (0, 15) or j % 5 == 0
                put(im, x + i, GROUND - 15 + j, "rack" if edge else "rack2")
                cells.add((x + i, GROUND - 15 + j))
        for u in range(3):
            yy = GROUND - 15 + u * 5 + 2
            on = (f // 5 + u * 3) % 4
            put(im, x + 2, yy, "G" if on else "D")
            put(im, x + 4, yy, "amber" if on % 2 else "amber2")
            for i in range(6, 11):
                put(im, x + i, yy, "rack")
        if f // 8 % 2:
            put(im, x + 2, GROUND - 3, "red")
        return cells
    rows = CACTUS if kind == "cactus" else SMALL
    return sprite(im, rows, x, GROUND - len(rows) + 1, {"C": "cac", "c": "cac2"})


def jump_height(f):
    for pos, kind in OBSTACLES:
        width = {"cactus": 10, "rack": 13, "small": 8}[kind]
        # centre of the jump = the frame where the obstacle sits under the body
        mid = (pos + width / 2 - (DINO_X + 11)) / SPEED
        d = (f - mid + FRAMES / 2) % FRAMES - FRAMES / 2
        if abs(d) < AIR / 2:
            return round(29 * (1 - (d / (AIR / 2)) ** 2)), d
    return 0, None


BASE = backdrop()


def frame(f):
    im = BASE.copy()
    for x, y, ph, big in STARS:
        tw = (f + ph) % 80
        if tw > 12:
            put(im, x, y, "amber" if big else ("star" if tw > 40 else "dim"))
            if big and 40 < tw < 64:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    put(im, x + dx, y + dy, "amber2")
    for x in range(W):
        for y in range(GROUND - int(hill(x + f, 1.0)) - 3, GROUND):
            put(im, x, y, "hill")
        for y in range(GROUND - int(hill(x + f, 3.4) * 0.6), GROUND):
            put(im, x, y, "hill2")
    for y in range(GROUND, H):
        for x in range(W):
            put(im, x, y, "sky0")
    shift = f * SPEED
    for x in range(W):
        lap = (x + shift) % LAP
        bump = any(0 <= lap - b < 5 for b in BUMPS)
        put(im, x, GROUND + (0 if not bump else -1), "line")
    for px, py, ln in PEBBLES:
        x = (px - shift) % LAP
        for i in range(ln):
            put(im, x + i, py, "dirt")

    solid = set()
    for pos, kind in OBSTACLES:
        x = (pos - shift + 40) % LAP - 40
        solid |= draw_obstacle(im, kind, x, f)

    up, d = jump_height(f)
    pose = "stand" if up else ("a" if f // 4 % 2 else "b")
    rows = BODY + LEGS[pose]
    top = GROUND - len(rows) + 1 - up - (0 if up else (f // 4 % 2))
    for sx, sy in SPINES:
        put(im, DINO_X + sx, top + sy, "amber")
        put(im, DINO_X + sx - 1, top + sy, "amber2")
    remap = {"W": "G", "K": "D"} if f % 80 in (30, 31, 32) else None
    body = sprite(im, rows, DINO_X, top, remap)
    assert not body & solid, f"dino hits an obstacle on frame {f}"
    if not up and f % 8 < 5:  # dust
        for i in range(3):
            put(im, DINO_X + 3 - i * 3 - f % 8, GROUND - 1 - (i + f) % 2, "dirt")
    if d is not None and d > AIR / 2 - 2:
        for i in (-3, 0, 14, 18):
            put(im, DINO_X + i, GROUND - 2, "line")

    text(im, "HI 00404", W - 74, 8, "dim")
    text(im, f"{f:05d}", W - 38 + 8, 8, "star")
    return im


CORNER = [6, 4, 3, 2, 1, 1]  # stepped pixel corners


def finish(im, pal):
    big = im.quantize(palette=pal, dither=Image.Dither.NONE)
    px = big.load()
    for y, cut in enumerate(CORNER):
        for x in range(cut):
            for a, b in ((x, y), (W - 1 - x, y), (x, H - 1 - y), (W - 1 - x, H - 1 - y)):
                px[a, b] = 255
    return big.resize((W * SCALE, H * SCALE), Image.Resampling.NEAREST)


colors = list(dict.fromkeys(C.values()))
pal = Image.new("P", (1, 1))
pal.putpalette([v for c in colors for v in c] + list(colors[0]) * (256 - len(colors)))

frames = [finish(frame(f), pal) for f in range(FRAMES)]
frames[0].save(OUT / "dino.gif", save_all=True, append_images=frames[1:], duration=DELAY, loop=0,
               transparency=255, disposal=1, optimize=False)
frames[24].save(OUT / "dino-still.png", transparency=255, optimize=True)
print("dino.gif", (OUT / "dino.gif").stat().st_size // 1024, "KB")
