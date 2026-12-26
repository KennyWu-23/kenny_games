'use strict';
// 室內自己的地板、牆面和牆頂（迷宮、店）。只管長相，碰撞照格子算。熔岩窟、毒瘴洞只有牆在這裡（rough：天然岩壁），地面照 world.js 的天然洞穴畫法。
// 每一種：floor 石地板、sand 沙地、wood 木地板、face 牆的正面、deep 走不到的實心部分、cope 牆頂靠房間那一圈壓條的色階、decal 地上的小東西。
// 都是「算出亮度 v，並把要用的色階放在 this.R」；sx、sy 是 2 倍密度的像素（一格 48），牆面的 d 是離牆頂幾個像素、k 是 d／牆高
(function () {
  const { hash2: h2, vnoise: vn } = G, P = G.paint, ramp = P.ramp, T = 48, { flag, bed, grit, rift, cellAt, strew } = G.groundKit;
  // 一塊塊的磚或石板：回傳 -1 是接縫，不然是帶倒角的亮度（0.5 上下）；ID 是這一塊的亂數
  let ID = 0;
  const brick = (x, y, w, h, sh, seed) => { const row = Math.floor(y / h), u = x + (row & 1) * sh, c = Math.floor(u / w), i = u - c * w, j = y - row * h; ID = h2(c, row, seed); if (i < 1 || j < 1) return -1; return 0.5 + (ID - 0.5) * 0.22 + (j < 3 || i < 3 ? 0.14 : j > h - 3 || i > w - 3 ? -0.13 : 0); };
  // 牆裡面（deep）的圖四格（192 像素）重複一次，用的雜訊和石塊也要剛好一輪，不然會有接縫
  const wn = (x, y, cx, cy, seed) => { const nx = 192 / cx, ny = 192 / cy, X = x / cx, Y = y / cy, i = Math.floor(X), j = Math.floor(Y), s = t => t * t * (3 - 2 * t), u = s(X - i), v = s(Y - j), g = (a, b) => h2(((a % nx) + nx) % nx, ((b % ny) + ny) % ny, seed); return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
  const DT = {}, dtex = (n, seed) => DT[seed] || (DT[seed] = G.cellTex(n, 192 / n, 1, seed));
  const pillar = (sx, period, w) => { const u = (((sx + period / 2) % period) - period / 2) / (w / 2); return Math.abs(u) < 1 ? u : null; };
  // 回紋：8×8 的一格，放大 2 倍
  const FRET = ['########', '......#.', '#####.#.', '#...#.#.', '#.#.#.#.', '#.###.#.', '#.....#.', '#######.'], fret = (x, y) => y >= 0 && y < 16 && FRET[y >> 1][(x >> 1) & 7] === '#';
  const base = (d, L) => L - d < 9 ? (L - d > 7 ? 0.2 : -0.06) : 0; // 牆腳一條凸出來的石座

  const EARTH = ramp(['#17121a', '#302628', '#4e4038', '#6e5c4a', '#957f62', '#c0a882'], 8), ROOT = ramp(['#2a1c1a', '#543a2a', '#86643e', '#b8945c', '#e0c48c'], 7), MOSS = ramp(['#12241f', '#23402c', '#416238', '#6e8a48', '#a8b868'], 7), CSTONE = ramp(['#1a1a20', '#33353a', '#525650', '#777a6c', '#a0a28c', '#ccccb0'], 8);
  const ABY = ramp(['#06182a', '#0c3246', '#185460', '#30787c', '#5ea698', '#a4d8c0', '#e0f6dc'], 9), SEA = ramp(['#3a5a5c', '#64827a', '#92a890', '#bcc8a4', '#e4e6c4'], 7), CORAL = ramp(['#5a1c3c', '#a43c54', '#e06c6c', '#f8a890', '#ffe0c8'], 7);
  const FSTONE = ramp(['#151f48', '#263a6e', '#40599a', '#6480bc', '#94b0dc', '#cce0f6', '#f6fcff'], 9), FROST = ramp(['#7c94cc', '#a8c0e8', '#d2e4f8', '#f2faff', '#ffffff'], 7), ICE = ramp(['#1c4c94', '#3a7cc0', '#68aee0', '#9cd4f2', '#d4f2fc', '#ffffff'], 8);
  const TOMBF = ramp(['#0e1416', '#212c2c', '#3a4844', '#5c6c60', '#869480', '#b8c0a0', '#e0e2c4'], 9), JADE = ramp(['#12302c', '#24604e', '#48967a', '#8ccaa4', '#d0f0d0'], 6);
  const SANDS = ramp(['#3c2020', '#6a3e2c', '#9a6840', '#c49258', '#e2ba7c', '#f8e0ac'], 9), DRIFT = ramp(['#90603c', '#ba8850', '#d8ac6c', '#eccc90', '#fae8bc'], 8), LAPIS = ramp(['#14284c', '#24508c', '#4a88b8', '#94c8d8'], 5);
  const SLATE = ramp(['#0f1024', '#20223e', '#363a5c', '#545a80', '#7e86a8', '#b4bcd4', '#e4e8f4'], 9), BRASS = ramp(['#2e1c20', '#684428', '#a87a38', '#dcb458', '#fbe8a0'], 7), VOLT = ramp(['#284a9c', '#4c90e0', '#9cdcff', '#f0fcff'], 5);
  const PLATE = ramp(['#14100f', '#2a211d', '#46382e', '#665342', '#8c755a', '#b8a07a', '#e2d0a8'], 9), COPPER = ramp(['#2e1a1a', '#6a3624', '#a85c32', '#d88c4c', '#f8c888'], 7), RUST = ramp(['#1c1412', '#38241c', '#583828', '#7c5034', '#a07048'], 7), TIMBER = ramp(['#1c1010', '#3c2218', '#643c22', '#905c32', '#bc8448', '#e4b878'], 8);
  const JADEW = ramp(['#5a4e86', '#8a80b0', '#b4aed0', '#d6d2e6', '#eeeaf4', '#fffdf8'], 9), GOLD = ramp(['#5a2e18', '#a06a28', '#dca840', '#f8d878', '#fff8cc'], 7), LACQ = ramp(['#2c0c18', '#661824', '#a83030', '#d85c40', '#f49c70'], 7), PLAST = ramp(['#8478a4', '#b4accc', '#dcd6e6', '#f6f2f6', '#ffffff'], 7), TEAL = ramp(['#10343c', '#1c6468', '#3c9c90', '#90d4b8'], 5);
  const CLOUDD = ramp(['#5c5690', '#7c78b0', '#a09ccc', '#c2c0e2', '#e2e2f4'], 9), FLOORW = ramp(['#3a1e16', '#6a3c22', '#946034', '#b8824a', '#d6a868', '#f0d098'], 9), DARKW = ramp(['#140a0e', '#28161a', '#3e2420', '#5a382a', '#7e543a'], 8);

  const BASALT = ramp(['#120a10', '#26161c', '#40262a', '#603a38', '#86564a', '#b07e66', '#d8ae8c'], 9), EMBER = ramp(['#5a1a14', '#a83818', '#e87028', '#ffc058'], 6);
  const WETROCK = ramp(['#0a1414', '#152422', '#263a32', '#3c5644', '#587858', '#80a074', '#b4cc9c'], 9), VINE = ramp(['#0e2418', '#1e4426', '#3a6c30', '#689a40', '#a8cc64'], 7);

  G.halls = {
    // ───────────── 熔岩窟的牆：一根根六角的玄武岩柱，靠近地面的縫裡透著餘火 ─────────────
    lava: {
      pal: {}, cope: BASALT, rough: 1, begin() {}, decal() {},
      deep(sx, sy, r) { const Q = dtex(6, 301), q = cellAt(Q, sx, sy); this.R = BASALT; return 0.06 + Q.v[q] * 0.15 + (r - 0.5) * 0.02; },
      face(sx, sy, k, d, r, L) {
        if (L < 41) { const Q = bed(), q = cellAt(Q, sx * 1.1, d * 1.2 + (sy >> 7) * 70); this.R = BASALT; return 0.12 + Q.v[q] * 0.74 - k * 0.16 + (r - 0.5) * 0.06; } // 矮的石墩：一堆大石塊
        const g = sx / 27 + (vn(sx / 34, 1, 302) - 0.5) * 1.5, c = Math.floor(g), u = g - c, id = h2(c, sy >> 7, 303), cap = 7 - Math.abs(u - 0.5) * 6, top = 2 + (L > 40 ? id * 15 : id * 5) + Math.abs(u - 0.5) * 6; this.R = BASALT; // 每一根的頂高低不一：六角的頂面最亮，底下三個面左亮、中間、右暗
        if (d < top) return 0.24 + (r - 0.5) * 0.06; if (d < top + cap) return 0.8 + (r - 0.5) * 0.08;
        const heat = L - d - 4 - vn(sx / 20, 2, 304) * 20; if (u < 0.07) { if (heat < 0 && L > 40) { this.R = EMBER; return 0.5 - heat / 40; } return 0.12; }
        const seg = (d + id * 80 + Math.abs(u - 0.5) * 7) % 46, rough = (vn(sx / 5, d / 6, 305) - 0.5) * 0.16;
        return (u < 0.3 ? 0.66 : u < 0.72 ? 0.5 : 0.32) + (Math.abs(u - 0.3) < 0.04 ? 0.1 : 0) + (id - 0.5) * 0.14 - k * 0.14 + rough + (seg < 1.4 ? -0.2 : seg < 3 ? 0.1 : 0) + (heat < 0 && L > 40 ? 0.06 : 0) + (r - 0.5) * 0.06;
      }
    },
    // ───────────── 毒瘴洞的牆：濕答答的大石塊，垂著藤蔓，牆腳積著青苔 ─────────────
    bog: {
      pal: {}, cope: WETROCK, moss: MOSS, rough: 1, begin() {}, decal() {},
      deep(sx, sy, r) { const Q = dtex(4, 311), q = cellAt(Q, sx, sy); this.R = WETROCK; return 0.06 + Q.v[q] * 0.15 + (r - 0.5) * 0.02; },
      face(sx, sy, k, d, r, L) {
        const c = Math.floor(sx / 11), id = h2(c, sy >> 7, 312), u = sx - c * 11 - 4 - Math.sin(d * 0.14 + id * 9) * 2.4, len = (id - 0.45) * L * 1.5; // 藤蔓：一條彎彎的莖，兩邊輪流長葉子
        if (d < len) { const s = d % 9, side = (Math.floor(d / 9) & 1) ? 1 : -1, lx = u * side; if (Math.abs(u) < 1.1) { this.R = VINE; return 0.42 - k * 0.1; } if (lx > 0 && lx < 5.5 && Math.abs(s - 4 - lx * 0.4) < 2.6 - Math.abs(lx - 2.6) * 0.7) { this.R = VINE; return 0.72 - lx * 0.05 - (s - 4) * 0.05 - k * 0.12; } }
        if (d < 4 + vn(sx / 9, 3, 313) * 9) { this.R = MOSS; return 0.6 - d * 0.03 + (r - 0.5) * 0.16; }
        if (L - d < 2 + vn(sx / 12, 5, 314) * 10) { this.R = MOSS; return 0.44 + (r - 0.5) * 0.2; }
        const Q = bed(), q = cellAt(Q, sx * 1.1, d * 1.25 + (sy >> 7) * 70); this.R = WETROCK; return 0.12 + Q.v[q] * 0.72 - k * 0.2 + (r - 0.5) * 0.05 + (vn(sx / 4, d / 30, 315) > 0.8 ? 0.12 : 0); // 一道道水痕
      }
    },
    // ───────────── 竹林地窖：夯過的泥土地、零星的青石、牆上爬滿竹根 ─────────────
    cellar: {
      pal: { stone: CSTONE.slice(1, 6), bank: EARTH }, cope: CSTONE,
      begin(S) { this.a = S.sm(S.w, S.h, 4, 40, 205); },
      floor(sx, sy, X, Y, n1, n2, r) { const Q = bed(), q = cellAt(Q, sx, sy), s = this.a(X, Y) + (n2 - 0.5) * 0.3; if (Q.id[q] > 0.5 && s > 0.42 + (Q.id[q] - 0.5) * 0.3) { this.R = n2 > 0.66 && r > 0.4 ? MOSS : CSTONE; return 0.02 + Q.v[q] * 0.72 + (r - 0.5) * 0.05; } const e = grit(), u = cellAt(e, sx, sy); this.R = EARTH; return 0.42 + (n1 - 0.5) * 0.34 + (n2 - 0.5) * 0.26 + (e.v[u] - 0.5) * 0.16 + (r - 0.5) * 0.08; },
      deep(sx, sy, r) { this.R = EARTH; return 0.13 + (wn(sx, sy, 24, 24, 206) - 0.5) * 0.08 + (r - 0.5) * 0.04; },
      face(sx, sy, k, d, r, L) {
        const c = Math.floor(sx / 9), len = h2(c, sy >> 7, 207), u = (sx + Math.sin(d * 0.16 + c * 2) * 3 + 90) % 9; if (len > 0.5 && d < (len - 0.35) * L * 1.5 && u < 3.4) { this.R = ROOT; return 0.62 - u * 0.12 - d / L * 0.2 + (d % 7 < 1 ? -0.14 : 0); } // 垂下來的竹根
        if (d < 5 + vn(sx / 8, 3, 208) * 8) { this.R = MOSS; return 0.62 - d * 0.03 + (r - 0.5) * 0.14; }
        const Q = bed(), q = cellAt(Q, sx * 1.4, d * 1.5 + 60); if (Q.id[q] > 0.55) { this.R = CSTONE; return 0.1 + Q.v[q] * 0.72 - k * 0.2 + (r - 0.5) * 0.05; } this.R = EARTH; return 0.46 - k * 0.24 + Math.sin(d * 0.5 + vn(sx / 30, 1, 209) * 9) * 0.05 + (r - 0.5) * 0.12;
      },
      decal(S, K) {
        strew(S, 2001, 30, (x, y, r, c, s) => { if (r < 0.3) K.leaf(x, y, s, ROOT); });
        strew(S, 2011, 74, (x, y, r, c, s) => { if (r < 0.24) { K.pebble(x, y, 4, 3, CSTONE); K.pebble(x + 8, y + 3, 2, 2, CSTONE); } else if (r < 0.5) { let X = x, Y = y, an = r * 40; for (let t = 0; t < 40; t++) { an += (h2(s, t, 5) - 0.5) * 0.5; X += Math.cos(an); Y += Math.sin(an) * 0.6; K.px(X, Y, ROOT[3]); K.px(X, Y + 1, ROOT[1]); if (t < 18) K.px(X, Y - 1, ROOT[4]); } } else if (r < 0.62) K.tuft(x, y, MOSS, 4, 7, s); });
      }
    },
    // ───────────── 河底水府：刻著海浪紋的青石板、積在角落的沙、長著珊瑚的石柱 ─────────────
    water: {
      pal: { stone: ABY.slice(0, 5), bank: ABY.slice(0, 5) }, cope: ABY, flat: 0.22, // flat：薄牆頂面的亮度，水府的地板和牆同色，壓暗才分得出來
      begin(S) { this.a = S.sm(S.w, S.h, 2, 22, 215); },
      floor(sx, sy, X, Y, n1, n2, r) {
        const s = this.a(X, Y) + (n2 - 0.5) * 0.24; if (s > 0.66 + (r - 0.5) * 0.05) { this.R = SEA; return 0.34 + Math.sin((Y + this.a(X, Y) * 40) * 1.3) * 0.06 + (n2 - 0.5) * 0.3 + (r - 0.5) * 0.08; }
        const v = brick(sx, sy, T, T, 0, 216); this.R = ABY; if (v < 0) return 0.1; let w = 0; if (ID > 0.42) { const row = Math.floor(sy / 12), x = (sx + (row & 1) * 12) % 24 - 12, y = sy % 12, q = Math.hypot(x, y - 12); if (Math.abs(q - 11) < 0.8 || Math.abs(q - 6) < 0.7) w = 0.07; } // 青海波
        return v * 0.66 + 0.05 + w + (n1 - 0.5) * 0.2 + (n2 - 0.5) * 0.1 + (r - 0.5) * 0.04;
      },
      deep(sx, sy, r) { const Q = dtex(4, 221), q = cellAt(Q, sx, sy); this.R = ABY; return 0.07 + Q.v[q] * 0.12 + (r - 0.5) * 0.02; },
      face(sx, sy, k, d, r, L) {
        const u = pillar(sx + 24, 240, 26); if (u !== null && L > 40) { this.R = ABY; return (d < 8 || L - d < 10 ? 0.78 : 0.66) - Math.abs(u + 0.3) * 0.36 - k * 0.12 + (d === 8 || L - d === 10 ? -0.3 : 0) + (Math.sin((d + u * 10) * 0.5) > 0.86 ? 0.12 : 0); }
        const co = vn(sx / 13, d / 13 + (sy >> 7) * 9, 217); if (co > 0.83 && L > 40) { this.R = CORAL; return 0.36 + (co - 0.83) * 3 + (h2(sx >> 1, sy >> 1, 218) - 0.5) * 0.3; }
        if (d > 7 && d < 20 && L > 40) { const w = Math.sin(sx * 0.26) * 3 + 14; this.R = ABY; return d < w ? 0.72 - (w - d) * 0.05 : 0.3; } // 一條浪花紋
        const v = brick(sx, d, 48, 22, 24, 219); this.R = co < 0.22 ? MOSS : ABY; return v < 0 ? 0.08 : v * 0.8 + 0.04 - k * 0.22 + (r - 0.5) * 0.06 + base(d, L);
      },
      decal(S, K) { strew(S, 2101, 60, (x, y, r, c, s) => { if (r < 0.14) { K.pebble(x, y, 4, 3, SEA); K.pebble(x + 7, y + 3, 2, 2, SEA); } else if (r < 0.2) K.pebble(x, y, 3, 2, CORAL); }); }
    },
    // ───────────── 冰晶宮：結霜的藍石板、一片片冰晶長成的牆 ─────────────
    ice: {
      pal: { stone: FSTONE.slice(1, 6), bank: FSTONE.slice(1, 6) }, cope: FROST,
      begin(S) { this.a = S.sm(S.w, S.h, 2, 26, 225); },
      floor(sx, sy, X, Y, n1, n2, r) { const s = this.a(X, Y) + (n2 - 0.5) * 0.3 + (r - 0.5) * 0.1, v = brick(sx, sy, T, T, 0, 226), Q = rift(), q = cellAt(Q, sx, sy); this.R = FSTONE; if (v < 0) return s > 0.6 ? 0.5 : 0.16; if (Q.id[q] < 0 && n2 > 0.5) return 0.58; return v * 0.54 + 0.12 + (n1 - 0.5) * 0.2 + (s > 0.64 ? (s - 0.6) * 0.8 : 0) + (r > 0.998 ? 0.4 : 0); },
      deep(sx, sy, r) { const Q = dtex(3, 222), q = cellAt(Q, sx, sy); this.R = FSTONE; return Q.id[q] < 0 ? 0.24 : 0.12 + Q.id[q] * 0.07 + (r - 0.5) * 0.02; },
      face(sx, sy, k, d, r, L) {
        const c = Math.floor(sx / 17 + vn(sx / 50, 2, 227) * 0.5), w = 17, u = ((sx / 17 + vn(sx / 50, 2, 227) * 0.5) % 1), id = h2(c, sy >> 7, 228), top = 3 + id * 16; // 一根根冰晶：斜的尖頂、左面亮右面暗
        if (d < 4 + vn(sx / 7, 1, 229) * 6) { this.R = FROST; return 0.86 - d * 0.03; } if (d < top + Math.abs(u - 0.4) * 14) { this.R = FSTONE; return 0.24; }
        this.R = ICE; const sp = 0.4 + (id - 0.5) * 0.3; return (u < sp ? 0.66 - (sp - u) * 0.3 : 0.4 - (u - sp) * 0.24) + (Math.abs(u - sp) < 0.05 ? 0.24 : 0) - k * 0.22 + (Math.abs((d + u * 20 + id * 40) % 34) < 2 ? 0.16 : 0) + (u < 0.05 ? -0.3 : 0) + (L - d < 5 ? 0.24 : 0);
      },
      decal(S, K) { strew(S, 2201, 66, (x, y, r, c, s) => { if (r < 0.16) { K.pebble(x, y, 3, 3, ICE); K.pebble(x + 6, y + 3, 2, 2, ICE); } else if (r < 0.34) K.crack(x, y, 34, s, FSTONE[2], FSTONE[7]); }); }
    },
    // ───────────── 古墓：刻著方框的大石板、回紋飾帶、長青苔的石磚牆 ─────────────
    tomb: {
      pal: { stone: TOMBF.slice(1, 6), bank: TOMBF.slice(1, 6), grass: MOSS }, cope: TOMBF,
      begin(S) { this.a = S.sm(S.w, S.h, 2, 16, 235); },
      floor(sx, sy, X, Y, n1, n2, r) { const v = brick(sx, sy, T, T, 0, 236), m = this.a(X, Y); if (v < 0) { this.R = m > 0.55 ? MOSS : TOMBF; return m > 0.55 ? 0.4 : 0.06; } const i = sx % T, j = sy % T, e = Math.min(i, j, T - 1 - i, T - 1 - j); if (m > 0.74 && r > 0.3) { this.R = MOSS; return 0.36 + (m - 0.74) + (r - 0.5) * 0.2; } this.R = TOMBF; return v * 0.62 + 0.08 + (ID > 0.6 && (e === 8 || e === 11) ? -0.13 : ID > 0.6 && (e === 9 || e === 12) ? 0.07 : 0) + (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.14 + (r - 0.5) * 0.06; },
      deep(sx, sy, r) { const v = brick(sx, sy, 48, 24, 24, 237); this.R = TOMBF; return v < 0 ? 0.03 : 0.04 + v * 0.16 + (r - 0.5) * 0.02; },
      face(sx, sy, k, d, r, L) {
        const u = pillar(sx + 24, 192, 22); if (u !== null && L > 40) { this.R = TOMBF; return (d < 7 || L - d < 10 ? 0.74 : 0.6) - Math.abs(u + 0.3) * 0.34 - k * 0.14 + (d === 7 || L - d === 10 ? -0.3 : 0) + (r - 0.5) * 0.06; }
        if (L > 40 && d > 5 && d < 25) { const y = d - 7; if (y < 0 || y > 15) { this.R = TOMBF; return y < 0 ? 0.72 : 0.2; } const f = fret(sx, y); this.R = f ? JADE : TOMBF; return f ? 0.56 - k * 0.2 + (r - 0.5) * 0.1 : 0.16; }
        const v = brick(sx, d, 36, 18, 18, 238), m = vn(sx / 12, d / 9 + (sy >> 7) * 7, 239); if (m > 0.7 && r > 0.25) { this.R = MOSS; return 0.4 + (m - 0.7) - k * 0.1; } this.R = TOMBF; return v < 0 ? 0.05 : v * 0.8 - k * 0.2 + (r - 0.5) * 0.07 + base(d, L);
      },
      decal(S, K) { strew(S, 2301, 84, (x, y, r, c, s) => { if (r < 0.2) K.crack(x, y, 40, s, TOMBF[0], TOMBF[5]); else if (r < 0.34) { K.pebble(x, y, 4, 3, TOMBF); K.pebble(x + 8, y + 4, 2, 2, TOMBF); K.pebble(x - 4, y + 5, 2, 1, TOMBF); } }); }
    },
    // ───────────── 流沙古城：半埋在沙裡的砂岩地磚、刻著太陽紋和青金石的牆 ─────────────
    ruin: {
      pal: { stone: SANDS.slice(1, 6), bank: SANDS.slice(1, 6), sand: DRIFT }, cope: SANDS, rock: SANDS,
      begin(S) { this.a = S.sm(S.w, S.h, 2, 30, 245); this.h = S.sm(S.w, S.h, 4, 46, 246); },
      drift(X, Y, n2, r) { const w = this.a(X, Y), h = this.h(X, Y); this.R = DRIFT; return 0.5 + (h - 0.5) * 0.5 + Math.sin((Y * 0.9 + X * 0.22 + w * 22 + h * 30) * 0.95) * 0.06 + (n2 - 0.5) * 0.14 + (r - 0.5) * 0.06; },
      sand(sx, sy, X, Y, n1, n2, r) { return this.drift(X, Y, n2, r); },
      floor(sx, sy, X, Y, n1, n2, r) { const s = this.a(X, Y) + (n2 - 0.5) * 0.2; if (s > 0.6 + (r - 0.5) * 0.06) return this.drift(X, Y, n2, r) - (s < 0.64 ? 0.1 : 0); const v = brick(sx, sy, T, T, 24, 247); this.R = SANDS; return v < 0 ? 0.18 : v * 0.6 + 0.16 + (n1 - 0.5) * 0.22 + (n2 - 0.5) * 0.12 + (r - 0.5) * 0.08; },
      deep(sx, sy, r) { const v = brick(sx, sy, 64, 32, 32, 248); this.R = SANDS; return v < 0 ? 0.08 : 0.1 + v * 0.14 + (r - 0.5) * 0.03; },
      face(sx, sy, k, d, r, L) {
        const u = pillar(sx + 24, 240, 28); if (u !== null && L > 40) { this.R = SANDS; return (d < 9 || L - d < 10 ? 0.84 : 0.7) - Math.abs(u + 0.3) * 0.36 - k * 0.14 + (d === 9 || L - d === 10 ? -0.3 : 0) + (d > 9 && L - d > 10 && Math.abs((u * 14 + 28) % 5) < 1 ? -0.14 : 0) + (r - 0.5) * 0.06; } // 有直溝的石柱
        if (L > 40 && d > 5 && d < 27) { const x = (sx + 24) % 40 - 20, y = d - 16, q = Math.hypot(x, y); if (d < 7 || d > 24) { this.R = SANDS; return d < 7 ? 0.84 : 0.24; } if (q < 4.5) { this.R = LAPIS; return 0.7 - (x + y) * 0.06; } this.R = SANDS; return q < 6 ? 0.24 : q < 9 && Math.cos(Math.atan2(y, x) * 8) > 0 ? 0.82 : 0.46 - k * 0.1; } // 太陽紋
        const v = brick(sx, d, 44, 20, 22, 249); this.R = SANDS; return v < 0 ? 0.16 : v * 0.8 + 0.12 - k * 0.2 + (vn(sx / 9, d / 5, 250) - 0.5) * 0.12 + (r - 0.5) * 0.08 + (L - d < 7 + vn(sx / 14, 5, 251) * 14 ? 0.2 : 0); // 牆腳堆著沙
      },
      decal(S, K) { strew(S, 2401, 80, (x, y, r, c, s) => { if (r < 0.2) { K.pebble(x, y, 5, 3, SANDS); K.pebble(x + 9, y + 3, 3, 2, SANDS); } else if (r < 0.3) K.crack(x, y, 30, s, SANDS[1], SANDS[7]); else if (r < 0.36) for (let j = -4; j < 4; j++) for (let i = -6; i <= 6; i++) if ((i / 6) ** 2 + (j / 5) ** 2 < 1 && j < 2) K.px(x + i, y + j, P.pick(LAPIS, 0.5 - i / 14 - (j === 0 ? 0.3 : 0))); }); }
    },
    // ───────────── 雷音塔：青灰石板嵌著銅線、牆上一條導雷的銅帶 ─────────────
    tower: {
      pal: { stone: SLATE.slice(1, 6), bank: SLATE.slice(1, 6) }, cope: SLATE,
      begin(S) { this.a = S.sm(S.w, S.h, 2, 20, 255); },
      floor(sx, sy, X, Y, n1, n2, r) { const i = sx % T, j = sy % T, a = Math.min(i, T - i), b = Math.min(j, T - j), q = a + b; if (q < 9) { this.R = q > 6 ? SLATE : BRASS; return q > 7 ? 0.08 : q > 6 ? 0.2 : 0.42 - (i < 9 && j < 9 ? 0.1 : 0) + (r - 0.5) * 0.08; } const v = brick(sx, sy, T, T, 0, 256); this.R = SLATE; if (v < 0) return 0.1; return v * 0.6 + 0.1 + (q < 11 ? 0.1 : 0) + (n1 - 0.5) * 0.22 + (n2 - 0.5) * 0.1 + (r - 0.5) * 0.04; }, // 八角石板，四個角嵌一小塊銅
      deep(sx, sy, r) { const v = brick(sx, sy, 48, 24, 24, 257); this.R = SLATE; return v < 0 ? 0.05 : 0.07 + v * 0.14 + (r - 0.5) * 0.02; },
      face(sx, sy, k, d, r, L) {
        const u = pillar(sx + 24, 240, 24); if (u !== null && L > 40) { const ring = d < 7 || L - d < 9 || (L > 40 && Math.abs(d - L * 0.5) < 4); this.R = ring ? BRASS : SLATE; return 0.72 - Math.abs(u + 0.3) * 0.46 - k * 0.12; }
        if (L > 40 && d > 9 && d < 26) { const y = d - 10; if (y < 2 || y > 13) { this.R = BRASS; return y < 2 ? 0.76 : 0.4; } const x = sx % 32, z = x < 16 ? x * 0.7 : (32 - x) * 0.7, e = Math.abs(y - 2 - z * 0.8 - 1); this.R = e < 1.2 ? VOLT : SLATE; return e < 1.2 ? 0.62 : 0.14; } // 銅框裡的雷紋
        const v = brick(sx, d, 32, 16, 16, 258); this.R = SLATE; return v < 0 ? 0.08 : v * 0.84 + 0.02 - k * 0.2 + (r - 0.5) * 0.05 + base(d, L);
      },
      decal(S, K) { strew(S, 2501, 90, (x, y, r, c, s) => { if (r < 0.2) K.crack(x, y, 34, s, SLATE[1], SLATE[6]); else if (r < 0.3) { K.pebble(x, y, 3, 2, SLATE); K.pebble(x + 6, y + 3, 2, 1, SLATE); } }); }
    },
    // ───────────── 機關樓：鉚釘鐵板地、木板牆上的銅管和大齒輪 ─────────────
    works: {
      pal: { stone: PLATE.slice(1, 6), bank: PLATE.slice(1, 6) }, cope: COPPER,
      begin(S) { this.a = S.sm(S.w, S.h, 2, 18, 265); },
      floor(sx, sy, X, Y, n1, n2, r) { const w = 96, v = brick(sx, sy, w, T, T, 266), row = Math.floor(sy / T), i = (sx + (row & 1) * T) % w, j = sy % T; this.R = PLATE; if (v < 0) return 0.06; const rx = Math.min(i, w - i), ry = Math.min(j, T - j), rv = Math.abs(rx - 6) < 2 && Math.abs(ry - 6) < 2, m = this.a(X, Y); if (rv) return (i % 48 < 24 ? 0 : 0) + (j < 24 ? (ry < 6 ? 0.74 : 0.3) : (ry > 6 ? 0.7 : 0.26)); if (m > 0.74 && r > 0.45) { this.R = RUST; return 0.34 + (m - 0.74) * 0.8 + (n2 - 0.5) * 0.2 + (r - 0.7) * 0.2; } return v * 0.56 + 0.12 + (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.14 + (h2(sx >> 4, sy, 267) - 0.5) * 0.05 + (r - 0.5) * 0.05; }, // 刷過的鐵板，有鏽
      deep(sx, sy, r) { const j = sy % 24; this.R = PLATE; return (j === 0 ? 0.03 : j < 3 ? 0.17 : 0.11) + (h2(sy / 24 | 0, 1, 268) - 0.5) * 0.04 + (wn(sx, sy, 32, 3, 269) - 0.5) * 0.05 + (r - 0.5) * 0.02; },
      face(sx, sy, k, d, r, L) {
        if (d < 5) { this.R = COPPER; return d < 2 ? 0.86 : 0.4; } if (L > 40) {
          const gx = (sx + 24) % 288 - 144, gy = (d - 37) / 0.96, q = Math.hypot(gx, gy), an = Math.atan2(gy, gx), g = q < 21 + (Math.cos(an * 12) > 0 ? 4 : 0); if (g && !(q > 9 && q < 16 && Math.cos(an * 5) > -0.3) && q > 3.5) { this.R = COPPER; return 0.6 - gx / 70 - gy / 60 + (q > 18 ? 0.12 : 0) + (q > 16 && q < 17.5 ? -0.24 : 0) + (r - 0.5) * 0.06; } if (q < 27) { this.R = PLATE; return 0.1; } // 牆上的齒輪
          if (d > 13 && d < 21) { const c = sx % 96, t = (d - 13) / 8; this.R = COPPER; return (c < 7 ? 0.16 : 0) + 0.94 - Math.abs(t - 0.3) * 1.2; } if (d >= 21 && d < 24) { this.R = TIMBER; return 0.12; } } // 銅管
        const i = sx % 22, id = h2(Math.floor(sx / 22), sy >> 7, 270); this.R = TIMBER; if (i < 1) return 0.06; return 0.5 + (id - 0.5) * 0.2 + (i < 3 ? 0.1 : i > 19 ? -0.12 : 0) + (vn(sx / 3, d / 26, 271) - 0.5) * 0.2 - k * 0.24 + base(d, L) + (Math.abs(i - 11) < 1.5 && Math.abs(L - d - 16) < 1.5 ? 0.3 : 0);
      },
      decal(S, K) { strew(S, 2601, 76, (x, y, r, c, s) => { if (r < 0.16) { const rx = 11 + s % 9, ry = 6 + s % 4; for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) if ((i / rx) ** 2 + (j / ry) ** 2 + (vn((x + i) / 7, (y + j) / 5, 5) - 0.5) < 0.8) K.mul(x + i, y + j, 0.7); } else if (r < 0.26) { K.pebble(x, y, 2, 2, COPPER); K.pebble(x + 6, y + 2, 1, 1, COPPER); } }); }
    },
    // ───────────── 天外雲宮：白玉地磚嵌金花、紅漆柱、金樑和雕花的白牆，牆外是雲 ─────────────
    heaven: {
      pal: { stone: JADEW.slice(1, 6), bank: JADEW.slice(1, 6) }, cope: GOLD,
      begin(S) { this.a = S.sm(S.w, S.h, 2, 24, 275); },
      floor(sx, sy, X, Y, n1, n2, r) { const i = sx % T, j = sy % T, a = Math.min(i, T - i), b = Math.min(j, T - j), q = a + b, v = brick(sx, sy, T, T, 0, 276), odd = (Math.floor(sx / T) + Math.floor(sy / T)) & 1; if (q < 8) { this.R = GOLD; return q > 6 ? 0.2 : 0.6 - (r - 0.5) * 0.1; } this.R = JADEW; if (v < 0) return 0.26; const ve = Math.abs(Math.sin((X * 0.6 + Y + this.a(X, Y) * 46) * 0.13)); return v * 0.46 + 0.3 - odd * 0.07 + (n1 - 0.5) * 0.14 + (ve < 0.05 ? -0.12 : 0) + (r - 0.5) * 0.03; }, // 大理石紋
      deep(sx, sy, r) { this.R = CLOUDD; const h = wn(sx, sy, 48, 32, 277), g = wn(sx - 8, sy - 8, 48, 32, 277); return 0.42 - (h - g) * 1.1 + (h - 0.5) * 0.3 + (r - 0.5) * 0.02; },
      face(sx, sy, k, d, r, L) {
        const u = pillar(sx + 24, 192, 22); if (u !== null && L > 40) { const cap = d < 8 || L - d < 9; this.R = cap ? GOLD : LACQ; return 0.76 - Math.abs(u + 0.3) * 0.46 - (d === 8 || L - d === 9 ? 0.4 : 0); }
        if (d < 6) { this.R = GOLD; return d < 2 ? 0.9 : d === 5 ? 0.2 : 0.6; } if (L > 40 && d < 20) { const x = sx % 24, y = d - 6, on = y < 6 ? x < 16 : x > 3 && x < 13; this.R = on ? TEAL : LACQ; return on ? 0.7 - (x % 13) * 0.03 - y * 0.02 + (y === 0 || y === 6 ? 0.2 : 0) : 0.2; } // 斗拱
        if (L - d < 11) { this.R = JADEW; return L - d > 9 ? 0.86 : 0.5 - (d % 5 === 0 ? 0.2 : 0); } const x = (sx + 24) % 192 - 96, y = d - 42, fr = L > 40 && Math.abs(x) < 60 && Math.abs(y) < 16; if (fr && (Math.abs(x) > 57 || Math.abs(y) > 13)) { this.R = GOLD; return 0.64; } if (fr) { const a = Math.abs((x + y + 200) % 14), b = Math.abs((x - y + 200) % 14); this.R = a < 2 || b < 2 ? GOLD : LACQ; return a < 2 || b < 2 ? 0.5 : 0.22; } // 雕花窗
        this.R = PLAST; return 0.66 - k * 0.26 + (r - 0.5) * 0.04;
      },
      decal() {}
    },
    // ───────────── 彈弓屋、雜貨鋪、客棧：長木地板、深色的樑柱 ─────────────
    shop: {
      pal: { stone: TIMBER.slice(1, 6) }, cope: TIMBER,
      begin(S) { this.a = S.sm(S.w, S.h, 2, 30, 285); },
      floor(sx, sy, X, Y, n1, n2, r) { return this.wood(sx, sy, X, Y, n1, n2, r); },
      wood(sx, sy, X, Y, n1, n2, r) { const row = Math.floor(sy / 16), L = 150 + (h2(row, 0, 286) * 90 | 0), u = sx + row * 67, p = Math.floor(u / L), i = u - p * L, j = sy % 16, id = h2(row, p, 287); this.R = FLOORW; if (!j || !i) return 0.1; const g = vn(sx / 26 + id * 40, sy / 1.7, 288), kx = i - 20 - id * (L - 50), ky = j - 8, kn = id > 0.6 ? Math.hypot(kx * 0.5, ky) : 9; if (kn < 2.6) return kn < 1.2 ? 0.14 : 0.3; return 0.5 + (id - 0.5) * 0.17 + (g - 0.5) * 0.22 + (j < 2 ? 0.1 : j > 14 ? -0.12 : 0) + (n1 - 0.5) * 0.12 + ((i === 4 || i === L - 4) && (j === 4 || j === 12) ? -0.36 : 0) + (r - 0.5) * 0.03; },
      deep(sx, sy, r) { const j = sy % 32; this.R = DARKW; return (j === 0 ? 0.04 : j < 3 ? 0.42 : 0.26) + (h2(sy / 32 | 0, 2, 289) - 0.5) * 0.08 + (wn(sx, sy, 48, 3, 290) - 0.5) * 0.14 + (r - 0.5) * 0.02; },
      face(sx, sy, k, d, r, L) { const i = sx % 26; this.R = TIMBER; if (i < 1) return 0.08; return 0.52 + (h2(Math.floor(sx / 26), 1, 291) - 0.5) * 0.16 + (vn(sx / 3, d / 24, 292) - 0.5) * 0.18 - k * 0.24 + base(d, L); },
      decal() {}
    }
  };

  // 牆頂：靠房間那一圈是壓條（e 是離房間幾個像素），再進去是走不到的實心部分，畫暗一點、安靜一點，房間才會突出
  G.wallTop = function (H, sx, sy, e, r, thick) {
    if (H.rough) { // 天然岩壁：邊緣是一圈參差不齊的亂石，不是整齊的壓條
      const w = 17 + (vn(sx / 10, sy / 10, 321) - 0.5) * 16; if (e < 1) { H.R = H.cope; return 0; }
      if (e >= w && thick) { const v = H.deep(sx % 192, sy % 192, r); return e < w + 8 ? v * (0.4 + (e - w) * 0.075) : v; }
      const Q = grit(), q = cellAt(Q, sx * 0.62, sy * 0.62); if (H.moss && vn(sx / 15, sy / 15, 322) > 0.6) { H.R = H.moss; return 0.42 + (e < 3 ? 0.2 : 0) + (r - 0.5) * 0.2; }
      H.R = H.cope; return 0.2 + Q.v[q] * 0.6 + (e < 3 ? 0.22 : 0) - (thick && e > w - 4 ? 0.2 : 0) + (r - 0.5) * 0.05;
    }
    if (e < 1) { H.R = H.cope; return 0; } if (e < 14) { H.R = H.cope; const joint = sx % 48 === 0 || sy % 48 === 0; return joint ? 0.14 : e < 3 ? 0.84 : e > 11 ? 0.26 : 0.56 + (h2(sx / 48 | 0, sy / 48 | 0, 299) - 0.5) * 0.14 + (r - 0.5) * 0.05; }
    if (!thick) { H.R = H.cope; return (H.flat || 0.44) + (h2(sx / 48 | 0, sy / 48 | 0, 299) - 0.5) * 0.04 + (r - 0.5) * 0.05 - (sx % 48 === 0 || sy % 48 === 0 ? 0.2 : 0); }
    const v = H.deep(sx % 192, sy % 192, r); return e < 24 ? v * (0.45 + (e - 14) * 0.055) : v;
  };
})();
