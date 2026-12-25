# 把好幾張截圖拼成一張（每排 3 張）：uv run -q --with pillow python sheet.py 輸出.png 名稱1 名稱2 …
# 名稱是 shots/ 底下的檔名，不用加 shots/ 和 .png
import sys, os
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
names = sys.argv[2:]
ims = [Image.open(os.path.join(here, 'shots', n + '.png')).resize((480, 300)) for n in names]
S = Image.new('RGB', (480 * 3, 300 * ((len(ims) + 2) // 3)))
for i, im in enumerate(ims): S.paste(im, ((i % 3) * 480, (i // 3) * 300))
S.save(sys.argv[1] if os.path.isabs(sys.argv[1]) else os.path.join(here, 'shots', sys.argv[1]))
