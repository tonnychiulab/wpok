#!/usr/bin/env bash
# 打包示範商店 → dist/tw-shop.<版本>.zip 與 dist/manifest.json。CLI 版本固定，升級請改 PLAYGROUND_CLI。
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
python3 -I - "$tmp/build.json" "$tmp/plugins" <<'PY'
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
json.dump(b, open(sys.argv[1], "w"))
PY
$PLAYGROUND_CLI build-snapshot --php=8.5 --wp=7.2 --blueprint="$tmp/build.json" --mount-dir assets/products /product-images --mount-dir "$tmp/plugins" /plugin-zips --outfile="$tmp/full.zip"
mkdir -p dist
python3 -I scripts/slim.py "$tmp/full.zip" "$tmp/tw-shop.zip"
node scripts/release.mjs "$tmp/tw-shop.zip" "$source"
