#!/bin/bash
# rt.sh "<網址參數>" "<程式@秒;;程式@秒…>" [截圖名稱] [輸出字數]
#   跟 r.sh 一樣，另外在指定的遊戲時間執行程式（ev）。程式裡用 out('...') 印東西；程式裡不要出現 ;;（換行可以）。
#   例：./rt.sh "?map=cloudpalace&x=70&y=44&stop=2" "out(G.st.room.rx+','+G.st.room.ry)@1"
D="$(cd "$(dirname "$0")" && pwd)"
E=$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$2")
"$D/r.sh" "$1&ev=$E" "$3" "${4:-700}"
