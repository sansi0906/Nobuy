/**
 * tools/seed_demo.js —— 往开发者工具的模拟器里写一批演示数据
 * 目的：看首页「到点清单（打开即见）」「心动节奏」「我的成就」在真实数据下的样子。
 * 用法：node tools/seed_demo.js   （前置：开发者工具已打开本项目，服务端口 9420 可用）
 * 注意：会整体覆盖当前清单（先备份到 tools/_wishlist_backup.json）；跑 e2e 也会被清掉。
 */
const automator = require('miniprogram-automator');
const fs = require('fs');
const path = require('path');
const { buildDemoList, DEMO_CATEGORIES } = require('./demo_data');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = buildDemoList(Date.now());

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' });

  const before = (await mp.callWxMethod('getStorageSync', 'wishList')) || [];
  fs.writeFileSync(path.join(__dirname, '_wishlist_backup.json'),
    JSON.stringify(before, null, 2), 'utf8');
  console.log('已备份原清单：' + before.length + ' 条');

  await mp.callWxMethod('setStorageSync', 'wishList', list);
  await mp.callWxMethod('setStorageSync', 'categories', DEMO_CATEGORIES);
  await mp.callWxMethod('setStorageSync', 'onboardDone', 1);          // 跳过首次引导层
  await mp.callWxMethod('removeStorageSync', 'expiredNoticeDate');    // 让到期弹窗今天也能弹
  await mp.callWxMethod('setStorageSync', 'userProfile', {
    avatar: '', nickname: '小满', gender: '', defaultDuration: 1
  });

  await mp.reLaunch('/pages/index/index');
  await sleep(1500);

  console.log('已写入 ' + list.length + ' 条演示数据');

  // 到点提示与「到期弹窗」同时出现时，同步 showModal 会挡住自动化，这里只做容错读取
  try {
    const read = async () => {
      const page = await mp.currentPage();
      const dueTitle = await page.$('.due-title');
      const dueHint = await page.$('.due-hint');
      return (dueTitle ? (await dueTitle.text()).trim() : '未渲染') +
        (dueHint ? ' · ' + (await dueHint.text()).trim() : '');
    };
    const text = await Promise.race([read(), sleep(4000).then(() => '(读取超时，弹窗可能已弹出)')]);
    console.log('到点提示：' + text);
  } catch (e) {
    console.log('到点提示读取跳过：' + e.message);
  }

  try { await mp.disconnect(); } catch (e) { /* 已断开就忽略 */ }
  process.exit(0);
})().catch((e) => {
  console.error('失败：' + e.message);
  process.exit(1);
});
