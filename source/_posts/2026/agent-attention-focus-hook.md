---
title: "[實作筆記] AI agent 一直回報打斷思路：注意力才是瓶頸，用 hook 保護它"
date: 2026/12/18 12:51:19
tags:
  - 實作筆記
---

## 前情提要

我讓 AI 團隊（一堆子代理）幫忙分析工作，結果我正在想一件事，分析結果一份接一份回來，還順便丟兩個新決定給我。
不是 AI 做錯，是我的注意力被切碎了。這篇記錄我怎麼找解法，最後用一個 hook 加狀態列處理掉。

## 先說結論

- 瓶頸不在 agent，在人的注意力
- 主流的多 agent 工具解決的是「並行」，不是「不被打斷」
- 規則寫在記憶或 `CLAUDE.md` 沒用，長對話會被稀釋，AI 會失憶跳針
- 要靠**機制**：hook 每輪提醒焦點、狀態列顯示焦點和 context 用量、對話太長就 `/clear`

## 主流工具在解決什麼

我先去找工具，結果發現主流工具（Claude Squad、cmux、Conductor、Superset、Warp）解的是另一個問題：

| 問題 | 工具怎麼解 |
| --- | --- |
| 多個 agent 改到同一批檔案 | 每個 agent 一個 git worktree |
| agent 跑很久，人在乾等 | 同時開 3～5 件 |
| 不知道哪個在等你 | 亮燈、通知、狀態列 |
| 開工收尾很煩 | 一鍵開任務、看 diff、開 PR |

它們的假設是：**agent 太慢，人的注意力夠用**。所以目標是讓人同時盯更多 agent。

我的狀況剛好相反，agent 產出比我消化得快，再並行只會更糟。

另外，主流做法是**人當分派者**：你開好幾個 agent，自己切過去看。
我用的是**上級 agent 分派**：一個主 agent 派子代理，結果全部從同一個窗口回來。窗口不懂得排隊，就會一直打斷。

## 收件匣類的新工具

有一類新工具在做「一次一件」：

- [TUIOS](https://github.com/Gaurav-Gosain/tuios)：終端機視窗管理器，有 Inbox 收集各 agent 的核准、問題、完成。透過 Claude Code 的 hooks 整合，也支援 Codex、Gemini CLI
- [your-attention](https://github.com/elecnix/your-attention)：所有 agent 的問題排成一個佇列，一次一張卡片
- attnbox、agent-caller：讀 agent 的紀錄，告訴你誰在等你

都還很早期，多半是一個人在維護。我沒有馬上換。

## 演講：Your Attention Is the Bottleneck

Zack Proser 在 AI Engineer Europe 2026 的演講 [Your Attention Is the Bottleneck, Not Your Agents](https://www.ai.engineer/talks/so9l_MwS2yg-your-attention-is-bottleneck-not-your-agents) 講的就是這件事。重點是工作方法，不是工具：

1. 過濾後再給人，不看原始訊息流
2. 先專注確認方向，然後離開，結果回來再看
3. 結果到你面前前先過三道驗證：程式（lint、test）、行為（agent 自己跑瀏覽器）、需求（另一個 agent 對照需求審）
4. 不委派你還審不了的事
5. 定期回顧紀錄，把重複的問題做成 skill
6. 省下的時間不要塞更多工作

另一篇 [Developer as CPU Scheduler](https://agentpatterns.ai/human/attention-management-parallel-agents/) 的說法也很好：只算「有幾件在等你」，不算「有幾個 agent 在跑」。限制同時進行的件數（WIP），比加開 agent 有用。

## 為什麼寫規則沒用

我本來就在記憶裡寫了「不打斷，先記 PBI」。實際上效果很差。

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
| 每輪用 hook 提醒焦點 | AI 自己忘記 |
| 一個主題一個工作階段，太長就 `/clear` | 對話太長，跳針的根本原因 |

這篇先做後兩個。

## token 成本

hook 塞給 AI 的文字會留在對話裡，後面每一輪都會再算一次。
所以原則是：

- **給人看的放狀態列**：狀態列在本機跑，不耗 token
- **給 AI 看的只塞一行**，而且內容沒變就不塞，最多每 5 則訊息補一次
- 完整規則本來就在 `CLAUDE.md`，不重複塞

## 實作

### 焦點檔

一個普通文字檔，一行就好，不綁 Claude：

```text
~/.agent-focus/<專案名>.txt
```

```text
在談：#366 第 1 點（測試資料隔離 A/B/C）｜佇列：2（#309 排序已降、兩條分支待決定）
```

由 AI 在換主題時更新。它還是可能忘，但下面兩個地方都看得到，過時了一眼就知道。

### 狀態列

在原本的狀態列加兩件事：

1. `ctx:%` 變色：<50% 綠、<70% 黃、其餘紅
2. 第二行顯示焦點檔

另外把 context 用量寫到一個 state 檔，給 hook 讀。
因為 `UserPromptSubmit` hook 的輸入沒有 context 用量的欄位，只有狀態列拿得到 `context_window.used_percentage`。

```bash
sid=$(echo "$input" | jq -r '.session_id // empty')
if [ -n "$sid" ] && [ -n "$used" ]; then
  mkdir -p "$HOME/.claude/state" && printf '%s' "$used" > "$HOME/.claude/state/$sid.ctx"
fi
```

### UserPromptSubmit hook

每次送出訊息時跑，做兩件事：

- 焦點有變，或距上次 5 則了：用 `additionalContext` 塞一行給 AI
- context ≥ 50%：用 `systemMessage` 直接顯示給人看，每跨過一個 10% 只提醒一次

```bash
#!/bin/sh
input=$(cat)
sid=$(echo "$input" | jq -r '.session_id // empty')
cwd=$(echo "$input" | jq -r '.cwd // empty')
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

### 踩坑：全形冒號吃掉變數

一開始我寫 `焦點檔 $focus_file：$focus`，輸出的路徑整個不見，只剩亂碼。

sh 把 `$focus_file` 後面緊接的全形冒號位元組也當成變數名稱的一部分，變成一個不存在的變數。
改成 `${focus_file}：${focus}` 就好了。**中文旁邊的變數一律加大括號**。

## 小結

- 多 agent 的瓶頸是人的注意力，主流工具解的是並行，不是這個
- 收件匣類工具在做「一次一件」，還很早期
- 規則寫在記憶裡會被長對話稀釋，要用 hook 這種**不靠 AI 記得**的機制
- 給人看的放狀態列（0 token），給 AI 的只塞一行、沒變不塞
- 對話太長就記進 PBI 後 `/clear`，比任何提醒都有效

參考：

- [Your Attention Is the Bottleneck, Not Your Agents](https://www.ai.engineer/talks/so9l_MwS2yg-your-attention-is-bottleneck-not-your-agents)
- [Developer as CPU Scheduler](https://agentpatterns.ai/human/attention-management-parallel-agents/)
- [TUIOS](https://github.com/Gaurav-Gosain/tuios)
- [your-attention](https://github.com/elecnix/your-attention)
- [Claude Code Hooks](https://code.claude.com/docs/en/hooks)
- [Claude Code Status line](https://code.claude.com/docs/en/statusline)

(fin)
