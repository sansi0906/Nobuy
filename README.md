# 念起且缓 · 微信小程序

个人主体小程序，AppID `wx79eadc4dc7608b06`。**纯本地存储**：没有后端、没有登录、没有支付、没有广告、没有诱导分享。

买之前先记一笔，给心动一段冷静期；到点再问一句「真要它吗」，然后由你自己落下「留待来日」或「遂了心意」。

## 目录

```
app.js / app.json / app.wxss     全局入口、tabBar、token 与通用样式
pages/                           10 个页面（临案 / 素念 / 拾遗 / 檐下 + 新增 / 详情 / 决定 / 成就 / 资料 / 关于）
utils/                           storage.js（数据与统计）、theme.js（主题）、card.js（成果卡）、version.js（版本号唯一来源）
images/                          图标与 logo（logo.png 由 docs/brand 的原图生成）
tools/                           本地检查、单测、e2e、截图、出图脚本
docs/                            评审、验收、工程笔记、品牌素材、截图（详见 docs/README.md）
CHANGELOG.md                     逐节改动记录，一节一件事
```

## 本地跑起来

微信开发者工具打开本目录即可。命令行自动化需要先开「设置 → 安全设置 → 服务端口」。

```powershell
node tools/check_wxml.js      # WXML 标签闭合
node tools/xref.js            # 页面/组件引用与事件绑定交叉检查
node tools/contrast.js        # 对比度门槛（23 组配对）
node tools/navtitle.js        # tabBar 文案与各页导航标题一字不差
node tools/test_storage.js    # 数据层单测（255 条）
node tools/e2e.js             # 界面级全流程（126 条，跑完不关开发者工具）
```

端口没起来时先 `cli.bat auto --project . --auto-port 9420`；e2e 跑完想复用窗口就别加 `--quit`。

## 版本与发版

- 版本号只有一处：`utils/version.js`。
- 上传：开发者工具「上传」，备注写版本意图（如「国风版本」）。
- 提交审核 / 发布只能在 mp.weixin.qq.com「版本管理」里做，要扫码。

## 两条不写在代码里的约定

1. **名字雅、度量白、提示说人话**：导航与状态用国风词（临案 / 素念 / 拾遗 / 檐下，静置 → 待决 → 留待来日 → 遂了心意）；带数字的度量词保持白话（「冷静期已过 N 天」「累计省下」）；提示语一律说人话——「没买 · 300 块还在兜里」，不写「又忍住一件 · 省下 ¥300」，也不夸人。
2. **待办只记在一处**：`docs/待办清单.md`。CHANGELOG 只写已发生的改动，评审文档只留已拍板的决议。

