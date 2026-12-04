/**
 * tools/shot_rest.js —— 补齐其余四页：新增 / 详情 / 决定 / 成就
 * 用法：node tools/shot_rest.js [输出目录]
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

async function shot(mp, url, file, wait) {
  await mp.reLaunch(url);
  await new Promise((r) => setTimeout(r, wait || 2000));
  const p = path.join(OUT, file);
  await mp.screenshot({ path: p });
  console.log('截图：' + p);
}

(async () => {
  if (!await portOpen()) throw new Error('9420 没在监听，先启动开发者工具自动化');
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:' + PORT });
  const now = Date.now();
  await mp.callWxMethod('setStorageSync', 'wishList', [
    { id: 'p1', name: '羊绒围巾', price: 599, qty: 1, remark: '路过橱窗看到的，颜色很衬肤色',
      category: '服饰', state: 'cooling', createTime: now - 5 * DAY, endTime: now - 3 * DAY },
    { id: 'p2', name: '精华水 150ml', price: 780, qty: 1, remark: '', category: '美妆',
      state: 'cooling', createTime: now - 2 * DAY, endTime: now + DAY },
    { id: 'p3', name: '香薰蜡烛', price: 260, qty: 1, remark: '', category: '家居',
      state: 'cooling', createTime: now - 1 * DAY, endTime: now + 2 * DAY },
    { id: 'p4', name: '帆布包', price: 129, qty: 1, remark: '', category: '服饰',
      state: 'bought', createTime: now - 9 * DAY, endTime: now - 7 * DAY },
    { id: 'p5', name: '陶瓷马克杯', price: 89, qty: 1, remark: '', category: '家居',
      state: 'skipped', createTime: now - 12 * DAY, endTime: now - 10 * DAY }
  ]);
  await mp.callWxMethod('setStorageSync', 'onboardDone', true);
  await mp.callWxMethod('setStorageSync', 'profile', { nickname: '小满', avatar: '' });
  await mp.callWxMethod('removeStorageSync', 'deckLater');

  await shot(mp, '/pages/add/add', 'add.png');
  await shot(mp, '/pages/detail/detail?id=p1', 'detail.png');
  await shot(mp, '/pages/decide/decide?id=p2', 'decide.png');
  await shot(mp, '/pages/achievements/achievements', 'achievements.png');

  await mp.callWxMethod('removeStorageSync', 'wishList');
  await mp.callWxMethod('removeStorageSync', 'onboardDone');
  await mp.callWxMethod('removeStorageSync', 'demoSeeded');
  await mp.callWxMethod('removeStorageSync', 'profile');
  await mp.close();
})().catch((e) => { console.error('失败：' + e.message); process.exitCode = 1; });
