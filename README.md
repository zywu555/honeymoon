# 蜜月旅行手帳（Google 雲端硬碟版）

純靜態網頁，放在 GitHub Pages：https://zywu555.github.io/honeymoon/。建置出來的 `dist/`（`index.html`、字型檔、`sw.js`）只有版面、樣式、字型和程式，**不含**行程、姓名、航班、照片或雲端硬碟連結。

## 運作方式

- 用 Google 帳號登入（Google Identity Services token 流程，權限是 `drive.readonly`）。網頁會比對受邀名單，名單存的是 email 的 SHA-256，見 `src/config.js`。
- 登入後，從雲端硬碟「26 - 【AI 網站資料】/蜜月」讀取：
  - `行程.json`：行程、住宿、航班（`flights`）、時間軸（`timeline`）、網站文字（`site`）、清單和商品。
  - `私人資料.json`：旅客英文姓名、電子機票、Booking 和票券的雲端硬碟連結。
  - `新聞快照.json`：各城市的新聞快照。
  - `照片/`：行程照片和商品照片。`行程.json` 的 `asset` 欄位填照片的檔名。
- 誰能看資料，由雲端硬碟的分享設定決定。

## 離線與登入

- 登入後，Google 給的通行權杖（約 1 小時有效）會存在這台裝置的 localStorage，期間內重新整理不用再登入。用錯帳號會顯示「請改用受邀的 Google 帳號」和「換帳號登入」按鈕。
- 每次從雲端硬碟載入成功，行程、新聞快照和照片會存進這台裝置的 IndexedDB（`src/offline.js`）。之後沒網路、網路太慢（超過 15 秒）或還沒登入時，會先顯示存著的版本，上方有一行提示寫是什麼時候存的，並有「登入更新」按鈕。
- `sw.js`（service worker）把網頁本身和字型存在裝置上，所以沒網路也能重新整理。Google 的請求不經過它。
- 頁尾的「登出／清除資料」會清掉登入、存著的行程和照片、訂位代號。勾選清單不會清。

## 修改行程

直接編輯雲端硬碟裡的 `行程.json`，重新整理網頁就會更新，不用重新部署。

### 每天的額外連結（`days[].links`，可省略）

在 `行程.json` 某一天加上 `links`，連結會出現在那天「途中資訊」的「即將前往的交通」卡片：

```json
{
  "date": "2026-12-23",
  "links": [
    {"label": "WESTbahn", "url": "https://westbahn.at/en/", "kind": "車票"},
    {"flightTickets": true}
  ]
}
```

- `label`、`url`：按鈕文字和網址。`kind` 可省略，預設「車票」（決定按鈕顏色：車票、住宿、餐廳、活動）。
- `{"flightTickets": true}`：這天顯示電子機票按鈕和「登機與入境資訊」。
- 某天沒有 `links` 欄位時，網站會用程式裡原本那幾天的連結（依日期對應，見 `src/app.js` 的 `legacyDayLinks`）。寫 `"links": []` 代表那天不要額外連結。
- 活動連結（`events[].links`）也可以加 `"detail"`，例如 `"detail": "10:37–12:22"`，會顯示在「已購車票」按鈕上。

伴手禮和超商清單裡，雲端硬碟沒有照片的商品會改用網站內建的 Wikimedia Commons 照片（`src/souvenir-photos.json`、`assets/souvenirs/`，作者和授權見 `assets/souvenirs/CREDITS.md`）。雲端硬碟 `products` 有同名照片時，以雲端硬碟為準。

要加封面照：把照片上傳到 `照片/`，再在 `行程.json` 加上 `"coverPhoto": {"asset": "檔名.webp", "title": "說明"}`。

## 建置與預覽

```sh
npm run build     # 產生 dist/
npm run preview   # http://127.0.0.1:3000/
```

### 字型

網站只載入 `assets/fonts/Huninn-subset.woff2`（約 1.2 MB 的獨立檔案，瀏覽器和 sw.js 會快取）。它是用 `scripts/subset-font.py` 從完整的 `Huninn-Regular.ttf`（約 4.5 MB）裁出來的：Big5 常用繁體字、歐洲地名用的拉丁字母、標點，以及 `src/` 裡出現的所有字。行程裡少數罕用字會改用手機內建字型顯示。

改了 `src/` 的文字、用到新的字時，重新產生一次：

```sh
pip install fonttools brotli
python3 scripts/subset-font.py
```

本機測試時，要把 http://127.0.0.1:3000 加進 Google OAuth 的「已授權的 JavaScript 來源」。

## 設定

在 `src/config.js` 填入 Google OAuth 用戶端 ID（`clientId`）。

推到 main 後，`.github/workflows/pages.yml` 會建置並部署到 GitHub Pages。要先在 repo 設定裡把 Pages 的來源設成 GitHub Actions。

## 授權

Huninn 字型採 SIL Open Font License 1.1，見 `assets/fonts/OFL.txt`。
