// 地形小圖（在 play_t.html 裡跑，terrain_docs.sh 用）：每種地形在地圖上找一個地方，從遊戲畫面裁一塊 3×3 格的圖（不畫主角和妖怪）
//   有「解開後」樣子的（例如水 → 冰面），把那一團格子換成解開後的代號再畫一張。印成 JSON 給 terrain_docs.js
(() => { try {
  const RW = 20, RH = 12, T = G.T, K = G.K, AT = G.AT, R = G.R;
  // [代號, 解開後的代號（沒有就空）, 指定地圖（沒有就自己找）]
  const LIST = [
    ['n'], ['N'], ['q', 'h'], ['!'], ['m'], ['?', '/'], ['Z', '', 'tomb'],
    ['v'], ['z'], ['I'], ['('], ['M'], ['Q'], ['A'], ['%'], ['a'], ['1', '2'], ['b'],
    ['~', 'i'], ['l', '6', 'lavacave'], ['&'], [';'], ['0'], [':'], ['5'], ['y'], ['O'], ['r'], ['<'], ['7'], ['p', 't'],
    ['j', 'J'], ['e', 'g'], ['U', 'V'], ['[', ']'], ['8', '9'], ['*', '-'], ['4'], ['@'], ['`'], ['u', '', 'tower'], ['S'], ['X', '_', 'hub']
  ];
  const DUNS = ['cellar', 'palace', 'lavacave', 'icepalace', 'tomb', 'sandcity', 'tower', 'bogcave', 'gearworks', 'cloudpalace'];
  const ORDER = DUNS.concat(Object.keys(G.maps).filter(k => !DUNS.includes(k) && !/^z/.test(k)));
  // 找一個地方：周圍 3×3 裡同一種格子 4 格左右最好（看得出長相，也看得到旁邊的地面）
  function find(c, only) {
    let best = null, bs = -99;
    for (const m of only ? [only] : ORDER) {
      const b = G.maps[m].base, H = b.length, W = b[0].length;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (b[y][x] !== c) continue;
        let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (b[y + j][x + i] === c) n++;
        const s = -Math.abs(n - 4); if (s > bs) { bs = s; best = [m, x, y]; }
      }
      if (best && bs === 0) break;
    }
    return best;
  }
  const keep = {};
  // 畫面裡有隨機的閃光、水花：每張圖畫之前把亂數重設成固定的序列，同樣的地形每次裁出來都一樣（docs/img 的檔名才不會每次都換）
  const rand0 = Math.random; let seed = 1;
  const seeded = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  function shot(m, x, y) {
    seed = 1 + x * 131 + y * 7; Math.random = seeded;
    const sc = Object.assign({}, G.st, { ents: [], room: null, eclipse: 0, rain: 0, cam: { x: x * T + 8 - G.W / 2, y: y * T + 8 - G.H / 2 } });
    G.world.draw(sc, { noPlayer: true, noFx: true }); // noFx：不畫飄在畫面上的粒子（灰塵、火星、氣泡……位置是亂數）
    const camX = Math.round(sc.cam.x * K), camY = Math.round(sc.cam.y * K);
    const c = G.mk(AT * 3 * R, AT * 3 * R), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(G.world.buf, ((x - 1) * AT - camX) * R, ((y - 1) * AT - camY) * R, AT * 3 * R, AT * 3 * R, 0, 0, AT * 3 * R, AT * 3 * R);
    Math.random = rand0;
    return c.toDataURL('image/png');
  }
  const res = [];
  for (const [c, after, only] of LIST) {
    const f = find(c, only); if (!f) { res.push({ c, miss: true }); continue; }
    const [m, x, y] = f, d = G.maps[m];
    if (!keep[m]) keep[m] = { fog: d.fog, dark: d.dark, darkRooms: d.darkRooms };
    d.fog = null; d.dark = 0; d.darkRooms = null;
    G.dev.loadMap(m, x, y, 0); G.st.t = 0.4;
    // 出現在哪些地圖（依迷宮順序，再接野外）
    const where = ORDER.filter(k => G.maps[k].base.some(row => row.includes(c))).map(k => ({ n: G.maps[k].name, dun: !!G.maps[k].dungeon }));
    const r = { c, m, x, y, where, img: [shot(m, x, y)] };
    if (after) {
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (G.st.grid[y + j][x + i] === c) G.st.grid[y + j][x + i] = after;
      r.img.push(shot(m, x, y));
    }
    res.push(r);
  }
  for (const m in keep) Object.assign(G.maps[m], keep[m]);
  out('JSON' + JSON.stringify(res) + 'END');
} catch (err) { out('ERR ' + err.message + ' ' + (err.stack || '').split('\n')[1]); } })();
