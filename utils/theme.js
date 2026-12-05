// utils/theme.js
// 外观只有两态：跟随系统（auto） / 始终浅色（light）。
// 做法：页面根节点挂 theme-light 时，把浅色 token 重新盖在 @media 深色之上
// （class 选择器优先级高于 page 元素选择器），页面里所有 var() 自动回浅。
// 导航栏用 theme.json 跟系统走，这里再显式 setNavigationBarColor，保证"始终浅色"时导航栏也是浅的。

const KEY = 'themeMode';

function getMode() {
  try {
    return wx.getStorageSync(KEY) === 'light' ? 'light' : 'auto';
  } catch (e) {
    return 'auto';
  }
}

function systemTheme() {
  try {
    const info = wx.getSystemInfoSync();
    return info && info.theme === 'dark' ? 'dark' : 'light';
  } catch (e) {
    return 'light';
  }
}

// 最终落到哪套 token
function resolve() {
  return getMode() === 'light' ? 'light' : systemTheme();
}

function themeClass() {
  return 'theme-' + resolve();
}

// 品牌图：设计稿方形主图（自带圆角底和深色背景，深浅两种主题都能直接用同一个文件）
function logoPath() {
  return '/images/logo.png';
}

// 老接口保留：全站统一用同一张，不再做"只留滴"的裁切版
function dropPath() {
  return logoPath();
}

function modeLabel() {
  return getMode() === 'light' ? '始终浅色' : '跟随系统';
}

// 导航栏 / 上拉背景跟随当前解析结果（暖纸色，不是冷灰）
function applyNav() {
  const dark = resolve() === 'dark';
  const bg = dark ? '#16130F' : '#FBF8F2';
  try {
    wx.setNavigationBarColor({
      frontColor: dark ? '#ffffff' : '#000000',
      backgroundColor: bg,
      animation: { duration: 0 },
      fail() {}
    });
  } catch (e) { /* 忽略：个别基础库不支持 */ }
  if (typeof wx.setBackgroundColor === 'function') {
    try {
      wx.setBackgroundColor({
        backgroundColor: bg,
        backgroundColorTop: bg,
        backgroundColorBottom: bg,
        fail() {}
      });
    } catch (e) { /* 忽略 */ }
  }
  // 导航栏之后紧跟着把底栏也按住：theme.json 只管「跟系统」，
  // 用户选「始终浅色」而系统是深色时，原生 tabBar 会被 theme.json 拉深，
  // 页面却是浅的。setTabBarStyle 能改底色/文字/边框（改不了图标图片），
  // 这里按解析结果把四个颜色重新摆一遍，把这个缝补上。
  applyTabBar();
}

// 底栏配色：与 theme.json 里的 tabBg / tabColor / tabSelectedColor / tabBorder 一一对应。
// 两处都写是因为职责不同：theme.json 管冷启动第一帧（还没跑 JS），这里管运行期覆盖。
const TAB_COLORS = {
  light: { backgroundColor: '#FDFBF6', color: '#6C675F', selectedColor: '#BF5330', borderStyle: 'white' },
  dark:  { backgroundColor: '#1C1812', color: '#BDB5A7', selectedColor: '#DE7B4F', borderStyle: 'black' }
};

function applyTabBar() {
  if (typeof wx.setTabBarStyle !== 'function') return;   // 基础库 < 1.9.0
  const c = TAB_COLORS[resolve()] || TAB_COLORS.light;
  try {
    wx.setTabBarStyle({
      backgroundColor: c.backgroundColor,
      color: c.color,
      selectedColor: c.selectedColor,
      borderStyle: c.borderStyle,
      fail() {}
    });
  } catch (e) { /* 非 tab 页或插件页调用会失败，忽略 */ }
}

// 原生 showModal 不吃 CSS 变量，危险按钮的红得自己按主题挑：
// 浅色用 #C4382F（与 --s-danger 一致），深色用提亮后的 #E4736A（与 --s-danger 深色值一致）。
// 不这么做的话，深色弹窗上那颗「删除」会暗成一团，看不出是危险操作。
function dangerText() {
  return resolve() === 'dark' ? '#E4736A' : '#C4382F';
}

function setMode(mode) {
  const m = mode === 'light' ? 'light' : 'auto';
  try { wx.setStorageSync(KEY, m); } catch (e) { /* 忽略 */ }
  applyNav();
  return m;
}

// 给 Page() 用：自动带上 themeClass，并在 onLoad/onShow 时刷新
function mixin(opts) {
  const o = Object.assign({}, opts);
  const origLoad = opts.onLoad;
  const origShow = opts.onShow;
  o.onLoad = function (q) {
    this.setData({ themeClass: themeClass(), themeModeLabel: modeLabel(), logoPath: logoPath(), dropPath: dropPath() });
    applyNav();
    if (origLoad) origLoad.call(this, q);
  };
  o.onShow = function () {
    this.setData({ themeClass: themeClass(), themeModeLabel: modeLabel(), logoPath: logoPath(), dropPath: dropPath() });
    applyNav();
    if (origShow) origShow.call(this);
  };
  o.data = Object.assign({}, opts.data, {
    themeClass: themeClass(),
    themeModeLabel: modeLabel(),
    logoPath: logoPath(), dropPath: dropPath()
  });
  return o;
}

// 系统主题变化时同步已打开的页面
function refreshPages() {
  applyNav();
  if (typeof getCurrentPages !== 'function') return;
  getCurrentPages().forEach(p => {
    if (p && typeof p.setData === 'function') {
      p.setData({ themeClass: themeClass(), themeModeLabel: modeLabel(), logoPath: logoPath(), dropPath: dropPath() });
    }
  });
}

module.exports = {
  getMode,
  setMode,
  modeLabel,
  themeClass,
  logoPath,
  dropPath,
  resolve,
  dangerText,
  applyNav,
  applyTabBar,
  mixin,
  refreshPages
};


