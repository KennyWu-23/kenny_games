'use strict';
// 畫面質感的工具：把原本的圖重新打光、主角和妖怪的補格動作、新的樹／房子／石頭畫法。
// 造型不改：打光只動明暗，補格是把原圖稍微壓扁、拉長、傾斜。
(function () {
  const { hash2: h2, vnoise: vn, rgb } = G, cl = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // 色階：用幾個手挑的關鍵色內插（暗部偏冷、亮部偏暖）
  const ramp = (keys, n) => { const K = keys.map(rgb); return Array.from({ length: n || 7 }, (_, i) => { const f = i / ((n || 7) - 1) * (K.length - 1), k = Math.min(K.length - 2, Math.floor(f)); return mixc(K[k], K[k + 1], f - k).map(Math.round); }); };
  const pick = (R, v) => R[Math.round(cl(v, 0, 1) * (R.length - 1))];
  const raw = im => im.px || (im.px = im.getContext('2d').getImageData(0, 0, im.width, im.height)); // 讀過一次就留著
  const put = (d, w, h, hd) => { const c = G.mk(w, h); c.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0); if (hd) c.hd = hd; return c; };

  // ───────────── 重新打光 ─────────────
  // 人物（主角、村民）：背光面、頭壓在身上的影子、受光側的亮邊
  function relight(im) {
    const w = im.width, h = im.height, s = raw(im).data, d = new Uint8ClampedArray(s), z = (im.hd || 1) / 2, chin = 37 * z, op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && s[(y * w + x) * 4 + 3] > 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; if (!s[i + 3]) continue;
      if (!op(x - 1, y) || !op(x + 1, y) || !op(x, y - 1) || !op(x, y + 1)) { d[i] = s[i] * 0.8; d[i + 1] = s[i + 1] * 0.74; d[i + 2] = s[i + 2] * 0.95; continue; }
      let far = 0; for (let k = 1; k <= 8; k++) if (op(x + k, y)) far++; else break;
      let k = far < 3 ? 0.56 : far < 6 ? 0.74 : 1; if (y > chin && y <= chin + 5 && Math.abs(x - w / 2) < 11 - (y - chin)) k = Math.min(k, 0.6); if (y > h * 0.8) k *= 0.88;
      if (k < 1) { d[i] = s[i] * k; d[i + 1] = s[i + 1] * (k * 0.98); d[i + 2] = s[i + 2] * (k + (1 - k) * 0.34); }
      else if (!op(x - 2, y - 1) || !op(x - 1, y - 2)) { d[i] = s[i] * 1.12 + 34; d[i + 1] = s[i + 1] * 1.08 + 26; d[i + 2] = s[i + 2] + 8; }
      else { d[i] = s[i] * 1.03 + 3; d[i + 2] = s[i + 2] * 0.94; }
    }
    return put(d, w, h, im.hd);
  }
  // 妖怪：離輪廓越遠當成越鼓，推出每一點的朝向，再用左上的光算亮暗；線條、五官、顏色都不動
  function enhance(im) {
    const w = im.width, h = im.height, d = raw(im).data, n = w * h, D = new Float32Array(n), on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 200, at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : D[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) D[y * w + x] = Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4);
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) if (on(x, y)) D[y * w + x] = Math.min(at(x, y), at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4);
    const Q = im.hd > 1 ? 13 : 7; let H = D.map(v => { const k = 1 - Math.min(1, v / Q); return Q * Math.sqrt(1 - k * k); });
    for (let q = 0; q < 2; q++) { const o = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h) s += H[Y * w + X]; } o[y * w + x] = s / 9; } H = o; }
    const hh = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : H[y * w + x], o = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; if (!on(x, y)) continue; const r = d[i], g = d[i + 1], b = d[i + 2], lum = r * 0.3 + g * 0.59 + b * 0.11, dist = D[y * w + x]; if (lum < 46 || (r > 215 && r - b > 130 && g > 90)) continue; // 描邊、眼珠、會發光的顏色不動
      const nx = (hh(x - 1, y) - hh(x + 1, y)) / 2, ny = (hh(x, y - 1) - hh(x, y + 1)) / 2, L = Math.hypot(nx, ny, 1); let v = (nx * -0.52 + ny * -0.62 + 0.59) / L - 0.59; v = Math.round(v / 0.13) * 0.13;
      let c; if (v < 0) { const k = cl(1 + v * 0.82, 0.42, 1), q = 1 - k; c = [r * (k - q * 0.12), g * (k - q * 0.1), b * (k + q * 0.42)]; } else { const k = v * 0.78; c = [r + (255 - r) * k + 6 * v, g + (246 - g) * k, b + (205 - b) * k * 0.7]; }
      if (dist > 1 && dist < 2.6 && nx + ny < -0.75 && !on(x + 3, y + 2)) c = [c[0] + 20, c[1] + 34, c[2] + 62]; // 背光邊一道淡淡的反光，跟地面分開
      const m = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; for (let q = 0; q < 3; q++) o[i + q] = m + (c[q] - m) * 1.12;
    }
    return put(o, w, h, im.hd);
  }
  const tint = (im, col, a) => { const c = G.mk(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0, im.width, im.height); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = a == null ? 1 : a; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); if (im.hd) c.hd = im.hd; return c; };
  const memo = fn => { const M = new WeakMap(); return im => { let r = M.get(im); if (!r) M.set(im, r = fn(im)); return r; }; };
  const small = im => im.width < 12 || im.height < 12 || !im.getContext;
  G.paintRaw = raw;
  const T = G.paint = { relight: memo(relight), enhance: memo(im => small(im) ? im : enhance(im)), white: memo(im => tint(im, '#fff')), dark: memo(im => tint(im, '#1c1c50', 0.4)), tint, ramp, pick, mixc, cl, lerp };

  // ───────────── 畫圖時換上打光後的圖、加上補格的變形 ─────────────
  // G.skin：畫這個角色期間，每張圖都先換成打光過的；G.pose：以腳底為中心壓扁、拉長、傾斜，尾巴下襬慢半拍
  G.skin = null; G.pose = null; G.skinTop = 0;
  const P = CanvasRenderingContext2D.prototype, DI = P.drawImage;
  P.drawImage = function (im) {
    if (!G.skin) return DI.apply(this, arguments);
    const a = arguments, fn = G.skin; G.skin = null; const k = fn(im); G.skin = fn; // 換圖的時候先關掉，免得換圖用的畫圖又繞回來
    const n = a.length, q = G.pose; let X, Y, W, H, sx = 0, sy = 0, sw = G.iw(im), sh = G.ih(im);
    if (n === 3) { X = a[1]; Y = a[2]; W = sw; H = sh; } else if (n === 5) { X = a[1]; Y = a[2]; W = a[3]; H = a[4]; } else { sx = a[1]; sy = a[2]; sw = a[3]; sh = a[4]; X = a[5]; Y = a[6]; W = a[7]; H = a[8]; }
    if (Y < G.skinTop) G.skinTop = Y;
    if (!q) return DI.call(this, k, sx, sy, sw, sh, X, Y, W, H);
    this.save(); this.translate(q.x, q.y - q.lift); this.transform(q.sx, 0, -q.lean, q.sy, 0, 0);
    if (!q.wave) DI.call(this, k, sx, sy, sw, sh, X - q.x, Y - q.y, W, H);
    else { const N = 8; for (let i = 0; i < N; i++) { const v = 1 - (i + 0.5) / N; DI.call(this, k, sx, sy + sh * i / N, sw, sh / N, X - q.x + Math.round(q.wave(v) * 2) / 2, Y - q.y + H * i / N, W, H / N + 0.02); } }
    this.restore();
  };

  // 每種妖怪怎麼動：blob 果凍一樣蠕動、float 飄、walk 一步一步踏、fly 拍翅膀、crawl 爬、still 不走動的只有呼吸
  const KIND = {}; for (const [k, l] of Object.entries({
    blob: 'mud mudlet magma leech hopper shroom hopz', float: 'ghost jelly lanternghost mistghost wisp ballspark cloudbeast stormlet mirage', walk: 'zombie guard snowwolf archer kappa skeleton puppet tsoldier marionette tiangou mirrorboy snowman mole crab',
    fly: 'firebat icebat bee vulture tbird', crawl: 'salamander scorpion', still: 'frog xbow turret icecrystal ghosthand'
  })) for (const n of l.split(' ')) KIND[n] = k;
  const TAU = Math.PI * 2, WIND = { wind: 1, crouch: 1, coil: 1, warn: 1, aim: 1, swell: 1, raise: 1 }, LUNGE = { lunge: 1, spring: 1, thrust: 1, dash: 1, bite: 1 };
  T.mobPose = function (e, x, y, t) {
    const kind = KIND[e.type]; if (!kind) return null;
    const q = { x, y, sx: 1, sy: 1, lean: 0, lift: 0, wave: null }, sp = e.px0 == null ? 0 : Math.hypot(e.x - e.px0, e.y - e.py0); e.px0 = e.x; e.py0 = e.y; if (sp > 0.05 && sp < 8) e.mvT = t; // 剛剛有沒有在動
    const mv = t - (e.mvT || -9) < 0.15, p = e.t + (e.id0 || (e.id0 = Math.random() * 9 + 0.01)), s = r => Math.sin(p * r * TAU);
    if (kind === 'blob') { const r = mv ? 1.15 : 0.7, k = s(r); q.sy = 1 + k * 0.08; q.sx = 1 - k * 0.06; q.wave = v => Math.sin((p * r - v * 0.24) * TAU) * 1.5 * v; }
    else if (kind === 'float') { q.lift = s(0.75) * 1.2; q.sy = 1 + s(0.77) * 0.03; q.wave = v => Math.sin((p * 0.75 - (1 - v) * 0.6) * TAU) * 2.1 * Math.pow(1 - v, 1.3); q.lean = s(0.75) * 0.03; }
    else if (kind === 'walk') { if (mv) { const k = s(1.4); q.lift = Math.abs(k) * 1.1; q.lean = k * 0.05; const c = Math.abs(Math.cos(p * 1.4 * TAU)); q.sy = 1 - c * 0.035; q.sx = 1 + c * 0.025; } else { q.sy = 1 + s(0.5) * 0.018; q.sx = 1 - s(0.5) * 0.012; } }
    else if (kind === 'fly') { const k = s(1.9); q.lift = -k * 1.3; q.sy = 1 - k * 0.05; q.sx = 1 + k * 0.03; }
    else if (kind === 'crawl') { const k = s(mv ? 1.6 : 0.5) * (mv ? 1 : 0.4); q.sx = 1 + k * 0.05; q.sy = 1 - k * 0.05; }
    else { q.sy = 1 + s(0.6) * 0.022; q.sx = 1 - s(0.6) * 0.016; }
    const f = e.face === 1 || e.face === -1 ? e.face : 0, w = WIND[e.state] || e.wind > 0 || e.aim > 0;
    if (w) { if (e.w0 == null) e.w0 = t; const k = Math.min(1, (t - e.w0) / 0.15); q.sy *= 1 - k * 0.12; q.sx *= 1 + k * 0.1; q.lean -= f * k * 0.1; if (k === 1) q.x += Math.floor(t * 30) % 2 ? 0.5 : -0.5; } // 出手前：往下蹲、微微發抖
    else e.w0 = null;
    if (LUNGE[e.state] || e.dash > 0 || e.dive > 0) { q.sy *= 0.96; q.sx *= 1.08; q.lean += f * 0.16; }
    if (e.flash > 0) { const u = 0.2 - e.flash, k = Math.exp(-u * 9) * Math.cos(u * 34); q.sx *= 1 + k * 0.22; q.sy *= 1 - k * 0.18; } // 挨打：壓扁再彈回來
    return q;
  };

  // ───────────── 新的場景物件（2 倍密度）─────────────
  function Px(w, h) { this.w = Math.ceil(w); this.h = Math.ceil(h); this.d = new Uint8ClampedArray(this.w * this.h * 4); }
  Px.prototype.set = function (x, y, c, a) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a == null ? 255 : a; };
  Px.prototype.edge = function () { const s = this.d.slice(), w = this.w, h = this.h, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && s[(y * w + x) * 4 + 3] > 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!on(x, y)) { const n = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([a, b]) => on(x + a, y + b)); if (n) { const j = ((y + n[1]) * w + x + n[0]) * 4; this.set(x, y, [s[j] * 0.3 + 10, s[j + 1] * 0.3 + 9, s[j + 2] * 0.3 + 22]); } } return this; };
  Px.prototype.cv = function () { return put(this.d, this.w, this.h, 2); };
  T.Px = Px;
  const GREEN = ramp(['#0c2026', '#143a34', '#2a5a36', '#5a8238', '#a2ac46', '#e6d878'], 9), PINK = ramp(['#341434', '#702850', '#b84870', '#ea8494', '#ffbeb4', '#fff0dc'], 9), BARK = ramp(['#160e18', '#38242a', '#6a4636', '#a87a50', '#dcb47c'], 7), STONE = ramp(['#1a1c30', '#3c4458', '#6e7678', '#a8a890', '#e8dcb4'], 8);
  const TILE = ramp(['#0e1624', '#22323e', '#40565a', '#748678', '#b8b890'], 8), GILT = ramp(['#3a1c18', '#8a4c20', '#d09038', '#f4cc68', '#fff4c0'], 8), WALL = ramp(['#5a4e58', '#90806e', '#cbb890', '#f2e2b8'], 7), WOOD = ramp(['#1a0e18', '#42242a', '#7a4430', '#b87446', '#eab878'], 7), GOLD = ramp(['#4a2418', '#a86a28', '#f0c050', '#fff4b8'], 6), CRIM = ramp(['#30101e', '#76202a', '#c03a30', '#f07850'], 7);
  T.R = { GREEN, PINK, BARK, STONE };
  // 樹葉團：很多小葉簇從後往前疊，每簇的亮度由它在樹冠球面上的位置決定，所以有成塊的亮面和暗面
  const LEAF = [[0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [3, 2], [1, 3], [2, 3]];
  function foliage(Q, blobs, R, seed, dens) {
    const L = []; blobs.forEach(([cx, cy, rx, ry, lift], bi) => { const n = rx * ry * (dens || 0.18); for (let i = 0; i < n; i++) { const a = h2(i, bi, seed) * 6.283, r = Math.sqrt(h2(i, bi, seed + 1)), u = Math.cos(a) * r, v = Math.sin(a) * r, nz = Math.sqrt(1 - Math.min(1, r * r)), b = 0.4 - u * 0.36 - v * 0.4 + nz * 0.1 + (lift || 0) + (h2(i, bi, seed + 2) - 0.5) * 0.26; L.push([cx + u * rx, cy + v * ry, b, bi * 0.24 + b + nz * 0.3, i]); } });
    blobs.forEach(([cx, cy, rx, ry]) => { for (let y = -ry; y < ry; y++) for (let x = -rx; x < rx; x++) if ((x / rx) ** 2 + (y / ry) ** 2 < 0.82) Q.set(cx + x, cy + y, R[0]); });
    L.sort((a, b) => a[3] - b[3]); for (const [x, y, b, , i] of L) { const f = i & 1; for (const [a, c] of LEAF) Q.set(x + (f ? -a : a), y + c, pick(R, b + (a + c < 1 ? 0.1 : a + c > 4 ? -0.12 : 0))); }
  }
  function trunk(Q, pts, r0, r1, seed, BK) { const BARK = BK || T.R.BARK; const n = 60; for (let k = 0; k <= n; k++) { const f = k / n * (pts.length - 1), i = Math.min(pts.length - 2, f | 0), t = f - i, x = lerp(pts[i][0], pts[i + 1][0], t), y = lerp(pts[i][1], pts[i + 1][1], t), r = lerp(r0, r1, k / n); for (let d = -Math.ceil(r); d <= r; d++) for (let e = 0; e < 3; e++) { const u = d / r; if (Math.abs(u) <= 1) Q.set(x + d, y + e, pick(BARK, 0.46 - u * 0.42 + (vn((x + d) / 2, (y + e) / 9, seed) - 0.5) * 0.5)); } } }
  T.TREE = [29, 62]; // 錨點（樹幹底部，美術單位）；大小照一格 24 點的格子，樹冠比舊的寬一點
  T.tree = function (seed, blossom, leaf) {
    const k = 0.66, Q = new Px(116, 128), X = 58, B = 123, j = i => (h2(i, 7, seed) - 0.5) * 12, R = leaf || (blossom ? PINK : GREEN);
    trunk(Q, [[X - 2, B], [X + 2 + j(1) * 0.3, B - 40 * k], [X + j(2) * k, B - 86 * k]], 6.4, 3.6, seed); for (const d of [-14, -7, 9, 15]) trunk(Q, [[X + d * k, B + 1], [X + d * 0.4 * k, B - 12 * k]], 1.8, 2.8, seed);
    trunk(Q, [[X, B - 56 * k], [X - 28 * k, B - 88 * k]], 2.8, 1.8, seed); trunk(Q, [[X, B - 62 * k], [X + 30 * k, B - 92 * k]], 2.8, 1.8, seed);
    foliage(Q, [[34, -84, 32, 25, -0.22], [-38, -82, 32, 24, -0.12], [4, -78, 36, 22, -0.26], [38 + j(3), -108, 33, 27, -0.1], [-40 + j(4), -110, 34, 28, 0.02], [16 + j(5), -136, 35, 29, 0], [-16 + j(6), -140, 36, 29, 0.1], [-6, -108, 36, 28, 0.06]].map(b => [X + b[0] * k, B + b[1] * k, b[2] * k, b[3] * k, b[4]]), R, seed, 0.2);
    if (R.hang) for (let i = 0; i < 17; i++) { let x = X - 44 + h2(i, 3, seed) * 88, y = B - 64 + h2(i, 4, seed) * 14; const L = 9 + h2(i, 5, seed) * 20; for (let t = 0; t < L; t++) { const u = Math.sin(t * 0.35 + i) * 0.8; Q.set(x + u, y + t, pick(R.hang, 0.75 - t / L * 0.5)); if (t < L * 0.6) Q.set(x + u + 1, y + t, pick(R.hang, 0.45 - t / L * 0.4)); } } // 垂下來的苔
    return Q.edge().cv();
  };
  // 竹叢：三四根粗細不一的竹竿，一節一節，上半部一簇簇往下垂的細葉；錨點 [19, 78]（美術單位）
  T.bamboo = function (seed, R) {
    const Q = new Px(80, 162), r = (i, j) => h2(i, j, seed), B = 155, N = 3 + (r(9, 9) < 0.4 ? 1 : 0), st = [];
    for (let k = 0; k < N; k++) st.push({ x: 13 + (k + 0.15 + r(k, 1) * 0.7) * 52 / N, top: 10 + r(k, 2) * 34, w: 2.4 + r(k, 3) * 1.3, ln: (r(k, 4) - 0.5) * 15, b: B - r(k, 5) * 6, d: r(k, 6) });
    st.sort((a, b) => a.b - b.b);
    const leaf = (x, y, an, L, v) => { for (let t = 0; t <= L; t += 0.6) { const k = t / L, w = Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.12)) * 1.9, px = x + Math.cos(an) * t, py = y + Math.sin(an) * t + k * k * 3; for (let e = -w; e <= w; e++) Q.set(px - Math.sin(an) * e, py + Math.cos(an) * e, pick(R, v - (e > 0.4 ? 0.16 : e < -0.6 ? -0.12 : 0) - k * 0.06)); } };
    const at = (s, y) => { const k = (s.b - y) / (s.b - s.top); return s.x + s.ln * k * k; };
    const spray = (s, front, k) => { for (let i = 0; i < 8; i++) { if ((i & 1) === front) continue; const y = s.top + i * 9.5 + r(i, k + 20) * 5, x = at(s, y), sd = ((i >> 1) + k) & 1 ? 1 : -1, v = (front ? 0.36 : 0.64) + (r(i, k + 40) - 0.5) * 0.16 - i * 0.018; for (let j = 0; j < 4; j++) { const an = sd > 0 ? 0.05 + j * 0.42 + r(i, j + 50) * 0.25 : Math.PI - 0.05 - j * 0.42 - r(i, j + 60) * 0.25; leaf(x + sd * 3, y + j * 1.5, an, 13 + r(j, i + 70) * 7 - j * 1.4, v - (sd > 0 ? 0.08 : 0) + (j === 1 ? 0.08 : 0)); } } };
    st.forEach((s, k) => {
      spray(s, 1, k);
      for (let y = s.b | 0; y > s.top; y--) { const x = at(s, y), nd = (y - s.top) % 25, w = s.w + (nd < 2 ? 0.8 : 0); for (let e = -Math.ceil(w); e <= w; e++) { const u = e / w; if (Math.abs(u) > 1) continue; Q.set(x + e, y, pick(R, 0.66 - s.d * 0.12 - u * 0.34 - Math.max(0, u) * 0.12 + (nd < 1 ? -0.42 : nd < 2 ? 0.26 : nd < 4 ? 0.1 : -nd * 0.004) - Math.max(0, (y - s.b + 26) / 26) * 0.2)); } }
      spray(s, 0, k);
    });
    for (let i = 0; i < 9; i++) leaf(12 + r(i, 80) * 54, B - 1 - r(i, 81) * 5, -Math.PI * (0.15 + r(i, 82) * 0.7), 6 + r(i, 83) * 6, 0.36 + r(i, 84) * 0.2);
    return Q.edge().cv();
  };
  // 雪松：一層層往外垂的枝條，每一枝上面壓著雪；錨點 [22, 64]（美術單位）
  T.pine = function (seed, R, SN) {
    const Q = new Px(88, 134), r = (i, j) => h2(i, j, seed), X = 44, B = 128; trunk(Q, [[X, B], [X, B - 26]], 4.2, 3.4, seed); for (const d of [-9, 9]) trunk(Q, [[X + d, B + 1], [X + d * 0.3, B - 7]], 1.4, 2.4, seed);
    const bough = (cx, cy, rx, ry, u, lit) => { for (let y = -ry; y <= ry + 3; y++) for (let x = -rx; x <= rx; x++) { const p = x / rx, dr = p * p * ry * 0.7 * 0.6 + u * x * 0.22, yy = y - dr, q = yy / ry, jag = h2(cx + x | 0, 3, seed + 7) * 3.4; if (p * p + q * q > 1 && !(yy > 0 && yy < Math.sqrt(Math.max(0, 1 - p * p)) * ry + jag && Math.abs(p) < 0.92)) continue; const sn = q < -0.12 + Math.sin((cx + x) * 0.7 + seed) * 0.2; Q.set(cx + x, cy + y, sn ? pick(SN, 0.9 - p * 0.14 - u * 0.2 + lit * 0.5 + (q > -0.32 ? -0.24 : 0)) : pick(R, 0.52 - p * 0.14 - u * 0.24 - q * 0.22 + lit + (h2(cx + x | 0, (cy + y) >> 2, seed) - 0.5) * 0.26)); } };
    for (let L = 0; L < 6; L++) { const y = B - 24 - L * 16.5, w = 35 - L * 5.6, n = Math.max(1, 6 - L); for (let row = 0; row < 2; row++) for (let i = 0; i < n + 1 - row; i++) { const m = n + 1 - row, u = m === 1 ? 0 : (i / (m - 1)) * 2 - 1, rx = 8.5 + (5 - L) * 0.7; bough(X + u * (w - rx) * (row ? 0.75 : 1) + (r(i, L) - 0.5) * 3, y + u * u * 5 - (row ? 0 : 6) + (row ? 3 : 0), rx, 6.4, u, row ? 0.04 : -0.1); } }
    bough(X, B - 114, 5, 6, 0, 0.06); for (let k = 0; k < 9; k++) Q.set(X + (k > 5 ? 0 : 0), B - 119 - k, SN[SN.length - 1 - (k > 6 ? 1 : 0)]);
    return Q.edge().cv();
  };
  // 枯樹：歪歪扭扭的主幹，一路分叉到細枝；R 是樹皮的色階（每一區不同）
  T.deadTree = function (seed, R, small) {
    const Q = new Px(120, 128), r = i => h2(i, 5, seed); let n = 0;
    const grow = (x, y, an, len, w, dep) => {
      const b = (r(n++) - 0.5) * 0.7, mx = x + Math.cos(an + b) * len * 0.5, my = y - Math.sin(an + b) * len * 0.5, ex = mx + Math.cos(an - b * 0.8) * len * 0.5, ey = my - Math.sin(an - b * 0.8) * len * 0.5;
      if (dep) { const m = dep > 2 ? 3 : 2; for (let k = 0; k < m; k++) { const s = (k % 2 ? 1 : -1) * (0.45 + r(n++) * 0.5) * (k === 2 ? 0.3 : 1); if (k < 2 || r(n++) < 0.7) { const f = k === 1 ? 0.55 : 1, X = f < 1 ? mx : ex, Y = f < 1 ? my : ey; grow(X, Y, lerp(an, Math.PI / 2, 0.12) + s, len * (0.62 + r(n++) * 0.16), Math.max(0.6, w * 0.6), dep - 1); } } }
      trunk(Q, [[x, y], [mx, my], [ex, ey]], w, Math.max(0.5, w * 0.62), seed + n, R);
    };
    const an = Math.PI / 2 + (r(90) - 0.5) * 0.4; for (const d of [-13, -7, 8, 14]) trunk(Q, [[60 + d, 121], [60 + d * 0.3, 111]], 1.4, 2.8, seed, R);
    if (small) grow(60, 119, an, 23, 4.6, 4); else grow(60, 119, an, 40, 6, 4); if (R.ember) for (let i = 0; i < 1400; i++) { const x = h2(i, 1, seed) * 120 | 0, y = h2(i, 2, seed) * 118 | 0; if (Q.d[(y * 120 + x) * 4 + 3] && h2(x >> 2, y >> 3, seed) < 0.13) { Q.set(x, y, R.ember[i % 3]); Q.set(x, y + 1, R.ember[0]); } } return Q.edge().cv(); // small：後面緊貼著石頭、墓碑時用矮的，才不會像頂著石頭
  };
  // 椰子樹（綠洲的蜃景）：一節一節的彎樹幹，頂上一圈往外垂的羽狀葉；錨點 [30, 58]（美術單位）
  T.palm = function (seed) {
    const Q = new Px(120, 124), s = seed ? 1 : -1, tx = 60 + s * 12, ty = 40, G_ = GREEN;
    for (let k = 0; k <= 160; k++) { const t = k / 160, x = 60 + s * 12 * t * t, y = 116 + (ty - 116) * t, w = 5 - t * 2.2 + (t < 0.08 ? 2 : 0), ring = (k % 14) < 3; for (let d = -Math.ceil(w); d <= w; d++) if (Math.abs(d) <= w) Q.set(x + d, y, pick(T.R.BARK, 0.62 - d / w * 0.3 - (ring ? 0.24 : 0) + (h2(d + 9, k, seed) - 0.5) * 0.1)); }
    const F = [[-2.75, 40], [-0.4, 40], [-3.3, 44], [0.16, 44], [-2.2, 32], [-0.95, 32], [-3.75, 36], [0.6, 36]];
    F.forEach(([a, L], i) => { for (let q = 0; q <= L; q += 0.5) { const u = q / L, x = tx + Math.cos(a) * q, y = ty + Math.sin(a) * q * 0.72 + u * u * 22, ll = (u < 0.12 ? u / 0.12 : 1 - (u - 0.12) * 0.8) * 11, lit = 0.62 - Math.cos(a) * 0.14 - u * 0.12 + (i > 5 ? -0.16 : 0);
      if ((q * 2 | 0) % 3 !== 2) for (let e = 1; e < ll; e += 0.7) { const g = e / ll; Q.set(x - e * 0.45 * Math.sign(Math.cos(a)) * -1, y + e, pick(G_, lit - 0.12 - g * 0.22)); Q.set(x + e * 0.5 * Math.sign(Math.cos(a)), y - e * 0.32, pick(G_, lit + 0.08)); }
      Q.set(x, y, pick(G_, lit + 0.24)); Q.set(x, y + 1, pick(G_, lit)); } });
    for (const [a, b] of [[-5, 5], [4, 6], [0, 9]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y < 17) Q.set(tx + a + x, ty + b + y, pick(T.R.BARK, 0.55 - x * 0.07 - y * 0.08));
    return Q.edge().cv();
  };
  // 墓碑：四種（圓頂、方碑加簷、斷碑、歪倒的），左邊受光、右邊有厚度，腳下長草和青苔
  T.tomb = function (v, R, GR) {
    const Q = new Px(68, 72), cx = 31, B = 62, hw = [13, 14, 14, 12][v], ht = [40, 38, 24, 40][v], ln = v === 3 ? 0.16 : 0;
    const face = (x, y, u, k) => pick(R, 0.66 - u * 0.12 - (1 - k) * 0.18 + (vn(x / 5, y / 5, v + 3) - 0.5) * 0.3 + (h2(x, y, v) - 0.5) * 0.07);
    for (let y = B - 1; y < B + 6; y++) for (let x = cx - hw - 6; x < cx + hw + 10; x++) Q.set(x, y, pick(R, y < B + 1 ? 0.78 : x > cx + hw + 5 ? 0.2 : 0.44 - (y - B) * 0.03 + (h2(x >> 1, y, 5) - 0.5) * 0.1)); // 底座
    for (let j = 0; j < ht; j++) for (let i = -hw; i < hw + 5; i++) {
      const k = j / ht, y = B - 1 - j, x = Math.round(cx + i + j * ln), u = i / hw; let top = ht; if (v === 0 || v === 3) top = ht - hw * 0.8 + Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(i < hw ? u : 1)) ** 2)) * hw * 0.8; if (v === 2) top = ht - 5 + vn((i + 20) / 5, 1, 8) * 12 - (i + hw) * 0.25; if (j >= top) continue;
      if (i >= hw) { const jt = v === 2 ? j < ht * 0.55 : j < ht - hw * (v === 1 ? 0 : 0.7); if (jt) Q.set(x, y, pick(R, 0.16 + (h2(x, y, 6) - 0.5) * 0.08)); continue; }
      const rim = i < -hw + 2 || j > top - 3 ? 0.2 : i > hw - 3 ? -0.14 : 0, inn = Math.abs(i) < hw - 4 && j > 6 && j < top - 7; let c = face(x, y, u, k); if (rim) c = pick(R, 0.62 + rim); if (inn && (Math.abs(i) > hw - 6 || j < 8)) c = pick(R, 0.34); // 刻進去的邊框
      if (inn && Math.abs(i) < 4 && j < top - 10 && j > 10 && (j % 7 < 5) && h2(i + 9, j, v + 20) < 0.62) c = pick(R, 0.2); // 碑文
      if (vn(x / 6, y / 4, v + 30) > 0.52 + k * 0.5) c = pick(GREEN, 0.3 + h2(x, y, 7) * 0.3); Q.set(x, y, c);
    }
    if (v === 1) for (let j = 0; j < 8; j++) for (let i = -hw - 5 + j * 0.8 | 0; i < hw + 8 - j * 0.8; i++) Q.set(cx + i, B - ht - j + 2, pick(R, j > 5 ? 0.86 : i > hw + 2 ? 0.2 : 0.56 - i / 60 - (j < 2 ? 0.26 : 0)));
    if (v === 0 || v === 2) { let x = cx + 5, y = B - ht + (v ? 8 : 6); for (let k = 0; k < 16; k++) { Q.set(x | 0, y | 0, R[0]); Q.set((x | 0) + 1, y | 0, pick(R, 0.8)); x += (h2(k, v, 9) - 0.55) * 2.4; y += 1; } }
    if (v === 2) for (let j = -4; j < 5; j++) for (let i = -8; i < 9; i++) if (Math.abs(i / 8) ** 2.4 + Math.abs(j / 4.4) ** 2 < 1) Q.set(cx + 21 + i, B + 3 + j, pick(R, 0.62 - i / 40 - j / 12)); // 斷下來的一截
    for (let i = 0; i < 15; i++) { const x = cx - hw - 6 + h2(i, 1, v) * (hw * 2 + 14), h = 4 + h2(i, 2, v) * 8, d = (h2(i, 3, v) - 0.5) * 5; for (let t = 0; t < h; t++) Q.set(x + d * (t / h) ** 2, B + 6 - t, pick(GR, 0.15 + t / h * 0.8)); }
    return Q.edge().cv();
  };
  T.bush = function (seed, i, leaf) { const Q = new Px(60, 52), GREEN = leaf || T.R.GREEN; foliage(Q, [[42, 33, 14, 11, -0.14], [18, 33, 15, 11, 0], [30, 26, 17, 14, 0.06]], GREEN, seed, 0.22); if (i) for (let k = 0; k < 13; k++) { const x = 11 + h2(k, 1, seed) * 36, y = 16 + h2(k, 2, seed) * 22, c = i > 1 ? ['#ffb0b8', '#d85a7a'] : ['#fff2c0', '#e8b048']; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) Q.set(x + a, y + b, rgb(c[(a + b) >> 1])); } return Q.edge().cv(); };
  // 石頭：切面分明；cap 是頂上的積雪
  T.rock = function (seed, R, cap) { const w = 48, h = 36, Q = new Px(56, 44), F = Array.from({ length: 9 }, (_, i) => [h2(i, 1, seed) * w, h2(i, 2, seed) * h, h2(i, 3, seed) * 0.34]); R = R || STONE; for (let x = 0; x < w; x++) { let top = -1; for (let y = 0; y < h; y++) { const u = x / w * 2 - 1, v = y / h * 2 - 1, r = Math.abs(u) ** 2.4 + Math.abs(v) ** 2.2 + (vn(x / 9, y / 9, seed) - 0.5) * 0.36; if (r > 0.94) continue; if (top < 0) top = y; let bd = 1e9, bi = 0; F.forEach((f, i) => { const d = (x - f[0]) ** 2 + (y - f[1]) ** 2; if (d < bd) { bd = d; bi = i; } }); const f = F[bi], v0 = 0.52 - (f[0] / w - 0.5) * 0.62 - (f[1] / h - 0.45) * 0.72 + f[2] - 0.17 + (h2(x, y, seed) - 0.5) * 0.07; Q.set(x + 4, y + 4, cap && y - top < 7 + Math.sin(x * 0.4 + seed) * 3 ? pick(cap, 0.95 - x / w * 0.4 - (y - top) * 0.02) : pick(R, v0)); } } return Q.edge().cv(); };

  // 房子：一片片圓瓦、翹起的屋角、白牆木柱、透光的格子窗。Wd、nR、nH 是佔地（格），門開在哪幾格由地圖決定；sign 是招牌上的字
  T.EAVE = 12; // 屋簷往兩邊多出來幾個美術單位
  T.house = function (Wd, nR, nH, doors, sign, gilt) {
    const S = 48, W = Wd * S, ea = T.EAVE * 2, up = 44, H = (nR + nH) * S + up, Q = new Px(W + ea * 2, H), CX = Q.w / 2, X0 = ea, B = H - 5, WT = B - nH * S - 6, RB = WT + 14, RT = up - 12, lit = [], RF = gilt ? GILT : TILE, PO = gilt ? CRIM : WOOD;
    const box = (x, y, w, h, R, v, f) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) Q.set(x + i, y + j, pick(R, v - i / w * 0.18 + (i === 0 || j === 0 ? 0.16 : i === w - 1 || j === h - 1 ? -0.2 : 0) + (f ? f(i, j) : 0))); };
    for (let y = WT; y < B; y++) for (let x = X0; x < X0 + W; x++) { const d = y - WT; if (B - y < 16) { const r = y - B + 16 >> 3, xx = x + (r & 1) * 9, gx = xx % 18, gy = (y - B + 16) % 8; Q.set(x, y, pick(STONE, 0.5 + h2(Math.floor(xx / 18), r, 3) * 0.22 - (gx < 1 || gy === 7 ? 0.34 : gy === 0 ? -0.14 : 0) - (x - X0) / W * 0.12)); } else Q.set(x, y, pick(WALL, 0.92 - (d < 26 ? 0.6 - Math.max(0, d - 14) * 0.05 : 0) - (x - X0) / W * 0.16 + (vn(x / 13, y / 9, 6) - 0.5) * 0.24 - (B - y < 26 ? 0.14 : 0) + (h2(x, y, 2) - 0.5) * 0.05)); }
    const posts = [0, Wd]; doors.forEach(d => posts.push(d, d + 1)); if (!doors.length && Wd > 3) posts.push(Wd >> 1); for (const i of new Set(posts)) box(Math.round(X0 + cl(i * S - 4, 0, W - 9)), WT, 9, B - WT, PO, 0.62, (a, b) => (b < 24 ? -0.28 : 0) + (vn(a, b / 7, i) - 0.5) * 0.2); box(X0, WT + 18, W, 7, PO, 0.42);
    const win = (x, y, w, h) => { box(x - 3, y - 3, w + 6, h + 6, WOOD, 0.6); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) Q.set(x + i, y + j, i % 8 === 3 || j % 8 === 3 || (i % 16 === 7 && j % 16 < 8) ? pick(WOOD, 0.3) : mixc(rgb('#d89a50'), rgb('#ffe2a0'), cl(1 - Math.hypot(i / w - 0.5, j / h - 0.6) * 1.3, 0, 1))); box(x - 5, y + h + 3, w + 10, 4, WOOD, 0.75); lit.push([(x + w / 2) / 2, (y + h / 2) / 2, w / 2, h / 2]); };
    for (let i = 0; i < Wd; i++) { const x = X0 + i * S;
      if (doors.includes(i)) { const w = 36, h = B - WT - 28, x0 = x + 6; box(x0 - 4, B - h - 5, w + 8, h + 5, PO, 0.62); for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const half = a % (w / 2), gr = b < h * 0.56 && b > 5 && half > 3 && half < w / 2 - 3; Q.set(x0 + a, B - h + b, gr ? ((half % 6 === 2 || b % 7 === 1) ? pick(WOOD, 0.28) : rgb('#f0bc70')) : pick(CRIM, 0.44 - (half < 1 ? 0.3 : 0) + (half === 1 ? 0.12 : 0) + (vn(a, b / 6, 9) - 0.5) * 0.14)); } for (const d of [-4, 3]) for (let a = 0; a < 3; a++) Q.set(x0 + w / 2 + d, B - h * 0.36 + a, GOLD[4]); lit.push([(x0 + w / 2) / 2, (B - h * 0.7) / 2, w / 2, h / 4]); }
      else if ((i % 2 === 1 || Wd < 4) && !doors.includes(i - 1) || i === 0 && Wd > 4 && !doors.includes(1)) win(x + 9, WT + 36, 30, Math.min(30, nH * S - 60)); }
    const hw = t => lerp(W * 0.5 - 8, W * 0.5 + ea, Math.pow(t, 0.86)), N = Math.round(W / 11), lift = u => Math.pow(Math.abs(u), 5) * 13; // 屋頂
    for (let x = 0; x < Q.w; x++) { const uB = (x + 0.5 - CX) / (W * 0.5 + ea); if (Math.abs(uB) > 1) continue; const y1 = RB - lift(uB); for (let y = RT - 2; y <= y1 + 5; y++) { const t = cl((y - RT) / (y1 - RT), 0, 1), u = (x + 0.5 - CX) / hw(t); if (Math.abs(u) > 1) continue; const c = (u * 0.5 + 0.5) * N, f = c - Math.floor(c), row = Math.floor(y - y1 + 900) % 9; if (y > y1) { if ((f > 0.2 && f < 0.8) || y < y1 + 2) Q.set(x, y, pick(RF, y > y1 + 3 ? 0.2 : 0.72 - f * 0.5)); continue; } const v = 0.60 - (f - 0.38) * 0.62 - (f > 0.86 ? 0.3 : 0) - (row === 8 ? 0.2 : row === 0 ? -0.08 : 0) - u * 0.15 + (0.5 - t) * -0.1 + (h2(Math.floor(c), Math.floor((y - y1 + 900) / 9), 4) - 0.5) * 0.16; Q.set(x, y, !gilt && vn(x / 16, y / 12, 21) > 0.78 && f < 0.75 ? pick(GREEN, v * 0.85) : pick(RF, v)); } }
    for (let x = CX - hw(0) - 9; x < CX + hw(0) + 9; x++) { const u = (x - CX) / (hw(0) + 9), y = RT - 7 - Math.pow(Math.abs(u), 6) * 11; for (let j = 0; j < 11; j++) Q.set(x, y + j, pick(RF, j < 2 ? 0.95 : j < 4 ? 0.66 : j === 5 ? 0.2 : 0.48 - j * 0.02)); } for (const s of [-1, 1]) for (let k = 0; k < 11; k++) { const x = CX + s * (hw(0) + 5 + k * 0.4), y = RT - 17 - k; for (let j = 0; j < 7 - k * 0.5; j++) for (let i = 0; i < 6 - k * 0.3; i++) Q.set(x + i - 3, y + j, pick(RF, 0.8 - i * 0.1)); }
    const sw = sign ? sign.length * 20 + 14 : 0, dx = doors.length ? X0 + doors[0] * S + 24 : CX, sX = cl(dx, X0 + sw / 2 + 4, X0 + W - sw / 2 - 4); if (sign) { box(sX - sw / 2, WT + 4, sw, 26, GOLD, 0.62); box(sX - sw / 2 + 3, WT + 7, sw - 6, 20, WOOD, 0.24); }
    const c = Q.edge().cv(); if (sign) { const g = c.getContext('2d'); g.font = '900 16px "DFKai-SB","Noto Serif TC",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffdc7a'; g.fillText(sign, sX, WT + 18); }
    c.lit = lit; return c;
  };
})();
