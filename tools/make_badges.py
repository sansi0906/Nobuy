# -*- coding: utf-8 -*-
"""下载 18 张成就插画 → 裁白边/等比缩放 → 透明底 192px → 压到 ≤4KB。"""
import io, os, urllib.request
from PIL import Image

ROOT = r"E:\itsme\NoBuy"
OUT = os.path.join(ROOT, "images", "badges")
RAW = os.path.join(ROOT, "tools", "_badge_raw")
os.makedirs(OUT, exist_ok=True)
os.makedirs(RAW, exist_ok=True)

SRC = {
    "skip_1": "https://aka.doubaocdn.com/s/9fMlEwprIG",
    "skip_10": "https://aka.doubaocdn.com/s/wLOEV4IusH",
    "skip_20": "https://aka.doubaocdn.com/s/k8PspfZLcO",
    "skip_30": "https://aka.doubaocdn.com/s/wVsMtsiiHO",
    "skip_50": "https://aka.doubaocdn.com/s/nJDV9DIJZK",
    "skip_100": "https://aka.doubaocdn.com/s/6AWjduYQhl",
    "skip_200": "https://aka.doubaocdn.com/s/uD6yVNRlU6",
    "save_100": "https://aka.doubaocdn.com/s/WPMwFUDU5b",
    "save_300": "https://aka.doubaocdn.com/s/T0uLM81cv8",
    "save_500": "https://aka.doubaocdn.com/s/QvLhyFTI13",
    "save_1000": "https://aka.doubaocdn.com/s/cfgTGPhbMU",
    "save_2000": "https://aka.doubaocdn.com/s/RHhc6YFLhu",
    "streak_7": "https://aka.doubaocdn.com/s/FAUAEDJ3Up",
    "streak_14": "https://aka.doubaocdn.com/s/2yNA4eE8Uh",
    "streak_21": "https://aka.doubaocdn.com/s/YwEkktnIYd",
    "streak_28": "https://aka.doubaocdn.com/s/8F3peWOdmb",
    "streak_60": "https://aka.doubaocdn.com/s/J0kpdwRXno",
    "streak_90": "https://aka.doubaocdn.com/s/yz58KY4Lri",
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
    for colors in (48, 32, 24, 16, 12):
        q = canvas.quantize(colors=colors, method=Image.FASTOCTREE)
        q.save(out, "PNG", optimize=True)
        if os.path.getsize(out) <= 4096:
            break
    print(key, os.path.getsize(out), "colors", colors)

total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
print("badges total bytes", total, "KB", round(total / 1024.0, 1))
