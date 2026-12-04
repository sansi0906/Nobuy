// 导航栏标题体检：每个页面都得有标题，tab 页标题要和底栏文字一致，别长到被省略。
// 微信的规则：标题超过约 13 个字会被截断，所以顺手卡一个更严的上限。
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const win = app.window || {};
const tabText = {};
((app.tabBar && app.tabBar.list) || []).forEach(t => { tabText[t.pagePath] = t.text; });

const MAX_LEN = 10;
let fail = 0;
let pass = 0;
const bad = [];

function check(ok, label, extra) {
  if (ok) { pass++; return; }
  fail++;
  bad.push('  ✗ ' + label + (extra ? '  —— ' + extra : ''));
}

check(typeof win.navigationBarTitleText === 'string' && win.navigationBarTitleText.trim(),
  'window 有默认标题', win.navigationBarTitleText || '缺失');

(app.pages || []).forEach((p) => {
  const jsonPath = path.join(root, p + '.json');
  if (!fs.existsSync(jsonPath)) {
    check(false, p + ' 配置文件存在', '缺 ' + p + '.json');
    return;
  }
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(jsonPath, 'utf8')); } catch (e) {
    check(false, p + ' 配置能解析', e.message);
    return;
  }
  // 没写就用 window 的默认值，这本身合法；只是 tab 页必须是底栏那个字
  const title = cfg.navigationBarTitleText || win.navigationBarTitleText || '';
  check(!!title, p + ' 有标题', '没有');
  check(title.length <= MAX_LEN, p + ' 标题不超过 ' + MAX_LEN + ' 字', title + '（' + title.length + '）');
  if (cfg.navigationStyle === 'custom') {
    check(false, p + ' 用默认导航栏', 'navigationStyle=custom 会让标题消失');
  }
  if (win.darkmode && cfg.navigationBarTitleText) {
    // 主题文件不接管标题，页面自己写就够了；这条只是提醒别在 theme.json 里重复写
    check(true, p + ' 标题由页面配置提供', title);
  }
  if (tabText[p]) {
    check(title === tabText[p], p + ' 标题与底栏一致', title + ' vs ' + tabText[p]);
  }
});

bad.forEach(b => console.log(b));
console.log(fail ? `\n${pass} 项通过 / ${fail} 项不通过` : `导航栏标题：${pass} 项全部通过 / 0 不通过`);
process.exit(fail ? 1 : 0);
