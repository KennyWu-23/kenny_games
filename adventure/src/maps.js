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

  // ── 魚種（釣魚系統）──
  // spot：在哪種水域出現（地圖的 fishSpot）；w：出現權重；val：賣價（0 = 賣不掉）；size：長度範圍（公分）
  // pow：力氣（越大越難收線）；win：上鉤後可以拉竿的秒數；col：[身體色, 腹部／點綴色]；fin：鰭的顏色
  G.fish = {
    crucian: { name: '小鯽魚', spot: 'pond', w: 50, val: 8, size: [8, 16], pow: 0.8, win: 0.8, col: ['#9aa3ad', '#dfe4ea'], fin: '#7d8792' },
    goldfish: { name: '金魚', spot: 'pond', w: 25, val: 25, size: [6, 12], pow: 0.7, win: 0.6, col: ['#ff8a2a', '#ffd23a'], fin: '#ffb060' },
    koi: { name: '錦鯉', spot: 'pond', w: 9, val: 90, size: [30, 60], pow: 1.35, win: 0.55, col: ['#f4f4f4', '#e23a2c'], fin: '#f4f4f4', rare: true },
    sandal: { name: '破草鞋', spot: 'pond', w: 16, val: 0, size: [22, 26], pow: 0.3, win: 0.9, col: ['#c9a86a', '#8a6a3a'] },
    grass: { name: '草魚', spot: 'river', w: 45, val: 15, size: [30, 60], pow: 1.0, win: 0.75, col: ['#8aa05a', '#e0e0b0'], fin: '#6a8040' },
    catfish: { name: '大鯰魚', spot: 'river', w: 24, val: 45, size: [50, 110], pow: 1.55, win: 0.65, col: ['#5a5048', '#c8b8a0'], fin: '#463e38' },
    redscale: { name: '赤鱗鯉', spot: 'river', w: 7, val: 150, size: [40, 85], pow: 1.9, win: 0.5, col: ['#e0402c', '#ffd23a'], fin: '#ffd23a', rare: true },
    clam: { name: '河蚌', spot: 'river', w: 24, val: 30, size: [8, 15], pow: 0.4, win: 0.9, col: ['#6a7a9a', '#d8e0f0'] }
  };

  G.maps = {
    // ── 樞紐：雲來鎮 ──
    hub: {
      name: '雲來鎮', fishSpot: 'pond',
      build() {
        const m = M(40, 30, '.').frame('T');
        m.rect(1, 14, 39, 2, '_').rect(19, 6, 2, 24, '_');
        m.rect(15, 11, 10, 8, 'P').put(16, 12, 'Y').put(23, 12, 'Y').put(16, 17, 'Y').put(23, 17, 'Y');
        m.put(14, 13, 'L').put(25, 13, 'L').put(14, 16, 'L').put(25, 16, 'L');
        // 彈弓屋（左上）與民宅（右上）
        m.rect(4, 3, 7, 3, 'R').rect(4, 6, 7, 2, 'H').put(7, 7, 'D').rect(7, 8, 1, 6, '_');
        m.rect(28, 3, 7, 3, 'R').rect(28, 6, 7, 2, 'H').rect(27, 8, 9, 1, 'f');
        m.rect(28, 19, 6, 4, '~');
        // 南邊的崖壁與石獅
        m.rect(1, 25, 38, 2, '#').put(19, 25, '_').put(20, 25, '_').put(19, 26, 'X').put(20, 26, 'X');
        m.scatter('T', 26, 101).scatter('b', 30, 202).scatter('o', 6, 303);
        return m;
      },
      ents: [
        { type: 'npc', id: 'tudi', spr: 'elder', x: 21, y: 13 },
        { type: 'npc', id: 'villager', spr: 'villager', x: 11, y: 16 },
        { type: 'npc', id: 'fisher', spr: 'fisher', x: 27, y: 20 },
        { type: 'sign', x: 18, y: 16, text: ['【雲來鎮方位圖】', '東：迷霧竹林　　南：赤沙河', '西北：彈弓屋　　東南：釣魚池'] }
      ],
      exits: [
        { x: 39, y: 14, w: 1, h: 2, to: 'forest', tx: 1, ty: 13, dir: 3 },
        { x: 19, y: 29, w: 2, h: 1, to: 'river', tx: 19, ty: 1, dir: 0 },
        { x: 7, y: 7, w: 1, h: 1, to: 'shop', tx: 10, ty: 9, dir: 1 }
      ]
    },

    // ── 東：迷霧竹林 ──
    forest: {
      name: '迷霧竹林',
      build() {
        const m = M(44, 28, '.').frame('B');
        m.rect(0, 13, 30, 2, '_');
        m.scatter('G', 14, 11, 24, 3, 41, 11).scatter('B', 70, 404).scatter('b', 24, 505).scatter('o', 5, 606);
        m.rect(30, 18, 8, 4, 'b').rect(29, 22, 10, 1, '_').rect(29, 15, 2, 7, '_');
        return m;
      },
      hidden: [{ x: 34, y: 21, to: 'S' }],
      ents: [
        { type: 'sign', x: 5, y: 12, text: ['【迷霧竹林】', '遊魂出沒，請勿逗留。', '聽說茂密的草叢底下別有洞天。'] },
        { type: 'ghost', x: 26, y: 8 }, { type: 'ghost', x: 33, y: 10 }, { type: 'ghost', x: 37, y: 6 },
        { type: 'ghost', x: 26, y: 20 }, { type: 'ghost', x: 40, y: 16 }, { type: 'ghost', x: 14, y: 6 },
        { type: 'archer', x: 20, y: 21 }, { type: 'archer', x: 41, y: 23 }
      ],
      exits: [
        { x: 0, y: 13, w: 1, h: 2, to: 'hub', tx: 38, ty: 14, dir: 2 },
        { x: 34, y: 21, w: 1, h: 1, to: 'cellar', tx: 10, ty: 8, dir: 1, tile: 'S' }
      ]
    },

    // ── 竹林地窖 ──
    cellar: {
      name: '竹林地窖', indoor: true,
      build() { return M(20, 12, 'k').frame('w').rect(1, 1, 18, 1, 'w').put(10, 10, 'u').put(4, 5, 'w').put(15, 5, 'w').put(4, 8, 'w').put(15, 8, 'w'); },
      ents: [
        { type: 'chest', id: 'c_token', item: 'token', x: 10, y: 3 },
        { type: 'ghost', x: 5, y: 3 }, { type: 'ghost', x: 15, y: 4 },
        { type: 'pick', kind: 'coin', x: 3, y: 9 }, { type: 'pick', kind: 'coin', x: 16, y: 9 }, { type: 'pick', kind: 'coin', x: 3, y: 3 }, { type: 'pick', kind: 'orb', x: 16, y: 3 }
      ],
      exits: [{ x: 10, y: 10, w: 1, h: 1, to: 'forest', tx: 34, ty: 22, dir: 0 }]
    },

    // ── 彈弓屋 ──
    shop: {
      name: '彈弓屋', indoor: true,
      build() { return M(20, 12, 'F').frame('W').rect(1, 1, 18, 2, 'W').rect(3, 5, 5, 1, 'c').rect(12, 5, 5, 1, 'c').put(10, 10, '^'); },
      ents: [{ type: 'npc', id: 'owner', spr: 'owner', x: 16, y: 7 }],
      exits: [{ x: 10, y: 10, w: 1, h: 1, to: 'hub', tx: 7, ty: 8, dir: 0 }]
    },

    // ── 南：赤沙河 ──
    river: {
      name: '赤沙河', fishSpot: 'river',
      build() {
        const m = M(40, 30, '.').frame('T');
        m.rect(19, 0, 2, 29, '_').rect(1, 11, 38, 1, '_').rect(1, 17, 38, 1, '_');
        m.rect(1, 12, 38, 5, '~').rect(19, 12, 2, 5, '=');
        m.scatter('T', 30, 707).scatter('b', 30, 808).scatter('o', 8, 909);
        m.rect(21, 25, 3, 3, '_');
        return m;
      },
      ents: [
        { type: 'turret', x: 18, y: 13 }, { type: 'turret', x: 21, y: 15 }, { type: 'turret', x: 9, y: 12 }, { type: 'turret', x: 30, y: 16 },
        { type: 'archer', x: 10, y: 22 }, { type: 'archer', x: 31, y: 24 }, { type: 'archer', x: 30, y: 6 },
        { type: 'ghost', x: 26, y: 21 }, { type: 'ghost', x: 8, y: 26 },
        { type: 'chest', id: 'c_heart', item: 'heart', x: 22, y: 26 },
        { type: 'sign', x: 17, y: 27, text: ['【告示】', '前方道路施工中——', '後續的冒險敬請期待！'] }
      ],
      exits: [{ x: 19, y: 0, w: 2, h: 1, to: 'hub', tx: 19, ty: 28, dir: 1 }]
    }
  };
})();
