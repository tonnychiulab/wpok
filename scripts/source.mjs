// 會影響商店包內容的原始檔指紋；打包時寫進 manifest，部署時核對，避免拿舊包上線。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
export function sourceHash() {
  const { catalog } = JSON.parse(readFileSync(new URL('shops/tainan.json', root)));
  const files = ['blueprints/tw-seed.php', 'blueprints/stock.php', 'shops/tainan.json', 'blueprints/tw-shop-ry.json', 'scripts/build.sh', 'scripts/plugins.sha256', 'scripts/slim.py',
    ...Object.values(catalog).flat().map(p => `assets/products/${p.sku}.webp`)]; // 只有台南店的商品包在裡面
  const h = createHash('sha256');
  for (const f of files) h.update(f + '\0').update(createHash('sha256').update(readFileSync(new URL(f, root))).digest());
  return h.digest('hex').slice(0, 16);
}
