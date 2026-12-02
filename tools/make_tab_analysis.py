# -*- coding: utf-8 -*-
"""生成第 4 个 tabBar 图标：分析（柱状图）。
沿用 v124_assets 的规格：81x81 透明底、线宽 0.055、常态 #5D6B74、选中 #CC5E3A。
"""
import os
from PIL import Image, ImageDraw

ROOT = r"E:\itsme\NoBuy"
IMG = os.path.join(ROOT, "images")

NORMAL = (93, 107, 116, 255)   # #5D6B74
ACTIVE = (204, 94, 58, 255)    # #CC5E3A
SS = 4


def icon_analysis(color):
    """三根高低不同的柱子 + 一条基线，读作「柱状图 / 分析」"""
    big = 81 * SS
    im = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    s = float(big)
    w = int(s * 0.045)

    # 基线与三根柱子都用圆角矩形，粗细和已有三个图标一致
    d.rounded_rectangle((s * 0.40, s * 0.26, s * 0.50, s * 0.74), radius=s * 0.02,
                        outline=color, width=w)
    d.rounded_rectangle((s * 0.57, s * 0.40, s * 0.67, s * 0.74), radius=s * 0.02,
                        outline=color, width=w)
    d.rounded_rectangle((s * 0.23, s * 0.54, s * 0.33, s * 0.74), radius=s * 0.02,
                        outline=color, width=w)
    d.rounded_rectangle((s * 0.18, s * 0.74, s * 0.72, s * 0.78), radius=s * 0.02,
                        fill=color)
    return im.resize((81, 81), Image.LANCZOS)


def main():
    for suffix, color in (('', NORMAL), ('_on', ACTIVE)):
        im = icon_analysis(color)
        path = os.path.join(IMG, 'tab_analysis%s.png' % suffix)
        im.save(path, 'PNG', optimize=True)
        print('written', path, os.path.getsize(path))


if __name__ == '__main__':
    main()
