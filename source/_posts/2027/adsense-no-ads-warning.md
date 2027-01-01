---
title: "[實作筆記] AdSense 警告 4 個月沒有廣告，我怎麼查、怎麼修"
date: 2027/01/01 10:56:34
tags:
  - 實作筆記
---

## 前情提要

AdSense 後台跳出這段訊息：

> 您的網站已經至少 4 個月未顯示任何廣告。請務必於 2027年1月8日前在網站上刊登廣告，否則網站就需要再次進行審查。

看到的時候是 2026-12-31，只剩 8 天。

這篇記錄我怎麼查、怎麼修。

## 第一個嫌疑犯：Consent Mode

一開始我懷疑的是同意設定，因為 CookieYes 後台有一個錯誤：

```text
Error: Default consent not set
```

錯誤是真的。CookieYes 是由 GTM 載入的，等它設定預設同意時，頁面上的 GA 早就跑完了，而且還少了 `ad_user_data` 和 `ad_personalization` 兩個參數。

修法是在 `<head>` 最前面，先告訴 Google：訪客還沒選擇之前，一律當作「不同意」。

等他按了接受，CookieYes 再通知 Google 改成同意。

```js
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
  wait_for_update: 2000
});
```

但修之前 AI 就先提醒：**缺少預設同意，通常不會讓 AdSense 載不進來，修好了廣告也不一定會回來。**

這個提醒很重要。錯誤該修，但「有錯誤」和「它就是原因」是兩件事。

## 修好了，還是沒有廣告

部署後用瀏覽器實測：

| 檢查 | 結果 |
| --- | --- |
| 預設同意 | 第一個執行，早於 GTM 和 GA |
| 按下接受後 | 廣告相關欄位變成 `granted` |
| AdSense 程式 | 有載入 |
| 廣告請求 | 有送出 |
| 廣告 | 沒有，狀態是 `unfilled` |

都按了同意，請求也送出去了，還是沒有廣告。所以同意設定不是主因，往下一層找。

## 先分清楚是哪一種「沒有廣告」

畫面上都是空白，原因可能完全不同。打開文章頁，在瀏覽器的 Console 貼上：

```js
[...document.querySelectorAll('ins.adsbygoogle')].map(e => ({
  slot: e.dataset.adSlot,
  status: e.dataset.adStatus
}))
```

| 看到什麼 | 意思 | 往哪裡查 |
| --- | --- | --- |
| 空陣列 | 頁面上沒有任何廣告版位 | 程式有沒有載入、自動廣告有沒有開、有沒有放版位 |
| `status` 是 `unfilled` | 問過 Google 了，這次沒有廣告可放 | 網站審查、政策中心、版位 |
| `status` 是 `filled` | 有廣告 | 不用查 |

[`unfilled` 是 Google 官方的狀態值](https://support.google.com/adsense/answer/10762946?hl=en)，不是程式錯誤。看到它，就不用再回頭翻自己的程式碼了。

測試前記得關掉擋廣告的外掛，也不要點自己的廣告。

## 一個一個排除

接著到 AdSense 後台看：

- **網站審查**：已通過
- **ads.txt**：已偵測到
- **政策中心**：沒有問題
- **自動廣告**：已開啟

自動廣告是原本就開著，但是太影響閱讀了，我關掉了大部份的廣告版位。

我猜測這是收到警告的原因。

[自動廣告只在 Google 覺得成效會好的時候才放](https://support.google.com/adsense/answer/7037624?hl=en)

加上我給他的限制條件，可能極少機會才會投放。

## 換個做法：固定版位

後台剛好有一個 2015 年建立的 300x250 版位，直接拿來用，不用再建新的。

放在文章結尾、留言區之前，不打斷閱讀：

```html
<style>ins.adsbygoogle[data-ad-status="unfilled"] { display: none !important; }</style>
<div style="margin: 30px 0; text-align: center">
  <ins class="adsbygoogle"
    style="display:inline-block;width:300px;height:250px"
    data-ad-client="ca-pub-你的編號"
    data-ad-slot="你的版位編號"></ins>
  <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
</div>
```

第一行的 CSS 是為了沒有廣告的時候，版位自己收起來，不留一塊空白。

首頁和 404 頁沒有放，只放文章頁。

## 小結

上線後測試有看到廣告，但 AdSense 後台的警告沒有馬上消失

1. AdSense → 報表
2. 日期選「今天」
3. 看「曝光次數」，有「網站」或「廣告單元」的分類也一起看

有查到次數，暫時先結案

(fin)
