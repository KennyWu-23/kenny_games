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
| `tp.js` | 網址參數 `ev`（在指定時間執行程式）、`tp`（觸控）、`out()`（印東西） |
| `testmaps.js` | 測試用迷宮 `ztest`（兩層、洞、樓梯、急流、輸送帶、風、方向切換、機關組合），只在 `play_t.html` 載入 |
| `r.sh` | 開 `play_t.html` 跑一次，印出錯誤、`out()` 和結束時的狀態；可以順便截圖 |
| `rt.sh` | 同 `r.sh`，多一個參數寫要在什麼時間執行什麼程式 |
| `check.sh` | 迷宮檢查：怪物卡牆、每間走不走得到、寶箱和魔王走不走得到、小鑰匙夠不夠 |
| `rooms.sh` | 迷宮每一間各截一張圖，拼成一張總覽 |
| `dun_docs.sh` | 重新產生 `docs/characters.html` 的「迷宮」一節（配置圖從地圖資料畫，說明文字在 `dun_docs.js`） |
| `sheet.py` | 把好幾張截圖拼成一張（每排 3 張） |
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

### check.sh：迷宮檢查

```bash
./check.sh bogcave
./check.sh cloudpalace "nqm!"    # 只打開這幾種格子（不用道具）時走得到哪裡
```

- 機關（開關、踩板、雷樁、`mechs`、齒輪閘門）都當成已經觸發；樓梯、升降台、登雲台、掉洞都算通。
- 預設把門和要道具才過得去的地形都當成打開，看的是「拿齊道具後每間都到得了」。第二個參數可以只列幾種格子，看少了哪些道具會卡在哪。
- 會游泳、會飛的怪擺在水上不算卡牆。
- 改完迷宮先跑這支，再用 `rooms.sh` 看截圖。

### rooms.sh：每間截圖

```bash
./rooms.sh gearworks            # → shots/rooms_gearworks.png
```

### dun_docs.sh：更新 characters.html 的迷宮一節

```bash
./dun_docs.sh
```

配置圖從目前的地圖資料重畫；入口、形狀、流程等文字在 `dun_docs.js` 的 `INFO` 裡改。整節會重新產生，**不要直接手改 characters.html 的這一節**。

### sheet.py：拼圖

```bash
uv run -q --with pillow python sheet.py 總覽.png 名稱1 名稱2 名稱3
```

名稱是 `shots/` 底下的檔名（不加 `shots/` 和 `.png`），輸出也放在 `shots/`。
