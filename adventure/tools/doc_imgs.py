# doc_imgs.py：把 docs/characters.html 裡內嵌的圖（data:image/png;base64,…）搬到 docs/img/ 底下的 PNG 檔
#   - 圖無損重新壓縮（PNG optimize），檔名是「所在的那一節-內容雜湊.png」，一樣的圖只存一份
#   - <img> 加上 loading="lazy"（捲到才載入）
#   - docs/img/ 裡沒被引用的舊圖會刪掉
# 用法：uv run -q --with pillow python doc_imgs.py（terrain_docs.sh 跑完會自動跑；手動匯出新的角色圖之後也跑一次）
import base64, hashlib, io, os, re
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, '..', '..', 'docs')
HTML = os.path.join(DOCS, 'characters.html')
IMG = os.path.join(DOCS, 'img')
os.makedirs(IMG, exist_ok=True)

with open(HTML, 'rb') as f: doc = f.read().decode('utf8')
secs = [(m.start(), m.group(1)) for m in re.finditer(r'<section id="([^"]+)"', doc)]
def sec_at(i):
    s = 'top'
    for p, n in secs:
        if p > i: break
        s = n
    return s

moved = 0
def put(m):
    global moved
    raw = base64.b64decode(m.group(1))
    im = Image.open(io.BytesIO(raw)); im.load()
    if im.mode not in ('RGB', 'RGBA', 'L', 'LA'): im = im.convert('RGBA')
    # 檔名用「像素」算雜湊：Chrome 每次輸出的 PNG 位元組不一定一樣，像素一樣就要是同一個檔名
    px = im.mode.encode() + repr(im.size).encode() + im.tobytes()
    clean = Image.frombytes(im.mode, im.size, im.tobytes())   # 只留像素，不帶其他資料，存出來的檔每次都一樣
    buf = io.BytesIO(); clean.save(buf, 'PNG', optimize=True); png = buf.getvalue()
    name = sec_at(m.start()) + '-' + hashlib.sha1(px).hexdigest()[:10] + '.png'
    p = os.path.join(IMG, name)
    if not os.path.exists(p):
        with open(p, 'wb') as f: f.write(png)
    moved += 1
    return 'src="img/' + name + '"'
doc = re.sub(r'src="data:image/png;base64,([A-Za-z0-9+/=]+)"', put, doc)
doc = re.sub(r'<img (?![^>]*loading=)', '<img loading="lazy" ', doc)

used = set(re.findall(r'src="img/([^"]+)"', doc))
gone = [n for n in os.listdir(IMG) if n.endswith('.png') and n not in used]
for n in gone: os.remove(os.path.join(IMG, n))

with open(HTML, 'wb') as f: f.write(doc.encode('utf8'))
tot = sum(os.path.getsize(os.path.join(IMG, n)) for n in used)
print(f'搬出 {moved} 張內嵌圖；docs/img 共 {len(used)} 張（{tot // 1024} KB），刪掉沒用到的 {len(gone)} 張；characters.html 現在 {os.path.getsize(HTML) // 1024} KB')
