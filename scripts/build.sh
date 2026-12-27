#!/usr/bin/env bash
# 打包示範商店 → dist/tw-shop.<版本>.zip 與 dist/manifest.json。CLI 版本固定，升級請改 PLAYGROUND_CLI。
set -euo pipefail
cd "$(dirname "$0")/.."
PLAYGROUND_CLI="${PLAYGROUND_CLI:-npx --yes @wp-playground/cli@3.1.72}"
# 台灣到 WordPress.org 約 230 ms，Node 預設 250 ms 的連線等待太短，會隨機下載失敗
export NODE_OPTIONS="${NODE_OPTIONS:-} --network-family-autoselection-attempt-timeout=3000"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
python3 -I - "$tmp/build.json" <<'PY'
import json, sys
b = json.load(open("blueprints/tw-shop-ry.json"))
b["steps"] = [s for s in b["steps"] if s["step"] != "login"]
b["steps"].append({"step": "runPHP", "code": open("blueprints/tw-seed.php", encoding="utf-8").read()})
json.dump(b, open(sys.argv[1], "w"))
PY
$PLAYGROUND_CLI build-snapshot --php=8.5 --wp=7.2 --blueprint="$tmp/build.json" --mount-dir assets/products /product-images --outfile="$tmp/full.zip"
mkdir -p dist
python3 -I scripts/slim.py "$tmp/full.zip" "$tmp/tw-shop.zip"
python3 -I scripts/release.py "$tmp/tw-shop.zip"
