/**
 * tools/e2e.js —— 小程序界面级自动回归（miniprogram-automator）
 *
 * 前置：开发者工具 → 设置 → 安全设置 → 打开「服务端口」；工具保持打开。
 * 运行：node tools/e2e.js
 *
 * 本机适配：
 *   - 安装路径含中文，automator 自带 launch 起不来 CLI → 先用 cli.bat 开 9420 端口再连；
 *   - 断言以渲染结果（元素 + 文本）为准，不依赖 page.data 快照；
 *   - wx.showModal / showActionSheet / showToast 点不到，mock 成「记录标题」，
 *     用于断言「点了按钮确实弹了正确的框」；框确认后的写入由 test_storage.js 覆盖。
 */
const automator = require('miniprogram-automator');

const PROJECT_PATH = 'E:\\itsme\\NoBuy';
const IDE_DIR = 'D:\\微信web开发者工具';
const AUTO_PORT = 9420;

const DAY = 86400000;
// 过期种子统一用这个天数，断言从它生成，改种子不会再连带动文案断言
const OVERDUE_DAYS = 3;
const results = [];
let restarts = 0;

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '  —— ' + detail : ''));
}

function startIde() {
  // 用 spawn 分离进程拉起工具：execSync 在工具已经开着时会卡在
  // 「是否复用当前窗口」的交互提示上（没有 stdin 可供输入），整个脚本就挂住
  const { spawn } = require('child_process');
  const child = spawn(
    'cmd.exe',
    ['/c', 'echo y| .\\cli.bat auto --project "' + PROJECT_PATH + '" --auto-port ' + AUTO_PORT],
    { cwd: IDE_DIR, detached: true, stdio: 'ignore', windowsHide: true }
  );
  child.unref();
}

// 只有会话真的废了（连接不上 / 卡住不回包）才走这里。
// 每次重启工具，Electron 都会把一批缓存与配置换进拾遗（单条 0–7 KB，
// 一次几百条），所以重启次数要省着用：正常跑完不重启，留着窗口给下一轮。
function restartIde() {
  const { spawnSync } = require('child_process');
  restarts++;
  console.log('重启开发者工具（第 ' + restarts + ' 次）…');
  spawnSync('cmd.exe', ['/c', '.\\cli.bat close --project "' + PROJECT_PATH + '"'],
    { cwd: IDE_DIR, stdio: 'ignore', windowsHide: true, timeout: 30000 });
  return sleep(5000).then(() => {
    startIde();
    return waitPort(90000);
  });
}

async function waitPort(ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await portOpen()) return true;
    await sleep(2000);
  }
  return false;
}

async function connectIde() {
  // 先试直连：IDE 已经开着 9420 端口时，不再重复拉起工具/新开窗口
  for (let i = 0; i < 3; i++) {
    try {
      return await automator.connect({ wsEndpoint: 'ws://127.0.0.1:' + AUTO_PORT });
    } catch (e) { /* 端口没开，往下走拉起流程 */ }
    await sleep(1500);
  }
  startIde();
  if (!await waitPort(90000)) throw new Error('自动化端口 ' + AUTO_PORT + ' 未就绪');
  let lastErr;
  for (let i = 0; i < 5; i++) {
    try {
      return await automator.connect({ wsEndpoint: 'ws://127.0.0.1:' + AUTO_PORT });
    } catch (e) {
      lastErr = e;
      await sleep(3000);
    }
  }
  throw lastErr;
}

const TAB_PAGES = ['/pages/index/index', '/pages/trash/trash', '/pages/analysis/analysis', '/pages/mine/mine'];

// 同一个 IDE 窗口里连续跑：能回退就 navigateBack，能切 tab 就 switchTab，
// 只有目标与当前完全相同时才重新加载，避免每条用例都重新 launch 一遍应用
async function ensureIndex(mp) {
  for (let i = 0; i < 9; i++) {
    const cur = await mp.currentPage();
    if (cur && cur.path === 'pages/index/index') return;
    try {
      await mp.navigateBack();
    } catch (e) {
      await mp.switchTab('/pages/index/index');
      await sleep(300);
      return;
    }
    await sleep(300);
  }
  await mp.switchTab('/pages/index/index');
  await sleep(300);
}

async function openPage(mp, url, selector) {
  const cur = await mp.currentPage();
  const curPath = '/' + ((cur && cur.path) || '');
  const basePath = url.split('?')[0];

  if (url === '/pages/index/index') {
    if (curPath !== url) await ensureIndex(mp);
  } else if (TAB_PAGES.indexOf(url) >= 0) {
    await mp.switchTab(url);
    // automator 的 switchTab 偶尔 resolve 了但页面没切过来（还停在上一个 tab），
    // 后面所有断言就会跑在错误的页面上、恰好也通过。必须等到路径真的对上。
    const want = url.slice(1);
    let hit = false;
    for (let i = 0; i < 20; i++) {
      const p = await mp.currentPage();
      if (p && p.path === want) { hit = true; break; }
      await sleep(200);
      if (i === 6 || i === 14) {
        try { await mp.switchTab(url); } catch (e) { /* 再试一次 */ }
      }
    }
    if (!hit) throw new Error('切页没到位：' + url);
  } else if (curPath === basePath) {
    await mp.reLaunch(url);          // 同页不同记录：只能重载这一页
  } else {
    if (curPath !== '/pages/index/index') await ensureIndex(mp);
    await mp.navigateTo(url);
  }

  for (let i = 0; i < 30; i++) {
    const page = await mp.currentPage();
    if (page && page.path) {
      const el = selector ? await page.$(selector) : null;
      if (!selector || el) return page;
    }
    await sleep(250);
  }
  throw new Error('等待元素超时：' + selector);
}

async function waitEl(page, selector) {
  for (let i = 0; i < 25; i++) {
    const el = await page.$(selector);
    if (el) return el;
    await sleep(300);
  }
  throw new Error('元素未出现：' + selector);
}

async function textOf(el) {
  try { return (await el.text()) || ''; } catch (e) { return ''; }
}

async function textOfFirst(page, selector) {
  const el = await page.$(selector);
  return el ? await textOf(el) : '';
}

async function getList(mp) {
  return mp.callWxMethod('getStorageSync', 'wishList') || [];
}

async function getItem(mp, id) {
  return (await getList(mp)).filter((x) => x.id === id)[0] || {};
}

async function lastModal(mp) {
  return mp.callWxMethod('getStorageSync', 'e2e_modal');
}

async function lastToast(mp) {
  return mp.callWxMethod('getStorageSync', 'e2e_toast');
}

async function clearLogs(mp) {
  await mp.callWxMethod('removeStorageSync', 'e2e_modal');
  await mp.callWxMethod('removeStorageSync', 'e2e_toast');
  await mp.callWxMethod('removeStorageSync', 'e2e_sheet');
}

// 9420 已经在听说明开发者工具开着自动化窗口，此时再调 cli.bat auto 会卡在
// 「工具已打开，是否复用」的交互提示上（execSync 里没有 stdin，直接挂住）
function portOpen() {
  const net = require('net');
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port: AUTO_PORT });
    const done = (val) => { try { sock.destroy(); } catch (e) { /* 已关闭 */ } resolve(val); };
    sock.once('connect', () => done(true));
    sock.once('error', () => done(false));
    setTimeout(() => done(false), 1500);
  });
}

// 连上已有会话优先；连不上才重启一次工具。
// forceFresh 用于「刚改过源码、怕工具里是旧包」的场合（node tools/e2e.js --fresh）
// 返回值带 startedByUs：只有自己拉起来的窗口才在跑完关掉，别去关用户正在开的窗口。
async function openSession(forceFresh) {
  let startedByUs = false;
  if (forceFresh) {
    if (await portOpen()) await restartIde();
    startedByUs = true;
  } else if (await portOpen()) {
    console.log('自动化端口 ' + AUTO_PORT + ' 已在，复用当前会话（不重启工具）');
  }
  if (!await portOpen()) {
    console.log('启用开发者工具自动化端口…');
    startIde();
    startedByUs = true;
    if (!await waitPort(90000)) throw new Error('自动化端口 ' + AUTO_PORT + ' 未就绪');
  }
  console.log('连接端口 ' + AUTO_PORT + '…');
  return { mp: await connectIde(), startedByUs };
}

async function suite(mp) {

  await mp.mockWxMethod('showModal', function (opts) {
    try { wx.setStorageSync('e2e_modal', (opts && opts.title) || 'no-title'); } catch (e) { /* 忽略 */ }
    return {};
  });
  await mp.mockWxMethod('showToast', function (opts) {
    try { wx.setStorageSync('e2e_toast', (opts && opts.title) || 'no-title'); } catch (e) { /* 忽略 */ }
    return {};
  });
  await mp.mockWxMethod('showActionSheet', function (opts) {
    try { wx.setStorageSync('e2e_sheet', ((opts && opts.itemList) || []).join('|')); } catch (e) { /* 忽略 */ }
    return {};
  });

  const now = Date.now();
  await mp.callWxMethod('setStorageSync', 'wishList', [
    {
      id: 'e2e_expired', name: 'E2E 过期项', price: 148.88, qty: 1, remark: '自动化', category: '数码',
      state: 'cooling', createTime: now - (OVERDUE_DAYS + 2) * DAY, endTime: now - OVERDUE_DAYS * DAY
    },
    {
      id: 'e2e_counting', name: 'E2E 静置', price: 699, qty: 1, remark: '', category: '数码',
      state: 'cooling', createTime: now - DAY, endTime: now + 2 * DAY
    },
    {
      id: 'e2e_bought', name: 'E2E 已买项', price: 20, qty: 1, remark: '', category: '其他',
      state: 'bought', createTime: now - 2 * DAY, endTime: now - DAY, decidedAt: now - DAY
    },
    {
      id: 'e2e_skipped', name: 'E2E 忍住项', price: 100, qty: 1, remark: '', category: '其他',
      state: 'skipped', createTime: now - 3 * DAY, endTime: now - 2 * DAY, decidedAt: now - DAY
    },
    {
      id: 'e2e_trashed', name: 'E2E 拾遗项', price: 88, qty: 1, remark: '', category: '数码',
      state: 'trashed', createTime: now - 2 * DAY, endTime: now - DAY, trashedAt: now
    }
  ]);
  await mp.callWxMethod('setStorageSync', 'onboardDone', 1);
  await mp.callWxMethod('setStorageSync', 'userProfile', {});
  await mp.callWxMethod('setStorageSync', 'deckLater', ''); // 上一轮「待从容」会跨轮残留
  // 种子数据写完后必须整页重载：mp.launch 时临案已经用「上一次跑完留下的数据」
  // 渲染过一次，此时 currentPage 仍是 index，openPage 不会再导航 → 断言读到旧缓存
  // （曾表现为「有 2 件冷静期过了」，而种子只有 1 件过期）
  await mp.reLaunch('/pages/index/index');
  await sleep(1200);
  await clearLogs(mp);

  // ---------------- 临案 ----------------
  try {
    const page = await openPage(mp, '/pages/index/index', '.deck');
    const deckName = await textOf(await page.$('.deck-name'));
    record('临案-到期浮动卡名称', deckName === 'E2E 过期项', deckName);

    const deckMeta = await textOf(await page.$('.deck-meta'));
    record('临案-浮动卡到期文案', new RegExp('冷静期已过 ' + OVERDUE_DAYS + ' 天').test(deckMeta), deckMeta);

    const deckBtns = await page.$$('.deck-btn');
    const deckLater = await textOf(await page.$('.deck-later'));
    record('临案-浮动卡三个操作', deckBtns.length === 2 && /待从容/.test(deckLater),
      '按钮=' + deckBtns.length + ' / ' + deckLater);

    // 价格位常显：有价格就写「¥数字」，没价格写「未填价格」（不再显示 ¥0——
    // ¥0 在「省下 ¥X」的语境里会被读成「省了 0 元」，比不显示更糟）
    const deckPrice = await page.$('.deck-price');
    const priceText = await textOf(deckPrice);
    record('临案-浮卡价格位常显', /^¥/.test(priceText), priceText);
    const ariaOk = [];
    for (const btn of deckBtns) ariaOk.push(await btn.attribute('aria-label'));
    record('临案-浮卡按钮有读屏文案',
      ariaOk.every(t => !!t) && (await page.$('.deck-later')).attribute('aria-label') !== null,
      ariaOk.join(' / '));

    // 拖拽限位：拖到很远且不松手，卡片也不能被拽出屏幕（曾把卡片留在屏幕外像界面坏了）
    const tp = (x, y) => [{ identifier: 0, pageX: x, pageY: y, clientX: x, clientY: y }];
    const card = async () => page.$('.deck-card');
    await (await card()).touchstart({ touches: tp(300, 500) });
    await (await card()).touchmove({ touches: tp(20, 500) });
    await sleep(200);
    const dragged = (await page.data()).deckX;
    record('临案-浮卡拖动有限位', Math.abs(dragged) <= 170, 'deckX=' + Math.round(dragged));
    // 拖出去再拖回来松手：回弹到原位，卡片留着
    await (await card()).touchmove({ touches: tp(296, 500) });
    await sleep(80);
    await (await card()).touchend({ touches: [], changeTouches: tp(296, 500) });
    await sleep(400);
    const afterBack = await page.data();
    record('临案-浮卡拖回后松手归位', Math.abs(afterBack.deckX) < 1 && afterBack.deck.length === 1,
      'deckX=' + Math.round(afterBack.deckX) + ' 卡片=' + afterBack.deck.length);

    // 左右甩出去 = 待从容：卡片离场、写当天记录、顶部条接手
    await (await card()).touchstart({ touches: tp(300, 500) });
    await (await card()).touchmove({ touches: tp(170, 500) });
    await sleep(80);
    await (await card()).touchend({ touches: [], changeTouches: tp(170, 500) });
    await sleep(700);
    const afterSwipe = await page.data();
    const swipeRec = await mp.callWxMethod('getStorageSync', 'deckLater');
    record('临案-左右滑动等同待从容',
      afterSwipe.deck.length === 0 && (await page.$$('.due')).length === 1 &&
      ((swipeRec && swipeRec.ids) || []).length === 1,
      '卡片=' + afterSwipe.deck.length + ' 记录=' + JSON.stringify(swipeRec));

    // 叫回来，接着验按钮路径
    await (await page.$('.due')).tap();
    await sleep(700);
    record('临案-甩动后可从提示条召回', (await page.$$('.deck')).length === 1,
      '卡片=' + (await page.$$('.deck')).length);

    // 待从容：这张收起，顶部提示条接手
    await (await page.$('.deck-later')).tap();
    await sleep(600);
    record('临案-待从容收起卡片', (await page.$$('.deck')).length === 0 &&
      /1 件已到期/.test(await textOf(await page.$('.due-title'))),
      '卡片=' + (await page.$$('.deck')).length + ' 提示条=' + (await page.$$('.due')).length);

    // 记录应该落在当天
    const rec = await mp.callWxMethod('getStorageSync', 'deckLater');
    const today = (() => { const d = new Date(); const p = n => (n < 10 ? '0' + n : '' + n); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })();
    record('临案-待从容写入当天记录', !!rec && rec.date === today && (rec.ids || []).length === 1,
      JSON.stringify(rec));

    // 切走再切回：今天不再弹卡片，但提示条还在
    await mp.switchTab('/pages/trash/trash');
    await sleep(700);
    await mp.switchTab('/pages/index/index');
    await sleep(900);
    record('临案-待从容当天不再弹', (await page.$$('.deck')).length === 0 &&
      (await page.$$('.due')).length === 1,
      '卡片=' + (await page.$$('.deck')).length + ' 提示条=' + (await page.$$('.due')).length);

    // 点提示条把卡片重新叫出来
    await (await page.$('.due')).tap();
    await sleep(700);
    record('临案-提示条可召回卡片', (await page.$$('.deck')).length === 1,
      '卡片=' + (await page.$$('.deck')).length);

    // 记录改成昨天：跨零点应自动失效，卡片重新出现
    await mp.callWxMethod('setStorageSync', 'deckLater', { date: '2000-01-01', ids: rec.ids });
    await mp.switchTab('/pages/trash/trash');
    await sleep(700);
    await mp.switchTab('/pages/index/index');
    await sleep(900);
    record('临案-跨零点旧记录失效', (await page.$$('.deck')).length === 1,
      '卡片=' + (await page.$$('.deck')).length);

    // 收起卡片，后面的用例不被浮层挡住
    await (await page.$('.deck-later')).tap();
    await sleep(700);

    const items = await page.$$('.item');
    record('临案-静置列表条数', items.length === 2, '条数=' + items.length);

    const firstName = await textOf(await page.$('.item .item-name'));
    record('临案-过期项置顶', firstName === 'E2E 过期项', '首条=' + firstName);

    const firstCd = await textOf(await page.$('.item .cd-value'));
    record('临案-倒计时显示已过期', /冷静期已过/.test(firstCd), firstCd);

    const seg = await page.$$('.seg-item');
    record('临案-三段 tab', seg.length === 3, 'tab=' + seg.length);

    // 切到「遂了心意」
    await seg[2].tap();
    await sleep(500);
    const boughtNames = await page.$$('.item');
    const boughtDate = await textOfFirst(page, '.item .item-date');
    record('临案-遂了心意 tab 文案', boughtNames.length === 1 && /遂了心意/.test(boughtDate),
      '条数=' + boughtNames.length + ' 文案=' + boughtDate);

    // 切到「留待来日」
    const seg2 = await page.$$('.seg-item');
    await seg2[1].tap();
    await sleep(500);
    const skipDate = await textOfFirst(page, '.item .item-date');
    record('临案-留待来日 tab 文案', /留待来日/.test(skipDate), '文案=' + skipDate);

    // 切回静置
    const seg3 = await page.$$('.seg-item');
    await seg3[0].tap();
    await sleep(400);
  } catch (e) {
    record('临案-渲染', false, e.message);
  }

  // ---------------- 到期条只留在临案 ----------------
  try {
    const tabs = [
      ['/pages/trash/trash', '拾遗'],
      ['/pages/analysis/analysis', '素念'],
      ['/pages/mine/mine', '我的']
    ];
    for (const pair of tabs) {
      await mp.switchTab(pair[0]);
      await sleep(800);
      const p = await mp.currentPage();
      const n = (await p.$$('.due')).length;
      // 设置页、拾遗、素念都不是处理到期的地方，多一条只会到处催人
      record('到期条-' + pair[1] + '不出现', n === 0, '条数=' + n);
    }

    await mp.switchTab('/pages/index/index');
    await sleep(900);
    const home = await mp.currentPage();
    const title = await textOfFirst(home, '.due-title');
    record('到期条-只在临案出现', /1 件已到期/.test(title || ''), title || '未出现');
    await (await home.$('.due')).tap();
    await sleep(1100);
    const after = await mp.currentPage();
    record('到期条-点临案条叫出浮卡',
      /index/.test(after.path) && (await after.$$('.deck')).length === 1,
      '页=' + after.path + ' 卡片=' + (await after.$$('.deck')).length);
  } catch (e) {
    record('到期条-只在临案', false, e.message);
  }

  // ---------------- 素念 ----------------
  try {
    const an = await openPage(mp, '/pages/analysis/analysis', '.note-card');
    const lead = await textOfFirst(an, '.page-lead');
    record('素念-顶部说明', /最容易心动/.test(lead), lead);

    const savedMoney = await textOf(await an.$('.sum-money'));
    record('素念-汇总累计省下', /¥100/.test(savedMoney), savedMoney);

    const noteLines = await an.$$('.note-line');
    const noteTexts = [];
    for (const l of noteLines) noteTexts.push(await textOf(l));
    record('素念-汇总是三句话而非三栏数字', noteLines.length === 3 && noteTexts[0].indexOf('件') > -1,
      '行=' + noteLines.length + ' 首句=' + noteTexts[0]);

    const bars = await an.$$('.bar-row');
    record('素念-分类与金额条形图', bars.length >= 4, '条形=' + bars.length);

    const barMoneys = await an.$$('.bar-money');
    const catCount = ((await an.data()).categories || []).length;
    const firstMoney = barMoneys.length ? await textOf(barMoneys[0]) : '';
    record('素念-分类行并列显示金额', catCount > 0 && barMoneys.length === catCount && /^¥/.test(firstMoney),
      '分类=' + catCount + ' 金额=' + barMoneys.length + ' 首行=' + firstMoney);

    const promoNum = await textOf(await an.$('.promo-num'));
    const promoName = await textOf(await an.$('.promo-name'));
    record('素念-下个大促倒计时', /\d+天/.test(promoNum) && /距离/.test(promoName), promoNum + ' ' + promoName);

    const personaTitle = await textOf(await an.$('.persona-title'));
    const tags = await an.$$('.persona-tag');
    record('素念-画像与标签', !!personaTitle && tags.length === 3, personaTitle + ' / 标签=' + tags.length);
    const titleOk = ['周末最容易心动', '深夜最容易心动', '心动没有固定时间'].indexOf(personaTitle) >= 0;
    const firstTag = tags.length ? await textOf(tags[0]) : '';
    record('素念-标题与标签不重复', titleOk && !/型$/.test(firstTag) && /(%|个分类)$/.test(firstTag),
      personaTitle + ' / ' + firstTag);

    const footNote = await textOf(await an.$('.foot-note'));
    record('素念-本地计算说明', /本地完成/.test(footNote) && /不出门/.test(footNote), footNote);
  } catch (e) {
    record('素念-渲染', false, e.message);
  }

  // ---------------- 我的 ----------------
  try {
    const mine = await openPage(mp, '/pages/mine/mine', '.me');
    const meName = await textOf(await mine.$('.me-name'));
    record('檐下-无昵称占位文案', meName === '头像与昵称', meName);
    // 没设置时右侧是「设置」两个字、且没有箭头：点进去是补资料，不是进二级页
    const meAct = await textOfFirst(mine, '.me-act');
    record('檐下-未设置时右侧写设置且无箭头',
      meAct === '设置' && (await mine.$$('.me-arrow')).length === 0,
      '右侧=' + meAct + ' 箭头=' + (await mine.$$('.me-arrow')).length);

    record('檐下-已无冷静记录卡',
      (await mine.$$('.record-card')).length === 0 && (await mine.$$('.sum-num')).length === 0,
      '卡=' + (await mine.$$('.record-card')).length + ' 数字=' + (await mine.$$('.sum-num')).length);

    const achLabel = await textOfFirst(mine, '.row-label');
    const achValue = await textOfFirst(mine, '.row-value');
    record('檐下-成就入口', achLabel === '我的成就' && /已达成 \d+\/18/.test(achValue),
      achLabel + ' / ' + achValue);

    await clearLogs(mp);
    // 数据管理默认收起，先点开再点清空
    const dataRow = await waitEl(mine, '.row');
    const rows = await mine.$$('.row');
    let dataTap = null;
    for (const r of rows) {
      if (/数据管理/.test(await textOf(r))) { dataTap = r; break; }
    }
    if (!dataTap && dataRow) dataTap = dataRow;
    await dataTap.tap();
    await sleep(500);
    const clearRow = await waitEl(mine, '.row-danger');
    await clearRow.tap();
    await sleep(600);
    // 清空确认改成就地展开：一块标题 + 两个真按钮，不再走原生弹窗
    const clearTitle = (await textOfFirst(mine, '.clear-title')) || '';
    record('檐下-清空确认就地展开', /全删掉/.test(clearTitle), '标题=' + clearTitle);
    const clearBtnCount = (await mine.$$('.clear-btn')).length;
    const clearBtnText = (await textOfFirst(mine, '.clear-btn')) || '';
    record('檐下-清空先给导出出口', clearBtnCount === 2 && /先导出备份/.test(clearBtnText),
      '按钮=' + clearBtnCount + ' 首个=' + clearBtnText);
  } catch (e) {
    record('檐下-渲染', false, e.message);
  }

  // ---------------- 成就 ----------------
  try {
    const ach = await openPage(mp, '/pages/achievements/achievements', '.coin-grid');
    const seals = await ach.$$('.seal');
    record('成就-18 枚印章（坚持组已隐藏）', seals.length === 18, '印章=' + seals.length);

    const groups = await ach.$$('.group');
    record('成就-两组维度', groups.length === 2, '分组=' + groups.length);

    const notes = await ach.$$('.group-note');
    record('成就-无解释性组说明', notes.length === 0, '说明=' + notes.length);

    const lit = await ach.$$('.seal-on');
    record('成就-按数据点亮', lit.length >= 1, '点亮=' + lit.length);

    const headNum = await textOf(await ach.$('.head-num'));
    record('成就-进度数字', /\d+\/18/.test(headNum), headNum);

    const bar = await ach.$('.head-bar');
    record('成就-顶部进度条已移除', bar === null, bar ? '仍有横线' : '无');

    const foot = await ach.$('.foot');
    const sealTexts = [];
    for (const s of seals) sealTexts.push(await textOf(s));
    record('成就-无底部提示且不显示「已达成」尾字',
      foot === null && !sealTexts.join('|').includes('已达成'),
      'foot=' + (foot ? '有' : '无') + ' 印章文本=' + sealTexts.length);

    const headLabel = await textOfFirst(ach, '.head-label');
    record('成就-页内称已达成成就', headLabel === '已达成成就', headLabel);
  } catch (e) {
    record('成就-渲染', false, e.message);
  }

  // ---------------- 关于 ----------------
  try {
    const about = await openPage(mp, '/pages/about/about', '.brand');
    const name = await textOf(await about.$('.name'));
    record('关于-品牌名', name === '念起且缓', name);

    const aboutTitles = await about.$$('.sec-title');
    const titleTexts = [];
    for (const t of aboutTitles) titleTexts.push(await textOf(t));
    const titleAll = titleTexts.join('|');
    record('关于-三段结构（程序/功能/存储）',
      aboutTitles.length === 3 && /程序简介/.test(titleAll) && /功能简介/.test(titleAll) && /存储说明/.test(titleAll),
      '分节=' + titleAll);

    const lead = await textOfFirst(about, '.intro-lead');
    const sign = await textOfFirst(about, '.intro-sign');
    record('关于-程序简介引语与落款',
      /想买/.test(lead) && /有用/.test(lead) && /小程序/.test(sign),
      lead.slice(0, 14) + '… / ' + sign);

    const feats = await about.$$('.feat');
    const featKeys = [];
    for (const f of feats) featKeys.push(await textOfFirst(f, '.feat-key'));
    const featAll = featKeys.join('|');
    record('关于-功能简介四条', feats.length === 4 && /记一条/.test(featAll) && /选冷静期/.test(featAll) && /到期决定/.test(featAll) && /留下记录/.test(featAll),
      '条数=' + feats.length + ' 名称=' + featAll);

    const kvs = await about.$$('.kv');
    const kvKeys = [];
    for (const k of kvs) kvKeys.push(await textOfFirst(k, '.kv-k'));
    const kvAll = kvKeys.join('|');
    record('关于-存储说明三行', kvs.length === 3 && /存在哪/.test(kvAll) && /会丢吗/.test(kvAll) && /带得走/.test(kvAll),
      '行=' + kvKeys.length + ' 标签=' + kvAll);

    const rows = await about.$$('.row');
    const verVal = await textOfFirst(about, '.row-value');
    record('关于-版本行', rows.length === 1 && /\d+\.\d+\.\d+/.test(verVal),
      '行数=' + rows.length + ' 版本=' + verVal);

    const foot = await textOfFirst(about, '.footer');
    record('关于-页脚免责说明', /不构成任何消费建议/.test(foot), foot);
  } catch (e) {
    record('关于-渲染', false, e.message);
  }

  // ---------------- 我的：客服与小程序码 ----------------
  try {
    const mine2 = await openPage(mp, '/pages/mine/mine', '.row-hit');
    const contactRow = await mine2.$('.row-hit');
    const contactText = await textOf(contactRow);
    const hitBtn = contactRow;
    record('檐下-联系客服入口', /联系客服/.test(contactText) && hitBtn !== null,
      contactText + ' / 热区=' + (hitBtn ? '有' : '无'));

    // 「我的成就」行也有 .row-value，这里按标签定位到「外观」那一行再读档位
    const themeRows = await mine2.$$('.row');
    let themeVal = null;
    for (const r of themeRows) {
      if (/外观/.test(await textOf(r))) { themeVal = await r.$('.row-value'); break; }
    }
    const themeValText = themeVal ? await textOf(themeVal) : '';
    record('檐下-外观档位行', themeVal !== null && /跟随系统|始终浅色/.test(themeValText),
      '档位=' + themeValText);

    await clearLogs(mp);
    const qrRow = await waitEl(mine2, '.row-label');
    const qrRows = await mine2.$$('.row-label');
    let qrTap = null;
    for (const r of qrRows) {
      if (/小程序码/.test(await textOf(r))) qrTap = r;
    }
    if (!qrTap) throw new Error('未找到小程序码入口');
    await qrTap.tap();
    await sleep(500);
    const mask = await mine2.$('.qr-mask');
    record('檐下-小程序码弹层', mask !== null, '弹层=' + (mask ? '显示' : '无'));
  } catch (e) {
    record('檐下-客服与小程序码', false, e.message);
  }

  // ---------------- 个人资料 ----------------
  try {
    const profile = await openPage(mp, '/pages/profile/profile', '.field-input');
    // 预设昵称：一组通用、两字；不再按性别分三套
    const presetTexts = (await profile.$$('.pill')).length
      ? await Promise.all((await profile.$$('.pill')).map((el) => el.text()))
      : [];
    record('资料-预设昵称一组通用',
      presetTexts.length === 5 && presetTexts.join('/') === '清和/月白/松间/归晚/小满',
      '预设=' + presetTexts.join('/'));
    const input = await profile.$('.field-input');
    await input.input('E2E 昵称');
    await sleep(400);
    await clearLogs(mp);
    await (await profile.$('.btn-block')).tap();
    await sleep(700);
    const saved = (await mp.callWxMethod('getStorageSync', 'userProfile')) || {};
    record('资料-昵称保存生效', saved.nickname === 'E2E 昵称', '昵称=' + saved.nickname);

    // 回到我的页：昵称回显，右侧两个字从「设置」变「修改」
    const mine = await openPage(mp, '/pages/mine/mine', '.me-name');
    const meName = await textOf(await mine.$('.me-name'));
    const meAct = await textOfFirst(mine, '.me-act');
    record('檐下-昵称回显且右侧变修改', meName === 'E2E 昵称' && meAct === '修改',
      meName + ' / ' + meAct);
  } catch (e) {
    record('资料-昵称保存生效', false, e.message);
  }

  // ---------------- 详情：静置渲染 ----------------
  try {
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_counting', '.btn-nope');
    const dName = await textOf(await detail.$('.d-name'));
    const nope = await textOf(await detail.$('.btn-nope'));
    const buy = await textOf(await detail.$('.btn-buy'));
    const cdText = await textOfFirst(detail, '.cd-text');
    record('详情-静置渲染', /E2E 静置/.test(dName) && nope === '留待来日' && buy === '遂了心意',
      dName + ' / ' + nope + ' / ' + buy);
    record('详情-倒计时文案', /还剩/.test(cdText), cdText);

    const metaRows = await detail.$$('.meta-row');
    const metaText = metaRows.length ? await textOf(metaRows[0]) : '';
    record('详情-信息卡只留记录于', metaRows.length === 1 && /记录于/.test(metaText),
      '行数=' + metaRows.length + ' / ' + metaText);
  } catch (e) {
    record('详情-静置渲染', false, e.message);
  }

  // ---------------- 详情：编辑 ----------------
  try {
    // 1) 改名保存
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_counting', '.edit-chip');
    await (await detail.$('.edit-chip')).tap();
    await sleep(500);
    const nameInput = await waitEl(detail, '.d-edit-name');
    await nameInput.input('E2E 改名');
    await sleep(300);
    await (await detail.$('.btn-primary')).tap();
    await sleep(700);
    record('详情-编辑改名保存', (await getItem(mp, 'e2e_counting')).name === 'E2E 改名',
      'name=' + (await getItem(mp, 'e2e_counting')).name);
  } catch (e) {
    record('详情-编辑改名保存', false, e.message);
  }

  try {
    // 2) 数量 +1
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_counting', '.edit-chip');
    await (await detail.$('.edit-chip')).tap();
    await sleep(500);
    const qtyBtns = await detail.$$('.qty-btn');
    await qtyBtns[qtyBtns.length - 1].tap();      // ＋
    await sleep(300);
    await (await detail.$('.btn-primary')).tap();
    await sleep(700);
    record('详情-编辑数量加一', (await getItem(mp, 'e2e_counting')).qty === 2,
      'qty=' + (await getItem(mp, 'e2e_counting')).qty);
  } catch (e) {
    record('详情-编辑数量加一', false, e.message);
  }

  try {
    // 3) 取消编辑不落库
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_counting', '.edit-chip');
    await (await detail.$('.edit-chip')).tap();
    await sleep(500);
    await (await waitEl(detail, '.d-edit-name')).input('不该保存的名字');
    await sleep(300);
    await (await detail.$('.btn-ghost')).tap();   // 取消
    await sleep(600);
    record('详情-取消编辑不落库', (await getItem(mp, 'e2e_counting')).name === 'E2E 改名',
      'name=' + (await getItem(mp, 'e2e_counting')).name);
  } catch (e) {
    record('详情-取消编辑不落库', false, e.message);
  }

  try {
    // 4) 空名保存被拦
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_counting', '.edit-chip');
    await (await detail.$('.edit-chip')).tap();
    await sleep(500);
    await clearLogs(mp);
    await (await waitEl(detail, '.d-edit-name')).input('   ');
    await sleep(300);
    await (await detail.$('.btn-primary')).tap();
    await sleep(700);
    record('详情-空名保存被拦', /给它起个名字吧/.test((await lastToast(mp)) || ''), await lastToast(mp));
  } catch (e) {
    record('详情-空名保存被拦', false, e.message);
  }

  // ---------------- 详情：+3 天 ----------------
  try {
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_counting', '.edit-chip');
    const before = (await getItem(mp, 'e2e_counting')).endTime;
    await (await detail.$('.edit-chip')).tap();
    await sleep(500);
    const pills = await detail.$$('.edit-cat');
    let plus3 = null;
    for (const el of pills) {
      if (/\+3\s*天/.test(await textOf(el))) { plus3 = el; break; }
    }
    if (!plus3) throw new Error('未找到 +3 天胶囊');
    const beforeText = await textOf(await detail.$('.edit-label-val'));
    await plus3.tap();
    await sleep(300);
    const preview = await textOf(await detail.$('.edit-label-val'));
    record('详情-冷静期至就地显示新时间',
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(preview) && preview !== beforeText,
      beforeText + ' → ' + preview);
    record('详情-不再有保存后截止提示', (await detail.$$('.extend-tip')).length === 0,
      '提示条=' + (await detail.$$('.extend-tip')).length);
    await (await detail.$('.btn-primary')).tap();
    await sleep(700);
    const delta = Math.round(((await getItem(mp, 'e2e_counting')).endTime - before) / DAY);
    record('详情-延长 +3 天', delta === 3, '延长 ' + delta + ' 天');
  } catch (e) {
    record('详情-延长 +3 天', false, e.message);
  }

  // ---------------- 详情：决策 ----------------
  try {
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_expired', '.btn-nope');
    await clearLogs(mp);
    await (await detail.$('.btn-nope')).tap();
    await sleep(800);
    record('详情-我没买直接标记', (await getItem(mp, 'e2e_expired')).state === 'skipped',
      'state=' + (await getItem(mp, 'e2e_expired')).state);
    record('详情-我没买提示省钱', /没买 · .*还在兜里/.test((await lastToast(mp)) || ''), await lastToast(mp));
  } catch (e) {
    record('详情-我没买直接标记', false, e.message);
  }

  // ---------------- 详情：成果卡 ----------------
  try {
    await sleep(2600); // 画布出图需要一点时间
    const detail = await mp.currentPage();
    const d = await detail.data();
    record('详情-成果卡预览出现', d.cardVisible === true, '预览=' + (d.cardVisible ? '显示' : '无'));
    record('详情-成果卡已出图', !!d.cardPath, '图片=' + (d.cardPath ? '有' : '无'));
    // 收掉浮层，别影响后面的用例
    const btns = await detail.$$('.card-btns .btn');
    if (btns.length) await btns[0].tap();
    await sleep(600);
  } catch (e) {
    record('详情-成果卡预览出现', false, e.message);
  }

  try {
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_expired', '.btn-row .btn');
    const n = (await detail.$$('.btn-row .btn')).length;
    record('详情-我没买后可再做卡片', n === 2, '按钮=' + n);
  } catch (e) {
    record('详情-我没买后可再做卡片', false, e.message);
  }

  // ---------------- 详情：大额购买 ----------------
  try {
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_counting', '.btn-buy');
    await clearLogs(mp);
    await (await detail.$('.btn-buy')).tap();
    await sleep(900);
    const modal = (await lastModal(mp)) || '';
    const path = (await mp.currentPage()).path;
    record('详情-大额买不弹二次确认', modal === '', '弹窗=' + (modal || '无'));
    record('详情-大额买直接进决策页', path === 'pages/decide/decide', '跳转=' + path);
    await mp.navigateBack();
    await sleep(600);
  } catch (e) {
    record('详情-大额买不弹二次确认', false, e.message);
  }

  try {
    // 已决定记录底部是两枚并排按钮（恢复到静置 / 做成卡片），取第一枚
    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_bought', '.btn-row .btn');
    await clearLogs(mp);
    await (await detail.$('.btn-row .btn')).tap();
    await sleep(700);
    record('详情-恢复静置确认框', /重新开始算/.test((await lastModal(mp)) || ''), await lastModal(mp));
    // 已买记录只有「恢复到静置」一枚，「做成卡片」只在「我没买」出现
    record('详情-已买只留一个主操作', (await detail.$$('.btn-row .btn')).length === 1, '主按钮 1 个');
  } catch (e) {
    record('详情-恢复静置确认框', false, e.message);
  }

  // ---------------- 决策页 ----------------
  try {
    // 小额记录点「我买了」应直接进 decide（不弹窗）
    const list = await getList(mp);
    list.push({
      id: 'e2e_decide', name: 'E2E 决策项', price: 30, qty: 1, category: '其他',
      state: 'cooling', createTime: now - DAY, endTime: now - 3600000
    });
    await mp.callWxMethod('setStorageSync', 'wishList', list);

    const detail = await openPage(mp, '/pages/detail/detail?id=e2e_decide', '.btn-buy');
    await clearLogs(mp);
    await (await detail.$('.btn-buy')).tap();
    await sleep(900);
    const path = (await mp.currentPage()).path;
    record('详情-小额买直接进决策页', path === 'pages/decide/decide', '跳转=' + path);

    const decide = await mp.currentPage();
    const qs = await decide.$$('.card');
    record('决策页-四问渲染', qs.length >= 4, '卡片=' + qs.length);

    const tip = await textOf(await decide.$('.head-tip'));
    record('决策页-副标文案', tip === '买之前，先问问自己', tip);

    const opts = await decide.$$('.opt');
    // 4 问，每题 2-3 个选项：各选第一个
    const perQ = [0, 2, 5, 7];
    for (const i of perQ) {
      if (opts[i]) await opts[i].tap();
      await sleep(150);
    }
    const active = await decide.$$('.opt-active');
    record('决策页-选项可多选', active.length === 4, '已选=' + active.length);

    await (await decide.$('.btn-buy')).tap();
    await sleep(900);
    record('决策页-确认买了落库', (await getItem(mp, 'e2e_decide')).state === 'bought',
      'state=' + (await getItem(mp, 'e2e_decide')).state);
  } catch (e) {
    record('决策页-流程', false, e.message);
  }

  // ---------------- 新增页 ----------------
  try {
    const add = await openPage(mp, '/pages/add/add', '.field-input');
    const inputs = await add.$$('.field-input');
    await inputs[0].input('E2E 新增');
    await sleep(300);
    await clearLogs(mp);
    await (await add.$('.btn-primary')).tap();
    await sleep(900);
    const added = (await getList(mp)).filter((x) => x.name === 'E2E 新增')[0];
    const span = added ? Math.round((added.endTime - added.createTime) / DAY) : -1;
    record('新增-默认 3 天', !!added && span === 3, '冷静期 ' + span + ' 天');
    record('新增-保存提示', /记下了/.test((await lastToast(mp)) || ''), await lastToast(mp));
  } catch (e) {
    record('新增-默认 3 天', false, e.message);
  }

  try {
    const add = await openPage(mp, '/pages/add/add', '.field-input');
    const before = (await getList(mp)).length;
    await clearLogs(mp);
    await (await add.$('.btn-primary')).tap();
    await sleep(700);
    record('新增-空名被拦', /给它起个名字/.test((await lastToast(mp)) || ''), await lastToast(mp));
    record('新增-空名不落库', (await getList(mp)).length === before, '条数=' + (await getList(mp)).length);
  } catch (e) {
    record('新增-空名被拦', false, e.message);
  }

  try {
    const add = await openPage(mp, '/pages/add/add', '.field-input');
    const inputs = await add.$$('.field-input');
    await inputs[0].input('E2E 24小时');
    await inputs[1].input('123456789');
    await sleep(300);
    // 选 24 小时
    const pills = await add.$$('.dur-pill');
    let hourPill = null;
    for (const el of pills) {
      if (/24\s*小时/.test(await textOf(el))) { hourPill = el; break; }
    }
    if (!hourPill) throw new Error('未找到 24小时选项');
    await hourPill.tap();
    await sleep(300);
    await (await add.$('.btn-primary')).tap();
    await sleep(900);
    const it = (await getList(mp)).filter((x) => x.name === 'E2E 24小时')[0];
    const hours = it ? Math.round((it.endTime - it.createTime) / 3600000) : -1;
    record('新增-选 24 小时生效', hours === 24, '冷静期 ' + hours + ' 小时');
    record('新增-价格超长截断', it && String(it.price).length <= 7, 'price=' + (it && it.price));
  } catch (e) {
    record('新增-选 24 小时生效', false, e.message);
  }

  // ---------------- 拾遗 ----------------
  try {
    const trash = await openPage(mp, '/pages/trash/trash', '.item');
    const names = await trash.$$('.item-name');
    record('拾遗-条目渲染', names.length === 1 && /E2E 拾遗项/.test(await textOf(names[0])),
      '条数=' + names.length);

    record('拾遗-双操作按钮',
      (await trash.$$('.btn-restore')).length === 1 && (await trash.$$('.btn-destroy')).length === 1,
      '还原/彻底删除各 1');

    await clearLogs(mp);
    await (await trash.$('.btn-restore')).tap();
    await sleep(600);
    record('拾遗-还原确认框', /拿回来/.test((await lastModal(mp)) || ''), await lastModal(mp));

    await clearLogs(mp);
    await (await trash.$('.btn-destroy')).tap();
    await sleep(600);
    record('拾遗-彻底删除确认框', /这条就没了/.test((await lastModal(mp)) || ''), await lastModal(mp));

    await clearLogs(mp);
    await (await trash.$('.clear-all')).tap();
    await sleep(600);
    record('拾遗-清空确认框', /拾遗全清/.test((await lastModal(mp)) || ''), await lastModal(mp));
  } catch (e) {
    record('拾遗-渲染', false, e.message);
  }

  try {
    await mp.callWxMethod('setStorageSync', 'wishList', []);
    await mp.reLaunch('/pages/trash/trash');
    await sleep(1200);
    const trash = await mp.currentPage();
    const emptyTitle = await textOfFirst(trash, '.empty-title');
    record('拾遗-空态文案', emptyTitle === '拾遗里是空的',
      'path=' + trash.path + ' 文案=' + emptyTitle);
    // 副标题说明「这里是什么、能不能找回」，是空态里唯一的功能交代，别改丢
    const emptySub = await textOfFirst(trash, '.empty-sub');
    record('拾遗-空态副标题', /随时都能找回/.test(emptySub || ''), '副标题=' + emptySub);
  } catch (e) {
    record('拾遗-空态文案', false, e.message);
  }

  // ---------------- 临案空态 + 首次引导 ----------------
  try {
    const page = await openPage(mp, '/pages/index/index', '.empty');
    const emptyTitle = await textOf(await page.$('.empty-title'));
    record('临案-空态标题', /案上还空着/.test(emptyTitle), emptyTitle);
    // 2.0.0 起空态主入口是带字的「落笔」，右下那颗「+」在临案空态里收起，只留一个入口
    const ctaCount = (await page.$$('.empty-btn')).length;
    const sideCount = (await page.$$('.side-btn')).length;
    record('临案-空态只留一个新增入口', ctaCount === 1 && sideCount === 0,
      '空态按钮 ' + ctaCount + ' / 悬浮按钮 ' + sideCount);
  } catch (e) {
    record('临案-空态标题', false, e.message);
  }

  // 空态要在"剩下的屏幕"里站中间，不能贴顶。
  // 用高度判断而不是位置：靠 padding 撑的写法高度只有两百来像素，居中写法要占到 66vh。
  try {
    await mp.reLaunch('/pages/analysis/analysis');
    await sleep(1200);
    const page = await mp.currentPage();
    const empty = await page.$('.empty');
    const size = empty ? await empty.size() : null;
    record('素念-空态在剩余屏幕居中',
      !!size && size.height > 350,
      size ? '空态高度 ' + Math.round(size.height) : '没取到节点');
    const emptyTitle = await textOfFirst(page, '.empty-title');
    record('素念-空态文案', emptyTitle === '素念还未落笔', '文案=' + emptyTitle);
  } catch (e) {
    record('素念-空态在剩余屏幕居中', false, e.message);
  }

  try {
    await mp.callWxMethod('removeStorageSync', 'onboardDone');
    await mp.reLaunch('/pages/index/index');
    await sleep(1200);
    const page = await mp.currentPage();
    const onboard = await page.$('.onboard-card');
    record('临案-首次引导出现', !!onboard, onboard ? '已显示' : '未显示');
    if (onboard) {
      await (await page.$('.onboard-btn')).tap();
      await sleep(600);
      const still = await page.$('.onboard-card');
      record('临案-引导可关闭', !still, still ? '仍显示' : '已关闭');
    }
  } catch (e) {
    record('临案-首次引导出现', false, e.message);
  }

  // ---------------- 浮卡按钮轻点（手指抖动容错） ----------------
  // 真机上点按钮时手指常带一两像素位移，框架就不再补发 tap；
  // 浮卡的点击判定必须自己从 touchstart/touchend 里算，否则按钮「点不动」。
  try {
    await mp.callWxMethod('setStorageSync', 'wishList', [
      { id: 'e2e_tap_1', name: '轻点甲', price: 88, qty: 1, remark: '', category: '数码',
        state: 'cooling', createTime: now - 5 * DAY, endTime: now - 3 * DAY },
      { id: 'e2e_tap_2', name: '轻点乙', price: 66, qty: 1, remark: '', category: '家居',
        state: 'cooling', createTime: now - 4 * DAY, endTime: now - 2 * DAY }
    ]);
    await mp.callWxMethod('setStorageSync', 'deckLater', '');
    await mp.reLaunch('/pages/index/index');
    await sleep(1200);
    const page = await mp.currentPage();
    const btn = await page.$('.deck-btn-skip');
    const size = await btn.size();
    const off = await btn.offset();
    const cx = off.left + size.width / 2;
    const cy = off.top + size.height / 2;
    const tp = (x, y) => [{ identifier: 0, pageX: x, pageY: y, clientX: x, clientY: y }];
    await btn.touchstart({ touches: tp(cx, cy) });
    await sleep(40);
    await btn.touchmove({ touches: tp(cx + 3, cy + 1) });
    await sleep(40);
    await btn.touchend({ touches: [], changeTouches: tp(cx + 3, cy + 1) });
    await sleep(900);
    const d = await page.data();
    record('临案-浮卡按钮轻点可用（带 3px 抖动）',
      d.deck.length === 1 && d.deckCurrent && d.deckCurrent.name === '轻点乙',
      'deck=' + d.deck.length + ' 当前=' + (d.deckCurrent && d.deckCurrent.name));
  } catch (e) {
    record('临案-浮卡按钮轻点可用（带 3px 抖动）', false, e.message);
  }

  // ---------------- 临案-静置超过 5 条要全都能看到 ----------------
  // 首屏只渲染 5 条，靠触底再加载；5 条恰好装满一屏时页面滚不动、永远触不到底，
  // 第 6 条起就再也不会出现。这里塞 8 条，验证首屏会自己补到全部可见。
  try {
    const many = [];
    for (let i = 0; i < 8; i++) {
      many.push({
        id: 'e2e_many_' + i, name: '多条测试' + (i + 1), price: 10 + i, qty: 1, remark: '', category: '数码',
        state: 'cooling', createTime: now - i * 1000, endTime: now + (i + 1) * DAY
      });
    }
    await mp.callWxMethod('setStorageSync', 'wishList', many);
    await mp.callWxMethod('setStorageSync', 'deckLater', '');
    await mp.reLaunch('/pages/index/index');
    await sleep(1500);
    const page = await mp.currentPage();
    const d = await page.data();
    const cards = await page.$$('.item');
    record('临案-静置超过 5 条全部加载',
      d.list.length === 8 && d.displayList.length === 8 && cards.length === 8,
      'list=' + d.list.length + ' displayList=' + d.displayList.length + ' 卡片=' + cards.length);

    // 下拉刷新曾把 shown 复位成 5：页面又装得下一屏、没有底可触，刷新一次就永久只剩 5 条
    await mp.evaluate(() => new Promise((res) => {
      wx.startPullDownRefresh({ success: res, fail: res });
    }));
    await sleep(2000);
    const d2 = await page.data();
    const cards2 = await page.$$('.item');
    record('临案-下拉刷新后不退回 5 条',
      d2.displayList.length === 8 && cards2.length === 8,
      'displayList=' + d2.displayList.length + ' 卡片=' + cards2.length);
  } catch (e) {
    record('临案-静置超过 5 条全部加载', false, e.message);
  }

  // ---------------- 异常数据与越界参数（独立测试后补的三条） ----------------
  // 这三条对应的都是「不该崩」：脏链接、旧备份里的越界档位、存储里混进空条目
  const excs = [];
  try {
    mp.on('exception', (e) => excs.push(String((e && e.message) || e).slice(0, 80)));
  } catch (e) { /* 老版本没有 exception 事件，下面靠结果断言 */ }

  try {
    // 1) 详情页：不存在的 id + edit=1。原来 startEdit 直接读 item.name，抛 TypeError
    await clearLogs(mp);
    if (await portOpen()) {
      const cur = await mp.currentPage();
      if (!cur || cur.path !== 'pages/index/index') await mp.switchTab('/pages/index/index');
    }
    await mp.navigateTo('/pages/detail/detail?id=__nope__&edit=1');
    await sleep(1600);
    const after = await mp.currentPage();
    record('详情页-脏 id 进编辑态不崩、能退回',
      (!after || after.path === 'pages/index/index') && excs.length === 0,
      '当前页=' + (after && after.path) + ' 异常=' + (excs[0] || '无'));
  } catch (e) {
    record('详情页-脏 id 进编辑态不崩、能退回', false, e.message);
  }

  try {
    // 2) 新增页：defaultDuration 越界（旧版备份会带出 9 这种值），保存不能崩
    await clearLogs(mp);
    await mp.callWxMethod('setStorageSync', 'userProfile', {
      avatar: '', nickname: '', gender: '', defaultDuration: 9
    });
    await mp.callWxMethod('setStorageSync', 'wishList', []);
    await mp.reLaunch('/pages/add/add');
    await sleep(900);
    const page = await mp.currentPage();
    const nameInput = await page.$('.field-input');
    if (nameInput) { await nameInput.input('越界档位'); await sleep(300); }
    const saveBtn = await page.$('.btn-primary');
    if (saveBtn) { await saveBtn.tap(); await sleep(1000); }
    const saved = (await getList(mp)) || [];
    record('新增页-冷静期档位越界仍能存下',
      saved.length === 1 && saved[0].name === '越界档位' &&
      saved[0].endTime - saved[0].createTime === 72 * 3600000,
      '条数=' + saved.length + ' 时长=' + (saved[0] ? (saved[0].endTime - saved[0].createTime) / 3600000 + 'h' : '—'));
  } catch (e) {
    record('新增页-冷静期档位越界仍能存下', false, e.message);
  }

  try {
    // 3) 存储里混进一条 null：其余记录照常显示，不能整栏退化成空态
    await mp.callWxMethod('setStorageSync', 'wishList', [
      { id: 'e2e_dirty_ok', name: '正常一条', price: 20, qty: 1, remark: '', category: '其他',
        state: 'cooling', createTime: now, endTime: now + DAY },
      null
    ]);
    await mp.callWxMethod('removeStorageSync', 'deckLater');
    await mp.reLaunch('/pages/index/index');
    await sleep(1500);
    const page = await mp.currentPage();
    const cards = await page.$$('.item');
    const emptyTitle = await page.$('.empty-title');
    record('临案-坏条目被跳过、正常记录照常显示',
      cards.length === 1 && !emptyTitle,
      '卡片=' + cards.length + ' 空态=' + (emptyTitle ? '有' : '无') + ' 异常=' + (excs[0] || '无'));
  } catch (e) {
    record('临案-坏条目被跳过、正常记录照常显示', false, e.message);
  }

  // ---------------- 角标：到期数跨 tab 同步 ----------------
  // badge.js 是这轮抽出来的新模块，「人停在别的 tab 时角标不亮」正是修掉的缺陷，
  // 之前一条断言都没有。这里拦 setTabBarBadge / removeTabBarBadge 记账。
  try {
    await clearLogs(mp);
    await mp.callWxMethod('removeStorageSync', 'e2e_badge');
    await mp.mockWxMethod('setTabBarBadge', function (o) {
      try {
        const arr = wx.getStorageSync('e2e_badge') || [];
        arr.push({ t: 'set', index: o.index, text: String(o.text) });
        wx.setStorageSync('e2e_badge', arr);
      } catch (e) { /* 忽略 */ }
    });
    await mp.mockWxMethod('removeTabBarBadge', function (o) {
      try {
        const arr = wx.getStorageSync('e2e_badge') || [];
        arr.push({ t: 'remove', index: o.index });
        wx.setStorageSync('e2e_badge', arr);
      } catch (e) { /* 忽略 */ }
    });
    const mkDue = (id, name) => ({
      id, name, price: 10, qty: 1, remark: '', category: '其他',
      state: 'cooling', createTime: now - 5 * DAY, endTime: now - DAY
    });
    await mp.callWxMethod('setStorageSync', 'wishList', [mkDue('e2e_bd_1', '角标甲'), mkDue('e2e_bd_2', '角标乙')]);
    await mp.callWxMethod('setStorageSync', 'deckLater', '');
    await mp.reLaunch('/pages/index/index');
    await sleep(1600);
    let calls = (await mp.callWxMethod('getStorageSync', 'e2e_badge')) || [];
    let last = calls[calls.length - 1] || {};
    record('角标-到期 2 条亮 2', last.t === 'set' && last.text === '2', JSON.stringify(last));

    const before = calls.length;
    await openPage(mp, '/pages/mine/mine', '.row');
    await sleep(900);
    calls = (await mp.callWxMethod('getStorageSync', 'e2e_badge')) || [];
    record('角标-数字没变不重复喊桥', calls.length === before, '累计调用 ' + calls.length + ' 次');

    await mp.callWxMethod('setStorageSync', 'wishList', []);
    await openPage(mp, '/pages/index/index');
    await sleep(1200);
    calls = (await mp.callWxMethod('getStorageSync', 'e2e_badge')) || [];
    last = calls[calls.length - 1] || {};
    record('角标-清空后撤掉', last.t === 'remove', JSON.stringify(last));
  } catch (e) {
    record('角标-到期 2 条亮 2', false, e.message);
  } finally {
    try { await mp.restoreWxMethod('setTabBarBadge'); } catch (e) { /* 忽略 */ }
    try { await mp.restoreWxMethod('removeTabBarBadge'); } catch (e) { /* 忽略 */ }
    try { await mp.callWxMethod('removeStorageSync', 'e2e_badge'); } catch (e) { /* 忽略 */ }
  }

  // ---------------- 底栏配色：系统深色下两态都要对上 ----------------
  // applyTabBar 是「页面浅、底栏深」那个缝的唯一补丁，只有手工验过。
  // 这里把系统主题伪装成深色，跑 auto / light 两态，直接比对四个色值。
  try {
    await mp.callWxMethod('setStorageSync', 'e2e_sys_theme', 'dark');
    await mp.callWxMethod('removeStorageSync', 'e2e_tabstyle');
    await mp.mockWxMethod('getSystemInfoSync', function () {
      const t = wx.getStorageSync('e2e_sys_theme') || 'light';
      return {
        theme: t, platform: 'devtools', SDKVersion: '3.6.0',
        windowWidth: 375, windowHeight: 667, screenWidth: 375, screenHeight: 667,
        pixelRatio: 2, statusBarHeight: 20, safeArea: { top: 20, bottom: 667, left: 0, right: 375 }
      };
    });
    await mp.mockWxMethod('setTabBarStyle', function (o) {
      try {
        const arr = wx.getStorageSync('e2e_tabstyle') || [];
        arr.push({ bg: o.backgroundColor, color: o.color, sel: o.selectedColor, border: o.borderStyle });
        wx.setStorageSync('e2e_tabstyle', arr);
      } catch (e) { /* 忽略 */ }
    });
    const lastStyle = async () => {
      const arr = (await mp.callWxMethod('getStorageSync', 'e2e_tabstyle')) || [];
      return arr[arr.length - 1] || {};
    };
    await mp.callWxMethod('setStorageSync', 'themeMode', 'auto');
    await mp.reLaunch('/pages/index/index');
    await sleep(1500);
    let st = await lastStyle();
    record('底栏-系统深色跟随时给深色',
      st.bg === '#1C1812' && st.color === '#BDB5A7' && st.sel === '#DE7B4F' && st.border === 'black',
      JSON.stringify(st));

    await mp.callWxMethod('setStorageSync', 'themeMode', 'light');
    await mp.reLaunch('/pages/index/index');
    await sleep(1500);
    st = await lastStyle();
    record('底栏-系统深色但选始终浅色时按住浅色',
      st.bg === '#FDFBF6' && st.color === '#6C675F' && st.sel === '#BF5330' && st.border === 'white',
      JSON.stringify(st));
  } catch (e) {
    record('底栏-系统深色跟随时给深色', false, e.message);
  } finally {
    try { await mp.callWxMethod('removeStorageSync', 'e2e_sys_theme'); } catch (e) { /* 忽略 */ }
    try { await mp.callWxMethod('removeStorageSync', 'e2e_tabstyle'); } catch (e) { /* 忽略 */ }
    try { await mp.callWxMethod('setStorageSync', 'themeMode', 'auto'); } catch (e) { /* 忽略 */ }
    try { await mp.restoreWxMethod('getSystemInfoSync'); } catch (e) { /* 忽略 */ }
    try { await mp.restoreWxMethod('setTabBarStyle'); } catch (e) { /* 忽略 */ }
  }

  // ---------------- 决定页：连点两下只记一次 ----------------
  try {
    await mp.callWxMethod('setStorageSync', 'wishList', [{
      id: 'e2e_tap', name: '连点测试', price: 10, qty: 1, remark: '', category: '其他',
      state: 'cooling', createTime: now - DAY, endTime: now - 1000
    }]);
    await mp.callWxMethod('removeStorageSync', 'e2e_toast_n');
    await mp.mockWxMethod('showToast', function (o) {
      try {
        const n = (wx.getStorageSync('e2e_toast_n') || 0) + 1;
        wx.setStorageSync('e2e_toast_n', n);
        wx.setStorageSync('e2e_toast', (o && o.title) || '');
      } catch (e) { /* 忽略 */ }
    });
    await openPage(mp, '/pages/index/index');
    await mp.navigateTo('/pages/decide/decide?id=e2e_tap');
    await sleep(1200);
    const page = await mp.currentPage();
    const btn = await page.$('.btn-buy');
    if (btn) { await btn.tap(); await btn.tap(); }
    await sleep(500);
    const toastN = await mp.callWxMethod('getStorageSync', 'e2e_toast_n');
    const taps = await getItem(mp, 'e2e_tap');
    record('决定页-连点两下只提示一次', toastN === 1 && taps.state === 'bought',
      'toast=' + toastN + ' 状态=' + taps.state);
  } catch (e) {
    record('决定页-连点两下只提示一次', false, e.message);
  } finally {
    try { await mp.callWxMethod('removeStorageSync', 'e2e_toast_n'); } catch (e) { /* 忽略 */ }
  }

  // ---------------- 空态：带字的入口能进新增页 ----------------
  try {
    await mp.callWxMethod('setStorageSync', 'wishList', []);
    await mp.callWxMethod('setStorageSync', 'onboardDone', 1);
    await mp.reLaunch('/pages/index/index');
    await sleep(1500);
    const page = await mp.currentPage();
    const cta = await page.$('.empty-btn');
    const label = cta ? (await cta.text()).trim() : '';
    record('空态-带字入口在且文案对', label === '落笔', '文案=' + (label || '无'));
    if (cta) await cta.tap();
    await sleep(1200);
    const after = await mp.currentPage();
    record('空态-点带字入口进新增页', after && after.path === 'pages/add/add', '当前页=' + (after && after.path));
  } catch (e) {
    record('空态-带字入口在且文案对', false, e.message);
  }

  // ---------------- 静态资源：底栏八个图标 ----------------
  // 图标是发版前最容易漏的静态件：改名、漏传、尺寸不对，运行时都不会报错，只是变空白。
  // 这里直接按 app.json 的声明逐个查文件，PNG 头里读宽高（81×81），顺带卡 40KB 上限。
  try {
    const fs = require('fs');
    const path = require('path');
    const appJson = JSON.parse(fs.readFileSync(path.join(PROJECT_PATH, 'app.json'), 'utf8'));
    const tabs = (appJson.tabBar && appJson.tabBar.list) || [];
    const problems = [];
    let checked = 0;
    tabs.forEach((it) => {
      [it.iconPath, it.selectedIconPath].filter(Boolean).forEach((rel) => {
        const file = path.join(PROJECT_PATH, rel);
        if (!fs.existsSync(file)) { problems.push(rel + ' 缺失'); return; }
        const buf = fs.readFileSync(file);
        if (buf.slice(1, 4).toString('ascii') !== 'PNG') problems.push(rel + ' 不是 PNG');
        const w = buf.readUInt32BE(16);
        const h = buf.readUInt32BE(20);
        if (w !== 81 || h !== 81) problems.push(rel + ' 尺寸 ' + w + '×' + h);
        if (buf.length > 40 * 1024) problems.push(rel + ' 超过 40KB');
        checked++;
      });
    });
    record('底栏-八个图标齐全且 81×81', problems.length === 0 && checked === 8,
      problems.length ? problems.join('；') : '共 ' + checked + ' 个');
    // 栏名改一次要动 app.json、两个页面 json、关于页文案四处，漏一处就对不上
    const texts = tabs.map((t) => t.text).join('/');
    record('底栏-四栏名字', texts === '临案/素念/拾遗/檐下', texts || '无');
  } catch (e) {
    record('底栏-八个图标齐全且 81×81', false, e.message);
  }

  // ---------------- 檐下：檐口线在且是细线 ----------------
  try {
    await mp.callWxMethod('setStorageSync', 'onboardDone', 1);
    await mp.callWxMethod('switchTab', { url: '/pages/mine/mine' });
    await sleep(1600);
    const page = await mp.currentPage();
    const eave = await page.$('.eave');
    let detail = '无';
    let ok = false;
    if (eave) {
      const box = await eave.size();
      const line = await page.$('.eave-line');
      const lineBox = line ? await line.size() : null;
      ok = !!box && box.height > 4 && box.height < 30 && !!lineBox && lineBox.width > 200;
      detail = box ? ('高 ' + Math.round(box.height) + 'px 线宽 ' + (lineBox ? Math.round(lineBox.width) : 0) + 'px') : '量不到';
    }
    record('檐下-檐口线在且细', ok, detail);
  } catch (e) {
    record('檐下-檐口线在且细', false, e.message);
  }

  // ---------------- 浮卡判定：省下的钱要按「单价 × 件数」报 ----------------
  // 3 件 × ¥100 忍住的是 ¥300。曾经这里报的是单价 ¥100，
  // 而清单里的「留待来日」报的是 ¥300，同一件事两个数字。
  try {
    await mp.callWxMethod('setStorageSync', 'wishList', [
      { id: 'e2e_qty', name: '三件套', price: 100, qty: 3, remark: '', category: '家居',
        state: 'cooling', createTime: now - 5 * DAY, endTime: now - 2 * DAY }
    ]);
    await mp.callWxMethod('setStorageSync', 'deckLater', '');
    await mp.callWxMethod('setStorageSync', 'onboardDone', 1);
    await mp.reLaunch('/pages/index/index');
    await sleep(1200);
    await clearLogs(mp);
    const page = await mp.currentPage();
    const qtyText = await textOf(await page.$('.deck-qty'));
    const btn = await page.$('.deck-btn-skip');
    const size = await btn.size();
    const off = await btn.offset();
    const cx = off.left + size.width / 2;
    const cy = off.top + size.height / 2;
    const tp = (x, y) => [{ identifier: 0, pageX: x, pageY: y, clientX: x, clientY: y }];
    await btn.touchstart({ touches: tp(cx, cy) });
    await sleep(40);
    await btn.touchend({ touches: [], changeTouches: tp(cx, cy) });
    await sleep(900);
    const toast = (await lastToast(mp)) || '';
    record('临案-浮卡报省下按单价×件数', /300 块还在兜里/.test(toast) && !/100 块/.test(toast), '提示=' + toast);
    record('临案-浮卡显示件数', /×3|3/.test(qtyText || ''), '件数位=' + (qtyText || '无'));
  } catch (e) {
    record('临案-浮卡报省下按单价×件数', false, e.message);
  }

  // ---------------- 未填价格的浮卡：写「未填价格」，不是 ¥0 ----------------
  try {
    await mp.callWxMethod('setStorageSync', 'wishList', [
      { id: 'e2e_noprice', name: '没写价钱', price: 0, qty: 1, remark: '', category: '家居',
        state: 'cooling', createTime: now - 5 * DAY, endTime: now - 2 * DAY }
    ]);
    await mp.callWxMethod('setStorageSync', 'deckLater', '');
    await mp.reLaunch('/pages/index/index');
    await sleep(1200);
    const page = await mp.currentPage();
    const priceText = await textOf(await page.$('.deck-price'));
    record('临案-未填价格写「未填价格」',
      /未填价格/.test(priceText || '') && !/¥/.test(priceText || ''), priceText);
  } catch (e) {
    record('临案-未填价格写「未填价格」', false, e.message);
  }

  // ---------------- 冷静期档位：记住上次选的那一档 ----------------
  try {
    await mp.callWxMethod('setStorageSync', 'userProfile', { defaultDuration: 1 });
    const add = await openPage(mp, '/pages/add/add', '.dur-pill');
    const pills = await add.$$('.dur-pill');
    let p3 = null, p7 = null;
    for (const el of pills) {
      const t = await textOf(el);
      if (/^3\s*天/.test(t)) p3 = el;
      if (/^7\s*天/.test(t)) p7 = el;
    }
    const c3 = p3 ? await p3.attribute('class') : '';
    record('新增-默认档取自存档', /dur-active/.test(c3 || ''), '3天 class=' + c3);
    if (!p7) throw new Error('未找到 7 天档');
    await p7.tap();
    await sleep(300);
    const inputs = await add.$$('.field-input');
    await inputs[0].input('E2E 记档');
    await sleep(200);
    await (await add.$('.btn-primary')).tap();
    await sleep(1100);

    const add2 = await openPage(mp, '/pages/add/add', '.dur-pill');
    const pills2 = await add2.$$('.dur-pill');
    let p7b = null;
    for (const el of pills2) { if (/^7\s*天/.test(await textOf(el))) { p7b = el; break; } }
    const c7 = p7b ? await p7b.attribute('class') : '';
    record('新增-记住上次选的 7 天', /dur-active/.test(c7 || ''), '7天 class=' + c7);
  } catch (e) {
    record('新增-记住上次选的 7 天', false, e.message);
  }

  // ---------------- 拾遗只是「暂时看不到」，不扣成绩 ----------------
  // 一条已经忍住的记录被移进拾遗，累计省下与成就仍要算它；
  // 另一条没有 priorState 的老数据（彻底删过的）不算。
  try {
    await mp.callWxMethod('setStorageSync', 'wishList', [
      { id: 'e2e_tr_keep', name: '拾遗里的忍住', price: 300, qty: 1, remark: '', category: '家居',
        state: 'trashed', priorState: 'skipped', createTime: now - 4 * DAY, endTime: now - 3 * DAY,
        decidedAt: now - 3 * DAY, trashedAt: now - DAY },
      { id: 'e2e_tr_gone', name: '彻底删了', price: 500, qty: 1, remark: '', category: '数码',
        state: 'trashed', createTime: now - 4 * DAY, endTime: now - 3 * DAY, trashedAt: now - DAY }
    ]);
    await mp.reLaunch('/pages/achievements/achievements');
    await sleep(1200);
    const ach = await mp.currentPage();
    const money = await textOf(await ach.$('.metric-money'));
    record('檐下-拾遗里的忍住仍计入累计省下',
      /300/.test(money || '') && !/500/.test(money || ''), money);
  } catch (e) {
    record('檐下-拾遗里的忍住仍计入累计省下', false, e.message);
  }

  // 清场
  await mp.callWxMethod('removeStorageSync', 'wishList');
  await mp.callWxMethod('removeStorageSync', 'onboardDone');
  // 撤掉开发版演示数据的标记，下次手动打开开发者工具又会铺一批
  await mp.callWxMethod('removeStorageSync', 'demoSeeded');
  await clearLogs(mp);
  await mp.restoreWxMethod('showModal');
  await mp.restoreWxMethod('showToast');
  await mp.restoreWxMethod('showActionSheet');
  await mp.close();
}

function summarize() {
  const passed = results.filter((r) => r.ok).length;
  console.log('\n' + passed + ' 通过 / ' + (results.length - passed) + ' 失败'
    + '（本轮重启工具 ' + restarts + ' 次）');
  if (passed !== results.length) process.exitCode = 1;
}

// 跑完动不动工具，默认「什么都不做」，把选择权留给使用者。
// 实测（tools/ide_trace.ps1）一个项目窗口是 12–21 个进程：
//   - 开着项目：约 3.5 GB；
//   - cli close（退回项目列表，工具不退出）：约 690 MB，省 2.8 GB，但下次要点开项目；
//   - cli quit（整个工具退出）：0 MB，0.3 秒，拾遗 0 条。
// 注意：Electron 的主进程与渲染进程是一体的，单独杀子进程只会把窗口搞白/搞崩，
// 想省内存只有「关项目窗口」或「退工具」两个档，没有中间态。
function ideCommand(cmd, label) {
  const { spawnSync } = require('child_process');
  const t0 = Date.now();
  spawnSync('cmd.exe', ['/c', '.\\cli.bat ' + cmd],
    { cwd: IDE_DIR, stdio: 'ignore', windowsHide: true, timeout: 20000 });
  console.log(label + '（' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒）');
}

// 同一时刻只能有一个 e2e 连着 9420：两个客户端同时抢会话，
// 后进来的那个会一直等到 `timeout waiting for automator response`，
// 看起来像「工具坏了」，其实只是上一个进程没退干净。用锁文件挡掉。
const LOCK_FILE = require('path').join(__dirname, '.e2e.lock');

function acquireLock() {
  const fs = require('fs');
  try {
    const pid = parseInt(fs.readFileSync(LOCK_FILE, 'utf8'), 10);
    if (pid && pid !== process.pid) {
      let alive = false;
      try { process.kill(pid, 0); alive = true; } catch (e) { alive = false; }
      if (alive) {
        console.error('已有一个 e2e 在跑（PID ' + pid + '），先等它结束。');
        console.error('确认是僵死进程的话：Stop-Process -Id ' + pid + ' -Force');
        process.exit(2);
      }
    }
  } catch (e) { /* 没有锁文件 */ }
  fs.writeFileSync(LOCK_FILE, String(process.pid));
}

function releaseLock() {
  try { require('fs').unlinkSync(LOCK_FILE); } catch (e) { /* 已删 */ }
}

async function main() {
  const argv = process.argv.slice(2);
  const forceFresh = argv.indexOf('--fresh') >= 0;
  acquireLock();
  const session = await openSession(forceFresh);
  let mp = session.mp;
  try {
    await suite(mp);
  } catch (e) {
    // 会话卡死（典型是改源码触发重编译后 automator 不回包）：
    // 重启一次工具再整轮重跑，把「下一轮手动重启」合并进脚本里
    console.log('首轮中断：' + e.message + '，重启工具后重跑一次');
    try { await mp.close(); } catch (e2) { /* 连接可能已断 */ }
    await restartIde();
    session.startedByUs = true;
    results.length = 0;
    mp = await connectIde();
    await suite(mp);
  }
  summarize();

  // 默认保持现场：窗口留给使用者，下一次跑还能直接复用
  if (argv.indexOf('--quit') >= 0) {
    ideCommand('quit', '已退出开发者工具');
  } else if (argv.indexOf('--close') >= 0) {
    // 只收项目的渲染进程，工具不退出：3.5 GB → 0.69 GB，回到项目列表还能再点开
    ideCommand('close --project "' + PROJECT_PATH + '"', '已关闭项目窗口（工具仍开着）');
  } else {
    console.log('开发者工具保持运行，下一轮可直接复用（--close 收起项目窗口，--quit 退出工具）');
  }
  releaseLock();
}

main().catch((e) => {
  releaseLock();
  console.error('自动化失败：' + e.message);
  console.error('检查开发者工具「服务端口」是否开启（设置 → 安全设置）。');
  process.exitCode = 1;
});

