/**
 * tools/seed_points.js —— 按「优化点 / 边界场景」铺一批数据，用来看真实观感
 * 用法：node tools/seed_points.js（前置：开发者工具已开本项目，服务端口 9420）
 * 覆盖：到期浮卡 4 张（其中 1 张今天已稍后决定）、超长名称、无价格、多件数、
 *      未到点倒计时、五档金额、五个分类、双 11 窗口、本月战绩、连续 3 天、
 *      我买了 / 回收站 / 无价记录不进平均。
 * 覆盖前会备份原清单到 tools/_wishlist_backup.json。
 */
const automator = require('miniprogram-automator');
const fs = require('fs');
const path = require('path');

const DAY = 86400000;
const HOUR = 3600000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = Date.now();

function at(daysAgo, hour) {
  const d = new Date(now - daysAgo * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}
function dateKey(ts) {
  const d = new Date(ts);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

let n = 0;
function item(o) {
  n += 1;
  return Object.assign({
    id: 'pt_' + n, qty: 1, remark: '', category: '其他', state: 'cooling'
  }, o);
}

const overdueA = item({
  name: '头戴式降噪耳机', price: 1299, category: '数码', remark: '通勤地铁上想安静一点',
  createTime: now - 6 * DAY, endTime: now - 3 * DAY
});
const overdueLongName = item({
  name: 'AirPods Pro 第二代 USB-C 版本 带刻字定制款 附三年延保服务', price: 1899, category: '数码',
  createTime: now - 5 * DAY, endTime: now - 2 * DAY
});
const overdueNoPrice = item({
  name: '跑步机（还没想好买哪款）', price: 0, category: '家居', remark: '看了一圈，型号太多',
  createTime: now - 8 * DAY, endTime: now - 1 * DAY
});
const overdueQty = item({
  name: '凑单收纳盒', price: 19, qty: 5, category: '家居', remark: '买五送一，其实只要两个',
  createTime: now - 4 * DAY, endTime: now - 5 * HOUR
});

const list = [
  // ---- 已到点：4 张浮卡（第 3 张今天已「稍后决定」，首屏只出现 3 张）----
  overdueA, overdueLongName, overdueNoPrice, overdueQty,

  // ---- 冷静中、还没到点：看列表里的倒计时 ----
  item({ name: '羊毛围巾', price: 399, category: '服饰', remark: '等降温再看',
    createTime: now - DAY, endTime: now + 2 * DAY }),
  item({ name: '手冲咖啡豆', price: 128, category: '食品',
    createTime: now - 2 * HOUR, endTime: now + 5 * HOUR }),
  item({ name: '人体工学椅', price: 2399, category: '家居', remark: '腰不舒服，但先量一下桌子高度',
    createTime: now - 3 * HOUR, endTime: now + 6 * DAY }),

  // ---- 我没买：分类 / 金额五档 / 时间分布 / 双 11 窗口 ----
  item({ name: '《设计中的设计》', price: 58, category: '书籍', state: 'skipped',
    createTime: at(21, 10), endTime: at(18, 10), decidedAt: at(18, 10) }),
  item({ name: '香薰机', price: 199, category: '家居', state: 'skipped',
    createTime: at(12, 14), endTime: at(9, 14), decidedAt: at(9, 14) }),
  item({ name: '眼影盘', price: 268, category: '美妆', state: 'skipped',
    createTime: at(18, 20), endTime: at(15, 20), decidedAt: at(15, 20) }),
  item({ name: '跑鞋', price: 499, category: '服饰', state: 'skipped',
    createTime: at(10, 22), endTime: at(7, 22), decidedAt: at(7, 22) }),
  item({ name: '蓝牙音箱', price: 599, category: '数码', state: 'skipped',
    createTime: at(7, 21), endTime: at(4, 21), decidedAt: at(4, 21) }),
  item({ name: '旅行箱', price: 699, category: '出行', state: 'skipped',
    createTime: at(44, 16), endTime: at(41, 16), decidedAt: at(41, 16) }),
  item({ name: '机械表', price: 2680, category: '数码', state: 'skipped',
    createTime: at(31, 15), endTime: at(28, 15), decidedAt: at(28, 15) }),
  item({ name: '相机镜头', price: 3999, category: '数码', state: 'skipped',
    createTime: at(38, 11), endTime: at(35, 11), decidedAt: at(35, 11) }),
  // 没填价格的「我没买」：验证平均每笔 / 金额桶只按有价算
  item({ name: '朋友推荐的空气炸锅', price: 0, category: '家居', state: 'skipped',
    remark: '型号还没定，价格也没查', createTime: at(15, 23), endTime: at(12, 23), decidedAt: at(12, 23) }),

  // 双 11 窗口内（11/9–11/12）记下的两件，用来核对「上次双 11」
  item({ name: '双 11 囤的纸巾', price: 139, category: '家居', state: 'skipped',
    createTime: new Date(2026, 10, 10, 22, 30).getTime(), endTime: new Date(2026, 10, 13, 22, 30).getTime(),
    decidedAt: new Date(2026, 10, 13, 22, 30).getTime() }),
  item({ name: '双 11 冲动买的锅', price: 459, category: '家居', state: 'skipped',
    createTime: new Date(2026, 10, 11, 0, 30).getTime(), endTime: new Date(2026, 10, 14, 0, 30).getTime(),
    decidedAt: new Date(2026, 10, 14, 0, 30).getTime() }),

  // 本月（12/1、12/2）忍住的两件：撑「本月战绩」条
  item({ name: '保温杯', price: 189, category: '家居', state: 'skipped',
    createTime: new Date(2026, 11, 1, 20, 0).getTime(), endTime: new Date(2026, 11, 2, 20, 0).getTime(),
    decidedAt: new Date(2026, 11, 2, 20, 0).getTime() }),
  item({ name: '手机壳', price: 69, category: '数码', state: 'skipped',
    createTime: new Date(2026, 11, 2, 9, 0).getTime(), endTime: new Date(2026, 11, 2, 9, 0).getTime() + 3 * DAY,
    decidedAt: new Date(2026, 11, 2, 12, 0).getTime() }),

  // 连续 3 天忍住（昨天 / 前天 / 大前天）：看成就里的连续档
  item({ name: '桌面收纳架', price: 129, category: '家居', state: 'skipped',
    createTime: at(6, 20), endTime: at(3, 20), decidedAt: at(3, 20) }),
  item({ name: '帆布包', price: 99, category: '服饰', state: 'skipped',
    createTime: at(5, 20), endTime: at(2, 20), decidedAt: at(2, 20) }),
  item({ name: '香薰蜡烛', price: 89, category: '家居', state: 'skipped',
    createTime: at(4, 20), endTime: at(1, 20), decidedAt: at(1, 20) }),

  // ---- 我买了 ----
  item({ name: '袜子三双', price: 39, category: '服饰', state: 'bought',
    createTime: at(5, 19), endTime: at(2, 19), decidedAt: at(2, 19) }),
  item({ name: '充电线', price: 29, category: '数码', state: 'bought',
    createTime: at(13, 12), endTime: at(10, 12), decidedAt: at(10, 12) }),
  item({ name: '洗衣机清洁剂', price: 45, category: '家居', state: 'bought',
    createTime: at(9, 8), endTime: at(6, 8), decidedAt: at(6, 8) }),

  // ---- 回收站 ----
  item({ name: '凑单买的发圈', price: 15, category: '美妆', state: 'trashed',
    createTime: at(20, 18), endTime: at(17, 18), trashedAt: at(19, 18) }),
  item({ name: '过期的优惠券买的杯子', price: 59, category: '家居', state: 'trashed',
    createTime: at(25, 21), endTime: at(22, 21), trashedAt: at(24, 21) })
];

const CATEGORIES = ['数码', '服饰', '家居', '美妆', '食品', '书籍', '出行', '其他'];
// 第 3 张（无价格那件）今天已「稍后决定」，用来验证当天不再弹
const LATER = { date: dateKey(now), ids: [overdueNoPrice.id] };

(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' });

  const before = (await mp.callWxMethod('getStorageSync', 'wishList')) || [];
  fs.writeFileSync(path.join(__dirname, '_wishlist_backup.json'),
    JSON.stringify(before, null, 2), 'utf8');
  console.log('已备份原清单：' + before.length + ' 条');

  await mp.callWxMethod('setStorageSync', 'wishList', list);
  await mp.callWxMethod('setStorageSync', 'categories', CATEGORIES);
  await mp.callWxMethod('setStorageSync', 'onboardDone', 1);
  await mp.callWxMethod('removeStorageSync', 'expiredNoticeDate');
  await mp.callWxMethod('setStorageSync', 'deckLater', LATER);
  await mp.callWxMethod('setStorageSync', 'userProfile', {
    avatar: '', nickname: '小满', gender: '', defaultDuration: 1
  });

  await mp.reLaunch('/pages/index/index');
  await sleep(1500);

  const count = (s) => list.filter((x) => x.state === s).length;
  console.log('已写入 ' + list.length + ' 条：到期 4 / 冷静中 3 / 我没买 ' + count('skipped') +
    ' / 我买了 ' + count('bought') + ' / 回收站 ' + count('trashed'));
  console.log('今天已稍后决定：' + overdueNoPrice.name + '（首屏应只有 3 张卡）');
  console.log('首屏到点：' + [overdueA, overdueLongName, overdueQty].map((x) => x.name).join(' / '));

  try {
    const read = async () => {
      const page = await mp.currentPage();
      const cnt = await page.$('.deck-count');
      const name = await page.$('.deck-name');
      return (cnt ? (await cnt.text()).trim() : '未渲染') + ' · ' +
        (name ? (await name.text()).trim() : '');
    };
    const text = await Promise.race([read(), sleep(4000).then(() => '(读取超时)')]);
    console.log('浮卡当前：' + text);
  } catch (e) {
    console.log('浮卡读取跳过：' + e.message);
  }

  // 顺手把分析页算出来的数字读出来，方便对着界面核对
  try {
    await mp.switchTab('/pages/analysis/analysis');
    await sleep(1000);
    const ap = await mp.currentPage();
    const num = async (sel) => {
      const el = await ap.$(sel);
      return el ? (await el.text()).trim() : '-';
    };
    const subs = await ap.$$('.sec-sub');
    const avgLine = subs.length > 1 ? (await subs[1].text()).trim() : '-';
    const persona = await num('.persona-title');
    const tagEls = await ap.$$('.persona-tag');
    const tags = [];
    for (const t of tagEls) tags.push((await t.text()).trim());
    const cells = await ap.$$('.sum-cell');
    const sums = [];
    for (const c of cells) {
      const v = await c.$('.sum-num');
      const k = await c.$('.sum-key');
      sums.push((k ? (await k.text()).trim() : '') + ' ' + (v ? (await v.text()).trim() : ''));
    }
    console.log('分析页汇总：' + sums.join(' / '));
    console.log('分析页金额：' + avgLine + ' | 画像 ' + persona + ' [' + tags.join(' / ') + ']');
    await mp.switchTab('/pages/index/index');
    await sleep(800);
  } catch (e) {
    console.log('分析页读取跳过：' + e.message);
  }

  try { await mp.disconnect(); } catch (e) { /* 忽略 */ }
  process.exit(0);
})().catch((e) => {
  console.error('失败：' + e.message);
  process.exit(1);
});
