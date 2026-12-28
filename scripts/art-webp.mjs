// 把還沒有 WebP 的插畫原稿轉檔（600×600）；加 --force 連既有的一起重轉。用法：CHROME=瀏覽器路徑 PLAYWRIGHT=playwright-core 路徑 node scripts/art-webp.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const dir = new URL('../assets/products/', import.meta.url);
const list = readdirSync(dir).filter(f => f.endsWith('.svg') && (process.argv.includes('--force') || !existsSync(new URL(f.replace('.svg', '.webp'), dir))));
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await browser.newPage();
for (const f of list) {
  const data = await page.evaluate(async svg => {
    const img = new Image(600, 600);
    img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 600;
    c.getContext('2d').drawImage(img, 0, 0, 600, 600);
    return c.toDataURL('image/webp', 0.8).split(',')[1];
  }, readFileSync(new URL(f, dir), 'utf8'));
  writeFileSync(new URL(f.replace('.svg', '.webp'), dir), Buffer.from(data, 'base64'));
}
await browser.close();
console.log(`轉好 ${list.length} 張`);
