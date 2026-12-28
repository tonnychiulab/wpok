// 檢查首頁每句話在各種螢幕寬度都只占一行。用法：CHROME=瀏覽器路徑 node tests/one-line.mjs [index.html 路徑]
// 開源名單（data-list）除外，但單一名稱不可拆行。
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const file = process.argv[2] ? pathToFileURL(process.argv[2]) : new URL('../index.html', import.meta.url);
// 程式裡會動態顯示的句子也要檢查
const script = readFileSync(file, 'utf8').split('<script type="module">')[1].replace(/\/\/.*$/gm, '');
const live = [...script.matchAll(/'([^'\n;=]*[\u4e00-\u9fff][^'\n;=]*)'|`([^`\n;=]*[\u4e00-\u9fff][^`\n;=]*)`/g)].map(m => (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, '88'));
// 每間店的標題與工具列店名
const dir = new URL('shops/', file);
const shops = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(new URL(f, dir)))) : [];
if (!shops.length) { console.error('找不到 shops/*.json'); process.exit(1); }
const browser = await chromium.launch({ executablePath: process.env.CHROME });
let bad = 0;
for (const width of [320, 360, 390, 768, 1280]) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  page.on('pageerror', e => { bad++; console.log('程式錯誤：' + e); });
  await page.goto(file.href);
  const found = await page.evaluate(({ live, shops }) => {
    const box = document.createElement('div');
    box.innerHTML = live.map(() => '<p style="font-weight:700;margin:0 1rem"></p>').join('');
    [...box.children].forEach((p, i) => { p.textContent = live[i]; });
    document.body.append(box);
    const out = [];
    for (const g of document.querySelectorAll('.shops [data-area]')) g.hidden = false; // 沒選到的地區也要檢查
    for (const el of [...document.querySelectorAll('#home :is(h1,h2,p,li,small,.shops a,.shops button,.go span,.alive span,[data-list] a)'), ...box.children]) {
      if (el.matches('[data-list]')) continue;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const tops = [];
      for (let n; (n = walker.nextNode());) {
        const range = document.createRange();
        range.selectNodeContents(n);
        const rows = new Set([...range.getClientRects()].map(r => Math.round(r.top)));
        if (rows.size > 1) tops.push(n.textContent.trim());
      }
      // 粗體、連結與前後文字之間換行：行數不可多於 <br> 分出的句數
      const all = document.createRange(); all.selectNodeContents(el);
      const lines = [...all.getClientRects()].filter(r => r.width > 1).map(r => r.bottom).sort((a, b) => a - b).filter((b, i, s) => !i || b - s[i - 1] > 8).length;
      const allowed = 1 + el.querySelectorAll('br').length + el.querySelectorAll('small, .alive span').length + (el.matches('.alive') ? 1 : 0);
      if (tops.length || lines > allowed) out.push(tops[0] || el.textContent.trim());
    }
    // 動態句子放進實際顯示的位置再量一次；工具列的字也不可折行
    const rows = el => { const g = document.createRange(); g.selectNodeContents(el); return new Set([...g.getClientRects()].map(q => Math.round(q.top))).size; };
    for (const spot of ['#msg', '#state', '#slow']) for (const s of live) {
      const el = document.querySelector(spot), was = el.textContent;
      el.textContent = s;
      if (rows(el) > 1) out.push(spot + ' ' + s);
      el.textContent = was;
    }
    // 型錄：每樣商品的名稱與價格各占一行
    const wait = document.querySelector('#wait'), list = document.querySelector('#menu');
    wait.classList.add('menu');
    for (const b of document.querySelectorAll('#enter, #again')) b.hidden = false;
    for (const el of document.querySelectorAll('#wait .hint, #enter, #again')) if (rows(el) > 1) out.push('型錄 ' + el.textContent);
    for (const [name, price] of shops.flatMap(s => s.menu)) {
      list.innerHTML = `<li><img width="600" height="600"><span>${name}<b>NT$${price}</b></span></li>`;
      const span = list.querySelector('span');
      if (rows(span.firstChild) > 1 || rows(span.lastChild) > 1) out.push('型錄 ' + name);
    }
    // 整份型錄：不可左右超出、進度列撐滿、從最上面開始
    list.innerHTML = shops[0].menu.map(([name]) => `<li><img width="600" height="600"><span>${name}<b>NT$100</b></span></li>`).join('');
    const top = document.querySelector('#wait .top').getBoundingClientRect(), area = wait.getBoundingClientRect();
    if (wait.scrollWidth > wait.clientWidth || [...list.children].some(li => li.getBoundingClientRect().right > innerWidth)) out.push('（型錄左右溢出）');
    if (top.width < wait.clientWidth - 40 || top.top > area.top + 1) out.push('（型錄進度列沒撐滿或沒靠上）');
    list.replaceChildren();
    wait.classList.remove('menu');
    for (const b of document.querySelectorAll('#enter, #again')) b.hidden = true;
    for (const { menu, ...s } of shops) for (const [spot, text] of Object.entries(s)) {
      const el = document.querySelector(spot), was = el.textContent;
      el.textContent = text;
      if (rows(el) > 1) out.push(spot + ' ' + text);
      el.textContent = was;
    }
    for (const el of document.querySelectorAll('#bar b, #bar button')) if (rows(el) > 1) out.push('#bar ' + el.textContent);
    if (document.documentElement.scrollWidth > innerWidth) out.push('（頁面左右溢出）');
    return [...new Set(out)];
  }, { live, shops: shops.map(s => ({ h1: s.headline, '#bar b': s.bar, '#state': s.hello, '#msg': s.ready, menu: Object.values(s.catalog).flat().map(p => [p.name, p.price]) })) });
  bad += found.length;
  console.log(width, found.length ? '換行：' + found.join(' | ') : '通過');
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
