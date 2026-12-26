#!/bin/bash
# sheet2.sh 輸出 名稱…：原尺寸拼圖，每排 2 張（看細節用）
D="$(cd "$(dirname "$0")" && pwd -W)"
uv run -q --no-project --with pillow python -I -c "
import sys,os
from PIL import Image
d=sys.argv[1]; n=sys.argv[3:]; ims=[Image.open(os.path.join(d,x+'.png')) for x in n]; w,h=ims[0].size
S=Image.new('RGB',(w*2,h*((len(ims)+1)//2)))
for i,m in enumerate(ims): S.paste(m,((i%2)*w,(i//2)*h))
S.save(os.path.join(d,sys.argv[2]+'.png'))" "$D/shots" "$@"
