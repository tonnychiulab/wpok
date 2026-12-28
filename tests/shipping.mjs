// 運費測試：本島、離島與免運門檻。用法同 regression.mjs：CHROME=瀏覽器路徑 node tests/shipping.mjs [網址]，只測台南店
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const shop = () => page.frames().find(f => /\/scope:/.test(f.url()) && !/bridge/.test(f.url()));
let bad = 0;
const check = (name, got, want) => { if (got !== want) bad++; console.log(got === want ? '通過' : '失敗', name, got === want ? '' : `：預期 ${want}，實際 ${got}`); };
try {
  await page.goto(process.argv[2] || 'http://localhost:8787/');
  await page.locator('.go').first().evaluate(b => b.click());
  await page.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 60000 });
  await shop().waitForSelector('.add_to_cart_button');
  // 用售價 200 元的商品湊出剛好的金額，直接問 WooCommerce 要收多少運費
  const rows = await shop().evaluate(async () => {
    const api = location.pathname.match(/^\/scope:[^/]+/)[0] + '/wp-json/wc/store/v1/';
    const first = await fetch(api + 'cart'), Nonce = first.headers.get('Nonce'), out = [];
    const post = async (path, body) => { const r = await fetch(api + path, { method: 'POST', headers: { Nonce, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw Error(path + ' ' + JSON.stringify(j).slice(0, 200)); return j; };
    const id = (await (await fetch(api + 'products?sku=TN-SNACK-03')).json())[0].id;
    let cart = await post('cart/add-item', { id, quantity: 4 });
    const key = cart.items[0].key;
    const all = ['100', '700', '208', '213', '886', '897', '950', '209', '21042', '212', '880', '885', '880145', '890', '892', '896', '929', '951', '952'];
    for (const [quantity, codes] of [[4, all], [5, ['700', '880']], [9, ['880', '209']], [10, ['700', '880', '892', '952']]]) {
      await post('cart/update-item', { key, quantity });
      for (const postcode of codes) {
        cart = await post('cart/update-customer', { shipping_address: { country: 'TW', postcode, state: '', city: '測試', address_1: '測試' }, billing_address: { country: 'TW', postcode } });
        out.push([quantity * 200, postcode, cart.shipping_rates.flatMap(p => p.shipping_rates).map(r => r.name + ' ' + Number(r.price)).join()]);
      }
    }
    await post('cart/update-item', { key, quantity: 5 });
    return out;
  });
  const OFF = /^(209|21[0-2]|88[0-5]|89[0-6]|929|951|952)/;
  for (const [sum, code, got] of rows) check(`${sum} 元寄 ${code}`, got, OFF.test(code) ? (sum >= 2000 ? '離島滿兩千免運 0' : '離島宅配 200') : (sum >= 1000 ? '滿千免運 0' : '宅配 100'));
  // 真的在結帳頁改郵遞區號，畫面上的運費要跟著變
  await shop().evaluate(() => { location.href = location.pathname.match(/^\/scope:[^/]+/)[0] + '/checkout/'; }).catch(() => {});
  await page.waitForTimeout(1000);
  await shop().waitForSelector('#place_order', { timeout: 40000 });
  for (const [k, v] of Object.entries({ state: '測試縣', city: '測試市', address_1: '示範路 2 號' })) await shop().locator('#billing_' + k).fill(v);
  // fill() 沒有按鍵，等同瀏覽器自動填入
  for (const [how, code, want] of [['打字', '106', '滿千免運'], ['打字', '880', '離島宅配'], ['自動填入', '700', '滿千免運'], ['自動填入', '209', '離島宅配']]) {
    const box = shop().locator('#billing_postcode');
    if (how === '打字') { await box.fill(''); await box.pressSequentially(code, { delay: 60 }); } else await box.fill(code);
    await box.blur();
    const seen = await shop().waitForFunction(w => document.querySelector('.woocommerce-shipping-totals')?.innerText.includes(w), want, { timeout: 20000 }).then(() => want, () => '沒有變');
    check(`結帳頁${how} ${code}`, seen, want);
  }
} catch (e) { bad++; console.log('失敗', String(e).slice(0, 300)); }
await browser.close();
console.log(bad ? `${bad} 項失敗` : '運費全部通過');
process.exit(bad ? 1 : 0);
