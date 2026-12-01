const theme = require('../../utils/theme.js');
// pages/achievements/achievements.js
const store = require('../../utils/storage.js');

Page(theme.mixin({
  data: {
    groups: [],
    unlockedCount: 0,
    total: 0,
    savedText: '0'
  },

  onShow() {
    const groups = store.getAchievementGroups();
    const all = groups.reduce((acc, g) => acc.concat(g.items), []);
    const unlockedCount = all.filter(a => a.unlocked).length;
    this.setData({
      groups,
      unlockedCount,
      total: all.length,
      savedText: store.formatMoney(store.getStats().saved)
    });
  }
}));
