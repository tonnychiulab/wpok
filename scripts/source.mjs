// 會影響商店包內容的原始檔指紋；打包時寫進 manifest，部署時核對，避免拿舊包上線。
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
const root = new URL('../', import.meta.url);
export function sourceHash() {
  const files = ['blueprints/tw-seed.php', 'blueprints/tw-shop-ry.json', 'scripts/build.sh', 'scripts/plugins.sha256', 'scripts/slim.py',
    ...readdirSync(new URL('assets/products/', root)).filter(f => f.endsWith('.webp')).sort().map(f => 'assets/products/' + f)];
  const h = createHash('sha256');
  for (const f of files) h.update(f + '\0').update(createHash('sha256').update(readFileSync(new URL(f, root))).digest());
  return h.digest('hex').slice(0, 16);
}
