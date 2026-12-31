# Design: 移除 Gitalk，不再外露 OAuth 密鑰

**來源**：[marsen/Marsen.Backlog#428](https://github.com/marsen/Marsen.Backlog/issues/428) 的驗收條件（判級 `build`，不寫 spec）

| 編號 | 驗收條件 |
|---|---|
| AC-1 | 建置出來的網頁和 `main` 上的設定檔都沒有 `clientSecret` |
| AC-2 | 文章頁不再載入 Gitalk |
| AC-3 | 有替代留言方案的建議，寫明 Marsen 要手動做的步驟 |
| AC-4 | 現有 7 則留言有處理方式 |
| AC-5 | 列出 Marsen 要親自做的撤銷步驟和影響 |
| AC-6 | `npm run build` 通過，Disqus、Consent Mode 不受影響 |

## 內容

### 問題

Gitalk 是純前端套件，設計上就要把 OAuth App 的 `clientSecret` 放進網頁。換一組新密鑰一樣會外露，所以要整個拿掉。

### 做法

- `_config.yml`：刪掉整個 `gitalk` 區塊，不是改成 `enable: false`，否則密鑰還留在設定檔
- 刪掉 `gitalk.ejs`，`article.ejs` 不再引用。Disqus 和 LikeCoin 維持原樣
- `tools/build.sh`：建置後檢查網頁，出現 `clientSecret` 的值或載入 Gitalk 就讓建置失敗。PR 和部署都會跑這支腳本，之後不小心加回來會被擋下。只印檔名，不把密鑰印到 CI 紀錄
- 檢查只看 `.html` 檔，只認兩種寫法：`clientSecret` 後面接 40 碼十六進位的值、`<script>` 標籤載入 gitalk。文章內文提到 `clientSecret` 這個詞不會誤擋；其他檔案、其他密鑰不會被抓到，它不是通用的密鑰掃描

不改寫 git 歷史：歷史裡的密鑰靠撤銷失效。

### 替代方案比較

| 方案 | 要不要密鑰 | 留言放在哪 | 結論 |
|---|---|---|---|
| 只留 Disqus | 不用 | Disqus | **建議先這樣**。Gitalk 約 5 年半只有 7 則留言，其中別人寫的 2 則 |
| giscus | 不用，只放 repo、分類的名稱和 ID，都不是密鑰 | GitHub Discussions | 想要 GitHub 帳號留言時選這個 |
| utterances | 不用 | GitHub issue | 不選，沒有 Discussions 的分類和回覆串 |
| Gitalk 換新密鑰 | 要 | GitHub issue | 不可行，新密鑰一樣外露 |

#### 要上 giscus 時的步驟（選做，另開工作項）

1. 在 `marsen/marsen.github.io` 的 Settings → General → Features 勾選 Discussions。看到上方出現 Discussions 分頁就算完成
2. 在 Discussions 分頁的分類設定，新增一個 Announcement 類型的分類。分類清單看得到它就算完成
3. 到 <https://github.com/apps/giscus> 按 Install，選「Only select repositories」，只勾 `marsen.github.io`。Settings → Applications 看得到 giscus 就算完成
4. 到 <https://giscus.app> 填 repo，對應方式選 `pathname` 並開啟嚴格比對，選剛建的分類。頁面產生一段 `<script>` 就算完成，把它交給團隊放進模板

參考：[giscus README](https://github.com/giscus/giscus/blob/main/README.md)、[進階用法](https://github.com/giscus/giscus/blob/main/ADVANCED-USAGE.md)

### 現有 7 則留言

留在 `marsen/marsen.github.io` 的 issue，不搬移。作者和時間都不變；代價是文章頁不再顯示。

| issue | 文章 | 留言 |
|---|---|---|
| [#136](https://github.com/marsen/marsen.github.io/issues/136) | [ai-breezyvoice](https://blog.marsen.me/2025/02/17/2025/ai-breezyvoice/) | 2 則：他人 1、本人 1 |
| [#102](https://github.com/marsen/marsen.github.io/issues/102) | [websocket](https://blog.marsen.me/2023/08/07/2023/websocket/) | 3 則：他人 1、本人 2（內容重複） |
| [#84](https://github.com/marsen/marsen.github.io/issues/84) | [golang_di_WIRE_and_Goland_setting](https://blog.marsen.me/2022/09/05/2022/golang_di_WIRE_and_Goland_setting/) | 1 則：本人 |
| [#4](https://github.com/marsen/marsen.github.io/issues/4)（已關閉） | [book_tdd_by_example](https://blog.marsen.me/2021/05/24/2021/book_tdd_by_example/) | 1 則：本人，內容是測試 |

日後上 giscus，可以用 GitHub 的「Convert to discussion」把 #136、#102、#84 轉過去。標題要改成文章路徑；開嚴格比對還要在內文補 sha1 註記。這段沒有實測。

### 撤銷步驟（必做，由 Marsen 做）

現在就可以做，不用等合併。

1. GitHub 右上角頭像 → Settings → Developer settings → OAuth Apps，點 Gitalk 用的那個。用 `_config.yml` 的 `clientID` 比對（合併後從 git 歷史找）。頁面上的 Client ID 相同就是它
2. 看這一頁的 callback URL 和使用者數。callback URL 是 Blog 的網址才往下做；**是別的網站就先停下，不要刪**，刪了那個網站的登入會壞掉
3. 有「Revoke all user tokens」就先按它並確認。使用者數變成 0 就算完成（官方文件查不到這個按鈕的說明，以畫面為準）
4. 左側 Advanced → Delete application，最後按「Delete this OAuth Application」。不用產生新密鑰。OAuth Apps 清單裡沒有它就算完成
5. Settings → Applications → Authorized OAuth Apps。清單裡沒有它就算完成
6. Settings → Security log，看有沒有不認得的活動。Security log 只看得到最近 90 天，更早的查不到。先看 `oauth_access`、`oauth_authorization` 開頭的事件。沒有就算完成；有的話先改密碼、登出其他裝置

第 6 步要看，是因為 Gitalk 要求 `public_repo` 權限（可以寫公開的 repo），預設又透過第三方 proxy 換權杖，權杖可能經過別人的伺服器。

參考：[GitHub：刪除 OAuth App](https://docs.github.com/en/apps/oauth-apps/maintaining-oauth-apps/deleting-an-oauth-app)

撤銷後的影響：

- Gitalk 不能登入，也讀不到留言。這次改動上線前，文章頁的 Gitalk 區塊會顯示錯誤；文章和 Disqus 不受影響
- 登入過的人，對這個 App 的授權會失效（GitHub 的刪除說明沒有寫明，依 oauth.com 的說法）
- 既有 issue 和留言應該不受影響（官方文件沒有明文）
- 這個 repo 和 `marsen.github.io` 的 git 歷史仍看得到舊密鑰，但已經失效

## 任務

- [x] T1：移除 Gitalk 的設定和模板
  - 影響：`_config.yml`、`themes/landscape/layout/_partial/gitalk.ejs`、`themes/landscape/layout/_partial/article.ejs`
  - 驗證：在 `_config.yml` 和 `themes/` 搜尋 gitalk 沒有結果；`npm run build` 通過；前後比對 Disqus、LikeCoin、Consent Mode 的頁數不變
  - 對應：AC-1、AC-2、AC-6
- [x] T2：建置時檢查網頁沒有密鑰、沒有載入 Gitalk
  - 影響：`tools/build.sh`
  - 驗證：移除前套用檢查會失敗，移除後會通過
  - 對應：AC-1、AC-2
- [x] T3：寫明替代方案、留言處理、撤銷步驟
  - 影響：本文件、PR 說明
  - 驗證：每一步都有頁面、動作、完成的樣子；文件沒有密鑰值和 client ID
  - 對應：AC-3、AC-4、AC-5

### 產出前對照

- 未被任務負責的 AC：無
- 對不到 AC 的任務：無
- AC-1 的「`main` 上的設定檔」和線上頁面，要等 PR 合併、部署完才成立

## 待釐清

- [ ] 要不要上 giscus，由 Marsen 決定；不影響這次移除
