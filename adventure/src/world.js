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

  // ───────────── 色盤 ─────────────
  const PAL = {
    grass: ramp('#4e8a3a', 6, 0.36), grassTop: ramp('#5a9a42', 6, 0.36),
    sand: ramp('#c8a26a', 5, 0.28), plaza: ramp('#a49a88', 5, 0.34), soil: ramp('#6e4c30', 4, 0.24),
    wood: ramp('#a8743e', 5, 0.3), stone: ramp('#5e5a6c', 5, 0.28), stoneF: ramp('#5e5a6c', 5, 0.2), floorW: ramp('#a8743e', 5, 0.2), bank: ramp('#6a4a30', 4, 0.28),
    water: ramp('#2e6aa8', 6, 0.44), cliff: ramp('#94603a', 5, 0.34), wallW: ramp('#5a3820', 5, 0.3), wallS: ramp('#46445a', 5, 0.3), plankW: ramp('#9a6638', 5, 0.34), brickS: ramp('#6a6680', 5, 0.34),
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
  let SNOWY = false, SNOWMAP = false; // SNOWMAP：目前畫的是雪地地圖（石頭要蓋雪）
  let NOW = 0; // 目前的時間（燭火、陰氣這些會動的地圖物件用）
  const PINE = ramp('#2e6a52', 5, 0.36), SNOWC = ramp('#e8f0fa', 4, 0.18), ICEC = ramp('#8ad0f0', 6, 0.42);

  // ───────────── 地面材質 ─────────────
  // 1 草地 2 沙地 3 廣場石板 4 花圃泥土 5 木地板 6 石地板 7 水 8 熔岩 9 雲海的缺口（地面留空，看得到底下的天空）
  const MAT = c => c === 'i' ? 1 : ';:'.includes(c) ? 9 : '_XvyOd'.includes(c) ? 2 : c === 'P' ? 3 : c === 'Y' ? 4 : '~=rpt&'.includes(c) ? 7 : c === 'l' ? 8 : 'FcW^'.includes(c) ? 5 : 'kuwShnNqz<>{}%'.includes(c) ? 6 : 1;
  const NATURAL = m => m === 1 || m === 2 || m === 9; // 雲的邊緣也彎彎曲曲的

  function buildGround(grid, mw, mh, indoor) {
    const w = mw * AT, h = mh * AT, mat = new Uint8Array(w * h);
    const tileMat = (tx, ty) => { const c = grid[clamp(ty, 0, mh - 1)][clamp(tx, 0, mw - 1)], m = MAT(c); return indoor && (m === 1 || c === 'v') ? 6 : m; }; // 室內：物件底下一律是石地板
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      let m = tileMat(px / AT | 0, py / AT | 0);
      if (NATURAL(m)) { // 草地和沙地的交界做成彎彎曲曲的自然邊緣
        const wx = (vnoise(px / 11, py / 11, 11) - 0.5) * 12, wy = (vnoise(px / 11, py / 11, 12) - 0.5) * 12;
        const m2 = tileMat(Math.floor((px + wx) / AT), Math.floor((py + wy) / AT)); if (NATURAL(m2)) m = m2;
      }
      mat[py * w + px] = m;
    }
    // 水池的外角修圓（只影響畫面，碰撞仍以格子為準）
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
      if (tileMat(tx, ty) !== 7) continue;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const nx = tileMat(tx + sx, ty), ny = tileMat(tx, ty + sy);
        if (nx === 7 || ny === 7 || tx + sx < 0 || ty + sy < 0 || tx + sx >= mw || ty + sy >= mh) continue;
        const R = 10, ccx = tx * AT + (sx < 0 ? R : AT - R), ccy = ty * AT + (sy < 0 ? R : AT - R);
        for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
          const px = sx < 0 ? tx * AT + i : tx * AT + AT - 1 - i, py = sy < 0 ? ty * AT + j : ty * AT + AT - 1 - j;
          if ((px + 0.5 - ccx) ** 2 + (py + 0.5 - ccy) ** 2 > R * R) mat[py * w + px] = sy < 0 ? ny : nx;
        }
      }
    }
    // 每個水面點到岸邊的距離：up＝往上到陸地（上岸有土堤），side＝往左、右、下到陸地
    const wUp = new Uint8Array(w * h), wSide = new Uint8Array(w * h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const q = py * w + px; if (mat[q] !== 7) continue;
      for (let k = 1; k <= 12; k++) { const y = py - k; if (y >= 0 && mat[y * w + px] !== 7) { wUp[q] = k; break; } }
      let s = 0; for (let k = 1; k <= 6 && !s; k++) {
        if (px - k >= 0 && mat[q - k] !== 7) s = k; else if (px + k < w && mat[q + k] !== 7) s = k; else if (py + k < h && mat[q + k * w] !== 7) s = k;
        else if (px - k >= 0 && py + k < h && mat[q + k * w - k] !== 7 && k <= 4) s = k + 1; else if (px + k < w && py + k < h && mat[q + k * w + k] !== 7 && k <= 4) s = k + 1;
      }
      wSide[q] = s;
    }
    const M = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : mat[y * w + x];
    const a = new Art(w, h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const m = mat[py * w + px];
      const n1 = vnoise(px / 60, py / 60, 1), n2 = vnoise(px / 17, py / 17, 2), n3 = hash2(px, py, 3);
      if (m === 1) {
        let v = 0.5 + (n1 - 0.5) * 0.55 + (n2 - 0.5) * 0.26 + (n3 - 0.5) * 0.05;
        const below = M(px, py + 1), above = M(px, py - 1), side = M(px - 1, py) !== 1 || M(px + 1, py) !== 1;
        if (below !== 1 && below) { a.px(px, py, PAL.grass[0]); continue; }         // 草地邊緣的深色描邊
        if (M(px, py + 2) !== 1 && M(px, py + 2)) v -= 0.22;
        if (side && M(px - 1, py) !== 0 && M(px + 1, py) !== 0) { a.px(px, py, PAL.grass[0]); continue; }
        if (above !== 1 && above) v += 0.25;                                           // 上緣受光
        a.px(px, py, pick(PAL.grass, v, px, py));
      } else if (m === 2) {
        let v = 0.52 + (n1 - 0.5) * 0.36 + (n2 - 0.5) * 0.2 + (n3 - 0.5) * 0.1;
        for (let k = 1; k <= 3; k++) if (M(px, py - k) === 1) { v -= 0.34 - k * 0.07; break; } // 草地邊緣投下的影子
        a.px(px, py, pick(PAL.sand, v, px, py));
      } else if (m === 3) {
        // 廣場石板：大小交錯的石板，每塊色調略有不同；左上受光、右下陰影；縫裡偶爾長青苔
        const row = py / 12 | 0, off = (row & 1) * 10 + (hash2(row, 0, 9) * 4 | 0), col = (px + off) / 20 | 0, jx = (px + off) % 20, jy = py % 12, sv = hash2(col, row, 9), tint = hash2(col, row, 19);
        if (jx === 0 || jy === 0) {
          if (vnoise(px / 9, py / 9, 23) > 0.68 && hash2(px, py, 24) < 0.7) a.px(px, py, pick(PAL.grass, 0.35 + hash2(px, py, 25) * 0.3, px, py));
          else a.px(px, py, PAL.plaza[0]);
          continue;
        }
        let v = 0.5 + (sv - 0.5) * 0.36 + (n1 - 0.5) * 0.18 + (n3 - 0.5) * 0.08;
        if (jy === 1 || jx === 1) v += 0.22; else if (jy === 11 || jx === 19) v -= 0.2;
        if (hash2(col, row, 26) < 0.05 && Math.abs(jx - 4 - jy * 0.9) < 0.6 && jy > 2 && jy < 10) v -= 0.4; // 裂痕
        let c = pick(PAL.plaza, v, px, py);
        if (tint > 0.7) c = [c[0] + 8, c[1] + 4, c[2] - 4]; else if (tint < 0.25) c = [c[0] - 5, c[1] - 1, c[2] + 6];
        a.px(px, py, c);
      } else if (m === 4) {
        let edge = 9; for (let k = 1; k <= 3 && edge === 9; k++) if (M(px - k, py) !== 4 || M(px + k, py) !== 4 || M(px, py - k) !== 4 || M(px, py + k) !== 4) edge = k;
        if (edge === 1) a.px(px, py, PAL.plaza[1]);
        else if (edge <= 3) a.px(px, py, pick(PAL.plaza, edge === 2 ? 0.85 : 0.6, px, py)); // 花圃的石頭邊框
        else a.px(px, py, pick(PAL.soil, 0.45 + (n3 - 0.5) * 0.5 + (n2 - 0.5) * 0.3, px, py));
      } else if (m === 5) {
        // 木地板：每片木板一個色階（不混雜點），上緣亮、下緣暗，偶爾有木節
        const row = py / 8 | 0, jy = py % 8, len = 40 + (hash2(row, 0, 5) * 24 | 0), jx = (px + row * 17) % len, pid = (px + row * 17) / len | 0;
        if (jy === 0 || jx === 0) { a.px(px, py, PAL.wood[0]); continue; }
        let i = 2 + (hash2(row, pid, 6) < 0.18 ? -1 : hash2(row, pid, 6) > 0.9 ? 1 : 0);
        if (jy === 1) i++; else if (jy === 7) i--;
        if (jy === 4 && vnoise(px / 6, row * 3, 7) > 0.66) i--;   // 木紋
        if (hash2(pid, row, 62) < 0.25 && jx === (hash2(pid, row, 63) * (len - 8) | 0) + 4 && jy > 2 && jy < 6) i -= 2;  // 木節
        a.px(px, py, PAL.floorW[clamp(i, 0, 4)]);
      } else if (m === 6) {
        // 石地板：每塊石板一個色階，上緣與左緣亮、下緣暗，少量裂紋小點
        const row = py / 24 | 0, off = (row & 1) * 12, jx = (px + off) % 24, jy = py % 24, sid = (px + off) / 24 | 0, sv = hash2(sid, row, 8);
        if (jx === 0 || jy === 0) { a.px(px, py, PAL.stone[0]); continue; }
        let i = 2 + (sv < 0.15 ? -1 : sv > 0.9 ? 1 : 0);
        if (jy === 1 || jx === 1) i++; else if (jy === 23 || jx === 23) i--;
        if (hash2(px >> 1, py >> 1, 13) < 0.012) i--;
        if (hash2(sid, row, 64) < 0.08 && Math.abs(jx - 6 - (jy * 0.7 | 0)) < 1 && jy > 4 && jy < 18) i = 0; // 裂痕
        a.px(px, py, PAL.stoneF[clamp(i, 0, 4)]);
      } else if (m === 7) {
        // 水：上岸往下看得到一段土堤；其他岸邊是淺灘的亮色；水面本身留空（另外畫，會動）
        const q = py * w + px, up = wUp[q], sd = wSide[q];
        if (up >= 1 && up <= 4) {
          let v = 0.66 - up * 0.1 + (hash2(px >> 1, py, 4) - 0.5) * 0.12 + ((py + (vnoise(px / 8, 0, 4) * 3 | 0)) % 3 === 0 ? -0.1 : 0);
          a.px(px, py, up === 1 ? PAL.bank[3] : up === 4 ? PAL.bank[0] : pick(PAL.bank, v, px, py));
        } else if (sd === 1) a.px(px, py, [30, 54, 70]);
        else if (up >= 5 && up <= 10) a.px(px, py, [6, 18, 40], 120 - (up - 5) * 18);   // 土堤在水面的倒影
        else if (sd >= 2 && sd <= 4) a.px(px, py, [150, 220, 220], [0, 0, 90, 55, 28][sd]); // 淺灘
      } else if (m === 8) {
        // 熔岩：熔岩本身留空（另外畫，會動）；岸邊一圈冷掉的黑色硬殼，往內漸漸透出紅光
        let d = 9; for (let k = 1; k <= 4 && d === 9; k++) if (M(px - k, py) !== 8 || M(px + k, py) !== 8 || M(px, py - k) !== 8 || M(px, py + k) !== 8) d = k;
        const wob = vnoise(px / 5, py / 5, 71) > 0.55 ? 1 : 0;
        if (d + wob <= 1) a.px(px, py, [30, 18, 22]);
        else if (d + wob === 2) a.px(px, py, pick([[52, 24, 24], [74, 32, 26]], 0.3 + hash2(px, py, 72) * 0.6, px, py));
        else if (d + wob === 3) a.px(px, py, [110, 30, 16], 170);
        else if (d + wob === 4) a.px(px, py, [150, 40, 14], 70);
      }
    }
    // 草地上的小花、小草叢、石子（依格子撒點，位置固定）
    for (let cy = 0; cy < h; cy += 8) for (let cx = 0; cx < w; cx += 8) {
      const r = hash2(cx, cy, 31), x = cx + (hash2(cx, cy, 32) * 7 | 0), y = cy + (hash2(cx, cy, 33) * 7 | 0);
      const here = M(x, y); let ok = true; for (const [dx, dy] of [[-2, -3], [3, -3], [-2, 2], [3, 2]]) if (M(x + dx, y + dy) !== here) ok = false;
      if (!ok) continue;
      if (here === 1 && r < 0.2) { // 小草叢：兩三片葉子，亮尖暗底
        const c0 = PAL.grass[0], c1 = PAL.grass[2], c2 = PAL.grass[4];
        a.px(x, y, c0); a.px(x + 2, y, c0); a.px(x, y - 1, c1); a.px(x + 2, y - 1, c1); a.px(x - 1, y - 2, c2); a.px(x + 3, y - 2, c2); a.px(x + 1, y - 1, c1); a.px(x + 1, y - 2, c2);
      } else if (here === 1 && r < 0.235 && !SNOWY) {
        const fc = rgb(['#f4f0e0', '#ffd84a', '#ff9ab8', '#c8a8ff'][hash2(cx, cy, 34) * 4 | 0]);
        a.px(x, y, fc); a.px(x - 1, y, fc); a.px(x + 1, y, fc); a.px(x, y - 1, fc); a.px(x, y + 1, fc); a.px(x, y, rgb('#ffe066')); a.px(x, y + 2, PAL.grass[0]);
      } else if (here === 2 && r < 0.08) { a.px(x, y, PAL.sand[0]); a.px(x + 1, y, PAL.sand[1]); a.px(x, y - 1, PAL.sand[4]); }
    }
    return { art: a, mat, w, h, wUp, wSide };
  }

  // 崖壁（#）與室內牆（W 木牆、w 石牆）：直接畫進地面，上面一段是頂面、下面一段是正面
  // 室內牆：最下面兩格的牆會露出約一格半高的正面，看起來比較有高度；地圖外圍算作牆，所以最底下那排牆只看得到頂面
  function bakeRaised(a, grid, mw, mh) {
    const inb = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh;
    const is = (x, y, set) => inb(x, y) && set.includes(grid[y][x]);
    const solidW = (x, y) => !inb(x, y) || 'Ww'.includes(grid[y][x]);
    for (let ty = 0; ty < mh; ty++) for (let tx = 0; tx < mw; tx++) {
      const c = grid[ty][tx]; if (!'#Ww'.includes(c)) continue;
      const cliff = c === '#', set = cliff ? '#' : 'Ww', above = is(tx, ty - 1, set), left = is(tx - 1, ty, set), right = is(tx + 1, ty, set);
      let below, faceTop, faceStart, faceEnd;
      if (cliff) { below = is(tx, ty + 1, set); faceTop = below ? 99 : 8; }
      else {
        below = solidW(tx, ty + 1);
        if (!below) { faceTop = above ? 0 : 8; faceStart = above ? (ty - 1) * AT + 12 : ty * AT + 8; faceEnd = (ty + 1) * AT; }
        else if (inb(tx, ty + 2) && !solidW(tx, ty + 2)) { faceTop = 12; faceStart = ty * AT + 12; faceEnd = (ty + 2) * AT; }
        else faceTop = 99;
      }
      const top = cliff ? PAL.grassTop : c === 'W' ? PAL.wallW : PAL.wallS, face = cliff ? PAL.cliff : c === 'W' ? PAL.plankW : PAL.brickS;
      for (let j = 0; j < AT; j++) for (let i = 0; i < AT; i++) {
        const px = tx * AT + i, py = ty * AT + j, lip = cliff ? 1 + (hash2(px, ty, 21) * 3 | 0) : 0, ftop = cliff && faceTop < 99 ? faceTop + lip : faceTop;
        if (j < ftop) {
          let v = cliff ? 0.56 + (vnoise(px / 17, py / 17, 2) - 0.5) * 0.3 + (hash2(px, py, 3) - 0.5) * 0.06 : 0.42 + (vnoise(px / 6, py / 6, 3) - 0.5) * 0.16;
          if ((!above && j === 0) || (!left && i === 0) || (!right && i === AT - 1) || j === ftop - 1) { a.px(px, py, cliff ? PAL.grass[0] : top[0]); continue; }
          if ((!above && j === 1) || j === ftop - 2) v += 0.3;
          a.px(px, py, pick(top, v, px, py));
        } else if (cliff) {
          const d = j - ftop, depth = AT - ftop;
          let v = 0.62 - d / depth * 0.36 + (hash2(px, py, 5) - 0.5) * 0.08;
          if ((py + (vnoise(px / 9, ty, 6) * 3 | 0)) % 5 === 0) v -= 0.18; if (d === 0) v -= 0.3;
          if (!left && i < 2) v -= 0.2; if (!right && i > AT - 3) v -= 0.25;
          if (j === AT - 1 || (!left && i === 0) || (!right && i === AT - 1)) { a.px(px, py, face[0]); continue; }
          a.px(px, py, pick(face, v, px, py));
        } else {
          const d = py - faceStart, depth = faceEnd - faceStart, k = d / depth;
          let v = 0.66 - k * 0.3;
          if (d < 2) v -= 0.32;                        // 頂面邊緣下的陰影
          if (depth - d <= 3) v -= 0.2 + (3 - (depth - d)) * 0.06; // 牆腳
          if (c === 'W') {
            const plank = (px + 2) % 7, rail = d === Math.round(depth * 0.62);
            if (plank === 0) v -= 0.3; else if (plank === 1) v += 0.1;
            v += (hash2((px + 2) / 7 | 0, 0, 44) - 0.5) * 0.14 + (vnoise(px / 3, py / 9, 45) - 0.5) * 0.1;
            if (rail || d === Math.round(depth * 0.62) + 1) { a.px(px, py, rail ? PAL.beam[2] : PAL.beam[0]); continue; }
            if (d >= 2 && d < 5) { a.px(px, py, pick(PAL.beam, d === 2 ? 0.75 : 0.4, px, py)); continue; }
          } else {
            const row = d / 6 | 0, off = (row & 1) * 6, bx = (px + off) % 12, by = d % 6;
            if (by === 0 || bx === 0) { a.px(px, py, face[0]); continue; }
            v += (hash2((px + off) / 12 | 0, row, 46) - 0.5) * 0.22 + (by === 1 ? 0.14 : by === 5 ? -0.1 : 0) + (vnoise(px / 5, py / 5, 47) - 0.5) * 0.08;
            if (hash2((px + off) / 12 | 0, row, 48) < 0.06 && by > 1) { a.px(px, py, pick(PAL.grass, 0.3 + (bx & 1) * 0.2, px, py)); continue; } // 青苔
          }
          if (!left && i < 2) v -= 0.2; if (!right && i > AT - 3) v -= 0.25;
          a.px(px, py, pick(face, v, px, py));
        }
      }
      // 正面底下的地面投影
      if (!below && ty + 1 < mh) for (let j = 0; j < (cliff ? 4 : 6); j++) for (let i = 0; i < AT; i++) {
        const px = tx * AT + i, py = (ty + 1) * AT + j, q = (py * a.w + px) * 4, k = (cliff ? 0.6 : 0.5) + j * (cliff ? 0.1 : 0.08);
        a.d[q] *= k; a.d[q + 1] *= k; a.d[q + 2] = a.d[q + 2] * k + 8;
      }
    }
  }

  // ───────────── 會動的水 ─────────────
  const WATER = [0, 1, 2, 3].map(f => {
    // 水面：大片柔和的深淺起伏＋少量亮色波光，四格動畫循環
    const a = new Art(96, 96), T2 = Math.PI * 2, ph = f * Math.PI / 2;
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
      const s = Math.sin(T2 * (x / 96 + 2 * y / 96) + ph) * 0.5 + Math.sin(T2 * (2 * x / 96 - y / 96) - ph) * 0.35 + Math.sin(T2 * (3 * x / 96 + 3 * y / 96) + ph * 2) * 0.15;
      a.px(x, y, pick(PAL.water, 0.4 + s * 0.08, x, y));
    }
    for (let i = 0; i < 12; i++) { // 波光：一長一短的亮線，下方一點深色
      const len = 3 + (hash2(i, 0, 8) * 5 | 0), x0 = (hash2(i, 1, 8) * 96 | 0) + Math.round(Math.sin(ph + i) * 2), y0 = hash2(i, 2, 8) * 96 | 0, on = (f + i) % 4 !== 0;
      if (!on) continue;
      for (let k = 0; k < len; k++) { const x = (x0 + k + 96) % 96; a.px(x, y0, PAL.water[k === 0 || k === len - 1 ? 4 : 5]); a.px(x, (y0 + 1) % 96, PAL.water[2]); }
      if (len > 4) for (let k = 1; k < len - 2; k++) a.px((x0 + k + 2 + 96) % 96, (y0 + 3) % 96, PAL.water[4]);
    }
    return a.canvas();
  });

  // ───────────── 會動的熔岩 ─────────────
  // 橘紅色的熔岩慢慢翻動，上面漂著一塊塊黑色的冷硬殼，硬殼的縫裡透出亮黃色；四格動畫循環，96 點無縫拼接
  const LAVA_R = ramp('#e0501a', 6, 0.5);
  const LAVA = [0, 1, 2, 3].map(f => {
    const a = new Art(96, 96), T2 = Math.PI * 2, ph = f * Math.PI / 2;
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
      const s = Math.sin(T2 * (x / 96 + y / 48) + ph) * 0.5 + Math.sin(T2 * (2 * x / 96 - y / 96) - ph) * 0.3 + Math.sin(T2 * (3 * x / 96 + 2 * y / 96) + ph * 2) * 0.2;
      const c = Math.sin(T2 * 3 * x / 96 + ph * 0.25 + Math.sin(T2 * y / 48) * 1.3) * Math.sin(T2 * 3 * y / 96 - ph * 0.25 + Math.sin(T2 * x / 96) * 1.6);
      const n = c + Math.sin(T2 * (5 * x / 96 + 2 * y / 96) + ph * 0.5) * Math.sin(T2 * (7 * y / 96 - 3 * x / 96)) * 0.2; // 硬殼的邊緣不要太圓（也是週期函數，拼接才不會有接縫）
      if (n > 0.74) a.px(x, y, n > 0.84 ? [58, 26, 26] : [84, 32, 26]);  // 冷掉的硬殼（小塊、不規則）
      else if (n > 0.6) a.px(x, y, [150, 44, 18]);                        // 硬殼邊緣：暗紅
      else a.px(x, y, pick(LAVA_R, 0.5 + s * 0.24 + (n > 0.45 ? 0.32 : 0), x, y)); // 靠近硬殼的地方最亮（黃色的裂縫）
    }
    return a.canvas();
  });
  // ───────────── 會動的毒沼 ─────────────
  // 混濁的墨綠色毒水慢慢翻動，上面漂著一片片紫色的油光、黃綠色的浮渣；四格動畫循環，96 點無縫拼接
  const POISON_R = ramp('#3e5a2a', 6, 0.34), POISON_P = ramp('#5a3a6a', 5, 0.3);
  const POISON = [0, 1, 2, 3].map(f => {
    const a = new Art(96, 96), T2 = Math.PI * 2, ph = f * Math.PI / 2;
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
      const s = Math.sin(T2 * (x / 96 + y / 48) + ph * 0.5) * 0.5 + Math.sin(T2 * (2 * x / 96 - y / 96) - ph * 0.5) * 0.3;
      const n = Math.sin(T2 * (2 * x / 96 + y / 96) + ph * 0.25) * Math.sin(T2 * (x / 96 - 2 * y / 96) - ph * 0.25) + Math.sin(T2 * (5 * x / 96 + 3 * y / 96)) * 0.15;
      if (n > 0.62) a.px(x, y, pick(POISON_P, 0.45 + (n - 0.62) * 2 + s * 0.08, x, y));     // 紫色的油光
      else if (n < -0.72) a.px(x, y, pick([[120, 150, 50], [150, 180, 64]], 0.5 + s * 0.3, x, y)); // 黃綠色的浮渣
      else a.px(x, y, pick(POISON_R, 0.42 + s * 0.1, x, y));
    }
    return a.canvas();
  });

  // ───────────── 物件圖 ─────────────
  const SPR = {};
  function once(key, fn) { return SPR[key] || (SPR[key] = fn()); }
  function tree(seed, blossom) {
    const a = new Art(48, 60), cx = 24, base = 57, L = blossom ? PAL.leafB : PAL.leaf;
    // 樹幹：底部略寬，有樹根
    for (let y = base - 16; y <= base; y++) { const hw = y > base - 3 ? 3 : 2; for (let x = cx - hw; x <= cx + hw - 1; x++) a.px(x, y, PAL.trunk[x < cx - 1 ? 3 : x < cx + 1 ? 2 : 1]); }
    a.px(cx - 4, base, PAL.trunk[1]); a.px(cx + 3, base, PAL.trunk[0]);
    // 樹冠：好幾團葉叢疊在一起，後面的暗、前面的亮
    const r = G.rng(seed), j = () => (r() - 0.5) * 3;
    const clumps = [[0, -27, 13, 11, -0.18], [-10, -22, 10, 9, -0.1], [10, -22, 10, 9, -0.12], [-6, -34, 9, 8, 0.02], [6, -34, 9, 8, 0], [0, -40, 8, 7, 0.08], [-12, -30, 7, 6, 0.04], [12, -30, 7, 6, 0.0], [0, -20, 11, 7, -0.04]];
    for (const [dx, dy, rx, ry, lift] of clumps) a.ball(cx + dx + j(), base + dy + j(), rx, ry, L, { lift, noise: 0.1, seed });
    // 葉子的細節：亮面撒一些更亮的小點，暗面撒一些深色小點
    const t = a.d.slice();
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      if (!t[(y * a.w + x) * 4 + 3] || y > base - 16) continue; const hsh = hash2(x, y, seed);
      if (hsh < 0.05) a.px(x, y, L[5]); else if (hsh > 0.95) a.px(x, y, L[0]);
    }
    if (blossom) for (let i = 0; i < 14; i++) {
      const x = cx - 14 + (r() * 28 | 0), y = base - 46 + (r() * 26 | 0); if (!a.has(x, y) || !a.has(x + 1, y + 1)) continue;
      const p = rgb(i % 3 ? '#ff9ab8' : '#ffe0ea'); a.px(x, y, p); a.px(x + 1, y, p); a.px(x, y + 1, p); a.px(x + 1, y + 1, rgb('#d8607e'));
    }
    a.seams(0.78);
    return a.outline().canvas();
  }
  function bush(seed) {
    const a = new Art(30, 26), r = G.rng(seed);
    for (const [x, y, rx, ry, l] of [[15, 15, 11, 8, -0.15], [9, 13, 6, 6, 0], [21, 13, 6, 6, -0.02], [15, 9, 7, 6, 0.08]]) a.ball(x + (r() - 0.5) * 2, y, rx, ry, PAL.leaf, { lift: l, noise: 0.1, seed });
    for (let i = 0; i < 5; i++) { const x = 6 + (r() * 18 | 0), y = 8 + (r() * 12 | 0); if (!a.has(x, y)) continue; a.px(x, y, rgb('#e8402e')); a.px(x + 1, y, rgb('#b02a20')); a.px(x, y - 1, rgb('#ff9a8a')); }
    a.seams(0.8); return a.outline().canvas();
  }
  function rock(seed, snow) {
    const a = new Art(28, 22), r = G.rng(seed);
    a.ball(14, 12, 11, 8.5, PAL.rock, { noise: 0.12, seed }); a.ball(8 + r() * 3, 8, 6, 5, PAL.rock, { lift: 0.1, noise: 0.1, seed });
    a.ball(22, 16, 4, 3.2, PAL.rock, { lift: -0.05 });
    a.line(12, 9, 15, 13, PAL.rock[0]); a.line(15, 13, 14, 16, PAL.rock[1]);
    if (snow) { // 雪地的石頭：頂上蓋一層雪，邊緣彎彎曲曲
      for (let x = 0; x < 28; x++) { let y0 = 0; while (y0 < 22 && !a.has(x, y0)) y0++; const d = 2 + Math.round(1.5 + Math.sin(x * 0.8 + seed) * 1.5); for (let k = 0; k < d && y0 + k < 22; k++) if (a.has(x, y0 + k)) a.px(x, y0 + k, pick(SNOWC, k === d - 1 ? 0.2 : 0.75 - x / 28 * 0.3, x, y0 + k)); }
    } else for (let i = 0; i < 6; i++) { const x = 6 + (r() * 16 | 0), y = 12 + (r() * 6 | 0); if (a.has(x, y)) a.px(x, y, rgb('#5a8a3a')); } // 青苔
    return a.outline().canvas();
  }
  // 積雪的松樹 40x64：五層三角形的枝葉，每層上半部蓋著雪
  function pine(seed) {
    const a = new Art(40, 64), cx = 20, base = 62;
    a.rect(cx - 2, base - 8, 4, 9, PAL.trunk[1]); a.rect(cx - 2, base - 8, 1, 9, PAL.trunk[2]);
    for (const [by, hw, h] of [[base - 6, 17, 14], [base - 17, 14, 13], [base - 28, 11, 12], [base - 38, 8, 11], [base - 47, 5, 9]]) {
      for (let j = 0; j < h; j++) {
        const y = by - j, w = hw * (1 - j / h) + 1;
        for (let x = Math.round(cx - w); x <= Math.round(cx + w); x++) {
          const e = (x - cx) / w, snowLine = h * 0.5 + Math.sin(x * 0.9 + seed + by) * 1.6;
          if (j >= snowLine) a.px(x, y, pick(SNOWC, 0.8 - e * 0.35 - (j < snowLine + 1 ? 0.25 : 0), x, y));
          else a.px(x, y, pick(PINE, 0.55 - e * 0.28 - (j < 2 ? 0.22 : 0) + (hash2(x, y, seed) - 0.5) * 0.14, x, y));
        }
      }
    }
    a.seams(0.8);
    return a.outline().canvas();
  }
  // 大冰塊 24x30：半透明的冰藍色方塊，頂面亮、正面有斜斜的反光和一道裂紋
  function iceBlock() {
    const a = new Art(24, 30), W = rgb('#ffffff');
    a.slab(1, 9, 22, 20, ICEC, { gx: 0.35, gy: 0.3, lift: -0.06 }); a.slab(1, 3, 22, 7, ICEC, { lift: 0.28, gy: 0.2 });
    for (let x = 1; x < 23; x++) a.px(x, 9, ICEC[5]);
    for (let k = 0; k < 10; k++) { a.px(3 + k, 26 - k * 1.5, W); a.px(4 + k, 26 - k * 1.5, ICEC[5]); }
    a.line(16, 12, 19, 19, ICEC[1]); a.line(19, 19, 17, 24, ICEC[1]); a.px(6, 5, W); a.px(7, 5, W);
    return a.outline(0.35).canvas();
  }
  // 冰面 24x24：淡冰藍、斜斜的反光；旁邊不是冰面的那一側，上緣一圈白邊、下緣暗邊

  function iceTile(mask, v) {
    const a = new Art(AT, AT);
    for (let j = 0; j < AT; j++) for (let i = 0; i < AT; i++) {
      const s = (i + j) % 24, n = (hash2(i >> 3, j >> 3, 5 + v) - 0.5) * 6, u = j / AT; let c = [178 - u * 4 + n, 223 - u * 3 + n, 243 - u * 2], al = 235; // 平滑的冰藍漸層（不用抖色，才不會出現一排排網點）
      if ((v === 0 && (s === 3 || s === 4) && i > 5 && i < 18) || (v === 2 && s === 12 && i > 2 && i < 11)) c = [236, 249, 255]; // 一小段斜斜的反光
      if (hash2(i, j, 30 + v) < 0.01) c = [255, 255, 255];
      if ((mask & 1) && j < 2) c = j ? [214, 240, 252] : [250, 254, 255];
      if ((mask & 2) && j >= AT - 2) c = ICEC[j === AT - 1 ? 0 : 1];
      if ((mask & 4) && i < 1) c = [226, 246, 255]; if ((mask & 8) && i >= AT - 1) c = ICEC[1];
      a.px(i, j, c, al);
    }
    if (v === 1) { a.line(7, 9, 12, 12, ICEC[3]); a.line(12, 12, 11, 15, ICEC[3]); } // 淡淡的冰裂紋
    return a.canvas();
  }
  // 有裂縫的大石頭（霹靂彈炸得開）：比一般石頭大、顏色偏黃，正面一道明顯的閃電形裂縫
  function crackRock() {
    const a = new Art(30, 27), R = ramp('#a89a80', 6, 0.42);
    a.ball(15, 15, 13, 11, R, { noise: 0.1, seed: 9 }); a.ball(10, 9, 7, 5.5, R, { lift: 0.12, noise: 0.08, seed: 4 });
    const D = R[0], Lt = R[4];
    for (const [x0, y0, x1, y1] of [[15, 4, 12, 10], [12, 10, 17, 15], [17, 15, 13, 21], [13, 21, 15, 25], [17, 15, 23, 17], [12, 10, 6, 12]]) { a.line(x0, y0, x1, y1, D); a.line(x0 + 1, y0, x1 + 1, y1, Lt); }
    for (const [x, y] of [[20, 6], [8, 18], [24, 21]]) { a.px(x, y, D); a.px(x + 1, y + 1, D); }
    return a.outline().canvas();
  }
  // 機關開關：石柱上嵌一顆寶珠。還沒打是藍色，打過變成金色發亮
  function switchPost(on) {
    const a = new Art(20, 32), R = ramp('#8a8c98', 5, 0.4), O = on ? ramp('#e8b830', 5, 0.4) : ramp('#3a7ad0', 5, 0.42);
    a.slab(5, 14, 10, 15, R, { gx: 0.5, gy: 0.15 }); a.slab(3, 27, 14, 4, R, { gx: 0.4 }); a.slab(4, 12, 12, 3, R, { lift: 0.15 });
    for (let x = 5; x <= 14; x++) a.px(x, 20, R[0]);
    a.ball(10, 7, 5.6, 5.6, O, { lift: 0.18 }); a.px(8, 4, rgb('#ffffff')); a.px(7, 5, rgb('#ffffff'));
    return a.outline().canvas();
  }
  function lantern() {
    const a = new Art(20, 44);
    a.slab(5, 40, 8, 3, PAL.plaza); a.rect(8, 8, 2, 33, PAL.beam[1]); a.rect(8, 8, 1, 33, PAL.beam[2]);
    a.rect(8, 7, 9, 2, PAL.beam[1]); a.px(15, 9, PAL.beam[0]);
    a.slab(12, 10, 6, 2, PAL.gold); a.ball(15, 17, 4.6, 6, PAL.red, { lift: 0.18 }); a.slab(12, 22, 6, 2, PAL.gold); a.px(15, 24, PAL.gold[2]); a.px(15, 25, PAL.gold[1]);
    for (let y = 13; y < 22; y += 3) a.px(13, y, PAL.red[1]);
    return a.outline().canvas();
  }
  function fence() {
    const a = new Art(26, 24);
    for (const y of [10, 16]) a.slab(0, y, 26, 3, PAL.wood, { gy: 0.5 });
    for (const x of [2, 20]) { a.slab(x, 4, 4, 18, PAL.wood, { gx: 0.5, lift: -0.05 }); a.px(x + 1, 3, PAL.wood[3]); a.px(x + 2, 3, PAL.wood[2]); }
    return a.outline().canvas();
  }
  function grave(v) {
    const a = new Art(22, 26);
    a.slab(3, 20, 16, 4, PAL.rock, { lift: -0.1 });
    a.slab(5, 5, 12, 16, PAL.rock, { clip: (x, y) => y > 7 || Math.hypot(x + 0.5 - 11, y + 0.5 - 9) < 6.5, lift: 0.08 });
    for (let y = 9; y < 18; y += 3) a.rect(8, y, v ? 6 : 5, 1, PAL.rock[0]);
    a.px(6, 18, rgb('#5a8a3a')); a.px(7, 19, rgb('#5a8a3a')); a.px(15, 19, rgb('#5a8a3a'));
    return a.outline().canvas();
  }
  function lion(face) {
    const a = new Art(30, 34), R = PAL.lion;
    a.slab(2, 24, 26, 8, R, { lift: -0.12 }); a.rect(2, 24, 26, 1, R[3]);
    a.ball(15, 20, 9, 6, R, { lift: -0.05 }); a.ball(8, 23, 3, 3, R); a.ball(22, 23, 3, 3, R);
    a.ball(15, 11, 9, 8, R, { lift: 0.02, noise: 0.16, seed: 4 }); // 鬃毛
    a.ball(15 + face, 12, 5.6, 5, R, { lift: 0.14 });
    for (const s of [-1, 1]) { a.px(15 + face + s * 2, 11, rgb('#e83a2e')); a.px(15 + face + s * 2 - (s > 0 ? 0 : 1), 11, rgb('#e83a2e')); a.ball(15 + s * 7, 4, 2.2, 2, R, { lift: 0.1 }); }
    a.rect(13 + face, 15, 5, 1, R[0]); a.px(14 + face, 16, rgb('#f4f4f4')); a.px(16 + face, 16, rgb('#f4f4f4'));
    a.seams(0.8); return a.outline().canvas();
  }
  function bamboo(seed) {
    // 一叢三根竹子：竹竿左亮右暗、竹節一圈亮一圈暗；上半部長出一簇簇斜垂的細長竹葉（後面的葉子暗、前面的亮）
    const a = new Art(36, 78), r = G.rng(seed), Bm = PAL.bamboo, base = 76;
    const st = [0, 1, 2].map(k => ({ x: 5 + k * 10 + (r() * 3 | 0), top: 6 + (r() * 16 | 0), lean: (r() - 0.5) * 0.06 }));
    const leaf = (x0, y0, dir, len, slope, R, lv) => {
      for (let t = 0; t < len; t++) {
        const x = x0 + dir * t, y = y0 + Math.round(t * slope), w = t === 0 || t >= len - 2 ? 1 : 2;
        for (let j = 0; j < w; j++) a.px(x, y + j, R[Math.max(0, Math.min(R.length - 1, lv - j + (t < 2 ? 1 : 0)))]);
      }
    };
    const sprays = (front) => st.forEach((s, k) => {
      for (let i = 0; i < 5; i++) {
        const y = s.top + 2 + i * 6 + (r() * 3 | 0), x = s.x + 1 + Math.round((base - y) * s.lean), dir = (i + k) % 2 ? 1 : -1;
        if (front !== (i % 2 === 0)) continue;
        const L = front ? PAL.leafB : PAL.leaf, lv = front ? 4 : 2;
        leaf(x + dir, y, dir, 7 + (r() * 4 | 0), 0.45, L, lv); leaf(x + dir, y + 1, dir, 5 + (r() * 3 | 0), 0.9, L, lv - 1);
        if (i === 0) leaf(x, y - 1, -dir, 6, 0.6, L, lv);
      }
    });
    sprays(false);
    for (const s of st) for (let y = s.top; y <= base; y++) {
      const x = s.x + Math.round((base - y) * s.lean), node = (y - s.top) % 13;
      const cols = node === 0 ? [Bm[0], Bm[1], Bm[0], Bm[0]] : node === 1 ? [Bm[3], Bm[4], Bm[3], Bm[2]] : [Bm[3], Bm[4], Bm[2], Bm[1]];
      cols.forEach((c, i) => a.px(x + i, y, c));
      if (y === s.top) { a.px(x + 1, y - 1, Bm[3]); a.px(x + 2, y - 1, Bm[2]); }
    }
    sprays(true);
    a.seams(0.8);
    return a.outline().canvas();
  }
  function counter() {
    // 櫃台：淺色檯面＋深色正面，正面有內嵌的方框和金色收邊
    const a = new Art(26, 26);
    a.slab(0, 9, 26, 15, PAL.red, { lift: -0.22, gx: 0.05 });
    for (let x = 3; x < 23; x++) { a.px(x, 12, PAL.gold[1]); a.px(x, 21, PAL.gold[2]); } for (let y = 12; y < 22; y++) { a.px(3, y, PAL.gold[2]); a.px(22, y, PAL.gold[1]); }
    a.slab(0, 3, 26, 6, PAL.wood, { lift: 0.22, gx: 0.05, gy: 0.3 }); for (let x = 0; x < 26; x++) { a.px(x, 3, PAL.wood[4]); a.px(x, 9, PAL.gold[1]); }
    return a.outline().canvas();
  }
  function sign() {
    const a = new Art(26, 30);
    a.rect(11, 16, 3, 13, PAL.beam[2]); a.rect(13, 16, 1, 13, PAL.beam[1]);
    a.slab(2, 4, 22, 14, PAL.wood, { lift: 0.12 }); a.rect(2, 4, 22, 1, PAL.wood[4]); a.rect(2, 17, 22, 1, PAL.wood[0]);
    for (const [y, w2] of [[8, 14], [11, 11], [14, 13]]) a.rect(6, y, w2, 1, PAL.beam[0]);
    return a.outline().canvas();
  }
  function stump() { const a = new Art(20, 16); a.slab(4, 6, 12, 8, PAL.trunk, { gx: 0.5 }); a.ball(10, 6, 6, 3, PAL.wood, { lift: 0.25 }); a.px(10, 6, PAL.wood[0]); a.px(9, 5, PAL.wood[1]); return a.outline().canvas(); }
  function bridgeTile(cap) {
    const a = new Art(AT, AT);
    for (let j = 0; j < AT; j++) for (let i = 0; i < AT; i++) { const plank = j % 6, v = 0.6 - (plank === 5 ? 0.35 : plank === 0 ? -0.15 : 0) + (hash2(i >> 2, j / 6 | 0, 4) - 0.5) * 0.2; a.px(i, j, pick(PAL.wood, v, i, j)); }
    if (cap & 1) a.rect(0, 0, 3, AT, PAL.beam[1]); if (cap & 2) a.rect(AT - 3, 0, 3, AT, PAL.beam[1]);
    return a.canvas();
  }
  function stairs(up) {
    const a = new Art(AT, AT); a.rect(0, 0, AT, AT, PAL.stone[0]);
    for (let i = 0; i < 4; i++) { const y = up ? 16 - i * 5 : 3 + i * 5, w2 = AT - 4 - i * 3; a.slab(2 + i * 1.5 | 0, y, w2, 4, PAL.stone, { lift: up ? 0.2 - i * 0.12 : 0.1 - i * 0.15 }); }
    return a.canvas();
  }
  function rug() {
    const a = new Art(AT, AT); a.slab(2, 3, 20, 18, PAL.red, { lift: 0.05 }); a.rect(4, 5, 16, 1, PAL.gold[2]); a.rect(4, 18, 16, 1, PAL.gold[2]); a.rect(4, 5, 1, 14, PAL.gold[2]); a.rect(19, 5, 1, 14, PAL.gold[2]);
    for (let k = 0; k < 4; k++) { a.px(11 - k, 8 + k, PAL.gold[3]); a.px(12 + k, 8 + k, PAL.gold[3]); a.px(11 - k, 15 - k, PAL.gold[3]); a.px(12 + k, 15 - k, PAL.gold[3]); }
    return a.canvas();
  }
  // 房子：依地圖上 R（屋頂）、H（牆）、D（門）圍成的範圍，畫成一整張
  function house(Wd, nR, nH, doors) {
    const ow = 6, oh = 12, w = Wd * AT + ow * 2, h = (nR + nH) * AT + oh, a = new Art(w, h);
    const wallTop = oh + nR * AT - 6, wallBot = h - 1;
    // 牆
    a.slab(ow + 2, wallTop, Wd * AT - 4, wallBot - wallTop - 4, PAL.plaster, { gx: 0.1, gy: 0.3, noise: 0.05 });
    a.slab(ow, wallBot - 4, Wd * AT, 5, PAL.plaza, { lift: -0.05 }); a.rect(ow, wallBot - 4, Wd * AT, 1, PAL.plaza[4]);
    for (let k = 0; k <= Wd; k += Math.max(1, Math.floor(Wd / 3))) { const x = ow + Math.min(Wd * AT - 4, k * AT); a.rect(x, wallTop, 4, wallBot - wallTop - 4, PAL.beam[k ? 1 : 2]); a.rect(x, wallTop, 1, wallBot - wallTop - 4, PAL.beam[3]); }
    a.rect(ow + Wd * AT - 4, wallTop, 4, wallBot - wallTop - 4, PAL.beam[1]);
    a.rect(ow, wallTop + 6, Wd * AT, 3, PAL.beam[1]);
    for (let tx = 0; tx < Wd; tx++) {
      const x = ow + tx * AT;
      if (doors.includes(tx)) { // 門：深色門洞，外面一圈木框，上方掛一塊紅匾
        a.slab(x + 3, wallTop + 12, 18, wallBot - wallTop - 16, PAL.beam, { lift: -0.3 }); a.rect(x + 5, wallTop + 14, 14, wallBot - wallTop - 18, rgb('#20140c'));
        a.rect(x + 11, wallTop + 14, 2, wallBot - wallTop - 18, rgb('#3a2414')); a.slab(x + 4, wallTop + 9, 16, 4, PAL.red, { lift: 0.1 });
      } else if (tx % 2 === 1 || Wd < 4) { // 窗：木框＋窗紙＋格子
        const wy = wallTop + 14; a.rect(x + 4, wy, 16, 13, PAL.beam[0]); a.slab(x + 5, wy + 1, 14, 11, PAL.paper);
        for (let i = 0; i < 14; i += 4) a.rect(x + 5 + i, wy + 1, 1, 11, PAL.beam[1]); a.rect(x + 5, wy + 6, 14, 1, PAL.beam[1]);
      }
    }
    // 屋頂：一排排筒瓦，上亮下暗；屋簷兩端微微上翹
    const roofBot = oh + nR * AT + 2;
    for (let y = 2; y <= roofBot; y++) {
      const t = (y - 2) / (roofBot - 2), curl = y > roofBot - 6 ? (y - (roofBot - 6)) : 0;
      for (let x = 0; x < w; x++) {
        const edge = Math.min(x, w - 1 - x); if (edge < curl * 1.2 - (y > roofBot - 3 ? 0 : 99)) continue;
        if (y < 6 && (x < 6 || x > w - 7)) continue;
        const row = (y - 2) % 6, col = (x + ((y - 2) / 6 | 0) % 2 * 3) % 6;
        let v = 0.62 - t * 0.28 - (row === 5 ? 0.3 : row === 0 ? -0.12 : 0) - (col === 0 ? 0.16 : col === 1 ? -0.08 : 0);
        if (y >= roofBot - 2) v = 0.18;
        a.px(x, y, pick(PAL.roof, v, x, y));
      }
    }
    a.slab(4, 0, w - 8, 6, PAL.roof, { lift: -0.18 }); a.rect(4, 0, w - 8, 1, PAL.roof[3]);
    for (const x of [3, w - 6]) a.slab(x, 0, 3, 4, PAL.gold, { lift: 0.1 });
    a.seams(0.85);
    return a.outline().canvas();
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

  // 燒焦的枯樹 36x48（赤焰谷）：焦黑的樹幹往上分岔，枝頭還有一點餘燼
  const CHAR = ramp('#3e2c2a', 5, 0.3);
  function deadTree(seed) {
    const a = new Art(36, 48), r = G.rng(seed);
    for (let y = 16; y < 47; y++) { const w = 3 + (y > 40 ? (y - 40) * 0.6 : 0); for (let x = Math.round(18 - w); x <= Math.round(17 + w); x++) a.px(x, y, pick(CHAR, 0.7 - (x - 18 + w) / (w * 2) * 0.5 + (hash2(x, y, seed) - 0.5) * 0.12, x, y)); }
    const branch = (x, y, ang, len, th) => {
      for (let t = 0; t < len; t++) { const bx = x + Math.cos(ang) * t, by = y - Math.sin(ang) * t; for (let k = 0; k < th; k++) a.px(bx + k * Math.sin(ang), by + k * Math.cos(ang) * 0.5, CHAR[k ? 1 : 2]); }
      return [x + Math.cos(ang) * len, y - Math.sin(ang) * len];
    };
    for (const [ang, len, y0] of [[1.2, 14, 18], [2.1, 12, 22], [0.6, 10, 26], [2.6, 8, 30]]) {
      const [ex, ey] = branch(18, y0, ang + (r() - 0.5) * 0.3, len, 2), sub = branch(ex, ey, ang + (r() < 0.5 ? 0.5 : -0.5), 5, 1);
      if (r() < 0.6) { a.px(sub[0], sub[1], rgb('#ff8a2a')); a.px(sub[0] + 1, sub[1], rgb('#ffd060')); }
    }
    return a.outline(0.3).canvas();
  }
  // 木柵 24x30：一排削尖的木樁，中間兩道麻繩綁住
  function barricade() {
    const a = new Art(24, 30);
    for (const [x, top] of [[1, 6], [6, 3], [11, 5], [16, 2], [20, 6]]) {
      for (let y = top; y < 29; y++) for (let i = 0; i < 4; i++) { if (y < top + 3 && (i < (top + 3 - y) * 0.7 || i > 3 - (top + 3 - y) * 0.7)) continue; a.px(x + i, y, pick(PAL.wood, 0.75 - i * 0.16 + (hash2(x, y, 9) - 0.5) * 0.1, x + i, y)); }
    }
    for (const y of [12, 22]) for (let x = 0; x < 24; x++) { a.px(x, y, PAL.paper[x & 1 ? 1 : 2]); a.px(x, y + 1, PAL.beam[1]); }
    return a.outline(0.3).canvas();
  }

  // ───────────── 地圖快取 ─────────────
  const maps = {};
  function mapOf(name) {
    if (maps[name]) return maps[name];
    const d = G.maps[name], grid = d.base, mw = d.w, mh = d.h;
    // 雪地（寒霜嶺）：草地換成積雪、沙路換成踩實的灰藍色雪路、崖壁偏冷色；畫完再換回來
    const snow = d.theme === 'snow', keep = { grass: PAL.grass, grassTop: PAL.grassTop, sand: PAL.sand, cliff: PAL.cliff };
    const dune = d.theme === 'desert'; // 沙漠（蜃氣沙漠）：一樣先換色盤，沙丘上不長花
    const sky = d.theme === 'sky', heaven = d.theme === 'heaven'; Object.assign(keep, { stone: PAL.stone, stoneF: PAL.stoneF, wallS: PAL.wallS, brickS: PAL.brickS });
    if (snow) Object.assign(PAL, SNOWPAL); if (dune) Object.assign(PAL, DUNEPAL); if (sky) Object.assign(PAL, SKYPAL); if (heaven) Object.assign(PAL, HEAVENPAL); SNOWY = snow || dune || sky;
    const g = buildGround(grid, mw, mh, d.indoor); bakeRaised(g.art, grid, mw, mh);
    Object.assign(PAL, keep); SNOWY = false;
    if (d.sky) { // 雲海的缺口：邊緣往下幾點畫成雲（或地板）的厚度，越下面越暗；缺口上緣一條淡淡的亮邊
      const D = g.art.d, w = g.w;
      for (let py = 0; py < g.h; py++) for (let px = 0; px < w; px++) {
        const q = py * w + px; if (g.mat[q] === 9 || !D[q * 4 + 3]) continue;
        let k = 0; for (let j = 1; j <= 5; j++) { if (py + j < g.h && g.mat[q + j * w] === 9) { k = j; break; } }
        if (k) { const f = [0, 0.5, 0.6, 0.7, 0.8, 0.9][k]; D[q * 4] *= f; D[q * 4 + 1] *= f * 0.98; D[q * 4 + 2] = Math.min(255, D[q * 4 + 2] * f + 18); }
        else if (py > 0 && g.mat[q - w] === 9) { D[q * 4] = Math.min(255, D[q * 4] + 30); D[q * 4 + 1] = Math.min(255, D[q * 4 + 1] + 30); D[q * 4 + 2] = Math.min(255, D[q * 4 + 2] + 34); }
      }
    }
    if (dune) { // 沙丘上一道道風吹出來的沙紋（彎彎曲曲的深色細線，下面跟著一條亮線）
      const D = g.art.d, w = g.w;
      for (let py = 0; py < g.h; py++) for (let px = 0; px < w; px++) {
        if (g.mat[py * w + px] !== 1) continue;
        const s = ((py + vnoise(px / 26, py / 26, 7) * 14 + Math.sin(px / 11) * 2.2) % 8 + 8) % 8, i = (py * w + px) * 4;
        if (s < 1) { D[i] *= 0.9; D[i + 1] *= 0.87; D[i + 2] *= 0.84; } else if (s < 2) { D[i] = Math.min(255, D[i] * 1.05); D[i + 1] = Math.min(255, D[i + 1] * 1.05); D[i + 2] = Math.min(255, D[i + 2] * 1.03); }
      }
    }
    if (d.theme === 'ruin') { // 流沙古城：石頭偏暖，像砂岩
      const D = g.art.d; for (let i = 0; i < D.length; i += 4) { if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15; D[i] = Math.min(255, l * 0.86 + D[i] * 0.2 + 30); D[i + 1] = l * 0.7 + D[i + 1] * 0.15 + 16; D[i + 2] = l * 0.46 + D[i + 2] * 0.1 + 4; }
    }
    if (d.theme === 'ice') { // 冰晶宮：石頭偏冰藍、帶一點白
      const D = g.art.d; for (let i = 0; i < D.length; i += 4) { if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15; D[i] = l * 0.62 + D[i] * 0.1 + 22; D[i + 1] = l * 0.8 + D[i + 1] * 0.1 + 34; D[i + 2] = Math.min(255, l * 0.95 + D[i + 2] * 0.1 + 62); }
    }
    if (d.theme === 'water') { // 河底水府：整張地面和牆偏青藍色，像泡在水裡
      const D = g.art.d; for (let i = 0; i < D.length; i += 4) { if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15; D[i] = l * 0.55 + D[i] * 0.2; D[i + 1] = l * 0.85 + D[i + 1] * 0.15 + 6; D[i + 2] = Math.min(255, l * 1.05 + D[i + 2] * 0.15 + 20); }
    }
    if (d.theme === 'ash' || d.theme === 'lava') { // 赤焰谷：草地變成焦褐色的火山土、沙路偏紅；熔岩窟：石頭偏暗紅
      const D = g.art.d, cave = d.theme === 'lava';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        D[i] = l * (cave ? 0.78 : 0.88) + D[i] * 0.16 + (cave ? 18 : 14); D[i + 1] = l * (cave ? 0.5 : 0.6) + D[i + 1] * 0.1; D[i + 2] = l * (cave ? 0.5 : 0.48) + D[i + 2] * 0.08;
      }
    }
    if (d.theme === 'grave' || d.theme === 'tomb') { // 荒墳坡：草地枯黃偏灰、帶一點青紫；古墓：石頭偏灰綠，像長了青苔
      const D = g.art.d, tomb = d.theme === 'tomb';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        if (tomb) { D[i] = l * 0.72 + D[i] * 0.1 + 4; D[i + 1] = l * 0.8 + D[i + 1] * 0.1 + 10; D[i + 2] = l * 0.7 + D[i + 2] * 0.1 + 6; }
        else { D[i] = l * 0.62 + D[i] * 0.14 + 14; D[i + 1] = l * 0.66 + D[i + 1] * 0.12 + 10; D[i + 2] = l * 0.7 + D[i + 2] * 0.1 + 22; }
      }
    }
    if (d.theme === 'storm' || d.theme === 'tower') { // 鳴雷山：烏雲底下的高山草地，偏灰綠、帶一點藍；雷音塔：石頭偏青灰、帶一點紫
      const D = g.art.d, tower = d.theme === 'tower';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        if (tower) { D[i] = l * 0.7 + D[i] * 0.1 + 10; D[i + 1] = l * 0.72 + D[i + 1] * 0.1 + 10; D[i + 2] = Math.min(255, l * 0.82 + D[i + 2] * 0.12 + 30); }
        else { D[i] = l * 0.5 + D[i] * 0.22 + 6; D[i + 1] = l * 0.62 + D[i + 1] * 0.22 + 8; D[i + 2] = Math.min(255, l * 0.66 + D[i + 2] * 0.2 + 24); }
      }
    }
    if (d.theme === 'mech' || d.theme === 'works') { // 千機城：草地變成蒙著煤灰的黃褐色、路面偏鐵灰；機關樓：石頭偏暗的青銅色
      const D = g.art.d, works = d.theme === 'works';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        if (works) { D[i] = l * 0.78 + D[i] * 0.1 + 14; D[i + 1] = l * 0.68 + D[i + 1] * 0.1 + 8; D[i + 2] = l * 0.55 + D[i + 2] * 0.08; }
        else { D[i] = l * 0.62 + D[i] * 0.16 + 16; D[i + 1] = l * 0.6 + D[i + 1] * 0.12 + 10; D[i + 2] = l * 0.52 + D[i + 2] * 0.1 + 6; }
      }
    }
    if (d.theme === 'swamp' || d.theme === 'bog') { // 幽影沼澤：草地偏暗的墨綠、帶一點紫灰，像泡在濕氣裡；毒瘴洞：石頭偏暗綠，像長滿了青苔
      const D = g.art.d, bog = d.theme === 'bog';
      for (let i = 0; i < D.length; i += 4) {
        if (!D[i + 3]) continue; const l = D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15;
        if (bog) { D[i] = l * 0.6 + D[i] * 0.1 + 4; D[i + 1] = l * 0.78 + D[i + 1] * 0.12 + 12; D[i + 2] = l * 0.62 + D[i + 2] * 0.1 + 10; }
        else { D[i] = l * 0.55 + D[i] * 0.15 + 10; D[i + 1] = l * 0.62 + D[i + 1] * 0.2 + 6; D[i + 2] = l * 0.56 + D[i + 2] * 0.15 + 16; }
      }
    }
    // 岸邊的浪花：離岸 2～3 點的一圈斷斷續續的白線，兩組交替
    const foam = [0, 1].map(f => {
      const a = new Art(g.w, g.h);
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
        const q = y * g.w + x; if (g.mat[q] !== 7) continue;
        const sd = g.wSide[q], up = g.wUp[q], d = Math.min(sd || 99, up >= 5 ? up - 3 : 99), want = 2 + (vnoise(x / 5, y / 5, 40 + f) > 0.5 ? 1 : 0);
        if (d === want && hash2(x >> 1, y >> 1, 50 + f) < 0.75) a.px(x, y, [230, 246, 255], 200);
        else if (d === want + 1 && hash2(x, y, 52 + f) < 0.25) a.px(x, y, [200, 236, 255], 120);
      }
      return a.canvas();
    });
    // 房子
    const keepH = { roof: PAL.roof, beam: PAL.beam }; if (d.theme === 'sky') Object.assign(PAL, { roof: ramp('#e0b040', 6, 0.42), beam: ramp('#b8302a', 4, 0.3) }); // 雲宮的大殿：金色屋頂、紅柱子
    const houses = [], seen = new Set(), isH = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh && 'RHD'.includes(grid[y][x]);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      if (!isH(x, y) || seen.has(x + ',' + y)) continue;
      let x1 = x, y1 = y; while (isH(x1 + 1, y)) x1++; while (isH(x, y1 + 1)) y1++;
      for (let j = y; j <= y1; j++) for (let i = x; i <= x1; i++) seen.add(i + ',' + j);
      let nR = 0; while (grid[y + nR][x] === 'R') nR++;
      const doors = []; for (let i = x; i <= x1; i++) if (grid[y1][i] === 'D') doors.push(i - x);
      houses.push({ x0: x, y0: y, x1, y1, img: house(x1 - x + 1, nR, y1 - y + 1 - nR, doors) });
    }
    Object.assign(PAL, keepH);
    return (maps[name] = { ground: g.art.canvas(), mat: g.mat, foam, houses, mw, mh });
  }

  // 迷宮的門（寬兩格）：n 上鎖的木門（掛金鎖）、N 魔王大門（紅漆金釘）、q 關上的鐵柵
  // 先畫橫的（嵌在上下牆裡），左右牆上的門把橫的那張轉 90 度
  function door(kind, vertical) {
    const W = 48, H = 28, a = new Art(W, H), dark = rgb('#160e14');
    for (let y = 5; y < H; y++) for (let x = 5; x < W - 5; x++) {
      if (kind === 'n') { // 木板門：每片木板一個色階，兩道鐵條、鉚釘
        const pl = (x - 5) % 6, v = 0.52 + (hash2((x - 5) / 6 | 0, 0, 81) - 0.5) * 0.25 - (y - 5) / 23 * 0.22;
        a.px(x, y, pl === 0 ? PAL.wood[0] : pick(PAL.wood, v + (pl === 1 ? 0.12 : 0), x, y));
        if (y === 9 || y === 22) a.px(x, y, PAL.rock[1]); else if (y === 10 || y === 23) a.px(x, y, PAL.rock[0]);
        if ((y === 9 || y === 22) && pl === 3) a.px(x, y, PAL.rock[4]);
      } else if (kind === 'N') { // 魔王大門：紅漆雙開門，滿滿的金色門釘
        const v = 0.55 - (y - 5) / 23 * 0.25 - (x > 23 ? 0.08 : 0);
        a.px(x, y, x === 23 || x === 24 ? dark : pick(PAL.red, v, x, y));
        if ((x - 8) % 6 === 0 && (y - 8) % 5 === 0 && Math.abs(x - 23.5) > 7) { a.px(x, y, PAL.gold[3]); a.px(x + 1, y, PAL.gold[1]); }
      } else if (kind === '!') { // 石閘門（踩板控制）：一整塊青石板，中間嵌著一個綠玉圓環
        a.px(x, y, pick(PAL.stone, 0.62 - (y - 5) / 23 * 0.3 - (x - 5) / 38 * 0.12 + (hash2(x, y, 57) - 0.5) * 0.08, x, y));
        const d = Math.hypot(x + 0.5 - 24, y + 0.5 - 16); if (d < 5.5 && d > 3.2) a.px(x, y, rgb(d < 4.3 ? '#4fa884' : '#2e6a54'));
        if ((x - 5) % 13 === 0 || y === 5) a.px(x, y, PAL.stone[0]);
      } else { // 鐵柵：後面是暗的，前面一根根鐵條，底下有尖刺
        a.px(x, y, dark);
        const bx = (x - 5) % 5;
        if (bx === 2 || bx === 3) a.px(x, y, pick(PAL.rock, (bx === 2 ? 0.75 : 0.45) - (y - 5) / 23 * 0.3, x, y));
        if (y === 13 || y === 14) a.px(x, y, PAL.rock[y === 13 ? 3 : 1]);
      }
    }
    // 石門框：上面的門楣、左右的門柱
    a.slab(0, 0, W, 5, PAL.stone, { lift: 0.2 }); a.slab(0, 4, 5, H - 4, PAL.stone, { lift: 0.08 }); a.slab(W - 5, 4, 5, H - 4, PAL.stone, { lift: -0.12 });
    if (kind === 'n') { // 金鎖
      for (let y = 9; y < 14; y++) for (let x = 20; x < 28; x++) { const d = Math.hypot(x + 0.5 - 24, y + 0.5 - 13.5); if (d < 3.8 && d > 2.2) a.px(x, y, PAL.rock[3]); }
      a.slab(20, 13, 8, 8, PAL.gold, { lift: 0.15 }); a.rect(23, 15, 2, 2, dark); a.px(23, 17, dark); a.px(24, 17, dark); a.px(23, 18, dark);
    } else if (kind === 'N') { // 中間的金色圓紋＋大鎖孔
      for (let y = 8; y < 26; y++) for (let x = 14; x < 34; x++) { const d = Math.hypot(x + 0.5 - 24, y + 0.5 - 16.5); if (d < 7.5) a.px(x, y, pick(PAL.gold, 0.75 - d / 7.5 * 0.4 - (y - 8) / 18 * 0.2, x, y)); if (d < 4.4 && d > 3.4) a.px(x, y, PAL.red[1]); }
      a.rect(23, 14, 2, 3, dark); a.rect(22, 17, 4, 2, dark);
      a.slab(5, 5, W - 10, 2, PAL.gold, { lift: 0.1 });
    }
    a.outline(0.3);
    if (!vertical) return a.canvas();
    const b = new Art(H, W); // 轉 90 度：門楣在左邊（靠牆那側）
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, j = (x * H + y) * 4; for (let k = 0; k < 4; k++) b.d[j + k] = a.d[i + k]; }
    return b.canvas();
  }

  // 圖塊代號 → 要畫的物件 [圖, 錨點x, 錨點y, 影子半徑x, 影子半徑y]
  function objAt(c, tx, ty, at) {
    const v = hash2(tx, ty, 77);
    switch (c) {
      case 'T': { const s = once('tree' + (v * 4 | 0), () => tree(17 + (v * 4 | 0) * 31, false)); return [s, 24 - ((hash2(tx, ty, 78) - 0.5) * 6 | 0), 57, 14, 5]; }
      case 'Y': { const s = once('treeY' + (v * 2 | 0), () => tree(301 + (v * 2 | 0) * 7, true)); return [s, 24, 57, 14, 5]; }
      case 'b': return [once('bush' + (v * 3 | 0), () => bush(50 + (v * 3 | 0))), 15, 22, 11, 4];
      case 'o': case 'Q': if (SNOWMAP) return [once('srock' + (v * 3 | 0), () => rock(70 + (v * 3 | 0), true)), 14, 19, 11, 4]; // 'Q' 是障眼法變出來的假石頭，長得跟當地的石頭一模一樣
        return [once('rock' + (v * 3 | 0), () => rock(70 + (v * 3 | 0))), 14, 19, 11, 4];
      case 'E': return [once('pine' + (v * 3 | 0), () => pine(7 + (v * 3 | 0) * 5)), 20, 62, 13, 4];
      case 'I': return [once('iceblock', iceBlock), 12, 27, 0, 0];
      case 'v': return [once('crack', crackRock), 15, 24, 12, 4];
      case 'j': case 'J': return [once('sw' + c, () => switchPost(c === 'J')), 10, 29, 8, 3];
      case 'L': return [once('lantern', lantern), 9, 42, 6, 2];
      case 'f': return [once('fence', fence), 13, 21, 0, 0];
      case 'G': return [once('grave' + (v * 2 | 0), () => grave(v * 2 | 0)), 11, 24, 9, 3];
      case 'X': { const f = at(tx - 1, ty) === 'X' ? -2 : at(tx + 1, ty) === 'X' ? 2 : 0; return [once('lion' + f, () => lion(f)), 15, 32, 13, 4]; }
      case 'B': return [once('bamboo' + (v * 3 | 0), () => bamboo(90 + (v * 3 | 0))), 17, 76, 12, 3];
      case 'c': return [once('counter', counter), 13, 23, 0, 0];
      case 'K': return [once('dead' + (v * 3 | 0), () => deadTree(140 + (v * 3 | 0) * 13)), 18, 46, 9, 3];
      case 'z': return [once('barricade', barricade), 12, 27, 0, 0];
      case 'U': return [G.spr.brazierU, 10, 29, 8, 3];                                               // 燭台（沒點）
      case 'V': return [G.spr.brazierV[Math.floor(NOW * 7 + tx * 0.7) % 2], 10, 29, 8, 3];          // 燭台（點著，火苗搖動）
      case 'M': return [G.spr.miasma[Math.floor(NOW * 2 + tx * 0.5 + ty * 0.3) % 2], 12, 27, 0, 0]; // 陰氣
      case 'Z': return [G.spr.slab, 12, 24, 0, 0];                                                    // 墓門的石板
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
      case 'n': case 'N': case 'q': case '!': { // 門寬兩格：只在第一格（最左或最上那格）畫整扇門
        if (at(tx - 1, ty) === c || at(tx + 1, ty) === c) { if (at(tx - 1, ty) === c) return null; return [once('door' + c, () => door(c, false)), 12, 25, 0, 0]; }
        if (at(tx, ty - 1) === c) return null; return [once('doorV' + c, () => door(c, true)), 14, 21, 0, 0];
      }
    }
    return null;
  }
  function flatAt(c, tx, ty, at) {
    switch (c) {
      case '=': { const cap = (at(tx, ty - 1) === '=' ? 0 : 0) | (at(tx - 1, ty) === '=' ? 0 : 1) | (at(tx + 1, ty) === '=' ? 0 : 2); return once('bridge' + cap, () => bridgeTile(cap)); }
      case 'S': return once('stairsDown', () => stairs(false));
      case 'u': return once('stairsUp', () => stairs(true));
      case 's': return once('stump', stump);
      case '^': return once('rug', rug);
      case 'o': case 'i': { // 冰面（湖面上凍住的石頭，底下也畫冰面）
        const ic = (x, y) => { const q = at(x, y); return q === 'i' || (q === 'o' && (at(x - 1, y) === 'i') + (at(x + 1, y) === 'i') + (at(x, y - 1) === 'i') + (at(x, y + 1) === 'i') >= 2); };
        if (!ic(tx, ty)) return null;
        const m = (ic(tx, ty - 1) ? 0 : 1) | (ic(tx, ty + 1) ? 0 : 2) | (ic(tx - 1, ty) ? 0 : 4) | (ic(tx + 1, ty) ? 0 : 8), v = hash2(tx, ty, 41) * 3 | 0; return once('ice' + m + '_' + v, () => iceTile(m, v));
      }
    }
    return null;
  }

  // 影子：像素化的橢圓，兩層（外淡內濃）
  const shadowCache = {};
  function shadow(rx, ry) {
    const k = rx + ',' + ry; if (shadowCache[k]) return shadowCache[k];
    const a = new Art(rx * 2 + 1, ry * 2 + 1);
    for (let y = 0; y <= ry * 2; y++) for (let x = 0; x <= rx * 2; x++) {
      const u = (x - rx) / (rx + 0.5), v = (y - ry) / (ry + 0.5), r2 = u * u + v * v;
      if (r2 <= 1) a.px(x, y, [18, 22, 44], r2 < 0.45 ? 110 : 72);
    }
    return (shadowCache[k] = a.canvas());
  }

  // ───────────── 飄落的粒子 ─────────────
  const parts = [];
  function particles(st, kind, camX, camY) {
    if (!kind) return;
    while (parts.length < 26) parts.push({ x: Math.random() * VW, y: Math.random() * VH, p: Math.random() * 6.28, s: 0.6 + Math.random() * 0.8 });
    if (kind === 'rain') { // 鳴雷山的雨：斜斜落下的細長雨絲
      ctx.strokeStyle = 'rgba(190,210,240,0.45)'; ctx.lineWidth = 1; ctx.beginPath();
      parts.forEach((q, i) => { const t = st.t * (0.9 + q.s * 0.3); let x = q.x - t * 90 - camX * 0.2 + i * 37, y = q.y + t * 300 - camY * 0.2; x = ((x % VW) + VW) % VW; y = ((y % VH) + VH) % VH; ctx.moveTo(x | 0, y | 0); ctx.lineTo((x - 4) | 0, (y + 13) | 0); });
      ctx.stroke(); return;
    }
    const col = kind === 'petal' ? ['#ffb4c8', '#fff0f4', '#ff90b0'] : kind === 'leaf' ? ['#9ad860', '#6ab040', '#c8e890'] : kind === 'ember' ? ['#ffb040', '#ff7020', '#ffe080'] : kind === 'spirit' ? ['#8affc8', '#c8ffe8', '#5ad8a8'] : kind === 'snow' ? ['#ffffff', '#e8f2ff', '#d0e4f8'] : kind === 'sand' ? ['#f0d8a0', '#d8b070', '#fff0c8'] : kind === 'spore' ? ['#c8f080', '#a8d060', '#d8b0f0'] : kind === 'gleam' ? ['#fff0b0', '#ffe066', '#ffffff'] : ['#fff6d8', '#e8e0ff'];
    const ember = kind === 'ember' || kind === 'spirit' || kind === 'spore' || kind === 'gleam', snow = kind === 'snow', sand = kind === 'sand'; // 鬼火般的青綠光點（荒墳坡、古墓）跟火星一樣往上飄 // 火星：慢慢往上飄，一閃一閃；雪花：慢慢往下飄、左右晃；沙漠：細沙被風颳著橫著飛
    parts.forEach((q, i) => {
      const t = st.t * q.s;
      let x = q.x + t * (kind === 'dust' ? 3 : ember ? 4 : snow ? 5 : sand ? 60 : 14) + Math.sin(t * 1.7 + q.p) * (snow ? 10 : 6) - camX * 0.15, y = q.y + t * (kind === 'dust' ? -2 : ember ? -16 : snow ? 13 : sand ? 4 : 9) + Math.cos(t * 1.3 + q.p) * 3 - camY * 0.15;
      x = ((x % VW) + VW) % VW; y = ((y % VH) + VH) % VH;
      ctx.fillStyle = col[i % col.length]; ctx.globalAlpha = kind === 'dust' ? 0.35 + Math.sin(t * 2 + q.p) * 0.25 : ember ? 0.5 + Math.sin(t * 4 + q.p) * 0.4 : 0.9;
      if (snow) { ctx.globalAlpha = 0.85; ctx.fillRect(x | 0, y | 0, 2, 2); if (i % 3 === 0) ctx.fillRect((x | 0) - 1, (y | 0) + 1, 4, 1); return; }
      if (sand) { ctx.globalAlpha = 0.55 + Math.sin(t * 3 + q.p) * 0.2; ctx.fillRect(x | 0, y | 0, i % 3 ? 3 : 5, 1); return; }
      ctx.fillRect(x | 0, y | 0, kind === 'dust' ? 1 : 2, 1); if (kind !== 'dust' && Math.sin(t * 3 + q.p) > 0) ctx.fillRect((x | 0) + 1, (y | 0) + 1, 1, 1);
    });
    ctx.globalAlpha = 1;
  }

  // ───────────── 雲海（第 10 區）─────────────
  // 地面缺口底下的天空：上深下淺的藍天，幾團大大的白雲跟著鏡頭慢慢錯開（比地面移動得慢，看起來很遠）
  function skyBack(st, camX, camY) {
    const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#5a78d0'); g.addColorStop(0.6, '#9ab4ec'); g.addColorStop(1, '#d4e0fa');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 9; i++) {
      const sp = 0.25 + (i % 3) * 0.12, cx = ((i * 173 + st.t * (4 + i % 3 * 3) - camX * sp) % (VW + 260) + VW + 260) % (VW + 260) - 130, cy = ((i * 97 - camY * sp) % (VH + 160) + VH + 160) % (VH + 160) - 80, r = 50 + (i % 4) * 16;
      const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.6, 'rgba(240,246,255,0.35)'); gr.addColorStop(1, 'rgba(240,246,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.6, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 浮雲一格 24x24（兩種樣子）：軟綿綿的一塊雲，邊緣是一團團的
  const PHASE = [0, 1].map(v => {
    const a = new Art(AT, AT), CL = ramp('#eef0fc', 5, 0.22);
    for (const [x, y, r] of v ? [[6, 8, 6.5], [16, 7, 7], [9, 16, 7], [18, 16, 6], [12, 12, 8]] : [[7, 7, 7], [17, 9, 6.5], [6, 17, 6], [16, 17, 7], [12, 12, 8]]) a.ball(x, y, r, r * 0.9, CL, { lift: 0.12 });
    for (let x = 0; x < AT; x++) for (let y = AT - 1; y >= 0; y--) if (a.has(x, y)) { a.px(x, y, rgb('#b8b4d8')); if (y > 0 && a.has(x, y - 1)) a.px(x, y - 1, rgb('#ccc8e6')); break; } // 底下一點影子
    return a.canvas();
  });

  // ───────────── 每幀繪製 ─────────────
  const DIRS = [[0, 1], [0, -1], [-1, 0], [1, 0]];
  function draw(st, opt) {
    opt = opt || {};
    const M = mapOf(st.map), grid = st.grid, mw = st.mw, mh = st.mh, indoor = !!G.maps[st.map].indoor;
    const theme = G.maps[st.map].theme; SNOWMAP = theme === 'snow'; NOW = st.t;
    const at = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh ? grid[y][x] : null;
    const camX = Math.round(st.cam.x * K), camY = Math.round(st.cam.y * K), A = v => Math.round(v * K);
    bctx.setTransform(R, 0, 0, R, 0, 0); bctx.imageSmoothingEnabled = false; bctx.globalAlpha = 1; bctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0c0a12'; ctx.fillRect(0, 0, VW, VH);
    if (G.maps[st.map].sky) skyBack(st, camX, camY); // 雲海：地面的缺口底下看得到天空和慢慢飄過的雲
    const x0 = Math.floor(camX / AT), y0 = Math.floor(camY / AT), x1 = x0 + Math.ceil(VW / AT), y1 = y0 + Math.ceil(VH / AT);
    // 1. 水（在地面底下，地面在水的位置是透明的）
    const wf = Math.floor(st.t * 3) % 4, lavaMap = !!G.maps[st.map].lava, lf = Math.floor(st.t * 1.6) % 4;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const c = at(tx, ty);
      if (c === 'l' || (c === '=' && lavaMap)) { ctx.drawImage(LAVA[lf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, tx * AT - camX, ty * AT - camY, AT, AT); continue; } // 熔岩（熔岩地圖的橋底下也是熔岩）
      if (c === 'p') { ctx.drawImage(POISON[wf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, tx * AT - camX, ty * AT - camY, AT, AT); continue; } // 毒沼
      if (c === '&') { ctx.drawImage(POISON[wf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, tx * AT - camX, ty * AT - camY, AT, AT); ctx.fillStyle = 'rgba(20,8,28,0.5)'; ctx.fillRect(tx * AT - camX, ty * AT - camY, AT, AT); continue; } // 毒水溝：比毒沼更深更暗
      if (c !== '~' && c !== '=' && c !== 'r' && c !== 't') continue;
      ctx.drawImage(WATER[wf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, tx * AT - camX, ty * AT - camY, AT, AT);
    }
    // 2. 地面、浪花、貼地的東西（橋、樓梯、樹樁、地毯）
    ctx.drawImage(M.ground, -camX, -camY);
    ctx.globalAlpha = 0.75; ctx.drawImage(M.foam[Math.floor(st.t * 2.2) % 2], -camX, -camY); ctx.globalAlpha = 1;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) { const f = flatAt(at(tx, ty), tx, ty, at); if (f) ctx.drawImage(f, tx * AT - camX + ((AT - f.width) >> 1), ty * AT - camY + ((AT - f.height) >> 1)); }
    // 淺灘急流：比深水淺、透出一點河底的顏色，再加上順著水流方向一直移動的白色水紋
    const flow = G.maps[st.map].flow || [1, 0];
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (at(tx, ty) !== 'r') continue; const X = tx * AT - camX, Y = ty * AT - camY;
      ctx.fillStyle = 'rgba(170,200,190,0.38)'; ctx.fillRect(X, Y, AT, AT);
      ctx.fillStyle = 'rgba(235,250,255,0.75)';
      for (let i = 0; i < 4; i++) {
        const s = Math.floor(st.t * 46 + hash2(tx, ty, i) * AT + i * 6) % AT, side = 2 + (hash2(tx, ty, i + 7) * 19 | 0);
        ctx.fillRect(X + (flow[0] ? (flow[0] > 0 ? s : AT - 1 - s) : side), Y + (flow[1] ? (flow[1] > 0 ? s : AT - 1 - s) : side), flow[0] ? 4 : 1, flow[1] ? 4 : 1);
      }
    }
    if (st.quick) drawQuick(st, at, camX, camY, wf); // 流沙、海市蜃樓的綠洲
    // 浮雲：凝成雲的時候是一塊軟綿綿的雲（快散的時候一閃一閃），散開的時候只剩一圈淡淡的虛線
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (at(tx, ty) !== ':') continue; const X = tx * AT - camX, Y = ty * AT - camY, ph = G.phaseT(st.t, tx, ty);
      if (ph < 2.6) { const warn = ph > 2.0, fade = ph < 0.25 ? ph / 0.25 : 1; ctx.globalAlpha = fade * (warn ? (Math.floor(st.t * 14) % 2 ? 0.45 : 0.95) : 1); ctx.drawImage(PHASE[(tx + ty) & 1], X, Y); ctx.globalAlpha = 1; }
      else { const k = (ph - 2.6) / 1.4; ctx.strokeStyle = `rgba(240,244,255,${0.16 + k * 0.3})`; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.strokeRect(X + 2.5, Y + 2.5, AT - 5, AT - 5); ctx.setLineDash([]); }
    }
    // 輸送帶：深色的皮帶、兩邊鐵軌，上面一排黃銅色的箭頭一直往前跑
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const c = at(tx, ty), bl = c && G.tiles[c] && G.tiles[c].belt; if (!bl) continue; const X = tx * AT - camX, Y = ty * AT - camY, hz = bl[0] !== 0;
      ctx.fillStyle = '#34323c'; ctx.fillRect(X, Y, AT, AT); ctx.fillStyle = '#26242c';
      for (let i = 0; i < 4; i++) { const s = ((st.t * 80 * K * (bl[0] + bl[1]) + i * 6) % AT + AT) % AT; if (hz) ctx.fillRect(X + s, Y + 3, 1, AT - 6); else ctx.fillRect(X + 3, Y + s, AT - 6, 1); }
      ctx.fillStyle = '#6e7080'; if (hz) { ctx.fillRect(X, Y, AT, 2); ctx.fillRect(X, Y + AT - 2, AT, 2); } else { ctx.fillRect(X, Y, 2, AT); ctx.fillRect(X + AT - 2, Y, 2, AT); }
      ctx.fillStyle = '#d8a83a'; const s = ((st.t * 80 * K + tx * 0 + ty * 0) % 12 + 12) % 12;
      for (let k = -1; k < 2; k++) {
        const o = k * 12 + s, cx = X + 12 + (hz ? bl[0] * (o - 6) : 0), cy = Y + 12 + (hz ? 0 : bl[1] * (o - 6));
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
      list.push({ y: by, img: o[0], x: bx - o[1], yy: by - o[2], sh: o[3] ? [bx, by, o[3], o[4]] : null });
    }
    for (const hs of M.houses) {
      const x = hs.x0 * AT - 6, y = (hs.y1 + 1) * AT - hs.img.height; if (x > camX + VW || x + hs.img.width < camX || y > camY + VH || (hs.y1 + 1) * AT < camY) continue;
      list.push({ y: (hs.y1 + 1) * AT - 2, img: hs.img, x, yy: y, sh: null });
    }
    for (const e of st.ents) {
      if (e.hidden) continue; // 還沒出現的寶箱（清房後才出現）
      const ex = A(e.x), ey = A(e.y);
      if (ex < camX - 40 || ex > camX + VW + 40 || ey < camY - 20 || ey > camY + VH + 60) continue;
      list.push({ y: e.type === 'fx' ? 1e9 : e.type === 'puddle' || e.type === 'wave' || e.type === 'trap' || e.type === 'plate' ? ey - 1e6 : ey, e, ex, ey }); // 毒水窪、震波、地刺機關貼在地上：最先畫
    }
    if (st.p && !opt.noPlayer) list.push({ y: A(st.p.y), e: st.p, player: true, ex: A(st.p.x), ey: A(st.p.y) });
    list.sort((a, b) => a.y - b.y);
    // 4. 影子先畫（全部在物件底下）
    for (const it of list) {
      let s = it.sh;
      if (it.e) { const t = it.e.type; if ((t === 'boss' && it.e.kind === 'demon') || t === 'dclone') s = (it.e.vis == null || it.e.vis > 0.3) ? [it.ex, it.ey, 16, 4] : null; else if (t === 'tsoldier') s = [it.ex, it.ey, 8, 2]; else if (t === 'block') s = [it.ex, it.ey + 1, 12, 3]; else if (t === 'bargate') s = [it.ex, it.ey + 1, 12, 2]; else if (t === 'mistghost') s = it.e.mist ? null : [it.ex, it.ey, 6, 2]; else if (t === 'cloudbeast') s = it.e.mist ? null : [it.ex, it.ey, 7, 2]; else if (t === 'boss' && it.e.kind === 'toad') s = it.e.vis > 0.2 ? [it.ex, it.ey, Math.max(10, Math.round(30 - (it.e.air || 0) * 0.12)), 6] : null; else if (t === 'frog') s = [it.ex, it.ey, 7, 2]; else if (t === 'mud') s = it.e.state === 'walk' ? [it.ex, it.ey, 10, 3] : null; else if (t === 'mudlet') s = [it.ex, it.ey, 6, 2]; else if (t === 'puppet') s = [it.ex, it.ey, 7, 2]; else if (t === 'xbow') s = [it.ex, it.ey, 10, 3]; else if (t === 'roller') s = [it.ex, it.ey, 9, 2]; else if (t === 'boss' && it.e.kind === 'mecha') s = it.e.state === 'prone' || it.e.dying ? [it.ex, it.ey - 14, 34, 9] : [it.ex, it.ey, 26, 6]; else if (t === 'shroom') s = [it.ex, it.ey, 8, 2]; else if (t === 'boss' && it.e.kind === 'drum') s = (it.e.vis == null || it.e.vis > 0.3) ? [it.ex, it.ey, 26, 6] : null; else if (t === 'guard') s = [it.ex, it.ey, 8, 2]; else if (t === 'tbird' || t === 'ballspark' || t === 'flag') s = [it.ex, it.ey, 4, 1]; else if (t === 'boss' && it.e.kind === 'queen') s = it.e.under || it.e.vis < 0.3 || it.e.state === 'erupt' ? null : [it.ex, it.ey, 28, 6]; else if (t === 'scorpion') s = [it.ex, it.ey, 9, 2]; else if (t === 'sandworm') s = it.e.under ? null : [it.ex, it.ey, 7, 2]; else if (t === 'vulture') s = [it.ex, it.ey, 6, 1]; else if (t === 'mirage') s = [it.ex, it.ey, 5, 2]; else if (t === 'sentry') s = [it.ex, it.ey, 14, 3]; else if (t === 'boss' && it.e.kind === 'general') s = it.e.vis > 0.3 ? [it.ex, it.ey, 22, 5] : null; else if (t === 'boss' && it.e.kind === 'wolf') s = it.e.under ? null : [it.ex, it.ey, 26, 5]; else if (t === 'boss' && it.e.kind === 'crow') s = [it.ex, it.ey, Math.max(8, Math.round(20 - (it.e.air || 0) * 0.18)), 4]; else if (t === 'boss') s = it.e.kind === 'catfish' ? (['stun', 'fly', 'hop'].includes(it.e.state) ? [it.ex, it.ey, 24, 5] : null) : it.e.vis > 0.2 ? [it.ex, it.ey, 20, 5] : null; else if (t === 'shoot' || t === 'bomb' || t === 'jelly') s = [it.ex, it.ey, 6, 2]; else if (t === 'kappa' || t === 'crab' || t === 'twister' || t === 'hopz' || t === 'salamander' || t === 'magma' || t === 'snowman' || t === 'snowwolf' || (t === 'zombie' && it.e.state !== 'down' && it.e.state !== 'rise') || t === 'skeleton' || (t === 'ghosthand' && !it.e.under)) s = [it.ex, it.ey, 8, 2]; else if (t === 'hopper' || (t === 'mole' && !it.e.under) || t === 'icecrystal') s = [it.ex, it.ey, 7, 2]; else if (t === 'bee' || t === 'firebat' || t === 'icebat') s = [it.ex, it.ey, 4, 1]; else if (it.player || t === 'npc' || t === 'archer') s = [it.ex, it.ey, 7, 2]; else if (t === 'ghost' || t === 'wisp' || t === 'lanternghost') s = [it.ex, it.ey, 5, 2]; else if (t === 'chest' || t === 'sign') s = [it.ex, it.ey, 9, 2]; else if (t === 'pot') s = [it.ex, it.ey, 7, 2]; else if (t === 'pick') s = [it.ex, it.ey, 3, 1]; }
      if (!s) continue; const im = shadow(s[2], s[3]); ctx.drawImage(im, s[0] - s[2] - camX, s[1] - s[3] - camY);
    }
    // 5. 依前後順序畫
    for (const it of list) {
      if (it.img) { ctx.drawImage(it.img, it.x - camX, it.yy - camY); continue; }
      const e = it.e, x = it.ex - camX, y = it.ey - camY;
      if (it.player) { const air = Math.round((st.p.air || 0) * K); if (air) drawCloud(x, y - air + 2, st.t); drawPlayer(st, x, y - air, camX, camY); continue; } // 飛雲履跳起來時：腳下一朵雲
      if (e.flash > 0 && Math.floor(e.flash * 30) % 2) continue;
      drawEnt(st, e, x, y);
      if (e.ice > 0 && !e.dead) drawFrozen(e, x, y); // 被寒冰珠凍住：包在一塊冰裡
    }
    // 6. 燈籠的光暈、飄落的粒子、定身符的藍光
    ctx.globalCompositeOperation = 'lighter';
    for (let ty = y0 - 1; ty <= y1 + 1; ty++) for (let tx = x0 - 1; tx <= x1 + 1; tx++) {
      const c = at(tx, ty); if (c === 'V') { const gx = tx * AT + 12 - camX, gy = ty * AT - 4 - camY, r = 22 + Math.sin(st.t * 9 + tx) * 2; const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r); g.addColorStop(0, 'rgba(255,170,80,0.42)'); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.fillRect(gx - r, gy - r, r * 2, r * 2); continue; } // 點著的燭台
      if (c !== 'L') continue; const gx = tx * AT + 15 - camX, gy = ty * AT + 2 - camY, r = 16 + Math.sin(st.t * 3 + tx) * 1.5;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r); g.addColorStop(0, 'rgba(255,150,70,0.35)'); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
    }
    // 障眼法的假石頭：偶爾閃過一道淡淡的紫光（仔細看才看得出來）
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (at(tx, ty) !== 'Q') continue; const ph = (st.t * 0.7 + hash2(tx, ty, 3)) % 1; if (ph > 0.12) continue;
      const k = Math.sin(ph / 0.12 * Math.PI), X = tx * AT + 12 - camX, Y = ty * AT + 8 - camY; ctx.fillStyle = `rgba(200,150,255,${0.5 * k})`; ctx.fillRect(X - 9, Y - 1, 18, 2); ctx.fillRect(X - 1, Y - 7, 2, 14);
    }
    if (lavaMap) { // 熔岩微微發光（一明一暗），也照亮岸邊一圈
      const pulse = 0.07 + Math.sin(st.t * 2.2) * 0.03;
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (at(tx, ty) !== 'l') continue; const X = tx * AT - camX, Y = ty * AT - camY;
        ctx.fillStyle = `rgba(255,120,40,${pulse})`; ctx.fillRect(X, Y, AT, AT);
        ctx.fillStyle = `rgba(255,100,30,${pulse * 0.8})`; // 岸邊：往外透出一點紅光
        if (at(tx - 1, ty) !== 'l') ctx.fillRect(X - 6, Y, 6, AT); if (at(tx + 1, ty) !== 'l') ctx.fillRect(X + AT, Y, 6, AT);
        if (at(tx, ty - 1) !== 'l') ctx.fillRect(X, Y - 6, AT, 6); if (at(tx, ty + 1) !== 'l') ctx.fillRect(X, Y + AT, AT, 6);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    particles(st, lavaMap ? 'ember' : theme === 'grave' || theme === 'tomb' ? 'spirit' : theme === 'snow' || theme === 'ice' ? 'snow' : theme === 'desert' ? 'sand' : theme === 'storm' ? 'rain' : theme === 'swamp' || theme === 'bog' ? 'spore' : theme === 'mech' || theme === 'works' ? 'ember' : theme === 'sky' || theme === 'heaven' ? 'gleam' : indoor ? 'dust' : st.map === 'forest' ? 'leaf' : 'petal', camX, camY);
    if (theme === 'storm') { ctx.fillStyle = 'rgba(16,20,44,0.22)'; ctx.fillRect(0, 0, VW, VH); } // 烏雲罩頂：整個畫面暗一點
    const gale = G.maps[st.map].gale; // 山口的狂風：一道道往下吹的白色氣流
    if (gale) { ctx.fillStyle = st.flags.windpearl ? 'rgba(230,240,255,0.25)' : 'rgba(230,240,255,0.55)'; for (let i = 0; i < 26; i++) { const gx = (gale.x0 * G.T + ((i * 53) % ((gale.x1 - gale.x0 + 1) * G.T))) * K - camX, len = 10 + (i % 4) * 5, span = (gale.y1 - gale.y0 + 2) * G.T * K, gy = gale.y0 * G.T * K - camY + ((st.t * (220 + (i % 5) * 30) + i * 41) % span); ctx.fillRect(gx | 0, gy | 0, 1, len); } }
    if (st.flash > 0) { ctx.fillStyle = `rgba(235,240,255,${Math.min(0.75, st.flash * 2.2)})`; ctx.fillRect(0, 0, VW, VH); } // 打雷時整個畫面一閃
    if (st.hurtFx > 0) { const a = Math.min(0.62, st.hurtFx * 1.7), g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.22, VW / 2, VH / 2, VW * 0.5); g.addColorStop(0, 'rgba(220,16,24,0)'); g.addColorStop(0.6, `rgba(220,16,24,${a * 0.45})`); g.addColorStop(1, `rgba(220,16,24,${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); } // 主角受傷：畫面四周泛紅
    if (st.map === 'forest') { // 迷霧竹林：幾團慢慢飄動的白霧
      for (let i = 0; i < 6; i++) {
        const t = st.t * (0.08 + i * 0.013), mx = ((i * 157 + t * 420 - camX * 0.6) % (VW + 240) + VW + 240) % (VW + 240) - 120, my = ((i * 97 + Math.sin(t + i) * 30 - camY * 0.6) % (VH + 160) + VH + 160) % (VH + 160) - 80, r = 90 + (i % 3) * 30;
        const g = ctx.createRadialGradient(mx, my, 0, mx, my, r); g.addColorStop(0, 'rgba(226,236,246,0.22)'); g.addColorStop(1, 'rgba(226,236,246,0)'); ctx.fillStyle = g; ctx.fillRect(mx - r, my - r, r * 2, r * 2);
      }
    }
    if (G.maps[st.map].fog) fog(st, G.maps[st.map].fog, camX, camY); // 幽影沼澤的濃霧
    if (G.maps[st.map].dark) darkness(st, G.maps[st.map].dark, at, camX, camY, x0, y0, x1, y1, lavaMap);
    if (st.freeze > 0) { ctx.fillStyle = 'rgba(120,160,255,0.16)'; ctx.fillRect(0, 0, VW, VH); }
    return buf;
  }

  // ───────────── 黑暗（荒墳坡的夜晚、古墓）─────────────
  // 先在另一張圖上鋪滿黑色，再把光源的地方「挖亮」，最後蓋到畫面上：主角身邊（有長明燈看得比較遠）、點著的燭台、燈籠、火球、燈籠鬼……
  const dbuf = G.mk(G.BW, G.BH), dctx = dbuf.getContext('2d'); dctx.setTransform(R, 0, 0, R, 0, 0); // 黑暗／濃霧也用 R 倍解析度，光暈的邊緣比較平滑
  function darkness(st, alpha, at, camX, camY, x0, y0, x1, y1, lavaMap) {
    const p = st.p, lamp = p && p.items.includes('lamp'), out = !G.maps[st.map].indoor;
    const fl = st.flare > 0 ? Math.min(1, st.flare / 0.6) : 0; // 長明燈的強光：整個畫面亮起來，最後 0.6 秒慢慢暗回去
    dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, VW, VH);
    dctx.fillStyle = `rgba(5,4,14,${alpha * (1 - fl * 0.8)})`; dctx.fillRect(0, 0, VW, VH);
    dctx.globalCompositeOperation = 'destination-out';
    const light = (x, y, r, k) => { r *= K; if (r <= 1 || k <= 0) return; const g = dctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(0.5, `rgba(0,0,0,${k * 0.8})`); g.addColorStop(1, 'rgba(0,0,0,0)'); dctx.fillStyle = g; dctx.fillRect(x - r, y - r, r * 2, r * 2); };
    if (p) light(Math.round(p.x * K) - camX, Math.round((p.y - 8) * K) - camY, (lamp ? 80 : 48) * (out ? 1.3 : 1) + Math.sin(st.t * 5) * 1.5, 1);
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
    if (p) { const X = Math.round(p.x * K) - camX, Y = Math.round((p.y - 8) * K) - camY, r = (md.fogR || 64) * K; const g = dctx.createRadialGradient(X, Y, r * 0.3, X, Y, r); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); dctx.fillStyle = g; dctx.fillRect(X - r, Y - r, r * 2, r * 2); }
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
  function palm(seed) {
    const a = new Art(30, 44), LF = ramp('#4a9a4a', 5, 0.4), TR = ramp('#9a6a3a', 4, 0.3);
    for (let y = 10; y < 44; y++) { const x = 15 + Math.round(Math.sin((y - 10) / 34 * 1.6) * (seed ? 4 : -4)); a.px(x, y, TR[(y & 3) ? 2 : 1]); a.px(x + 1, y, TR[1]); a.px(x - 1, y, TR[3]); }
    for (let k = 0; k < 6; k++) { const ang = Math.PI * (0.95 + k * 0.22) + (seed ? 0.1 : -0.1); for (let r = 0; r < 13; r++) { const x = 15 + Math.cos(ang) * r, y = 10 + Math.sin(ang) * r * 0.6 + r * r * 0.04; a.px(x, y, LF[r < 6 ? 3 : 2]); a.px(x, y + 1, LF[1]); } }
    return a.outline(0.3).canvas();
  }
  function drawQuick(st, at, camX, camY, wf) {
    for (const q of st.quick.comps) {
      if ((q.x1 + 1) * AT < camX - 30 || q.x0 * AT > camX + VW + 30 || (q.y1 + 1) * AT < camY - 40 || q.y0 * AT > camY + VH + 30) continue;
      const cx = Math.round(q.cx * K) - camX, cy = Math.round(q.cy * K) - camY, X0 = q.x0 * AT - camX, Y0 = q.y0 * AT - camY, Wd = (q.x1 - q.x0 + 1) * AT, Ht = (q.y1 - q.y0 + 1) * AT;
      for (const mir of [false, true]) {
        ctx.save(); ctx.beginPath(); let any = false;
        for (const [tx, ty] of q.cells) { const c = at(tx, ty), T0 = c && G.tiles[c]; if (!T0 || !T0.quick || !!T0.mirage !== mir) continue; ctx.rect(tx * AT - camX, ty * AT - camY, AT, AT); any = true; }
        if (!any) { ctx.restore(); continue; }
        ctx.clip();
        if (!mir) {
          ctx.fillStyle = 'rgba(120,76,32,0.22)'; ctx.fillRect(X0, Y0, Wd, Ht);
          const R = Math.hypot(Wd, Ht) * 0.6, spin = st.t * (q.vortex ? 1.7 : 1);
          for (let r = 5; r < R; r += 7) {
            const a0 = spin * (36 / (r + 8)) + r * 0.37;
            ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(84,52,22,0.34)';
            for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.72, 0, a0 + k * 2.094, a0 + k * 2.094 + 1.1); ctx.stroke(); }
            ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,232,180,0.3)';
            for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(cx, cy, r + 2, (r + 2) * 0.72, 0, a0 + k * 2.094 + 0.2, a0 + k * 2.094 + 0.9); ctx.stroke(); }
          }
          const rr = q.vortex ? 34 : 15, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, 'rgba(36,20,8,0.75)'); g.addColorStop(1, 'rgba(36,20,8,0)'); ctx.fillStyle = g; ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
        } else {
          ctx.globalAlpha = 0.7 + Math.sin(st.t * 2.3) * 0.12;
          for (const [tx, ty] of q.cells) ctx.drawImage(WATER[wf], (tx * AT) % 96, (ty * AT) % 96, AT, AT, tx * AT - camX, ty * AT - camY, AT, AT);
          ctx.fillStyle = 'rgba(255,255,255,0.3)'; for (let i = 0; i < Ht; i += 4) ctx.fillRect(X0 + Math.round(Math.sin(st.t * 4 + i * 0.7) * 6), Y0 + i, Wd, 1); // 熱氣讓水面一直晃
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        if (mir) { const k = 0.45 + Math.sin(st.t * 1.7) * 0.15; ctx.globalAlpha = k; for (const [ox, s] of [[-8, 0], [Wd - 20, 1]]) ctx.drawImage(once('palm' + s, () => palm(s)), X0 + ox + Math.round(Math.sin(st.t * 3 + s) * 2), Y0 - 30); ctx.globalAlpha = 1; } // 若隱若現的椰子樹
      }
    }
  }
  // 鑽在沙裡的東西（沙蟲、沙蠍女王）：地上一道隆起的沙浪，外面一圈圈往外散的沙紋；shake：快鑽出來了，沙浪抖動、沙粒往上噴
  function drawRipple(x, y, t, shake, s) {
    const j = shake ? Math.round(Math.sin(t * 50) * 1.5) : 0, rx = 12 * s, ry = 4 * s;
    for (let i = 0; i < 2; i++) { const u = (t * 1.6 + i * 0.5) % 1; ctx.strokeStyle = `rgba(110,74,36,${0.5 * (1 - u)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, rx + u * 10 * s, ry + u * 4 * s, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = 'rgba(110,76,40,0.45)'; ctx.beginPath(); ctx.ellipse(x + j, y + 1, rx + 2, ry + 1.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0bc80'; ctx.beginPath(); ctx.ellipse(x + j, y, rx, ry * 1.6, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4dca8'; ctx.fillRect(Math.round(x + j - rx * 0.5), Math.round(y - ry * 1.6 + 1), Math.round(rx * 0.6), 2);
    if (shake) { ctx.fillStyle = '#c8a060'; for (let i = 0; i < 6; i++) { const a = t * 9 + i * 1.05; ctx.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(y - 4 - Math.abs(Math.sin(a * 2)) * 6 * s), 2, 2); } }
  }
  function stars(x, y, t) { ctx.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; ctx.fillRect(Math.round(x + Math.cos(a) * 10), Math.round(y + Math.sin(a) * 3), 2, 2); } } // 頭昏眼花的小星星
  // 芭蕉扇搧出的風：幾道往前推的白色弧線，夾著被捲起來的沙粒
  function drawGust(e, x, y) {
    const k = Math.min(1, e.t / 0.65), w = 10 + k * 12;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(e.vy, e.vx));
    for (let i = 0; i < 3; i++) { const off = -i * 9 - (e.t * 60) % 9; ctx.strokeStyle = `rgba(240,250,255,${(0.85 - i * 0.22) * (1 - k * 0.5)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(off, 0, 4 + i, w - i * 2, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke(); }
    ctx.fillStyle = 'rgba(224,196,140,0.85)'; for (let i = 0; i < 7; i++) { const u = (e.t * 3 + i / 7) % 1; ctx.fillRect(Math.round(-u * 28), Math.round(Math.sin(i * 2.3 + e.t * 8) * w * 0.8), 2, 2); }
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
    if (!e.hit) { const k = Math.min(1, e.t / e.warn), on = Math.floor(st.t * (8 + k * 16)) % 2, r = (13 + (1 - k) * 8) * K; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,246,170,${on ? 0.4 + k * 0.5 : 0.18 + k * 0.3})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = `rgba(140,200,255,${0.12 + k * 0.25})`; ctx.beginPath(); ctx.ellipse(x, y, r * 0.55, r * 0.28, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; return; }
    const s = e.t - e.warn;
    if (s < 1.2) { ctx.fillStyle = `rgba(30,24,40,${0.45 * (1 - s / 1.2)})`; ctx.beginPath(); ctx.ellipse(x, y, 13, 5, 0, 0, Math.PI * 2); ctx.fill(); } // 焦痕
    if (s > 0.28) return;
    const pts = [[x, y]]; let px = x, py = y; while (py > -20) { py -= 14 + ((e.seed * 7 + pts.length * 13) % 9); px += (((e.seed * 31 + pts.length * 17) % 23) - 11) * 0.9; pts.push([px, py]); }
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, c] of [[7, `rgba(120,170,255,${0.5 * (1 - s / 0.28)})`], [3, `rgba(200,230,255,${1 - s / 0.28})`], [1.5, 'rgba(255,255,255,1)']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); ctx.stroke(); }
    const g = ctx.createRadialGradient(x, y, 0, x, y, 34); g.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - s / 0.28)})`); g.addColorStop(1, 'rgba(140,200,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 34, y - 34, 68, 68);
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
  function drawEnt(st, e, x, y) {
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
      case 'shot': if (e.kind === 'crescent' && e.hero === 1) { // 小龍女的光點：外面一圈青色光暈，後面拖兩顆漸淡的殘影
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
      case 'block': put(S.block, 12, 27); break;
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
      case 'pick': if (e.life > 2 || Math.floor(e.t * 10) % 2) { const im = S[e.kind]; put(im, G.iw(im) >> 1, G.ih(im) + Math.round(Math.abs(Math.sin(e.t * 5)) * 3)); } break;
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
    const hot = e.state === 'fan' && !e.fired ? 1.6 : e.state === 'reignite' ? 1.8 : 1, cy = by + 26, R = 30 * hot;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, cy, 0, x, cy, R); g.addColorStop(0, 'rgba(255,170,60,0.45)'); g.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = g; ctx.fillRect(x - R, cy - R, R * 2, R * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(im, bx, by);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) { const a = i * 0.63 + e.t * 2, u = (e.t * 1.6 + i * 0.37) % 1, r = 14 + (i % 3) * 5; ctx.fillStyle = u < 0.4 ? 'rgba(255,230,140,0.8)' : 'rgba(255,120,40,0.7)'; ctx.fillRect(Math.round(x + Math.cos(a) * r * 1.3), Math.round(cy + Math.sin(a) * r * 0.6 - u * 14), 2, 3); }
    ctx.globalCompositeOperation = 'source-over';
  }
  // 被寒冰珠凍住的妖怪：包在一塊半透明的冰裡
  function drawFrozen(e, x, y) {
    const w = 26, h = 28, X = x - 13, Y = y - 27; ctx.fillStyle = 'rgba(150,215,255,0.4)'; ctx.fillRect(X, Y, w, h);
    ctx.strokeStyle = 'rgba(232,250,255,0.9)'; ctx.lineWidth = 1; ctx.strokeRect(X + 0.5, Y + 0.5, w - 1, h - 1);
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (let k = 0; k < 8; k++) ctx.fillRect(X + 3 + k, Y + 12 - k, 1, 1); ctx.fillRect(X + 3, Y + 3, 3, 1);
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
    for (const [ox, oy, r] of [[0, 0, 7], [-7, 1, 5], [7, 1, 5], [-3, -3, 4], [4, -3, 4]]) { ctx.fillStyle = 'rgba(190,206,236,0.95)'; ctx.beginPath(); ctx.ellipse(x + ox, y + oy + 1, r + 1, r * 0.6 + 1, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(x + ox, y + oy, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  function drawFx(e, x, y) {
    const k = e.t / (e.life || 0.45);
    if (e.kind === 'smoke') { // 打中：一小團白煙往上冒、慢慢散開
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, r = 3 + k * 11, s = 4.5 + k * 6 - (i % 2) * 1.5; ctx.fillStyle = `rgba(255,255,255,${0.95 * (1 - k * k)})`; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7 - k * 10, s, 0, Math.PI * 2); ctx.fill(); }
      return;
    }
    if (e.kind === 'bloom') { // 打倒：先亮起一圈光環，接著散成四片花瓣，邊轉邊飄落
      if (k < 0.45) { const u = k / 0.45; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,246,200,${1 - u * 0.6})`; ctx.lineWidth = 3.5 - u * 1.5; ctx.beginPath(); ctx.ellipse(x, y, 4 + u * 16, (4 + u * 16) * 0.75, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; }
      if (k > 0.3) { const u = (k - 0.3) / 0.7;
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4 + u * 1.4, r = 14 + u * 16, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.75 + u * u * 10;
          ctx.save(); ctx.translate(px, py); ctx.rotate(a + u * 5); ctx.globalAlpha = 1 - u * u;
          ctx.fillStyle = '#ffb8d0'; ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 3.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff4f8'; ctx.beginPath(); ctx.ellipse(-1.6, -0.8, 2.8, 1.3, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore(); }
        ctx.globalAlpha = 1; }
      return;
    }
    if (e.kind === 'bubble') { ctx.strokeStyle = `rgba(190,240,110,${1 - k})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y - k * 14, 1.5 + k * 1.5, 0, Math.PI * 2); ctx.stroke(); return; } // 毒泡泡往上冒
    if (e.kind === 'spore') { for (let i = 0; i < 18; i++) { const a = i * 0.349 + 0.2, r = 6 + k * 44; ctx.fillStyle = i % 2 ? `rgba(200,240,110,${1 - k})` : `rgba(170,110,220,${0.9 * (1 - k)})`; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.7 - k * 6), 3, 3); } return; } // 毒孢子往外噴
    if (e.kind === 'mudsplat') { const cols = ['#6a5a48', '#3e342a', '#9a8a70']; for (let i = 0; i < 12; i++) { const a = i * 0.52 + 0.2, r = 3 + k * (14 + (i % 3) * 5); ctx.fillStyle = cols[i % 3]; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.6 - 8 * k + k * k * 20), 3, 3); } return; } // 泥巴噴開
    if (e.kind === 'purify') { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(170,235,255,${0.8 * (1 - k)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y, 4 + k * 12, 2 + k * 5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = `rgba(255,255,255,${1 - k})`; for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(x - 8 + i * 5), Math.round(y - 3 - k * 12 - (i % 2) * 4), 2, 2); ctx.globalCompositeOperation = 'source-over'; return; } // 淨化：一圈淡藍色的水光、白色的光點往上飄
    if (e.kind === 'zap') { ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const a = i * 1.05 + e.x, r = 4 + k * 14; ctx.strokeStyle = `rgba(${i & 1 ? '255,246,160' : '140,210,255'},${1 - k})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.5 + Math.sin(a * 3) * 3, y + Math.sin(a) * r * 0.5); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; } // 電花：往外劈啪散開
    if (e.kind === 'steam') { ctx.fillStyle = `rgba(235,235,240,${0.8 * (1 - k)})`; for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 3 + k * 10, s = Math.round(5 + k * 4); ctx.fillRect(Math.round(x + Math.cos(a) * r - s / 2), Math.round(y - k * 22 - (i % 3) * 4 - s / 2), s, s); } return; }
    if (e.kind === 'mirror') { // 照妖鏡：一圈金白色的光往外擴散
      const r = 8 + e.t / 0.45 * 90; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,236,170,${0.9 * (1 - k)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(200,160,255,${0.6 * (1 - k)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, r * 0.8, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; return;
    }
    if (e.kind === 'flare') { // 長明燈的強光：一大圈暖白色的光往外擴散
      const r = 10 + k * 140; ctx.globalCompositeOperation = 'lighter';
      if (k < 0.6) { const g = ctx.createRadialGradient(x, y, 0, x, y, 60); g.addColorStop(0, `rgba(255,250,220,${0.7 * (1 - k / 0.6)})`); g.addColorStop(1, 'rgba(255,220,140,0)'); ctx.fillStyle = g; ctx.fillRect(x - 60, y - 60, 120, 120); }
      ctx.strokeStyle = `rgba(255,240,190,${0.9 * (1 - k)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; return;
    }
    if (e.kind === 'burn') { ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const u = (k + i / 9) % 1; ctx.fillStyle = u < 0.4 ? `rgba(255,230,140,${1 - k})` : `rgba(255,110,40,${0.9 * (1 - k)})`; ctx.fillRect(Math.round(x - 12 + i * 3 + Math.sin(i * 2 + k * 9) * 2), Math.round(y - u * 26), 3, 4); } ctx.globalCompositeOperation = 'source-over'; return; } // 殭屍被火燒掉
    if (e.kind === 'sand') { const cols = ['#f0d8a0', '#c8a060', '#fff0c8']; ctx.globalAlpha = 1 - k; for (let i = 0; i < 11; i++) { const a = i * 0.57, r = 4 + k * (16 + (i % 3) * 5); ctx.fillStyle = cols[i % 3]; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.6 - k * 10), 3, 2); } ctx.globalAlpha = 1; return; } // 沙子揚起來（沙堆被吹開、沙蟲鑽出來）
    if (e.kind === 'shimmer') { ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) { const r = 4 + k * (14 + i * 6); ctx.strokeStyle = `rgba(255,${170 + i * 30},${150 + i * 30},${0.75 * (1 - k)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y - i * 5, r, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; return; } // 蜃影的假分身消失
    if (e.kind === 'frost') { ctx.fillStyle = `rgba(235,250,255,${1 - k})`; for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 2 + k * 9; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.6), 2, 2); } return; } // 水面結冰時冒出的冰花
    if (e.kind === 'icebreak') { const cols = ['#e8f8ff', '#9ad8f4', '#5ab0e0']; for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, r = 3 + k * (12 + (i % 3) * 4); ctx.fillStyle = cols[i % 3]; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.6 - 6 * k + k * k * 18), 3, 2); } return; } // 冰塊、冰甲碎掉
    if (e.kind === 'puff') { ctx.fillStyle = `rgba(255,255,255,${1 - k})`; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5, r = 4 + k * 14, s = Math.max(1, 7 - k * 6) | 0; ctx.fillRect(Math.round(x + Math.cos(a) * r - s / 2), Math.round(y + Math.sin(a) * r - s / 2 - k * 9), s, s); } }
    else if (e.kind === 'shard') { // 罐子碎片：藍白色的碎片往外噴，再往下掉
      const cols = ['#3a72c8', '#e8eef8', '#2a4c90', '#7aa4e0'];
      for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, r = 3 + k * (12 + (i % 3) * 4); ctx.fillStyle = cols[i % 4]; ctx.globalAlpha = 1 - k * 0.6; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.7 + k * k * 16), i % 2 ? 3 : 2, 2); }
      ctx.globalAlpha = 1;
    }
    else if (e.kind === 'boom') { // 爆炸：白黃色的火球很快縮小，外面一圈橘色火環往外擴散，再冒出灰煙
      const r = 8 + k * 34;
      ctx.globalCompositeOperation = 'lighter';
      if (k < 0.5) { const g = ctx.createRadialGradient(x, y, 0, x, y, 30 * (1 - k)); g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(0.5, 'rgba(255,200,80,0.9)'); g.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = g; ctx.fillRect(x - 32, y - 32, 64, 64); }
      ctx.strokeStyle = `rgba(255,140,40,${(1 - k) * 0.9})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y + 4, r, r * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(90,86,96,${0.7 * (1 - k)})`; for (let i = 0; i < 7; i++) { const a = i * 0.9, rr = 6 + k * 22, s = Math.round(9 - k * 4); ctx.fillRect(Math.round(x + Math.cos(a) * rr - s / 2), Math.round(y + Math.sin(a) * rr * 0.6 - k * 14 - s / 2), s, s); }
    }
    else if (e.kind === 'splash') { // 水花：白色水滴往上噴再落下，加一圈往外擴散的漣漪
      ctx.strokeStyle = `rgba(220,245,255,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + 4, 8 + k * 20, 3 + k * 7, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(235,250,255,${1 - k * 0.7})`; for (let i = 0; i < 10; i++) { const a = -Math.PI * (0.1 + 0.8 * i / 9), r = 4 + k * 18; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 1.3 + k * k * 26), 3, 3); }
    }
    else if (e.kind === 'rubble') { const cols = ['#a89a80', '#6a5e4c', '#c8bca0', '#5a3c22']; for (let i = 0; i < 10; i++) { const a = i * 0.63 + 0.2, r = 3 + k * (14 + (i % 3) * 5); ctx.fillStyle = cols[i % 4]; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.6 - 10 * k + k * k * 22), i % 2 ? 3 : 2, 2); } }
    else if (e.kind === 'spark') { ctx.fillStyle = '#fff6c0'; for (let i = 0; i < 8; i++) { const a = i * 0.785, r = 3 + k * 15; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 2, 2); } }
    else { const cols = ['#4c9a48', '#7cc060', '#2f6a34']; for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 3 + k * 18; ctx.fillStyle = cols[i % 3]; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r + k * k * 12), 3, 2); } }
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
    if (c > 0) ctx.globalAlpha = c < 1 && Math.floor(c * 10) % 2 ? 0.7 : 0.32; drawPlayer0(st, x, y + s, camX, camY); ctx.globalAlpha = 1;
    if (s) { ctx.restore(); ctx.fillStyle = '#9a7448'; ctx.beginPath(); ctx.ellipse(x, y + 2, 13, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#c8a060'; for (let i = 0; i < 5; i++) { const a = st.t * 6 + i * 1.26; ctx.fillRect(Math.round(x + Math.cos(a) * 12), Math.round(y + 1 + Math.sin(a) * 3), 2, 2); } }
    if (st.p.dash) { const w = G.spr.itemWheel; for (const s of [-1, 1]) { ctx.save(); ctx.translate(x + s * 6, y - 2); ctx.rotate(st.t * 24 * s); ctx.drawImage(w, -8, -8); ctx.restore(); } } // 風火輪：衝刺時腳下兩個轉動的火輪
  }
  function drawPlayer0(st, x, y, camX, camY) {
    const p = st.p; if (p.inv > 0 && Math.floor(p.inv * 14) % 2) return;
    const D = DIRS[p.dir], atk = p.atk > 0 || !!p.pole, f = atk ? 4 : (p.walk ? Math.floor(p.walk) % 4 : 0), im = G.spr.hero[p.hero][p.dir][f], [ax, ay] = G.spr.heroAnchor;
    // 集氣：小龍女的光點拿在手前方；悟空把棍子往面向的方向伸出去拿著，光點在棍尖。面向上時都畫在身體後面
    const charging = p.chg && p.atk <= 0;
    const hx = x + D[0] * 4 + (D[1] ? (p.dir === 0 ? -8 : 8) : 0), hy = y - (p.dir === 1 ? 13 : 11), // 武器從攻擊影格的手的位置伸出去（面向上時手舉到右上）
      len = p.hero === 0 ? 22 : 18;
    const weapon = () => {
      if (p.pole) { // 伸縮棍：紅色棍身、兩端金箍，伸得很長
        const L = Math.round((8 + p.pole.len) * K);
        for (let i = 0; i < L; i++) {
          const px = hx + D[0] * i, py = hy + D[1] * i;
          ctx.fillStyle = i < 4 || i > L - 5 ? '#ffd23a' : (i & 3) === 0 ? '#e85a3a' : '#c8302a';
          ctx.fillRect(px - (D[1] ? 1 : 0), py - (D[0] ? 1 : 0), D[0] ? 1 : 3, D[1] ? 1 : 3); ctx.fillStyle = 'rgba(20,10,30,0.5)'; ctx.fillRect(px + (D[1] ? 2 : 0), py + (D[0] ? 2 : 0), 1, 1);
        }
        ctx.fillStyle = '#fff6c0'; ctx.fillRect(hx + D[0] * L - 2, hy + D[1] * L - 2, 4, 4);
        return;
      }
      if (!atk && !(charging && p.hero === 0)) return;
      for (let i = 0; i < len; i++) {
        const px = hx + D[0] * i, py = hy + D[1] * i;
        ctx.fillStyle = p.hero === 0 ? (i > len - 4 || i < 3 ? '#ffd23a' : '#c8302a') : (i < 5 ? '#ffd23a' : i === len - 1 ? '#ffffff' : '#d8e4f0');
        ctx.fillRect(px, py, D[0] ? 1 : 2, D[1] ? 1 : 2); ctx.fillStyle = 'rgba(20,10,30,0.5)'; ctx.fillRect(px + (D[1] ? 2 : 0), py + (D[0] ? 2 : 0), D[0] ? 1 : 1, D[1] ? 1 : 1);
      }
    };
    // 旋轉斬：月牙繞身一圈（逆時針），角色跟著轉向
    let wA = null, show = st.hold ? 0 : p.dir; // 舉起寶物時面向畫面
    if (p.whirl > 0) { wA = p.whirlA - (1 - p.whirl / p.whirlMax) * Math.PI * 2; const q = ((Math.round(wA / (Math.PI / 2)) % 4) + 4) % 4; show = [3, 0, 2, 1][q]; }
    const im2 = G.spr.hero[p.hero][show][wA === null ? f : 4];
    const glow = () => {
      if (!charging || p.chargeK <= 0.15) return;
      const g = GLOW[p.hero][p.chargeK >= 1 ? 1 : 0][Math.floor(st.t * 20) % 2];
      if (p.hero === 0) ctx.drawImage(g, hx + D[0] * (len + 1) + (D[1] ? 1 : 0) - 7, hy + D[1] * (len + 1) + (D[0] ? 1 : 0) - 7);
      else { const o = [[3, -7], [-3, -20], [-12, -12], [12, -12]][p.dir]; ctx.drawImage(g, x + o[0] - 7, y + o[1] - 7); }
    };
    if (p.dir === 1) { weapon(); glow(); }
    ctx.drawImage(im2, x - ax, y - ay);
    if (p.dir !== 1) { weapon(); glow(); }
    if (wA !== null) {
      const C = CRESCENT[p.hero], idx = ((Math.round(wA / (Math.PI * 2) * 16) % 16) + 16) % 16, prev = (idx + 1) % 16;
      ctx.globalAlpha = 0.35; ctx.drawImage(C[prev], x - 32, y - 14 - 32); ctx.globalAlpha = 1;
      ctx.drawImage(C[idx], x - 32, y - 14 - 32);
    }
    if (p.atk > 0.12) ctx.drawImage(SLASH[p.dir], x + D[0] * 20 - 20, y - 11 + D[1] * 20 - 20);
    if (p.spin > 0) { const d = Math.floor(p.spin * 25) % 4, o = [0, 3, 1, 2]; for (let i = 0; i < 2; i++) { const dd = o[(d + i * 2) % 4], E = DIRS[dd]; ctx.drawImage(SLASH[dd], x + E[0] * 25 - 20, y - 11 + E[1] * 25 - 20); } }
    if (st.hold && G.spr[st.hold]) { // 打開寶箱：把拿到的東西高高舉過頭頂，後面一圈光
      const im = G.spr[st.hold], hx = x - (G.iw(im) >> 1), hy = y - 40 - G.ih(im), r = 13 + Math.sin(st.t * 6) * 1.5;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, hy + G.ih(im) / 2, 0, x, hy + G.ih(im) / 2, r); g.addColorStop(0, 'rgba(255,230,140,0.55)'); g.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, hy + G.ih(im) / 2 - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(im, hx, hy);
    }
    const fi = st.fishing;
    if (fi && fi.phase === 'caught') { const fim = G.fishImg(fi.fish); ctx.drawImage(fim, x - (fim.width >> 1), y - 50 + Math.round(Math.sin(st.t * 4))); }
    else if (fi) {
      const tx = x + D[0] * 16 + (D[1] ? 8 : 0), ty = y - 28 + (D[1] > 0 ? 4 : 0);
      line(x + D[0] * 4 + (D[1] ? 6 : 0), y - 11, tx, ty, '#c9a24a');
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
  G.world = { draw, buf, drawPearl, icon };
})();
