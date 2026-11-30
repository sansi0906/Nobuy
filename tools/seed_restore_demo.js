/**
 * tools/seed_restore_demo.js —— 补回最初那 18 条手工文案数据，并清掉一条名字叫 "123" 的测试脏数据
 * 用法：9420 端口开着时 node tools/seed_restore_demo.js
 */
const automator = require('miniprogram-automator');
const fs = require('fs');
const path = require('path');

const DAY = 86400000;
const HOUR = 3600000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DEMO_C = [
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
const DEMO_S = [
  ['第十件 T 恤', 99, 1, '服饰', '衣柜里同色的有三件', 9, 7],
  ['车载支架', 59, 1, '其他', '导航基本用语音', 12, 10],
  ['无线鼠标', 249, 1, '数码', '有线的用着不耽误', 15, 13],
  ['收纳箱', 79, 2, '家居', '买了会先堆在阳台', 20, 18],
];
const DEMO_B = [
  ['加湿器滤芯', 45, 2, '家居', '耗材，确实该换', 10, 8],
  ['电饭煲', 599, 1, '家居', '旧的按键失灵了', 18, 15],
  ['瑜伽垫', 129, 1, '其他', '这次真的每周练', 25, 22],
];

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' });
  const current = (await mp.callWxMethod('getStorageSync', 'wishList')) || [];
  fs.writeFileSync(path.join(__dirname, '_wishlist_backup4.json'),
    JSON.stringify(current, null, 2), 'utf8');

  const now = Date.now();
  const kept = current.filter((x) => x.name !== '123' && !String(x.id || '').startsWith('demo_'));
  const demo = [];

  DEMO_C.forEach((it, i) => {
    const [name, price, qty, category, remark, endOffset, createdDaysAgo] = it;
    demo.push({
      id: 'demo_c' + i, name, price, qty, category, remark, state: 'cooling',
      createTime: now - createdDaysAgo * DAY,
      endTime: now + endOffset
    });
  });
  DEMO_S.forEach((it, i) => {
    const [name, price, qty, category, remark, createdAgo, decidedAgo] = it;
    demo.push({
      id: 'demo_s' + i, name, price, qty, category, remark, state: 'skipped',
      createTime: now - createdAgo * DAY,
      endTime: now - decidedAgo * DAY,
      decidedAt: now - decidedAgo * DAY
    });
  });
  DEMO_B.forEach((it, i) => {
    const [name, price, qty, category, remark, createdAgo, decidedAgo] = it;
    demo.push({
      id: 'demo_b' + i, name, price, qty, category, remark, state: 'bought',
      createTime: now - createdAgo * DAY,
      endTime: now - decidedAgo * DAY,
      decidedAt: now - decidedAgo * DAY
    });
  });

  const final = demo.concat(kept);
  await mp.callWxMethod('setStorageSync', 'wishList', final);
  await mp.switchTab('/pages/index/index');
  await sleep(600);
  try { await mp.reload(); } catch (e) { /* onShow 刷新 */ }

  const cnt = (st) => final.filter((x) => x.state === st).length;
  console.log('冷静中 ' + cnt('cooling') + ' / 我没买 ' + cnt('skipped') +
    ' / 我买了 ' + cnt('bought') + '，共 ' + final.length + ' 条');
  process.exit(0);
})().catch((e) => { console.error('失败：' + e.message); process.exit(1); });
