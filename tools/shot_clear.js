/**
 * tools/shot_clear.js —— 檐下「清空」就地确认面板截图
 * 用法：node tools/shot_clear.js
 */
const automator = require('miniprogram-automator');
const net = require('net');
const fs = require('fs');
const path = require('path');

const PORT = 9420;
const OUT = 'E:\\itsme\\NoBuy\\docs\\shots';

function portOpen() {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port: PORT });
    const done = (v) => { try { s.destroy(); } catch (e) {} resolve(v); };
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
    setTimeout(() => done(false), 1200);
  });
}

(async () => {
  if (!await portOpen()) throw new Error('9420 没在监听');
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:' + PORT });
  try {
    const page = await mp.reLaunch('/pages/mine/mine');
    await new Promise((r) => setTimeout(r, 2500));
    const rows = await page.$$('.row');
    for (const r of rows) {
      if (/数据管理/.test(await r.text())) { await r.tap(); break; }
    }
    await new Promise((r) => setTimeout(r, 900));
    const danger = await (await mp.currentPage()).$('.row-danger');
    await danger.tap();
    await new Promise((r) => setTimeout(r, 900));
    const p = path.join(OUT, 'v26-clear-panel.png');
    if (fs.existsSync(p)) fs.unlinkSync(p);
    await mp.screenshot({ path: p });
    console.log('截图：' + p);
  } finally {
    try { await mp.disconnect(); } catch (e) {}
  }
  process.exit(0);
})().catch((e) => { console.error('FAIL ' + (e && (e.stack || e.message))); process.exit(1); });
