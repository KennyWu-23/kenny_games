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

  function flip(c) { const o = G.mk(c.width, c.height), x = o.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); return o; }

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

// ───────────── 角色（Q 版，三頭身） ─────────────
(function () {
  const { Art, ramp, rgb, flip } = G;
  const CW = 28, CH = 36, CX = 14; // 畫布大小；腳底在最下面一列，水平中心 CX

  // 角色設定：每個部位一組色階
  const HEROES = [
    { kind: 'monkey', fur: ramp('#8a4a20'), skin: ramp('#eab07e', 5, 0.32), band: ramp('#f2c23a'), top: ramp('#d8402e'), sash: ramp('#f2c23a'), pants: ramp('#8a3424'), shoe: ramp('#4a3020', 4, 0.3), eye: '#24140e' },
    { kind: 'girl', hair: ramp('#3a56b8'), skin: ramp('#f4c8a2', 5, 0.3), band: ramp('#ff8a8a'), top: ramp('#2fb5a0'), sash: ramp('#f2608e'), pants: ramp('#2fb5a0'), shoe: ramp('#f0ecf4', 4, 0.3), horn: ramp('#ffb48a', 4, 0.3), eye: '#1c2450' }
  ];
  const NPCS = {
    elder: { kind: 'npc', hat: ramp('#c0392b'), hatType: 'cap', hair: ramp('#e8e8ec'), skin: ramp('#eab07e', 5, 0.32), top: ramp('#e6b02a'), sash: ramp('#c0392b'), beard: ramp('#f0f0f4', 4, 0.25), shoe: ramp('#4a3020', 4, 0.3), staff: true, eye: '#24140e' },
    villager: { kind: 'npc', hair: ramp('#3a2a20'), hatType: 'bun', skin: ramp('#f0c098', 5, 0.32), top: ramp('#4272c0'), sash: ramp('#f0f0f4', 4, 0.25), shoe: ramp('#3a2a20', 4, 0.3), eye: '#24140e' },
    owner: { kind: 'npc', hat: ramp('#2a7a3a'), hatType: 'cap', hair: ramp('#3a2a20'), skin: ramp('#eab07e', 5, 0.32), top: ramp('#c0392b'), sash: ramp('#f2c23a'), shoe: ramp('#3a2a20', 4, 0.3), apron: true, eye: '#24140e' },
    merchant: { kind: 'npc', hat: ramp('#5a3a8a'), hatType: 'cap', hair: ramp('#2a1e18'), skin: ramp('#eab07e', 5, 0.32), top: ramp('#2f8a78'), sash: ramp('#f2c23a'), shoe: ramp('#3a2a20', 4, 0.3), apron: true, eye: '#24140e' },
    innkeeper: { kind: 'npc', hair: ramp('#2a1a14'), hatType: 'bun', skin: ramp('#f2c4a0', 5, 0.32), top: ramp('#d0607e'), sash: ramp('#f4e6c8', 4, 0.25), shoe: ramp('#3a2a20', 4, 0.3), apron: true, eye: '#24140e' },
    fisher: { kind: 'npc', hat: ramp('#d8b468'), hatType: 'straw', hair: ramp('#cfcfd6'), skin: ramp('#e0a676', 5, 0.32), top: ramp('#8a6a46'), sash: ramp('#3a6a8a'), beard: ramp('#e4e4ea', 4, 0.25), shoe: ramp('#3a2a20', 4, 0.3), eye: '#24140e' }
  };

  function eye(a, x, y, col, h) {
    const c = rgb(col); a.rect(x, y, 2, h || 3, c); a.px(x, y, [255, 255, 255]); a.px(x + 1, y + (h || 3) - 1, [c[0] + 60, c[1] + 60, c[2] + 90]);
  }
  // 一隻腳：x 左緣、y 上緣、長度；最後兩列是鞋子
  function leg(a, x, y, len, K, w) {
    w = w || 3;
    for (let j = 0; j < len; j++) for (let i = 0; i < w; i++) {
      const shoe = j >= len - 2, R = shoe ? K.shoe : (K.pants || K.top);
      a.px(x + i, y + j, R[i === 0 ? 3 : i === w - 1 ? 1 : 2]);
    }
  }
  function tail(a, pts, R) { for (let i = 0; i < pts.length - 1; i++) { a.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], R[2]); a.line(pts[i][0] + 1, pts[i][1], pts[i + 1][0] + 1, pts[i + 1][1], R[1]); } a.px(pts[0][0], pts[0][1] - 1, R[3]); }

  // dir：'d' 面向下、'u' 背面、'l' 面向左；f：0 站立、1 左腳在前、2 站立、3 右腳在前
  function chibi(K, dir, f) {
    const a = new Art(CW, CH), bob = (f === 1 || f === 3) ? -1 : 0, base = CH - 2; // base：鞋底那一列
    const hx = dir === 'l' ? CX - 1 : CX, hy = 12 + bob, body = 24 + bob;
    const monkey = K.kind === 'monkey', girl = K.kind === 'girl', npc = K.kind === 'npc';
    const HAIR = monkey ? K.fur : K.hair;

    // ── 頭後面的東西（尾巴、長髮）──
    if (monkey && dir === 'l') tail(a, [[CX + 3, body + 3], [CX + 8, body], [CX + 10, body - 5], [CX + 9, body - 8], [CX + 7, body - 8]], K.fur);
    if (monkey && dir === 'd') tail(a, [[CX + 4, body + 3], [CX + 9, body + 1], [CX + 11, body - 3], [CX + 10, body - 6]], K.fur);
    if (girl && dir !== 'u') a.ball(dir === 'l' ? hx + 3 : hx, hy + 8, dir === 'l' ? 5.5 : 8.6, 9.5, K.hair, { lift: -0.12 });

    // ── 腳 ──
    const lift = s => (f === 1 && s < 0) || (f === 3 && s > 0) ? 2 : 0;
    if (dir === 'l') {
      const fwd = f === 1 ? -2 : f === 3 ? 2 : 0;
      leg(a, CX - 2 - fwd, body + 3, base - body - 2 - (f ? 1 : 0), K); // 後腳
      leg(a, CX - 2 + fwd, body + 3, base - body - 2, K);
    } else {
      leg(a, CX - 4, body + 3, base - body - 2 - lift(-1), K);
      leg(a, CX + 1, body + 3, base - body - 2 - lift(1), K);
    }

    // ── 身體 ──
    if (girl || npc) {
      // 長袍／裙子：上窄下寬的梯形
      const top = body - 4, bot = npc ? body + 7 : body + 6;
      for (let y = top; y <= bot; y++) {
        const t = (y - top) / (bot - top), hw = 4.5 + t * 3.2;
        for (let x = Math.round(CX - hw); x <= Math.round(CX + hw - 1); x++) {
          const u = (x + 0.5 - CX) / hw, b = 0.62 - u * 0.28 - t * 0.25 + (Math.abs(u) > 0.82 ? -0.12 : 0);
          a.px(x, y, G.pick(K.top, b, x, y));
        }
      }
      // 腰帶
      for (let x = CX - 5; x <= CX + 4; x++) a.px(x, body, K.sash[x < CX ? 3 : 2]), a.px(x, body + 1, K.sash[1]);
      if (K.apron) a.slab(CX - 3, body + 2, 6, bot - body - 1, ramp('#ece4d0', 4, 0.3));
      if (girl && dir !== 'u') { a.px(CX - 1, body + 2, K.sash[3]); a.px(CX, body + 3, K.sash[2]); a.px(CX - 2, body + 3, K.sash[2]); } // 蝴蝶結
    } else {
      a.ball(CX, body, 5.6, 5, K.top);
      for (let x = CX - 5; x <= CX + 5; x++) { if (!a.has(x, body + 2)) continue; a.px(x, body + 2, K.sash[x < CX ? 3 : 2]); a.px(x, body + 3, K.sash[1]); }
      if (dir !== 'u') a.px(CX + 1, body + 4, K.sash[2]), a.px(CX + 1, body + 5, K.sash[1]);
    }

    // ── 手臂 ──
    const armR = monkey ? K.fur : K.top, swing = f === 1 ? 1 : f === 3 ? -1 : 0;
    if (dir === 'l') { a.ball(CX - 1 + swing * 2, body + 1, 2.2, 3.4, armR); a.ball(CX - 1 + swing * 2, body + 4, 1.6, 1.4, K.skin); }
    else {
      for (const s of [-1, 1]) {
        const ax = CX + s * 6.2, ay = body + 1 + (dir === 'd' ? s * swing * 0.6 : 0);
        a.ball(ax, ay, 2.2, 3.4, armR); a.ball(ax, ay + 3.2, 1.6, 1.4, K.skin);
      }
    }
    if (monkey && dir === 'u') tail(a, [[CX + 1, body + 4], [CX + 5, body + 3], [CX + 7, body - 1], [CX + 6, body - 4], [CX + 4, body - 4]], K.fur);

    // ── 頭 ──
    if (monkey) {
      if (dir !== 'u') for (const s of dir === 'l' ? [1] : [-1, 1]) a.ball(hx + s * 9, hy + 2, 2.4, 2.8, K.skin); // 耳朵
      a.ball(hx, hy, 9, 8.4, K.fur);
      a.ball(hx + 1, hy - 7.5, 2, 2.2, K.fur, { lift: 0.1 }); // 頭頂一撮毛
      if (dir === 'u') for (const s of [-1, 1]) a.ball(hx + s * 9, hy + 2, 2.2, 2.6, K.skin, { lift: -0.15 });
      if (dir === 'd') {
        const inHead = (x, y) => ((x + 0.5 - hx) / 9) ** 2 + ((y + 0.5 - hy) / 8.4) ** 2 <= 1;
        a.ball(hx, hy + 3.4, 6.6, 4.4, K.skin, { clip: inHead, lift: 0.05 });
        a.ball(hx - 2.7, hy + 0.4, 3.3, 3.2, K.skin, { clip: inHead, lift: 0.05 }); a.ball(hx + 2.7, hy + 0.4, 3.3, 3.2, K.skin, { clip: inHead, lift: 0.05 });
        eye(a, hx - 4, hy + 1, K.eye); eye(a, hx + 2, hy + 1, K.eye);
        a.px(hx - 1, hy + 5, rgb('#7a3a26')); a.px(hx, hy + 5, rgb('#7a3a26')); a.px(hx - 1, hy + 4, K.skin[1]);
      } else if (dir === 'l') {
        const inHead = (x, y) => ((x + 0.5 - hx) / 9) ** 2 + ((y + 0.5 - hy) / 8.4) ** 2 <= 1;
        a.ball(hx - 4, hy + 3, 5, 4.3, K.skin, { clip: inHead, lift: 0.05 }); a.ball(hx - 4.5, hy + 0.2, 3.2, 3, K.skin, { clip: inHead, lift: 0.05 });
        eye(a, hx - 6, hy + 1, K.eye); a.px(hx - 8, hy + 5, rgb('#7a3a26')); a.px(hx - 7, hy + 5, rgb('#7a3a26'));
      }
      // 金箍：沿著頭的弧度的一圈金色
      for (let x = hx - 9; x <= hx + 9; x++) for (const dy of [0, 1]) {
        const y = hy - 4 + dy + Math.round(Math.abs(x - hx) * Math.abs(x - hx) / 40);
        if (!a.has(x, y)) continue; a.px(x, y, K.band[dy ? 1 : (x < hx ? 4 : 3)]);
      }
      if (dir === 'd') { a.px(hx - 1, hy - 4, rgb('#e8402e')); a.px(hx, hy - 4, rgb('#e8402e')); }
    } else {
      // 人：先畫頭髮的大輪廓，再把臉畫上去
      const face = (x, y) => ((x + 0.5 - hx) / 8.6) ** 2 + ((y + 0.5 - hy) / 8) ** 2 <= 1;
      if (girl) for (const s of dir === 'l' ? [1] : [-1, 1]) {
        const bx = dir === 'l' ? hx + 6 : hx + s * 7.5;
        a.ball(bx, hy - 7, 3.6, 3.4, K.hair, { lift: 0.06 }); // 髮髻
        a.px(bx - 1, hy - 4, K.band[3]); a.px(bx, hy - 4, K.band[2]); a.px(bx + 1, hy - 4, K.band[2]);
      }
      a.ball(hx, hy, 8.6, 8, HAIR);
      if (dir !== 'u') {
        const fx = dir === 'l' ? hx - 2.5 : hx, fw = dir === 'l' ? 6.2 : 7.2;
        // 臉：瀏海下緣做成鋸齒，看起來像一撮一撮的頭髮
        const fringe = x => hy - 3 + ((x * 7) % 3 === 0 ? 1 : 0) + (dir === 'l' && x > hx ? 2 : 0);
        a.ball(fx, hy + 2.2, fw, 6.2, K.skin, { clip: (x, y) => face(x, y) && y >= fringe(x) && (dir !== 'l' || x <= hx + 3), lift: 0.08 });
        if (dir === 'd') {
          eye(a, hx - 4, hy + 1, K.eye); eye(a, hx + 2, hy + 1, K.eye);
          if (girl) { a.px(hx - 6, hy + 4, rgb('#ff8aa0')); a.px(hx - 5, hy + 4, rgb('#ff8aa0')); a.px(hx + 4, hy + 4, rgb('#ff8aa0')); a.px(hx + 5, hy + 4, rgb('#ff8aa0')); }
          a.px(hx - 1, hy + 5, rgb('#b04a3a'));
        } else {
          eye(a, hx - 6, hy + 1, K.eye);
          if (girl) { a.px(hx - 8, hy + 4, rgb('#ff8aa0')); a.px(hx - 7, hy + 4, rgb('#ff8aa0')); }
          a.px(hx - 8, hy + 5, rgb('#b04a3a'));
        }
      }
      if (girl) for (const s of dir === 'l' ? [1] : [-1, 1]) { const hx2 = dir === 'l' ? hx + 2 : hx + s * 3; a.px(hx2, hy - 8, K.horn[3]); a.px(hx2, hy - 9, K.horn[2]); a.px(hx2 + (s > 0 ? 1 : -1) * 0, hy - 10, K.horn[1]); } // 小龍角
      if (K.beard && dir !== 'u') {
        const bx = dir === 'l' ? hx - 3 : hx;
        a.ball(bx, hy + 7, 4.6, 4.2, K.beard, { lift: 0.1 }); a.ball(bx, hy + 10.5, 2.6, 2.6, K.beard, { lift: 0.05 });
        a.px(bx - 1, hy + 5, rgb('#b04a3a'));
      }
      if (K.hatType === 'cap') { a.ball(hx, hy - 5.5, 7.4, 4, K.hat, { clip: (x, y) => y <= hy - 3 }); for (let x = hx - 7; x <= hx + 6; x++) a.px(x, hy - 3, K.hat[1]); }
      if (K.hatType === 'straw') {
        // 斗笠：寬圓錐
        for (let y = hy - 10; y <= hy - 2; y++) { const t = (y - (hy - 10)) / 8, hw = 1 + t * 12; for (let x = Math.round(hx - hw); x <= Math.round(hx + hw); x++) a.px(x, y, G.pick(K.hat, 0.75 - t * 0.35 - (x - hx) / 40, x, y)); }
        for (let x = hx - 12; x <= hx + 12; x += 3) a.px(x, hy - 2, K.hat[1]);
      }
      if (K.hatType === 'bun' && dir !== 'l') a.ball(hx, hy - 8, 3.4, 2.8, K.hair, { lift: 0.08 });
    }
    if (K.staff) { for (let y = hy - 4; y <= base; y++) a.px(CX + 9, y, y < hy - 1 ? rgb('#c0392b') : G.pick(ramp('#7a4a22'), 0.6, CX + 9, y)); a.ball(CX + 9, hy - 5, 2, 2, ramp('#e8c04a')); }
    a.seams(0.8);
    return a.outline().canvas();
  }

  // 主角：spr.hero[角色][方向 0下 1上 2左 3右][影格 0~3]
  G.spr.hero = HEROES.map(K => {
    const d = [0, 1, 2, 3].map(f => chibi(K, 'd', f)), u = [0, 1, 2, 3].map(f => chibi(K, 'u', f)), l = [0, 1, 2, 3].map(f => chibi(K, 'l', f));
    return [d, u, l, l.map(flip)];
  });
  G.spr.heroAnchor = [CX, CH - 1];
  G.spr.npc = {}; for (const k in NPCS) G.spr.npc[k] = [0, 2].map(f => chibi(NPCS[k], 'd', f));
})();

// ───────────── 敵人、寶箱、道具、介面圖示（和角色一樣的精緻像素畫，尺寸是舊版 16 點圖的 1.5 倍） ─────────────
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

  // ── 寶箱 24x22 ──
  G.spr.chest = [0, 1].map(open => {
    const a = new Art(24, 22);
    fill(a, C.wood, () => true, 2, 10, 21, 20, { lift: -0.05 });
    for (let x = 2; x <= 21; x++) { a.px(x, 15, C.wood[1]); a.px(x, 16, C.wood[3]); }
    if (open) {
      a.rect(3, 6, 18, 4, rgb('#2a160a')); a.rect(4, 8, 16, 2, rgb('#140a04'));
      for (const [x, y] of [[7, 7], [11, 8], [15, 7], [9, 9], [13, 9]]) { a.px(x, y, C.gold[3]); a.px(x + 1, y, C.gold[4]); }
      fill(a, C.wood, () => true, 2, 1, 21, 5, { lift: -0.12 }); for (let x = 2; x <= 21; x++) a.px(x, 5, C.wood[1]);
      for (const bx of [5, 17]) for (let y = 1; y <= 5; y++) { a.px(bx, y, C.gold[2]); a.px(bx + 1, y, C.gold[1]); }
    } else {
      a.ball(11.5, 10, 10.5, 7, C.wood, { clip: (x, y) => y < 10, lift: 0.08 });
      for (let x = 2; x <= 21; x++) { a.px(x, 9, C.gold[1]); a.px(x, 10, C.gold[3]); }
    }
    for (const bx of [5, 17]) for (let y = open ? 10 : 3; y <= 20; y++) { if (!a.has(bx, y)) continue; a.px(bx, y, C.gold[y < 11 ? 4 : 3]); a.px(bx + 1, y, C.gold[y < 11 ? 2 : 1]); }
    if (!open) { a.rect(10, 8, 4, 5, C.gold[3]); a.px(10, 8, C.gold[4]); a.px(13, 12, C.gold[1]); a.px(11, 10, D); a.px(12, 10, D); a.px(11, 11, D); }
    return a.outline(0.28).canvas();
  });

  // ── 鬼火小妖（會飄的白色小幽靈）24x26，兩格 ──
  G.spr.ghost = [0, 1].map(f => {
    const a = new Art(24, 26);
    const tail = x => 19 + Math.round(Math.sin((x + f * 2.5) * 0.85) * 1.6);
    a.ball(12, 10, 8.5, 8.5, C.ghost, { lift: 0.14 });
    fill(a, C.ghost, (x, y) => y <= tail(x) && !a.has(x, y), 4, 10, 20, 22, { lift: 0.02, gx: 0.36, gy: 0.2 });
    a.px(2 + f, 13, C.ghost[3]); a.px(3, 13, C.ghost[3]); a.px(3, 14, C.ghost[2]); a.px(21 - f, 12, C.ghost[2]); a.px(20, 12, C.ghost[2]); a.px(20, 13, C.ghost[1]);
    for (const ex of [8, 14]) { a.rect(ex, 8, 2, 4, rgb('#262448')); a.px(ex, 8, rgb('#5a5890')); }
    a.px(6, 13, rgb('#f0a0c0')); a.px(7, 13, rgb('#f0a0c0')); a.px(16, 13, rgb('#f0a0c0')); a.px(17, 13, rgb('#f0a0c0'));
    a.px(11, 14, rgb('#a8344a')); a.px(12, 14, rgb('#a8344a')); a.px(4, 5, C.ghost[4]); a.px(5, 4, C.ghost[4]);
    return a.outline(0.34).canvas();
  });

  // ── 木閂門（野外的單向門）24x30：兩根門柱夾著一扇木板門，中間一道橫閂 ──
  G.spr.bargate = (() => {
    const a = new Art(24, 30), WD = ramp('#9a6634', 5, 0.32), PO = ramp('#6e4a2c', 4, 0.3), IR = ramp('#7a7e8e', 3, 0.3);
    for (let y = 7; y < 28; y++) for (let x = 3; x < 21; x++) { const pl = (x - 3) % 4; a.px(x, y, pl === 0 ? WD[0] : pick(WD, 0.58 - (y - 7) / 21 * 0.25 + (pl === 1 ? 0.1 : 0) + (hash2(x / 4 | 0, 0, 33) - 0.5) * 0.2, x, y)); }
    for (let x = 3; x < 21; x++) { a.px(x, 6 + ((x / 4 | 0) % 2), WD[3]); }      // 木板頂端參差不齊
    a.slab(0, 3, 3, 26, PO, { lift: 0.05 }).slab(21, 3, 3, 26, PO, { lift: -0.1 }); a.rect(0, 2, 3, 1, PO[3]).rect(21, 2, 3, 1, PO[3]); // 門柱
    a.slab(1, 15, 22, 3, IR, { lift: 0.1 }); a.rect(1, 17, 22, 1, IR[0]);           // 橫閂
    for (const x of [6, 17]) { a.px(x, 16, rgb('#d8dce8')); }
    return a.outline(0.3).canvas();
  })();
  // ── 石墩（推得動的方石，迷宮機關）24x30：上面是平的頂面，正面刻一圈雲紋 ──
  G.spr.block = (() => {
    const a = new Art(24, 30), SB = ramp('#8a8698', 5, 0.34), TOP = ramp('#a8a4b6', 5, 0.26), CV = rgb('#55516a');
    a.slab(1, 9, 22, 20, SB, { gx: 0.34, gy: 0.3, noise: 0.07, seed: 91 });                // 正面
    a.slab(1, 2, 22, 8, TOP, { lift: 0.14, gy: 0.2, noise: 0.05, seed: 92 });               // 頂面
    a.rect(1, 9, 22, 1, TOP[0]);
    for (let i = 0; i < 40; i++) { const t = i / 40 * Math.PI * 3.2, r = 1 + t * 1.25; a.px(12 + Math.cos(t) * r, 19 + Math.sin(t) * r * 0.85, CV); } // 雲紋
    for (const [x, y] of [[3, 11], [20, 11], [3, 26], [20, 26]]) a.px(x, y, SB[4]);
    for (let x = 2; x < 22; x += 5) a.px(x + (x % 2), 27, SB[0]);
    return a.outline(0.3).canvas();
  })();
  // ── 踩板 22x22：[light|heavy][0 浮起、1 踩下去]。綠玉踩板踩一下就卡住；紅銅重踩板要一直壓著（四角有鉚釘） ──
  G.spr.plate = {};
  for (const [k, col] of [['light', '#4fa884'], ['heavy', '#b0583a']]) G.spr.plate[k] = [0, 1].map(dn => {
    const a = new Art(22, 22), R = ramp(col, 5, 0.36), RIM = ramp('#5e5a6c', 4, 0.26);
    a.slab(0, 0, 22, 22, RIM, { gx: 0.2, gy: 0.2, lift: -0.05 });                         // 地上挖出來的方框
    if (dn) { a.slab(3, 4, 16, 15, R, { lift: -0.22, gx: 0.15, gy: 0.15 }); a.rect(3, 3, 16, 1, RIM[0]); a.rect(2, 3, 1, 16, RIM[0]); }
    else { a.slab(2, 1, 18, 17, R, { lift: 0.1 }); a.rect(2, 18, 18, 2, R[0]); a.rect(2, 1, 18, 1, R[4]); }
    const cy = dn ? 11 : 9, Rc = dn ? R[1] : R[3];
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const d = Math.hypot(x, y); if (d > 2.2 && d < 3.4) a.px(11 + x, cy + y, Rc); }
    if (k === 'heavy') for (const [x, y] of [[4, 3], [17, 3], [4, 15], [17, 15]]) a.px(x, y + (dn ? 2 : 0), rgb(dn ? '#6a3a2a' : '#f0c890'));
    return a.canvas();
  });

  // ── 霧鬼（迷霧竹林）：罩著一層霧的長袍幽影，臉是一個黑洞，裡面兩點青光；下襬散成三條霧尾 24x30，兩格 ──
  G.spr.mistghost = [0, 1].map(f => {
    const a = new Art(24, 30), M = ramp('#a6c4bc', 5, 0.36), H = rgb('#1a2430'), E = rgb('#9ff8ec');
    a.ball(12, 9, 7.5, 8, M, { lift: 0.12 });
    const edge = y => 7.5 + (y - 9) * 0.32;                                              // 越往下越寬的袍子
    fill(a, M, (x, y) => { if (a.has(x, y)) return false; const w = edge(y); if (Math.abs(x + 0.5 - 12) > w) return false; if (y < 21) return true; const k = Math.sin((x + f * 3) * 0.95) * 2.2 + 24.5; return y <= k; }, 2, 9, 21, 28, { lift: 0.04, gx: 0.34, gy: 0.3 });
    for (const [x, len] of [[5, 2], [11, 3], [17, 2]]) for (let i = 0; i < len; i++) a.px(x + ((i + f) % 2), 26 + i, M[1], 170 - i * 50); // 霧尾的尾巴（半透明）
    for (let y = 5; y <= 13; y++) for (let x = 7; x <= 16; x++) { const u = (x + 0.5 - 12) / 4.6, v = (y + 0.5 - 10) / 4.2; if (u * u + v * v <= 1) a.px(x, y, H); } // 兜帽裡黑漆漆的臉
    a.rect(9, 9, 2, 2, E).rect(13 + f, 9, 2, 2, E); a.px(9, 9, rgb('#ffffff')); a.px(13 + f, 9, rgb('#ffffff')); // 兩點青光
    for (const [x, y] of [[3 - f, 15], [2 - f, 16], [20 + f, 15], [21 + f, 16]]) a.px(x, y, M[2], 190);      // 兩邊飄著的袖子
    a.px(8, 3, M[4]); a.px(9, 2, M[4]); a.px(10, 2, M[4]);
    return a.outline(0.3).canvas();
  });

  // ── 地鑽妖：從地洞冒出來吐火 24x26；[0] 冒出、[1] 只剩地洞 ──
  function hole(a, water) {
    for (let y = 19; y <= 25; y++) for (let x = 1; x <= 22; x++) {
      const u = (x + 0.5 - 12) / 10.5, v = (y + 0.5 - 22.5) / 3.2, r = u * u + v * v; if (r > 1) continue;
      if (water) { if (r > 0.62) a.px(x, y, rgb(y < 22 ? '#d8f0ff' : '#a8d4f0'), 210); else if (r > 0.3) a.px(x, y, rgb('#1a3c6a'), 150); else a.px(x, y, rgb('#0e2448'), 200); }
      else a.px(x, y, r > 0.55 ? pick(C.dirt, 0.75 - (y - 19) * 0.08, x, y) : rgb(r > 0.3 ? '#2a1a14' : '#140c10'));
    }
  }
  // 在水裡的地鑽妖：先畫水波，再疊上身體，最後把前半圈水波蓋回去
  function finish(a, water) {
    a.outline(0.3); if (!water) return a.canvas();
    const b = new Art(24, 26); hole(b, true);
    for (let i = 0; i < a.d.length; i += 4) if (a.d[i + 3]) { const y = (i / 4 / 24) | 0; if (y > 22) continue; for (let k = 0; k < 4; k++) b.d[i + k] = a.d[i + k]; }
    return b.canvas();
  }
  function turret(down, water) {
    const a = new Art(24, 26); if (!water) hole(a);
    if (down) { a.px(9, 21, C.imp[1]); a.px(14, 21, C.imp[1]); a.px(9, 22, rgb('#ffd84a')); a.px(14, 22, rgb('#ffd84a')); return finish(a, water); }
    fill(a, C.imp, (x, y) => Math.abs(x + 0.5 - 12) <= 5 - (y > 20 ? 0 : 0), 7, 12, 16, 22, { lift: 0.04 });
    fill(a, C.impB, (x, y) => Math.abs(x + 0.5 - 12) <= 2.5, 9, 13, 14, 22, { lift: 0.05 });
    for (let y = 15; y <= 21; y += 2) for (let x = 10; x <= 13; x++) a.px(x, y, C.impB[0]);
    a.ball(12, 8, 8, 7, C.imp, { lift: 0.1 });
    for (const [hx, s] of [[6, -1], [17, 1]]) { a.px(hx, 3, C.gold[2]); a.px(hx, 2, C.gold[3]); a.px(hx + s, 1, C.gold[4]); a.px(hx + s, 0, C.gold[4]); a.px(hx + s, 2, C.gold[2]); }
    for (const ex of [8, 14]) { a.rect(ex, 6, 2, 3, rgb('#ffe85a')); a.px(ex + (ex < 12 ? 1 : 0), 7, D); a.px(ex + (ex < 12 ? 1 : 0), 8, D); }
    a.rect(8, 11, 8, 2, rgb('#3a1a5a')); a.px(9, 11, rgb('#ffffff')); a.px(14, 11, rgb('#ffffff'));
    a.seams(0.8);
    return finish(a, water);
  }
  G.spr.turret = [0, 1].map(d => turret(d, false)); G.spr.turretW = [0, 1].map(d => turret(d, true));

  // ── 紅鬼弓手 24x26（[0] 面向左、[1] 面向右） ──
  const archer = (() => {
    const a = new Art(24, 26);
    a.rect(8, 22, 3, 3, rgb('#2a1a14')); a.rect(13, 22, 3, 3, rgb('#2a1a14')); a.px(8, 22, rgb('#4a3020')); a.px(13, 22, rgb('#4a3020'));
    fill(a, C.tunic, (x, y) => Math.abs(x + 0.5 - 12) <= 4.5 + (y - 14) * 0.2, 7, 14, 17, 21);
    for (let x = 7; x <= 16; x++) a.px(x, 19, C.gold[x < 10 ? 3 : 2]);
    fill(a, C.wood, (x, y) => true, 17, 12, 19, 20, { lift: -0.05 }); for (const x of [17, 18, 19]) { a.px(x, 10, C.bone[2]); a.px(x, 11, C.bone[1]); }
    a.ball(12, 9, 8, 7, C.oni, { lift: 0.1 });
    for (const [hx, s] of [[7, -1], [16, 1]]) { a.px(hx, 2, C.bone[2]); a.px(hx, 1, C.bone[2]); a.px(hx + s, 0, C.bone[1]); a.px(hx + 1, 2, C.bone[1]); }
    a.rect(6, 7, 3, 3, rgb('#ffffff')); a.px(6, 8, D); a.px(6, 9, D); a.rect(12, 7, 2, 3, rgb('#ffffff')); a.px(12, 8, D); a.px(12, 9, D);
    a.px(5, 6, C.oni[0]); a.px(6, 6, C.oni[0]); a.px(7, 6, C.oni[0]); a.px(12, 6, C.oni[0]); a.px(13, 6, C.oni[0]);
    a.rect(6, 12, 5, 1, rgb('#5a1410')); a.px(6, 13, rgb('#ffffff')); a.px(10, 13, rgb('#ffffff'));
    for (let y = 5; y <= 21; y++) { const x = 3 - Math.round(Math.sin((y - 5) / 16 * Math.PI) * 2.4); a.px(x, y, C.wood[y < 13 ? 3 : 1]); a.px(x + 1, y, C.wood[y < 13 ? 2 : 0]); }
    a.line(4, 5, 4, 21, C.bone[2]); a.rect(4, 13, 4, 2, C.oni[2]); a.px(4, 13, C.oni[3]);
    a.seams(0.8);
    return a.outline(0.3).canvas();
  })();
  G.spr.archer = [archer, flip(archer)];

  // ── 投射物 ──
  function orbShot(R, core) {
    const a = new Art(14, 14);
    for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) { const d = Math.hypot(x + 0.5 - 7, y + 0.5 - 7); if (d < 6.8 && d >= 5) a.px(x, y, R[2], 110); }
    a.ball(7, 7, 5, 5, R, { lift: 0.18 }); a.ball(6.5, 6.5, 2.6, 2.6, [rgb(core), rgb(core)]); a.px(5, 5, rgb('#ffffff'));
    return a.canvas();
  }
  G.spr.fire = orbShot(C.fire, '#fff0b0'); G.spr.bolt = orbShot(C.bolt, '#d8f4ff');
  const arrow = (() => {
    const a = new Art(18, 7);
    for (let x = 4; x <= 15; x++) { a.px(x, 3, C.wood[2]); }
    a.px(0, 3, C.steel[3]); a.px(1, 2, C.steel[3]); a.px(1, 3, C.steel[2]); a.px(1, 4, C.steel[1]); a.px(2, 2, C.steel[2]); a.px(2, 3, C.steel[2]); a.px(2, 4, C.steel[0]); a.px(3, 3, C.steel[1]);
    for (const [x, y] of [[13, 1], [14, 1], [15, 2], [14, 2], [13, 5], [14, 5], [15, 4], [14, 4], [16, 2], [16, 4]]) a.px(x, y, y < 3 ? rgb('#f4f4f4') : rgb('#c8c8d8'));
    return a.outline(0.3).canvas();
  })();
  G.spr.arrow = [arrow, flip(arrow)];

  // ── 道具 ──
  G.spr.coin = (() => {
    const a = new Art(12, 12); a.ball(6, 6, 5.5, 5.5, C.gold, { lift: 0.1 });
    for (let y = 2; y <= 9; y++) for (let x = 2; x <= 9; x++) { const d = Math.hypot(x + 0.5 - 6, y + 0.5 - 6); if (d > 3.6 && d < 4.4) a.px(x, y, C.gold[1]); }
    a.rect(5, 5, 2, 2, rgb('#5a3608')); a.px(3, 3, C.gold[4]); a.px(4, 2, C.gold[4]);
    return a.outline(0.3).canvas();
  })();
  G.spr.tal = (() => {
    const a = new Art(12, 15); fill(a, C.paper, () => true, 2, 0, 9, 14, { lift: 0.06 });
    const r = C.red[2]; a.rect(5, 2, 2, 10, r); a.rect(3, 4, 6, 1, r); a.rect(3, 8, 6, 1, r); a.px(4, 11, r); a.px(7, 11, r); a.px(5, 13, C.red[1]); a.px(6, 13, C.red[1]);
    for (let x = 2; x <= 9; x++) a.px(x, 0, C.paper[0]);
    return a.outline(0.3).canvas();
  })();
  G.spr.pill = (() => { // 仙丹葫蘆
    const a = new Art(12, 15);
    a.ball(6, 10, 4.6, 4.4, C.red, { lift: 0.08 }); a.ball(6, 5, 3.1, 2.9, C.red, { lift: 0.12 });
    for (let x = 3; x <= 8; x++) a.px(x, 7, C.gold[x < 6 ? 4 : 2]); a.px(5, 8, C.gold[2]); a.px(6, 8, C.gold[2]); a.px(5, 9, C.gold[1]);
    a.px(6, 1, C.wood[1]); a.px(6, 2, C.wood[2]); a.px(7, 1, C.wood[3]); a.px(4, 9, rgb('#ffb0a0')); a.px(4, 4, rgb('#ffb0a0'));
    return a.outline(0.3).canvas();
  })();
  G.spr.orb = orbShot(C.orb, '#f0e0ff');
  G.spr.heart = [0, 1, 2].map(mode => {
    const a = new Art(13, 12), rows = ['..XXX.XXX..', '.XXXXXXXXX.', 'XXXXXXXXXXX', 'XXXXXXXXXXX', 'XXXXXXXXXXX', '.XXXXXXXXX.', '..XXXXXXX..', '...XXXXX...', '....XXX....', '.....X.....'];
    rows.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch !== 'X') return; const x = i + 1, y = j + 1, full = mode === 2 || (mode === 1 && i < 5);
      const b = 0.72 - j * 0.06 - (i > 6 ? 0.08 : 0);
      a.px(x, y, full ? pick(C.heart, b, x, y) : pick(C.empty, b, x, y));
    }));
    if (mode) { a.px(3, 3, rgb('#ffd0d8')); a.px(4, 2, rgb('#ffb0bc')); a.px(3, 4, rgb('#ff8a9a')); }
    return a.outline(0.25).canvas();
  });
  G.spr.hpick = G.spr.heart[2];
  G.spr.token = (() => { // 土地公令牌
    const a = new Art(18, 21);
    fill(a, C.red, (x, y) => !(y > 17 && Math.abs(x + 0.5 - 9) > 20 - y), 1, 0, 16, 20, { lift: 0 });
    fill(a, C.gold, (x, y) => !(y > 15 && Math.abs(x + 0.5 - 9) > 17.5 - y), 3, 2, 14, 17, { lift: 0.08 });
    const r = C.red[1]; a.rect(8, 4, 2, 11, r); a.rect(5, 6, 8, 1, r); a.rect(5, 10, 8, 1, r); a.rect(6, 13, 6, 1, r);
    return a.outline(0.3).canvas();
  })();
  // ── 迷宮用：小鑰匙、大鑰匙、罐子 ──
  G.spr.key = (() => { // 小鑰匙 10x16：圓環握柄＋鑰匙齒
    const a = new Art(10, 16);
    for (let y = 0; y < 7; y++) for (let x = 0; x < 10; x++) { const d = Math.hypot(x + 0.5 - 5, y + 0.5 - 3.5); if (d < 3.6 && d > 1.6) a.px(x, y, pick(C.gold, 0.75 - y * 0.06 - (x > 5 ? 0.15 : 0), x, y)); }
    for (let y = 7; y < 15; y++) { a.px(4, y, C.gold[3]); a.px(5, y, C.gold[1]); }
    a.rect(6, 11, 2, 1, C.gold[2]); a.rect(6, 13, 3, 1, C.gold[2]); a.px(6, 14, C.gold[1]);
    return a.outline(0.3).canvas();
  })();
  G.spr.bigkey = (() => { // 大鑰匙 14x22：大圓環中間嵌紅寶石
    const a = new Art(14, 22);
    for (let y = 0; y < 11; y++) for (let x = 0; x < 14; x++) { const d = Math.hypot(x + 0.5 - 7, y + 0.5 - 5.5); if (d < 5.6 && d > 2.4) a.px(x, y, pick(C.gold, 0.8 - y * 0.05 - (x > 7 ? 0.15 : 0), x, y)); }
    a.ball(7, 5.5, 2.2, 2.2, C.red, { lift: 0.2 }); a.px(6, 4, rgb('#ffd0c8'));
    for (let y = 11; y < 21; y++) { a.px(6, y, C.gold[3]); a.px(7, y, C.gold[2]); a.px(8, y, C.gold[1]); }
    a.rect(9, 14, 3, 2, C.gold[2]); a.rect(9, 17, 4, 2, C.gold[2]); a.px(9, 19, C.gold[1]); a.rect(5, 11, 5, 1, C.gold[4]);
    return a.outline(0.3).canvas();
  })();
  G.spr.dmap = (() => { // 迷宮地圖 16x14：攤開的羊皮紙，畫著房間格和一個紅點
    const a = new Art(16, 14), PA = ramp('#e8d4a0', 5, 0.3), INK = rgb('#7a5a3a');
    a.slab(1, 2, 14, 10, PA, { gy: 0.3, noise: 0.06, seed: 141 });
    a.rect(0, 1, 2, 12, PA[1]); a.rect(14, 1, 2, 12, PA[1]); a.rect(0, 1, 1, 12, PA[0]); a.rect(15, 1, 1, 12, PA[0]);          // 兩邊捲起來的軸
    for (const [x, y] of [[3, 4], [7, 4], [11, 4], [7, 8], [3, 8]]) { a.rect(x, y, 3, 2, INK); }                                // 房間格
    a.rect(6, 5, 1, 1, INK); a.rect(10, 5, 1, 1, INK); a.rect(8, 6, 1, 2, INK); a.rect(6, 9, 1, 1, INK);                       // 通道
    a.rect(11, 8, 3, 2, C.red[2]);                                                                                              // 紅點：魔王房
    return a.outline(0.3).canvas();
  })();
  G.spr.compass = (() => { // 羅盤 14x14：銅框、白色盤面、紅色指針
    const a = new Art(14, 14), BR = ramp('#c89040', 5, 0.32), FACE = ramp('#f4f0e0', 3, 0.15);
    a.ball(7, 7, 6.6, 6.6, BR, { lift: 0.15 }); a.ball(7, 7, 4.6, 4.6, FACE, { lift: 0.1 });
    for (const [x, y] of [[7, 3], [7, 10], [3, 7], [10, 7]]) a.px(x, y, BR[1]);                                                 // 刻度
    a.px(7, 4, C.red[2]); a.px(7, 5, C.red[2]); a.px(6, 5, C.red[1]); a.px(8, 5, C.red[1]); a.px(7, 6, C.red[1]);               // 指北（紅）
    a.px(7, 8, rgb('#4a5060')); a.px(7, 9, rgb('#4a5060')); a.px(7, 7, BR[3]);                                                  // 指南、中心
    return a.outline(0.3).canvas();
  })();
  // 罐子 20x20：[0] 藍罐（打得破）、[1] 灰罐（打不破）
  G.spr.pot = [['#3a72c8', '#e8eef8'], ['#7c7a86', '#bcbac4']].map(([body, rim]) => {
    const a = new Art(20, 20), B = ramp(body, 5, 0.4), R = ramp(rim, 3, 0.2);
    a.ball(10, 12.5, 8, 6.8, B, { lift: 0.08 });
    for (let x = 5; x <= 14; x++) { a.px(x, 4, R[2]); a.px(x, 5, R[1]); } a.rect(6, 6, 8, 1, B[0]); a.rect(7, 3, 6, 1, R[1]);
    for (let x = 4; x <= 15; x++) if (a.has(x, 11)) a.px(x, 11, B[x < 9 ? 4 : 3]);
    for (let x = 4; x <= 15; x++) if (a.has(x, 13)) a.px(x, 13, B[1]);
    a.px(6, 9, rgb('#ffffff')); a.px(6, 10, R[2]); a.px(7, 8, R[2]);
    return a.outline(0.3).canvas();
  });
  // 道具框的圖示：旋風棍（繞著旋風的金箍棍）、水龍珠（裡面有一道浪的藍珠）
  G.spr.itemWhirl = (() => {
    const a = new Art(16, 18);
    for (let i = 0; i < 15; i++) { const x = 2 + i * 0.8 | 0, y = 16 - i; a.px(x, y, i < 3 || i > 11 ? C.gold[3] : C.red[2]); a.px(x + 1, y, i < 3 || i > 11 ? C.gold[1] : C.red[1]); }
    for (let k = 0; k < 26; k++) { const t = k / 26 * Math.PI * 3.2, r = 2 + k * 0.22, x = Math.round(8 + Math.cos(t) * r), y = Math.round(9 + Math.sin(t) * r * 0.7); a.px(x, y, rgb(k < 9 ? '#ffffff' : k < 18 ? '#bdf6ff' : '#5ec8f0')); }
    return a.outline(0.3).canvas();
  })();
  G.spr.itemWater = (() => {
    const a = new Art(16, 16);
    a.ball(8, 8, 6.6, 6.6, C.bolt, { lift: 0.12 });
    for (let x = 3; x <= 12; x++) { const y = Math.round(9 + Math.sin(x * 0.9) * 1.4); if (a.has(x, y)) a.px(x, y, rgb('#d8f4ff')); }
    a.px(5, 4, rgb('#ffffff')); a.px(6, 4, rgb('#ffffff')); a.px(5, 5, rgb('#d8f4ff'));
    return a.outline(0.3).canvas();
  })();
  // ── 第 1 隻魔王：青竹妖 48x66，兩格（竹葉手臂上下擺動） ──
  // 粗竹竿身體（一節一節）、上半段一張生氣的臉、頭頂一大叢竹葉、兩側竹葉手臂、底下露出土和竹根
  const BB = ramp('#5aa83a', 6, 0.42), BL = ramp('#3e8a34', 6, 0.44), BLL = ramp('#7cc850', 5, 0.38);
  G.spr.bossBamboo = [0, 1].map(f => {
    const a = new Art(48, 66);
    const blade = (x0, y0, ang, len, R, w) => { // 一片細長的竹葉：從根部往尖端收細
      for (let t = 0; t < len; t++) { const x = Math.round(x0 + Math.cos(ang) * t), y = Math.round(y0 + Math.sin(ang) * t + (t * t) / (len * 3.2)), ww = Math.max(1, Math.round(w * (1 - t / len) + 0.4)); for (let k = 0; k < ww; k++) a.px(x, y + k, R[Math.min(R.length - 1, 2 + (k === 0 ? 2 : 0) - (t > len * 0.7 ? 1 : 0))]); }
    };
    // 頭頂的竹葉（後面一層暗、前面一層亮）
    for (const [x, y, ang, len] of [[24, 14, -2.6, 16], [24, 14, -0.55, 16], [22, 12, -2.0, 14], [26, 12, -1.1, 14], [24, 10, -1.57, 12]]) blade(x, y, ang, len, BL, 3);
    for (const [x, y, ang, len] of [[23, 16, -2.9, 13], [25, 16, -0.25, 13], [24, 13, -1.9, 11], [24, 13, -1.25, 11]]) blade(x, y, ang, len, BLL, 3);
    // 竹竿身體：左亮右暗，每 11 點一圈竹節
    for (let y = 15; y <= 60; y++) for (let x = 13; x <= 34; x++) {
      const u = (x - 13) / 21, node = (y - 15) % 11, edge = u < 0.08 || u > 0.92;
      let v = 0.72 - u * 0.5 + (u < 0.25 ? 0.08 : 0);
      if (node === 0) v -= 0.32; else if (node === 1) v += 0.18;
      a.px(x, y, edge ? BB[0] : pick(BB, v, x, y));
    }
    // 竹葉手臂（第 1 格往上舉、第 2 格往下擺）
    const arm = f ? 0.35 : -0.25;
    blade(13, 34, Math.PI + 0.35 + arm, 15, BL, 4); blade(34, 34, -0.35 - arm, 15, BL, 4);
    blade(13, 36, Math.PI + 0.6 + arm, 11, BLL, 3); blade(34, 36, -0.6 - arm, 11, BLL, 3);
    // 臉：斜斜的粗眉、白眼紅瞳、鋸齒狀的嘴
    const D2 = rgb('#1a2a14');
    for (let i = 0; i < 6; i++) { a.px(16 + i, 22 + (i >> 1), D2); a.px(16 + i, 23 + (i >> 1), D2); a.px(31 - i, 22 + (i >> 1), D2); a.px(31 - i, 23 + (i >> 1), D2); }
    for (const ex of [17, 26]) { a.rect(ex, 26, 5, 4, rgb('#fff6d8')); a.rect(ex + (ex < 24 ? 2 : 1), 27, 2, 3, rgb('#e8302a')); a.px(ex + (ex < 24 ? 2 : 1), 27, rgb('#ffd0c0')); }
    for (let x = 17; x <= 30; x++) { a.px(x, 34, D2); a.px(x, 35 + ((x & 1) ? 1 : 0), D2); if (!(x & 1) && x > 17 && x < 30) a.px(x, 36, rgb('#f4f4e8')); }
    // 底部的土堆和竹根
    for (let y = 58; y <= 65; y++) for (let x = 4; x <= 43; x++) { const u = (x + 0.5 - 24) / 20, v = (y + 0.5 - 63) / 4; if (u * u + v * v <= 1) a.px(x, y, pick(C.dirt, 0.7 - (y - 58) * 0.06, x, y)); }
    for (const [x, d] of [[12, -1], [35, 1]]) for (let k = 0; k < 6; k++) a.px(x + d * k, 59 + (k >> 1), BB[1]);
    a.seams(0.82);
    return a.outline(0.3).canvas();
  });
  // 竹筍精（魔王召喚的小怪）20x22，兩格（蹲、跳）
  G.spr.shoot = [0, 1].map(f => {
    const a = new Art(20, 22), H2 = ramp('#a8743e', 5, 0.36), G2 = ramp('#8ab83a', 4, 0.36), base = f ? 18 : 20;
    for (let y = 2; y <= base; y++) { const hw = Math.max(0, (y - 2) / (base - 2) * 7.5); for (let x = Math.round(10 - hw); x <= Math.round(9 + hw); x++) { const layer = ((y - 2) / 4 | 0) + (x < 10 ? 0 : 1); a.px(x, y, layer % 2 ? pick(H2, 0.6 - (x - 3) / 15 * 0.4, x, y) : pick(G2, 0.7 - (x - 3) / 15 * 0.4, x, y)); } }
    for (const ex of [7, 11]) { a.rect(ex, base - 7, 2, 3, rgb('#ffffff')); a.px(ex + (ex < 10 ? 1 : 0), base - 6, rgb('#1a1020')); a.px(ex + (ex < 10 ? 1 : 0), base - 5, rgb('#1a1020')); }
    a.rect(6, base + 1, 3, 1, H2[0]); a.rect(11, base + 1, 3, 1, H2[0]);
    return a.outline(0.3).canvas();
  });
  // 從地裡冒出來的竹刺 14x26
  G.spr.spike = (() => {
    const a = new Art(14, 26);
    for (let y = 0; y <= 25; y++) { const hw = y < 8 ? y * 0.45 : 3.6; for (let x = Math.round(7 - hw); x <= Math.round(6 + hw); x++) a.px(x, y, y < 3 ? rgb('#f4f0d0') : pick(BB, 0.75 - (x - 3) / 8 * 0.5 + ((y - 4) % 9 === 0 ? -0.3 : 0), x, y)); }
    for (let x = 2; x <= 11; x++) a.px(x, 25, C.dirt[1]);
    return a.outline(0.3).canvas();
  })();
  // 青竹妖射出的竹葉鏢 12x8（朝右；畫的時候依方向旋轉）
  G.spr.leafdart = (() => {
    const a = new Art(12, 8);
    for (let x = 0; x < 12; x++) { const hw = Math.sin(x / 11 * Math.PI) * 2.6; for (let y = Math.round(4 - hw); y <= Math.round(3 + hw); y++) a.px(x, y, y < 4 ? BLL[3] : BL[2]); }
    for (let x = 1; x < 11; x++) a.px(x, 4, BL[0]);
    return a.outline(0.3).canvas();
  })();
  // 霹靂彈：黑色圓彈＋引信；[0][1] 兩格引信火花交替
  G.spr.bombObj = [0, 1].map(f => {
    const a = new Art(16, 17), K2 = ramp('#3a3a4a', 5, 0.4);
    a.ball(8, 10, 6.4, 6.2, K2, { lift: 0.1 }); a.px(5, 7, rgb('#ffffff')); a.px(6, 6, rgb('#c8c8d8')); a.px(5, 8, rgb('#a8a8b8'));
    a.rect(7, 3, 3, 2, C.gold[1]); a.px(8, 2, C.wood[2]); a.px(9, 1, C.wood[2]);
    const sp = f ? [[10, 0], [11, 1], [9, 0]] : [[10, 1], [11, 0], [12, 1]];
    for (const [x, y] of sp) a.px(x, y, rgb(f ? '#ffe066' : '#ff8a2a'));
    return a.outline(0.3).canvas();
  });
  G.spr.itemBomb = G.spr.bombObj[0];
  // 蟠桃 14x14：粉紅的桃子、一片綠葉
  G.spr.peach = (() => {
    const a = new Art(14, 15), P = ramp('#f08aa0', 5, 0.36);
    a.ball(7, 9, 5.8, 5.2, P, { lift: 0.12 }); for (let y = 5; y <= 13; y++) if (a.has(7, y)) a.px(7, y, P[1]);
    a.px(4, 7, rgb('#ffe0e8')); a.px(5, 6, rgb('#ffe0e8')); a.px(9, 12, rgb('#e8a040'));
    for (let k = 0; k < 5; k++) { a.px(8 + k, 3 - (k >> 1), BLL[3]); a.px(8 + k, 4 - (k >> 1), BL[2]); }
    a.px(7, 3, C.wood[1]); a.px(7, 4, C.wood[2]);
    return a.outline(0.3).canvas();
  })();
  // ═══════ 第 2 區：赤沙河／河底水府 ═══════
  // 河童 22x25，兩格（走路）：綠色圓頭、頭頂一圈黑髮圍著白色碟子、黃色鳥嘴、背後露出龜殼邊
  const KG = ramp('#5aa84a', 6, 0.42), KS = ramp('#8a6a3a', 5, 0.36), KY = ramp('#f0c040', 4, 0.32);
  G.spr.kappa = [0, 1].map(f => {
    const a = new Art(22, 25);
    a.ball(11, 18, 7, 5.5, KS, { lift: -0.05 });                         // 背後的龜殼
    a.ball(11, 17, 5.5, 5, KG, { lift: 0.05 });                          // 身體
    for (const [x, d] of [[7, f ? -1 : 0], [14, f ? 0 : -1]]) a.rect(x, 22 + d, 2, 2 - d, KG[1]); // 腳
    a.ball(11, 9, 7.2, 6.6, KG, { lift: 0.12 });                         // 頭
    for (let x = 4; x <= 18; x++) { const y = 3 + Math.round(Math.abs(x - 11) * 0.12); a.px(x, y, rgb('#1e1a2a')); if (x % 2) a.px(x, y + 1, rgb('#1e1a2a')); } // 一圈頭髮
    a.ball(11, 3, 4.2, 1.8, [rgb('#c8d4dc'), rgb('#e4ecf0'), rgb('#ffffff')], { lift: 0.2 }); // 頭頂的碟子
    for (const ex of [7, 13]) { a.rect(ex, 8, 3, 3, rgb('#ffffff')); a.rect(ex + 1, 9, 2, 2, rgb('#1a1020')); }
    a.ball(11, 13, 3, 1.8, KY, { lift: 0.1 }); a.px(10, 13, KY[0]); a.px(11, 13, KY[0]); a.px(12, 13, KY[0]); // 鳥嘴
    for (const s of [-1, 1]) { a.px(11 + s * 7, 17 + f, KG[2]); a.px(11 + s * 8, 16 + f, KG[3]); }   // 手
    return a.outline(0.3).canvas();
  });
  // 螃蟹 26x19，兩格（大螯一上一下）
  const CR = ramp('#d8502a', 6, 0.4);
  G.spr.crab = [0, 1].map(f => {
    const a = new Art(26, 19);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) a.line(13 + s * 6, 12 + i, 13 + s * (10 + i), 15 + i + ((i + f) & 1), CR[1]); // 腳
    a.ball(13, 11, 8.5, 5.5, CR, { lift: 0.08 });                         // 殼
    for (const s of [-1, 1]) { const cy = f ? 5 : 7; a.ball(13 + s * 10, cy, 3.4, 3, CR, { lift: 0.15 }); a.px(13 + s * 10, cy - 2, CR[0]); a.px(13 + s * 10 + s, cy - 2, CR[0]); a.line(13 + s * 7, 9, 13 + s * 9, cy + 2, CR[2]); } // 大螯
    for (const ex of [10, 16]) { a.px(ex, 5, CR[2]); a.px(ex, 6, CR[2]); a.rect(ex, 3, 2, 2, rgb('#ffffff')); a.px(ex + (ex < 13 ? 1 : 0), 4, rgb('#1a1020')); } // 眼睛（長在柄上）
    for (let x = 10; x <= 16; x++) if (x % 2) a.px(x, 13, CR[0]);
    a.px(9, 8, CR[5]); a.px(10, 8, CR[5]);
    return a.outline(0.3).canvas();
  });
  // 水母 20x24，兩格（觸手擺動）；半透明的傘
  G.spr.jelly = [0, 1].map(f => {
    const a = new Art(20, 24), J = ramp('#8ad0f0', 5, 0.34), P = rgb('#e890c8');
    for (let i = 0; i < 4; i++) { const x0 = 5 + i * 3; for (let y = 11; y <= 21 - (i & 1) * 2; y++) a.px(x0 + Math.round(Math.sin((y + f * 3 + i) * 0.7)), y, i & 1 ? P : J[3], 200); }
    for (let y = 2; y <= 12; y++) for (let x = 1; x <= 18; x++) {
      const u = (x + 0.5 - 10) / 8.8, v = (y + 0.5 - 11) / 9; if (u * u + v * v > 1 || y > 11) continue;
      const edge = u * u + v * v > 0.7 || y === 11; a.px(x, y, edge ? J[3] : pick(J, 0.62 - v * 0.2 - u * 0.15, x, y), edge ? 235 : 175);
    }
    a.ball(10, 7, 3, 2.4, [P, rgb('#f8b8e0'), rgb('#ffe0f4')], { lift: 0.1 }); a.px(6, 5, rgb('#ffffff')); a.px(7, 4, rgb('#ffffff'));
    for (let x = 2; x <= 17; x += 3) a.px(x, 12, J[4]);
    return a.canvas();
  });
  // 鯰魚大王：浮出水面的頭 64x40（[0] 閉嘴、[1] 張大嘴）——寬扁的深橄欖色頭、頭頂小金冠、兩條長長的鬍鬚
  const CF = ramp('#5e6a4a', 6, 0.42), CFB = ramp('#c8c090', 4, 0.3);
  G.spr.catHead = [0, 1].map(open => {
    const a = new Art(64, 40);
    for (const s of [-1, 1]) for (let t = 0; t < 26; t++) { const x = 32 + s * (14 + t), y = 25 + Math.round(Math.sin(t / 26 * 3.4) * 7 + t * 0.15); a.px(x, y, CF[t > 20 ? 3 : 1]); if (t < 12) a.px(x, y + 1, CF[0]); } // 鬍鬚
    a.ball(32, 24, 20, 13, CF, { lift: 0.06, noise: 0.06, seed: 31 });   // 頭
    a.ball(32, 30, 15, 6, CFB, { lift: 0.05, clip: (x, y) => y >= 28 });  // 下巴（淺色）
    for (const s of [-1, 1]) { a.ball(32 + s * 12, 16, 3.4, 3, [rgb('#f8f0c0'), rgb('#fffae0')], { lift: 0.2 }); a.rect(32 + s * 12 - 1, 15, 2, 3, rgb('#1a1020')); a.px(32 + s * 12 - 1, 15, rgb('#ffffff')); } // 眼睛長在兩側上方
    if (open) { a.ball(32, 28, 10, 6.5, [rgb('#3a0a1a'), rgb('#5a1428'), rgb('#7a2238')], { lift: -0.2 }); a.ball(32, 31, 6, 2.6, [rgb('#c85070'), rgb('#e87890')], { lift: 0.1 }); for (let x = 24; x <= 40; x += 3) a.px(x, 22, rgb('#f4f0e0')); }
    else { for (let x = 19; x <= 45; x++) a.px(x, 27 + Math.round(Math.abs(x - 32) * 0.12), rgb('#2a1a20')); }
    for (const [x, y] of [[26, 10], [38, 9], [32, 8], [22, 14], [42, 14]]) { a.px(x, y, CF[4]); }
    // 小金冠
    for (let x = 26; x <= 38; x++) { a.px(x, 9, C.gold[1]); a.px(x, 10, C.gold[2]); }
    for (const x of [26, 29, 32, 35, 38]) { a.px(x, 8, C.gold[3]); a.px(x, 7, C.gold[3]); if (x === 32) { a.px(x, 6, rgb('#e8402f')); a.px(x, 5, C.gold[3]); } }
    a.seams(0.8);
    return a.outline(0.3).canvas();
  });
  // 被炸翻肚、躺在岸上暈倒的鯰魚大王 72x34（兩格：尾巴拍動）
  G.spr.catBelly = [0, 1].map(f => {
    const a = new Art(72, 34);
    for (let t = 0; t < 14; t++) { const y = 22 + (f ? -t * 0.5 : t * 0.3); a.ball(61 + t * 0.6, y, 4 - t * 0.15, 5 - t * 0.2, CF, { lift: 0.05 }); } // 尾巴
    a.ball(34, 20, 27, 10, CF, { lift: 0.05, noise: 0.05, seed: 7 });                   // 身體（側面）
    a.ball(34, 15, 24, 5, CFB, { lift: 0.12, clip: (x, y) => y <= 15 });                  // 朝上的白肚皮
    for (let t = 0; t < 14; t++) { a.px(9 - t * 0.5, 26 + t * 0.4, CF[1]); a.px(12 - t * 0.3, 27 + t * 0.45, CF[1]); } // 垂下的鬍鬚
    for (const [x, y] of [[14, 19], [16, 21], [14, 21], [16, 19], [15, 20]]) a.px(x, y, rgb('#1a1020')); // ×眼
    for (let x = 6; x <= 12; x++) a.px(x, 23, rgb('#2a1a20'));
    for (const [x, y] of [[30, 26], [42, 27], [50, 25]]) { a.px(x, y, CF[0]); a.px(x + 1, y, CF[0]); }   // 小魚鰭
    a.seams(0.8);
    return a.outline(0.3).canvas();
  });
  // 伸縮棍的圖示 16x16：斜放的紅色棍子，兩端金箍，旁邊兩個小箭頭
  G.spr.itemPole = (() => {
    const a = new Art(16, 16);
    for (let i = 0; i < 13; i++) { const x = 2 + i, y = 13 - i; const c = i < 2 || i > 10 ? C.gold[2 + (i & 1)] : C.red[i % 3 === 0 ? 1 : 2]; a.px(x, y, c); a.px(x, y - 1, i < 2 || i > 10 ? C.gold[3] : C.red[3]); }
    for (const [x, y] of [[1, 6], [2, 5], [3, 4], [2, 7], [1, 7], [12, 10], [11, 11], [10, 12], [13, 11], [13, 12]]) a.px(x, y, rgb('#fff6c0'));
    return a.outline(0.3).canvas();
  })();
  // 寶物畫面用的圖示：竹釣竿、金魚鉤 16x16
  G.spr.itemRod = (() => {
    const a = new Art(16, 16), B = ramp('#c8a050', 4, 0.3);
    for (let i = 0; i < 13; i++) { a.px(2 + i, 14 - i, B[(i % 4 === 0) ? 0 : 2]); a.px(3 + i, 14 - i, B[3]); }
    for (let y = 2; y <= 12; y++) a.px(15, y, rgb('#e8e8f0'));
    a.rect(14, 12, 3, 2, rgb('#e8402f')); a.px(15, 14, rgb('#ffffff'));
    return a.outline(0.3).canvas();
  })();
  G.spr.itemHook = (() => {
    const a = new Art(16, 16);
    for (let y = 1; y <= 10; y++) { a.px(9, y, C.gold[2]); a.px(10, y, C.gold[3]); }
    for (let t = 0; t <= 8; t++) { const ang = Math.PI * t / 8, x = Math.round(6.5 + Math.cos(ang) * 3.5), y = Math.round(10 + Math.sin(ang) * 3.5); a.px(x, y, C.gold[2]); a.px(x + 1, y, C.gold[3]); }
    a.px(3, 9, C.gold[3]); a.px(3, 8, C.gold[2]); a.px(4, 8, C.gold[1]);
    a.ball(9.5, 1.5, 1.6, 1.4, [C.gold[1], C.gold[3]], { lift: 0.2 });
    return a.outline(0.3).canvas();
  })();
  // ═══════ 補齊的敵人類型 ═══════
  // 跳跳花 22x24（[0] 蹲著、[1] 跳起來張開花瓣）：紫紅色花苞頂著一圈花瓣，底下兩片大葉子
  const FP = ramp('#c8408a', 5, 0.4), FL = ramp('#4c9a3c', 5, 0.4);
  G.spr.hopper = [0, 1].map(f => {
    const a = new Art(22, 24), cy = f ? 9 : 11;
    for (const s of [-1, 1]) for (let t = 0; t < 8; t++) { const x = 11 + s * (2 + t), y = 20 - Math.round(Math.sin(t / 7 * Math.PI) * 3) - (f ? 1 : 0); a.px(x, y, FL[2]); a.px(x, y + 1, FL[1]); if (t > 1 && t < 6) a.px(x, y - 1, FL[3]); } // 葉子
    a.rect(10, cy + 4, 2, 20 - cy - 4, FL[1]); a.px(10, cy + 6, FL[3]);                       // 莖
    const petals = f ? 6 : 5;
    for (let i = 0; i < petals; i++) { const ang = i / petals * Math.PI * 2 - Math.PI / 2, r = f ? 6 : 4.5; a.ball(11 + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.8, 3.2, 2.8, FP, { lift: 0.1 }); }
    a.ball(11, cy, 3.6, 3.4, [rgb('#c88a1a'), rgb('#f0b830'), rgb('#ffe066'), rgb('#fff4b0')], { lift: 0.1 });
    a.px(10, cy, rgb('#1a1020')); a.px(12, cy, rgb('#1a1020')); if (f) { a.px(11, cy + 2, rgb('#a8344a')); }
    return a.outline(0.3).canvas();
  });
  G.spr.seed = (() => { const a = new Art(8, 8); a.ball(4, 4, 3, 3, FL, { lift: 0.2 }); a.px(3, 3, rgb('#d8ffb0')); return a.outline(0.3).canvas(); })();
  // 地鼠精 22x20：咖啡色圓滾滾、粉紅鼻子、兩隻大爪子；地洞 26x10
  const MO = ramp('#8a5a36', 5, 0.4);
  G.spr.mole = [0, 1].map(f => {
    const a = new Art(22, 20);
    a.ball(11, 12, 8, 7.5, MO, { lift: 0.08 });
    a.ball(11, 14, 4.5, 3.5, [rgb('#c89a70'), rgb('#e0b890'), rgb('#f0d0a8')], { lift: 0.1 }); // 肚子
    a.ball(11, 9, 2, 1.6, [rgb('#d86080'), rgb('#f090a8')], { lift: 0.2 });                    // 鼻子
    for (const ex of [7, 14]) { a.px(ex, 7, rgb('#1a1020')); a.px(ex + 1, 7, rgb('#1a1020')); a.px(ex, 6, rgb('#ffffff')); }
    for (const s of [-1, 1]) { const y = f ? 9 : 13; a.ball(11 + s * 8, y, 2.6, 2.2, [rgb('#c8a080'), rgb('#e8c8a8')], { lift: 0.1 }); for (let k = -1; k <= 1; k++) a.px(11 + s * 10, y + k, rgb('#f4f0e0')); } // 爪子
    a.px(11, 11, rgb('#f4f4f4')); a.px(12, 11, rgb('#f4f4f4'));                                  // 門牙
    return a.outline(0.3).canvas();
  });
  G.spr.moleHole = (() => {
    const a = new Art(26, 10);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 26; x++) { const u = (x + 0.5 - 13) / 12.5, v = (y + 0.5 - 5) / 4.6, d = u * u + v * v; if (d > 1) continue; a.px(x, y, d > 0.55 ? pick(C.dirt, 0.6 - v * 0.3, x, y) : rgb('#1a1010')); }
    return a.canvas();
  })();
  // 跳屍 22x30（[0] 站著、[1] 跳在空中）：清朝官帽、藍灰長袍、額頭貼黃符、雙手平舉
  const ZR = ramp('#4a5a7a', 5, 0.4), ZF = ramp('#9ab89a', 4, 0.32);
  G.spr.hopz = [0, 1].map(f => {
    const a = new Art(22, 30), lift = f ? 0 : 1;
    a.slab(6, 13 + lift, 10, 15, ZR, { gx: 0.4 });                                  // 長袍
    for (let y = 14 + lift; y < 28; y++) { a.px(10, y, ZR[1]); a.px(11, y, ZR[3]); }  // 衣襟
    a.rect(6, 27, 4, 2, rgb('#2a2030')); a.rect(12, 27, 4, 2, rgb('#2a2030'));       // 鞋
    for (const s of [-1, 1]) { a.slab(s < 0 ? 0 : 16, 14 + lift, 6, 3, ZR, { lift: 0.1 }); a.rect(s < 0 ? 0 : 20, 14 + lift, 2, 3, ZF[2]); } // 平舉的手
    a.ball(11, 9 + lift, 5, 5, ZF, { lift: 0.06 });                                  // 臉
    a.slab(4, 2 + lift, 14, 3, ZR, { lift: -0.1 }); a.slab(6, 0 + lift, 10, 3, ZR, { lift: 0.05 }); a.px(11, lift, C.red[2]); // 官帽
    a.rect(10, 4 + lift, 3, 8, rgb('#f0d040')); for (let y = 5; y < 11; y += 2) a.px(11, y + lift, C.red[1]); // 黃符
    a.px(8, 9 + lift, rgb('#1a1020')); a.px(14, 9 + lift, rgb('#1a1020'));
    return a.outline(0.3).canvas();
  });
  // 大黃蜂 18x16（兩格：翅膀上下拍）
  G.spr.bee = [0, 1].map(f => {
    const a = new Art(18, 16), Y = ramp('#e8b020', 4, 0.36), K = rgb('#2a2028');
    for (const s of [-1, 1]) a.ball(9 + s * 4, f ? 3 : 6, 3.4, 2.4, [rgb('#c8e0f0'), rgb('#e8f4ff'), rgb('#ffffff')], { lift: 0.2 }); // 翅膀
    a.ball(9, 10, 6.5, 4.2, Y, { lift: 0.1 });
    for (const x of [7, 10, 13]) for (let y = 7; y <= 13; y++) if (a.has(x, y)) a.px(x, y, K);
    a.ball(3.5, 9, 2.8, 2.6, [K, rgb('#4a3a48')], { lift: 0.1 }); a.px(2, 8, rgb('#ffffff')); // 頭
    a.px(16, 10, K); a.px(17, 10, K);                                                           // 尾針
    return a.outline(0.3).canvas();
  });
  // ═══════ 第 3 區：赤焰谷／熔岩窟 ═══════
  const FLM = ramp('#f08a1c', 5, 0.5), EMB = [rgb('#ffe680'), rgb('#ffb030'), rgb('#ff6a1a')];
  const flame = (a, x, y, h, w, f) => { // 一小撮往上竄的火苗：底部寬、頂端尖，外橘內黃
    for (let j = 0; j < h; j++) { const k = j / h, half = Math.max(0, (w / 2) * (1 - k * k)), ox = Math.round(Math.sin((j + f * 3) * 0.9) * k * 1.5); for (let i = -Math.ceil(half); i <= Math.ceil(half); i++) { if (Math.abs(i) > half + 0.3) continue; a.px(x + i + ox, y - j, Math.abs(i) < half * 0.45 && k < 0.7 ? EMB[0] : k > 0.6 ? EMB[2] : EMB[1]); } }
  };
  // 火蜥 24x22（兩格：走路）：橘紅色的蠑螈，頭頂一撮火，肚子上黃色斑點
  const SL = ramp('#d8502a', 6, 0.42);
  G.spr.salamander = [0, 1].map(f => {
    const a = new Art(24, 22);
    for (const [s, up] of [[-1, f], [1, 1 - f]]) { a.rect(12 + s * 7 - (s < 0 ? 2 : 0), 12 + (up ? -1 : 1), 3, 3, SL[1]); a.px(12 + s * 9, 14 + (up ? -1 : 1), SL[3]); a.rect(12 + s * 6 - (s < 0 ? 2 : 0), 17 + (up ? 1 : -1), 3, 3, SL[1]); } // 四隻短腳
    a.ball(12, 15, 6, 5.5, SL, { lift: 0.05 });
    for (const [x, y] of [[10, 15], [13, 17], [14, 14], [11, 18]]) a.px(x, y, rgb('#ffd84a'));
    a.ball(12, 9, 7, 5.5, SL, { lift: 0.14 });
    for (const ex of [7, 15]) { a.rect(ex, 6, 3, 3, rgb('#fff4c0')); a.rect(ex + 1, 7, 2, 2, rgb('#1a1020')); }
    for (let x = 9; x <= 15; x++) a.px(x, 12, SL[0]);
    flame(a, 12, 4, 5, 4, f);
    return a.outline(0.3).canvas();
  });
  // 火蝠 22x16（兩格：翅膀上下拍）：深紅身體、橘色翅膜
  const BT = ramp('#7a2a30', 5, 0.36), BW = ramp('#e8702a', 5, 0.4);
  G.spr.firebat = [0, 1].map(f => {
    const a = new Art(22, 16);
    for (const s of [-1, 1]) for (let t = 0; t < 9; t++) { const x = 11 + s * (3 + t), top = f ? 7 + Math.round(t * 0.5) : 6 - Math.round(t * 0.55), bot = top + 4 - Math.round(Math.abs(Math.sin(t * 1.1)) * 2); for (let y = top; y <= bot; y++) a.px(x, y, y === top ? BW[1] : pick(BW, 0.65 - (y - top) * 0.1, x, y)); }
    a.ball(11, 9, 4, 4, BT, { lift: 0.1 });
    for (const s of [-1, 1]) { a.px(11 + s * 2, 4, BT[2]); a.px(11 + s * 2, 5, BT[2]); a.px(11 + s * 3, 4, BT[1]); } // 耳朵
    a.px(9, 8, rgb('#ffe050')); a.px(13, 8, rgb('#ffe050')); a.px(10, 11, rgb('#f4f0e0')); a.px(12, 11, rgb('#f4f0e0'));
    return a.outline(0.3).canvas();
  });
  // 炎靈 20x26（兩格：火苗搖動）：一團會飄的火，中間有一張臉
  G.spr.wisp = [0, 1].map(f => {
    const a = new Art(20, 26);
    flame(a, 10, 14, 13, 10, f); a.ball(10, 17, 7, 6.5, FLM, { lift: 0.12 }); a.ball(10, 18, 4.5, 4, [EMB[1], EMB[0], rgb('#fffbe0')], { lift: 0.15 });
    for (const s of [-1, 1]) flame(a, 10 + s * 6, 13, 5, 3, f + (s > 0 ? 1 : 0));
    a.rect(7, 16, 2, 3, rgb('#5a1a10')); a.rect(11, 16, 2, 3, rgb('#5a1a10')); a.px(9, 21, rgb('#7a2a14')); a.px(10, 21, rgb('#7a2a14'));
    return a.outline(0.3).canvas();
  });
  // 熔岩怪 24x22（[0] 蹲著、[1] 跳起來）：黑色岩石外殼，裂縫裡透出熔岩的光
  const MG = ramp('#4a3838', 5, 0.32);
  G.spr.magma = [0, 1].map(f => {
    const a = new Art(24, 22), cy = f ? 11 : 13, ry = f ? 8.5 : 7;
    a.ball(12, cy, 9.5, ry, MG, { lift: 0.06, noise: 0.12, seed: 5 });
    for (const [x0, y0, x1, y1] of [[5, cy - 2, 9, cy + 2], [14, cy - 5, 17, cy - 1], [16, cy + 2, 19, cy + 4], [8, cy + 4, 11, cy + 6]]) a.line(x0, y0, x1, y1, EMB[1]);
    a.rect(8, cy - 2, 2, 2, EMB[0]); a.rect(14, cy - 2, 2, 2, EMB[0]);
    if (f) { a.rect(9, cy + 2, 6, 2, rgb('#2a0a08')); a.rect(10, cy + 3, 4, 1, EMB[2]); }
    return a.outline(0.3).canvas();
  });
  // 火葫蘆噴出的火球
  G.spr.flame = orbShot(ramp('#ff8a1c', 5, 0.5), '#fffbe0');
  // 道具圖示 16x16：火葫蘆（紅葫蘆、金腰帶，瓶口冒火）、飛雲履（一朵白雲托著紅布鞋）
  G.spr.itemFire = (() => {
    const a = new Art(16, 16);
    a.ball(8, 11.5, 5.2, 4.2, C.red, { lift: 0.12 }); a.ball(8, 6, 3.2, 2.8, C.red, { lift: 0.18 });
    for (let x = 5; x <= 10; x++) a.px(x, 8, C.gold[x < 8 ? 3 : 2]);
    a.rect(7, 2, 3, 2, C.wood[2]); flame(a, 8, 2, 3, 3, 0);
    return a.outline(0.3).canvas();
  })();
  G.spr.itemCloud = (() => {
    const a = new Art(16, 16), CL = [rgb('#b8c8e8'), rgb('#dce8fa'), rgb('#ffffff')];
    a.slab(3, 6, 9, 4, C.red, { lift: 0.1 }); a.px(12, 6, C.red[2]); a.px(13, 5, C.red[3]); a.px(13, 4, C.red[3]); // 布鞋（鞋尖翹起來）
    for (let x = 3; x <= 12; x++) a.px(x, 9, C.gold[2]);
    a.ball(8, 12.5, 6.5, 2.6, CL, { lift: 0.2 }); a.ball(4, 11.5, 3, 2.2, CL, { lift: 0.25 }); a.ball(11.5, 11.2, 3, 2.2, CL, { lift: 0.25 });
    return a.outline(0.3).canvas();
  })();
  // 第 3 隻魔王：火鴉王 60x48（兩格：翅膀上揚／下壓）——黑紅色的大烏鴉，頭頂一叢火焰冠，紅眼、金喙，三隻金色的腳爪
  const CK = ramp('#3a2836', 6, 0.42), CKR = ramp('#c8302a', 5, 0.42);
  G.spr.crow = [0, 1].map(f => {
    const a = new Art(60, 48), cx = 30;
    for (const s of [-1, 1]) for (let i = 4; i >= 0; i--) { // 翅膀：一片片羽毛呈扇形張開，尖端是紅色
      const th = (f ? 0.15 : 0.95) - i * 0.27, L = 21 - i * 1.6, dx = Math.cos(th) * s, dy = -Math.sin(th);
      for (let t = 0; t < L; t++) for (let w = -1; w <= 1; w++) a.px(cx + s * 7 + dx * t, 22 + dy * t + w, t > L - 5 ? CKR[2 + (w < 0 ? 1 : 0)] : CK[2 + (w < 0 ? 1 : 0) - (t < 4 ? 1 : 0)]); // 每片羽毛 3 點寬，上緣亮
    }
    for (let i = -1; i <= 1; i++) for (let t = 0; t < 10; t++) a.px(cx + i * 3 + Math.round(i * t * 0.3), 34 + t, t > 6 ? CKR[2] : CK[1 + (i + 1 & 1)]); // 尾羽
    a.ball(cx, 28, 9.5, 11, CK, { lift: 0.06 });                          // 身體
    a.ball(cx, 30, 5.5, 7, ramp('#8a3a2a', 4, 0.3), { lift: 0.1 });       // 胸口
    for (const i of [-4, 0, 4]) { a.line(cx + i, 38, cx + i * 1.2, 44, C.gold[2]); a.px(cx + i * 1.2 - 1, 45, C.gold[1]); a.px(cx + i * 1.2 + 1, 45, C.gold[1]); a.px(cx + i * 1.2, 45, C.gold[3]); } // 三隻腳
    a.ball(cx, 14, 7.5, 7, CK, { lift: 0.12 });                           // 頭
    for (let j = 0; j < 5; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) <= 2 - j * 0.45) a.px(cx + i, 16 + j, C.gold[j < 2 ? 3 : 2]); // 喙
    for (const ex of [-4, 3]) { a.rect(cx + ex, 12, 2, 2, rgb('#ff3a2a')); a.px(cx + ex, 12, rgb('#fff6c0')); }
    for (const [x, h] of [[-3, 6], [0, 9], [3, 6]]) flame(a, cx + x, 8, h, 4, f + x);  // 火焰冠
    a.seams(0.8);
    return a.outline(0.3).canvas();
  });
  // 火被澆熄、掉在地上暈倒的火鴉王 56x30：灰黑色、翅膀攤在地上、×眼
  G.spr.crowDown = (() => {
    const a = new Art(56, 30), GR = ramp('#5a5058', 5, 0.36);
    for (const s of [-1, 1]) a.ball(28 + s * 15, 22, 13, 5, GR, { lift: -0.05 });
    a.ball(28, 19, 11, 8, GR, { lift: 0.05 }); a.ball(28, 10, 7, 6, GR, { lift: 0.12 });
    for (let j = 0; j < 4; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) <= 2 - j * 0.5) a.px(28 + i, 12 + j, C.gold[1]);
    for (const ex of [24, 31]) for (const [dx, dy] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]) a.px(ex + dx, 7 + dy, rgb('#1a1020'));
    for (const [x, y] of [[18, 20], [36, 22], [27, 24]]) a.px(x, y, EMB[2]);
    return a.outline(0.3).canvas();
  })();

  // ═══════ 第 4 區：寒霜嶺／冰晶宮 ═══════
  const SNW = ramp('#e4ecf6', 5, 0.24), ICE = ramp('#7ccaf0', 6, 0.5), ICD = ramp('#3a7ab8', 5, 0.4);
  const crystal = (a, x, base, h, w, R) => { // 一根往上尖的冰晶：左半亮、右半暗，中線一道白光
    for (let j = 0; j < h; j++) { const half = w / 2 * Math.min(1, (h - j) / (h * 0.55)); for (let i = -Math.ceil(half); i <= Math.ceil(half); i++) { if (Math.abs(i + 0.5) > half + 0.2) continue; a.px(x + i, base - j, i === 0 && j > 1 ? R[R.length - 1] : R[i < 0 ? 3 : 1]); } }
  };
  // 雪球兵 24x28（[0] 面向左、[1] 面向右）：兩顆雪球疊成的身體，頭戴斗笠、圍紅圍巾，樹枝手抓著雪球
  const snowman = (() => {
    const a = new Art(24, 28);
    a.ball(13, 20, 8.5, 7, SNW, { lift: 0.05 });
    for (const y of [17, 21]) a.rect(12, y, 2, 2, rgb('#2a2a3a'));                       // 鈕扣（煤炭）
    a.ball(13, 10, 6.5, 5.8, SNW, { lift: 0.14 });
    a.rect(7, 14, 13, 2, C.red[2]); a.rect(7, 14, 13, 1, C.red[3]); a.rect(16, 15, 3, 4, C.red[1]); // 圍巾
    for (const ex of [10, 14]) a.rect(ex, 9, 2, 2, rgb('#1a1424'));
    for (let i = 0; i < 4; i++) a.px(9 - i, 11, rgb(i < 2 ? '#ff8a2a' : '#e8601a'));      // 紅蘿蔔鼻子（朝左）
    for (let j = 0; j < 5; j++) for (let i = -(2 + j * 1.6); i <= 2 + j * 1.6; i++) a.px(13 + i, 1 + j, pick(C.paper, 0.75 - j * 0.1 - (i > 0 ? 0.15 : 0), i, j)); // 斗笠
    a.line(6, 16, 2, 12, C.wood[1]); a.line(3, 13, 1, 11, C.wood[1]);                      // 樹枝手
    a.ball(2.5, 10, 2.4, 2.4, SNW, { lift: 0.2 });
    a.seams(0.82);
    return a.outline(0.3).canvas();
  })();
  G.spr.snowman = [snowman, flip(snowman)];
  G.spr.snowball = (() => { const a = new Art(10, 10); a.ball(5, 5, 3.6, 3.6, SNW, { lift: 0.2 }); a.px(4, 3, rgb('#ffffff')); return a.outline(0.4).canvas(); })();
  // 冰蝠 22x16（兩格：翅膀上下拍）：深藍身體、淺藍翅膜、頭上兩根小冰角
  const IB = ramp('#2e3a6a', 5, 0.36), IW = ramp('#8ad0f0', 5, 0.4);
  G.spr.icebat = [0, 1].map(f => {
    const a = new Art(22, 16);
    for (const s of [-1, 1]) for (let t = 0; t < 9; t++) { const x = 11 + s * (3 + t), top = f ? 7 + Math.round(t * 0.5) : 6 - Math.round(t * 0.55), bot = top + 4 - Math.round(Math.abs(Math.sin(t * 1.1)) * 2); for (let y = top; y <= bot; y++) a.px(x, y, y === top ? IW[4] : pick(IW, 0.65 - (y - top) * 0.1, x, y)); }
    a.ball(11, 9, 4, 4, IB, { lift: 0.1 });
    for (const s of [-1, 1]) { a.px(11 + s * 2, 4, ICE[4]); a.px(11 + s * 2, 3, ICE[5]); a.px(11 + s * 2, 5, ICE[3]); }
    a.px(9, 8, rgb('#bff4ff')); a.px(13, 8, rgb('#bff4ff')); a.px(10, 11, rgb('#f4f0e0')); a.px(12, 11, rgb('#f4f0e0'));
    return a.outline(0.3).canvas();
  });
  // 雪狼崽 24x22（[0][1] 走路兩格；衝刺時用 [1]）：白毛小狼，正面，冰藍色的眼睛
  const WF = ramp('#d4dcea', 6, 0.36), WD = ramp('#7a86a8', 4, 0.3);
  G.spr.snowwolf = [0, 1].map(f => {
    const a = new Art(24, 22);
    for (const [x, up] of [[7, f], [15, 1 - f]]) a.rect(x, 17 + (up ? -1 : 0), 3, 4 + (up ? 1 : 0), WF[1]);
    a.ball(12, 15, 7.5, 5, WF, { lift: 0.04 });
    for (const s of [-1, 1]) for (let j = 0; j < 5; j++) for (let i = 0; i <= 2 - j * 0.45; i++) a.px(12 + s * (5 - i), 1 + j, j < 2 ? WD[2] : WF[2]); // 尖耳朵
    a.ball(12, 9, 7, 5.8, WF, { lift: 0.14 });
    a.ball(12, 12, 3.2, 2.2, ramp('#f4f8ff', 3, 0.15), { lift: 0.1 }); a.rect(11, 11, 2, 1, rgb('#1a1424'));
    for (const ex of [8, 15]) { a.rect(ex, 8, 2, 2, rgb('#3ad8ff')); a.px(ex, 8, rgb('#e8ffff')); }
    for (const x of [9, 12, 15]) a.px(x, 5, WD[1]);                                         // 額頭的深色條紋
    return a.outline(0.3).canvas();
  });
  // 冰晶怪 22x24（[0] 蹲著、[1] 跳起來）：雪堆上長出一叢冰晶，中間那根上有一張臉
  G.spr.icecrystal = [0, 1].map(f => {
    const a = new Art(22, 24), sp = f ? 1 : 0;
    a.ball(11, 21, 9, 3, SNW, { lift: 0.1 });
    crystal(a, 5 - sp, 21, 9 + sp, 5, ICE); crystal(a, 17 + sp, 21, 10 + sp, 5, ICE); crystal(a, 11, 21, 17 + sp * 2, 9, ICE);
    for (const ex of [9, 12]) a.rect(ex, 13 - sp, 2, 2, rgb('#16264a'));
    if (f) a.rect(9, 17 - sp, 5, 1, rgb('#16264a'));
    return a.outline(0.3).canvas();
  });
  // 寒冰珠射出的寒氣、冰晶怪和霜狼吐的冰碴（都是冰藍色的小珠）
  G.spr.iceShot = orbShot(ramp('#6ac0f0', 5, 0.5), '#ffffff'); G.spr.iceShard = G.spr.iceShot;
  // 從天花板掉下來的冰柱 10x24
  G.spr.icicle = (() => { const a = new Art(10, 24); for (let j = 0; j < 22; j++) { const half = 4 * (1 - j / 22); for (let i = -4; i <= 4; i++) if (Math.abs(i + 0.5) <= half + 0.3) a.px(5 + i, j, i === 0 ? rgb('#ffffff') : ICE[i < 0 ? 4 : 2]); } return a.outline(0.4).canvas(); })();
  // 道具圖示 16x16：寒冰珠（藍色寶珠裡一朵雪花）、照妖鏡（青銅圓鏡，鏡面發亮）
  G.spr.itemIce = (() => {
    const a = new Art(16, 16); a.ball(8, 8, 6.2, 6.2, ramp('#4aa8e8', 5, 0.5), { lift: 0.12 });
    const W = rgb('#ffffff'); for (let k = -3; k <= 3; k++) { a.px(8 + k, 8, W); a.px(8, 8 + k, W); if (Math.abs(k) < 3) { a.px(8 + k, 8 + k, rgb('#d8f4ff')); a.px(8 + k, 8 - k, rgb('#d8f4ff')); } }
    a.px(5, 4, W); return a.outline(0.3).canvas();
  })();
  G.spr.itemMirror = (() => {
    const a = new Art(16, 16), BR = ramp('#b8862e', 5, 0.42);
    a.rect(7, 12, 3, 4, C.wood[2]); a.rect(7, 12, 1, 4, C.wood[3]);
    a.ball(8, 7, 6.5, 6.5, BR, { lift: 0.1 }); a.ball(8, 7, 4.4, 4.4, ramp('#bfe6ff', 4, 0.35), { lift: 0.25 });
    a.px(6, 5, rgb('#ffffff')); a.px(7, 4, rgb('#ffffff')); a.px(5, 6, rgb('#ffffff'));
    return a.outline(0.3).canvas();
  })();
  // 第 4 隻魔王：霜狼 64x46（側面朝左，兩格：走路）——銀藍色的大狼，背上深藍色的斑紋，冰藍色的眼睛
  //   wolfA：披著冰甲（背上一排冰晶、頭上冰盔、肩膀冰片）；wolf：冰甲被融掉、露出毛皮
  const WL = ramp('#aab8d0', 6, 0.42), WS = ramp('#3a4a72', 4, 0.3), WB = ramp('#e8eef8', 4, 0.2);
  const wolfBody = (f, armor) => {
    const a = new Art(64, 46), lg = [[19, f], [26, 1 - f], [44, 1 - f], [51, f]];
    for (const [x, fw] of lg.slice(1).concat([lg[0]])) { const sw = (fw ? 1 : -1) * 2; a.line(x, 30, x + sw, 42, WL[1]); a.line(x + 1, 30, x + 1 + sw, 42, WL[2]); a.line(x + 2, 30, x + 2 + sw, 42, WL[1]); a.rect(x - 1 + sw, 42, 4, 2, WS[1]); }
    for (let t = 0; t < 14; t++) { const x = 52 + t * 0.8, y = 22 - Math.sin(t / 13 * 2.4) * 8 + (f ? 1 : 0); a.ball(x, y, 3.4 - t * 0.12, 3, WL, { lift: 0.08 }); } // 蓬鬆的尾巴
    a.ball(38, 25, 17, 9.5, WL, { lift: 0.02 });                              // 身體
    a.ball(37, 30, 12, 4, WB, { lift: 0.1, clip: (x, y) => y > 29 });         // 肚子
    for (const x of [33, 40, 47]) for (let j = 0; j < 6; j++) a.px(x - j * 0.4, 17 + j, WS[2]); // 斑紋
    a.ball(22, 23, 10, 11, WL, { lift: 0.08, noise: 0.1, seed: 7 });         // 胸口的鬃毛
    a.ball(13, 16, 8.5, 7, WL, { lift: 0.14 });                              // 頭
    a.slab(2, 17, 10, 5, WL, { lift: 0.1 }); a.rect(2, 21, 9, 2, WB[1]); a.rect(1, 17, 2, 2, rgb('#1a1424')); // 長嘴、鼻頭
    for (let x = 3; x < 10; x += 2) a.px(x, 23, rgb('#ffffff'));                // 牙
    for (const [x0, w] of [[11, 4], [17, 4]]) for (let j = 0; j < 6; j++) for (let i = 0; i < w - j * 0.6; i++) a.px(x0 + i + j * 0.3, 10 - j, j < 2 ? WL[2] : WS[1]); // 耳朵
    a.rect(9, 13, 4, 2, rgb('#40e0ff')); a.px(9, 13, rgb('#e8ffff')); a.rect(9, 12, 5, 1, WS[1]); // 眼睛、眉
    if (armor) { // 冰甲
      for (let i = 0; i < 7; i++) crystal(a, 26 + i * 4.2, 17 - Math.round(Math.sin(i / 6 * Math.PI) * 2), 7 + (i % 2) * 4, 5, ICE);
      a.ball(14, 12, 7.5, 4.5, ICE, { lift: 0.16, clip: (x, y) => y < 14 }); crystal(a, 15, 9, 6, 4, ICE); // 冰盔
      a.ball(22, 23, 7, 6, ICE, { lift: 0.05, clip: (x, y) => (x + y) % 5 !== 0 });                       // 肩上的冰片
      for (let k = 0; k < 6; k++) a.px(18 + k, 20 + (k & 1), rgb('#ffffff'));
    }
    a.seams(0.82);
    return a.outline(0.3).canvas();
  };
  G.spr.wolf = [0, 1].map(f => wolfBody(f, false)); G.spr.wolfA = [0, 1].map(f => wolfBody(f, true));
  G.spr.wolfR = G.spr.wolf.map(flip); G.spr.wolfAR = G.spr.wolfA.map(flip); // 朝右

  // ═══════ 第 5 區：荒墳坡／古墓 ═══════
  const ZS = ramp('#8aa07a', 5, 0.36), ZC = ramp('#4a4a5e', 5, 0.36), RAG = ramp('#6a5a48', 4, 0.32), BN = ramp('#e0d8c0', 5, 0.3), GF = ramp('#5adcb0', 5, 0.46);
  // 殭屍 22x30（兩格：搖搖晃晃地走）：灰綠色的皮膚、破爛的灰布衣，雙手往前伸，眼睛是兩個黃點
  G.spr.zombie = [0, 1].map(f => {
    const a = new Art(22, 30), sw = f ? 1 : -1;
    a.rect(7 + sw, 25, 3, 4, ZC[1]); a.rect(12 - sw, 25, 3, 4, ZC[1]); a.rect(6 + sw, 28, 4, 2, rgb('#2a2028')); a.rect(12 - sw, 28, 4, 2, rgb('#2a2028')); // 腿、鞋
    a.slab(5, 13, 12, 13, ZC, { gx: 0.4, noise: 0.15, seed: 11 });
    for (const [x, y] of [[6, 24], [9, 25], [14, 24], [16, 22]]) a.px(x, y, rgb('#1a1424'));        // 破掉的衣角
    a.rect(5, 18, 12, 1, RAG[1]);                                                                   // 腰繩
    for (const s of [-1, 1]) { const y0 = 14 + (s === sw ? 0 : 1); a.slab(s < 0 ? 0 : 16, y0, 6, 3, ZC, { lift: 0.08 }); a.rect(s < 0 ? 0 : 20, y0, 2, 3, ZS[2]); } // 往前伸的手
    a.ball(11, 8, 5.5, 5.5, ZS, { lift: 0.04, noise: 0.12, seed: 13 });                            // 頭
    for (let x = 6; x <= 16; x++) if (hash2(x, 0, 17) < 0.7) a.px(x, 3 + (hash2(x, 1, 17) * 2 | 0), rgb('#2a2430')); // 亂髮
    for (const ex of [8, 13]) { a.rect(ex, 7, 2, 2, rgb('#1a1424')); a.px(ex + (f ? 1 : 0), 7, rgb('#ffe060')); }
    a.rect(9, 11, 4, 1, rgb('#3a2a30')); a.px(10, 12, BN[3]);
    return a.outline(0.3).canvas();
  });
  // 倒在地上的殭屍 24x12：還在抽動，過一下會爬起來（被火燒掉就不會）
  G.spr.zombieDown = (() => {
    const a = new Art(24, 12);
    a.slab(5, 4, 13, 6, ZC, { gx: 0.3, noise: 0.15, seed: 11 }); a.ball(19, 6, 4, 4, ZS, { lift: 0.04 }); a.rect(1, 6, 5, 2, ZS[2]);
    a.px(19, 5, rgb('#1a1424')); a.px(20, 7, rgb('#1a1424'));
    return a.outline(0.3).canvas();
  })();
  // 燈籠鬼 22x28（兩格：飄動）：破紙燈籠成了精，一隻大眼睛、裂開的嘴，裡面燒著青綠色的鬼火
  G.spr.lanternghost = [0, 1].map(f => {
    const a = new Art(22, 28), PP = ramp('#d8c890', 5, 0.34);
    a.rect(10, 0, 2, 3, C.wood[1]); a.rect(6, 3, 10, 2, C.wood[2]);
    a.ball(11, 13, 8, 9, PP, { lift: 0.1 });
    for (const x of [5, 8, 14, 17]) for (let y = 5; y <= 21; y++) if (a.has(x, y)) a.px(x, y, PP[1]);             // 竹骨
    for (const [x, y] of [[15, 8], [16, 9], [15, 10], [6, 17], [7, 18]]) a.px(x, y, rgb('#2a2030'));             // 破洞
    a.ball(10, 11, 3.2, 3, [rgb('#ffffff'), rgb('#ffffff')]); a.rect(10, 10, 2, 3, rgb('#1a1020')); a.px(10, 10, GF[4]); // 獨眼
    for (let x = 6; x <= 15; x++) a.px(x, 16 + ((x + f) & 1), rgb('#2a0a10')); a.rect(7, 17, 8, 1, GF[3]);         // 裂開的嘴，透出鬼火
    a.rect(6, 22, 10, 2, C.wood[2]);
    for (let i = 0; i < 4; i++) a.px(9 + (i & 1) * 3 - f, 24 + i, PP[i & 1 ? 1 : 2]);                              // 下面飄的紙條
    return a.outline(0.3).canvas();
  });
  G.spr.ghostfire = orbShot(GF, '#e8fff4'); // 燈籠鬼吐的鬼火
  // 骷髏弓兵 24x26（[0] 面向左、[1] 面向右）：白骨、破頭盔、手上一把短弓
  const skeleton = (() => {
    const a = new Art(24, 26), B = BN, K = rgb('#1a1020');
    for (const x of [9, 14]) { a.rect(x, 18, 2, 6, B[2]); a.rect(x - 1, 24, 4, 2, B[1]); }                        // 腿骨
    a.rect(11, 11, 2, 8, B[2]); for (let y = 12; y <= 17; y += 2) { a.rect(8, y, 8, 1, B[3]); a.px(8, y, B[2]); } // 脊椎、肋骨
    a.rect(9, 17, 6, 2, B[1]);                                                                                    // 骨盆
    a.rect(15, 12, 2, 6, B[2]); a.rect(6, 12, 2, 4, B[2]); a.rect(4, 12, 3, 2, B[2]);                             // 手臂
    a.ball(12, 7, 6, 5.5, B, { lift: 0.12 });                                                                     // 頭骨
    a.rect(8, 6, 3, 3, K); a.rect(13, 6, 3, 3, K); a.px(9, 7, rgb('#ff5040')); a.px(14, 7, rgb('#ff5040'));       // 眼窩
    for (let x = 9; x <= 15; x += 2) a.px(x, 11, K);                                                              // 牙
    a.slab(6, 0, 12, 4, C.steel, { lift: -0.05 }); a.px(17, 1, rgb('#2a2030')); a.px(16, 3, rgb('#2a2030'));    // 破頭盔
    for (let y = 5; y <= 21; y++) { const x = 3 - Math.round(Math.sin((y - 5) / 16 * Math.PI) * 2.4); a.px(x, y, C.wood[y < 13 ? 3 : 1]); a.px(x + 1, y, C.wood[y < 13 ? 2 : 0]); }
    a.line(4, 5, 4, 21, B[2]);
    a.seams(0.82);
    return a.outline(0.3).canvas();
  })();
  G.spr.skeleton = [skeleton, flip(skeleton)];
  // 鬼手 22x24（[0] 從土裡伸出來抓、[1] 只剩土堆）：灰紫色、長指甲
  G.spr.ghosthand = [0, 1].map(f => {
    const a = new Art(22, 24), HN = ramp('#8a82a8', 5, 0.38);
    for (let y = 19; y <= 23; y++) for (let x = 2; x <= 19; x++) { const u = (x + 0.5 - 11) / 9, v = (y + 0.5 - 21) / 3; if (u * u + v * v <= 1) a.px(x, y, pick(C.dirt, 0.7 - v * 0.3, x, y)); }
    if (f) return a.outline(0.3).canvas();
    a.slab(8, 9, 6, 11, HN, { gx: 0.4 });                                                            // 手臂
    a.ball(11, 8, 5, 4, HN, { lift: 0.1 });                                                          // 手掌
    for (const [x, h] of [[6, 5], [9, 7], [12, 7], [15, 5]]) { a.rect(x, 7 - h, 2, h, HN[3]); a.px(x, 7 - h, rgb('#e0e0f0')); a.px(x + 1, 7 - h, rgb('#c0c0d8')); } // 手指、指甲
    a.rect(16, 7, 2, 3, HN[2]);
    for (const y of [12, 15]) a.rect(8, y, 6, 1, HN[1]);
    return a.outline(0.3).canvas();
  });
  // 燭台 20x30（U 沒點、V 點著兩格火）：石頭底座上一個青銅火盆
  const brazier = lit => (f => {
    const a = new Art(20, 30), BR = ramp('#8a6a3a', 5, 0.4);
    a.slab(5, 18, 10, 10, G.stoneRamp || ramp('#8a8a96', 5, 0.36), { gx: 0.45 }); a.slab(3, 27, 14, 3, ramp('#7a7a86', 4, 0.3)); // 石柱
    a.ball(10, 15, 8, 4, BR, { lift: 0.12 }); a.rect(3, 13, 15, 2, BR[3]);                                                   // 火盆
    a.ball(10, 13.5, 6, 1.6, [rgb('#1a1014'), rgb('#2a1a14')]);                                                              // 盆裡的炭
    if (lit) { flame(a, 10, 12, 11, 8, f); flame(a, 7, 12, 6, 3, f + 1); flame(a, 13, 12, 7, 3, f + 2); }
    return a.outline(0.3).canvas();
  });
  G.spr.brazierU = brazier(false)(0); G.spr.brazierV = [0, 1].map(brazier(true));
  // 陰氣 24x30（兩格）：一團黑紫色、會翻滾的霧，擋住去路（長明燈的強光驅散得了）
  G.spr.miasma = [0, 1].map(f => {
    const a = new Art(24, 30), MI = ramp('#3a2a52', 5, 0.3);
    for (let y = 0; y < 30; y++) for (let x = 0; x < 24; x++) {
      const n = G.vnoise(x / 5 + f * 1.7, y / 5 - f * 0.9, 21), edge = Math.min(x, 23 - x, y, 29 - y);
      if (n + edge * 0.07 < 0.55) continue;
      a.px(x, y, pick(MI, n * 0.9 - y / 60, x, y), n > 0.7 ? 245 : 200);
      if (n > 0.82 && hash2(x, y, f) < 0.08) a.px(x, y, rgb('#b080ff'));
    }
    return a.canvas();
  });
  // 墓門的石板 24x26：蓋住往下的石階，上面刻著符咒
  G.spr.slab = (() => {
    const a = new Art(24, 26), SL2 = ramp('#7a7a8a', 5, 0.36);
    a.slab(1, 3, 22, 22, SL2, { gx: 0.35, noise: 0.12, seed: 31 }); a.slab(0, 0, 24, 4, SL2, { lift: 0.15 });
    for (let y = 7; y < 22; y++) a.px(12, y, SL2[0]); for (const y of [9, 13, 17]) { a.rect(9, y, 7, 1, SL2[0]); }
    a.rect(10, 6, 5, 14, rgb('#d8b840')); for (let y = 7; y < 19; y += 2) a.px(12, y, C.red[1]);
    return a.outline(0.3).canvas();
  })();
  // 道具圖示 16x16：長明燈（提燈，暖黃的光）、隱身衣（半透明的青色披風）
  G.spr.itemLamp = (() => {
    const a = new Art(16, 16);
    a.line(5, 3, 8, 0, C.wood[2]); a.line(11, 3, 8, 0, C.wood[2]);
    a.rect(4, 3, 9, 2, C.gold[2]); a.rect(4, 13, 9, 2, C.gold[1]);
    a.ball(8.5, 9, 4.2, 4.5, ramp('#ffd860', 4, 0.4), { lift: 0.2 }); a.rect(7, 7, 3, 4, rgb('#fffbe0'));
    for (const x of [4, 12]) for (let y = 5; y < 13; y++) a.px(x, y, C.gold[0]);
    return a.outline(0.3).canvas();
  })();
  G.spr.itemCloak = (() => {
    const a = new Art(16, 16), CL2 = ramp('#5ac8c0', 5, 0.42);
    for (let y = 6; y < 15; y++) { const half = 3 + (y - 6) * 0.55; for (let x = Math.round(8 - half); x <= Math.round(8 + half); x++) a.px(x, y, pick(CL2, 0.72 - (y - 6) * 0.03 - (x - 8) * 0.05 + ((x + 1) % 3 ? 0 : -0.2), x, y), 225); } // 披風：往下散開，有幾道摺痕
    a.ball(8, 5, 4, 3.8, CL2, { lift: 0.12 }); a.ball(8, 6, 2.2, 2, [rgb('#10202a'), rgb('#1a3040')]);                                               // 兜帽、帽子裡黑黑的
    a.rect(6, 9, 5, 1, C.gold[2]); a.px(8, 9, C.gold[3]);                                                                                       // 領口的金扣
    for (let x = 3; x < 14; x += 2) a.px(x, 14, CL2[1]);
    return a.outline(0.3).canvas();
  })();
  // 第 5 隻魔王：殭屍將軍 56x66（兩格：走路；raise：舉起大刀；朝左，右邊用 flip）
  //   鐵灰色的鎧甲、破爛的紅披風、灰綠色的臉、頭盔上一撮紅纓，手上一把長柄大刀
  const GA = ramp('#5a6478', 6, 0.42), GC = ramp('#9a2a2a', 5, 0.4);
  const general = (f, raise) => {
    const a = new Art(56, 66), cx = 30, step = f ? 1 : -1;
    for (const [x, s] of [[cx - 6, step], [cx + 4, -step]]) { a.slab(x, 48, 5, 13 + s, GA, { gx: 0.4 }); a.rect(x - 1, 61 + s, 7, 3, rgb('#2a2430')); } // 腿、靴
    for (let y = 24; y < 58; y++) { const half = 9 + (y - 24) * 0.3; for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) { if (y > 52 && hash2(x, y, 5) < 0.3) continue; a.px(x + 3, y, pick(GC, 0.55 - (x - cx) / 40 - (y - 24) / 80, x, y)); } } // 披風（在身後偏右）
    a.slab(cx - 11, 24, 22, 24, GA, { gx: 0.45, noise: 0.08, seed: 41 });                                  // 胸甲
    for (let y = 27; y < 47; y += 4) for (let x = cx - 10; x <= cx + 10; x++) a.px(x, y, GA[1]);            // 甲片
    a.rect(cx - 11, 40, 22, 3, ramp('#8a6a3a', 4, 0.3)[2]); a.rect(cx - 2, 40, 4, 3, C.gold[3]);           // 腰帶
    a.ball(cx - 13, 27, 6, 4.5, GA, { lift: 0.14 }); a.ball(cx + 13, 27, 6, 4.5, GA, { lift: 0.08 });       // 肩甲
    a.ball(cx, 16, 8, 8, ZS, { lift: 0.02, noise: 0.1, seed: 43 });                                         // 臉
    for (const ex of [cx - 5, cx + 2]) { a.rect(ex, 15, 3, 2, rgb('#1a1020')); a.px(ex + 1, 15, rgb('#ff4030')); }
    a.rect(cx - 4, 21, 8, 1, rgb('#2a1a20')); for (let x = cx - 3; x <= cx + 3; x += 2) a.px(x, 21, BN[3]);
    a.ball(cx, 9, 10, 6, GA, { lift: 0.16, clip: (x, y) => y < 12 }); a.rect(cx - 10, 11, 20, 2, GA[1]);  // 頭盔
    for (let j = 0; j < 7; j++) for (let i = -2; i <= 2; i++) a.px(cx + i + Math.round(j * 0.4), 3 - j * 0.5, GC[3 - (Math.abs(i) > 1 ? 1 : 0)]); // 紅纓
    // 長柄大刀：raise 舉過頭頂，平常斜握在身前
    const [x0, y0, x1, y1] = raise ? [cx + 16, 50, cx - 14, -0] : [cx + 14, 60, cx - 18, 18];
    a.line(x0, y0, x1, y1, C.wood[1]); a.line(x0 + 1, y0, x1 + 1, y1, C.wood[2]);
    const ux = (x1 - x0) / Math.hypot(x1 - x0, y1 - y0), uy = (y1 - y0) / Math.hypot(x1 - x0, y1 - y0), nx = uy, ny = -ux; // 刀身：沿著刀柄往回 14 點，往外側彎出一片月牙形的刀刃
    for (let t = 0; t < 15; t++) { const w = Math.round(Math.sin(Math.PI * (t + 1) / 16) * 5); for (let k = 0; k <= w; k++) a.px(x1 - ux * t + nx * k, y1 - uy * t + ny * k, k === w ? C.steel[3] : k === 0 ? C.steel[1] : C.steel[2]); }
    a.ball(cx + 13 + (raise ? 2 : 0), raise ? 22 : 36, 3, 3, ZS, { lift: 0.06 });                          // 握刀的手
    a.seams(0.82);
    return a.outline(0.3).canvas();
  };
  G.spr.general = [0, 1].map(f => general(f, false)); G.spr.generalUp = general(0, true);
  G.spr.generalR = G.spr.general.map(flip); G.spr.generalUpR = flip(G.spr.generalUp);

  // ═══════ 第 6 區：蜃氣沙漠／流沙古城 ═══════
  const SND = ramp('#d8b070', 5, 0.34), SCO = ramp('#b8643a', 5, 0.42), SST = ramp('#c8a070', 5, 0.36);
  // 沙蟲 22x28（[0] 閉嘴、[1] 張開一圈尖牙的圓嘴）：淡褐色、一節一節的長蟲，從沙堆裡鑽出上半身
  G.spr.sandworm = [0, 1].map(f => {
    const a = new Art(22, 28), WM = ramp('#c8946a', 5, 0.42);
    for (let y = 22; y <= 27; y++) for (let x = 1; x <= 20; x++) { const u = (x + 0.5 - 11) / 10, v = (y + 0.5 - 25) / 3; if (u * u + v * v <= 1) a.px(x, y, pick(SND, 0.72 - v * 0.3, x, y)); } // 沙堆
    for (let i = 0; i < 4; i++) { const cy = 21 - i * 4, sw = Math.round(Math.sin(i * 0.9 + f)); a.ball(11 + sw, cy, 5 - i * 0.2, 3.2, WM, { lift: 0.06 + i * 0.03 }); a.rect(7 + sw, cy + 2, 8, 1, WM[1]); } // 一節一節的身體
    const hx = 11 + Math.round(Math.sin(3.6 + f)), hy = 6;
    a.ball(hx, hy, 6, 5, WM, { lift: 0.14 });
    if (f) { a.ball(hx, hy, 4, 3.4, [rgb('#3a0c14'), rgb('#5a1420')]); for (let k = 0; k < 8; k++) { const ang = k * 0.785; a.px(hx + Math.cos(ang) * 3.4, hy + Math.sin(ang) * 2.8, rgb('#f4f0e0')); } }
    else { a.rect(hx - 3, hy, 6, 1, rgb('#3a0c14')); a.px(hx - 1, hy + 1, rgb('#f4f0e0')); a.px(hx + 1, hy + 1, rgb('#f4f0e0')); }
    return a.outline(0.3).canvas();
  });
  // 沙蠍 28x22（朝左；[0][1] 走路、[2] 舉起尾巴準備刺；右邊用 flip）：紅褐色的甲殼、兩隻大螯擋在前面
  const scorp = (f, raise) => {
    const a = new Art(28, 22), K2 = rgb('#3a1a14');
    for (let i = 0; i < 4; i++) { const lx = 9 + i * 4, s = (i + f) % 2 ? 1 : -1; a.line(lx, 15, lx - 2 + s, 20, SCO[1]); a.line(lx + 1, 15, lx - 1 + s, 20, SCO[0]); } // 腳
    const pts = raise ? [[23, 12], [26, 7], [25, 2], [20, 0], [16, 2]] : [[23, 12], [26, 8], [25, 4], [21, 2], [18, 4]]; // 尾巴：從身體後端往上彎，尾針朝前
    for (let i = 0; i < pts.length - 1; i++) { a.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], SCO[2]); a.line(pts[i][0] + 1, pts[i][1] + 1, pts[i + 1][0] + 1, pts[i + 1][1] + 1, SCO[1]); }
    for (const [x, y] of pts.slice(1, -1)) a.ball(x, y, 1.6, 1.6, SCO, { lift: 0.1 });
    const [sx, sy] = pts[pts.length - 1]; a.px(sx - 1, sy + 1, rgb('#f4e8c0')); a.px(sx - 2, sy + 2, rgb('#f4e8c0')); a.px(sx, sy + 1, rgb(raise ? '#ff5030' : '#a86a3a')); // 尾針
    a.ball(16, 14, 8, 4.5, SCO, { lift: 0.08 }); for (const x of [12, 15, 18, 21]) for (let y = 10; y <= 18; y++) if (a.has(x, y)) a.px(x, y, SCO[1]); // 一節一節的身體
    a.ball(7, 14, 4.5, 3.8, SCO, { lift: 0.12 }); a.px(5, 12, rgb('#ffd040')); a.px(7, 12, rgb('#ffd040'));                   // 頭、小眼睛
    for (const cy of [10, 18]) { a.line(5, cy < 14 ? 12 : 16, 2, cy, SCO[2]); a.ball(2.5, cy, 2.8, 2.2, SCO, { lift: 0.18 }); a.px(0, cy, K2); } // 兩隻大螯
    return a.outline(0.3).canvas();
  };
  G.spr.scorpion = [scorp(0, false), scorp(1, false), scorp(0, true)]; G.spr.scorpionR = G.spr.scorpion.map(flip);
  // 被芭蕉扇吹翻、肚子朝天的沙蠍 28x18
  G.spr.scorpionFlip = (() => {
    const a = new Art(28, 18), BL = ramp('#e0b080', 4, 0.3);
    for (let i = 0; i < 4; i++) { const lx = 9 + i * 4; a.line(lx, 9, lx - 2 + (i & 1) * 3, 2, SCO[1]); }
    a.ball(15, 11, 9, 4.5, BL, { lift: 0.1 }); for (const x of [11, 14, 17, 20]) for (let y = 7; y <= 15; y++) if (a.has(x, y)) a.px(x, y, BL[1]);
    a.ball(5, 12, 3.6, 3, SCO, { lift: 0.1 }); a.line(23, 12, 27, 14, SCO[2]); a.line(27, 14, 27, 10, SCO[2]);
    return a.outline(0.3).canvas();
  })();
  // 禿鷲 30x20（兩格：翅膀上揚／下壓）：褐色的大翅膀、白色頸毛、粉紅色的禿頭、黃色鉤嘴
  G.spr.vulture = [0, 1].map(f => {
    const a = new Art(30, 20), VB = ramp('#6a4a34', 5, 0.4), HD = ramp('#e0a090', 4, 0.32);
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const x = 15 + s * (3 + i), y0 = Math.round(f ? 8 + i * 0.5 : 9 - i * 0.55), h = Math.max(2, Math.round(6 - i * 0.35)); for (let j = 0; j < h; j++) a.px(x, y0 + j, pick(VB, 0.62 - j / h * 0.4 - i / 30, x, j)); if (i > 7 && i % 2 === 0) a.px(x, y0 + h, VB[0]); }
    a.ball(15, 11, 4.5, 5.5, VB, { lift: 0.08 }); a.rect(12, 8, 7, 2, rgb('#f0e8e0'));
    a.ball(15, 5, 3, 3, HD, { lift: 0.12 }); a.px(14, 4, rgb('#1a1020')); a.px(16, 4, rgb('#1a1020')); a.rect(14, 7, 3, 2, rgb('#e8c040')); a.px(15, 9, rgb('#a88020'));
    a.rect(12, 16, 2, 2, rgb('#e8c040')); a.rect(16, 16, 2, 2, rgb('#e8c040'));
    return a.outline(0.3).canvas();
  });
  // 蜃影 22x30（兩格：飄動）：沙漠熱氣化成的精怪——披著尖頂紗帽的半透明身影，帽子底下黑漆漆的，只看得到一對發光的眼睛；衣襬越往下越淡、散成熱氣
  G.spr.mirage = [0, 1].map(f => {
    const a = new Art(22, 30), VL = ramp('#d890c0', 5, 0.42), HZ = ramp('#f0a070', 5, 0.42);
    for (let y = 12; y < 30; y++) { // 飄動的衣襬：上半是紗的粉紫色，往下變成熱氣的橘色、越來越透明
      const k = (y - 12) / 18, half = 4 + k * 6, ox = Math.round(Math.sin(y * 0.5 + f * 2.2) * (0.5 + k * 2.5));
      for (let x = Math.round(11 - half); x <= Math.round(11 + half); x++) {
        const edge = Math.abs(x - 11) / half; if (y > 20 && hash2(x, y, f + 3) < (y - 20) / 11 + edge * 0.3) continue;
        a.px(x + ox, y, pick(k < 0.45 ? VL : HZ, 0.72 - edge * 0.3 - k * 0.2, x, y), Math.round(235 - k * 120));
      }
    }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) a.px(11 + s * (6 + i), 15 + i * 0.6 + Math.round(Math.sin(i + f * 2) * 0.8), VL[i < 3 ? 2 : 1], 200 - i * 20); // 往兩邊飄的袖子
    for (let y = 1; y < 14; y++) { const half = y < 5 ? (y - 1) * 0.9 : 3.6 + Math.sin((y - 5) / 9 * Math.PI * 0.6) * 2.8; for (let x = Math.round(11 - half); x <= Math.round(11 + half); x++) a.px(x, y, pick(VL, 0.8 - (x - 11 + half) / (half * 2 + 1) * 0.4 - y / 40, x, y)); } // 尖頂紗帽
    a.ball(11, 10, 3.6, 3.2, [rgb('#24102a'), rgb('#341a3a')]);                                                // 帽子底下黑漆漆的
    a.rect(9, 9, 2, 1, rgb('#fff0a0')); a.rect(12, 9, 2, 1, rgb('#fff0a0')); a.px(9, 10, rgb('#ffb040')); a.px(13, 10, rgb('#ffb040')); // 發光的眼睛
    a.rect(9, 14, 5, 1, rgb('#ffd860')); a.px(11, 15, rgb('#5ad8ff'));                                         // 領口的金扣、藍寶石
    return a.canvas();
  });
  G.spr.sandbolt = orbShot(ramp('#d8a050', 5, 0.46), '#fff0c8'); // 蜃影、沙蠍女王吐的沙彈
  G.spr.sparkShot = orbShot(ramp('#6aa8ff', 5, 0.46), '#ffffff'); // 雷球放出的電花
  // 守門石獸 30x36（[0] 平常、[1] 眼睛發光：看見人了）：砂岩雕的石獸，蹲坐在石台上，一頭捲捲的鬃毛、張開的大嘴
  const sentry = glow => {
    const a = new Art(30, 36);
    a.slab(3, 26, 24, 10, SST, { gx: 0.4, noise: 0.1, seed: 61 }); a.slab(1, 24, 28, 3, SST, { lift: 0.15 });
    a.ball(15, 20, 10, 7, SST, { lift: 0.04, noise: 0.08, seed: 62 });
    for (const x of [8, 22]) { a.slab(x - 2, 20, 5, 6, SST, { lift: 0.08 }); for (let i = 0; i < 3; i++) a.px(x - 2 + i * 2, 25, SST[0]); }
    for (let k = 0; k < 10; k++) { const ang = Math.PI * (0.92 + k * 0.128); a.ball(15 + Math.cos(ang) * 9.5, 11 + Math.sin(ang) * 8.5, 2.4, 2.4, SST, { lift: 0.02 }); } // 鬃毛
    a.ball(15, 11, 7, 6.5, SST, { lift: 0.16, noise: 0.06, seed: 63 });
    const E = glow ? [rgb('#ff6a30'), rgb('#ffe060')] : [rgb('#3a2a20'), rgb('#5a4430')];
    for (const ex of [10, 18]) { a.rect(ex, 8, 3, 3, E[0]); a.px(ex + 1, 9, E[1]); }
    a.rect(13, 12, 5, 1, SST[1]); a.ball(15.5, 15.5, 3.5, 2.2, [rgb('#2a1a14'), rgb('#3a2418')]); a.px(13, 14, rgb('#f0e0c0')); a.px(18, 14, rgb('#f0e0c0'));
    return a.outline(0.3).canvas();
  };
  G.spr.sentry = [sentry(false), sentry(true)];
  // 沙堆 24x22（A）：風吹出一道道沙紋的小沙丘，用芭蕉扇吹得開
  G.spr.sandpile = (() => {
    const a = new Art(24, 22);
    for (let y = 0; y < 22; y++) for (let x = 0; x < 24; x++) { const u = (x + 0.5 - 12) / 12, top = 22 - 15 * Math.max(0, 1 - u * u) - Math.sin(x * 0.7) * 1.2; if (y < top) continue; a.px(x, y, pick(SND, 0.8 - (y - top) / 22 * 0.5 - u * 0.18 + (hash2(x, y, 71) - 0.5) * 0.08, x, y)); }
    for (const [x0, y0] of [[5, 14], [10, 11], [15, 13], [8, 17], [14, 18]]) for (let i = 0; i < 4; i++) a.px(x0 + i, y0 + Math.round(Math.sin(i) * 0.6), SND[1]);
    return a.outline(0.25).canvas();
  })();
  // 仙人掌 22x34（兩種：一隻手臂頂著小花、兩隻手臂）
  const cactus = v => {
    const a = new Art(22, 34), CG = ramp('#5a9a48', 5, 0.42);
    const col = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const u = (x + 0.5 - x0) / w; if (y < y0 + w / 2 && Math.hypot(u - 0.5, (y + 0.5 - y0 - w / 2) / w) > 0.5) continue; a.px(x, y, pick(CG, 0.75 - u * 0.55 + ((x - x0) % 2 ? 0 : 0.08), x, y)); } };
    col(8, 3, 6, 31);
    if (v) { col(2, 10, 4, 10); a.rect(4, 18, 5, 3, CG[2]); col(16, 6, 4, 12); a.rect(13, 15, 4, 3, CG[2]); }
    else { col(15, 12, 4, 9); a.rect(13, 18, 3, 3, CG[2]); }
    for (let y = 5; y < 32; y += 3) for (const x of [8, 13]) a.px(x + ((y / 3) & 1), y, rgb('#f0f0d0'));
    if (!v) a.ball(11, 3, 2.2, 1.7, ramp('#ff7aa0', 3, 0.3));
    return a.outline(0.3).canvas();
  };
  G.spr.cactus = [cactus(0), cactus(1)];
  // 斷掉的石柱 18x36（x，兩種斷法）：古城遺跡，砂岩、有直溝紋
  G.spr.pillar = [0, 1].map(v => {
    const a = new Art(18, 36), top = v ? 9 : 4;
    a.slab(1, 31, 16, 5, SST, { lift: 0.1 });
    for (let y = top; y < 31; y++) for (let x = 3; x <= 14; x++) { if (y < top + 4 && hash2(x, v, 81) * 5 > y - top) continue; a.px(x, y, pick(SST, 0.72 - (x - 3) / 12 * 0.5 + ((x - 3) % 3 === 0 ? -0.15 : 0), x, y)); }
    for (const [x, y] of [[6, 18], [7, 19], [11, 25], [10, 26]]) a.px(x, y, SST[0]);
    return a.outline(0.3).canvas();
  });
  // 道具圖示 16x16：芭蕉扇（一大片綠色的芭蕉葉、紅色扇柄）、定風珠（淡青色寶珠，裡面捲著一道白風）
  G.spr.itemFan = (() => {
    const a = new Art(16, 16), LF = ramp('#6aaa3a', 5, 0.42), bx0 = 6, by0 = 11; // 扇面像一滴倒過來的水滴：上面圓、往下收成尖，邊緣有一道道缺口；葉脈從扇柄往外散開
    for (let y = 0; y < 12; y++) for (let x = 0; x < 14; x++) {
      const u = (x + 0.5 - 7) / 6.6, v = (y + 0.5 - 5) / 5, w = y <= 5 ? Math.sqrt(Math.max(0, 1 - v * v)) : Math.max(0, 1 - (y + 0.5 - 5) / 6.5);
      if (Math.abs(u) > w) continue; const ang = Math.atan2(y - by0, x - bx0 - 1); if (y < 4 && Math.abs(Math.sin(ang * 7)) < 0.18) continue;
      a.px(x, y, pick(LF, 0.75 - v * 0.15 - u * 0.2, x, y));
    }
    for (const t of [-1.2, -0.6, 0, 0.6, 1.2]) { const ang = -Math.PI / 2 + t * 0.62; for (let r = 1; r < 9; r++) { const x = 7 + Math.cos(ang) * r, y = by0 - 1 + Math.sin(ang) * r; if (a.has(Math.floor(x), Math.floor(y))) a.px(x, y, LF[1]); } }
    a.line(7, 11, 10, 15, C.red[2]); a.line(8, 11, 11, 15, C.red[1]); a.px(7, 11, C.gold[3]); a.px(8, 11, C.gold[2]);
    return a.outline(0.3).canvas();
  })();
  G.spr.itemPearl = (() => {
    const a = new Art(16, 16), PR = ramp('#8ad8c8', 5, 0.42);
    a.ball(8, 8, 6.5, 6.5, PR, { lift: 0.16 });
    for (let t = 0; t < 22; t++) { const ang = t * 0.42, r = 1 + t * 0.2; a.px(8 + Math.cos(ang) * r, 8 + Math.sin(ang) * r * 0.8, rgb(t > 16 ? '#d8fff4' : '#ffffff')); }
    a.px(5, 4, rgb('#ffffff')); a.px(6, 4, rgb('#ffffff'));
    return a.outline(0.3).canvas();
  })();
  // 第 6 隻魔王：沙蠍女王 66x54（正面朝下；兩格：走路；raise：尾巴拱高、大螯張開）
  //   紫紅色的甲殼、背上金色的紋路、頭上一頂小金冠；尾巴從背後拱起、越過頭頂，尾針朝下
  const QN = ramp('#8a3a5a', 6, 0.44), QG = C.gold;
  const queen = (f, raise) => {
    const a = new Art(66, 54), cx = 33, top = raise ? 2 : 6;
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const y0 = 28 + i * 4, kx = cx + s * (15 + i * 2), fx = cx + s * (23 + i * 2 + ((i + f) % 2 ? 2 : 0)), fy = 50 + (i & 1); a.line(cx + s * 10, y0, kx, y0 - 5, QN[2]); a.line(kx, y0 - 5, fx, fy, QN[1]); a.line(kx + s, y0 - 5, fx + s, fy, QN[0]); } // 腳
    for (let i = 0; i < 6; i++) { const k = i / 5, r = 4 - k * 1.2; a.ball(cx, 20 - k * (16 - top), r + 0.6, r, QN, { lift: 0.06 + k * 0.1 }); } // 尾巴
    a.ball(cx, top + 2, 4, 3.6, QN, { lift: 0.24 }); // 尾針：圓鼓鼓的毒囊，底下一根往前勾的尖刺（舉尾時尖端發紅）
    for (let j = 0; j < 6; j++) { const w = j < 3 ? 1 : 0; for (let i = -w; i <= w; i++) a.px(cx + i + (j > 3 ? 1 : 0), top + 5 + j, j < 4 ? rgb('#f4e8c0') : rgb(raise ? '#ff5030' : '#d8a070')); }
    a.ball(cx, 30, 15, 12, QN, { lift: 0.06, noise: 0.06, seed: 91 });                                         // 背甲
    for (const y of [22, 27, 32, 37]) for (let x = cx - 15; x <= cx + 15; x++) if (a.has(x, y)) a.px(x, y, QN[1]);
    for (const y of [24, 29, 34]) { a.px(cx, y, QG[3]); a.px(cx - 6, y + 1, QG[2]); a.px(cx + 6, y + 1, QG[2]); }
    for (const s of [-1, 1]) { // 大螯
      const ex = cx + s * (raise ? 24 : 21), ey = 46;
      a.line(cx + s * 9, 40, ex, ey - 3, QN[2]); a.line(cx + s * 9, 41, ex, ey - 2, QN[1]); a.line(cx + s * 9, 42, ex, ey - 1, QN[1]);
      a.ball(ex, ey, 5.5, 4, QN, { lift: 0.14 });
      const o = raise ? 2 : 0; a.line(ex - 2, ey + 2, ex - 3 - o, ey + 7, QN[3]); a.line(ex + 2, ey + 2, ex + 3 + o, ey + 7, QN[3]); a.px(ex - 3 - o, ey + 7, rgb('#f4e8c0')); a.px(ex + 3 + o, ey + 7, rgb('#f4e8c0'));
    }
    a.ball(cx, 41, 10, 6.5, QN, { lift: 0.18 });                                                                // 頭
    for (const ex of [cx - 5, cx + 3]) { a.rect(ex, 40, 3, 2, rgb('#ff3a3a')); a.px(ex + 1, 40, rgb('#ffe0a0')); }
    a.rect(cx - 3, 45, 6, 1, rgb('#2a0a14')); a.px(cx - 2, 46, rgb('#f0e8d0')); a.px(cx + 1, 46, rgb('#f0e8d0'));
    for (let i = -4; i <= 4; i++) { const h = [3, 1, 4, 1, 6, 1, 4, 1, 3][i + 4]; for (let j = 0; j < h; j++) a.px(cx + i, 36 - j, QG[j === h - 1 ? 3 : 2]); } // 金冠
    a.rect(cx - 4, 36, 9, 1, QG[1]); a.px(cx, 32, rgb('#5ad8ff'));
    a.seams(0.82);
    return a.outline(0.3).canvas();
  };
  G.spr.queen = [0, 1].map(f => queen(f, false)); G.spr.queenUp = queen(0, true);
  // 被吹開沙子、翻倒在地上的沙蠍女王 66x44（兩格：腳亂踢）
  G.spr.queenFlip = [0, 1].map(f => {
    const a = new Art(66, 44), cx = 33, BL = ramp('#e8c8a8', 5, 0.34);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const y0 = 24 + i * 3, tx = cx + s * (12 + i * 4), ty = 6 + i * 2 + ((i + f) % 2 ? 3 : 0); a.line(cx + s * 8, y0, tx, ty, QN[1]); a.line(cx + s * 9, y0, tx + s, ty, QN[0]); }
    a.ball(cx, 28, 15, 10, BL, { lift: 0.1 }); for (const y of [22, 26, 30, 34]) for (let x = cx - 15; x <= cx + 15; x++) if (a.has(x, y)) a.px(x, y, BL[1]);
    for (const s of [-1, 1]) a.ball(cx + s * 22, 36, 5, 3.5, QN, { lift: 0.08 });
    a.ball(cx, 38, 8, 4.5, QN, { lift: 0.12 }); for (const ex of [cx - 5, cx + 3]) { a.line(ex, 36, ex + 2, 38, rgb('#ffe0a0')); a.line(ex + 2, 36, ex, 38, rgb('#ffe0a0')); }
    a.line(cx + 14, 30, cx + 28, 26, QN[2]); a.line(cx + 28, 26, cx + 30, 20, QN[2]); a.px(cx + 30, 19, rgb('#f4e8c0'));
    return a.outline(0.3).canvas();
  });

  // ═══════ 第 7 區：鳴雷山／雷音塔 ═══════
  const CU = ramp('#c08040', 5, 0.42), CUG = ramp('#5a9a8a', 5, 0.4), STN = ramp('#8a8c94', 5, 0.38), ZAP = [rgb('#ffffff'), rgb('#fff6a0'), rgb('#8ad8ff')];
  const GLOW = [rgb('#3a6ad8'), rgb('#6aa8ff'), rgb('#b8e4ff'), rgb('#ffffff')];
  // 雷樁 16x34（[0] 沒電：銅柱生了一層銅綠；[1][2] 充飽電：頂上的銅球發出藍白色的光、冒電花）
  const post = (on, f) => {
    const a = new Art(16, 34), P = on ? CU : CUG;
    a.slab(2, 27, 12, 7, STN, { lift: 0.1, noise: 0.08, seed: 71 });
    for (let y = 8; y < 28; y++) for (let x = 6; x <= 9; x++) a.px(x, y, pick(P, 0.78 - (x - 6) * 0.16, x, y));
    for (const y of [12, 17, 22]) { a.rect(5, y, 6, 2, P[1]); a.rect(5, y, 6, 1, P[3]); } // 纏在柱子上的銅環
    if (on) { a.ball(7.5, 5, 4.2, 4.2, GLOW, { lift: 0.2 }); for (let i = 0; i < 5; i++) { const ang = i * 1.26 + f * 0.6; a.line(7.5 + Math.cos(ang) * 5, 5 + Math.sin(ang) * 5, 7.5 + Math.cos(ang + 0.3) * 7.5, 5 + Math.sin(ang + 0.3) * 7, ZAP[1 + (i & 1)]); } }
    else a.ball(7.5, 5, 4, 4, CUG, { lift: 0.18 });
    return a.outline(0.3).canvas();
  };
  G.spr.post = [post(false, 0), post(true, 0), post(true, 1)];
  // 雷門 24x30（m，兩格：銅條之間偶爾閃過電花）：石門框、一根根銅條、中間一面刻著閃電的金牌
  G.spr.tgate = [0, 1].map(f => {
    const a = new Art(24, 30);
    for (let y = 5; y < 30; y++) for (let x = 4; x < 20; x++) a.px(x, y, rgb('#1a1626'));
    for (const x of [5, 9, 13, 17]) for (let y = 5; y < 30; y++) { a.px(x, y, CU[3]); a.px(x + 1, y, CU[1]); }
    a.slab(0, 0, 24, 5, STN, { lift: 0.2 }); a.slab(0, 4, 4, 26, STN, { lift: 0.1 }); a.slab(20, 4, 4, 26, STN, { lift: -0.1 });
    a.ball(12, 15, 5, 5, C.gold, { lift: 0.15 });
    const Z = [[14, 11], [10, 15], [14, 15], [10, 19]]; for (let i = 0; i < 3; i++) a.line(Z[i][0], Z[i][1], Z[i + 1][0], Z[i + 1][1], rgb('#5a3a10'));
    if (f) for (const [x, y] of [[7, 9], [15, 22], [11, 26], [7, 21]]) { a.px(x, y, ZAP[1]); a.px(x + 1, y + 1, ZAP[2]); }
    return a.outline(0.3).canvas();
  });
  // 雷雀 24x18（兩格：翅膀上揚／下壓）：藍色的小鳥，頭上一撮閃電形的黃色冠毛，翅膀尖端黃色
  G.spr.tbird = [0, 1].map(f => {
    const a = new Art(24, 18), BB = ramp('#3a6ad8', 5, 0.42), YB = ramp('#f0d040', 4, 0.34);
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const x = 12 + s * (3 + i), y0 = Math.round(f ? 8 + i * 0.45 : 8 - i * 0.6), h = Math.max(1, Math.round(4 - i * 0.3)); for (let j = 0; j < h; j++) a.px(x, y0 + j, pick(i > 6 ? YB : BB, 0.7 - j / h * 0.4, x, j)); }
    a.ball(12, 10, 3.5, 4, BB, { lift: 0.1 }); a.rect(11, 11, 3, 3, YB[2]);
    a.ball(12, 5, 2.8, 2.6, BB, { lift: 0.16 }); a.px(11, 5, rgb('#fff6a0')); a.px(13, 5, rgb('#fff6a0')); a.px(12, 7, YB[3]); a.px(12, 8, YB[1]);
    a.line(12, 2, 10, 0, YB[3]); a.line(12, 2, 14, 0, YB[3]); a.px(12, 1, YB[2]);                // 閃電形的冠毛
    a.line(11, 14, 10, 17, BB[1]); a.line(13, 14, 14, 17, BB[1]); a.px(12, 15, YB[2]);
    return a.outline(0.3).canvas();
  });
  // 石像兵 22x34：石頭雕的兵將，戴頭盔、拿一根石矛。平常是一動也不動的石像（眼睛暗的）；有人靠近就醒過來（眼睛發出橘光）
  //   cracked：被雷劈中或被炸過，身上裂開一道道發光的裂縫——這時才打得動
  const guard = (f, awake, lunge, cracked) => {
    const a = new Art(22, 34), S = ramp(awake ? '#8c8c9a' : '#7a7e84', 5, 0.38), cx = 10, st = awake && !lunge ? (f ? 1 : -1) : 0;
    a.slab(cx - 5, 25 - (st > 0 ? 1 : 0), 4, 7, S, { lift: 0.06 }); a.slab(cx + 1, 25 - (st < 0 ? 1 : 0), 4, 7, S, { lift: -0.04 });
    a.slab(cx - 6, 31, 5, 3, S, { lift: 0.1 }); a.slab(cx + 1, 31, 5, 3, S, { lift: 0.1 });
    a.slab(cx - 6, 14, 12, 12, S, { lift: 0.12, noise: 0.08, seed: 72 }); a.rect(cx - 6, 21, 12, 1, S[1]); a.rect(cx - 1, 15, 2, 6, S[3]);
    a.ball(cx - 7, 15, 3, 2.5, S, { lift: 0.15 }); a.ball(cx + 7, 15, 3, 2.5, S, { lift: 0.15 });
    a.ball(cx, 9, 5, 5, S, { lift: 0.18 }); a.rect(cx - 5, 9, 10, 1, S[1]); a.rect(cx - 1, 2, 2, 3, S[3]);
    const E = awake ? rgb('#ffb030') : S[0]; a.rect(cx - 3, 10, 2, 1, E); a.rect(cx + 1, 10, 2, 1, E);
    if (!lunge) { a.line(18, 3, 18, 33, C.wood[1]); a.line(19, 3, 19, 33, C.wood[2]); for (let j = 0; j < 4; j++) a.rect(18 - (j >> 1), j, 2 + (j >> 1) * 2, 1, S[3]); a.ball(17.5, 19, 2.2, 2.2, S, { lift: 0.1 }); }
    else { a.line(21, 8, 5, 32, C.wood[1]); a.line(20, 8, 4, 32, C.wood[2]); a.ball(4, 32, 2, 2, S, { lift: 0.2 }); a.ball(14, 19, 2.2, 2.2, S, { lift: 0.1 }); a.ball(17, 14, 2.2, 2.2, S, { lift: 0.1 }); }
    if (cracked) for (const [x0, y0, x1, y1] of [[cx - 3, 15, cx, 19], [cx, 19, cx - 2, 24], [cx + 3, 6, cx + 1, 11], [cx + 4, 17, cx + 2, 22], [cx - 4, 26, cx - 3, 30]]) { a.line(x0, y0, x1, y1, rgb('#ffb040')); a.line(x0 + 1, y0, x1 + 1, y1, rgb('#a04010')); }
    return a.outline(0.3).canvas();
  };
  G.spr.guard = [guard(0, false, false, false), guard(0, true, false, false), guard(1, true, false, false), guard(0, true, true, false)];
  G.spr.guardC = [guard(0, true, false, true), guard(1, true, false, true), guard(0, true, true, true)];
  // 雷球 16x16（兩格）：一團劈啪作響的球形閃電，有一對小眼睛
  G.spr.ballspark = [0, 1].map(f => {
    const a = new Art(16, 16);
    a.ball(8, 8, 4.5, 4.5, GLOW, { lift: 0.25 });
    for (let i = 0; i < 6; i++) { const ang = i * 1.047 + f * 0.5, mx = 8 + Math.cos(ang + 0.35) * 5.5, my = 8 + Math.sin(ang + 0.35) * 5.5; a.line(8 + Math.cos(ang) * 4, 8 + Math.sin(ang) * 4, mx, my, ZAP[2]); a.line(mx, my, 8 + Math.cos(ang) * 7.4, 8 + Math.sin(ang) * 7.4, ZAP[1]); }
    a.px(6, 7, rgb('#1a1040')); a.px(9, 7, rgb('#1a1040'));
    return a.canvas();
  });
  // 雷令旗：道具圖示 16x16、插在地上的旗子 14x30（黃色三角旗、紅邊、中間一道紅色閃電）
  const tflag = (w, h) => {
    const a = new Art(w, h), YL = ramp('#f0c830', 4, 0.3), fh = Math.round(h * 0.3), y0 = 2;
    a.line(2, 1, 2, h - 1, C.wood[1]); a.line(3, 1, 3, h - 1, C.wood[2]); a.ball(2.5, 1, 1.3, 1.3, C.gold, { lift: 0.2 });
    for (let y = y0; y <= y0 + fh * 2; y++) { const ww = Math.round((w - 5) * (1 - Math.abs(y - y0 - fh) / (fh + 0.6))); for (let x = 4; x < 4 + ww; x++) a.px(x, y, x === 4 + ww - 1 || y === y0 || y === y0 + fh * 2 ? C.red[2] : pick(YL, 0.75 - (x - 4) / (w * 1.4), x, y)); }
    const mx = 4 + Math.round((w - 5) * 0.32), my = y0 + fh; a.line(mx + 2, my - 3, mx, my, C.red[1]); a.line(mx, my, mx + 3, my, C.red[1]); a.line(mx + 3, my, mx + 1, my + 3, C.red[1]);
    return a.outline(0.3).canvas();
  };
  G.spr.itemFlag = tflag(16, 16); G.spr.flagPlant = tflag(15, 30);
  // 風火輪 16x16：一個金色的輪子，外圈一圈火焰
  G.spr.itemWheel = (() => {
    const a = new Art(16, 16), FL = ramp('#ff7020', 4, 0.4);
    for (let i = 0; i < 10; i++) { const ang = i * 0.628; a.ball(8 + Math.cos(ang) * 6.2 + Math.cos(ang + 1.4) * 0.9, 8 + Math.sin(ang) * 6.2 + Math.sin(ang + 1.4) * 0.9, 1.6, 1.6, FL, { lift: 0.2 }); }
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 8); if (d > 3.4 && d < 5.4) a.px(x, y, pick(C.gold, 0.8 - y / 22, x, y)); }
    for (let i = 0; i < 4; i++) { const ang = i * 1.571 + 0.4; a.line(8, 8, 8 + Math.cos(ang) * 4, 8 + Math.sin(ang) * 4, C.gold[2]); }
    a.ball(8, 8, 1.4, 1.4, C.red, { lift: 0.2 });
    return a.outline(0.3).canvas();
  })();
  // 第 7 隻魔王：雷鼓獸 76x64（正面朝下）：藍灰色長毛、一對彎角的大獸，背後一圈五面紅色的雷鼓，兩手各拿一根鼓槌
  //   pose：idle（兩格：呼吸）、beat（舉起鼓槌往背上的鼓打下去）、charge（低頭、雙角朝前）、stun（被雷打中自己的鼓：一屁股坐在地上，眼睛轉圈圈、鼓冒煙）
  const DF = ramp('#4a5a9a', 6, 0.42), DC = ramp('#9ab0d8', 4, 0.32), HN = ramp('#e8dcc0', 4, 0.32);
  const drumbeast = (pose, f) => {
    const a = new Art(76, 64), cx = 38, low = pose === 'charge' ? 4 : pose === 'stun' ? 8 : 0, br = pose === 'idle' && f ? 1 : 0, tilt = pose === 'stun' ? 3 : 0;
    for (let i = 0; i < 5; i++) { // 背後一圈雷鼓（先畫，被身體擋住一部分）
      const ang = Math.PI * (1.12 + i * 0.19) + (pose === 'stun' ? 0.08 : 0), x = cx + Math.cos(ang) * 31, y = 30 + low + Math.sin(ang) * 23;
      if (i < 4) { const ang2 = Math.PI * (1.12 + (i + 1) * 0.19) + (pose === 'stun' ? 0.08 : 0); a.line(x, y, cx + Math.cos(ang2) * 31, 30 + low + Math.sin(ang2) * 23, C.gold[2]); }
      a.ball(x, y, 6, 5.5, C.red, { lift: 0.1 }); a.ball(x, y - 1, 4, 3.4, [rgb('#c8b890'), rgb('#e8dcb8'), rgb('#f8f0d8')], { lift: 0.2 });
      a.rect(Math.round(x) - 6, Math.round(y) + 3, 12, 1, C.gold[3]); a.px(x - 1, y - 1, C.red[1]); a.px(x, y - 1, C.red[1]);
    }
    if (pose === 'stun') { a.slab(cx - 22, 50, 14, 9, DF, { lift: 0.04 }); a.slab(cx + 8, 50, 14, 9, DF, { lift: -0.04 }); a.slab(cx - 24, 56, 9, 6, DF, { lift: 0.12 }); a.slab(cx + 15, 56, 9, 6, DF, { lift: 0.12 }); }
    else { a.slab(cx - 13, 48 + low, 9, 14 - low, DF, { lift: 0.04 }); a.slab(cx + 4, 48 + low, 9, 14 - low, DF, { lift: -0.04 }); a.slab(cx - 15, 59, 12, 5, DF, { lift: 0.14 }); a.slab(cx + 3, 59, 12, 5, DF, { lift: 0.14 }); }
    a.ball(cx, 38 + low - br, 18, 15, DF, { lift: 0.06, noise: 0.08, seed: 93 });                                 // 身體
    a.ball(cx, 42 + low - br, 10, 9, DC, { lift: 0.12 });                                                        // 胸口淺色的毛
    for (let i = 0; i < 9; i++) { const x = cx - 16 + i * 4, y = 50 + low + (i & 1); if (a.has(x, y)) a.px(x, y, DF[0]); if (a.has(x + 1, y + 1)) a.px(x + 1, y + 1, DF[1]); } // 毛的下緣
    const arm = (s, hx, hy, ex, ey, sx2, sy2) => { a.line(cx + s * 14, 30 + low, hx, hy, DF[2]); for (let k = 0; k < 5; k++) a.ball(cx + s * 14 + (hx - cx - s * 14) * k / 4, 30 + low + (hy - 30 - low) * k / 4, 4.2, 4.2, DF, { lift: 0.08 }); a.ball(hx, hy, 3.6, 3.2, DC, { lift: 0.14 }); a.line(ex, ey, sx2, sy2, C.wood[1]); a.line(ex + 1, ey, sx2 + 1, sy2, C.wood[2]); a.ball(sx2, sy2, 2.4, 2.4, C.red, { lift: 0.2 }); };
    for (const s of [-1, 1]) {
      if (pose === 'beat') arm(s, cx + s * 22, 16, cx + s * 22, 16, cx + s * 18, 4);
      else if (pose === 'charge') arm(s, cx + s * 24, 40 + low, cx + s * 24, 40 + low, cx + s * 32, 34 + low);
      else if (pose === 'stun') arm(s, cx + s * 24, 50, cx + s * 24, 50, cx + s * 31, 57);
      else arm(s, cx + s * 21, 46 - br, cx + s * 21, 46 - br, cx + s * 26, 56);
    }
    const hy = (pose === 'charge' ? 30 : 22) + low + tilt * 0.3;                                                // 頭（衝撞時低下來，雙角朝前）
    for (const s of [-1, 1]) { const h0x = cx + s * 7, h0y = hy - 6; for (let k = 0; k < 9; k++) { const u = k / 8, x = h0x + s * (u * 9), y = h0y - Math.sin(u * 2.4) * (pose === 'charge' ? 4 : 9) + (pose === 'charge' ? u * 3 : 0); a.ball(x, y, 2.2 - u, 2 - u * 0.8, HN, { lift: 0.15 }); } }
    a.ball(cx + tilt, hy, 10, 9, DF, { lift: 0.16 }); a.ball(cx + tilt, hy + 4, 6.5, 4.5, DC, { lift: 0.14 });
    if (pose === 'stun') for (const ex of [cx - 5, cx + 4]) { for (let t = 0; t < 9; t++) a.px(ex + tilt + Math.cos(t * 0.9) * t * 0.25, hy - 2 + Math.sin(t * 0.9) * t * 0.25, rgb('#fff6a0')); }
    else for (const ex of [cx - 6, cx + 3]) { a.rect(ex + tilt, hy - 2, 3, 2, rgb(pose === 'charge' ? '#ff5030' : '#ffd040')); a.px(ex + 1 + tilt, hy - 2, rgb('#ffffff')); }
    a.rect(cx - 3 + tilt, hy + 5, 6, 1, rgb('#1a1030')); a.px(cx - 3 + tilt, hy + 6, rgb('#f0e8d0')); a.px(cx + 2 + tilt, hy + 6, rgb('#f0e8d0')); a.rect(cx - 1 + tilt, hy + 2, 2, 1, DF[0]);
    a.seams(0.82);
    return a.outline(0.3).canvas();
  };
  G.spr.drumbeast = { idle: [0, 1].map(f => drumbeast('idle', f)), beat: drumbeast('beat', 0), charge: drumbeast('charge', 0), stun: drumbeast('stun', 0) };

  // ═══════ 第 8 區：幽影沼澤／毒瘴洞 ═══════
  const PUR = ramp('#8a4ab0', 5, 0.42), LIME = [rgb('#a8d040'), rgb('#d8f070'), rgb('#f8ffc0')];
  // 毒瘴 24x30（a，兩格）：一團黃綠色夾著紫色的毒霧，擋住去路（淨瓶的水化得掉）
  G.spr.toxic = [0, 1].map(f => {
    const a = new Art(24, 30), TX = ramp('#7a9a3a', 5, 0.34);
    for (let y = 0; y < 30; y++) for (let x = 0; x < 24; x++) {
      const n = G.vnoise(x / 5 + f * 1.7, y / 5 - f * 0.9, 27), edge = Math.min(x, 23 - x, y, 29 - y);
      if (n + edge * 0.07 < 0.55) continue;
      a.px(x, y, pick(n > 0.76 ? PUR : TX, n * 0.9 - y / 70, x, y), n > 0.7 ? 240 : 190);
      if (n > 0.8 && hash2(x, y, f + 5) < 0.1) a.px(x, y, rgb('#e8ff90'));
    }
    return a.canvas();
  });
  // 毒蛙 20x18（[0] 蹲著、[1] 跳起來、[2] 鼓起喉嚨要吐毒液）：鮮綠色、背上一塊塊紫色毒斑，肚子淡黃，一對黃眼睛
  const frog = pose => {
    const a = new Art(20, 18), FG = ramp('#5ab040', 5, 0.42), BY = ramp('#e8e0a0', 3, 0.2), cx = 10, by = pose === 1 ? 9 : 11;
    if (pose === 1) { for (const s of [-1, 1]) { a.line(cx + s * 4, 12, cx + s * 7, 16, FG[1]); a.line(cx + s * 5, 12, cx + s * 8, 16, FG[2]); a.rect(cx + s * 8 - 1, 17, 3, 1, FG[1]); } a.ball(cx, by, 6, 5.5, FG, { lift: 0.1 }); }
    else { for (const s of [-1, 1]) { a.ball(cx + s * 6, 13, 3.5, 3, FG, { lift: 0.02 }); a.rect(cx + s * 7 - 1, 16, 3, 1, FG[1]); } a.ball(cx, by, 7, 5.5, FG, { lift: 0.1 }); for (const s of [-1, 1]) a.rect(cx + s * 3 - 1, 16, 2, 1, FG[2]); }
    for (const [x, y] of [[-3, -2], [2, -3], [4, 0], [-5, 1], [0, 0]]) a.ball(cx + x, by + y, 1.3, 1.1, PUR, { lift: 0.1 });
    if (pose === 2) a.ball(cx, by + 4, 4.5, 3, LIME, { lift: 0.2 }); else a.ball(cx, by + 3.5, 3.5, 1.6, BY, { lift: 0.1 });
    for (const s of [-1, 1]) { a.ball(cx + s * 3.5, by - 4.5, 2.2, 2, FG, { lift: 0.2 }); a.px(cx + s * 3.5, by - 5, rgb('#1a1020')); a.px(cx + s * 3.5 - 1, by - 5, rgb('#ffe060')); }
    a.rect(cx - 2, by + 1, 5, 1, FG[0]);
    return a.outline(0.3).canvas();
  };
  G.spr.frog = [frog(0), frog(1), frog(2)];
  // 泥怪 24x22、小泥怪 14x12（兩格：一扭一扭地走）：一大團灰褐色的爛泥，身上冒著泡泡，一對發黃光的眼睛、一張歪嘴
  const MUD = ramp('#6a5a48', 5, 0.38);
  const mudBlob = (w, h, f) => {
    const a = new Art(w, h), cx = w / 2 - 0.5, s = w / 24;
    a.ball(cx, h - 3, w * 0.47, 2.6, MUD, { lift: -0.05 });
    a.ball(cx + (f ? 0.6 : -0.6), h * 0.55, w * 0.4, h * 0.42, MUD, { lift: 0.06, noise: 0.12, seed: 41 + f });
    for (const [x, y, r] of [[-0.22, 0.3, 1.4], [0.2, 0.24, 1], [0.05, 0.4, 0.8]]) a.ball(cx + x * w, y * h + (f ? 1 : 0), Math.max(0.8, r * s * 1.2), Math.max(0.8, r * s), [MUD[3], MUD[4], rgb('#c8b8a0')], { lift: 0.2 });
    const es = Math.max(1, Math.round(2 * s)); for (const ex of [-0.17, 0.1]) a.rect(Math.round(cx + ex * w), Math.round(h * 0.47), es, es, rgb('#ffd040'));
    a.line(cx - 3 * s, h * 0.68, cx + 3 * s, h * 0.64, rgb('#2a1e14'));
    return a.outline(0.3).canvas();
  };
  G.spr.mud = [0, 1].map(f => mudBlob(24, 22, f)); G.spr.mudlet = [0, 1].map(f => mudBlob(14, 12, f));
  // 毒菇 20x24（[0] 平常、[1] 菌傘鼓起來、快噴孢子了）：紫色的大菌傘、黃綠色的斑點，白色的柄上一對小眼睛
  const shroom = sw => {
    const a = new Art(20, 24), cx = 9.5, STK = ramp('#e8e0d0', 4, 0.24), up = sw ? 1 : 0;
    a.slab(6, 13, 8, 10, STK, { gx: 0.5 }); a.rect(5, 22, 10, 2, STK[1]);
    for (const ex of [7, 11]) { a.rect(ex, 16, 2, 2, rgb('#1a1020')); a.px(ex, 16, rgb('#ffffff')); }
    a.ball(cx, 9 - up, sw ? 9.5 : 8.5, sw ? 7.5 : 6.5, PUR, { lift: 0.12, clip: (x, y) => y < 13 });
    for (let x = 0; x < 20; x++) if (a.has(x, 12)) a.px(x, 12, PUR[1]);
    for (const [x, y, r] of [[6, 6, 1.6], [12, 5, 1.3], [14, 9, 1.2], [4, 10, 1], [9, 9, 1.1]]) a.ball(x, y - up, r, r, LIME, { lift: 0.2 });
    return a.outline(0.3).canvas();
  };
  G.spr.shroom = [shroom(false), shroom(true)];
  G.spr.poisonShot = orbShot(ramp('#8ac040', 5, 0.46), '#f0ffb0'); // 毒蛙吐的毒液
  G.spr.pureShot = orbShot(ramp('#8ad8f8', 5, 0.4), '#ffffff');   // 淨瓶灑出來的淨水
  // 蟾蜍王吐的毒泡泡 16x16：半透明的紫色泡泡
  G.spr.bubble = (() => {
    const a = new Art(16, 16), BB = ramp('#9a5ac0', 5, 0.42);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 8); if (d > 7) continue; a.px(x, y, d > 5.6 ? BB[3] : pick(BB, 0.4 + (8 - y) / 30, x, y), d > 5.6 ? 235 : 130); }
    a.rect(5, 4, 2, 2, rgb('#ffffff')); a.px(4, 6, rgb('#f0d8ff')); a.px(10, 11, BB[4]);
    return a.canvas();
  })();
  // 道具圖示 16x16：淨瓶（白瓷的細頸瓶、瓶口插著一枝柳條，瓶身一圈青色的花紋）、避毒珠（紫色的寶珠，裡面一團黃綠色的光）
  G.spr.itemVase = (() => {
    const a = new Art(16, 16), POR = ramp('#e8eef4', 4, 0.26);
    a.ball(8, 11, 4.6, 4.2, POR, { lift: 0.12 }); a.slab(7, 4, 3, 4, POR, { gx: 0.5 }); a.ball(8.5, 4, 2.4, 1, POR, { lift: 0.2 });
    for (let x = 3; x <= 13; x++) if (a.has(x, 11)) a.px(x, 11, rgb('#4aa0b8'));
    a.px(6, 9, rgb('#ffffff')); a.px(6, 10, rgb('#ffffff'));
    a.line(9, 3, 12, 0, rgb('#5a9a3a')); a.line(9, 3, 14, 3, rgb('#6ab040')); a.px(11, 0, rgb('#8ad050')); a.px(13, 2, rgb('#8ad050')); a.px(12, 4, rgb('#8ad050'));
    return a.outline(0.3).canvas();
  })();
  G.spr.itemPearlG = (() => {
    const a = new Art(16, 16);
    a.ball(8, 8, 6.5, 6.5, PUR, { lift: 0.16 }); a.ball(8.5, 8.5, 3.2, 3, LIME, { lift: 0.1 });
    a.px(5, 4, rgb('#ffffff')); a.px(6, 4, rgb('#ffffff')); a.px(5, 5, rgb('#f0d8ff'));
    return a.outline(0.3).canvas();
  })();
  // 第 8 隻魔王：蟾蜍王 76x58（正面朝下）：一身墨綠、長滿疙瘩和紫色毒斑的大蟾蜍，淡黃色的肚子，一對金色大眼，兩眼中間頂著一頂荷葉金冠
  //   pose：idle（兩格：喉嚨一鼓一鼓）、gape（嘴巴張得老大，喉嚨深處發出綠光——弱點！）、air（跳起來：四條腿伸直）、stun（被淨瓶的水嗆到翻倒：肚子朝天、四腳亂踢，兩格）
  const TD = ramp('#4a6a34', 6, 0.42), TB = ramp('#e0d090', 4, 0.26), DK = rgb('#1a1020');
  const toad = (pose, f) => {
    const a = new Art(76, 58), cx = 38;
    if (pose === 'stun') {
      for (const s of [-1, 1]) for (const [x0, y0, x1, y1] of [[14, 34, 26 + f * 2, 14 + f * 3], [8, 42, 30 - f * 2, 30 - f]]) { for (let k = 0; k < 3; k++) a.line(cx + s * x0, y0 + k, cx + s * x1, y1 + k, TD[2 + (k === 1 ? 1 : 0)]); a.ball(cx + s * x1, y1 + 1, 3.5, 2.5, TD, { lift: 0.15 }); }
      a.ball(cx, 36, 25, 15, TB, { lift: 0.08 }); for (const y of [30, 35, 40]) for (let x = cx - 22; x <= cx + 22; x++) if (a.has(x, y) && (x + y) % 3) a.px(x, y, TB[1]);
      a.ball(cx, 50, 17, 7, TD, { lift: 0.1 });
      for (const s of [-1, 1]) { a.ball(cx + s * 9, 52, 4, 3.5, C.gold, { lift: 0.1 }); for (let t = 0; t < 9; t++) a.px(cx + s * 9 + Math.cos(t * 0.9 + s) * t * 0.35, 52 + Math.sin(t * 0.9 + s) * t * 0.3, DK); }
      for (let i = -3; i <= 3; i++) a.px(cx + i, 46 - Math.abs(i) % 2, DK);
      a.seams(0.82); return a.outline(0.3).canvas();
    }
    const air = pose === 'air', gape = pose === 'gape', by = air ? 30 : 34;
    for (const s of [-1, 1]) { // 後腿
      if (air) { for (let k = 0; k < 4; k++) a.line(cx + s * 16, by + 6 + k, cx + s * 30, by + 18 + k, TD[k === 0 ? 3 : 2]); a.ball(cx + s * 31, by + 22, 5, 2.5, TD, { lift: 0.1 }); }
      else { a.ball(cx + s * 24, by + 12, 10, 8, TD, { lift: 0.02, noise: 0.08, seed: 97 }); for (let i = 0; i < 3; i++) a.rect(cx + s * (26 + i * 3) - 1, by + 19, 2, 2, TD[1]); }
    }
    a.ball(cx, by, 28, 18, TD, { lift: 0.06, noise: 0.1, seed: 95 });                                            // 身體
    for (let i = 0; i < 28; i++) { const x = cx + (hash2(i, 1, 96) - 0.5) * 50, y = by - 15 + hash2(i, 2, 96) * 20; if (a.has(Math.round(x), Math.round(y))) a.ball(x, y, 1.6, 1.3, hash2(i, 3, 96) < 0.35 ? PUR : TD, { lift: 0.28 }); } // 疙瘩和毒斑
    if (!air) a.ball(cx, by + 11, 17, 7, TB, { lift: 0.1, clip: (x, y) => a.has(x, y) });                        // 肚子
    for (const s of [-1, 1]) { a.slab(cx + s * 15 - 2, by + 10, 5, air ? 12 : 9, TD, { lift: 0.04 }); for (let i = 0; i < 3; i++) a.px(cx + s * 15 - 2 + i * 2, by + (air ? 22 : 19), TD[1]); } // 前腳
    for (const s of [-1, 1]) { a.ball(cx + s * 12, by - 16, 6.5, 6, TD, { lift: 0.2 }); a.ball(cx + s * 12, by - 17, 4.2, 3.8, C.gold, { lift: 0.12 }); a.rect(cx + s * 12 - 2, by - 17, 5, 1, DK); a.px(cx + s * 12 - 2, by - 19, rgb('#ffffff')); } // 金色大眼
    for (let i = -5; i <= 5; i++) { const h = [2, 4, 2, 5, 2, 6, 2, 5, 2, 4, 2][i + 5]; for (let j = 0; j < h; j++) a.px(cx + i, by - 18 - j, C.gold[j === h - 1 ? 3 : 2]); } // 荷葉金冠
    a.rect(cx - 5, by - 18, 11, 1, C.gold[1]); a.ball(cx, by - 21, 1.6, 1.6, [rgb('#3a8a3a'), rgb('#5ab050'), rgb('#8ad070')]);
    if (gape) { // 張大嘴巴：嘴裡暗紫紅、喉嚨深處一團綠光、粉紅色的舌頭
      a.ball(cx, by + 3, 19, 10, [rgb('#2a0a1a'), rgb('#4a1428'), rgb('#6a2038')], { lift: -0.1 });
      a.ball(cx, by + 1, 7, 4.5, LIME, { lift: 0.1 }); a.ball(cx, by + 9, 9, 3, ramp('#e07090', 4, 0.3), { lift: 0.15 });
      for (let x = cx - 19; x <= cx + 19; x++) { const y = by - 7 + Math.round(((x - cx) / 19) ** 2 * 6); a.px(x, y, TD[4]); }
    } else {
      for (let x = cx - 21; x <= cx + 21; x++) { const y = by + 1 + Math.round(((x - cx) / 21) ** 2 * -5 + 5); a.px(x, y, DK); a.px(x, y + 1, TD[1]); } // 一張大嘴（嘴角往下）
      if (!air) a.ball(cx, by + 9, f ? 9 : 6.5, f ? 4.5 : 3, TB, { lift: 0.25 });                                // 喉嚨一鼓一鼓
    }
    a.seams(0.82);
    return a.outline(0.3).canvas();
  };
  G.spr.toad = { idle: [0, 1].map(f => toad('idle', f)), gape: toad('gape', 0), air: toad('air', 0), stun: [0, 1].map(f => toad('stun', f)) };

  // ═══════ 第 9 區：千機城／機關樓 ═══════
  const BRASS = ramp('#c8962e', 5, 0.42), IRON = ramp('#646a7a', 5, 0.4), PINE = ramp('#c48a4a', 5, 0.36), RUST = ramp('#9a4a2a', 4, 0.32), KD = rgb('#1c1420');
  // 小齒輪：圓心 (cx,cy)、半徑 r、齒數 n、轉動角度 rot
  const cog = (a, cx, cy, r, n, rot, R, hole) => {
    for (let y = Math.floor(cy - r - 2); y <= Math.ceil(cy + r + 2); y++) for (let x = Math.floor(cx - r - 2); x <= Math.ceil(cx + r + 2); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) - rot;
      const tooth = Math.cos(ang * n) > 0.2 ? 1.6 : 0;
      if (d > r + tooth || d < (hole || 0)) continue;
      a.px(x, y, pick(R, 0.75 - (dx + dy) / (r * 4) - (d > r ? 0.15 : 0), x, y));
    }
  };
  // 木人 16x24（[0][1] 走路兩格、[2] 上緊發條要衝過來）：上了漆的木頭娃娃，圓腦袋畫著一張笑臉，背上插著一支黃銅發條
  const puppet = f => {
    const a = new Art(16, 24), cx = 7.5, lg = f === 1 ? 1 : 0;
    for (const s of [-1, 1]) a.slab(cx + s * 2.5 - 1, 17, 3, 6 - (s > 0 ? lg : 1 - lg), PINE, { gx: 0.3 });              // 兩條腿
    for (const s of [-1, 1]) a.rect(Math.round(cx + s * 2.5) - 1, 22 - (s > 0 ? lg : 1 - lg), 3, 1, RUST[1]);
    a.slab(4, 10, 8, 8, RUST, { gx: 0.4, gy: 0.2 }); a.rect(4, 13, 8, 1, BRASS[2]);                                         // 身體：紅漆木甲、一條銅腰帶
    for (const s of [-1, 1]) { const ay = f === 2 ? 8 : 11; a.slab(cx + s * 5.5 - 1, ay, 2, 6, PINE, { gx: 0.4 }); a.ball(cx + s * 5.5, ay + 6, 1.4, 1.4, PINE); } // 兩隻手（上發條時舉起來）
    a.ball(cx, 6, 4.5, 4.5, PINE, { lift: 0.1 });                                                                            // 圓腦袋
    a.rect(5, 5, 2, 2, KD); a.rect(9, 5, 2, 2, KD); a.px(5, 5, rgb('#ffffff')); a.px(9, 5, rgb('#ffffff')); a.px(4, 8, rgb('#e07a7a')); a.px(11, 8, rgb('#e07a7a')); a.px(7, 8, C.red[2]); a.px(8, 8, C.red[2]); // 畫上去的臉：圓眼睛、紅臉頰、小紅嘴
    a.rect(7, 0, 2, 2, PINE[1]); for (const [x, y] of [[4, 4], [11, 4], [7, 2]]) a.px(x, y, PINE[0]); for (const s of [-1, 1]) a.ball(cx + s * 5.5, 11, 1.3, 1.3, BRASS); // 頭頂的木栓、木紋、肩膀的銅關節
    const k = f === 2 ? 3 : 1; a.rect(12, 11, 2, 2, BRASS[2]); a.line(14, 12 - k, 14, 12 + k, BRASS[3]); a.line(15, 12 - k, 15, 12 + k, BRASS[1]); // 背上的發條
    return a.outline(0.3).canvas();
  };
  G.spr.puppet = [puppet(0), puppet(1), puppet(2)];
  // 機關弩 20x14 的底座 ＋ 18x12 的弩（朝右，畫的時候再轉向）
  G.spr.xbowBase = (() => {
    const a = new Art(20, 14);
    a.ball(10, 9, 9, 4.5, IRON, { lift: 0.05 }); a.ball(10, 7, 6.5, 3.5, IRON, { lift: 0.2 });
    cog(a, 10, 7, 3, 6, 0, BRASS, 1); for (const x of [3, 16]) a.rect(x, 9, 1, 1, BRASS[3]);
    return a.outline(0.3).canvas();
  })();
  G.spr.xbowArm = [0, 1].map(f => {
    const a = new Art(18, 12);
    a.slab(2, 5, 13, 3, PINE, { gy: 0.5 }); a.rect(14, 4, 3, 5, IRON[2]);                                // 弩身
    for (let i = 0; i < 6; i++) { a.px(10 - Math.round(i * 0.4), 4 - i, BRASS[2]); a.px(10 - Math.round(i * 0.4), 7 + i, BRASS[2]); } // 弓臂
    a.line(8, 0, 8 - (f ? 3 : 0), 5, rgb('#e8e0c8')); a.line(8, 11, 8 - (f ? 3 : 0), 7, rgb('#e8e0c8'));   // 弓弦（[1] 拉滿）
    a.line(f ? 5 : 8, 6, 16, 6, IRON[3]); a.px(17, 6, rgb('#ffffff'));                                     // 弩箭
    return a.outline(0.3).canvas();
  });
  G.spr.gbolt = (() => { const a = new Art(12, 5); a.line(0, 2, 9, 2, PINE[3]); a.line(0, 1, 2, 1, RUST[3]); a.line(0, 3, 2, 3, RUST[3]); a.rect(9, 1, 2, 3, IRON[3]); a.px(11, 2, rgb('#ffffff')); return a.outline(0.3).canvas(); })();
  // 滾輪 18x18（兩格：一邊滾一邊轉）：鐵做的大輪子，外圈一圈尖刺，輪軸是黃銅的
  G.spr.roller = [0, 1].map(f => {
    const a = new Art(18, 18), rot = f * Math.PI / 8;
    for (let i = 0; i < 8; i++) { const an = rot + i * Math.PI / 4; for (let r = 6; r <= 8.6; r += 0.5) a.px(Math.round(8.5 + Math.cos(an) * r), Math.round(8.5 + Math.sin(an) * r), IRON[r > 8 ? 4 : 3]); }
    a.ball(8.5, 8.5, 6.6, 6.6, IRON, { lift: 0.05 }); a.ball(8.5, 8.5, 4.6, 4.6, IRON, { lift: -0.15 });
    for (let i = 0; i < 4; i++) { const an = rot + i * Math.PI / 2; a.line(8.5, 8.5, 8.5 + Math.cos(an) * 4.4, 8.5 + Math.sin(an) * 4.4, IRON[3]); }
    a.ball(8.5, 8.5, 1.8, 1.8, BRASS, { lift: 0.2 });
    return a.outline(0.3).canvas();
  });
  // 地刺機關 24x24（一格）：[0] 收起來的鐵板（一排排小洞）、[1] 快冒出來了（洞裡發紅光）、[2] 尖刺冒出來
  G.spr.trap = [0, 1, 2].map(s => {
    const a = new Art(24, 24);
    a.slab(1, 2, 22, 21, IRON, { gx: 0.15, gy: 0.2, lift: -0.08 }); a.rect(1, 2, 22, 1, IRON[3]); a.rect(1, 22, 22, 1, IRON[0]);
    for (const [x, y] of [[1, 2], [21, 2], [1, 21], [21, 21]]) a.rect(x, y, 2, 1, BRASS[2]);
    for (const [x, y] of [[6, 7], [12, 7], [18, 7], [9, 12], [15, 12], [6, 17], [12, 17], [18, 17]]) {
      if (s === 2) { for (let k = 0; k < 7; k++) { a.px(x, y - k + 2, k > 5 ? rgb('#ffffff') : IRON[4 - (k >> 1)]); if (k < 4) a.px(x - 1, y - k + 2, IRON[2]); } }
      else { a.rect(x - 1, y, 2, 2, s ? rgb('#ff5a3a') : KD); if (s) a.px(x - 1, y, rgb('#ffd0a0')); }
    }
    return a.canvas();
  });
  // 刀輪閘 24x30（%，佔一格、兩格動畫）：鐵框裡卡著兩片一直轉的鋸齒刀輪，刀棍伸進去只會被彈開（乾坤圈卡得住）
  G.spr.gearblade = [0, 1].map(f => {
    const a = new Art(24, 30), SAW = ramp('#a8b0c0', 5, 0.5);
    a.slab(1, 2, 22, 28, IRON, { lift: -0.12 }); a.slab(3, 4, 18, 24, IRON, { lift: -0.45 }); a.rect(1, 2, 22, 1, IRON[3]);
    for (const y of [3, 28]) for (const x of [3, 20]) a.rect(x, y, 2, 1, BRASS[3]);
    cog(a, 12, 10, 6.5, 10, f * 0.31, SAW, 2); cog(a, 12, 22, 6.5, 10, -f * 0.31 + 0.16, SAW, 2);
    a.ball(12, 10, 2, 2, BRASS, { lift: 0.2 }); a.ball(12, 22, 2, 2, BRASS, { lift: 0.2 });
    return a.outline(0.3).canvas();
  });
  // 木箱 24x26、煙囪 20x44（千機城的擺設，擋路）
  G.spr.crate = (() => {
    const a = new Art(24, 26);
    a.slab(2, 4, 20, 20, PINE, { gx: 0.3, gy: 0.3, noise: 0.06, seed: 77 }); a.slab(2, 2, 20, 4, PINE, { lift: 0.18 });
    for (const y of [9, 15, 21]) a.rect(2, y, 20, 1, PINE[0]); a.line(3, 6, 21, 23, PINE[1]); a.line(3, 23, 21, 6, PINE[1]);
    for (const x of [2, 21]) a.rect(x, 2, 1, 22, IRON[2]); a.rect(2, 2, 20, 1, IRON[3]); a.rect(2, 23, 20, 1, IRON[1]);
    return a.outline(0.3).canvas();
  })();
  G.spr.chimney = (() => {
    const a = new Art(20, 44);
    a.slab(3, 6, 14, 37, RUST, { gx: 0.4, noise: 0.08, seed: 79 }); for (let y = 9; y < 43; y += 4) for (let x = 3; x < 17; x++) a.px(x, y, RUST[0]);
    for (let y = 9; y < 43; y += 8) for (let x = 3 + (y % 16 ? 3 : 0); x < 17; x += 6) a.px(x, y + 2, RUST[0]);
    a.slab(1, 2, 18, 5, IRON, { gy: 0.4 }); a.rect(4, 2, 12, 2, KD); a.rect(1, 22, 18, 2, BRASS[1]);
    return a.outline(0.3).canvas();
  })();
  // 乾坤圈（飛出去的樣子 12x12，兩格：一邊轉一邊閃）和道具圖示
  const goldRing = (a, cx, cy, r, w, f) => {
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > r || d < r - w) continue; a.px(x, y, pick(C.gold, 0.7 - (x - cx + y - cy) / (r * 3) + (f && (x + y) % 5 === 0 ? 0.3 : 0), x, y)); }
  };
  G.spr.ringShot = [0, 1].map(f => { const a = new Art(12, 12); goldRing(a, 6, 6, 5.6, 2.2, f); a.px(f ? 3 : 8, f ? 3 : 2, rgb('#ffffff')); return a.outline(0.3).canvas(); });
  G.spr.itemRing = (() => {
    const a = new Art(16, 16); goldRing(a, 8, 7.5, 6.5, 2.4, 0);
    a.line(4, 12, 2, 15, C.red[2]); a.line(5, 12, 4, 15, C.red[3]); a.line(3, 11, 1, 13, C.red[1]); a.px(5, 4, rgb('#ffffff'));
    return a.outline(0.3).canvas();
  })();
  // 筋斗雲（重要物品）16x16：一朵捲成漩渦的金邊白雲
  G.spr.itemJindou = (() => {
    const a = new Art(16, 16), CL = ramp('#f0f0ff', 4, 0.22);
    for (const [x, y, r] of [[5, 9, 3.6], [9, 8, 4.2], [12.5, 10, 2.8], [8, 11, 3.4]]) a.ball(x, y, r, r * 0.85, CL, { lift: 0.15 });
    for (let t = 0; t < 14; t++) a.px(Math.round(9 + Math.cos(t * 0.6) * t * 0.22), Math.round(8.5 + Math.sin(t * 0.6) * t * 0.2), C.gold[2]);
    a.line(1, 12, 4, 13, C.gold[2]); a.line(0, 14, 3, 14, C.gold[1]);
    return a.outline(0.3).canvas();
  })();
  // 第 9 隻魔王：木甲將軍 64x66：一具兩人高的木頭機關人。紅漆木甲、黃銅護肩、頭盔頂著一片銅冠，眼睛是兩點橘紅的光
  //   front（正面，兩格走路）、back（背面：背上一塊鎖著的銅蓋）、jamF／jamB（被乾坤圈卡住：全身冒火花；背蓋彈開，露出一顆發藍光的動力核心）
  //   noL／noR：拳頭打出去時那一邊的手臂只剩一截（拳頭另外畫）
  const CORE = ramp('#4ab8f0', 5, 0.5);
  const mecha = (view, f, o) => {
    o = o || {}; const a = new Art(64, 66), cx = 32, bob = f ? 1 : 0, back = view === 'back';
    for (const s of [-1, 1]) { const lift = (s > 0) === !!f ? 1 : 0; a.slab(cx + s * 8 - 4, 46 - lift, 8, 16, PINE, { gx: 0.3 }); a.slab(cx + s * 8 - 5, 59 - lift, 10, 5, IRON, { gy: 0.4 }); a.rect(cx + s * 8 - 4, 52 - lift, 8, 2, BRASS[2]); } // 兩條腿、鐵靴、膝蓋的銅箍
    a.slab(cx - 13, 44 + bob, 26, 6, RUST, { gx: 0.3 }); for (let x = cx - 12; x < cx + 13; x += 4) a.rect(x, 44 + bob, 1, 6, RUST[0]); // 裙甲
    a.slab(cx - 15, 20 + bob, 30, 25, back ? PINE : RUST, { gx: 0.35, gy: 0.3, noise: 0.08, seed: 91 });                  // 軀幹
    for (let y = 24 + bob; y < 44 + bob; y += 5) for (let x = cx - 14; x < cx + 15; x++) if (a.has(x, y)) a.px(x, y, (back ? PINE : RUST)[0]); // 一片片木甲
    if (!back) { cog(a, cx, 31 + bob, 6, 8, f * 0.4, BRASS, 2); a.ball(cx, 31 + bob, 2, 2, [rgb('#ff8a3a'), rgb('#ffc060'), rgb('#fff0b0')]); } // 胸口的大齒輪
    else { // 背上的銅蓋：鎖著（平常）或彈開（露出動力核心）
      a.slab(cx - 9, 23 + bob, 18, 17, BRASS, { gx: 0.3 }); a.rect(cx - 9, 23 + bob, 18, 1, BRASS[4]);
      if (o.open) { a.slab(cx - 7, 25 + bob, 14, 13, IRON, { lift: -0.35 }); cog(a, cx - 3, 29 + bob, 3, 6, f, BRASS, 1); cog(a, cx + 4, 34 + bob, 3, 6, -f, BRASS, 1); a.ball(cx, 31.5 + bob, 4.5, 4.5, CORE, { lift: 0.2 }); a.rect(cx - 1, 29 + bob, 2, 2, rgb('#ffffff')); a.slab(cx - 9, 14 + bob, 18, 8, BRASS, { gx: 0.3, lift: 0.1 }); } // 蓋子往上掀開
      else { for (const [x, y] of [[-7, 2], [6, 2], [-7, 15], [6, 15]]) a.px(cx + x, 23 + bob + y, IRON[1]); a.rect(cx - 2, 30 + bob, 4, 3, IRON[2]); a.px(cx, 31 + bob, KD); }
    }
    for (const s of [-1, 1]) { // 手臂：銅護肩、木頭手臂、鐵拳頭
      if ((s < 0 && o.noL) || (s > 0 && o.noR)) { a.ball(cx + s * 19, 22 + bob, 7, 5.5, BRASS, { lift: 0.15 }); a.slab(cx + s * 20 - 3, 26 + bob, 6, 5, PINE); a.rect(cx + s * 20 - 2, 31 + bob, 4, 1, BRASS[1]); continue; }
      const up = o.armsUp ? -8 : 0; a.slab(cx + s * 20 - 3, 26 + bob + up, 6, 15, PINE, { gx: 0.4 }); a.ball(cx + s * 20, 44 + bob + up, 5, 4.5, IRON, { lift: 0.15 });
      a.ball(cx + s * 19, 22 + bob, 7, 5.5, BRASS, { lift: 0.15 }); for (let i = -2; i <= 2; i++) a.px(cx + s * 19 + i * 2, 20 + bob, BRASS[4]);
    }
    a.slab(cx - 8, 7 + bob, 16, 14, back ? IRON : PINE, { gx: 0.3 }); a.rect(cx - 9, 7 + bob, 18, 3, IRON[2]);            // 頭（戴著鐵盔）
    for (let i = -5; i <= 5; i++) { const h = 7 - Math.abs(i); for (let j = 0; j < h; j++) a.px(cx + i, 6 + bob - j, BRASS[j === h - 1 ? 4 : 2]); } // 頭盔上的銅冠
    if (!back) { const eye = o.jam ? [rgb('#6a7a8a'), rgb('#9aaaba')] : [rgb('#ff6a1a'), rgb('#ffd070')]; for (const s of [-1, 1]) { a.rect(cx + s * 4 - 1, 13 + bob, 3, 2, eye[0]); a.px(cx + s * 4, 13 + bob, eye[1]); } a.rect(cx - 4, 17 + bob, 8, 1, IRON[0]); for (let x = cx - 3; x <= cx + 3; x += 2) a.px(x, 18 + bob, IRON[0]); }
    a.seams(0.85);
    return a.outline(0.3).canvas();
  };
  // 撲倒在地上 64x48（被乾坤圈卡住、往前撲倒：腳在上、頭在下，背朝天；背上的銅蓋彈開，露出發藍光的動力核心——這時才打得痛）
  const mechaProne = f => {
    const a = new Art(64, 48), cx = 32;
    for (const s of [-1, 1]) { a.slab(cx + s * 8 - 4, 5, 8, 14, PINE, { gx: 0.3, gy: -0.1 }); a.slab(cx + s * 8 - 5, 1, 10, 5, IRON, { gy: 0.3 }); a.rect(cx + s * 8 - 4, 11, 8, 2, BRASS[2]); } // 兩條腿（腳底朝上）
    a.slab(cx - 13, 17, 26, 5, RUST, { gx: 0.3 }); for (let x = cx - 12; x < cx + 13; x += 4) a.rect(x, 17, 1, 5, RUST[0]);
    for (const s of [-1, 1]) { a.slab(s < 0 ? cx - 30 : cx + 15, 25, 15, 6, PINE, { gy: 0.4 }); a.ball(cx + s * 30, 28, 4.5, 4, IRON, { lift: 0.15 }); a.ball(cx + s * 17, 25, 6, 5, BRASS, { lift: 0.15 }); } // 兩隻手攤在地上
    a.slab(cx - 15, 20, 30, 20, PINE, { gx: 0.35, gy: 0.3, noise: 0.08, seed: 93 });                                   // 背
    a.slab(cx - 9, 22, 18, 15, IRON, { lift: -0.35 }); a.rect(cx - 9, 22, 18, 1, IRON[0]);                              // 銅蓋彈開後的洞
    cog(a, cx - 4, 26, 3, 6, f * 0.5, BRASS, 1); cog(a, cx + 4, 33, 3, 6, -f * 0.5, BRASS, 1);
    a.ball(cx, 29.5, f ? 5.2 : 4.6, f ? 5.2 : 4.6, CORE, { lift: 0.2 }); a.rect(cx - 2, 27, 2, 2, rgb('#ffffff'));        // 動力核心（一閃一閃）
    a.slab(cx + 10, 14, 12, 9, BRASS, { gx: 0.3, lift: 0.1 }); a.rect(cx + 10, 22, 12, 1, BRASS[0]);                   // 彈開的銅蓋
    a.slab(cx - 8, 38, 16, 9, IRON, { gx: 0.3 }); for (let i = -4; i <= 4; i++) a.px(cx + i, 47 - (4 - Math.abs(i)) % 2, BRASS[3]); // 頭（鐵盔朝下）
    a.seams(0.85);
    return a.outline(0.3).canvas();
  };
  G.spr.mecha = {
    front: [0, 1].map(f => mecha('front', f)), spin: mecha('front', 0, { armsUp: true }), noL: mecha('front', 0, { noL: true }), noR: mecha('front', 0, { noR: true }),
    jam: mecha('front', 0, { jam: true }), prone: [0, 1].map(f => mechaProne(f))
  };
  G.spr.mechaFist = (() => { const a = new Art(16, 14); a.ball(8, 7, 7, 6, IRON, { lift: 0.15 }); for (const x of [4, 7, 10]) a.rect(x, 2, 2, 4, IRON[3]); a.rect(2, 9, 12, 2, BRASS[2]); return a.outline(0.3).canvas(); })();


  // ───────────── 第 10 區：天外雲宮 ─────────────
  const CLOUDW = ramp('#e8ecfa', 5, 0.24), JADE = ramp('#7ac8b0', 5, 0.36), ARMOR = ramp('#8aa0c8', 5, 0.4), ROBE = ramp('#4a2a72', 6, 0.42), MASKC = ramp('#ece8f4', 4, 0.22), HAND = ramp('#a8a0d0', 4, 0.3);
  // 任務告示牌 28x30：兩根木樁撐著一塊木板，上面貼著幾張懸賞單，頂上一條小屋簷
  G.spr.board = (() => {
    const a = new Art(28, 30), WD = C.wood, PAPER = ramp('#f2e6c4', 4, 0.2);
    for (const x of [4, 21]) a.slab(x, 12, 3, 18, WD, { gx: 0.4 });                          // 木樁
    a.slab(2, 6, 24, 16, WD, { gy: 0.3, noise: 0.08, seed: 91 }); a.rect(2, 6, 24, 1, WD[3]);  // 木板
    a.slab(1, 3, 26, 3, C.red, { gy: 0.4 }); a.rect(0, 5, 28, 1, C.red[0]);                   // 小屋簷
    for (const [x, y, w, h] of [[5, 9, 6, 8], [13, 8, 5, 6], [19, 10, 5, 7], [12, 15, 6, 5]]) { a.slab(x, y, w, h, PAPER, { gy: 0.3 }); for (let j = y + 2; j < y + h - 1; j += 2) a.rect(x + 1, j, w - 2, 1, PAPER[0]); a.px(x + (w >> 1), y, C.red[2]); }
    return a.outline(0.3).canvas();
  })();
  // 鎮雲珠的供台 26x34：兩層石階、刻著金紋的石柱，頂上一朵紅蓮（珠子另外畫，會隨碎片數變化）
  G.spr.altar = (() => {
    const a = new Art(26, 34), ST = ramp('#b4b0a4', 5, 0.3), LOTUS = ramp('#e8707a', 5, 0.34);
    a.slab(1, 28, 24, 6, ST, { gy: 0.5, noise: 0.05, seed: 71 }); a.rect(1, 28, 24, 1, ST[4]);           // 下層石階
    a.slab(4, 24, 18, 5, ST, { gy: 0.5, noise: 0.05, seed: 72 }); a.rect(4, 24, 18, 1, ST[4]);           // 上層石階
    a.slab(8, 12, 10, 13, ST, { gx: 0.4, noise: 0.06, seed: 73 });                                       // 石柱
    a.rect(8, 15, 10, 1, C.gold[2]); a.rect(8, 21, 10, 1, C.gold[1]); for (let y = 17; y <= 19; y++) a.px(12 + (y % 2), y, C.gold[3]); // 金紋
    a.slab(6, 11, 14, 2, ST, { gy: 0.4 });                                                               // 柱頭
    for (const [px, w] of [[4, 5], [9, 4], [13, 4], [17, 5]]) a.ball(px + w / 2, 8.5, w / 2 + 0.6, 2.8, LOTUS, { lift: 0.2 }); // 蓮花瓣
    a.ball(13, 9.5, 6, 1.6, C.gold, { lift: 0.1 });                                                     // 蓮心（放珠子的地方）
    return a.outline(0.3).canvas();
  })();
  // 靈泉 24x20：迷宮入口旁的回復點，一圈石頭圍著一小池發光的泉水
  G.spr.spring = (() => {
    const a = new Art(24, 20), ST = ramp('#a8a49a', 5, 0.3), WT = ramp('#58c8e0', 5, 0.32);
    fill(a, ST, (x, y) => ((x + 0.5 - 12) / 11) ** 2 + ((y + 0.5 - 11) / 7.5) ** 2 <= 1 && y >= 9, 1, 6, 23, 19, { gy: 0.5, lift: -0.15 }); // 石盆側面
    a.ball(12, 9, 11, 5.6, ST, { lift: 0.18 });                                                                                   // 石盆邊緣
    for (let i = 0; i < 10; i++) { const t = i / 10 * Math.PI * 2; a.px(Math.round(12 + Math.cos(t) * 10), Math.round(9 + Math.sin(t) * 5), ST[1]); } // 石塊的縫
    a.ball(12, 9, 8, 3.6, WT, { lift: 0.3 });                                                                                     // 泉水
    for (const [x, y] of [[8, 8], [9, 8], [14, 10], [15, 10], [11, 7]]) a.px(x, y, rgb('#e8ffff'));                                // 水面的反光
    return a.outline(0.3).canvas();
  })();
  // 登雲台 40x26：一座刻著雲紋的圓形石台，邊上繞著幾朵小雲
  G.spr.cloudpad = (() => {
    const a = new Art(40, 26), ST = ramp('#b8b4c8', 5, 0.3);
    fill(a, ST, (x, y) => ((x + 0.5 - 20) / 18) ** 2 + ((y + 0.5 - 16) / 8) ** 2 <= 1 && y >= 12, 2, 8, 38, 24, { gy: 0.5, lift: -0.15 }); // 側面
    a.ball(20, 12, 18, 7.5, ST, { lift: 0.18 });                                                                                        // 頂面
    for (let t = 0; t < 30; t++) { const r = t * 0.42; a.px(Math.round(20 + Math.cos(t * 0.5) * r), Math.round(12 + Math.sin(t * 0.5) * r * 0.42), C.gold[t > 20 ? 2 : 3]); } // 金色的雲紋漩渦
    for (let x = 4; x <= 36; x += 4) a.px(x, 16 + Math.round(Math.sin(x) * 0.6), ST[1]);
    for (const [x, y, r] of [[4, 19, 3.6], [9, 22, 3.2], [33, 21, 3.8], [37, 17, 2.6]]) a.ball(x, y, r, r * 0.7, CLOUDW, { lift: 0.2 });
    return a.outline(0.3).canvas();
  })();
  // 天兵 22x28（朝右；[0][1] 走路、[2] 收槍準備刺；左邊用 flip）：金盔紅纓、銀藍色的鎧甲，前面舉著一面金色的圓盾（長槍另外畫）
  const tsold = (f, wind) => {
    const a = new Art(22, 28), lean = wind ? -1 : 0;
    for (const s of [-1, 1]) { const lift = (s > 0) === !!f ? 1 : 0; a.slab(9 + s * 3 + lean, 20 - lift, 3, 7, ARMOR, { gx: 0.3 }); a.rect(8 + s * 3 + lean, 26 - lift, 5, 2, C.wood[1]); } // 腿、靴子
    a.slab(6 + lean, 11, 9, 10, ARMOR, { gx: 0.35, noise: 0.05, seed: 103 }); a.rect(6 + lean, 17, 9, 1, C.gold[2]); a.rect(6 + lean, 18, 9, 1, C.red[1]); // 鎧甲、腰帶
    a.slab(5 + lean, 11, 3, 6, C.red, { gy: 0.3 });                                                                                          // 後面的披風
    a.ball(10.5 + lean, 7, 4, 4, ramp('#f0c8a0', 4, 0.26), { lift: 0.1 }); a.px(12 + lean, 7, D); a.px(13 + lean, 8, ramp('#f0c8a0', 4, 0.26)[0]); // 臉
    a.slab(6 + lean, 2, 9, 4, C.gold, { gy: 0.4 }); a.rect(6 + lean, 5, 9, 1, C.gold[1]); a.px(13 + lean, 6, C.gold[2]);                       // 金盔
    a.ball(8 + lean, 1.5, 2.5, 1.6, C.red, { lift: 0.15 }); a.px(5 + lean, 2, C.red[2]); a.px(4 + lean, 3, C.red[1]);                         // 紅纓
    const sx = wind ? 15 : 16; a.ball(sx, 15, 4.2, 6.5, C.gold, { lift: 0.12 }); a.ball(sx + 0.5, 15, 2, 2.6, C.red, { lift: 0.2 }); a.px(sx + 1, 13, rgb('#fff4c0')); // 圓盾
    for (let y = 9; y <= 21; y++) if (a.has(sx - 4, y) && !a.has(sx - 5, y)) a.px(sx - 4, y, C.gold[0]);
    return a.outline(0.3).canvas();
  };
  G.spr.tsoldier = [tsold(0, false), tsold(1, false), tsold(0, true)]; G.spr.tsoldierL = G.spr.tsoldier.map(flip);
  // 雲獸 24x20（兩格：鼓起來／縮一下）：一團會咬人的烏雲，皺著眉、露出兩顆尖牙，後面拖著一條雲尾巴
  G.spr.cloudbeast = [0, 1].map(f => {
    const a = new Art(24, 20), CB = ramp('#c8c8e4', 5, 0.34), s = f ? 0.4 : 0;
    a.ball(4, 14 - f, 3, 2.4, CB, { lift: 0.1 }); a.ball(2, 11 - f, 2, 1.6, CB, { lift: 0.15 });                                         // 尾巴
    for (const [x, y, r] of [[9, 11, 5.5], [15, 9, 6.2], [19, 12, 4.4], [12, 14, 5], [17, 14.5, 4.2]]) a.ball(x, y, r + s, (r + s) * 0.86, CB, { lift: 0.14 });
    for (let x = 6; x <= 21; x++) for (let y = 15; y < 20; y++) if (a.has(x, y) && !a.has(x, y + 1)) a.px(x, y, CB[0]);                // 肚子底下暗一點
    const E = rgb('#2a1840'); a.rect(13, 9, 2, 2, E); a.rect(18, 9, 2, 2, E); a.px(13, 9, rgb('#ff5a6a')); a.px(18, 9, rgb('#ff5a6a'));  // 眼睛
    a.line(12, 7, 14, 8, E); a.line(20, 7, 18, 8, E);                                                                                   // 皺眉
    a.rect(14, 13, 5, 1, E); a.px(15, 14, rgb('#ffffff')); a.px(17, 14, rgb('#ffffff'));                                                 // 嘴巴、尖牙
    return a.outline(0.3).canvas();
  });
  // 最後的魔王：幻天魔君 56x74：飄在半空的高大法師。深紫色的長袍、金邊寬袖，臉上戴著一張白色面具（額頭一隻豎著的紅眼），頭頂兩支彎彎的金角，背後一圈金色的光環
  //   idle（兩格：袍角飄動）、cast（舉起雙手施法）、stun（被破了法：跪坐在地上、面具裂開）
  const demon = (pose, f) => {
    const a = new Art(56, 74), cx = 28, low = pose === 'stun' ? 12 : 0, up = pose === 'cast';
    if (pose !== 'stun') for (let t = 0; t < 80; t++) { const ang = t / 80 * Math.PI * 2, x = Math.round(cx + Math.cos(ang) * 15), y = Math.round(16 + Math.sin(ang) * 15); a.px(x, y, C.gold[ang > Math.PI ? 3 : 1]); } // 背後的光環
    // 長袍：越往下越寬，下襬一片片飄動（stun：攤在地上）
    for (let y = 22 + low; y < 72; y++) {
      const k = (y - 22 - low) / (50 - low), half = pose === 'stun' ? 9 + k * 17 : 8 + k * 13 + (k > 0.7 ? (k - 0.7) * 10 : 0);
      for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
        const hem = 66 + Math.round(Math.sin(x * 0.55 + f * 1.6) * 2.5 + (pose === 'stun' ? 3 : 0));
        if (y > hem) continue;
        let v = 0.62 - k * 0.25 - Math.abs(x - cx) / (half + 1) * 0.22 + (hash2(x, y, 7) - 0.5) * 0.05;
        if (Math.abs(x - cx) < 1.5) v = 0.15;                                                     // 袍子正中的縫
        a.px(x, y, pick(ROBE, v, x, y));
      }
    }
    for (let y = 24 + low; y < 66; y++) for (const s of [-1, 1]) { const x = cx + s * (2 + Math.round((y - 24 - low) * 0.18)); if (a.has(x, y)) a.px(x, y, C.gold[y % 6 === 0 ? 3 : 2]); } // 前襟兩道金邊
    for (let x = 0; x < 56; x++) for (let y = 40; y < 74; y++) if (a.has(x, y) && !a.has(x, y + 1)) { a.px(x, y, C.gold[1]); if (a.has(x, y - 1)) a.px(x, y - 1, C.gold[2]); } // 下襬的金邊
    a.slab(cx - 9, 22 + low, 18, 4, C.gold, { gy: 0.5 }); for (let x = cx - 8; x <= cx + 8; x += 3) a.px(x, 23 + low, C.red[2]); // 高領、領口的紅寶石
    // 寬袖和手
    for (const s of [-1, 1]) {
      if (up) { // 舉起雙手：袖子往上翻，手心朝天發光
        a.ball(cx + s * 15, 24, 4.5, 8, ROBE, { lift: 0.08 }); a.ball(cx + s * 16, 15, 3, 3, HAND, { lift: 0.15 }); a.px(cx + s * 16, 13, rgb('#ffe8ff'));
        for (let y = 18; y < 32; y++) if (a.has(cx + s * 19, y)) a.px(cx + s * 19, y, C.gold[2]);
      } else if (pose === 'stun') { a.ball(cx + s * 13, 44, 5, 6, ROBE, { lift: 0.05 }); a.ball(cx + s * 13, 50, 2.6, 2.2, HAND, { lift: 0.1 }); }
      else { a.ball(cx + s * 14, 36, 6, 10, ROBE, { lift: 0.06 }); for (let y = 28; y < 46; y++) if (a.has(cx + s * 19, y)) a.px(cx + s * 19, y, C.gold[2]); a.ball(cx + s * 13, 46, 2.4, 2.2, HAND, { lift: 0.1 }); }
    }
    // 頭：兜帽、白面具、額頭的紅眼、兩支金角
    const hy = 13 + low;
    a.ball(cx, hy, 8, 9, ROBE, { lift: -0.1 });
    a.ball(cx, hy + 1, 5.6, 7, MASKC, { lift: 0.15 });
    for (const s of [-1, 1]) { a.rect(cx + s * 3 - 1, hy + 1, 3, 1, rgb('#1a0c24')); a.line(cx + s * 2, hy + 4, cx + s * 5, hy + 6, C.red[2]); } // 細長的眼縫、紅色的面紋
    a.rect(cx - 1, hy - 4, 2, 3, pose === 'stun' ? rgb('#5a3a4a') : rgb('#ff3a3a')); a.px(cx, hy - 3, pose === 'stun' ? rgb('#7a5a6a') : rgb('#ffd0c0')); // 第三隻眼
    a.rect(cx - 2, hy + 7, 4, 1, rgb('#7a6a8a'));
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const x = cx + s * (5 + Math.round(i * 0.55)), y = hy - 5 - i + Math.round(i * i * 0.07); a.px(x, y, C.gold[i < 5 ? 2 : 3]); if (i < 6) a.px(x - s, y, C.gold[1]); } // 金角
    if (pose === 'stun') { a.line(cx + 1, hy - 4, cx + 3, hy + 3, rgb('#3a2a3a')); a.line(cx + 3, hy + 3, cx + 1, hy + 7, rgb('#3a2a3a')); } // 面具裂開
    return a.outline(0.3).canvas();
  };
  G.spr.demon = { idle: [0, 1].map(f => demon('idle', f)), cast: demon('cast', 0), stun: demon('stun', 0) };
  // 彈弓小遊戲的燈籠靶 18x21
  G.spr.lantern = (() => {
    const a = new Art(18, 21);
    a.rect(8, 0, 2, 2, C.wood[1]); a.rect(5, 2, 8, 2, C.gold[2]); a.px(5, 2, C.gold[3]);
    a.ball(9, 9.5, 7.5, 6.5, C.red, { lift: 0.14 });
    for (const x of [5, 9, 13]) for (let y = 4; y <= 15; y++) if (a.has(x, y)) a.px(x, y, C.red[1]);
    a.rect(6, 7, 3, 3, rgb('#ffd060')); a.px(6, 7, rgb('#fff0b0'));
    a.rect(5, 16, 8, 2, C.gold[2]); a.rect(8, 18, 2, 3, C.gold[3]); a.px(8, 20, C.red[2]); a.px(9, 20, C.red[2]);
    return a.outline(0.3).canvas();
  })();
  G.spr.lanternHit = (() => {
    const a = new Art(18, 21);
    for (let y = 0; y < 21; y++) for (let x = 0; x < 18; x++) {
      const dx = x + 0.5 - 9, dy = y + 0.5 - 10, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), ray = Math.abs(Math.sin(ang * 4)) > 0.85;
      if (d < 4) a.px(x, y, rgb('#ffffff')); else if (d < 6.5) a.px(x, y, rgb('#fff2b0')); else if (d < 9 && ray) a.px(x, y, rgb('#ffd060'), 200);
    }
    return a.canvas();
  })();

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
