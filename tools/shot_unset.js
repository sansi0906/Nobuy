/**
 * tools/shot_unset.js —— 截「我的」页还没设置头像昵称的样子
 * 用法：node tools/shot_unset.js   （需开发者工具已 auto 在 9420）
 */
const automator = require('miniprogram-automator');
const path = require('path');

const OUT = process.argv[2] || 'C:\\Users\\zhczz\\AppData\\Local\\Temp\\paper';

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' });
  await mp.callWxMethod('setStorageSync', 'userProfile', { nickname: '', avatar: '', gender: '', defaultDuration: 1 });
  await mp.reLaunch('/pages/mine/mine');
  await new Promise((r) => setTimeout(r, 1800));
  const p = path.join(OUT, 'mine-unset.png');
  await mp.screenshot({ path: p });
  console.log('截图：' + p);
  await mp.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
