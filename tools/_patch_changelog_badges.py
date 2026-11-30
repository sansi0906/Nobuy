# -*- coding: utf-8 -*-
import io
p = r"E:\itsme\NoBuy\CHANGELOG.md"
s = io.open(p, encoding="utf-8").read()
old = "- 18 枚手绘成就插画（内容清单已定稿，画法待定），成就页暂用原印章静态图。"
new = ("- 18 枚手绘成就插画已完成并接入：按真实阈值分三组（忍住 1/10/20/30/50/100/200 共 7 张、省下 100/300/500/1000/2000 共 5 张、连续 7/14/21/28/60/90 共 6 张）。风格统一为深墨色粗线手绘、造型稚拙、每张只留一处橙色点缀，不用金环/金币。\n"
       "- 资产生成流程 `tools/make_badges.py`：原图 1536px → 按 alpha 裁边 → 等比缩进 192×192 透明画布（留 8px 白）→ 量化到 48 色压体积，18 张合计 47.3KB、单张 ≤4.0KB。\n"
       "- 落盘在 `images/badges/{id}.png`，`utils/storage.js` 为每条成就输出 `badge` 字段，成就页直接绑定；未点亮用 40% 透明压灰，不再需要第二套灰色印章图，旧的 `seal_on.png` / `seal_off.png` 已删除。")
assert old in s
s = s.replace(old, new, 1)
io.open(p, "w", encoding="utf-8").write(s)
print("changelog badges ok")
