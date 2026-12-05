const theme = require('../../utils/theme.js');
// pages/analysis/analysis.js
// 消费分析：分类偏好 / 金额分布 / 大促临近 / 画像，全部读本地数据现算
const store = require('../../utils/storage.js');
const badge = require('../../utils/badge.js');

Page(theme.mixin({
  data: {
    total: 0,
    skipped: 0,
    savedText: '0',
    avgText: '0',
    maxText: '0',
    priced: 0,
    categories: [],
    buckets: [],
    promo: { name: '', days: 0, note: '', last: null },
    persona: { enough: false, need: 0, title: '', tags: [], line: '' }
  },

  onShow() {
    const ins = store.getInsights();
    this.setData({
      total: ins.total,
      skipped: ins.skipped,
      savedText: ins.savedText,
      avgText: ins.avgText,
      maxText: ins.maxText,
      priced: ins.priced,
      categories: ins.categories,
      buckets: ins.buckets,
      promo: ins.promo,
      persona: ins.persona
    });
    badge.sync();
  },

  goRecord() {
    wx.switchTab({ url: '/pages/index/index' });
  }
}));
