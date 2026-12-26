// 機關、擺設和幾種子彈的精緻像素圖（2 倍密度）：和妖怪同一套畫法（佔位字元畫形狀 → 上明暗 → 描邊）。
// 每張圖在畫面上的大小（美術單位）和舊圖一樣，所以 world.js 的錨點不用改；這裡直接覆蓋 G.spr 裡的舊圖。
(function () {
  const { blank, get, set, ell, tri, line, tone, mats } = G.hdkit;
  const BASE = { ink: ['#1e1020', 1], wht: ['#ffffff', 1] };
  const BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // 依亮度 v（0～1）從色階（一串字元）挑一階；只在兩階交界的窄帶裡抖色
  const pk = (R, v, x, y) => { const f = Math.max(0, Math.min(1, v)) * (R.length - 1); let i = Math.floor(f); const t = Math.max(0, Math.min(1, (f - i - 0.5) * 3 + 0.5)); if (t > (BY[(y & 3) * 4 + (x & 3)] + 0.5) / 16) i++; return R[Math.min(R.length - 1, i)]; };
  const hs = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  // 方塊填色：左上亮、右下暗；o.test 裁切形狀、o.n 加雜點、o.v 整體亮度
  function box(g, x0, y0, x1, y1, R, o) {
    o = o || {};
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (o.test && !o.test(x, y)) continue;
      const v = (o.v == null ? 0.62 : o.v) - (x - x0) / Math.max(1, x1 - x0) * (o.gx == null ? 0.3 : o.gx) - (y - y0) / Math.max(1, y1 - y0) * (o.gy == null ? 0.25 : o.gy) + (o.n ? (hs(x, y, o.s || 1) - 0.5) * o.n : 0);
      set(g, x, y, pk(R, v, x, y));
    }
  }
  // 球面填色：光從左上前方來
  function ball(g, cx, cy, rx, ry, R, o) {
    o = o || {};
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, r2 = u * u + v * v; if (r2 > 1) continue;
      if (o.test && !o.test(x, y)) continue;
      const b = (-u * 0.5 - v * 0.72 + Math.sqrt(1 - r2) * 0.48) * 0.5 + 0.4 + (o.lift || 0) + (o.n ? (hs(x, y, o.s || 2) - 0.5) * o.n : 0);
      set(g, x, y, pk(R, b, x, y));
    }
  }
  // 粗線（th 點寬）
  const thick = (g, x0, y0, x1, y1, c, th) => { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2) || 1; for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; for (let i = 0; i < th; i++) for (let j = 0; j < th; j++) set(g, Math.floor(x) + i, Math.floor(y) + j, c); } };
  // 把格子畫成 canvas：o.outline=false 不描邊；o.alpha 讓某些字元半透明（半透明的點不算形狀，不會被描邊）
  function paint(g, P, o) {
    o = o || {}; const W = g[0].length, H = g.length, c = G.mk(W, H), cx = c.getContext('2d'), im = cx.createImageData(W, H), A = o.alpha || {};
    const put = (x, y, v, a) => { const i = (y * W + x) * 4; im.data[i] = v[0]; im.data[i + 1] = v[1]; im.data[i + 2] = v[2]; im.data[i + 3] = a; };
    const solid = (x, y) => { const ch = get(g, x, y); return ch !== '.' && A[ch] == null; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const ch = g[y][x]; if (ch !== '.') put(x, y, P[ch] || [255, 0, 255], A[ch] == null ? 255 : A[ch]); }
    if (o.outline !== false) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (solid(x, y)) continue; const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => solid(x + dx, y + dy)); if (!n) continue;
      const v = P[g[y + n[1]][x + n[0]]]; put(x, y, v.map((q, i) => Math.round(q * 0.25 + [22, 12, 20][i] * 0.75)), 255);
    }
    cx.putImageData(im, 0, 0); c.hd = 2; return c;
  }
  // 畫一張 w×h（像素）的圖：draw(g, M) 在格子上作畫，M 是各材質的色階（字元）；o.alpha = { 材質名: 透明度 }
  function sprite(w, h, pal, draw, o) {
    const { pal: P, M } = mats(Object.assign({}, BASE, pal)); const g = blank(w, h); draw(g, M);
    o = o || {}; const alpha = {}; if (o.alpha) for (const [name, a] of Object.entries(o.alpha)) for (const ch of M[name]) alpha[ch] = a;
    return paint(g, P, { outline: o.outline, alpha });
  }
  // 直接逐點畫（霧、閃光這種半透明的東西）：fn(x, y) 回傳 [r, g, b, a] 或 null
  function pixels(w, h, fn) {
    const c = G.mk(w, h), cx = c.getContext('2d'), im = cx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fn(x, y); if (!v) continue; const i = (y * w + x) * 4; im.data[i] = v[0]; im.data[i + 1] = v[1]; im.data[i + 2] = v[2]; im.data[i + 3] = v[3] == null ? 255 : v[3]; }
    cx.putImageData(im, 0, 0); c.hd = 2; return c;
  }
  const S = G.spr;
  const WOOD = ['#9a5a26', 6, 0.36], GOLD = ['#e0aa28', 5, 0.42], IRON = ['#646a7a', 6, 0.4], BRASS = ['#c8962e', 5, 0.42], SAND = ['#c8a070', 6, 0.36];

  // ═════ 迷宮通用的機關 ═════

  // 寶箱 48x44（[0] 關著、[1] 打開）：木板箱身、圓拱箱蓋、兩道金色鐵箍、正中間一塊金鎖片；打開時箱蓋往後掀，裡面堆著金幣
  S.chest = [0, 1].map(open => sprite(48, 44, { wood: WOOD, inner: ['#5a3418', 3, 0.24], gold: GOLD, dark: ['#1a0e08', 2, 0.12] }, (g, M) => {
    if (open) {
      box(g, 4, 2, 43, 11, M.wood, { v: 0.5, gy: 0.35, n: 0.08, s: 3 }); line(g, 5, 11, 42, 11, M.wood[0]); // 掀到後面的箱蓋
      box(g, 5, 12, 42, 15, M.inner, { v: 0.6, gy: 0.4 }); box(g, 5, 16, 42, 21, M.dark, { v: 0.4, gy: 0.3 });           // 箱子裡
      ball(g, 24, 22, 15, 6.5, M.gold, { test: (x, y) => y <= 21, lift: 0.12, n: 0.25, s: 5 });                          // 一堆金幣
      for (const [x, y] of [[15, 18], [21, 16], [28, 17], [33, 19], [24, 19]]) { set(g, x, y, M.gold[0]); set(g, x + 1, y, M.gold[0]); set(g, x, y - 1, M.gold[4]); }
      for (const [x, y] of [[18, 16], [30, 16], [25, 15]]) { set(g, x, y, M.wht[0]); set(g, x - 1, y, M.gold[4]); set(g, x + 1, y, M.gold[4]); set(g, x, y - 1, M.gold[4]); set(g, x, y + 1, M.gold[4]); }
      for (const bx of [10, 34]) for (let y = 2; y <= 11; y++) for (let i = 0; i < 4; i++) set(g, bx + i, y, M.gold[[3, 4, 2, 1][i] - (y > 8 ? 1 : 0)]);
    } else {
      ball(g, 24, 22, 20.5, 16, M.wood, { test: (x, y) => y <= 20, lift: 0.1, n: 0.1, s: 4 });                        // 圓拱箱蓋
      for (let x = 6; x <= 41; x++) { const top = 22 - 16 * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - 24) / 20.5) ** 2)); for (const k of [6, 11]) if (top + k < 18) set(g, x, Math.round(top + k), M.wood[1]); } // 箱蓋上的木板縫
    }
    box(g, 4, 21, 43, 41, M.wood, { v: 0.6, gx: 0.3, gy: 0.22, n: 0.1, s: 6 });                                       // 箱身
    for (const y of [28, 35]) for (let x = 4; x <= 43; x++) { set(g, x, y, M.wood[0]); set(g, x, y + 1, M.wood[4]); }  // 木板縫
    for (let i = 0; i < 14; i++) { const x = 6 + (hs(i, 1, 9) * 36 | 0), y = 22 + (hs(i, 2, 9) * 18 | 0); if (get(g, x, y) !== M.wood[0] && get(g, x, y) !== M.wood[4]) { set(g, x, y, M.wood[1]); set(g, x + 1, y, M.wood[1]); } } // 木紋
    box(g, 3, 19, 44, 22, M.gold, { v: 0.72, gy: 0.55, gx: 0.15 }); line(g, 3, 19, 44, 19, M.gold[4]); line(g, 3, 22, 44, 22, M.gold[0]); // 箱口的金邊
    for (const bx of [10, 34]) for (let y = open ? 19 : 0; y <= 41; y++) { if (get(g, bx, y) === '.' || get(g, bx + 3, y) === '.') continue; for (let i = 0; i < 4; i++) set(g, bx + i, y, M.gold[Math.max(0, [3, 4, 2, 1][i] - (y > 22 ? 1 : 0))]); } // 兩道鐵箍
    for (const bx of [10, 34]) for (const y of [26, 32, 38]) { set(g, bx + 1, y, M.wht[0]); set(g, bx + 2, y, M.gold[4]); set(g, bx + 1, y + 1, M.gold[0]); set(g, bx + 2, y + 1, M.gold[0]); }
    for (const x of [4, 40]) box(g, x, 38, x + 3, 41, M.gold, { v: 0.5, gy: 0.5 });                                    // 箱角的包鐵
    if (!open) {
      box(g, 19, 14, 28, 26, M.gold, { v: 0.78, gx: 0.35, gy: 0.35 }); line(g, 19, 14, 28, 14, M.gold[4]); line(g, 19, 26, 28, 26, M.gold[0]); line(g, 28, 14, 28, 26, M.gold[0]); // 鎖片
      ell(g, 23.5, 19, 1.8, 1.8, M.dark[0]); box(g, 23, 20, 24, 23, M.dark, { v: 0 }); set(g, 21, 16, M.wht[0]);
    }
  }));

  // 木閂門 48x60（野外的單向門）：兩根門柱夾著一扇尖頂木板門，中間一道鐵門閂
  S.bargate = sprite(48, 60, { wd: ['#9a6634', 6, 0.34], po: ['#6e4a2c', 5, 0.32], ir: ['#7a7e8e', 5, 0.36] }, (g, M) => {
    for (let i = 0; i < 4; i++) { // 四片木板，頂端削尖、一高一低
      const x0 = 6 + i * 9, top = 11 + (i % 2) * 3, tone0 = (hs(i, 0, 33) - 0.5) * 0.18;
      for (let y = top; y <= 55; y++) for (let x = x0; x < x0 + 9; x++) {
        const c = x - x0; if (y < top + Math.abs(c - 4) * 0.9) continue;
        if (c === 0) { set(g, x, y, M.wd[0]); continue; }
        const v = 0.66 - c * 0.04 - (y - top) / 44 * 0.25 + tone0 + (c === 1 ? 0.12 : 0) + (hs(x, y >> 2, i) < 0.12 ? -0.12 : 0);
        set(g, x, y, pk(M.wd, v, x, y));
      }
      for (const y of [19, 49]) { set(g, x0 + 4, y, M.ir[1]); set(g, x0 + 4, y - 1, M.ir[4]); } // 釘子
    }
    box(g, 0, 5, 5, 57, M.po, { v: 0.7, gx: 0.45, gy: 0.15, n: 0.08 }); box(g, 42, 5, 47, 57, M.po, { v: 0.5, gx: 0.45, gy: 0.15, n: 0.08 }); // 門柱
    for (const x of [0, 42]) { box(g, x, 2, x + 5, 5, M.po, { v: 0.85, gy: 0.5 }); }
    box(g, 2, 30, 45, 35, M.ir, { v: 0.75, gy: 0.6, gx: 0.1 }); line(g, 2, 30, 45, 30, M.ir[4]); line(g, 2, 35, 45, 35, M.ir[0]); // 門閂
    for (const x of [12, 32]) { box(g, x, 28, x + 3, 37, M.ir, { v: 0.5, gy: 0.5 }); set(g, x + 1, 32, M.wht[0]); }       // 門閂的扣環
  });

  // 石墩 48x60（推得動的方石）：平整的頂面、正面刻一圈雲紋，四角有小石釘
  S.block = sprite(48, 60, { sb: ['#8a8698', 6, 0.34], top: ['#a8a4b6', 5, 0.26], cv: ['#55516a', 1] }, (g, M) => {
    box(g, 2, 19, 45, 57, M.sb, { gx: 0.34, gy: 0.3, n: 0.08, s: 91 });
    box(g, 2, 4, 45, 19, M.top, { v: 0.78, gy: 0.22, n: 0.06, s: 92 });
    line(g, 2, 19, 45, 19, M.top[0]); line(g, 2, 20, 45, 20, M.sb[5]); line(g, 2, 4, 45, 4, M.top[4]);
    for (let i = 0; i < 260; i++) { const t = i / 260 * Math.PI * 3.3, r = 1.5 + t * 1.75, x = 24 + Math.cos(t) * r, y = 38 + Math.sin(t) * r * 0.82; set(g, x + 1, y + 1, M.sb[4]); } // 雲紋（先畫刻痕下緣的亮邊）
    for (let i = 0; i < 260; i++) { const t = i / 260 * Math.PI * 3.3, r = 1.5 + t * 1.75; set(g, 24 + Math.cos(t) * r, 38 + Math.sin(t) * r * 0.82, M.cv[0]); }
    for (const [x, y] of [[5, 23], [41, 23], [5, 53], [41, 53]]) { box(g, x, y, x + 1, y + 1, M.sb, { v: 0.95 }); set(g, x, y + 2, M.sb[1]); set(g, x + 1, y + 2, M.sb[1]); }
    for (let x = 4; x < 44; x += 7) { set(g, x + (x % 3), 57, M.sb[0]); set(g, x + (x % 3) + 1, 56, M.sb[1]); }
    for (let i = 0; i < 18; i++) set(g, 4 + hs(i, 3, 93) * 40, 6 + hs(i, 4, 93) * 11, M.top[1]);
  });

  // 石棺 48x60（古墓的棺材房）：灰褐色的石頭棺材，從上面斜看：棺蓋比棺身寬一點、蓋上刻著一道符紋，棺身前面一排雲紋；推得動
  S.coffin = sprite(48, 60, { cb: ['#7a6e64', 6, 0.32], lid: ['#968a7c', 5, 0.26], cv: ['#3e3630', 1], rune: ['#b04a3a', 1] }, (g, M) => {
    box(g, 4, 24, 43, 57, M.cb, { gx: 0.3, gy: 0.3, n: 0.1, s: 94 });
    box(g, 1, 6, 46, 24, M.lid, { v: 0.78, gy: 0.25, n: 0.07, s: 95 });
    line(g, 1, 24, 46, 24, M.lid[0]); line(g, 4, 25, 43, 25, M.cb[5]); line(g, 1, 6, 46, 6, M.lid[4]);
    for (let y = 10; y <= 20; y++) set(g, 24, y, M.cv[0]); for (const [a, b] of [[20, 12], [28, 12], [20, 18], [28, 18]]) line(g, 24, (a < 24 ? 14 : 14) + (b > 15 ? 2 : 0), a, b, M.cv[0]); // 棺蓋上的符紋
    set(g, 24, 9, M.rune[0]); set(g, 23, 10, M.rune[0]); set(g, 25, 10, M.rune[0]);
    for (let x = 8; x <= 40; x += 8) { for (let k = 0; k < 6; k++) set(g, x + Math.round(Math.cos(k) * 2), 40 + Math.round(Math.sin(k) * 2), M.cv[0]); } // 雲紋
    for (let x = 6; x < 42; x += 5) set(g, x, 56, M.cb[0]);
  });

  // 大風車 80x132（流沙古城的風車塔）：[0..3] 扇葉轉到不同角度（四片扇葉，轉 90 度就一樣，所以四張就夠）。下面是土黃色的石塔、上面一頂紅瓦尖頂，正面中間一個木頭軸心
  S.mill = [0, 1, 2, 3].map(k => sprite(80, 132, { st: ['#c8a676', 6, 0.3], rf: ['#a8503c', 5, 0.32], wd: ['#7a5432', 5, 0.3], sl: ['#ecdcb8', 5, 0.22], dk: ['#3a2a20', 1] }, (g, M) => {
    const tw = (y) => 14 + (y - 52) / 78 * 10; // 石塔的半寬：往下越來越寬
    box(g, 16, 52, 63, 130, M.st, { test: (x, y) => Math.abs(x + 0.5 - 40) <= tw(y), gx: 0.35, gy: 0.2, n: 0.12, s: 41 });
    for (let y = 60; y < 130; y += 9) for (let x = 14; x < 66; x++) if (Math.abs(x + 0.5 - 40) <= tw(y) && hs(x, y, 5) > 0.35) set(g, x, y, M.st[5]); // 石塊的縫
    for (let y = 108; y <= 130; y++) for (let x = 33; x <= 46; x++) if ((x - 39.5) ** 2 / 42 + ((y - 114) < 0 ? (y - 114) ** 2 / 36 : 0) <= 1) set(g, x, y, M.dk[0]); // 拱門
    for (const wy of [74, 92]) for (let y = wy; y < wy + 7; y++) for (let x = 38; x <= 41; x++) set(g, x, y, M.dk[0]); // 小窗
    for (let y = 24; y <= 54; y++) { const h = (y - 24) / 30 * 21; for (let x = Math.floor(40 - h); x <= Math.ceil(39 + h); x++) set(g, x, y, pk(M.rf, 0.75 - (x - 40 + h) / (2 * h + 1) * 0.5 + ((y & 3) === 0 ? -0.15 : 0), x, y)); } // 紅瓦尖頂
    const hx = 40, hy = 46;
    for (let b = 0; b < 4; b++) {
      const a = k * Math.PI / 8 + b * Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux;
      for (let r = 5; r <= 39; r += 0.5) for (let q = 1; q <= 10; q += 0.5) { // 帆布：骨架的一側
        if (r < 11 && q > 3) continue; const x = Math.round(hx + ux * r + px * q), y = Math.round(hy + uy * r + py * q);
        const lat = (Math.round(r) % 7 === 0) || Math.round(q) === 10; set(g, x, y, lat ? M.wd[1] : pk(M.sl, 0.7 - q / 24 - r / 100, x, y));
      }
      thick(g, hx, hy, hx + ux * 40, hy + uy * 40, M.wd[2], 2); // 骨架
    }
    ball(g, hx, hy, 5, 5, M.wd, { lift: 0.1 }); set(g, hx - 1, hy - 2, M.sl[0]);
  }));

  // 毒泉源頭 96x80（毒瘴洞）：[0, 1] 一圈長青苔的石頭圍著冒紫綠色毒泡的泉眼（兩張輪流，中間的毒水一鼓一鼓地往上湧）、[2] 淨化後清澈的泉眼
  S.source = [0, 1, 2].map(k => sprite(96, 80, { rk: ['#6e6a7c', 6, 0.32], ms: ['#5e8a3a', 4, 0.32], lq: k < 2 ? ['#8a48b4', 6, 0.42] : ['#4aa8d8', 6, 0.4], bb: k < 2 ? ['#b8e868', 4, 0.32] : ['#e8f8ff', 3, 0.2] }, (g, M) => {
    const cx = 48, cy = 46;
    for (let y = 0; y < 80; y++) for (let x = 0; x < 96; x++) {
      const u = (x + 0.5 - cx) / 46, v = (y + 0.5 - cy) / 32, r = u * u + v * v; if (r > 1) continue;
      if (r > 0.5) { // 石頭圈：一塊一塊的圓石，上緣長青苔
        const ang = Math.atan2(v, u), blk = Math.floor((ang + Math.PI) / (Math.PI * 2) * 14), edge = Math.abs(((ang + Math.PI) / (Math.PI * 2) * 14) % 1 - 0.5) > 0.44;
        const b = 0.78 - v * 0.35 - (r - 0.5) * 0.5 - (hs(blk, 1, 7) - 0.5) * 0.25;
        set(g, x, y, edge ? M.rk[M.rk.length - 1] : v < -0.2 && hs(Math.floor(x / 3), Math.floor(y / 3), 5) > 0.45 ? pk(M.ms, b, x, y) : pk(M.rk, b, x, y));
      } else set(g, x, y, pk(M.lq, 0.7 - v * 0.3 - r * 0.4 + Math.sin(x * 0.4 + y * 0.7 + k * 2) * 0.06, x, y)); // 泉水：中間亮、外圈暗
    }
    if (k < 2) { // 中間往上湧的毒水，一鼓一鼓
      const R = k ? 11 : 9; ball(g, cx, cy - 2, R, R * 0.75, M.lq, { lift: 0.25 }); set(g, cx - 4, cy - 6, M.bb[0]); set(g, cx - 3, cy - 6, M.bb[0]);
      const bubs = k === 0 ? [[30, 44, 3.5], [64, 50, 3], [56, 36, 2.5], [38, 54, 2]] : [[34, 38, 3], [62, 42, 3.5], [44, 54, 2.5], [60, 54, 2]];
      for (const [x0, y0, rr] of bubs) for (let y = Math.floor(y0 - rr); y <= y0 + rr; y++) for (let x = Math.floor(x0 - rr); x <= x0 + rr; x++) { const d = Math.hypot(x - x0, y - y0); if (d <= rr) set(g, x, y, d > rr - 1.2 ? M.bb[1] : (x - x0) + (y - y0) < -rr * 0.6 ? M.bb[0] : M.lq[1]); } // 毒泡（外圈亮綠、裡面透著毒水）
      for (const [x0, y0] of k ? [[40, 20], [54, 14]] : [[46, 16], [58, 24]]) ball(g, x0, y0, 2.4, 2.4, M.bb); // 飄上來的泡泡
    } else { // 淨化後：清澈的水面、幾道反光
      for (const [x0, y0, w] of [[34, 40, 10], [52, 48, 12], [44, 56, 6]]) for (let x = x0; x < x0 + w; x++) set(g, x, y0, M.bb[0]);
      for (const [x0, y0] of [[40, 34], [60, 42]]) { set(g, x0, y0, M.wht[0]); set(g, x0 + 1, y0, M.wht[0]); set(g, x0, y0 - 1, M.bb[1]); }
    }
  }));

  // 巨大毒菇 52x64（毒瘴洞的毒菇林）：一大一小兩朵長在一起，暗綠紫的菌傘、發亮的黃綠斑點，菌柄底下長滿菌絲。擋路，火燒得掉
  S.bigshroom = sprite(52, 64, { cap: ['#5a8a4a', 6, 0.4], cap2: ['#7a4a9a', 5, 0.4], spot: ['#e0f870', 3, 0.3], stem: ['#d8ccb0', 5, 0.32], gill: ['#4a3058', 3, 0.3] }, (g, M) => {
    box(g, 30, 36, 39, 60, M.stem, { v: 0.7, gx: 0.5, n: 0.15, test: (x, y) => Math.abs(x - 34.5 + (y - 48) * 0.08) < 4 + (y > 56 ? (y - 56) * 0.9 : 0) }); // 小菇的柄
    ball(g, 36, 35, 13, 8, M.cap2, { test: (x, y) => y <= 37 }); for (let x = 24; x <= 48; x++) set(g, x, 37, M.gill[1]);
    for (const [x, y, r] of [[31, 31, 1.6], [38, 29, 1.8], [44, 34, 1.4]]) ball(g, x, y, r, r * 0.8, M.spot);
    box(g, 12, 24, 25, 62, M.stem, { v: 0.72, gx: 0.5, n: 0.15, test: (x, y) => Math.abs(x - 18.5) < 5.5 + Math.sin((y - 24) / 38 * Math.PI) * 1.2 + (y > 57 ? (y - 57) * 1.1 : 0) }); // 大菇的柄
    for (let y = 26; y < 58; y += 4) set(g, 15 + (y % 3), y, M.stem[M.stem.length - 1]);
    ball(g, 19, 20, 19, 15, M.cap, { test: (x, y) => y <= 25, n: 0.12 }); // 大菇的傘
    for (let x = 1; x <= 37; x++) { set(g, x, 25, M.gill[1]); if (x % 3) set(g, x, 26, M.gill[0]); }
    for (const [x, y, r] of [[9, 15, 2.6], [19, 9, 2.4], [28, 14, 2.8], [15, 20, 1.8], [25, 21, 1.6], [4, 21, 1.4], [33, 21, 1.4]]) { ball(g, x, y, r, r * 0.85, M.spot); set(g, Math.floor(x - r * 0.4), Math.floor(y - r * 0.4), M.wht[0]); }
    for (let k = 0; k < 14; k++) { const x = 6 + Math.floor(hs(k, 1, 4) * 42), y = 59 + Math.floor(hs(k, 2, 4) * 4); set(g, x, y, M.cap[1]); set(g, x + 1, y, M.spot[2]); } // 地上的菌絲、小孢子
  });

  // 大搖桿 64x80（機關樓的齒輪環）：[環][0 往左倒、1 往右倒]。地上一個鐵齒輪底座（左環紅、右環藍的色帶），中間一根粗鐵桿，頂上一顆圓頭
  S.lever = [0, 1].map(ring => [0, 1].map(st => sprite(64, 80, { ir: IRON, br: BRASS, rc: ring ? ['#3a86e0', 5, 0.4] : ['#e0503a', 5, 0.4] }, (g, M) => {
    const cx = 32, cy = 64;
    for (let y = 44; y < 80; y++) for (let x = 0; x < 64; x++) { // 齒輪底座：一圈齒、上面一圈色帶
      const u = (x + 0.5 - cx) / 28, v = (y + 0.5 - cy) / 13, r = Math.hypot(u, v), ang = Math.atan2(v, u), tooth = Math.cos(ang * 12) > 0.3 ? 1.12 : 1;
      if (r > tooth) continue;
      if (r > 1) set(g, x, y, M.ir[1]);
      else if (r > 0.82) set(g, x, y, pk(M.ir, 0.62 - v * 0.3, x, y));
      else if (r > 0.62) set(g, x, y, pk(M.rc, 0.6 - v * 0.35, x, y));
      else set(g, x, y, pk(M.ir, 0.45 - v * 0.25, x, y));
    }
    const sx = st ? 1 : -1, tx = cx + sx * 20, ty = 14; // 鐵桿：從底座中間斜斜往上
    for (let k = 0; k <= 60; k++) { const t = k / 60, x = cx + (tx - cx) * t, y = cy - 2 + (ty - cy + 2) * t; for (let w = -2.5; w <= 2.5; w += 0.5) set(g, Math.floor(x + w), Math.floor(y), pk(M.ir, 0.62 - w * 0.12, x, y)); }
    ball(g, cx, cy - 2, 7, 5, M.br, { lift: 0.1 }); // 轉軸
    ball(g, tx, ty, 8, 8, M.rc, { lift: 0.15 }); set(g, tx - 3, ty - 4, M.wht[0]); set(g, tx - 2, ty - 4, M.wht[0]); // 圓頭
  })));

  // 踩板 44x44：[light|heavy][0 浮起、1 踩下去]。綠玉踩板踩一下就卡住；紅銅重踩板要一直壓著（四角有鉚釘）
  S.plate = {};
  for (const [k, col] of [['light', '#4fa884'], ['heavy', '#b0583a']]) S.plate[k] = [0, 1].map(dn => sprite(44, 44, { pl: [col, 6, 0.38], rim: ['#5e5a6c', 5, 0.28], rv: ['#f0c890', 1], rvd: ['#6a3a2a', 1] }, (g, M) => {
    box(g, 0, 0, 43, 43, M.rim, { v: 0.5, gx: 0.2, gy: 0.2, n: 0.08 });                                                  // 地上挖出來的方框
    line(g, 0, 43, 43, 43, M.rim[0]); line(g, 43, 0, 43, 43, M.rim[0]);
    if (dn) {
      box(g, 4, 6, 39, 39, M.rim, { v: 0.1 }); box(g, 6, 8, 38, 38, M.pl, { v: 0.42, gx: 0.18, gy: 0.18, n: 0.06 });     // 凹下去：上緣、左緣有一道影子
    } else {
      box(g, 4, 2, 39, 35, M.pl, { v: 0.74, gx: 0.2, gy: 0.2, n: 0.06 }); box(g, 4, 36, 39, 39, M.pl, { v: 0.22, gy: 0.3 }); // 浮起：頂面＋正面
      line(g, 4, 2, 39, 2, M.pl[5]); line(g, 4, 2, 4, 35, M.pl[5]);
    }
    const cx = 22, cy = dn ? 23 : 18, R = dn ? 1 : 3;
    for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) { const d = Math.hypot(x + 0.5, y + 0.5); if (d > 4.5 && d < 6.8) set(g, cx + x, cy + y, M.pl[R + (x + y < 0 ? 1 : -1)]); }
    for (const [x, y] of [[0, -2], [-2, 0], [2, 0], [0, 2], [0, 0]]) set(g, cx + x, cy + y, M.pl[R + 1]);                // 圓紋中間一朵小花
    if (k === 'heavy') for (const [x, y] of [[8, 6], [34, 6], [8, 30], [34, 30]]) { const yy = y + (dn ? 5 : 0), xx = x + (dn ? 1 : 0); box(g, xx, yy, xx + 1, yy + 1, dn ? M.rvd : M.rv, { v: 1 }); if (!dn) set(g, xx + 1, yy + 2, M.pl[1]); }
  }, { outline: false }));

  // 竹刺 28x52（青竹妖從地下冒出來的尖竹，畫的時候從上往下露出）：削尖的竹子，一節一節，底下一圈翻起的泥土
  S.spike = sprite(28, 52, { bb: ['#5aa83a', 6, 0.42], tip: ['#f4f0d0', 3, 0.16], dirt: ['#6e4c30', 4, 0.3] }, (g, M) => {
    for (let y = 0; y <= 49; y++) {
      const hw = y < 16 ? 0.6 + y * 0.42 : 7.2, x0 = Math.round(14 - hw), x1 = Math.round(13 + hw);
      for (let x = x0; x <= x1; x++) {
        const u = (x - x0) / Math.max(1, x1 - x0);
        if (y < 7 + u * 3) { set(g, x, y, pk(M.tip, 0.9 - u * 0.7, x, y)); continue; }                                  // 斜斜削開的切口
        const node = y > 16 && (y - 9) % 18 < 2 ? ((y - 9) % 18 === 0 ? -0.35 : 0.2) : 0;
        set(g, x, y, pk(M.bb, 0.82 - u * 0.62 + node + (u > 0.18 && u < 0.3 ? 0.12 : 0), x, y));
      }
    }
    ell(g, 14, 50, 12.5, 2.6, '@'); tone(g, '@', M.dirt, 2);                                                            // 翻起來的泥土
    for (const [x, y] of [[4, 49], [22, 49], [9, 51], [19, 51]]) set(g, x, y, M.dirt[0]);
  });

  // 燭台 40x60（U 沒點、V 點著兩格火）：石柱上頂著青銅火盆，盆裡一層炭
  const flame = (g, x, y, h, w, f, M) => { // 一撮往上竄的火：外紅、中橘、裡面黃白
    for (let j = 0; j < h; j++) { const k = j / h, half = Math.max(0, (w / 2) * (1 - k * k)), ox = Math.round(Math.sin((j + f * 3) * 0.45) * k * 3); for (let i = -Math.ceil(half); i <= Math.ceil(half); i++) { if (Math.abs(i) > half + 0.3) continue; const a = Math.abs(i) / Math.max(0.5, half); set(g, x + i + ox, y - j, a < 0.4 && k < 0.75 ? M.fl[3] : a < 0.75 ? M.fl[2] : k > 0.7 ? M.fl[0] : M.fl[1]); } }
  };
  const brazier = lit => f => sprite(40, 60, { st: ['#8a8a96', 6, 0.36], stb: ['#7a7a86', 4, 0.3], br: ['#8a6a3a', 6, 0.42], coal: ['#2a1a14', 3, 0.14], fl: ['#e8401a', 1], fl2: ['#ff8a2a', 1], fl3: ['#ffc040', 1], fl4: ['#fff4b0', 1] }, (g, M0) => {
    const M = Object.assign({}, M0, { fl: M0.fl + M0.fl2 + M0.fl3 + M0.fl4 });
    box(g, 11, 36, 28, 55, M.st, { gx: 0.45, n: 0.08, s: 41 }); line(g, 11, 41, 28, 41, M.st[1]); line(g, 11, 42, 28, 42, M.st[4]); // 石柱
    box(g, 6, 54, 33, 59, M.stb, { v: 0.72, gy: 0.5 }); line(g, 6, 54, 33, 54, M.stb[3]);
    box(g, 16, 32, 23, 37, M.br, { v: 0.35 });                                                                          // 火盆的腳
    ball(g, 20, 27, 16, 9, M.br, { test: (x, y) => y >= 27, lift: 0.05 });                                             // 火盆
    for (let x = 6; x <= 34; x += 4) { set(g, x, 31, M.br[1]); set(g, x + 1, 31, M.br[5]); }                            // 盆上一圈花紋
    ell(g, 20, 27, 16.5, 4.4, '@'); tone(g, '@', M.br, 4); ell(g, 20, 27, 13.5, 3, M.coal[0]);                           // 盆口、炭
    for (let i = 0; i < 9; i++) set(g, 9 + hs(i, 1, 42) * 22, 26 + hs(i, 2, 42) * 3, lit ? M.fl3[0] : M.coal[2]);
    if (lit) { flame(g, 20, 27, 24, 16, f, M); flame(g, 13, 27, 12, 7, f + 1, M); flame(g, 27, 27, 13, 7, f + 2, M); }
  });
  S.brazierU = brazier(false)(0); S.brazierV = [0, 1].map(brazier(true));

  // ═════ 荒墳坡、古墓 ═════

  // 陰氣 48x60（兩格）：一團黑紫色、會翻滾的霧，偶爾閃過紫色的光點（長明燈的強光驅散得了）
  const MI = G.ramp('#3a2a52', 6, 0.3).concat([G.rgb('#6a4a9a')]);
  S.miasma = [0, 1].map(f => pixels(48, 60, (x, y) => {
    const n = G.vnoise(x / 10 + f * 1.7, y / 10 - f * 0.9, 21) * 0.82 + G.vnoise(x / 4 + f, y / 4 - f * 0.5, 23) * 0.18, e = Math.min(x, 47 - x, y, 59 - y) / 2;
    const s = n + e * 0.07; if (s < 0.53) return null;
    if (s < 0.56) return MI[1].concat(120);                                                                               // 霧的邊緣淡淡的
    if (n > 0.8 && hs(x, y, f + 1) < 0.06) return G.rgb('#c098ff').concat(255);
    return G.pick(MI, n * 0.95 - y / 130 + (G.vnoise(x / 3, y / 3 + f * 2, 25) - 0.5) * 0.2, x, y).concat(n > 0.7 ? 245 : 205);
  }));

  // 墓門的石板 48x52：蓋住往下的石階，刻著格紋，正中間貼一張畫著紅字的黃符
  S.slab = sprite(48, 52, { sl: ['#7a7a8a', 6, 0.36], pap: ['#e0c050', 4, 0.26], red: ['#c0302a', 3, 0.3], moss: ['#5a7a4a', 3, 0.3] }, (g, M) => {
    box(g, 2, 6, 45, 49, M.sl, { gx: 0.35, n: 0.12, s: 31 });
    box(g, 0, 0, 47, 7, M.sl, { v: 0.82, gy: 0.4 }); line(g, 0, 7, 47, 7, M.sl[0]); line(g, 0, 0, 47, 0, M.sl[5]);
    for (let y = 12; y <= 44; y++) { set(g, 24, y, M.sl[0]); set(g, 25, y, M.sl[4]); }                                   // 刻紋
    for (const y of [18, 26, 34, 42]) for (let x = 8; x <= 39; x++) { set(g, x, y, M.sl[0]); set(g, x, y + 1, M.sl[4]); }
    box(g, 19, 11, 29, 39, M.pap, { v: 0.78, gx: 0.3, gy: 0.15 }); tri(g, [19, 39], [29, 39], [24, 43], '@'); tone(g, '@', M.pap, 1); // 黃符
    line(g, 19, 11, 29, 11, M.pap[3]); line(g, 29, 11, 29, 39, M.pap[0]);
    ell(g, 24.5, 16, 3, 3, M.red[1]); ell(g, 24.5, 16, 1.6, 1.6, M.pap[2]);                                              // 紅字
    for (let y = 20; y <= 36; y++) set(g, 24 + (y % 6 < 3 ? 0 : 1), y, M.red[1]);
    for (const y of [22, 28, 33]) { line(g, 21, y, 27, y, M.red[1]); set(g, 27, y + 1, M.red[0]); }
    line(g, 21, 25, 22, 27, M.red[2]); line(g, 28, 30, 27, 32, M.red[2]);
    for (let i = 0; i < 16; i++) { const x = hs(i, 1, 34) < 0.5 ? 3 + hs(i, 2, 34) * 8 : 37 + hs(i, 2, 34) * 8, y = 40 + hs(i, 3, 34) * 9; set(g, x, y, M.moss[(hs(i, 4, 34) * 3) | 0]); } // 角落的青苔
    line(g, 9, 9, 13, 14, M.sl[0]); line(g, 13, 14, 12, 17, M.sl[0]);                                                     // 裂縫
  });

  // ═════ 蜃氣沙漠、流沙古城 ═════

  // 守門石獸 60x72（[0] 平常、[1] 眼睛發光：看見人了）：砂岩雕的石獸，蹲坐在石台上，一頭捲捲的鬃毛、張開的大嘴
  S.sentry = [0, 1].map(glow => sprite(60, 72, { sst: SAND, mouth: ['#2a1a14', 2, 0.14], tooth: ['#f0e0c0', 1], eye: glow ? ['#ff6a30', 1] : ['#3a2a20', 1], eye2: glow ? ['#ffe060', 1] : ['#5a4430', 1] }, (g, M) => {
    box(g, 6, 52, 53, 71, M.sst, { v: 0.55, gx: 0.4, n: 0.1, s: 61 }); box(g, 2, 48, 57, 53, M.sst, { v: 0.85, gy: 0.4, n: 0.05 }); // 石台
    line(g, 2, 48, 57, 48, M.sst[5]); for (let x = 8; x <= 51; x++) { set(g, x, 59, M.sst[1]); set(g, x, 60, M.sst[4]); }
    for (let x = 10; x <= 50; x += 10) for (let y = 61; y <= 70; y++) set(g, x, y, M.sst[1]);
    ball(g, 30, 40, 20, 14, M.sst, { test: (x, y) => y <= 49, lift: 0.04, n: 0.08, s: 62 });                           // 身體
    for (const x of [16, 44]) { box(g, x - 5, 38, x + 5, 49, M.sst, { v: 0.78, n: 0.06 }); for (let i = 0; i < 3; i++) line(g, x - 3 + i * 3, 46, x - 3 + i * 3, 49, M.sst[0]); } // 前爪
    for (let k = 0; k < 11; k++) { const ang = Math.PI * (0.9 + k * 0.12), cx = 30 + Math.cos(ang) * 19, cy = 22 + Math.sin(ang) * 17; ball(g, cx, cy, 5, 5, M.sst, { lift: 0.02, n: 0.06 }); set(g, cx, cy, M.sst[1]); set(g, cx + 1, cy, M.sst[1]); set(g, cx + 1, cy - 1, M.sst[2]); } // 鬃毛（一個個小捲）
    ball(g, 30, 22, 14, 13, M.sst, { lift: 0.16, n: 0.06, s: 63 });                                                    // 頭
    for (const ex of [20, 35]) { line(g, ex - 1, 14, ex + 6, 15, M.sst[1]); box(g, ex, 17, ex + 5, 21, M.eye, { v: 0 }); set(g, ex + 2, 18, M.eye2[0]); set(g, ex + 3, 18, M.eye2[0]); set(g, ex + 2, 19, M.eye2[0]); } // 眉、眼睛
    ball(g, 30, 25, 4, 2.6, M.sst, { lift: 0.3 }); set(g, 28, 26, M.mouth[0]); set(g, 32, 26, M.mouth[0]);             // 鼻子
    ell(g, 30.5, 31.5, 7, 4.2, M.mouth[1]); ell(g, 30.5, 32.5, 5, 2.6, M.mouth[0]);                                     // 張開的大嘴
    for (const x of [25, 35]) { set(g, x, 29, M.tooth[0]); set(g, x + 1, 29, M.tooth[0]); set(g, x, 30, M.tooth[0]); set(g, x + 1, 30, M.tooth[0]); set(g, x + (x < 30 ? 1 : 0), 31, M.tooth[0]); }
    for (let x = 27; x <= 34; x += 2) set(g, x, 35, M.tooth[0]);
    if (glow) for (const ex of [20, 35]) { set(g, ex - 1, 18, M.eye[0]); set(g, ex + 6, 18, M.eye[0]); }
  }));

  // 仙人掌 44x68（兩種：一隻手臂、頂上一朵小花／兩隻手臂）：一條條直稜，稜上長著白刺
  S.cactus = [0, 1].map(v => sprite(44, 68, { cg: ['#5a9a48', 6, 0.42], sp: ['#f4f2d8', 1], fl: ['#ff7aa0', 4, 0.32], fc: ['#ffe066', 1] }, (g, M) => {
    const col = (x0, y0, w, h) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        const u = (x + 0.5 - x0) / w; if (y < y0 + w / 2 && Math.hypot(u - 0.5, (y + 0.5 - y0 - w / 2) / w) > 0.5) continue;
        const rib = (x - x0) % 4; set(g, x, y, pk(M.cg, 0.82 - u * 0.62 + (rib === 1 ? 0.12 : rib === 3 ? -0.14 : 0), x, y));
      }
      for (let y = y0 + 3; y < y0 + h - 2; y += 5) for (let x = x0 + 3; x < x0 + w - 1; x += 4) { set(g, x, y + ((x >> 2) & 1) * 2, M.sp[0]); set(g, x + 1, y + ((x >> 2) & 1) * 2 - 1, M.sp[0]); } // 白刺
    };
    const arm = (x0, y0, x1, y1) => box(g, x0, y0, x1, y1, M.cg, { v: 0.62, gx: 0.2, gy: 0.5 });
    if (v) { col(4, 20, 8, 20); arm(8, 36, 17, 41); col(32, 12, 8, 24); arm(26, 30, 33, 35); }
    else { col(30, 24, 8, 18); arm(26, 36, 31, 41); }
    col(16, 6, 12, 62);
    if (!v) { for (let i = 0; i < 5; i++) { const a = i * 1.257 - 1.57; ell(g, 22 + Math.cos(a) * 3, 5 + Math.sin(a) * 2.4, 2.4, 1.9, '@'); } tone(g, '@', M.fl, 2); ell(g, 22, 5, 1.6, 1.4, M.fc[0]); } // 頂上一朵小花
  }));

  // 斷掉的石柱 36x72（兩種斷法）：古城遺跡，砂岩、有直溝紋，底下一塊方石座
  S.pillar = [0, 1].map(v => sprite(36, 72, { sst: SAND }, (g, M) => {
    const top = v ? 18 : 8;
    for (let y = top; y < 62; y++) for (let x = 6; x <= 29; x++) {
      const jag = (hs(x >> 1, v, 81) * 10) | 0; if (y < top + jag) continue;
      const fl = (x - 6) % 6, edge = y < top + jag + 2;
      set(g, x, y, pk(M.sst, 0.8 - (x - 6) / 23 * 0.5 + (fl === 0 ? -0.2 : fl === 1 ? 0.12 : 0) + (edge ? 0.22 : 0) + (hs(x, y, 82) - 0.5) * 0.08, x, y));
    }
    box(g, 4, 56, 31, 61, M.sst, { v: 0.7, gy: 0.6 }); line(g, 4, 56, 31, 56, M.sst[5]);                             // 柱腳的圓環
    box(g, 2, 62, 33, 71, M.sst, { v: 0.78, gy: 0.5, n: 0.08 }); line(g, 2, 62, 33, 62, M.sst[5]);                    // 方石座
    for (const [x0, y0, x1, y1] of [[12, 36, 15, 40], [15, 40, 13, 44], [22, 48, 20, 52]]) line(g, x0, y0, x1, y1, M.sst[0]);
  }));

  // ═════ 鳴雷山、雷音塔 ═════
  const CU = ['#c08040', 6, 0.42], CUG = ['#5a9a8a', 6, 0.4], STN = ['#8a8c94', 5, 0.38];

  // 雷樁 32x68（[0] 沒電：銅柱生了一層銅綠；[1][2] 充飽電：頂上的銅球發出藍白色的光、冒電花）
  S.post = [[false, 0], [true, 0], [true, 1]].map(([on, f]) => sprite(32, 68, { p: on ? CU : CUG, stn: STN, gl: ['#6aa8ff', 5, 0.5], z1: ['#fff6a0', 1], z2: ['#8ad8ff', 1] }, (g, M) => {
    box(g, 4, 54, 27, 67, M.stn, { v: 0.72, n: 0.08, s: 71 }); line(g, 4, 54, 27, 54, M.stn[4]); line(g, 4, 60, 27, 60, M.stn[1]);
    for (let y = 16; y < 55; y++) for (let x = 12; x <= 19; x++) set(g, x, y, pk(M.p, 0.84 - (x - 12) * 0.09 + (hs(x, y, 72) < (on ? 0 : 0.08) ? -0.25 : 0), x, y));
    for (const y of [24, 34, 44]) { box(g, 10, y, 21, y + 3, M.p, { v: 0.82, gy: 0.7 }); line(g, 10, y + 3, 21, y + 3, M.p[0]); }  // 纏在柱子上的銅環
    if (on) {
      ball(g, 15.5, 10, 8.6, 8.6, M.gl, { lift: 0.25 }); ell(g, 13, 7.5, 2.6, 2.6, M.wht[0]);
      for (let i = 0; i < 5; i++) { const a = i * 1.26 + f * 0.6, b = a + 0.3, c = a + 0.12; const p0 = [15.5 + Math.cos(a) * 10, 10 + Math.sin(a) * 10], p1 = [15.5 + Math.cos(c) * 13, 10 + Math.sin(c) * 12 + 1.5], p2 = [15.5 + Math.cos(b) * 15.5, 10 + Math.sin(b) * 14]; line(g, p0[0], p0[1], p1[0], p1[1], i & 1 ? M.z1[0] : M.z2[0]); line(g, p1[0], p1[1], p2[0], p2[1], i & 1 ? M.z1[0] : M.z2[0]); }
    } else { ball(g, 15.5, 10, 8, 8, M.p, { lift: 0.2 }); for (const [x, y] of [[12, 12], [18, 8], [16, 14]]) { set(g, x, y, M.p[1]); set(g, x + 1, y, M.p[1]); } }
  }));

  // 雷門 48x60（兩格：銅條之間偶爾閃過電花）：石門框、一根根銅條、中間一面刻著閃電的金牌
  S.tgate = [0, 1].map(f => sprite(48, 60, { bg: ['#1a1626', 2, 0.1], cu: CU, stn: STN, gold: GOLD, bolt: ['#5a3a10', 1], z1: ['#fff6a0', 1], z2: ['#8ad8ff', 1] }, (g, M) => {
    box(g, 8, 10, 39, 59, M.bg, { v: 0.6, gy: 0.8 });
    for (const x of [10, 18, 26, 34]) for (let y = 10; y < 60; y++) for (let i = 0; i < 4; i++) set(g, x + i, y, M.cu[[4, 5, 3, 1][i] - (y > 50 ? 1 : 0)]);
    box(g, 0, 0, 47, 10, M.stn, { v: 0.85, gy: 0.4, n: 0.08 }); line(g, 0, 10, 47, 10, M.stn[0]);
    box(g, 0, 10, 7, 59, M.stn, { v: 0.72, gx: 0.4, n: 0.08 }); box(g, 40, 10, 47, 59, M.stn, { v: 0.5, gx: 0.4, n: 0.08 });
    for (const y of [22, 34, 46]) { line(g, 0, y, 7, y, M.stn[0]); line(g, 40, y, 47, y, M.stn[0]); }
    for (let x = 6; x < 44; x += 12) line(g, x, 0, x, 9, M.stn[1]);
    ball(g, 24, 30, 10.5, 10.5, M.gold, { lift: 0.15 }); ell(g, 24, 30, 8, 8, '@'); tone(g, '@', M.gold, 3);           // 金牌
    thick(g, 28, 22, 21, 30, M.bolt[0], 2); thick(g, 21, 30, 27, 30, M.bolt[0], 2); thick(g, 27, 30, 20, 38, M.bolt[0], 2); // 閃電
    if (f) for (const [x, y] of [[14, 16], [30, 44], [22, 52], [14, 44], [30, 16]]) { line(g, x, y, x + 2, y + 2, M.z1[0]); line(g, x + 2, y + 2, x + 1, y + 4, M.z2[0]); set(g, x + 3, y + 1, M.z1[0]); }
  }));

  // 插在地上的雷令旗 30x60：黃色三角旗、紅邊，中間一道紅色閃電；旗桿頂端一顆金珠
  S.flagPlant = sprite(30, 60, { wood: WOOD, gold: GOLD, yl: ['#f0c830', 5, 0.32], red: ['#d0362c', 4, 0.36] }, (g, M) => {
    for (let y = 3; y < 60; y++) for (let i = 0; i < 4; i++) set(g, 4 + i, y, M.wood[[4, 3, 2, 1][i]]);
    ball(g, 5.5, 3, 3.4, 3.4, M.gold, { lift: 0.2 });
    const y0 = 5, fh = 17;
    for (let y = y0; y <= y0 + fh * 2; y++) {
      const ww = Math.round(21 * (1 - Math.abs(y - y0 - fh) / (fh + 0.6)));
      for (let x = 8; x < 8 + ww; x++) { const edge = x >= 8 + ww - 2 || y <= y0 + 1 || y >= y0 + fh * 2 - 1; set(g, x, y, edge ? M.red[2] : pk(M.yl, 0.8 - (x - 8) / 34 + (Math.sin((x - 8) * 0.5) > 0.6 ? -0.12 : 0), x, y)); }
    }
    const mx = 14, my = y0 + fh; thick(g, mx + 5, my - 7, mx, my, M.red[1], 2); thick(g, mx, my, mx + 6, my, M.red[1], 2); thick(g, mx + 6, my, mx + 1, my + 7, M.red[1], 2);
  });

  // ═════ 幽影沼澤、毒瘴洞 ═════

  // 毒瘴 48x60（兩格）：一團黃綠色夾著紫色的毒霧，裡面冒著小泡泡（淨瓶的水化得掉）
  const TX = G.ramp('#7a9a3a', 6, 0.36), PUR = G.ramp('#8a4ab0', 5, 0.42);
  S.toxic = [0, 1].map(f => pixels(48, 60, (x, y) => {
    const n = G.vnoise(x / 10 + f * 1.7, y / 10 - f * 0.9, 27) * 0.82 + G.vnoise(x / 4 - f, y / 4 + f * 0.5, 28) * 0.18, e = Math.min(x, 47 - x, y, 59 - y) / 2;
    const s = n + e * 0.07; if (s < 0.53) return null;
    if (s < 0.56) return TX[1].concat(120);
    for (let i = 0; i < 6; i++) { const bx = 8 + hs(i, f, 29) * 32, by = 10 + hs(i, 3, 29) * 40, r = 1.6 + hs(i, 4, 29) * 1.6, d = Math.hypot(x + 0.5 - bx, y + 0.5 - by); if (n > 0.62 && d < r + 0.6) return d > r - 0.7 ? G.rgb('#e8ff90').concat(255) : (d < 1 ? G.rgb('#ffffff').concat(255) : null); } // 小泡泡
    return G.pick(n > 0.76 ? PUR : TX, n * 0.95 - y / 150 + (G.vnoise(x / 3, y / 3 - f * 2, 26) - 0.5) * 0.2, x, y).concat(n > 0.7 ? 240 : 195);
  }));

  // ═════ 千機城、機關樓 ═════

  // 地刺機關 48x48（三格）：[0] 收起來的鐵板（一排排小洞）、[1] 快冒出來了（洞裡發紅光）、[2] 尖刺冒出來
  S.trap = [0, 1, 2].map(s => sprite(48, 48, { ir: IRON, brass: BRASS, kd: ['#1c1420', 1], hot: ['#ff5a3a', 1], hot2: ['#ffd0a0', 1], glow: ['#ff7a4a', 1] }, (g, M) => {
    box(g, 2, 4, 45, 45, M.ir, { v: 0.52, gx: 0.16, gy: 0.2, n: 0.06 }); line(g, 2, 4, 45, 4, M.ir[4]); line(g, 2, 5, 45, 5, M.ir[3]); line(g, 2, 45, 45, 45, M.ir[0]);
    for (let x = 6; x <= 41; x++) { set(g, x, 8, M.ir[1]); set(g, x, 41, M.ir[3]); } for (let y = 8; y <= 41; y++) { set(g, 6, y, M.ir[1]); set(g, 41, y, M.ir[3]); } // 鐵板上的凹框
    for (const [x, y] of [[3, 5], [42, 5], [3, 42], [42, 42]]) { box(g, x, y, x + 2, y + 2, M.brass, { v: 0.8, gy: 0.6 }); }
    for (const [x, y] of [[12, 14], [24, 14], [36, 14], [18, 24], [30, 24], [12, 34], [24, 34], [36, 34]]) {
      if (s === 2) {
        tri(g, [x - 3.5, y + 3], [x + 0.5, y - 12], [x + 4.5, y + 3], '@'); tone(g, '@', M.ir, 4);
        for (let k = 0; k < 13; k++) set(g, x, y + 2 - k, k > 10 ? M.wht[0] : M.ir[k > 6 ? 5 : 4]);
        for (let k = 0; k < 4; k++) set(g, x - 3 + k, y + 3, M.ir[0]);
      } else {
        if (s) for (let j = -3; j <= 3; j++) for (let i = -4; i <= 4; i++) if ((i / 4.2) ** 2 + (j / 3.1) ** 2 <= 1) set(g, x + i, y + j + 1, M.glow[0]);
        ell(g, x + 0.5, y + 1, 2.4, 1.7, s ? M.hot[0] : M.kd[0]); line(g, x - 1, y + 3, x + 2, y + 3, M.ir[4]);
        if (s) { set(g, x, y + 1, M.hot2[0]); set(g, x + 1, y + 1, M.hot2[0]); }
      }
    }
  }, { outline: false }));

  // 刀輪閘 48x60（兩格動畫）：鐵框裡卡著兩片一直轉的鋸齒刀輪（乾坤圈卡得住）
  const saw = (g, cx, cy, r, n, rot, R) => {
    for (let y = Math.floor(cy - r - 4); y <= Math.ceil(cy + r + 4); y++) for (let x = Math.floor(cx - r - 4); x <= Math.ceil(cx + r + 4); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy), a = (Math.atan2(dy, dx) - rot) / (Math.PI * 2) * n, fr = a - Math.floor(a);
      const tooth = fr < 0.7 ? 3.6 * fr / 0.7 : 3.6 * (1 - fr) / 0.3;                                                    // 斜斜的鋸齒
      if (d > r + tooth) continue;
      const groove = Math.abs(d - r * 0.62) < 0.8;
      set(g, x, y, pk(R, 0.78 - (dx + dy) / (r * 4) - (d > r ? 0.18 : 0) - (groove ? 0.35 : 0) + (d > r && fr > 0.55 && fr < 0.7 ? 0.3 : 0), x, y));
    }
  };
  S.gearblade = [0, 1].map(f => sprite(48, 60, { ir: IRON, saw: ['#a8b0c0', 6, 0.5], brass: BRASS }, (g, M) => {
    box(g, 2, 4, 45, 59, M.ir, { v: 0.46, n: 0.06 }); box(g, 6, 8, 41, 55, M.ir, { v: 0.16, gx: 0.1, gy: 0.1 }); line(g, 2, 4, 45, 4, M.ir[4]);
    for (const y of [6, 56]) for (const x of [6, 39]) box(g, x, y, x + 2, y + 1, M.brass, { v: 0.8 });
    saw(g, 24, 20, 12.5, 10, f * 0.31, M.saw); saw(g, 24, 44, 12.5, 10, -f * 0.31 + 0.16, M.saw);
    for (const cy of [20, 44]) { ball(g, 24, cy, 4, 4, M.brass, { lift: 0.2 }); set(g, 24, cy, M.ir[0]); set(g, 23, cy - 1, M.wht[0]); }
  }));

  // 木箱 48x52：木板箱，兩道交叉的斜撐，四邊包鐵
  S.crate = sprite(48, 52, { pine: ['#c48a4a', 6, 0.36], ir: IRON }, (g, M) => {
    box(g, 4, 10, 43, 47, M.pine, { gx: 0.3, gy: 0.3, n: 0.08, s: 77 }); box(g, 4, 4, 43, 11, M.pine, { v: 0.88, gy: 0.3, n: 0.05 }); // 正面、頂面
    for (const y of [20, 30, 40]) for (let x = 4; x <= 43; x++) { set(g, x, y, M.pine[0]); set(g, x, y + 1, M.pine[4]); }
    for (let i = 0; i <= 40; i++) { const t = i / 40; for (const [x0, y0, x1, y1] of [[7, 13, 40, 45], [7, 45, 40, 13]]) { const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; set(g, x, y - 1, M.pine[5]); set(g, x, y, M.pine[2]); set(g, x, y + 1, M.pine[2]); set(g, x, y + 2, M.pine[0]); } } // 斜撐
    for (const x of [4, 42]) box(g, x, 4, x + 1, 47, M.ir, { v: 0.7, gx: 0.6 }); line(g, 4, 4, 43, 4, M.ir[4]); line(g, 4, 11, 43, 11, M.ir[2]); box(g, 4, 46, 43, 47, M.ir, { v: 0.3 });
    for (const [x, y] of [[8, 14], [39, 14], [8, 43], [39, 43]]) { set(g, x, y, M.ir[4]); set(g, x, y + 1, M.ir[0]); }
  });

  // 竹筍 40x48（竹林地窖）：從土裡冒出來的尖錐，一層層交錯包著的褐色筍殼（帶深色斑點），尖端泛黃綠；底下一小堆土
  const shootArt = (g, M) => {
    for (let y = 40; y <= 46; y++) for (let x = 6; x <= 33; x++) { const u = (x - 19.5) / 14, v = (y - 43.5) / 3.6; if (u * u + v * v <= 1) set(g, x, y, pk(M.dirt, 0.62 - u * 0.25 - v * 0.15 + (hs(x, y, 5) - 0.5) * 0.2, x, y)); }
    for (let y = 5; y <= 42; y++) {
      const t = (y - 5) / 37, hw = 1.2 + Math.pow(t, 0.8) * 11.5, band = Math.floor((y - 5 + 2) / 7), bp = ((y - 5 + 2) % 7) / 7, side = band % 2 ? 1 : -1;
      for (let x = Math.floor(19.5 - hw); x <= Math.ceil(19.5 + hw); x++) {
        const u = (x + 0.5 - 19.5) / hw; if (Math.abs(u) > 1) continue;
        const edge = side * u > 0.15 - bp * 0.5 && side * u < 0.15 - bp * 0.5 + 0.16; // 這一片筍殼的邊緣（斜斜的一道暗線）
        const R = t < 0.2 ? M.tip : M.sh, v = 0.72 - (u + 1) * 0.24 + (0.14 - bp * 0.3) + (side * u > 0.15 - bp * 0.5 ? 0.1 : 0);
        set(g, x, y, edge && t >= 0.2 ? M.sh[0] : pk(R, v, x, y));
        if (t >= 0.2 && hs(x, y, 9) < 0.05) set(g, x, y, M.sh[0]); // 筍殼上的斑點
      }
    }
    set(g, 19, 4, M.tip[3]); set(g, 20, 4, M.tip[2]); set(g, 19, 5, M.tip[4]);
  };
  S.shootTile = sprite(40, 48, { sh: ['#a8743c', 6, 0.42], tip: ['#b8c458', 5, 0.38], dirt: ['#5e4430', 4, 0.3] }, shootArt);
  // 割掉的竹筍 48x48（貼在地上）：一小堆土上剩一圈切口，過一陣子又會長回來
  S.shootCut = sprite(48, 48, { sh: ['#a8743c', 6, 0.42], dirt: ['#5e4430', 4, 0.3] }, (g, M) => {
    for (let y = 28; y <= 40; y++) for (let x = 8; x <= 39; x++) { const u = (x - 23.5) / 15, v = (y - 34) / 6; if (u * u + v * v <= 1) set(g, x, y, pk(M.dirt, 0.62 - u * 0.25 - v * 0.2 + (hs(x, y, 6) - 0.5) * 0.2, x, y)); }
    for (let y = 26; y <= 36; y++) for (let x = 14; x <= 33; x++) { const u = (x - 23.5) / 9.5, v = (y - 31) / 4.6; const r = u * u + v * v; if (r > 1) continue; set(g, x, y, r < 0.35 ? pk(M.sh, 0.9 - v * 0.2, x, y) : pk(M.sh, 0.5 - u * 0.25 + (r > 0.8 ? -0.25 : 0), x, y)); }
    for (let a = 0; a < 6.28; a += 0.12) set(g, 23.5 + Math.cos(a) * 5.6, 31 + Math.sin(a) * 2.6, M.sh[2]); // 切口上的年輪
  });
  // 竹根叢 52x80（竹林地窖擋路的地方）：一堆黑土上冒出三截斜斜削斷的老竹樁，竹節一圈圈，粗竹根盤在土上
  S.rootClump = sprite(52, 80, { bb: ['#a4a048', 6, 0.42], bo: ['#7a6a34', 5, 0.36], hol: ['#2a2218', 2, 0.2], dirt: ['#4e3a2a', 5, 0.32], rt: ['#8a6440', 5, 0.38] }, (g, M) => {
    for (let y = 56; y <= 78; y++) for (let x = 2; x <= 49; x++) { const u = (x - 25.5) / 23.5, v = (y - 70) / 9; if (u * u + v * v <= 1 && y >= 58) set(g, x, y, pk(M.dirt, 0.7 - u * 0.25 - (y - 58) / 20 * 0.3 + (hs(x, y, 7) - 0.5) * 0.18, x, y)); } // 土堆
    const stk = [[13, 22, 9, 0.62], [36, 30, 8, 0.5], [25, 8, 10, 0.72]]; // [中心 x, 頂端 y, 寬, 亮度]：後面兩根先畫，最高的那根在前面
    for (const [cx, top, w, lv] of stk) {
      const x0 = Math.round(cx - w / 2), x1 = x0 + w - 1;
      for (let y = top; y <= 66; y++) for (let x = x0; x <= x1; x++) {
        const cut = top + (x - x0) * 0.55; if (y < cut) continue; // 斜斜削斷的切口
        const node = (y - top - 6) % 13, u = (x - x0) / Math.max(1, w - 1);
        let c = pk(M.bb, lv - u * 0.45 + (y - top) / 60 * -0.15, x, y);
        if (node >= 0 && node < 1) c = M.bo[1]; else if (node >= 1 && node < 2) c = M.bb[Math.min(5, Math.round(lv * 5) + 1)];
        if (y < cut + 2.2) c = y < cut + 1 ? M.bb[5] : M.hol[0]; // 切口：一圈亮邊，裡面是空心
        set(g, x, y, c);
      }
    }
    for (const [sx, sy, ex, ey] of [[13, 62, 3, 72], [36, 64, 48, 71], [25, 66, 18, 77], [25, 66, 33, 77], [13, 64, 22, 74]]) for (let k = 0; k <= 16; k++) { const t = k / 16, x = sx + (ex - sx) * t, y = sy + (ey - sy) * t + Math.sin(t * 3.1) * 2; set(g, x, y, M.rt[3]); set(g, x, y + 1, M.rt[1]); set(g, x + 1, y + 1, M.rt[0]); } // 竹根
  });

  // 水車 64x96（河底水府）：木頭的大水輪，八片槳板、兩圈輪框，架在兩根木樁上；四張圖輪流播就是在轉（ph 0～3，每張轉 11.25 度）
  S.wheel = [0, 1, 2, 3].map(ph => sprite(64, 96, { wd: WOOD, dk: ['#5a3418', 4, 0.3], ir: IRON }, (g, M) => {
    const cx = 32, cy = 38, a0 = ph * Math.PI / 16;
    for (const lx of [14, 46]) for (let y = cy; y <= 95; y++) for (let x = lx - 3; x <= lx + 3; x++) set(g, x + (y - cy) * (lx < 32 ? -0.12 : 0.12), y, pk(M.dk, 0.7 - (x - lx + 3) / 6 * 0.5, x, y)); // 兩根斜撐的木樁
    for (let k = 0; k < 8; k++) { const a = a0 + k * Math.PI / 4; thick(g, cx + Math.cos(a) * 4, cy + Math.sin(a) * 4, cx + Math.cos(a) * 21, cy + Math.sin(a) * 21, M.dk[1], 2); } // 輪輻
    for (let a = 0; a < 6.283; a += 0.02) for (const [r, c] of [[21, M.wd[1]], [22, M.wd[3]], [23, M.wd[2]], [24, M.wd[0]]]) set(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, c); // 輪框
    for (let k = 0; k < 8; k++) { // 槳板：從輪框往外伸，向光的那面亮
      const a = a0 + k * Math.PI / 4 + Math.PI / 8, ca = Math.cos(a), sa = Math.sin(a), lit = 0.75 - (ca + sa) * 0.22;
      for (let r = 20; r <= 31; r += 0.5) for (let w = -3; w <= 3; w += 0.5) { const x = cx + ca * r - sa * w, y = cy + sa * r + ca * w; set(g, x, y, Math.abs(w) > 2.5 || r > 30.5 ? M.wd[0] : pk(M.wd, lit + w * 0.04, x | 0, y | 0)); }
    }
    ball(g, cx, cy, 5, 5, M.ir, { lift: 0.1 }); set(g, cx - 2, cy - 2, M.wht[0]); // 輪軸
  }));

  // 冰晶 40x72（冰晶宮）：石台上長出三根六角冰柱，中間那根最高；[0] 還沒亮（灰藍、霧霧的），[1] 亮起來（青白色、透著光）
  S.crystal = [0, 1].map(lit => sprite(40, 72, { st: ['#8c90a4', 6, 0.32], cr: lit ? ['#6fdcf4', 6, 0.4] : ['#8aa0b4', 6, 0.3] }, (g, M) => {
    box(g, 5, 57, 34, 70, M.st, { v: 0.6, gy: 0.4 }); line(g, 5, 57, 34, 57, M.st[5]); line(g, 5, 61, 34, 61, M.st[1]); // 石台
    for (const [cx, top, w, tilt] of [[11, 24, 9, -0.16], [29, 28, 9, 0.16], [20, 5, 13, 0]]) {
      const hw = w / 2, tipH = hw * 1.3;
      for (let y = top; y <= 58; y++) {
        const c = cx + tilt * (58 - y), h = y < top + tipH ? hw * (y - top) / tipH : hw;
        for (let x = Math.floor(c - h); x <= Math.ceil(c + h); x++) {
          const u = (x + 0.5 - c) / Math.max(0.5, h); if (Math.abs(u) > 1) continue;
          let v = 0.78 - u * 0.4 - (y - top) / 60 * 0.15 + (hs(x, y, 31) - 0.5) * 0.08;
          if (Math.abs(x + 0.5 - c) < 0.8) v = 1; // 中間的稜線
          if (Math.abs(u) > 0.85) v = 0.12;       // 外框
          set(g, x, y, pk(M.cr, v, x, y));
        }
      }
    }
    if (lit) for (const [x, y] of [[19, 12], [18, 20], [10, 34], [28, 38], [21, 30]]) { set(g, x, y, M.wht[0]); set(g, x + 1, y, M.wht[0]); set(g, x, y + 1, M.wht[0]); } // 閃光點
  }));

  // 煙囪 40x88：鐵鏽色的磚砌煙囪，頂上一圈鐵帽，中間一道黃銅箍，帽子下沾著煤灰
  S.chimney = sprite(40, 88, { rust: ['#9a4a2a', 6, 0.34], ir: IRON, kd: ['#1c1420', 1], brass: BRASS, soot: ['#3a2a2a', 2, 0.1] }, (g, M) => {
    for (let y = 12; y <= 87; y++) for (let x = 6; x <= 33; x++) {
      const row = (y - 12) >> 3, mort = (y - 12) % 8 === 0 || (x - 6 + (row & 1) * 6) % 12 === 0;
      set(g, x, y, mort ? M.rust[0] : pk(M.rust, 0.72 - (x - 6) / 27 * 0.42 + (hs(x / 12 | 0, row, 79) - 0.5) * 0.2 + ((y - 12) % 8 === 1 ? 0.12 : 0), x, y));
    }
    for (let i = 0; i < 26; i++) { const x = 7 + hs(i, 1, 80) * 26, y = 14 + hs(i, 2, 80) * hs(i, 3, 80) * 18; set(g, x, y, M.soot[(hs(i, 4, 80) * 2) | 0]); } // 煤灰
    box(g, 2, 4, 37, 13, M.ir, { v: 0.72, gy: 0.45 }); line(g, 2, 13, 37, 13, M.ir[0]); box(g, 8, 4, 31, 7, M.kd, { v: 0 }); line(g, 8, 8, 31, 8, M.ir[1]); // 鐵帽、煙囪口
    box(g, 2, 44, 37, 47, M.brass, { v: 0.78, gy: 0.6 }); line(g, 2, 44, 37, 44, M.brass[4]);
    for (const x of [6, 18, 30]) { set(g, x, 45, M.wht[0]); set(g, x, 46, M.brass[0]); }
  });

  // 乾坤圈飛出去的樣子 24x24（兩格：一邊轉一邊閃）
  S.ringShot = [0, 1].map(f => sprite(24, 24, { gold: GOLD }, (g, M) => {
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const dx = x + 0.5 - 12, dy = y + 0.5 - 12, d = Math.hypot(dx, dy); if (d > 11 || d < 6.6) continue; const a = Math.atan2(dy, dx) + f * 0.8; set(g, x, y, pk(M.gold, 0.68 - (dx + dy) / 30 - Math.abs(d - 8.8) * 0.06 + (Math.cos(a * 3) > 0.92 ? 0.35 : 0), x, y)); }
    const [sx, sy] = f ? [6, 6] : [17, 4]; set(g, sx, sy, M.wht[0]); set(g, sx + 1, sy, M.wht[0]); set(g, sx, sy + 1, M.wht[0]);
  }));

  // ═════ 雲來鎮、雲海天路 ═════

  // 任務告示牌 56x60：兩根木樁撐著一塊木板，上面貼著幾張懸賞單，頂上一條紅瓦小屋簷
  S.board = sprite(56, 60, { wood: WOOD, red: ['#d0362c', 5, 0.42], pap: ['#f2e6c4', 4, 0.2], ink2: ['#6a4a3a', 1] }, (g, M) => {
    for (const x of [8, 42]) box(g, x, 24, x + 5, 59, M.wood, { gx: 0.45, v: 0.55 });
    box(g, 4, 12, 51, 43, M.wood, { gy: 0.3, n: 0.1, s: 91 }); for (const y of [20, 28, 36]) line(g, 5, y, 50, y, M.wood[1]);
    line(g, 4, 12, 51, 12, M.wood[5]); line(g, 4, 43, 51, 43, M.wood[0]); line(g, 51, 12, 51, 43, M.wood[0]);
    box(g, 2, 5, 53, 10, M.red, { v: 0.78, gy: 0.45 }); for (let x = 4; x < 53; x += 4) line(g, x, 6, x, 10, M.red[1]); line(g, 0, 11, 55, 11, M.red[0]); line(g, 2, 5, 53, 5, M.red[4]); // 小屋簷
    for (const [x, y, w, h] of [[9, 16, 12, 16], [25, 15, 10, 12], [38, 18, 10, 14], [23, 30, 12, 10]]) {
      box(g, x, y, x + w - 1, y + h - 1, M.pap, { v: 0.8, gy: 0.3 }); line(g, x + w - 1, y + 1, x + w - 1, y + h - 1, M.pap[0]);
      for (let j = y + 4; j < y + h - 2; j += 3) line(g, x + 2, j, x + w - 3 - ((j * 7) % 4), j, M.ink2[0]);
      set(g, x + (w >> 1), y, M.red[3]); set(g, x + (w >> 1) - 1, y, M.red[2]);
    }
    ell(g, 16, 28, 1.8, 1.8, M.red[2]);                                                                                  // 懸賞單上的紅印
  });

  // 鎮雲珠的供台 52x68：兩層石階、刻著金紋的石柱，頂上一朵紅蓮（珠子另外畫，會隨碎片數變化）
  S.altar = sprite(52, 68, { st: ['#b4b0a4', 6, 0.3], lotus: ['#e8707a', 5, 0.36], gold: GOLD }, (g, M) => {
    box(g, 2, 56, 49, 67, M.st, { gy: 0.5, n: 0.05, s: 71 }); line(g, 2, 56, 49, 56, M.st[5]);
    box(g, 8, 48, 43, 57, M.st, { gy: 0.5, n: 0.05, s: 72 }); line(g, 8, 48, 43, 48, M.st[5]);
    box(g, 16, 24, 35, 49, M.st, { gx: 0.4, n: 0.06, s: 73 });
    for (const [y, c] of [[30, 3], [42, 1]]) { line(g, 16, y, 35, y, M.gold[c]); line(g, 16, y + 1, 35, y + 1, M.gold[c - 1]); }
    for (let y = 34; y <= 39; y++) { set(g, 24 + (y % 2) * 2, y, M.gold[3]); set(g, 25 + (y % 2) * 2, y, M.gold[2]); }
    box(g, 12, 22, 39, 25, M.st, { v: 0.85, gy: 0.4 });
    for (const [cx, rx, back] of [[22, 5.4, 1], [30, 5.4, 1], [13, 6.4, 0], [39, 6.4, 0], [26, 5, 0]]) {               // 蓮花瓣（先畫後排）
      ell(g, cx, 17, rx, 5.4, '@'); tri(g, [cx - rx * 0.7, 15], [cx + (cx < 26 ? -1.5 : cx > 26 ? 1.5 : 0), 8 + back * 2], [cx + rx * 0.7, 15], '@'); tone(g, '@', M.lotus, back ? 1 : 3);
      line(g, cx, 11 + back * 2, cx, 19, M.lotus[1]);
    }
    ball(g, 26, 20, 12, 3.2, M.gold, { lift: 0.12 });
  });

  // 靈泉 48x40：迷宮入口旁的回復點，一圈石頭圍著一小池發光的泉水
  S.spring = sprite(48, 40, { st: ['#a8a49a', 6, 0.3], wt: ['#58c8e0', 5, 0.34], moss: ['#6a9a5a', 3, 0.3] }, (g, M) => {
    box(g, 2, 12, 45, 38, M.st, { test: (x, y) => ((x + 0.5 - 24) / 22) ** 2 + ((y + 0.5 - 22) / 15) ** 2 <= 1 && y >= 18, gy: 0.5, v: 0.47, n: 0.06 });
    for (let i = 0; i < 8; i++) { const x = 6 + i * 5 + (i & 1); for (let y = 24; y <= 34; y++) if (get(g, x, y) !== '.') set(g, x, y, M.st[0]); } // 石塊的縫
    ball(g, 24, 18, 22, 11, M.st, { lift: 0.18, n: 0.08 });
    for (let i = 0; i < 14; i++) { const t = i / 14 * Math.PI * 2; line(g, 24 + Math.cos(t) * 17, 18 + Math.sin(t) * 8.5, 24 + Math.cos(t) * 21.5, 18 + Math.sin(t) * 10.6, M.st[1]); }
    ball(g, 24, 18, 16, 7.2, M.wt, { lift: 0.3 });
    for (const [x, y, w] of [[15, 15, 5], [27, 19, 6], [20, 21, 3], [30, 14, 3]]) line(g, x, y, x + w, y, M.wht[0]);       // 水面的反光
    for (let i = 0; i < 10; i++) { const t = Math.PI * (0.1 + hs(i, 1, 75) * 0.8), x = 24 + Math.cos(t) * 21, y = 18 + Math.sin(t) * 10.5 + 3; set(g, x, y, M.moss[i % 3]); set(g, x + 1, y, M.moss[(i + 1) % 3]); }
  });

  // 登雲台 80x52：一座刻著雲紋的圓形石台，頂面一道金色的雲紋漩渦，邊上繞著幾朵小雲
  S.cloudpad = sprite(80, 52, { st: ['#b8b4c8', 6, 0.3], gold: GOLD, cw: ['#e8ecfa', 5, 0.24] }, (g, M) => {
    box(g, 4, 16, 76, 48, M.st, { test: (x, y) => ((x + 0.5 - 40) / 36) ** 2 + ((y + 0.5 - 32) / 16) ** 2 <= 1 && y >= 24, gy: 0.5, v: 0.47, n: 0.05 });
    for (let x = 8; x <= 72; x += 8) { const y = 34 + Math.round(Math.sin(x) * 1.2); line(g, x, y, x + 3, y - 1, M.st[1]); line(g, x + 3, y - 1, x + 5, y + 1, M.st[1]); } // 側面的雲紋
    ball(g, 40, 24, 36, 15, M.st, { lift: 0.18, n: 0.05 });
    for (let a = 0; a < Math.PI * 2; a += 0.01) set(g, 40 + Math.cos(a) * 31, 24 + Math.sin(a) * 12.6, M.st[2]);
    for (let s = 0; s < 29; s += 0.05) { const r = s * 0.84, x = 40 + Math.cos(s * 0.5) * r, y = 24 + Math.sin(s * 0.5) * r * 0.42; set(g, x, y, M.gold[s > 20 ? 2 : 3]); set(g, x + 1, y, M.gold[s > 20 ? 3 : 4]); }
    for (const [x, y, r] of [[8, 38, 7.2], [18, 44, 6.4], [66, 42, 7.6], [74, 34, 5.2]]) { ell(g, x - r * 0.5, y + 1, r * 0.7, r * 0.55, '@'); ell(g, x + r * 0.5, y + 1, r * 0.75, r * 0.6, '@'); ell(g, x, y - 1, r * 0.8, r * 0.65, '@'); }
    tone(g, '@', M.cw, 3);
  });

  // 彈弓小遊戲的燈籠靶 36x42：紅紙燈籠，上下金邊，底下垂一束流蘇；打中時炸成一團光
  S.lantern = sprite(36, 42, { red: ['#d0362c', 6, 0.42], gold: GOLD, wood: WOOD, lt: ['#ffd060', 2, 0.2] }, (g, M) => {
    box(g, 16, 0, 19, 4, M.wood, { v: 0.6, gx: 0.6 });
    ball(g, 18, 19.5, 15, 13, M.red, { lift: 0.16 });
    for (const k of [-0.62, 0, 0.62]) for (let y = 8; y <= 31; y++) { const v = (y + 0.5 - 19.5) / 13; if (Math.abs(v) >= 1) continue; set(g, 18 + k * 15 * Math.sqrt(1 - v * v), y, M.red[1]); } // 燈籠的竹骨
    box(g, 11, 13, 16, 19, M.lt, { v: 0.9, gx: 0.5 }); set(g, 11, 13, M.wht[0]);                                        // 透出來的燈光
    box(g, 10, 4, 25, 7, M.gold, { v: 0.8, gy: 0.5 }); box(g, 10, 31, 25, 34, M.gold, { v: 0.7, gy: 0.5 });
    box(g, 16, 35, 19, 39, M.gold, { v: 0.85, gx: 0.6 }); for (let x = 15; x <= 20; x++) set(g, x, 40 + (x & 1), M.red[2]); for (let x = 15; x <= 20; x++) set(g, x, 40, M.red[3]);
  });
  S.lanternHit = pixels(36, 42, (x, y) => {
    const dx = x + 0.5 - 18, dy = y + 0.5 - 20, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), ray = Math.abs(Math.sin(a * 4)) > 0.86;
    if (d < 8) return [255, 255, 255, 255]; if (d < 13) return G.rgb('#fff2b0').concat(255); if (d < 18 && ray) return G.rgb('#ffd060').concat(200);
    if (d > 13 && d < 18 && hs(x >> 1, y >> 1, 9) < 0.06) return G.rgb('#d0362c').concat(255);                            // 飛散的紅紙碎片
    return null;
  });

  // ═════ 冰柱、霹靂彈 ═════

  // 從天花板掉下來的冰柱 20x48：上寬下尖，中間一道白亮的光
  S.icicle = sprite(20, 48, { ice: ['#7ccaf0', 6, 0.5] }, (g, M) => {
    for (let j = 0; j < 44; j++) { const half = 8 * (1 - j / 44); for (let i = -9; i <= 9; i++) if (Math.abs(i + 0.5) <= half + 0.3) set(g, 10 + i, j, (i === -1 || i === 0) && j < 34 ? M.wht[0] : pk(M.ice, 0.85 - (i + 8) / 16 * 0.6 + (j % 9 === 0 ? 0.15 : 0), 10 + i, j)); }
    for (let x = 2; x <= 17; x++) set(g, x, 0, M.ice[5]);
  });

  // 霹靂彈 32x34：黑色圓彈、金色的引信座；[0][1] 兩格引信火花交替
  S.bombObj = [0, 1].map(f => sprite(32, 34, { k2: ['#3a3a4a', 6, 0.42], gold: GOLD, wood: WOOD, s1: ['#ffe066', 1], s2: ['#ff8a2a', 1] }, (g, M) => {
    ball(g, 16, 20.5, 12.8, 12.4, M.k2, { lift: 0.1 });
    for (let a = 3.6; a < 4.6; a += 0.05) set(g, 16 + Math.cos(a) * 9.5, 20.5 + Math.sin(a) * 9.2, M.k2[4]);               // 弧形的反光
    box(g, 10, 12, 11, 13, M.wht, { v: 1 }); set(g, 12, 11, M.k2[5]);
    box(g, 13, 5, 19, 9, M.gold, { v: 0.8, gy: 0.5 }); line(g, 13, 5, 19, 5, M.gold[4]);
    thick(g, 16, 5, 17, 2, M.wood[2], 2); thick(g, 17, 2, 20, 1, M.wood[3], 1);
    const sp = f ? [[21, 0, 1], [24, 2, 2], [19, 0, 2]] : [[21, 2, 2], [23, 0, 1], [25, 2, 2]];
    for (const [x, y, c] of sp) { const C = c === 1 ? M.s1[0] : M.s2[0]; set(g, x, y, C); set(g, x + 1, y, M.wht[0]); if (y > 0) set(g, x, y - 1, C); set(g, x, y + 1, C); }
  }));
  S.itemBomb = S.bombObj[0];

  // ═════ 子彈 ═════
  // 發光的子彈 28x28：外面兩圈半透明的光暈（不描邊），裡面一顆有立體感的珠子、中間亮白
  const orb = (col, core, extra) => sprite(28, 28, { h1: [col, 1], h2: [col, 1], ball: [col, 6, 0.5], core: [core, 1] }, (g, M) => {
    ell(g, 14, 14, 13.4, 13.4, M.h1[0]); ell(g, 14, 14, 11.6, 11.6, M.h2[0]);
    ball(g, 14, 14, 9.6, 9.6, M.ball, { lift: 0.18 }); ell(g, 13, 13, 5, 5, M.core[0]); ell(g, 11.5, 11, 1.6, 1.6, M.wht[0]);
    if (extra) extra(g, M);
  }, { outline: false, alpha: { h1: 70, h2: 140 } });
  S.bolt = orb('#3a8ee8', '#d8f4ff', (g, M) => { for (let a = 0.3; a < 2.2; a += 0.04) set(g, 14 + Math.cos(a) * 7.4, 14 + Math.sin(a) * 7.4, M.ball[5]); set(g, 19, 20, M.wht[0]); }); // 水龍珠、鯰魚大王的水彈
  S.flame = orb('#ff8a1c', '#fffbe0', (g, M) => { for (const [x, y] of [[8, 6], [13, 3], [19, 5]]) tri(g, [x - 2.5, y + 6], [x, y], [x + 2.5, y + 6], M.ball[4]); }); // 火葫蘆的火球
  S.iceShot = orb('#6ac0f0', '#ffffff', (g, M) => { for (let i = -4; i <= 4; i++) { set(g, 14 + i, 14, M.ball[1]); set(g, 14, 14 + i, M.ball[1]); set(g, 14 + i * 0.7, 14 + i * 0.7, M.ball[2]); set(g, 14 + i * 0.7, 14 - i * 0.7, M.ball[2]); } set(g, 14, 14, M.wht[0]); }); // 寒冰珠：珠子裡一朵雪花
  S.pureShot = orb('#8ad8f8', '#ffffff', (g, M) => { for (const [x, y] of [[19, 9], [9, 19], [20, 18]]) { set(g, x, y, M.wht[0]); set(g, x + 1, y, M.core[0]); set(g, x, y + 1, M.core[0]); } }); // 淨瓶的淨水
})();
