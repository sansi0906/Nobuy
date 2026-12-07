// utils/badge.js —— 临案 tab 上的「几件到期」角标
//
// 之前这段逻辑只写在临案的 refresh 里：人停在素念 / 拾遗 / 檐下时，
// 新到期的件不会亮角标，得滑回临案才看见。
// 抽出来给四个 tab 页的 onShow 共用，谁先看见谁更新。

const store = require('./storage.js');

let lastCount = null;

function sync() {
  let count = 0;
  try { count = store.getDueInfo().count; } catch (e) { return; }
  if (count === lastCount) return;      // 数字没变就别再喊一次桥
  lastCount = count;
  if (count > 0) {
    wx.setTabBarBadge({ index: 0, text: count > 99 ? '99+' : String(count), fail() {} });
  } else {
    wx.removeTabBarBadge({ index: 0, fail() {} });
  }
}

// 清空数据或导入后强制重算一次（数字相同但对象已经换了的情况）
function reset() { lastCount = null; }

module.exports = { sync, reset };
