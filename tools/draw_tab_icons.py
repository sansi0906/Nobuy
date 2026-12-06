# -*- coding: utf-8 -*-
"""重画底栏四枚图标（81×81，浅/深色共用一套）。

为什么重画：原来四张是从不同来源的图改色改出来的，线宽、端点、留白各按各的习惯，
排在一行就散。这里按同一套网格重画，只保证四件事：同一线宽、同一圆头、
同一视觉重量、彼此靠"比例"区分（门高、匣矮、屋宽、月圆）。

设计约定：
- 画布 81×81，形状落在中间约 40 的框里（20~60），四周留白一致
- 线宽 7px（底栏显示 24px 时约 2px，和旧图手感对齐），端点与拐角全圆头
- 未选中暖灰 #8A8274；选中朱砂 #CC5E3A，只加粗到 8px，不换形状
- 4 倍超采样再缩小，边缘不毛

四枚的语义：
- 庭前 → 一道门（门楣、两柱、门槛、一只门环）：东西还关在院里
- 素念 → 一枚月（两段弧收出月牙）：夜里才起念
- 拾遗 → 一只敞口匣（三边、匣沿、匣里搁着一点）：拾起来收着
- 吾庐 → 一顶屋檐（宽檐、两道短墙、地线）：回到自己屋里

用法：python tools/draw_tab_icons.py
输出：images/tab_{home,analysis,trash,mine}[_on].png（就地覆盖，改完可直接 git diff 看）
"""
import math
import os
from PIL import Image, ImageDraw

S = 4                            # 超采样倍数
BOX = 81                         # 最终边长
W = BOX * S
LINE = 7 * S                     # 未选中线宽
LINE_ON = 8 * S                  # 选中线宽
GREY = (138, 130, 116, 255)      # #8A8274
ACCENT = (204, 94, 58, 255)      # #CC5E3A

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'images')


def arc(cx, cy, r, start_deg, end_deg, steps=60):
    """圆弧采样，角度按屏幕坐标（y 向下），0° 指右、90° 指下，可正可负"""
    out = []
    for i in range(steps + 1):
        a = math.radians(start_deg + (end_deg - start_deg) * i / steps)
        out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out


def stroke(draw, pts, color, width):
    """折线描边 + 两端圆头；入参是 81 坐标系，内部放大到超采样尺寸"""
    pts = [(x * S, y * S) for (x, y) in pts]
    if len(pts) > 1:
        draw.line(pts, fill=color, width=int(round(width)), joint='curve')
    r = width / 2.0
    for p in (pts[0], pts[-1]):
        draw.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=color)


def dot(draw, cx, cy, r, color):
    draw.ellipse([(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S], fill=color)


def icon_home(d, w, c):
    """庭前：一道门。两柱出头、门楣略宽、下面一道门槛（整体重心压在画布中线）"""
    stroke(d, [(26, 19.5), (26, 61.5)], c, w)
    stroke(d, [(55, 19.5), (55, 61.5)], c, w)
    stroke(d, [(21.5, 26.5), (59.5, 26.5)], c, w)
    stroke(d, [(23.5, 61.5), (57.5, 61.5)], c, w)


def icon_analysis(d, w, c):
    """素念：一枚月。外弧绕左边一整圈，内弧收出月牙（弧心右移，月牙整体才对中）"""
    stroke(d, arc(45.5, 40.5, 19, -61.7, -298.3, 60), c, w)
    stroke(d, arc(57.5, 40.5, 17, 100.2, 259.8, 40), c, w)


def icon_trash(d, w, c):
    """拾遗：一只敞口匣。比门矮、比门宽，三边围住、上面留口，匣里搁一点"""
    stroke(d, [(24, 26.5), (24, 56), (57, 56), (57, 26.5)], c, w)
    stroke(d, [(20.5, 26), (61, 26)], c, w)
    dot(d, 40.5, 41, 3.2, c)


def icon_mine(d, w, c):
    """吾庐：一顶屋檐。檐比墙宽出两头，两道短墙落地"""
    stroke(d, [(17, 41), (40.5, 20), (64, 41)], c, w)
    stroke(d, [(28, 42.5), (28, 60)], c, w)
    stroke(d, [(53, 42.5), (53, 60)], c, w)
    stroke(d, [(28, 60), (53, 60)], c, w)


ICONS = {'home': icon_home, 'analysis': icon_analysis, 'trash': icon_trash, 'mine': icon_mine}


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, fn in ICONS.items():
        for suffix, width, color in (('', LINE, GREY), ('_on', LINE_ON, ACCENT)):
            img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
            fn(ImageDraw.Draw(img), width, color)
            img = img.resize((BOX, BOX), Image.LANCZOS)
            path = os.path.join(OUT, 'tab_%s%s.png' % (name, suffix))
            img.save(path)
            print('saved', path)


if __name__ == '__main__':
    build()

