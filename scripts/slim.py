"""把 build-snapshot 的完整網站縮成只含 wp-content 的內容包。用法：python3 -I slim.py 輸入.zip 輸出.zip 商品圖張數"""
import json
import os
import re
import sqlite3
import sys
import tempfile
import zipfile

ROOT = "/wordpress/"
THEMES = ROOT + "wp-content/themes/"
KEEP_THEME = THEMES + "ipsum/"  # WP 7.2 預設主題；匯入會取代整個 themes 目錄，所以必須帶著
PLUGINS = ROOT + "wp-content/plugins/"
LANGS = ROOT + "wp-content/languages/plugins/"
# 示範商店用不到的內建外掛、語言檔，以及打包時產生的除錯紀錄
SKIP_PLUGINS = (PLUGINS + "akismet/", PLUGINS + "hello.php", PLUGINS + "hello-dolly/", LANGS + "akismet-", LANGS + "hello-dolly-", ROOT + "wp-content/debug.log")
# 只有切換佈景字型或插入版面範本時才用得到的字型與示意圖；商店使用 Manrope、Inter、JetBrains Mono
SKIP_ART = re.compile(r"themes/ipsum/assets/(fonts/(archivo|archivo-condensed|besley|stix-two-text)/|fonts/.*-italic\.woff2$|images/)|woocommerce/assets/images/pattern-placeholders/")
SKIP_LOGS = re.compile(r"wp-content/uploads/wc-logs/.*\.log$")  # 打包時產生的 WooCommerce 紀錄
SKIP_EXT = (".map", ".po", ".pot", ".lock")  # 執行時用不到



def site_url(archive):
    """讀出內容包資料庫裡的網址；寫進匯入設定後，Playground 不必為了查它多啟動一次 WordPress。"""
    db = next(n for n in archive.namelist() if n.endswith("/.ht.sqlite"))
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, "db.sqlite")
        with open(path, "wb") as f:
            f.write(archive.read(db))
        con = sqlite3.connect(path)
        if con.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            sys.exit("內容包的資料庫壞掉了")
        url = con.execute("SELECT option_value FROM wp_options WHERE option_name='siteurl'").fetchone()[0]
        con.close()
    return url


src, out = sys.argv[1:3]
with zipfile.ZipFile(src) as a, zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as o:
    existing = set(a.namelist())
    # 格式版本 2：以內容包為準，否則 Playground 匯入時會補回 Akismet 與 Hello Dolly
    o.writestr("playground-export.json", json.dumps({"formatVersion": 2, "siteUrl": site_url(a)}))
    # 不逐檔壓縮，同類檔案排在一起，交給 release.mjs 整包壓
    for i in sorted(a.infolist(), key=lambda i: (os.path.splitext(i.filename)[1], i.filename)):
        f = i.filename
        if f.endswith("/") or not f.startswith(ROOT + "wp-content/"):
            continue
        if f.endswith(SKIP_EXT) or (f.startswith(THEMES) and not f.startswith(KEEP_THEME)):
            continue
        if f.startswith(SKIP_PLUGINS) or SKIP_ART.search(f) or SKIP_LOGS.search(f):
            continue
        if f.endswith(".mo") and f[:-3] + ".l10n.php" in existing:
            continue  # WordPress 6.5 起優先使用 .l10n.php
        o.writestr(f[len(ROOT):], a.read(i))
    names = set(o.namelist())
    count = len(names)

size = os.path.getsize(out)
print(f"{out}: {count} 檔, {size / 1048576:.1f} MiB")

REQUIRED = [
    "wp-content/mu-plugins/tw-shop.php",
    "wp-content/mu-plugins/tw-shop/stock.php",
    "wp-content/themes/ipsum/style.css",
    "wp-content/languages/zh_TW.l10n.php",
    "wp-content/languages/plugins/woocommerce-zh_TW.l10n.php",
    "wp-content/plugins/woocommerce/woocommerce.php",
    "wp-content/plugins/ry-woocommerce-tools/ry-woocommerce-tools.php",
]
missing = [f for f in REQUIRED if f not in names]
if sum(f.startswith("wp-content/uploads/") and "/TN-" in f for f in names) != int(sys.argv[3]):
    missing.append(sys.argv[3] + " 張商品圖")
if missing:
    sys.exit("內容包缺少必要檔案：" + ", ".join(missing))
