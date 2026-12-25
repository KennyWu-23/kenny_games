// 妖怪的精緻像素圖（2 倍密度）：和主角、NPC 同一套畫法（佔位字元畫形狀 → tone() 上明暗 → 描邊）。
// 每張圖在畫面上的大小（美術單位）和舊圖一樣，所以 world.js 的錨點不用改；這裡直接覆蓋 G.spr 裡的舊圖。
(function () {
  const { blank, get, set, ell, tri, spans, line, path, stamp, tone, mats, render } = G.hdkit;
  const BASE = { ink: ['#1e1020', 1], wht: ['#ffffff', 1] };
  // 畫一張 w×h（像素）的圖：draw(g, M) 在格子上作畫，M 是各材質的色階（字元）
  function sprite(w, h, pal, draw) { const { pal: P, M } = mats(Object.assign({}, BASE, pal)); const g = blank(w, h); draw(g, M); return render(g, P); }
  const pair = (g, cx, dx, cy, rx, ry, c) => { ell(g, cx - dx, cy, rx, ry, c); ell(g, cx + dx, cy, rx, ry, c); };
  const clear = (g, test) => { for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) if (test(x, y)) g[y][x] = '.'; };
  const S = G.spr;

  // ═════ 迷霧竹林 ═════

  // 鬼魂：圓頂白布鬼，大眼睛、腮紅，下襬波浪會飄；兩格（下襬和一隻手輪流擺）
  S.ghost = [0, 1].map(f => sprite(48, 52, { body: ['#d8dcf8', 5, 0.3], blush: ['#f4a0c8', 1], mouth: ['#6a3a7a', 1] }, (g, M) => {
    ell(g, 24, 19, 15, 15, 'b'); spans(g, 19, 43, y => [9 + (y - 19) * 0.04, 38 - (y - 19) * 0.04], 'b');
    for (let i = 0; i < 4; i++) ell(g, 11 + i * 8.7 + (f ? 1.8 : 0), 44, 4.4, 4, 'b');
    ell(g, 7, 30, 3, 4.2, 'b'); ell(g, 41, f ? 26 : 30, 3, 4.2, 'b');
    tone(g, 'b', M.body, 3, { shine: (x, y) => Math.hypot(x - 17, y - 11) < 4.5 });
    for (const x of [18, 30]) { ell(g, x, 21, 2.8, 3.8, M.ink[0]); set(g, x - 1, 19, M.wht[0]); set(g, x, 19, M.wht[0]); set(g, x + 1, 23, M.wht[0]); }
    ell(g, 24, 28, 1.6, 1.4, M.mouth[0]); ell(g, 12.5, 26.5, 2.2, 1.1, M.blush[0]); ell(g, 35.5, 26.5, 2.2, 1.1, M.blush[0]);
  }));

  // 霧鬼：破爛的灰青色兜帽長袍，帽裡一片漆黑只露兩點青光（眼睛位置和 world.js 畫的眼光對齊）
  S.mistghost = [0, 1].map(f => sprite(48, 60, { robe: ['#a6c4bc', 5, 0.36], void: ['#0e1820', 3, 0.2], glow: ['#b8fff4', 2, 0.3], claw: ['#5a6a70', 1] }, (g, M) => {
    path(g, [[13, 30], [7, 40], [5 + f, 47]], 3.4, 2.2, 'r'); path(g, [[35, 30], [41, 40], [43 - f, 47]], 3.4, 2.2, 'r');
    spans(g, 22, 58, y => [24 - 8.5 - (y - 22) * 0.26, 23 + 8.5 + (y - 22) * 0.26], 'r');
    ell(g, 24, 17, 12.5, 12.5, 'r'); tri(g, [24, 0], [15, 9], [33, 9], 'r');
    clear(g, (x, y) => y > 51 + ((Math.floor((x + f * 3) / 3)) % 2 ? 6 : 1) + (x % 3 === 1 ? 1 : 0) && y > 40);
    tone(g, 'r', M.robe, 3, { strand: (x, y) => y > 26 && (x + Math.floor(y / 9)) % 6 === 0 });
    ell(g, 24, 19.5, 7.6, 8.2, M.void[1]); ell(g, 24, 20.5, 5.6, 6.4, M.void[0]);
    for (const x of [18, 28]) { spans(g, 18, 19, () => [x, x + 1], M.glow[1]); set(g, x - 1, 18, M.glow[0]); set(g, x + 2, 19, M.glow[0]); }
    for (const [x, y] of [[4 + f, 48], [6 + f, 49], [44 - f, 48], [42 - f, 49]]) set(g, x, y, M.claw[0]);
  }));

  // 砲台（地洞蛇妖）：紫色的蛇妖從地洞探出來，金角、黃眼、獠牙、淺色腹甲；縮回去時只剩洞裡兩點眼光
  function turret(up, wet) {
    return sprite(48, 52, { skin: ['#8a5ad0', 5, 0.42], belly: ['#c8b0f0', 3, 0.26], horn: ['#f0c848', 3, 0.32], eye: ['#ffe24a', 1], dirt: ['#8a6a44', 4, 0.32], hole: ['#1a1018', 2, 0.2], water: ['#7ac8e8', 3, 0.3], deep: ['#1a3a5a', 2, 0.2], fang: ['#fffaf0', 1] }, (g, M) => {
      const rim = wet ? 'water' : 'dirt';
      ell(g, 24, 45, 20, 6, 'o'); tone(g, 'o', M[rim], 2); ell(g, 24, 45.5, 15, 3.8, M[wet ? 'deep' : 'hole'][0]);
      if (wet) for (const r of [17.5]) for (let a = 0; a < 6.28; a += 0.05) set(g, 24 + Math.cos(a) * r * 1.1, 45 + Math.sin(a) * 5, M.water[2]);
      if (!up) { for (const x of [19, 28]) { set(g, x, 45, M.eye[0]); set(g, x + 1, 45, M.eye[0]); } return; }
      spans(g, 22, 45, y => [15 + Math.sin(y / 4) * 0.6, 32 + Math.sin(y / 4) * 0.6], 's'); tone(g, 's', M.skin, 3);
      for (let y = 26; y <= 44; y += 3) spans(g, y, y + 1, () => [19, 28], M.belly[y % 2 ? 1 : 2]);
      ell(g, 24, 16, 13, 11, 'h'); tone(g, 'h', M.skin, 3, { shine: (x, y) => Math.hypot(x - 18, y - 9) < 3.5 });
      path(g, [[15, 8], [11, 3], [10, 0]], 2, 0.8, 'k'); path(g, [[32, 8], [36, 3], [37, 0]], 2, 0.8, 'k'); tone(g, 'k', M.horn, 1);
      for (const x of [17, 29]) { ell(g, x + 0.5, 14, 3, 2.4, M.eye[0]); line(g, x, 13, x, 15, M.ink[0]); line(g, x + 1, 13, x + 1, 15, M.ink[0]); }
      line(g, 13, 10, 20, 12, M.skin[0], 1); line(g, 34, 10, 27, 12, M.skin[0], 1);
      spans(g, 20, 22, y => [17 + (y - 20), 30 - (y - 20)], M.hole[0]); for (const x of [18, 28]) { set(g, x, 21, M.fang[0]); set(g, x + 1, 21, M.fang[0]); set(g, x + (x < 24 ? 1 : 0), 22, M.fang[0]); }
      // 地洞前緣蓋在蛇身前面
      for (let x = 0; x < 48; x++) for (let y = 45; y < 52; y++) { const d = ((x + 0.5 - 24) / 20) ** 2 + ((y + 0.5 - 45) / 6) ** 2; if (d <= 1 && ((x + 0.5 - 24) / 15) ** 2 + ((y + 0.5 - 45.5) / 3.8) ** 2 > 1) set(g, x, y, M[rim][y > 47 ? 1 : 2]); }
    });
  }
  S.turret = [turret(true, false), turret(false, false)]; S.turretW = [turret(true, true), turret(false, true)];

  // 弓箭手（紅鬼）：紅皮膚、兩支角、黑亂髮、獠牙，藍短衣金腰帶，背箭筒、往前舉弓；畫面向左，向右的用翻的
  const archerL = sprite(48, 52, { skin: ['#d0483a', 5, 0.4], hair: ['#2a1c24', 4, 0.3], horn: ['#f0e0b0', 3, 0.26], tunic: ['#3e5ab0', 4, 0.36], belt: ['#e8b838', 2, 0.3], pants: ['#3a2a30', 3, 0.3], wood: ['#8a5a2a', 3, 0.32], str: ['#e8e8e0', 1], fletch: ['#f0f0f0', 1], eye: ['#ffe24a', 1], tusk: ['#fffaf0', 1] }, (g, M) => {
    path(g, [[34, 24], [38, 40]], 3, 3, 'q'); tone(g, 'q', M.wood, 1); for (const [x, y] of [[32, 20], [35, 19], [38, 21]]) { line(g, x, y, x + 1, y + 5, M.fletch[0]); set(g, x, y, M.belt[1]); }
    for (const x0 of [18, 27]) spans(g, 42, 49, () => [x0, x0 + 4], 'p'); tone(g, 'p', M.pants, 2); ell(g, 19.5, 50, 4, 2, M.pants[0]); ell(g, 28.5, 50, 4, 2, M.pants[0]);
    ell(g, 24, 37, 11, 8.5, 't'); tone(g, 't', M.tunic, 2); spans(g, 40, 41, () => [14, 34], M.belt[1]); set(g, 24, 40, M.belt[0]);
    ell(g, 36, 35, 3, 4.5, 'a'); tone(g, 'a', M.skin, 2);
    ell(g, 25, 10, 13, 7, 'm'); for (const t of [[[14, 10], [10, 3], [19, 7]], [[22, 6], [24, -1], [28, 6]], [[30, 7], [37, 1], [36, 11]], [[36, 12], [42, 14], [36, 18]]]) tri(g, ...t, 'm'); tone(g, 'm', M.hair, 2);
    ell(g, 23, 19, 12, 11, 'h'); tone(g, 'h', M.skin, 3, { shine: (x, y) => Math.hypot(x - 17, y - 13) < 3.5 });
    path(g, [[16, 9], [14, 4], [13, 1]], 1.8, 0.7, 'k'); path(g, [[27, 9], [28, 4], [30, 1]], 1.8, 0.7, 'k'); tone(g, 'k', M.horn, 1);
    for (const x of [14, 23]) { ell(g, x + 1, 18, 2.4, 2, M.eye[0]); set(g, x, 18, M.ink[0]); set(g, x, 19, M.ink[0]); } line(g, 11, 15, 17, 17, M.hair[0], 1); line(g, 27, 15, 21, 17, M.hair[0], 1);
    ell(g, 11, 22, 2, 1.6, M.skin[1]); line(g, 13, 26, 22, 26, M.ink[0]); set(g, 14, 25, M.tusk[0]); set(g, 14, 24, M.tusk[0]); set(g, 20, 25, M.tusk[0]); set(g, 20, 24, M.tusk[0]);
    path(g, [[8, 10], [3, 22], [3, 38], [8, 49]], 1.6, 1.6, 'w'); tone(g, 'w', M.wood, 1); line(g, 8, 11, 8, 48, M.str[0]);
    ell(g, 8, 30, 3, 2.6, 'a'); tone(g, 'a', M.skin, 2); ell(g, 12, 33, 3, 4, 'a'); tone(g, 'a', M.skin, 2);
  });
  S.archer = [archerL, G.flip(archerL)];

  // 竹筍精：一層層的筍殼（上綠下褐），小臉、小根腳；跳起來時筍殼張開、腳縮起來
  S.shoot = [0, 1].map(f => sprite(40, 44, { husk: ['#9ac048', 4, 0.4], husk2: ['#b8884a', 4, 0.36], root: ['#7a5a3a', 2, 0.3], blush: ['#f0a0a0', 1] }, (g, M) => {
    if (!f) { ell(g, 14, 39, 3, 2.2, M.root[1]); ell(g, 26, 39, 3, 2.2, M.root[1]); line(g, 12, 40, 11, 42, M.root[0]); line(g, 28, 40, 29, 42, M.root[0]); }
    if (f) { tri(g, [9, 22], [1, 14], [10, 28], 'l'); tri(g, [31, 22], [39, 14], [30, 28], 'l'); tone(g, 'l', M.husk, 2); }
    tri(g, [20, 1], [5, 37], [35, 37], 'a'); ell(g, 20, 34, 15, 4.5, 'a');
    tone(g, 'a', M.husk, 2); for (let y = 0; y < 44; y++) for (let x = 0; x < 40; x++) if (M.husk.includes(get(g, x, y)) && y > 18 + Math.sin(x / 3) * 2) set(g, x, y, M.husk2[M.husk.indexOf(get(g, x, y))] || M.husk2[1]);
    for (const [a, b] of [[[20, 9], [11, 30]], [[20, 9], [29, 30]], [[20, 20], [8, 37]], [[20, 20], [32, 37]]]) line(g, a[0], a[1], b[0], b[1], M.husk[0]);
    for (const x of [15, 24]) { spans(g, 25, 27, () => [x, x + 1], M.ink[0]); set(g, x, 25, M.wht[0]); }
    set(g, 13, 29, M.blush[0]); set(g, 14, 29, M.blush[0]); set(g, 26, 29, M.blush[0]); set(g, 27, 29, M.blush[0]);
    set(g, 19, 30, M.ink[0]); set(g, 20, 31, M.ink[0]); set(g, 21, 30, M.ink[0]);
  }));

  // 跳跳花：粉紅花瓣圍著黃色的臉，綠莖，兩片葉子當腳；跳起來時葉子往上張開
  S.hopper = [0, 1].map(f => sprite(44, 48, { petal: ['#f06aa0', 4, 0.36], face: ['#ffd84a', 4, 0.3], stem: ['#4a9a3a', 3, 0.36], leaf: ['#6ab848', 4, 0.4], mouth: ['#8a2a3a', 1], blush: ['#f07a7a', 1] }, (g, M) => {
    path(g, [[22, 26], [22, 40]], 1.6, 1.6, 's'); tone(g, 's', M.stem, 1);
    if (!f) { path(g, [[21, 40], [13, 42], [6, 45]], 3, 1, 'l'); path(g, [[23, 40], [31, 42], [38, 45]], 3, 1, 'l'); }
    else { path(g, [[21, 38], [13, 33], [6, 28]], 3, 1, 'l'); path(g, [[23, 38], [31, 33], [38, 28]], 3, 1, 'l'); }
    tone(g, 'l', M.leaf, 2); line(g, 21, 40, f ? 8 : 8, f ? 30 : 44, M.leaf[0]); line(g, 23, 40, 36, f ? 30 : 44, M.leaf[0]);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2 + (f ? 0.25 : 0); ell(g, 22 + Math.cos(a) * 9.5, 17 + Math.sin(a) * 9.5, 6.4, 6.4, 'p'); }
    tone(g, 'p', M.petal, 2, { strand: (x, y) => Math.hypot(x - 22, y - 17) < 9 && Math.hypot(x - 22, y - 17) > 8 });
    ell(g, 22, 17, 7.4, 7, 'c'); tone(g, 'c', M.face, 2);
    for (const x of [18, 25]) { spans(g, 15, 17, () => [x, x + 1], M.ink[0]); set(g, x, 15, M.wht[0]); }
    stamp(g, 20, 20, ['mmmm', '.mm.'], { m: M.mouth[0] }); set(g, 16, 19, M.blush[0]); set(g, 28, 19, M.blush[0]);
  }));

  // 地鼠：圓滾滾的褐色地鼠從土裡鑽出來，粉紅大鼻子、瞇瞇眼、大爪子；兩格（爪子一上一下）
  S.mole = [0, 1].map(f => sprite(44, 40, { fur: ['#8a6038', 5, 0.38], belly: ['#e8cca0', 3, 0.22], nose: ['#f07a8a', 3, 0.3], claw: ['#f0c0a8', 3, 0.3], dirt: ['#6a4a2a', 3, 0.3] }, (g, M) => {
    ell(g, 22, 24, 15.5, 14, 'f'); clear(g, (x, y) => y > 37); tone(g, 'f', M.fur, 3, { shine: (x, y) => Math.hypot(x - 15, y - 15) < 4 });
    ell(g, 22, 31, 9, 7.5, 'b', (x, y) => y <= 37); tone(g, 'b', M.belly, 2);
    for (const [x, y] of [[14, 11], [18, 9], [27, 10], [30, 12]]) ell(g, x, y, 2, 1.4, M.dirt[1]);
    for (const x of [15, 27]) line(g, x, 19, x + 3, 19, M.ink[0]); set(g, 15, 18, M.ink[0]); set(g, 30, 18, M.ink[0]);
    ell(g, 22, 23, 3.4, 2.6, 'n'); tone(g, 'n', M.nose, 2); set(g, 21, 22, M.wht[0]);
    for (const s of [-1, 1]) { line(g, 22 + s * 5, 24, 22 + s * 11, 22, M.fur[0]); line(g, 22 + s * 5, 25, 22 + s * 11, 26, M.fur[0]); }
    if (f) stamp(g, 20, 27, ['mmmm', 'mwwm'], { m: M.ink[0], w: M.nose[2] }); else line(g, 20, 27, 24, 27, M.ink[0]);
    for (const s of [-1, 1]) { const x = 22 + s * 15, y = f ? (s < 0 ? 24 : 29) : (s < 0 ? 29 : 24); ell(g, x, y, 4.6, 3.6, 'c'); }
    tone(g, 'c', M.claw, 2); for (const s of [-1, 1]) { const x = 22 + s * 15, y = f ? (s < 0 ? 24 : 29) : (s < 0 ? 29 : 24); for (const d of [-2, 0, 2]) line(g, x + s * 3, y + d, x + s * 5, y + d - 1, M.ink[0]); }
  }));
  S.moleHole = sprite(52, 20, { dirt: ['#8a6a44', 4, 0.32], hole: ['#1a1018', 2, 0.2] }, (g, M) => {
    ell(g, 26, 11, 25, 8.4, 'd'); tone(g, 'd', M.dirt, 2, { pat: (x, y) => (x * 7 + y * 3) % 11 === 0, patK: -1 }); ell(g, 26, 12, 17, 5, M.hole[0]); ell(g, 26, 13, 13, 3.4, M.hole[1]);
  });

  // 跳屍：清朝官帽（紅頂子）、額頭貼黃符、青白的臉和獠牙，深藍官袍配金補子，兩手直直往前伸；跳起來時袍子張開
  S.hopz = [0, 1].map(f => sprite(44, 60, { skin: ['#a8c8a0', 4, 0.3], hat: ['#22284a', 4, 0.3], knob: ['#d03030', 2, 0.3], robe: ['#2c3c64', 4, 0.34], gold: ['#e8c040', 3, 0.32], paper: ['#f0d860', 2, 0.2], ink2: ['#c02020', 1], boot: ['#1a1420', 2, 0.2], eye: ['#f4f0d8', 1], fang: ['#fffaf0', 1] }, (g, M) => {
    if (f) spans(g, 50, 56, () => [18, 25], M.boot[0]); else { spans(g, 52, 57, () => [15, 20], M.boot[0]); spans(g, 52, 57, () => [23, 28], M.boot[0]); }
    spans(g, 32, f ? 54 : 53, y => [22 - 10 - (y - 32) * (f ? 0.3 : 0.12), 21 + 10 + (y - 32) * (f ? 0.3 : 0.12)], 'r'); ell(g, 22, 34, 11.5, 5, 'r');
    tone(g, 'r', M.robe, 2); line(g, 22, 33, 22, f ? 54 : 53, M.robe[0]);
    spans(g, 37, 44, () => [17, 26], 'b'); tone(g, 'b', M.gold, 1); stamp(g, 19, 39, ['.##.', '####', '.##.'], { '#': M.robe[1] });
    for (const s of [-1, 1]) { spans(g, 33, 37, () => s < 0 ? [2, 11] : [32, 41], 'a'); } tone(g, 'a', M.robe, 2); for (const x of [1, 42]) ell(g, x, 35, 2.2, 2.2, 'h');
    ell(g, 22, 19, 11, 11, 'h'); tone(g, 'h', M.skin, 2);
    for (const x of [13, 28]) { spans(g, 19, 20, () => [x, x + 2], M.eye[0]); set(g, x + 1, 20, M.ink[0]); } line(g, 12, 17, 16, 18, M.robe[0]); line(g, 31, 17, 27, 18, M.robe[0]);
    for (const x of [17, 26]) { set(g, x, 26, M.fang[0]); set(g, x, 27, M.fang[0]); } line(g, 16, 25, 27, 25, M.ink[0]);
    ell(g, 22, 8.5, 12, 5.5, 't', (x, y) => y <= 10); spans(g, 10, 12, () => [9, 34], 't'); tone(g, 't', M.hat, 2); ell(g, 22, 2.6, 2.2, 2.2, M.knob[1]); set(g, 21, 2, M.knob[0]);
    spans(g, 12, 27, () => [19, 24], '@'); tone(g, '@', M.paper, 1); for (let y = 14; y <= 25; y += 2) line(g, 20 + (y % 4 ? 1 : 0), y, 23 - (y % 4 ? 0 : 1), y, M.ink2[0]); set(g, 21, 13, M.ink2[0]); set(g, 22, 13, M.ink2[0]);
  }));

  // 大黃蜂：黃黑條紋的毛茸茸身體、大眼睛、尾針、透明翅膀；畫面向左，兩格（翅膀上下拍）
  S.bee = [0, 1].map(f => sprite(36, 32, { body: ['#f6c030', 4, 0.36], black: ['#2a2024', 3, 0.26], wing: ['#e6f2ff', 3, 0.2], sting: ['#3a2a2a', 1] }, (g, M) => {
    if (f) { ell(g, 21, 7, 7, 4.4, 'w'); ell(g, 27, 9, 5, 3.4, 'w'); } else { ell(g, 23, 12, 8, 2.6, 'w'); ell(g, 28, 13, 6, 2.2, 'w'); }
    tone(g, 'w', M.wing, 2); line(g, 17, f ? 8 : 12, 26, f ? 6 : 12, M.wing[0]);
    tri(g, [30, 18], [30, 22], [35, 20], M.sting[0]);
    ell(g, 20, 20, 11.5, 8.5, 'b'); tone(g, 'b', M.body, 2, { shine: (x, y) => Math.hypot(x - 15, y - 15) < 3 });
    for (const x of [18, 24, 29]) for (let y = 0; y < 32; y++) for (let dx = 0; dx < 3; dx++) if (M.body.includes(get(g, x + dx, y))) set(g, x + dx, y, M.black[dx === 1 ? 1 : 0]);
    ell(g, 9, 19, 7, 7, 'h'); tone(g, 'h', M.black, 2); ell(g, 7, 18, 3, 3.4, M.wht[0]); ell(g, 6.5, 18.6, 1.8, 2.2, M.ink[0]); set(g, 6, 17, M.wht[0]);
    path(g, [[10, 13], [8, 8], [5, 6]], 0.7, 0.6, M.black[0]); path(g, [[12, 13], [13, 7], [11, 5]], 0.7, 0.6, M.black[0]);
    for (const x of [14, 19, 24]) line(g, x, 28, x - 1, 30, M.black[0]);
  }));

  // 子彈：箭（左右）、種子、蛇妖的紫色妖氣彈、飛葉
  const arrowL = sprite(36, 14, { wood: ['#8a5a2a', 2, 0.3], steel: ['#c8d0dc', 3, 0.3], fl: ['#f0f0f0', 2, 0.2], red: ['#d03a30', 1] }, (g, M) => {
    line(g, 7, 6, 30, 6, M.wood[1], 1); line(g, 7, 7, 30, 7, M.wood[0], 1); tri(g, [1, 6.5], [8, 2.5], [8, 10.5], '%'); tone(g, '%', M.steel, 1);
    for (const y of [2, 3, 4, 9, 10, 11]) line(g, 27 + (y < 6 ? 4 - y : y - 9), y, 34, y, y < 6 ? M.fl[1] : M.fl[0]); line(g, 30, 6, 35, 6, M.red[0]); line(g, 30, 7, 35, 7, M.red[0]);
  });
  S.arrow = [arrowL, G.flip(arrowL)];
  S.seed = sprite(16, 16, { seed: ['#7ac048', 4, 0.4] }, (g, M) => { ell(g, 8, 8, 5.5, 6, 's'); tone(g, 's', M.seed, 2, { shine: (x, y) => Math.hypot(x - 6, y - 5) < 1.6 }); line(g, 8, 4, 8, 12, M.seed[0]); });
  S.orb = sprite(28, 28, { orb: ['#3a7ae8', 5, 0.48], glow: ['#c8e4ff', 2, 0.2] }, (g, M) => {
    ell(g, 14, 14, 12.5, 12.5, M.orb[0]); ell(g, 14, 14, 10, 10, 'o'); tone(g, 'o', M.orb, 3, { shine: (x, y) => Math.hypot(x - 10, y - 9) < 4 }); ell(g, 10, 9, 2.4, 2, M.glow[1]); set(g, 9, 8, M.wht[0]);
  });
  S.leafdart = sprite(24, 16, { leaf: ['#6ac048', 4, 0.42] }, (g, M) => {
    path(g, [[2, 8], [8, 4.5], [16, 5], [22, 8]], 1, 1, 'l'); path(g, [[2, 8], [8, 11.5], [16, 11], [22, 8]], 1, 1, 'l'); spans(g, 5, 11, y => [4 + Math.abs(y - 8) * 1.2, 20 - Math.abs(y - 8) * 1.2], 'l');
    tone(g, 'l', M.leaf, 2); line(g, 2, 8, 21, 8, M.leaf[0]); for (const x of [7, 11, 15]) { line(g, x, 8, x + 2, 6, M.leaf[0]); line(g, x, 8, x + 2, 10, M.leaf[0]); }
  });

  // ═════ 赤沙河、河底水府 ═════

  // 河童：綠皮膚、頭頂白盤子、一圈深綠頭髮、黃色鳥嘴、背後的龜殼、奶油色肚子；兩格（走路、衝刺時第 2 格也蹲低）
  S.kappa = [0, 1].map(f => sprite(44, 50, { skin: ['#5aa84a', 5, 0.4], hair: ['#1e4a3a', 3, 0.3], dish: ['#e8eef0', 3, 0.2], beak: ['#f0b830', 3, 0.34], belly: ['#f0e4b0', 3, 0.22], shell: ['#8a6a3a', 4, 0.34], foot: ['#e8a030', 2, 0.3] }, (g, M) => {
    const b = f ? 1 : 0;
    ell(g, 22, 35 + b, 14, 10.5, 'k'); tone(g, 'k', M.shell, 2); // 龜殼從兩側露出來
    for (const [x, d] of [[16, f ? -3 : 0], [28, f ? 3 : 0]]) { ell(g, x + d, 45, 3.6, 3.4, 'l'); ell(g, x + d + (x < 22 ? -1 : 1), 48, 4.4, 1.6, '@'); }
    tone(g, 'l', M.skin, 2); tone(g, '@', M.foot, 1);
    ell(g, 22, 36 + b, 11, 9, 's'); for (const s of [-1, 1]) ell(g, 22 + s * 12, 35 + b - (f ? 2 : 0), 3.2, 4.4, 's');
    tone(g, 's', M.skin, 3);
    ell(g, 22, 37 + b, 6.6, 7, 'u'); tone(g, 'u', M.belly, 2); for (const y of [34, 38, 42]) line(g, 18, y + b, 26, y + b, M.belly[0]);
    for (const s of [-1, 1]) for (const d of [-1, 0, 1]) set(g, 22 + s * 12 + d * 1.4, 39 + b - (f ? 2 : 0), M.skin[0]);
    ell(g, 22, 16 + b, 13, 12, 'h'); tone(g, 'h', M.skin, 3, { shine: (x, y) => Math.hypot(x - 16, y - 10 - b) < 3 });
    ell(g, 22, 9 + b, 12.5, 5.5, 'r'); for (let x = 10; x <= 34; x += 3) tri(g, [x, 12 + b], [x + 3, 12 + b], [x + 1.5, 15.5 + b], 'r'); tone(g, 'r', M.hair, 2);
    ell(g, 22, 6.5 + b, 8, 3, 'd'); tone(g, 'd', M.dish, 2); ell(g, 22, 6.5 + b, 5, 1.6, M.dish[1]);
    for (const x of [16, 28]) { ell(g, x, 17 + b, 3, 3.6, M.ink[0]); set(g, x - 1, 15 + b, M.wht[0]); set(g, x, 15 + b, M.wht[0]); }
    ell(g, 22, 23 + b, 5.4, 3, '%'); tone(g, '%', M.beak, 2); line(g, 18, 23 + b, 26, 23 + b, M.beak[0]);
  }));

  // 螃蟹：橘紅的殼上有斑點，長在柄上的眼睛，一對大螯，三對細腳（兩格輪流踩）
  S.crab = [0, 1].map(f => sprite(52, 38, { shell: ['#e0603a', 5, 0.4], belly: ['#f6b088', 3, 0.26], spot: ['#c03a2a', 1], leg: ['#c84a30', 3, 0.32] }, (g, M) => {
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const up = (i + f + (s > 0 ? 1 : 0)) % 2 ? -2 : 0;
      path(g, [[26 + s * (9 + i * 3), 26], [26 + s * (15 + i * 3), 27 + up], [26 + s * (18 + i * 2.5), 35 + up]], 1.3, 0.8, 'l');
    }
    tone(g, 'l', M.leg, 1);
    for (const s of [-1, 1]) { path(g, [[26 + s * 11, 22], [26 + s * 16, 19]], 2.2, 2, 'c'); ell(g, 26 + s * 19.5, 15 - (f && s > 0 ? 1 : 0), 6, 5, 'c'); }
    tone(g, 'c', M.shell, 2);
    for (const s of [-1, 1]) { const x = 26 + s * 19.5, y = 11 - (f && s > 0 ? 1 : 0); tri(g, [x - s * 1, y + 1], [x + s * 5, y - 1], [x + s * 4, y + 4], '~'); clear(g, (xx, yy) => g[yy][xx] === '~'); line(g, x - s * 1, y + 1, x + s * 3, y + 3, M.shell[0]); }
    for (const s of [-1, 1]) { line(g, 26 + s * 5, 14, 26 + s * 6, 6, M.shell[1], 1); ell(g, 26 + s * 6, 5, 2.8, 2.8, M.wht[0]); ell(g, 26 + s * 6 + (s < 0 ? 0.5 : -0.5), 5.4, 1.4, 1.6, M.ink[0]); }
    ell(g, 26, 22, 15.5, 10, 's'); tone(g, 's', M.shell, 3, { shine: (x, y) => Math.hypot(x - 19, y - 16) < 3.5 });
    for (let y = 0; y < 38; y++) for (let x = 0; x < 52; x++) if (M.shell.includes(get(g, x, y)) && y >= 27 && Math.abs(x - 26) < 13) set(g, x, y, M.belly[y > 29 ? 0 : 1]);
    for (const [x, y] of [[20, 18], [31, 17], [25, 15], [17, 22], [34, 21]]) { set(g, x, y, M.spot[0]); set(g, x + 1, y, M.spot[0]); }
    stamp(g, 23, 25, ['m....m', '.mmmm.'], { m: M.ink[0] });
  }));

  // 水母：半透明的淡青色傘、粉紅的芯、荷葉邊，五條飄動的觸手；兩格（觸手左右擺）
  S.jelly = [0, 1].map(f => sprite(40, 48, { bell: ['#bce8f0', 4, 0.28], core: ['#f4a8c8', 3, 0.3], tent: ['#f0c8dc', 3, 0.3], tent2: ['#a8dce8', 2, 0.24] }, (g, M) => {
    for (let i = 0; i < 5; i++) {
      const x0 = 9 + i * 5.5, ph = (f ? 1 : -1) * (i % 2 ? 1 : -1);
      path(g, [[x0, 20], [x0 + ph * 2, 28], [x0 - ph * 2, 36], [x0 + ph * 1.5, 44]], 1.1, 0.6, i % 2 ? M.tent2[1] : M.tent[1]);
    }
    ell(g, 20, 15, 15.5, 13, 'b', (x, y) => y <= 19); for (let i = 0; i < 6; i++) ell(g, 7 + i * 5.2, 19.5, 2.8, 2.2, 'b');
    tone(g, 'b', M.bell, 3, { shine: (x, y) => Math.hypot(x - 13, y - 7) < 3.5 });
    ell(g, 20, 12, 6, 4.6, 'c'); tone(g, 'c', M.core, 2);
    for (const x of [16, 23]) { set(g, x, 16, M.ink[0]); set(g, x + 1, 16, M.ink[0]); }
    set(g, 19, 18, M.core[0]); set(g, 20, 18, M.core[0]);
  }));

  // 鯉魚精：紅金色的大鯉魚（側面、頭朝左），頭上兩根長鬚、背上一排小旗似的背鰭、扇子般的大尾巴，額頭一顆小寶珠；兩格（身體和尾巴一上一下擺）
  S.carp = [0, 1].map(f => sprite(60, 40, { scale: ['#e8582a', 5, 0.38], belly: ['#f8d488', 3, 0.26], fin: ['#f39a52', 3, 0.3], fin2: ['#fbd08a', 2, 0.2], whisk: ['#a8321a', 1], pearl: ['#e8f6ff', 2, 0.25], spot: ['#fff0c8', 1] }, (g, M) => {
    const b = f ? 2 : -2;
    tri(g, [42, 20], [58, 6 + b], [58, 34 + b], 't'); ell(g, 56, 20 + b, 3.5, 13, 't');               // 扇子尾
    tone(g, 't', M.fin, 2, { strand: (x, y) => (y + Math.round(x / 3)) % 4 === 0 });
    for (let i = 0; i < 4; i++) tri(g, [14 + i * 5, 12], [20 + i * 5, 12], [18 + i * 5, 3 + (i % 2) + (f ? 1 : 0)], 'd'); // 背上一排小旗似的背鰭
    tri(g, [18, 25], [26, 25], [21, 34 - b], 'd'); tone(g, 'd', M.fin2, 1);                          // 胸鰭
    ell(g, 25, 20, 19, 10, 'o'); ell(g, 42, 20 + b * 0.4, 6.5, 6.5, 'o');                            // 身體
    tone(g, 'o', M.scale, 3, { shine: (x, y) => Math.hypot(x - 18, y - 14) < 3.2, pat: (x, y) => x > 16 && x < 44 && y > 12 && y < 24 && ((x + (Math.floor(y / 4) % 2) * 3) % 6 === 0) && y % 4 === 1, patK: -1 });
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) if (M.scale.includes(get(g, x, y)) && y >= 24) set(g, x, y, M.belly[y > 27 ? 0 : 1]); // 肚子
    for (const [x, y] of [[26, 15], [33, 17], [22, 19]]) { set(g, x, y, M.spot[0]); set(g, x + 1, y, M.spot[0]); }
    ell(g, 12, 16, 2.8, 2.8, M.wht[0]); ell(g, 11.5, 16.4, 1.5, 1.7, M.ink[0]); set(g, 12, 15, M.wht[0]); // 眼睛
    line(g, 6, 22, 9, 22, M.ink[0]);                                                                  // 嘴
    path(g, [[7, 21], [3, 19], [1, 15 + (f ? 1 : 0)]], 0.8, 0.5, M.whisk[0]); path(g, [[8, 23], [3, 25], [1, 28 - (f ? 1 : 0)]], 0.8, 0.5, M.whisk[0]); // 兩根長鬚往前捲
    ell(g, 15, 9, 2.4, 2.4, 'q'); tone(g, 'q', M.pearl, 1);                                           // 額頭的小寶珠
  }));

  // ═════ 赤焰谷 ═════

  // 火蜥：橘紅色的蜥蜴，頭上一撮火焰冠、黃色豎瞳大眼、黃色斑點，捲起來的尾巴；兩格（腳一前一後）
  S.salamander = [0, 1].map(f => sprite(48, 44, { skin: ['#e0502a', 5, 0.42], belly: ['#f6b040', 3, 0.3], flame: ['#ffd040', 4, 0.42], eye: ['#ffe84a', 1], spot: ['#ffd060', 1], mouth: ['#5a1a10', 1] }, (g, M) => {
    path(g, [[30, 36], [40, 40], [45, 34], [43, 28]], 3, 1.2, 't'); tri(g, [42, 29], [46, 22], [45, 31], '^');
    for (const [x, y] of [[11, 33 + (f ? -2 : 0)], [37, 33 + (f ? 0 : -2)], [14, 40 + (f ? 0 : -1)], [34, 40 + (f ? -1 : 0)]]) ell(g, x, y, 4, 3.2, 't');
    ell(g, 24, 31, 11.5, 9, 't'); tone(g, 't', M.skin, 3);
    ell(g, 24, 33, 6.5, 6, 'u'); tone(g, 'u', M.belly, 2);
    for (const [x, y] of [[15, 28], [33, 27], [18, 35], [31, 36]]) { set(g, x, y, M.spot[0]); set(g, x + 1, y, M.spot[0]); }
    for (const [x, y] of [[11, 33 + (f ? -2 : 0)], [37, 33 + (f ? 0 : -2)], [14, 40 + (f ? 0 : -1)], [34, 40 + (f ? -1 : 0)]]) for (const d of [-2, 0, 2]) set(g, x + d, y + 3, M.skin[0]);
    tri(g, [24, 0], [17, 9], [31, 9], '*'); tri(g, [19, 2], [15, 9], [23, 9], '*'); tri(g, [29, 2], [25, 9], [33, 9], '*'); tone(g, '*', M.flame, 2); tone(g, '^', M.flame, 2);
    ell(g, 24, 15, 13, 10, 'h'); tone(g, 'h', M.skin, 3, { shine: (x, y) => Math.hypot(x - 18, y - 9) < 3 });
        for (const x of [16, 32]) { ell(g, x, 12, 3.4, 3.4, M.eye[0]); line(g, x, 10, x, 14, M.ink[0]); set(g, x - 1, 10, M.wht[0]); }
    path(g, [[14, 19], [19, 21.5], [24, 22], [29, 21.5], [34, 19]], 0.7, 0.7, M.mouth[0]); set(g, 20, 18, M.skin[0]); set(g, 28, 18, M.skin[0]);
  }));

  // 火蝠／冰蝠：圓圓的身體、尖耳、大眼、小尖牙，兩片有骨節的翅膀；兩格（翅膀上、下）
  function bat(pal) {
    return [0, 1].map(f => sprite(44, 32, pal, (g, M) => {
      for (const s of [-1, 1]) {
        const tip = f ? [22 + s * 21, 26] : [22 + s * 21, 3], mid = f ? [22 + s * 13, 22] : [22 + s * 14, 6];
        tri(g, [22 + s * 4, 13], tip, [22 + s * 5, 22], 'w'); tri(g, [22 + s * 4, 13], mid, tip, 'w');
        for (let k = 0; k < 3; k++) { const u = (k + 1) / 4, px = 22 + s * 5 + (tip[0] - 22 - s * 5) * u, py = 22 + (tip[1] - 22) * u; ell(g, px, py + 1, 2.2, 1.8, '~'); }
        clear(g, (x, y) => g[y][x] === '~');
      }
      tone(g, 'w', M.wing, 2, { pat: (x, y) => Math.abs(x - 22) > 6 && (Math.abs(x - 22) % 7 === 0), patK: -2 });
      tri(g, [16, 9], [17, 2], [21, 8], 'b'); tri(g, [28, 9], [27, 2], [23, 8], 'b');
      ell(g, 22, 16, 7, 7.5, 'b'); tone(g, 'b', M.body, 2, { shine: (x, y) => Math.hypot(x - 19, y - 12) < 2 });
      for (const x of [19, 25]) { ell(g, x, 15, 2, 2.2, M.eye[0]); set(g, x, 15, M.ink[0]); set(g, x, 16, M.ink[0]); }
      line(g, 20, 19, 24, 19, M.ink[0]); set(g, 20, 20, M.wht[0]); set(g, 24, 20, M.wht[0]);
    }));
  }
  S.firebat = bat({ body: ['#6a2a2a', 4, 0.34], wing: ['#e05a2a', 4, 0.4], eye: ['#ffe04a', 1] });

  // 炎靈：一團會笑的火，黃白色的芯、兩隻黑眼睛，火苗左右搖；兩格
  S.wisp = [0, 1].map(f => sprite(40, 52, { fire: ['#f06a1c', 5, 0.5], core: ['#fff0a0', 3, 0.3], mouth: ['#8a2a10', 1] }, (g, M) => {
    const s = f ? 1 : -1;
    tri(g, [8, 34], [3 - s, 18], [16, 28], 'o'); tri(g, [32, 34], [37 - s, 20], [24, 28], 'o');
    ell(g, 20, 35, 13, 13, 'o'); tri(g, [8, 32], [20 + s * 3, 0], [32, 32], 'o'); tri(g, [12, 26], [13 + s * 2, 8], [20, 24], 'o');
    tone(g, 'o', M.fire, 3, { shine: (x, y) => y < 24 });
    ell(g, 20, 37, 8.6, 9, 'c'); tri(g, [13, 34], [20 + s * 2, 16], [27, 34], 'c'); tone(g, 'c', M.core, 2);
    for (const x of [15, 24]) { ell(g, x, 36, 2, 2.8, M.ink[0]); set(g, x - 1, 35, M.wht[0]); }
    stamp(g, 18, 41, ['m..m', '.mm.'], { m: M.mouth[0] });
  }));

  // 熔岩怪：黑色岩石團，裂縫裡透出熔岩光，發光的眼睛；跳起來時張開嘴、裂縫更亮
  S.magma = [0, 1].map(f => sprite(48, 44, { rock: ['#4a3a3a', 5, 0.3], lava: [f ? '#ffb030' : '#f07a20', 3, 0.4], hot: ['#fff0a0', 1] }, (g, M) => {
    ell(g, 24, 26, 19, 16, 'r'); for (const [x, y, r] of [[10, 14, 5], [36, 12, 5.5], [24, 9, 6]]) ell(g, x, y, r, r * 0.8, 'r');
    clear(g, (x, y) => y > 41); tone(g, 'r', M.rock, 3, { pat: (x, y) => (x * 5 + y * 7) % 13 === 0, patK: -1 });
    for (const pts of [[[8, 22], [13, 26], [11, 33]], [[38, 20], [34, 27], [39, 33]], [[22, 10], [26, 15], [22, 19]], [[17, 37], [22, 34], [30, 38]]]) path(g, pts, f ? 1 : 0.7, 0.6, M.lava[1]);
    for (const x of [16, 29]) { spans(g, 21, 23, y => [x, x + 4 - (y - 21)], M.lava[2]); set(g, x + 1, 22, M.hot[0]); }
    line(g, 14, 20, 20, 21, M.rock[0]); line(g, 34, 20, 28, 21, M.rock[0]);
    if (f) { ell(g, 24, 30, 7, 4, M.lava[0]); ell(g, 24, 31, 5, 2.4, M.lava[2]); set(g, 23, 30, M.hot[0]); }
    else line(g, 18, 30, 30, 30, M.lava[0]);
  }));

  // ═════ 寒霜嶺 ═════

  // 雪球兵：兩顆雪球疊成的雪人，戴斗笠、圍紅圍巾、紅蘿蔔鼻子，樹枝手拿著雪球；畫面向左，向右的用翻的
  const snowmanL = sprite(48, 56, { snow: ['#f4f8ff', 4, 0.22], hat: ['#d8b468', 4, 0.36], scarf: ['#d0383a', 3, 0.34], carrot: ['#f08a2a', 2, 0.3], stick: ['#6a4a2a', 2, 0.3], coal: ['#2a2430', 1] }, (g, M) => {
    path(g, [[34, 34], [41, 29], [45, 24]], 1.1, 0.8, M.stick[1]); line(g, 41, 29, 44, 31, M.stick[1]);
    ell(g, 24, 42, 14, 12, '$'); tone(g, '$', M.snow, 2, { shine: (x, y) => Math.hypot(x - 17, y - 35) < 3 });
    ell(g, 23, 22, 10.5, 9.8, 's'); tone(g, 's', M.snow, 2, { shine: (x, y) => Math.hypot(x - 18, y - 17) < 2.5 });
    for (const y of [38, 44, 50]) ell(g, 22, y, 1.4, 1.4, M.coal[0]);
    spans(g, 30, 33, () => [13, 33], 'c'); path(g, [[29, 32], [33, 38], [31, 41]], 1.8, 1.2, 'c'); tone(g, 'c', M.scarf, 2); for (let x = 14; x <= 32; x += 3) set(g, x, 31, M.scarf[2]);
    path(g, [[14, 36], [7, 31], [4, 26]], 1.1, 0.8, M.stick[1]); line(g, 7, 31, 4, 33, M.stick[1]);
    ell(g, 4, 24, 3.6, 3.6, 'b'); tone(g, 'b', M.snow, 2);
    for (const x of [16, 24]) ell(g, x, 20, 1.6, 1.8, M.coal[0]); set(g, 15, 19, M.wht[0]); set(g, 23, 19, M.wht[0]);
    tri(g, [18, 21.5], [6, 24.5], [18, 27], 'n'); tone(g, 'n', M.carrot, 1);
    for (const x of [15, 18, 21, 24]) set(g, x, 28 - (x === 15 || x === 24 ? 1 : 0), M.coal[0]);
    tri(g, [23, 2], [8, 14], [38, 14], '&'); tone(g, '&', M.hat, 2, { pat: (x, y) => (x + y * 2) % 5 === 0, patK: -1 }); for (let x = 9; x <= 37; x++) set(g, x, 14, M.hat[0]);
  });
  S.snowman = [snowmanL, G.flip(snowmanL)];

  S.icebat = bat({ body: ['#2c3c6a', 4, 0.34], wing: ['#8ccaf0', 4, 0.38], eye: ['#e8f8ff', 1] });

  // 雪狼崽：白色毛茸茸的小狼，冰藍色眼睛、尖耳朵、黑鼻子，胸前一撮毛，尾巴翹起來；兩格（腳一前一後）
  S.snowwolf = [0, 1].map(f => sprite(48, 44, { fur: ['#eef2fa', 5, 0.3], mask: ['#8ea4c8', 4, 0.34], inner: ['#a8c8f0', 2, 0.3], eye: ['#4ab0f0', 2, 0.4], nose: ['#2a2430', 1] }, (g, M) => {
    path(g, [[33, 34], [41, 30], [43, 21], [40, 17]], 3.4, 2, 'f');
    for (const [x, y] of [[16, 40 + (f ? -1 : 0)], [32, 40 + (f ? 0 : -1)], [20, 41 + (f ? 0 : -1)], [28, 41 + (f ? -1 : 0)]]) ell(g, x, y, 3, 3, 'f');
    ell(g, 24, 33, 11.5, 8.5, 'f');
    tri(g, [13, 9], [11, -1], [20, 5], 'f'); tri(g, [35, 9], [37, -1], [28, 5], 'f');
    ell(g, 24, 16, 13, 10.5, 'f'); for (const s of [-1, 1]) tri(g, [24 + s * 11, 18], [24 + s * 15, 24], [24 + s * 8, 24], 'f');
    tone(g, 'f', M.fur, 3, { strand: (x, y) => (x * 2 + y) % 7 === 0 && y > 26 });
    const isFur = (x, y) => M.fur.includes(get(g, x, y));
    for (let y = 0; y < 44; y++) for (let x = 0; x < 48; x++) if (isFur(x, y) && ((y < 13 && !(Math.abs(x - 24) < 2.5 && y > 6)) || (y < 17 && Math.abs(x - 24) > 9) || (y > 24 && y < 31 && Math.abs(x - 24) > 7) || (x > 33 && y > 18))) set(g, x, y, M.mask[(x + y) % 5 === 0 ? 0 : y < 10 || x > 38 ? 2 : 1]);
    tri(g, [14, 6], [13, 1], [18, 5], M.inner[1]); tri(g, [34, 6], [35, 1], [30, 5], M.inner[1]);
    tri(g, [19, 26], [29, 26], [24, 34], 'c'); tone(g, 'c', M.fur, 3);
    for (const x of [17, 31]) { ell(g, x, 15, 2.6, 3, M.eye[1]); set(g, x, 15, M.ink[0]); set(g, x, 16, M.ink[0]); set(g, x - 1, 14, M.wht[0]); }
    ell(g, 24, 21.5, 5.6, 4.2, M.fur[4]); ell(g, 24, 23, 4, 2.6, M.fur[3]); ell(g, 24, 19.6, 2, 1.4, M.nose[0]); line(g, 24, 21, 24, 22, M.nose[0]); stamp(g, 22, 23, ['m...m', '.mmm.'], { m: M.nose[0] });
  }));

  // 冰晶怪：一叢藍色冰晶，中間最大那根有臉；跳起來時冰晶張開、嘴巴張大
  S.icecrystal = [0, 1].map(f => sprite(44, 48, { ice: ['#7ac4f0', 5, 0.42], deep: ['#3a7ac8', 2, 0.3], mouth: ['#1a3a6a', 1] }, (g, M) => {
    const sp = f ? 3 : 0;
    tri(g, [9 - sp, 46], [5 - sp * 2, 18], [17, 46], 'i'); tri(g, [35 + sp, 46], [39 + sp * 2, 20], [27, 46], 'i');
    tri(g, [12, 46], [12 - sp, 26], [20, 46], 'j'); tri(g, [32, 46], [32 + sp, 26], [24, 46], 'j');
    tone(g, 'i', M.ice, 2); tone(g, 'j', M.ice, 3);
    tri(g, [13, 46], [22, 1], [31, 46], 'c'); tone(g, 'c', M.ice, 3, { shine: (x, y) => x < 20 && x > 16 && y > 14 && y < 34 });
    line(g, 22, 4, 22, 45, M.ice[2]); for (const [x, y] of [[8, 25], [36, 27], [19, 10]]) set(g, x, y, M.wht[0]);
    for (const x of [18.5, 25.5]) { ell(g, x, 27, 2, 2.8, M.mouth[0]); set(g, x - 0.5, 25.6, M.wht[0]); }
    if (f) ell(g, 22, 34, 3, 2.6, M.mouth[0]); else stamp(g, 20, 32, ['m...m', '.mmm.'], { m: M.mouth[0] });
    for (let y = 40; y <= 47; y++) for (let x = 0; x < 44; x++) if (M.ice.includes(get(g, x, y))) set(g, x, y, M.deep[y > 44 ? 0 : 1]);
  }));

  // 子彈：火球（蛇妖、熔岩怪）、雪球（雪球兵）、冰碴（冰晶怪）
  S.fire = sprite(28, 28, { fire: ['#f06a1c', 5, 0.5], core: ['#fff4b0', 2, 0.3] }, (g, M) => {
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; tri(g, [14 + Math.cos(a) * 6, 14 + Math.sin(a) * 6], [14 + Math.cos(a + 0.35) * 12.5, 14 + Math.sin(a + 0.35) * 12.5], [14 + Math.cos(a + 0.7) * 6, 14 + Math.sin(a + 0.7) * 6], 'f'); }
    ell(g, 14, 14, 8.6, 8.6, 'f'); tone(g, 'f', M.fire, 3); ell(g, 14, 14, 5, 5, M.core[0]); ell(g, 13, 13, 2.6, 2.6, M.core[1]);
  });
  S.snowball = sprite(20, 20, { snow: ['#f2f6ff', 4, 0.26] }, (g, M) => { ell(g, 10, 10, 7.5, 7.5, 's'); tone(g, 's', M.snow, 2, { shine: (x, y) => Math.hypot(x - 7, y - 7) < 2.2, pat: (x, y) => (x * 3 + y * 5) % 9 === 0, patK: -1 }); });
  S.iceShard = sprite(28, 28, { ice: ['#8cd4ff', 5, 0.42], glow: ['#d8f4ff', 2, 0.2] }, (g, M) => {
    ell(g, 14, 14, 12, 12, M.ice[0]); ell(g, 14, 14, 10.5, 10.5, M.glow[0]);
    tri(g, [14, 2], [8, 14], [20, 14], 'i'); tri(g, [14, 26], [8, 14], [20, 14], 'i'); tri(g, [2, 14], [14, 9], [14, 19], 'i'); tri(g, [26, 14], [14, 9], [14, 19], 'i');
    tone(g, 'i', M.ice, 3, { shine: (x, y) => x < 14 && y < 14 }); line(g, 14, 4, 14, 24, M.glow[1]); set(g, 12, 10, M.wht[0]);
  });

  // ═════ 幽影沼澤 ═════

  // 毒蛙：圓滾滾的綠蛙，頭頂兩顆凸眼、背上紫色毒疣、淺黃肚子；三格：坐著、跳起來（後腿伸直）、鼓起喉囊（要吐毒液）
  S.frog = [0, 1, 2].map(f => sprite(40, 36, { skin: ['#5aa840', 5, 0.42], belly: ['#ece4a8', 3, 0.24], sac: ['#c8f060', 4, 0.36], wart: ['#9a4ac0', 3, 0.36], eye: ['#fff4c0', 1], blush: ['#f49ab0', 1] }, (g, M) => {
    const dy = f === 1 ? -5 : 0, sw = f === 2 ? 1.5 : 0;
    if (f === 1) { // 跳起來：後腿往下伸直
      path(g, [[9, 24], [6, 29], [5, 33]], 3.2, 1.6, 's'); path(g, [[31, 24], [34, 29], [35, 33]], 3.2, 1.6, 's');
      ell(g, 4, 33.5, 3.2, 1.6, 's'); ell(g, 36, 33.5, 3.2, 1.6, 's');
    } else { ell(g, 8, 29, 6, 4.4, 's'); ell(g, 32, 29, 6, 4.4, 's'); ell(g, 4.5, 33, 3.8, 1.7, 's'); ell(g, 35.5, 33, 3.8, 1.7, 's'); }
    ell(g, 20, 22 + dy, 15 + sw, 10, 's'); pair(g, 20, 8.5, 12 + dy, 5.4, 5, 's');
    tone(g, 's', M.skin, 3, { shine: (x, y) => Math.hypot(x - 13, y - 16 - dy) < 3 });
    // 前腳
    for (const x of [13, 27]) { ell(g, x, 31 + dy * 0.4, 2.6, 3, M.skin[2]); ell(g, x, 33.5 + (f === 1 ? -2 : 0), 3.2, 1.4, M.skin[1]); }
    // 肚子／喉囊
    if (f === 2) { ell(g, 20, 26, 11, 7.5, 'q'); tone(g, 'q', M.sac, 2, { shine: (x, y) => Math.hypot(x - 16, y - 23) < 2.6 }); }
    else { ell(g, 20, 27 + dy, 9, 5.5, 'y'); tone(g, 'y', M.belly, 2); }
    // 毒疣
    for (const [x, y, r] of [[8, 20, 1.8], [14, 15, 1.4], [26, 15, 1.4], [32, 20, 1.8], [5, 25, 1.4], [35, 25, 1.4], [20, 13, 1.3]]) { ell(g, x, y + dy, r, r, M.wart[1]); set(g, x - 0.5, y + dy - 0.5, M.wart[2]); }
    // 眼睛（頭頂兩顆凸眼）
    for (const x of [11.5, 28.5]) { ell(g, x, 12 + dy, 3.4, 3.4, M.eye[0]); ell(g, x + 0.5, 12.5 + dy, 2, 2.5, M.ink[0]); set(g, x - 0.5, 11 + dy, M.wht[0]); }
    // 嘴和腮紅
    for (let x = 14; x <= 26; x++) set(g, x, 19 + dy + (x === 14 || x === 26 ? -1 : 0) + (f === 2 ? 0 : 0), M.skin[0]);
    if (f !== 2) { ell(g, 9.5, 18 + dy, 1.8, 1, M.blush[0]); ell(g, 30.5, 18 + dy, 1.8, 1, M.blush[0]); }
  }));

  // 泥怪：一大坨會滴的爛泥，頭上冒泡、兩顆發黃光的眼睛；兩格（身體左右晃、泥滴和泡泡輪流）
  function mudBlob(w, h, f, big) {
    return sprite(w, h, { mud: ['#6e5c42', 5, 0.42], wet: ['#9a8a6a', 2, 0.3], eye: ['#ffd84a', 3, 0.34], mouth: ['#2a2018', 1] }, (g, M) => {
      const cx = w / 2, sc = big ? 1 : 0.58, sx = f ? 1 : -1, top = big ? 7 : 4, foot = h - 3;
      // 地上那攤泥
      ell(g, cx, foot, (big ? 21 : 12.5), (big ? 3 : 2.2), 'm');
      spans(g, top + 10 * sc, foot, y => { const k = (y - top - 10 * sc) / (foot - top - 10 * sc); return [cx - 14 * sc - k * 5 * sc + sx * (1 - k) * sc, cx + 14 * sc + k * 5 * sc + sx * (1 - k) * sc]; }, 'm');
      ell(g, cx + sx * sc, top + 11 * sc, 14 * sc, 11 * sc, 'm');
      // 兩隻垂下來的泥手
      ell(g, cx - 17 * sc, (big ? 28 : 15) + (f ? 1 : -1) * sc, 3.6 * sc + 0.5, 5 * sc, 'm'); ell(g, cx + 17 * sc, (big ? 28 : 15) - (f ? 1 : -1) * sc, 3.6 * sc + 0.5, 5 * sc, 'm');
      // 頭頂的泡泡
      ell(g, cx - 6 * sc + sx * sc, top + (f ? 1 : 0) * sc + 1, 3.4 * sc + 0.4, 3 * sc + 0.4, 'm'); if (big) ell(g, cx + 7 + sx, top + 2 + (f ? 0 : 1), 2.4, 2.2, 'm');
      tone(g, 'm', M.mud, 3, { shine: (x, y) => Math.hypot(x - cx + 6 * sc, y - top - 4 * sc) < 1.8 * sc + 0.4, pat: (x, y) => (x * 7 + y * 13) % 23 === 0 && y < foot - 2, patK: -1 });
      // 濕亮的反光點和泥滴
      for (const [x, y] of big ? [[cx - 10, 26], [cx + 9, 32], [cx - 4, 36]] : [[cx - 5, 15]]) set(g, x, y, M.wet[1]);
      if (big) for (const [x, y, d] of [[cx - 12, 22, 1], [cx + 11, 25, -1], [cx - 7, 31, 1]]) { set(g, x, y, M.wet[0]); set(g, x + d, y - 1, M.wet[0]); set(g, x + 2 * d, y - 1, M.wet[1]); }
      if (big) for (const [x, y] of (f ? [[cx - 11, 34], [cx + 12, 31]] : [[cx - 13, 32], [cx + 10, 35]])) { set(g, x, y, M.mud[1]); set(g, x, y + 1, M.mud[1]); set(g, x, y + 2, M.mud[0]); }
      // 眼睛（發黃光）和嘴
      const ey = top + 12 * sc, ex = 6 * sc;
      for (const d of [-1, 1]) { const x = cx + d * ex + sx * sc; if (big) { ell(g, x, ey, 2.6, 3, M.eye[0]); ell(g, x, ey, 1.8, 2.2, M.eye[1]); set(g, x - 1, ey - 1, M.eye[2]); set(g, x, ey - 1, M.eye[2]); } else { ell(g, x, ey, 1.6, 1.8, M.eye[1]); set(g, x - 1, ey - 1, M.eye[2]); } }
      if (big) { line(g, cx - 3 + sx, ey + 7, cx + 3 + sx, ey + 7, M.mouth[0]); set(g, cx - 4 + sx, ey + 6, M.mouth[0]); }
      else line(g, cx - 1.5 + sx * 0.5, ey + 4, cx + 1.5 + sx * 0.5, ey + 4, M.mouth[0]);
    });
  }
  S.mud = [0, 1].map(f => mudBlob(48, 44, f, true));
  S.mudlet = [0, 1].map(f => mudBlob(28, 24, f, false));

  // 毒菇：紫色大菌傘上有黃綠色斑點，米白色菌柄上是一張小臉；第二格菌傘鼓起來、斑點發亮（快噴孢子）
  S.shroom = [0, 1].map(f => sprite(40, 48, { cap: ['#9a58c8', 5, 0.42], spot: ['#d8f070', 3, 0.3], gill: ['#6a3a80', 2, 0.3], stem: ['#f2e0c4', 4, 0.3], blush: ['#f4a0b4', 1] }, (g, M) => {
    // 菌柄
    spans(g, 21, 44, y => { const b = 6.5 + Math.sin((y - 21) / 23 * Math.PI) * 1.2 + (y > 41 ? (y - 41) * 0.8 : 0); return [20 - b, 19 + b]; }, 't');
    tone(g, 't', M.stem, 2, { shine: (x, y) => x < 16 && y > 26 && y < 38 });
    ell(g, 20, 44.5, 9.5, 1.8, M.stem[1]);
    // 菌褶（傘底下）
    ell(g, 20, 21.5, f ? 16 : 14.5, 3.4, 'u'); tone(g, 'u', M.gill, 1);
    // 菌傘
    const rx = f ? 18.4 : 16.8, ry = f ? 14 : 12.5, cy = f ? 15 : 16;
    ell(g, 20, cy, rx, ry, 'c', (x, y) => y <= 21); tone(g, 'c', M.cap, 3, { shine: (x, y) => Math.hypot(x - 12, y - cy + 7) < 3.2 });
    for (const [x, y, r] of [[11, 11, 2.6], [21, 6, 2.2], [29, 11, 2.8], [18, 15, 2], [6, 18, 1.8], [34, 18, 1.8], [26, 18, 1.5]]) {
      const R = r * (f ? 1.25 : 1), yy = y + (cy - 16) * 0.6; ell(g, 20 + (x - 20) * (f ? 1.08 : 1), yy, R, R * 0.85, M.spot[f ? 2 : 1]); set(g, 20 + (x - 20) * (f ? 1.08 : 1) - 0.6, yy - 0.6, f ? M.wht[0] : M.spot[2]);
    }
    // 臉：鼓起來時眼睛緊閉
    if (!f) for (const x of [16, 23]) { spans(g, 29, 32, () => [x, x + 1], M.ink[0]); set(g, x, 29, M.wht[0]); }
    else for (const x of [15, 22]) { line(g, x, 29, x + 2, 30.5, M.ink[0]); line(g, x, 32, x + 2, 30.5, M.ink[0]); }
    ell(g, 13.5, 34, 1.8, 1, M.blush[0]); ell(g, 26.5, 34, 1.8, 1, M.blush[0]);
    if (f) ell(g, 20, 35, 1.6, 1.4, M.ink[0]); else { set(g, 19, 35, M.ink[0]); set(g, 20, 35, M.ink[0]); }
  }));

  // 毒液彈（毒蛙吐的）：外圈一層淡綠光，裡面是會反光的黃綠毒液，飄著兩顆小泡泡
  S.poisonShot = sprite(28, 28, { goo: ['#8ac040', 5, 0.46], glow: ['#d8ff9a', 2, 0.24] }, (g, M) => {
    ell(g, 14, 14, 12, 12, M.goo[0]); ell(g, 14, 14, 10, 10, 'o'); tone(g, 'o', M.goo, 3, { shine: (x, y) => Math.hypot(x - 10, y - 9) < 4 });
    ell(g, 10, 9.5, 2.4, 2, M.glow[1]); set(g, 9, 8, M.wht[0]); ell(g, 18, 17, 1.6, 1.6, M.glow[0]); set(g, 15, 20, M.glow[0]);
  });

  // 水蛭精：暗綠褐色、一節一節的軟蟲（側面、頭朝左），背上兩條黃綠色的線，頭前一圈紅色的吸盤口、兩顆小眼睛；兩格（身體一拱一伸）
  S.leech = [0, 1].map(f => sprite(60, 34, { body: ['#4a5a2a', 5, 0.4], stripe: ['#c8d860', 1], belly: ['#8a7a4a', 2, 0.24], mouth: ['#c84a4a', 2, 0.3] }, (g, M) => {
    const ys = [0, 1, 2, 3, 4, 5].map(i => 20 - Math.sin((i / 5) * Math.PI) * (f ? 6 : 2.5)), rs = [8, 8.8, 8.8, 8, 6.8, 5.2];
    for (let i = 5; i >= 0; i--) ell(g, 11 + i * 7.8, ys[i], rs[i], rs[i] - 0.6, 'b');
    tone(g, 'b', M.body, 3, { shine: (x, y) => Math.hypot(x - 14, y - ys[0] + 5) < 3, pat: (x, y) => [15, 23, 30, 38, 46].some(sx => Math.abs(x - sx) < 0.6) && y > 11, patK: -1 }); // 一節一節
    for (let x = 7; x < 50; x++) { const i = Math.min(5, Math.max(0, (x - 11) / 7.8)), yy = Math.round(ys[Math.floor(i)] - rs[Math.floor(i)] * 0.45); if (get(g, x, yy) !== '.' && x % 3 !== 0) set(g, x, yy, M.stripe[0]); } // 背上的黃綠線
    for (let y = 0; y < 34; y++) for (let x = 0; x < 60; x++) if (M.body.includes(get(g, x, y)) && get(g, x, y + 2) === '.' && get(g, x, y + 1) !== '.') set(g, x, y, M.belly[0]); // 肚子
    ell(g, 4.5, ys[0] + 1, 3.8, 4.4, M.mouth[1]); ell(g, 4.5, ys[0] + 1, 2, 2.4, M.mouth[0]); set(g, 3, ys[0] + 1, M.ink[0]); // 吸盤口
    for (const x of [10, 15]) { ell(g, x, ys[0] - 5, 1.8, 1.8, M.wht[0]); set(g, x, ys[0] - 5, M.ink[0]); set(g, x + 1, ys[0] - 5, M.ink[0]); }
  }));

  // ═════ 千機城 ═════
  // 提線木偶：戲台上的懸絲傀儡。白臉畫戲妝、頭戴小花冠、穿翠綠戲袍、兩條白水袖；正面朝前（像照鏡子）
  // 0 站著（手垂著）、1 走／被拉著跳（一隻手被絲線提起、一腳抬起）、2 踢人（兩手提高、一腳往旁邊踢出去）
  const MARI = { robe: ['#2f9a86', 5, 0.42], trim: ['#e86a9a', 3, 0.34], gold: ['#eab838', 3, 0.34], skin: ['#f6eee2', 3, 0.16], rouge: ['#e0405a', 2, 0.3], wood: ['#a8703c', 4, 0.38], sleeve: ['#f4f2ea', 3, 0.14] };
  S.marionette = [0, 1, 2].map(f => sprite(36, 54, MARI, (g, M) => {
    const H = [[[7, 35], [29, 35]], [[5, 17], [29, 35]], [[5, 16], [31, 16]]][f];
    const legs = f === 0 ? [[[14, 42], [14, 50]], [[22, 42], [22, 50]]] : f === 1 ? [[[14, 42], [12, 45], [14, 48]], [[22, 42], [22, 50]]] : [[[14, 42], [14, 50]], [[22, 42], [28, 45], [33, 46]]];
    for (const L of legs) path(g, L, 2.6, 2.2, 'l'); tone(g, 'l', M.wood, 2);
    for (const L of legs) { const [fx, fy] = L[L.length - 1]; ell(g, fx, fy + 1, 2.8, 1.8, M.ink[0]); set(g, fx - 1, fy + 1, M.rouge[0]); } // 布鞋
    const rw = y => 5 + (y - 22) * 0.38;
    spans(g, 22, 42, y => [18 - rw(y), 18 + rw(y)], 'r'); tone(g, 'r', M.robe, 3, { shine: (x, y) => x < 14 && y > 25 && y < 31, strand: (x, y) => (x * 3 + y) % 13 === 0 && y > 33 });
    spans(g, 39, 42, y => [18 - rw(y), 18 + rw(y)], M.trim[1]); for (let x = 9; x < 28; x += 3) set(g, x, 40, M.gold[0]); // 下襬的花邊
    spans(g, 31, 32, y => [18 - rw(y), 18 + rw(y)], M.gold[1]); set(g, 18, 31, M.trim[0]); set(g, 18, 32, M.trim[0]); // 腰帶
    line(g, 13, 22, 18, 29, M.trim[1], 2); line(g, 23, 22, 18, 29, M.trim[1], 2); // 交領
    for (const [i, [hx, hy]] of H.entries()) { // 手臂和白水袖（手被提起時袖子往下垂）
      const sx = i ? 24 : 12, s = i ? 1 : -1;
      path(g, [[sx, 25], [hx, hy]], 2.8, 2.4, 's');
      path(g, [[hx, hy], [hx + s * 1.5, hy + 5], [hx - s * 0.5, hy + (hy < 25 ? 11 : 9)]], 2.8, 1.8, 's');
    }
    tone(g, 's', M.sleeve, 2, { strand: (x, y) => (x + y) % 6 === 0 });
    for (const [hx, hy] of H) { ell(g, hx, hy, 1.8, 1.8, 'k'); } tone(g, 'k', M.skin, 1); // 手腕的球關節
    spans(g, 20, 22, () => [16.5, 19.5], M.wood[1]); // 木頭脖子
    ell(g, 18, 14, 7, 7.5, 'h'); tone(g, 'h', M.skin, 2, { shine: (x, y) => Math.hypot(x - 15, y - 10) < 2.2 });
    for (const y of [9, 10, 11, 12]) { set(g, 11 + (y > 10 ? 0 : 1), y, M.ink[0]); set(g, 25 - (y > 10 ? 0 : 1), y, M.ink[0]); } // 兩鬢的黑髮
    for (const s of [-1, 1]) { // 戲妝：眼睛四周一圈胭脂、往上挑的黑眉
      ell(g, 18 + s * 3.6, 14.6, 2.4, 2.3, M.rouge[1]); set(g, 18 + s * 3.6, 14, M.ink[0]); set(g, 18 + s * 3.6, 15, M.ink[0]); set(g, 18 + s * 3.6 - 1, 14, M.wht[0]);
      line(g, 18 + s * 1.6, 11, 18 + s * 6, 9.6, M.ink[0]);
    }
    set(g, 18, 9, M.rouge[0]); set(g, 18, 10, M.rouge[0]); // 眉心一點紅
    if (f === 2) ell(g, 18, 19, 1.4, 1.2, M.rouge[0]); else spans(g, 18.5, 19.5, () => [17, 19], M.rouge[0]); // 嘴
    spans(g, 6, 8, () => [11, 25], 'c'); tone(g, 'c', M.gold, 2); for (const x of [13, 18, 23]) set(g, x, 7, M.trim[0]); // 小花冠
    for (const [px, py, r] of [[11, 5, 2.4], [18, 3, 2.8], [25, 5, 2.4]]) ell(g, px, py, r, r, 'p');
    tone(g, 'p', M.trim, 2, { shine: (x, y) => [[10, 4], [17, 2], [24, 4]].some(([a, b]) => Math.hypot(x - a, y - b) < 1) });
  }));
  // 絲線被打斷：整個癱成一堆（頭歪在左邊、眼睛閉著、腿伸到右邊）
  S.marionetteSlump = sprite(48, 30, MARI, (g, M) => {
    path(g, [[30, 22], [39, 24], [44, 22]], 2.6, 2.2, 'l'); path(g, [[30, 25], [38, 28], [44, 28]], 2.6, 2.2, 'l'); tone(g, 'l', M.wood, 2);
    ell(g, 45, 22.5, 2.2, 1.6, M.ink[0]); ell(g, 45, 28.5, 2.2, 1.6, M.ink[0]);
    ell(g, 26, 22, 12, 6.5, 'r'); tone(g, 'r', M.robe, 3, { shine: (x, y) => y < 18 && x < 26 });
    for (let x = 16; x < 37; x++) if (get(g, x, 27) !== '.') set(g, x, 27, M.trim[1]);
    path(g, [[20, 21], [12, 26], [5, 27]], 3.4, 2.4, 's'); path(g, [[30, 18], [34, 13], [40, 12]], 3.4, 2.4, 's'); tone(g, 's', M.sleeve, 2);
    ell(g, 12, 15, 6.5, 6, 'h'); tone(g, 'h', M.skin, 2);
    for (const [ex, ey] of [[10, 15], [15, 13]]) { ell(g, ex, ey, 2, 1.6, M.rouge[1]); line(g, ex - 1, ey, ex + 1, ey, M.ink[0]); } // 閉著眼
    for (const [px, py, r] of [[5, 11, 2], [8, 7, 2.4], [13, 6, 2]]) ell(g, px, py, r, r, 'p'); tone(g, 'p', M.trim, 2);
  });

  // 木人：上了漆的木頭人偶，圓頭頂個小髻、畫上去的臉和腮紅，紅漆背心、圓球關節，背後插一支黃銅發條；
  // 畫面向右（向左時 world.js 會翻）；三格：走路兩格、上發條／衝刺時身子往前傾
  S.puppet = [0, 1, 2].map(f => sprite(32, 48, { wood: ['#cc9056', 5, 0.4], dark: ['#7a4a28', 3, 0.3], lac: ['#c0402e', 4, 0.38], gold: ['#eab838', 3, 0.34], paint: ['#2a1a14', 1], blush: ['#f07a6a', 1] }, (g, M) => {
    const ln = f === 2 ? 3 : 0, lf = f === 1 ? 1 : -1, wk = f === 2 ? 0 : lf;
    const sk = y => ln * Math.max(0, 36 - y) / 30; // 往前傾：越上面往右偏越多
    // 腿（木栓腳）：第一格兩腳一前一後跨開，第二格兩腳併攏、前腳抬起
    for (const [x0, up] of f === 1 ? [[12, 0], [16, 1.5]] : [[10, 0], [18.5, 0]]) { spans(g, 35, 43 - up, () => [x0, x0 + 3], 'l'); ell(g, x0 + 2.2, 44.5 - up, 3.4, 1.8, 'l'); }
    tone(g, 'l', M.dark, 1);
    // 發條（插在背後，兩片鑰匙耳）
    const kx = sk(22); line(g, 6 + kx, 22, 10 + kx, 22, M.gold[0], 2);
    for (const ky of [18.5, 26]) { ell(g, 4.5 + kx, ky, 2.4, 2.8, M.gold[1]); set(g, 4.5 + kx, ky, M.gold[0]); set(g, 3.5 + kx, ky - 1.5, M.gold[2]); }
    // 後面的手（擺動）
    const bh = f === 2 ? [13, 27] : [8 - lf * 2, 30];
    path(g, [[11 + sk(22), 22], [bh[0] + 0.5, bh[1] - 2]], 2.2, 2, 'a'); ell(g, bh[0], bh[1], 2.4, 2.4, 'a'); tone(g, 'a', M.wood, 2);
    // 身體：木頭身＋紅漆背心
    spans(g, 19, 35, y => [10 + sk(y), 23 + sk(y)], 'b'); tone(g, 'b', M.wood, 3);
    spans(g, 20, 31, y => [10 + sk(y), 23 + sk(y)], 'v'); tone(g, 'v', M.lac, 2); for (let y = 21; y <= 30; y += 3) set(g, 17 + sk(y), y, M.gold[1]);
    spans(g, 32, 33, y => [10 + sk(y), 23 + sk(y)], M.gold[1]);
    ell(g, 11 + sk(20), 20.5, 2.6, 2.4, M.dark[1]); ell(g, 22 + sk(20), 20.5, 2.6, 2.4, M.dark[2]); // 肩膀的球關節
    spans(g, 17, 18, () => [14 + sk(17), 19 + sk(17)], M.dark[1]); // 脖子
    // 頭和頭頂的小髻
    ell(g, 17 + ln, 10.5, 7.8, 7.6, 'h'); ell(g, 16.5 + ln, 2.6, 2.8, 2.2, 'h'); tone(g, 'h', M.wood, 3, { shine: (x, y) => Math.hypot(x - 13 - ln, y - 7) < 2.4, strand: (x, y) => (x + y * 2) % 11 === 0 && y > 5 });
    spans(g, 4.5, 4.5, () => [14.5 + ln, 18.5 + ln], M.lac[1]); // 髻上的紅繩
    // 畫上去的臉（朝右）
    for (const x of [18, 23]) { spans(g, 10, 12, () => [x + ln, x + ln + (f === 2 ? 1 : 0)], M.paint[0]); set(g, x + ln, 10, f === 2 ? M.paint[0] : M.wht[0]); }
    if (f === 2) { line(g, 17 + ln, 8, 20 + ln, 9, M.paint[0]); line(g, 25 + ln, 8, 22 + ln, 9, M.paint[0]); }
    ell(g, 24 + ln, 14, 1.6, 0.9, M.blush[0]); line(g, 20 + ln, 15, 22 + ln, 15, M.paint[0]);
    // 前面的手（走路時前後擺，衝刺時伸向前）
    if (f === 2) { path(g, [[23 + sk(22), 22], [28, 24]], 2.2, 2, 'a'); ell(g, 28.5, 24.5, 2.4, 2.4, 'a'); }
    else { path(g, [[22, 22], [23 + lf * 2.5, 28]], 2.2, 2, 'a'); ell(g, 23 + lf * 2.5, 30, 2.4, 2.4, 'a'); }
    tone(g, 'a', M.wood, 3); ell(g, 22 + sk(22), 22, 1.2, 1.2, M.dark[1]);
  }));

  // 機關弩的底座：鐵鑄的圓台，上面一圈金鉚釘，中間是金色的轉軸（弩就裝在上面）
  S.xbowBase = sprite(40, 28, { iron: ['#6a7482', 5, 0.42], plate: ['#8a94a2', 3, 0.3], gold: ['#eab838', 3, 0.34] }, (g, M) => {
    ell(g, 20, 17, 18.4, 8.6, 'i'); spans(g, 17, 22, () => [2, 37], 'i'); ell(g, 20, 22, 18.4, 4.4, 'i'); tone(g, 'i', M.iron, 2);
    for (let a = 0.3; a < 3.0; a += 0.55) { const x = 20 + Math.cos(a) * 17, y = 22.5 + Math.sin(a) * 3.6; set(g, x, y, M.iron[0]); set(g, x, y + 1, M.iron[0]); } // 底邊的齒紋
    ell(g, 20, 13.5, 14, 6.4, 'p'); tone(g, 'p', M.plate, 2, { shine: (x, y) => Math.hypot(x - 12, y - 10) < 2.6 });
    for (let a = 0; a < 6.28; a += 0.785) { const x = 20 + Math.cos(a) * 11.5, y = 13.5 + Math.sin(a) * 5; set(g, x, y, M.gold[1]); set(g, x - 0.6, y - 0.6, M.gold[2]); }
    ell(g, 20, 8, 5, 3.4, 'o'); tone(g, 'o', M.gold, 1); ell(g, 20, 7.5, 2, 1.4, M.iron[1]);
  });
  // 機關弩的弩臂：木弩身朝右（+x），前端鐵頭、彎弓、弓弦；第二格弓弦拉滿、搭上一支綠桿弩箭（瞄準中）
  S.xbowArm = [0, 1].map(f => sprite(36, 24, { wood: ['#a8703c', 4, 0.38], iron: ['#6a7482', 3, 0.36], gold: ['#eab838', 2, 0.3], bow: ['#5a3a24', 3, 0.3], str: ['#f0ece0', 1], shaft: ['#3e7a4a', 2, 0.3], tip: ['#d8dee8', 1] }, (g, M) => {
    const back = f ? 4 : 0;
    // 弓臂（往後彎）
    path(g, [[22 - back * 0.5, 2], [25, 6], [26.5, 12], [25, 18], [22 - back * 0.5, 22]], 1.4, 1.4, 'w'); tone(g, 'w', M.bow, 1);
    // 弩身
    spans(g, 10, 13, () => [6, 30], 'k'); spans(g, 9, 14, () => [2, 7], 'k'); tone(g, 'k', M.wood, 2);
    spans(g, 9, 14, () => [29, 33], 'n'); tone(g, 'n', M.iron, 1); set(g, 33, 11, M.iron[0]); set(g, 33, 12, M.iron[0]);
    for (const x of [8, 18]) spans(g, 10, 13, () => [x, x + 1], M.gold[0]);
    ell(g, 14, 12, 2.2, 2.2, M.gold[1]); set(g, 13, 11, M.wht[0]); // 轉軸
    spans(g, 14, 16, () => [10, 12], M.iron[0]); // 扳機
    // 弓弦和弩箭
    const sx = f ? 13 : 22;
    line(g, 22 - back * 0.5, 2, sx, 11, M.str[0]); line(g, 22 - back * 0.5, 21, sx, 12, M.str[0]);
    if (f) { line(g, 12, 11, 31, 11, M.shaft[1]); line(g, 12, 12, 31, 12, M.shaft[0]); tri(g, [35, 11.5], [31, 9], [31, 14], M.tip[0]); set(g, 11, 10, M.gold[1]); set(g, 11, 13, M.gold[1]); }
  }));

  // 滾輪：鐵鑄的尖刺球，中間一塊金色輪轂；兩格把尖刺錯開半格，看起來在滾
  S.roller = [0, 1].map(f => sprite(36, 36, { iron: ['#707a88', 5, 0.42], spike: ['#c4ccd8', 3, 0.34], gold: ['#eab838', 3, 0.34] }, (g, M) => {
    const a0 = f ? Math.PI / 8 : 0;
    for (let i = 0; i < 8; i++) { const a = a0 + i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), px = -s, py = c; tri(g, [18 + c * 16.2, 18 + s * 16.2], [18 + c * 10 + px * 3.4, 18 + s * 10 + py * 3.4], [18 + c * 10 - px * 3.4, 18 + s * 10 - py * 3.4], 'p'); }
    tone(g, 'p', M.spike, 1);
    ell(g, 18, 18, 11.6, 11.6, 'b'); tone(g, 'b', M.iron, 3, { shine: (x, y) => Math.hypot(x - 13, y - 12) < 3.4, pat: (x, y) => Math.abs(Math.hypot(x + 0.5 - 18, y + 0.5 - 18) - 8.6) < 0.5, patK: -1 });
    ell(g, 18, 18, 4.6, 4.6, 'o'); tone(g, 'o', M.gold, 1);
    const c = Math.cos(a0 + Math.PI / 4), s = Math.sin(a0 + Math.PI / 4); line(g, 18 - c * 3, 18 - s * 3, 18 + c * 3, 18 + s * 3, M.gold[0]);
    for (let i = 0; i < 4; i++) { const a = a0 + i * Math.PI / 2 + Math.PI / 4; set(g, 18 + Math.cos(a) * 8.6, 18 + Math.sin(a) * 8.6, M.gold[2]); }
  }));

  // 機關弩射出的弩箭：綠桿、銹紅尾羽、鐵箭頭，朝右（+x）
  S.gbolt = sprite(24, 10, { shaft: ['#3e7a4a', 2, 0.3], rust: ['#b85a30', 2, 0.3], tip: ['#c8d0dc', 2, 0.3] }, (g, M) => {
    line(g, 3, 4, 18, 4, M.shaft[1]); line(g, 3, 5, 18, 5, M.shaft[0]);
    for (const [y, d] of [[2, -1], [7, 1]]) { line(g, 1, y, 5, y, M.rust[1]); line(g, 2, y - d, 6, y - d, M.rust[0]); }
    tri(g, [22.6, 4.5], [17, 1.4], [17, 7.6], 't'); tone(g, 't', M.tip, 1);
  });

  // ═════ 雲海天路 ═════
  // 天狗：「天狗吞日」的天上黑狗。靛黑色的毛、背上幾點星光、額頭一彎金色月牙、尾巴捲成一朵雲；朝右畫
  // 0、1 跑、2 撲咬（身子拉長、張大嘴）、3 仰頭長嚎（坐著）
  S.tiangou = [0, 1, 2, 3].map(f => sprite(60, 40, { fur: ['#2c2858', 5, 0.42], belly: ['#6a6a9a', 2, 0.26], gold: ['#f0c848', 3, 0.34], mouth: ['#c83a4a', 2, 0.3] }, (g, M) => {
    const sit = f === 3, lng = f === 2;
    const hx = sit ? 46 : lng ? 51 : 48, hy = sit ? 9 : lng ? 17 : 15; // 頭的位置
    const legs = f === 0 ? [[[40, 27], [47, 36]], [[36, 28], [33, 37]], [[18, 27], [11, 35]], [[23, 28], [25, 37]]]
      : f === 1 ? [[[40, 27], [38, 37]], [[37, 28], [42, 37]], [[19, 28], [23, 37]], [[22, 28], [17, 37]]]
      : f === 2 ? [[[42, 26], [54, 31]], [[39, 27], [50, 34]], [[17, 26], [6, 31]], [[20, 27], [9, 34]]]
      : [[[39, 27], [40, 37]], [[36, 28], [36, 37]], [[20, 30], [26, 37]], [[24, 31], [30, 37]]];
    for (const L of legs) path(g, L, 3.2, 2.2, 'b');
    for (const L of legs) { const [fx, fy] = L[1]; ell(g, fx + 1, fy, 2.4, 1.4, 'b'); }
    if (sit) { ell(g, 27, 29, 10, 7, 'b'); ell(g, 38, 23, 7, 8.5, 'b'); } // 坐著：屁股低、胸口挺起
    else { ell(g, 28, 24, lng ? 17 : 14, 6.5, 'b'); ell(g, 41, 23, 7, 7.5, 'b'); }
    ell(g, hx, hy, 7, 6.5, 'b'); // 頭
    if (sit) path(g, [[hx + 3, hy - 2], [hx + 8, hy - 7]], 4.6, 3.2, 'b'); else ell(g, hx + 7, hy + 3, 5, 3.2, 'b'); // 嘴筒
    path(g, [[hx - 3, hy - 4], [hx - 4, hy - 12]], 4.4, 0.8, 'b'); // 尖耳朵
    const tx = sit ? 17 : lng ? 11 : 14, ty = sit ? 27 : 21; // 雲朵尾巴
    path(g, [[tx, ty], [tx - 6, ty - 6], [tx - 7, ty - 12], [tx - 3, ty - 15]], 4.4, 3, 'b');
    for (const [ox, oy, r] of [[-7, -9, 3.2], [-4, -15, 3], [-1, -13, 2.4]]) ell(g, tx + ox, ty + oy, r, r, 'b');
    tone(g, 'b', M.fur, 3, { shine: (x, y) => y < (sit ? 22 : 20) && x > 22 && x < 44, strand: (x, y) => (x * 2 + y) % 9 === 0 });
    for (let y = 0; y < 40; y++) for (let x = 0; x < 60; x++) if (M.fur.includes(get(g, x, y)) && get(g, x, y + 2) === '.' && get(g, x, y + 1) !== '.' && y > 20 && x > 20 && x < 46) set(g, x, y, M.belly[1]); // 肚子
    for (const [sx, sy] of sit ? [[27, 23], [31, 25], [24, 27]] : [[24, 19], [30, 18], [35, 20], [20, 21]]) { set(g, sx, sy, M.gold[0]); set(g, sx + 1, sy, M.gold[2]); } // 背上的星光
    for (const [ox, oy] of [[0, -4], [1, -5], [2, -5], [3, -4]]) set(g, hx + ox - 1, hy + oy, M.gold[1]); // 額頭的金月牙
    ell(g, hx + 2, hy - 1, 1.6, 1.4, M.gold[0]); set(g, hx + 2, hy - 1, M.ink[0]); set(g, hx + 3, hy - 1, M.ink[0]); // 眼睛
    if (f >= 2) { // 張大嘴：紅色嘴裡、白牙
      const mx = sit ? hx + 6 : hx + 7, my = sit ? hy - 4 : hy + 4;
      ell(g, mx + 1, my, 3.4, 1.8, M.mouth[0]); set(g, mx - 1, my - 1, M.wht[0]); set(g, mx + 3, my - 1, M.wht[0]); set(g, mx + 1, my + 1, M.wht[0]);
    } else { line(g, hx + 5, hy + 5, hx + 10, hy + 5, M.ink[0]); set(g, hx + 11, hy + 2, M.ink[0]); } // 閉著嘴、黑鼻頭
  }));
  // 捧鏡仙童：梳雙髻（紅頭繩）、圓臉紅臉頰、白衣配桃紅披帛，兩手捧著一面銅鏡。0 正面（鏡子擋在胸前）、1 背面、2 側面（朝右，鏡子側著像一片細長的橢圓）
  const XT = { robe: ['#f2eee6', 4, 0.2], peach: ['#f08a9a', 3, 0.34], skin: ['#f8dcc4', 3, 0.2], hair: ['#2a2030', 3, 0.3], bronze: ['#c08a3a', 4, 0.4], glass: ['#bfe8e8', 3, 0.3], ribbon: ['#d83a3a', 2, 0.3] };
  S.mirrorboy = [0, 1, 2].map(v => sprite(40, 52, XT, (g, M) => {
    // 飄起來的披帛（身後）
    path(g, [[9, 26], [4, 33], [6, 40], [3, 46]], 2.4, 1.4, 'p'); path(g, [[31, 26], [36, 33], [34, 40], [37, 46]], 2.4, 1.4, 'p');
    // 衣服（下襬寬）、小鞋
    spans(g, 23, 45, y => [20 - (6 + (y - 23) * 0.3), 20 + (6 + (y - 23) * 0.3)], 'r'); tone(g, 'r', M.robe, 2, { strand: (x, y) => (x * 2 + y) % 11 === 0 && y > 30 });
    spans(g, 43, 45, y => [20 - (6 + (y - 23) * 0.3), 20 + (6 + (y - 23) * 0.3)], M.peach[1]);
    for (const x of v === 2 ? [18, 23] : [16, 24]) ell(g, x, 47, 2.6, 1.6, M.ribbon[1]);
    spans(g, 28, 29, y => [20 - (6 + (y - 23) * 0.3), 20 + (6 + (y - 23) * 0.3)], M.peach[0]); // 腰帶
    tone(g, 'p', M.peach, 2);
    // 頭
    const hx = v === 2 ? 21 : 20;
    ell(g, hx, 14, 8, 7.5, 'k'); tone(g, 'k', M.skin, 2, { shine: (x, y) => Math.hypot(x - hx + 3, y - 11) < 2 });
    if (v === 1) { ell(g, 20, 14, 8.2, 7.8, 'h'); } // 背面：整個後腦勺都是頭髮
    else if (v === 0) { spans(g, 6, 10, y => [12.5 + (10 - y) * 0.4, 27.5 - (10 - y) * 0.4], 'h'); for (const y of [11, 12, 13]) { set(g, 12, y, 'h'); set(g, 28, y, 'h'); } } // 瀏海
    else { spans(g, 6, 10, y => [14 + (10 - y) * 0.4, 27 - (10 - y) * 0.6], 'h'); spans(g, 10, 19, y => [13, 17 - (y > 15 ? 1 : 0)], 'h'); }
    const buns = v === 2 ? [[15, 6]] : [[12, 6], [28, 6]];
    for (const [bx, by] of buns) ell(g, bx, by, 3.6, 3.6, 'h');
    tone(g, 'h', M.hair, 2, { shine: (x, y) => buns.some(([bx, by]) => Math.hypot(x - bx + 1, y - by + 1) < 1.2) });
    for (const [bx, by] of buns) { set(g, bx, by + 3, M.ribbon[0]); set(g, bx + 1, by + 3, M.ribbon[0]); set(g, bx - 1, by + 3, M.ribbon[1]); } // 紅頭繩
    if (v === 0) { for (const x of [17, 23]) { set(g, x, 15, M.ink[0]); set(g, x, 16, M.ink[0]); } ell(g, 14.5, 18, 1.6, 0.9, M.peach[0]); ell(g, 25.5, 18, 1.6, 0.9, M.peach[0]); set(g, 20, 19, M.ribbon[0]); set(g, 19, 19, M.ribbon[1]); }
    if (v === 2) { set(g, 25, 15, M.ink[0]); set(g, 25, 16, M.ink[0]); ell(g, 25, 18, 1.4, 0.8, M.peach[0]); set(g, 28, 19, M.ribbon[0]); }
    // 銅鏡
    if (v === 0) { ell(g, 20, 32, 8.5, 8.5, 'm'); ell(g, 20, 32, 6.2, 6.2, 'g'); tone(g, 'm', M.bronze, 2, { pat: (x, y) => (x + y) % 4 === 0, patK: 1 }); tone(g, 'g', M.glass, 1, { shine: (x, y) => Math.abs((x - 20) + (y - 32) + 2) < 1.4 && Math.hypot(x - 20, y - 32) < 5 });
      for (const x of [10.5, 29.5]) ell(g, x, 33, 2, 2, M.skin[1]); }
    else if (v === 1) { for (const x of [10.5, 29.5]) { ell(g, x, 31, 1.6, 6, M.bronze[1]); } ell(g, 20, 34, 3, 2, M.bronze[2]); } // 背後只看得到鏡框的邊和背面的鈕
    else { path(g, [[20, 25], [27, 31]], 2.6, 2.4, 'a'); tone(g, 'a', M.robe, 1); ell(g, 27, 31, 1.8, 1.8, M.skin[1]); ell(g, 32, 30, 3.4, 9.5, 'm'); tone(g, 'm', M.bronze, 2); for (let y = 22; y <= 38; y++) { set(g, 34, y, M.glass[0]); set(g, 35, y, M.glass[1]); } } // 鏡面朝右，側邊亮一條
  }));
  // 吞了光的天狗：整隻變成一團黑影（打不到）
  S.tiangouShade = S.tiangou.map(c => { const o = G.mk(c.width, c.height), x = o.getContext('2d'); x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(22,14,44,0.92)'; x.fillRect(0, 0, o.width, o.height); o.hd = c.hd; return o; });

  // 天兵：金盔紅纓、紅領巾、藍色鱗甲、金腰帶，前面舉著一面紅寶石金盾；後手握著槍桿（槍是 world.js 畫的，
  // 在圖後面、高度在第 28 列附近，後手剛好蓋在槍桿上像握著）；畫面向右，向左的用翻的；
  // 三格：站／走路兩格、收槍蓄力（身子往後縮、盾牌抬高）
  const tsoldierR = [0, 1, 2].map(f => sprite(44, 56, { gold: ['#f0c040', 5, 0.42], plume: ['#d83a30', 4, 0.38], skin: ['#f6caa0', 4, 0.3], armor: ['#5a7ac8', 5, 0.4], pants: ['#4452a0', 3, 0.34], boot: ['#6a4028', 3, 0.32], scarf: ['#d0302a', 3, 0.34], gem: ['#e8384a', 3, 0.36], eye: ['#2a1c30', 1] }, (g, M) => {
    const wd = f === 2 ? 1 : 0, lg = f === 1 ? 1 : f === 0 ? 0 : 0, hb = f === 2 ? -1 : 0, sy = f === 2 ? -3 : 0;
    // 腿和靴子
    for (const [x0, d] of [[15, lg ? 2 : 0], [22, lg ? -2 : 0]]) { spans(g, 42, 49, () => [x0 + d, x0 + 4 + d], 'l'); ell(g, x0 + 2.5 + d + 1, 52, 4, 2.6, 'k'); spans(g, 49, 51, () => [x0 + d, x0 + 5 + d], 'k'); }
    tone(g, 'l', M.pants, 2); tone(g, 'k', M.boot, 2);
    // 短披風（腰後往後飄一角）
    tri(g, [14 + hb, 31], [6 + hb + (f === 1 ? 1 : 0), 44], [14, 44], 'c'); tone(g, 'c', M.plume, 1);
    // 身體鱗甲
    spans(g, 25, 42, y => [12 + hb, 30 + hb * 0.5 - (y > 38 ? 0 : 0)], 'a'); tone(g, 'a', M.armor, 3, { pat: (x, y) => y > 28 && y < 38 && ((x + (Math.floor(y / 3) % 2) * 2) % 4 === 0 || y % 3 === 0), patK: -1 });
    ell(g, 21 + hb, 42, 10, 3, 'a'); tone(g, 'a', M.armor, 2);
    spans(g, 38, 40, () => [12 + hb, 30], M.gold[2]); spans(g, 38, 40, () => [19 + hb, 21 + hb], M.gold[4]);
    // 紅領巾
    ell(g, 21 + hb, 25, 8, 2.6, 'r'); tone(g, 'r', M.scarf, 2);
    // 後手握著槍桿
    path(g, [[15 + hb, 27], [10 + wd, 28.5]], 2.6, 2.4, 'h'); ell(g, 8.5 + wd, 28, 3, 3, 'h'); tone(g, 'h', M.skin, 2); set(g, 7 + wd, 28, M.skin[0]);
    // 頭和金盔
    ell(g, 22 + hb, 16 + wd, 8.6, 8.4, 's'); tone(g, 's', M.skin, 2, { shine: (x, y) => Math.hypot(x - 18 - hb, y - 13 - wd) < 2 });
    ell(g, 21.5 + hb, 11 + wd, 10, 7, 'g', (x, y) => y <= 12 + wd); spans(g, 12 + wd, 13 + wd, () => [12 + hb, 31 + hb], 'g'); spans(g, 13 + wd, 20 + wd, () => [12 + hb, 15 + hb], 'g'); // 帽緣和護耳
    tri(g, [21 + hb, 1 + wd], [18 + hb, 6 + wd], [25 + hb, 6 + wd], 'g'); tone(g, 'g', M.gold, 3, { shine: (x, y) => Math.hypot(x - 16 - hb, y - 7 - wd) < 2.4 });
    path(g, [[21 + hb, 2 + wd], [16 + hb, 2 + wd], [11 + hb, 5 + wd], [8 + hb + (f === 1 ? 1 : 0), 10 + wd]], 2.6, 1.2, 'p'); tone(g, 'p', M.plume, 2); // 紅纓往後飄
    ell(g, 21 + hb, 7 + wd, 1.6, 1.6, M.gem[1]);
    // 臉（朝右）
    for (const x of [24, 28]) { spans(g, 15 + wd, 17 + wd, () => [x + hb, x + hb], M.eye[0]); set(g, x + hb + 1, 15 + wd, M.eye[0]); }
    line(g, 23 + hb, 13 + wd + (f === 2 ? 1 : 0), 25 + hb, 14 + wd, M.eye[0]); line(g, 27 + hb, 14 + wd, 29 + hb, 13 + wd + (f === 2 ? 1 : 0), M.eye[0]);
    line(g, 25 + hb, 20 + wd, 27 + hb, 20 + wd, M.skin[0]); set(g, 29 + hb, 18 + wd, M.plume[3]);
    // 金盾（在最前面）
    const scx = 33, scy = 34 + sy;
    ell(g, scx, scy, 8.4, 11.4, 'd'); tone(g, 'd', M.gold, 3, { shine: (x, y) => Math.hypot(x - scx + 4, y - scy + 6) < 2.4, pat: (x, y) => ((x + 0.5 - scx) / 8.4) ** 2 + ((y + 0.5 - scy) / 11.4) ** 2 > 0.62, patK: -1 });
    tri(g, [scx, scy - 6], [scx - 4, scy], [scx + 4, scy], 'e'); tri(g, [scx, scy + 6], [scx - 4, scy], [scx + 4, scy], 'e'); tone(g, 'e', M.gem, 1);
    set(g, scx - 1, scy - 3, M.wht[0]); set(g, scx - 2, scy - 1, M.gem[2]);
  }));
  S.tsoldier = tsoldierR; S.tsoldierL = tsoldierR.map(im => G.flip(im));

  // 雲獸：一團白雲捏成的小獸，雲朵捲紋、兩隻雲耳朵、紅眼睛加生氣的眉毛；畫面向右（向左時 world.js 會翻）；
  // 兩格：飄著（雲朵輕輕起伏）、張嘴咬（頭往前伸、露出尖牙）
  S.cloudbeast = [0, 1].map(f => sprite(48, 40, { cloud: ['#eef0fa', 5, 0.3], curl: ['#aab0d0', 1], eye: ['#e83a3a', 2, 0.3], mouth: ['#7a2a3a', 1], fang: ['#ffffff', 1], blush: ['#f4b0c8', 1] }, (g, M) => {
    const hx = f ? 2 : 0;
    // 尾巴的小雲團
    ell(g, 5, 22 - f, 3.6, 3.2, 'c'); ell(g, 3.5, 17 - f, 2.4, 2.2, 'c');
    // 身體雲團
    for (const [x, y, rx, ry] of [[14, 24, 9.5, 8.5], [22, 27, 11, 7.5], [11, 31, 6, 5], [22, 33, 7, 4.2], [32, 31, 6, 5]]) ell(g, x, y + (f ? 0 : 0), rx, ry, 'c');
    // 頭
    ell(g, 32 + hx, 18, 11, 10, 'c'); ell(g, 38 + hx, 24, 7.6, 6.4, 'c');
    ell(g, 25 + hx, 8.5, 3.4, 4, 'c'); ell(g, 36 + hx, 7.5, 3.4, 4, 'c'); // 雲耳朵
    tone(g, 'c', M.cloud, 3, { shine: (x, y) => Math.hypot(x - 27 - hx, y - 12) < 3 || Math.hypot(x - 11, y - 19) < 2.6 });
    // 雲朵捲紋
    for (const [x, y] of [[13, 26], [21, 30]]) { set(g, x, y, M.curl[0]); set(g, x + 1, y + 1, M.curl[0]); set(g, x + 2, y + 1, M.curl[0]); set(g, x + 3, y, M.curl[0]); set(g, x + 3, y - 1, M.curl[0]); }
    // 眼睛和眉毛（朝右）
    for (const x of [33, 40]) { ell(g, x + hx, 18, 2, 2.4, M.eye[0]); set(g, x + hx, 17, M.eye[1]); set(g, x + hx - 1, 17, M.wht[0]); }
    line(g, 30 + hx, 13, 34 + hx, 15, M.ink[0]); line(g, 42 + hx, 13, 39 + hx, 15, M.ink[0]);
    ell(g, 29 + hx, 21.5, 1.6, 0.9, M.blush[0]);
    if (f) { ell(g, 39 + hx, 25, 4.6, 3, M.mouth[0]); for (const x of [36, 41]) { set(g, x + hx, 23, M.fang[0]); set(g, x + hx, 24, M.fang[0]); } set(g, 38 + hx, 27, M.fang[0]); set(g, 39 + hx, 27, M.fang[0]); }
    else { line(g, 35 + hx, 23, 41 + hx, 23, M.ink[0]); set(g, 40 + hx, 24, M.fang[0]); }
    // 小爪子
    for (const x of [13, 23, 31]) { ell(g, x + (f && x > 20 ? 1 : 0), 37, 2.4, 1.6, M.cloud[2]); set(g, x, 38, M.cloud[1]); }
  }));
  // ═════ 荒墳坡 ═════
  // （每一區包在自己的 { } 裡，小工具的名字不會和別區撞到）
  {
    // 填多邊形（從第一點拉扇形三角形）、把左半邊鏡射到右半邊（正面朝前、左右對稱的妖怪）
    const poly = (g, pts, c) => { for (let i = 1; i < pts.length - 1; i++) tri(g, pts[0], pts[i], pts[i + 1], c); };
    // 發光的子彈：外面一圈半透明的光暈，不描邊
    const glow = (c, cx, cy, r0, r1) => {
      const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height);
      for (let y = 0; y < c.height; y++) for (let X = 0; X < c.width; X++) { const r = Math.hypot(X + 0.5 - cx, y + 0.5 - cy), i = (y * c.width + X) * 4 + 3; if (r > r1 + 0.4) d.data[i] = 0; else if (r > r0) d.data[i] = r > (r0 + r1) / 2 ? 70 : 150; }
      x.putImageData(d, 0, 0); return c;
    };

    // 殭屍：青綠皮膚、平頭黑髮、額頭縫線、一大一小的黃眼睛，破爛的深紫西裝和紅領帶，兩手往前伸；兩格（手一上一下晃）
    const zpal = { skin: ['#9cc48a', 4, 0.34], hair: ['#2a2a36', 3, 0.3], coat: ['#3c3a5a', 5, 0.38], shirt: ['#c8c8b4', 3, 0.24], tie: ['#b03838', 2, 0.3], pants: ['#4a4038', 3, 0.3], shoe: ['#2a2024', 2, 0.2], eye: ['#f4e05a', 1], stitch: ['#3a4a30', 1], tooth: ['#fffaf0', 1] };
    const zhand = (g, x, y, s) => { ell(g, x, y, 3.2, 3, 'k'); for (const d of [-2, 0, 2]) line(g, x + d, y + 2, x + d + s * 0.5, y + 4, 'k'); };
    S.zombie = [0, 1].map(f => sprite(44, 60, zpal, (g, M) => {
      // 腳和鞋
      for (const x0 of [14, 24]) spans(g, 45, 55, () => [x0, x0 + 5], 'p'); tone(g, 'p', M.pants, 2);
      ell(g, 16.5, 57, 4.6, 2.6, 'o'); ell(g, 27.5, 57, 4.6, 2.6, 'o'); tone(g, 'o', M.shoe, 1);
      // 外套（下襬破破爛爛）
      spans(g, 25, 49, y => [11 - (y - 25) * 0.06, 32 + (y - 25) * 0.06], (x, y) => y <= 45 + (x % 5 < 2 ? 0 : x % 5 === 2 ? 3 : 1) ? 'c' : null);
      // 兩手往前伸（袖子＋手）
      const lY = f ? -2 : 0, rY = f ? 1 : 0;
      path(g, [[13, 28], [7, 30 + lY], [3, 32 + lY]], 3.6, 3, 'c'); path(g, [[30, 28], [36, 30 + rY], [40, 32 + rY]], 3.6, 3, 'c');
      tone(g, 'c', M.coat, 3, { strand: (x, y) => y > 38 && (x === 15 || x === 28) });
      // 襯衫、紅領帶
      spans(g, 25, 37, y => [21.5 - (37 - y) * 0.32, 22.5 + (37 - y) * 0.32], 's'); tone(g, 's', M.shirt, 2);
      spans(g, 27, 36, y => [21 - (y > 33 ? 1 : 0), 22 + (y > 33 ? 1 : 0)], 't'); tone(g, 't', M.tie, 1);
      // 袖口破邊、手
      for (const [x, y] of [[4, 29 + lY], [5, 35 + lY], [39, 29 + rY], [38, 35 + rY]]) set(g, x, y, '.');
      zhand(g, 2.5, 34 + lY, -1); zhand(g, 41.5, 34 + rY, 1);
      // 頭
      ell(g, 22, 16, 11, 11.5, 'k'); tone(g, 'k', M.skin, 2, { shine: (x, y) => Math.hypot(x - 16, y - 10) < 3.5 });
      // 平頭（瀏海一撮一撮）
      spans(g, 3, 8, () => [11, 32], 'r'); for (let x = 11; x <= 32; x++) if (x % 4 < 2) { set(g, x, 9, 'r'); if (x % 8 < 2) set(g, x, 10, 'r'); }
      spans(g, 8, 13, () => [11, 12], 'r'); spans(g, 8, 13, () => [31, 32], 'r'); tone(g, 'r', M.hair, 1);
      // 額頭縫線
      line(g, 14, 13, 20, 12, M.stitch[0]); for (const x of [15, 17, 19]) line(g, x, 11, x, 13, M.stitch[0]);
      // 眼睛：左大右小、眼袋
      ell(g, 17, 17.5, 3.2, 3, M.eye[0]); spans(g, 17, 18, () => [17, 18], M.ink[0]); line(g, 14, 21, 19, 21, M.skin[0]);
      ell(g, 27, 18, 2.4, 2, M.eye[0]); set(g, 27, 18, M.ink[0]); line(g, 25, 20, 29, 20, M.skin[0]); line(g, 24, 15, 29, 16, M.hair[0]);
      // 歪嘴、一顆牙（第 2 格嘴巴張開一點）
      line(g, 17, 24, 27, 23, M.ink[0]); if (f) line(g, 19, 25, 25, 24, M.ink[0]); set(g, 20, 25, M.tooth[0]); set(g, 21, 25, M.tooth[0]);
      // 臉頰縫線
      line(g, 29, 22, 31, 24, M.stitch[0]); set(g, 31, 22, M.stitch[0]); set(g, 29, 24, M.stitch[0]);
    }));
    // 殭屍被打倒：仰躺在地上（腳在左、頭在右），眼睛轉圈圈
    S.zombieDown = sprite(48, 24, zpal, (g, M) => {
      ell(g, 4, 8, 2.6, 3.6, 'o'); ell(g, 4, 16, 2.6, 3.6, 'o'); tone(g, 'o', M.shoe, 1);
      spans(g, 6, 10, () => [6, 16], 'p'); spans(g, 14, 18, () => [6, 16], 'p'); tone(g, 'p', M.pants, 2);
      path(g, [[30, 5], [21, 3], [15, 4]], 2.6, 2.2, 'c'); path(g, [[30, 20], [21, 21], [15, 20]], 2.6, 2.2, 'c');
      ell(g, 24, 12, 11, 7, 'c'); clear(g, (x, y) => x < 15 && (y === 12 || y === 13) && get(g, x, y) === 'c');
      tone(g, 'c', M.coat, 3);
      spans(g, 10, 15, y => [25 + Math.abs(y - 12.5) * 2.4, 34], 's'); tone(g, 's', M.shirt, 2); spans(g, 12, 13, () => [26, 34], M.tie[1]);
      ell(g, 13, 4.5, 2.4, 2.2, 'k'); ell(g, 13, 19.5, 2.4, 2.2, 'k');
      ell(g, 39, 12.5, 7.5, 8, 'k'); tone(g, 'k', M.skin, 2);
      ell(g, 41.5, 12.5, 6, 8, 'r', (x, y) => x >= 43); tone(g, 'r', M.hair, 1);
      for (const y of [8, 15]) stamp(g, 37, y, ['x.x', '.x.', 'x.x'], { x: M.ink[0] });
      line(g, 33, 10, 33, 15, M.ink[0]); set(g, 32, 11, M.tooth[0]);
    });

    // 燈籠鬼：紙燈籠妖，一隻大眼睛、咧嘴吐著發光的青舌頭，頂上掛環、底下紅流蘇；兩格（舌頭、流蘇擺動）
    S.lanternghost = [0, 1].map(f => sprite(44, 56, { paper: ['#f4d09a', 5, 0.36], wood: ['#5a3826', 3, 0.3], tassel: ['#d84040', 3, 0.3], iris: ['#e85a30', 2, 0.3], mouth: ['#3a1418', 2, 0.2], tongue: ['#6ae0c0', 3, 0.3], tooth: ['#fffaf0', 1] }, (g, M) => {
      for (let a = 0; a < 6.28; a += 0.08) set(g, 22 + Math.cos(a) * 3, 3 + Math.sin(a) * 2.4, M.wood[1]);
      spans(g, 6, 7, () => [21, 22], M.wood[0]);
      // 流蘇
      for (const x of [17, 22, 27]) path(g, [[x, 46], [x + (f ? 1.5 : -1), 51], [x + (f ? 3 : -1.5), 55]], 1.3, 0.9, 'q'); tone(g, 'q', M.tassel, 2);
      // 上下木蓋、紙身
      spans(g, 8, 11, y => [15 - (y - 8), 28 + (y - 8)], 'w'); spans(g, 43, 47, y => [14 + (y - 43), 29 - (y - 43)], 'w'); tone(g, 'w', M.wood, 1);
      ell(g, 22, 27, 15.5, 17, 'p'); tone(g, 'p', M.paper, 2, { shine: (x, y) => Math.hypot(x - 14, y - 17) < 4.5 });
      // 竹骨架（彎彎的橫線）
      for (const y0 of [15, 39]) for (let x = 6; x < 38; x++) { const y = Math.round(y0 + ((x + 0.5 - 22) / 15.5) ** 2 * (y0 < 27 ? 3 : -3)); if (M.paper.includes(get(g, x, y))) set(g, x, y, M.paper[1]); }
      // 破洞
      stamp(g, 32, 29, ['.##', '###', '.#.'], { '#': M.mouth[0] });
      // 大眼睛
      ell(g, 22, 23, 7.6, 7, M.ink[0]); ell(g, 22, 23, 6.6, 6, M.wht[0]); ell(g, 23, 23.5, 4, 4.2, M.iris[1]); ell(g, 23, 25, 3.6, 2.4, M.iris[0], (x, y) => y >= 25);
      ell(g, 23.5, 23.5, 1.8, 2.4, M.ink[0]); set(g, 21, 21, M.wht[0]); set(g, 22, 21, M.wht[0]); set(g, 21, 22, M.wht[0]);
      line(g, 13, 15, 19, 14, M.paper[0]); line(g, 31, 15, 25, 14, M.paper[0]);
      // 嘴：咧開，兩顆尖牙，舌頭垂下來
      spans(g, 33, 34, () => [13, 31], M.mouth[0]); ell(g, 22, 34, 9, 4.5, M.mouth[0], (x, y) => y >= 34); ell(g, 22, 34, 7, 2.6, M.mouth[1], (x, y) => y >= 35);
      for (const x of [16, 27]) { set(g, x, 34, M.tooth[0]); set(g, x + 1, 34, M.tooth[0]); set(g, x + (x < 22 ? 1 : 0), 35, M.tooth[0]); }
      path(g, [[23, 36], [23.5 + (f ? 1.5 : -0.5), 39], [23 + (f ? 2.5 : -1), 41 + f]], 2.4, 2, 'n'); tone(g, 'n', M.tongue, 2); line(g, 23, 37, 23 + (f ? 2 : -1), 40, M.tongue[0]);
    }));
    // 鬼火：青綠色的火球，外圈一層淡淡的光
    S.ghostfire = glow(sprite(28, 28, { halo: ['#7af0d0', 1], fire: ['#3ad8b0', 5, 0.46], core: ['#e8fff8', 1] }, (g, M) => {
      ell(g, 14, 14, 13.4, 13.4, M.halo[0]);
      ell(g, 14, 15, 9, 8.6, 'f'); tri(g, [8, 12], [9, 3], [13, 9], 'f'); tri(g, [12, 9], [15, 1.5], [17, 9], 'f'); tri(g, [16, 10], [20, 4], [20, 12], 'f');
      tone(g, 'f', M.fire, 3, { shine: (x, y) => Math.hypot(x - 12, y - 14) < 4 });
      ell(g, 13, 15, 3.2, 3.6, M.core[0]); set(g, 12, 13, M.wht[0]);
    }), 14, 14, 9.6, 13.4);

    // 骷髏弓兵：生鏽的鐵鍋頭盔、紅眼光、白骨身體，左手舉大弓、背上箭筒；畫面向左，向右的用翻的
    const skelL = sprite(48, 52, { bone: ['#efe6cc', 5, 0.3], hole: ['#2a1a22', 2, 0.2], helm: ['#8a8c9a', 4, 0.34], rust: ['#a0603a', 1], eye: ['#ff4a3a', 2, 0.3], wood: ['#8a5a2a', 3, 0.32], str: ['#e8e8e0', 1], quiv: ['#6a3e24', 3, 0.3], fl: ['#e8e0d0', 1] }, (g, M) => {
      path(g, [[36, 18], [34, 36]], 2.8, 2.8, 'q'); tone(g, 'q', M.quiv, 1); for (const x of [34, 36, 38]) { line(g, x, 14, x, 18, M.fl[0]); set(g, x, 13, M.rust[0]); }
      // 腿骨、腳
      for (const x of [19, 28]) { line(g, x, 40, x, 48, 'b', 2); ell(g, x + 1, 45, 1.8, 1.4, 'b'); }
      ell(g, 19, 50, 4.2, 1.8, 'b'); ell(g, 30, 50, 4.2, 1.8, 'b');
      // 骨盆、脊椎、肋骨
      ell(g, 24.5, 39, 7, 3, 'b'); spans(g, 26, 38, () => [24, 25], 'b');
      for (let i = 0; i < 4; i++) { const y = 28 + i * 2.6, w = 8 - i * 0.9; path(g, [[24, y], [24 - w, y + 1.2], [25 - w, y + 2.6]], 1, 0.7, 'b'); path(g, [[25, y], [25 + w, y + 1.2], [24 + w, y + 2.6]], 1, 0.7, 'b'); }
      // 右手垂著、左手往前握弓
      path(g, [[33, 28], [35, 34], [35, 40]], 1.2, 1, 'b'); ell(g, 35, 41.5, 1.8, 1.8, 'b'); path(g, [[16, 28], [12, 30], [9, 29]], 1.2, 1, 'b');
      // 頭骨、下巴
      ell(g, 24.5, 15, 10, 9.5, 'b'); spans(g, 21, 26, y => [19 + (y - 21) * 0.4, 30 - (y - 21) * 0.4], 'b');
      tone(g, 'b', M.bone, 3, { shine: (x, y) => Math.hypot(x - 19, y - 12) < 3 });
      ell(g, 24.5, 39, 1.6, 1, M.hole[1]); for (const x of [21, 28]) set(g, x, 39, M.hole[0]);
      // 眼窩裡的紅光、鼻孔、牙齒
      for (const x of [20.5, 28.5]) { ell(g, x, 16, 3.2, 3.2, M.hole[0]); spans(g, 15, 16, () => [x - 1, x], M.eye[1]); set(g, x - 1, 15, M.eye[0] === M.eye[1] ? M.wht[0] : M.eye[1]); }
      tri(g, [24.5, 18.5], [23, 21.5], [26, 21.5], M.hole[0]);
      line(g, 20, 24, 29, 24, M.hole[0]); for (const x of [21, 23, 25, 27]) line(g, x, 23, x, 25, M.hole[1]);
      // 頭盔（鍋形，帽沿寬一點）
      ell(g, 24.5, 10, 11, 7.5, 'm', (x, y) => y <= 9); spans(g, 9, 11, () => [12, 37], 'm'); tone(g, 'm', M.helm, 2, { shine: (x, y) => Math.hypot(x - 19, y - 5) < 2.5 });
      for (const x of [16, 24, 32]) set(g, x, 10, M.helm[3]); for (const [x, y] of [[28, 5], [29, 6], [14, 9], [33, 10]]) set(g, x, y, M.rust[0]);
      // 大弓（左邊）和弓弦，握弓的骨頭手
      path(g, [[11, 7], [6, 15], [4, 27], [6, 39], [11, 47]], 1.6, 1.6, 'w'); tone(g, 'w', M.wood, 1); line(g, 11, 9, 11, 45, M.str[0]);
      ell(g, 6.5, 28, 2.2, 2.2, M.bone[3]); set(g, 6, 27, M.bone[4]);
    });
    S.skeleton = [skelL, G.flip(skelL)];

    // 鬼手：紫灰色的鬼手從土堆裡伸出來、長長的黑指甲、破袖子；第 2 格是躲在土裡時的土堆
    S.ghosthand = [true, false].map(up => sprite(44, 48, { skin: ['#9a8cc8', 5, 0.36], nail: ['#2a1a3a', 1], sleeve: ['#3e2e52', 3, 0.3], dirt: ['#7a5a3a', 4, 0.32], hole: ['#1a1018', 2, 0.2], grass: ['#6a8a3a', 2, 0.3], pebble: ['#a8a094', 1] }, (g, M) => {
      ell(g, 22, 42, 21, 5.6, 'd'); tone(g, 'd', M.dirt, 2, { pat: (x, y) => (x * 7 + y * 3) % 11 === 0, patK: -1 });
      for (const [x, y] of [[8, 41], [35, 43]]) { set(g, x, y, M.pebble[0]); set(g, x + 1, y, M.pebble[0]); }
      for (const [x, d] of [[5, -1], [38, 1]]) { line(g, x, 39, x + d, 36, M.grass[1]); line(g, x + 1, 39, x + 1 + d * 2, 35, M.grass[0]); }
      if (!up) { line(g, 14, 41, 19, 40, M.dirt[0]); line(g, 19, 40, 23, 42, M.dirt[0]); line(g, 23, 42, 28, 40, M.dirt[0]); return; }
      const base = g.map(r => r.slice());
      ell(g, 22, 41, 9.5, 2.8, M.hole[0]);
      // 破袖子、手腕
      spans(g, 31, 42, y => [15 - (y - 31) * 0.2, 28 + (y - 31) * 0.2], (x, y) => y <= 40 + (x % 3 ? 0 : 2) ? 'v' : null); tone(g, 'v', M.sleeve, 2);
      spans(g, 23, 31, () => [17, 27], 'h');
      // 手掌、四根手指、拇指（張開往上抓）
      ell(g, 22, 20, 8.6, 7, 'h');
      const F = [[[16, 16], [14, 8], [12, 3]], [[20, 14], [19.5, 5], [19, 1]], [[24.5, 14], [25.5, 5], [26, 1.5]], [[28.5, 16], [31, 9], [32.5, 5]], [[15, 23], [9, 19], [7, 14]]];
      for (const p of F) path(g, p, 2.1, 1.5, 'h');
      tone(g, 'h', M.skin, 3, { shine: (x, y) => Math.hypot(x - 18, y - 17) < 3 });
      for (const p of F) { const [x, y] = p[2]; set(g, x, y - 1, M.nail[0]); set(g, x, y, M.nail[0]); set(g, x + 1, y, M.nail[0]); }
      for (const x of [17, 21, 25]) set(g, x, 16, M.skin[1]);
      // 土堆前緣蓋住手腕
      for (let y = 43; y < 48; y++) for (let x = 0; x < 44; x++) if (base[y][x] !== '.') g[y][x] = base[y][x];
    }));
  }

  // ═════ 蜃氣沙漠 ═════
  {
    const poly = (g, pts, c) => { for (let i = 1; i < pts.length - 1; i++) tri(g, pts[0], pts[i], pts[i + 1], c); };
    const sym = g => { const W = g[0].length; for (const r of g) for (let x = 0; x < W >> 1; x++) r[W - 1 - x] = r[x]; };
    const hash = (x, y, s) => { let n = (x * 374761393 + y * 668265263 + s * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) % 1000 / 1000; };
    const glow = (c, cx, cy, r0, r1) => {
      const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height);
      for (let y = 0; y < c.height; y++) for (let X = 0; X < c.width; X++) { const r = Math.hypot(X + 0.5 - cx, y + 0.5 - cy), i = (y * c.width + X) * 4 + 3; if (r > r1 + 0.4) d.data[i] = 0; else if (r > r0) d.data[i] = r > (r0 + r1) / 2 ? 70 : 150; }
      x.putImageData(d, 0, 0); return c;
    };

    // 沙蟲：一節一節的粉橘色蟲身從沙堆裡冒出來，兩顆小黑眼；第 2 格嘴巴張開（一圈尖牙）
    S.sandworm = [0, 1].map(f => sprite(44, 56, { skin: ['#d89868', 5, 0.38], belly: ['#ecc490', 3, 0.2], sand: ['#ecd098', 4, 0.3], maw: ['#8a1e2e', 3, 0.34], tooth: ['#fffaf0', 1] }, (g, M) => {
      const cx = y => 22 + Math.sin(y / 9) * 1.4, rw = y => 9.6 - (48 - y) * 0.04;
      spans(g, 12, 49, y => [cx(y) - rw(y), cx(y) + rw(y) - 1], 's'); ell(g, 22, 12, 10.5, 9.6, 's');
      tone(g, 's', M.skin, 3, { shine: (x, y) => Math.abs(x - cx(y) + 5) < 1.2 && y > 18 && y < 44 });
      // 肚子的淺色甲片、一圈圈的節
      for (let y = 20; y <= 48; y++) for (let x = 0; x < 44; x++) if (M.skin.includes(get(g, x, y)) && Math.abs(x + 0.5 - cx(y)) < 4) set(g, x, y, M.belly[Math.abs(x + 0.5 - cx(y)) > 2.6 ? 0 : 1]);
      for (let y0 = 21; y0 <= 46; y0 += 5) for (let x = 0; x < 44; x++) { const y = Math.round(y0 + ((x + 0.5 - cx(y0)) / rw(y0)) ** 2 * 1.6), mid = Math.abs(x + 0.5 - cx(y0)) < 4; if (get(g, x, y) !== '.') { set(g, x, y, mid ? M.skin[2] : M.skin[1]); if (get(g, x, y + 1) !== '.') set(g, x, y + 1, mid ? M.belly[2] : M.skin[3]); } }
      // 臉
      for (const x of [14, 29]) { ell(g, x + 0.5, 15, 1.8, 2.2, M.ink[0]); set(g, x, 14, M.wht[0]); }
      if (!f) {
        ell(g, 22, 9, 5, 3.6, M.skin[1]); line(g, 18, 9, 25, 9, M.maw[0]); line(g, 19, 10, 24, 10, M.skin[0]); line(g, 19, 7, 24, 7, M.skin[3]);
      } else {
        ell(g, 22, 10, 8, 7, M.maw[2]); ell(g, 22, 10.5, 6.4, 5.6, M.maw[1]); ell(g, 22, 11.5, 4, 3.4, M.maw[0]);
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, x = 22 + Math.cos(a) * 6, y = 10.5 + Math.sin(a) * 5.2; tri(g, [x + Math.cos(a) * 1.4, y + Math.sin(a) * 1.4], [x - Math.sin(a) * 1.3, y + Math.cos(a) * 1.3], [x - Math.cos(a) * 1.6, y - Math.sin(a) * 1.6], M.tooth[0]); }
        for (const [x, y] of [[6, 4], [38, 6], [3, 12], [41, 1]]) set(g, x, y, M.sand[2]);
      }
      // 沙堆（蓋在蟲身前面）
      ell(g, 22, 50, 21, 5.6, 'a'); ell(g, 10, 47.5, 6, 3, 'a'); ell(g, 34, 47, 6, 3.2, 'a'); tone(g, 'a', M.sand, 2, { pat: (x, y) => (x * 5 + y * 7) % 13 === 0, patK: 1 });
    }));

    // 沙蠍：橘褐色的硬殼、一節一節的尾巴捲到背上、紅色尾針，兩隻大鉗子；畫面向左（0 站、1 走、2 舉尾要刺），向右的用翻的
    const scorp = pose => sprite(56, 44, { shell: ['#c26a3a', 5, 0.44], leg: ['#a85a30', 3, 0.3], sting: ['#d83a30', 3, 0.34], eye: ['#ffe24a', 1] }, (g, M) => {
      const up = pose === 2, s = pose === 1 ? 2 : 0;
      // 後面的鉗子
      const bk = up ? [[14, 26], [10, 18], [8, 13]] : [[14, 27], [10, 24], [8, 22]], pb = bk[2];
      path(g, bk, 2.2, 1.8, 'c'); ell(g, pb[0] - 1, pb[1] - 1.5, 4.4, 3.6, 'c'); clear(g, (x, y) => get(g, x, y) === 'c' && x < pb[0] - 2 && Math.abs(y + 0.5 - (pb[1] - 1.5)) < 0.8);
      tone(g, 'c', M.shell, 2);
      // 腳（一前一後交錯）
      for (let i = 0; i < 4; i++) { const x = 18 + i * 7, d = i % 2 ? -s : s; path(g, [[x, 32], [x - 3 + d, 37], [x - 4 + d, 42]], 1.4, 0.9, 'l'); }
      tone(g, 'l', M.leg, 2);
      // 身體、頭
      ell(g, 30, 29, 15, 8.6, 'b'); ell(g, 16, 30.5, 8.4, 7.6, 'b');
      tone(g, 'b', M.shell, 2, { shine: (x, y) => y < 25 && x > 19 && x < 29 });
      for (const x of [22, 27, 32, 37, 41]) for (let y = 20; y < 37; y++) if (M.shell.includes(get(g, x, y)) && y < 35) set(g, x, y, M.shell[1]);
      // 尾巴：一節一節，最後是紅尾針
      const T = up ? [[42, 27], [48, 20], [49, 11], [44, 4], [36, 3]] : [[42, 28], [49, 22], [51, 14], [47, 7], [40, 5]];
      T.forEach(([x, y], i) => ell(g, x, y, 4.6 - i * 0.45, 4.2 - i * 0.4, 't')); path(g, T, 3.8, 2.4, 't');
      tone(g, 't', M.shell, 2);
      for (let i = 0; i < T.length - 1; i++) { const [a, b] = [T[i], T[i + 1]], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), r = 3.6 - i * 0.4; line(g, mx - dy / L * r, my + dx / L * r, mx + dy / L * r, my - dx / L * r, M.shell[1]); }
      const E = T[T.length - 1];
      path(g, [E, [E[0] - 3, E[1] + 1.5], [E[0] - 5, E[1] + 5]], 2, 0.6, 'x'); tone(g, 'x', M.sting, 1);
      // 前面的鉗子
      const fr = up ? [[13, 34], [7, 31], [5, 26]] : [[13, 35], [7, 37], [5, 35]], pf = fr[2];
      path(g, fr, 2.4, 2, 'e'); ell(g, pf[0] - 0.5, pf[1] - 3, 5, 4, 'e'); clear(g, (x, y) => get(g, x, y) === 'e' && x < pf[0] - 1 && Math.abs(y + 0.5 - (pf[1] - 3)) < 0.8);
      tone(g, 'e', M.shell, 2);
      // 眼睛
      for (const x of [13, 18]) { ell(g, x + 0.5, 27, 1.8, 2, M.eye[0]); set(g, x, 27, M.ink[0]); set(g, x, 28, M.ink[0]); }
      line(g, 9, 34, 12, 34, M.shell[0]);
    });
    S.scorpion = [0, 1, 2].map(scorp); S.scorpionR = S.scorpion.map(im => G.flip(im));
    // 沙蠍被打翻：肚子朝天，腳亂踢、眼睛打叉
    S.scorpionFlip = sprite(56, 36, { shell: ['#c26a3a', 5, 0.44], belly: ['#f2c890', 4, 0.28], leg: ['#a85a30', 3, 0.3], sting: ['#d83a30', 3, 0.34] }, (g, M) => {
      for (let i = 0; i < 4; i++) { const x = 19 + i * 7; path(g, [[x, 19], [x - 3, 12], [x + (i % 2 ? 1 : -1), 6]], 1.4, 0.9, 'l'); } tone(g, 'l', M.leg, 2);
      const T = [[43, 25], [50, 27], [53, 21], [51, 15]]; T.forEach(([x, y], i) => ell(g, x, y, 4.2 - i * 0.5, 3.8 - i * 0.5, 't')); path(g, T, 3.6, 2.4, 't'); tone(g, 't', M.shell, 2);
      path(g, [[51, 15], [48, 13], [47, 9]], 1.8, 0.6, 'x'); tone(g, 'x', M.sting, 1);
      ell(g, 30, 24, 14.5, 7, 'b'); tone(g, 'b', M.belly, 3); for (const x of [23, 28, 33, 38]) for (let y = 17; y < 32; y++) if (M.belly.includes(get(g, x, y))) set(g, x, y, M.belly[1]);
      ell(g, 15, 24, 7, 6, 'h'); tone(g, 'h', M.shell, 3);
      path(g, [[12, 20], [8, 15], [6, 11]], 2.2, 1.8, 'c'); ell(g, 5.5, 8.5, 4.2, 3.4, 'c'); path(g, [[11, 27], [6, 28]], 2.2, 1.8, 'c'); ell(g, 4, 26, 4.2, 3.4, 'c'); tone(g, 'c', M.shell, 3);
      for (const x of [11, 16]) stamp(g, x, 25, ['x.x', '.x.', 'x.x'], { x: M.ink[0] });
    });

    // 禿鷲：粉紅色的光頭、白色毛領、黃色勾嘴、兇兇的眉毛，深褐色的大翅膀；兩格（翅膀上揚／往下拍）
    S.vulture = [0, 1].map(f => sprite(60, 40, { wing: ['#6a442a', 5, 0.38], tip: ['#2e1e18', 2, 0.2], body: ['#4a3020', 4, 0.34], ruff: ['#f2eee2', 3, 0.2], head: ['#eaa2a0', 4, 0.3], beak: ['#f0c040', 3, 0.3], foot: ['#e8b030', 2, 0.3] }, (g, M) => {
      if (!f) { poly(g, [[27, 19], [20, 13], [12, 6], [3, 2], [2, 6], [5, 12], [10, 18], [17, 24], [26, 27]], 'w'); for (const [x, y] of [[3, 6], [5, 10], [8, 14], [12, 18], [16, 22]]) path(g, [[x, y], [x - 2, y + 4.5]], 2, 0.8, 'p'); }
      else { poly(g, [[27, 18], [18, 16], [9, 18], [2, 23], [1, 29], [8, 29], [15, 29], [21, 28], [27, 27]], 'w'); for (const x of [2, 6, 10, 14, 18]) path(g, [[x, 28], [x - 1, 33]], 2, 0.8, 'p'); }
      sym(g); tone(g, 'w', M.wing, 3, { strand: (x, y) => (x + y * 2) % 7 === 0 }); tone(g, 'p', M.tip, 1);
      // 腳
      for (const x of [26, 33]) { path(g, [[x, 32], [x, 36]], 1.2, 1.2, 'f'); line(g, x - 2, 38, x + 2, 38, 'f'); set(g, x - 2, 39, 'f'); set(g, x + 2, 39, 'f'); } tone(g, 'f', M.foot, 1);
      // 身體、肚子上的羽紋
      ell(g, 30, 25, 8, 10, 'y'); tone(g, 'y', M.body, 2); for (const [x, y] of [[27, 25], [32, 25], [29, 30]]) { set(g, x, y, M.body[3]); set(g, x + 1, y + 1, M.body[3]); set(g, x - 1, y + 1, M.body[3]); }
      // 白毛領（下緣一球一球）
      ell(g, 30, 17, 9, 4.2, 'r'); for (let x = 22.5; x <= 38; x += 3) ell(g, x, 20, 2, 2, 'r'); tone(g, 'r', M.ruff, 2);
      // 光頭、脖子
      spans(g, 12, 16, () => [28, 31], 'h'); ell(g, 30, 8.5, 5.6, 6.6, 'h'); tone(g, 'h', M.head, 2, { shine: (x, y) => Math.hypot(x - 27, y - 5) < 1.8 });
      // 勾嘴
      tri(g, [28, 9], [32, 9], [30, 15], 'k'); set(g, 31, 15, 'k'); tone(g, 'k', M.beak, 1); set(g, 29, 11, M.beak[0]);
      // 眼睛、眉毛
      for (const x of [26, 33]) { set(g, x, 8, M.ink[0]); set(g, x, 9, M.ink[0]); } line(g, 24, 5, 27, 7, M.head[0]); line(g, 35, 5, 32, 7, M.head[0]);
    }));

    // 蜃影：粉紫色的尖兜帽、帽裡漆黑只露兩點黃光，金鍊子掛青石，下半身散成一粒粒沙；兩格（沙粒飄動）
    S.mirage = [0, 1].map(f => sprite(44, 60, { robe: ['#d474c8', 5, 0.4], void: ['#1a0e24', 2, 0.2], eye: ['#fff2a0', 2, 0.3], gold: ['#f0c848', 2, 0.3], gem: ['#50d8c8', 2, 0.3], sand: ['#e0a868', 3, 0.32] }, (g, M) => {
      spans(g, 22, 52, y => [22 - 10 - (y - 22) * 0.22, 21 + 10 + (y - 22) * 0.22], 'r');
      ell(g, 9, 33, 4.2, 7.4, 'r'); ell(g, 35, 33, 4.2, 7.4, 'r');
      tri(g, [22, 0], [9, 20], [35, 20], 'r'); ell(g, 22, 19, 13, 10, 'r');
      tone(g, 'r', M.robe, 2, { strand: (x, y) => y > 30 && (x === 17 || x === 26), shine: (x, y) => Math.hypot(x - 15, y - 10) < 3 });
      // 帽裡的黑影和眼光
      ell(g, 22, 18.5, 8, 7.4, M.void[1]); ell(g, 22, 19.5, 6.4, 5.8, M.void[0]);
      for (const x of [18.5, 25.5]) { ell(g, x, 19.5, 1.8, 2.3, M.eye[0]); set(g, x - 0.5, 19, M.eye[1]); }
      // 金鍊子、青石
      for (let x = 15; x <= 28; x++) set(g, x, 26 + (1 - ((x + 0.5 - 22) / 7) ** 2) * 3, M.gold[1]);
      ell(g, 22, 30, 2.2, 2.4, M.gem[0]); ell(g, 22, 29.5, 1.4, 1.5, M.gem[1]); set(g, 21, 29, M.wht[0]);
      // 下半身散成沙粒
      for (let y = 40; y < 60; y++) for (let x = 0; x < 44; x++) {
        const h = hash(x, y + f * 3, 1), k = (y - 40) / 13;
        if (get(g, x, y) !== '.') { if (h < k) g[y][x] = h < k * 0.5 ? '.' : M.sand[1 + (h * 10 | 0) % 2]; }
        else if (y > 44 && x > 4 && x < 40 && h > 0.93 + (y - 44) * 0.003) set(g, x + (f ? 1 : 0), y, M.sand[(h * 100 | 0) % 3]);
      }
    }));
    // 蜃影的沙彈：金黃色的發光沙球
    S.sandbolt = glow(sprite(28, 28, { halo: ['#ffe8a0', 1], ball: ['#f0b848', 5, 0.42] }, (g, M) => {
      ell(g, 14, 14, 13.4, 13.4, M.halo[0]); ell(g, 14, 14, 9, 9, 'o');
      tone(g, 'o', M.ball, 3, { shine: (x, y) => Math.hypot(x - 11, y - 10) < 3.5, pat: (x, y) => (x * 5 + y * 3) % 9 === 0, patK: -1 });
      ell(g, 11, 10, 2, 1.6, M.wht[0]);
    }), 14, 14, 9.4, 13.4);
  }

  // ═════ 鳴雷山 ═════
  {
    const poly = (g, pts, c) => { for (let i = 1; i < pts.length - 1; i++) tri(g, pts[0], pts[i], pts[i + 1], c); };
    const sym = g => { const W = g[0].length; for (const r of g) for (let x = 0; x < W >> 1; x++) r[W - 1 - x] = r[x]; };
    const glow = (c, cx, cy, r0, r1) => {
      const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height);
      for (let y = 0; y < c.height; y++) for (let X = 0; X < c.width; X++) { const r = Math.hypot(X + 0.5 - cx, y + 0.5 - cy), i = (y * c.width + X) * 4 + 3; if (r > r1 + 0.4) d.data[i] = 0; else if (r > r0) d.data[i] = r > (r0 + r1) / 2 ? 70 : 150; }
      x.putImageData(d, 0, 0); return c;
    };

    // 雷雀：圓滾滾的藍色小鳥，頭上兩根閃電形的黃毛、兇兇的大眼睛，翅膀末端帶電（黃色）；兩格（翅膀上下拍）
    S.tbird = [0, 1].map(f => sprite(48, 36, { body: ['#3a78d8', 5, 0.4], belly: ['#d4ecff', 3, 0.2], wing: ['#2a58b8', 4, 0.36], volt: ['#ffe24a', 3, 0.3], beak: ['#f0a830', 2, 0.3] }, (g, M) => {
      if (!f) { poly(g, [[18, 15], [11, 9], [4, 2], [1, 4], [3, 10], [7, 16], [12, 21], [18, 23]], 'w'); for (const [x, y] of [[1, 4], [3, 10], [7, 16]]) { set(g, x, y, 'v'); set(g, x + 1, y, 'v'); set(g, x, y - 1, 'v'); } }
      else { poly(g, [[18, 15], [10, 17], [3, 22], [1, 28], [6, 27], [11, 25], [18, 24]], 'w'); for (const [x, y] of [[1, 27], [6, 26], [11, 24]]) { set(g, x, y, 'v'); set(g, x + 1, y, 'v'); set(g, x, y + 1, 'v'); } }
      // 腳、頭上的閃電毛
      path(g, [[21, 28], [21, 33]], 1, 1, 'v'); line(g, 19, 33, 22, 33, 'v');
      path(g, [[22, 8], [19, 5], [22, 3.5], [19, 0.5]], 1.1, 0.7, 'v');
      sym(g); tone(g, 'w', M.wing, 2, { strand: (x, y) => (x + y) % 5 === 0 }); tone(g, 'v', M.volt, 2);
      // 圓身體、白肚子
      ell(g, 24, 18, 10.5, 11, 'b'); tone(g, 'b', M.body, 3, { shine: (x, y) => Math.hypot(x - 18, y - 11) < 3 });
      ell(g, 24, 22.5, 6.5, 6, 'e'); tone(g, 'e', M.belly, 2);
      // 眼睛（兇兇的眉）、嘴
      for (const x of [19, 29]) { ell(g, x, 15, 2.8, 3, M.wht[0]); spans(g, 15, 17, () => [x + (x < 24 ? 0 : -1), x + (x < 24 ? 1 : 0)], M.ink[0]); }
      line(g, 15, 11, 21, 13, M.body[0]); line(g, 32, 11, 26, 13, M.body[0]); line(g, 16, 11, 21, 12, M.body[0]); line(g, 31, 11, 26, 12, M.body[0]);
      tri(g, [21.5, 18], [26.5, 18], [24, 21.5], 'k'); tone(g, 'k', M.beak, 1);
    }));

    // 石像兵：灰色石頭雕的武士，尖頂頭盔、T 字面罩（醒著時眼睛發橘光），右手拿長槍；
    // 0 還是石像、1–2 走路（兩腳輪流抬）、3 雙手斜握長槍要刺；guardC 是裂開的（裂縫透出岩漿光）
    const guard = (pose, cr) => sprite(44, 68, { stone: ['#9494a2', 5, 0.38], dark: ['#34343e', 2, 0.2], eye: ['#ffa830', 2, 0.32], wood: ['#8e5a2c', 3, 0.32], steel: ['#d4d8e0', 3, 0.3], tassel: ['#c83a30', 2, 0.3], lava: ['#ff8a2a', 3, 0.4], moss: ['#7a9a5a', 2, 0.3] }, (g, M) => {
      const st = pose === 0, lunge = pose === 3, lift = pose === 1 ? [3, 0] : pose === 2 ? [0, 3] : [0, 0];
      // 直立的長槍（在身體後面，手蓋在上面）
      if (!lunge) { spans(g, 7, 66, () => [35, 37], 'n'); tone(g, 'n', M.wood, 1); tri(g, [36.5, -0.5], [33.6, 7.5], [39.4, 7.5], 'm'); tone(g, 'm', M.steel, 1); ell(g, 37, 9.5, 2.6, 2, M.tassel[1]); line(g, 35, 10, 35, 13, M.tassel[0]); line(g, 38, 10, 39, 13, M.tassel[0]); }
      // 腿、靴子
      [12, 22].forEach((x0, i) => { const y1 = 62 - lift[i]; spans(g, 52, y1, () => [x0, x0 + 6], 's'); ell(g, x0 + 3.5, y1 + 2, 4.6, 2.8, 's'); });
      // 裙甲、身體、肩甲、手臂
      spans(g, 44, 52, y => [10 - (y - 44) * 0.25, 29 + (y - 44) * 0.25], 's');
      spans(g, 22, 44, () => [11, 28], 's');
      ell(g, 9.5, 27, 6, 5, 's'); ell(g, 30.5, 27, 6, 5, 's');
      if (!lunge) { spans(g, 30, 43, () => [5, 9], 's'); ell(g, 7, 45, 3.2, 3, 's'); spans(g, 30, 38, () => [31, 35], 's'); ell(g, 35.5, 40.5, 3.2, 3, 's'); }
      else { path(g, [[8, 30], [10, 38], [14, 45]], 2.6, 2.4, 's'); path(g, [[31, 30], [28, 33], [24, 31]], 2.6, 2.4, 's'); }
      // 頭盔
      ell(g, 20, 13, 9, 9.6, 's'); tri(g, [20, -0.5], [16.5, 6], [23.5, 6], 's'); spans(g, 14, 22, () => [11, 12], 's'); spans(g, 14, 22, () => [27, 28], 's');
      tone(g, 's', M.stone, 2, { pat: (x, y) => (x * 13 + y * 7) % 17 === 0, patK: -1, shine: (x, y) => Math.hypot(x - 15, y - 8) < 2.5 });
      // 盔甲的刻線：胸甲、腰帶、裙甲分片、頭盔中線
      for (let x = 12; x <= 27; x++) set(g, x, 22, M.stone[1]); line(g, 19, 23, 19, 33, M.stone[1]); line(g, 20, 23, 20, 33, M.stone[3]);
      for (const y of [34]) { line(g, 13, y, 18, y + 1, M.stone[1]); line(g, 26, y, 21, y + 1, M.stone[1]); }
      spans(g, 41, 43, () => [11, 28], M.stone[1]); spans(g, 41, 43, () => [18, 21], M.stone[3]);
      for (const x of [15, 20, 25]) line(g, x, 45, x + (x - 20) * 0.1, 52, M.stone[1]); line(g, 20, 1, 20, 8, M.stone[3]);
      // T 字面罩和眼睛
      spans(g, 12, 14, () => [13, 26], M.dark[0]); spans(g, 15, 20, () => [19, 20], M.dark[0]);
      for (const x of [14, 24]) { spans(g, 13, 13, () => [x, x + 2], st ? M.dark[1] : M.eye[1]); if (!st) set(g, x + 1, 12, M.eye[0]); }
      // 斜握的長槍（在身體前面）
      if (lunge) { line(g, 3, 63, 36, 10, M.wood[0], 3); line(g, 4, 63, 37, 10, M.wood[1], 2); line(g, 4, 63, 37, 10, M.wood[2]); tri(g, [42, 1], [33, 9], [39, 13], 'm'); tone(g, 'm', M.steel, 1); ell(g, 35.5, 13, 2.4, 2, M.tassel[1]); ell(g, 13.5, 45, 3, 3, M.stone[3]); ell(g, 24, 30.5, 3, 3, M.stone[3]); }
      // 石像時身上長青苔
      if (st) for (const [x, y] of [[6, 24], [7, 23], [8, 24], [31, 23], [32, 23], [17, 5], [12, 60], [13, 61], [25, 47]]) set(g, x, y, M.moss[(x + y) % 2]);
      // 裂縫：透出岩漿的光
      if (cr) {
        const cracks = [[[14, 24], [17, 28], [15, 32], [18, 37]], [[26, 23], [23, 27], [26, 31], [24, 35]], [[21, 4], [23, 8], [21, 11]], [[24, 53], [26, 57], [24, 61]], [[7, 31], [6, 35], [8, 38]], [[13, 46], [12, 50]]];
        for (const c of cracks) for (let i = 0; i < c.length - 1; i++) { line(g, c[i][0] + 1, c[i][1], c[i + 1][0] + 1, c[i + 1][1], M.lava[0]); line(g, c[i][0], c[i][1], c[i + 1][0], c[i + 1][1], M.lava[2]); }
      }
    });
    S.guard = [0, 1, 2, 3].map(p => guard(p, false)); S.guardC = [1, 2, 3].map(p => guard(p, true));

    // 雷球：白藍色毛茸茸的電毛球，小黑眼睛，身邊劈哩啪啦冒黃色電花；兩格（電毛和電花轉一下）
    S.ballspark = [0, 1].map(f => sprite(32, 32, { fuzz: ['#cfeaff', 4, 0.32], spark: ['#ffe040', 2, 0.3], blush: ['#9ac8f8', 1] }, (g, M) => {
      for (let i = 0; i < 14; i++) { const a = (i + f * 0.5) / 14 * 6.283; tri(g, [16 + Math.cos(a) * 12.5, 16 + Math.sin(a) * 12.5], [16 + Math.cos(a - 0.3) * 7, 16 + Math.sin(a - 0.3) * 7], [16 + Math.cos(a + 0.3) * 7, 16 + Math.sin(a + 0.3) * 7], 'b'); }
      ell(g, 16, 16, 9.4, 9.4, 'b'); tone(g, 'b', M.fuzz, 3, { shine: (x, y) => Math.hypot(x - 12, y - 11) < 3 });
      for (let k = 0; k < 4; k++) { const a = k * 1.5708 + (f ? 0.785 : 0) + 0.4, P = [10, 12.5, 14, 15.5].map((r, j) => [16 + Math.cos(a) * r + Math.cos(a + 1.57) * (j % 2 ? 1.4 : -1.4), 16 + Math.sin(a) * r + Math.sin(a + 1.57) * (j % 2 ? 1.4 : -1.4)]); for (let j = 0; j < 3; j++) line(g, P[j][0], P[j][1], P[j + 1][0], P[j + 1][1], M.spark[1]); }
      for (const x of [12, 19]) { spans(g, 14, 17, () => [x, x + 1], M.ink[0]); set(g, x, 14, M.wht[0]); }
      if (f) stamp(g, 15, 19, ['.mm.', 'mmmm', '.mm.'], { m: M.ink[0] }); else stamp(g, 15, 19, ['m..m', '.mm.'], { m: M.ink[0] });
      for (const x of [9, 22]) { set(g, x, 19, M.blush[0]); set(g, x + 1, 19, M.blush[0]); }
    }));
    // 雷雲崽：一朵圓滾滾的小烏雲，皺著眉頭、嘴角往下，底下掛著一小截閃電尾巴；0、1 平常（灰藍色）、2、3 蓄滿電（變黑、眼睛發黃光）
    S.stormlet = [0, 1, 2, 3].map(i => { const f = i % 2, dk = i >= 2; return sprite(48, 40, { cl: dk ? ['#545c80', 5, 0.34] : ['#b4c0da', 5, 0.3], eye: [dk ? '#fff27a' : '#2a2440', 1], bolt: ['#ffe24a', 2, 0.3], blush: ['#c8a8e0', 1] }, (g, M) => {
      ell(g, 13, 21 - f, 10, 8.5, 'c'); ell(g, 25, 14 + f, 12.5, 11, 'c'); ell(g, 36, 21 - f, 10, 8.5, 'c'); ell(g, 24, 24, 20, 7, 'c');
      tone(g, 'c', M.cl, 3, { shine: (x, y) => Math.hypot(x - 19, y - 8) < 4 });
      for (const s of [-1, 1]) { const x = 24 + s * 6; ell(g, x, 20, 2.2, dk ? 1.4 : 2.4, M.eye[0]); line(g, x - 3, 15 - (s < 0 ? 0 : 1) - (dk ? 0 : 0), x + 2, 16 + (s < 0 ? 1 : 0) - 1, M.ink[0]); if (!dk) set(g, x - 1, 19, M.wht[0]); } // 皺起來的眉毛
      stamp(g, 21, 25, ['.mmmm.', 'm....m'], { m: M.ink[0] });                                               // 嘴角往下
      for (const x of [13, 33]) { set(g, x, 24, M.blush[0]); set(g, x + 1, 24, M.blush[0]); }
      const B = [[24, 30], [21, 34], [25, 34], [22, 39]]; for (let k = 0; k < 3; k++) line(g, B[k][0] + (f ? 1 : 0), B[k][1], B[k + 1][0] + (f ? 1 : 0), B[k + 1][1], 'z', 2); tone(g, 'z', M.bolt, 1); // 閃電尾巴
    }); });
    // 雷球的電彈：白藍色的發光電球
    S.sparkShot = glow(sprite(28, 28, { halo: ['#a8dcff', 1], ball: ['#7ac0ff', 5, 0.45], spark: ['#fff27a', 1] }, (g, M) => {
      ell(g, 14, 14, 13.4, 13.4, M.halo[0]); ell(g, 14, 14, 9, 9, 'o'); tone(g, 'o', M.ball, 3, { shine: (x, y) => Math.hypot(x - 12, y - 12) < 4.5 });
      ell(g, 13, 13, 3.4, 3.4, M.wht[0]); line(g, 6, 15, 10, 13, M.spark[0]); line(g, 10, 13, 12, 16, M.spark[0]); line(g, 17, 18, 20, 15, M.spark[0]); line(g, 20, 15, 22, 18, M.spark[0]);
    }), 14, 14, 9.4, 13.4);
  }
})();
