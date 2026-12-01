# -*- coding: utf-8 -*-
"""新增 9 张成就插画 → 去白底/裁边/等比缩放 → 透明底 192px → 压到 ≤4KB。
沿用 make_badges.py 的规格（192×192、留 8px、量化到 48 色以内）。
"""
import os
import urllib.request

from PIL import Image

ROOT = r"E:\itsme\NoBuy"
OUT = os.path.join(ROOT, "images", "badges")
RAW = os.path.join(ROOT, "tools", "_badge_raw")
os.makedirs(OUT, exist_ok=True)
os.makedirs(RAW, exist_ok=True)

SRC = {
    "skip_500": "https://aka.doubaocdn.com/s/xdP5PbDys8",
    "skip_1000": "https://aka.doubaocdn.com/s/VP8dyjUe5y",
    "save_5000": "https://aka.doubaocdn.com/s/wUBO9588TF",
    "save_8000": "https://aka.doubaocdn.com/s/UMS9XPqVc8",
    "save_10000": "https://aka.doubaocdn.com/s/bvS7vUsBKg",
    "save_15000": "https://aka.doubaocdn.com/s/nmFp7Ftm6D",
    "streak_120": "https://aka.doubaocdn.com/s/qt1kMOVJR9",
    "streak_365": "https://aka.doubaocdn.com/s/681B3Ryak5",
    "streak_730": "https://aka.doubaocdn.com/s/1l58kpLqVp",
}

SIZE = 192
PAD = 8

for key, url in SRC.items():
    raw = os.path.join(RAW, key + ".png")
    if not os.path.exists(raw):
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=60) as r, open(raw, "wb") as f:
            f.write(r.read())

    im = Image.open(raw).convert("RGBA")

    # 生成图有时带不透明白底：把接近纯白的像素清成透明，线稿本体不受影响
    px = im.load()
    w, h = im.size
    if im.getextrema()[3][0] > 200:  # alpha 几乎全不透明 → 认定是白底图
        for y in range(h):
            for x in range(w):
                r_, g_, b_, a_ = px[x, y]
                if r_ > 240 and g_ > 240 and b_ > 240:
                    px[x, y] = (r_, g_, b_, 0)

    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)

    inner = SIZE - PAD * 2
    w, h = im.size
    scale = inner / max(w, h)
    im = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(im, ((SIZE - im.size[0]) // 2, (SIZE - im.size[1]) // 2), im)

    out = os.path.join(OUT, key + ".png")
    colors = 48
    for colors in (48, 32, 24, 16, 12):
        q = canvas.quantize(colors=colors, method=Image.FASTOCTREE)
        q.save(out, "PNG", optimize=True)
        if os.path.getsize(out) <= 4096:
            break
    print(key, os.path.getsize(out), "colors", colors)

total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
print("badges", len(os.listdir(OUT)), "files, total", total, "bytes", round(total / 1024.0, 1), "KB")
