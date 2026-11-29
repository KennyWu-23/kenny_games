# kenny_games

原創網頁遊戲。

## 雲來奇譚（adventure/）

俯視角 2D 動作冒險，古早 DOS 像素風、神怪題材。主角可選孫悟空或小龍女。

**怎麼玩：** 直接用瀏覽器打開 `adventure/index.html`（不需要安裝或架伺服器）。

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
- `adventure/src/gfx.js`：所有美術（圖塊、角色、道具）都用程式畫，不載入外部圖檔
- `adventure/src/maps.js`：地圖配置、NPC、敵人、出口
- `adventure/src/game.js`：輸入、戰鬥、對話、小遊戲、存檔、繪製

**設計原則：** 玩法和系統參考 1996 年 DOS 遊戲的設計（見 [docs/mechanics_spec.md](docs/mechanics_spec.md)）；名稱、角色造型、美術、地圖、劇情、對話全部原創。

**開發用網址參數：** `index.html?map=forest&hero=1&x=31&y=23` 可直接進入指定地圖。
