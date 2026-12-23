'use strict';
// 所有美術都在這裡用程式畫出來（不載入任何外部圖檔）。
// 遊戲邏輯用 320x200、一格 16 點的座標；畫面放大 1.5 倍，以一格 24 點、480x300 的精緻像素畫呈現（見 world.js）。
const G = window.G = { W: 320, H: 200, T: 16, K: 1.5, AT: 24, VW: 480, VH: 300, spr: {}, tiles: {} };
// 畫面解析度倍率 R：世界畫面實際是 (480×R)×(300×R) 像素。座標和舊的圖仍用 480×300 的「美術單位」，畫的時候整體放大 R 倍；
// 新的精緻圖可以用 R 倍密度來畫（canvas.hd = R），一個美術單位裡就有 R×R 個真正的像素。網址加 ?res=1～4 可以切換
G.R = Math.max(1, Math.min(4, Math.round(+new URLSearchParams(location.search).get('res') || 2)));
G.BW = G.VW * G.R; G.BH = G.VH * G.R;

G.mk = function (w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// 高密度圖：canvas.hd = k 表示這張圖每個美術單位有 k×k 個像素。畫的時候一律當成 (寬/k)×(高/k) 的圖來用，
// 所以 drawImage(im, x, y)、drawImage(im, x, y, w, h)、drawImage(im, sx, sy, sw, sh, ...) 的座標都照舊用美術單位
G.hd = function (c, k) { c.hd = k; return c; };
G.iw = im => im.width / (im.hd || 1); G.ih = im => im.height / (im.hd || 1);
(function () {
  const P = CanvasRenderingContext2D.prototype, DI = P.drawImage;
  P.drawImage = function (im, a, b, c, d, e, f, g, h) {
    const k = im && im.hd;
    if (!k || k === 1) return DI.apply(this, arguments);
    if (arguments.length === 3) return DI.call(this, im, a, b, im.width / k, im.height / k);
    if (arguments.length === 5) return DI.call(this, im, a, b, c, d);
    return DI.call(this, im, a * k, b * k, c * k, d * k, e, f, g, h);
  };
})();
G.rng = function (seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

// ───────────── 像素畫工具 ─────────────
(function () {
  // 雜湊與平滑雜訊：同樣的座標永遠得到同樣的值，地面和物件的細節才不會每次載入都不一樣
  function hash2(x, y, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 7, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // 4x4 有序抖色：兩個色階交界處用棋盤般的點陣過渡，是像素畫的經典手法
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const dith = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

  // 顏色：#rrggbb ↔ [r, g, b]；色階（由暗到亮）自動做「色相偏移」：暗部偏藍紫、亮部偏暖黃，比單純調亮度更有手繪感
  function rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function toHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return [h, s, l];
  }
  function fromHsl(h, s, l) {
    h = ((h % 1) + 1) % 1; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
    const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }
  function towards(h, target, amt) { let d = target - h; if (d > 0.5) d -= 1; if (d < -0.5) d += 1; return h + Math.sign(d) * Math.min(Math.abs(d), amt); }
  // base：中間調；n：階數；spread：亮度範圍
  function ramp(base, n, spread) {
    n = n || 5; spread = spread == null ? 0.42 : spread;
    const [h, s, l] = toHsl(rgb(base)), out = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) - 0.5; // -0.5（最暗）~ 0.5（最亮）
      const hh = t < 0 ? towards(h, 0.7, -t * 0.09) : towards(h, 0.14, t * 0.07);
      out.push(fromHsl(hh, s * (1 + (t < 0 ? -t * 0.35 : -t * 0.25)), l + t * spread));
    }
    return out;
  }
  // 依亮度 v（0~1）從色階挑一個顏色；只在兩階交界的窄帶裡抖色
  function pick(R, v, x, y) {
    const f = Math.max(0, Math.min(1, v)) * (R.length - 1); let i = Math.floor(f);
    const t = Math.max(0, Math.min(1, (f - i - 0.5) * 3 + 0.5)); if (t > dith(x, y)) i++;
    return R[Math.min(R.length - 1, i)];
  }

  // 像素畫布：直接操作像素陣列，畫完再轉成 canvas
  function Art(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  const A = Art.prototype;
  A.px = function (x, y, c, a) {
    x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.d; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = a == null ? 255 : a;
  };
  A.has = function (x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[(y * this.w + x) * 4 + 3] > 0; };
  A.get = function (x, y) { const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2]]; };
  A.rect = function (x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, c); return this; };
  // 有立體感的橢圓球：依表面法線與光源（左上前方）算亮度，o.lift 整體調亮、o.noise 加一點表面雜點、o.clip 裁切
  const LIGHT = (() => { const v = [-0.5, -0.72, 0.48], n = Math.hypot(...v); return v.map(a => a / n); })();
  A.ball = function (cx, cy, rx, ry, R, o) {
    o = o || {};
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, r2 = u * u + v * v; if (r2 > 1) continue;
      if (o.clip && !o.clip(x, y)) continue;
      const nz = Math.sqrt(1 - r2); let b = u * LIGHT[0] + v * LIGHT[1] + nz * LIGHT[2];
      b = b * 0.5 + 0.38 + (o.lift || 0) + (o.noise ? (hash2(x, y, o.seed || 1) - 0.5) * o.noise : 0);
      this.px(x, y, pick(R, b, x, y));
    }
    return this;
  };
  // 平面：依位置做簡單的明暗（左上亮、右下暗）
  A.slab = function (x0, y0, w, h, R, o) {
    o = o || {};
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      if (o.clip && !o.clip(x, y)) continue;
      const b = 0.62 - ((x - x0) / Math.max(1, w)) * (o.gx == null ? 0.2 : o.gx) - ((y - y0) / Math.max(1, h)) * (o.gy == null ? 0.25 : o.gy) + (o.lift || 0) + (o.noise ? (hash2(x, y, o.seed || 3) - 0.5) * o.noise : 0);
      this.px(x, y, pick(R, b, x, y));
    }
    return this;
  };
  A.line = function (x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let i = 0; i < 500; i++) { this.px(x0, y0, typeof c === 'function' ? c(x0, y0) : c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    return this;
  };
  // 描邊：緊貼圖形外側的透明點，塗上相鄰顏色的深色版（帶一點藍紫）——像手繪像素畫的「選擇性描邊」
  A.outline = function (k) {
    k = k == null ? 0.3 : k;
    const w = this.w, h = this.h, src = this.d.slice(), d = this.d;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; if (src[i + 3]) continue;
      let best = -1;
      for (const [a, b] of [[0, 1], [0, -1], [-1, 0], [1, 0]]) {
        const xx = x + a, yy = y + b; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = (yy * w + xx) * 4; if (src[j + 3] > 0) { best = j; if (b === -1) break; }
      }
      if (best < 0) continue;
      d[i] = src[best] * k + 10; d[i + 1] = src[best + 1] * k + 8; d[i + 2] = src[best + 2] * k + 24; d[i + 3] = 255;
    }
    return this;
  };
  // 內描邊：兩個色塊交界處，較暗的一側再壓暗一點，讓重疊的部件分得開
  A.seams = function (k) {
    k = k || 0.72; const w = this.w, h = this.h, src = this.d.slice(), d = this.d, lum = i => src[i] * 0.3 + src[i + 1] * 0.55 + src[i + 2] * 0.15;
    for (let y = 1; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, j = ((y - 1) * w + x) * 4; if (!src[i + 3] || !src[j + 3]) continue;
      if (Math.abs(lum(i) - lum(j)) > 70 && lum(i) < lum(j)) { d[i] *= k; d[i + 1] *= k; d[i + 2] = d[i + 2] * k + 10; }
    }
    return this;
  };
  A.canvas = function () { const c = G.mk(this.w, this.h); c.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0); return c; };

  function flip(c) { const o = G.mk(c.width, c.height), x = o.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0, c.width, c.height); o.hd = c.hd; return o; } // 高密度圖翻過來仍是高密度

  Object.assign(G, { hash2, vnoise, dith, rgb, ramp, pick, Art, flip });
})();

// ───────────── 地圖圖塊（只有碰撞等屬性；長相由 world.js 依圖塊代號畫） ─────────────
(function () {
  const t = (ch, o) => { G.tiles[ch] = Object.assign({ solid: false, shot: false }, o); };
  t('.'); t('_'); t('P'); t('F'); t('k'); t('s'); t('S'); t('^'); t('u'); t('='); t('h');
  for (const c of 'nNq!') t(c, { solid: true, shot: true, door: true }); // 迷宮的門：n 小鑰匙門、N 魔王大門、q 關上的柵門（h 是打開的柵門）、! 石閘門（踩板控制）
  t('~', { solid: true, water: true });
  for (const c of '#TYBHRWwGoX$|') t(c, { solid: true, shot: true });
  t('D', { shot: true });
  t('b', { solid: true, cut: true });
  t('c', { solid: true }); t('L', { solid: true }); t('f', { solid: true });
  t('v', { solid: true, shot: true, crack: true }); // 有裂縫的大石頭：霹靂彈炸得開
  t('r', { flow: true }); // 淺灘急流：走得過去，但水流會把人往下游推（方向由地圖的 flow 決定）
  t('j', { solid: true, shot: true, sw: true }); t('J', { solid: true, shot: true }); // 機關開關（j 還沒打、J 打過了）：要用伸縮棍隔著水打
  t('l', { lava: true });                     // 熔岩：主角走得進去，但會被燙傷、送回剛才站的地方；妖怪不會走進去
  t('K', { solid: true, shot: true });        // 燒焦的枯樹（赤焰谷）
  t('z', { solid: true, shot: true, burn: true }); // 木柵：用火葫蘆燒得掉
  t('i', { ice: true });                      // 冰面：走得上去，但會滑（寒冰珠把水凍住也會變成冰面）
  t('I', { solid: true, shot: true, burn: true }); // 冰塊：用火葫蘆融得掉
  t('E', { solid: true, shot: true });        // 積雪的松樹（寒霜嶺）
  t('Q', { solid: true, shot: true, fake: true }); // 障眼法變出來的假石頭：用照妖鏡一照就消失
  t('U', { solid: true, shot: true });        // 還沒點的燭台：用火葫蘆的火球（或長明燈的強光）點亮
  t('V', { solid: true, shot: true });        // 點著的燭台：在黑暗的地方照亮四周
  t('M', { solid: true, shot: true });        // 陰氣：一團黑霧擋住去路，用長明燈的強光驅散
  t('Z', { solid: true, shot: true });        // 墓門的石板：點亮兩旁的燭台才會打開
  t('y', { quick: true });                    // 流沙：走得進去，但會被往中間拉；陷到深處會被吞下去（越深越快）
  t('O', { quick: true, mirage: true });      // 海市蜃樓的綠洲：看起來是一池水，其實底下是流沙（照妖鏡一照就現形）
  t('A', { solid: true, shot: true });        // 沙堆：擋住去路，用芭蕉扇的風吹得開
  t('C', { solid: true, shot: true });        // 仙人掌（蜃氣沙漠）
  t('x', { solid: true, shot: true });        // 斷掉的石柱（沙漠裡的古城遺跡）
  t('d');                                     // 迷宮裡的沙地（流沙古城）
  t('e', { solid: true, shot: true, post: true }); // 雷樁（還沒充電）：附近打下來的雷會被它吸過去，打中就充飽電
  t('g', { solid: true, shot: true, post: true }); // 雷樁（充飽電，發著藍光）：一樣會吸雷
  t('m', { solid: true, shot: true });        // 雷門：銅條做的門，旁邊的雷樁全部充電才會打開
  t('p', { poison: true });                   // 毒沼：走得進去，但泡在裡面走得很慢、一直扣血，泡太久會被毒氣嗆得退回岸上（淨瓶的水淨化得掉）
  t('t');                                     // 被淨瓶淨化過的毒沼：變成清澈的淺水，可以放心走
  t('a', { solid: true, shot: true });        // 毒瘴：一團擋住去路的毒霧，用淨瓶的水化得掉
  t('&', { deep: true });                    // 毒水溝：又深又濃的毒水，沒有避毒珠走不進去
  t('<', { belt: [-1, 0] }); t('>', { belt: [1, 0] }); t('{', { belt: [0, -1] }); t('}', { belt: [0, 1] }); // 輸送帶：站上去會被往箭頭的方向送
  t('%', { solid: true, shot: true });        // 刀輪閘：一直轉的鋸齒刀輪，刀棍伸進去會被彈開；乾坤圈卡得住它
  t(';', { fall: true });                    // 雲海的缺口：底下是萬丈高空，一腳踩空就會掉下去（飛雲履跳得過、風火輪衝得過）
  t(':', { phase: true });                   // 浮雲：一下子凝成雲、一下子散開；散開的時候跟雲海的缺口一樣會掉下去
})();

// ───────────── 魚（釣魚圖鑑用）。妖怪、魔王、道具、機關的圖在 mobs.js、bosses.js、items.js、props.js ─────────────
(function () {
  const { Art, ramp, rgb, pick, hash2, flip } = G;
  const C = {
    wood: ramp('#9a5a26', 5, 0.34), gold: ramp('#e0aa28', 5, 0.42), ghost: ramp('#c4c8ee', 5, 0.34), imp: ramp('#7a4ec8', 5, 0.4),
    impB: ramp('#c0a0ee', 4, 0.3), oni: ramp('#c84a36', 5, 0.38), tunic: ramp('#3e54a0', 4, 0.32), bone: ramp('#e8d8a8', 3, 0.2),
    dirt: ramp('#6e4c30', 4, 0.3), fire: ramp('#f06a1c', 5, 0.5), bolt: ramp('#3a8ee8', 5, 0.5), steel: ramp('#a8b0c0', 4, 0.4),
    red: ramp('#d0362c', 5, 0.42), paper: ramp('#f0d870', 4, 0.26), orb: ramp('#8a50d8', 5, 0.48), heart: ramp('#e0283a', 5, 0.42),
    empty: ramp('#4a2a44', 3, 0.16)
  };
  const D = rgb('#1c1028');
  // 依位置做明暗的填色：左上亮、右下暗
  function fill(a, R, test, x0, y0, x1, y1, o) {
    o = o || {};
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!test(x, y)) continue;
      const b = 0.66 - (x - x0) / Math.max(1, x1 - x0) * (o.gx == null ? 0.3 : o.gx) - (y - y0) / Math.max(1, y1 - y0) * (o.gy == null ? 0.25 : o.gy) + (o.lift || 0);
      a.px(x, y, pick(R, b, x, y));
    }
  }

  // ── 魚 24x15（魚種資料在 maps.js 的 G.fish，用到時才產生） ──
  G.fishSprite = function (id, F) {
    const a = new Art(24, 15), c0 = ramp(F.col[0], 5, 0.4), c1 = ramp(F.col[1], 4, 0.3), fin = ramp(F.fin || F.col[0], 4, 0.34);
    if (id === 'sandal') {
      fill(a, c0, (x, y) => ((x + 0.5 - 12) / 10.5) ** 2 + ((y + 0.5 - 8) / 4.2) ** 2 <= 1, 1, 3, 22, 12, { lift: 0.05 });
      for (let y = 4; y <= 12; y++) { a.px(7, y, c1[1]); a.px(15, y, c1[1]); } for (let x = 5; x <= 18; x++) if ((x & 1) && a.has(x, 7)) a.px(x, 7, c1[2]);
      a.line(9, 3, 13, 6, c1[0]);
      return a.outline(0.3).canvas();
    }
    if (id === 'clam') {
      a.ball(12, 9.5, 9, 6.5, c0, { clip: (x, y) => y <= 11, lift: 0.1 });
      for (let x = 4; x <= 20; x++) { a.px(x, 12, c1[1]); a.px(x, 11, c1[3]); }
      for (const x of [8, 12, 16]) for (let y = 4; y <= 10; y++) if (a.has(x, y)) a.px(x + Math.round((x - 12) * (10 - y) / 18), y, c0[1]);
      a.px(12, 13, rgb('#ffffff')); a.px(11, 13, rgb('#e0e8f8'));
      return a.outline(0.3).canvas();
    }
    // 尾鰭、背鰭
    for (let x = 0; x <= 6; x++) { const half = 5.2 - x * 0.62, notch = 2.2 - x * 0.75; for (let y = 2; y <= 12; y++) { const d = Math.abs(y - 7); if (d <= half && d >= notch) a.px(1 + x, y, fin[y < 7 ? 3 : 1]); } }
    for (let x = 0; x <= 5; x++) for (let y = 0; y <= 2 - Math.floor(x / 3); y++) a.px(9 + x, 1 + y + (x > 3 ? 1 : 0), fin[2]);
    a.ball(13.5, 7.5, 9, 5, c0, { lift: 0.1 });
    for (let y = 9; y <= 12; y++) for (let x = 6; x <= 21; x++) if (a.has(x, y) && ((x + 0.5 - 13.5) / 8) ** 2 + ((y + 0.5 - 7.5) / 4.6) ** 2 < 1) a.px(x, y, c1[y > 10 ? 1 : 2]);
    for (let y = 4; y <= 10; y++) if (a.has(9, y)) a.px(9, y, c0[1]); // 鰓蓋
    a.px(12, 11, fin[2]); a.px(13, 12, fin[1]); a.px(14, 12, fin[1]);
    if (id === 'koi') { a.ball(11, 5, 3, 2.2, c1); a.ball(16, 8, 2.4, 2, c1); }
    if (id === 'catfish') { a.line(21, 9, 23, 12, rgb('#2a2420')); a.line(21, 6, 23, 4, rgb('#2a2420')); }
    if (id === 'redscale' || id === 'goldfish') for (let y = 5; y <= 9; y += 2) for (let x = 10 + (y & 2); x <= 18; x += 3) if (a.has(x, y)) a.px(x, y, c0[4]);
    a.px(18, 6, rgb('#ffffff')); a.px(19, 6, rgb('#ffffff')); a.px(19, 7, D); a.px(18, 7, rgb('#ffffff')); a.px(20, 9, c0[0]);
    return a.outline(0.3).canvas();
  };
})();
