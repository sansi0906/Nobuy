"""底栏四个未选中图标：统一染成暖灰 #7A7365。

原来的 #596A74 是 v1 雾蓝灰时期的蓝灰，压在新纸底上偏冷；
更要紧的是深色模式下底栏改成 #1C1812 之后，蓝灰几乎看不见。
#7A7365 两边都过：纸底 #FDFBF6 上 4.55:1，深底 #1C1812 上 3.3:1（图形 3:1 门槛）。
选中态那四张是朱砂，本身两边都够，不动。
"""
from PIL import Image
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMAGES = os.path.join(ROOT, 'images')
TARGET = (0x7A, 0x73, 0x65)

FILES = ['tab_home.png', 'tab_analysis.png', 'tab_trash.png', 'tab_mine.png']

for name in FILES:
    path = os.path.join(IMAGES, name)
    img = Image.open(path).convert('RGBA')
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            px[x, y] = (TARGET[0], TARGET[1], TARGET[2], a)
    img.save(path, 'PNG')
    print(name, img.size, 'ok')
