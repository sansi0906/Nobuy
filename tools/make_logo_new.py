# 把用户给的新 logo（其实是 WebP，扩展名写成 png）转成小程序要用的各档 PNG
from PIL import Image
import os

root = r'E:\itsme\NoBuy'
# 用户 2026-12-04 给的新 logo 原图（CDN 下下来实际是 WebP，只是当时扩展名写成 png）
src = os.path.join(root, 'docs', 'brand', 'logo-原图-2048.webp')

im = Image.open(src)
print('原图', im.size, im.mode, im.format)
if im.mode != 'RGB':
    im = im.convert('RGB')

# 整幅原样缩放，不裁不圆角不留透明边
targets = [
    (1024, os.path.join(root, 'docs', 'brand', 'logo-原图-1024.png')),
    (512,  os.path.join(root, 'docs', 'brand', 'logo-原图-512.png')),
    (256,  os.path.join(root, 'images', 'logo.png')),
    (144,  os.path.join(root, 'docs', 'brand', 'logo-原图-144-可传后台.png')),
]

for size, path in targets:
    out = im.resize((size, size), Image.LANCZOS)
    out.save(path, 'PNG', optimize=True)
    print('写出', path, size, str(round(os.path.getsize(path) / 1024)) + 'KB')
