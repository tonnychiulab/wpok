# 第三方軟體與授權

本 repo 只放自有的程式碼、文案與插畫，採 [GPL-2.0-or-later](LICENSE)。以下軟體不在 repo 裡，但 `scripts/build.sh` 會把它們打包進商店包，並由 wpok.tonny.tw 提供下載。

| 軟體 | 版本 | 授權 | 原始碼 |
|---|---|---|---|
| WooCommerce | 11.4.1 | GPLv3 | [下載](https://downloads.wordpress.org/plugin/woocommerce.11.4.1.zip)、[GitHub](https://github.com/woocommerce/woocommerce) |
| RY Tools for WooCommerce | 2026.12.2 | GPLv3 | [下載](https://downloads.wordpress.org/plugin/ry-woocommerce-tools.2026.12.2.zip) |
| Ipsum 佈景主題 | WordPress 7.2 內附 | GPLv2 或更新版本 | [WordPress 下載](https://wordpress.org/download/releases/) |
| Inter、JetBrains Mono、Manrope 字型 | 佈景主題內附 | SIL OFL 1.1 | [Inter](https://github.com/rsms/inter)、[JetBrains Mono](https://github.com/JetBrains/JetBrainsMono)、[Manrope](https://github.com/sharanda/manrope) |
| 正體中文翻譯 | 打包當時的版本 | 依各軟體的授權 | [translate.wordpress.org](https://translate.wordpress.org/locale/zh-tw/) |

- WooCommerce 與 RY Tools 是 GPLv3，所以整個商店包請依 GPLv3 的條件散布。
- 外掛內含的其他套件（Symfony、Action Scheduler、Opis、MaxMind 等）依各自的授權，授權檔保留在商店包的原位置。
- 打包時只移除檔案，不修改這些軟體的程式。移除了什麼見 `scripts/slim.py`：source map、翻譯原始檔、部分字型與示意圖、Akismet 與 Hello Dolly。完整內容請由上面的連結取得。

執行時由瀏覽器直接向官方 [WordPress Playground](https://github.com/WordPress/wordpress-playground) 載入 WordPress、PHP 與 SQLite，不由本站散布。

WordPress、WooCommerce、RY Tools 等名稱與商標屬於各自的所有人。本站是個人示範，不是官方網站。
