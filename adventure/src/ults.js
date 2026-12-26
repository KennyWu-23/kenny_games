'use strict';
// 魔王大招的演出：發怒之後（第 2 階段起），每隻魔王有一招會把整個房間暫時變成牠的「異境」（遠景的天空、往遠處延伸的地面、會動的景物）。
// 只換背景：畫在所有角色、落點提示、機關的下面；柱子、水池、熔岩、缺口照原樣留著，能走的範圍描一圈光邊。招式的時間、傷害、範圍都不動。
(function () {
  const { VW, VH, BW, BH, R } = G, { ramp } = G.paint, n = G.vnoise, h2 = G.hash2, TAU = Math.PI * 2, cl = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const GAP = 5; // 兩次演出至少隔幾秒（青竹妖、雷鼓獸的那一招很常放，每次都演就不稀奇了）
  const PW = 960, PH = 600, HZ = 132; // 底圖的大小（一個美術單位 2 點）和地平線的高度
  const fbm = (x, y, s) => n(x, y, s) * 0.55 + n(x * 2.1, y * 2.1, s + 1) * 0.29 + n(x * 4.3, y * 4.3, s + 2) * 0.16;
  // 哪一招算大招、收招後再留多久（秒）
  const WHEN = {
    bamboo: [e => e.state === 'spikes', 0.5], catfish: [e => e.state === 'inhale', 0.1], crow: [e => e.state === 'rain', 0.5], wolf: [e => e.state === 'howl', 0.4], general: [e => e.state === 'summon', 0.5],
    queen: [e => e.state === 'under' || e.state === 'erupt', 0.1], drum: [e => e.state === 'beat', 0.1], toad: [e => e.state === 'leap', 0.35], mecha: [e => e.state === 'traps', 1.5], demon: [e => e.state === 'orb', 0.3]
  };

  // ───────────── 畫底圖用的小工具 ─────────────
  const cv = (w, h) => { const c = G.mk(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
  // 剪影：fn 用一般的畫布指令畫，邊緣切成硬邊的像素，再一點一點上色（col 是顏色，或 (x, y) => 顏色）
  function cut(g, fn, col) {
    const [c, x] = cv(g.canvas.width, g.canvas.height); x.fillStyle = x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineJoin = 'round'; fn(x);
    const w = c.width, h = c.height, I = x.getImageData(0, 0, w, h), d = I.data; for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const i = (y * w + X) * 4; if (d[i + 3] < 120) { d[i + 3] = 0; continue; } const q = typeof col === 'function' ? col(X, y) : col; d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = 255; }
    x.putImageData(I, 0, 0); g.drawImage(c, 0, 0);
  }
  const disc = (x, a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); };
  const poly = (x, p) => { x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); };
  // 起伏的山／沙丘：從 y0 上下起伏 amp，填到地平線
  const ridge = (x, y0, amp, len, s, rough) => { x.beginPath(); x.moveTo(0, HZ + 4); for (let a = 0; a <= PW; a += 4) x.lineTo(a, y0 - (n(a / len, 3, s) - 0.5) * 2 * amp - (rough ? (n(a / 14, 9, s) - 0.5) * rough : 0)); x.lineTo(PW, HZ + 4); x.fill(); };
  // 地面：靠地平線亮、往前越來越暗，紋路照遠近拉長；mx 是天上發光的東西在哪（地上有倒影），tex 紋路多深
  const ground = (x, y, s, mx, tex, k0) => { const d = y - HZ, q = 900 / (d + 14), t = n((x - 480) * q / 46 + 60, q * 1.5 + s, s), w = 34 + d * 0.3, m = mx == null ? 0 : Math.exp(-(((x - mx) / w) ** 2)) * 0.3 * (0.35 + t) * Math.exp(-d / 260); return (k0 || 0.2) + Math.exp(-d / 46) * 0.2 + (t - 0.5) * tex + m - d / 468 * 0.08; };
  const body = (x, y, a, b, r, halo) => { const d = Math.hypot(x - a, y - b); return d < r ? null : Math.exp(-(d - r) / halo); }; // 月亮、太陽旁邊的光暈（null＝在裡面）

  // ───────────── 十個異境 ─────────────
  // top＝會動的部分畫在水池上面（漩渦要轉進池子裡）。R 色階、px(x, y) 底圖每一點的亮度、deco(g) 加上剪影、rim 光邊的顏色、live(c, U, st) 會動的部分（座標是美術單位、左上角是畫面左上角）
  const S = {
    // 青竹妖：月下的竹海，竹子一根根竄起來
    bamboo: { R: ramp(['#04120e', '#0b2c22', '#1a5a38', '#5aa84a', '#d4f59a'], 14), rim: [170, 255, 130],
      px(x, y) { if (y >= HZ) return ground(x, y, 11, 812, 0.1, 0.33); const m = body(x, y, 812, 56, 42, 90); return m == null ? 0.93 - (n(x / 12, y / 12, 3) > 0.62 ? 0.1 : 0) : 0.16 + m * 0.42 + sm(20, HZ, y) * 0.2 + (fbm(x / 90, y / 26, 5) - 0.5) * 0.24; },
      deco(g) { for (const [k, w, st, s] of [[4, 5, 17, 1], [2, 9, 34, 2]]) cut(g, x => { x.fillRect(0, HZ - 3, PW, 5); for (let a = 0; a < PW; a += st) { const X = a + h2(a, s, 1) * st, W = w * (0.7 + h2(a, s, 2) * 0.6), le = (h2(a, s, 3) - 0.5) * 12; poly(x, [[X, HZ], [X + le, -8], [X + le + W, -8], [X + W, HZ]]); for (let b = 0; b < 3; b++) { const y = 8 + h2(a, b, 5 + s) * 80; poly(x, [[X, y], [X - 16 - w, y + 9], [X - 5, y + 3]]); poly(x, [[X + W, y + 6], [X + W + 16 + w, y + 16], [X + W + 4, y + 10]]); } } }, (X, y) => S.bamboo.R[k + (y % 26 < 2 ? 2 : 0)]); },
      kit() { const [c, x] = cv(26, 320), Q = S.bamboo.R; for (let y = 0; y < 320; y++) for (let a = 6; a < 20; a++) { const v = 0.66 - (a - 6) / 13 * 0.5 + (y % 46 < 2 ? 0.26 : y % 46 < 5 ? -0.18 : 0) - (a === 6 || a === 19 ? 0.4 : 0); if (y < (a - 6) * 0.9) continue; x.fillStyle = css(G.pick(Q, v, a, y)); x.fillRect(a, y, 1, 1); } return { stalk: G.hd(c, 2) }; },
      live(c, U, st, K) { const L = [[8, 0], [30, 0.12], [452, 0.06], [474, 0.2], [58, 0.3], [424, 0.36], [96, 0.46], [388, 0.5], [130, 0.62], [352, 0.66], [168, 0.76], [318, 0.8]];
        for (let i = L.length - 1; i >= 0; i--) { const [x, d] = L[i], far = i / L.length, k = sm(0, 0.22, U.t - d); if (!k) continue; const base = 66 + (1 - far) * 30, H = 160 * k; c.globalAlpha = 1; c.save(); c.beginPath(); c.rect(0, 0, VW, base); c.clip(); c.drawImage(K.stalk, x - 6, base - H - Math.sin(U.t * 30) * (k < 1 ? 1 : 0)); c.restore(); dust(c, x, base, U.t - d, S.bamboo.R[7]); }
        fall(c, U.t, 34, 21, (x, y, i, t) => { c.fillStyle = css(S.bamboo.R[i % 3 ? 8 : 11]); const f = Math.sin(t * 5 + i); c.fillRect(x, y, 2 + Math.abs(f) * 3, 1); c.fillRect(x + 1, y + (f > 0 ? 1 : -1), 2, 1); }, 34, 26); } },
    // 鯰魚大王：深海，整片水往牠嘴裡轉
    catfish: { R: ramp(['#030c1e', '#08244c', '#16568e', '#4aaad8', '#d4faff'], 14), rim: [130, 220, 255], top: true,
      px(x, y) { const sh = Math.max(0, Math.sin(x / 46 + y / 150) * 0.5 + Math.sin(x / 91 - y / 210 + 2) * 0.5) * Math.exp(-y / 210) * 0.34; return y >= HZ ? 0.22 + sh * 0.5 + (fbm(x / 70, y / 40, 7) - 0.5) * 0.12 - (y - HZ) / 468 * 0.1 : 0.32 + sh + (1 - y / HZ) * 0.16 + (fbm(x / 60, y / 40, 6) - 0.5) * 0.1; },
      deco(g) { for (const [k, y0, amp, len, s] of [[4, 104, 26, 90, 31], [2, 122, 22, 60, 32]]) cut(g, x => ridge(x, y0, amp, len, s, 14), S.catfish.R[k]); cut(g, x => { for (let i = 0; i < 26; i++) { const X = h2(i, 1, 41) * PW, H = 20 + h2(i, 2, 41) * 54; x.lineWidth = 3; x.beginPath(); for (let y = 0; y < H; y += 3) x.lineTo(X + Math.sin(y / 9 + i) * 5, HZ + 2 - y); x.stroke(); } }, S.catfish.R[1]); },
      live(c, U, st) { const [mx, my] = U.at(0, -8), Q = S.catfish.R; for (let j = 0; j < 7; j++) for (let s = 0; s < 40; s++) { const r = 20 + s * 8.4, a = j / 7 * TAU + s * 0.13 - U.t * (2.2 + 26 / r), X = mx + Math.cos(a) * r, Y = my + Math.sin(a) * r * 0.56; if (X < -8 || Y < 60 || X > VW || Y > VH) continue; c.globalAlpha = 0.62 * (1 - s / 44); c.fillStyle = css(Q[s % 5 === 0 ? 12 : 8]); const w = 3 + r / 26; c.fillRect(X, Y, w, 1.5); c.fillRect(X + w * 0.4, Y + (Math.cos(a) > 0 ? -1.5 : 1.5), w, 1.5); } c.globalAlpha = 1;
        for (let i = 0; i < 30; i++) { const p = (U.t * 0.55 + h2(i, 1, 43)) % 1, a = h2(i, 2, 43) * TAU + p * 3, r = 250 * (1 - p) + 14; c.globalAlpha = 0.8 * sm(0, 0.2, p); ring(c, mx + Math.cos(a) * r, my + Math.sin(a) * r * 0.56, 1 + (i % 3), Q[11]); } c.globalAlpha = 1; } },
    // 火鴉王：燒紅的天，太陽裡的三足烏
    crow: { R: ramp(['#14040c', '#460c18', '#9c2c18', '#ee8428', '#ffe48c'], 14), rim: [255, 190, 90],
      px(x, y) { if (y >= HZ) return ground(x, y, 13, 812, 0.12, 0.2); const m = body(x, y, 812, 74, 76, 90); return m == null ? 0.86 + (HZ - y) / 900 : 0.2 + m * 0.42 + sm(0, HZ, y) * 0.16 + (fbm(x / 120, y / 20, 5) - 0.5) * 0.36; },
      deco(g) { const Q = S.crow.R; cut(g, x => { x.translate(812, 72); for (const s of [1, -1]) { x.save(); x.scale(s, 1); poly(x, [[0, -6], [16, -20], [40, -34], [70, -36], [62, -26], [68, -20], [56, -14], [60, -6], [46, -4], [48, 6], [34, 4], [32, 14], [18, 10], [8, 22], [0, 24]]); x.restore(); } disc(x, 0, -18, 8); poly(x, [[-2, -24], [-18, -17], [-2, -14]]); poly(x, [[-6, 16], [-12, 36], [0, 28], [12, 36], [6, 16]]); x.lineWidth = 2.5; for (const a of [-7, 0, 7]) { x.beginPath(); x.moveTo(a * 0.5, 20); x.lineTo(a, 42); x.stroke(); } }, Q[1]);
        cut(g, x => { ridge(x, 124, 18, 70, 51, 10); poly(x, [[60, HZ + 4], [120, 74], [136, 78], [150, 72], [226, HZ + 4]]); poly(x, [[560, HZ + 4], [624, 84], [640, 89], [656, 83], [722, HZ + 4]]); }, (X, y) => Q[y < 80 ? 3 : 1]); },
      live(c, U) { const Q = S.crow.R; c.save(); c.beginPath(); c.rect(0, 0, VW, HZ / 2); c.clip(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + U.t * 0.25, L = 300; c.globalAlpha = 0.16 + 0.08 * Math.sin(U.t * 6 + i * 2); c.fillStyle = css(Q[11]); c.beginPath(); c.moveTo(406 + Math.cos(a) * 42, 37 + Math.sin(a) * 42); c.lineTo(406 + Math.cos(a - 0.07) * L, 37 + Math.sin(a - 0.07) * L); c.lineTo(406 + Math.cos(a + 0.07) * L, 37 + Math.sin(a + 0.07) * L); c.fill(); } c.restore(); c.globalAlpha = 1;
        for (let i = 0; i < 26; i++) { const p = (U.t * (0.5 + h2(i, 1, 61) * 0.3) + h2(i, 2, 61)) % 1, x = h2(i, 3, 61) * 520 - 20 + Math.sin(p * 9 + i) * 8 - p * 30, y = p * 330 - 20, f = Math.sin(p * 14 + i) > 0 ? 1 : -1; for (let j = 0; j < 7; j++) { c.fillStyle = css(Q[[12, 11, 10, 9, 7, 6, 4][j]]); c.fillRect(x + j * f * 0.7, y - j * 1.6, 3 - Math.abs(j - 2) * 0.45, 1.6); } }
        embers(c, U.t, 40, 63, Q[11], 1); } },
    // 霜狼：大月亮和極光，暴風雪
    wolf: { R: ramp(['#080c28', '#182660', '#3458a8', '#86c0f0', '#f4fdff'], 14), rim: [190, 235, 255],
      px(x, y) { if (y >= HZ) return ground(x, y, 17, 812, 0.09, 0.26); const m = body(x, y, 812, 60, 54, 70); if (m == null) return 0.95 - (n(x / 22, y / 22, 8) > 0.6 ? 0.13 : 0) - (n(x / 9, y / 9, 9) > 0.74 ? 0.08 : 0); const b = 52 + Math.sin(x / 110) * 20 + Math.sin(x / 41) * 6, au = y < b ? Math.exp(-(b - y) / 34) * (0.55 + 0.45 * n(x / 7, 1, 4)) * 0.42 : Math.exp(-(y - b) / 5) * 0.3; return 0.14 + m * 0.36 + au + (h2(x, y, 5) > 0.997 ? 0.5 : 0) + sm(60, HZ, y) * 0.12; },
      deco(g) { const Q = S.wolf.R; cut(g, x => { x.beginPath(); x.moveTo(0, HZ + 4); for (let a = 0, i = 0; a <= PW + 60; a += 44, i++) x.lineTo(a, i % 2 ? 62 + h2(i, 1, 71) * 34 : 104 + h2(i, 2, 71) * 14); x.lineTo(PW, HZ + 4); x.fill(); }, (X, y) => { const s = n(X / 16, y / 9, 72); return y < 88 + s * 30 ? Q[9] : Q[4]; }); cut(g, x => { x.fillRect(0, HZ - 4, PW, 6); for (let i = 0; i < 46; i++) { const X = h2(i, 1, 73) * PW, H = 22 + h2(i, 2, 73) * 26; for (let j = 0; j < 3; j++) poly(x, [[X, HZ - H + j * H * 0.22], [X - 4 - j * 3, HZ - H * 0.55 + j * H * 0.24], [X + 4 + j * 3, HZ - H * 0.55 + j * H * 0.24]]); } }, Q[2]); },
      live(c, U) { const Q = S.wolf.R, [mx, my] = U.at(U.e ? (U.e.face || 1) * 16 : 0, -26); for (let i = 0; i < 4; i++) { const p = (U.t * 1.1 + i / 4) % 1; c.globalAlpha = 0.55 * (1 - p) * sm(0, 0.3, U.t); oval(c, mx, my, 14 + p * 190, 8 + p * 104, Q[11], 1.5); }
        for (let i = 0; i < 110; i++) { const v = 300 + (i % 5) * 60, x = VW + 40 - ((U.t * v + h2(i, 1, 75) * 620) % 620), y = (h2(i, 2, 75) * 380 + U.t * v * 0.32) % 330 - 20; c.globalAlpha = i % 3 ? 0.4 : 0.75; c.fillStyle = css(Q[i % 3 ? 10 : 13]); const L = 4 + (i % 4) * 4; for (let j = 0; j < L; j += 2) c.fillRect(x + j, y - j * 0.32, 2, 1); } c.globalAlpha = 1; } },
    // 殭屍將軍：陰間的墳場，鬼火和從地底伸出來的手
    general: { R: ramp(['#030c0c', '#0a2826', '#185448', '#48ac86', '#ccffdc'], 14), rim: [130, 255, 190],
      px(x, y) { if (y >= HZ) return ground(x, y, 19, null, 0.16, 0.27) + Math.max(0, fbm(x / 130, y / 30, 21) - 0.52) * 0.5; return 0.2 + sm(0, HZ, y) * 0.34 + (fbm(x / 110, y / 26, 22) - 0.5) * 0.42; },
      deco(g) { const Q = S.general.R; for (const [k, sc, st, s] of [[4, 0.7, 46, 81], [1, 1.15, 78, 82]]) cut(g, x => { x.fillRect(0, HZ - 4, PW, 8); for (let a = 10, i = 0; a < PW; a += st, i++) { const X = a + h2(i, 1, s) * 20, w = 15 * sc, H = (30 + h2(i, 2, s) * 18) * sc, q = h2(i, 3, s); x.save(); x.translate(X, HZ); x.rotate((h2(i, 4, s) - 0.5) * 0.22); if (q < 0.55) { x.fillRect(-w / 2, -H, w, H + 6); disc(x, 0, -H, w / 2); x.fillRect(-w * 0.75, -5, w * 1.5, 10); } else if (q < 0.75) { x.fillRect(-1.5, -H * 1.7, 3, H * 1.7 + 6); poly(x, [[1, -H * 1.7], [17 * sc, -H * 1.62], [13 * sc, -H * 1.2], [18 * sc, -H * 0.8], [9 * sc, -H * 0.9], [5 * sc, -H * 0.66], [1, -H * 0.8]]); } else { x.lineWidth = 4 * sc; const br = (a0, b0, an, L, d) => { const a1 = a0 + Math.cos(an) * L, b1 = b0 + Math.sin(an) * L; x.lineWidth = d * 1.4 * sc; x.beginPath(); x.moveTo(a0, b0); x.lineTo(a1, b1); x.stroke(); if (d > 1) { br(a1, b1, an - 0.6, L * 0.7, d - 1); br(a1, b1, an + 0.5, L * 0.66, d - 1); } }; br(0, 4, -1.6, 28 * sc, 4); } x.restore(); } }, Q[k]); },
      kit() { const [c, x] = cv(30, 44), Q = S.general.R; cut(x, q => { q.lineWidth = 8; q.beginPath(); q.moveTo(15, 44); q.lineTo(14, 22); q.stroke(); disc(q, 14, 19, 7); q.lineWidth = 3.4; for (const [a, b] of [[4, 8], [9, 2], [16, 1], [22, 5], [27, 17]]) { q.beginPath(); q.moveTo(14, 19); q.lineTo((a + 14) / 2 + (a < 14 ? -2 : 2), (b + 19) / 2 - 1); q.lineTo(a, b); q.stroke(); } }, (X, y) => Q[X < 12 ? 8 : X < 18 ? 6 : 4]); return { hand: G.hd(c, 2) }; },
      live(c, U, st, K) { const Q = S.general.R; for (let i = 0; i < 16; i++) { const d = h2(i, 1, 85) * 0.5, k = sm(0, 0.35, U.t - d), x = 12 + i * 30 + h2(i, 2, 85) * 12, far = i % 2, y = far ? 68 : 78, H = 22 * k * (0.82 + 0.18 * Math.sin(U.t * 7 + i * 2)); if (k <= 0) continue; c.save(); c.beginPath(); c.rect(x - 12, y - 30, 30, 30); c.clip(); c.drawImage(K.hand, x + Math.sin(U.t * 9 + i) * 0.8, y - H); c.restore(); dust(c, x + 7, y, U.t - d, Q[6]); }
        for (let i = 0; i < 18; i++) { const x = (h2(i, 1, 86) * VW + Math.sin(U.t * 0.9 + i) * 16), y = 40 + ((h2(i, 2, 86) * 260 - U.t * (14 + i % 4 * 6)) % 260 + 260) % 260; flame(c, x, y, 3 + i % 3, U.t * 10 + i, [Q[6], Q[9], Q[13]]); } } },
    // 沙蠍女王：遮天的沙暴，太陽只剩一圈白影
    queen: { R: ramp(['#22100c', '#5a2c14', '#a86824', '#e6b254', '#fff2bc'], 14), rim: [255, 226, 140],
      px(x, y) { if (y >= HZ) { const d = y - HZ, w = Math.sin(d * 0.9 / (1 + d / 60) + n(x / 60, y / 40, 23) * 7) * 0.05; return ground(x, y, 23, 812, 0.08, 0.27) + w; } const m = body(x, y, 812, 54, 36, 60); return m == null ? 0.86 : 0.36 + m * 0.3 + (fbm(x / 150 + y / 60, y / 22, 24) - 0.5) * 0.44 + sm(0, HZ, y) * 0.08; },
      deco(g) { const Q = S.queen.R; cut(g, x => ridge(x, 104, 26, 170, 91), Q[6]); cut(g, x => { for (const [a, H, w] of [[590, 70, 16], [640, 44, 16], [690, 82, 16], [742, 30, 16]]) { x.fillRect(a, HZ - H, w, H); x.fillRect(a - 4, HZ - H, w + 8, 6); } x.fillRect(586, HZ - 78, 60, 7); poly(x, [[120, HZ], [176, 66], [232, HZ]]); }, Q[4]); cut(g, x => ridge(x, 122, 16, 120, 92), Q[2]); },
      live(c, U) { const Q = S.queen.R; for (let i = 0; i < 120; i++) { const v = 340 + (i % 6) * 70, x = ((U.t * v + h2(i, 1, 95) * 640) % 640) - 80, y = h2(i, 2, 95) * 310 - 5 + Math.sin(U.t * 3 + i) * 3; c.globalAlpha = i % 4 ? 0.32 : 0.62; c.fillStyle = css(Q[i % 4 ? 9 : 12]); c.fillRect(x, y, 14 + (i % 5) * 9, i % 7 ? 1 : 2); } c.globalAlpha = 1;
        const [mx, my] = U.at(0, 0); for (let i = 0; i < 3; i++) { const p = (U.t * 0.9 + i / 3) % 1; c.globalAlpha = 0.5 * (1 - p); oval(c, mx, my, 20 + p * 120, 8 + p * 54, Q[3], 2); } c.globalAlpha = 1; } },
    // 雷鼓獸：雷雲上的一圈天鼓，敲一下亮一面
    drum: { R: ramp(['#080a1e', '#1a2050', '#3c4c9a', '#8aa2f4', '#f4f7ff'], 14), rim: [180, 205, 255],
      px(x, y) { if (y >= HZ) return ground(x, y, 29, 480, 0.12, 0.22) + Math.max(0, fbm(x / 90, y / 34, 31) - 0.55) * 0.6; const a = fbm(x / 86, y / 40, 30), b = fbm(x / 86 + 0.1, y / 40 + 0.16, 30); return 0.24 + (a - b) * 1.7 + (a - 0.5) * 0.32 + sm(30, HZ, y) * 0.16; },
      deco(g) { const Q = S.drum.R; cut(g, x => { for (let i = 0; i < 40; i++) disc(x, i * 25, HZ + 2 - h2(i, 1, 101) * 8, 12 + h2(i, 2, 101) * 15); }, (X, y) => G.pick(Q, 0.32 + (n(X / 14, y / 8, 102) - 0.5) * 0.3 - (y - HZ + 24) / 130, X, y)); },
      kit() { const mk = lit => { const [c, x] = cv(84, 84), A = ramp(lit ? ['#7a4a1c', '#e8b050', '#fff4c8'] : ['#1c1430', '#4a3450', '#8a6a70'], 8), F = ramp(lit ? ['#c8d4ff', '#f4f8ff', '#ffffff'] : ['#3a4478', '#5a68a4', '#7c8cc8'], 6); cut(x, q => disc(q, 42, 42, 39), (X, y) => G.pick(A, 0.75 - (X + y) / 168 * 0.6, X, y)); cut(x, q => disc(q, 42, 42, 31), (X, y) => G.pick(F, 0.95 - (X + y) / 168 * 0.7, X, y)); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; cut(x, q => disc(q, 42 + Math.cos(a) * 35, 42 + Math.sin(a) * 35, 2), A[lit ? 7 : 6]); }
          for (let i = 0; i < 3; i++) cut(x, q => { q.translate(42, 42); q.rotate(i / 3 * TAU); disc(q, 0, -12, 8); q.beginPath(); q.moveTo(-8, -12); q.quadraticCurveTo(-9, -26, 8, -27); q.quadraticCurveTo(20, -26, 25, -12); q.quadraticCurveTo(16, -20, 7, -9); q.fill(); }, lit ? [70, 96, 220] : [24, 26, 66]); return G.hd(c, 2); }; return { off: mk(false), on: mk(true) }; },
      live(c, U, st, K) { const Q = S.drum.R, e = U.e, nB = e && e.fired || 0, since = e ? e.st - 0.6 - (nB - 1) * 0.5 : 9; for (let i = 0; i < 9; i++) { const a = Math.PI * (1.06 + i / 8 * 0.88), k = sm(0, 0.25, U.t - 0.05 - i * 0.03), x = 240 + Math.cos(a) * 218, y = 84 + Math.sin(a) * 66, on = nB && (i % 4 === (nB - 1) % 4 || i % 4 === (nB + 1) % 4) && since < 0.36, z = (0.8 + (on ? 0.18 * (1 - since / 0.36) : 0)) * k; if (k <= 0) continue; if (i < 8) { const b = Math.PI * (1.06 + (i + 1) / 8 * 0.88); c.fillStyle = css(Q[6]); for (let j = 1; j < 8; j++) c.fillRect(240 + Math.cos(a + (b - a) * j / 8) * 218 - 1, 84 + Math.sin(a + (b - a) * j / 8) * 66 - 1, 3, 3); } if (on) { c.globalAlpha = 0.5 * (1 - since / 0.36); oval(c, x, y, 26 + since * 60, 26 + since * 60, Q[13], 2); c.globalAlpha = 1; } c.drawImage(on ? K.on : K.off, x - 21 * z, y - 21 * z, 42 * z, 42 * z); }
        const f = Math.floor(U.t * 8); for (let b = 0; b < 3; b++) { if (h2(f, b, 105) > 0.42) continue; let x = 40 + h2(f, b, 106) * 400, y = -4; c.fillStyle = css(Q[b ? 9 : 13]); while (y < 66) { const nx = x + (h2(f * 7 + (y | 0), b, 107) - 0.5) * 26, ny = y + 7 + h2(f + (y | 0), b, 108) * 6, N = 8; for (let j = 0; j <= N; j++) c.fillRect(x + (nx - x) * j / N, y + (ny - y) * j / N, b ? 1 : 2, 2); x = nx; y = ny; } } } },
    // 蟾蜍王：毒沼上的大月亮，月亮裡的蟾蜍
    toad: { R: ramp(['#0c081c', '#262046', '#445656', '#8ebe4c', '#ecffaa'], 14), rim: [200, 255, 120],
      px(x, y) { if (y >= HZ) return ground(x, y, 37, 812, 0.11, 0.33); const m = body(x, y, 812, 68, 74, 90); return m == null ? 0.9 - (n(x / 26, y / 26, 38) > 0.62 ? 0.1 : 0) + (HZ - y) / 1600 : 0.16 + m * 0.4 + (fbm(x / 120, y / 22, 39) - 0.5) * 0.28 + sm(50, HZ, y) * 0.1; },
      deco(g) { const Q = S.toad.R; cut(g, x => { x.translate(812, 82); x.beginPath(); x.ellipse(0, 6, 40, 24, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(-22, -12, 24, 17, -0.2, 0, TAU); x.fill(); disc(x, -30, -27, 8); disc(x, -10, -28, 8); x.beginPath(); x.ellipse(30, 16, 19, 15, 0.3, 0, TAU); x.fill(); for (const [a, b] of [[-34, 26], [-14, 28], [34, 29]]) { x.beginPath(); x.ellipse(a, b, 13, 5, 0, 0, TAU); x.fill(); } for (const [a, b] of [[4, -18], [16, -14], [26, -5]]) disc(x, a, b, 4); }, Q[5]); cut(g, x => { disc(x, 782, 55, 2.6); disc(x, 802, 54, 2.6); }, Q[13]);
        cut(g, x => { ridge(x, 126, 8, 60, 111, 6); for (let i = 0; i < 70; i++) { const X = h2(i, 1, 112) * PW, H = 18 + h2(i, 2, 112) * 46, le = (h2(i, 3, 112) - 0.5) * 16; x.lineWidth = 2.4; x.beginPath(); x.moveTo(X, HZ + 2); x.quadraticCurveTo(X, HZ - H * 0.6, X + le, HZ - H); x.stroke(); if (i % 3 === 0) { x.beginPath(); x.ellipse(X + le, HZ - H, 3.4, 9, le / 30, 0, TAU); x.fill(); } } for (const [a, s] of [[90, 1.3], [150, 0.8], [690, 1.1], [930, 1.2], [560, 0.7]]) { x.fillRect(a - 5 * s, HZ - 40 * s, 10 * s, 42 * s); x.beginPath(); x.ellipse(a, HZ - 40 * s, 28 * s, 17 * s, 0, Math.PI, TAU); x.fill(); } }, (X, y) => Q[y < HZ - 40 && n(X / 5, y / 5, 113) > 0.66 ? 9 : 2]); },
      live(c, U) { const Q = S.toad.R; for (let i = 0; i < 3; i++) { const p = (U.t * 0.6 + i / 3) % 1; c.globalAlpha = 0.4 * (1 - p); c.save(); c.beginPath(); c.rect(0, 0, VW, HZ / 2); c.clip(); oval(c, 406, 34, 42 + p * 60, 42 + p * 60, Q[11], 1.5); c.restore(); }
        for (let i = 0; i < 30; i++) { const p = (U.t * (0.3 + h2(i, 1, 115) * 0.3) + h2(i, 2, 115)) % 1, x = h2(i, 3, 115) * VW + Math.sin(p * 8 + i) * 5, y = 300 - p * 250, r = 1.5 + (i % 4) * 1.1; c.globalAlpha = 0.75 * (1 - p); ring(c, x, y, r, Q[10]); c.fillStyle = css(Q[13]); c.fillRect(x - r * 0.5, y - r * 0.5, 1, 1); } for (let i = 0; i < 9; i++) { const p = (U.t * 0.5 + h2(i, 4, 116)) % 1; c.globalAlpha = 0.45 * (1 - p); oval(c, h2(i, 5, 116) * VW, 90 + h2(i, 6, 116) * 200, 4 + p * 26, 2 + p * 11, Q[8], 1); } c.globalAlpha = 1; } },
    // 木甲將軍：巨大的機關內部，齒輪全部轉起來，光從牠腳下沿著地板的格線傳開
    mecha: { R: ramp(['#100a0c', '#321a16', '#6e3c20', '#c67e36', '#ffe4a4'], 14), rim: [255, 190, 100],
      px(x, y) { if (y >= HZ) { const d = y - HZ + 6, q = 900 / (d + 10), u = Math.abs((((x - 480) * q / 210) % 1 + 1) % 1 - 0.5), v = Math.abs(((q * 0.9) % 1 + 1) % 1 - 0.5); return ground(x, y, 41, null, 0.06, 0.21) + (u > 0.5 - 0.0035 * q || v > 0.5 - 0.012 * Math.max(1, q / 4) ? 0.2 : 0); } return 0.2 + sm(0, HZ, y) * 0.22 + (fbm(x / 70, y / 40, 42) - 0.5) * 0.14 + ((x % 96 < 3 || y % 44 < 2) ? -0.1 : 0) + (x % 96 > 44 && x % 96 < 50 && y % 44 > 19 && y % 44 < 25 ? 0.16 : 0); },
      deco(g) { const Q = S.mecha.R; cut(g, x => { x.fillRect(0, HZ - 7, PW, 9); for (const a of [40, 250, 700, 900]) { x.fillRect(a, 0, 14, HZ); x.fillRect(a - 5, 30, 24, 7); x.fillRect(a - 5, 92, 24, 7); } x.fillRect(0, 10, PW, 8); }, (X, y) => Q[(y % 40 < 2 || X % 14 < 2) ? 6 : 3]); },
      kit() { const gear = (r, t, k) => { const D = r * 2 + 16, m = D / 2, [c, x] = cv(D, D), Q = S.mecha.R; cut(x, q => { q.translate(m, m); disc(q, 0, 0, r - 4); for (let i = 0; i < t; i++) { q.save(); q.rotate(i / t * TAU); q.fillRect(-r * 1.4 / t - 1, -r - 5, r * 2.8 / t + 2, 14); q.restore(); } q.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; disc(q, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.2); } disc(q, 0, 0, r * 0.12); }, (X, y) => { const d = Math.hypot(X - m, y - m); return G.pick(Q, k + (d > r - 9 ? 0.12 : 0) + (Math.abs(d - r * 0.3) < 2 || Math.abs(d - r * 0.82) < 2 ? 0.2 : 0) + (n(X / 5, y / 5, 43) - 0.5) * 0.1, X, y); }); return G.hd(c, 2); }; return { a: gear(92, 18, 0.42), b: gear(58, 12, 0.56), c: gear(34, 9, 0.7) }; },
      live(c, U, st, K) { const Q = S.mecha.R, sp = sm(0, 0.5, U.t); c.save(); c.beginPath(); c.rect(0, 0, VW, HZ / 2 - 2); c.clip(); for (const [k, x, y, s] of [['a', 70, 40, 1], ['a', 392, 30, -1], ['b', 142, 14, -1.6], ['b', 318, 50, 1.6], ['b', 460, 58, 1.6], ['c', 190, 48, 2.7], ['c', 12, 6, -2.7], ['c', 272, 20, -2.7], ['c', 232, 60, 2.7]]) { const im = K[k], w = G.iw(im); c.save(); c.translate(x, y); c.rotate(U.t * s * sp * 1.3); c.drawImage(im, -w / 2, -w / 2); c.restore(); } c.restore();
        const [mx, my] = U.at(0, 0), r = Math.max(0, U.t - 0.4) * 240; for (const [o, a, w] of [[0, 0.9, 3], [22, 0.45, 2], [48, 0.25, 1.5]]) if (r - o > 4 && r - o < 520) { c.globalAlpha = a * (1 - (r - o) / 520); oval(c, mx, my, r - o, (r - o) * 0.6, Q[12], w); } c.globalAlpha = 1;
        embers(c, U.t, 44, 45, Q[12], 1.6); } },
    // 幻天魔君：天地都不見了，星星和星雲被吸進那團黑氣，腳下是轉動的八卦陣
    demon: { R: ramp(['#05030e', '#160c34', '#44208a', '#a266e6', '#f6e2ff'], 14), rim: [214, 160, 255],
      px(x, y) { const dx = x - 480, dy = (y - 190) * 1.7, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), arm = Math.cos(a * 2 + Math.log(r + 30) * 3.4 + 1), f = fbm(x / 80, y / 60, 45); return 0.1 + Math.max(0, arm) * Math.exp(-r / 420) * 0.34 * (0.4 + f) + (f - 0.45) * 0.34 + (h2(x >> 1, y >> 1, 46) > 0.9965 ? 0.6 : 0) + (h2(x, y, 47) > 0.997 ? 0.3 : 0); },
      deco(g) { const Q = S.demon.R; for (const [x, y, r] of [[96, 70, 30], [846, 54, 20]]) { cut(g, q => disc(q, x, y, r), (X, Y) => G.pick(Q, 0.62 - (X - x + Y - y) / r * 0.32 + Math.sin(Y / 4) * 0.05, X, Y)); } cut(g, q => { q.lineWidth = 3; q.beginPath(); q.ellipse(96, 70, 50, 11, -0.3, 0.35, Math.PI - 0.25); q.stroke(); }, Q[10]); },
      live(c, U) { const Q = S.demon.R, e = U.e, [bx, by] = U.at(0, 0), O = e && e.orb, ox = O ? O.x * G.K - U.camX : bx, oy = O ? O.y * G.K - U.camY : by - 60; c.fillStyle = css(Q[11]);
        // 八卦陣：兩圈，外圈八個卦象，一起繞著牠轉
        const rx = 92 * sm(0, 0.5, U.t), ry = rx * 0.5; c.globalAlpha = 0.8; oval(c, bx, by, rx, ry, Q[10], 1.5); oval(c, bx, by, rx * 0.66, ry * 0.66, Q[8], 1.5); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + U.t * 0.8, m = [7, 3, 5, 1, 6, 2, 4, 0][i]; for (let l = 0; l < 3; l++) { const q = 0.74 + l * 0.08, L = 0.24; for (let j = -5; j <= 5; j++) { if (!(m >> l & 1) && Math.abs(j) < 2) continue; const b = a + j / 5 * L; c.fillStyle = css(Q[12]); c.fillRect(bx + Math.cos(b) * rx * q - 1, by + Math.sin(b) * ry * q - 0.5, 2, 1); } } } c.globalAlpha = 1;
        for (let i = 0; i < 90; i++) { const p = (U.t * (0.5 + h2(i, 1, 121) * 0.5) + h2(i, 2, 121)) % 1, r = 330 * (1 - p) ** 1.5 + 8, a = h2(i, 3, 121) * TAU + p * p * 2.6; c.globalAlpha = sm(0, 0.15, p) * 0.85; c.fillStyle = css(Q[i % 4 ? 10 : 13]); for (let j = 0; j < 5; j++) { const q = r + j * (2 + p * 4), b = a - j * 0.012 * (1 + p * 5); c.fillRect(ox + Math.cos(b) * q, oy + Math.sin(b) * q * 0.72, 1.5, 1); } } c.globalAlpha = 1; } }
  };
  // ───────────── 會動的小東西 ─────────────
  const CSS = new Map(), css = v => { let s = CSS.get(v); if (!s) CSS.set(v, s = `rgb(${v.map(Math.round).join()})`); return s; };
  function oval(c, x, y, rx, ry, col, w) { c.fillStyle = css(col); const m = Math.ceil(cl((rx + ry) * 1.5, 12, 420)); for (let i = 0; i < m; i++) { const a = i / m * TAU; c.fillRect(Math.round((x + Math.cos(a) * rx) * 2) / 2, Math.round((y + Math.sin(a) * ry) * 2) / 2, w + 0.5, w); } } // 不用 ctx.ellipse 描邊：第一次會很慢
  function ring(c, x, y, r, col) { oval(c, x, y, r, r, col, 0.5); }
  function dust(c, x, y, t, col) { if (t < 0 || t > 0.5) return; c.fillStyle = css(col); c.globalAlpha = 1 - t * 2; for (let i = 0; i < 6; i++) { const s = i - 2.5; c.fillRect(x + s * (3 + t * 14), y - 2 - Math.sin(t * 6.3) * (7 - Math.abs(s) * 1.5), 2.5, 2.5); } c.globalAlpha = 1; }
  function fall(c, t, m, s, fn, vy, vx) { for (let i = 0; i < m; i++) { const y = (h2(i, 1, s) * 340 + t * (vy + i % 5 * 9)) % 340 - 20, x = ((h2(i, 2, s) * 540 - t * vx + Math.sin(t * 1.6 + i) * 12) % 540 + 540) % 540 - 30; fn(x, y, i, t); } }
  function embers(c, t, m, s, col, k) { c.fillStyle = css(col); for (let i = 0; i < m; i++) { const p = (t * (0.35 + h2(i, 1, s) * 0.4) * k + h2(i, 2, s)) % 1; c.globalAlpha = 1 - p; c.fillRect(h2(i, 3, s) * VW + Math.sin(p * 7 + i) * 7, 304 - p * 270, i % 3 ? 1 : 2, i % 3 ? 1 : 2); } c.globalAlpha = 1; }
  function flame(c, x, y, r, t, Q) { for (let j = 0; j < 3; j++) { c.fillStyle = css(Q[j]); const q = r * (1 - j * 0.3); for (let i = 0; i < 6; i++) { const w = q * 2 * (1 - (i / 6) ** 1.5) * (i ? 1 : 0.7), dx = Math.sin(t + i * 0.8) * i * 0.35; c.fillRect(x - w / 2 + dx, y - i * q * 0.6 + j, w, q * 0.6 + 0.5); } } }

  // ───────────── 底圖：魔王登場時分好幾格慢慢畫好，放招時才不會頓 ─────────────
  const made = {}; let job = null;
  function build(kind, rows) { // 一次畫 rows 列；畫完回傳 true
    if (made[kind]) return true; const s = S[kind]; if (!job || job.kind !== kind) { const [c, g] = cv(PW, PH); job = { kind, c, g, y: 0, I: g.createImageData(PW, PH) }; }
    const D = job.I.data, Q = s.R, y1 = Math.min(PH, job.y + rows); for (let y = job.y; y < y1; y++) for (let x = 0; x < PW; x++) { const q = G.pick(Q, cl(s.px(x, y), 0, 1), x, y), i = (y * PW + x) * 4; D[i] = q[0]; D[i + 1] = q[1]; D[i + 2] = q[2]; D[i + 3] = 255; } job.y = y1;
    if (y1 < PH) return false; job.g.putImageData(job.I, 0, 0); if (s.deco) s.deco(job.g); made[kind] = { im: G.hd(job.c, 2), K: s.kit ? s.kit() : {} }; job = null; return true;
  }

  // ───────────── 房間的形狀 ─────────────
  // keep：這幾格照原樣留著（柱子、水池、熔岩、缺口、門）；edge：能走的地板跟外圍的牆交界的線；out：外圍的牆
  let shape = null;
  function shapeOf(st) {
    const r = st.room, key = st.map + r.rx + ',' + r.ry; if (shape && shape.key === key && shape.grid === st.grid) return shape;
    const RW = G.ROOM.w, RH = G.ROOM.h, X = r.rx * RW, Y = r.ry * RH, at = (x, y) => x < 0 || y < 0 || x >= RW || y >= RH ? null : (st.grid[Y + y] || [])[X + x], floor = c => c != null && 'kdi3pV_UL'.includes(c), out = new Set(), Q = [];
    for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) if ((x === 0 || y === 0 || x === RW - 1 || y === RH - 1) && at(x, y) === 'w') Q.push([x, y]);
    while (Q.length) { const [x, y] = Q.pop(), k = y * RW + x; if (out.has(k) || at(x, y) !== 'w') continue; out.add(k); Q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    const keep = [], edge = []; for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
      const c = at(x, y), k = y * RW + x, ringC = x === 0 || x === RW - 1 || y < 2 || y === RH - 1; if (out.has(k)) continue; if (!floor(c) || ringC) { keep.push([x, y, c]); if (c === ';' || c === '~') for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = at(x + a, y + b); if (o !== c && floor(o)) edge.push([x, y, a, b]); } continue; }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (out.has((y + b) * RW + x + a)) edge.push([x, y, a, b]);
    }
    return shape = { key, grid: st.grid, x: X, y: Y, keep, edge, out };
  }

  // ───────────── 給遊戲用 ─────────────
  const U = { kind: null, a: 0, t: 0, r: 0, hold: 0, gap: 0, skip: false, on: false, e: null, map: '', camX: 0, camY: 0, bx: 0, by: 0, at(dx, dy) { return [this.bx * G.K - this.camX + dx, this.by * G.K - this.camY + dy]; } };
  // 每一格跑一次：回傳 true＝大招剛開始（給 game.js 放聲音）
  function step(st, dt) {
    if (U.map !== st.map) { U.map = st.map; U.a = 0; U.gap = 0; U.hold = 0; U.on = false; U.e = null; }
    const e = st.ents.find(o => o.boss && !o.guard && !o.dead), W = e && WHEN[e.kind]; let start = false;
    if (W && !made[e.kind] && !G.noDraw) build(e.kind, 8);
    let on = !!(W && !e.dying && e.phase >= 2 && st.room && W[0](e)); U.gap = Math.max(0, U.gap - dt);
    if (!on) U.skip = false; else if (U.a <= 0 && !U.on && (U.gap > 0 || U.skip)) { U.skip = true; on = false; } // 離上一次演出太近：這一招就照平常的樣子放
    if (on) { if (!U.on && !(U.a > 0 && U.kind === e.kind)) { U.kind = e.kind; U.t = 0; U.r = 0; U.a = 0; start = true; } U.e = e; U.hold = W[1]; } else U.hold -= dt; U.on = on; if (U.a > 0) U.gap = GAP;
    if (U.e) { U.bx = U.e.x; U.by = U.e.y; if (U.e.dying || U.e.dead) U.hold = 0; }
    if (on || U.hold > 0) { U.a = 1; U.r = Math.min(700, U.r + dt * 1500); } else U.a = Math.max(0, U.a - dt * 2.6);
    if (U.a > 0) U.t += dt; else U.e = null; return start;
  }
  let oc = null, og = null;
  function under(ctx, st, camX, camY) { // 地面畫好之後、影子和角色之前
    if (U.a <= 0 || !U.kind || !st.room || U.map !== st.map) return; if (!build(U.kind, PH)) return; if (!oc) { oc = G.mk(BW, BH); og = oc.getContext('2d'); }
    const s = S[U.kind], M = made[U.kind], F = shapeOf(st), AT = G.AT, ox = F.x * AT - camX, oy = F.y * AT - camY; U.camX = camX; U.camY = camY;
    og.setTransform(R, 0, 0, R, 0, 0); og.globalCompositeOperation = 'source-over'; og.globalAlpha = 1; og.imageSmoothingEnabled = false; og.drawImage(M.im, 0, 0, VW, VH); if (!s.top) s.live(og, U, st, M.K);
    // 柱子、水池、熔岩、缺口、門：挖開，露出原本的地面
    og.globalCompositeOperation = 'destination-out'; og.fillStyle = '#000'; for (const hole of [true, false]) { og.globalAlpha = hole ? 0.42 : 0.84; og.beginPath(); for (const [x, y, c] of F.keep) if ((c === ';') === hole) og.rect(ox + x * AT, oy + y * AT, AT, AT); og.fill(); }
    og.globalCompositeOperation = 'source-over'; og.globalAlpha = 1; if (s.top) s.live(og, U, st, M.K); og.globalAlpha = 0.55 + 0.2 * Math.sin(U.t * 5); og.fillStyle = `rgb(${s.rim.join()})`; for (const [x, y, a, b] of F.edge) { const X = ox + x * AT, Y = oy + y * AT; if (a) og.fillRect(a > 0 ? X + AT - 1 : X, Y, 1, AT); else og.fillRect(X, b > 0 ? Y + AT - 1 : Y, AT, 1); } og.globalAlpha = 1;
    // 地刺、火柱、冰柱的落點：再補一圈往內收的亮圈，換了地面一樣看得清楚
    og.globalAlpha = 0.9; for (const o of st.ents) if (o.type === 'spike' && !o.water && o.t >= 0 && o.t < o.warn) { const k = 1 - o.t / o.warn, X = o.x * G.K - camX, Y = o.y * G.K - camY; oval(og, X, Y, 11 + k * 9, 5.5 + k * 4.5, s.rim, 1); } og.globalAlpha = 1;
    const [bx, by] = U.at(0, -14); ctx.save(); if (U.r < 640) { ctx.beginPath(); ctx.arc(bx, by, U.r, 0, TAU); ctx.clip(); } ctx.globalAlpha = 0.96 * U.a; ctx.drawImage(oc, 0, 0, VW, VH); ctx.restore();
    if (U.r < 600) { ctx.globalAlpha = 1 - U.r / 600; oval(ctx, bx, by, U.r, U.r, s.rim, 3); oval(ctx, bx, by, U.r * 0.94, U.r * 0.94, s.rim, 1.5); ctx.globalAlpha = 1; } // 從魔王身上往外擴開的光圈
  }
  // 黑漆漆的房間（古墓）：遠景那一圈挖亮，地板維持原本的暗，躲在黑暗裡的魔王一樣看不到
  function lit(dctx, st, camX, camY) { if (U.a <= 0 || !st.room || U.map !== st.map) return; const F = shapeOf(st), AT = G.AT; dctx.globalAlpha = 0.9 * U.a * Math.min(1, U.r / 300); dctx.fillStyle = '#000'; for (const k of F.out) dctx.fillRect(F.x * AT + k % G.ROOM.w * AT - camX, F.y * AT + Math.floor(k / G.ROOM.w) * AT - camY, AT, AT); dctx.globalAlpha = 1; }
  // 天上的月亮、太陽也是一盞燈（light.js 的 spell 會來拿）：[x, y, 半徑, 顏色, 多亮]
  const SKY = { bamboo: [406, 28, [200, 255, 170]], crow: [406, 37, [255, 170, 90]], wolf: [406, 30, [190, 215, 255]], queen: [406, 27, [255, 225, 160]], toad: [406, 34, [205, 255, 130]] };
  const sky = () => { const k = U.a > 0 && SKY[U.kind]; return k ? [(U.camX + k[0]) / G.K, (U.camY + k[1]) / G.K, 130, k[2], 0.8 * U.a] : null; };
  G.ult = { sky, step, under, lit, on: () => U.a > 0 ? U.a : 0, kinds: Object.keys(S), U };
})();
