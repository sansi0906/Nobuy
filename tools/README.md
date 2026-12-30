# tools 索引

开发期用的脚本，都不进小程序包（`app.json` 的 `packOptions.ignore` 已排除）。

## 发版前必跑

| 脚本 | 查什么 | 什么时候跑 |
| --- | --- | --- |
| `node tools/test_storage.js` | 数据层单测，当前 **255 条** | 动了 `utils/` 就跑 |
| `node tools/e2e.js --fresh` | 界面自动回归，当前 **127 条**，约 13 分钟 | 发版前、动了交互或改被断言锁着的文案 |
| `node tools/check_wxml.js` | WXML 标签闭合 | 改了 wxml |
| `node tools/xref.js` | CSS 令牌定义/引用、写死但无样式的 class | 改了 wxss |
| `node tools/contrast.js` | 浅/深两套 23 组对比度 | 改了配色 |
| `node tools/navtitle.js` | 25 个页面导航栏标题的一致性 | 增删页面、改标题 |
| `node tools/coverage.js` | `storage.js` 导出是否有单测点过名 | 新增导出函数 |

后五项都是几秒钟的静态检查，一起跑完再跑 e2e。

## 看效果用

| 脚本 | 干什么 |
| --- | --- |
| `node tools/shot_all.js [输出目录]` | 截首页 / 心迹 / 关于 / 我的 / 资料 / 拾遗 / 引导 |
| `node tools/shot_rest.js [输出目录]` | 补截新增 / 详情 / 决定 / 成就 |
| `node tools/seed_demo.js` | 往模拟器写一批演示数据，看真实数据下的样子。**会整体覆盖清单**（先备份到 `tools/_wishlist_backup.json`），跑 e2e 也会被清掉 |
| `node tools/shot_clear.js` | 檐下「清空数据」展开后的就地确认面板，输出 `docs/shots/v26-clear-panel.png` |
| `tools/demo_data.js` | 上面那个脚本的数据源，不单独跑 |

截图脚本都走 9420 端口，前置是开发者工具已开本项目。**脚本结束必须 `disconnect()`**，否则残留会话会堵住页面通道，下一轮自动化全超时（表现为模拟器弹「长时间没有响应」，不是死循环）。

## 一次性、留着查做法

| 文件 | 说明 |
| --- | --- |
| `draw_tab_icons.py` | 按同一套网格重画底栏四枚图标（81×81，浅/深共用）。图标已定稿，平时不用跑 |
| `preview_tab_icons.py` | 输出三档尺寸 + 两条仿真底栏的预览图到 `docs/shots/v17-tab-icons.png` |
| `TEST_CASES.md` | 用例总表。口径停留在 2026-11-11 的 129 项，现行断言数以 README 和上面两张表为准 |

## 跑 e2e 的规矩

1. 让脚本自己拉窗口（`--fresh`），不要复用手动开的会话——`mockWxMethod` 在复用会话里不生效，弹窗类断言会成片假红。
2. 跑之前先探针：`connect → currentPage → evaluate(1+1) → disconnect`，通道活着再压全量，不然白等十几分钟。
3. 跑的时候不要改源码，热重载会打断正在跑的用例。
