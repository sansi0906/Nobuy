const theme = require('../../utils/theme.js');
// pages/decide/decide.js
const store = require('../../utils/storage.js');

const QUESTIONS = [
  {
    q: '现在就必须用吗？家里有没有同类或替代？',
    options: ['现在就要用', '不急，能用别的代替']
  },
  {
    q: '不打折、没活动，原价还愿意买吗？',
    options: ['原价也愿意', '只为优惠心动']
  },
  {
    q: '接下来半年，大概会用几次？',
    options: ['经常用', '偶尔用', '多半吃灰']
  },
  {
    q: '这笔钱花在别处，是不是更值？',
    options: ['花在这更值', '存着或花别处更好']
  }
];

Page(theme.mixin({
  data: {
    id: '',
    item: null,
    qty: 1, totalText: '', hasTotal: false,
    priceText: '',
    questions: QUESTIONS,
    answers: [null, null, null, null]
  },

  onLoad(q) {
    const item = store.getById(q.id);
    if (!item) {
      // 直接 reLaunch 进来时页面栈只有它自己，navigateBack 会失败，
      // 人就停在一张只有背景色的白页上；退不回去就回庭前。
      wx.navigateBack({
        fail: () => wx.switchTab({ url: '/pages/index/index', fail: () => {} })
      });
      return;
    }
    const qty = store.qtyOf(item);
    const total = store.validPrice(item.price) * qty;
    this.setData({
      id: q.id,
      item,
      priceText: store.formatMoney(item.price),
      qty,
      totalText: total > 0 ? store.formatMoney(total) : '',
      hasTotal: total > 0 && qty > 1
    });
  },

  pick(e) {
    const idx = Number(e.currentTarget.dataset.q);
    const opt = Number(e.currentTarget.dataset.opt);
    const answers = this.data.answers.slice();
    answers[idx] = opt;
    this.setData({ answers });
  },

  confirm() {
    if (this._saved) return;     // 连点两下只记一次
    if (!store.update(this.data.id, { state: 'bought', decidedAt: Date.now() })) {
      wx.showToast({ title: '没记上，本地空间可能不足', icon: 'none' });
      return;
    }
    this._saved = true;
    wx.showToast({ title: '已记下这次购买', icon: 'none' });
    // 留 800ms 让人看见 toast 再跳。这段时间里「再想想」仍然可点 ——
    // 若真有人点了，这条定时器必须能被 cancel 掉，否则他会自己退回详情后
    // 又被硬拽到庭前，像是点错了按钮。
    if (this._pendingTab) clearTimeout(this._pendingTab);
    this._pendingTab = setTimeout(() => {
      this._pendingTab = null;
      wx.switchTab({ url: '/pages/index/index' });
    }, 800);
  },

  // 四个问题不强制回答；跳过等于直接确认买了，文案已写明
  skipQuestions() {
    this.confirm();
  },

  cancel() {
    if (this._pendingTab) { clearTimeout(this._pendingTab); this._pendingTab = null; }
    wx.navigateBack();
  },

  onUnload() {
    if (this._pendingTab) { clearTimeout(this._pendingTab); this._pendingTab = null; }
  }
}));
