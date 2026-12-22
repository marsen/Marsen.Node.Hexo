---
title: "[實作筆記] 用 Hook 保護我的注意力：不讓 Agents 打斷我的思緒"
date: 2026/12/18 12:51:19
tags:
  - 實作筆記
---

## 前情提要

我使用 AI 開發一陣子了，最常使用的模式是團隊代理模式。

但老實說目前的 AI 在思考的品質上，仍有很多細節我無法對齊。

所以我會花比較多時間討論需求。

由我來主導分析工作，AI 比較像是一個引導者，我們一起做腦力激盪，它幫我收集資料、與我辯論，由我下決策。

同時間團隊的子代理也在忙它們的任務，由於我有設定一些邊界（資安、金錢、底層大原則等），當它們遇到這些邊界的時候，需要詢問我的意見。

但是對我來說，我的注意力會被切碎。

這篇記錄我怎麼找解法，最後用一個 hook 加狀態列緩解。

## 先說結論

- 瓶頸不在 agent，在人的注意力
- 主流的多 agent 工具解決的是「並行」，不是「不被打斷」
- 規則寫在記憶或 `CLAUDE.md` 沒用，長對話會被稀釋，AI 會失憶跳針
- 要靠**機制**：hook 定期提醒焦點、狀態列顯示焦點和 context 用量、對話太長就 `/clear`

## 主流工具在解決什麼

先找工具，結果發現主流工具（Claude Squad、cmux、Conductor、Superset、Warp）解的是另一個問題：

| 問題 | 工具怎麼解 |
| --- | --- |
| 多個 agent 改到同一批檔案 | 每個 agent 一個 git worktree |
| agent 跑很久，人在乾等 | 同時開 3～5 件 |
| 不知道哪個在等你 | 亮燈、通知、狀態列 |
| 開工收尾很煩 | 一鍵開任務、看 diff、開 PR |

它們的假設是：**agent 太慢，人的注意力夠用**。所以目標是讓人同時盯更多 agent。

我的狀況剛好相反，agent 產出比我消化得快，再並行只會更糟。

另外，主流做法是**人當分派者**：你開好幾個 agent，自己切過去看。

我用的是**上級 agent 分派**：一個主 agent 派子代理，結果全部從同一個窗口回來。

窗口不懂得排隊，就會一直打斷我。

## 收件匣類的新工具

有一類新工具在做「一次一件」：

- [TUIOS](https://github.com/Gaurav-Gosain/tuios)：終端機視窗管理器，有 Inbox 收集各 agent 的核准、問題、完成。透過 Claude Code 的 hooks 整合，也支援 Codex、Gemini CLI
- [your-attention](https://github.com/elecnix/your-attention)：所有 agent 的問題排成一個佇列，一次一張卡片
- [attnbox](https://github.com/wookat/attnbox)：讀 agent 的紀錄，告訴你誰在等你

your-attention 和 attnbox 都還很早期，多半是一個人在維護；TUIOS 用的人比較多，但也是以一個人為主。

我還不敢馬上使用。

## 演講：Your Attention Is the Bottleneck

Zack Proser 在 AI Engineer Europe 2026 的演講 [Your Attention Is the Bottleneck, Not Your Agents](https://www.ai.engineer/talks/so9l_MwS2yg-your-attention-is-bottleneck-not-your-agents) 講的就是這件事。

重點是工作方法，不是工具：

1. 過濾後再給人，不看原始訊息流

   → 我沒做，所以總是被打斷

2. 先專注確認方向，然後離開，結果回來再看

   → 單一的工作可以這樣，但是如果我又開始了其他的工作 B，前一個工作 A 的回應，會打斷我的工作 B

3. 結果到你面前前先過三道驗證：程式（lint、test）、行為（agent 自己跑瀏覽器）、需求（另一個 agent 對照需求審）

   → 程式有加測試，網站有做測試（Playwright），有設定 agent 審核

   → 對多工互擾的幫助不大

4. 不委派你還審不了的事

   → 我覺得太理想化，有些事情就是需要做做看才會有想法

5. 定期回顧紀錄，把重複的問題做成 skill

   → 同意回顧紀錄，但個人覺得 skill 有時候能力有限

6. 省下的時間不要塞更多工作

   → 思考中，因為省下的時間不用也會流失，所以很難不去用，可能要找別的事情來做（讀書、聽音樂之類的）

另一篇 [Developer as CPU Scheduler](https://agentpatterns.ai/human/attention-management-parallel-agents/) 的說法也很好：把人的注意力當成 CPU 來排程，瓶頸是審查能力，不是產出速度。所以要限制同時進行的件數（WIP），而不是一直加開 agent。

→ 這我也要思考一下，不是新觀念但是實務應用上使用的很少，軟體與工廠的思維有時很難強制執行 WIP

## 為什麼寫規則沒用

我在記憶裡寫了「不打斷，先記 PBI（待辦項目）」。實際上效果很差。

原因是長對話時，前面的規則會被稀釋，AI 會失憶、跳針，一次又丟三個問題給你。

這不是規則寫得不好，是 AI 的已知弱點。所以不能靠它「記得」，要讓機制強制做到。

## Hook 是什麼

Hook 是**事件發生時，工具自動執行的指令**。觸發的是工具，不是 AI，AI 忘記也沒差。

最熟悉的例子是 git 的 `pre-commit`：每次 commit 前自動跑 lint，沒過就擋下。

AI 程式工具的 hook 是同一個概念，事件換成「你送出訊息時」、「AI 要執行工具前」、「回完一輪時」。

不只 Claude Code 有，Codex、Gemini CLI、opencode 都有類似機制，只是設定方式不同。

## 三個做法，可以混用

| 做法 | 擋什麼 |
| --- | --- |
| 結果不進主對話（背景工作階段，結果寫進 PBI） | 外來的打斷 |
| 用 hook 定期提醒焦點 | AI 自己忘記 |
| 一個主題一個工作階段，太長就 `/clear` | 對話太長，跳針的根本原因 |

這篇實作後兩個，搭配第一個做法一起用。

看一下效果：

```text
  ~/my-project (main) [Opus 5.5] ctx:30% 5h:25% 7d:3%
  ▶ 交辦中：#385（team-385）、#379 排序評估（eval-379）｜#354 等 #385｜Blog 預覽 4000 開著
  ⏵⏵ auto mode on · 1 shell · ← 2 agents · ↓ to manage
```

可以看到在 Claude Code 畫面中多了一個交辦中的區塊，列出目前交辦的多筆 PBI。

hook 和狀態列只負責提醒和顯示，不會幫我排隊。不打斷我，靠的是搭配「結果寫進 PBI」的做法：子代理做完先記在 PBI，直到我說「下一個」，AI 才提下一個任務或是待我決策的事情。

我也可以隨時瞥一眼，就能了解概況。

## 實作

### 焦點檔

一個普通文字檔，一行就好，不綁 Claude：

```text
~/.agent-focus/<專案名>.txt
```

```text
交辦中：#385（team-385）、#379 排序評估（eval-379）｜#354 等 #385｜Blog 預覽 4000 開著
```

內容格式可以自訂，由 AI 在換主題時更新。它還是可能忘，但下面兩個地方都看得到，過時了一眼就知道。

### 狀態列

在原本的狀態列加兩件事：

1. `ctx:%` 變色：<50% 綠、<70% 黃、其餘紅
2. 第二行顯示焦點檔

另外把 context 用量寫到一個 state 檔，給 hook 讀。
因為 `UserPromptSubmit` hook 的輸入沒有 context 用量的欄位，只有狀態列拿得到 `context_window.used_percentage`。

```bash
input=$(cat)
sid=$(printf '%s' "$input" | jq -r '.session_id // empty')
used=$(printf '%s' "$input" | jq -r '.context_window.used_percentage // empty')
if [ -n "$sid" ] && [ -n "$used" ]; then
  mkdir -p "$HOME/.claude/state" && printf '%s' "$used" > "$HOME/.claude/state/$sid.ctx"
fi
```

顯示焦點檔的部分，接在狀態列腳本最後：

```bash
cwd=$(printf '%s' "$input" | jq -r '.workspace.current_dir // .cwd')
# worktree 也對到主專案名
root=$(git -C "$cwd" rev-parse --show-toplevel 2>/dev/null || echo "$cwd")
common=$(git -C "$cwd" rev-parse --git-common-dir 2>/dev/null)
case "$common" in /*) root=$(dirname "$common");; esac
focus_file="$HOME/.agent-focus/$(basename "$root").txt"
if [ -f "$focus_file" ]; then
  printf '▶ %s\n' "$(head -n 1 "$focus_file")"
fi
```

### UserPromptSubmit hook

每次送出訊息時跑（背景子代理回報、排程觸發時也會跑，也算進下面的 5 則），做兩件事：

- 焦點有變，或距上次 5 則了：用 `additionalContext` 塞一行給 AI
- context ≥ 50%：用 `systemMessage` 直接顯示給人看，每跨過一個 10% 只提醒一次

```bash
#!/bin/sh
input=$(cat)
sid=$(printf '%s' "$input" | jq -r '.session_id // empty')
cwd=$(printf '%s' "$input" | jq -r '.cwd // empty')
[ -z "$sid" ] && exit 0
state="$HOME/.claude/state"
mkdir -p "$state"

# worktree 也對到主專案名
root=$(git -C "$cwd" rev-parse --show-toplevel 2>/dev/null || echo "$cwd")
common=$(git -C "$cwd" rev-parse --git-common-dir 2>/dev/null)
case "$common" in /*) root=$(dirname "$common");; esac
focus_file="$HOME/.agent-focus/$(basename "$root").txt"

context=""
if [ -f "$focus_file" ]; then
  focus=$(head -n 1 "$focus_file")
  last=$(cat "$state/$sid.focus" 2>/dev/null)
  n=$(( $(cat "$state/$sid.count" 2>/dev/null || echo 0) + 1 ))
  if [ "$focus" != "$last" ] || [ "$n" -ge 5 ]; then
    context="一次只談一點，其餘進佇列（PBI）。焦點檔 ${focus_file}：${focus}"
    printf '%s' "$focus" > "$state/$sid.focus"
    n=0
  fi
  printf '%s' "$n" > "$state/$sid.count"
fi

msg=""
ctx=$(cat "$state/$sid.ctx" 2>/dev/null)
if [ -n "$ctx" ]; then
  pct=$(printf '%.0f' "$ctx")
  step=$((pct / 10 * 10))
  warned=$(cat "$state/$sid.warned" 2>/dev/null || echo 0)
  if [ "$pct" -ge 50 ] && [ "$step" -gt "$warned" ]; then
    msg="對話已用 ${pct}% context，建議把進度記進 PBI 後 /clear"
    printf '%s' "$step" > "$state/$sid.warned"
  fi
fi

[ -z "$context" ] && [ -z "$msg" ] && exit 0
jq -n --arg c "$context" --arg m "$msg" '
  (if $m != "" then {systemMessage: $m} else {} end)
  + (if $c != "" then {hookSpecificOutput: {hookEventName: "UserPromptSubmit", additionalContext: $c}} else {} end)'
```

註冊到 `~/.claude/settings.json`：

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "hooks": [
          { "type": "command", "command": "sh ~/.claude/hooks/focus-prompt.sh", "timeout": 10 }
        ]
      }
    ]
  }
}
```

## token 成本

hook 塞給 AI 的文字會留在對話裡，後面每一輪都會再算一次。
所以原則是：

- **給人看的放狀態列**：狀態列在本機跑，不耗 token
- **給 AI 看的只塞一行**，而且內容沒變就不塞，最多每 5 則訊息補一次
- 完整規則本來就在記憶裡，不重複寫入

額外花一點 token，但對我的專注力與工作流程有很大的提升。

## 參考

- [Your Attention Is the Bottleneck, Not Your Agents](https://www.ai.engineer/talks/so9l_MwS2yg-your-attention-is-bottleneck-not-your-agents)
- [Developer as CPU Scheduler](https://agentpatterns.ai/human/attention-management-parallel-agents/)
- [TUIOS](https://github.com/Gaurav-Gosain/tuios)
- [your-attention](https://github.com/elecnix/your-attention)
- [Claude Code Hooks](https://code.claude.com/docs/en/hooks)
- [Claude Code Status line](https://code.claude.com/docs/en/statusline)

## 小結

- 多 agent 的瓶頸是人的注意力，主流工具解的是並行，不是這個
- 收件匣類工具在做「一次一件」，多半還很早期
- 規則寫在記憶裡會被長對話稀釋，要用 hook 這種**不靠 AI 記得**的機制
- 給人看的放狀態列（0 token），給 AI 的只塞一行，沒變就每 5 則才補一次
- 對話太長就記進 PBI 後 `/clear`，比任何提醒都有效

(fin)
