#!/bin/bash
# progress.sh：全流程檢查——模擬新存檔照順序破關，一座一座確認走得到、拿得到寶物、每間到得了、打得倒魔王
#   做法和近似的地方寫在 progress.js 開頭。改了迷宮、野外地圖或道具的取得位置之後跑一次。
D="$(cd "$(dirname "$0")" && pwd)"
"$D/r.sh" "?map=hub&stop=3&evf=progress.js@0.3" "" 50000 | sed 's/OUT //;s/#t=.*//;s/ ||| /\n/g'
