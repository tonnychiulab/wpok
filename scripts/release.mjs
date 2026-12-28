// 把內容包整包用 Brotli 壓好、改成帶版本的檔名並寫出 dist/manifest.json。用法：node release.mjs tainan|base 內容包.zip 打包開始時的原始檔指紋 [再接下一包的三個參數]。沒列出的那包沿用清單裡現有的
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { brotliCompress, constants as c } from 'node:zlib';
import { sourceHash } from './source.mjs';

const LIMIT = 25 * 1024 * 1024; // Cloudflare 靜態檔單檔上限
const dist = new URL('../dist/', import.meta.url), at = f => new URL(f, dist);
const jobs = {};
for (let a = process.argv.slice(2); a.length; a = a.slice(3)) jobs[a[0]] = { file: a[1], source: a[2] };
for (const [kind, j] of Object.entries(jobs)) if (j.source !== sourceHash(kind)) throw Error('打包途中原始檔被改過，請重新打包');
const old = existsSync(at('manifest.json')) ? JSON.parse(readFileSync(at('manifest.json'))) : {};
const live = existsSync(at('deployed')) ? readFileSync(at('deployed'), 'utf8').split('\n') : [old.zip, old.base?.zip];
// 先寫暫存檔再改名，中斷也不會留下半套；清單最後才換
const put = (name, data) => { writeFileSync(at(name + '.tmp'), data); renameSync(at(name + '.tmp'), at(name)); };
mkdirSync(dist, { recursive: true });

async function pack(kind, job, before) {
  if (!job) {
    if (!before?.zip || !existsSync(at(before.zip))) throw Error('沒有現成的 ' + kind + '，請一起打包');
    return before;
  }
  const raw = readFileSync(job.file);
  const packed = await promisify(brotliCompress)(raw, { params: { [c.BROTLI_PARAM_QUALITY]: 11, [c.BROTLI_PARAM_LGWIN]: 24, [c.BROTLI_PARAM_SIZE_HINT]: raw.length } });
  if (packed.length > LIMIT) throw Error(kind + ' 超過 25 MiB，無法放上 Cloudflare');
  const zip = `${kind}.${createHash('sha256').update(packed).digest('hex').slice(0, 10)}.zip`;
  // 保留上次「上線」的那包（deploy.sh 記在 dist/deployed）：網站更新當下，拿到舊清單的訪客仍下載得到
  const online = live.find(f => f?.startsWith(kind + '.'));
  const candidate = online === zip ? before?.previous : online;
  const previous = candidate && existsSync(at(candidate)) ? candidate : undefined;
  put(zip, packed);
  console.log(zip, `${(raw.length / 1e6).toFixed(1)} → ${(packed.length / 1e6).toFixed(1)} MB`, previous ? `，保留前一版 ${previous}` : '');
  return { zip, bytes: raw.length, size: packed.length, previous, source: job.source }; // bytes：解開後大小（計算進度）；size：實際下載大小；source：原始檔指紋
}
const { base: oldBase, ...oldShop } = old;
const [shop, base] = await Promise.all([pack('tw-shop', jobs.tainan, oldShop), pack('tw-base', jobs.base, oldBase)]);
// 台南店留在最外層：網站更新當下，舊首頁讀新清單仍開得了店
put('manifest.json', JSON.stringify({ ...shop, base }));
const keep = [shop.zip, shop.previous, base.zip, base.previous];
for (const f of readdirSync(dist)) if (/^tw-(shop|base)\..*\.zip$/.test(f) && !keep.includes(f)) rmSync(at(f));
