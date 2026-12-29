# WP 沒事

[![測試](https://github.com/tonnychiulab/wpok/actions/workflows/test.yml/badge.svg)](https://github.com/tonnychiulab/wpok/actions/workflows/test.yml)
[![版本](https://img.shields.io/github/v/release/tonnychiulab/wpok?label=%E7%89%88%E6%9C%AC)](https://github.com/tonnychiulab/wpok/releases)
[![授權](https://img.shields.io/badge/%E6%8E%88%E6%AC%8A-GPL--2.0--or--later-blue)](LICENSE)

**點一下，就在瀏覽器裡開一間台南特產店。免安裝、免註冊。**

### 👉 [wpok.tonny.tw](https://wpok.tonny.tw)

[![首頁：兩個按鈕，逛商店並下單、看店家後台，下面是十八樣台南特產插畫](docs/images/home.png)](https://wpok.tonny.tw)

先當客人下單，再換你當老闆，到後台看剛才那張訂單。

這是一間完整的正體中文 WooCommerce 商店，用 [RY Tools](https://tw.wordpress.org/plugins/ry-woocommerce-tools/) 示範台灣電商。整間店都跑在你的瀏覽器裡，靠的是官方的 [WordPress Playground](https://developer.wordpress.org/playground/)。

| 逛商店 | 下單完成 |
|---|---|
| ![商店頁：海鹽、帆布書包、虱目魚鬆等商品](docs/images/shop.png) | ![已收到訂單，貨到付款，總計 1,630 元](docs/images/order.png) |
| **店家後台看訂單** | **RY Tools 設定** |
| ![WooCommerce 訂單列表，剛才的訂單處理中](docs/images/admin.png) | ![RY Tools 設定頁：綠界、藍新、統一、速買配](docs/images/rytools.png) |

商品、訂單與個人資料全部虛構。這是實驗性的示範專案，不是可直接拿去營業的商店。

## 內容

- `index.html`：首頁，嵌入 Playground 並載入商店內容包
- `worker.js`、`_headers`、`wrangler.jsonc`：Cloudflare 的傳送、標頭與部署設定
- `shops/`：每間店的店名、地址與商品（全部虛構），一間一個 JSON；目前 22 縣市都有，綠島、蘭嶼、小琉球另外開，共 25 間。選品原則：不賣酒、不賣野生動物製品、不寫療效、不把原住民族圖紋當商品
- `blueprints/`：安裝步驟、共用設定，以及依 `shops/` 佈置商店的 `stock.php`
- `assets/`：自繪的商品插畫、圖示與分享圖
- `scripts/build.sh`：產生 `dist/` 的兩個內容包：台南店，以及其他店共用、沒有商品的底包（WordPress 7.2、PHP 8.5、WooCommerce 11.4.1、RY Tools 2026.12.2）
- `scripts/art.py`、`scripts/art-webp.mjs`：產生商品插畫原稿，再轉成 WebP
- `scripts/plugins.sha256`：兩個外掛的指紋，打包前核對，不符就停
- `scripts/verify.mjs`：部署前核對檔案清單、商店包指紋，以及是否由目前的原始檔打包
- `scripts/serve.py`：本機測試，開 <http://localhost:8787/>
- `scripts/deploy.sh`：核對、跑完下列測試，全過才部署到 Cloudflare
- `tests/one-line.mjs`：檢查首頁每句話都只占一行
- `tests/switch.mjs`：切頁順序、斷線與逾時，用假的 Playground，不需下載商店
- `tests/regression.mjs`：完整回歸測試，從開店、下單到後台；網址加 `?shop=` 可測別間店；加 `EARLY=1` 改測夠力桌機先開店
- `tests/shipping.mjs`：本島、離島運費與免運門檻
- `tests/fixtures/demo.json`：只在本機開得到的測試店（`?shop=demo`），驗證共用底包
- `docs/TEST-LOG.md`：每次測試的成功與失敗紀錄
- `docs/reviews/`：老師的審查報告

## 從頭跑一次

需要 Linux 或 WSL、Node.js 24.18 以上、Python 3、curl，部署另需 `wrangler`。`dist/` 不在 Git 裡，第一次要先打包。

測試需要 Chromium 與 `playwright-core`，裝在專案外面即可：

```bash
npm install --prefix ~/wpok-tools playwright-core@1.65.1
~/wpok-tools/node_modules/.bin/playwright-core install chromium   # 會印出安裝位置
```

```bash
bash scripts/build.sh          # 只打包有變動的，全做約 5 分鐘；可指定 base 或 tainan，其他店不必打包
python3 scripts/serve.py       # 開 http://localhost:8787/

export PLAYWRIGHT=~/wpok-tools/node_modules/playwright-core/index.mjs
export CHROME=<上面印出的位置裡的 chrome 執行檔>
node tests/one-line.mjs
node tests/switch.mjs
node tests/regression.mjs      # 需要 serve.py 正在執行，下一行也是
node tests/shipping.mjs

bash scripts/deploy.sh --dry-run   # 先關掉 serve.py；只檢查不上傳
```

## 已知限制

- 開店仍要十幾秒，等待時先顯示商品型錄（只能看，店開了才能買）。
- 商店是暫存的，重新整理就會重來。
- 運費是虛構的：本島 100 元、滿 1,000 免運；離島 200 元、滿 2,000 免運。離島只看郵遞區號（澎湖、金門、馬祖、小琉球、綠島、蘭嶼），不看地址文字。
- 打包工具偶爾會匯出壞掉的資料庫，原因未明；`build.sh` 會檢查並自動重做一次。
- 無法驗證真實付款與金流通知；刷卡與超商取貨尚未測試。綠界預設為測試模式，但後台可以改，請勿填入真實金鑰。
- 在 RY Tools 2026.12.2 版的程式裡，沒找到對 WooCommerce 區塊結帳的支援，所以示範商店使用傳統購物車與結帳頁。
- 為了縮小下載量，商店包沒有帶替代字型、斜體與版面範本示意圖。在後台換用 Archivo、Besley、STIX Two Text 等字型，或插入那些範本，會缺檔。
- 執行時使用官方 Playground 的線上版本，沒有鎖定版本；官方改版可能影響本站。
- 打包時核對了兩個外掛的指紋；WordPress 本體、翻譯檔與打包工具的相依套件只靠 HTTPS，沒有另外核對，所以每次打包的結果不會逐位元相同。
- 首頁的下載量（約 22 MB）是量測與推算的約數，會隨 Playground 改版變動。
- 偶爾會「下單後切不到後台」（早期 107 次測試中 2 次；後來電腦很忙時又發生 2 次），根本原因仍未明。v1.0.0 還會誤以為已經到了而取消重試，v1.0.1 已修正：15 秒沒到會自動再切一次，再失敗會提示重按。
- 佈景主題的換頁動畫會讓 Chrome 159 在送出訂單時整頁當掉，所以示範商店把它關掉了。
- 改版時請一併更新首頁上的版本號、安裝數與查詢日期。

## 老師審查

程式由 Claude 撰寫，再請其他模型當老師唯讀審查。老師的意見逐條查證後才修改，報告原文保留。

### 第一次：Codex（2026-12-27）

[報告全文](docs/reviews/2026-12-27-codex-1.md)。老師的結論：可以公開原始碼，但當時還不能當成穩定的完成品。

| # | 老師指出的問題 | 核對 | 處理 |
|---:|---|---|---|
| 1 | 切頁不以最後一次操作為準，舊事件會消耗重試 | 前者在真實瀏覽器重現；後者由測試重現 | 新要求取代舊要求；只有逾時才重試，再失敗就明說 |
| 2 | 搜尋結果頁、訂單編輯頁被誤認為目的頁 | 搜尋頁在真實瀏覽器重現；編輯頁由測試重現 | 改為解析網址後判斷 |
| 3 | 下載失敗後可能一直停在等待畫面 | 由測試重現 | 任一邊失敗就報錯；商店包下載停住 30 秒，或開店總共超過 5 分鐘即逾時，可重按。開店 30 秒沒進展會出現「重開一次」，不會自動重開 |
| 4 | 外掛沒有核對指紋，執行期版本未固定 | 成立 | 外掛已核對指紋；Playground 浮動版本列為已知限制 |
| 5 | 「鎖在測試模式」其實沒有鎖 | 屬實，影響低 | 更正註解並列為已知限制 |
| 6 | 更新網站時舊商店包立刻消失 | 成立 | 保留前一版；遇到 404 會重拿清單，最多試 3 次 |
| 7 | 部署只數檔案，不驗內容 | 成立 | 部署前核對指紋、大小與來源，並對同一批檔案跑測試 |
| 8 | 本機伺服器把 404 標成快取一年 | 重現 | 只有成功回應才加標頭 |
| 9 | 瘦身後有 10 個字型檔缺檔 | 屬實，是為了縮小下載量的取捨 | 維持現狀，寫入已知限制與首頁 |
| 10 | 回歸測試的檢查太寬鬆 | 成立；但有千分位的 1,000 元運費其實會被擋下 | 真的按加購按鈕，精確核對運費、訂單編號、總額與付款方式 |
| 11 | 測試跑 0 次也算通過 | 重現 | 次數不合法就報錯 |
| 12 | 文件不夠精確 | 成立 | 重寫本文件，並修正首頁說法 |

### 第二次：Codex 複審（2026-12-27）

[報告全文](docs/reviews/2026-12-27-codex-2.md)。老師的結論：可以用「實驗性示範」公開；但第一次的修正還不完整，要再改才能上線。以下修正在上線前完成。

| 老師指出的問題 | 核對 | 處理 |
|---|---|---|
| 失敗的舊啟動恢復後，會用到重試的新畫面 | 由測試重現 | 每次啟動綁定自己的畫面，放棄後就停 |
| 同目標的舊事件會讓新要求提前結束 | 由測試重現；真實瀏覽器是否會發生未知 | 到達後 3 秒內若被舊的切頁蓋掉，就再切回來 |
| 只有參數相同的別頁也算到達 | 由測試重現 | 一併核對後台路徑 |
| 打包途中改檔，指紋會記錯 | 成立 | 打包前後各算一次，不同就停 |
| 壞掉的 ZIP 可能通過部署檢查 | 成立 | 新舊兩包都逐檔解開核對 CRC |
| 保留的是上次打包，不一定是上次上線的版本 | 成立 | 上線後記下版本，下次打包保留那一包 |
| 訂單測試沒有逐項核對商品 | 成立 | 逐項比對品名、數量與小計 |
| 兩支測試讀的不是部署的那份首頁 | 成立 | 部署時改讀同一份 |
| 打包工具的相依套件、Playground 版本沒有鎖定 | 成立 | 維持現狀，列為已知限制 |

### 第三次：Codex（2026-12-27）

[報告全文](docs/reviews/2026-12-27-codex-3.md)。老師的結論：線上版本可以繼續作為實驗性示範，但切頁問題還不能算修好。以下修正收在 v1.0.1，尚未再送老師複審。

| 問題 | 核對 | 處理 |
|---|---|---|
| 切頁競態只縮小時間窗，沒有根治 | 由測試重現 | 等官方回報載入完成，再核對實際網址 |
| 假的 Playground 不能代表真實切頁 | 成立 | 改為照官方程式的行為模擬 |
| 部署紀錄可能記錯版本 | 成立 | 改從實際部署的檔案記錄 |
| 學生查證時自己發現：已在該頁再按一次，會重新載入並誤報「沒切過去」 | 在正式站重現，是第一次審查後的修正造成的 | 同上，已在真實瀏覽器確認修好 |
| 學生查證時自己發現：頁面忙到沒回應時，官方會先回報要去的網址，因而誤判已到達、取消重試 | 由測試重現 | 同上 |
| 猜測：WooCommerce 背景排程拖住後台 | 對照實驗各 4 次，開關沒有差別，不成立 | 不改 |

## 授權

本專案自有的程式碼、文案與插畫採 [GPL-2.0-or-later](LICENSE)。

商店包內含 WooCommerce、RY Tools、佈景主題與字型，依各自的授權，見 [THIRD-PARTY.md](THIRD-PARTY.md)。

想回報問題或參與，見 [CONTRIBUTING.md](CONTRIBUTING.md)；安全性問題見 [SECURITY.md](SECURITY.md)。
