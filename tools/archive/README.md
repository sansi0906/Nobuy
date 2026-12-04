# tools/archive

一次性脚本，留着是为了能倒查「某张图/某个数值当年怎么算出来的」。**不再维护，路径可能已随素材迁移失效。**

| 文件 | 当年干什么用的 |
| --- | --- |
| `make_logo*.ps1` / `make_square_icon.ps1` / `tint_logo.ps1` | 更早几代 logo 的出图与调色（灰圈、冷墨、暖墨、暖纸方形、圆角方图）。当前 logo 走 `tools/make_logo_new.py` |
| `logo_which.ps1` / `logo_tone_compare.ps1` / `brand_compare.ps1` / `scan_logo.ps1` | 多方案比选与留白扫描，产出在 `docs/shots/archive/` |
| `draw_tabs.ps1` / `draw_side_icons.ps1` | 早期底栏图标与右下角按钮图标的绘制 |
| `shot_deck.js` / `shot_paper.js` / `shot_unset.js` | 浮卡、纸感方案、未设置头像态的单点截图（现用 `shot_all.js` + `shot_rest.js`） |
| `seed_points.js` | 早期攒点数机制的演示数据（该机制已废弃） |
| `ide_trace.ps1` / `disk_report.ps1` / `recycle_clean.ps1` | 开发者工具进程与磁盘占用排查，配合 `docs/工程笔记/回收站与磁盘占用排查.md` |

还留在 `tools/` 根下的都是**当前有效**的检查、单测、e2e、截图与出图脚本。
