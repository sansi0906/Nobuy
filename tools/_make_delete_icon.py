# -*- coding: utf-8 -*-
"""按用户给的垃圾桶图标重绘一枚 96px 透明底图标，颜色用项目的信号橙。"""
import os
from PIL import Image, ImageDraw

OUT = r"E:\itsme\NoBuy\images\icon_delete.png"
S = 4                     # 超采样倍数
N = 96 * S                # 画布
COL = (204, 94, 58, 255)  # #CC5E3A 信号橙
CLEAR = (0, 0, 0, 0)

im = Image.new("RGBA", (N, N), CLEAR)
d = ImageDraw.Draw(im)

def rr(box, r, color):
    d.rounded_rectangle([int(v * S) for v in box], radius=int(r * S), fill=color)

# 桶身：粗描边（外框实心 + 内框挖空）
rr((17, 29, 79, 90), 12, COL)
rr((23, 35, 73, 84), 7, CLEAR)

# 桶内三条竖杠：与参考图一致的等距圆头线
for x in (35, 46, 57):
    rr((x - 3, 42, x + 3, 78), 3, COL)

# 顶盖：一根横向粗条
rr((9, 20, 87, 31), 5, COL)

# 提手：半圆弧，压在顶盖上方
d.arc([int(37 * S), int(6 * S), int(59 * S), int(33 * S)], 180, 360, fill=COL, width=int(5 * S))
# 提手左右两脚补到顶盖，避免断点
rr((35, 20, 41, 24), 2, COL)
rr((55, 20, 61, 24), 2, COL)

im = im.resize((96, 96), Image.LANCZOS)
im.save(OUT, optimize=True)
print("saved", OUT, os.path.getsize(OUT), im.size)
