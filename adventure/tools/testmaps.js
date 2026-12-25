// 測試用迷宮（只在 play_t.html 載入）：兩層樓、洞、樓梯、急流、輸送帶、風、方向切換開關、跨房間機關組合
(function () {
  const RW = 20, RH = 12, R = (rx, ry, x, y, o) => Object.assign({ x: rx * RW + x, y: ry * RH + y }, o);
  G.maps.ztest = {
    name: '測試迷宮', indoor: true, dungeon: true, tier: 0, bossHp: 10,
    floors: [{ name: '上層', tag: '上', x: 0, y: 0, w: 2, h: 1 }, { name: '下層', tag: '下', x: 0, y: 1, w: 2, h: 1 }],
    stairs: [[36, 3, 36, 15]], flow: [1, 0],
    wind: { v: [-1, 0], rooms: ['1,0'], str: 70 },
    switches: [{ x: 3, y: 15, toggle: 'rev' }, { x: 15, y: 3, set: [] }, { x: 24, y: 15, set: [] }],
    mechs: [{ need: [['sw', 15, 3], ['sw', 24, 15]], set: [[22, 9, 'k'], [23, 9, 'k']], msg: '兩個開關都打開了！', wait: '開關 {n}/{N}' },
            { need: [['f', 'ztest_stage']], set: [8, 9, 10, 11, 12, 13, 14].map(x => [x, 21, 't']) }],
    build() {
      const m = M2(2, 2);
      for (const [rx, ry] of [[0, 0], [1, 0], [0, 1], [1, 1]]) m.room(rx, ry);
      m.door(0, 0, 'right').door(0, 1, 'right');
      m.box(0, 0, 5, 5, 2, 2, '0');                 // 洞
      m.at(1, 0, 16, 3, 'S').at(1, 1, 16, 3, 'u');  // 樓梯
      m.at(1, 0, 8, 7, 'w');                         // 風房的石柱
      m.box(1, 1, 3, 8, 12, 2, 'r');                 // 急流
      m.box(1, 1, 3, 5, 6, 1, '>');                  // 輸送帶
      m.at(0, 1, 3, 3, 'j'); m.at(0, 0, 15, 3, 'j'); m.at(1, 1, 4, 3, 'j');
      m.at(1, 0, 2, 9, '!').at(1, 0, 3, 9, '!');
      m.box(0, 1, 8, 9, 7, 1, 'p');
      m.at(0, 0, 10, 10, 'u');
      return m;
    },
    ents: [R(1, 0, 10, 5, { type: 'chest', id: 'c_zt_m', item: 'key', mech: 0 })],
    exits: [{ x: 10, y: 10, w: 1, h: 1, to: 'hub', tx: 20, ty: 20, dir: 0 }, { x: 37, y: 22, w: 1, h: 1, to: 'ztest', tx: 30, ty: 18, dir: 0 }]
  };
  // maps.js 裡的 Dungeon() 不是公開的：這裡照抄一份最小版本
  function M2(cols, rows) {
    const w = cols * RW, h = rows * RH, g = Array.from({ length: h }, () => Array(w).fill('w'));
    const m = { g, w, h, put(x, y, c) { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c; return m; }, rect(x, y, ww, hh, c) { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) m.put(x + i, y + j, c); return m; } };
    m.room = (rx, ry) => m.rect(rx * RW + 1, ry * RH + 2, RW - 2, RH - 3, 'k');
    m.at = (rx, ry, x, y, c) => m.put(rx * RW + x, ry * RH + y, c);
    m.box = (rx, ry, x, y, ww, hh, c) => m.rect(rx * RW + x, ry * RH + y, ww, hh, c);
    m.door = (rx, ry, side) => { const X = rx * RW, Y = ry * RH; if (side === 'right') for (const y of [6, 7]) m.put(X + 19, Y + y, 'k').put(X + 20, Y + y, 'k'); return m; };
    return m;
  }
})();
