# -*- coding: utf-8 -*-
import io, os
ROOT = r"E:\itsme\NoBuy"

# storage.js：给每条成就带上插画路径
p = os.path.join(ROOT, "utils", "storage.js")
s = io.open(p, encoding="utf-8").read()
old = """      return {
        id: group.key + '_' + target,
        name: group.name + ' ' + target + ' ' + group.unit,"""
new = """      const aid = group.key + '_' + target;
      return {
        id: aid,
        badge: '/images/badges/' + aid + '.png',
        name: group.name + ' ' + target + ' ' + group.unit,"""
assert old in s
s = s.replace(old, new, 1)
io.open(p, "w", encoding="utf-8").write(s)
print("storage.js badge path ok")

# achievements.wxml：用真实插画
p = os.path.join(ROOT, "pages", "achievements", "achievements.wxml")
s = io.open(p, encoding="utf-8").read()
old = """        <!-- 插画位：18 枚手绘补齐后把这行 src 换成 badge 图（id 即 b.id） -->
        <image class="seal-img" src="{{b.unlocked ? '/images/seal_on.png' : '/images/seal_off.png'}}" mode="aspectFit"></image>"""
new = """        <image class="seal-img" src="{{b.badge}}" mode="aspectFit"></image>"""
assert old in s
s = s.replace(old, new, 1)
io.open(p, "w", encoding="utf-8").write(s)
print("achievements.wxml src ok")

# 旧的印章静态图不再被引用，删掉省体积
for name in ("seal_on.png", "seal_off.png"):
    fp = os.path.join(ROOT, "images", name)
    if os.path.exists(fp):
        os.remove(fp)
        print("removed", name)
