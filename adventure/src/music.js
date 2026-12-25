'use strict';
// 背景音樂：用 Web Audio 即時合成的原創小曲。每區一首，另外有迷宮、魔王戰、勝利和標題的曲子。
// 曲譜寫法（類似簡譜）：每個記號是一個八分音符；數字是這首曲子音階（scale）的第幾個音，後面加 ' 升八度、, 降八度；
// - 是延長上一個音，. 是休止，| 只是小節線（每小節 8 個記號）。
// chords 是每小節的和弦（根音距離主音幾個半音，加 m 是小三和弦），低音（bass）和伴奏（arp）照著和弦自動彈：
//   bass：r 根音、o 高八度、f 五度；arp：1 根音、3 三度、5 五度、8 高八度；drum：k 大鼓、s 小鼓、h 鈸
(function () {
  const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], HARM = [0, 2, 3, 5, 7, 8, 11], YU = [0, 3, 5, 7, 10],
    LYD = [0, 2, 4, 6, 7, 9, 11], PHRYG = [0, 1, 4, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10];
  const SONGS = {
    title: { bpm: 84, root: 60, scale: MAJOR, lead: ['triangle', 0.07], arp: ['sine', 0.03],
      mel: '5, - 1 - 2 - 3 - | 5 - - - 3 - 2 - | 1 - 2 - 3 - 5 - | 6 - - - - - . . | 6 - 5 - 3 - 5 - | 2 - - - 3 - 1 - | 6, - 1 - 2 - 3 2 | 1 - - - - - . .',
      chords: [0, 0, '9m', 5, '9m', 7, 5, 0], bass: 'r...f...', arpPat: '1.5.8.5.', drum: 'k.......' },
    town: { bpm: 100, root: 62, scale: MAJOR, lead: ['square', 0.022], arp: ['triangle', 0.03],
      mel: '3 - 5 - 6 - 5 3 | 2 - 3 - 1 - - - | 2 - 3 5 6 - 1\' 6 | 5 - - - . . . . | 6 - 1\' - 2\' 1\' 6 5 | 3 - 5 - 6 - - - | 5 3 2 3 5 - 3 2 | 1 - - - . . . . |' +
        '1\' - 6 - 5 - 6 1\' | 2\' - 1\' 6 5 - - - | 3 - 5 6 1\' - 6 5 | 6 - - - . . 5 6 | 1\' - 2\' - 3\' - 2\' 1\' | 6 - 5 - 3 - 5 6 | 5 3 2 1 2 - 3 - | 1 - - - . . . .',
      chords: [0, 0, '9m', 7, 5, '9m', 7, 0, 5, 7, '9m', 5, 0, '9m', 7, 0], bass: 'r.f.o.f.', arpPat: '.3.5.3.5', drum: 'k.h.s.h.' },
    forest: { bpm: 92, root: 64, scale: YU, lead: ['triangle', 0.07], arp: ['sine', 0.03],
      mel: '1 - 2 3 5 - 3 2 | 1 - - - 5, - - - | 1 - 2 3 5 - 1\' - | 5 - 3 - - - . . | 4 - 5 - 1\' - 5 4 | 3 - 2 - 1 - 2 - | 3 - 2 1 5, - 1 - | 1 - - - . . . .',
      chords: ['0m', 8, '0m', 10, '7m', 8, 10, '0m'], bass: 'r..r..f.', arpPat: '1.5.3.5.', drum: '..h...h.' },
    river: { bpm: 112, root: 65, scale: MAJOR, lead: ['square', 0.02], arp: ['triangle', 0.028],
      mel: '1 2 3 5 - 3 5 6 | 5 - 3 - 2 - . . | 1 2 3 5 - 6 1\' - | 6 5 3 5 - - . . | 6 - 6 1\' 6 5 3 - | 5 - 5 6 5 3 2 - | 3 5 3 2 1 - 2 3 | 1 - - - . . 5, 6,',
      chords: [0, 7, '9m', 7, 5, '2m', 0, 0], bass: 'r.o.f.o.', arpPat: '.5.3.5.3', drum: 'k.h.s.hh' },
    valley: { bpm: 126, root: 62, scale: MINOR, lead: ['sawtooth', 0.016], arp: ['square', 0.012],
      mel: '1 . 1 5 6 5 4 3 | 4 . 4 3 2 - 1 - | 1 . 1 5 6 5 4 5 | 6 - 5 - 7 - 5 - | 1\' . 7 6 5 . 4 5 | 6 . 5 4 3 - 1 - | 4 . 3 2 3 . 4 5 | 1 - - - 5, - - -',
      chords: ['0m', '5m', '0m', 8, 3, '5m', 10, '0m'], bass: 'rrorrror', arpPat: '', drum: 'k.hsk.hs' },
    frost: { bpm: 76, root: 69, scale: LYD, lead: ['sine', 0.07], arp: ['triangle', 0.03],
      mel: '5 - - 3 - - 2 - | 1 - - - - - . . | 5 - - 6 - - 5 - | 3 - - - - - . . | 6 - - 5 - - 3 - | 2 - - 3 - - 4 - | 5 - - 3 - - 2 - | 1 - - - - - . .',
      chords: [0, '9m', 7, 0, '9m', 2, 7, 0], bass: 'r.......', arpPat: '8.5.3.5.', drum: '........' },
    grave: { bpm: 72, root: 64, scale: HARM, lead: ['triangle', 0.065], arp: ['square', 0.01],
      mel: '1 - - 2 3 - 2 - | 1 - 7, - 1 - - - | 3 - - 4 5 - 4 - | 3 - 2 - 7, - - - | 6 - - 5 4 - 3 - | 4 - 3 - 2 - 7, - | 1 - 2 - 3 - 7, - | 1 - - - . . . .',
      chords: ['0m', '0m', 8, 7, '5m', 7, '0m', '0m'], bass: 'r...r...', arpPat: '1.3.5.3.', drum: 'k..k....' },
    desert: { bpm: 96, root: 62, scale: PHRYG, lead: ['square', 0.02], arp: ['triangle', 0.025],
      mel: '5 - 6 5 4 3 2 3 | 1 - - - - . 1 2 | 3 - 4 5 6 - 5 4 | 5 - - - - . . . | 1\' - 7 6 5 - 6 5 | 4 3 2 3 4 - 3 2 | 3 4 3 2 1 - 2 3 | 1 - - - - . . .',
      chords: [0, 0, '5m', 0, '5m', 1, 0, 0], bass: 'r..r.r..', arpPat: '', drum: 'k..k.s..' },
    mountain: { bpm: 116, root: 60, scale: MAJOR, lead: ['square', 0.022], arp: ['triangle', 0.028],
      mel: '1 - 5 - 1\' - 7 6 | 5 - - 4 3 - 2 - | 3 - 4 5 6 - 5 4 | 5 - - - . . 5 5 | 6 - 5 4 5 - 4 3 | 4 - 3 2 3 - 1 - | 2 - 3 4 5 - 7 - | 1\' - - - . . . .',
      chords: [0, 7, 5, 7, '2m', 0, 7, 0], bass: 'r.o.r.f.', arpPat: '.5.3.5.3', drum: 'k.hsk.hs' },
    swamp: { bpm: 84, root: 60, scale: YU, lead: ['triangle', 0.065], arp: ['sine', 0.02],
      mel: '1 . 2 . 3 - 2 1 | 5, - - - 1 - . . | 1 . 2 . 3 - 5 3 | 4 - - - 3 - . . | 5 . 4 . 3 - 2 1 | 2 - 1 - 5, - . . | 1 . 2 . 3 . 2 . | 1 - - - . . . .',
      chords: ['0m', 10, '5m', 3, 3, 8, '5m', '0m'], bass: 'r..f..r.', arpPat: '', drum: 'k...s..h' },
    gearcity: { bpm: 132, root: 62, scale: MINOR, lead: ['square', 0.02], arp: ['triangle', 0.02],
      mel: '1 . 1 . 3 . 1 . | 4 . 3 . 2 . 1 . | 1 . 1 . 3 . 5 . | 6 . 5 . 4 . 3 . | 1\' . 7 . 6 . 5 . | 4 . 5 . 6 . 5 . | 4 . 3 . 2 . 3 . | 1 . 5, . 1 . . .',
      chords: ['0m', '5m', '0m', '5m', 8, '5m', 10, '0m'], bass: 'rorororo', arpPat: '', drum: 'k.hhs.hh' },
    skyway: { bpm: 96, root: 67, scale: MAJOR, lead: ['triangle', 0.07], arp: ['sine', 0.03],
      mel: '5 - - 6 1\' - 2\' - | 3\' - - - 2\' - 1\' - | 6 - - 1\' 2\' - 1\' 6 | 5 - - - - - . . | 3 - - 5 6 - 1\' - | 2\' - 1\' 6 5 - 6 - | 1\' - 6 5 3 - 2 3 | 1 - - - - - . .',
      chords: [0, '9m', 5, 7, '9m', '2m', 7, 0], bass: 'r...f...', arpPat: '1.5.8.5.', drum: 'k...s...' },
    dungeon: { bpm: 100, root: 64, scale: MINOR, lead: ['square', 0.018], arp: ['triangle', 0.02],
      mel: '. . 1 . 2 . 3 . | 2 - 1 - 7, - - - | . . 1 . 2 . 3 . | 5 - 4 - 3 - - - | . . 3 . 4 . 5 . | 6 - 5 - 4 - 3 - | 2 - 3 - 4 - 7, - | 1 - - - - - . .',
      chords: ['0m', 10, '0m', 8, '0m', '5m', 10, '0m'], bass: 'r.o.r.o.', arpPat: '', drum: 'k...k.s.' },
    heaven: { bpm: 88, root: 62, scale: DOR, lead: ['triangle', 0.07], arp: ['sine', 0.03],
      mel: '1 - - 5 4 - 3 - | 4 - 5 - 6 - - - | 5 - - 3 2 - 1 - | 2 - - - 7, - - - | 1 - 3 - 5 - 1\' - | 7 - 6 - 5 - 4 - | 3 - 4 - 5 - 7, - | 1 - - - - - . .',
      chords: ['0m', 5, '0m', 10, '0m', 5, 10, '0m'], bass: 'r...o...', arpPat: '1.3.5.8.', drum: 'k.......' },
    boss: { bpm: 152, root: 64, scale: HARM, lead: ['sawtooth', 0.016], arp: ['square', 0.01],
      mel: '1 1 1 2 3 . 2 1 | 7, 7, 7, 1 2 . 1 7, | 1 1 1 2 3 . 4 5 | 6 . 5 . 4 . 3 . | 5 5 5 6 7 . 6 5 | 4 4 4 5 6 . 5 4 | 3 . 4 . 5 . 7 . | 1\' . 7 . 1\' - - -',
      chords: ['0m', 7, '0m', '5m', 7, '5m', 7, '0m'], bass: 'rorororo', arpPat: '', drum: 'khshkhsh' },
    lastboss: { bpm: 140, root: 62, scale: HARM, lead: ['sawtooth', 0.017], arp: ['square', 0.012],
      mel: '1 - 5 - 6 - 5 - | 4 - 3 - 2 - 7, - | 1 - 5 - 6 - 1\' - | 7 - - - 5 - - - | 6 - 6 7 1\' - 6 - | 5 - 5 6 7 - 5 - | 4 - 3 - 2 - 7, - | 1 - - - . . . .',
      chords: ['0m', 7, '0m', 7, 8, '0m', 7, '0m'], bass: 'rrorrror', arpPat: '1.3.5.3.', drum: 'kkhskkhs' },
    victory: { bpm: 168, root: 67, scale: MAJOR, lead: ['square', 0.026], arp: ['triangle', 0.03], once: true,
      mel: '5, 1 3 5 1\' . 5 . | 1\' - 2\' - 3\' - - - | - - - - . . . .',
      chords: [0, 0, 0], bass: 'r.r.o...', arpPat: '1358....', drum: 'k.s.k.s.' }
  };

  // 把曲譜轉成音符：[開始的 step, MIDI 音高, 長度（幾個 step）]
  for (const k in SONGS) {
    const S = SONGS[k], tok = S.mel.replace(/\|/g, ' ').trim().split(/\s+/), n = S.scale.length;
    S.len = tok.length; S.notes = [];
    tok.forEach((t, i) => {
      if (t === '-') { const last = S.notes[S.notes.length - 1]; if (last && last[0] + last[2] === i) last[2]++; return; }
      if (t === '.') return;
      const m = /^([1-9])([',]*)$/.exec(t); if (!m) return;
      const d = +m[1] - 1, oct = Math.floor(d / n) + (m[2].split('\'').length - 1) - (m[2].split(',').length - 1);
      S.notes.push([i, S.root + S.scale[d % n] + 12 * oct, 1]);
    });
    if (S.once) S.len = Math.max(...S.notes.map(([s0, , l]) => s0 + l)) + 2; // 不循環的小曲：最後一個音放完就結束
    S.chordAt = step => { const c = S.chords[Math.floor(step / 8) % S.chords.length], r = parseInt(c, 10); return { r, minor: String(c).endsWith('m') }; };
  }

  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const VOL = 2.5; // 音樂整體音量（2026-12-25 試玩後 0.55→1→2.5；玩家可以在設定裡自己調小）
  let ac = null, master = null, noise = null, cur = null, want = null, jingle = null, step = 0, nextT = 0;
  let vol = 1; // 設定裡的音樂音量（0～1，0 就是關），由 game.js 依設定告訴這裡

  function setup() {
    ac = G.audio && G.audio(); if (!ac || ac.state !== 'running') return false;
    if (!master) {
      // 最後接一個壓縮器當限幅：音量調大後，幾個聲部剛好同時很響也不會破音
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.2; lim.connect(ac.destination);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; lp.connect(lim);
      master = ac.createGain(); master.gain.value = VOL * vol; master.connect(lp);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return true;
  }
  // 一個音：快速起音、稍微衰減、最後收掉
  function tone(out, f, t, dur, wave, vol) {
    const o = ac.createOscillator(), g = ac.createGain(), end = t + dur;
    o.type = wave; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.linearRampToValueAtTime(vol * 0.62, t + Math.min(0.16, dur * 0.5));
    g.gain.setValueAtTime(vol * 0.62, Math.max(t + Math.min(0.16, dur * 0.5), end - 0.03)); g.gain.linearRampToValueAtTime(0, end + 0.05);
    o.connect(g); g.connect(out); o.start(t); o.stop(end + 0.08);
  }
  function drum(out, kind, t) {
    if (kind === 'k') { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(0.11, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.18); return; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), d = kind === 's' ? 0.11 : 0.035;
    s.buffer = noise; f.type = kind === 's' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 's' ? 1800 : 7000;
    g.gain.setValueAtTime(kind === 's' ? 0.05 : 0.018, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
  }
  function playStep(P, i, t) {
    const S = P.song, sd = 60 / S.bpm / 2, out = P.gain;
    for (const [s0, m, len] of S.notes) if (s0 === i) tone(out, hz(m), t, len * sd * 0.95, S.lead[0], S.lead[1]);
    const c = S.chordAt(i), base = S.root - 24 + (c.r >= 7 ? c.r - 12 : c.r), j = i % 8;
    const b = S.bass[j]; if (b && b !== '.') tone(out, hz(base + (b === 'o' ? 12 : b === 'f' ? 7 : 0)), t, sd * 0.9, 'triangle', 0.085);
    const a = S.arpPat && S.arpPat[j]; if (a && a !== '.') tone(out, hz(base + 24 + { 1: 0, 3: c.minor ? 3 : 4, 5: 7, 8: 12 }[a]), t, sd * 0.85, S.arp[0], S.arp[1]);
    const d = S.drum[j]; if (d && d !== '.') drum(out, d, t);
  }
  function start(name) {
    const S = SONGS[name]; if (!S) return null;
    const g = ac.createGain(); g.gain.value = 1; g.connect(master);
    return { name, song: S, gain: g };
  }
  function fadeOut(P) { if (!P) return; const t = ac.currentTime; P.gain.gain.setValueAtTime(P.gain.gain.value, t); P.gain.gain.linearRampToValueAtTime(0, t + 0.5); setTimeout(() => P.gain.disconnect(), 900); }
  function tick() {
    if (!setup()) return;
    if (!jingle && want !== (cur && cur.name)) { fadeOut(cur); cur = want ? start(want) : null; step = 0; nextT = ac.currentTime + 0.12; }
    const Q = jingle || cur; if (!Q) return;
    if (nextT < ac.currentTime - 0.2) nextT = ac.currentTime + 0.05; // 分頁在背景太久：重新對齊
    const sd = 60 / Q.song.bpm / 2;
    while (nextT < ac.currentTime + 0.18) {
      if (step >= Q.song.len) { if (Q.song.once) { jingle = null; cur = null; return; } step = 0; } // 小曲放完：下一次 tick 會接回該放的曲子
      playStep(Q, step, nextT); nextT += sd; step++;
    }
  }
  setInterval(tick, 30);

  G.music = {
    want(name) { want = name || null; },                      // 每一格畫面告訴音樂現在該放哪首（一樣的就不會重放）
    jingle(name) {                                             // 放一段不循環的小曲（例如打倒魔王），放完再回到該放的曲子
      if (!setup()) return; fadeOut(cur); cur = null; jingle = start(name); step = 0; nextT = ac.currentTime + 0.05;
    },
    setVol(v) { vol = v; if (master) master.gain.setTargetAtTime(VOL * vol, ac.currentTime, 0.05); },
    vol: () => vol,
    isOn: () => vol > 0,
    playing: () => (jingle || cur || {}).name || null,           // 現在正在放的曲子（測試用）
    songs: SONGS
  };
})();
