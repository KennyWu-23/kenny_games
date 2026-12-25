'use strict';
// 地圖用程式建構（原創配置）。圖塊代號見 gfx.js。
(function () {
  function M(w, h, f) {
    const g = []; for (let y = 0; y < h; y++) g.push(new Array(w).fill(f));
    const m = {
      w, h, g,
      put(x, y, c) { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c; return m; },
      rect(x, y, rw, rh, c) { for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) m.put(i, j, c); return m; },
      frame(c) { for (let i = 0; i < w; i++) { g[0][i] = c; g[h - 1][i] = c; } for (let j = 0; j < h; j++) { g[j][0] = c; g[j][w - 1] = c; } return m; },
      scatter(c, n, seed, x0 = 1, y0 = 1, x1 = w - 2, y1 = h - 2) {
        const r = G.rng(seed); let tries = 0;
        while (n > 0 && tries++ < 6000) { const x = x0 + Math.floor(r() * (x1 - x0 + 1)), y = y0 + Math.floor(r() * (y1 - y0 + 1)); if (g[y][x] === '.') { g[y][x] = c; n--; } }
        return m;
      }
    };
    return m;
  }

  // ── 迷宮：由一格格「房間」拼成，每個房間 20x12 格，剛好一個畫面 ──
  // 房間內：第 0、1 列是上牆（看得到牆面），第 11 列是下牆，第 0、19 行是左右牆；地板是 x 1～18、y 2～10
  // 房間之間用「通道」相連：通道會把兩個房間之間的牆打通（上下通道寬 2 格、在 x 9～10；左右通道高 2 格、在 y 6～7）
  // 通道上可以放門：n 小鑰匙門、N 魔王大門、h 柵門（進房間會關上，打倒房間裡所有妖怪才打開）；門算在 room 參數那個房間
  const RW = 20, RH = 12;
  G.ROOM = { w: RW, h: RH };
  function Dungeon(cols, rows) {
    const m = M(cols * RW, rows * RH, 'w');
    m.room = (rx, ry) => m.rect(rx * RW + 1, ry * RH + 2, RW - 2, RH - 3, 'k');
    m.at = (rx, ry, x, y, c) => m.put(rx * RW + x, ry * RH + y, c);
    m.box = (rx, ry, x, y, w, h, c) => m.rect(rx * RW + x, ry * RH + y, w, h, c);
    m.crack = (rx, ry, side) => { m.door(rx, ry, side); const X = rx * RW, Y = ry * RH; // 裂牆：整條通道（兩邊房間的牆）都是裂石，從哪一邊都炸得開
      if (side === 'down') for (const x of [9, 10]) for (const y of [11, 12, 13]) m.put(X + x, Y + y, 'v');
      if (side === 'up') for (const x of [9, 10]) for (const y of [-1, 0, 1]) m.put(X + x, Y + y, 'v');
      if (side === 'left') for (const y of [6, 7]) for (const x of [-1, 0]) m.put(X + x, Y + y, 'v');
      if (side === 'right') for (const y of [6, 7]) for (const x of [19, 20]) m.put(X + x, Y + y, 'v');
      return m; };
    m.door = (rx, ry, side, c) => {
      const X = rx * RW, Y = ry * RH, cells = [];
      if (side === 'up') for (const x of [9, 10]) cells.push([X + x, Y + 1, 1], [X + x, Y], [X + x, Y - 1]);
      if (side === 'down') for (const x of [9, 10]) cells.push([X + x, Y + 11, 1], [X + x, Y + 12], [X + x, Y + 13]);
      if (side === 'left') for (const y of [6, 7]) cells.push([X, Y + y, 1], [X - 1, Y + y]);
      if (side === 'right') for (const y of [6, 7]) cells.push([X + 19, Y + y, 1], [X + 20, Y + y]);
      for (const [x, y, own] of cells) m.put(x, y, own && c ? c : 'k');
      return m;
    };
    return m;
  }
  // 迷宮裡的物件座標用「房間＋房間內座標」寫，比較好讀：R(rx, ry, x, y, 其他屬性)
  const R = (rx, ry, x, y, o) => Object.assign({ x: rx * RW + x, y: ry * RH + y }, o);
  // 荒墳坡的妖怪位置（依序輪流是殭屍、燈籠鬼、骷髏弓兵、鬼手；建地圖時把這些格子清空，免得卡在樹或墳裡）
  const GRAVE_FOES = [[10, 10], [8, 6], [25, 10], [16, 9], [28, 14], [30, 5], [12, 25], [24, 18], [14, 17], [34, 15], [37, 12], [9, 16]];
  // 蜃氣沙漠的妖怪（一樣在建地圖時把格子清空）
  const DESERT_FOES = [['sandworm', 16, 7], ['sandworm', 22, 17], ['sandworm', 12, 23], ['scorpion', 19, 13], ['scorpion', 11, 26], ['scorpion', 25, 11],
    ['vulture', 15, 4], ['vulture', 19, 26], ['vulture', 26, 21], ['mirage', 17, 12], ['mirage', 25, 27], ['twister', 18, 16], ['twister', 24, 13]];
  // 鳴雷山的妖怪（一樣在建地圖時把格子清空）
  const MOUNT_FOES = [['tbird', 10, 8], ['tbird', 30, 19], ['tbird', 25, 4], ['guard', 9, 18], ['guard', 26, 11], ['guard', 13, 5], ['ballspark', 33, 15], ['ballspark', 13, 19], ['stormlet', 4, 14], ['twister', 6, 18], ['stormlet', 35, 19]];
  // 幽影沼澤的妖怪（一樣在建地圖時把格子清空；遊魂飄在毒沼上也沒關係）
  const SWAMP_FOES = [['frog', 5, 9], ['leech', 20, 8], ['frog', 27, 11], ['frog', 35, 16], ['mud', 6, 20], ['leech', 19, 22], ['mud', 36, 12], ['mud', 33, 27], ['shroom', 3, 5], ['shroom', 25, 9], ['shroom', 16, 4], ['shroom', 37, 17], ['ghost', 30, 17], ['leech', 11, 20]];
  // 千機城的妖怪（一樣在建地圖時把格子清空）：木人、機關弩、滾輪（第 4 個值是滾的方向：h 左右、v 上下）
  const MECH_FOES = [['puppet', 27, 11], ['puppet', 16, 17], ['puppet', 6, 17], ['puppet', 33, 20], ['puppet', 30, 25], ['xbow', 14, 7], ['xbow', 27, 22], ['marionette', 4, 10], ['marionette', 36, 17],
    ['roller', 18, 11, 'h'], ['roller', 31, 13, 'v'], ['marionette', 11, 22], ['roller', 34, 27, 'h']];

  // ── 魚種（釣魚系統）──
  // spot：在哪種水域出現（地圖的 fishSpot）；w：出現權重；val：賣價（0 = 賣不掉）；size：長度範圍（公分）
  // pow：力氣（越大越難收線）；win：上鉤後可以拉竿的秒數；col：[身體色, 腹部／點綴色]；fin：鰭的顏色
  // cond：要符合條件才會出現（rain：下雨的時候；boss_palace：打倒鯰魚大王之後）；前 8 種是第一頁，後 8 種是第二頁
  G.fish = {
    crucian: { name: '小鯽魚', spot: 'pond', w: 50, val: 5, size: [8, 16], pow: 0.8, win: 0.8, col: ['#9aa3ad', '#dfe4ea'], fin: '#7d8792' },
    goldfish: { name: '金魚', spot: 'pond', w: 25, val: 15, size: [6, 12], pow: 0.7, win: 0.6, col: ['#ff8a2a', '#ffd23a'], fin: '#ffb060' },
    koi: { name: '錦鯉', spot: 'pond', w: 9, val: 55, size: [30, 60], pow: 1.35, win: 0.55, col: ['#f4f4f4', '#e23a2c'], fin: '#f4f4f4', rare: true },
    sandal: { name: '破草鞋', spot: 'pond', w: 16, val: 0, size: [22, 26], pow: 0.3, win: 0.9, col: ['#c9a86a', '#8a6a3a'] },
    grass: { name: '草魚', spot: 'river', w: 45, val: 9, size: [30, 60], pow: 1.0, win: 0.75, col: ['#8aa05a', '#e0e0b0'], fin: '#6a8040' },
    catfish: { name: '大鯰魚', spot: 'river', w: 24, val: 27, size: [50, 110], pow: 1.55, win: 0.65, col: ['#5a5048', '#c8b8a0'], fin: '#463e38' },
    redscale: { name: '赤鱗鯉', spot: 'river', w: 7, val: 90, size: [40, 85], pow: 1.9, win: 0.5, col: ['#e0402c', '#ffd23a'], fin: '#ffd23a', rare: true },
    clam: { name: '河蚌', spot: 'river', w: 24, val: 18, size: [8, 15], pow: 0.4, win: 0.9, col: ['#6a7a9a', '#d8e0f0'] },
    rainbow: { name: '虹紋魚', spot: 'pond', w: 10, val: 45, size: [20, 40], pow: 1.1, win: 0.6, col: ['#6a9ac8', '#eef4ff'], fin: '#a088c8', rare: true, cond: 'rain' },
    goldcat: { name: '金鬚鯰', spot: 'river', w: 8, val: 120, size: [60, 120], pow: 1.8, win: 0.5, col: ['#c8a03a', '#f4e4b0'], fin: '#9a7424', rare: true, cond: 'boss_palace' },
    icetrout: { name: '冰鱒', spot: 'frost', w: 45, val: 12, size: [20, 45], pow: 1.0, win: 0.75, col: ['#7aa4c0', '#eef6fa'], fin: '#6a90a8' },
    icefish: { name: '冰魚', spot: 'frost', w: 35, val: 18, size: [8, 16], pow: 0.5, win: 0.85, col: ['#bcdce8', '#f4fbff'], fin: '#a8cadc' },
    sturgeon: { name: '寒潭鱘', spot: 'frost', w: 8, val: 130, size: [80, 160], pow: 2.0, win: 0.45, col: ['#56687a', '#d0d8e0'], fin: '#465664', rare: true },
    snakehead: { name: '鱧魚', spot: 'canal', w: 45, val: 14, size: [30, 70], pow: 1.2, win: 0.7, col: ['#56643e', '#d0cca0'], fin: '#465232' },
    eel: { name: '黑鰻', spot: 'canal', w: 30, val: 24, size: [40, 90], pow: 1.3, win: 0.6, col: ['#3c3c4c', '#8a8a9c'], fin: '#2e2e3a' },
    gearfish: { name: '銅機關魚', spot: 'canal', w: 8, val: 110, size: [20, 30], pow: 1.6, win: 0.5, col: ['#c49a40', '#ecdca4'], fin: '#9a7428', rare: true }
  };
  G.fishSpots = { pond: '雲來鎮池塘', river: '赤沙河', frost: '寒霜嶺的寒潭', canal: '千機城的水道' };

  G.maps = {
    // ── 樞紐：雲來鎮 ──
    hub: {
      name: '雲來鎮', fishSpot: 'pond',
      build() {
        const m = M(40, 30, '.').frame('T');
        m.rect(1, 14, 39, 2, '_').rect(19, 6, 2, 24, '_').rect(18, 2, 4, 4, '_');            // 北邊的盡頭：登雲台
        m.rect(15, 11, 10, 8, 'P').put(16, 12, 'Y').put(23, 12, 'Y').put(16, 17, 'Y').put(23, 17, 'Y');
        m.put(14, 13, 'L').put(25, 13, 'L').put(14, 16, 'L').put(25, 16, 'L');
        // 彈弓屋（左上）與民宅（右上）
        m.rect(4, 3, 7, 3, 'R').rect(4, 6, 7, 2, 'H').put(7, 7, 'D').rect(7, 8, 1, 6, '_');
        m.rect(28, 3, 7, 3, 'R').rect(28, 6, 7, 2, 'H').rect(27, 8, 9, 1, 'f');
        m.rect(28, 19, 6, 4, '~');
        // 南邊的崖壁與石獅
        m.rect(1, 25, 38, 2, '#').put(19, 25, '_').put(20, 25, '_').put(19, 26, 'X').put(20, 26, 'X');
        m.scatter('T', 26, 101).scatter('b', 30, 202).scatter('o', 6, 303);
        m.put(0, 14, '_').put(0, 15, '_');                                          // 往西到蜃氣沙漠的路口
        m.put(31, 7, 'D').rect(31, 8, 1, 6, '_');                                    // 東北的民宅改成雜貨鋪：開一扇門、鋪一條小路到大路
        m.rect(3, 18, 7, 3, 'R').rect(3, 21, 7, 2, 'H').put(6, 22, 'D').rect(2, 17, 9, 1, '.').rect(6, 23, 13, 1, '_'); // 西南的客棧
        return m;
      },
      ents: [
        { type: 'npc', id: 'tudi', spr: 'elder', x: 21, y: 13 },
        { type: 'altar', x: 17.5, y: 13 },
        { type: 'board', x: 21, y: 16 },                                    // 任務告示牌：懸賞打倒各地的妖怪                                  // 鎮雲珠的供台：拿回幾片碎片，珠子就亮幾瓣
        { type: 'npc', id: 'villager', spr: 'villager', x: 11, y: 16 },
        { type: 'npc', id: 'fisher', spr: 'fisher', x: 27, y: 20 },
        { type: 'sign', x: 18, y: 16, text: ['【雲來鎮方位圖】', '東：迷霧竹林　　南：赤沙河　　西：蜃氣沙漠', '北：登雲台　　西北：彈弓屋　　東南：釣魚池', '東北：雜貨鋪（紅色、綠色泉水）　　西南：客棧（住一晚、記錄進度）'] },
        { type: 'cloudpad', x: 19.5, y: 4, to: 'skyway', tx: 19, ty: 25, dir: 1 }
      ],
      exits: [
        { x: 39, y: 14, w: 1, h: 2, to: 'forest', tx: 1, ty: 13, dir: 3 },
        { x: 0, y: 14, w: 1, h: 2, to: 'desert', tx: 38, ty: 14, dir: 2 },
        { x: 19, y: 29, w: 2, h: 1, to: 'river', tx: 19, ty: 1, dir: 0 },
        { x: 7, y: 7, w: 1, h: 1, to: 'shop', tx: 10, ty: 9, dir: 1 },
        { x: 31, y: 7, w: 1, h: 1, to: 'store', tx: 10, ty: 9, dir: 1 },
        { x: 6, y: 22, w: 1, h: 1, to: 'inn', tx: 10, ty: 9, dir: 1 }
      ]
    },

    // ── 東：迷霧竹林 ──
    forest: {
      name: '迷霧竹林', fog: 0.4, fogCol: [196, 212, 204], fogR: 84,  // 淡淡的白霧，只遮住遠處（教學區，比幽影沼澤的濃霧淡很多）
      build() {
        const m = M(44, 28, '.').frame('B');
        m.rect(0, 13, 30, 2, '_');
        m.rect(20, 0, 2, 13, '_');                                                   // 往北到鳴雷山的山路
        m.scatter('G', 14, 11, 24, 3, 41, 11).scatter('B', 70, 404).scatter('b', 24, 505).scatter('o', 5, 606);
        m.rect(30, 18, 8, 4, 'b').rect(29, 22, 10, 1, '_').rect(29, 15, 2, 7, '_');
        m.rect(30, 13, 14, 2, '_').put(41, 12, '.');                                     // 往東到幽影沼澤的路
        m.rect(37, 1, 1, 6, 'B').rect(37, 6, 6, 1, 'B').rect(38, 1, 5, 5, '.').put(40, 6, 'M').rect(38, 7, 4, 1, '.'); // 東北：竹叢圍住的小空地，入口被陰氣擋住（後期：長明燈）
        return m;
      },
      hidden: [{ x: 34, y: 21, to: 'S' }],
      ents: [
        { type: 'sign', x: 5, y: 12, text: ['【迷霧竹林】', '遊魂出沒，請勿逗留。', '聽說茂密的草叢底下別有洞天。'], more: ['霧裡藏著霧鬼，平常看不見也打不到，\n只露出兩點青光。等牠撲過來、喘口氣的時候再打！'] },
        { type: 'sign', x: 22, y: 11, text: ['往北：鳴雷山', '山口終年颳著狂風，聽說沒有人走得上去。'] },
        { type: 'sign', x: 39, y: 7, text: ['竹叢的缺口被一團黑漆漆的陰氣堵住了。', '刀棍、火都散不掉……要是有更亮的光就好了。'] },
        { type: 'chest', id: 'c_forest_gold', item: 'money', amount: 150, x: 40, y: 2 },
        { type: 'sign', x: 41, y: 12, text: ['往東：幽影沼澤', '終年起霧，毒沼遍地。聽說沒有人走得過去。'] },
        // 墳地一帶有跳屍；竹林裡有跳跳花、地鼠精、大黃蜂
        { type: 'ghost', x: 26, y: 8 }, { type: 'hopz', x: 33, y: 9 }, { type: 'hopz', x: 35, y: 9 },
        { type: 'ghost', x: 26, y: 20 }, { type: 'bee', x: 40, y: 16 }, { type: 'bee', x: 14, y: 6 },
        { type: 'hopper', x: 8, y: 9 }, { type: 'hopper', x: 16, y: 22 }, { type: 'mole', x: 23, y: 17 }, { type: 'mole', x: 11, y: 17 },
        { type: 'archer', x: 20, y: 21 }, { type: 'archer', x: 41, y: 23 },
        { type: 'mistghost', x: 10, y: 21 }, { type: 'mistghost', x: 31, y: 5 }   // 霧鬼：藏在霧裡
      ],
      exits: [
        { x: 0, y: 13, w: 1, h: 2, to: 'hub', tx: 38, ty: 14, dir: 2 },
        { x: 20, y: 0, w: 2, h: 1, to: 'mountain', tx: 19, ty: 28, dir: 1 },
        { x: 43, y: 13, w: 1, h: 2, to: 'swamp', tx: 1, ty: 14, dir: 3 },
        { x: 34, y: 21, w: 1, h: 1, to: 'cellar', tx: 2, ty: 3, dir: 0, tile: 'S' }
      ]
    },

    // ── 第 1 座迷宮：竹林地窖（3x3 的房間格，用了 8 間）──
    //   (0,0) 大鑰匙房   (1,0) 魔王房（大門）  (2,0) 寶物房（霹靂彈）
    //   (0,1) 西廂       (1,1) 中央大廳        (2,1) 東廂
    //   (0,2) 遊魂房     (1,2) 入口            (2,2) 罐子房
    // 流程：遊魂房清房得小鑰匙①、罐子房打破藍罐得小鑰匙② → 大廳兩側的鎖門 → 西廂：踩綠踩板、把石墩推上紅踩板，打開往北的石閘門 → 西邊拿大鑰匙、東邊拿霹靂彈 → 大廳北邊的魔王大門
    cellar: {
      // 2026-12-25 重新規劃（docs/dungeon_redesign.html 第 1 座）：竹根一節一節往地底鑽的蛇形地窖——入口在左上、魔王在最深的右下。
      // 前半段只有一條路（入口 → 竹筍迴廊 → 遊魂房 → 石墩房 → 寶物房），拿到霹靂彈後把相鄰房間之間的裂牆炸開，整座地窖從一條線變成一張網。
      // 房間長相：竹根叢（3）把房間隔成彎彎曲曲的走道，竹筍（1）割得掉、過一陣子又長回來
      name: '竹林地窖', indoor: true, dungeon: true, tier: 0, bossHp: 16, ver: 2, spring: [0, 0, 3, 9],
      build() {
        const m = Dungeon(3, 3);
        // 每間房間的地板（房間內 x 1～18、y 2～10）：. 地板、3 竹根叢、1 竹筍、u 往上的樓梯
        const ROOMS = {
          '0,0': [ // A 入口：樓梯下來，竹根叢圍出一條彎路；南邊的牆有裂縫（現在炸不開，先記住）
            '.u..3........3....',
            '....3........3....',
            '....3...3333.3....',
            '........3.........',
            '3333....3.........',
            '........3....3333.',
            '....3........3....',
            '....3...33...3....',
            '....3.........3...'],
          '1,0': [ // B 竹筍迴廊：割開竹筍才過得去；地圖寶箱藏在東北角的竹筍堆裡
            '....3....3...1111.',
            '....3.1..3...1..1.',
            '....3.1..3...1..1.',
            '......1..3...1111.',
            '...3331..1........',
            '......1..1........',
            '..3...3..3..33333.',
            '..3...3.......3...',
            '..3...3.........3.'],
          '2,0': [ // C 遊魂房：竹根叢圍成一圈，清房後中間出現小鑰匙①
            '..................',
            '..33..........33..',
            '..3....3333....3..',
            '.......3..3.......',
            '.......3..3.......',
            '..................',
            '..3....33.3....3..',
            '..33..........33..',
            '..................'],
          '2,1': [ // D 石墩踩板房：把石墩沿著竹根叢中間的路推上紅踩板，再踩綠踩板，往西的石閘門打開
            '......3.......3...',
            '..3...3.......3...',
            '..3...3..33...3...',
            '..3...3..3........',
            '.........3....33..',
            '..................',
            '..33..3......3....',
            '......3......3....',
            '......3......3....'],
          '1,1': [ // E 寶物房（地窖正中央）：竹筍圍住寶箱；四面牆，三面是裂牆
            '..................',
            '.33............33.',
            '.33...111111...33.',
            '......1....1......',
            '......1....1......',
            '......1....1......',
            '......111.11......',
            '.33............33.',
            '.33............33.'],
          '0,1': [ // F 弓手房：弓箭手躲在竹根叢後面；藍罐裡有小鑰匙②
            '...3...........3..',
            '...3..33..33...3..',
            '...3...........3..',
            '......3....3......',
            '......3....3......',
            '......3....3......',
            '...3...........3..',
            '...3..33..33...3..',
            '...3...........3..'],
          '0,2': [ // G 大鑰匙房：清房後，竹筍圍住的小空地出現大鑰匙
            '......3...........',
            '.33...3...1111..3.',
            '.3....3...1..1..3.',
            '......3...1..1....',
            '..........1111....',
            '.3333.............',
            '.......333...33...',
            '...1......3....3..',
            '...1......3.......'],
          '1,2': [ // H 靈泉前廳：魔王房前的靈泉；北邊的裂牆炸開就接回寶物房
            '..3............3..',
            '..3....3..3....3..',
            '..................',
            '....3........3....',
            '..................',
            '..................',
            '....3........3....',
            '..3....3..3....3..',
            '..3............3..'],
          '2,2': [ // I 魔王房：四角的老竹樁
            '..................',
            '..3............3..',
            '..................',
            '..................',
            '..................',
            '..................',
            '..................',
            '..3............3..',
            '..................']
        };
        for (const [k, rows] of Object.entries(ROOMS)) { const [rx, ry] = k.split(',').map(Number); m.room(rx, ry); rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') m.at(rx, ry, i + 1, j + 2, c); })); }
        // 通道與門：A→B→C 一條路；C↓D 小鑰匙門；D←E 石閘門（踩板）；F↓G 小鑰匙門；G→H；H→I 魔王大門
        m.door(0, 0, 'right').door(1, 0, 'right').door(2, 0, 'down', 'n').door(2, 1, 'left', '!').door(0, 1, 'down', 'n').door(0, 2, 'right').door(1, 2, 'right', 'N');
        m.at(2, 2, 0, 6, 'h').at(2, 2, 0, 7, 'h'); // 魔王房：進門後身後的柵門關上，打倒魔王才會打開
        // 裂牆（整條通道都是裂石，從哪一邊炸都炸得開）：E←F 要炸開才走得下去；A↓F、B↓E、E↓H 是回頭的捷徑
        m.crack(1, 1, 'left').crack(0, 0, 'down').crack(1, 0, 'down').crack(1, 1, 'down');
        return m;
      },
      // 石墩踩板房：紅踩板（西北）用石墩壓住、綠踩板（東南）踩一下 → 往西的石閘門打開
      plates: [{ need: [[45, 16], [57, 21]], set: [[40, 18, 'k'], [40, 19, 'k']], msg: '喀啦一聲，往西的石閘門打開了！' }],
      ents: [
        // A 入口
        R(0, 0, 7, 9, { type: 'sign', text: ['【竹林地窖】', '竹根在地底下盤成一條彎彎曲曲的路。', '上鎖的門要用小鑰匙打開；藍色的罐子打得破。'], more: ['受了傷就回到入口，喝一口靈泉，\n體力和法力都會全部回滿。'] }),
        R(0, 0, 12, 10, { type: 'sign', text: ['南邊的牆上有一道道竹根撐出來的裂縫。', '用普通的武器是打不開的……'] }),
        R(0, 0, 17, 2, { type: 'pot' }), R(0, 0, 17, 3, { type: 'pot', grey: true }), R(0, 0, 1, 10, { type: 'pot' }),
        // B 竹筍迴廊
        R(1, 0, 5, 8, { type: 'sign', text: ['地上冒出好多竹筍，擋住了路。', '竹筍用武器割得掉——不過過一陣子又會長回來。'] }),
        R(1, 0, 12, 9, { type: 'ghost' }), R(1, 0, 16, 9, { type: 'mistghost' }),
        R(1, 0, 18, 10, { type: 'pot' }), R(1, 0, 1, 2, { type: 'pot' }),
        // C 遊魂房：清房後出現寶箱（小鑰匙①）
        R(2, 0, 4, 4, { type: 'ghost' }), R(2, 0, 15, 4, { type: 'ghost' }), R(2, 0, 13, 9, { type: 'ghost' }),
        R(2, 0, 9, 6, { type: 'chest', id: 'c_cel_k1', item: 'key', clear: true }),
        R(2, 0, 1, 10, { type: 'pot' }), R(2, 0, 18, 10, { type: 'pot' }),
        // D 石墩踩板房
        R(2, 1, 5, 4, { type: 'plate', heavy: true }), R(2, 1, 17, 9, { type: 'plate' }), R(2, 1, 16, 7, { type: 'block' }),
        R(2, 1, 12, 2, { type: 'sign', text: ['西邊的石閘門連著地上的兩塊踩板。', '綠色的踩一下就會卡住；紅色的要一直有東西壓著，門才開得了。'], more: ['石墩推得動：正對著它一直推就好。\n推錯了，走出房間再回來，石墩會回到原位。'] }),
        R(2, 1, 2, 9, { type: 'archer' }), R(2, 1, 17, 2, { type: 'archer' }),
        R(2, 1, 1, 2, { type: 'pot' }), R(2, 1, 18, 4, { type: 'pot' }),
        // E 寶物房：清房後出現寶箱（霹靂彈）
        R(1, 1, 3, 6, { type: 'archer' }), R(1, 1, 16, 7, { type: 'archer' }), R(1, 1, 4, 9, { type: 'ghost' }), R(1, 1, 15, 3, { type: 'ghost' }), R(1, 1, 9, 3, { type: 'mistghost' }),
        R(1, 1, 9, 6, { type: 'chest', id: 'c_cel_bomb', item: 'bomb', clear: true }), // id 沿用原本的，舊存檔拿過的不會再拿一次
        R(1, 1, 12, 10, { type: 'sign', text: ['這間房間在地窖的正中央。', '北、西、南三面的牆都有裂縫……'], more: ['霹靂彈放在裂牆前面，退開等它爆炸。\n炸開的裂牆就一直通著，回頭的路會近很多。'] }),
        // F 弓手房：藍罐裡有小鑰匙②；清房後出現羅盤
        R(0, 1, 2, 3, { type: 'archer' }), R(0, 1, 17, 9, { type: 'archer' }), R(0, 1, 9, 6, { type: 'ghost' }),
        ...[[1, 2], [2, 2], [1, 10], [18, 2], [18, 10], [17, 10]].map(([x, y], i) => R(0, 1, x, y, { type: 'pot', key: i === 4 ? 'cel_k2' : null })),
        // G 大鑰匙房：清房後出現寶箱（大鑰匙）
        R(0, 2, 4, 4, { type: 'turret' }), R(0, 2, 17, 9, { type: 'turret' }),
        R(0, 2, 8, 9, { type: 'ghost' }), R(0, 2, 16, 3, { type: 'ghost' }), R(0, 2, 3, 9, { type: 'archer' }),
        R(0, 2, 12, 5, { type: 'chest', id: 'c_cel_bk', item: 'bigkey', clear: true }),
        // H 靈泉前廳
        R(1, 2, 9, 6, { type: 'spring' }),
        R(1, 2, 13, 4, { type: 'sign', text: ['東邊的大門後面有股妖氣。', '要用「大鑰匙」才打得開。'] }),
        R(1, 2, 1, 2, { type: 'pot' }), R(1, 2, 18, 2, { type: 'pot' }), R(1, 2, 1, 10, { type: 'pot' }),
        // I 魔王房：青竹妖守著土地公令牌；打倒牠會掉下蟠桃，並出現令牌的寶箱
        R(2, 2, 10, 6, { type: 'boss', name: '青竹妖' }),
        R(2, 2, 10, 3, { type: 'chest', id: 'c_token', item: 'token', clear: true })
      ],
      exits: [{ x: 2, y: 2, w: 1, h: 1, to: 'forest', tx: 34, ty: 22, dir: 0 }]
    },

    // ── 彈弓屋 ──
    shop: {
      name: '彈弓屋', indoor: true, gallery: true,
      // 後牆是靶場（燈籠靶在銅桿上左右跑），紅繩欄杆隔開射擊區；左邊彈弓架、彈丸桶、長椅，右邊老闆的櫃台、賞品櫃、價目牌
      build() { return M(20, 12, 'F').frame('W').rect(1, 1, 18, 2, 'W').rect(1, 4, 18, 1, '+').rect(1, 5, 2, 1, '+').rect(17, 5, 2, 1, '+').rect(15, 6, 3, 1, 'c').put(14, 7, '+').put(1, 7, '+').rect(2, 8, 2, 1, '+').put(1, 9, '+').put(18, 9, '+').put(10, 10, '^'); },
      decor: [['gallery', 1, 1], ['runner', 9, 5], ['railing', 3, 4], ['slingRack', 1, 5], ['prizeCab', 17, 5], ['priceBoard', 14, 7], ['barrel', 1, 7], ['bench', 2, 8], ['plant', 1, 9], ['plant', 18, 9]],
      ents: [{ type: 'npc', id: 'owner', spr: 'owner', x: 16, y: 7 }],
      exits: [{ x: 10, y: 10, w: 1, h: 1, to: 'hub', tx: 7, ty: 8, dir: 0 }]
    },

    store: {
      name: '雜貨鋪', indoor: true,
      // 掌櫃站在後牆的貨架前、隔著長櫃台做生意；左邊百子藥櫃和米袋、右邊布疋架和罈罐架；前面菜籃桌、傘罈、兩個陶罐
      build() { return M(20, 12, 'F').frame('W').rect(1, 1, 18, 2, 'W').rect(1, 3, 5, 2, '+').rect(15, 3, 4, 2, '+').rect(6, 4, 9, 1, ')').rect(2, 7, 2, 1, '+').put(17, 7, '+').put(1, 9, '+').put(18, 9, '+').put(10, 10, '^'); },
      decor: [['storeWall', 1, 1], ['storeRug', 7, 6], ['herbCabinet', 1, 4], ['sacks', 4, 4], ['clothRack', 15, 4], ['jarShelf', 17, 4], ['storeCounter', 6, 4], ['basketTable', 2, 7], ['umbrellaJar', 17, 7], ['plant', 1, 9], ['plant', 18, 9]],
      ents: [{ type: 'npc', id: 'merchant', spr: 'merchant', x: 10, y: 3 }, { type: 'pot', x: 5, y: 8 }, { type: 'pot', x: 14, y: 8 }],
      exits: [{ x: 10, y: 10, w: 1, h: 1, to: 'hub', tx: 31, ty: 8, dir: 0 }]
    },
    inn: {
      name: '客棧', indoor: true,
      // 老闆娘站在後牆前、隔著櫃台招呼客人；左邊兩組酒罈、右邊往二樓的樓梯；前面兩張飯桌
      build() { return M(20, 12, 'F').frame('W').rect(1, 1, 18, 2, 'W').rect(1, 3, 6, 2, '+').rect(14, 3, 5, 2, '+').rect(7, 4, 7, 1, ')').rect(2, 7, 3, 1, '+').rect(15, 7, 3, 1, '+').put(1, 9, '+').put(18, 9, '+').put(10, 10, '^'); },
      decor: [['innWall', 1, 1], ['innRug', 9, 5], ['wineJars', 1, 4], ['wineJars', 4, 4], ['stairs', 14, 4], ['innCounter', 7, 4], ['diningTable', 2, 7], ['diningTable', 15, 7], ['plant', 1, 9], ['plant', 18, 9]],
      ents: [{ type: 'npc', id: 'innkeeper', spr: 'innkeeper', x: 10, y: 3 }],
      exits: [{ x: 10, y: 10, w: 1, h: 1, to: 'hub', tx: 6, ty: 23, dir: 0 }]
    },

    // ── 南：赤沙河 ──
    // 河水往東流（flow）：踩在淺灘急流 r 上會被往東推
    river: {
      name: '赤沙河', fishSpot: 'river', flow: [1, 0],
      build() {
        const m = M(40, 30, '.').frame('T');
        m.rect(19, 0, 2, 29, '_').rect(1, 11, 38, 1, '_').rect(1, 17, 38, 1, '_');
        m.rect(1, 12, 38, 5, '~').rect(19, 12, 2, 5, '=');
        m.scatter('T', 30, 707).scatter('b', 30, 808).scatter('o', 8, 909);
        // 東南角：一圈大石頭圍住寶箱，北邊那顆有裂縫——要用霹靂彈炸開
        m.rect(20, 24, 5, 5, 'o').rect(21, 25, 3, 3, '_').put(22, 24, 'v').rect(21, 22, 3, 2, '.');
        // 河心小島：往下通到河底水府的石階，被一圈石頭和一顆裂石擋住；從南岸踩著淺灘急流過去
        m.rect(30, 13, 5, 2, '.').put(31, 13, 'o').put(33, 13, 'o').put(31, 14, 'o').put(33, 14, 'o').put(32, 13, 'S').put(32, 14, 'v');
        m.rect(30, 15, 5, 2, 'r');
        // 西邊小島：島上有機關開關，要站在北岸用伸縮棍隔著河打；打中後會架起一座橋
        m.rect(6, 14, 5, 2, '.').put(8, 14, 'j');
        // 西南：往赤焰谷的小路
        m.rect(0, 21, 9, 2, '_');
        // 東邊：往荒墳坡的小路，被兩顆障眼法變出來的假石頭（Q）堵住，要用照妖鏡照開
        m.rect(21, 19, 15, 4, '.').rect(36, 18, 3, 6, 'T').rect(19, 20, 21, 2, '_').put(37, 20, 'Q').put(37, 21, 'Q');
        m.rect(24, 13, 3, 2, '.').put(25, 10, '.');                                          // 河中間的小沙洲（後期：寒冰珠凍出冰路，或飛雲履跳過去）
        m.put(30, 12, '=');                                                                   // 河心小島北邊的小木橋（橋頭的木閂門從島上才拉得開）
        return m;
      },
      switches: [{ x: 8, y: 14, set: [[7, 12, '='], [7, 13, '=']], msg: '河面上架起了一座橋！' }],
      ents: [
        { type: 'turret', x: 18, y: 13 }, { type: 'turret', x: 21, y: 15 }, { type: 'carp', x: 12, y: 14 }, { type: 'carp', x: 27, y: 15 },
        { type: 'archer', x: 10, y: 22 }, { type: 'archer', x: 31, y: 24 }, { type: 'archer', x: 30, y: 6 },
        { type: 'kappa', x: 26, y: 8 }, { type: 'kappa', x: 8, y: 26 }, { type: 'crab', x: 13, y: 19 }, { type: 'crab', x: 33, y: 19 },
        { type: 'twister', x: 27, y: 21 }, { type: 'twister', x: 5, y: 21 },
        { type: 'chest', id: 'c_heart', item: 'peachbit', x: 22, y: 26 },
        { type: 'chest', id: 'c_river_gold', item: 'gourd', x: 9, y: 15 }, // 第一個葫蘆瓶：伸縮棍打開關架橋才到得了
        { type: 'chest', id: 'c_river_isle', item: 'money', amount: 120, x: 25, y: 13 },
        { type: 'sign', x: 25, y: 10, text: ['河中間的小沙洲上有個寶箱。', '水流這麼急，游是游不過去的……要是水面能結冰就好了。'] },
        { type: 'bargate', x: 30, y: 12, from: 's', msg: '從島上拉開了木橋的門閂！以後從北岸就能直接走上小島了。' },
        { type: 'sign', x: 17, y: 27, text: ['【赤沙河】', '河心的小島底下，據說有一座河伯的水府。', '最近水府裡的鯰魚大王作怪，連河水都染紅了。'] },
        { type: 'sign', x: 4, y: 20, text: ['【往西：赤焰谷】', '谷裡到處是熔岩，小心別踩進去。'] },
        { type: 'sign', x: 34, y: 19, text: ['【往東：荒墳坡】', '路被幾顆石頭堵住了……', '這幾顆石頭陰森森的，好像在發著微光。'] }
      ],
      exits: [
        { x: 19, y: 0, w: 2, h: 1, to: 'hub', tx: 19, ty: 28, dir: 1 },
        { x: 39, y: 20, w: 1, h: 2, to: 'grave', tx: 1, ty: 14, dir: 3 },
        { x: 0, y: 21, w: 1, h: 2, to: 'valley', tx: 38, ty: 21, dir: 2 },
        { x: 32, y: 13, w: 1, h: 1, to: 'palace', tx: 30, ty: 32, dir: 1, tile: 'S' }
      ]
    },

    // ── 第 2 座迷宮：河底水府（3x3 的房間格，9 間全用）──
    //   (0,0) 大鑰匙房   (1,0) 魔王房（鯰魚大王）  (2,0) 寶物房（水龍珠）
    //   (0,1) 河童房     (1,1) 中央大廳           (2,1) 東廂（往北的通道被裂石擋住）
    //   (0,2) 急流房     (1,2) 入口               (2,2) 螃蟹房（入口被裂石擋住）
    // 流程：入口東邊用霹靂彈炸開 → 螃蟹房清房得小鑰匙①；入口西邊逆著急流走到底，打破藍罐得小鑰匙②
    //       → 大廳兩側的鎖門 → 西邊拿大鑰匙；東邊再炸一次裂石，拿水龍珠 → 大廳北邊的魔王大門
    palace: {
      name: '河底水府', indoor: true, dungeon: true, tier: 0, bossHp: 18, theme: 'water', flow: [1, 0],
      build() {
        const m = Dungeon(3, 3);
        for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 3; rx++) m.room(rx, ry);
        m.door(1, 2, 'up').door(1, 2, 'left').door(1, 2, 'right', 'v');
        m.door(1, 1, 'left', 'n').door(1, 1, 'right', 'n').door(1, 1, 'up', 'N');
        m.door(0, 1, 'up').door(0, 0, 'down', 'h').door(2, 0, 'down', 'h');
        m.at(2, 1, 9, 1, 'v').at(2, 1, 10, 1, 'v');
        // 入口：上樓的樓梯、兩盞燈、兩個小水池
        m.at(1, 2, 10, 10, 'u').at(1, 2, 7, 3, 'L').at(1, 2, 12, 3, 'L').box(1, 2, 2, 3, 3, 2, '~').box(1, 2, 15, 3, 3, 2, '~');
        // 急流房：中間一大片往東流的急流，要逆流往西走
        m.box(0, 2, 6, 2, 8, 9, 'r').box(0, 2, 2, 2, 1, 3, 'w').box(0, 2, 2, 8, 1, 3, 'w');
        // 螃蟹房：上下兩排水池
        m.box(2, 2, 4, 3, 3, 2, '~').box(2, 2, 13, 3, 3, 2, '~').box(2, 2, 4, 8, 3, 2, '~').box(2, 2, 13, 8, 3, 2, '~');
        // 中央大廳：中間的水池、大門兩側的燈
        m.box(1, 1, 7, 5, 6, 3, '~').at(1, 1, 7, 3, 'L').at(1, 1, 12, 3, 'L');
        // 河童房：兩道矮牆
        m.box(0, 1, 6, 2, 1, 4, 'w').box(0, 1, 13, 7, 1, 4, 'w');
        // 大鑰匙房：水池（有水妖）
        m.box(0, 0, 6, 4, 8, 3, '~');
        // 東廂：一條往東流的水道，中間一座橋
        m.box(2, 1, 1, 5, 18, 2, 'r');
        // 寶物房：四根柱子
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(2, 0, x, y, 'w');
        // 魔王房：中間一大片深水池，鯰魚大王在裡面游；進門後柵門關上
        m.box(1, 0, 5, 4, 10, 5, '~').at(1, 0, 9, 11, 'h').at(1, 0, 10, 11, 'h');
        return m;
      },
      ents: [
        // 入口
        R(1, 2, 5, 8, { type: 'sign', text: ['【河底水府】', '有裂縫的石頭，可以用霹靂彈炸開。', '急流會把人往下游（東邊）推，逆流走會比較慢。'] }),
        R(1, 2, 3, 9, { type: 'pot' }), R(1, 2, 16, 9, { type: 'pot' }),
        // 螃蟹房：清房後出現寶箱（小鑰匙①）
        R(2, 2, 9, 3, { type: 'crab' }), R(2, 2, 5, 8, { type: 'carp' }), R(2, 2, 16, 7, { type: 'crab' }),
        R(2, 2, 9, 6, { type: 'chest', id: 'c_pal_k1', item: 'key', clear: true }),
        R(2, 2, 2, 2, { type: 'pot' }), R(2, 2, 17, 2, { type: 'pot', grey: true }), R(2, 2, 17, 10, { type: 'pot' }),
        // 急流房：最西邊的藍罐藏著小鑰匙②
        R(0, 2, 10, 4, { type: 'jelly' }), R(0, 2, 8, 8, { type: 'jelly' }),
        R(0, 2, 2, 6, { type: 'pot', key: 'pal_k2' }), R(0, 2, 2, 7, { type: 'pot', grey: true }), R(0, 2, 3, 6, { type: 'pot', grey: true }),
        // 中央大廳
        R(1, 1, 3, 4, { type: 'kappa' }), R(1, 1, 9, 6, { type: 'carp' }),
        R(1, 1, 5, 9, { type: 'sign', text: ['北邊大門的深處住著鯰魚大王。', '聽說牠嘴巴一張，什麼東西都往肚子裡吞……'] }),
        // 河童房
        R(0, 1, 3, 9, { type: 'kappa' }), R(0, 1, 10, 4, { type: 'kappa' }), R(0, 1, 16, 3, { type: 'crab' }),
        R(0, 1, 9, 9, { type: 'pot' }), R(0, 1, 17, 9, { type: 'pot' }),
        // 大鑰匙房：清房後出現寶箱（大鑰匙）
        R(0, 0, 9, 5, { type: 'carp' }), R(0, 0, 3, 3, { type: 'kappa' }), R(0, 0, 16, 3, { type: 'kappa' }), R(0, 0, 16, 9, { type: 'crab' }),
        R(0, 0, 10, 9, { type: 'chest', id: 'c_pal_bk', item: 'bigkey', clear: true }),
        // 東廂
        R(2, 1, 5, 3, { type: 'crab' }), R(2, 1, 14, 9, { type: 'crab' }), R(2, 1, 9, 8, { type: 'jelly' }),
        R(2, 1, 2, 9, { type: 'pot' }), R(2, 1, 17, 2, { type: 'pot' }),
        // 寶物房：清房後出現寶箱（水龍珠）
        R(2, 0, 9, 3, { type: 'kappa' }), R(2, 0, 5, 6, { type: 'jelly' }), R(2, 0, 14, 6, { type: 'jelly' }), R(2, 0, 16, 9, { type: 'crab' }),
        R(2, 0, 9, 6, { type: 'chest', id: 'c_pal_water', item: 'water', clear: true }),
        // 魔王房：鯰魚大王；打倒後掉蟠桃，出現寶箱（伸縮棍）
        R(1, 0, 10, 6, { type: 'boss', kind: 'catfish', name: '鯰魚大王', pool: [5, 4, 10, 5] }),
        R(1, 0, 10, 2, { type: 'chest', id: 'c_pal_pole', item: 'pole', clear: true })
      ],
      exits: [{ x: 30, y: 34, w: 1, h: 1, to: 'river', tx: 32, ty: 15, dir: 0 }]
    },

    // ── 西南：赤焰谷（第 3 區）──
    // 熔岩 l：主角踩進去會燙傷、被送回剛才站的地方；妖怪不會走進去。中間一條南北向的熔岩河把山谷分成東西兩半：
    // 從東邊（赤沙河）進來，要站在河岸用伸縮棍打對岸的機關柱，才會架起橋。熔岩湖中間的小島上有寶箱，要有飛雲履才跳得過去
    valley: {
      name: '赤焰谷', theme: 'ash', lava: true,
      build() {
        const m = M(40, 30, '.').frame('#');
        m.rect(26, 21, 14, 2, '_').rect(1, 21, 22, 2, '_').rect(5, 5, 2, 16, '_');  // 東邊入口的路、過橋往西的路、往北到熔岩窟的路
        m.rect(23, 1, 3, 28, 'l');                                                  // 熔岩河
        m.rect(3, 2, 5, 2, 'o').put(3, 4, 'o').put(4, 4, 'o').put(6, 4, 'o').put(7, 4, 'o').put(5, 4, 'S'); // 熔岩窟的入口：一圈大石頭圍著往下的石階
        m.rect(10, 8, 5, 3, 'l').rect(16, 13, 4, 3, 'l').rect(30, 6, 5, 3, 'l').rect(32, 26, 4, 2, 'l'); // 幾處熔岩池
        m.rect(9, 23, 9, 6, 'l');                                                   // 熔岩湖
        m.put(22, 20, 'j');                                                         // 對岸的機關柱
        m.scatter('o', 16, 1301).scatter('K', 22, 1302);
        m.rect(12, 25, 3, 3, '.');                                                  // 湖中的小島（最後才放，免得長出枯樹）
        // 往西到寒霜嶺：一道兩格寬的熔岩溝擋在路口，要有飛雲履才跳得過去
        m.rect(1, 9, 3, 8, 'l').rect(4, 12, 3, 2, '_').rect(0, 12, 2, 2, '_');
        m.rect(34, 1, 3, 2, '.');                                                   // 東北角：從蜃氣沙漠的陡沙坡滑下來的地方（爬不回去）
        return m;
      },
      switches: [{ x: 22, y: 20, set: [[23, 21, '='], [24, 21, '='], [25, 21, '='], [23, 22, '='], [24, 22, '='], [25, 22, '=']], msg: '熔岩河上架起了一座橋！' }],
      ents: [
        { type: 'sign', x: 34, y: 19, text: ['【赤焰谷】', '地上的熔岩一踩就燙傷，千萬小心。', '北邊的熔岩窟裡，住著全身冒火的火鴉王。'] },
        { type: 'sign', x: 28, y: 19, text: ['熔岩河的對岸有一根機關柱。', '棍子要是能伸長，說不定搆得到……'] },
        // 東半邊
        { type: 'salamander', x: 31, y: 13 }, { type: 'firebat', x: 35, y: 24 }, { type: 'magma', x: 29, y: 25 }, { type: 'turret', x: 36, y: 10 },
        // 西半邊
        { type: 'wisp', x: 9, y: 14 }, { type: 'wisp', x: 18, y: 6 }, { type: 'magma', x: 13, y: 18 }, { type: 'magma', x: 8, y: 16 },
        { type: 'sign', x: 6, y: 11, text: ['【往西：寒霜嶺】', '熔岩溝的對面就是上山的路。', '要是能一躍而過就好了……'] },
        { type: 'salamander', x: 19, y: 18 }, { type: 'salamander', x: 9, y: 4 }, { type: 'firebat', x: 15, y: 4 }, { type: 'firebat', x: 20, y: 25 },
        { type: 'chest', id: 'c_valley_heart', item: 'peachbit', x: 13, y: 26 },
        { type: 'chest', id: 'c_valley_gold', item: 'money', amount: 80, x: 37, y: 3 },
        { type: 'sign', x: 34, y: 1, text: ['上面是蜃氣沙漠的陡沙坡。', '沙子一直往下滑，爬不上去。'] }
      ],
      exits: [
        { x: 39, y: 21, w: 1, h: 2, to: 'river', tx: 1, ty: 21, dir: 3 },
        { x: 0, y: 12, w: 1, h: 2, to: 'frost', tx: 38, ty: 12, dir: 2 },
        { x: 5, y: 4, w: 1, h: 1, to: 'lavacave', tx: 30, ty: 32, dir: 1, tile: 'S' }
      ]
    },

    // ── 第 3 座迷宮：熔岩窟（3x3 的房間格，9 間全用）──
    //   (0,0) 大鑰匙房   (1,0) 魔王房（火鴉王）  (2,0) 寶物房（火葫蘆）
    //   (0,1) 西廂（往北被木柵擋住）  (1,1) 中央大廳  (2,1) 東廂
    //   (0,2) 熔岩房     (1,2) 入口             (2,2) 機關房
    // 流程：入口西邊的熔岩房清房得小鑰匙①；東邊的機關房用伸縮棍隔著熔岩打機關柱、架橋到小島拿小鑰匙②
    //       → 大廳東邊的鎖門 → 寶物房拿火葫蘆 → 大廳西邊的鎖門 → 用火葫蘆燒掉木柵 → 拿大鑰匙 → 大廳北邊的魔王大門
    lavacave: {
      name: '熔岩窟', indoor: true, dungeon: true, tier: 1, bossHp: 20, theme: 'lava', lava: true,
      build() {
        const m = Dungeon(4, 3);
        for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 3; rx++) m.room(rx, ry);
        m.room(3, 0);                                                                   // 第 10 個房間：寶物房搬到熔岩迴廊的東邊
        m.door(1, 2, 'up').door(1, 2, 'left').door(1, 2, 'right');
        m.door(1, 1, 'left', 'n').door(1, 1, 'right', 'n').door(1, 1, 'up', 'N');
        m.door(0, 1, 'up').door(2, 1, 'up').door(0, 0, 'down', 'h');
        m.door(2, 0, 'right', 'v').at(3, 0, 0, 6, 'h').at(3, 0, 0, 7, 'h');            // 熔岩迴廊往東：裂石擋路（霹靂彈）；寶物房進門後柵門關上
        m.at(0, 1, 9, 1, 'z').at(0, 1, 10, 1, 'z');                                   // 西廂往北的通道被木柵擋住
        // 入口：上樓的樓梯、兩個小熔岩池
        m.at(1, 2, 10, 10, 'u').box(1, 2, 2, 3, 3, 2, 'l').box(1, 2, 15, 3, 3, 2, 'l');
        // 熔岩房：一整片熔岩，只有一橫一豎兩條石頭走道
        m.box(0, 2, 2, 2, 16, 9, 'l').box(0, 2, 2, 6, 17, 2, 'k').box(0, 2, 3, 2, 2, 9, 'k').box(0, 2, 13, 3, 2, 3, 'k');
        // 機關房：熔岩圍著中間的小島，島上有機關柱和寶箱
        m.box(2, 2, 6, 3, 9, 7, 'l').box(2, 2, 9, 5, 3, 3, 'k').at(2, 2, 10, 5, 'j');
        // 中央大廳：大門兩側的燈籠、四個角落的熔岩
        m.at(1, 1, 7, 3, 'L').at(1, 1, 12, 3, 'L');
        for (const [x, y] of [[2, 3], [16, 3], [2, 9], [16, 9]]) m.box(1, 1, x, y, 2, 1, 'l');
        // 西廂：兩道矮牆
        m.box(0, 1, 6, 2, 1, 4, 'w').box(0, 1, 13, 7, 1, 4, 'w');
        // 大鑰匙房：中間一條熔岩溝
        m.box(0, 0, 4, 6, 12, 1, 'l');
        // 東廂：上下兩條熔岩溝
        m.box(2, 1, 2, 4, 6, 1, 'l').box(2, 1, 12, 8, 6, 1, 'l');
        // 熔岩迴廊：一條熔岩河把房間切成兩半，對岸兩根機關柱（伸縮棍）打過才架橋，東邊出口被裂石堵住（霹靂彈）
        m.box(2, 0, 12, 2, 4, 9, 'l').at(2, 0, 16, 3, 'j').at(2, 0, 16, 9, 'j');
        m.box(2, 0, 3, 3, 2, 1, 'w').box(2, 0, 3, 9, 2, 1, 'w');
        // 寶物房：四根柱子
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(3, 0, x, y, 'w');
        // 魔王房：四根柱子、角落的小熔岩池；進門後柵門關上
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(1, 0, x, y, 'w');
        for (const [x, y] of [[1, 2], [17, 2]]) m.box(1, 0, x, y, 2, 1, 'l');
        m.at(1, 0, 9, 11, 'h').at(1, 0, 10, 11, 'h');
        return m;
      },
      switches: [{ x: 50, y: 29, set: [[46, 30, '='], [47, 30, '='], [48, 30, '=']], msg: '熔岩上架起了一座橋！' },
        ...[[56, 3], [56, 9]].map(([x, y]) => ({ x, y, need: [[56, 3], [56, 9]], set: [52, 53, 54, 55].map(i => [i, 6, '=']), wait: '對岸還有一根機關柱沒打……', msg: '兩根機關柱都亮了，熔岩河上架起了一座橋！' }))],
      ents: [
        // 入口
        R(1, 2, 5, 8, { type: 'sign', text: ['【熔岩窟】', '踩進熔岩會被燙傷，還會被送回原地。', '飛在空中的妖怪不怕熔岩，小心從上面來的攻擊。'] }),
        R(1, 2, 3, 9, { type: 'pot' }), R(1, 2, 16, 9, { type: 'pot' }),
        // 熔岩房：清房後出現寶箱（小鑰匙①）
        R(0, 2, 9, 3, { type: 'firebat' }), R(0, 2, 14, 9, { type: 'firebat' }), R(0, 2, 10, 6, { type: 'wisp' }),
        R(0, 2, 4, 9, { type: 'chest', id: 'c_lav_k1', item: 'key', clear: true }),
        // 機關房：島上的寶箱（小鑰匙②）
        R(2, 2, 3, 3, { type: 'salamander' }), R(2, 2, 16, 9, { type: 'magma' }), R(2, 2, 16, 3, { type: 'magma' }),
        R(2, 2, 10, 7, { type: 'chest', id: 'c_lav_k2', item: 'key' }),
        R(2, 2, 2, 9, { type: 'sign', text: ['小島上有一根機關柱。', '隔著熔岩也打得到的話……'] }),
        // 中央大廳
        R(1, 1, 4, 6, { type: 'salamander' }), R(1, 1, 15, 7, { type: 'salamander' }),
        R(1, 1, 5, 9, { type: 'sign', text: ['北邊大門的深處住著火鴉王。牠全身冒火，刀棍都打不進去。', '要是能把牠的火澆熄就好了……', '（水龍珠在河底水府東邊的寶物房裡）'] }),
        // 東廂
        R(2, 1, 5, 7, { type: 'wisp' }), R(2, 1, 14, 3, { type: 'firebat' }), R(2, 1, 9, 9, { type: 'magma' }),
        R(2, 1, 2, 9, { type: 'pot' }), R(2, 1, 17, 2, { type: 'pot' }),
        // 熔岩迴廊：兩隻火蝠飛過熔岩河、一隻炎靈；要用前面迷宮的道具：伸縮棍隔著熔岩打機關柱、霹靂彈炸開東邊的裂石
        R(2, 0, 7, 4, { type: 'firebat' }), R(2, 0, 9, 8, { type: 'firebat' }), R(2, 0, 17, 6, { type: 'wisp' }),
        R(2, 0, 2, 10, { type: 'pot' }), R(2, 0, 18, 10, { type: 'pot' }),
        R(2, 0, 7, 2, { type: 'sign', text: ['熔岩河的對岸立著兩根機關柱。', '站在岸邊，伸縮棍搆得到。'], more: ['對岸東邊的出口被裂開的大石頭堵住了。', '有裂縫的石頭，炸得開吧？'] }),
        // 寶物房：清房後出現寶箱（火葫蘆）
        R(3, 0, 9, 3, { type: 'salamander' }), R(3, 0, 3, 6, { type: 'firebat' }), R(3, 0, 16, 6, { type: 'firebat' }), R(3, 0, 9, 8, { type: 'turret' }),
        R(3, 0, 9, 6, { type: 'chest', id: 'c_lav_fire', item: 'fire', clear: true }),
        // 西廂
        R(0, 1, 3, 9, { type: 'magma' }), R(0, 1, 10, 4, { type: 'wisp' }), R(0, 1, 16, 3, { type: 'salamander' }),
        R(0, 1, 9, 9, { type: 'pot' }), R(0, 1, 17, 9, { type: 'pot' }),
        R(0, 1, 11, 3, { type: 'sign', text: ['往北的路被木柵擋住了。', '木頭的東西，燒得掉吧？'] }),
        // 大鑰匙房：清房後出現寶箱（大鑰匙）
        R(0, 0, 3, 3, { type: 'wisp' }), R(0, 0, 16, 3, { type: 'wisp' }), R(0, 0, 9, 9, { type: 'magma' }), R(0, 0, 4, 9, { type: 'salamander' }),
        R(0, 0, 10, 4, { type: 'chest', id: 'c_lav_bk', item: 'bigkey', clear: true }),
        // 魔王房：火鴉王；打倒後掉蟠桃，出現寶箱（飛雲履）。四個藍罐可以補法力
        R(1, 0, 10, 5, { type: 'boss', kind: 'crow', name: '火鴉王' }),
        R(1, 0, 10, 3, { type: 'chest', id: 'c_lav_cloud', item: 'cloud', clear: true }),
        R(1, 0, 2, 9, { type: 'pot' }), R(1, 0, 17, 9, { type: 'pot' }), R(1, 0, 6, 2, { type: 'pot' }), R(1, 0, 13, 2, { type: 'pot' })
      ],
      exits: [{ x: 30, y: 34, w: 1, h: 1, to: 'valley', tx: 5, ty: 5, dir: 0 }]
    },

    // ── 第 4 區：寒霜嶺（赤焰谷往西，跳過熔岩溝）──
    // 中間是一大片結冰的湖（會滑）；北邊一道山崖，缺口被大冰塊堵住，要用火葫蘆融掉才到得了冰晶宮
    // 西南的池塘中間有小島（要用寒冰珠把水凍成冰路）；東南那圈石頭是障眼法，要用照妖鏡照開
    frost: {
      name: '寒霜嶺', theme: 'snow', fishSpot: 'frost',
      build() {
        const m = M(40, 30, '.').frame('#');
        m.rect(26, 12, 14, 2, '_');                                                 // 東邊入口的路
        m.rect(12, 9, 14, 10, 'i');                                                 // 結冰的湖
        for (const [x, y] of [[15, 12], [22, 11], [19, 15], [24, 17], [14, 17]]) m.put(x, y, 'o'); // 湖面上凍住的石頭
        m.rect(1, 6, 38, 2, '#').rect(18, 6, 2, 2, 'I');                            // 北邊的山崖；缺口被冰塊堵住
        m.rect(18, 3, 2, 3, '_').rect(18, 8, 2, 1, '_');                            // 往冰晶宮的路
        m.rect(17, 1, 5, 1, 'o').put(17, 2, 'o').put(18, 2, 'o').put(20, 2, 'o').put(21, 2, 'o').put(19, 2, 'S'); // 冰晶宮的入口
        m.rect(2, 19, 10, 8, '~');                                                  // 西南的池塘
        m.rect(30, 20, 7, 6, 'o').put(33, 25, 'Q');                                 // 東南：一圈石頭（下面中間那顆是假的）
        m.scatter('E', 30, 1401).scatter('o', 8, 1402);
        m.put(35, 6, '_').put(35, 7, '_');                                          // 山崖東邊的窄縫（木閂門從北邊才拉得開）
        m.rect(5, 21, 3, 3, '.').rect(4, 17, 5, 2, '_').rect(31, 21, 5, 4, '.').rect(30, 26, 7, 2, '.'); // 池塘中的小島、池邊的空地、石圈裡面和前面（最後才放，免得長出樹）
        return m;
      },
      ents: [
        { type: 'sign', x: 35, y: 11, text: ['【寒霜嶺】', '湖面結了冰，走上去會一直滑。想停下來，要提早放開方向鍵。', '北邊山崖底下有一座冰晶宮。'] },
        { type: 'sign', x: 21, y: 8, text: ['山崖的缺口被大冰塊堵住了。', '冰塊……用火烤得化嗎？'] },
        { type: 'sign', x: 3, y: 17, text: ['池塘中間的小島上好像有東西。', '水這麼冷，要是能整片凍起來就好了……'] },
        { type: 'sign', x: 31, y: 27, text: ['這圈石頭排得好整齊……', '像是有人故意擺在這裡的。'] },
        { type: 'bargate', x: 35, y: 7, from: 'n', msg: '從山崖上拉開了門閂！以後從東邊的入口就能直接上山了。' },
        { type: 'snowman', x: 9, y: 13 }, { type: 'snowman', x: 30, y: 16 }, { type: 'snowman', x: 22, y: 24 },
        { type: 'icebat', x: 30, y: 4 }, { type: 'icebat', x: 8, y: 3 }, { type: 'icebat', x: 19, y: 13 },
        { type: 'snowwolf', x: 14, y: 22 }, { type: 'snowwolf', x: 34, y: 9 }, { type: 'snowwolf', x: 26, y: 26 },
        { type: 'icecrystal', x: 5, y: 10 }, { type: 'icecrystal', x: 37, y: 18 }, { type: 'icecrystal', x: 11, y: 4 },
        { type: 'chest', id: 'c_frost_gold', item: 'money', amount: 100, x: 6, y: 22 },
        { type: 'chest', id: 'c_frost_heart', item: 'peachbit', x: 33, y: 22 }
      ],
      exits: [
        { x: 39, y: 12, w: 1, h: 2, to: 'valley', tx: 1, ty: 12, dir: 3 },
        { x: 19, y: 2, w: 1, h: 1, to: 'icepalace', tx: 30, ty: 32, dir: 1, tile: 'S' }
      ]
    },

    // ── 第 4 座迷宮：冰晶宮（3x3 的房間格，9 間全用）──
    //   (0,0) 大鑰匙房   (1,0) 魔王房（霜狼）    (2,0) 寶物房（寒冰珠）
    //   (0,1) 西廂（往北被冷水溝擋住）  (1,1) 中央大廳  (2,1) 東廂
    //   (0,2) 滑冰房     (1,2) 入口             (2,2) 冰牆房
    // 流程：入口西邊的滑冰房清房得小鑰匙①；東邊的冰牆房用火葫蘆融掉冰牆，拿牆後的小鑰匙②
    //       → 大廳東邊的鎖門 → 寶物房拿寒冰珠 → 大廳西邊的鎖門 → 用寒冰珠把水溝凍成冰路 → 拿大鑰匙 → 大廳北邊的魔王大門
    icepalace: {
      name: '冰晶宮', indoor: true, dungeon: true, tier: 1, bossHp: 22, theme: 'ice',
      build() {
        const m = Dungeon(4, 3);
        for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 3; rx++) m.room(rx, ry);
        m.room(3, 0);                                                                   // 第 10 個房間：寶物房搬到冰湖迴廊的東邊
        m.door(1, 2, 'up').door(1, 2, 'left').door(1, 2, 'right');
        m.door(1, 1, 'left', 'n').door(1, 1, 'right', 'n').door(1, 1, 'up', 'N');
        m.door(0, 1, 'up').door(2, 1, 'up').door(0, 0, 'down', 'h');
        m.door(2, 0, 'right', 'I').at(3, 0, 0, 6, 'h').at(3, 0, 0, 7, 'h');            // 冰湖迴廊往東：冰塊堵住（火葫蘆）；寶物房進門後柵門關上
        // 入口：上樓的樓梯、兩片冰面
        m.at(1, 2, 10, 10, 'u').box(1, 2, 3, 3, 4, 3, 'i').box(1, 2, 13, 3, 4, 3, 'i');
        // 滑冰房：整片冰面，中間幾根冰柱
        m.box(0, 2, 2, 3, 16, 7, 'i'); for (const [x, y] of [[5, 5], [14, 7], [9, 8]]) m.at(0, 2, x, y, 'w');
        // 冰牆房：一整排冰塊把房間隔成兩半
        m.box(2, 2, 12, 2, 1, 9, 'I'); m.box(2, 2, 3, 4, 6, 4, 'i');
        // 中央大廳：大門兩側的燈籠、中間一片冰面
        m.at(1, 1, 7, 3, 'L').at(1, 1, 12, 3, 'L').box(1, 1, 5, 5, 10, 4, 'i');
        // 西廂：一條冷水溝橫過房間，擋住往北的路
        m.box(0, 1, 1, 3, 18, 2, '~');
        // 東廂：中間一條冰面
        m.box(2, 1, 2, 6, 16, 2, 'i');
        // 冰湖迴廊：一條兩格寬的冷水溝把房間切成兩半（飛雲履跳得過），對岸是冰面，東邊出口被冰塊堵住（火葫蘆）
        m.box(2, 0, 11, 2, 2, 9, '~').box(2, 0, 13, 4, 5, 5, 'i').box(2, 0, 2, 3, 6, 2, 'i');
        m.at(2, 0, 3, 8, 'w').at(2, 0, 7, 8, 'w');
        // 寶物房、大鑰匙房：四根柱子、冰面
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) { m.at(3, 0, x, y, 'w'); m.at(0, 0, x, y, 'w'); }
        m.box(0, 0, 6, 4, 8, 5, 'i');
        // 魔王房：中間一大片冰面、四根柱子；進門後柵門關上
        m.box(1, 0, 5, 4, 10, 5, 'i');
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(1, 0, x, y, 'w');
        m.at(1, 0, 9, 11, 'h').at(1, 0, 10, 11, 'h');
        return m;
      },
      ents: [
        // 入口
        R(1, 2, 5, 8, { type: 'sign', text: ['【冰晶宮】', '地上的冰面會滑，小心別滑進妖怪堆裡。', '怕冷的妖怪怕火，怕熱的妖怪怕冰。'] }),
        R(1, 2, 3, 9, { type: 'pot' }), R(1, 2, 16, 9, { type: 'pot' }),
        // 滑冰房：清房後出現寶箱（小鑰匙①）
        R(0, 2, 4, 3, { type: 'snowwolf' }), R(0, 2, 15, 4, { type: 'snowwolf' }), R(0, 2, 10, 6, { type: 'icebat' }),
        R(0, 2, 10, 2, { type: 'chest', id: 'c_ice_k1', item: 'key', clear: true }),
        // 冰牆房：冰牆後面的寶箱（小鑰匙②）
        R(2, 2, 6, 3, { type: 'icecrystal' }), R(2, 2, 4, 9, { type: 'snowwolf' }), R(2, 2, 9, 7, { type: 'icecrystal' }),
        R(2, 2, 16, 6, { type: 'chest', id: 'c_ice_k2', item: 'key' }),
        R(2, 2, 2, 9, { type: 'sign', text: ['冰牆的後面好像有寶箱。', '這麼厚的冰，刀棍是劈不開的……'] }),
        // 中央大廳
        R(1, 1, 3, 7, { type: 'icecrystal' }), R(1, 1, 16, 7, { type: 'icecrystal' }),
        R(1, 1, 5, 10, { type: 'sign', text: ['北邊大門的深處住著霜狼。牠披著一身冰甲，刀棍都打不進去。', '火的熱氣，說不定融得掉冰甲……'] }),
        // 東廂
        R(2, 1, 5, 3, { type: 'snowman' }), R(2, 1, 15, 9, { type: 'snowman' }), R(2, 1, 10, 7, { type: 'icebat' }),
        R(2, 1, 2, 9, { type: 'pot' }), R(2, 1, 17, 2, { type: 'pot' }),
        // 冰湖迴廊：要用前面迷宮的道具：飛雲履跳過冷水溝、火葫蘆融掉東邊出口的冰塊；對岸的雪球兵隔著水溝丟雪球
        R(2, 0, 5, 6, { type: 'icebat' }), R(2, 0, 9, 4, { type: 'icebat' }), R(2, 0, 16, 3, { type: 'snowman' }),
        R(2, 0, 2, 10, { type: 'pot' }), R(2, 0, 18, 10, { type: 'pot' }),
        R(2, 0, 5, 2, { type: 'sign', text: ['冷水溝只有兩步寬，', '踩著雲一躍就過得去。'], more: ['對岸東邊的出口被厚厚的冰塊堵住了。', '火的熱氣融得掉吧？'] }),
        // 寶物房：清房後出現寶箱（寒冰珠）
        R(3, 0, 9, 3, { type: 'snowman' }), R(3, 0, 3, 6, { type: 'snowwolf' }), R(3, 0, 16, 6, { type: 'snowwolf' }), R(3, 0, 9, 9, { type: 'icecrystal' }),
        R(3, 0, 9, 6, { type: 'chest', id: 'c_ice_orb', item: 'ice', clear: true }),
        // 西廂
        R(0, 1, 4, 9, { type: 'snowman' }), R(0, 1, 14, 8, { type: 'icebat' }),
        R(0, 1, 9, 9, { type: 'pot' }), R(0, 1, 17, 9, { type: 'pot' }),
        R(0, 1, 12, 6, { type: 'sign', text: ['冷水溝擋住了往北的路。', '水要是凍成冰，就走得過去了。'] }),
        // 大鑰匙房：清房後出現寶箱（大鑰匙）
        R(0, 0, 3, 3, { type: 'icebat' }), R(0, 0, 16, 3, { type: 'icebat' }), R(0, 0, 9, 9, { type: 'snowwolf' }), R(0, 0, 4, 9, { type: 'icecrystal' }),
        R(0, 0, 10, 3, { type: 'chest', id: 'c_ice_bk', item: 'bigkey', clear: true }),
        // 魔王房：霜狼；打倒後掉蟠桃，出現寶箱（照妖鏡）。四個藍罐可以補法力
        R(1, 0, 10, 5, { type: 'boss', kind: 'wolf', name: '霜狼' }),
        R(1, 0, 10, 2, { type: 'chest', id: 'c_ice_mirror', item: 'mirror', clear: true }),
        R(1, 0, 2, 9, { type: 'pot' }), R(1, 0, 17, 9, { type: 'pot' }), R(1, 0, 2, 2, { type: 'pot' }), R(1, 0, 17, 2, { type: 'pot' })
      ],
      exits: [{ x: 30, y: 34, w: 1, h: 1, to: 'frost', tx: 19, ty: 3, dir: 0 }]
    },

    // ── 第 5 區：荒墳坡（赤沙河往東，用照妖鏡照開障眼法）──
    // 夜晚（dark：畫面變暗，主角身邊、燭台、燈籠鬼附近才看得清楚）。滿坡的墳墓和枯樹
    // 北邊古墓的墓門被石板封住，要用火葫蘆點亮兩旁的燭台才會打開；西南的石室有裂石（霹靂彈）；東南的石圈被陰氣擋住（長明燈）
    grave: {
      name: '荒墳坡', theme: 'grave', dark: 0.6,
      build() {
        const m = M(40, 30, '.').frame('K');
        for (const y of [8, 11, 17, 20]) for (let x = 26; x <= 36; x += 2) m.put(x, y, 'G');   // 東邊一排排的墳
        for (const y of [19, 22]) for (let x = 3; x <= 15; x += 3) m.put(x, y, 'G');            // 西邊的墳
        m.scatter('K', 18, 1501).scatter('o', 6, 1502).scatter('G', 10, 1503).scatter('b', 10, 1504);
        m.rect(0, 14, 22, 2, '_').rect(20, 4, 2, 12, '_');                                      // 西邊入口的路、往北到古墓的路
        m.rect(16, 4, 10, 4, '.').rect(20, 4, 2, 4, '_');                                       // 墓門前的空地
        m.rect(17, 1, 8, 2, 'o').rect(17, 3, 3, 1, 'o').rect(21, 3, 4, 1, 'o').put(20, 3, 'Z'); // 古墓：一圈大石頭圍著墓門的石板
        m.put(18, 4, 'U').put(23, 4, 'U');                                                      // 墓門兩旁的燭台（還沒點）
        m.rect(1, 23, 8, 6, '.').rect(2, 24, 5, 4, 'o').rect(3, 25, 3, 2, '.').put(4, 24, 'v'); // 西南：小石室（北邊那顆是裂石）
        m.rect(28, 21, 10, 8, '.').rect(29, 24, 8, 5, 'o').rect(30, 25, 6, 3, '.').put(32, 24, 'M').put(33, 24, 'M'); // 東南：石圈的入口被陰氣擋住
        m.rect(16, 23, 7, 6, '.').rect(17, 24, 5, 5, 'o').rect(18, 25, 3, 3, '.').put(19, 24, 'a'); // 南邊：一圈石頭，入口冒著毒瘴（後期：淨瓶）
        for (const [x, y] of GRAVE_FOES.concat([[3, 12]])) m.put(x, y, '.');
        return m;
      },
      lamps: [{ need: [[18, 4], [23, 4]], set: [[20, 3, 'S']], msg: '石板緩緩移開，露出往下的石階！' }],
      ents: [
        { type: 'sign', x: 3, y: 12, text: ['【荒墳坡】', '入夜後一片漆黑，殭屍和鬼火四處遊蕩。', '被打倒的殭屍還會再爬起來，最好用火把牠燒乾淨。'] },
        { type: 'sign', x: 24, y: 6, text: ['古墓的門被一塊大石板封住了。', '兩旁的燭台要是點亮……'] },
        { type: 'sign', x: 7, y: 23, text: ['小石室的門口被一顆有裂縫的大石頭堵住了。'] },
        { type: 'sign', x: 30, y: 22, text: ['一團黑漆漆的陰氣擋住了石圈的入口。', '刀棍、火都散不掉……要是有更亮的光就好了。'] },
        ...GRAVE_FOES.map(([x, y], i) => ({ type: ['zombie', 'lanternghost', 'skeleton', 'ghosthand'][i % 4], x, y })),
        { type: 'chest', id: 'c_grave_gold', item: 'money', amount: 100, x: 4, y: 26 },
        { type: 'chest', id: 'c_grave_toxic', item: 'money', amount: 150, x: 19, y: 26 },
        { type: 'sign', x: 21, y: 22, text: ['石圈的入口冒著一團綠色的毒瘴。', '刀棍揮不散，火也燒不掉……要是有能淨化毒氣的寶物就好了。'] },
        { type: 'chest', id: 'c_grave_heart', item: 'peachbit', x: 33, y: 26 }
      ],
      exits: [
        { x: 0, y: 14, w: 1, h: 2, to: 'river', tx: 38, ty: 20, dir: 2 },
        { x: 20, y: 3, w: 1, h: 1, to: 'tomb', tx: 30, ty: 32, dir: 1, tile: 'S' }
      ]
    },

    // ── 第 5 座迷宮：古墓（3x3 的房間格，9 間全用）── 整座古墓一片漆黑（dark），點著的燭台附近才看得見
    //   (0,0) 大鑰匙房   (1,0) 魔王房（殭屍將軍）  (2,0) 寶物房（長明燈）
    //   (0,1) 西廂（往北被陰氣擋住）  (1,1) 中央大廳  (2,1) 東廂
    //   (0,2) 燭台房     (1,2) 入口               (2,2) 殭屍房
    // 流程：入口西邊的燭台房用火葫蘆點亮 4 座燭台，出現小鑰匙①；東邊的殭屍房清房（倒下的殭屍要用火燒掉）得小鑰匙②
    //       → 大廳東邊的鎖門 → 寶物房拿長明燈 → 大廳西邊的鎖門 → 用長明燈的強光驅散陰氣 → 拿大鑰匙 → 大廳北邊的魔王大門
    tomb: {
      name: '古墓', indoor: true, dungeon: true, tier: 1, bossHp: 24, theme: 'tomb', dark: 0.94,
      build() {
        const m = Dungeon(4, 3);
        for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 4; rx++) m.room(rx, ry);   // 12 個房間：東邊多一排（陪葬室、暗河墓道、屍兵墓室）
        m.door(1, 2, 'up').door(1, 2, 'left').door(1, 2, 'right');
        m.door(1, 1, 'left', 'n').door(1, 1, 'right', 'n').door(1, 1, 'up', 'N');
        m.door(0, 1, 'up').door(0, 0, 'down', 'h');
        m.door(2, 2, 'right', 'h');                                                        // 殭屍房往東：清房才打開，通往陪葬室
        m.door(2, 1, 'right').door(3, 1, 'up', 'Z').door(3, 0, 'left').at(2, 0, 19, 6, 'h').at(2, 0, 19, 7, 'h'); // 東廂 → 暗河墓道 →（墓門石板）→ 屍兵墓室 → 寶物房
        m.at(0, 1, 9, 1, 'M').at(0, 1, 10, 1, 'M');                                       // 西廂往北的通道被陰氣擋住
        m.at(1, 2, 10, 10, 'u').at(1, 2, 7, 7, 'V').at(1, 2, 12, 7, 'V');                  // 入口：上樓的樓梯、兩座點著的燭台
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(0, 2, x, y, 'U');     // 燭台房：四座還沒點的燭台
        m.at(2, 2, 6, 6, 'V').at(2, 2, 13, 6, 'V'); for (const x of [4, 9, 10, 15]) m.at(2, 2, x, 3, 'w'); // 殭屍房
        m.at(1, 1, 7, 3, 'L').at(1, 1, 12, 3, 'L').at(1, 1, 3, 9, 'V').at(1, 1, 16, 9, 'V'); // 中央大廳
        m.at(0, 1, 3, 3, 'U').at(0, 1, 16, 3, 'U').box(0, 1, 6, 5, 1, 4, 'w').box(0, 1, 13, 5, 1, 4, 'w'); // 西廂
        m.at(2, 1, 2, 6, 'V').at(2, 1, 17, 7, 'V').box(2, 1, 8, 4, 4, 1, 'w').box(2, 1, 8, 8, 4, 1, 'w');  // 東廂
        m.at(2, 0, 4, 4, 'V').at(2, 0, 15, 4, 'V').at(2, 0, 4, 8, 'w').at(2, 0, 15, 8, 'w');               // 寶物房
        m.at(0, 0, 4, 4, 'U').at(0, 0, 15, 4, 'U').at(0, 0, 4, 8, 'w').at(0, 0, 15, 8, 'w');               // 大鑰匙房
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(1, 0, x, y, 'V');                    // 魔王房：四座燭台
        // 陪葬室：四座還沒點的燭台，右下那座被障眼法的假石頭圍住（照妖鏡照開，再用火點）
        for (const [x, y] of [[4, 4], [15, 4], [4, 8]]) m.at(3, 2, x, y, 'U');
        m.box(3, 2, 14, 7, 3, 3, 'Q').at(3, 2, 15, 8, 'U');
        // 暗河墓道：四格寬的暗河把房間切開（寒冰珠凍成冰路），對岸往北的墓門石板要點亮兩旁的燭台才打開（火葫蘆）
        m.box(3, 1, 4, 2, 4, 9, '~').at(3, 1, 8, 2, 'U').at(3, 1, 11, 2, 'U').at(3, 1, 1, 3, 'V').at(3, 1, 1, 9, 'V');
        m.at(3, 1, 14, 5, 'w').at(3, 1, 14, 8, 'w');
        // 屍兵墓室：四座點著的燭台、中間兩排石棺
        for (const [x, y] of [[3, 3], [16, 3], [3, 9], [16, 9]]) m.at(3, 0, x, y, 'V');
        m.box(3, 0, 7, 4, 2, 1, 'w').box(3, 0, 11, 4, 2, 1, 'w').box(3, 0, 7, 8, 2, 1, 'w').box(3, 0, 11, 8, 2, 1, 'w');
        m.at(1, 0, 9, 11, 'h').at(1, 0, 10, 11, 'h');
        return m;
      },
      ents: [
        // 入口
        R(1, 2, 5, 8, { type: 'sign', text: ['【古墓】', '墓裡一片漆黑。用火葫蘆的火點亮燭台，四周就亮了。', '被打倒的殭屍還會再爬起來——趁牠倒在地上時用火燒掉。'] }),
        R(1, 2, 3, 9, { type: 'pot' }), R(1, 2, 16, 9, { type: 'pot' }),
        // 燭台房：四座燭台全部點亮後出現寶箱（小鑰匙①）
        R(0, 2, 10, 3, { type: 'skeleton' }), R(0, 2, 10, 9, { type: 'skeleton' }),
        R(0, 2, 10, 6, { type: 'chest', id: 'c_tomb_k1', item: 'key', lamp: true }),
        R(0, 2, 17, 10, { type: 'sign', text: ['四個角落各有一座燭台。', '全部點亮的話，說不定會發生什麼事。'] }),
        // 殭屍房：清房後出現寶箱（小鑰匙②）
        R(2, 2, 5, 8, { type: 'zombie' }), R(2, 2, 14, 8, { type: 'zombie' }), R(2, 2, 10, 6, { type: 'zombie' }),
        R(2, 2, 17, 3, { type: 'sign', text: ['東邊的柵門要等殭屍都燒乾淨了才會打開。'] }),
        // 陪葬室：四座燭台全部點亮後出現寶箱（小鑰匙②）；右下那座被假石頭圍住，要先用照妖鏡照開
        R(3, 2, 7, 6, { type: 'skeleton' }), R(3, 2, 12, 3, { type: 'lanternghost' }),
        R(3, 2, 10, 6, { type: 'chest', id: 'c_tomb_k2', item: 'key', lamp: true }),
        R(3, 2, 2, 10, { type: 'sign', text: ['陪葬室的四個角落各有一座燭台。', '右下角怎麼只看得到一堆石頭？'], more: ['那堆石頭看起來不太對勁……', '照妖鏡照得出障眼法。'] }),
        // 中央大廳
        R(1, 1, 4, 6, { type: 'lanternghost' }), R(1, 1, 15, 7, { type: 'lanternghost' }),
        R(1, 1, 5, 10, { type: 'sign', text: ['北邊大門的深處是殭屍將軍的墓室。', '牠會吹熄燭火、躲進黑暗裡。被光照到的時候，才打得到牠。'] }),
        // 西廂
        R(0, 1, 3, 8, { type: 'lanternghost' }), R(0, 1, 16, 8, { type: 'skeleton' }), R(0, 1, 10, 6, { type: 'ghosthand' }),
        R(0, 1, 9, 9, { type: 'pot' }), R(0, 1, 17, 10, { type: 'pot' }),
        R(0, 1, 12, 3, { type: 'sign', text: ['一團黑漆漆的陰氣擋住了往北的路。', '刀棍、火都散不掉……要是有更亮的光就好了。'] }),
        // 東廂
        R(2, 1, 5, 3, { type: 'skeleton' }), R(2, 1, 15, 9, { type: 'skeleton' }), R(2, 1, 6, 6, { type: 'ghosthand' }), R(2, 1, 14, 6, { type: 'ghosthand' }),
        R(2, 1, 2, 9, { type: 'pot' }), R(2, 1, 17, 2, { type: 'pot' }),
        // 暗河墓道：要用前面迷宮的道具：寒冰珠把暗河凍出一條冰路、火葫蘆隔著暗河點亮墓門兩旁的燭台
        R(3, 1, 16, 3, { type: 'skeleton' }), R(3, 1, 16, 9, { type: 'skeleton' }), R(3, 1, 11, 6, { type: 'lanternghost' }),
        R(3, 1, 2, 6, { type: 'sign', text: ['一條漆黑的暗河擋在前面，四步寬，跳不過去。', '水要是凍成冰……'], more: ['對岸往北的墓門被石板封住了，', '兩旁各有一座還沒點的燭台。'] }),
        R(3, 1, 18, 10, { type: 'pot' }), R(3, 1, 2, 10, { type: 'pot' }),
        // 屍兵墓室
        R(3, 0, 5, 6, { type: 'zombie' }), R(3, 0, 14, 6, { type: 'zombie' }), R(3, 0, 10, 3, { type: 'skeleton' }), R(3, 0, 10, 9, { type: 'ghosthand' }),
        R(3, 0, 17, 2, { type: 'pot' }), R(3, 0, 2, 10, { type: 'pot' }),
        // 寶物房：清房後出現寶箱（長明燈）
        R(2, 0, 9, 3, { type: 'skeleton' }), R(2, 0, 3, 6, { type: 'zombie' }), R(2, 0, 16, 6, { type: 'zombie' }), R(2, 0, 9, 9, { type: 'lanternghost' }),
        R(2, 0, 9, 6, { type: 'chest', id: 'c_tomb_lamp', item: 'lamp', clear: true }),
        // 大鑰匙房：清房後出現寶箱（大鑰匙）
        R(0, 0, 3, 3, { type: 'lanternghost' }), R(0, 0, 16, 3, { type: 'lanternghost' }), R(0, 0, 9, 9, { type: 'zombie' }), R(0, 0, 6, 6, { type: 'ghosthand' }), R(0, 0, 13, 6, { type: 'ghosthand' }),
        R(0, 0, 10, 4, { type: 'chest', id: 'c_tomb_bk', item: 'bigkey', clear: true }),
        // 魔王房：殭屍將軍；打倒後掉蟠桃，出現寶箱（隱身衣）。四個藍罐可以補法力
        R(1, 0, 10, 6, { type: 'boss', kind: 'general', name: '殭屍將軍' }),
        R(1, 0, 10, 2, { type: 'chest', id: 'c_tomb_cloak', item: 'cloak', clear: true }),
        R(1, 0, 2, 2, { type: 'pot' }), R(1, 0, 17, 2, { type: 'pot' }), R(1, 0, 2, 10, { type: 'pot' }), R(1, 0, 17, 10, { type: 'pot' })
      ],
      lamps: [{ need: [[68, 14], [71, 14]], set: [[69, 13, 'k'], [70, 13, 'k']], msg: '兩座燭台都亮了——封住墓門的石板移開了！' }],
      exits: [{ x: 30, y: 34, w: 1, h: 1, to: 'grave', tx: 20, ty: 4, dir: 0 }]
    },

    // ── 第 6 區：蜃氣沙漠（雲來鎮往西）──
    // 東邊峽谷口的兩尊守門石獸（sentry）：看見人就噴出狂沙把人吹回去，要披著隱身衣才過得去；打倒沙蠍女王拿到定風珠之後就不怕了
    // 流沙 y：走進去會被往深處拉、走得很慢，在深處待太久會被吞下去（扣血、送回剛才站的地方）
    // 西北最大的流沙漩渦底下就是流沙古城（vortex：在漩渦中間被吞下去，就會掉進古城）
    // 海市蜃樓 O：看起來是一池綠洲，其實底下是流沙（照妖鏡照得出來）
    // 西南的小沙洲被流沙圍住（飛雲履跳過去）；東北的小廟門口被沙堆堵住（芭蕉扇）；中南往南是一道陡沙坡，滑下去就到赤焰谷（爬不回來）
    desert: {
      name: '蜃氣沙漠', theme: 'desert',
      build() {
        const m = M(40, 30, '.').frame('#');
        m.rect(29, 1, 10, 11, '#').rect(29, 18, 10, 11, '#');                                    // 峽谷兩旁的崖壁
        m.scatter('C', 16, 1601, 1, 1, 27, 28).scatter('o', 7, 1602, 1, 1, 27, 28).scatter('K', 4, 1603, 1, 1, 27, 28);
        m.rect(9, 14, 31, 2, '_').rect(9, 10, 2, 4, '_').rect(13, 16, 2, 14, '_');                // 東邊入口往西的路、往北到大流沙漩渦的路、往南的陡沙坡
        m.rect(4, 1, 11, 9, '.').rect(6, 3, 7, 6, 'y');                                           // 西北：大流沙漩渦（底下是流沙古城）
        for (const [x, y] of [[6, 3], [12, 3], [6, 8], [12, 8]]) m.put(x, y, '.');
        for (const [x, y] of [[5, 2], [9, 1], [13, 2], [4, 5], [14, 5], [5, 9], [13, 9]]) m.put(x, y, 'x'); // 一圈斷掉的石柱
        m.rect(20, 2, 8, 7, '.').rect(21, 3, 6, 5, 'o').rect(22, 4, 4, 3, '.').put(23, 7, 'A').put(24, 7, 'A').put(21, 3, 'x').put(26, 3, 'x'); // 東北：被沙埋住一半的小廟
        m.rect(1, 18, 11, 10, '.').rect(2, 19, 9, 8, 'y').rect(5, 22, 3, 2, '.');                 // 西南：流沙圍住的小沙洲
        m.rect(15, 19, 8, 6, '.').rect(16, 20, 6, 4, 'O'); for (const [x, y] of [[16, 20], [21, 20], [16, 23], [21, 23]]) m.put(x, y, '.'); // 中南：海市蜃樓的綠洲
        m.rect(18, 9, 3, 3, 'y').rect(23, 24, 4, 3, 'y');                                         // 幾處小流沙
        m.rect(29, 12, 10, 6, '.').rect(29, 14, 11, 2, '_');                                      // 峽谷（最後才放，免得長出仙人掌）
        m.rect(0, 11, 9, 1, '#').rect(0, 18, 9, 1, '#').rect(1, 12, 7, 6, '&').rect(8, 12, 1, 6, '.').rect(0, 14, 1, 2, '_').rect(8, 14, 1, 2, '_'); // 西邊：千機城流出來的毒水溝（帶著避毒珠才走得過去）
        m.rect(31, 4, 7, 5, '.').rect(36, 9, 2, 2, '.').put(36, 11, '%').put(37, 11, '%');            // 峽谷北邊的崖壁裡：古代的藏寶室，入口被刀輪閘擋住（後期：乾坤圈）
        for (const [, x, y] of DESERT_FOES) m.put(x, y, '.');
        for (const [x, y] of [[37, 12], [11, 11], [21, 9], [12, 19], [15, 27], [8, 12]]) m.put(x, y, '.');  // 告示牌的位置
        return m;
      },
      sentry: { x0: 30, x1: 36, y0: 12, y1: 17, back: 37.5 },
      vortex: { x: 9, y: 5, to: 'sandcity', tx: 30, ty: 30 },
      ents: [
        { type: 'sign', x: 37, y: 12, text: ['【蜃氣沙漠】', '峽谷口的兩尊守門石獸，一看見人就噴出狂沙。', '沙漠裡的綠洲，有時候只是海市蜃樓……'] },
        { type: 'chest', id: 'c_desert_vault', item: 'money', amount: 150, x: 34, y: 5 },
        { type: 'sentry', x: 33, y: 12 }, { type: 'sentry', x: 33, y: 17 },
        { type: 'sign', x: 11, y: 11, text: ['【流沙古城】', '傳說有一座古城整座沉進了沙裡。', '入口就在這個大流沙漩渦的正中央——陷下去，就到了。'] },
        { type: 'sign', x: 21, y: 9, text: ['一間被沙埋住一半的小廟。', '門口堆滿了沙，挖也挖不完……要是能颳起一陣大風就好了。'] },
        { type: 'sign', x: 12, y: 19, text: ['流沙中間的小沙洲上有個寶箱。', '用走的一定會陷下去……要是能一躍而過就好了。'] },
        { type: 'sign', x: 8, y: 12, text: ['往西：千機城', '千機城流出來的毒水又深又濃，一般人走進去就沒命了。', '……要是帶著辟毒的寶物，說不定走得過去。'] },
        { type: 'sign', x: 15, y: 27, text: ['往南是一道陡沙坡，滑下去就是赤焰谷。', '可是滑下去，就爬不回來了。'] },
        ...DESERT_FOES.map(([type, x, y]) => ({ type, x, y })),
        { type: 'chest', id: 'c_desert_gold', item: 'money', amount: 100, x: 6, y: 22 },
        { type: 'chest', id: 'c_desert_heart', item: 'peachbit', x: 24, y: 4 }
      ],
      exits: [
        { x: 39, y: 14, w: 1, h: 2, to: 'hub', tx: 1, ty: 14, dir: 3 },
        { x: 13, y: 29, w: 2, h: 1, to: 'valley', tx: 35, ty: 2, dir: 0 },
        { x: 0, y: 14, w: 1, h: 2, to: 'gearcity', tx: 38, ty: 14, dir: 2 }
      ]
    },

    // ── 第 6 座迷宮：流沙古城（3x3 的房間格，9 間全用）── 從蜃氣沙漠的大流沙漩渦掉下來；入口的樓梯往上回到沙漠
    //   (0,0) 大鑰匙房   (1,0) 魔王房（沙蠍女王）  (2,0) 寶物房（芭蕉扇）
    //   (0,1) 西廂（往北被沙堆堵住）  (1,1) 中央大廳  (2,1) 東廂
    //   (0,2) 流沙房     (1,2) 入口               (2,2) 蜃樓房
    // 流程：入口西邊的流沙房清房得小鑰匙①；東邊的蜃樓房用照妖鏡照開牆上缺口的障眼法，拿牆後的小鑰匙②
    //       → 大廳東邊的鎖門 → 寶物房拿芭蕉扇 → 大廳西邊的鎖門 → 用芭蕉扇吹開沙堆 → 拿大鑰匙 → 大廳北邊的魔王大門
    //       東廂另有一道機關（可以不解）：兩座石墩繞過流沙推上兩塊紅踩板，出現一箱銀子
    sandcity: {
      name: '流沙古城', indoor: true, dungeon: true, tier: 2, bossHp: 26, theme: 'ruin',
      build() {
        const m = Dungeon(4, 3);
        for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 4; rx++) m.room(rx, ry);   // 12 個房間：東邊多一排（石獸長廊、沙蠍巢、斷柱廳）
        m.door(1, 2, 'up').door(1, 2, 'left').door(1, 2, 'right');
        m.door(1, 1, 'left', 'n').door(1, 1, 'right', 'n').door(1, 1, 'up', 'N');
        m.door(0, 1, 'up').door(0, 0, 'down', 'h');
        m.door(2, 2, 'right');                                                             // 蜃樓房（牆後那一半）往東：石獸長廊
        m.door(2, 1, 'right').door(3, 1, 'up', 'h').door(3, 0, 'left', '!').at(2, 0, 19, 6, 'h').at(2, 0, 19, 7, 'h'); // 東廂 → 沙蠍巢（清房才開）→ 斷柱廳（石閘門）→ 寶物房
        m.at(0, 1, 9, 1, 'A').at(0, 1, 10, 1, 'A');                                                  // 西廂往北的通道被沙堆堵住
        m.at(1, 2, 10, 10, 'u').box(1, 2, 6, 4, 8, 4, 'd').at(1, 2, 4, 4, 'w').at(1, 2, 15, 4, 'w');  // 入口：上樓的樓梯、從上面灑下來的沙、兩根柱子
        m.box(0, 2, 2, 3, 16, 7, 'd').box(0, 2, 6, 4, 8, 5, 'y');                                    // 流沙房：中間一大片流沙
        m.box(2, 2, 12, 2, 1, 9, 'w').at(2, 2, 12, 6, 'Q').at(2, 2, 12, 7, 'Q').box(2, 2, 2, 3, 9, 6, 'd'); // 蜃樓房：一道牆隔成兩半，缺口被障眼法的石頭堵住
        for (const [x, y] of [[5, 4], [14, 4], [5, 8], [14, 8]]) m.at(1, 1, x, y, 'w');              // 中央大廳：四根柱子、中間一片流沙
        m.box(1, 1, 7, 4, 6, 5, 'd').box(1, 1, 8, 5, 4, 3, 'y');
        m.box(0, 1, 2, 3, 16, 7, 'd').at(0, 1, 4, 4, 'A').at(0, 1, 15, 8, 'A').at(0, 1, 6, 9, 'A'); // 西廂：沙地上幾堆沙
        m.box(2, 1, 2, 3, 16, 7, 'd').box(2, 1, 4, 3, 3, 3, 'y').box(2, 1, 13, 7, 3, 3, 'y');       // 東廂：兩片小流沙
        m.box(2, 0, 2, 3, 16, 7, 'd'); for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(2, 0, x, y, 'w'); // 寶物房
        m.box(0, 0, 2, 3, 16, 7, 'd').box(0, 0, 6, 3, 8, 7, 'y').box(0, 0, 9, 5, 2, 3, 'd');         // 大鑰匙房：流沙圍著中間的小台子
        m.box(1, 0, 1, 2, 18, 9, 'd'); for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(1, 0, x, y, 'w'); // 魔王房：整片沙地、四根柱子
        // 石獸長廊：中段有兩尊守門石獸看守（隱身衣才溜得過去），最裡面的小室被陰氣封住（長明燈驅散）
        m.box(3, 2, 1, 2, 18, 9, 'd').box(3, 2, 14, 2, 1, 9, 'w').at(3, 2, 14, 6, 'M').at(3, 2, 14, 7, 'M');
        m.box(3, 2, 5, 2, 1, 3, 'w').box(3, 2, 5, 8, 1, 3, 'w');
        // 沙蠍巢：兩片流沙、碎石柱
        m.box(3, 1, 2, 3, 16, 7, 'd').box(3, 1, 4, 4, 3, 2, 'y').box(3, 1, 13, 7, 3, 2, 'y').at(3, 1, 9, 4, 'x').at(3, 1, 10, 8, 'x');
        // 斷柱廳：一大片流沙中間有座小台子，台上的機關柱打得到的話，往西的石閘門就會打開（伸縮棍隔著流沙打）
        m.box(3, 0, 2, 3, 16, 7, 'd').box(3, 0, 8, 3, 8, 6, 'y').box(3, 0, 11, 5, 2, 3, 'd').at(3, 0, 12, 6, 'j');
        for (const [x, y] of [[3, 3], [16, 3], [3, 9], [16, 9]]) m.at(3, 0, x, y, 'x');
        m.at(1, 0, 9, 11, 'h').at(1, 0, 10, 11, 'h');
        return m;
      },
      ents: [
        // 入口
        R(1, 2, 5, 8, { type: 'sign', text: ['【流沙古城】', '從流沙掉下來，原來底下是一座古城。流沙會把人往下拉，別在上面待太久。', '鑽在沙裡的妖怪，只有鑽出來的時候打得到。'] }),
        R(1, 2, 3, 9, { type: 'pot' }), R(1, 2, 16, 9, { type: 'pot' }),
        // 流沙房：清房後出現寶箱（小鑰匙①）
        R(0, 2, 3, 4, { type: 'sandworm' }), R(0, 2, 16, 4, { type: 'sandworm' }), R(0, 2, 10, 10, { type: 'scorpion' }),
        R(0, 2, 3, 9, { type: 'chest', id: 'c_sand_k1', item: 'key', clear: true }),
        // 蜃樓房：牆後面的寶箱（小鑰匙②）
        R(2, 2, 5, 4, { type: 'mirage' }), R(2, 2, 8, 9, { type: 'scorpion' }),
        R(2, 2, 2, 9, { type: 'sign', text: ['牆的另一邊好像還有路。', '堵住缺口的那塊石頭，影子一直在晃……是真的石頭嗎？'] }),
        // 石獸長廊：要用前面迷宮的道具：隱身衣溜過守門石獸、長明燈驅散陰氣，裡面的寶箱是小鑰匙②
        { type: 'sentry', x: 69, y: 26 }, { type: 'sentry', x: 69, y: 34 },
        R(3, 2, 16, 6, { type: 'chest', id: 'c_sand_k2', item: 'key' }),
        R(3, 2, 2, 3, { type: 'sign', text: ['兩尊守門石獸瞪著長廊，看見人就噴沙。', '要是牠們看不見你就好了……'], more: ['長廊盡頭的小室被一團陰氣封住了。'] }),
        R(3, 2, 2, 10, { type: 'pot' }), R(3, 2, 18, 10, { type: 'pot' }),
        // 沙蠍巢：清房後往北的柵門才打開
        R(3, 1, 5, 8, { type: 'scorpion' }), R(3, 1, 14, 4, { type: 'scorpion' }), R(3, 1, 9, 6, { type: 'sandworm' }), R(3, 1, 15, 9, { type: 'vulture' }),
        // 斷柱廳：伸縮棍隔著流沙打台上的機關柱，打開往西的石閘門
        R(3, 0, 5, 6, { type: 'vulture' }), R(3, 0, 16, 6, { type: 'sandworm' }),
        R(3, 0, 4, 10, { type: 'sign', text: ['流沙中間的小台子上立著一根機關柱。', '站在流沙邊上，伸縮棍搆得到。'] }),
        R(3, 0, 17, 10, { type: 'pot' }),
        // 中央大廳
        R(1, 1, 3, 9, { type: 'scorpion' }), R(1, 1, 16, 3, { type: 'scorpion' }), R(1, 1, 10, 9, { type: 'vulture' }),
        R(1, 1, 3, 3, { type: 'sign', text: ['北邊大門的深處住著沙蠍女王。牠一身硬殼刀槍不入，還會鑽進沙裡。', '要是能把牠藏身的沙子吹開……'] }),
        // 東廂
        R(2, 1, 9, 4, { type: 'sandworm' }), R(2, 1, 8, 9, { type: 'mirage' }), R(2, 1, 16, 4, { type: 'vulture' }),
        R(2, 1, 2, 9, { type: 'pot' }), R(2, 1, 17, 2, { type: 'pot' }),
        R(2, 1, 2, 4, { type: 'plate', heavy: true }), R(2, 1, 17, 8, { type: 'plate', heavy: true }), R(2, 1, 8, 4, { type: 'block' }), R(2, 1, 11, 8, { type: 'block' }),
        R(2, 1, 10, 9, { type: 'chest', id: 'c_sand_plate', item: 'money', amount: 100, plates: 0 }),
        R(2, 1, 5, 9, { type: 'sign', text: ['地上有兩塊紅色的重踩板，旁邊各有一座石墩。', '石墩推不進流沙，得繞路推過去。'] }),
        // 寶物房：清房後出現寶箱（芭蕉扇）
        R(2, 0, 9, 3, { type: 'scorpion' }), R(2, 0, 3, 6, { type: 'sandworm' }), R(2, 0, 16, 6, { type: 'mirage' }), R(2, 0, 9, 9, { type: 'scorpion' }),
        R(2, 0, 9, 6, { type: 'chest', id: 'c_sand_fan', item: 'fan', clear: true }),
        // 西廂
        R(0, 1, 4, 8, { type: 'vulture' }), R(0, 1, 14, 4, { type: 'vulture' }), R(0, 1, 10, 7, { type: 'scorpion' }),
        R(0, 1, 16, 10, { type: 'pot' }), R(0, 1, 2, 2, { type: 'pot' }),
        R(0, 1, 12, 3, { type: 'sign', text: ['一大堆沙子堵住了往北的路。', '刀棍挖不完……要是能颳起一陣大風就好了。'] }),
        // 大鑰匙房：清房後，流沙中間的小台子上出現寶箱（大鑰匙）
        R(0, 0, 3, 3, { type: 'sandworm' }), R(0, 0, 16, 3, { type: 'sandworm' }), R(0, 0, 3, 10, { type: 'scorpion' }), R(0, 0, 16, 9, { type: 'mirage' }),
        R(0, 0, 10, 6, { type: 'chest', id: 'c_sand_bk', item: 'bigkey', clear: true }),
        // 魔王房：沙蠍女王；打倒後掉蟠桃，出現寶箱（定風珠）。四個藍罐可以補法力
        R(1, 0, 10, 5, { type: 'boss', kind: 'queen', name: '沙蠍女王' }),
        R(1, 0, 10, 2, { type: 'chest', id: 'c_sand_pearl', item: 'windpearl', clear: true }),
        R(1, 0, 2, 2, { type: 'pot' }), R(1, 0, 17, 2, { type: 'pot' }), R(1, 0, 2, 10, { type: 'pot' }), R(1, 0, 17, 10, { type: 'pot' })
      ],
      plates: [{ need: [[42, 16], [57, 20]] }],
      switches: [{ x: 72, y: 6, set: [[60, 6, 'd'], [60, 7, 'd']], msg: '喀啦一聲，往西的石閘門打開了！' }],
      sentry: { x0: 66, x1: 73, y0: 26, y1: 34, back: 62.5 },                         // 石獸長廊：踏進中段就被吹回長廊口                                       // 東廂：兩塊紅踩板都用石墩壓住 → 出現寶箱
      exits: [{ x: 30, y: 34, w: 1, h: 1, to: 'desert', tx: 9, ty: 11, dir: 0 }]
    },

    // ── 第 7 區：鳴雷山（迷霧竹林往北）──
    // 南邊的山口終年颳著狂風（gale：站在裡面會被一直往南吹），要帶著定風珠才走得上去
    // 山上雷雨不停（storm：主角在 y1 以北時，每隔一陣子就有一道雷往主角腳下打，落點先亮起一圈光）
    // 雷樁 e：附近打下來的雷會被它吸過去，打中就充飽電（g）；posts 裡同一組的雷樁全部充電，就打開那一組的雷門 m
    // 北邊的雷音塔：塔門兩旁的兩根雷樁；東北的雷神祠：外面三根雷樁（祠裡有一顆蟠桃）；西北的山洞被裂石堵住（霹靂彈）
    mountain: {
      name: '鳴雷山', theme: 'storm',
      build() {
        const m = M(40, 30, '.').frame('#');
        m.rect(1, 21, 17, 8, '#').rect(22, 21, 17, 8, '#');                                       // 山口兩旁的崖壁
        m.rect(1, 11, 10, 1, '#').rect(27, 17, 11, 1, '#');                                       // 山坡上的幾道石壁
        m.scatter('o', 16, 1701, 1, 1, 38, 20).scatter('T', 12, 1702, 1, 1, 38, 20).scatter('K', 5, 1703, 1, 1, 38, 20);
        m.rect(18, 21, 4, 9, '_').rect(19, 6, 2, 15, '_').rect(8, 15, 11, 2, '_').rect(21, 12, 10, 2, '_'); // 山口的路、往北到雷音塔的路、往兩邊的小路
        m.rect(14, 1, 12, 8, '.').rect(15, 1, 10, 4, '#').put(19, 4, 'u').put(20, 4, 'u').put(19, 5, 'm').put(20, 5, 'm'); // 雷音塔的塔基、塔門（雷門）
        m.put(16, 6, 'e').put(23, 6, 'e');                                                         // 塔門兩旁的雷樁
        m.rect(29, 1, 9, 8, '.').rect(30, 2, 7, 6, 'o').rect(31, 3, 5, 4, '.').put(33, 7, 'm').put(34, 7, 'm'); // 東北：雷神祠（石頭圍起來，門口一道雷門）
        m.rect(27, 9, 11, 7, '.').put(28, 10, 'e').put(36, 11, 'e').put(31, 14, 'e');              // 雷神祠外面的三根雷樁
        m.rect(1, 1, 10, 9, '.').rect(2, 2, 7, 5, '#').rect(3, 3, 5, 3, '.').put(5, 6, 'v');      // 西北：裂石堵住的山洞
        for (const [, x, y] of MOUNT_FOES) m.put(x, y, '.');
        for (const [x, y] of [[18, 28], [21, 8], [29, 9], [7, 8]]) m.put(x, y, '.');             // 告示牌的位置
        return m;
      },
      gale: { x0: 18, x1: 21, y0: 21, y1: 27 },
      storm: { y1: 20 },
      posts: [
        { need: [[16, 6], [23, 6]], set: [[19, 5, '_'], [20, 5, '_']], msg: '兩根雷樁都吸飽了雷——雷音塔的雷門打開了！' },
        { need: [[28, 10], [36, 11], [31, 14]], set: [[33, 7, '_'], [34, 7, '_']], msg: '三根雷樁都充飽了電，雷神祠的雷門打開了！' }
      ],
      ents: [
        { type: 'sign', x: 18, y: 28, text: ['【鳴雷山】', '山口終年颳著狂風，一般人根本走不上去。', '山上雷雨不停。打雷前，落點的地上會先亮起一圈光——看到了就快躲開！'] },
        { type: 'sign', x: 21, y: 8, text: ['【雷音塔】', '塔門被雷門鎖住了。兩旁的雷樁吸飽了雷，門就會開。', '雷會往人身上打……站在雷樁旁邊，雷就會被雷樁吸過去。'] },
        { type: 'sign', x: 29, y: 9, text: ['【雷神祠】', '祠外的三根雷樁全部充飽電，祠門就會打開。'] },
        { type: 'sign', x: 7, y: 8, text: ['山壁上有個山洞，洞口被一塊裂開的大石頭堵住了。'] },
        ...MOUNT_FOES.map(([type, x, y]) => ({ type, x, y })),
        { type: 'chest', id: 'c_mount_gold', item: 'money', amount: 100, x: 5, y: 4 },
        { type: 'chest', id: 'c_mount_heart', item: 'peachbit', x: 33, y: 4 }
      ],
      exits: [
        { x: 18, y: 29, w: 4, h: 1, to: 'forest', tx: 20, ty: 1, dir: 0 },
        { x: 19, y: 4, w: 2, h: 1, to: 'tower', tx: 30, ty: 32, dir: 1 }
      ]
    },

    // ── 第 7 座迷宮：雷音塔（3x3 的房間格，9 間全用；一層層往上爬，最上層是魔王房）──
    //   (0,0) 大鑰匙房（四根雷樁）  (1,0) 魔王房（雷鼓獸）  (2,0) 寶物房（雷令旗）
    //   (0,1) 西廂（往北被雷門擋住）  (1,1) 中央大廳  (2,1) 東廂
    //   (0,2) 雷樁房（屋頂破洞會打雷）  (1,2) 入口  (2,2) 石像房（屋頂破洞會打雷）
    // 流程：入口西邊的雷樁房引雷打中三根雷樁，出現小鑰匙①；東邊的石像房引雷（或用霹靂彈）劈開石像兵、清房得小鑰匙②
    //       → 大廳東邊的鎖門 → 寶物房拿雷令旗 → 大廳西邊的鎖門 → 用雷令旗把雷叫下來，替雷樁充電打開雷門 → 大鑰匙房的四根雷樁也一樣 → 大鑰匙 → 魔王大門
    tower: {
      name: '雷音塔', indoor: true, dungeon: true, tier: 2, bossHp: 28, theme: 'tower',
      build() {
        const m = Dungeon(5, 3);
        for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 3; rx++) m.room(rx, ry);
        for (const [rx, ry] of [[3, 0], [3, 1], [3, 2], [4, 0], [4, 1]]) m.room(rx, ry);  // 14 個房間：東邊多五間（靈泉室、冰封寶庫、藏經閣、雷雲平台、銅門廳）
        m.door(1, 2, 'up').door(1, 2, 'left').door(1, 2, 'right');
        m.door(1, 1, 'left', 'n').door(1, 1, 'right', 'n').door(1, 1, 'up', 'N');
        m.door(0, 1, 'up').door(0, 0, 'down', 'h');
        m.door(2, 1, 'right').door(3, 1, 'right').door(3, 1, 'down');                     // 東廂 → 靈泉室 → 藏經閣；靈泉室往南是冰封寶庫
        m.door(4, 1, 'left', 'h').door(4, 1, 'up', 'Q');                                   // 藏經閣：進門後柵門關上；往北的通道被障眼法的假石頭堵住（照妖鏡）
        m.door(4, 0, 'left', 'm').door(3, 0, 'left').at(2, 0, 19, 6, 'h').at(2, 0, 19, 7, 'h'); // 雷雲平台往西是雷門 → 銅門廳 → 寶物房
        m.at(0, 1, 9, 1, 'm').at(0, 1, 10, 1, 'm');                                                    // 西廂往北的通道被雷門擋住
        m.at(1, 2, 10, 10, 'u').at(1, 2, 4, 4, 'w').at(1, 2, 15, 4, 'w');                              // 入口：下樓的樓梯、兩根柱子
        for (const [x, y] of [[4, 4], [15, 4], [10, 8]]) m.at(0, 2, x, y, 'e');                        // 雷樁房：三根雷樁
        for (const [x, y] of [[4, 3], [15, 3], [4, 9], [15, 9]]) m.at(2, 2, x, y, 'w');                // 石像房
        for (const [x, y] of [[5, 4], [14, 4], [5, 8], [14, 8]]) m.at(1, 1, x, y, 'w');                // 中央大廳：四根柱子
        m.at(0, 1, 4, 4, 'e').at(0, 1, 15, 4, 'e').box(0, 1, 7, 7, 6, 1, 'w');                          // 西廂：兩根雷樁
        m.box(2, 1, 6, 5, 1, 4, 'w').box(2, 1, 13, 5, 1, 4, 'w');                                       // 東廂
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(2, 0, x, y, 'w');                // 寶物房
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(0, 0, x, y, 'e');                // 大鑰匙房：四根雷樁
        m.at(1, 0, 9, 11, 'h').at(1, 0, 10, 11, 'h');
        // 靈泉室：塔的半路，四根柱子
        for (const [x, y] of [[5, 4], [14, 4], [5, 8], [14, 8]]) m.at(3, 1, x, y, 'w');
        // 冰封寶庫：一池水中間的小島被冰塊封住（火葫蘆融冰，再用寒冰珠凍出路或飛雲履跳過去）
        m.box(3, 2, 4, 3, 12, 7, '~').box(3, 2, 8, 4, 5, 5, 'I').box(3, 2, 9, 5, 3, 3, 'k');
        // 藏經閣：一排排經書架
        for (const y of [3, 6, 9]) { m.box(4, 1, 3, y, 5, 1, 'w'); m.box(4, 1, 12, y, 5, 1, 'w'); }
        // 雷雲平台：屋頂破了大洞；兩根雷樁被沙堆埋住（芭蕉扇吹開），充飽電後往西的雷門打開
        m.box(4, 0, 4, 3, 3, 3, 'A').box(4, 0, 13, 3, 3, 3, 'A').at(4, 0, 5, 4, 'e').at(4, 0, 14, 4, 'e');
        m.box(4, 0, 2, 8, 2, 2, 'A').box(4, 0, 16, 8, 2, 2, 'A');
        // 銅門廳：兩排銅柱
        for (const x of [5, 9, 10, 14]) { m.at(3, 0, x, 4, 'w'); m.at(3, 0, x, 8, 'w'); }
        return m;
      },
      storms: ['0,2', '2,2', '4,0'],                                                                    // 屋頂破了洞、會打雷的房間
      posts: [{ need: [[4, 16], [15, 16]], set: [[9, 13, 'k'], [10, 13, 'k']], msg: '雷樁充飽了電——雷門打開了！' },
        { need: [[85, 4], [94, 4]], set: [[80, 6, 'k'], [80, 7, 'k']], msg: '兩根雷樁都充飽了電——往西的雷門打開了！' }],
      ents: [
        // 入口
        R(1, 2, 5, 8, { type: 'sign', text: ['【雷音塔】', '塔裡有幾間房的屋頂破了洞，雷會從洞口打下來。', '雷樁會把附近的雷吸過去；石像兵被雷劈中，石頭身體就會裂開。'] }),
        R(1, 2, 3, 9, { type: 'pot' }), R(1, 2, 16, 9, { type: 'pot' }),
        // 雷樁房：三根雷樁全部充電後出現寶箱（小鑰匙①）
        R(0, 2, 3, 9, { type: 'ballspark' }), R(0, 2, 16, 9, { type: 'ballspark' }),
        R(0, 2, 10, 5, { type: 'chest', id: 'c_tower_k1', item: 'key', charge: true }),
        R(0, 2, 17, 10, { type: 'sign', text: ['屋頂破了一個大洞，雷從洞口打下來。', '三根雷樁全部充飽電的話，說不定會發生什麼事。'] }),
        // 石像房：清房後出現寶箱（小鑰匙②）
        R(2, 2, 6, 6, { type: 'guard' }), R(2, 2, 13, 6, { type: 'guard' }), R(2, 2, 10, 9, { type: 'stormlet' }),
        R(2, 2, 10, 2, { type: 'chest', id: 'c_tower_k2', item: 'key', clear: true }),
        R(2, 2, 2, 9, { type: 'sign', text: ['石像兵是石頭做的，刀棍打不動。', '被雷劈中、或被霹靂彈炸過，身上就會裂開。'] }),
        // 中央大廳
        R(1, 1, 3, 6, { type: 'tbird' }), R(1, 1, 16, 6, { type: 'tbird' }), R(1, 1, 10, 9, { type: 'stormlet' }),
        R(1, 1, 3, 9, { type: 'sign', text: ['北邊大門的頂樓住著雷鼓獸。牠一打背上的鼓，雷就跟著打下來。', '要是那些雷，打在牠自己背上的鼓……'] }),
        // 東廂
        R(2, 1, 3, 3, { type: 'guard' }), R(2, 1, 16, 9, { type: 'stormlet' }), R(2, 1, 10, 6, { type: 'tbird' }),
        R(2, 1, 2, 9, { type: 'pot' }), R(2, 1, 17, 2, { type: 'pot' }),
        // 靈泉室：塔的半路多一座靈泉
        R(3, 1, 10, 5, { type: 'spring' }), R(3, 1, 2, 2, { type: 'pot' }), R(3, 1, 17, 10, { type: 'pot' }),
        R(3, 1, 7, 9, { type: 'sign', text: ['塔的半路湧出一口靈泉。', '喝一口，體力和法力都會補滿。'] }),
        // 冰封寶庫：水池中間的小島被冰塊封住，裡面有寶箱（火葫蘆融冰、寒冰珠或飛雲履過水）
        R(3, 2, 2, 4, { type: 'ballspark' }), R(3, 2, 17, 9, { type: 'ballspark' }),
        R(3, 2, 10, 6, { type: 'chest', id: 'c_tower_vault', item: 'money', amount: 100 }),
        R(3, 2, 2, 10, { type: 'sign', text: ['水池中間的小島被厚厚的冰封住了。', '先把冰融掉，再想辦法過水吧。'] }),
        // 藏經閣：要用前面迷宮的道具：石像兵要用霹靂彈炸裂（這裡沒有雷），往北的假石頭用照妖鏡照開
        R(4, 1, 10, 4, { type: 'guard' }), R(4, 1, 10, 8, { type: 'guard' }), R(4, 1, 17, 5, { type: 'tbird' }),
        R(4, 1, 2, 10, { type: 'sign', text: ['藏經閣裡沒有天窗，雷打不進來。', '石像兵的石頭身體，就靠霹靂彈了。'], more: ['往北的路被一堆石頭堵住了……', '這些石頭的影子怎麼在晃？'] }),
        // 雷雲平台：要用前面迷宮的道具：芭蕉扇吹開埋住雷樁的沙堆，雷就會被雷樁吸過去
        R(4, 0, 9, 6, { type: 'tbird' }), R(4, 0, 4, 9, { type: 'ballspark' }),
        R(4, 0, 9, 9, { type: 'sign', text: ['兩根雷樁被風吹來的沙子埋住了，雷打不到它們。', '往西的雷門，要兩根雷樁都充飽電才會打開。'] }),
        // 銅門廳
        R(3, 0, 3, 6, { type: 'guard' }), R(3, 0, 16, 3, { type: 'tbird' }), R(3, 0, 16, 9, { type: 'stormlet' }), R(3, 0, 12, 6, { type: 'tbird' }),
        R(3, 0, 2, 2, { type: 'pot' }), R(3, 0, 17, 10, { type: 'pot' }),
        // 寶物房：清房後出現寶箱（雷令旗）
        R(2, 0, 9, 3, { type: 'tbird' }), R(2, 0, 3, 6, { type: 'guard' }), R(2, 0, 16, 6, { type: 'stormlet' }), R(2, 0, 9, 9, { type: 'tbird' }),
        R(2, 0, 9, 6, { type: 'chest', id: 'c_tower_flag', item: 'flag', clear: true }),
        // 西廂
        R(0, 1, 4, 9, { type: 'stormlet' }), R(0, 1, 15, 9, { type: 'tbird' }), R(0, 1, 10, 4, { type: 'guard' }),
        R(0, 1, 2, 2, { type: 'pot' }), R(0, 1, 17, 10, { type: 'pot' }),
        R(0, 1, 12, 3, { type: 'sign', text: ['雷門被鎖住了，旁邊的兩根雷樁沒有電。', '這裡看不到天空……要是能把雷叫下來就好了。'] }),
        // 大鑰匙房：四根雷樁全部充電後出現寶箱（大鑰匙）
        R(0, 0, 10, 3, { type: 'ballspark' }), R(0, 0, 10, 9, { type: 'ballspark' }), R(0, 0, 3, 6, { type: 'tbird' }),
        R(0, 0, 10, 6, { type: 'chest', id: 'c_tower_bk', item: 'bigkey', charge: true }),
        R(0, 0, 2, 2, { type: 'pot' }), R(0, 0, 17, 2, { type: 'pot' }), R(0, 0, 2, 10, { type: 'pot' }),
        // 魔王房：雷鼓獸；打倒後掉蟠桃，出現寶箱（風火輪）。四個藍罐可以補法力
        R(1, 0, 10, 5, { type: 'boss', kind: 'drum', name: '雷鼓獸' }),
        R(1, 0, 10, 2, { type: 'chest', id: 'c_tower_wheel', item: 'wheel', clear: true }),
        R(1, 0, 2, 2, { type: 'pot' }), R(1, 0, 17, 2, { type: 'pot' }), R(1, 0, 2, 10, { type: 'pot' }), R(1, 0, 17, 10, { type: 'pot' })
      ],
      exits: [{ x: 30, y: 34, w: 1, h: 1, to: 'mountain', tx: 19, ty: 6, dir: 0 }]
    },

    // ── 第 8 區：幽影沼澤（迷霧竹林往東）──
    // 終年起濃霧（fog：只看得到身邊一小圈；芭蕉扇的大風吹得散一陣子）
    // 毒沼 p：泡在裡面走得很慢、一直扣血，泡太久會被毒氣嗆得退回岸上。入口那兩道寬寬的毒沼帶用走的過不去，要踩著風火輪一口氣衝過去
    // 東北的毒瘴洞：洞口被一圈毒沼圍住；東南：一圈毒瘴圍住的寶箱（淨瓶的水化得掉）；西南：毒沼裡的小島
    swamp: {
      name: '幽影沼澤', theme: 'swamp', fog: 0.62,
      build() {
        const m = M(40, 30, '.').frame('T');
        m.scatter('K', 16, 1801, 1, 1, 38, 28).scatter('T', 10, 1802, 1, 1, 38, 28).scatter('b', 18, 1803, 1, 1, 38, 28).scatter('o', 8, 1804, 1, 1, 38, 28);
        m.rect(0, 14, 9, 2, '_').rect(14, 14, 4, 2, '_').rect(23, 14, 9, 2, '_').rect(30, 9, 2, 5, '_');   // 從竹林過來的小路、小島上的路、往洞口的路
        m.rect(9, 1, 5, 28, 'p').rect(18, 1, 5, 28, 'p');                                                    // 兩道寬寬的毒沼帶
        m.rect(26, 1, 12, 5, '#').put(31, 5, 'u').put(32, 5, 'u').rect(27, 6, 10, 3, 'p');                  // 東北：毒瘴洞的洞口，前面一圈毒沼
        m.rect(24, 18, 6, 10, 'p').rect(26, 21, 2, 2, '.');                                                  // 西南：毒沼裡的小島
        m.rect(30, 19, 8, 8, '.').rect(31, 20, 6, 6, 'a').rect(32, 21, 4, 4, '.');                           // 東南：一圈毒瘴圍住的寶箱
        for (const [t, x, y] of SWAMP_FOES) if (t !== 'leech') m.put(x, y, '.'); // 水蛭精要躲在毒沼裡，不清掉
        for (const [x, y] of [[6, 12], [33, 10], [30, 22]]) m.put(x, y, '.');                               // 告示牌的位置
        return m;
      },
      ents: [
        { type: 'sign', x: 6, y: 12, text: ['【幽影沼澤】', '終年起霧，到處是毒沼。泡在毒沼裡會一直扣血，泡久了還會被毒氣嗆得退回岸上。', '霧太濃看不清楚的話，颳一陣大風就吹得散。'] },
        { type: 'sign', x: 33, y: 10, text: ['【毒瘴洞】', '洞口被一圈毒沼圍住了。', '洞裡的蟾蜍王一張大嘴，就吐出滿天的毒泡泡……'] },
        { type: 'sign', x: 30, y: 22, text: ['一圈毒瘴圍住了什麼東西。', '刀棍揮不散……要是有乾淨的水化得掉它就好了。'] },
        ...SWAMP_FOES.map(([type, x, y]) => ({ type, x, y })),
        { type: 'chest', id: 'c_swamp_gold', item: 'money', amount: 100, x: 26, y: 21 },
        { type: 'chest', id: 'c_swamp_heart', item: 'peachbit', x: 33, y: 22 }
      ],
      exits: [
        { x: 0, y: 14, w: 1, h: 2, to: 'forest', tx: 42, ty: 13, dir: 2 },
        { x: 31, y: 5, w: 2, h: 1, to: 'bogcave', tx: 30, ty: 32, dir: 1 }
      ]
    },

    // ── 第 8 座迷宮：毒瘴洞（3x3 的房間格，9 間全用）── 洞裡到處是毒沼
    //   (0,0) 大鑰匙房（一池毒水）  (1,0) 魔王房（蟾蜍王）  (2,0) 寶物房（淨瓶）
    //   (0,1) 西廂（往北被毒瘴堵住）  (1,1) 中央大廳  (2,1) 東廂
    //   (0,2) 毒沼房  (1,2) 入口  (2,2) 毒菇房
    // 流程：入口西邊的毒沼房清房得小鑰匙①；東邊的毒菇房清房得小鑰匙②
    //       → 大廳東邊的鎖門 → 寶物房拿淨瓶 → 大廳西邊的鎖門 → 用淨瓶化掉毒瘴 → 大鑰匙房把整池毒水淨化乾淨 → 大鑰匙 → 魔王大門
    bogcave: {
      name: '毒瘴洞', indoor: true, dungeon: true, tier: 2, bossHp: 30, theme: 'bog',
      build() {
        const m = Dungeon(4, 4);
        for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 3; rx++) m.room(rx, ry);
        for (const [rx, ry] of [[3, 0], [3, 1], [3, 2], [0, 3], [2, 3]]) m.room(rx, ry);  // 14 個房間：南邊兩間（毒沼深處、沉沒祭壇）、東邊三間（雷澤、靈泉洞、蟾蜍窩）
        m.door(1, 2, 'up').door(1, 2, 'left').door(1, 2, 'right');
        m.door(1, 1, 'left', 'n').door(1, 1, 'right', 'n').door(1, 1, 'up', 'N');
        m.door(0, 1, 'up').door(0, 0, 'down', 'h');
        m.door(0, 2, 'down', 'h').door(2, 2, 'down', 'h');                                 // 毒沼房、毒菇房清房後，往南的柵門才打開
        m.door(2, 1, 'right').door(3, 1, 'down').door(3, 1, 'up', 'm');                    // 東廂 → 雷澤（往南是靈泉洞；往北的雷門要雷令旗）
        m.door(3, 0, 'left', 'h').at(2, 0, 19, 6, 'h').at(2, 0, 19, 7, 'h');              // 蟾蜍窩清房後往西 → 寶物房
        m.at(0, 1, 9, 1, 'a').at(0, 1, 10, 1, 'a');                                                    // 西廂往北的通道被毒瘴堵住
        m.at(1, 2, 10, 10, 'u').at(1, 2, 4, 4, 'w').at(1, 2, 15, 4, 'w');                              // 入口：上樓的樓梯、兩根柱子
        m.box(0, 2, 2, 3, 6, 3, 'p').box(0, 2, 12, 3, 6, 3, 'p').box(0, 2, 2, 8, 6, 2, 'p').box(0, 2, 12, 8, 6, 2, 'p'); // 毒沼房：四池毒沼，中間留一個十字形的石頭路
        m.box(2, 2, 8, 5, 4, 3, 'p');                                                                   // 毒菇房
        for (const [x, y] of [[5, 4], [14, 4], [5, 8], [14, 8]]) m.at(1, 1, x, y, 'w');                // 中央大廳：四根柱子、中間一池毒沼
        m.box(1, 1, 8, 5, 4, 3, 'p');
        m.box(2, 1, 3, 3, 4, 3, 'p').box(2, 1, 13, 7, 4, 3, 'p');                                       // 東廂
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(2, 0, x, y, 'w');                // 寶物房
        m.box(0, 1, 4, 7, 5, 3, 'p').box(0, 1, 12, 3, 4, 2, 'p');                                       // 西廂
        m.box(0, 0, 6, 4, 8, 5, 'p').box(0, 0, 8, 5, 4, 3, 'k');                                        // 大鑰匙房：一池毒水圍著中間的小台子
        m.at(1, 0, 9, 11, 'h').at(1, 0, 10, 11, 'h');
        // 毒沼深處：五列寬的毒沼橫過整個房間（風火輪衝得過去），對岸的寶箱被木柵圍住（火葫蘆）
        m.box(0, 3, 1, 4, 18, 5, 'p').box(0, 3, 9, 9, 3, 1, 'z').at(0, 3, 9, 10, 'z').at(0, 3, 11, 10, 'z');
        // 沉沒祭壇：毒沼中間一座小島，島上兩座燭台；岸上兩座，右邊那座被裂石圍住（霹靂彈）
        m.box(2, 3, 1, 5, 18, 6, 'p').box(2, 3, 7, 6, 6, 4, 'k').at(2, 3, 7, 6, 'U').at(2, 3, 12, 6, 'U').at(2, 3, 4, 3, 'U');
        m.box(2, 3, 14, 2, 3, 3, 'v').at(2, 3, 15, 3, 'U');
        // 雷澤：一大片毒沼，北邊和南邊各有一座小島，島上各一根雷樁（沒有天空，要用雷令旗把雷叫下來）
        m.box(3, 1, 4, 2, 12, 9, 'p').box(3, 1, 8, 2, 4, 3, 'k').box(3, 1, 8, 8, 4, 3, 'k').at(3, 1, 8, 3, 'e').at(3, 1, 11, 9, 'e');
        // 靈泉洞
        m.box(3, 2, 2, 3, 3, 2, 'p').box(3, 2, 15, 8, 3, 2, 'p');
        // 蟾蜍窩：四池小毒沼
        for (const [x, y] of [[3, 3], [14, 3], [3, 8], [14, 8]]) m.box(3, 0, x, y, 3, 2, 'p');
        return m;
      },
      ents: [
        // 入口
        R(1, 2, 5, 8, { type: 'sign', text: ['【毒瘴洞】', '洞裡到處是毒沼。泡在毒沼裡會一直扣血——踩著風火輪一口氣衝過去吧。', '毒菇的菌傘一鼓起來，就要噴出毒孢子了，快躲開！'] }),
        R(1, 2, 3, 9, { type: 'pot' }), R(1, 2, 16, 9, { type: 'pot' }),
        // 毒沼房：清房後出現寶箱（小鑰匙①）
        R(0, 2, 4, 6, { type: 'frog' }), R(0, 2, 13, 3, { type: 'leech' }), R(0, 2, 10, 9, { type: 'mud' }),
        R(0, 2, 17, 6, { type: 'sign', text: ['往南的柵門，要等妖怪都打倒了才會打開。'] }),
        // 毒沼深處：要用前面迷宮的道具：風火輪衝過五列寬的毒沼、火葫蘆燒掉圍住寶箱的木柵（小鑰匙①）
        R(0, 3, 10, 10, { type: 'chest', id: 'c_bog_k1', item: 'key' }),
        R(0, 3, 4, 6, { type: 'frog' }), R(0, 3, 15, 6, { type: 'mud' }), R(0, 3, 4, 10, { type: 'shroom' }),
        R(0, 3, 3, 2, { type: 'sign', text: ['毒沼一路漫到對岸，走過去一定會被嗆回來。', '對岸的寶箱被一圈木柵圍住了。'] }),
        R(0, 3, 17, 2, { type: 'pot' }), R(0, 3, 17, 10, { type: 'pot' }),
        // 毒菇房：清房後出現寶箱（小鑰匙②）
        R(2, 2, 4, 4, { type: 'shroom' }), R(2, 2, 15, 4, { type: 'shroom' }), R(2, 2, 10, 9, { type: 'shroom' }), R(2, 2, 4, 9, { type: 'mud' }),
        // 沉沒祭壇：要用前面迷宮的道具：霹靂彈炸開圍住燭台的裂石、火葫蘆隔著毒沼點亮島上的燭台；四座都亮了，島上出現寶箱（小鑰匙②）
        R(2, 3, 10, 8, { type: 'chest', id: 'c_bog_k2', item: 'key', lamp: true }),
        R(2, 3, 2, 3, { type: 'frog' }), R(2, 3, 9, 7, { type: 'mud' }),
        R(2, 3, 7, 2, { type: 'sign', text: ['祭壇的四座燭台，有兩座在毒沼中間的小島上。', '右上角那座被裂開的大石頭圍住了。'] }),
        R(2, 2, 2, 7, { type: 'sign', text: ['泥怪被打散的話，會分成兩團小泥怪。', '……要是用乾淨的水把牠淨化掉呢？'] }),
        // 中央大廳
        R(1, 1, 3, 6, { type: 'frog' }), R(1, 1, 9, 6, { type: 'leech' }), R(1, 1, 10, 9, { type: 'mud' }),
        R(1, 1, 3, 9, { type: 'sign', text: ['北邊大門裡住著蟾蜍王。牠的皮又厚又黏，刀棍打上去都會滑開。', '可是牠一張大嘴巴，喉嚨深處就亮起綠光……'] }),
        // 東廂
        R(2, 1, 9, 6, { type: 'mud' }), R(2, 1, 14, 8, { type: 'leech' }), R(2, 1, 4, 8, { type: 'frog' }),
        R(2, 1, 2, 9, { type: 'pot' }), R(2, 1, 17, 2, { type: 'pot' }),
        // 雷澤：要用前面迷宮的道具：風火輪衝過毒沼上島、在雷樁旁插雷令旗把雷叫下來；兩根都充飽電，往北的雷門打開
        R(3, 1, 2, 3, { type: 'frog' }), R(3, 1, 17, 8, { type: 'frog' }), R(3, 1, 13, 5, { type: 'mud' }),
        R(3, 1, 2, 9, { type: 'sign', text: ['毒沼中間的兩座小島上各有一根雷樁。', '洞裡看不到天空……雷要自己叫下來。'], more: ['往北的雷門，兩根雷樁都充飽電才會打開。', '往南的小島下去，有一口靈泉。'] }),
        // 靈泉洞：毒瘴洞半路的第二座靈泉
        R(3, 2, 10, 5, { type: 'spring' }), R(3, 2, 2, 10, { type: 'pot' }), R(3, 2, 17, 2, { type: 'pot' }),
        // 蟾蜍窩：清房後往西的柵門才打開
        R(3, 0, 6, 6, { type: 'frog' }), R(3, 0, 4, 3, { type: 'leech' }), R(3, 0, 10, 3, { type: 'shroom' }), R(3, 0, 10, 9, { type: 'mud' }), R(3, 0, 17, 6, { type: 'frog' }),
        // 寶物房：清房後出現寶箱（淨瓶）
        R(2, 0, 9, 3, { type: 'frog' }), R(2, 0, 3, 6, { type: 'mud' }), R(2, 0, 16, 6, { type: 'shroom' }), R(2, 0, 9, 9, { type: 'frog' }),
        R(2, 0, 9, 6, { type: 'chest', id: 'c_bog_vase', item: 'vase', clear: true }),
        // 西廂
        R(0, 1, 15, 9, { type: 'frog' }), R(0, 1, 3, 4, { type: 'shroom' }), R(0, 1, 6, 8, { type: 'leech' }),
        R(0, 1, 2, 2, { type: 'pot' }), R(0, 1, 17, 10, { type: 'pot' }),
        R(0, 1, 7, 3, { type: 'sign', text: ['一團毒瘴堵住了往北的路。', '刀棍揮不散……要是有乾淨的水化得掉它就好了。'] }),
        // 大鑰匙房：整池毒水淨化乾淨後，中間的台子上出現寶箱（大鑰匙）
        R(0, 0, 3, 3, { type: 'frog' }), R(0, 0, 7, 6, { type: 'leech' }), R(0, 0, 16, 3, { type: 'shroom' }),
        R(0, 0, 10, 6, { type: 'chest', id: 'c_bog_bk', item: 'bigkey', pure: true }),
        R(0, 0, 2, 10, { type: 'pot' }), R(0, 0, 17, 10, { type: 'pot' }), R(0, 0, 2, 2, { type: 'pot' }),
        R(0, 0, 4, 10, { type: 'sign', text: ['一整池都是毒水。中間的台子上空空的……', '要是能把整池毒水都淨化乾淨，說不定會發生什麼事。'] }),
        // 魔王房：蟾蜍王；打倒後掉蟠桃，出現寶箱（避毒珠）。四個藍罐可以補法力
        R(1, 0, 10, 5, { type: 'boss', kind: 'toad', name: '蟾蜍王' }),
        R(1, 0, 10, 2, { type: 'chest', id: 'c_bog_pearl', item: 'poisonpearl', clear: true }),
        R(1, 0, 2, 2, { type: 'pot' }), R(1, 0, 17, 2, { type: 'pot' }), R(1, 0, 2, 10, { type: 'pot' }), R(1, 0, 17, 10, { type: 'pot' })
      ],
      posts: [{ need: [[68, 15], [71, 21]], set: [[69, 13, 'k'], [70, 13, 'k']], msg: '兩根雷樁都充飽了電——往北的雷門打開了！' }],
      exits: [{ x: 30, y: 34, w: 1, h: 1, to: 'swamp', tx: 31, ty: 9, dir: 0 }]
    },

    // ── 第 9 區：千機城（蜃氣沙漠往西，要帶著避毒珠走過毒水溝）── 一座到處是機關的老城：輸送帶、定時冒出來的地刺、轉個不停的刀輪閘
    //   西北的機關樓大門由兩個開關控制：北邊輸送帶通道盡頭的開關（輸送帶太快走不上去，要踩風火輪衝上去）、南邊水池小島上的開關（伸縮棍隔著水打得到）
    gearcity: {
      name: '千機城', theme: 'mech', fishSpot: 'canal',
      build() {
        const m = M(40, 30, '.').frame('#');
        m.scatter('$', 12, 1901, 1, 1, 38, 28).scatter('x', 5, 1902, 1, 1, 38, 28).scatter('|', 5, 1903, 1, 1, 38, 28);
        m.rect(12, 14, 28, 2, '_').rect(8, 7, 2, 9, '_').rect(8, 14, 5, 2, '_');                            // 東邊城門往西的大路、往北到機關樓的路
        m.rect(2, 1, 15, 6, '#').put(8, 6, '#').put(9, 6, '#').put(4, 3, '|').put(13, 3, '|').put(8, 2, '|'); // 西北：機關樓（大門平常關著，屋頂上幾根煙囪）
        m.rect(20, 1, 2, 12, '#').rect(24, 1, 2, 12, '#').rect(22, 1, 2, 3, '.').rect(22, 4, 2, 9, '}');      // 北邊：往下送的輸送帶通道，盡頭是開關①
        m.rect(16, 20, 10, 8, '~').rect(19, 23, 3, 2, '.');                                                // 南邊：水池中間的小島（開關②）
        m.rect(29, 2, 9, 8, '#').rect(30, 3, 7, 6, '.').put(33, 9, '%').put(34, 9, '%');                    // 東北：刀輪閘關住的小院子
        m.rect(2, 20, 9, 8, '.');                                                                          // 西南：地刺圍住的寶箱
        m.rect(13, 9, 2, 3, '>').rect(28, 18, 2, 3, '<');                                                   // 路邊兩小段輸送帶
        m.put(22, 1, 'j').put(20, 23, 'j');
        for (const [, x, y] of MECH_FOES) m.put(x, y, '.');
        for (const [x, y] of [[36, 12], [11, 12], [21, 13], [17, 18], [32, 11], [7, 19]]) m.put(x, y, '.');  // 告示牌的位置
        return m;
      },
      switches: [
        { x: 22, y: 1, need: [[20, 23]], set: [[8, 6, 'u'], [9, 6, 'u']], msg: '轟隆隆……機關樓的大門打開了！', wait: '喀啦一聲，機關轉了一下……好像還差另一個開關。' },
        { x: 20, y: 23, need: [[22, 1]], set: [[8, 6, 'u'], [9, 6, 'u']], msg: '轟隆隆……機關樓的大門打開了！', wait: '喀啦一聲，機關轉了一下……好像還差另一個開關。' }
      ],
      ents: [
        { type: 'sign', x: 36, y: 12, text: ['【千機城】', '從前住著一群能工巧匠的城，現在只剩滿城的機關還在自己動。', '地上的輸送帶會把人送走；鐵板上的小洞一發紅光，尖刺就要冒出來了！'] },
        { type: 'sign', x: 11, y: 12, text: ['【機關樓】', '大門由兩個開關控制：一個在北邊輸送帶通道的盡頭，一個在南邊水池的小島上。'] },
        { type: 'sign', x: 21, y: 13, text: ['輸送帶跑得比人還快，用走的上不去。', '……要是能一口氣衝上去就好了。'] },
        { type: 'sign', x: 17, y: 18, text: ['水池中間的小島上有個開關。', '游不過去……隔著水打得到嗎？'] },
        { type: 'sign', x: 32, y: 11, text: ['刀輪閘轉個不停，刀棍伸進去只會被彈開。', '要是有什麼東西卡得住刀輪就好了。'] },
        { type: 'sign', x: 7, y: 19, text: ['一圈地刺圍著一個寶箱。', '看準尖刺縮回去的時候再走過去。'] },
        ...MECH_FOES.map(([type, x, y, axis]) => ({ type, x, y, axis })),
        ...[[4, 23], [5, 23], [6, 23], [4, 25], [6, 25], [4, 27], [5, 27], [6, 27], [3, 24], [7, 24], [3, 26], [7, 26]].map(([x, y], i) => ({ type: 'trap', x, y, per: 2.2, off: (i % 4) * 0.55 })),
        ...[[14, 14], [16, 15], [18, 14], [27, 15], [29, 14]].map(([x, y], i) => ({ type: 'trap', x, y, per: 2.6, off: i * 0.5 })),
        { type: 'chest', id: 'c_gear_gold', item: 'money', amount: 100, x: 5, y: 26 },
        { type: 'chest', id: 'c_gear_heart', item: 'peachbit', x: 33, y: 5 }
      ],
      exits: [
        { x: 39, y: 14, w: 1, h: 2, to: 'desert', tx: 1, ty: 14, dir: 2 },
        { x: 8, y: 6, w: 2, h: 1, to: 'gearworks', tx: 30, ty: 32, dir: 1 }
      ]
    },

    // ── 第 9 座迷宮：機關樓（3x3 的房間格，9 間全用）── 樓裡到處是輸送帶和地刺
    //   (0,0) 大鑰匙房（往下送的輸送帶通道，盡頭被刀輪閘擋住）  (1,0) 魔王房（木甲將軍）  (2,0) 寶物房（乾坤圈）
    //   (0,1) 西廂（往北被刀輪閘堵住）  (1,1) 中央大廳  (2,1) 東廂
    //   (0,2) 輸送帶房  (1,2) 入口  (2,2) 地刺房
    // 流程：入口西邊的輸送帶房清房得小鑰匙①；東邊的地刺房清房得小鑰匙②
    //       → 大廳東邊的鎖門 → 寶物房拿乾坤圈 → 大廳西邊的鎖門 → 用乾坤圈卡住刀輪閘 → 大鑰匙房：乾坤圈卡住通道盡頭的刀輪閘，再踩風火輪衝上輸送帶 → 大鑰匙 → 魔王大門
    gearworks: {
      name: '機關樓', indoor: true, dungeon: true, tier: 3, bossHp: 32, theme: 'works',
      build() {
        const m = Dungeon(5, 4);
        for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 3; rx++) m.room(rx, ry);
        for (const [rx, ry] of [[0, 3], [2, 3], [3, 0], [3, 1], [3, 2], [4, 0], [4, 1]]) m.room(rx, ry); // 16 個房間：南邊兩間（毒水機房、逆流輸送帶）、東邊五間（機關靈泉、木人工坊、鏡雷廳、熔爐房、齒輪大廳）
        m.door(1, 2, 'up').door(1, 2, 'left').door(1, 2, 'right');
        m.door(1, 1, 'left', 'n').door(1, 1, 'right', 'n').door(1, 1, 'up', 'N');
        m.door(0, 1, 'up').door(0, 0, 'down', 'h');
        m.door(0, 2, 'down', 'h').door(2, 2, 'down', 'h');                                 // 輸送帶房、地刺房清房後，往南的柵門才打開
        m.door(2, 1, 'right').door(3, 1, 'right').door(3, 1, 'down');                     // 東廂 → 機關靈泉（往南木人工坊）→ 鏡雷廳
        m.door(4, 1, 'up', 'm').door(4, 0, 'left', 'z');                                   // 鏡雷廳往北是雷門 → 熔爐房往西被木柵堵住
        m.door(3, 0, 'left', 'h').at(2, 0, 19, 6, 'h').at(2, 0, 19, 7, 'h');              // 齒輪大廳清房後往西 → 寶物房
        m.at(0, 1, 9, 1, '%').at(0, 1, 10, 1, '%');                                                    // 西廂往北的通道被刀輪閘堵住
        m.at(1, 2, 10, 10, 'u').at(1, 2, 4, 4, 'w').at(1, 2, 15, 4, 'w');                              // 入口：下樓的樓梯、兩根柱子
        m.box(0, 2, 3, 3, 13, 1, '>').box(0, 2, 16, 3, 1, 6, '}').box(0, 2, 4, 9, 13, 1, '<').box(0, 2, 3, 4, 1, 6, '{'); // 輸送帶房：繞一圈的輸送帶
        for (const [x, y] of [[6, 6], [13, 6]]) m.at(0, 2, x, y, 'w');
        for (const [x, y] of [[5, 4], [14, 4], [5, 8], [14, 8]]) m.at(1, 1, x, y, 'w');                // 中央大廳
        m.box(1, 1, 7, 3, 6, 1, '<').box(1, 1, 7, 9, 6, 1, '>');
        m.box(2, 1, 3, 3, 1, 7, '}').box(2, 1, 16, 3, 1, 7, '{');                                       // 東廂：兩條直的輸送帶
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(2, 0, x, y, 'w');                // 寶物房
        m.box(0, 1, 6, 4, 8, 1, '>').box(0, 1, 6, 8, 8, 1, '<');                                       // 西廂
        m.box(0, 0, 8, 3, 1, 8, 'w').box(0, 0, 11, 3, 1, 8, 'w').box(0, 0, 9, 6, 2, 5, '}').at(0, 0, 9, 5, '%').at(0, 0, 10, 5, '%'); // 大鑰匙房：兩排柱子夾著往下送的輸送帶通道，通道盡頭被刀輪閘擋住
        m.at(1, 0, 9, 11, 'h').at(1, 0, 10, 11, 'h');
        // 毒水機房：四列深的毒水溝橫過房間（避毒珠才走得進去），對岸的寶箱小室被毒瘴封住（淨瓶）
        m.box(0, 3, 1, 5, 18, 4, '&').at(0, 3, 8, 9, 'w').at(0, 3, 8, 10, 'w').at(0, 3, 12, 9, 'w').at(0, 3, 12, 10, 'w').box(0, 3, 9, 9, 3, 1, 'a');
        // 逆流輸送帶：一條往上送的輸送帶通道，盡頭被裂石堵住（風火輪逆著衝下去、霹靂彈炸開）
        m.box(2, 3, 8, 3, 1, 8, 'w').box(2, 3, 11, 3, 1, 8, 'w').box(2, 3, 9, 3, 2, 4, '{').box(2, 3, 9, 9, 2, 1, 'v');
        m.box(2, 3, 3, 4, 3, 1, '>').box(2, 3, 14, 7, 3, 1, '<');
        // 機關靈泉：四根柱子
        for (const [x, y] of [[5, 4], [14, 4], [5, 8], [14, 8]]) m.at(3, 1, x, y, 'w');
        // 木人工坊：兩條橫的輸送帶
        m.box(3, 2, 3, 4, 14, 1, '>').box(3, 2, 3, 8, 14, 1, '<');
        // 鏡雷廳：兩根雷樁（沒有天空，要雷令旗），右下那根被障眼法的假石頭圍住（照妖鏡）
        m.at(4, 1, 6, 3, 'e').box(4, 1, 13, 8, 3, 3, 'Q').at(4, 1, 14, 9, 'e');
        // 熔爐房：一條四格寬的熔岩溝隔開往西的出口（風火輪衝得過去，飛雲履跳不過）；出口被木柵堵住（火葫蘆）
        m.box(4, 0, 3, 2, 4, 9, 'l').at(4, 0, 12, 4, 'w').at(4, 0, 12, 8, 'w').at(4, 0, 16, 4, 'w').at(4, 0, 16, 8, 'w');
        // 齒輪大廳：中間兩條輸送帶
        m.box(3, 0, 4, 4, 1, 5, '}').box(3, 0, 15, 4, 1, 5, '{');
        return m;
      },
      ents: [
        // 入口
        R(1, 2, 5, 8, { type: 'sign', text: ['【機關樓】', '樓裡到處是輸送帶和地刺。輸送帶跑得比人還快，逆著走是走不上去的。', '木人一上緊發條就會直直衝過來，閃到旁邊去！'] }),
        R(1, 2, 3, 9, { type: 'pot' }), R(1, 2, 16, 9, { type: 'pot' }),
        // 輸送帶房：清房後出現寶箱（小鑰匙①）
        R(0, 2, 9, 5, { type: 'puppet' }), R(0, 2, 12, 8, { type: 'puppet' }), R(0, 2, 2, 10, { type: 'puppet' }), R(0, 2, 17, 2, { type: 'xbow' }),
        R(0, 2, 2, 2, { type: 'sign', text: ['往南的柵門，要等妖怪都打倒了才會打開。'] }),
        // 毒水機房：要用前面迷宮的道具：避毒珠走過毒水溝、淨瓶化掉封住小室的毒瘴（小鑰匙①）
        R(0, 3, 10, 10, { type: 'chest', id: 'c_gw_k1', item: 'key' }),
        R(0, 3, 3, 10, { type: 'puppet' }), R(0, 3, 16, 10, { type: 'xbow' }), R(0, 3, 16, 3, { type: 'puppet' }),
        R(0, 3, 3, 2, { type: 'sign', text: ['機關樓排出來的毒水，又深又濃。', '對岸的小室被一團毒瘴封住了。'] }),
        R(0, 3, 17, 2, { type: 'pot' }),
        // 地刺房：清房後出現寶箱（小鑰匙②）
        ...[[5, 4], [8, 4], [11, 4], [14, 4], [5, 6], [8, 6], [11, 6], [14, 6], [5, 8], [8, 8], [11, 8], [14, 8]].map(([x, y]) => R(2, 2, x, y, { type: 'trap', per: 2.4, off: (x - 5) / 9 * 1.2 })),
        R(2, 2, 9, 3, { type: 'roller', axis: 'h' }), R(2, 2, 12, 9, { type: 'roller', axis: 'h' }), R(2, 2, 16, 5, { type: 'puppet' }),
        // 逆流輸送帶：要用前面迷宮的道具：風火輪逆著輸送帶衝下去、在裂石前的平地放霹靂彈，再踏上輸送帶被送回去，正好躲開爆炸（小鑰匙②）
        R(2, 3, 10, 10, { type: 'chest', id: 'c_gw_k2', item: 'key' }),
        R(2, 3, 4, 7, { type: 'puppet' }), R(2, 3, 15, 4, { type: 'roller', axis: 'v' }), R(2, 3, 3, 10, { type: 'xbow' }),
        R(2, 3, 13, 2, { type: 'sign', text: ['通道裡的輸送帶一直往上送，走是走不下去的。', '通道盡頭被裂開的大石頭堵住了。'] }),
        // 中央大廳
        R(1, 1, 2, 3, { type: 'xbow' }), R(1, 1, 17, 9, { type: 'xbow' }), R(1, 1, 10, 6, { type: 'marionette' }),
        R(1, 1, 3, 9, { type: 'sign', text: ['北邊大門裡守著木甲將軍。牠全身木甲、刀棍打上去只會鏗一聲。', '聽說牠背上藏著一顆動力核心……'] }),
        // 東廂
        R(2, 1, 9, 6, { type: 'roller', axis: 'v' }), R(2, 1, 12, 4, { type: 'puppet' }), R(2, 1, 6, 9, { type: 'marionette' }),
        R(2, 1, 2, 9, { type: 'pot' }), R(2, 1, 17, 2, { type: 'pot' }),
        // 機關靈泉：機關樓半路的第二座靈泉
        R(3, 1, 10, 5, { type: 'spring' }), R(3, 1, 2, 2, { type: 'pot' }), R(3, 1, 17, 10, { type: 'pot' }),
        // 木人工坊（選走）：清房後出現寶箱（100 兩）
        R(3, 2, 5, 6, { type: 'puppet' }), R(3, 2, 14, 6, { type: 'puppet' }), R(3, 2, 10, 10, { type: 'marionette' }), R(3, 2, 2, 3, { type: 'xbow' }), R(3, 2, 17, 3, { type: 'xbow' }),
        R(3, 2, 10, 6, { type: 'chest', id: 'c_gw_shop', item: 'money', amount: 100, clear: true }),
        // 鏡雷廳：要用前面迷宮的道具：照妖鏡照開假石頭、雷令旗把雷叫下來替兩根雷樁充電，往北的雷門才打開
        R(4, 1, 10, 6, { type: 'puppet' }), R(4, 1, 17, 3, { type: 'xbow' }), R(4, 1, 3, 9, { type: 'roller', axis: 'h' }),
        R(4, 1, 2, 2, { type: 'sign', text: ['往北的雷門，要兩根雷樁都充飽電才會打開。', '這裡看不到天空……'], more: ['右下角那堆石頭，影子怎麼在晃？'] }),
        // 熔爐房：要用前面迷宮的道具：風火輪衝過熔岩溝、火葫蘆燒掉往西出口的木柵
        R(4, 0, 14, 6, { type: 'puppet' }), R(4, 0, 10, 3, { type: 'xbow' }), R(4, 0, 10, 9, { type: 'roller', axis: 'h' }),
        R(4, 0, 17, 10, { type: 'sign', text: ['熔岩溝有四步寬，跳是跳不過去的。', '往西的出口被一排木柵堵住了。'] }),
        // 齒輪大廳：清房後往西的柵門才打開
        R(3, 0, 8, 4, { type: 'puppet' }), R(3, 0, 12, 8, { type: 'marionette' }), R(3, 0, 10, 6, { type: 'roller', axis: 'v' }), R(3, 0, 2, 2, { type: 'xbow' }), R(3, 0, 17, 10, { type: 'xbow' }),
        // 寶物房：清房後出現寶箱（乾坤圈）
        R(2, 0, 6, 3, { type: 'puppet' }), R(2, 0, 13, 9, { type: 'puppet' }), R(2, 0, 10, 4, { type: 'roller', axis: 'h' }), R(2, 0, 17, 6, { type: 'marionette' }),
        R(2, 0, 9, 6, { type: 'chest', id: 'c_gw_ring', item: 'ring', clear: true }),
        // 西廂
        R(0, 1, 15, 6, { type: 'puppet' }), R(0, 1, 3, 3, { type: 'marionette' }), R(0, 1, 10, 6, { type: 'roller', axis: 'v' }),
        R(0, 1, 2, 9, { type: 'pot' }), R(0, 1, 17, 10, { type: 'pot' }),
        R(0, 1, 7, 2, { type: 'sign', text: ['刀輪閘堵住了往北的路，刀棍伸進去只會被彈開。', '要是有什麼東西卡得住刀輪就好了。'] }),
        // 大鑰匙房：通道盡頭的台子上放著大鑰匙
        R(0, 0, 4, 5, { type: 'puppet' }), R(0, 0, 15, 8, { type: 'marionette' }), R(0, 0, 3, 9, { type: 'xbow' }), R(0, 0, 16, 3, { type: 'xbow' }),
        ...[[5, 7], [14, 5], [6, 10], [13, 10]].map(([x, y], i) => R(0, 0, x, y, { type: 'trap', per: 2.4, off: i * 0.6 })),
        R(0, 0, 9, 3, { type: 'chest', id: 'c_gw_bk', item: 'bigkey' }),
        R(0, 0, 2, 2, { type: 'pot' }), R(0, 0, 17, 2, { type: 'pot' }),
        R(0, 0, 13, 9, { type: 'sign', text: ['輸送帶通道的盡頭放著一個寶箱，可是被刀輪閘擋住了。', '先把刀輪卡住，再一口氣衝上去吧。'] }),
        // 魔王房：木甲將軍；打倒後掉蟠桃，出現寶箱（筋斗雲）。地上六塊地刺機關由魔王啟動；四個藍罐可以補法力
        R(1, 0, 10, 5, { type: 'boss', kind: 'mecha', name: '木甲將軍' }),
        ...[[4, 4], [15, 4], [4, 9], [15, 9], [7, 7], [12, 7]].map(([x, y]) => R(1, 0, x, y, { type: 'trap', man: true })),
        R(1, 0, 10, 2, { type: 'chest', id: 'c_gw_cloud', item: 'jindou', clear: true }),
        R(1, 0, 2, 2, { type: 'pot' }), R(1, 0, 17, 2, { type: 'pot' }), R(1, 0, 2, 10, { type: 'pot' }), R(1, 0, 17, 10, { type: 'pot' })
      ],
      posts: [{ need: [[86, 15], [94, 21]], set: [[89, 13, 'k'], [90, 13, 'k']], msg: '兩根雷樁都充飽了電——往北的雷門打開了！' }],
      exits: [{ x: 30, y: 34, w: 1, h: 1, to: 'gearcity', tx: 8, ty: 7, dir: 0 }]
    },

    // ── 第 10 區：雲海天路（雲來鎮北邊的登雲台駕筋斗雲上來）── 整片雲海，到處是踩空就會掉下去的缺口（;），還有一下子凝成雲、一下子散開的浮雲（:）
    //   南：抵達的雲島（登雲台回雲來鎮）→ 浮雲小路 → 中央雲島 → 北邊的雲宮大門（被兩盞天燈封住）
    //   西雲島（浮雲小路過去）、東雲島（飛雲履跳過缺口）各有一盞天燈，用火葫蘆點亮；西南的小雲島有蟠桃寶箱，東北的小雲島有銀兩
    skyway: {
      name: '雲海天路', theme: 'sky', sky: true,
      build() {
        const m = M(40, 30, ';');
        m.rect(15, 23, 10, 6, '.').rect(19, 23, 2, 6, '_');                                   // 南：抵達的雲島
        m.rect(19, 18, 2, 5, '_').rect(19, 19, 2, 3, ':');                                     // 往北的浮雲小路
        m.rect(13, 11, 14, 7, '.').rect(13, 14, 14, 2, '_').rect(19, 11, 2, 7, '_');            // 中央雲島
        m.rect(15, 7, 10, 4, '.').rect(19, 7, 2, 4, '_');                                      // 雲宮門前的小廣場
        m.rect(11, 1, 18, 4, 'R').rect(11, 5, 18, 2, 'H').put(19, 6, 'D').put(20, 6, 'D').put(19, 7, 'Z').put(20, 7, 'Z'); // 北：雲宮的大殿（金色屋頂；大門前封著兩塊石板）
        m.rect(1, 10, 7, 8, '.').rect(8, 13, 5, 2, ':').rect(3, 13, 5, 2, '_');               // 西雲島：浮雲小路過去
        m.rect(29, 9, 10, 9, '.').rect(29, 14, 7, 2, '_');                                      // 東雲島：中央雲島和東雲島之間是兩格寬的缺口（飛雲履跳過去）
        m.rect(33, 6, 2, 3, ':').rect(31, 2, 7, 4, '.');                                        // 東北的小雲島：浮雲小路上去
        m.rect(9, 24, 6, 2, ':').rect(3, 22, 4, 5, '.');                                        // 西南的小雲島：浮雲小路過去，最後還有兩格缺口要跳
        m.rect(7, 24, 2, 2, ';');
        m.put(3, 12, 'U').put(36, 11, 'U');                                                      // 兩盞天燈
        for (const [x, y] of [[16, 26], [23, 13], [5, 16], [33, 16]]) m.put(x, y, 'o');         // 幾顆白石
        return m;
      },
      lamps: [{ need: [[3, 12], [36, 11]], set: [[19, 7, '_'], [20, 7, '_']], msg: '兩盞天燈都亮了——封住雲宮大門的石板移開了！' }],
      ents: [
        { type: 'cloudpad', x: 19.5, y: 27, to: 'hub', tx: 19, ty: 5, dir: 0 },
        { type: 'sign', x: 17, y: 24, text: ['【雲海天路】', '腳下的雲有些地方是空的，一腳踩空就會掉下雲海！', '發著光的浮雲一下子凝成雲、一下子散開，看準它凝起來的時候再走過去。'] },
        { type: 'sign', x: 17, y: 9, text: ['【天外雲宮】', '大門被兩塊石板封住了，要點亮兩盞天燈才會移開：一盞在西邊的雲島，一盞在東邊的雲島。', '天燈要用火才點得亮。'] },
        { type: 'sign', x: 25, y: 12, text: ['往東的雲斷了一大截。', '……用跳的跳得過去嗎？'] },
        { type: 'tsoldier', x: 16, y: 12 }, { type: 'tsoldier', x: 24, y: 16 }, { type: 'tsoldier', x: 5, y: 11 }, { type: 'tsoldier', x: 34, y: 12 },
        { type: 'cloudbeast', x: 10, y: 8 }, { type: 'cloudbeast', x: 28, y: 21 }, { type: 'cloudbeast', x: 22, y: 9 },
        { type: 'tiangou', x: 8, y: 20 }, { type: 'mirrorboy', x: 31, y: 5 },
        { type: 'chest', id: 'c_sky_heart', item: 'peachbit', x: 4, y: 24 },
        { type: 'chest', id: 'c_sky_gold', item: 'money', amount: 150, x: 34, y: 3 }
      ],
      exits: [{ x: 19, y: 6, w: 2, h: 1, to: 'cloudpalace', tx: 30, ty: 32, dir: 1 }]
    },

    // ── 最後的迷宮：天外雲宮（5x4 的房間格，用 18 間）── 雲宮的地板有些地方破了，看得到底下的雲海
    //   (0,0) 蟠桃房（毒水和沙堆：淨瓶淨化、芭蕉扇吹開）  (1,0) 魔王房（幻天魔君）  (2,0) 大鑰匙房  (3,0) 雷雲殿（清房）  (4,0) 八卦爐房（火葫蘆＋乾坤圈）
    //   (0,1) 西廂（往北被陰氣堵住：長明燈）  (1,1) 中央大殿（浮雲橋）  (2,1) 東廂  (3,1) 天兵演武場（清房）  (4,1) 風雷閣（芭蕉扇＋雷令旗）
    //   (0,2) 天燈房（火葫蘆）  (1,2) 入口  (2,2) 雷樁房（打雷）  (3,2) 天河靈泉  (4,2) 仙鶴庭（選走：清房拿銀子）
    //   (0,3) 雲海斷橋（飛雲履／風火輪＋寒冰珠）  (2,3) 雲獸巢（清房）  (3,3) 鏡台（照妖鏡＋伸縮棍）
    // 流程：天燈房點亮四盞天燈 → 往南的石板移開 → 雲海斷橋：跳過缺口、凍住天河 → 小鑰匙①
    //       雷樁房三根雷樁充飽電 → 往南的石板移開 → 雲獸巢清房 → 鏡台：照出開關、伸縮棍隔著缺口打 → 小鑰匙②
    //       → 大殿東邊的鎖門 → 東廂 → 天兵演武場（往南是靈泉）→ 風雷閣：吹開沙堆、插旗充雷樁 → 八卦爐房：融冰、卡刀輪 → 雷雲殿 → 大鑰匙
    //       → 魔王大門；大殿西邊的鎖門 → 西廂：長明燈驅散陰氣 → 蟠桃房：淨化毒水（選走）
    cloudpalace: {
      name: '天外雲宮', indoor: true, dungeon: true, tier: 3, bossHp: 40, theme: 'heaven', sky: true, storms: ['2,2', '3,0'],
      build() {
        const m = Dungeon(5, 4);
        for (let ry = 0; ry < 4; ry++) for (let rx = 0; rx < 5; rx++) if (!(ry === 3 && (rx === 1 || rx === 4))) m.room(rx, ry);
        m.door(1, 2, 'up').door(1, 2, 'left').door(1, 2, 'right');
        m.door(1, 1, 'left', 'n').door(1, 1, 'right', 'n').door(1, 1, 'up', 'N');
        m.door(0, 1, 'up').door(0, 0, 'down', 'h');
        m.door(0, 2, 'down', 'Z').door(2, 2, 'down', 'Z').door(2, 3, 'right', 'h');                   // 天燈房、雷樁房往南被石板封住
        m.door(2, 1, 'right').door(3, 1, 'right', 'h').door(3, 1, 'down').door(3, 2, 'right');
        m.door(4, 1, 'up', 'm').door(4, 0, 'left').door(3, 0, 'left', 'h');
        m.at(0, 1, 9, 1, 'M').at(0, 1, 10, 1, 'M');                                                   // 西廂往北的通道被陰氣堵住
        m.at(1, 2, 10, 10, 'u'); for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(1, 2, x, y, 'w'); // 入口：下樓的樓梯、四根柱子
        // 天燈房：中間一圈破掉的地板，中間的小台子（浮雲橋過去）
        m.box(0, 2, 7, 4, 6, 5, ';').box(0, 2, 9, 5, 2, 3, 'k').box(0, 2, 7, 6, 2, 1, ':');
        for (const [x, y] of [[3, 3], [16, 3], [3, 9], [16, 9]]) m.at(0, 2, x, y, 'U');
        // 雲海斷橋：橫過房間的兩列缺口；下面是一條天河，小鑰匙放在河中的小島上
        m.box(0, 3, 1, 5, 18, 2, ';').box(0, 3, 5, 7, 14, 4, '~').box(0, 3, 13, 8, 4, 2, 'k');
        // 雷樁房：三根雷樁（屋頂破了個大洞，一直打雷）
        for (const [x, y] of [[4, 4], [15, 4], [10, 8]]) m.at(2, 2, x, y, 'e');
        // 雲獸巢：幾個破洞
        m.box(2, 3, 4, 4, 2, 2, ';').box(2, 3, 14, 4, 2, 2, ';').box(2, 3, 9, 8, 2, 2, ';');
        // 鏡台：北邊一整排缺口，中間的小台子上有個開關，被一圈假石頭擋住；寶箱關在右下角的石閘門後面
        m.box(3, 3, 1, 2, 18, 3, ';').box(3, 3, 9, 2, 3, 2, 'Q').at(3, 3, 10, 2, 'j');
        m.box(3, 3, 14, 8, 1, 3, 'w').box(3, 3, 15, 8, 4, 1, 'w').at(3, 3, 14, 9, '!');
        // 中央大殿：往北的大門前橫著一道雲海的裂縫，中間架著浮雲橋
        m.box(1, 1, 1, 3, 18, 2, ';').box(1, 1, 9, 3, 2, 2, ':');
        for (const [x, y] of [[4, 7], [15, 7]]) m.at(1, 1, x, y, 'w');
        m.box(1, 1, 1, 8, 2, 3, ';').box(1, 1, 17, 8, 2, 3, ';');
        // 東廂、西廂：幾個破洞
        m.box(2, 1, 5, 5, 3, 3, ';').box(2, 1, 12, 3, 3, 3, ';');
        m.box(0, 1, 5, 5, 3, 3, ';').box(0, 1, 12, 5, 3, 3, ';');
        // 天兵演武場：四根柱子
        for (const [x, y] of [[5, 4], [14, 4], [5, 8], [14, 8]]) m.at(3, 1, x, y, 'w');
        // 天河靈泉：靈泉兩邊是天河
        m.box(3, 2, 2, 3, 3, 6, '~').box(3, 2, 15, 3, 3, 6, '~');
        // 仙鶴庭：中間一大片破洞
        m.box(4, 2, 7, 4, 6, 4, ';');
        // 風雷閣：兩根雷樁都被厚厚的沙堆圍住
        m.box(4, 1, 2, 3, 5, 5, 'A').at(4, 1, 4, 5, 'e').box(4, 1, 13, 5, 5, 5, 'A').at(4, 1, 15, 7, 'e');
        // 八卦爐房：中間是燒著三昧真火的八卦爐；往北的走道被冰塊堵住，西邊一整排刀輪閘
        m.box(4, 0, 8, 4, 4, 3, 'l').box(4, 0, 6, 8, 3, 1, 'w').box(4, 0, 11, 8, 8, 1, 'w').box(4, 0, 9, 8, 2, 1, 'I');
        m.box(4, 0, 1, 8, 5, 1, 'w').box(4, 0, 4, 2, 1, 6, '%');
        // 雷雲殿：屋頂破了洞，幾根柱子
        for (const [x, y] of [[5, 4], [14, 4], [5, 8], [14, 8]]) m.at(3, 0, x, y, 'w');
        // 大鑰匙房：四根柱子
        for (const [x, y] of [[4, 4], [15, 4], [4, 8], [15, 8]]) m.at(2, 0, x, y, 'w');
        // 蟠桃房：蟠桃寶箱被一圈沙堆圍住；兩池毒水淨化乾淨才會出現
        m.box(0, 0, 7, 4, 6, 1, 'A').box(0, 0, 7, 2, 1, 2, 'A').box(0, 0, 12, 2, 1, 2, 'A');
        m.box(0, 0, 2, 7, 5, 3, 'p').box(0, 0, 13, 7, 5, 3, 'p');
        // 魔王房：四個角落破了洞
        m.box(1, 0, 1, 2, 2, 2, ';').box(1, 0, 17, 2, 2, 2, ';').box(1, 0, 1, 9, 2, 2, ';').box(1, 0, 17, 9, 2, 2, ';');
        m.at(1, 0, 9, 11, 'h').at(1, 0, 10, 11, 'h');
        return m;
      },
      lamps: [{ need: [[3, 27], [16, 27], [3, 33], [16, 33]], set: [[9, 35, 'k'], [10, 35, 'k']], msg: '四盞天燈都亮了——往南的石板移開了！' }],
      posts: [{ need: [[44, 28], [55, 28], [50, 32]], set: [[49, 35, 'k'], [50, 35, 'k']], msg: '三根雷樁都充飽了電——往南的石板移開了！' },
        { need: [[84, 17], [95, 19]], set: [[89, 13, 'k'], [90, 13, 'k']], msg: '兩根雷樁都充飽了電——往北的雷門打開了！' }],
      switches: [{ x: 70, y: 38, set: [[74, 45, 'k']], msg: '喀啦一聲，角落的石閘門打開了！' }],
      ents: [
        // 入口
        R(1, 2, 7, 9, { type: 'sign', text: ['【天外雲宮】', '雲宮的地板有些地方破了，底下就是萬丈雲海——小心腳下！', '天兵的金盾擋得住正面的攻擊，繞到旁邊或背後再打。'] }),
        R(1, 2, 2, 9, { type: 'pot' }), R(1, 2, 17, 9, { type: 'pot' }), R(1, 2, 2, 3, { type: 'pot' }), R(1, 2, 17, 3, { type: 'pot' }),
        // 天燈房：四盞天燈全部點亮，往南的石板移開
        R(0, 2, 4, 6, { type: 'tsoldier' }), R(0, 2, 15, 7, { type: 'cloudbeast' }), R(0, 2, 10, 3, { type: 'cloudbeast' }),
        R(0, 2, 10, 6, { type: 'pot' }),
        R(0, 2, 17, 10, { type: 'sign', text: ['四個角落各有一盞天燈。', '往南的路被一塊石板封住了，全部點亮的話……'] }),
        // 雲海斷橋：跳過缺口，凍住天河走到小島（小鑰匙①）
        R(0, 3, 4, 3, { type: 'cloudbeast' }), R(0, 3, 15, 3, { type: 'mirrorboy' }), R(0, 3, 3, 9, { type: 'tsoldier' }),
        R(0, 3, 15, 9, { type: 'chest', id: 'c_cp_k1', item: 'key' }),
        R(0, 3, 13, 3, { type: 'sign', text: ['地板斷了兩大列，底下就是雲海。', '對面河中的小島上放著一個寶箱，可是天河又深又急，游不過去。'] }),
        // 雷樁房：三根雷樁全部充飽電，往南的石板移開
        R(2, 2, 6, 7, { type: 'tsoldier' }), R(2, 2, 14, 7, { type: 'mirrorboy' }), R(2, 2, 10, 3, { type: 'mirrorboy' }),
        R(2, 2, 2, 10, { type: 'sign', text: ['屋頂破了個大洞，雷一直打下來。', '站在雷樁旁邊，雷就會被雷樁吸過去。'] }),
        // 雲獸巢：清房後往東的柵門打開
        R(2, 3, 7, 6, { type: 'cloudbeast' }), R(2, 3, 13, 6, { type: 'cloudbeast' }), R(2, 3, 10, 4, { type: 'cloudbeast' }), R(2, 3, 4, 9, { type: 'tsoldier' }), R(2, 3, 16, 9, { type: 'tiangou' }),
        R(2, 3, 2, 3, { type: 'sign', text: ['往東的柵門，要等妖怪都打倒了才會打開。'] }),
        // 鏡台：照妖鏡照破假石頭，伸縮棍隔著缺口打開關 → 石閘門打開（小鑰匙②）
        R(3, 3, 16, 10, { type: 'chest', id: 'c_cp_k2', item: 'key' }),
        R(3, 3, 5, 8, { type: 'tsoldier' }), R(3, 3, 11, 9, { type: 'cloudbeast' }),
        R(3, 3, 2, 9, { type: 'sign', text: ['寶箱關在石閘門後面。', '缺口對面那堆石頭，影子怎麼在晃？'] }),
        // 中央大殿
        R(1, 1, 6, 9, { type: 'tsoldier' }), R(1, 1, 13, 9, { type: 'tsoldier' }), R(1, 1, 10, 7, { type: 'cloudbeast' }),
        R(1, 1, 8, 10, { type: 'sign', text: ['北邊的大門後面，就是幻天魔君的大殿。', '聽說牠會變換各種結界護身——火、冰、毒、暗……一路上拿到的法寶，全都派得上用場。'] }),
        // 東廂
        R(2, 1, 10, 8, { type: 'tsoldier' }), R(2, 1, 16, 9, { type: 'cloudbeast' }), R(2, 1, 3, 3, { type: 'pot' }), R(2, 1, 16, 3, { type: 'pot' }),
        // 西廂
        R(0, 1, 10, 6, { type: 'tsoldier' }), R(0, 1, 3, 9, { type: 'cloudbeast' }), R(0, 1, 3, 3, { type: 'pot' }), R(0, 1, 16, 3, { type: 'pot' }),
        // 天兵演武場：清房後往東的柵門打開
        R(3, 1, 8, 5, { type: 'tsoldier' }), R(3, 1, 12, 5, { type: 'tsoldier' }), R(3, 1, 10, 8, { type: 'tsoldier' }), R(3, 1, 16, 3, { type: 'tiangou' }), R(3, 1, 3, 9, { type: 'cloudbeast' }),
        R(3, 1, 2, 3, { type: 'sign', text: ['天兵們在這裡操練。', '往東的柵門，要等天兵都打倒了才會打開；往南是一座靈泉。'] }),
        // 天河靈泉：半路的第二座靈泉
        R(3, 2, 10, 6, { type: 'spring' }), R(3, 2, 7, 3, { type: 'pot' }), R(3, 2, 12, 3, { type: 'pot' }),
        // 仙鶴庭：選走的房間，清房後出現寶箱（銀子）
        R(4, 2, 4, 3, { type: 'tiangou' }), R(4, 2, 15, 3, { type: 'mirrorboy' }), R(4, 2, 4, 9, { type: 'mirrorboy' }), R(4, 2, 15, 9, { type: 'cloudbeast' }), R(4, 2, 10, 9, { type: 'tsoldier' }),
        R(4, 2, 16, 6, { type: 'chest', id: 'c_cp_gold', item: 'money', amount: 100, clear: true }),
        // 風雷閣：芭蕉扇吹開沙堆，插雷令旗充雷樁 → 往北的雷門打開
        R(4, 1, 10, 4, { type: 'mirrorboy' }), R(4, 1, 9, 9, { type: 'cloudbeast' }),
        R(4, 1, 10, 7, { type: 'sign', text: ['往北的雷門，要兩根雷樁都充飽電才會打開。', '這裡沒有打雷，雷樁又被厚厚的沙堆埋住了……'] }),
        // 八卦爐房：火葫蘆融掉冰塊，乾坤圈卡住刀輪閘
        R(4, 0, 15, 4, { type: 'tsoldier' }), R(4, 0, 7, 3, { type: 'cloudbeast' }),
        R(4, 0, 16, 10, { type: 'sign', text: ['往北的走道被一大塊冰堵住了。', '冰的那一頭，還有一整排刀輪閘在轉。'] }),
        // 雷雲殿：清房後往西的柵門打開
        R(3, 0, 8, 5, { type: 'tsoldier' }), R(3, 0, 12, 7, { type: 'tsoldier' }), R(3, 0, 10, 3, { type: 'tiangou' }), R(3, 0, 16, 9, { type: 'cloudbeast' }),
        // 大鑰匙房：清房後出現寶箱（大鑰匙）
        R(2, 0, 7, 5, { type: 'tsoldier' }), R(2, 0, 12, 8, { type: 'tsoldier' }), R(2, 0, 10, 3, { type: 'cloudbeast' }), R(2, 0, 16, 9, { type: 'tiangou' }),
        R(2, 0, 10, 6, { type: 'chest', id: 'c_cp_bk', item: 'bigkey', clear: true }),
        // 蟠桃房：兩池毒水全部淨化乾淨，沙堆圍住的寶箱出現（蟠桃）
        R(0, 0, 4, 4, { type: 'tsoldier' }), R(0, 0, 15, 4, { type: 'cloudbeast' }), R(0, 0, 10, 8, { type: 'cloudbeast' }),
        R(0, 0, 10, 3, { type: 'chest', id: 'c_cp_heart', item: 'peachbit', pure: true }),
        R(0, 0, 3, 2, { type: 'pot' }), R(0, 0, 16, 2, { type: 'pot' }),
        // 魔王房：幻天魔君；四個藍罐可以補法力
        R(1, 0, 10, 5, { type: 'boss', kind: 'demon', name: '幻天魔君' }),
        R(1, 0, 4, 2, { type: 'pot' }), R(1, 0, 15, 2, { type: 'pot' }), R(1, 0, 4, 10, { type: 'pot' }), R(1, 0, 15, 10, { type: 'pot' })
      ],
      exits: [{ x: 30, y: 34, w: 1, h: 1, to: 'skyway', tx: 19, ty: 8, dir: 0 }]
    }
  };
  // 回復點：每座迷宮的入口房（樓梯右上方）都有一座靈泉
  for (const d of Object.values(G.maps)) if (d.dungeon) d.ents.push(R(...(d.spring || [1, 2, 13, 9]), { type: 'spring' })); // spring：重做過的迷宮自己指定入口房的靈泉位置
  // 迷宮專屬道具：每座迷宮的地圖、羅盤放在不同的房間（[房間 x, 房間 y, 房間內 x, 房間內 y, 清房才出現]）
  //   地圖通常在入口附近或前段的房間；羅盤在要開鎖、清房或解機關才到得了的房間。寶箱 id 不變，舊存檔開過的照樣算開過
  const DUN_ITEMS = {
    cellar: { dmap: [1, 0, 15, 3], compass: [0, 1, 9, 9, true] },        // 地圖：竹筍迴廊東北角的竹筍堆裡；羅盤：弓手房（清房）
    palace: { dmap: [0, 2, 3, 9], compass: [2, 1, 1, 3, true] },         // 地圖：入口西邊的水母房；羅盤：東廂（清房）
    lavacave: { dmap: [0, 1, 1, 3], compass: [2, 0, 7, 9, true] },      // 地圖：西廂；羅盤：東北的火蝠房、熔岩溝這一側（清房）
    icepalace: { dmap: [2, 1, 8, 9, true], compass: [0, 1, 2, 6] },     // 地圖：東廂（清房）；羅盤：西廂（水道南邊）
    tomb: { dmap: [2, 2, 16, 7], compass: [3, 1, 3, 4] },                // 地圖：東南的殭屍房；羅盤：最東邊的骷髏房（水道西邊、進門那一側）
    sandcity: { dmap: [0, 1, 2, 7], compass: [3, 0, 16, 8] },            // 地圖：西廂；羅盤：東北角（踩板石閘門後面）
    tower: { dmap: [4, 1, 16, 10], compass: [0, 1, 4, 3, true] },        // 地圖：最東邊的石像兵房；羅盤：西廂（清房）
    bogcave: { dmap: [0, 2, 1, 3], compass: [3, 1, 1, 2] },             // 地圖：入口西邊；羅盤：東邊的毒沼房（進門那一側的角落）
    gearworks: { dmap: [0, 2, 15, 10, true], compass: [4, 1, 2, 4] },    // 地圖：入口西邊的木人房（清房）；羅盤：最東邊
    cloudpalace: { dmap: [2, 2, 16, 3], compass: [4, 1, 8, 7, true] }    // 地圖：入口東邊；羅盤：最東邊的照妖童子房（清房）
  };
  for (const [k, d] of Object.entries(G.maps)) if (d.dungeon) {
    const o = DUN_ITEMS[k] || { dmap: [1, 1, 17, 2], compass: [2, 1, 17, 10] };
    for (const [item, id] of [['dmap', 'dmap'], ['compass', 'cmp']]) { const [rx, ry, x, y, clear] = o[item]; d.ents.push(R(rx, ry, x, y, Object.assign({ type: 'chest', id: 'c_' + k + '_' + id, item }, clear ? { clear: true } : {}))); }
  }
})();
