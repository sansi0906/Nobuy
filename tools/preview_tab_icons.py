# -*- coding: utf-8 -*-
"""底栏图标预览：81px 看形、24px 看缩小后是否还认得出、再给两条仿真底栏。

用法：python tools/preview_tab_icons.py
输出：docs/shots/v17-tab-icons.png
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMAGES = os.path.join(ROOT, 'images')
OUT = os.path.join(ROOT, 'docs', 'shots', 'v17-tab-icons.png')

NAMES = ['home', 'analysis', 'trash', 'mine']
LABELS = ['庭前', '素念', '拾遗', '吾庐']
LIGHT = (253, 251, 246, 255)
DARK = (22, 19, 15, 255)
GREY = (122, 115, 101, 255)
GREY_D = (189, 181, 167, 255)
ACCENT_L = (191, 83, 48, 255)
ACCENT_D = (222, 123, 79, 255)

W = 1040
LEFT = 46
GAP = 26
SPLIT = 56
FONT = 'C:/Windows/Fonts/msyh.ttc'


def load(name):
    return Image.open(os.path.join(IMAGES, name)).convert('RGBA')


def font(size):
    try:
        return ImageFont.truetype(FONT, size)
    except Exception:
        return ImageFont.load_default()


def strip(bg, size, height, color, on_color, labels=False):
    b = Image.new('RGBA', (W, height), bg)
    d = ImageDraw.Draw(b)
    icons = [load('tab_%s.png' % n) for n in NAMES] + [load('tab_%s_on.png' % n) for n in NAMES]
    x = LEFT
    for i, im in enumerate(icons):
        if i == 4:
            x += SPLIT
        im = im.resize((size, size), Image.LANCZOS)
        y = 18 if labels else (height - size) // 2
        b.paste(im, (x, y), im)
        if labels:
            f = font(23)
            txt = LABELS[i % 4]
            tw = d.textlength(txt, font=f)
            d.text((x + size / 2 - tw / 2, y + size + 8), txt,
                   font=f, fill=(on_color if i >= 4 else color))
        x += size + GAP
    return b


def bar_sim(bg, base_color, on_color, sel=1):
    b = Image.new('RGBA', (W, 150), bg)
    d = ImageDraw.Draw(b)
    item_w = W / 4
    for i in range(4):
        cx = item_w * i + item_w / 2
        name = 'tab_%s%s.png' % (NAMES[i], '_on' if i == sel else '')
        im = load(name).resize((48, 48), Image.LANCZOS)
        b.paste(im, (int(cx - 24), 26), im)
        f = font(20)
        tw = d.textlength(LABELS[i], font=f)
        d.text((cx - tw / 2, 86), LABELS[i], font=f,
               fill=(on_color if i == sel else base_color))
    return b


def main():
    rows = [
        strip(LIGHT, 81, 104, GREY, ACCENT_L),
        strip(DARK, 81, 104, GREY_D, ACCENT_D),
        strip(LIGHT, 24, 74, GREY, ACCENT_L, labels=True),
        strip(DARK, 24, 74, GREY_D, ACCENT_D, labels=True),
        bar_sim(LIGHT, (108, 103, 95, 255), ACCENT_L),
        bar_sim(DARK, GREY_D, ACCENT_D),
    ]
    total = sum(r.size[1] + 10 for r in rows) + 14
    img = Image.new('RGBA', (W, total), (255, 255, 255, 255))
    y = 14
    for r in rows:
        img.paste(r, (0, y))
        y += r.size[1] + 10
    img.convert('RGB').save(OUT)
    print('saved', OUT, img.size)


if __name__ == '__main__':
    main()
