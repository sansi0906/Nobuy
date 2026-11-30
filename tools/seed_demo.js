/**
 * tools/seed_demo.js —— 往开发者工具里灌几条演示数据，方便肉眼验收首页卡片
 * 用法：先开 9420 端口，再 node tools/seed_demo.js
 * 会先把现有 wishList 备份到 tools/_wishlist_backup.json
 */
const automator = require('miniprogram-automator');
const fs = require('fs');
const path = require('path');

const DAY = 86400000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' });
  const before = (await mp.callWxMethod('getStorageSync', 'wishList')) || [];
  fs.writeFileSync(path.join(__dirname, '_wishlist_backup.json'),
    JSON.stringify(before, null, 2), 'utf8');
  console.log('已备份原 wishList 条数：' + before.length);

  const now = Date.now();
  const demo = [
    {
      id: 'demo_1', name: '降噪耳机', price: 899, qty: 1,
      category: '数码', remark: '看到同事戴，觉得地铁上能用上',
      state: 'cooling', createTime: now - 3 * DAY, endTime: now - 2 * 3600000
    },
    {
      id: 'demo_2', name: '露营椅', price: 329, qty: 2,
      category: '家居', remark: '周末想带娃去公园，家里其实有小板凳',
      state: 'cooling', createTime: now - DAY, endTime: now + 3 * DAY
    },
    {
      id: 'demo_3', name: '手机壳', price: 39, qty: 1,
      category: '其他', remark: '',
      state: 'cooling', createTime: now - 6 * 3600000, endTime: now + 10 * DAY
    },
    {
      id: 'demo_4', name: '第七个杯子', price: 68, qty: 1,
      category: '家居', remark: '柜子里已经有六个了',
      state: 'skipped', createTime: now - 5 * DAY, endTime: now - 3 * DAY, decidedAt: now - 3 * DAY
    },
    {
      id: 'demo_5', name: '加湿器', price: 259, qty: 1,
      category: '家居', remark: '',
      state: 'bought', createTime: now - 4 * DAY, endTime: now - 2 * DAY, decidedAt: now - 2 * DAY
    }
  ];

  await mp.callWxMethod('setStorageSync', 'wishList', demo);
  await mp.callWxMethod('setStorageSync', 'onboardDone', 1);
  await mp.callWxMethod('setStorageSync', 'userProfile', {
    avatar: '', nickname: '小满', gender: '', defaultDuration: 1
  });

  await mp.switchTab('/pages/index/index');
  await sleep(500);
  try { await mp.reload(); } catch (e) { /* reload 不支持就靠 onShow 刷新 */ }
  console.log('已写入 5 条演示数据，首页应能看到 3 条冷静中（1 条过期带「去决定」）');
  process.exit(0);
})().catch((e) => { console.error('失败：' + e.message); process.exit(1); });
