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
const want = ['_headers', 'index.html', 'assets/og.png', 'dist/manifest.json', ...products.map(f => 'assets/products/' + f), ...[m.zip, m.previous].filter(Boolean).map(f => 'dist/' + f)].sort();
const got = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => !e.isDirectory()).map(e => join(e.parentPath, e.name).slice(join(dir, '/').length)).sort();
if (products.length !== 18) bad.push(`商品圖 ${products.length} 張，應為 18 張`);
for (const f of got) if (!want.includes(f)) bad.push('多出檔案 ' + f);
for (const f of want) if (!got.includes(f)) bad.push('缺少檔案 ' + f);
for (const zip of [m.zip, m.previous].filter(Boolean)) {
  try {
    const packed = readFileSync(join(dir, 'dist', zip)), raw = brotliDecompressSync(packed);
    if (zip !== `tw-shop.${createHash('sha256').update(packed).digest('hex').slice(0, 10)}.zip`) bad.push(zip + ' 指紋不符');
    // 逐檔解開並核對 CRC
    const crc = spawnSync('python3', ['-I', '-c', 'import io,sys,zipfile\nz=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))\nsys.exit(1 if z.testzip() or len(z.namelist())<1000 else 0)'], { input: raw });
    if (crc.status !== 0) bad.push(zip + ' 不是完整的 ZIP');
    if (zip === m.zip && (packed.length !== m.size || raw.length !== m.bytes)) bad.push(zip + ' 大小與清單不符');
  } catch (e) { bad.push(`${zip} 讀不出來：${e.message}`); }
}
if (m.source !== sourceHash()) bad.push('商店包不是由目前的原始檔打包，請先跑 scripts/build.sh');
if (bad.length) { console.error('部署檢查失敗：\n' + bad.join('\n')); process.exit(1); }
console.log(`部署檢查通過：${got.length} 個檔案，${m.zip}`);
