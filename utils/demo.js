/**
 * utils/demo.js —— 开发版（微信开发者工具里的 develop）专用的演示数据
 *
 * 只在 app.js 的 onLaunch 里、且满足三个条件时写入：
 *   1. envVersion === 'develop'（体验版 trial / 正式版 release 一律不写）
 *   2. wishList 还是空的
 *   3. demoSeeded 没打过标记（用户自己清空后不会又被灌回来）
 *
 * 数据覆盖所有状态与统计口径：到期待决定 / 冷静中 / 我没买 / 我买了 / 回收站，
 * 分类铺满 6 类，金额铺满 5 档，创建时间分散在周末、深夜与工作日。
 */
const DAY = 86400000;

function at(now, daysAgo, hour) {
  const d = new Date(now - daysAgo * DAY);
  if (typeof hour === 'number') d.setHours(hour, 20 + (daysAgo % 30), 0, 0);
  return d.getTime();
}

function item(now, id, name, price, qty, category, remark, daysAgo, coolingDays, state, hour) {
  const createTime = at(now, daysAgo, hour);
  const endTime = createTime + coolingDays * DAY;
  const done = state === 'skipped' || state === 'bought';
  return {
    id: 'demo_' + id,
    name: name,
    price: price,
    qty: qty,
    remark: remark,
    category: category,
    state: state,
    cooling: coolingDays * 24,
    createTime: createTime,
    endTime: endTime,
    decidedAt: done ? endTime + 3600000 * 5 : 0,
    trashedAt: state === 'trashed' ? createTime + DAY : 0
  };
}

function getDemoList() {
  const now = Date.now();
  return [
    // —— 冷静期已过、等着决定（进首页浮动卡）——
    item(now, '1', '头戴式降噪耳机', 1299, 1, '数码', '通勤路上想安静一点', 9, 3, 'cooling'),
    item(now, '2', '空气炸锅', 0, 1, '家居', '还没想好买哪款', 8, 3, 'cooling'),
    item(now, '3', '凑单收纳盒', 39.9, 2, '家居', '', 7, 3, 'cooling', 23),
    item(now, '4', '运动手表', 2399, 1, '数码', '想记录跑步心率', 6, 3, 'cooling'),

    // —— 还在冷静期 ——
    item(now, '5', '羊绒围巾', 680, 1, '服饰', '冬天再说，先记着', 1, 3, 'cooling'),
    item(now, '6', '机械键盘', 1288, 1, '数码', '现在那把还能用', 2, 7, 'cooling', 1),
    item(now, '7', '护肤精华', 460, 2, '美妆', '小样还没用完', 1, 15, 'cooling'),

    // —— 我没买 ——
    item(now, '8', '露营折叠椅', 399, 2, '出行', '一年去不了两次', 30, 3, 'skipped'),
    item(now, '9', '香薰蜡烛', 168, 3, '家居', '家里已经有三罐了', 26, 3, 'skipped', 22),
    item(now, '10', '限量球鞋', 1899, 1, '服饰', '鞋柜塞不下了', 24, 7, 'skipped'),
    item(now, '11', '胶囊咖啡', 268, 1, '食品', '楼下就有咖啡店', 21, 3, 'skipped'),
    item(now, '12', '摄影镜头', 3999, 1, '数码', '现有镜头够用', 18, 15, 'skipped', 0),
    item(now, '13', '精装画册', 158, 2, '书籍', '先把手头的看完', 15, 3, 'skipped'),

    // —— 我买了 ——
    item(now, '14', '替换滤芯', 89, 2, '家居', '确实是消耗品', 20, 3, 'bought'),
    item(now, '15', '跑鞋', 599, 1, '服饰', '旧的磨平了', 12, 3, 'bought'),
    item(now, '16', '维生素', 128, 3, '食品', '医生建议补', 10, 3, 'bought', 21),

    // —— 回收站 ——
    item(now, '17', '电竞椅', 1599, 1, '家居', '', 35, 3, 'trashed'),
    item(now, '18', '联名盲盒', 99, 4, '其他', '重复款', 33, 3, 'trashed')
  ];
}

/**
 * 是否要写入演示数据。抽成纯函数是为了能单测：
 *   env === 'develop' 才写；体验版 trial / 正式版 release 一律不写。
 * 本地已有清单、或 demoSeeded 打过标记，都不写。
 * 返回 true 表示这次写入了。
 */
function maybeSeedDemo(env, api) {
  const a = api || wx;
  if (env !== 'develop') return false;
  if (a.getStorageSync('demoSeeded')) return false;
  const list = a.getStorageSync('wishList');
  if (list && list.length) return false;
  a.setStorageSync('wishList', getDemoList());
  a.setStorageSync('demoSeeded', 1);
  return true;
}

module.exports = { getDemoList, maybeSeedDemo };

