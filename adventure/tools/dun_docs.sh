#!/bin/bash
# dun_docs.sh：重新產生 docs/game_guide.html 的「迷宮」一節（配置圖從目前的地圖資料畫）
#   改了迷宮地圖（房間、門、樓梯……）或 dun_docs.js 裡的說明文字之後跑一次。
D="$(cd "$(dirname "$0")" && pwd)"
C="try{$(cat "$D/dun_layout.js")}catch(err){out('ERR '+err.message)}"
J=$("$D/rt.sh" "?map=hub&stop=1" "$C@0.3" "" 200000 | grep -o "JSON.*END" | sed 's/^JSON//;s/END$//')
[ -z "$J" ] && { echo "讀不到地圖資料"; exit 1; }
mkdir -p "$D/shots"; printf '%s' "$J" > "$D/shots/dun_layout.json"
node "$D/dun_docs.js" "$D/shots/dun_layout.json"
