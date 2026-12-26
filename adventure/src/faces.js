'use strict';
// 對話框的大頭像：每個會說話的人另外畫一張（造型照鎮上的小人和主角，密度跟世界畫面一樣，不是把小人放大）。
// 微微側身看著右邊的字；頭頂、斗笠、龍角會超出框外。會眨眼，字一個一個打出來時嘴巴會動。
// 畫法：每個部位是一條向量路徑，塗進「明暗」格子裡，用左上方的光算亮暗，最後照色階換成顏色。
(function () {
  const W = 170, H = 196, FRAME = [16, 56, 138]; // 整張圖的大小；框的左上角和邊長（一個遊戲單位 = 3 點）
  const { ramp } = G.paint, rgb = G.rgb, BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);
  const INK = [30, 16, 30], N = W * H;
  const many = on => typeof on === 'string' || typeof on[0][0] === 'number' ? [on] : on; // 一條色階，或好幾條
  let tmp = null;
  // 把路徑變成格子：字串＝塗滿；{ s, w }＝描線；{ e: [cx, cy, rx, ry, 角度] }＝橢圓；陣列＝全部疊在一起
  function mask(d) {
    if (!tmp) { const c = G.mk(W, H); tmp = c.getContext('2d', { willReadFrequently: true }); tmp.lineCap = tmp.lineJoin = 'round'; tmp.fillStyle = tmp.strokeStyle = '#fff'; }
    tmp.clearRect(0, 0, W, H);
    const one = q => {
      if (Array.isArray(q)) return q.forEach(one);
      if (typeof q === 'string') return tmp.fill(new Path2D(q));
      if (q.e) { const [x, y, rx, ry, a] = q.e; tmp.beginPath(); tmp.ellipse(x, y, rx, ry || rx, a || 0, 0, 7); return tmp.fill(); }
      tmp.lineWidth = q.w || 1; tmp.stroke(new Path2D(q.s));
    };
    one(d); const s = tmp.getImageData(0, 0, W, H).data, m = new Uint8Array(N); let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let i = 0; i < N; i++) if (s[i * 4 + 3] > 120) { m[i] = 1; const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { m, x0, y0, x1, y1 };
  }
  const BA = new Float32Array(N), BB = new Float32Array(N);
  function blur(M, r) { // 兩次方框模糊，當成「鼓起來」的高度（只算有東西的範圍；用完就會被下一次蓋掉）
    const { m } = M, n = r * 2 + 1, x0 = Math.max(0, M.x0 - r * 2), x1 = Math.min(W - 1, M.x1 + r * 2), y0 = Math.max(0, M.y0 - r * 2), y1 = Math.min(H - 1, M.y1 + r * 2); BA.set(m);
    for (let q = 0; q < 2; q++) {
      for (let y = y0; y <= y1; y++) { const o = y * W; let s = 0; for (let x = x0 - r; x <= x1; x++) { if (x + r <= x1) s += BA[o + x + r]; if (x - r - 1 >= x0) s -= BA[o + x - r - 1]; if (x >= x0) BB[o + x] = s / n; } }
      for (let x = x0; x <= x1; x++) { let s = 0; for (let y = y0 - r; y <= y1; y++) { if (y + r <= y1) s += BB[(y + r) * W + x]; else if (y1 === H - 1) s += BB[y1 * W + x]; if (y - r - 1 >= y0) s -= BB[(y - r - 1) * W + x]; if (y >= y0) BA[y * W + x] = s / n; } }
    }
    return BA;
  }
  class Easel {
    constructor() { this.lv = new Float32Array(N); this.rm = new Int16Array(N).fill(-1); this.ta = new Float32Array(N); this.tc = new Array(N); this.R = []; this.ids = new Map(); }
    id(R) { let k = this.ids.get(R); if (k == null) { k = this.R.length; const c = typeof R === 'string' ? [rgb(R)] : R; this.R.push({ c, line: c.line || c[0].map((v, i) => Math.round(v * 0.5 + INK[i] * 0.5)) }); this.ids.set(R, k); } return k; }
    // 塗一個部位：k 中間的亮度、g 邊緣立體感、f 整塊由左上到右下的明暗、r 圓的程度、line 要不要描邊、lv 自己算亮度、on 只塗在哪些色階上
    fill(R, d, o) {
      o = o || {}; const id = this.id(R), Q = mask(d), { m, x0, y0, x1, y1 } = Q, k = o.k == null ? 0.58 : o.k, g = o.g == null ? 1 : o.g, f = o.f == null ? 0.16 : o.f, r = o.r || 6, B = g ? blur(Q, r) : null, on = o.on && many(o.on).map(q => this.id(q));
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2 + 1, ry = (y1 - y0) / 2 + 1, src = on && this.rm.slice();
      for (let y = Math.max(0, y0); y <= y1; y++) for (let x = Math.max(0, x0); x <= x1; x++) {
        const i = y * W + x; if (!m[i] || (on && !on.includes(src[i]))) continue; let v;
        if (o.lv) v = o.lv(x, y);
        else {
          v = k - f * ((x - cx) / rx * 0.55 + (y - cy) / ry * 0.75);
          if (B) { const gx = (x < W - 1 ? B[i + 1] : B[i]) - (x > 0 ? B[i - 1] : 0), gy = (y < H - 1 ? B[i + W] : B[i]) - (y > 0 ? B[i - W] : 0); v += (gx * 0.55 + gy * 0.75) * r * 0.55 * g; }
          if (o.tex) v += o.tex(x, y);
        }
        const edge = o.line !== false && ((x > 0 && !m[i - 1]) || (x < W - 1 && !m[i + 1]) || (y > 0 && !m[i - W]) || (y < H - 1 && !m[i + W]));
        this.rm[i] = id; this.lv[i] = edge ? -9 : v; this.ta[i] = 0;
      }
      return this;
    }
    flat(col, d, o) { return this.fill(col, d, Object.assign({ line: false, g: 0, f: 0 }, o)); }
    // 調亮調暗：d 裡面的地方加上 a（只動 on 指定的色階；描邊不動）
    mod(d, a, on) { const { m } = mask(d), q = on && many(on).map(z => this.id(z)); for (let i = 0; i < N; i++) if (m[i] && this.rm[i] >= 0 && this.lv[i] > -5 && (!q || q.includes(this.rm[i]))) this.lv[i] += a; return this; }
    // 影子：d 往右下移一點，落在 on 上面
    cast(d, dx, dy, a, on) { const { m } = mask(d), q = many(on).map(z => this.id(z)); for (let y = dy; y < H; y++) for (let x = Math.max(0, dx); x < W + Math.min(0, dx); x++) { const i = y * W + x; if (m[i - dy * W - dx] && this.lv[i] > -5 && q.includes(this.rm[i])) this.lv[i] -= a; } return this; }
    // 腮紅之類：柔柔地染上一層顏色
    tint(d, col, a, on, r) { const Q = mask(d), c = rgb(col), q = on && many(on).map(z => this.id(z)), B = blur(Q, r || 3), a0 = Math.max(0, Q.y0 - 12) * W, a1 = Math.min(H, Q.y1 + 13) * W; for (let i = a0; i < a1; i++) if (B[i] > 0.02 && this.rm[i] >= 0 && (!q || q.includes(this.rm[i]))) { this.ta[i] = B[i] * a; this.tc[i] = c; } return this; }
    done() {
      const c = G.mk(W, H), x2 = c.getContext('2d'), im = x2.createImageData(W, H), d = im.data, { rm, lv } = this, op = (x, y) => x >= 0 && y >= 0 && x < W && y < H && rm[y * W + x] >= 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, p = i * 4; let v;
        if (rm[i] < 0) { if (!(op(x - 1, y) || op(x + 1, y) || op(x, y - 1) || op(x, y + 1))) continue; v = INK; }
        else {
          const R = this.R[rm[i]], n = R.c.length; v = lv[i] < -5 ? R.line : R.c[Math.max(0, Math.min(n - 1, Math.round(lv[i] * (n - 1) + BAY[(y & 3) * 4 + (x & 3)] * 0.5)))];
          if (this.ta[i] && lv[i] > -5) { const a = Math.round(this.ta[i] * 6 + BAY[(y & 3) * 4 + (x & 3)] * 0.6) / 6, t = this.tc[i]; v = v.map((q, k) => q + (t[k] - q) * a); }
          if (lv[i] > -5 && !op(x + 2, y) && op(x - 4, y) && y < 150) v = [v[0] * 0.8 + 26, v[1] * 0.82 + 34, v[2] * 0.84 + 54]; // 背光那一側的冷色反光
        }
        d[p] = v[0]; d[p + 1] = v[1]; d[p + 2] = v[2]; d[p + 3] = 255;
      }
      x2.putImageData(im, 0, 0); return c;
    }
  }

  // ───────────── 色階（暗部偏冷、亮部偏暖）─────────────
  const C = {
    skin: ramp(['#8a4a4c', '#c47c62', '#eeb088', '#fbd3a8', '#fff0d2'], 9), fair: ramp(['#94505a', '#d08a78', '#f6c2a0', '#fddfc0', '#fff6e6'], 9), tan: ramp(['#74383a', '#a8624a', '#d89468', '#edb988', '#fbdcb0'], 9),
    white: ramp(['#5c6490', '#98a2c4', '#d2d8e8', '#f4f5fa', '#ffffff'], 9), eye: ramp(['#8f93b8', '#d4d6ea', '#ffffff'], 6),
    gold: ramp(['#6a3416', '#b06a1c', '#e8b030', '#ffe070', '#fffbd0'], 9), red: ramp(['#4a0e26', '#8e1a2a', '#c8342c', '#ec6440', '#ffa878'], 9),
    wood: ramp(['#30180f', '#5e3620', '#8e5a30', '#bc8a50', '#e4bf84'], 8), brown: ramp(['#22100e', '#4a281a', '#7a4826', '#a87040', '#e0ae70'], 9),
    dark: ramp(['#100a16', '#251a28', '#443444', '#76626e', '#b8a4a8'], 9), blue: ramp(['#141a48', '#263a86', '#3e60c0', '#6c98ea', '#bce4ff'], 9)
  };
  const lash = '#22121e', mouthC = ramp(['#4a1220', '#8c2432', '#c8505a'], 4);

  // ───────────── 共用的小零件 ─────────────
  // 一撮頭髮：從 (x0,y0) 經過 (cx,cy) 彎到尖端 (x1,y1)，根部寬 w
  function lock(x0, y0, cx, cy, x1, y1, w) {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * w / 2, ny = (x1 - x0) / l * w / 2, r = v => v.toFixed(1);
    return `M${r(x0 + nx)},${r(y0 + ny)} Q${r(cx + nx * 0.9)},${r(cy + ny * 0.9)} ${r(x1)},${r(y1)} Q${r(cx - nx * 0.9)},${r(cy - ny * 0.9)} ${r(x0 - nx)},${r(y0 - ny)} Z`;
  }
  const el = (x, y, rx, ry, a) => ({ e: [x, y, rx, ry, a] }), st = (s, w) => ({ s, w: w || 1 });
  // 眼睛：side -1 是近的那隻（畫面左邊），1 是遠的；o.iris 色階、o.up 眼尾往上挑多少、o.lid 上眼皮壓低多少
  function eye(E, cx, cy, w, h, side, S, o) {
    const L = cx - w / 2, R = cx + w / 2, out = side < 0 ? L : R, inn = side < 0 ? R : L, s = side, up = o.up || 0, top = cy - h / 2 + (o.lid || 0), bot = cy + h / 2;
    if (S.blink) { E.flat(lash, st(`M${inn},${cy + h * 0.2} Q${cx},${bot + 1} ${out + s * 1.5},${cy + h * 0.12 - up * 0.4}`, 2.4)); E.flat(lash, st(`M${out},${cy + h * 0.2} L${out + s * 3},${cy + h * 0.02 - up * 0.5}`, 1.6)); return; }
    const shape = `M${inn},${cy + 1} C${inn - s * -1},${top + 1} ${cx - s * 2},${top - 1} ${cx + s * w * 0.18},${top} C${out - s * 1},${top + 1.5} ${out},${cy - 2 - up} ${out},${cy - up * 0.5} C${out - s * 1},${bot - 2} ${cx + s * 3},${bot} ${cx},${bot} C${cx - s * 4},${bot} ${inn},${bot - 3} ${inn},${cy + 1} Z`;
    E.fill(C.eye, shape, { line: false, lv: (x, y) => y < top + h * 0.26 ? 0.1 : y < top + h * 0.38 ? 0.6 : 1 });
    const ix = cx + 1 + (o.look == null ? 0.5 : o.look), ir = o.ir || w * 0.33, ih = h * 0.47;
    E.fill(o.iris, el(ix, cy + 0.5, ir, ih), { on: C.eye, line: false, lv: (x, y) => { const q = Math.hypot((x + 0.5 - ix) / ir, (y - cy) / ih); return q > 0.84 ? 0.05 : 0.12 + (y - cy + ih) / (ih * 2) * 0.86; } });
    E.fill(lash, el(ix, cy - 0.5, ir * 0.42, ih * 0.44), { on: o.iris, line: false, g: 0 });
    E.fill(o.iris, el(ix, cy + ih * 0.62, ir * 0.55, ih * 0.2), { on: o.iris, line: false, lv: () => 1 });
    E.flat('#ffffff', el(ix - ir * 0.42, cy - ih * 0.42, Math.max(1.6, ir * 0.34), Math.max(1.8, ih * 0.26))); E.flat('#ffffff', el(ix + ir * 0.5, cy + ih * 0.42, 1.1, 1.1));
    E.flat(lash, `M${inn - s * 0.5},${cy + 1} C${inn},${top - 0.5} ${cx - s * 2},${top - 3} ${cx + s * w * 0.2},${top - 2.4} C${out},${top - 1} ${out + s * 2},${cy - 4 - up} ${out + s * (o.wing || 3)},${cy - 3.5 - up * 1.3} C${out + s * 1},${cy - 1 - up} ${out - s * 0.5},${cy - 2} ${out - s * 1},${top + h * 0.34} C${cx + s * 4},${top + 1} ${cx},${top + 0.6} ${inn - s * -1.5},${cy - 1} Z`);
    E.flat(lash, st(`M${out - s * 0.5},${cy} L${out - s * 1.5},${cy + h * 0.22}`, 1.2)); E.flat(o.low || '#8a4a48', st(`M${out - s * 2.5},${bot - 1.5} Q${cx},${bot + 1} ${inn + s * 4},${bot - 0.8}`, 1));
    if (o.crease !== false) E.flat(o.low || '#b8705c', st(`M${inn + s * 3},${top - 4} Q${cx + s * 2},${top - 6.5} ${out + s * 0.5},${top - 1.5 - up}`, 1));
  }
  // 笑瞇瞇的眼睛：∩ 形，眼尾帶笑紋；眨眼時更平
  function happy(E, cx, cy, w, side, S, o) {
    const s = side, a = S.blink ? 3 : (o && o.arc) || 8, out = cx + s * w / 2, inn = cx - s * w / 2;
    E.flat(lash, `M${inn},${cy + 2} Q${cx},${cy - a} ${out + s * 2},${cy + 2.5} Q${cx + s},${cy - a + 5.4} ${inn},${cy + 2} Z`); E.flat(lash, st(`M${out},${cy + 1} L${out + s * 3.4},${cy + 2.6}`, 1.3));
    E.flat('#b06a58', st(`M${out + s * 3},${cy - 2} L${out + s * 6.5},${cy - 4}`)); E.flat('#b06a58', st(`M${out + s * 4},${cy + 5} L${out + s * 7.5},${cy + 6}`)); E.flat('#b8705c', st(`M${inn + s * 3},${cy + 6} Q${cx},${cy + 8} ${out - s},${cy + 6.5}`));
  }
  function nose(E, sk, x, y, big) {
    if (big) { E.fill(sk, el(x, y, 6.2, 5), { line: false, k: 0.68, g: 1.2, r: 3 }); E.flat('#a85a4a', st(`M${x - 6},${y + 1} Q${x - 5},${y + 5} ${x - 2},${y + 4.2} M${x + 1},${y + 5} Q${x + 5.5},${y + 5} ${x + 6},${y + 1}`, 1)); E.mod(el(x - 1.5, y - 2, 2, 1.5), 0.3, sk); }
    else { E.mod(`M${x + 1},${y - 8} L${x + 4},${y + 1} L${x - 1},${y + 2} Z`, -0.16, sk); E.mod(el(x + 0.5, y - 2, 1.2, 2), 0.24, sk); E.flat('#b0644e', st(`M${x - 1},${y + 2} Q${x + 1.5},${y + 3} ${x + 3},${y + 1}`, 1)); }
  }
  // 嘴巴：平常一條微笑；說話時張開
  function mouth(E, x, y, w, S, o) {
    o = o || {}; const c = o.c || '#7a2430', q = o.q == null ? 3.5 : o.q;
    if (S.talk) { E.fill(mouthC, `M${x - w / 2},${y - 1} Q${x},${y + 0.5} ${x + w / 2},${y - 1.5} Q${x + w * 0.4},${y + w * 0.62} ${x},${y + w * 0.62} Q${x - w * 0.42},${y + w * 0.62} ${x - w / 2},${y - 1} Z`, { g: 0, k: 0.3, f: 0 }); E.fill(mouthC, el(x + 0.5, y + w * 0.52, w * 0.26, w * 0.18), { on: mouthC, line: false, lv: () => 1 }); E.flat('#fffaf0', `M${x - w * 0.34},${y - 0.2} Q${x},${y + 1} ${x + w * 0.34},${y - 0.6} L${x + w * 0.28},${y + 2.2} Q${x},${y + 3} ${x - w * 0.28},${y + 2.4} Z`); }
    else { E.flat(c, st(`M${x - w / 2},${y - 1} Q${x},${y + q} ${x + w / 2},${y - 1.6}`, 1.5)); if (!o.plain) { E.flat(c, st(`M${x - w / 2 - 0.5},${y - 2} L${x - w / 2 + 0.5},${y}`)); } }
  }
  // 臉：微微朝右；jaw 下巴多寬、chin 下巴尖端的高度
  const faceD = (jaw, chin) => `M48,96 C46,112 ${50 - jaw},126 ${60 - jaw},138 C${68 - jaw},${chin - 5} 80,${chin} 88,${chin} C98,${chin} ${110 + jaw * 0.6},${chin - 7} ${115 + jaw * 0.6},134 C120,124 122,110 120,94 C116,62 54,60 48,96 Z`;
  function head(E, sk, o) {
    const jaw = o.jaw || 0, chin = o.chin || 152, d = faceD(jaw, chin);
    E.fill(sk, `M73,136 L73,170 L101,170 L101,136 Z`, { k: 0.42 }); E.mod(`M70,134 L104,134 L102,${chin + 8} Q88,${chin + 15} 72,${chin + 5} Z`, -0.24, sk);
    if (o.ear !== false) { E.fill(sk, el(45, 117, 7.5, 11, -0.15), { k: 0.6 }); E.mod(el(46, 118, 3.8, 6.5, -0.15), -0.22, sk); }
    E.fill(sk, d, { k: 0.66, f: 0.1, r: 8 });
    E.mod(`M121,96 C122,118 116,140 ${88},${chin + 1} C104,${chin - 10} 112,128 113,96 Z`, -0.13, sk); // 背光的臉頰
  }
  const blush = (E, sk, a) => { E.tint([el(62, 129, 8, 4), el(110, 129, 6, 4)], '#f0605c', a || 0.75, sk, 3); E.mod([st('M58,128 l-1.5,3', 1), st('M62,128 l-1.5,3', 1)], -0.06, sk); };
  const strands = (E, R, a) => { for (const [d, v, w] of a) E.mod(st(d, w || 1.2), v, R); };

  // ───────────── 每個人 ─────────────
  const F = {};
  // 悟空（猴王版）：棕毛、桃心臉、大圓耳，金箍前面兩個雲頭，圓圓的琥珀色大眼睛、粗短的眉毛，鼓鼓的小嘴巴、得意地笑，紅短衫金邊
  F.hero0 = (E, S) => {
    const fur = C.fur || (C.fur = ramp(['#3a1810', '#70361a', '#a65d25', '#cf8a3a', '#f2c070'], 9)), sk = C.mface || (C.mface = ramp(['#a4533a', '#d58a62', '#f6bd90', '#ffdab4', '#fff2da'], 9)), iris = C.amber || (C.amber = ramp(['#5a2008', '#b0560c', '#e89a18', '#ffd850', '#fff6b0'], 8));
    E.fill(fur, st('M116,196 C148,196 167,176 161,152 C157,136 138,136 135,150 C133,161 145,166 149,157', 9), { k: 0.56, r: 5 }); // 尾巴
    // 衣服
    E.fill(C.red, 'M22,196 C24,172 46,160 70,156 L88,182 L106,156 C130,160 148,172 150,196 Z', { k: 0.52, r: 8 }); E.fill(fur, 'M66,154 L88,184 L108,154 L104,142 L70,142 Z', { k: 0.36, line: false });
    E.fill(C.gold, 'M61,157 L69,154 L89,182 L106,154 L114,157 L92,189 L92,196 L85,196 L85,189 Z', { k: 0.62, r: 3 });
    for (const [x, y] of [[47, 177], [62, 187], [122, 177], [112, 188]]) E.fill(C.gold, el(x, y, 3.4, 3.4), { k: 0.6, r: 2 });
    E.mod([st('M36,196 Q38,182 48,168', 1.6), st('M137,196 Q135,184 129,170', 1.6)], -0.2, C.red);
    // 耳朵：又大又圓
    for (const [x, y, rx, ry, a] of [[31, 112, 20, 22, -0.12], [143, 110, 16, 20, 0.12]]) { const s = x < 80 ? 1 : -1; E.fill(fur, el(x, y, rx, ry, a), { k: 0.56, r: 7 }); E.fill(sk, el(x + s * 1.5, y + 1.5, rx * 0.64, ry * 0.66, a), { k: 0.5, g: 0.6 }); E.mod(el(x + s * 4, y + 4, rx * 0.34, ry * 0.4, a), -0.2, sk); }
    // 頭：圓圓的，兩頰的毛蓬蓬的，頭頂幾撮往同一邊彎
    E.fill(fur, ['M37,112 C30,70 54,42 88,42 C124,42 144,70 137,112 C135,138 116,156 88,156 C58,156 40,138 37,112 Z', lock(58, 62, 52, 44, 34, 40, 30), lock(82, 54, 80, 28, 60, 14, 40), lock(104, 54, 108, 36, 124, 26, 32), lock(124, 70, 134, 62, 147, 60, 22), lock(44, 128, 36, 140, 25, 143, 20), lock(54, 142, 47, 153, 36, 156, 20), lock(131, 126, 140, 138, 150, 140, 18), lock(120, 142, 128, 152, 138, 154, 18)], { k: 0.46, r: 9 });
    // 桃心臉，嘴巴那一塊鼓起來
    const heart = 'M91,90 C84,78 62,76 53,89 C45,101 46,118 53,129 C60,144 74,152 91,152 C108,152 121,144 126,129 C132,117 132,101 126,89 C118,77 98,78 91,90 Z', muz = el(93, 134.5, 24, 15);
    E.cast(heart, 0, 3, 0.12, fur); E.fill(sk, heart, { k: 0.6, f: 0.1, r: 8 }); E.mod(el(93, 136, 27, 17), -0.08, sk); E.fill(sk, muz, { k: 0.78, f: 0.1, r: 8, line: false, g: 0.7 }); E.mod('M127,98 C130,120 120,146 94,152 C112,144 119,128 120,98 Z', -0.12, sk);
    { const w = 'M76,84 Q86,90 92,104 Q97,90 107,84 Z'; E.cast(w, 1, 3, 0.12, sk); E.fill(fur, w, { k: 0.42, r: 4 }); } // 額頭中間的毛尖
    // 眼睛：圓圓的大眼睛，上眼皮一條粗線，沒有睫毛
    for (const [cx, w, s] of [[70, 11.5, -1], [111, 10, 1]]) {
      const cy = 107, h = 13.5, ix = cx + 1.5, ir = w * 0.72, ih = h * 0.8, top = `M${cx - w - 1},${cy - (s < 0 ? 7 : 3)} C${cx - w * 0.6},${cy - h - (s < 0 ? 2 : -1)} ${cx + w * 0.6},${cy - h - (s < 0 ? -1 : 2)} ${cx + w + 1},${cy - (s < 0 ? 3 : 7)}`;
      if (S.blink) { E.flat(lash, st(`M${cx - w},${cy + 2} Q${cx},${cy + 9} ${cx + w},${cy + 2}`, 2.6)); continue; }
      E.fill(C.eye, el(cx, cy, w, h), { line: false, lv: (x, y) => y < cy - h * 0.5 ? 0.45 : 1 }); E.flat('#8a4a34', st(`M${cx - w * 0.75},${cy + h * 0.72} Q${cx},${cy + h * 1.2} ${cx + w * 0.75},${cy + h * 0.72}`, 1.3));
      E.fill(iris, el(ix, cy + 0.5, ir, ih), { on: C.eye, line: false, lv: (x, y) => { const q = Math.hypot((x + 0.5 - ix) / ir, (y - cy) / ih); return q > 0.86 ? 0.02 : 0.1 + (y - cy + ih) / (ih * 2) * 0.8; } });
      E.fill(lash, el(ix, cy - 0.5, ir * 0.52, ih * 0.54), { on: iris, line: false, g: 0 }); E.flat('#ffffff', el(ix - ir * 0.36, cy - ih * 0.42, 2.9, 3.3)); E.flat('#ffffff', el(ix + ir * 0.42, cy + ih * 0.46, 1.5, 1.5));
      E.flat(lash, st(top, 3));
    }
    // 眉毛：粗粗短短，往中間壓一點
    E.fill(fur, 'M53,88 Q63,82 82,92.5 L80.5,97.5 Q65,90 54,93 Z', { k: 0.14, r: 2 }); E.fill(fur, 'M101,92.5 Q117,82 127,88 L126,93 Q116,90 102.5,97.5 Z', { k: 0.12, r: 2 });
    // 鼻子、嘴巴
    E.flat('#94402e', [el(89.4, 125, 1.9, 1.4, 0.35), el(96.8, 125, 1.9, 1.4, -0.35)]); E.mod(el(92.5, 121, 4.5, 1.8), 0.2, sk); E.tint([el(58, 125, 7, 4.5), el(122, 125, 5.5, 4.5)], '#f0605c', 0.8, sk, 3);
    if (S.talk) { E.fill(mouthC, 'M80,133 Q93,137 106,132 Q105,147 93,147.5 Q81,147 80,133 Z', { g: 0, k: 0.3, f: 0 }); E.fill(mouthC, el(93.5, 145, 7, 4), { on: mouthC, line: false, lv: () => 1 }); E.flat('#fffaf0', 'M82.5,134.2 Q93,138 103.5,133.4 L102.6,136.4 Q93,140.4 83.4,137 Z'); }
    else { E.flat('#7a2a22', st('M78,133.5 Q91,144 106,134 L109,130.5', 2)); E.mod(st('M88,145 Q93,146.6 98,145', 1.6), -0.12, sk); }
    // 頭頂的毛
    E.fill(fur, 'M39,84 C44,56 63,44 88,44 C114,44 131,58 136,86 C126,76 106,74 91,80 C77,73 52,75 39,84 Z', { k: 0.54, line: false, r: 9 });
    for (const q of [lock(66, 66, 58, 48, 43, 43, 18), lock(114, 66, 113, 44, 121, 33, 18), lock(90, 64, 88, 36, 67, 20, 26)]) E.fill(fur, q, { k: 0.58, r: 5 });
    strands(E, fur, [['M54,70 Q60,56 73,50', 0.24, 5], ['M68,68 Q74,58 84,54', 0.2, 3], ['M48,76 Q53,64 62,56', -0.16], ['M80,70 Q82,60 86,52', -0.18], ['M100,70 Q102,60 100,52', -0.18], ['M116,72 Q118,62 112,54', -0.18], ['M84,46 Q82,34 74,26', 0.24, 2.4], ['M93,54 Q92,42 86,34', -0.18, 1.4], ['M112,46 Q113,40 118,35', 0.18, 1.6], ['M41,120 Q41,132 34,140', 0.18, 1.4], ['M47,132 Q49,144 43,152', -0.18, 1.4], ['M134,120 Q134,130 142,136', -0.16, 1.4]]);
    // 金箍：前面兩個往外捲的雲頭
    const band = 'M36,88 C52,75 73,73 91,79 C108,73 126,75 138,88 L137,96 C124,84 108,82 91,88 C73,81 54,83 37,96 Z', curl = [st('M90,84 C88,72 79,66 71,69 C64,72 66,81 73,80 C77,79 77,75 74,74', 5), st('M92,84 C94,72 103,66 110,69 C116,72 114,80 108,79 C105,78 105,75 107,74', 4.6)];
    E.cast(band, 1, 3, 0.18, fur); E.fill(C.gold, band, { k: 0.6, r: 3 }); E.mod(st('M46,84 Q63,77 82,80', 1.6), 0.35, C.gold); E.cast(curl, 1, 3, 0.2, fur); for (const c of curl) E.fill(C.gold, c, { k: 0.64, r: 3 }); E.fill(C.red, el(91, 84, 4, 4.4), { k: 0.62, r: 2 });
  };
  // 小龍女：藍髮雙丸子、小龍角、粉紅髮帶，藍眼睛，白衣藍領，背著劍
  F.hero1 = (E, S) => {
    const hair = C.blue, sk = C.fair, iris = C.sky || (C.sky = ramp(['#12286e', '#2458c0', '#3c92f0', '#8ad8ff', '#e6ffff'], 8)), pink = C.pink || (C.pink = ramp(['#7a2a58', '#c0527c', '#f08aa8', '#ffb8c8', '#ffe8ee'], 8)), horn = C.horn || (C.horn = ramp(['#8a5434', '#c8905c', '#f4cc94', '#ffecc8', '#fffbea'], 8));
    // 劍、髮帶、丸子
    E.fill(C.wood, 'M118,178 L140,142 L146,146 L126,182 Z', { k: 0.5, r: 2 }); for (const t of [0.2, 0.4, 0.6, 0.8]) E.mod(st(`M${120 + 20 * t},${176 - 33 * t} l6,4`), -0.3, C.wood);
    E.fill(C.gold, 'M110,166 L134,182 L131,187 L107,171 Z', { k: 0.6, r: 3 }); E.fill(C.gold, el(144, 141, 5.5, 5.5), { k: 0.64, r: 3 }); E.fill(C.red, 'M146,144 C156,150 150,158 154,166 L156,180 L148,180 L149,164 C146,158 150,152 143,147 Z', { k: 0.55, r: 3 }); E.mod([st('M151,168 L151,179'), st('M153.5,168 L153.5,179')], -0.25, C.red);
    for (const [q, k] of [['M34,60 C20,76 24,92 16,108 L24,106 L27,112 C34,94 30,80 42,66 Z', 0.62], ['M136,60 C150,74 144,92 154,106 L146,105 L142,111 C136,94 140,80 128,66 Z', 0.5]]) E.fill(pink, q, { k });
    for (const [x, y, r] of [[38, 46, 20], [130, 46, 18]]) { E.fill(hair, el(x, y, r, r * 0.95), { k: 0.5, r: 9, f: 0.24 }); strands(E, hair, [[`M${x - r * 0.7},${y + 4} Q${x - 4},${y - r * 0.9} ${x + r * 0.6},${y - 4}`, -0.2], [`M${x - r * 0.4},${y + 10} Q${x},${y - 6} ${x + r * 0.8},${y + 4}`, -0.2], [`M${x - r * 0.55},${y - 4} Q${x - 5},${y - r * 0.7} ${x + 3},${y - r * 0.68}`, 0.34, 3.4]]); }
    E.fill(hair, ['M38,112 C28,74 50,46 86,46 C122,46 140,76 130,114 C130,130 126,142 118,150 L54,150 C44,144 40,132 38,112 Z', lock(48, 134, 44, 152, 34, 164, 20), lock(60, 142, 58, 158, 52, 170, 20), lock(120, 134, 126, 150, 136, 160, 18), lock(110, 142, 114, 158, 120, 168, 18)], { k: 0.32, r: 9 });
    head(E, sk, { ear: false, chin: 151 });
    // 白衣藍領
    E.fill(C.white, 'M20,196 C24,174 46,164 72,160 L88,184 L102,160 C126,164 146,174 150,196 Z', { k: 0.66, r: 8 }); E.fill(sk, 'M73,158 L88,180 L101,158 Z', { k: 0.42, line: false }); E.mod('M72,156 L102,156 L98,167 Q88,171 76,165 Z', -0.2, sk);
    E.fill(hair, 'M98,156 L108,160 L86,196 L74,196 L84,180 Z', { k: 0.62, r: 3 }); E.fill(hair, 'M66,160 L75,156 L104,196 L90,196 Z', { k: 0.7, r: 3 }); E.mod([st('M71,161 L97,196', 1.4), st('M102,161 L94,175', 1.4)], 0.3, hair);
    E.mod([st('M36,196 Q40,182 50,172', 1.6), st('M134,196 Q132,184 124,172', 1.6), st('M62,196 L58,180', 1.4)], -0.2, C.white);
    eye(E, 67, 114, 22, 23, -1, S, { iris, up: 1, ir: 7.8, wing: 3.5 }); eye(E, 106, 114, 17.5, 23, 1, S, { iris, up: 1, ir: 6.6, wing: 3 });
    if (!S.blink) E.flat(lash, [st('M55,108 L51.5,104.5', 1.4), st('M54.5,112 L51,110', 1.2), st('M116,108 L118.5,105', 1.2)]);
    nose(E, sk, 91, 127); blush(E, sk, 0.9); mouth(E, 88, 138, S.talk ? 13 : 13, S, { q: 3 }); if (!S.talk) E.tint(el(88, 140, 4, 1.6), '#e06070', 0.6, sk, 1);
    const B = [lock(50, 74, 36, 106, 46, 146, 16), lock(120, 76, 134, 106, 122, 146, 15), lock(58, 68, 46, 90, 54, 110, 20), lock(72, 62, 62, 86, 70, 103, 20), lock(88, 60, 84, 84, 88, 100, 20), lock(102, 62, 108, 86, 102, 102, 19), lock(114, 68, 124, 90, 118, 108, 17)];
    E.cast(B, 2, 5, 0.16, sk); for (const q of [0, 1]) E.fill(hair, B[q], { k: 0.46, r: 4 }); for (const q of [2, 6, 3, 5, 4]) E.fill(hair, B[q], { k: 0.54, r: 5 });
    E.fill(hair, 'M42,90 C40,62 60,46 86,46 C112,46 130,62 128,90 C120,74 104,68 88,70 C70,68 52,74 42,90 Z', { k: 0.54, line: false, r: 9 });
    E.mod('M50,78 L56,66 L60,72 L68,60 L72,67 L82,57 L86,65 L98,58 L99,66 L108,63 L106,70 L98,72 L96,68 L84,72 L80,68 L70,74 L68,70 L58,80 L56,76 Z', 0.3, hair);
    strands(E, hair, [['M86,47 L87,66', -0.24], ['M62,54 Q54,68 52,84', -0.16], ['M74,49 Q66,62 66,82', -0.16], ['M100,49 Q108,62 108,82', -0.16], ['M114,56 Q122,68 122,86', -0.16], ['M44,110 Q42,126 46,140', 0.18], ['M125,104 Q127,122 123,138', 0.16]]);
    E.flat('#1c2a6c', [st('M57,98 Q66,93 77,98', 1.8), st('M99,98 Q107,93 115,97', 1.6)]); // 眉毛畫在瀏海上面
    // 龍角、髮帶結
    E.fill(horn, ['M62,56 C56,42 56,30 48,18 C60,20 66,32 68,40 C72,34 74,30 73,24 C80,32 76,44 72,55 Z'], { k: 0.62, r: 4 }); E.fill(horn, ['M102,55 C98,44 94,34 99,25 C100,31 102,35 105,40 C107,32 112,22 122,19 C115,30 116,42 110,56 Z'], { k: 0.58, r: 4 });
    E.mod([st('M61,48 l9,-3'), st('M59,41 l7,-3'), st('M104,48 l8,2'), st('M106,41 l7,2')], -0.24, horn);
    for (const [x, y, s] of [[50, 63, 1], [120, 63, -1]]) { E.fill(pink, [`M${x},${y} C${x - 14},${y - 10} ${x - 14},${y + 10} ${x},${y} Z`, `M${x},${y} C${x + 12},${y - 10} ${x + 12},${y + 9} ${x},${y} Z`], { k: 0.62, r: 3 }); E.fill(pink, el(x, y, 3.4, 4), { k: 0.7, r: 2 }); }
  };
  // 土地公：紅圓帽金邊、白髮長白眉、笑瞇瞇，長白鬍子，黃袍，掛葫蘆的拐杖
  F.elder = (E, S) => {
    const sk = C.skin, hair = C.white;
    E.fill(C.wood, 'M136,196 C140,150 134,120 140,84 C142,74 152,76 150,86 C146,120 150,150 146,196 Z', { k: 0.5, r: 3, tex: (x, y) => (y + x) % 13 < 2 ? -0.16 : 0 });
    E.fill(C.gourd || (C.gourd = ramp(['#6e2a12', '#b0561c', '#e88c2c', '#ffc05c', '#fff0b0'], 8)), [el(150, 112, 7, 7), el(150, 126, 10, 10)], { k: 0.56, r: 5 }); E.fill(C.red, 'M142,117 L158,117 L158,120 L151,121 L154,134 L148,128 L148,121 L142,120 Z', { k: 0.6, r: 2 });
    E.fill(hair, 'M40,100 C34,112 36,132 44,146 C52,140 54,130 54,112 L118,112 C118,130 122,140 126,144 C134,130 134,112 128,98 Z', { k: 0.5, r: 6 });
    const robe = C.robe || (C.robe = ramp(['#5e2e14', '#a8641a', '#e0a628', '#ffd35a', '#fff4b4'], 9));
    head(E, sk, { jaw: 4 });
    E.fill(robe, 'M16,196 C20,172 44,162 70,158 L104,158 C130,162 148,172 154,196 Z', { k: 0.54, r: 8 }); E.fill(C.red, 'M64,160 L74,157 L92,196 L78,196 Z', { k: 0.56, r: 3 }); E.fill(C.red, 'M102,157 L112,160 L98,196 L88,196 Z', { k: 0.46, r: 3 }); E.mod([st('M34,196 Q38,182 48,172', 1.6), st('M138,196 Q136,184 130,174', 1.6)], -0.2, robe);
    // 五官
    happy(E, 68, 116, 20, -1, S); happy(E, 107, 116, 16, 1, S); nose(E, sk, 91, 125, true); blush(E, sk, 1);
    E.mod([st('M64,98 Q76,95 84,98'), st('M96,98 Q104,95 112,98'), st('M70,93 Q86,90 104,93')], -0.12, sk);
    // 長鬍子
    const beard = 'M52,126 C54,136 62,138 72,135 C80,131 100,131 108,135 C114,137 120,134 122,124 C130,150 122,168 110,182 C104,190 94,194 88,198 C80,194 68,188 62,178 C50,162 46,146 52,126 Z';
    E.cast(beard, 2, 5, 0.22, [robe, C.red]); E.fill(hair, beard, { k: 0.66, r: 8 });
    strands(E, hair, [['M60,142 Q62,164 76,182', -0.2], ['M70,144 Q72,166 82,190', -0.16], ['M82,150 Q82,172 87,192', -0.2], ['M96,150 Q98,172 92,190', -0.2], ['M106,144 Q108,164 98,184', -0.22], ['M116,140 Q118,160 106,180', -0.24], ['M65,140 Q66,158 74,172', 0.2, 2], ['M76,146 Q76,166 82,178', 0.16, 2]]);
    if (S.talk) { E.fill(mouthC, el(89, 144, 7, 5), { g: 0, k: 0.4 }); E.fill(mouthC, el(90, 147, 4, 2), { on: mouthC, line: false, lv: () => 1 }); } else E.flat('#8a3038', st('M82,142 Q89,146 97,141.5', 1.8));
    E.fill(hair, 'M90,132 C80,128 66,132 56,146 C52,151 48,151 46,149 C49,158 62,157 70,149 C78,143 86,142 90,137 Z', { k: 0.76, r: 4 }); E.fill(hair, 'M91,132 C100,128 112,132 119,144 C122,149 126,149 128,147 C126,156 114,155 108,148 C102,142 96,141 91,137 Z', { k: 0.66, r: 4 });
    strands(E, hair, [['M84,134 Q70,138 58,150', -0.18], ['M98,134 Q110,138 118,149', -0.2]]);
    E.fill(hair, 'M80,104 C70,96 56,100 48,112 C44,120 44,128 47,133 C49,122 56,114 64,111 C70,109 76,109 80,108 Z', { k: 0.76, r: 4 }); E.fill(hair, 'M97,105 C104,97 114,100 120,110 C124,118 124,126 122,131 C119,121 114,114 108,111 C104,109 100,109 97,108 Z', { k: 0.68, r: 4 }); strands(E, hair, [['M74,103 Q60,104 51,118', -0.2], ['M102,103 Q112,105 119,117', -0.2]]);
    // 帽子
    const cap = 'M38,92 C34,58 58,38 86,38 C114,38 136,58 132,92 C112,80 60,80 38,92 Z'; E.cast('M38,92 C60,80 112,80 132,92 L132,98 L38,98 Z', 1, 4, 0.2, [sk, hair]); E.fill(C.red, cap, { k: 0.52, r: 10, f: 0.24 }); strands(E, C.red, [['M86,40 Q84,62 85,82', -0.2], ['M64,46 Q56,64 56,84', -0.18], ['M108,46 Q116,64 115,84', -0.18], ['M54,66 Q60,52 74,46', 0.3, 4]]);
    E.fill(C.gold, 'M36,90 C58,76 114,76 134,90 L134,99 C112,86 60,86 36,99 Z', { k: 0.6, r: 3 }); for (const [x, y] of [[50, 88], [68, 84], [86, 83], [104, 84], [120, 88]]) E.fill(C.red, el(x, y + 0.5, 2.6, 2.6), { k: 0.66, r: 2 });
    E.fill(C.gold, el(86, 33, 7.5, 7.5), { k: 0.62, r: 4 }); E.fill(C.gold, el(86, 40, 9, 3), { k: 0.5, r: 2 });
  };
  // 村民：深棕髮髻插金簪、齊瀏海，棕色眼睛，藍短衫白領，腳邊提著的青菜露一點出來
  F.villager = (E, S) => {
    const sk = C.fair, hair = C.chest || (C.chest = ramp(['#1e1014', '#42241e', '#6e4028', '#a06a42', '#e2b07c'], 9)), iris = C.hazel || (C.hazel = ramp(['#321410', '#6a3420', '#a8643a', '#e0a468', '#ffe8b8'], 8)), blu = C.cloth || (C.cloth = ramp(['#16204e', '#2a4690', '#4472c4', '#78a4e8', '#c8e4ff'], 9));
    E.fill(hair, el(88, 34, 25, 19), { k: 0.48, r: 9, f: 0.24 }); strands(E, hair, [['M66,38 Q76,18 96,20', -0.2], ['M70,46 Q84,28 110,32', -0.2], ['M72,30 Q80,20 92,19', 0.34, 3.4], ['M84,50 Q94,36 112,42', -0.18]]);
    E.fill(hair, 'M40,110 C30,76 52,48 86,48 C120,48 140,76 131,110 C129,124 122,134 112,140 L64,142 C50,136 42,126 40,110 Z', { k: 0.34, r: 9 });
    head(E, sk, { ear: false });
    E.fill(blu, 'M22,196 C26,174 46,164 72,160 L88,184 L102,160 C126,164 144,174 148,196 Z', { k: 0.54, r: 8 }); E.fill(sk, 'M73,158 L88,178 L101,158 Z', { k: 0.42, line: false }); E.mod('M72,156 L102,156 L98,167 Q88,171 76,165 Z', -0.2, sk);
    E.fill(C.white, 'M99,156 L107,160 L88,190 L82,182 Z', { k: 0.6, r: 3 }); E.fill(C.white, 'M67,160 L75,156 L98,190 L90,194 Z', { k: 0.72, r: 3 }); E.mod([st('M38,196 Q40,182 50,172', 1.6), st('M132,196 Q130,184 124,172', 1.6), st('M64,196 L60,180', 1.4), st('M96,192 L112,196', 1.4)], -0.2, blu);
    eye(E, 67, 115, 19, 19, -1, S, { iris, ir: 6.8, wing: 2 }); eye(E, 106, 115, 16, 19, 1, S, { iris, ir: 6, wing: 2 });
    nose(E, sk, 91, 127); blush(E, sk, 1); mouth(E, 88, 138, 14, S, { q: 4 });
    const B = [lock(50, 80, 40, 106, 48, 136, 15), lock(120, 80, 130, 106, 122, 136, 14), lock(58, 72, 48, 92, 54, 107, 20), lock(71, 68, 64, 88, 68, 104, 19), lock(84, 66, 80, 88, 82, 103, 19), lock(97, 66, 99, 88, 96, 103, 18), lock(108, 70, 114, 90, 110, 104, 17), lock(117, 76, 124, 94, 120, 108, 14)];
    E.cast(B, 2, 5, 0.16, sk); for (const q of [0, 1]) E.fill(hair, B[q], { k: 0.44, r: 4 }); for (const q of [2, 7, 3, 6, 5, 4]) E.fill(hair, B[q], { k: 0.52, r: 5 });
    E.fill(hair, 'M44,90 C42,64 60,49 86,49 C112,49 128,64 127,90 C116,76 104,72 88,73 C70,72 56,76 44,90 Z', { k: 0.52, line: false, r: 9 });
    E.mod('M52,80 L58,68 L62,74 L70,62 L75,69 L84,60 L88,67 L98,61 L100,68 L108,66 L104,73 L96,74 L84,74 L72,76 L60,82 Z', 0.28, hair);
    strands(E, hair, [['M66,55 Q56,70 54,88', -0.16], ['M78,51 Q70,66 70,84', -0.16], ['M90,50 L90,70', -0.16], ['M102,52 Q108,66 107,84', -0.16], ['M115,60 Q121,72 120,88', -0.16]]);
    E.flat('#35191a', [st('M57,100 Q66,95.5 76,100', 1.9), st('M99,100 Q107,95.5 114,99', 1.7)]);
    E.fill(C.gold, 'M54,34 L122,54 L121,58 L53,38 Z', { k: 0.62, r: 2 }); E.fill(C.gold, el(125, 57, 6, 6), { k: 0.66, r: 3 }); E.fill(C.red, el(125, 57, 2.6, 2.6), { k: 0.7, r: 2, line: false }); E.fill(hair, 'M70,48 C80,54 98,54 108,48 L108,54 C98,59 80,59 70,54 Z', { k: 0.3, r: 3 });
  };
  // 彈弓屋老闆：綠頭巾、刺刺黑髮、粗眉、露齒笑，紅短衫米色圍裙，手上舉著彈弓
  F.owner = (E, S) => {
    const sk = C.tan, hair = C.dark, iris = C.hazel || (C.hazel = ramp(['#321410', '#6a3420', '#a8643a', '#e0a468', '#ffe8b8'], 8)), grn = C.green || (C.green = ramp(['#0e2c2c', '#1c5a38', '#349048', '#74c860', '#d8f8a0'], 9)), apr = C.apron || (C.apron = ramp(['#6a5450', '#a88c74', '#e0caa0', '#f8ecc8', '#fffdf0'], 9));
    E.fill(grn, 'M124,84 C138,80 146,90 158,86 C154,98 142,98 132,94 C142,104 144,116 152,124 C138,124 130,110 124,96 Z', { k: 0.46, r: 4 });
    E.fill(hair, ['M42,112 C32,76 52,50 86,50 C120,50 138,76 130,112 L122,128 L50,128 Z', lock(56, 64, 40, 50, 34, 34, 24), lock(74, 56, 62, 34, 64, 16, 26), lock(92, 54, 94, 30, 104, 14, 26), lock(110, 60, 122, 42, 136, 34, 24)], { k: 0.4, r: 8 });
    head(E, sk, { jaw: 3, chin: 153 });
    E.fill(C.red, 'M18,196 C22,172 44,163 72,159 L88,176 L102,159 C130,163 148,172 152,196 Z', { k: 0.52, r: 8 }); E.fill(sk, 'M74,158 L88,173 L100,158 Z', { k: 0.4, line: false }); E.mod('M72,156 L102,156 L98,168 Q88,172 76,166 Z', -0.2, sk); E.fill(C.red, 'M66,160 L75,156 L92,176 L86,182 Z', { k: 0.62, r: 3 }); E.fill(C.red, 'M101,156 L110,160 L94,180 L88,175 Z', { k: 0.5, r: 3 });
    E.fill(apr, ['M50,196 L52,186 L112,186 L114,196 Z', 'M44,166 L52,163 L60,188 L52,190 Z', 'M116,162 L124,165 L112,190 L105,188 Z'], { k: 0.6, r: 4 }); E.mod([st('M34,196 Q36,184 42,176', 1.6), st('M54,191 L110,191', 1)], -0.2, [C.red, apr]);
    eye(E, 68, 115, 20, 17, -1, S, { iris, ir: 6.4, wing: 2, up: 1 }); eye(E, 107, 115, 16, 17, 1, S, { iris, ir: 5.8, wing: 2, up: 1 });
    E.fill(hair, 'M51,103 Q62,93 80,101 L80,107 Q64,100 53,108 Z', { k: 0.3, r: 2 }); E.fill(hair, 'M97,102 Q108,94 118,101 L117,106 Q108,100 97,107 Z', { k: 0.28, r: 2 });
    nose(E, sk, 92, 127); E.mod(el(92, 127, 3, 2), 0.12, sk); blush(E, sk, 0.6);
    if (S.talk) mouth(E, 89, 136, 26, S); else { E.fill(mouthC, 'M74,134 Q89,139 105,132 Q104,147 89,147 Q76,147 74,134 Z', { g: 0, k: 0.3 }); E.flat('#fffaf0', 'M76,136 Q89,140.5 103,134.5 Q102,142 89,142.5 Q78,142.5 76,136 Z'); E.flat('#d8ccc8', [st('M83,138.5 L83,142'), st('M89,139 L89,142.4'), st('M96,138 L96,142')]); }
    E.mod([st('M70,130 Q67,135 69,140'), st('M109,129 Q112,133 110,138')], -0.2, sk); E.mod('M66,146 Q88,160 112,142 Q106,152 88,153 Q74,152 66,146 Z', -0.1, sk);
    const B = [lock(48, 88, 42, 104, 48, 124, 14), lock(122, 88, 128, 104, 122, 122, 12), lock(60, 90, 56, 96, 60, 106, 14), lock(76, 88, 74, 94, 80, 102, 14), lock(94, 88, 96, 94, 92, 101, 14), lock(110, 90, 114, 96, 110, 105, 13)];
    E.cast(B, 2, 4, 0.16, sk); for (const q of B) E.fill(hair, q, { k: 0.42, r: 4 });
    E.fill(hair, 'M44,86 C46,62 62,51 86,51 C112,51 126,64 128,86 Z', { k: 0.46, line: false, r: 9 }); for (const q of [lock(64, 70, 50, 56, 42, 42, 15), lock(80, 64, 72, 44, 72, 26, 16), lock(98, 64, 102, 44, 108, 28, 15), lock(112, 72, 124, 56, 132, 46, 14)]) E.fill(hair, q, { k: 0.54, r: 5 });
    strands(E, hair, [['M58,74 Q64,62 74,58', 0.22, 4], ['M84,74 L84,56', -0.16], ['M104,74 L104,58', -0.16]]);
    const band = 'M40,82 C60,70 112,70 131,84 L132,98 C112,84 60,84 40,97 Z'; E.cast(band, 1, 3, 0.16, [hair, sk]); E.fill(grn, band, { k: 0.54, r: 5 }); E.mod([st('M50,82 Q68,75 88,75', 2), st('M48,88 l6,-5', 1)], 0.24, grn); E.mod([st('M112,88 L124,90'), st('M110,83 L122,85'), st('M70,84 Q86,80 100,83')], -0.2, grn); E.fill(grn, el(128, 90, 6.5, 8), { k: 0.5, r: 3 });
    // 彈弓和手
    E.fill(C.wood, 'M126,196 L128,172 C118,166 114,154 116,144 L122,143 C122,153 126,160 132,163 C138,160 144,154 146,144 L152,146 C152,158 146,168 137,172 L136,196 Z', { k: 0.58, r: 3 }); E.flat('#c83838', [st('M118,146 Q132,158 149,148', 2.2)]); E.fill(C.brown, el(133, 154, 5, 3.4, 0.1), { k: 0.5, r: 2 });
    E.fill(sk, ['M118,182 C118,176 144,174 146,182 L146,196 L118,196 Z'], { k: 0.6, r: 4 }); E.flat('#9a5444', [st('M120,185 L143,184'), st('M120,190 L143,189')]);
  };
  // 雜貨鋪掌櫃：紫色瓜皮帽紅珠、細長眼，八字鬍、山羊鬍，青綠長袍金扣，算盤
  F.merchant = (E, S) => {
    const sk = C.skin, hair = C.dark, pur = C.purple || (C.purple = ramp(['#1e1040', '#43287a', '#6a46a8', '#9c78d8', '#dcc4ff'], 9)), teal = C.teal || (C.teal = ramp(['#0a2c3a', '#175a5c', '#2f8c7c', '#6cc4a0', '#c8f4cc'], 9));
    E.fill(hair, 'M42,112 C38,90 44,76 60,72 L112,72 C128,78 132,94 128,112 L122,126 L50,126 Z', { k: 0.36, r: 8 });
    head(E, sk, { jaw: 1, chin: 154 });
    E.fill(teal, 'M18,196 C22,172 46,163 70,159 L104,159 C130,163 148,172 152,196 Z', { k: 0.52, r: 8 }); E.fill(teal, 'M68,166 C70,154 72,154 74,158 C82,166 96,166 101,158 C103,154 105,156 106,166 C98,176 78,176 68,166 Z', { k: 0.64, r: 4 });
    E.fill(C.gold, 'M88,172 L92,172 C104,178 122,180 136,196 L130,196 C118,184 100,182 88,178 Z', { k: 0.6, r: 2 }); for (const [x, y] of [[98, 178], [116, 184]]) E.fill(C.gold, el(x, y, 3.4, 3.4), { k: 0.68, r: 2 }); E.mod([st('M34,196 Q38,182 48,172', 1.6), st('M62,196 L60,180', 1.4)], -0.2, teal);
    // 瞇瞇眼（說話時張開一點看人）
    if (S.talk && !S.blink) { eye(E, 68, 115, 21, 10, -1, S, { iris: C.hazel || C.brown, ir: 4.6, up: 1.5, wing: 3 }); eye(E, 107, 115, 17, 10, 1, S, { iris: C.hazel || C.brown, ir: 4.2, up: 1.5, wing: 3 }); }
    else { happy(E, 68, 115, 21, -1, S, { arc: 6 }); happy(E, 107, 115, 17, 1, S, { arc: 6 }); }
    E.fill(hair, 'M54,102 Q66,94 80,103 L79,106 Q66,99 55,105 Z', { k: 0.3, r: 2 }); E.fill(hair, 'M97,103 Q107,94 118,100 L117,103 Q107,98 98,106 Z', { k: 0.28, r: 2 });
    nose(E, sk, 92, 126, true); E.mod([st('M76,128 Q70,132 69,138'), st('M107,128 Q112,131 112,136')], -0.18, sk); blush(E, sk, 0.5);
    if (S.talk) mouth(E, 90, 138, 12, S); else E.flat('#7a2430', st('M83,139 Q91,143 98,138', 1.6));
    E.fill(hair, 'M90,132 C80,130 70,134 64,143 C60,149 55,149 53,145 C52,153 62,155 68,149 C74,142 82,139 90,137 Z', { k: 0.4, r: 3 }); E.fill(hair, 'M92,132 C101,130 110,133 114,141 C117,147 122,147 124,143 C125,151 116,153 111,147 C106,141 100,138 92,137 Z', { k: 0.36, r: 3 });
    E.fill(hair, 'M83,147 C86,144 96,144 98,147 C99,156 94,166 89,174 C85,166 82,156 83,147 Z', { k: 0.4, r: 4 }); strands(E, hair, [['M88,149 L88,166', 0.2], ['M93,149 L91,164', -0.2], ['M72,140 Q64,146 58,150', 0.24], ['M106,138 Q112,145 118,149', 0.2]]);
    const side = [lock(48, 88, 42, 106, 48, 126, 13), lock(122, 88, 127, 104, 122, 122, 11)]; E.cast(side, 2, 4, 0.14, sk); for (const q of side) E.fill(hair, q, { k: 0.42, r: 4 });
    // 瓜皮帽
    const cap = 'M38,92 C34,58 58,36 86,36 C114,36 136,58 132,92 C112,81 60,81 38,92 Z'; E.cast('M38,92 C60,81 112,81 132,92 L132,100 L38,100 Z', 1, 4, 0.2, [sk, hair]); E.fill(pur, cap, { k: 0.5, r: 10, f: 0.24 });
    strands(E, pur, [['M86,38 Q83,60 84,82', -0.24], ['M70,41 Q58,60 57,85', -0.22], ['M102,41 Q114,60 113,84', -0.22], ['M56,52 Q44,68 44,88', -0.2], ['M62,56 Q66,48 74,45', 0.32, 4], ['M90,46 Q96,46 100,52', 0.18, 3]]);
    E.fill(pur, 'M36,88 C58,75 114,75 134,88 L134,99 C112,86 60,86 36,99 Z', { k: 0.34, r: 4 }); E.mod(st('M42,90 Q62,81 86,81', 1.4), 0.3, pur); E.fill(C.gold, el(88, 84, 6, 6.5), { k: 0.62, r: 3 }); E.fill(C.jade || (C.jade = ramp(['#124a40', '#3aa078', '#a0f0c0', '#f0fff4'], 6)), el(88, 84, 3.4, 3.8), { k: 0.6, r: 2 });
    E.fill(C.red, el(86, 31, 8, 7.5), { k: 0.58, r: 4 }); E.mod(el(83, 28, 2.2, 1.8), 0.4, C.red);
    // 算盤（右下角）
    E.fill(C.wood, 'M104,196 L112,170 L166,182 L162,196 Z', { k: 0.5, r: 3 }); E.flat('#20141c', 'M110,196 L115,175 L162,185 L160,196 Z'); for (let i = 0; i < 6; i++) { const x = 119 + i * 7, y = 177 + i * 1.6; E.flat('#8a6238', st(`M${x + 1},${y - 1} L${x - 4},196`, 1)); E.fill(C.red, el(x, y + 4, 3.2, 2.6, 0.2), { k: 0.62, r: 2 }); E.fill(C.red, el(x - 3, y + 14, 3.2, 2.6, 0.2), { k: 0.55, r: 2 }); } E.fill(C.wood, 'M111,184 L163,195 L162,198 L110,187 Z', { k: 0.6, r: 2 });
  };
  // 客棧老闆娘：黑色大髮髻插紅花、中分，紅唇、棕紅眼睛，粉紅上衣米色圍裙
  F.innkeeper = (E, S) => {
    const sk = C.fair, hair = C.raven || (C.raven = ramp(['#120810', '#2a1622', '#4c2c3a', '#865a62', '#d8a8a0'], 9)), iris = C.garnet || (C.garnet = ramp(['#360c14', '#7c2a24', '#c05a3a', '#f4a060', '#ffe6b0'], 8)), rose = C.rose || (C.rose = ramp(['#561a40', '#983a5c', '#d46482', '#f49cac', '#ffdcdc'], 9)), apr = C.apron || (C.apron = ramp(['#6a5450', '#a88c74', '#e0caa0', '#f8ecc8', '#fffdf0'], 9));
    E.fill(hair, 'M46,46 C42,20 66,6 90,8 C116,8 134,24 128,46 C120,58 56,58 46,46 Z', { k: 0.44, r: 10, f: 0.24 }); strands(E, hair, [['M50,44 Q58,16 88,12', -0.18], ['M60,50 Q70,24 104,14', -0.18], ['M76,52 Q88,30 120,24', -0.18], ['M94,52 Q104,40 126,36', -0.18], ['M56,34 Q64,18 82,14', 0.34, 4], ['M70,34 Q78,24 92,20', 0.18, 2.4]]);
    E.fill(hair, 'M40,112 C30,78 52,48 86,48 C120,48 140,78 131,112 C129,124 122,134 112,140 L64,142 C50,136 42,126 40,112 Z', { k: 0.32, r: 9 });
    head(E, sk, { ear: false, chin: 151, jaw: -1 });
    E.fill(rose, 'M20,196 C24,174 46,164 72,160 L88,184 L102,160 C126,164 146,174 150,196 Z', { k: 0.56, r: 8 }); E.fill(sk, 'M73,158 L88,180 L101,158 Z', { k: 0.44, line: false }); E.mod('M72,156 L102,156 L98,167 Q88,171 76,165 Z', -0.2, sk);
    E.fill(rose, 'M99,156 L108,160 L90,192 L83,182 Z', { k: 0.42, r: 3 }); E.fill(rose, 'M66,160 L75,156 L98,190 L88,194 Z', { k: 0.72, r: 3 }); E.mod([st('M73,160 L96,192', 1.2)], 0.24, rose);
    E.fill(apr, 'M48,196 C50,190 58,186 66,184 L112,184 C120,186 124,190 126,196 Z', { k: 0.62, r: 4 }); E.fill(apr, ['M42,168 L50,165 L66,188 L56,190 Z', 'M122,164 L130,168 L120,190 L110,187 Z'], { k: 0.62, r: 3 }); E.mod([st('M32,196 Q34,184 42,176', 1.6), st('M56,190 L118,190', 1)], -0.2, [rose, apr]);
    eye(E, 67, 114, 22, 19, -1, S, { iris, up: 2, ir: 7, wing: 4.5 }); eye(E, 106, 114, 17.5, 19, 1, S, { iris, up: 2, ir: 6, wing: 4 }); if (!S.blink) E.flat(lash, [st('M55,109 L51,105.5', 1.4), st('M116,109 L119,106', 1.2)]); E.tint([st('M54,105 Q66,98 78,107', 3), st('M97,107 Q107,98 117,105', 3)], '#d8506c', 0.6, sk, 1);
    E.flat('#3a1c24', [st('M55,97 Q66,90 79,97', 1.8), st('M97,97 Q107,90 116,95', 1.6)]);
    nose(E, sk, 91, 126); blush(E, sk, 0.85);
    if (S.talk) { E.fill(C.red, el(88, 140, 8, 6.5), { k: 0.6, r: 2, line: false }); E.fill(mouthC, el(88, 140, 5.6, 4), { k: 0.2, g: 0, line: false }); E.flat('#fffaf0', 'M84,137.4 L92,137.2 L91,139 L85,139.2 Z'); }
    else { E.fill(C.red, 'M80,137.5 Q84,134.5 88,136.5 Q92,134.5 97,137 Q94,143 88,143.5 Q83,143 80,137.5 Z', { k: 0.62, r: 2, line: false }); E.flat('#6a1428', st('M79,137 Q88,141 98,136.5', 1.2)); E.mod(el(86, 141, 1.6, 0.9), 0.4, C.red); }
    E.flat('#6a3030', el(101, 144, 1.1, 1.1)); // 嘴角的小痣
    const B = ['M84,54 C62,58 44,78 46,112 C46,122 50,130 52,134 C54,118 58,104 68,92 C76,82 84,72 86,58 Z', 'M84,54 C108,56 126,78 126,110 C126,120 122,128 120,132 C119,118 116,104 108,92 C98,82 88,72 86,58 Z'];
    E.cast(B, 2, 5, 0.16, sk); E.fill(hair, B[1], { k: 0.42, r: 7 }); E.fill(hair, B[0], { k: 0.52, r: 7 });
    strands(E, hair, [['M80,60 Q58,70 52,100', -0.18], ['M82,64 Q66,76 56,104', -0.18], ['M92,60 Q112,72 119,100', -0.18], ['M90,66 Q104,76 113,98', -0.18], ['M54,86 Q58,74 68,66', 0.34, 4.4], ['M64,82 Q68,74 76,68', 0.2, 2.4], ['M102,68 Q110,76 114,86', 0.22, 2.4]]);
    E.fill(C.white, 'M34,30 L58,48 L56,51 L32,34 Z', { k: 0.72, r: 2 }); E.fill(C.white, el(33, 31, 5, 5), { k: 0.8, r: 3 });
    // 耳環
    E.fill(C.gold, el(48, 137, 2.6, 2.6), { k: 0.6, r: 2 }); E.fill(C.jade || (C.jade = ramp(['#124a40', '#3aa078', '#a0f0c0', '#f0fff4'], 6)), el(48, 144, 3.6, 4.6), { k: 0.5, r: 3 });
    // 紅花
    const fx = 118, fy = 44; E.fill(C.leaf || (C.leaf = ramp(['#12382c', '#2a7a40', '#70c050', '#d8f090'], 7)), [`M${fx - 8},${fy + 8} C${fx - 22},${fy + 8} ${fx - 24},${fy + 18} ${fx - 28},${fy + 18} C${fx - 18},${fy + 24} ${fx - 8},${fy + 18} ${fx - 2},${fy + 12} Z`, `M${fx + 8},${fy + 10} C${fx + 16},${fy + 16} ${fx + 14},${fy + 24} ${fx + 18},${fy + 28} C${fx + 6},${fy + 28} ${fx + 2},${fy + 20} ${fx + 2},${fy + 12} Z`], { k: 0.55, r: 3 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.3; E.fill(C.red, el(fx + Math.cos(a) * 9, fy + Math.sin(a) * 8.6, 8, 7, a), { k: 0.58, r: 4 }); } for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; E.fill(C.red, el(fx + Math.cos(a) * 4, fy + Math.sin(a) * 4, 4.6, 4, a), { k: 0.74, r: 3 }); } E.fill(C.gold, el(fx, fy, 3.2, 3.2), { k: 0.7, r: 2 });
  };
  // 老漁翁：大斗笠（超出框外）、灰白頭髮、白眉白鬍、曬黑的臉，褐短衫，肩上扛釣竿
  F.fisher = (E, S) => {
    const sk = C.tan, hair = C.white, straw = C.straw || (C.straw = ramp(['#5a3018', '#9a6428', '#d4a24a', '#f4d27c', '#fff6c4'], 9)), brn = C.coat || (C.coat = ramp(['#2a1618', '#5a3a2a', '#8c6a46', '#bc9a68', '#ecd8a4'], 9));
    E.fill(C.wood, 'M114,196 L160,62 L163,63 L121,196 Z', { k: 0.56, r: 2, tex: (x, y) => y % 17 < 2 ? -0.24 : 0 });
    E.fill(hair, 'M42,98 C36,112 38,130 46,142 C54,136 56,126 56,110 L116,110 C116,126 120,134 124,138 C132,126 132,110 128,98 Z', { k: 0.46, r: 6 });
    head(E, sk, { jaw: 2 });
    E.fill(brn, 'M20,196 C24,172 46,163 72,159 L88,182 L102,159 C128,163 146,172 150,196 Z', { k: 0.52, r: 8 }); E.fill(sk, 'M73,158 L88,178 L101,158 Z', { k: 0.4, line: false }); E.fill(brn, 'M99,156 L109,160 L92,190 L84,182 Z', { k: 0.4, r: 3 }); E.fill(brn, 'M65,160 L75,156 L98,188 L88,194 Z', { k: 0.66, r: 3 });
    E.fill(C.cloth || (C.cloth = ramp(['#16204e', '#2a4690', '#4472c4', '#78a4e8', '#c8e4ff'], 9)), 'M30,176 L46,168 L52,180 L36,190 Z', { k: 0.42, r: 3 }); E.flat('#f0e4c0', [st('M32,180 l4,1'), st('M39,186 l4,-1'), st('M46,182 l4,-2'), st('M35,175 l3,-1')]); E.mod([st('M62,196 L58,180', 1.4), st('M134,196 Q132,184 126,174', 1.6), st('M112,194 L108,180', 1.4)], -0.2, brn);
    happy(E, 68, 117, 20, -1, S); happy(E, 107, 117, 16, 1, S); nose(E, sk, 91, 125, true); blush(E, sk, 0.9); E.mod([st('M58,132 Q60,138 64,141'), st('M116,131 Q115,136 112,139')], -0.16, sk);
    const beard = 'M56,130 C58,138 66,139 74,136 C82,133 98,133 106,136 C112,138 117,136 119,128 C122,144 116,156 106,164 C100,170 94,174 89,180 C82,174 74,170 68,162 C58,152 54,142 56,130 Z';
    E.cast(beard, 2, 4, 0.2, [brn, sk]); E.fill(hair, beard, { k: 0.62, r: 7 }); strands(E, hair, [['M64,144 Q68,156 78,166', -0.2], ['M76,148 Q78,162 85,172', -0.2], ['M90,150 L90,174', -0.18], ['M102,148 Q102,160 95,170', -0.22], ['M112,144 Q111,154 103,163', -0.24], ['M70,144 Q73,154 80,162', 0.2, 2]]);
    if (S.talk) { E.fill(mouthC, el(89, 144, 7, 5), { g: 0, k: 0.4 }); E.fill(mouthC, el(90, 147, 4, 2), { on: mouthC, line: false, lv: () => 1 }); E.flat('#fffaf0', 'M85,139.8 L90,139.6 L90,142 L85,142 Z'); } else { E.flat('#7a2c30', 'M79,141 Q89,144 100,140 Q97,148 89,148 Q82,148 79,141 Z'); E.flat('#fffaf0', 'M82,142.4 Q89,144.4 97,141.8 L96,144 Q89,146 83,144.4 Z'); }
    E.fill(hair, 'M90,132 C80,129 68,133 60,143 C62,150 72,149 78,144 C83,140 88,140 90,137 Z', { k: 0.74, r: 4 }); E.fill(hair, 'M91,132 C100,129 110,133 116,141 C115,148 106,148 101,143 C97,139 93,140 91,137 Z', { k: 0.64, r: 4 });
    E.fill(hair, 'M80,107 C70,99 56,102 50,112 C60,109 70,110 79,112 Z', { k: 0.76, r: 3 }); E.fill(hair, 'M97,107 C105,99 115,103 119,111 C112,109 104,110 98,112 Z', { k: 0.68, r: 3 });
    // 斗笠：編織的紋路，帽緣在臉上投下影子
    E.cast('M10,92 Q86,112 160,92 L160,100 Q86,120 10,100 Z', 0, 3, 0.2, [sk, hair]); E.mod('M44,90 L126,90 L126,106 Q86,116 44,106 Z', -0.12, [sk, hair]);
    E.fill(straw, 'M10,94 Q86,116 160,94 Q150,78 86,80 Q20,78 10,94 Z', { k: 0.2, r: 4 });
    const cone = 'M86,10 C96,24 140,70 163,90 C164,95 160,97 156,97 C118,110 52,110 14,97 C10,97 6,95 7,90 C32,68 76,24 86,10 Z';
    const weave = (x, y) => { const dy = y - 8, r = Math.hypot((x - 86) * 0.62, dy), a = Math.atan2(x - 86, dy + 6); return ((r / 7) % 1 < 0.2 ? -0.14 : 0) + (Math.floor(a * 16) % 2 ? 0.05 : -0.05) + (x < 86 ? 0.06 : -0.12 * Math.min(1, (x - 86) / 40)); };
    E.fill(straw, cone, { k: 0.58, r: 6, f: 0.1, tex: weave }); E.fill(straw, 'M7,90 C6,95 10,97 14,97 C52,110 118,110 156,97 C160,97 164,95 163,90 C124,104 48,104 7,90 Z', { k: 0.66, r: 3, tex: (x, y) => (x + y) % 6 < 2 ? -0.2 : 0 });
    strands(E, straw, [['M84,16 Q60,56 22,86', 0.2, 2], ['M89,18 Q92,60 94,98', -0.14, 1.4], ['M94,24 Q118,64 142,90', -0.14, 1.4]]); E.fill(straw, 'M80,18 L86,8 L93,18 Q86,23 80,18 Z', { k: 0.5, r: 2 });
  };

  // ───────────── 給遊戲用 ─────────────
  // G.face(誰, { blink, talk })：畫好的圖會留著，第二次直接拿。hd = 3：一個遊戲單位 3 點
  const store = {}, big = {};
  G.face = function (key, S) { S = S || {}; const k = key + (S.blink ? 1 : 0) + (S.talk ? 1 : 0); if (!store[k]) { const E = new Easel(); F[key](E, S); store[k] = G.hd(E.done(), 3); } return store[k]; };
  G.faceKeys = Object.keys(F); G.FACE = { W, H, FRAME };
  // 照螢幕的倍率先放大成整數倍（一點還是方方的），再縮到剛好的大小，點才不會忽大忽小；s 是畫布上一個遊戲單位幾個像素
  function scaled(key, S, s) {
    const n = Math.max(1, Math.ceil(s / 3 - 0.01)); if (n === 1) return G.face(key, S); const k = key + (S.blink ? 1 : 0) + (S.talk ? 1 : 0), b = big[k]; if (b && b.n === n) return b;
    const c = G.mk(W * n, H * n), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(G.face(key, S), 0, 0, W * n, H * n); c.n = n; return big[k] = G.hd(c, 3 * n);
  }
  function frame(x2, x, y, a) { // 框的底色：頭後面一團暖光
    x2.fillStyle = '#2e2a48'; x2.fillRect(x, y, a, a); const g = x2.createRadialGradient(x + a * 0.35, y + a * 0.26, 2, x + a / 2, y + a / 2, a * 0.74); g.addColorStop(0, 'rgba(255,226,150,0.5)'); g.addColorStop(1, 'rgba(255,226,150,0)'); x2.fillStyle = g; x2.fillRect(x, y, a, a);
  }
  const border = (x2, x, y, a) => { x2.strokeStyle = '#c8a860'; x2.lineWidth = 1; x2.strokeRect(x + 0.5, y + 0.5, a - 1, a - 1); x2.strokeStyle = 'rgba(255,240,190,0.45)'; x2.lineWidth = 0.4; x2.strokeRect(x + 1.2, y + 1.2, a - 2.4, a - 2.4); };
  // 對話框的頭像（46×46 的框）：頭、帽子可以蓋過框的上緣和兩側一點，肩膀以下留在框裡
  G.drawFace = function (x2, key, x, y, S, s) {
    const a = 46, im = scaled(key, S, s), whole = Math.abs(s / 3 - Math.round(s / 3)) < 0.01; frame(x2, x, y, a); border(x2, x, y, a);
    x2.save(); x2.beginPath(); x2.rect(x - 6, y - 19, a + 12, 19 + a * 0.66); x2.rect(x + 1, y + a * 0.66, a - 2, a * 0.34 - 1); x2.clip();
    x2.imageSmoothingEnabled = !whole; x2.imageSmoothingQuality = 'high'; x2.drawImage(im, x - FRAME[0] / 3, y - FRAME[1] / 3); x2.restore();
  };
  // 小一點、整顆頭都在框裡的頭像（存檔畫面）
  G.drawFaceIn = function (x2, key, x, y, a, s) {
    frame(x2, x, y, a); x2.save(); x2.imageSmoothingEnabled = true; x2.imageSmoothingQuality = 'high'; x2.drawImage(scaled(key, {}, s), 3 / 3, 8 / 3, 164 / 3, 164 / 3, x + 0.5, y + 0.5, a - 1, a - 1); x2.restore(); border(x2, x, y, a);
  };
  // 開場時趁空檔一張一張先畫好，第一次講話才不會頓一下
  G.warmFaces = function () { const L = []; for (const S of [{}, { talk: 1 }, { blink: 1 }]) for (const k in F) L.push([k, S]); const idle = window.requestIdleCallback || (f => setTimeout(f, 60)), go = () => { const q = L.shift(); if (!q) return; G.face(...q); setTimeout(() => idle(go), 120); }; setTimeout(() => idle(go), 600); };
})();
