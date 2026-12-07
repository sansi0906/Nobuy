const automator = require('miniprogram-automator');
(async () => {
  const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' });
  console.log('connected');
  const sys = await mp.callWxMethod('getSystemInfoSync');
  console.log('wx ok', sys.platform);
  const page = await mp.currentPage();
  console.log('page', page.path);
  await mp.disconnect();
  process.exit(0);
})().catch((e) => { console.error('ERR', e && e.message); process.exit(1); });
