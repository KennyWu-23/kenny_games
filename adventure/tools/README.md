# 雲來奇譚：測試工具

用 headless Chrome 跑遊戲、截圖、檢查迷宮。全部在 Git Bash 裡執行（Windows）；需要 Chrome、node，拼圖要 `uv`（Python + Pillow）。截圖和暫存資料都放在 `shots/`（不會 commit）。

## ⚠️ Chrome 設定檔規則（一定要遵守）

Chrome 每用一個**全新的**設定檔，就會用空白密碼試登入一次 Windows；10 分鐘內失敗 10 次，Windows 帳號就會被鎖住。所以：

- 所有啟動 Chrome 的腳本都要 `source chrome_guard.sh`，啟動前呼叫 `ensure_prof`，用**固定、重複使用**的 `--user-data-dir`。
- 設定檔放在 `%LOCALAPPDATA%\kenny_games\chrome_prof`（repo 外面）。**不要刪、不要每次重建。**
- 每 10 分鐘最多建立 5 個新設定檔（`ensure_prof` 會自動等）。
- 同一個設定檔不能同時開兩個 Chrome：**r.sh、rt.sh 和用到它們的腳本不要平行跑。**
- 新寫的腳本也照這套規則。

## 工具一覽

| 檔案 | 做什麼 |
|---|---|
| `play_t.html` | 測試用的遊戲頁：不靠畫面更新，改成固定 1/60 秒一格推動，依「遊戲時間」送出按鍵、執行程式，時間到就停住並印出狀態。載入 `../src/` 的遊戲程式，加上 `tp.js`、`testmaps.js` |
| `tp.js` | 網址參數 `ev`（在指定時間執行程式）、`evf`（在指定時間載入一支腳本）、`tp`（觸控）、`out()`（印東西） |
| `testmaps.js` | 測試用迷宮 `ztest`（兩層、洞、樓梯、急流、輸送帶、風、方向切換、機關組合），只在 `play_t.html` 載入 |
| `r.sh` | 開 `play_t.html` 跑一次，印出錯誤、`out()` 和結束時的狀態；可以順便截圖 |
| `rt.sh` | 同 `r.sh`，多一個參數寫要在什麼時間執行什麼程式 |
| `check.sh` | 迷宮檢查：怪物卡牆、每間走不走得到、寶箱和魔王走不走得到、小鑰匙夠不夠 |
| `progress.sh` | 全流程檢查：模擬新存檔照順序破十座迷宮，看會不會卡關（程式在 `progress.js`） |
| `place_check.sh` | 位置檢查：每張地圖的人物、告示、寶箱、罐子、妖怪有沒有站在水裡、牆裡、熔岩裡，或被樹和房子擋住（程式在 `place_check.js`） |
| `title_check.sh` | 從真正的 `index.html` 開始：標題、選角、開場故事、進遊戲各截一張（`play_t.html` 會跳過標題，抓不到標題畫面的錯），改完畫面都要跑一次（程式在 `title_t.html`） |
| `music_demo.html` | 音樂試聽：34 首和每種狀態、每種樂器單獨聽，直接用瀏覽器打開 |
| `music_check.js` | 不開瀏覽器把一首算完，印出音量、有沒有破音、有沒有撞音，也可以存成 wav：`node music_check.js b_wolf 大招 [輸出資料夾]` |
| `music_play.js` | 真的照時間跑遊戲，看音樂有沒有跟著情況換、有沒有漏音、畫面會不會卡（四種情境，也能模擬慢的手機；用法寫在檔案開頭） |
| `ps.sh` | 一次截好幾張圖：三個 Chrome 平行跑，各用固定的設定檔 |
| `sheet2.sh` | 把截圖用原尺寸拼成一張（每排 2 張，看細節用） |
| `rooms.sh` | 迷宮每一間各截一張圖，拼成一張總覽 |
| `map_shot.sh` | 整張地圖拼成一張圖（程式在 `map_shot.js`），改地面、崖壁、景物之後看全圖用，例如 `./map_shot.sh m grave desert`；和 `ps.sh` 共用設定檔，不要同時跑 |
| `char_docs.sh` | 重新產生 `docs/characters.html` 的角色圖（主角每個動作、鎮上人物、妖怪、魔王、魚、道具），並用遊戲資料更新出沒地點和血量（匯出程式在 `char.js`，寫進文件的程式在 `char_docs.js`） |
| `dun_docs.sh` | 重新產生 `docs/characters.html` 的「迷宮」一節（配置圖從地圖資料畫，標出寶物、鑰匙、地圖、羅盤在哪間；說明文字在 `dun_docs.js`） |
| `terrain_docs.sh` | 重新產生 `docs/characters.html` 的「地形」一節（小圖從遊戲畫面裁下來，程式在 `terrain.js`；說明文字在 `terrain_docs.js`） |
| `sheet.py` | 把好幾張截圖拼成一張（每排 3 張） |
| `doc_imgs.py` | 把 `docs/characters.html` 裡內嵌的圖搬到 `docs/img/`（無損重新壓縮、捲到才載入、刪掉沒用到的舊圖） |
| `chrome_guard.sh` | Chrome 設定檔的保護（見上面的規則） |

## 用法

### r.sh：跑一次、看狀態、截圖

```bash
./r.sh "?map=cloudpalace&x=70&y=44&stop=2"            # 印出狀態
./r.sh "?map=cloudpalace&x=70&y=44&stop=2" cp_entry   # 另外截圖到 shots/cp_entry.png
```

網址參數**一定要帶 `&stop=秒數`**（遊戲時間），不然跑不停。常用參數：

| 參數 | 意思 |
|---|---|
| `map`、`x`、`y` | 直接進到哪張地圖、哪一格（格子座標） |
| `item=fire,ice` | 先給這些道具 |
| `keys=ArrowUp:down@0.5,ArrowUp:up@0.8,Z:down@1,Z:up@1.1` | 在遊戲時間按下／放開按鍵（單一字母會變成 `Key` + 字母；Z 攻擊、X 道具、C 風火輪） |
| `flags=a,b` | 先設好旗標（重做過的迷宮第一次進去會清掉自己的旗標，要在 ev 裡設，見下面） |
| `killAt=秒` | 那個時間把妖怪全部打倒（直接設成倒下，不走魔王倒下的流程） |
| `tile=x,y` | 狀態裡多印那一格是什麼 |
| `hp=數字` | 主角的血 |

### rt.sh：在指定時間執行程式

```bash
./rt.sh "?map=cloudpalace&x=70&y=21&stop=4" "out(G.st.room.rx+','+G.st.room.ry)@1;;G.st.p.mp=100@2"
```

- 每段寫成 `程式@秒`，好幾段用 `;;` 隔開；程式裡不要出現 `;;`（要分行就用換行）。
- `out('...')` 印東西；程式出錯會印 `EVERR 訊息`。
- 常用：`G.st`（遊戲狀態）、`G.maps`（地圖資料）、`G.dev.loadMap(地圖, x, y, 方向)`、`G.dev.loadSlot(i)`、`G.dev.roomAt(px, py)`。
- 要先設旗標再進重做過的迷宮：`Object.assign(G.st.flags, {...}); G.dev.loadMap('cloudpalace', 70, 44, 1)`。
- 程式太長塞不進網址（Windows 命令列大約 32K 字）時，寫成 `tools/` 底下的一支檔案，用網址參數 `evf=檔名@秒` 載入，例如 `./r.sh "?map=hub&stop=3&evf=progress.js@0.3"`。

### check.sh：迷宮檢查

```bash
./check.sh bogcave
./check.sh cloudpalace "nqm!"    # 只打開這幾種格子（不用道具）時走得到哪裡
```

- 機關（開關、踩板、雷樁、`mechs`、齒輪閘門）都當成已經觸發；樓梯、升降台、登雲台、掉洞都算通。
- 預設把門和要道具才過得去的地形都當成打開，看的是「拿齊道具後每間都到得了」。第二個參數可以只列幾種格子，看少了哪些道具會卡在哪。
- 會游泳、會飛的怪擺在水上不算卡牆。
- 改完迷宮先跑這支，再用 `rooms.sh` 看截圖。

### place_check.sh：位置檢查

```bash
./place_check.sh      # 幾秒鐘，正常是「問題 0 個」
```

- 加了人物、搬了東西、改了地圖，或改了樹和房子的大小之後跑一次。
- 本來就該這樣的（河童會上岸、河底水府的水母在水底地板上、放水後才出現的寶箱……）寫在 `place_check.js` 的 `DESIGN` 和 `EXIT_OK`。

### ps.sh：一次截好幾張

```bash
./ps.sh "town|?map=hub&x=27&y=20&stop=1" "cave|?map=lavacave&stop=1"
./sheet2.sh 拼圖 town cave      # 存成 shots/拼圖.png
```

- 有執行錯誤會印出來。同一時間只能跑一份（三個設定檔固定）。
- `play_t.html` 為了跑得快，截圖前半秒才每格都畫，更早的只畫十分之一（邏輯照樣每格都跑）；要每格都畫就在網址加 `&draw=1`。

### progress.sh：全流程檢查

```bash
./progress.sh      # 大約 30 秒
```

模擬一個新存檔從雲來鎮出發，只用「到目前為止拿得到的道具」一座一座往下破：

- **每一座**：走得到入口 → 拿得到寶物 → 有了寶物之後每間房間、每個寶箱、封印守衛、魔王都到得了 → 拿魔王獎勵，再去下一座。
- **小鑰匙順序**：每座迷宮的小鑰匙門照每一種順序開開看，有沒有哪種開法會用錯鑰匙卡死（寶物要真的拿得到才算在手上）。
- **反向檢查**：拿掉這座自己的寶物，這座應該要有地方到不了（不然寶物在這座派不上用場）。
- **野外**：道具全拿到之後，野外還有沒有到不了的地方。

最後一行是「照順序從頭破得了關」或「有卡關的地方」。地圖改了（地形、機關、鑰匙、寶箱）就跑一次。

會把機關、地形、傳送（樓梯、升降台、登雲台、掉洞、流沙漩渦）、單行道（急流、輸送帶）、飛雲履跳躍、風火輪衝刺都算進去。沒算到的地方：風吹、石墩都當成推得動、妖怪都當成打得倒、跳躍和衝刺只算直線、遠距離打機關不管中間有沒有擋住。所以全部打 ✓ 還是要實際玩過，打 ✗ 的地方也可能是這支程式算錯，要再確認。

### rooms.sh：每間截圖

```bash
./rooms.sh gearworks            # → shots/rooms_gearworks.png
```

### char_docs.sh：更新 characters.html 的角色圖

```bash
./char_docs.sh
```

- 改了角色的長相、動作、血量，或把妖怪放到別的地圖之後跑一次。
- 圖跟遊戲裡一樣打過光。會動的是一排影格，網頁用 CSS 播放；妖怪的循環長度是自動找的。
- 只換圖、出沒地點、血量和數量；其他說明文字是手寫的，直接改 `characters.html`。

### dun_docs.sh：更新 characters.html 的迷宮一節

```bash
./dun_docs.sh
```

配置圖從目前的地圖資料重畫（房間裡的寶物、小鑰匙、大鑰匙、地圖、羅盤、蟠桃碎片也從寶箱和罐子的資料標上去）；入口、形狀、流程等文字在 `dun_docs.js` 的 `INFO` 裡改。整節會重新產生，**不要直接手改 characters.html 的這一節**。

### terrain_docs.sh：更新 characters.html 的地形一節

```bash
./terrain_docs.sh
```

`terrain.js` 在每種地形出現的地圖上找一個地方，從遊戲畫面裁一塊 3×3 格的小圖（不畫主角、妖怪和飄在畫面上的粒子，拿掉黑暗和霧；亂數固定，同樣的地形每次裁出來都一樣）；有「解開後」樣子的（水 → 冰面、燭台 → 點亮……）再裁一張。要加新地形：在 `terrain.js` 的 `LIST` 加代號，在 `terrain_docs.js` 的 `INFO` 寫名稱和說明、放進 `GROUPS` 的一組。這一節放在「迷宮」前面，一樣整節重新產生，**不要手改**。跑完會接著跑 `doc_imgs.py`，把新的小圖搬到 `docs/img/`。

### doc_imgs.py：把 characters.html 的圖搬出去

```bash
uv run -q --with pillow python doc_imgs.py
```

characters.html 只放文字，圖都是 `docs/img/` 底下的 PNG（檔名是「那一節-內容雜湊.png」，一樣的圖只存一份）。產生文件的程式可以照舊寫內嵌的圖（`data:image/png;base64,…`），最後跑這支就會搬出去；沒用到的舊圖會一起刪掉。

### sheet.py：拼圖

```bash
uv run -q --with pillow python sheet.py 總覽.png 名稱1 名稱2 名稱3
```

名稱是 `shots/` 底下的檔名（不加 `shots/` 和 `.png`），輸出也放在 `shots/`。
