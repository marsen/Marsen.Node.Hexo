# Design: 留言系統換成 giscus，並搬移舊留言

**來源**：[marsen/Marsen.Backlog#429](https://github.com/marsen/Marsen.Backlog/issues/429) 的驗收條件（判級 `build`，不寫 spec）

| 編號 | 驗收條件 |
|---|---|
| AC-1 | 文章頁顯示 giscus，可以用 GitHub 帳號留言 |
| AC-2 | 要搬的舊留言出現在對應文章的 giscus 留言區，逐篇核對過 |
| AC-3 | Gitalk 的留言保留原作者和日期；Disqus 的留言註明原作者、日期和「從 Disqus 搬移」 |
| AC-4 | Marsen 自己的測試留言不搬。不搬的逐則列出原文和理由 |
| AC-5 | Disqus 有匯出備份，備份檔不放進公開專案 |
| AC-6 | 新留言區確認正常、留言搬完後，才移除 Disqus |
| AC-7 | `npm run build` 通過，Consent Mode 和 CookieYes 不受影響 |

**AC-4 已被取代**：Marsen 在 2027-01-01 看過全部 19 則原文後決定「全搬吧」，所以測試留言也搬，沒有不搬的留言。上表保留工作項的原文。

補充的條件：giscus 設定沒填時不輸出、建置照常；重跑搬移腳本不會重複貼；試跑清單不含 email 和 IP，也不寫入。

## 內容

### 分成兩個 PR

| PR | 內容 | 合併後 |
|---|---|---|
| 第一個（本次） | giscus 模板和開關、搬移腳本、本文件 | 線上沒有變化。開關關著，Disqus 照常 |
| 第二個 | 移除 Disqus 和搬移腳本 | 只剩 giscus。留言搬完、確認正常後才做 |

### giscus 設定

- 留言放在 `marsen/marsen.github.io` 的 Discussions，用內建分類 `Announcements`。這個分類只有管理者和 giscus 能開新討論，讀者可以留言和回覆
- `_config.yml` 的 `giscus.category_id` 是開關：留空就不輸出；填了但缺其他欄位時建置失敗
- 檢查寫在主題的 `before_generate`，不寫在模板。實測模板丟錯時，`hexo generate` 只印錯誤、產出空白頁，exit code 仍是 0
- 設定值都會出現在公開網頁上，不是密鑰

### 文章怎麼對應到討論

用 `specific` 加嚴格比對，`data-term` 是文章的 slug，不含日期，例如 `2023/websocket`。404 頁用 `404.html`。有留言區的頁面共 399 頁：398 篇文章和 404 頁。

不用 `pathname`：線上用 UTC 建置、本機用台北時區，64 篇的網址日期差一天，會對到不同的討論。不用 `title`：改文章標題就會斷。

嚴格比對時，giscus 是拿 `data-term` 的 sha1 去搜討論的**內文**，所以搬過去的討論都要有 `<!-- sha1: … -->`。

### 搬移

| 來源 | 搬 | 不搬 | 做法 |
|---|---|---|---|
| Gitalk | 7 | 0 | Marsen 在網頁把 #4、#84、#102、#136 轉成 Discussion（沒有 API），腳本再補標題和 sha1。作者和日期由 GitHub 保留 |
| Disqus | 12 | 0 | 腳本貼到對應的討論，第一行寫 `從 Disqus 搬移｜原作者：○○｜日期（台北時間）` |

19 則全搬，包含這些原本不搬或要另外決定的：

| 來源 | 作者、日期 | 原文 | 搬到 |
|---|---|---|---|
| Gitalk #4 | marsen，2021-06-02 | gitalk test | `2021/book_tdd_by_example` |
| Gitalk #102 | marsen，2023-09-02 | 感謝提醒🥇 ，已修正（重複的一則） | `2023/websocket` |
| Disqus | Marsen Lin，2018-10-12 | 廢到笑 | `2018/docker_error` |
| Disqus | Marsen Lin，2022-01-13 | comments test | `2022/comfortable_zone` |
| Disqus，404 頁 | 李禹叡，2022-04-01 | 文章連結點進來來都變 404 | `404.html` |
| Disqus，404 頁 | Marsen Lin，2022-04-06 | 這裡本來就是 404 的頁面喔 | `404.html`，回覆第一則 |
| Disqus，404 頁 | 李禹叡，2022-04-06 | 我測試的情況是 到你 blog 首頁隨便點一篇文章都會到 404 那裡 | `404.html`，回覆第一則 |
| Disqus，404 頁 | Marsen Lin，2022-04-06 | 看起來設定有動到，重新上了一版，瀏覽器可能會有短暫的快取 感謝提醒 | `404.html`，回覆第一則 |

404 頁在 Disqus 是一則接一則的回覆，共四層。GitHub 只有兩層，所以後三則都掛在第一則下面，順序不變。

腳本 `tools/migrate-comments/`：

- 預設只列清單。寫入要同時有 `--write` 和 `--export <匯出檔>`，而且 Discussions 已開、四個 issue 已轉換、每則都看過、都對得到頁面。少一項就不寫
- 舊網址去掉日期後，和部署 repo 的檔案清單比對，剛好一筆才搬，不猜。404 頁用檔名 `404.html` 對應
- 每則留言藏 `<!-- disqus:編號 -->`。寫之前先列出分類裡全部的討論、留言和回覆，貼過的跳過。中途失敗就停，重跑會接續。最後重讀一次，確認每則剛好一份
- 匯出檔裡沒看過的留言標「新的，要人看過」，並擋下寫入
- 匯出檔的 email、IP、帳號、個人頁不會讀進資料；匯出檔放在專案裡時拒絕執行，檔名樣式也加進 `.gitignore`
- `@名稱` 和 `#數字` 用空註解隔開，不會通知到人或連到 issue。實測 GitHub 認不得 `\@`，加反斜線沒有用
- GitHub 只有兩層回覆，更深的掛到最上層那則

搬過去的 Disqus 留言，GitHub 上的發文者是 Marsen、時間是搬移當天，原作者和日期看第一行。`ai-breezyvoice` 的 Disqus 留言會排在 Gitalk 之後。

### 隱私影響

- giscus 不用 cookie。讀者登入後，才在瀏覽器的 localStorage 存加密的權杖
- 打開文章頁就會連到 giscus.app，讀者的 IP 會傳給 giscus.app 和 GitHub，不等 CookieYes 的同意
- CookieYes 後台不用改：封鎖清單只有 `google.com`、`disqus.com`、`doubleclick.net`
- `client.js` 是第三方 script，由 giscus.app 提供，內容可能更新，沒有鎖版本。Disqus 也是一樣的情況
- giscus App 的權限是讀寫 Discussions 和讀取 repo 基本資料，只裝在 `marsen.github.io`

### 和 PR #137（移除 LikeCoin）的衝突

#137 在 2026-12-31 先合併了，已併入本分支，沒有衝突。giscus 自成一段，和 #137 改的行隔開，也沒動 `after-footer.ejs`。

### 順序

1. 合併第一個 PR。任何時候都可以，不用等 Marsen 的步驟，反過來也是
2. Marsen 做完「給 Marsen 的步驟」
3. 團隊查分類 ID，用匯出檔試跑，把清單給 Marsen 看
4. Marsen 說可以，團隊才執行寫入
5. 本機逐篇核對
6. 分類 ID 填進 `_config.yml` 並合併。giscus 和 Disqus 同時顯示。Marsen 用 GitHub 帳號留一則測試
7. 再比一次 Disqus 留言編號，有新的就補搬
8. 合併第二個 PR

#### 準備

指令都在 `/tmp` 另開的一份執行，不動主工作目錄（hexo 會改 `package.json`）。需要 `gh auth status` 顯示已登入。第一個 PR 合併後，拿掉 `-b feat/429-giscus`。

```bash
git clone -b feat/429-giscus https://github.com/marsen/Marsen.Node.Hexo.git /tmp/blog-429
cd /tmp/blog-429 && npm ci
```

以下都在這個資料夾、同一個終端機執行。全部做完後用 `rm -rf /tmp/blog-429` 清掉。

#### 第 3 步：查分類 ID、試跑

```bash
CATEGORY_ID=$(gh api graphql -f query='{repository(owner:"marsen",name:"marsen.github.io"){discussionCategories(first:100){nodes{id name}}}}' --jq '.data.repository.discussionCategories.nodes[]|select(.name=="Announcements")|.id'); echo "$CATEGORY_ID"
```

印出 `DIC_` 開頭的一串就對了。空白代表 Discussions 還沒開。

```bash
EXPORT=~/Downloads/匯出檔的檔名.xml
node tools/migrate-comments/index.mjs --export "$EXPORT" > /tmp/dry-run-429.md; open /tmp/dry-run-429.md
```

清單的「寫入前還缺什麼」是「沒有」，才給 Marsen 看。清單有「新的」，照第 7 步的 1～3 處理。

#### 第 4 步：寫入

**只有 Marsen 看過清單、說可以之後才能跑。**

```bash
node tools/migrate-comments/index.mjs --export "$EXPORT" --write
```

最後一行是「核對完成」就對了。中途失敗時，看完錯誤再跑同一行，會從沒完成的地方接續。

#### 第 5 步：本機逐篇核對

```bash
echo "$CATEGORY_ID"
printf 'giscus:\n  category_id: %s\n' "$CATEGORY_ID" > demo.yml
TZ=UTC npx hexo server -p 4429 --config _config.yml,demo.yml
```

第一行要印出 `DIC_` 開頭的值。空白就重跑第 3 步的查詢。`demo.yml` 不要提交。用 `TZ=UTC` 啟動，路徑才會和線上相同。按 Ctrl+C 停止。

| 本機網址（線上是 `https://blog.marsen.me` 加同樣的路徑） | 應有則數 |
|---|---|
| <http://localhost:4429/2021/05/24/2021/book_tdd_by_example/> | 1 |
| <http://localhost:4429/2022/09/05/2022/golang_di_WIRE_and_Goland_setting/> | 1 |
| <http://localhost:4429/2023/08/07/2023/websocket/> | 3 |
| <http://localhost:4429/2025/02/17/2025/ai-breezyvoice/> | 4 |
| <http://localhost:4429/2018/01/03/2018/coding_standard_and_coding_style_and_principle/> | 1 |
| <http://localhost:4429/2018/10/12/2018/docker_error/> | 1 |
| <http://localhost:4429/2019/04/12/2019/csproj_content_none/> | 2（第二則是回覆） |
| <http://localhost:4429/2018/11/25/2018/colorfull_cmder/> | 1 |
| <http://localhost:4429/2022/01/13/2022/comfortable_zone/> | 1 |
| <http://localhost:4429/404.html> | 4（後三則是第一則的回覆） |

共 10 頁、19 則。

捲到文章下方，等幾秒讓 giscus 載入。每一則都和試跑清單的原文比對文字、作者、日期。Disqus 搬來的看第一行的作者和日期。

留言沒出現時：

1. 到 [Announcements](https://github.com/marsen/marsen.github.io/discussions/categories/announcements) 看討論在不在。不在就重跑第 4 步的指令
2. 討論在，但 giscus 沒顯示：是 [GitHub 的搜尋索引問題](https://github.com/giscus/giscus/discussions/1733)。照 giscus 作者的方法，把那個討論關閉再重開，過幾分鐘重新整理
3. 還是沒有就停在這裡，不做第 6 步。這時候開啟，讀者一留言就會多開一個討論

#### 第 6 步：開啟

先確認分類 ID 還在。空白就重跑第 3 步的查詢，再往下做：

```bash
echo "$CATEGORY_ID"
```

第一個 PR 已合併，開新分支，推送後再開 PR（先還原 hexo 改過的 `package.json`）：

```bash
git restore package.json && git fetch origin main && git switch -c chore/429-enable-giscus origin/main
sed -i '' "s/^  category_id:.*/  category_id: $CATEGORY_ID/" _config.yml
git add _config.yml && git commit -m "chore: 開啟 giscus" && git push -u origin chore/429-enable-giscus
```

第一個 PR 還沒合併，直接提交到它的分支：

```bash
sed -i '' "s/^  category_id:.*/  category_id: $CATEGORY_ID/" _config.yml
git add _config.yml && git commit -m "chore: 開啟 giscus" && git push origin feat/429-giscus
```

合併前用 `git show` 檢查：`category_id` 是 `DIC_` 開頭的值，而且只有這一行不同。

#### 第 7 步：移除 Disqus 前再比一次

```bash
node tools/migrate-comments/index.mjs | head -12
```

這行讀公開的 Disqus，不用匯出檔。「新的 0」就可以做第 8 步。不是 0 時：

1. 請 Marsen 看過新留言，並重新匯出
2. 內文有 `$…$`、`:文字:` 或行首四格空白時，GitHub 會改變顯示。先改 `format.mjs` 並補測試
3. 把留言編號加進 `reviewed.mjs`，同時改 `plan.test.mjs` 寫死的「Disqus 12 則」，跑 `npm test`
4. 用新的匯出檔重做第 3～5 步。搬過的會跳過

### 退回

| 時間點 | 怎麼做 |
|---|---|
| 第二個 PR 合併前 | 清空 `category_id` 再部署，Disqus 還在 |
| 第二個 PR 合併後 | 先還原第二個 PR，再清空 `category_id`。只清空的話，網站會沒有留言區 |
| 寫錯的留言 | 在 GitHub 網頁手動刪除，腳本沒有刪除功能 |

Disqus 的帳號和資料先不刪。

### 給 Marsen 的步驟

現在就可以做，不用等合併。以下畫面都沒有實際看過，依官方說明寫。

1. **匯出 Disqus**（要等信，先做）
   - 打開 <https://marsenlin.disqus.com/admin/discussions/export/>，按 Export
   - 收到信後下載，解壓縮成 `.xml`，放在 `~/Downloads`。不要放進任何專案，裡面有留言者的 email 和 IP
   - 完成：`~/Downloads` 有一個 `.xml` 檔
   - [官方說明](https://help.disqus.com/en/articles/1717164-comments-export)：Admin → Community → Export。連結打不開時從這裡進去
2. **開啟 Discussions**
   - 打開 <https://github.com/marsen/marsen.github.io/settings>，往下到 Features，勾選 Discussions
   - 出現「Set up discussions」和歡迎文的編輯畫面時，直接按 Start discussion 即可，不影響搬移
   - 完成：<https://github.com/marsen/marsen.github.io/discussions> 打得開，左邊分類有 Announcements
   - [官方說明](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/enabling-or-disabling-github-discussions-for-a-repository)
3. **安裝 giscus App**
   - 打開 <https://github.com/apps/giscus/installations/new>，選 marsen，再選「Only select repositories」，只勾 `marsen.github.io`，按 Install
   - 完成：<https://github.com/settings/installations> 看得到 giscus，點 Configure 只有 `marsen.github.io`
4. **把四個 issue 轉成 Discussion**（要先做完第 2 步）
   - 分別打開 [#4](https://github.com/marsen/marsen.github.io/issues/4)、[#84](https://github.com/marsen/marsen.github.io/issues/84)、[#102](https://github.com/marsen/marsen.github.io/issues/102)、[#136](https://github.com/marsen/marsen.github.io/issues/136)
   - 右側最下面按「Convert to discussion」，分類選 Announcements，按「I understand, convert this issue to a discussion」
   - #4 現在是已關閉的狀態，不影響搬移。看不到「Convert to discussion」時，先按下方的 Reopen issue 再轉
   - 標題不用改，腳本會改
   - 完成：<https://github.com/marsen/marsen.github.io/discussions/categories/announcements> 看得到這四個討論，留言的作者和日期和原本一樣
   - [官方說明](https://docs.github.com/en/discussions/managing-discussions-for-your-community/moderating-discussions#converting-an-issue-to-a-discussion)

做完跟團隊說一聲，並告訴團隊匯出檔的檔名。

**之後還要做**：

- 看搬移清單，沒問題就回「可以」。團隊收到才會寫入
- 合併 PR：這個 PR、開啟 giscus 的 PR、移除 Disqus 的 PR
- giscus 開啟後，用 GitHub 帳號在一篇文章留一則測試留言。確認看得到就可以刪掉
- 移除 Disqus 前如果有新的 Disqus 留言，再匯出一次。沒有就不用

### 第二個 PR：移除 Disqus

| 檔案 | 改什麼 |
|---|---|
| `themes/landscape/layout/_partial/disqus.ejs` | 刪除 |
| `themes/landscape/layout/_partial/after-footer.ejs` | 刪除引用 disqus 的那行 |
| `themes/landscape/layout/_partial/article.ejs` | 刪除 `<section id="comments">` 整段；「留言」連結的條件改看 giscus，連到 `#giscus-comments` |
| `_config.yml` | 刪除 `disqus_shortname` |
| `tools/migrate-comments/`、`package.json`、`package-lock.json` | 刪除腳本和 `htmlparser2`。`test` script 要留著，換成不做事的指令（憲章規定每個專案都要有） |

## 任務

- [x] T1：giscus 模板和開關
  - 影響：`_config.yml`、`article.ejs`、`giscus.ejs`、`themes/landscape/scripts/giscus.js`
  - 驗證：留空時和 `main` 的建置結果相同；填了時 399 頁的 `data-term` 都正確，UTC 和台北相同；缺欄位時建置失敗
  - 對應：AC-1、AC-7
- [x] T2：搬移腳本和測試
  - 影響：`tools/migrate-comments/`、`package.json`、`package-lock.json`、`.gitignore`
  - 驗證：`npm test`；試跑列出 19 則，前後 `marsen.github.io` 沒有變化
  - 對應：AC-2、AC-3、AC-4、AC-5
- [ ] T3：Marsen 的步驟
  - 影響：GitHub 和 Disqus 的後台
  - 驗證：每步的「完成」
  - 對應：AC-1、AC-3、AC-5
- [ ] T4：寫入、逐篇核對、填分類 ID（順序第 3～7 步）
  - 影響：`marsen.github.io` 的 Discussions、`_config.yml`
  - 驗證：腳本最後的核對通過；第 5 步的 10 頁則數和內容都對
  - 對應：AC-1、AC-2、AC-3
- [ ] T5：移除 Disqus（第二個 PR）
  - 影響：見上表
  - 驗證：網頁沒有 `disqus`；建置通過；Consent Mode 的頁數不變
  - 對應：AC-6、AC-7

### 產出前對照

- 未被任務負責的 AC：無
- 對不到 AC 的任務：無

## 待釐清

無。#102 重複的那則保留（Marsen 2027-01-01 決定全搬）
