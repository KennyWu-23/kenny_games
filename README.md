# kenny_games

原創網頁遊戲。

## 雲來奇譚（adventure/）

俯視角動作冒險，神怪題材。主角可選孫悟空或小龍女。畫面是「玩具模型」風格的 3D：低多邊形的立體場景、Q 版角色、斜俯視鏡頭、柔和陰影和移軸景深；玩法仍然是格子地圖上的 2D 動作冒險。

**怎麼玩：** 直接用瀏覽器打開 `adventure/index.html`（不需要安裝、架伺服器或連網；Three.js 已放在 `adventure/vendor/`）。

**畫面模式：** 預設是 3D。網址加 `?r=2d`（例如 `index.html?r=2d`）可以切回原本的 2D 像素畫面；瀏覽器不支援 WebGL 時也會自動退回 2D。

| 按鍵 | 功能 |
|---|---|
| 方向鍵／WASD | 移動 |
| Z／空白鍵 | 攻擊、對話、確定 |
| X | 法術（消耗法力） |
| C | 定身符（定住妖怪 3 秒） |
| V | 仙丹（回復一顆心） |
| Esc | 暫停選單（儲存進度） |

**第一版內容：** 雲來鎮（樞紐）、迷霧竹林、竹林地窖、赤沙河、彈弓屋小遊戲；3 種敵人；3 格存檔（存在瀏覽器 localStorage）。

**程式結構：**
- `adventure/src/r3d.js`：3D 渲染層（Three.js）。地形、房屋、角色、妖怪、道具全部用幾何體在程式裡組出來，不載入外部模型或圖檔；HUD 和存檔畫面的圖示也是把 3D 模型拍成小圖。只負責「畫」，不改遊戲狀態
- `adventure/src/gfx.js`：2D 像素美術（`?r=2d` 模式用）
- `adventure/src/maps.js`：地圖配置、NPC、敵人、出口
- `adventure/src/game.js`：輸入、戰鬥、對話、小遊戲、存檔；介面（HUD、對話框、選單）畫在 3D 畫面上方的透明畫布
- `adventure/vendor/three.min.js`：Three.js r128（MIT 授權）

**設計原則：** 玩法和系統參考 1996 年 DOS 遊戲的設計（見 [docs/mechanics_spec.md](docs/mechanics_spec.md)）；名稱、角色造型、美術、地圖、劇情、對話全部原創。

**開發用網址參數：** `index.html?map=forest&hero=1&x=31&y=23` 可直接進入指定地圖。
