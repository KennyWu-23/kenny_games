#!/bin/bash
# check.sh <迷宮代號> ["打開的格子"]
#   迷宮檢查：卡牆、從入口走不走得到每一間（門和要道具才過得去的地形都當成打開）、小鑰匙夠不夠。
#   第二個參數可以只列幾種格子，看「只有這些打開時」走得到哪裡，例如 ./check.sh cloudpalace "nqm!"（不用任何道具）
#   例：./check.sh bogcave
D="$(cd "$(dirname "$0")" && pwd)"
[ -z "$1" ] && { echo "用法：check.sh <迷宮代號> [打開的格子]"; exit 1; }
OPEN=$([ -n "${2+x}" ] && node -e 'process.stdout.write(JSON.stringify(process.argv[1]))' "$2" || echo null)
C="try{window.CHK={map:'$1',open:$OPEN};
$(cat "$D/dun_check.js")}catch(err){out('ERR '+err.message)}"
"$D/rt.sh" "?map=hub&stop=1" "$C@0.3" "" 20000 | sed 's/OUT //;s/#t=.*//;s/#$//;s/ ||| /\n/g'
