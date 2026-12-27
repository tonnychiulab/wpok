// 把內容包整包用 Brotli 壓好、改成帶版本的檔名並寫出 dist/manifest.json。用法：node release.mjs 內容包.zip
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants as c } from 'node:zlib';

const LIMIT = 25 * 1024 * 1024; // Cloudflare 靜態檔單檔上限
const dist = new URL('../dist/', import.meta.url);
const raw = readFileSync(process.argv[2]);
const packed = brotliCompressSync(raw, { params: { [c.BROTLI_PARAM_QUALITY]: 11, [c.BROTLI_PARAM_LGWIN]: 24, [c.BROTLI_PARAM_SIZE_HINT]: raw.length } });
if (packed.length > LIMIT) throw Error('內容包超過 25 MiB，無法放上 Cloudflare');
const zip = `tw-shop.${createHash('sha256').update(packed).digest('hex').slice(0, 10)}.zip`;
mkdirSync(dist, { recursive: true });
writeFileSync(new URL(zip, dist), packed);
// bytes：解開後大小（計算進度）；size：實際下載大小
writeFileSync(new URL('manifest.json', dist), JSON.stringify({ zip, bytes: raw.length, size: packed.length }));
for (const f of readdirSync(dist)) if (/^tw-shop\..*\.zip$/.test(f) && f !== zip) rmSync(new URL(f, dist));
console.log(zip, `${(raw.length / 1e6).toFixed(1)} → ${(packed.length / 1e6).toFixed(1)} MB`);
