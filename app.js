// app.js
const theme = require('./utils/theme.js');
const demo = require('./utils/demo.js');

App({
  onLaunch() {
    // 纯本地存储，不登录、不联网、不索取用户信息
    theme.applyNav();
    this.seedDemoData();
    // 系统深浅色变化时，已打开的页面跟着换（仅「跟随系统」档会真的变）
    if (typeof wx.onThemeChange === 'function') {
      wx.onThemeChange(() => { theme.refreshPages(); });
    }
  },
  onShow() {
    theme.refreshPages();
  },
  // 演示数据只给开发版（开发者工具）：
  // 体验版 trial 与正式版 release 一律不写；本地已有清单也不写；
  // demoSeeded 打过标记就不再灌，用户自己清空后不会被塞回来。
  seedDemoData() {
    try {
      const info = wx.getAccountInfoSync && wx.getAccountInfoSync();
      const env = info && info.miniProgram ? info.miniProgram.envVersion : '';
      demo.maybeSeedDemo(env);
    } catch (e) { /* 取不到环境信息就当正式版处理，宁可不写 */ }
  },
  globalData: { deckReopen: false }
})
