#!/usr/bin/env node
/**
 * 对比度与字体栈的守门人。
 *
 * 为什么要有它：2.0.0 国风版里「小字发灰」和「数字被楷体带跑」两个问题，
 * 都不是靠看截图能看出来的 —— 一个是 2.84:1 的数学事实，一个是变量根本没定义。
 * 以后每次改 token，跑一次这个脚本，别再靠眼睛。
 *
 * 门槛：正文 4.5；图形边界 1.5（卡片描边刻意压低，单独按 1.4 收）。
 * 只登记**真实出现过**的配对 —— 理论组合不进表，否则会为了一个不存在的
 * 场景去改配色（这轮就差点因为「三级灰压在 n-25 上」去动 --n-400，
 * 而实际上 n-25 底上放的字是 --ink 和朱砂大字）。
 *
 * 用法：node tools/contrast.js
 * 退出码 0 = 全部达标；1 = 有配对低于门槛，或令牌在 wxss 里找不到了（脚本与代码脱节）。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'app.wxss'), 'utf8');

function collectWxss(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) collectWxss(p, out);
    else if (name.endsWith('.wxss')) out.push(fs.readFileSync(p, 'utf8'));
  }
  return out;
}
// 有些色值（浮卡底 #2E2820）写在页面 wxss 里而不在 app.wxss，查漂移时一起算
const allCss = [css, ...collectWxss(path.join(ROOT, 'pages'))].join('\n');

function lum(hex) {
  const ch = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function ratio(a, b) {
  const l1 = lum(a), l2 = lum(b);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS = [
  // ---- 浅色：纸 #FDFBF6 / 卡 #FDFBF6
  ['浅·正文 ink on 纸',          '#3A3A38', '#FDFBF6', 4.5],
  ['浅·二级 ink-2 on 纸',        '#6C675F', '#FDFBF6', 4.5],
  ['浅·三级 ink-3 on 纸',        '#7A7365', '#FDFBF6', 4.5],
  ['浅·朱砂浅 a600 on 纸',        '#CC5E3A', '#FDFBF6', 3.0],  // 只用于 >=32rpx 判断性数字/图形
  ['浅·朱砂深 a700 on 纸',        '#A0462D', '#FDFBF6', 4.5],  // 小字朱砂必须走这一档
  ['浅·按钮白字 on 朱砂实心',      '#FFFFFF', '#BF5330', 4.5],
  ['浅·到期条字 a700 on a50',     '#A0462D', '#F7E5DA', 4.5],
  ['浅·冷静字 s-cool on 底',      '#55695D', '#E6EBE2', 4.5],
  ['浅·已决字 s-done on 底',      '#5F6C55', '#E9EADF', 4.5],
  // 卡片描边只做"纸的暗示"，刻意压到 1.42；门槛按 1.4 收，不追图形边界的 3.0
  ['浅·卡描边 vs 卡底（图形）',    '#DDD4C2', '#FDFBF6', 1.4],
  ['浅·条形轨道 vs 卡底（图形）',   '#D2C8B4', '#FDFBF6', 1.5],
  ['浅·次按钮边框 vs 卡底',        '#D9D0BE', '#FDFBF6', 1.45],

  // ---- 深色：暖褐旧纸
  ['深·正文 ink on 卡',          '#EFE9DE', '#221E19', 4.5],
  ['深·二级 ink-2 on 卡',        '#BDB5A7', '#221E19', 4.5],
  ['深·三级 ink-3 on 卡',        '#8E877A', '#221E19', 4.5],
  ['深·朱砂浅 a600 on 卡',        '#DE7B4F', '#221E19', 4.5],
  ['深·朱砂深 a700 on 卡',        '#EC9A73', '#221E19', 4.5],
  ['深·按钮深字 on 朱砂实心',      '#10161A', '#DE7B4F', 4.5],
  ['深·到期条字 on a50',          '#EC9A73', '#3A2A22', 4.5],
  ['深·浮卡正字 on 浮卡底',        '#EFE9DE', '#2E2820', 4.5],
  // 深色卡底几乎融进地色（面差只有 1.12），全靠这圈描边把"纸"托出来，
  // 1.57 时在深色样张上仍然糊成一片，加到 1.84 才立住
  ['深·卡描边 vs 卡底（图形）',    '#514839', '#221E19', 1.8],
  ['深·条形轨道 vs 卡（图形）',    '#4A4237', '#221E19', 1.5],
  ['深·次按钮边框 vs 卡底',        '#4A443A', '#221E19', 1.45]
];

let fail = 0;
console.log('对比度核验（浅色纸底 / 深色暖褐）\n');
for (const [label, fg, bg, min] of PAIRS) {
  // 防漂移：色值必须还写在某个 wxss 里，否则说明改了色没回来同步脚本
  for (const hex of [fg, bg]) {
    if (!new RegExp(hex, 'i').test(allCss)) {
      console.log(`  ✗ ${label}  —— ${hex} 已不在任何 wxss 中，脚本与令牌脱节`);
      fail++;
    }
  }
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) fail++;
  console.log(`  ${ok ? '✓' : '✗'} ${label.padEnd(26)} ${r.toFixed(2)}:1  门槛 ${min}:1`);
}

// ---- 数字字体栈：必须显式定义，页面里不能再有 font-family: inherit
if (!/--f-num\s*:/.test(css)) {
  console.log('\n  ✗ app.wxss 里没有定义 --f-num：数字会退回父级字体，楷体块里就是楷体');
  fail++;
}
const offenders = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.wxss')) {
      fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((line, i) => {
        if (/font-family:\s*inherit/.test(line)) offenders.push(`${path.relative(ROOT, p)}:${i + 1}`);
      });
    }
  }
})(path.join(ROOT, 'pages'));
if (offenders.length) {
  console.log(`\n  ✗ 仍有 ${offenders.length} 处 font-family: inherit（应写 var(--f-num)）：`);
  offenders.forEach(o => console.log('      ' + o));
  fail++;
} else {
  console.log('\n  ✓ 数字字体栈已显式化，页面里没有 font-family: inherit');
}

// ---- 原生弹窗的安全色：showModal 不吃 CSS 变量，js 里写死浅色红会在深色弹窗上变暗
// 唯一允许出现这两个十六进制值的地方是 utils/theme.js（dangerText 的定义处）
const hardCodedDanger = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.js') && path.basename(p) !== 'theme.js') {
      fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((line, i) => {
        if (/#C4382F|#E4736A/i.test(line)) hardCodedDanger.push(`${path.relative(ROOT, p)}:${i + 1}`);
      });
    }
  }
})(path.join(ROOT, 'pages'));
if (hardCodedDanger.length) {
  console.log(`\n  ✗ ${hardCodedDanger.length} 处 showModal 危险色写死（应改 theme.dangerText()）：`);
  hardCodedDanger.forEach(o => console.log('      ' + o));
  fail++;
} else {
  console.log('\n  ✓ 弹窗危险色都跟随主题，没有写死的浅色红');
}

console.log(fail ? `\n${fail} 项不达标` : '\n全部达标');
process.exit(fail ? 1 : 0);
