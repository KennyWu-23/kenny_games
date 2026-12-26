'use strict';
// 配樂：看遊戲現在的情況，決定該放哪一首、哪一種狀態（樂團在 orch.js，曲譜在 scores.js、scores_world.js）。
//   地區：白天／晚上、附近有沒有妖怪。迷宮：附近有沒有妖怪。魔王：平常／發怒（血剩一半）／大招（ults.js 的異境）。打倒魔王先安靜，再放一小段勝利的曲子
(function () {
  const BGM = { hub: 'town', shop: 'town', store: 'town', inn: 'town' }; // 其他地圖的曲名就是地圖代號
  const BOSS = { cellar: 'bamboo', palace: 'catfish', lavacave: 'crow', icepalace: 'wolf', tomb: 'general', sandcity: 'queen', tower: 'drum', bogcave: 'toad', gearworks: 'mecha', cloudpalace: 'demon' };
  let vol = 1, loud = 1, want = null, mode = null, jing = null, asked = '', warmed = '', foe = 0, near = 0, ult = 0, night = false, nt = 0, map = '';

  // 附近有妖怪：靠近超過半秒（或被打到）才算，離開五秒後才算結束，免得音樂一直換來換去
  function foes(st, dt) {
    const p = st.p, r = foe > 0 ? 150 : 95, hit = st.hurtFx > 0; if (st.pause || st.dialog) return foe > 0;
    near = p && st.ents.some(e => e.enemy && !e.dead && !e.boss && Math.abs(e.x - p.x) < r && Math.hypot(e.x - p.x, e.y - p.y) < r) ? near + dt : 0;
    if (hit || near > 0.5) foe = 5; else foe = Math.max(0, foe - dt); return foe > 0;
  }
  // 現在該放什麼：[曲名（null＝安靜）, 狀態由最想要的排到最後]
  function scene(st, dt) {
    if (st.mode === 'ending') return ['ending'];
    if (st.mode !== 'play' || !st.map) return ['title'];
    if (map !== st.map) { map = st.map; foe = near = 0; } // 換地圖：重新算
    const B = st.ents.filter(e => e.boss && !e.dead && !e.fake), b = B.find(e => !e.dying); foe = B.length ? 0 : foe;
    if (B.length) { if (!b) return [null]; ult = G.ult && G.ult.on() > 0 ? 2.5 : Math.max(0, ult - dt); return ['b_' + (b.kind || 'bamboo'), b.phase >= 2 ? ult > 0 ? ['大招'] : ['發怒'] : []]; }
    if ((nt -= dt) <= 0) { nt = 0.5; const n = G.light ? G.light.nightAt(st) : 0; night = night ? n > 0.4 : n > 0.6; }
    const f = foes(st, dt); return [BGM[st.map] || st.map, f ? night ? ['晚上遇到妖怪', '遇到妖怪'] : ['遇到妖怪'] : night ? ['晚上'] : []];
  }
  // 等一下會用到的開頭先算好：在迷宮裡先準備魔王的曲子，打魔王時先準備發怒和勝利的曲子
  function prepare(map) {
    const b = want && want.startsWith('b_') && G.scores[want], k = b ? want : 'd' + map; if (k === warmed) return; warmed = k;
    G.orch.warm(b ? [[want, '發怒', b.modes.發怒.jump], ['victory']] : BOSS[map] ? [['b_' + BOSS[map]]] : []);
  }
  function sync() {
    if (vol <= 0) { if (asked) { G.orch.stop(0.3); G.orch.warm([]); asked = warmed = ''; } jing = null; return; } // 音樂關掉就整個停下來，不佔電腦的力氣
    const n = G.orch.now(), q = want && want.startsWith('b_') ? 0.8 : 1; if (q !== loud) { loud = q; G.orch.setVol(vol * loud); } // 魔王戰小聲一點，才聽得到打擊的音效
    if (jing) { if (n && n.name === jing && want !== 'ending' && want !== 'title' && !(want && want.startsWith('b_'))) return; jing = null; asked = ''; } // 小曲放完（或換到別的場面）才接回該放的曲子
    if (!want) { if (asked) { G.orch.stop(1.2); asked = ''; } return; }
    const S = G.scores[want]; if (!S) return; const m = mode.find(q => S.modes[q]) || Object.keys(S.modes)[0];
    if (!n || n.name !== want) { if (G.orch.play(want, m)) asked = want + m; } else if (asked !== want + m) { G.orch.setMode(m); asked = want + m; }
  }

  G.music = {
    follow(st, dt) { const [a, b] = scene(st, dt); want = a; mode = b || []; sync(); if (vol > 0 && G.audio && G.audio()) prepare(st.mode === 'play' ? st.map : ''); }, // 每一格畫面叫一次
    jingle(name) { if (vol > 0 && G.orch.play(name)) { jing = name; asked = name; } },                  // 放一段不循環的小曲，放完再回到該放的曲子
    setVol(v) { vol = v; G.orch.setVol(v * loud); },
    vol: () => vol,
    playing: () => { const n = G.orch.now(); return n && n.name + '／' + (n.want || n.mode); }           // 現在正在放的曲子（測試用）
  };
  // 切到別的分頁、手機跳出去：遊戲本來就會停，聲音也一起停；回來再接著放
  document.addEventListener('visibilitychange', () => { const a = G.audio && G.audio(); if (a) { if (document.hidden) a.suspend(); else a.resume(); } });
})();
