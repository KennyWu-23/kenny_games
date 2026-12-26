'use strict';
// 高低落差（只管長相，碰撞照格子的 # 算）。地圖資料裡寫 heights：
//   abyss 這幾塊 # 畫成往下掉的懸崖、底下是雲霧裡的山峰 [x, y, 寬, 高]；tiers 這幾排單格的 # 畫成高低兩階的台地 [x, y, 格數]
//   steps 路上的石階 [x, y, 寬, 幾階, 每階隔幾像素]；pines 崖頂上的松樹 [x, y]（格子座標，樹腳的位置）
(function () {
  const { hash2: h2, vnoise: vn, R } = G, T = 48, cl = (v, a, b) => v < a ? a : v > b ? b : v, FOG = [74, 90, 132];
  const mix = (c, f, k) => [c[0] + (f[0] - c[0]) * k, c[1] + (f[1] - c[1]) * k, c[2] + (f[2] - c[2]) * k];
  // 一顆大石頭：上面、左面、右面三個面，底下壓暗；邊緣不規則
  function boulder(a, cx, cy, rx, ry, s, RK, moss) {
    const tilt = (h2(s, 1, 601) - 0.5) * 0.5, ridge = -0.12 + h2(s, 2, 601) * 0.3, D = a.d;
    for (let y = Math.floor(cy - ry - 3); y <= cy + ry + 3; y++) for (let x = Math.floor(cx - rx - 3); x <= cx + rx + 3; x++) {
      if (x < 0 || y < 0 || x >= a.w || y >= a.h) continue; const u = (x - cx) / rx, v = (y - cy) / ry, an = Math.atan2(v, u), w = 0.9 + (vn(an * 1.6 + 9, s, 602) - 0.5) * 0.36, d = Math.pow(Math.abs(u), 2.4) + Math.pow(Math.abs(v), 2.4); if (d > w) continue;
      const top = v < -0.18 + tilt * u - Math.abs(u - ridge) * 0.22, side = u < ridge + v * 0.16; let k = (top ? 0.74 : side ? 0.5 : 0.27) + (vn(x / 6, y / 5, 603 + s % 7) - 0.5) * 0.2 - (top ? 0 : Math.max(0, v) * 0.16) + (h2(x, y, 3) - 0.5) * 0.05;
      const e = Math.pow(Math.abs(u) + 1.4 / rx, 2.4) + Math.pow(Math.abs(v) + 1.4 / ry, 2.4) > w; if (e) k = v < -0.2 && u < 0.5 ? 0.8 : 0.03; const RP = moss && top && !e && vn(x / 7, y / 6, 610) > 0.55 ? moss : RK, c = G.pick(RP, k, x, y), i = (y * a.w + x) * 4; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255;
    }
  }
  function stamp(a, im, X, Y) { const w = im.width, h = im.height, d = im.getContext('2d').getImageData(0, 0, w, h).data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3] > 120) a.px(X + x, Y + y, [d[i], d[i + 1], d[i + 2]]); } }
  const inR = (L, x, y) => (L || []).some(q => x >= q[0] && y >= q[1] && x < q[0] + q[2] && y < q[1] + (q[3] || 1));
  const tierR = d => (d.tiers || []).map(q => [q[0], q[1], q[2], 1]);
  // 給 G.cliffs 用的格子：懸崖和台地那幾格另外畫，不當成一般的崖
  const mask = (grid, d) => { const t = tierR(d); return grid.map((r, y) => r.map((c, x) => c === '#' && (inR(d.abyss, x, y) || inR(t, x, y)) ? ' ' : c)); };

  function paint(a, grid, mw, mh, th, d) {
    const W = a.w, H = a.h, D = a.d, RK = th.rock, GR = th.pal.grass, set = (x, y, c, al) => { const i = (y * W + x) * 4; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = al === undefined ? 255 : al; }, mul = (x, y, k) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; D[i] *= k; D[i + 1] *= k * 0.99; D[i + 2] = D[i + 2] * k + 4 * (1 - k); };
    const clump = [], add = (x, y, rx, ry, s) => clump.push([x, y, rx, ry, s]), tuft = (x, y, s) => { const n = 4 + s % 3; for (let b = 0; b < n; b++) { const o = b - (n - 1) / 2, L = 7 + h2(b, s, 621) * 8; for (let t = 0; t <= L; t++) { const k = t / L; a.px(x + o * 1.6 + o * k * k * 2.6, y - t, GR[cl(1 + k * (GR.length - 3) | 0, 0, GR.length - 1)]); } } };
    // ── 路上的石階：一道亮的石板邊、底下一段暗的立面
    for (const [sx, sy, sw, n, gap] of d.steps || []) for (let q = 0; q < n; q++) for (let x = sx * T + 5; x < (sx + sw) * T - 5; x++) {
      const y0 = Math.round(sy * T + 20 + q * gap + (vn(x / 34, sy * 3 + q, 631) - 0.5) * 7), b = Math.floor(x / 37 + h2(q, sy, 632) * 3), u = (x / 37 + h2(q, sy, 632) * 3 - b) * 37, tone = (h2(b, q + sy * 5, 633) - 0.5) * 0.16, end = Math.min(x - sx * T - 5, (sx + sw) * T - 5 - x), jag = end < 14 && h2(x >> 2, q, 634) > end / 14; if (jag) continue;
      for (let j = -9; j < 16; j++) { const y = y0 + j; if (y < 0 || y >= H) continue; if (j < 0) { if (u < 1.5) set(x, y, RK[1]); else set(x, y, G.pick(RK, 0.62 + tone + (j < -7 ? -0.12 : 0) + (j > -3 ? 0.2 : 0) + (vn(x / 5, y / 4, 635) - 0.5) * 0.16, x, y)); } else if (j < 9) set(x, y, u < 1.5 ? RK[0] : G.pick(RK, 0.26 + tone * 0.6 - j * 0.014 + (vn(x / 4, y / 6, 636) - 0.5) * 0.12, x, y)); else mul(x, y, 0.55 + (j - 9) * 0.06); }
    }
    // ── 高低兩階的台地：上面的草地一直到崖邊，崖面往下一格多，兩頭慢慢降下去、堆著石頭
    for (const [tx, ty, n] of d.tiers || []) {
      const X0 = tx * T, X1 = (tx + n) * T, open = x => inR(d.abyss, x, ty) || !grid[ty][x] || grid[ty][x] === '#' ? 0 : 1, oL = open(tx - 1), oR = open(tx + n);
      for (let x = X0; x < X1; x++) {
        const eL = oL ? x - X0 : 999, eR = oR ? X1 - 1 - x : 999, t = cl((Math.min(eL, eR) + 6) / 62, 0, 1), k0 = t * t * (3 - 2 * t), foot = ty * T + 50 + Math.round((vn(x / 13, ty, 641) - 0.5) * 14), lip = Math.round(foot - (foot - ty * T + 6 - (vn(x / 21, ty, 642) - 0.5) * 16) * k0), hgt = foot - lip; if (hgt < 5) continue;
        const bt = (vn(x / 15, ty, 643) - vn((x + 5) / 15, ty, 643)) * 1.3, over = 3 + vn(x / 4, ty, 644) * 6 | 0;
        for (let y = lip; y <= foot; y++) { const u = y - lip, k = u / hgt; if (u < over) { set(x, y, G.pick(GR, u < 2 ? 0.86 : 0.6 - u * 0.05, x, y)); continue; } let v = th.face(x, y, k, u, h2(x, y, 3)) + bt + 0.08; if (u < over + 3) v -= 0.26; const led = (u + vn(x / 26, ty, 645) * 26) % 30; if (led < 2) v += 0.2; else if (led > 27) v -= 0.18; if (foot - y < 4) v -= 0.16; if (y === foot) v = 0; set(x, y, G.pick(RK, v, x, y)); }
        for (let y = lip - 7; y < lip; y++) mul(x, y, 1.05 + (y - lip + 7) * 0.02); // 崖邊受光
        for (let j = 1; j < 40; j++) { const m = 0.5 + j / 40 * 0.5; mul(x + (j * 0.5 | 0), foot + j, m); } // 影子
        if (h2(x, ty, 646) < 0.05) add(x, foot + 1, 4 + h2(x, 1, 647) * 6, 3 + h2(x, 2, 647) * 4, x); // 崖腳的碎石
      }
      if (oL) { add(X0 + 16, ty * T + 34, 17, 14, tx * 7 + 1); add(X0 + 38, ty * T + 46, 10, 8, tx * 7 + 2); add(X0 + 40, ty * T + 20, 13, 11, tx * 7 + 5); } if (oR) { add(X1 - 15, ty * T + 32, 18, 15, tx * 7 + 3); add(X1 - 40, ty * T + 45, 11, 9, tx * 7 + 4); add(X1 - 42, ty * T + 18, 13, 11, tx * 7 + 6); }
    }
    // ── 往下掉的懸崖
    if (d.abyss) {
      const V = new Uint8Array(W * H), ab = (x, y) => inR(d.abyss, cl(x, 0, mw - 1), cl(y, 0, mh - 1)) ? 1 : 0;
      for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
        if (!ab(tx, ty)) continue; const O = []; let full = 1; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const o = ab(tx + i, ty + j); O.push(o); full &= o; }
        for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const x = tx * T + i, y = ty * T + j; let s = 1; if (!full) { const fx = (i + 0.5) / T + 0.5, fy = (j + 0.5) / T + 0.5, u = fx | 0, v = fy | 0, p = fx - u, q = fy - v, k = v * 3 + u, f = (O[k] * (1 - p) + O[k + 1] * p) * (1 - q) + (O[k + 3] * (1 - p) + O[k + 4] * p) * q; s = f > 0.52 + (vn(x / 30, y / 30, 651) * 0.7 + vn(x / 9, y / 9, 652) * 0.3) * 0.4 ? 1 : 0; } V[y * W + x] = s; }
      }
      const F = new Int16Array(W * H); // 每一點離上面的崖邊多遠（0：不在崖面上）
      for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { if (!V[y * W + x]) continue; let e = y; while (e + 1 < H && V[(e + 1) * W + x]) e++; if (y > 0) for (let q = y; q <= e && q - y < 320; q++) F[q * W + x] = q - y + 1; y = e; }
      for (let y = 0; y < H; y++) {
        const dl = new Int16Array(W), dr = new Int16Array(W); for (let x = 0; x < W; x++) dl[x] = !V[y * W + x] ? 0 : x ? Math.min(999, dl[x - 1] + 1) : 999; for (let x = W - 1; x >= 0; x--) dr[x] = !V[y * W + x] ? 0 : x < W - 1 ? Math.min(999, dr[x + 1] + 1) : 999;
        for (let x = 0; x < W; x++) {
          if (!V[y * W + x]) continue; const u = F[y * W + x], fh = 190 + vn(x / 46, 3, 653) * 110, sw = 15 + vn(y / 17, x < W / 2 ? 1 : 5, 654) * 15, l = dl[x], r = dr[x], sd = Math.min(l, r); let v = null, fade = 0;
          if (u && u < fh) { // 面向我們的崖面：一道道直的石稜、一層層的岩階，越往下越沒入霧裡
            const k = u / fh, bt = (vn(x / 24, 1, 655) - vn((x + 7) / 24, 1, 655)) * 1.5 + (vn(x / 9, 2, 656) - vn((x + 3) / 9, 2, 656)) * 0.6, led = (u + vn(x / 40, 4, 657) * 60) % 58; v = th.face(x, y, k * 0.6, u, h2(x, y, 3)) + bt + 0.06; if (led < 4) v += 0.22; else if (led > 51) v -= 0.2; if (u < 8) v -= 0.2; fade = cl((k - 0.12) / 0.88, 0, 1);
            if (led < 9 && vn(x / 12, (u + vn(x / 40, 4, 657) * 60) / 58 | 0, 658) > 0.62) { const c = mix(G.pick(GR, 0.62 - led * 0.04, x, y), FOG, fade); set(x, y, c, 255 * (1 - cl((fade - 0.6) / 0.4, 0, 1))); continue; } // 岩階上的草
          }
          if (sd < sw && (v === null || sd < 7)) { const k = sd / sw, lit = r < l; v = (lit ? 0.6 : 0.3) - k * 0.24 + (vn(x / 5, y / 14, 659) - 0.5) * 0.34; fade = v === null ? 0 : Math.max(k * k * 0.9, u && u < fh ? fade : 0); if (sd < 2) v = 0.04; }
          if (v === null) { D[(y * W + x) * 4 + 3] = 0; continue; }
          const al = 1 - cl((fade - 0.6) / 0.4, 0, 1); set(x, y, mix(G.pick(RK, v, x, y), FOG, fade * 0.85), Math.round(al * 7) / 7 * 255);
          if (u === 1 || (u && u < 2 + vn(x / 4, 7, 660) * 6)) set(x, y, G.pick(GR, 0.62 - u * 0.05, x, y)); // 垂下來的草
        }
      }
      // 崖邊的一排亂石：大小不一，有的地方只長草
      for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
        if (!ab(tx, ty)) continue; const X = tx * T, Y = ty * T, s = tx * 31 + ty * 7, g = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh && !ab(x, y) && grid[y][x] !== '#';
        [[0, -1], [-1, 0], [1, 0]].forEach(([dx, dy], q) => { if (!g(tx + dx, ty + dy)) return; const put = (t, rx, k) => { const ry = rx * (0.7 + h2(s, k, 672) * 0.24); if (dy) add(X + t, Y + 6 + ry * 0.7, rx, ry, s * 3 + k); else add(dx < 0 ? X + 3 + rx * 0.75 : X + T - 3 - rx * 0.75, Y + t, rx, ry, s * 3 + k); }, dens = vn((dy ? tx : ty) * 0.62 + q * 9, (dy ? ty : tx) * 1.7, 673), e = k => h2(s + q, k, 671);
          if (dens > 0.6) { const r = 15 + e(1) * 12; put(16 + e(2) * 16, r, 1); put(6 + e(3) * 8, r * 0.5, 2); put(40 + e(4) * 8, r * (0.36 + e(5) * 0.3), 3); } // 一堆大石頭帶幾顆小的
          else if (dens > 0.47) { put(10 + e(1) * 28, 7 + e(2) * 7, 1); if (e(3) < 0.5) put(4 + e(4) * 40, 5 + e(5) * 3, 2); }
          for (let i = 0; i < 3; i++) if (e(10 + i) < 0.75 - dens * 0.6) tuft(dx ? (dx < 0 ? X + 5 + e(13 + i) * 5 : X + T - 5 - e(13 + i) * 5) : X + e(16 + i) * T, dy ? Y + 7 + e(13 + i) * 5 : Y + e(16 + i) * T, s + i); });
      }
    }
    // ── 崖腳的亂石堆（一般崖壁的正下方和牆角），石頭壓在崖壁那一格裡
    const G2 = d.abyss || d.tiers ? mask(grid, d) : grid; for (let ty = 0; ty < mh - 1; ty++) for (let tx = 0; tx < mw; tx++) if (G2[ty][tx] === '#' && '._'.includes(G2[ty + 1][tx])) { const e = h2(tx, ty, 681), corner = G2[ty + 1][tx - 1] === '#' || G2[ty + 1][tx + 1] === '#' || G2[ty][tx - 1] !== '#' || G2[ty][tx + 1] !== '#'; if (e > (corner ? 0.85 : 0.34)) continue; const X = tx * T + 10 + h2(tx, ty, 682) * 26, Y = ty * T + 40, r = 9 + h2(tx, ty, 683) * 8; add(X, Y, r, r * 0.8, tx * 5 + ty); add(X + r + 3, Y + 5, r * 0.5, r * 0.42, tx * 5 + ty + 1); if (e < 0.2) add(X - r, Y + 4, r * 0.6, r * 0.5, tx * 5 + ty + 2); }
    clump.sort((p, q) => p[1] + p[3] - q[1] - q[3]); for (const [x, y, rx, ry, s] of clump) { for (let j = 0; j < 7; j++) for (let i = -rx; i < rx + 3; i++) if (D[((y + ry * 0.55 + j | 0) * W + (x + i + 2 | 0)) * 4 + 3] === 255) mul(x + i + 2 | 0, y + ry * 0.55 + j | 0, 0.72 + j * 0.03); boulder(a, x, y, rx, ry, s, RK, s % 3 ? null : GR); if (s % 4 === 0 && rx > 9) tuft(x - rx * 0.8 | 0, y + ry | 0, s); }
    for (const [px, py] of d.pines || []) { const im = G.paint.pine(7 + (px * 3 + py * 5 | 0) % 4 * 5, th.tree, th.tree); for (let j = -8; j < 8; j++) for (let i = -22; i < 26; i++) if ((i / 24) ** 2 + (j / 8) ** 2 < 1) mul(px * T + i | 0, py * T + j | 0, 0.6); stamp(a, im, px * T - im.width / 2 | 0, py * T - im.height + 5 | 0); }
  }

  // ───────────── 懸崖底下：雲海裡一根根的山峰（遠近兩層，鏡頭移動時慢慢錯開）─────────────
  const BACK = {};
  function peaks(w, h, n, seed, size, haze, RK, GR) {
    const W = w * R | 0, H = h * R | 0, c = G.mk(W, H), g = c.getContext('2d'), I = g.createImageData(W, H), D = I.data, L = [];
    if (!haze[1]) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const m = vn(x / 90, y / 34, seed) * 0.6 + vn(x / 34, y / 15, seed + 1) * 0.4, k = 0.72 + Math.round((m - 0.5) * 8 + (h2(x >> 1, y >> 1, 3) - 0.5) * 0.7) * 0.06, i = (y * W + x) * 4; D[i] = FOG[0] * k; D[i + 1] = FOG[1] * k; D[i + 2] = FOG[2] * k; D[i + 3] = 255; }
    const cols = Math.ceil(Math.sqrt(n * W / H)), rows = Math.ceil(n / cols); for (let j = 0; j <= rows; j++) for (let i = 0; i < cols; i++) if (h2(i, j, seed + 2) < 0.8) L.push([(i + 0.5 + (h2(i, j, seed + 3) - 0.5) * 0.8 + (j & 1) * 0.5) * W / cols, (j + h2(i, j, seed + 4) * 0.7) * H / rows - 20, size * (0.55 + h2(i, j, seed + 5) * 0.9), size * (3 + h2(i, j, seed + 6) * 3), i * 13 + j * 7]);
    L.sort((p, q) => p[1] - q[1]);
    for (const [cx, ty, r, hh, s] of L) for (let y = Math.max(0, ty - r | 0); y < Math.min(H, ty + hh); y++) {
      const d = y - ty, k = cl(d / hh, 0, 1); for (let x = Math.max(0, cx - r * 1.8 | 0); x < Math.min(W, cx + r * 1.8); x++) {
        const edge = r * (0.8 + k * 0.55 + (vn(y / 13, s, seed + 7) - 0.5) * 0.34 + (x < cx ? 0 : (vn(y / 11, s + 40, seed + 8) - 0.5) * 0.3)), u = (x - cx) / edge; if (Math.abs(u) > 1) continue; const topY = -Math.sqrt(1 - u * u) * r * 0.42 + (vn(x / 7, s, seed + 9) - 0.5) * r * 0.4, rim = Math.sqrt(1 - u * u) * r * 0.3 + (vn(x / 6, s + 9, seed + 10) - 0.5) * r * 0.26; if (d < topY) continue;
        let col, v; if (d < rim) { v = 0.5 - u * 0.14 + (vn(x / 5, y / 4, seed + 11) - 0.5) * 0.4 + (d < topY + 2 ? 0.2 : 0); col = G.pick(GR, v, x, y); } else { v = 0.52 - u * 0.34 + (vn(x / 5 + vn(y / 20, s, seed + 14) * 1.6, y / 60 + s, seed + 12) - vn((x + 3) / 5 + vn(y / 20, s, seed + 14) * 1.6, y / 60 + s, seed + 12)) * 1.1 + (vn(x / 9, y / 16, seed + 13) - 0.5) * 0.3 - (d < rim + 4 ? 0.2 : 0); col = G.pick(RK, v, x, y); }
        const f = cl(haze[0] + k * 1.15 * (1 - haze[0]), 0, 1), al = 1 - cl((k - 0.55) / 0.45, 0, 1), i = (y * W + x) * 4, A = Math.round(al * 6) / 6; if (A <= 0) continue; const m = mix(col, FOG, f); if (D[i + 3] === 255) { D[i] += (m[0] - D[i]) * A; D[i + 1] += (m[1] - D[i + 1]) * A; D[i + 2] += (m[2] - D[i + 2]) * A; } else { D[i] = m[0]; D[i + 1] = m[1]; D[i + 2] = m[2]; D[i + 3] = Math.max(D[i + 3], A * 255); }
      }
    }
    g.putImageData(I, 0, 0); return c;
  }
  const MIST = []; function mist(n) { // 一片橫著飄的霧
    if (MIST[n]) return MIST[n]; const W = 480, H = 130, c = G.mk(W, H), g = c.getContext('2d'), I = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = Math.sin(Math.PI * x / W) * Math.sin(Math.PI * y / H), m = vn(x / 60, y / 17, 701 + n) * 0.65 + vn(x / 22, y / 8, 705 + n) * 0.35, a = cl((m * 0.9 + e * 0.75 - 0.92) * 2.2, 0, 1) * e, i = (y * W + x) * 4; I.data[i] = 128; I.data[i + 1] = 146; I.data[i + 2] = 190; I.data[i + 3] = Math.round(a * 8) / 8 * 210; } g.putImageData(I, 0, 0); return (MIST[n] = c);
  }
  function back(ctx, st, camX, camY, d, th) {
    const VW = G.VW, VH = G.VH, AT = G.AT, H = d.heights; if (!H.abyss.some(q => q[0] * AT < camX + VW && (q[0] + q[2]) * AT > camX && q[1] * AT < camY + VH && (q[1] + q[3]) * AT > camY)) return; // 看不到懸崖就不用畫
    const P = [0.22, 0.42], w = p => VW + (d.w * AT - VW) * p + 8, h = p => VH + (d.h * AT - VH) * p + 8, B = BACK[st.map] || (BACK[st.map] = [peaks(w(P[0]), h(P[0]), 70, 711, 20, [0.55, 0], th.rock, th.pal.grass), peaks(w(P[1]), h(P[1]), 34, 731, 34, [0.16, 1], th.rock, th.pal.grass)]), s = v => Math.round(v * R) / R;
    const fog = (n, a, sp, y0) => { for (let i = 0; i < n; i++) { const X = ((i * 211 + st.t * sp * (1 + i % 3 * 0.4) - camX * 0.5) % (VW + 300) + VW + 300) % (VW + 300) - 270, Y = ((i * 83 + y0 - camY * 0.5) % (VH + 80) + VH + 80) % (VH + 80) - 70; ctx.globalAlpha = a; ctx.drawImage(mist(i % 3), s(X), s(Y), 260, 70); } ctx.globalAlpha = 1; };
    ctx.drawImage(B[0], -s(camX * P[0]), -s(camY * P[0]), B[0].width / R, B[0].height / R); fog(6, 0.5, 5, 20);
    const z = st.t * 0.23, k = z % 1; if (k < 0.09) { const n = Math.floor(z); G.light.glow(ctx, h2(n, 1, 741) * VW, h2(n, 2, 741) * VH, 130, [170, 200, 255], (k < 0.03 || k > 0.05 ? 0.5 : 0.15) * (1 - k / 0.09)); ctx.globalAlpha = 1; } // 雲裡悶著的閃光
    ctx.drawImage(B[1], -s(camX * P[1]), -s(camY * P[1]), B[1].width / R, B[1].height / R); fog(5, 0.62, 9, 60);
  }

  // ───────────── 立石：石頭圍成一圈的地方，一根根高低不一、歪歪的石柱 ─────────────
  const ST = {}; function menhir(n, RK, GR) {
    if (ST[n]) return ST[n]; const W = 30 * R, H = 44 * R, a = new G.Art(W, H), cx = W / 2, w = (8.5 + h2(n, 1, 751) * 3) * R, hh = (23 + h2(n, 2, 751) * 16) * R, ln = (h2(n, 3, 751) - 0.5) * 9, sl = (h2(n, 4, 751) - 0.5) * 0.7, by = H - 3 * R;
    for (let y = by - hh - 8 | 0; y < by + 3; y++) for (let x = 0; x < W; x++) { const k = cl((by - y) / hh, 0, 1.3), u = (x - cx - ln * k) / (w * (1 - k * 0.24 + (vn(y / 9, n, 752) - 0.5) * 0.2)), top = hh * (1 - Math.abs(u) * 0.1 + u * sl * 0.3) + (vn(x / 5, n, 753) - 0.5) * 6; if (Math.abs(u) > 1 || by - y > top) continue; const e = top - (by - y), rg = 0.1 + (vn(y / 14, n, 754) - 0.5) * 0.3; let v = (u < rg ? 0.56 - (u + 1) * 0.06 : 0.27) + (vn(x / 6, y / 9, 755 + n) - 0.5) * 0.24 - (1 - k) * 0.1 + (h2(x, y, 3) - 0.5) * 0.05, RP = RK; if (e < 6) v = 0.84 - Math.max(0, u) * 0.2; if (Math.abs(u) > 1 - 1.6 / w * 2 && e > 2) v = u < 0 ? 0.7 : 0.03; if (k < 0.24 && vn(x / 5, y / 5, 757) > 0.35 + k) { RP = GR; v = 0.4 + vn(x / 3, y / 3, 758) * 0.3 - u * 0.12; } if (y > by && Math.abs(u) > 0.8) continue; a.px(x, y, G.pick(RP, v, x, y)); }
    return (ST[n] = G.hd(a.canvas(), R));
  }
  G.heights = { drop: (d, x, y) => !!(d.heights && inR(d.heights.abyss, x, y)), mask, paint, back, menhir };
})();
