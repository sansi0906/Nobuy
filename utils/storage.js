// utils/storage.js —— 纯本地存储层
const KEY = 'wishList';

// 所有写入都走这里：本地空间不足时 setStorageSync 会抛异常，
// 统一兜住并返回 false，让调用方给出提示，而不是静默丢数据。
function write(key, value) {
  try {
    wx.setStorageSync(key, value);
    return true;
  } catch (e) {
    return false;
  }
}

// 存储被写坏时的态度：宁可少显示几条，也不能整页崩。
// 之前 getAll 直接信任存储内容，一条 null 就会让 index 的 refresh 抛错、
// 整栏退化成空态——用户看到的是「数据全没了」。
function getAll() {
  const raw = wx.getStorageSync(KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter(it => it && typeof it === 'object');
}
function getById(id) { return getAll().find(it => it.id === id); }

function add(item) {
  const list = getAll();
  list.push(item);
  return write(KEY, list);
}
function update(id, patch) {
  const list = getAll();
  const idx = list.findIndex(it => it.id === id);
  if (idx < 0) return false;
  list[idx] = Object.assign({}, list[idx], patch);
  return write(KEY, list);
}
// 移入拾遗：把写入结果交回调用方。原来这里吞掉了 update 的返回值，
// 本地空间满时界面照样弹「已移入拾遗」，而那条记录其实还在列表上。
//
// 同时记下进来之前是什么状态。拾遗不是「没发生过」——一条已经忍住的记录被扔进拾遗，
// 它的件数与金额仍要留在成就和「累计省下」里；只有彻底删除才算真的不算。
// 原来直接改成 trashed，统计函数一律只看 state === 'skipped'，于是一删就把成绩扣掉了。
function trash(id) {
  const it = getById(id);
  if (!it) return false;
  const prev = it.state || 'cooling';
  return update(id, {
    state: 'trashed',
    trashedAt: Date.now(),
    // 已经在拾遗里再点一次删除，沿用原来记下的状态，不覆盖成 trashed
    priorState: prev === 'trashed' ? (it.priorState || '') : prev
  });
}
function destroy(id) {
  return write(KEY, getAll().filter(it => it.id !== id));
}
// 清空所有数据：清单、分类、个人资料、引导标记，外加撤销快照。
// 分类与资料被清掉后各自回落到默认值（DEFAULT 分类 / 空昵称头像），
// 引导标记清掉后下次进临案会重新走一遍引导，等价于新装状态。
function clearAll() {
  const ok = write(KEY, []);
  const oldAvatar = (getProfile() || {}).avatar;
  // deckLater 也得清：它存的是「今天待从容过哪些 id」，
  // 记录都删了还留着这些 id，下次进临案会读到一个指向空气的名单。
  [CATEGORY_KEY, FALLBACK_KEY, PROFILE_KEY, UNDO_KEY, ONBOARD_KEY, 'deckLater'].forEach(k => {
    try { wx.removeStorageSync(k); } catch (e) { /* 忽略 */ }
  });
  // 资料记录被清掉了，头像图片文件也一并删掉，否则会留在本地目录里变垃圾
  if (oldAvatar) {
    try { wx.getFileSystemManager().unlinkSync(oldAvatar); } catch (e) { /* 忽略 */ }
  }
  return ok;
}

function getByState(state) {
  return getAll().filter(it => (it.state || 'cooling') === state);
}
function getTrashed() { return getAll().filter(it => it.state === 'trashed'); }
function clearTrashed() {
  return write(KEY, getAll().filter(it => it.state !== 'trashed'));
}

// 统计时该把它算成什么状态。
// 拾遗只影响「看不看得到」，不影响「算不算」：移入拾遗前已经记住／已买的，仍按原状态计入。
// 彻底删除（destroy / clearTrashed）后记录不在库里，自然不再计入。
// 老数据没有 priorState，按 trashed 处理，行为和以前一样。
function countedState(it) {
  const s = (it && it.state) || 'cooling';
  if (s === 'trashed') {
    const p = it.priorState;
    if (p === 'skipped' || p === 'bought') return p;
  }
  return s;
}

// 统计：忍住件数、已买件数、忍住的总金额
function getStats() {
  const all = getAll();
  let skipped = 0, bought = 0, saved = 0;
  all.forEach(it => {
    const s = countedState(it);
    if (s === 'skipped') {
      skipped++;
      saved += validPrice(it.price) * qtyOf(it);
    } else if (s === 'bought') {
      bought++;
    }
  });
  return { skipped, bought, saved, total: all.length };
}

// ---- 数量：默认 1 件，允许 1~99 ----
const MAX_QTY = 99;
function qtyOf(it) {
  const n = parseInt(it && it.qty, 10);
  if (!isFinite(n) || n < 1) return 1;
  return n > MAX_QTY ? MAX_QTY : n;
}
function sanitizeQty(raw) {
  const n = parseInt(raw, 10);
  if (!isFinite(n) || n < 1) return 1;
  return n > MAX_QTY ? MAX_QTY : n;
}

// ---- 金额：输入清洗与展示格式 ----
const MAX_PRICE = 9999999;   // 单件价格上限：约一千万

// 输入框实时清洗：只留数字和一个小数点，整数最多 7 位，小数最多 2 位
function cleanPriceInput(raw) {
  let s = String(raw == null ? '' : raw).replace(/[^\d.]/g, '');
  const dot = s.indexOf('.');
  if (dot >= 0) {
    s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
  }
  const parts = s.split('.');
  const int = (parts[0] || '').slice(0, 7);
  if (parts.length === 1) return int;
  return int + '.' + parts[1].slice(0, 2);
}

// 转成可入库的数字；非法或超上限的按上限截断
function sanitizePrice(raw) {
  const n = Number(cleanPriceInput(raw));
  if (!isFinite(n) || n <= 0) return 0;
  return Math.min(n, MAX_PRICE);
}

// 统计时只认这个范围内的价格，历史脏数据直接忽略
function validPrice(v) {
  const n = Number(v);
  if (!isFinite(n) || n <= 0 || n > MAX_PRICE) return 0;
  return n;
}

// 展示：万 / 亿 缩写，万以下带千分位；离谱的历史脏值不硬算
function formatMoney(v) {
  const n = Number(v);
  if (!isFinite(n) || n <= 0) return '0';
  if (n > 1e9) return '—';          // 十亿以上视为异常数据，不展示
  if (n >= 100000000) return trimNum(n / 100000000) + '亿';
  if (n >= 10000) return trimNum(n / 10000) + '万';
  // 换算成整分再拆整数与小数：均值这类除以得来的数可能是 1.995，
  // 用 (n - 整数) * 100 会因浮点误差舍入到 100，显示成「1.100」
  const cents = Math.round(n * 100);
  const int = Math.floor(cents / 100);
  const dec = cents % 100;
  const intText = String(int).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dec > 0 ? intText + '.' + (dec < 10 ? '0' + dec : dec) : intText;
}

// 缩写时向下取两位，避免 99.99 万被显示成 100 万
function trimNum(n) {
  return String(Math.floor(n * 100) / 100);
}

function createId() {
  return Date.now() + '_' + Math.random().toString(36).slice(2, 6);
}

const DURATIONS = [
  { label: '24 小时', hours: 24 },
  { label: '3 天',    hours: 72 },
  { label: '7 天',    hours: 168 },
  { label: '15 天',   hours: 360 }
];

function formatCountdown(endTime, now) {
  now = now || Date.now();
  // 坏备份里的 endTime 可能不是数字，减法出 NaN 会直接显示「还剩 NaN 小时」；
  // 认不出时间就当已到期，让用户去决定，比挂一个 NaN 好
  const t = Number(endTime);
  if (!isFinite(t)) return { phase: 'expired', text: '冷静期已过' };
  const diff = t - now;
  if (diff <= 0) {
    const d = Math.floor(-diff / 86400000);
    return {
      phase: 'expired',
      text: d > 0 ? '冷静期已过 ' + d + ' 天' : '冷静期已过'
    };
  }
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  // 不足一小时不能说「还剩 0 小时」——那听起来像已经过期了
  const text = d > 0 ? '还剩 ' + d + ' 天 ' + h + ' 小时'
    : (h > 0 ? '还剩 ' + h + ' 小时' : '还剩不到 1 小时');
  return { phase: 'counting', text };
}

// 冷静了多久：卡片上那格「冷静了」的值。
// 不足一天按小时说，否则记下五分钟就写「1 天」，与事实差得远。
function formatHoldText(fromTs, toTs) {
  const from = Number(fromTs);
  const to = Number(toTs);
  // 两头时间有一个认不出来，就宁可不写：原来 from 会回落成 to，
  // 差值变成 0 再被抬成「1 分钟」，等于替用户编了一个不存在的时长。
  if (!isFinite(from) || !isFinite(to) || to <= 0) return '—';
  const diff = Math.max(0, to - from);
  const days = Math.floor(diff / DAY_MS);
  if (days >= 1) return days + ' 天';
  const hours = Math.floor(diff / 3600000);
  if (hours >= 1) return hours + ' 小时';
  // 不足 1 小时不写「N 分钟」：记下五分钟就放下，卡片上「冷静了 5 分钟」
  // 读着像自嘲，也容易让人以为程序在偷笑。
  return '不到 1 小时';
}

function formatDateTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = n => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

// ---- 文本截断：按「字」算，不按 UTF-16 码元 ----
// 直接 slice 会把 emoji 从中间劈开，落库后变成半个代理项（显示成 �）；
// 用 Array.from 按码点切，6 个字就是 6 个字，emoji 也算一个。
function clipText(raw, max) {
  const chars = Array.from(String(raw == null ? '' : raw));
  return chars.length <= max ? chars.join('') : chars.slice(0, max).join('');
}
function textLength(raw) {
  return Array.from(String(raw == null ? '' : raw)).length;
}

// ---- 分类 ----
const CATEGORY_KEY = 'categories';
const DEFAULT_CATEGORIES = ['数码', '服饰', '家居', '美妆', '食品', '书籍', '出行', '其他'];
const FALLBACK_CATEGORY = '其他';      // 出厂时的兜底桶名，只在没改过名时用
const FALLBACK_KEY = 'fallbackCategory';
const MAX_CATEGORIES = 20;
const MAX_CATEGORY_NAME = 6;

// 兜底桶（「其他」）是可以改名的。改过名之后，删分类迁过去的记录必须落在新名字上，
// 否则会写回一个分类列表里根本不存在的「其他」，那一栏从此改不动也删不掉。
// 所以桶名单独存一份，默认仍是「其他」。
function getFallback() {
  try {
    const saved = wx.getStorageSync(FALLBACK_KEY);
    if (typeof saved === 'string' && saved) return saved;
  } catch (e) { /* 读不到就用出厂名 */ }
  return FALLBACK_CATEGORY;
}

function getCategories() {
  const saved = wx.getStorageSync(CATEGORY_KEY);
  if (Array.isArray(saved) && saved.length > 0) return saved.slice();
  return DEFAULT_CATEGORIES.slice();
}

function saveCategories(list) {
  write(CATEGORY_KEY, list);
  return list;
}

function addCategory(rawName) {
  const name = clipText(String(rawName || '').trim(), MAX_CATEGORY_NAME);
  if (!name) return { ok: false, reason: 'empty' };
  const list = getCategories();
  if (list.indexOf(name) >= 0) return { ok: false, reason: 'exists' };
  if (list.length >= MAX_CATEGORIES) return { ok: false, reason: 'full' };
  list.push(name);
  saveCategories(list);
  return { ok: true, name };
}

function renameCategory(oldName, rawNew) {
  const newName = clipText(String(rawNew || '').trim(), MAX_CATEGORY_NAME);
  if (!newName) return { ok: false, reason: 'empty' };
  if (newName === oldName) return { ok: true, name: newName };
  const list = getCategories();
  if (list.indexOf(oldName) < 0) return { ok: false, reason: 'missing' };
  if (list.indexOf(newName) >= 0) return { ok: false, reason: 'exists' };
  saveCategories(list.map(n => (n === oldName ? newName : n)));
  // 改的是兜底桶：桶名跟着走，之后删分类时迁过来的记录才不会落到一个不存在的名字上
  const wasFallback = oldName === getFallback();
  if (wasFallback) write(FALLBACK_KEY, newName);
  const all = getAll();
  let changed = false;
  all.forEach(it => {
    if ((it.category || (wasFallback ? oldName : getFallback())) === oldName) {
      it.category = newName; changed = true;
    }
  });
  if (changed) write(KEY, all);
  return { ok: true, name: newName };
}

function deleteCategory(name) {
  const fb = getFallback();
  if (!name || name === fb) return { ok: false, reason: 'fallback' };
  const list = getCategories();
  if (list.indexOf(name) < 0) return { ok: false, reason: 'missing' };
  const all = getAll();
  let moved = 0;
  all.forEach(it => {
    if ((it.category || fb) === name) { it.category = fb; moved++; }
  });
  const next = list.filter(n => n !== name);
  // 有记录要迁过去，兜底桶就必须在列表里——老备份或手工改过的分类可能缺这一项。
  // 只在真要迁的时候补，平时读分类不动用户的数据。
  if (moved > 0 && next.indexOf(fb) < 0 && next.length < MAX_CATEGORIES) next.push(fb);
  saveCategories(next);
  if (moved > 0) write(KEY, all);
  return { ok: true, moved };
}

function countByCategory(name) {
  return getAll().filter(it =>
    (it.state || 'cooling') !== 'trashed' && (it.category || getFallback()) === name
  ).length;
}

// ---- 连续天数与成就 ----
const DAY_MS = 86400000;

function dayKey(ts) {
  const d = new Date(ts);
  const pad = n => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function dayNum(key) {
  const p = key.split('-').map(Number);
  return Math.round(new Date(p[0], p[1] - 1, p[2]).getTime() / DAY_MS);
}

// 决策时间：新数据用 decidedAt，老数据退化用 endTime / createTime
// 老数据若 endTime 还在未来（倒计时未走完就点了「我没买」），
// 不能把它算到未来某一天，退回 createTime。
function decidedTs(it) {
  const now = Date.now();
  const ts = it.decidedAt || it.endTime || it.createTime || 0;
  if (ts > now) return it.createTime || ts;
  return ts;
}

// 连续忍住：按“我没买”的决策日期算，断一天不清零最长记录
function getStreak() {
  const days = {};
  getAll().forEach(it => {
    if (countedState(it) !== 'skipped') return;
    const ts = decidedTs(it);
    if (ts) days[dayNum(dayKey(ts))] = true;
  });

  const sorted = Object.keys(days).map(Number).sort((a, b) => a - b);
  let longest = 0, run = 0, prev = null;
  sorted.forEach(n => {
    run = (prev !== null && n === prev + 1) ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = n;
  });

  const today = dayNum(dayKey(Date.now()));
  let current = 0;
  let cursor = days[today] ? today : (days[today - 1] ? today - 1 : null);
  while (cursor !== null && days[cursor]) { current++; cursor--; }
  if (current > longest) longest = current;
  return { current, longest };
}

// 本月战绩
function getMonthStats(now) {
  now = now || Date.now();
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  let skipped = 0, saved = 0;
  getAll().forEach(it => {
    if (countedState(it) !== 'skipped') return;
    if (decidedTs(it) < start) return;
    skipped++;
    saved += validPrice(it.price) * qtyOf(it);
  });
  return { skipped, saved };
}

// 三个维度：忍住件数 / 省下金额 / 最长连续天数
// glyph 是印在印章里的字，用来区分维度
const ACHIEVEMENT_GROUPS = [
  { key: 'skip',   name: '忍住', glyph: '忍', unit: '件', coinPrefix: '',  targets: [1, 10, 20, 30, 50, 100, 200, 500, 1000] },
  { key: 'save',   name: '省下', glyph: '省', unit: '元', coinPrefix: '',  targets: [100, 300, 500, 1000, 2000, 5000, 8000, 10000, 15000] },
  { key: 'streak', name: '坚持', glyph: '恒', unit: '天', coinPrefix: '',  targets: [7, 14, 21, 28, 60, 90, 120, 365, 730] }
];

// 个别档位不按「天」显示：730 天读作 2 年
const ACHIEVEMENT_LABELS = {
  streak_730: { coinText: '2', unitText: '年', name: '坚持 2 年' }
};

// 暂时隐藏的维度：成就页只讲「忍住多少件」「省下多少钱」。
// 数据与插画都保留，改这里一行就能把「坚持」放回来。
const HIDDEN_GROUPS = ['streak'];


const METRIC_OF = { skip: 'skipped', save: 'saved', streak: 'streak' };

function buildAchievements() {
  const stats = getStats();
  const streak = getStreak();
  const values = { skipped: stats.skipped, saved: Math.round(stats.saved), streak: streak.longest };

  return ACHIEVEMENT_GROUPS.filter(group => HIDDEN_GROUPS.indexOf(group.key) < 0).map(group => {
    const value = values[METRIC_OF[group.key]] || 0;
    const items = group.targets.map(target => {
      const unlocked = value >= target;
      const aid = group.key + '_' + target;
      const label = ACHIEVEMENT_LABELS[aid] || {};
      return {
        id: aid,
        badge: '/images/badges/' + aid + '.png',
        name: label.name || (group.name + ' ' + target + ' ' + group.unit),
        desc: group.key === 'streak'
          ? '连续 ' + target + ' 天都有忍住'
          : '累计' + group.name + ' ' + target + ' ' + group.unit,
        coinText: label.coinText || (group.coinPrefix + target),
        compact: String(target).length >= 4,
        // 按字符数分档字号，避免 3、4 位数挤到印章外圈
        numClass: String(target).length >= 4 ? 'seal-num-4'
          : (String(target).length === 3 ? 'seal-num-3' : 'seal-num-2'),
        glyph: group.glyph,
        unitText: label.unitText || group.unit,
        unlocked,
        percent: Math.max(0, Math.min(100, Math.round((value / target) * 100))),
        // 5 位数进度（如 1200/15000）太长，只留分母
        progressText: unlocked ? '' : (value + '/' + target)
      };
    });
    // 全部印章常驻展示，灰色代表未点亮
    const display = items;

    return {
      key: group.key,
      name: group.name,
      glyph: group.glyph,
      unit: group.unit,
      items,
      display,
      unlockedCount: items.filter(i => i.unlocked).length,
      lockedCount: items.filter(i => !i.unlocked).length,
      total: items.length
    };
  });
}

function getAchievementGroups() {
  return buildAchievements();
}

function getAchievements() {
  return buildAchievements().reduce((acc, g) => acc.concat(g.items), []);
}

// ---- 用户本地资料 & 默认偏好 ----
const PROFILE_KEY = 'userProfile';
const DEFAULT_PROFILE = { avatar: '', nickname: '', gender: '', defaultDuration: 1 };
function getProfile() {
  const saved = wx.getStorageSync(PROFILE_KEY);
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return Object.assign({}, DEFAULT_PROFILE);
  return Object.assign({}, DEFAULT_PROFILE, saved);
}
function saveProfile(patch) {
  const next = Object.assign({}, getProfile(), patch);
  const ok = write(PROFILE_KEY, next);
  return ok ? next : null;
}

// ---- 撤销：刚刚记为「我没买」的快照 ----
// 注意：撤销条这个交互已被否决，这组接口目前没有界面调用方，
// 只保留能力（导入/清空时仍要清掉快照）。若确定不做，可连同测试一起删。
const UNDO_KEY = 'lastSkipUndo';
const UNDO_TTL = 10 * 60 * 1000;   // 10 分钟内可撤销

function saveSkipUndo(snapshot) {
  write(UNDO_KEY, Object.assign({}, snapshot, { at: Date.now() }));
}
function takeSkipUndo() {
  let data = null;
  try { data = wx.getStorageSync(UNDO_KEY); } catch (e) { data = null; }
  if (!data || !data.id || !data.at) return null;
  if (Date.now() - data.at > UNDO_TTL) { clearSkipUndo(); return null; }
  return data;
}
function clearSkipUndo() {
  try { wx.removeStorageSync(UNDO_KEY); } catch (e) { /* 忽略 */ }
}

// ---- 备份：纯本地文本（NOBUY1: 前缀），可转发成 .json 文件 ----
const BACKUP_PREFIX = 'NOBUY1:';
const ONBOARD_KEY = 'onboardDone';
const VALID_STATES = ['cooling', 'skipped', 'bought', 'trashed'];

// 头像本地存的是文件路径（wxfile://usr/...），换设备就失效了，
// 所以要连同图片本身 base64 打进备份；超过 3MB 的不塞（微信头像通常几十 KB，
// 留 3MB 是为了让用户自己裁的高清头像也能带走，base64 后约 4MB，仍在可传范围）
const AVATAR_MAX_BYTES = 3 * 1024 * 1024;

function avatarToPayload(path) {
  if (!path) return null;
  try {
    const fs = wx.getFileSystemManager();
    const stat = fs.statSync(path);
    if (!stat || stat.size > AVATAR_MAX_BYTES) return null;
    const m = String(path).match(/\.(png|jpe?g|webp)$/i);
    const ext = m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'png';
    const data = fs.readFileSync(path, 'base64');
    return data ? { ext, data } : null;
  } catch (e) {
    return null;   // 文件已不在了，导出时就不带头像，不影响其他数据
  }
}

// 把备份里的头像写回本地文件，返回新的本地路径；失败返回 ''
function payloadToAvatar(avatar) {
  if (!avatar || typeof avatar !== 'object' || !avatar.data) return '';
  try {
    const fs = wx.getFileSystemManager();
    const name = `avatar-${Date.now()}.${avatar.ext || 'png'}`;
    const filePath = `${wx.env.USER_DATA_PATH}/${name}`;
    fs.writeFileSync(filePath, avatar.data, 'base64');
    return filePath;
  } catch (e) {
    return '';
  }
}

function exportBackup() {
  const profile = getProfile();
  const payload = {
    v: 1,
    at: Date.now(),
    app: 'nobuy',
    wishList: getAll(),
    categories: getCategories(),
    // 兜底桶改过名的话也要带走，否则恢复后「其他」那一栏认不出来
    fallback: getFallback(),
    profile,
    onboardDone: !!wx.getStorageSync(ONBOARD_KEY),
    avatar: avatarToPayload(profile.avatar)   // { ext, data(base64) } 或 null
  };
  return BACKUP_PREFIX + JSON.stringify(payload);
}

// 只解析不写入：导入前先拿摘要给用户看，避免点下去才发现是一份坏数据
function parseBackup(text) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, reason: 'empty' };
  const body = raw.indexOf(BACKUP_PREFIX) === 0 ? raw.slice(BACKUP_PREFIX.length) : raw;
  let data;
  try { data = JSON.parse(body); } catch (e) { return { ok: false, reason: 'format' }; }
  if (!data || typeof data !== 'object' || !Array.isArray(data.wishList)) {
    return { ok: false, reason: 'format' };
  }
  const bad = data.wishList.filter(it => !it || typeof it !== 'object' || !it.id || !it.name);
  if (bad.length > 0) return { ok: false, reason: 'items' };
  // id 重复会让两条记录共用一个身份：getById 只认第一条，后来那条再也改不动、删不掉。
  // 备份可能是手改的、也可能是几次合并拼出来的，不能指望它自己干净，重复的换发新身份。
  const seen = Object.create(null);
  let dupIds = 0;
  const list = data.wishList.map(it => {
    const item = Object.assign({}, it, {
      state: VALID_STATES.indexOf(it.state) >= 0 ? it.state : 'cooling'
    });
    let id = String(item.id);
    if (seen[id]) {
      id = createId();
      while (seen[id]) id = createId();
      dupIds++;
    }
    item.id = id;
    seen[id] = true;
    // 时间字段必须是有限数字：字符串、null、NaN 都会让倒计时与排序失去意义。
    // 缺 createTime 用此刻补；缺 endTime 按默认 24 小时冷静期补，至少不会永远卡在「还剩」。
    const created = Number(item.createTime);
    item.createTime = isFinite(created) && created > 0 ? created : Date.now();
    const end = Number(item.endTime);
    item.endTime = isFinite(end) && end > 0 ? end : item.createTime + 86400000;
    return item;
  });
  const categories = Array.isArray(data.categories)
    ? data.categories.filter(c => typeof c === 'string' && c.trim()).slice(0, MAX_CATEGORIES)
    : [];
  // 老备份没有 fallback 字段，按出厂名处理；有就跟着带回来
  const fallback = (typeof data.fallback === 'string' && data.fallback.trim())
    ? clipText(data.fallback.trim(), MAX_CATEGORY_NAME)
    : FALLBACK_CATEGORY;
  return {
    ok: true,
    at: typeof data.at === 'number' ? data.at : 0,
    count: list.length,
    cooling: list.filter(it => it.state === 'cooling').length,
    trashed: list.filter(it => it.state === 'trashed').length,
    decided: list.filter(it => it.state === 'skipped' || it.state === 'bought').length,
    categoryCount: categories.length,
    dupIds,
    data: {
      wishList: list,
      categories,
      fallback,
      profile: data.profile,
      onboardDone: !!data.onboardDone,
      // 头像图片本身；老备份没有这个字段时返回 null，退回按路径处理
      avatar: (data.avatar && typeof data.avatar === 'object' && data.avatar.data)
        ? { ext: String(data.avatar.ext || 'png'), data: String(data.avatar.data) }
        : null
    }
  };
}

function importBackup(text) {
  const parsed = parseBackup(text);
  if (!parsed.ok) return parsed;
  const { data } = parsed;
  if (!write(KEY, data.wishList)) return { ok: false, reason: 'quota' };
  // 分类是整体替换，不是「有就写、没有就留着」：
  // 备份里分类为空，说明备份那台机器就只剩默认分类，恢复后就该是默认分类，
  // 不能把上一台机器的自定义分类留在原地冒充「已恢复」。
  // 兜底桶单独存一份：先写它，再把列表补齐，删分类时才有地方落。
  const fb = data.fallback || FALLBACK_CATEGORY;
  write(FALLBACK_KEY, fb);
  const cats = Array.isArray(data.categories) && data.categories.length
    ? data.categories.slice()
    : DEFAULT_CATEGORIES.slice();
  write(CATEGORY_KEY, cats);
  if (data.profile && typeof data.profile === 'object') {
    // 同理，资料整层替换 + 缺省值补齐。原来用 Object.assign 合并，
    // 备份里没带的字段（比如 gender）会留着旧值，跨设备恢复就不干净了。
    const merged = Object.assign(
      { avatar: '', nickname: '', gender: '', defaultDuration: 1 },
      data.profile
    );
    // 头像优先用备份里的图片还原成本地文件（换设备也能带回）；
    // 老备份没有图片数据时，退回去校验原路径在本机还在不在，不在就清空，不留破路径
    const restored = payloadToAvatar(data.avatar);
    let avatar = restored || merged.avatar || '';
    if (!restored && avatar && typeof wx.getFileSystemManager === 'function') {
      try { wx.getFileSystemManager().accessSync(avatar); } catch (e) { avatar = ''; }
    }
    if (restored && merged.avatar && merged.avatar !== restored) {
      try { wx.getFileSystemManager().unlinkSync(merged.avatar); } catch (e) { /* 忽略 */ }
    }
    merged.avatar = avatar;
    write(PROFILE_KEY, merged);
  }
  if (data.onboardDone) write(ONBOARD_KEY, true);
  // 旧数据被整层替换，撤销快照指向的记录已经不存在了，必须一起清掉
  clearSkipUndo();
  // dupIds 必须回传：mine.js 靠它提示「N 条编号重复已换新」，
  // 之前这里只回 count，那句提示永远不会出现。
  return { ok: true, count: parsed.count, dupIds: parsed.dupIds || 0 };
}

// ---- 消费分析（v1.2.5）：全部在本地算，不上传 ----
// 分类偏好、金额分布、大促临近、画像，四个维度都从这里出。

// 一年里几个固定的消费节点，只用来算「还有几天」和「上次大促记了几件」
const PROMOS = [
  { name: '年货节',    month: 1,  day: 10 },
  { name: '情人节',    month: 2,  day: 14 },
  { name: '三八节',    month: 3,  day: 8 },
  { name: '520',       month: 5,  day: 20 },
  { name: '618',       month: 6,  day: 18 },
  { name: '99 划算节', month: 9,  day: 9 },
  { name: '双 11',     month: 11, day: 11 },
  { name: '双 12',     month: 12, day: 12 }
];

// 冲动集中在大促前几天到大促当天，统计窗口按这个来
const PROMO_BEFORE = 2;
const PROMO_AFTER = 1;

const AMOUNT_BUCKETS = [
  { label: '100 以下',  min: 0,    max: 100 },
  { label: '100–499',   min: 100,  max: 500 },
  { label: '500–999',   min: 500,  max: 1000 },
  { label: '1000–2999', min: 1000, max: 3000 },
  { label: '3000 以上', min: 3000, max: Infinity }
];

// 少于 3 条不画像：样本太少，说什么都像瞎猜
const PERSONA_MIN = 3;

function startOfToday(now) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function promoTime(p, year) {
  return new Date(year, p.month - 1, p.day).getTime();
}

// 今天之后最近的一个大促，以及刚过去的那个
function getPromoInfo(now) {
  now = now || Date.now();
  const today = startOfToday(now);
  const year = new Date(today).getFullYear();
  const pool = [];
  [year - 1, year, year + 1].forEach(y => {
    PROMOS.forEach(p => pool.push({ name: p.name, at: promoTime(p, y) }));
  });
  pool.sort((a, b) => a.at - b.at);

  const next = pool.filter(p => p.at >= today)[0] || pool[pool.length - 1];
  const passed = pool.filter(p => p.at < today);
  const last = passed.length ? passed[passed.length - 1] : null;
  const days = Math.max(0, Math.round((next.at - today) / DAY_MS));
  return { next: { name: next.name, at: next.at, days }, last };
}

function promoNote(days) {
  if (days <= 0) return '就是今天，想买的先记下来，别急着下单。';
  if (days <= 7) return '大促就在眼前，让冷静期先替你等一等。';
  if (days <= 30) return '大促不远了，提前想清楚到底要什么。';
  return '离大促还早，正好把冲动放一放。';
}

function getInsights(now) {
  now = now || Date.now();
  // 分类偏好和件数口径跟 getStats 一致：移入拾遗但已经记住的，仍算一件
  const all = getAll().filter(it => countedState(it) !== 'trashed');
  const stats = getStats();
  const monthStats = getMonthStats(now);
  const total = all.length;

  // 分类偏好：件数优先，件数相同看金额
  const map = {};
  // 没填价格的记录也计入「记下件数」，但金额类统计（平均/分桶）只算有价的那几笔，
  // 否则一条 ¥0 会把「平均每笔」拉低、还会被算进「100 以下」桶
  let pricedCount = 0;
  let sum = 0, max = 0;
  all.forEach(it => {
    const name = it.category || getFallback();
    const amount = validPrice(it.price) * qtyOf(it);
    const o = map[name] || (map[name] = { name, count: 0, amount: 0 });
    o.count++;
    o.amount += amount;
    sum += amount;
    if (amount > 0) pricedCount++;
    if (amount > max) max = amount;
  });
  const categories = Object.keys(map).map(k => map[k]).sort((a, b) =>
    (b.count - a.count) || (b.amount - a.amount)
  );
  categories.forEach(c => {
    c.share = total ? Math.round((c.count / total) * 100) : 0;
    c.amountText = formatMoney(c.amount);
  });
  const topCat = categories[0] || null;

  // 金额分布：只统计有价格的记录，占比也按有价笔数算，五档加起来正好 100%
  const buckets = AMOUNT_BUCKETS.map(b => ({ label: b.label, count: 0, share: 0 }));
  all.forEach(it => {
    const amount = validPrice(it.price) * qtyOf(it);
    if (amount <= 0) return;
    const idx = AMOUNT_BUCKETS.findIndex(b => amount >= b.min && amount < b.max);
    if (idx >= 0) buckets[idx].count++;
  });
  buckets.forEach(b => { b.share = pricedCount ? Math.round((b.count / pricedCount) * 100) : 0; });

  // 时间惯性：周末 / 深夜
  let weekend = 0, night = 0;
  all.forEach(it => {
    if (!it.createTime) return;
    const d = new Date(it.createTime);
    const wd = d.getDay();
    if (wd === 0 || wd === 6) weekend++;
    const h = d.getHours();
    if (h >= 22 || h < 3) night++;
  });

  // 大促：下一个还有几天 + 上一个窗口里记了几件
  const promo = getPromoInfo(now);
  let lastCount = 0, lastAmount = 0;
  if (promo.last) {
    const from = promo.last.at - PROMO_BEFORE * DAY_MS;
    const to = promo.last.at + PROMO_AFTER * DAY_MS;
    all.forEach(it => {
      const ts = it.createTime || 0;
      if (ts < from || ts > to) return;
      lastCount++;
      lastAmount += validPrice(it.price) * qtyOf(it);
    });
  }

  // 画像：时间惯性 × 分类集中度 × 金额档
  const enough = total >= PERSONA_MIN;
  const avg = pricedCount ? sum / pricedCount : 0;
  const weekendRatio = total ? weekend / total : 0;
  const nightRatio = total ? night / total : 0;
  const catTag = topCat && topCat.share >= 30 ? (topCat.name + ' ' + topCat.share + '%') : (categories.length + ' 个分类');
  const moneyTag = !pricedCount ? '未填价格'
    : (avg < 100 ? '小额为主' : (avg < 500 ? '中额为主' : '大额为主'));
  // 标题只说时间，标签说分类/金额/件数，避免同一句话说两遍
  const personaTitle = weekendRatio >= 0.5 ? '周末最容易心动'
    : (nightRatio >= 0.4 ? '深夜最容易心动' : '心动没有固定时间');
  const monthStart = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1).getTime();
  const monthRecorded = all.filter(it => (it.createTime || 0) >= monthStart).length;
  // 画像的正文按「分类 → 金额 → 时间」三句说，短句、不带分号，别读成报表
  const catLine = topCat
    ? '你记下的 ' + total + ' 件里，' + topCat.name + '有 ' + topCat.count + ' 件，占 ' + topCat.share + '%。'
    : '你记下的 ' + total + ' 件分布得比较平均。';
  const moneyLine = pricedCount
    ? '平均一件 ¥' + formatMoney(avg) + '，最贵的一件 ¥' + formatMoney(max) + '。'
    : '';
  const timeLine = weekendRatio >= 0.5 ? '周末是你最容易起念头的时候。'
    : (nightRatio >= 0.4 ? '夜里是你最容易起念头的时候。' : '');
  const persona = {
    enough,
    need: Math.max(0, PERSONA_MIN - total),
    title: personaTitle,
    tags: [catTag, moneyTag, '共 ' + total + ' 件'],
    line: enough ? catLine + moneyLine + timeLine : ''
  };

  return {
    total,
    skipped: stats.skipped,
    saved: stats.saved,
    savedText: formatMoney(stats.saved),
    avgText: formatMoney(avg),
    maxText: formatMoney(max),
    categories: categories.slice(0, 5),
    totalCategories: categories.length,
    priced: pricedCount,
    buckets,
    promo: {
      name: promo.next.name,
      days: promo.next.days,
      note: promoNote(promo.next.days),
      last: promo.last
        ? { name: promo.last.name, count: lastCount, amountText: formatMoney(lastAmount) }
        : null
    },
    persona,
    month: { recorded: monthRecorded, skipped: monthStats.skipped, saved: monthStats.saved }
  };
}

// 到期待决：几件、最久过了几天。临案浮卡和各 tab 的提示条共用这个口径
function getDueInfo(now) {
  now = now || Date.now();
  const expired = getAll()
    .filter(it => (it.state || 'cooling') === 'cooling' && now > it.endTime)
    .sort((a, b) => a.endTime - b.endTime);
  const days = expired.length ? Math.floor((now - expired[0].endTime) / DAY_MS) : 0;
  return { count: expired.length, days };
}

module.exports = {
  getAll, getById, add, update, trash, destroy, clearAll,
  getByState, getTrashed, getStats, clearTrashed, countedState,
  getDueInfo,
  createId, DURATIONS,
  formatCountdown, formatDateTime, formatHoldText,
  getProfile, saveProfile,
  saveSkipUndo, takeSkipUndo, clearSkipUndo,
  exportBackup, importBackup, parseBackup,
  getCategories, saveCategories, addCategory, renameCategory, deleteCategory, countByCategory, getFallback,
  DEFAULT_CATEGORIES, FALLBACK_CATEGORY, MAX_CATEGORY_NAME, MAX_CATEGORIES,
  getStreak, getMonthStats, getAchievements, getAchievementGroups, ACHIEVEMENT_GROUPS,
  getInsights, getPromoInfo, PROMOS, AMOUNT_BUCKETS,
  MAX_PRICE, MAX_QTY, qtyOf, sanitizeQty,
  cleanPriceInput, sanitizePrice, validPrice, formatMoney,
  clipText, textLength
};
