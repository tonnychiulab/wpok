#!/usr/bin/env bash
# 只挑出要公開的檔案放進 .site/，再部署到 Cloudflare。加 --dry-run 只檢查不上傳。
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf .site
mkdir -p .site/dist .site/assets/products
cp index.html _headers .site/
cp assets/og.png .site/assets/
cp assets/products/*.webp .site/assets/products/
cp dist/manifest.json dist/tw-shop.*.zip .site/dist/
count=$(find .site -type f | wc -l)
[ "$count" -eq 23 ] || { echo "預期 23 個檔案，實際 $count 個，停止部署" >&2; exit 1; }
wrangler deploy "$@"
