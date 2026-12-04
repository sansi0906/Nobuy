const theme = require('../../utils/theme.js');
// pages/index/index.js
const store = require('../../utils/storage.js');
const card = require('../../utils/card.js');

const ADD_DAYS = 3;
const DAY_MS = 86400000;

function dateText(ts) {
  const d = new Date(ts);
  const pad = n => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

const ONBOARD_KEY = 'onboardDone';
// 「待从容」过的到期件：只按自然日记一天，过零点自然失效
const DECK_LATER_KEY = 'deckLater';

function readDeckLater() {
  const today = dateText(Date.now());
  try {
    const raw = wx.getStorageSync(DECK_LATER_KEY);
    if (raw && raw.date === today && Array.isArray(raw.ids)) {
      const map = {};
      raw.ids.forEach((id) => { map[id] = 1; });
      return map;
    }
  } catch (e) { /* 存储异常就当没记过 */ }
  return {};
}

function writeDeckLater(map) {
  try {
    wx.setStorageSync(DECK_LATER_KEY, {
      date: dateText(Date.now()),
      ids: Object.keys(map || {})
    });
  } catch (e) { /* 写不进去也不该影响操作 */ }
}

Page(theme.mixin({
  data: {
    tab: 'cooling',
    tabs: [
      { key: 'cooling', label: '静置' },
      { key: 'skipped', label: '留待来日' },
      { key: 'bought',  label: '遂了心意' }
    ],
    list: [],          // 当前栏全部记录
    displayList: [],   // 实际渲染的一页
    shown: 5,          // 首屏 5 条，触底再 +5
    showTopBtn: false, // 已翻过一页且不在顶部时才出现「回到顶部」
    counts: { cooling: 0, skipped: 0, bought: 0 },
    pendingCount: 0,
    // 到期浮动卡：一件一张，左右滑动切换，操作完少一张
    deck: [], deckCurrent: null, deckAt: 0,
    deckVisible: false, deckX: 0, deckRot: 0, deckDragging: false,
    profile: { nickname: '' },
    emptyTitle: '',
    monthSkipped: 0,
    monthSavedText: '0',
    showResultBar: false,
    showOnboard: false,
    openId: '',
    cardVisible: false, cardPath: '', cardReady: false,
    listSig: '',
    timer: null
  },

  onShow() {
    this._scrollTop = 0;
    this._deckDismissed = null;   // 每次回到前台重新按「今天」读一次，跨零点自动作废
    this._deckExit = false;       // 甩出动画没走完就切后台，回来别再补一次「待从容」
    // 手势可能在后台被中断，回前台先把浮卡归位
    this.setData({ deckX: 0, deckRot: 0, deckDragging: false });
    this.checkOnboard();     // 先定引导层状态，避免和过期提示叠在一起
    // 开屏强提示：有过期件时先把人放回「静置」栏，到点清单就在第一屏
    if (!this._dueJumpDone) {
      this._dueJumpDone = true;
      const now = Date.now();
      const hasDue = store.getAll().some(it =>
        (it.state || 'cooling') === 'cooling' && now > it.endTime);
      if (hasDue && this.data.tab !== 'cooling') this.setData({ tab: 'cooling' });
    }
    this.refresh();
    // 从其他 tab 的到期条点过来：把浮卡重新叫出来（等同点庭前那条橙条）
    const app = getApp();
    if (app && app.globalData && app.globalData.deckReopen) {
      app.globalData.deckReopen = false;
      this.deckReopen();
    }
    this.setData({ profile: store.getProfile() });
    if (this.data.timer) clearInterval(this.data.timer);
    const timer = setInterval(() => this.refresh(), 30000);
    this.setData({ timer });
  },
  onHide() {
    if (this.data.timer) clearInterval(this.data.timer);
    if (this.data.cardVisible) this.setData({ cardVisible: false });
  },

  // 回到顶部
  scrollTop() {
    this._scrollTop = 0;
    if (this.data.showTopBtn) this.setData({ showTopBtn: false });
    wx.pageScrollTo({ scrollTop: 0, duration: 240 });
  },

  // 记录滚动位置，并据此决定「回到顶部」是否露出
  onPageScroll(e) {
    this._scrollTop = e.scrollTop || 0;
    this.syncTopBtn();
  },

  syncTopBtn() {
    // 条件：加载超过 5 条，且清单本身已经向上滑过屏幕顶端（首屏那一段看不见了）
    const top = this._listTop;
    // 兜底：量距失败或时机不对时不要算出负数，否则回到顶部会常亮
    const limit = Math.max(typeof top === 'number' ? top - 8 : 200, 80);
    const show = this.data.displayList.length > 5 && (this._scrollTop || 0) > limit;
    if (show !== this.data.showTopBtn) this.setData({ showTopBtn: show });
  },

  // 量一次清单相对页面顶端的位置，首屏高度各机型不同，不能写死
  measureListTop() {
    const q = wx.createSelectorQuery();
    q.select('.list-wrap').boundingClientRect();
    q.selectViewport().scrollOffset();      // 和滚动位置同一次查询，避免拿到错位的基准
    q.exec((res) => {
      const rect = res && res[0];
      const vp = res && res[1];
      if (!rect) return;
      const scroll = (vp && vp.scrollTop) || 0;
      this._scrollTop = scroll;
      this._listTop = rect.top + scroll;
      this.syncTopBtn();
    });
  },
  onUnload() { if (this.data.timer) clearInterval(this.data.timer); },
  onPullDownRefresh() {
    this._scrollTop = 0;
    // 只复位滚动与「回到顶部」，不动 shown：
    // 复位成 5 会把已经翻出来的条目又收回去，而页面一屏只装得下 5 条时
    // 又没有「底」可触，下拉一次就永久只剩 5 条
    this.setData({ showTopBtn: false });
    this.refresh();
    wx.stopPullDownRefresh();
  },

  // 触底加载下一批（每次 5 条）
  onReachBottom() {
    this.loadMore();
  },

  loadMore() {
    if (this.data.shown >= this.data.list.length) return;
    this.setData({ shown: Math.min(this.data.shown + 5, this.data.list.length) });
    this.refresh();
  },

  // 首屏 5 条如果没把页面撑出一屏，就没有「底」可以触，
  // 结果第 6 条起永远加载不出来（记录一多，看上去像只剩 5 条）。
  // 所以每次渲染后量一次：还没超出一屏、而后面还有记录，就再补 5 条。
  ensureFill() {
    if (this.data.shown >= this.data.list.length) return;
    let viewH = 0;
    try {
      const sys = wx.getSystemInfoSync();
      viewH = (sys && sys.windowHeight) || 0;
    } catch (e) { /* 拿不到就不补，触底照旧可用 */ }
    if (!viewH) return;
    const q = wx.createSelectorQuery();
    q.select('.page').boundingClientRect();
    q.exec((res) => {
      const rect = res && res[0];
      if (!rect) return;
      if (rect.height > viewH + 2) return;   // 已经能滚了，交给触底
      if (this.data.shown >= this.data.list.length) return;
      this.setData({ shown: Math.min(this.data.shown + 5, this.data.list.length) });
      this.refresh();
    });
  },

  switchTab(e) {
    // 切栏时收起所有展开的卡片；进入任一栏先把「＋」摆出来
    this._scrollTop = 0;
    this.setData({ tab: e.currentTarget.dataset.tab, openId: '', shown: 5, showTopBtn: false });
    this.refresh();
  },

  // 点卡片只展开/收起操作条，不再跳详情
  toggleActions(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ openId: this.data.openId === id ? '' : id });
  },

  // 编辑：进详情页的编辑态
  editItem(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id + '&edit=1' });
  },

  // 我没买：就地判定，报一下省下的钱，然后弹成果卡
  markSkip(e) {
    const id = e.currentTarget.dataset.id;
    const item = (this.data.list || []).filter((x) => x.id === id)[0];
    if (!item) return;
    const decidedAt = Date.now();
    store.update(id, { state: 'skipped', decidedAt });
    const saved = store.validPrice(item.price) * store.qtyOf(item);
    wx.showToast({
      title: saved > 0 ? '又忍住一件 · 省下 ¥' + store.formatMoney(saved) : '又忍住一件，好样的',
      icon: 'none', duration: 1400
    });
    this.setData({ openId: '' });
    this.refresh();
    this.pendingCard = this.cardOptsFromItem(Object.assign({}, item, { decidedAt }));
    setTimeout(() => this.openCard(), 600);
  },

  // 非静置栏：把这条放回静置，冷静期从现在重新算
  restoreItem(e) {
    const id = e.currentTarget.dataset.id;
    const item = (this.data.list || []).filter((x) => x.id === id)[0];
    wx.showModal({
      title: '回到静置？',
      content: (item ? '「' + item.name + '」的' : '这条记录的') + '冷静期会从现在重新算 ' + ADD_DAYS + ' 天',
      confirmText: '回去',
      success: (res) => {
        if (!res.confirm) return;
        const now = Date.now();
        store.update(id, { state: 'cooling', endTime: now + ADD_DAYS * DAY_MS, decidedAt: 0 });
        this.setData({ openId: '' });
        this.refresh();
        wx.showToast({ title: '已放回静置', icon: 'none' });
      }
    });
  },

  // ---- 成果卡 ----
  moneyParts(v) {
    const text = store.formatMoney(v);
    if (/万|亿|—/.test(text)) return { whole: text, dec: '' };
    const i = text.indexOf('.');
    return i >= 0 ? { whole: text.slice(0, i), dec: text.slice(i) } : { whole: text, dec: '' };
  },

  cardOptsFromItem(item) {
    const savedMoney = store.validPrice(item.price) * store.qtyOf(item);
    const decidedAt = item.decidedAt || Date.now();
    const days = Math.max(1, Math.ceil((decidedAt - (item.createTime || decidedAt)) / DAY_MS));
    const parts = this.moneyParts(savedMoney);
    return {
      hasMoney: savedMoney > 0,
      moneyWhole: parts.whole,
      moneyDec: parts.dec,
      dateText: dateText(decidedAt).replace(/-/g, '.'),
      qtyText: store.qtyOf(item) + ' 件',
      daysText: days + ' 天',
      category: item.category || store.FALLBACK_CATEGORY,
      itemName: item.name,
      qrPath: '/images/miniprogram_qr_pad.png',
      logoPath: '/images/logo.png'
    };
  },

  openCard() {
    const opt = this.pendingCard;
    if (!opt) return;
    this.setData({ cardVisible: true, cardPath: '', cardReady: false });
    card.renderCard(this, 'cardCanvas', opt)
      .then(path => { this.setData({ cardPath: path, cardReady: true }); })
      .catch(() => {
        this.setData({ cardVisible: false, cardReady: false });
        wx.showToast({ title: '卡片生成失败，稍后再试', icon: 'none' });
      });
  },

  closeCard() { this.setData({ cardVisible: false }); },

  shareCard() {
    const path = this.data.cardPath;
    if (!path) return;
    if (typeof wx.showShareImageMenu !== 'function') {
      wx.showToast({ title: '这个微信版本还不能分享图片', icon: 'none' });
      return;
    }
    wx.showShareImageMenu({
      path,
      fail: err => {
        const msg = (err && err.errMsg) || '';
        if (/cancel/i.test(msg)) return;
        if (/permission|deny|auth/i.test(msg)) {
          wx.showToast({ title: '微信没有相册权限，开启后再试', icon: 'none' });
          return;
        }
        wx.showToast({ title: '分享没有完成，稍后再试', icon: 'none' });
      }
    });
  },

  // 我买了：直接进四个问题页
  markBuy(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/decide/decide?id=' + id });
  },

  refresh() {
    const now = Date.now();
    const all = store.getAll();

    const counts = { cooling: 0, skipped: 0, bought: 0 };
    let pendingCount = 0;
    all.forEach(it => {
      const s = it.state || 'cooling';
      if (counts[s] !== undefined) counts[s]++;
      if (s === 'cooling' && now > it.endTime) pendingCount++;
    });

    const list = all
      .filter(it => (it.state || 'cooling') === this.data.tab)
      .map(it => {
        // 倒计时只算一次：原先 phase 与 text 各调一遍 formatCountdown，
        // 30 秒一轮、几十条，就是几十次多余的时间换算
        const cd = store.formatCountdown(it.endTime, now);
        return Object.assign({}, it, {
          phase: cd.phase,
          countdownText: cd.text,
          createDate: store.formatDateTime(it.createTime).slice(5, 10),
          category: it.category || store.FALLBACK_CATEGORY,
          priceText: store.formatMoney(it.price),
          qtyText: store.qtyOf(it)
        });
      });

    if (this.data.tab === 'cooling') {
      list.sort((a, b) => {
        const ae = a.phase === 'expired' ? 0 : 1;
        const be = b.phase === 'expired' ? 0 : 1;
        if (ae !== be) return ae - be;
        return a.endTime - b.endTime;
      });
    } else {
      list.sort((a, b) => b.createTime - a.createTime);
    }

    const emptyTitles = {
      cooling: '还没有记下一笔',
      skipped: '还没有哪一件留待来日',
      bought:  '还没有哪一件遂了心意'
    };

    const month = store.getMonthStats(now);

    // 列表没变化时跳过 setData，30 秒一次的轮询不整表重绘
    // 列表指纹：名称/价格/备注/分类/倒计时任何一项变了都要重绘，
    // 否则从详情页编辑回来时卡片还显示旧内容
    const sig = this.data.tab + '|' + list.map(i => [
      i.id, i.name, i.priceText, i.qtyText, i.remark, i.category, i.countdownText, i.phase
    ].join('~')).join(',');
    // 最早到期的待决项，「去看看」直接落到它的详情页
    const expiredItems = all
      .filter(it => (it.state || 'cooling') === 'cooling' && now > it.endTime)
      .sort((a, b) => a.endTime - b.endTime);
    // 到期浮动卡：一件一张（今天「待从容」过的不再出现，过零点自动失效）
    const dismissed = this._deckDismissed || readDeckLater();
    const deck = expiredItems
      .filter(it => !dismissed[it.id])
      .map(it => {
        const qty = store.qtyOf(it);
        return {
          id: it.id,
          name: it.name,
          category: it.category || store.FALLBACK_CATEGORY,
          hasPrice: store.validPrice(it.price) > 0,
          priceText: store.formatMoney(it.price),
          qtyText: qty > 1 ? '×' + qty : '',
          overdueText: store.formatCountdown(it.endTime, now).text
        };
      });
    const deckAt = Math.min(this.data.deckAt || 0, Math.max(deck.length - 1, 0));

    const payload = {
      counts, pendingCount,
      deck, deckAt,
      deckCurrent: deck[deckAt] || null,
      deckVisible: deck.length > 0 && this.data.tab === 'cooling',
      dueVisible: pendingCount > 0 && this.data.tab === 'cooling' && deck.length === 0,
      emptyTitle: emptyTitles[this.data.tab],
      monthSkipped: month.skipped,
      monthSavedText: store.formatMoney(month.saved),
      showResultBar: month.skipped > 0
    };
    if (this.data.openId && !list.some((x) => x.id === this.data.openId)) payload.openId = '';

    if (sig !== this.data.listSig) {
      payload.list = list;
      payload.listSig = sig;
    }
    // 当前栏条数变化后，保证至少能看见一页、又不超出总数
    const shown = Math.min(Math.max(this.data.shown || 5, 5), Math.max(list.length, 5));
    if (shown !== this.data.shown) payload.shown = shown;
    payload.displayList = list.slice(0, shown);

    // 列表内容没变就别再量一次位置：30 秒一轮的定时刷新原本每轮都做
    // createSelectorQuery，既多了一次布局读取，也可能拿旧滚动值覆盖掉
    // 用户刚滚到的新位置，让「回到顶部」闪一下
    const listChanged = sig !== this.data.listSig;

    this.setData(payload);

    if (listChanged) wx.nextTick(() => this.measureListTop());
    // 补量看的是「还有没露出来的条目」，与列表内容变没变无关：
    // 下拉刷新会把 shown 之前的取值保留下来，页面又可能又矮回一屏，得再补一次
    if (shown < list.length) wx.nextTick(() => this.ensureFill());
    this.syncBadge(pendingCount);
  },

  // tabBar 角标：有过期项时提示，做决定后自动消失
  // 数字没变就不喊一次桥（每 30 秒定时刷新都会走到这里）
  syncBadge(pendingCount) {
    if (this._badgeCount === pendingCount) return;
    this._badgeCount = pendingCount;
    if (pendingCount > 0) {
      wx.setTabBarBadge({ index: 0, text: String(pendingCount), fail: () => {} });
    } else {
      wx.removeTabBarBadge({ index: 0, fail: () => {} });
    }
  },

  // ---- 到期浮动卡 ----
  // 左滑下一张 / 右滑上一张；卡片跟着手指走，松手不过阈值就弹回
  // 位移做了上限：卡片最远只走 120px，再多就“拽不动”（带一点回弹），
  // 这样即使松手事件丢了，也不会把卡片留在屏幕外
  deckStart(e) {
    if (!e.touches || !e.touches.length) return;
    this._deckX0 = e.touches[0].clientX;
    this._deckDx = 0;
    // 手指落点若在按钮上，先记住是哪个动作：轻点时手指难免抖一两像素，
    // 抖一下框架就不再补发 tap，按钮就会「点不动」，所以点击在 touchend 里自己判
    this._deckTap = (e.target && e.target.dataset && e.target.dataset.act) || null;
    this._deckT0 = Date.now();
    if (this.data.deckDragging) return;
    this.setData({ deckDragging: true });
  },
  deckMove(e) {
    if (this._deckX0 == null || !e.touches || !e.touches.length) return;
    const raw = e.touches[0].clientX - this._deckX0;
    const LIMIT = 120;
    let dx = raw;
    if (dx > LIMIT) dx = LIMIT + (dx - LIMIT) * 0.3;
    if (dx < -LIMIT) dx = -LIMIT + (dx + LIMIT) * 0.3;
    this._deckDx = Math.max(-160, Math.min(160, raw));
    this.setData({
      deckX: Math.round(dx),
      deckRot: Math.max(Math.min(dx / 22, 7), -7)
    });
  },
  deckEnd() {
    if (this._deckX0 == null) return;
    const dx = this._deckDx || 0;
    const tapAct = this._deckTap;
    const tapMs = Date.now() - (this._deckT0 || 0);
    this._deckX0 = null;
    this._deckDx = 0;
    this._deckTap = null;
    // 往左或往右甩出去 = 待从容：卡片顺着甩的方向离场，今天不再出现
    if (Math.abs(dx) > 64) {
      const dir = dx < 0 ? -1 : 1;
      // 先摘掉「拖动中」，等缓动生效再设终点，否则会直接跳过去
      this.setData({ deckDragging: false });
      wx.nextTick(() => {
        this.setData({ deckX: dir * 520, deckRot: dir * 10 });
      });
      this._deckExit = true;
      setTimeout(() => {
        if (!this._deckExit) return;
        this._deckExit = false;
        this.deckLater();
      }, 210);
      return;
    }
    this.setData({ deckX: 0, deckRot: 0, deckDragging: false });
    // 位移很小且按在按钮上、按下时间不长 → 当成一次点击
    if (tapAct && Math.abs(dx) <= 8 && tapMs < 700) this.runDeckAct(tapAct);
  },
  // 手势被打断（来电、切后台、鼠标移出卡片再松开）时也要归位，
  // 否则卡片会停在被拖走的位置，看着像“界面坏了”
  deckCancel() {
    this._deckX0 = null;
    this._deckDx = 0;
    this._deckTap = null;
    this._deckExit = false;
    this.setData({ deckX: 0, deckRot: 0, deckDragging: false });
  },

  // 浮卡按钮的 tap 兜底（键盘/读屏、自动化 tap 都走这里），
  // 与 touchend 里的判定共用 400ms 去重，避免同一指两遍
  deckTap(e) {
    const act = e && e.currentTarget && e.currentTarget.dataset
      ? e.currentTarget.dataset.act : '';
    if (act) this.runDeckAct(act);
  },
  runDeckAct(act) {
    const t = Date.now();
    if (t - (this._deckActAt || 0) < 400) return;
    this._deckActAt = t;
    if (act === 'buy') this.deckBought();
    else if (act === 'skip') this.deckSkip();
    else if (act === 'later') this.deckLater();
  },

  // 我没买：直接下判定，不问答、不出图
  deckSkip() {
    const it = this.data.deckCurrent;
    if (!it) return;
    store.update(it.id, { state: 'skipped', decidedAt: Date.now() });
    wx.showToast({
      title: it.hasPrice ? '又忍住一件 · 省下 ¥' + it.priceText : '又忍住一件，好样的',
      icon: 'none', duration: 1200
    });
    this.dropDeckCard(it.id);
  },

  // 我买了：直接记下，不问四问、不出图
  deckBought() {
    const it = this.data.deckCurrent;
    if (!it) return;
    store.update(it.id, { state: 'bought', decidedAt: Date.now() });
    wx.showToast({ title: '已记下这次购买', icon: 'none', duration: 1200 });
    this.dropDeckCard(it.id);
  },

  // 待从容：今天先不出现这张，数据不动
  deckLater() {
    const it = this.data.deckCurrent;
    if (!it) return;
    this._deckDismissed = Object.assign({}, this._deckDismissed || readDeckLater(), { [it.id]: 1 });
    writeDeckLater(this._deckDismissed);
    this.dropDeckCard(it.id, true);
  },

  // 任意按钮都让这张消失，并同步列表与计数
  dropDeckCard(id, silent) {
    const deck = (this.data.deck || []).filter((x) => x.id !== id);
    const at = Math.min(this.data.deckAt, Math.max(deck.length - 1, 0));
    this.setData({
      deck,
      deckAt: at,
      deckCurrent: deck[at] || null,
      deckVisible: deck.length > 0 && this.data.tab === 'cooling',
      dueVisible: deck.length === 0 && this.data.pendingCount > 0 && this.data.tab === 'cooling',
      deckX: 0,
      deckRot: 0
    });
    if (!silent) this.refresh();
  },

  // 顶部到点条点击：重新把浮动卡叫出来（等于手动撤销「待从容」）
  deckReopen() {
    this._deckDismissed = {};
    writeDeckLater({});
    this.setData({ deckAt: 0 });
    this.refresh();
  },

  // ---- 首次引导 ----
  checkOnboard() {
    if (wx.getStorageSync(ONBOARD_KEY)) return;
    this.setData({ showOnboard: true });
  },
  closeOnboard() {
    try { wx.setStorageSync(ONBOARD_KEY, 1); } catch (e) { /* 忽略 */ }
    this.setData({ showOnboard: false });
  },

  // 结果条右侧「查看战绩」：直接进成就页，不用先到「我的」再点一层
  goAchievements() { wx.navigateTo({ url: '/pages/achievements/achievements' }); },
  noop() {},
  goAdd() {
    this.closeOnboard();
    wx.navigateTo({ url: '/pages/add/add' });
  },

  // 列表里的删除：先进拾遗，可还原
  moveToTrash(e) {
    const id = e.currentTarget.dataset.id;
    const item = (this.data.list || []).filter((x) => x.id === id)[0];
    wx.showModal({
      title: '移入拾遗？',
      content: (item ? '「' + item.name + '」' : '这条记录') + '会移入拾遗，之后还能还原',
      confirmText: '移入',
      confirmColor: theme.dangerText(),
      success: (res) => {
        if (!res.confirm) return;
        // 写失败时别报「已移入」——刷新后那条还在列表上，提示就和事实相反了
        if (!store.trash(id)) {
          wx.showToast({ title: '移入失败，本地空间可能不足', icon: 'none' });
          return;
        }
        wx.showToast({ title: '已移入拾遗', icon: 'none' });
        this.refresh();
      }
    });
  }
}));
