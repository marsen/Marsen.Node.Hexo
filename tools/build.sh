#!/bin/bash
# 建置網站，有文章處理失敗就讓建置失敗。
# hexo generate 遇到 frontmatter 解析失敗只會印 "Process failed" 並跳過那篇文章，exit code 仍是 0。
set -euo pipefail
cd "$(dirname "$0")/.."

log=$(mktemp)
trap 'rm -f "$log"' EXIT

# 先清掉快取，否則內容沒變的文章不會重新解析
npx --no-install hexo clean
npx --no-install hexo generate 2>&1 | tee "$log"

if grep -q 'Process failed:' "$log"; then
  echo "建置失敗：以下文章沒有產出，請檢查 frontmatter 是否在檔案最前面、YAML 格式是否正確" >&2
  grep 'Process failed:' "$log" >&2
  exit 1
fi
