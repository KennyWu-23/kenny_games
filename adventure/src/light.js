'use strict';
// 光影：每一區的主色和光源、影子的方向、雲來鎮的白天到晚上、最後的調色。座標都用美術單位（480×300）
(function () {
  const { VW, VH, R } = G, { cl, lerp } = G.paint, TAU = Math.PI * 2, hex = h => typeof h === 'string' ? G.rgb(h) : h;
  // amb 環境光（乘上去）、sh 影子的顏色、k 影子往右／往下拉多長（每一點高度）、beam 光束 [顏色, 濃度]、glow 燈火多亮、sl 調色的濃度、motes 空中飄的東西、cloud 雲影
  const MOOD = {
    day: { amb: '#fffaf0', sh: '#6a70b0', k: [0.66, 0.2], beam: [255, 236, 180, 0.42], glow: 0.3, sl: 0.28, cloud: 1 },
    dusk: { amb: '#f0ae94', sh: '#584a8c', k: [1.15, 0.26], beam: [255, 150, 80, 0.3], glow: 1, sl: 0.4, cloud: 0.6 },
    night: { amb: '#7486c8', sh: '#3e427c', k: [0.5, 0.3], beam: [130, 170, 255, 0.12], glow: 1.25, sl: 0.38, cloud: 0 },
    dawn: { amb: '#e6d2e4', sh: '#6462a8', k: [0.95, 0.24], beam: [255, 214, 190, 0.3], glow: 0.6, sl: 0.32, cloud: 0.6 }
  };
  const AREA = {
    forest: { amb: '#dcf0d6', sh: '#3c6a78', k: [0.5, 0.2], beam: [190, 255, 190, 0.5], glow: 0.6, sl: 0.26 },                      // 竹葉縫透下來的青綠光柱
    river: { amb: '#ffd6b4', sh: '#5e4c8c', k: [1.0, 0.24], beam: [255, 170, 100, 0.3], glow: 0.7, sl: 0.36, cloud: 0.6 },            // 夕陽
    valley: { amb: '#c09aa0', sh: '#3a2648', k: [0.3, 0.2], glow: 1.1, sl: 0.3 },                                                      // 熔岩由下往上照
    frost: { amb: '#cad8f6', sh: '#6a62b0', k: [0.9, 0.22], beam: [255, 224, 200, 0.24], glow: 0.7, sl: 0.24, cloud: 0.9, vg: 0.5 },                        // 清晨冷藍，影子偏紫
    grave: { amb: '#cad8f2', sh: '#2c3664', k: [0.5, 0.3], glow: 1.2, sl: 0.3, cloud: 0.5, vg: 0.5 },                                                       // 月光加青綠鬼火
    desert: { amb: '#fff2d2', sh: '#7a4a5c', k: [0.2, 0.1], glow: 0.3, sl: 0.26 },                                                     // 正中午的強光，影子很短很深
    mountain: { amb: '#c0cae8', sh: '#343c6c', k: [0.4, 0.2], glow: 0.9, sl: 0.3, cloud: 0.6, vg: 0.42 },                                                    // 烏雲壓頂
    swamp: { amb: '#b6c0a8', sh: '#2c2c48', k: [0.4, 0.2], glow: 1.1, sl: 0.3 },                                                       // 發光的菇和毒水
    gearcity: { amb: '#ecccaa', sh: '#40304c', k: [0.7, 0.2], beam: [255, 200, 120, 0.22], glow: 1, sl: 0.32 },                        // 爐火和銅管的金屬光
    skyway: { amb: '#fff0dc', sh: '#8c7ab8', k: [-0.7, 0.3], beam: [255, 232, 180, 0.4], glow: 0.4, sl: 0.24, cloud: 0.6, vg: 0.4 }                         // 逆光的金色雲海
  };
  const IN = { // 室內：影子只留腳下一圈，靠燈火照亮
    cellar: '#cdd2bc', palace: '#a8d0dc', lavacave: '#c6a2a6', icepalace: '#c4d6f2', tomb: '#b4c0c0', sandcity: '#ecca9c', tower: '#b4b6dc', bogcave: '#acbca2', gearworks: '#d6b48e', cloudpalace: '#f6ecf4', shop: '#e8c49c', store: '#ecca9e', inn: '#f0c696'
  };
  const mix = (a, b, k) => { const o = {}; for (const n in a) { const p = a[n], q = b[n]; o[n] = typeof p === 'number' ? lerp(p, q || 0, k) : Array.isArray(p) ? p.map((v, i) => lerp(v, (q || p)[i], k)) : hex(p).map((v, i) => lerp(v, hex(q)[i], k)); } return o; };
  // 時間看遊玩時間（存檔裡本來就有）。雲來鎮的一天：10 分鐘一輪。白天 5 分、黃昏 1 分半、夜晚 2 分半、清晨 1 分；中間慢慢變。別的地方有自己的主光，晚上只稍微暗一點
  const DAY = 600, KEY = [[0, 'day'], [280, 'day'], [330, 'dusk'], [380, 'dusk'], [420, 'night'], [530, 'night'], [565, 'dawn'], [600, 'day']];
  const clockOf = st => { return (40 + (st.flags && st.flags.playT || 0)) % DAY;  };
  const timeMood = c => { let i = 0; while (i < KEY.length - 2 && c >= KEY[i + 1][0]) i++; const [a, m] = KEY[i], [b, n] = KEY[i + 1]; return m === n ? mix(MOOD[m], MOOD[m], 0) : mix(MOOD[m], MOOD[n], (c - a) / (b - a)); };
  const nightness = c => c < 330 ? 0 : c < 420 ? (c - 330) / 90 : c < 530 ? 1 : c < 580 ? 1 - (c - 530) / 50 : 0;
  function moodOf(st) {
    const id = st.map, md = G.maps[id]; if (md.indoor) return { amb: hex(IN[id] || '#c8c4cc'), sh: [40, 36, 70], k: null, glow: 1, sl: 0.24, night: 0, inside: true, vg: md.dungeon ? 0.36 : 0.22 };
    const c = clockOf(st), n = nightness(c); if (id === 'hub' || !AREA[id]) return Object.assign(timeMood(c), { night: n });
    const a = mix(Object.assign({ cloud: 0, beam: [0, 0, 0, 0] }, AREA[id]), Object.assign({}, MOOD.night, { sh: AREA[id].sh, k: AREA[id].k, sl: AREA[id].sl }), n * 0.42); a.night = n * 0.42; return a;
  }

  // ───────────── 影子：所有剪影先合在一張，重疊的地方不會變兩倍黑 ─────────────
  const sc = G.mk(G.BW, G.BH), sg = sc.getContext('2d'), PR = CanvasRenderingContext2D.prototype, no = () => {};
  const silent = on => { for (const f of ['fill', 'fillRect', 'stroke', 'strokeRect', 'fillText', 'strokeText']) if (on) sg[f] = no; else delete sg[f]; }; // 借用畫角色的程式來畫剪影：只留下圖，不要光暈和線
  const sil = (() => { const M = new WeakMap(); return im => { let r = M.get(im); if (!r) M.set(im, r = G.paint.tint(im, '#000')); return r; }; })();
  const S = {
    ctx: sg,
    begin() { silent(false); sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = 'source-over'; sg.globalAlpha = 1; sg.clearRect(0, 0, G.BW, G.BH); sg.imageSmoothingEnabled = false; sg.setTransform(R, 0, 0, R, 0, 0); sg.fillStyle = '#000'; },
    cast(im, ax, ay, x, y, k) { sg.save(); sg.transform(1, 0, -k[0], -k[1], x, y); sg.drawImage(sil(im), -ax, -ay); sg.restore(); },
    spot(x, y, rx, ry) { sg.beginPath(); sg.ellipse(x, y, rx, ry, 0, 0, TAU); sg.fill(); },
    wall(x, y, w, h, k) { const d = h * k[0], e = h * k[1]; sg.beginPath(); sg.moveTo(x, y); sg.lineTo(x + w, y); sg.lineTo(x + w + d, y + e + 4); sg.lineTo(x + d, y + e + 4); sg.fill(); sg.fillRect(x - 2, y - 2, w + 4, 5); },
    actor(fn, x, y, k) { sg.save(); sg.transform(1, 0, -k[0], -k[1], x, y); silent(true); try { fn(); } finally { silent(false); sg.restore(); sg.globalAlpha = 1; sg.globalCompositeOperation = 'source-over'; } },
    end(ctx, col) { sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.globalAlpha = 1; sg.fillStyle = `rgb(${col.map(Math.round).join()})`; PR.fillRect.call(sg, 0, 0, G.BW, G.BH); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.92; ctx.drawImage(sc, 0, 0, VW, VH); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  };

  // ───────────── 燈火 ─────────────
  const lm = G.mk(VW / 2, VH / 2), lg = lm.getContext('2d'), GC = {};
  function glow(g, x, y, r, col, a) { if (a <= 0.01) return; const k = col.join(); if (!GC[k]) { const q = GC[k] = G.mk(128, 128), z = q.getContext('2d'), gr = z.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, `rgba(${k},1)`); gr.addColorStop(0.35, `rgba(${k},.5)`); gr.addColorStop(0.7, `rgba(${k},.13)`); gr.addColorStop(1, `rgba(${k},0)`); z.fillStyle = gr; z.fillRect(0, 0, 128, 128); } g.globalAlpha = Math.min(1, a); g.drawImage(GC[k], x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; }
  const cloudT = (() => { const w = 240, h = 150, c = G.mk(w, h), g = c.getContext('2d'), I = g.createImageData(w, h), n = (a, b) => G.vnoise(a, b, 7); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w * 4, v = y / h * 3, fx = x / w, fy = y / h, q = (s, o) => lerp(lerp(n(u * s + o, v * s), n(u * s + o - 4 * s, v * s), fx), lerp(n(u * s + o, v * s - 3 * s), n(u * s + o - 4 * s, v * s - 3 * s), fx), fy), k = cl((q(1, 40) * 0.7 + q(2, 80) * 0.3 - 0.5) * 3.2, 0, 1), i = (y * w + x) * 4; I.data[i] = 70; I.data[i + 1] = 78; I.data[i + 2] = 140; I.data[i + 3] = k * 100; } g.putImageData(I, 0, 0); return c; })();
  const beamC = (() => { const c = G.mk(210, 300), g = c.getContext('2d'); for (const [x, w, a] of [[20, 35, 0.6], [75, 17, 0.45], [107, 45, 0.75], [170, 20, 0.4]]) { const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, 0, w, 300); } g.globalCompositeOperation = 'destination-in'; const v = g.createLinearGradient(0, 0, 0, 300); v.addColorStop(0, '#000'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(0, 0, 210, 300); return c; })(), BT = {};
  // 暗部：越往樹林、崖壁深處越暗，能走的地方自然比較亮。一格算 4 點、放大時自動變柔（每張地圖算一次）
  function depthMap(grid, mw, mh, mass) {
    const D = new Uint8Array(mw * mh).fill(9), Q = []; for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (!mass(grid[y][x])) { D[y * mw + x] = 0; Q.push(x, y); }
    for (let i = 0; i < Q.length; i += 2) { const x = Q[i], y = Q[i + 1], d = D[y * mw + x] + 1; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = x + a, v = y + b; if (u >= 0 && v >= 0 && u < mw && v < mh && D[v * mw + u] > d) { D[v * mw + u] = d; Q.push(u, v); } } }
    const c = G.mk(mw * 4, mh * 4), g = c.getContext('2d'), I = g.createImageData(mw * 4, mh * 4), K = [0, 0.09, 0.22, 0.31, 0.35], at = (x, y) => K[Math.min(4, D[cl(y, 0, mh - 1) * mw + cl(x, 0, mw - 1)])];
    for (let y = 0; y < mh * 4; y++) for (let x = 0; x < mw * 4; x++) { const X = (x - 1.5) / 4, Y = (y - 1.5) / 4, a = Math.floor(X), b = Math.floor(Y), u = X - a, v = Y - b, k = (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v, i = (y * mw * 4 + x) * 4; I.data[i] = 255 * (1 - k * 1.1); I.data[i + 1] = 255 * (1 - k); I.data[i + 2] = 255 * (1 - k * 0.72); I.data[i + 3] = 255; }
    g.putImageData(I, 0, 0); return c;
  }
  // 放招的光：集氣、旋轉斬、魔王要放大招時，四周先暗下來，招式的光把旁邊的地面、樹、人物照亮。回傳 { dim 壓暗多少, lights 光源（座標是遊戲座標）}
  const GOLD = [255, 170, 72], CYAN = [96, 226, 255], FL = { dim: 0, full: 0, t: 0, map: '' };
  const BIG = { // 魔王哪些動作算大招：[顏色, 預兆多久]
    bamboo: { spikes: [130, 255, 110], summon: [130, 255, 110] }, catfish: { inhale: [90, 190, 255] }, crow: { rain: [255, 140, 50], reignite: [255, 120, 40] }, wolf: { howl: [150, 220, 255], breath: [150, 220, 255] },
    general: { summon: [120, 255, 190], douse: [120, 255, 190] }, queen: { erupt: [255, 190, 90] }, drum: { beat: [140, 190, 255] }, toad: { gape: [150, 240, 80], leap: [150, 240, 80] }, mecha: { spin: [255, 110, 60], traps: [255, 150, 60] }, demon: { orb: [190, 100, 255], storm: [150, 170, 255], split: [190, 100, 255] }
  };
  function spell(st) {
    const p = st.p, L = [], dt = cl(st.t - FL.t, 0, 0.1); if (FL.map !== st.map || st.t < FL.t) { FL.dim = 0; FL.full = 0; FL.map = st.map; } FL.t = st.t; let to = 0;
    if (p) {
      const C = p.hero ? CYAN : GOLD, y = p.y - 7;
      if (p.chg && p.atk <= 0 && p.chargeK > 0.12) { // 集氣：越集越亮；集滿之後光一明一暗，四周稍微亮回來，才不會一直暗著走路
        const k = p.chargeK, e = k * k * (3 - 2 * k), on = k >= 1; FL.full = on ? FL.full + dt : 0; to = FL.full > 1.2 ? 0.26 : 0.42 * e;
        L.push([p.x, y, 60 + 80 * e + (on ? Math.sin(st.t * 9) * 5 : 0), C, 0.25 + 0.6 * e]);
      } else FL.full = 0;
      if (p.whirl > 0) { const q = p.whirl / p.whirlMax; to = Math.max(to, 0.4 * q); L.push([p.x, y, 190, C, 0.35 + 0.65 * q]); }
      else if (p.atk > 0) L.push([p.x, y, 56, C, 0.3]);
    }
    for (const e of st.ents) { const B = e.boss && !e.dead && !e.dying && BIG[e.kind], c = B && B[e.state]; if (!c) continue; const w = Math.min(1, (e.st || 0) / 0.4); to = Math.max(to, (G.ult && G.ult.on() ? 0.12 : 0.36) * w); L.push([e.x, e.y - 14 - (e.air || 0) * 0.5, 150 + Math.sin(st.t * 11) * 6, c, 0.75 * w]); }
    const sk = G.ult && G.ult.sky(); if (sk) L.push(sk); // 大招的異境裡，天上的月亮／太陽
    FL.dim += (to - FL.dim) * Math.min(1, dt * (to > FL.dim ? 8 : 4)); return { dim: FL.dim, lights: L };
  }
  // lights：[x, y, 半徑, 顏色, 強度, 窗戶寬, 窗戶高, 招式的光（白天也照樣亮）]（畫面座標）。lava：看得到的熔岩格子。dim：放招時四周壓暗多少。depth：暗部地圖
  function lightUp(ctx, st, md, lights, lava, camX, camY, dim, depth) {
    const t = st.t, G1 = Math.min(1, md.glow);
    if (md.cloud > 0.05) { const ox = -((t * 6 + camX) % VW + VW) % VW, oy = -((camY * 0.9) % 450); ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.6 * md.cloud; for (const X of [ox, ox + VW]) for (const Y of [oy, oy + 450]) if (Y < VH) ctx.drawImage(cloudT, X, Y, VW, 450); ctx.globalAlpha = 1; }
    lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1; lg.fillStyle = `rgb(${md.amb.map((v, i) => Math.round(v * (1 - dim * [1.12, 1.04, 0.78][i]))).join()})`; lg.fillRect(0, 0, VW / 2, VH / 2);
    lg.globalCompositeOperation = 'multiply'; lg.imageSmoothingEnabled = true; if (depth) lg.drawImage(depth, -camX / 2, -camY / 2, depth.width * 3, depth.height * 3);
    { const v = md.vg == null ? 0.42 : md.vg, px = st.p ? cl(st.p.x * G.K - camX, 0, VW) : VW / 2, py = st.p ? cl(st.p.y * G.K - camY, 0, VH) : VH / 2, cx = px / 4 + VW / 8, cy = py / 4 + VH / 8, gr = lg.createRadialGradient(cx, cy, 62, cx, cy, 158); gr.addColorStop(0, '#fff'); gr.addColorStop(1, `rgb(${[1.1, 1, 0.7].map(q => Math.round(255 * (1 - v * q))).join()})`); lg.fillStyle = gr; lg.fillRect(0, 0, VW / 2, VH / 2); } // 四周往暗處收，中心跟著主角偏一點
    lg.globalCompositeOperation = 'lighter';
    if (lava.length) { const a = 0.2 + Math.sin(t * 1.7) * 0.03; for (const [x, y] of lava) glow(lg, x / 2, y / 2, 26, [255, 122, 48], a); }
    if (st.p) glow(lg, (st.p.x * G.K - camX) / 2, (st.p.y * G.K - camY - 10) / 2, 46, [255, 214, 184], md.inside || lava.length ? 0.36 : 0.12 + md.night * 0.2);
    for (const [x, y, r, col, a, , , hot] of lights) if (x > -r && x < VW + r && y > -r && y < VH + r) glow(lg, x / 2, (y + 8) / 2, r / 2 * (1 + (hot ? 0 : Math.sin(t * 7 + x) * 0.025)), col, hot ? a : a * G1);
    ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 1; ctx.drawImage(lm, 0, 0, VW, VH);
    ctx.globalCompositeOperation = 'lighter';
    if (lava.length) for (const [x, y] of lava) glow(ctx, x, y, 34, [255, 110, 40], 0.035);
    for (const [x, y, r, col, a, w, h, hot] of lights) { if (hot) { glow(ctx, x, y, r * 0.66, col, 0.36 * a); continue; } if (x < -45 || x > VW + 45 || y < -45 || y > VH + 45) continue; if (w) { ctx.fillStyle = `rgba(255,170,80,${0.2 * md.glow * (0.3 + md.night)})`; ctx.fillRect(x - w / 2, y - h / 2, w, h); glow(ctx, x, y, 22, col, 0.24 * md.glow * a); } else { glow(ctx, x, y, r * 0.42, col, 0.4 * md.glow * a); glow(ctx, x, y, 7, [255, 226, 160], 0.4 * G1 * a); } }
    if (md.beam && md.beam[3] > 0.02) { const k = md.beam.slice(0, 3).map(v => Math.round(v / 6) * 6).join(), im = BT[k] || (BT[k] = G.paint.tint(beamC, `rgb(${k})`)), sh = [[-30, 1], [165, 0.7], [345, 0.55]]; for (const [bx, q] of sh) { ctx.save(); ctx.globalAlpha = md.beam[3] * q * (0.85 + Math.sin(t * 0.5 + bx) * 0.15); ctx.transform(1, 0, 0.52, 1, bx - (camX * 0.12) % 60, -10 - (camY * 0.12) % 30); ctx.drawImage(im, 0, 0); ctx.restore(); } }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = false;
  }
  // 調色：亮的地方偏暖（晚上偏藍）、暗的地方偏紫。暗角由 game.js 的 present() 蓋
  function grade(ctx, md) { const w = [255, 226, 160], n = [138, 168, 255], a = w.map((v, i) => Math.round(lerp(v, n[i], md.night || 0))), g = ctx.createLinearGradient(0, 0, VW, VH); g.addColorStop(0, `rgb(${a.join()})`); g.addColorStop(1, '#1c1850'); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = md.sl; ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  G.light = { nightAt: st => nightness(clockOf(st)), depthMap, spell, moodOf, shade: S, glow, lightUp, grade, clockOf, DAY };
})();
