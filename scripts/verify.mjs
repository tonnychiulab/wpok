// 部署前核對：檔案清單、商店包的指紋與大小、能否解開、是否由目前的原始檔打包。用法：node verify.mjs 目錄
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { sourceHash } from './source.mjs';

const dir = process.argv[2], bad = [];
const m = JSON.parse(readFileSync(join(dir, 'dist/manifest.json')));
const products = readdirSync(new URL('../assets/products/', import.meta.url)).filter(f => f.endsWith('.webp'));
const shops = readdirSync(new URL('../shops/', import.meta.url)).filter(f => f.endsWith('.json'));
const zips = [m.zip, m.previous, m.base?.zip, m.base?.previous].filter(Boolean);
const want = ['_headers', 'index.html', 'assets/og.png', 'dist/manifest.json', ...products.map(f => 'assets/products/' + f), ...shops.map(f => 'shops/' + f), ...zips.map(f => 'dist/' + f)].sort();
const got = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => !e.isDirectory()).map(e => join(e.parentPath, e.name).slice(join(dir, '/').length)).sort();
if (!m.base?.zip) bad.push('清單裡沒有共用底包');
const skus = [], home = readFileSync(join(dir, 'index.html'), 'utf8');
for (const f of shops) {
  const shop = JSON.parse(readFileSync(new URL('../shops/' + f, import.meta.url))), list = Object.values(shop.catalog).flat(), count = f === 'tainan.json' ? 18 : 8;
  if (list.length !== count) bad.push(`${f} 有 ${list.length} 樣商品，應為 ${count} 樣`);
  for (const k of ['name', 'tagline', 'headline', 'bar', 'postcode', 'city', 'address']) if (!shop[k]) bad.push(`${f} 缺少 ${k}`);
  const slug = f.slice(0, -5);
  if (slug !== 'tainan' && (!shop.hello || !shop.ready || !home.includes(`href="./?shop=${slug}"`))) bad.push(`${f} 缺少招呼語，或首頁沒有連結`);
  for (const p of list) if (!p.name || !p.sku || !p.desc || !p.weight || !(p.price > 0)) bad.push(`${f} 商品資料不全：${p.sku}`);
  skus.push(...list.map(p => p.sku + '.webp'));
}
if (skus.sort().join() !== products.sort().join()) bad.push('商品與插畫沒有一一對應，或貨號重複');
for (const f of got) if (!want.includes(f)) bad.push('多出檔案 ' + f);
for (const f of want) if (!got.includes(f)) bad.push('缺少檔案 ' + f);
for (const zip of zips) {
  try {
    const packed = readFileSync(join(dir, 'dist', zip)), raw = brotliDecompressSync(packed);
    if (zip !== `${zip.split('.')[0]}.${createHash('sha256').update(packed).digest('hex').slice(0, 10)}.zip`) bad.push(zip + ' 指紋不符');
    // 逐檔解開並核對 CRC
    const crc = spawnSync('python3', ['-I', '-c', 'import io,sys,zipfile\nz=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))\nsys.exit(1 if z.testzip() or len(z.namelist())<1000 else 0)'], { input: raw });
    if (crc.status !== 0) bad.push(zip + ' 不是完整的 ZIP');
    const now = [m, m.base].find(x => x?.zip === zip);
    if (now && (packed.length !== now.size || raw.length !== now.bytes)) bad.push(zip + ' 大小與清單不符');
  } catch (e) { bad.push(`${zip} 讀不出來：${e.message}`); }
}
if (m.source !== sourceHash('tainan') || m.base?.source !== sourceHash('base')) bad.push('商店包不是由目前的原始檔打包，請先跑 scripts/build.sh');
if (bad.length) { console.error('部署檢查失敗：\n' + bad.join('\n')); process.exit(1); }
console.log(`部署檢查通過：${got.length} 個檔案，${m.zip}`);
