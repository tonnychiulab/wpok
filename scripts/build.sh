#!/usr/bin/env bash
# 打包兩包：台南店 dist/tw-shop.<版本>.zip、沒有商品的共用底包 dist/tw-base.<版本>.zip，清單在 dist/manifest.json。
# CLI 版本固定，升級請改 PLAYGROUND_CLI。
# 外掛先下載並核對 plugins.sha256，不符就停；換外掛版本時要一併更新指紋。
set -euo pipefail
cd "$(dirname "$0")/.."
PLAYGROUND_CLI="${PLAYGROUND_CLI:-npx --yes @wp-playground/cli@3.1.72}"
# 台灣到 WordPress.org 約 230 ms，Node 預設 250 ms 的連線等待太短，會隨機下載失敗
export NODE_OPTIONS="${NODE_OPTIONS:-} --network-family-autoselection-attempt-timeout=3000"
source=$(node -e 'import("./scripts/source.mjs").then(m => console.log(m.sourceHash()))')
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/plugins"
while read -r _ zip; do
  curl -fsSL --retry 3 -o "$tmp/plugins/$zip" "https://downloads.wordpress.org/plugin/$zip"
done < scripts/plugins.sha256
(cd "$tmp/plugins" && sha256sum --check --strict -) < scripts/plugins.sha256
python3 -I - "$tmp" "$tmp/plugins" <<'PY'
import json, os, sys
b = json.load(open("blueprints/tw-shop-ry.json"))
b["steps"] = [s for s in b["steps"] if s["step"] != "login"]
for s in b["steps"]:
    if s["step"] == "installPlugin":
        name = s["pluginData"]["url"].rsplit("/", 1)[1]
        if not os.path.isfile(os.path.join(sys.argv[2], name)):
            sys.exit(name + " 沒有列在 plugins.sha256")
        s["pluginData"] = {"resource": "vfs", "path": "/plugin-zips/" + name}
b["steps"].append({"step": "runPHP", "code": open("blueprints/tw-seed.php", encoding="utf-8").read()})
json.dump(b, open(sys.argv[1] + "/base.json", "w"))
stock = """<?php
define('WP_ADMIN', true);
require '/wordpress/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/admin.php';
wp_set_current_user(1);
require WPMU_PLUGIN_DIR . '/tw-shop/stock.php';
tw_stock_shop('/tw-shops/tainan.json', '/product-images');
"""
b["steps"].append({"step": "runPHP", "code": stock})
json.dump(b, open(sys.argv[1] + "/shop.json", "w"))
PY
$PLAYGROUND_CLI --version # 先裝好工具，下面兩包才能同時做
pack() { # 名稱 商品圖張數
  $PLAYGROUND_CLI build-snapshot --php=8.5 --wp=7.2 --blueprint="$tmp/$1.json" --mount-dir assets/products /product-images --mount-dir shops /tw-shops --mount-dir blueprints /tw-blueprints --mount-dir "$tmp/plugins" /plugin-zips --outfile="$tmp/$1.full.zip" &&
    python3 -I scripts/slim.py "$tmp/$1.full.zip" "$tmp/tw-$1.zip" "$2"
}
# 偶爾會匯出壞掉的資料庫（原因未明），slim.py 會擋下，所以失敗時重做一次
(pack base 0 || pack base 0) & base=$!
(pack shop 18 || pack shop 18) & shop=$!
ok=1
wait "$base" || ok=0
wait "$shop" || ok=0 # 兩包都等到結束才停，不留下背景行程
[ "$ok" = 1 ] || { echo '打包失敗' >&2; exit 1; }
node scripts/release.mjs "$tmp/tw-shop.zip" "$tmp/tw-base.zip" "$source"
