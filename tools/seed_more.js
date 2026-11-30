/**
 * tools/seed_more.js —— 灌一批演示数据（冷静中 11 条 / 我没买 4 条 / 我买了 3 条）
 * 用法：先开 9420 端口，再 node tools/seed_more.js
 * 会先把现有 wishList 备份到 tools/_wishlist_backup2.json
 */
const automator = require('miniprogram-automator');
const fs = require('fs');
const path = require('path');

const DAY = 86400000;
const HOUR = 3600000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' });
  const before = (await mp.callWxMethod('getStorageSync', 'wishList')) || [];
  fs.writeFileSync(path.join(__dirname, '_wishlist_backup2.json'),
    JSON.stringify(before, null, 2), 'utf8');
  console.log('已备份原 wishList 条数：' + before.length);

  const now = Date.now();
  const cooling = [
    ['降噪耳机', 899, 1, '数码', '看到同事戴，觉得地铁上能用上', -2 * HOUR, 3 * DAY],
    ['第七个杯子', 68, 1, '服饰', '柜子里已经有六个了', 5 * HOUR, 5 * DAY],
    ['露营椅', 329, 2, '家居', '周末想带娃去公园，家里其实有小板凳', -DAY, 8 * DAY],
    ['手机壳', 39, 1, '其他', '', -6 * HOUR, 9 * DAY],
    ['加湿器', 259, 1, '家居', '', -2 * DAY, 12 * DAY],
    ['机械键盘', 1288, 1, '数码', '现在那把还能用，就是想换手感', -3 * DAY, 14 * DAY],
    ['投影仪', 3499, 1, '数码', '想着在家看电影，其实一个月开不了一次', -2 * HOUR, 15 * DAY],
    ['跑鞋', 799, 1, '服饰', '旧的那双鞋底还没磨平', -4 * DAY, 6 * DAY],
    ['香薰蜡烛', 129, 3, '家居', '同事说好闻，怕买回来闲置', -8 * HOUR, 4 * DAY],
    ['乐高·花园', 1099, 1, '其他', '上个月那盒还没拼完', -5 * DAY, 10 * DAY],
    ['保温杯', 189, 2, '家居', '办公桌上已经有两个', -DAY, 7 * DAY],
  ];
  const skipped = [
    ['第十件 T 恤', 99, 1, '服饰', '衣柜里同色的有三件', 9, 7],
    ['车载支架', 59, 1, '其他', '导航基本用语音', 12, 10],
    ['无线鼠标', 249, 1, '数码', '有线的用着不耽误', 15, 13],
    ['收纳箱', 79, 2, '家居', '买了会先堆在阳台', 20, 18],
  ];
  const bought = [
    ['加湿器滤芯', 45, 2, '家居', '耗材，确实该换', 10, 8],
    ['电饭煲', 599, 1, '家居', '旧的按键失灵了', 18, 15],
    ['瑜伽垫', 129, 1, '其他', '这次真的每周练', 25, 22],
  ];

  const list = [];
  cooling.forEach((it, i) => {
    const [name, price, qty, category, remark, endOffset, createdDaysAgo] = it;
    list.push({
      id: 'demo_c' + i, name, price, qty, category, remark,
      state: 'cooling',
      createTime: now - createdDaysAgo * DAY,
      endTime: now + endOffset
    });
  });
  skipped.forEach((it, i) => {
    const [name, price, qty, category, remark, createdAgo, decidedAgo] = it;
    list.push({
      id: 'demo_s' + i, name, price, qty, category, remark,
      state: 'skipped',
      createTime: now - createdAgo * DAY,
      endTime: now - decidedAgo * DAY,
      decidedAt: now - decidedAgo * DAY
    });
  });
  bought.forEach((it, i) => {
    const [name, price, qty, category, remark, createdAgo, decidedAgo] = it;
    list.push({
      id: 'demo_b' + i, name, price, qty, category, remark,
      state: 'bought',
      createTime: now - createdAgo * DAY,
      endTime: now - decidedAgo * DAY,
      decidedAt: now - decidedAgo * DAY
    });
  });

  await mp.callWxMethod('setStorageSync', 'wishList', list);
  await mp.callWxMethod('setStorageSync', 'onboardDone', 1);
  await mp.callWxMethod('setStorageSync', 'userProfile', {
    avatar: '', nickname: '小满', gender: '', defaultDuration: 1
  });

  await mp.switchTab('/pages/index/index');
  await sleep(500);
  try { await mp.reload(); } catch (e) { /* 靠 onShow 刷新 */ }
  console.log('已写入：冷静中 11 / 我没买 4 / 我买了 3，共 18 条');
  process.exit(0);
})().catch((e) => { console.error('失败：' + e.message); process.exit(1); });
