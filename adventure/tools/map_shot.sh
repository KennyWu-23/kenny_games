#!/bin/bash
# map_shot.sh [前綴] 地圖代號…：每張地圖整張拼成一張圖（2 倍大小），存到 shots/<前綴>_<地圖>.png。改地面、崖壁、景物之後看全圖用
#   例：./map_shot.sh m grave mountain desert gearcity（網址多帶參數：Q="&light=0" ./map_shot.sh …）。和 ps.sh 共用設定檔，不要同時跑
D="$(cd "$(dirname "$0")" && pwd -W)"; . "$D/chrome_guard.sh"; mkdir -p "$D/shots"; P="$1"; shift; i=0
for m in "$@"; do L[$((i % 3))]+="$m "; i=$((i + 1)); done
one() { local p="$PROF/$1" m; ensure_prof "$p"; for m in $2; do
  "$CHROME" --user-data-dir="$p" --headless=new --enable-unsafe-swiftshader --use-angle=swiftshader --allow-file-access-from-files --hide-scrollbars --window-size=1920,1440 --virtual-time-budget=30000 --screenshot="$D/shots/${P}_$m.png" --enable-logging=stderr --v=0 "file:///$D/play_t.html?map=$m&stop=1&evf=map_shot.js@0.3$Q" 2>&1 >/dev/null | grep -o 'CONSOLE.*rror.*' | cut -c1-300 | sed "s/^/$m: /"
done; }
one r_review "${L[0]}" & one r_review2 "${L[1]}" & one r_review3 "${L[2]}" & wait
