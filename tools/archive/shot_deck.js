/**
 * tools/shot_deck.js —— 截首页浮卡（人工过目用，不属于回归）
 * 用法：node tools/shot_deck.js [输出路径]
 * 只往模拟器里塞一条过期记录、截一张图，然后清掉，不动真实数据。
 */
const automator = require('miniprogram-automator');
const net = require('net');

const PORT = 9420;
const OUT = process.argv[2] || 'C:\\Users\\zhczz\\AppData\\Local\\Temp\\deck_shot.png';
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
    { id: 'shot_expired', name: '机械键盘', price: 1288, qty: 1, remark: '', category: '数码',
      state: 'cooling', createTime: now - 5 * DAY, endTime: now - 3 * DAY },
    { id: 'shot_cooling', name: '哑铃 20kg', price: 399, qty: 2, remark: '', category: '健身',
      state: 'cooling', createTime: now - DAY, endTime: now + 2 * DAY },
    { id: 'shot_bought', name: '咖啡豆', price: 88, qty: 1, remark: '', category: '食品',
      state: 'bought', createTime: now - 9 * DAY, endTime: now - 7 * DAY }
  ]);
  await mp.callWxMethod('setStorageSync', 'onboardDone', true);
  await mp.callWxMethod('removeStorageSync', 'deckLater');
  await mp.reLaunch('/pages/index/index');
  await new Promise((r) => setTimeout(r, 2500));
  await mp.screenshot({ path: OUT });
  console.log('截图：' + OUT);

  await mp.callWxMethod('removeStorageSync', 'wishList');
  await mp.callWxMethod('removeStorageSync', 'onboardDone');
  await mp.callWxMethod('removeStorageSync', 'demoSeeded');
  await mp.close();
})().catch((e) => { console.error('失败：' + e.message); process.exitCode = 1; });
