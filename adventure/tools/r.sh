#!/bin/bash
# r.sh "<網址參數>" [截圖名稱] [輸出字數]
#   用 headless Chrome 開 play_t.html（固定 1/60 秒一格推動遊戲），印出錯誤、out() 的輸出和結束時的狀態。
#   網址參數一定要帶 &stop=秒數（不然跑不停）。例：./r.sh "?map=cellar&x=10&y=8&stop=2" cellar_a
#   有給截圖名稱：同時另開一個 Chrome 截圖，存到 shots/<名稱>.png。
D="$(cd "$(dirname "$0")" && pwd -W)"
. "$D/chrome_guard.sh"
B="file:///$D/play_t.html"; mkdir -p "$D/shots"
[ -n "$2" ] && ensure_prof "$PROF/r_shot" && "$CHROME" --user-data-dir="$PROF/r_shot" --headless=new --enable-unsafe-swiftshader --use-angle=swiftshader --allow-file-access-from-files --hide-scrollbars --window-size=960,600 --virtual-time-budget=60000 --screenshot="$D/shots/$2.png" "$B$1" 2>/dev/null >/dev/null &
s=$(ensure_prof "$PROF/r_dom" && "$CHROME" --user-data-dir="$PROF/r_dom" --headless=new --enable-unsafe-swiftshader --use-angle=swiftshader --allow-file-access-from-files --autoplay-policy=no-user-gesture-required --virtual-time-budget=60000 --dump-dom "$B$1" 2>/dev/null | tr '\n' ' ' | grep -o 'id="err">[^<]*' | sed 's/id="err">//;s/&amp;/\&/g;s/&lt;/</g;s/&gt;/>/g;s/&quot;/"/g')
wait; echo "${s:0:${3:-700}}"
