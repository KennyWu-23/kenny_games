#!/bin/bash
# char_docs.sh：重新產生 docs/characters.html 的角色圖（主角每個動作、鎮上人物、妖怪、魔王、魚、道具），並用遊戲資料更新出沒地點、血量、數量
#   改了角色的長相、動作、血量或放在哪張地圖之後跑一次。手寫的說明文字不會被改掉。
D="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$D/shots"; "$D/r.sh" "?map=hub&stop=1&evf=char.js@0.3" "" 60000000 > "$D/shots/char.txt"
grep -o "JSON.*END" "$D/shots/char.txt" | sed 's/^JSON//;s/END$//' > "$D/shots/char.json"
[ -s "$D/shots/char.json" ] || { echo "匯出失敗："; head -c 1500 "$D/shots/char.txt"; exit 1; }
node "$D/char_docs.js" "$D/shots/char.json" && uv run -q --with pillow python "$D/doc_imgs.py"   # 內嵌的圖搬到 docs/img/
