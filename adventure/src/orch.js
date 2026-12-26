'use strict';
// 國樂樂團：用程式把每個樂器的聲音一點一點算出來（不用任何錄音檔），再用 Web Audio 排程播放。曲子寫在 scores.js。
//   撥弦（古箏、琵琶、揚琴、大阮、古琴）：弦的物理模型——一小段雜音在一條「弦」上來回跑，每跑一圈就暗一點
//   吹、拉（笛子、簫、二胡、嗩吶、笙、低音胡琴）：一整句一起算，音和音之間會滑、會換氣、長音會抖
//   敲（大鼓、堂鼓、木魚、梆子、鈸、鑼、編鐘）：很多個泛音各自慢慢消失
// 這支的上半部（算聲音）沒有用到瀏覽器的東西，tools/music_check.js 可以直接在 node 裡把整首算成 wav 來檢查。
(function () {
  // 算聲音的部分整包放在 core 裡：同一份程式可以丟進背景執行緒（Worker）跑，不會卡到畫面
  function core() {
  const TAU = Math.PI * 2, hz = m => 440 * Math.pow(2, (m - 69) / 12), cl = (v, a, b) => v < a ? a : v > b ? b : v, sm = v => { v = cl(v, 0, 1); return v * v * (3 - 2 * v); };
  const TB = 8192, SIN = new Float32Array(TB + 1); for (let i = 0; i <= TB; i++) SIN[i] = Math.sin(i / TB * TAU);
  const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // 共振（木頭琴身）：在 f 附近加強 gain dB
  function peak(x, sr, f, q, db) { const A = Math.pow(10, db / 40), w = TAU * f / sr, al = Math.sin(w) / 2 / q, c = Math.cos(w), a0 = 1 + al / A, b0 = (1 + al * A) / a0, b1 = -2 * c / a0, b2 = (1 - al * A) / a0, a2 = (1 - al / A) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } }
  function hipass(x, sr, f) { const a = Math.exp(-TAU * f / sr); let l = 0, p = 0; for (let i = 0; i < x.length; i++) { const v = x[i]; l = a * (l + v - p); p = v; x[i] = l; } }
  function lopass(x, sr, f) { const a = 1 - Math.exp(-TAU * f / sr); let l = 0; for (let i = 0; i < x.length; i++) x[i] = l += a * (x[i] - l); }
  function norm(x, sr, tail) { let m = 1e-9; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); const n = x.length, f = Math.floor((tail || 0.03) * sr); for (let i = 0; i < n; i++) x[i] = x[i] / m * (i > n - f ? (n - i) / f : 1); return x; }

  // ───────────── 撥弦 ─────────────
  // t60：餘音幾秒（中央 C）；damp：高音消失多快；p、fc：泛音往上變小多快、多高以上聽不到；pick：撥在弦的哪裡；det：幾條弦、各差幾音分；nail：指甲聲；body：琴身共振；drop：剛撥下去音高偏高一點
  const PLUCK = {
    zheng: { t60: 3.6, damp: 0.2, p: 0.95, fc: 6500, pick: 0.13, det: [0, 2.5], nail: 0.1, drop: 0.12, len: 2.6, body: [[210, 1.2, 4], [430, 1.5, 3], [2400, 1.4, 4]] },
    pipa: { t60: 1.5, damp: 0.3, p: 0.75, fc: 6800, pick: 0.09, det: [0], nail: 0.32, drop: 0.2, len: 1.3, body: [[420, 1.4, 5], [900, 1.6, 4], [2100, 1.5, 4]] },
    yangqin: { t60: 2.2, damp: 0.24, p: 1, fc: 5600, pick: 0.17, det: [-3.5, 0, 4], nail: 0.12, drop: 0.05, len: 1.9, body: [[340, 1.2, 3], [1500, 1.3, 3], [3200, 1.4, 3]] },
    ruan: { t60: 2.4, damp: 0.42, p: 1.3, fc: 2600, pick: 0.22, det: [0], nail: 0.05, drop: 0.08, len: 1.9, body: [[110, 1.1, 4], [240, 1.4, 4], [700, 1.4, 2]] },
    qin: { t60: 5, damp: 0.4, p: 1.25, fc: 2200, pick: 0.2, det: [0], nail: 0.05, drop: 0.06, len: 4, body: [[95, 1.1, 4], [200, 1.3, 4], [520, 1.4, 2]] }
  };
  function pluck(P, m, v, sr, bend, seed) {
    const f = hz(m), n = Math.ceil(P.len * cl(1.25 - (m - 60) / 60, 0.6, 1.4) * sr), out = new Float32Array(n), R = rng(seed || 7);
    for (const c of P.det) {
      const D0 = sr / (f * Math.pow(2, c / 1200)), N = Math.ceil(D0 * 1.4) + 12, line = new Float32Array(N), L = Math.round(D0);
      const e2 = new Float32Array(L), fc = P.fc * (0.45 + 0.75 * v); let pw = 0; for (let k = 1; k * f < sr * 0.42 && k < L / 2; k++) { const A = (Math.abs(Math.sin(Math.PI * k * P.pick)) + 0.06) * Math.pow(k, -P.p) * Math.exp(-k * f / fc) * (0.85 + R() * 0.3), z = R() * 0.12 + 0.25; for (let i = 0; i < L; i++) { let q = k * i / L + z; q -= Math.floor(q); e2[i] += SIN[(q * TB) | 0] * A; } } // 撥在弦的 pick 處，各個泛音該有多大聲
      for (const q of e2) pw += q * q; pw = Math.sqrt(pw / L) || 1; for (let i = 0; i < L; i++) e2[i] /= pw;
      const s0 = cl(P.damp * Math.pow(261 / f, 0.65), 0.03, 0.5), s = Math.min(0.5, (1 - Math.sqrt(Math.max(0, 1 - 4 * s0 * (1 - s0) * (sr / 48000) ** 2))) / 2), g = Math.min(0.99995, Math.pow(10, -3 * D0 / (sr * P.t60 * Math.pow(261 / f, 0.4))) / Math.sqrt(1 - 2 * s * (1 - s) * (1 - Math.cos(TAU * f / sr)))); let w = 0, x1 = 0, D = D0 - s;
      for (let i = 0; i < n; i++) {
        if ((i & 31) === 0) { const t = i / sr; let st = P.drop * v * Math.exp(-t / 0.05); if (bend) st += bend(t); D = D0 / Math.pow(2, st / 12) - s; }
        let p = w - D; if (p < 0) p += N; const k = Math.floor(p), u = p - k, A = line[(k - 1 + N) % N], B = line[k % N], C = line[(k + 1) % N], E = line[(k + 2) % N];
        const x = -A * u * (u - 1) * (u - 2) / 6 + B * (u + 1) * (u - 1) * (u - 2) / 2 - C * (u + 1) * u * (u - 2) / 2 + E * (u + 1) * u * (u - 1) / 6, y = g * ((1 - s) * x + s * x1) + (i < L ? e2[i] : 0); x1 = x;
        line[w] = y; if (++w === N) w = 0; out[i] += y;
      }
    }
    if (P.nail) { let l = 0; const nl = Math.floor(0.012 * sr); for (let i = 0; i < nl; i++) { const q = R() * 2 - 1; l += 0.35 * (q - l); out[i] += (q - l) * P.nail * 3 * (1 - i / nl) * (0.5 + v); } }
    for (const [bf, q, db] of P.body) peak(out, sr, bf, q, db); hipass(out, sr, 40); return norm(out, sr, P.len * 0.35);
  }

  // ───────────── 吹、拉 ─────────────
  // h(k)：第 k 個泛音多大聲；form：共鳴在哪幾個頻率 [中心, 寬, 多強]；roll：多高以上開始變暗；noise：氣聲／弓毛聲；vib：[速度, 深度（音分）, 多久才開始抖]；glide：音和音之間滑多久；dip：換音時斷開多少；ens：幾個人一起
  const BLOW = {
    dizi: { K: 14, h: k => Math.pow(k, -1.15) * (k === 2 ? 1.25 : 1), form: [[3400, 1300, 2.4]], roll: 9000, noise: 0.05, att: 0.035, rel: 0.07, vib: [5.4, 13, 0.3], trem: 0.13, glide: 0.018, dip: 0.55, chiff: 0.3 },
    xiao: { K: 8, h: k => [0, 1, 0.3, 0.24, 0.07, 0.05, 0.02, 0.015, 0.01][k], form: [], roll: 5000, noise: 0.085, att: 0.09, rel: 0.16, vib: [4.6, 17, 0.35], trem: 0.17, glide: 0.035, dip: 0.4, chiff: 0.25 },
    erhu: { K: 26, h: k => 1 / k, form: [[480, 200, 0.8], [1150, 380, 1.9], [2500, 800, 1.7]], roll: 4100, noise: 0.03, att: 0.07, rel: 0.1, vib: [5.7, 24, 0.18], trem: 0.05, glide: 0.055, dip: 0.28, chiff: 0.1 },
    suona: { K: 22, h: k => Math.pow(k, -0.45), form: [[1050, 450, 2.2], [2700, 900, 1.6]], roll: 3600, noise: 0.02, att: 0.03, rel: 0.06, vib: [5.8, 20, 0.22], trem: 0.08, glide: 0.03, dip: 0.6, chiff: 0.12 },
    sheng: { K: 12, h: k => [0, 1, 0.55, 0.5, 0.26, 0.22, 0.12, 0.1, 0.06, 0.05, 0.03, 0.02, 0.02][k], form: [], roll: 3600, noise: 0.012, att: 0.35, rel: 0.5, vib: [4.2, 4, 0.5], trem: 0.1, glide: 0.02, dip: 0, chiff: 0 },
    gehu: { K: 22, h: k => 1 / k, form: [[260, 130, 0.8], [650, 260, 1]], roll: 1500, noise: 0.03, att: 0.05, rel: 0.09, vib: [5.2, 12, 0.3], trem: 0.03, glide: 0.03, dip: 0.6, chiff: 0.25, ens: [-6, 0, 7] }
  };
  // notes：[{ m 音高, d 秒, v 力度, o 裝飾音, s 連著唱（不換氣）, up 上面那個音差幾個半音 }]
  function blow(P, notes, sr, seed, tilt) {
    let T = 0; const N = notes.map(q => { const r = Object.assign({ t: T }, q); T += q.d; return r; }), n = Math.ceil((T + P.rel * 3) * sr), out = new Float32Array(n), R = rng(seed || 3), H = sr < 40000 ? 16 : 32, ens = P.ens || [0];
    for (const dc of ens) {
      let i0 = 0, pit = N[0].m, amp = 0, ph = R(), lfo = R() * 6, jit = 0, l1 = 0, l2 = 0, prevA = null; const hs = []; for (let k = 1; k <= P.K; k++) hs.push(P.h(k)); const cur = new Float32Array(P.K), inc = new Float32Array(P.K);
      for (let b = 0; b < n; b += H) {
        const t = b / sr; while (i0 < N.length - 1 && t >= N[i0 + 1].t) i0++; const q = N[i0], u = t - q.t, o = q.o || '';
        let tgt = q.m, gl = i0 === 0 && u < 0.02 ? 0.001 : q.s ? P.glide * 1.7 : P.glide;
        if (o.includes('^') && u < 0.065) { tgt = q.m + q.up; gl = 0.006; } else if (o.includes('^') && u < 0.12) gl = 0.012;
        if (o.includes('w')) { if (u > 0.07 && u < 0.14) { tgt = q.m + q.up; gl = 0.008; } else if (u < 0.22) gl = 0.008; }
        if (o.includes('/')) tgt = q.m - 2.2 * (1 - sm(u / 0.16));
        if (o.includes('~') && u < q.d * 0.72) { tgt = q.m + (Math.floor(u * 15) % 2 ? q.up : 0); gl = 0.007; }
        pit += (tgt - pit) * (1 - Math.exp(-H / sr / Math.max(0.001, gl * 0.6))); if (b === 0) pit = tgt;
        const [vr, vd, vw] = P.vib, long = q.d > 0.32 ? sm((u - vw) / 0.35) : 0; lfo += (vr + Math.sin(t * 1.7 + dc) * 0.35) * TAU * H / sr; jit += (R() - 0.5) * 1.2 - jit * 0.06; const vb = Math.sin(lfo), f = hz(pit + (vb * vd * long + jit * 0.8 + dc) / 100);
        // 音量：起音、換音時的小斷點、長音先強後弱、整句最後收掉
        let e = q.v * (q.d > 0.5 ? 0.86 + 0.2 * Math.sin(Math.PI * cl(u / q.d, 0, 1) * 0.9 + 0.2) : 1); if (i0 > 0 && !q.s) e *= 1 - P.dip * (1 - sm(u / 0.05)); if (i0 === 0) e *= sm(u / P.att); if (P.dip > 0.5 && !(N[i0 + 1] && N[i0 + 1].s) && i0 < N.length - 1) e *= 1 - P.dip * 0.5 * sm((u - q.d + 0.035) / 0.035);
        if (t > T) e = q.v * Math.max(0, 1 - (t - T) / P.rel) ** 1.6; e *= 1 + vb * P.trem * long; amp += (e - amp) * 0.35;
        const br = 0.55 + 0.6 * amp + (tilt || 0); let bad = false; for (let k = 0; k < P.K; k++) { const fk = f * (k + 1); let a = 0; if (fk < sr * 0.44) { a = hs[k]; let fm = 1; for (const [c, w, g] of P.form) { const z = (fk - c) / w; fm += g * Math.exp(-z * z); } a *= fm * Math.exp(-Math.pow(fk / (P.roll * br * 1.35), 1.5)); } a *= amp; if (prevA === null) cur[k] = a; inc[k] = (a - cur[k]) / H; } prevA = 1;
        const st = f / sr, na = P.noise * amp * (1 + P.chiff * 14 * Math.exp(-u / 0.03) * (q.s ? 0.2 : 1)), rf = 2 * Math.sin(Math.PI * cl(f * 2.1, 200, sr * 0.2) / sr), e1 = Math.min(n, b + H);
        for (let i = b; i < e1; i++) { ph += st; if (ph >= 1) ph -= 1; let y = 0; for (let k = 0; k < P.K; k++) { cur[k] += inc[k]; let z = ph * (k + 1); z -= Math.floor(z); y += cur[k] * SIN[(z * TB) | 0]; } const w = R() * 2 - 1; l1 += rf * l2; const hp = w - l1 - 0.7 * l2; l2 += rf * hp; out[i] += y + l2 * na * 2.2; }
      }
    }
    return norm(out, sr, 0.01);
  }

  // ───────────── 敲 ─────────────
  // 泛音 [倍率, 多大聲, 餘音幾秒]；drop：剛敲下去音高多高；nz：[雜音多大, 多久, 低通頻率]
  function modal(sr, f, modes, len, drop, dt, nz, seed) { const n = Math.ceil(len * sr), x = new Float32Array(n), R = rng(seed || 5); for (const [r, a, d] of modes) { let ph = R() * 0.1; for (let i = 0; i < n; i++) { const t = i / sr; ph += f * r * (1 + (drop || 0) * Math.exp(-t / (dt || 0.03))) / sr; ph -= Math.floor(ph); x[i] += SIN[(ph * TB) | 0] * a * Math.exp(-t / d); } } if (nz) { const z = new Float32Array(n); for (let i = 0; i < Math.min(n, nz[1] * sr * 7); i++) z[i] = (R() * 2 - 1) * Math.exp(-i / sr / nz[1]); lopass(z, sr, nz[2]); if (nz[3]) hipass(z, sr, nz[3]); let m = 1e-9; for (const q of z) m = Math.max(m, Math.abs(q)); for (let i = 0; i < n; i++) x[i] += z[i] / m * nz[0]; } for (let i = 0; i < 24; i++) x[i] *= i / 24; return norm(x, sr, len * 0.2); }
  const metal = (sr, len, f0, k, spread, dec, bloom, hp, slide, seed) => { const n = Math.ceil(len * sr), x = new Float32Array(n), R = rng(seed); for (let j = 0; j < k; j++) { const f = f0 * Math.pow(spread, j * (0.8 + R() * 0.4)), a = Math.pow(j + 1, -0.35) * (0.6 + R() * 0.7), d = dec / (1 + j * 0.16); let ph = R(); if (f > sr * 0.44) continue; for (let i = 0; i < n; i++) { const t = i / sr; ph += f * (1 + slide * Math.exp(-t / 0.35)) / sr; ph -= Math.floor(ph); x[i] += SIN[(ph * TB) | 0] * a * Math.exp(-t / d) * (1 - bloom * (j / k) * Math.exp(-t / 0.05)); } } for (let i = 0; i < Math.min(n, 0.05 * sr); i++) x[i] += (R() * 2 - 1) * 1.5 * Math.exp(-i / sr / 0.01); hipass(x, sr, hp); return norm(x, sr, len * 0.3); };
  const HIT = {
    dagu: sr => modal(sr, 58, [[1, 1, 0.42], [1.6, 0.5, 0.2], [2.2, 0.32, 0.13], [2.9, 0.2, 0.09], [4.1, 0.12, 0.05]], 1.3, 0.55, 0.035, [0.35, 0.012, 1800], 11),              // 大鼓
    tanggu: sr => modal(sr, 128, [[1, 1, 0.2], [1.59, 0.5, 0.12], [2.14, 0.35, 0.09], [2.92, 0.2, 0.06]], 0.6, 0.35, 0.025, [0.4, 0.01, 2600], 12),                          // 堂鼓
    rim: sr => modal(sr, 420, [[1, 0.8, 0.03], [2.3, 0.7, 0.022], [3.7, 0.5, 0.015]], 0.16, 0.1, 0.01, [0.6, 0.006, 5000, 600], 13),                                           // 鼓邊
    hand: sr => modal(sr, 210, [[1, 1, 0.11], [1.6, 0.4, 0.07], [2.4, 0.2, 0.04]], 0.35, 0.22, 0.02, [0.3, 0.008, 2200], 14),                                                // 手鼓
    muyu: sr => modal(sr, 560, [[1, 1, 0.055], [2.42, 0.32, 0.025], [3.9, 0.12, 0.012]], 0.25, 0.12, 0.012, [0.15, 0.004, 3500], 15),                                          // 木魚
    bang: sr => modal(sr, 1180, [[1, 1, 0.03], [1.52, 0.6, 0.022], [2.6, 0.25, 0.012]], 0.14, 0.03, 0.01, [0.2, 0.003, 6000, 800], 16),                                       // 梆子
    bo: sr => metal(sr, 0.9, 900, 26, 1.12, 0.32, 0.3, 1800, 0, 17), bos: sr => metal(sr, 0.14, 1300, 22, 1.12, 0.045, 0, 3000, 0, 18),                                     // 鈸：敞開、悶住
    luo: sr => metal(sr, 3.6, 148, 26, 1.13, 1.5, 0.9, 90, 0.045, 19), xluo: sr => metal(sr, 0.9, 620, 14, 1.17, 0.34, 0.2, 400, -0.07, 20),                                 // 大鑼、小鑼（小鑼音會往上彎）
    leaf: sr => { const n = Math.ceil(sr * 0.5), x = new Float32Array(n), R = rng(21); for (let j = 0; j < 9; j++) { const s = Math.floor(R() * 0.32 * sr), f = 1500 + R() * 2600, a = 0.4 + R() * 0.6; for (let i = 0; i < sr * 0.08; i++) if (s + i < n) x[s + i] += Math.sin(TAU * f * i / sr) * a * Math.exp(-i / sr / 0.012); } return norm(x, sr, 0.1); }, // 竹片
    drip: sr => { const n = Math.ceil(sr * 0.5), x = new Float32Array(n), R = rng(23); for (let j = 0; j < 3; j++) { const s = Math.floor((j * 0.11 + R() * 0.04) * sr), f = 900 + R() * 900; let ph = 0; for (let i = 0; s + i < n; i++) { const t = i / sr; ph += f * (1 + 0.5 * Math.min(1, t / 0.03)) / sr; x[s + i] += Math.sin(TAU * ph) * Math.exp(-t / 0.045) * Math.min(1, t / 0.002) * [1, 0.45, 0.25][j]; } } return norm(x, sr, 0.1); }, // 水滴
    thunder: sr => { const n = Math.ceil(sr * 5), x = new Float32Array(n), R = rng(24); for (let i = 0; i < n; i++) x[i] = R() * 2 - 1; lopass(x, sr, 150); lopass(x, sr, 220); for (let i = 0; i < n; i++) { const t = i / sr; x[i] *= sm(t / 0.08) * Math.exp(-t / 1.4) * (0.55 + 0.45 * Math.sin(t * 7 + Math.sin(t * 3.1) * 2)); } return norm(x, sr, 1); }, // 遠雷
    crackle: sr => { const n = Math.ceil(sr * 3), x = new Float32Array(n), R = rng(25); for (let j = 0; j < 46; j++) { const s = Math.floor(R() * 2.8 * sr), a = R() ** 3, d = 0.002 + R() * 0.004; for (let i = 0; i < sr * 0.03 && s + i < n; i++) x[s + i] += (R() * 2 - 1) * a * Math.exp(-i / sr / d); } hipass(x, sr, 900); return norm(x, sr, 0.3); }, // 火星
    tick: sr => modal(sr, 2300, [[1, 1, 0.012], [1.47, 0.7, 0.03], [2.6, 0.4, 0.02]], 0.16, 0, 0.01, [0.3, 0.002, 8000, 1500], 26), clank: sr => metal(sr, 0.5, 520, 9, 1.31, 0.12, 0, 300, 0, 27), // 齒輪、鐵器
    wind: sr => { const n = Math.ceil(sr * 9), x = new Float32Array(n), R = rng(22); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / sr, f = 420 + 260 * Math.sin(t * 0.9) + 120 * Math.sin(t * 2.3 + 1), k = 2 * Math.sin(Math.PI * f / sr); a += k * b; const h = R() * 2 - 1 - a - 0.55 * b; b += k * h; x[i] = b * Math.sin(Math.PI * i / n) ** 2 * (0.7 + 0.3 * Math.sin(t * 1.9)); } return norm(x, sr, 0.5); } // 風
  };
  const bell = (m, v, sr) => modal(sr, hz(m), [[1, 0.9, 1.3], [2, 0.5, 0.9], [2.41, 0.28, 0.5], [3.02, 0.22, 0.42], [4.5, 0.14, 0.22], [6.2, 0.08, 0.1]], 2.8, 0.004, 0.02, [0.12, 0.004, 6000, 900], 31); // 編鐘

  // 一個事件 → 一段聲音（單聲道）。key 一樣的可以重複用（整句旋律也是：同一句再唱一次不用重算）
  // 聲音偏暗的樂器只用一半的取樣率算（8 kHz 以上本來就幾乎沒有聲音）：快一倍、記憶體少一半
  const HALF = { gehu: 1, sheng: 1, xiao: 1, erhu: 1, ruan: 1, dagu: 1, tanggu: 1, thunder: 1, drip: 1 }, rateOf = (e, sr) => sr >= 40000 && HALF[e.hit || e.inst] ? sr / 2 : sr;
  function synth(e, sr, spb, tr) { // 回傳的取樣率是 rateOf(e, sr)。瀏覽器放慢一倍的聲音時高音會少一點，先補回來
    const r = rateOf(e, sr), x = render(e, r, spb, tr); if (r < sr) { let p = 0; for (let i = 0; i < x.length - 1; i++) { const v = x[i]; x[i] = v + 0.23 * (v - (p + x[i + 1]) / 2); p = v; } } return x;
  }
  function render(e, sr, spb, tr) { // spb：一個十六分音符幾秒；tr：整首移高幾個半音
    if (e.hit) return HIT[e.hit](sr);
    if (e.inst === 'bell') return bell(e.m + tr, e.v, sr);
    if (PLUCK[e.inst]) return pluck(PLUCK[e.inst], e.m + tr, e.v, sr, e.o && e.o.includes('/') ? t => -2 * (1 - sm(t / 0.13)) : e.o && e.o.includes('w') ? t => 0.45 * Math.sin(Math.max(0, t - 0.12) * TAU * 5.2) * sm((t - 0.12) / 0.2) : e.o && e.o.includes('u') ? t => 2 * sm((t - 0.16) / 0.12) : null, 7 + e.m * 13);
    return blow(BLOW[e.inst], e.ph.map(q => ({ m: q.m + tr, d: q.d * spb, v: q.v, o: q.o, s: q.s, up: q.up })), sr, 3 + e.ph.length * 7 + e.ph[0].m, e.tilt);
  }
  const keyOf = (e, spb, tr) => e.hit ? e.hit : e.ph ? e.inst + tr + '_' + Math.round(spb * 1e4) + '_' + (e.tilt || 0) + (e.pk || (e.pk = e.ph.map(q => [q.m, q.d, Math.round(q.v * 50), q.o, q.s ? 1 : 0, q.up].join()).join(';'))) : e.inst + (e.m + tr) + (e.o || '') + Math.round(e.v * 5);
  // 殘響：很多小回音，越後面越暗
  function impulse(sr, sec, dark) { const n = Math.ceil(sr * sec), L = new Float32Array(n), Q = new Float32Array(n); [L, Q].forEach((x, c) => { const R = rng(91 + c); let l = 0; for (let i = 0; i < n; i++) { const t = i / sr, a = 1 - Math.exp(-TAU * (dark * Math.exp(-t * 1.6) + 500) / sr); l += a * (R() * 2 - 1 - l); x[i] = l * Math.exp(-6.9 * t / sec) * sm(t / 0.012); } for (const [d, g] of [[0.011, 0.5], [0.019, 0.4], [0.031, 0.32], [0.043, 0.25]]) x[Math.floor((d + c * 0.0037) * sr)] += g * 0.6; let e = 0; for (const v of x) e += v * v; e = Math.sqrt(e); for (let i = 0; i < n; i++) x[i] /= e; }); return [L, Q]; }

  return { synth, rateOf, keyOf, impulse, PLUCK, BLOW, HIT, hz };
  }
  const D = core(), { synth, keyOf, impulse, rateOf } = D;

  // ───────────── 播放（瀏覽器） ─────────────
  const VOL = 0.9, AHEAD = 0.5, PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches, CAP = (PHONE ? 56 : 120) * 1048576; // AHEAD：先排好幾秒的音，畫面卡一下音樂也不會斷；CAP：算好的聲音最多留多少（位元組）
  let ac = null, out = null, rev = null, vol = 1, P = null, N = null, warmL = []; // P 正在放的，N 準備中的下一首（準備好才把 P 淡出）
  function setup() {
    ac = G.audio && G.audio(); if (!ac || ac.state !== 'running') return false; if (out) return true;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.22; lim.connect(ac.destination);
    out = ac.createGain(); out.gain.value = VOL * vol; const air = ac.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 3200; air.gain.value = 4; out.connect(air); air.connect(lim);
    rev = ac.createConvolver(); rev.normalize = false; rev.connect(out); const q = [ac.sampleRate, PHONE ? 1.5 : 2.2, 5200]; if (worker()) wk.postMessage(['ir', q]); else setIR(impulse(...q)); return true; // 殘響在背景算，好了再接上
  }
  function setIR([L, Q]) { const b = ac.createBuffer(2, L.length, ac.sampleRate); b.copyToChannel(L, 0); b.copyToChannel(Q, 1); rev.buffer = b; }
  // 算好的聲音放在 bank：{b 聲音, u 上次用到的時間, n 多大}；超過 CAP 就把最久沒用的丟掉（最近三秒用到的不丟）
  const bank = new Map(), stat = { late: 0, played: 0, made: 0, bytes: 0 };
  const toBuf = (x, r) => { const b = ac.createBuffer(1, x.length, r); b.copyToChannel(x, 0); return b; };
  function put(k, x, r) { if (bank.has(k)) return; bank.set(k, { b: toBuf(x, r), u: ac.currentTime, n: x.length * 4 }); stat.bytes += x.length * 4; stat.made++; if (stat.bytes > CAP) for (const [q, o] of [...bank].sort((a, b) => a[1].u - b[1].u)) { if (stat.bytes < CAP * 0.85 || o.u > ac.currentTime - 3) break; bank.delete(q); stat.bytes -= o.n; } }
  // 背景執行緒：每次 tick 重新列出還缺哪些音（req，照急不急排），一次只丟兩個過去，換曲時才不用等舊的算完；不能用背景執行緒的話就在原地算，一次算一個
  let wk = null, req = []; const busy = new Set(), asked = new Set();
  function worker() { if (wk !== null) return wk; try { wk = new Worker(URL.createObjectURL(new Blob(['const D = (' + core + ')(); onmessage = m => { if (m.data[0] === "ir") return postMessage(["ir", D.impulse(...m.data[1])]); const [k, e, sr, spb, tr] = m.data, x = D.synth(e, sr, spb, tr); postMessage([k, x, D.rateOf(e, sr)], [x.buffer]); };'], { type: 'text/javascript' }))); wk.onmessage = m => { const [k, x, r] = m.data; if (k === 'ir') return setIR(x); busy.delete(k); put(k, x, r); pump(); }; wk.onerror = () => { wk = false; busy.clear(); if (!rev.buffer) setIR(impulse(ac.sampleRate, 1, 5200)); }; } catch (e) { wk = false; } return wk; }
  function pump() { while (req.length && busy.size < 2) { const [k, e, M] = req.shift(); if (bank.has(k) || busy.has(k)) continue; if (worker()) { busy.add(k); wk.postMessage([k, { inst: e.inst, hit: e.hit, m: e.m, v: e.v, o: e.o, ph: e.ph, tilt: e.tilt }, ac.sampleRate, M.spb, M.tr]); } else { put(k, synth(e, ac.sampleRate, M.spb, M.tr), rateOf(e, ac.sampleRate)); break; } } }
  const key = (e, M) => { if (e.km !== M.id) { e.km = M.id; e.kk = keyOf(e, M.spb, M.tr); } return e.kk; };
  function need(e, M) { const k = key(e, M), o = bank.get(k); if (o) { o.u = ac.currentTime; return true; } if (!busy.has(k) && !asked.has(k)) { asked.add(k); req.push([k, e, M]); } return false; }
  const audible = (e, S, M) => { const l = S.tracks[e.tr].layer; return !l || M.on[l]; };
  function modeOf(S, name) { if (!S.modes[name]) name = Object.keys(S.modes)[0]; const m = S.modes[name]; return { name, id: S.name + (m.tempo || 1) + '_' + (m.key || 0), spb: 60 / (S.bpm * (m.tempo || 1)) / 4, tr: m.key || 0, on: m.on || {}, jump: m.jump, fade: m.fade }; }
  function bus() { const g = ac.createGain(); g.connect(out); const w = ac.createGain(); w.connect(rev); return { dry: g, wet: w }; }
  function mkTracks(S, M, B) { return S.tracks.map(T => { const g = ac.createGain(), p = ac.createStereoPanner(), s = ac.createGain(), on = !T.layer || M.on[T.layer]; g.gain.value = on ? 1 : 0; p.pan.value = T.pan || 0; s.gain.value = T.rev == null ? 0.25 : T.rev; g.connect(p); p.connect(B.dry); p.connect(s); s.connect(B.wet); return g; }); }
  const near = (S, M) => { const C = S.near || (S.near = {}); if (!C[M.id]) { C[M.id] = {}; for (const n in S.modes) { const q = modeOf(S, n); if (q.id === M.id) Object.assign(C[M.id], q.on); } } return C[M.id]; }; // 不用換速度和調子就能加進來的聲部
  const from = (S, t) => { let a = 0, b = S.ev.length; while (a < b) { const c = (a + b) >> 1; if (S.ev[c].t < t - 0.01) a = c + 1; else b = c; } return a; }; // 第 t 格是第幾個事件
  // 從第 t 格開始的一小段都算好了沒（還沒的順便排進去算）
  function primed(S, M, t, span) { let ok = true; for (let i = from(S, t); i < S.ev.length && S.ev[i].t < t + span; i++) if (audible(S.ev[i], S, M) && !need(S.ev[i], M)) ok = false; return ok; }
  function play(name, mode) { const S = G.scores[name]; if (!S || !setup()) return false; N = { S, M: modeOf(S, mode), name }; tick(); return true; }
  function kill(B, when, sec) { for (const g of [B.dry, B.wet]) { g.gain.setValueAtTime(1, when); g.gain.linearRampToValueAtTime(0, when + sec); } setTimeout(() => { B.dry.disconnect(); B.wet.disconnect(); }, (when - ac.currentTime + sec + 0.3) * 1000); }
  function stop(sec) { if (P) kill(P.B, ac.currentTime, sec || 0.6); P = N = null; }
  // 換狀態（白天→晚上、平常→發怒）：速度和調子一樣的，只把該有的聲部淡入淡出；不一樣的，等新的聲音算好、這一小節結束再換過去
  function setMode(name) {
    if (N) { N.M = modeOf(N.S, name); return; } if (!P) return; const M = modeOf(P.S, name); if (P.M.name === M.name) { P.want = null; return; }
    if (M.id === P.M.id) { P.S.tracks.forEach((T, i) => { if (T.layer) P.G[i].gain.setTargetAtTime(M.on[T.layer] ? 1 : 0, ac.currentTime, 0.35); }); P.M = M; P.want = null; return; }
    P.want = M; P.cutAt = null;
  }
  const pos = () => P ? P.base + (ac.currentTime - P.t0) / P.M.spb : 0;
  function tick() {
    if (!P && !N && !warmL.length || !setup()) return; req = []; asked.clear(); const now = ac.currentTime;
    if (P) run(now);
    if (N && primed(N.S, N.M, 0, 40)) { const L = N; if (P) kill(P.B, now, 0.5); N = null; const B = bus(); P = { S: L.S, M: L.M, name: L.name, B, G: mkTracks(L.S, L.M, B), i: 0, base: 0, t0: now + 0.1, want: null }; run(now); }
    if (P) for (const all of [false, true]) { const S = P.S, p = pos(); for (let j = P.i, w = 0; w < 500 && req.length < 24; j++, w++) { const wrap = j >= S.ev.length; if (wrap && S.once) break; const e = S.ev[wrap ? j - S.ev.length + from(S, S.loop * 16) : j]; if (!e || (wrap ? e.t + (S.bars - S.loop) * 16 : e.t) > p + 80) break; const l = S.tracks[e.tr].layer; if (!l || P.M.on[l] ? !all : all && near(S, P.M)[l]) need(e, P.M); } } // 後面的先算好；接著是隨時可能加進來的聲部（遇到妖怪、大招）
    for (const [S, M, t, n] of warmL) primed(S, M, t, n); pump();
  }
  function run(now) {
    const S = P.S; let M = P.M; if (P.want) { // 在小節線切過去
      if (P.cutAt == null) { const bar = Math.ceil((pos() + AHEAD / M.spb + 1) / 16) * 16, to = P.want.jump != null ? P.want.jump * 16 : bar >= S.bars * 16 ? S.loop * 16 : bar; if (primed(S, P.want, to, 34)) { P.cutAt = P.t0 + (bar - P.base) * M.spb; P.cutTo = to; } }
      if (P.cutAt != null && P.cutAt - now < 0.2) { const W = P.want, B = bus(), at = Math.max(now + 0.02, P.cutAt); kill(P.B, at, W.fade || 0.35); P = { S, M: W, B, name: P.name, G: mkTracks(S, W, B), i: from(S, P.cutTo), t0: at, base: P.cutTo, want: null }; M = W; }
    }
    const lim = P.want && P.cutAt != null ? P.cutAt - 0.02 : Infinity;
    for (;;) {
      if (P.i >= S.ev.length) { const end = P.t0 + (S.bars * 16 - P.base) * M.spb; if (S.once) { if (now > end + 1.5) { kill(P.B, now, 0.5); P = null; } break; } if (end > now + AHEAD + 0.2) break; P.t0 = end; P.base = S.loop * 16; P.i = from(S, S.loop * 16); continue; } // 回到循環的起點
      const e = S.ev[P.i], at = P.t0 + (e.t - P.base) * M.spb + (e.hz || 0); if (at > now + AHEAD || at > lim) break; if (!audible(e, S, M)) { P.i++; continue; }
      if (!need(e, M) && at > now - 0.06) break; P.i++; const o = bank.get(key(e, M)); if (!o || at < now - 0.1) { stat.late++; continue; } // 還沒算好：等一下；太晚了就跳過這個音
      stat.played++; const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = o.b; g.gain.value = e.g; src.connect(g); g.connect(P.G[e.tr]); src.start(Math.max(at, now)); if (e.cut) { const c = Math.max(at, now) + e.cut * M.spb; g.gain.setValueAtTime(e.g, c); g.gain.linearRampToValueAtTime(0, c + 0.12); src.stop(c + 0.15); }
    }
  }
  if (typeof setInterval !== 'undefined' && typeof window !== 'undefined' && typeof document !== 'undefined') setInterval(tick, 30);
  // 先把等一下可能要用的開頭算好：[[曲名, 狀態, 從第幾小節], …]（魔王戰的發怒、打倒魔王的小曲），要用的時候馬上接得上
  function warm(L) { warmL = L.filter(q => G.scores[q[0]]).map(([n, m, b]) => { const S = G.scores[n]; return [S, modeOf(S, m), (b || 0) * 16, 40]; }); }
  function audition(inst) { if (!setup()) return; const E = G.scores.demo(inst), g = ac.createGain(), s = ac.createGain(); s.gain.value = 0.25; g.gain.value = 0.55; g.connect(out); g.connect(s); s.connect(rev); let t = ac.currentTime + 0.1; for (const e of E) { const b = ac.createBufferSource(), q = ac.createGain(); b.buffer = toBuf(synth(e, ac.sampleRate, 0.15, 0), rateOf(e, ac.sampleRate)); q.gain.value = e.g; b.connect(q); q.connect(g); b.start(t + e.t * 0.15); } }
  G.orch = { stat, play, stop, setMode, warm, audition, setVol(v) { vol = v; if (out) out.gain.setTargetAtTime(VOL * v, ac.currentTime, 0.05); }, now: () => N ? { name: N.name, mode: N.M.name, want: null, wait: true, bar: 0, bars: N.S.bars } : P && { name: P.name, mode: P.M.name, want: P.want && P.want.name, wait: false, bar: pos() / 16, bars: P.S.bars }, dsp: Object.assign({ modeOf }, D) };
})();
