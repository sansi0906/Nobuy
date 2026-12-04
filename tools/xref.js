#!/usr/bin/env node
/**
 * 交叉引用体检：找"声明了没用"与"用了没声明"。
 *
 * 三类丢失，都是静态能查、肉眼看不出、真机才发作的：
 *   1. wxss 里裸引用 var(--x) 而 --x 从未定义 —— 该属性静默失效、退回初值；
 *      带兜底的 var(--x, y) 不算（--i 就是靠内联 style 注入，必须兜底）；
 *   2. wxml 用了写死的 class 而任何 wxss 都没定义 —— 结构在，样式是空的；
 *   3. wxss 定义了 .a 但 wxml 从未引用 —— 改版时漏删的死样式。
 *
 * 动态类（class="nom"、class="cd-value-{{phase}}"）静态判断不了，单独列出供人工核对。
 *
 * 用法：node tools/xref.js
 * 退出码 1 = 存在第 1 类（真 bug）。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PAGES = path.join(ROOT, 'pages');

function walk(dir, ext, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, ext, out);
    else if (name.endsWith(ext)) out.push(p);
  }
  return out;
}

const wxssFiles = [path.join(ROOT, 'app.wxss'), ...walk(PAGES, '.wxss')];
const wxmlFiles = walk(PAGES, '.wxml');
const allWxss = wxssFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');
const allWxml = wxmlFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');

/* ---------- 1. 令牌 ---------- */
const defined = new Set();
for (const m of allWxss.matchAll(/(--[a-z0-9-]+)\s*:/gi)) defined.add(m[1]);

const bareUses = new Map();   // 裸引用
const fallbackUses = new Set(); // 带兜底
for (const f of wxssFiles) {
  fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {
    for (const m of line.matchAll(/var\(\s*(--[a-z0-9-]+)\s*(,)?/gi)) {
      const t = m[1];
      if (m[2]) { fallbackUses.add(t); continue; }
      if (!bareUses.has(t)) bareUses.set(t, []);
      bareUses.get(t).push(`${path.relative(ROOT, f)}:${i + 1}`);
    }
  });
}
const missing = [...bareUses.entries()].filter(([t]) => !defined.has(t));
const unused = [...defined].filter(t => !bareUses.has(t) && !fallbackUses.has(t));

console.log('== 1. 令牌：裸引用 vs 定义');
if (missing.length) {
  for (const [t, locs] of missing) {
    console.log(`  ✗ ${t} 未定义，却裸引用 ${locs.length} 处：${locs.slice(0, 3).join(', ')}${locs.length > 3 ? ' …' : ''}`);
  }
} else {
  console.log('  ✓ 所有裸引用都有定义');
}
if (unused.length) console.log(`  · 定义了但没人用（${unused.length}）：${unused.join(' ')}`);

/* ---------- 2/3. class ---------- */
function classesInWxss(text) {
  const set = new Set();
  const stripped = text.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of stripped.matchAll(/\.([a-zA-Z][\w-]*)/g)) set.add(m[1]);
  return set;
}

// wxml 的 class 分三种：写死 / 前缀拼接（cd-value-{{phase}}）/ 整段动态（{{themeClass}}）
function classesInWxml(text) {
  const exact = new Set(), prefixes = new Set(), dynamicVars = new Set();
  const stripped = text.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of stripped.matchAll(/class="([^"]*)"/g)) {
    const raw = m[1];
    // 三目里的字面量一定是类名
    for (const lit of raw.matchAll(/'([^']*)'|"([^"]*)"/g)) {
      for (const c of (lit[1] || lit[2] || '').split(/\s+/)) if (c) exact.add(c);
    }
    const whole = raw.trim().match(/^\{\{\s*([a-zA-Z_]\w*)\s*\}\}$/);
    if (whole) { dynamicVars.add(whole[1]); continue; }

    for (const tok of raw.split('{{').length > 1
      ? raw.replace(/\{\{[\s\S]*?\}\}/g, '\u00a7').split(/\s+/)
      : raw.split(/\s+/)) {
      if (!tok) continue;
      if (tok === '\u00a7') continue;
      if (tok.includes('\u00a7')) {
        const p = tok.replace('\u00a7', '');
        if (p) prefixes.add(p);
      } else exact.add(tok);
    }
  }
  return { exact, prefixes, dynamicVars };
}

const wxssClasses = new Set();
for (const f of wxssFiles) for (const c of classesInWxss(fs.readFileSync(f, 'utf8'))) wxssClasses.add(c);

const usedExact = new Set(), usedPrefixes = new Set(), dynVars = new Set();
for (const f of wxmlFiles) {
  const r = classesInWxml(fs.readFileSync(f, 'utf8'));
  r.exact.forEach(c => usedExact.add(c));
  r.prefixes.forEach(c => usedPrefixes.add(c));
  r.dynamicVars.forEach(c => dynVars.add(c));
}

// 前缀拼接：只要 wxss 里有任何一个以该前缀开头的类，就算有样式
const undefExact = [...usedExact].filter(c => {
  if (wxssClasses.has(c)) return false;
  // 类名由前缀衍生（如 item 与 item-expired 并存）时按前缀家族判定
  return ![...wxssClasses].some(k => k.startsWith(c + '-'));
});
const undefPrefixes = [...usedPrefixes].filter(p => ![...wxssClasses].some(k => k.startsWith(p)));

console.log('\n== 2. class：写死了但没有任何样式');
if (!undefExact.length && !undefPrefixes.length) {
  console.log('  ✓ 无');
} else {
  undefExact.forEach(c => console.log(`  ✗ .${c}`));
  undefPrefixes.forEach(p => console.log(`  ✗ ${p}*（前缀无任何匹配）`));
}

const dead = [...wxssClasses].filter(c => !usedExact.has(c) && !allWxml.includes(c));
console.log('\n== 3. class：定义了但 wxml 从未出现（疑似死样式）');
if (!dead.length) console.log('  ✓ 无');
else console.log(`  · ${dead.length} 个：${dead.slice(0, 40).join(' ')}${dead.length > 40 ? ' …' : ''}`);

if (dynVars.size) {
  console.log('\n== 4. 整段由 JS 决定的 class（人工核对用）');
  console.log(`  · ${[...dynVars].join(' ')}`);
}

console.log(missing.length ? `\n${missing.length} 处令牌裸引用未定义（真 bug）` : '\n无致命问题');
process.exit(missing.length ? 1 : 0);
