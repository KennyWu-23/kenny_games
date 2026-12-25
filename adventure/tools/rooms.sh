#!/bin/bash
# rooms.sh <迷宮代號> [輸出名稱]
#   每一間房間各截一張圖（主角放在房間裡離中心最近、站得住的地方），再拼成一張總覽 shots/<輸出名稱>.png。
#   Chrome 一次只開一個，一間一間來（不要平行跑）。例：./rooms.sh bogcave
D="$(cd "$(dirname "$0")" && pwd)"
[ -z "$1" ] && { echo "用法：rooms.sh <迷宮代號> [輸出名稱]"; exit 1; }
M="$1"; OUTN="${2:-rooms_$M}"
L=$("$D/rt.sh" "?map=hub&stop=1" "var d=G.maps['$M'],g=d.base,T=G.tiles,r=[];for(var ry=0;ry<g.length/12;ry++)for(var rx=0;rx<g[0].length/20;rx++){var b=null,bd=1e9;for(var y=2;y<=10;y++)for(var x=1;x<=18;x++){var c=g[ry*12+y][rx*20+x],t=T[c];if(t&&!t.solid&&!t.fall&&c!=='0'){var dd=Math.abs(x-9.5)+Math.abs(y-6);if(dd<bd){bd=dd;b=[rx*20+x,ry*12+y]}}}if(b)r.push(rx+'_'+ry+':'+b[0]+','+b[1])}out(r.join(' '))@0.3" "" 20000 | sed 's/^OUT //;s/#t=.*//')
case "$L" in *ERR*|"") echo "讀不到 $M 的房間：$L"; exit 1;; esac
names=()
for it in $L; do
  k="${it%%:*}"; xy="${it#*:}"; x="${xy%,*}"; y="${xy#*,}"
  "$D/r.sh" "?map=$M&x=$x&y=$y&stop=1.2" "${M}_$k" 200 | grep -o "ERR[^#]*" | head -1
  names+=("${M}_$k")
done
uv run -q --with pillow python "$D/sheet.py" "$OUTN.png" "${names[@]}" && echo "shots/$OUTN.png（${#names[@]} 間）"
