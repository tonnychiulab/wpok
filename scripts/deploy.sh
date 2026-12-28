#!/usr/bin/env bash
# 只挑出要公開的檔案放進 .site/，核對並測試同一批檔案，全過才部署到 Cloudflare。
# 需要 CHROME 與 PLAYWRIGHT（見 README）。加 --dry-run 只檢查不上傳。
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf .site
mkdir -p .site/dist .site/assets/products .site/shops
cp index.html _headers .site/
cp assets/og.png .site/assets/
cp assets/products/*.webp .site/assets/products/
cp dist/manifest.json dist/tw-shop.*.zip dist/tw-base.*.zip .site/dist/
cp shops/*.json .site/shops/
node scripts/verify.mjs .site
node tests/one-line.mjs .site/index.html
node tests/switch.mjs .site/index.html
python3 scripts/serve.py .site >/dev/null 2>&1 & server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
sleep 1
kill -0 "$server" # 連接埠被占用就停，避免測到別的伺服器
# 每間店都測一次，同時跑三間
for f in shops/*.json; do basename "$f" .json; done | xargs -P 3 -I{} node tests/regression.mjs "http://localhost:8787/?shop={}" 1
node tests/shipping.mjs
wrangler deploy "$@"
# 記下上線的是哪一包，下次打包會保留它
case " $* " in *" --dry-run "*) ;; *) node -p 'const m = JSON.parse(fs.readFileSync(".site/dist/manifest.json")); m.zip + "\n" + m.base.zip' > dist/deployed ;; esac
