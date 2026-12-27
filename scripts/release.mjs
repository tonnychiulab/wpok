// 把內容包整包用 Brotli 壓好、改成帶版本的檔名並寫出 dist/manifest.json。用法：node release.mjs 內容包.zip 打包開始時的原始檔指紋
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants as c } from 'node:zlib';
import { sourceHash } from './source.mjs';

const LIMIT = 25 * 1024 * 1024; // Cloudflare 靜態檔單檔上限
const dist = new URL('../dist/', import.meta.url), at = f => new URL(f, dist);
if (process.argv[3] !== sourceHash()) throw Error('打包途中原始檔被改過，請重新打包');
const raw = readFileSync(process.argv[2]);
const packed = brotliCompressSync(raw, { params: { [c.BROTLI_PARAM_QUALITY]: 11, [c.BROTLI_PARAM_LGWIN]: 24, [c.BROTLI_PARAM_SIZE_HINT]: raw.length } });
if (packed.length > LIMIT) throw Error('內容包超過 25 MiB，無法放上 Cloudflare');
const zip = `tw-shop.${createHash('sha256').update(packed).digest('hex').slice(0, 10)}.zip`;
mkdirSync(dist, { recursive: true });
// 保留上次「上線」的那包（deploy.sh 記在 dist/deployed）：網站更新當下，拿到舊清單的訪客仍下載得到
const old = existsSync(at('manifest.json')) ? JSON.parse(readFileSync(at('manifest.json'))) : {};
const live = existsSync(at('deployed')) ? readFileSync(at('deployed'), 'utf8').trim() : old.zip;
const candidate = live === zip ? old.previous : live;
const previous = candidate && existsSync(at(candidate)) ? candidate : undefined;
// 先寫暫存檔再改名，中斷也不會留下半套；清單最後才換
const put = (name, data) => { writeFileSync(at(name + '.tmp'), data); renameSync(at(name + '.tmp'), at(name)); };
put(zip, packed);
// bytes：解開後大小（計算進度）；size：實際下載大小；source：原始檔指紋
put('manifest.json', JSON.stringify({ zip, bytes: raw.length, size: packed.length, previous, source: process.argv[3] }));
for (const f of readdirSync(dist)) if (/^tw-shop\..*\.zip$/.test(f) && f !== zip && f !== previous) rmSync(at(f));
console.log(zip, `${(raw.length / 1e6).toFixed(1)} → ${(packed.length / 1e6).toFixed(1)} MB`, previous ? `，保留前一版 ${previous}` : '');
