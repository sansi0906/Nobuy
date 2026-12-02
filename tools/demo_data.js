/**
 * tools/demo_data.js —— 演示数据（seed_demo.js 与本地预览脚本共用）
 * 只用于开发者工具演示，不参与打包。
 */
const DAY = 86400000;
const HOUR = 3600000;

function buildDemoList(now) {
  now = now || Date.now();

  // 指定「几天前的某个整点」，用来铺时间分布（周末 / 深夜都有）
  function at(days, hour) {
    const d = new Date(now - days * DAY);
    d.setHours(hour, 0, 0, 0);
    return d.getTime();
  }

  let n = 0;
  function item(o) {
    n += 1;
    return Object.assign({
      id: 'demo_' + n,
      qty: 1,
      remark: '',
      category: '其他',
      state: 'cooling'
    }, o);
  }

  const list = [
    // ---- 已到点：4 条，首页清单显示前 3 条 + 「还有 1 件」 ----
    item({ name: '头戴式降噪耳机', price: 1299, category: '数码', remark: '通勤地铁上想安静一点',
      createTime: now - 3 * DAY, endTime: now - 3 * HOUR }),
    item({ name: '机械键盘', price: 469, category: '数码', remark: '看了三篇测评',
      createTime: now - 5 * DAY, endTime: now - 2 * DAY }),
    item({ name: '露营折叠椅', price: 259, qty: 2, category: '家居',
      createTime: now - 9 * DAY, endTime: now - 6 * DAY }),
    item({ name: '电动剃须刀', price: 899, category: '家居',
      createTime: now - 8 * DAY, endTime: now - 1 * DAY }),

    // ---- 冷静中：还没到点 ----
    item({ name: '羊毛围巾', price: 399, category: '服饰',
      createTime: now - 1 * DAY, endTime: now + 2 * DAY }),
    item({ name: '手冲咖啡豆', price: 128, category: '食品',
      createTime: now - 2 * HOUR, endTime: now + 4 * DAY }),

    // ---- 我没买：撑起心动节奏的分类与时间分布 ----
    item({ name: '蓝牙音箱', price: 599, category: '数码', state: 'skipped',
      createTime: at(7, 21), endTime: at(4, 21), decidedAt: at(4, 21) }),
    item({ name: '跑鞋', price: 499, category: '服饰', state: 'skipped',
      createTime: at(10, 22), endTime: at(7, 22), decidedAt: at(7, 22) }),
    item({ name: '香薰机', price: 199, category: '家居', state: 'skipped',
      createTime: at(12, 14), endTime: at(9, 14), decidedAt: at(9, 14) }),
    item({ name: '显示器支架', price: 359, category: '数码', state: 'skipped',
      createTime: at(15, 23), endTime: at(12, 23), decidedAt: at(12, 23) }),
    item({ name: '眼影盘', price: 268, category: '美妆', state: 'skipped',
      createTime: at(18, 20), endTime: at(15, 20), decidedAt: at(15, 20) }),
    item({ name: '《设计中的设计》', price: 58, category: '书籍', state: 'skipped',
      createTime: at(21, 10), endTime: at(18, 10), decidedAt: at(18, 10) }),
    item({ name: '电动牙刷', price: 349, category: '家居', state: 'skipped',
      createTime: at(26, 9), endTime: at(23, 9), decidedAt: at(23, 9) }),
    item({ name: '机械表', price: 2680, category: '数码', state: 'skipped',
      createTime: at(31, 15), endTime: at(28, 15), decidedAt: at(28, 15) }),
    item({ name: '相机镜头', price: 3999, category: '数码', state: 'skipped',
      createTime: at(38, 11), endTime: at(35, 11), decidedAt: at(35, 11) }),
    item({ name: '旅行箱', price: 699, category: '出行', state: 'skipped',
      createTime: at(44, 16), endTime: at(41, 16), decidedAt: at(41, 16) }),

    // ---- 我买了 ----
    item({ name: '袜子三双', price: 39, category: '服饰', state: 'bought',
      createTime: at(5, 19), endTime: at(2, 19), decidedAt: at(2, 19) }),
    item({ name: '充电线', price: 29, category: '数码', state: 'bought',
      createTime: at(13, 12), endTime: at(10, 12), decidedAt: at(10, 12) }),

    // ---- 回收站 ----
    item({ name: '凑单买的收纳盒', price: 88, category: '家居', state: 'trashed',
      createTime: at(20, 18), endTime: at(17, 18), trashedAt: at(19, 18) })
  ];

  return list;
}

const DEMO_CATEGORIES = ['数码', '服饰', '家居', '美妆', '食品', '书籍', '出行', '其他'];

module.exports = { buildDemoList, DEMO_CATEGORIES };
