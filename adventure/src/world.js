'use strict';
// 世界畫面：把 G.st（遊戲狀態）畫成 480x300 的精緻像素畫（一格 24 點，是遊戲邏輯座標的 1.5 倍）。
// 地面整張預先算好（雜訊色塊、自然的草地邊緣、岸邊、崖壁）；樹、房子、角色等依腳底位置前後排序後再畫。
(function () {
  const { Art, ramp, rgb, pick, hash2, vnoise } = G;
  const AT = G.AT, K = G.K, VW = G.VW, VH = G.VH;
  // buf 是 R 倍解析度的畫布，用 setTransform 放大 R 倍，所以下面所有座標照舊用 480×300 的美術單位
  const R = G.R, buf = G.mk(G.BW, G.BH), bctx = buf.getContext('2d'); let ctx = bctx; // ctx 平常畫在 buf 上；圖鑑的小圖會暫時換掉
  bctx.setTransform(R, 0, 0, R, 0, 0); bctx.imageSmoothingEnabled = false;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const AP = v => Math.round(v * K * R) / R; // 主角的位置用跟鏡頭一樣的精度（R 倍像素），才會固定在畫面上不抖

  // ───────────── 色盤 ─────────────
  const PAL = {
    // 主要的幾種地面：暗部偏冷、亮部偏暖
    grass: G.paint.ramp(['#183a38', '#2a5a3c', '#45743c', '#6a8e3e', '#94a846', '#ccc45e'], 6), grassTop: G.paint.ramp(['#1c423a', '#33663e', '#50803e', '#789a42', '#a2b24c', '#d6cc68'], 6),
    sand: G.paint.ramp(['#583a30', '#84603e', '#aa8050', '#c8a266', '#e4c688'], 5), plaza: G.paint.ramp(['#3c3440', '#78695e', '#9e8a6e', '#c2aa7e', '#e6d2a0'], 5), cave: G.paint.ramp(['#1c1822', '#3a343e', '#5c5458', '#807670', '#a89c8c', '#d0c2a4'], 8), soil: ramp('#6e4c30', 4, 0.24),
    wood: ramp('#a8743e', 5, 0.3), stone: ramp('#5e5a6c', 5, 0.28), stoneF: ramp('#5e5a6c', 5, 0.2), floorW: ramp('#a8743e', 5, 0.2), bank: ramp('#6a4a30', 4, 0.28),
    water: G.paint.ramp(['#0e2848', '#143e62', '#1c587c', '#2c7892', '#66aaac', '#d0f0dc'], 6), cliff: ramp('#94603a', 5, 0.34), wallW: ramp('#5a3820', 5, 0.3), wallS: ramp('#46445a', 5, 0.3), plankW: ramp('#9a6638', 5, 0.34), brickS: ramp('#6a6680', 5, 0.34),
    trunk: ramp('#7a4c2a', 4, 0.3), leaf: ramp('#3e8a3c', 6, 0.46), leafB: ramp('#4c9a48', 6, 0.44), rock: ramp('#8a8c98', 5, 0.42),
    red: ramp('#c8402e', 5, 0.36), gold: ramp('#e8b830', 4, 0.36), plaster: ramp('#e6dcc4', 4, 0.2), beam: ramp('#6e4226', 4, 0.26),
    roof: ramp('#b8402e', 6, 0.4), paper: ramp('#f0e2b4', 3, 0.16), bamboo: ramp('#7cba4a', 5, 0.4), lion: ramp('#9a9ca8', 5, 0.42)
  };
  // 雪地用的色盤（建寒霜嶺的地面時暫時換掉草地、沙路、崖壁的顏色）
  const SNOWPAL = { grass: ramp('#d6e0ee', 6, 0.2), grassTop: ramp('#e4ecf6', 6, 0.18), sand: ramp('#a6b0c6', 5, 0.22), cliff: ramp('#76829e', 5, 0.3) };
  // 沙漠用的色盤（蜃氣沙漠：草地換成金黃色的沙丘、沙路換成顏色深一點的硬沙地、崖壁換成砂岩）
  const DUNEPAL = { grass: ramp('#dcb676', 6, 0.24), grassTop: ramp('#e4c084', 6, 0.22), sand: ramp('#b88c58', 5, 0.26), cliff: ramp('#b47a46', 5, 0.34) };
  // 雲海用的色盤（雲海天路：草地換成白雲、沙路換成金色的玉石天路、崖壁換成白玉牆）；天外雲宮：石地板、石牆換成白玉和淡紫色
  const SKYPAL = { grass: ramp('#dfe3f4', 6, 0.2), grassTop: ramp('#f2ecdc', 6, 0.18), sand: ramp('#e2c472', 5, 0.3), cliff: ramp('#b4a6d6', 5, 0.32) };
  const HEAVENPAL = { stone: ramp('#9c94b8', 5, 0.26), stoneF: ramp('#d6d0e4', 5, 0.2), wallS: ramp('#ece6f2', 5, 0.22), brickS: ramp('#a08ccc', 5, 0.32) };
  // 浮雲（:）的時間：每 4 秒一輪，前 2.6 秒凝成雲；離得越遠的晚一點（遊戲邏輯也用這個算）
  G.phaseT = (t, tx, ty) => ((t + (tx + ty) * 0.1) % 4 + 4) % 4;
  let SNOWY = false, SNOWMAP = false, MAPD = {}; // SNOWMAP：目前畫的是雪地地圖（石頭要蓋雪）；MAPD：正在畫的那張地圖的資料（標題畫面沒有玩家，不能讀 G.st.map）
  let NOW = 0; // 目前的時間（燭火、陰氣這些會動的地圖物件用）
  const PINE = ramp('#2e6a52', 5, 0.36), SNOWC = ramp('#e8f0fa', 4, 0.18), ICEC = ramp('#8ad0f0', 6, 0.42);

  // ───────────── 地面材質 ─────────────
  // 1 草地 2 沙地 3 廣場石板 4 花圃泥土 5 木地板 6 石地板 7 水 8 熔岩 9 雲海的缺口（地面留空，看得到底下的天空）
  const MAT = c => c === 'i' ? 1 : ';:'.includes(c) ? 9 : '_XvyOd'.includes(c) ? 2 : c === 'P' ? 3 : c === 'Y' ? 4 : '~=rpt&4'.includes(c) ? 7 : c === 'l' || c === '6' ? 8 : 'FcW^+)'.includes(c) ? 5 : 'kuwShnNqz<>{}%01235'.includes(c) ? 6 : 1;
  const NATURAL = m => m === 1 || m === 2 || m === 9; // 雲的邊緣也彎彎曲曲的

  // 地面用 D 倍密度畫（D = G.R，和角色一樣）：每個美術單位裡有 D×D 個像素。
  // 公式照舊用美術單位算（X = 像素 / D），所以整體長相不變；但邊線、接縫、描邊只有 1 個像素粗，雜訊和抖色也細一倍
  // 低頻雜訊先在粗網格上取樣、再內插，省下大部分的計算時間（大地圖也能很快畫好）
  function smoothN(w, h, step, scale, seed) {
    const gw = Math.ceil(w / step) + 2, gh = Math.ceil(h / step) + 2, v = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) v[j * gw + i] = vnoise(i * step / scale, j * step / scale, seed);
    return (x, y) => {
      const fx = x / step, fy = y / step, i = fx | 0, j = fy | 0, u = fx - i, t = fy - j, q = j * gw + i, a = v[q], b = v[q + 1], c = v[q + gw];
      return a + (b - a) * u + (c - a) * t + (a - b - c + v[q + gw + 1]) * u * t;
    };
  }
  let NZ = null; // 目前這張地圖的雜訊快取（bakeRaised 也用）
  // 和 G.pick 一樣的結果（同一張抖色表），只是少了幾個不必要的夾值，畫整張地面時快很多
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const pk = (R, v, x, y) => { const n = R.length - 1, f = v <= 0 ? 0 : v >= 1 ? n : v * n; let i = f | 0; if ((f - i - 0.5) * 3 + 0.5 > BAY[((y & 3) << 2) | (x & 3)]) i++; return R[i > n ? n : i]; };

  // 不規則的石塊紋理（一塊塊大小不一的石頭，左上亮、縫裡暗）：先算好一張可以無縫拼接的小圖，鋪地時直接查
  function cellTex(n, c, sq, seed) { // n：一邊幾塊、c：一塊多大（像素）、sq：壓扁多少
    const W = n * c, rows = Math.round(n * sq / 2) * 2, H = Math.round(rows * c / sq), v = new Float32Array(W * H), id = new Float32Array(W * H), sy = rows * c / H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const Y = y * sy, gx = Math.floor(x / c), gy = Math.floor(Y / c); let a = 1e9, b = 1e9, q = 0, cx = 0, cy = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = (gx + i + n) % n, Z = (gy + j + rows) % rows, px = (gx + i + 0.2 + hash2(X, Z, seed) * 0.6) * c, py = (gy + j + 0.2 + hash2(X, Z, seed + 1) * 0.6) * c, d = Math.hypot(x - px, Y - py); if (d < a) { b = a; a = d; q = hash2(X, Z, seed + 2); cx = px; cy = py; } else if (d < b) b = d; }
      const e = b - a; id[y * W + x] = e < 2.4 ? -1 : q; v[y * W + x] = 0.55 + (q - 0.5) * 0.26 - (x - cx) / c * 0.28 - (Y - cy) / c * 0.36 - (e < 2.4 ? 0.42 : e < 4 ? 0.08 : 0);
    }
    return { W, H, v, id };
  }
  G.cellTex = cellTex; G.softEdge = (...a) => softEdge(...a);
  const TEX = {}; const tex = k => TEX[k] || (TEX[k] = k === 'cob' ? cellTex(16, 25, 1.25, 60) : k === 'pave' ? cellTex(16, 23, 1.2, 80) : cellTex(12, 36, 1.35, 70));
  // 平滑的格子邊界：四個格子中心之間內插，轉角變圓、直邊照舊；wob 是彎曲的幅度（美術單位）。isOn(tx, ty) 回傳 0～1
  function softEdge(X, Y, wob, isOn) {
    const x = (X + (vnoise(X / 11, Y / 11, 11) - 0.5) * wob) / AT - 0.5, y = (Y + (vnoise(X / 11, Y / 11, 12) - 0.5) * wob) / AT - 0.5, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    return (isOn(i, j) * (1 - u) + isOn(i + 1, j) * u) * (1 - v) + (isOn(i, j + 1) * (1 - u) + isOn(i + 1, j + 1) * u) * v;
  }
  function buildGround(grid, mw, mh, indoor, o) { // o：{ paved 鋪石頭的路, cave 天然洞穴的地, rim 池塘邊一圈石頭, th 這一區自己的畫法（ground.js）}
    o = o || {}; const TH = o.th, HL = o.hall; // hall：室內自己的地板（halls.js）
    const GA = SNOWY ? 0.5 : 0.8; // 大片深淺差多少：雪地、沙丘、雲海淡一點
    const D = G.R, inv = 1 / D, w = mw * AT, h = mh * AT, W = w * D, H = h * D;
    const tileMat = (tx, ty) => { const c = grid[clamp(ty, 0, mh - 1)][clamp(tx, 0, mw - 1)], m = MAT(c); if (indoor && m === 1 && HL && HL.sand) { const R = grid[clamp(ty, 0, mh - 1)], s = x => MAT(R[clamp(x, 0, mw - 1)]) === 2; if (s(tx - 1) || s(tx + 1)) return 2; } return indoor && (m === 1 || c === 'v') ? 6 : m; }; // 室內：物件底下一律是石地板
    // 每格的材質；周圍 8 格都一樣的格子，彎曲的邊緣也不會改變它（邊緣最多偏移半格），不用逐點算雜訊
    const tm = new Uint8Array(mw * mh), edgy = new Uint8Array(mw * mh);
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) tm[ty * mw + tx] = tileMat(tx, ty);
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
      const m = tm[ty * mw + tx]; if (!NATURAL(m)) continue;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (tileMat(tx + i, ty + j) !== m) edgy[ty * mw + tx] = 1;
    }
    // 每個像素的材質：草地和沙地的交界做成彎彎曲曲的自然邊緣
    // 彎曲量每個美術單位算一次，裡面的 D×D 個像素共用（美術單位整數點上的結果和逐點算完全一樣）
    const mat = new Uint8Array(W * H), T = AT * D;
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) if (!edgy[ty * mw + tx]) { const m0 = tm[ty * mw + tx]; for (let J = 0; J < T; J++) mat.fill(m0, (ty * T + J) * W + tx * T, (ty * T + J) * W + tx * T + T); }
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const t = (py / AT | 0) * mw + (px / AT | 0), m0 = tm[t];
      if (!edgy[t] || (TH && TH.hard)) { if (edgy[t]) for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) mat[(py * D + dj) * W + px * D + di] = m0; continue; }
      if (TH) { const own = m0 === 2 ? 1 : 0, f2 = (i, j) => { const m = tm[clamp(j, 0, mh - 1) * mw + clamp(i, 0, mw - 1)]; return m === 2 ? 1 : m === 1 ? 0 : own; }; for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) mat[(py * D + dj) * W + px * D + di] = TH.puff && (m0 === 9 || softEdge(px + di * inv, py + dj * inv, 4, (i, j) => tm[clamp(j, 0, mh - 1) * mw + clamp(i, 0, mw - 1)] === 9 ? 1 : 0) > 0.5) ? 9 : softEdge(px + di * inv, py + dj * inv, TH.puff ? 2 : 11, f2) > 0.5 ? 2 : 1; continue; }
      for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) {
        const qx = (px + di * inv) / 11, qy = (py + dj * inv) / 11, wx = (vnoise(qx, qy, 11) - 0.5) * 12, wy = (vnoise(qx, qy, 12) - 0.5) * 12; // 每個像素各算一次：共用的話，邊線剛好貼著格線時會出現一條條的鋸齒
        const tx2 = clamp(Math.floor((px + di * inv + wx) / AT), 0, mw - 1), ty2 = clamp(Math.floor((py + dj * inv + wy) / AT), 0, mh - 1), m2 = tm[ty2 * mw + tx2];
        mat[(py * D + dj) * W + px * D + di] = NATURAL(m2) ? m2 : m0;
      }
    }
    // 水池的外角修圓（只影響畫面，碰撞仍以格子為準）
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
      const wm = tm[ty * mw + tx]; if (wm !== 7 && wm !== 8) continue;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const nx = tileMat(tx + sx, ty), ny = tileMat(tx, ty + sy);
        if (nx === wm || ny === wm || tx + sx < 0 || ty + sy < 0 || tx + sx >= mw || ty + sy >= mh) continue;
        const RC = 10, ccx = tx * AT + (sx < 0 ? RC : AT - RC), ccy = ty * AT + (sy < 0 ? RC : AT - RC);
        for (let j = 0; j < RC * D; j++) for (let i = 0; i < RC * D; i++) {
          const qx = sx < 0 ? tx * AT * D + i : (tx + 1) * AT * D - 1 - i, qy = sy < 0 ? ty * AT * D + j : (ty + 1) * AT * D - 1 - j;
          if (((qx + 0.5) * inv - ccx) ** 2 + ((qy + 0.5) * inv - ccy) ** 2 > RC * RC) mat[qy * W + qx] = sy < 0 ? ny : nx;
        }
      }
    }
    // 水、熔岩的邊緣往裡面縮一點、彎彎的（只縮不凸：看起來安全的地方一定安全）
    if (!indoor || o.cave) for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
      const m0 = tm[ty * mw + tx]; if (m0 !== 7 && m0 !== 8) continue;
      for (const [sx, sy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const n = tileMat(tx + sx, ty + sy); if (n === m0 || tx + sx < 0 || ty + sy < 0 || tx + sx >= mw || ty + sy >= mh || grid[ty][tx] === '=' || 'SDu'.includes(grid[ty + sy][tx + sx])) continue;
        for (let i = 0; i < T; i++) { const X = tx * T + i, Y = ty * T + i, w0 = Math.max(0, (vnoise((sx ? Y : X) / 17, (sx ? tx + sx : ty + sy) * 3.1, 14) - 0.22) * 5.4 * D) | 0; for (let d = 0; d < w0; d++) mat[sx ? Y * W + (sx < 0 ? tx * T + d : (tx + 1) * T - 1 - d) : (sy < 0 ? ty * T + d : (ty + 1) * T - 1 - d) * W + X] = n; } }
    }
    // 每個水面點到岸邊的距離（像素）：up＝往上到陸地（上岸有土堤），side＝往左、右、下到陸地（斜下方的多算 D）
    // 每個方向逐點累加（離岸的距離＝旁邊那點的距離＋1），不用每點往外一格格找；只看有水的那一塊範圍
    const wUp = new Uint8Array(W * H), wSide = new Uint8Array(W * H), wetRow = new Uint8Array(mh);
    let bx0 = mw, by0 = mh, bx1 = -1, by1 = -1;
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) if (tm[ty * mw + tx] === 7) { wetRow[ty] = 1; bx0 = Math.min(bx0, tx); by0 = Math.min(by0, ty); bx1 = Math.max(bx1, tx); by1 = Math.max(by1, ty); }
    if (bx1 >= 0) {
      const X0 = bx0 * T, Y0 = by0 * T, BW = (bx1 - bx0 + 1) * T, BH = (by1 - by0 + 1) * T, n = BW * BH, CAP = 6 * D, DCAP = 4 * D;
      const Lf = new Uint8Array(n), Rt = new Uint8Array(n), Dn = new Uint8Array(n), DL = new Uint8Array(n), DR = new Uint8Array(n);
      // land：旁邊那點在地圖內而且不是水 → 1；是水 → 那點的距離＋1（沒找到就是 0）；在地圖外 → 0
      const step = (inMap, nq, nl, arr) => !inMap ? 0 : mat[nq] !== 7 ? 1 : arr[nl] ? arr[nl] + 1 : 0;
      for (let y = 0; y < BH; y++) {
        const sy = Y0 + y;
        for (let x = 0; x < BW; x++) { const sx = X0 + x, q = sy * W + sx, l = y * BW + x; if (mat[q] !== 7) continue; Lf[l] = step(sx > 0, q - 1, l - 1, x > 0 ? Lf : null); }
        for (let x = BW - 1; x >= 0; x--) { const sx = X0 + x, q = sy * W + sx, l = y * BW + x; if (mat[q] !== 7) continue; Rt[l] = step(sx < W - 1, q + 1, l + 1, x < BW - 1 ? Rt : null); }
        for (let x = 0; x < BW; x++) { // 往上（土堤）：上一列算過了
          const sx = X0 + x, q = sy * W + sx; if (mat[q] !== 7 || sy === 0) continue;
          wUp[q] = mat[q - W] !== 7 ? 1 : wUp[q - W] && wUp[q - W] < 12 * D ? wUp[q - W] + 1 : 0;
        }
      }
      for (let y = BH - 1; y >= 0; y--) {
        const sy = Y0 + y, below = sy < H - 1, inB = y < BH - 1;
        for (let x = 0; x < BW; x++) {
          const sx = X0 + x, q = sy * W + sx, l = y * BW + x; if (mat[q] !== 7) continue;
          Dn[l] = step(below, q + W, l + BW, inB ? Dn : null);
          DL[l] = step(below && sx > 0, q + W - 1, l + BW - 1, inB && x > 0 ? DL : null);
          DR[l] = step(below && sx < W - 1, q + W + 1, l + BW + 1, inB && x < BW - 1 ? DR : null);
          // 和逐格往外找一樣：最先碰到陸地的那一圈；同一圈裡正方向優先，斜下方多算 D
          const big = 999, o = Math.min(Lf[l] || big, Rt[l] || big, Dn[l] || big), dg = Math.min(DL[l] || big, DR[l] || big), ko = o <= CAP ? o : big, kd = dg <= DCAP ? dg : big;
          wSide[q] = ko === big && kd === big ? 0 : ko <= kd ? ko : kd + D;
        }
      }
    }
    const M = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : mat[y * W + x];
    const N1 = smoothN(w, h, 4, 60, 1), N2 = smoothN(w, h, 2, 17, 2); NZ = { N2 };
    const bankN = new Float32Array(W); for (let sx = 0; sx < W; sx++) bankN[sx] = vnoise(sx * inv / 8, 0, 4);
    const a = new Art(W, H), AD = a.d;
    const lavaIn = (x, y) => x >= 0 && y >= 0 && x < w && y < h && tm[(y / AT | 0) * mw + (x / AT | 0)] === 8;
    const hot = o.cave ? new Uint8Array(W * H) : null, z2 = 2 / D; // 紋理是照 2 倍密度算的
    const caveAt = (Q, n, sx, sy) => { const q = (Math.floor(sy * z2) % Q.H) * Q.W + Math.floor(sx * z2) % Q.W; if (Q.id[q] < 0 && vnoise(sx * inv / 34, sy * inv / 30, 24) > 0.6) hot[sy * W + sx] = 1; put(sx, sy, pk(PAL.cave, Q.v[q] * 0.92 + n + (hash2(sx, sy, 3) - 0.5) * 0.06, sx, sy)); };
    const put = (x, y, c, al) => { const i = (y * W + x) << 2; AD[i] = c[0]; AD[i + 1] = c[1]; AD[i + 2] = c[2]; AD[i + 3] = al === undefined ? 255 : al; };
    if (HL) HL.begin({ w, h, W, H, mw, mh, grid, sm: smoothN });
    if (TH) TH.begin({ w, h, W, H, mw, mh, grid, sm: smoothN });
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
     const n1 = N1(px, py), n2 = N2(px, py), t = (py / AT | 0) * mw + (px / AT | 0), tmt = tm[t]; // 低頻雜訊：每個美術單位算一次
     if (TH && (tmt === 1 || tmt === 2) && !edgy[t]) { // 這一區自己的地面
       for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) { const sx = px * D + di, sy = py * D + dj, r = hash2(sx, sy, 3), v = tmt === 1 ? TH.g(sx, sy, sx * inv, sy * inv, n1, n2, r) : TH.p(sx, sy, sx * inv, sy * inv, n1, n2, r, 0); put(sx, sy, pk(TH.R, v, sx, sy)); }
       continue;
     }
     if (HL && ((tmt === 6 && HL.floor) || (tmt === 5 && HL.wood))) { const f = tmt === 6 ? 'floor' : 'wood'; for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) { const sx = px * D + di, sy = py * D + dj, v = HL[f](sx, sy, sx * inv, sy * inv, n1, n2, hash2(sx, sy, 3)); put(sx, sy, pk(HL.R, v, sx, sy)); } continue; }
     if (!edgy[t] && (tmt === 1 || (tmt === 2 && !o.paved && !(HL && HL.sand)) || tmt === 9)) { // 周圍 8 格都是同一種草地／沙地：沒有邊緣要畫，直接上色
       if (tmt === 9) continue;
       const base = tmt === 1 ? 0.46 + (n1 - 0.5) * GA + (n2 - 0.5) * GA * 0.4 : 0.52 + (n1 - 0.5) * 0.36 + (n2 - 0.5) * 0.2, k3 = tmt === 1 ? 0.05 : 0.1, RP = tmt === 1 ? PAL.grass : PAL.sand;
       for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) { const sx = px * D + di, sy = py * D + dj; put(sx, sy, pk(RP, base + (hash2(sx, sy, 3) - 0.5) * k3, sx, sy)); }
       continue;
     }
     if (tmt === 6 && o.cave) { // 天然洞穴：一塊塊裂開的玄武岩，縫裡暗
       const Q = tex('cave'), n = (n1 - 0.5) * 0.4 + (n2 - 0.5) * 0.14; for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) { const sx = px * D + di, sy = py * D + dj; caveAt(Q, n, sx, sy); } continue;
     }
     if (tmt === 6) { // 石地板：石板的位置、色調每個美術單位算一次，像素只決定是不是接縫、亮邊、暗邊
       const row = py / 24 | 0, U = px + (row & 1) * 12, sid = U / 24 | 0, sv = hash2(sid, row, 8), L = 24 * D - 1, jx0 = (U - sid * 24) * D, jy0 = (py - row * 24) * D;
       const ib = 2 + (sv < 0.15 ? -1 : sv > 0.9 ? 1 : 0), cr = hash2(sid, row, 64) < 0.08;
       for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) {
         const sx = px * D + di, sy = py * D + dj, jx = jx0 + di, jy = jy0 + dj;
         if (jx === 0 || jy === 0) { put(sx, sy, PAL.stone[0]); continue; }
         let i = ib; if (jy <= D || jx <= D) i++; else if (jy > L - D || jx > L - D) i--; // 上緣、左緣亮一個美術單位寬，下緣、右緣暗；接縫只有 1 個像素
         if (hash2(sx >> 1, sy >> 1, 13) < 0.012) i--;
         if (cr) { const fx = jx * inv, fy = jy * inv; if (Math.abs(fx - 6 - Math.floor(fy * 0.7 * D) * inv) < inv && fy > 4 && fy < 18) i = 0; } // 裂痕
         put(sx, sy, PAL.stoneF[clamp(i, 0, 4)]);
       }
       continue;
     }
     if (tmt === 5) { // 木地板：同上
       const row = py / 8 | 0, len = 40 + (hash2(row, 0, 5) * 24 | 0), U = px + row * 17, pid = U / len | 0, jx0 = (U - pid * len) * D, jy0 = (py - row * 8) * D;
       const hv = hash2(row, pid, 6), ib = 2 + (hv < 0.18 ? -1 : hv > 0.9 ? 1 : 0), g1 = vnoise(px / 6, row * 3, 7) > 0.66, g2 = D > 1 && vnoise(px / 5, row * 3 + 1, 8) > 0.72;
       const knot = hash2(pid, row, 62) < 0.25 && (U - pid * len) === (hash2(pid, row, 63) * (len - 8) | 0) + 4;
       for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) {
         const sx = px * D + di, sy = py * D + dj, jx = jx0 + di, jy = jy0 + dj;
         if (jy === 0 || jx === 0) { put(sx, sy, PAL.wood[0]); continue; }
         let i = ib; if (jy <= D) i++; else if (jy >= 7 * D) i--;
         if (jy === 4 * D && g1) i--; else if (g2 && jy === 2 * D + 1) i--;   // 木紋
         if (knot && (jy * inv | 0) > 2 && (jy * inv | 0) < 6) i -= 2;     // 木節
         put(sx, sy, PAL.floorW[clamp(i, 0, 4)]);
       }
       continue;
     }
     if (tmt === 3) { // 廣場：大小不一的圓石板，縫裡偶爾長青苔
       const Q = tex('cob'), moss = vnoise(px / 13, py / 13, 23) > 0.72, n = (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.14;
       for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) { const sx = px * D + di, sy = py * D + dj, q = (Math.floor(sy * z2) % Q.H) * Q.W + Math.floor(sx * z2) % Q.W; put(sx, sy, Q.id[q] < 0 && moss ? pk(PAL.grass, 0.35 + hash2(sx, sy, 25) * 0.3, sx, sy) : pk(PAL.plaza, Q.v[q] + n + (hash2(sx, sy, 3) - 0.5) * 0.06, sx, sy)); }
       continue;
     }
     if (tmt === 8 && lavaIn(px - 10, py) && lavaIn(px + 10, py) && lavaIn(px, py - 10) && lavaIn(px, py + 10) && lavaIn(px - 9, py - 9) && lavaIn(px + 9, py - 9) && lavaIn(px - 9, py + 9) && lavaIn(px + 9, py + 9)) continue; // 熔岩中間：離岸超過 4 點，沒有硬殼（熔岩本身另外畫）
     for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) {
      const sx = px * D + di, sy = py * D + dj, m = mat[sy * W + sx]; if (m === 9) continue;
      const X = sx * inv, Y = sy * inv, n3 = hash2(sx, sy, 3);
      if (TH && (m === 1 || m === 2)) { // 這一區自己的地面，靠近交界的地方：草地（沙丘）比路面高一點，下緣一道暗邊、投下影子，上緣受光
        let v, rim = 0; const nb = (dx, dy) => { const q = M(sx + dx, sy + dy); return q && q !== m; };
        if (m === 1) { v = TH.g(sx, sy, X, Y, n1, n2, n3); if (!TH.hard) { if (nb(0, 1) || nb(1, 0) || nb(-1, 0)) v = 0.06; else if (nb(0, 3) || nb(0, 5)) v -= 0.16; else if (nb(0, -1) || nb(0, -3)) v += 0.2; } }
        else { for (const k of [2 * D, 4 * D, 9 * D]) if (nb(-k, 0) || nb(k, 0) || nb(0, -k) || nb(0, k)) { rim = k < 3 * D ? 0.5 : k < 5 * D ? 0.4 : 0.2; break; } v = TH.p(sx, sy, X, Y, n1, n2, n3, rim); if (!TH.hard) for (let k = 1; k <= 4 * D; k++) if (M(sx, sy - k) === 1) { v -= 0.36 - k * inv * 0.08; break; } }
        put(sx, sy, pk(TH.R, v, sx, sy)); continue;
      }
      if (m === 1) {
        let v = 0.46 + (n1 - 0.5) * GA + (n2 - 0.5) * GA * 0.4 + (n3 - 0.5) * 0.05;
        const below = M(sx, sy + 1), above = M(sx, sy - 1), side = M(sx - 1, sy) !== 1 || M(sx + 1, sy) !== 1;
        if (below !== 1 && below) { put(sx, sy, PAL.grass[0]); continue; }         // 草地邊緣的深色描邊（1 個像素）
        const b2 = M(sx, sy + D + 1); if (b2 !== 1 && b2) v -= 0.22;
        if (side && M(sx - 1, sy) !== 0 && M(sx + 1, sy) !== 0) { put(sx, sy, PAL.grass[0]); continue; }
        if (above !== 1 && above) v += 0.25;                                           // 上緣受光
        else if (D > 1) { const a2 = M(sx, sy - D); if (a2 !== 1 && a2) v += 0.12; }
        put(sx, sy, pk(PAL.grass, v, sx, sy));
      } else if (m === 6 && HL && HL.floor) { const v = HL.floor(sx, sy, X, Y, n1, n2, n3); put(sx, sy, pk(HL.R, v, sx, sy));
      } else if (m === 2 && HL && HL.sand) { const v = HL.sand(sx, sy, X, Y, n1, n2, n3) - (M(sx, sy - 3) !== 2 ? 0.2 : 0); put(sx, sy, pk(HL.R, v, sx, sy));
      } else if (m === 2) {
        let v = 0.52 + (n1 - 0.5) * 0.36 + (n2 - 0.5) * 0.2 + (n3 - 0.5) * 0.1;
        if (o.paved) { let rim = 0; for (const k of [4 * D, 9 * D]) if (M(sx - k, sy) === 1 || M(sx + k, sy) === 1 || M(sx, sy - k) === 1 || M(sx, sy + k) === 1) { rim = k < 5 * D ? 0.5 : 0.24; break; } // 路上零零落落的石板，越靠路邊越少
          const Q = tex('pave'), q = (Math.floor(sy * z2) % Q.H) * Q.W + Math.floor(sx * z2) % Q.W, id = Q.id[q]; if (id > 0.26 + rim + (n1 - 0.5) * 0.5) { put(sx, sy, pk(PAL.plaza, Q.v[q] + (n2 - 0.5) * 0.24 + (n3 - 0.5) * 0.06, sx, sy)); continue; } }
        for (let k = 1; k <= 3 * D; k++) if (M(sx, sy - k) === 1) { v -= 0.34 - k * inv * 0.07; break; } // 草地邊緣投下的影子
        put(sx, sy, pk(PAL.sand, v, sx, sy));
      } else if (m === 3) {
        const Q = tex('cob'), q = (Math.floor(sy * z2) % Q.H) * Q.W + Math.floor(sx * z2) % Q.W; put(sx, sy, pk(PAL.plaza, Q.v[q] + (n1 - 0.5) * 0.3 + (n3 - 0.5) * 0.06, sx, sy));
      } else if (m === 4) {
        let edge = 99; for (let k = 1; k <= 3 * D && edge === 99; k++) if (M(sx - k, sy) !== 4 || M(sx + k, sy) !== 4 || M(sx, sy - k) !== 4 || M(sx, sy + k) !== 4) edge = k;
        if (edge === 1) put(sx, sy, PAL.plaza[1]);
        else if (edge <= 3 * D) put(sx, sy, pk(PAL.plaza, edge <= 2 * D ? 0.85 : 0.6, sx, sy)); // 花圃的石頭邊框
        else put(sx, sy, pk(PAL.soil, 0.45 + (n3 - 0.5) * 0.5 + (n2 - 0.5) * 0.3, sx, sy));
      } else if (m === 5) {
        // 木地板：每片木板一個色階（不混雜點），上緣亮、下緣暗，偶爾有木節；接縫和木紋只有 1 個像素粗
        const row = Y / 8 | 0, len = 40 + (hash2(row, 0, 5) * 24 | 0), U = X + row * 17, pid = U / len | 0;
        const jx = Math.floor((U - pid * len) * D + 1e-6), jy = Math.floor((Y - row * 8) * D + 1e-6);
        if (jy === 0 || jx === 0) { put(sx, sy, PAL.wood[0]); continue; }
        let i = 2 + (hash2(row, pid, 6) < 0.18 ? -1 : hash2(row, pid, 6) > 0.9 ? 1 : 0);
        if (jy <= D) i++; else if (jy >= 7 * D) i--;
        if (jy === 4 * D && vnoise(X / 6, row * 3, 7) > 0.66) i--;   // 木紋
        else if (D > 1 && jy === 2 * D + 1 && vnoise(X / 5, row * 3 + 1, 8) > 0.72) i--;
        const kx = (hash2(pid, row, 63) * (len - 8) | 0) + 4, ky = jy * inv | 0;
        if (hash2(pid, row, 62) < 0.25 && (jx * inv | 0) === kx && ky > 2 && ky < 6) i -= 2;  // 木節
        put(sx, sy, PAL.floorW[clamp(i, 0, 4)]);
      } else if (m === 6 && o.cave) { caveAt(tex('cave'), (n1 - 0.5) * 0.4 + (n2 - 0.5) * 0.14, sx, sy);
      } else if (m === 6) {
        // 石地板：每塊石板一個色階，上緣與左緣亮、下緣暗，少量裂紋小點
        const row = Y / 24 | 0, off = (row & 1) * 12, U = X + off, sid = U / 24 | 0, sv = hash2(sid, row, 8);
        const jx = Math.floor((U - sid * 24) * D + 1e-6), jy = Math.floor((Y - row * 24) * D + 1e-6), L = 24 * D - 1;
        if (jx === 0 || jy === 0) { put(sx, sy, PAL.stone[0]); continue; }
        let i = 2 + (sv < 0.15 ? -1 : sv > 0.9 ? 1 : 0);
        if (jy <= D || jx <= D) i++; else if (jy > L - D || jx > L - D) i--;
        if (hash2(sx >> 1, sy >> 1, 13) < 0.012) i--;
        const fx = jx * inv, fy = jy * inv;
        if (hash2(sid, row, 64) < 0.08 && Math.abs(fx - 6 - Math.floor(fy * 0.7 * D) * inv) < inv && fy > 4 && fy < 18) i = 0; // 裂痕
        put(sx, sy, PAL.stoneF[clamp(i, 0, 4)]);
      } else if (m === 7) {
        // 水：上岸往下看得到一段土堤；其他岸邊是淺灘的亮色；水面本身留空（另外畫，會動）
        const q = sy * W + sx, up = wUp[q], sd = wSide[q];
        if (up >= 1 && up <= 4 * D) {
          let v = 0.66 - up * inv * 0.1 + (hash2(sx >> 1, sy, 4) - 0.5) * 0.12 + ((sy + (bankN[sx] * 3 * D | 0)) % (3 * D) === 0 ? -0.1 : 0);
          put(sx, sy, up === 1 ? PAL.bank[3] : up === 4 * D ? PAL.bank[0] : pk(PAL.bank, v, sx, sy));
        } else if (sd === 1) put(sx, sy, [30, 54, 70]);
        else if (up > 4 * D && up <= 10 * D) put(sx, sy, [6, 18, 40], 120 - (up * inv - 5) * 18);   // 土堤在水面的倒影
        else if (sd >= 2 && sd <= 3 * D + 1) put(sx, sy, [150, 220, 220], [0, 0, 90, 55, 28][Math.ceil((sd - 1) * inv) + 1]); // 淺灘
      } else if (m === 8) {
        // 熔岩：熔岩本身留空（另外畫，會動）；岸邊一圈冷掉的黑色硬殼，往內漸漸透出紅光
        let d = 99; for (let k = 1; k <= 4 * D && d === 99; k++) if (M(sx - k, sy) !== 8 || M(sx + k, sy) !== 8 || M(sx, sy - k) !== 8 || M(sx, sy + k) !== 8) d = k;
        if (d === 99) continue;
        const dd = d * inv + (vnoise(X / 5, Y / 5, 71) > 0.55 ? 1 : 0);
        if (dd <= 1) put(sx, sy, [30, 18, 22]);
        else if (dd <= 2) put(sx, sy, pk([[52, 24, 24], [74, 32, 26]], 0.3 + hash2(sx, sy, 72) * 0.6, sx, sy));
        else if (dd <= 3) put(sx, sy, [110, 30, 16], 170);
        else if (dd <= 4) put(sx, sy, [150, 40, 14], 70);
      }
     }
    }
    if (o.rim) { const Q = tex('pave'), rr = 6 * D; for (let ty = by0 - 1; ty <= by1 + 1; ty++) for (let tx = bx0 - 1; tx <= bx1 + 1; tx++) for (let y = ty * T; y < ty * T + T; y++) for (let x = tx * T; x < tx * T + T; x++) { // 池塘邊一圈石頭
      if (x < 0 || y < 0 || x >= W || y >= H || mat[y * W + x] === 7) continue; let near = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) if (M(Math.round(x + a * rr), Math.round(y + b * rr)) === 7 || M(Math.round(x + a * rr / 2), Math.round(y + b * rr / 2)) === 7) { near = 1; break; }
      if (!near) continue; const q = ((y + 7) % Q.H) * Q.W + (x + 11) % Q.W; put(x, y, G.paint.pick(G.paint.R.STONE, Q.v[q] + 0.02)); } }
    // 草地上的小花、小草叢、石子（依格子撒點，位置固定）
    const MA = (x, y) => M(x * D, y * D); // 美術單位座標的材質
    const dot = (x, y, c) => { for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) a.px(x * D + i, y * D + j, c); }; // 一個美術單位大小的點
    if (!TH) for (let cy = 0; cy < h; cy += 8) for (let cx = 0; cx < w; cx += 8) {
      const r = hash2(cx, cy, 31), x = cx + (hash2(cx, cy, 32) * 7 | 0), y = cy + (hash2(cx, cy, 33) * 7 | 0);
      const here = MA(x, y); let ok = true; for (const [dx, dy] of [[-2, -3], [3, -3], [-2, 2], [3, 2]]) if (MA(x + dx, y + dy) !== here) ok = false;
      if (!ok) continue;
      if (here === 1 && r < 0.2) { // 小草叢：幾片細長的葉子，暗根亮尖，微微往外彎
        if (D === 1) {
          const c0 = PAL.grass[0], c1 = PAL.grass[2], c2 = PAL.grass[4];
          a.px(x, y, c0); a.px(x + 2, y, c0); a.px(x, y - 1, c1); a.px(x + 2, y - 1, c1); a.px(x - 1, y - 2, c2); a.px(x + 3, y - 2, c2); a.px(x + 1, y - 1, c1); a.px(x + 1, y - 2, c2);
        } else {
          const bx = x * D + D, by = (y + 1) * D - 1, n = 3 + (hash2(cx, cy, 35) * 2 | 0);
          for (let b = 0; b < n; b++) {
            const off = (b - (n - 1) / 2) * 1.3, ht = Math.round((2.6 + hash2(cx + b, cy, 36) * 1.8 - Math.abs(off) * 0.3) * D), lean = off * 0.5;
            for (let t = 0; t <= ht; t++) {
              const k = t / ht, px = Math.round(bx + (off + lean * k * k) * D * 0.5), c = PAL.grass[k < 0.34 ? 0 : k < 0.7 ? 2 : k < 0.95 ? 4 : 5];
              a.px(px, by - t, c); if (k < 0.5) a.px(px + (off < 0 ? -1 : 1), by - t, PAL.grass[k < 0.25 ? 0 : 1]); // 葉子根部粗一點、暗一點
            }
          }
        }
      } else if (here === 1 && r < 0.235 && !SNOWY) {
        const fc = rgb(['#f4f0e0', '#ffd84a', '#ff9ab8', '#c8a8ff'][hash2(cx, cy, 34) * 4 | 0]);
        if (D === 1) { a.px(x, y, fc); a.px(x - 1, y, fc); a.px(x + 1, y, fc); a.px(x, y - 1, fc); a.px(x, y + 1, fc); a.px(x, y, rgb('#ffe066')); a.px(x, y + 2, PAL.grass[0]); }
        else { // 四片圓圓的花瓣圍著黃色的花心（每片左上亮、右下暗），底下一根細莖和一片小葉子
          const ox = x * D, oy = y * D, lt = fc.map(v => Math.min(255, v + 24)), dk = fc.map(v => v * 0.78 | 0), hc = rgb('#ffe066'), core = rgb('#d88a28');
          for (let t = 2; t <= 2 * D + 1; t++) a.px(ox, oy + D + t, PAL.grass[t < 4 ? 1 : 0]);
          a.px(ox + 1, oy + D + 3, PAL.grass[3]); a.px(ox + 2, oy + D + 2, PAL.grass[4]);
          for (const [i, j] of [[0, -D], [D, 0], [0, D], [-D, 0]]) for (let v = 0; v < D; v++) for (let u = 0; u < D; u++) a.px(ox + i + u, oy + j + v, u + v === 0 ? lt : u + v >= 2 * D - 2 ? dk : fc);
          for (let v = 0; v < D; v++) for (let u = 0; u < D; u++) a.px(ox + u, oy + v, u + v >= 2 * D - 2 && D > 1 ? core : hc);
        }
      } else if (here === 2 && r < 0.08) {
        if (D === 1) { a.px(x, y, PAL.sand[0]); a.px(x + 1, y, PAL.sand[1]); a.px(x, y - 1, PAL.sand[4]); }
        else { // 小石子：圓圓的，左上一點亮光、底下一點影子
          const ox = x * D, oy = y * D;
          for (const [i, j, c] of [[0, 0, 3], [1, 0, 2], [2, 0, 2], [0, 1, 2], [1, 1, 1], [2, 1, 1], [3, 1, 0], [0, 2, 0], [1, 2, 0], [2, 2, 0]]) a.px(ox + i, oy + j, PAL.sand[c]);
          a.px(ox, oy, PAL.sand[4]);
        }
      }
    }
    // 給遊戲用的 mat 仍是美術單位一格一點（取每個美術單位左上角那個像素）
    const matA = new Uint8Array(w * h); for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) matA[py * w + px] = mat[py * D * W + px * D];
    return { art: a, mat, hot, matA, w: W, h: H, aw: w, ah: h, D, wUp, wSide, wetRow };
  }

  // 崖壁（#）與室內牆（W 木牆、w 石牆）：直接畫進地面，上面一段是頂面、下面一段是正面
  // 室內牆：最下面兩格的牆會露出約一格半高的正面，看起來比較有高度；地圖外圍算作牆，所以最底下那排牆只看得到頂面
  // 和地面一樣用 D 倍密度畫：邊線、磚縫、木板縫只有 1 個像素粗
  function bakeRaised(a, grid, mw, mh, TH, HL) {
    const full = (x, y) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (!solidW(x + i, y + j)) return false; return true; }, thick = (x, y) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (full(x + i, y + j)) return true; return false; }; // 薄牆、小牆塊：頂面整片是壓條的顏色，中間不挖暗（不然像破了一個洞）
    const DEEP = {}; // 走不到的實心牆：四格一輪的圖，算一次就一直複製
    const D = G.R, inv = 1 / D, T = AT * D, N2 = NZ.N2, ftopA = new Int16Array(T), AD = a.d, AW = a.w;
    const put = (x, y, c) => { const i = (y * AW + x) << 2; AD[i] = c[0]; AD[i + 1] = c[1]; AD[i + 2] = c[2]; AD[i + 3] = 255; };
    const inb = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh;
    const is = (x, y, set) => inb(x, y) && set.includes(grid[y][x]);
    const solidW = (x, y) => !inb(x, y) || 'Ww'.includes(grid[y][x]);
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
      const c = grid[ty][tx]; if (!'#Ww'.includes(c) || (TH && c === '#')) continue;
      const cliff = c === '#', set = cliff ? '#' : 'Ww', above = is(tx, ty - 1, set), left = is(tx - 1, ty, set), right = is(tx + 1, ty, set);
      let below, faceTop, faceStart, faceEnd;
      if (cliff) { below = is(tx, ty + 1, set); faceTop = below ? 99 : 8; }
      else {
        below = solidW(tx, ty + 1);
        if (!below) { faceTop = above ? 0 : 8; faceStart = above ? (ty - 1) * AT + 12 : ty * AT + 8; faceEnd = (ty + 1) * AT; }
        else if (inb(tx, ty + 2) && !solidW(tx, ty + 2)) { faceTop = 12; faceStart = ty * AT + 12; faceEnd = (ty + 2) * AT; }
        else faceTop = 99;
      }
      if (HL && !cliff) { // 這座迷宮自己的牆（halls.js）
        const O = []; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (!solidW(tx + i, ty + j)) O.push([i, j]);
        if (!O.length && faceTop >= 99) { const k = (ty & 3) * 4 + (tx & 3), P = DEEP[k] || (DEEP[k] = (() => { const q = new Uint8ClampedArray(T * T * 4); for (let J = 0; J < T; J++) for (let I = 0; I < T; I++) { const x = (tx & 3) * T + I, y = (ty & 3) * T + J, v = HL.deep(x, y, hash2(x, y, 3)), c = pk(HL.R, v, x, y), n = (J * T + I) * 4; q[n] = c[0]; q[n + 1] = c[1]; q[n + 2] = c[2]; q[n + 3] = 255; } return q; })()); for (let J = 0; J < T; J++) AD.set(P.subarray(J * T * 4, (J + 1) * T * 4), ((ty * T + J) * AW + tx * T) * 4); continue; }
        const thk = thick(tx, ty), ft = faceTop >= 99 ? 999 : faceTop * D, fs = faceStart * D, L = (faceEnd - faceStart) * D;
        for (let J = 0; J < T; J++) for (let I = 0; I < T; I++) { const sx = tx * T + I, sy = ty * T + J, r = hash2(sx, sy, 3); let v;
          if (J < ft) { let e = 99; for (const [i, j] of O) if (j < 1 || ft > 99) e = Math.min(e, Math.max(i < 0 ? I : i > 0 ? T - 1 - I : 0, j < 0 ? J : j > 0 ? T - 1 - J : 0)); if (ft < 99) e = Math.min(e, ft - 1 - J); v = G.wallTop(HL, sx, sy, e, r, thk); }
          else { const d = sy - fs; v = HL.face(sx, sy, d / L, d, r, L); if (d < 5) v -= 0.3 - d * 0.05; if (!left && I < 4) v += I ? 0.1 : -0.5; if (!right && I > T - 6) v -= I === T - 1 ? 0.5 : 0.2; if (d === L - 1) v = 0; }
          put(sx, sy, pk(HL.R, v < 0 ? 0 : v, sx, sy)); }
        if (!below && ty + 1 < mh) for (let J = 0; J < 14; J++) for (let I = 0; I < T; I++) { const q = (((ty + 1) * T + J) * AW + tx * T + I) * 4, k = 0.5 + J / 14 * 0.5; AD[q] *= k; AD[q + 1] *= k; AD[q + 2] = AD[q + 2] * k + 6 * (1 - k); }
        if (!solidW(tx + 1, ty) && tx + 1 < mw) for (let J = 0; J < T; J++) for (let I = 0; I < 12; I++) { const q = ((ty * T + J) * AW + (tx + 1) * T + I) * 4, k = 0.62 + I / 12 * 0.38; AD[q] *= k; AD[q + 1] *= k; AD[q + 2] = AD[q + 2] * k + 5 * (1 - k); } // 牆的影子落在右邊的地上
        continue;
      }
      const top = cliff ? PAL.grassTop : c === 'W' ? PAL.wallW : PAL.wallS, face = cliff ? PAL.cliff : c === 'W' ? PAL.plankW : PAL.brickS;
      const fS = faceStart * D, depthS = (faceEnd - faceStart) * D, railS = Math.round((faceEnd - faceStart) * 0.62) * D;
      for (let I = 0; I < T; I++) ftopA[I] = faceTop >= 99 ? 99 * D : cliff ? faceTop * D + 1 + (hash2(tx * T + I, ty, 21) * 3 * D | 0) : faceTop * D; // 崖頂邊緣參差不齊
      for (let j = 0; j < AT; j++) for (let i = 0; i < AT; i++) {
       const ax = tx * AT + i, ay = ty * AT + j, n2c = cliff ? N2(ax, ay) : 0; let nT = -1, nF = -1, nP = -1, nB = -1; // 雜訊每個美術單位算一次（用到才算）
       for (let dj = 0; dj < D; dj++) for (let di = 0; di < D; di++) {
        const I = i * D + di, J = j * D + dj, sx = tx * T + I, sy = ty * T + J, X = sx * inv, Y = sy * inv;
        const ftop = ftopA[I];
        if (J < ftop) {
          let v = cliff ? 0.56 + (n2c - 0.5) * 0.3 + (hash2(sx, sy, 3) - 0.5) * 0.06 : 0.42 + ((nT < 0 ? (nT = vnoise(ax / 6, ay / 6, 3)) : nT) - 0.5) * 0.16;
          if ((!above && J === 0) || (!left && I === 0) || (!right && I === T - 1) || J === ftop - 1) { put(sx, sy, cliff ? PAL.grass[0] : top[0]); continue; }
          if ((!above && J === 1) || J === ftop - 2) v += 0.3; else if (D > 1 && ((!above && J <= D) || J >= ftop - D - 1)) v += 0.12;
          put(sx, sy, pk(top, v, sx, sy));
        } else if (cliff) {
          const d = J - ftop, depth = T - ftop;
          let v = 0.62 - d / depth * 0.36 + (hash2(sx, sy, 5) - 0.5) * 0.08;
          if ((sy + ((nF < 0 ? (nF = vnoise(ax / 9, ty, 6)) : nF) * 3 * D | 0)) % (5 * D) === 0) v -= 0.18; if (d === 0) v -= 0.3; else if (d < D) v -= 0.15;
          if (!left && I < 2 * D) v -= 0.2; if (!right && I > T - 1 - 2 * D) v -= 0.25;
          if (J === T - 1 || (!left && I === 0) || (!right && I === T - 1)) { put(sx, sy, face[0]); continue; }
          put(sx, sy, pk(face, v, sx, sy));
        } else {
          const d = sy - fS, k = d / depthS;
          let v = 0.66 - k * 0.3;
          if (d < 2 * D) v -= d < D ? 0.38 : 0.26;          // 頂面邊緣下的陰影
          const toe = (depthS - d) * inv; if (toe <= 3) v -= 0.2 + (3 - toe) * 0.06; // 牆腳
          if (c === 'W') {
            const P = (X + 2) % 7, plank = Math.floor(P * D + 1e-6), r = d - railS;
            if (plank === 0) v -= 0.3; else if (plank === 1) v += 0.1;
            v += (hash2((X + 2) / 7 | 0, 0, 44) - 0.5) * 0.14 + ((nP < 0 ? (nP = vnoise(ax / 3, ay / 9, 45)) : nP) - 0.5) * 0.1;
            if (r >= 0 && r < 2 * D) { put(sx, sy, PAL.beam[r === 0 ? 3 : r < D ? 2 : r < 2 * D - 1 ? 1 : 0]); continue; } // 橫樑
            if (d >= 2 * D && d < 5 * D) { put(sx, sy, d === 2 * D ? PAL.beam[3] : pk(PAL.beam, d < 3 * D ? 0.75 : 0.4, sx, sy)); continue; }
          } else {
            const da = d * inv, row = da / 6 | 0, off = (row & 1) * 6, bxA = (X + off) % 12, bx = Math.floor(bxA * D + 1e-6), by = Math.floor((da - row * 6) * D + 1e-6);
            if (by === 0 || bx === 0) { put(sx, sy, face[0]); continue; }
            v += (hash2((X + off) / 12 | 0, row, 46) - 0.5) * 0.22 + (by <= D ? 0.14 : by >= 5 * D ? -0.1 : 0) + (bx <= D ? 0.06 : 0) + ((nB < 0 ? (nB = vnoise(ax / 5, ay / 5, 47)) : nB) - 0.5) * 0.08;
            if (hash2((X + off) / 12 | 0, row, 48) < 0.06 && by > D) { put(sx, sy, pk(PAL.grass, 0.3 + (bx & 1) * 0.2, sx, sy)); continue; } // 青苔
          }
          if (!left && I < 2 * D) v -= 0.2; if (!right && I > T - 1 - 2 * D) v -= 0.25;
          put(sx, sy, pk(face, v, sx, sy));
        }
       }
      }
      // 正面底下的地面投影
      if (!below && ty + 1 < mh) for (let J = 0; J < (cliff ? 4 : 6) * D; J++) for (let I = 0; I < T; I++) {
        const sx = tx * T + I, sy = (ty + 1) * T + J, q = (sy * a.w + sx) * 4, k = (cliff ? 0.6 : 0.5) + J * inv * (cliff ? 0.1 : 0.08);
        a.d[q] *= k; a.d[q + 1] *= k; a.d[q + 2] = a.d[q + 2] * k + 8;
      }
    }
  }

  // ───────────── 會動的水 ─────────────
  const WATER = [0, 1, 2, 3].map(f => {
    // 水面：大片柔和的深淺起伏＋少量亮色波光，四格動畫循環
    const a = new Art(96 * R, 96 * R), T2 = Math.PI * 2, ph = f * Math.PI / 2;
    for (let sy = 0; sy < 96 * R; sy++) for (let sx = 0; sx < 96 * R; sx++) { const x = sx / R, y = sy / R; // 公式用美術單位算，一點一點用 R 倍密度畫
      const s = Math.sin(T2 * (x / 96 + 2 * y / 96) + ph) * 0.5 + Math.sin(T2 * (2 * x / 96 - y / 96) - ph) * 0.35 + Math.sin(T2 * (3 * x / 96 + 3 * y / 96) + ph * 2) * 0.15;
      a.px(sx, sy, pick(PAL.water, 0.4 + s * 0.08, sx, sy));
    }
    for (let i = 0; i < 12; i++) { // 波光：一長一短的亮線（只有 1 個像素粗），下方一點深色
      const N = 96 * R, len = (3 + (hash2(i, 0, 8) * 5 | 0)) * R, x0 = ((hash2(i, 1, 8) * 96 | 0) + Math.round(Math.sin(ph + i) * 2)) * R, y0 = (hash2(i, 2, 8) * 96 | 0) * R, on = (f + i) % 4 !== 0;
      if (!on) continue;
      for (let k = 0; k < len; k++) { const x = (x0 + k + N) % N; a.px(x, y0, PAL.water[k === 0 || k === len - 1 ? 4 : 5]); a.px(x, (y0 + 1) % N, PAL.water[2]); }
      if (len > 4 * R) for (let k = R; k < len - 2 * R; k++) a.px((x0 + k + 2 * R + N) % N, (y0 + 3 * R) % N, PAL.water[4]);
    }
    return G.hd(a.canvas(), R);
  });

  // ───────────── 會動的熔岩 ─────────────
  // 橘紅色的熔岩慢慢翻動，上面漂著一塊塊黑色的冷硬殼，硬殼的縫裡透出亮黃色；四格動畫循環，96 點無縫拼接
  const LAVA_R = ramp('#e0501a', 6, 0.5);
  const LAVA = G.lavaTex = [0, 1, 2, 3].map(f => {
    const a = new Art(96 * R, 96 * R), T2 = Math.PI * 2, ph = f * Math.PI / 2;
    for (let sy = 0; sy < 96 * R; sy++) for (let sx = 0; sx < 96 * R; sx++) { const x = sx / R, y = sy / R; // 公式用美術單位算，一點一點用 R 倍密度畫
      const s = Math.sin(T2 * (x / 96 + y / 48) + ph) * 0.5 + Math.sin(T2 * (2 * x / 96 - y / 96) - ph) * 0.3 + Math.sin(T2 * (3 * x / 96 + 2 * y / 96) + ph * 2) * 0.2;
      const c = Math.sin(T2 * 3 * x / 96 + ph * 0.25 + Math.sin(T2 * y / 48) * 1.3) * Math.sin(T2 * 3 * y / 96 - ph * 0.25 + Math.sin(T2 * x / 96) * 1.6);
      const n = c + Math.sin(T2 * (5 * x / 96 + 2 * y / 96) + ph * 0.5) * Math.sin(T2 * (7 * y / 96 - 3 * x / 96)) * 0.2; // 硬殼的邊緣不要太圓（也是週期函數，拼接才不會有接縫）
      if (n > 0.74) a.px(sx, sy, n > 0.84 ? [58, 26, 26] : [84, 32, 26]);  // 冷掉的硬殼（小塊、不規則）
      else if (n > 0.6) a.px(sx, sy, [150, 44, 18]);                        // 硬殼邊緣：暗紅
      else a.px(sx, sy, pick(LAVA_R, 0.5 + s * 0.24 + (n > 0.45 ? 0.32 : 0), sx, sy)); // 靠近硬殼的地方最亮（黃色的裂縫）
    }
    return G.hd(a.canvas(), R);
  });
  // ───────────── 會動的毒沼 ─────────────
  // 混濁的墨綠色毒水慢慢翻動，上面漂著一片片紫色的油光、黃綠色的浮渣；四格動畫循環，96 點無縫拼接
  const POISON_R = ramp('#3e5a2a', 6, 0.34), POISON_P = ramp('#5a3a6a', 5, 0.3);
  const POISON = [0, 1, 2, 3].map(f => {
    const a = new Art(96 * R, 96 * R), T2 = Math.PI * 2, ph = f * Math.PI / 2;
    for (let sy = 0; sy < 96 * R; sy++) for (let sx = 0; sx < 96 * R; sx++) { const x = sx / R, y = sy / R; // 公式用美術單位算，一點一點用 R 倍密度畫
      const s = Math.sin(T2 * (x / 96 + y / 48) + ph * 0.5) * 0.5 + Math.sin(T2 * (2 * x / 96 - y / 96) - ph * 0.5) * 0.3;
      const wx = x + Math.sin(T2 * (y / 48) + ph * 0.5) * 7 + Math.sin(T2 * (x / 32 + y / 96)) * 4, wy = y + Math.sin(T2 * (x / 48) - ph * 0.5) * 6 + Math.sin(T2 * (y / 32 - x / 96) + 1) * 4;
      const n = Math.sin(T2 * (wx / 96 + wy / 48)) + Math.sin(T2 * (wx / 48 - wy / 96) + 2) * 0.8, bd = Math.abs((n * 1.7 + 9) % 1 - 0.5); // 一圈圈被攪開的油光
      if (n > 0.95) a.px(sx, sy, pick(POISON_P, 0.3 + (n - 0.95) * 0.7 + (bd < 0.07 ? 0.4 : 0), sx, sy)); // 紫色的油膜
      else a.px(sx, sy, pick(POISON_R, 0.34 + s * 0.12 + (bd < 0.06 ? 0.3 : bd < 0.12 ? 0.14 : 0) + (n < -1.1 ? 0.16 : 0), sx, sy));
    }
    for (let i = 0; i < 9; i++) { // 冒上來的泡泡：從小變大，破掉剩一圈
      const cx = hash2(i, 1, 9) * 96 * R, cy = hash2(i, 2, 9) * 96 * R, g = (f + i) % 4, rr = [1.5, 2.5, 3.5, 4.5][g], N = 96 * R; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const d = Math.hypot(x, y * 1.2); if (d > rr || (g === 3 && d < rr - 1.2)) continue; a.px((cx + x + N) % N | 0, (cy + y + N) % N | 0, g === 3 ? [150, 190, 80] : x + y < -1 ? [226, 240, 150] : d > rr - 1 ? [70, 100, 40] : [156, 196, 84]); }
    }
    return G.hd(a.canvas(), R);
  });

  // ───────────── 物件圖 ─────────────
  // 物件都用 2 倍密度畫（HArt）：座標照舊用美術單位（可以有 .5），內部每個美術單位有 2×2 個像素，
  // 所以形狀邊緣更圓滑、紋理更細，描邊也只有一個真正的像素粗；畫面上的大小和錨點跟以前一樣
  const SPR = {};
  function once(key, fn) { return SPR[key] || (SPR[key] = fn()); }
  const HD = 2, fl = Math.floor;
  function HArt(w, h) { this.w = w; this.h = h; this.a = new Art(w * HD, h * HD); this.W = w * HD; this.H = h * HD; this.d = this.a.d; }
  const HP = HArt.prototype;
  const hclip = o => o && o.clip ? Object.assign({}, o, { clip: (X, Y) => o.clip((X + 0.5) / HD, (Y + 0.5) / HD) }) : o; // clip 收到的是像素中心的美術單位座標
  HP.px = function (x, y, c, al) { const X = fl(x) * HD, Y = fl(y) * HD; for (let j = 0; j < HD; j++) for (let i = 0; i < HD; i++) this.a.px(X + i, Y + j, c, al); return this; }; // 一整個美術單位
  HP.dot = function (x, y, c, al) { this.a.px(fl(x * HD), fl(y * HD), c, al); return this; };  // 半個美術單位（一個真正的像素）
  HP.P = function (X, Y, c, al) { this.a.px(X, Y, c, al); return this; };                       // 直接用像素座標
  HP.has = function (x, y) { return this.a.has(fl(x * HD), fl(y * HD)); };
  HP.hasP = function (X, Y) { return this.a.has(X, Y); };
  HP.ball = function (cx, cy, rx, ry, R, o) { this.a.ball(cx * HD, cy * HD, rx * HD, ry * HD, R, hclip(o)); return this; };
  HP.slab = function (x, y, w, h, R, o) { this.a.slab(Math.round(x * HD), Math.round(y * HD), Math.round(w * HD), Math.round(h * HD), R, hclip(o)); return this; };
  HP.rect = function (x, y, w, h, c) { this.a.rect(Math.round(x * HD), Math.round(y * HD), Math.round(w * HD), Math.round(h * HD), c); return this; };
  HP.line = function (x0, y0, x1, y1, c) { this.a.line(x0 * HD, y0 * HD, x1 * HD, y1 * HD, c); return this; }; // 細線（一個真正的像素粗）
  HP.outline = function (k) { this.a.outline(k); return this; };
  HP.seams = function (k) { this.a.seams(k); return this; };
  HP.canvas = function () { return G.hd(this.a.canvas(), HD); };
  HP.each = function (fn) { for (let Y = 0; Y < this.H; Y++) for (let X = 0; X < this.W; X++) fn(X, Y, (X + 0.5) / HD, (Y + 0.5) / HD); return this; }; // fn(像素X, 像素Y, 美術x, 美術y)
  // 最近的「小簇」中心（每 s 個像素一格、格子裡的中心位置抖動）：回傳 [到中心的向量 dx, dy（以 s 為單位）, 距離]，用來畫葉簇、鬃毛捲
  function cellOf(X, Y, s, seed) {
    const gx = fl(X / s), gy = fl(Y / s); let best = 9, bx = 0, by = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = gx + i, cy = gy + j, px = (cx + 0.15 + hash2(cx, cy, seed) * 0.7) * s, py = (cy + 0.15 + hash2(cx, cy, seed + 1) * 0.7) * s;
      const dx = (X + 0.5 - px) / s, dy = (Y + 0.5 - py) / s, d = dx * dx + dy * dy; if (d < best) { best = d; bx = dx; by = dy; }
    }
    return [bx, by, Math.sqrt(best)];
  }
  // 葉叢：好幾團橢圓（後面的先畫），整團依光線（左上前方）上色；表面再分成一小簇一小簇的葉子，每簇左上亮、簇與簇之間的縫暗，外緣跟著葉簇凹凸
  const LV = (() => { const v = [-0.5, -0.72, 0.48], n = Math.hypot(...v); return v.map(q => q / n); })();
  function foliage(a, clumps, L, seed, o) {
    o = o || {}; const s = o.cell || 7, A = a.a;
    for (const [cx, cy, rx, ry, lift] of clumps) {
      const X0 = fl((cx - rx - 1) * HD), X1 = Math.ceil((cx + rx + 1) * HD), Y0 = fl((cy - ry - 1) * HD), Y1 = Math.ceil((cy + ry + 1) * HD);
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
        const u = ((X + 0.5) / HD - cx) / rx, v = ((Y + 0.5) / HD - cy) / ry, r2 = u * u + v * v; if (r2 > 1.3) continue;
        const [dx, dy, d] = cellOf(X, Y, s, seed);
        if (r2 > 1 + (0.45 - d) * 0.6) continue;
        const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, r2)));
        let b = (u * LV[0] + v * LV[1] + nz * LV[2]) * 0.5 + 0.38 + (lift || 0);
        b += (-dx - dy) * 0.36 - (d > 0.55 ? 0.2 : 0) + (hash2(X, Y, seed + 5) - 0.5) * 0.04;
        A.px(X, Y, pick(L, b, X, Y));
      }
    }
  }
  // 裂紋：深色細線，右下跟一條亮線（像刻進去的）
  function crackLine(a, pts, D, Lt) { for (let i = 0; i < pts.length - 1; i++) { a.line(pts[i][0] + 0.5, pts[i][1] + 0.5, pts[i + 1][0] + 0.5, pts[i + 1][1] + 0.5, Lt); a.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], D); } }
  const WHITE = rgb('#ffffff'), MOSS = ramp('#5a8a3a', 4, 0.34);
  function moss(a, r, n, x0, x1, y0, y1) { // 青苔：小小一撮，亮綠在上、深綠在下
    for (let i = 0; i < n; i++) {
      const X = fl((x0 + r() * (x1 - x0)) * HD), Y = fl((y0 + r() * (y1 - y0)) * HD); if (!a.hasP(X, Y) || !a.hasP(X + 2, Y + 1)) continue;
      a.P(X, Y, MOSS[3]).P(X + 1, Y, MOSS[2]).P(X - 1, Y + 1, MOSS[2]).P(X, Y + 1, MOSS[1]).P(X + 1, Y + 1, MOSS[1]).P(X + 2, Y + 1, MOSS[0]);
    }
  }
  // 積雪的松樹 40x64：五層三角形的枝葉，每層上半部蓋著雪；枝葉有一道道往外下垂的針葉紋，下緣參差不齊
  function pine(seed) {
    const a = new HArt(40, 64), cx = 20, base = 62;
    a.each((X, Y, x, y) => { if (y < base - 8 || y > base + 0.5 || Math.abs(x - cx) > 2) return; a.P(X, Y, pick(PAL.trunk, 0.78 - (x - cx + 2) / 4 * 0.6 - (hash2(X, Y >> 2, seed) < 0.15 ? 0.2 : 0), X, Y)); });
    for (const [by, hw, h] of [[base - 6, 17, 14], [base - 17, 14, 13], [base - 28, 11, 12], [base - 38, 8, 11], [base - 47, 5, 9]]) {
      for (let J = 0; J < h * HD; J++) {
        const jj = J / HD, Y = by * HD + 1 - J, w = hw * (1 - jj / h) + 1;
        for (let X = Math.round((cx - w) * HD); X <= Math.round((cx + w) * HD); X++) {
          const x = (X + 0.5) / HD, e = (x - cx) / w;
          if (J < 3 && hash2(X, by, seed + 3) < [0.55, 0.3, 0.12][J]) continue; // 下緣一根根針葉
          const snowLine = h * 0.5 + Math.sin(x * 0.9 + seed + by) * 1.6;
          if (jj >= snowLine) a.P(X, Y, pick(SNOWC, 0.82 - e * 0.35 - (jj < snowLine + 0.6 ? 0.3 : 0) + (hash2(X, Y, seed + 4) < 0.04 ? 0.3 : 0), X, Y));
          else {
            const needle = (((e < 0 ? X + Y : X - Y) & 3) === 0) && hash2(X, Y >> 1, seed + 6) < 0.8;
            a.P(X, Y, pick(PINE, 0.55 - e * 0.28 - (jj < 1 ? 0.22 : 0) + (hash2(X, Y, seed) - 0.5) * 0.12 - (needle ? 0.14 : 0), X, Y));
          }
        }
      }
    }
    a.seams(0.8);
    return a.outline().canvas();
  }
  // 大冰塊 24x30：半透明的冰藍色方塊，頂面亮、正面有斜斜的反光、一道裂紋和幾顆小氣泡
  function iceBlock() {
    const a = new HArt(24, 30);
    a.slab(1, 9, 22, 20, ICEC, { gx: 0.35, gy: 0.3, lift: -0.06 }); a.slab(1, 3, 22, 6.5, ICEC, { lift: 0.28, gy: 0.2 });
    a.rect(1, 9, 22, 0.5, ICEC[5]); a.rect(1, 3, 22, 0.5, ICEC[5]);
    a.line(3.5, 26, 13, 11.5, ICEC[5]); a.line(3, 26, 12.5, 11.5, WHITE); a.line(7.5, 26, 11, 20.5, ICEC[5]);
    crackLine(a, [[16, 12], [19, 19], [17, 24]], ICEC[1], ICEC[4]); a.line(19, 19, 21, 21, ICEC[1]);
    for (const [x, y] of [[6, 14], [9.5, 20], [14, 23], [18, 6], [11, 16]]) a.dot(x, y, ICEC[5]);
    a.dot(6, 5, WHITE).dot(6.5, 5, WHITE).dot(7, 5, WHITE).dot(6.5, 5.5, WHITE);
    return a.outline(0.35).canvas();
  }
  // 冰面 24x24：淡冰藍、斜斜的反光；旁邊不是冰面的那一側，上緣一圈白邊、下緣暗邊
  const ICES = [[104, 164, 212], [132, 192, 230], [156, 212, 240], [176, 224, 246], [196, 234, 250], [218, 244, 253], [240, 251, 255], [255, 255, 255]];
  function iceTile(mask, tx, ty) { // tx、ty：八格一輪的位置，裂紋和反光一格接一格連過去
    const a = new HArt(AT, AT), E = AT * HD, Q = TEX.ice || (TEX.ice = cellTex(4, 96, 1, 111)), v = (tx * 3 + ty) % 3;
    a.each((X, Y, x, y) => {
      const sx = tx * AT * 2 + x * 2, sy = ty * AT * 2 + y * 2, n = vnoise(sx / 44, sy / 36, 112), q = (fl(sy) % Q.H) * Q.W + fl(sx) % Q.W, gl = (sx + sy) % 128;
      let c = pick(ICES, Q.id[q] < 0 && n > 0.42 ? 0.92 : 0.46 + (n - 0.5) * 0.34 + (gl < 5 && n > 0.5 ? 0.3 : gl > 9 && gl < 11 && n > 0.5 ? 0.2 : 0), X, Y); // 冰底下深淺不一、一道道白色裂紋、斜斜的反光
      if (hash2(X, Y, 30 + v) < 0.004) c = [255, 255, 255];
      if ((mask & 1) && Y < 4) c = Y === 0 ? [250, 254, 255] : Y === 1 ? [236, 248, 255] : [214, 240, 252];
      if ((mask & 2) && Y >= E - 4) c = Y >= E - 1 ? ICEC[0] : Y >= E - 2 ? ICEC[1] : ICEC[2];
      if ((mask & 4) && X < 2) c = X ? [226, 246, 255] : [240, 251, 255]; if ((mask & 8) && X >= E - 2) c = X === E - 1 ? ICEC[0] : ICEC[1];
      a.P(X, Y, c, 235);
    });
    return a.canvas();
  }
  // 有裂縫的大石頭（霹靂彈炸得開）：比一般石頭大、顏色偏黃，正面一道明顯的閃電形裂縫
  function crackRock() {
    const a = new HArt(30, 27), R = ramp('#a89a80', 6, 0.42);
    a.ball(15, 15, 13, 11, R, { noise: 0.1, seed: 9 }); a.ball(10, 9, 7, 5.5, R, { lift: 0.12, noise: 0.08, seed: 4 });
    const D = R[0], Lt = R[4];
    for (const [x0, y0, x1, y1] of [[15, 4, 12, 10], [12, 10, 17, 15], [17, 15, 13, 21], [13, 21, 15, 25], [17, 15, 23, 17], [12, 10, 6, 12]]) { a.line(x0 + 1, y0, x1 + 1, y1, Lt); a.line(x0, y0, x1, y1, D); a.line(x0 + 0.5, y0, x1 + 0.5, y1, D); }
    for (const [x, y] of [[20, 6], [8, 18], [24, 21], [19, 23]]) { a.dot(x, y, D); a.dot(x + 0.5, y + 0.5, D); a.dot(x + 0.5, y, Lt); }
    return a.outline().canvas();
  }
  // 機關開關：石柱上嵌一顆寶珠。還沒打是藍色，打過變成金色發亮
  function switchPost(on) {
    const a = new HArt(20, 32), R = ramp('#8a8c98', 5, 0.4), O = on ? ramp('#e8b830', 5, 0.4) : ramp('#3a7ad0', 5, 0.42);
    a.slab(5, 14, 10, 15, R, { gx: 0.5, gy: 0.15, noise: 0.06, seed: 3 }); a.slab(3, 27, 14, 4, R, { gx: 0.4 }); a.slab(4, 12, 12, 3, R, { lift: 0.15 });
    a.rect(3, 27, 14, 0.5, R[4]); a.rect(4, 12, 12, 0.5, R[4]); a.rect(5, 14.5, 10, 0.5, R[1]);
    a.rect(5, 20, 10, 0.5, R[0]); a.rect(5, 20.5, 10, 0.5, R[3]);                       // 刻線
    for (const [dx, dy] of [[0, -1.5], [-1.5, 0], [1.5, 0], [0, 1.5], [-0.5, -1], [0.5, -1], [-1, -0.5], [1, -0.5], [-1, 0.5], [1, 0.5], [-0.5, 1], [0.5, 1]]) a.dot(10 + dx, 23.5 + dy, R[1]); // 菱形的刻紋
    a.slab(4.5, 9, 1.5, 4, R, { lift: 0.1 }); a.slab(14, 9, 1.5, 4, R, { lift: -0.1 });  // 托住寶珠的兩根石爪
    a.ball(10, 7, 5.6, 5.6, O, { lift: 0.18 });
    a.dot(8, 4, WHITE).dot(7.5, 4.5, WHITE).dot(8.5, 4, WHITE).dot(7.5, 5, O[4]).dot(12.5, 9.5, O[4]);
    return a.outline().canvas();
  }
  function lantern() {
    const a = new HArt(20, 44);
    a.slab(5, 40, 8, 3, PAL.plaza); a.rect(5, 40, 8, 0.5, PAL.plaza[4]);
    a.slab(8, 8, 2, 33, PAL.beam, { gx: 0.8, gy: 0.1 }); a.rect(8, 8, 0.5, 33, PAL.beam[3]);
    a.slab(8, 7, 9, 2, PAL.beam, { gy: 0.6 }); a.rect(8, 7, 9, 0.5, PAL.beam[3]); a.rect(15, 9, 0.5, 1, PAL.beam[0]);
    a.slab(12, 10, 6, 2, PAL.gold); a.rect(12, 10, 6, 0.5, PAL.gold[3]);
    a.ball(15, 17, 4.6, 6, PAL.red, { lift: 0.22 });
    for (const k of [-2.6, 0, 2.6]) for (let y = 11.5; y <= 22.5; y += 0.5) { const q = 1 - ((y - 17) / 6) ** 2; if (q > 0) a.dot(15 + k * Math.sqrt(q), y, PAL.red[1]); } // 燈籠的竹骨
    a.slab(12, 22, 6, 2, PAL.gold); a.rect(12, 22, 6, 0.5, PAL.gold[3]);
    a.rect(15, 24, 0.5, 3, PAL.gold[2]); a.rect(14.5, 26.5, 1.5, 1, PAL.gold[1]); a.rect(14.5, 27.5, 1.5, 1.5, PAL.red[2]); // 流蘇
    return a.outline().canvas();
  }
  function fence() {
    const a = new HArt(26, 24), r = G.rng(5);
    for (const y of [10, 16]) {
      a.slab(0, y, 26, 3, PAL.wood, { gy: 0.5, noise: 0.05, seed: y }); a.rect(0, y, 26, 0.5, PAL.wood[4]);
      for (let i = 0; i < 4; i++) { const x = r() * 22; a.line(x, y + 1.5, x + 2 + r() * 2, y + 1.5, PAL.wood[1]); } // 木紋
    }
    for (const x of [2, 20]) {
      a.slab(x, 4, 4, 18, PAL.wood, { gx: 0.5, lift: -0.05 }); a.rect(x + 0.5, 3, 3, 1, PAL.wood[3]); a.rect(x + 1, 2.5, 2, 0.5, PAL.wood[3]); a.rect(x, 4, 0.5, 18, PAL.wood[4]);
      a.line(x + 1.5, 6, x + 1.5, 9, PAL.wood[1]); a.line(x + 2.5, 14, x + 2.5, 20, PAL.wood[1]);
      for (const y of [11.5, 17.5]) a.dot(x + 2, y, PAL.rock[0]).dot(x + 1.5, y - 0.5, PAL.rock[3]); // 釘子
    }
    return a.outline().canvas();
  }
  function grave(v) {
    const a = new HArt(22, 26), r = G.rng(31 + v);
    a.slab(3, 20, 16, 4, PAL.rock, { lift: -0.1 }); a.rect(3, 20, 16, 0.5, PAL.rock[4]);
    a.slab(5, 5, 12, 16, PAL.rock, { clip: (x, y) => y > 8 || Math.hypot(x - 11, y - 9) < 6.3, lift: 0.08, noise: 0.08, seed: 5 + v });
    for (let y = 9; y < 18; y += 3) { a.rect(8, y, v ? 6 : 5, 0.5, PAL.rock[0]); a.rect(8, y + 0.5, v ? 6 : 5, 0.5, PAL.rock[3]); } // 刻字
    if (v) crackLine(a, [[15, 6], [14, 9], [15.5, 12]], PAL.rock[0], PAL.rock[3]);
    moss(a, r, 4, 5, 17, 16, 21);
    return a.outline().canvas();
  }
  function lion(face) {
    const a = new HArt(30, 34), R = PAL.lion;
    a.slab(2, 24, 26, 8, R, { lift: -0.12, noise: 0.05, seed: 2 }); a.rect(2, 24, 26, 0.5, R[4]); a.rect(2, 24.5, 26, 0.5, R[3]); a.rect(2, 28, 26, 0.5, R[1]);
    a.ball(15, 20, 9, 6, R, { lift: -0.05 }); a.ball(8, 23, 3, 3, R); a.ball(22, 23, 3, 3, R);
    for (const px of [8, 22]) for (const k of [-1, 0.5]) a.line(px + k, 24.5, px + k, 25.5, R[0]); // 腳爪
    a.ball(15, 11, 9, 8, R, { lift: 0.02, noise: 0.12, seed: 4 }); // 鬃毛：一圈一圈的捲毛
    a.each((X, Y, x, y) => {
      if (((x - 15) / 9) ** 2 + ((y - 11) / 8) ** 2 > 1 || ((x - 15 - face) / 5.6) ** 2 + ((y - 12) / 5) ** 2 < 1.15) return;
      const [dx, dy, d] = cellOf(X, Y, 5, 77); if (d > 0.5) a.P(X, Y, R[1]); else if (-dx - dy > 0.38) a.P(X, Y, R[4]);
    });
    a.ball(15 + face, 12, 5.6, 5, R, { lift: 0.14 });
    for (const s of [-1, 1]) a.ball(15 + s * 7, 4, 2.2, 2, R, { lift: 0.1 });
    for (const ex of [12.5, 16.5]) { a.rect(ex + face, 11, 1, 1, rgb('#e83a2e')); a.dot(ex + face, 11, rgb('#ffa090')); a.rect(ex - 0.5 + face, 10, 2, 0.5, R[0]); } // 眼睛和眉
    a.rect(14 + face, 13, 2, 1, R[1]); a.rect(14 + face, 13, 2, 0.5, R[3]);  // 鼻子
    a.rect(13 + face, 15, 5, 1, R[0]); a.rect(14 + face, 16, 0.5, 1, WHITE); a.rect(16.5 + face, 16, 0.5, 1, WHITE); // 嘴巴和獠牙
    a.seams(0.8); return a.outline().canvas();
  }
  function bamboo(seed) {
    // 一叢三根竹子：竹竿左亮右暗、竹節一圈暗一圈亮、節的地方稍微凸出來；上半部長出一簇簇斜垂的細長竹葉（後面的葉子暗、前面的亮）
    const a = new HArt(36, 78), r = G.rng(seed), Bm = PAL.bamboo, base = 76;
    const st = [0, 1, 2].map(k => ({ x: 5 + k * 10 + (r() * 3 | 0), top: 6 + (r() * 16 | 0), lean: (r() - 0.5) * 0.06 }));
    const leaf = (x0, y0, dir, len, slope, R, lv) => {
      for (let T = 0; T <= len * HD; T++) {
        const t = T / HD, X = fl((x0 + dir * t) * HD), Y = fl((y0 + t * slope) * HD), w = t < 0.6 || t > len - 1.2 ? 1 : t < len * 0.5 ? 4 : t < len - 2.5 ? 3 : 2;
        for (let jj = 0; jj < w; jj++) a.P(X, Y + jj, R[Math.max(0, Math.min(R.length - 1, lv - (jj ? 1 : 0) - (jj > 1 ? 1 : 0) + (t < 1.5 ? 1 : 0)))]);
      }
    };
    const sprays = (front) => st.forEach((s, k) => {
      for (let i = 0; i < 5; i++) {
        const y = s.top + 2 + i * 6 + (r() * 3 | 0), x = s.x + 1 + Math.round((base - y) * s.lean), dir = (i + k) % 2 ? 1 : -1;
        if (front !== (i % 2 === 0)) continue;
        const L = front ? PAL.leafB : PAL.leaf, lv = front ? 4 : 2;
        leaf(x + dir * 1.5, y, dir, 7 + (r() * 4 | 0), 0.45, L, lv); leaf(x + dir * 1.5, y + 1, dir, 5 + (r() * 3 | 0), 0.9, L, lv - 1);
        if (i === 0) leaf(x + 1, y - 1, -dir, 6, 0.6, L, lv);
      }
    });
    sprays(false);
    const COL = [Bm[3], Bm[4], Bm[4], Bm[3], Bm[3], Bm[2], Bm[2], Bm[1]];
    for (const s of st) for (let Y = s.top * HD; Y <= base * HD + 1; Y++) {
      const y = Y / HD, X0 = fl((s.x + (base - y) * s.lean) * HD), node = (y - s.top) % 13;
      for (let i = 0; i < 8; i++) a.P(X0 + i, Y, node < 0.5 ? (i < 2 ? Bm[1] : Bm[0]) : node < 1 ? Bm[4] : node < 1.5 && i > 4 ? Bm[2] : COL[i]);
      if (node < 1) { a.P(X0 - 1, Y, node < 0.5 ? Bm[0] : Bm[3]); a.P(X0 + 8, Y, Bm[0]); }       // 竹節微微凸出
      if (node > 4 && node < 8 && hash2(X0, fl(y / 13), seed) < 0.5) a.P(X0 + 1, Y, WHITE);       // 竹竿上一小段反光
    }
    for (const s of st) { const X0 = fl((s.x + (base - s.top) * s.lean) * HD), Y = s.top * HD; a.P(X0 + 2, Y - 1, Bm[3]).P(X0 + 3, Y - 1, Bm[3]).P(X0 + 4, Y - 1, Bm[2]).P(X0 + 5, Y - 1, Bm[2]); }
    sprays(true);
    a.seams(0.8);
    return a.outline().canvas();
  }
  function lily(k) { // 荷葉：缺一角的圓葉子，有的開著粉紅色的花
    const Q = new G.paint.Px(34, 26), L = G.paint.R.GREEN, r = [12, 9, 14][k], cx = 16, cy = 16; for (let y = -r * 0.6; y < r * 0.6; y++) for (let x = -r; x < r; x++) { const q = (x / r) ** 2 + (y / (r * 0.6)) ** 2; if (q < 1 && !(x > 0 && Math.abs(y) < x * 0.4)) Q.set(cx + x, cy + y, G.paint.pick(L, 0.66 - x / r * 0.18 - y / r * 0.2 - (q > 0.8 ? 0.22 : 0) - (Math.abs(x) < 1 || Math.abs(y - x * 0.5) < 0.6 ? 0.1 : 0))); }
    if (k === 0) for (const [x, y, c] of [[-3, -3, 0], [3, -3, 0], [-2, -5, 0], [2, -5, 0], [0, -6, 1], [0, -3, 1], [-1, -1, 0], [1, -1, 0]]) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) Q.set(cx + x + a, cy + y + b, rgb(c ? '#fff0e0' : '#ff8aa8')); return Q.edge().cv();
  }
  function counter() {
    // 櫃台：淺色檯面＋深色正面，正面一塊內嵌的鑲板，金色收邊（一排櫃台並在一起也不會太花）
    const a = new HArt(26, 26), Gd = PAL.gold;
    a.slab(0, 9, 26, 15, PAL.red, { lift: -0.22, gx: 0.05 });
    a.slab(3.5, 12.5, 19, 9, PAL.red, { lift: -0.12, gx: 0.15 });
    a.rect(3, 12, 20, 0.5, Gd[1]); a.rect(3, 21.5, 20, 0.5, Gd[2]); a.rect(3, 12, 0.5, 10, Gd[2]); a.rect(22.5, 12, 0.5, 10, Gd[1]);
    for (const [x, y] of [[3, 12], [22.5, 12], [3, 21.5], [22.5, 21.5]]) a.dot(x, y, Gd[3]);
    a.rect(0, 23.5, 26, 0.5, PAL.red[0]);
    a.slab(0, 3, 26, 6, PAL.wood, { lift: 0.22, gx: 0.05, gy: 0.3 }); a.rect(0, 3, 26, 0.5, PAL.wood[4]); a.rect(0, 9, 26, 0.5, Gd[1]); a.rect(0, 8.5, 26, 0.5, PAL.wood[1]);
    for (const [x, y, l] of [[3, 5, 6], [12, 6.5, 8], [19, 5, 4]]) a.line(x, y, x + l, y, PAL.wood[2]);           // 檯面的木紋
    return a.outline().canvas();
  }
  function sign() {
    const a = new HArt(26, 30);
    a.slab(11, 16, 3, 13, PAL.beam, { gx: 0.7 }); a.rect(11, 16, 0.5, 13, PAL.beam[3]);
    a.slab(2, 4, 22, 14, PAL.wood, { lift: 0.12, noise: 0.05, seed: 6 }); a.rect(2, 4, 22, 0.5, PAL.wood[4]); a.rect(2, 17.5, 22, 0.5, PAL.wood[0]); a.rect(2, 10.75, 22, 0.5, PAL.wood[1]);
    const r = G.rng(8);
    for (const [y, w2] of [[7.5, 14], [13.5, 13]]) { let x = 6; while (x < 6 + w2) { const l = 1 + r() * 2.5; a.rect(x, y, Math.min(l, 6 + w2 - x), 1, PAL.beam[0]); x += l + 0.5 + r(); } } // 毛筆字
    for (const [x, y] of [[3, 5], [22.5, 5], [3, 16.5], [22.5, 16.5]]) a.dot(x, y, PAL.rock[1]);                    // 釘子
    return a.outline().canvas();
  }
  function stump() {
    const a = new HArt(20, 16);
    a.slab(4, 6, 12, 8, PAL.trunk, { gx: 0.5 }); a.ball(4.5, 13, 1.8, 1.2, PAL.trunk); a.ball(15.5, 13.2, 1.6, 1, PAL.trunk, { lift: -0.1 });
    for (const x of [6, 8.5, 11, 13.5]) a.line(x, 9, x, 13.5, PAL.trunk[0]);
    a.ball(10, 6, 6, 3, PAL.wood, { lift: 0.25 });
    a.each((X, Y, x, y) => { const q = Math.hypot((x - 10) / 6, (y - 6) / 3); if (q < 0.85 && (q * 4.5) % 1 < 0.2) a.P(X, Y, PAL.wood[1]); }); // 年輪
    a.dot(10, 6, PAL.wood[0]);
    return a.outline().canvas();
  }
  function bridgeTile(cap) {
    const a = new HArt(AT, AT);
    a.each((X, Y, x, y) => {
      const plank = y % 6, pid = fl(y / 6); let v = 0.58 + (hash2(pid, 0, 5) - 0.5) * 0.18 + (vnoise(x / 7, pid * 3, 4) - 0.5) * 0.12;
      if (plank >= 5.5) v = 0.04; else if (plank >= 5) v -= 0.3; else if (plank < 0.5) v += 0.18;
      if (Math.abs(plank - 2.7 - Math.sin(x * 0.32 + pid * 2.1) * 0.9) < 0.25) v -= 0.12;                                  // 一道彎彎的木紋
      let c = pick(PAL.wood, v, X, Y);
      if (plank >= 2.5 && plank < 3 && (Math.abs(x - 4.25) < 0.25 || Math.abs(x - 19.75) < 0.25)) c = PAL.rock[0];       // 釘子
      a.P(X, Y, c);
    });
    if (cap & 1) { a.slab(0, 0, 3, AT, PAL.beam, { gx: 0.6, gy: 0 }); a.rect(0, 0, 0.5, AT, PAL.beam[3]); }
    if (cap & 2) { a.slab(AT - 3, 0, 3, AT, PAL.beam, { gx: 0.6, gy: 0 }); a.rect(AT - 3, 0, 0.5, AT, PAL.beam[3]); a.rect(AT - 0.5, 0, 0.5, AT, PAL.beam[0]); }
    return a.canvas();
  }
  function stairs(up) {
    const a = new HArt(AT, AT); a.rect(0, 0, AT, AT, PAL.stone[0]);
    for (let i = 0; i < 4; i++) {
      const y = up ? 16 - i * 5 : 3 + i * 5, w2 = AT - 4 - i * 3, x0 = 2 + i * 1.5 | 0;
      a.slab(x0, y, w2, 4, PAL.stone, { lift: up ? 0.2 - i * 0.12 : 0.1 - i * 0.15, noise: 0.06, seed: i + 1 });
      a.rect(x0, y, w2, 0.5, PAL.stone[4]); a.rect(x0, y + 3.5, w2, 0.5, PAL.stone[0]); a.rect(x0 + w2 - 0.5, y, 0.5, 4, PAL.stone[1]);
    }
    return a.canvas();
  }
  // 升降台：一塊銅板，四角鉚釘、中間刻著一圈雷紋（充飽電時雷紋發藍光）
  function liftTile(on) {
    const a = new HArt(AT, AT), B = ramp('#a07a44', 5, 0.3), L = on ? '#8fe0ff' : '#4a3a2a';
    a.rect(0, 0, AT, AT, PAL.stone[0]); a.slab(1, 1, AT - 2, AT - 2, B, { lift: 0.12, noise: 0.05, seed: 7 });
    a.rect(1, AT - 2, AT - 2, 1, B[0]); a.rect(AT - 2, 1, 1, AT - 2, B[0]); a.rect(1, 1, AT - 2, 0.5, B[4]);
    for (const [x, y] of [[3, 3], [AT - 4.5, 3], [3, AT - 4.5], [AT - 4.5, AT - 4.5]]) { a.rect(x, y, 1.5, 1.5, B[4]); a.rect(x + 0.5, y + 1, 1, 0.5, B[0]); } // 鉚釘
    const c = AT / 2; for (const [x0, y0, w, h] of [[6, 6, AT - 12, 1], [6, AT - 7, AT - 12, 1], [6, 6, 1, AT - 12], [AT - 7, 6, 1, AT - 12]]) a.rect(x0, y0, w, h, L); // 雷紋框
    for (const [x, y] of [[c + 1, 8], [c - 1, 10.5], [c + 1, 12.5], [c - 1, 14.5]]) a.rect(x - 1, y, 2, 2, L); // 中間一道閃電
    return a.canvas();
  }
  function rug() {
    const a = new HArt(AT, AT), Gd = PAL.gold;
    for (let x = 2.5; x < 22; x += 1) { a.rect(x, 2, 0.5, 1, PAL.paper[1]); a.rect(x, 21, 0.5, 1, PAL.paper[1]); } // 流蘇
    a.slab(2, 3, 20, 18, PAL.red, { lift: 0.05, noise: 0.04, seed: 3 });
    a.rect(4, 5, 16, 0.5, Gd[2]); a.rect(4, 18.5, 16, 0.5, Gd[2]); a.rect(4, 5, 0.5, 14, Gd[2]); a.rect(19.5, 5, 0.5, 14, Gd[2]);
    a.rect(5, 6, 14, 0.5, Gd[1]); a.rect(5, 17.5, 14, 0.5, Gd[1]); a.rect(5, 6, 0.5, 12, Gd[1]); a.rect(18.5, 6, 0.5, 12, Gd[1]);
    for (let k = 0; k <= 4; k += 0.5) { a.dot(11.5 - k, 8 + k, Gd[3]); a.dot(12 + k, 8 + k, Gd[3]); a.dot(11.5 - k, 15.5 - k, Gd[3]); a.dot(12 + k, 15.5 - k, Gd[3]); }
    a.rect(11.5, 11.5, 1, 1, Gd[2]); a.dot(11.5, 11.5, Gd[3]);
    return a.canvas();
  }
  // 刀光（月牙斬）：依方向畫一道弧
  // 旋轉斬的月牙：16 個角度預先畫好。月牙頭（angle 方向）最粗，往後收細成尾巴；尾巴漸淡
  // 小龍女：外緣白、中間青、內緣藍；悟空：外緣白、中間金、內緣橘，而且半徑大一點（棍子比劍長）
  const crescents = (C1, C2, R) => Array.from({ length: 16 }, (_, i) => {
    const a = new Art(64, 64), head = i / 16 * Math.PI * 2, span = 1.7, c = 32;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const dx = x + 0.5 - c, dy = y + 0.5 - c, r = Math.hypot(dx, dy);
      let d = Math.atan2(dy, dx) - head; d = ((d % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI; // -π..π
      if (d < -0.12 || d > span) continue;                       // 逆時針轉，尾巴在角度較大的那一側
      const u = Math.max(0, d) / span, th = d < 0 ? 5.5 * (1 - (-d / 0.12) ** 2) : 6.5 * Math.pow(1 - u, 0.8);
      if (r > R || r < R - th) continue;
      const k = (R - r) / Math.max(1, th), al = Math.round(255 * (1 - u * 0.75));
      a.px(x, y, rgb(k < 0.22 ? '#ffffff' : k < 0.6 ? C1 : C2), al);
    }
    return a.canvas();
  });
  const CRESCENT = [crescents('#ffe066', '#ff9a20', 29), crescents('#8af4ff', '#3aa8e8', 26)]; // 依角色：0 悟空、1 小龍女
  // 小龍女的光點：白心、青身、藍邊的四芒星；兩格交替（十字長芒／斜向短芒）看起來一閃一閃
  const LIGHT_SHOT = [0, 1].map(f => {
    const a = new Art(22, 22), c = 10.5;
    for (let y = 0; y < 22; y++) for (let x = 0; x < 22; x++) {
      let dx = x + 0.5 - c - 0.5, dy = y + 0.5 - c - 0.5; if (f) { const r = (dx + dy) / Math.SQRT2, s = (dx - dy) / Math.SQRT2; dx = r; dy = s; }
      const ax = Math.abs(dx), ay = Math.abs(dy), L = f ? 7 : 10.5;
      const core = 1 - (ax + ay) / 4.6, arm = Math.max(1 - ay / 1.4 - ax / L, 1 - ax / 1.4 - ay / L), k = Math.max(core * 1.5, arm);
      if (k <= 0.06) continue;
      a.px(x, y, rgb(k > 0.8 ? '#ffffff' : k > 0.45 ? '#9af6ff' : '#3aa8e8'), Math.round(255 * Math.min(1, k * 1.9)));
    }
    return a.canvas();
  });
  // 悟空的飛行月牙：凸面朝前的白色月牙，內緣帶金色；依上下左右 4 個方向各畫一張
  const CRESCENT_SHOT = [0, 1, 2, 3].map(dir => {
    const a = new Art(26, 26);
    for (let j = 0; j < 26; j++) for (let i = 0; i < 26; i++) {
      const u = i - 12.5, v = j - 12.5; let p, q;
      if (dir === 3) { p = u; q = v; } else if (dir === 2) { p = -u; q = v; } else if (dir === 0) { p = v; q = u; } else { p = -v; q = u; }
      const d1 = Math.hypot(p + 2, q), d2 = Math.hypot(p + 7.5, q * 0.92);
      if (d1 > 11 || d2 <= 11) continue;
      a.px(i, j, rgb(d1 > 9.6 ? '#ffffff' : d2 > 12.6 ? '#fff6cf' : '#ffd23a')); // 外緣白、中間淡黃、內緣金
    }
    return a.outline(0.55).canvas();
  });
  // 集氣的光點：未集滿是小小的閃光，集滿後變大、外圈多一圈光環；兩格交替閃爍
  // 依角色：0 悟空（棍尖的金光）、1 小龍女（手前的青光）
  const GLOW = [['#ffe066', '#ff9a20'], ['#8af4ff', '#3aa8e8']].map(([C1, C2]) => [0, 1].map(full => [0, 1].map(f => {
    const a = new Art(15, 15), c = 7, W = rgb('#ffffff'), C = rgb(C1), B = rgb(C2);
    if (f === 0) { const L = full ? 6 : 4; for (let k = -L; k <= L; k++) { const col = Math.abs(k) < 2 ? W : Math.abs(k) < L - 1 ? C : B; a.px(c + k, c, col); a.px(c, c + k, col); } }
    else { const r0 = full ? 4.5 : 3; for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) { const r = Math.hypot(x - c, y - c); if (Math.abs(r - r0) < 0.7) a.px(x, y, C); } }
    a.px(c, c, W); a.px(c - 1, c, W); a.px(c + 1, c, W); a.px(c, c - 1, W); a.px(c, c + 1, W);
    if (full) for (const [sx, sy] of [[2, 2], [12, 3], [3, 12], [12, 11]]) if ((sx + f) & 1) a.px(sx, sy, W);
    return a.canvas();
  })));
  const SLASH = [0, 1, 2, 3].map(dir => {
    const a = new Art(40, 40);
    for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) {
      const u = i - 19.5, v = j - 19.5; let p, q;
      if (dir === 3) { p = u; q = v; } else if (dir === 2) { p = -u; q = v; } else if (dir === 0) { p = v; q = u; } else { p = -v; q = u; }
      const d1 = Math.hypot(p + 6, q), d2 = Math.hypot(p + 14, q);
      if (d1 <= 18 && d2 > 19 && p > -3) a.px(i, j, rgb(d1 > 16 ? '#fffbe0' : d1 > 12.5 ? '#ffe066' : '#ffb020'));
    }
    return a.canvas();
  });

  // 燒焦的枯樹 36x48（赤焰谷）：焦黑的樹幹往上分岔，樹皮裂開透出一點紅光，枝頭還有一點餘燼
  const CHAR = ramp('#3e2c2a', 5, 0.3);
  function deadTree(seed) {
    const a = new HArt(36, 48), r = G.rng(seed);
    a.each((X, Y, x, y) => {
      if (y < 16 || y >= 47) return;
      const w = 3 + (y > 40 ? (y - 40) * 0.6 : 0) + Math.sin(y * 0.7 + seed) * 0.2; if (x < 18 - w || x > 18 + w) return;
      let c = pick(CHAR, 0.72 - (x - 18 + w) / (w * 2) * 0.5 + (hash2(X, Y >> 1, seed) - 0.5) * 0.12 - (hash2(X, Y >> 2, seed + 3) < 0.12 ? 0.25 : 0), X, Y);
      if (hash2(X >> 1, Y >> 2, seed + 9) < 0.025 && Math.abs(x - 18) < w - 1) c = rgb(hash2(X, Y, 4) < 0.5 ? '#ff6a1a' : '#c83a14'); // 裂縫裡的餘火
      a.P(X, Y, c);
    });
    const branch = (x, y, ang, len, th) => {
      for (let T = 0; T <= len * HD; T++) {
        const t = T / HD, bx = x + Math.cos(ang) * t, by = y - Math.sin(ang) * t, tt = Math.max(0.5, th * (1 - t / len * 0.5));
        for (let k = 0; k < tt; k += 0.5) a.dot(bx + k * Math.sin(ang), by + k * Math.cos(ang) * 0.5, CHAR[k < 0.5 ? 2 : k + 0.5 >= tt ? 0 : 1]);
      }
      return [x + Math.cos(ang) * len, y - Math.sin(ang) * len];
    };
    for (const [ang, len, y0] of [[1.2, 14, 18], [2.1, 12, 22], [0.6, 10, 26], [2.6, 8, 30]]) {
      const [ex, ey] = branch(18, y0, ang + (r() - 0.5) * 0.3, len, 2), sub = branch(ex, ey, ang + (r() < 0.5 ? 0.5 : -0.5), 5, 1);
      if (r() < 0.6) a.dot(sub[0], sub[1], rgb('#ff8a2a')).dot(sub[0] + 0.5, sub[1], rgb('#ffd060')).dot(sub[0], sub[1] + 0.5, rgb('#c84a1a'));
    }
    return a.outline(0.3).canvas();
  }
  // 木柵 24x30：一排削尖的木樁（削過的尖端顏色比較淺），中間兩道扭成一股的麻繩綁住
  function barricade() {
    const a = new HArt(24, 30);
    for (const [x, top] of [[1, 6], [6, 3], [11, 5], [16, 2], [20, 6]]) {
      for (let Y = top * HD; Y < 29 * HD; Y++) for (let I = 0; I < 4 * HD; I++) {
        const y = Y / HD, i = (I + 0.5) / HD, cut = top + 3 - y;
        if (cut > 0 && (i < cut * 0.7 || i > 4 - cut * 0.7)) continue;
        let v = 0.75 - i * 0.16 + (hash2(x, fl(y), 9) - 0.5) * 0.1 + (cut > 0 ? 0.12 : 0);
        if (hash2(I + x * 7, Y >> 2, 11) < 0.1) v -= 0.15;
        a.P(x * HD + I, Y, pick(PAL.wood, v, x * HD + I, Y));
      }
    }
    for (const y of [12, 22]) for (let X = 0; X < a.W; X++) {
      for (let k = 0; k < 2; k++) a.P(X, y * HD + k, PAL.paper[((X + k) >> 1) & 1 ? 1 : 2]);
      a.P(X, y * HD + 2, PAL.beam[1]);
    }
    return a.outline(0.3).canvas();
  }

  // ───────────── 地圖快取 ─────────────
  const maps = {}, mapLRU = []; // 2 倍密度的地面圖很佔記憶體：最多留最近去過的 4 張地圖，其他的下次進去再重畫
  // ── 河底水府的圖塊 ──
  // 地板：青綠色的水底石板，上面一片片被水沖來的細沙；牆：深青色、長著一塊塊青苔，牆腳往下垂著海藻
  // 靠著上面那道牆的地方長海藻和珊瑚，地上零星散著貝殼、海星和小石子（都畫進地面的圖裡，不擋路）
  const STAMP = {
    shell: { m: ['..aba..', '.abcba.', 'abcbcba', '.bcbcb.', '..ddd..'], c: { a: [244, 206, 196], b: [222, 162, 150], c: [255, 236, 226], d: [160, 112, 104] } },
    star: { m: ['...a...', '..aba..', 'aabcbaa', '.abbba.', '.ab.ba.', '.a...a.'], c: { a: [214, 96, 52], b: [246, 146, 70], c: [255, 214, 140] } },
    coral: { m: ['a..a..a', 'b.ab.ab', 'bb.b.bb', '.bbbbb.', '..bbb..', '...b...', '..cbc..'], c: { a: [255, 196, 186], b: [226, 92, 112], c: [140, 56, 78] } },
    coral2: { m: ['.a...a.', '.b.a.b.', 'ab.b.ba', '.bbbbb.', '..bbb..', '..cbc..'], c: { a: [255, 232, 150], b: [236, 150, 60], c: [140, 82, 40] } },
    pebble: { m: ['.ab..', 'abbc.', '.cc.a', '....c'], c: { a: [196, 214, 216], b: [132, 156, 164], c: [82, 102, 112] } }
  };
  function palaceArt(g, grid, mw, mh, HL) {
    const A = g.art.d, D = g.D, W = g.w, T = AT * D, iv = 1 / D;
    const ch = (tx, ty) => tx >= 0 && ty >= 0 && tx < mw && ty < mh ? grid[ty][tx] : 'w';
    const sandN = smoothN(g.aw, g.ah, 2, 20, 31), mossN = smoothN(g.aw, g.ah, 2, 8, 32);
    const mix = (i, c, k) => { A[i] += (c[0] - A[i]) * k; A[i + 1] += (c[1] - A[i + 1]) * k; A[i + 2] += (c[2] - A[i + 2]) * k; };
    if (!HL) for (let py = 0; py < g.h; py++) for (let px = 0; px < W; px++) {
      const i = (py * W + px) * 4; if (!A[i + 3]) continue;
      const X = px * iv, Y = py * iv, wall = ch(px / T | 0, py / T | 0) === 'w', l = A[i] * 0.3 + A[i + 1] * 0.55 + A[i + 2] * 0.15;
      if (wall) { // 牆：深青色，一塊塊青苔
        A[i] = l * 0.34 + 4; A[i + 1] = l * 0.68 + 16; A[i + 2] = l * 0.84 + 34;
        const m = mossN(X, Y); if (m > 0.66) mix(i, [46 + l * 0.15, 118 + l * 0.2, 92 + l * 0.1], Math.min(0.5, (m - 0.66) * 4));
      } else { // 地板：青綠色石板，沙子蓋住的地方偏米黃（石板的縫還隱約看得到）
        A[i] = l * 0.4 + 10; A[i + 1] = l * 0.8 + 26; A[i + 2] = l * 0.82 + 40;
        const sd = sandN(X, Y); if (sd > 0.64) mix(i, [118 + l * 0.34, 130 + l * 0.32, 108 + l * 0.26], Math.min(0.5, (sd - 0.64) * 2.6));
      }
    }
    const put = (ax, ay, c) => { // 在美術單位 (ax, ay) 畫一點（D×D 個像素）
      if (ax < 0 || ay < 0 || ax >= g.aw || ay >= g.ah) return;
      for (let j = 0; j < D; j++) for (let k = 0; k < D; k++) { const i = ((ay * D + j) * W + ax * D + k) * 4; A[i] = c[0]; A[i + 1] = c[1]; A[i + 2] = c[2]; A[i + 3] = 255; }
    };
    const stamp = (name, ax, ay, z = 1) => { const S = STAMP[name]; S.m.forEach((row, j) => { for (let k = 0; k < row.length; k++) if (S.c[row[k]]) for (let b = 0; b < z * z; b++) put(ax + k * z + (b % z), ay + j * z + (b / z | 0), S.c[row[k]]); }); };
    const weed = (ax, ay, h, sd) => { // 海藻：從底下往上長，左右彎來彎去，兩點粗、一邊深一邊亮，尖端細
      for (let j = 0; j < h; j++) { const x = ax + Math.round(Math.sin(j * 0.32 + sd * 6) * 2.4 * (j / h)), tip = j > h - 3;
        put(x, ay - j, [30, 92 + j * 2, 64]); if (!tip) put(x + 1, ay - j, [64, 150 + j, 88]); if (!tip && j > 2) put(x + 2, ay - j, [104, 190, 112]); if (j % 4 === 3 && !tip) put(x - 1, ay - j, [46, 124, 76]); }
    };
    for (let ty = 1; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
      if (ch(tx, ty) !== 'k') continue; const ox = tx * AT, oy = ty * AT, r = hash2(tx, ty, 61);
      if (ch(tx, ty - 1) === 'w' && ch(tx, ty - 2) === 'w' && ch(tx - 1, ty) === 'k' && ch(tx + 1, ty) === 'k') { // 靠著上面的牆（不是門口）
        if (r < 0.34) { weed(ox + 3 + (hash2(tx, ty, 62) * 6 | 0), oy + 18, 16 + (hash2(tx, ty, 63) * 6 | 0), r); weed(ox + 12 + (hash2(tx, ty, 64) * 6 | 0), oy + 15, 11 + (hash2(tx, ty, 65) * 5 | 0), r + 0.3); }
        else if (r < 0.52) stamp(r < 0.43 ? 'coral' : 'coral2', ox + 3 + (hash2(tx, ty, 66) * 6 | 0), oy + 2, 2);
      } else if (r < 0.035) stamp('shell', ox + 4 + (hash2(tx, ty, 67) * 12 | 0), oy + 6 + (hash2(tx, ty, 68) * 10 | 0));
      else if (r < 0.055) stamp('star', ox + 4 + (hash2(tx, ty, 69) * 12 | 0), oy + 6 + (hash2(tx, ty, 70) * 10 | 0));
      else if (r < 0.1) stamp('pebble', ox + 4 + (hash2(tx, ty, 71) * 14 | 0), oy + 6 + (hash2(tx, ty, 72) * 12 | 0));
    }
  }
  // 水府的水波光紋：兩層彎彎曲曲的亮網，往不同方向慢慢飄，疊起來像陽光從水面照下來（96 點無縫拼接）
  const CAUSTIC = (() => {
    const N = 96 * R, a = new Art(N, N), T2 = Math.PI * 2;
    for (let sy = 0; sy < N; sy++) for (let sx = 0; sx < N; sx++) {
      const x = sx / R / 96, y = sy / R / 96;
      const u = Math.sin(T2 * (2 * x + 0.35 * Math.sin(T2 * 2 * y) + 0.12 * Math.sin(T2 * 3 * y + 1))), v = Math.sin(T2 * (2 * y + 0.35 * Math.sin(T2 * 2 * x + 2) + 0.12 * Math.sin(T2 * 3 * x)));
      const k = Math.max(0, 1 - Math.abs(u) * 4.5, 1 - Math.abs(v) * 4.5); if (k > 0) a.px(sx, sy, [190, 250, 255], Math.round(k * k * 255));
    }
    return G.hd(a.canvas(), R);
  })();
  function caustics(t, camX, camY) {
    ctx.globalCompositeOperation = 'lighter';
    [[0.09, 9, 5], [0.08, -7, 8]].forEach(([al, vx, vy], n) => {
      ctx.globalAlpha = al; const ox = (((-camX + t * vx + n * 40) % 96) + 96) % 96 - 96, oy = (((-camY + t * vy + n * 23) % 96) + 96) % 96 - 96;
      for (let y = oy; y < VH; y += 96) for (let x = ox; x < VW; x += 96) ctx.drawImage(CAUSTIC, x, y);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  // 被水龍珠澆熄的熔岩：一塊黑色的玄武岩，表面幾道裂縫；快要熔回去時裂縫越來越亮、一閃一閃
  function coolRock(tx, ty, X, Y) {
    const left = G.coolLeft(tx, ty) || 0, r = hash2(tx, ty, 95), hot = left < 2.5 ? 1 - left / 2.5 : 0;
    ctx.fillStyle = '#2e2a2c'; ctx.fillRect(X, Y, AT, AT); ctx.fillStyle = '#423b3c'; ctx.fillRect(X + 2, Y + 2, AT - 6, AT - 7); ctx.fillStyle = '#56504e'; ctx.fillRect(X + 3, Y + 3, AT - 10, 2);
    ctx.fillStyle = '#1e1a1c'; ctx.fillRect(X, Y + AT - 3, AT, 3);
    const g = hot > 0 ? (Math.floor(NOW * (6 + hot * 10)) % 2 ? 0.5 + hot * 0.5 : 0.3 + hot * 0.4) : 0.22;
    ctx.fillStyle = `rgba(255,${120 + hot * 80 | 0},40,${g})`;
    const a = 4 + (r * 8 | 0), b = 6 + (hash2(tx, ty, 96) * 8 | 0), c = 4 + (hash2(tx, ty, 97) * 10 | 0); // 每塊石頭的裂縫都不一樣
    ctx.fillRect(X + a, Y + b, 7, 1); ctx.fillRect(X + a + 6, Y + b, 1, 5); ctx.fillRect(X + c, Y + 15 + (r * 4 | 0), 6, 1); if (r > 0.5) ctx.fillRect(X + 4, Y + 5, 1, 4);
  }
  // 房子的招牌：門通往哪裡就寫哪裡的名字
  function signOf(d, x0, x1, y1) { const q = d.exits.find(e => e.y === y1 && e.x >= x0 && e.x <= x1), t = q && G.maps[q.to]; return t && t.indoor && !t.dungeon ? t.name : ''; }
  function mapOf(name) {
    // 機關會改地形的（bake：例如放掉一池水、露出水底的地板），達成之後地面要照新的地形重畫一張
    const d0 = G.maps[name], bk = (d0.mechs || []).map((mc, i) => mc.bake && G.st && G.st.flags['mk_' + name + i] ? i : -1).filter(i => i >= 0), key = bk.length ? name + '#' + bk.join(',') : name;
    if (maps[key]) { if (mapLRU[mapLRU.length - 1] !== key) { mapLRU.splice(mapLRU.indexOf(key), 1); mapLRU.push(key); } return maps[key]; }
    mapLRU.push(key); while (mapLRU.length > 4) delete maps[mapLRU.shift()];
    const d = d0, mw = d.w, mh = d.h; let grid = d.base;
    if (bk.length) { grid = grid.map(r => r.slice()); for (const i of bk) for (const [x, y, c] of d.mechs[i].set) grid[y][x] = c; }
    // 雪地（寒霜嶺）：草地換成積雪、沙路換成踩實的灰藍色雪路、崖壁偏冷色；畫完再換回來
    const snow = d.theme === 'snow', keep = { grass: PAL.grass, grassTop: PAL.grassTop, sand: PAL.sand, cliff: PAL.cliff, bank: PAL.bank };
    const dune = d.theme === 'desert'; // 沙漠（蜃氣沙漠）：一樣先換色盤，沙丘上不長花
    const sky = d.theme === 'sky', heaven = d.theme === 'heaven'; Object.assign(keep, { stone: PAL.stone, stoneF: PAL.stoneF, wallS: PAL.wallS, brickS: PAL.brickS });
    if (snow) Object.assign(PAL, SNOWPAL); if (dune) Object.assign(PAL, DUNEPAL); if (sky) Object.assign(PAL, SKYPAL); if (heaven) Object.assign(PAL, HEAVENPAL); SNOWY = snow || dune || sky;
    const TH = G.terra[d.theme], HL = G.halls[d.theme]; if (TH) Object.assign(PAL, TH.pal); if (HL) Object.assign(PAL, HL.pal); // 這一區有自己的地面和崖壁（ground.js）
    const g = buildGround(grid, mw, mh, d.indoor, { paved: name === 'hub', rim: d.fishSpot === 'pond' || d.fishSpot === 'canal', cave: d.theme === 'lava' || d.theme === 'bog', th: TH, hall: HL }); const late = HL && HL.rough; if (!late) bakeRaised(g.art, grid, mw, mh, TH, HL); /* 天然洞穴的地面後面還要調色，牆等調完再畫 */ if (HL) G.strewOn(g.art, grid, mw, mh, g.mat, HL);
    if (TH) { G.strewOn(g.art, grid, mw, mh, g.mat, TH); const HT = d.heights; G.cliffs(g.art, HT ? G.heights.mask(grid, HT) : grid, mw, mh, HT ? Object.assign(Object.create(TH), { high: 62 }) : TH); if (HT) G.heights.paint(g.art, grid, mw, mh, TH, HT); }
    Object.assign(PAL, keep); SNOWY = false;
    if (d.sky) { // 雲海的缺口：邊緣往下幾點畫成雲（或地板）的厚度，越下面越暗；缺口上緣一條淡淡的亮邊
      const D = g.art.d, w = g.w;
      for (let py = 0; py < g.h; py++) for (let px = 0; px < w; px++) {
        const q = py * w + px; if (g.mat[q] === 9 || !D[q * 4 + 3]) continue;
        let k = 0; for (let j = 1; j <= 5 * g.D; j++) { if (py + j < g.h && g.mat[q + j * w] === 9) { k = Math.ceil(j / g.D); break; } }
        if (k) { const f = [0, 0.5, 0.6, 0.7, 0.8, 0.9][k]; D[q * 4] *= f; D[q * 4 + 1] *= f * 0.98; D[q * 4 + 2] = Math.min(255, D[q * 4 + 2] * f + 18); }
        else if (py > 0 && g.mat[q - w] === 9) { D[q * 4] = Math.min(255, D[q * 4] + 30); D[q * 4 + 1] = Math.min(255, D[q * 4 + 1] + 30); D[q * 4 + 2] = Math.min(255, D[q * 4 + 2] + 34); }
      }
    }
    if (dune && !TH) { // 沙丘上一道道風吹出來的沙紋（彎彎曲曲的深色細線，下面跟著一條亮線）
      const D = g.art.d, w = g.w, iv = 1 / g.D, dn = smoothN(g.aw, g.ah, 2, 26, 7);
      for (let py = 0; py < g.h; py++) for (let px = 0; px < w; px++) {
        if (g.mat[py * w + px] !== 1) continue;
        const X = px * iv, Y = py * iv, s = ((Y + dn(X, Y) * 14 + Math.sin(X / 11) * 2.2) % 8 + 8) % 8, i = (py * w + px) * 4;
        if (s < iv) { D[i] *= 0.9; D[i + 1] *= 0.87; D[i + 2] *= 0.84; } else if (s < 2 * iv) { D[i] = Math.min(255, D[i] * 1.05); D[i + 1] = Math.min(255, D[i + 1] * 1.05); D[i + 2] = Math.min(255, D[i + 2] * 1.03); }
      }
    }
    if (!HL && d.theme === 'ruin') { // 流沙古城：石頭偏暖，像砂岩
      const D = g.art.d; for (let i = 0; i < D.length; i += 4) { if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15; D[i] = Math.min(255, l * 0.86 + D[i] * 0.2 + 30); D[i + 1] = l * 0.7 + D[i + 1] * 0.15 + 16; D[i + 2] = l * 0.46 + D[i + 2] * 0.1 + 4; }
    }
    if (!HL && d.theme === 'ice') { // 冰晶宮：石頭偏冰藍、帶一點白
      const D = g.art.d; for (let i = 0; i < D.length; i += 4) { if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15; D[i] = l * 0.62 + D[i] * 0.1 + 22; D[i + 1] = l * 0.8 + D[i + 1] * 0.1 + 34; D[i + 2] = Math.min(255, l * 0.95 + D[i + 2] * 0.1 + 62); }
    }
    if (d.theme === 'water') palaceArt(g, grid, mw, mh, HL); // 河底水府：水底的青綠石板、沙堆、貝殼、海藻和珊瑚
    if (TH && TH.puff) G.puffs(g, grid, mw, mh, TH); // 雲島的邊緣：一團一團的雲
    if (!TH && d.theme === 'ash' || d.theme === 'lava') { // 赤焰谷：草地變成焦褐色的火山土、沙路偏紅；熔岩窟：石頭偏暗紅
      const D = g.art.d, cave = d.theme === 'lava';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        if (cave && g.hot[i >> 2] && !'#Ww'.includes(grid[(i >> 2) / g.w / (AT * g.D) | 0][(i >> 2) % g.w / (AT * g.D) | 0])) { const k = 0.5 + vnoise((i >> 2) % g.w / 7, ((i >> 2) / g.w | 0) / 7, 2) * 0.5; D[i] = 232 * k; D[i + 1] = 92 * k; D[i + 2] = 30 * k; continue; } // 縫裡透出來的紅光
        D[i] = l * (cave ? 0.8 : 0.88) + D[i] * 0.16 + (cave ? 16 : 14); D[i + 1] = l * (cave ? 0.6 : 0.6) + D[i + 1] * 0.1 + (cave ? 4 : 0); D[i + 2] = l * (cave ? 0.56 : 0.48) + D[i + 2] * 0.08 + (cave ? 10 : 0);
      }
    }
    if (!TH && !HL && (d.theme === 'grave' || d.theme === 'tomb')) { // 荒墳坡：草地枯黃偏灰、帶一點青紫；古墓：石頭偏灰綠，像長了青苔
      const D = g.art.d, tomb = d.theme === 'tomb';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        if (tomb) { D[i] = l * 0.72 + D[i] * 0.1 + 4; D[i + 1] = l * 0.8 + D[i + 1] * 0.1 + 10; D[i + 2] = l * 0.7 + D[i + 2] * 0.1 + 6; }
        else { D[i] = l * 0.62 + D[i] * 0.14 + 14; D[i + 1] = l * 0.66 + D[i + 1] * 0.12 + 10; D[i + 2] = l * 0.7 + D[i + 2] * 0.1 + 22; }
      }
    }
    if (!TH && !HL && (d.theme === 'storm' || d.theme === 'tower')) { // 鳴雷山：烏雲底下的高山草地，偏灰綠、帶一點藍；雷音塔：石頭偏青灰、帶一點紫
      const D = g.art.d, tower = d.theme === 'tower';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        if (tower) { D[i] = l * 0.7 + D[i] * 0.1 + 10; D[i + 1] = l * 0.72 + D[i + 1] * 0.1 + 10; D[i + 2] = Math.min(255, l * 0.82 + D[i + 2] * 0.12 + 30); }
        else { D[i] = l * 0.5 + D[i] * 0.22 + 6; D[i + 1] = l * 0.62 + D[i + 1] * 0.22 + 8; D[i + 2] = Math.min(255, l * 0.66 + D[i + 2] * 0.2 + 24); }
      }
    }
    if (!TH && !HL && (d.theme === 'mech' || d.theme === 'works')) { // 千機城：草地變成蒙著煤灰的黃褐色、路面偏鐵灰；機關樓：石頭偏暗的青銅色
      const D = g.art.d, works = d.theme === 'works';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        if (works) { D[i] = l * 0.78 + D[i] * 0.1 + 14; D[i + 1] = l * 0.68 + D[i + 1] * 0.1 + 8; D[i + 2] = l * 0.55 + D[i + 2] * 0.08; }
        else { D[i] = l * 0.62 + D[i] * 0.16 + 16; D[i + 1] = l * 0.6 + D[i + 1] * 0.12 + 10; D[i + 2] = l * 0.52 + D[i + 2] * 0.1 + 6; }
      }
    }
    if (!TH && d.theme === 'swamp' || d.theme === 'bog') { // 幽影沼澤：草地偏暗的墨綠、帶一點紫灰，像泡在濕氣裡；毒瘴洞：石頭偏暗綠，像長滿了青苔
      const D = g.art.d, bog = d.theme === 'bog';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        if (bog) { D[i] = l * 0.6 + D[i] * 0.1 + 4; D[i + 1] = l * 0.78 + D[i + 1] * 0.12 + 12; D[i + 2] = l * 0.62 + D[i + 2] * 0.1 + 10; }
        else { D[i] = l * 0.55 + D[i] * 0.15 + 10; D[i + 1] = l * 0.62 + D[i + 1] * 0.2 + 6; D[i + 2] = l * 0.56 + D[i + 2] * 0.15 + 16; }
      }
    }
    if (late) bakeRaised(g.art, grid, mw, mh, TH, HL);
    // 岸邊的浪花：三圈白線。第一圈貼著岸、幾乎不斷，外面兩圈斷斷續續，畫的時候輪流浮現
    // 浪花的圖只涵蓋有水的那一塊（沒有水的地圖就沒有），省記憶體
    let fx0 = mw, fy0 = mh, fx1 = -1, fy1 = -1;
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) if (MAT(grid[ty][tx]) === 7) { fx0 = Math.min(fx0, tx); fy0 = Math.min(fy0, ty); fx1 = Math.max(fx1, tx); fy1 = Math.max(fy1, ty); }
    const foam = fx1 < 0 ? null : (() => {
      const gD = g.D, iv = 1 / gD, T = AT * gD, ox = fx0 * T, oy = fy0 * T, w = (fx1 - fx0 + 1) * T, h = (fy1 - fy0 + 1) * T, A = [0, 1, 2].map(() => new Art(w, h)), lo = [1.2, 2.4, 4.2], sp = [1, 1.6, 2.4]; // 和地面一樣 R 倍密度：浪花線只有 1 個像素粗。三張一次掃完
      for (let y = oy; y < oy + h; y++) {
        if (!g.wetRow[y / T | 0]) continue; // 這一排格子沒有水
        for (let x = ox; x < ox + w; x++) {
          const q = y * g.w + x; if (g.mat[q] !== 7) continue;
          const sd = g.wSide[q], up = g.wUp[q], dd = Math.min(sd || 99, up >= 5 * gD ? up - 3 * gD : 99); if (dd < gD || dd > 7 * gD) continue;
          const X = x * iv, Y = y * iv;
          for (let f = 0; f < 3; f++) {
            if (dd < Math.floor(lo[f] * gD) || dd > Math.ceil((lo[f] + sp[f]) * gD) + 1) continue; // 不在這一圈的範圍
            const nz = vnoise((X | 0) / 7, (Y | 0) / 7, 40 + f); if (f && nz < 0.42) continue; const want = Math.round((lo[f] + nz * sp[f]) * gD);
            if (dd === want && (!f ? hash2(X >> 1, Y >> 1, 50) < 0.94 : hash2(X >> 2, Y >> 1, 50 + f) < 0.85)) A[f].px(x - ox, y - oy, [230, 246, 255], 200);
            else if (dd === want + 1 && hash2(x, y, 52 + f) < 0.25) A[f].px(x - ox, y - oy, [200, 236, 255], 120);
          }
        }
      }
      return { x: fx0 * AT, y: fy0 * AT, imgs: A.map(a => G.hd(a.canvas(), gD)) };
    })();
    // 房子
    const keepH = { roof: PAL.roof, beam: PAL.beam }; if (d.theme === 'sky') Object.assign(PAL, { roof: ramp('#e0b040', 6, 0.42), beam: ramp('#b8302a', 4, 0.3) }); // 雲宮的大殿：金色屋頂、紅柱子
    const houses = [], seen = new Set(), isH = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh && 'RHD'.includes(grid[y][x]);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      if (!isH(x, y) || seen.has(x + ',' + y)) continue;
      let x1 = x, y1 = y; while (isH(x1 + 1, y)) x1++; while (isH(x, y1 + 1)) y1++;
      for (let j = y; j <= y1; j++) for (let i = x; i <= x1; i++) seen.add(i + ',' + j);
      let nR = 0; while (grid[y + nR][x] === 'R') nR++;
      const doors = []; for (let i = x; i <= x1; i++) if (grid[y1][i] === 'D') doors.push(i - x);
      houses.push({ x0: x, y0: y, x1, y1, img: G.paint.house(x1 - x + 1, nR, y1 - y + 1 - nR, doors, signOf(d, x, x1, y1), d.theme === 'sky') });
    }
    Object.assign(PAL, keepH);
    return (maps[key] = { ground: G.hd(g.art.canvas(), g.D), mat: g.matA, foam, houses, mw, mh });
  }

  // 迷宮的門（寬兩格）：n 上鎖的木門（掛金鎖）、N 魔王大門（紅漆金釘）、q 關上的鐵柵、! 石閘門
  // 先畫橫的（嵌在上下牆裡），左右牆上的門把橫的那張轉 90 度
  function door(kind, vertical, ring) {
    const W = 48, H = 28, a = new HArt(W, H), dark = rgb('#160e14'), RC = ramp(ring ? '#3a86e0' : '#e0503a', 4, 0.4); // 齒輪閘門的顏色：左環紅、右環藍
    a.each((X, Y, x, y) => {
      if (x < 5 || x >= W - 5 || y < 5) return;
      if (kind === '/') { if (y < 8) a.P(X, Y, y < 7 ? pick(PAL.rock, 0.5 - (y - 5) * 0.1, X, Y) : PAL.rock[0]); return; } // 打開的齒輪閘門：鐵閘門收到門楣裡，只露出底下一截
      if (kind === '?') { // 關著的齒輪閘門：一整片橫條紋的鐵閘門
        const sl = (y - 5) % 4; let c = pick(PAL.rock, 0.55 - (y - 5) / 23 * 0.25 - (sl < 1 ? -0.15 : sl >= 3 ? 0.12 : 0), X, Y); if (sl >= 3.5) c = PAL.rock[0];
        a.P(X, Y, c); return;
      }
      if (kind === 'n') { // 木板門：每片木板一個色階、細細的木紋，兩道鐵條、鉚釘
        const pl = (x - 5) % 6, pid = fl((x - 5) / 6), v = 0.52 + (hash2(pid, 0, 81) - 0.5) * 0.25 - (y - 5) / 23 * 0.22;
        const grain = Math.abs(((y * 0.8 + pid * 3 + Math.sin(y * 0.5 + pid) * 0.6) % 3) - 1.5) < 0.2 && pl > 1 && pl < 5;
        let c = pl < 0.5 ? PAL.wood[0] : pick(PAL.wood, v + (pl < 1 ? 0.12 : 0) - (pl >= 5.5 ? 0.1 : 0) - (grain ? 0.08 : 0), X, Y);
        for (const by of [9, 22]) if (y >= by && y < by + 2) { c = y < by + 0.5 ? PAL.rock[3] : y < by + 1.5 ? PAL.rock[1] : PAL.rock[0]; if (Math.abs(pl - 3) < 0.5 && y >= by + 0.5 && y < by + 1.5) c = y < by + 1 ? PAL.rock[4] : PAL.rock[2]; }
        a.P(X, Y, c);
      } else if (kind === 'N') { // 魔王大門：紅漆雙開門，每扇門一圈細細的金線，滿滿的圓頭金門釘
        let c = x >= 23.5 && x < 24.5 ? dark : pick(PAL.red, 0.55 - (y - 5) / 23 * 0.25 - (x > 24 ? 0.08 : 0), X, Y);
        if ((Math.abs(x - 7.25) < 0.25 || Math.abs(x - 21.75) < 0.25 || Math.abs(x - 26.25) < 0.25 || Math.abs(x - 40.75) < 0.25) && y > 7.5 || Math.abs(y - 7.75) < 0.25 && Math.abs(x - 24) > 2.5 && x > 7 && x < 41) c = PAL.gold[1];
        const dx = (x - 8) % 6, dy = (y - 8) % 5;
        if (x > 8 && y > 8 && dx < 1.5 && dy < 1.5 && Math.abs(x - 24) > 7.5) { const q = Math.hypot(dx - 0.75, dy - 0.75); if (q < 0.8) c = dx < 0.6 && dy < 0.6 ? PAL.gold[3] : dx + dy < 1.6 ? PAL.gold[2] : PAL.gold[1]; }
        a.P(X, Y, c);
      } else if (kind === '!') { // 石閘門（踩板控制）：一整塊青石板，分成幾塊，中間嵌著一個綠玉圓環
        let c = pick(PAL.stone, 0.62 - (y - 5) / 23 * 0.3 - (x - 5) / 38 * 0.12 + (hash2(X, Y, 57) - 0.5) * 0.06, X, Y);
        const d = Math.hypot(x - 24, y - 16);
        if (d < 5.5 && d > 3.2) c = (x - 24) + (y - 16) < -4 && d > 4 ? rgb('#8ad8b0') : rgb(d < 4.3 ? '#4fa884' : '#2e6a54');
        if ((x - 5) % 13 < 0.5 || y < 5.5) c = PAL.stone[0]; else if ((x - 5) % 13 < 1) c = PAL.stone[4];
        a.P(X, Y, c);
      } else { // 鐵柵：後面是暗的，前面一根根圓鐵條（左亮右暗），中間一道橫鐵條
        let c = dark; const bx = (x - 5) % 5;
        if (bx >= 2 && bx < 4) c = pick(PAL.rock, (bx < 2.5 ? 0.85 : bx < 3 ? 0.65 : bx < 3.5 ? 0.45 : 0.28) - (y - 5) / 23 * 0.3, X, Y);
        if (y >= 13 && y < 15) c = PAL.rock[y < 13.5 ? 4 : y < 14 ? 3 : y < 14.5 ? 2 : 1];
        a.P(X, Y, c);
      }
    });
    // 石門框：上面的門楣、左右的門柱，石塊之間有細縫
    a.slab(0, 0, W, 5, PAL.stone, { lift: 0.2 }); a.slab(0, 4, 5, H - 4, PAL.stone, { lift: 0.08 }); a.slab(W - 5, 4, 5, H - 4, PAL.stone, { lift: -0.12 });
    a.rect(0, 0, W, 0.5, PAL.stone[4]); a.rect(5, 4.5, W - 10, 0.5, PAL.stone[0]);
    for (const x of [12, 24, 36]) a.rect(x, 0.5, 0.5, 4, PAL.stone[1]);
    for (const y of [11, 18, 25]) { a.rect(0, y, 5, 0.5, PAL.stone[1]); a.rect(W - 5, y, 5, 0.5, PAL.stone[1]); }
    if (kind === 'n') { // 金鎖
      a.each((X, Y, x, y) => { const d = Math.hypot(x - 24, y - 13.5); if (d < 3.8 && d > 2.4 && y < 13.5) a.P(X, Y, PAL.rock[d < 3.1 ? 4 : 2]); });
      a.slab(20, 13, 8, 8, PAL.gold, { lift: 0.15 }); a.rect(20, 13, 8, 0.5, PAL.gold[3]); a.rect(27.5, 13, 0.5, 8, PAL.gold[0]);
      a.rect(23, 15, 2, 1.5, dark); a.rect(23.5, 16.5, 1, 2, dark);
    } else if (kind === '?' || kind === '/') { // 齒輪紋章（關著的門上）／門楣中間一盞燈（打開的門）：左環紅、右環藍
      const cy = kind === '?' ? 16 : 2.5, R = kind === '?' ? 6 : 2.2;
      a.each((X, Y, x, y) => { const dx = x - 24, dy = y - cy, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), tooth = kind === '?' && Math.cos(ang * 8) > 0.2 ? 1.6 : 0; if (d >= R + tooth) return; a.P(X, Y, d < R * 0.35 ? dark : pick(RC, 0.75 - dy / R * 0.3 - d / R * 0.2, X, Y)); });
    } else if (kind === 'N') { // 中間的金色圓紋＋大鎖孔
      a.each((X, Y, x, y) => { const d = Math.hypot(x - 24, y - 16.5); if (d >= 7.5) return; let c = pick(PAL.gold, 0.75 - d / 7.5 * 0.4 - (y - 8) / 18 * 0.2, X, Y); if (d < 4.4 && d > 3.4) c = PAL.red[1]; else if (d >= 6.9) c = PAL.gold[0]; a.P(X, Y, c); });
      a.rect(23, 14, 2, 3, dark); a.rect(22, 17, 4, 2, dark);
      a.slab(5, 5, W - 10, 2, PAL.gold, { lift: 0.1 }); a.rect(5, 5, W - 10, 0.5, PAL.gold[3]);
    }
    a.outline(0.3);
    if (!vertical) return a.canvas();
    const A = a.a, b = new HArt(H, W), bw = b.a.w; // 轉 90 度：門楣在左邊（靠牆那側）
    for (let Y = 0; Y < A.h; Y++) for (let X = 0; X < A.w; X++) { const i = (Y * A.w + X) * 4, j = (X * bw + Y) * 4; for (let k = 0; k < 4; k++) b.d[j + k] = A.d[i + k]; }
    return b.canvas();
  }

  // ───────────── 室內擺設（彈弓屋）─────────────
  // 地圖的 decor：[代號, 格子x, 格子y]。貼地的（後牆的靶場布景、地毯）畫在地面上；其他的依前後順序跟角色一起畫，(x, y) 是物件左下角那一格
  const CLOTH = ramp('#34427c', 5, 0.32), LAC = ramp('#b4362a', 5, 0.36), INK = ramp('#2c201c', 3, 0.22), CARPET = ramp('#9c2e2a', 5, 0.3),
    ROPE = ramp('#cc3a30', 4, 0.38), STRAW = ramp('#d2ac5a', 5, 0.3), CLAY = ramp('#b46a3c', 4, 0.32), JADE = ramp('#3f8a78', 4, 0.36), PEB = ramp('#8e8c94', 4, 0.36),
    DFONT = '"Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif';
  function writeOn(c, lines, cx, cy, size, col, gap, flat) { // 在 2 倍密度的圖上寫字：先寫在另一張圖上、去掉半透明的邊（像素字），再加一層深色的影子
    const D = HD, t = G.mk(c.width, c.height), x = t.getContext('2d');
    x.font = `bold ${size * D}px ${DFONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000';
    lines.forEach((s, i) => x.fillText(s, cx * D, (cy + (i - (lines.length - 1) / 2) * (gap || size + 1)) * D));
    const im = x.getImageData(0, 0, t.width, t.height), d = im.data, sh = new Uint8Array(d.length / 4);
    for (let i = 0; i < sh.length; i++) sh[i] = d[i * 4 + 3] > 120 ? 1 : 0;
    const out = c.getContext('2d'), o = out.getImageData(0, 0, c.width, c.height), q = o.data, [r, g, b] = rgb(col), W = c.width;
    for (let i = 0; i < sh.length; i++) {
      if (sh[i]) { q[i * 4] = r; q[i * 4 + 1] = g; q[i * 4 + 2] = b; q[i * 4 + 3] = 255; }
      else if (!flat && (i % W) > 0 && i > W && sh[i - 1 - W]) { q[i * 4] = 24; q[i * 4 + 1] = 12; q[i * 4 + 2] = 10; q[i * 4 + 3] = 255; } // 右下的影子
    }
    out.putImageData(o, 0, 0); return c;
  }
  function arcDots(a, cx, cy, rx, ry, t0, t1, c) { for (let t = t0; t <= t1; t += 0.5 / Math.max(rx, ry)) a.dot(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, c); }
  function cloudMark(a, cx, cy, s, c) { // 祥雲：三個半圓疊成一朵雲，底下一條線，左邊捲一個小渦
    arcDots(a, cx - 5 * s, cy, 3 * s, 3 * s, Math.PI, Math.PI * 2, c); arcDots(a, cx, cy - 1.5 * s, 4 * s, 4 * s, Math.PI, Math.PI * 2, c); arcDots(a, cx + 5 * s, cy, 3 * s, 3 * s, Math.PI, Math.PI * 2, c);
    a.line(cx - 9 * s, cy + 0.5, cx + 8 * s, cy + 0.5, c); arcDots(a, cx - 9 * s, cy - 1.5 * s, 2 * s, 2 * s, Math.PI * 0.5, Math.PI * 1.9, c);
  }
  function knot(a, x, y) { // 從橫樑垂下的中國結：繩子、菱形結、金珠、流蘇
    a.line(x, 0, x, y - 4, ROPE[1]); a.slab(x - 3, y - 3, 6, 6, ROPE, { lift: 0.1 });
    for (let k = -2; k <= 2; k += 2) { a.line(x - 3, y + k, x + 3, y + k, ROPE[0]); a.line(x + k, y - 3, x + k, y + 3, ROPE[0]); }
    a.ball(x, y + 4.5, 1.4, 1.4, PAL.gold); for (let i = -1; i <= 1; i++) a.rect(x + i - 0.25, y + 6, 0.5, 6 - Math.abs(i), ROPE[i ? 1 : 2]);
  }
  // 後牆的靶場布景 432x58：紅漆橫樑和柱子、深藍布幔上繡祥雲、一根銅桿（彈弓小遊戲的燈籠掛在這根桿子上跑）；正上方是 HUD 的道具框，所以不放匾額
  function gallery() {
    const W = 432, H = 58, a = new HArt(W, H), Gd = PAL.gold;
    a.slab(8, 8, W - 16, 41, CLOTH, { gy: 0.35, lift: -0.06 });
    for (let x = 22; x < W - 14; x += 22) { a.rect(x, 9, 0.5, 39, CLOTH[1]); a.rect(x + 0.5, 9, 0.5, 39, CLOTH[3]); } // 布的褶子
    for (const [x, y, s] of [[40, 22, 0.9], [100, 40, 0.7], [150, 24, 0.8], [282, 24, 0.8], [334, 40, 0.7], [392, 22, 0.9], [216, 42, 0.6]]) cloudMark(a, x, y, s, CLOTH[3]);
    a.rect(8, 48, W - 16, 1.5, Gd[2]); a.rect(8, 48, W - 16, 0.5, Gd[3]);
    for (let x = 9; x < W - 9; x += 2) a.rect(x, 49.5, 0.5, 2.5 + (x % 4 ? 0 : 1.5), Gd[x % 4 ? 1 : 2]); // 金色流蘇
    a.slab(0, 52, W, 6, PAL.wood, { gy: 0.4 }); a.rect(0, 52, W, 0.5, PAL.wood[4]);                     // 底下的木台
    a.slab(0, 0, W, 9, LAC, { gy: 0.55 }); a.rect(0, 1, W, 0.5, Gd[3]); a.rect(0, 7.5, W, 0.5, Gd[1]);  // 橫樑
    for (let x = 14; x < W - 10; x += 16) a.dot(x, 4.5, Gd[3]).dot(x + 0.5, 5, Gd[1]);
    for (const px of [0, W - 9]) { // 柱子：金色的柱頭和箍
      a.slab(px, 0, 9, 54, LAC, { gx: 0.65 }); a.rect(px, 0, 9, 2.5, Gd[2]); a.rect(px, 0, 9, 0.5, Gd[3]);
      for (const y of [20, 40]) { a.rect(px, y, 9, 1.5, Gd[2]); a.rect(px, y, 9, 0.5, Gd[3]); }
      a.slab(px - 1, 52, 11, 6, INK, { lift: 0.1 });
    }
    for (const x of [24, W - 24]) knot(a, x, 16);
    a.slab(30, 30.5, 372, 2, Gd, { gy: 0.5 }); for (const x of [30, 402]) a.ball(x, 31.5, 2.2, 2.2, Gd);  // 銅桿
    for (const x of [62, 140, 216, 292, 370]) { a.line(x, 9, x, 30.5, INK[2]); a.rect(x - 1, 29.5, 2.5, 1, INK[1]); } // 吊銅桿的繩子
    return a.outline(0.5).canvas();
  }
  // 從門口鋪到射擊位的紅地毯 72x120：金邊、中間一排回紋，射擊位畫一圈金色的圓
  function runner() {
    const W = 72, H = 120, a = new HArt(W, H), Gd = PAL.gold;
    a.slab(0, 0, W, H, CARPET, { gx: 0.15, noise: 0.03, seed: 4 }); a.rect(0, 0, W, 1, CARPET[0]);
    for (const k of [3, W - 4]) { a.rect(k, 2, 1, H - 2, Gd[2]); a.rect(k + 0.5, 2, 0.5, H - 2, Gd[3]); }
    for (let y = 8; y < H - 30; y += 14) { const c = Gd[1]; a.line(36, y, 40, y + 4, c); a.line(40, y + 4, 36, y + 8, c); a.line(36, y + 8, 32, y + 4, c); a.line(32, y + 4, 36, y, c); a.dot(36, y + 4, Gd[2]); }
    arcDots(a, 36, 93, 15, 6.5, 0, Math.PI * 2, Gd[2]); arcDots(a, 36, 93, 13.5, 5.5, 0, Math.PI * 2, Gd[1]);
    a.rect(4, 80, W - 8, 1, rgb('#e6dcc6')); a.rect(4, 81, W - 8, 0.5, CARPET[1]);                          // 白色的射擊線
    return a.canvas();
  }
  // 射擊區前的紅繩欄杆 336x26：紅漆短柱、金色柱頭，柱子之間垂一條紅絲繩
  function railing() {
    const W = 336, H = 26, a = new HArt(W, H), Gd = PAL.gold, n = 7, step = (W - 6) / n;
    for (let i = 0; i < n; i++) { // 繩子先畫，柱子蓋在上面
      const x0 = i * step + 3, x1 = x0 + step;
      for (let x = x0; x <= x1; x += 0.5) { const t = (x - x0) / step, y = 9 + Math.sin(t * Math.PI) * 6; a.rect(x, y, 0.5, 2, ROPE[1]); a.dot(x, y, ROPE[3]); }
      const mx = (x0 + x1) / 2; a.rect(mx, 17, 0.5, 3, Gd[2]); a.dot(mx, 20, ROPE[2]);
    }
    for (let i = 0; i <= n; i++) {
      const x = i * step + 0.5; a.slab(x, 6, 5, 17, LAC, { gx: 0.6 }); a.rect(x, 6, 0.5, 17, LAC[4]);
      a.slab(x - 0.5, 21.5, 6, 3, INK); a.ball(x + 2.5, 5, 3, 2.6, Gd, { lift: 0.15 }); a.rect(x, 9, 5, 1, Gd[2]);
    }
    return a.outline().canvas();
  }
  // 彈弓架 48x46：木板牆架掛三把彈弓，下層擺彈丸罐和皮囊
  function slingRack() {
    const W = 48, H = 46, a = new HArt(W, H), Wd = PAL.wood, Gd = PAL.gold;
    for (const x of [2, 42]) a.slab(x, 2, 4, 43, PAL.beam, { gx: 0.6 });
    a.slab(5, 4, 38, 26, Wd, { lift: -0.12, noise: 0.05, seed: 9 }); for (const y of [12, 21]) a.rect(5, y, 38, 0.5, Wd[1]);
    for (const [x, c] of [[13, PAL.trunk], [24, Wd], [35, PAL.trunk]]) { // 彈弓：Y 字形的木頭，叉子之間綁一條皮筋
      a.rect(x - 0.5, 7, 1, 1, Gd[1]); a.slab(x - 1, 14, 2, 12, c, { gx: 0.6 }); a.line(x, 15, x - 4, 8, c[2]); a.line(x + 0.5, 15, x - 3.5, 8, c[1]);
      a.line(x, 15, x + 4, 8, c[2]); a.line(x + 0.5, 15, x + 4.5, 8, c[1]); a.line(x - 4, 8.5, x + 4, 8.5, INK[1]); a.slab(x - 1.5, 9, 3, 2, ROPE, {});
    }
    a.slab(0, 30, W, 4, Wd, { gy: 0.5 }); a.rect(0, 30, W, 0.5, Wd[4]);
    a.ball(12, 27, 4, 3.6, CLAY, { lift: 0.15 }); a.rect(9, 23, 6, 1.5, CLAY[3]); a.ball(12, 23.5, 2.6, 1, PEB, {});    // 彈丸罐
    a.ball(25, 27.5, 3.5, 3, STRAW, {}); a.line(22, 25, 28, 25, INK[1]);                                                  // 皮囊
    a.ball(36, 28, 3, 2.4, PEB, {}); a.ball(38.5, 28.5, 2, 1.8, PEB, {});
    return a.outline().canvas();
  }
  // 賞品櫃 48x56：黑漆櫃子三層，擺布老虎、小鼓、風車、紙鳶、金葫蘆、玉鐲，頂上貼一張「賞」字的紅紙
  function prizeCab() {
    const W = 48, H = 56, a = new HArt(W, H), Gd = PAL.gold;
    a.slab(1, 6, 46, 49, INK, { gx: 0.4, lift: 0.08 }); a.slab(4, 9, 40, 43, ramp('#4a2e22', 4, 0.26), { lift: -0.15 });
    for (const y of [22, 37]) { a.slab(4, y, 40, 2, INK, { gy: 0.5 }); a.rect(4, y, 40, 0.5, Gd[1]); }
    a.rect(1, 6, 46, 0.5, Gd[2]); a.slab(0, 4, 48, 3, LAC, { gy: 0.5 });
    a.ball(12, 18, 5, 3.6, ramp('#e08a2a', 4, 0.34), { lift: 0.1 }); for (const x of [10, 12.5, 15]) a.rect(x, 15.5, 0.5, 2.5, INK[0]); a.ball(8, 15.5, 2.2, 2, ramp('#e08a2a', 4, 0.34), {}); a.dot(7.5, 15, INK[0]); // 布老虎
    a.slab(21, 14, 7, 7, LAC, { gx: 0.5 }); a.ball(24.5, 14, 3.5, 1.2, PAL.paper, {}); a.dot(22, 17, Gd[3]); a.dot(27, 17, Gd[3]);            // 小鼓
    a.rect(36.5, 13, 0.5, 9, PAL.beam[2]); for (const [dx, dy, c] of [[-3, -3, '#e64a3a'], [3, -3, '#ffd23a'], [-3, 3, '#4aa0e8'], [3, 3, '#6ad06a']]) a.ball(37 + dx * 0.8, 12 + dy * 0.8, 2, 2, ramp(c, 3, 0.3), {}); // 風車
    a.line(12, 26, 17, 31, rgb('#f0e2b4')); a.line(17, 31, 12, 36, rgb('#f0e2b4')); a.line(12, 36, 7, 31, rgb('#f0e2b4')); a.line(7, 31, 12, 26, rgb('#f0e2b4')); a.slab(9, 29, 6, 4, ramp('#5a9ae0', 3, 0.3), {}); a.line(12, 36, 15, 36, ROPE[2]); // 紙鳶
    a.ball(25, 33, 3.4, 3.4, Gd, { lift: 0.15 }); a.ball(25, 28.5, 2.2, 2.2, Gd, { lift: 0.2 }); a.rect(24.5, 26, 1, 1, PAL.beam[2]);       // 金葫蘆
    arcDots(a, 37, 32, 4, 2.6, 0, Math.PI * 2, JADE[2]); arcDots(a, 37, 32, 3.4, 2, 0, Math.PI * 2, JADE[3]);                                // 玉鐲
    for (const [x, c] of [[9, LAC], [17, LAC], [30, LAC]]) { a.slab(x, 42, 6, 9, c, { lift: 0.05 }); a.rect(x + 2, 45, 2, 2, Gd[2]); }       // 紅包
    a.ball(40, 47, 3.6, 4.4, JADE, { lift: 0.15 }); a.rect(38.5, 42, 3, 1.5, JADE[2]);                                                        // 小花瓶
    a.slab(19, 0, 10, 10, LAC, {}); a.outline();
    return writeOn(a.canvas(), ['賞'], 24, 5.2, 7, '#ffe066');
  }
  // 價目牌 28x34：木頭立牌貼一張黃紙，寫「一局 三十兩」
  function priceBoard() {
    const a = new HArt(28, 34), Wd = PAL.wood;
    for (const x of [4, 21.5]) a.slab(x, 4, 2.5, 29, PAL.beam, { gx: 0.6 });
    a.slab(1, 2, 26, 22, Wd, { lift: 0.08 }); a.rect(1, 2, 26, 0.5, Wd[4]); a.slab(3, 4, 22, 18, PAL.paper, { lift: 0.1 });
    a.outline();
    return writeOn(a.canvas(), ['一局', '三十兩'], 14, 13, 7, '#a81e16', 8, true);
  }
  // 彈丸桶 24x28：木桶裝滿灰色的小石子
  function pelletBarrel() {
    const a = new HArt(24, 28), r = G.rng(12);
    a.slab(3, 6, 18, 20, PAL.wood, { gx: 0.55, noise: 0.04, seed: 3 }); for (const x of [8, 12, 16]) a.rect(x, 7, 0.5, 19, PAL.wood[1]);
    for (const y of [9, 21]) { a.rect(3, y, 18, 1.5, PAL.rock[1]); a.rect(3, y, 18, 0.5, PAL.rock[3]); }
    a.ball(12, 6, 9, 3, PAL.wood, { lift: -0.2 }); a.ball(12, 6, 7.6, 2.2, PEB, { lift: 0.1 });
    for (let i = 0; i < 14; i++) a.dot(6 + r() * 12, 4.5 + r() * 3, r() < 0.5 ? PEB[3] : PEB[0]);
    return a.outline().canvas();
  }
  // 長椅 48x22：木頭長板凳，一頭擺一個茶壺和茶杯
  function bench() {
    const a = new HArt(48, 22), Wd = PAL.wood;
    for (const x of [5, 39]) { a.slab(x, 10, 4, 11, PAL.beam, { gx: 0.6 }); }
    a.slab(1, 7, 46, 5, Wd, { gy: 0.45, noise: 0.04, seed: 8 }); a.rect(1, 7, 46, 0.5, Wd[4]); a.line(6, 9, 20, 9, Wd[2]); a.line(28, 9.5, 40, 9.5, Wd[2]);
    a.ball(38, 4, 4, 3.4, JADE, { lift: 0.18 }); a.rect(36.5, 0.5, 3, 1, JADE[1]); a.line(42, 3, 44.5, 1.5, JADE[2]); a.slab(32, 3.5, 2, 3, JADE, {});  // 茶壺
    a.slab(27, 4.5, 3, 3, PAL.paper, {});
    return a.outline().canvas();
  }
  // 盆栽 24x38：青瓷盆種一叢闊葉
  function pottedPlant() {
    const a = new HArt(24, 38);
    foliage(a, [[12, 13, 9, 9, 0.05], [7, 17, 5, 5, -0.05], [17, 17, 5, 5, -0.05], [12, 7, 6, 5, 0.12]], PAL.leaf, 41);
    a.slab(5, 24, 14, 12, JADE, { gx: 0.55, lift: 0.05 }); a.rect(4, 23, 16, 2, JADE[2]); a.rect(4, 23, 16, 0.5, JADE[3]); a.rect(6, 29, 12, 0.5, JADE[3]);
    return a.outline().canvas();
  }
  // ───────────── 室內擺設（雜貨鋪、客棧）─────────────
  const DKW = ramp('#5a3a26', 5, 0.3), LTW = ramp('#c08a52', 5, 0.3), BLUE = ramp('#3a6ab0', 4, 0.36), PORC = ramp('#e4e8ee', 4, 0.2), BURL = ramp('#b89a66', 4, 0.3), GREEN = ramp('#5aa040', 4, 0.36);
  // 小東西：罐子、瓶子、盒子、碗（貨架和桌上用）。(x, y) 是底部中間
  function jar(a, x, y, w, h, R, lid) { const L = lid || R; a.ball(x, y - h / 2, w / 2, h / 2, R, { lift: 0.12 }); a.rect(x - w * 0.3, y - h - 1, w * 0.6, 1.5, L[Math.min(2, L.length - 2)]); a.rect(x - w * 0.3, y - h - 1, w * 0.6, 0.5, L[L.length - 1]); }
  function bottle(a, x, y, h, R) { a.slab(x - 2, y - h * 0.65, 4, h * 0.65, R, { gx: 0.55 }); a.slab(x - 1, y - h, 2, h * 0.38, R, {}); a.rect(x - 1.5, y - h - 0.5, 3, 1, PAL.wood[1]); a.dot(x - 1, y - h * 0.55, R[3]); }
  function box(a, x, y, w, h, R) { a.slab(x - w / 2, y - h, w, h, R, { gx: 0.4, lift: 0.05 }); a.rect(x - w / 2, y - h, w, 0.5, R[3]); a.rect(x - w / 2, y - h * 0.5, w, 0.5, PAL.gold[1]); }
  function bowls(a, x, y, n, R) { for (let i = 0; i < n; i++) a.ball(x, y - 1.2 - i * 1.6, 4, 1.6, R || PORC, { lift: 0.1 }); }
  function shelfGoods(a, x0, x1, y, seed) { // 一層貨架上隨機擺一排貨
    const r = G.rng(seed); let x = x0 + 3;
    while (x < x1 - 4) {
      const k = r() * 6 | 0;
      if (k === 0) { jar(a, x + 3, y, 7, 8, CLAY); x += 9; }
      else if (k === 1) { bottle(a, x + 2, y, 9, [BLUE, JADE, PORC][r() * 3 | 0]); x += 6; }
      else if (k === 2) { box(a, x + 4, y, 8, 5 + (r() * 3 | 0), [LAC, PAL.beam, JADE][r() * 3 | 0]); x += 10; }
      else if (k === 3) { bowls(a, x + 4, y, 2 + (r() * 2 | 0)); x += 10; }
      else if (k === 4) { for (let i = 0; i < 3; i++) a.slab(x + i * 2.5, y - 8, 2.2, 8, PAL.paper, { gx: 0.5 }); a.rect(x, y - 5, 7.5, 1, LAC[2]); x += 10; } // 一綑卷軸
      else { jar(a, x + 3.5, y, 7, 6, BLUE, PORC); for (let i = 0; i < 3; i++) a.dot(x + 1.5 + i * 2, y - 3, PORC[3]); x += 10; }    // 青花罐
      x += 1 + r() * 2;
    }
  }
  function hangString(a, x, y0, n, kind) { // 從橫樑垂下來的一串（大蒜、辣椒、葫蘆）
    a.line(x, y0, x, y0 + n * 3, PAL.straw ? PAL.straw[1] : STRAW[1]);
    for (let i = 0; i < n; i++) { const y = y0 + 2 + i * 3, dx = (i % 2 ? 1 : -1) * 0.8;
      if (kind === 'garlic') a.ball(x + dx, y, 1.8, 1.6, PORC, { lift: 0.15 });
      else if (kind === 'chili') { a.slab(x + dx - 0.7, y - 1, 1.4, 3, LAC, {}); a.dot(x + dx, y - 1.2, GREEN[2]); }
      else { a.ball(x, y + 1.5, 2, 2, PAL.gold, { lift: 0.1 }); a.ball(x, y - 1, 1.3, 1.3, PAL.gold, {}); } }
  }
  // 雜貨鋪的後牆 432x58：深色木板牆、三層貨架擺滿罈罐盒子、橫樑垂下大蒜和辣椒串
  function storeWall() {
    const W = 432, a = new HArt(W, 58);
    a.slab(0, 4, W, 50, DKW, { gy: 0.3, lift: -0.1, noise: 0.03, seed: 5 });
    for (let x = 0; x <= W; x += 72) { a.slab(Math.min(x, W - 5), 4, 5, 50, PAL.beam, { gx: 0.6 }); }
    for (const [y, s] of [[22, 11], [37, 12], [52, 13]]) { shelfGoods(a, 5, W - 5, y - 0.5, s); a.slab(2, y, W - 4, 2.5, LTW, { gy: 0.5 }); a.rect(2, y, W - 4, 0.5, LTW[4]); }
    a.slab(0, 0, W, 5, PAL.beam, { gy: 0.5 }); a.rect(0, 4.5, W, 0.5, PAL.gold[1]);
    for (const [x, k, n] of [[30, 'garlic', 4], [46, 'chili', 5], [150, 'gourd', 2], [300, 'chili', 5], [318, 'garlic', 4], [400, 'gourd', 2]]) hangString(a, x, 5, n, k);
    return a.outline(0.5).canvas();
  }
  // 長櫃台：木頭檯面、正面一格一格的鑲板；goods 是檯面上的東西
  function longCounter(n, goods) {
    const W = n * 24, a = new HArt(W, 34), Gd = PAL.gold;
    a.slab(0, 13, W, 20, LTW, { lift: -0.2, gx: 0.05 });
    for (let x = 3; x < W - 3; x += 24) { a.slab(x, 16, 18, 14, LTW, { lift: -0.08 }); a.rect(x, 16, 18, 0.5, LTW[1]); a.rect(x, 29.5, 18, 0.5, LTW[3]); a.dot(x + 9, 23, Gd[2]); }
    a.slab(0, 9, W, 5, DKW, { gy: 0.4, lift: 0.2 }); a.rect(0, 9, W, 0.5, DKW[4]); a.rect(0, 13.5, W, 0.5, Gd[1]);
    goods(a, W);
    return a.outline().canvas();
  }
  function storeCounter() {
    return longCounter(9, (a, W) => {
      a.slab(14, 3, 20, 7, PAL.beam, {}); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) a.ball(16.5 + i * 3.8, 4.8 + j * 2, 1, 0.8, LAC, {}); a.rect(14, 6.2, 20, 0.5, PAL.gold[2]); // 算盤
      a.rect(60, 1, 0.5, 9, PAL.beam[2]); a.line(52, 2, 68, 2, PAL.beam[2]); for (const x of [52, 68]) { a.line(x, 2, x, 5, PAL.rock[2]); a.ball(x, 6, 3, 1.2, PAL.gold, {}); } a.slab(58, 9, 4, 1, PAL.beam, {}); // 秤
      jar(a, 96, 10, 9, 8, ramp('#e8e0f0', 3, 0.18)); for (let i = 0; i < 6; i++) a.dot(93 + (i % 3) * 3, 5 + (i >> 1 & 1) * 2.5, rgb(['#ff7a7a', '#ffd23a', '#7ad07a'][i % 3])); // 糖罐
      for (let i = 0; i < 3; i++) a.slab(124 + i * 0.5, 7 - i * 1.6, 14, 1.8, i === 1 ? PAL.paper : ramp('#3a5a9a', 3, 0.3), {}); // 帳本
      a.slab(158, 4, 6, 6, PAL.beam, {}); for (const dx of [-1.5, 0, 1.5]) a.line(161 + dx, 4, 161 + dx * 1.6, -0.5, PAL.beam[3]); // 筆筒
      jar(a, 190, 10, 10, 8, CLAY); jar(a, 202, 10, 7, 6, JADE);
    });
  }
  function innCounter() {
    return longCounter(7, (a, W) => {
      a.slab(14, 6, 18, 4, PAL.paper, { lift: 0.1 }); a.rect(23, 6, 0.5, 4, PAL.paper[0]); for (let i = 0; i < 3; i++) { a.line(15.5, 7 + i, 21.5, 7 + i, INK[2]); a.line(24.5, 7 + i, 30.5, 7 + i, INK[2]); } // 攤開的帳本
      a.slab(38, 7, 8, 3, INK, {}); a.line(40, 6, 47, 2, PAL.beam[3]); a.dot(47, 2, INK[0]);                             // 硯台和毛筆
      a.ball(70, 7, 3.5, 3, PAL.gold, { lift: 0.2 }); a.rect(69.5, 3, 1, 1.5, PAL.gold[1]);                                  // 叫人鈴
      a.ball(120, 6.5, 3.6, 4, PORC, { lift: 0.12 }); a.rect(119, 1.5, 2, 2, PORC[2]); for (let i = 0; i < 3; i++) a.dot(118.5 + i * 1.5, 6, BLUE[1]); // 青花瓶
      for (const [dx, dy, c] of [[-2.5, -4, '#ff8ab0'], [0, -6, '#ffd23a'], [2.5, -4.5, '#ff8ab0']]) { a.line(120, 1, 120 + dx, 1 + dy, GREEN[1]); a.ball(120 + dx, 1 + dy, 1.4, 1.4, ramp(c, 3, 0.3), {}); } // 花
      a.slab(88, 5, 12, 5, ramp('#3a5a9a', 3, 0.3), {}); a.rect(88, 5, 12, 0.5, PAL.paper[2]);                               // 登記簿
    });
  }
  // 百子藥櫃 72x48：一格一格的小抽屜，每格有銅拉環和小紙籤；櫃頂擺兩個藥罐
  function herbCabinet() {
    const W = 72, a = new HArt(W, 48);
    a.slab(1, 8, 70, 38, DKW, { gx: 0.3, lift: 0.05 }); a.rect(1, 8, 70, 0.5, DKW[4]);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const x = 4 + i * 11, y = 11 + j * 6.6;
      a.slab(x, y, 10, 5.6, LTW, { lift: -0.05 }); a.rect(x, y, 10, 0.5, LTW[4]); a.rect(x + 3, y + 1, 4, 1.4, PAL.paper[1]); a.dot(x + 5, y + 3.6, PAL.gold[3]); }
    for (const x of [4, 66]) a.slab(x, 45, 3, 3, DKW, {});
    jar(a, 14, 8, 9, 7, CLAY); jar(a, 56, 8, 8, 6, BLUE, PORC); box(a, 35, 8, 10, 4, LAC);
    return a.outline().canvas();
  }
  // 米袋 48x30：兩個麻布袋，一個綁著口、一個敞開露出白米
  function sacks() {
    const a = new HArt(48, 30);
    a.ball(14, 19, 11, 10, BURL, { lift: 0.08 }); a.slab(10, 6, 8, 5, BURL, {}); a.rect(9, 9, 10, 1.5, ROPE[1]);
    a.ball(34, 20, 11, 9, BURL, { lift: 0.1 }); a.ball(34, 12.5, 8.5, 3, PORC, { lift: 0.15 }); a.ball(34, 12, 8.5, 3, BURL, { clip: (x, y) => y > 12.5 });
    for (let i = 0; i < 6; i++) a.dot(29 + i * 2, 12 + (i % 2), PORC[1]);
    a.line(6, 22, 22, 22, BURL[1]); a.line(26, 24, 42, 24, BURL[1]);
    return a.outline().canvas();
  }
  // 布疋架 48x46：木架上一捲捲布，最上層搭一條垂下來的布
  function clothRack() {
    const a = new HArt(48, 46), cols = ['#c83a3a', '#3a6ab0', '#e0b040', '#5aa070', '#a058b0', '#e8e0d0'];
    for (const x of [1, 43]) a.slab(x, 4, 4, 41, PAL.beam, { gx: 0.6 });
    for (const [y, o] of [[16, 0], [29, 2], [42, 4]]) { a.slab(1, y, 46, 2.5, LTW, { gy: 0.5 }); for (let i = 0; i < 5; i++) { const R = ramp(cols[(i + o) % 6], 4, 0.34); a.slab(6 + i * 7.6, y - 9, 7, 9, R, { gx: 0.6 }); a.ball(9.5 + i * 7.6, y - 9, 3.5, 1.2, R, { lift: 0.2 }); } }
    a.slab(1, 3, 46, 2, PAL.beam, {}); a.slab(18, 4, 12, 10, ramp('#d0503a', 4, 0.3), { gx: 0.5 }); for (let x = 19; x < 30; x += 2) a.rect(x, 13.5, 1, 1.5, PAL.gold[2]);
    return a.outline().canvas();
  }
  // 罈罐架 48x46：兩層架子，上層小罐、下層兩個大醬罈
  function jarShelf() {
    const a = new HArt(48, 46);
    for (const x of [1, 43]) a.slab(x, 4, 4, 41, PAL.beam, { gx: 0.6 });
    a.slab(1, 20, 46, 2.5, LTW, { gy: 0.5 }); a.slab(1, 3, 46, 2, PAL.beam, {});
    shelfGoods(a, 4, 44, 20, 31); jar(a, 14, 44, 16, 18, CLAY, DKW); jar(a, 34, 44, 15, 16, ramp('#6a4a3a', 4, 0.3), DKW);
    for (const x of [14, 34]) { a.slab(x - 3, 30, 6, 6, LAC, {}); }
    return a.outline().canvas();
  }
  // 菜籃桌 48x28：矮桌上兩籃菜（青菜、白蘿蔔）和一籃雞蛋
  function basketTable() {
    const a = new HArt(48, 28);
    for (const x of [3, 41]) a.slab(x, 16, 4, 11, DKW, { gx: 0.6 }); a.slab(0, 13, 48, 4, LTW, { gy: 0.5 }); a.rect(0, 13, 48, 0.5, LTW[4]);
    for (const [x, fill] of [[10, 'veg'], [25, 'egg'], [39, 'rad']]) {
      if (fill === 'veg') for (let i = 0; i < 5; i++) a.ball(x - 4 + i * 2, 6 + (i % 2), 2.4, 3, GREEN, { lift: 0.15 });
      if (fill === 'egg') for (let i = 0; i < 5; i++) a.ball(x - 4 + i * 2, 8 - (i % 2) * 1.5, 1.6, 1.9, PAL.paper, { lift: 0.2 });
      if (fill === 'rad') for (let i = 0; i < 3; i++) { a.ball(x - 3 + i * 3, 7, 1.8, 3, PORC, { lift: 0.15 }); a.line(x - 3 + i * 3, 4, x - 3.5 + i * 3, 1, GREEN[2]); }
      a.slab(x - 6, 8, 12, 5, BURL, { gy: 0.4 }); for (let i = 0; i < 4; i++) a.line(x - 5 + i * 3, 8.5, x - 5 + i * 3, 12.5, BURL[1]);
    }
    return a.outline().canvas();
  }
  // 傘罈 24x40：青花大罈插著三把收起來的油紙傘
  function umbrellaJar() {
    const a = new HArt(24, 40);
    for (const [x, c, t] of [[8, '#d04a3a', -1.5], [12, '#e0b040', 0], [16, '#4a9a6a', 1.5]]) { const R = ramp(c, 4, 0.3); a.line(x + t * 4, 2, x, 22, PAL.beam[2]); a.slab(x - 1.5 + t * 2, 6, 3, 14, R, { gx: 0.5 }); a.dot(x + t * 4, 2, PAL.beam[1]); }
    jar(a, 12, 39, 16, 19, PORC, BLUE); a.rect(5, 28, 14, 1, BLUE[1]); for (let i = 0; i < 4; i++) a.dot(7 + i * 3.4, 32, BLUE[1]);
    return a.outline().canvas();
  }
  // 地毯：深色底、金色邊框、中間一個團花
  function rugArt(w, h, R) {
    const a = new HArt(w, h), Gd = PAL.gold;
    a.slab(0, 0, w, h, R, { noise: 0.03, seed: 7 }); a.rect(0, 0, w, 1, R[0]);
    for (const k of [3]) { a.rect(k, k, w - 2 * k, 0.6, Gd[2]); a.rect(k, h - k, w - 2 * k, 0.6, Gd[1]); a.rect(k, k, 0.6, h - 2 * k, Gd[2]); a.rect(w - k, k, 0.6, h - 2 * k, Gd[1]); }
    arcDots(a, w / 2, h / 2, Math.min(w, h) * 0.22 * (w / h > 1.5 ? 1.6 : 1), Math.min(w, h) * 0.22, 0, Math.PI * 2, Gd[2]);
    for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; a.dot(w / 2 + Math.cos(t) * 4, h / 2 + Math.sin(t) * 3, Gd[3]); }
    for (const [x, y] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) { a.dot(x, y, Gd[3]); a.dot(x - 1, y, Gd[1]); a.dot(x + 1, y, Gd[1]); a.dot(x, y - 1, Gd[1]); a.dot(x, y + 1, Gd[1]); }
    return a.canvas();
  }
  // 客棧的後牆 432x58：淺色木格窗牆；兩邊一副對聯「客似雲來／賓至如歸」，中間一幅山水畫，左邊一排小酒罈、右邊掛房門鑰匙的木牌
  function innWall() {
    const W = 432, a = new HArt(W, 58), r = G.rng(3);
    a.slab(0, 4, W, 50, LTW, { gy: 0.3, lift: -0.08 });
    for (let x = 2; x < W; x += 6) a.rect(x, 6, 0.5, 46, LTW[1]); for (let y = 8; y < 52; y += 6) a.rect(0, y, W, 0.5, LTW[1]); // 木格
    for (let x = 0; x <= W; x += 72) a.slab(Math.min(x, W - 5), 4, 5, 50, PAL.beam, { gx: 0.6 });
    a.slab(0, 50, W, 4, PAL.beam, { gy: 0.5 }); a.slab(0, 0, W, 5, PAL.beam, { gy: 0.5 }); a.rect(0, 4.5, W, 0.5, PAL.gold[1]);
    for (const x of [48, 372]) { a.slab(x, 18, 14, 34, LAC, { lift: 0.05 }); a.rect(x, 18, 14, 0.5, LAC[4]); a.rect(x + 6.5, 15, 1, 3, PAL.beam[1]); } // 對聯
    a.slab(186, 22, 60, 26, PAL.paper, { lift: 0.08 }); a.rect(184, 21, 64, 1.5, PAL.beam[2]); a.rect(184, 47.5, 64, 1.5, PAL.beam[2]);              // 山水畫
    for (const [x, h, s] of [[196, 12, 9], [212, 18, 12], [230, 10, 8]]) for (let i = 0; i < s; i++) { a.line(x - s + i, 46, x, 46 - h, ramp('#6a8aa0', 3, 0.3)[1]); a.line(x + s - i, 46, x, 46 - h, ramp('#6a8aa0', 3, 0.3)[i % 2]); }
    a.ball(236, 30, 3, 3, LAC, {}); a.line(192, 40, 236, 40, ramp('#8ab0c0', 3, 0.2)[2]);
    a.slab(92, 34, 70, 2.5, PAL.beam, { gy: 0.5 }); for (let i = 0; i < 6; i++) { jar(a, 98 + i * 11.5, 34, 8, 8, i % 2 ? CLAY : ramp('#6a4a3a', 4, 0.3), DKW); a.slab(96 + i * 11.5, 28, 4, 3.5, LAC, {}); } // 小酒罈
    a.slab(276, 24, 60, 18, DKW, { lift: 0.05 }); for (let i = 0; i < 6; i++) { a.dot(282 + i * 9.6, 27, PAL.gold[3]); a.line(282 + i * 9.6, 27, 282 + i * 9.6, 30, PAL.rock[2]); a.slab(280 + i * 9.6, 30, 4, 7, LTW, {}); a.dot(282 + i * 9.6, 33, LAC[2]); } // 鑰匙牌
    a.outline(0.5);
    return writeOn(writeOn(a.canvas(), ['客', '似', '雲', '來'], 55, 35, 6.5, '#f6cc4a', 8), ['賓', '至', '如', '歸'], 379, 35, 6.5, '#f6cc4a', 8);
  }
  // 酒罈 72x46：三個大酒罈，罈口包紅布、貼一張菱形的「酒」字紅紙
  function wineJars() {
    const W = 72, a = new HArt(W, 46);
    a.slab(0, 40, W, 6, DKW, { gy: 0.4 }); a.rect(0, 40, W, 0.5, DKW[4]);
    for (const [x, s] of [[12, 1], [36, 1.1], [60, 0.95]]) {
      jar(a, x, 41, 20 * s, 26 * s, CLAY); a.ball(x, 41 - 26 * s - 1, 6 * s, 2.4, LAC, { lift: 0.15 }); a.rect(x - 6 * s, 41 - 26 * s, 12 * s, 1, ROPE[1]);
      const cy = 41 - 13 * s; for (let i = -4; i <= 4; i++) { const w = 4 - Math.abs(i); a.rect(x - w, cy + i, w * 2, 1, LAC[i < 0 ? 3 : 2]); }
    }
    const c = a.outline().canvas();
    for (const [x, s] of [[12, 1], [36, 1.1], [60, 0.95]]) writeOn(c, ['酒'], x, 41 - 13 * s, 5.5, '#1e1010', 6, true);
    return c;
  }
  // 往二樓的樓梯 120x62：木階梯從右下往左上，靠牆那側有扶手
  function innStairs() {
    const W = 120, H = 62, a = new HArt(W, H), n = 7;
    for (let i = 0; i < n; i++) { const x = 8 + i * 15, y = H - 8 - i * 7.5; a.slab(x, y, 112 - i * 15, 8, LTW, { gy: 0.5, lift: -0.05 * i }); a.rect(x, y, 112 - i * 15, 0.5, LTW[4]); a.rect(x, y + 3, 112 - i * 15, 0.5, LTW[1]); }
    a.slab(0, 4, 8, H - 4, DKW, { gx: 0.6 });
    for (let i = 0; i <= n; i++) { const x = 8 + i * 15, y = H - 8 - i * 7.5; a.slab(x, y - 12, 2.5, 12, PAL.beam, { gx: 0.6 }); }
    for (let x = 8; x < 8 + n * 15; x += 0.5) { const y = H - 8 - (x - 8) / 2 - 12; a.rect(x, y, 0.5, 2, LAC[2]); a.dot(x, y, LAC[4]); }
    return a.outline().canvas();
  }
  // 飯桌 72x34：方桌配兩張圓凳，桌上一壺茶、兩個杯子、一盤包子
  function diningTable() {
    const a = new HArt(72, 34);
    for (const x of [8, 64]) { a.slab(x - 5, 20, 10, 12, LTW, { gx: 0.55 }); a.ball(x, 20, 6, 2.6, LTW, { lift: 0.2 }); }
    for (const x of [22, 48]) a.slab(x, 16, 3, 16, DKW, { gx: 0.6 });
    a.slab(18, 11, 36, 6, LTW, { gy: 0.5, lift: 0.08 }); a.rect(18, 11, 36, 0.5, LTW[4]); a.rect(18, 16.5, 36, 0.5, LTW[0]);
    a.ball(28, 9, 4, 3.4, JADE, { lift: 0.18 }); a.rect(26.5, 5, 3, 1, JADE[1]); a.line(32, 8, 34.5, 6.5, JADE[2]);
    for (const x of [38, 42]) a.slab(x - 1, 9.5, 2.5, 2, PORC, {});
    a.ball(48, 12.5, 5, 1.6, PORC, { lift: 0.1 }); for (const [dx, dy] of [[-2.5, 0], [0, -0.8], [2.5, 0], [-1.2, -2.4], [1.2, -2.4]]) a.ball(48 + dx, 11 + dy, 1.8, 1.4, PAL.paper, { lift: 0.25 });
    return a.outline().canvas();
  }

  // 代號 → [做圖的函式, 貼地?, 圖左上角相對格子的位移(美術單位), 影子]
  const DECOR = {
    gallery: [gallery, true, 0, -10], runner: [runner, true, 0, 0],
    railing: [railing, false, 0, -24, null], slingRack: [slingRack, false, 0, -44, null], prizeCab: [prizeCab, false, 0, -54, null],
    priceBoard: [priceBoard, false, -2, -32, [12, 21, 9, 3]], barrel: [pelletBarrel, false, 0, -26, [12, 21, 10, 3]],
    bench: [bench, false, 0, -20, [24, 21, 20, 3]], plant: [pottedPlant, false, 0, -36, [12, 21, 9, 3]],
    storeWall: [storeWall, true, 0, -10], storeCounter: [storeCounter, false, 0, -32, null], herbCabinet: [herbCabinet, false, 0, -46, null], sacks: [sacks, false, 0, -28, null],
    clothRack: [clothRack, false, 0, -44, null], jarShelf: [jarShelf, false, 0, -44, null], basketTable: [basketTable, false, 0, -26, [24, 21, 20, 3]], umbrellaJar: [umbrellaJar, false, 0, -38, [12, 21, 8, 3]],
    storeRug: [() => rugArt(144, 72, ramp('#2e4a7a', 5, 0.28)), true, 0, 0], innRug: [() => rugArt(72, 96, ramp('#7a2e3a', 5, 0.28)), true, 0, 0],
    innWall: [innWall, true, 0, -10], innCounter: [innCounter, false, 0, -32, null], wineJars: [wineJars, false, 0, -44, null], stairs: [innStairs, false, 0, -60, null], diningTable: [diningTable, false, 0, -32, [36, 21, 30, 4]]
  };
  const decorCache = {};
  function decorOf(map) {
    if (decorCache[map]) return decorCache[map];
    const flat = [], obj = [];
    for (const [k, tx, ty] of G.maps[map].decor || []) {
      const [fn, isFlat, dx, dy, sh] = DECOR[k], img = once('decor_' + k, fn), x = tx * AT + dx;
      if (isFlat) flat.push({ img, x, y: ty * AT + dy });
      else { const foot = (ty + 1) * AT - 2; obj.push({ img, x, yy: foot + dy, y: foot - 1, sh: sh ? [tx * AT + sh[0], ty * AT + sh[1], sh[2], sh[3]] : null }); }
    }
    return (decorCache[map] = { flat, obj });
  }

  // 圖塊代號 → 要畫的物件 [圖, 錨點x, 錨點y, 影子半徑x, 影子半徑y]
  function objAt(c, tx, ty, at) {
    if ((c === 'K' || c === 'o') && G.heights.hidden(MAPD, tx, ty, c)) return null; // 改畫成岩壁或懸崖的格子（cliffs.js）
    const v = hash2(tx, ty, 77);
    switch (c) {
      case 'T': { const TH = G.terra[MAPD.theme], s = TH && TH.trees ? once('tree_' + MAPD.theme + (v * 6 | 0), () => G.paint.tree(11 + (v * 6 | 0) * 13, false, TH.trees[(v * 6 | 0) % TH.trees.length])) : TH && TH.tree ? once('tree_' + MAPD.theme + (v * 4 | 0), () => G.paint.tree(11 + (v * 4 | 0) * 13, false, TH.tree)) : once('tree' + (v * 4 | 0), () => G.paint.tree(11 + (v * 4 | 0) * 13, false)); return [s, 29 - ((hash2(tx, ty, 78) - 0.5) * 6 | 0), 62, 10, 4, 1]; }
      case 'Y': { const s = once('treeY' + (v * 2 | 0), () => G.paint.tree(77 + (v * 2 | 0) * 7, true)); return [s, 29, 62, 10, 4, 1]; }
      case 'b': { const tm = MAPD.theme, TH = G.terra[tm]; if (TH && TH.bush) return [once('bush_' + tm + (v * 3 | 0), () => G.paint.bush(3 + (v * 3 | 0) * 5, 0, TH.bush)), 15, 23, 11, 4, 0.4]; }
        return [once('bush' + (v * 3 | 0), () => G.paint.bush(3 + (v * 3 | 0) * 5, v * 3 | 0)), 15, 23, 11, 4, 0.4];
      case 'o': case 'Q': { const D = MAPD, ring = (x, y) => { const q = at(x, y); return (q === 'o' || q === 'Q') && !G.heights.hidden(D, x, y, 'o'); }; // 圍成一圈的石頭：立石
        if (D.heights && (ring(tx - 1, ty) || ring(tx + 1, ty) || ring(tx, ty - 1) || ring(tx, ty + 1))) return [G.heights.menhir(hash2(tx, ty, 78) * 7 | 0, G.terra[D.theme], D.theme, !ring(tx, ty - 1) && [2, 3, 4, 5, 6].some(k => ring(tx, ty - k) || 'vaMm'.includes(at(tx, ty - k) || ' '))), 15 + (hash2(tx, ty, 79) - 0.5) * 5, 41 + hash2(tx, ty, 80) * 5, 11, 4]; }
        if (SNOWMAP) return [once('srock' + (v * 3 | 0), () => G.paint.rock(4 + (v * 3 | 0) * 5, null, SNOWC)), 14, 19, 11, 4]; // 'Q' 是障眼法變出來的假石頭，長得跟當地的石頭一模一樣
        { const tm = MAPD.theme, TH = G.terra[tm] || G.halls[tm]; if (TH && TH.rock) return [once('rock_' + tm + (v * 5 | 0), () => G.paint.rock(4 + (v * 5 | 0) * 5, TH.rock)), 14, 19, 11, 4]; }
        return [once('rock' + (v * 3 | 0), () => G.paint.rock(4 + (v * 3 | 0) * 5)), 14, 19, 11, 4];
      case 'E': { const TH = G.terra[MAPD.theme]; if (TH && TH.pine) return [once('pineN' + (v * 4 | 0), () => G.paint.pine(7 + (v * 4 | 0) * 5, TH.pine, TH.pal.grass)), 22, 64, 12, 4, 1]; }
        return [once('pine' + (v * 3 | 0), () => pine(7 + (v * 3 | 0) * 5)), 20, 62, 13, 4];
      case 'I': return [once('iceblock', iceBlock), 12, 27, 0, 0];
      case 'v': return [once('crack', crackRock), 15, 24, 12, 4];
      case 'j': case 'J': return [once('sw' + c, () => switchPost(c === 'J')), 10, 29, 8, 3];
      case 'L': return [once('lantern', lantern), 9, 42, 6, 2];
      case 'f': return [once('fence', fence), 13, 21, 0, 0];
      case 'G': { const tm = MAPD.theme, TH = G.terra[tm]; if (TH) return [once('tomb_' + tm + (v * 4 | 0), () => G.paint.tomb(v * 4 | 0, G.terra.grave.rock, TH.pal.grass)), 17, 34, 11, 3]; }
        return [once('grave' + (v * 2 | 0), () => grave(v * 2 | 0)), 11, 24, 9, 3];
      case 'X': { const f = at(tx - 1, ty) === 'X' ? -2 : at(tx + 1, ty) === 'X' ? 2 : 0; return [once('lion' + f, () => lion(f)), 15, 32, 13, 4]; }
      case 'B': { const TH = G.terra[MAPD.theme]; if (TH && TH.bamboo) return [once('bambooN' + (v * 5 | 0), () => G.paint.bamboo(90 + (v * 5 | 0) * 7, TH.bamboo)), 19 - ((hash2(tx, ty, 78) - 0.5) * 6 | 0), 78, 11, 3, 0.4]; }
        return [once('bamboo' + (v * 3 | 0), () => bamboo(90 + (v * 3 | 0))), 17, 76, 12, 3];
      case 'c': return [once('counter', counter), 13, 23, 0, 0];
      case 'K': { const tm = MAPD.theme, TH = G.terra[tm]; if (TH && TH.dead) { const i = v * 5 | 0, sm = 'oQG'.includes(at(tx, ty - 1) || ' ') || 'oQG'.includes(at(tx, ty - 2) || ' '); return [once('dead_' + tm + i + sm, () => G.paint.deadTree(140 + i * 13, TH.dead, sm)), 30 - ((hash2(tx, ty, 78) - 0.5) * 8 | 0), 60, 8, 3, 0.35]; } }
        return [once('dead' + (v * 3 | 0), () => deadTree(140 + (v * 3 | 0) * 13)), 18, 46, 9, 3];
      case 'z': return [once('barricade', barricade), 12, 27, 0, 0];
      case 'U': return [G.spr.brazierU, 10, 29, 8, 3];                                               // 燭台（沒點）
      case 'V': return [G.spr.brazierV[Math.floor(NOW * 7 + tx * 0.7) % 2], 10, 29, 8, 3];          // 燭台（點著，火苗搖動）
      case 'M': return [G.spr.miasma[Math.floor(NOW * 2 + tx * 0.5 + ty * 0.3) % 2], 12, 27, 0, 0]; // 陰氣
      case 'Z': return [G.spr.slab, 12, 24, 0, 0];
      case '4': { if (at(tx, ty - 1) === '4') return null; const f = Math.floor(NOW * 8) % 4; return [G.spr.wheel[G.st.flags['rev_' + G.st.map] ? 3 - f : f], 16, 22, 0, 0]; } // 水車：上下兩格一組，順著水流的方向轉
      case '1': return [G.spr.shootTile, 10, 22, 8, 2];                                                   // 竹筍
      case '3': return [G.spr.rootClump, 13, 37, 12, 3];
      case '8': case '9': return [G.spr.crystal[c === '9' ? 1 : 0], 10, 33, 10, 3];
      case '*': return [G.spr.source[Math.floor(NOW * 3 + tx) % 2], 24, 31, 0, 0];   // 毒泉源頭：冒著毒泡
      case '-': return [G.spr.source[2], 24, 31, 0, 0];                             // 淨化過的泉眼
      case '(': return [G.spr.bigshroom, 9, 31, 10, 3];                             // 巨大毒菇
      case '@': { const rv = G.st && G.st.flags['rev_' + G.st.map] ? -1 : 1, f = ((Math.floor(NOW * 7) * rv) % 4 + 4) % 4; return [G.spr.mill[f], 20, 63, 15, 4]; } // 大風車：扇葉一直轉，方向切換後倒著轉                  // 冰晶（亮／還沒亮）                                              // 竹根叢                                                    // 墓門的石板
      case 'A': return [G.spr.sandpile, 12, 21, 0, 0];                                                // 沙堆
      case 'C': return [G.spr.cactus[v * 2 | 0], 11, 33, 8, 3];                                       // 仙人掌
      case 'x': return [G.spr.pillar[v * 2 | 0], 9, 35, 9, 3];                                        // 斷掉的石柱
      case 'e': return [G.spr.post[0], 8, 33, 7, 3];                                                   // 雷樁（沒電）
      case 'g': return [G.spr.post[1 + (Math.floor(NOW * 8 + tx) % 2)], 8, 33, 7, 3];                  // 雷樁（充飽電）
      case 'm': return [G.spr.tgate[Math.floor(NOW * 3 + tx * 0.7) % 3 === 0 ? 1 : 0], 12, 27, 0, 0]; // 雷門
      case 'a': return [G.spr.toxic[Math.floor(NOW * 2 + tx * 0.5 + ty * 0.3) % 2], 12, 27, 0, 0]; // 毒瘴
      case '%': return [G.spr.gearblade[Math.floor(NOW * 12 + tx) % 2], 12, 27, 0, 0];                    // 刀輪閘（一直轉）
      case '$': return [G.spr.crate, 12, 23, 11, 3];                                                     // 木箱
      case '|': return [G.spr.chimney, 10, 41, 9, 3];                                                    // 煙囪
      case 'n': case 'N': case 'q': case '!': case '?': case '/': { // 門寬兩格：只在第一格（最左或最上那格）畫整扇門
        const ring = '?/'.includes(c) ? Math.max(0, (MAPD.gears || []).findIndex(g => [...(g.on || []), ...(g.off || [])].some(q => q[0] === tx && q[1] === ty))) : 0; // 齒輪閘門：哪一環（左環紅、右環藍）
        if (at(tx - 1, ty) === c || at(tx + 1, ty) === c) { if (at(tx - 1, ty) === c) return null; return [once('door' + c + ring, () => door(c, false, ring)), 12, 25, 0, 0]; }
        if (at(tx, ty - 1) === c) return null; return [once('doorV' + c + ring, () => door(c, true, ring)), 14, 21, 0, 0];
      }
      case '`': { const gs = MAPD.gears || [], i = Math.max(0, gs.findIndex(g => g.lever[0] === tx && g.lever[1] === ty)); return [G.spr.lever[i % 2][G.gearOn && G.gearOn(i) ? 1 : 0], 16, 37, 13, 4]; } // 大搖桿：往左倒／往右倒
    }
    return null;
  }
  function flatAt(c, tx, ty, at) {
    switch (c) {
      case '=': { const cap = (at(tx, ty - 1) === '=' ? 0 : 0) | (at(tx - 1, ty) === '=' ? 0 : 1) | (at(tx + 1, ty) === '=' ? 0 : 2); return once('bridge' + cap, () => bridgeTile(cap)); }
      case 'S': return once('stairsDown', () => stairs(false));
      case 'u': return once('stairsUp', () => stairs(true));
      case 's': return once('stump', stump);
      case '[': case ']': return once('lift' + c, () => liftTile(c === ']'));
      case '2': return G.spr.shootCut;                                                                // 割掉的竹筍
      case '^': return once('rug', rug);
      case 'o': case 'i': case '7': { // 冰面（湖面上凍住的石頭，底下也畫冰面）；鏡冰也先畫成冰面，上面再疊一層亮光
        const ic = (x, y) => { const q = at(x, y); return q === 'i' || q === '7' || (q === 'o' && (at(x - 1, y) === 'i') + (at(x + 1, y) === 'i') + (at(x, y - 1) === 'i') + (at(x, y + 1) === 'i') >= 2); };
        if (!ic(tx, ty)) return null; { const md = MAPD, TH = G.terra[md.theme]; if (TH && TH.ice && 'io'.includes(md.base[ty][tx])) return null; } // 原本就結冰的湖：已經畫在地面裡了
        const m = (ic(tx, ty - 1) ? 0 : 1) | (ic(tx, ty + 1) ? 0 : 2) | (ic(tx - 1, ty) ? 0 : 4) | (ic(tx + 1, ty) ? 0 : 8), u = tx & 7, w = ty & 7; return once('ice' + m + '_' + u + w, () => iceTile(m, u, w));
      }
    }
    return null;
  }

  // 影子：像素化的橢圓，兩層（外淡內濃）
  const shadowCache = {};
  // 影子：用 R 倍密度畫，邊緣比較圓滑；中間深、外圈淺
  function shadow(rx, ry) {
    const k = rx + ',' + ry; if (shadowCache[k]) return shadowCache[k];
    const W = (rx * 2 + 1) * R, H = (ry * 2 + 1) * R, a = new Art(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = ((x + 0.5) / R - rx - 0.5) / (rx + 0.5), v = ((y + 0.5) / R - ry - 0.5) / (ry + 0.5), r2 = u * u + v * v;
      if (r2 <= 1) a.px(x, y, [18, 22, 44], r2 < 0.45 ? 110 : r2 < 0.8 ? 86 : 64);
    }
    return (shadowCache[k] = G.hd(a.canvas(), R));
  }

  // ───────────── 特效的小工具：最小單位是一個真正的像素（1/R 個美術單位）─────────────
  const FP = 1 / R, snap = v => Math.round(v * R) / R;
  function dot(x, y, w, h, c) { if (c) ctx.fillStyle = c; ctx.fillRect(snap(x), snap(y), Math.max(FP, snap(w)), Math.max(FP, snap(h))); }
  // 像素圓：一列一列填，邊緣是乾淨的階梯
  function disc(cx, cy, r, c) {
    r = snap(r); if (r < FP) return; cx = snap(cx); cy = snap(cy); if (c) ctx.fillStyle = c;
    for (let yy = -r; yy < r - 1e-6; yy += FP) { const m = yy + FP / 2, w = snap(Math.sqrt(Math.max(0, r * r - m * m))); if (w > 0) ctx.fillRect(cx - w, cy + yy, w * 2, FP); }
  }
  // 一團煙／雲：先畫全部的暗邊，再畫本體，最後畫亮面，團和團之間才不會互相蓋出暗線
  function cluster(list, rim, body, hi) {
    for (const [x, y, r] of list) disc(x, y, r, rim);
    for (const [x, y, r] of list) disc(x - FP, y - FP, r - FP, body);
    if (hi) for (const [x, y, r] of list) if (r >= 2.5) disc(x - r * 0.38, y - r * 0.42, r * 0.32, hi);
  }
  // 十字星光：中心亮點＋四道細光芒
  function twinkle(x, y, len, core, ray) {
    x = snap(x); y = snap(y); len = snap(len);
    if (len > 0) { ctx.fillStyle = ray; ctx.fillRect(x - len, y, len * 2 + FP, FP); ctx.fillRect(x, y - len, FP, len * 2 + FP); }
    ctx.fillStyle = core; ctx.fillRect(x - FP, y, FP * 3, FP); ctx.fillRect(x, y - FP, FP, FP * 3);
  }
  // 碎片：上緣亮、下緣暗的小方塊（C = [暗, 中, 亮]）
  function chip(x, y, w, h, C) { x = snap(x); y = snap(y); w = Math.max(FP * 2, snap(w)); h = Math.max(FP * 2, snap(h)); dot(x, y, w, h, C[1]); dot(x, y, w - FP, FP, C[2]); dot(x + FP, y + h - FP, w - FP, FP, C[0]); }
  // 一道往外飛的光芒：頭亮、尾巴漸暗
  function streak(x, y, a, len, head, tail) { const n = Math.max(1, Math.round(len * R)); for (let i = 0; i < n; i++) { const s = i * FP; dot(x + Math.cos(a) * s, y + Math.sin(a) * s, FP, FP, i > n * 0.55 ? head : tail); } }
  // ───────────── 飄落的粒子 ─────────────
  const parts = [];
  // ── 野外的陣雨（st.rain 0～1：雨的大小，慢慢變大、慢慢停）──
  // 地上：每一點水花只閃一下，換個地方再濺；落在水面上是一圈往外擴的漣漪，落在地上是一小圈水花加兩滴往上彈的水珠
  function rainSplash(st, wet, at, camX, camY) {
    const n = Math.round(70 * wet), P = 0.42;
    for (let i = 0; i < n; i++) {
      const u = st.t / P + i * 0.618, slot = Math.floor(u), age = u - slot;
      const sx = hash2(slot, i, 91) * (VW + 20) - 10, sy = hash2(slot, i, 92) * (VH + 20) - 10, c = at(Math.floor((sx + camX) / AT), Math.floor((sy + camY) / AT));
      if ((c === '#' || c === 'K') && G.heights.drop(G.maps[st.map], Math.floor((sx + camX) / AT), Math.floor((sy + camY) / AT))) continue; // 懸崖外面：雨直接落下去
      if ('~=rt'.includes(c || '#')) { // 水面：一圈漣漪
        ctx.globalAlpha = (1 - age) * 0.8; ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = FP * 2; ctx.beginPath(); ctx.ellipse(snap(sx), snap(sy), 1.5 + age * 8, 0.8 + age * 3.4, 0, 0, 6.29); ctx.stroke();
        if (age > 0.3) { ctx.globalAlpha = (1 - age) * 0.5; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(snap(sx), snap(sy), (age - 0.3) * 8, (age - 0.3) * 3.4, 0, 0, 6.29); ctx.stroke(); }
      } else if (age < 0.5) { // 地上：小水花
        const k = age / 0.5; ctx.globalAlpha = (1 - k) * 0.85; ctx.strokeStyle = '#e4f0ff'; ctx.lineWidth = FP * 2; ctx.beginPath(); ctx.ellipse(snap(sx), snap(sy), 1 + k * 3, 0.5 + k * 1.2, 0, 0, 6.29); ctx.stroke();
        dot(sx - 1 - k * 2, sy - 1 - k * 3 + k * k * 3, FP * 2, FP * 2, '#f0f8ff'); dot(sx + 1 + k * 2, sy - 1 - k * 2.4 + k * k * 2.4, FP * 2, FP * 2, '#f0f8ff');
      }
    }
    ctx.globalAlpha = 1;
  }
  // 空中：斜斜落下的雨絲（比鳴雷山的雷雨密，有遠有近：遠的細短、淡，近的長、亮）＋整個畫面暗一點、偏藍
  function rainFx(st, wet, camX, camY) {
    ctx.fillStyle = `rgba(18,26,56,${0.36 * wet})`; ctx.fillRect(0, 0, VW, VH);
    const n = Math.round(170 * wet);
    for (const [far, col, sp, len] of [[1, 'rgba(190,208,240,0.5)', 260, 10], [0, 'rgba(232,240,255,0.78)', 380, 17]]) {
      ctx.strokeStyle = col; ctx.lineWidth = far ? FP : FP * 2; ctx.beginPath();
      for (let i = far; i < n; i += 2) {
        const v = sp * (0.85 + hash2(i, 0, 93) * 0.3), x0 = hash2(i, 1, 93) * VW, y0 = hash2(i, 2, 93) * VH;
        let x = x0 - st.t * v * 0.26 - camX * (far ? 0.1 : 0.25), y = y0 + st.t * v - camY * (far ? 0.1 : 0.25);
        x = snap(((x % VW) + VW) % VW) + FP / 2; y = snap(((y % VH) + VH) % VH);
        ctx.moveTo(x, y); ctx.lineTo(x - len * 0.26, y + len);
      }
      ctx.stroke();
    }
  }
  function particles(st, kind, camX, camY) {
    if (!kind) return;
    while (parts.length < 26) parts.push({ x: Math.random() * VW, y: Math.random() * VH, p: Math.random() * 6.28, s: 0.6 + Math.random() * 0.8 });
    if (kind === 'rain') { // 鳴雷山的雨：斜斜落下的細長雨絲（一個像素寬，前端比較亮）
      const seg = (c, a, b) => { ctx.strokeStyle = c; ctx.lineWidth = FP; ctx.beginPath(); parts.forEach((q, i) => { const t = st.t * (0.9 + q.s * 0.3); let x = q.x - t * 90 - camX * 0.2 + i * 37, y = q.y + t * 300 - camY * 0.2; x = ((x % VW) + VW) % VW; y = ((y % VH) + VH) % VH; x = snap(x) + FP / 2; y = snap(y); ctx.moveTo(x - 4 * a, y + 13 * a); ctx.lineTo(x - 4 * b, y + 13 * b); }); ctx.stroke(); };
      seg('rgba(190,210,240,0.42)', 0, 0.75); seg('rgba(235,242,255,0.7)', 0.75, 1); return;
    }
    if (kind === 'bubble') { // 河底水府：一顆顆往上冒的小氣泡，左右輕輕晃，大小不一
      parts.forEach((q, i) => {
        const t = st.t * q.s; let x = q.x + Math.sin(t * 2.2 + q.p) * 4 - camX * 0.1, y = q.y - t * 22 - camY * 0.1;
        x = snap(((x % VW) + VW) % VW); y = snap(((y % VH) + VH) % VH); const big = i % 4 === 0;
        ctx.globalAlpha = 0.55; ctx.strokeStyle = '#c8f4ff'; ctx.lineWidth = FP; ctx.beginPath(); ctx.arc(x, y, big ? 2.5 : 1.5, 0, 6.29); ctx.stroke();
        ctx.globalAlpha = 0.9; dot(x - (big ? 1 : 0.5), y - (big ? 1 : 0.5), FP, FP, '#ffffff');
      });
      ctx.globalAlpha = 1; return;
    }
    const col = kind === 'petal' ? ['#ffb4c8', '#fff0f4', '#ff90b0'] : kind === 'leaf' ? ['#9ad860', '#6ab040', '#c8e890'] : kind === 'ember' ? ['#ffb040', '#ff7020', '#ffe080'] : kind === 'spirit' ? ['#8affc8', '#c8ffe8', '#5ad8a8'] : kind === 'snow' ? ['#ffffff', '#e8f2ff', '#d0e4f8'] : kind === 'sand' ? ['#f0d8a0', '#d8b070', '#fff0c8'] : kind === 'spore' ? ['#c8f080', '#a8d060', '#d8b0f0'] : kind === 'gleam' ? ['#fff0b0', '#ffe066', '#ffffff'] : ['#fff6d8', '#e8e0ff'];
    const ember = kind === 'ember' || kind === 'spirit' || kind === 'spore' || kind === 'gleam', snow = kind === 'snow', sand = kind === 'sand', leafy = kind === 'leaf' || kind === 'petal'; // 鬼火般的青綠光點（荒墳坡、古墓）跟火星一樣往上飄 // 火星：慢慢往上飄，一閃一閃；雪花：慢慢往下飄、左右晃；沙漠：細沙被風颳著橫著飛
    const core = kind === 'ember' ? '#fff4c0' : kind === 'spirit' ? '#f0fff8' : kind === 'spore' ? '#f4ffd8' : '#ffffff';
    parts.forEach((q, i) => {
      const t = st.t * q.s;
      let x = q.x + t * (kind === 'dust' ? 3 : ember ? 4 : snow ? 5 : sand ? 60 : 14) + Math.sin(t * 1.7 + q.p) * (snow ? 10 : 6) - camX * 0.15, y = q.y + t * (kind === 'dust' ? -2 : ember ? -16 : snow ? 13 : sand ? 4 : 9) + Math.cos(t * 1.3 + q.p) * 3 - camY * 0.15;
      x = snap(((x % VW) + VW) % VW); y = snap(((y % VH) + VH) % VH);
      ctx.globalAlpha = kind === 'dust' ? 0.35 + Math.sin(t * 2 + q.p) * 0.25 : ember ? 0.5 + Math.sin(t * 4 + q.p) * 0.4 : 0.9;
      if (snow) { // 小雪花：圓圓的一點，右下一點陰影；每三片有一片是六角形的大雪花
        ctx.globalAlpha = 0.85;
        if (i % 3 === 0) { const c = col[2]; dot(x - 2, y, 4 + FP, FP, c); dot(x, y - 2, FP, 4 + FP, c); for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) dot(x + a, y + b, FP, FP, c); dot(x - FP, y - FP, FP * 3, FP * 3, '#ffffff'); }
        else { disc(x + 1, y + 1, 1, col[i % 2]); dot(x + 1, y + 1.5, FP, FP, col[2]); }
        return;
      }
      if (sand) { ctx.globalAlpha = 0.55 + Math.sin(t * 3 + q.p) * 0.2; const L = i % 3 ? 3 : 5; dot(x, y, L, FP, col[i % 3]); dot(x + L - 1, y, 1, FP, col[2]); if (i % 2) dot(x + 1, y + FP, L - 2, FP, col[1]); return; }
      if (leafy) { // 葉子、花瓣：邊轉邊飄，正面時寬、側面時窄；有一條葉脈或亮邊
        const s = Math.sin(t * 3 + q.p), c = col[i % 3], d = kind === 'leaf' ? '#3e7a34' : '#e07098';
        if (s > 0.35) { dot(x, y + FP, 3, 1, c); dot(x + FP, y, 2, FP, c); dot(x + FP, y + FP, 2, FP, col[2] === c ? col[0] : col[2]); dot(x + 2, y + 1 + FP, 1, FP, d); }
        else if (s > -0.35) { dot(x + FP, y, 1, 2, c); dot(x + FP, y, FP, 1, col[2] === c ? col[0] : col[2]); dot(x + 1, y + 1 + FP, FP, FP, d); }
        else { dot(x, y, 2.5, 1, c); dot(x + FP, y + 1, 2, FP, d); }
        return;
      }
      if (ember) { // 火星、鬼火、孢子：一圈淡光包著亮亮的核心
        const c = col[i % col.length]; ctx.globalAlpha *= 0.55; dot(x - FP, y, FP * 4, FP * 2, c); dot(x, y - FP, FP * 2, FP * 4, c);
        ctx.globalAlpha = Math.min(1, ctx.globalAlpha / 0.55); dot(x, y, FP * 2, FP * 2, Math.sin(t * 4 + q.p) > 0.3 ? core : c); return;
      }
      ctx.fillStyle = col[i % col.length]; dot(x, y, kind === 'dust' ? 1 : 1.5, FP * 2); if (kind !== 'dust' && Math.sin(t * 3 + q.p) > 0) dot(x + 1, y + 1, FP, FP);
    });
    ctx.globalAlpha = 1;
  }

  // ───────────── 雲海（第 10 區）─────────────
  // 地面缺口底下的天空：上深下淺的藍天，幾團大大的白雲跟著鏡頭慢慢錯開（比地面移動得慢，看起來很遠）
  function skyBack(st, camX, camY) {
    const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#5a78d0'); g.addColorStop(0.6, '#9ab4ec'); g.addColorStop(1, '#d4e0fa');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 9; i++) { // 一朵朵的雲：遠的淡、小、慢，近的亮、大、快
      const L = i % 3, sp = 0.2 + L * 0.12, im = skyCloud(i % 4), z = [0.5, 1, 1][L], w = 230 * z, h = 110 * z, X = ((i * 173 + st.t * (3 + L * 3) - camX * sp) % (VW + 300) + VW + 300) % (VW + 300) - 290, Y = ((i * 97 - camY * sp) % (VH + 140) + VH + 140) % (VH + 140) - 125;
      ctx.globalAlpha = [0.4, 0.6, 0.85][L]; ctx.drawImage(im, Math.round(X * R) / R, Math.round(Y * R) / R, w, h);
    }
    ctx.globalAlpha = 1;
  }
  const SKYC = []; // 天空的雲：一團團圓球疊起來，上面亮、底下淡紫，邊緣散開
  function skyCloud(n) {
    if (SKYC[n]) return SKYC[n]; const W = 460, H = 220, c = G.mk(W, H), g = c.getContext('2d'), I = g.createImageData(W, H), B = [], CL = [[178, 190, 232], [198, 208, 242], [218, 226, 250], [236, 241, 255], [255, 255, 255]];
    for (let i = 0; i < 16; i++) { const u = (i + 0.5) / 16 * 2 - 1, k = 1 - u * u; B.push([W / 2 + u * W * 0.4, H * 0.66 - k * hash2(i, n, 401) * H * 0.36, 20 + k * (26 + hash2(i, n, 402) * 26)]); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let d = 0, s = 0, best = -9; for (const [a, b, r] of B) { const q = 1 - Math.hypot(x - a, (y - b) * 1.15) / r; if (q > 0) d += q; if (q > best) { best = q; s = -(y - b) / r * 0.5 - (x - a) / r * 0.2; } }
      if (!d) continue; d += (vnoise(x / 16, y / 12, 403 + n) - 0.5) * 0.5 * Math.min(1, d * 3); const a = Math.min(1, Math.max(0, d * 2.6)) * Math.min(1, Math.max(0, (H * 0.86 - y) / 46)); if (a <= 0.02) continue;
      const v = 0.62 + s * 0.6 - (y / H - 0.45) * 0.5 + (vnoise(x / 20, y / 14, 409 + n) - 0.5) * 0.3, C = CL[Math.max(0, Math.min(4, Math.floor(v * 5 + (hash2(x >> 1, y >> 1, 3) - 0.5) * 0.5)))], i = (y * W + x) * 4; I.data[i] = C[0]; I.data[i + 1] = C[1]; I.data[i + 2] = C[2]; I.data[i + 3] = Math.round(a * 6) / 6 * 255;
    }
    g.putImageData(I, 0, 0); return (SKYC[n] = c);
  }
  // 浮雲一格 24x24（兩種樣子）：軟綿綿的一塊雲，邊緣是一團團的
  const PHASE = [0, 1].map(v => {
    const N = AT * R, a = new Art(N, N), CL = ramp('#eef0fc', 5, 0.22); // R 倍密度：雲團的邊緣比較圓滑
    for (const [x, y, r] of v ? [[6, 8, 6.5], [16, 7, 7], [9, 16, 7], [18, 16, 6], [12, 12, 8]] : [[7, 7, 7], [17, 9, 6.5], [6, 17, 6], [16, 17, 7], [12, 12, 8]]) a.ball(x * R, y * R, r * R, r * 0.9 * R, CL, { lift: 0.12 });
    for (let x = 0; x < N; x++) for (let y = N - 1; y >= 0; y--) if (a.has(x, y)) { a.px(x, y, rgb('#b8b4d8')); for (let k = 1; k < R + 1; k++) if (y - k >= 0 && a.has(x, y - k)) a.px(x, y - k, rgb(k < R ? '#c2bee0' : '#ccc8e6')); break; } // 底下一點影子
    return G.hd(a.canvas(), R);
  });

  // ───────────── 每幀繪製 ─────────────
  const DIRS = [[0, 1], [0, -1], [-1, 0], [1, 0]];
  const ENTGLOW = { wisp: [46, [90, 200, 255], 0.8], lanternghost: [58, [120, 255, 200], 0.8], magma: [46, [255, 120, 50], 0.7], firebat: [40, [255, 130, 60], 0.6], salamander: [40, [255, 120, 50], 0.5], ballspark: [46, [150, 210, 255], 0.8], stormlet: [36, [160, 200, 255], 0.5], tbird: [36, [255, 240, 140], 0.4], shroom: [36, [200, 120, 255], 0.5], icecrystal: [40, [150, 220, 255], 0.5], jelly: [34, [140, 220, 255], 0.5] },
    SHOTGLOW = { flame: [84, [255, 150, 70], 0.9], fire: [84, [255, 150, 70], 0.9], ghostfire: [64, [120, 230, 255], 0.8], crescent: [84, [255, 200, 100], 0.8], ray: [60, [255, 230, 150], 0.7], zap: [70, [160, 210, 255], 0.8], ice: [60, [150, 220, 255], 0.7], iceShot: [80, [150, 220, 255], 0.8], iceShard: [44, [150, 220, 255], 0.5], bolt: [64, [110, 190, 255], 0.6], gbolt: [60, [190, 110, 255], 0.8], pureShot: [70, [180, 250, 255], 0.7], sparkShot: [56, [160, 210, 255], 0.8], poisonShot: [44, [170, 230, 80], 0.5], bubble: [40, [160, 235, 90], 0.45], leafdart: [36, [150, 240, 110], 0.4] }, CYANGLOW = [96, 226, 255];
  // 站在房子或樹的影子裡：人物也暗下來
  function inShade(M, at, k, px, py) {
    for (const h of M.houses) { const v = (py - (h.y1 + 1) * AT + 3) / k[1], H = (h.y1 - h.y0 + 1) * AT * 0.72, x = px - v * k[0]; if (v > 0 && v < H && x > h.x0 * AT && x < (h.x1 + 1) * AT) return true; }
    const qx = px - 40 * k[0], qy = py - 40 * k[1], tx = Math.floor(qx / AT), ty = Math.floor(qy / AT);
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = at(tx + i, ty + j); if ((c === 'T' || c === 'Y') && ((qx - (tx + i) * AT - 12) / 20) ** 2 + ((qy - (ty + j) * AT - 21) / 6) ** 2 < 1) return true; }
    return false;
  }
  const CASTS = { npc: 1, sign: 1, chest: 1, pot: 1, block: 1, sentry: 1, board: 1, altar: 1 }, NOCAST = { carp: 1, turret: 1, sandworm: 1, twister: 1, ghosthand: 1, mirage: 1, leech: 1 };
  function draw(st, opt) {
    opt = opt || {};
    const M = mapOf(st.map), grid = st.grid, mw = st.mw, mh = st.mh, indoor = !!G.maps[st.map].indoor;
    MAPD = G.maps[st.map]; const theme = MAPD.theme; SNOWMAP = theme === 'snow'; NOW = st.t;
    const at = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh ? grid[y][x] : null;
    // 鏡頭對齊到畫面緩衝區的像素（R 倍解析度）：只對齊到 1 倍像素的話，走路時背景一格動 2、一格動 1，看起來一頓一頓的
    const camX = Math.round(st.cam.x * K * R) / R, camY = Math.round(st.cam.y * K * R) / R, A = v => Math.round(v * K);
    bctx.setTransform(R, 0, 0, R, 0, 0); bctx.imageSmoothingEnabled = false; bctx.globalAlpha = 1; bctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0c0a12'; ctx.fillRect(0, 0, VW, VH);
    if (G.maps[st.map].sky) skyBack(st, camX, camY); // 雲海：地面的缺口底下看得到天空和慢慢飄過的雲
    if (G.maps[st.map].heights && G.maps[st.map].heights.abyss) G.heights.back(ctx, st, camX, camY, G.maps[st.map], G.terra[theme]); // 懸崖底下的山峰和雲霧
    const x0 = Math.floor(camX / AT), y0 = Math.floor(camY / AT), x1 = x0 + Math.ceil(VW / AT), y1 = y0 + Math.ceil(VH / AT);
    // 1. 水（在地面底下，地面在水的位置是透明的）
    const wf = Math.floor(st.t * 3) % 4, lavaMap = !!G.maps[st.map].lava, lf = Math.floor(st.t * 1.6) % 4;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const c = at(tx, ty);
      if (c === 'l' || (c === '=' && lavaMap)) { ctx.drawImage(LAVA[lf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, tx * AT - camX, ty * AT - camY, AT, AT); continue; } // 熔岩（熔岩地圖的橋底下也是熔岩）
      if (c === '6') { coolRock(tx, ty, tx * AT - camX, ty * AT - camY); continue; } // 被水澆熄的熔岩
      if (c === 'p') { ctx.drawImage(POISON[wf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, tx * AT - camX, ty * AT - camY, AT, AT); continue; } // 毒沼
      if (c === '&') { ctx.drawImage(POISON[wf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, tx * AT - camX, ty * AT - camY, AT, AT); ctx.fillStyle = 'rgba(20,8,28,0.5)'; ctx.fillRect(tx * AT - camX, ty * AT - camY, AT, AT); continue; } // 毒水溝：比毒沼更深更暗
    }
    const WV = { x0, y0, x1, y1, camX, camY, t: st.t }, md1 = G.maps[st.map]; // 水（water.js）
    if (!M.shore && M.foam) M.shore = G.water.shoreMap(md1.base, mw, mh, c => '~=rt4'.includes(c));
    G.water.surface(ctx, at, WV, c => c && '~rt4'.includes(c) || (c === '=' && !lavaMap), indoor ? null : md1.flow, M.shore);
    // 2. 地面、浪花、貼地的東西（橋、樓梯、樹樁、地毯）
    ctx.drawImage(M.ground, -camX, -camY);
    if (M.foam) { const F = (i, a) => { if (a > 0.02) { ctx.globalAlpha = a; ctx.drawImage(M.foam.imgs[i], M.foam.x - camX, M.foam.y - camY); } }; F(0, 0.85); F(1, 0.8 * Math.max(0, Math.sin(st.t * 1.5))); F(2, 0.55 * Math.max(0, Math.sin(st.t * 1.5 - 1))); ctx.globalAlpha = 1; } // 岸邊：貼著岸的白線一直都在，外面兩圈一波波推出去
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) { const f = flatAt(at(tx, ty), tx, ty, at); if (f) ctx.drawImage(f, tx * AT - camX + ((AT - G.iw(f)) >> 1), ty * AT - camY + ((AT - G.ih(f)) >> 1)); }
    // 迷宮地上的洞（0）：黑漆漆的，上緣看得到洞壁（往下一層的落差），左右、下緣一圈石頭的邊
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (at(tx, ty) !== '0') continue; const X = tx * AT - camX, Y = ty * AT - camY, o = (a, b) => at(a, b) === '0';
      ctx.fillStyle = '#06050a'; ctx.fillRect(X, Y, AT, AT);
      if (!o(tx, ty - 1)) { const h = Math.round(AT * 0.34); ctx.fillStyle = '#24202c'; ctx.fillRect(X, Y, AT, h); ctx.fillStyle = '#16131c'; ctx.fillRect(X, Y + h - K, AT, K); ctx.fillStyle = '#4a4454'; ctx.fillRect(X, Y, AT, K); for (let i = 0; i < 3; i++) { ctx.fillStyle = '#1c1924'; ctx.fillRect(X + Math.round(AT * (0.2 + i * 0.3)), Y + K, K, h - 2 * K); } }
      ctx.fillStyle = '#5a5464'; if (!o(tx - 1, ty)) ctx.fillRect(X, Y, K, AT); if (!o(tx + 1, ty)) ctx.fillRect(X + AT - K, Y, K, AT); if (!o(tx, ty + 1)) { ctx.fillRect(X, Y + AT - K, AT, K); ctx.fillStyle = '#7a7486'; ctx.fillRect(X, Y + AT - K, AT, Math.max(1, K >> 1)); }
    }
    const DEC = decorOf(st.map); for (const f of DEC.flat) ctx.drawImage(f.img, f.x - camX, f.y - camY); // 室內擺設：貼地的
    if (G.maps[st.map].fishSpot === 'pond') for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) { // 池塘：漂著的荷葉（離岸一格以上才有），隨著水輕輕晃
      if (at(tx, ty) !== '~' || hash2(tx, ty, 57) < 0.42) continue; if (at(tx - 1, ty) !== '~' && at(tx + 1, ty) !== '~') continue; const im = once('lily' + (hash2(tx, ty, 58) * 3 | 0), () => lily(hash2(tx, ty, 58) * 3 | 0)), up = at(tx, ty - 1) !== '~' ? 9 : 2, dn = at(tx, ty + 1) !== '~' ? 6 : 1, lf = at(tx - 1, ty) !== '~' ? 6 : 0;
      ctx.drawImage(im, tx * AT - camX + lf + Math.round((hash2(tx, ty, 59) * (AT - 18 - lf) + Math.sin(st.t * 0.8 + tx) * 0.8) * R) / R, ty * AT - camY + up + Math.round((hash2(tx, ty, 60) * (AT - 12 - up - dn)) * R) / R);
    }
    if (theme === 'water') caustics(st.t, camX, camY); // 河底水府：地上晃動的水波光紋
    const wet = st.rain || 0; if (wet > 0.02) rainSplash(st, wet, at, camX, camY); // 下雨：地上濺起的水花、水面的漣漪
    if (G.maps[st.map].gallery && !st.mini && G.spr.lantern) { const im = G.spr.lantern; for (const lx of [60, 160, 250]) ctx.drawImage(im, A(lx - 6) - camX, A(32) - camY, G.iw(im) * K, G.ih(im) * K); } // 彈弓屋：沒在玩的時候，三盞燈籠靶掛在銅桿上
    G.water.rapids(ctx, at, WV, G.flowAt); if (theme === 'water' || theme === 'ruin') G.water.falls(ctx, M.falls || (M.falls = G.water.fallSpots(md1.base, mw, mh)), WV); if (!opt.noPlayer) G.water.wake(ctx, st, at, WV); // 急流、牆上的出水口、踩水的水痕
    if (st.quick) drawQuick(st, at, camX, camY, wf); // 流沙、海市蜃樓的綠洲
    // 浮雲：凝成雲的時候是一塊軟綿綿的雲（快散的時候一閃一閃），散開的時候只剩一圈淡淡的虛線
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (at(tx, ty) !== ':') continue; const X = tx * AT - camX, Y = ty * AT - camY, ph = G.phaseT(st.t, tx, ty);
      if (ph < 2.6) { const warn = ph > 2.0, fade = ph < 0.25 ? ph / 0.25 : 1; ctx.globalAlpha = fade * (warn ? (Math.floor(st.t * 14) % 2 ? 0.45 : 0.95) : 1); ctx.drawImage(PHASE[(tx + ty) & 1], X, Y); ctx.globalAlpha = 1; }
      else { const k = (ph - 2.6) / 1.4; ctx.strokeStyle = `rgba(240,244,255,${0.16 + k * 0.3})`; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.strokeRect(X + 2.5, Y + 2.5, AT - 5, AT - 5); ctx.setLineDash([]); }
    }
    // 熔岩潮：退潮時是焦黑的石地（縫裡透一點紅）；預兆時越來越紅、冒泡泡；漲潮時整格熔岩漫上來，退的時候慢慢淡掉
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (at(tx, ty) !== '5') continue; const X = tx * AT - camX, Y = ty * AT - camY, [s, k] = G.tideAt(tx, ty), r = hash2(tx, ty, 91);
      ctx.fillStyle = 'rgba(30,12,8,0.42)'; ctx.fillRect(X, Y, AT, AT);
      ctx.fillStyle = s === 1 ? `rgba(255,${90 + k * 60 | 0},30,${0.25 + k * 0.55})` : 'rgba(200,60,20,0.35)'; // 石地的裂縫
      for (let i = 0; i < 3; i++) { const a = hash2(tx, ty, 101 + i), b = hash2(tx, ty, 111 + i), L = 3 + (hash2(tx, ty, 121 + i) * 7 | 0), cx = X + 2 + (a * (AT - 6) | 0), cy = Y + 2 + (b * (AT - 6) | 0); // 每格幾道歪歪扭扭的裂縫
        if (hash2(tx, ty, 131 + i) < 0.5) { ctx.fillRect(cx, cy, Math.min(L, X + AT - cx), 1); ctx.fillRect(cx + (L >> 1), cy + 1, Math.min(3, X + AT - cx), 1); } else { ctx.fillRect(cx, cy, 1, Math.min(L, Y + AT - cy)); ctx.fillRect(cx + 1, cy + (L >> 1), 1, Math.min(3, Y + AT - cy - (L >> 1))); } }
      if (s === 1) { // 預兆：整格發紅，冒出一顆顆泡泡（最後一下閃）
        ctx.fillStyle = `rgba(255,110,30,${k * 0.4 * (k > 0.75 && Math.floor(st.t * 14) % 2 ? 0.5 : 1)})`; ctx.fillRect(X, Y, AT, AT);
        const b = (st.t * 2.4 + r) % 1, bx = X + 4 + (hash2(tx, ty, 92 + Math.floor(st.t * 2.4 + r)) * (AT - 8) | 0), by = Y + 4 + (hash2(tx, ty, 93 + Math.floor(st.t * 2.4 + r)) * (AT - 8) | 0);
        ctx.fillStyle = `rgba(255,220,120,${(1 - b) * k})`; ctx.fillRect(bx - 1, by - 1, 3 + (b * 3 | 0), 3 + (b * 3 | 0));
      } else if (s === 2) { const a = Math.min(1, k * 8, (1 - k) * 5); ctx.globalAlpha = Math.max(0.35, a); ctx.drawImage(LAVA[lf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, X, Y, AT, AT); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(255,140,50,0.12)'; ctx.fillRect(X, Y, AT, AT); }
    }
    // 鏡冰：比一般冰面更亮更藍，表面一道道斜斜的反光，偶爾閃一下
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (at(tx, ty) !== '7') continue; const X = tx * AT - camX, Y = ty * AT - camY, r = hash2(tx, ty, 141);
      ctx.fillStyle = 'rgba(190,240,255,0.28)'; ctx.fillRect(X, Y, AT, AT);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; const o = (r * 10 | 0);
      for (let i = 0; i < 6; i++) { ctx.fillRect(X + o + i, Y + 4 + 6 - i, 1, 1); ctx.fillRect(X + o + 8 + i, Y + 14 + 6 - i, 1, 1); }
      const tw = (st.t * 0.7 + r * 5) % 5; if (tw < 0.25) { const k = Math.sin(tw / 0.25 * Math.PI), sx = X + 4 + (hash2(tx, ty, 142) * (AT - 8) | 0), sy = Y + 4 + (hash2(tx, ty, 143) * (AT - 8) | 0); ctx.fillStyle = `rgba(255,255,255,${k})`; ctx.fillRect(sx - 2, sy, 5, 1); ctx.fillRect(sx, sy - 2, 1, 5); }
    }
    // 亮起來的冰晶：四周一圈淡淡的青光，一明一暗
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (at(tx, ty) !== '9') continue; const X = tx * AT + AT / 2 - camX, Y = ty * AT - camY, a = 0.16 + Math.sin(st.t * 3 + tx) * 0.06;
      const gr = ctx.createRadialGradient(X, Y, 2, X, Y, AT * 1.6); gr.addColorStop(0, `rgba(150,240,255,${a * 2})`); gr.addColorStop(1, 'rgba(150,240,255,0)'); ctx.fillStyle = gr; ctx.fillRect(X - AT * 1.6, Y - AT * 1.6, AT * 3.2, AT * 3.2);
    }
    // 輸送帶：深色的皮帶、兩邊鐵軌，上面一排黃銅色的箭頭一直往前跑
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const c = at(tx, ty), bl = c && G.tiles[c] && G.tiles[c].belt; if (!bl) continue; const X = tx * AT - camX, Y = ty * AT - camY, hz = bl[0] !== 0;
      ctx.fillStyle = '#34323c'; ctx.fillRect(X, Y, AT, AT); ctx.fillStyle = '#26242c';
      for (let i = 0; i < 4; i++) { const s = ((st.t * 80 * K * (bl[0] + bl[1]) + i * 6) % AT + AT) % AT; if (hz) ctx.fillRect(X + s, Y + 3, 1, AT - 6); else ctx.fillRect(X + 3, Y + s, AT - 6, 1); }
      ctx.fillStyle = '#6e7080'; if (hz) { ctx.fillRect(X, Y, AT, 2); ctx.fillRect(X, Y + AT - 2, AT, 2); } else { ctx.fillRect(X, Y, 2, AT); ctx.fillRect(X + AT - 2, Y, 2, AT); }
      ctx.fillStyle = '#d8a83a'; const s = ((st.t * 80 * K + tx * 0 + ty * 0) % 12 + 12) % 12;
      for (let k = -1; k < 2; k++) {
        const o = k * 12 + s; if (Math.abs(o - 6) > 8 && at(tx + bl[0] * Math.sign(o - 6), ty + bl[1] * Math.sign(o - 6)) !== c) continue; const cx = X + 12 + (hz ? bl[0] * (o - 6) : 0), cy = Y + 12 + (hz ? 0 : bl[1] * (o - 6));
        if (cx < X || cx > X + AT - 1 || cy < Y || cy > Y + AT - 1) continue;
        for (let j = 0; j < 5; j++) { const a = j - 2, b = 2 - Math.abs(a); if (hz) ctx.fillRect(cx + bl[0] * b - (bl[0] < 0 ? 1 : 0), cy + a * 2 - 1, 2, 2); else ctx.fillRect(cx + a * 2 - 1, cy + bl[1] * b - (bl[1] < 0 ? 1 : 0), 2, 2); }
      }
    }
    // 毒沼：一直冒出黃綠色的泡泡、啵一聲破掉；淨化過的清水：亮一點、透出一點水底，偶爾漂著一片小荷葉
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const c = at(tx, ty); if (c !== 'p' && c !== 't') continue; const X = tx * AT - camX, Y = ty * AT - camY;
      if (c === 't') { ctx.fillStyle = 'rgba(170,236,224,0.3)'; ctx.fillRect(X, Y, AT, AT); if (hash2(tx, ty, 5) < 0.18) { ctx.fillStyle = '#4a9a4a'; ctx.beginPath(); ctx.ellipse(X + 12, Y + 12, 5, 3, 0, 0.4, Math.PI * 2); ctx.fill(); } continue; }
      for (let i = 0; i < 2; i++) {
        const ph = (st.t * (0.5 + hash2(tx, ty, i) * 0.5) + hash2(tx, ty, i + 4)) % 1, bx = X + 4 + (hash2(tx, ty, i + 9) * 16 | 0), by = Y + 5 + (hash2(tx, ty, i + 13) * 14 | 0);
        if (ph < 0.7) { ctx.strokeStyle = 'rgba(200,240,110,0.65)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(bx, by, 1 + ph * 2.5, 0, Math.PI * 2); ctx.stroke(); }
        else if (ph < 0.8) { ctx.fillStyle = 'rgba(220,250,150,0.8)'; ctx.fillRect(bx - 3, by - 1, 1, 1); ctx.fillRect(bx + 3, by - 1, 1, 1); ctx.fillRect(bx, by - 4, 1, 1); }
      }
    }
    // 3. 收集要排序的東西：地圖物件、房子、角色
    const list = [];
    for (let ty = y0 - 1; ty <= y1 + 3; ty++) for (let tx = x0 - 2; tx <= x1 + 2; tx++) {
      const o = objAt(at(tx, ty), tx, ty, at); if (!o) continue;
      const bx = tx * AT + 12, by = ty * AT + 21;
      list.push({ y: by, img: o[0], x: bx - o[1], yy: by - o[2], sh: o[3] ? [bx, by, o[3], o[4]] : null, sway: o[5], bx, by });
    }
    for (const o of DEC.obj) list.push({ y: o.y, img: o.img, x: o.x, yy: o.yy, sh: o.sh });
    for (const hs of M.houses) {
      const x = hs.x0 * AT - G.paint.EAVE, y = (hs.y1 + 1) * AT - G.ih(hs.img); if (x > camX + VW || x + G.iw(hs.img) < camX || y > camY + VH || (hs.y1 + 1) * AT < camY) continue;
      list.push({ y: (hs.y1 + 1) * AT - 2, img: hs.img, x, yy: y, sh: null, house: hs });
    }
    for (const e of st.ents) {
      if (e.hidden) continue; // 還沒出現的寶箱（清房後才出現）
      const ex = A(e.x), ey = A(e.y);
      if (ex < camX - 40 || ex > camX + VW + 40 || ey < camY - 20 || ey > camY + VH + 60) continue;
      list.push({ y: e.type === 'fx' ? 1e9 : e.type === 'stormlet' ? ey + 60 : e.type === 'leech' && e.state === 'latched' ? ey + 4 : e.type === 'puddle' || e.type === 'wave' || e.type === 'trap' || e.type === 'plate' ? ey - 1e6 : ey, e, ex, ey }); // 毒水窪、震波、地刺機關貼在地上：最先畫
    }
    if (st.p && !opt.noPlayer) list.push({ y: A(st.p.y), e: st.p, player: true, ex: AP(st.p.x), ey: AP(st.p.y) });
    list.sort((a, b) => a.y - b.y);
    if (!opt.noFx) G.ult.under(ctx, st, camX, camY); // 魔王大招：地面和牆暫時換成牠的異境（ults.js）
    const MD = G.light.moodOf(st), SH = G.light.shade, lamps = [];
    // 4. 影子先畫（全部在物件底下）
    if (MD.k) for (const it of list) if (it.e && (it.player || it.e.type === 'npc')) it.e.dk = inShade(M, at, MD.k, it.ex, it.ey);
    if (MD.k) SH.begin(); // 戶外：每樣東西的剪影往光的反方向斜斜拉長；室內只有腳下一圈
    for (const it of list) {
      let s = it.sh;
      if (it.e) { const t = it.e.type; if ((t === 'boss' && it.e.kind === 'demon') || t === 'dclone') s = (it.e.vis == null || it.e.vis > 0.3) ? [it.ex, it.ey, 16, 4] : null; else if (t === 'tsoldier') s = [it.ex, it.ey, 8, 2]; else if (t === 'block') s = [it.ex, it.ey + 1, 12, 3]; else if (t === 'bargate') s = [it.ex, it.ey + 1, 12, 2]; else if (t === 'mistghost') s = it.e.mist ? null : [it.ex, it.ey, 6, 2]; else if (t === 'cloudbeast') s = it.e.mist ? null : [it.ex, it.ey, 7, 2]; else if (t === 'boss' && it.e.kind === 'toad') s = it.e.vis > 0.2 ? [it.ex, it.ey, Math.max(10, Math.round(30 - (it.e.air || 0) * 0.12)), 6] : null; else if (t === 'frog') s = [it.ex, it.ey, 7, 2]; else if (t === 'leech') s = ['crawl', 'curl', 'spring'].includes(it.e.state) ? [it.ex, it.ey, 7, 2] : null; else if (t === 'stormlet') s = [it.ex, it.ey, it.e.state === 'follow' && it.e.charge > 1 ? 9 : 7, 2]; else if (t === 'carp') { const c = it.e; s = c.state === 'flop' || c.state === 'stuck' ? [it.ex, it.ey, 10, 3] : c.state === 'leap' && c.back ? null : c.state === 'aim' || c.state === 'leap' ? [A(c.tx), A(c.ty), Math.round(4 + 8 * (c.state === 'aim' ? Math.min(1, c.st / 0.6) : 1)), 3] : null; } else if (t === 'mud') s = it.e.state === 'walk' ? [it.ex, it.ey, 10, 3] : null; else if (t === 'mudlet') s = [it.ex, it.ey, 6, 2]; else if (t === 'puppet') s = [it.ex, it.ey, 7, 2]; else if (t === 'xbow') s = [it.ex, it.ey, 10, 3]; else if (t === 'roller') s = [it.ex, it.ey, 9, 2]; else if (t === 'boss' && it.e.kind === 'mecha') s = it.e.state === 'prone' || it.e.dying ? [it.ex, it.ey - 14, 34, 9] : [it.ex, it.ey, 26, 6]; else if (t === 'shroom') s = [it.ex, it.ey, 8, 2]; else if (t === 'boss' && it.e.kind === 'drum') s = (it.e.vis == null || it.e.vis > 0.3) ? [it.ex, it.ey, 26, 6] : null; else if (t === 'guard') s = [it.ex, it.ey, 8, 2]; else if (t === 'tbird' || t === 'ballspark' || t === 'flag') s = [it.ex, it.ey, 4, 1]; else if (t === 'boss' && it.e.kind === 'queen') s = it.e.under || it.e.vis < 0.3 || it.e.state === 'erupt' ? null : [it.ex, it.ey, 28, 6]; else if (t === 'scorpion') s = [it.ex, it.ey, 9, 2]; else if (t === 'sandworm') s = it.e.under ? null : [it.ex, it.ey, 7, 2]; else if (t === 'vulture') s = [it.ex, it.ey, 6, 1]; else if (t === 'mirage') s = [it.ex, it.ey, 5, 2]; else if (t === 'sentry') s = [it.ex, it.ey, 14, 3]; else if (t === 'boss' && it.e.kind === 'general') s = it.e.vis > 0.3 ? [it.ex, it.ey, 22, 5] : null; else if (t === 'boss' && it.e.kind === 'wolf') s = it.e.under ? null : [it.ex, it.ey, 26, 5]; else if (t === 'boss' && it.e.kind === 'crow') s = [it.ex, it.ey, Math.max(8, Math.round(20 - (it.e.air || 0) * 0.18)), 4]; else if (t === 'boss') s = it.e.kind === 'catfish' ? (['stun', 'fly', 'hop'].includes(it.e.state) ? [it.ex, it.ey, 24, 5] : null) : it.e.vis > 0.2 ? [it.ex, it.ey, 20, 5] : null; else if (t === 'shoot' || t === 'bomb' || t === 'jelly') s = [it.ex, it.ey, 6, 2]; else if (t === 'kappa' || t === 'crab' || t === 'twister' || t === 'hopz' || t === 'salamander' || t === 'magma' || t === 'snowman' || t === 'snowwolf' || (t === 'zombie' && it.e.state !== 'down' && it.e.state !== 'rise') || t === 'skeleton' || (t === 'ghosthand' && !it.e.under)) s = [it.ex, it.ey, 8, 2]; else if (t === 'hopper' || (t === 'mole' && !it.e.under) || t === 'icecrystal') s = [it.ex, it.ey, 7, 2]; else if (t === 'bee' || t === 'firebat' || t === 'icebat') s = [it.ex, it.ey, 4, 1]; else if ((it.player && !st.p.hole) || t === 'npc' || t === 'archer') s = [it.ex, it.ey, 7, 2]; else if (t === 'ghost' || t === 'wisp' || t === 'lanternghost') s = [it.ex, it.ey, 5, 2]; else if (t === 'chest' || t === 'sign') s = [it.ex, it.ey, 9, 2]; else if (t === 'pot') s = [it.ex, it.ey, 7, 2]; else if (t === 'pick') s = [it.ex, it.ey, 3, 1]; }
      if (!s && !(MD.k && it.house)) continue;
      if (!MD.k) { const im = shadow(s[2], s[3]); ctx.drawImage(im, s[0] - s[2] - camX, s[1] - s[3] - camY); continue; }
      if (it.house) { const h = it.house, wx = h.x0 * AT - camX, wy = (h.y1 + 1) * AT - 3 - camY, ww = (h.x1 - h.x0 + 1) * AT; const sky = G.maps[st.map].sky; // 雲上的房子：影子只落在雲島上，不落在半空中
        if (sky) { SH.ctx.save(); SH.ctx.beginPath(); for (let y = h.y1; y < h.y1 + 8; y++) for (let x = h.x0 - 8; x < h.x1 + 9; x++) { const c = at(x, y); if (c && c !== ';' && c !== ':') SH.ctx.rect(x * AT - camX, y * AT - camY, AT, AT); } SH.ctx.clip(); }
        SH.wall(wx, wy, ww, (h.y1 - h.y0 + 1) * AT * 0.72, MD.k); if (sky) SH.ctx.restore(); continue; }
      const X = s[0] - camX, Y = s[1] - camY; SH.spot(X, Y, s[2] * 0.85, s[3] * 0.85);
      if (it.img) SH.cast(it.img, s[0] - it.x, s[1] - it.yy, X, Y - 1, MD.k);
      else if (it.player) { if (!st.p.sinkT && !st.p.hole && !(st.p.cloak > 0)) { const o = ctx; ctx = SH.ctx; try { SH.actor(() => drawPlayer0(st, 0, 0, camX, camY, true), X, Y - 1, MD.k); } finally { ctx = o; } } }
      else if (CASTS[it.e.type] || (it.e.enemy && !it.e.guard && !NOCAST[it.e.type] && !(it.e.vis < 0.9))) { const o = ctx; ctx = SH.ctx; try { SH.actor(() => drawEnt(st, it.e, 0, 0, true), X, Y - 1, MD.k); } finally { ctx = o; } }
    }
    if (MD.k) SH.end(bctx, MD.sh);
    // 5. 依前後順序畫
    for (const it of list) {
      if (it.img) { // 樹和草叢跟著風輕輕搖；主角走到樹後面時樹變半透明
        const X = it.x - camX, Y = it.yy - camY, p = st.p, big = it.sway === 1; if (big && p && p.y * K < it.by && p.y * K > it.by - 58 && Math.abs(p.x * K - it.bx) < 26) ctx.globalAlpha = 0.6;
        if (!it.sway || opt.noFx) ctx.drawImage(it.img, X, Y);
        else { const n = big ? 7 : 3, H = G.ih(it.img), W = G.iw(it.img), h = H / n; for (let i = 0; i < n; i++) { const k = 1 - i / n, dx = Math.round((Math.sin(st.t * 1.25 + it.bx * 0.026 + i * 0.4) + Math.sin(st.t * 2.3 + it.bx * 0.04) * 0.4) * k * k * 1.7 * it.sway * R) / R; ctx.drawImage(it.img, 0, i * h, W, h, X + dx, Y + i * h, W, h); } }
        ctx.globalAlpha = 1; continue;
      }
      const e = it.e, x = it.ex - camX, y = it.ey - camY;
      if (it.player) { const air = Math.round((st.p.air || 0) * K); if (air) drawCloud(x, y - air + 2, st.t); drawPlayer(st, x, y - air - Math.round((st.p.dropY || 0) * K), camX, camY); continue; } // dropY：從上一層的洞掉下來，還在半空中 // 飛雲履跳起來時：腳下一朵雲
      if (e.flash > 0 && !e.enemy && Math.floor(e.flash * 30) % 2) continue;
      if (e.guard) { ctx.globalAlpha = 0.62 + Math.sin(st.t * 5) * 0.12; drawEnt(st, e, x, y); ctx.globalAlpha = 1; continue; } // 封印守衛：半透明、忽明忽暗的幻影
      drawEnt(st, e, x, y);
      if (e.ice > 0 && !e.dead) drawFrozen(e, x, y); // 被寒冰珠凍住：包在一塊冰裡
    }
    // 6. 燈火：把看得到的光源收集起來，一次打在整個畫面上
    const lava = [], LT = (x, y, r, c, a, w, h, hot) => lamps.push([x - camX, y - camY, r, c, a, w, h, hot]), FIRE = [255, 158, 74];
    for (let ty = y0 - 3; ty <= y1 + 3; ty++) for (let tx = x0 - 3; tx <= x1 + 3; tx++) {
      const c = at(tx, ty), X = tx * AT + 12, Y = ty * AT + 12;
      if (c === 'l' || (c === '5' && G.tideAt(tx, ty)[0] === 2)) lava.push([X - camX, Y - camY]);
      else if (c === 'L') LT(X + 3, Y - 10, 72, FIRE, 1); else if (c === 'V') LT(X, Y - 16, 76, FIRE, 1);
      else if (c === '9') LT(X, Y - 10, 56, [140, 230, 255], 0.8); else if (c === ']' || c === 'g') LT(X, Y - 6, 44, [120, 190, 255], 0.8);
      else if (c === '(') LT(X, Y - 10, 40, [200, 120, 255], 0.6); else if (c === '*') LT(X, Y - 6, 50, [170, 240, 80], 0.6); else if (c === 'p' && hash2(tx, ty, 66) < 0.4) LT(X, Y, 34, [170, 230, 80], 0.4);
      else if (c === '|') LT(X, Y - 24, 40, [255, 140, 60], 0.6);
    }
    for (const hs of M.houses) for (const [wx, wy, w, h] of hs.img.lit || []) LT(hs.x0 * AT - G.paint.EAVE + wx, (hs.y1 + 1) * AT - G.ih(hs.img) + wy, 52, [255, 176, 92], 0.75, w, h);
    if (indoor && !G.maps[st.map].dungeon) for (const [a, b] of [[0.25, 0.3], [0.75, 0.3], [0.5, 0.7]]) LT(mw * AT * a, mh * AT * b, 130, [255, 190, 120], 0.35); // 店裡：天花板的燈
    for (const e of st.ents) {
      if (e.dead || e.hidden) continue; const X = A(e.x), Y = A(e.y), k = e.type === 'shot' ? SHOTGLOW[e.kind] : ENTGLOW[e.type] || (e.boss && lavaMap ? [60, [255, 130, 60], 0.5] : null); if (k) LT(X, Y - (e.type === 'shot' ? 0 : 14), k[0], e.kind === 'crescent' && e.hero ? CYANGLOW : k[1], k[2], 0, 0, e.type === 'shot');
      if (e.type === 'fx' && (e.kind === 'hitspark' || e.kind === 'hitring')) LT(X, Y, 80, [255, 214, 150], 1 - e.t / e.life, 0, 0, true);
      if (e.type === 'fx' && (e.kind === 'boom' || e.kind === 'flare')) LT(X, Y, 170, [255, 180, 96], Math.max(0, 1 - e.t / 0.45), 0, 0, true);
    }
    const SP = opt.noLight ? null : G.light.spell(st); if (SP) for (const [x, y, r, c, a] of SP.lights) LT(A(x), A(y), r, c, a, 0, 0, true);
    if (!indoor && !M.depth) M.depth = G.light.depthMap(G.maps[st.map].heights ? G.heights.mask(G.maps[st.map].base, G.maps[st.map].heights) : G.maps[st.map].base, mw, mh, c => { const q = G.tiles[c]; return q && q.solid && !q.deep && !'RHDLVU'.includes(c); });
    if (!opt.noLight) G.light.lightUp(ctx, st, MD, lamps, lava, camX, camY, SP.dim, M.depth);
    ctx.globalCompositeOperation = 'lighter';
    // 障眼法的假石頭：偶爾閃過一道淡淡的紫光（仔細看才看得出來）
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (at(tx, ty) !== 'Q') continue; const ph = (st.t * 0.7 + hash2(tx, ty, 3)) % 1; if (ph > 0.12) continue;
      const k = Math.sin(ph / 0.12 * Math.PI), X = tx * AT + 12 - camX, Y = ty * AT + 8 - camY; ctx.fillStyle = `rgba(200,150,255,${0.5 * k})`; ctx.fillRect(X - 9, Y - 1, 18, 2); ctx.fillRect(X - 1, Y - 7, 2, 14);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (wet > 0.02) rainFx(st, wet, camX, camY); else if (!opt.noFx) particles(st, lavaMap ? 'ember' : theme === 'grave' || theme === 'tomb' ? 'spirit' : theme === 'snow' || theme === 'ice' ? 'snow' : theme === 'desert' ? 'sand' : theme === 'storm' ? 'rain' : theme === 'swamp' || theme === 'bog' ? 'spore' : theme === 'mech' || theme === 'works' ? 'ember' : theme === 'sky' || theme === 'heaven' ? 'gleam' : theme === 'water' ? 'bubble' : indoor ? 'dust' : st.map === 'forest' ? 'leaf' : 'petal', camX, camY);
    if (theme === 'storm') { ctx.fillStyle = 'rgba(16,20,44,0.08)'; ctx.fillRect(0, 0, VW, VH); } // 烏雲罩頂：整個畫面暗一點
    const gale = G.maps[st.map].gale; // 山口的狂風：一道道往下吹的白色氣流
    if (gale) { ctx.fillStyle = st.flags.windpearl ? 'rgba(230,240,255,0.25)' : 'rgba(230,240,255,0.55)'; for (let i = 0; i < 26; i++) { const gx = (gale.x0 * G.T + ((i * 53) % ((gale.x1 - gale.x0 + 1) * G.T))) * K - camX, len = 10 + (i % 4) * 5, span = (gale.y1 - gale.y0 + 2) * G.T * K, gy = gale.y0 * G.T * K - camY + ((st.t * (220 + (i % 5) * 30) + i * 41) % span); ctx.fillRect(gx | 0, gy | 0, 1, len); } }
    { const r = st.room; // 迷宮裡的風（沙暴）：一道道順著風向吹過房間的沙塵（有定風珠就淡淡的；一陣一陣吹的風，快吹之前先飄幾道淡淡的沙）
      for (const wd of (r && G.windList ? G.windList(G.maps[st.map]) : [])) {
        if (!wd.rooms.includes(r.rx + ',' + r.ry)) continue; const w = G.windLive(wd, st.t); if (!w.on && !w.warn) continue;
        const vx = w.v[0], vy = w.v[1], rc = wd.rect, RWp = rc ? rc[2] * AT : G.ROOM.w * AT, RHp = rc ? rc[3] * AT : G.ROOM.h * AT, ox = (rc ? rc[0] * AT : r.rx * G.ROOM.w * AT) - camX, oy = (rc ? rc[1] * AT : r.ry * G.ROOM.h * AT) - camY;
        if (w.on && !st.flags.windpearl) { ctx.fillStyle = 'rgba(214,170,100,0.16)'; ctx.fillRect(ox, oy, RWp, RHp); } // 吹風的地方蒙上一層沙塵
        ctx.fillStyle = st.flags.windpearl ? 'rgba(230,200,140,0.22)' : w.on ? 'rgba(244,218,160,0.78)' : 'rgba(236,206,146,0.3)';
        for (let i = 0; i < (w.on ? 64 : 12); i++) { const sp = 260 + (i % 5) * 50, len = (8 + (i % 4) * 5) * 2, a = (i * 0.618 % 1) * (vx ? RHp : RWp), b = ((st.t * sp * K / 2 + i * 97) % ((vx ? RWp : RHp) + 40)) - 20, along = (vx || vy) > 0 ? b : (vx ? RWp : RHp) - b;
          if (vx) ctx.fillRect(ox + along | 0, oy + a | 0, len, 2); else ctx.fillRect(ox + a | 0, oy + along | 0, 2, len); }
      } }
    if (!opt.noLight) G.light.grade(ctx, MD);
    if (st.flash > 0) { ctx.fillStyle = `rgba(235,240,255,${Math.min(0.75, st.flash * 2.2)})`; ctx.fillRect(0, 0, VW, VH); } // 打雷時整個畫面一閃
    if (st.hurtFx > 0) { const a = Math.min(0.62, st.hurtFx * 1.7), g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.22, VW / 2, VH / 2, VW * 0.5); g.addColorStop(0, 'rgba(220,16,24,0)'); g.addColorStop(0.6, `rgba(220,16,24,${a * 0.45})`); g.addColorStop(1, `rgba(220,16,24,${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); } // 主角受傷：畫面四周泛紅
    if (st.map === 'forest') { // 迷霧竹林：幾團慢慢飄動的白霧
      for (let i = 0; i < 6; i++) {
        const t = st.t * (0.08 + i * 0.013), mx = ((i * 157 + t * 420 - camX * 0.6) % (VW + 240) + VW + 240) % (VW + 240) - 120, my = ((i * 97 + Math.sin(t + i) * 30 - camY * 0.6) % (VH + 160) + VH + 160) % (VH + 160) - 80, r = 90 + (i % 3) * 30;
        const g = ctx.createRadialGradient(mx, my, 0, mx, my, r); g.addColorStop(0, 'rgba(226,236,246,0.22)'); g.addColorStop(1, 'rgba(226,236,246,0)'); ctx.fillStyle = g; ctx.fillRect(mx - r, my - r, r * 2, r * 2);
      }
    }
    if (G.maps[st.map].fog) fog(st, G.maps[st.map].fog, camX, camY); // 幽影沼澤的濃霧
    const md0 = G.maps[st.map], fr0 = md0.floors && st.room && md0.floors.find(F => st.room.rx >= F.x && st.room.ry >= F.y && st.room.rx < F.x + F.w && st.room.ry < F.y + F.h); // 多層迷宮：每一層可以有自己的暗度
    const dr0 = md0.darkRooms && st.room && md0.darkRooms[st.room.rx + ',' + st.room.ry]; // darkRooms：只有某幾間房間是黑的（例如地下水道）
    const dk = dr0 != null ? dr0 : fr0 && fr0.dark != null ? fr0.dark : md0.dark || 0, ecl = (st.eclipse || 0) * 0.94; // ecl：天狗把光吞掉時的黑暗
    if (dk || ecl > 0.01) darkness(st, Math.max(dk, ecl), at, camX, camY, x0, y0, x1, y1, lavaMap);
    return buf;
  }

  // ───────────── 黑暗（荒墳坡的夜晚、古墓）─────────────
  // 先在另一張圖上鋪滿黑色，再把光源的地方「挖亮」，最後蓋到畫面上：主角身邊（有長明燈看得比較遠）、點著的燭台、燈籠、火球、燈籠鬼……
  const dbuf = G.mk(G.BW, G.BH), dctx = dbuf.getContext('2d'); dctx.setTransform(R, 0, 0, R, 0, 0); // 黑暗／濃霧也用 R 倍解析度，光暈的邊緣比較平滑
  function darkness(st, alpha, at, camX, camY, x0, y0, x1, y1, lavaMap) {
    const p = st.p, lamp = p && p.items.includes('lamp'), out = !G.maps[st.map].indoor;
    const fl = st.flare > 0 ? Math.min(1, st.flare / 0.6) : 0; // 長明燈的強光：整個畫面亮起來，最後 0.6 秒慢慢暗回去
    dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, VW, VH);
    dctx.fillStyle = `rgba(${out ? '8,10,34' : '5,4,14'},${alpha * (1 - fl * 0.8)})`; dctx.fillRect(0, 0, VW, VH);
    dctx.globalCompositeOperation = 'destination-out'; G.ult.lit(dctx, st, camX, camY);
    const light = (x, y, r, k) => { r *= K; if (r <= 1 || k <= 0) return; const g = dctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(0.5, `rgba(0,0,0,${k * 0.8})`); g.addColorStop(1, 'rgba(0,0,0,0)'); dctx.fillStyle = g; dctx.fillRect(x - r, y - r, r * 2, r * 2); };
    if (p) light(AP(p.x) - camX, AP(p.y - 8) - camY, (st.eclipse > 0 && !G.maps[st.map].dark ? 46 : (lamp ? 80 : 48) * (out ? 1.3 : 1)) + Math.sin(st.t * 5) * 1.5, 1); // 天狗吞了光：連長明燈也只照得到身邊一小圈
    for (let ty = y0 - 4; ty <= y1 + 4; ty++) for (let tx = x0 - 4; tx <= x1 + 4; tx++) {
      const c = at(tx, ty), X = tx * AT + 12 - camX, Y = ty * AT + 4 - camY;
      if (c === 'V') light(X, Y, 74 + Math.sin(st.t * 8 + tx) * 2, 1);
      else if (c === 'L') light(X + 3, Y - 6, 52, 0.95);
      else if (c === 'l' && lavaMap) light(X, Y + 8, 22, 0.6);
    }
    for (const e of st.ents) {
      if (e.dead || e.hidden) continue; const X = Math.round(e.x * K) - camX, Y = Math.round(e.y * K) - camY;
      if (e.type === 'lanternghost') light(X, Y - 20, 40, 0.95);
      else if (e.type === 'wisp') light(X, Y - 18, 34, 0.9);
      else if (e.type === 'shot' && (e.kind === 'flame' || e.kind === 'fire' || e.kind === 'ghostfire')) light(X, Y, 26, 0.9);
      else if (e.type === 'fx' && (e.kind === 'boom' || e.kind === 'flare')) light(X, Y, e.kind === 'flare' ? 130 : 50, 1 - e.t / 0.45);
      else if (e.type === 'pick' && e.kind === 'peach') light(X, Y - 6, 18, 0.6);
      else if (e.type === 'chest' && !e.open) light(X, Y - 8, 16, 0.45);
    }
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(dbuf, 0, 0, VW, VH);
    // 黑暗中也看得到的東西：燈籠鬼的獨眼、躲進黑暗裡的殭屍將軍的一對紅眼睛
    ctx.globalCompositeOperation = 'lighter';
    for (const e of st.ents) {
      if (e.dead) continue; const X = Math.round(e.x * K) - camX, Y = Math.round(e.y * K) - camY;
      if (e.boss && e.kind === 'general' && e.shade && !e.dying && e.vis > 0.5) {
        const blink = Math.floor(st.t * 2.3) % 7 === 0 ? 0.2 : 1;
        for (const ox of [-4, 3]) { ctx.fillStyle = `rgba(255,50,30,${0.9 * blink})`; ctx.fillRect(X + ox, Y - 48, 3, 2); ctx.fillStyle = `rgba(255,60,40,${0.25 * blink})`; ctx.fillRect(X + ox - 2, Y - 50, 7, 6); }
      }
      if (e.type === 'tiangou' && e.shade) { const red = e.state === 'crouch' || e.state === 'lunge', ex = X + e.face * 10, ey = Y - 13 - (e.state === 'crouch' ? -3 : 0); ctx.fillStyle = red ? 'rgba(255,60,40,0.95)' : 'rgba(255,220,90,0.8)'; ctx.fillRect(ex - 1, ey - 1, 3, 2); ctx.fillStyle = red ? 'rgba(255,60,40,0.3)' : 'rgba(255,220,90,0.22)'; ctx.fillRect(ex - 3, ey - 3, 7, 6); } // 暗處的天狗：只看得到一隻發光的眼睛（要撲過來時變紅）
      if (e.type === 'lanternghost') { ctx.fillStyle = 'rgba(120,255,200,0.5)'; ctx.fillRect(X - 1, Y - 22 - Math.round(Math.sin(e.t * 3) * 3), 3, 3); }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  // ───────────── 濃霧（幽影沼澤、迷霧竹林）─────────────
  // 地圖可以用 fogCol（霧的顏色）、fogR（主角身邊看得清楚的半徑）調整；竹林的霧比較淡、比較白，看得比較遠
  // 整個畫面蓋一層灰綠色的霧，霧裡有幾團慢慢飄動的濃霧；只有主角身邊一小圈看得清楚。芭蕉扇的大風吹散後（st.fogClear），最後 2 秒慢慢聚回來
  function fog(st, alpha, camX, camY) {
    const p = st.p, c = st.fogClear || 0, A0 = alpha * (c > 2 ? 0.12 : c > 0 ? 0.12 + (1 - c / 2) * 0.88 : 1);
    if (A0 <= 0.01) return;
    dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, VW, VH);
    const md = G.maps[st.map], [fr, fg, fb] = md.fogCol || [176, 192, 170], [hr, hg, hb] = md.fogCol ? md.fogCol.map(v => Math.min(255, v + 22)) : [206, 218, 200];
    dctx.fillStyle = `rgba(${fr},${fg},${fb},${A0})`; dctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 7; i++) { // 飄動的濃霧
      const t = st.t * (0.05 + i * 0.011), mx = ((i * 157 + t * 400 - camX * 0.7) % (VW + 260) + VW + 260) % (VW + 260) - 130, my = ((i * 97 + Math.sin(t * 2 + i) * 40 - camY * 0.7) % (VH + 180) + VH + 180) % (VH + 180) - 90, r = 80 + (i % 3) * 34;
      const g = dctx.createRadialGradient(mx, my, 0, mx, my, r); g.addColorStop(0, `rgba(${hr},${hg},${hb},${A0 * 0.55})`); g.addColorStop(1, `rgba(${hr},${hg},${hb},0)`); dctx.fillStyle = g; dctx.fillRect(mx - r, my - r, r * 2, r * 2);
    }
    dctx.globalCompositeOperation = 'destination-out';
    if (p) { const X = AP(p.x) - camX, Y = AP(p.y - 8) - camY, r = (md.fogR || 64) * K; const g = dctx.createRadialGradient(X, Y, r * 0.3, X, Y, r); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); dctx.fillStyle = g; dctx.fillRect(X - r, Y - r, r * 2, r * 2); }
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(dbuf, 0, 0, VW, VH);
  }
  // 蟾蜍王：跳起來時往上畫（影子留在地上）；吐舌前一道紅色虛線（預兆），舌頭是一條粉紅色的粗線；張嘴時喉嚨發綠光；大跳時落點一圈紅色的瞄準圈；翻倒時頭上轉圈圈的星星
  function drawToad(st, e, x, y) {
    const S = G.spr.toad, air = Math.round((e.air || 0) * K), sh = e.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0;
    const stun = e.state === 'stun' || (e.state === 'recover' && e.st < 0.3) || e.dying;
    const im = stun ? S.stun[Math.floor(e.t * 6) % 2] : e.state === 'gape' || e.state === 'choke' ? S.gape : air > 6 ? S.air : S.idle[Math.floor(e.t * 2.5) % 2];
    const my = y - 18; // 嘴巴的位置（畫面座標）
    if (e.state === 'leap' && e.air > 100) { const k = 0.5 + 0.5 * Math.sin(st.t * 20); ctx.strokeStyle = `rgba(255,60,40,${0.45 + k * 0.45})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - 2, 34, 13, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.ellipse(x, y - 2, 12, 5, 0, 0, Math.PI * 2); ctx.stroke(); }
    if (e.state === 'tongue' && e.tx != null && !e.fired) { ctx.strokeStyle = Math.floor(st.t * 12) % 2 ? 'rgba(255,60,40,0.9)' : 'rgba(255,60,40,0.45)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(x, my); ctx.lineTo(x + e.tx * 110 * K, my + e.ty * 110 * K); ctx.stroke(); ctx.setLineDash([]); }
    if (vis(e) <= 0) return;
    ctx.drawImage(im, x - 38 + sh, y - 56 - air);
    if (e.dying && Math.floor(e.t * 16) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(im, x - 38, y - 56 - air); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (e.state === 'gape') { const k = 0.6 + 0.4 * Math.sin(st.t * 14); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, my - 2, 0, x, my - 2, 22); g.addColorStop(0, `rgba(190,255,90,${0.55 * k})`); g.addColorStop(1, 'rgba(120,220,60,0)'); ctx.fillStyle = g; ctx.fillRect(x - 22, my - 24, 44, 44); ctx.globalCompositeOperation = 'source-over'; }
    if (e.tlen > 0) { const ex = x + e.tx * e.tlen * K, ey = my + e.ty * e.tlen * K; ctx.strokeStyle = '#a03a58'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, my); ctx.lineTo(ex, ey); ctx.stroke(); ctx.strokeStyle = '#e8708e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, my); ctx.lineTo(ex, ey); ctx.stroke(); ctx.lineCap = 'butt'; ctx.fillStyle = '#f090a8'; ctx.beginPath(); ctx.ellipse(ex, ey, 5, 4, 0, 0, Math.PI * 2); ctx.fill(); }
    if (e.state === 'stun' && !e.dying) stars(x, y - 44, e.t);
  }
  const vis = e => Math.max(0, Math.min(1, e.vis == null ? 1 : e.vis));
  // 木甲將軍：飛拳的瞄準線（紅色虛線）、旋風臂的範圍（身邊一圈紅色）；拳頭打出去時那一邊只剩一截手臂，拳頭連著一條鐵鍊；撲倒時畫趴在地上的樣子
  // 幻天魔君：飄在半空上下晃；身上罩著結界時一圈對應顏色的光（火紅、冰藍、毒綠、暗紫）；頭昏時跌坐在地上，頭上轉星星
  //   聚黑氣：頭頂一團越來越大的黑氣，地上的紅圈是落點（最後 0.5 秒鎖定後變成實線）；分身（dclone）跟真身畫得一模一樣
  const ELCOL = { fire: [255, 110, 40], ice: [120, 210, 255], poison: [150, 220, 60], dark: [150, 70, 220] };
  function drawDemon(st, e, x, y, own) {
    const B = own || e, S = G.spr.demon, air = Math.round((B.air || 0) * K), stun = !own && (e.state === 'stun' || e.dying), bob = stun ? 0 : Math.round(Math.sin(e.t * 2.2) * 2);
    const sh = B.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0, cast = !own && ['volley', 'split', 'storm', 'orb', 'shift'].includes(e.state) || (own && own.state === 'split');
    if (!own && e.state === 'orb' && e.tx != null) { // 落點的紅圈
      const tx = x + (e.tx - e.x) * K, ty = y + (e.ty - e.y) * K, lock = e.st >= 1.9 || (e.orb && e.orb.fly), k = 0.5 + 0.5 * Math.sin(st.t * 18);
      ctx.strokeStyle = `rgba(255,50,40,${lock ? 0.9 : 0.4 + k * 0.4})`; ctx.lineWidth = 2; if (!lock) ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.ellipse(tx, ty - 2, 30 * K, 23 * K, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.ellipse(tx, ty - 2, 10 * K, 7 * K, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    const a = vis(e); if (a <= 0) return;
    const im = stun ? S.stun : cast ? S.cast : S.idle[Math.floor(e.t * 2) % 2], X = x - 28 + sh, Y = y - 72 - air + bob;
    if (!own && e.barrier && e.elem) { // 結界：身體外一圈對應顏色的光，外面繞著幾顆光點
      const c = ELCOL[e.elem], k = 0.6 + 0.4 * Math.sin(st.t * 5), cy = y - air - 36 * K + bob;
      ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, cy, 10, x, cy, 52); g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(0.7, `rgba(${c},${0.22 * k})`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, cy, 40, 58, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgb(${c})`; for (let i = 0; i < 6; i++) { const t = st.t * 1.8 + i * 1.047; ctx.fillRect(Math.round(x + Math.cos(t) * 34), Math.round(cy + Math.sin(t) * 50 * Math.cos(t * 0.5)), 2, 2); }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = a; ctx.drawImage(im, X, Y); ctx.globalAlpha = 1;
    if ((e.dying || (!own && e.state === 'shift')) && Math.floor(e.t * 16) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45; ctx.drawImage(im, X, Y); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (cast && !stun) { const k = 0.6 + 0.4 * Math.sin(st.t * 16); ctx.globalCompositeOperation = 'lighter'; for (const s of [-1, 1]) { const g = ctx.createRadialGradient(x + s * 24, Y + 15, 0, x + s * 24, Y + 15, 12); g.addColorStop(0, `rgba(230,170,255,${0.7 * k})`); g.addColorStop(1, 'rgba(160,80,255,0)'); ctx.fillStyle = g; ctx.fillRect(x + s * 24 - 12, Y + 3, 24, 24); } ctx.globalCompositeOperation = 'source-over'; } // 舉起的雙手發光（預兆）
    if (stun && !e.dying) stars(x, Y + 10, e.t);
    if (!own && e.orb) { // 黑氣：中心漆黑、外圈暗紫，邊上爬著紅色的電光
      const O = e.orb, ox = x + (O.x - e.x) * K, oy = y + (O.y - e.y) * K, r = O.r * K;
      const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, r * 1.3); g.addColorStop(0, 'rgba(10,0,20,1)'); g.addColorStop(0.6, 'rgba(60,10,90,0.95)'); g.addColorStop(0.85, 'rgba(150,40,200,0.6)'); g.addColorStop(1, 'rgba(150,40,200,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ox, oy, r * 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,80,80,0.85)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a0 = st.t * 7 + i * 2.1; ctx.moveTo(ox + Math.cos(a0) * r, oy + Math.sin(a0) * r); ctx.lineTo(ox + Math.cos(a0 + 0.3) * r * 0.7, oy + Math.sin(a0 + 0.3) * r * 0.7); ctx.lineTo(ox + Math.cos(a0 + 0.5) * r * 1.05, oy + Math.sin(a0 + 0.5) * r * 1.05); }
      ctx.stroke();
    }
  }
  function drawMecha(st, e, x, y) {
    const S = G.spr.mecha, sh = e.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0, fast = e.phase >= 2 ? 0.75 : 1;
    const ox = x + e.arm * 20 * K, oy = y - 22 * K;
    if (e.state === 'punch' && !e.fist && e.ax != null) { ctx.strokeStyle = Math.floor(st.t * 12) % 2 ? 'rgba(255,60,40,0.9)' : 'rgba(255,60,40,0.45)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + e.ax * 140 * K, oy + e.ay * 140 * K); ctx.stroke(); ctx.setLineDash([]); }
    if (e.state === 'spin' && e.st < 0.6 * fast) { const k = 0.5 + 0.5 * Math.sin(st.t * 20); ctx.strokeStyle = `rgba(255,60,40,${0.45 + k * 0.45})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - 4, 38 * K, 22 * K, 0, 0, Math.PI * 2); ctx.stroke(); }
    if (vis(e) <= 0) return;
    const spinning = e.state === 'spin' && e.st >= 0.6 * fast && e.st < 0.6 * fast + 1.3;
    let im, ax = 32, ay = 64;
    if (e.state === 'prone' || e.dying) { im = S.prone[Math.floor(e.t * 4) % 2]; ay = 44; }
    else if (e.state === 'jam' || e.state === 'up' || e.state === 'rise') im = S.jam;
    else if (e.state === 'spin') im = S.spin;
    else if (e.fist) im = e.arm < 0 ? S.noL : S.noR;
    else im = S.front[e.state === 'walk' ? Math.floor(e.st / (0.5 * fast)) % 2 : 0];
    if (spinning && Math.floor(e.t * 14) % 2) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(im, -ax, y - ay); ctx.restore(); } else ctx.drawImage(im, x - ax + sh, y - ay);
    if (spinning) { ctx.strokeStyle = 'rgba(235,235,250,0.7)'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { const a0 = e.t * 14 + i * 2.1; ctx.beginPath(); ctx.ellipse(x, y - 30, 40, 14, 0, a0, a0 + 1.1); ctx.stroke(); } }
    if (e.dying && Math.floor(e.t * 16) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(im, x - ax, y - ay); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (e.state === 'prone' && !e.dying) { const k = 0.6 + 0.4 * Math.sin(st.t * 10); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, y - 22, 0, x, y - 22, 20); g.addColorStop(0, `rgba(120,210,255,${0.6 * k})`); g.addColorStop(1, 'rgba(60,150,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 20, y - 42, 40, 40); ctx.globalCompositeOperation = 'source-over'; }
    if (e.state === 'rise' && e.st > e.riseT - 0.5 && Math.floor(st.t * 10) % 2) { ctx.fillStyle = '#ffb060'; ctx.fillRect(x - 7, y - 51, 4, 3); ctx.fillRect(x + 4, y - 51, 4, 3); } // 開場：眼睛一閃一閃地亮起來
    if (e.fist) { // 鐵鍊和飛出去的拳頭
      const fx = ox + e.ax * e.fist.len * K, fy = oy + e.ay * e.fist.len * K, n = Math.max(1, Math.floor(e.fist.len / 7));
      ctx.fillStyle = '#9aa0b0'; for (let i = 1; i < n; i++) { const k = i / n; ctx.fillRect(Math.round(ox + (fx - ox) * k) - 1, Math.round(oy + (fy - oy) * k) - 1, 3, 3); }
      ctx.drawImage(G.spr.mechaFist, fx - 8, fy - 7);
    }
  }
  // 殭屍將軍：從土裡冒出來（vis＝露出的比例）；躲進黑暗時幾乎看不見；掃擊前舉起大刀、前方地上一道紅色的弧（預兆）
  function drawGeneral(st, e, x, y) {
    const S = G.spr, R = e.face > 0, sh = e.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0;
    const up = (e.state === 'sweep' && !e.fired) || e.state === 'douse' || e.state === 'summon', f = e.state === 'walk' ? Math.floor(e.t * 4) % 2 : 0;
    const im = up ? (R ? S.generalUpR : S.generalUp) : (R ? S.generalR : S.general)[f], vis = Math.max(0, Math.min(1, e.vis)), h = Math.round(G.ih(im) * vis), bx = x - (R ? 26 : 30) + sh;
    if (e.state === 'sweep' && !e.fired && !e.shade) { // 掃擊的範圍：前方半圈紅色的弧，越來越亮
      const k = Math.min(1, e.st / (e.wind || 0.6)), a0 = R ? -Math.PI / 2 : Math.PI / 2;
      ctx.strokeStyle = `rgba(255,60,40,${0.35 + k * 0.5})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - 4, 46 * K, 46 * K * 0.55, 0, a0, a0 + Math.PI); ctx.stroke();
    }
    if (vis < 1) { ctx.fillStyle = '#3a2c24'; ctx.beginPath(); ctx.ellipse(x, y + 1, 24, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#5a4434'; ctx.beginPath(); ctx.ellipse(x, y, 19, 3.5, 0, 0, Math.PI * 2); ctx.fill(); }
    let al = e.shade ? 0.16 : 1; if (e.dying) al = Math.max(0.2, e.vis);
    ctx.globalAlpha = al; if (h > 0) ctx.drawImage(im, 0, 0, G.iw(im), h, bx, y + 2 - h, G.iw(im), h); ctx.globalAlpha = 1;
    if (e.dying && Math.floor(e.t * 16) % 2 && h > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(im, 0, 0, G.iw(im), h, bx, y + 2 - h, G.iw(im), h); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (e.state === 'sweep' && e.fired && e.st - e.wind < 0.2) { // 大刀揮過去的白色刀光
      const k = (e.st - e.wind) / 0.2, a0 = R ? -Math.PI / 2 : Math.PI / 2, dir = R ? 1 : -1;
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y - 14, 40 * K, 40 * K * 0.55, 0, a0 + dir * 0, a0 + dir * Math.PI * Math.min(1, k * 1.6 + 0.2), !R); ctx.stroke();
    }
    if (e.state === 'stagger' && !e.dying) { ctx.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) { const a = e.t * 5 + i * 2.1; ctx.fillRect(Math.round(x + Math.cos(a) * 12), Math.round(y - 70 + Math.sin(a) * 3), 2, 2); } }
    if (e.state === 'douse' && !e.fired) { ctx.fillStyle = 'rgba(160,140,220,0.6)'; for (let i = 0; i < 8; i++) { const a = i * 0.785 + e.t * 4, r = 20 + (e.st * 50 % 30); ctx.fillRect(Math.round(x + Math.cos(a) * r * 1.4), Math.round(y - 30 + Math.sin(a) * r * 0.6), 3, 2); } } // 陰風
  }
  // ───────────── 第 6 區：流沙、沙浪、沙蠍女王 ─────────────
  // 流沙：每一片流沙（st.quick.comps，遊戲那邊算好）畫一圈圈往中間轉的沙紋，越裡面轉得越快，中間一個深坑
  // 海市蜃樓的綠洲：看起來是一池晃動的水、旁邊幾棵若隱若現的椰子樹；照妖鏡一照就變回流沙
  function palm(seed) { // 蜃景裡的椰子樹：一節一節的彎樹幹，頂上一圈帶細葉片的葉子，還有兩顆椰子
    const a = new HArt(30, 44), LF = ramp('#4a9a4a', 5, 0.4), TR = ramp('#9a6a3a', 4, 0.3), sg = seed ? 4 : -4;
    for (let Y = 10 * HD; Y < 44 * HD; Y++) {
      const y = Y / HD, xc = 15 + Math.sin((y - 10) / 34 * 1.6) * sg, ring = (y - 10) % 2.5 < 0.5;
      for (let k = -1.5; k <= 1; k += 0.5) a.dot(xc + k, y, ring ? TR[k < 0 ? 1 : 0] : TR[k < -0.5 ? 3 : k < 0.5 ? 2 : 1]);
    }
    for (let k = 0; k < 6; k++) {
      const ang = Math.PI * (0.95 + k * 0.22) + (seed ? 0.1 : -0.1), at = (q) => [15 + Math.cos(ang) * q, 10 + Math.sin(ang) * q * 0.6 + q * q * 0.04];
      for (let q = 2; q < 13; q += 1) { const [x, y] = at(q), L = 2.2 * (1 - q / 14) + 0.8; a.line(x, y, x - Math.sin(ang) * L * 0.6, y + L, LF[1]); a.line(x, y, x + Math.sin(ang) * L * 0.6 + Math.cos(ang) * 0.6, y + L * 0.8, LF[2]); } // 細葉片
      for (let q = 0; q < 13; q += 0.5) { const [x, y] = at(q); a.dot(x, y, LF[q < 6 ? 4 : 3]); a.dot(x, y + 0.5, LF[q < 6 ? 3 : 2]); } // 葉柄
    }
    a.ball(14, 11.2, 1.4, 1.4, TR, { lift: -0.1 }); a.ball(16.4, 11.6, 1.3, 1.3, TR, { lift: -0.15 });
    return a.outline(0.3).canvas();
  }
  // 野外的流沙、綠洲：邊緣跟地面的材質走同一條彎彎的線（不是一格一格的方塊）。畫在另一張圖上，再用這張遮罩裁
  const QM = new Map(); let qc = null;
  function quickMask(st, q, set, key) {
    const k = st.map + key; if (QM.has(k)) return QM.get(k); if (QM.size > 12) QM.clear();
    const P = 8, w = (q.x1 - q.x0 + 1) * AT + P * 2, h = (q.y1 - q.y0 + 1) * AT + P * 2, ox = q.x0 * AT - P, oy = q.y0 * AT - P, a = new Art(w * R, h * R), b = new Art(w * R, h * R), on = (i, j) => set.has(i + ',' + j) ? 1 : 0;
    for (let y = 0; y < h * R; y++) for (let x = 0; x < w * R; x++) { const X = ox + x / R, Y = oy + y / R, f = softEdge(X, Y, 11, on); if (f <= 0.5) continue; a.px(x, y, [0, 0, 0]); if (f < 0.6) b.px(x, y, [66, 34, 18], f < 0.54 ? 150 : 80); }
    const r = { mask: G.hd(a.canvas(), R), rim: G.hd(b.canvas(), R), w, h, ox, oy }; QM.set(k, r); return r;
  }
  function drawQuick(st, at, camX, camY, wf) {
    const soft = !G.maps[st.map].indoor;
    for (const q of st.quick.comps) {
      if ((q.x1 + 1) * AT < camX - 30 || q.x0 * AT > camX + VW + 30 || (q.y1 + 1) * AT < camY - 40 || q.y0 * AT > camY + VH + 30) continue;
      const cx = Math.round(q.cx * K) - camX, cy = Math.round(q.cy * K) - camY, X0 = q.x0 * AT - camX, Y0 = q.y0 * AT - camY, Wd = (q.x1 - q.x0 + 1) * AT, Ht = (q.y1 - q.y0 + 1) * AT;
      for (const mir of [false, true]) {
        ctx.save(); ctx.beginPath(); let any = false;
        for (const [tx, ty] of q.cells) { const c = at(tx, ty), T0 = c && G.tiles[c]; if (!T0 || !T0.quick || !!T0.mirage !== mir) continue; ctx.rect(tx * AT - camX, ty * AT - camY, AT, AT); any = true; }
        if (!any) { ctx.restore(); continue; }
        let back = null, MK = null;
        if (soft) { const set = new Set(); for (const [tx, ty] of q.cells) { const c = at(tx, ty), T0 = c && G.tiles[c]; if (T0 && T0.quick && !!T0.mirage === mir) set.add(tx + ',' + ty); }
          MK = quickMask(st, q, set, [q.x0, q.y0, mir, set.size].join()); if (!qc) qc = G.mk(G.BW, G.BH).getContext('2d'); back = ctx; ctx = qc; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, G.BW, G.BH); ctx.setTransform(R, 0, 0, R, 0, 0); ctx.imageSmoothingEnabled = false; ctx.save();
        } else ctx.clip();
        if (!mir) {
          ctx.fillStyle = 'rgba(120,76,32,0.22)'; ctx.fillRect(X0 - 8, Y0 - 8, Wd + 16, Ht + 16);
          const R = Math.hypot(Wd, Ht) * 0.6, spin = st.t * (q.vortex ? 1.7 : 1);
          for (let r = 5; r < R; r += 7) {
            const a0 = spin * (36 / (r + 8)) + r * 0.37;
            ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(84,52,22,0.34)';
            for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.72, 0, a0 + k * 2.094, a0 + k * 2.094 + 1.1); ctx.stroke(); }
            ctx.lineWidth = 1 / R; ctx.strokeStyle = 'rgba(255,232,180,0.34)';
            for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(cx, cy, r + 2, (r + 2) * 0.72, 0, a0 + k * 2.094 + 0.2, a0 + k * 2.094 + 0.9); ctx.stroke(); }
          }
          const rr = q.vortex ? 34 : 15, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, 'rgba(36,20,8,0.75)'); g.addColorStop(1, 'rgba(36,20,8,0)'); ctx.fillStyle = g; ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
        } else {
          ctx.globalAlpha = 0.7 + Math.sin(st.t * 2.3) * 0.12;
          for (let ty = q.y0 - (soft ? 1 : 0); ty <= q.y1 + (soft ? 1 : 0); ty++) for (let tx = q.x0 - (soft ? 1 : 0); tx <= q.x1 + (soft ? 1 : 0); tx++) if (soft || q.cells.some(c => c[0] === tx && c[1] === ty)) ctx.drawImage(WATER[wf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, tx * AT - camX, ty * AT - camY, AT, AT);
          if (soft) for (let i = 3; i < Ht; i += 5) for (let j = 0; j * 26 < Wd; j++) { // 熱氣讓水面一直晃：一段一段的波光，忽長忽短、左右飄
            const h = hash2(i, j, 171), L = 5 + h * 11 + Math.sin(st.t * 2 + h * 20) * 4; if (h < 0.35) continue; ctx.fillStyle = h > 0.8 ? 'rgba(255,255,255,0.55)' : 'rgba(210,246,250,0.32)';
            ctx.fillRect(snap(X0 + j * 26 + hash2(j, i, 172) * 20 + Math.sin(st.t * 1.6 + i * 0.5) * 5), Y0 + i, snap(L), h > 0.8 ? FP : 1); }
          else { ctx.fillStyle = 'rgba(255,255,255,0.3)'; for (let i = 0; i < Ht; i += 4) ctx.fillRect(X0 + Math.round(Math.sin(st.t * 4 + i * 0.7) * 6), Y0 + i, Wd, 1); }
          ctx.globalAlpha = 1;
        }
        if (back) { ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(MK.mask, MK.ox - camX, MK.oy - camY); ctx.restore(); ctx = back; ctx.restore(); ctx.drawImage(qc.canvas, 0, 0, VW, VH); ctx.drawImage(MK.rim, MK.ox - camX, MK.oy - camY); } else ctx.restore();
        if (mir) { const k = 0.45 + Math.sin(st.t * 1.7) * 0.15; ctx.globalAlpha = k; for (const [ox, s] of [[4, 0], [Wd - 6, 1]]) { const px = X0 + ox + Math.round(Math.sin(st.t * 3 + s) * 2); if (soft) ctx.drawImage(once('palmN' + s, () => G.paint.palm(s)), px - 30, Y0 + 10 - 58); else ctx.drawImage(once('palm' + s, () => palm(s)), px - 12, Y0 - 30); } ctx.globalAlpha = 1; } // 若隱若現的椰子樹
      }
    }
  }
  // 鑽在沙裡的東西（沙蟲、沙蠍女王）：地上一道隆起的沙浪，外面一圈圈往外散的沙紋；shake：快鑽出來了，沙浪抖動、沙粒往上噴
  function drawRipple(x, y, t, shake, s) {
    const j = shake ? Math.round(Math.sin(t * 50) * 1.5) : 0, rx = 12 * s, ry = 4 * s;
    for (let i = 0; i < 2; i++) { const u = (t * 1.6 + i * 0.5) % 1; ctx.strokeStyle = `rgba(110,74,36,${0.5 * (1 - u)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, rx + u * 10 * s, ry + u * 4 * s, 0, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = `rgba(250,226,170,${0.35 * (1 - u)})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(x, y - FP * 2, rx + u * 10 * s, ry + u * 4 * s, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
    ctx.fillStyle = 'rgba(110,76,40,0.45)'; ctx.beginPath(); ctx.ellipse(x + j, y + 1, rx + 2, ry + 1.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0bc80'; ctx.beginPath(); ctx.ellipse(x + j, y, rx, ry * 1.6, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c89c5c'; ctx.fillRect(snap(x + j - rx), snap(y - FP), snap(rx * 2), FP); // 沙丘底部的陰影線
    dot(x + j - rx * 0.5, y - ry * 1.6 + 1, rx * 0.6, 1, '#f4dca8'); dot(x + j - rx * 0.42, y - ry * 1.6 + 1, rx * 0.3, FP, '#fff2d0');
    for (let i = 0; i < 5; i++) dot(x + j - rx * 0.7 + i * rx * 0.33 + Math.sin(i * 2.7) * 2, y - ry * (0.5 + (i % 2) * 0.5), FP, FP, i % 2 ? '#c8a060' : '#fff0c8'); // 沙面的細沙點
    if (shake) for (let i = 0; i < 6; i++) { const a = t * 9 + i * 1.05; chip(x + Math.cos(a) * rx, y - 4 - Math.abs(Math.sin(a * 2)) * 6 * s, 2, 2, ['#9a7440', '#c8a060', '#ecd09a']); }
  }
  function drawWaterRipple(x, y, t, shake) { // 水面下有東西：一團暗影加上一圈圈往外擴的水紋；要跳出來前水面抖、濺水花
    const j = shake ? Math.round(Math.sin(t * 50) * 1.5) : 0;
    ctx.fillStyle = 'rgba(20,44,70,0.38)'; ctx.beginPath(); ctx.ellipse(x + j, y - 3, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 2; i++) { const u = (t * 1.3 + i * 0.5) % 1; ctx.strokeStyle = `rgba(226,246,255,${0.55 * (1 - u)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y - 3, 8 + u * 12, 3 + u * 4, 0, 0, Math.PI * 2); ctx.stroke(); }
    if (shake) for (let i = 0; i < 5; i++) { const a = t * 11 + i * 1.26; dot(x + Math.cos(a) * 9, y - 6 - Math.abs(Math.sin(a * 1.7)) * 7, 2, 2, i % 2 ? '#d8f4ff' : '#ffffff'); }
  }
  function drawBogRipple(x, y, t, shake) { // 毒沼底下有東西：一團暗影，冒出一顆顆破掉的泡泡；要彈出來前抖得厲害
    const j = shake ? Math.round(Math.sin(t * 50) * 1.5) : 0;
    ctx.fillStyle = 'rgba(20,26,6,0.6)'; ctx.beginPath(); ctx.ellipse(x + j, y - 3, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 3; i++) { const u = (t * (shake ? 2.2 : 1.1) + i * 0.37) % 1; ctx.strokeStyle = `rgba(236,255,150,${0.95 * (1 - u)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x - 6 + i * 6 + j, y - 4 - u * 3, 1 + u * 2.4, 0, Math.PI * 2); ctx.stroke(); }
  }
  function stars(x, y, t) { // 頭昏眼花的小星星：胖胖的十字星，中心亮白，偶爾閃出斜角的光
    for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1, sx = snap(x + Math.cos(a) * 10), sy = snap(y + Math.sin(a) * 3);
      dot(sx - 1, sy, 3, 1, '#e8a820'); dot(sx, sy - 1, 1, 3, '#e8a820'); dot(sx - 1 + FP, sy, 2, 1 - FP, '#ffd23a'); dot(sx, sy - 1 + FP, 1 - FP, 2, '#ffd23a'); dot(sx, sy, 1 - FP, 1 - FP, '#fffbe0');
      if (Math.sin(t * 9 + i * 2) > 0.3) for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) dot(sx + u * 1.5 + FP, sy + v * 1.5 + FP, FP, FP, '#fff2a0'); } }
  // 芭蕉扇搧出的風：幾道往前推的白色弧線，夾著被捲起來的沙粒
  function drawGust(e, x, y) {
    const k = Math.min(1, e.t / 0.65), w = 10 + k * 12;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(e.vy, e.vx));
    for (let i = 0; i < 3; i++) { const off = -i * 9 - (e.t * 60) % 9, al = (0.85 - i * 0.22) * (1 - k * 0.5);
      ctx.strokeStyle = `rgba(200,226,248,${al * 0.6})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(off, 0, 4 + i, w - i * 2, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${al})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(off + 0.5, 0, 4 + i, w - i * 2, 0, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke(); }
    ctx.globalAlpha = 0.9; for (let i = 0; i < 7; i++) { const u = (e.t * 3 + i / 7) % 1; chip(-u * 28, Math.sin(i * 2.3 + e.t * 8) * w * 0.8, i % 3 ? 1.5 : 2, 1.5, ['#a88050', '#e0c48c', '#fff0c8']); } ctx.globalAlpha = 1;
    ctx.restore();
  }
  // 沙蠍女王：正面朝下的大蠍子。鑽進沙裡時只看得到一道大沙浪；鑽出來前沙浪抖動、地上一圈紅光（預兆）
  //   尾刺：舉高尾巴（預兆：往主角的方向一條閃爍的紅色虛線），再把尾巴整條往前刺出去；被芭蕉扇吹開沙子時翻倒、肚子朝天
  function drawQueen(st, e, x, y) {
    const S = G.spr, sh = e.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0;
    if (e.state === 'under' || (e.state === 'erupt' && e.st < 0.5)) {
      drawRipple(x, y, e.t, e.state === 'erupt' ? 1 : 0, 2);
      if (e.state === 'erupt') { const k = e.st / 0.5; ctx.strokeStyle = `rgba(255,60,40,${0.35 + k * 0.5})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, 26 * K, 26 * K * 0.55, 0, 0, Math.PI * 2); ctx.stroke(); }
      return;
    }
    if (e.state === 'stun' || e.state === 'blown' || e.state === 'right' || e.dying) {
      const im = S.queenFlip[e.state === 'stun' && !e.dying ? Math.floor(e.t * 8) % 2 : 0], air = e.state === 'blown' ? Math.round(Math.sin(Math.min(1, e.st / 0.5) * Math.PI) * 24) : 0;
      if (e.dying) ctx.globalAlpha = Math.max(0.2, e.vis);
      ctx.drawImage(im, x - 33 + sh, y - 42 - air);
      if (e.dying && Math.floor(e.t * 16) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(im, x - 33, y - 42); ctx.globalCompositeOperation = 'source-over'; }
      ctx.globalAlpha = 1;
      if (e.state === 'stun' && !e.dying) stars(x, y - 52, e.t);
      return;
    }
    const raise = (e.state === 'stab' || e.state === 'spray') && !e.fired, im = raise ? S.queenUp : S.queen[e.state === 'walk' ? Math.floor(e.t * 5) % 2 : 0];
    const vis = Math.max(0, Math.min(1, e.vis)), h = Math.round(G.ih(im) * vis), ox = x, oy = y - Math.round(14 * K);
    if (e.state === 'stab' && !e.fired && e.ax != null && Math.floor(st.t * 12) % 2) { // 尾刺的方向：一條紅色虛線
      ctx.fillStyle = 'rgba(255,70,50,0.85)'; for (let i = 2; i <= 12; i++) { const d = i * 8 * K; ctx.fillRect(Math.round(ox + e.ax * d) - 2, Math.round(oy + e.ay * d) - 2, 4, 4); }
    }
    if (vis < 1) { ctx.fillStyle = '#8a6438'; ctx.beginPath(); ctx.ellipse(x, y + 1, 30, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#c8a060'; ctx.beginPath(); ctx.ellipse(x, y, 24, 5, 0, 0, Math.PI * 2); ctx.fill(); }
    if (h > 0) ctx.drawImage(im, 0, 0, G.iw(im), h, x - 33 + sh, y + 2 - h, G.iw(im), h);
    if (e.dying && Math.floor(e.t * 16) % 2 && h > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(im, 0, 0, G.iw(im), h, x - 33, y + 2 - h, G.iw(im), h); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (e.state === 'stab' && e.fired && e.st - e.wind < 0.35) { // 整條尾巴往前刺出去：一節一節的甲殼，最前面是尾針
      const L = e.reach * K, bx = x, by = y - Math.round(40 * K);
      for (let i = 0; i <= 10; i++) { const k = i / 10, px = bx + (ox + e.ax * L - bx) * k, py = by + (oy + e.ay * L - by) * k - Math.sin(k * Math.PI) * 18, r = 6 - k * 2.5; ctx.fillStyle = '#4a1a30'; ctx.beginPath(); ctx.ellipse(px, py, r + 1, r * 0.8 + 1, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = i % 2 ? '#a04a6a' : '#8a3a5a'; ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill(); }
      const tx = ox + e.ax * L, ty = oy + e.ay * L; ctx.fillStyle = '#f4e8c0'; ctx.beginPath(); ctx.moveTo(tx + e.ax * 10, ty + e.ay * 10); ctx.lineTo(tx - e.ay * 4, ty + e.ax * 4); ctx.lineTo(tx + e.ay * 4, ty - e.ax * 4); ctx.fill(); ctx.fillStyle = '#ff5030'; ctx.fillRect(Math.round(tx + e.ax * 9) - 1, Math.round(ty + e.ay * 9) - 1, 3, 3);
    }
    if (e.state === 'spray' && !e.fired) { ctx.fillStyle = 'rgba(232,200,140,0.8)'; for (let i = 0; i < 6; i++) { const a = e.t * 6 + i * 1.05; ctx.fillRect(Math.round(x + Math.cos(a) * 30), Math.round(y - 14 + Math.sin(a) * 6), 3, 2); } } // 吐沙前揚起的沙
  }
  // 雷擊：t < warn 時地上一圈閃爍的光圈（預兆）；打下來時一道從天而降的閃電，地上留下一塊焦痕
  function drawThunder(st, e, x, y) {
    if (e.t < 0) return;
    if (!e.hit) { const k = Math.min(1, e.t / e.warn), on = Math.floor(st.t * (8 + k * 16)) % 2, r = (13 + (1 - k) * 8) * K; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,246,170,${on ? 0.4 + k * 0.5 : 0.18 + k * 0.3})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = `rgba(255,255,240,${on ? 0.5 + k * 0.4 : 0.2})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(x, y, r - 1.5, r * 0.5 - 1, 0, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = `rgba(140,200,255,${0.12 + k * 0.25})`; ctx.beginPath(); ctx.ellipse(x, y, r * 0.55, r * 0.28, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; return; }
    const s = e.t - e.warn;
    if (s < 1.2) { ctx.fillStyle = `rgba(30,24,40,${0.45 * (1 - s / 1.2)})`; ctx.beginPath(); ctx.ellipse(x, y, 13, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = `rgba(14,10,20,${0.4 * (1 - s / 1.2)})`; ctx.beginPath(); ctx.ellipse(x, y, 7, 2.5, 0, 0, Math.PI * 2); ctx.fill(); } // 焦痕
    if (s > 0.28) return;
    const pts = [[x, y]]; let px = x, py = y; while (py > -20) { py -= 14 + ((e.seed * 7 + pts.length * 13) % 9); px += (((e.seed * 31 + pts.length * 17) % 23) - 11) * 0.9; pts.push([px, py]); }
    const fade = 1 - s / 0.28, forks = []; // 從主幹岔出去的兩三條細枝
    for (let i = 2; i < pts.length - 1; i += 2) { const [a, b] = pts[i], d = ((e.seed * 13 + i * 29) % 2) ? 1 : -1; forks.push([[a, b], [a + d * 7, b + 6], [a + d * 11, b + 13]]); }
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, c] of [[7, `rgba(120,170,255,${0.5 * fade})`], [3, `rgba(200,230,255,${fade})`], [1.5, 'rgba(255,255,255,1)']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); ctx.stroke(); }
    for (const [w, c] of [[2, `rgba(140,190,255,${0.55 * fade})`], [FP, `rgba(255,255,255,${fade})`]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (const f of forks) f.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); ctx.stroke(); }
    const g = ctx.createRadialGradient(x, y, 0, x, y, 34); g.addColorStop(0, `rgba(255,255,255,${0.9 * fade})`); g.addColorStop(1, 'rgba(140,200,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 34, y - 34, 68, 68);
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + e.seed, r = 6 + (1 - fade) * 16; twinkle(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.45, 1.5 * fade, '#ffffff', 'rgba(170,215,255,0.9)'); } // 落地時往外濺的電花
    ctx.globalCompositeOperation = 'source-over';
  }
  // 雷鼓獸：pose 依狀態選；擊鼓時背上的鼓冒電花，衝撞前一排紅色箭頭（預兆），被雷打中自己的鼓時坐倒在地、全身冒電、鼓冒煙
  function drawDrum(st, e, x, y) {
    const S = G.spr.drumbeast, sh = e.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0, stun = e.state === 'stun' || e.dying;
    const im = stun ? S.stun : (e.state === 'beat' || e.state === 'swipe') && !e.fired ? S.beat : e.state === 'charge' ? S.charge : S.idle[e.state === 'walk' ? Math.floor(e.t * 3) % 2 : 0];
    if (e.state === 'charge' && !e.fired && e.dx != null) { ctx.fillStyle = Math.floor(st.t * 10) % 2 ? 'rgba(255,70,50,0.85)' : 'rgba(255,70,50,0.4)'; for (let i = 1; i <= 5; i++) { const d = (18 + i * 14) * K, ax = x + e.dx * d, ay = y - 4 + e.dy * d * 0.8; ctx.beginPath(); ctx.moveTo(ax + e.dx * 6, ay + e.dy * 6); ctx.lineTo(ax - e.dy * 5, ay + e.dx * 5); ctx.lineTo(ax + e.dy * 5, ay - e.dx * 5); ctx.fill(); } }
    if (e.state === 'swipe' && !e.fired) { ctx.strokeStyle = `rgba(255,70,50,${0.3 + e.st / 0.45 * 0.5})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, 44 * K, 22 * K, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = Math.max(0, Math.min(1, e.vis == null ? 1 : e.vis)); ctx.drawImage(im, x - 38 + sh, y - 62); ctx.globalAlpha = 1;
    if (e.dying && Math.floor(e.t * 16) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(im, x - 38, y - 62); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    const drums = () => [0, 1, 2, 3, 4].map(i => { const ang = Math.PI * (1.12 + i * 0.19); return [x + Math.cos(ang) * 31 - 0, y - 62 + 30 + Math.sin(ang) * 23 + (stun ? 8 : e.state === 'charge' ? 4 : 0)]; });
    if ((e.state === 'beat' && e.fired && e.st < 0.9) || e.state === 'rise') { ctx.globalCompositeOperation = 'lighter'; for (const [dx, dy] of drums()) for (let i = 0; i < 3; i++) { const a = st.t * 30 + i * 2.1 + dx; ctx.strokeStyle = i & 1 ? 'rgba(255,246,160,0.9)' : 'rgba(140,210,255,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx + Math.cos(a) * 6, dy + Math.sin(a) * 6 - 4); ctx.lineTo(dx + Math.cos(a + 0.5) * 11, dy + Math.sin(a + 0.5) * 9 - 6); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; }
    if (stun && !e.dying) { ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const a = st.t * 13 + i * 1.05, r = 20 + Math.sin(st.t * 21 + i) * 6; ctx.strokeStyle = i & 1 ? 'rgba(255,246,160,0.8)' : 'rgba(140,210,255,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r, y - 26 + Math.sin(a) * r * 0.7); ctx.lineTo(x + Math.cos(a + 0.2) * (r + 8), y - 26 + Math.sin(a + 0.2) * (r + 8) * 0.7); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(80,80,90,0.55)'; for (const [dx, dy] of drums()) { const u = (st.t * 0.8 + dx * 0.01) % 1; ctx.beginPath(); ctx.ellipse(dx + Math.sin(u * 6) * 3, dy - 6 - u * 16, 3 + u * 4, 2.5 + u * 3, 0, 0, Math.PI * 2); ctx.fill(); } }
    if (e.state === 'bonk') stars(x, y - 66, e.t);
  }
  // 畫一個角色：人物用打光過的圖；妖怪再加上補格的動作（蠕動、飄、踏步、拍翅膀、出手前蹲低、挨打壓扁）
  const PEOPLE = { npc: 1 }, PLAIN = { fx: 1, shot: 1, pick: 1, puddle: 1, wave: 1 };
  function drawEnt(st, e, x, y, shade) {
    if (PLAIN[e.type] || (!e.enemy && !PEOPLE[e.type] && e.type !== 'dclone')) return drawEnt0(st, e, x, y);
    const P = G.paint, hit = !e.boss && e.flash > 0.13 || e.boss && e.flash > 0.27;
    G.skin = shade ? im => im : hit ? P.white : e.enemy || e.type === 'dclone' ? P.enhance : e.dk ? im => P.dark(P.relight(im)) : P.relight; if (!shade && e.enemy) { const f = G.skin; G.skin = im => { e.im0 = im; return f(im); }; } G.pose = shade ? e.pose0 : e.enemy && !e.boss ? P.mobPose(e, x, y, st.t) : null; G.skinTop = 1e9;
    if (!shade) e.pose0 = G.pose; else if (G.pose) G.pose = Object.assign({}, G.pose, { x, y });
    try { drawEnt0(st, e, x, y); } finally { G.skin = null; G.pose = null; }
    if (!shade && e.w0 != null && e.enemy && !e.boss) bang(x, Math.max(y - 60, G.skinTop) - 3, st.t - e.w0); // 要出手了：頭上跳出驚嘆號
  }
  function bang(x, y, s) { const z = 0.5 * (1 + (1 - Math.min(1, s / 0.14)) * 1.2), r = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + a * z, y + b * z, w * z, h * z); }; r(-4, -15, 8, 19, '#3a0a18'); r(-2, -13, 4, 9, '#ffd84a'); r(-2, -2, 4, 4, '#ffd84a'); }
  function drawEnt0(st, e, x, y) {
    const S = G.spr;
    const put = (im, ax, ay) => ctx.drawImage(im, x - ax, y - ay);
    switch (e.type) {
      case 'npc': { const im = S.npc[e.spr][Math.floor(e.t * 1.6) % 2]; put(im, 14, G.ih(im) - 1); break; }
      case 'sign': put(once('sign', sign), 13, 29); break;
      case 'chest': { const im = S.chest[e.open ? 1 : 0]; put(im, G.iw(im) >> 1, G.ih(im) - 2); break; }
      case 'pot': { const im = S.pot[e.grey ? 1 : 0]; put(im, 10, G.ih(im) - 2); break; }
      case 'ghost': { const im = S.ghost[Math.floor(e.t * 4) % 2]; ctx.globalAlpha = 0.9; put(im, G.iw(im) >> 1, G.ih(im) + 2 - Math.round(Math.sin(e.t * 4) * 2)); ctx.globalAlpha = 1; break; }
      case 'archer': { const im = S.archer[e.face < 0 ? 0 : 1]; put(im, G.iw(im) >> 1, G.ih(im) - 2); break; }
      case 'turret': { const row = st.grid[Math.floor(e.y / G.T)], wet = row && '~='.includes(row[Math.floor(e.x / G.T)]), im = (wet ? S.turretW : S.turret)[e.up ? 0 : 1]; put(im, G.iw(im) >> 1, G.ih(im) - 2); break; }
      case 'shot': if (e.kind === 'ray') { // 捧鏡仙童射出的光：一道金白色的短光束
        const n = Math.hypot(e.vx, e.vy) || 1, ux = e.vx / n, uy = e.vy / n; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255,210,90,0.55)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - ux * 14, y - uy * 14); ctx.lineTo(x + ux * 4, y + uy * 4); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,230,0.95)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); break;
      }
      if (e.kind === 'crescent' && e.hero === 1) { // 小龍女的光點：外面一圈青色光暈，後面拖兩顆漸淡的殘影
        const im = LIGHT_SHOT[Math.floor(e.t * 14) % 2], tx = e.vx * K * 0.022, ty = e.vy * K * 0.022;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, y, 0, x, y, 14); g.addColorStop(0, 'rgba(120,230,255,0.55)'); g.addColorStop(1, 'rgba(60,160,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 14, y - 14, 28, 28); ctx.restore();
        ctx.globalAlpha = 0.22; put(im, 11 + Math.round(tx * 2), 11 + Math.round(ty * 2)); ctx.globalAlpha = 0.45; put(im, 11 + Math.round(tx), 11 + Math.round(ty)); ctx.globalAlpha = 1; put(im, 11, 11); break;
      }
      if (e.kind === 'crescent') { // 飛行月牙：後面拖一道淡淡的殘影
        const im = CRESCENT_SHOT[e.dir], tx = Math.round(e.vx * K * 0.03), ty = Math.round(e.vy * K * 0.03);
        ctx.globalAlpha = 0.35; put(im, 13 + tx, 13 + ty); ctx.globalAlpha = 1; put(im, 13, 13); break;
      } if (e.kind === 'gust') { drawGust(e, x, y); break; } if (e.kind === 'leafdart') { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(e.vy, e.vx)); ctx.drawImage(S.leafdart, -6, -4); ctx.restore(); break; }
      if (e.kind === 'gbolt') { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(e.vy, e.vx)); ctx.drawImage(S.gbolt, -6, -2); ctx.restore(); break; }
      { const im = e.kind === 'arrow' ? S.arrow[e.vx < 0 ? 0 : 1] : S[e.kind]; put(im, G.iw(im) >> 1, G.ih(im) >> 1); break; }
      case 'boss': if (e.kind === 'demon') { drawDemon(st, e, x, y); break; } if (e.kind === 'mecha') { drawMecha(st, e, x, y); break; } if (e.kind === 'toad') { drawToad(st, e, x, y); break; } if (e.kind === 'drum') { drawDrum(st, e, x, y); break; } if (e.kind === 'queen') { drawQueen(st, e, x, y); break; } if (e.kind === 'general') { drawGeneral(st, e, x, y); break; } if (e.kind === 'wolf') { drawWolf(st, e, x, y); break; } if (e.kind === 'catfish') { drawCatfish(st, e, x, y); break; } if (e.kind === 'crow') { drawCrow(st, e, x, y); break; } { // 青竹妖：vis 是露出地面的比例（從土裡冒出來／鑽回去時只畫上半截）；出招前抖動
        const im = S.bossBamboo[Math.floor(e.t * 2.4) % 2], h = Math.round(G.ih(im) * Math.max(0, Math.min(1, e.vis))), sh = e.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0;
        if (e.vis < 1) { ctx.fillStyle = '#5a3c22'; ctx.beginPath(); ctx.ellipse(x, y + 1, 22, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#7a5634'; ctx.beginPath(); ctx.ellipse(x, y, 17, 3.5, 0, 0, Math.PI * 2); ctx.fill(); }
        if (h > 0) ctx.drawImage(im, 0, 0, G.iw(im), h, x - 24 + sh, y + 4 - h, G.iw(im), h);
        if (e.dying && Math.floor(e.t * 16) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; if (h > 0) ctx.drawImage(im, 0, 0, G.iw(im), h, x - 24 + sh, y + 4 - h, G.iw(im), h); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
        break;
      }
      case 'shoot': { const air = e.hopT > 0 ? Math.round(Math.sin((1 - e.hopT / 0.3) * Math.PI) * 6) : 0, im = S.shoot[air ? 1 : 0]; put(im, 10, G.ih(im) - 1 + air); break; }
      case 'kappa': { // 河童：衝刺前蹲低抖動
        const im = S.kappa[e.dash > 0 ? 1 : Math.floor(e.t * 5) % 2], sq = e.wind > 0 ? Math.round(Math.sin(e.t * 60)) : 0; put(im, 11 + sq, G.ih(im) - 1 - (e.wind > 0 ? -1 : 0)); break;
      }
      case 'hopper': { const air = e.jump > 0 ? Math.round(Math.sin((1 - e.jump / 0.4) * Math.PI) * 9) : 0, im = S.hopper[air > 2 ? 1 : 0]; put(im, 11, G.ih(im) - 1 + air); break; }
      case 'mole': { // 地洞一直留在原地；躲著時只看得到洞，快出來時洞口的土會抖
        const hx = x + Math.round((e.hx - e.x) * K), hy = y + Math.round((e.hy - e.y) * K);
        ctx.drawImage(S.moleHole, hx - 13, hy - 7);
        if (e.state === 'peek') { const j = Math.floor(e.t * 30) % 2 ? 1 : -1; ctx.fillStyle = '#8a6a44'; for (let i = 0; i < 6; i++) ctx.fillRect(hx - 10 + i * 4 + j, hy - 7 - (i & 1) * 2, 2, 2); }
        if (!e.under) { const im = S.mole[Math.floor(e.t * 8) % 2]; put(im, 11, G.ih(im) - 1); }
        break;
      }
      case 'hopz': { const air = e.air > 0 ? Math.round(Math.sin((1 - e.air / 0.4) * Math.PI) * 10) : 0, im = S.hopz[air > 1 ? 1 : 0]; put(im, 11, G.ih(im) - 1 + air); break; }
      case 'bee': { const im = S.bee[Math.floor(e.t * 16) % 2], fl = e.dvx > 0 && e.dive > 0; if (fl || (e.dive <= 0 && Math.sin(e.ang) < 0)) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(im, -9, y - 30); ctx.restore(); } else put(im, 9, 30); break; }
      case 'twister': { // 小旋風：一層層轉動的灰白橢圓，越上面越寬，底下捲起塵土
        for (let i = 0; i < 7; i++) {
          const k = i / 6, w = 5 + k * 13, yy = y - 3 - i * 5, ox = Math.round(Math.sin(e.t * 9 + i * 0.9) * (2 + k * 3));
          ctx.strokeStyle = `rgba(${230 - i * 6},${236 - i * 4},${240},${0.85 - k * 0.25})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(x + ox, yy, w, 2 + k * 1.5, 0, e.t * 12 + i, e.t * 12 + i + Math.PI * 1.4); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(160,130,90,0.7)'; for (let i = 0; i < 5; i++) { const a = e.t * 10 + i * 1.3; ctx.fillRect(Math.round(x + Math.cos(a) * 10), Math.round(y - 2 + Math.sin(a) * 3), 2, 2); }
        break;
      }
      // 第 3 區的妖怪（動作跟對應的妖怪一樣：火蜥＝河童、火蝠＝大黃蜂、炎靈＝鬼火、熔岩怪＝跳跳花）
      case 'salamander': { const im = S.salamander[e.dash > 0 ? 1 : Math.floor(e.t * 5) % 2], sq = e.wind > 0 ? Math.round(Math.sin(e.t * 60)) : 0; put(im, 12 + sq, G.ih(im) - 1 - (e.wind > 0 ? -1 : 0)); break; }
      case 'firebat': { const im = S.firebat[Math.floor(e.t * 14) % 2]; put(im, 11, 30); break; }
      case 'wisp': { const im = S.wisp[Math.floor(e.t * 6) % 2]; put(im, 10, G.ih(im) + 2 - Math.round(Math.sin(e.t * 4) * 2)); break; }
      case 'magma': { const air = e.jump > 0 ? Math.round(Math.sin((1 - e.jump / 0.4) * Math.PI) * 8) : 0, im = S.magma[air > 2 ? 1 : 0]; put(im, 12, G.ih(im) - 1 + air); break; }
      // 第 4 區的妖怪（雪球兵＝紅鬼弓手、冰蝠＝大黃蜂、雪狼崽＝河童、冰晶怪＝跳跳花）
      case 'snowman': { const im = S.snowman[e.face < 0 ? 0 : 1]; put(im, G.iw(im) >> 1, G.ih(im) - 2); break; }
      case 'icebat': { const im = S.icebat[Math.floor(e.t * 14) % 2]; put(im, 11, 30); break; }
      case 'snowwolf': { const im = S.snowwolf[e.dash > 0 ? 1 : Math.floor(e.t * 5) % 2], sq = e.wind > 0 ? Math.round(Math.sin(e.t * 60)) : 0; put(im, 12 + sq, G.ih(im) - 1 - (e.wind > 0 ? -1 : 0)); break; }
      case 'icecrystal': { const air = e.jump > 0 ? Math.round(Math.sin((1 - e.jump / 0.4) * Math.PI) * 8) : 0, im = S.icecrystal[air > 2 ? 1 : 0]; put(im, 11, G.ih(im) - 1 + air); break; }
      // 第 5 區的妖怪（骷髏弓兵＝紅鬼弓手、燈籠鬼＝鬼火、鬼手＝地鼠精；殭屍倒下後會再爬起來）
      case 'zombie': {
        if (e.state === 'down') { const tw = e.st > e.downT - 1 ? Math.round(Math.sin(e.t * 40)) : 0; put(S.zombieDown, 12 + tw, 10); break; } // 倒在地上：快爬起來時抽動
        if (e.state === 'rise') { // 從土裡爬出來
          const im = S.zombie[0], k = Math.min(1, e.st / 0.7), h = Math.round(G.ih(im) * k);
          ctx.fillStyle = '#3a2c24'; ctx.beginPath(); ctx.ellipse(x, y, 11, 3, 0, 0, Math.PI * 2); ctx.fill();
          if (h > 0) ctx.drawImage(im, 0, 0, G.iw(im), h, x - 11, y + 1 - h, G.iw(im), h); break;
        }
        const im = S.zombie[Math.floor(e.t * 3) % 2], sq = e.wind > 0 ? Math.round(Math.sin(e.t * 60)) : 0; put(im, 11 + sq, G.ih(im) - 1); break;
      }
      case 'lanternghost': { const im = S.lanternghost[Math.floor(e.t * 4) % 2]; put(im, 11, G.ih(im) + 4 - Math.round(Math.sin(e.t * 3) * 3)); break; }
      case 'skeleton': { const im = S.skeleton[e.face < 0 ? 0 : 1]; put(im, 12, G.ih(im) - 2); break; }
      // 第 6 區的妖怪（禿鷲＝大黃蜂；沙蟲躲在沙裡時只看得到沙浪；蜃影的真身和假分身長得一模一樣）
      case 'sandworm': {
        if (e.under) { drawRipple(x, y, e.t, e.state === 'warn' ? 1 : 0, 1); break; }
        const k = e.state === 'down' ? Math.max(0, 1 - e.st / 0.3) : e.state === 'up' && e.st < 0.15 ? e.st / 0.15 : 1, im = S.sandworm[e.state === 'up' && Math.floor(e.t * 6) % 2 ? 1 : 0], h = Math.round(G.ih(im) * k), wob = e.state === 'stun' ? Math.round(Math.sin(e.t * 12) * 2) : 0;
        if (h > 0) ctx.drawImage(im, 0, 0, G.iw(im), h, x - 11 + wob, y + 2 - h, G.iw(im), h);
        if (e.state === 'stun') stars(x, y - 44, e.t);
        break;
      }
      case 'scorpion': {
        if (e.state === 'flip') { const im = S.scorpionFlip; put(im, 14, G.ih(im) - 2 + Math.floor(e.t * 10) % 2); stars(x, y - 24, e.t); break; }
        const raise = e.state === 'raise' || e.state === 'stab', im = (e.face > 0 ? S.scorpionR : S.scorpion)[raise ? 2 : e.state === 'walk' ? Math.floor(e.t * 6) % 2 : 0], sq = e.state === 'raise' ? Math.round(Math.sin(e.t * 60)) : 0;
        put(im, 14 + sq, G.ih(im) - 1); break;
      }
      case 'vulture': { const im = S.vulture[Math.floor(e.t * 8) % 2]; put(im, 15, 36); break; }
      case 'mirage': { const im = S.mirage[Math.floor(e.t * 4) % 2]; ctx.globalAlpha = 0.66 + Math.sin(e.t * 5) * 0.16; put(im, 11, G.ih(im) + 2 - Math.round(Math.sin(e.t * 3) * 2)); ctx.globalAlpha = 1; break; }
      case 'sentry': { const im = S.sentry[st.sentryT > 0 || (st.p && st.p.blow) ? 1 : 0]; put(im, 15, 35); break; } // 守門石獸：看見人時眼睛發光
      case 'qfake': drawRipple(x, y, e.t, 0, 2); break; // 沙蠍女王（第 2 階段）的假沙浪
      case 'thunder': drawThunder(st, e, x, y); break;
      case 'flag': { const s = e.t > 0.7 && Math.floor(st.t * 14) % 2; put(S.flagPlant, 3, 29); if (s) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; put(S.flagPlant, 3, 29); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; } break; } // 雷令旗：快打雷時一閃一閃
      case 'tbird': { const im = S.tbird[Math.floor(e.t * (e.dive > 0 ? 14 : 8)) % 2]; put(im, 12, 30); if (e.dive > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,246,160,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 6, y - 22); ctx.lineTo(x, y - 17); ctx.lineTo(x + 6, y - 22); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; } break; } // 雷雀：俯衝時身上帶電
      case 'guard': { const C2 = e.cracked; let im; if (e.state === 'statue') im = S.guard[0]; else if (e.state === 'wind' || e.state === 'lunge') im = C2 ? S.guardC[2] : S.guard[3]; else { const f = Math.floor(e.t * 4) % 2; im = C2 ? S.guardC[f] : S.guard[1 + f]; } const j = e.state === 'wind' ? Math.round(Math.sin(e.t * 50)) : 0; put(im, 10 - j, 33); break; } // 石像兵
      case 'ballspark': { const im = S.ballspark[Math.floor(e.t * 12) % 2]; put(im, 8, 18 + Math.round(Math.sin(e.t * 6) * 2)); break; } // 雷球
      case 'frog': { const im = S.frog[e.state === 'jump' ? 1 : e.state === 'swell' ? 2 : 0], air = Math.round((e.air || 0) * K), j = e.state === 'swell' ? Math.round(Math.sin(e.t * 50)) : 0; put(im, 10 + j, 17 + air); break; } // 毒蛙：吐毒液前鼓起喉嚨抖一抖
      case 'mud': { // 泥怪：躲著時是地上一灘冒泡的爛泥；站起來時從泥裡慢慢冒出來
        if (e.state === 'hide' || e.state === 'rise') {
          ctx.fillStyle = '#3e342a'; ctx.beginPath(); ctx.ellipse(x, y - 1, 15, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#5e5040'; ctx.beginPath(); ctx.ellipse(x, y - 2, 12, 3.5, 0, 0, Math.PI * 2); ctx.fill();
          const ph = (st.t * 0.8 + (e.x % 7) / 7) % 1; if (ph < 0.6) { ctx.strokeStyle = '#9a8a70'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x - 4 + (e.x % 9), y - 3, 1 + ph * 2, 0, Math.PI * 2); ctx.stroke(); }
          if (e.state === 'rise') { const im = S.mud[0], h = Math.round(G.ih(im) * Math.min(1, e.st / 0.6)); if (h > 0) ctx.drawImage(im, 0, 0, G.iw(im), h, x - 12 + Math.round(Math.sin(e.t * 40)), y - h, G.iw(im), h); }
          break;
        }
        put(S.mud[Math.floor(e.t * 4) % 2], 12, 21); break;
      }
      case 'puppet': { // 木人：上發條時抖個不停，衝刺時身子往前傾
        const j = e.state === 'wind' ? Math.round(Math.sin(e.t * 60)) : 0, im = S.puppet[e.state === 'wind' || e.state === 'dash' ? 2 : e.state === 'walk' ? Math.floor(e.t * 5) % 2 : 0];
        if (e.state === 'wind') { const D = [[0, 1], [0, -1], [-1, 0], [1, 0]][e.face]; ctx.fillStyle = Math.floor(st.t * 12) % 2 ? 'rgba(255,70,50,0.85)' : 'rgba(255,70,50,0.4)'; for (let i = 1; i <= 3; i++) ctx.fillRect(x + D[0] * i * 12 - 2, y - 6 + D[1] * i * 12 - 2, 4, 4); }
        if (e.face === 2) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(im, -8 + j, y - 23); ctx.restore(); } else put(im, 8 + j, 23);
        if (e.state === 'dizzy') stars(x, y - 26, e.t);
        break;
      }
      case 'mirrorboy': { // 捧鏡仙童：依面向換圖（朝左＝側面翻過來）；鏡面一閃是要射光的預兆；擋下攻擊時鏡子一亮
        const v = e.dir === 0 ? 0 : e.dir === 1 ? 1 : 2, im = S.mirrorboy[v], w = G.iw(im), h = G.ih(im), bob = Math.round(Math.sin(e.t * 3) * 1);
        ctx.save(); ctx.translate(x, y - bob); if (e.dir === 2) ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h + 1); ctx.restore();
        const D = [[0, 1], [0, -1], [-1, 0], [1, 0]][e.dir], mx = x + D[0] * 11, my = y - 10 - bob + (e.dir === 1 ? -2 : 0);
        if (e.dir !== 1 && (e.state === 'glint' || e.rf > 0)) {
          const k = e.state === 'glint' ? Math.min(1, e.st / 0.6) : e.rf / 0.25, r = e.state === 'glint' ? 4 + k * 8 : 9;
          ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(mx, my, 0, mx, my, r * 1.6); gr.addColorStop(0, `rgba(255,250,210,${0.4 + k * 0.5})`); gr.addColorStop(1, 'rgba(255,230,150,0)'); ctx.fillStyle = gr; ctx.fillRect(mx - r * 1.6, my - r * 1.6, r * 3.2, r * 3.2);
          if (e.state === 'glint') { ctx.fillStyle = `rgba(255,255,235,${0.6 + k * 0.4})`; ctx.fillRect(Math.round(mx - r), Math.round(my), Math.round(r * 2), 1); ctx.fillRect(Math.round(mx), Math.round(my - r), 1, Math.round(r * 2)); } // 十字閃光
          ctx.globalCompositeOperation = 'source-over';
        }
        break;
      }
      case 'tiangou': { // 天狗：吞了光時是一團黑影（身上閃著星點）；撲咬前壓低身子發抖；長嚎時嘴邊的光被吸進去；吐出來的光是一顆飄在半空的小太陽
        if (e.orb) { // 吐出來的小太陽
          const ox = Math.round(e.orb.x * K) - (Math.round(e.x * K) - x), oy = Math.round(e.orb.y * K) - (Math.round(e.y * K) - y) - Math.min(24, e.orb.t * 60) - Math.sin(e.orb.t * 3) * 2;
          ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(ox, oy, 0, ox, oy, 22); gr.addColorStop(0, 'rgba(255,230,140,0.75)'); gr.addColorStop(1, 'rgba(255,180,60,0)'); ctx.fillStyle = gr; ctx.fillRect(ox - 22, oy - 22, 44, 44); ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#ffe070'; ctx.beginPath(); ctx.arc(ox, oy, 5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(ox - 1.5, oy - 1.5, 2, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,220,110,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + e.orb.t * 1.5; ctx.moveTo(ox + Math.cos(a) * 7, oy + Math.sin(a) * 7); ctx.lineTo(ox + Math.cos(a) * 10, oy + Math.sin(a) * 10); } ctx.stroke();
        }
        const run = ['prowl', 'retreat', 'flee', 'regulp'].includes(e.state), f = e.state === 'howl' ? 3 : e.state === 'lunge' || e.state === 'crouch' ? 2 : run ? Math.floor(e.t * 9) % 2 : 0;
        const im = (e.shade ? S.tiangouShade : S.tiangou)[f], w = G.iw(im), h = G.ih(im), j = e.state === 'crouch' ? Math.round(Math.sin(e.t * 50)) : 0;
        ctx.save(); ctx.translate(x + j, y + (e.state === 'crouch' ? 2 : 0)); if (e.face < 0) ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h + 1); ctx.restore();
        if (e.shade) { ctx.fillStyle = 'rgba(200,200,255,0.8)'; for (let i = 0; i < 4; i++) { const k = (e.t * 0.7 + i * 0.27) % 1; if (k < 0.5) ctx.fillRect(Math.round(x + Math.sin(i * 7.3) * 10), Math.round(y - 6 - (i * 13 % 11)), 1, 1); } } // 黑影上閃爍的星點
        if (e.state === 'howl' && !e.shade) { ctx.globalCompositeOperation = 'lighter'; const k = Math.min(1, e.st / 0.9), mx = x + e.face * 14, my = y - 20; for (let i = 0; i < 6; i++) { const a = i * 1.05 + e.t * 3, r = 18 * (1 - k) + 2; ctx.fillStyle = `rgba(255,220,120,${0.7 * (1 - k * 0.5)})`; ctx.fillRect(Math.round(mx + Math.cos(a) * r), Math.round(my + Math.sin(a) * r * 0.7), 2, 2); } ctx.globalCompositeOperation = 'source-over'; } // 四周的光被吸進嘴裡
        if (e.state === 'spit') stars(x, y - 22, e.t);
        break;
      }
      case 'marionette': { // 提線木偶：頭頂飄著十字提線板，三條絲線拉著頭和兩手；被拉開時往上一提；絲線斷了癱成一堆、線頭在空中晃
        const down = e.state === 'slump' || (e.state === 'rise' && e.st < 0.35), f = e.state === 'wind' || e.state === 'kick' ? 2 : (e.state === 'stalk' || e.mv > 0) ? Math.floor(e.t * 6) % 2 : 0;
        const j = e.state === 'wind' ? Math.round(Math.sin(e.t * 50)) : 0;
        const lift = e.state === 'yank' ? Math.round(Math.sin(Math.min(1, e.st / 0.2) * Math.PI) * 6) : e.state === 'rise' ? Math.round(Math.max(0, 0.7 - e.st) * 8) : e.state === 'stalk' ? Math.round(Math.abs(Math.sin(e.st * 7)) * 3) : 0;
        const bx = Math.round(x + Math.sin(e.t * 1.7) * 2), by = Math.round(y - 46 - Math.sin(e.t * 2.3) - (e.state === 'yank' ? 4 : 0));
        if (down) put(S.marionetteSlump, 12, 15); else put(S.marionette[f], 9 - j, 26 + lift);
        ctx.strokeStyle = 'rgba(240,236,220,0.8)'; ctx.lineWidth = 0.5; ctx.beginPath();
        if (e.state === 'slump') for (const ox of [-8, 0, 8]) { const w = Math.sin(e.t * 2.4 + ox) * 2; ctx.moveTo(bx + ox, by); ctx.quadraticCurveTo(bx + ox + w, by + 5, bx + ox - w, by + 9); } // 斷掉的線頭
        else if (down) { const k = e.st / 0.35; for (const [ox, tx, ty] of [[-8, -7, -2], [0, -6, -8], [8, 14, -10]]) { ctx.moveTo(bx + ox, by); ctx.lineTo(bx + ox + (x + tx - bx - ox) * k, by + (y + ty - by) * k); } } // 新的絲線垂下來
        else { const hd = [[[-5.5, -8.5], [5.5, -8.5]], [[-6.5, -17.5], [5.5, -8.5]], [[-6.5, -18], [6.5, -18]]][f]; ctx.moveTo(bx, by); ctx.lineTo(x - j, y - 24.5 - lift); for (const [i, [hx, hy]] of hd.entries()) { ctx.moveTo(bx + (i ? 8 : -8), by); ctx.lineTo(x - j + hx, y - lift + hy); } }
        ctx.stroke();
        ctx.fillStyle = '#5a3418'; ctx.fillRect(bx - 9, by - 1, 18, 2.5); ctx.fillRect(bx - 1, by - 6, 2.5, 11); ctx.fillStyle = '#cc9056'; ctx.fillRect(bx - 9, by - 1, 18, 1); ctx.fillRect(bx - 1, by - 6, 1, 11); // 十字提線板
        if (e.state === 'slump') stars(x - 4, y - 16, e.t);
        break;
      }
      case 'xbow': { // 機關弩：底座 ＋ 會轉向的弩（瞄準時弓弦拉滿、往前一條紅線）
        put(S.xbowBase, 10, 12); const a = [Math.PI / 2, -Math.PI / 2, Math.PI, 0][e.face];
        if (e.aim > 0) { ctx.strokeStyle = Math.floor(st.t * 14) % 2 ? 'rgba(255,60,40,0.8)' : 'rgba(255,60,40,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + Math.cos(a) * 80, y - 9 + Math.sin(a) * 80); ctx.stroke(); }
        ctx.save(); ctx.translate(x, y - 9); ctx.rotate(a); ctx.drawImage(S.xbowArm[e.aim > 0 ? 1 : 0], -7, -6); ctx.restore(); break;
      }
      case 'roller': put(S.roller[Math.floor(e.spin) % 2], 9, 17); break;
      case 'board': { put(S.board, 14, 29); if (G.questReady && G.questReady() && Math.floor(st.t * 2.5) % 2) { ctx.fillStyle = '#ffe066'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 52, 3, 7); ctx.fillRect(Math.round(x) - 1, Math.round(y) - 43, 3, 3); } break; } // 有懸賞可以領：頭上閃一個「！」
      case 'spring': { // 靈泉：水面泛著光，一顆顆光點往上飄
        put(S.spring, 12, 16); const k = 0.5 + 0.5 * Math.sin(st.t * 2.4);
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(120,230,255,${0.16 + k * 0.14})`; ctx.beginPath(); ctx.ellipse(x, y - 7, 9, 4.5, 0, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 4; i++) { const u = (st.t * 0.45 + i / 4) % 1; ctx.fillStyle = `rgba(190,250,255,${0.9 * (1 - u)})`; ctx.fillRect(Math.round(x - 6 + i * 4 + Math.sin(st.t * 1.7 + i * 2) * 1.5), Math.round(y - 9 - u * 22), 1, 2); }
        ctx.globalCompositeOperation = 'source-over'; break;
      }
      case 'altar': { put(S.altar, 13, 32); drawPearl(ctx, x, y - 27, 6.5, e.n != null ? e.n : G.shardCount ? G.shardCount() : 0, st.t); break; } // 鎮雲珠的供台
      case 'cloudpad': { // 登雲台：石台上的雲紋一閃一閃（帶著筋斗雲時亮一點）
        put(S.cloudpad, 20, 20);
        const on = st.map !== 'hub' || st.flags.jindou, k = 0.5 + 0.5 * Math.sin(st.t * 3);
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,230,140,${(on ? 0.22 : 0.08) * (0.6 + k * 0.4)})`; ctx.beginPath(); ctx.ellipse(x, y - 8, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
        if (on) { ctx.fillStyle = 'rgba(255,240,180,0.8)'; for (let i = 0; i < 3; i++) { const u = (st.t * 0.6 + i / 3) % 1; ctx.fillRect(Math.round(x - 12 + i * 12 + Math.sin(st.t * 2 + i) * 2), Math.round(y - 10 - u * 26), 1, 2); } }
        ctx.globalCompositeOperation = 'source-over'; break;
      }
      case 'tsoldier': { // 天兵：長槍握在盾牌後面；收槍時槍往後拉、槍尖發紅光，刺出去時槍往前伸
        const R = e.face > 0, im = (R ? S.tsoldier : S.tsoldierL)[e.state === 'wind' ? 2 : e.state === 'walk' && st.p && Math.hypot(st.p.x - e.x, st.p.y - e.y) < 150 ? Math.floor(e.t * 5) % 2 : 0], sq = e.state === 'wind' ? Math.round(Math.sin(e.t * 60)) : 0;
        const ext = e.state === 'wind' ? -8 : e.state === 'thrust' ? Math.min(1, e.st / 0.08) * 26 : 0, f = e.face, sy = y - 13, sx0 = x - f * 10 + sq, sx1 = x + f * (22 + ext) + sq;
        ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx0, sy); ctx.lineTo(sx1, sy); ctx.stroke();                                  // 槍桿
        ctx.fillStyle = e.state === 'wind' && Math.floor(e.t * 20) % 2 ? '#ff6a4a' : '#e8ecf4'; ctx.beginPath(); ctx.moveTo(sx1 + f * 7, sy); ctx.lineTo(sx1, sy - 3); ctx.lineTo(sx1, sy + 3); ctx.fill(); // 槍尖
        ctx.fillStyle = '#d0302a'; ctx.fillRect(Math.round(sx1 - f * 3) - 1, sy + 1, 2, 3);                                                                     // 紅纓
        put(im, 11 + sq, G.ih(im) - 1); break;
      }
      case 'block': put(e.coffin ? S.coffin : S.block, 12, 27); break;
      case 'bargate': put(S.bargate, 12, 28); break;                                          // 木閂門（單向門）                                            // 石墩
      case 'plate': put(S.plate[e.heavy ? 'heavy' : 'light'][e.down ? 1 : 0], 11, 20); break;   // 踩板（踩下去時凹進去）
      case 'mistghost': { // 霧鬼：藏在霧裡時只剩一道若有若無的影子和兩點眼光；現形時一閃一閃（預兆）；撲完喘氣時慢慢上下晃
        const v = vis(e), bob = Math.round(Math.sin(e.t * (e.state === 'tired' ? 2 : 4)) * 2), im = S.mistghost[Math.floor(e.t * 3) % 2];
        ctx.globalAlpha = e.state === 'show' && Math.floor(e.t * 16) % 2 ? v * 0.5 : v * 0.92;
        put(im, 12, 32 - bob);
        if (e.mist) { const k = 0.35 + 0.35 * Math.sin(e.t * 2.3); ctx.globalAlpha = k; ctx.fillStyle = '#b8fff4'; ctx.fillRect(x - 3, y - 23 + bob, 2, 2); ctx.fillRect(x + 2, y - 23 + bob, 2, 2); }
        ctx.globalAlpha = 1; break;
      }
      case 'cloudbeast': { // 雲獸：飄著上下晃；化成雲霧時只剩幾團半透明的雲氣（打不到）；凝形時一閃一閃（預兆）
        const bob = Math.round(Math.sin(e.t * 3) * 2);
        if (e.mist) { ctx.globalAlpha = 0.45; for (let i = 0; i < 4; i++) { const a = e.t * 4 + i * 1.57; ctx.fillStyle = i % 2 ? '#e8ecfa' : '#c8cce4'; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 8, y - 16 + Math.sin(a) * 4 + bob, 7, 5, 0, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; break; }
        if (e.state === 'form' && Math.floor(e.t * 16) % 2) ctx.globalAlpha = 0.5;
        const im = S.cloudbeast[e.state === 'bite' || e.state === 'form' ? 1 : Math.floor(e.t * 3) % 2], fl = st.p && st.p.x < e.x;
        if (fl) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(im, -12, y - 30 + bob); ctx.restore(); } else put(im, 12, 30 - bob);
        ctx.globalAlpha = 1; break;
      }
      case 'dclone': if (e.owner) drawDemon(st, e, x, y, e.owner); break;
      case 'trap': put(S.trap[e.up ? 2 : e.warn ? 1 : 0], 12, 20); break;
      case 'ring': { const im = S.ringShot[Math.floor(e.t * 16) % 2]; ctx.globalAlpha = 0.35; put(im, 6 + Math.round(e.vx * 0.02), 6); ctx.globalAlpha = 1; put(im, 6, 6); break; } // 乾坤圈：一邊轉一邊閃
      case 'mudlet': put(S.mudlet[Math.floor(e.t * 6) % 2], 7, 11); break;
      case 'shroom': { // 毒菇：快噴孢子時菌傘鼓起來、抖動，地上一圈越來越亮的綠色範圍（預兆）
        if (e.swell > 0) { const k = 1 - e.swell / 0.8; ctx.strokeStyle = `rgba(170,230,80,${0.3 + k * 0.6})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - 2, 30 * K, 30 * K / 1.3, 0, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = `rgba(170,230,80,${0.08 + k * 0.12})`; ctx.fill(); }
        const j = e.swell > 0 ? Math.round(Math.sin(e.t * 50)) : 0; put(S.shroom[e.swell > 0 ? 1 : 0], 10 + j, 23); break;
      }
      case 'puddle': { // 蟾蜍王的毒水窪：一灘紫綠色的毒水，冒著泡泡，快乾的時候變淡
        const k = Math.max(0, Math.min(1, e.t / 0.3, (e.life - e.t) / 0.8)); ctx.globalAlpha = k;
        ctx.fillStyle = '#4a2e5a'; ctx.beginPath(); ctx.ellipse(x, y, 16, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#6a9a34'; ctx.beginPath(); ctx.ellipse(x - 1, y - 1, 12, 4.2, 0, 0, Math.PI * 2); ctx.fill();
        if (Math.floor(e.t * 3 + e.x) % 2) { ctx.fillStyle = '#d8f070'; ctx.fillRect(x + 3, y - 3, 2, 2); } else { ctx.fillStyle = '#b080d0'; ctx.fillRect(x - 5, y - 2, 2, 2); }
        ctx.globalAlpha = 1; break;
      }
      case 'wave': { const r = (e.r0 + e.t * e.v) * K, k = Math.max(0, 1 - (e.r0 + e.t * e.v) / e.max); ctx.strokeStyle = `rgba(210,190,140,${0.25 + k * 0.6})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y - 2, r, r / 1.6, 0, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = `rgba(255,250,220,${k * 0.6})`; ctx.lineWidth = 1; ctx.stroke(); break; } // 落地的震波
      case 'ghosthand': { // 躲著時只看得到土堆（快出來時土堆抖動）；伸出來時整隻手從土裡冒出來
        if (e.under) { const hx = x + Math.round((e.hx - e.x) * K), hy = y + Math.round((e.hy - e.y) * K), j = e.state === 'peek' ? (Math.floor(e.t * 30) % 2 ? 1 : -1) : 0; ctx.drawImage(S.ghosthand[1], hx - 11 + j, hy - 23); }
        else { const im = S.ghosthand[0]; put(im, 11, 23 + Math.round(Math.sin(e.t * 14))); }
        break;
      }
      case 'crab': { const im = S.crab[Math.floor(e.t * (e.pause > 0 ? 2 : 7)) % 2]; put(im, 13, G.ih(im) - 1); break; }
      case 'leech': { // 水蛭精：躲在毒沼裡只看得到泡泡；預兆時探出頭扭來扭去；彈在空中；黏在主角肩上一鼓一鼓地吸；被甩下來縮成一團；爬的時候一拱一伸
        const im = S.leech[Math.floor(e.t * (e.state === 'crawl' ? 6 : 3)) % 2], w = G.iw(im), h = G.ih(im);
        if (e.state === 'lurk') { drawBogRipple(x, y, e.t, false); break; }
        if (e.state === 'coil') drawBogRipple(x, y, e.t, true);
        ctx.save(); ctx.translate(x, y - Math.round((e.air || 0) * K)); if (e.face > 0) ctx.scale(-1, 1);
        if (e.state === 'coil') { const up = Math.min(1, e.st / 0.25); ctx.beginPath(); ctx.rect(-30, -50, 60, 48); ctx.clip(); ctx.translate(0, 10 - up * 12); ctx.rotate(1.1 + Math.sin(e.t * 22) * 0.18); ctx.drawImage(im, -w / 2 + 4, -h / 2 - 2); }
        else if (e.state === 'spring') { ctx.rotate((0.5 - Math.min(1, e.st / 0.42)) * 1.2); ctx.drawImage(im, -w / 2, -h / 2 - 2); }
        else if (e.state === 'latched') { const s = 0.82 + Math.sin(e.t * 10) * 0.07; ctx.translate(0, -20); ctx.rotate(1.25); ctx.scale(s, s); ctx.drawImage(im, -w / 2, -h / 2); }
        else if (e.state === 'curl') { ctx.rotate(Math.sin(e.t * 14) * 0.2); ctx.drawImage(im, -w / 2, -h + 3); }
        else ctx.drawImage(im, -w / 2, -h + 3);
        ctx.restore();
        if (e.state === 'curl') stars(x, y - 16, e.t);
        break;
      }
      case 'stormlet': { // 雷雲崽：飄在半空；蓄電時下起小雨、變黑、身邊冒電花；劈完雷變淡
        const ch = e.charge || 0, dk = e.state === 'follow' && ch > 1.0, im = S.stormlet[(dk ? 2 : 0) + Math.floor(e.t * 3) % 2], hy = 50 + Math.round(Math.sin(e.t * 3) * 2), sh = dk && ch > 1.6 ? Math.round(Math.sin(e.t * 60)) : 0;
        if (e.state === 'follow' && ch > 0.3) { ctx.fillStyle = 'rgba(170,210,255,0.7)'; for (let i = 0; i < 4; i++) { const u = (e.t * 2.6 + i * 0.27) % 1; ctx.fillRect(Math.round(x - 9 + i * 6), Math.round(y - hy + 8 + u * (hy - 10)), 1, 3); } }
        ctx.globalAlpha = e.state === 'spent' ? 0.55 : 1; put(im, (G.iw(im) >> 1) + sh, hy + (G.ih(im) >> 1)); ctx.globalAlpha = 1;
        if (dk && Math.floor(e.t * 12) % 3 === 0) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,246,160,0.9)'; ctx.lineWidth = 1; ctx.beginPath(); const a = e.t * 7; ctx.moveTo(x + Math.cos(a) * 14, y - hy + Math.sin(a) * 6); ctx.lineTo(x + Math.cos(a) * 18 + 3, y - hy + Math.sin(a) * 6 + 4); ctx.lineTo(x + Math.cos(a) * 16, y - hy + Math.sin(a) * 6 + 7); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; }
        break;
      }
      case 'carp': { // 鯉魚精：潛在水裡只看得到水紋；跳起來時頭先朝上、落下時頭朝下；落點畫一圈紅色的預兆；躺在岸上拍尾巴；被凍住時只露出上半身
        const tgt = (e.state === 'aim' || (e.state === 'leap' && !e.back));
        if (tgt) { const tx = x + (e.tx - e.x) * K, ty = y + (e.ty - e.y) * K, k = e.state === 'aim' ? Math.min(1, e.st / 0.6) : 1; ctx.strokeStyle = `rgba(255,80,60,${0.35 + 0.45 * (Math.floor(st.t * 10) % 2)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(tx, ty, 5 + 9 * k, 2 + 3 * k, 0, 0, Math.PI * 2); ctx.stroke(); }
        if (e.state === 'swim' || e.state === 'aim') { drawWaterRipple(x, y, e.t, e.state === 'aim'); break; }
        const im = S.carp[Math.floor(e.t * (e.state === 'flop' ? 9 : 6)) % 2], w = G.iw(im), h = G.ih(im);
        ctx.save(); ctx.translate(x, y - Math.round((e.air || 0) * K)); if (e.face > 0) ctx.scale(-1, 1);
        if (e.state === 'leap') { const k = Math.min(1, e.st / (e.back ? 0.55 : 0.7)); ctx.rotate((0.5 - k) * 1.3); ctx.drawImage(im, -w / 2, -h / 2 - 4); }
        else if (e.state === 'stuck') { ctx.save(); ctx.beginPath(); ctx.rect(-30, -60, 60, 62); ctx.clip(); ctx.translate(0, -14); ctx.rotate(1.2); ctx.drawImage(im, -w / 2 + 4, -h / 2 - 6); ctx.restore(); ctx.fillStyle = 'rgba(206,242,255,0.72)'; ctx.beginPath(); ctx.ellipse(0, 0, 14, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1; ctx.stroke(); }
        else { ctx.rotate(Math.sin(e.t * 18) * 0.18); ctx.drawImage(im, -w / 2, -h + 4); }
        ctx.restore();
        if (e.state === 'flop') stars(x, y - 22, e.t);
        break;
      }
      case 'jelly': { const im = S.jelly[Math.floor(e.t * 3) % 2]; put(im, 10, G.ih(im) + 4 - Math.round(Math.sin(e.t * 3) * 3)); break; }
      case 'spike': if (e.icy) { // 冰柱：地上的影子越來越大（預兆），冰柱從上面掉下來，砸在地上碎掉
        if (e.t < 0) break;
        if (e.t < e.warn) {
          const k = e.t / e.warn; ctx.fillStyle = `rgba(20,40,90,${0.2 + k * 0.35})`; ctx.beginPath(); ctx.ellipse(x, y - 2, 3 + k * 6, 1.5 + k * 2.4, 0, 0, Math.PI * 2); ctx.fill();
          if (k > 0.35) { const yy = y - 6 - (1 - k) * 140; ctx.drawImage(S.icicle, x - 5, Math.round(yy) - 24); }
        } else { const u = e.t - e.warn; if (u < 0.3) { ctx.globalAlpha = 1 - u / 0.3; ctx.drawImage(S.icicle, x - 5, y - 26); ctx.globalAlpha = 1; } const k = Math.min(1, u / 0.4), cols = ['#e8f8ff', '#9ad8f4', '#5ab0e0']; for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3, r = 3 + k * 14; ctx.fillStyle = cols[i % 3]; ctx.globalAlpha = 1 - k; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y - 4 + Math.sin(a) * r * 0.5 - 8 * k + k * k * 10), 3, 2); } ctx.globalAlpha = 1; }
        break;
      } if (e.fire) {
        if (e.t < 0) break;
        ctx.globalCompositeOperation = 'lighter';
        if (e.t < e.warn) {
          const k = e.t / e.warn; ctx.fillStyle = `rgba(255,${90 + k * 80},30,${0.25 + k * 0.4})`; ctx.beginPath(); ctx.ellipse(x, y - 2, 6 + k * 6, 2.5 + k * 2.4, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd060'; for (let i = 0; i < 4; i++) { const a = e.t * 7 + i * 1.6, r = 3 + k * 6; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y - 2 + Math.sin(a) * r * 0.45 - k * 3), 2, 2); }
        } else {
          const u = e.t - e.warn, k = u < 0.06 ? u / 0.06 : u > 0.4 ? Math.max(0, 1 - (u - 0.4) / 0.2) : 1, h = Math.round(44 * k);
          if (h > 0) for (let j = 0; j < h; j += 2) { const q = j / h, w = Math.round((7 - q * 4) + Math.sin(e.t * 40 + j) * 1.5); ctx.fillStyle = q < 0.3 ? 'rgba(255,240,170,0.9)' : q < 0.7 ? 'rgba(255,170,50,0.85)' : 'rgba(255,90,30,0.7)'; ctx.fillRect(x - w, y - j - 2, w * 2, 2); }
        }
        ctx.globalCompositeOperation = 'source-over';
        break;
      } if (e.water) { // 水柱：先冒泡（預兆），再往上噴
        if (e.t < 0) break;
        if (e.t < e.warn) {
          const k = e.t / e.warn; ctx.fillStyle = 'rgba(40,90,150,0.55)'; ctx.beginPath(); ctx.ellipse(x, y - 2, 6 + k * 6, 2.5 + k * 2.4, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(220,245,255,0.9)'; for (let i = 0; i < 4; i++) { const a = e.t * 9 + i * 1.6, r = 2 + k * 6; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y - 2 + Math.sin(a) * r * 0.45 - (i & 1)), 2, 2); }
        } else {
          const u = e.t - e.warn, k = u < 0.06 ? u / 0.06 : u > 0.4 ? Math.max(0, 1 - (u - 0.4) / 0.2) : 1, h = Math.round(42 * k), wob = Math.round(Math.sin(e.t * 40));
          if (h > 0) {
            ctx.fillStyle = 'rgba(70,140,220,0.85)'; ctx.fillRect(x - 6 + wob, y - h, 12, h);
            ctx.fillStyle = 'rgba(170,225,255,0.9)'; ctx.fillRect(x - 3 + wob, y - h, 4, h); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 2 + wob, y - h, 2, h);
            ctx.fillStyle = 'rgba(230,248,255,0.95)'; for (let i = 0; i < 6; i++) { const a = i * 1.05 + e.t * 12; ctx.fillRect(Math.round(x + Math.cos(a) * 8), Math.round(y - h + Math.sin(a) * 3), 3, 3); }
            ctx.fillStyle = 'rgba(200,235,255,0.7)'; ctx.beginPath(); ctx.ellipse(x, y - 1, 11, 3.5, 0, 0, Math.PI * 2); ctx.fill();
          }
        }
        break;
      } { // 竹刺：先是一圈抖動的裂痕（預兆），時間到才從土裡竄出來
        if (e.t < 0) break;
        if (e.t < e.warn) {
          const k = e.t / e.warn, j = Math.floor(e.t * 30) % 2;
          ctx.fillStyle = 'rgba(60,36,20,0.75)'; ctx.beginPath(); ctx.ellipse(x, y - 2, 6 + k * 5, 2.5 + k * 2, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#2a1a10'; for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4, r = 3 + k * 7; ctx.fillRect(Math.round(x + Math.cos(a) * r) + j, Math.round(y - 2 + Math.sin(a) * r * 0.45), 2, 1); }
          if (k > 0.6) { ctx.fillStyle = '#f4f0d0'; ctx.fillRect(x - 1 + j, y - 4, 2, 2); }
        } else {
          const u = e.t - e.warn, k = u < 0.07 ? u / 0.07 : u > 0.4 ? Math.max(0, 1 - (u - 0.4) / 0.2) : 1, im = S.spike, h = Math.round(G.ih(im) * k);
          if (h > 0) ctx.drawImage(im, 0, 0, G.iw(im), h, x - 7, y + 1 - h, G.iw(im), h);
        }
        break;
      }
      case 'bomb': { // 霹靂彈：引信冒火花；快爆炸時變紅閃爍、越閃越快
        const left = e.fuse - e.t, im = S.bombObj[Math.floor(e.t * 10) % 2]; put(im, 8, 16);
        if (left < 1.2 && Math.floor(e.t * (left < 0.5 ? 24 : 12)) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,60,30,0.7)'; ctx.beginPath(); ctx.arc(x, y - 6, 9, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
        break;
      }
      case 'pick': if (e.life > 2 || Math.floor(e.t * 10) % 2) { const im = S[e.kind], z = e.t < 0.34 ? Math.sin(e.t / 0.34 * Math.PI) * 17 : e.t < 0.54 ? Math.sin((e.t - 0.34) / 0.2 * Math.PI) * 6 : Math.abs(Math.sin((e.t - 0.54) * 5)) * 3; put(im, G.iw(im) >> 1, G.ih(im) + Math.round(z)); } break; // 剛掉出來先彈高兩下
      case 'fx': drawFx(e, x, y); break;
    }
  }
  // 鯰魚大王：潛水時只看得到水面下的黑影；浮出來時畫露出水面的頭（vis = 露出的比例）；被炸暈時翻肚躺在岸上
  function drawCatfish(st, e, x, y) {
    const S = G.spr, sh = e.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0, land = ['fly', 'stun', 'hop'].includes(e.state);
    if (land) {
      const im = S.catBelly[e.state === 'stun' ? Math.floor(e.t * 6) % 2 : 0], air = Math.round((e.air || 0) * K);
      if (e.dying) ctx.globalAlpha = Math.max(0.2, e.vis);
      ctx.drawImage(im, x - 36, y - 30 - air);
      if (e.dying && Math.floor(e.t * 16) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(im, x - 36, y - 30 - air); ctx.globalCompositeOperation = 'source-over'; }
      ctx.globalAlpha = 1;
      if (e.state === 'stun' && !e.dying) { ctx.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) { const a = e.t * 5 + i * 2.1; ctx.fillRect(Math.round(x - 18 + Math.cos(a) * 9), Math.round(y - 34 + Math.sin(a) * 3), 2, 2); } }
      return;
    }
    // 水面下的黑影和漣漪
    if (e.vis < 1) {
      ctx.fillStyle = 'rgba(8,18,30,0.42)'; ctx.beginPath(); ctx.ellipse(x + Math.sin(e.t * 3) * 2, y - 4, 28, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(220,245,255,0.35)'; ctx.lineWidth = 1; const r = (e.t * 20) % 24; ctx.beginPath(); ctx.ellipse(x, y - 4, 10 + r, 3 + r * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
    }
    const vis = Math.max(0, Math.min(1, e.vis)); if (vis <= 0) return;
    const im = S.catHead[e.state === 'inhale' ? 1 : 0], h = Math.round(G.ih(im) * vis), wide = e.state === 'gulp' ? 8 : 0;
    ctx.drawImage(im, 0, 0, G.iw(im), h, x - 32 + sh - wide / 2, y + 2 - h, G.iw(im) + wide, h);
    ctx.strokeStyle = 'rgba(230,248,255,0.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + 1, 26 + Math.sin(e.t * 6) * 2, 5, 0, 0, Math.PI * 2); ctx.stroke();
    if (e.state === 'inhale' && e.st > 0.3) { // 吸氣：一圈白色的氣流往嘴巴收
      ctx.fillStyle = 'rgba(235,250,255,0.8)';
      for (let i = 0; i < 10; i++) { const a = i * 0.63, r = 70 - ((e.t * 90 + i * 23) % 64); ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y - 12 + Math.sin(a) * r * 0.7), 3, 1); }
    }
  }
  // 火鴉王：飛在空中（air＝離地高度），身上的火焰一直冒；被水澆熄後掉在地上暈倒（灰黑色、頭上轉星星、冒白煙）
  //   俯衝的預兆：主角腳下一個紅色的瞄準圈；醒過來的預兆：火焰越冒越大
  function drawCrow(st, e, x, y) {
    const S = G.spr, sh = e.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0, air = Math.round((e.air || 0) * K);
    if (e.state === 'swoop' && e.tx != null && !e.fired) { // 瞄準圈
      const mx = x + Math.round((e.tx - e.x) * K), my = y + Math.round((e.ty - e.y) * K), r = 10 + Math.sin(st.t * 20) * 2;
      ctx.strokeStyle = 'rgba(255,60,40,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(mx, my - 2, r, r * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,60,40,0.9)'; ctx.fillRect(mx - 1, my - 8, 2, 4); ctx.fillRect(mx - 1, my + 2, 2, 3); ctx.fillRect(mx - 14, my - 3, 4, 2); ctx.fillRect(mx + 10, my - 3, 4, 2);
    }
    const down = e.state === 'stun' || (e.state === 'fall' && e.air < 8) || (e.state === 'reignite' && e.st < 0.7) || e.dying;
    if (down) {
      const im = S.crowDown; if (e.dying) ctx.globalAlpha = Math.max(0.2, e.vis);
      ctx.drawImage(im, x - 28 + sh, y - 26);
      if (e.dying && Math.floor(e.t * 16) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(im, x - 28, y - 26); ctx.globalCompositeOperation = 'source-over'; }
      ctx.globalAlpha = 1;
      if (e.state === 'stun' && !e.dying) {
        ctx.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) { const a = e.t * 5 + i * 2.1; ctx.fillRect(Math.round(x + Math.cos(a) * 10), Math.round(y - 30 + Math.sin(a) * 3), 2, 2); }
        ctx.fillStyle = 'rgba(220,220,230,0.5)'; for (let i = 0; i < 3; i++) { const u = (e.t * 0.8 + i / 3) % 1; ctx.fillRect(Math.round(x - 8 + i * 8 + Math.sin(u * 6 + i) * 3), Math.round(y - 16 - u * 26), 3, 3); }
      }
      if (e.state === 'reignite') { const k = e.st / 0.7; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,140,40,${0.2 + k * 0.5})`; for (let i = 0; i < 8; i++) { const a = i * 0.785 + e.t * 3, r = 10 + k * 14; ctx.fillRect(Math.round(x + Math.cos(a) * r) - 2, Math.round(y - 12 + Math.sin(a) * r * 0.5) - 4, 4, 6); } ctx.globalCompositeOperation = 'source-over'; }
      return;
    }
    const im = S.crow[Math.floor(e.t * (e.state === 'swoop' && e.fired ? 3 : 7)) % 2], bx = x - 30 + sh, by = y - air - G.ih(im) + 8;
    // 全身的火焰光暈（扇形火球出手前、剛醒來時更亮）
    const blz = e.blaze > 0, hot = e.state === 'fan' && !e.fired ? 1.6 : e.state === 'reignite' ? 1.8 : blz ? 1.45 + Math.sin(e.t * 14) * 0.1 : 1, cy = by + 26, R = 30 * hot; // 火勢正旺（水澆不熄）：光暈更大、偏白熱
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, cy, 0, x, cy, R); g.addColorStop(0, blz ? 'rgba(255,236,170,0.6)' : 'rgba(255,170,60,0.45)'); g.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = g; ctx.fillRect(x - R, cy - R, R * 2, R * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(im, bx, by);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) { const a = i * 0.63 + e.t * 2, u = (e.t * 1.6 + i * 0.37) % 1, r = 14 + (i % 3) * 5; ctx.fillStyle = u < 0.4 ? 'rgba(255,230,140,0.8)' : 'rgba(255,120,40,0.7)'; ctx.fillRect(Math.round(x + Math.cos(a) * r * 1.3), Math.round(cy + Math.sin(a) * r * 0.6 - u * 14), 2, 3); }
    ctx.globalCompositeOperation = 'source-over';
  }
  // 被寒冰珠凍住的妖怪：包在一塊半透明的冰裡
  function drawFrozen(e, x, y) {
    const w = 26, h = 28, X = x - 13, Y = y - 27; ctx.fillStyle = 'rgba(150,215,255,0.4)'; ctx.fillRect(X, Y, w, h);
    ctx.fillStyle = 'rgba(110,180,240,0.35)'; ctx.fillRect(X, Y + h - 5, w, 5); ctx.fillRect(X + w - 4, Y, 4, h - 5); // 下緣、右緣厚一點、深一點
    ctx.fillStyle = 'rgba(200,240,255,0.35)'; ctx.fillRect(X, Y, w, 3); // 頂面
    ctx.strokeStyle = 'rgba(232,250,255,0.9)'; ctx.lineWidth = FP; ctx.strokeRect(X + FP / 2, Y + FP / 2, w - FP, h - FP);
    ctx.strokeStyle = 'rgba(90,160,220,0.7)'; ctx.beginPath(); ctx.moveTo(X + FP, Y + h - FP / 2); ctx.lineTo(X + w - FP / 2, Y + h - FP / 2); ctx.lineTo(X + w - FP / 2, Y + FP); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; for (let k = 0; k < 16; k++) ctx.fillRect(X + 3 + k * FP, Y + 12 - k * FP, FP, FP); for (let k = 0; k < 8; k++) ctx.fillRect(X + 4 + k * FP, Y + 15 - k * FP, FP, FP); // 兩道斜斜的反光
    ctx.fillRect(X + 3, Y + 3, 3, FP); ctx.fillRect(X + 3, Y + 3, FP, 2);
    ctx.fillStyle = 'rgba(200,236,255,0.7)'; for (let k = 0; k < 10; k++) ctx.fillRect(X + 16 + ((k * 3) % 4) * FP, Y + 8 + k * FP * 2, FP, FP * 2); // 冰裡的裂紋
    twinkle(X + w - 5, Y + 4, 1.5, '#ffffff', 'rgba(230,250,255,0.9)');
    if (e.ice < 0.6 && Math.floor(e.t * 12) % 2) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(X, Y, w, h); } // 快融化了：一閃一閃
  }
  // 霜狼：側面的大狼，依面向左右翻轉；披著冰甲時身上一圈冰藍色的寒氣。
  //   衝撞的預兆：伏低身體抖動，前方出現一排紅色箭頭；冰甲被火融掉時冒白煙，重新結冰時冰甲慢慢浮現（預兆）
  function drawWolf(st, e, x, y) {
    const S = G.spr, R = e.face > 0, sh = e.shake > 0 ? Math.round(Math.sin(e.t * 70) * 1.5) : 0, air = Math.round((e.air || 0) * K);
    const moving = ['prowl', 'charge'].includes(e.state) && !(e.state === 'charge' && !e.fired), f = moving ? Math.floor(e.t * (e.state === 'charge' ? 12 : 6)) % 2 : 0;
    const bare = (R ? S.wolfR : S.wolf)[f], arm = (R ? S.wolfAR : S.wolfA)[f], crouch = e.state === 'charge' && !e.fired ? 3 : 0, bx = x - 32 + sh, by = y - 44 - air + crouch;
    if (e.state === 'charge' && !e.fired && e.dx != null) { // 衝撞的方向：一排閃爍的紅色箭頭
      ctx.fillStyle = Math.floor(st.t * 12) % 2 ? 'rgba(255,70,50,0.9)' : 'rgba(255,170,120,0.8)';
      for (let i = 1; i <= 5; i++) { const px = x + e.dx * (20 + i * 14) * K, py = y - 4 + e.dy * (20 + i * 14) * K; ctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4); }
    }
    if (e.armor && !e.dying) { ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, by + 26, 0, x, by + 26, 36); g.addColorStop(0, 'rgba(140,210,255,0.28)'); g.addColorStop(1, 'rgba(120,200,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 36, by - 10, 72, 72); ctx.globalCompositeOperation = 'source-over'; }
    if (e.dying) ctx.globalAlpha = Math.max(0.2, e.vis);
    ctx.drawImage(e.armor ? arm : bare, bx, by);
    if (e.state === 'refreeze' && !e.armor) { ctx.globalAlpha = Math.min(1, e.st / 1.1) * 0.85; ctx.drawImage(arm, bx, by); ctx.globalAlpha = 1; }
    if (e.dying && Math.floor(e.t * 16) % 2) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(bare, bx, by); ctx.globalCompositeOperation = 'source-over'; }
    ctx.globalAlpha = 1;
    if (e.state === 'charge' && e.fired) { ctx.fillStyle = 'rgba(235,245,255,0.75)'; for (let i = 0; i < 6; i++) { const u = (e.t * 3 + i / 6) % 1; ctx.fillRect(Math.round(x - e.dx * (16 + u * 26) * K + Math.sin(i * 2.1) * 8), Math.round(y - 3 - e.dy * (16 + u * 26) * K - u * 6), 3, 3); } } // 衝撞時揚起的雪
    if (e.state === 'stagger' || (e.melt > 0 && !e.armor && e.state !== 'refreeze' && Math.floor(e.t * 3) % 3 === 0)) { ctx.fillStyle = `rgba(235,240,248,${e.state === 'stagger' ? 0.7 : 0.35})`; for (let i = 0; i < 4; i++) { const u = (e.t * 0.9 + i / 4) % 1; ctx.fillRect(Math.round(x - 14 + i * 9 + Math.sin(u * 6 + i) * 3), Math.round(by + 16 - u * 26), 4, 4); } } // 冰甲融化冒出的白煙
    if (e.state === 'bonk') { ctx.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) { const a = e.t * 6 + i * 2.1; ctx.fillRect(Math.round(x + (R ? 18 : -18) + Math.cos(a) * 8), Math.round(by + 6 + Math.sin(a) * 3), 2, 2); } } // 撞牆頭昏
  }
  // 飛雲履：腳下的一朵小白雲
  function drawCloud(x, y, t) {
    for (const [ox, oy, r] of [[0, 0, 7], [-7, 1, 5], [7, 1, 5], [-3, -3, 4], [4, -3, 4]]) { ctx.fillStyle = 'rgba(170,186,224,0.95)'; ctx.beginPath(); ctx.ellipse(x + ox, y + oy + 1, r + 1, r * 0.6 + 1, 0, 0, Math.PI * 2); ctx.fill(); }
    for (const [ox, oy, r] of [[0, 0, 7], [-7, 1, 5], [7, 1, 5], [-3, -3, 4], [4, -3, 4]]) { ctx.fillStyle = '#dfe8f8'; ctx.beginPath(); ctx.ellipse(x + ox, y + oy, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(x + ox - FP, y + oy - FP * 2, r - FP * 2, r * 0.6 - FP * 2, 0, 0, Math.PI * 2); ctx.fill(); }
    for (let i = 0; i < 2; i++) { const a = t * 4 + i * 3.1; dot(x + Math.cos(a) * 9, y + 3 + Math.sin(a) * 2, FP, FP, 'rgba(255,255,255,0.8)'); } // 雲邊飄出來的小雲屑
  }
  function drawFx(e, x, y) {
    const k = e.t / (e.life || 0.45);
    if (e.kind === 'chips') { // 打中：從妖怪身上噴出幾塊同顏色的碎片，落地彈一下
      for (const c of e.parts) { const t = e.t, tl = (c.vz + Math.sqrt(c.vz * c.vz + 2 * 465 * 10)) / 465, u = t - tl, z = u < 0 ? 10 + c.vz * t - 232 * t * t : Math.max(0, c.vz * 0.6 * u - 232 * u * u), f = u < 0 ? t : tl + u * 0.6, r = c.r * (1 - k * k); if (r < 0.3) continue; ctx.fillStyle = c.c; const s = Math.ceil(r * 2) / 2; ctx.fillRect(snap(x + c.vx * f), snap(y + c.vy * f - z), s, s); } return;
    }
    if (e.kind === 'hitspark') { // 打中的一瞬間：往外射的白色光芒
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, y); ctx.rotate(e.a * 6.28); ctx.fillStyle = '#fff6d0'; for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); const a = 4 + k * 13, b = (i & 1 ? 10 : 17) * (1 - k), w = 1.3 * (1 - k); ctx.beginPath(); ctx.moveTo(a, -w); ctx.lineTo(a + b, 0); ctx.lineTo(a, w); ctx.fill(); } G.light.glow(ctx, 0, 0, 25, [255, 220, 150], 1 - k); ctx.restore(); return;
    }
    if (e.kind === 'hitring') { // 打倒：一圈往外擴的衝擊波
      const r = 6 + 29 * Math.sqrt(k); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,232,170,${1 - k})`; ctx.lineWidth = 4.5 * (1 - k) + 0.5; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.74, 0, 0, 6.29); ctx.stroke(); G.light.glow(ctx, x, y, 46, [255, 190, 110], (1 - k) * 0.9); ctx.restore(); return;
    }
    if (e.kind === 'coinfly') { // 撿到的錢飛到畫面上方的錢數那裡
      const q = k * k, tx = x + (315 - x) * q, ty = y + (15 - y) * q - Math.sin(k * Math.PI) * 20, im = G.spr.coin, w = Math.abs(Math.cos(e.t * 12)); ctx.drawImage(im, tx - G.iw(im) / 2 * w, ty - G.ih(im) / 2, G.iw(im) * w, G.ih(im)); return;
    }
    if (e.kind === 'clink') { // 武器擋下攻擊：四角星形的火花一閃，旁邊迸出幾點碎光
      const u = 1 - k, L = 2 + u * 5;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * u; ctx.fillStyle = '#ffe9a0'; ctx.fillRect(snap(x - 2.5), snap(y - 2.5), 5, 5); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      twinkle(x, y, L, '#ffffff', k < 0.5 ? '#fff3b0' : '#ffc84a');
      if (k < 0.6) { twinkle(x, y, L * 0.45, '#ffffff', '#ffffff'); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, r = 2 + k * 9; dot(x + Math.cos(a) * r, y + Math.sin(a) * r, FP * 2, FP * 2, i % 2 ? '#ffe066' : '#ffffff'); } }
      return;
    }
    if (e.kind === 'smoke') { // 打中：一小團白煙往上冒、慢慢散開
      const L = []; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, r = 3 + k * 11; L.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7 - k * 10, 4.5 + k * 6 - (i % 2) * 1.5]); }
      ctx.globalAlpha = 0.95 * (1 - k * k); cluster(L, '#c4c8de', '#ffffff', null); ctx.globalAlpha = 1;
      return;
    }
    if (e.kind === 'bloom') { // 打倒：先亮起一圈光環，接著散成四片花瓣，邊轉邊飄落
      if (k < 0.45) { const u = k / 0.45; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,220,150,${0.8 - u * 0.5})`; ctx.lineWidth = 3.5 - u * 1.5; ctx.beginPath(); ctx.ellipse(x, y, 4 + u * 16, (4 + u * 16) * 0.75, 0, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = `rgba(255,255,240,${1 - u * 0.6})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(x, y, 4 + u * 16, (4 + u * 16) * 0.75, 0, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + u * 2, r = 4 + u * 16; twinkle(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.75, 2 * (1 - u), '#ffffff', 'rgba(255,240,190,0.9)'); }
        ctx.globalCompositeOperation = 'source-over'; }
      if (k > 0.3) { const u = (k - 0.3) / 0.7;
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4 + u * 1.4, r = 14 + u * 16, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.75 + u * u * 10;
          ctx.save(); ctx.translate(px, py); ctx.rotate(a + u * 5); ctx.globalAlpha = 1 - u * u;
          ctx.fillStyle = '#e888a8'; ctx.beginPath(); ctx.ellipse(FP, FP, 6.5, 3.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffb8d0'; ctx.beginPath(); ctx.ellipse(0, 0, 6.5 - FP, 3.3 - FP, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff4f8'; ctx.beginPath(); ctx.ellipse(-1.6, -0.8, 2.8, 1.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#f098b8'; ctx.fillRect(-4, -FP / 2, 7, FP); // 花瓣中間的一條紋
          ctx.restore(); }
        ctx.globalAlpha = 1; }
      return;
    }
    if (e.kind === 'bubble') { const yy = y - k * 14, r = 1.5 + k * 1.5; ctx.fillStyle = `rgba(150,210,80,${0.25 * (1 - k)})`; ctx.beginPath(); ctx.arc(x, yy, r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = `rgba(190,240,110,${1 - k})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.arc(x, yy, r, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1 - k; dot(x - r * 0.5, yy - r * 0.6, FP, FP, '#f4ffd8'); ctx.globalAlpha = 1; return; } // 毒泡泡往上冒
    if (e.kind === 'spore') { ctx.globalAlpha = 1 - k; for (let i = 0; i < 18; i++) { const a = i * 0.349 + 0.2, r = 6 + k * 44, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.7 - k * 6; disc(px + 1.5, py + 1.5, 1.5, i % 2 ? '#8ab040' : '#8a58b8'); disc(px + 1.5 - FP, py + 1.5 - FP, 1, i % 2 ? '#c8f06e' : '#b47ade'); dot(px + 1, py + 1, FP, FP, i % 2 ? '#f4ffd0' : '#ecd8ff'); } ctx.globalAlpha = 1; return; } // 毒孢子往外噴
    if (e.kind === 'mudsplat') { const C = [['#3e342a', '#6a5a48', '#9a8a70'], ['#241e18', '#3e342a', '#5a4c3c'], ['#6a5a48', '#9a8a70', '#c4b494']]; for (let i = 0; i < 12; i++) { const a = i * 0.52 + 0.2, r = 3 + k * (14 + (i % 3) * 5); chip(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6 - 8 * k + k * k * 20, i % 4 ? 3 : 2, i % 4 ? 2.5 : 2, C[i % 3]); } return; } // 泥巴噴開
    if (e.kind === 'purify') { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(120,200,255,${0.6 * (1 - k)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y, 4 + k * 12, 2 + k * 5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = `rgba(235,250,255,${0.9 * (1 - k)})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(x, y - FP, 4 + k * 12, 2 + k * 5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1 - k; for (let i = 0; i < 4; i++) twinkle(x - 8 + i * 5 + 1, y - 3 - k * 12 - (i % 2) * 4 + 1, 1, '#ffffff', 'rgba(180,235,255,0.9)'); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; return; } // 淨化：一圈淡藍色的水光、白色的光點往上飄
    if (e.kind === 'zap') { ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const a = i * 1.05 + e.x, r = 4 + k * 14, P = [[x, y], [x + Math.cos(a) * r * 0.5 + Math.sin(a * 3) * 3, y + Math.sin(a) * r * 0.5], [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7]];
      for (const [w, c] of [[1.5, `rgba(${i & 1 ? '255,226,120' : '110,180,255'},${0.7 * (1 - k)})`], [FP, `rgba(255,255,255,${1 - k})`]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); P.forEach(([u, v], j) => j ? ctx.lineTo(u, v) : ctx.moveTo(u, v)); ctx.stroke(); }
      dot(P[2][0], P[2][1], FP, FP, '#ffffff'); } ctx.globalCompositeOperation = 'source-over'; } // 電花：往外劈啪散開
    if (e.kind === 'steam') { const L = []; for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 3 + k * 10, s = 5 + k * 4; L.push([x + Math.cos(a) * r, y - k * 22 - (i % 3) * 4, s / 2]); } ctx.globalAlpha = 0.8 * (1 - k); cluster(L, '#c4c4d0', '#f0f0f4', null); ctx.globalAlpha = 1; return; }
    if (e.kind === 'mirror') { // 照妖鏡：一圈金白色的光往外擴散
      const r = 8 + e.t / 0.45 * 90; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,214,120,${0.7 * (1 - k)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,235,${1 - k})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(200,160,255,${0.6 * (1 - k)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, r * 0.8, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1 - k; for (let i = 0; i < 8; i++) { const a = i * 0.785 + k * 2; twinkle(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.62, 2, '#ffffff', 'rgba(255,240,190,0.9)'); } ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over'; return;
    }
    if (e.kind === 'flare') { // 長明燈的強光：一大圈暖白色的光往外擴散
      const r = 10 + k * 140; ctx.globalCompositeOperation = 'lighter';
      if (k < 0.6) { const g = ctx.createRadialGradient(x, y, 0, x, y, 60); g.addColorStop(0, `rgba(255,250,220,${0.7 * (1 - k / 0.6)})`); g.addColorStop(1, 'rgba(255,220,140,0)'); ctx.fillStyle = g; ctx.fillRect(x - 60, y - 60, 120, 120); }
      ctx.strokeStyle = `rgba(255,220,150,${0.7 * (1 - k)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,240,${1 - k})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; return;
    }
    if (e.kind === 'burn') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k; for (let i = 0; i < 9; i++) { const u = (k + i / 9) % 1, fx = x - 12 + i * 3 + Math.sin(i * 2 + k * 9) * 2, fy = y - u * 26, s = 1 - u * 0.5; // 一小簇火舌：外層紅橘、裡面黃、尖端白
        dot(fx, fy, 3 * s + FP, 4 * s, u < 0.4 ? '#ffb040' : '#e0501c'); dot(fx + FP, fy + 1, 2 * s, 2.5 * s, u < 0.4 ? '#ffe68c' : '#ff8a30'); dot(fx + 1, fy - FP, FP, FP * 2, '#fff4c0'); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; return; } // 殭屍被火燒掉
    if (e.kind === 'sand') { const C = [['#c8a060', '#f0d8a0', '#fff4d8'], ['#9a7440', '#c8a060', '#e8c888'], ['#e0c08a', '#fff0c8', '#ffffff']]; ctx.globalAlpha = 1 - k; for (let i = 0; i < 11; i++) { const a = i * 0.57, r = 4 + k * (16 + (i % 3) * 5); chip(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6 - k * 10, i % 2 ? 2.5 : 3, 2, C[i % 3]); if (i % 3 === 0) dot(x + Math.cos(a + 0.3) * r * 0.8, y + Math.sin(a + 0.3) * r * 0.5 - k * 12, FP, FP, '#fff0c8'); } ctx.globalAlpha = 1; return; } // 沙子揚起來（沙堆被吹開、沙蟲鑽出來）
    if (e.kind === 'shimmer') { ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) { const r = 4 + k * (14 + i * 6); ctx.strokeStyle = `rgba(255,${170 + i * 30},${150 + i * 30},${0.75 * (1 - k)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y - i * 5, r, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = `rgba(255,255,240,${0.6 * (1 - k)})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(x, y - i * 5 - FP, r, r * 0.5, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
      ctx.globalAlpha = 1 - k; for (let i = 0; i < 3; i++) twinkle(x + Math.sin(i * 2.4 + k * 4) * (6 + k * 12), y - 6 - i * 6 - k * 8, 1.5, '#ffffff', 'rgba(255,220,200,0.9)'); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; return; } // 蜃影的假分身消失
    if (e.kind === 'frost') { ctx.globalAlpha = 1 - k; for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 2 + k * 9, px = x + Math.cos(a) * r + 1, py = y + Math.sin(a) * r * 0.6 + 1; twinkle(px, py, 1.5, '#ffffff', 'rgba(190,235,255,0.95)'); dot(px - 1, py - 1, FP, FP, 'rgba(220,245,255,0.9)'); dot(px + 1, py + 1, FP, FP, 'rgba(220,245,255,0.9)'); } ctx.globalAlpha = 1; return; } // 水面結冰時冒出的冰花
    if (e.kind === 'icebreak') { const C = [['#b8e4f8', '#e8f8ff', '#ffffff'], ['#5ab0e0', '#9ad8f4', '#d8f2ff'], ['#2a78b0', '#5ab0e0', '#9ad8f4']]; for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, r = 3 + k * (12 + (i % 3) * 4), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.6 - 6 * k + k * k * 18; chip(px, py, 3, 2, C[i % 3]); if (i % 3 === 0 && k < 0.5) twinkle(px + 1, py - 1, 1, '#ffffff', 'rgba(230,250,255,0.9)'); } return; } // 冰塊、冰甲碎掉
    if (e.kind === 'puff') { const L = []; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5, r = 4 + k * 14, s = Math.max(1, 7 - k * 6); L.push([x + Math.cos(a) * r, y + Math.sin(a) * r - k * 9, s / 2 + FP]); } ctx.globalAlpha = 1 - k; cluster(L, '#c8cce4', '#ffffff', null); ctx.globalAlpha = 1; }
    else if (e.kind === 'shard') { // 罐子碎片：藍白色的碎片往外噴，再往下掉
      const C = [['#2a4c90', '#3a72c8', '#7aa4e0'], ['#b8c4dc', '#e8eef8', '#ffffff'], ['#1a2e60', '#2a4c90', '#4a74c0'], ['#4a74c0', '#7aa4e0', '#c0d8f8']];
      ctx.globalAlpha = 1 - k * 0.6; for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, r = 3 + k * (12 + (i % 3) * 4); chip(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7 + k * k * 16, i % 2 ? 3 : 2, i % 3 ? 2 : 2.5, C[i % 4]); }
      ctx.globalAlpha = 1;
    }
    else if (e.kind === 'boom') { // 爆炸：白黃色的火球很快縮小，外面一圈橘色火環往外擴散，再冒出灰煙
      const r = 8 + k * 34;
      ctx.globalCompositeOperation = 'lighter';
      if (k < 0.5) { const g = ctx.createRadialGradient(x, y, 0, x, y, 30 * (1 - k)); g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(0.5, 'rgba(255,200,80,0.9)'); g.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = g; ctx.fillRect(x - 32, y - 32, 64, 64); }
      ctx.strokeStyle = `rgba(255,120,30,${(1 - k) * 0.8})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y + 4, r, r * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,236,150,${1 - k})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(x, y + 4 - FP, r - FP, r * 0.6 - FP, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      const L = []; for (let i = 0; i < 7; i++) { const a = i * 0.9, rr = 6 + k * 22, s = 9 - k * 4; L.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.6 - k * 14, s / 2 - 0.5]); } // 灰煙：慢慢浮現再散掉，畫在火球後面
      ctx.globalAlpha = 0.7 * (1 - k) * Math.min(1, 0.35 + k * 2.5); cluster(L, '#66626e', '#8a8694', '#aeaab8'); ctx.globalAlpha = 1;
      if (k < 0.32) { const u = k / 0.32; disc(x, y, 11 * (1 - u) + 2, '#ff8a24'); disc(x - FP, y - 1, 8 * (1 - u) + 1.5, '#ffd060'); disc(x - 1, y - 2, 4.5 * (1 - u) + 1, '#fffbe0'); } // 火球本體：一層一層的像素圓
      for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3, rr = 6 + k * 30 + (i % 3) * 3, hx = x + Math.cos(a) * rr, hy = y + Math.sin(a) * rr * 0.6 - k * k * 6; streak(hx, hy, a + Math.PI, 3 * (1 - k) + FP, '#ffd060', '#ff7a20'); dot(hx - FP, hy - FP, FP * 2, FP * 2, '#fff4c0'); } // 往外噴的火星
    }
    else if (e.kind === 'splash') { // 水花：白色水滴往上噴再落下，加一圈往外擴散的漣漪
      ctx.strokeStyle = `rgba(160,215,245,${0.8 * (1 - k)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y + 4, 8 + k * 20, 3 + k * 7, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(240,252,255,${1 - k})`; ctx.lineWidth = FP; ctx.beginPath(); ctx.ellipse(x, y + 4 - FP, 8 + k * 20, 3 + k * 7, 0, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1 - k * 0.7; for (let i = 0; i < 10; i++) { const a = -Math.PI * (0.1 + 0.8 * i / 9), r = 4 + k * 18, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 1.3 + k * k * 26; dot(px, py, 2.5, 3, '#a8dcf4'); dot(px, py, 2, 2.5, '#eaf8ff'); dot(px + FP, py + FP, FP, FP, '#ffffff'); } ctx.globalAlpha = 1; // 水滴：亮點、藍色的下緣
    }
    else if (e.kind === 'rubble') { const C = [['#7a6c54', '#a89a80', '#d4c8ac'], ['#463c30', '#6a5e4c', '#8e8068'], ['#9c9078', '#c8bca0', '#ece2c8'], ['#3a2614', '#5a3c22', '#7c5634']]; for (let i = 0; i < 10; i++) { const a = i * 0.63 + 0.2, r = 3 + k * (14 + (i % 3) * 5); chip(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6 - 10 * k + k * k * 22, i % 2 ? 3 : 2, i % 4 ? 2 : 2.5, C[i % 4]); } }
    else if (e.kind === 'spark') { // 火花：八道細光芒往外射，剛打中時中間一顆十字亮光
      if (k < 0.3) { const u = 1 - k / 0.3; twinkle(x, y, 5 * u + 1, '#ffffff', 'rgba(255,236,150,0.95)'); dot(x - 1.5 * u - FP, y - FP, 3 * u + FP * 3, FP * 3, '#fff8d0'); dot(x - FP, y - 1.5 * u - FP, FP * 3, 3 * u + FP * 3, '#fff8d0'); dot(x - FP, y - FP, FP * 3, FP * 3, '#ffffff'); }
      for (let i = 0; i < 8; i++) { const a = i * 0.785, r = 3 + k * 15, hx = x + Math.cos(a) * r, hy = y + Math.sin(a) * r; // 每道光芒：亮亮的頭（一格大）、往回拖一條細尾巴
        streak(hx, hy, a + Math.PI, 3.5 - k * 2, '#ffe890', '#ffc040'); dot(hx - 1, hy - 1, 2, 2, '#ffe070'); dot(hx - 1, hy - 1, 2 - FP, 2 - FP, '#fff6c0'); dot(hx - FP, hy - FP, FP * 2, FP * 2, '#ffffff'); }
    }
    else { const C = [['#2f6a34', '#4c9a48', '#7cc060'], ['#4c9a48', '#7cc060', '#b8e890'], ['#1e4a24', '#2f6a34', '#4c9a48']]; for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 3 + k * 18, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r + k * k * 12; chip(px, py, 3, 2, C[i % 3]); dot(px + FP, py + 1, 2, FP, C[i % 3][0]); } } // 草葉碎片：有一條葉脈
  }
  function line(x0, y0, x1, y1, col) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); ctx.fillStyle = col;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let i = 0; i < 600; i++) { ctx.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  // 穿著隱身衣：半透明（快失效時一閃一閃）
  function drawPlayer(st, x, y, camX, camY) {
    const c = st.p.cloak || 0, s = Math.round(Math.min(1, st.p.sinkT || 0) * 20); // 陷進流沙：整個人往下沉，沉到沙面下的部分不畫
    if (s) { ctx.save(); ctx.beginPath(); ctx.rect(x - 60, y - 90, 120, 92); ctx.clip(); }
    const hk = st.p.hole ? Math.min(1, st.p.hole.t / 0.45) : 0; // 掉進洞裡：以腳底為中心越縮越小、往下沉
    if (hk) { ctx.save(); ctx.translate(x, y + hk * 6 * K); ctx.scale(1 - hk * 0.85, 1 - hk * 0.85); ctx.translate(-x, -y); }
    if (c > 0) ctx.globalAlpha = c < 1 && Math.floor(c * 10) % 2 ? 0.7 : 0.32; drawPlayer0(st, x, y + s, camX, camY); ctx.globalAlpha = 1;
    if (hk) ctx.restore();
    if (s) { ctx.restore(); ctx.fillStyle = '#9a7448'; ctx.beginPath(); ctx.ellipse(x, y + 2, 13, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#c8a060'; for (let i = 0; i < 5; i++) { const a = st.t * 6 + i * 1.26; ctx.fillRect(Math.round(x + Math.cos(a) * 12), Math.round(y + 1 + Math.sin(a) * 3), 2, 2); } }
    if (st.p.dash) { const w = G.spr.itemWheel; for (const s of [-1, 1]) { ctx.save(); ctx.translate(x + s * 6, y - 2); ctx.rotate(st.t * 24 * s); ctx.drawImage(w, -8, -8); ctx.restore(); } } // 風火輪：衝刺時腳下兩個轉動的火輪
  }
  // 揮武器：武器和刀光從身體內側往外側掃。ARC＝[起點角度, 終點角度]（下、上、左、右）
  const cl01 = v => Math.max(0, Math.min(1, v)), swing = p => cl01((0.26 - p.atk) / 0.15), ARC = [[-0.1, 3.2], [3.05, 6.35], [4.5, 2.0], [-1.36, 1.14]];
  const arcOf = p => { const q = swing(p), [a, b] = ARC[p.dir]; return [a, a + (b - a) * (1 - (1 - q) * (1 - q)), b]; };
  function stick(h, an, gx, gy, L) { // 棍子從手中間穿過去；劍是劍柄握在手裡
    const g = ctx, r = (x, y, w, z, c) => { g.fillStyle = c; g.fillRect(x, y, w, z); }; g.save(); g.translate(gx, gy); g.rotate(an); g.scale(0.5, 0.5);
    if (h) { r(-8, -3, L + 4, 6, '#26304a'); r(2, -2, L - 8, 2, '#c8e4ec'); r(2, 0, L - 9, 2, '#7a9ab8'); r(-2, -5, 4, 10, '#f0c050'); r(-8, -1, 6, 3, '#e07098'); }
    else { r(-18, -2.5, L + 18, 5, '#2a1418'); r(-16, -1.5, L + 14, 3, '#c03a2c'); r(-16, -1.5, L + 14, 1, '#f0805a'); r(L - 12, -2.5, 12, 4, '#ffd860'); r(-18, -2.5, 8, 4, '#ffd860'); }
    g.restore();
  }
  function slashArc(h, p, x, y) {
    const [a, end] = arcOf(p), s = Math.sign(ARC[p.dir][1] - a), fade = cl01(p.atk / 0.1), W = h ? ['120,220,255', '236,252,255'] : ['255,168,50', '255,246,200'], g = ctx; if (Math.abs(end - a) < 0.02) return;
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y - 11); g.scale(0.5, 0.4);
    for (const [r0, r1, col, al] of [[64, 34, W[0], 0.55], [62, 48, W[1], 0.9]]) { const st0 = end - s * Math.min(Math.abs(end - a), 2.3); g.beginPath(); for (let i = 0; i <= 22; i++) { const an = st0 + (end - st0) * i / 22; g.lineTo(Math.cos(an) * r0, Math.sin(an) * r0); } for (let i = 22; i >= 0; i--) { const q = i / 22, an = st0 + (end - st0) * q, r = r0 + (r1 - r0) * Math.pow(q, 1.5); g.lineTo(Math.cos(an) * r, Math.sin(an) * r); } g.fillStyle = `rgba(${col},${al * fade})`; g.fill(); }
    g.restore();
  }
  // 主角現在該用哪一個動作的第幾格
  let atkEnd = -9;
  function heroPose(st, p) {
    if (p.pose) return p.pose; // 文件用：直接指定哪個動作的第幾格
    if (st.hold || (st.fishing && st.fishing.phase === 'caught')) return p.hero ? ['idle', Math.floor(st.t * 8) % 32] : ['hold', Math.floor(st.t * 10) % 16]; // 舉起寶物、釣到的魚
    const a = heroPose0(st, p); return p.hero ? a : G.heroGait(st, a[0], a[1]);
  }
  function heroPose0(st, p) {
    const t = st.t, w = Math.floor(p.walk * 2), fi = st.fishing; if (p.atk > 0) atkEnd = t; if (atkEnd > t) atkEnd = -9;
    if (fi && fi.phase !== 'caught') return fi.phase === 'wait' || fi.phase === 'cast' ? ['fish', Math.floor(t * 8) % 16] : ['reel', Math.floor(t * 12) % 6];
    if (p.whirl > 0) return ['atk', 4]; if (p.pole) return ['atk', 3];
    if (p.atk > 0) return ['atk', p.atk > 0.28 ? 0 : p.atk > 0.24 ? 1 : p.atk > 0.11 ? 2 + Math.min(2, Math.floor(swing(p) * 3)) : p.atk > 0.03 ? 5 : 6];
    if (p.inv > 0.85) return ['hurt', p.inv > 0.98 ? 0 : 1];
    if (p.chg && p.chargeK > 0.02) return p.walk ? ['chgw', w % 12] : ['chg', Math.floor(t * 14) % 12];
    if (t - (p.pushAt || -9) < 0.1) return ['push', Math.floor(t * 9) % 8];
    if (p.walk) return ['walk', w % 8]; const rec = 0.14 - (t - atkEnd); if (rec > 0) return ['atk', rec > 0.07 ? 7 : 8]; // 收勢：只是畫面，一移動或再攻擊就直接接下一個動作
    return ['idle', Math.floor(t * 8) % 32];
  }
  function drawPlayer0(st, x, y, camX, camY, shade) {
    const p = st.p; if (!shade && p.inv > 0 && p.inv < 0.85 && Math.floor(p.inv * 14) % 2) return; // 剛被打到先看得到受傷的表情，之後才閃爍
    const D = DIRS[p.dir], [mn, mi] = heroPose(st, p), charging = p.chg && p.atk <= 0;
    let wA = null, show = st.hold || mn === 'hold' ? 0 : p.dir; // 舉起寶物時面向畫面。旋轉斬：月牙繞身一圈（逆時針），角色跟著轉向
    if (p.whirl > 0) { wA = p.whirlA - (1 - p.whirl / p.whirlMax) * Math.PI * 2; const q = ((Math.round(wA / (Math.PI / 2)) % 4) + 4) % 4; show = [3, 0, 2, 1][q]; }
    const F = G.heroMove(p.hero, show, mn, mi), [ax, ay] = F.at, P = G.paint, lit = shade || F.lit ? F.im : P.relight(F.im), im2 = p.dk && !shade ? P.dark(lit) : lit;
    if (p.atk > 0 || p.pole) { x += D[0] * F.go / 2; y += D[1] * F.go * 0.3; } // 打出去時整個人往前踏一小步
    if (shade) { ctx.drawImage(im2, x - ax, y - ay); return; }
    const hand = F.hand ? [x + F.hand[0] / 2, y + F.hand[1] / 2] : [x + D[0] * 4, y - 11], hx = hand[0], hy = hand[1], len = p.hero === 0 ? 22 : 18;
    const grip = () => { const u = Math.round((hx - x + ax) * 2) / 2 - 2, v = Math.round((hy - y + ay) * 2) / 2 - 2; ctx.drawImage(im2, u, v, 4, 4, x - ax + u, y - ay + v, 4, 4); }; // 手再蓋一次，看起來是握著
    const weapon = () => {
      if (p.pole) { // 伸縮棍：紅色棍身、兩端金箍，伸得很長
        const L = Math.round((8 + p.pole.len) * K);
        for (let i = 0; i < L; i++) {
          const px = hx + D[0] * i, py = hy + D[1] * i;
          ctx.fillStyle = i < 4 || i > L - 5 ? '#ffd23a' : (i & 3) === 0 ? '#e85a3a' : '#c8302a';
          ctx.fillRect(px - (D[1] ? 1 : 0), py - (D[0] ? 1 : 0), D[0] ? 1 : 3, D[1] ? 1 : 3); ctx.fillStyle = 'rgba(20,10,30,0.5)'; ctx.fillRect(px + (D[1] ? 2 : 0), py + (D[0] ? 2 : 0), 1, 1);
        }
        ctx.fillStyle = '#fff6c0'; ctx.fillRect(hx + D[0] * L - 2, hy + D[1] * L - 2, 4, 4); return grip();
      }
      if (wA !== null) { stick(p.hero, Math.atan2(Math.sin(wA) * 0.8, Math.cos(wA)), hx, hy, 44); return grip(); } // 旋轉斬：武器跟著月牙轉一圈
      if (p.atk > 0) { const an = arcOf(p)[1]; stick(p.hero, Math.atan2(Math.sin(an) * 0.8, Math.cos(an)), hx, hy, 48); return grip(); }
      if (charging && p.hero === 0 && F.hand) { stick(0, Math.atan2(D[1], D[0]), hx, hy, len * 2); grip(); } // 集氣：悟空把棍子往面向的方向伸出去
    };
    const glow = () => {
      if (!charging || p.chargeK <= 0.15) return;
      const g = GLOW[p.hero][p.chargeK >= 1 ? 1 : 0][Math.floor(st.t * 20) % 2];
      if (p.hero === 0) ctx.drawImage(g, hx + D[0] * (len + 1) - 7, hy + D[1] * (len + 1) - 7);
      else ctx.drawImage(g, hx + D[0] * 7 - 7, hy + D[1] * 7 - 7); // 小龍女的光點拿在手前方
    };
    const back = (wA !== null ? show : p.dir) === 1 || F.under; if (back) { weapon(); glow(); }
    ctx.drawImage(im2, x - ax, y - ay);
    if (!back) { weapon(); glow(); }
    if (wA !== null) {
      const C = CRESCENT[p.hero], idx = ((Math.round(wA / (Math.PI * 2) * 16) % 16) + 16) % 16, prev = (idx + 1) % 16;
      ctx.globalAlpha = 0.35; ctx.drawImage(C[prev], x - 32, y - 14 - 32); ctx.globalAlpha = 1;
      ctx.drawImage(C[idx], x - 32, y - 14 - 32);
    }
    if (p.atk > 0) slashArc(p.hero, p, x, y); // 弧形刀光
    if (p.spin > 0) { const d = Math.floor(p.spin * 25) % 4, o = [0, 3, 1, 2]; for (let i = 0; i < 2; i++) { const dd = o[(d + i * 2) % 4], E = DIRS[dd]; ctx.drawImage(SLASH[dd], x + E[0] * 25 - 20, y - 11 + E[1] * 25 - 20); } }
    if (st.hold && G.spr[st.hold]) { // 打開寶箱：把拿到的東西高高舉過頭頂，後面一圈光
      const im = G.spr[st.hold], hx = x - (G.iw(im) >> 1), hy = y - 40 - G.ih(im), r = 13 + Math.sin(st.t * 6) * 1.5;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, hy + G.ih(im) / 2, 0, x, hy + G.ih(im) / 2, r); g.addColorStop(0, 'rgba(255,230,140,0.55)'); g.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, hy + G.ih(im) / 2 - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(im, hx, hy);
    }
    const fi = st.fishing;
    if (fi && fi.phase === 'caught') { const fim = G.fishImg(fi.fish); ctx.drawImage(fim, x - G.iw(fim) / 2, y - 38 - G.ih(fim) + Math.round(Math.sin(st.t * 4))); }
    else if (fi) {
      const pull = mn === 'reel' ? Math.sin(st.t * 14) * 1.5 + 4 : 0, tx = Math.round(hx + D[0] * (13 - pull) + (D[1] > 0 ? pull - 10 : D[1] ? 3 : 0)), ty = Math.round(hy - (D[1] > 0 ? 6 : 17) + pull); // 釣竿從手上伸出去，上鉤後被拉彎；面向下時往旁邊伸，線才不會從臉上劃過去
      line(Math.round(hx), Math.round(hy), tx, ty, '#c9a24a'); line(Math.round(hx), Math.round(hy) + 1, tx, ty, '#7a5424');
      const fx = Math.round(fi.vx * K) - camX, fy = Math.round((fi.vy - fi.vh) * K) - camY;
      line(tx, ty, fx, fy, 'rgba(240,240,240,0.8)');
      if (fi.phase !== 'cast') { ctx.fillStyle = 'rgba(210,235,255,0.75)'; const r = 4 + Math.floor((st.t * (fi.phase === 'wait' ? 3 : 8)) % 3) * 2, wy = Math.round(fi.vy * K) - camY + 2; ctx.fillRect(fx - r, wy, r * 2 + 1, 1); ctx.fillRect(fx - r + 2, wy + 1, r * 2 - 3, 1); }
      if (fi.vh > -3) { ctx.fillStyle = '#e8402f'; ctx.fillRect(fx - 2, fy - 3, 4, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(fx - 2, fy, 4, 2); ctx.fillStyle = '#1a1020'; ctx.fillRect(fx - 1, fy - 5, 1, 2); }
    }
  }

  // 鎮雲珠：分成 9 瓣，拿回幾片就亮幾瓣（沒拿回的是暗的）；9 片都回來了，整顆發出金光、身邊繞著小光點
  function drawPearl(c, x, y, r, n, t) {
    const full = n >= 9, pulse = 0.5 + 0.5 * Math.sin(t * 3);
    c.save(); c.globalCompositeOperation = 'lighter';
    const gr = r * (full ? 3.4 : 1.5 + n * 0.13), g = c.createRadialGradient(x, y, 0, x, y, gr);
    g.addColorStop(0, `rgba(255,232,150,${(full ? 0.6 : 0.06 + n * 0.04) * (0.75 + pulse * 0.25)})`); g.addColorStop(1, 'rgba(255,190,110,0)');
    c.fillStyle = g; c.fillRect(x - gr, y - gr, gr * 2, gr * 2); c.restore();
    for (let i = 0; i < 9; i++) {
      const a0 = -Math.PI / 2 + i * Math.PI * 2 / 9, a1 = a0 + Math.PI * 2 / 9;
      c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, a0, a1); c.closePath();
      if (i < n) { const g2 = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r); g2.addColorStop(0, '#ffffff'); g2.addColorStop(0.45, '#fff0b8'); g2.addColorStop(1, '#e8a040'); c.fillStyle = g2; }
      else c.fillStyle = 'rgba(38,34,58,0.6)';
      c.fill(); if (!full) { c.strokeStyle = i < n ? 'rgba(255,250,225,0.85)' : 'rgba(140,130,175,0.55)'; c.lineWidth = 0.6; c.stroke(); }
    }
    c.strokeStyle = full ? 'rgba(255,250,225,0.95)' : 'rgba(80,72,104,0.9)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
    if (full) { c.fillStyle = 'rgba(255,250,215,0.9)'; for (let i = 0; i < 4; i++) { const a = t * 1.2 + i * Math.PI / 2, d = r * 1.9 + Math.sin(t * 4 + i) * 1.5; c.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.8), 1, 1); } }
  }
  // 圖鑑用：把一隻妖怪畫在小畫布上，裁掉透明的邊
  function icon(st, e) {
    const N = 140 * R, c = G.mk(N, N), old = ctx; ctx = c.getContext('2d'); ctx.setTransform(R, 0, 0, R, 0, 0); ctx.imageSmoothingEnabled = false; // 跟畫面一樣用 R 倍密度畫，精緻像素圖不會被縮小
    try { drawEnt(st, e, 70, 116); } catch (err) { /* 畫不出來就留白 */ }
    ctx = old;
    const d = c.getContext('2d').getImageData(0, 0, N, N).data; let x0 = N, y0 = N, x1 = -1, y1 = -1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (d[(y * N + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const o = G.hd(G.mk(x1 - x0 + 1, y1 - y0 + 1), R); o.getContext('2d').drawImage(c, -x0, -y0); return o;
  }
  // 文件用（tools/char.js）：把角色單獨畫在透明的圖上，w×h 美術單位、腳底在 (px, py)；不裁邊，連續動作的每一格才對得齊
  function figure(w, h, fn) {
    const c = G.hd(G.mk(w * R, h * R), R), old = ctx; ctx = c.getContext('2d'); ctx.setTransform(R, 0, 0, R, 0, 0); ctx.imageSmoothingEnabled = false;
    try { fn(); } finally { ctx = old; } return c;
  }
  const figEnt = (st, e, w, h, px, py) => figure(w, h, () => drawEnt(st, e, px, py)), figHero = (st, w, h, px, py) => figure(w, h, () => drawPlayer0(st, px, py, 0, 0));
  G.world = { draw, buf, drawPearl, icon, figEnt, figHero };
})();
