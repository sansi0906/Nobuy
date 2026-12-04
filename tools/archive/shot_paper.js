/**
 * tools/shot_paper.js —— 2.0.0 纸感版人工过目截图（不属于回归）
 * 用法：node tools/shot_paper.js [输出目录]
 * 塞 4 条演示数据，依次截首页 / 心迹 / 关于，然后清场。只在开发版用。
 */
const automator = require('miniprogram-automator');
const net = require('net');
const path = require('path');

const PORT = 9420;
const OUT = process.argv[2] || 'C:\\Users\\zhczz\\AppData\\Local\\Temp\\paper';
const DAY = 86400000;

function portOpen() {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port: PORT });
    const done = (v) => { try { s.destroy(); } catch (e) {} resolve(v); };
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
    setTimeout(() => done(false), 1200);
  });
}

(async () => {
  if (!await portOpen()) throw new Error('9420 没在监听，先启动开发者工具自动化');
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:' + PORT });
  const now = Date.now();
  await mp.callWxMethod('setStorageSync', 'wishList', [
    { id: 'p1', name: '羊绒围巾', price: 599, qty: 1, remark: '', category: '服饰',
      state: 'cooling', createTime: now - 5 * DAY, endTime: now - 3 * DAY },
    { id: 'p2', name: '精华水 150ml', price: 780, qty: 1, remark: '', category: '美妆',
      state: 'cooling', createTime: now - 2 * DAY, endTime: now + DAY },
    { id: 'p3', name: '香薰蜡烛', price: 260, qty: 1, remark: '', category: '家居',
      state: 'cooling', createTime: now - 1 * DAY, endTime: now + 2 * DAY },
    { id: 'p4', name: '帆布包', price: 129, qty: 1, remark: '', category: '服饰',
      state: 'bought', createTime: now - 9 * DAY, endTime: now - 7 * DAY }
  ]);
  await mp.callWxMethod('setStorageSync', 'onboardDone', true);
  await mp.callWxMethod('removeStorageSync', 'deckLater');

  const shots = [
    ['/pages/index/index', 'home.png'],
    ['/pages/analysis/analysis', 'analysis.png'],
    ['/pages/about/about', 'about.png']
  ];
  for (const [url, file] of shots) {
    await mp.reLaunch(url);
    await new Promise((r) => setTimeout(r, 2200));
    const p = path.join(OUT, file);
    await mp.screenshot({ path: p });
    console.log('截图：' + p);
  }

  await mp.callWxMethod('removeStorageSync', 'wishList');
  await mp.callWxMethod('removeStorageSync', 'onboardDone');
  await mp.callWxMethod('removeStorageSync', 'demoSeeded');
  await mp.close();
})().catch((e) => { console.error('失败：' + e.message); process.exitCode = 1; });
