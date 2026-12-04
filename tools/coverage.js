#!/usr/bin/env node
/**
 * 单测覆盖缺口：storage.js 导出的每个名字，在 test_storage.js 里有没有被直接引用。
 * 只统计"出现在 assert 或调用位置"的，不追求严格行覆盖 —— 目的是把"从没被点名过"的函数挑出来。
 *
 * 用法：node tools/coverage.js
 * 只报告，不判错（有些导出是常量表，本来就不需要单独断言）。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const store = fs.readFileSync(path.join(ROOT, 'utils/storage.js'), 'utf8');
const tests = fs.readFileSync(path.join(ROOT, 'tools/test_storage.js'), 'utf8');
const e2e = fs.readFileSync(path.join(ROOT, 'tools/e2e.js'), 'utf8');

const block = store.match(/module\.exports\s*=\s*\{([\s\S]*?)\n\};/);
if (!block) { console.error('没找到 module.exports 块'); process.exit(1); }
const names = block[1]
  .split(',')
  .map(s => s.trim().split(':')[0].trim())
  .filter(n => /^[A-Za-z_$][\w$]*$/.test(n));

const unused = names.filter(n => !new RegExp('\\b' + n + '\\b').test(tests));
const notInE2E = names.filter(n => !new RegExp('\\b' + n + '\\b').test(e2e));

// 常量表不需要断言，单列出来免得看着像缺口
const CONSTS = new Set(['DURATIONS', 'DEFAULT_CATEGORIES', 'FALLBACK_CATEGORY',
  'MAX_CATEGORY_NAME', 'MAX_CATEGORIES', 'ACHIEVEMENT_GROUPS', 'PROMOS',
  'AMOUNT_BUCKETS', 'MAX_PRICE', 'MAX_QTY']);

const realGap = unused.filter(n => !CONSTS.has(n));

console.log(`storage.js 导出 ${names.length} 个名字`);
console.log(`单测里没点过名：${unused.length} 个`);
console.log(`  其中是常量表、本就不必单独断言：${unused.filter(n => CONSTS.has(n)).length} 个`);
console.log(`  真正缺覆盖：${realGap.length} 个`);
if (realGap.length) console.log('    ' + realGap.join(' '));
console.log(`\ne2e 里没出现过：${notInE2E.length} 个`);
if (notInE2E.length) console.log('    ' + notInE2E.join(' '));
