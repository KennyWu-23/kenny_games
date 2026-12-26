'use strict';
// 各區自己的地面、崖壁和地上的小東西（荒墳坡、鳴雷山、蜃氣沙漠、千機城）。只管長相，碰撞照格子算。
// 每一區：g 地面、p 路面、top 崖頂、face 崖壁正面，都是「算出亮度 v，並把要用的色階放在 th.R」；decal 是最後撒上去的小東西。
// 座標：sx、sy 是 2 倍密度的像素，X、Y 是美術單位（一格 24）
(function () {
  const { hash2: h2, vnoise: vn, rgb } = G, P = G.paint, ramp = P.ramp, cl = (v, a, b) => v < a ? a : v > b ? b : v, T = 48;
  const cellAt = (Q, x, y) => ((y | 0) % Q.H) * Q.W + (x | 0) % Q.W;
  const TX = {}, tex = (k, ...a) => TX[k] || (TX[k] = G.cellTex(...a)), flag = () => tex('flag', 12, 34, 1.3, 90), bed = () => tex('bed', 10, 46, 1.4, 93), grit = () => tex('grit', 24, 11, 1.2, 96), mudc = () => tex('mud', 14, 30, 1.15, 99);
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
      gear(x, y, r, R, s) { // 半埋在地裡的齒輪
        const n = r > 9 ? 10 : 8; K.shade(x + 1, y + 2, r + 3, r * 0.8 + 3 | 0, 0.55);
        for (let j = -r - 3; j <= r + 3; j++) for (let i = -r - 3; i <= r + 3; i++) { const v = j / 0.8, d = Math.hypot(i, v), an = Math.atan2(v, i) + s, rr = r + (Math.cos(an * n) > 0.1 ? 2.4 : 0); if (d > rr || d < r * 0.24 || (d > r * 0.45 && d < r * 0.72 && Math.cos(an * 4) > -0.45) || j > r * (0.2 + h2(s * 9 | 0, 1, 2) * 0.7)) continue; px(x + i, y + j, P.pick(R, 0.56 - i / r * 0.2 - v / r * 0.24 + (d > rr - 1.6 ? 0.14 : 0) + (h2(x + i, y + j, 4) - 0.5) * 0.16)); }
      }
    };
    return K;
  }
  // 依格子撒東西：每 step 個像素試一次，fn(x, y, 亂數, 格子的代號)
  const strew = (S, seed, step, fn) => { for (let j = 0; j < S.H; j += step) for (let i = 0; i < S.W; i += step) { const x = i + h2(i, j, seed) * step | 0, y = j + h2(i, j, seed + 1) * step | 0, c = S.at(x, y); if (c === '.' || c === '_') if (S.same(x, y)) fn(x, y, h2(i, j, seed + 2), c, i * 7 + j); } };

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
  const bones = ['.www......www.', 'wwwww....wwwww', 'wwgwwwwwwwwgww', '.wwwwggggwwww.', 'wwgww....wwgww', '.gg........gg.'], skull = ['..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'wkkwwwkkw', 'wkkwgwkkw', 'gwwwkwwwg', '.gwwwwwg.', '..wgwgw..', '..g.g.g..'], BP = { w: BONE[3], g: BONE[1], k: [24, 18, 28] };

  G.terra = {
    // ───────────── 荒墳坡：枯黃的草、翻過的墳土、長青苔的舊石板路、彼岸花 ─────────────
    grave: {
      pal: { grass: DRY, grassTop: DRY, sand: SOIL }, rock: TOMB, bush: DRY, dead: ramp(['#100e18', '#262330', '#454050', '#6c6672', '#a09c9e'], 7),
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
    const W = a.w, H = a.h, D = a.d, S = new Uint8Array(W * H), hi = th.high * 2, c0 = (x, y) => grid[y] && grid[y][x], GATE = '%vmuSDZ?n!';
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

  // 撒小東西時要用的查詢：S.at 那一點是哪種格子、S.same 周圍都是同一種地、S.is 那一點現在是不是這組顏色
  G.strewOn = function (a, grid, mw, mh, mat, th) {
    const W = a.w, H = a.h, S = { W, H, mw, mh, grid, at: (x, y) => (grid[y / T | 0] || [])[x / T | 0], same: (x, y) => { const m = mat[y * W + x]; for (const [i, j] of [[-9, 0], [9, 0], [0, -8], [0, 6]]) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H || mat[Y * W + X] !== m || !'._'.includes(S.at(X, Y))) return false; } return true; }, is: (x, y, R) => { const i = (y * W + x) * 4; return R.some(c => c[0] === a.d[i] && c[1] === a.d[i + 1] && c[2] === a.d[i + 2]); } };
    th.decal(S, kit(a));
  };
})();
