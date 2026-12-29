// 完整回歸測試。用法：CHROME=瀏覽器路徑 node tests/regression.mjs [網址] [次數]
// 需要 playwright-core（可用 PLAYWRIGHT 指定模組路徑）。每次都用全新的瀏覽器設定檔，等同首次造訪。
import { readFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const url = process.argv[2] || 'http://localhost:8787/';
const OPEN_LIMIT = Number(process.env.OPEN_LIMIT || 60) * 1000; // 開店上限秒數；網路慢時可放寬，只驗功能
const rounds = Number(process.argv[3] ?? 1);
if (!Number.isInteger(rounds) || rounds < 1 || !(OPEN_LIMIT > 0 && Number.isFinite(OPEN_LIMIT))) { console.error('次數必須是正整數，OPEN_LIMIT 必須大於 0'); process.exit(2); }
const slug = new URL(url).searchParams.get('shop') || 'tainan'; // 網址加 ?shop= 就測那間店；demo 是本機測試店
const SHOP = JSON.parse(readFileSync(new URL(slug === 'demo' ? 'fixtures/demo.json' : `../shops/${slug}.json`, import.meta.url)));
const GOODS = Object.values(SHOP.catalog).flat(), COUNT = GOODS.length;
const money = s => Number(String(s).replace(/[^\d.]/g, '')); // NT$1,000 → 1000
const KNOWN = /ViewTransition|Transition was (aborted|skipped)/; // 佈景主題換頁動畫被中斷，不影響功能
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const EARLY = Boolean(process.env.EARLY); // EARLY=1 當成夠力的桌機：先開店，看 10 秒說明再按；平常當成不夠力的，從按下開始計時
const times = [];
let failed = 0, done = 0;

for (let n = 1; n <= rounds; n++) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(mem => Object.defineProperty(navigator, 'deviceMemory', { get: () => mem }), EARLY ? 8 : 4);
  const page = await context.newPage();
  const bad = [], errors = [], logs = [];
  page.on('console', m => { if (m.type() === 'error') logs.push(m.text().slice(0, 300)); });
  let zips = 0;
  const ok = (name, pass, detail = '') => { if (!pass) bad.push(`${name} ${detail}`); };
  context.on('request', r => { if (/tw-(shop|base)\..*\.zip/.test(r.url())) zips++; });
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
    ok('首頁標題與店名', await page.waitForFunction(([h, b]) => document.querySelector('h1').textContent === h && document.querySelector('#bar b').textContent === b, [SHOP.headline, SHOP.bar], { timeout: 15000 }).then(() => true, () => false));
    ok('首頁插畫', await page.waitForFunction(count => { const i = [...document.querySelectorAll('#art img')]; return i.length === count && i.every(x => x.naturalWidth === 600); }, COUNT, { timeout: 15000 }).then(() => true, () => false));
    if (EARLY) await page.waitForTimeout(10000);
    ok(EARLY ? '先開店' : '未按下前不下載', zips === (EARLY ? 1 : 0), String(zips));

    const t = Date.now();
    await page.locator('.go').first().evaluate(b => b.click());
    await page.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: OPEN_LIMIT });
    const s = await until('商店', () => { const p = document.querySelectorAll('.add_to_cart_button').length; return p && { p, lang: document.documentElement.lang, bar: !!document.querySelector('#wpadminbar') }; });
    sec = (Date.now() - t) / 1000;
    ok('商品數', s.p === COUNT, String(s.p));
    const seen = await shop().evaluate(async () => ({ title: document.title, list: [...document.querySelectorAll('.add_to_cart_button')].map(b => { const li = b.closest('li'); return li.querySelector('h2').innerText.trim() + '|' + li.querySelector('.amount').innerText.replace(/[^\d.]/g, ''); }).sort().join('\n'), broken: (await Promise.all([...document.querySelectorAll('.add_to_cart_button')].map(async b => { const i = b.closest('li').querySelector('img'); const r = i && await fetch(i.src); return r?.ok && (await createImageBitmap(await r.blob())).width === 600; }))).filter(x => !x).length }));
    ok('店名', seen.title.includes(SHOP.name), seen.title);
    ok('商品與售價跟資料一致', seen.list === GOODS.map(g => g.name + '|' + g.price).sort().join('\n'), seen.list);
    ok('商品圖都讀得到', seen.broken === 0, String(seen.broken));
    ok('中文', s.lang === 'zh-TW', s.lang);
    ok('買家無工具列', !s.bar);
    ok('內容包只下載一次', zips === 1, String(zips));

    // 第一件真的按按鈕加購，其餘直接呼叫並逐一確認回應；合計必定超過 1000
    const goods = await shop().evaluate(() => [...document.querySelectorAll('.add_to_cart_button')].slice(0, 8).map(b => { const li = b.closest('li'); return { name: li.querySelector('h2').innerText.trim(), price: Number(li.querySelector('.amount').innerText.replace(/[^\d.]/g, '')) }; }));
    ok('讀得到品名與售價', goods.length === 8 && goods.every(g => g.name && g.price > 0), JSON.stringify(goods));
    const add = many => shop().evaluate(async count => {
      const scope = location.pathname.match(/^\/scope:[^/]+/)[0], bad = [];
      for (const b of [...document.querySelectorAll('.add_to_cart_button')].slice(0, count)) {
        const res = await fetch(scope + '/?wc-ajax=add_to_cart', { method: 'POST', body: new URLSearchParams({ product_id: b.dataset.product_id, quantity: 1 }) });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.cart_hash || json.error) bad.push(b.dataset.product_id);
      }
      return bad.join();
    }, many);
    await shop().locator('.add_to_cart_button').first().click();
    await until('按鈕加購', async () => (await (await fetch(location.pathname.match(/^\/scope:[^/]+/)[0] + '/wp-json/wc/store/v1/cart')).json()).items_count === 1);
    await visit('/cart/');
    const low = await until('購物車', () => document.querySelector('.woocommerce-shipping-totals')?.innerText);
    ok('未滿千收運費', /宅配/.test(low) && money(low.match(/NT\$\s*[\d,.]+/)?.[0]) === 100, low);
    await page.locator('#bar [data-view=shop]').click();
    await until('回商店', () => location.search === '' && /\/scope:[^/]+\/$/.test(location.pathname) && document.querySelectorAll('.add_to_cart_button').length > 0);
    const refused = await add(8);
    ok('加購都成功', refused === '', refused);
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

    // 第一樣 2 件、其餘 7 樣各 1 件，免運
    const want = goods.map((g, i) => `${g.name}|${i ? 1 : 2}|${g.price * (i ? 1 : 2)}`).sort().join('\n');
    const total = goods.reduce((sum, g) => sum + g.price, goods[0].price);
    const bill = await shop().evaluate(() => {
      const item = key => [...document.querySelectorAll('.wc-block-order-confirmation-summary-list-item')].map(e => e.innerText).find(s => s.includes(key)) || '';
      return { total: item('總計'), pay: item('付款'), rows: [...document.querySelectorAll('td.wc-block-order-confirmation-totals__product')].map(e => { const m = e.innerText.match(/^([\s\S]*?)\s*×\s*(\d+)/); return `${m?.[1].trim()}|${m?.[2]}|${e.nextElementSibling.innerText.replace(/[^\d.]/g, '')}`; }).sort().join('\n') };
    });
    ok('訂單總額', money(bill.total) === total, `${bill.total}／應為 ${total}`);
    ok('訂單逐項品名、數量、小計', bill.rows === want, bill.rows);
    ok('貨到付款', /貨到付款/.test(bill.pay), bill.pay);

    await page.locator('#back').click();
    ok('回說明', await page.evaluate(() => !document.querySelector('#home').inert && document.querySelector('#stage').inert));
    await page.locator('.go').nth(1).click();
    const list = await until('訂單列表', () => /shop_order|wc-orders/.test(location.href) && document.querySelector('.wp-list-table')?.innerText);
    const row = list.split('\n').find(l => new RegExp('#' + order + '(?!\\d)').test(l));
    ok('後台看得到訂單', !!row, order);
    // 切設定的途中改選訂單，要停在最後選的那頁
    await page.locator('#bar [data-view=admin]').click();
    await page.waitForTimeout(200);
    await page.locator('#back').click();
    await page.locator('.go').nth(1).click();
    await page.waitForTimeout(4000);
    await until('以最後一次選擇為準', () => /shop_order|wc-orders/.test(location.href) && !!document.querySelector('.wp-list-table'));
    // 搜尋結果頁也算離開首頁，按「逛商店」要回得去。搜尋字要符合多樣商品，只有一樣時 WooCommerce 會直接跳到商品頁
    await visit('/?s=' + encodeURIComponent('示範商品') + '&post_type=product');
    await until('搜尋結果', () => /[?&]s=/.test(location.search) && document.readyState === 'complete');
    await page.locator('#back').click();
    await page.locator('.go').first().click();
    await until('從搜尋回首頁', () => !location.search && document.querySelectorAll('.add_to_cart_button').length > 0);
    // 在商店內自行點到別頁後，回說明再按同一個按鈕也要有反應
    await visit('/cart/');
    await until('離開後台', () => /\/cart\//.test(location.pathname) && document.readyState === 'complete');
    await page.locator('#back').click();
    await page.locator('.go').nth(1).click();
    await until('再按一次看店家後台', () => /shop_order|wc-orders/.test(location.href) && !!document.querySelector('.wp-list-table'));
    await page.locator('#bar [data-view=admin]').click();
    await until('RY Tools 設定', () => /tab=rytools/.test(location.href) && /綠界/.test(document.querySelector('#mainform')?.innerText || ''));
    await visit('/wp-admin/admin.php?page=wc-settings&tab=general');
    const from = await until('商店地址', () => { const v = k => document.querySelector('#woocommerce_store_' + k)?.value; return document.readyState === 'complete' && v('city') && [v('postcode'), v('city'), v('address')].join(); });
    ok('商店地址', from === [SHOP.postcode, SHOP.city, SHOP.address].join(), from);
    await visit('/wp-admin/plugins.php');
    const plugins = await until('外掛頁', () => { const r = [...document.querySelectorAll('#the-list tr[data-plugin]')].map(e => e.dataset.plugin.split('/')[0]); return r.length && r.sort().join(); });
    ok('只有兩個外掛', plugins === 'ry-woocommerce-tools,woocommerce', plugins);
    ok('無程式錯誤', !errors.length, errors.join(' | '));
  } catch (e) {
    const where = await page.evaluate(() => ['#msg', '#slow'].map(s => document.querySelector(s).textContent).join(' ')).catch(() => '');
    bad.push(`${String(e).slice(0, 250)}（畫面：${where}；主控台：${logs.slice(-5).join(' / ')}）`);
  }
  if (sec) times.push(sec);
  if (bad.length) failed++;
  done++;
  console.log(`${slug} 第 ${n} 次 ${bad.length ? '失敗：' + bad.join('；') : '通過'}，開店 ${sec ?? '-'} 秒`);
  await context.close();
}
await browser.close();
times.sort((a, b) => a - b);
console.log(`${rounds - failed}/${rounds} 通過；開店秒數 最快 ${times[0]}、中位數 ${times[Math.floor(times.length / 2)]}、最慢 ${times.at(-1)}`);
process.exit(failed || done !== rounds ? 1 : 0);
