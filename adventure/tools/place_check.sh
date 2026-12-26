#!/bin/bash
# place_check.sh：位置檢查——掃每張地圖，人物、寶箱、告示、妖怪有沒有站在水裡、牆裡、熔岩裡，或被樹、房子擋住（程式在 place_check.js）
#   加了人物、改了地圖或改了樹和房子的大小之後跑一次。
D="$(cd "$(dirname "$0")" && pwd)"
"$D/r.sh" "?map=hub&stop=1&evf=place_check.js@0.3" "" 50000 | sed 's/OUT //;s/#t=.*//;s/ ||| /\n/g'
