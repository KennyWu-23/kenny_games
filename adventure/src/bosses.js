// 魔王的精緻像素圖（2 倍密度）：和妖怪同一套畫法（佔位字元畫形狀 → tone() 上明暗 → 描邊）。
// 每張圖在畫面上的大小（美術單位）和舊圖一樣，所以 world.js 的錨點不用改；這裡直接覆蓋 G.spr 裡的舊圖。
(function () {
  const { blank, get, set, ell, tri, spans, line, path, stamp, tone, mats, render } = G.hdkit;
  const BASE = { ink: ['#1e1020', 1], wht: ['#ffffff', 1] };
  // 畫一張 w×h（像素）的圖：draw(g, M) 在格子上作畫，M 是各材質的色階（字元）
  function sprite(w, h, pal, draw) { const { pal: P, M } = mats(Object.assign({}, BASE, pal)); const g = blank(w, h); draw(g, M); return render(g, P); }
  const pair = (g, cx, dx, cy, rx, ry, c) => { ell(g, cx - dx, cy, rx, ry, c); ell(g, cx + dx, cy, rx, ry, c); };
  const clear = (g, test) => { for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) if (test(x, y)) g[y][x] = '.'; };
  const S = G.spr;


  // ═════ 青竹妖、鯰魚精、火鴉、冰狼王 ═════
  {
    const hs = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    // 一片細長的葉子／羽毛：從根部 (x0,y0) 往 ang 方向長 len，寬 w 往尖端收細；bend＞0 時尖端往下垂
    //   col(t, k)：t＝從根到尖 0～1，k＝0 暗側邊、1 暗側、2 中脈、3 亮側（朝上或朝左那一側）
    function blade(g, x0, y0, ang, len, w, col, bend) {
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      for (let t = 0; t <= len; t += 0.4) {
        const u = t / len, x = x0 + Math.cos(ang) * t, y = y0 + Math.sin(ang) * t + (bend || 0) * t * t / len, ww = w * Math.pow(1 - u, 0.8) + 0.35;
        for (let s = -ww; s <= ww; s += 0.4) {
          const lit = Math.abs(ny) > 0.25 ? s * ny < 0 : -s * nx < 0, k = Math.abs(s) < 0.55 ? 2 : lit ? 3 : Math.abs(s) > ww - 0.7 ? 0 : 1;
          set(g, Math.round(x + nx * s), Math.round(y + ny * s), col(u, k));
        }
      }
    }
    // 往上尖的冰晶：左半亮、右半暗，中線一道白光
    function crystal(g, x, base, h, w, R) {
      for (let j = 0; j <= h; j++) { const half = w / 2 * Math.min(1, (h - j) / (h * 0.55)); for (let i = -Math.ceil(half); i <= Math.ceil(half); i++) { if (Math.abs(i + 0.5) > half + 0.2) continue; set(g, x + i, base - j, i === 0 && j > 2 ? R[R.length - 1] : i < 0 ? R[R.length - 2] : i === 1 ? R[1] : R[2]); } }
    }
    // 一團往上竄的火焰：外紅、中橘、內黃、芯白；lean＝火尖往旁邊歪
    function flame(g, cx, by, h, w, M, lean) {
      const lay3 = (hh, ww, c) => { for (let j = 0; j <= hh; j++) { const t = j / hh, hw = ww * (t < 0.3 ? Math.sqrt(t / 0.3) * 0.85 + 0.15 : Math.pow((1 - t) / 0.7, 0.9)), ox = (lean || 0) * t * t; for (let i = -Math.ceil(hw); i <= Math.ceil(hw); i++) if (Math.abs(i + 0.5) <= hw + 0.3) set(g, Math.round(cx + ox + i), by - j, c); } };
      lay3(h, w, M.flame[0]); lay3(h * 0.78, w * 0.72, M.flame[1]); lay3(h * 0.55, w * 0.46, M.flame[2]); lay3(h * 0.3, w * 0.24, M.flame[3]);
    }

    // ── 青竹妖 96x132（兩格：竹葉手臂上舉／下擺）──
    // 粗竹竿身體一節一節（圓柱受光：左亮右暗、竹節凸起一圈），上半段一張生氣的臉，頭頂一大叢竹葉，兩側竹葉手臂，底下土堆和竹根
    S.bossBamboo = [0, 1].map(f => sprite(96, 132, { bam: ['#5aa83a', 6, 0.44], leaf: ['#3e8a34', 5, 0.42], leafL: ['#7cc850', 5, 0.38], dirt: ['#7a5634', 5, 0.36], root: ['#c8b070', 3, 0.3], brow: ['#1a2a14', 1], eyeW: ['#fff6d8', 1], eyeR: ['#e8302a', 2, 0.3], teeth: ['#f4f4e8', 1], mouth: ['#3a0e14', 1] }, (g, M) => {
      const leafCol = R => (u, k) => R[Math.min(R.length - 1, [0, 1, 3, 3][k] + (u > 0.75 && k === 3 ? 1 : 0))];
      // 頭頂竹葉：後層暗、前層亮
      for (const [x, y, a, l] of [[48, 30, -2.65, 32], [48, 30, -0.5, 32], [44, 26, -2.05, 28], [52, 26, -1.1, 28], [48, 22, -1.57, 24]]) blade(g, x, y, a, l, 4.2, leafCol(M.leaf), 0.25);
      for (const [x, y, a, l] of [[46, 32, -2.95, 26], [50, 32, -0.2, 26], [48, 28, -1.9, 22], [48, 28, -1.25, 22]]) blade(g, x, y, a, l, 3.6, leafCol(M.leafL), 0.3);
      // 底下的土堆（先畫，竹竿蓋在上面）
      ell(g, 48, 125, 40, 7, '@'); tone(g, '@', M.dirt, 3, { pat: (x, y) => hs(x >> 1, y >> 1, 5) < 0.12, patK: -1 });
      for (const [x, y] of [[14, 124], [30, 127], [70, 128], [82, 123], [58, 126]]) { set(g, x, y, M.dirt[4]); set(g, x + 1, y, M.dirt[4]); set(g, x, y + 1, M.dirt[1]); }
      // 竹根：從竹竿底部往兩側鑽進土裡
      for (const s of [-1, 1]) { path(g, [[48 + s * 20, 114], [48 + s * 28, 119], [48 + s * 34, 123]], 2.6, 1.2, M.root[1]); path(g, [[48 + s * 16, 116], [48 + s * 20, 122]], 2, 1, M.root[0]); line(g, 48 + s * 21, 114, 48 + s * 27, 118, M.root[2]); }
      // 竹竿：圓柱明暗，每 22 點一圈竹節（凸起、上緣暗、下緣亮），竹皮上淡淡的直紋
      for (let y = 30; y <= 121; y++) {
        const node = (y - 30) % 22, bulge = node <= 2 ? 1 : 0, x0 = 26 - bulge, x1 = 69 + bulge;
        for (let x = x0; x <= x1; x++) {
          const u = (x - x0) / (x1 - x0); let v = 0.74 - u * 0.62 + (u > 0.12 && u < 0.3 ? 0.16 : 0);
          if (node === 0 || node === 1) v -= 0.34; else if (node === 2 || node === 3) v += 0.2;
          if (node > 3 && (x * 7 + 3) % 11 === 0 && hs(x, y >> 3, 9) < 0.6) v -= 0.1;
          set(g, x, y, M.bam[Math.max(0, Math.min(5, Math.round(v * 5)))]);
        }
      }
      // 竹節上冒出的小枝和兩片小葉
      for (const [x, y, s] of [[69, 96, 1], [26, 74, -1]]) { line(g, x, y, x + s * 6, y - 4, M.bam[2], 2); blade(g, x + s * 6, y - 4, s > 0 ? -0.5 : -2.64, 10, 2.2, leafCol(M.leafL), 0.3); }
      // 竹葉手臂（第 1 格往上舉、第 2 格往下擺）
      const arm = f ? 0.35 : -0.25;
      blade(g, 26, 68, Math.PI + 0.35 + arm, 30, 5.6, leafCol(M.leaf), 0.25); blade(g, 69, 68, -0.35 - arm, 30, 5.6, leafCol(M.leaf), 0.25);
      blade(g, 26, 72, Math.PI + 0.62 + arm, 22, 4.2, leafCol(M.leafL), 0.3); blade(g, 69, 72, -0.62 - arm, 22, 4.2, leafCol(M.leafL), 0.3);
      // 臉：斜斜的粗眉、白眼紅瞳、鋸齒狀的嘴（露出尖牙）
      for (let i = 0; i < 13; i++) { const y = 43 + (i >> 1); line(g, 31 + i, y, 31 + i, y + 3, M.brow[0]); line(g, 64 - i, y, 64 - i, y + 3, M.brow[0]); }
      for (const [ex, px] of [[34, 39], [52, 53]]) {
        ell(g, ex + 5, 56, 5.6, 4.4, M.eyeW[0]); ell(g, px + 2, 57, 2.4, 3, M.eyeR[0]); set(g, px + 1, 55, M.eyeR[1]); set(g, px + 2, 55, M.wht[0]); set(g, px + 1, 56, M.wht[0]);
        line(g, ex, 52, ex + 10, 52, M.brow[0]);
      }
      // 鋸齒嘴：上下兩排尖牙交錯
      spans(g, 67, 74, y => [33 + (y - 67) * 0.3, 62 - (y - 67) * 0.3], M.mouth[0]);
      for (let x = 34; x <= 60; x += 4) { tri(g, [x, 67], [x + 3, 67], [x + 1.5, 71], M.teeth[0]); if (x < 58) tri(g, [x + 2, 74], [x + 5, 74], [x + 3.5, 70.5], M.teeth[0]); }
      line(g, 33, 66, 62, 66, M.brow[0]); line(g, 34, 75, 61, 75, M.brow[0]);
    }));

    // ── 鯰魚大王 ──
    const CATP = { cf: ['#5e6a4a', 6, 0.44], belly: ['#c8c090', 4, 0.3], gold: ['#e8b830', 4, 0.42], gem: ['#e8402f', 2, 0.3], eyeW: ['#f8f0c0', 2, 0.2], mouth: ['#4a1020', 3, 0.3], tongue: ['#d86080', 3, 0.3] };
    const spots = (x, y) => { for (const [sx, sy, r] of [[44, 24, 4], [80, 20, 5], [62, 16, 3], [30, 36, 3.5], [96, 34, 3.5], [72, 30, 2.5], [52, 34, 2.5]]) if ((x - sx) ** 2 + (y - sy) ** 2 < r * r) return true; return false; };
    const crown = (g, M, cx, top) => { // 頭頂的小金冠：五個尖角，中間一顆紅寶石
      spans(g, top + 6, top + 9, () => [cx - 13, cx + 12], '%'); for (const dx of [-13, -7, -1, 5, 11]) tri(g, [cx + dx, top + 7], [cx + dx + 2, top + 7], [cx + dx + 1, top + (dx === -1 ? -1 : 2)], '%');
      tone(g, '%', M.gold, 2); line(g, cx - 12, top + 8, cx + 11, top + 8, M.gold[1]); ell(g, cx, top + 4, 1.8, 1.8, M.gem[0]); set(g, cx - 1, top + 3, M.gem[1]);
    };
    // 浮出水面的頭 128x80（[0] 閉嘴、[1] 張大嘴吸氣）：寬扁的深橄欖色頭、身上深色斑點、眼睛長在兩側上方、兩條長長的鬍鬚
    S.catHead = [0, 1].map(open => sprite(128, 80, CATP, (g, M) => {
      for (const s of [-1, 1]) { // 鬍鬚：從嘴角往外彎、往下垂，越尾越細
        const pts = []; for (let t = 0; t <= 26; t += 2) pts.push([64 + s * (28 + t * 2), 51 + Math.sin(t / 26 * 3.4) * 13 + t * 0.3]);
        path(g, pts, 2.2, 0.8, (x, y, t) => t > 0.75 ? M.cf[3] : y % 3 === 0 ? M.cf[2] : M.cf[1]);
      }
      ell(g, 64, 48, 41, 27, '@'); tone(g, '@', M.cf, 3, { shine: (x, y) => (x - 46) ** 2 / 2 + (y - 32) ** 2 < 50, pat: spots, patK: -1 });
      ell(g, 64, 60, 30, 12, '^', (x, y) => y >= 56 && M.cf.includes(get(g, x, y))); tone(g, '^', M.belly, 2); // 下巴（淺色）
      for (const s of [-1, 1]) { // 凸出的眼睛
        ell(g, 64 + s * 24, 31, 8, 7, M.cf[2]); ell(g, 64 + s * 24, 31, 6.4, 5.6, M.eyeW[0]); ell(g, 64 + s * 24 - 1, 30, 5, 4, M.eyeW[1]);
        ell(g, 64 + s * 24 + s, 32, 2.6, 3.2, M.ink[0]); set(g, 64 + s * 24 - 1, 30, M.wht[0]); set(g, 64 + s * 24, 30, M.wht[0]);
      }
      if (open) { // 張大嘴：深紅色的嘴洞、粉紅舌頭、上緣一排小牙
        ell(g, 64, 56, 21, 13.5, M.mouth[0]); ell(g, 64, 54, 17, 9, M.mouth[1], (x, y) => y < 56); ell(g, 64, 63, 12, 5, '$'); tone(g, '$', M.tongue, 2);
        for (let x = 47; x <= 81; x += 5) tri(g, [x, 44], [x + 3, 44], [x + 1.5, 47], M.wht[0]);
        path(g, [[44, 50], [52, 44], [64, 42.5], [76, 44], [84, 50]], 1.2, 1.2, M.cf[1]);
      } else { // 閉嘴：寬寬的一條嘴縫，嘴角微微往下
        for (let x = 37; x <= 91; x++) { const y = Math.round(54 + Math.abs(x - 64) * 0.13 - (Math.abs(x - 64) > 22 ? (Math.abs(x - 64) - 22) * 0.4 : 0) * -1); set(g, x, y, M.mouth[0]); if (Math.abs(x - 64) < 20) set(g, x, y + 1, M.cf[1]); }
      }
      crown(g, M, 64, 10);
    }));
    // 被炸翻肚、躺在岸上暈倒的鯰魚大王 144x68（兩格：尾巴往上拍／往下拍）
    S.catBelly = [0, 1].map(f => sprite(144, 68, CATP, (g, M) => {
      const tail = []; for (let t = 0; t <= 14; t++) tail.push([122 + t * 1.2, 44 + (f ? -t * 1.0 : t * 0.6)]);
      path(g, tail, 8, 3, '@'); tri(g, [134, 44 + (f ? -12 : 7)], [142, 44 + (f ? -22 : 2)], [142, 44 + (f ? -6 : 16)], '@'); // 尾巴和尾鰭
      ell(g, 68, 40, 55, 21, '@'); tone(g, '@', M.cf, 3, { pat: (x, y) => y > 44 && spots(x - 4, y - 16), patK: -1 }); // 身體（側面）
      ell(g, 68, 30, 49, 11, '^', (x, y) => y <= 31 && M.cf.includes(get(g, x, y))); tone(g, '^', M.belly, 3, { shine: (x, y) => x > 40 && x < 70 && y < 26 }); // 朝上的白肚皮
      for (let x = 30; x <= 104; x += 9) line(g, x, 24, x + 2, 30, M.belly[1]); // 肚皮上的橫紋
      for (const [x, y] of [[60, 53], [84, 55], [100, 51]]) tri(g, [x, y], [x + 8, y], [x + 5, y + 6], M.cf[1]); // 小魚鰭
      for (let y = 30; y <= 56; y++) { const x = Math.round(40 + Math.sin((y - 30) / 26 * Math.PI) * 4); if (M.cf.includes(get(g, x, y))) { set(g, x, y, M.cf[0]); set(g, x + 1, y, M.cf[4]); } } // 鰓蓋的弧線，分出頭和身體
      for (const [s, l] of [[0, 18], [1, 14]]) { const pts = []; for (let t = 0; t <= l; t++) pts.push([16 - s * 3 - t * 0.55, 50 + t * 0.8 + Math.sin(t / l * 3) * 2]); path(g, pts, 2.4, 0.9, (x, y, t) => t > 0.7 ? M.cf[3] : M.cf[1]); } // 垂下來的鬍鬚
      for (let k = 0; k <= 6; k++) { set(g, 20 + k, 34 + k, M.ink[0]); set(g, 26 - k, 34 + k, M.ink[0]); set(g, 21 + k, 34 + k, M.ink[0]); set(g, 25 - k, 34 + k, M.ink[0]); } // 大大的×眼
      spans(g, 46, 49, y => [8 + (y - 46), 22 - (y - 46) * 2], M.mouth[0]); line(g, 8, 45, 23, 45, M.cf[1]); // 半開的嘴
      // 歪掉的小金冠
      { const t = blank(30, 14); crown(t, M, 15, 2); for (let y = 0; y < 14; y++) for (let x = 0; x < 30; x++) if (t[y][x] !== '.') set(g, 10 + x, 14 + y + Math.round((15 - x) * 0.25), t[y][x]); }
    }));

    // ── 火鴉王 120x96（兩格：翅膀上揚／下壓）──
    // 黑紅色的大烏鴉、頭頂一叢火焰冠、紅眼、金喙、三隻金色的腳爪；翅膀一片片羽毛扇形張開，尖端燒成紅色
    const CROWP = { ck: ['#3a2836', 6, 0.44], red: ['#c8302a', 5, 0.44], chest: ['#8a3a2a', 4, 0.32], gold: ['#e8b830', 4, 0.42], eye: ['#ff3a2a', 2, 0.4], flame: ['#e83a1a', 1], flame2: ['#ff8a1c', 1], flame3: ['#ffd84a', 1], flame4: ['#fff6c8', 1] };
    const fl = M => ({ flame: [M.flame[0], M.flame2[0], M.flame3[0], M.flame4[0]] });
    S.crow = [0, 1].map(f => sprite(120, 96, CROWP, (g, M) => {
      const cx = 60;
      for (const s of [-1, 1]) { // 翅膀：七片飛羽疊成扇形（下面的先畫），根部蓋一層覆羽
        for (let i = 6; i >= 0; i--) {
          const th = (f ? 0.15 : 0.95) - i * 0.16, L = 44 - i * 2.4, ang = s > 0 ? -th : Math.PI + th;
          blade(g, cx + s * 14, 44, ang, L, 6.4, (u, k) => u > 0.72 ? M.red[[1, 2, 3, 4][k]] : M.ck[Math.min(5, [0, 2, 3, 4][k] - (u < 0.2 ? 1 : 0))], 0);
        }
        const mid = (f ? 0.15 : 0.95) - 3 * 0.16, ma = s > 0 ? -mid : Math.PI + mid;
        path(g, [[cx + s * 14, 44], [cx + s * 14 + Math.cos(ma) * 18, 44 + Math.sin(ma) * 18]], 8, 4.5, '!'); tone(g, '!', M.ck, 3, { pat: (x, y) => (x + y * 2) % 7 === 0, patK: -1 });
      }
      for (const i of [-1, 1, 0]) blade(g, cx + i * 5, 66, Math.PI / 2 - i * 0.3, 22, 3.6, (u, k) => u > 0.7 ? M.red[[1, 2, 3, 3][k]] : M.ck[[0, 1, 2, 3][k]], 0); // 尾羽
      ell(g, cx, 56, 19, 22, '@'); tone(g, '@', M.ck, 3, { strand: (x, y) => (x + y * 2) % 9 === 0 && y > 44 }); // 身體
      ell(g, cx, 61, 11, 14, '^'); tone(g, '^', M.chest, 2, { pat: (x, y) => y % 4 === 0 && (x + (y >> 2)) % 3 !== 0, patK: -1 }); // 胸口（鱗狀的羽紋）
      for (const i of [-8, 0, 8]) { // 三隻金色的腳
        const fx = cx + i * 1.2; line(g, cx + i, 76, fx, 87, M.gold[2], 2);
        for (const d of [-3, 0, 3]) line(g, fx, 88, fx + d, 91, M.gold[d ? 1 : 3], 1); set(g, fx - 3, 92, M.ink[0]); set(g, fx + 3, 92, M.ink[0]); set(g, fx, 92, M.ink[0]);
      }
      ell(g, cx, 28, 15, 14, '%'); tone(g, '%', M.ck, 3, { shine: (x, y) => (x - 54) ** 2 + (y - 21) ** 2 < 12 }); // 頭
      tri(g, [cx - 5, 31], [cx + 5, 31], [cx, 43], '&'); tone(g, '&', M.gold, 2); line(g, cx, 32, cx, 41, M.gold[0]); // 喙
      for (const s of [-1, 1]) { // 紅眼、怒眉
        ell(g, cx + s * 7, 25, 3.2, 2.6, M.eye[0]); set(g, cx + s * 7 - 1, 24, M.eye[1]); set(g, cx + s * 7 - 1, 24, M.wht[0]);
        line(g, cx + s * 3, 21, cx + s * 11, 19, M.ink[0], 1); line(g, cx + s * 3, 22, cx + s * 10, 20, M.ink[0], 1);
      }
      for (const [x, h, w, l] of [[-7, 13, 4.5, -3], [7, 13, 4.5, 3], [0, 19, 5.5, f ? 2 : -2]]) flame(g, cx + x, 17, h, w, fl(M), l); // 火焰冠
    }));
    // 火被澆熄、掉在地上暈倒的火鴉王 112x60：灰黑色、翅膀攤在地上、×眼、頭上的火冠只剩冒煙的焦黑殘根
    S.crowDown = sprite(112, 60, { gr: ['#5a5058', 6, 0.38], gold: ['#b8902e', 3, 0.36], ember: ['#ff7a2a', 2, 0.4] }, (g, M) => {
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) blade(g, 56 + s * 16, 46, s > 0 ? -0.08 - i * 0.16 + 0.3 : Math.PI + 0.08 + i * 0.16 - 0.3, 36 - i * 4, 4, (u, k) => M.gr[[0, 1, 2, 3][k] + (u < 0.2 ? 0 : 1)], 0);
      ell(g, 56, 40, 22, 15, '@'); tone(g, '@', M.gr, 3);
      ell(g, 56, 20, 14, 12, '^'); tone(g, '^', M.gr, 3);
      tri(g, [51, 24], [61, 24], [56, 33], '&'); tone(g, '&', M.gold, 1);
      for (const ex of [46, 61]) for (const [dx, dy] of [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [4, 0], [3, 1], [1, 3], [0, 4]]) set(g, ex + dx, 13 + dy, M.ink[0]); // ×眼
      for (const [x, h] of [[-5, 4], [0, 6], [5, 4]]) { line(g, 56 + x, 9, 56 + x, 9 - h, M.gr[0], 2); set(g, 56 + x, 9 - h, M.ember[0]); } // 焦黑的火冠殘根
      for (const [x, y] of [[36, 44], [74, 47], [54, 50], [88, 44], [22, 46]]) { set(g, x, y, M.ember[1]); set(g, x + 1, y, M.ember[0]); } // 還沒熄的小火星
    });

    // ── 霜狼 128x92（側面朝左，兩格：走路）──
    // 銀藍色的大狼、背上深藍色斑紋、冰藍色發光的眼睛；wolfA 披著冰甲（背上一排冰晶、冰盔、肩上的冰片）
    const wolfBody = (f, armor) => sprite(128, 92, { fur: ['#aab8d0', 6, 0.42], dark: ['#3a4a72', 4, 0.32], belly: ['#e8eef8', 4, 0.2], ice: ['#7ccaf0', 6, 0.5], glow: ['#40e0ff', 2, 0.4], inner: ['#8aa0c8', 1] }, (g, M) => {
      const leg = (x, fw, back) => { const sw = (fw ? 1 : -1) * 4; path(g, [[x + 2, 58], [x + 2 + sw * 0.4, 72], [x + 2 + sw, 84]], 5, 3.6, back ? '~' : '$'); ell(g, x + 2 + sw, 86, 5, 3, M.dark[back ? 0 : 1]); };
      leg(52, 1 - f, true); leg(102, f, true); tone(g, '~', M.fur, 2); // 遠側的腳（暗一點）
      const tail = []; for (let t = 0; t <= 14; t++) tail.push([104 + t * 1.6, 44 - Math.sin(t / 13 * 2.4) * 16 + (f ? 2 : 0)]);
      path(g, tail, 7, 4, '%'); for (let t = 3; t <= 13; t += 3) tri(g, [tail[t][0] - 2, tail[t][1] + 4], [tail[t][0] + 4, tail[t][1] + 2], [tail[t][0] + 5, tail[t][1] + 10], '%'); // 蓬鬆的尾巴
      tone(g, '%', M.fur, 3, { strand: (x, y) => (x * 2 + y) % 7 === 0 });
      leg(38, f, false); leg(88, 1 - f, false); tone(g, '$', M.fur, 3);
      ell(g, 76, 50, 34, 19, '@'); tone(g, '@', M.fur, 3); // 身體
      ell(g, 74, 61, 25, 7, '^', (x, y) => y > 57 && M.fur.includes(get(g, x, y))); tone(g, '^', M.belly, 2); // 肚子
      for (const x0 of [66, 80, 94]) for (let j = 0; j < 13; j++) { const w = j < 9 ? 2 : 1; for (let i = 0; i < w; i++) set(g, Math.round(x0 - j * 0.45) + i, 33 + j, M.dark[j < 4 ? 1 : 2]); } // 斑紋
      ell(g, 44, 46, 20, 22, '&'); for (let x = 28; x <= 58; x += 6) tri(g, [x, 62], [x + 6, 62], [x + 2, 72], '&'); // 胸口的鬃毛（下緣一撮撮垂下）
      tone(g, '&', M.fur, 4);
      const isFur = (x, y) => M.fur.includes(get(g, x, y)); // 一撮撮短毛的筆觸
      for (let i = 0; i < 70; i++) { const x = 26 + Math.floor(hs(i, 1, 3) * 84), y = 32 + Math.floor(hs(i, 2, 3) * 30); if (!isFur(x, y) || !isFur(x + 2, y + 3) || !isFur(x - 2, y - 3)) continue; const c = M.fur[x < 60 ? 2 : 1]; set(g, x, y, c); set(g, x + 1, y + 1, c); set(g, x + 1, y + 2, c); set(g, x - 1, y - 1, M.fur[4]); }
      tri(g, [33, 22], [37, 5], [44, 20], '*'); tone(g, '*', M.fur, 2); tri(g, [36, 19], [37.5, 10], [41, 19], M.inner[0]); // 後面那隻耳朵
      ell(g, 27, 32, 17, 14, '#'); ell(g, 15, 39, 13, 6.5, '#'); spans(g, 34, 44, () => [4, 22], '#'); // 頭和長嘴
      tone(g, '#', M.fur, 3, { shine: (x, y) => (x - 22) ** 2 + (y - 24) ** 2 < 14 });
      tri(g, [21, 22], [25, 4], [32, 20], '+'); tone(g, '+', M.fur, 3); tri(g, [24, 19], [25.5, 9], [29, 19], M.inner[0]); // 前面的耳朵
      spans(g, 42, 46, y => [6 + (y - 42), 22], (x, y) => M.belly[y < 44 ? 2 : 1]); // 下顎（淺色）
      ell(g, 5, 36, 3.4, 2.8, M.ink[0]); set(g, 4, 35, M.dark[3]); // 鼻頭
      line(g, 7, 42, 23, 43, M.ink[0]); for (const x of [9, 14, 19]) { set(g, x, 43, M.wht[0]); set(g, x, 44, M.wht[0]); } set(g, 9, 45, M.wht[0]); // 嘴縫和尖牙
      stamp(g, 15, 27, ['GGGGgg', '.GwGGg', '..ggg.'], { G: M.glow[1], g: M.glow[0], w: M.wht[0] }); // 冰藍色的眼睛
      line(g, 13, 25, 24, 26, M.dark[0], 1); line(g, 14, 24, 22, 25, M.dark[0], 1); // 眉
      for (let k = 0; k < 4; k++) tri(g, [30 + k * 4, 40 + k], [34 + k * 4, 41 + k], [31 + k * 4, 47 + k], M.fur[3]); // 臉頰的毛
      if (armor) { // 冰甲
        for (let i = 0; i < 7; i++) crystal(g, Math.round(52 + i * 8.4), 36 - Math.round(Math.sin(i / 6 * Math.PI) * 4), 14 + (i % 2) * 8, 10, M.ice);
        ell(g, 28, 23, 15, 9, '@', (x, y) => y < 27); tone(g, '@', M.ice, 3); crystal(g, 30, 17, 12, 8, M.ice); line(g, 15, 26, 42, 26, M.ice[1]); // 冰盔
        ell(g, 44, 46, 14, 12, '!'); tone(g, '!', M.ice, 3); for (let k = 0; k < 10; k++) { set(g, 36 + k, 38 + k, M.ice[5]); set(g, 46 + (k >> 1), 36 + k, M.ice[1]); } // 肩上的冰片（斜切面）
        for (const [x, y] of [[38, 40], [70, 22], [92, 20], [24, 18]]) { set(g, x, y, M.wht[0]); set(g, x - 1, y, M.ice[5]); set(g, x + 1, y, M.ice[5]); set(g, x, y - 1, M.ice[5]); set(g, x, y + 1, M.ice[5]); }
      }
    });
    S.wolf = [0, 1].map(f => wolfBody(f, false)); S.wolfA = [0, 1].map(f => wolfBody(f, true));
    S.wolfR = S.wolf.map(G.flip); S.wolfAR = S.wolfA.map(G.flip); // 朝右
  }

  // ═════ 蟾蜍王、木甲將軍、幻天魔君 ═════
  {
    const hash = G.hash2;
    const inE = (x, y, cx, cy, rx, ry) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
    // 齒輪：半徑 r 的圓加上 n 個齒，中間留一個半徑 hole 的洞
    const cog = (g, cx, cy, r, n, rot, ch, hole) => {
      for (let y = Math.floor(cy - r - 4); y <= cy + r + 4; y++) for (let x = Math.floor(cx - r - 4); x <= cx + r + 4; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        if (d < (hole || 0)) continue;
        if (d <= r || (d <= r + 3 && Math.cos(n * (a - rot)) > 0.25)) set(g, x, y, ch);
      }
    };
    // 已上色的區域再整體調亮／調暗：ramp 裡的顏色、符合 test 的點，往亮(+)或暗(-)移 d 階
    const shade = (g, ramp, test, d) => { for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) { const i = ramp.indexOf(g[y][x]); if (i >= 0 && test(x, y)) g[y][x] = ramp[Math.max(0, Math.min(ramp.length - 1, i + d))]; } };
    // 小火花：十字形，中間白、四邊金
    const spark = (g, x, y, M, big) => { set(g, x, y, M.wht[0]); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(g, x + dx, y + dy, M.gold[4]); if (big) for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) set(g, x + dx, y + dy, M.gold[2]); };

    // ── 蟾蜍王 152x116（2 倍密度；畫面上 76x58）：墨綠色、滿身疙瘩和紫色毒斑的大蟾蜍，淡黃肚子，一對金色大眼（眼皮往中間壓，看起來很兇），兩眼中間戴著一頂荷葉金冠
    //    idle（兩格：喉嚨一鼓一鼓）、gape（嘴巴張得老大，喉嚨深處一團綠光——弱點）、air（跳起來：四條腿伸直）、stun（被淨水嗆到翻倒：肚子朝天、四腳亂踢，兩格）
    const TP = { skin: ['#4a6a34', 6, 0.44], belly: ['#e0d090', 4, 0.28], spot: ['#8a4ab0', 4, 0.42], gold: ['#e8b830', 5, 0.44], jade: ['#4aa84a', 3, 0.38], gum: ['#5a1830', 3, 0.34], tongue: ['#e07090', 3, 0.32], glow: ['#b8e050', 3, 0.36] };
    const toadStun = (g, M, f) => {
      const cx = 76;
      for (const s of [-1, 1]) { // 四條腿朝天亂踢
        for (const [x0, y0, x1, y1] of [[28, 70, 52 + f * 4, 28 + f * 6], [16, 86, 60 - f * 4, 60 - f * 2]]) path(g, [[cx + s * x0, y0], [cx + s * (x0 + x1) / 2, (y0 + y1) / 2 - 4], [cx + s * x1, y1]], 5, 3.6, '@');
        ell(g, cx + s * (52 + f * 4), 28 + f * 6, 7, 5, '@'); ell(g, cx + s * (60 - f * 4), 60 - f * 2, 7, 5, '@');
      }
      tone(g, '@', M.skin, 3);
      ell(g, cx, 100, 34, 14, '%'); tone(g, '%', M.skin, 2, { pat: (x, y) => hash(x >> 1, y >> 1, 99) < 0.2, patK: -1 }); // 頭（倒過來在下面）
      ell(g, cx, 72, 50, 30, '^'); tone(g, '^', M.belly, 2, { shine: (x, y) => Math.hypot(x - 58, y - 56) < 8, pat: (x, y) => y % 9 === 0 && (x + y) % 3 !== 0, patK: -1 }); // 肚子朝天
      shade(g, M.belly, (x, y) => inE(x, y, cx, 72, 50, 30) && !inE(x, y, cx - 6, 66, 44, 24), -1);
      for (const s of [-1, 1]) { // 頭昏眼花：金眼裡畫著漩渦
        ell(g, cx + s * 18, 104, 8, 7, '$'); tone(g, '$', M.gold, 3);
        for (let t = 0; t < 18; t++) set(g, cx + s * 18 + Math.cos(t * 0.75 + s) * t * 0.34, 104 + Math.sin(t * 0.75 + s) * t * 0.3, M.ink[0]);
      }
      for (let i = -7; i <= 7; i++) set(g, cx + i, 92 - (Math.abs(i) % 3 === 0 ? 1 : 0), M.ink[0]); // 歪七扭八的嘴
    };
    const toad = (pose, f) => sprite(152, 116, TP, (g, M) => {
      if (pose === 'stun') return toadStun(g, M, f);
      const cx = 76, air = pose === 'air', gape = pose === 'gape', by = air ? 60 : 68;
      for (const s of [-1, 1]) { // 後腿
        if (air) { path(g, [[cx + s * 30, by + 12], [cx + s * 46, by + 26], [cx + s * 60, by + 40]], 7, 4.5, '@'); ell(g, cx + s * 62, by + 44, 9, 4.5, '@'); }
        else { ell(g, cx + s * 48, by + 24, 20, 16, '@'); for (let i = 0; i < 3; i++) ell(g, cx + s * (52 + i * 6), by + 39, 3.4, 2.4, '@'); }
      }
      tone(g, '@', M.skin, 2, { pat: (x, y) => hash(x >> 1, y >> 1, 97) < 0.2, patK: -1 });
      ell(g, cx, by, 56, 36, '%'); tone(g, '%', M.skin, 2, { shine: (x, y) => Math.hypot(x - 42, y - (by - 22)) < 9, pat: (x, y) => hash(x >> 1, y >> 1, 98) < 0.22, patK: -1 }); // 身體：深淺不一的斑駁皮膚
      shade(g, M.skin, (x, y) => inE(x, y, cx, by, 56, 36) && (y > by + 12 || x - cx > 34 + (by - y) * 0.4), -1);
      for (let i = 0; i < 46; i++) { // 疙瘩（亮頂暗底）和紫色毒斑
        const x = cx + (hash(i, 1, 96) - 0.5) * 100, y = by - 30 + hash(i, 2, 96) * 40, r = 2 + hash(i, 4, 96) * 1.6;
        if (!inE(x, y, cx, by, 50, 31) || (Math.abs(x - cx) < 34 && y > by - 4)) continue;
        ell(g, x, y, r, r * 0.85, hash(i, 3, 96) < 0.35 ? '*' : '~');
      }
      tone(g, '~', M.skin, 3); tone(g, '*', M.spot, 2);
      if (!air) { ell(g, cx, by + 22, 34, 14, '^', (x, y) => inE(x, y, cx, by, 56, 36)); tone(g, '^', M.belly, 2, { pat: (x, y) => y % 6 === 0 && y > by + 14, patK: -1 }); } // 肚子
      for (const s of [-1, 1]) { // 前腳和三根腳趾
        const top = by + 18, bot = by + (air ? 44 : 38);
        spans(g, top, bot, y => [cx + s * 30 - 5 + (y - top) * 0.1 * s, cx + s * 30 + 5 + (y - top) * 0.1 * s], '&');
        for (let i = -1; i <= 1; i++) ell(g, cx + s * 30 + i * 5 + s * 2, bot + 1, 2.8, 2.2, '&');
      }
      tone(g, '&', M.skin, 3);
      // 嘴巴
      if (gape) {
        ell(g, cx, by + 6, 38, 20, '!'); tone(g, '!', M.gum, 1);
        ell(g, cx, by + 2, 14, 9, '#'); tone(g, '#', M.glow, 2, { shine: (x, y) => Math.hypot(x - (cx - 4), y - (by - 2)) < 4 }); // 喉嚨深處的綠光
        ell(g, cx, by + 18, 18, 6, '+'); tone(g, '+', M.tongue, 2); line(g, cx, by + 14, cx, by + 22, M.tongue[0]);
        for (let x = cx - 38; x <= cx + 38; x++) { const y = by - 14 + Math.round(((x - cx) / 38) ** 2 * 12); set(g, x, y, M.skin[5]); set(g, x, y - 1, M.skin[4]); } // 上唇
      } else {
        for (let x = cx - 44; x <= cx + 44; x++) { const t = (x - cx) / 44, y = by + 4 + Math.round(4 - t * t * 4 + (Math.abs(t) > 0.9 ? (Math.abs(t) - 0.9) * 30 : 0)); set(g, x, y, M.ink[0]); set(g, x, y + 1, M.skin[1]); set(g, x, y - 1, M.skin[4]); } // 一張大嘴，嘴角往下彎
        if (!air) { ell(g, cx, by + 19, f ? 18 : 13, f ? 9 : 6, '='); tone(g, '=', M.belly, 3, { shine: (x, y) => Math.hypot(x - (cx - 5), y - (by + 15)) < 3 }); } // 喉嚨一鼓一鼓
      }
      // 一對金色大眼：眼窩鼓起來，橫的瞳孔，眼皮往中間壓
      for (const s of [-1, 1]) {
        const ex = cx + s * 24, ey = by - 32;
        ell(g, ex, ey + 1, 13, 12, '-'); tone(g, '-', M.skin, 4);
        ell(g, ex, ey - 1, 8.4, 7.6, '$'); tone(g, '$', M.gold, 3, { shine: (x, y) => (x - ex) * s < -2 && y > ey + 1 });
        spans(g, ey - 2, ey, () => [ex - 6, ex + 5], M.ink[0]);
        for (let x = Math.floor(ex - 9); x <= ex + 9; x++) { const k = (x - ex) * -s / 9, lid = ey - 9 + Math.round((k + 1) * 2.2); for (let y = ey - 10; y <= lid; y++) if (inE(x, y, ex, ey - 1, 9, 8.2)) set(g, x, y, M.skin[3]); set(g, x, lid + 1, M.skin[0]); } // 往中間壓的眼皮
        set(g, ex - 4, ey + 2, M.wht[0]); set(g, ex - 3, ey + 2, M.wht[0]);
      }
      // 荷葉金冠和一顆翠玉
      spans(g, by - 40, by - 36, () => [cx - 12, cx + 11], '(');
      [[-10, 8], [-5, 11], [0, 15], [5, 11], [10, 8]].forEach(([dx, h]) => tri(g, [cx + dx - 3, by - 37], [cx + dx + 3, by - 37], [cx + dx, by - 37 - h], '('));
      tone(g, '(', M.gold, 3); for (let x = cx - 12; x <= cx + 11; x++) set(g, x, by - 36, M.gold[1]);
      ell(g, cx, by - 46, 3, 3, ')'); tone(g, ')', M.jade, 1, { shine: (x, y) => x < cx && y < by - 46 }); set(g, cx - 1, by - 47, M.wht[0]);
    });
    S.toad = { idle: [0, 1].map(f => toad('idle', f)), gape: toad('gape', 0), air: toad('air', 0), stun: [0, 1].map(f => toad('stun', f)) };

    // 蟾蜍王吐的毒泡泡 32x32：半透明的紫色泡泡，邊緣一圈深紫、左上角一塊反光
    S.bubble = (() => {
      const c = sprite(32, 32, { bub: ['#9a5ac0', 5, 0.44] }, (g, M) => {
        ell(g, 16, 16, 14, 14, '~'); tone(g, '~', M.bub, 2); shade(g, M.bub, (x, y) => y > 18, -1);
        for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const d = Math.hypot(x + 0.5 - 16, y + 0.5 - 16); if (d <= 14 && d > 11.4) set(g, x, y, M.bub[(x + y < 30) ? 3 : 1]); }
        ell(g, 11, 10, 3, 2.4, M.wht[0]); set(g, 8, 14, M.bub[4]); set(g, 8, 15, M.bub[4]); set(g, 21, 22, M.bub[4]);
      });
      const x = c.getContext('2d'), im = x.getImageData(0, 0, 32, 32), d = im.data; // 泡泡裡面半透明
      for (let y = 0; y < 32; y++) for (let X = 0; X < 32; X++) { const r = Math.hypot(X + 0.5 - 16, y + 0.5 - 16), i = (y * 32 + X) * 4; if (r <= 11.4 && !(Math.hypot(X + 0.5 - 11, y + 0.5 - 10) < 3.2)) d[i + 3] = 165; }
      x.putImageData(im, 0, 0); return c;
    })();

    // ── 木甲將軍 128x132（2 倍密度；畫面上 64x66）：兩人高的木頭機關人。紅漆木甲一片片疊起來、黃銅護肩和膝箍、鐵盔頂著一片銅冠，胸口一個大齒輪，眼睛是兩點橘紅的光
    //    front（兩格走路）、spin（雙手舉起來要轉）、noL／noR（那一邊的拳頭打出去了，只剩一截手臂）、jam（被乾坤圈卡住：眼睛熄掉、全身冒火花）
    //    prone 128x96（兩格）：往前撲倒、背朝天，背上的銅蓋彈開，露出發藍光的動力核心（這時才打得痛）
    const MP = { lac: ['#8a3a26', 5, 0.38], pine: ['#c48a4a', 5, 0.36], brass: ['#c8962e', 5, 0.44], iron: ['#646a7a', 5, 0.42], gold: ['#e8b830', 5, 0.44], core: ['#4ab8f0', 5, 0.5], eye: ['#ff6a1a', 2, 0.5], dead: ['#7a8a9a', 2, 0.3] };
    const mecha = (f, o) => sprite(128, 132, MP, (g, M) => {
      o = o || {}; const cx = 64, bob = f ? 2 : 0;
      for (const s of [-1, 1]) { // 兩條腿、膝蓋的銅箍、鐵靴
        const lift = (s > 0) === !!f ? 2 : 0, lx = cx + s * 16;
        spans(g, 92 - lift, 120 - lift, () => [lx - 7, lx + 7], '@');
        tone(g, '@', M.pine, 2, { pat: (x, y) => y % 9 === 0, patK: -1 });
        spans(g, 104 - lift, 108 - lift, () => [lx - 8, lx + 8], '%'); tone(g, '%', M.brass, 2);
        spans(g, 118 - lift, 128 - lift, y => [lx - 10 - (y > 123 - lift ? 1 : 0), lx + 10 + (y > 123 - lift ? 1 : 0)], '^'); tone(g, '^', M.iron, 2);
      }
      spans(g, 86 + bob, 100 + bob, y => [cx - 26 - (y - 86 - bob) * 0.15, cx + 25 + (y - 86 - bob) * 0.15], '&'); // 裙甲
      tone(g, '&', M.lac, 2, { pat: (x, y) => (x - cx + 64) % 8 === 0, patK: -2 });
      spans(g, 40 + bob, 90 + bob, y => { const r = y < 44 + bob ? 44 + bob - y : 0; return [cx - 30 + r, cx + 29 - r]; }, '*'); // 軀幹：一片片紅漆木甲
      tone(g, '*', M.lac, 2, { pat: (x, y) => (y - bob) % 10 === 0 && y > 44 + bob, patK: -2, shine: (x, y) => (y - bob) % 10 === 1 && y > 44 + bob && x < cx + 20 });
      shade(g, M.lac, (x, y) => y > 40 + bob && y <= 90 + bob && (x > cx + 14 || y > 80 + bob), -1);
      for (const y of [48, 58, 68, 78]) for (const x of [cx - 26, cx + 25]) set(g, x, y + bob, M.brass[4]);
      cog(g, cx, 62 + bob, 12, 8, f * 0.4, '$', 4); tone(g, '$', M.brass, 3); // 胸口的大齒輪
      ell(g, cx, 62 + bob, 4.4, 4.4, o.jam ? M.dead[0] : M.eye[0]); set(g, cx - 1, 61 + bob, o.jam ? M.dead[1] : M.eye[1]); set(g, cx, 61 + bob, M.gold[4]);
      for (const s of [-1, 1]) { // 手臂：銅護肩、木頭手臂、鐵拳頭
        const ax = cx + s * 40;
        if ((s < 0 && o.noL) || (s > 0 && o.noR)) {
          spans(g, 52 + bob, 62 + bob, () => [ax - 6, ax + 6], '('); tone(g, '(', M.pine, 2);
          spans(g, 62 + bob, 64 + bob, () => [ax - 6, ax + 6], ')'); tone(g, ')', M.brass, 2); ell(g, ax, 66 + bob, 2, 2, M.iron[1]);
        } else {
          const up = o.armsUp ? -16 : 0;
          spans(g, 52 + bob + up, 82 + bob + up, () => [ax - 6, ax + 6], '('); tone(g, '(', M.pine, 2, { pat: (x, y) => y === 66 + bob + up, patK: -2 });
          ell(g, ax, 88 + bob + up, 10, 9, ')'); tone(g, ')', M.iron, 2, { shine: (x, y) => (x - ax) * s < 0 && y < 84 + bob + up });
          for (const k of [-5, 0, 5]) line(g, ax + k, 82 + bob + up, ax + k, 86 + bob + up, M.iron[0]);
        }
        ell(g, cx + s * 38, 44 + bob, 14, 11, '_'); tone(g, '_', M.brass, 2, { shine: (x, y) => y < 40 + bob && (x - cx) * s < 38 }); shade(g, M.brass, (x, y) => inE(x, y, cx + s * 38, 44 + bob, 14, 11) && y > 47 + bob, -1);
        for (let i = -2; i <= 2; i++) set(g, cx + s * 38 + i * 4, 38 + bob, M.brass[4]);
      }
      // 頭：木頭臉、鐵盔、頭盔上的銅冠
      spans(g, 14 + bob, 42 + bob, () => [cx - 16, cx + 15], '#'); tone(g, '#', M.pine, 2);
      spans(g, 13 + bob, 20 + bob, () => [cx - 18, cx + 17], '='); tone(g, '=', M.iron, 3);
      tri(g, [cx - 13, 14 + bob], [cx + 13, 14 + bob], [cx, 1 + bob], '+'); tone(g, '+', M.brass, 3, { pat: (x, y) => Math.abs(x + 0.5 - cx) < 1 && y > 4 + bob, patK: -2 });
      ell(g, cx, 11 + bob, 2.4, 2.4, M.eye[0]); set(g, cx - 1, 10 + bob, M.gold[4]);
      for (const s of [-1, 1]) { const ex = cx + s * 10; spans(g, 26 + bob, 29 + bob, () => [ex - 3, ex + 3], o.jam ? M.dead[0] : M.eye[0]); spans(g, 27 + bob, 28 + bob, () => [ex - 1, ex + 1], o.jam ? M.dead[1] : M.eye[1]); }
      line(g, cx - 8, 34 + bob, cx + 7, 34 + bob, M.iron[0]); for (let x = cx - 7; x <= cx + 7; x += 3) line(g, x, 35 + bob, x, 37 + bob, M.iron[0]); // 嘴巴的鐵柵
      if (o.jam) for (const [x, y, b] of [[cx - 40, 30, 1], [cx + 44, 52, 0], [cx - 22, 92, 1], [cx + 30, 80, 0], [cx + 20, 8, 1]]) spark(g, x, y, M, b); // 卡住：全身冒火花
    });
    const mechaProne = f => sprite(128, 96, MP, (g, M) => {
      const cx = 64;
      for (const s of [-1, 1]) { // 兩條腿（腳底朝上）
        const lx = cx + s * 16;
        spans(g, 10, 38, () => [lx - 7, lx + 7], '@'); tone(g, '@', M.pine, 2);
        spans(g, 22, 26, () => [lx - 8, lx + 8], '%'); tone(g, '%', M.brass, 2);
        spans(g, 2, 12, () => [lx - 10, lx + 10], '^'); tone(g, '^', M.iron, 2);
      }
      spans(g, 34, 44, () => [cx - 26, cx + 25], '&'); tone(g, '&', M.lac, 2, { pat: (x, y) => x % 8 === 0, patK: -2 });
      for (const s of [-1, 1]) { // 兩隻手攤在地上
        spans(g, 50, 62, () => s < 0 ? [cx - 54, cx - 30] : [cx + 30, cx + 54], '('); tone(g, '(', M.pine, 2);
        ell(g, cx + s * 54, 56, 8, 7.5, ')'); tone(g, ')', M.iron, 2);
        ell(g, cx + s * 34, 50, 12, 10, '_'); tone(g, '_', M.brass, 2);
      }
      spans(g, 40, 80, () => [cx - 30, cx + 29], '*'); tone(g, '*', M.lac, 2, { pat: (x, y) => y % 10 === 0, patK: -2 }); // 背
      spans(g, 44, 74, () => [cx - 18, cx + 17], '=');  tone(g, '=', M.iron, 1);                                           // 銅蓋彈開後的洞
      for (let x = cx - 18; x <= cx + 17; x++) set(g, x, 44, M.iron[0]);
      cog(g, cx - 8, 52, 6, 6, f * 0.5, '$', 2); cog(g, cx + 8, 66, 6, 6, -f * 0.5, '$', 2); tone(g, '$', M.brass, 3);
      ell(g, cx, 59, f ? 10.4 : 9.2, f ? 10.4 : 9.2, '#'); tone(g, '#', M.core, 3, { shine: (x, y) => Math.hypot(x - (cx - 3), y - 55) < 3 }); // 動力核心（一閃一閃）
      spans(g, 54, 57, () => [cx - 4, cx - 2], M.wht[0]);
      spans(g, 26, 44, y => [cx + 20 + (44 - y) * 0.2, cx + 44 + (44 - y) * 0.2], '+'); tone(g, '+', M.brass, 3); // 往上彈開的銅蓋
      for (let x = cx + 20; x <= cx + 44; x++) set(g, x, 44, M.brass[0]);
      spans(g, 76, 92, () => [cx - 16, cx + 15], '!'); tone(g, '!', M.iron, 2);                                   // 頭（鐵盔朝下）
      tri(g, [cx - 10, 91], [cx + 10, 91], [cx, 94], '~'); tone(g, '~', M.brass, 2);
    });
    S.mecha = {
      front: [0, 1].map(f => mecha(f)), spin: mecha(0, { armsUp: true }), noL: mecha(0, { noL: true }), noR: mecha(0, { noR: true }),
      jam: mecha(0, { jam: true }), prone: [0, 1].map(f => mechaProne(f))
    };
    // 飛出去的鐵拳 32x28：鐵拳頭、三個指節凸起，手腕一圈黃銅
    S.mechaFist = sprite(32, 28, MP, (g, M) => {
      ell(g, 16, 14, 14, 12, '@'); tone(g, '@', M.iron, 2, { shine: (x, y) => Math.hypot(x - 10, y - 9) < 4 });
      for (const x of [9, 16, 23]) { ell(g, x, 7, 3.2, 4.5, '%'); } tone(g, '%', M.iron, 3);
      for (const x of [12, 19]) line(g, x + 0.5, 4, x + 0.5, 11, M.iron[0]);
      spans(g, 19, 22, y => [3 + (22 - y) * 0.3, 28 - (22 - y) * 0.3], '^'); tone(g, '^', M.brass, 3);
    });

    // ── 幻天魔君 112x148（2 倍密度；畫面上 56x74）：飄在半空的高大法師。深紫色長袍、金邊寬袖，白色面具（額頭一隻豎著的紅眼、臉頰紅色面紋），頭頂兩支往外彎的金角，背後一圈金色光環
    //    idle（兩格：袍角飄動）、cast（舉起雙手施法，手心發光）、stun（被破了法：跪坐在地上、面具裂開、額頭的眼睛暗掉）
    const DP = { robe: ['#4a2a72', 6, 0.44], gold: ['#e8b830', 5, 0.44], mask: ['#ece8f4', 4, 0.24], hand: ['#a8a0d0', 4, 0.32], red: ['#d0303a', 3, 0.4], eye3: ['#ff3a3a', 3, 0.5], dim: ['#5a3a4a', 2, 0.3], glow: ['#e8c8ff', 2, 0.2] };
    const demon = (pose, f) => sprite(112, 148, DP, (g, M) => {
      const cx = 56, stun = pose === 'stun', low = stun ? 24 : 0, up = pose === 'cast';
      if (!stun) for (let t = 0; t < 260; t++) { // 背後的光環：上半圈亮、下半圈暗，一圈小火苗
        const a = t / 260 * Math.PI * 2, x = cx + Math.cos(a) * 30, y = 32 + Math.sin(a) * 30, top = Math.sin(a) < 0;
        set(g, x, y, M.gold[top ? 3 : 1]); set(g, cx + Math.cos(a) * 29, 32 + Math.sin(a) * 29, M.gold[top ? 4 : 2]);
        if (t % 26 === 0) { set(g, cx + Math.cos(a) * 33, 32 + Math.sin(a) * 33, M.gold[3]); set(g, cx + Math.cos(a) * 34.5, 32 + Math.sin(a) * 34.5, M.gold[4]); }
      }
      // 長袍：越往下越寬，下襬一片片飄動（stun：攤在地上）
      const top = 44 + low;
      for (let y = top; y < 146; y++) {
        const k = (y - top) / (100 - low), half = stun ? 18 + k * 34 : 16 + k * 26 + (k > 0.7 ? (k - 0.7) * 20 : 0);
        for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
          const hem = 132 + Math.round(Math.sin((x / 2) * 0.55 + f * 1.6) * 5 + (stun ? 6 : 0));
          if (y <= hem) set(g, x, y, '@');
        }
      }
      tone(g, '@', M.robe, 2, { pat: (x, y) => y > top + 30 && Math.sin(x * 0.42 + (y - top) * 0.02) > 0.82, patK: -1, strand: (x, y) => Math.abs(x + 0.5 - cx) < 1.5 });
      shade(g, M.robe, (x, y) => y > top + 46 + Math.abs(x - cx) * 0.3 + hash(x, y, 61) * 14, -1); // 越往下越暗（交界打散，不留硬線）
      for (let y = top + 4; y < 134; y++) for (const s of [-1, 1]) { const x = cx + s * (4 + Math.round((y - top - 4) * 0.18)); if (get(g, x, y) !== '.') { set(g, x, y, M.gold[(y >> 1) % 6 === 0 ? 4 : 2]); if (get(g, x + s, y) !== '.') set(g, x + s, y, M.gold[1]); } } // 前襟兩道金邊
      for (let x = 0; x < 112; x++) for (let y = 80; y < 148; y++) if (get(g, x, y) !== '.' && get(g, x, y + 1) === '.') { set(g, x, y, M.gold[1]); set(g, x, y - 1, M.gold[3]); set(g, x, y - 2, M.gold[2]); } // 下襬的金邊
      spans(g, top, top + 7, () => [cx - 18, cx + 17], '%'); tone(g, '%', M.gold, 3); for (let x = cx - 15; x <= cx + 15; x += 6) { ell(g, x, top + 3.5, 1.6, 1.6, M.red[1]); set(g, x - 1, top + 3, M.red[2]); } // 高領、領口的紅寶石
      // 寬袖和手
      for (const s of [-1, 1]) {
        if (up) { // 舉起雙手：寬袖往下滑到手肘，手心朝天
          spans(g, 34, 66, y => { const k = (y - 34) / 32, a = cx + s * (27 - k * 2), b = cx + s * (36 + k * 6); return s < 0 ? [b, a] : [a, b]; }, '^');
          tone(g, '^', M.robe, 3, { strand: (x, y) => (x - cx) * s > 38 + (y - 34) * 0.12 });
          for (let y = 35; y <= 66; y++) { const k = (y - 34) / 32; set(g, cx + s * (27 - k * 2), y, M.robe[0]); }
          for (let x = 0; x < 112; x++) if ((x - cx) * s > 20 && get(g, x, 35) !== '.') set(g, x, 34, M.gold[3]);
          ell(g, cx + s * 32, 30, 6, 6, '&'); tone(g, '&', M.hand, 2, { shine: (x, y) => y < 29 }); ell(g, cx + s * 32, 26, 2, 2, M.glow[1]); set(g, cx + s * 32, 26, M.wht[0]);
        } else if (stun) { // 跪坐：袖子攤在地上，手撐著地
          spans(g, top + 8, 104, y => { const k = (y - top - 8) / (96 - top), a = cx + s * (16 + k * 4), b = cx + s * (24 + k * 14); return s < 0 ? [b, a] : [a, b]; }, '^');
          tone(g, '^', M.robe, 3);
          for (let y = top + 9; y <= 104; y++) { const k = (y - top - 8) / (96 - top); set(g, cx + s * (16 + k * 4), y, M.robe[0]); }
          for (let x = 0; x < 112; x++) if ((x - cx) * s > 14 && get(g, x, 104) !== '.') set(g, x, 104, M.gold[2]);
          ell(g, cx + s * 30, 106, 5.2, 3.6, '&'); tone(g, '&', M.hand, 2);
        } else { // 垂下來的喇叭寬袖：上窄下寬，袖口一圈金邊、裡面暗，露出細長的手
          spans(g, 50, 92, y => { const k = (y - 50) / 42, a = cx + s * (18 + k * 2), b = cx + s * (28 + k * 14 - (y < 56 ? (56 - y) * 0.6 : 0)); return s < 0 ? [b, a] : [a, b]; }, '^');
          tone(g, '^', M.robe, 3, { shine: (x, y) => (x - cx) * s < 24 && y < 64, strand: (x, y) => y > 60 && Math.sin((x - cx) * s * 0.7) > 0.85 });
          for (let y = 52; y <= 90; y++) { const k = (y - 50) / 42; set(g, cx + s * (18 + k * 2), y, M.robe[0]); let xo = cx + s * (28 + k * 14); while (get(g, xo, y) === '.' && (xo - cx) * s > 20) xo -= s; set(g, xo, y, M.gold[2]); } // 袖子內側的暗縫、外側的金邊
          for (let x = 0; x < 112; x++) if ((x - cx) * s > 16 && get(g, x, 92) !== '.') { set(g, x, 92, M.gold[1]); set(g, x, 91, M.gold[3]); set(g, x, 90, M.robe[0]); }
          ell(g, cx + s * 28, 94, 4.4, 3.6, '&'); tone(g, '&', M.hand, 2);
          for (const k of [-2, 0, 2]) line(g, cx + s * 28 + k, 96, cx + s * 28 + k * 1.3, 99, M.hand[1]); // 細長的手指
        }
      }
      // 頭：兜帽、白面具、紅色面紋、額頭的第三隻眼、兩支金角
      const hy = 26 + low;
      for (const s of [-1, 1]) path(g, [[cx + s * 9, hy - 12], [cx + s * 14, hy - 19], [cx + s * 20, hy - 22], [cx + s * 25, hy - 20]], 3.2, 1, '!');
      tone(g, '!', M.gold, 3);
      ell(g, cx, hy, 16, 18, '#'); tone(g, '#', M.robe, 2);
      ell(g, cx, hy + 1, 10.5, 13, '='); tri(g, [cx - 7, hy + 9], [cx + 7, hy + 9], [cx, hy + 17], '='); tone(g, '=', M.mask, 2, { shine: (x, y) => Math.hypot(x - (cx - 5), y - (hy - 4)) < 4 });
      for (const s of [-1, 1]) {
        line(g, cx + s * 3, hy + 3, cx + s * 9, hy, M.ink[0], 2); set(g, cx + s * 4, hy + 3, M.red[2]); // 往外斜上的細長眼縫，眼縫裡一點紅光
        line(g, cx + s * 4, hy + 8, cx + s * 9, hy + 12, M.red[1]); line(g, cx + s * 5, hy + 10, cx + s * 8, hy + 13, M.red[0]); // 臉頰的紅色面紋
      }
      ell(g, cx, hy - 6, 2.8, 4.8, stun ? M.dim[0] : M.eye3[0]); ell(g, cx, hy - 6, 1.8, 3.6, stun ? M.dim[1] : M.eye3[2]); if (!stun) { line(g, cx, hy - 8, cx, hy - 5, M.ink[0]); set(g, cx - 1, hy - 8, M.wht[0]); } // 額頭豎著的第三隻眼（紅眼、黑色細瞳）
      line(g, cx - 4, hy + 14, cx + 3, hy + 14, M.mask[0]);
      if (stun) { path(g, [[cx + 2, hy - 10], [cx + 5, hy - 2], [cx + 2, hy + 5], [cx + 4, hy + 13]], 0.6, 0.6, M.ink[0]); line(g, cx + 5, hy - 2, cx + 9, hy, M.ink[0]); } // 面具裂開
    });
    S.demon = { idle: [0, 1].map(f => demon('idle', f)), cast: demon('cast', 0), stun: demon('stun', 0) };
  }
  // ═════ 殭屍將軍、沙蠍女王、雷鼓獸 ═════
  {
    const H2 = G.hash2;
    // 照著一串點畫粗線（刀柄、鼓槌）：外圈深色、中間亮一道
    const pole = (g, a, b, R) => { line(g, a[0], a[1], b[0], b[1], R[0], 3); line(g, a[0] + 0.5, a[1], b[0] + 0.5, b[1], R[1], 2); line(g, a[0] + 0.5, a[1], b[0] + 0.5, b[1], R[2]); };
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

    // ── 殭屍將軍 112x132（朝左，右邊用 flip）：[0][1] 走路、generalUp 舉起大刀 ──
    //   鐵灰色的魚鱗甲、金邊護心鏡、層層疊疊的肩甲、破爛的紅披風；灰綠色的臉、紅眼、縫線；頭盔上一撮紅纓；長柄大刀（偃月刀）
    const GPAL = { armor: ['#5a6478', 6, 0.42], trim: ['#c8a040', 4, 0.4], cape: ['#9a2a2a', 5, 0.4], skin: ['#8aa07a', 5, 0.36], rot: ['#56704c', 2, 0.25], eye: ['#ff4030', 2, 0.45], dark: ['#1a1020', 2, 0.2], leather: ['#7a5a34', 3, 0.3], wood: ['#5a3a22', 3, 0.32], steel: ['#c4c8d4', 5, 0.42], plume: ['#c83030', 4, 0.4], boot: ['#2e2834', 3, 0.25], tooth: ['#e0d8c0', 1] };
    const general = (f, raise) => sprite(112, 132, GPAL, (g, M) => {
      const cx = 60, s = f ? 2 : -2;
      // 破爛的紅披風（在身後偏右），下襬一條條撕裂
      spans(g, 46, 124, y => { const h = 21 + (y - 46) * 0.4; return [cx + 4 - h, cx + 4 + h]; }, (x, y) => y > 126 - Math.abs(((x + 600) % 12) - 6) * 1.8 + (H2(x, 3, 7) * 4 | 0) ? '.' : '%');
      tone(g, '%', M.cape, 2, { strand: (x, y) => (x + Math.round(y * 0.08)) % 7 === 0 });
      for (const [x, y] of [[cx + 16, 84], [cx + 17, 85], [cx - 4, 100], [cx + 22, 104], [cx + 23, 103]]) set(g, x, y, M.cape[0]);   // 破洞
      // 腿（脛甲）和靴子
      for (const [x0, d] of [[cx - 20, s], [cx + 6, -s]]) {
        spans(g, 94, 119 + d, () => [x0, x0 + 13], '@'); tone(g, '@', M.armor, 3);
        for (const y of [102, 110]) line(g, x0 + 1, y + d * 0.5, x0 + 12, y + d * 0.5, M.armor[1]);
        ell(g, x0 + 6, 124 + d, 9, 4.6, '$'); spans(g, 117 + d, 123 + d, () => [x0 - 1, x0 + 13], '$'); tone(g, '$', M.boot, 1);
      }
      // 甲裙底下露出一截紅色的戰袍，下襬破破爛爛
      spans(g, 96, 114, () => [cx - 25, cx + 25], (x, y) => y > 113 - Math.abs(((x + 603) % 9) - 4.5) * 1.4 - (H2(x, 5, 9) * 3 | 0) ? '.' : '%'); tone(g, '%', M.cape, 3, { strand: (x, y) => x % 6 === 0 });
      // 裙甲：一片片往下散開，下緣金邊
      spans(g, 80, 100, y => [cx - 22 - (y - 80) * 0.28, cx + 22 + (y - 80) * 0.28], '@');
      tone(g, '@', M.armor, 3, { pat: (x, y) => (x + 300 - cx) % 11 === 0, patK: -2 });
      for (let x = cx - 27; x <= cx + 27; x++) { set(g, x, 100, M.trim[1]); set(g, x, 99, M.trim[2]); }
      // 胸甲：魚鱗甲片
      ell(g, cx, 54, 24, 9, '@'); spans(g, 54, 82, () => [cx - 24, cx + 24], '@');
      tone(g, '@', M.armor, 3, { pat: (x, y) => y % 7 === 0 || (x + (Math.floor(y / 7) % 2) * 5) % 10 === 0, patK: -1, shine: (x, y) => Math.hypot(x - cx + 13, y - 58) < 4 });
      // 護心鏡：金邊、亮亮的鋼面
      ell(g, cx + 4, 63, 8, 8, '^'); tone(g, '^', M.trim, 2); ell(g, cx + 4, 63, 5.5, 5.5, '&'); tone(g, '&', M.steel, 2, { shine: (x, y) => Math.hypot(x - cx - 2, y - 61) < 2.2 });
      // 腰帶、金扣
      spans(g, 80, 85, () => [cx - 23, cx + 23], '*'); tone(g, '*', M.leather, 1);
      spans(g, 79, 86, () => [cx - 5, cx + 4], '^'); tone(g, '^', M.trim, 2); spans(g, 81, 84, () => [cx - 2, cx + 1], M.dark[0]);
      // 肩甲：三層疊起來
      for (const sd of [-1, 1]) for (let k = 2; k >= 0; k--) { ell(g, cx + sd * 26, 52 + k * 5, 15 - k, 9 - k * 0.5, '@'); tone(g, '@', M.armor, k ? 3 : 4); }
      for (const sd of [-1, 1]) for (let x = -12; x <= 12; x += 2) set(g, cx + sd * 26 + x, 64 + Math.round((x / 11) ** 2 * -3), M.trim[2]); // 肩甲的金邊
      // 大刀：P0 刀柄尾、P1 刀尖
      const P0 = raise ? [100, 104] : [90, 124], P1 = raise ? [28, 4] : [22, 32];
      const L = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), ux = (P1[0] - P0[0]) / L, uy = (P1[1] - P0[1]) / L, nx = uy, ny = -ux;
      const glaive = () => {
        pole(g, P0, P1, M.wood); ell(g, P0[0], P0[1], 2.6, 2.6, M.steel[1]);                                      // 刀柄、尾端的鐵套
        for (let t = 0; t <= 34; t += 0.5) { const w = Math.sin(Math.PI * (t + 1) / 36) * 11; for (let k = 0; k <= w; k += 0.5) { const c = k > w - 0.6 ? M.steel[4] : k > w - 2 ? M.steel[3] : k < 1 ? M.steel[0] : t > 22 && k < 4 ? M.steel[1] : M.steel[2]; set(g, P1[0] - ux * t + nx * k, P1[1] - uy * t + ny * k, c); } } // 月牙形的刀刃
        for (let t = 0; t <= 7; t += 0.5) set(g, P1[0] + ux * t, P1[1] + uy * t, M.steel[3]);                     // 刀尖
        for (let t = 6; t <= 14; t++) set(g, P1[0] - ux * t + nx * 4, P1[1] - uy * t + ny * 4, M.steel[1]);       // 刀面上的血槽
        const R0 = lerp(P1, P0, 0.4); ell(g, R0[0], R0[1], 3.2, 3.2, M.trim[1]); set(g, R0[0] - 1, R0[1] - 1, M.trim[3]); // 金環
        for (const dx of [-2, 0, 2]) line(g, R0[0] + dx * 0.6, R0[1] + 2, R0[0] + dx - 4 * ny, R0[1] + 9, M.plume[dx ? 1 : 2]); // 紅穗
      };
      // 手臂：從肩甲到手，鐵護臂
      const arm = (a, b, c) => { path(g, [a, b, c], 6.4, 5.4, '@'); tone(g, '@', M.armor, 3); };
      const hand = p => { ell(g, p[0], p[1], 6, 5.4, '@'); tone(g, '@', M.armor, 4); line(g, p[0] - 3, p[1] + 1, p[0] + 3, p[1] + 1, M.armor[1]); };
      const hA = lerp(P0, P1, raise ? 0.45 : 0.62), hB = lerp(P0, P1, raise ? 0.24 : 0.3);
      if (raise) glaive();
      arm([cx - 26, 58], raise ? [cx - 14, 72] : [cx - 30, 72], hA); arm([cx + 25, 58], [cx + 29, 74], hB);
      if (!raise) glaive();
      hand(hA); hand(hB);
      // 頭：脖子的護頸、灰綠色的臉、兩側護頰
      spans(g, 32, 48, () => [cx - 18, cx + 18], '@'); tone(g, '@', M.armor, 2);
      ell(g, cx - 1, 35, 15, 14.5, '@'); tone(g, '@', M.skin, 3, { pat: (x, y) => H2(x >> 1, y >> 1, 41) < 0.08, patK: -1 });
      for (const [x, y] of [[cx + 7, 29], [cx + 8, 29], [cx + 8, 30], [cx - 11, 42], [cx - 10, 43]]) set(g, x, y, M.rot[0]);
      for (const x0 of [cx - 21, cx + 14]) { spans(g, 25, 44, y => [x0, x0 + 6 - (y > 38 ? (y - 38) * 0.5 : 0)], '@'); tone(g, '@', M.armor, 3); }
      // 頭盔：圓頂、金色帽沿、中間一道金脊、頂上的金珠和往後飄的紅纓
      ell(g, cx, 22, 21, 16, '@', (x, y) => y < 26); tone(g, '@', M.armor, 3, { shine: (x, y) => Math.hypot(x - cx + 9, y - 13) < 3.2 });
      spans(g, 24, 27, () => [cx - 23, cx + 23], '^'); tone(g, '^', M.trim, 2);
      line(g, cx, 8, cx, 24, M.trim[2]); line(g, cx + 1, 8, cx + 1, 24, M.trim[1]);
      for (const x of [cx - 16, cx - 8, cx + 8, cx + 16]) set(g, x, 25, M.trim[3]);
      path(g, [[cx, 7], [cx + 8, 4], [cx + 18, 5], [cx + 26, 12]], 3.6, 1.2, '%'); tone(g, '%', M.plume, 2, { strand: (x, y) => (x + y) % 3 === 0 });
      ell(g, cx, 7, 2.6, 2.4, M.trim[2]); set(g, cx - 1, 6, M.trim[3]);
      // 眼睛：黑眼窩裡兩點紅光；兇狠的眉
      for (const ex of [cx - 9, cx + 5]) { ell(g, ex, 34, 4.2, 3, M.dark[0]); spans(g, 33, 34, () => [ex - 1, ex + 1], M.eye[0]); set(g, ex - 1, 33, M.eye[1]); }
      line(g, cx - 14, 29, cx - 5, 31, M.dark[0]); line(g, cx + 10, 29, cx + 1, 31, M.dark[0]);
      set(g, cx - 2, 39, M.dark[1]); set(g, cx, 39, M.dark[1]);                                                     // 爛掉的鼻子
      spans(g, 42, 44, () => [cx - 8, cx + 5], M.dark[0]); for (let x = cx - 7; x <= cx + 4; x += 2) { set(g, x, 42, M.tooth[0]); set(g, x + 1, 44, M.tooth[0]); } // 嘴裡參差的牙
      line(g, cx + 6, 37, cx + 10, 43, M.rot[1]); for (const k of [0, 2, 4]) { set(g, cx + 6 + k, 38 + k * 1.4, M.rot[1]); set(g, cx + 8 + k, 37 + k * 1.4, M.rot[1]); } // 臉頰上的縫線
    });
    S.general = [0, 1].map(f => general(f, false)); S.generalUp = general(0, true);
    S.generalR = S.general.map(G.flip); S.generalUpR = G.flip(S.generalUp);

    // ── 沙蠍女王 132x108（正面朝下）：[0][1] 走路、queenUp 尾巴拱高、大螯張開 ──
    //   紫紅色的甲殼、背上一排金色的花紋；尾巴從背後拱起、越過頭頂，尾端圓鼓鼓的毒囊和往前勾的尾針；頭上一頂鑲藍寶石的小金冠
    const QPAL = { shell: ['#8a3a5a', 6, 0.44], gold: ['#e0b040', 4, 0.42], belly: ['#e8c8a8', 5, 0.34], eye: ['#ff3a3a', 3, 0.45], gem: ['#5ad8ff', 2, 0.4], bone: ['#f4e8c0', 2, 0.25], venom: ['#ff5030', 2, 0.35], dark: ['#2a0a14', 2, 0.25] };
    // 一隻腳：從身體到膝蓋往上拱、再往下踩到地上，越往下越細
    const qleg = (g, a, k, f) => { path(g, [a, k, f], 3.2, 1.4, '@'); };
    const queen = (f, raise) => sprite(132, 108, QPAL, (g, M) => {
      const cx = 66, top = raise ? 4 : 12;
      // 八隻腳（先畫，被身體蓋住根部）
      for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) { const st = ((i + f) % 2 ? 4 : 0); qleg(g, [cx + sd * 18, 56 + i * 8], [cx + sd * (32 + i * 4), 44 + i * 8], [cx + sd * (46 + i * 4 + st), 100 + (i & 1) * 2]); }
      tone(g, '@', M.shell, 3, { pat: (x, y) => (x + y * 2) % 9 === 0, patK: -1 });
      // 尾巴：一節一節往上拱，越上面越細（每節分開上色，看得出節）
      for (let i = 6; i >= 0; i--) { const k = i / 6, r = 9.5 - k * 2.5, y = 46 - k * (40 - top - 12); ell(g, cx, y, r + 1.5, r * 0.8, '@'); tone(g, '@', M.shell, 3, { shine: (x, yy) => Math.hypot(x - cx + r * 0.5, yy - y + r * 0.3) < r * 0.28 }); set(g, cx - Math.round(r * 0.9), Math.round(y + r * 0.5), M.gold[1]); set(g, cx + Math.round(r * 0.9), Math.round(y + r * 0.5), M.gold[1]); }
      // 毒囊（紫紅色、亮亮的）和往前、往下勾的尾針（舉尾時尖端發紅）
      ell(g, cx, top + 6, 10, 8.5, '@'); tone(g, '@', M.shell, 4, { shine: (x, y) => Math.hypot(x - cx + 4, y - top - 3) < 2.6 });
      for (let i = -6; i <= 6; i += 4) set(g, cx + i, top + 8 + Math.abs(i) * -0.3, M.gold[2]);
      tri(g, [cx - 5, top + 10], [cx + 5, top + 10], [cx + 2, top + 28], '*'); tri(g, [cx + 1, top + 22], [cx + 4, top + 22], [cx + 3.5, top + 29], '*'); tone(g, '*', M.bone, 1);
      for (let y = top + 23; y <= top + 29; y++) if (get(g, cx + 2, y) !== '.' || get(g, cx + 3, y) !== '.') { set(g, cx + 2, y, raise ? M.venom[1] : M.venom[0]); set(g, cx + 3, y, raise ? M.venom[1] : M.venom[0]); }
      if (raise) { set(g, cx + 2, top + 30, M.venom[1]); set(g, cx + 1, top + 24, M.wht[0]); }
      // 背甲：一圈圈的甲節、中間一排金色花紋
      ell(g, cx, 60, 30, 24, '@'); tone(g, '@', M.shell, 3, { shine: (x, y) => Math.hypot(x - cx + 14, y - 46) < 5 });
      for (const y0 of [46, 55, 64, 73]) for (let x = cx - 30; x <= cx + 30; x++) { const y = Math.round(y0 + ((x - cx) / 30) ** 2 * 5); if (get(g, x, y) !== '.') set(g, x, y, M.shell[1]); if (get(g, x, y + 1) !== '.' && Math.abs(x - cx) < 26) set(g, x, y + 1, M.shell[4]); }
      for (const [y, w] of [[45, 3], [53, 4]]) { tri(g, [cx, y - w], [cx - w, y], [cx + w, y], '^'); tri(g, [cx - w, y], [cx + w, y], [cx, y + w], '^'); for (const sd of [-1, 1]) ell(g, cx + sd * 14, y + 1, 2.2, 1.8, '^'); }
      tone(g, '^', M.gold, 2);
      // 兩隻大螯：手臂一節一節，螯張開（舉尾時張更大）
      for (const sd of [-1, 1]) {
        const ex = cx + sd * (raise ? 46 : 42), ey = 90, o = raise ? 4 : 0;
        path(g, [[cx + sd * 18, 78], [cx + sd * 30, 72], [ex, ey - 6]], 4.6, 3.6, '@'); tone(g, '@', M.shell, 3);
        ell(g, ex, ey, 11, 8, '@'); tone(g, '@', M.shell, 3, { shine: (x, y) => Math.hypot(x - ex + 4, y - ey + 4) < 2.6 });
        path(g, [[ex - 4, ey + 4], [ex - 6 - o, ey + 10], [ex - 4 - o, ey + 15]], 2.6, 1, '%'); path(g, [[ex + 4, ey + 4], [ex + 6 + o, ey + 10], [ex + 4 + o, ey + 15]], 2.6, 1, '%'); tone(g, '%', M.shell, 3);
        set(g, ex - 4 - o, ey + 15, M.bone[0]); set(g, ex + 4 + o, ey + 15, M.bone[0]);
        for (const dx of [-6, -2, 2, 6]) set(g, ex + dx, ey - 2 + Math.abs(dx) * 0.3, M.gold[2]);                          // 螯上的金點
      }
      // 頭：紅色的眼睛、嘴邊兩根小顎牙
      ell(g, cx, 82, 20, 13, '@'); tone(g, '@', M.shell, 4, { shine: (x, y) => Math.hypot(x - cx + 9, y - 76) < 3 });
      for (const ex of [cx - 9, cx + 8]) { ell(g, ex, 81, 3.6, 2.6, '*'); tone(g, '*', M.eye, 1); set(g, ex - 1, 80, M.wht[0]); }
      for (const ex of [cx - 15, cx + 14]) set(g, ex, 78, M.eye[0]);                                                     // 旁邊的小眼睛
      spans(g, 89, 90, () => [cx - 6, cx + 5], M.dark[0]); for (const sd of [-1, 1]) { line(g, cx + sd * 4, 90, cx + sd * 3, 94, M.bone[0]); set(g, cx + sd * 3, 95, M.bone[1]); }
      // 金冠：高低不一的尖角，中間一顆藍寶石
      const hs = [6, 2, 8, 2, 12, 2, 8, 2, 6];
      for (let i = -8; i <= 9; i++) { const h = hs[Math.min(8, Math.floor((i + 8) / 2))]; spans(g, 72 - h, 72, () => [cx + i - 0.5, cx + i - 0.5], '^'); }
      spans(g, 72, 74, () => [cx - 9, cx + 9], '^'); tone(g, '^', M.gold, 2);
      ell(g, cx, 67, 2.2, 2.4, M.gem[0]); set(g, cx - 1, 66, M.gem[1]); for (const x of [cx - 6, cx + 6]) set(g, x, 73, M.eye[1]);
    });
    S.queen = [0, 1].map(f => queen(f, false)); S.queenUp = queen(0, true);
    // 被芭蕉扇吹翻、肚子朝天的沙蠍女王 132x88（兩格：腳亂踢）
    S.queenFlip = [0, 1].map(f => sprite(132, 88, QPAL, (g, M) => {
      const cx = 66;
      for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) { const kick = (i + f) % 2 ? 6 : 0; path(g, [[cx + sd * 16, 48 + i * 6], [cx + sd * (26 + i * 6), 24 + i * 4 + kick * 0.5], [cx + sd * (24 + i * 8), 10 + i * 4 + kick]], 3, 1.3, '@'); }
      tone(g, '@', M.shell, 3);
      // 尾巴歪到右邊、軟趴趴的
      path(g, [[cx + 26, 62], [cx + 44, 58], [cx + 56, 48], [cx + 58, 38]], 6, 3.6, '@'); tone(g, '@', M.shell, 3);
      for (let j = 0; j < 8; j++) set(g, cx + 58 + (j > 4 ? 1 : 0), 33 - j, j < 5 ? M.bone[0] : M.bone[1]);
      // 淺色的肚子，一節一節
      ell(g, cx, 56, 30, 20, '#'); tone(g, '#', M.belly, 3, { shine: (x, y) => Math.hypot(x - cx + 12, y - 46) < 5 });
      for (const y0 of [44, 52, 60, 68]) for (let x = cx - 30; x <= cx + 30; x++) { const y = Math.round(y0 - ((x - cx) / 30) ** 2 * 3); if (get(g, x, y) !== '.' && M.belly.includes(get(g, x, y))) set(g, x, y, M.belly[1]); }
      for (const sd of [-1, 1]) { ell(g, cx + sd * 44, 72, 10, 7, '@'); tone(g, '@', M.shell, 3); line(g, cx + sd * 40, 76, cx + sd * 48, 76, M.shell[1]); }
      // 頭：眼睛轉成 X
      ell(g, cx, 76, 16, 9, '@'); tone(g, '@', M.shell, 4);
      for (const ex of [cx - 8, cx + 7]) { line(g, ex - 2, 72, ex + 2, 76, M.eye[2]); line(g, ex + 2, 72, ex - 2, 76, M.eye[2]); }
      spans(g, 80, 81, () => [cx - 4, cx + 3], M.dark[0]);
      for (let i = -6; i <= 6; i += 3) { spans(g, 84, 86, () => [cx + i - 1, cx + i], M.gold[2]); }                    // 歪掉的金冠
    }));
    // 沙堆 48x44：風吹出一道道沙紋的小沙丘，用芭蕉扇吹得開
    S.sandpile = sprite(48, 44, { sand: ['#d8b070', 5, 0.34] }, (g, M) => {
      for (let x = 1; x < 47; x++) { const u = (x + 0.5 - 24) / 23, top = 42 - 29 * Math.max(0, 1 - u * u) - Math.sin(x * 0.35) * 2; spans(g, top, 42, () => [x, x], '@'); }
      tone(g, '@', M.sand, 3, { strand: (x, y) => (y + Math.round(Math.sin(x * 0.3) * 2 + x * 0.12)) % 6 === 0 && x > 6 && x < 42, shine: (x, y) => x < 20 && (y + Math.round(Math.sin(x * 0.3) * 2 + x * 0.12)) % 6 === 1 });
      for (const [x, y] of [[12, 34], [30, 30], [36, 37], [22, 39]]) { set(g, x, y, M.sand[0]); set(g, x + 1, y, M.sand[1]); }  // 小石子
    });

    // ── 雷鼓獸 152x128（正面朝下）：藍灰色長毛、一對彎角的大獸，背後一圈五面紅色的雷鼓（用金環串起來），兩手各拿一根鼓槌 ──
    //   idle（兩格：呼吸）、beat（舉起鼓槌往背上的鼓打）、charge（低頭、雙角朝前）、stun（一屁股坐在地上、眼睛轉圈圈）
    //   鼓的位置要和 world.js 的 drums()（擊鼓時冒電花的地方）對齊：中心 (76 + cos·62, 60 + sin·46 + 低頭量)
    const DPAL = { fur: ['#4a5a9a', 6, 0.42], chest: ['#9ab0d8', 4, 0.32], horn: ['#e8dcc0', 4, 0.34], drum: ['#c83030', 5, 0.42], skin: ['#e8dcb8', 3, 0.22], gold: ['#e0b040', 4, 0.42], wood: ['#8a5a2c', 3, 0.32], eye: ['#ffd040', 2, 0.4], red: ['#ff5030', 2, 0.35], claw: ['#f0ece0', 1], dark: ['#1a1030', 2, 0.25], spark: ['#fff6a0', 1] };
    const drumbeast = (pose, f) => sprite(152, 128, DPAL, (g, M) => {
      const cx = 76, low = pose === 'charge' ? 8 : pose === 'stun' ? 16 : 0, br = pose === 'idle' && f ? 2 : 0, tilt = pose === 'stun' ? 6 : 0;
      // 背後一圈雷鼓：先畫串起來的金環，再畫鼓
      const D = [0, 1, 2, 3, 4].map(i => { const a = Math.PI * (1.12 + i * 0.19) + (pose === 'stun' ? 0.08 : 0); return [cx + Math.cos(a) * 62, 60 + low + Math.sin(a) * 46]; });
      for (let i = 0; i < 4; i++) { line(g, D[i][0], D[i][1], D[i + 1][0], D[i + 1][1], M.gold[1], 3); line(g, D[i][0], D[i][1], D[i + 1][0], D[i + 1][1], M.gold[2], 2); line(g, D[i][0], D[i][1] - 1, D[i + 1][0], D[i + 1][1] - 1, M.gold[3]); }
      for (const [x, y] of D) {
        ell(g, x, y + 1, 12, 11, '@'); tone(g, '@', M.drum, 2, { pat: (px, py) => py > y + 5 && (px + py) % 4 === 0, patK: -1 });     // 鼓身
        ell(g, x, y - 2, 8.5, 7, '#'); tone(g, '#', M.skin, 1, { shine: (px, py) => Math.hypot(px - x + 3, py - y + 4) < 2 });         // 鼓皮
        for (let k = 0; k < 8; k++) { const a = k * 0.785; set(g, x + Math.cos(a) * 10.2, y - 2 + Math.sin(a) * 8.6, M.gold[3]); }      // 一圈鉚釘
        for (let t = 0; t < 10; t++) set(g, x + Math.cos(t * 0.8) * t * 0.45, y - 2 + Math.sin(t * 0.8) * t * 0.38, M.drum[1]);         // 鼓皮上的捲雲紋
        spans(g, y + 7, y + 8, () => [x - 10, x + 10], M.gold[2]);                                                                     // 下緣的金箍
      }
      // 腿（坐倒時兩腿往前伸）
      if (pose === 'stun') {
        for (const sd of [-1, 1]) { path(g, [[cx + sd * 18, 100], [cx + sd * 34, 108], [cx + sd * 42, 112]], 11, 9, '@'); tone(g, '@', M.fur, 3); ell(g, cx + sd * 44, 116, 9, 8, '%'); tone(g, '%', M.chest, 2); for (const d of [-4, 0, 4]) set(g, cx + sd * 44 + d, 123, M.claw[0]); }
      } else {
        for (const sd of [-1, 1]) {
          spans(g, 94 + low, 116, () => sd < 0 ? [cx - 28, cx - 8] : [cx + 8, cx + 28], '@'); tone(g, '@', M.fur, 3, { strand: (x, y) => (x + Math.round(y * 0.2)) % 5 === 0 });
          ell(g, cx + sd * 18, 120, 13, 6.5, '%'); spans(g, 114, 120, () => [cx + sd * 18 - 12, cx + sd * 18 + 12], '%'); tone(g, '%', M.fur, 2);
          for (const d of [-8, -2, 4, 10]) { set(g, cx + sd * 18 + d * sd * -1, 125, M.claw[0]); set(g, cx + sd * 18 + d * sd * -1 + 1, 125, M.claw[0]); }
        }
      }
      // 身體：長毛，下緣一撮撮往下垂
      const by = 76 + low - br;
      ell(g, cx, by, 36, 30, '@');
      for (let x = cx - 32; x <= cx + 32; x += 4) tri(g, [x - 3, by + 18], [x + 3, by + 18], [x + (x < cx ? -1 : 1), by + 30 + ((x >> 2) & 1) * 3], '@');
      tone(g, '@', M.fur, 3, { strand: (x, y) => Math.floor(Math.atan2(x - cx, y - by + 40) * 9) !== Math.floor(Math.atan2(x + 1 - cx, y - by + 40) * 9), shine: (x, y) => Math.hypot(x - cx + 18, y - by + 16) < 5 });
      ell(g, cx, by + 8, 20, 18, '%'); for (let x = cx - 16; x <= cx + 16; x += 4) tri(g, [x - 2, by + 18], [x + 2, by + 18], [x, by + 28], '%');   // 胸口淺色的毛
      tone(g, '%', M.chest, 2, { strand: (x, y) => y > by + 4 && Math.floor(Math.atan2(x - cx, y - by + 30) * 7) !== Math.floor(Math.atan2(x + 1 - cx, y - by + 30) * 7) });
      // 手臂和鼓槌
      const arm = (sd, hx, hy, sx, sy) => {
        path(g, [[cx + sd * 28, 58 + low], [cx + sd * 34 + (hx - cx - sd * 34) * 0.4, (58 + low + hy) / 2], [hx, hy]], 9, 7.4, '@'); tone(g, '@', M.fur, 3, { strand: (x, y) => (x * 2 + y) % 7 === 0 });
        pole(g, [hx, hy], [sx, sy], M.wood); ell(g, sx, sy, 5, 5, '*'); tone(g, '*', M.drum, 2, { shine: (x, y) => Math.hypot(x - sx + 2, y - sy + 2) < 1.6 });
        ell(g, hx, hy, 7, 6.4, '%'); tone(g, '%', M.chest, 2); for (const d of [-3, 0, 3]) set(g, hx + d, hy + 5, M.chest[0]);
      };
      for (const sd of [-1, 1]) {
        if (pose === 'beat') arm(sd, cx + sd * 44, 32, cx + sd * 36, 8);
        else if (pose === 'charge') arm(sd, cx + sd * 48, 88, cx + sd * 64, 76);
        else if (pose === 'stun') arm(sd, cx + sd * 48, 100, cx + sd * 62, 114);
        else arm(sd, cx + sd * 42, 92 - br, cx + sd * 52, 112);
      }
      // 頭：一對往外彎的角（衝撞時朝前），長毛的臉、淺色的口鼻、往上翹的兩顆獠牙
      const hx = cx + tilt, hy = (pose === 'charge' ? 60 : 44) + low + tilt * 0.6;
      for (const sd of [-1, 1]) {
        const b = [hx + sd * 13, hy - 12], pts = pose === 'charge' ? [b, [hx + sd * 24, hy - 10], [hx + sd * 30, hy - 2], [hx + sd * 28, hy + 6]] : [b, [hx + sd * 24, hy - 16], [hx + sd * 31, hy - 26], [hx + sd * 28, hy - 36]];
        path(g, pts, 4.6, 1.2, '#'); tone(g, '#', M.horn, 2, { strand: (x, y) => (x + y * 2) % 6 === 0 });
      }
      ell(g, hx, hy, 21, 19, '@'); for (const sd of [-1, 1]) tri(g, [hx + sd * 18, hy - 6], [hx + sd * 18, hy + 6], [hx + sd * 27, hy + 2], '@');   // 兩頰的毛
      tone(g, '@', M.fur, 3, { strand: (x, y) => Math.floor(Math.atan2(x - hx, y - hy + 30) * 10) !== Math.floor(Math.atan2(x + 1 - hx, y - hy + 30) * 10), shine: (x, y) => Math.hypot(x - hx + 10, y - hy + 10) < 3.4 });
      ell(g, hx, hy + 8, 13, 9, '%'); tone(g, '%', M.chest, 2);
      line(g, hx - 15, hy - 9, hx - 4, hy - 5, M.fur[0], 2); line(g, hx + 15, hy - 9, hx + 4, hy - 5, M.fur[0], 2);                         // 粗眉
      if (pose === 'stun') for (const ex of [hx - 8, hx + 8]) { for (let t = 0; t < 16; t++) set(g, ex + Math.cos(t * 0.8) * t * 0.26, hy - 2 + Math.sin(t * 0.8) * t * 0.26, M.spark[0]); }
      else for (const ex of [hx - 9, hx + 8]) { const E = pose === 'charge' ? M.red : M.eye; spans(g, hy - 3, hy, () => [ex - 2, ex + 2], E[0]); spans(g, hy - 2, hy - 1, () => [ex - 1, ex + 1], E[1]); set(g, ex - 1, hy - 3, M.wht[0]); }
      set(g, hx - 3, hy + 5, M.dark[0]); set(g, hx + 2, hy + 5, M.dark[0]);                                                                    // 鼻孔
      if (pose === 'stun' || pose === 'beat') { ell(g, hx, hy + 12, 6, 3.4, M.dark[0]); spans(g, hy + 14, hy + 15, () => [hx - 3, hx + 3], M.red[0]); }  // 張大嘴吼
      else spans(g, hy + 11, hy + 11, () => [hx - 7, hx + 6], M.dark[0]);
      for (const sd of [-1, 1]) { tri(g, [hx + sd * 5 - 1.5, hy + 12], [hx + sd * 5 + 1.5, hy + 12], [hx + sd * 5.5, hy + 6], M.claw[0]); }        // 往上翹的獠牙
    });
    S.drumbeast = { idle: [0, 1].map(f => drumbeast('idle', f)), beat: drumbeast('beat', 0), charge: drumbeast('charge', 0), stun: drumbeast('stun', 0) };
  }
})();
