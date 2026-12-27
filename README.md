# WP 沒事（wpok.tonny.tw）

點一下，就在瀏覽器裡開一間賣台南特產的正體中文 WooCommerce 商店，用 [RY Tools](https://tw.wordpress.org/plugins/ry-woocommerce-tools/) 示範台灣電商。底層是官方的 [WordPress Playground](https://developer.wordpress.org/playground/)。

## 內容

- `index.html`：首頁，嵌入 Playground 並載入商店內容包
- `blueprints/`：安裝步驟與示範商店資料（全部虛構）
- `assets/`：自繪的商品插畫、圖示與分享圖
- `scripts/build.sh`：產生 `dist/` 內容包（WordPress 7.2、PHP 8.5、WooCommerce 11.4.1、RY Tools 2026.12.2）
- `scripts/serve.py`：本機測試，開 <http://localhost:8787/>
- `tests/one-line.mjs`：檢查首頁每句話都只占一行
- `tests/regression.mjs`：完整回歸測試，從開店、下單到後台，部署前後都要跑
- `docs/TEST-LOG.md`：每次測試的成功與失敗紀錄
- `scripts/deploy.sh`：部署到 Cloudflare，只上傳 21 個公開檔案

需要 Node.js 24.18 以上、Python 3，部署另需 `wrangler`。

## 已知限制

- 商店是暫存的，重新整理就會重來。
- 無法驗證真實付款與金流通知；刷卡與超商取貨尚未測試。
- 改版時請一併更新首頁上的版本號、安裝數與查詢日期。

## 已知限制

- 在 RY Tools 2026.12.2 版的程式裡，沒找到對 WooCommerce 區塊結帳的支援，所以示範商店使用傳統購物車與結帳頁。

## 授權

本專案自有的程式碼、文案與插畫採 [GPL-2.0-or-later](LICENSE)。

商店包內含的 WordPress 佈景主題、WooCommerce、RY Tools、字型與其他套件，依各自的授權條款。
