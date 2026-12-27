// 只處理商店包（/dist/*.zip）：檔案已預先用 Brotli 壓好，標明編碼後原封送出，避免 Cloudflare 再壓一次。
export default {
  async fetch(request, env) {
    const asset = await env.ASSETS.fetch(new Request(request.url, { method: request.method }));
    if (asset.status !== 200) return asset;
    const headers = new Headers(asset.headers);
    headers.set('Content-Type', 'application/zip');
    headers.set('Content-Encoding', 'br');
    headers.set('Cache-Control', 'public, max-age=31536000, immutable, no-transform');
    return new Response(asset.body, { headers, encodeBody: 'manual' });
  },
};
