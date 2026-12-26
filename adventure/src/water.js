'use strict';
// 會動的水：水面、急流、牆上流下來的水、踩水的水痕。只管畫，水流的方向和力道照 game.js 的 flowAt。座標都用美術單位，貼圖是 R 倍密度
(function () {
  const { R, hash2: h2 } = G, AT = 24, TAU = Math.PI * 2, C = G.paint.ramp(['#0e2848', '#143e62', '#1c587c', '#2c7892', '#66aaac', '#d0f0dc'], 6);
  const tex = (w, h, fn) => { const c = G.mk(w, h), g = c.getContext('2d'), I = g.createImageData(w, h), D = I.data; fn((x, y, r, gg, b, a) => { x = ((x % w) + w) % w; y = ((y % h) + h) % h; const i = (Math.floor(y) * w + Math.floor(x)) * 4; if (a < D[i + 3] && a < 255) return; D[i] = r; D[i + 1] = gg; D[i + 2] = b; D[i + 3] = a; }); g.putImageData(I, 0, 0); return c; };
  const lazy = fn => { let v; return () => v || (v = fn()); };
  // 底色：大片柔和的深淺，不動
  const BASE = lazy(() => tex(192, 192, put => { for (let y = 0; y < 192; y++) for (let x = 0; x < 192; x++) { const s = Math.sin(TAU * (x + 2 * y) / 192) * 0.5 + Math.sin(TAU * (2 * x - y) / 192) * 0.35 + Math.sin(TAU * (3 * x + 3 * y) / 192) * 0.15, c = G.paint.pick(C, 0.4 + s * 0.07); put(x, y, c[0], c[1], c[2], 255); } }));
  // 水面的光網：一格格不規則的亮線，兩張往不同方向慢慢移，交疊起來就像水在晃
  const NET = lazy(() => { const Q = G.cellTex(6, 34, 1.7, 501); return tex(Q.W, Q.H, put => { for (let y = 0; y < Q.H; y++) for (let x = 0; x < Q.W; x++) if (Q.id[((y + Math.round(4 * Math.sin(TAU * x / Q.W * 4) + 2 * Math.sin(TAU * x / Q.W * 9)) + Q.H) % Q.H) * Q.W + (x + Math.round(4 * Math.sin(TAU * y / Q.H * 5) + 2 * Math.sin(TAU * y / Q.H * 8)) + Q.W) % Q.W] < 0) { const k = 0.5 + 0.5 * Math.sin(TAU * (x / Q.W * 2 + y / Q.H)) * Math.cos(TAU * (y / Q.H * 2 - x / Q.W)); put(x, y, 150, 222, 226, Math.round(60 + 195 * k)); } }); });
  // 順著水流的長條水紋：n 條、最長 L 像素；tall：直的
  const streaks = (n, L, seed, tall, al) => lazy(() => tex(256, 256, put => { for (let i = 0; i < n; i++) { const len = L * (0.3 + 0.7 * h2(i, 1, seed)), x0 = h2(i, 2, seed) * 256, y0 = h2(i, 3, seed) * 256, w = h2(i, 4, seed) < 0.35 ? 2 : 1, wob = h2(i, 5, seed) * 9; for (let k = 0; k < len; k++) { const e = Math.sin(Math.PI * (k + 0.5) / len), v = Math.round(Math.sin(k / 26 + wob) * 1.5), a = Math.round(al * e); for (let j = 0; j < w; j++) tall ? put(x0 + v + j, y0 + k, 226, 246, 250, a) : put(x0 + k, y0 + v + j, 226, 246, 250, a); tall ? put(x0 + v + w, y0 + k, 16, 56, 86, a >> 2) : put(x0 + k, y0 + v + w, 16, 56, 86, a >> 2); } } }));
  const FLOW = [streaks(34, 90, 511, false, 150), streaks(34, 90, 512, true, 150)], RAPID = [streaks(110, 70, 513, false, 230), streaks(110, 70, 514, true, 230)], GLINT = streaks(16, 26, 515, false, 210);
  const snap = v => Math.round(v * R) / R;
  // 把一張可以無縫重複的貼圖鋪滿幾個長方形 [x, y, 寬, 高]（用 drawImage 一塊塊貼；用 createPattern 填色第一次畫會頓很久）
  function layer(ctx, im, ox, oy, al, L) {
    const W = im.width, H = im.height; ox = Math.round(ox * R); oy = Math.round(oy * R); ctx.globalAlpha = al;
    for (const q of L) { const X0 = Math.round(q[0] * R), Y0 = Math.round(q[1] * R), X1 = Math.round((q[0] + q[2]) * R), Y1 = Math.round((q[1] + q[3]) * R);
      for (let y = Y0; y < Y1;) { const sy = (((y - oy) % H) + H) % H, h = Math.min(H - sy, Y1 - y); for (let x = X0; x < X1;) { const sx = (((x - ox) % W) + W) % W, w = Math.min(W - sx, X1 - x); ctx.drawImage(im, sx, sy, w, h, x / R, y / R, w / R, h / R); x += w; } y += h; } }
  }
  const done = ctx => { ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };

  // 深淺：靠岸透出一點河底的青綠，越往中間越深（每張地圖算一次，一格 4 點，放大時自動變柔）
  function shoreMap(grid, mw, mh, wet) {
    const D = new Uint8Array(mw * mh).fill(9), Q = []; for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (!wet(grid[y][x])) { D[y * mw + x] = 0; Q.push(x, y); }
    for (let i = 0; i < Q.length; i += 2) { const x = Q[i], y = Q[i + 1], d = D[y * mw + x] + 1; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = x + a, v = y + b; if (u >= 0 && v >= 0 && u < mw && v < mh && D[v * mw + u] > d) { D[v * mw + u] = d; Q.push(u, v); } } }
    const S = 4, c = G.mk(mw * S, mh * S), g = c.getContext('2d'), I = g.createImageData(mw * S, mh * S), at = (x, y) => Math.min(3, D[Math.max(0, Math.min(mh - 1, y)) * mw + Math.max(0, Math.min(mw - 1, x))]);
    for (let y = 0; y < mh * S; y++) for (let x = 0; x < mw * S; x++) { const X = (x - 1.5) / S, Y = (y - 1.5) / S, a = Math.floor(X), b = Math.floor(Y), u = X - a, v = Y - b, k = (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v, i = (y * mw * S + x) * 4, sh = Math.max(0, 1.25 - k), dp = Math.max(0, k - 1.2); if (sh > 0) { I.data[i] = 96; I.data[i + 1] = 190; I.data[i + 2] = 176; I.data[i + 3] = Math.min(110, sh * 120); } else { I.data[i] = 6; I.data[i + 1] = 20; I.data[i + 2] = 54; I.data[i + 3] = Math.min(110, dp * 66); } }
    g.putImageData(I, 0, 0); return c;
  }

  // 水面：v = { x0, y0, x1, y1 看得到的格子, camX, camY, t }；isW(c) 這格要不要畫水；flow：整條河往哪流（沒有就是靜水）；shore：深淺圖
  function surface(ctx, at, v, isW, flow, shore) {
    const L = []; let up = []; // 同一排連在一起的水併成一條，上下一樣寬的再併成一塊
    for (let ty = v.y0; ty <= v.y1; ty++) { const row = []; for (let tx = v.x0; tx <= v.x1; tx++) { if (!isW(at(tx, ty))) continue; let e = tx; while (e < v.x1 && isW(at(e + 1, ty))) e++; const x = tx * AT - v.camX, w = (e - tx + 1) * AT, u = up.find(q => q[0] === x && q[2] === w); if (u) { u[3] += AT; row.push(u); } else { const q = [x, ty * AT - v.camY, w, AT]; L.push(q); row.push(q); } tx = e; } up = row; }
    if (!L.length) return;
    const t = v.t, X = -v.camX, Y = -v.camY, fx = flow ? flow[0] : 0, fy = flow ? flow[1] : 0;
    layer(ctx, BASE(), X, Y, 1, L);
    if (shore) { const sm = ctx.imageSmoothingEnabled, k = 4 / AT; ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 1; for (const q of L) ctx.drawImage(shore, (q[0] - X) * k, (q[1] - Y) * k, q[2] * k, q[3] * k, q[0], q[1], q[2], q[3]); ctx.imageSmoothingEnabled = sm; }
    layer(ctx, NET(), X + t * (2.2 + fx * 12) + Math.sin(t * 0.7) * 2, Y + t * (1.1 + fy * 12), 0.2, L);
    layer(ctx, NET(), X + 40 - t * (1.8 - fx * 15), Y + 23 + t * (0.7 + fy * 15) + Math.sin(t * 0.9) * 1.5, 0.14, L);
    if (flow) { layer(ctx, FLOW[fx ? 0 : 1](), X + t * fx * 30, Y + t * fy * 30, 0.62, L); layer(ctx, FLOW[fx ? 0 : 1](), X + 61 + t * fx * 19, Y + 47 + t * fy * 19, 0.32, L); }
    else layer(ctx, GLINT(), X + Math.sin(t * 0.55) * 5, Y + Math.sin(t * 0.4) * 1.5, 0.35 + Math.sin(t * 1.3) * 0.14, L);
    done(ctx);
  }

  // 急流：比深水淺，邊緣一圈圈淡掉；白色水紋順著每一格自己的方向流。特別急的（逆著走不過去）又快又白，流到盡頭翻起白沫
  function rapids(ctx, at, v, flowAt) {
    const B = {}; for (let ty = v.y0 - 1; ty <= v.y1 + 1; ty++) for (let tx = v.x0 - 1; tx <= v.x1 + 1; tx++) if (at(tx, ty) === 'r') { const f = flowAt ? flowAt(tx, ty) : [1, 0, 32], k = Math.sign(f[0]) + ',' + Math.sign(f[1]) + ',' + (f[2] > 80 ? 1 : 0); (B[k] || (B[k] = [])).push([tx, ty]); }
    for (const k in B) {
      const [dx, dy, st] = k.split(',').map(Number), L = B[k], X = -v.camX, Y = -v.camY, sp = st ? 118 : 46, deep = (x, y) => at(x, y) === '~';
      const cells = m => { const O = []; let q = null, lx = 0, ly = 0, lk = 0; for (const [tx, ty] of L) { const l = deep(tx - 1, ty) ? m : 0, r = deep(tx + 1, ty) ? m : 0, u = deep(tx, ty - 1) ? m : 0, d = deep(tx, ty + 1) ? m : 0; if (q && ty === ly && tx === lx + 1 && lk === u * 9 + d && !l) q[2] += AT - r; else O.push(q = [tx * AT - v.camX + l, ty * AT - v.camY + u, AT - l - r, AT - u - d]); lx = tx; ly = ty; lk = u * 9 + d; } return O; };
      ctx.globalAlpha = 1; ctx.fillStyle = st ? 'rgba(176,222,230,0.19)' : 'rgba(150,204,196,0.15)'; for (const m of [0, 2.5, 5]) for (const q of cells(m)) ctx.fillRect(snap(q[0]), snap(q[1]), snap(q[0] + q[2]) - snap(q[0]), snap(q[1] + q[3]) - snap(q[1]));
      const S = cells(1.5), i = dx ? 0 : 1; layer(ctx, RAPID[i](), X + v.t * dx * sp, Y + v.t * dy * sp, st ? 1 : 0.7, S); layer(ctx, RAPID[i](), X + 53 + v.t * dx * sp * 0.68, Y + 37 + v.t * dy * sp * 0.68, st ? 0.75 : 0.4, S); done(ctx);
      if (st) for (const [tx, ty] of L) { const f = at(tx + dx, ty + dy); if (f === 'r' && flowAt) { const q = flowAt(tx + dx, ty + dy); if (q[2] > 80 && Math.sign(q[0]) === dx && Math.sign(q[1]) === dy) continue; } boil(ctx, (tx + 0.5 + dx * 0.2) * AT - v.camX, (ty + 0.5 + dy * 0.2) * AT - v.camY, dx ? 4 : 11, dx ? 11 : 4, v.t, tx * 7 + ty); }
    }
  }
  // 翻滾的白沫：一顆顆冒出來、變大、散掉
  function boil(ctx, x, y, rx, ry, t, seed) {
    for (let i = 0; i < 12; i++) { const p = t * (1.3 + h2(i, 1, 521) * 0.8) + h2(i, seed, 522), n = Math.floor(p), k = p - n, a = h2(i, n + seed, 523) * TAU, d = Math.sqrt(h2(i, n + seed, 524)), r = 1.2 + 3.2 * Math.sin(Math.PI * Math.min(1, k * 1.2 + 0.15)); ctx.globalAlpha = 0.85 * (1 - k); dot(ctx, x + Math.cos(a) * d * rx, y + Math.sin(a) * d * ry - k * 1.5, r, i % 3 ? '#e8f8fa' : '#b4e2e6'); }
    ctx.globalAlpha = 1;
  }
  // 圓點先畫成小圖再貼（一排排現填太慢）：半徑每 0.5 一種
  const DOTS = {}, disc = (g, x, y, r) => { for (let j = Math.floor((y - r) * R); j <= (y + r) * R; j++) { const d = ((j + 0.5) / R - y) / 0.8, w = Math.sqrt(Math.max(0, r * r - d * d)); if (w > 0) { const a = Math.round((x - w) * R); g.fillRect(a, j, Math.round((x + w) * R) - a, 1); } } };
  const dot = (ctx, x, y, r, col) => { const n = Math.max(1, Math.round(r * 2)), k = col + n, S = n * R + 4; let im = DOTS[k]; if (!im) { im = DOTS[k] = G.mk(S, S); const g = im.getContext('2d'); g.fillStyle = col; disc(g, S / 2 / R, S / 2 / R, n / 2); } ctx.drawImage(im, snap(x) - S / 2 / R, snap(y) - S / 2 / R, S / R, S / R); };
  const HOLE = lazy(() => { const c = G.mk(24 * R, 24 * R), g = c.getContext('2d'); for (const [col, r, o] of [['#0a2430', 10.5, 0], ['#5ea698', 9.5, 0], ['#30787c', 8.7, 0.7], ['#04121e', 7.5, 0]]) { g.fillStyle = col; disc(g, 12 + o, 12 + o, r); } return c; }); // 牆上的石頭圓孔
  // 一圈水痕：扁的橢圓，也是先畫成小圖（半徑每 0.5 一種）
  const RINGS = {}, ring = (ctx, x, y, r, a) => { const n = Math.max(2, Math.round(r * 2)), W = n * R + 4, H = Math.ceil(n * R * 0.45) + 4; let im = RINGS[n]; if (!im) { im = RINGS[n] = G.mk(W, H); const g = im.getContext('2d'), rx = n * R / 2, ry = rx * 0.45; g.fillStyle = '#d8f4f4'; for (let k = 0, m = Math.ceil(rx * 8); k < m; k++) { const t = k / m * TAU; g.fillRect(Math.floor(W / 2 + Math.cos(t) * rx), Math.floor(H / 2 + Math.sin(t) * ry), 1, 1); } } ctx.globalAlpha = a; ctx.drawImage(im, snap(x) - W / 2 / R, snap(y) - H / 2 / R, W / R, H / R); ctx.globalAlpha = 1; };

  // 牆上的出水口：北牆正下方是深水的地方，隔幾格一道，從石頭圓孔流進水裡（只是裝飾；一格寬，和兩格寬的通道分得開）
  function fallSpots(grid, mw, mh) {
    const L = []; for (let y = 2; y < mh; y++) for (let x = 1; x < mw - 1; x++) { const ok = q => grid[y][q] === '~' && grid[y - 1][q] === 'w' && grid[y - 2][q] === 'w' && grid[y + 1] && grid[y + 1][q] !== 'w'; if (!ok(x)) continue; let e = x; while (e < mw - 1 && ok(e + 1)) e++; const n = e - x + 1; if (n >= 12) L.push([x + Math.round(n * 0.22), y], [x + Math.round(n * 0.76), y]); else if (n >= 4) L.push([x + (n >> 1), y]); x = e; } return L;
  }
  const FALL = lazy(() => tex(32, 128, put => { for (let y = 0; y < 128; y++) for (let x = 0; x < 32; x++) { const c = h2(x >> 1, 1, 531), dash = h2(x >> 1, Math.floor((y + c * 128) / 16) % 8, 532), e = Math.min(x, 31 - x); let v = 0.46 + (c - 0.5) * 0.22 + (dash > 0.72 ? 0.3 : dash < 0.2 ? -0.12 : 0) + (e < 2 ? 0.34 : 0); const q = G.paint.pick(C, Math.min(0.98, v)); put(x, y, q[0], q[1], q[2], 240); } }));
  function falls(ctx, L, v) {
    for (const [tx, ty] of L) {
      const x = tx * AT - v.camX + 12, y = ty * AT - v.camY; if (x < -30 || x > G.VW + 30 || y < -30 || y > G.VH + 60) continue; const top = y - 27;
      ctx.drawImage(HOLE(), x - 12, top - 12, 24, 24); // 石頭圓孔
      const S = [[x - 6, top + 1, 12, 27]]; layer(ctx, FALL(), x - 8, y + v.t * 66, 1, S); layer(ctx, FALL(), x - 5, y + v.t * 92, 0.35, S); done(ctx);
      ctx.fillStyle = 'rgba(232,250,250,0.85)'; ctx.fillRect(x - 6, top + 1, 12, 1); ctx.fillStyle = 'rgba(4,18,30,0.45)'; ctx.fillRect(x - 6, top + 2, 12, 2);
      for (let i = 0; i < 2; i++) { const k = (v.t * 0.55 + i * 0.5 + h2(tx, ty, 533)) % 1; ring(ctx, x, y + 5, 8 + k * 16, 0.5 * (1 - k)); }
      boil(ctx, x, y + 2, 8, 3.4, v.t, tx * 5 + ty); boil(ctx, x, y + 1, 6, 2.4, v.t + 0.37, tx * 5 + ty + 91);
      ctx.fillStyle = '#d8f2f4'; for (let i = 0; i < 6; i++) { const k = (v.t * 1.5 + h2(i, tx, 534)) % 1, d = (h2(i, tx, 535) - 0.5) * 22; ctx.globalAlpha = 0.8 * (1 - k); ctx.fillRect(snap(x + d * (0.4 + k * 0.6)), snap(y - Math.sin(k * Math.PI) * (4 + h2(i, 3, 536) * 5)), 1, 1); } ctx.globalAlpha = 1; // 濺起來的水珠
    }
  }

  // 踩水：主角走在淺水裡，腳邊一圈圈往外擴，留在身後慢慢散掉
  const WK = { L: [], t: 0, map: '', x: 0, y: 0, next: 0 };
  function wake(ctx, st, at, v) {
    const p = st.p, K = G.K, t = st.t; if (WK.map !== st.map || t < WK.t) { WK.L = []; WK.map = st.map; WK.next = 0; } WK.t = t;
    if (p) { const X = p.x * K, Y = p.y * K, c = at(Math.floor(X / AT), Math.floor((Y - 5) / AT)), mv = Math.hypot(X - WK.x, Y - WK.y) > 0.2; if ((c === 'r' || c === 't') && !p.leap && !(p.dropY > 0) && t >= WK.next) { WK.L.push([X, Y - 1, t, mv ? 1 : 0]); WK.next = t + (mv ? 0.16 : 0.7); } WK.x = X; WK.y = Y; }
    WK.L = WK.L.filter(w => t - w[2] < 0.9);
    for (const [x, y, t0, m] of WK.L) { const k = (t - t0) / 0.9; ring(ctx, x - v.camX, y - v.camY, 5 + k * (m ? 13 : 10), 0.75 * (1 - k)); }
  }
  G.water = { surface, rapids, falls, fallSpots, wake, shoreMap, ring };
})();
