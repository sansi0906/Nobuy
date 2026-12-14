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
      title: '拿回来？', content: '回静置，再等 3 天',
      success: (res) => {
        if (res.confirm) {
          const now = Date.now();
          if (!store.update(id, {
            state: 'cooling', endTime: now + 3 * 86400000, decidedAt: 0,
            trashedAt: 0, priorState: ''
          })) {
            wx.showToast({ title: '没成功，再点一次', icon: 'none' });
            return;
          }
          this.refresh();
          wx.showToast({ title: '回到静置了', icon: 'none' });
        }
      }
    });
  },
  destroy(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '这条就没了？', content: '删掉找不回来',
      confirmText: '彻底删除', confirmColor: theme.dangerText(),
      success: (res) => {
        if (!res.confirm) return;
        if (!store.destroy(id)) {
          wx.showToast({ title: '没成功，再点一次', icon: 'none' });
          return;
        }
        this.refresh();
      }
    });
  },

  clearTrash() {
    if (this.data.list.length === 0) return;
    wx.showModal({
      title: '拾遗全清？',
      content: this.data.list.length + ' 条都删掉，找不回来',
      confirmText: '全部删除',
      confirmColor: theme.dangerText(),
      success: (res) => {
        if (!res.confirm) return;
        if (!store.clearTrashed()) {
          wx.showToast({ title: '没成功，再点一次', icon: 'none' });
          return;
        }
        this.refresh();
        wx.showToast({ title: '清空了', icon: 'none' });
      }
    });
  }
}));
