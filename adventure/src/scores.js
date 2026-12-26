'use strict';
// 曲譜：用簡譜寫，全部原創。orch.js 負責把它變成聲音。時間單位是十六分音符，一小節 16 個。
//   音：1～7（前面 # b 升降半音，後面 ' 高八度、, 低八度），*數字＝幾個十六分音符（不寫就是 2），r 休止，V 換氣，| 小節線（每小節要剛好 16，寫錯會報錯）
//   裝飾音寫在最前面：^ 倚音（先碰一下上面的音）、/ 從下面滑上來、~ 顫音、w 打音、_ 跟前一個音連著、% 輪指（撥弦連續彈）、> 重音
//   和弦：I ii iii IV V Vs vi III E5（E5 是只有根音和五度的空和弦，沙漠用；V 是大三和弦、Vs 是比較柔的掛留、III 是有升音的緊張和弦），一小節兩個就用 / 隔開
(function () {
  const MAJ = [0, 2, 4, 5, 7, 9, 11], PEN = [0, 2, 4, 7, 9], CH = { I: [0, 4, 7], I9: [0, 2, 7], ii: [2, 5, 9], iii: [4, 7, 11], IV: [5, 9, 0], IV9: [5, 9, 7], V: [7, 11, 2], Vs: [7, 0, 2], vi: [9, 0, 4], vi5: [9, 4, 2], III: [4, 8, 11], bII: [10, 2, 5], II: [2, 6, 9], viio: [11, 2, 5], E5: [4, 11, 11] };
  const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function parse(str, key) { // → [{t, d, m, o, s, up, v}]，休止不放進去；brk：這裡要換氣
    const L = []; let t = 0, bar = 0, brk = true; for (const k of str.trim().split(/\s+/)) {
      if (k === '|') { if (Math.abs(t - bar - 16) > 1e-6) throw new Error('小節長度不對：' + (t - bar) + ' 在 ' + str.slice(0, 60) + ' 第 ' + (Math.round(bar / 16) + 1) + ' 小節'); bar = t; continue; } if (k === 'V') { brk = true; continue; }
      const m = /^([\^\/~w%_>]*)(?:(r)|([#b]?)([1-7])([',]*))(?:\*([\d.]+))?$/.exec(k); if (!m) throw new Error('看不懂的音：' + k); const d = m[6] ? +m[6] : 2; if (m[2]) { t += d; brk = true; continue; }
      const pc = MAJ[m[4] - 1] + (m[3] === '#' ? 1 : m[3] === 'b' ? -1 : 0), oc = (m[5].match(/'/g) || []).length - (m[5].match(/,/g) || []).length, i = PEN.findIndex(q => q > pc % 12), up = i < 0 ? 12 - pc : PEN[i] - pc;
      L.push({ t, d, m: key + pc + 12 * oc, o: m[1], s: m[1].includes('_'), up: Math.max(1, up), brk, v: (m[1].includes('>') ? 1 : 0.86) * (t % 16 === 0 ? 1.05 : t % 8 === 0 ? 1 : 0.94) }); t += d; brk = false; }
    if (Math.abs(t - bar - 16) > 1e-6 && t !== bar) throw new Error('最後一小節長度不對：' + (t - bar) + ' ' + str.slice(-50)); L.len = t; return L;
  }
  const chords = s => s.trim().split(/[\s|]+/).map(c => c.split('/'));
  const at = (C, t) => { const b = C[Math.floor(t / 16) % C.length]; return b[Math.floor((t % 16) / 16 * b.length)]; };

  const LOW = { erhu: 55, dizi: 64, xiao: 56, suona: 57, gehu: 33 }; // 每種樂器吹／拉得到的最低音：太低就整段移高八度
  class Song {
    constructor(o) { Object.assign(this, { loop: 0, modes: { on: {} } }, o); this.tracks = []; this.ev = []; this.parts = []; this.R = rng(o.seed || 1); }
    sec(bar, name) { this.parts.push([bar, name]); }
    track(inst, o) { this.tracks.push(Object.assign({ inst, vol: 0.2 }, o)); return this.tracks.length - 1; }
    // 吹、拉的旋律：一口氣的音放在一起算
    sing(tr, bar, str, o) { o = o || {}; const T = this.tracks[tr], N = parse(str, this.key + 12 * (o.oct || 0)), low = LOW[T.inst] || 0; while (N.length && Math.min(...N.map(q => q.m)) < low) for (const q of N) q.m += 12; let ph = null, end = -1; for (const q of N) { if (q.brk || !ph || Math.abs(q.t - end) > 0.01) { ph = { t: bar * 16 + q.t, inst: T.inst, tr, ph: [], tilt: o.tilt || 0 }; this.ev.push(ph); } ph.ph.push({ m: q.m, d: q.d, v: Math.min(1, q.v), o: q.o, s: q.s, up: q.up }); end = q.t + q.d; ph.g = T.vol * (o.v || 1); } }
    note(tr, t, m, v, o, cut) { const T = this.tracks[tr]; this.ev.push({ t, inst: T.inst, tr, m, v: Math.min(1, v), g: T.vol * v, o: o || '', cut, hz: (this.R() - 0.5) * 0.014 + 0.007 }); }
    // 撥弦、編鐘彈旋律
    pick(tr, bar, str, o) { o = o || {}; for (const q of parse(str, this.key + 12 * (o.oct || 0))) { const t = bar * 16 + q.t, v = q.v * (o.v || 0.85); if (q.o.includes('%')) { const st = o.roll || 0.5; for (let i = 0; i < q.d / st - 0.01; i++) this.note(tr, t + i * st, q.m, v * (i ? 0.52 + 0.3 * Math.sin(Math.PI * i / (q.d / st)) : 0.9), '', 3); } else { if (q.o.includes('^')) this.note(tr, t - 0.45, q.m + q.up, v * 0.55, '', 0.4); this.note(tr, t, q.m, v, q.o.replace(/[^\/wu]/g, '') || (q.d >= 6 && o.vib !== false ? 'w' : '')); } } }
    // 伴奏：pat 一小節 16 格，數字是和弦音由低往高的第幾個（0 是最低的），. 是不彈；lo 是最低音的位置（相對主音）
    arp(tr, bar, n, C, pat, o) { o = o || {}; const P = [].concat(pat); for (let b = 0; b < n; b++) { const p = P[b % P.length].replace(/\s/g, ''); for (let i = 0; i < 16; i++) { const c = p[i]; if (!c || c === '.') continue; const S = CH[at(C, b * 16 + i)], L = []; for (let m = o.lo == null ? -12 : o.lo; L.length < 14; m++) if (S.includes(((m % 12) + 12) % 12)) L.push(m); this.note(tr, (bar + b) * 16 + i, this.key + L[parseInt(c, 16)], (o.v || 0.7) * (i % 8 === 0 ? 1.08 : i % 4 === 0 ? 0.98 : 0.86) * (0.93 + this.R() * 0.14), '', o.cut); } } }
    // 低音：r 根音、f 五度、o 高八度
    bass(tr, bar, n, C, pat, o) { o = o || {}; const P = [].concat(pat); for (let b = 0; b < n; b++) for (let i = 0; i < 16; i++) { const c = P[b % P.length][i]; if (!c || c === '.') continue; const S = CH[at(C, b * 16 + i)]; let r = S[0]; if (r > 6) r -= 12; const f = ((S.find(q => (q - S[0] + 24) % 12 === 7) == null ? S[0] : S[0] + 7) - S[0]); let m = this.key - 24 + r + (c === 'o' ? 12 : c === 'f' ? f : 0); if (m < 33) m += 12; const v = (o.v || 0.85) * (i % 8 ? 0.88 : 1); if (o.bow) this.ev.push({ t: (bar + b) * 16 + i, inst: this.tracks[tr].inst, tr, ph: [{ m: m + 12 * (o.oct || 0), d: o.bow, v: Math.min(1, v), o: '', up: 2 }], g: this.tracks[tr].vol * v }); else this.note(tr, (bar + b) * 16 + i, m + 12 * (o.oct || 0), v, '', o.cut); } }
    // 笙：每個和弦長長地鋪著
    pad(tr, bar, n, C, o) { o = o || {}; const lo = o.lo == null ? -5 : o.lo; for (let b = 0; b < n; b++) { const B = C[b % C.length], d = 16 / B.length; B.forEach((c, j) => { for (const p of new Set(CH[c])) { let m = p; while (m < lo) m += 12; while (m >= lo + 12) m -= 12; this.ev.push({ t: (bar + b) * 16 + j * d, inst: this.tracks[tr].inst, tr, ph: [{ m: this.key + m, d, v: 0.7, o: '', up: 2 }], g: this.tracks[tr].vol * (o.v || 1) }); } }); } }
    // 刮奏：五聲音階一路掃上去／下來，剛好在 bar:pos 結束
    gliss(tr, bar, pos, lo, hi, o) { o = o || {}; const L = []; for (let m = lo; m <= hi; m++) if (PEN.includes(((m % 12) + 12) % 12)) L.push(m); if (o.down) L.reverse(); const st = o.st || 0.42; L.forEach((m, i) => this.note(tr, bar * 16 + pos - (L.length - i) * st, this.key + m, (o.v || 0.6) * (0.45 + 0.55 * i / L.length), '')); }
    // 打擊：map 是 {字母: [樂器, 音量]}
    beat(tr, bar, n, pat, map, o) { o = o || {}; const P = [].concat(pat); for (let b = 0; b < n; b++) { const p = P[b % P.length].replace(/\s/g, ''); for (let i = 0; i < 16; i++) { const h = map[p[i]]; if (h) this.ev.push({ t: (bar + b) * 16 + i, hit: h[0], tr, g: this.tracks[tr].vol * h[1] * (o.v || 1) * (0.9 + this.R() * 0.2), hz: this.R() * 0.008 }); } } }
    hit(tr, t, h, v) { this.ev.push({ t, hit: h, tr, g: this.tracks[tr].vol * v }); }
    roll(tr, bar, pos, len, h, v0, v1, st) { for (let i = 0; i < len / st; i++) this.hit(tr, bar * 16 + pos + i * st, h, v0 + (v1 - v0) * i * st / len); }
    done() { for (const e of this.ev) e.g *= this.gain || 1; this.ev = this.ev.filter(e => e.t >= 0).sort((a, b) => a.t - b.t); return this; }
  }

  // ───────────── 主題（雲來主題）：標題、雲來鎮、魔王、結局都會用到 ─────────────
  const THEME_A = '3*6 5*2 6*4 5*4 | /1\'*6 6*2 5*8 | 6*4 ^1\'*2 6*2 5*4 3*4 | /2*12 r*4 | 3*6 5*2 6*4 1\'*4 | ^2\'*6 _3\'*2 1\'*8 | 6*4 5*2 3*2 2*4 5*4 | /1*12 r*4';
  const THEME_B = '6*6 1\'*2 2\'*4 1\'*4 | /3\'*6 _2\'*2 _1\'*4 6*4 | 5*4 6*2 _5*2 3*4 5*4 | /6*12 r*4 | 6*6 1\'*2 2\'*4 3\'*4 | /5\'*6 _3\'*2 2\'*8 | 1\'*4 2\'*2 _1\'*2 6*4 5*4 | /5*12 r*4';

  const THEME_DARK = '6*6 1\'*2 2\'*4 1\'*4 | /3\'*6 _2\'*2 1\'*8 | 2\'*4 3\' _2\' 1\'*4 6*4 | /7*12 r*4 | 6*6 1\'*2 2\'*4 3\'*4 | >/5\'*6 _3\'*2 2\'*8 | 1\'*4 7 _6 #5*4 7*4 | >/6*12 r*4'; // 副歌的黑暗版：和弦換成緊張的，魔王戰用

  // ───────────── 雲來鎮：D 宮調，笛子和古箏，熱鬧溫暖 ─────────────
  function town() {
    const S = new Song({ name: 'town', title: '雲來鎮', gain: 1.3, bpm: 96, key: 62, bars: 44, loop: 4, seed: 3, modes: { 白天: { on: { day: 1 } }, 晚上: { on: { night: 1 }, tempo: 0.86, fade: 1.2 } } });
    const CA = chords('I I IV/I Vs vi IV ii/Vs I'), CB = chords('vi I/vi I vi IV/vi Vs ii/IV Vs'), CI = chords('I IV Vs I');
    const zh = S.track('zheng', { vol: 0.44, pan: -0.28, rev: 0.3 }), yq = S.track('yangqin', { vol: 0.34, pan: 0.42, rev: 0.3, layer: 'day' }), rn = S.track('ruan', { vol: 0.42, pan: 0.05, rev: 0.12 }), sg = S.track('sheng', { vol: 0.03, pan: 0.15, rev: 0.5 });
    const dz = S.track('dizi', { vol: 0.23, pan: 0.12, rev: 0.38, layer: 'day' }), eh = S.track('erhu', { vol: 0.17, pan: -0.14, rev: 0.36, layer: 'day' }), xi = S.track('xiao', { vol: 0.17, pan: 0.08, rev: 0.55, layer: 'night' }), bl = S.track('bell', { vol: 0.17, pan: 0.35, rev: 0.6, layer: 'night' }), pc = S.track('perc', { vol: 0.36, pan: -0.05, rev: 0.14, layer: 'day' });
    const Z1 = ['0..2..3.4.3.2.3.', '0..2..3.5.4.3.2.'], Z2 = ['0.2.3.4.5.4.3.4.', '0.2.3.4.6.5.4.3.'];
    S.sec(0, '前奏'); S.arp(zh, 0, 4, CI, Z2, { lo: -12, v: 0.6 }); S.gliss(zh, 4, -0.5, -5, 24, { v: 0.5 }); S.arp(yq, 2, 2, CI.slice(2), '..4...5...4.5.6.', { lo: 0, v: 0.5 }); S.pad(sg, 0, 4, CI);
    const part = (bar, C, Z, o) => { S.arp(zh, bar, 8, C, Z, { lo: -12, v: o.z || 0.6 }); S.bass(rn, bar, 8, C, o.b || ['r.....r.f...r...', 'r.....r.f...o...'], { v: 0.8 }); S.pad(sg, bar, 8, C, { v: o.p || 1 }); if (o.y) S.arp(yq, bar, 8, C, o.y, { lo: 0, v: 0.5 }); if (o.k) S.beat(pc, bar, 8, o.k, { D: ['tanggu', 0.62], d: ['tanggu', 0.34], h: ['hand', 0.4], m: ['muyu', 0.28], b: ['bang', 0.16], s: ['bos', 0.2], x: ['bo', 0.22] }); };
    S.sec(4, '主題：笛子'); part(4, CA, Z1, { k: ['D..m..m.h..m..m.', 'D..m..m.h..mh.m.'], y: '..3...4...3...4.' }); S.sing(dz, 4, THEME_A, { oct: 0 }); S.pick(zh, 7, 'r*8 5 6 1\' 2\' | r*16 | r*16 | r*16 | r*6 5 3 2 1 2', { v: 0.6, oct: 0 });
    S.sec(12, '主題：二胡，笛子回應'); part(12, CA, Z2, { k: ['D..m.bm.h..m.bm.', 'D..m.bm.h.hmh.m.'], y: ['..4.5...4...5.4.', '..4.5...6.5.4...'] }); S.sing(eh, 12, THEME_A.replace('6*4 5*2 3*2 2*4 5*4', '6*2 _1\'*2 5*2 3*2 2*4 5*4')); S.sing(dz, 13, 'r*8 r*4 3\' _5\' | /6\'*6 _5\' 3\'*4 r*4 | r*6 5\' ~6\'*4 _5\' _3\' | 2\'*2 _3\'*2 5\'*4 r*8 | r*16 | r*16 | r*8 3\' _2\' 1\' _6', { v: 0.62 });
    S.sec(20, '副歌：二胡'); part(20, CB, Z2, { k: ['D...h.m.D..mh.m.', 'D...h.m.D.hmh.hh'], y: ['4.5.4...5.4.5...', '4.5.6...5.6.5...'], p: 1.4 }); S.sing(eh, 20, THEME_B, { v: 1.05 }); S.sing(dz, 24, '1\'*6 _3\'*2 6*4 1\'*4 | /2\'*6 _1\'*2 5\'*8 | 6*4 4\'*2 _3\'*2 1\'*4 ^1\'*4 | 2\'*4 3\' _5\' 6\' _5\' 3\' _2\'', { v: 0.6 });
    S.sec(28, '間奏：古箏、揚琴'); S.pad(sg, 28, 4, chords('IV/I I ii Vs')); S.bass(rn, 28, 4, chords('IV/I I ii Vs'), 'r.....r.f.......', { v: 0.75 }); S.arp(zh, 28, 4, chords('IV/I I ii Vs'), '0.2.3...2.3.....', { lo: -12, v: 0.45 }); S.pick(zh, 28, '^6*4 1\' 2\' /3\'*4 2\' 1\' | 5 6 1\' 6 w5*8 | ^2\'*4 1\' 6 5 6 1\' 2\' | /5\'*6 3\' 2\'*4 5*4', { v: 0.95 }); S.pick(yq, 28, 'r*8 1\' 6 1\' 3\' | r*8 3\' 5\' 3\' 1\' | r*8 6 1\' 2\' 4\' | %2\'*8 %5\'*8', { v: 0.6 }); S.beat(pc, 28, 4, ['m...m...m.m.m...', 'm...m...m.m.b.b.', 'm...m...m.m.m...', 'm...m...h.h.hhhh'], { m: ['muyu', 0.28], b: ['bang', 0.18], h: ['hand', 0.42] }); S.gliss(zh, 32, -0.5, -8, 24, { v: 0.6 });
    S.sec(32, '主題：大家一起'); part(32, CA, Z2, { k: ['D.hm.bmhD.hm.bm.', 'D.hm.bmhD.hmhhm.'], y: ['4.5.4.5.6.5.4.5.', '4.5.6.5.4.5.6.7.'], p: 1.5, z: 0.65, b: ['r..r..r.f...r.o.', 'r..r..r.f.f.o...'] }); S.sing(eh, 32, THEME_A, { v: 0.9 }); S.hit(pc, 512, 'bo', 0.35); S.hit(pc, 576, 'bo', 0.25);
    S.sing(dz, 32, '3\'*4 _2\' _3\' 5\' _6\' ^5\'*4 | /1\'\'*4 _6\' _5\' ~5\'*8 | 6\' _5\' 6\' _1\'\' 5\'*4 3\' _5\' | /2\'*10 _3\' r*4 | 3\'*4 _2\' _3\' 6\' _5\' ^1\'\'*4 | 2\'\'*4 _1\'\' _6\' ~1\'\'*8 | 6\'*4 5\' _3\' 2\' _3\' 5\' _2\' | /1\'*12 r*4'.replace(/''/g, '\''), { v: 0.72 });
    S.sec(40, '尾奏'); S.arp(zh, 40, 4, CI, Z1, { lo: -12, v: 0.55 }); S.bass(rn, 40, 4, CI, 'r.....r.f.......', { v: 0.75 }); S.pad(sg, 40, 4, CI); S.sing(dz, 40, 'r*4 5*2 _6*2 ^1\'*4 6*4 | 5*12 r*4 | r*4 2\'*2 _3\'*2 5\'*4 3\' _2\' | /1\'*12 r*4', { v: 0.7 }); S.beat(pc, 40, 4, 'D..m..m.h..m..m.', { D: ['tanggu', 0.5], h: ['hand', 0.35], m: ['muyu', 0.26] }); S.gliss(zh, 44, -0.5, -5, 19, { v: 0.45 });
    // 晚上：洞簫吹同一段主題（慢一點、低一點），編鐘點綴，打擊全部休息
    S.sing(xi, 4, THEME_A); S.sing(xi, 12, 'r*16 | r*8 3*4 5*4 | /6*12 r*4 | r*8 2*4 3*4 | /5*12 r*4 | r*16 | 6*8 _5*4 3*4 | /1*14 r*2'); S.sing(xi, 20, THEME_B, { oct: -1, v: 1.05 }); S.sing(xi, 32, THEME_A, { v: 0.95 });
    for (const [b, p] of [[0, 4], [2, 9], [4, 0], [6, 9], [8, 4], [11, 12], [12, 0], [14, 7], [16, 4], [18, 5], [20, 9], [22, 12], [24, 9], [26, 5], [28, 9], [30, 14], [32, 12], [34, 9], [36, 4], [39, 12], [40, 12], [42, 7]]) { S.note(bl, b * 16, S.key + 12 + p % 12, 0.7); S.note(bl, b * 16 + 6, S.key + 24 + (PEN.includes(p % 12) ? p % 12 : 0), 0.45); }
    return S.done();
  }

  // ───────────── 迷霧竹林：E 羽調，洞簫和古琴，安靜神祕；遇到妖怪時加上鼓和琵琶 ─────────────
  function forest() {
    const S = new Song({ name: 'forest', title: '迷霧竹林', gain: 0.72, bpm: 70, key: 67, bars: 40, loop: 2, seed: 9, modes: { 平常: { on: {} }, 遇到妖怪: { on: { foe: 1 } } } });
    const A = 'r*2 6,*6 1*4 2*4 | /3*12 r*4 | 5*6 _3*2 2*4 _1*4 | /6,*12 r*4 | 6,*4 _1*4 3*6 _5*2 | ^6*10 _5*2 3*4 | 2*6 _3*2 1*4 _2*4 | /6,*14 r*2', B = '6*8 1\'*4 _6*4 | ^5*6 _3*2 5*8 | 3*4 5*2 _3*2 2*4 _1*4 | /2*12 r*4 | 3*6 _5*2 /6*8 | 1\'*6 _2\'*2 ~6*8 | 5*4 _3*4 2*4 _1*4 | /6,*14 r*2';
    const CA = chords('vi vi5 I vi IV/I vi ii/Vs vi'), CB = chords('IV I I/ii ii vi5 IV I/ii vi'), C0 = chords('vi5 vi5'), C4 = chords('vi I/IV I vi5');
    const xi = S.track('xiao', { vol: 0.17, pan: 0.06, rev: 0.6 }), qn = S.track('qin', { vol: 0.55, pan: -0.2, rev: 0.4 }), zh = S.track('zheng', { vol: 0.6, pan: 0.34, rev: 0.6 }), sg = S.track('sheng', { vol: 0.04, pan: -0.1, rev: 0.7 }), bl = S.track('bell', { vol: 0.18, pan: 0.45, rev: 0.8 }), eh = S.track('erhu', { vol: 0.17, pan: -0.3, rev: 0.6 }), am = S.track('air', { vol: 0.085, pan: 0, rev: 0.3 }), bb = S.track('bamboo', { vol: 0.09, pan: -0.5, rev: 0.6 });
    const pc = S.track('perc', { vol: 0.55, pan: 0, rev: 0.3, layer: 'foe' }), pp = S.track('pipa', { vol: 0.42, pan: 0.3, rev: 0.25, layer: 'foe' }), gh = S.track('gehu', { vol: 0.19, pan: -0.15, rev: 0.25, layer: 'foe' });
    const Q = ['0.....2.3.......', '0...2...3.....2.'], Zs = ['....4...5...7...', '......5...6.4...'];
    for (let b = 0; b < 40; b += 2) S.hit(am, b * 16 + 2, 'wind', b % 4 ? 0.7 : 1); for (const [b, p] of [[1, 12], [5, 14], [9, 13], [13, 6], [19, 13], [22, 4], [27, 13], [31, 14], [35, 6], [38, 10]]) S.hit(bb, b * 16 + p, 'leaf', 0.8);
    const under = (bar, n, C, o) => { S.arp(qn, bar, n, C, Q, { lo: -24, v: 0.62 }); S.pad(sg, bar, n, C, { v: (o || {}).p || 1, lo: -8 }); if (o && o.z) S.arp(zh, bar, n, C, Zs, { lo: -5, v: 0.5 }); };
    S.sec(0, '前奏：古琴、風'); under(0, 2, C0); S.pick(qn, 0, 'r*8 /3,*8 | r*4 2,*4 /3,*8', { v: 0.7 }); S.note(bl, 16, 76 + 12, 0.6);
    S.sec(2, '主題：洞簫'); under(2, 8, CA); S.sing(xi, 2, A); [[3, 12, 9], [5, 12, 4], [7, 12, 7], [9, 8, 9]].forEach(([b, p, m]) => S.note(bl, b * 16 + p, 67 + 12 + m, 0.55));
    S.sec(10, '間奏：古琴'); under(10, 4, C4); S.pick(qn, 10, '/6,*6 1*2 w2*8 | 3*4 2 1 /6,*8 | 5,*4 6, 1 w2*4 1*4 | /3*14 r*2', { v: 0.85 }); S.gliss(zh, 14, 0, 2, 26, { v: 0.4, st: 0.5 });
    S.sec(14, '第二段：洞簫高音'); under(14, 8, CB, { z: 1, p: 1.3 }); S.sing(xi, 14, B, { v: 1.05 }); S.sing(eh, 17, 'r*8 6,*4 _7,*4 | /1*8 _7,*4 _6,*4 | 6,*12 r*4 | 2*8 _1*8 | /6,*14 r*2', { v: 0.8 });
    S.sec(22, '主題再現：加古箏'); under(22, 8, CA, { z: 1, p: 1.2 }); S.sing(xi, 22, A.replace('r*2 6,*6', '3,*2 _5,*2 6,*4').replace('5*6 _3*2', '5*4 _6*2 _3*2')); S.sing(eh, 22, '6,*16 | r*4 3,*4 _5,*8 | 5,*16 | r*4 1*4 _6,*8 | 1*16 | 6,*8 _1*8 | 2*8 _1*8 | /6,*14 r*2', { v: 0.62 });
    S.sec(30, '第三段：二胡'); under(30, 8, CB, { z: 1, p: 1.3 }); S.sing(eh, 30, B, { oct: 0, v: 1.05 }); S.sing(xi, 31, 'r*8 1*4 _2*4 | /3*8 r*8 | r*4 6*4 _5*4 _4*4 | 3*12 r*4 | r*8 3\'*4 _1\'*4 | /2\'*12 r*4 | r*8 1*4 _6,*4', { v: 0.62 });
    S.sec(38, '尾奏'); under(38, 2, C0); S.pick(qn, 38, 'r*4 5,*4 w6,*8 | r*4 2,*4 /3,*8', { v: 0.7 }); S.note(bl, 39 * 16, 88, 0.5);
    // 遇到妖怪：低鼓像心跳，琵琶、低音胡琴一直往前推
    S.beat(pc, 0, 40, ['D.....d.D..d..t.', 'D.....d.D..d.tt.'], { D: ['dagu', 0.8], d: ['dagu', 0.45], t: ['tanggu', 0.36] }); const CC = [].concat(C0, CA, C4, CB, CA, CB, C0); S.arp(pp, 0, 40, CC, ['0.0.3.0.0.2.0.3.', '0.0.3.0.0.4.3.2.'], { lo: -15, v: 0.62, cut: 2.4 }); S.bass(gh, 0, 40, CC, 'r.r...r.r.r...r.', { bow: 1.5, oct: 0 });
    return S.done();
  }

  // ───────────── 魔王戰：D 小調，戰鼓、琵琶、嗩吶；發怒後升高、變快、加鼓 ─────────────
  function boss() {
    const R = { drv: 1, rage: 1 }, S = new Song({ name: 'b_bamboo', title: '青竹妖', gain: 0.95, bpm: 138, key: 65, bars: 40, loop: 4, seed: 5, modes: { 平常: { on: {} }, 發怒: { on: { rage: 1 }, tempo: 1.1, key: 2, jump: 28, fade: 0.25 }, 大招: { on: { rage: 1, ult: 1 }, tempo: 1.1, key: 2 } } });
    const A = '>6,*4 6, 1 2*4 3*4 | >6*6 _5 ^3*8 | 1*4 1 2 4*4 6*4 | >5*6 _4 5 3 2*4 | >6*4 6 5 6*4 1\'*4 | >2\'*6 _1\' 6*4 4*4 | /3*4 #5*4 ~7*8 | >/6*12 r*4', C8 = '>6*3 >6*3 >6*2 r*2 5 6 1\' | >2\'*3 >2\'*3 >1\'*2 r*2 6 1\' 2\' | >3\'*3 >3\'*3 >2\'*2 r*2 1\' 2\' 3\' | >/3\'*4 #5*4 ~7*8 | >6*3 >6*3 >6*2 r*2 5 6 1\' | >4\'*3 >4\'*3 >3\'*2 r*2 2\' 1\' 6 | >7*4 #5*4 3*4 #5*4 | >/6*12 r*4';
    const CA = chords('vi vi IV V vi ii III vi'), CB = chords('vi I/IV ii III vi V vi/III vi'), CC = chords('vi ii vi III vi ii III vi'), C4 = chords('vi vi bII III');
    const pp = S.track('pipa', { vol: 0.38, pan: -0.35, rev: 0.16 }), gh = S.track('gehu', { vol: 0.2, pan: 0.12, rev: 0.16 }), rn = S.track('ruan', { vol: 0.36, pan: 0, rev: 0.08 }), pc = S.track('perc', { vol: 0.46, pan: 0, rev: 0.2 }), sn = S.track('suona', { vol: 0.19, pan: 0.16, rev: 0.34 }), eh = S.track('erhu', { vol: 0.19, pan: -0.16, rev: 0.34 }), dz = S.track('dizi', { vol: 0.16, pan: 0.32, rev: 0.4 }), sg = S.track('sheng', { vol: 0.036, pan: -0.05, rev: 0.4 }), yq = S.track('yangqin', { vol: 0.46, pan: 0.42, rev: 0.24 });
    const rg = S.track('perc', { vol: 0.42, pan: 0.18, rev: 0.2, layer: 'rage' }), rp = S.track('pipa', { vol: 0.36, pan: 0.45, rev: 0.2, layer: 'rage' }), rs = S.track('suona', { vol: 0.11, pan: -0.25, rev: 0.4, layer: 'rage' }), ug = S.track('perc', { vol: 0.5, pan: -0.1, rev: 0.4, layer: 'ult' }), ub = S.track('bell', { vol: 0.16, pan: 0.1, rev: 0.7, layer: 'ult' }), ue = S.track('erhu', { vol: 0.1, pan: 0.3, rev: 0.6, layer: 'ult' });
    const M = { D: ['dagu', 1], d: ['dagu', 0.55], T: ['tanggu', 0.62], t: ['tanggu', 0.36], r: ['rim', 0.24], s: ['bos', 0.2], x: ['bo', 0.34], L: ['luo', 0.5], l: ['xluo', 0.3] };
    const O1 = ['0010 0020 0010 3020', '0010 0020 0030 2010'].map(q => q.replace(/ /g, '')), drive = (bar, n, C, o) => { S.arp(pp, bar, n, C, o.o || O1, { lo: -15, v: o.pv || 0.66, cut: 1.6 }); S.bass(gh, bar, n, C, o.g || 'r.rrr.r.r.rrr.r.', { bow: 0.95 }); S.bass(rn, bar, n, C, o.b || 'r...r...r...r.o.', { v: 0.85, cut: 3 }); if (o.k) S.beat(pc, bar, n, o.k, M); if (o.p) S.pad(sg, bar, n, C, { v: o.p }); };
    const K1 = ['D..rd.r.D.r.d.rs', 'D..rd.r.D.r.dTts'], K2 = ['D.srd.srD.srd.sr', 'D.srd.srD.TrTtTt'];
    S.sec(0, '前奏：戰鼓'); S.hit(pc, 0, 'luo', 0.6); S.beat(pc, 0, 4, ['D.....d.D.......', 'D.....d.D...d.d.', 'D..d..D.d.D.d...', 'D..d..D.DdTtTtTT'], M); S.arp(pp, 2, 2, C4.slice(2), O1, { lo: -15, v: 0.55, cut: 1.6 }); S.sing(gh, 0, '6,,*16 | _6,,*16 | b7,,*16 | 3,,*8 #5,,*8', { v: 0.8 });
    S.sec(4, '主題：嗩吶'); drive(4, 8, CA, { k: K1, p: 1 }); S.hit(pc, 64, 'bo', 0.36); S.sing(sn, 4, A); S.sing(eh, 4, A, { v: 0.7 });
    S.sec(12, '第二段：雲來主題（黑暗版）'); drive(12, 8, CB, { k: ['D...r.r.d...r.r.', 'D...r.r.d.r.r.rr'], p: 1.5, b: 'r.....r.r...f...', pv: 0.55 }); S.hit(pc, 192, 'luo', 0.35); S.sing(eh, 12, THEME_DARK, { v: 1.1 }); S.arp(yq, 12, 8, CB, ['4.5.6.5.4.5.6.5.', '4.5.6.7.6.5.4.5.'], { lo: 0, v: 0.55 });
    S.sec(20, '高潮：全體'); drive(20, 8, CC, { k: K2, p: 1.6, g: 'r..r..r.r.r.r.r.', b: 'r..r..r.r...r.o.' }); S.hit(pc, 320, 'bo', 0.45); S.hit(pc, 384, 'bo', 0.4); S.sing(sn, 20, C8); S.sing(eh, 20, C8, { v: 0.72 }); S.sing(dz, 20, C8, { oct: 0, v: 0.8 });
    S.sec(28, '鼓的間奏'); S.hit(pc, 448, 'luo', 0.65); S.beat(pc, 28, 4, ['D..D..D.d.Tt.tT.', 'D..D..D.TtTt.tT.', 'D.d.D.d.DdDdT.T.', 'DdDdTtTtDDTTTTTT'], M); S.sing(gh, 28, '6,,*16 | _6,,*16 | b7,,*16 | 3,,*8 #5,,*8', { v: 0.9 }); S.pick(pp, 28, '>%6,*6 r*2 6, 1 2 1 | >%6,*6 r*2 3 2 1 2 | >%b7,*6 r*2 b7, 2 4 2 | 3 #5 7 #5 7 3\' %3\'*4', { v: 0.95 });
    S.sec(32, '主題再現'); drive(32, 8, CA, { k: K2, p: 1.5 }); S.hit(pc, 512, 'bo', 0.45); S.hit(pc, 576, 'bo', 0.36); S.sing(sn, 32, A, { v: 1.05 }); S.sing(eh, 32, A, { oct: 0, v: 0.8 }); S.sing(dz, 33, 'r*8 3\'*4 _6\'*4 | r*16 | r*8 r*4 5\' _3\' | r*16 | r*8 6\'*4 _4\'*4 | r*16 | r*4 3\' _6\' ~3\'*8', { oct: 0, v: 0.6 });
    // 發怒：十六分音符的堂鼓、琵琶輪指、高八度的嗩吶
    S.beat(rg, 0, 40, ['TttrTttrTttrTtTt', 'TttrTttrTtTtTTTT'], M, { v: 0.9 }); S.beat(rg, 4, 36, ['l.......s.......', '........s...l...'], M); const ALL = [].concat(C4, CA, CB, CC, C4, CA); S.arp(rp, 0, 40, ALL, ['4445444644454447', '4445444644474645'], { lo: -15, v: 0.55, cut: 1.2 });
    S.sing(rs, 12, THEME_DARK, { v: 0.9 }); S.sing(rs, 6, 'r*8 4*4 _6*4 | r*16 | r*8 3*4 _6*4 | r*16 | r*16 | r*8 6*2 7*2 1\'*4', { v: 0.8 });
    // 大招：大鑼、鼓越滾越大聲、編鐘、高音顫弓
    for (let b = 0; b < 40; b += 4) { S.hit(ug, b * 16, 'luo', 0.7); S.roll(ug, b + 2, 0, 32, 'dagu', 0.18, 0.75, 1); S.roll(ug, b + 3, 0, 16, 'bos', 0.06, 0.32, 1); } for (let b = 0; b < 40; b++) { const c = CH[ALL[b][0]]; S.note(ub, b * 16, S.key + 12 + c[0] % 12, 0.8); S.note(ub, b * 16 + 8, S.key + 12 + c[2] % 12, 0.6); S.ev.push({ t: b * 16, inst: 'erhu', tr: ue, ph: Array.from({ length: 16 }, () => ({ m: S.key + 12 + c[2] % 12, d: 1, v: 0.75, o: '', up: 1 })), g: S.tracks[ue].vol }); }
    return S.done();
  }
  // 單獨試聽一種樂器：都彈同一句
  function demo(inst) {
    const S = new Song({ name: 'demo', key: inst === 'ruan' || inst === 'qin' || inst === 'gehu' ? 50 : inst === 'dizi' ? 74 : 62, bars: 4 }), tr = S.track(inst, { vol: 0.5 });
    if (inst === 'perc') { ['dagu', 'dagu', 'tanggu', 'tanggu', 'hand', 'hand', 'rim', 'muyu', 'muyu', 'bang', 'bos', 'bo', 'xluo', 'luo'].forEach((h, i) => S.hit(tr, i * 4, h, 0.9)); return S.done().ev; }
    const L = '3*6 5*2 6*4 5*4 | /1\'*6 6*2 5*8 | 6*4 ^1\'*2 6*2 5*4 3*4 | /2*12 r*4'; if (inst === 'sheng') S.pad(tr, 0, 4, chords('I vi IV Vs'), { v: 0.7 }); else if (['dizi', 'xiao', 'erhu', 'suona', 'gehu'].includes(inst)) S.sing(tr, 0, L, {}); else S.pick(tr, 0, L.replace('5*8', inst === 'pipa' || inst === 'yangqin' ? '%5*8' : '5*8'), { v: 0.9 }); return S.done().ev;
  }
  // 用到哪首才寫哪首（一開始就全部寫好會慢）
  G.scores = { demo, CH, chords, names: [], add(name, f) { let S = null; this.names.push(name); Object.defineProperty(this, name, { get: () => S || (S = f()), enumerable: true }); } };
  G.scores.add('town', town); G.scores.add('forest', forest); G.scores.add('b_bamboo', boss);
  G.scoreKit = { Song, PEN, THEME_A, THEME_B, THEME_DARK };
})();
