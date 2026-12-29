// 切頁與故障恢復測試：用假的 Playground 控制事件順序、斷線與時間，不下載商店，幾秒就跑完。
// 用法：CHROME=瀏覽器路徑 PLAYWRIGHT=playwright-core 路徑 node tests/switch.mjs [index.html 路徑]
import { readFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const html = readFileSync(process.argv[2] || new URL('../index.html', import.meta.url), 'utf8');
const URL_ = 'http://localhost:8787/';
const ORDERS = '/wp-admin/admin.php?page=wc-orders', ADMIN = '/wp-admin/admin.php?page=wc-settings&tab=rytools';
// 照官方 remote.html 的行為：goTo() 等到下一次載入才完成；網址有變才通知；
// 頁面忙到沒回應時，會把「要求去的網址」當成目前網址先通知（用 emit 模擬）
const FAKE = `
export async function startPlaygroundWeb({ iframe }) {
  const f = window.fake;
  f.starts++;
  f.frames.push(iframe);
  if (f.hang) await new Promise(() => {});
  let last, actual, listen, waiting = [];
  f.emit = p => { if (p !== last) { last = p; listen?.(p); } };
  f.load = p => { actual = p; waiting.splice(0).forEach(done => done()); f.emit(p); };
  return {
    isReady: async () => {},
    goTo: p => { f.goTos.push(p); const loaded = new Promise(done => waiting.push(done)); if (!listen) f.load(p); return loaded; },
    mkdir: async () => {}, writeFile: async p => { f.files.push(p); },
    run: async () => ({ text: f.stock ?? 'stocked:1' }),
    getCurrentURL: async () => actual,
    onNavigation: async fn => { listen = fn; },
  };
}
export const importWordPressFiles = async () => {};
export const login = async () => {};`;
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const tests = {};

async function open({ manifest, zip, sdk, shop, query = '', hang = false, mem = 4, cores = 8, save = false, hidden = false, phone = false } = {}) { // 預設是不夠力的電腦，按了才開店
  const page = await (await browser.newContext(phone ? { hasTouch: true, isMobile: true } : {})).newPage();
  const count = { manifest: 0, zip: 0 }, zips = [];
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url === URL_ + query) return route.fulfill({ contentType: 'text/html', body: html });
    if (url.endsWith('/client/index.js')) await sdk;
    if (url.endsWith('/client/index.js')) return route.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: FAKE });
    if (url.includes('/shops/')) return shop?.(route) || route.fulfill({ status: 404, body: '' });
    if (url.endsWith('manifest.json')) return (count.manifest++, manifest?.(route, count.manifest)) || route.fulfill({ json: { zip: `tw-shop.${count.manifest}.zip`, bytes: 4, size: 4, base: { zip: 'tw-base.1.zip', bytes: 4, size: 4 } } });
    if (url.endsWith('.zip')) return (count.zip++, zips.push(url.split('/').pop()), zip?.(route, count.zip)) || route.fulfill({ body: 'abcd' });
    return route.fulfill({ status: 204, body: '' });
  });
  await page.addInitScript(hang => { window.fake = { goTos: [], frames: [], starts: 0, files: [], hang }; }, hang);
  await page.addInitScript(o => {
    const set = (on, k, v) => Object.defineProperty(on, k, { configurable: true, get: () => v });
    set(navigator, 'deviceMemory', o.mem ?? undefined); set(navigator, 'hardwareConcurrency', o.cores);
    set(navigator, 'connection', { saveData: o.save, effectiveType: '4g' });
    if (o.hidden) set(document, 'hidden', true);
  }, { mem, cores, save, hidden, phone });
  await page.clock.install();
  await page.goto(URL_ + query);
  const press = sel => page.evaluate(s => document.querySelector(s).click(), sel);
  return {
    page, count, zips, press,
    home: async v => { await press('#back'); await press(`.go[data-view=${v}]`); await page.waitForTimeout(50); },
    bar: async v => { await press(`#bar [data-view=${v}]`); await page.waitForTimeout(50); },
    emit: async p => { await page.evaluate(p => window.fake.emit(p), p); await page.waitForTimeout(20); },
    load: async p => { await page.evaluate(p => window.fake.load(p), p); await page.waitForTimeout(20); },
    goTos: () => page.evaluate(() => fake.goTos.slice(1)), // 第一個是開店時的首頁
    ready: () => page.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 5000 }),
    msg: () => page.evaluate(() => (document.querySelector('#wait').hidden ? '' : document.querySelector('#msg').textContent)),
    skip: ms => page.clock.runFor(ms),
  };
}
async function shop(options) { const t = await open(options); await t.press('.go[data-view=shop]'); await t.ready(); return t; }
const asked = async t => { for (let i = 0; i < 100 && !t.count.zip; i++) await t.page.waitForTimeout(50); await t.page.waitForTimeout(100); }; // 等到開始要商店包
const failed = t => t.page.waitForFunction(() => /沒開成功/.test(document.querySelector('#msg').textContent), null, { timeout: 5000 }); // 等到結果出現，不固定等幾毫秒
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw Error(`${what}：預期 ${JSON.stringify(want)}，實際 ${JSON.stringify(got)}`); };
const match = (got, re, what) => { if (!re.test(got)) throw Error(`${what}：實際「${got}」`); };

tests['夠力的桌機一進首頁就先開店，按下直接進店'] = async () => {
  const t = await open({ mem: 8 });
  await t.ready();
  same([t.count.zip, await t.page.evaluate(() => document.querySelector('#stage').classList.contains('on'))], [1, false], '先開店但不打擾');
  await t.press('.go[data-view=shop]'); await t.page.waitForTimeout(50);
  same([t.count.zip, await t.page.evaluate(() => fake.starts), await t.msg()], [1, 1, ''], '按下直接進店，不重開');
};
tests['記憶體小、核心少、省流量、手機、不給記憶體大小，都不先下載'] = async () => {
  for (const o of [{ mem: 4 }, { mem: 8, cores: 2 }, { mem: 8, save: true }, { mem: 8, phone: true }, { mem: null }]) {
    const t = await open(o); await t.page.waitForTimeout(300);
    same(t.count.zip, 0, JSON.stringify(o));
  }
};
tests['在背景分頁打開，看到了才先開店'] = async () => {
  const t = await open({ mem: 8, hidden: true }); await t.page.waitForTimeout(300);
  same(t.count.zip, 0, '還沒看到');
  await t.page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await t.ready(); same(t.count.zip, 1, '看到了');
};
tests['切頁途中改選別頁，以最後一次為準'] = async () => {
  const t = await shop();
  await t.bar('orders'); await t.load(ORDERS);
  await t.bar('admin'); await t.home('orders');
  same(await t.goTos(), [ORDERS, ADMIN, ORDERS], '切頁順序');
  await t.load(ADMIN); // 前一次的頁面晚到，不能算新要求已完成
  await t.skip(16000);
  same((await t.goTos()).length, 4, '晚到後仍會逾時重試');
};
tests['同目標的舊通知先到，不算到達'] = async () => {
  const t = await shop();
  await t.bar('orders'); await t.bar('admin'); await t.bar('orders');
  await t.emit(ORDERS); await t.load(ADMIN); // 舊通知說到了，實際載入的卻是別頁
  await t.skip(16000);
  same(await t.goTos(), [ORDERS, ADMIN, ORDERS, ORDERS], '沒真的到就重試');
  await t.load(ORDERS); await t.load(ADMIN); await t.skip(40000); // 到了之後是使用者自己點的，不可以拉回去
  same((await t.goTos()).length, 4, '不干擾之後的操作');
};
tests['頁面沒回應時的假通知，不會取消重試'] = async () => {
  const t = await shop();
  await t.load('/checkout/order-received/51/');
  await t.bar('orders'); await t.emit(ORDERS); // 其實還停在訂單完成頁
  await t.skip(16000);
  same(await t.goTos(), [ORDERS, ORDERS], '15 秒後要重試');
  await t.skip(16000);
  match(await t.msg(), /再按一次/, '還是沒到要說');
};
tests['已在該頁再按一次，不重載也不誤報'] = async () => {
  const t = await shop();
  for (const [v, path] of [['shop', '/'], ['admin', ADMIN]]) {
    await t.bar(v); await t.load(path);
    const n = (await t.goTos()).length;
    await t.bar(v); await t.load(path); await t.skip(40000);
    same([(await t.goTos()).length, await t.msg()], [n + 1, ''], v);
  }
};
tests['只有參數相同的別頁不算到達'] = async () => {
  const t = await shop();
  await t.bar('admin'); await t.load('/?tab=rytools'); await t.skip(16000);
  same(await t.goTos(), [ADMIN, ADMIN], 'RY Tools 設定');
  await t.bar('orders'); await t.load('/?s=test&post_type=shop_order'); await t.skip(16000);
  same((await t.goTos()).slice(2), [ORDERS, ORDERS], '訂單');
};
tests['失敗的舊啟動恢復後，不會碰重試的新畫面'] = async () => {
  let release;
  const sdk = new Promise(r => { release = r; });
  const t = await open({ sdk, manifest: (r, n) => n === 1 && r.fulfill({ status: 500, body: '' }) });
  await t.press('.go[data-view=shop]'); await failed(t);
  match(await t.msg(), /沒開成功/, '第一次');
  await t.press('.go[data-view=shop]'); await t.page.waitForTimeout(200);
  release(); await t.ready(); await t.page.waitForTimeout(300);
  same(await t.page.evaluate(() => [fake.starts, fake.frames.every(f => f === document.querySelector('#wp'))]), [1, true], '啟動次數與畫面');
};
tests['搜尋結果頁按逛商店會回首頁'] = async () => {
  const t = await shop();
  await t.load('/?s=%E5%8F%B0%E5%8D%97&post_type=product');
  await t.home('shop');
  same(await t.goTos(), ['/'], '切頁');
};
tests['訂單編輯頁按看店家後台會回列表'] = async () => {
  const t = await shop();
  await t.load('/wp-admin/admin.php?page=wc-orders&action=edit&id=1');
  await t.home('orders');
  same(await t.goTos(), [ORDERS], '切頁');
};
tests['停在商店首頁時不重載'] = async () => {
  const t = await shop();
  await t.home('shop');
  same(await t.goTos(), [], '切頁');
};
tests['舊事件不消耗重試，逾時才重試'] = async () => {
  const t = await shop();
  await t.bar('admin');
  await t.load('/checkout/'); await t.load('/checkout/order-received/1/');
  same(await t.goTos(), [ADMIN], '舊事件後');
  await t.skip(16000);
  same(await t.goTos(), [ADMIN, ADMIN], '15 秒後');
  same(await t.msg(), '', '重試中不報錯');
  await t.skip(16000);
  match(await t.msg(), /再按一次/, '兩次都沒到要說');
  await t.load(ADMIN);
  same(await t.msg(), '', '晚到也要收起錯誤');
};
tests['到達後不再重試'] = async () => {
  const t = await shop();
  await t.bar('orders'); await t.load('/wp-admin/edit.php?post_type=shop_order');
  await t.skip(60000);
  same(await t.goTos(), [ORDERS], '切頁');
};
tests['清單失敗時立刻報錯，再按可重開'] = async () => {
  const t = await open({ hang: true, manifest: (r, n) => n === 1 && r.fulfill({ status: 500, body: '' }) });
  await t.press('.go[data-view=shop]'); await failed(t);
  match(await t.msg(), /沒開成功/, '引擎未完成也要報錯');
  await t.page.evaluate(() => { fake.hang = false; });
  await t.press('.go[data-view=shop]'); await t.ready();
  same(await t.msg(), '', '重開後');
};
tests['商店包剛換版（404）會重拿清單'] = async () => {
  const t = await open({ zip: (r, n) => n === 1 && r.fulfill({ status: 404, body: '' }) });
  await t.press('.go[data-view=shop]'); await asked(t); await t.skip(3000);
  await t.ready();
  same(t.count, { manifest: 2, zip: 2 }, '請求次數');
};
tests['商店包一直 404 會停手'] = async () => {
  const t = await open({ zip: r => r.fulfill({ status: 404, body: '' }) });
  await t.press('.go[data-view=shop]');
  for (let i = 0; i < 30 && !/沒開成功/.test(await t.msg()); i++) { await t.page.waitForTimeout(100); await t.skip(1000); }
  match(await t.msg(), /沒開成功/, '訊息');
  same(t.count.zip, 3, '下載次數');
};
tests['下載停住 30 秒會報錯，再按可重開'] = async () => {
  const t = await open({ zip: (r, n) => n === 1 });
  await t.press('.go[data-view=shop]'); await asked(t);
  await t.skip(20000); match(await t.msg(), /下載|準備/, '20 秒還在等');
  await t.skip(12000); match(await t.msg(), /沒開成功/, '32 秒');
  await t.press('.go[data-view=shop]'); await t.ready();
};
tests['引擎卡住 5 分鐘會報錯，再按可重開'] = async () => {
  const t = await open({ hang: true });
  await t.press('.go[data-view=shop]'); await engineOnly(t); // 先等商店包載完，不然快轉會變成下載停住
  await t.skip(240000); match(await t.msg(), /WordPress|準備/, '4 分鐘還在等');
  await t.skip(61000); match(await t.msg(), /沒開成功/, '5 分鐘後');
  await t.page.evaluate(() => { fake.hang = false; });
  await t.press('.go[data-view=shop]'); await t.ready();
};

const engineOnly = t => t.page.waitForFunction(() => /WordPress/.test(document.querySelector('#msg').textContent), null, { timeout: 5000 }); // 商店包下載完，只剩引擎
const again = t => t.page.evaluate(() => document.querySelector('#again').checkVisibility());
tests['30 秒沒進展才給重開，按了就重開並進店'] = async () => {
  const t = await open({ hang: true, query: '?shop=demo', shop: r => r.fulfill({ json: DEMO }) });
  await t.press('.go[data-view=shop]'); await engineOnly(t);
  await t.skip(25000); same(await again(t), false, '25 秒');
  await t.skip(7000); same([await again(t), await t.page.evaluate(() => fake.starts)], [true, 1], '32 秒：有按鈕，但不自動重開');
  await t.page.evaluate(() => { fake.hang = false; });
  await t.page.locator('#again').click(); await t.ready(); await t.page.waitForTimeout(50);
  same([await t.page.evaluate(() => [fake.starts, fake.frames[1] === document.querySelector('#wp')]), t.zips.length, await seen(t), await again(t)], [[2, true], 2, [false, false, false], false], '重開後直接進店');
  await t.skip(60000); same(await again(t), false, '之後不再出現');
};
tests['出現重開後店自己開了，照常進店'] = async () => {
  const { t, go } = await waiting();
  await t.press('.go[data-view=shop]'); await engineOnly(t); await t.skip(35000);
  same(await again(t), true, '35 秒');
  go(); await t.ready();
  same([await again(t), await seen(t), await t.page.evaluate(() => fake.starts)], [false, [false, false, false], 1], '店開了');
};
tests['開店失敗也有重開按鈕，看後台的人重開後到後台'] = async () => {
  const t = await open({ manifest: (r, n) => n === 1 && r.fulfill({ status: 500, body: '' }) });
  await t.press('.go[data-view=orders]'); await failed(t);
  match(await t.msg(), /沒開成功/, '訊息'); same(await again(t), true, '按鈕');
  await t.page.locator('#again').click(); await t.ready(); await t.page.waitForTimeout(50);
  same([await t.goTos(), await again(t)], [[ORDERS], false], '重開後');
};
tests['下載慢但有在動，不給重開'] = async () => {
  const t = await open({ hang: true });
  await t.page.evaluate(() => { // 商店包改成一次只送一個位元組
    const real = window.fetch;
    window.fetch = (url, o) => String(url).endsWith('.zip') ? Promise.resolve(new Response(new ReadableStream({ start(c) { fake.byte = () => c.enqueue(new Uint8Array(1)); fake.end = () => c.close(); } }))) : real(url, o);
  });
  const got = n => t.page.waitForFunction(v => document.querySelector('#prog').value === v, n * 12.5, { timeout: 5000 });
  await t.press('.go[data-view=shop]'); await t.page.waitForFunction(() => fake.byte, null, { timeout: 5000 });
  for (const n of [1, 2, 3, 4]) { await t.page.evaluate(() => fake.byte()); await got(n); await t.skip(20000); same(await again(t), false, `第 ${n} 段後 20 秒`); }
  await t.page.evaluate(() => fake.end()); await engineOnly(t);
  await t.skip(32000); same(await again(t), true, '下載完後 32 秒沒動靜');
};

const DEMO = { name: '測', headline: '別間店', bar: '別間', hello: '你好', ready: '開了', catalog: { a: [{ sku: 'XX-01', name: '好東西', price: 1200 }] } };
const seen = t => t.page.evaluate(() => { const v = s => document.querySelector(s).checkVisibility({ opacityProperty: true }); return [v('#menu'), v('#enter'), v('#wait')]; });
const waiting = async o => { let go; const sdk = new Promise(r => { go = r; }); const t = await open({ sdk, shop: r => r.fulfill({ json: DEMO }), ...o }); await t.page.waitForTimeout(100); return { t, go }; };
const title = t => t.page.evaluate(() => [document.querySelector('h1').textContent, document.querySelector('#bar b').textContent]);
tests['開別間店用共用底包，並擺上自己的商品'] = async () => {
  const t = await shop({ query: '?shop=demo', shop: r => r.fulfill({ json: DEMO }) });
  same([t.zips, await title(t)], [['tw-base.1.zip'], ['別間店', '別間']], '底包與店名');
  same(await t.page.evaluate(() => fake.files), ['/tmp/shop/shop.json', '/tmp/shop/XX-01.webp'], '放進去的檔案');
};
tests['沒有這間店或名稱怪異，就開台南店'] = async () => {
  for (const query of ['?shop=nowhere', '?shop=tainan', '?shop=../x', '?shop=']) {
    const t = await shop({ query });
    same([t.zips, (await title(t))[0], await t.page.evaluate(() => fake.files.length)], [['tw-shop.1.zip'], '台南好味道，開一間給你逛', 0], query);
  }
};
tests['別間店資料或上架失敗會報錯，不會偷開台南店'] = async () => {
  let down = true;
  const t = await open({ query: '?shop=demo', shop: r => down ? r.fulfill({ status: 500, body: '' }) : r.fulfill({ json: DEMO }) });
  await t.press('.go[data-view=shop]'); await failed(t);
  match(await t.msg(), /沒開成功/, '資料失敗'); same(t.count.zip, 0, '不下載');
  down = false; await t.page.evaluate(() => { fake.stock = 'Fatal'; });
  await t.press('.go[data-view=shop]'); await failed(t);
  match(await t.msg(), /沒開成功/, '上架失敗');
  await t.page.evaluate(() => { fake.stock = 'stocked:1'; });
  await t.press('.go[data-view=shop]'); await t.ready();
};

tests['型錄：開店時先看得到商品，沒動就自動進店'] = async () => {
  const { t, go } = await waiting();
  await t.press('.go[data-view=shop]'); await t.page.waitForTimeout(50);
  same([await seen(t), await t.page.evaluate(() => document.querySelector('#menu').innerText.split(/\s+/))], [[true, false, true], ['好東西', 'NT$1,200']], '等待中');
  go(); await t.ready();
  same(await seen(t), [false, false, false], '店開了');
};
tests['型錄：正在看就不打斷，按了才進店'] = async () => {
  const { t, go } = await waiting({ query: '?shop=demo' });
  await t.press('.go[data-view=shop]');
  await t.page.locator('#menu li').first().click();
  go(); await t.ready();
  same(await seen(t), [true, true, true], '還留在型錄');
  await t.page.locator('#enter').click();
  same([await seen(t), await t.goTos()], [[false, false, false], []], '按了就進去，不重載');
};
tests['型錄：看到一半改看後台，店開了直接切過去'] = async () => {
  const { t, go } = await waiting();
  await t.press('.go[data-view=shop]');
  await t.page.locator('#menu li').first().click();
  await t.bar('orders');
  same(await seen(t), [false, false, true], '後台不顯示型錄');
  go(); await t.ready(); await t.page.waitForTimeout(50);
  same([await seen(t), await t.goTos()], [[false, false, false], [ORDERS]], '切到訂單');
};
tests['型錄：留在型錄時，工具列與回說明都還能用'] = async () => {
  const { t, go } = await waiting();
  await t.press('.go[data-view=shop]');
  await t.page.locator('#menu li').first().click();
  go(); await t.ready();
  await t.home('shop');
  same(await seen(t), [false, false, false], '回說明再按逛商店就進店');
  await t.bar('orders'); await t.skip(31000); await t.skip(1000);
  match(await t.msg(), /再按一次/, '之後的切頁錯誤仍看得到');
  same((await seen(t))[0], false, '錯誤畫面不混入型錄');
};
tests['型錄：開店失敗時看得到錯誤，可重按'] = async () => {
  const t = await open({ shop: r => r.fulfill({ json: DEMO }), manifest: (r, n) => n === 1 && r.fulfill({ status: 500, body: '' }) });
  await t.page.waitForTimeout(100);
  await t.press('.go[data-view=shop]'); await failed(t);
  same(await seen(t), [true, false, true], '型錄還在'); match(await t.msg(), /沒開成功/, '訊息');
  await t.press('#bar [data-view=shop]'); await t.ready();
  same(await seen(t), [false, false, false], '重開後進店');
};

tests['選店：停在目前的地區，換地區只列那區的店'] = async () => {
  const look = t => t.page.evaluate(() => [document.querySelector('#areas [aria-pressed=true]').textContent, document.querySelector('.shops [aria-current]')?.textContent, [...document.querySelectorAll('.shops a')].filter(a => a.checkVisibility()).map(a => a.getAttribute('href'))]);
  const home = await open({ query: '?shop=nowhere' });
  const [where, now, links] = await look(home);
  same([where, now, links.includes('./'), links.includes('./?shop=penghu')], ['南部', '台南阿伯', true, false], '台南店');
  const t = await open({ query: '?shop=penghu', shop: r => r.fulfill({ json: DEMO }) });
  await t.page.waitForTimeout(100);
  same((await look(t)).slice(0, 2), ['離島', '澎湖阿姨'], '澎湖店');
  await t.page.locator('#areas button', { hasText: '東部' }).click();
  same(await look(t), ['東部', '澎湖阿姨', ['./?shop=yilan', './?shop=hualien', './?shop=taitung']], '換到東部');
  await Promise.all([t.page.waitForRequest(r => r.url() === URL_ + '?shop=hualien', { timeout: 5000 }), t.page.locator('.shops a', { hasText: '花蓮' }).click({ noWaitAfter: true })]);
};

tests['選店：自己選了地區，背景開店不會切回去'] = async () => {
  const t = await open({ query: '?shop=penghu', shop: r => r.fulfill({ json: DEMO }) });
  await t.page.waitForFunction(() => document.querySelector('h1').textContent === '別間店');
  await t.press('#areas button:not([aria-pressed=true])');
  const picked = () => t.page.evaluate(() => document.querySelector('#areas [aria-pressed=true]').textContent);
  const mine = await picked();
  await t.press('.go[data-view=shop]'); await t.ready();
  same(await picked(), mine, '開店後的地區');
};
tests['首頁已是別間店，之後資料 404 也不會開成台南店'] = async () => {
  let n = 0;
  const t = await open({ query: '?shop=penghu', shop: r => r.request().url().includes('penghu') && (n++ ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ json: DEMO })) });
  await t.page.waitForFunction(() => document.querySelector('h1').textContent === '別間店');
  await t.press('.go[data-view=shop]'); await t.ready();
  same([t.zips, await t.page.evaluate(() => fake.files.length > 0)], [['tw-base.1.zip'], true], '用共用底包並上架');
};

const results = await Promise.all(Object.entries(tests).map(async ([name, run]) => {
  try { await run(); return `通過 ${name}`; } catch (e) { return `失敗 ${name}：${String(e.message).split('\n')[0]}`; }
}));
await browser.close();
console.log(results.join('\n'));
const lost = results.filter(r => r.startsWith('失敗')).length;
console.log(`${results.length - lost}/${results.length} 通過`);
process.exit(lost ? 1 : 0);
