#!/bin/bash
# terrain_docs.sh：重新產生 docs/characters.html 的「地形」一節（小圖從遊戲畫面裁下來，說明文字在 terrain_docs.js）
#   改了地形的長相或說明之後跑一次。
D="$(cd "$(dirname "$0")" && pwd)"
J=$("$D/r.sh" "?map=hub&stop=2&evf=terrain.js@0.3" "" 20000000 | grep -o "JSON.*END" | sed 's/^JSON//;s/END$//')
[ -z "$J" ] && { echo "讀不到地形圖"; "$D/r.sh" "?map=hub&stop=2&evf=terrain.js@0.3" "" 2000; exit 1; }
mkdir -p "$D/shots"; printf '%s' "$J" > "$D/shots/terrain.json"
node "$D/terrain_docs.js" "$D/shots/terrain.json"
uv run -q --with pillow python "$D/doc_imgs.py"   # 內嵌的圖搬到 docs/img/
