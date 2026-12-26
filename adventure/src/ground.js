'use strict';
// 各區自己的地面、崖壁和地上的小東西（野外每一區；雲來鎮照 world.js 的共用畫法）。只管長相，碰撞照格子算。
// 每一區：g 地面、p 路面、top 崖頂、face 崖壁正面，都是「算出亮度 v，並把要用的色階放在 th.R」；decal 是最後撒上去的小東西。
// 座標：sx、sy 是 2 倍密度的像素，X、Y 是美術單位（一格 24）
(function () {
  const { hash2: h2, vnoise: vn, rgb } = G, P = G.paint, ramp = P.ramp, cl = (v, a, b) => v < a ? a : v > b ? b : v, T = 48;
  const cellAt = (Q, x, y) => ((y | 0) % Q.H) * Q.W + (x | 0) % Q.W;
  const TX = {}, tex = (k, ...a) => TX[k] || (TX[k] = G.cellTex(...a)), flag = () => tex('flag', 12, 34, 1.3, 90), bed = () => tex('bed', 10, 46, 1.4, 93), grit = () => tex('grit', 24, 11, 1.2, 96), mudc = () => tex('mud', 14, 30, 1.15, 99), rift = () => tex('rift', 6, 92, 1.2, 102), hexa = () => tex('hexa', 16, 19, 1.3, 105);
  // 草皮的筆觸：一根根短短的直線，亮暗交錯，近看才不會是一片糊
  const blade = (sx, sy) => { const r = h2(sx, (sy + h2(sx, 7, 3) * 5) >> 2, 41); return r < 0.13 ? -0.13 : r > 0.88 ? 0.13 : 0; };

  // ───────────── 地上的小東西（直接畫進地面）─────────────
  function kit(a) {
    const px = (x, y, c, al) => a.px(x | 0, y | 0, c, al), mul = (x, y, k) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= a.w || y >= a.h) return; const i = (y * a.w + x) * 4; a.d[i] *= k; a.d[i + 1] *= k; a.d[i + 2] = a.d[i + 2] * k + 3; };
    const K = {
      px, mul,
      shade(x, y, rx, ry, k) { for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) { const d = (i / rx) ** 2 + (j / ry) ** 2; if (d < 1) mul(x + i, y + j, k + (1 - k) * d); } },
      tuft(x, y, R, n, h, s) { // 一叢草：葉子往外彎，根暗尖亮
        for (let b = 0; b < n; b++) { const o = (b - (n - 1) / 2), H = h * (0.65 + h2(b, s, 5) * 0.5) - Math.abs(o) * 0.8, ln = o * 0.9 + (h2(b, s, 6) - 0.5) * 2; for (let t = 0; t <= H; t++) { const k = t / H; px(x + o * 1.2 + ln * k * k * 2, y - t, R[Math.min(R.length - 1, 1 + k * (R.length - 2) | 0)]); } }
      },
      pebble(x, y, w, h, R) { K.shade(x + w * 0.4, y + h * 0.9, w * 0.9 | 0, h * 0.6 | 0 || 1, 0.6); for (let j = -h; j <= h; j++) for (let i = -w; i <= w; i++) if ((i / (w + 0.4)) ** 2 + (j / (h + 0.4)) ** 2 <= 1) px(x + i, y + j, P.pick(R, 0.62 - i / w * 0.22 - j / h * 0.34)); },
      crack(x, y, len, s, dark, lite) { let a0 = h2(s, 1, 8) * 6.28; for (let k = 0; k < len; k++) { if (k % 5 === 0) a0 += (h2(s, k, 9) - 0.5) * 1.5; x += Math.cos(a0); y += Math.sin(a0) * 0.7; px(x, y, dark); if (lite) px(x, y + 1, lite, 110); if (k === len >> 1 && len > 14) K.crack(x, y, len * 0.45 | 0, s + 71, dark, lite); } },
      pat(x, y, rows, pal, flip) { rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[flip ? r.length - 1 - i : i]]; if (c) px(x + i, y + j, c); } }); },
      lily(x, y, s, big) { // 彼岸花：一根細莖，頂上一圈往外翻的細長花瓣和花絲
        const st = rgb('#3a5a44'), c = [rgb('#7a1424'), rgb('#c8202c'), rgb('#f0503c'), rgb('#ffa078')], h = big ? 13 : 9; for (let t = 0; t < h; t++) px(x + Math.sin(t * 0.3 + s) * 0.8, y - t, st);
        const Y = y - h; for (let b = 0; b < 7; b++) { const an = -Math.PI * (b + 0.5) / 7, L = (big ? 7 : 5) * (0.8 + h2(b, s, 3) * 0.4); for (let t = 0; t <= L; t++) { const k = t / L; px(x + Math.cos(an) * t, Y + Math.sin(an) * t * 0.9 + k * k * 3.2, c[k < 0.3 ? 1 : k < 0.75 ? 2 : 3]); } if (b % 2) px(x + Math.cos(an) * (L + 2), Y + Math.sin(an) * (L + 1), c[3]); } px(x, Y, c[0]); px(x + 1, Y, c[0]);
      },
      leaf(x, y, s, R) { // 一片落葉：細細長長的，一頭亮一頭暗
        const an = h2(s, 1, 14) * 6.28, L = 3 + h2(s, 2, 14) * 3, c = Math.cos(an), d = Math.sin(an) * 0.7, k = 1 + h2(s, 3, 14) * (R.length - 2) | 0; for (let t = -L; t <= L; t++) { px(x + c * t, y + d * t, R[t < 0 ? k : Math.min(R.length - 1, k + 1)]); if (Math.abs(t) < L * 0.55) px(x + c * t, y + d * t + 1, R[k - 1]); }
      },
      maple(x, y, s, R) { const k = 1 + h2(s, 4, 14) * (R.length - 2) | 0; mul(x + 1, y + 3, 0.7); mul(x + 2, y + 3, 0.7); for (const [i, j, e] of [[0, -2, 1], [-2, 0, 1], [-1, 0, 1], [0, 0, 0], [1, 0, 0], [2, 0, 0], [0, -1, 1], [-1, 1, 0], [1, 1, -1], [0, 1, -1], [0, 2, -1]]) px(x + i, y + j, R[cl(k + e, 0, R.length - 1)]); },
      fern(x, y, s, R) { for (let b = 0; b < 5; b++) { const o = (b - 2) / 2, L = 9 + h2(b, s, 15) * 4; for (let t = 0; t < L; t++) { const k = t / L, X = x + o * k * 11, Y = y - Math.sin(k * 2.1) * (9 - Math.abs(o) * 3), c = R[cl(2 + k * 3 | 0, 0, R.length - 1)]; px(X, Y, c); if (t & 1) { px(X - 1, Y + 1, R[2]); px(X + 1, Y + 1, R[1]); if (k < 0.7) { px(X - 2, Y + 2, R[2]); px(X + 2, Y + 2, R[1]); } } } } },
      reed(x, y, s, R, HD) { const n = 3 + s % 3; for (let b = 0; b < n; b++) { const H = 15 + h2(b, s, 16) * 11, ln = (h2(b, s, 17) - 0.5) * 9, X = x + (b - n / 2) * 3; for (let t = 0; t <= H; t++) { const k = t / H; px(X + ln * k * k, y - t, R[cl(1 + k * 4 | 0, 0, R.length - 1)]); if (HD && b % 2 === 0 && k > 0.72 && k < 0.95) { px(X + ln * k * k + 1, y - t, HD[1]); px(X + ln * k * k - 1, y - t, HD[2]); px(X + ln * k * k, y - t, HD[2]); } } } },
      curl(x, y, r, s, dark, lite) { // 祥雲紋：一個往裡捲的圈，拖著一條長尾巴
        const f = s & 1 ? 1 : -1, P2 = (X, Y) => { px(X, Y, dark); px(X, Y + 1, dark, 90); px(X, Y - 1, lite, 150); }; for (let t = 0; t < 70; t++) { const k = t / 70, an = k * 9.4, q = r * (1 - k * 0.82); P2(x + f * Math.cos(an) * q, y - Math.sin(an) * q * 0.72); } for (let t = 0; t < r * 3; t++) P2(x + f * (r + t * 0.1 - t), y + r * 0.74 + Math.sin(t / r * 1.6) * 1.6 - Math.max(0, r - t) * 0.72 * (t < r ? 1 - t / r : 0));
      },
      prints(x, y, s, k) { const an = (h2(s, 5, 14) - 0.5) * 1.2 + (s & 1 ? 0 : 1.57), c = Math.cos(an), d = Math.sin(an); for (let i = 0; i < 7; i++) { const o = i & 1 ? 3 : -3, X = x + c * i * 9 - d * o, Y = y + d * i * 7 + c * o; for (let j = -1; j < 2; j++) for (let e = -2; e < 2; e++) if (Math.abs(j) + Math.abs(e) < 3) mul(X + e, Y + j, k); } },
      gear(x, y, r, R, s) { // 半埋在地裡的齒輪
        const n = r > 9 ? 10 : 8; K.shade(x + 1, y + 2, r + 3, r * 0.8 + 3 | 0, 0.55);
        for (let j = -r - 3; j <= r + 3; j++) for (let i = -r - 3; i <= r + 3; i++) { const v = j / 0.8, d = Math.hypot(i, v), an = Math.atan2(v, i) + s, rr = r + (Math.cos(an * n) > 0.1 ? 2.4 : 0); if (d > rr || d < r * 0.24 || (d > r * 0.45 && d < r * 0.72 && Math.cos(an * 4) > -0.45) || j > r * (0.2 + h2(s * 9 | 0, 1, 2) * 0.7)) continue; px(x + i, y + j, P.pick(R, 0.56 - i / r * 0.2 - v / r * 0.24 + (d > rr - 1.6 ? 0.14 : 0) + (h2(x + i, y + j, 4) - 0.5) * 0.16)); }
      }
    };
    return K;
  }
  // 依格子撒東西：每 step 個像素試一次，fn(x, y, 亂數, 格子的代號)
  const strew = (S, seed, step, fn) => { for (let j = 0; j < S.H; j += step) for (let i = 0; i < S.W; i += step) { const x = i + h2(i, j, seed) * step | 0, y = j + h2(i, j, seed + 1) * step | 0, c = S.at(x, y); if ('._kd'.includes(c || '#')) if (S.same(x, y)) fn(x, y, h2(i, j, seed + 2), c, i * 7 + j); } };

  G.groundKit = { flag, bed, grit, rift, cellAt, strew }; // 室內（halls.js）也用

  // 一階一階的岩台：用起伏的高度切成幾層，每層的下緣是一道小崖壁、上緣受光
  function terrace(th, sx, sy, X, Y, n, wall, fine) {
    const f = (x, y) => (th.a(x, y) * (1 - fine) + th.b(x, y) * fine) * n, h = f(X, Y), L = h | 0, W = th.w, H = th.h; let v = 0;
    const up = Y > 3.2 ? f(X, Y - 3.2) : h; if ((up | 0) > L) return -wall * (0.75 + 0.5 * h2(sx, sy >> 2, 12)); // 上一層的崖壁
    if (Y > 5.5 && (f(X, Y - 5.5) | 0) > L) v -= 0.13; // 崖壁的影子
    if (Y < H - 1.2 && (f(X, Y + 1.2) | 0) < L) v += 0.3; else if (X > 1.2 && (f(X - 1.2, Y) | 0) < L) v += 0.18; else if (X < W - 1.2 && (f(X + 1.2, Y) | 0) < L) v -= 0.18;
    return v + (h - L - 0.5) * 0.1;
  }

  const SOIL = ramp(['#221b2c', '#3b303e', '#5a4850', '#7e6664', '#a48a78'], 7), DRY = ramp(['#18222f', '#293845', '#425850', '#6a7a60', '#9a9a6c', '#c8be88'], 8), TOMB = ramp(['#1a1d2c', '#343a4e', '#565f74', '#828c98', '#b4bcb8', '#dfe2cc'], 8), BONE = ramp(['#4a4450', '#968c84', '#d8d0b4', '#f6f0d8'], 5);
  const HIGH = ramp(['#101a2a', '#1b2f3a', '#2d4b4a', '#4a6d5b', '#76906c', '#a9b487'], 8), SLATE = ramp(['#141828', '#272e42', '#434c62', '#667186', '#929dab', '#c4ccc8'], 8), GRAVEL = ramp(['#1e2032', '#363a4e', '#565a6c', '#7b7f8c', '#a6a9aa'], 7);
  const DUNE = ramp(['#8c5238', '#b87848', '#d69c5a', '#eabc78', '#f7d99c', '#fff0c8'], 9), CLAY = ramp(['#5e3428', '#84523a', '#a8744a', '#c49462', '#dcb480'], 7), SANDST = ramp(['#4c2428', '#7c3e30', '#a85e3a', '#cc824c', '#e4a86c', '#f6d09a'], 9);
  const ASH = ramp(['#1e1820', '#36292a', '#564434', '#786044', '#9c825a', '#c6aa78'], 8), BRICK = ramp(['#241a22', '#46302e', '#704a3c', '#96684c', '#ba8c64', '#dcb688'], 8), ROAD = ramp(['#22202c', '#403c46', '#646060', '#8c867c', '#b4aa94', '#d8ceb0'], 8), IRON = ramp(['#16161f', '#2c2d3a', '#474a5a', '#6a6e7c', '#9a9c9e', '#d0ccbc'], 8), RUST = ramp(['#1a161c', '#33272b', '#52393a', '#75504a', '#9c7060', '#c49a7c'], 8), COPPER = ramp(['#2e1a1a', '#6a3624', '#a85c32', '#d88c4c', '#f8c888'], 6), WALLB = ramp(['#1e141c', '#3e2526', '#66392e', '#8c5239', '#b0734c', '#d09a6c'], 8);
  const POOL = ramp(['#0a1420', '#16303a', '#2a5456', '#5a8a7c', '#b4d8b4'], 7), GOLDE = ramp(['#6a3a1c', '#a8702c', '#e0ac44', '#f8d878', '#fff6c8'], 6);
  const bones = ['.www......www.', 'wwwww....wwwww', 'wwgwwwwwwwwgww', '.wwwwggggwwww.', 'wwgww....wwgww', '.gg........gg.'], skull = ['..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'wkkwwwkkw', 'wkkwgwkkw', 'gwwwkwwwg', '.gwwwwwg.', '..wgwgw..', '..g.g.g..'], BP = { w: BONE[3], g: BONE[1], k: [24, 18, 28] };

  const MOSSG = ramp(['#0c2428', '#183f36', '#2c6444', '#4c8a4c', '#84b458', '#cadb8a'], 9), LOAM = ramp(['#30262a', '#54443c', '#7c6852', '#a48e6e', '#ccbc96'], 7), LEAFB = ramp(['#4a3a24', '#7c6230', '#b09040', '#d8c468', '#f0e6a4'], 6), MOSSR = ramp(['#16242a', '#304644', '#56705c', '#84987a', '#b8c49c', '#e2e6c0'], 8);
  const AUTG = ramp(['#1c2820', '#38461e', '#626824', '#92882e', '#c4aa48', '#ecd280'], 9), RSAND = ramp(['#4e2022', '#80402e', '#ac603c', '#cc8454', '#e8b27c'], 7), RCLAY = ramp(['#2c1218', '#5c2a22', '#8c4830', '#b46c44', '#dc9c68'], 6), MAPLE = ramp(['#2e0f1e', '#641c26', '#a63428', '#d8602e', '#f09c44', '#ffdc90'], 9), AUREA = ramp(['#2c1a1a', '#643c1e', '#a87028', '#d8a236', '#f2cc60', '#fff2ae'], 9), OLIVE = ramp(['#141f1e', '#2c3c22', '#566226', '#8c8a32', '#c4b04c', '#ecdc8c'], 9), RIVST = ramp(['#241a26', '#4c3c44', '#7c6660', '#aa9280', '#d6c0a0', '#f2e4c4'], 8);
  const CIND = ramp(['#140d14', '#271a20', '#40292a', '#5e3f3a', '#825c4e', '#ac8468'], 8), COALP = ramp(['#28131a', '#4e2622', '#7a3e2e', '#a05c40', '#c88a60'], 7), BASALT = ramp(['#100d16', '#241f2c', '#3e3644', '#5e525e', '#887878', '#bca89c'], 8), EMB = ramp(['#5a1810', '#a83414', '#e8681c', '#ffb040', '#ffe890'], 6);
  const SNOW = ramp(['#6c7eb4', '#92a6d2', '#b6c8e8', '#d4e2f5', '#ecf4fd', '#ffffff'], 9), FROZE = ramp(['#3c4668', '#5e6e92', '#8696b4', '#acb8d0', '#d4dcea'], 7), FROCK = ramp(['#181e3c', '#303a5e', '#526282', '#8090ac', '#b4c2d8', '#e4ecf6'], 8), ICE = ramp(['#23609e', '#4088c6', '#6cb2e2', '#9cd4f2', '#d0f0fc', '#ffffff'], 8), FIR = ramp(['#081e2a', '#103638', '#1e5648', '#387a5a', '#6aa478', '#a8cca0'], 8);
  const MUCK = ramp(['#0c181c', '#1a2c2a', '#304836', '#50683e', '#7e8c4c', '#b6ba6c'], 8), MIRE = ramp(['#14121a', '#2a2428', '#463a36', '#685846', '#908060'], 7), BOGT = ramp(['#081416', '#132826', '#234434', '#3e643e', '#728a4a', '#b0b268'], 9), BOGR = ramp(['#0f1520', '#243032', '#435048', '#6a765e', '#98a07c', '#ccd0a4'], 8); BOGT.hang = ramp(['#1c302c', '#3e5a40', '#7a9060', '#b4c088'], 5);
  const CLOUD = ramp(['#867cc0', '#aca6da', '#cecdee', '#e8e8f8', '#faf5f4', '#ffffff'], 10), JADEP = ramp(['#8a5c34', '#ba8a48', '#deb464', '#f2d68c', '#fff4cc'], 8), JADER = ramp(['#4e4a80', '#7c7aac', '#a8aace', '#d0d6e6', '#eef2ee', '#ffffff'], 8);
  const REED = ramp(['#2c3a20', '#5c6c2c', '#9a9c3c', '#d4c45c', '#f6e8a0'], 7), HALO = [EMB[1], EMB[2], EMB[4]];
  // 每一格離某種格子幾格遠（最多算 n 格）
  const distTo = (S, set, n) => { const D = new Uint8Array(S.mw * S.mh).fill(n + 1); for (let y = 0; y < S.mh; y++) for (let x = 0; x < S.mw; x++) if (set.includes(S.grid[y][x])) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < S.mw && Y < S.mh) D[Y * S.mw + X] = Math.min(D[Y * S.mw + X], Math.max(Math.abs(i), Math.abs(j))); } return D; };
  // 水邊的草：長在水上方那一格的下緣
  const shore = (S, K, set, p, fn) => { for (let y = 0; y < S.mh - 1; y++) for (let x = 0; x < S.mw; x++) if ('._'.includes(S.grid[y][x]) && set.includes(S.grid[y + 1][x])) for (let i = 0; i < 4; i++) if (vn((x * 4 + i) / 3.2, y * 5, 19) > 1 - p && h2(x * 4 + i, y, 18) < 0.8) fn(x * T + i * 12 + h2(x, i, y) * 9 | 0, y * T + 42 + h2(i, x, y) * 5 | 0, x * 7 + y * 3 + i); };

  G.terra = {
    // ───────────── 迷霧竹林：青苔地、滿地的竹葉、泥土小路上零星的踏腳石 ─────────────
    bamboo: {
      pal: { grass: MOSSG, grassTop: MOSSG, sand: LOAM }, rock: MOSSR, bush: ramp(['#0c2428', '#183f36', '#2f6a3e', '#5c9a46', '#9cc65a', '#def09a'], 9), bamboo: ramp(['#12302c', '#22563a', '#44803c', '#78ac48', '#b4d468', '#eaf4ac'], 9),
      begin(S) { this.a = S.sm(S.w, S.h, 4, 34, 105); this.b = S.sm(S.w, S.h, 2, 9, 106); this.near = distTo(S, 'B', 1); this.mw = S.mw; },
      lit(X, Y) { return this.a(X, Y) + (this.b(X, Y) - 0.5) * 0.4 + (this.near[(Y / 24 | 0) * this.mw + (X / 24 | 0)] < 2 ? 0.12 : -0.05); },
      g(sx, sy, X, Y, n1, n2, r) {
        const s = this.lit(X, Y) - 0.76 + (r - 0.5) * 0.16; if (s > 0) { this.R = LOAM; return 0.32 + (n2 - 0.5) * 0.3 + (n1 - 0.5) * 0.3 + (r - 0.5) * 0.14; } // 落葉底下的泥土
        this.R = MOSSG; const m = this.b(X, Y); return 0.42 + (n1 - 0.5) * 0.6 + (n2 - 0.5) * 0.3 + (m > 0.62 ? 0.1 : 0) + (r - 0.5) * 0.08 + blade(sx, sy) * 0.8 - (s > -0.04 ? 0.1 : 0);
      },
      p(sx, sy, X, Y, n1, n2, r, rim) {
        const Q = flag(), q = cellAt(Q, sx, sy); if (Q.id[q] > 0.7 + rim * 0.6 + (n1 - 0.5) * 0.3) { this.R = this.b(X, Y) > 0.6 && r > 0.3 ? MOSSG : MOSSR; return 0.08 + Q.v[q] * 0.8 + (n2 - 0.5) * 0.2 + (r - 0.5) * 0.05; }
        const e = grit(), u = cellAt(e, sx, sy); this.R = LOAM; return 0.5 + (n1 - 0.5) * 0.34 + (n2 - 0.5) * 0.24 + (e.v[u] - 0.5) * 0.2 + (r - 0.5) * 0.08;
      },
      decal(S, K) {
        strew(S, 701, 9, (x, y, r, c, s) => { const l = this.lit(x / 2, y / 2); if (r < (l > 0.7 ? 0.8 : l > 0.6 ? 0.34 : 0.1)) K.leaf(x, y, s, LEAFB); });
        strew(S, 711, 21, (x, y, r, c, s) => { if (c === '.' && r < 0.34 && S.is(x, y, MOSSG)) K.tuft(x, y, MOSSG, 3 + s % 3, 6 + r * 14, s); });
        strew(S, 721, 62, (x, y, r, c, s) => { if (c !== '.') { if (r < 0.25) K.pebble(x, y, 3, 2, MOSSR); return; } if (r < 0.34) { K.fern(x, y, s, MOSSG); K.fern(x + 11, y + 4, s + 3, MOSSG); } else if (r < 0.52) { K.pebble(x, y, 6, 4, MOSSR); K.pebble(x + 10, y + 3, 3, 2, MOSSR); } else if (r < 0.64) for (let i = 0; i < 4; i++) { const X = x + h2(s, i, 1) * 22 | 0, Y = y + h2(s, i, 2) * 12 | 0; K.px(X, Y - 1, [250, 250, 236]); K.px(X - 1, Y, [240, 240, 220]); K.px(X + 1, Y, [220, 224, 210]); K.px(X, Y, [240, 200, 90]); K.px(X, Y + 1, [206, 214, 200]); } });
      }
    },
    // ───────────── 赤沙河：秋天的河岸，紅沙路、金黃的草、水邊的蘆葦、滿地紅葉 ─────────────
    redriver: {
      pal: { grass: AUTG, grassTop: AUTG, sand: RSAND, bank: RCLAY }, rock: RIVST, bush: OLIVE, trees: [MAPLE, OLIVE, AUREA, MAPLE, OLIVE, AUREA],
      begin(S) { this.a = S.sm(S.w, S.h, 4, 40, 115); this.b = S.sm(S.w, S.h, 2, 11, 116); this.wet = distTo(S, '~=r', 1); this.mw = S.mw; },
      g(sx, sy, X, Y, n1, n2, r) {
        const s = this.a(X, Y) + (this.b(X, Y) - 0.5) * 0.5 - 0.9 + (r - 0.5) * 0.16; if (s > 0) { this.R = RSAND; return 0.3 + (n2 - 0.5) * 0.3 + (r - 0.5) * 0.16; }
        this.R = AUTG; return 0.42 + (n1 - 0.5) * 0.6 + (n2 - 0.5) * 0.34 + (r - 0.5) * 0.07 + blade(sx, sy) - (s > -0.03 ? 0.12 : 0);
      },
      p(sx, sy, X, Y, n1, n2, r, rim) { const w = this.b(X, Y), rp = Math.sin((Y + w * 16 + X * 0.12) * 1.5), wet = this.wet[(Y / 24 | 0) * this.mw + (X / 24 | 0)] < 2 ? 0.08 : 0; this.R = RSAND; return 0.54 - wet + (n1 - 0.5) * 0.34 + (n2 - 0.5) * 0.2 + rp * Math.max(0, w - 0.42) * 0.22 + (r - 0.5) * 0.12; },
      decal(S, K) {
        strew(S, 801, 16, (x, y, r, c, s) => { if (c === '.' && r < 0.36 && S.is(x, y, AUTG)) K.tuft(x, y, AUTG, 3 + s % 3, 6 + r * 16, s); });
        strew(S, 811, 25, (x, y, r, c, s) => { if (this.b(x / 2, y / 2) + this.a(x / 2, y / 2) > 0.98 ? r < 0.7 : r < 0.12) K.maple(x, y, s, s % 3 ? MAPLE : AUREA); });
        strew(S, 821, 70, (x, y, r, c, s) => { if (r < 0.24) { K.pebble(x, y, 5, 3, RIVST); K.pebble(x + 9, y + 3, 3, 2, RIVST); K.pebble(x - 5, y + 5, 2, 1, RIVST); } else if (r < 0.4 && c === '.') K.fern(x, y, s, OLIVE); });
        shore(S, K, '~', 0.48, (x, y, s) => K.reed(x, y, s, REED, s % 2 ? RCLAY : null));
      }
    },
    // ───────────── 赤焰谷：火山灰、冷掉的玄武岩、熔岩旁邊縫裡透出的紅光、柱狀的岩壁 ─────────────
    ash: {
      deep: { fog: [112, 44, 32], mist: [74, 44, 48], cap: null, lava: true, tuft: null, flash: [255, 140, 50] }, pal: { grass: CIND, grassTop: BASALT, sand: COALP }, high: 34, rock: BASALT, dead: Object.assign(ramp(['#0c0a10', '#1e1a20', '#38303a', '#584c54', '#887a7c'], 7), { ember: HALO }),
      begin(S) { this.w = S.w; this.h = S.h; this.a = S.sm(S.w, S.h, 4, 42, 125); this.b = S.sm(S.w, S.h, 2, 12, 126); const near = distTo(S, 'l', 3); this.heat = (X, Y) => { let f = 0; const x = X / 24 - 0.5, y = Y / 24 - 0.5, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, q = (a, b) => 1 - near[cl(b, 0, S.mh - 1) * S.mw + cl(a, 0, S.mw - 1)] / 4; f = (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; return f; }; },
      crack(sx, sy, X, Y, n2) { const h = this.heat(X, Y) + (this.b(X, Y) - 0.5) * 0.7; if (h > 0.62) { this.R = EMB; return cl((h - 0.6) * 1.5, 0.05, 0.62); } this.R = CIND; return 0.05; },
      g(sx, sy, X, Y, n1, n2, r) {
        const s = this.a(X, Y) + (this.b(X, Y) - 0.5) * 0.3 + this.heat(X, Y) * 0.22 - 0.62; // 越靠近熔岩，露出來的玄武岩越多
        if (s > 0) { const Q = bed(), q = cellAt(Q, sx, sy); if (Q.id[q] < 0) return this.crack(sx, sy, X, Y, n2); this.R = BASALT; return 0.14 + Q.v[q] * 0.52 + (n2 - 0.5) * 0.2 + (r - 0.5) * 0.07 - (s < 0.02 ? 0.12 : 0); }
        const e = grit(), u = cellAt(e, sx, sy); this.R = CIND; return 0.44 + (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.28 + (e.v[u] - 0.5) * 0.2 + (r - 0.5) * 0.12;
      },
      p(sx, sy, X, Y, n1, n2, r, rim) { const Q = flag(), q = cellAt(Q, sx, sy); if (Q.id[q] > 0.6 + rim * 0.8 + (n1 - 0.5) * 0.4) { this.R = BASALT; return 0.12 + Q.v[q] * 0.7 + (r - 0.5) * 0.06; } const e = grit(), u = cellAt(e, sx, sy); this.R = COALP; return 0.5 + (n1 - 0.5) * 0.32 + (e.v[u] - 0.5) * 0.4 + (n2 - 0.5) * 0.2 + (r - 0.5) * 0.07; },
      top(sx, sy, X, Y, r) { const Q = hexa(), q = cellAt(Q, sx, sy); this.R = BASALT; return 0.16 + Q.v[q] * 0.62 + (Q.id[q] < 0 ? -0.06 : (Q.id[q] - 0.5) * 0.16) + (this.b(X, Y) - 0.5) * 0.16 + (r - 0.5) * 0.05; }, // 一根根六角石柱的頂面
      face(sx, sy, k, d, r) { const c = sx / 15 + vn(sx / 60, sy >> 7, 127) * 0.4, i = c | 0, u = c - i, drop = h2(i, sy >> 7, 128) * 13; this.R = BASALT; if (d < drop) return 0.66 - u * 0.24 + (r - 0.5) * 0.06; const br = (d + h2(i, 3, 129) * 40) % (22 + h2(i, 4, 129) * 18); return 0.6 - k * 0.34 + (h2(i, 5, 129) - 0.5) * 0.14 - Math.abs(u - 0.3) * 0.62 - (u < 0.08 || u > 0.93 ? 0.3 : 0) - (br < 1.4 ? 0.24 : br < 3 ? -0.12 : 0) + (d < drop + 2 ? 0.2 : 0) + (r - 0.5) * 0.05; },
      decal(S, K) {
        strew(S, 901, 52, (x, y, r, c, s) => { if (r < 0.2) { K.pebble(x, y, 5, 4, BASALT); K.pebble(x + 9, y + 3, 3, 2, BASALT); } else if (r < 0.36) { K.pebble(x, y, 2, 2, BASALT); K.pebble(x + 6, y + 2, 2, 1, BASALT); K.pebble(x + 2, y + 6, 1, 1, BASALT); } else if (r < 0.46 && c === '.') K.tuft(x, y, ramp(['#1c1418', '#4a3230', '#8a6048', '#c49a6c'], 5), 4, 9, s); });
        strew(S, 911, 120, (x, y, r, c, s) => { if (c !== '.') return; if (r < 0.2) K.pat(x, y, bones, BP, s & 1); else if (r < 0.55) K.crack(x, y, 44, s, CIND[0], this.heat(x / 2, y / 2) > 0.3 ? EMB[2] : CIND[5]); });
      }
    },
    // ───────────── 寒霜嶺：風吹出來的雪丘、腳印、裂了紋的冰湖、掛著冰柱的岩壁 ─────────────
    snow: {
      deep: { fog: [140, 162, 208], mist: [226, 236, 252], cap: true, tuft: null, flash: [255, 255, 255] }, pal: { grass: SNOW, grassTop: SNOW, sand: FROZE, bank: FROCK }, high: 30, rock: FROCK, pine: FIR, ice: true,
      begin(S) {
        this.w = S.w; this.h = S.h; this.a = S.sm(S.w, S.h, 4, 52, 135); this.b = S.sm(S.w, S.h, 2, 20, 136); const M = new Uint8Array(S.mw * S.mh), N = this.icy = new Uint8Array(S.mw * S.mh); this.mw = S.mw; const at = (x, y) => (S.grid[y] || [])[x];
        for (let y = 0; y < S.mh; y++) for (let x = 0; x < S.mw; x++) if (at(x, y) === 'i' || (at(x, y) === 'o' && (at(x - 1, y) === 'i') + (at(x + 1, y) === 'i') + (at(x, y - 1) === 'i') + (at(x, y + 1) === 'i') >= 2)) { M[y * S.mw + x] = 1; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (at(x + i, y + j)) N[(y + j) * S.mw + x + i] = 1; }
        const on = (i, j) => i >= 0 && j >= 0 && i < S.mw && j < S.mh && M[j * S.mw + i] ? 1 : 0; this.iceAt = (X, Y) => G.softEdge(X, Y, 11, on);
      },
      hgt(x, y) { return this.a(cl(x + y * 0.3, 0, this.w - 5), cl(y, 0, this.h - 5)); },
      g(sx, sy, X, Y, n1, n2, r) {
        let v = 0;
        if (this.icy[(Y / 24 | 0) * this.mw + (X / 24 | 0)]) { const f = this.iceAt(X, Y);
          if (f > 0.5) { const Q = rift(), q = cellAt(Q, sx, sy), w = this.b(X, Y), gl = (X + Y * 1.6 + this.a(X, Y) * 60) % 58; this.R = ICE; if (f < 0.53) return 0.12; if (Q.id[q] < 0 && w > 0.52) return 0.66 + (w - 0.5) * 0.9; return 0.56 - Math.min(0.14, (f - 0.5) * 0.3) + (n1 - 0.5) * 0.4 + (w - 0.5) * 0.2 + (gl < 3 && w > 0.5 ? 0.2 : gl > 7 && gl < 8.2 && w > 0.5 ? 0.14 : 0) + (f < 0.62 ? 0.16 : 0) + (r < 0.004 ? 0.4 : 0); }
          if (f > 0.42) v = f > 0.47 ? 0.16 : -0.1; }
        const h = this.hgt(X, Y), sl = (h - this.hgt(X - 7, Y - 5)) * 1.7, w = this.b(X, Y), rp = Math.sin((Y * 0.8 - X * 0.3 + w * 22) * 0.8); this.R = SNOW;
        return 0.66 - sl + v + (n2 - 0.5) * 0.14 + rp * cl((w - 0.45) * 0.2, 0, 0.06) + (r - 0.5) * 0.04 + (r > 0.9965 ? 0.4 : 0);
      },
      p(sx, sy, X, Y, n1, n2, r, rim) { const Q = flag(), q = cellAt(Q, sx, sy); if (this.b(X, Y) > 0.66 + (r - 0.5) * 0.08) { this.R = SNOW; return 0.56 + (n2 - 0.5) * 0.2; } if (Q.id[q] > 0.5 + rim + (n1 - 0.5) * 0.4) { this.R = FROCK; return 0.24 + Q.v[q] * 0.74 + (r - 0.5) * 0.05; } const e = grit(), u = cellAt(e, sx, sy); this.R = FROZE; return 0.54 + (e.v[u] - 0.5) * 0.4 + (n1 - 0.5) * 0.3 + (r - 0.5) * 0.06; },
      top(sx, sy, X, Y, r) { const h = this.hgt(X, Y), sl = (h - this.hgt(X - 6, Y - 5)) * 1.6; this.R = SNOW; return 0.74 - sl + (this.b(X, Y) - 0.5) * 0.12 + (r - 0.5) * 0.04; },
      face(sx, sy, k, d, r) {
        const lip = 5 + vn(sx / 9, sy >> 7, 137) * 9; if (d < lip) { this.R = SNOW; return 0.86 - d / lip * 0.42; } // 崖頂垂下來的積雪
        const c = sx / 7 | 0, u = (sx % 7) / 7, L = h2(c, sy >> 7, 138), len = lip + (L > 0.52 ? 8 + (L - 0.52) * 46 : 0), wd = (1 - (d - lip) / (len - lip + 0.1)) * 0.5; if (d < len && Math.abs(u - 0.45) < wd) { this.R = ICE; return 0.72 - (u - 0.45) * 0.7 - (d - lip) / 60; } // 冰柱
        const Q = bed(), q = cellAt(Q, sx * 1.2, sy * 0.7 + 40); this.R = FROCK; return 0.5 - k * 0.3 + (Q.v[q] - 0.5) * 0.7 + (r - 0.5) * 0.05;
      },
      decal(S, K) {
        const DG = ramp(['#4a5a72', '#7a7c70', '#b4a884', '#e0d8b8'], 5), clear = (x, y) => !this.icy[(y / T | 0) * S.mw + (x / T | 0)];
        strew(S, 1001, 46, (x, y, r, c, s) => { if (!clear(x, y)) return; if (r < 0.2 && c === '.') { K.tuft(x, y, DG, 4 + s % 3, 9, s); for (let i = -5; i < 6; i++) K.px(x + i, y + 1, SNOW[Math.abs(i) < 4 ? 8 : 7]); } else if (r < 0.28) { K.pebble(x, y, 5, 3, FROCK); for (let i = -4; i < 4; i++) { K.px(x + i, y - 3 + (Math.abs(i) > 2 ? 1 : 0), SNOW[8]); K.px(x + i, y - 2, SNOW[7]); } } });
        strew(S, 1011, 190, (x, y, r, c, s) => { if (r < 0.5 && c === '.' && clear(x, y) && clear(x + 50, y) && clear(x, y + 44) && S.same(x + 50, y) && S.same(x, y + 44)) K.prints(x, y, s, 0.86); });
      }
    },
    // ───────────── 幽影沼澤：爛泥和青苔、小水窪、垂著苔的老樹、長滿藤的岩壁 ─────────────
    swamp: {
      pal: { grass: MUCK, grassTop: MUCK, sand: MIRE, bank: MIRE }, high: 30, rock: BOGR, bush: BOGT, tree: BOGT, dead: ramp(['#0e1014', '#242626', '#444640', '#6e6e5c', '#a4a286'], 7),
      begin(S) { this.w = S.w; this.h = S.h; this.a = S.sm(S.w, S.h, 4, 36, 145); this.b = S.sm(S.w, S.h, 2, 12, 146); },
      g(sx, sy, X, Y, n1, n2, r) {
        const s = this.a(X, Y) + (this.b(X, Y) - 0.5) * 0.4 - 0.68 + (r - 0.5) * 0.02;
        if (s > 0.12) { this.R = POOL; const e = h2(sx >> 4, sy >> 1, 148) > 0.965 && s > 0.16; return s < 0.13 ? 0.04 : e ? 0.72 : 0.3 + (n2 - 0.5) * 0.24 + (s < 0.15 ? 0.16 : 0); } // 小水窪
        if (s > 0) { this.R = MIRE; return 0.42 + (n2 - 0.5) * 0.4 + (n1 - 0.5) * 0.2 + (r - 0.5) * 0.1 - (s > 0.1 ? 0.16 : 0); }
        this.R = MUCK; return 0.4 + (n1 - 0.5) * 0.6 + (n2 - 0.5) * 0.36 + (r - 0.5) * 0.08 + blade(sx, sy) - (s > -0.03 ? 0.14 : 0);
      },
      p(sx, sy, X, Y, n1, n2, r, rim) { const Q = flag(), q = cellAt(Q, sx, sy); if (Q.id[q] > 0.52 + rim + (n1 - 0.5) * 0.3) { this.R = this.b(X, Y) > 0.56 && r > 0.25 ? MUCK : BOGR; return 0.1 + Q.v[q] * 0.76 + (r - 0.5) * 0.06; } this.R = MIRE; return 0.48 + (n1 - 0.5) * 0.34 + (n2 - 0.5) * 0.36 + (r - 0.5) * 0.1; },
      top(sx, sy, X, Y, r) { const Q = bed(), q = cellAt(Q, sx, sy), m = this.a(X, Y) * 0.5 + this.b(X, Y) * 0.5; if (m > 0.44) { this.R = MUCK; return 0.46 + (m - 0.5) * 1.1 + blade(sx, sy) + (r - 0.5) * 0.08; } this.R = BOGR; return 0.2 + Q.v[q] * 0.6 + (r - 0.5) * 0.06; },
      face(sx, sy, k, d, r) { const c = sx / 5 | 0, L = h2(c, sy >> 7, 147), len = L > 0.45 ? 10 + (L - 0.45) * 80 : 0, sw = Math.sin(d * 0.3 + c) * 1.2, u = (sx + sw + 50) % 5; if (d < len && u < 2.4) { this.R = BOGT; return 0.62 - d / len * 0.26 + (d % 5 < 2 ? 0.16 : 0) - u * 0.08; } const Q = bed(), q = cellAt(Q, sx * 1.1, sy * 0.7 + 20); this.R = BOGR; return 0.46 - k * 0.32 + (Q.v[q] - 0.5) * 0.7 + (r - 0.5) * 0.06; },
      decal(S, K) {
        strew(S, 1101, 15, (x, y, r, c, s) => { if (c === '.' && r < 0.4 && S.is(x, y, MUCK)) K.tuft(x, y, MUCK, 3 + s % 3, 7 + r * 16, s); });
        strew(S, 1111, 66, (x, y, r, c, s) => { if (r < 0.2) { K.pebble(x, y, 5, 4, BOGR); K.pebble(x + 9, y + 4, 3, 2, BOGR); } else if (r < 0.42 && c === '.') K.fern(x, y, s, BOGT); else if (r < 0.6 && c === '.' && S.is(x, y, MIRE)) K.reed(x, y, s, MUCK, null); else if (r < 0.68) for (let t = 0; t < 26; t++) { const X = x + t, Y = y + Math.sin(t * 0.3 + s) * 2.4; K.px(X, Y, MIRE[4]); K.px(X, Y + 1, MIRE[2]); K.px(X, Y + 2, MIRE[0]); } }); // 露出地面的樹根
        shore(S, K, 'p', 0.45, (x, y, s) => K.reed(x, y, s, MUCK, s % 2 ? MIRE : null));
      }
    },
    // ───────────── 雲海天路：軟綿綿的雲、祥雲紋、金玉鋪的天路 ─────────────
    sky: {
      pal: { grass: CLOUD, grassTop: CLOUD, sand: JADEP }, rock: JADER, puff: true,
      begin(S) { this.w = S.w; this.h = S.h; this.a = S.sm(S.w, S.h, 4, 30, 155); this.b = S.sm(S.w, S.h, 2, 13, 156); },
      hgt(x, y) { return this.a(cl(x, 0, this.w - 5), cl(y, 0, this.h - 5)) * 0.75 + this.b(cl(x, 0, this.w - 5), cl(y, 0, this.h - 5)) * 0.25; },
      g(sx, sy, X, Y, n1, n2, r) { const h = this.hgt(X, Y), sl = (h - this.hgt(X - 5, Y - 5)) * 1.7; this.R = CLOUD; return 0.68 - sl + (h - 0.5) * 0.24 + (r - 0.5) * 0.03; }, // 一團團鼓起來的雲
      p(sx, sy, X, Y, n1, n2, r, rim) {
        if (rim >= 0.5) { this.R = GOLDE; return 0.66 + (n2 - 0.5) * 0.3; } if (rim >= 0.4) { this.R = GOLDE; return 0.2; }
        const row = sy / 32 | 0, ux = sx + (row & 1) * 24, col = ux / 48 | 0, jx = ux % 48, jy = sy % 32, id = h2(col, row, 157), dx = Math.abs(jx - 24) / 22, dy = Math.abs(jy - 16) / 14, dm = dx + dy; this.R = JADEP;
        if (!jx || !jy) return 0.14; return 0.58 + (id - 0.5) * 0.16 + (jx < 3 || jy < 3 ? 0.2 : jx > 45 || jy > 29 ? -0.14 : 0) + (dm < 0.62 && dm > 0.5 ? -0.16 : dm <= 0.5 ? 0.08 : 0) + (n1 - 0.5) * 0.16 + (Math.abs(Math.sin((X + Y * 0.7 + this.b(X, Y) * 20) * 0.22)) < 0.05 ? 0.12 : 0) + (r - 0.5) * 0.04;
      },
      decal(S, K) { strew(S, 1201, 88, (x, y, r, c, s) => { if (c !== '.' || r > 0.5 || !S.same(x + 26, y) || !S.same(x - 26, y)) return; K.curl(x, y, 8 + s % 5, s, CLOUD[3], CLOUD[9]); }); }
    },
    // ───────────── 荒墳坡：枯黃的草、翻過的墳土、長青苔的舊石板路、彼岸花 ─────────────
    grave: {
      deep: { fog: [58, 74, 84], mist: [120, 150, 148], flash: [120, 220, 200], wisp: [96, 230, 210] }, pal: { grass: DRY, grassTop: DRY, sand: SOIL }, high: 32, rock: TOMB, bush: DRY, dead: ramp(['#100e18', '#262330', '#454050', '#6c6672', '#a09c9e'], 7),
      top(sx, sy, X, Y, r) { const m = this.b(X, Y); if (m > 0.4 + (r - 0.5) * 0.1) { this.R = DRY; return 0.42 + (m - 0.4) * 0.4 + blade(sx, sy) + (r - 0.5) * 0.06; } const Q = bed(), q = cellAt(Q, sx * 0.9, sy * 0.9); this.R = TOMB; return 0.36 + (Q.id[q] < 0 ? -0.14 : (Q.v[q] - 0.5) * 0.3) + (r - 0.5) * 0.06; },
      face(sx, sy, k, d, r) { // 風化的石壁，縫裡垂著枯根
        const c = sx / 7 | 0, L = h2(c, sy >> 7, 171), len = L > 0.62 ? 12 + (L - 0.62) * 130 : 0, u = (sx + Math.sin(d * 0.22 + c) * 2 + 70) % 7; if (d < len && u < 1.7) { this.R = SOIL; return 0.6 - d / len * 0.3 - u * 0.1; }
        const Q = bed(), q = cellAt(Q, sx * 1.1, sy * 0.74 + 50); this.R = TOMB; return 0.42 - k * 0.3 + (Q.v[q] - 0.5) * 0.72 + (vn(sx / 9, sy / 30, 172) - 0.5) * 0.16 + (r - 0.5) * 0.06; },
      begin(S) { this.a = S.sm(S.w, S.h, 4, 30, 5); this.b = S.sm(S.w, S.h, 2, 10, 6); const N = this.near = {}; for (let y = 0; y < S.mh; y++) for (let x = 0; x < S.mw; x++) if (S.grid[y][x] === 'G') for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) (N[(y + j) * 99 + x + i] = N[(y + j) * 99 + x + i] || []).push([x * 24 + 12, y * 24 + 20]); },
      g(sx, sy, X, Y, n1, n2, r) {
        let s = this.a(X, Y) + (this.b(X, Y) - 0.5) * 0.3 - 0.66; const N = this.near[(Y / 24 | 0) * 99 + (X / 24 | 0)];
        if (N) for (const [x, y] of N) s = Math.max(s, 0.32 - Math.hypot((X - x) / 17, (Y - y) / 9) * 0.3 + (this.b(X, Y) - 0.5) * 0.2); // 墳前翻過的土
        s += (r - 0.5) * 0.05; if (s > 0) { const Q = grit(), q = cellAt(Q, sx, sy); this.R = SOIL; return 0.38 + (n2 - 0.5) * 0.34 + (Q.v[q] - 0.5) * 0.3 - (s < 0.03 ? 0.2 : 0); }
        this.R = DRY; return 0.43 + (n1 - 0.5) * 0.66 + (n2 - 0.5) * 0.34 + (r - 0.5) * 0.07 + blade(sx, sy) - (s > -0.03 ? -0.08 : 0);
      },
      p(sx, sy, X, Y, n1, n2, r, rim) {
        const Q = flag(), q = cellAt(Q, sx, sy); if (Q.id[q] > 0.3 + rim + (n1 - 0.5) * 0.5) { const moss = this.b(X, Y) > 0.66; this.R = moss && r > 0.35 ? DRY : TOMB; return Q.v[q] * 0.8 + (n2 - 0.5) * 0.2 + (r - 0.5) * 0.06 - 0.02; }
        const e = grit(), u = cellAt(e, sx, sy); this.R = SOIL; return 0.46 + (n1 - 0.5) * 0.3 + (e.v[u] - 0.5) * 0.3 + (n2 - 0.5) * 0.2;
      },
      decal(S, K) {
        strew(S, 301, 15, (x, y, r, c, s) => { if (c === '.' && r < 0.42) K.tuft(x, y, DRY, 3 + (s % 3), 6 + r * 14, s); });
        strew(S, 311, 84, (x, y, r, c, s) => { if (c !== '.') return; if (r < 0.3) for (let i = 0; i < 4; i++) K.lily(x + (h2(s, i, 1) - 0.5) * 26, y + (h2(s, i, 2) - 0.5) * 14, s + i, i % 2); else if (r < 0.42) K.pat(x, y, bones, BP, s & 1); else if (r < 0.45) { K.shade(x + 5, y + 8, 7, 3, 0.5); K.pat(x, y, skull, BP); } else if (r < 0.7) K.pebble(x, y, 4, 3, TOMB); else if (r < 0.8) K.crack(x, y, 34, s, SOIL[0], DRY[5]); });
        for (let y = 0; y < S.mh; y++) for (let x = 0; x < S.mw; x++) if (S.grid[y][x] === 'G' && h2(x, y, 7) < 0.55) for (let i = 0; i < 3; i++) K.lily(x * T + (i === 1 ? -3 : i ? 46 : 41) + h2(x, i, y) * 5, y * T + 44 + h2(x, y, i) * 5, x + y + i, i);
      }
    },
    // ───────────── 鳴雷山：高山草地、露出來的青灰岩盤、碎石路、一階一階的岩台 ─────────────
    storm: {
      pal: { grass: HIGH, grassTop: HIGH, sand: GRAVEL }, high: 32, rock: SLATE, bush: HIGH, tree: ramp(['#0a1822', '#142f38', '#25504a', '#437256', '#7d9a68', '#c0c68c'], 9), dead: ramp(['#120f1a', '#2b2632', '#4c4550', '#78707a', '#aaa6a8'], 7),
      begin(S) { this.w = S.w; this.h = S.h; this.a = S.sm(S.w, S.h, 4, 44, 15); this.b = S.sm(S.w, S.h, 2, 13, 16); },
      g(sx, sy, X, Y, n1, n2, r) {
        const s = this.a(X, Y) + (this.b(X, Y) - 0.5) * 0.4 - 0.74 + (r - 0.5) * 0.03;
        if (s > 0) { const Q = bed(), q = cellAt(Q, sx, sy); this.R = GRAVEL; return 0.34 + (Q.id[q] < 0 ? -0.2 : (Q.v[q] - 0.5) * 0.3) + (n2 - 0.5) * 0.2 + (r - 0.5) * 0.06; } // 平貼在地上的岩盤：對比低，才不會看成崖壁
        this.R = HIGH; return 0.42 + (n1 - 0.5) * 0.62 + (n2 - 0.5) * 0.32 + (r - 0.5) * 0.06 + blade(sx, sy) - (s > -0.035 ? 0.2 : 0);
      },
      p(sx, sy, X, Y, n1, n2, r, rim) {
        const Q = flag(), q = cellAt(Q, sx, sy); if (Q.id[q] > 0.36 + rim + (n1 - 0.5) * 0.4) { this.R = SLATE; return 0.06 + Q.v[q] * 0.84 + (n2 - 0.5) * 0.2 + (r - 0.5) * 0.05; }
        const e = grit(), u = cellAt(e, sx, sy); this.R = GRAVEL; return 0.44 + (e.v[u] - 0.5) * 0.5 + (n1 - 0.5) * 0.3 + (r - 0.5) * 0.06;
      },
      top(sx, sy, X, Y, r) {
        const t = terrace(this, sx, sy, X, Y, 3, 0.42, 0.06), Q = bed(), q = cellAt(Q, sx * 0.8, sy * 0.8), m = this.b(X, Y); if (t > -0.2 && m > 0.7 && r > 0.1) { this.R = HIGH; return 0.5 + t + (m - 0.7) * 0.5 + blade(sx, sy) + (r - 0.5) * 0.06; }
        this.R = SLATE; return 0.6 + t + (Q.id[q] < 0 ? -0.1 : (Q.v[q] - 0.5) * 0.24) + (m - 0.5) * 0.16 + (r - 0.5) * 0.06;
      },
      face(sx, sy, k, d, r) { const Q = bed(), q = cellAt(Q, sx * 1.25, sy * 0.62 + 90); this.R = SLATE; return 0.5 - k * 0.36 + (Q.v[q] - 0.5) * 0.8 + (r - 0.5) * 0.06; },
      decal(S, K) {
        strew(S, 401, 15, (x, y, r, c, s) => { if (c === '.' && r < 0.4 && S.is(x, y, HIGH)) K.tuft(x, y, HIGH, 3 + (s % 3), 6 + r * 12, s); });
        strew(S, 411, 76, (x, y, r, c, s) => { if (r < 0.25) K.pebble(x, y, 5, 4, SLATE); if (r < 0.4) { K.pebble(x + 9, y + 3, 3, 2, SLATE); K.pebble(x - 6, y + 5, 2, 2, SLATE); } else if (r < 0.52) K.crack(x, y, 40, s, SLATE[0], SLATE[5]); else if (r < 0.66 && c === '_') { const rx = 9 + s % 7, ry = 4 + s % 3; for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) { const e = (i / rx) ** 2 + (j / ry) ** 2 + (vn((x + i) / 6, (y + j) / 4, 3) - 0.5) * 0.7; if (e < 1) K.px(x + i, y + j, e > 0.8 ? [26, 30, 48] : j < -ry * 0.3 ? [58, 70, 100] : i + j * 2 > -2 && i + j * 2 < 3 ? [150, 170, 200] : [76, 92, 126]); } } }); // 積水
      }
    },
    // ───────────── 蜃氣沙漠：有受光面和背光面的沙丘、乾裂的硬土路、一層一層的砂岩 ─────────────
    desert: {
      pal: { grass: DUNE, grassTop: DUNE, sand: CLAY }, high: 26, rock: SANDST, dead: ramp(['#3a2428', '#6a4a40', '#a07c60', '#ceb088', '#f0dcb4'], 7),
      begin(S) { this.w = S.w; this.h = S.h; this.a = S.sm(S.w, S.h, 4, 58, 25); this.b = S.sm(S.w, S.h, 2, 24, 26); this.grid = S.grid; },
      hgt(x, y) { return this.a(cl(x + y * 0.35, 0, this.w - 5), cl(y, 0, this.h - 5)); },
      g(sx, sy, X, Y, n1, n2, r) {
        const h = this.hgt(X, Y), sl = (h - this.hgt(X - 7, Y - 5)) * 1.9, w = this.b(X, Y), rp = Math.sin((Y * 0.86 + X * 0.24 + w * 26 + h * 40) * 0.95), am = cl((w - 0.3) * 0.3, 0, 0.11); this.R = DUNE; // 朝左上的一面亮、背光面偏紅褐；風紋有濃有淡
        return 0.56 - sl + (n2 - 0.5) * 0.12 + rp * am + (r - 0.5) * 0.06;
      },
      p(sx, sy, X, Y, n1, n2, r, rim) { const Q = mudc(), q = cellAt(Q, sx, sy), dry = this.b(X, Y) > 0.42 - rim * 0.2 && rim < 0.4 && this.grid[Y / 24 | 0][X / 24 | 0] === '_'; this.R = CLAY; return 0.54 + (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.16 + (r - 0.5) * 0.09 + (dry ? (Q.id[q] < 0 ? -0.24 : (Q.v[q] - 0.5) * 0.14) : 0) + rim * 0.24; },
      top(sx, sy, X, Y, r) { const t = terrace(this, sx, sy, X, Y, 4, 0.4, 0.12); this.R = SANDST; return 0.58 + t + (this.b(X, Y) - 0.5) * 0.2 + (r - 0.5) * 0.07 + (h2(sx >> 3, sy >> 1, 44) < 0.08 ? -0.08 : 0); },
      face(sx, sy, k, d, r) { const y = d + vn(sx / 40, 3, 45) * 14, b = y / 7 | 0, f = y / 7 - b, gr = vn(sx / 5, sy / 60, 46); this.R = SANDST; return 0.6 - k * 0.22 + (h2(b, 5, 47) - 0.5) * 0.34 + (f < 0.16 ? 0.12 : f > 0.86 ? -0.2 : 0) - (gr < 0.3 ? 0.18 : 0) + (r - 0.5) * 0.07; },
      decal(S, K) {
        strew(S, 501, 34, (x, y, r, c, s) => { if (r < 0.14) K.tuft(x, y, ramp(['#6e4a30', '#94783e', '#c4b060', '#e8dc98'], 5), 4 + s % 3, 9, s); else if (r < 0.3) K.pebble(x, y, 2 + (s % 3), 2, SANDST); });
        strew(S, 511, 170, (x, y, r, c, s) => {
          if (c !== '.') return; if (r < 0.16) { K.shade(x + 5, y + 8, 7, 3, 0.62); K.pat(x, y, skull, BP); } else if (r < 0.24) K.pat(x, y, bones, BP, s & 1);
          else if (r < 0.52) for (let i = 0; i < 5; i++) for (let t = 0; t < 15; t++) { const q = t / 14 * 2.6, X = x + i * 8 - Math.cos(q) * 5, Y = y - Math.sin(q) * (11 - Math.abs(i - 2) * 2); K.px(X, Y, BONE[t < 7 ? 4 : 2]); K.px(X + 1, Y, BONE[t < 7 ? 3 : 1]); if (t === 14 || !t) K.shade(X + 2, Y + 1, 3, 1, 0.65); } // 半埋在沙裡的獸骨
          else if (r < 0.64) { for (let j = -5; j <= 5; j++) for (let i = -8; i <= 8; i++) if ((i / 8) ** 2 + (j / 5) ** 2 < 1 && j < 2) K.px(x + i, y + j, j < -2 && (i / 6) ** 2 + ((j + 4) / 2) ** 2 < 1 ? [58, 30, 28] : P.pick(SANDST, 0.6 - i / 16 - (j === -1 ? 0.3 : 0))); K.shade(x + 9, y + 2, 5, 2, 0.7); } // 半埋的陶罐
        });
      }
    },
    // ───────────── 千機城：磨舊的磚地、鐵板、齒輪、大石板路；城牆是磚砌的，牆頂鋪鐵皮 ─────────────
    mech: {
      pal: { grass: ASH, grassTop: IRON, sand: ROAD, bank: ROAD }, hard: true, high: 30, rock: IRON,
      begin(S) { this.w = S.w; this.h = S.h; this.a = S.sm(S.w, S.h, 4, 40, 35); this.b = S.sm(S.w, S.h, 2, 12, 36); },
      g(sx, sy, X, Y, n1, n2, r) {
        const s = this.a(X, Y) + (this.b(X, Y) - 0.5) * 0.5 - 0.4, row = sy / 13 | 0, ux = sx + (row & 1) * 13, col = ux / 26 | 0, jx = ux % 26, jy = sy % 13, id = h2(col, row, 62);
        if (s > (id - 0.5) * 0.3) { this.R = BRICK; if (!jx || !jy) return 0.1; return 0.38 + (id - 0.5) * 0.24 + (jy < 2 || jx < 2 ? 0.1 : jy > 10 || jx > 23 ? -0.08 : 0) + (n1 - 0.5) * 0.36 + (n2 - 0.5) * 0.16 + (r - 0.5) * 0.08; } // 磚：一塊塊剝落，底下露出煤灰地
        const Q = grit(), q = cellAt(Q, sx, sy); this.R = ASH; return 0.34 + (n1 - 0.5) * 0.4 + (Q.v[q] - 0.5) * 0.16 + (n2 - 0.5) * 0.2 + (r - 0.5) * 0.09;
      },
      p(sx, sy, X, Y, n1, n2, r, rim) { // 大石板路，兩旁一條鐵邊
        this.R = rim >= 0.5 ? IRON : ROAD; if (rim >= 0.5) return sx % 40 === 0 || sy % 40 === 0 ? 0.1 : 0.42 + (r - 0.5) * 0.06; const row = sy / 24 | 0, ux = sx + (row % 3) * 13, col = ux / 40 | 0, jx = ux % 40, jy = sy % 24, id = h2(col, row, 64);
        if (!jx || !jy) return 0.1; return 0.46 + (id - 0.5) * 0.26 + (jy < 3 || jx < 3 ? 0.16 : jy > 21 || jx > 37 ? -0.14 : 0) + (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.16 + (r - 0.5) * 0.06;
      },
      top(sx, sy, X, Y, r) { const x = sx % 32, y = sy % 24, id = h2(sx / 32 | 0, sy / 24 | 0, 65); this.R = IRON; const rust = this.a(X, Y) + (this.b(X, Y) - 0.5) * 0.6 > 0.78; if (rust) this.R = RUST; if (!x || !y) return 0.08; const rx = Math.min(x, 32 - x), ry = Math.min(y, 24 - y); return (rx > 2 && rx < 5 && ry > 2 && ry < 5 ? (rx + ry < 7 ? 0.7 : 0.2) : 0.34 + (x < 3 || y < 3 ? 0.14 : 0) + (id - 0.5) * 0.14) + (this.b(X, Y) - 0.5) * 0.14 + (r - 0.5) * 0.05; },
      face(sx, sy, k, d, r) {
        if (d < 7) { this.R = IRON; return d < 2 ? 0.86 : d > 5 ? 0.12 : sx % 16 > 5 && sx % 16 < 9 ? 0.85 : 0.5; } // 牆頂的鐵邊、鉚釘
        const y = d - 7; if (y > 14 && y < 22) { this.R = COPPER; const t = (y - 14) / 8, c = sx % 96; return (c < 7 ? 0.2 : 0) + 0.95 - Math.abs(t - 0.32) * 1.3; } // 一條銅管沿著牆走
        const row = y / 8 | 0, ux = sx + (row & 1) * 9, jx = ux % 18, jy = y % 8; this.R = WALLB; if (!jx || !jy) return 0.08; return 0.56 - k * 0.24 + (h2(ux / 18 | 0, row + (sy / T | 0) * 9, 66) - 0.5) * 0.3 + (jy < 2 ? 0.1 : jy > 6 ? -0.1 : 0) - (y >= 22 && y < 27 ? 0.18 : 0) - (y < 4 ? 0.16 : 0) + (r - 0.5) * 0.06;
      },
      decal(S, K) {
        strew(S, 601, 58, (x, y, r, c, s) => { if (r < 0.035 && c === '.') K.gear(x, y, 14 + s % 8, RUST, s); else if (r < 0.3) { const rx = 10 + s % 12, ry = 5 + s % 6; for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) if ((i / rx) ** 2 + (j / ry) ** 2 + (vn((x + i) / 7, (y + j) / 5, 5) - 0.5) < 0.8) K.mul(x + i, y + j, 0.66); } else if (r < 0.42) { K.pebble(x, y, 2, 1, RUST); K.pebble(x + 7, y + 3, 1, 1, RUST); } else if (r < 0.52 && c === '.') K.tuft(x, y, ramp(['#2a2420', '#5a5236', '#8c8450', '#bcb47c'], 5), 4, 8, s); else if (r < 0.62) K.crack(x, y, 30, s, ASH[0], BRICK[6]); });
      }
    }
  };

  // ───────────── 崖壁、城牆（#）─────────────
  // 先決定每個像素是不是崖（邊緣只往裡縮、彎彎的；城牆是直的），再一直行一直行找出底部，往上一段是正面、其餘是頂面
  G.cliffs = function (a, grid, mw, mh, th) {
    const W = a.w, H = a.h, D = a.d, S = new Uint8Array(W * H), hi = th.high * 2, c0 = (x, y) => grid[y] && grid[y][x], GATE = '%vmuSDZ?n!I';
    const sol = (x, y) => { if (x < 0 || y < 0 || x >= mw || y >= mh) return true; const c = grid[y][x]; return c === '#' || (c === '|' && (c0(x - 1, y) === '#') + (c0(x + 1, y) === '#') + (c0(x, y - 1) === '#') + (c0(x, y + 1) === '#') > 2); }, occ = (x, y) => sol(x, y) || GATE.includes(c0(x, y)) ? 1 : 0;
    let any = false; const near = new Uint8Array(mw * mh);
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
      if (!sol(tx, ty)) continue; any = true; const O = []; let full = 1; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const o = occ(tx + i, ty + j); O.push(o); full &= o; if (tx + i >= 0 && ty + j >= 0 && tx + i < mw && ty + j < mh) near[(ty + j) * mw + tx + i] = 1; }
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const x = tx * T + i, y = ty * T + j; let s = 1; if (!full && !th.hard) { const fx = (i + 0.5) / T + 0.5, fy = (j + 0.5) / T + 0.5, u = fx | 0, v = fy | 0, p = fx - u, q = fy - v, k = v * 3 + u, f = (O[k] * (1 - p) + O[k + 1] * p) * (1 - q) + (O[k + 3] * (1 - p) + O[k + 4] * p) * q; s = f > 0.5 + Math.max(0, vn(x / 26, y / 26, 31) * 0.7 + vn(x / 8, y / 8, 32) * 0.3 - 0.28) * 0.42 ? 1 : 0; } S[y * W + x] = s; }
    }
    if (!any) return; const put = (i, R, v, x, y) => { const c = G.pick(R, v, x, y); D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255; }, on = (x, y) => x < 0 || y < 0 || x >= W || y >= H || S[y * W + x];
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
      if (!S[y * W + x]) continue; let e = y; while (e + 1 < H && S[(e + 1) * W + x]) e++;
      const L = e - y + 1, fh = e === H - 1 ? 0 : Math.min(hi, L * (y === 0 && L < 60 ? 0.8 : 0.68)) + (th.hard ? 0 : (vn(x / 11, e / 48 | 0, 33) - 0.5) * 7) | 0, ft = e - fh + 1;
      for (let yy = y; yy <= e; yy++) {
        const i = (yy * W + x) * 4, r = h2(x, yy, 3), l = !on(x - 1, yy), rt = !on(x + 1, yy), l3 = l || !on(x - 4, yy), r3 = rt || !on(x + 5, yy); let v;
        if (yy >= ft) { const d = yy - ft; v = th.face(x, yy, d / fh, d, r); if (l3) v += 0.12; if (r3) v -= 0.2; if (e - yy < 5) v -= 0.1; if (l || rt || yy === e) v = 0; if (d < 2 && !th.hard) v = d ? 0.2 : 0.05; }
        else { v = th.top(x, yy, x / 2, yy / 2, r); const u = yy - y; if (y > 0) { if (u < 1) v = 0; else if (u < 4) v += 0.24; } if (fh && ft - yy < 5) v += 0.22; if (l || rt) v = 0; else if (l3) v += 0.16; else if (r3) v -= 0.14; }
        put(i, th.R, v, x, yy);
      }
      y = e;
    }
    // 崖壁投在地上的影子（往右下）
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) if (near[ty * mw + tx]) for (let y = ty * T; y < ty * T + T; y++) for (let x = tx * T; x < tx * T + T; x++) {
      if (S[y * W + x]) continue; for (let k = 1; k < 19; k += 2) { const X = x - (k * 0.55 | 0), Y = y - (k * 0.7 | 0); if (X >= 0 && Y >= 0 && S[Y * W + X]) { const i = (y * W + x) * 4, m = 0.5 + k / 19 * 0.5; D[i] *= m; D[i + 1] *= m * 0.98; D[i + 2] = D[i + 2] * m + 5 * (1 - m); break; } }
    }
  };

  // ───────────── 雲島的邊緣：沿著缺口排一圈雲團，下緣再墊一層暗的，看起來有厚度 ─────────────
  G.puffs = function (g, grid, mw, mh, th) {
    const a = g.art, D = a.d, W = a.w, H = a.h, mat = g.mat, R = th.pal.grass, L = [], v0 = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh && ';:'.includes(grid[y][x]);
    const ok = (x, y) => !';:_RHDZ'.includes(grid[y][x]), sz = k => k * k * 11; // 大部分是小團，偶爾一大團
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      if (!ok(x, y)) continue; const X = x * T, Y = y * T;
      [[0, 1], [0, -1], [-1, 0], [1, 0]].forEach(([dx, dy], d) => { if (!v0(x + dx, y + dy)) return; const ex = dx > 0 ? X + T : X, ey = dy > 0 ? Y + T : Y; // 這一邊的界線
        for (let i = 0; i < 3; i++) { const h = k => h2(x * 3 + i, y * 4 + d, k), r = 11 + sz(h(161)), t = i * 16 + 8 + (h(162) - 0.5) * 12, out = 3 + h(163) * 4, cx = dx ? ex - dx * (r - out) : X + t, cy = dy ? ey - dy * (r * 0.9 - out) : Y + t; L.push([cx, cy, r, 0, dx, dy, ex, ey]); if (dy > 0) L.push([X + t + 7, ey + 2 + h(164) * 3, 9 + h(165) * 5, 1, dx, dy, ex, ey]); } });
    }
    L.sort((p, q) => q[3] - p[3] || p[1] - q[1]);
    for (const [cx, cy, r, low, dx, dy, ex, ey] of L) for (let y = Math.max(0, cy - r | 0); y <= Math.min(H - 1, cy + r); y++) for (let x = Math.max(0, cx - r | 0); x <= Math.min(W - 1, cx + r); x++) {
      const u = (x - cx) / r, v = (y - cy) / r, q = y * W + x; if (u * u + v * v > 1 || (low && mat[q] !== 9) || grid[y / T | 0][x / T | 0] === '_') continue;
      const inn = dx ? (ex - x) * dx : (ey - y) * dy, k = low || D[q * 4 + 3] === 0 ? 1 : cl(1.05 - inn / 15, 0, 1); if (k <= 0) continue; // 往雲島裡面慢慢融進原本的雲
      const p = G.pick(R, low ? 0.34 - u * 0.08 - v * 0.16 : 0.7 - u * 0.12 - v * 0.26, x, y); for (let n = 0; n < 3; n++) D[q * 4 + n] = D[q * 4 + n] * (1 - k) + p[n] * k; D[q * 4 + 3] = 255; if (!low) mat[q] = 1;
    }
  };

  // 撒小東西時要用的查詢：S.at 那一點是哪種格子、S.same 周圍都是同一種地、S.is 那一點現在是不是這組顏色
  G.strewOn = function (a, grid, mw, mh, mat, th) {
    const W = a.w, H = a.h, S = { W, H, mw, mh, grid, at: (x, y) => (grid[y / T | 0] || [])[x / T | 0], same: (x, y) => { const m = mat[y * W + x]; for (const [i, j] of [[-9, 0], [9, 0], [0, -8], [0, 6]]) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H || mat[Y * W + X] !== m || !'._kd'.includes(S.at(X, Y) || '#')) return false; } return true; }, is: (x, y, R) => { const i = (y * W + x) * 4; return R.some(c => c[0] === a.d[i] && c[1] === a.d[i + 1] && c[2] === a.d[i + 2]); } };
    th.decal(S, kit(a));
  };
})();
