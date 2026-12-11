// tools/test_storage.js —— 数据层回归测试（node tools/test_storage.js）
// 用内存模拟 wx 存储，覆盖金额、数量、连续天数、分类、备份码、写入失败兜底

const path = require('path');
const store = require(path.join(__dirname, '..', 'utils', 'storage.js'));

let pass = 0;
let fail = 0;

function eq(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass++; return; }
  fail++;
  console.log('  ✗ ' + label + '\n    实际 ' + a + '\n    期望 ' + e);
}

function ok(label, cond) { eq(label, !!cond, true); }

// ---- wx 模拟 ----
let quotaFull = false;
const mem = {};
global.wx = {
  getStorageSync(k) { return k in mem ? JSON.parse(JSON.stringify(mem[k])) : ''; },
  setStorageSync(k, v) {
    if (quotaFull) throw new Error('exceed storage size');
    mem[k] = JSON.parse(JSON.stringify(v));
  },
  removeStorageSync(k) { delete mem[k]; }
};

function reset() {
  Object.keys(mem).forEach(k => delete mem[k]);
  quotaFull = false;
}

const DAY = 86400000;

// ================= 金额清洗与格式 =================
console.log('金额：输入清洗');
eq('整数超长截断', store.cleanPriceInput('12345678901'), '1234567');
eq('小数超长截断', store.cleanPriceInput('12.3456'), '12.34');
eq('多个小数点', store.cleanPriceInput('1.2.3'), '1.23');
eq('非数字字符', store.cleanPriceInput('abc12'), '12');
eq('单件上限', store.sanitizePrice('9999999.99'), 9999999);
eq('空值转 0', store.sanitizePrice(''), 0);

console.log('金额：格式');
eq('千分位', store.formatMoney(2176), '2,176');
eq('万位缩写', store.formatMoney(12345), '1.23万');
eq('不四舍五入到 100 万', store.formatMoney(999999), '99.99万');
eq('亿位缩写', store.formatMoney(1.5e8), '1.5亿');
eq('异常大数', store.formatMoney(1.1e68), '—');
eq('负数按 0', store.formatMoney(-5), '0');
// 均值是除出来的，可能带三位以上小数；旧写法 (n-整数)*100 会因浮点误差
// 把 1.995 舍成 100 分，输出「1.100」。现在先合到整分再拆，小数只会落在 00–99
eq('三位小数向下舍到分', store.formatMoney(1.994), '1.99');
eq('三位小数进位到整元', store.formatMoney(1.996), '2');
eq('两位小数照常补零', store.formatMoney(19.9), '19.90');
eq('整数不带小数点', store.formatMoney(99), '99');

// validPrice 是统计侧的门闸：脏数据、0、负数、超上限都不该被算进省下的钱
console.log('金额：入库口径 validPrice');
eq('正常数值原样返回', store.validPrice(88.5), 88.5);
eq('0 视为无效', store.validPrice(0), 0);
eq('负数视为无效', store.validPrice(-12), 0);
eq('超上限视为无效', store.validPrice(store.MAX_PRICE + 1), 0);
eq('恰好等于上限仍然有效', store.validPrice(store.MAX_PRICE), store.MAX_PRICE);
eq('数字字符串可认', store.validPrice('66'), 66);
eq('非数字视为无效', store.validPrice('abc'), 0);
eq('空值视为无效', store.validPrice(null), 0);

// ================= 数量与统计 =================
console.log('数量：统计口径');
reset();
store.add({ id: 'a', name: 'a', price: 300, qty: 3, state: 'skipped', createTime: Date.now(), endTime: Date.now() });
store.add({ id: 'b', name: 'b', price: 100, state: 'skipped', createTime: Date.now(), endTime: Date.now() });
store.add({ id: 'c', name: 'c', price: 1.1e68, qty: 2, state: 'skipped', createTime: Date.now(), endTime: Date.now() });
const stats = store.getStats();
eq('忍住件数按条计', stats.skipped, 3);
eq('省下 = 单价×数量，脏价格不计', stats.saved, 300 * 3 + 100);
eq('qty 缺失按 1', store.qtyOf({}), 1);
eq('qty 上取整封顶', store.qtyOf({ qty: 999 }), store.MAX_QTY);
eq('qty 非法按 1', store.qtyOf({ qty: 'abc' }), 1);

// ================= 连续天数 =================
console.log('连续天数：老数据口径');
reset();
const now = Date.now();
// 三天前、两天前、昨天各忍住一次
store.add({ id: 's1', name: 's', state: 'skipped', createTime: now - 3 * DAY, endTime: now - 3 * DAY, decidedAt: now - 3 * DAY });
store.add({ id: 's2', name: 's', state: 'skipped', createTime: now - 2 * DAY, endTime: now - 2 * DAY, decidedAt: now - 2 * DAY });
store.add({ id: 's3', name: 's', state: 'skipped', createTime: now - 1 * DAY, endTime: now - 1 * DAY, decidedAt: now - 1 * DAY });
let streak = store.getStreak();
eq('连续 3 天', streak.current, 3);
eq('最长 3 天', streak.longest, 3);

// 老数据没有 decidedAt，endTime 在未来（倒计时没走完就点了没买）
reset();
const future = now + 5 * DAY;
store.add({ id: 'o1', name: 'o', state: 'skipped', createTime: now, endTime: future });
streak = store.getStreak();
eq('未来 endTime 不产生未来日期', streak.longest, 1);
eq('未来 endTime 不计入本月以外的未来', store.getMonthStats(now).skipped >= 0, true);

// 断一天不清零最长
reset();
store.add({ id: 'g1', name: 'g', state: 'skipped', createTime: now - 10 * DAY, endTime: now - 10 * DAY, decidedAt: now - 10 * DAY });
store.add({ id: 'g2', name: 'g', state: 'skipped', createTime: now - 9 * DAY, endTime: now - 9 * DAY, decidedAt: now - 9 * DAY });
store.add({ id: 'g3', name: 'g', state: 'skipped', createTime: now - 1 * DAY, endTime: now - 1 * DAY, decidedAt: now - 1 * DAY });
streak = store.getStreak();
eq('最长保留 2 天', streak.longest, 2);
eq('当前只算昨天 1 天', streak.current, 1);

// ================= 分类 =================
console.log('分类：增删改');
reset();
eq('默认分类 8 个', store.getCategories().length, 8);
eq('新建分类', store.addCategory('乐器').ok, true);
eq('重名被拒', store.addCategory('乐器').ok, false);
eq('超长截断到 6 字', store.addCategory('这是一个很长的分类名').name, '这是一个很长');
store.add({ id: 'x', name: 'x', category: '乐器', state: 'cooling', createTime: now, endTime: now });
eq('删除后记录归入其他', store.deleteCategory('乐器').moved, 1);
eq('其他分类不能删', store.deleteCategory('其他').ok, false);
eq('记录落到其他', store.getById('x').category, '其他');
store.renameCategory('其他', '杂项');
eq('其他可改名', store.getById('x').category, '杂项');

// 分类计数：回收站里的不算，没写分类的落到「其他」
reset();
store.add({ id: 'c1', name: 'a', category: '数码', state: 'cooling', createTime: now, endTime: now });
store.add({ id: 'c2', name: 'b', category: '数码', state: 'skipped', createTime: now, endTime: now });
store.add({ id: 'c3', name: 'c', category: '数码', state: 'trashed', createTime: now, endTime: now });
store.add({ id: 'c4', name: 'd', state: 'cooling', createTime: now, endTime: now });
eq('同分类只数未删除的', store.countByCategory('数码'), 2);
eq('没写分类的落到其他', store.countByCategory('其他'), 1);

// ================= 备份码 =================
console.log('备份码：导出与恢复');
reset();
store.add({ id: 'b1', name: '备份测试', price: 500, qty: 2, state: 'skipped', createTime: now, endTime: now });
store.saveProfile({ nickname: '小明', gender: 'male' });
const code = store.exportBackup();
ok('带前缀', code.indexOf('NOBUY1:') === 0);
reset();
const imported = store.importBackup(code);
eq('恢复成功', imported.ok, true);
eq('条数一致', imported.count, 1);
eq('记录还在', store.getById('b1').name, '备份测试');
eq('数量保留', store.getById('b1').qty, 2);
eq('资料恢复', store.getProfile().nickname, '小明');
eq('空内容被拒', store.importBackup('').ok, false);
eq('乱码被拒', store.importBackup('随便一句话').ok, false);

console.log('备份：全部数据与校验');
reset();
store.add({ id: 'f1', name: '冷静中的', price: 300, state: 'cooling', createTime: now, endTime: now + 2 * DAY });
store.add({ id: 'f2', name: '回收站的', price: 800, state: 'trashed', createTime: now, endTime: now, trashedAt: now });
store.add({ id: 'f3', name: '已忍住的', price: 200, state: 'skipped', createTime: now, endTime: now, decidedAt: now });
store.saveCategories(['数码', '自定义分类']);
store.saveProfile({ nickname: '全量', avatar: 'wxfile://a.png' });
wx.setStorageSync('onboardDone', true);
const full = store.exportBackup();
const parsed = store.parseBackup(full);
ok('摘要解析成功', parsed.ok);
eq('摘要总数', parsed.count, 3);
eq('摘要冷静中', parsed.cooling, 1);
eq('摘要回收站', parsed.trashed, 1);
eq('摘要已决定', parsed.decided, 1);
eq('摘要分类数', parsed.categoryCount, 2);
reset();
const fullImported = store.importBackup(full);
eq('全量恢复成功', fullImported.ok, true);
eq('清单条数', store.getAll().length, 3);
eq('回收站还在', store.getById('f2').state, 'trashed');
eq('分类恢复', store.getCategories(), ['数码', '自定义分类']);
eq('头像恢复', store.getProfile().avatar, 'wxfile://a.png');
eq('引导状态恢复', wx.getStorageSync('onboardDone'), true);
ok('缺字段的记录被拒', !store.parseBackup('NOBUY1:{"wishList":[{"name":"no id"}]}').ok);
ok('状态非法时回落 cooling', store.parseBackup('NOBUY1:{"wishList":[{"id":"z1","name":"z","state":"weird"}]}').data.wishList[0].state === 'cooling');
ok('纯 JSON 也可读', store.parseBackup('{"wishList":[{"id":"z2","name":"z2"}]}').ok);
// 手工改坏的备份（缺时间/时间写成字符串）不该让条目永远卡在「还剩 NaN 小时」
const badTime = store.parseBackup('NOBUY1:{"wishList":[{"id":"z3","name":"z3"},{"id":"z4","name":"z4","createTime":"1700000000000","endTime":"x"}]}');
eq('缺时间也补出数字 createTime', typeof badTime.data.wishList[0].createTime, 'number');
ok('缺 endTime 按 24 小时补', badTime.data.wishList[0].endTime > badTime.data.wishList[0].createTime);
eq('字符串 createTime 转成数字', typeof badTime.data.wishList[1].createTime, 'number');
ok('非法 endTime 也补出数字', isFinite(badTime.data.wishList[1].endTime));
eq('恢复是覆盖不是合并', (function () {
  store.add({ id: 'old', name: '旧的' });
  store.importBackup(full);
  return store.getAll().map(it => it.id).sort();
})(), ['f1', 'f2', 'f3']);
// 同一个 id 出现两次：不能让两条共用一个身份，否则后一条永远改不动
const dup = store.parseBackup('NOBUY1:{"wishList":[{"id":"same","name":"a"},{"id":"same","name":"b"}]}');
eq('重复 id 被数出来', dup.dupIds, 1);
eq('重复的两条一条不少', dup.data.wishList.length, 2);
ok('重复的那条换发了新身份', dup.data.wishList[0].id !== dup.data.wishList[1].id);
ok('恰好只有一条被换', dup.data.wishList[0].id === 'same');

// ================= 撤销快照 =================
console.log('撤销：我没买');
reset();
store.add({ id: 'u1', name: 'u', state: 'cooling', endTime: now + 2 * DAY, decidedAt: 0, createTime: now });
store.update('u1', { state: 'skipped', decidedAt: now });
store.saveSkipUndo({ id: 'u1', state: 'cooling', endTime: now + 2 * DAY, decidedAt: 0 });
const undo = store.takeSkipUndo();
eq('快照可取', !!undo, true);
eq('快照保留原状态', undo.state, 'cooling');
store.update('u1', { state: undo.state, endTime: undo.endTime, decidedAt: undo.decidedAt });
eq('撤销后回到冷静中', store.getById('u1').state, 'cooling');
eq('撤销后截止时间还原', store.getById('u1').endTime, now + 2 * DAY);

// clearSkipUndo：清完再取就该是 null，不然回收站里会挂着一条指向已变状态的「撤销」
store.clearSkipUndo();
eq('清掉后取不到快照', store.takeSkipUndo(), null);
// TTL：超过 10 分钟的快照视为过期，且顺手把自己删掉，不留在存储里
mem['lastSkipUndo'] = { id: 'u1', state: 'cooling', at: Date.now() - 11 * 60 * 1000 };
eq('过期快照取不到', store.takeSkipUndo(), null);
eq('过期快照被自清', 'lastSkipUndo' in mem, false);

// ================= 写入失败兜底 =================
console.log('写入：空间不足');
reset();
quotaFull = true;
eq('add 返回 false', store.add({ id: 'q', name: 'q', state: 'cooling', createTime: now, endTime: now }), false);
eq('saveProfile 返回 null', store.saveProfile({ nickname: 'x' }), null);
quotaFull = false;
eq('恢复后写入正常', store.add({ id: 'q2', name: 'q2', state: 'cooling', createTime: now, endTime: now }), true);

// 移入回收站也要把结果交回来：写失败时页面不该再弹「已移入」
reset();
store.add({ id: 'q3', name: 'q3', state: 'cooling', createTime: now, endTime: now });
quotaFull = true;
eq('trash 写失败返回 false', store.trash('q3'), false);
eq('失败时状态没被改', store.getById('q3').state, 'cooling');
quotaFull = false;
eq('空间够时 trash 成功', store.trash('q3'), true);
eq('成功后落到回收站', store.getById('q3').state, 'trashed');

// ================= 成就 =================
console.log('成就：阈值点亮');
reset();
for (let i = 0; i < 12; i++) {
  store.add({ id: 'k' + i, name: 'k', price: 100, state: 'skipped', createTime: now - i * DAY, endTime: now - i * DAY, decidedAt: now - i * DAY });
}
const groups = store.getAchievementGroups();
const skipGroup = groups.filter(g => g.key === 'skip')[0];
eq('忍住组共 9 枚', skipGroup.total, 9);
eq('忍住 12 件点亮 1/10 两枚', skipGroup.unlockedCount, 2);
const saveGroup = groups.filter(g => g.key === 'save')[0];
eq('省下组共 9 枚', saveGroup.total, 9);
eq('省下 1200 点亮 100/300/500/1000', saveGroup.unlockedCount, 4);
const streakGroup = groups.filter(g => g.key === 'streak')[0];
eq('坚持组已隐藏', streakGroup, undefined);
eq('730 天档配置仍在（未删数据）', store.ACHIEVEMENT_GROUPS.filter(g => g.key === 'streak')[0].targets.length, 9);

// ================= 回收站与清空 =================
console.log('回收站：移入 / 彻底删除 / 清空');
reset();
store.add({ id: 't1', name: 't1', state: 'cooling', createTime: now, endTime: now });
store.add({ id: 't2', name: 't2', state: 'cooling', createTime: now, endTime: now });
store.trash('t1');
eq('移入回收站状态', store.getById('t1').state, 'trashed');
ok('移入写入时间', !!store.getById('t1').trashedAt);
eq('回收站收录', store.getTrashed().length, 1);
eq('按状态查询 cooling', store.getByState('cooling').length, 1);
eq('彻底删除返回 true', store.destroy('t1'), true);
eq('彻底删除后查不到', store.getById('t1'), undefined);
eq('删除后总条数', store.getAll().length, 1);
store.trash('t2');
eq('清空回收站返回 true', store.clearTrashed(), true);
eq('清空后回收站为空', store.getTrashed().length, 0);

reset();
store.add({ id: 'c1', name: 'c1', state: 'bought', createTime: now, endTime: now });
eq('清空所有数据返回 true', store.clearAll(), true);
eq('清空后列表为空', store.getAll().length, 0);
eq('更新不存在的 id', store.update('nope', { name: 'x' }), false);
eq('按 id 查询不存在', store.getById('nope'), undefined);

// ================= 拾遗不影响成绩 =================
console.log('拾遗：移进去不等于没发生过');
reset();
store.add({ id: 'k1', name: '已忍住的', price: 300, qty: 2, state: 'skipped', createTime: now - DAY, endTime: now - DAY, decidedAt: now - DAY });
store.add({ id: 'k2', name: '已买的', price: 800, state: 'bought', createTime: now - DAY, endTime: now - DAY, decidedAt: now - DAY });
store.add({ id: 'k3', name: '还在冷静的', price: 500, state: 'cooling', createTime: now, endTime: now + DAY });
eq('忍住两件前的累计省下', store.getStats().saved, 600);
eq('忍住件数', store.getStats().skipped, 1);
eq('已买件数', store.getStats().bought, 1);

store.trash('k1');
eq('移入拾遗仍记 priorState', store.getById('k1').priorState, 'skipped');
eq('移入拾遗后累计省下不变', store.getStats().saved, 600);
eq('移入拾遗后忍住件数不变', store.getStats().skipped, 1);
eq('移入拾遗后连续天数仍算', store.getStreak().longest, 1);
eq('移入拾遗后本月战绩仍算', store.getMonthStats(now).saved, 600);
eq('分析页分类偏好仍算这一件', store.getInsights(now).categories.reduce((n, c) => n + c.count, 0) >= 2, true);
eq('计入口径读作 skipped', store.countedState(store.getById('k1')), 'skipped');
eq('拾遗里的记录仍可查询', store.getByState('trashed').length, 1);

store.trash('k2');
eq('已买移入拾遗仍计 bought', store.getStats().bought, 1);
store.trash('k3');
eq('还在冷静的记录移入拾遗不计成绩', store.countedState(store.getById('k3')), 'trashed');

// 彻底删除才是真的不算
store.destroy('k1');
eq('彻底删除后累计省下回落', store.getStats().saved, 0);
eq('彻底删除后忍住件数回落', store.getStats().skipped, 0);

// 还原则回到账面
reset();
store.add({ id: 'r1', name: 'r', price: 120, state: 'skipped', createTime: now - DAY, endTime: now - DAY, decidedAt: now - DAY });
store.trash('r1');
store.update('r1', { state: 'cooling', endTime: now + 3 * DAY, decidedAt: 0, trashedAt: 0, priorState: '' });
eq('还原后 priorState 清空', store.getById('r1').priorState, '');
eq('还原后不再计入成就', store.getStats().skipped, 0);

// 老数据：没有 priorState 的 trashed 记录，按老口径不计
reset();
store.add({ id: 'old', name: 'old', price: 999, state: 'trashed', createTime: now, endTime: now, trashedAt: now });
eq('老数据没有 priorState 不计', store.countedState(store.getById('old')), 'trashed');
eq('老数据累计省下为 0', store.getStats().saved, 0);

// 重复移入不覆盖原来记下的状态
reset();
store.add({ id: 'dup', name: 'd', price: 50, state: 'skipped', createTime: now, endTime: now, decidedAt: now });
store.trash('dup');
store.trash('dup');
eq('重复移入仍保留 skipped', store.getById('dup').priorState, 'skipped');
eq('重复移入累计省下不丢', store.getStats().saved, 50);

// ================= 默认冷静期档位 =================
console.log('默认档位：记住上次选的');
reset();
eq('出厂默认是 3 天档', store.getProfile().defaultDuration, 1);
store.saveProfile({ defaultDuration: 3 });
eq('写入后读回', store.getProfile().defaultDuration, 3);
eq('写档位不影响昵称', store.getProfile().nickname, '');
store.saveProfile({ nickname: '月白' });
eq('写昵称不冲掉档位', store.getProfile().defaultDuration, 3);
reset();
eq('清空后回到出厂档', store.getProfile().defaultDuration, 1);

// ================= 到期计数 =================
console.log('到期：待决定的件数');
reset();
store.add({ id: 'd1', name: 'a', state: 'cooling', createTime: now - 3 * DAY, endTime: now - 2 * DAY });
store.add({ id: 'd2', name: 'b', state: 'cooling', createTime: now - 2 * DAY, endTime: now - 1000 });
store.add({ id: 'd3', name: 'c', state: 'cooling', createTime: now, endTime: now + 2 * DAY });
store.add({ id: 'd4', name: 'd', state: 'skipped', createTime: now - 5 * DAY, endTime: now - 4 * DAY });
store.add({ id: 'd5', name: 'e', state: 'trashed', createTime: now - 5 * DAY, endTime: now - 4 * DAY });
eq('只数冷静中且已过点的两件', store.getDueInfo(now).count, 2);
eq('最久那件过了 2 天', store.getDueInfo(now).days, 2);
eq('一件都没到期时计数为 0', (reset(), store.add({ id: 'd6', name: 'f', state: 'cooling', createTime: now, endTime: now + DAY }), store.getDueInfo(now).count), 0);

// ================= 工具函数 =================
console.log('工具：id / 时间 / 倒计时 / 成就总数');
eq('createId 不重复', store.createId() !== store.createId(), true);
eq('formatDateTime 长度', store.formatDateTime(now).length, 16);
eq('倒计时 phase=计数中', store.formatCountdown(now + 2 * DAY, now).phase, 'counting');
eq('倒计时 phase=已过期', store.formatCountdown(now - 1000, now).phase, 'expired');
// 坏备份里 endTime 可能缺失或不是数字，绝不能把 NaN 拼进文案
eq('endTime 为 undefined 按已到期', store.formatCountdown(undefined, now).text, '冷静期已过');
eq('endTime 为非数字按已到期', store.formatCountdown('abc', now).phase, 'expired');
eq('endTime 为数字字符串仍能算', store.formatCountdown(String(now + 2 * DAY), now).phase, 'counting');
eq('成就共 18 枚（坚持组隐藏）', store.getAchievements().length, 18);

reset();
store.add({ id: 'm1', name: 'm1', price: 50, state: 'skipped', createTime: now, endTime: now, decidedAt: now });
eq('本月忍住件数', store.getMonthStats(now).skipped, 1);
eq('本月省下', store.getMonthStats(now).saved, 50);

// ================= 消费分析 =================
console.log('分析：分类偏好 / 金额分布 / 大促 / 画像');
const WED = new Date(2026, 11, 2, 12, 0, 0).getTime();   // 2026-12-02 周三 12:00
reset();
store.add({ id: 'i1', name: '耳机', price: 500, qty: 1, category: '数码', state: 'skipped', createTime: WED, endTime: WED, decidedAt: WED });
store.add({ id: 'i2', name: '键盘', price: 300, qty: 1, category: '数码', state: 'cooling', createTime: WED, endTime: WED + 7 * DAY });
store.add({ id: 'i3', name: '衬衫', price: 80, qty: 2, category: '服饰', state: 'bought', createTime: WED, endTime: WED });
store.add({ id: 'i4', name: '垃圾桶', price: 999, category: '家居', state: 'trashed', createTime: WED, endTime: WED });

const ins = store.getInsights(WED);
eq('分析-回收站不计入', ins.total, 3);
eq('分析-分类数', ins.categories.length, 2);
eq('分析-第一分类', ins.categories[0].name, '数码');
eq('分析-第一分类件数', ins.categories[0].count, 2);
eq('分析-第一分类占比', ins.categories[0].share, 67);
eq('分析-分类金额累加', ins.categories[0].amount, 800);
eq('分析-分类金额展示', ins.categories[0].amountText, '800');
eq('分析-金额桶 0-100', ins.buckets[0].count, 0);
eq('分析-金额桶 100-499', ins.buckets[1].count, 2);
eq('分析-金额桶 500-999', ins.buckets[2].count, 1);
eq('分析-平均每件', ins.avgText, '320');
eq('分析-最贵一件', ins.maxText, '500');
eq('分析-画像够料', ins.persona.enough, true);
eq('分析-画像分类占比', ins.persona.tags[0], '数码 67%');
eq('分析-画像金额档', ins.persona.tags[1], '中额为主');
eq('分析-画像件数', ins.persona.tags[2], '共 3 件');
eq('分析-画像标题', ins.persona.title, '心动没有固定时间');
eq('分析-下个大促', ins.promo.name, '双 12');
eq('分析-距大促天数', ins.promo.days, 10);
eq('分析-上次大促名', ins.promo.last.name, '双 11');
eq('分析-上次大促窗口内无记录', ins.promo.last.count, 0);

// 上次大促窗口（双 11 前 2 天到大促次日）内的记录会被算进去
reset();
store.add({
  id: 'p1', name: '冲动一件', price: 200, category: '数码', state: 'skipped',
  createTime: new Date(2026, 10, 10, 15).getTime(),
  endTime: new Date(2026, 10, 13, 15).getTime(),
  decidedAt: new Date(2026, 10, 13, 15).getTime()
});
const ins2 = store.getInsights(WED);
eq('分析-上次大促窗口件数', ins2.promo.last.count, 1);
eq('分析-上次大促窗口金额', ins2.promo.last.amountText, '200');
eq('分析-大促当天算 0 天', store.getPromoInfo(new Date(2026, 11, 12, 9).getTime()).next.days, 0);
eq('分析-大促当天仍算双 12', store.getPromoInfo(new Date(2026, 11, 12, 9).getTime()).next.name, '双 12');

// 没填价格的记录：计入件数，但不进金额平均 / 分桶
reset();
store.add({ id: 'n1', name: '有价', price: 300, category: '数码', state: 'cooling', createTime: WED, endTime: WED + 3 * DAY });
store.add({ id: 'n2', name: '无价', price: 0, category: '数码', state: 'cooling', createTime: WED, endTime: WED + 3 * DAY });
const noPriceIns = store.getInsights(WED);
eq('分析-无价记录仍计件数', noPriceIns.total, 2);
eq('分析-平均每笔只算有价', noPriceIns.avgText, '300');
eq('分析-无价不进 0-100 桶', noPriceIns.buckets[0].count, 0);
eq('分析-分桶占比按有价笔数', noPriceIns.buckets[1].share, 100);
eq('分析-有价笔数', noPriceIns.priced, 1);
eq('分析-有价时平均只按有价算', noPriceIns.persona.tags[1], '中额为主');

// 全部没填价格：金额区与画像都不该报 ¥0
reset();
store.add({ id: 'z1', name: 'z1', price: 0, category: '数码', state: 'cooling', createTime: WED, endTime: WED + 3 * DAY });
store.add({ id: 'z2', name: 'z2', price: 0, category: '数码', state: 'cooling', createTime: WED, endTime: WED + 3 * DAY });
store.add({ id: 'z3', name: 'z3', price: 0, category: '服饰', state: 'cooling', createTime: WED, endTime: WED + 3 * DAY });
const allFree = store.getInsights(WED);
eq('分析-全无价 priced=0', allFree.priced, 0);
eq('分析-全无价金额档', allFree.persona.tags[1], '未填价格');
ok('分析-全无价画像不提金额', allFree.persona.line.indexOf('¥') < 0);

// 少于 3 条不画像
reset();
store.add({ id: 's1', name: 'solo', price: 60, category: '数码', state: 'cooling', createTime: WED, endTime: WED + 3 * DAY });
eq('分析-不足 3 条不画像', store.getInsights(WED).persona.enough, false);
eq('分析-还差几条', store.getInsights(WED).persona.need, 2);

reset();
const emptyIns = store.getInsights(WED);
eq('分析-空数据总数', emptyIns.total, 0);
eq('分析-空数据分类为空', emptyIns.categories.length, 0);
eq('分析-空数据画像不成立', emptyIns.persona.enough, false);

// ================= 容错与口径（独立测试后补的回归） =================
console.log('容错：存储里的坏数据不拖垮整页');
reset();
mem.wishList = [{ id: 'ok', name: '好的', state: 'cooling', createTime: now, endTime: now + DAY }, null];
eq('坏数据-空条目被跳过', store.getAll().length, 1);
mem.wishList = { a: 1 };
eq('坏数据-不是数组时按空处理', store.getAll().length, 0);
mem.wishList = 'abc';
eq('坏数据-字符串也按空处理', store.getAll().length, 0);
mem.userProfile = 'x';
eq('坏数据-资料不是对象时回落默认', store.getProfile().defaultDuration, 1);

console.log('导入：覆盖口径与重复编号');
reset();
store.saveCategories(['旧甲', '旧乙']);
const noCatBackup = 'NOBUY1:' + JSON.stringify({
  wishList: [{ id: 'x1', name: 'X', state: 'cooling', createTime: now, endTime: now + DAY }],
  categories: [],
  profile: { nickname: '新人' }
});
store.importBackup(noCatBackup);
eq('导入-空分类会清掉旧分类', store.getCategories(), store.DEFAULT_CATEGORIES);

reset();
store.saveProfile({ gender: 'female', nickname: '旧名' });
const partialProfile = 'NOBUY1:' + JSON.stringify({
  wishList: [], categories: ['其他'], profile: { nickname: '新名' }
});
store.importBackup(partialProfile);
eq('导入-备份里没有的字段回落默认', store.getProfile().gender, '');
eq('导入-昵称被整层替换', store.getProfile().nickname, '新名');

reset();
const dupBackup = 'NOBUY1:' + JSON.stringify({
  wishList: [
    { id: 'dup', name: 'A', state: 'cooling', createTime: now, endTime: now + DAY },
    { id: 'dup', name: 'B', state: 'cooling', createTime: now, endTime: now + DAY }
  ], categories: ['其他'], profile: {}
});
const dupResult = store.importBackup(dupBackup);
eq('导入-回传重复编号条数', dupResult.dupIds, 1);
eq('导入-重复编号只留一条原号', store.getAll().filter(i => i.id === 'dup').length, 1);
eq('导入-总条数没丢', dupResult.count, 2);

// 写不进去时必须说「失败」，不能回一个「已恢复」让人以为数据回来了
reset();
quotaFull = true;
const quotaRes = store.importBackup(dupBackup);
quotaFull = false;
eq('导入-空间不足时明确失败', quotaRes.ok, false);
eq('导入-空间不足给 quota 原因', quotaRes.reason, 'quota');

console.log('文案：倒计时与冷静时长');
eq('倒计时-不足 1 小时不说 0 小时', store.formatCountdown(now + 20 * 60000, now).text, '还剩不到 1 小时');
eq('倒计时-59 分钟同样', store.formatCountdown(now + 59 * 60000, now).text, '还剩不到 1 小时');
eq('倒计时-满 1 小时照常', store.formatCountdown(now + 60 * 60000, now).text, '还剩 1 小时');
eq('冷静时长-5 分钟不写分钟', store.formatHoldText(now, now + 5 * 60000), '不到 1 小时');
eq('冷静时长-59 分钟同样', store.formatHoldText(now, now + 59 * 60000), '不到 1 小时');
eq('冷静时长-3 小时', store.formatHoldText(now, now + 3 * 3600000), '3 小时');
eq('冷静时长-30 小时按天说', store.formatHoldText(now, now + 30 * 3600000), '1 天');
eq('冷静时长-缺 createTime 不编数字', store.formatHoldText(undefined, now), '—');
eq('冷静时长-时间为空不编数字', store.formatHoldText('', ''), '—');

console.log('文本：按字截断');
eq('截断-6 个 emoji 不劈半', store.clipText('😀😀😀😀😀😀😀😀', 6), '😀😀😀😀😀😀');
eq('字数-emoji 算一个字', store.textLength('😀😀'), 2);
reset();
eq('分类-8 个 emoji 只留 6 个', store.addCategory('😀😀😀😀😀😀😀😀').name, '😀😀😀😀😀😀');

console.log('分类：兜底桶改名后仍然兜得住');
reset();
eq('出厂兜底桶叫其他', store.getFallback(), '其他');
store.add({ id: 'fb1', name: 'A', category: '服饰', state: 'cooling', createTime: now, endTime: now });
store.renameCategory('其他', '杂项');
eq('改名后兜底桶跟着变', store.getFallback(), '杂项');
ok('改名后列表里有新桶名', store.getCategories().indexOf('杂项') >= 0);
eq('删分类仍能迁走记录', store.deleteCategory('服饰').moved, 1);
eq('迁过去的记录落在新桶名上', store.getById('fb1').category, '杂项');
eq('不会写回列表里没有的「其他」', store.getCategories().indexOf('其他'), -1);
eq('新桶名不能删', store.deleteCategory('杂项').ok, false);
eq('改名后的桶名随备份带走', (function () {
  const code = store.exportBackup();
  reset();
  store.importBackup(code);
  return store.getFallback() + '/' + store.getById('fb1').category;
})(), '杂项/杂项');
reset();
eq('清空后兜底桶回到出厂名', store.getFallback(), '其他');
wx.setStorageSync('categories', ['数码']);
store.add({ id: 'zz', name: 'Z', category: '数码', state: 'cooling', createTime: now, endTime: now });
eq('分类表缺兜底桶时删分类照常迁走', store.deleteCategory('数码').moved, 1);
ok('迁完把兜底桶补进列表', store.getCategories().indexOf('其他') >= 0);
eq('记录落在兜底桶上', store.getById('zz').category, '其他');

console.log('清空：连「待从容」名单一起清');
reset();
mem.deckLater = { date: '2026-12-05', ids: ['gone'] };
store.add({ id: 'gone', name: 'G', state: 'cooling', createTime: now, endTime: now - DAY });
store.clearAll();
ok('清空-deckLater 不再残留', !('deckLater' in mem));

console.log('\n演示数据（仅开发版写入）');
reset();
const demo = require(path.join(__dirname, '..', 'utils', 'demo.js')).getDemoList();
const states = demo.reduce((m, it) => { m[it.state] = (m[it.state] || 0) + 1; return m; }, {});
ok('演示-条数够铺满各栏', demo.length >= 12);
ok('演示-冷静中与到期待决定都有', states.cooling >= 6);
ok('演示-我没买有数据', states.skipped >= 3);
ok('演示-我买了有数据', states.bought >= 2);
ok('演示-回收站有数据', states.trashed >= 1);
ok('演示-id 不重复', new Set(demo.map(i => i.id)).size === demo.length);
ok('演示-分类铺开', new Set(demo.map(i => i.category)).size >= 5);
ok('演示-至少一条没填价格', demo.some(i => !i.price));
ok('演示-截止晚于创建', demo.every(i => i.endTime > i.createTime));
ok('演示-价格与数量已清洗', demo.every(i =>
  i.price === store.sanitizePrice(i.price) && i.qty === store.sanitizeQty(i.qty)));
eq('演示-回收站不进统计', (function () {
  wx.setStorageSync('wishList', demo);
  return store.getInsights().total;
})(), demo.filter(i => i.state !== 'trashed').length);

// ---- 演示数据只写开发版 ----
const demoApi = () => {
  const bag = {};
  return {
    bag,
    getStorageSync: (k) => (k in bag ? bag[k] : ''),
    setStorageSync: (k, v) => { bag[k] = v; }
  };
};
const demoLib = require(path.join(__dirname, '..', 'utils', 'demo.js'));
let api = demoApi();
eq('演示-正式版不写数据', demoLib.maybeSeedDemo('release', api), false);
eq('演示-正式版存储为空', Object.keys(api.bag).length, 0);
api = demoApi();
eq('演示-体验版不写数据', demoLib.maybeSeedDemo('trial', api), false);
eq('演示-体验版存储为空', Object.keys(api.bag).length, 0);
api = demoApi();
eq('演示-开发版写入数据', demoLib.maybeSeedDemo('develop', api), true);
ok('演示-开发版清单非空', api.bag.wishList && api.bag.wishList.length >= 12);
eq('演示-开发版打标记', api.bag.demoSeeded, 1);
eq('演示-重复启动不再写', demoLib.maybeSeedDemo('develop', api), false);
api = demoApi();
api.setStorageSync('wishList', [{ id: 'mine', name: '我自己的', state: 'cooling' }]);
eq('演示-已有清单不覆盖', demoLib.maybeSeedDemo('develop', api), false);
eq('演示-已有清单原样保留', api.bag.wishList.length, 1);

// ================= 成果卡文案 =================
// 卡片是 canvas 画的，像素断言不了；但「说什么话」能测
console.log('\n成果卡：两行文案');
const card = require(path.join(__dirname, '..', 'utils', 'card.js'));
const linesOf = opt => card.buildLines(opt);
const joinTail = opt => linesOf(opt).tail.map(s => s.text).join('');

eq('有金额-首行说人话', linesOf({ hasMoney: true, moneyWhole: '300' }).lead, '没有一时冲动下单');
eq('有金额-次行带钱', joinTail({ hasMoney: true, moneyWhole: '300' }), '300 块还稳稳在兜里~');
eq('有金额-小数照写', joinTail({ hasMoney: true, moneyWhole: '148', moneyDec: '.88' }), '148.88 块还稳稳在兜里~');
eq('万单位不叠「块」', joinTail({ hasMoney: true, moneyWhole: '1.23万' }), '1.23万 还稳稳在兜里~');
eq('亿单位不叠「块」', joinTail({ hasMoney: true, moneyWhole: '2亿' }), '2亿 还稳稳在兜里~');
eq('多件先说件数', joinTail({ hasMoney: true, moneyWhole: '300', qty: 3 }), '3 件共 300 块，都还在兜里~');
eq('一件按单件句', joinTail({ hasMoney: true, moneyWhole: '300', qty: 1 }), '300 块还稳稳在兜里~');
eq('无金额只提钱没动', joinTail({ hasMoney: false }), '钱还稳稳在兜里~');
eq('金额 0 同无金额', joinTail({ hasMoney: false, moneyWhole: '0' }), '钱还稳稳在兜里~');

console.log('\n' + (fail === 0 ? '全部通过' : fail + ' 项失败') + '：' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail === 0 ? 0 : 1);
