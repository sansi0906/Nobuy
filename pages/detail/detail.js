const theme = require('../../utils/theme.js');
// pages/detail/detail.js
const store = require('../../utils/storage.js');
const card = require('../../utils/card.js');

const ADD_DAYS = 3;
const DAY_MS = 86400000;

function dateText(ts) {
  const d = new Date(ts);
  const pad = n => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

Page(theme.mixin({
  data: {
    id: '', item: null,
    phase: 'counting', countdownText: '',
    createTimeText: '', endTimeText: '',
    editing: false, nameDraft: '', remarkDraft: '',
    priceDraft: '', qtyDraft: 1, categoryDraft: '',
    extendDays: 0, extendPreview: '',
    categories: [],
    priceText: '', qtyText: '',
    timer: null,
    cardVisible: false, cardPath: '', cardReady: false
  },

  onLoad(q) {
    this.setData({ id: q.id || '' });
    this._autoEdit = q.edit === '1';
    this._fromListEdit = q.edit === '1';
    this._autoCard = q.card === '1';
  },
  onShow() {
    if (!this.data.editing) this.load();
    if (this._autoEdit) { this._autoEdit = false; this.startEdit(); }
    if (this._autoCard) {
      this._autoCard = false;
      setTimeout(() => this.makeCard(), 80);
    }
    if (this.data.timer) clearInterval(this.data.timer);
    // 编辑态不刷新：轮询只为更新倒计时，编辑时重绘会让输入框闪、没必要
    const timer = setInterval(() => {
      if (!this.data.editing) this.load();
    }, 30000);
    this.setData({ timer });
  },
  onHide() { if (this.data.timer) clearInterval(this.data.timer); },
  onUnload() { if (this.data.timer) clearInterval(this.data.timer); },

  load() {
    const item = store.getById(this.data.id);
    if (!item) {
      wx.showToast({ title: '这条已经找不到了', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 600);
      return;
    }
    const cd = store.formatCountdown(item.endTime);
    const qty = store.qtyOf(item);
    this.setData({
      item: Object.assign({}, item, { category: item.category || store.getFallback() }),
      priceText: store.formatMoney(item.price),
      qtyText: qty + ' 件',
      phase: cd.phase, countdownText: cd.text,
      createTimeText: store.formatDateTime(item.createTime),
      endTimeText: store.formatDateTime(item.endTime)
    });
  },

  // ---- 编辑态 ----
  startEdit() {
    const item = this.data.item;
    // 记录不存在（脏链接、刚被清空）时不能进编辑态：原来这里直接读 item.name，
    // 抛 TypeError，页面先白一下再被 load 的返回顶回去。
    if (!item) return;
    this.setData({
      editing: true,
      nameDraft: item.name,
      remarkDraft: item.remark || '',
      priceDraft: item.price > 0 ? String(item.price) : '',
      qtyDraft: store.qtyOf(item),
      categoryDraft: item.category || store.getFallback(),
      categories: store.getCategories(),
      extendDays: 0,
      extendPreview: ''
    });
  },
  cancelEdit() {
    this.setData({ editing: false });
    // 从临案卡片「编辑」进来的，取消也立刻回列表，不留详情页
    if (this._fromListEdit) {
      this._fromListEdit = false;
      wx.navigateBack({
        fail: () => wx.switchTab({ url: '/pages/index/index' })
      });
    }
  },

  // 冷静期按天顺延：在「原截止时间」和「现在」里取较晚的那个作为基准
  pickExtend(e) {
    const days = Number(e.currentTarget.dataset.d) || 0;
    if (!days) {
      this.setData({ extendDays: 0, extendPreview: '' });
      return;
    }
    const item = this.data.item;
    const base = Math.max(item.endTime || 0, Date.now());
    const next = base + days * DAY_MS;
    this.setData({ extendDays: days, extendPreview: store.formatDateTime(next) });
  },
  onNameInput(e) { this.setData({ nameDraft: e.detail.value }); },
  onRemarkInput(e) { this.setData({ remarkDraft: e.detail.value }); },
  onPriceInput(e) {
    const clean = store.cleanPriceInput(e.detail.value);
    this.setData({ priceDraft: clean });
    return clean;
  },
  pickCategory(e) { this.setData({ categoryDraft: e.currentTarget.dataset.name }); },
  minusQty() {
    const q = store.sanitizeQty(this.data.qtyDraft - 1);
    this.setData({ qtyDraft: q });
  },
  plusQty() {
    if (this.data.qtyDraft >= store.MAX_QTY) {
      wx.showToast({ title: '一次最多记 ' + store.MAX_QTY + ' 件', icon: 'none' });
      return;
    }
    this.setData({ qtyDraft: store.sanitizeQty(this.data.qtyDraft + 1) });
  },

  saveEdit() {
    const name = (this.data.nameDraft || '').trim();
    if (!name) { wx.showToast({ title: '给它起个名字吧', icon: 'none' }); return; }
    if (store.textLength(name) > 30) { wx.showToast({ title: '名字 30 字以内', icon: 'none' }); return; }
    const patch = {
      name: store.clipText(name, 30),
      remark: store.clipText((this.data.remarkDraft || '').trim(), 100),
      price: store.sanitizePrice(this.data.priceDraft),
      qty: store.sanitizeQty(this.data.qtyDraft),
      category: this.data.categoryDraft || store.getFallback()
    };
    if (this.data.extendDays > 0) {
      const base = Math.max(this.data.item.endTime || 0, Date.now());
      patch.endTime = base + this.data.extendDays * DAY_MS;
    }
    const ok = store.update(this.data.id, patch);
    if (!ok) { wx.showToast({ title: '没存上，手机空间可能满了', icon: 'none' }); return; }
    this.setData({ editing: false, extendDays: 0, extendPreview: '' });
    // 从临案卡片「编辑」进来的：立刻回列表，只在列表上留一个 toast，详情页不留影
    if (this._fromListEdit) {
      this._fromListEdit = false;
      wx.navigateBack({
        fail: () => {
          wx.switchTab({
            url: '/pages/index/index',
            success: () => wx.showToast({ title: '存好了', icon: 'none' })
          });
        }
      });
      setTimeout(() => wx.showToast({ title: '存好了', icon: 'none' }), 120);
      return;
    }
    this.load();
    wx.showToast({ title: '存好了', icon: 'none' });
  },

  decideNo() {
    const item = this.data.item;
    if (!item) return;
    const savedMoney = store.validPrice(item.price) * store.qtyOf(item);
    const decidedAt = Date.now();
    if (!store.update(item.id, { state: 'skipped', decidedAt, priorState: '' })) {
      wx.showToast({ title: '没存上，手机空间可能满了', icon: 'none' });
      return;
    }
    const title = savedMoney > 0
      ? '没买 · ' + store.formatMoney(savedMoney) + (/万|亿/.test(store.formatMoney(savedMoney)) ? '还在兜里' : ' 块还在兜里')
      : '没买，先这样';
    wx.showToast({ title, icon: 'none', duration: 1200 });
    this.load();
    // 判定成功后弹成果卡：先给 toast 一点时间，再盖出预览
    this.pendingCard = this.cardOptsFromItem(Object.assign({}, item, { decidedAt }));
    this.fromDecide = true;
    setTimeout(() => { this.openCard(); }, 600);
  },

  // ---- 成果卡 ----
  // 金额拆成整数段与小数段（万/亿整体留在整数段），卡片拼句子时再决定要不要补「块」
  moneyParts(v) {
    const text = store.formatMoney(v);
    if (/万|亿|—/.test(text)) return { whole: text, dec: '' };
    const i = text.indexOf('.');
    return i >= 0 ? { whole: text.slice(0, i), dec: text.slice(i) } : { whole: text, dec: '' };
  },

  cardOptsFromItem(item) {
    const savedMoney = store.validPrice(item.price) * store.qtyOf(item);
    const decidedAt = item.decidedAt || Date.now();
    const holdText = store.formatHoldText(item.createTime, decidedAt);
    const parts = this.moneyParts(savedMoney);
    return {
      hasMoney: savedMoney > 0,
      moneyWhole: parts.whole,
      moneyDec: parts.dec,
      dateText: dateText(decidedAt).replace(/-/g, '.'),
      qty: store.qtyOf(item),
      qtyText: store.qtyOf(item) + ' 件',
      daysText: holdText,
      category: item.category || store.getFallback(),
      itemName: item.name,
      qrPath: '/images/qr_card.png',
      logoPath: '/images/logo.png'
    };
  },

  openCard() {
    if (this.data.cardReady) {
      this.setData({ cardVisible: true });
      return;
    }
    const opt = this.pendingCard || (this.data.item ? this.cardOptsFromItem(this.data.item) : null);
    if (!opt) return;
    this.setData({ cardVisible: true, cardPath: '', cardReady: false });
    card.renderCard(this, 'cardCanvas', opt)
      .then(path => { this.setData({ cardPath: path, cardReady: true }); })
      .catch(() => {
        this.setData({ cardVisible: false, cardReady: false });
        wx.showToast({ title: '图没出来，再试一次', icon: 'none' });
      });
  },

  closeCard() {
    this.setData({ cardVisible: false });
    if (this.fromDecide) {
      this.fromDecide = false;
      wx.switchTab({ url: '/pages/index/index' });
    }
  },

  shareCard() {
    const path = this.data.cardPath;
    if (!path) return;
    if (typeof wx.showShareImageMenu !== 'function') {
      wx.showToast({ title: '这个微信版本发不了图，升级再试', icon: 'none' });
      return;
    }
    wx.showShareImageMenu({
      path,
      fail: err => {
        const msg = (err && err.errMsg) || '';
        if (/cancel/i.test(msg)) return;
        if (/permission|deny|auth/i.test(msg)) {
          wx.showToast({ title: '微信没给相册权限，设置里开一下', icon: 'none' });
          return;
        }
        wx.showToast({ title: '没发出去，再试一次', icon: 'none' });
      }
    });
  },

  // 详情页常驻入口：已判定「我没买」的记录随时可以再发一次
  makeCard() {
    this.pendingCard = null;
    this.setData({ cardReady: false, cardPath: '' });
    this.openCard();
  },

  decideBuy() {
    wx.navigateTo({ url: '/pages/decide/decide?id=' + this.data.id });
  },

  // 点卡片本身不关闭，只拦冒泡
  stopProp() {},

  restoreToCooling() {
    wx.showModal({
      title: '重新开始算？',
      content: '从今天起，再等 ' + ADD_DAYS + ' 天',
      success: (res) => {
        if (res.confirm) {
          const now = Date.now();
          // 写失败要说出来：原来不管成败都 load()，页面还是「留待来日」，
          // 用户会以为按钮没反应，再点一次还是没反应
          if (!store.update(this.data.id, {
            state: 'cooling', endTime: now + ADD_DAYS * DAY_MS, decidedAt: 0,
            trashedAt: 0, priorState: ''
          })) {
            wx.showToast({ title: '没成功，再点一次', icon: 'none' });
            return;
          }
          this.load();
          wx.showToast({ title: '回到静置了', icon: 'none' });
        }
      }
    });
  }
}));
