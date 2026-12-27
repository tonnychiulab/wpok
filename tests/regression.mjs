// 完整回歸測試。用法：CHROME=瀏覽器路徑 node tests/regression.mjs [網址] [次數]
// 需要 playwright-core（可用 PLAYWRIGHT 指定模組路徑）。每次都用全新的瀏覽器設定檔，等同首次造訪。
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const url = process.argv[2] || 'http://localhost:8787/';
const OPEN_LIMIT = Number(process.env.OPEN_LIMIT || 60) * 1000; // 開店上限秒數；網路慢時可放寬，只驗功能
const rounds = Number(process.argv[3] || 1);
const KNOWN = /ViewTransition|Transition was (aborted|skipped)/; // 佈景主題換頁動畫被中斷，不影響功能
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const times = [];
let failed = 0;

for (let n = 1; n <= rounds; n++) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const bad = [], errors = [];
  let zips = 0;
  const ok = (name, pass, detail = '') => { if (!pass) bad.push(`${name} ${detail}`); };
  context.on('request', r => { if (/tw-shop\..*\.zip/.test(r.url())) zips++; });
  page.on('pageerror', e => { if (!KNOWN.test(String(e))) errors.push(String(e).slice(0, 150)); });
  const shop = () => page.frames().find(f => /\/scope:/.test(f.url()) && !/bridge/.test(f.url()));
  const until = async (name, fn, ms = 40000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await Promise.race([shop()?.evaluate(fn).catch(() => null), new Promise(r => setTimeout(r, 2000, null))]);
      if (v) return v;
      await page.waitForTimeout(100);
    }
    throw Error('逾時：' + name + ' @ ' + shop()?.url().slice(-60));
  };
  const visit = path => shop().evaluate(p => { location.href = location.pathname.match(/^\/scope:[^/]+/)[0] + p; }, path).catch(() => {});
  let sec = null;
  try {
    await page.goto(url);
    ok('標題', (await page.title()) === '阿伯源味｜WP OK 立即開店');
    ok('首頁插畫', await page.waitForFunction(() => { const i = [...document.querySelectorAll('#art img')]; return i.length === 18 && i.every(x => x.naturalWidth === 600); }, null, { timeout: 15000 }).then(() => true, () => false));
    ok('未按下前不下載', zips === 0, String(zips));

    const t = Date.now();
    await page.locator('.go').first().evaluate(b => b.click());
    await page.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: OPEN_LIMIT });
    const s = await until('商店', () => { const p = document.querySelectorAll('.add_to_cart_button').length; return p && { p, lang: document.documentElement.lang, bar: !!document.querySelector('#wpadminbar') }; });
    sec = (Date.now() - t) / 1000;
    ok('商品 18 樣', s.p === 18, String(s.p));
    ok('中文', s.lang === 'zh-TW', s.lang);
    ok('買家無工具列', !s.bar);
    ok('內容包只下載一次', zips === 1, String(zips));

    // 滿千免運：全部商品各一件必定超過 1000
    const add = many => shop().evaluate(async count => {
      const scope = location.pathname.match(/^\/scope:[^/]+/)[0];
      const ids = [...document.querySelectorAll('.add_to_cart_button')].slice(0, count).map(b => b.dataset.product_id);
      for (const id of ids) await fetch(scope + '/?wc-ajax=add_to_cart', { method: 'POST', body: new URLSearchParams({ product_id: id, quantity: 1 }) });
      return ids.length;
    }, many);
    await add(1);
    await visit('/cart/');
    const low = await until('購物車', () => document.querySelector('.woocommerce-shipping-totals')?.innerText);
    ok('未滿千收運費', /宅配/.test(low) && /100/.test(low), low);
    await page.locator('#bar [data-view=shop]').click();
    await until('回商店', () => document.querySelectorAll('.add_to_cart_button').length === 18);
    await add(8);
    await visit('/checkout/');
    await until('結帳', () => !!document.querySelector('#place_order') && !document.querySelector('.blockOverlay'));
    const c = await until('運送方式', () => { const x = document.querySelector('.woocommerce-shipping-totals')?.innerText; return x && { ship: x, fields: [...document.querySelectorAll('[id^=billing_]')].filter(e => e.matches('input:not([type=hidden])')).map(e => e.id.slice(8)).join() }; });
    ok('滿千免運', /滿千免運/.test(c.ship) && !/宅配/.test(c.ship), c.ship);
    ok('姓在前、郵遞區號在前', /^last_name,first_name/.test(c.fields) && c.fields.indexOf('postcode') < c.fields.indexOf('address_1'), c.fields);
    for (const [k, v] of Object.entries({ last_name: '王', first_name: '小明', postcode: '106', state: '台北市', city: '大安區', address_1: '示範路 2 號', phone: '0912345678', email: 'test@example.com' })) await shop().locator('input#billing_' + k).fill(v);
    await page.waitForTimeout(1500);
    await until('結帳更新', () => !document.querySelector('.blockOverlay'));
    await shop().locator('#place_order').click();
    const order = await until('訂單完成', () => /order-received/.test(location.pathname) && document.body.innerText.match(/訂單編號：?\s*(\d+)/)?.[1]);

    await page.locator('#back').click();
    ok('回說明', await page.evaluate(() => !document.querySelector('#home').inert && document.querySelector('#stage').inert));
    await page.locator('.go').nth(1).click();
    const list = await until('訂單列表', () => /shop_order|wc-orders/.test(location.href) && document.querySelector('.wp-list-table')?.innerText);
    ok('後台看得到訂單', list.includes('#' + order), order);
    // 在商店內自行點到別頁後，回說明再按同一個按鈕也要有反應
    await visit('/cart/');
    await until('離開後台', () => /\/cart\//.test(location.pathname) && document.readyState === 'complete');
    await page.locator('#back').click();
    await page.locator('.go').nth(1).click();
    await until('再按一次看店家後台', () => /shop_order|wc-orders/.test(location.href) && !!document.querySelector('.wp-list-table'));
    await page.locator('#bar [data-view=admin]').click();
    await until('RY Tools 設定', () => /tab=rytools/.test(location.href) && /綠界/.test(document.querySelector('#mainform')?.innerText || ''));
    await visit('/wp-admin/plugins.php');
    const plugins = await until('外掛頁', () => { const r = [...document.querySelectorAll('#the-list tr[data-plugin]')].map(e => e.dataset.plugin.split('/')[0]); return r.length && r.sort().join(); });
    ok('只有兩個外掛', plugins === 'ry-woocommerce-tools,woocommerce', plugins);
    ok('無程式錯誤', !errors.length, errors.join(' | '));
  } catch (e) { bad.push(String(e).slice(0, 250)); }
  if (sec) times.push(sec);
  if (bad.length) failed++;
  console.log(`第 ${n} 次 ${bad.length ? '失敗：' + bad.join('；') : '通過'}，開店 ${sec ?? '-'} 秒`);
  await context.close();
}
await browser.close();
times.sort((a, b) => a - b);
console.log(`${rounds - failed}/${rounds} 通過；開店秒數 最快 ${times[0]}、中位數 ${times[Math.floor(times.length / 2)]}、最慢 ${times.at(-1)}`);
process.exit(failed ? 1 : 0);
