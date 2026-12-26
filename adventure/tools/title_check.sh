#!/bin/bash
# title_check.sh：從真正的 index.html 開始（play_t.html 會跳過標題，抓不到標題畫面的錯），走到標題、選角、開場故事、進遊戲，各截一張到 shots/title_*.png，印出停在哪裡和執行錯誤
#   改完畫面都要跑一次：每一行都有「停在」、沒有 ERR 就是沒問題，圖也要看一眼
D="$(cd "$(dirname "$0")" && pwd -W)"; . "$D/chrome_guard.sh"; mkdir -p "$D/shots"
one() { local p="$PROF/$1" o; ensure_prof "$p"; rm -f "$D/shots/title_$2.png"
  for try in 1 2 3; do # headless 偶爾載入後就不動了（沒有 STATE 也沒有錯誤），再試一次
  o=$("$CHROME" --user-data-dir="$p" --headless=new --enable-unsafe-swiftshader --use-angle=swiftshader --allow-file-access-from-files --hide-scrollbars --window-size=960,600 --virtual-time-budget=60000 --screenshot="$D/shots/title_$2.png" --enable-logging=stderr --v=0 "file:///$D/title_t.html?$3" 2>&1 >/dev/null); grep -q "STATE \|Uncaught" <<< "$o" && break; done
  grep -q "STATE " <<< "$o" || echo "ERR $2: 沒有走到最後"
  echo "$2：停在 $(grep -o 'STATE [^"]*' <<< "$o" | sed 's/STATE //')"; grep -o 'CONSOLE.*rror.*' <<< "$o" | cut -c1-300 | sed "s/^/ERR $2: /"
  [ -s "$D/shots/title_$2.png" ] || echo "ERR $2: 沒有截到圖"; }
{ one r_review a "stop=0.5"; one r_review b "stop=1&keys=0.3:KeyZ"; } & one r_review2 c "stop=3&keys=0.3:KeyZ,0.6:KeyZ" & one r_review3 d "stop=5&keys=0.3:KeyZ,0.6:KeyZ,2:Escape,2.5:Escape" & wait
