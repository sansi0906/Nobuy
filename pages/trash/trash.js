const theme = require('../../utils/theme.js');
// pages/trash/trash.js
const store = require('../../utils/storage.js');
const badge = require('../../utils/badge.js');

Page(theme.mixin({
  data: { list: [] },
  onShow() { this.refresh(); badge.sync(); },
  refresh() {
    const list = store.getTrashed()
      .map(it => Object.assign({}, it, {
        trashedAtText: store.formatDateTime(it.trashedAt),
        priceText: store.formatMoney(it.price)
      }))
      // 缺 trashedAt 的记录排到最后（NaN 比较会让顺序随机抖动）
      .sort((a, b) => (b.trashedAt || 0) - (a.trashedAt || 0));
    this.setData({ list });
  },
  restore(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      // 还原固定回 3 天，是刻意的「重新静置」缓冲，不跟用户的默认档位走；
      // 所以文案要说清是「重新静置 3 天」，不能写成「按你的设置重新算」。
      title: '还原这条想法？', content: '会回到静置，重新静置 3 天',
      success: (res) => {
        if (res.confirm) {
          const now = Date.now();
          if (!store.update(id, {
            state: 'cooling', endTime: now + 3 * 86400000, decidedAt: 0,
            trashedAt: 0, priorState: ''
          })) {
            wx.showToast({ title: '还原失败，本地空间可能不足', icon: 'none' });
            return;
          }
          this.refresh();
          wx.showToast({ title: '已还原', icon: 'none' });
        }
      }
    });
  },
  destroy(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '彻底删除？', content: '删掉后无法恢复',
      confirmText: '彻底删除', confirmColor: theme.dangerText(),
      success: (res) => {
        if (!res.confirm) return;
        if (!store.destroy(id)) {
          wx.showToast({ title: '删除失败，请重试', icon: 'none' });
          return;
        }
        this.refresh();
      }
    });
  },

  clearTrash() {
    if (this.data.list.length === 0) return;
    wx.showModal({
      title: '清空拾遗？',
      content: this.data.list.length + ' 条记录将彻底删除，无法恢复',
      confirmText: '全部删除',
      confirmColor: theme.dangerText(),
      success: (res) => {
        if (!res.confirm) return;
        if (!store.clearTrashed()) {
          wx.showToast({ title: '删除失败，请重试', icon: 'none' });
          return;
        }
        this.refresh();
        wx.showToast({ title: '已清空', icon: 'none' });
      }
    });
  }
}));
