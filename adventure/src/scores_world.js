'use strict';
// 各區、迷宮、魔王的曲子（簡譜寫法和工具見 scores.js）。
// 每個地區三首是一家：地區曲有自己的旋律（MEL）和主奏樂器；迷宮用同一段旋律的陰暗版（dark）；魔王戰第二段再把它唱回來。
(function () {
  const { Song, THEME_A, THEME_B, THEME_DARK } = G.scoreKit, { CH, chords } = G.scores, BLOWN = ['dizi', 'xiao', 'erhu', 'suona', 'sheng', 'gehu'];
  // 樂器預設：音量、左右、殘響
  const KIT = { zheng: [0.44, -0.28, 0.32], yangqin: [0.36, 0.42, 0.3], ruan: [0.42, 0.04, 0.12], sheng: [0.036, 0.12, 0.5], dizi: [0.2, 0.12, 0.4], erhu: [0.17, -0.14, 0.38], xiao: [0.17, 0.06, 0.55], suona: [0.16, 0.16, 0.36], pipa: [0.42, -0.34, 0.2], gehu: [0.19, 0.1, 0.22], qin: [0.55, -0.2, 0.4], bell: [0.19, 0.38, 0.65], perc: [0.42, 0, 0.2], fx: [0.2, -0.4, 0.6] };
  const DRUM = { D: ['dagu', 0.9], d: ['dagu', 0.48], T: ['tanggu', 0.62], t: ['tanggu', 0.36], H: ['hand', 0.6], h: ['hand', 0.36], r: ['rim', 0.24], s: ['bos', 0.2], x: ['bo', 0.32], m: ['muyu', 0.32], n: ['muyu', 0.2], b: ['bang', 0.2], c: ['tick', 0.2], k: ['clank', 0.22], L: ['luo', 0.45], l: ['xluo', 0.28] };
  // 五聲音階往下移一格：明亮的旋律會變成陰暗的（1→6、2→1、3→2、5→3、6→5）
  const dark = s => s.split(/\s+/).map(k => k.replace(/^([\^\/~w%_>]*)#?([1-7])([',]*)/, (_, o, n, q) => { const t = { 1: '6', 2: '1', 3: '2', 4: '2', 5: '3', 6: '5', 7: '5' }[n]; if (n === '1') q = q.includes("'") ? q.slice(1) : q + ','; return o + t + q; })).join(' ');
  // 把一張表變成一首曲子。tr：{代號: [樂器, 額外設定]}；secs：[段落名, 幾小節, 和弦, {代號: 要做的事}]
  //   要做的事：m 旋律｜a 伴奏分解和弦｜b 低音｜p 鋪長音｜k 打擊｜g 刮奏｜h 單獨的聲響 [[小節, 第幾格, 聲音, 多大聲]]；at 從第幾小節開始
  function make(o, tr, secs) {
    const S = new Song(Object.assign({ seed: o.name.length * 7 + o.bpm }, o)), id = {}; S.CC = [];
    for (const k in tr) { const [inst, x] = [].concat(tr[k]), K = KIT[inst] || KIT.perc; id[k] = S.track(inst, Object.assign({ vol: K[0], pan: K[1], rev: K[2] }, x)); }
    let bar = 0; for (const [title, n, cs, parts] of secs) { const C = chords(cs); S.sec(bar, title); for (let b = 0; b < n; b++) S.CC.push(C[b % C.length]);
      for (const k in parts) for (const q of [].concat(parts[k])) { if (id[k] == null) throw new Error('沒有這個聲部：' + k); const at = bar + (q.at || 0), c = q.C ? chords(q.C) : C, len = q.n || n - (q.at || 0), ins = S.tracks[id[k]].inst;
        if (q.m) (BLOWN.includes(ins) ? S.sing : S.pick).call(S, id[k], at, q.m, q); if (q.a) S.arp(id[k], at, len, c, q.a, q); if (q.b) S.bass(id[k], at, len, c, q.b, q); if (q.p) S.pad(id[k], at, len, c, { v: q.p, lo: q.lo }); if (q.k) S.beat(id[k], at, len, q.k, DRUM, q); if (q.g) S.gliss(id[k], at, q.g[0], q.g[1], q.g[2], { v: q.v, down: q.down }); if (q.h) for (const [b, p, h, v] of q.h) S.hit(id[k], (at + b) * 16 + p, h, v); }
      bar += n; }
    S.bars = bar; S.id = id; return S;
  }
  // 遇到妖怪時疊上去的聲部：低鼓、琵琶、低音胡琴
  function foe(S, k, a, g) { const T = (i, v) => { const K = KIT[i]; return S.track(i, { vol: K[0] * v, pan: i === 'pipa' ? 0.34 : -0.12, rev: 0.25, layer: 'foe' }); }, p = T('perc', 1.15), q = T('pipa', 0.95), h = T('gehu', 0.95); S.beat(p, 0, S.bars, k || ['D.....d.D..d..t.', 'D.....d.D..d.tt.'], DRUM); S.arp(q, 0, S.bars, S.CC, a || ['0.0.3.0.0.2.0.3.', '0.0.3.0.0.4.3.2.'], { lo: -15, v: 0.62, cut: 2.2 }); S.bass(h, 0, S.bars, S.CC, g || 'r.r...r.r.r...r.', { bow: 1.5 }); }
  // 晚上：打擊和亮的伴奏休息（layer: day），換成稀疏的編鐘
  function night(S) { const b = S.track('bell', { vol: 0.17, pan: 0.36, rev: 0.7, layer: 'night' }); for (let i = 0; i < S.bars; i++) { const c = CH[S.CC[i][0]]; S.note(b, i * 16, S.key + 12 + c[i % 3], 0.65); if (i % 2) S.note(b, i * 16 + 6, S.key + 12 + c[(i + 1) % 3], 0.45); } }
  const MODES = { 白天: { on: { day: 1 } }, 晚上: { on: { night: 1 } }, 遇到妖怪: { on: { day: 1, foe: 1 } }, 晚上遇到妖怪: { on: { night: 1, foe: 1 } } };
  const area = (name, title, o, tr, secs, f) => G.scores.add(name, () => { const S = make(Object.assign({ name, title, loop: secs[0][1], modes: MODES }, o), tr, secs); foe(S, ...(f || [])); night(S); return S.done(); });
  const dun = (name, title, o, tr, secs, f) => G.scores.add(name, () => { const S = make(Object.assign({ name, title, gain: 0.85, loop: secs[0][1], modes: { 平常: { on: {} }, 遇到妖怪: { on: { foe: 1 } } } }, o), tr, secs); foe(S, ...(f || [])); return S.done(); });
  const D = { layer: 'day' };

  // ───────────── 各區的旋律：A 主題、B 副歌、ca／cb 和弦、dk 陰暗版主題的和弦 ─────────────
  const MEL = {
    river: { A: "5 6 1'*4 ^2' _1' 6*4 | 5*6 _6*2 3*8 | 5 6 1'*4 3' _2' 1'*4 | /2'*12 r*4 | 3'*4 2' _1' 6*4 1'*4 | 5*4 _6 _5 3*8 | 2*4 3 5 6*4 3*4 | /1*12 r*4", ca: "I/vi I I/vi Vs vi I ii/vi I",
      B: "6*4 1' _6 5*4 3*4 | 5*6 _6*2 5*8 | 6*4 1' _2' 3'*4 2'*4 | ^2'*12 r*4 | 3'*6 _5'*2 2'*4 3'*4 | 1'*4 2' _1' 6*8 | 5*4 6 1' 2'*4 1' _6 | /5*12 r*4", cb: "vi/I I vi Vs I/Vs vi Vs/ii Vs", dk: "vi vi vi/ii ii vi/ii I/vi ii vi" },
    valley: { A: "6*4 _5 6 3*4 5*4 | /6*12 r*4 | 1'*4 _6 1' 2'*4 1'*4 | /6*12 r*4 | 3'*4 _2' 1' 2'*4 6*4 | 1'*4 _6 5 3*8 | 2*4 3 5 6*4 5 _3 | /6*12 r*4", ca: "vi vi ii vi vi/ii I Vs/vi vi",
      B: "3*6 _5*2 6*4 5*4 | 3*4 _2 1 2*8 | 3*6 _5*2 6*4 1'*4 | /2'*12 r*4 | 3'*4 2' _3' 1'*4 2'*4 | 6*4 1' _6 5*8 | 6*4 5 _3 2*4 3*4 | /6*12 r*4", cb: "vi I/Vs vi Vs vi I vi/Vs vi" },
    frost: { A: "3*8 5*8 | 6*12 r*4 | 5*8 3*4 _2*4 | /3*12 r*4 | 1'*8 _6*8 | 5*8 _3*4 5*4 | 2*8 3*4 _5*4 | /2*12 r*4", ca: "I vi I vi IV I II/Vs Vs",
      B: "6*8 5*4 _3*4 | 2*12 r*4 | 3*8 _5*4 6*4 | 5*12 r*4 | 1'*8 2'*4 _1'*4 | 6*8 _5*8 | 3*8 2*8 | /1*14 r*2", cb: "vi II I I IV/ii vi/I I/Vs I", dk: "vi I vi/I I ii vi/I vi vi" },
    grave: { A: "6*10 _5*2 3*4 | /6*12 r*4 | 1'*6 _2'*2 7*4 _#5*4 | /7*12 r*4 | 3'*8 _2'*4 1'*4 | 2'*6 _1'*2 6*8 | 7*4 _1' _7 #5*8 | /6*12 r*4", ca: "vi vi vi/III III vi ii III vi",
      B: "1*6 _2*2 3*8 | 6*6 _5*2 3*8 | 4*6 _3*2 2*4 _4*4 | /3*12 r*4 | 1'*6 _2'*2 3'*8 | 2'*4 _1'*4 6*4 _1'*4 | #5*8 _7*8 | /6*12 r*4", cb: "vi vi ii III vi ii/vi III vi" },
    desert: { A: "3*4 4 _3 #5*4 6*4 | 7*6 _6 #5*8 | 6*4 7 _6 #5*4 4*4 | /3*12 r*4 | 3*4 #5 6 7*4 2'*4 | 7*4 _1' _7 6*4 #5*4 | 4*4 _6 _4 #5 4 3*4 | 3*12 r*4", ca: "E5 E5 IV/E5 E5 E5 E5 IV/E5 E5",
      B: "7*6 _1' 2'*4 _1' _7 | 6*8 #5*8 | 6*6 _7 1'*4 _7 _6 | #5*12 r*4 | 7*6 _1' 2'*4 3'*4 | 4'*4 _3' _2' 3'*8 | 2'*4 _1' _7 6*4 #5 _4 | /3*12 r*4", cb: "viio vi/III vi III viio/E5 ii/vi ii E5" },
    mountain: { A: "1*4 5*4 6*6 _5*2 | 1'*8 5*8 | 6*4 1' _2' 3'*4 2' _1' | /2'*12 r*4 | 3'*6 _2'*2 1'*4 6*4 | 2'*6 _1'*2 5*8 | 6*4 1' _6 5*4 2*4 | /1*12 r*4", ca: "I/vi I vi Vs vi Vs ii/Vs I",
      B: "5*4 _6 5 3*4 5*4 | 6*12 r*4 | 1'*4 _2' 1' 6*4 1'*4 | 5*12 r*4 | 3'*4 _5' 3' 2'*4 1'*4 | 2'*4 _3' 2' 1'*4 6*4 | 5*4 6 1' 2'*4 3'*4 | /2'*12 r*4", cb: "I vi IV I I/ii Vs/vi Vs Vs", dk: "vi vi/I I/ii ii ii/I vi/I vi vi" },
    swamp: { A: "6,*4 r 1 2 _#2 _2 1 | /6,*10 r*6 | 3*4 r 5 3 _2 1*4 | 2*10 r*6 | 6*4 _5 3 #4*4 _3*4 | 5*4 _3 2 1*8 | 2 _#2 _2 1 6,*4 _5,*4 | /6,*12 r*4", ca: "vi vi I ii vi I ii/vi vi",
      B: "1'*6 _6*2 5*4 _3*4 | 6*12 r*4 | 5*6 _3*2 2*4 _3*4 | 1*12 r*4 | 2*6 _3*2 5*4 _6*4 | #4*8 _3*8 | 2*4 _1*4 6,*4 _1*4 | /6,*12 r*4", cb: "I/vi vi Vs vi Vs/vi II/vi ii/vi vi" },
    gearcity: { A: "6 r 6 1' r 6 5 3 | 5 r 5 6 r 5 3 2 | 3 r 3 5 r 6 1' 2' | /6*12 r*4 | 3' r 3' 2' r 1' 6 1' | 2' r 2' 1' r 6 5 6 | 1' r 6 5 r 3 2 3 | /6*12 r*4", ca: "vi I vi vi vi ii I vi",
      B: "3'*6 _2' 1'*8 | 2'*6 _1' 6*8 | 1'*6 _6 5*4 6*4 | 3*12 r*4 | 6*6 _1' 2'*8 | 3'*6 _5' 2'*8 | 1'*4 _6*4 7*4 _#5*4 | /6*12 r*4", cb: "vi ii I/vi vi ii I/Vs vi/III vi" },
    skyway: { A: "3*8 5*4 _6*4 | 1'*12 r*4 | 2'*6 _3'*2 1'*4 6*4 | /5*12 r*4 | 6*8 1'*4 _2'*4 | 3'*10 _2'*2 1'*4 | 2'*4 _1' 6 5*4 6*4 | /1'*12 r*4", ca: "I vi Vs/vi I vi/ii I/vi ii/Vs I",
      B: "5'*6 _3'*2 2'*4 3'*4 | 1'*6 _2'*2 6*8 | 1'*4 _6 1' 2'*4 3'*4 | /2'*12 r*4 | 5'*6 _6'*2 5'*4 3'*4 | 2'*4 _3' _2' 1'*8 | 6*4 1' _2' 3'*4 2'*4 | /1'*12 r*4", cb: "I/Vs vi vi/Vs Vs I Vs/vi vi/Vs I", dk: "vi/I vi ii/vi I I/vi ii/vi vi vi" }
  };
  const F1 = ['0..2..3.4.3.2.3.', '0..2..3.5.4.3.2.'], F2 = ['0.2.3.4.5.4.3.4.', '0.2.3.4.6.5.4.3.'], FLOW = ['0234543234565432', '0234565434543232'];

  // ───────────── 標題、結局、勝利 ─────────────
  G.scores.add('title', () => make({ name: 'title', title: '標題畫面', bpm: 76, key: 62, loop: 4, modes: { 平常: { on: {} } } }, { zh: 'zheng', bl: 'bell', rn: 'ruan', sg: 'sheng', xi: 'xiao', eh: 'erhu', dz: 'dizi', pc: ['perc', { vol: 0.3 }], gh: 'gehu' }, [
    ['前奏', 4, 'I vi IV Vs', { pc: { h: [[0, 0, 'luo', 0.5], [3, 8, 'dagu', 0.4], [3, 12, 'dagu', 0.55]] }, zh: [{ a: F2, lo: -12, v: 0.55 }, { at: 4, g: [-0.5, -8, 24], v: 0.55 }], sg: { p: 1 }, bl: { m: "3*8 5*8 | 6*8 1'*8 | 1'*8 6*8 | 5*16", oct: 1, v: 0.6 } }],
    ['主題：洞簫', 8, 'I I IV/I Vs vi IV ii/Vs I', { xi: { m: THEME_A }, zh: { a: F2, lo: -12, v: 0.58 }, rn: { b: 'r.......r.f.....' }, sg: { p: 1 } }],
    ['主題：二胡和笛子', 8, 'I I IV/I Vs vi IV ii/Vs I', { eh: { m: THEME_A }, dz: { at: 1, m: "r*8 3'*4 _5'*4 | /6'*8 _5'*4 r*4 | r*8 2'*4 _3'*4 | /5'*12 r*4 | r*16 | r*8 3'*4 _2'*4", v: 0.62 }, zh: { a: F2, lo: -12, v: 0.6 }, rn: { b: 'r.....r.f...o...' }, sg: { p: 1.3 }, pc: { k: 'D.......d.......' }, gh: { b: 'r.......r.......', bow: 7.2 } }],
    ['副歌：全體', 8, 'vi I/vi I vi IV/vi Vs ii/IV Vs', { eh: { m: THEME_B, v: 1.1 }, dz: { m: THEME_B, v: 0.85 }, zh: [{ a: FLOW, lo: -12, v: 0.5 }, { g: [-0.5, -8, 24], v: 0.6 }], rn: { b: 'r.....r.f...o...' }, sg: { p: 1.8 }, pc: [{ k: 'D.....t.d...t.t.' }, { h: [[0, 0, 'bo', 0.3], [4, 0, 'bo', 0.25]] }], gh: { b: 'r.......r.......', bow: 7.2 } }],
    ['尾聲：洞簫', 8, 'I I IV/I Vs vi IV ii/Vs I', { xi: { m: THEME_A, v: 0.9 }, bl: { m: "5*8 3*8 | 6*8 5*8 | 1'*8 3*8 | 2*16 | 3*8 6*8 | 1'*16 | 6*8 5*8 | 1*16", oct: 1, v: 0.5 }, zh: { a: F1, lo: -12, v: 0.5 }, sg: { p: 1 }, rn: { b: 'r.......f.......' } }]
  ]).done());
  G.scores.add('ending', () => make({ name: 'ending', title: '結局', bpm: 88, key: 64, loop: 4, modes: { 平常: { on: {} } } }, { zh: 'zheng', yq: 'yangqin', pp: 'pipa', rn: 'ruan', sg: 'sheng', xi: 'xiao', eh: 'erhu', dz: 'dizi', sn: ['suona', { vol: 0.1 }], pc: 'perc', gh: 'gehu', bl: 'bell' }, [
    ['前奏：編鐘', 4, 'I vi IV/I Vs', { bl: { m: "3*6 5 6*4 5*4 | 1'*6 6 5*8 | 6*4 1' 6 5*4 3*4 | 2*16", oct: 1, v: 0.8 }, sg: { p: 1 }, zh: { at: 4, g: [-0.5, -8, 26], v: 0.6 } }],
    ['主題：洞簫和古箏', 8, 'I I IV/I Vs vi IV ii/Vs I', { xi: { m: THEME_A, v: 1.05 }, zh: { a: F2, lo: -12, v: 0.6 }, rn: { b: 'r.....r.f...r...' }, sg: { p: 1 } }],
    ['副歌：二胡', 8, 'vi I/vi I vi IV/vi Vs ii/IV Vs', { eh: { m: THEME_B, v: 1.05 }, xi: { at: 4, m: "1'*8 6*8 | 2'*8 5*8 | 6*8 4*8 | 5*12 r*4", v: 0.55 }, zh: { a: FLOW, lo: -12, v: 0.48 }, rn: { b: 'r.....r.f...o...' }, sg: { p: 1.4 }, gh: { b: 'r.......r.......', bow: 7.2 }, pc: { k: 'D...h...d..hh.h.' } }],
    ['主題：全體', 8, 'I I IV/I Vs vi IV ii/Vs I', { eh: { m: THEME_A }, dz: { m: THEME_A, oct: 1, v: 0.85 }, sn: { m: THEME_A, v: 0.9 }, yq: { a: ['4.5.4.5.6.5.4.5.', '4.5.6.5.4.5.6.7.'], lo: 0, v: 0.5 }, zh: { a: FLOW, lo: -12, v: 0.5 }, rn: { b: 'r..r..r.f...r.o.' }, sg: { p: 2 }, gh: { b: 'r.......r.......', bow: 7.2 }, pc: [{ k: ['D..t.t.tD..t.ttt'] }, { h: [[0, 0, 'bo', 0.4], [0, 0, 'luo', 0.35], [4, 0, 'bo', 0.35]] }] }],
    ['副歌：全體', 8, 'vi I/vi I vi IV/vi Vs ii/IV Vs', { eh: { m: THEME_B, v: 1.1 }, dz: { m: THEME_B, v: 1 }, sn: { m: THEME_B }, yq: { a: ['4.5.6.5.4.5.6.5.'], lo: 0, v: 0.5 }, zh: { a: FLOW, lo: -12, v: 0.5 }, rn: { b: 'r..r..r.f...r.o.' }, sg: { p: 2.2 }, gh: { b: 'r.......r.......', bow: 7.2 }, pc: [{ k: ['D..t.t.tD..t.ttt'] }, { h: [[0, 0, 'bo', 0.45], [4, 0, 'bo', 0.4]] }] }],
    ['尾聲', 8, 'I I IV/I Vs vi IV ii/Vs I', { xi: { m: THEME_A }, eh: { m: "3,*16 | 5,*16 | 6,*8 _5,*8 | 5,*16 | 6,*16 | 1*8 _6,*8 | 6,*8 _5,*8 | 1*14 r*2".replace(/3,|5,|6,/g, q => q[0]), v: 0.55 }, zh: { a: F1, lo: -12, v: 0.5 }, sg: { p: 1.2 }, bl: { m: "r*16 | r*16 | r*16 | 5*16 | r*16 | r*16 | r*16 | 1'*16", oct: 1, v: 0.6 }, rn: { b: 'r.......f.......' } }]
  ]).done());
  G.scores.add('victory', () => make({ name: 'victory', title: '打倒魔王', bpm: 132, key: 62, once: true, modes: { 平常: { on: {} } } }, { sn: 'suona', dz: 'dizi', eh: 'erhu', zh: 'zheng', rn: 'ruan', sg: 'sheng', pc: 'perc' }, [
    ['勝利', 5, 'I vi/Vs I I I', { sn: { m: "5 6 1'*4 5 6 1' 2' | ^3'*6 _2' 5'*8 | /6'*4 _5'*4 ~5'*8 | /1'*12 r*4 | r*16".replace("/6'*4 _5'*4 ~5'*8", "3'*4 _2'*4 ~2'*8").replace('I', 'I') }, dz: { m: "5 6 1'*4 5 6 1' 2' | ^3'*6 _2' 5'*8 | 3'*4 _2'*4 ~2'*8 | /5'*12 r*4 | r*16" }, eh: { m: "5 6 1'*4 5 6 1' 2' | 3'*6 _2' 5*8 | 3'*4 _2'*4 2'*8 | /1'*12 r*4 | r*16", v: 0.8 }, zh: [{ at: 3, g: [-0.5, -12, 26], v: 0.8 }, { at: 3, n: 1, a: '0245679a........', lo: -12, v: 0.7 }], rn: { n: 4, b: ['r...r...r...r...', 'r...r...r...r...', 'r...r...r...f...', 'r...............'] }, sg: { n: 4, p: 1.6, C: 'I vi/Vs Vs I' }, pc: [{ n: 4, k: ['T.t.T.t.TtTtTtTt', 'D...T...D.T.TtTt', 'D...T...TTTTTTTT', 'D...............'] }, { h: [[1, 0, 'bo', 0.35], [3, 0, 'bo', 0.55], [3, 0, 'luo', 0.5]] }] }]
  ]).done());

  // ───────────── 赤沙河：笛子＋流水般的古箏 ─────────────
  { const M = MEL.river, bs = { b: ['r.....r.f...r...', 'r.....r.f...o...'] };
  area('river', '赤沙河', { bpm: 104, key: 67 }, { zh: 'zheng', yq: ['yangqin', D], rn: 'ruan', sg: 'sheng', dz: 'dizi', eh: 'erhu', pc: ['perc', D], fx: 'fx' }, [
    ['前奏：流水', 4, 'I vi ii Vs', { zh: { a: FLOW, lo: -12, v: 0.5 }, sg: { p: 1 }, fx: { h: [[0, 6, 'drip', 0.6], [2, 10, 'drip', 0.5]] } }],
    ['主題：笛子', 8, M.ca, { dz: { m: M.A }, zh: { a: FLOW, lo: -12, v: 0.5 }, rn: bs, sg: { p: 1 }, pc: { k: ['H..m..h.H..m.hh.'] } }],
    ['主題：二胡', 8, M.ca, { eh: { m: M.A }, dz: { at: 1, m: "r*8 3'*2 _5'*2 ~3'*4 | r*16 | r*4 5' _3' 2' _3' 5'*4 | r*16 | r*8 6' _5' 3'*4 | r*16", v: 0.6 }, zh: { a: F2, lo: -12, v: 0.58 }, yq: { a: ['..4.5...4...5.4.'], lo: 0, v: 0.5 }, rn: bs, sg: { p: 1 }, pc: { k: ['H..m..h.H..m.hh.', 'H..m..h.H.hmhhm.'] } }],
    ['副歌', 8, M.cb, { dz: { m: M.B }, eh: { m: "3*8 2*4 _1*4 | 3*8 _2*8 | 1*8 3*8 | 5*12 r*4 | 5*8 _2*8 | 3*8 1*8 | 2*8 4*8 | 5*12 r*4", v: 0.7 }, zh: { a: FLOW, lo: -12, v: 0.52 }, yq: { a: ['4.5.6.5.4.5.6.5.'], lo: 0, v: 0.45 }, rn: bs, sg: { p: 1.5 }, pc: { k: ['H..m.mh.H..mhmh.'] } }],
    ['間奏：古箏', 4, 'vi I ii Vs', { zh: [{ m: "6 1' 3'*4 2' 1' 6*4 | 5 6 1'*4 6 5 3*4 | 2 4 6*4 1' 6 5 4 | ^5*8 %5*8", v: 0.95 }, { a: '0...2...3...2...', lo: -12, v: 0.4 }], sg: { p: 1 }, fx: { h: [[1, 4, 'drip', 0.6], [3, 8, 'drip', 0.5]] }, pc: { k: 'm..m..m.m..m.m..' } }],
    ['主題：一起', 8, M.ca, { dz: { m: M.A }, eh: { m: M.A, oct: -1, v: 0.75 }, zh: { a: FLOW, lo: -12, v: 0.54 }, yq: { a: ['4.5.4.5.6.5.4.5.'], lo: 0, v: 0.5 }, rn: { b: 'r..r..r.f...r.o.' }, sg: { p: 1.5 }, pc: { k: ['H.hm.mh.H.hmhmhh'] } }]
  ]);
  dun('palace', '河底水府', { bpm: 72, key: 62 }, { zh: ['zheng', { rev: 0.7 }], bl: ['bell', { rev: 0.85 }], qn: 'qin', sg: ['sheng', { rev: 0.8 }], xi: ['xiao', { rev: 0.75 }], eh: ['erhu', { rev: 0.7 }], fx: ['fx', { rev: 0.9 }] }, [
    ['前奏：水滴', 4, 'vi vi ii vi', { bl: { m: "6*6 3*10 | 5*6 2*10 | 6*6 4*10 | 3*16", oct: 1, v: 0.7 }, sg: { p: 1, lo: -8 }, fx: { h: [[0, 4, 'drip', 0.9], [1, 10, 'drip', 0.7], [2, 13, 'drip', 0.8], [3, 6, 'drip', 0.6]] }, qn: { b: 'r', v: 0.8, oct: 1 } }],
    ['主題：洞簫', 8, M.dk, { xi: { m: dark(M.A) }, zh: { a: ['0...3...4...3...', '0...3...5...4...'], lo: -12, v: 0.5 }, sg: { p: 1.2, lo: -8 }, qn: { b: 'r.......f.......', oct: 1 }, fx: { h: [[1, 12, 'drip', 0.7], [3, 13, 'drip', 0.8], [7, 13, 'drip', 0.7]] } }],
    ['間奏：漩渦', 4, 'vi ii vi I', { zh: [{ a: ['0123456765432123'], lo: -12, v: 0.42 }], bl: { m: "3'*16 | 2'*16 | 1'*16 | 5*16", v: 0.8, oct: 1 }, sg: { p: 1.3, lo: -8 }, fx: { h: [[1, 2, 'drip', 0.7], [3, 9, 'drip', 0.7]] } }],
    ['第二段：二胡', 8, 'vi vi I vi vi/I vi I/ii vi', { eh: { m: "6,*12 _1*4 | 3*12 r*4 | 5*8 _3*8 | 6,*12 r*4 | 1*8 _5*8 | 6*12 r*4 | 3*8 _2*8 | /6,*12 r*4".replace(/6,/g, '6'), oct: -0 }, zh: { a: ['0...3...4...3...', '0...3...5...4...'], lo: -12, v: 0.5 }, sg: { p: 1.3, lo: -8 }, qn: { b: 'r.......f.......', oct: 1 }, bl: { a: ['........4.....5.', '..........6.....'], lo: 12, v: 0.55 } }],
    ['主題：洞簫和二胡', 8, M.dk, { xi: { m: dark(M.A) }, eh: { m: dark(M.A), oct: -1, v: 0.7 }, zh: { a: ['0.2.3.4.5.4.3.2.'], lo: -12, v: 0.46 }, sg: { p: 1.3, lo: -8 }, qn: { b: 'r.......f.......', oct: 1 }, fx: { h: [[3, 13, 'drip', 0.8], [7, 13, 'drip', 0.7]] } }]
  ]); }

  // ───────────── 竹林地窖（迷霧竹林的迷宮；竹林本身在 scores.js） ─────────────
  { const A = "r*2 6,*6 1*4 2*4 | /3*12 r*4 | 5*6 _3*2 2*4 _1*4 | /6,*12 r*4 | 6,*4 _1*4 3*6 _5*2 | ^6*10 _5*2 3*4 | 2*6 _3*2 1*4 _2*4 | /6,*14 r*2", ca = 'vi vi I vi IV/I vi ii/Vs vi', B = "6*8 1'*4 _6*4 | ^5*6 _3*2 5*8 | 3*4 5*2 _3*2 2*4 _1*4 | /2*12 r*4 | 3*6 _5*2 /6*8 | 1'*6 _2'*2 ~6*8 | 5*4 _3*4 2*4 _1*4 | /6,*14 r*2", cb = 'IV I I/ii ii vi IV I/ii vi';
  dun('cellar', '竹林地窖', { bpm: 82, key: 62 }, { qn: ['qin', { rev: 0.55 }], pp: ['pipa', { rev: 0.45, vol: 0.5 }], gh: ['gehu', { rev: 0.4 }], xi: ['xiao', { rev: 0.7 }], eh: ['erhu', { rev: 0.6 }], sg: ['sheng', { rev: 0.7 }], pc: ['perc', { rev: 0.5, vol: 0.36 }], fx: ['fx', { rev: 0.8, vol: 0.14 }] }, [
    ['前奏：地窖', 4, 'vi vi ii vi', { qn: { m: "/6,*8 3,*8 | 1*4 2*4 /6,*8 | 2,*4 4,*4 /6,*8 | 3,*4 5,*4 /6,*8", v: 0.8 }, gh: { b: 'r', bow: 15.5 }, fx: { h: [[0, 10, 'drip', 0.7], [2, 12, 'leaf', 0.8], [3, 13, 'drip', 0.6]] }, pc: { k: ['................', '........m...n...'] } }],
    ['主題：低音胡琴', 8, ca, { gh: { m: A, oct: -1, v: 1.2 }, qn: { a: ['0.....2.3.......', '0...2...3.....2.'], lo: -12, v: 0.55 }, sg: { p: 1, lo: -8 }, pc: { k: ['m.....n.m...n...', 'm.....n.m..nm.n.'] } }],
    ['第二段：洞簫', 8, cb, { xi: { m: B }, qn: { a: ['0.....2.3.......'], lo: -12, v: 0.55 }, pp: { a: ['....3...2...3...', '......4...3.2...'], lo: -3, v: 0.5 }, sg: { p: 1.2, lo: -8 }, pc: { k: ['m.....n.m...n...'] }, fx: { h: [[3, 13, 'leaf', 0.8], [7, 14, 'drip', 0.6]] } }],
    ['主題：二胡和琵琶', 8, ca, { eh: { m: A, oct: 0 }, pp: { a: ['0.0.2.0.0.3.2.0.', '0.0.2.0.0.4.3.2.'], lo: -15, v: 0.5, cut: 2.2 }, gh: { b: 'r.......r.......', bow: 7.2 }, qn: { a: ['0.....2.3.......'], lo: -12, v: 0.5 }, sg: { p: 1.3, lo: -8 }, pc: { k: ['d..m..n.d..m.n..', 'd..m..n.d.m.nnm.'] } }]
  ]); }

  // ───────────── 赤焰谷：嗩吶＋戰鼓；熔岩窟 ─────────────
  { const M = MEL.valley, bs = { b: 'r..r..r.r..rf.o.' };
  area('valley', '赤焰谷', { bpm: 118, key: 63 }, { pp: 'pipa', rn: 'ruan', sn: 'suona', eh: 'erhu', dz: 'dizi', sg: 'sheng', pc: ['perc', D], gh: 'gehu', fx: ['fx', { vol: 0.17 }] }, [
    ['前奏：戰鼓', 4, 'vi vi I vi', { pc: { k: ['D..d..T.D..d.TtT', 'D..d..T.D.TtT.T.'] }, gh: { b: 'r.r...r.r.r...r.', bow: 1.4 }, pp: { at: 2, a: '0.0.3.0.0.2.3.2.', lo: -15, v: 0.6, cut: 2 }, fx: { h: [[0, 0, 'crackle', 1], [2, 0, 'crackle', 0.8]] } }],
    ['主題：嗩吶', 8, M.ca, { sn: { m: M.A }, pp: { a: ['0.0.3.0.0.2.3.2.', '0.0.3.0.0.4.3.2.'], lo: -15, v: 0.6, cut: 2 }, rn: bs, sg: { p: 1 }, pc: { k: ['D..d..T.D..d..T.', 'D..d..T.D..dT.Tt'] } }],
    ['副歌：二胡', 8, M.cb, { eh: { m: M.B, v: 1.05 }, dz: { at: 4, m: "5'*8 3'*4 _2'*4 | 1'*8 _3'*8 | 3'*8 _2'*8 | /3'*12 r*4", v: 0.55 }, pp: { a: ['0.2.3.2.4.2.3.2.'], lo: -12, v: 0.55 }, rn: bs, gh: { b: 'r.......r.......', bow: 7 }, sg: { p: 1.5 }, pc: { k: ['D...r.T.d...r.Tr'] } }],
    ['間奏：琵琶', 4, 'vi I ii vi', { pp: { m: "6 6 1' 6 5 6 3*4 | 5 5 6 5 3 5 2*4 | 4 4 6 4 2 4 6 1' | %6*8 %6*8", v: 0.95 }, pc: { k: ['D...T...D...T.T.', 'D...T...D.TtTtTt'] }, gh: { b: 'r.......r.......', bow: 7 }, fx: { h: [[0, 8, 'crackle', 0.9]] } }],
    ['主題：全體', 8, M.ca, { sn: { m: M.A, v: 1.05 }, eh: { m: M.A, oct: -1, v: 0.9 }, dz: { m: M.A, oct: 0, v: 0.7 }, pp: { a: ['0.0.3.0.0.2.3.2.', '0.0.3.0.0.4.3.2.'], lo: -15, v: 0.65, cut: 2 }, rn: bs, sg: { p: 1.6 }, pc: [{ k: ['D.td.tT.D.td.tTs', 'D.td.tT.D.tdTtTt'] }, { h: [[0, 0, 'bo', 0.35]] }] }]
  ]);
  dun('lavacave', '熔岩窟', { bpm: 88, key: 58 }, { gh: 'gehu', rn: 'ruan', pp: 'pipa', sn: ['suona', { vol: 0.12, rev: 0.6 }], eh: ['erhu', { rev: 0.6 }], sg: ['sheng', { rev: 0.7 }], pc: ['perc', { rev: 0.4 }], fx: 'fx' }, [
    ['前奏：岩漿', 4, 'vi vi bII vi', { gh: { b: 'r.......r.......', bow: 7.2 }, pc: { k: ['D.......d.......', 'D.......d...d...'] }, fx: { h: [[0, 0, 'crackle', 1], [1, 8, 'crackle', 0.7], [3, 0, 'crackle', 0.9]] } }],
    ['主題：低音胡琴', 8, M.ca, { gh: { m: M.A, oct: -1, v: 1.2 }, rn: { b: 'r.....r.....r...' }, pp: { a: ['........3.2.....', '....3.2.........'], lo: -3, v: 0.5 }, sg: { p: 1.2, lo: -8 }, pc: { k: ['D.....d.D.......', 'D.....d.D..d..t.'] }, fx: { h: [[2, 0, 'crackle', 0.8], [6, 0, 'crackle', 0.8]] } }],
    ['第二段：二胡', 8, M.cb, { eh: { m: M.B, oct: 0 }, rn: { b: 'r.....r.f...r...' }, pp: { a: ['0.0.2.0.0.3.2.0.'], lo: -15, v: 0.5, cut: 2 }, sg: { p: 1.3, lo: -8 }, pc: { k: ['D...r.d.D...r...', 'D...r.d.D..dr.tt'] } }],
    ['間奏：鐵砧', 4, 'vi bII vi bII', { pc: { k: ['D..k..d.k...k...', 'D..k..d.k..kd.k.'] }, gh: { b: 'r.r.r.r.r.r.r.r.', bow: 1.2 }, fx: { h: [[0, 0, 'crackle', 1], [2, 0, 'crackle', 1]] } }],
    ['主題：嗩吶', 8, M.ca, { sn: { m: M.A }, gh: { m: M.A, oct: -1, v: 0.9 }, rn: { b: 'r.....r.f...r...' }, pp: { a: ['0.0.2.0.0.3.2.0.'], lo: -15, v: 0.5, cut: 2 }, sg: { p: 1.4, lo: -8 }, pc: { k: ['D..k..d.D..k..t.', 'D..k..d.D..kt.tt'] } }]
  ], [['D..d..T.D..d..T.', 'D..d..T.D..dT.Tt']]); }

  // ───────────── 寒霜嶺：編鐘＋古箏，空曠；冰晶宮 ─────────────
  { const M = MEL.frost;
  area('frost', '寒霜嶺', { bpm: 70, key: 64 }, { bl: ['bell', { vol: 0.24 }], zh: ['zheng', { rev: 0.6 }], sg: ['sheng', { rev: 0.8 }], xi: ['xiao', { rev: 0.75 }], eh: ['erhu', { rev: 0.7 }], rn: ['ruan', { vol: 0.3 }], pc: ['perc', { vol: 0.45, rev: 0.5, layer: 'day' }], fx: ['fx', { vol: 0.15 }] }, [
    ['前奏：風雪', 4, 'I vi I Vs', { bl: { m: "3*8 5*8 | 6*16 | 5*8 3*8 | 2*16", oct: 1, v: 0.75 }, sg: { p: 1, lo: 0 }, fx: { h: [[0, 0, 'wind', 1], [2, 8, 'wind', 0.8]] } }],
    ['主題：編鐘', 8, M.ca, { bl: { m: M.A, oct: 1, v: 0.95 }, zh: { a: ['0...3...4...5...', '0...3...5...4...'], lo: -7, v: 0.5 }, sg: { p: 1.1, lo: 0 }, rn: { b: 'r', v: 0.7 }, fx: { h: [[2, 0, 'wind', 0.8], [6, 0, 'wind', 0.7]] } }],
    ['副歌：洞簫', 8, M.cb, { xi: { m: M.B }, zh: { a: ['0.3.4.5.7.5.4.3.', '0.3.4.5.6.5.4.3.'], lo: -7, v: 0.45 }, sg: { p: 1.4, lo: 0 }, rn: { b: 'r.......f.......', v: 0.7 }, bl: { a: ['............5...', '........6.......'], lo: 12, v: 0.5 }, pc: { k: 'c.......c.....c.' }, fx: { h: [[3, 0, 'wind', 0.7]] } }],
    ['主題：洞簫和編鐘', 8, M.ca, { xi: { m: M.A }, bl: { at: 0, m: "r*8 3'*8 | r*4 1'*4 6*8 | r*8 5*8 | r*4 6*4 1'*8 | r*8 4'*8 | r*8 1'*8 | r*8 5*8 | r*4 5*4 2'*8", v: 0.6, oct: 0 }, zh: { a: ['0.3.4.5.7.5.4.3.', '0.3.4.5.6.5.4.3.'], lo: -7, v: 0.48 }, sg: { p: 1.3, lo: 0 }, rn: { b: 'r.......f.......', v: 0.7 }, pc: { k: 'c...c...c...c.c.' } }],
    ['尾奏：二胡', 8, M.cb, { eh: { m: M.B, v: 0.9 }, zh: { a: ['0...3...4...5...'], lo: -7, v: 0.45 }, sg: { p: 1.4, lo: 0 }, rn: { b: 'r', v: 0.7 }, fx: { h: [[0, 0, 'wind', 0.8], [4, 0, 'wind', 0.8]] } }]
  ]);
  dun('icepalace', '冰晶宮', { bpm: 80, key: 66 }, { bl: ['bell', { vol: 0.22, rev: 0.9 }], yq: ['yangqin', { rev: 0.7, vol: 0.3 }], sg: ['sheng', { rev: 0.85 }], qn: 'qin', xi: ['xiao', { rev: 0.85 }], eh: ['erhu', { rev: 0.8 }], pc: ['perc', { vol: 0.5, rev: 0.7 }] }, [
    ['前奏：冰柱', 4, 'vi I ii vi', { yq: { a: ['7...6...5...4...', '6...5...4...3...'], lo: 0, v: 0.55 }, sg: { p: 1, lo: 0 }, pc: { k: 'c.....c...c.....' } }],
    ['主題：編鐘', 8, M.dk, { bl: { m: dark(M.A), oct: 1, v: 0.9 }, qn: { b: 'r.......f.......', oct: 1, v: 0.75 }, sg: { p: 1.2, lo: 0 }, yq: { a: ['..4...5...6...5.', '..4...6...5...4.'], lo: 0, v: 0.42 }, pc: { k: 'c.....c...c.....' } }],
    ['第二段：洞簫', 8, 'I vi ii/vi I I/vi I vi vi', { xi: { m: dark(M.B) }, yq: { a: ['4.5.7.5.4.5.6.5.'], lo: 0, v: 0.4 }, sg: { p: 1.3, lo: 0 }, qn: { b: 'r.......f.......', oct: 1, v: 0.75 }, bl: { a: ['............6...'], lo: 12, v: 0.45 } }],
    ['間奏：滑冰', 4, 'vi I vi ii', { yq: [{ a: ['0.2.4.6.8.6.4.2.'], lo: 0, v: 0.5 }], pc: { k: ['c.c.c.c.c.c.cccc'] }, bl: { m: "3'*16 | 1'*16 | 6*16 | 4*16", oct: 0, v: 0.7 }, sg: { p: 1.2, lo: 0 } }],
    ['主題：二胡和編鐘', 8, M.dk, { eh: { m: dark(M.A), oct: 0 }, bl: { m: dark(M.A), oct: 1, v: 0.6 }, yq: { a: ['4.5.7.5.4.5.6.5.'], lo: 0, v: 0.4 }, sg: { p: 1.4, lo: 0 }, qn: { b: 'r.....r.f.......', oct: 1, v: 0.8 }, pc: { k: 'c...c...c...c.c.' } }]
  ]); }

  // ───────────── 荒墳坡：二胡；古墓 ─────────────
  { const M = MEL.grave;
  area('grave', '荒墳坡', { bpm: 62, key: 65 }, { eh: ['erhu', { rev: 0.55 }], qn: 'qin', zh: ['zheng', { rev: 0.5, vol: 0.36 }], sg: ['sheng', { rev: 0.7 }], xi: ['xiao', { rev: 0.7 }], gh: ['gehu', { rev: 0.4 }], pc: ['perc', { vol: 0.3, rev: 0.5, layer: 'day' }], bl: ['bell', { vol: 0.14 }], fx: ['fx', { vol: 0.17 }] }, [
    ['前奏：古琴、風', 4, 'vi vi ii III', { qn: { m: "/6,*8 w3,*8 | 1*4 3,*4 /6,*8 | 2*4 1*4 /4,*8 | #5,*16", v: 0.8 }, sg: { p: 0.9, lo: -8 }, fx: { h: [[0, 0, 'wind', 1], [2, 8, 'wind', 0.9]] } }],
    ['主題：二胡', 8, M.ca, { eh: { m: M.A, v: 1.1 }, qn: { a: ['0.....2.3.......', '0...2...3.....2.'], lo: -24, v: 0.6 }, sg: { p: 1, lo: -8 }, fx: { h: [[3, 0, 'wind', 0.8]] } }],
    ['第二段：洞簫', 8, M.cb, { xi: { m: M.B }, zh: { a: ['0...3...4...3...', '0...3...5...4...'], lo: -12, v: 0.5 }, qn: { b: 'r.......f.......', oct: 1, v: 0.7 }, sg: { p: 1.2, lo: -8 }, pc: { k: 'd.......n.....n.' }, eh: { at: 3, m: "r*8 7*4 _#5*4 | 6*12 r*4 | r*16 | r*8 3*4 _#5*4 | /6*12 r*4", v: 0.6 } }],
    ['主題：二胡和低音胡琴', 8, M.ca, { eh: { m: M.A, v: 1.1 }, gh: { m: "6,*16 | 3,*16 | 6,*8 3,*8 | 3,*16 | 1*8 _6,*8 | 2*16 | 3,*8 _#5,*8 | 6,*12 r*4", v: 0.9 }, zh: { a: ['0.2.3.4.5.4.3.2.'], lo: -12, v: 0.42 }, sg: { p: 1.3, lo: -8 }, pc: { k: 'd...n...d...n.n.' }, bl: { a: ['............4...'], lo: 12, v: 0.5 } }],
    ['尾奏', 4, 'vi ii III vi', { qn: { m: "3*6 1 /6,*8 | 4*4 2*4 /6,*8 | 7,*4 3,*4 #5,*8 | /6,*16", v: 0.8 }, sg: { p: 1, lo: -8 }, fx: { h: [[0, 8, 'wind', 0.9]] } }]
  ]);
  dun('tomb', '古墓', { bpm: 56, key: 60 }, { gh: ['gehu', { rev: 0.7 }], bl: ['bell', { rev: 0.95, vol: 0.2 }], sg: ['sheng', { rev: 0.9 }], qn: ['qin', { rev: 0.6 }], eh: ['erhu', { rev: 0.8 }], xi: ['xiao', { rev: 0.9 }], pc: ['perc', { vol: 0.3, rev: 0.7 }], fx: ['fx', { rev: 0.8, vol: 0.1 }] }, [
    ['前奏：墓室', 4, 'vi vi viio vi', { gh: { b: 'r', bow: 15.5 }, bl: { m: "6*16 | 3*16 | 7*16 | 6*16", oct: 0, v: 0.8 }, fx: { h: [[0, 4, 'wind', 1], [1, 12, 'drip', 0.7], [3, 4, 'drip', 0.6]] }, pc: { k: ['................', '............d.d.'] } }],
    ['主題：低音胡琴', 8, M.ca, { gh: { m: M.A, oct: -1, v: 1.2 }, qn: { a: ['0.......3.......', '0.......2.......'], lo: -24, v: 0.6 }, sg: { p: 1.1, lo: -8 }, bl: { a: ['........4.......', '................'], lo: 0, v: 0.6 }, pc: { k: ['................', '............d.d.'] } }],
    ['第二段：洞簫', 8, M.cb, { xi: { m: M.B, v: 0.95 }, qn: { a: ['0.....2.3.......'], lo: -24, v: 0.6 }, sg: { p: 1.2, lo: -8 }, fx: { h: [[1, 12, 'drip', 0.7], [3, 8, 'wind', 0.8], [7, 12, 'drip', 0.6]] } }],
    ['主題：二胡', 8, M.ca, { eh: { m: M.A, oct: 0 }, gh: { b: 'r.......r.......', bow: 7.2 }, qn: { a: ['0.....2.3.......', '0...2...3.....2.'], lo: -24, v: 0.6 }, sg: { p: 1.3, lo: -8 }, bl: { a: ['........5.......'], lo: 0, v: 0.55 }, pc: { k: 'd...........d.d.' } }]
  ], [['D.......d.....d.', 'D.......d...d.d.'], ['0...3...0...2...'], 'r.....r.r.....r.']); }

  // ───────────── 蜃氣沙漠：琵琶＋手鼓；流沙古城 ─────────────
  { const M = MEL.desert, hd = ['H..hh.h.H..h.hh.', 'H..hh.h.H.hhH.hh'];
  area('desert', '蜃氣沙漠', { bpm: 100, key: 58 }, { pp: ['pipa', { vol: 0.85 }], rn: 'ruan', dz: 'dizi', eh: 'erhu', sg: 'sheng', yq: ['yangqin', D], pc: ['perc', D], gh: 'gehu', fx: ['fx', { vol: 0.15 }] }, [
    ['前奏：手鼓、風沙', 4, 'III III ii III', { pc: { k: hd }, rn: { b: 'r..r..r.r..r..r.' }, pp: { at: 2, m: "r*8 2' _1' 7 6 | %3'*12 r*4", v: 0.8 }, fx: { h: [[0, 0, 'wind', 1], [2, 0, 'wind', 0.8]] } }],
    ['主題：琵琶', 8, M.ca, { pp: { m: M.A, oct: 1, v: 0.95 }, rn: { b: 'r..r..r.r..rf.o.' }, sg: { p: 0.9 }, pc: { k: hd } }],
    ['副歌：二胡', 8, M.cb, { eh: { m: M.B, oct: 0, v: 1.05 }, pp: { a: ['0..2..3.4..3..2.'], lo: -12, v: 0.5 }, rn: { b: 'r..r..r.r..rf.o.' }, sg: { p: 1.2 }, pc: { k: hd }, yq: { a: ['....4.5...4.5...'], lo: 0, v: 0.45 } }],
    ['主題：笛子和琵琶', 8, M.ca, { dz: { m: M.A, oct: 1 }, pp: { m: M.A, oct: 0, v: 0.8 }, rn: { b: 'r..r..r.r..rf.o.' }, gh: { b: 'r.......r.......', bow: 7.2 }, sg: { p: 1.2 }, pc: { k: ['H.hhh.h.H.hh.hhr', 'H.hhh.h.H.hhHhHh'] } }],
    ['間奏：駝隊', 4, 'III ii III III', { pc: { k: ['H..l..h.H..l..h.'] }, rn: { b: 'r..r..r.r..r..r.' }, dz: { m: "r*4 7 _1' 2' _1' 7*4 | r*4 6 _7 1' _7 6*4 | r*4 #5 _6 7 _6 #5*4 | /3'*12 r*4", v: 0.8, oct: 0 }, fx: { h: [[0, 0, 'wind', 0.9]] } }]
  ], [['D..dd.T.D..d.TT.', 'D..dd.T.D.TtT.Tt']]);
  dun('sandcity', '流沙古城', { bpm: 84, key: 55 }, { gh: ['gehu', { rev: 0.5 }], rn: 'ruan', pp: ['pipa', { rev: 0.5, vol: 0.66 }], dz: ['dizi', { rev: 0.75, vol: 0.15 }], eh: ['erhu', { rev: 0.7 }], sg: ['sheng', { rev: 0.8 }], bl: ['bell', { rev: 0.9 }], pc: ['perc', { rev: 0.45 }], fx: ['fx', { vol: 0.1, rev: 0.7 }] }, [
    ['前奏：流沙', 4, 'III III viio III', { gh: { b: 'r', bow: 15.5 }, pc: { k: ['H.......h.......', 'H.......h..h.h..'] }, fx: { h: [[0, 0, 'wind', 1], [2, 0, 'wind', 1]] }, bl: { m: "3*16 | 7*16 | 4*16 | 3*16", oct: 1, v: 0.55 } }],
    ['主題：二胡', 8, M.ca, { eh: { m: M.A, oct: 0 }, rn: { b: 'r.....r...r.....' }, sg: { p: 1.1, lo: -8 }, pp: { a: ['......3.2.......', '....3.....2.3...'], lo: 0, v: 0.45 }, pc: { k: ['H.....h.H..h....', 'H.....h.H..h.hh.'] } }],
    ['第二段：笛子', 8, M.cb, { dz: { m: M.B, oct: 1, v: 0.9 }, rn: { b: 'r.....r...r.....' }, pp: { a: ['0.0.3.0.0.2.0.3.'], lo: -12, v: 0.45, cut: 2.2 }, sg: { p: 1.3, lo: -8 }, pc: { k: ['H..h..h.H..h.h..'] }, fx: { h: [[0, 0, 'wind', 0.7], [4, 0, 'wind', 0.7]] } }],
    ['主題：琵琶和低音胡琴', 8, M.ca, { pp: { m: M.A, oct: 0, v: 0.95 }, gh: { m: M.A, oct: -1, v: 0.9 }, rn: { b: 'r.....r...r.....' }, sg: { p: 1.3, lo: -8 }, pc: { k: ['H..h..h.H..h.hh.', 'H..h..h.H.hhH.h.'] }, bl: { a: ['............5...'], lo: 12, v: 0.45 } }]
  ], [['D..d..T.D..d.T..', 'D..d..T.D.TtT.T.']]); }

  // ───────────── 鳴雷山：雄壯；雷音塔 ─────────────
  { const M = MEL.mountain, bs = { b: ['r...r.r.f...r.o.'] };
  area('mountain', '鳴雷山', { bpm: 110, key: 60 }, { zh: 'zheng', yq: ['yangqin', D], pp: 'pipa', rn: 'ruan', sg: 'sheng', dz: 'dizi', sn: ['suona', { vol: 0.13 }], eh: 'erhu', gh: 'gehu', pc: ['perc', D], fx: ['fx', { vol: 0.2, rev: 0.4 }] }, [
    ['前奏：遠雷', 4, 'I vi IV Vs', { fx: { h: [[0, 0, 'thunder', 0.8]] }, pc: { k: ['D.......D...d.d.', 'D...d...D.d.TtTt'] }, sg: { p: 1.2 }, gh: { b: 'r.......r.......', bow: 7.2 }, zh: { at: 4, g: [-0.5, -8, 24], v: 0.6 } }],
    ['主題：笛子', 8, M.ca, { dz: { m: M.A, oct: 1, v: 0.95 }, pp: { a: ['0.2.3.2.4.2.3.2.'], lo: -12, v: 0.52 }, rn: bs, sg: { p: 1.1 }, pc: { k: ['D..t..T.d..t..T.', 'D..t..T.d.ttT.Tt'] } }],
    ['主題：二胡和嗩吶', 8, M.ca, { eh: { m: M.A }, sn: { m: M.A, v: 0.9 }, zh: { a: F2, lo: -12, v: 0.55 }, yq: { a: ['..4.5...4...5.4.'], lo: 0, v: 0.5 }, rn: bs, sg: { p: 1.4 }, pc: { k: ['D..t.tT.d..t.tT.', 'D..t.tT.d.ttTtTt'] } }],
    ['副歌', 8, M.cb, { eh: { m: M.B, v: 1.05 }, dz: { m: M.B, v: 0.8 }, zh: { a: FLOW, lo: -12, v: 0.48 }, rn: bs, gh: { b: 'r.......r.......', bow: 7.2 }, sg: { p: 1.7 }, pc: [{ k: ['D..t..T.d..t..T.'] }, { h: [[0, 0, 'bo', 0.32], [4, 0, 'bo', 0.3]] }], fx: { h: [[3, 8, 'thunder', 0.6]] } }],
    ['主題：全體', 8, M.ca, { sn: { m: M.A }, dz: { m: M.A, oct: 1, v: 0.85 }, eh: { m: M.A, v: 0.9 }, pp: { a: ['0.2.3.2.4.2.3.2.'], lo: -12, v: 0.52 }, zh: { a: FLOW, lo: -12, v: 0.45 }, rn: bs, sg: { p: 1.7 }, pc: [{ k: ['D.tt.tT.d.tt.tTs', 'D.tt.tT.dTtTtTTT'] }, { h: [[0, 0, 'bo', 0.35]] }] }]
  ]);
  dun('tower', '雷音塔', { bpm: 92, key: 57 }, { yq: ['yangqin', { rev: 0.5 }], rn: 'ruan', gh: 'gehu', sg: ['sheng', { rev: 0.7 }], dz: ['dizi', { rev: 0.7, vol: 0.16 }], eh: ['erhu', { rev: 0.6 }], bl: ['bell', { rev: 0.8 }], pc: ['perc', { rev: 0.4 }], fx: ['fx', { vol: 0.24, rev: 0.5 }] }, [
    ['前奏：雷聲', 4, 'vi vi I vi', { fx: { h: [[0, 0, 'thunder', 1], [2, 8, 'thunder', 0.7]] }, pc: { k: ['D...............', 'D.......d.d.t.t.'] }, gh: { b: 'r.......r.......', bow: 7.2 }, bl: { m: "6*16 | 5*16 | 3*16 | 6*16", oct: 1, v: 0.6 } }],
    ['主題：二胡', 8, M.dk, { eh: { m: dark(M.A), oct: 0 }, yq: { a: ['0.3.2.3.0.3.2.3.', '0.3.2.3.0.4.3.2.'], lo: -3, v: 0.48 }, rn: { b: 'r.....r.r.....r.' }, sg: { p: 1.1, lo: -8 }, pc: { k: ['D.....t.d.....t.', 'D.....t.d...t.tt'] } }],
    ['第二段：笛子', 8, 'vi I vi/I I vi/I vi/I I/vi vi', { dz: { m: dark(M.B), oct: 1, v: 0.95 }, yq: { a: ['0.3.4.3.5.3.4.3.'], lo: -3, v: 0.46 }, rn: { b: 'r.....r.f...r...' }, sg: { p: 1.3, lo: -8 }, pc: { k: ['D..t..t.d..t..t.'] }, fx: { h: [[3, 8, 'thunder', 0.7], [7, 8, 'thunder', 0.7]] } }],
    ['間奏：鼓聲', 4, 'vi vi bII vi', { pc: { k: ['T..T..t.D...t.t.', 'T..T..t.D.TtTtTt'] }, gh: { b: 'r.r.r.r.r.r.r.r.', bow: 1.3 }, bl: { m: "6*16 | 3*16 | 4*16 | 6*16", oct: 1, v: 0.6 } }],
    ['主題：一起', 8, M.dk, { eh: { m: dark(M.A), oct: 0 }, dz: { m: dark(M.A), oct: 1, v: 0.8 }, yq: { a: ['0.3.2.3.0.3.2.3.', '0.3.2.3.0.4.3.2.'], lo: -3, v: 0.5 }, rn: { b: 'r.....r.f...r.o.' }, sg: { p: 1.4, lo: -8 }, pc: { k: ['D..t..T.d..t..T.', 'D..t..T.d.ttT.Tt'] } }]
  ], [['D..d..T.D..d..T.', 'D..d..T.D.TtTtTt']]); }

  // ───────────── 幽影沼澤：低沉、黏糊糊；毒瘴洞 ─────────────
  { const M = MEL.swamp;
  area('swamp', '幽影沼澤', { bpm: 78, key: 63 }, { xi: ['xiao', { rev: 0.6 }], gh: 'gehu', qn: 'qin', pp: ['pipa', { vol: 0.6 }], eh: ['erhu', { rev: 0.5 }], sg: ['sheng', { rev: 0.7 }], pc: ['perc', { rev: 0.35, layer: 'day' }], fx: ['fx', { vol: 0.13 }] }, [
    ['前奏：木魚、泡泡', 4, 'vi vi II vi', { pc: { k: ['m..n..m...n.m...', 'm..n..m...n.m.nn'] }, gh: { b: 'r.....r...r.....', bow: 2.5 }, fx: { h: [[0, 5, 'drip', 0.9], [1, 11, 'drip', 0.7], [2, 14, 'drip', 0.8]] }, sg: { p: 0.9, lo: -8 } }],
    ['主題：洞簫', 8, M.ca, { xi: { m: M.A, v: 1.1 }, gh: { b: 'r.....r...r.....', bow: 2.5 }, qn: { a: ['0.....2...3.....'], lo: -24, v: 0.55 }, pc: { k: ['m..n..m...n.m...', 'm..n..m...n.m.nn'] }, sg: { p: 0.9, lo: -8 }, fx: { h: [[1, 11, 'drip', 0.8], [3, 12, 'drip', 0.8], [7, 13, 'drip', 0.7]] } }],
    ['第二段：二胡', 8, M.cb, { eh: { m: M.B, oct: -0 }, pp: { a: ['0..2..3...2..3..'], lo: -12, v: 0.5 }, gh: { b: 'r.......f.......', bow: 6 }, pc: { k: ['m..n.hm...n.m.h.'] }, sg: { p: 1.2, lo: -8 } }],
    ['主題：洞簫和琵琶', 8, M.ca, { xi: { m: M.A, v: 1.1, oct: 0 }, pp: { m: M.A, oct: 0, v: 0.7 }, gh: { b: 'r.....r...r.....', bow: 2.5 }, pc: { k: ['H..n..m.h.n.m.h.', 'H..n..m.h.n.mhnn'] }, sg: { p: 1.1, lo: -8 }, fx: { h: [[3, 12, 'drip', 0.8]] } }],
    ['間奏：蛙聲', 4, 'II vi II vi', { gh: { b: 'r..r......r..r..', bow: 1.2 }, pc: { k: ['m.m.....h.h.....', '..m.m.....h.hh..'] }, xi: { m: "#4*8 _3*8 | r*8 1 _2 3*4 | #4*8 _6*8 | /3*12 r*4", v: 0.8 }, fx: { h: [[0, 3, 'drip', 0.9], [2, 5, 'drip', 0.9]] } }]
  ]);
  dun('bogcave', '毒瘴洞', { bpm: 68, key: 59 }, { gh: ['gehu', { rev: 0.5 }], qn: ['qin', { rev: 0.6 }], xi: ['xiao', { rev: 0.85 }], eh: ['erhu', { rev: 0.7 }], sg: ['sheng', { rev: 0.85 }], bl: ['bell', { rev: 0.95 }], pc: ['perc', { rev: 0.6, vol: 0.34 }], fx: ['fx', { rev: 0.85, vol: 0.15 }] }, [
    ['前奏：毒泡', 4, 'vi II vi II', { gh: { b: 'r', bow: 15.5 }, fx: { h: [[0, 5, 'drip', 1], [0, 13, 'drip', 0.6], [1, 9, 'drip', 0.9], [2, 2, 'drip', 0.7], [3, 11, 'drip', 0.9]] }, bl: { m: "6*16 | #4*16 | 3*16 | 2*16", oct: 0, v: 0.6 }, pc: { k: ['................', 'm.....n.........'] } }],
    ['主題：低音胡琴', 8, M.ca, { gh: { m: M.A, oct: 0, v: 1.2 }, qn: { a: ['0.......2.......', '0.....2.........'], lo: -24, v: 0.6 }, sg: { p: 1.1, lo: -8 }, pc: { k: ['m.....n...m.....', 'm.....n...m.n...'] }, fx: { h: [[1, 11, 'drip', 0.9], [3, 11, 'drip', 0.9], [7, 12, 'drip', 0.8]] } }],
    ['第二段：洞簫', 8, M.cb, { xi: { m: M.B, oct: 0 }, qn: { a: ['0.....2.3.......'], lo: -24, v: 0.6 }, gh: { b: 'r.......r.......', bow: 7.2 }, sg: { p: 1.3, lo: -8 }, pc: { k: ['m.....n...m.....'] } }],
    ['主題：二胡', 8, M.ca, { eh: { m: M.A, oct: 1, v: 0.95 }, gh: { b: 'r.....r...r.....', bow: 2.5 }, qn: { a: ['0.....2...3.....'], lo: -24, v: 0.55 }, sg: { p: 1.3, lo: -8 }, pc: { k: ['m..n..m...n.m...', 'm..n..m...n.m.nn'] }, fx: { h: [[1, 11, 'drip', 0.9], [5, 11, 'drip', 0.8]] } }]
  ], [['D.....d.D...d...', 'D.....d.D..d.t..']]); }

  // ───────────── 千機城：揚琴＋木魚、梆子，像機關在跑；機關樓 ─────────────
  { const M = MEL.gearcity, mach = ['m.cbm.c.m.cbmcb.', 'm.cbm.c.m.cbmcbb'], bs = { b: 'r.r.o.r.r.r.o.f.' };
  area('gearcity', '千機城', { bpm: 122, key: 62 }, { yq: ['yangqin', { vol: 0.44 }], pp: 'pipa', rn: 'ruan', dz: 'dizi', eh: 'erhu', sg: 'sheng', pc: ['perc', D], mc: ['perc', { vol: 0.5, pan: 0.3 }], gh: 'gehu' }, [
    ['前奏：齒輪', 4, 'vi vi I vi', { mc: { k: mach }, rn: { at: 2, b: 'r.r.o.r.r.r.o.f.' }, yq: { at: 1, a: '0.3.2.3.0.3.2.3.', lo: 0, v: 0.5 }, pc: { at: 2, k: 'H...h...H...h.h.' } }],
    ['主題：揚琴', 8, M.ca, { yq: { m: M.A, oct: 0, v: 0.95 }, mc: { k: mach }, rn: bs, pp: { a: ['..2...3...2...3.'], lo: -12, v: 0.5, cut: 2 }, sg: { p: 0.9 }, pc: { k: ['H...h.h.H..hh.h.'] } }],
    ['主題：笛子', 8, M.ca, { dz: { m: M.A }, yq: { a: ['0.3.2.3.4.3.2.3.'], lo: 0, v: 0.5 }, mc: { k: mach }, rn: bs, sg: { p: 1.1 }, pc: { k: ['H..hh.h.H..hh.hh'] } }],
    ['副歌：二胡', 8, M.cb, { eh: { m: M.B, v: 1.05 }, yq: { a: ['4.3.4.5.4.3.4.6.'], lo: 0, v: 0.48 }, pp: { a: ['0.2.3.2.0.2.3.2.'], lo: -12, v: 0.5, cut: 2 }, mc: { k: 'c.c.c.c.c.c.c.cb' }, rn: { b: 'r.....r.f...r.o.' }, gh: { b: 'r.......r.......', bow: 7.2 }, sg: { p: 1.5 }, pc: { k: ['T...h.h.t...h.hh'] } }],
    ['間奏：發條', 4, 'vi ii III vi', { mc: { k: ['mcbcmcbcmcbcmcbc'] }, yq: { a: ['0123432101234321'], lo: 0, v: 0.45 }, rn: { b: 'r...r...r...r...' }, pc: { k: ['k.......k.......', 'k.......k...k.k.'] } }],
    ['主題：全體', 8, M.ca, { yq: { m: M.A, oct: 0, v: 0.9 }, dz: { m: M.A, v: 0.85 }, eh: { m: M.A, oct: -1, v: 0.8 }, pp: { a: ['0.2.3.2.0.2.3.2.'], lo: -12, v: 0.5, cut: 2 }, mc: { k: mach }, rn: bs, sg: { p: 1.4 }, pc: { k: ['T..hh.h.t..hh.hh', 'T..hh.h.t.TtT.Tt'] } }]
  ]);
  dun('gearworks', '機關樓', { bpm: 108, key: 57 }, { yq: ['yangqin', { rev: 0.45, vol: 0.4 }], pp: 'pipa', rn: 'ruan', gh: 'gehu', sg: ['sheng', { rev: 0.6 }], xi: ['xiao', { rev: 0.6 }], eh: ['erhu', { rev: 0.5 }], mc: ['perc', { vol: 0.55, pan: 0.25, rev: 0.4 }], pc: ['perc', { vol: 0.34, rev: 0.4 }] }, [
    ['前奏：暗處的齒輪', 4, 'vi vi bII vi', { mc: { k: ['c...c...c...c...', 'c...c...c.c.c.cb'] }, gh: { b: 'r.......r.......', bow: 7.2 }, pc: { k: ['k...............', '........k.......'] } }],
    ['主題：揚琴低音', 8, M.ca, { yq: { m: M.A, oct: 0, v: 0.9 }, mc: { k: ['c.b.c.b.c.b.c.bb'] }, rn: { b: 'r...r...r...r.o.' }, sg: { p: 1, lo: -8 }, pc: { k: ['d.......k.......', 'd.......k...d.d.'] } }],
    ['第二段：洞簫', 8, M.cb, { xi: { m: M.B, oct: 0 }, yq: { a: ['0...3...2...3...'], lo: 0, v: 0.45 }, mc: { k: ['c.c.c.c.c.c.c.c.'] }, rn: { b: 'r.....r.f.......' }, sg: { p: 1.3, lo: -8 }, pc: { k: ['d...m...d...m.m.'] } }],
    ['間奏：連桿', 4, 'vi bII vi bII', { mc: { k: ['cbcbmbcbcbcbmbmb'] }, pp: { a: ['0.0.0.2.0.0.0.3.'], lo: -15, v: 0.6, cut: 2 }, pc: { k: ['k...d...k..dd...'] }, gh: { b: 'r...r...r...r...', bow: 2 } }],
    ['主題：二胡和揚琴', 8, M.ca, { eh: { m: M.A, oct: 0 }, yq: { m: M.A, oct: 1, v: 0.6 }, pp: { a: ['0.0.2.0.0.0.3.0.'], lo: -15, v: 0.5, cut: 2 }, mc: { k: ['c.b.c.b.c.b.c.bb'] }, rn: { b: 'r...r...r...r.o.' }, sg: { p: 1.3, lo: -8 }, pc: { k: ['D...k...d...k.d.'] } }]
  ], [['D...T...D...T.T.', 'D...T...D.d.TtTt']]); }

  // ───────────── 雲海天路：開闊明亮；天外雲宮 ─────────────
  { const M = MEL.skyway;
  area('skyway', '雲海天路', { bpm: 86, key: 65 }, { zh: ['zheng', { rev: 0.5 }], bl: ['bell', { vol: 0.16 }], rn: 'ruan', sg: ['sheng', { rev: 0.7 }], dz: ['dizi', { rev: 0.55 }], eh: ['erhu', { rev: 0.5 }], xi: ['xiao', { rev: 0.6 }], gh: 'gehu', pc: ['perc', { vol: 0.3, rev: 0.4, layer: 'day' }], fx: ['fx', { vol: 0.08 }] }, [
    ['前奏：雲', 4, 'I vi IV Vs', { zh: [{ a: FLOW, lo: -12, v: 0.42 }, { g: [15, -12, 28], v: 0.4 }], sg: { p: 1.2 }, bl: { m: "5*16 | 3*16 | 6*16 | 5*16", oct: 1, v: 0.6 }, fx: { h: [[0, 0, 'wind', 1], [2, 8, 'wind', 0.8]] } }],
    ['主題：笛子', 8, M.ca, { dz: { m: M.A, oct: 1, v: 0.95 }, zh: { a: FLOW, lo: -12, v: 0.46 }, rn: { b: 'r.......f...r...' }, sg: { p: 1.2 }, pc: { k: 'd.......h.....h.' } }],
    ['副歌：二胡', 8, M.cb, { eh: { m: M.B, v: 1.05 }, zh: { a: FLOW, lo: -12, v: 0.48 }, rn: { b: 'r.....r.f...o...' }, sg: { p: 1.6 }, gh: { b: 'r.......r.......', bow: 7.2 }, pc: { k: 'D...h...d..hh.h.' }, bl: { a: ['............6...'], lo: 0, v: 0.5 } }],
    ['主題：洞簫', 8, M.ca, { xi: { m: M.A }, zh: { a: F2, lo: -12, v: 0.5 }, bl: { m: "r*8 3'*8 | r*8 6*8 | r*8 5*8 | r*8 3'*8 | r*8 6*8 | r*8 5*8 | r*8 2'*8 | r*8 5*8", v: 0.5, oct: 0 }, sg: { p: 1.2 }, rn: { b: 'r.......f.......' }, fx: { h: [[0, 0, 'wind', 0.8], [4, 0, 'wind', 0.8]] } }],
    ['副歌：全體', 8, M.cb, { eh: { m: M.B }, dz: { m: M.B, v: 0.9 }, zh: { a: FLOW, lo: -12, v: 0.5 }, rn: { b: 'r..r..r.f...o...' }, sg: { p: 1.8 }, gh: { b: 'r.......r.......', bow: 7.2 }, pc: [{ k: 'D..hh.h.d..hh.hh' }, { h: [[0, 0, 'bo', 0.35], [4, 0, 'bo', 0.3]] }] }]
  ]);
  dun('cloudpalace', '天外雲宮', { bpm: 76, key: 60 }, { bl: ['bell', { rev: 0.85, vol: 0.22 }], zh: ['zheng', { rev: 0.6 }], sg: ['sheng', { rev: 0.8 }], gh: ['gehu', { rev: 0.4 }], eh: ['erhu', { rev: 0.6 }], xi: ['xiao', { rev: 0.75 }], dz: ['dizi', { rev: 0.7, vol: 0.15 }], rn: 'ruan', pc: ['perc', { rev: 0.5, vol: 0.32 }] }, [
    ['前奏：宮門', 4, 'vi IV ii III', { bl: { m: "6*8 3'*8 | 1'*8 6*8 | 4'*8 2'*8 | 7*8 3'*8", oct: 0, v: 0.8 }, sg: { p: 1.3, lo: -8 }, gh: { b: 'r.......r.......', bow: 7.2 }, pc: { h: [[0, 0, 'luo', 0.5], [2, 0, 'dagu', 0.5], [3, 8, 'dagu', 0.4]] } }],
    ['主題：洞簫', 8, M.dk, { xi: { m: dark(M.A) }, zh: { a: ['0.2.3.4.5.4.3.2.'], lo: -12, v: 0.48 }, sg: { p: 1.2, lo: -8 }, bl: { a: ['............5...', '........4.......'], lo: 12, v: 0.5 }, gh: { b: 'r.......r.......', bow: 7.2 } }],
    ['雲來主題（失落版）', 8, 'vi I/vi ii III vi I/Vs vi/III vi', { eh: { m: THEME_DARK, v: 1.05 }, zh: { a: FLOW, lo: -12, v: 0.42 }, rn: { b: 'r.....r.f.......' }, sg: { p: 1.6, lo: -8 }, gh: { b: 'r.......r.......', bow: 7.2 }, pc: { k: ['D.......d.....d.'] } }],
    ['間奏：迷陣', 4, 'vi bII vi III', { bl: { m: "6 3' 1' 3' 6 3' 1' 3' | 4' 2' 4' b7 4' 2' 4' b7 | 6 3' 1' 3' 6 3' 1' 3' | 7 3' #5 3' 7 3' #5 3'", v: 0.6 }, sg: { p: 1.3, lo: -8 }, gh: { b: 'r.......r.......', bow: 7.2 }, pc: { k: ['D...............', '............d.d.'] } }],
    ['主題：笛子和二胡', 8, M.dk, { dz: { m: dark(M.A), oct: 1, v: 0.9 }, eh: { m: dark(M.A), v: 0.95 }, zh: { a: FLOW, lo: -12, v: 0.44 }, rn: { b: 'r.....r.f...o...' }, sg: { p: 1.6, lo: -8 }, pc: { k: ['D.....d.D...d...', 'D.....d.D..dt.tt'] } }]
  ]); }

  // ───────────── 魔王戰 ─────────────
  // 每隻魔王：自己的主題（A）、主奏樂器、鼓點和琵琶的推進方式；第二段是那個地區的旋律；最後是全體的高潮
  const C8 = [
    ["vi ii I vi I/vi vi III vi", ">6*6 >1'*2 >2'*4 >3'*4 | >2'*6 >1'*2 >6*8 | >1'*6 >2'*2 >3'*4 >5'*4 | >/3'*12 r*4 | >5'*6 >3'*2 >2'*4 >3'*4 | >1'*6 >2'*2 >6*8 | >7*4 >1' >7 >#5*4 >7*4 | >/6*12 r*4"],
    ["vi I vi vi ii vi III vi", ">3'*3 >2'*3 >1' >2'*3 >1'*3 >6 | >1'*3 >6*3 >5 >6*8 | >3'*3 >2'*3 >1' >2'*3 >3'*3 >5' | >/3'*12 r*4 | >4'*3 >2'*3 >2' >1'*3 >2'*3 >4' | >3'*3 >2'*3 >1' >6*8 | >7*3 >#5*3 >7 >2'*3 >7*3 >#5 | >/6*12 r*4"],
    ["vi ii vi III vi ii III vi", ">6*3 >6*3 >6 r 5 6 1' | >2'*3 >2'*3 >1' r 6 1' 2' | >3'*3 >3'*3 >2' r 1' 2' 3' | >/3'*4 #5*4 ~7*8 | >6*3 >6*3 >6 r 5 6 1' | >4'*3 >4'*3 >3' r 2' 1' 6 | >7*4 #5*4 3*4 #5*4 | >/6*12 r*4"],
    ["E5 E5 E5 E5 ii/E5 E5 IV/E5 E5", ">3*3 >4*3 >#5 r #5 6 7 | >6*3 >#5*3 >4 >#5*8 | >7*3 >1'*3 >2' r 7 1' 2' | >/3'*12 r*4 | >4'*3 >3'*3 >2' >1'*3 >7*3 >6 | >7*3 >6*3 >#5 >7*8 | >4*3 >6*3 >1' >7*3 >#5*3 >4 | >/3*12 r*4"]
  ];
  const OST = { run: ['0010002000103020', '0010002000302010'], gallop: ['0.000.000.002.30', '0.000.000.302.10'], tre: ['0033002200330044', '0033002200445533'], stomp: ['0...0.0.2...3.2.', '0...0.0.3...2.3.'], tick: ['0.3.0.3.2.3.0.3.', '0.3.0.3.4.3.2.3.'], sway: ['0..3..2.0..3..2.', '0..3..2.4..3..2.'] };
  const BEAT = { war: [['D..rd.r.D.r.d.rs', 'D..rd.r.D.r.dTts'], ['D.srd.srD.srd.sr', 'D.srd.srD.TrTtTt']], gallop: [['D.dtD.dtD.dtT.tt', 'D.dtD.dtD.dtTtTt'], ['D.dtDsdtD.dtTstt', 'D.dtDsdtDtTtTTTT']], march: [['D...T...D.d.T...', 'D...T...D.d.T.Tt'], ['D..dT.s.D.d.T.ss', 'D..dT.s.DdDdTTTT']], hand: [['D..hH.h.D..hHhh.', 'D..hH.h.D.hhHhHh'], ['D.shH.shD.shHhsh', 'D.shH.shD.TtTtTt']], swing: [['D..t..d.D..t..T.', 'D..t..d.D..tT.Tt'], ['D.st.sd.D.st.sT.', 'D.st.sd.DTtTtTTT']], mach: [['D.c.T.c.D.ckT.c.', 'D.c.T.c.D.ckT.kk'], ['D.ccTkccD.ccTkck', 'D.ccTkccDkTtTkTt']], mud: [['D..m..d.D.m...T.', 'D..m..d.D.m.T.T.'], ['D.sm.sd.D.sm.sT.', 'D.sm.sd.DtTtDtTT']] };
  const GB = { run: 'r.rrr.r.r.rrr.r.', gallop: 'r.rrr.rrr.rrr.r.', slow: 'r...r...r...r.r.', sway: 'r..r..r.r..r..r.' };
  function bossOf(name, title, o) {
    G.scores.add(name, () => {
      const [ck, cm] = C8[o.c8 || 0], c4 = o.c4 || 'vi vi bII III', B = BEAT[o.beat], pp = { a: OST[o.ost], lo: -15, v: 0.64, cut: 1.7 }, gb = GB[o.gb || 'run'], lead = o.lead, L = (m, v, oct) => ({ m, v: v || 1, oct: oct || 0 }), P = {};
      const tr = { pp: ['pipa', { vol: 0.36, rev: 0.16 }], gh: ['gehu', { vol: 0.2, rev: 0.16 }], rn: ['ruan', { vol: 0.36, rev: 0.08 }], pc: ['perc', { vol: 0.46 }], sn: ['suona', { vol: 0.18 }], eh: ['erhu', { vol: 0.19, pan: -0.16 }], dz: ['dizi', { vol: 0.16, pan: 0.3 }], yq: ['yangqin', { vol: 0.42 }], sg: ['sheng', { vol: 0.036 }], bl: ['bell', { vol: 0.15 }], fx: ['fx', { vol: o.fxv || 0.16, rev: 0.4 }] };
      const drive = (k, x) => Object.assign({ pp, gh: { b: gb, bow: gb === GB.run || gb === GB.gallop ? 0.95 : 1.8 }, rn: { b: 'r...r...r...r.o.', cut: 3 }, pc: { k }, sg: { p: x || 1 } }, o.fx ? { fx: { h: o.fx } } : {});
      const sing = (P0, m, list, extra) => { for (const [k, v, oc] of list) P0[k] = [].concat(P0[k] || [], P0[k] && !P0[k].m && (k === 'gh') ? [] : [], L(m, v, (oc || 0) + (extra || 0))); if (list.some(q => q[0] === 'gh')) P0.gh = P0.gh.filter(q => q.m); if (list.some(q => q[0] === 'pp')) P0.pp = P0.pp.filter(q => q.m); return P0; };
      const secs = [
        ['前奏', 4, c4, { pc: [{ k: o.intro || ['D.....d.D.......', 'D.....d.D...d.d.', 'D..d..D.d.D.d...', 'D..d..D.DdTtTtTT'] }, { h: [[0, 0, 'luo', 0.6]] }], gh: { b: 'r', bow: 15.5 }, pp: Object.assign({ at: 2 }, pp), fx: { h: o.fx || [] } }],
        ['主題', 8, o.CA, (() => { const q = sing(drive(B[0]), o.A, lead, o.oct); q.pc = [q.pc, { h: [[0, 0, 'bo', 0.34]] }]; return q; })()],
        [`第二段：${o.from}的旋律`, 8, o.CT, (() => { const q = sing(drive(o.k2 || ['D...r.r.d...r.r.', 'D...r.r.d.r.r.rr'], 1.6), o.T, o.lead2 || [['eh', 1.1]], o.oct2); q.rn = { b: 'r.....r.r...f...' }; q.yq = [].concat(q.yq || [], { a: ['4.5.6.5.4.5.6.5.', '4.5.6.7.6.5.4.5.'], lo: 0, v: 0.5 }); q.pc = [q.pc, { h: [[0, 0, 'luo', 0.35]] }]; return q; })()],
        ['高潮：全體', 8, ck, (() => { const q = sing(drive(B[1], 1.7), cm, [['sn', 1], ['eh', 0.75], ['dz', 0.8]], o.oct); q.rn = { b: 'r..r..r.r...r.o.' }; q.pc = [q.pc, { h: [[0, 0, 'bo', 0.45], [4, 0, 'bo', 0.4]] }]; return q; })()],
        ['鼓的間奏', 4, c4, { pc: [{ k: o.brk || ['D..D..D.d.Tt.tT.', 'D..D..D.TtTt.tT.', 'D.d.D.d.DdDdT.T.', 'DdDdTtTtDDTTTTTT'] }, { h: [[0, 0, 'luo', 0.6]] }], gh: { b: 'r', bow: 15.5 }, pp: { a: OST.tre, lo: -12, v: 0.6, cut: 1.5 } }],
        ['主題再現', 8, o.CA, (() => { const q = sing(drive(B[1], 1.6), o.A, lead.concat([['eh', 0.75], ['sn', 0.7]].filter(x => !lead.some(y => y[0] === x[0]))), o.oct); q.pc = [q.pc, { h: [[0, 0, 'bo', 0.45], [4, 0, 'bo', 0.35]] }]; return q; })()]
      ].concat(o.more || []);
      const jump = 28, up = o.up == null ? 2 : o.up, S = make({ name, title, gain: o.gain || 1, bpm: o.bpm, key: o.key, loop: 4, modes: { 平常: { on: {} }, 發怒: { on: { rage: 1 }, tempo: 1.1, key: up, jump, fade: 0.25 }, 大招: { on: { rage: 1, ult: 1 }, tempo: 1.1, key: up } } }, tr, secs);
      const n = S.bars, rg = S.track('perc', { vol: 0.4, pan: 0.18, rev: 0.2, layer: 'rage' }), rp = S.track('pipa', { vol: 0.34, pan: 0.45, rev: 0.2, layer: 'rage' }), rs = S.track('suona', { vol: 0.1, pan: -0.25, rev: 0.4, layer: 'rage' }), ug = S.track('perc', { vol: 0.48, pan: -0.1, rev: 0.4, layer: 'ult' }), ub = S.track('bell', { vol: 0.17, pan: 0.1, rev: 0.7, layer: 'ult' }), ue = S.track('erhu', { vol: 0.09, pan: 0.3, rev: 0.6, layer: 'ult' });
      S.beat(rg, 0, n, o.rage || ['TttrTttrTttrTtTt', 'TttrTttrTtTtTTTT'], DRUM, { v: 0.9 }); S.beat(rg, 4, n - 4, ['l.......s.......', '........s...l...'], DRUM); S.arp(rp, 0, n, S.CC, ['4445444644454447', '4445444644474645'], { lo: -15, v: 0.55, cut: 1.2 }); S.sing(rs, 12, o.T, { v: 0.85, oct: o.oct2 || 0 });
      for (let b = 0; b < n; b += 4) { S.hit(ug, b * 16, 'luo', 0.7); S.roll(ug, b + 2, 0, 32, 'dagu', 0.18, 0.72, 1); S.roll(ug, b + 3, 0, 16, 'bos', 0.06, 0.3, 1); } for (let b = 0; b < n; b++) { const c = CH[S.CC[b][0]], d = CH[S.CC[b][S.CC[b].length - 1]]; S.note(ub, b * 16, S.key + 12 + c[0], 0.8); S.note(ub, b * 16 + 8, S.key + 12 + d[2], 0.6); S.ev.push({ t: b * 16, inst: 'erhu', tr: ue, ph: Array.from({ length: 16 }, (_, i) => ({ m: S.key + 12 + (i < 8 ? c : d)[2], d: 1, v: 0.75, o: '', up: 1 })), g: S.tracks[ue].vol }); }
      return S.done();
    });
  }
  bossOf('b_catfish', '鯰魚大王', { bpm: 126, key: 62, beat: 'swing', ost: 'sway', gb: 'sway', from: '赤沙河', lead: [['eh', 1.05], ['gh', 0.9, -1]], T: dark(MEL.river.A), CT: MEL.river.dk, lead2: [['dz', 1.1]], c8: 1, fxv: 0.2, fx: [[1, 6, 'drip', 0.9], [3, 10, 'drip', 0.9]],
    A: "6*3 5*3 3 2*3 _3*3 5 | 6*3 1'*3 6 5*8 | 3*3 5*3 6 1'*3 _6*3 5 | 3*12 r*4 | 6*3 5*3 6 1'*3 _2'*3 1' | 2'*3 6*3 2' 1'*8 | 6*3 1'*3 6 5*3 _3*3 2 | /6*12 r*4", CA: 'vi vi/I vi vi vi ii/vi vi/I vi' });
  bossOf('b_crow', '火鴉王', { bpm: 146, key: 64, beat: 'war', ost: 'run', from: '赤焰谷', lead: [['sn', 1]], T: MEL.valley.B, CT: MEL.valley.cb, c8: 0, fxv: 0.12, fx: [[0, 0, 'crackle', 1], [3, 0, 'crackle', 1]],
    A: ">6 6 5 6 1'*4 6*4 | >3' _2' 1' 2' 6*8 | >6 6 5 6 1'*4 2'*4 | >/3'*12 r*4 | >5' _3' 2' 3' 1'*4 2'*4 | >3' _2' 1' 6 5*8 | 6 5 3 5 6 1' 2' 3' | >/6*12 r*4", CA: 'vi vi ii vi I vi/I vi vi' });
  bossOf('b_wolf', '霜狼', { gain: 0.88, bpm: 152, key: 67, beat: 'gallop', ost: 'gallop', gb: 'gallop', from: '寒霜嶺', lead: [['eh', 1.05], ['dz', 0.8]], T: dark(MEL.frost.A), CT: MEL.frost.dk, lead2: [['dz', 1.1]], c8: 2, fxv: 0.14, fx: [[0, 0, 'wind', 1]],
    A: "6*3 6*1 6 3 6*4 1'*4 | 2'*3 1'*1 2' 3' 6*8 | 6*3 6*1 6 5 3*4 5*4 | 6*12 r*4 | 3'*3 3'*1 3' 2' 1'*4 2'*4 | 3'*3 2'*1 1' 6 1'*8 | 7*3 7*1 7 1' 2'*4 7*4 | >/3'*12 r*4", CA: 'vi ii/vi vi vi vi vi III III', up: 1 });
  bossOf('b_general', '殭屍將軍', { gain: 0.9, bpm: 114, key: 62, beat: 'march', ost: 'stomp', gb: 'slow', from: '荒墳坡', lead: [['sn', 1], ['gh', 0.9, -1]], T: MEL.grave.A, CT: MEL.grave.ca, c8: 2,
    A: ">6,*4 >6,*4 1*4 6,*4 | >3*6 _2*2 1*8 | >6,*4 >6,*4 1*4 3*4 | >4*6 _3*2 3*8 | >6*4 >6*4 5*4 3*4 | >4*6 _3*2 2*4 4*4 | 3*4 #5*4 7*4 #5*4 | >/6*12 r*4", CA: 'vi vi vi ii/vi vi/I ii III vi' });
  bossOf('b_queen', '沙蠍女王', { bpm: 138, key: 57, beat: 'hand', ost: 'run', from: '蜃氣沙漠', lead: [['sn', 1], ['pp', 1.4]], oct: 1, T: MEL.desert.B, CT: MEL.desert.cb, oct2: 1, c8: 3, c4: 'III III ii III', up: 1, fxv: 0.12, fx: [[0, 0, 'wind', 1]],
    A: "3 4 3 r 3 4 #5 6 | 7*4 6 _#5 4 _#5 3*4 | 3 4 3 r #5 6 7 1' | >7*12 r*4 | 2' _1' 7 6 7*4 #5*4 | 6 _7 6 #5 4*8 | 4 _#5 6 _#5 4 _3 4 #5 | >/3*12 r*4", CA: 'E5 E5 E5 E5 E5 IV/ii ii E5' });
  bossOf('b_drum', '雷鼓獸', { gain: 0.9, bpm: 142, key: 62, beat: 'war', ost: 'stomp', from: '鳴雷山', lead: [['sn', 1], ['dz', 0.7]], T: dark(MEL.mountain.A), CT: MEL.mountain.dk, c8: 0, fxv: 0.34, fx: [[0, 0, 'thunder', 0.9]], intro: ['T..T..T.D.......', 'T..T..T.D...d.d.', 'T.TtT.TtD.D.D...', 'TtTtTtTtDDDDTTTT'], brk: ['T..T..T.TtTtT...', 'D..D..D.DdDdD...', 'T..TD..DT..TD..D', 'TtTtDdDdTTTTDDDD'], k2: ['D..t..d.t..D..t.', 'D..t..d.t..Dt.tt'],
    A: ">6 >6 r*4 >6 >6 r*4 | 3 5 6 1' 6*4 5*4 | >6 >6 r*4 >1' >1' r*4 | 2' 1' 6 1' 2'*8 | >3' >3' r*4 >2' >2' r*4 | 1' 2' 1' 6 5*4 6*4 | 3 5 6 1' 2' 3' 5' 3' | >/6*12 r*4", CA: 'vi vi/I vi ii vi/ii vi/I vi vi' });
  bossOf('b_toad', '蟾蜍王', { bpm: 118, key: 61, beat: 'mud', ost: 'stomp', gb: 'slow', from: '幽影沼澤', lead: [['sn', 1], ['gh', 0.95, -1]], oct: 0, T: MEL.swamp.B, CT: MEL.swamp.cb, c8: 1, fxv: 0.22, fx: [[0, 6, 'drip', 0.9], [2, 10, 'drip', 0.9]],
    A: "6 r 6 1' #2' _2' 1' r | 6 r 5 6 r*8 | 6 r 6 1' #2' _2' #4'*4 | /3'*10 r*6 | 6' r 6' 5' 3' _#4' _3' r | 2' r 3' 2' 1'*8 | 2' _#2' _2' 1' 7*4 #5*4 | >/6*12 r*4".replace(/6' r 6'/, "3' r 3'").replace("5' 3' _#4'", "5' 3' _#4'"), CA: 'vi vi vi vi vi ii/vi ii/III vi' });
  bossOf('b_mecha', '木甲將軍', { gain: 0.9, bpm: 134, key: 62, beat: 'mach', ost: 'tick', from: '千機城', lead: [['yq', 1.25], ['pp', 1.1]], T: MEL.gearcity.B, CT: MEL.gearcity.cb, c8: 2, rage: ['TckrTckrTckrTkTt', 'TckrTckrTkTkTTTT'], intro: ['k...c...k...c.c.', 'k..kc...k..kc.cc', 'D..kc.k.D..kc.kk', 'DkckDkckDkDkTTTT'],
    A: "6 3 6 3 1' 3 6 3 | 5 3 5 3 6*4 3*4 | 6 3 6 3 1' 3 2' 3 | 3'*8 2'*8 | 1' 6 1' 6 2' 6 1' 6 | 5 3 5 3 5 6 1'*4 | 7 #5 7 #5 2' #5 7 #5 | >/6*12 r*4", CA: 'vi I/vi vi vi/ii ii I III vi' });
  bossOf('b_demon', '幻天魔君', { gain: 0.9, bpm: 132, key: 60, beat: 'war', ost: 'run', from: '雲來鎮', lead: [['sn', 1], ['eh', 0.8]], T: THEME_DARK, CT: 'vi I/vi ii III vi I/Vs vi/III vi', lead2: [['eh', 1.1], ['dz', 0.7]], c8: 0,
    A: "6*8 _1'*8 | 7*6 _6*2 #5*8 | 6*4 1'*4 3'*4 2'*4 | /3'*12 r*4 | 4'*8 _2'*4 1'*4 | 3'*6 _2'*2 1'*4 6*4 | 2'*4 1' _7 #5*4 7*4 | >/6*12 r*4", CA: 'vi III vi vi ii vi ii/III vi',
    more: [['最後：雲來主題對抗', 8, 'vi I/vi I vi ii/vi Vs ii/IV III', { sn: { m: THEME_B.replace('/5*12 r*4', '/3\'*12 r*4').replace("6*6 1'*2 2'*4 3'*4", "6*6 1'*2 2'*4 3'*4") }, eh: { m: THEME_B.replace('/5*12 r*4', '/3\'*12 r*4'), v: 0.9 }, dz: { m: THEME_B.replace('/5*12 r*4', '/3\'*12 r*4'), v: 0.8 }, pp: { a: OST.run, lo: -15, v: 0.64, cut: 1.7 }, gh: { b: GB.run, bow: 0.95 }, rn: { b: 'r..r..r.r...r.o.' }, sg: { p: 2 }, bl: { a: ['4.......5.......'], lo: 0, v: 0.7 }, pc: [{ k: BEAT.war[1] }, { h: [[0, 0, 'luo', 0.6], [0, 0, 'bo', 0.45], [4, 0, 'bo', 0.45]] }] }]] });
})();
