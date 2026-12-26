#!/bin/bash
# ps.sh "<名稱>|<網址參數>" …：同時截好幾張圖（最多三個 Chrome 一起跑，各用自己的固定設定檔），存到 shots/<名稱>.png，並印出執行錯誤
D="$(cd "$(dirname "$0")" && pwd -W)"
. "$D/chrome_guard.sh"
mkdir -p "$D/shots"; B="file:///$D/play_t.html"; i=0
for s in "$@"; do L[$((i % 3))]+="$s"$'\n'; i=$((i + 1)); done
one() { local p="$PROF/$1" n q; ensure_prof "$p"
  while IFS= read -r l; do [ -z "$l" ] && continue; n="${l%%|*}"; q="${l#*|}"
    "$CHROME" --user-data-dir="$p" --headless=new --enable-unsafe-swiftshader --use-angle=swiftshader --allow-file-access-from-files --hide-scrollbars --window-size=960,600 --virtual-time-budget=60000 --screenshot="$D/shots/$n.png" --enable-logging=stderr --v=0 "$B$q" 2>&1 >/dev/null | grep -o 'CONSOLE.*rror.*' | cut -c1-300 | sed "s/^/$n: /"
  done <<< "$2"; }
one r_review "${L[0]}" & one r_review2 "${L[1]}" & one r_review3 "${L[2]}" & wait
