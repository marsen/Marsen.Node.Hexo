---
title: "[實作筆記] 留言系統汰換 --- 用 Giscus 取代 Gitalk 與 Disqus"
date: 2026/12/31 17:56:18
tags:
  - 工具筆記
---

## 前情提要

這個部落格用 Gitalk 當留言板好幾年了，最近 AI 工具提醒，

才發現它設計上會把 OAuth App 的密鑰（`clientSecret`）放在每一篇文章的網頁裡。

密鑰外露不會讓人直接登入你的帳號，但 Gitalk 登入時會要求讀寫你所有公開 repo 的權限。

這份權限一旦落到別人手上，被改的就不只是留言，還可能是你的程式碼。

**還在用 Gitalk 1.x 的人，建議拿掉，並且刪除它用的 OAuth App。只換一組新密鑰沒有用。**

如果你只是用 GitHub 帳號在別人的 Gitalk 留過言，可以直接跳到〈留過言的人〉。

## 問題在哪

我請 AI 檢查了 npm 上 `gitalk` 套件最新版 1.8.0 的原始碼：

| 項目 | 1.8.0 的做法 | 影響 |
| --- | --- | --- |
| 密鑰 | 純前端套件，`clientSecret` 直接寫進網頁 | 任何人打開網頁原始碼都看得到 |
| 權限 | 登入時要求 `public_repo` | 不只能留言，還能讀寫你所有的公開 repo |
| 換 token | 預設經過第三方代理 `cors-anywhere.azm.workers.dev` | 密鑰和 token 都會經過一台你不認識的伺服器 |
| 存 token | 放在瀏覽器的 localStorage，鍵名 `GT_ACCESS_TOKEN` | 同一個網站上的其他腳本也讀得到 |

以這個部落格來說，有 399 個頁面帶著密鑰（398 篇文章，加上 404 頁）。Hexo 的設定檔放在公開專案，那裡也看得到。

[GitHub 的文件](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/best-practices-for-creating-an-oauth-app)要求盡可能安全地存放密鑰，也承認純前端的 App 藏不住，建議搭配 PKCE 補強。Gitalk 1.x 沒有用 PKCE，還把換 token 的請求交給第三方代理。

## 影響範圍

- **只看文章、沒登入過的人**：不受影響

- **登入過 Gitalk 的人**：密鑰外露，不等於帳號被盜。光有密鑰不能登入別人的帳號，還要拿到那個人的 token 或登入授權碼

問題是密鑰本來是一道防線，現在這道防線不存在了。加上 `public_repo` 的權限不小，token 一旦外流，影響的不只是留言。

我沒有去查證實際的受害案例，這篇談的是設計上的風險。

有風險所以要處理。

## 為什麼換密鑰沒有用

一般密鑰外洩，標準做法是換一組新的。

但 Gitalk 1.x 需要密鑰才能運作，新的密鑰一樣會輸出到網頁。部署完的那一刻，它又公開了。

所以要拿掉的是 Gitalk 1.x 本身，不是那一組密鑰。

## Gitalk 還有在維護嗎

專案還在動，但 1.x 已經結束了。

官方在 [1.8.1 的發佈說明](https://github.com/gitalk/gitalk/releases/tag/v1.8.1)寫明，這是 1.x 的最後一版，之後不再修 bug，也不再有安全更新，請大家改用 2.x。

- npm 上的 `gitalk` 停在 1.8.0，2022-08-21 發佈
- GitHub 上有 1.8.1（2026-10-16），我請 AI 檢查了原始碼，密鑰、權限、代理的做法都沒變，而且這一版沒有發到 npm
- 2.0 還在 beta（2.0.0-beta.2，2026-10-18），換了套件名稱叫 `@aifire/gitalk`。照[官方說明](https://github.com/gitalk/gitalk)，密鑰改放在你自己部署的代理，不再進網頁

也就是說，1.x 的這個問題等不到更新了。想留在 Gitalk 要改用 2.0，並且重新建 GitHub App、自己部署代理。我沒有實際試過 2.0。

## 刪除 Gitalk

### 撤銷自己的授權

```text
GitHub → Settings → Applications → Authorized OAuth Apps
```

找到 Gitalk 用的那個 App，點右邊的「⋯」→ Revoke。

### 移除 Gitalk，重新部署

Hexo 通常要改這幾個地方，實際檔名看你的主題：

- `_config.yml` 或主題設定檔裡的 `gitalk` 區塊：**整段刪掉**，不要只改成 `enable: false`，不然密鑰還留在設定檔
- 主題裡載入 Gitalk 的模板
- 引用這個模板的地方

改完先在本機確認產出的網頁沒有殘留：

```bash
npx hexo clean && npx hexo generate
grep -rliE 'client_?secret' public
```

不同主題的寫法不一樣，有的是 `clientSecret`，有的是 `client_secret`（例如 NexT），所以兩種都找。

第二個指令沒有列出任何檔案就對了。

### 刪除整個 OAuth App

這一步最重要。網站移除之後，git 歷史、網頁快取裡都還可能留著舊密鑰，刪掉 App 才能讓它作廢。

```text
GitHub → Settings → Developer settings → OAuth Apps → 選 Gitalk 用的 App
→ Advanced → Delete application → Delete this OAuth Application
```

刪之前先看一下 callback URL，確認沒有別的網站共用同一個 App。

刪掉之後，[其他人對這個 App 的授權也會一起撤銷](https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/migrating-oauth-apps-to-github-apps#7-delete-your-old-oauth-app)。

不想刪 App 的話，也可以產生一組新密鑰、刪掉舊的，再按「Revoke all user tokens」撤銷所有授權。

前提是網站已經移除 Gitalk，而且新密鑰不要放到任何地方，這樣才不會又外流。

順序想反過來也可以：先刪 App，密鑰更快作廢，代價是新版部署前，文章頁的 Gitalk 區塊會壞掉。

## 留過言的人

你不用等站長處理，自己就能撤銷：

1. 打開 GitHub → Settings → Applications → [Authorized OAuth Apps](https://github.com/settings/applications)
2. 找到那個網站的 Gitalk App，名稱是站長取的，不一定叫 Gitalk
3. 點右邊的「⋯」→ Revoke

撤銷授權後，[這個 App 拿到的 token 會一起失效](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation)。

不放心的話，再到 Settings → Security log 看有沒有不認得的活動（只看得到最近 90 天）。

順便看看清單裡其他的 App，不認得、很久沒用的都可以撤銷。

## 要換成什麼

| 方案 | 網頁要放密鑰嗎 | 留言存在哪 | 備註 |
| --- | --- | --- | --- |
| [giscus](https://giscus.app) | 不用 | GitHub Discussions | 想保留 GitHub 帳號留言，優先選這個 |
| [utterances](https://github.com/utterance/utterances) | 不用 | GitHub Issues | 專案最後更動是 2024-08，主分支最後的 commit 是 2022-02 |
| Gitalk 2.0 | 不用 | GitHub Discussions 或 Issues | 還在 beta，要自己部署代理 |
| Disqus | 不用 | Disqus | 不需要 GitHub 帳號 |

舊留言不會不見，它們本來就存在 GitHub 的 issue 裡。要搬到 giscus，可以[把 issue 轉成 discussion](https://github.com/giscus/giscus#migrating)，再確認標題和頁面對得上。

## 我的決定

我換成了 **giscus**，Gitalk 和 Disqus 都拿掉。

這個部落格的讀者大多是工程師，用 GitHub 帳號留言很自然。giscus 不用在網頁放密鑰，也沒有廣告。

舊留言其實不多：Gitalk 累積了 133 個 issue，只有 7 則留言，其中 5 則還是我自己留的；Disqus 有 12 則。

Gitalk 的 7 則，用 GitHub 內建的「Convert to discussion」把 issue 轉成 discussion，原作者和發文時間都會保留。

Disqus 的 12 則不在 GitHub 上，只能用我的帳號重新貼，第一行註明原作者和日期。代價是發文者都會變成我。

目前進度：

- Gitalk 已經從網站移除
- 外露的舊密鑰已經作廢，其他人的授權也都撤銷了
- giscus 已經上線，19 則舊留言都搬過去了

## 小結

- Gitalk 1.x 會把 `clientSecret` 放進網頁，這是設計問題，換密鑰解決不了
- 站長：撤銷自己的授權 → 移除 Gitalk 並部署 → 刪除 OAuth App
- 留過言的人：到 Authorized OAuth Apps 撤銷授權就好
- 要換的話，優先看 giscus

這次學到的是：純前端的套件跟你要 secret 的時候，就該停下來想一下，這個 secret 最後會出現在哪裡。

善用 AI 工具定期檢查網站的風險與漏洞。

(fin)
