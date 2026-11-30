# -*- coding: utf-8 -*-
"""统一重做这对悬浮按钮：同底色、同质感、同尺寸；加号笔画减细、颜色变浅，和向上箭头是一套。"""
import os
from PIL import Image, ImageDraw

S = 4
N = 96 * S
CLEAR = (0, 0, 0, 0)
GLYPH = (192, 126, 50, 255)
RING = (246, 228, 180, 255)


def base():
    im = Image.new("RGBA", (N, N), CLEAR)
    grad = Image.new("RGBA", (N, N), CLEAR)
    gd = ImageDraw.Draw(grad)
    for y in range(N):
        t = y / N
        gd.line([(0, y), (N, y)],
                fill=(int(253 - 12 * t), int(238 - 32 * t), int(198 - 78 * t), 255))
    mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(mask).ellipse([2 * S, 2 * S, 94 * S, 94 * S], fill=255)
    im.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(im)
    d.ellipse([2 * S, 2 * S, 94 * S, 94 * S], outline=RING, width=int(2.4 * S))
    hl = Image.new("RGBA", (N, N), CLEAR)
    ImageDraw.Draw(hl).ellipse([10 * S, 8 * S, 58 * S, 56 * S], fill=(255, 255, 255, 66))
    return Image.alpha_composite(im, hl)


def rr(d, box, r, color):
    d.rounded_rectangle([int(v * S) for v in box], radius=int(r * S), fill=color)


# 加号：笔画 5.5，圆头，整体比原来细一档，颜色也浅
plus = base()
d = ImageDraw.Draw(plus)
rr(d, (26, 45.3, 70, 50.7), 2.7, GLYPH)
rr(d, (45.3, 26, 50.7, 70), 2.7, GLYPH)
plus.resize((96, 96), Image.LANCZOS).save(r"E:\itsme\NoBuy\images\icon_plus.png", optimize=True)

# 向上箭头：笔画 2.8，收一点头，避免过细
top = base()
d = ImageDraw.Draw(top)
pts = [(48, 30), (35.5, 42.5), (43.2, 42.5), (43.2, 64), (52.8, 64), (52.8, 42.5), (60.5, 42.5), (48, 30)]
d.line([(x * S, y * S) for x, y in pts], fill=GLYPH, width=int(2.8 * S), joint="curve")
top.resize((96, 96), Image.LANCZOS).save(r"E:\itsme\NoBuy\images\icon_top_gold.png", optimize=True)

for f in ("icon_plus.png", "icon_top_gold.png"):
    p = r"E:\itsme\NoBuy\images" + "\\" + f
    print(f, os.path.getsize(p))
