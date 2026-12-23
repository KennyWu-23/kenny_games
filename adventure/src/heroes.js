// 主角的精緻像素圖（2 倍密度 56x72，畫面上佔 28x36）：原創猴王孫悟空、雙丸子頭白衣小龍女。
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
    x2.putImageData(im, 0, 0); c.hd = 2; return c;
  }
  const fm = M => ({ E: M.ink[0], i: M.iris[0], I: M.iris[1], J: M.iris[2], w: M.wht[0], m: M.mouth[0] });
  const legs = (g, y0, y1, x0, w, c) => { for (let y = y0; y <= y1; y++) for (let i = 0; i < w; i++) { set(g, x0 + i, y, c); set(g, 55 - x0 - i, y, c); } };

  // ── 分層：每個部位畫在自己的格子上（各自上色），再照順序、帶位移疊回主格子；走路時腳、手、身體可以分開動 ──
  function lay(g, dx, dy, fn) { const t = blank(g[0].length, g.length); fn(t); for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) if (t[y][x] !== '.') set(g, x + dx, y + dy, t[y][x]); }
  const mirror = g => g.map(r => r.slice().reverse());
  // 影格：0 站、1 跨步、2 經過、3 另一腳跨步、4 攻擊
  const POSE = [
    { bob: 0, leg: [0, 0], arm: [0, 0], near: 0, far: 0, nearY: 0, farY: 0, armX: 0 },
    { bob: -1, leg: [-2, 0], arm: [-1, 1], near: -3, far: 3, nearY: 0, farY: 0, armX: 2 },
    { bob: -1, leg: [0, 0], arm: [0, 0], near: 0, far: 0, nearY: -2, farY: 0, armX: 0 },
    { bob: -1, leg: [0, -2], arm: [1, -1], near: 3, far: -3, nearY: 0, farY: 0, armX: -2 },
    { bob: 0, leg: [0, 0], arm: [0, 0], near: -1, far: 2, nearY: 0, farY: 0, armX: 0, atk: true }
  ];

  // ═════════════ 孫悟空：原創圓滾滾猴王，紅色短衫，「神氣小子」臉 ═════════════
  const mkM = () => mats({ fur: ['#8a5228', 6, 0.5], face: ['#f2c49a', 4, 0.26], muzzle: ['#fde2c6', 3, 0.14], gold: ['#e8b838', 4, 0.42], vest: ['#c42e26', 5, 0.42], sash: ['#e8b838', 3, 0.36], shorts: ['#e8862c', 4, 0.36], stripe: ['#3a1e10', 1], iris: ['#e88a18', 3, 0.42], ink: ['#1e0e08', 1], wht: ['#ffffff', 1], mouth: ['#5a1a10', 1], tooth: ['#fffaf0', 1], blush: ['#f29a82', 1] });
  const stripes = (t, M) => { for (let y = 52; y <= 59; y++) for (let x = 0; x < W; x++) if (M.shorts.includes(get(t, x, y)) && (x * 2 + y * 3) % 9 < 2) set(t, x, y, M.stripe[0]); };
  function mBand(g, M, cy) { for (let x = 13; x <= 42; x++) { const y = Math.round(cy + ((x + 0.5 - 28) / 15) ** 2 * 3); if (get(g, x, y) === '.') continue; set(g, x, y, M.gold[3]); set(g, x, y + 1, M.gold[1]); } }
  // 正面／背面的一隻手：cx 是手臂中心；atk 時往外下方伸出去握棍（手在 hd (12,49)）
  function mArm(t, M, cx, atk, back) {
    const s = cx < 28 ? -1 : 1;
    if (atk) { path(t, [[cx, 44], [cx + s * 3, 47 - (back ? 3 : 0)]], 3.2, 2.8, '8'); tone(t, '8', M.fur, 3); ell(t, cx + s * 4.5, back ? 43 : 48.5, 3, 2.6, '9'); tone(t, '9', M.face, back ? 1 : 2); }
    else { ell(t, cx, 47, 3.4, 6, '8'); tone(t, '8', M.fur, 3); ell(t, cx + s * -0.5, 53.5, 3, 2.6, '9'); tone(t, '9', M.face, back ? 1 : 2); }
    ell(t, cx, 43, 4, 3.6, 'v'); tone(t, 'v', M.vest, 3);
    for (let x = 0; x < W; x++) for (const y of [46, 47]) if (M.vest.includes(get(t, x, y))) set(t, x, y, M.gold[y === 46 ? 2 : 1]);
  }
  function monkeyFB(back, P) {
    const { pal, M } = mkM(), g = blank(), b = P.bob;
    if (!back) lay(g, 0, b, t => { path(t, [[38, 56], [46, 58], [50, 52], [49, 45], [45, 43], [43, 46]], 2, 1.3, '@'); tone(t, '@', M.fur.slice(1, 5)); });
    [[19, 21.5, [19, 22]], [30, 34.5, [33, 36]]].forEach(([x0, fx, toes], i) => lay(g, 0, P.leg[i], t => {
      spans(t, 58, 66, () => [x0, x0 + 6], '1'); tone(t, '1', M.fur, 3); ell(t, fx, 68, 5.2, 2.8, '2'); tone(t, '2', M.face, back ? 1 : 2); if (!back) for (const x of toes) set(t, x, 66, M.face[0]);
    }));
    lay(g, 0, b, t => {
      sR(t, 52, 59, y => 10.5 - (y - 52) * 0.15, (x, y) => y >= 58 && Math.abs(x - 27.5) < 2 ? '.' : '3'); tone(t, '3', M.shorts, 2); stripes(t, M);
      ell(t, 28, 47, 11, 9, '4'); tone(t, '4', M.vest, 2);
      if (!back) {
        sL(t, 22, 39, 28, 47, M.gold[3], 1); sL(t, 23, 39, 28, 48, M.gold[1], 1); ell(t, 28, 39.5, 3.4, 1.6, M.face[1]);
        for (const [x, y] of [[21, 44], [24, 50], [33, 44], [31, 50], [19, 49], [36, 49]]) { set(t, x, y, M.gold[2]); set(t, x + 1, y, M.gold[1]); set(t, x, y - 1, M.gold[1]); }
        for (const y of [46, 49]) { set(t, 27, y, M.gold[3]); set(t, 28, y, M.gold[2]); }
      } else { sL(t, 27, 40, 27, 51, M.gold[1]); for (const [x, y] of [[22, 45], [33, 45], [27, 49]]) { set(t, x, y, M.gold[2]); set(t, x + 1, y, M.gold[1]); } }
      sR(t, 52, 54, 10.8, '6'); tone(t, '6', M.sash);
      if (!back) { ell(t, 20, 55, 2.4, 2, '7'); path(t, [[19, 56], [17, 61]], 1.1, 0.8, '7'); path(t, [[21, 56], [21, 62]], 1.1, 0.8, '7'); } else ell(t, 28, 53, 3, 2.2, '7');
      tone(t, '7', M.sash, 2);
    });
    // 攻擊：正面用畫面左邊那隻手，背面用畫面右邊那隻手
    lay(g, 0, b + P.arm[0], t => mArm(t, M, 15.5, P.atk && !back, back));
    lay(g, 0, b + P.arm[1], t => mArm(t, M, 40.5, P.atk && back, back));
    lay(g, 0, b, t => {
      sE(t, 19.5, 24, 4.4, 5, '0'); tone(t, '0', M.fur, back ? 2 : 3);
      if (!back) { sE(t, 19.5, 24, 2.6, 3.2, M.face[1]); sE(t, 19.3, 24.4, 1.3, 1.8, M.blush[0]); }
      ell(t, 28, 21, 16.5, 15.5, '#');
      const sp = [[[24, 6], [21, 0], [29, 5]], [[30, 6], [33, -1], [35, 7]], [[13, 27], [8, 33], [15, 33]], [[43, 27], [48, 33], [41, 33]]];
      for (const s of sp.concat(back ? [[[22, 34], [28, 40], [34, 34]]] : [[[17, 32], [14, 37], [21, 35]], [[39, 32], [42, 37], [35, 35]]])) tri(t, ...s, '#');
      tone(t, '#', M.fur, 3, { strand: radial(28, 2, back ? 11 : 10), shine: (x, y) => { const d = Math.hypot(x - 28, (y - 21) * 1.05); return d > 13 && d < 15.2 && y < 13 && x < 34; } });
      if (!back) {
        ell(t, 22.6, 23, 6.6, 6.8, '$'); ell(t, 33.4, 23, 6.6, 6.8, '$'); tone(t, '$', M.face);
        ell(t, 28, 30.5, 9.2, 6.4, '%'); tone(t, '%', M.muzzle);
        const F = fm(M);
        path(t, [[17, 17], [22, 17], [26, 19]], 1.1, 1, M.fur[0]); path(t, [[39, 17], [34, 17], [30, 19]], 1.1, 1, M.fur[0]);
        eyes(t, ['EEEEEEE', 'EwiIIJE', 'EiIIJJE', '.EIJJE.', '..EEE..'], 19, 19, F, []);
        set(t, 26, 28, M.ink[0]); set(t, 29, 28, M.ink[0]);
        for (let x = 24; x <= 31; x++) set(t, x, 32, M.mouth[0]); set(t, 23, 31, M.mouth[0]); set(t, 32, 31, M.mouth[0]); set(t, 33, 30, M.mouth[0]); set(t, 30, 33, M.tooth[0]);
        mBand(t, M, 12); for (const sx of [1, -1]) { const cx = 28 - sx * 15.5; ell(t, cx, 16, 1.8, 1.8, M.gold[2]); set(t, cx, 16, M.gold[0]); }
      } else mBand(t, M, 13);
    });
    if (back) lay(g, 0, b, t => { path(t, [[30, 56], [35, 54], [37, 48], [35, 43], [32, 44]], 2, 1.3, '@'); tone(t, '@', M.fur.slice(1, 5)); });
    return { g, pal };
  }
  function monkeyS(P) { // 面向左
    const { pal, M } = mkM(), g = blank(), b = P.bob;
    lay(g, 0, b, t => { path(t, [[34, 55], [42, 58], [47, 53], [47, 46], [43, 43], [41, 46]], 2, 1.3, '@'); tone(t, '@', M.fur.slice(1, 5)); });
    lay(g, P.far, P.farY, t => { spans(t, 58, 66, () => [28, 33], '1'); tone(t, '1', M.fur, 2); ell(t, 26, 68.4, 6, 2.6, '2'); tone(t, '2', M.face, 1); });
    lay(g, P.near, P.nearY, t => { spans(t, 58, 66, () => [23, 28], '!'); tone(t, '!', M.fur, 3); ell(t, 21, 68.4, 6, 2.6, '2'); tone(t, '2', M.face); });
    lay(g, 0, b, t => {
      spans(t, 52, 59, y => [20 - (y - 52) * 0.15, 36 + (y - 52) * 0.1], '3'); tone(t, '3', M.shorts, 2); stripes(t, M);
      ell(t, 28, 47, 9.5, 9, '4'); tone(t, '4', M.vest, 2);
      line(t, 24, 39, 20, 46, M.gold[2], 1); for (const [x, y] of [[23, 48], [27, 44], [31, 50]]) { set(t, x, y, M.gold[2]); set(t, x + 1, y, M.gold[1]); }
      spans(t, 52, 54, () => [19, 37], '6'); tone(t, '6', M.sash); path(t, [[37, 54], [40, 60]], 1.2, 0.8, M.sash[1]);
    });
    lay(g, P.armX, b, t => {
      if (P.atk) { path(t, [[27, 45], [21, 48]], 3.2, 2.8, '8'); tone(t, '8', M.fur, 3); ell(t, 19.5, 48.5, 2.8, 2.6, '9'); tone(t, '9', M.face); }
      else { ell(t, 28, 47.5, 3.4, 6, '8'); tone(t, '8', M.fur, 3); ell(t, 27, 54, 3, 2.6, '9'); tone(t, '9', M.face); }
      ell(t, 28, 43.5, 4, 3.6, 'v'); tone(t, 'v', M.vest, 3); for (let x = 23; x <= 33; x++) if (M.vest.includes(get(t, x, 47))) set(t, x, 47, M.gold[1]);
    });
    lay(g, 0, b, t => {
      ell(t, 30, 21, 16, 15.5, '#');
      for (const s of [[[26, 6], [23, 0], [31, 5]], [[33, 6], [37, -1], [38, 8]], [[44, 14], [51, 12], [45, 22]], [[44, 24], [50, 28], [43, 31]]]) tri(t, ...s, '#');
      tone(t, '#', M.fur, 3, { strand: radial(32, 2, 10), shine: (x, y) => { const d = Math.hypot(x - 30, (y - 21) * 1.05); return d > 13 && d < 15.2 && y < 13 && x < 34; } });
      ell(t, 37, 23, 4.2, 5, '0'); tone(t, '0', M.fur, 3); ell(t, 37, 23, 2.4, 3.1, M.face[1]); ell(t, 37.2, 23.4, 1.2, 1.8, M.blush[0]);
      ell(t, 22, 23, 7.2, 7, '$', x => x <= 29); tone(t, '$', M.face);
      ell(t, 18, 30, 8.2, 6, '%'); tone(t, '%', M.muzzle);
      path(t, [[15, 17], [20, 17], [24, 19]], 1.1, 1, M.fur[0]);
      stamp(t, 15, 19, ['EEEEEE', 'EwiIJE', 'EiIJJE', '.EJJE.', '..EE..'], fm(M));
      set(t, 11, 27, M.ink[0]); for (let x = 10; x <= 16; x++) set(t, x, 32, M.mouth[0]); set(t, 17, 31, M.mouth[0]); set(t, 14, 33, M.tooth[0]);
      for (let x = 14; x <= 45; x++) { const y = Math.round(12 + ((x + 0.5 - 31) / 15) ** 2 * 3); if (get(t, x, y) === '.' || M.face.includes(get(t, x, y + 1))) continue; set(t, x, y, M.gold[3]); set(t, x, y + 1, M.gold[1]); }
      ell(t, 15, 15.5, 1.8, 1.8, M.gold[2]); set(t, 15, 15, M.gold[0]);
    });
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
  function sword(t, M, S, drawn) {
    if (drawn) return;
    line(t, S[0][0], S[0][1], S[1][0], S[1][1], M.wood[1], 2); line(t, S[0][0] - 2, S[0][1] + 1, S[0][0] + 2, S[0][1] - 3, M.gold[1], 2);
    ell(t, S[1][0] + 1, S[1][1] - 1, 1.5, 1.5, M.gold[2]); path(t, [[S[1][0] + 2, S[1][1]], [S[1][0] + 4, S[1][1] + 4], [S[1][0] + 3, S[1][1] + 8]], 1, 0.8, M.tas[0]); ell(t, S[1][0] + 3, S[1][1] + 9, 1.2, 1.6, M.tas[1]);
  }
  function gArm(t, M, cx, atk, up) {
    const s = cx < 28 ? -1 : 1;
    if (atk) { path(t, [[cx, 43], [cx + s * 3.5, 47 - (up ? 4 : 0)]], 4.2, 3.4, '8'); tone(t, '8', M.top, 2); for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (M.top.includes(get(t, x, y)) && Math.hypot(x + 0.5 - (cx + s * 3.5), y + 0.5 - (47 - (up ? 4 : 0))) < 3.4 && Math.hypot(x + 0.5 - (cx + s * 3.5), y + 0.5 - (47 - (up ? 4 : 0))) > 1.8) set(t, x, y, M.col[1]); ell(t, cx + s * 5, up ? 42.5 : 48.8, 2.4, 2.2, '9'); }
    else { ell(t, cx, 46, 3.3 * 1.4, 5.6, '8'); tone(t, '8', M.top, 2); for (let x = 0; x < W; x++) for (const y of [50, 51]) if (M.top.includes(get(t, x, y))) set(t, x, y, M.col[y === 50 ? 2 : 1]); ell(t, cx + s * -0.3, 52.2, 2.4, 2.2, '9'); }
    tone(t, '9', M.skin, up ? 1 : 2);
  }
  function girlFB(back, P) {
    const { pal, M } = mkG(), g = blank(), b = P.bob;
    lay(g, 0, b, t => {
      sP(t, [[12, 12], [8.5, 17], [9.5, 22]], 1.3, 0.8, M.sash[1]); sE(t, 14, 7.5, 5.4, 5.2, '#'); hairTone(t, M, 28);
      if (!back) sword(t, M, [[39, 36], [46, 28]], P.atk);
    });
    [21, 30].forEach((x0, i) => lay(g, 0, P.leg[i], t => { spans(t, 59, 66, () => [x0, x0 + 4], '1'); tone(t, '1', M.skin, back ? 1 : 2); ell(t, i ? 33.5 : 22.5, 68.2, 4.6, 2.6, '2'); tone(t, '2', M.shoe); }));
    lay(g, 0, b, t => {
      sR(t, 51, 62, y => 8.5 + (y - 51) * 0.5, '3'); tone(t, '3', M.skirt, 2); hem(t, M); clouds(t, M);
      ell(t, 28, 45.5, 9.6, 8, '4'); tone(t, '4', M.top, 2);
      if (!back) { sL(t, 22, 38, 28, 46, M.col[1], 2); sR(t, 50, 52, 10, '6'); tone(t, '6', M.sash); path(t, [[24, 53], [22, 62]], 1.1, 0.7, M.sash[1]); path(t, [[26, 53], [27, 61]], 1, 0.7, M.sash[2]); }
      else {
        sR(t, 37, 39, 5, M.col[1]); sR(t, 50, 52, 10, '6'); tone(t, '6', M.sash);
        sE(t, 2.6, 51, 2.4, 1.9, '7'); ell(t, 28, 51, 1.4, 1.4, '7'); path(t, [[27, 52], [25, 61]], 1.1, 0.7, '7'); path(t, [[29, 52], [31, 61]], 1.1, 0.7, '7'); tone(t, '7', M.sash, 2);
      }
    });
    lay(g, 0, b + P.arm[0], t => gArm(t, M, 16, P.atk && !back, false));
    lay(g, 0, b + P.arm[1], t => gArm(t, M, 40, P.atk && back, true));
    if (back) lay(g, 0, b, t => { // 背上的劍鞘＋劍柄
      line(t, 18, 54, 38, 37, M.sheath[1], 3); line(t, 18, 55, 38, 38, M.sheath[0], 1); set(t, 18, 55, M.gold[1]); set(t, 19, 55, M.gold[1]);
      sword(t, M, [[39, 36], [46, 28]], P.atk);
    });
    lay(g, 0, b, t => {
      ell(t, 28, 21, 16, 15, '#');
      if (!back) { ell(t, 28, 25.5, 11.8, 10.2, '$'); for (let x = 14; x <= 41; x++) { const d = CUT(x < 28 ? x : 55 - x); for (let y = 6; y <= d; y++) if (get(t, x, y) === '$') set(t, x, y, '#'); } sP(t, [[17, 18], [15.5, 27], [16.5, 34]], 1.8, 1, '#'); }
      hairTone(t, M, 28); tone(t, '$', M.skin, 2);
      if (!back) {
        const F = { E: M.ink[0], i: M.iris[0], I: M.iris[1], J: M.iris[2], w: M.wht[0] };
        eyes(t, EYE.big.rows, 18, 21, F, EYE.big.hi); for (const [x, y] of [[17, 21], [38, 21], [17, 22], [38, 22]]) set(t, x, y, M.ink[0]);
        set(t, 27, 28, M.skin[1]); for (const [x, y] of [[26, 31], [27, 32], [28, 32], [29, 31]]) set(t, x, y, M.mouth[0]);
        for (const x of [17, 18, 19, 36, 37, 38]) set(t, x, 29, M.blush[0]);
      }
      dHorn(t, [22.5, 8], [19.5, 1.5], [24.5, 2.5]); dHorn(t, [33.5, 8], [36.5, 1.5], [31.5, 2.5]); tone(t, 'h', M.horn, 1);
      for (const x of [19.5, 36.5]) { ell(t, x, 11, 1.8, 1.5, M.sash[2]); set(t, x - 1, 10, M.sash[2]); }
    });
    return { g, pal };
  }
  function girlS(P) { // 面向左
    const { pal, M } = mkG(), g = blank(), b = P.bob;
    lay(g, 0, b, t => { path(t, [[40, 10], [45, 15], [45, 21]], 1.3, 0.8, M.sash[1]); ell(t, 36, 6.5, 5.6, 5.2, '#'); hairTone(t, M, 30); sword(t, M, [[36, 38], [44, 29]], P.atk); });
    lay(g, P.far, P.farY, t => { spans(t, 59, 66, () => [28, 32], '!'); tone(t, '!', M.skin, 1); ell(t, 27, 68.4, 5.2, 2.4, '2'); tone(t, '2', M.shoe, 1); });
    lay(g, P.near, P.nearY, t => { spans(t, 59, 66, () => [22, 26], '1'); tone(t, '1', M.skin, 2); ell(t, 21, 68.4, 5.2, 2.4, '2'); tone(t, '2', M.shoe); });
    lay(g, 0, b, t => {
      spans(t, 51, 62, y => [19.5 - (y - 51) * 0.45, 36.5 + (y - 51) * 0.45], '3'); tone(t, '3', M.skirt, 2); hem(t, M);
      ell(t, 28, 45.5, 8.4, 8, '4'); tone(t, '4', M.top, 2);
      line(t, 24, 38, 20, 45, M.col[1], 2); spans(t, 50, 52, () => [19, 37], '6'); tone(t, '6', M.sash); path(t, [[36, 52], [40, 61]], 1.1, 0.7, M.sash[1]);
    });
    lay(g, P.armX, b, t => {
      if (P.atk) { path(t, [[27, 44], [22, 47]], 4.2, 3.4, '8'); tone(t, '8', M.top, 2); for (let x = 17; x <= 23; x++) for (let y = 43; y <= 51; y++) if (M.top.includes(get(t, x, y))) set(t, x, y, M.col[x < 20 ? 2 : 1]); ell(t, 18.5, 48, 2.4, 2.2, '9'); }
      else { ell(t, 28, 46, 3.2 * 1.4, 5.6, '8'); tone(t, '8', M.top, 2); for (let x = 0; x < W; x++) for (const y of [50, 51]) if (M.top.includes(get(t, x, y))) set(t, x, y, M.col[y === 50 ? 2 : 1]); ell(t, 27.5, 52.2, 2.4, 2.2, '9'); }
      tone(t, '9', M.skin);
    });
    lay(g, 0, b, t => {
      ell(t, 29.5, 21, 15.5, 15, '#'); ell(t, 22.5, 25.5, 9, 10, '$', x => x <= 30); set(t, 13, 27, '$');
      for (let x = 10; x <= 32; x++) { const d = CUT(Math.min(27, 14 + Math.floor((x - 10) * 0.62))); for (let y = 6; y <= d; y++) if (get(t, x, y) === '$') set(t, x, y, '#'); }
      hairTone(t, M, 30); tone(t, '$', M.skin, 2);
      const F = { E: M.ink[0], i: M.iris[0], I: M.iris[1], J: M.iris[2], w: M.wht[0] };
      stamp(t, 15, 21, ['.EEEE', 'EEiiE', 'EiiIE', 'EiIJE', 'EIJJE', 'EIJJE', '.EEE.'], F); set(t, 16, 22, M.wht[0]); set(t, 16, 23, M.wht[0]); set(t, 14, 21, M.ink[0]);
      for (const [x, y] of [[14, 31], [15, 32], [16, 32], [17, 31]]) set(t, x, y, M.mouth[0]);
      for (const x of [20, 21, 22]) set(t, x, 29, M.blush[0]);
      dHorn(t, [31, 7], [34, 0.5], [29, 1.5]); dHorn(t, [25.5, 8], [23, 2], [27.5, 2.5]); tone(t, 'h', M.horn, 1);
      ell(t, 36, 11.5, 1.8, 1.5, M.sash[2]); set(t, 35, 10.5, M.sash[2]);
    });
    return { g, pal };
  }

  // spr.hero[角色][方向 0下 1上 2左 3右][影格 0站 1跨步 2經過 3另一腳跨步 4攻擊]；右邊是左邊翻過來
  const R = o => render(o.g, o.pal), RM = o => render(mirror(o.g), o.pal);
  const VIEWS = [[p => monkeyFB(false, p), p => monkeyFB(true, p), monkeyS], [p => girlFB(false, p), p => girlFB(true, p), girlS]];
  G.spr.hero = VIEWS.map(([d, u, l]) => [POSE.map(p => R(d(p))), POSE.map(p => R(u(p))), POSE.map(p => R(l(p))), POSE.map(p => RM(l(p)))]);
  G.spr.heroAnchor = [14, 35];
  // 繪圖工具給其他精緻像素圖（NPC 等）共用
  G.hdkit = { W, H, blank, get, set, ell, tri, spans, line, path, stamp, tone, radial, mats, sR, sE, sT, sP, sL, eyes, EYE, render, lay, mir };
})();
