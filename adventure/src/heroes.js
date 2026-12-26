// 主角的精緻像素圖（2 倍密度 56x72，畫面上佔 28x36）：金箍小猴耳少年孫悟空、雙丸子頭白衣小龍女。
// 每個部位用佔位字元畫形狀，再用 tone() 依位置上明暗；分層疊起來做走路和攻擊的影格。
(function () {
  const W = 56, H = 72, FOOT = 70;
  const blank = (w, h) => [...Array(h || H)].map(() => Array(w || W).fill('.')); // 格子大小預設 56x72（主角），其他圖可以自訂
  const get = (g, x, y) => x >= 0 && y >= 0 && y < g.length && x < g[0].length ? g[y][x] : '.';
  const set = (g, x, y, c) => { x = Math.round(x); y = Math.round(y); if (c && c !== '.' && x >= 0 && y >= 0 && y < g.length && x < g[0].length) g[y][x] = c; };
  function ell(g, cx, cy, rx, ry, c, clip) { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1 && (!clip || clip(x, y))) set(g, x, y, typeof c === 'function' ? c(x, y) : c); }
  function tri(g, a, b, c, ch) {
    const x0 = Math.floor(Math.min(a[0], b[0], c[0])), x1 = Math.ceil(Math.max(a[0], b[0], c[0])), y0 = Math.floor(Math.min(a[1], b[1], c[1])), y1 = Math.ceil(Math.max(a[1], b[1], c[1]));
    const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = [x + 0.5, y + 0.5], d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a); if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) set(g, x, y, ch); }
  }
  function spans(g, y0, y1, fx, c) { for (let y = Math.round(y0); y <= Math.round(y1); y++) { const [a, b] = fx(y); for (let x = Math.round(a); x <= Math.round(b); x++) set(g, x, y, typeof c === 'function' ? c(x, y) : c); } }
  function line(g, x0, y0, x1, y1, c, th) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; for (let i = 0; i < (th || 1); i++) for (let j = 0; j < (th || 1); j++) set(g, x + i, y + j, c); } }
  function path(g, pts, r0, r1, c) { // 粗細漸變的曲線（尾巴、馬尾、緞帶、羽毛）
    let tot = 0; const seg = []; for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push(d); tot += d; }
    let acc = 0; for (let i = 0; i < pts.length - 1; i++) { const n = Math.ceil(seg[i] * 2); for (let k = 0; k <= n; k++) { const t = (acc + seg[i] * k / n) / tot, r = r0 + (r1 - r0) * t; ell(g, pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k / n, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k / n, Math.max(0.6, r), Math.max(0.6, r), typeof c === 'function' ? (x, y) => c(x, y, t) : c); } acc += seg[i]; }
  }
  function stamp(g, x0, y0, rows, map) { rows.forEach((r, i) => { for (let j = 0; j < r.length; j++) { const c = r[j]; if (c !== '.' && c !== ' ') set(g, x0 + j, y0 + i, map[c] || c); } }); }
  // 上色：佔位字元換成色階；靠右、靠下暗，靠左、靠上亮
  function tone(g, ph, R, mid, o) {
    o = o || {}; if (mid == null) mid = Math.floor(R.length / 2);
    const src = g.map(r => r.slice()), is = (x, y) => get(src, x, y) === ph;
    const run = (x, y, dx, dy) => { let n = 0; while (n < 6 && is(x + dx * (n + 1), y + dy * (n + 1))) n++; return n; };
    for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) {
      if (!is(x, y)) continue;
      const dR = run(x, y, 1, 0), dB = run(x, y, 0, 1), dL = run(x, y, -1, 0), dT = run(x, y, 0, -1);
      let k = mid;
      if (dR === 0 || dB === 0) k -= 1; if (dR === 0 && dB === 0) k -= 1; else if (dR <= 2 || dB <= 1) k -= 1;
      if ((dL === 0 || dT === 0) && dR > 1 && dB > 0) k += 1;
      if (o.strand && o.strand(x, y)) k -= 1;
      if (o.shine && o.shine(x, y) && dR > 1) k += 2;
      if (o.pat && o.pat(x, y)) k += o.patK || -2;
      g[y][x] = R[Math.max(0, Math.min(R.length - 1, k))];
    }
  }
  const radial = (cx, cy, n) => (x, y) => Math.floor(Math.atan2(x - cx, y - cy) * n) !== Math.floor(Math.atan2(x + 1 - cx, y - cy) * n);
  // 色票：每種材質一條色階，自動配字元
  function mats(def) {
    const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let k = 0; const pal = {}, M = {};
    for (const [name, v] of Object.entries(def)) { const cols = v.length === 1 || v[1] === 1 ? [G.rgb(v[0])] : G.ramp(v[0], v[1], v[2]); let s = ''; for (const c of cols) { const ch = pool[k++]; pal[ch] = c; s += ch; } M[name] = s; }
    return { pal, M };
  }
  // 對稱的工具（中線在 x = 28）
  const mir = p => [56 - p[0], p[1]];
  const sR = (g, y0, y1, hw, c) => spans(g, y0, y1, y => { const w = typeof hw === 'function' ? hw(y) : hw; return [28 - w, 27 + w]; }, c);
  const sE = (g, dx, cy, rx, ry, c, clip) => { ell(g, 28 - dx, cy, rx, ry, c, clip); ell(g, 28 + dx, cy, rx, ry, c, clip); };
  const sT = (g, a, b, c, ch) => { tri(g, a, b, c, ch); tri(g, mir(a), mir(b), mir(c), ch); };
  const sP = (g, pts, r0, r1, c) => { path(g, pts, r0, r1, c); path(g, pts.map(mir), r0, r1, c); };
  const sL = (g, x0, y0, x1, y1, c, th) => { line(g, x0, y0, x1, y1, c, th); line(g, 55 - x0 - (th || 1) + 1, y0, 55 - x1 - (th || 1) + 1, y1, c, th); };
  // 眼睛：左眼照畫，右眼左右翻；反光點兩眼都在同一側
  function eyes(g, rows, x, y, map, hi) {
    const w = Math.max(...rows.map(r => r.length)); stamp(g, x, y, rows, map);
    const x2 = 56 - x - w; stamp(g, x2, y, rows.map(r => r.padEnd(w, '.').split('').reverse().join('')), map);
    for (const [dx, dy] of hi || []) { set(g, x + dx, y + dy, map.w); set(g, x2 + dx, y + dy, map.w); }
  }
  const EYE = {
    anime: { rows: ['EEEEEE', 'EiiiiE', 'EiIIiE', 'EIJJIE', 'EIJJIE', '.EEEE.'], hi: [[1, 1], [2, 1], [1, 2], [4, 4]] },
    big: { rows: ['.EEEEEE', 'EEiiiiE', 'EiiIIiE', 'EiIIIiE', 'EIIJJIE', 'EIJJJIE', '.EEEEE.'], hi: [[2, 1], [3, 1], [2, 2], [5, 5]] },
    sharp: { rows: ['EEEEEEE', '.EiiIJE', '..EIJE.', '...EE..'], hi: [[3, 1]] },
    serene: { rows: ['.EEEEE', 'EEiIJE', '.EEEE.'], hi: [] },
    glow: { rows: ['IJJJI', '.III.'], hi: [] }
  };
  function render(g, pal) {
    const W = g[0].length, H = g.length, c = document.createElement('canvas'); c.width = W; c.height = H; const x2 = c.getContext('2d'), im = x2.createImageData(W, H);
    const put = (x, y, v) => { const i = (y * W + x) * 4; im.data[i] = v[0]; im.data[i + 1] = v[1]; im.data[i + 2] = v[2]; im.data[i + 3] = 255; };
    const op = (x, y) => get(g, x, y) !== '.';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const ch = g[y][x]; if (ch !== '.') put(x, y, pal[ch] || [255, 0, 255]); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (op(x, y)) continue; const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => op(x + dx, y + dy)); if (!n) continue;
      const v = pal[g[y + n[1]][x + n[0]]] || [0, 0, 0]; put(x, y, v.map((q, i) => Math.round(q * 0.25 + [22, 12, 20][i] * 0.75)));
    }
    x2.putImageData(im, 0, 0); c.hd = 2; c.px = im; return c;
  }
  const fm = M => ({ E: M.ink[0], i: M.iris[0], I: M.iris[1], J: M.iris[2], w: M.wht[0], m: M.mouth[0] });
  const legs = (g, y0, y1, x0, w, c) => { for (let y = y0; y <= y1; y++) for (let i = 0; i < w; i++) { set(g, x0 + i, y, c); set(g, 55 - x0 - i, y, c); } };

  // ── 分層：每個部位畫在自己的格子上（各自上色），再照順序、帶位移疊回主格子；走路時腳、手、身體可以分開動 ──
  function lay(g, dx, dy, fn) { const t = blank(g[0].length, g.length); fn(t); for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) if (t[y][x] !== '.') set(g, x + dx, y + dy, t[y][x]); }
  const mirror = g => g.map(r => r.slice().reverse());
  // 會飄的東西（尾巴、緞帶、劍穗）：越靠末端擺越大，而且慢半拍；P.amp 擺幅、P.ph 現在擺到哪、P.pull 往一邊甩
  const flow = (P, pts, q) => !P.amp && !P.pull ? pts : pts.map((p, i) => { const k = i / (pts.length - 1), a = (P.amp || 0) * (q || 1); return [p[0] + (a * Math.sin((P.ph || 0) - k * 2) + (P.pull || 0) * (q || 1)) * k, p[1] + a * 0.35 * Math.cos((P.ph || 0) - k * 2) * k]; });
  // 腳：上端留在身體底下，只有腳掌往前往後（P.sh）；不然整條平移（舊的影格）
  const layL = (g, P, dx, dy, fn) => { if (!P.sh) return lay(g, dx, dy, fn); const t = blank(g[0].length, g.length); fn(t); for (let y = 0; y < g.length; y++) { const o = Math.round(dx * Math.max(0, Math.min(1, (y - 57) / 8))); for (let x = 0; x < g[0].length; x++) if (t[y][x] !== '.') set(g, x + o, y + Math.round(dy), t[y][x]); } };
  const shear = (t, y0, y1, dx) => { if (dx) for (let y = y0; y <= y1; y++) { const o = Math.round(dx * (y - y0) / (y1 - y0)), r = t[y].slice(); for (let x = 0; x < W; x++) t[y][x] = r[x - o] || '.'; } };
  const SHUT = ['.......', '.......', '.......', 'EEEEEEE', '.EEEEE.'], OUCH = ['EE.....', '..EEE..', '....EEE', '..EEE..', 'EE.....'];
  // 影格：0 站、1 跨步、2 經過、3 另一腳跨步、4 攻擊（打出去），5 起手、6 收勢
  // 揮棍／揮劍的三格（兩個主角共用；右手從身體內側往外側揮：起手時手在身體另一側，收勢時甩到握棍那一側）：hand 是握棍那隻手的位置（fb 正面、bk 背面、sd 側面，2 倍密度格子座標），tw 是身體跟著扭的方向（fb、bk 畫面左右；sd 頭往前傾）
  const POSE = [
    // 走路（影格 1～3）：頭和上半身完全不動（不下沉、不左右偏、側面不前傾），只有兩腳交錯、手小小地前後擺
    //   （2026-12-26 參考《逸劍風雲訣》：全身跟著步伐晃，角色又在畫面正中間，看起來像整個畫面在震）
    { bob: 0, leg: [0, 0], arm: [0, 0], near: 0, far: 0, nearY: 0, farY: 0, armX: 0, swing: 0 },
    { bob: 0, leg: [-3, 0], arm: [1, -2], near: -3, far: 3, nearY: 0, farY: 0, armX: 1, swing: 2 },
    { bob: 0, leg: [0, 0], arm: [0, 0], near: 0, far: 0, nearY: -2, farY: 0, armX: 0, swing: 0 },
    { bob: 0, leg: [0, -3], arm: [-2, 1], near: 3, far: -3, nearY: 0, farY: 0, armX: -1, swing: -2 },
    { bob: 1, leg: [0, 0], arm: [0, 1], near: -3, far: 2, nearY: 0, farY: 0, armX: -1, atk: true, legX: [-1, 1], tw: { fb: 0, bk: 0, sd: -1 }, hand: { fb: [19, 54], bk: [41, 40], sd: [17, 47] } },
    { bob: 0, leg: [0, 0], arm: [0, -1], near: -1, far: 1, nearY: 0, farY: 0, armX: 1, atk: true, legX: [-1, 1], tw: { fb: 1, bk: -1, sd: 1 }, hand: { fb: [37, 51], bk: [13, 42], sd: [19, 39] }, under: true },
    { bob: 1, leg: [0, 0], arm: [0, 1], near: -4, far: 3, nearY: 0, farY: 0, armX: -1, atk: true, legX: [-1, 1], tw: { fb: -1, bk: 1, sd: -1 }, hand: { fb: [9, 50], bk: [47, 45], sd: [19, 52] } },
    // 推東西：兩手往前頂、身體往前傾，兩格輪流踏步（影格 7、8）；push 是兩隻手的位置（側面：[前面那隻, 後面那隻]）
    { bob: 1, leg: [-1, 0], arm: [0, 0], near: -2, far: 4, nearY: 0, farY: 0, armX: 0, tw: { fb: 0, bk: 0, sd: -2 }, push: { fb: [[21, 46], [35, 46]], bk: [[17, 38], [39, 38]], sd: [[10, 45], [12, 43]] } },
    { bob: 1, leg: [0, -1], arm: [0, 0], near: 1, far: 1, nearY: -1, farY: 0, armX: 0, tw: { fb: 0, bk: 0, sd: -2 }, push: { fb: [[21, 45], [35, 45]], bk: [[17, 37], [39, 37]], sd: [[11, 45], [13, 43]] } }
  ];

  // ═════════════ 孫悟空：人的臉（2026-12-24 定案：設計稿 B「小猴耳少年」＋F 的紅眼線），金箍、小猴耳、尾巴，紅色短衫，綁腿布鞋 ═════════════
  // 深棕刺刺短髮、金色眼睛（火眼金睛）、往中間壓的眉毛、歪嘴笑露虎牙；眼尾和臉頰各一筆紅（像戲曲臉譜）；手臂露出皮膚戴金色護腕
  const mkM = () => mats({ fur: ['#8a5228', 6, 0.5], hair: ['#4a2a18', 5, 0.46], face: ['#f2c49a', 4, 0.26], gold: ['#e8b838', 4, 0.42], vest: ['#c42e26', 5, 0.42], sash: ['#e8b838', 3, 0.36], shorts: ['#e8862c', 4, 0.36], stripe: ['#3a1e10', 1], iris: ['#e8a018', 3, 0.42], ink: ['#1e0e08', 1], wht: ['#ffffff', 1], mouth: ['#5a1a10', 1], tooth: ['#fffaf0', 1], blush: ['#f29a82', 1], red: ['#d0302a', 1], wrap: ['#e6dcc6', 3, 0.22], shoe: ['#4a2e1e', 3, 0.3] });
  const stripes = (t, M) => { for (let y = 52; y <= 59; y++) for (let x = 0; x < W; x++) if (M.shorts.includes(get(t, x, y)) && (x * 2 + y * 3) % 9 < 2) set(t, x, y, M.stripe[0]); };
  // 金箍：沿著頭頂弧線的一圈金帶（只畫在已經有東西的格子上）
  function mBand(g, M, cy, x0, x1, cx) { for (let x = x0; x <= x1; x++) { const y = Math.round(cy + ((x + 0.5 - cx) / 15) ** 2 * 3); if (get(g, x, y) === '.') continue; set(g, x, y, M.gold[3]); set(g, x, y + 1, M.gold[1]); } }
  // 瀏海：正面 x = 14..41 時頭髮往下蓋到第幾列（刺刺的，左右對稱）
  const BANG = [7, 6, 4, 2, 3, 5, 3, 1, 2, 4, 2, 0, 2, 4], bang = x => 15 + BANG[Math.max(0, Math.min(13, (x < 28 ? x : 55 - x) - 14))];
  // 握棍的手臂：從肩膀 sh 伸到手 hand，手腕戴護腕
  function reach(t, M, sh, hand, k) {
    const [hx, hy] = hand, d = Math.hypot(hx - sh[0], hy - sh[1]) || 1, ux = (sh[0] - hx) / d, uy = (sh[1] - hy) / d;
    path(t, [sh, [hx + ux * 2, hy + uy * 2]], 3.2, 2.6, '8'); tone(t, '8', M.face, 3);
    const wx = hx + ux * 3.6, wy = hy + uy * 3.6;
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (M.face.includes(get(t, x, y))) { const q = Math.hypot(x + 0.5 - wx, y + 0.5 - wy); if (q < 2.9) set(t, x, y, M.gold[(x + 0.5 - wx) * uy - (y + 0.5 - wy) * ux > 0 ? 1 : 2]); }
    ell(t, hx, hy, 2.9, 2.6, '9'); tone(t, '9', M.face, k);
  }
  // 正面／背面的一隻手：cx 是手臂中心；hand 是揮棍時握棍的手的位置
  function mArm(t, M, cx, hand, back) {
    const s = cx < 28 ? -1 : 1;
    if (hand) reach(t, M, [cx, 44], hand, back ? 1 : 2);
    else {
      ell(t, cx, 47, 3.4, 6, '8'); tone(t, '8', M.face, 2); ell(t, cx + s * -0.5, 53.5, 3, 2.6, '9'); tone(t, '9', M.face, back ? 1 : 2);
      for (let x = 0; x < W; x++) for (const y of [50, 51]) if (M.face.includes(get(t, x, y)) && Math.abs(x + 0.5 - cx) < 4) set(t, x, y, M.gold[y === 50 ? 2 : 1]); // 護腕
    }
    ell(t, cx, 43, 4, 3.6, 'v'); tone(t, 'v', M.vest, 3);
    for (let x = 0; x < W; x++) for (const y of [46, 47]) if (M.vest.includes(get(t, x, y))) set(t, x, y, M.gold[y === 46 ? 2 : 1]);
  }
  // 腳：綁腿（斜斜的布紋）＋布鞋
  function mLeg(t, M, x0, x1, fx, fr, sole, k) {
    spans(t, 58, 66, () => [x0, x1], '1'); tone(t, '1', M.wrap, k); for (let y = 59; y <= 65; y += 2) for (let x = x0; x <= x1; x++) if (M.wrap.includes(get(t, x, y)) && (x + y) % 3 === 0) set(t, x, y, M.wrap[0]);
    ell(t, fx, sole, fr, 2.6, '2'); tone(t, '2', M.shoe, k - 1);
  }
  function monkeyFB(back, P) {
    const { pal, M } = mkM(), g = blank(), b = P.bob, tw = P.tw ? P.tw[back ? 'bk' : 'fb'] : 0, hw = P.hw ? P.hw[back ? 'bk' : 'fb'] : tw, hand = P.hand && P.hand[back ? 'bk' : 'fb'];
    // 揮棍：用右手（正面在畫面左邊、背面在畫面右邊）；起手時背面那隻手橫到身體前面（從背後只看得到手）
    const ai = back ? 1 : 0, CX = [15.5, 40.5], hold = () => lay(g, tw, b, t => mArm(t, M, CX[ai], hand, back)), idle = () => lay(g, tw, b + P.arm[1 - ai], t => mArm(t, M, CX[1 - ai], null, back));
    if (!back) lay(g, tw, b, t => { path(t, flow(P, [[38, 56], [46, 58], [50, 52], [49, 45], [45, 43], [43, 46]]), 2, 1.3, '@'); tone(t, '@', M.fur.slice(1, 5)); });
    [[19, 21.5], [30, 34.5]].forEach(([x0, fx], i) => layL(g, P, P.legX ? P.legX[i] : 0, P.leg[i], t => mLeg(t, M, x0, x0 + 6, fx, 5, 68, back ? 2 : 3)));
    if (hand && back && P.under) hold();
    lay(g, tw, b, t => {
      sR(t, 52, 59, y => 10.5 - (y - 52) * 0.15, (x, y) => y >= 58 && Math.abs(x - 27.5) < 2 ? '.' : '3'); tone(t, '3', M.shorts, 2); stripes(t, M);
      ell(t, 28, 47, 11, 9, '4'); tone(t, '4', M.vest, 2);
      if (!back) {
        sL(t, 22, 39, 28, 47, M.gold[3], 1); sL(t, 23, 39, 28, 48, M.gold[1], 1); ell(t, 28, 39.5, 3.4, 1.6, M.face[1]);
        for (const [x, y] of [[21, 44], [24, 50], [33, 44], [31, 50], [19, 49], [36, 49]]) { set(t, x, y, M.gold[2]); set(t, x + 1, y, M.gold[1]); set(t, x, y - 1, M.gold[1]); }
        for (const y of [46, 49]) { set(t, 27, y, M.gold[3]); set(t, 28, y, M.gold[2]); }
      } else { sL(t, 27, 40, 27, 51, M.gold[1]); for (const [x, y] of [[22, 45], [33, 45], [27, 49]]) { set(t, x, y, M.gold[2]); set(t, x + 1, y, M.gold[1]); } }
      sR(t, 52, 54, 10.8, '6'); tone(t, '6', M.sash);
      if (!back) { ell(t, 20, 55, 2.4, 2, '7'); path(t, flow(P, [[19, 56], [17, 61]], 0.6), 1.1, 0.8, '7'); path(t, flow(P, [[21, 56], [21, 62]], 0.6), 1.1, 0.8, '7'); } else ell(t, 28, 53, 3, 2.2, '7');
      tone(t, '7', M.sash, 2);
    });
    if (hand) { idle(); if (!(back && P.under)) hold(); }
    else if (P.push) { const ph = P.push[back ? 'bk' : 'fb']; lay(g, 0, b, t => mArm(t, M, 15.5, ph[0], back)); lay(g, 0, b, t => mArm(t, M, 40.5, ph[1], back)); }
    else { lay(g, tw, b + P.arm[0], t => mArm(t, M, 15.5, null, back)); lay(g, tw, b + P.arm[1], t => mArm(t, M, 40.5, null, back)); }
    lay(g, hw, b, t => {
      sE(t, 17.5, 23, 4, 4.6, '0'); tone(t, '0', M.hair, 3); if (!back) sE(t, 17.4, 23.4, 2.2, 2.8, M.face[1]); // 小猴耳
      ell(t, 28, 21, 16, 15, '#');
      for (const s of [[[22, 8], [19, 0], [27, 6]], [[27, 6], [30, -1], [33, 6]], [[33, 8], [38, 1], [37, 10]], [[13, 19], [9, 25], [15, 25]], [[43, 19], [47, 25], [41, 25]]]) tri(t, ...s, '#');
      if (back) for (const s of [[[20, 33], [24, 39], [28, 33]], [[28, 33], [32, 39], [36, 33]]]) tri(t, ...s, '#');
      else { ell(t, 28, 25.5, 11.8, 10.2, '$'); for (let x = 14; x <= 41; x++) { const d = bang(x); for (let y = 5; y <= d; y++) if (get(t, x, y) === '$') set(t, x, y, '#'); } }
      tone(t, '#', M.hair, 3, { strand: radial(28, 2, back ? 11 : 10), shine: (x, y) => { const d = Math.hypot(x - 28, (y - 21) * 1.05); return d > 12.6 && d < 14.8 && y < 13 && x < 34; } });
      if (!back) {
        tone(t, '$', M.face, 2);
        const F = fm(M), bc = M.hair[0];
        path(t, [[18, 18.2], [22, 17.6], [25.5, 19.4]], 1.1, 1, bc); path(t, [[38, 18.2], [34, 17.6], [30.5, 19.4]], 1.1, 1, bc);
        eyes(t, P.ouch ? OUCH : P.blink ? SHUT : ['EEEEEEE', 'EwiIIJE', 'EiIIJJE', '.EIJJE.', '..EEE..'], 18, 20, F, []); if (P.shout) { sR(t, 31, 33, 2.4, M.mouth[0]); sR(t, 31, 31, 1.6, M.tooth[0]); }
        for (const [x, y] of [[17, 20], [16, 21], [17, 26], [18, 26], [19, 27]]) { set(t, x, y, M.red[0]); set(t, 55 - x, y, M.red[0]); } // 紅眼尾、臉頰紋
        set(t, 27, 28, M.face[0]); set(t, 28, 28, M.face[1]);
        for (let x = 25; x <= 30; x++) set(t, x, 31, M.mouth[0]); set(t, 24, 30, M.mouth[0]); set(t, 31, 30, M.mouth[0]); set(t, 32, 29, M.mouth[0]); set(t, 29, 32, M.tooth[0]);
        for (const x of [18, 19, 20, 35, 36, 37]) set(t, x, 28, M.blush[0]);
      }
      mBand(t, M, back ? 13 : 12, 12, 43, 28); if (!back) for (const sx of [1, -1]) { const cx = 28 - sx * 15.2; ell(t, cx, 15.5, 1.8, 1.8, M.gold[2]); set(t, cx, 15, M.gold[0]); }
    });
    if (back) lay(g, tw, b, t => { path(t, flow(P, [[30, 56], [35, 54], [37, 48], [35, 43], [32, 44]]), 2, 1.3, '@'); tone(t, '@', M.fur.slice(1, 5)); });
    return { g, pal };
  }
  function monkeyS(P) { // 面向左
    const { pal, M } = mkM(), g = blank(), b = P.bob;
    const bx = P.bx || 0, sw = P.swing, sh = s => [28 + s, 53.5 - Math.abs(s) * 0.3];
    lay(g, bx, b, t => { path(t, flow(P, [[34, 55], [42, 58], [47, 53], [47, 46], [43, 43], [41, 46]]), 2, 1.3, '@'); tone(t, '@', M.fur.slice(1, 5)); });
    layL(g, P, P.far, P.farY, t => mLeg(t, M, 28, 33, 26, 6, 68.4, 2));
    layL(g, P, P.near, P.nearY, t => mLeg(t, M, 23, 28, 21, 6, 68.4, 3));
    const push = P.push && P.push.sd;
    if (push) lay(g, 0, b, t => reach(t, M, [31, 44], push[1], 1));
    else if (sw != null) lay(g, bx, b, t => reach(t, M, [30, 45], sh(-sw), 1)); // 走路：後面那隻手反方向甩，甩出身體外才看得到 // 推東西：後面那隻手畫在身體後面，只露出往前伸的手
    lay(g, bx, b, t => {
      spans(t, 52, 59, y => [20 - (y - 52) * 0.15, 36 + (y - 52) * 0.1], '3'); tone(t, '3', M.shorts, 2); stripes(t, M);
      ell(t, 28, 47, 9.5, 9, '4'); tone(t, '4', M.vest, 2);
      line(t, 24, 39, 20, 46, M.gold[2], 1); for (const [x, y] of [[23, 48], [27, 44], [31, 50]]) { set(t, x, y, M.gold[2]); set(t, x + 1, y, M.gold[1]); }
      spans(t, 52, 54, () => [19, 37], '6'); tone(t, '6', M.sash); path(t, flow(P, [[37, 54], [40, 60]], 0.7), 1.2, 0.8, M.sash[1]);
    });
    const hand = (P.hand && P.hand.sd) || (push && push[0]), lean = P.tw ? P.tw.sd : 0; // 揮棍時頭往前傾（起手時往後仰）；推東西時也往前傾
    const arm = () => lay(g, hand ? 0 : sw != null ? bx : P.armX, b, t => {
      if (hand) reach(t, M, [28, 45], hand, 2);
      else if (sw != null) reach(t, M, [28, 45], sh(sw), 3);
      else { ell(t, 28, 47.5, 3.4, 6, '8'); tone(t, '8', M.face, 3); ell(t, 27, 54, 3, 2.6, '9'); tone(t, '9', M.face); }
      ell(t, 28, 43.5, 4, 3.6, 'v'); tone(t, 'v', M.vest, 3); for (let x = 23; x <= 33; x++) if (M.vest.includes(get(t, x, 47))) set(t, x, 47, M.gold[1]);
    });
    if (!hand) arm();
    lay(g, lean, b, t => {
      ell(t, 38, 23, 4, 4.8, '0'); tone(t, '0', M.hair, 3); ell(t, 38, 23.2, 2.2, 2.8, M.face[1]); // 小猴耳
      ell(t, 29.5, 21, 15.5, 15, '#');
      for (const s of [[[24, 7], [21, 0], [30, 5]], [[30, 5], [35, -1], [37, 7]], [[42, 12], [50, 10], [44, 19]], [[43, 20], [50, 24], [42, 27]]]) tri(t, ...s, '#');
      ell(t, 22.5, 25.5, 9, 10, '$', x => x <= 30); set(t, 13, 27, '$');
      for (let x = 10; x <= 32; x++) { const d = bang(Math.min(27, 14 + Math.floor((x - 10) * 0.62))); for (let y = 5; y <= d; y++) if (get(t, x, y) === '$') set(t, x, y, '#'); }
      path(t, [[28.6, 16], [28, 22], [28.4, 25]], 1.8, 0.9, '#'); // 鬢角
      tone(t, '#', M.hair, 3, { strand: radial(31, 2, 10), shine: (x, y) => { const d = Math.hypot(x - 29.5, (y - 21) * 1.05); return d > 12.6 && d < 14.8 && y < 13 && x < 34; } });
      tone(t, '$', M.face, 2);
      path(t, [[14, 18.4], [18, 17.6], [21.5, 19.2]], 1.1, 1, M.hair[0]);
      stamp(t, 14, 20, P.ouch ? OUCH.map(r => r.slice(0, 6)) : P.blink ? ['......', '......', '......', 'EEEEEE', '.EEEE.'] : ['EEEEEE', 'EwiIJE', 'EiIJJE', '.EJJE.', '..EE..'], fm(M)); if (P.shout) { ell(t, 15.5, 32.5, 2.4, 1.8, M.mouth[0]); set(t, 14, 31, M.tooth[0]); set(t, 15, 31, M.tooth[0]); }
      for (const [x, y] of [[20, 20], [21, 21], [19, 26], [20, 27]]) set(t, x, y, M.red[0]);
      for (let x = 13; x <= 17; x++) set(t, x, 31, M.mouth[0]); set(t, 18, 30, M.mouth[0]); set(t, 15, 32, M.tooth[0]);
      for (const x of [19, 20, 21]) set(t, x, 28, M.blush[0]);
      for (let x = 12; x <= 45; x++) { const y = Math.round(12 + ((x + 0.5 - 31) / 15) ** 2 * 3); if (get(t, x, y) === '.' || M.face.includes(get(t, x, y + 1))) continue; set(t, x, y, M.gold[3]); set(t, x, y + 1, M.gold[1]); }
      ell(t, 15, 15.5, 1.8, 1.8, M.gold[2]); set(t, 15, 15, M.gold[0]);
    });
    if (hand) arm(); // 握棍的手畫在頭前面（起手時手舉到下巴旁邊）
    return { g, pal };
  }

  // ═════════════ 小龍女：藍色雙丸子頭、小龍角＋白衣藍交領、背劍 ═════════════
  const mkG = () => mats({ skin: ['#f6cfae', 4, 0.26], ink: ['#26141e', 1], wht: ['#ffffff', 1], mouth: ['#8a2c34', 1], blush: ['#f5a0a8', 1],
    hair: ['#3a4ea8', 5, 0.42], horn: ['#ffe2b8', 3, 0.3], iris: ['#3a7ae0', 3, 0.45], top: ['#f6f7fb', 4, 0.2], col: ['#4a9ae8', 3, 0.36], skirt: ['#4a9ae8', 4, 0.38],
    sash: ['#f08aa8', 3, 0.35], shoe: ['#46568a', 3, 0.3], wood: ['#7a4a2a', 2, 0.3], gold: ['#e8c050', 3, 0.3], tas: ['#c8283c', 2, 0.3], sheath: ['#2e4a8a', 3, 0.35] });
  const CUT = k => 17 + [6, 4, 2, 3, 4, 2, 1, 2, 3, 1, 0, 1, 2, 0][Math.max(0, Math.min(13, k - 14))];
  const hem = (t, M) => { for (let y = 59; y <= 62; y++) for (let x = 0; x < W; x++) if (M.skirt.includes(get(t, x, y))) set(t, x, y, M.col[0]); };
  const clouds = (t, M) => { for (const [x, y] of [[19, 58], [25, 59], [31, 58], [36, 59]]) { set(t, x, y, M.top[2]); set(t, x + 1, y, M.top[3]); set(t, x + 1, y - 1, M.top[2]); } };
  const dHorn = (g, base, tip, br) => { path(g, [base, [(base[0] + tip[0]) / 2 + (tip[0] - base[0]) * 0.2, (base[1] + tip[1]) / 2 + 0.6], tip], 1.9, 0.7, 'h'); path(g, [[base[0] + (tip[0] - base[0]) * 0.45, base[1] + (tip[1] - base[1]) * 0.45], br], 1.1, 0.6, 'h'); };
  const hairTone = (t, M, cx) => tone(t, '#', M.hair, 3, { strand: radial(cx, 3, 10), shine: (x, y) => { const d = Math.hypot(x - cx, (y - 21) * 1.05); return d > 12.6 && d < 14.6 && y < 14 && x < cx + 6; } });
  // 背上的劍（劍柄在畫面右上）；拔出來攻擊時只剩劍鞘
  function sword(t, M, S, drawn, P) {
    if (drawn) return; const q = flow(P || {}, [[S[1][0] + 2, S[1][1]], [S[1][0] + 4, S[1][1] + 4], [S[1][0] + 3, S[1][1] + 8]], 0.8), e = q[2];
    line(t, S[0][0], S[0][1], S[1][0], S[1][1], M.wood[1], 2); line(t, S[0][0] - 2, S[0][1] + 1, S[0][0] + 2, S[0][1] - 3, M.gold[1], 2);
    ell(t, S[1][0] + 1, S[1][1] - 1, 1.5, 1.5, M.gold[2]); path(t, q, 1, 0.8, M.tas[0]); ell(t, e[0], e[1] + 1, 1.2, 1.6, M.tas[1]);
  }
  // 握劍的手臂：白色寬袖從肩膀 sh 伸到手 hand，袖口一圈藍
  function gReach(t, M, sh, hand) {
    const [hx, hy] = hand, d = Math.hypot(hx - sh[0], hy - sh[1]) || 1, ux = (sh[0] - hx) / d, uy = (sh[1] - hy) / d, cx = hx + ux * 3.2, cy = hy + uy * 3.2;
    path(t, [sh, [cx, cy]], 4.2, 3.4, '8'); tone(t, '8', M.top, 2);
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (M.top.includes(get(t, x, y))) { const q = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (q < 3.6 && (x + 0.5 - cx) * ux + (y + 0.5 - cy) * uy < 0.8) set(t, x, y, M.col[q > 2.2 ? 2 : 1]); }
    ell(t, hx, hy, 2.4, 2.2, '9');
  }
  function gArm(t, M, cx, hand, up) {
    const s = cx < 28 ? -1 : 1;
    if (hand) gReach(t, M, [cx, 43], hand);
    else { ell(t, cx, 46, 3.3 * 1.4, 5.6, '8'); tone(t, '8', M.top, 2); for (let x = 0; x < W; x++) for (const y of [50, 51]) if (M.top.includes(get(t, x, y))) set(t, x, y, M.col[y === 50 ? 2 : 1]); ell(t, cx + s * -0.3, 52.2, 2.4, 2.2, '9'); }
    tone(t, '9', M.skin, up ? 1 : 2);
  }
  function girlFB(back, P) {
    const { pal, M } = mkG(), g = blank(), b = P.bob, tw = P.tw ? P.tw[back ? 'bk' : 'fb'] : 0, hw = P.hw ? P.hw[back ? 'bk' : 'fb'] : tw, hand = P.hand && P.hand[back ? 'bk' : 'fb'];
    // 揮劍：跟悟空一樣，正面用畫面左邊那隻手，背面用畫面右邊那隻手
    const ai = back ? 1 : 0, CX = [16, 40], hold = () => lay(g, tw, b, t => gArm(t, M, CX[ai], hand, back)), idle = () => lay(g, tw, b + P.arm[1 - ai], t => gArm(t, M, CX[1 - ai], null, back));
    lay(g, hw, b, t => {
      path(t, flow(P, [[12, 12], [8.5, 17], [9.5, 22]], 0.7), 1.3, 0.8, M.sash[1]); path(t, flow(P, [[44, 12], [47.5, 17], [46.5, 22]], 0.7), 1.3, 0.8, M.sash[1]); sE(t, 14, 7.5, 5.4, 5.2, '#'); hairTone(t, M, 28);
      if (!back) sword(t, M, [[39, 36], [46, 28]], P.atk, P);
    });
    [21, 30].forEach((x0, i) => layL(g, P, P.legX ? P.legX[i] : 0, P.leg[i], t => { spans(t, 59, 66, () => [x0, x0 + 4], '1'); tone(t, '1', M.skin, back ? 1 : 2); ell(t, i ? 33.5 : 22.5, 68.2, 4.6, 2.6, '2'); tone(t, '2', M.shoe); }));
    if (hand && back && P.under) hold();
    lay(g, tw, b, t => {
      sR(t, 51, 62, y => 8.5 + (y - 51) * 0.5, '3'); tone(t, '3', M.skirt, 2); hem(t, M); clouds(t, M); shear(t, 52, 62, P.skirt);
      ell(t, 28, 45.5, 9.6, 8, '4'); tone(t, '4', M.top, 2);
      if (!back) { sL(t, 22, 38, 28, 46, M.col[1], 2); sR(t, 50, 52, 10, '6'); tone(t, '6', M.sash); path(t, flow(P, [[24, 53], [22, 62]], 0.8), 1.1, 0.7, M.sash[1]); path(t, flow(P, [[26, 53], [27, 61]], 0.8), 1, 0.7, M.sash[2]); }
      else {
        sR(t, 37, 39, 5, M.col[1]); sR(t, 50, 52, 10, '6'); tone(t, '6', M.sash);
        sE(t, 2.6, 51, 2.4, 1.9, '7'); ell(t, 28, 51, 1.4, 1.4, '7'); path(t, flow(P, [[27, 52], [25, 61]], 0.8), 1.1, 0.7, '7'); path(t, flow(P, [[29, 52], [31, 61]], 0.8), 1.1, 0.7, '7'); tone(t, '7', M.sash, 2);
      }
    });
    if (hand) { idle(); if (!(back && P.under)) hold(); }
    else if (P.push) { const ph = P.push[back ? 'bk' : 'fb']; lay(g, 0, b, t => gArm(t, M, 16, ph[0], back)); lay(g, 0, b, t => gArm(t, M, 40, ph[1], back)); }
    else { lay(g, tw, b + P.arm[0], t => gArm(t, M, 16, null, false)); lay(g, tw, b + P.arm[1], t => gArm(t, M, 40, null, true)); }
    if (back) lay(g, tw, b, t => { // 背上的劍鞘＋劍柄
      line(t, 18, 54, 38, 37, M.sheath[1], 3); line(t, 18, 55, 38, 38, M.sheath[0], 1); set(t, 18, 55, M.gold[1]); set(t, 19, 55, M.gold[1]);
      sword(t, M, [[39, 36], [46, 28]], P.atk, P);
    });
    lay(g, hw, b, t => {
      ell(t, 28, 21, 16, 15, '#');
      if (!back) { ell(t, 28, 25.5, 11.8, 10.2, '$'); for (let x = 14; x <= 41; x++) { const d = CUT(x < 28 ? x : 55 - x); for (let y = 6; y <= d; y++) if (get(t, x, y) === '$') set(t, x, y, '#'); } sP(t, [[17, 18], [15.5, 27], [16.5, 34]], 1.8, 1, '#'); }
      hairTone(t, M, 28); tone(t, '$', M.skin, 2);
      if (!back) {
        const F = { E: M.ink[0], i: M.iris[0], I: M.iris[1], J: M.iris[2], w: M.wht[0] };
        if (P.ouch || P.blink) eyes(t, P.ouch ? OUCH : SHUT, 18, 22, F, []); else { eyes(t, EYE.big.rows, 18, 21, F, EYE.big.hi); for (const [x, y] of [[17, 21], [38, 21], [17, 22], [38, 22]]) set(t, x, y, M.ink[0]); } if (P.shout) sR(t, 31, 33, 1.6, M.mouth[0]);
        set(t, 27, 28, M.skin[1]); for (const [x, y] of [[26, 31], [27, 32], [28, 32], [29, 31]]) set(t, x, y, M.mouth[0]);
        for (const x of [17, 18, 19, 36, 37, 38]) set(t, x, 29, M.blush[0]);
      }
      dHorn(t, [22.5, 8], [19.5, 1.5], [24.5, 2.5]); dHorn(t, [33.5, 8], [36.5, 1.5], [31.5, 2.5]); tone(t, 'h', M.horn, 1);
      for (const x of [19.5, 36.5]) { ell(t, x, 11, 1.8, 1.5, M.sash[2]); set(t, x - 1, 10, M.sash[2]); }
    });
    return { g, pal };
  }
  function girlS(P) { // 面向左
    const { pal, M } = mkG(), g = blank(), b = P.bob, push = P.push && P.push.sd, hand = (P.hand && P.hand.sd) || (push && push[0]), lean = P.tw ? P.tw.sd : 0;
    const bx = P.bx || 0, sw = P.swing, sh = s => [27 + s, 52.2 - Math.abs(s) * 0.3];
    lay(g, lean, b, t => { path(t, flow(P, [[40, 10], [45, 15], [45, 21]], 0.8), 1.3, 0.8, M.sash[1]); ell(t, 36, 6.5, 5.6, 5.2, '#'); hairTone(t, M, 30); sword(t, M, [[36, 38], [44, 29]], P.atk, P); });
    layL(g, P, P.far, P.farY, t => { spans(t, 59, 66, () => [28, 32], '!'); tone(t, '!', M.skin, 1); ell(t, 27, 68.4, 5.2, 2.4, '2'); tone(t, '2', M.shoe, 1); });
    layL(g, P, P.near, P.nearY, t => { spans(t, 59, 66, () => [22, 26], '1'); tone(t, '1', M.skin, 2); ell(t, 21, 68.4, 5.2, 2.4, '2'); tone(t, '2', M.shoe); });
    if (push) lay(g, 0, b, t => { gReach(t, M, [30, 43], push[1]); tone(t, '9', M.skin, 1); });
    else if (sw != null) lay(g, bx, b, t => { gReach(t, M, [30, 43], sh(-sw)); tone(t, '9', M.skin, 1); }); // 走路：後面那隻手反方向甩 // 推東西：後面那隻手畫在身體後面
    lay(g, bx, b, t => {
      spans(t, 51, 62, y => [19.5 - (y - 51) * 0.45, 36.5 + (y - 51) * 0.45], '3'); tone(t, '3', M.skirt, 2); hem(t, M); shear(t, 52, 62, P.skirt);
      ell(t, 28, 45.5, 8.4, 8, '4'); tone(t, '4', M.top, 2);
      line(t, 24, 38, 20, 45, M.col[1], 2); spans(t, 50, 52, () => [19, 37], '6'); tone(t, '6', M.sash); path(t, flow(P, [[36, 52], [40, 61]], 0.8), 1.1, 0.7, M.sash[1]);
    });
    const arm = () => lay(g, hand ? 0 : sw != null ? bx : P.armX, b, t => {
      if (hand) gReach(t, M, [27, 44], hand);
      else if (sw != null) gReach(t, M, [27, 44], sh(sw));
      else { ell(t, 28, 46, 3.2 * 1.4, 5.6, '8'); tone(t, '8', M.top, 2); for (let x = 0; x < W; x++) for (const y of [50, 51]) if (M.top.includes(get(t, x, y))) set(t, x, y, M.col[y === 50 ? 2 : 1]); ell(t, 27.5, 52.2, 2.4, 2.2, '9'); }
      tone(t, '9', M.skin);
    });
    if (!hand) arm();
    lay(g, lean, b, t => {
      ell(t, 29.5, 21, 15.5, 15, '#'); ell(t, 22.5, 25.5, 9, 10, '$', x => x <= 30); set(t, 13, 27, '$');
      for (let x = 10; x <= 32; x++) { const d = CUT(Math.min(27, 14 + Math.floor((x - 10) * 0.62))); for (let y = 6; y <= d; y++) if (get(t, x, y) === '$') set(t, x, y, '#'); }
      hairTone(t, M, 30); tone(t, '$', M.skin, 2);
      const F = { E: M.ink[0], i: M.iris[0], I: M.iris[1], J: M.iris[2], w: M.wht[0] };
      if (P.ouch || P.blink) stamp(t, 14, 22, P.ouch ? OUCH.map(r => r.slice(0, 6)) : ['......', '......', '......', 'EEEEEE', '.EEEE.'], F); else { stamp(t, 15, 21, ['.EEEE', 'EEiiE', 'EiiIE', 'EiIJE', 'EIJJE', 'EIJJE', '.EEE.'], F); set(t, 16, 22, M.wht[0]); set(t, 16, 23, M.wht[0]); set(t, 14, 21, M.ink[0]); } if (P.shout) ell(t, 16, 32.5, 1.8, 1.6, M.mouth[0]);
      for (const [x, y] of [[14, 31], [15, 32], [16, 32], [17, 31]]) set(t, x, y, M.mouth[0]);
      for (const x of [20, 21, 22]) set(t, x, 29, M.blush[0]);
      dHorn(t, [31, 7], [34, 0.5], [29, 1.5]); dHorn(t, [25.5, 8], [23, 2], [27.5, 2.5]); tone(t, 'h', M.horn, 1);
      ell(t, 36, 11.5, 1.8, 1.5, M.sash[2]); set(t, 35, 10.5, M.sash[2]);
    });
    if (hand) arm(); // 握劍的手畫在頭前面
    return { g, pal };
  }

  // spr.hero[角色][方向 0下 1上 2左 3右][影格 0站 1跨步 2經過 3另一腳跨步 4攻擊 5起手 6收勢]；右邊是左邊翻過來
  const R = o => render(o.g, o.pal), RM = o => render(mirror(o.g), o.pal);
  const VIEWS = [[p => monkeyFB(false, p), p => monkeyFB(true, p), monkeyS], [p => girlFB(false, p), p => girlFB(true, p), girlS]];
  const build = PS => VIEWS.map(([d, u, l]) => [PS.map(p => R(d(p))), PS.map(p => R(u(p))), PS.map(p => R(l(p))), PS.map(p => RM(l(p)))]);
  G.spr.hero = build(POSE);
  // 揮棍／揮劍時握武器的手在哪裡（相對腳底中心的畫面座標）：heroHand[方向][影格 4~6]，給畫棍子用
  G.spr.heroHand = [0, 1, 2, 3].map(d => POSE.map(p => {
    if (!p.hand) return null; const [hx, hy] = p.hand[d === 0 ? 'fb' : d === 1 ? 'bk' : 'sd'], dx = d < 2 ? p.tw[d ? 'bk' : 'fb'] : 0, wx = (hx + dx) / 2 - 14, wy = (hy + p.bob) / 2 - 35;
    return [d === 3 ? -wx : wx, wy];
  }));
  G.spr.heroAnchor = [14, 35];

  // ═════════════ 主角的動作（同一套畫法、同一個造型，多畫中間的姿勢）═════════════
  const T2 = Math.PI * 2, mix = (a, b, k) => a == null || b == null ? (k < 0.5 ? a : b) : typeof a === 'number' ? a + (b - a) * k : Array.isArray(a) ? a.map((v, i) => mix(v, b[i], k)) : typeof a === 'object' ? Object.fromEntries(Object.keys(a).map(q => [q, mix(a[q], b[q], k)])) : k < 0.5 ? a : b;
  const REST = { sh: 1, bob: 0, leg: [0, 0], legX: [0, 0], arm: [0, 0], near: 0, far: 0, nearY: 0, farY: 0, armX: 0, tw: { fb: 0, bk: 0, sd: 0 }, bx: 0, amp: 2.4, ph: 0, pull: 0, skirt: 0 };
  // 揮武器的三個關鍵姿勢：蹲低往回拉 → 打出去 → 甩到底；中間的格子用內插補出來
  const KW = Object.assign({}, REST, { atk: true, bob: 2, legX: [-2, 2], near: -1, far: 3, arm: [0, -1], bx: 1, tw: { fb: 2, bk: -2, sd: 2 }, hand: { fb: [38, 49], bk: [12, 41], sd: [21, 36] }, pull: -2.5, skirt: -1, go: -2 }),
    KH = Object.assign({}, REST, { atk: true, bob: 1, legX: [-3, 2], near: -5, far: 4, arm: [0, 1], bx: -1, tw: { fb: -1, bk: 1, sd: -2 }, hand: { fb: [20, 56], bk: [40, 38], sd: [12, 46] }, pull: 3.5, skirt: 1, go: 5, shout: 1 }),
    KF = Object.assign({}, REST, { atk: true, bob: 3, legX: [-3, 3], near: -6, far: 5, arm: [0, 2], bx: -2, tw: { fb: -2, bk: 2, sd: -3 }, hand: { fb: [7, 49], bk: [49, 45], sd: [18, 54] }, pull: 5, skirt: 2, go: 7, shout: 1 }),
    K0 = Object.assign({}, REST, { atk: true, hand: { fb: [16, 53], bk: [40, 53], sd: [27, 54] }, go: 0 });
  const ATK = [mix(K0, KW, 0.6), KW, mix(KW, KH, 0.4), KH, mix(KH, KF, 0.55), KF, mix(KF, KH, 0.1), mix(KF, K0, 0.5), mix(KF, K0, 0.85)].map((P, i) => Object.assign(P, { under: i < 2, ph: i * 0.5, amp: 1.5, bob: Math.round(P.bob), arm: P.arm.map(Math.round), bx: Math.round(P.bx), atk: true, shout: i > 1 && i < 7 }));
  const stance = (i, n, [legX, near, far], [u0, u1]) => { const a = i / n * T2, j = i % 2; return Object.assign({}, REST, { atk: true, bob: 1, legX, near, far, leg: [u0, u1], nearY: u0, farY: u1, hand: { fb: [18 + j, 54], bk: [40 - j, 44], sd: [14, 48 + j] }, tw: { fb: 0, bk: 0, sd: -1 }, amp: 3.4, ph: a * 2, pull: 2.5, skirt: Math.round(1 + Math.sin(a * 2)) }); };
  const MOVES = {
    // 站著：慢慢呼吸（身體上下 1 點、腳不動），尾巴和緞帶一直輕輕飄，偶爾眨眼、甩一下尾巴
    idle: Array.from({ length: 32 }, (_, i) => { const a = i / 16 * T2, f = i >= 21 && i <= 28; return Object.assign({}, REST, { bob: Math.sin(a) > 0.1 ? 1 : 0, ph: a * (f ? 2 : 1), amp: f ? 4 : 2.6, blink: i === 11 || i === 29, skirt: Math.round(Math.sin(a) * 0.6) }); }),
    // 走路：頭和上半身完全不動，只有腳、手、會飄的東西在動
    walk: Array.from({ length: 8 }, (_, i) => { const a = i / 8 * T2, c = Math.cos(a), s = Math.sin(a), up = v => -Math.round(3.4 * Math.max(0, v)), near = Math.round(5 * c); return Object.assign({}, REST, { leg: [up(s), up(-s)], arm: [Math.round(1.5 * s), -Math.round(1.5 * s)], near, far: -near, nearY: up(s), farY: up(-s), swing: -Math.round(3 * c), ph: a, amp: 2.2, pull: 1, skirt: c * 1.2 }); }),
    atk: ATK,
    // 集氣：蹲穩、武器往前伸，手微微發抖，尾巴和緞帶被氣流往後吹得很開；邊走邊集氣時只有腳在動
    chg: Array.from({ length: 12 }, (_, i) => stance(i, 12, [[-3, 3], -3, 3], [0, 0])),
    chgw: Array.from({ length: 12 }, (_, i) => { const a = i / 12 * T2, c = Math.cos(a), s = Math.sin(a), up = v => -Math.round(3 * Math.max(0, v)); return Object.assign(stance(i, 12, [[-1, 1], Math.round(4 * c), -Math.round(4 * c)], [up(s), up(-s)])); }),
    // 推東西：兩手往前頂、身體往前壓，兩腳慢慢輪流蹬
    push: Array.from({ length: 8 }, (_, i) => { const a = i / 8 * T2, c = Math.cos(a), s = Math.sin(a), up = v => -Math.round(2.6 * Math.max(0, v)), q = s > 0.3 ? 1 : 0, near = Math.round(4 * c); return Object.assign({}, REST, { bob: 1, leg: [up(s), up(-s)], near, far: 1 - near, nearY: up(s), farY: up(-s), tw: { fb: 0, bk: 0, sd: -3 }, push: { fb: [[21, 46 - q], [35, 46 - q]], bk: [[17, 38 - q], [39, 38 - q]], sd: [[10, 45], [12, 43]] }, pull: 1.5, amp: 1.6, ph: a, skirt: 1 }); }),
    // 釣魚：站著，拿釣竿的手往前伸，隨著呼吸一起一伏；上鉤後（pull）整個人往後仰、兩手用力拉
    fish: Array.from({ length: 16 }, (_, i) => { const a = i / 16 * T2, q = Math.sin(a) > 0.1 ? 1 : 0; return Object.assign({}, REST, { atk: true, bob: q, hand: { fb: [18, 53], bk: [40, 45], sd: [14, 49] }, amp: 2.4, ph: a, blink: i === 9 }); }),
    reel: Array.from({ length: 6 }, (_, i) => { const a = i / 6 * T2, q = i % 3 ? 1 : 0; return Object.assign({}, REST, { atk: true, bob: 2, legX: [-3, 3], near: -5, far: 3, hand: { fb: [18, 50 - q], bk: [40, 42 - q], sd: [16, 45 - q] }, tw: { fb: 1, bk: -1, sd: 3 }, bx: 2, amp: 2.6, ph: a, pull: 2, skirt: Math.round(Math.sin(a)), shout: 1 }); }),
    hurt: [0, 1].map(i => Object.assign({}, REST, { bob: i ? 1 : 0, legX: [-2, 2], near: -2, far: 2, arm: [-3, -3], armX: 2, bx: 2, tw: { fb: 1 - i * 2, bk: 1 - i * 2, sd: 4 - i }, ouch: 1, pull: -4, amp: 2, ph: i * 2, skirt: -2, go: -3 }))
  };
  const store = {};
  // 回傳 { im, hand: 握武器的手（相對腳底中心，像素）, go: 往面向的方向踏出去幾點 }
  G.heroMove = function (h, d, name, i) {
    const k = h + '_' + d + name + i; if (store[k]) return store[k]; let P = MOVES[name][i]; if (d < 2 && name === 'walk') P = Object.assign({}, P, { pull: 0 }); const o = VIEWS[h][Math.min(d, 2)](P), r = store[k] = { im: d === 3 ? RM(o) : R(o), go: P.go || 0 };
    if (P.hand) { const [x, y] = P.hand[d === 0 ? 'fb' : d === 1 ? 'bk' : 'sd'], dx = d < 2 ? P.tw[d ? 'bk' : 'fb'] : 0, X = Math.round(x + dx - 28); r.hand = [d === 3 ? -X : X, Math.round(y + P.bob - 70)]; } return r;
  };
  G.heroMoves = Object.fromEntries(Object.entries(MOVES).map(([k, v]) => [k, v.length]));
  // 繪圖工具給其他精緻像素圖（NPC 等）共用
  G.hdkit = { W, H, blank, get, set, ell, tri, spans, line, path, stamp, tone, radial, mats, sR, sE, sT, sP, sL, eyes, EYE, render, lay, mir };
})();
