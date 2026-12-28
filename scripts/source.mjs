// 會影響各內容包的原始檔指紋；打包時寫進 manifest，部署時核對，避免拿舊包上線。
// 直接執行會列出需要重新打包的：node scripts/source.mjs → base、tainan 或空白
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root));
export function sourceHash(kind) {
  const files = ['blueprints/tw-seed.php', 'blueprints/stock.php', 'blueprints/tw-shop-ry.json', 'scripts/build.sh', 'scripts/plugins.sha256', 'scripts/slim.py'];
  // 只有台南店的商品包在裡面；其他店開店時才上架，改了不必重新打包
  if (kind === 'tainan') files.push('shops/tainan.json', ...Object.values(JSON.parse(read('shops/tainan.json')).catalog).flat().map(p => `assets/products/${p.sku}.webp`));
  const h = createHash('sha256');
  for (const f of files) h.update(f + '\0').update(createHash('sha256').update(read(f)).digest());
  return h.digest('hex').slice(0, 16);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let m = {};
  try { m = JSON.parse(read('dist/manifest.json')); } catch { /* 還沒打包過 */ }
  console.log([m.base?.source !== sourceHash('base') && 'base', m.source !== sourceHash('tainan') && 'tainan'].filter(Boolean).join(' '));
}
