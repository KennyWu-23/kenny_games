'use strict';
(function () {
  const W = G.W, H = G.H, T = G.T, spr = G.spr, tiles = G.tiles;
  const cv = document.getElementById('game'), sx = cv.getContext('2d'), stageEl = document.getElementById('stage');
  // 世界畫面由 world.js 畫成 480x300 的像素圖再放大；介面（文字、選單、HUD）直接用螢幕解析度畫在上面，座標仍用 320x200
  const bx = sx;
  const up = G.mk(1, 1), upCtx = up.getContext('2d'); // 放大用的中間畫布：先用整數倍「最近點」放大，再平滑縮到螢幕大小，像素才會清楚又均勻
  const DIRS = [[0, 1], [0, -1], [-1, 0], [1, 0]]; // 0下 1上 2左 3右
  const HERO = [
    { name: '孫悟空', speed: 72, desc: '金箍棒橫掃，按住集氣放開迴旋斬，範圍大' },
    { name: '小龍女', speed: 84, desc: '身手輕快，集氣快、迴旋斬出招快' }
  ];
  const SAVE_KEY = 'kenny_games_adventure_slot';
  // 觸控裝置（或網址加 ?touch=1）顯示虛擬搖桿與按鈕
  const TOUCH = new URLSearchParams(location.search).get('touch') === '1' || (matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0);
  const PAD_H = 230; // 直立拿手機時，畫面下方留給按鈕的高度

  // ───────────── 畫面與文字 ─────────────
  let S = 3; const texts = [];
  function resize() {
    // 填滿視窗（維持 16:10），並依螢幕像素密度提高解析度
    // 觸控直立模式：畫面靠上，下方留空間給搖桿和按鈕；橫向則按鈕半透明蓋在畫面兩側
    const portrait = TOUCH && innerHeight - PAD_H > innerWidth * H / W * 0.8;
    const dpr = Math.min(2, window.devicePixelRatio || 1), k = Math.min(innerWidth / W, (innerHeight - (portrait ? PAD_H : 0)) / H);
    const cw = Math.floor(W * k), ch = Math.floor(H * k);
    document.body.style.alignItems = portrait ? 'flex-start' : '';
    stageEl.style.marginTop = portrait ? Math.max(0, Math.floor((innerHeight - PAD_H - ch) / 2)) + 'px' : '';
    stageEl.style.width = cw + 'px'; stageEl.style.height = ch + 'px'; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); S = cv.width / W;
    const n = Math.max(1, Math.ceil(cv.width / G.BW)); up.width = G.BW * n; up.height = G.BH * n; // 世界畫面是 R 倍解析度（G.BW×G.BH）
  }
  // 把世界畫面（480x300 像素圖）放大貼到螢幕，再蓋上一層暗角
  let vig = null;
  function present(img) {
    upCtx.imageSmoothingEnabled = false; upCtx.drawImage(img, 0, 0, up.width, up.height);
    sx.setTransform(1, 0, 0, 1, 0, 0); sx.imageSmoothingEnabled = true; sx.imageSmoothingQuality = 'high';
    sx.drawImage(up, 0, 0, cv.width, cv.height);
    if (!vig || vig.w !== cv.width) {
      const g = sx.createRadialGradient(cv.width / 2, cv.height * 0.46, cv.height * 0.35, cv.width / 2, cv.height / 2, cv.width * 0.62);
      g.addColorStop(0, 'rgba(10,8,24,0)'); g.addColorStop(1, 'rgba(10,8,24,0.5)'); vig = { w: cv.width, g };
    }
    sx.fillStyle = vig.g; sx.fillRect(0, 0, cv.width, cv.height);
    sx.setTransform(S, 0, 0, S, 0, 0); sx.imageSmoothingEnabled = false;
  }
  addEventListener('resize', resize); resize();
  const FONT = '"Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif';
  // 選單彈出、對話框滑上來：fn 裡畫的圖和字一起縮放、位移、淡入（字是最後才畫到螢幕上的，所以要另外換算座標）
  let ui = null;
  const ease = k => 1 - (1 - k) ** 3, since = (o, len) => { if (o.t0 == null || o.t0 > st.t) o.t0 = st.t; return Math.min(1, (st.t - o.t0) / len + 0.12); }; // since：這個畫面打開多久了（0～1）
  function popUI(k, cx, cy, dy, fn) {
    if (k >= 1 || ui) return fn();
    const z = dy ? 1 : 0.94 + 0.06 * ease(k); ui = { z, cx, cy, dy: dy * (1 - ease(k)), a: Math.min(1, k * 1.6) };
    bx.save(); bx.translate(cx, cy + ui.dy); bx.scale(z, z); bx.translate(-cx, -cy); bx.globalAlpha = ui.a;
    try { fn(); } finally { bx.restore(); ui = null; }
  }
  const uiX = x => ui ? ui.cx + (x - ui.cx) * ui.z : x, uiY = y => ui ? ui.cy + (y - ui.cy) * ui.z + ui.dy : y;
  // 游標滑過去：o[key] 慢慢靠近 to（跟畫面更新率無關）
  function glide(o, key, to) { const a = key + '_at', dt = Math.min(0.1, Math.max(0, st.t - (o[a] == null ? st.t : o[a]))); o[a] = st.t; if (o[key] == null) o[key] = to; o[key] += (to - o[key]) * (1 - Math.exp(-dt * 26)); return o[key]; }
  function text(s, x, y, o) { const t = Object.assign({ s: keyfy(s), x, y, size: 10, color: '#fff', align: 'left', outline: true }, o); if (ui) { t.x = uiX(x); t.y = uiY(y); t.size *= ui.z; t.a = ui.a; } texts.push(t); }
  function flushText() {
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i]; if (t.cover) continue;
      // 這段字之後才畫的框（box）會蓋住它：框的範圍裡不畫這段字（例如雜貨鋪清單蓋住左上角的「法力」）
      let clip = false;
      for (let j = i + 1; j < texts.length; j++) { const c = texts[j].cover; if (!c) continue; if (!clip) { sx.save(); clip = true; } sx.beginPath(); sx.rect(0, 0, sx.canvas.width, sx.canvas.height); sx.rect(c[0] * S, c[1] * S, c[2] * S, c[3] * S); sx.clip('evenodd'); }
      sx.globalAlpha = t.a == null ? 1 : t.a; sx.font = `bold ${t.size * S}px ${FONT}`; sx.textBaseline = 'top'; sx.textAlign = t.align;
      if (t.outline) { sx.lineJoin = 'round'; sx.lineWidth = Math.max(2, S * 0.9); sx.strokeStyle = '#1a1020'; sx.strokeText(t.s, t.x * S, t.y * S); }
      sx.fillStyle = t.color; sx.fillText(t.s, t.x * S, t.y * S);
      if (clip) sx.restore();
    }
    sx.globalAlpha = 1; texts.length = 0;
  }
  // 圖示（像素圖，放大時保持銳利）
  // 圖示和世界裡的像素圖同一套（解析度是邏輯座標的 1.5 倍），所以畫的時候縮成 1/1.5
  function pxImg(im, x, y) { bx.imageSmoothingEnabled = false; bx.drawImage(im, x, y, G.iw(im) / G.K, G.ih(im) / G.K); }
  function icon(name, x, y, k) { pxImg(k == null ? spr[name] : spr[name][k], x, y); }
  function heart(mode, x, y) { pxImg(spr.heart[mode], x, y); }
  // 魚的圖示；known === false 時畫成剪影（圖鑑裡還沒釣到的魚）
  const fishSprCache = {}, silCache = {};
  function fishImg(id) { return fishSprCache[id] || (fishSprCache[id] = G.fishSprite(id, G.fish[id])); }
  G.fishImg = fishImg;
  function fishIcon(id, x, y, s, known) {
    let im = fishImg(id);
    if (known === false) {
      if (!silCache[id]) { const c = G.mk(im.width, im.height), cx = c.getContext('2d'); cx.drawImage(im, 0, 0, im.width, im.height); cx.globalCompositeOperation = 'source-in'; cx.fillStyle = '#0c0a1e'; cx.fillRect(0, 0, c.width, c.height); c.hd = im.hd; silCache[id] = c; }
      im = silCache[id];
    }
    const sc = Math.max(1, Math.floor(s / 16)) / G.K, w = G.iw(im) * sc, h = G.ih(im) * sc; bx.imageSmoothingEnabled = false; bx.drawImage(im, x + (s - w) / 2, y + (s - h) / 2, w, h);
  }
  // 世界座標（像素，腳底）＋離地高度（像素）→ 畫面座標（320x200）
  function toScreen(px, py, h) { return { x: px - st.cam.x, y: py - st.cam.y - h }; }
  function rr(x, y, w, h, r) { bx.beginPath(); bx.moveTo(x + r, y); bx.arcTo(x + w, y, x + w, y + h, r); bx.arcTo(x + w, y + h, x, y + h, r); bx.arcTo(x, y + h, x, y, r); bx.arcTo(x, y, x + w, y, r); bx.closePath(); }
  function box(x, y, w, h) {
    const z = ui ? ui.z : 1; texts.push({ cover: [uiX(x - 1), uiY(y - 1), (w + 2) * z, (h + 2) * z] }); // 記下框的範圍：在這之前排進去的字（HUD 等）不會浮在框上面
    // 深藍漸層、金邊；底下一點落下的影子，金邊上亮下暗，上緣一道淡淡的反光
    bx.fillStyle = 'rgba(6,4,18,0.35)'; rr(x + 0.6, y + 1.8, w, h, 3); bx.fill();
    let g = bx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(42,48,98,0.95)'); g.addColorStop(1, 'rgba(19,18,46,0.95)'); rr(x, y, w, h, 3); bx.fillStyle = g; bx.fill();
    g = bx.createLinearGradient(0, y, 0, y + Math.min(h, 18)); g.addColorStop(0, 'rgba(150,170,255,0.16)'); g.addColorStop(1, 'rgba(150,170,255,0)'); bx.fillStyle = g; rr(x, y, w, Math.min(h, 18), 3); bx.fill();
    g = bx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#fbe08a'); g.addColorStop(0.4, '#e8c45a'); g.addColorStop(1, '#b0803a'); rr(x, y, w, h, 3); bx.lineWidth = 1; bx.strokeStyle = g; bx.stroke();
    rr(x + 2, y + 2, w - 4, h - 4, 2); bx.lineWidth = 0.5; bx.strokeStyle = 'rgba(232,196,90,0.35)'; bx.stroke();
  }

  function pickBar(x, y, w, h) { const g = bx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, 'rgba(255,210,58,0.3)'); g.addColorStop(1, 'rgba(255,210,58,0.05)'); bx.fillStyle = g; rr(x, y, w, h, 1.5); bx.fill(); } // 選到的那一行的底色
  function midImg(im, x, y, k) { k = (k || 1) / G.K; const w = G.iw(im) * k, h = G.ih(im) * k; bx.imageSmoothingEnabled = false; bx.drawImage(im, x - w / 2, y - h / 2, w, h); } // 圖示放大 k 倍、中心對準 (x, y)

  // ───────────── 輸入 ─────────────
  const down = {}, pressed = {};
  // ── 設定（音樂、音效音量、畫面震動、按鍵）：存在瀏覽器裡，所有存檔共用 ──
  const ACTS = [['up', '上'], ['down', '下'], ['left', '左'], ['right', '右'], ['act', '攻擊／確定'], ['magic', '使用道具'], ['dash', '風火輪衝刺'],
    ['red', '喝紅葫蘆'], ['green', '喝藍葫蘆'], ['fish', '釣魚'], ['esc', '暫停選單'], ['bgm', '音樂開關']];
  const DEF_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', act: 'KeyZ', magic: 'KeyX', dash: 'KeyC', red: 'KeyV', green: 'KeyB', fish: 'KeyF', esc: 'Escape', bgm: 'KeyM' };
  const FIXED = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'act', Escape: 'esc' }; // 固定不能改的鍵（改壞了也還有方向鍵、Enter、Esc 可以用）
  const EXTRA = { Space: 'act', KeyJ: 'act', KeyK: 'magic', KeyL: 'fish' }; // 預設的備用鍵；被指定給別的動作就讓出來
  const CFG = { bgm: 10, sfx: 10, shake: true, autosave: true, keys: Object.assign({}, DEF_KEYS) };
  try {
    const o = JSON.parse(localStorage.getItem('yunlai_cfg') || 'null');
    if (o) { for (const k of ['bgm', 'sfx', 'lastBgm']) if (typeof o[k] === 'number') CFG[k] = Math.max(0, Math.min(10, Math.round(o[k]))); for (const k of ['shake', 'autosave']) if (typeof o[k] === 'boolean') CFG[k] = o[k]; if (o.keys) for (const [a] of ACTS) if (a in o.keys) CFG.keys[a] = o.keys[a] || null; }
    else if (localStorage.getItem('yunlai_bgm') === '0') CFG.bgm = 0; // 舊版只有音樂開關
  } catch (e) { /* 不能讀設定就用預設值 */ }
  let KEY = {};
  function buildKeys() { KEY = Object.assign({}, EXTRA); for (const [a] of ACTS) if (CFG.keys[a]) KEY[CFG.keys[a]] = a; Object.assign(KEY, FIXED); }
  buildKeys();
  function saveCfg() { try { localStorage.setItem('yunlai_cfg', JSON.stringify(CFG)); } catch (e) { /* 不能存也沒關係 */ } }
  const KNAME = { Space: '空白鍵', Escape: 'Esc', Enter: 'Enter', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: '左 Shift', ShiftRight: '右 Shift', ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl',
    AltLeft: '左 Alt', AltRight: '右 Alt', Tab: 'Tab', Backspace: '退格鍵', CapsLock: 'Caps', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`' };
  const keyName = c => !c ? '（未設定）' : KNAME[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, '數字 ');
  const kn = a => keyName(CFG.keys[a]); // 某個動作現在用哪個鍵（提示文字用）
  const keyfy = s => typeof s === 'string' && s.indexOf('{') >= 0 ? s.replace(/\{(\w+)\}/g, (m, a) => a in DEF_KEYS ? kn(a) : m) : s; // 文字裡的 {act}、{magic}… 換成現在的按鍵
  function bindKey(a, code) { // 把動作 a 改到 code；如果別的動作原本用這個鍵，兩個動作的按鍵互換
    const old = CFG.keys[a], b = ACTS.map(x => x[0]).find(x => x !== a && CFG.keys[x] === code);
    CFG.keys[a] = code; if (b) CFG.keys[b] = old && !FIXED[old] ? old : null;
    for (const k in down) down[k] = false; buildKeys(); saveCfg(); return b;
  }
  let keyWait = null; // 改按鍵時，下一個按下的鍵交給它
  addEventListener('keydown', e => { if (keyWait) { e.preventDefault(); e.stopImmediatePropagation(); const f = keyWait; keyWait = null; f(e.code); } }, true); // 這個鍵只拿來設定，不算按下去
  addEventListener('keydown', e => { const k = KEY[e.code]; if (!k) return; e.preventDefault(); unlockAudio(); if (!down[k]) pressed[k] = true; down[k] = true; });
  addEventListener('keyup', e => { const k = KEY[e.code]; if (k) down[k] = false; });

  // ───────────── 手機觸控 ─────────────
  // 觸控裝置（或網址加 ?touch=1）會出現虛擬搖桿和按鈕：左下搖桿移動（8 方向），右下 Z（攻擊／確定，按住集氣）、X（道具）、C（風火輪衝刺），
  // 上面一排小按鈕是紅葫蘆、藍葫蘆、釣魚，右上角是選單（Esc）。直立拿手機時，遊戲畫面在上、按鈕在下
  function unlockAudio() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { /* 沒有音效也能玩 */ } }
  function setKey(k, on) { if (on && !down[k]) pressed[k] = true; down[k] = on; }
  if (TOUCH) {
    const css = document.createElement('style');
    css.textContent = `
      body{touch-action:none;-webkit-user-select:none;user-select:none}
      #pad{position:fixed;inset:0;pointer-events:none;z-index:5;font-family:${'"Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif'}}
      #pad .b{position:absolute;pointer-events:auto;border-radius:50%;background:rgba(255,255,255,0.14);border:2px solid rgba(255,255,255,0.35);color:rgba(255,255,255,0.9);
        display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:bold;line-height:1.05;-webkit-tap-highlight-color:transparent}
      #pad .b.on{background:rgba(255,210,58,0.45);border-color:#ffe066}
      #pad .b small{font-size:11px;font-weight:normal;opacity:.85}
      #stick{position:absolute;pointer-events:auto;width:136px;height:136px;left:22px;bottom:26px;border-radius:50%;background:rgba(255,255,255,0.1);border:2px solid rgba(255,255,255,0.3)}
      #knob{position:absolute;width:56px;height:56px;left:40px;top:40px;border-radius:50%;background:rgba(255,255,255,0.35);border:2px solid rgba(255,255,255,0.6)}`;
    document.head.appendChild(css);
    const pad = document.createElement('div'); pad.id = 'pad';
    pad.innerHTML = '<div id="stick"><div id="knob"></div></div>' +
      '<div class="b" data-k="act" style="width:78px;height:78px;right:24px;bottom:44px;font-size:22px">Z<small>攻擊</small></div>' +
      '<div class="b" data-k="magic" style="width:62px;height:62px;right:110px;bottom:22px;font-size:18px">X<small>道具</small></div>' +
      '<div class="b" data-k="dash" style="width:50px;height:50px;right:182px;bottom:92px;font-size:15px">C<small>衝刺</small></div>' +
      '<div class="b" data-k="red" style="width:44px;height:44px;right:78px;bottom:136px;font-size:15px;color:#ff9a8a">紅</div>' +
      '<div class="b" data-k="green" style="width:44px;height:44px;right:134px;bottom:150px;font-size:15px;color:#8ac8ff">藍</div>' +
      '<div class="b" data-k="fish" style="width:44px;height:44px;right:22px;bottom:140px;font-size:15px">釣</div>' +
      '<div class="b" data-k="esc" style="width:46px;height:46px;right:12px;top:12px;font-size:18px;border-radius:12px">☰</div>';
    document.body.appendChild(pad);
    for (const b of pad.querySelectorAll('.b')) {
      const k = b.dataset.k, off = e => { e.preventDefault(); b.classList.remove('on'); setKey(k, false); };
      b.addEventListener('pointerdown', e => { e.preventDefault(); unlockAudio(); grab(b, e); b.classList.add('on'); setKey(k, true); });
      b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    }
    function grab(el, e) { try { el.setPointerCapture(e.pointerId); } catch (err) { /* 手指已離開就不用抓 */ } }
    // 搖桿：手指離中心超過一點距離才算推動；推的方向分成 8 個方向
    const stick = pad.querySelector('#stick'), knob = pad.querySelector('#knob');
    const steer = e => {
      const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy), m = 44;
      if (d > m) { dx = dx / d * m; dy = dy / d * m; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const on = d > 14, ux = dx / (Math.hypot(dx, dy) || 1), uy = dy / (Math.hypot(dx, dy) || 1);
      setKey('right', on && ux > 0.38); setKey('left', on && ux < -0.38); setKey('down', on && uy > 0.38); setKey('up', on && uy < -0.38);
    };
    let sid = null; // 正在推搖桿的那根手指
    const release = e => { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ''; for (const k of ['up', 'down', 'left', 'right']) setKey(k, false); };
    stick.addEventListener('pointerdown', e => { e.preventDefault(); unlockAudio(); sid = e.pointerId; grab(stick, e); steer(e); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === sid) steer(e); });
    stick.addEventListener('pointerup', release); stick.addEventListener('pointercancel', release); stick.addEventListener('lostpointercapture', release);
    addEventListener('contextmenu', e => e.preventDefault());
  }

  // ───────────── 手把 ─────────────
  // 一般的手把（標準配置）：左類比或十字鍵移動，A 攻擊／確定、B 道具（在選單裡是返回）、X 衝刺、Y 釣魚、LB 紅葫蘆、RB 藍葫蘆、Start 暫停
  const PADMAP = [[0, 'act'], [1, 'magic'], [2, 'dash'], [3, 'fish'], [4, 'red'], [5, 'green'], [9, 'esc'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']];
  const padOn = {};
  function pollPad() {
    const ps = navigator.getGamepads ? navigator.getGamepads() : [], now = {}; let gp = null;
    for (const g of ps) if (g && g.connected) { gp = g; break; }
    if (gp) {
      for (const [i, a] of PADMAP) if (gp.buttons[i] && gp.buttons[i].pressed) now[a] = true;
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (ax < -0.45) now.left = true; if (ax > 0.45) now.right = true; if (ay < -0.45) now.up = true; if (ay > 0.45) now.down = true;
      if (now.magic && menuOpen()) { now.esc = true; delete now.magic; }
    }
    for (const a of new Set([...Object.keys(now), ...Object.keys(padOn)])) if (!!now[a] !== !!padOn[a]) { setKey(a, !!now[a]); if (now[a]) unlockAudio(); }
    for (const k in padOn) delete padOn[k]; Object.assign(padOn, now);
  }
  addEventListener('gamepadconnected', () => toast('手把已連接', 1.6));

  // ───────────── 音效 ─────────────
  let ac = null;
  G.audio = () => ac; // 背景音樂（music.js）也用同一個 AudioContext
  function sfx(f, d = 0.08, type = 'square', v = 0.04, slide = 0) {
    v *= CFG.sfx / 10; if (v <= 0) return; // 設定裡的音效音量
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, f + slide), t + d);
      g.gain.setValueAtTime(v, t); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d);
    } catch (e) { /* 沒有音效也能玩 */ }
  }

  // ───────────── 天氣：野外偶爾下一陣雨 ─────────────
  // 晴一陣、雨一陣輪流（晴 80～180 秒、雨 50～120 秒，開新遊戲後頭一兩分鐘不下雨），雨慢慢變大、慢慢停
  // 只有這幾張野外地圖會下雨（鳴雷山本來就一直下雷雨；沙漠、雪地、火山、雲海不下雨）；下雨時進迷宮、進屋子就聽不到也看不到
  const RAINY = { hub: 1, forest: 1, river: 1, grave: 1, swamp: 1, gearcity: 1 };
  let rainSnd = null;
  // 天氣：開始玩 3～5 分鐘後才可能第一次下雨；晴天 4～8 分鐘、雨 40～90 秒輪流（大約一成五的時間在下雨）
  function updateWeather(dt) {
    const w = st.wx || (st.wx = { on: false, k: 0, t: 180 + Math.random() * 120 });
    if (st.mode === 'play' && !st.pause) { w.t -= dt; if (w.t <= 0) { w.on = !w.on; w.t = w.on ? 40 + Math.random() * 50 : 240 + Math.random() * 240; } }
    w.k = Math.max(0, Math.min(1, w.k + (w.on ? dt : -dt) / 4));
    st.rain = st.mode === 'play' && RAINY[st.map] ? w.k : 0;
    // 雨聲：一直循環的白噪音，濾成沙沙的雨聲，音量跟著雨的大小和音效音量
    const v = st.rain * 0.022 * CFG.sfx / 10; // 試玩後調小（原本 0.05）
    if (!rainSnd && v > 0 && ac) try {
      const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = b; src.loop = true; hp.type = 'highpass'; hp.frequency.value = 900; lp.type = 'lowpass'; lp.frequency.value = 5200; g.gain.value = 0;
      src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(ac.destination); src.start(); rainSnd = g;
    } catch (e) { rainSnd = null; }
    if (rainSnd && Math.abs(rainSnd.gain.value - v) > 0.0005) rainSnd.gain.setTargetAtTime(v, ac.currentTime, 0.25);
  }
  const raining = () => (st.rain || 0) > 0.5;

  // ───────────── 狀態 ─────────────
  const st = { mode: 'title', menu: 0, heroSel: 0, p: null, map: null, grid: null, mw: 0, mh: 0, ents: [], cam: { x: 0, y: 0 }, dialog: null, fade: null, flags: {}, pause: null, slots: null, mini: null, t: 0, toast: null, help: false, fishing: null, book: false };
  G.st = st;

  // 建好每張地圖的底圖，並確保物件與出口落點不會被隨機散佈的樹擋住
  for (const k in G.maps) {
    const d = G.maps[k], m = d.build(); d.base = m.g; d.w = m.w; d.h = m.h;
    const clear = (x, y) => { x = Math.floor(x); const c = m.g[y][x]; if (tiles[c].solid && !tiles[c].water) m.g[y][x] = d.indoor ? m.g[y][x] : '.'; };
    for (const e of d.ents) if (e.type !== 'turret') clear(e.x, e.y);
  }
  for (const k in G.maps) for (const ex of G.maps[k].exits) { const d = G.maps[ex.to], c = d.base[ex.ty][ex.tx]; if (tiles[c].solid) d.base[ex.ty][ex.tx] = '.'; }

  function newPlayer(hero) { return { hero, x: 0, y: 0, dir: 0, hp: 8, maxHp: 8, mp: 0, money: 100, gourds: [], atk: 0, inv: 0, kt: 0, kvx: 0, kvy: 0, walk: 0, spin: 0, chg: false, charge: 0, chargeK: 0, whirl: 0, whirlA: 0, item: null, items: [], basket: {} }; }

  // ───────────── 迷宮的房間 ─────────────
  // 迷宮地圖（dungeon: true）由 20x12 格的房間拼成；鏡頭固定在主角所在的房間，走出房門時畫面滑到隔壁房間
  // 妖怪只在主角所在的房間出現，離開房間再回來會重新出現（原作規則）；「清房」（房裡妖怪全部打倒）會記下來
  const RW = G.ROOM.w, RH = G.ROOM.h, ENEMY = { ghost: 1, archer: 1, turret: 1, boss: 1, kappa: 1, crab: 1, jelly: 1, carp: 1, stormlet: 1, leech: 1, marionette: 1, tiangou: 1, mirrorboy: 1, hopper: 1, mole: 1, hopz: 1, bee: 1, twister: 1, salamander: 1, firebat: 1, wisp: 1, magma: 1, snowman: 1, icebat: 1, snowwolf: 1, icecrystal: 1, zombie: 1, lanternghost: 1, skeleton: 1, ghosthand: 1, sandworm: 1, scorpion: 1, vulture: 1, mirage: 1, tbird: 1, guard: 1, ballspark: 1, puppet: 1, xbow: 1, roller: 1, frog: 1, mud: 1, shroom: 1, tsoldier: 1, cloudbeast: 1, mistghost: 1 };
  const dun = () => !!(st.map && G.maps[st.map].dungeon);
  // 迷宮難度曲線：地圖的 tier（0 教學、1 前段、2 中段、3 後段）決定小妖怪的傷害（半顆心為單位，最多 1.5 顆心）、多加的血量、出招間隔縮短多少；野外一律照 0 算
  const MOB_DMG = [1, 2, 2, 3], MOB_HP = [0, 0, 1, 1], MOB_CD = [1, 1, 1 / 0.85, 1 / 0.75];
  const tier = () => (dun() && G.maps[st.map].tier) || 0, mobHurt = n => Math.max(n, MOB_DMG[tier()]);
  const roomAt = (px, py) => ({ rx: Math.floor(px / (RW * T)), ry: Math.floor((py - 5) / (RH * T)) });
  const roomOfDef = d => ({ rx: Math.floor(d.x / RW), ry: Math.floor(d.y / RH) });
  const rkey = r => r.rx + ',' + r.ry;
  const clrFlag = r => 'clr_' + st.map + '_' + rkey(r);
  // 多層迷宮：整座迷宮還是一張地圖，每一層擺在地圖上不同的地方（各層之間只靠樓梯 stairs、掉洞 0 相通）
  // 地圖的 floors：[{ name: '上層', tag: '上', x, y, w, h }]（房間座標的方框），由上往下排：第 0 個是最高的那層，掉洞會掉到下一個
  const floorOf = r => { const fl = G.maps[st.map].floors; return fl && r ? fl.findIndex(f => r.rx >= f.x && r.rx < f.x + f.w && r.ry >= f.y && r.ry < f.y + f.h) : -1; };
  const roomCam = r => ({ x: r.rx * RW * T, y: r.ry * RH * T - (H - RH * T) }); // 房間往下貼齊畫面底部：最上面那排牆頂躲在 HUD 底下，上牆的門才看得到
  const roomHasEnemies = r => G.maps[st.map].ents.some(d => ENEMY[d.type] && rkey(roomOfDef(d)) === rkey(r));
  const roomHasUnlit = r => { for (let y = r.ry * RH; y < (r.ry + 1) * RH; y++) for (let x = r.rx * RW; x < (r.rx + 1) * RW; x++) if (tileAt(x, y) === 'U') return true; return false; };
  const SPIRIT = { ghost: 1, wisp: 1, lanternghost: 1, mirage: 1, mistghost: 1 }; // 鬼魂類：照妖鏡、長明燈的光照得傷（蜃影是熱氣化成的精怪，也算）

  function spawn(d) {
    const e = Object.assign({}, d, { x: d.x * T + 8, y: d.y * T + 14, flash: 0, kt: 0, kvx: 0, kvy: 0, t: Math.random() * 3 });
    if (d.type === 'ghost') Object.assign(e, { hp: 2, enemy: true, ghost: true, wx: 0, wy: 0, wt: 0 });
    if (d.type === 'mistghost') Object.assign(e, { hp: 2, enemy: true, ghost: true, state: 'hide', st: Math.random() * 1.5, mist: true, vis: 0.1, wx: 0, wy: 0, wt: 0 }); // 霧鬼：藏在霧裡慢慢飄近，現形撲一下
    if (d.type === 'archer') Object.assign(e, { hp: 2, enemy: true, face: -1, cd: 1 });
    if (d.type === 'turret') Object.assign(e, { hp: 3, enemy: true, fixed: true, shots: 0, st: 0 });
    if (d.type === 'kappa') Object.assign(e, { hp: 3, enemy: true, wx: 0, wy: 0, wt: 0, cd: 1, wind: 0, dash: 0 });
    if (d.type === 'crab') Object.assign(e, { hp: 3, enemy: true, face: 1, pause: 0 });
    if (d.type === 'mirrorboy') Object.assign(e, { hp: 3, enemy: true, state: 'walk', st: 0, dir: 0, tc: 0.6, cd: 1.5 + Math.random(), wx: 0, wy: 0, wt: 0, rf: 0 }); // 捧鏡仙童：銅鏡把正面打來的攻擊原路反彈回去，一直轉身面向主角
    if (d.type === 'tiangou') Object.assign(e, { hp: 3, enemy: true, ghost: true, state: 'idle', st: 0, cd: 0, a: 0, spin: Math.random() < 0.5 ? -1 : 1, face: -1, shade: false, orb: null }); // 天狗：把房間的光吞掉，躲在暗處偷咬人；長明燈照到就把光吐出來
    if (d.type === 'marionette') Object.assign(e, { hp: 3, enemy: true, fixed: true, state: 'idle', st: 0, cd: 0, still: 0, mv: 0, lpx: null, lpy: null }); // 提線木偶：像照鏡子一樣跟主角反著走，被打時絲線一拉就躲開
    if (d.type === 'leech') Object.assign(e, { hp: 2, enemy: true, poison: true, under: true, fixed: true, state: 'lurk', st: 0, cd: 1 + Math.random(), hx: e.x, hy: e.y, air: 0, lt: 0, face: -1 }); // 水蛭精：躲在毒沼裡，彈出來黏在主角身上吸法力
    if (d.type === 'stormlet') Object.assign(e, { hp: 2, enemy: true, ghost: true, state: 'drift', st: 0, charge: 0, wx: 0, wy: 0, wt: 0 }); // 雷雲崽：飄到主角頭頂跟著走，越來越黑，最後劈一道雷
    if (d.type === 'carp') Object.assign(e, { hp: 3, enemy: true, under: true, fixed: true, state: 'swim', st: 0, cd: 1 + Math.random(), wx: 0, wy: 0, wt: 0, air: 0, face: -1, hx: e.x, hy: e.y, tx: e.x, ty: e.y }); // 鯉魚精：潛在水裡游，躍出水面砸向主角
    if (d.type === 'hopper') Object.assign(e, { hp: 2, enemy: true, fixed: true, cd: 0.6 + Math.random(), jump: 0, pat: 0 });
    if (d.type === 'mole') Object.assign(e, { hp: 2, enemy: true, under: true, state: 'hide', st: 0, hx: e.x, hy: e.y, cvx: 0, cvy: 0 });
    if (d.type === 'hopz') Object.assign(e, { hp: 4, enemy: true, hop: 0.5 + Math.random() * 0.5, air: 0, hvx: 0, hvy: 0 });
    if (d.type === 'bee') Object.assign(e, { hp: 1, enemy: true, ghost: true, hx: e.x, hy: e.y, ang: Math.random() * 6.283, cd: 1.5, dive: 0 });
    if (d.type === 'twister') Object.assign(e, { hp: 3, enemy: true, wx: 0, wy: 0, wt: 0 });
    if (d.type === 'jelly') { const a = Math.random() * 6.283; Object.assign(e, { hp: 2, enemy: true, ghost: true, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30 }); }
    // 第 3 區的妖怪：沿用前面的行為（ai），換外型和數值
    if (d.type === 'salamander') Object.assign(e, { hp: 3, enemy: true, ai: 'kappa', hot: true, wx: 0, wy: 0, wt: 0, cd: 1, wind: 0, dash: 0 });  // 火蜥：對齊時衝過來
    if (d.type === 'firebat') Object.assign(e, { hp: 1, enemy: true, ai: 'bee', hot: true, ghost: true, hx: e.x, hy: e.y, ang: Math.random() * 6.283, cd: 1.5, dive: 0 }); // 火蝠：繞圈飛、俯衝
    if (d.type === 'wisp') Object.assign(e, { hp: 2, enemy: true, ai: 'ghost', hot: true, ghost: true, wx: 0, wy: 0, wt: 0 });                // 炎靈：飄過來追人
    if (d.type === 'magma') Object.assign(e, { hp: 3, enemy: true, ai: 'hopper', hot: true, fixed: true, cd: 0.6 + Math.random(), jump: 0, pat: 0, shotKind: 'fire', rate: 2 }); // 熔岩怪：跳起來噴火球
    // 第 4 區的妖怪（cold：怕火，被火葫蘆燒到傷害加倍；上面的 hot：怕冰，被寒冰珠打到特別痛）
    if (d.type === 'snowman') Object.assign(e, { hp: 3, enemy: true, ai: 'archer', cold: true, face: -1, cd: 1, shotKind: 'snowball' });       // 雪球兵：對齊時丟雪球
    if (d.type === 'icebat') Object.assign(e, { hp: 1, enemy: true, ai: 'bee', cold: true, ghost: true, hx: e.x, hy: e.y, ang: Math.random() * 6.283, cd: 1.5, dive: 0 }); // 冰蝠
    if (d.type === 'snowwolf') Object.assign(e, { hp: 3, enemy: true, ai: 'kappa', cold: true, wx: 0, wy: 0, wt: 0, cd: 1, wind: 0, dash: 0 }); // 雪狼崽：對齊時衝過來
    if (d.type === 'icecrystal') Object.assign(e, { hp: 3, enemy: true, ai: 'hopper', cold: true, fixed: true, cd: 0.6 + Math.random(), jump: 0, pat: 0, shotKind: 'iceShard', rate: 1.8 }); // 冰晶怪：跳起來噴冰碴
    // 第 5 區的妖怪（undead：被火葫蘆燒到傷害加倍；鬼魂類怕照妖鏡和長明燈的光）
    if (d.type === 'zombie') Object.assign(e, { hp: 3, enemy: true, undead: true, state: 'walk', st: 0, cd: 1, wind: 0, dash: 0 });                 // 殭屍：倒下後會再爬起來
    if (d.type === 'lanternghost') Object.assign(e, { hp: 2, enemy: true, ai: 'ghost', ghost: true, wx: 0, wy: 0, wt: 0, cd: 1.5 + Math.random() }); // 燈籠鬼：飄過來、吐鬼火
    if (d.type === 'skeleton') Object.assign(e, { hp: 2, enemy: true, ai: 'archer', undead: true, face: -1, cd: 1 });                              // 骷髏弓兵：對齊時射箭
    if (d.type === 'ghosthand') Object.assign(e, { hp: 2, enemy: true, ai: 'mole', undead: true, under: true, state: 'hide', st: 0, hx: e.x, hy: e.y, cvx: 0, cvy: 0 }); // 鬼手：從土裡伸出來抓人
    // 第 6 區的妖怪（芭蕉扇的風：把沙蟲從沙裡吹出來、把沙蠍吹翻；蜃影會變出假分身，照妖鏡照得破）
    if (d.type === 'sandworm') Object.assign(e, { hp: 3, enemy: true, under: true, state: 'roam', st: 0, cd: 0.5, wx: 0, wy: 0, wt: 0 });        // 沙蟲：鑽在沙裡追過來，到腳邊才冒出來咬
    if (d.type === 'scorpion') Object.assign(e, { hp: 3, enemy: true, state: 'walk', st: 0, face: -1, turn: 0, cd: 1, wx: 0, wy: 0, wt: 0 });     // 沙蠍：大螯擋住正面，對齊時舉尾往前刺
    if (d.type === 'vulture') Object.assign(e, { hp: 2, enemy: true, ai: 'bee', ghost: true, hx: e.x, hy: e.y, ang: Math.random() * 6.283, cd: 1.5, dive: 0 }); // 禿鷲：盤旋、俯衝
    if (d.type === 'mirage') Object.assign(e, { hp: 3, enemy: true, ghost: true, state: 'idle', ang: 0, cd: 1.5, wx: 0, wy: 0, wt: 0 });          // 蜃影：靠近時分成三個，繞著主角轉、吐沙彈
    // 第 7 區的妖怪（雷：打下來的雷會打傷附近的妖怪；石像兵只有被雷劈中或被炸過才打得動）
    if (d.type === 'tbird') Object.assign(e, { hp: 2, enemy: true, ai: 'bee', ghost: true, hx: e.x, hy: e.y, ang: Math.random() * 6.283, cd: 1.5, dive: 0 });            // 雷雀：盤旋、帶電俯衝
    if (d.type === 'guard') Object.assign(e, { hp: 3, enemy: true, state: 'statue', st: 0, cd: 1, cracked: false });                                                  // 石像兵：平常是石像，有人靠近才醒過來
    if (d.type === 'ballspark') { const a = Math.random() * 6.283; Object.assign(e, { hp: 2, enemy: true, ghost: true, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, cd: 1.5 + Math.random(), pause: 0, pat: 0 }); } // 雷球：彈來彈去、放出電花
    // 第 8 區的妖怪（poison：毒系，被淨瓶的淨水淋到特別痛；泥怪被打散會分成兩團小泥怪，用淨瓶淨化掉就不會）
    if (d.type === 'frog') Object.assign(e, { hp: 2, enemy: true, poison: true, state: 'sit', st: 0, cd: 1 + Math.random(), hop: 0.6 + Math.random() * 0.6, air: 0 }); // 毒蛙：一跳一跳地靠近，鼓起喉嚨吐毒液
    if (d.type === 'mud') Object.assign(e, { hp: 3, enemy: true, poison: true, under: true, state: 'hide', st: 0 });                                                  // 泥怪：平常是一灘爛泥，有人靠近才站起來
    if (d.type === 'shroom') Object.assign(e, { hp: 2, enemy: true, poison: true, fixed: true, cd: 1.2 + Math.random(), swell: 0 });                                    // 毒菇：鼓起菌傘、噴出一圈毒孢子
    // 第 9 區的妖怪（mech：機關做的，被乾坤圈打中會卡住一下，動彈不得）
    if (d.type === 'puppet') Object.assign(e, { hp: 3, enemy: true, mech: true, state: 'walk', st: 0, face: Math.floor(Math.random() * 4), turn: 1 + Math.random() * 2 });  // 木人：直直地走，對齊主角就上緊發條衝過來
    if (d.type === 'xbow') Object.assign(e, { hp: 3, enemy: true, mech: true, fixed: true, face: Math.floor(Math.random() * 4), cd: 1.2 + Math.random(), aim: 0 }); // 機關弩：一直轉向，對準主角時射出弩箭
    if (d.type === 'roller') Object.assign(e, { hp: 2, enemy: true, mech: true, axis: d.axis || 'h', v: 1, spin: 0 });                                      // 滾輪：沿著一條線來回滾
    if (d.type === 'trap') Object.assign(e, { trap: true, per: d.per || 2.4, off: d.off || 0, man: !!d.man, fire: 0 });                                  // 地刺機關（不是妖怪）：定時冒出尖刺；man 的只有魔王啟動時才會冒
    // 第 10 區的妖怪（天兵的金盾擋得住正面；雲獸化成雲霧時打不到，芭蕉扇一搧就散）
    if (d.type === 'tsoldier') Object.assign(e, { hp: 3, enemy: true, state: 'walk', st: 0, face: -1, turn: 0, cd: 1, wx: 0, wy: 0, wt: 0 });      // 天兵：舉著金盾慢慢逼近，對齊時收槍往前一刺
    if (d.type === 'cloudbeast') Object.assign(e, { hp: 2, enemy: true, ghost: true, state: 'float', st: Math.random(), wx: 0, wy: 0, wt: 0 });   // 雲獸：飄過來，化成雲霧鑽到主角身邊再咬一口
    if (d.type === 'sentry' || d.type === 'cloudpad' || d.type === 'altar' || d.type === 'board' || d.type === 'spring') e.solid = true; // 守門石獸（不是妖怪，打不壞）、登雲台
    if (d.type === 'boss') { const B = BOSS[d.kind || 'bamboo']; const H = d.hp || (dun() && G.maps[st.map].bossHp) || B.hp; Object.assign(e, { guard: d.guard, kind: d.kind || 'bamboo', hp: H, max: H, enemy: true, boss: true, fixed: true, state: 'rise', st: 0, riseT: 2.2, vis: 0, under: true, phase: 1, shake: 0 }, B.init ? B.init(d) : {}); if (d.guard ? st.flags[d.guard] : st.flags['boss_' + st.map]) e.dead = true; } // guard：封印守衛（天外雲宮四座外島上，前面魔王的幻影）
    if (e.enemy && !e.boss && MOB_HP[tier()]) e.hp += MOB_HP[tier()]; // 中後段迷宮的妖怪多一點血
    if (d.type === 'block') { e.solid = true; e.ox = e.x; e.oy = e.y; e.bid = 'bp_' + st.map + '_' + d.x + '_' + d.y; const sv = st.flags[e.bid]; if (sv) { e.x = sv[0] * T + 8; e.y = sv[1] * T + 14; } } // 石墩：解開過的機關，石墩留在解開時的位置
    if (d.type === 'bargate') { e.solid = true; e.gid = 'og_' + st.map + '_' + d.x + '_' + d.y; if (st.flags[e.gid]) e.dead = true; } // 木閂門：from 是拉得開門閂的那一邊（n 北、s 南、w 西、e 東）
    if (d.type === 'plate') Object.assign(e, { tx: d.x, ty: d.y, heavy: !!d.heavy, down: false });  // 踩板：heavy 是要一直壓著的重踩板
    if (d.type === 'npc' || d.type === 'sign' || d.type === 'chest' || d.type === 'pot') e.solid = true;
    if (d.type === 'pot') e.pot = true;
    if (d.type === 'chest') { e.open = !!st.flags[d.id]; if (d.clear && !e.open && !st.flags[clrFlag(roomOfDef(d))]) e.hidden = true; } // 清房寶箱：清房前看不到
    if (d.type === 'chest' && d.lamp && !e.open && roomHasUnlit(roomOfDef(d))) e.hidden = true; // 燭台寶箱：房間裡的燭台全部點亮才出現
    if (d.type === 'chest' && d.charge && !e.open && roomHasUncharged(roomOfDef(d))) e.hidden = true; // 充電寶箱：房間裡的雷樁全部充飽電才出現
    if (d.type === 'chest' && d.pure && !e.open && roomHasPoison(roomOfDef(d))) e.hidden = true;
    if (d.type === 'chest' && d.mech != null && !e.open && !st.flags['mk_' + st.map + d.mech]) e.hidden = true; // 機關寶箱：那一組機關（mechs）達成才出現
    if (d.type === 'chest' && d.plates != null && !e.open && !st.flags['pl_' + st.map + d.plates]) e.hidden = true; // 踩板寶箱：那一組踩板全部壓住才出現 // 淨化寶箱：房間裡的毒沼全部淨化乾淨才出現
    if (d.type === 'pick') { e.life = 9999; if (st.flags['pk_' + st.map + d.x + '_' + d.y]) e.dead = true; e.pid = 'pk_' + st.map + d.x + '_' + d.y; }
    if (e.enemy && G.maps[st.map].dungeon) { // 迷宮裡的妖怪記住自己是哪個房間的；鬼魂不能穿牆飄到別的房間
      const r = roomOfDef(d); e.room = rkey(r);
      e.bounds = [(r.rx * RW + 1) * T + 6, (r.ry * RH + 2) * T + 10, (r.rx * RW + RW - 1) * T - 6, (r.ry * RH + RH - 1) * T - 2];
    }
    return e;
  }

  function loadMap(name, tx, ty, dir) {
    const d = G.maps[name]; if (d.ver && (st.flags['ver_' + name] || 1) < d.ver) migrateDun(name, d);
    st.map = name; st.regrow = []; st.cool = {}; st.grid = d.base.map(r => r.slice()); st.mw = d.w; st.mh = d.h; st.mini = null; st.fishing = null; st.slide = null; st.room = null; st.banner = null; st.flare = 0; st.eclipse = 0;
    if (name === 'hub' && st.flags.gateOpen) for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'X') st.grid[y][x] = '_';
    (d.hidden || []).forEach((h, i) => { if (st.flags['hid_' + name + i]) st.grid[h.y][h.x] = h.to; });
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if ('nN'.includes(st.grid[y][x]) && st.flags['dr_' + name + '_' + x + '_' + y]) st.grid[y][x] = 'k'; // 已經打開的門
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'v' && st.flags['cr_' + name + '_' + x + '_' + y]) st.grid[y][x] = d.indoor ? 'k' : '_'; // 已經炸開的裂石
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if ('zI('.includes(st.grid[y][x]) && st.flags['bz_' + name + '_' + x + '_' + y]) st.grid[y][x] = d.indoor ? 'k' : '_'; // 已經燒掉的木柵、融掉的冰塊
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'Q' && st.flags['qz_' + name + '_' + x + '_' + y]) st.grid[y][x] = d.indoor ? 'k' : '_'; // 已經被照妖鏡照破的障眼法
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'M' && st.flags['mz_' + name + '_' + x + '_' + y]) st.grid[y][x] = d.indoor ? 'k' : '_'; // 已經被長明燈驅散的陰氣
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'U' && st.flags['lt_' + name + '_' + x + '_' + y]) st.grid[y][x] = 'V'; // 點亮過的燭台
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === '8' && st.flags['sw_' + name + '_' + x + '_' + y]) st.grid[y][x] = '9'; // 打亮過的冰晶
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'q' && st.flags['clr_' + name + '_' + Math.floor(x / RW) + ',' + Math.floor(y / RH)]) st.grid[y][x] = 'h'; // 清房才開的柵門（一開始就關著的）
    (d.lamps || []).forEach((g, i) => { if (st.flags['lg_' + name + i]) for (const [x, y, c] of g.set) st.grid[y][x] = c; }); // 燭台組全部點亮後打開的東西（例如墓門）
    for (const s of d.switches || []) if (st.flags['sw_' + name + '_' + s.x + '_' + s.y]) { st.grid[s.y][s.x] = 'J'; if (swReady(name, s)) for (const [x, y, c] of s.set) st.grid[y][x] = c; } // 打過的機關開關（要好幾個開關一起打開的，全部打過才算）
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === '%' && st.flags['gb_' + name + '_' + x + '_' + y]) st.grid[y][x] = d.indoor ? 'k' : '_'; // 已經被乾坤圈卡住的刀輪閘
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'A' && st.flags['sd_' + name + '_' + x + '_' + y]) st.grid[y][x] = d.indoor ? 'd' : '_'; // 已經被芭蕉扇吹開的沙堆
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'O' && st.flags['oz_' + name + '_' + x + '_' + y]) st.grid[y][x] = 'y'; // 已經被照妖鏡照破的海市蜃樓
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'e' && st.flags['ch_' + name + '_' + x + '_' + y]) st.grid[y][x] = 'g'; // 充過電的雷樁
    (d.posts || []).forEach((g, i) => { if (st.flags['pg_' + name + i]) for (const [x, y, c] of g.set) st.grid[y][x] = c; }); // 雷樁組全部充電後打開的雷門
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === '*' && st.flags['sw_' + name + '_' + x + '_' + y]) st.grid[y][x] = '-'; // 淨化過的毒泉源頭
    (d.gears || []).forEach((g, i) => { if (st.flags['gr_' + name + i]) setGear(g, true); }); // 轉過的齒輪環
    (d.lifts || []).forEach((l, i) => { if (st.flags['lf_' + name + i]) { st.grid[l[1]][l[0]] = ']'; st.grid[l[3]][l[2]] = ']'; } }); // 充過電的升降台
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'p' && st.flags['pz_' + name + '_' + x + '_' + y]) st.grid[y][x] = 't'; // 已經被淨瓶淨化的毒沼
    (d.plates || []).forEach((g, i) => { if (st.flags['pl_' + name + i]) for (const [x, y, c] of g.set || []) st.grid[y][x] = c; }); st.plOpen = {}; // 解開過的踩板機關
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'a' && st.flags['az_' + name + '_' + x + '_' + y]) st.grid[y][x] = d.indoor ? 'k' : '_'; // 已經化掉的毒瘴
    for (const s of d.switches || []) if (s.toggle) st.grid[s.y][s.x] = st.flags['rev_' + name] ? 'J' : 'j'; // 來回切換的開關：照存檔的狀態
    updateMechs(true); if (st.flags['rev_' + name]) swapBelts(); // 機關組合、整座迷宮的方向切換（輸送帶反過來）
    buildQuick(); st.sentryT = 0; st.stairLock = null; st.stormT = 1.5; st.flash = 0; st.galeT = 0; st.galeHint2 = false; st.fogClear = 0;
    st.ents = d.ents.filter(e => !(d.dungeon && ENEMY[e.type])).map(spawn).filter(e => !e.dead);
    const bd = d.ents.find(e => e.type === 'boss'); if (bd && name !== 'cloudpalace' && st.flags['boss_' + name] && !st.flags['pk_peach_' + name]) { const at = st.flags['peachAt_' + name] || [bd.x * T + 8, bd.y * T + 14]; st.ents.push(peachPick(at[0], at[1])); }
    const p = st.p; p.x = tx * T + 8; p.y = ty * T + 14; if (dir != null) p.dir = dir; p.atk = 0; p.kt = 0; stopCharge(p); p.whirl = 0; p.pole = null; p.leap = null; p.air = 0; p.ivx = 0; p.ivy = 0; p.cloak = 0; p.safe = [p.x, p.y]; p.blow = 0; p.sinkT = 0; p.dash = null; p.psnT = 0; p.psnTick = 0; p.hole = null; p.dropY = 0;
    if (d.dungeon) { st.room = roomAt(p.x, p.y); enterRoom(); } else keepAway();
    st.flags['vis_' + name] = true; camTarget(true); st.toast = { s: d.name, t: 2.2 };
  }
  // 剛從出入口進來（換地圖、換房間）時，離主角 4 格內的小怪搬到同一種地形、離主角至少 5 格、離原位最近的地方，免得一進來就被打
  function keepAway() {
    const p = st.p, dg = dun(), rp = dg && st.room;
    for (const e of st.ents) {
      if (!e.enemy || e.boss || e.minion || e.fake || Math.hypot(e.x - p.x, e.y - p.y) >= 4 * T) continue;
      const tx0 = Math.floor(e.x / T), ty0 = Math.floor(e.y / T), c0 = tileAt(tx0, ty0), chk = !e.ghost && canStand(e, e.x, e.y); // 水裡、土裡的妖怪本來就站在走不上去的格子，只比地形
      let best = null, bd = 1e9;
      for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
        const tx = tx0 + dx, ty = ty0 + dy, x = tx * T + 8, y = ty * T + 14;
        if (tileAt(tx, ty) !== c0 || Math.hypot(x - p.x, y - p.y) < 5 * T) continue;
        if (rp && (Math.floor(tx / RW) !== rp.rx || Math.floor(ty / RH) !== rp.ry)) continue;
        if (chk && !canStand(e, x, y)) continue;
        if (e.bounds && !(x > e.bounds[0] && y > e.bounds[1] && x < e.bounds[2] && y < e.bounds[3])) continue;
        if (st.ents.some(o => o !== e && o.enemy && Math.abs(o.x - x) < 14 && Math.abs(o.y - y) < 14)) continue;
        const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [x, y]; }
      }
      if (!best) continue;
      const ddx = best[0] - e.x, ddy = best[1] - e.y; e.x = best[0]; e.y = best[1];
      for (const [kx, ky] of [['hx', 'hy'], ['tx', 'ty']]) if (typeof e[kx] === 'number') { e[kx] += ddx; e[ky] += ddy; } // 巡邏、盤旋的中心點跟著搬
    }
  }
  // 進入房間：清掉別的房間的妖怪和掉落物，放出這個房間的妖怪；還沒清房的話，柵門關上
  function enterRoom() {
    const r = st.room, k = rkey(r); st.flags['rm_' + st.map + '_' + k] = true; regrowShoots(0, true); // 割掉的竹筍：換房間就全部長回來 // 地圖畫面：去過的房間會亮起來
    st.ents = st.ents.filter(e => !e.enemy && e.type !== 'shot' && !(e.type === 'pick' && e.life < 9000)); st.waveQ = [];
    for (const d of G.maps[st.map].ents) if (ENEMY[d.type] && rkey(roomOfDef(d)) === k) { if (d.wave > 1 && !st.flags[clrFlag(r)]) { st.waveQ.push(d); continue; } const e = spawn(d); if (e.dead) continue; st.ents.push(e); if (e.boss) { bossIntro(e); bossCheckpoint(); } }
    if (roomHasEnemies(r) && !st.flags[clrFlag(r)] && setShutters(r, true)) sfx(110, 0.2, 'square', 0.05, -30);
    for (const b of st.ents) if (b.type === 'block' && !st.flags[b.bid] && rkey(roomAt(b.ox, b.oy)) === k) { b.x = b.ox; b.y = b.oy; b.mv = null; } // 推錯了：走出房間再回來，石墩回到原位
    keepAway();
  }
  // 房間裡的柵門：close = true 關上（h→q），false 打開（q→h）；回傳有沒有柵門
  function setShutters(r, close) {
    let any = false;
    for (let y = r.ry * RH; y < (r.ry + 1) * RH; y++) for (let x = r.rx * RW; x < (r.rx + 1) * RW; x++) {
      const c = tileAt(x, y);
      if (close && c === 'h') { st.grid[y][x] = 'q'; any = true; }
      if (!close && c === 'q') { st.grid[y][x] = 'h'; fx_(x * T + 8, y * T + 8, 'puff'); any = true; }
    }
    return any;
  }
  // 清房：房裡的妖怪全部打倒 → 柵門打開、清房寶箱出現（記在 flags，之後再進來妖怪會重生，但門和寶箱不會再關回去）
  function checkClear() {
    const r = st.room; if (!r || st.flags[clrFlag(r)] || !roomHasEnemies(r) || st.ents.some(e => e.enemy && !e.dead)) return;
    if (st.waveQ && st.waveQ.length) { // 還有下一波：一起冒出來
      const w = Math.min(...st.waveQ.map(d => d.wave)); for (const d of st.waveQ.filter(d => d.wave === w)) { const e = spawn(d); e.kt = 0; st.ents.push(e); fx_(e.x, e.y - 8, 'puff'); fx_(e.x, e.y - 14, 'spark'); }
      st.waveQ = st.waveQ.filter(d => d.wave !== w); st.quake = 0.3; sfx(110, 0.4, 'sawtooth', 0.04, 60); toast(st.waveQ.length ? '又一波妖兵衝下來了！' : '最後一波了！', 2); return;
    }
    st.flags[clrFlag(r)] = true;
    const opened = setShutters(r, false); let chest = false;
    for (const e of st.ents) if (e.type === 'chest' && e.hidden && e.clear && rkey(roomAt(e.x, e.y)) === rkey(r)) { e.hidden = false; chest = true; fx_(e.x, e.y - 8, 'puff'); fx_(e.x, e.y - 8, 'spark'); }
    if (chest) { [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, i === 3 ? 0.3 : 0.1, 'triangle', 0.045), i * 110)); toast('寶箱出現了！'); }
    else if (opened) { sfx(523, 0.1, 'triangle', 0.04); setTimeout(() => sfx(784, 0.18, 'triangle', 0.04), 100); }
  }
  // 換房間：畫面花 0.45 秒滑到隔壁房間，主角同時走過門口，停在新房間的地板上
  function startSlide(r) {
    const p = st.p, o = st.room; let x1 = p.x, y1 = p.y;
    if (r.rx > o.rx) x1 = (r.rx * RW + 1) * T + 8; else if (r.rx < o.rx) x1 = (r.rx * RW + RW - 2) * T + 8;
    else if (r.ry > o.ry) y1 = (r.ry * RH + 2) * T + 14; else y1 = (r.ry * RH + RH - 2) * T + 14;
    st.slide = { t: 0, c0: { x: st.cam.x, y: st.cam.y }, c1: roomCam(r), p0: { x: p.x, y: p.y }, p1: { x: x1, y: y1 } };
    st.room = r; p.atk = 0; p.kt = 0; p.whirl = 0; p.spin = 0; p.pole = null; p.leap = null; p.dash = null; p.air = 0; p.ivx = 0; p.ivy = 0; stopCharge(p);
    st.ents = st.ents.filter(e => e.type !== 'shot' && e.type !== 'fx' && e.type !== 'thunder' && e.type !== 'flag' && e.type !== 'puddle' && e.type !== 'wave');
  }
  function updateSlide(dt) {
    const s = st.slide, p = st.p; s.t = Math.min(1, s.t + dt / 0.45);
    const k = s.t < 0.5 ? 2 * s.t * s.t : 1 - 2 * (1 - s.t) * (1 - s.t);
    st.cam.x = s.c0.x + (s.c1.x - s.c0.x) * k; st.cam.y = s.c0.y + (s.c1.y - s.c0.y) * k;
    p.x = s.p0.x + (s.p1.x - s.p0.x) * s.t; p.y = s.p0.y + (s.p1.y - s.p0.y) * s.t; p.walk += dt * 8;
    if (s.t >= 1) { st.slide = null; enterRoom(); }
  }
  function camTarget(snap) {
    if (dun() && st.room) { if (!st.slide) { const c = roomCam(st.room); st.cam.x = c.x; st.cam.y = c.y; } return; }
    const p = st.p, mw = st.mw * T, mh = st.mh * T;
    const tx = mw <= W ? (mw - W) / 2 : Math.max(0, Math.min(mw - W, p.x - W / 2));
    const ty = mh <= H ? (mh - H) / 2 : Math.max(0, Math.min(mh - H, p.y - 8 - H / 2));
    st.cam.x = tx; st.cam.y = ty; // 鏡頭直接鎖在主角身上（跟原作一樣）：以前每格只追 18%，主角和背景各自取整數像素對不齊，走路時畫面會抖
  }
  function startFade(cb) { st.fade = { t: 0, phase: 0, cb }; }

  // ───────────── 碰撞 ─────────────
  function tileAt(tx, ty) { if (tx < 0 || ty < 0 || tx >= st.mw || ty >= st.mh) return null; return st.grid[ty][tx]; }
  function solidPx(x, y) { const c = tileAt(Math.floor(x / T), Math.floor(y / T)); return !c || tiles[c].solid || (tiles[c].deep && !st.flags.poisonpearl); } // 毒水溝：沒有避毒珠走不進去
  function lavaOrSolid(x, y) { const c = tileAt(Math.floor(x / T), Math.floor(y / T)); return !c || tiles[c].solid || !!tiles[c].lava || !!tiles[c].tide || !!tiles[c].cool || !!tiles[c].quick || !!tiles[c].poison || !!tiles[c].deep || !!tiles[c].fall || !!tiles[c].phase; } // 妖怪不會走進熔岩、流沙、毒沼、毒水溝和雲海的缺口
  // 浮雲（:）：每 4 秒一輪，前 2.6 秒凝成雲（最後 0.6 秒會閃）、之後散開；離得越遠的浮雲晚一點凝起來（一波一波的）
  const phaseOn = (tx, ty) => G.phaseT(st.t, tx, ty) < 2.6;
  // 熔岩潮（5）：每間房間自己的節奏 [一輪幾秒, 漲潮幾秒, 'x'／'y'（往哪個方向一波波推過去）, 預兆幾秒]；先預兆（冒泡發紅）、再漲潮、再退潮
  // 回傳 [狀態, 這個狀態走了幾成]：0 退潮、1 預兆、2 漲潮
  function tideAt(tx, ty) {
    const d = G.maps[st.map], k = Math.floor(tx / RW) + ',' + Math.floor(ty / RH), [P, H, ax, W] = (d.tide && d.tide[k]) || [5, 2, 'x', 0.9];
    const off = ax === 'y' ? (ty % RH) * 0.07 : (tx % RW) * 0.06, ph = ((st.t - off) % P + P) % P;
    return ph < W ? [1, ph / W] : ph < W + H ? [2, (ph - W) / H] : [0, (ph - W - H) / (P - W - H)];
  }
  G.tideAt = tideAt;
  const hotAt = (tx, ty) => { const c = tileAt(tx, ty); return c === 'l' || (c === '5' && tideAt(tx, ty)[0] === 2); }; // 這一格現在燙不燙
  // 水龍珠澆熄熔岩：水彈飛進熔岩，往前 3 格、左右各 1 格的熔岩凝成石頭（6），10 秒後熔回去（最後 2.5 秒裂縫發亮）
  const COOL_T = 10;
  function coolLava(tx, ty, vx, vy) {
    const dx = Math.abs(vx) >= Math.abs(vy) ? Math.sign(vx) : 0, dy = dx ? 0 : Math.sign(vy), px = dy ? 1 : 0, py = dx ? 1 : 0; let n = 0;
    for (let a = 0; a < 3; a++) for (let b = -1; b <= 1; b++) { const x = tx + dx * a + px * b, y = ty + dy * a + py * b; if (tileAt(x, y) !== 'l') continue; st.grid[y][x] = '6'; st.cool[x + ',' + y] = COOL_T; n++; fx_(x * T + 8, y * T + 6, 'steam'); }
    if (!n) return; sfx(900, 0.4, 'sine', 0.04, -700); setTimeout(() => sfx(300, 0.3, 'triangle', 0.035, -100), 120);
    if (!st.flags.coolhint) { st.flags.coolhint = true; toast('水一澆，熔岩凝成了石頭！（過一會兒又會熔掉）', 2.8); }
  }
  G.coolLeft = (tx, ty) => st.cool ? st.cool[tx + ',' + ty] : 0;
  function updateCool(dt) {
    for (const k in st.cool) { if ((st.cool[k] -= dt) > 0) continue; delete st.cool[k]; const [x, y] = k.split(',').map(Number); if (tileAt(x, y) === '6') { st.grid[y][x] = 'l'; fx_(x * T + 8, y * T + 6, 'steam'); } }
  }
  // ── 流沙：每一格流沙離「岸邊」（不是流沙的格子）有多深（1 = 最外圈）；相連的流沙算一片 ──
  // 畫面用每一片的中心畫漩渦；地圖的 vortex 那一片（最大的流沙漩渦）被吞下去時會掉進迷宮
  function buildQuick() {
    const mw = st.mw, mh = st.mh, q = c => !!(c && tiles[c] && tiles[c].quick), N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const depth = new Uint8Array(mw * mh), comp = new Int16Array(mw * mh).fill(-1), comps = []; let front = [];
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (q(st.grid[y][x]) && N4.some(([a, b]) => !q(tileAt(x + a, y + b)))) { depth[y * mw + x] = 1; front.push([x, y]); }
    if (!front.length) { st.quick = null; return; }
    while (front.length) { const next = []; for (const [x, y] of front) for (const [a, b] of N4) { const nx = x + a, ny = y + b, i = ny * mw + nx; if (nx < 0 || ny < 0 || nx >= mw || ny >= mh || depth[i] || !q(st.grid[ny][nx])) continue; depth[i] = depth[y * mw + x] + 1; next.push([nx, ny]); } front = next; }
    const v = G.maps[st.map].vortex;
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      if (!depth[y * mw + x] || comp[y * mw + x] >= 0) continue;
      const c = { cells: [], x0: x, y0: y, x1: x, y1: y, max: 0, cx: 0, cy: 0, vortex: false }, todo = [[x, y]]; comp[y * mw + x] = comps.length;
      while (todo.length) {
        const [tx, ty] = todo.pop(); c.cells.push([tx, ty]); c.x0 = Math.min(c.x0, tx); c.x1 = Math.max(c.x1, tx); c.y0 = Math.min(c.y0, ty); c.y1 = Math.max(c.y1, ty); c.max = Math.max(c.max, depth[ty * mw + tx]);
        if (v && v.x === tx && v.y === ty) c.vortex = true;
        for (const [a, b] of N4) { const nx = tx + a, ny = ty + b, i = ny * mw + nx; if (nx < 0 || ny < 0 || nx >= mw || ny >= mh || !depth[i] || comp[i] >= 0) continue; comp[i] = comps.length; todo.push([nx, ny]); }
      }
      const deep = c.cells.filter(([tx, ty]) => depth[ty * mw + tx] === c.max); // 漩渦的中心：最深那些格子的正中間
      c.cx = deep.reduce((s, [tx]) => s + tx * T + 8, 0) / deep.length; c.cy = deep.reduce((s, [, ty]) => s + ty * T + 8, 0) / deep.length;
      comps.push(c);
    }
    st.quick = { depth, comp, comps };
  }
  function quickAt(x, y) { const tx = Math.floor(x / T), ty = Math.floor(y / T); if (!st.quick || tx < 0 || ty < 0 || tx >= st.mw || ty >= st.mh) return 0; return st.quick.depth[ty * st.mw + tx]; }
  // 站在流沙上：往旁邊更深的格子拉過去；待在深處（深度 2 以上）會慢慢陷下去，越深陷得越快，陷到底就被吞下去
  function pullQuick(p, dt, d) {
    const Q = st.quick, tx = Math.floor(p.x / T), ty = Math.floor((p.y - 3) / T); let best = d, gx = tx, gy = ty;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const nx = tx + i, ny = ty + j; if (nx < 0 || ny < 0 || nx >= st.mw || ny >= st.mh) continue; const dd = Q.depth[ny * st.mw + nx]; if (dd > best) { best = dd; gx = nx; gy = ny; } }
    const dx = gx * T + 8 - p.x, dy = gy * T + 11 - p.y, dist = Math.hypot(dx, dy);
    if (dist > 1) { const s = Math.min(dist, (10 + d * 10) * dt); move(p, dx / dist * s, dy / dist * s); }
    p.sinkT = Math.max(0, (p.sinkT || 0) + (d >= 2 ? dt * (d - 1) : -dt * 0.5));
    if (p.sinkT >= 1) sinkQuick(p, Q.comps[Q.comp[ty * st.mw + tx]]);
  }
  // 被流沙吞下去：大流沙漩渦（vortex）→ 掉進底下的迷宮；其他的流沙 → 扣半顆心，送回剛才站穩的地方
  function sinkQuick(p, c) {
    p.sinkT = 0; fx_(p.x, p.y - 4, 'sand'); sfx(140, 0.45, 'sawtooth', 0.04, -80);
    const v = G.maps[st.map].vortex;
    if (c && c.vortex && v) { p.kt = 9; p.kvx = 0; p.kvy = 0; toast('被流沙吞下去了……！', 1.6); startFade(() => { loadMap(v.to, v.tx, v.ty, 0); autoSave(); toast('掉進了沉在沙底下的古城！', 2.4); fx_(st.p.x, st.p.y - 4, 'sand'); sfx(110, 0.3, 'square', 0.04, -40); }); return; }
    if (p.inv <= 0) { hurt(1, p.x, p.y); if (p.hp > 0) toast('陷進流沙裡了！'); }
    p.x = p.safe[0]; p.y = p.safe[1]; p.kt = 0.35; p.kvx = 0; p.kvy = 0;
  }
  // 守門石獸：主角走進峽谷、又沒披隱身衣（也沒有定風珠）時，石獸盯一下（眼睛發光），然後噴出狂沙把人吹回峽谷口
  function sentryBlow(p, sg) {
    st.sentryT = 0; p.blowV = sg.back * T < p.x ? -240 : 240; p.blow = Math.max(0.2, Math.abs(sg.back * T - p.x) / 240); // 往 back 那一邊吹 stopCharge(p); p.leap = null; p.air = 0; p.pole = null; p.atk = 0;
    sfx(200, 0.6, 'sawtooth', 0.04, -120); sfx(520, 0.5, 'triangle', 0.02, -300);
    st.flags.sentryN = (st.flags.sentryN || 0) + 1;
    toast(st.flags.sentryN >= 2 ? '石獸一看見人就噴沙……要是牠們看不見你就好了。' : '守門石獸噴出一陣狂沙，把你吹回去了！', 2.6);
  }
  function shotBlocked(x, y) { const c = tileAt(Math.floor(x / T), Math.floor(y / T)); return !c || tiles[c].shot; }
  function canStand(e, x, y) {
    if (e.ghost) { const b = e.bounds; return b ? x > b[0] && y > b[1] && x < b[2] && y < b[3] : x > 10 && y > 20 && x < st.mw * T - 10 && y < st.mh * T - 4; }
    const bad = e === st.p ? solidPx : lavaOrSolid;
    if (bad(x - 4, y - 6) || bad(x + 4, y - 6) || bad(x - 4, y - 1) || bad(x + 4, y - 1)) return false;
    for (const o of st.ents) if (o.solid && !o.hidden && !o.under && o !== e && Math.abs(x - o.x) < (o.boss ? 17 : 11) && Math.abs(y - o.y) < (o.boss ? 10 : 8)) return false;
    return true;
  }
  function moveB(e, dx, dy) { const b = e.bounds; if (b && (e.x + dx < b[0] || e.x + dx > b[2] || e.y + dy < b[1] || e.y + dy > b[3])) return false; return move(e, dx, dy); } // 迷宮裡的妖怪不會走出自己的房間
  function move(e, dx, dy) { let m = false; if (dx && canStand(e, e.x + dx, e.y)) { e.x += dx; m = true; } if (dy && canStand(e, e.x, e.y + dy)) { e.y += dy; m = true; } return m; }

  // ───────────── 對話 ─────────────
  // 換行：每行 n 個字；標點符號不放在行首（多塞一個字到上一行）
  function wrap(s, n) {
    const out = []; s = keyfy(s);
    for (const part of s.split('\n')) {
      for (let i = 0; i < part.length;) { let j = Math.min(part.length, i + n); if (j < part.length && '，。、！？）」』：；…'.includes(part[j])) j++; out.push(part.slice(i, j)); i = j; }
      if (!part.length) out.push('');
    }
    return out;
  }
  // 說話的人：跟 NPC 說話時（st.talker）對話框左邊放頭像、上面放名字；旁白（「得到了…」、括號裡的）不放頭像
  const SPEAKER = { tudi: ['土地公', 'elder'], villager: ['村民', 'villager'], fisher: ['老漁翁', 'fisher'], owner: ['彈弓屋老闆', 'owner'], merchant: ['雜貨鋪掌櫃', 'merchant'], innkeeper: ['客棧老闆娘', 'innkeeper'], wukong: ['悟空', 'hero0'], girl: ['小龍女', 'hero1'] };
  const narr = s => /^(（|得到了|拿到了|領到了)/.test(s);
  // 悟空和小龍女的台詞不一樣：byHero(悟空的, 小龍女的)；對話裡「＠」開頭的那一頁是主角自己說的（放主角的頭像）
  const byHero = (a, b) => st.p && st.p.hero === 1 ? b : a, me = () => byHero('wukong', 'girl');
  function say(pages, done, o) {
    o = o || {}; const who = o.who !== undefined ? o.who : st.talker || null, pg = [], pw = [];
    for (let s of pages) {
      s = keyfy(s); let w = who && SPEAKER[who] && !narr(s) ? who : null;
      if (s[0] === '＠') { s = s.slice(1); w = me(); }
      if (w && s.startsWith(SPEAKER[w][0] + '：')) s = s.slice(SPEAKER[w][0].length + 1); // 有頭像和名字牌，就不用再寫「老漁翁：」
      const ls = wrap(s, w ? 20 : 22); for (let i = 0; i < ls.length; i += 3) { pg.push(ls.slice(i, i + 3)); pw.push(w); }
    }
    st.dialog = { pg, pw, i: 0, n: 0, done, who, choices: o.choices || null, yesNo: !!o.yesNo, sel: 0 }; if (st.p) stopCharge(st.p);
  }
  // 問問題：choices 是選項（直排，上下選）；沒給就是「是／否」，回呼拿到 true／false，有給就拿到選了第幾個
  function ask(pages, cb, choices, o) { say(pages, cb, Object.assign({ choices: choices || ['是', '否'], yesNo: !choices }, o)); }
  function talkTo(id) { st.talker = id; try { TALK[id](); } finally { st.talker = null; } }
  G.dev = { say, ask, talkTo, pickFish, loadMap, enterRoom, roomAt, loadSlot, spawn }; // 測試用：直接開對話、抽一條魚、換地圖、進房間
  function updateDialog(dt) {
    const d = st.dialog, len = d.pg[d.i].join('').length, before = Math.floor(d.n);
    d.n = Math.min(len, d.n + dt * 32);
    if (Math.floor(d.n) > before && Math.floor(d.n) % 3 === 0) sfx(520, 0.02, 'square', 0.015);
    const last = d.i === d.pg.length - 1, full = d.n >= len;
    if (d.choices && last && full && (pressed.up || pressed.down || pressed.left || pressed.right)) { const n = d.choices.length; d.sel = (d.sel + (pressed.up || pressed.left ? n - 1 : 1)) % n; sfx(660, 0.04); }
    if (pressed.act) {
      if (!full) d.n = len;
      else if (!last) { d.i++; d.n = 0; }
      else {
        st.dialog = null; sfx(440, 0.05);
        st.talker = d.who; // 接著說的話（回呼裡的 say）還是同一個人
        try { if (d.done) d.done(d.choices ? (d.yesNo ? d.sel === 0 : d.sel) : undefined); if (!st.dialog && st.talkThen) { const f = st.talkThen; st.talkThen = null; f(); } } finally { st.talker = null; }
      }
    }
  }
  // 頭像（faces.js 另外畫的大頭像）：字還在打出來時嘴巴一開一合（標點符號停一下），講完偶爾眨眼
  function npcFace(w, x, y, d) {
    const s = d.pg[d.i].join(''), n = Math.floor(d.n), going = n < s.length, talk = going && !/[，。、！？…（）「」\s]/.test(s[n] || '') && Math.floor(st.t * 8) % 2 === 0, b = st.t % 3.4;
    G.drawFace(bx, SPEAKER[w][1], x, y, { talk, blink: !talk && (b < 0.12 || (b > 0.26 && b < 0.34)) }, S);
  }
  function drawDialog() { popUI(since(st.dialog, 0.16), 160, 166, 8, drawDialog0); }
  function drawDialog0() {
    const d = st.dialog, w = d.pw[d.i], tx = w ? 70 : 22; box(12, 138, 296, 56);
    if (w) { const nm = SPEAKER[w][0]; box(66, 121, nm.length * 11 + 18, 18); text(nm, 75, 124, { size: 10, color: '#ffe8a0' }); npcFace(w, 18, 143, d); } // 名字牌讓到右邊，頭才能超出框外
    let n = Math.floor(d.n);
    d.pg[d.i].forEach((ln, i) => { const s = ln.slice(0, n); n -= ln.length; if (n < 0) n = 0; text(s, tx, 146 + i * 15, { size: 11 }); });
    const full = d.n >= d.pg[d.i].join('').length, last = d.i === d.pg.length - 1;
    if (d.choices && last && full) { // 選項：疊在對話框右上方，直排
      const n = d.choices.length, cw = Math.max(...d.choices.map(c => c.length)) * 10.5 + 28, h = n * 15 + 8, x0 = 308 - cw, y0 = 136 - h;
      box(x0, y0, cw, h);
      d.choices.forEach((c, i) => { const on = d.sel === i; if (on) pickBar(x0 + 3, y0 + 3 + i * 15, cw - 6, 15); text((on ? '▶ ' : '　') + c, x0 + 8, y0 + 5 + i * 15, { size: 10, color: on ? '#ffe066' : '#c9c9d8' }); });
    } else if (full) { const b = Math.abs(Math.sin(st.t * 4)) * 1.6; bx.fillStyle = '#ffd23a'; bx.fillRect(294, 183 + b, 5, 2); bx.fillRect(295, 185 + b, 3, 1); bx.fillRect(296, 186 + b, 1, 1); }
  }


  // ───────────── 互動 ─────────────
  // ── 通用的清單選單（雜貨鋪、告示牌）：上下選、Z 確定、Esc 離開 ──
  function updateList() {
    const L = st.list, rows = L.rows(); if (!rows.length) { st.list = null; return; }
    if (pressed.up) { L.sel = (L.sel + rows.length - 1) % rows.length; sfx(660, 0.03); } if (pressed.down) { L.sel = (L.sel + 1) % rows.length; sfx(660, 0.03); }
    if (pressed.esc) { st.list = null; sfx(440, 0.05); if (L.bye) say([L.bye]); return; }
    if (pressed.act) L.pick(L.sel, rows[L.sel]);
  }
  function drawList() {
    const L = st.list, rows = L.rows(), n = Math.min(6, rows.length), top = Math.max(0, Math.min(L.sel - 2, rows.length - n)), h = 30 + n * 15 + 30;
    box(20, 18, 280, h); text(L.title, 160, 24, { size: 11, align: 'center', color: '#ffe066' }); text(`銀兩 ${st.p.money} 兩`, 292, 24, { size: 9, align: 'right', color: '#ffe8a0' });
    for (let i = 0; i < n; i++) { const r = rows[top + i], y = 42 + i * 15, on = top + i === L.sel; if (on) pickBar(26, y - 2, 268, 14); text((on ? '▶ ' : '　') + r.label, 30, y, { size: 9.5, color: r.dim ? '#8f8fa8' : on ? '#ffe066' : '#ffffff' }); text(r.right, 290, y, { size: 9.5, align: 'right', color: r.dim ? '#8f8fa8' : '#ffe8a0' }); }
    const r = rows[L.sel]; if (r) text(r.desc || '', 30, 42 + n * 15 + 4, { size: 8.5, color: '#c9c9d8' });
    if (st.toast) text(st.toast.s, 160, 18 + h - 14, { size: 9.5, align: 'center', color: '#ffe066' });
    else text('↑↓ 選擇　{act} 確定　{esc} 離開', 160, 18 + h - 13, { size: 8, align: 'center', color: '#a8a8c0' });
  }
  // 雜貨鋪：賣紅色、藍色泉水，裝進空的葫蘆瓶（照原作；瓶子本身要在冒險中拿到，最多 4 個）；蟠桃碎片只賣一片
  const SHOP = [
    { id: 'red', name: '紅色泉水', price: 80, desc: '裝進一個空的葫蘆瓶。按 {red} 喝下去，體力一口氣全部補滿。', ok: p => p.gourds.includes('e'), buy: p => { p.gourds[p.gourds.indexOf('e')] = 'r'; } },
    { id: 'green', name: '藍色泉水', price: 50, desc: '裝進一個空的葫蘆瓶。按 {green} 喝下去，法力一口氣全部補滿。', ok: p => p.gourds.includes('e'), buy: p => { p.gourds[p.gourds.indexOf('e')] = 'g'; } },
    { id: 'peach', name: '蟠桃碎片（限購一片）', price: 200, desc: '從天上流落人間的一小塊仙桃。集滿 4 片蟠桃碎片，體力上限加一顆心。', ok: () => !st.flags.boughtPeach, buy: () => { st.flags.boughtPeach = true; st.list = null; getPeachBit(); } }
  ];
  function openShop() {
    st.list = { title: '雲來鎮雜貨鋪', sel: 0, bye: '謝謝光臨，路上小心啊！',
      rows: () => SHOP.map(s => ({ label: s.name + (s.id === 'red' ? `（空瓶 ${st.p.gourds.filter(c => c === 'e').length}／${st.p.gourds.length}）` : ''), right: s.id === 'peach' && st.flags.boughtPeach ? '已售完' : s.price + ' 兩', desc: s.desc, dim: !s.ok(st.p) || st.p.money < s.price })),
      pick: i => { const s = SHOP[i], p = st.p;
        if (!s.ok(p)) { sfx(120, 0.08); toast(s.id === 'peach' ? '蟠桃碎片已經賣完了。' : p.gourds.length ? '沒有空的葫蘆瓶可以裝了。' : '你還沒有葫蘆瓶，裝不了泉水。', 1.4); return; }
        if (p.money < s.price) { sfx(120, 0.08); toast('銀兩不夠……', 1.4); return; }
        p.money -= s.price; sfx(988, 0.06, 'square', 0.03); setTimeout(() => sfx(1319, 0.1, 'square', 0.03), 70); s.buy(p); if (s.id !== 'peach') toast(`把${s.name}裝進了葫蘆瓶！`, 1.2);
      } };
  }
  // 任務告示牌：懸賞打倒各地的妖怪（去過那一區才會貼出來），達成後到告示牌領賞
  const QUESTS = [
    { id: 'q1', map: 'forest', type: 'mole', n: 5, name: '迷霧竹林的地鼠', reward: { money: 20 } },
    { id: 'q2', map: 'river', type: 'kappa', n: 5, name: '赤沙河的河童', reward: { money: 30 } },
    { id: 'q3', map: 'valley', type: 'salamander', n: 5, name: '赤焰谷的火蜥', reward: { money: 40 } },
    { id: 'q4', map: 'frost', type: 'snowwolf', n: 4, name: '寒霜嶺的雪狼崽', reward: { gourd: 1 } },
    { id: 'q5', map: 'grave', type: 'zombie', n: 5, name: '荒墳坡的殭屍（要燒掉）', reward: { money: 60 } },
    { id: 'q6', map: 'desert', type: 'scorpion', n: 4, name: '蜃氣沙漠的沙蠍', reward: { gourd: 1 } },
    { id: 'q7', map: 'mountain', type: 'guard', n: 3, name: '鳴雷山的石像兵', reward: { money: 80 } },
    { id: 'q8', map: 'swamp', type: 'mud', n: 6, name: '幽影沼澤的泥怪', reward: { gourd: 1 } },
    { id: 'q9', map: 'gearcity', type: 'puppet', n: 5, name: '千機城的木人', reward: { money: 110 } },
    { id: 'q10', map: 'skyway', type: 'tsoldier', n: 4, name: '雲海天路的天兵', reward: { money: 150 } }
  ];
  const qShown = () => QUESTS.filter(q => st.flags['vis_' + q.map]);
  const qHave = q => Math.min(q.n, (st.flags.kills || {})[q.type] || 0);
  const qReward = r => r.money ? r.money + ' 兩' : '葫蘆瓶';
  const questReady = () => qShown().some(q => !st.flags[q.id] && qHave(q) >= q.n); G.questReady = questReady;
  function openBoard() {
    if (!qShown().length) { say(['【懸賞告示】', '目前還沒有貼出懸賞。（去過的地方，鎮上才會貼出那裡的懸賞）']); return; }
    st.list = { title: '【懸賞告示】', sel: 0,
      rows: () => qShown().map(q => { const done = st.flags[q.id], have = qHave(q); return { label: `打倒${q.name} ${have}／${q.n}`, right: done ? '已領取' : have >= q.n ? '可以領賞！' : qReward(q.reward), desc: done ? '這張懸賞已經領過賞了。' : have >= q.n ? `按 {act} 領取賞金：${qReward(q.reward)}` : `賞金：${qReward(q.reward)}（從現在起打倒的才算）`, dim: !!done }; }),
      pick: i => { const q = qShown()[i], p = st.p;
        if (st.flags[q.id] || qHave(q) < q.n) { sfx(120, 0.08); return; }
        st.flags[q.id] = true; const r = q.reward; if (r.money) p.money += r.money;
        if (r.gourd) { st.list = null; getGourd('懸賞的獎品是一個「葫蘆瓶」！'); return; }
        [659, 784, 1047].forEach((f, k) => setTimeout(() => sfx(f, 0.1, 'triangle', 0.045), k * 90)); toast(`領到了賞金：${qReward(r)}！`, 2);
      } };
  }
  // 靈泉（迷宮入口旁的回復點）：喝一口，體力、法力全部回滿；要喝幾次都可以
  function drinkSpring(o) {
    const p = st.p;
    if (p.hp >= p.maxHp && p.mp >= 100) { say(['清澈的靈泉，泛著淡淡的光。', '（體力和法力都是滿的。）']); return; }
    healAll(); fx_(o.x, o.y - 10, 'spark'); [784, 988, 1175].forEach((n, i) => setTimeout(() => sfx(n, 0.12, 'sine', 0.04), i * 80));
    say(['喝了一口靈泉的水……', '體力和法力全部回復了！']);
  }
  function healAll() { const p = st.p; p.hp = p.maxHp; p.mp = 100; sfx(660, 0.25, 'triangle', 0.05, 440); }
  // 土地公的仙泉：選紅色（體力）或藍色（法力），裝進一個空的葫蘆瓶
  function tudiGift(stage) {
    ask(['對了，鎮雲珠的光一照，廟後的仙泉又湧出來了。你的葫蘆瓶有空的，老夫替你裝一瓶吧。要哪一種？'], c => {
      const p = st.p, i = p.gourds.indexOf('e'); if (i < 0) return;
      const g = c ? 'g' : 'r'; p.gourds[i] = g; st.flags.tudiGift = stage;
      [523, 784, 1047].forEach((n, k) => setTimeout(() => sfx(n, 0.1, 'triangle', 0.045), k * 80));
      hold(c ? 'gourdG' : 'gourdR', [`得到了一瓶「${c ? '藍色' : '紅色'}泉水」！`, `按 {${c ? 'green' : 'red'}} 喝下去，${c ? '法力' : '體力'}一口氣全部補滿。`]);
    }, ['紅色泉水（補體力）', '藍色泉水（補法力）'], { who: 'tudi' });
  }
  const TALK = {
    tudi() {
      const f = st.flags, stage = BOSSES.filter(([b]) => f[b]).length;
      if (stage > (f.tudiGift || 0) && st.p.gourds.includes('e')) st.talkThen = () => tudiGift(stage); // 每打倒一隻魔王，有空瓶就送一瓶仙泉（講完話之後才問）
      if (!f.met) { f.met = true; say([byHero('你來得正好！老夫是此地的土地公。瞧你頭上這只金箍，想必身手不凡。你也看見天上那團黑雲了吧？', '你來得正好！老夫是此地的土地公。姑娘一身龍氣，想必不是凡人。你也看見天上那團黑雲了吧？'), '前些日子，供在廣場上、保佑雲來鎮的寶物「鎮雲珠」，被黑雲裡的妖魔奪走，碎成了九片。', '碎片落到各地，被當地的妖怪撿了去，牠們一個個變得兇暴起來。打倒那些妖怪，碎片就會自己飛回廣場的供台上。', byHero('＠嘿，原來是一群撿了碎片就逞威風的小妖。老爺爺放心，九片我全拿回來！', '＠我明白了。土地公公，九片碎片，我會一片一片找回來。'), '南邊赤沙河有水妖作亂，通往河岸的路已經被石獅封住了。', '要讓石獅讓路，得出示我的令牌——可惜令牌被遊魂偷走，藏進了東邊迷霧竹林底下的地窖深處。', '地窖的入口就在竹林茂密的草叢底下，用你的兵器把草叢劈開找找看。來，老夫先替你補滿元氣！'], healAll); }
      else if (!f.token) say(['令牌藏在迷霧竹林底下的地窖深處。地窖的入口在竹林的草叢底下，把草叢劈開找找看。', '地窖裡的門大多上了鎖，鑰匙說不定就在妖怪身邊或罐子裡。', '聽說地窖最深處住著一隻竹子成精的妖怪，令牌多半就在牠那裡。', '元氣已經替你補滿了。'], healAll);
      else if (!f.gateOpen) say(['找到令牌了！快拿去給南邊的石獅看吧。', '元氣已經替你補滿了。'], healAll);
      else if (!f.boss_palace) say(['赤沙河的河心小島底下有座河伯的水府，鯰魚大王佔了那裡作怪。', '島上的石階被裂開的大石頭擋住了，你的霹靂彈應該派得上用場。', '那條鯰魚嘴巴一張就什麼都吞，皮又厚又滑……說不定能讓牠吞點「不好消化」的東西。', '元氣已經替你補滿了。'], healAll);
      else if (!f.boss_lavacave) say(['連鯰魚大王都打倒了！河水總算恢復清澈了。', '赤沙河往西走是赤焰谷，谷裡到處是熔岩，一踩進去可會燙傷的。谷中間有條熔岩河，聽說對岸有一根機關柱——你的伸縮棍隔著熔岩也打得到吧？', '熔岩窟深處住著火鴉王，牠全身是火，刀棍都打不進去……水龍珠的水，或許澆得熄牠的火。', '元氣已經替你補滿了。'], healAll);
      else if (!f.boss_icepalace) say(['連火鴉王都打倒了！你拿到的飛雲履，一躍就能飛過熔岩和水面。', '赤焰谷的熔岩湖中間有座小島，島上好像有個寶箱，去看看吧。', '赤焰谷西邊有一道熔岩溝，溝的對面就是上寒霜嶺的山路——穿著飛雲履跳過去吧。', '寒霜嶺的冰晶宮裡住著霜狼，聽說牠披著一身冰甲……火葫蘆的火，或許融得掉。', '元氣已經替你補滿了。'], healAll);
      else if (!f.boss_tomb) say(['連霜狼都打倒了！你拿到的照妖鏡，照得出妖怪設下的障眼法。', '赤沙河東邊往荒墳坡的路，被幾顆陰森森的石頭堵住了——那是荒墳坡的妖怪設下的障眼法，用照妖鏡照照看。', '荒墳坡一入夜就黑漆漆的，坡上的古墓更是伸手不見五指。用火葫蘆把燭台點亮吧。', '古墓深處的殭屍將軍會颳起陰風吹熄燭火、躲進黑暗裡，只有被光照到時才打得到牠。', '對了，寒霜嶺東南邊那圈排得太整齊的石頭、西南邊池塘的小島，也別忘了去看看。', '元氣已經替你補滿了。'], healAll);
      else if (!f.boss_sandcity) say(['連殭屍將軍都打倒了！你拿到的隱身衣，披上之後妖怪就看不見你了。', '雲來鎮往西是蜃氣沙漠。進沙漠的峽谷口蹲著兩隻守門石獸，誰被牠們看見，就會被一陣狂沙吹回來……披上隱身衣，牠們就看不見你了。', '沙漠裡到處是流沙，一腳踩深了可會被吞下去。西北邊那個最大的流沙漩渦，聽說底下沉著一座古城。', '古城深處的沙蠍女王全身硬殼，又愛鑽進沙裡……要是有什麼能把沙吹開就好了。', '對了，荒墳坡東南角那團黑漆漆的陰氣，古墓裡拿到的長明燈照得散。', '元氣已經替你補滿了。'], healAll);
      else if (!f.boss_tower) say(['連沙蠍女王都打倒了！你拿到的定風珠，帶在身上再大的風也吹不動你，守門石獸的狂沙也一樣。', '迷霧竹林再往北是鳴雷山。山口終年颳著狂風，一般人根本走不上去——帶著定風珠就不怕了。', '山上雷雨不停，打雷前落點的地上會先亮起一圈光，看到了就快躲開。', '山頂的雷音塔，塔門被雷門鎖住了。雷樁吸飽了雷，雷門就會開……站在雷樁旁邊，雷就會被雷樁吸過去。', '塔頂的雷鼓獸，一打背上的鼓，雷就跟著打下來。要是那些雷，打在牠自己背上的鼓……', '對了，沙漠東北邊那座被沙埋住一半的小廟，用芭蕉扇把沙堆吹開看看。', '元氣已經替你補滿了。'], healAll);
      else if (!f.boss_bogcave) say(['連雷鼓獸都打倒了！你拿到的風火輪是件寶物，不用裝備，隨時按 {dash} 就能往前猛衝，衝的時候妖怪碰不到你，熔岩、流沙也衝得過去。', '迷霧竹林再往東是幽影沼澤。那裡終年起霧、到處是毒沼——泡在毒沼裡會一直扣血，泡久了還會被毒氣嗆回岸上。', '入口那兩道毒沼又寬又長，用走的絕對過不去……踩著風火輪，一口氣衝過去吧。', '霧太濃看不清楚的話，用芭蕉扇搧一搧就散了。', '沼澤深處的毒瘴洞裡住著蟾蜍王，一身黏答答的厚皮刀槍不入。聽說牠張大嘴巴的時候，喉嚨深處就是牠的罩門。', '對了，鳴雷山西北邊的山洞被一塊裂開的大石頭堵住了，用霹靂彈炸開看看。', '元氣已經替你補滿了。'], healAll);
      else if (!f.boss_gearworks) say(['連蟾蜍王都打倒了！你拿到的避毒珠，帶在身上，毒沼、毒水就再也傷不了你。', '幽影沼澤東南邊那圈毒瘴，用淨瓶的水化得掉。', '蜃氣沙漠再往西有一道毒水溝，又深又濃，一般人走進去就沒命——帶著避毒珠就走得過去。溝的對面是千機城。', '千機城到處是機關：輸送帶跑得比人還快，逆著走是走不上去的，踩著風火輪衝上去吧。鐵板上的小洞一發紅光，尖刺就要冒出來了。', '城裡的機關樓住著木甲將軍，全身木甲、刀棍不入。聽說牠胸口的大齒輪一被卡住，整具機關人就會倒下……', '元氣已經替你補滿了。'], healAll);
      else if (!f.boss_cloudpalace) say([...(shardCount() >= 9 ? ['九片碎片都回來了！你看，鎮雲珠又合成一顆了。', '珠子的光直直照向天上——黑雲的源頭就在那裡！'] : []), '連木甲將軍都打倒了！你拿到的筋斗雲，一個翻身就能駕雲飛上天。', '千機城東北角那座刀輪閘關住的小院子，用乾坤圈卡住刀輪就進得去。', '雲來鎮北邊的盡頭有一座「登雲台」。帶著筋斗雲站上去，就能飛上天外雲宮。', '奪走鎮雲珠的，就是住在雲宮裡的幻天魔君。這一帶的妖怪作亂，全是牠在暗中作祟。', '牠會變換各種結界護身，還會變出分身、聚起一團巨大的黑氣……你一路上拿到的法寶，全都會派上用場。', '雲海上到處是缺口，一腳踩空可會掉下去！', '元氣已經替你補滿了。'], healAll);
      else say(['你打倒了幻天魔君！天上的黑雲散開了，鎮雲珠又在廣場上發光，雲來鎮總算恢復太平了。', '老夫代雲來鎮的百姓謝謝你。有空常回來走走啊！', byHero('＠嘿嘿，小事一樁！以後再有妖怪作亂，叫我一聲就行！', '＠能幫上大家的忙，我就安心了。土地公公，您也要保重。'), '元氣已經替你補滿了。'], healAll);
    },
    merchant() {
      const f = st.flags; if (!f.metShop) { f.metShop = true; say(['歡迎光臨雲來鎮雜貨鋪！出遠門要用的東西，小店都有。', '看中什麼儘管挑，銀兩不夠就先去鎮上的告示牌接幾張懸賞吧。'], openShop); } else openShop();
    },
    innkeeper() {
      const p = st.p;
      ask(['客倌一路辛苦了！住一晚 10 兩，體力和法力都替你補滿，還能把冒險的進度記下來。要住嗎？'], c => {
        if (c === 2) { say(['好的，需要時再來啊！']); return; }
        if (c === 1) { say(['好，替客倌把進度記下來。選一個存檔的位置吧。'], () => { st.slots = { mode: 'save', sel: 0 }; }); return; } // 只存檔，不收錢也不補血
        if (p.money < 10) { say(['哎呀，客倌的銀兩好像不夠……']); return; }
        p.money -= 10; startFade(() => { healAll(); say(['（一覺睡到天亮，精神飽滿！）', '要把進度記下來嗎？選一個存檔的位置吧。'], () => { st.slots = { mode: 'save', sel: 0 }; }, { who: 'innkeeper' }); });
      }, ['住一晚（10 兩）', '只記下進度', '不用了']);
    },
    villager() {
      const n = shardCount(), f = st.flags;
      const talk = f.boss_cloudpalace ? '天上的黑雲散了，好久沒看到這麼藍的天了！鎮雲珠又亮了，大家都說要好好謝謝你。' : n >= 9 ? '鎮雲珠合好了！可是天上那團黑雲還沒散……真教人擔心。' : n >= 5 ? `供台上的鎮雲珠一天比一天亮了（${n}／9），大家都說是你的功勞！` : n >= 1 ? `聽說你拿回了鎮雲珠的碎片？供台上的珠子真的亮起來了（${n}／9）！` : '自從鎮雲珠被奪走，天上的黑雲就沒散過，妖怪也越來越兇……';
      say([talk, ...(n >= 1 && n < 9 ? [byHero('你那根棍子耍起來好威風啊！鎮上的小孩這陣子都拿竹竿學你耍棍呢。', '姑娘的劍法好俊！鎮上的小姑娘這陣子都吵著要學劍呢。')] : []), '廣場上的告示牌畫著附近的方位，迷路時可以去看看。', '西北邊那間紅屋頂的是彈弓屋，手癢的話可以去試試身手。東南邊池塘旁的老漁翁，最愛拉著人聊釣魚了。']);
    },
    fisher() {
      const f = st.flags, p = st.p, kinds = Object.keys(G.fish), n = Object.keys(f.book || {}).length;
      if (!f.rod) {
        f.rod = true; sfx(523, 0.1); setTimeout(() => sfx(784, 0.2), 100);
        say([`老漁翁：${byHero('小兄弟', '小姑娘')}，看你閒著，要不要試試釣魚？這根舊竹竿送你吧。`, '得到了「竹釣竿」！', '面向水邊按 {fish} 拋竿。浮標猛地一沉、頭上冒出「！」時，馬上按 {act} 拉竿。', '接著按住 {act} 收線。魚一掙扎，線就會繃緊——張力太高要先放開，不然線會斷。', '池塘和南邊的赤沙河住著不一樣的魚。釣到的魚可以拿來賣我。']);
        return;
      }
      const after = () => {
        const all = kinds.every(k => (f.book || {})[k]);
        if (baseFish().every(k => (f.book || {})[k]) && !f.goldHook) {
          f.goldHook = true; sfx(523, 0.1); setTimeout(() => sfx(659, 0.1), 100); setTimeout(() => sfx(988, 0.25), 200);
          say(['這一帶的魚你全都釣過一輪了！老夫佩服。', '這只「金魚鉤」送你。魚比較好上鉤，稀有的魚也更常出現，線也沒那麼容易斷。', '對了，聽說寒霜嶺的寒潭、千機城的水道也有魚，那裡的魚老夫可沒見過。']);
        } else if (all && !f.fishMaster) { // 16 種全部釣到
          f.fishMaster = true; p.money += 200; [523, 659, 784, 1047, 1319].forEach((n2, i) => setTimeout(() => sfx(n2, 0.12, 'triangle', 0.045), i * 90));
          say([`${kinds.length} 種魚全都釣到了！老夫釣了一輩子，也沒見過這麼齊全的魚簍。`, '從今天起，你就是雲來鎮的「釣魚大師」了！這 200 兩是老夫的一點心意。', '領到了 200 兩！']);
        } else {
          const tips = ['赤沙河的赤鱗鯉力氣奇大，收線要有耐心，牠一掙扎就先放手。', '錦鯉很少見，常常要等上好一陣子才肯咬鉤。', '浮標輕輕抖一下只是魚在試探，別急著拉。', '聽說有人從池塘裡釣起過草鞋，哈哈。', '下雨天的魚特別愛咬鉤，稀有的魚也比較常露臉。聽說池塘裡有一種魚，只有下雨天才肯出來。',
            f.boss_palace ? '鯰魚大王一倒，赤沙河的魚都回來了。聽說最近有人看到長著金色鬍鬚的鯰魚……' : '赤沙河最近不太平靜，水底常有個大黑影把人家釣到的魚搶走。',
            '寒霜嶺的寒潭、千機城的水道也有魚，那裡的魚老夫可沒見過。'];
          say([`魚類圖鑑：${n}／${kinds.length} 種。按 {esc} 打開選單可以看圖鑑。`, tips[Math.floor(Math.random() * tips.length)]]);
        }
      };
      let cnt = 0, val = 0; for (const k in p.basket) { cnt += p.basket[k]; val += p.basket[k] * G.fish[k].val; }
      if (!cnt) return after();
      ask([`魚簍裡有 ${cnt} 條魚，老夫出 ${val} 兩收購，賣不賣？`], c => {
        if (c) return after();
        p.money += val; p.basket = {}; sfx(988, 0.06); setTimeout(() => sfx(1319, 0.12), 60);
        say([`成交！這是 ${val} 兩。`], after);
      }, [`賣掉（${val} 兩）`, '先不賣']);
    },
    owner() {
      const best = st.flags.slingBest || {}, done = SLING.filter(L => best[L.name]).map(L => L.name);
      ask(['歡迎光臨彈弓屋！打燈籠分三種難度：初級燈籠慢、彈丸四顆；中級是老規矩；高級燈籠又快又忽快忽慢，賞銀也最多。' + (st.flags.slingBit ? '' : '中級以上頭一回三盞全中的客倌，小店還送一片蟠桃碎片！'),
        (done.length === 3 ? '三種難度客倌都全中過了，真是神射手！' : done.length ? `客倌${done.join('、')}全中過了。` : '') + '客倌要玩哪一種？'], c => {
        if (c === 3) return say(['歡迎下次再來。']);
        const L = SLING[c]; if (st.p.money < L.cost) return say(['客倌的銀兩不夠喔。']);
        st.p.money -= L.cost; startMini(c);
      }, SLING.map(L => `${L.name}（${L.cost} 兩，每盞 ${L.pay} 兩）`).concat('不玩'));
    }
  };
  // 拿到東西：主角把它舉過頭頂（圖是 spr[name]），對話結束後放下
  function hold(name, pages) { st.hold = name; say(pages, () => { st.hold = null; }); }
  function giveItem(id) { const p = st.p; if (!p.items.includes(id)) p.items.push(id); p.item = id; } // 新拿到的道具直接裝上
  // 蟠桃：體力上限加一顆心（前 9 隻魔王各掉一顆；最終魔王不掉）
  // 蟠桃碎片：野外 10 個寶箱、雜貨鋪 1 片、彈弓屋頭一回三盞全中 1 片，共 12 片；集滿 4 片合成一顆蟠桃
  // 體力上限：開局 4 顆心 ＋ 魔王蟠桃 9 顆 ＋ 碎片合成 3 顆 ＝ 最多 16 顆心
  const PEACH_CHESTS = ['c_heart', 'c_valley_heart', 'c_frost_heart', 'c_grave_heart', 'c_desert_heart', 'c_mount_heart', 'c_swamp_heart', 'c_gear_heart', 'c_sky_heart', 'c_cp_heart'];
  const heartMax = () => 8 + 2 * (BOSSES.filter(([b]) => b !== 'boss_cloudpalace' && st.flags['pk_peach_' + b.slice(5)]).length + Math.floor((st.flags.pbits || 0) / 4));
  function getPeachBit() {
    const f = st.flags; f.pbits = (f.pbits || 0) + 1; const n = f.pbits % 4;
    if (n === 0) return eatPeach('集滿四片蟠桃碎片，合成了一顆「蟠桃」！');
    sfx(784, 0.08, 'triangle', 0.045); setTimeout(() => sfx(1047, 0.12, 'triangle', 0.045), 80);
    hold('peachBit', ['得到了一片「蟠桃碎片」！', `再找到 ${4 - n} 片，就能合成一顆蟠桃（體力上限加一顆心）。`]);
  }
  // 葫蘆瓶（照原作）：最多 4 個，全部要在冒險中拿到（赤沙河西邊小島的寶箱、寒霜嶺／蜃氣沙漠／幽影沼澤的懸賞）
  // 拿到時裝滿紅色泉水；喝完變空瓶，到雜貨鋪買紅色（體力全滿）或藍色（法力全滿）泉水裝回去
  function getGourd(first) {
    const p = st.p; p.gourds.push('r'); [523, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, 0.1, 'triangle', 0.045), i * 80));
    // 用法只在拿到第一個葫蘆瓶時說明，之後只說現在有幾個
    hold('gourdR', p.gourds.length > 1 ? [first, `裡面裝滿了紅色泉水。（現在有 ${p.gourds.length} 個葫蘆瓶）`] : [first, '裡面已經裝滿了紅色泉水。按 {red} 喝下去，體力一口氣全部補滿；按 {green} 喝藍色泉水，法力全部補滿。', '喝完變成空瓶，到雲來鎮的雜貨鋪買泉水裝回去。']);
  }
  function drinkGourd(p, c) {
    const i = p.gourds.indexOf(c), full = c === 'r' ? p.hp >= p.maxHp : p.mp >= 100;
    if (i < 0 || full) { sfx(120, 0.08); toast(i < 0 ? (c === 'r' ? '沒有裝著紅色泉水的葫蘆瓶。' : '沒有裝著藍色泉水的葫蘆瓶。') : c === 'r' ? '體力已經是滿的。' : '法力已經是滿的。', 1.2); return; }
    p.gourds[i] = 'e'; if (c === 'r') p.hp = p.maxHp; else p.mp = 100;
    sfx(c === 'r' ? 660 : 880, 0.25, 'triangle', 0.05, 440); fx_(p.x, p.y - 12, 'spark'); st.quaff = { c, until: st.t + 0.9 }; // 狀態列中間的框閃一下喝下去的葫蘆（照原作）
  }
  function eatPeach(first) { const p = st.p; p.maxHp += 2; p.hp = p.maxHp; [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, 0.12, 'triangle', 0.045), i * 90)); hold('peach', [first || '得到了「蟠桃」！', '體力上限增加了一顆心，體力也全部回復了。'].concat(p.maxHp === LAMP1_HP ? [p.hero === 0 ? '悟空覺得棍子上多了一股力量……體力旁邊亮起了一盞紅燈籠！' : '小龍女覺得劍上多了一股力量……體力旁邊亮起了一盞紅燈籠！', p.hero === 0 ? '紅燈籠亮著的時候（血最多少 1 顆心），揮棍會往前射出一道飛行月牙。' : '紅燈籠亮著的時候（血最多少 1 顆心），揮劍會往前射出一顆光點。'] : [])); }
  const peachPick = (x, y) => ({ type: 'pick', kind: 'peach', x, y, life: 99999, t: 0, pid: 'pk_peach_' + st.map });
  function openChest(e) {
    const f = st.flags, kk = 'keys_' + st.map;
    e.open = true; f[e.id] = true; sfx(523, 0.1); setTimeout(() => sfx(784, 0.2), 100);
    if (e.item === 'token') { f.token = true; hold('token', ['得到了「土地公令牌」！', '拿去給雲來鎮南邊的石獅看看吧。']); }
    if (e.item === 'peachbit') getPeachBit();
    if (e.item === 'gourd') getGourd('得到了一個「葫蘆瓶」！');
    if (e.item === 'windpearl') { f.windpearl = true; hold('itemPearl', ['得到了「定風珠」！', '帶在身上，再大的狂風也吹不動你。', '……守門石獸噴出來的狂沙也一樣。']); }
    if (e.item === 'poisonpearl') { f.poisonpearl = true; hold('itemPearlG', ['得到了「避毒珠」！', '帶在身上，毒沼、毒水都傷不了你，泡在毒沼裡也照樣走得動。']); }
    if (e.item === 'wheel') { f.wheel = true; hold('itemWheel', ['得到了「風火輪」！', '這是一件寶物，不用裝備：隨時按 {dash} 就能踩著風火輪往前猛衝。', '衝的時候妖怪碰不到你，還會被撞開；熔岩、流沙也衝得過去。']); }
    if (e.item === 'jindou') { f.jindou = true; hold('itemJindou', ['得到了「筋斗雲」！', '一個翻身就能駕著雲飛上天。', '聽說天外雲宮就在雲來鎮的正上方……'] ); }
    if (e.item === 'money') { st.p.money += e.amount; hold('coin', [`得到了 ${e.amount} 兩銀子！`]); }
    if (e.item === 'key') { const first = !Object.keys(f).some(k => k.startsWith('keys_')); f[kk] = (f[kk] || 0) + 1; hold('key', ['得到了一把「小鑰匙」！'].concat(first ? ['可以打開這座迷宮裡一扇上了鎖的門。'] : [])); } // 用法只說明一次
    // 地圖、羅盤的用法只在第一次拿到時說明（之後的迷宮只說拿到了）
    if (e.item === 'dmap') { const first = !Object.keys(f).some(k => k.startsWith('dmap_')); f['dmap_' + st.map] = true; hold('dmap', ['得到了這座迷宮的「地圖」！'].concat(first ? ['按 {esc} 打開選單，在「地圖」裡可以看到整座迷宮的房間，還沒去過的房間也會畫出來。'] : [])); }
    if (e.item === 'compass') { const first = !Object.keys(f).some(k => k.startsWith('cmp_')); f['cmp_' + st.map] = true; hold('compass', ['得到了這座迷宮的「羅盤」！'].concat(first ? ['地圖上會標出魔王房，還有還沒打開的寶箱藏在哪個房間（◆）。'] : [])); }
    if (e.item === 'bigkey') { const first = !Object.keys(f).some(k => k.startsWith('bk_')); f['bk_' + st.map] = true; hold('bigkey', ['得到了「大鑰匙」！'].concat(first ? ['可以打開這座迷宮深處的大門。'] : [])); } // 用法只說明一次
    if (ITEMS[e.item]) { const it = ITEMS[e.item]; giveItem(e.item); hold(it.icon, [`得到了「${it.name}」！`, it.desc, '按 {esc} 打開選單，在「道具」裡可以切換要裝備的道具。']); }
  }
  // ── 迷宮的門 ──
  // 面前是上鎖的門：有鑰匙就打開（小鑰匙用掉一把；大鑰匙不會用掉）。quiet：走路撞到門時，提示訊息不要一直重複
  function tryDoor(quiet) {
    const p = st.p, D = DIRS[p.dir], tx = Math.floor((p.x + D[0] * 10) / T), ty = Math.floor((p.y - 4 + D[1] * 10) / T), c = tileAt(tx, ty), f = st.flags, kk = 'keys_' + st.map;
    if (c !== 'n' && c !== 'N') return false;
    if (c === 'n' && (f[kk] || 0) > 0) { f[kk]--; openDoor(tx, ty, c); }
    else if (c === 'N' && f['bk_' + st.map]) openDoor(tx, ty, c);
    else { const msg = c === 'n' ? '門上了鎖，需要一把小鑰匙。' : '好氣派的大門……要用「大鑰匙」才打得開。'; if (!quiet || !st.toast || st.toast.s !== msg) toast(msg); if (!quiet) sfx(120, 0.08); }
    return true;
  }
  function openDoor(tx, ty, c) {
    const todo = [[tx, ty]];
    while (todo.length) { // 把相連的同一扇門（寬兩格）一起打開
      const [x, y] = todo.pop(); if (tileAt(x, y) !== c) continue;
      st.grid[y][x] = 'k'; st.flags['dr_' + st.map + '_' + x + '_' + y] = true; fx_(x * T + 8, y * T + 10, 'puff');
      todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    sfx(1200, 0.05, 'square', 0.04); setTimeout(() => sfx(900, 0.06, 'square', 0.04), 70); setTimeout(() => sfx(180, 0.35, 'sawtooth', 0.04, -60), 150);
    toast(c === 'N' ? '大門緩緩打開了……' : '門打開了！');
  }
  // ── 罐子：藍罐一打就破（可能掉東西，有的藏著鑰匙），灰罐打不破 ──
  function breakPot(o) {
    if (o.grey) { if (!o.tink || st.t - o.tink > 0.3) { o.tink = st.t; sfx(1500, 0.04, 'square', 0.03, -400); fx_(o.x, o.y - 8, 'spark'); } return; }
    o.dead = true; fx_(o.x, o.y - 6, 'shard'); sfx(620, 0.07, 'square', 0.04, -450); setTimeout(() => sfx(360, 0.08, 'triangle', 0.035, -150), 50);
    if (o.key && !st.flags['pk_' + o.key]) st.ents.push({ type: 'pick', kind: 'key', x: o.x, y: o.y, life: 99999, t: 0, pid: 'pk_' + o.key });
    else if (o.give) st.ents.push({ type: 'pick', kind: o.give, x: o.x, y: o.y, life: 99999, t: 0 }); // 一定掉這個（例如熔岩池小島上的法力珠，免得法力用完回不去）
    else drop(o.x, o.y, false);
  }
  function hitPots(cx, cy, r, round) { for (const o of st.ents) if (o.pot && !o.dead && (round ? Math.hypot(o.x - cx, o.y - 7 - cy) < r : Math.abs(o.x - cx) < r && Math.abs(o.y - 7 - cy) < r)) breakPot(o); }
  function tryInteract() {
    const p = st.p, D = DIRS[p.dir], fx = p.x + D[0] * 14, fy = p.y - 4 + D[1] * 14;
    // 面前那格是水、熔岩、毒水溝、雲海缺口：隔著它碰不到對岸的東西（除非東西就在那一格上）
    const ftx = Math.floor(fx / T), fty = Math.floor(fy / T), fT = tiles[tileAt(ftx, fty)], gap = fT && (fT.water || fT.lava || fT.deep || fT.fall);
    // 主角和東西中間隔著牆、竹筍、柵欄、水溝之類的格子，或隔著別的擋路的東西（陶罐、石墩……）：碰不到（2026-12-26：以前伸手範圍有一格半，能隔著竹筍開寶箱）
    const blockedTo = o => {
      const ax = p.x, ay = p.y - 4, bx2 = o.x, by2 = o.y - 4, otx = Math.floor(bx2 / T), oty = Math.floor(by2 / T), ptx = Math.floor(ax / T), pty = Math.floor(ay / T);
      for (let i = 1; i < 8; i++) {
        const x = ax + (bx2 - ax) * i / 8, y = ay + (by2 - ay) * i / 8, tx = Math.floor(x / T), ty = Math.floor(y / T);
        if (!((tx === otx && ty === oty) || (tx === ptx && ty === pty))) { const c = tiles[tileAt(tx, ty)]; if (!c || c.solid || c.water || c.lava || c.deep || c.fall) return true; }
        if (st.ents.some(q => q !== o && q.solid && !q.hidden && !q.dead && !q.under && !q.enemy && Math.abs(q.x - x) < 6 && Math.abs(q.y - 4 - y) < 6)) return true;
      }
      return false;
    };
    for (const o of st.ents) {
      if (!o.solid || o.hidden || Math.abs(fx - o.x) > 11 || Math.abs(fy - (o.y - 4)) > 11) continue;
      if (gap && (Math.floor(o.x / T) !== ftx || Math.floor((o.y - 4) / T) !== fty)) continue;
      if (blockedTo(o)) continue;
      if (o.type === 'npc') { talkTo(o.id); return true; }
      if (o.type === 'sign') { say([o.text.join('\n'), ...(o.more || [])]); return true; }
      if (o.type === 'chest') { if (o.open) return false; openChest(o); return true; }
      if (o.type === 'cloudpad') { cloudFly(o); return true; }
      if (o.type === 'board') { openBoard(); return true; }
      if (o.type === 'spring') { drinkSpring(o); return true; }
      if (o.type === 'altar') { const n = shardCount(); say(['供奉雲來鎮寶物「鎮雲珠」的供台。', n >= 9 ? '九片碎片全都回來了，鎮雲珠完整地發著金光。' : `珠子上亮著的碎片：${n}／9。還少 ${9 - n} 片……`]); return true; }
    }
    const fc = tileAt(Math.floor(fx / T), Math.floor(fy / T));
    if (fc === 'c' || (fc && tiles[fc].counter)) { // 面前是櫃台：隔著櫃台也能跟後面的店員說話
      const gx = p.x + D[0] * 30, gy = p.y - 4 + D[1] * 30;
      for (const o of st.ents) if (o.type === 'npc' && Math.abs(gx - o.x) <= 11 && Math.abs(gy - (o.y - 4)) <= 11) { talkTo(o.id); return true; }
    }
    if (tryDoor(false)) return true;
    if (fc === 'X') {
      if (st.flags.token) { say(['令牌發出金光——石獅緩緩讓開了！'], () => { st.flags.gateOpen = true; for (let y = 0; y < st.mh; y++) for (let x = 0; x < st.mw; x++) if (st.grid[y][x] === 'X') { st.grid[y][x] = '_'; fx_(x * T + 8, y * T + 10, 'puff'); } sfx(196, 0.4, 'sawtooth', 0.05, -100); }); }
      else say(['石獅擋住了去路，瞪著你一動也不動。', '似乎需要土地公的令牌才能通過。']);
      return true;
    }
    return false;
  }

  // 登雲台：帶著筋斗雲站上去，駕雲飛上天外雲宮（雲海那邊的登雲台飛回雲來鎮）
  function cloudFly(o) {
    if (o.warp) { // 同一張地圖裡的登雲台（天外雲宮的島和島之間）：不用確認，直接飛過去
      [392, 523, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, 0.14, 'triangle', 0.04, 200), i * 90)); fx_(st.p.x, st.p.y - 4, 'puff');
      startFade(() => { warpTo(o.warp[0], o.warp[1], o.warp[2]); if (o.msg) toast(o.msg, 2.4); }); return;
    }
    if (o.to === 'skyway' && !st.flags.jindou) { say(['一座刻著雲紋的圓形石台，叫做「登雲台」。', '抬頭望去，只看得見一層又一層的雲……', '要是有什麼能駕雲飛上天的東西就好了。']); return; }
    say([o.to === 'skyway' ? '踏上登雲台，翻身一躍——筋斗雲托著你直上雲霄！' : '踏上登雲台，駕著筋斗雲回雲來鎮去。'], () => {
      [392, 523, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, 0.14, 'triangle', 0.04, 200), i * 90)); fx_(st.p.x, st.p.y - 4, 'puff');
      startFade(() => { loadMap(o.to, o.tx, o.ty, o.dir); autoSave(); });
    });
  }

  // ───────────── 戰鬥 ─────────────
  function fx_(x, y, kind, life) { st.ents.push({ type: 'fx', kind, x, y, t: 0, life: life || 0.45 }); }
  // 打擊的碎片：顏色直接從那隻妖怪的圖上取樣
  function chips(e, n, sp, up) {
    let cols = e.cols; if (!cols) { const im = e.im0, d = im && im.getContext && im.width > 8 ? G.paintRaw(im).data : null; cols = []; for (let i = 0; d && i < 400 && cols.length < 8; i++) { const q = (Math.random() * d.length / 4 | 0) * 4, l = d[q] + d[q + 1] + d[q + 2]; if (d[q + 3] > 200 && l > 150) cols.push(`rgb(${d[q]},${d[q + 1]},${d[q + 2]})`); } if (!cols.length) cols = ['#d8d8e8', '#8a8aa8']; e.cols = cols; }
    const parts = Array.from({ length: n }, () => { const a = Math.random() * 6.283, v = (0.4 + Math.random() * 0.8) * sp; return { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, vz: 45 + Math.random() * up, r: 0.8 + Math.random() * 1.6, c: cols[Math.random() * cols.length | 0] }; });
    st.ents.push({ type: 'fx', kind: 'chips', x: e.x, y: e.y, t: 0, life: 0.75, parts });
  }
  function hitFx(e, big) { st.ents.push({ type: 'fx', kind: 'hitspark', x: e.x, y: e.y - (e.boss ? 20 : 9), t: 0, life: 0.2, a: Math.random() }); chips(e, big ? 16 : 6, big ? 75 : 45, big ? 130 : 90); if (big) fx_(e.x, e.y - 9, 'hitring', 0.45); }
  function drop(x, y, rich) {
    const r = Math.random(); let kind = null;
    // 錢：打倒妖怪、打破陶罐都只有 5% 掉錢，免得刷錢太容易
    // 回血（2026-12-25 改成小紅水、大紅水）：打倒妖怪 小紅水（半顆心）14%、大紅水（一顆心）8%；陶罐、割草 小紅水 10%、大紅水 5%
    //   平均回的血跟原本（只掉紅心：妖怪 15%、陶罐 10%）差不多，但比較常掉、每次回得少
    // 法力珠：打倒妖怪 10%、陶罐 6%
    if (rich) kind = r < 0.05 ? 'coin' : r < 0.19 ? 'hsmall' : r < 0.27 ? 'hpick' : r < 0.37 ? 'orb' : null;
    else kind = r < 0.05 ? 'coin' : r < 0.15 ? 'hsmall' : r < 0.2 ? 'hpick' : r < 0.26 ? 'orb' : null;
    if (kind) st.ents.push({ type: 'pick', kind, x, y, life: 8, t: 0 });
  }
  // src：打中的是什麼（投射物的 kind，例如 'bolt' 是水龍珠的水彈）
  // 提線木偶：往遠離攻擊的方向（正後方或斜後方）被絲線拉開 22 點；後面是牆、房間邊或別的東西擋著就躲不開
  function marDodge(e, fx, fy) {
    const a0 = Math.atan2(e.y - fy, e.x - fx), b = e.bounds, free = (x, y) => !(b && (x < b[0] || x > b[2] || y < b[1] || y > b[3])) && canStand(e, x, y);
    for (const da of [0, 0.7, -0.7]) {
      const c = Math.cos(a0 + da), s = Math.sin(a0 + da);
      if (![8, 15, 22].every(r => free(e.x + c * r, e.y + s * r))) continue;
      e.state = 'yank'; e.st = 0; e.x0 = e.x; e.y0 = e.y; e.tx = e.x + c * 22; e.ty = e.y + s * 22; sfx(900, 0.08, 'triangle', 0.03, 600);
      if (!st.flags.mrhint) { st.flags.mrhint = true; toast('絲線一拉，提線木偶就躲開了……把它逼到牆邊、牆角再打！', 2.8); }
      else if (st.p.items.includes('ring') && !st.flags.mrhint2) { st.flags.mrhint2 = true; toast('用乾坤圈打斷它頭上的絲線！', 2.4); }
      return true;
    }
    return false;
  }
  // 天狗被長明燈照到：把吞下去的光吐出來（一顆小太陽飄在半空，房間亮回來），頭昏一下就逃開；這時打得到。過一陣子會跑回去把光吞回去
  // 捧鏡仙童：(x, y) 在不在鏡子正前方（腳底高度算）
  function mbFront(e, x, y) { const D = DIRS[e.dir], vx = x - e.x, vy = y - e.y, d = Math.hypot(vx, vy); return d > 2 && (D[0] * vx + D[1] * vy) / d > 0.5; }
  function mbTink(e) { const D = DIRS[e.dir]; if (!e.tink || st.t - e.tink > 0.2) { e.tink = st.t; fx_(e.x + D[0] * 8, e.y - 10 + D[1] * 4, 'spark'); sfx(1800, 0.06, 'triangle', 0.035, -600); } e.rf = 0.25; }
  function mbReflect(e, s) { // 子彈打到鏡面：原路彈回去，變成會打到主角的子彈
    s.friendly = false; s.vx = -s.vx; s.vy = -s.vy; if (s.dir != null) s.dir ^= 1; s.life = Math.max(s.life, 1.5); s.x += s.vx * 0.05; s.y += s.vy * 0.05; mbTink(e);
    if (!st.flags.mbhint2) { st.flags.mbhint2 = true; toast('銅鏡把攻擊原路反彈回來了！', 2.4); }
  }
  function tgSpit(e) {
    e.shade = false; e.state = 'spit'; e.st = 0; e.dazed = true; e.orb = { x: e.x + e.face * 10, y: e.y + 2, t: 0 };
    fx_(e.orb.x, e.orb.y - 16, 'flare'); sfx(1200, 0.4, 'triangle', 0.04, -500);
    if (!st.flags.tghint3) { st.flags.tghint3 = true; toast('天狗把光吐出來了！趁現在打牠！', 2.6); }
  }
  function marSlump(e) { // 絲線被乾坤圈打斷：癱在地上（碰到不會受傷、打得到），過一陣子絲線又垂下來把它拉起來
    e.state = 'slump'; e.st = 0; e.dazed = true; fx_(e.x, e.y - 24, 'spark'); sfx(320, 0.3, 'sawtooth', 0.03, -220);
    if (!st.flags.mrhint3) { st.flags.mrhint3 = true; toast('絲線斷了！提線木偶癱在地上，快打！', 2.4); }
  }
  function damage(e, n, fromX, fromY, src) {
    if (e.corpse) { if (src === 'flame' || src === 'bomb' || src === 'flare') zombieBurn(e); return; } // 倒在地上的殭屍：只有火（或爆炸、強光）燒得掉
    if (e.type === 'turret' && !e.up) return;
    if (e.boss && e.kind === 'general' && e.shade && !e.dying) { bossTink(e); return; } // 殭屍將軍躲在黑暗裡：打不到
    if (e.type === 'mistghost' && e.mist && (src === 'mirror' || src === 'flare')) mistReveal(e); // 照妖鏡、長明燈的光：把藏在霧裡的霧鬼照出來
    if (e.type === 'stormlet' && src === 'thunder') return; // 雷雲崽不怕雷（自己劈的雷打不到自己）
    if (e.flash > 0 || e.under || e.dying || e.mist) return; // mist：雲獸化成雲霧的時候打不到
    if (e.fake) { mirageVanish(e); return; } // 蜃影的分身（還有幻天魔君的分身）：一打就散掉
    if (e.type === 'mirrorboy' && src !== 'bomb' && src !== 'thunder' && fromX != null && mbFront(e, fromX, fromY)) { // 捧鏡仙童：正面打來的攻擊被銅鏡擋掉（炸彈、雷擋不住）
      mbTink(e); if (!st.flags.mbhint) { st.flags.mbhint = true; toast('銅鏡擋住了攻擊！繞到仙童的側面或背後打！', 2.6); }
      return;
    }
    if (e.type === 'tiangou' && e.shade) { // 吞了光的天狗是一團黑影：刀棍穿過去
      if (!e.tink || st.t - e.tink > 0.3) { e.tink = st.t; fx_(e.x, e.y - 10, 'smoke', 0.35); sfx(160, 0.12, 'sine', 0.03, -60); }
      if (!st.flags.tghint2) { st.flags.tghint2 = true; toast(st.p.items.includes('lamp') ? '天狗躲在黑暗裡，打不到……用長明燈照牠！' : '天狗躲在黑暗裡，打不到……', 2.8); }
      return;
    }
    if (e.type === 'marionette' && e.state !== 'slump' && e.state !== 'rise') { // 提線木偶：乾坤圈打斷絲線就癱下來；其他攻擊都會被絲線一拉躲開，除非背後是牆（或被凍住）
      if (src === 'ring') { marSlump(e); return; }
      if (e.state === 'yank' || (!(e.ice > 0) && marDodge(e, fromX == null ? st.p.x : fromX, fromY == null ? st.p.y : fromY))) return;
    }
    if (e.type === 'tsoldier' && src !== 'bomb' && src !== 'thunder' && (fromX - e.x) * e.face > 2 && Math.abs(fromY - e.y) < 16) { // 天兵：金盾擋得住正面的攻擊（炸彈、雷擋不住）
      if (!e.tink || st.t - e.tink > 0.25) { e.tink = st.t; fx_(e.x + e.face * 8, e.y - 10, 'spark'); sfx(1500, 0.05, 'square', 0.03, -400); }
      if (!st.flags.tshint) { st.flags.tshint = true; toast('天兵的金盾擋住了攻擊！繞到旁邊或背後打！', 2.6); }
      return;
    }
    if (e.boss && e.kind === 'demon') { if (!demonGuard(e, src)) return; const floor = e.phase === 1 ? 20 : e.phase === 2 ? 10 : 0; n = Math.min(n, e.hp - floor); if (n <= 0) return; } // 幻天魔君：破了法術、跌到地上時才打得痛（每一階段打到底就先停住，換下一招）
    if (e.type === 'scorpion' && e.state !== 'flip' && src !== 'bomb' && src !== 'flame' && (fromX - e.x) * e.face > 2 && Math.abs(fromY - e.y) < 14) { // 沙蠍：正面的大螯擋得住攻擊
      if (!e.tink || st.t - e.tink > 0.25) { e.tink = st.t; fx_(e.x + e.face * 10, e.y - 8, 'spark'); sfx(1500, 0.05, 'square', 0.03, -400); }
      if (!st.flags.schint) { st.flags.schint = true; toast('沙蠍的大螯擋住了攻擊！從側面或背後打！', 2.6); }
      return;
    }
    if (e.type === 'guard' && !e.cracked) { guardHit(e, src); return; } // 石像兵：石殼裂開之前打不動
    if (e.boss && e.kind === 'mecha' && e.state !== 'prone') { if (src === 'ring') mechaJam(e); else bossTink(e); return; } // 木甲將軍：被乾坤圈卡住、往前撲倒、背上的動力核心露出來時才打得痛
    if (e.boss && e.kind === 'toad' && e.state !== 'stun') { if (src === 'pureShot') toadDouse(e); else bossTink(e); return; } // 蟾蜍王：張大嘴巴時被淨水灌進喉嚨、嗆得翻倒時才打得痛
    if (e.boss && e.kind === 'drum' && e.state !== 'stun') { bossTink(e); return; } // 雷鼓獸：被雷打中背上的鼓、全身發麻時才打得痛
    if (e.boss && e.kind === 'queen' && e.state !== 'stun') { bossTink(e); return; } // 沙蠍女王：被芭蕉扇吹翻、肚子朝天時才打得痛
    if (e.boss && e.kind === 'catfish' && e.state !== 'stun') { bossTink(e); return; } // 鯰魚大王：只有被炸暈在岸上時打得痛
    if (e.boss && e.kind === 'crow' && e.state !== 'stun') { if (src === 'bolt') crowDouse(e); else bossTink(e); return; } // 火鴉王：水彈把火澆熄，掉到地上暈倒時才打得痛
    if (e.boss && e.kind === 'wolf' && e.armor) { if (src === 'flame') wolfMelt(e); else bossTink(e); return; } // 霜狼：冰甲被火融掉之後才打得痛
    if (e.boss && e.kind === 'wolf' && src === 'flame') { e.melt = Math.max(e.melt, 3); if (e.state === 'refreeze') { wolfGo(e, 'prowl'); fx_(e.x, e.y - 18, 'steam'); toast('冰甲又被融掉了！', 1.6); } } // 冰甲沒了還用火燒：晚一點才重新結冰
    if (src === 'flame' && (e.cold || e.undead)) n *= 2; if (src === 'iceShot' && e.hot) n = 3; // 怕火的雪地妖怪和殭屍骷髏、怕冰的火系妖怪
    if (src === 'iceShot' && !e.boss) { e.ice = 2.5; e.kt = 0; }                     // 寒冰珠：把妖怪凍住一下
    if (src === 'ring' && e.mech && !e.boss) { e.jam = 2.5; e.kt = 0; fx_(e.x, e.y - 10, 'spark'); } // 乾坤圈：機關做的妖怪被卡住一下
    if (src === 'pureShot' && e.poison) n = 3;                                        // 淨瓶的淨水：毒系的妖怪特別怕
    e.hp -= n; e.flash = e.boss ? 0.35 : 0.2; if (e.boss) fx_(e.x, e.y - 22, 'spark'); hitFx(e, e.hp <= 0 && !e.boss); sfx(220, 0.06, 'square', 0.05, 200); hitStop(e.boss ? 0.07 : 0.045); // 打中的瞬間畫面停一下，打擊才有份量
    if (e.boss) { if (e.hp <= 0) bossDown(e); return; }
    if (e.type === 'mirage') mirageHurt(e);
    if (!e.fixed) { const a = Math.atan2(e.y - fromY, e.x - fromX), kb = n >= 2 ? 190 : 130; e.kvx = Math.cos(a) * kb; e.kvy = Math.sin(a) * kb; e.kt = 0.12; } // 集氣斬這類重擊打得比較遠
    if (e.hp <= 0 && e.type === 'mud' && src !== 'pureShot') { drop(e.x, e.y, false); mudSplit(e); return; } // 泥怪被打散：分成兩團小泥怪（被淨水淨化掉就不會）
    if (e.hp <= 0 && e.type === 'zombie' && !e.revived && src !== 'flame') { // 殭屍第一次被打倒：倒在地上，過一陣子會再爬起來
      e.hp = 0; e.corpse = true; e.state = 'down'; e.st = 0; e.downT = 3.5; e.dash = 0; e.wind = 0; fx_(e.x, e.y - 6, 'puff'); sfx(110, 0.25, 'sawtooth', 0.04, -50);
      if (!st.flags.zhint) { st.flags.zhint = true; toast('殭屍倒下了……好像還會爬起來！用火燒掉牠！', 2.8); }
      return;
    }
    if (e.hp <= 0 && src === 'flame' && e.type === 'zombie') { zombieBurn(e); return; }
    if (e.hp <= 0) { e.dead = true; countKill(e); fx_(e.x, e.y - 10, 'bloom', 0.7); drop(e.x, e.y, true); sfx(140, 0.2, 'sawtooth', 0.05, -80); hitStop(0.08); st.quake = Math.max(st.quake || 0, 0.08); }
  }
  // ── 木閂門：只有站在門閂那一邊（from）撞上去才拉得開；打開後記在 flags，之後就是一條捷徑 ──
  function tryGate(p, dx, dy) {
    const g = st.ents.find(o => o.type === 'bargate' && !o.dead && (dx ? Math.abs(o.y - p.y) < 9 && (o.x - p.x) * dx > 0 && (o.x - p.x) * dx < 16 : Math.abs(o.x - p.x) < 9 && (o.y - p.y) * dy > 0 && (o.y - p.y) * dy < 14));
    if (!g) return false;
    const ok = g.from === 'n' ? dy > 0 : g.from === 's' ? dy < 0 : g.from === 'w' ? dx > 0 : dx < 0;
    if (ok) {
      g.dead = true; st.flags[g.gid] = true; fx_(g.x, g.y - 10, 'puff'); fx_(g.x, g.y - 4, 'rubble');
      sfx(300, 0.08, 'square', 0.04, -100); setTimeout(() => sfx(160, 0.3, 'sawtooth', 0.04, -60), 120);
      toast(g.msg || '拉開門閂，門打開了！以後走這裡就近多了。', 2.6);
    } else { const msg = '門從另一邊閂住了，這邊打不開。'; if (!st.toast || st.toast.s !== msg) { toast(msg, 2); sfx(120, 0.08); } }
    return true;
  }
  // ── 推石墩：正對著石墩推 0.3 秒，石墩往前滑一格（前面是牆、水、流沙、別的東西，或會推出房間，就推不動）──
  function pushBlock(p, dx, dy, dt) {
    const far = tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T)) === '7' ? 19 : 0; // 站在鏡冰上（對齊格子）：石墩在隔壁格就推得到
    const b = st.ents.find(o => o.type === 'block' && (dx ? Math.abs(o.y - p.y) < 7 && (o.x - p.x) * dx > 0 && (o.x - p.x) * dx < (far || 15) : Math.abs(o.x - p.x) < 7 && (o.y - p.y) * dy > 0 && (o.y - p.y) * dy < (far || 12)));
    if (!b) { p.pushT = 0; return false; }
    p.pushAt = st.t; // 畫推東西的動作用
    if (b.mv) return true;
    if (st.flags[b.bid]) { p.pushT = 0; return true; } // 機關解開後，石墩就固定在踩板上
    p.pushT = (p.pushT || 0) + dt; if (p.pushT < 0.3) return true; p.pushT = 0;
    const tx = Math.floor(b.x / T) + dx, ty = Math.floor(b.y / T) + dy;
    if (!blockFree(b, tx, ty)) { if (!b.bump || st.t - b.bump > 0.6) { b.bump = st.t; sfx(110, 0.06, 'square', 0.03); } return true; }
    if (b.key && !b.keyOut && !st.flags['pk_' + b.key]) { b.keyOut = true; st.ents.push({ type: 'pick', kind: 'key', x: b.x, y: b.y - 4, life: 99999, t: 0, pid: 'pk_' + b.key }); fx_(b.x, b.y - 6, 'spark'); toast('棺材底下壓著一把小鑰匙！', 2.2); } // 推開石棺：底下藏的小鑰匙露出來
    b.mv = { x0: b.x, y0: b.y, x1: tx * T + 8, y1: ty * T + 14, t: 0, dx, dy }; sfx(70, 0.3, 'sawtooth', 0.035, 30); fx_(b.x - dx * 8, b.y - 2, 'puff');
    if (!st.flags.blkhint) { st.flags.blkhint = true; toast('石墩推得動！推錯了就走出房間再回來，石墩會回到原位。', 3); }
    return true;
  }
  function blockFree(b, tx, ty) {
    const c = tileAt(tx, ty), X = tx * T + 8, Y = ty * T + 14;
    if (!c || tiles[c].solid || tiles[c].lava || tiles[c].tide || tiles[c].cool || tiles[c].quick || tiles[c].poison || tiles[c].deep || tiles[c].fall || tiles[c].phase || tiles[c].flow || 'uS'.includes(c)) return false;
    if (dun()) { const r = roomAt(b.x, b.y), lx = tx - r.rx * RW, ly = ty - r.ry * RH; if (lx < 1 || lx > RW - 2 || ly < 2 || ly > RH - 2) return false; } // 不能推到門口或推出房間
    for (const o of st.ents) if (o !== b && !o.dead && !o.hidden && (o.solid || o.enemy) && !o.under && !o.ghost && Math.abs(o.x - X) < 12 && Math.abs(o.y - Y) < 12) return false;
    if (st.p && Math.abs(st.p.x - X) < 12 && Math.abs(st.p.y - Y) < 12) return false; // 不會撞進主角站的那一格
    return true;
  }
  // ── 踩板：綠玉踩板踩一下就卡住；紅銅重踩板要一直有東西壓著（主角站著或石墩壓著）──
  //   地圖的 plates：[{ need: [[x, y], ...], set: [[x, y, 圖塊], ...], msg }]，同一組的踩板全部壓住 → 打開石閘門（set）、出現寶箱（寶箱的 plates: 組號）
  //   重踩板只靠主角站著時，石閘門只會暫時打開（一離開就關上）；用石墩壓住才算解開（記在 flags）
  function plateLoad(pl) {
    for (const b of st.ents) if (b.type === 'block' && !b.mv && Math.abs(b.x - pl.x) < 6 && Math.abs(b.y - pl.y) < 6) return 'block';
    const p = st.p; if (!p.air && !p.leap && Math.abs(p.x - pl.x) < 8 && Math.abs(p.y - pl.y) < 8) return 'p';
    return null;
  }
  function updatePlates() {
    const d = G.maps[st.map], p = st.p; st.plOpen = st.plOpen || {};
    for (const pl of st.ents) { if (pl.type !== 'plate' || pl.lock) continue; const w = plateLoad(pl), was = pl.down; pl.w = w; pl.down = pl.heavy ? !!w : (pl.down || !!w); if (pl.down && !was) sfx(170, 0.1, 'square', 0.045, -60); else if (!pl.down && was) sfx(260, 0.06, 'square', 0.03, 80); }
    d.plates.forEach((g, i) => {
      const key = 'pl_' + st.map + i, ps = g.need.map(([x, y]) => st.ents.find(o => o.type === 'plate' && o.tx === x && o.ty === y));
      if (st.flags[key]) { for (const o of ps) if (o) { o.down = true; o.lock = true; } return; }
      const all = ps.every(o => o && o.down), set = g.set || [];
      if (all && ps.every(o => !o.heavy || o.w === 'block')) { // 解開了：石閘門打開、寶箱出現，石墩留在原地（記在 flags）
        st.flags[key] = true; st.plOpen[i] = false; for (const o of ps) { o.lock = true; o.down = true; }
        const rk = rkey(roomAt(ps[0].x, ps[0].y)); for (const b of st.ents) if (b.type === 'block' && rkey(roomAt(b.x, b.y)) === rk) st.flags[b.bid] = [Math.floor(b.x / T), Math.floor(b.y / T)];
        for (const [x, y, c] of set) { st.grid[y][x] = c; fx_(x * T + 8, y * T + 8, 'puff'); }
        let chest = false; for (const e of st.ents) if (e.type === 'chest' && e.hidden && e.plates === i) { e.hidden = false; chest = true; fx_(e.x, e.y - 8, 'puff'); fx_(e.x, e.y - 8, 'spark'); }
        [523, 659, 784, 1047].forEach((n, j) => setTimeout(() => sfx(n, j === 3 ? 0.3 : 0.1, 'triangle', 0.045), 150 + j * 110));
        toast(g.msg || (chest ? '喀啦一聲，寶箱出現了！' : '喀啦一聲，石閘門打開了！'), 2.4); if (set.length) st.quake = Math.max(st.quake || 0, 0.12);
        return;
      }
      if (all && !st.plOpen[i] && set.length) { // 只靠主角踩著重踩板：門暫時打開
        st.plOpen[i] = true; for (const [x, y, c] of set) st.grid[y][x] = c; sfx(150, 0.3, 'square', 0.04, 80);
        if (!st.flags.plhint) { st.flags.plhint = true; toast('石閘門打開了……可是一離開紅色的重踩板，門就會關上。找個重物壓住吧！', 3.2); }
      } else if (!all && st.plOpen[i]) {
        if (set.some(([x, y]) => Math.abs(p.x - (x * T + 8)) < 14 && Math.abs(p.y - 4 - (y * T + 8)) < 14)) return; // 主角站在門口：等走開再關
        st.plOpen[i] = false; for (const [x, y] of set) st.grid[y][x] = d.base[y][x]; sfx(90, 0.3, 'square', 0.05, -30); st.quake = Math.max(st.quake || 0, 0.08);
      }
    });
  }
  // 霧鬼被照出來或被大風吹出來：現形、愣在原地一下（打得到）
  function mistReveal(e) { e.state = 'tired'; e.st = -0.6; e.mist = false; e.vis = 1; fx_(e.x, e.y - 12, 'puff'); }
  function hitStop(t) { st.hitstop = Math.max(st.hitstop || 0, t); }
  // 殭屍被火燒掉：化成一團火，不會再爬起來
  // 石像兵被雷劈中、或被霹靂彈炸到：石殼裂開（之後打得動）；其他攻擊只會「鏘」一聲
  function guardHit(e, src) {
    if (src === 'thunder' || src === 'bomb') {
      e.cracked = true; e.flash = 0.2; if (e.state === 'statue') { e.state = 'walk'; e.st = 0; } fx_(e.x, e.y - 14, 'rubble'); fx_(e.x, e.y - 8, 'puff'); sfx(140, 0.3, 'square', 0.045, -60);
      if (!st.flags.gdhint2) { st.flags.gdhint2 = true; toast('石像兵的石殼裂開了！現在打得動了！', 2.4); }
      return;
    }
    if (!e.tink || st.t - e.tink > 0.25) { e.tink = st.t; fx_(e.x, e.y - 14, 'spark'); sfx(1500, 0.05, 'square', 0.03, -400); }
    if (!st.flags.gdhint) { st.flags.gdhint = true; toast('石像兵硬得像石頭，打不動！（被雷劈一下，或炸一下……？）', 2.8); }
  }
  function countKill(e) { if (!e.enemy || e.boss || e.fake) return; const k = st.flags.kills || (st.flags.kills = {}); k[e.type] = (k[e.type] || 0) + 1; }
  function zombieBurn(e) { e.dead = true; countKill(e); fx_(e.x, e.y - 4, 'burn'); fx_(e.x, e.y - 8, 'puff'); drop(e.x, e.y, true); sfx(240, 0.4, 'sawtooth', 0.045, -150); }
  // ── 蜃影：主角靠近時分出兩個分身（一打就散、吐的沙彈也是假的），三個一起繞著主角轉 ──
  // 打中真身：真身和一個分身互換位置（又分不清了）；真身被打倒，分身跟著散掉。照妖鏡一照，分身全部散掉
  function mirageVanish(e) { e.dead = true; fx_(e.x, e.y - 10, 'shimmer'); sfx(1500, 0.25, 'sine', 0.025, -900); }
  function mirageHurt(e) {
    const fakes = st.ents.filter(o => o.fake && o.owner === e && !o.dead);
    if (e.hp <= 0) { fakes.forEach(mirageVanish); e.split = false; return; }
    if (!fakes.length) return;
    const f = fakes[Math.floor(Math.random() * fakes.length)];
    [e.x, f.x] = [f.x, e.x]; [e.y, f.y] = [f.y, e.y]; [e.slot, f.slot] = [f.slot, e.slot]; e.kt = 0; fx_(e.x, e.y - 10, 'shimmer'); fx_(f.x, f.y - 10, 'shimmer');
  }
  function mirageSplit(e) {
    e.split = true; e.slot = 0; fx_(e.x, e.y - 10, 'shimmer'); sfx(900, 0.4, 'sine', 0.03, 500);
    for (const s of [1, 2]) st.ents.push({ type: 'mirage', fake: true, owner: e, slot: s, x: e.x, y: e.y, hp: 1, enemy: true, ghost: true, flash: 0, kt: 0, kvx: 0, kvy: 0, t: Math.random() * 3, cd: 1 + s * 0.5, room: e.room, bounds: e.bounds });
    if (!st.flags.mzhint) { st.flags.mzhint = true; toast('蜃影分出了好幾個身影！只有一個是真的……', 2.6); }
  }
  function updateMirage(e, dt, dist, dx, dy, add) {
    const p = st.p, own = e.fake ? e.owner : e;
    if (e.fake && (!own || own.dead || !own.split)) { mirageVanish(e); return; }
    if (!e.fake && e.split && (dist > 190 || p.cloak > 0)) { e.split = false; st.ents.forEach(o => { if (o.fake && o.owner === e && !o.dead) mirageVanish(o); }); } // 主角走遠（或看不見主角）：分身散掉
    if (!e.split && !e.fake) { // 還沒分身：慢慢飄
      e.wt = (e.wt || 0) - dt; if (e.wt <= 0) { const a = Math.random() * 6.283; e.wx = Math.cos(a) * 14; e.wy = Math.sin(a) * 14; e.wt = 1.5 + Math.random() * 2; } move(e, e.wx * dt, e.wy * dt);
      if (dist < 110) mirageSplit(e);
      return;
    }
    if (!e.fake) e.ang = (e.ang || 0) + 0.7 * dt;
    const a = own.ang + e.slot * 2.094, gx = p.x + Math.cos(a) * 58 - e.x, gy = p.y - 4 + Math.sin(a) * 40 - e.y, gd = Math.hypot(gx, gy);
    if (gd > 1) { const s = Math.min(gd, 70 * dt); move(e, gx / gd * s, gy / gd * s); }
    e.cd -= dt;
    if (e.cd <= 0 && dist < 200) { e.cd = 2.2 + Math.random() * 0.8; const d = Math.hypot(dx, dy) || 1, s = 80 / d; add.push({ type: 'shot', kind: 'sandbolt', fake: e.fake, x: e.x, y: e.y - 12, vx: dx * s, vy: (dy + 5) * s, life: 2.6, t: 0 }); sfx(600, 0.12, 'sine', 0.02, -300); }
  }
  function cutAt(px, py) {
    const tx = Math.floor(px / T), ty = Math.floor(py / T), c = tileAt(tx, ty);
    if (isSw(tx, ty)) { hitSwitch(tx, ty); return; } // 機關開關：刀棍打得到的話也打得開（通常放在隔著水、熔岩的地方，要用伸縮棍或乾坤圈）
    if (c === '%') { if (!(st.bladeT > st.t)) { st.bladeT = st.t + 0.3; fx_(px, py, 'spark'); sfx(1500, 0.05, 'square', 0.03, -400); if (!st.flags.bladehint) { st.flags.bladehint = true; toast('刀輪轉個不停，刀棍一伸進去就被彈開了！', 2.4); } } return; } // 刀輪閘：刀棍打不動（乾坤圈卡得住）
    if (!c || !tiles[c].cut) return;
    const hid = (G.maps[st.map].hidden || []), i = hid.findIndex(h => h.x === tx && h.y === ty);
    if (i >= 0) { st.grid[ty][tx] = hid[i].to; st.flags['hid_' + st.map + i] = true; sfx(523, 0.1); setTimeout(() => sfx(659, 0.1), 90); setTimeout(() => sfx(784, 0.2), 180); st.toast = { s: '發現了隱藏的樓梯！', t: 2.2 }; }
    else if (tiles[c].shoot) { st.grid[ty][tx] = '2'; (st.regrow = st.regrow || []).push({ x: tx, y: ty, t: st.t + 9 }); if (Math.random() < 0.5) drop(tx * T + 8, ty * T + 12, false); } // 竹筍：割掉剩切口，9 秒後長回來
    else { st.grid[ty][tx] = 's'; drop(tx * T + 8, ty * T + 12, false); }
    fx_(tx * T + 8, ty * T + 8, 'leaf'); sfx(900, 0.05, 'triangle', 0.03, -500);
  }
  // ── 揮擊撿道具：武器揮到的掉落物（錢、愛心、法力珠、鑰匙等）飛到主角身上，下一幀照常撿起來。只算近身揮擊，月牙、光點這類遠距的不算 ──
  function swingPick(cx, cy, r, round) {
    const p = st.p;
    for (const o of st.ents) if (o.type === 'pick' && !o.dead && (round ? Math.hypot(o.x - cx, o.y - 4 - cy) < r : Math.abs(o.x - cx) < r && Math.abs(o.y - 4 - cy) < r)) {
      if (Math.abs(o.x - p.x) < 10 && Math.abs(o.y - (p.y - 4)) < 12) continue; // 本來就碰得到
      fx_(o.x, o.y - 4, 'shimmer', 0.3); o.x = p.x; o.y = p.y - 4;
    }
  }
  // ── 武器擋格：揮擊中（攻擊後約 0.16 秒）或集氣時伸在前方的武器，擋得下正面來的子彈，撞上來的妖怪會被頂回去 ──
  function guardPos() {
    const p = st.p, swing = p.atk > 0.14, hold = p.chg && p.atk <= 0 && p.charge > 0.12;
    if ((!swing && !hold) || p.whirl > 0 || p.pole || p.leap || p.dash || p.kt > 0) return null;
    const D = DIRS[p.dir], f = swing ? 13 : p.hero === 0 ? 17 : 11; // 集氣時：悟空的棍子伸得比較長，小龍女的劍在手前
    return { x: p.x + D[0] * f, y: p.y - 7 + D[1] * f, r: swing ? 13 : 7, D, tip: swing ? 15 : f };
  }
  const inFront = (g, x, y) => (x - st.p.x) * g.D[0] + (y - (st.p.y - 7)) * g.D[1] > 2;
  function clink(x, y) { fx_(x, y, 'clink', 0.25); hitStop(0.03); sfx(1900, 0.05, 'square', 0.03, -900); setTimeout(() => sfx(2700, 0.05, 'triangle', 0.025), 30); }
  function guardShot(e) { // 子彈飛到武器上：打散
    const g = guardPos(); if (!g || e.fake || Math.hypot(e.x - g.x, e.y - g.y) > g.r + 2 || !inFront(g, e.x, e.y)) return false;
    const p = st.p, d = Math.min(g.tip, Math.abs(e.x - p.x) + Math.abs(e.y - (p.y - 7))); // 火花冒在武器上（子彈打到的那一點）
    e.dead = true; fx_(e.x, e.y, 'puff'); clink(p.x + g.D[0] * d, p.y - 7 + g.D[1] * d); if (e.bub) toadPuddle(e.x - e.vx * 0.05, e.y - e.vy * 0.05 + 7);
    return true;
  }
  function guardBody(e) { // 妖怪撞上武器：頂回去（不扣血），這一下也不會撞到主角
    const g = guardPos(); if (!g || e.boss || !inFront(g, e.x, e.y - 6) || !reach(e, g.x, g.y, g.r - 3)) return false;
    if (!(e.blockT > st.t) && !(e.flash > 0)) { // 剛被這一下打中的妖怪已經在往後退，不再多冒火花
      e.blockT = st.t + 0.25; const mx = (g.x + e.x) / 2, my = (g.y + e.y - 6) / 2; clink(mx, my);
      if (!e.fixed) { e.kvx = g.D[0] * 160; e.kvy = g.D[1] * 160; e.kt = 0.14; }
    }
    return true;
  }
  function attack() {
    const p = st.p, D = DIRS[p.dir], cx = p.x + D[0] * 13, cy = p.y - 7 + D[1] * 13;
    p.atk = 0.3; sfx(700, 0.07, 'triangle', 0.04, -400);
    for (const e of st.ents) if (e.enemy && reach(e, cx, cy, 13)) damage(e, 1, p.x, p.y);
    for (const [ox, oy] of [[0, 0], [-7, -7], [7, -7], [-7, 7], [7, 7]]) cutAt(cx + ox, cy + oy);
    hitPots(cx, cy, 13);
    swingPick(cx, cy, 13);
    p.chg = true; p.charge = 0; p.chargeK = 0; // 攻擊鍵按著不放就開始集氣
    // 飛行月牙（悟空）／光點（小龍女）：狀態列的燈籠一亮著（體力上限 7 顆心以上、血最多少 1 顆心）時，揮擊會往前射出一道，撞牆才消失；畫面上最多同時 2 道
    if (lampOn(p, 0) && st.ents.filter(e => e.kind === 'crescent' && !e.dead).length < 2) {
      st.ents.push({ type: 'shot', kind: 'crescent', hero: p.hero, friendly: true, dmg: 1, dir: p.dir, x: p.x + D[0] * 10, y: p.y - 7 + D[1] * 10, vx: D[0] * 230, vy: D[1] * 230, life: 1.6, t: 0 });
      if (p.hero === 0) sfx(1100, 0.12, 'triangle', 0.03, -600); else sfx(1500, 0.1, 'sine', 0.035, 600);
    }
  }
  // 遠距攻擊的兩盞燈籠（照原作：血條旁的燈籠亮著才射得出去，受傷時集氣那盞先熄）。體力以半顆心為單位
  // 燈籠一：體力上限到 7 顆心後出現（2026-12-25 試玩後從 5 顆心延後，大約打倒 3 隻魔王時），血最多少 1 顆心時亮 → 揮擊射出飛行月牙／光點
  // 燈籠二：打倒 5 隻魔王後出現，血全滿時亮 → 集氣放開往四方射
  const LAMP1_HP = 14; // 燈籠一出現的體力上限（半顆心為單位：7 顆心）
  const lampHas = (p, k) => k ? bossesBeaten() >= 5 : p.maxHp >= LAMP1_HP;
  const lampOn = (p, k) => lampHas(p, k) && p.hp >= p.maxHp - (k ? 0 : 2);
  // ── 集氣旋轉斬：按住攻擊鍵集氣（可以邊走邊轉身），集滿後放開，月牙繞身一圈 ──
  // 悟空：把棍子舉過頭頂集氣，棍尖發金光；集得比較久、轉得比較慢，但範圍比較大。小龍女：手前青光，出招快
  const CHARGE = [0.75, 0.62], WHIRL = [0.4, 0.24], WHIRL_R = [34, 30];
  function stopCharge(p) { p.chg = false; p.charge = 0; p.chargeK = 0; }
  function updateCharge(p, dt) {
    if (!p.chg) return;
    if (down.act) {
      const need = CHARGE[p.hero], was = p.charge; p.charge += dt; p.chargeK = Math.min(1, p.charge / need);
      if (was < need && p.charge >= need) { sfx(1320, 0.06, 'triangle', 0.04); setTimeout(() => sfx(1760, 0.1, 'triangle', 0.04), 60); }
    } else { if (p.charge >= CHARGE[p.hero]) whirl(p); stopCharge(p); }
  }
  function whirl(p) {
    const D = DIRS[p.dir], h = p.hero; p.whirl = p.whirlMax = WHIRL[h]; p.whirlA = Math.atan2(D[1], D[0]); p.atk = 0;
    if (h === 0) { sfx(260, 0.36, 'sawtooth', 0.04, 420); setTimeout(() => sfx(620, 0.16, 'triangle', 0.03, -250), 160); }
    else { sfx(420, 0.22, 'sawtooth', 0.035, 700); setTimeout(() => sfx(900, 0.12, 'triangle', 0.03, -300), 90); }
    for (const e of st.ents) if (e.type === 'leech' && e.state === 'latched') { leechOff(e, p); if (!st.flags.lchint3) { st.flags.lchint3 = true; toast('旋轉斬把水蛭精甩下來了！', 2); } } // 旋轉斬：把黏在身上的水蛭精甩下來
    for (const e of st.ents) if (e.enemy && reach(e, p.x, p.y - 7, WHIRL_R[h], true)) damage(e, 2, p.x, p.y);
    hitPots(p.x, p.y - 7, WHIRL_R[h], true);
    swingPick(p.x, p.y - 7, WHIRL_R[h], true);
    for (let a = 0; a < 8; a++) cutAt(p.x + Math.cos(a * Math.PI / 4) * 16, p.y - 7 + Math.sin(a * Math.PI / 4) * 16);
    // 四方月牙（悟空）／四方光點（小龍女）：燈籠二亮著（打倒 5 隻魔王、血全滿）時，集氣放開會往上下左右各射出一道
    if (cres4(p)) {
      for (let d = 0; d < 4; d++) { const [dx, dy] = DIRS[d]; st.ents.push({ type: 'shot', kind: 'crescent', hero: p.hero, friendly: true, dmg: 1, dir: d, x: p.x + dx * 12, y: p.y - 7 + dy * 12, vx: dx * 230, vy: dy * 230, life: 1.6, t: 0 }); }
      setTimeout(() => p.hero === 0 ? sfx(1250, 0.16, 'triangle', 0.035, -700) : sfx(1700, 0.14, 'sine', 0.035, 700), 120);
    }
  }
  const bossesBeaten = () => BOSSES.filter(([f]) => st.flags[f]).length;
  // 鎮雲珠的碎片：前 9 隻魔王各守著一片（打倒就拿回來，自己飛回雲來鎮廣場的供台）
  const shardCount = () => BOSSES.slice(0, 9).filter(([f]) => st.flags[f]).length; G.shardCount = shardCount;
  // 打倒魔王、碎片飛出來之前，主角說的一句話（[悟空, 小龍女]）
  const BOSS_LINE = {
    cellar: ['竹子成精也敢跟我比棍子？一棍把你劈成柴火！', '原來是碎片的力量，讓一株竹子變得這麼兇。'],
    palace: ['一張大嘴什麼都吞，這下吞到不好消化的了吧！', '河水會慢慢變清的。河裡的魚兒，也能安心了。'],
    lavacave: ['呼……燙死我了。大烏鴉，下回烤火換個地方吧！', '水能克火……幸好有水龍珠。'],
    icepalace: ['冰甲再硬，一燒就軟啦。嘿嘿，冷得我直打哆嗦。', '冰甲化開之後，牠也只是一隻被迷了心的狼。'],
    tomb: ['躲在黑漆漆的地方偷襲人，算什麼將軍！', '將軍生前，或許也是守護一方的人……願你安息。'],
    sandcity: ['呸呸呸，滿嘴都是沙……女王又怎樣，照打！', '沉在沙底下的古城，終於可以安靜下來了。'],
    tower: ['自己打的雷劈到自己，這叫自作自受！', '以其人之道，還治其人之身。雷鼓獸，承讓了。'],
    bogcave: ['臭死了！打完這隻，我要先去洗個澡。', '這股毒氣……再晚一步，整片沼澤都要毀了。'],
    gearworks: ['齒輪一卡就不動了？原來是一堆會走路的木頭。', '這麼精巧的機關，卻被拿來害人，真可惜。']
  };
  function shardMsg() {
    const n = shardCount(), p = st.p; fx_(p.x, p.y - 20, 'spark'); fx_(p.x, p.y - 30, 'shimmer'); [659, 784, 988, 1319].forEach((f, i) => setTimeout(() => sfx(f, i === 3 ? 0.35 : 0.1, 'triangle', 0.045), i * 110));
    const bl = BOSS_LINE[st.map] ? ['＠' + BOSS_LINE[st.map][p.hero]] : [];
    say(bl.concat(n < 9 ? ['魔王消失的地方，飄起一片發著光的碎片……是鎮雲珠的碎片！', `拿回了鎮雲珠的碎片（${n}／9）。碎片化成一道光，往雲來鎮的方向飛回去了。`]
      : ['魔王消失的地方，飄起最後一片鎮雲珠的碎片！', '九片碎片全都找回來了！快回雲來鎮廣場找土地公吧。']));
  }
  // 打倒魔王之後：碎片的話說完、蟠桃和魔王房的寶箱都拿了，過一下就被一道光帶回迷宮的入口（靈泉旁邊）。先走出魔王房就不帶了
  function updateBack(dt) {
    const key = 'back_' + st.map, p = st.p; if (!st.flags[key] || !dun()) return; const bd = G.maps[st.map].ents.find(e => e.type === 'boss' && !e.guard), r = roomOfDef(bd), k = rkey(r);
    const left = !st.flags['pk_peach_' + st.map] || st.ents.some(e => e.type === 'chest' && !e.open && rkey(roomAt(e.x, e.y)) === k); // 還有東西沒拿
    if (!st.room || rkey(st.room) !== k) { if (!left) delete st.flags[key]; st.backT = 0; return; }
    if (left || st.shardT > 0 || st.dialog || st.hold || st.fade || p.hp <= 0) { st.backT = 0; return; }
    st.backT = (st.backT || 0) + dt; if (Math.random() < dt * 26) fx_(p.x - 12 + Math.random() * 24, p.y - Math.random() * 30, 'shimmer');
    if (st.backT < 1.4) return;
    const en = dunEntry(st.map), m = st.map; delete st.flags[key]; st.backT = 0; if (!en) return;
    st.flash = 0.25; [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => sfx(f, 0.14, 'triangle', 0.04), i * 80));
    startFade(() => { loadMap(m, en[0], en[1], en[2]); p.kt = 0; p.dash = p.leap = p.glide = null; fx_(p.x, p.y - 20, 'shimmer'); toast('鎮雲珠的光把你帶回了迷宮的入口。', 2.6); });
  }
  const cres4 = p => lampOn(p, 1);
  function cres4Notice() { // 第一次達到條件（打倒第 5 隻魔王）時說明一次
    const p = st.p; if (st.flags.cres4 || st.shardT > 0 || bossesBeaten() < 5 || st.endT > 0 || st.ents.some(e => e.boss && !e.dead)) return;
    st.flags.cres4 = true; say(p.hero === 0 ? ['打倒了 5 隻魔王，悟空覺得全身充滿了力量！', '從現在起，集氣放開時會往上下左右各射出一道月牙！', '體力旁邊多了一盞青色的燈籠：血全滿時它會亮，亮著才射得出去。'] : ['打倒了 5 隻魔王，小龍女覺得全身充滿了力量！', '從現在起，集氣放開時會往上下左右各射出一顆光點！', '體力旁邊多了一盞青色的燈籠：血全滿時它會亮，亮著才射得出去。']);
  }
  // 冰面：速度慢慢追上想走的方向（放開方向鍵時幾乎不減速），撞到東西那個方向的速度歸零
  // ── 鏡冰（7）：一踩上去就順著方向一直滑（對齊格子），撞到東西才停；滑到不是鏡冰的地面就停在那一格 ──
  const GLIDE = 150, DIRI = (dx, dy) => dx ? (dx < 0 ? 2 : 3) : (dy > 0 ? 0 : 1);
  function glideStart(p, dx, dy) {
    const tx = Math.floor(p.x / T), ty = Math.floor((p.y - 3) / T);
    if (!canStand(p, (tx + dx) * T + 8, (ty + dy) * T + 12) || !canStand(p, tx * T + 8, ty * T + 12)) return false;
    p.x = tx * T + 8; p.y = ty * T + 12; p.glide = { dx, dy, tx: tx + dx, ty: ty + dy }; p.dir = DIRI(dx, dy); p.ivx = 0; p.ivy = 0;
    sfx(1400, 0.12, 'sine', 0.02, -500); return true;
  }
  function updateGlide(p, dt) {
    let s = GLIDE * dt; p.walk = 0;
    while (s > 0 && p.glide) {
      const g = p.glide, X = g.tx * T + 8, Y = g.ty * T + 12, ex = X - p.x, ey = Y - p.y, d = Math.abs(ex) + Math.abs(ey);
      if (d > s) { p.x += Math.sign(ex) * s; p.y += Math.sign(ey) * s; break; }
      p.x = X; p.y = Y; s -= d;
      if (tileAt(g.tx, g.ty) !== '7') { p.glide = null; break; } // 滑到別的地面：停在這一格
      if (!canStand(p, (g.tx + g.dx) * T + 8, (g.ty + g.dy) * T + 12)) { p.glide = null; sfx(200, 0.06, 'square', 0.025); fx_(p.x + g.dx * 7, p.y - 4 + g.dy * 5, 'frost'); break; } // 撞到東西
      g.tx += g.dx; g.ty += g.dy;
    }
    if (Math.random() < dt * 14) fx_(p.x + (Math.random() - 0.5) * 8, p.y - 1, 'frost');
  }
  function slide(p, wx, wy, dt, input) {
    const a = Math.min(1, dt * (input ? 3 : 1)); p.ivx = (p.ivx || 0) + (wx - (p.ivx || 0)) * a; p.ivy = (p.ivy || 0) + (wy - (p.ivy || 0)) * a;
    if (!input && Math.hypot(p.ivx, p.ivy) < 4) { p.ivx = 0; p.ivy = 0; }
    if (p.ivx && !move(p, p.ivx * dt, 0)) p.ivx = 0; if (p.ivy && !move(p, 0, p.ivy * dt)) p.ivy = 0;
  }
  // 卡在轉角時，自動往旁邊滑一點，讓角色順著牆角繞過去
  function nudge(p, dx, dy) {
    const step = Math.abs(dx || dy);
    for (let o = 1; o <= 7; o++) for (const s of [1, -1]) {
      const ox = dx ? 0 : s * o, oy = dx ? s * o : 0;
      if (canStand(p, p.x + ox, p.y + oy) && canStand(p, p.x + ox + dx, p.y + oy + dy)) { move(p, dx ? 0 : s * step, dx ? s * step : 0); return; }
    }
  }
  // ── X 鍵：使用畫面上方中間框框裡的道具 ──
  // 身上沒有裝備道具時，X 完全沒有作用，也不扣法力；只有會消耗法力的道具才會扣
  // 霹靂彈在竹林地窖的寶物房（原本的旋風棍跟集氣旋轉斬重複，2026-12-25 拿掉）；水龍珠在河底水府的寶物房，伸縮棍是打倒鯰魚大王的獎勵
  const ITEMS = {
    bomb: { name: '霹靂彈', icon: 'itemBomb', mp: 0, desc: '按 {magic} 把霹靂彈放在腳邊，大約 3 秒後爆炸。炸得開有裂縫的大石頭，連灰色的罐子也炸得破。小心別被自己炸到！不耗法力，畫面上一次只能放一顆。', use(p) {
      if (st.ents.some(e => e.type === 'bomb' && !e.dead)) { sfx(120, 0.08); return; }
      const D = DIRS[p.dir]; st.ents.push({ type: 'bomb', x: p.x + D[0] * 7, y: p.y + D[1] * 5 + 1, t: 0, fuse: 2.8, flash: 0 }); sfx(300, 0.05, 'square', 0.03, -100);
    } },
    pole: { name: '伸縮棍', icon: 'itemPole', mp: 0, desc: '按 {magic} 把棍子往前伸長，打到遠處的妖怪，也打得到隔著水的機關開關，還能把遠處的東西勾回來。不耗法力。', use(p) { if (p.pole) return; p.pole = { dir: p.dir, len: 0, out: true, grab: null }; stopCharge(p); sfx(700, 0.1, 'square', 0.03, 500); } },
    water: { name: '水龍珠', icon: 'itemWater', mp: 25, desc: '按 {magic} 使用：往前射出一顆水彈，澆得熄火。每次消耗一些法力。', use(p) { const D = DIRS[p.dir]; st.ents.push({ type: 'shot', kind: 'bolt', friendly: true, x: p.x + D[0] * 8, y: p.y - 7 + D[1] * 8, vx: D[0] * 170, vy: D[1] * 170, life: 1.2 }); sfx(500, 0.2, 'sine', 0.05, 600); } },
    fire: { name: '火葫蘆', icon: 'itemFire', mp: 20, desc: '按 {magic} 使用：往前噴出一團火球，燒得掉擋路的木柵、草叢和巨大毒菇，也燒得到妖怪。每次消耗一些法力。', use(p) { const D = DIRS[p.dir]; st.ents.push({ type: 'shot', kind: 'flame', friendly: true, burn: true, dmg: 2, x: p.x + D[0] * 8, y: p.y - 7 + D[1] * 8, vx: D[0] * 150, vy: D[1] * 150, life: 0.9, t: 0 }); sfx(240, 0.25, 'sawtooth', 0.045, -120); } },
    cloud: { name: '飛雲履', icon: 'itemCloud', mp: 0, desc: '按 {magic} 往前一躍，踩著雲飛過大約 3 格，越得過熔岩和水面（越不過牆）。不耗法力。', use(p) { leap(p); } },
    ice: { name: '寒冰珠', icon: 'itemIce', mp: 15, desc: '按 {magic} 往前射出一道寒氣，飛過的水面會凍成冰（走得過去，但會滑），打中的妖怪會被凍住一下。怕熱的火系妖怪一打就傷。每次消耗一些法力。', use(p) { const D = DIRS[p.dir]; st.ents.push({ type: 'shot', kind: 'iceShot', friendly: true, freeze: true, dmg: 1, x: p.x + D[0] * 8, y: p.y - 7 + D[1] * 8, vx: D[0] * 160, vy: D[1] * 160, life: 0.85, t: 0 }); sfx(1200, 0.25, 'sine', 0.035, -700); } },
    mirror: { name: '照妖鏡', icon: 'itemMirror', mp: 10, desc: '按 {magic} 舉起照妖鏡，照出附近妖怪設下的障眼法（假的石頭會消失），也照得遊魂、炎靈、燈籠鬼這類鬼魂現出原形、受到重傷。每次消耗一些法力。', use(p) { mirror(p); } },
    lamp: { name: '長明燈', icon: 'itemLamp', mp: 15, desc: '帶在身上，黑暗的地方看得比較遠。按 {magic} 高舉長明燈放出強光：照亮四周一陣子、驅散擋路的陰氣、點亮附近的燭台，鬼魂類的妖怪被照到會受傷。每次消耗一些法力。', use(p) { flare(p); } },
    cloak: { name: '隱身衣', icon: 'itemCloak', mp: 30, desc: '按 {magic} 披上隱身衣，一段時間內妖怪看不見你，從妖怪身邊穿過也不會受傷（飛過來的東西還是會打中，魔王也看得見你）。每次消耗一些法力。', use(p) {
      if (p.cloak > 0) { p.mp += 30; sfx(120, 0.08); return; } // 已經穿著：不重複扣法力
      p.cloak = 6; stopCharge(p); fx_(p.x, p.y - 8, 'puff'); sfx(700, 0.4, 'sine', 0.035, -500); toast('披上了隱身衣，妖怪看不見你了！', 1.6);
    } },
    fan: { name: '芭蕉扇', icon: 'itemFan', mp: 10, desc: '按 {magic} 搧出一陣大風：吹得開擋路的沙堆、搧得動大風車，把妖怪吹退，也吹得散飛過來的東西；鑽在沙裡的妖怪會被吹出來。每次消耗一些法力。', use(p) {
      const D = DIRS[p.dir]; stopCharge(p);
      st.ents.push({ type: 'shot', kind: 'gust', friendly: true, gust: true, x: p.x + D[0] * 8, y: p.y - 7 + D[1] * 8, vx: D[0] * 150, vy: D[1] * 150, life: 0.65, t: 0, hit: [] });
      sfx(500, 0.35, 'sawtooth', 0.02, -380); sfx(180, 0.3, 'triangle', 0.03, 120);
      if (G.maps[st.map].fog) { if (!(st.fogClear > 0)) toast('一陣大風把濃霧吹散了！', 1.8); st.fogClear = 12; } // 起霧的地方：把霧吹散一陣子
    } },
    flag: { name: '雷令旗', icon: 'itemFlag', mp: 15, desc: '按 {magic} 在面前插下一支令旗，過一下天上就會打下一道雷劈在旗子上：打傷旁邊的妖怪，也能讓雷樁、升降台充電。附近的雷也會被旗子引過去。每次消耗一些法力，一次只能插一支。', use(p) {
      if (st.ents.some(e => e.type === 'flag' && !e.dead)) { p.mp += 15; sfx(120, 0.08); return; } // 已經插著一支：不重複扣法力
      plantFlag(p);
    } },
    vase: { name: '淨瓶', icon: 'itemVase', mp: 10, desc: '按 {magic} 往前灑出一道淨水：飛過的毒沼會淨化成清水，擋路的毒瘴、冒毒泡的毒泉也淨化得掉，毒系的妖怪被淋到特別痛。每次消耗一些法力。', use(p) {
      const D = DIRS[p.dir]; stopCharge(p);
      st.ents.push({ type: 'shot', kind: 'pureShot', friendly: true, pure: true, dmg: 1, x: p.x + D[0] * 8, y: p.y - 7 + D[1] * 8, vx: D[0] * 150, vy: D[1] * 150, life: 0.75, t: 0 });
      sfx(900, 0.25, 'sine', 0.035, -300); sfx(1400, 0.15, 'triangle', 0.02, 200);
      for (const e of st.ents) if (e.type === 'leech' && e.state === 'latched') { leechOff(e, p); fx_(e.x, e.y - 8, 'purify'); damage(e, 3, p.x, p.y, 'pureShot'); } // 淨水淋到黏在身上的水蛭精：甩下來，而且特別痛
    } },
    ring: { name: '乾坤圈', icon: 'itemRing', mp: 0, desc: '按 {magic} 把乾坤圈往前丟出去，飛一段路就會自己飛回來：打得到遠處的妖怪和機關開關，能卡住刀輪閘和機關做的妖怪，回來時還會把東西勾回來。不耗法力。', use(p) {
      if (st.ents.some(o => o.type === 'ring' && !o.dead)) return; const D = DIRS[p.dir]; stopCharge(p); // 一次只能丟一個
      st.ents.push({ type: 'ring', x: p.x + D[0] * 8, y: p.y - 7 + D[1] * 8, vx: D[0] * 230, vy: D[1] * 230, out: 0.42, t: 0, hits: [], grab: null });
      sfx(1100, 0.12, 'triangle', 0.03, -500);
    } }
  };
  // ── 芭蕉扇的風：穿過妖怪往前吹，碰到牆才停 ──
  function updateGust(g) {
    const tx = Math.floor(g.x / T), ty = Math.floor(g.y / T), c = tileAt(tx, ty);
    if (c === 'A') { blowSand(tx, ty); g.dead = true; return; }
    if (c && tiles[c].mill) { hitMill(tx, ty); g.dead = true; return; }
    if (g.life <= 0 || !c || tiles[c].shot) { g.dead = true; fx_(g.x, g.y, 'puff'); return; }
    for (const o of st.ents) if (o.type === 'shot' && !o.friendly && !o.dead && Math.hypot(o.x - g.x, o.y - g.y) < 14) { o.dead = true; fx_(o.x, o.y, 'puff'); } // 吹散飛過來的東西
    for (const o of st.ents) {
      if (!o.enemy || o.dead || o.dying || g.hit.includes(o)) continue;
      if (o.boss ? Math.hypot(o.x - g.x, o.y - 10 - g.y) > 28 : Math.hypot(o.x - g.x, o.y - 6 - g.y) > 15) continue;
      g.hit.push(o); gustHit(o, g);
    }
  }
  function gustHit(o, g) {
    const v = Math.hypot(g.vx, g.vy) || 1, ux = g.vx / v, uy = g.vy / v;
    if (o.boss) { if (o.kind === 'queen' && (o.state === 'under' || o.state === 'burrow' || (o.state === 'erupt' && o.st < 0.5))) queenBlown(o); else fx_(o.x, o.y - 16, 'puff'); return; }
    if (o.type === 'qfake') { o.dead = true; fx_(o.x, o.y - 4, 'sand'); sfx(300, 0.2, 'sawtooth', 0.02, -150); return; } // 女王的假沙浪：一吹就散
    if (o.type === 'mistghost' && o.mist) { mistReveal(o); if (!st.flags.mghint2) { st.flags.mghint2 = true; toast('大風把霧鬼吹出來了！快打！', 2); } return; }
    if (o.type === 'cloudbeast' && o.mist) { // 化成雲霧的雲獸：被大風一吹就散了
      o.dead = true; fx_(o.x, o.y - 10, 'puff'); fx_(o.x + 6, o.y - 6, 'puff'); drop(o.x, o.y, true); sfx(500, 0.3, 'sawtooth', 0.02, -300);
      if (!st.flags.cbhint2) { st.flags.cbhint2 = true; toast('芭蕉扇的風把雲獸吹散了！', 2.2); }
      return;
    }
    if (o.type === 'stormlet') { fx_(o.x, o.y - 22, 'puff'); fx_(o.x + 8, o.y - 18, 'puff'); fx_(o.x - 8, o.y - 18, 'puff'); damage(o, 99, g.x, g.y, 'gust'); if (!st.flags.slhint2) { st.flags.slhint2 = true; toast('芭蕉扇的風把雷雲崽吹散了！', 2.2); } return; } // 雷雲崽：一扇就散
    if (o.type === 'sandworm' && o.state !== 'stun') { // 沙蟲被吹出沙堆：頭昏眼花，打得到
      o.state = 'stun'; o.st = 0; o.under = false; o.dazed = true; fx_(o.x, o.y - 4, 'sand'); sfx(300, 0.25, 'square', 0.03, 200);
      if (!st.flags.wmhint) { st.flags.wmhint = true; toast('沙蟲被吹出沙裡了！快打！', 2); }
      return;
    }
    if (o.type === 'scorpion') { o.state = 'flip'; o.st = 0; o.dazed = true; o.kt = 0; fx_(o.x, o.y - 6, 'sand'); sfx(260, 0.2, 'square', 0.03, 200); return; } // 沙蠍被吹翻：肚子朝天，打哪裡都痛
    if (o.under || o.fixed || o.corpse) return;
    o.kvx = ux * 170; o.kvy = uy * 170; o.kt = 0.25; fx_(o.x, o.y - 6, 'puff');
  }
  // 沙堆（A）被風吹散：相連的一起吹開（記在 flags，下次來還是沒了）
  function blowSand(tx, ty) {
    const todo = [[tx, ty]], floor = G.maps[st.map].indoor ? 'd' : '_';
    while (todo.length) {
      const [x, y] = todo.pop(); if (tileAt(x, y) !== 'A') continue;
      st.grid[y][x] = floor; st.flags['sd_' + st.map + '_' + x + '_' + y] = true; fx_(x * T + 8, y * T + 8, 'sand'); fx_(x * T + 8, y * T + 4, 'puff');
      todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    sfx(400, 0.5, 'sawtooth', 0.025, -300); [523, 659, 784].forEach((n, i) => setTimeout(() => sfx(n, 0.1, 'triangle', 0.04), 300 + i * 100)); toast('沙堆被吹開了！');
  }
  // ── 照妖鏡：一圈光往外擴散；附近的假石頭（Q）消失變成路（記在 flags），鬼魂類的妖怪受傷 ──
  function mirror(p) {
    const floor = G.maps[st.map].indoor ? 'k' : '_', cx = Math.floor(p.x / T), cy = Math.floor((p.y - 6) / T); let n = 0;
    fx_(p.x, p.y - 8, 'mirror'); sfx(1320, 0.35, 'sine', 0.04, 400); setTimeout(() => sfx(1760, 0.3, 'sine', 0.03, -300), 120); stopCharge(p);
    for (let ty = cy - 5; ty <= cy + 5; ty++) for (let tx = cx - 6; tx <= cx + 6; tx++) {
      if (tileAt(tx, ty) !== 'Q' || Math.hypot((tx - cx) * T, (ty - cy) * T * 1.3) > 96) continue;
      st.grid[ty][tx] = floor; st.flags['qz_' + st.map + '_' + tx + '_' + ty] = true; fx_(tx * T + 8, ty * T + 8, 'puff'); fx_(tx * T + 8, ty * T + 4, 'spark'); n++;
    }
    // 海市蜃樓的綠洲（O）：照到其中一格，整片現出原形——底下是流沙（y）
    let oasis = 0;
    for (let ty = cy - 5; ty <= cy + 5; ty++) for (let tx = cx - 6; tx <= cx + 6; tx++) {
      if (tileAt(tx, ty) !== 'O' || Math.hypot((tx - cx) * T, (ty - cy) * T * 1.3) > 96) continue;
      const todo = [[tx, ty]];
      while (todo.length) { const [x, y] = todo.pop(); if (tileAt(x, y) !== 'O') continue; st.grid[y][x] = 'y'; st.flags['oz_' + st.map + '_' + x + '_' + y] = true; fx_(x * T + 8, y * T + 8, 'shimmer'); oasis++; todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    }
    for (const e of st.ents) if (e.enemy && !e.dead && SPIRIT[e.type] && Math.hypot(e.x - p.x, e.y - p.y) < 90) damage(e, 2, p.x, p.y, 'mirror');
    for (const e of st.ents) if (e.type === 'qfake' && !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 140) { e.dead = true; fx_(e.x, e.y - 4, 'shimmer'); } // 沙蠍女王的假沙浪
    for (const e of st.ents) if (e.boss && e.kind === 'demon' && !e.dead && !e.dying && e.state === 'circle') { demonExpose(e, true); break; } // 幻天魔君的分身：照妖鏡一照全部現形
    if (n) { [659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => sfx(f, 0.12, 'triangle', 0.045), 250 + i * 100)); toast('照妖鏡照出了障眼法！石頭消失了！', 2.4); }
    else if (oasis) { [659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => sfx(f, 0.12, 'triangle', 0.045), 250 + i * 100)); toast('照妖鏡照出了真相：綠洲是海市蜃樓，底下是流沙！', 2.8); }
  }
  // ── 長明燈的強光：整個畫面亮起來一陣子；附近的陰氣（M）散掉（記在 flags），附近的燭台點亮，鬼魂類的妖怪受傷 ──
  function flare(p) {
    const cx = p.x, cy = p.y - 8, floor = G.maps[st.map].indoor ? 'k' : '_'; let n = 0;
    st.flare = 3.5; fx_(cx, cy, 'flare'); stopCharge(p); sfx(880, 0.5, 'sine', 0.045, 600); setTimeout(() => sfx(1320, 0.4, 'triangle', 0.03, -200), 120);
    for (let ty = Math.floor(cy / T) - 6; ty <= Math.floor(cy / T) + 6; ty++) for (let tx = Math.floor(cx / T) - 7; tx <= Math.floor(cx / T) + 7; tx++) {
      const c = tileAt(tx, ty), d = Math.hypot(tx * T + 8 - cx, (ty * T + 8 - cy) * 1.2);
      if (c === 'M' && d < 84) { st.grid[ty][tx] = floor; st.flags['mz_' + st.map + '_' + tx + '_' + ty] = true; fx_(tx * T + 8, ty * T + 6, 'puff'); n++; }
      if (c === 'U' && d < 60) lightBrazier(tx, ty);
    }
    for (const e of st.ents) if (e.enemy && !e.dead && SPIRIT[e.type] && Math.hypot(e.x - p.x, e.y - p.y) < 100) damage(e, 2, p.x, p.y, 'flare');
    for (const e of st.ents) if (e.boss && e.kind === 'demon' && !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 140) demonGuard(e, 'flare');
    for (const e of st.ents) if (e.type === 'tiangou' && !e.dead && e.shade && Math.hypot(e.x - p.x, e.y - p.y) < 140) tgSpit(e); // 長明燈照到吞了光的天狗 // 幻天魔君的暗之結界：長明燈的強光照得散
    if (n) { [659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => sfx(f, 0.12, 'triangle', 0.045), 250 + i * 100)); toast('強光驅散了陰氣！', 2.2); }
  }
  // ── 點亮燭台（U → V）：記在 flags（魔王房的燭台不記，每次進來都重新開始）；燭台組全部點亮時觸發機關；房間裡的燭台全部點亮時燭台寶箱出現 ──
  function lightBrazier(tx, ty) {
    if (tileAt(tx, ty) !== 'U') return;
    const d = G.maps[st.map], r = roomAt(tx * T + 8, ty * T + 8); st.grid[ty][tx] = 'V'; fx_(tx * T + 8, ty * T - 6, 'spark'); sfx(300, 0.3, 'sawtooth', 0.035, 250);
    if (!(d.dungeon && d.ents.some(o => o.type === 'boss' && rkey(roomOfDef(o)) === rkey(r)))) st.flags['lt_' + st.map + '_' + tx + '_' + ty] = true;
    const jingle = () => [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, i === 3 ? 0.3 : 0.1, 'triangle', 0.045), 200 + i * 110));
    (d.lamps || []).forEach((g, i) => {
      if (st.flags['lg_' + st.map + i] || !g.need.every(([x, y]) => tileAt(x, y) === 'V')) return;
      st.flags['lg_' + st.map + i] = true; for (const [x, y, c] of g.set) { st.grid[y][x] = c; fx_(x * T + 8, y * T + 8, 'puff'); fx_(x * T + 8, y * T + 4, 'rubble'); }
      jingle(); toast(g.msg, 2.4);
    });
    if (d.dungeon && !roomHasUnlit(r)) for (const e of st.ents) if (e.type === 'chest' && e.hidden && e.lamp && rkey(roomAt(e.x, e.y)) === rkey(r)) { e.hidden = false; fx_(e.x, e.y - 8, 'puff'); fx_(e.x, e.y - 8, 'spark'); jingle(); toast('燭台全部點亮了！寶箱出現了！'); }
  }
  // ── 飛雲履：往前跳，途中不能穿過牆（水面、熔岩可以）；落點挑最遠、能站、不是熔岩的地方 ──
  function leap(p) {
    if (p.leap) return;
    const D = DIRS[p.dir]; let best = 0, any = 0;
    for (let d = 4; d <= 56; d += 4) {
      const x = p.x + D[0] * d, y = p.y + D[1] * d, c = tileAt(Math.floor(x / T), Math.floor((y - 4) / T));
      if (!c || (tiles[c].solid && !tiles[c].water)) break; // 撞到牆：只能跳到牆前面
      if (!canStand(p, x, y)) continue;
      const land = tileAt(Math.floor(x / T), Math.floor((y - 3) / T)); any = d; if (land && !tiles[land].lava && !tiles[land].quick && !tiles[land].poison && !tiles[land].fall && !tiles[land].phase) best = d; // 落點盡量不要是熔岩、流沙、毒沼、雲海的缺口
    }
    const d = best || any; stopCharge(p);
    p.leap = { t: 0, dur: 0.45, x0: p.x, y0: p.y, x1: p.x + D[0] * d, y1: p.y + D[1] * d };
    sfx(520, 0.2, 'sine', 0.04, 500); fx_(p.x, p.y - 2, 'puff');
  }
  // ── 火葫蘆的火球燒到木柵（z）或冰塊（I）：相連的一起燒掉／融掉（記在 flags，下次來還是沒了） ──
  function burnWood(tx, ty) {
    const c = tileAt(tx, ty), todo = [[tx, ty]], floor = G.maps[st.map].indoor ? 'k' : '_', ice = c === 'I';
    while (todo.length) {
      const [x, y] = todo.pop(); if (tileAt(x, y) !== c) continue;
      st.grid[y][x] = floor; st.flags['bz_' + st.map + '_' + x + '_' + y] = true;
      if (ice) { fx_(x * T + 8, y * T + 6, 'steam'); fx_(x * T + 8, y * T + 8, 'icebreak'); } else fx_(x * T + 8, y * T + 8, 'boom');
      todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    if (ice) sfx(700, 0.5, 'sine', 0.04, -500); else sfx(160, 0.5, 'sawtooth', 0.05, -60);
    [523, 659, 784].forEach((n, i) => setTimeout(() => sfx(n, 0.1, 'triangle', 0.04), 300 + i * 100)); toast(ice ? '冰塊融化了！' : c === '(' ? '巨大的毒菇燒掉了！' : '木柵燒掉了！');
  }
  // ── 熔岩：踩進去扣 1 顆心，送回剛才站穩的地方，並停頓一下（不然按著方向鍵會一直走回去）──
  // 剛受傷還在無敵時間內又踩進去：只送回去、不再扣血
  function burn(p) {
    fx_(p.x, p.y - 4, 'steam'); sfx(180, 0.3, 'sawtooth', 0.05, 300);
    if (p.inv <= 0) { hurt(2, p.x, p.y); if (p.hp > 0) toast('好燙！被熔岩燙傷了！'); }
    p.x = p.safe[0]; p.y = p.safe[1]; p.kt = 0.35; p.kvx = 0; p.kvy = 0;
  }
  // ── 雲海的缺口（還有散開的浮雲）：一腳踩空掉下去，扣 1 顆心，被雲托回剛才站穩的地方 ──
  function fallSky(p, hole) {
    fx_(p.x, p.y - 4, 'puff'); sfx(700, 0.5, 'sine', 0.04, -560); setTimeout(() => sfx(520, 0.2, 'triangle', 0.03, 300), 380);
    if (p.inv <= 0) { hurt(2, p.x, p.y); if (p.hp > 0) toast(hole ? '一腳踩空，掉進洞裡了！' : '一腳踩空，掉下雲海了！', 1.8); }
    p.x = p.safe[0]; p.y = p.safe[1]; p.kt = 0.35; p.kvx = 0; p.kvy = 0; p.ivx = 0; p.ivy = 0; fx_(p.x, p.y - 2, 'puff');
  }
  function useItem() {
    const p = st.p, it = ITEMS[p.item]; if (!it || !p.items.includes(p.item)) return; // 沒有道具：什麼事都不會發生
    if (it.mp) { if (p.mp < it.mp) { sfx(120, 0.08); return; } p.mp -= it.mp; }
    it.use(p);
  }
  // ── 伸縮棍：往前伸出 80 點再收回來 ──
  // 伸出去的途中：打到機關開關就啟動；碰到牆停下；打到妖怪 2 點傷害；打破罐子；碰到掉在地上的東西就勾回來。可以越過水面
  const POLE_LEN = 80; // 伸出去 360、收回來 320（每秒幾像素；2026-12-25 試玩後從 480／420 調慢）
  function updatePole(p, dt) {
    const q = p.pole, D = DIRS[q.dir];
    if (q.out) { q.len = Math.min(POLE_LEN, q.len + 360 * dt); if (q.len >= POLE_LEN) q.out = false; }
    else { q.len -= 320 * dt; if (q.len <= 0) { if (q.grab) { q.grab.x = p.x; q.grab.y = p.y - 2; } p.pole = null; return; } }
    const tx = p.x + D[0] * (8 + q.len), ty = p.y - 7 + D[1] * (8 + q.len), gx = Math.floor(tx / T), gy = Math.floor(ty / T);
    if (q.grab) { q.grab.x = tx; q.grab.y = ty + 5; }
    if (!q.out) return;
    const stop = () => { q.out = false; };
    if (isSw(gx, gy)) { hitSwitch(gx, gy); return stop(); }
    if (shotBlocked(tx, ty)) { fx_(tx, ty, 'spark'); sfx(1300, 0.04, 'square', 0.03, -400); return stop(); }
    for (const e of st.ents) if (e.enemy && !e.dead && !e.under && reach(e, tx, ty, 7) && !(e.type === 'turret' && !e.up)) { damage(e, 1, p.x, p.y); return stop(); } // 伸縮棍：跟揮棍一樣 1 點（2026-12-25 試玩後從 2 調低）
    for (const o of st.ents) if (o.pot && !o.dead && Math.abs(o.x - tx) < 8 && Math.abs(o.y - 7 - ty) < 9) { breakPot(o); return stop(); }
    for (const o of st.ents) if (o.type === 'pick' && !o.dead && Math.abs(o.x - tx) < 9 && Math.abs(o.y - 4 - ty) < 10) { q.grab = o; sfx(900, 0.05, 'triangle', 0.03); return stop(); }
    cutAt(tx, ty);
  }
  // 鯉魚精落地：砸到主角會受傷；落進水裡就潛下去，落在冰上就卡住，落在岸上就躺著喘氣（這時打得到）
  function carpLand(e, c) {
    const p = st.p; e.air = 0;
    if (!e.back && !p.leap && Math.abs(p.x - e.x) < 12 && Math.abs(p.y - e.y) < 9) hurt(mobHurt(1), e.x, e.y);
    if (c === '~') { e.state = 'swim'; e.st = 0; e.under = true; e.cd = 1.6 + Math.random(); fx_(e.x, e.y - 4, 'splash'); sfx(300, 0.25, 'sine', 0.035, -150); return; }
    if (c === 'i') { carpStuck(e); return; }
    if (!canStand(e, e.x, e.y)) { e.x = e.hx; e.y = e.hy; e.state = 'swim'; e.st = 0; e.under = true; e.cd = 1.6; fx_(e.x, e.y - 4, 'splash'); return; } // 落點站不住（萬一）：直接回到水裡
    e.state = 'flop'; e.st = 0; e.under = false; fx_(e.x, e.y - 4, 'puff'); sfx(140, 0.15, 'square', 0.04, -40);
    if (!st.flags.carphint2) { st.flags.carphint2 = true; toast('鯉魚精摔在岸上喘氣——快打！', 2.4); }
  }
  // 水蛭精被甩下來（p＝從主角身上甩下來；null＝藏身的毒沼被淨化）：縮成一團、頭昏，打得到
  function leechOff(e, p) {
    if (p) { const D = DIRS[p.dir]; for (const k of [14, 8, 0]) { const x = p.x - D[0] * k, y = p.y - D[1] * k; if (canStand(e, x, y)) { e.x = x; e.y = y; break; } } }
    e.state = 'curl'; e.st = 0; e.under = false; e.dazed = true; e.air = 0; fx_(e.x, e.y - 6, 'mudsplat'); sfx(260, 0.15, 'square', 0.03, -100);
  }
  function carpStuck(e) { e.state = 'stuck'; e.st = 0; e.under = false; e.air = 0; fx_(e.x, e.y - 6, 'frost'); sfx(1500, 0.3, 'triangle', 0.025, -600); if (!st.flags.carphint3) { st.flags.carphint3 = true; toast('鯉魚精被凍在冰裡，動不了了！', 2.4); } }
  function swReady(map, s) { return (s.need || []).every(([x, y]) => st.flags['sw_' + map + '_' + x + '_' + y]); } // 要好幾個開關都打過
  // 打得動的開關：還沒打過的 j；或是「來回切換」的開關（toggle），打過變金色的 J 也能再打一次切回來
  const swAt = (x, y) => (G.maps[st.map].switches || []).find(w => w.x === x && w.y === y);
  const isStand = (x, y) => (G.maps[st.map].stands || []).some(s => s[0] === x && s[1] === y); // 冰晶台：跟著冰晶亮，自己打不亮
  function isSw(x, y) { const c = tileAt(x, y); return c === 'j' || c === '`' || (c === 'J' && !!(swAt(x, y) || {}).toggle) || (c === '8' && !isStand(x, y)); }
  // 機關開關：打中後寶珠變金色，地圖上對應的格子改變（例如架起一座橋）
  function hitSwitch(x, y) {
    if (tileAt(x, y) === '`') { pullLever(x, y); return; } // 齒輪環的大搖桿
    if (tileAt(x, y) === '8') { // 冰晶：打一下就亮起來（記成開關打過，機關組合用 ['sw', x, y]）
      st.grid[y][x] = '9'; st.flags['sw_' + st.map + '_' + x + '_' + y] = true; st.flash = 0.25;
      for (let i = 0; i < 3; i++) fx_(x * T + 8 + (i - 1) * 6, y * T - 4 - i * 4, 'spark');
      [1047, 1319, 1568, 2093].forEach((n, i) => setTimeout(() => sfx(n, 0.16, 'sine', 0.04), i * 90)); toast('冰晶亮起來了！', 2); return;
    }
    const s = swAt(x, y);
    if (s && s.toggle) { // 來回切換的開關：toggle: 'rev' 切換整座迷宮的方向（急流、輸送帶、風）
      if (st.t - (st.swT || -9) < 0.5) return; st.swT = st.t; // 一次攻擊只算一下
      const on = !revOn(); setRev(on); st.grid[y][x] = on ? 'J' : 'j'; fx_(x * T + 8, y * T + 2, 'spark'); st.quake = 0.25;
      [523, 392, 330].forEach((n, i) => setTimeout(() => sfx(on ? n : n * 1.25, 0.14, 'square', 0.03), i * 110));
      toast((on ? s.msgOn : s.msgOff) || s.msg || '喀啦喀啦……整座迷宮的機關轉向了！', 2.4); return;
    }
    st.grid[y][x] = 'J'; st.flags['sw_' + st.map + '_' + x + '_' + y] = true; fx_(x * T + 8, y * T + 2, 'spark');
    const ready = s && swReady(st.map, s);
    if (ready) for (const [cx, cy, c] of s.set) { st.grid[cy][cx] = c; fx_(cx * T + 8, cy * T + 8, 'puff'); }
    [784, 988, 1175, 1568].forEach((n, i) => setTimeout(() => sfx(n, 0.1, 'triangle', 0.045), i * 90));
    toast(s && !ready ? s.wait : s && s.msg ? s.msg : '機關啟動了！', 2.4);
  }
  // ── 整座迷宮的方向切換（rev_地圖）：急流 r 的水流、輸送帶、風向一起反過來；存檔記得 ──
  const revOn = () => !!st.flags['rev_' + st.map];
  const flowVec = () => { const fl = G.maps[st.map].flow; return fl && (revOn() ? [-fl[0], -fl[1]] : fl); };
  G.flowVec = flowVec;
  // 每一格急流的方向和力道：地圖的 currents（[x, y, 寬, 高, dx, dy, 力道]，格子座標）可以讓水流轉彎、有的地方特別急；沒寫到的照地圖的 flow、力道 32
  // 力道比主角走路快（悟空 72、小龍女 84）的急流逆著走不過去，只能順著水走（單行道）
  function flowAt(tx, ty) {
    const d = G.maps[st.map], rv = revOn() ? -1 : 1;
    for (const c of d.currents || []) if (tx >= c[0] && ty >= c[1] && tx < c[0] + c[2] && ty < c[1] + c[3]) return [c[4] * rv, c[5] * rv, c[6] || 32];
    const fl = d.flow || [1, 0]; return [fl[0] * rv, fl[1] * rv, 32];
  }
  G.flowAt = flowAt;
  // 水車（4）：水龍珠的水彈打中就換一個方向轉，整座迷宮的水流跟著倒轉
  function hitWheel(tx, ty) {
    fx_(tx * T + 8, ty * T + 6, 'splash'); if (st.t - (st.swT || -9) < 0.6) return; st.swT = st.t;
    const on = !revOn(); setRev(on); st.quake = 0.35; sfx(180, 0.5, 'sawtooth', 0.04, -60); [392, 330, 262].forEach((n, i) => setTimeout(() => sfx(on ? n : n * 1.5, 0.16, 'triangle', 0.04), 150 + i * 120));
    const d = G.maps[st.map]; toast((on ? d.wheelOn : d.wheelOff) || '水車換了個方向轉——整座迷宮的水流倒過來了！', 2.8);
  }
  // 風車（@）：芭蕉扇的風吹中就換一個方向轉，整座迷宮的方向切換（沙暴轉向，有 revOff 的風口停下來）
  function hitMill(tx, ty) {
    fx_(tx * T + 8, ty * T - 10, 'puff'); if (st.t - (st.swT || -9) < 0.6) return; st.swT = st.t;
    const on = !revOn(); setRev(on); st.quake = 0.35; sfx(160, 0.6, 'sawtooth', 0.035, 80); [392, 494, 587].forEach((n, i) => setTimeout(() => sfx(on ? n : n * 0.75, 0.16, 'triangle', 0.04), 150 + i * 120));
    const d = G.maps[st.map]; toast((on ? d.millOn : d.millOff) || '大風車換了個方向轉——沙暴轉向了！', 2.8);
  }
  // 風：地圖的 wind 可以是一道或一串；windLive 算這一刻吹不吹（beat 一陣一陣吹、快吹之前 0.8 秒 warn）、往哪吹
  const windList = d => !d.wind ? [] : Array.isArray(d.wind) ? d.wind : [d.wind];
  function windLive(s, t) {
    const rv = revOn(); if (s.revOff && rv) return { on: false, warn: false, v: s.v };
    const v = rv && !s.revOff ? [-s.v[0], -s.v[1]] : s.v;
    if (!s.beat) return { on: true, warn: false, v };
    const [P, W, o] = s.beat, ph = (((t + (o || 0)) % P) + P) % P;
    return { on: ph < W, warn: ph >= P - 0.8, v };
  }
  const inWind = (s, r, tx, ty) => s.rooms.includes(rkey(r)) && (!s.rect || (tx >= s.rect[0] && ty >= s.rect[1] && tx < s.rect[0] + s.rect[2] && ty < s.rect[1] + s.rect[3]));
  G.windList = windList; G.windLive = windLive;
  const BELT_REV = { '<': '>', '>': '<', '{': '}', '}': '{' };
  function swapBelts() { for (const row of st.grid) for (let x = 0; x < row.length; x++) if (BELT_REV[row[x]]) row[x] = BELT_REV[row[x]]; }
  function setRev(on) { if (revOn() === !!on) return; st.flags['rev_' + st.map] = !!on; swapBelts(); }
  G.setRev = setRev;
  // ── 齒輪環（地圖的 gears，機關樓）：每一環一根大搖桿（`），打一下那一環就轉一格：
  //    on 的閘門轉過之後才打開、off 的閘門一開始開著轉過之後關上（? 關、/ 開），rooms 裡的輸送帶全部反轉；記在 gr_地圖i ──
  const gearOn = (i, map) => !!st.flags['gr_' + (map || st.map) + i];
  function setGear(g, on) {
    for (const [x, y] of g.on || []) st.grid[y][x] = on ? '/' : '?';
    for (const [x, y] of g.off || []) st.grid[y][x] = on ? '?' : '/';
    for (const k of g.rooms || []) { const [rx, ry] = k.split(',').map(Number); for (let y = ry * RH; y < (ry + 1) * RH; y++) for (let x = rx * RW; x < (rx + 1) * RW; x++) if (BELT_REV[st.grid[y][x]]) st.grid[y][x] = BELT_REV[st.grid[y][x]]; }
  }
  function pullLever(x, y) {
    const d = G.maps[st.map], i = (d.gears || []).findIndex(g => g.lever[0] === x && g.lever[1] === y); if (i < 0) return;
    if (st.t - (st.swT || -9) < 0.5) return; st.swT = st.t; // 一次攻擊只算一下
    const g = d.gears[i], on = !gearOn(i); st.flags['gr_' + st.map + i] = on; setGear(g, on);
    fx_(x * T + 8, y * T - 6, 'spark'); st.quake = 0.4; sfx(140, 0.5, 'sawtooth', 0.04, -40);
    [330, 392, 494, 392].forEach((n, j) => setTimeout(() => sfx(on ? n : n * 0.8, 0.12, 'square', 0.03), 150 + j * 120));
    toast((on ? g.msgOn : g.msgOff) || '喀啦喀啦……齒輪轉了一格！', 2.8);
  }
  G.gearOn = gearOn;
  // ── 機關組合（地圖的 mechs）：need 的條件全部達成，就把 set 的格子一起換掉（可以跨房間、跨樓層；好幾組接著來就是「分階段換圖塊」）──
  // need 的寫法：['sw', x, y] 開關打過、['lt', x, y] 燭台點亮、['ch', x, y] 雷樁充電、['pz', x, y] 毒沼淨化、['cr', x, y] 裂石炸開、
  //              ['pl', i] 第 i 組踩板、['lg', i] 燭台組、['pg', i] 雷樁組、['clr', rx, ry] 清房、['f', '旗標名稱'] 任何旗標
  // 其他欄位：msg 全部達成時的提示；wait 還差幾個時的提示（{n} 已完成幾個、{N} 一共幾個）；寶箱寫 mech: i 的話，這一組達成才出現
  function needFlag(n) { const m = st.map, [k, a, b] = n; return k === 'f' ? a : k === 'clr' ? 'clr_' + m + '_' + a + ',' + b : 'pl lg pg'.includes(k) ? k + '_' + m + a : k + '_' + m + '_' + a + '_' + b; }
  function updateMechs(load) {
    const d = G.maps[st.map]; if (!d.mechs) return; if (load) st.mechN = {};
    d.mechs.forEach((mc, i) => {
      const id = 'mk_' + st.map + i, got = mc.need.filter(n => st.flags[needFlag(n)]).length, was = !!st.flags[id], done = was || got >= mc.need.length;
      if (done && (load || !was)) for (const [x, y, c] of mc.set) st.grid[y][x] = c; // 載入地圖時、剛達成時換一次（之後就不再動，免得蓋掉別的機關改過的格子）
      if (done && !was) {
        st.flags[id] = true;
        if (!load) {
          const r = st.room; for (const [x, y] of mc.set) if (r && Math.floor(x / RW) === r.rx && Math.floor(y / RH) === r.ry) fx_(x * T + 8, y * T + 8, 'puff');
          for (const e of st.ents) if (e.type === 'chest' && e.hidden && e.mech === i) { e.hidden = false; fx_(e.x, e.y - 8, 'puff'); fx_(e.x, e.y - 8, 'spark'); }
          st.quake = 0.3; [392, 523, 659, 784].forEach((n, j) => setTimeout(() => sfx(n, 0.12, 'triangle', 0.045), j * 100));
          toast(mc.msg || '遠處傳來一陣機關轉動的聲音……', 2.8); if (mc.set.some(s => 'yO'.includes(s[2]))) buildQuick();
        }
      }
      if (!done && !load && mc.wait && got > (st.mechN[i] || 0)) toast(mc.wait.replace('{n}', got).replace('{N}', mc.need.length), 2.6);
      st.mechN[i] = got;
    });
  }
  // ── 掉洞（0）：掉到下一層 ──
  // 落點：下一層對應房間裡、同一個房間內座標（找最近站得住的地方）。地圖的 drop 可以指定「這間 → 底下哪一間」（{ '2,0': '5,1' }），
  // 沒寫就照 floors：掉到下一層、同一個相對位置的房間。底下沒有樓層的洞就跟雲海的缺口一樣：扣血、回到剛才站穩的地方
  function holeTarget(tx, ty) {
    const d = G.maps[st.map], r = { rx: Math.floor(tx / RW), ry: Math.floor(ty / RH) }, hr = (d.holes || []).find(h => tx >= h[0] && ty >= h[1] && tx < h[0] + h[2] && ty < h[1] + h[3]); // holes：[x, y, w, h, '掉到哪一間'] 同一間房間不同的洞掉到不同地方
    let to = hr ? hr[4] : d.drop && d.drop[rkey(r)];
    if (to) { const [a, b] = to.split(',').map(Number); to = { rx: a, ry: b }; }
    else { const f = floorOf(r), F = f >= 0 && d.floors[f], F2 = F && d.floors[f + 1]; if (!F2) return null; to = { rx: r.rx - F.x + F2.x, ry: r.ry - F.y + F2.y }; if (floorOf(to) !== f + 1) return null; }
    const lx = tx - r.rx * RW, ly = ty - r.ry * RH; let best = null, bd = 1e9;
    for (let y = 2; y <= RH - 2; y++) for (let x = 1; x <= RW - 2; x++) {
      const X = to.rx * RW + x, Y = to.ry * RH + y, c = tileAt(X, Y), q = (x - lx) ** 2 + (y - ly) ** 2;
      if (q >= bd || !c || tiles[c].solid || tiles[c].water || tiles[c].lava || tiles[c].tide || tiles[c].cool || tiles[c].fall || tiles[c].phase || tiles[c].quick || tiles[c].poison || tiles[c].deep || 'uS'.includes(c)) continue;
      if (st.ents.some(o => o.solid && !o.dead && Math.abs(o.x - (X * T + 8)) < 14 && Math.abs(o.y - (Y * T + 14)) < 14)) continue;
      bd = q; best = [X, Y];
    }
    return best;
  }
  function fallHole(p, tx, ty) {
    const to = holeTarget(tx, ty); if (!to) return fallSky(p, true);
    p.hole = { t: 0, to, cx: tx * T + 8, cy: ty * T + 11 }; p.walk = 0; stopCharge(p); p.atk = 0; p.pole = null;
    sfx(600, 0.55, 'sine', 0.04, -500);
  }
  // 竹筍長回來：時間到了、上面沒有人（主角、妖怪、石墩）才長；now = 換房間時一口氣全部長回來
  function regrowShoots(dt, now) {
    if (!st.regrow || !st.regrow.length) return;
    st.regrow = st.regrow.filter(g => {
      if (!now && st.t < g.t) return true;
      const X = g.x * T + 8, Y = g.y * T + 14;
      if (!now && st.ents.concat([st.p]).some(o => o && !o.dead && (o === st.p || o.enemy || o.solid) && Math.abs(o.x - X) < 14 && Math.abs(o.y - Y) < 14)) { g.t = st.t + 1; return true; }
      if (st.grid[g.y][g.x] === '2') { st.grid[g.y][g.x] = '1'; if (!now) { fx_(X, Y - 6, 'leaf'); sfx(420, 0.12, 'triangle', 0.02, 300); } }
      return false;
    });
  }
  // 迷宮重做過（地圖的 ver 比存檔記的新）：這座迷宮的房間、門、機關、小鑰匙全部重來；拿過的道具、大鑰匙、地圖、羅盤、打倒的魔王照樣算
  const DUN_FLAGS = ['rm', 'clr', 'dr', 'cr', 'bz', 'qz', 'mz', 'lt', 'lg', 'sw', 'gb', 'sd', 'oz', 'ch', 'pg', 'pz', 'pl', 'az', 'bp', 'og', 'mk', 'rev', 'hid', 'lf', 'gr', 'sl', 'keys'];
  // 迷宮的入口：別張地圖走進這座迷宮時的落點 [x, y, 方向]（野外地圖沒有，回傳 null）
  function dunEntry(name) {
    if (!G.maps[name] || !G.maps[name].dungeon) return null;
    for (const k in G.maps) for (const e of G.maps[k].exits || []) if (e.to === name && e.tx != null) return [e.tx, e.ty, e.dir != null ? e.dir : 1];
    for (const k in G.maps) { const v = G.maps[k].vortex; if (v && v.to === name) return [v.tx, v.ty, 0]; } // 蜃氣古城：從沙漠的流沙漩渦掉進去
    return null;
  }
  function migrateDun(name, d) {
    const f = st.flags; for (const k of Object.keys(f)) if (DUN_FLAGS.some(p => k.startsWith(p + '_' + name))) delete f[k];
    for (const e of d.ents) { if (e.type === 'chest' && e.item === 'key') delete f[e.id]; if ((e.type === 'pot' || e.type === 'block') && e.key) delete f['pk_' + e.key]; } // 小鑰匙要能重新拿
    f['ver_' + name] = d.ver;
  }
  // 瞬間移動到同一座迷宮的另一個地方（樓梯、掉洞、升降台）：換房間、重放妖怪；換了樓層就提示是哪一層
  function warpTo(tx, ty, dir) {
    const p = st.p, f0 = floorOf(st.room);
    p.x = tx * T + 8; p.y = ty * T + 14; if (dir != null) p.dir = dir; p.safe = [p.x, p.y];
    p.atk = 0; p.kt = 0; p.whirl = 0; p.spin = 0; p.pole = null; p.leap = null; p.dash = null; p.air = 0; p.ivx = 0; p.ivy = 0; p.sinkT = 0; stopCharge(p);
    st.ents = st.ents.filter(e => e.type !== 'shot' && e.type !== 'fx' && e.type !== 'thunder' && e.type !== 'flag' && e.type !== 'puddle' && e.type !== 'wave');
    st.room = roomAt(p.x, p.y); enterRoom(); camTarget(true);
    const fl = G.maps[st.map].floors, f1 = floorOf(st.room); if (fl && f1 >= 0 && f1 !== f0) toast(`${G.maps[st.map].name}　${fl[f1].name}`, 2);
  }
  // 打得到嗎：一般敵人看身體中心；魔王很高，看「從腳到頭的那條直線」離攻擊點多遠
  function reach(e, cx, cy, r, round) {
    if ((e.boss && e.kind === 'demon') || e.type === 'dclone') { const a = e.type === 'dclone' ? (e.owner ? e.owner.air : 12) : e.air || 0, h = e.state === 'stun' || e.dying ? 50 : 62; return Math.abs(e.x - cx) < r + 15 && cy > e.y - a - h - r && cy < e.y - a + 4 + r; } // 幻天魔君（和分身）：又高又瘦，飄在半空
    if (e.boss && e.kind === 'catfish') { const w = e.state === 'stun' || e.state === 'fly' || e.state === 'hop' ? 22 : 18, h = e.state === 'stun' ? 18 : 24; return Math.abs(e.x - cx) < r + w && cy > e.y - h - r && cy < e.y + r; }
    if (e.boss && e.kind === 'mecha') return e.state === 'prone' ? Math.abs(e.x - cx) < r + 26 && cy > e.y - 34 - r && cy < e.y + 8 + r : Math.abs(e.x - cx) < r + 20 && cy > e.y - 58 - r && cy < e.y + r; // 木甲將軍：又高又寬（撲倒時看整個背）
    if (e.boss && e.kind === 'toad') { const a = e.air || 0; return Math.abs(e.x - cx) < r + 26 && cy > e.y - a - 34 - r && cy < e.y - a + r; } // 蟾蜍王：又寬又矮（跳起來時看身體）
    if (e.boss && e.kind === 'drum') return Math.abs(e.x - cx) < r + 24 && cy > e.y - 44 - r && cy < e.y + r; // 雷鼓獸：又寬又高
    if (e.boss && e.kind === 'queen') return Math.abs(e.x - cx) < r + 24 && cy > e.y - 34 - r && cy < e.y + r; // 沙蠍女王：又寬又矮
    if (e.boss && e.kind === 'wolf') return Math.abs(e.x - cx) < r + 20 && cy > e.y - (e.air || 0) - 28 - r && cy < e.y - (e.air || 0) + r; // 霜狼：又寬又矮
    if (e.boss && e.kind === 'crow') { const a = e.air || 0, yy = Math.max(e.y - a - 28, Math.min(e.y - a - 4, cy)); return Math.hypot(e.x - cx, yy - cy) < r + 14; } // 飛在空中：看身體（離地 air 高）
    if (e.boss) { const yy = Math.max(e.y - 38, Math.min(e.y - 6, cy)); return Math.hypot(e.x - cx, yy - cy) < r + 10; }
    return round ? Math.hypot(e.x - cx, e.y - 7 - cy) < r : Math.abs(e.x - cx) < r && Math.abs(e.y - 7 - cy) < r;
  }
  // 霹靂彈爆炸：傷到範圍內的妖怪（4 點）和主角自己，打破所有罐子（灰罐也一樣），炸開裂石，劈開草叢
  function explode(x, y) {
    const p = st.p; fx_(x, y, 'boom'); st.quake = 0.3;
    sfx(70, 0.5, 'sawtooth', 0.08, -40); sfx(140, 0.25, 'square', 0.05, -110);
    for (const o of st.ents) if (o.enemy && !o.dead && reach(o, x, y, 26, true)) damage(o, 4, x, y, 'bomb');
    for (const o of st.ents) if (o.pot && !o.dead && Math.hypot(o.x - x, o.y - 7 - y) < 26) { o.grey = false; breakPot(o); }
    if (Math.hypot(p.x - x, p.y - 7 - y) < 22) hurt(2, x, y);
    let found = false; const todo = [], floor = G.maps[st.map].indoor ? 'k' : '_';
    for (let ty = Math.floor(y / T) - 2; ty <= Math.floor(y / T) + 2; ty++) for (let tx = Math.floor(x / T) - 2; tx <= Math.floor(x / T) + 2; tx++) if (tileAt(tx, ty) === 'v' && Math.hypot(tx * T + 8 - x, ty * T + 8 - y) <= 28) todo.push([tx, ty]);
    while (todo.length) { // 相連的裂石（例如擋住通道的兩顆）一起炸開
      const [tx, ty] = todo.pop(); if (tileAt(tx, ty) !== 'v') continue;
      st.grid[ty][tx] = floor; st.flags['cr_' + st.map + '_' + tx + '_' + ty] = true; fx_(tx * T + 8, ty * T + 8, 'puff'); fx_(tx * T + 8, ty * T + 4, 'rubble'); found = true;
      todo.push([tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]);
    }
    if (found) [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, 0.1, 'triangle', 0.045), 250 + i * 100));
    for (let a = 0; a < 8; a++) cutAt(x + Math.cos(a * Math.PI / 4) * 16, y + Math.sin(a * Math.PI / 4) * 16);
  }

  // ───────────── 雷（第 7 區：鳴雷山、雷音塔） ─────────────
  // 打雷：落點先亮起一圈光（預兆 warn 秒），然後一道雷劈下來
  // 引雷：落點附近插著雷令旗 → 雷被旗子引過去（旗子燒掉）；再看附近有沒有雷樁 → 雷被雷樁吸過去（雷樁充電，旁邊的人不會被劈到）
  // 打中的地方：主角在正下方受傷，附近的妖怪受傷（石像兵的石殼裂開），雷鼓獸背上的鼓被打中就會麻掉
  function addThunder(x, y, delay, warn) { st.ents.push({ type: 'thunder', x, y, t: -(delay || 0), warn: warn == null ? 0.9 : warn, hit: false, seed: Math.floor(Math.random() * 97) }); }
  function strike(e) {
    const p = st.p; let post = false;
    const fl = st.ents.find(o => o.type === 'flag' && !o.dead && Math.hypot(o.x - e.x, o.y - e.y) < 40);
    if (fl) { e.x = fl.x; e.y = fl.y; fl.dead = true; }
    let best = null, bd = 30;
    for (let ty = Math.floor(e.y / T) - 3; ty <= Math.floor(e.y / T) + 3; ty++) for (let tx = Math.floor(e.x / T) - 3; tx <= Math.floor(e.x / T) + 3; tx++) {
      const c = tileAt(tx, ty); if (c !== 'e' && c !== 'g' && c !== '[') continue; // 還沒充電的升降台也會把雷吸過去
      const d = Math.hypot(tx * T + 8 - e.x, ty * T + 15 - e.y); if (d < bd) { bd = d; best = [tx, ty]; }
    }
    if (best) { e.x = best[0] * T + 8; e.y = best[1] * T + 15; post = true; }
    e.hit = true; st.flash = 0.3; st.quake = Math.max(st.quake || 0, 0.2); fx_(e.x, e.y - 4, 'zap');
    sfx(55, 0.7, 'sawtooth', 0.08, -25); sfx(1900, 0.12, 'square', 0.035, -1700); setTimeout(() => sfx(70, 0.5, 'sawtooth', 0.05, -30), 90);
    if (post) { if (tileAt(best[0], best[1]) === '[') chargeLift(best[0], best[1]); else chargePost(best[0], best[1]); return; }
    if (Math.hypot(p.x - e.x, p.y - e.y) < 12 && !p.dash) hurt(2, e.x, e.y + 6);
    for (const o of st.ents) if (o.enemy && !o.dead && !o.boss && !o.under && Math.hypot(o.x - e.x, o.y - e.y) < 26) damage(o, 3, e.x, e.y, 'thunder');
    const b = st.ents.find(o => o.boss && o.kind === 'drum' && !o.dead && !o.dying);
    if (b && ['walk', 'beat', 'swipe', 'charge', 'bonk', 'recover'].includes(b.state) && Math.hypot(b.x - e.x, (b.y - e.y) * 1.2) < 38) drumShock(b);
    hitPots(e.x, e.y - 7, 16, true);
    for (let ty = Math.floor(e.y / T) - 1; ty <= Math.floor(e.y / T) + 1; ty++) for (let tx = Math.floor(e.x / T) - 1; tx <= Math.floor(e.x / T) + 1; tx++) if (tileAt(tx, ty) === 'U') lightBrazier(tx, ty);
  }
  // 升降台（地圖的 lifts：[[x1, y1, x2, y2]]，兩頭都是升降台）：還沒電時（[）動不了；被雷打中就充飽電（]，兩頭一起，記在 flags），之後站上去就到另一頭（跟樓梯一樣）
  function chargeLift(tx, ty) {
    const d = G.maps[st.map], i = (d.lifts || []).findIndex(l => (l[0] === tx && l[1] === ty) || (l[2] === tx && l[3] === ty)); if (i < 0) return;
    const l = d.lifts[i]; st.grid[l[1]][l[0]] = ']'; st.grid[l[3]][l[2]] = ']'; st.flags['lf_' + st.map + i] = true;
    fx_(tx * T + 8, ty * T + 4, 'zap'); fx_(tx * T + 8, ty * T - 4, 'spark'); sfx(880, 0.3, 'square', 0.03, 600);
    [523, 659, 784, 1047].forEach((n, k) => setTimeout(() => sfx(n, k === 3 ? 0.3 : 0.1, 'triangle', 0.045), 250 + k * 110));
    toast(d.liftMsg || '升降台充飽了電，嗡嗡作響——站上去就動了！', 2.6);
  }
  // 雷樁充電（e → g，記在 flags）；同一組的雷樁全部充飽 → 打開那一組的雷門；迷宮房間裡的雷樁全部充飽 → 充電寶箱出現
  const roomHasUncharged = r => { for (let y = r.ry * RH; y < (r.ry + 1) * RH; y++) for (let x = r.rx * RW; x < (r.rx + 1) * RW; x++) if (tileAt(x, y) === 'e') return true; return false; };
  function chargePost(tx, ty) {
    if (tileAt(tx, ty) !== 'e') return;
    const d = G.maps[st.map], jingle = () => [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, i === 3 ? 0.3 : 0.1, 'triangle', 0.045), 250 + i * 110));
    st.grid[ty][tx] = 'g'; st.flags['ch_' + st.map + '_' + tx + '_' + ty] = true; fx_(tx * T + 8, ty * T - 10, 'spark'); sfx(880, 0.3, 'square', 0.03, 600);
    let msg = null;
    (d.posts || []).forEach((g, i) => {
      if (st.flags['pg_' + st.map + i] || !g.need.every(([x, y]) => tileAt(x, y) === 'g')) return;
      st.flags['pg_' + st.map + i] = true; for (const [x, y, c] of g.set) { st.grid[y][x] = c; fx_(x * T + 8, y * T + 8, 'zap'); fx_(x * T + 8, y * T + 6, 'puff'); }
      msg = g.msg;
    });
    if (msg) { jingle(); toast(msg, 2.6); return; }
    const r = roomAt(tx * T + 8, ty * T + 8);
    if (d.dungeon && !roomHasUncharged(r)) for (const e of st.ents) if (e.type === 'chest' && e.hidden && e.charge && rkey(roomAt(e.x, e.y)) === rkey(r)) { e.hidden = false; fx_(e.x, e.y - 8, 'puff'); fx_(e.x, e.y - 8, 'zap'); jingle(); toast('雷樁全部充飽了電！寶箱出現了！', 2.4); return; }
    if (!st.flags.chhint) { st.flags.chhint = true; toast('雷樁吸飽了雷，發出藍光！', 2); }
  }
  // 雷令旗：插下 0.7 秒後，天上打一道雷到旗子上
  function plantFlag(p) {
    const D = DIRS[p.dir]; let at = [p.x, p.y + 1];
    for (const d of [14, 9]) { const x = p.x + D[0] * d, y = p.y + D[1] * d + (D[1] < 0 ? 0 : 1); if (canStand({}, x, y)) { at = [x, y]; break; } }
    st.ents.push({ type: 'flag', x: at[0], y: at[1], t: 0 }); stopCharge(p); fx_(at[0], at[1] - 2, 'puff');
    sfx(400, 0.1, 'square', 0.03, -150); setTimeout(() => sfx(1200, 0.3, 'sine', 0.025, 400), 120);
  }
  // 風火輪（寶物，不用裝備）：按 {dash} 往前猛衝；衝完有一小段冷卻，不能一直連衝
  function dashGo(p) {
    if (!st.flags.wheel) return; // 還沒拿到風火輪：按 {dash} 沒有作用
    if (p.dash || (p.dashCd || 0) > 0) return; const D = DIRS[p.dir]; stopCharge(p);
    p.dash = { t: 0, dur: 0.32, dx: D[0], dy: D[1], hit: [] }; sfx(300, 0.3, 'sawtooth', 0.04, 600); fx_(p.x, p.y - 2, 'puff');
  }
  // 風火輪：往前猛衝 0.32 秒（撞到牆就停）；衝的時候碰到妖怪不受傷，每隻妖怪撞一次（2 點傷害、撞開）；熔岩和流沙衝得過去
  function updateDash(p, dt) {
    const q = p.dash; q.t += dt;
    if (!move(p, q.dx * 260 * dt, q.dy * 260 * dt)) q.t = q.dur;
    q.fx = (q.fx || 0) - dt; if (q.fx <= 0) { q.fx = 0.04; fx_(p.x - q.dx * 6, p.y - 2, 'burn'); }
    for (const e of st.ents) if (e.enemy && !e.dead && !e.under && !q.hit.includes(e) && reach(e, p.x + q.dx * 6, p.y - 7 + q.dy * 6, 11, true)) { q.hit.push(e); damage(e, 2, p.x - q.dx * 12, p.y - q.dy * 12, 'dash'); }
    hitPots(p.x + q.dx * 6, p.y - 7 + q.dy * 6, 10);
    if (q.t >= q.dur) { p.dash = null; p.dashCd = 0.2; }
  }

  // ───────────── 毒（第 8 區：幽影沼澤、毒瘴洞） ─────────────
  // 泡在毒沼裡：一直扣血（每 0.5 秒半顆心，不會被擊退），連續泡超過 1.2 秒就被毒氣嗆到，退回剛才站穩的地方
  // 所以寬寬的毒沼用走的過不去，要踩風火輪一口氣衝過去；帶著避毒珠就不怕
  function soakPoison(p, dt) {
    p.psnT = (p.psnT || 0) + dt; p.psnTick = (p.psnTick || 0) + dt;
    if (Math.random() < dt * 10) fx_(p.x + (Math.random() - 0.5) * 14, p.y - 1, 'bubble');
    if (!st.flags.psnhint) { st.flags.psnhint = true; toast('是毒沼！泡在裡面會一直扣血！', 2.2); }
    if (p.psnTick >= 0.5) { p.psnTick = 0; poisonHit(p); if (p.hp <= 0) return; }
    if (p.psnT >= 1.2) {
      p.psnT = 0; p.psnTick = 0; p.x = p.safe[0]; p.y = p.safe[1]; p.kt = 0.35; p.kvx = 0; p.kvy = 0; fx_(p.x, p.y - 8, 'puff'); sfx(140, 0.3, 'sawtooth', 0.04, -60);
      st.flags.psnN = (st.flags.psnN || 0) + 1;
      toast(st.flags.psnN < 2 ? '被毒氣嗆到，退回岸上了！' : st.flags.wheel ? '毒沼太寬，用走的過不去……按 {dash} 踩著風火輪一口氣衝過去吧！' : '毒沼太寬，用走的過不去……要是能一口氣衝過去就好了。', 2.6);
    }
  }
  // 毒傷：扣半顆心，不會被擊退（毒沼、蟾蜍王的毒水窪）
  function poisonHit(p) {
    if (p.inv > 0) return;
    p.hp -= 1; p.inv = 0.4; stopCharge(p); st.hurtFx = Math.max(st.hurtFx || 0, 0.2); sfx(200, 0.12, 'square', 0.035, -100);
    if (p.hp <= 0) playerDown();
  }
  // 淨瓶的淨水飛過的地方：腳下那一格和周圍一圈的毒沼淨化成清水（記在 flags）；迷宮房間裡的毒沼全部淨化乾淨 → 淨化寶箱出現
  const roomHasPoison = r => { for (let y = r.ry * RH; y < (r.ry + 1) * RH; y++) for (let x = r.rx * RW; x < (r.rx + 1) * RW; x++) if (tileAt(x, y) === 'p') return true; return false; };
  function purifyAround(tx, ty) {
    let n = 0;
    for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
      if (tileAt(x, y) !== 'p') continue;
      st.grid[y][x] = 't'; st.flags['pz_' + st.map + '_' + x + '_' + y] = true; fx_(x * T + 8, y * T + 10, 'purify'); n++;
    }
    if (!n) return;
    sfx(1200 + Math.random() * 400, 0.08, 'sine', 0.02, 300);
    const r = roomAt(tx * T + 8, ty * T + 8);
    if (dun() && !roomHasPoison(r)) for (const e of st.ents) if (e.type === 'chest' && e.hidden && e.pure && rkey(roomAt(e.x, e.y)) === rkey(r)) { e.hidden = false; fx_(e.x, e.y - 8, 'puff'); fx_(e.x, e.y - 8, 'spark'); [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => sfx(f, i === 3 ? 0.3 : 0.1, 'triangle', 0.045), 200 + i * 110)); toast('毒水全部淨化乾淨了！寶箱出現了！', 2.4); return; }
    if (!st.flags.pzhint) { st.flags.pzhint = true; toast('毒沼被淨化成清水了！', 2); }
  }
  // 毒泉源頭（*）被淨水打中：淨化成清澈的泉眼（-），記成開關 sw_（地圖的 mechs 用它讓整批毒水退掉）
  function purifySource(tx, ty) {
    st.grid[ty][tx] = '-'; st.flags['sw_' + st.map + '_' + tx + '_' + ty] = true;
    for (let k = 0; k < 6; k++) fx_(tx * T + 8 + (Math.random() - 0.5) * 20, ty * T + 6 + (Math.random() - 0.5) * 12, 'purify'); fx_(tx * T + 8, ty * T + 4, 'splash');
    sfx(1200, 0.3, 'sine', 0.04, 400); st.quake = 0.3;
  }
  // 毒瘴（a）被淨水化掉：相連的一起化掉（記在 flags）
  function dissolveToxic(tx, ty) {
    const todo = [[tx, ty]], floor = G.maps[st.map].indoor ? 'k' : '_';
    while (todo.length) {
      const [x, y] = todo.pop(); if (tileAt(x, y) !== 'a') continue;
      st.grid[y][x] = floor; st.flags['az_' + st.map + '_' + x + '_' + y] = true; fx_(x * T + 8, y * T + 8, 'purify'); fx_(x * T + 8, y * T + 4, 'puff');
      todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    sfx(900, 0.5, 'sine', 0.035, -500); [523, 659, 784].forEach((n, i) => setTimeout(() => sfx(n, 0.1, 'triangle', 0.04), 300 + i * 100)); toast('毒瘴被淨水化掉了！');
  }
  // 泥怪被打散：分成兩團小泥怪，往兩邊彈開
  // 乾坤圈卡住刀輪閘：連在一起的刀輪閘全部散開，變成地板（記在 flags）
  function jamBlades(tx, ty) {
    const floor = G.maps[st.map].indoor ? 'k' : '_', q = [[tx, ty]];
    while (q.length) { const [x, y] = q.pop(); if (tileAt(x, y) !== '%') continue; st.grid[y][x] = floor; st.flags['gb_' + st.map + '_' + x + '_' + y] = true; fx_(x * T + 8, y * T + 2, 'spark'); fx_(x * T + 8, y * T + 8, 'puff'); q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    st.quake = 0.2; sfx(1500, 0.06, 'square', 0.04, -900); sfx(150, 0.4, 'sawtooth', 0.04, -60);
    toast('乾坤圈卡住了刀輪，刀輪閘整個散開了！', 2.2);
  }
  function mudSplit(e) {
    countKill(e);
    e.dead = true; fx_(e.x, e.y - 6, 'mudsplat'); sfx(160, 0.2, 'sawtooth', 0.035, -60);
    for (const s of [-1, 1]) { const x = canStand({}, e.x + s * 10, e.y) ? e.x + s * 10 : e.x; st.ents.push({ type: 'mudlet', x, y: e.y, hp: 1, enemy: true, poison: true, flash: 0.2, kt: 0.2, kvx: s * 90, kvy: 0, t: Math.random(), room: e.room, bounds: e.bounds }); }
    if (!st.flags.mdhint) { st.flags.mdhint = true; toast('泥怪被打散，分成了兩團小泥怪！', 2.2); }
  }
  // 毒菇噴出一圈毒孢子：身邊一圈都會受傷
  function sporeBurst(e) {
    const p = st.p; fx_(e.x, e.y - 8, 'spore'); sfx(260, 0.35, 'sawtooth', 0.025, -120);
    if (Math.hypot(p.x - e.x, (p.y - e.y) * 1.3) < 30) hurt(2, e.x, e.y);
  }

  // ───────────── 魔王（共通） ─────────────
  // 每隻魔王的血量和初始設定（kind 寫在地圖的魔王資料上）
  const BOSS = {
    bamboo: { hp: 20, init: () => ({ solid: true }) },
    catfish: { hp: 20, init: d => { // 水池範圍（房間內座標）換成像素；從水池中央浮出來
      const r = roomOfDef(d), [px, py, pw, ph] = d.pool, x0 = (r.rx * RW + px) * T, y0 = (r.ry * RH + py) * T;
      return { pool: { x0, y0, x1: x0 + pw * T, y1: y0 + ph * T }, riseT: 2, cnt: 0, mouth: 0 };
    } },
    crow: { hp: 20, init: () => ({ air: 120, vis: 1, riseT: 2.4, tinks: 0 }) }, // 從天上降下來
    wolf: { hp: 20, init: () => ({ air: 90, vis: 1, riseT: 1.6, tinks: 0, armor: true, melt: 0, face: -1 }) }, // 從上面跳下來
    general: { hp: 20, init: () => ({ riseT: 2.2, tinks: 0, shade: false, face: -1, dT: 0, wind: 0.65 }) }, // 從土裡爬出來
    queen: { hp: 20, init: () => ({ riseT: 2.2, tinks: 0, n: 0, face: -1 }) }, // 從沙裡鑽出來
    drum: { hp: 20, init: () => ({ riseT: 1.6, tinks: 0, face: -1 }) }, // 一道雷打下來，現出身形
    toad: { hp: 20, init: () => ({ air: 140, vis: 1, riseT: 1.4, tinks: 0, face: -1, noGape: 0 }) }, // 從洞頂掉下來
    mecha: { hp: 20, init: () => ({ vis: 1, riseT: 1.6, tinks: 0, face: -1, acts: 0, arm: 1 }) }, // 一動也不動，眼睛亮起來才開始動
    demon: { hp: 30, init: () => ({ vis: 0, riseT: 2.2, tinks: 0, face: -1, acts: 0, air: 14, elem: null, barrier: false, orbMiss: 0 }) } // 從一團黑氣裡慢慢現出身形
  };
  const BOSS_SPOTS = [[0.5, 0.45], [0.25, 0.5], [0.75, 0.5], [0.35, 0.8], [0.65, 0.8], [0.5, 0.68]];
  function bossIntro(e) {
    st.banner = { s: e.name, t: 2.6 }; e.shake = 2.2; e.hinted = false;
    sfx(55, 1.2, 'sawtooth', 0.06, 20); setTimeout(() => sfx(82, 0.8, 'sawtooth', 0.05, -20), 500);
    if (e.kind === 'catfish') { fx_(e.x, e.y - 4, 'splash'); sfx(300, 0.5, 'sine', 0.04, -200); }
    if (e.kind === 'crow') sfx(900, 0.7, 'sawtooth', 0.035, -500); // 一聲尖銳的鴉啼
    if (e.kind === 'wolf') { sfx(330, 1.1, 'sine', 0.04, 260); setTimeout(() => sfx(590, 0.9, 'sine', 0.035, -200), 400); } // 狼嚎
    if (e.kind === 'general') { sfx(60, 1.4, 'sawtooth', 0.05, 30); setTimeout(() => sfx(110, 0.9, 'square', 0.03, -40), 700); } // 低沉的嘶吼
    if (e.kind === 'queen') { sfx(700, 0.9, 'sawtooth', 0.025, -500); fx_(e.x, e.y - 4, 'sand'); st.quake = 0.4; } // 嘶——的一聲，沙子噴起來
    if (e.kind === 'mecha') { [0, 1, 2].forEach(i => setTimeout(() => sfx(180 - i * 30, 0.15, 'square', 0.04, -40), i * 220)); setTimeout(() => sfx(320, 0.5, 'sawtooth', 0.03, 200), 700); } // 喀、喀、喀——嗡
    if (e.kind === 'toad') { sfx(110, 0.6, 'square', 0.04, -40); setTimeout(() => sfx(90, 0.5, 'square', 0.04, -30), 380); } // 呱——呱——
    if (e.kind === 'demon') { sfx(140, 2, 'sine', 0.05, -60); setTimeout(() => sfx(70, 1.4, 'sawtooth', 0.04, 30), 600); setTimeout(() => [659, 622, 587].forEach((n, i) => setTimeout(() => sfx(n, 0.5, 'sine', 0.02, -40), i * 260)), 1100); } // 低沉的嗡鳴，接著三聲詭異的鐘音
    if (e.kind === 'drum') { addThunder(e.x, e.y, 0.1, 0.3); setTimeout(() => [0, 1, 2].forEach(i => setTimeout(() => sfx(65, 0.2, 'square', 0.06, 20), i * 160)), 700); } // 一道雷打在牠身上，接著咚咚咚三聲鼓
  }
  // 魔王共通：倒下的演出、依種類分派
  function updateBoss(e, dt) {
    if (e.dying) {
      e.dying -= dt; e.boomT = (e.boomT || 0) - dt;
      if (e.boomT <= 0 && e.dying > 0.4) { e.boomT = 0.24; fx_(e.x + (Math.random() - 0.5) * 30, e.y - 6 - Math.random() * (e.kind === 'catfish' ? 16 : e.kind === 'crow' || e.kind === 'wolf' || e.kind === 'queen' ? 22 : 36), 'boom'); sfx(80 + Math.random() * 60, 0.3, 'sawtooth', 0.05, -40); }
      e.vis = Math.max(0, Math.min(1, e.dying / 1.2));
      if (e.dying <= 0) bossDead(e);
      return;
    }
    e.shake = Math.max(0, e.shake - dt);
    e.st += dt;
    if (e.kind === 'demon') updateDemon(e, dt); else if (e.kind === 'mecha') updateMecha(e, dt); else if (e.kind === 'toad') updateToad(e, dt); else if (e.kind === 'drum') updateDrum(e, dt); else if (e.kind === 'queen') updateQueen(e, dt); else if (e.kind === 'catfish') updateCatfish(e, dt); else if (e.kind === 'general') updateGeneral(e, dt); else if (e.kind === 'wolf') updateWolf(e, dt); else if (e.kind === 'crow') updateCrow(e, dt); else updateBamboo(e, dt);
  }
  // 打不痛的時候：冒火花、「鏘」一聲；第一次順便給個提示
  function bossTink(e) {
    if (!e.tink || st.t - e.tink > 0.25) { e.tink = st.t; fx_(e.x, e.y - 12, 'spark'); sfx(1400, 0.05, 'square', 0.03, -500); }
    if (!e.hinted && e.kind === 'catfish') { e.hinted = true; toast('攻擊被滑溜溜的厚皮彈開了！', 2.4); }
    if (e.kind === 'queen') { // 沙蠍女王：第一次提示打不進去；一直打不進去的話，提示用芭蕉扇
      e.tinks++;
      if (!e.hinted) { e.hinted = true; toast('沙蠍女王的硬殼刀槍不入！', 2.4); }
      else if (e.tinks === 6) toast(st.p.items.includes('fan') ? '趁牠鑽進沙裡時，用芭蕉扇把沙吹開！' : '要是有東西能把牠從沙裡吹出來……（古城裡好像藏著一把扇子）', 3);
    }
    if (e.kind === 'general') { // 殭屍將軍：第一次提示打不到；一直打不到的話，提示點燈
      e.tinks++;
      if (!e.hinted) { e.hinted = true; toast('四周太暗了，攻擊打不到躲在黑暗裡的殭屍將軍！', 2.4); }
      else if (e.tinks === 6) toast(st.p.items.includes('lamp') ? '用火葫蘆點亮燭台，或用長明燈照亮四周！' : '用火葫蘆點亮燭台，讓牠無處可躲！', 3);
    }
    if (e.kind === 'wolf') { // 霜狼：第一次提示打不進去；一直打不進去的話，提示用火
      e.tinks++;
      if (!e.hinted) { e.hinted = true; toast('霜狼全身包著厚厚的冰甲，攻擊打不進去！', 2.4); }
      else if (e.tinks === 8) toast(st.p.items.includes('fire') ? '用火葫蘆的火，融化牠的冰甲！' : '要是有火能融化冰甲……（火葫蘆在熔岩窟）', 3);
    }
    if (e.kind === 'demon') { // 幻天魔君：第一次說明這一招怎麼破；一直打不進去的話，再提示一次要用哪樣法寶
      e.tinks++;
      if (!e.hinted || e.tinks % 6 === 0) { e.hinted = true; toast(demonHint(e, e.tinks >= 6), 3); }
    }
    if (e.kind === 'mecha') { // 木甲將軍：第一次提示打不進去；一直打不進去的話，提示用乾坤圈
      e.tinks++;
      if (!e.hinted) { e.hinted = true; toast('木甲將軍全身木甲，刀棍打上去只會鏗一聲！', 2.4); }
      else if (e.tinks === 6) toast(st.p.items.includes('ring') ? '用乾坤圈卡住牠身上轉個不停的齒輪！' : '牠胸口的大齒輪轉個不停……要是有什麼卡得住就好了。', 3);
    }
    if (e.kind === 'toad') { // 蟾蜍王：第一次提示打不進去；一直打不進去的話，提示張嘴時用淨瓶
      e.tinks++;
      if (!e.hinted) { e.hinted = true; toast('蟾蜍王的皮又厚又黏，攻擊都滑開了！', 2.4); }
      else if (e.tinks === 6) toast(st.p.items.includes('vase') ? '趁牠張大嘴巴的時候，用淨瓶把淨水灑進牠的喉嚨！' : '牠張大嘴巴的時候，喉嚨深處好像就是罩門……', 3);
    }
    if (e.kind === 'drum') { // 雷鼓獸：第一次提示打不進去；一直打不進去的話，提示引雷
      e.tinks++;
      if (!e.hinted) { e.hinted = true; toast('雷鼓獸全身繃緊，攻擊被彈開了！', 2.4); }
      else if (e.tinks === 6) toast(st.p.items.includes('flag') ? '插下雷令旗，把雷引到牠背上的鼓！' : '讓牠自己召來的雷，打在牠背上的鼓……', 3);
    }
    if (e.kind === 'crow') { // 火鴉王：第一次提示打不進去；一直打不進去的話，提示用水
      e.tinks++;
      if (!e.hinted) { e.hinted = true; toast('火鴉王全身是火，攻擊打不進去！', 2.4); }
      else if (e.tinks === 8) toast(st.p.items.includes('water') ? '用水龍珠的水彈，澆熄牠身上的火！' : '要是有水能澆熄牠的火……（水龍珠在河底水府）', 3);
    }
  }

  // ───────────── 魔王：火鴉王（熔岩窟） ─────────────
  // 一直在空中飛，全身冒火：棍子、炸彈都打不進去。弱點是水：用水龍珠的水彈打中牠，火被澆熄，牠會掉到地上暈倒，這時才打得痛
  //   扇形火球：張開翅膀抖一下（預兆），射出一排火球　　俯衝：主角腳下先出現紅色瞄準圈（預兆），再直直衝下來
  //   火羽（第 2 階段）：地面先出現橘色光圈（預兆），過一下噴出火柱
  // 暈倒時會掉一顆法力珠（水彈要耗法力）；醒來時全身爆出火焰，靠太近會被燙到。血量一半以下進第 2 階段：火球兩輪、連續俯衝、加上火羽
  // 醒來後火勢正旺（第 1 階段 4.5 秒、第 2 階段 6 秒，身上的火燒成白熱）：這段時間水彈澆不熄，一定要先躲過牠幾招；暈倒 2.4／2 秒
  function crowGo(e, s) { e.state = s; e.st = 0; e.fired = 0; e.shake = { fan: 0.5, rain: 0.6, reignite: 0.7 }[s] || 0; if (e.shake) sfx(300, 0.12, 'sawtooth', 0.025, 200); }
  function crowSpot(e) { const b = e.bounds; return [b[0] + 24 + Math.random() * (b[2] - b[0] - 48), b[1] + 40 + Math.random() * (b[3] - b[1] - 90)]; } // 在房間中上方盤旋
  function crowGround(e) { // 離目前位置最近、身體放得下的地面（不是柱子、不是熔岩），暈倒時掉在那裡
    const b = e.bounds, ok = (x, y) => canStand({}, x - 8, y) && canStand({}, x + 8, y); let best = [e.x, e.y], bd = 1e9;
    for (let y = b[1] + 8; y < b[3]; y += 8) for (let x = b[0] + 10; x < b[2] - 8; x += 8) { const d = Math.hypot(x - e.x, y - e.y); if (d < bd && ok(x, y)) { bd = d; best = [x, y]; } }
    return best;
  }
  function crowDouse(e) {
    if (!['hover', 'fan', 'swoop', 'climb', 'rain'].includes(e.state)) return bossTink(e);
    if (e.blaze > 0) { // 剛醒來火勢正旺：水彈一碰到就蒸發，要先躲過牠幾招、等火勢弱下來
      fx_(e.x, e.y - e.air - 14, 'steam'); sfx(1200, 0.25, 'sine', 0.03, -900);
      if (!e.blzHint) { e.blzHint = true; toast('火燒得正旺，水一碰到就蒸發了！等火勢弱一點再澆！', 2.8); }
      return;
    }
    e.hp -= 1; e.flash = 0.3; if (e.hp <= 0) return bossDown(e); // 水彈本身也有一點點傷害
    const g = crowGround(e); e.fx0 = e.x; e.fy0 = e.y; e.a0 = e.air; e.gx = g[0]; e.gy = g[1]; crowGo(e, 'fall');
    fx_(e.x, e.y - e.air - 14, 'steam'); fx_(e.x, e.y - e.air - 8, 'splash'); sfx(900, 0.4, 'sine', 0.04, -700); sfx(200, 0.5, 'sawtooth', 0.02, -100);
    toast('火被澆熄了！快攻擊！', 2);
  }
  function updateCrow(e, dt) {
    const p = st.p, fast = e.phase >= 2 ? 0.75 : 1;
    if (e.blaze > 0) e.blaze -= dt;
    if (e.phase === 1 && e.hp <= e.max * 0.5) { e.phase = 2; toast(`${e.name}發怒了！`); sfx(90, 0.6, 'sawtooth', 0.06, 60); }
    const toward = (tx, ty, sp) => { const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy); if (d > 1) { const s = Math.min(d, sp * dt); e.x += dx / d * s; e.y += dy / d * s; } };
    const fly = () => { crowGo(e, 'hover'); e.goal = crowSpot(e); };
    switch (e.state) {
      case 'rise': // 開場：從天上慢慢降下來
        e.air = 30 + 90 * Math.max(0, 1 - e.st / e.riseT); e.under = e.st < e.riseT;
        if (e.st >= e.riseT) { e.under = false; fly(); }
        break;
      case 'hover': // 盤旋：慢慢飛到房間裡的某個位置，再選一個招式
        toward(e.goal[0], e.goal[1], 60); e.air += (30 - e.air) * Math.min(1, dt * 4);
        if (e.st >= 1.1 * fast) { const opt = ['fan', 'swoop']; if (e.phase >= 2) opt.push('rain'); const c = opt.filter(s => s !== e.last); e.last = c[Math.floor(Math.random() * c.length)]; crowGo(e, e.last); }
        break;
      case 'fan': { // 扇形火球：第 1 階段 5 顆，第 2 階段 7 顆、連射兩輪
        const volleys = e.phase >= 2 ? 2 : 1;
        if (e.fired < volleys && e.st >= 0.5 + e.fired * 0.45) {
          e.fired++; const n = e.phase >= 2 ? 7 : 5, sy = e.y - e.air - 12, a0 = Math.atan2(p.y - 7 - sy, p.x - e.x) + (e.fired === 2 ? 0.13 : 0);
          for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.26; st.ents.push({ type: 'shot', kind: 'fire', x: e.x + Math.cos(a) * 10, y: sy + Math.sin(a) * 8, vx: Math.cos(a) * 95, vy: Math.sin(a) * 95, life: 3, t: 0 }); }
          sfx(260, 0.2, 'sawtooth', 0.04, 300);
        }
        if (e.st >= 0.7 + volleys * 0.45) fly();
        break;
      }
      case 'swoop': { // 俯衝：先飛高、在主角腳下標出瞄準圈（最後 0.2 秒鎖定），再直直衝過去
        const wind = 0.75 * fast;
        if (e.st < wind) { e.air += (42 - e.air) * Math.min(1, dt * 5); if (e.st < wind - 0.2) { e.tx = p.x; e.ty = p.y; } break; }
        if (!e.fired) {
          e.fired = 1; e.fx0 = e.x; e.fy0 = e.y; e.a0 = e.air;
          const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy) || 1, b = e.bounds;
          e.ex = Math.max(b[0] + 12, Math.min(b[2] - 12, e.tx + dx / d * 30)); e.ey = Math.max(b[1] + 12, Math.min(b[3] - 4, e.ty + dy / d * 30));
          e.dur = Math.max(0.35, Math.hypot(e.ex - e.x, e.ey - e.y) / 260); sfx(700, 0.3, 'sawtooth', 0.035, -500);
        }
        const k = Math.min(1, (e.st - wind) / e.dur); e.x = e.fx0 + (e.ex - e.fx0) * k; e.y = e.fy0 + (e.ey - e.fy0) * k; e.air = e.a0 + (6 - e.a0) * Math.min(1, k * 1.3);
        if (e.air < 20 && Math.abs(e.x - p.x) < 16 && Math.abs(e.y - p.y) < 12) hurt(2, e.x, e.y);
        if (k >= 1) crowGo(e, 'climb');
        break;
      }
      case 'climb': // 衝完飛回空中；第 2 階段會再衝一次
        e.air += (30 - e.air) * Math.min(1, dt * 3);
        if (e.st >= 0.6) { if (e.phase >= 2 && !e.twice) { e.twice = true; crowGo(e, 'swoop'); } else { e.twice = false; fly(); } }
        break;
      case 'rain': // 火羽：主角腳下和附近冒出火柱（落點先有光圈）
        if (!e.fired && e.st >= 0.6) {
          e.fired = 1; sfx(180, 0.3, 'sawtooth', 0.04, 200); addSpike(p.x, p.y, 0, 0.8, 'fire');
          for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, r = 24 + Math.random() * 40; addSpike(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.7, 0.15 + i * 0.1, 0.8, 'fire'); }
        }
        if (e.st >= 1.4) fly();
        break;
      case 'fall': { // 火被澆熄：掉到地上（落在最近的空地），旁邊掉出一顆法力珠
        const k = Math.min(1, e.st / 0.45); e.air = e.a0 * (1 - k); e.x = e.fx0 + (e.gx - e.fx0) * k; e.y = e.fy0 + (e.gy - e.fy0) * k;
        if (k >= 1) {
          e.air = 0; crowGo(e, 'stun'); fx_(e.x, e.y - 4, 'puff'); sfx(110, 0.2, 'square', 0.05, -40); st.quake = 0.15;
          const ox = p.x < e.x ? -24 : 24; st.ents.push({ type: 'pick', kind: 'orb', x: canStand({}, e.x + ox, e.y + 4) ? e.x + ox : e.x, y: e.y + 4, life: 8, t: 0 });
        }
        break;
      }
      case 'stun': if (e.st >= (e.phase >= 2 ? 2 : 2.4)) crowGo(e, 'reignite'); break; // 暈倒：這時才打得痛（2026-12-25 從 3.5／3 秒縮短）
      case 'reignite': // 醒來：全身冒出火焰（預兆 0.7 秒），然後爆開——靠太近會被燙到，再飛回空中
        if (!e.fired && e.st >= 0.7) { e.fired = 1; e.blaze = e.phase >= 2 ? 6 : 4.5; fx_(e.x, e.y - 12, 'boom'); sfx(200, 0.4, 'sawtooth', 0.05, 300); if (Math.hypot(p.x - e.x, p.y - e.y) < 32) hurt(2, e.x, e.y); }
        if (e.st >= 0.7) e.air += (30 - e.air) * Math.min(1, dt * 3);
        if (e.st >= 1.3) fly();
        break;
    }
  }

  // ───────────── 魔王：蟾蜍王（毒瘴洞） ─────────────
  // 一身又厚又黏的疙瘩皮：棍子、炸彈都會滑開。弱點是牠張大嘴巴的時候：用淨瓶把淨水灑進牠的喉嚨，牠會嗆得翻倒、肚子朝天，這時才打得痛
  //   跳躍：一跳一跳地逼近，落地時身邊震出一圈震波
  //   吐舌：盯住主角（預兆：一道紅色虛線，最後 0.2 秒鎖定），舌頭一下子彈出去
  //   張嘴：鼓起喉嚨、張大嘴巴（預兆：喉嚨深處發綠光、冒泡泡）——這段時間就是破綻；沒被打斷的話，吐出一排毒泡泡，泡泡破掉留下一灘毒水
  //   大跳（第 2 階段）：跳到天上看不見，影子追著主角跑（落點一圈紅色瞄準圈，最後 0.3 秒停住），砸下來時一圈震波往外擴散（用飛雲履跳起來躲得過）
  // 血量一半以下進第 2 階段：動作變快、泡泡變多、會大跳
  function toadGo(e, s) { e.state = s; e.st = 0; e.fired = 0; e.shake = s === 'tongue' ? 0.45 : 0; if (s === 'gape') sfx(180, 0.8, 'sine', 0.03, 120); }
  function toadFree(e, x, y) { const b = e.bounds; return x > b[0] + 18 && x < b[2] - 18 && y > b[1] + 6 && y < b[3] + 2 && canStand({}, x - 18, y) && canStand({}, x + 18, y) && canStand({}, x, y); }
  function toadDouse(e) {
    if (e.state !== 'gape' || e.st < 0.15) return bossTink(e);
    e.hp -= 1; e.flash = 0.3; if (e.hp <= 0) return bossDown(e); // 淨水本身也有一點點傷害
    toadGo(e, 'choke'); fx_(e.x, e.y - 18, 'splash'); fx_(e.x, e.y - 14, 'purify');
    sfx(700, 0.3, 'sine', 0.04, -500); [0, 1, 2].forEach(i => setTimeout(() => sfx(140, 0.12, 'square', 0.04, -40), 150 + i * 160)); // 咳咳咳
    toast('淨水灌進了蟾蜍王的喉嚨！牠嗆得翻倒了！快打！', 2.6);
  }
  function toadPuddle(x, y) { if (st.ents.filter(o => o.type === 'puddle' && !o.dead).length >= 8) return; st.ents.push({ type: 'puddle', x, y, t: 0, life: 5 }); }
  function toadLand(e, big) {
    st.quake = Math.max(st.quake || 0, big ? 0.4 : 0.15); fx_(e.x - 22, e.y - 2, 'puff'); fx_(e.x + 22, e.y - 2, 'puff'); sfx(big ? 60 : 90, big ? 0.5 : 0.25, 'square', 0.06, -30);
    st.ents.push({ type: 'wave', x: e.x, y: e.y, t: 0, r0: 22, v: big ? 130 : 100, max: big ? 150 : 48, hit: false });
    const p = st.p; if (big && !p.leap && Math.abs(p.x - e.x) < 26 && Math.abs(p.y - e.y) < 14) hurt(3, e.x, e.y);
  }
  function updateToad(e, dt) {
    const p = st.p, fast = e.phase >= 2 ? 0.75 : 1, dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1, b = e.bounds;
    if (e.phase === 1 && e.hp <= e.max * 0.5) { e.phase = 2; toast(`${e.name}發怒了！`); sfx(90, 0.6, 'sawtooth', 0.06, 60); }
    switch (e.state) {
      case 'rise': // 開場：從洞頂掉下來
        e.air = 140 * Math.max(0, 1 - e.st / e.riseT) ** 2; e.under = e.air > 30;
        if (e.st >= e.riseT) { e.air = 0; e.under = false; toadLand(e, false); st.quake = 0.4; toadGo(e, 'idle'); } // 開場落地只震一下小圈，不會一進門就被震傷
        break;
      case 'idle': // 蹲著喘口氣，再選一個招式（太久沒張嘴的話一定張嘴）
        if (e.st >= 0.8 * fast) {
          const opt = ['hop', 'gape', 'tongue']; if (e.phase >= 2) opt.push('leap');
          let c = opt.filter(s => s !== e.last); if (dist > 120) c = c.filter(s => s !== 'tongue');
          e.last = e.noGape >= 2 ? 'gape' : c[Math.floor(Math.random() * c.length)]; e.noGape = e.last === 'gape' ? 0 : e.noGape + 1; e.hops = 0; toadGo(e, e.last);
        }
        break;
      case 'hop': { // 一跳一跳地逼近（第 1 階段跳 2 下、第 2 階段 3 下），落地時震一下
        if (!e.fired) { e.fired = 1; const a = Math.atan2(dy, dx), d = Math.min(56, dist); e.hx0 = e.x; e.hy0 = e.y; e.hx1 = e.x + Math.cos(a) * d; e.hy1 = e.y + Math.sin(a) * d * 0.8; if (!toadFree(e, e.hx1, e.hy1)) { e.hx1 = e.x; e.hy1 = e.y; } sfx(200, 0.15, 'square', 0.03, 200); }
        const k = Math.min(1, e.st / (0.5 * fast)), nx = e.hx0 + (e.hx1 - e.hx0) * k, ny = e.hy0 + (e.hy1 - e.hy0) * k;
        if (toadFree(e, nx, ny)) { e.x = nx; e.y = ny; } e.air = Math.sin(k * Math.PI) * 22;
        if (k >= 1) { e.air = 0; toadLand(e, false); e.hops++; if (e.hops < (e.phase >= 2 ? 3 : 2)) { e.st = 0; e.fired = 0; } else toadGo(e, 'idle'); }
        break;
      }
      case 'tongue': { // 吐舌：盯住主角（紅色虛線，最後 0.2 秒鎖定），舌頭彈出去再收回來
        const wind = 0.65 * fast, ox = e.x, oy = e.y - 12;
        if (e.st < wind - 0.2 || e.tx == null) { const a = Math.atan2(p.y - 7 - oy, p.x - ox); e.tx = Math.cos(a); e.ty = Math.sin(a); }
        if (e.st < wind) break;
        if (!e.fired) { e.fired = 1; sfx(900, 0.12, 'sawtooth', 0.03, -500); }
        const s = e.st - wind; e.tlen = s < 0.16 ? s / 0.16 * 110 : Math.max(0, 110 * (1 - (s - 0.16) / 0.3));
        const qx = p.x - ox, qy = p.y - 7 - oy, along = qx * e.tx + qy * e.ty, perp = Math.abs(-qx * e.ty + qy * e.tx);
        if (along > 0 && along < e.tlen && perp < 8) hurt(2, ox, oy);
        if (s >= 0.46) { e.tx = null; e.tlen = 0; toadGo(e, 'idle'); }
        break;
      }
      case 'gape': { // 張大嘴巴：喉嚨發綠光、冒泡泡（破綻！）；沒被打斷就吐出一排毒泡泡
        const open = 1.6 * (e.phase >= 2 ? 0.85 : 1);
        if (Math.random() < dt * 8) fx_(e.x + (Math.random() - 0.5) * 16, e.y - 14, 'bubble');
        if (e.st >= open && !e.fired) {
          e.fired = 1; const n = e.phase >= 2 ? 7 : 5, a0 = Math.atan2(p.y - 7 - (e.y - 12), p.x - e.x);
          for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.32; st.ents.push({ type: 'shot', kind: 'bubble', bub: true, x: e.x + Math.cos(a) * 14, y: e.y - 12 + Math.sin(a) * 8, vx: Math.cos(a) * 62, vy: Math.sin(a) * 62, life: 1.2 + Math.random() * 0.8, t: 0 }); }
          sfx(300, 0.3, 'sine', 0.04, -150); sfx(160, 0.3, 'sawtooth', 0.02, -60);
        }
        if (e.st >= open + 0.6) toadGo(e, 'idle');
        break;
      }
      case 'leap': { // 大跳：跳到天上，影子追著主角，最後 0.3 秒停住，再砸下來
        const up = 0.35, hang = 1.3 * fast;
        if (e.st < up) { e.air = e.st / up * 160; e.under = e.air > 60; break; }
        if (!e.fired) { e.fired = 1; sfx(600, 0.3, 'sine', 0.03, 400); }
        if (e.st < up + hang) {
          e.air = 160;
          if (e.st < up + hang - 0.3) { const gx = Math.max(b[0] + 22, Math.min(b[2] - 22, p.x)), gy = Math.max(b[1] + 8, Math.min(b[3], p.y)), ex = gx - e.x, ey = gy - e.y, d = Math.hypot(ex, ey); if (d > 1) { const s = Math.min(d, 150 * dt); e.x += ex / d * s; e.y += ey / d * s; } }
          break;
        }
        const k = Math.min(1, (e.st - up - hang) / 0.22); e.air = 160 * (1 - k); e.under = e.air > 60;
        if (k >= 1) { e.air = 0; e.under = false; toadLand(e, true); toadGo(e, 'rest'); }
        break;
      }
      case 'rest': if (e.st >= 0.7) toadGo(e, 'idle'); break; // 大跳落地：喘一下
      case 'choke': if (e.st >= 0.5) { toadGo(e, 'stun'); st.quake = 0.25; fx_(e.x, e.y - 8, 'puff'); sfx(80, 0.3, 'square', 0.05, -30); } break; // 嗆到：咳兩下，翻倒
      case 'stun': if (e.st >= (e.phase >= 2 ? 3 : 3.5)) { toadGo(e, 'recover'); sfx(240, 0.3, 'square', 0.03, 150); } break; // 翻倒、肚子朝天：這時才打得痛
      case 'recover': if (e.st >= 0.6) toadGo(e, 'idle'); break;
    }
    // 碰到身體會受傷（翻倒、跳在半空時不會）
    if (!e.under && (e.air || 0) < 10 && !['stun', 'choke'].includes(e.state) && Math.abs(dx) < 24 && dy > -12 && dy < 8) hurt(2, e.x, e.y);
  }

  // ───────────── 魔王：木甲將軍（機關樓） ─────────────
  // 一具兩人高的木頭機關人，全身木甲：刀棍、炸彈都打不進去
  //   踏步：一步一步逼近主角（每一步地面都震一下）
  //   飛拳：拉開手臂（預兆：往主角的方向一條紅色虛線，最後 0.2 秒鎖定），整隻拳頭連著鐵鍊打出去再收回來
  //   旋風臂：靠太近時舉起雙手（預兆：身邊一圈紅色），雙臂轉成一陣旋風；這時乾坤圈會被彈開
  //   啟動機關：跺一下地，房間裡的地刺由近到遠一塊塊冒出尖刺（先發紅光）
  // 弱點：用乾坤圈打中牠、卡住胸口的大齒輪 → 全身冒火花、往前撲倒，背上的銅蓋彈開、露出動力核心，這幾秒才打得痛
  // 血量一半以下進第 2 階段：動作變快、飛拳連打兩次，還會從胸口放出木人分身
  function mechaGo(e, s) { e.state = s; e.st = 0; e.fired = 0; e.shake = { punch: 0.5, spin: 0.5, traps: 0.35 }[s] || 0; }
  function mechaMove(e, mx, my) { const b = e.bounds, x = e.x + mx, y = e.y + my; if (x > b[0] + 22 && x < b[2] - 22) e.x = x; if (y > b[1] + 34 && y < b[3]) e.y = y; }
  function mechaJam(e) {
    if (['spin', 'rise', 'jam', 'up'].includes(e.state) || e.under) { bossTink(e); if (e.state === 'spin') toast('轉個不停的手臂把乾坤圈彈開了！', 1.8); return; }
    e.fist = null; e.ax = null; mechaGo(e, 'jam'); e.flash = 0.3; fx_(e.x, e.y - 32, 'spark'); fx_(e.x - 6, e.y - 26, 'spark'); st.quake = 0.15;
    sfx(1500, 0.08, 'square', 0.04, -900); sfx(300, 0.5, 'sawtooth', 0.04, -250);
    toast('乾坤圈卡住了胸口的大齒輪！木甲將軍倒下了，快打背上的核心！', 2.6);
  }
  function updateMecha(e, dt) {
    const p = st.p, fast = e.phase >= 2 ? 0.75 : 1, dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1;
    if (e.phase === 1 && e.hp <= e.max * 0.5) { e.phase = 2; toast(`${e.name}發怒了！`); sfx(90, 0.6, 'sawtooth', 0.06, 60); }
    switch (e.state) {
      case 'rise': // 開場：一動也不動，過一下眼睛才亮起來
        e.under = e.st < e.riseT; if (!e.under) { fx_(e.x - 10, e.y - 62, 'puff'); fx_(e.x + 10, e.y - 62, 'puff'); mechaGo(e, 'walk'); }
        break;
      case 'walk': { // 一步一步逼近（每一步地面震一下）
        const step = 0.5 * fast;
        if (Math.floor(e.st / step) !== Math.floor((e.st - dt) / step)) { st.quake = Math.max(st.quake || 0, 0.08); sfx(70, 0.12, 'square', 0.04, -20); }
        if (dist > 30) mechaMove(e, dx / dist * 30 / fast * dt, dy / dist * 30 / fast * dt);
        if (e.st >= 1.4 * fast) {
          e.acts++; const minions = st.ents.filter(o => o.minion && !o.dead).length;
          const nxt = dist < 56 ? 'spin' : e.acts % 3 === 0 ? 'traps' : (e.phase >= 2 && e.acts % 4 === 1 && minions < 2) ? 'puppets' : 'punch';
          e.punches = e.phase >= 2 ? 2 : 1; e.arm = dx < 0 ? -1 : 1; mechaGo(e, nxt); // 用靠主角那一邊的手出拳
        }
        break;
      }
      case 'punch': { // 飛拳：拉開手臂瞄準主角（紅色虛線，最後 0.2 秒鎖定），拳頭連著鐵鍊打出去再收回來
        const wind = 0.7 * fast, ox = e.x + e.arm * 20, oy = e.y - 22;
        if (!e.fist) {
          if (e.st < wind - 0.2 || e.ax == null) { const a = Math.atan2(p.y - 8 - oy, p.x - ox); e.ax = Math.cos(a); e.ay = Math.sin(a); }
          if (e.st >= wind) { e.fist = { len: 0, out: true }; e.shake = 0; sfx(400, 0.2, 'sawtooth', 0.04, -200); }
          break;
        }
        const F = e.fist;
        if (F.out) { F.len += 300 * dt; if (F.len >= 140 || shotBlocked(ox + e.ax * F.len, oy + e.ay * F.len)) { F.out = false; if (F.len < 140) { st.quake = 0.12; fx_(ox + e.ax * F.len, oy + e.ay * F.len, 'spark'); sfx(120, 0.15, 'square', 0.04); } } }
        else { F.len -= 220 * dt; if (F.len <= 0) { e.fist = null; e.ax = null; e.arm = -e.arm; if (--e.punches > 0) { e.st = 0.25; e.shake = 0.3; } else mechaGo(e, 'walk'); break; } }
        const fx = ox + e.ax * F.len, fy = oy + e.ay * F.len;
        if (Math.abs(p.x - fx) < 11 && Math.abs(p.y - 8 - fy) < 11) hurt(2, fx, fy);
        break;
      }
      case 'spin': { // 旋風臂：舉起雙手（身邊一圈紅色），轉起來慢慢追著主角，轉完頭昏一下
        const wind = 0.6 * fast;
        if (e.st < wind) break;
        if (e.st < wind + 1.3) {
          if (!e.fired) { e.fired = 1; e.shake = 0; sfx(260, 1.2, 'sawtooth', 0.03, 120); }
          mechaMove(e, dx / dist * 22 * dt, dy / dist * 22 * dt);
          if ((dx / 38) ** 2 + ((dy + 4) / 22) ** 2 < 1) hurt(2, e.x, e.y - 10);
          break;
        }
        if (e.st >= wind + 2) mechaGo(e, 'walk'); // 轉完頭昏 0.7 秒
        break;
      }
      case 'traps': // 啟動機關：跺一下地，房間裡的地刺由近到遠一塊塊冒出尖刺
        if (!e.fired && e.st >= 0.4) {
          e.fired = 1; e.shake = 0; st.quake = 0.3; sfx(60, 0.4, 'square', 0.06, -20); fx_(e.x - 14, e.y, 'puff'); fx_(e.x + 14, e.y, 'puff');
          for (const o of st.ents) if (o.type === 'trap' && o.man) o.fire = 1.3 + Math.hypot(o.x - e.x, o.y - e.y) / 160;
          if (!st.flags.mtraphint) { st.flags.mtraphint = true; toast('木甲將軍啟動了房間裡的地刺！看到紅光就快躲開！', 2.2); }
        }
        if (e.st >= 1.2) mechaGo(e, 'walk');
        break;
      case 'puppets': // 第 2 階段：胸口打開，放出兩個木人分身
        if (!e.fired && e.st >= 0.5) {
          e.fired = 1; sfx(500, 0.2, 'square', 0.03, -200);
          for (const s of [-1, 1]) { const x = e.x + s * 28, y = e.y + 10; if (!canStand({}, x, y)) continue; const m = spawn({ type: 'puppet', x: 0, y: 0 }); Object.assign(m, { x, y, minion: true, room: e.room, bounds: e.bounds, face: s > 0 ? 3 : 2, flash: 0.3 }); st.ents.push(m); fx_(x, y - 8, 'puff'); }
        }
        if (e.st >= 1) mechaGo(e, 'walk');
        break;
      case 'jam': if (e.st >= 0.45) { mechaGo(e, 'prone'); st.quake = 0.35; sfx(60, 0.5, 'square', 0.06, -20); fx_(e.x - 22, e.y - 4, 'puff'); fx_(e.x + 22, e.y - 4, 'puff'); } break; // 全身冒火花，往前撲倒
      case 'prone': if (Math.random() < dt * 5) fx_(e.x + (Math.random() - 0.5) * 30, e.y - 22, 'spark'); if (e.st >= (e.phase >= 2 ? 3 : 3.6)) { mechaGo(e, 'up'); sfx(200, 0.4, 'sawtooth', 0.04, 200); } break; // 撲倒：背上的動力核心露出來
      case 'up': if (e.st >= 0.7) mechaGo(e, 'walk'); break; // 爬起來
    }
    // 碰到身體會受傷（撲倒、爬起來的時候不會）
    if (!e.under && !['jam', 'prone', 'up'].includes(e.state) && Math.abs(dx) < 22 && dy > -12 && dy < 8) hurt(2, e.x, e.y);
  }

  // ───────────── 最後的魔王：幻天魔君（天外雲宮） ─────────────
  // 飄在半空的大法師，身上一直有法術護身：刀棍、炸彈都打不進去。破了牠的法術，牠會跌到地上頭昏，這時才打得痛
  //   第 1 階段（30～20）：元素結界——火、冰、毒、暗輪流換（只用主角破得了的）。用相剋的法寶打中就破：火←水龍珠、冰←火葫蘆、毒←淨瓶、暗←長明燈
  //     招式：彈幕（舉起雙手＝預兆，射出一排跟結界同屬性的法彈）、瞬移（化成黑氣，換個地方現身）
  //   第 2 階段（20～10）：一分為三，三個身影繞著主角轉、輪流射法彈（分身的法彈是假的）。照妖鏡一照，分身全散、真身跌下來（把兩個分身都打散也行）
  //   第 3 階段（10～0）：飛上半空，頭頂聚起一團巨大的黑氣（地上的紅圈＝落點，最後 0.5 秒鎖定）。用乾坤圈打中黑氣就會炸回牠身上；沒打中就砸下來
  //     另外還會召來一圈落雷、射兩輪彈幕
  // 每一階段的血打到底就先停住（不會一口氣跳過下一階段），換階段時全身冒黑氣、一下子打不到
  const DEMON_EL = {
    fire: { item: 'water', src: 'bolt', shot: 'fire', name: '火', tip: '用水龍珠的水彈澆熄它！' },
    ice: { item: 'fire', src: 'flame', shot: 'iceShard', name: '冰', tip: '用火葫蘆的火球融掉它！' },
    poison: { item: 'vase', src: 'pureShot', shot: 'poisonShot', name: '毒', tip: '用淨瓶的淨水化掉它！' },
    dark: { item: 'lamp', src: 'flare', shot: 'ghostfire', name: '暗', tip: '用長明燈的強光照散它！' }
  };
  function demonHint(e, strong) {
    if (e.phase === 1 && e.elem) { const E = DEMON_EL[e.elem]; return `幻天魔君罩著一層「${E.name}之結界」，攻擊打不進去！` + (strong ? E.tip : ''); }
    if (e.phase === 2) return strong ? (st.p.items.includes('mirror') ? '三個身影只有一個是真的……用照妖鏡照出真身！' : '三個身影只有一個是真的……先把分身一個個打散！') : '打到真身了，可是牠一晃就躲開了！';
    return strong ? '等牠聚起那團黑氣，用乾坤圈把黑氣打回去！' : '幻天魔君飄在半空護著身子，攻擊打不進去！';
  }
  function demonElem(e) { // 只挑主角破得了的結界，而且不跟上一次一樣
    const all = Object.keys(DEMON_EL), ok = all.filter(k => st.p.items.includes(DEMON_EL[k].item)), pool = (ok.length ? ok : all).filter(k => k !== e.elem);
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : e.elem || 'fire';
  }
  function demonGo(e, s) { e.state = s; e.st = 0; e.fired = 0; e.shake = { volley: 0.6, split: 0.6, storm: 0.5, shift: 1.4 }[s] || 0; }
  function demonSpot(e) { // 下一個要飄過去的位置：離主角不要太近
    const b = e.bounds, p = st.p, c = BOSS_SPOTS.map(([fx, fy]) => [b[0] + 20 + (b[2] - b[0] - 40) * fx, b[1] + 40 + (b[3] - b[1] - 50) * fy]).filter(([x, y]) => Math.hypot(x - p.x, y - p.y) > 70 && Math.hypot(x - e.x, y - e.y) > 30);
    const s = c.length ? c[Math.floor(Math.random() * c.length)] : [(b[0] + b[2]) / 2, b[1] + 50]; e.gx = s[0]; e.gy = s[1];
  }
  function demonBarrier(e) {
    e.elem = demonElem(e); e.barrier = true; e.hinted = false; e.tinks = 0; fx_(e.x, e.y - e.air - 30, 'shimmer'); sfx(300, 0.6, 'sine', 0.035, 300);
    toast(`幻天魔君罩上了「${DEMON_EL[e.elem].name}之結界」！`, 2.2);
  }
  function demonStun(e, t, msg) {
    demonGo(e, 'stun'); e.stunT = t; e.barrier = false; e.orb = null; e.flash = 0; e.under = false; e.vis = 1; st.quake = 0.25; fx_(e.x, e.y - 20, 'puff'); sfx(90, 0.5, 'sawtooth', 0.05, -40);
    [523, 659, 784].forEach((n, i) => setTimeout(() => sfx(n, 0.1, 'triangle', 0.04), 150 + i * 90)); if (msg) toast(msg, 2.6);
  }
  // 打到幻天魔君（damage 和長明燈的強光都會走這裡）：回傳 true＝這一下打得痛
  function demonGuard(e, src) {
    if (e.dying) return false;
    if (e.state === 'stun') return src !== 'flare';
    if (src === 'flare' && !(e.barrier && e.elem === 'dark')) return false; // 長明燈的光只破得了暗之結界（照到別的時候沒反應）
    if (e.barrier && e.elem && src === DEMON_EL[e.elem].src && !['rise', 'shift', 'warp'].includes(e.state)) { demonStun(e, 3.2, `「${DEMON_EL[e.elem].name}之結界」被破了！幻天魔君跌下來了，快打！`); return false; }
    if (e.state === 'circle') demonSwap(e);
    bossTink(e); return false;
  }
  function demonShot(o, fake, kind, a, sp) { st.ents.push({ type: 'shot', kind, fake, x: o.x, y: o.y - (o.owner ? o.owner.air : o.air || 0) - 30, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 3.2, t: 0 }); }
  const demonAim = o => Math.atan2(st.p.y - 8 - (o.y - (o.owner ? o.owner.air : o.air || 0) - 30), st.p.x - o.x);
  // 第 2 階段：一分為三（分身是 dclone，一打就散）；三個身影一起繞著主角轉
  function demonSplit(e) {
    e.ang = Math.atan2(e.y - st.p.y, e.x - st.p.x); e.slot = 0; e.cd = 1.2;
    for (const s of [1, 2]) st.ents.push({ type: 'dclone', fake: true, minion: true, owner: e, slot: s, x: e.x, y: e.y, hp: 1, enemy: true, ghost: true, flash: 0, kt: 0, kvx: 0, kvy: 0, t: Math.random() * 3, cd: 1.9 + s * 0.7, room: e.room, bounds: e.bounds });
    fx_(e.x, e.y - 30, 'shimmer'); sfx(900, 0.6, 'sine', 0.03, 500); st.flash = 0.15;
  }
  function demonOrbit(o, own, dt) {
    const p = st.p, a = own.ang + o.slot * 2.094, gx = p.x + Math.cos(a) * 74, gy = p.y + Math.sin(a) * 44 + 6, dx = gx - o.x, dy = gy - o.y, d = Math.hypot(dx, dy), b = own.bounds;
    if (d > 1) { const s = Math.min(d, 110 * dt); o.x += dx / d * s; o.y += dy / d * s; }
    o.x = Math.max(b[0] + 14, Math.min(b[2] - 14, o.x)); o.y = Math.max(b[1] + 30, Math.min(b[3], o.y));
  }
  function demonSwap(e) { // 打到繞圈中的真身：跟一個分身互換位置（又分不清了）
    const cl = st.ents.filter(o => o.type === 'dclone' && !o.dead); if (!cl.length) return;
    const c = cl[Math.floor(Math.random() * cl.length)]; [e.x, c.x] = [c.x, e.x]; [e.y, c.y] = [c.y, e.y]; [e.slot, c.slot] = [c.slot, e.slot]; fx_(e.x, e.y - 30, 'shimmer'); fx_(c.x, c.y - 30, 'shimmer');
  }
  function demonExpose(e, byMirror) { // 分身全部散掉，真身跌下來
    st.ents.forEach(o => { if (o.type === 'dclone' && !o.dead) mirageVanish(o); });
    demonStun(e, byMirror ? 3.2 : 2.6, byMirror ? '照妖鏡照出了真身！分身全散了，快打！' : '分身全被打散了！真身現形了，快打！');
  }
  // 第 3 階段：黑氣砸在地上炸開一大圈；被乾坤圈打中的話炸回魔君身上
  function demonBlast(e) {
    const p = st.p, x = e.tx, y = e.ty; e.orb = null; st.quake = 0.45; fx_(x, y - 6, 'boom'); fx_(x - 14, y - 2, 'boom'); fx_(x + 14, y - 2, 'boom'); sfx(55, 0.8, 'sawtooth', 0.08, -20);
    st.ents.push({ type: 'wave', x, y, t: 0, r0: 10, v: 120, max: 90, hit: false });
    if (Math.hypot(p.x - x, (p.y - y) * 1.3) < 30 && !p.dash) hurt(3, x, y);
    e.orbMiss++; if (e.orbMiss === 1 || e.orbMiss % 2 === 0) toast(demonHint(e, true), 3);
    demonGo(e, 'hover');
  }
  function demonBurst(e) {
    const O = e.orb; fx_(O.x, O.y, 'boom'); fx_(O.x, O.y + 10, 'shimmer'); st.flash = 0.2; sfx(1500, 0.1, 'square', 0.04, -900); sfx(70, 0.6, 'sawtooth', 0.07, -30);
    demonStun(e, 3, '乾坤圈把黑氣打了回去！幻天魔君被自己的法力震下來了，快打！');
  }
  function updateDemon(e, dt) {
    const p = st.p, fast = e.phase >= 3 ? 0.8 : 1, dx = p.x - e.x, dy = p.y - e.y;
    // 換階段
    if (e.phase === 1 && e.hp <= e.max * 2 / 3) { e.phase = 2; e.barrier = false; e.elem = null; e.orb = null; demonGo(e, 'shift'); e.hinted = false; e.tinks = 0; st.flash = 0.3; sfx(60, 1.2, 'sawtooth', 0.06, 40); toast('結界全碎了……幻天魔君的身影晃動起來！', 2.6); }
    if (e.phase === 2 && e.hp <= e.max / 3) { e.phase = 3; st.ents.forEach(o => { if (o.type === 'dclone' && !o.dead) mirageVanish(o); }); demonGo(e, 'shift'); e.hinted = false; e.tinks = 0; e.acts = 0; st.flash = 0.3; sfx(50, 1.4, 'sawtooth', 0.06, 30); toast('幻天魔君飛上半空，聚起一團巨大的黑氣！', 2.6); }
    const tgt = e.state === 'stun' || e.state === 'recover' ? 0 : e.state === 'orb' ? 20 : 14; e.air += (tgt - e.air) * Math.min(1, dt * (e.state === 'stun' ? 9 : 4)); // 飄在半空（頭昏時跌到地上、聚黑氣時飛高一點）
    switch (e.state) {
      case 'rise': // 開場：從一團黑氣裡慢慢現出身形，罩上第一層結界
        e.vis = Math.min(1, e.st / e.riseT); e.under = e.st < e.riseT; if (Math.random() < dt * 8) fx_(e.x + (Math.random() - 0.5) * 30, e.y - Math.random() * 50, 'puff');
        if (!e.under) { demonBarrier(e); demonGo(e, 'hover'); }
        break;
      case 'hover': { // 慢慢飄到下一個位置，然後出招
        if (e.gx == null) demonSpot(e);
        const mx = e.gx - e.x, my = e.gy - e.y, d = Math.hypot(mx, my); if (d > 2) { const s = Math.min(d, 40 * dt); e.x += mx / d * s; e.y += my / d * s; }
        if (e.st >= 1.5 * fast) { e.acts++; e.gx = null; demonGo(e, e.phase === 1 ? (e.acts % 3 === 0 ? 'warp' : 'volley') : e.phase === 2 ? 'split' : ['orb', 'storm', 'orb', 'volley'][e.acts % 4]); }
        break;
      }
      case 'volley': { // 彈幕：舉起雙手（預兆），射出一排法彈；第 3 階段射兩輪
        const wind = 0.6 * fast, waves = e.phase >= 3 ? 2 : 1, n = e.phase >= 3 ? 7 : 5;
        if (e.fired < waves && e.st >= wind + e.fired * 0.7) {
          const kind = e.elem ? DEMON_EL[e.elem].shot : ['fire', 'iceShard', 'poisonShot', 'ghostfire'][Math.floor(Math.random() * 4)], a0 = demonAim(e);
          for (let i = 0; i < n; i++) demonShot(e, false, kind, a0 + (i - (n - 1) / 2) * 0.24 + (e.fired % 2 ? 0.12 : 0), 88);
          e.fired++; e.shake = 0; sfx(500, 0.25, 'sawtooth', 0.03, -300);
        }
        if (e.st >= wind + waves * 0.7 + 0.2) demonGo(e, 'hover');
        break;
      }
      case 'warp': // 瞬移：化成一團黑氣，在別的地方現身
        if (e.st < 0.45) e.vis = 1 - e.st / 0.45;
        else { if (!e.fired) { e.fired = 1; fx_(e.x, e.y - 30, 'puff'); demonSpot(e); e.x = e.gx; e.y = e.gy; e.gx = null; fx_(e.x, e.y - 30, 'puff'); sfx(700, 0.3, 'sine', 0.03, -500); } e.vis = Math.min(1, (e.st - 0.45) / 0.45); }
        e.under = e.st < 0.8; if (e.st >= 0.9) { e.vis = 1; e.under = false; demonGo(e, 'hover'); }
        break;
      case 'split': if (!e.fired && e.st >= 0.6) { e.fired = 1; demonSplit(e); demonGo(e, 'circle'); e.hinted = false; e.tinks = 0; toast('幻天魔君一分為三！只有一個是真身……', 2.6); } break;
      case 'circle': // 三個身影繞著主角轉，輪流射法彈；分身全散了，真身就跌下來
        e.ang += 0.65 * dt; demonOrbit(e, e, dt);
        e.cd -= dt; if (e.cd <= 0) { e.cd = 2.2; demonShot(e, false, 'ghostfire', demonAim(e), 85); sfx(400, 0.25, 'sine', 0.03, -250); }
        if (!st.ents.some(o => o.type === 'dclone' && !o.dead)) demonExpose(e, false);
        break;
      case 'orb': { // 聚黑氣：頭頂的黑氣越聚越大，地上的紅圈跟著主角（最後 0.5 秒鎖定），然後砸下來
        const grow = 2.4;
        if (!e.orb) { e.orb = { x: e.x, y: e.y - e.air - 62, r: 3, fly: false }; e.gx = (e.bounds[0] + e.bounds[2]) / 2; e.gy = e.bounds[1] + 84; sfx(80, 2.2, 'sawtooth', 0.04, 60); } // 先飄回房間中央（黑氣才不會聚到牆外、乾坤圈打不到）
        const O = e.orb;
        if (!O.fly) {
          { const mx = e.gx - e.x, my = e.gy - e.y, d = Math.hypot(mx, my); if (d > 2) { const s = Math.min(d, 60 * dt); e.x += mx / d * s; e.y += my / d * s; } }
          O.x = e.x; O.y = e.y - e.air - 62; O.r = 3 + Math.min(1, e.st / grow) * 19;
          if (e.st < grow - 0.5) { e.tx = p.x; e.ty = p.y; }
          if (e.st >= grow) { O.fly = true; const d = Math.hypot(e.tx - O.x, e.ty - 6 - O.y) || 1; O.vx = (e.tx - O.x) / d * 180; O.vy = (e.ty - 6 - O.y) / d * 180; sfx(200, 0.4, 'sawtooth', 0.05, -150); }
        } else { O.x += O.vx * dt; O.y += O.vy * dt; if (Math.hypot(O.x - e.tx, O.y - (e.ty - 6)) < 8 || e.st > grow + 3) demonBlast(e); }
        break;
      }
      case 'storm': // 落雷：主角腳下和身邊一圈打下雷來（落點先亮光圈）
        if (!e.fired && e.st >= 0.5) { e.fired = 1; e.shake = 0; addThunder(p.x, p.y, 0, 0.9); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + Math.random() * 0.5; addThunder(p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 22, 0.25 + i * 0.12, 0.9); } sfx(120, 0.6, 'sawtooth', 0.04, 200); }
        if (e.st >= 2) demonGo(e, 'hover');
        break;
      case 'shift': if (e.st >= 1.4) demonGo(e, e.phase === 2 ? 'split' : 'hover'); if (Math.random() < dt * 10) fx_(e.x + (Math.random() - 0.5) * 30, e.y - e.air - Math.random() * 60, 'puff'); break; // 換階段：全身冒黑氣
      case 'stun': if (e.st >= e.stunT) { demonGo(e, 'recover'); sfx(300, 0.4, 'sine', 0.04, 300); } break; // 跌在地上頭昏：這時才打得痛
      case 'recover': if (e.st >= 0.6) { if (e.phase === 1) demonBarrier(e); demonGo(e, e.phase === 2 ? 'split' : 'hover'); } break; // 飄起來，重新罩上結界
    }
    // 碰到身體會受傷（頭昏、換階段的時候不會）
    if (!e.under && !['stun', 'recover', 'shift'].includes(e.state) && Math.abs(dx) < 14 && dy > -10 && dy < 8) hurt(2, e.x, e.y);
  }

  // ───────────── 魔王：雷鼓獸（雷音塔） ─────────────
  // 背上圍著一圈雷鼓的大猛獸，全身繃緊：棍子、炸彈都打不進去。牠一擊鼓，天上的雷就往主角腳下打
  // 弱點是牠自己的雷：讓雷打在牠背上的鼓（站在牠旁邊等雷的光圈出現再閃開，或插下雷令旗），牠會被電得全身發麻，這段時間才打得痛
  //   擊鼓：舉起雙手（預兆），雷一道道往主角腳下打（落點先亮光圈）
  //   衝撞：低頭（預兆：往主角的方向一排紅色箭頭，最後 0.2 秒鎖定），直直衝過去，撞到牆會暈一下（這時也引得到雷）
  //   橫掃：靠太近時舉起爪子（預兆：身邊一圈紅色），往四周一掃
  // 血量一半以下進第 2 階段：雷變多、擊鼓後一定衝撞、還會叫出雷球
  function drumGo(e, s) { e.state = s; e.st = 0; e.fired = 0; e.shake = { beat: 0.6, swipe: 0.45 }[s] || 0; if (s === 'beat') sfx(70, 0.3, 'square', 0.05, 20); if (s === 'swipe') sfx(160, 0.2, 'sawtooth', 0.03, 80); }
  function drumFree(e, x, y) { const b = e.bounds; return x > b[0] + 16 && x < b[2] - 16 && y > b[1] + 4 && y < b[3] + 2 && canStand({}, x - 16, y) && canStand({}, x + 16, y) && canStand({}, x, y); }
  function drumShock(e) {
    e.dx = null; drumGo(e, 'stun'); e.vis = 1; st.quake = 0.35; fx_(e.x, e.y - 30, 'zap'); fx_(e.x - 16, e.y - 24, 'zap'); fx_(e.x + 16, e.y - 24, 'zap');
    sfx(1500, 0.5, 'square', 0.03, -1200); sfx(90, 0.6, 'sawtooth', 0.05, -40);
    toast('雷打中了雷鼓獸背上的鼓！牠被電得全身發麻！快打！', 2.6);
  }
  function drumSpark(e) { // 第 2 階段：叫出雷球（最多 2 隻）
    if (st.ents.filter(o => o.type === 'ballspark' && o.minion && !o.dead).length >= 2) return;
    const s = Math.random() < 0.5 ? -1 : 1, a = Math.random() * 6.283, x = e.x + s * 34, y = e.y - 4;
    st.ents.push({ type: 'ballspark', x, y, hp: 2, enemy: true, minion: true, ghost: true, flash: 0, kt: 0, kvx: 0, kvy: 0, t: 0, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, cd: 2, pause: 0, pat: 0, room: e.room, bounds: e.bounds });
    fx_(x, y - 10, 'zap');
  }
  function updateDrum(e, dt) {
    const p = st.p, fast = e.phase >= 2 ? 0.8 : 1, dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1;
    if (e.phase === 1 && e.hp <= e.max * 0.5) { e.phase = 2; toast(`${e.name}發怒了！`); sfx(90, 0.6, 'sawtooth', 0.06, 60); }
    switch (e.state) {
      case 'rise': // 開場：一道雷打在牠身上，背上的鼓一個個亮起來
        e.vis = Math.min(1, e.st / e.riseT); e.under = e.vis < 0.5;
        if (e.st >= e.riseT) { e.vis = 1; e.under = false; drumGo(e, 'walk'); }
        break;
      case 'walk': { // 慢慢走向主角；靠太近就橫掃，走一陣子就擊鼓
        e.face = dx > 0 ? 1 : -1;
        if (dist > 40) { const sp = 22 * (e.phase >= 2 ? 1.3 : 1) * dt, nx = e.x + dx / dist * sp, ny = e.y + dy / dist * sp; if (drumFree(e, nx, e.y)) e.x = nx; if (drumFree(e, e.x, ny)) e.y = ny; }
        if (dist < 46 && e.st > 0.5) { drumGo(e, 'swipe'); break; }
        if (e.st >= 1.3 * fast) drumGo(e, 'beat');
        break;
      }
      case 'swipe': // 橫掃：舉起爪子 0.45 秒，往四周一掃
        if (!e.fired && e.st >= 0.45) { e.fired = 1; st.quake = 0.12; sfx(240, 0.15, 'sawtooth', 0.045, -160); fx_(e.x - 30, e.y - 6, 'puff'); fx_(e.x + 30, e.y - 6, 'puff'); if ((dx / 44) ** 2 + (dy / 22) ** 2 < 1) hurt(2, e.x, e.y); }
        if (e.st >= 0.95) drumGo(e, 'beat');
        break;
      case 'beat': { // 擊鼓：一輪輪的雷追著主角打（第 2 階段每輪多一道打在旁邊）
        const n = e.phase >= 2 ? 4 : 3;
        if (e.st >= 0.6 && e.fired < n && e.st >= 0.6 + e.fired * 0.5) {
          if (!e.fired && e.phase >= 2) drumSpark(e);
          e.fired++; addThunder(p.x, p.y, 0, 0.9); sfx(65, 0.25, 'square', 0.06, 30); st.quake = Math.max(st.quake || 0, 0.08);
          if (e.phase >= 2) { const a = Math.random() * 6.283; addThunder(p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 22, 0.15, 0.9); }
        }
        if (e.st >= 0.6 + n * 0.5 + 0.9) { if (e.phase >= 2 || Math.random() < 0.5) drumGo(e, 'charge'); else drumGo(e, 'walk'); }
        break;
      }
      case 'charge': { // 衝撞：低頭蓄力，最後 0.2 秒鎖定方向，再直直衝過去
        const wind = 0.7 * fast;
        if (e.st < wind) { if (e.st < wind - 0.2 || e.dx == null) { const a = Math.atan2(dy, dx); e.dx = Math.cos(a); e.dy = Math.sin(a); e.face = e.dx > 0 ? 1 : -1; } break; }
        if (!e.fired) { e.fired = 1; sfx(120, 0.4, 'sawtooth', 0.05, 80); }
        const s = 210 * dt, nx = e.x + e.dx * s, ny = e.y + e.dy * s;
        if (!drumFree(e, nx, ny)) { drumGo(e, 'bonk'); st.quake = 0.35; sfx(60, 0.4, 'square', 0.06, -20); fx_(e.x + e.dx * 24, e.y - 14, 'rubble'); fx_(e.x + e.dx * 24, e.y - 8, 'puff'); break; }
        e.x = nx; e.y = ny; if (Math.random() < dt * 20) fx_(e.x - e.dx * 18, e.y - 2, 'puff');
        if (e.st >= wind + 1.3) drumGo(e, 'recover');
        break;
      }
      case 'bonk': if (e.st >= 0.9) drumGo(e, 'recover'); break; // 撞牆：頭昏一下
      case 'stun': if (e.st >= (e.phase >= 2 ? 3 : 3.5)) { drumGo(e, 'recover'); sfx(300, 0.3, 'sawtooth', 0.03, 200); } break; // 全身發麻：這時才打得痛
      case 'recover': if (e.st >= 0.5) { e.dx = null; drumGo(e, 'walk'); } break;
    }
    // 碰到身體會受傷（發麻時不會）
    if (!e.under && e.state !== 'stun' && Math.abs(dx) < 22 && dy > -14 && dy < 8) hurt(2, e.x, e.y);
  }

  // ───────────── 魔王：沙蠍女王（流沙古城） ─────────────
  // 正面朝下的大蠍子，全身硬殼：棍子、炸彈、火都打不進去。牠會鑽進沙裡（只看得到一道沙浪）追著主角，再從腳下竄出來
  // 弱點是風：趁牠鑽在沙裡時用芭蕉扇把沙吹開，牠會被吹出來翻倒、肚子朝天，這段時間才打得痛
  //   尾刺：舉高尾巴（預兆：往主角的方向一條閃爍的紅色虛線，最後 0.2 秒鎖定），把整條尾巴往前刺出去
  //   吐沙：揚起一圈沙（預兆），吐出一排扇形的沙彈　　鑽沙：沉進沙裡追過來，竄出來前沙浪抖動、地上一圈紅光（預兆）
  // 血量一半以下進第 2 階段：動作變快、連刺兩次、沙彈變多，鑽沙時還會放出兩道假沙浪（照妖鏡或芭蕉扇可以弄散）
  function queenGo(e, s) { e.state = s; e.st = 0; e.fired = 0; e.shake = { stab: 0.4, spray: 0.5, burrow: 0.5 }[s] || 0; if (s === 'stab' || s === 'spray') sfx(150, 0.25, 'sawtooth', 0.03, -40); }
  function queenFree(e, x, y) { const b = e.bounds; return x > b[0] + 14 && x < b[2] - 14 && y > b[1] + 4 && y < b[3] + 2 && canStand({}, x - 14, y) && canStand({}, x + 14, y) && canStand({}, x, y); }
  function queenBlown(e) { // 被芭蕉扇吹出沙裡：飛起來翻過身
    e.under = false; e.vis = 1; queenGo(e, 'blown'); st.quake = 0.25;
    for (const o of st.ents) if (o.type === 'qfake' && !o.dead) { o.dead = true; fx_(o.x, o.y - 4, 'sand'); }
    fx_(e.x, e.y - 6, 'sand'); fx_(e.x - 16, e.y - 4, 'sand'); fx_(e.x + 16, e.y - 4, 'sand'); sfx(500, 0.35, 'sawtooth', 0.03, -300); sfx(120, 0.3, 'square', 0.04, -40);
    toast('沙蠍女王被吹出沙裡，翻過去了！快打牠的肚子！', 2.4);
  }
  function updateQueen(e, dt) {
    const p = st.p, fast = e.phase >= 2 ? 0.75 : 1, dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1;
    if (e.phase === 1 && e.hp <= e.max * 0.5) { e.phase = 2; toast(`${e.name}發怒了！`); sfx(90, 0.6, 'sawtooth', 0.06, 60); }
    const walk = () => queenGo(e, 'walk');
    switch (e.state) {
      case 'rise': // 開場：從沙裡鑽出來
        e.vis = Math.min(1, e.st / e.riseT); e.under = e.vis < 0.5;
        if (e.st >= e.riseT) { e.vis = 1; e.under = false; walk(); }
        break;
      case 'walk': { // 爬向主角，過一下選一個招式；出兩招之後一定鑽沙
        e.face = dx > 0 ? 1 : -1;
        if (dist > 36) { const sp = 24 * (e.phase >= 2 ? 1.25 : 1) * dt, nx = e.x + dx / dist * sp, ny = e.y + dy / dist * sp; if (queenFree(e, nx, e.y)) e.x = nx; if (queenFree(e, e.x, ny)) e.y = ny; }
        if (e.st >= 1.3 * fast) {
          if (e.n >= 2) { e.n = 0; queenGo(e, 'burrow'); sfx(90, 0.6, 'sawtooth', 0.04, -30); break; }
          e.n++; const opt = (dist < 110 ? ['stab', 'stab', 'spray'] : ['spray', 'stab']).filter(s => s !== e.last);
          e.last = opt[Math.floor(Math.random() * opt.length)]; queenGo(e, e.last); e.wind = 0.7 * fast;
        }
        break;
      }
      case 'stab': { // 尾刺：從背上（e.x, e.y-14）往瞄準的方向刺出去 reach 那麼遠
        const ox = e.x, oy = e.y - 14;
        if (e.st < e.wind - 0.2) { const a = Math.atan2(p.y - 7 - oy, p.x - ox); e.ax = Math.cos(a); e.ay = Math.sin(a); e.reach = 92; }
        if (!e.fired && e.st >= e.wind) { e.fired = 1; sfx(700, 0.15, 'sawtooth', 0.04, -500); st.quake = 0.08; }
        if (e.fired && e.st - e.wind < 0.25) { const k = Math.max(0, Math.min(e.reach, (p.x - ox) * e.ax + (p.y - 7 - oy) * e.ay)); if (Math.hypot(p.x - (ox + e.ax * k), p.y - 7 - (oy + e.ay * k)) < 10) hurt(2, ox, oy); }
        if (e.st >= e.wind + 0.6) { if (e.phase >= 2 && !e.twice) { e.twice = true; queenGo(e, 'stab'); e.wind = 0.45; } else { e.twice = false; walk(); } }
        break;
      }
      case 'spray': // 吐沙：第 1 階段 5 顆，第 2 階段 7 顆
        if (!e.fired && e.st >= 0.55) {
          e.fired = 1; const n = e.phase >= 2 ? 7 : 5, mx = e.x, my = e.y - 16, a0 = Math.atan2(p.y - 7 - my, p.x - mx);
          for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.26; st.ents.push({ type: 'shot', kind: 'sandbolt', x: mx + Math.cos(a) * 10, y: my + Math.sin(a) * 6, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 3, t: 0 }); }
          sfx(300, 0.35, 'sawtooth', 0.03, -150); fx_(mx, my + 6, 'sand');
        }
        if (e.st >= 1.2) walk();
        break;
      case 'burrow': // 鑽進沙裡
        e.vis = Math.max(0, 1 - e.st / 0.6); e.under = e.st > 0.3;
        if (e.st >= 0.6) {
          queenGo(e, 'under'); e.vis = 0; e.under = true; fx_(e.x, e.y - 4, 'sand');
          if (e.phase >= 2) for (const s of [-1, 1]) { const q = { type: 'qfake', x: e.x + s * 40, y: e.y, hp: 1, enemy: true, minion: true, under: true, ghost: true, flash: 0, kt: 0, kvx: 0, kvy: 0, t: 0, room: e.room, bounds: e.bounds }; if (canStand(q, q.x, q.y)) st.ents.push(q); }
          if (!st.flags.qhint) { st.flags.qhint = true; toast(p.items.includes('fan') ? '沙蠍女王鑽進沙裡了！用芭蕉扇把沙吹開！' : '沙蠍女王鑽進沙裡了！', 2.4); }
        }
        break;
      case 'under': { // 在沙底下追主角（穿得過柱子）；追夠了就竄出來
        if (dist > 4) { const sp = Math.min(dist, 72 * dt), b = e.bounds; e.x = Math.max(b[0] + 14, Math.min(b[2] - 14, e.x + dx / dist * sp)); e.y = Math.max(b[1] + 6, Math.min(b[3], e.y + dy / dist * sp)); }
        if (e.st >= (e.phase >= 2 ? 2.4 : 3) || (dist < 8 && e.st > 1.2)) { if (!queenFree(e, e.x, e.y)) { const b = e.bounds, cx = (b[0] + b[2]) / 2 - e.x, cy = (b[1] + b[3]) / 2 - e.y, cd = Math.hypot(cx, cy) || 1; e.x += cx / cd * 90 * dt; e.y += cy / cd * 90 * dt; break; } queenGo(e, 'erupt'); sfx(110, 0.5, 'sawtooth', 0.035, 80); }
        break;
      }
      case 'erupt': // 竄出來：沙浪抖動、地上一圈紅光（0.5 秒預兆），然後整隻竄出來，身邊的人會被撞飛
        if (e.st >= 0.5) {
          if (!e.fired) { e.fired = 1; e.under = false; st.quake = 0.3; fx_(e.x, e.y - 6, 'sand'); fx_(e.x - 18, e.y - 2, 'sand'); fx_(e.x + 18, e.y - 2, 'sand'); sfx(80, 0.4, 'sawtooth', 0.06, -30); if (Math.hypot(p.x - e.x, (p.y - e.y) * 1.4) < 30) hurt(2, e.x, e.y); }
          e.vis = Math.min(1, (e.st - 0.5) / 0.25);
        }
        if (e.st >= 1) { e.vis = 1; walk(); }
        break;
      case 'blown': if (e.st >= 0.5) { queenGo(e, 'stun'); st.quake = 0.2; fx_(e.x, e.y - 4, 'puff'); sfx(100, 0.3, 'square', 0.05, -40); } break; // 被吹到半空中翻過身
      case 'stun': if (e.st >= (e.phase >= 2 ? 3 : 3.5)) { queenGo(e, 'right'); sfx(400, 0.2, 'square', 0.03, 300); } break; // 肚子朝天：這時才打得痛
      case 'right': if (e.st >= 0.5) { e.n = 0; walk(); } break; // 翻回來
    }
    // 碰到身體會受傷（翻倒時不會）
    if (!e.under && !['stun', 'blown', 'right'].includes(e.state) && Math.abs(e.x - p.x) < 22 && p.y > e.y - 14 && p.y < e.y + 8) hurt(2, e.x, e.y);
  }

  // ───────────── 魔王：殭屍將軍（古墓） ─────────────
  // 披著鎧甲的大殭屍，拿一把長柄大刀。房間四角有燭台：燭台亮著時打得到牠；牠會颳起陰風把燭台全部吹熄，躲進黑暗裡（只看得到一對紅眼睛），這時打不到
  // 弱點是光：用火葫蘆把燭台重新點亮（亮著的燭台有 2 座以上），或用長明燈放出強光，牠就會被照得現出原形、愣住一下
  //   掃擊：舉起大刀（預兆：前方地上一道紅色的弧），往前橫掃半圈　　召喚：跺地，主角附近的地底爬出殭屍（落點先冒土）
  //   陰風：張開雙手（預兆：身邊一圈紫色的風），吹熄所有燭台
  // 血量一半以下進第 2 階段：走得比較快、連續掃擊兩次、召喚 3 隻、比較快又吹熄燭台
  function genGo(e, s) { e.state = s; e.st = 0; e.fired = 0; e.shake = { sweep: 0.4, summon: 0.6, douse: 0.8 }[s] || 0; if (s === 'douse') sfx(200, 0.8, 'sine', 0.03, -120); if (s === 'sweep') sfx(160, 0.2, 'sawtooth', 0.03, 80); }
  function genLit(e) { const r = roomAt(e.x, e.y); let n = 0; for (let y = r.ry * RH; y < (r.ry + 1) * RH; y++) for (let x = r.rx * RW; x < (r.rx + 1) * RW; x++) if (tileAt(x, y) === 'V') n++; return n; }
  function genFree(e, x, y) { const b = e.bounds; return x > b[0] + 6 && x < b[2] - 6 && y > b[1] + 2 && y < b[3] + 2 && canStand({}, x - 9, y) && canStand({}, x + 9, y); }
  function genZombie(e, x, y) { // 從地底爬出來的殭屍（倒下就不會再爬起來）
    const b = e.bounds; x = Math.max(b[0] + 4, Math.min(b[2] - 4, x)); y = Math.max(b[1] + 6, Math.min(b[3], y));
    const z = { type: 'zombie', x, y, hp: 2, enemy: true, undead: true, minion: true, revived: true, state: 'rise', st: 0, under: true, flash: 0, kt: 0, kvx: 0, kvy: 0, t: 0, cd: 1, wind: 0, dash: 0, room: e.room, bounds: b };
    if (!canStand(z, x, y)) return; st.ents.push(z); fx_(x, y - 2, 'rubble');
  }
  function updateGeneral(e, dt) {
    const p = st.p, fast = e.phase >= 2 ? 0.75 : 1, dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1, lit = genLit(e) >= 2 || st.flare > 0;
    if (e.phase === 1 && e.hp <= e.max * 0.5) { e.phase = 2; toast(`${e.name}發怒了！`); sfx(90, 0.6, 'sawtooth', 0.06, 60); }
    if (e.state !== 'rise') { // 被光照到就現形；四周暗下來又躲回黑暗裡
      e.dT += dt;
      if (e.shade && lit) { e.shade = false; genGo(e, 'stagger'); fx_(e.x, e.y - 30, 'spark'); sfx(1200, 0.3, 'triangle', 0.04, -600); toast('殭屍將軍被光照得現出原形了！快攻擊！', 2); }
      else if (!e.shade && !lit && e.state !== 'douse') { e.shade = true; e.dT = 0; toast('殭屍將軍躲進黑暗裡了……', 1.6); }
    }
    const walk = () => genGo(e, 'walk');
    switch (e.state) {
      case 'rise': // 開場：從土裡慢慢爬出來
        e.vis = Math.min(1, e.st / e.riseT); e.under = e.vis < 0.6;
        if (e.st >= e.riseT) { e.vis = 1; e.under = false; e.dT = 0; walk(); }
        break;
      case 'walk': { // 拖著腳步走向主角（躲在黑暗裡時走得比較快），過一下選一個招式
        e.face = dx > 0 ? 1 : -1;
        const sp = (e.shade ? 40 : 26) * (e.phase >= 2 ? 1.25 : 1) * (0.7 + Math.abs(Math.sin(e.t * 4)) * 0.6) * dt;
        if (dist > 28) { const nx = e.x + dx / dist * sp, ny = e.y + dy / dist * sp; if (genFree(e, nx, e.y)) e.x = nx; if (genFree(e, e.x, ny)) e.y = ny; }
        if (e.st >= 1.4 * fast) {
          if (!e.shade && e.dT >= (e.phase >= 2 ? 6 : 8)) { genGo(e, 'douse'); break; }
          const opt = dist < 60 ? ['sweep', 'sweep'] : ['sweep']; if (st.ents.filter(o => o.minion && !o.dead).length < (e.phase >= 2 ? 3 : 2) && e.last !== 'summon') opt.push('summon');
          e.last = opt[Math.floor(Math.random() * opt.length)]; genGo(e, e.last); e.wind = (e.shade ? 0.5 : 0.65) * fast;
        }
        break;
      }
      case 'sweep': // 掃擊：舉刀（最後 0.15 秒鎖定方向），往前橫掃半圈
        if (e.st < e.wind - 0.15) e.face = dx > 0 ? 1 : -1;
        if (!e.fired && e.st >= e.wind) { e.fired = 1; sfx(500, 0.2, 'sawtooth', 0.045, -350); st.quake = 0.1; if (dist < 46 && dx * e.face > -10 && Math.abs(dy) < 30) hurt(2, e.x, e.y); }
        if (e.st >= e.wind + 0.45) { if (e.phase >= 2 && !e.twice) { e.twice = true; genGo(e, 'sweep'); e.wind = 0.4; } else { e.twice = false; walk(); } }
        break;
      case 'summon': // 召喚：跺地，主角附近的地底爬出殭屍
        if (!e.fired && e.st >= 0.6) { e.fired = 1; st.quake = 0.25; sfx(70, 0.4, 'sawtooth', 0.05, -20); const n = e.phase >= 2 ? 3 : 2; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 30 + Math.random() * 30; genZombie(e, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.7); } }
        if (e.st >= 1.2) walk();
        break;
      case 'douse': // 陰風：吹熄房間裡所有的燭台，躲進黑暗
        if (!e.fired && e.st >= 0.8) {
          e.fired = 1; const r = roomAt(e.x, e.y);
          for (let y = r.ry * RH; y < (r.ry + 1) * RH; y++) for (let x = r.rx * RW; x < (r.rx + 1) * RW; x++) if (tileAt(x, y) === 'V') { st.grid[y][x] = 'U'; fx_(x * T + 8, y * T - 6, 'steam'); }
          e.shade = true; e.dT = 0; sfx(300, 0.9, 'sine', 0.04, -250); toast('一陣陰風吹熄了燭火！殭屍將軍躲進黑暗裡了！', 2.4);
        }
        if (e.st >= 1.3) walk();
        break;
      case 'stagger': if (e.st >= 1.4) { e.dT = 0; walk(); } break; // 被光照到，愣住一下
    }
    if (!e.under && Math.abs(e.x - p.x) < 15 && p.y > e.y - 12 && p.y < e.y + 8) hurt(2, e.x, e.y); // 碰到身體會受傷
  }

  // ───────────── 魔王：霜狼（冰晶宮） ─────────────
  // 披著一身冰甲：棍子、炸彈、水彈都打不進去。弱點是火：用火葫蘆的火球燒牠，冰甲會融掉，這段時間才打得痛；過一陣子冰甲會重新結起來（冰甲慢慢浮現是預兆）
  //   衝撞：伏低身體抖動、前方出現一排紅色箭頭（預兆），再直直衝過去；撞到牆或柱子會頭昏一下，天花板的冰柱跟著掉下來（落點地上先有影子）
  //   冰息：張嘴抖一下（預兆），吐出一排扇形的冰碴
  //   狼嚎（第 2 階段）：仰頭抖一下（預兆），主角身邊掉下一圈冰柱
  // 血量一半以下進第 2 階段：衝撞連續兩次、冰息變多、加上狼嚎，冰甲也結得比較快
  function wolfGo(e, s) { e.state = s; e.st = 0; e.fired = 0; e.shake = { charge: 0.7, breath: 0.5, howl: 0.6, stagger: 0.8 }[s] || 0; if (s === 'charge' || s === 'breath') sfx(140, 0.25, 'sawtooth', 0.03, -40); }
  function wolfFree(e, x, y) { const b = e.bounds; return x > b[0] + 10 && x < b[2] - 10 && y > b[1] + 2 && y < b[3] + 2 && canStand({}, x - 12, y) && canStand({}, x + 12, y) && canStand({}, x, y); }
  function wolfMelt(e) { // 火球打中冰甲：冰甲融掉，牠痛得退一下
    e.armor = false; e.melt = e.phase >= 2 ? 6 : 7; fx_(e.x, e.y - 18, 'steam'); fx_(e.x, e.y - 14, 'icebreak'); fx_(e.x - 12, e.y - 10, 'icebreak');
    sfx(700, 0.5, 'sine', 0.04, -500); sfx(200, 0.3, 'sawtooth', 0.03, -60); toast('冰甲融化了！快攻擊！', 2); wolfGo(e, 'stagger');
  }
  function wolfIcicles(e, n) { const p = st.p; addSpike(p.x, p.y, 0.1, 0.9, 'ice'); for (let i = 1; i < n; i++) { const a = Math.random() * 6.283, r = 26 + Math.random() * 46; addSpike(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.7, 0.1 + i * 0.12, 0.9, 'ice'); } }
  function updateWolf(e, dt) {
    const p = st.p, fast = e.phase >= 2 ? 0.75 : 1, dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1;
    if (e.phase === 1 && e.hp <= e.max * 0.5) { e.phase = 2; toast(`${e.name}發怒了！`); sfx(90, 0.6, 'sawtooth', 0.06, 60); }
    if (!e.armor && e.state !== 'stagger' && e.state !== 'refreeze') { e.melt -= dt; if (e.melt <= 0 && e.state === 'prowl') { wolfGo(e, 'refreeze'); sfx(1500, 0.9, 'sine', 0.02, -900); } } // 冰甲融掉後過一陣子（踱步時）重新結冰
    const prowl = () => { wolfGo(e, 'prowl'); const a = Math.random() * 6.283; e.goal = [p.x + Math.cos(a) * 80, p.y + Math.sin(a) * 50]; };
    switch (e.state) {
      case 'rise': // 開場：從上面跳下來，落地時地面一震、仰頭長嚎
        e.air = 90 * Math.max(0, 1 - e.st / e.riseT) ** 2; e.under = e.st < e.riseT;
        if (e.st >= e.riseT) { e.air = 0; e.under = false; st.quake = 0.3; fx_(e.x - 12, e.y - 2, 'puff'); fx_(e.x + 12, e.y - 2, 'puff'); sfx(70, 0.4, 'sawtooth', 0.06, -20); prowl(); }
        break;
      case 'prowl': { // 繞著主角踱步，過一下選一個招式
        e.face = dx > 0 ? 1 : -1;
        const gx = e.goal[0] - e.x, gy = e.goal[1] - e.y, gd = Math.hypot(gx, gy);
        if (gd > 4) { const sp = (e.phase >= 2 ? 70 : 55) * dt, nx = e.x + gx / gd * sp, ny = e.y + gy / gd * sp; if (wolfFree(e, nx, e.y)) e.x = nx; if (wolfFree(e, e.x, ny)) e.y = ny; }
        if (e.st >= 1.3 * fast) { const opt = ['charge', 'breath', 'charge']; if (e.phase >= 2) opt.push('howl'); const c = opt.filter(s => s !== e.last); e.last = c[Math.floor(Math.random() * c.length)]; wolfGo(e, e.last); }
        break;
      }
      case 'charge': { // 衝撞：伏低（最後 0.2 秒鎖定方向），再直直衝過去，撞到東西才停
        const wind = (e.twice ? 0.45 : 0.75) * fast;
        if (e.st < wind) { if (e.st < wind - 0.2) { e.dx = dx / dist; e.dy = dy / dist; e.face = e.dx > 0 ? 1 : -1; } break; }
        if (!e.fired) { e.fired = 1; sfx(220, 0.3, 'sawtooth', 0.04, 200); }
        const sp = (e.phase >= 2 ? 250 : 220) * dt, nx = e.x + e.dx * sp, ny = e.y + e.dy * sp;
        if (wolfFree(e, nx, ny)) { e.x = nx; e.y = ny; }
        else { // 撞上牆或柱子：頭昏，天花板的冰柱掉下來
          wolfGo(e, 'bonk'); st.quake = 0.35; fx_(e.x + e.face * 22, e.y - 14, 'icebreak'); sfx(90, 0.35, 'square', 0.06, -40); sfx(1600, 0.2, 'square', 0.02, -1200);
          wolfIcicles(e, e.phase >= 2 ? 4 : 3); break;
        }
        if (e.st >= wind + 1.6) { e.twice = false; prowl(); }
        break;
      }
      case 'bonk': // 撞牆頭昏：第 2 階段頭昏得比較短，接著再衝一次
        if (e.st >= (e.phase >= 2 ? 0.7 : 1.1)) { if (e.phase >= 2 && !e.twice) { e.twice = true; wolfGo(e, 'charge'); } else { e.twice = false; prowl(); } }
        break;
      case 'breath': // 冰息：一排扇形的冰碴（第 2 階段 7 顆）
        e.face = dx > 0 ? 1 : -1;
        if (!e.fired && e.st >= 0.5) {
          e.fired = 1; const n = e.phase >= 2 ? 7 : 5, mx = e.x + e.face * 26, my = e.y - 16, a0 = Math.atan2(p.y - 7 - my, p.x - mx);
          for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.24; st.ents.push({ type: 'shot', kind: 'iceShard', x: mx + Math.cos(a) * 6, y: my + Math.sin(a) * 6, vx: Math.cos(a) * 100, vy: Math.sin(a) * 100, life: 3, t: 0 }); }
          sfx(1400, 0.35, 'sawtooth', 0.025, -900);
        }
        if (e.st >= 1.1) prowl();
        break;
      case 'howl': // 狼嚎：主角身邊掉下一圈冰柱
        if (!e.fired && e.st >= 0.6) { e.fired = 1; sfx(330, 0.9, 'sine', 0.04, 260); wolfIcicles(e, 6); }
        if (e.st >= 1.6) prowl();
        break;
      case 'stagger': if (e.st >= 0.8) prowl(); break; // 冰甲被融掉，痛得退一下
      case 'refreeze': // 重新結冰（預兆 1.1 秒）：這段時間還打得痛
        if (e.st >= 1.1) { e.armor = true; fx_(e.x, e.y - 18, 'frost'); fx_(e.x - 14, e.y - 10, 'frost'); fx_(e.x + 14, e.y - 10, 'frost'); sfx(1800, 0.3, 'square', 0.025, -600); toast('霜狼又結起了冰甲！', 1.6); prowl(); }
        break;
    }
    // 碰到身體會受傷（衝撞時範圍比較大）
    if (!e.under && Math.abs(e.x - p.x) < (e.state === 'charge' && e.fired ? 24 : 20) && Math.abs(e.y - p.y) < 11) hurt(2, e.x, e.y);
  }

  // ───────────── 魔王：鯰魚大王（河底水府） ─────────────
  // 平常躲在水池裡（只看得到水面下的黑影，打不到），游到池邊才浮出頭來：
  //   噴水：鼓起臉頰（預兆）後吐出扇形水彈　　水柱：潛水時，主角腳下先冒泡，過一下噴出水柱
  //   吸氣：張大嘴巴一直吸，把主角和附近的東西往嘴裡拉——這時把霹靂彈放在牠嘴邊，牠會連炸彈一起吞下去！
  // 炸彈在肚子裡爆炸後，牠會被炸飛到岸上翻肚暈倒幾秒，這時才打得痛（弱點）。血量一半以下進第 2 階段：水柱變多、會叫出水母
  function catfishSpots(e) {
    const P = e.pool, mx = (P.x0 + P.x1) / 2, my = (P.y0 + P.y1) / 2, sp = [];
    for (const f of [0.25, 0.5, 0.75]) { const x = P.x0 + (P.x1 - P.x0) * f; sp.push({ x, y: P.y0 + 13, lx: x, ly: P.y0 - 8 }, { x, y: P.y1 - 3, lx: x, ly: P.y1 + 20 }); }
    sp.push({ x: P.x0 + 16, y: my + 6, lx: P.x0 - 22, ly: my + 6 }, { x: P.x1 - 16, y: my + 6, lx: P.x1 + 22, ly: my + 6 });
    return sp;
  }
  function catfishGo(e, s) {
    e.state = s; e.st = 0; e.fired = 0;
    e.shake = s === 'spit' ? 0.5 : s === 'gulp' ? 0.8 : 0;
  }
  function updateCatfish(e, dt) {
    const p = st.p, fast = e.phase >= 2 ? 0.75 : 1;
    if (e.phase === 1 && e.hp <= e.max * 0.5) { e.phase = 2; toast(`${e.name}發怒了！`); sfx(90, 0.6, 'sawtooth', 0.06, 60); }
    const mouth = () => [e.x, e.y - 8];
    switch (e.state) {
      case 'rise': // 開場：從水池中央慢慢浮上來
        e.vis = Math.min(1, e.st / e.riseT); e.under = e.vis < 0.5;
        if (e.st >= e.riseT) { e.vis = 1; e.under = false; catfishGo(e, 'dive'); }
        break;
      case 'dive': { // 潛水：沉下去 → 黑影游到下一個池邊位置；同時在主角腳下放水柱
        if (!e.fired) {
          e.fired = 1; e.cnt++; e.fx0 = e.x; e.fy0 = e.y;
          const spots = catfishSpots(e), inhale = e.cnt % 2 === 0;
          let s;
          if (inhale) s = spots.reduce((a, b) => Math.hypot(a.lx - p.x, a.ly - p.y) < Math.hypot(b.lx - p.x, b.ly - p.y) ? a : b); // 吸氣：浮在離主角最近的池邊
          else { const o = spots.filter(q => Math.hypot(q.x - e.x, q.y - e.y) > 30); s = o[Math.floor(Math.random() * o.length)]; }
          e.spot = s; e.next = inhale ? 'inhale' : 'spit';
          if (e.vis > 0.5) { fx_(e.x, e.y - 4, 'splash'); sfx(260, 0.3, 'sine', 0.04, -150); }
          const n = e.phase >= 2 ? 3 : 1;
          for (let i = 0; i < n; i++) addSpike(p.x + (i ? (Math.random() - 0.5) * 70 : 0), p.y + (i ? (Math.random() - 0.5) * 40 : 0), 0.2 + i * 0.25, 0.8, true);
          if (e.phase >= 2 && Math.random() < 0.5 && st.ents.filter(o => o.type === 'jelly' && !o.dead).length < 2) for (const sx of [-1, 1]) addJelly(e, (e.pool.x0 + e.pool.x1) / 2 + sx * 40, e.pool.y1 + 24);
        }
        e.vis = Math.max(0, 1 - e.st / 0.3); e.under = true;
        const k = Math.min(1, e.st / (1.4 * fast)), sm = k * k * (3 - 2 * k);
        e.x = e.fx0 + (e.spot.x - e.fx0) * sm; e.y = e.fy0 + (e.spot.y - e.fy0) * sm;
        if (e.st >= 1.4 * fast + 0.2) { catfishGo(e, 'surface'); fx_(e.x, e.y - 4, 'splash'); sfx(330, 0.25, 'sine', 0.04, 200); }
        break;
      }
      case 'surface': e.vis = Math.min(1, e.st / 0.4); e.under = e.vis < 0.5; if (e.st >= 0.45) catfishGo(e, e.next); break;
      case 'spit': // 噴水彈：第 1 階段 3 顆，第 2 階段 5 顆
        if (!e.fired && e.st >= 0.5) {
          e.fired = 1; const n = e.phase >= 2 ? 5 : 3, a0 = Math.atan2(p.y - 7 - (e.y - 8), p.x - e.x);
          for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.3; st.ents.push({ type: 'shot', kind: 'bolt', x: e.x + Math.cos(a) * 12, y: e.y - 8 + Math.sin(a) * 8, vx: Math.cos(a) * 100, vy: Math.sin(a) * 100, life: 3, t: 0 }); }
          sfx(500, 0.2, 'sine', 0.05, 400);
        }
        if (e.st >= 1.2 * fast) catfishGo(e, 'dive');
        break;
      case 'inhale': { // 吸氣：張大嘴，把主角和附近的東西往嘴裡拉
        const [mx, my] = mouth(), dx = mx - p.x, dy = my - (p.y - 7), d = Math.hypot(dx, dy) || 1;
        if (e.st > 0.3 && e.st < 2.8) {
          if (d < 120 && p.kt <= 0) move(p, dx / d * 34 * dt, dy / d * 34 * dt);
          if (Math.floor(e.st * 8) !== Math.floor((e.st - dt) * 8)) sfx(160 + Math.random() * 40, 0.12, 'sawtooth', 0.012, 80);
          for (const o of st.ents) {
            if (o.dead || !(o.type === 'bomb' || (o.type === 'pick' && o.life < 9000))) continue;
            const ox = mx - o.x, oy = my - (o.y - 5), od = Math.hypot(ox, oy) || 1; if (od > 100) continue;
            o.x += ox / od * 75 * dt; o.y += oy / od * 75 * dt;
            if (od < 10) { o.dead = true; if (o.type === 'bomb') { catfishGo(e, 'gulp'); sfx(140, 0.2, 'square', 0.05, -60); toast(`${e.name}把霹靂彈吞下去了！`); return; } }
          }
          if (d < 16) hurt(2, mx, my);
        }
        if (e.st >= 3) catfishGo(e, 'dive');
        break;
      }
      case 'gulp': // 吞下炸彈：臉頰鼓起來抖，然後在肚子裡爆炸，整隻被炸飛到岸上
        if (e.st >= 0.8) {
          fx_(e.x, e.y - 10, 'boom'); st.quake = 0.35; sfx(70, 0.5, 'sawtooth', 0.08, -40); sfx(140, 0.25, 'square', 0.05, -110);
          e.fx0 = e.x; e.fy0 = e.y; catfishGo(e, 'fly');
        }
        break;
      case 'fly': { // 拋物線飛到岸上
        const k = Math.min(1, e.st / 0.5); e.x = e.fx0 + (e.spot.lx - e.fx0) * k; e.y = e.fy0 + (e.spot.ly - e.fy0) * k; e.air = Math.sin(k * Math.PI) * 26;
        if (k >= 1) { e.air = 0; catfishGo(e, 'stun'); fx_(e.x, e.y - 6, 'puff'); sfx(110, 0.2, 'square', 0.05, -40); }
        break;
      }
      case 'stun': // 翻肚暈倒：這時才打得痛（2026-12-25 試玩後從 3.5 秒縮短成 2.8 秒）
        if (e.st >= 2.8) { e.fx0 = e.x; e.fy0 = e.y; catfishGo(e, 'hop'); sfx(400, 0.15, 'square', 0.03, 300); }
        break;
      case 'hop': { // 醒過來，跳回水裡
        const k = Math.min(1, e.st / 0.45); e.x = e.fx0 + (e.spot.x - e.fx0) * k; e.y = e.fy0 + (e.spot.y - e.fy0) * k; e.air = Math.sin(k * Math.PI) * 20;
        if (k >= 1) { e.air = 0; e.vis = 1; catfishGo(e, 'dive'); }
        break;
      }
    }
    // 浮在水面時，靠太近會被咬
    if (!e.under && (e.state === 'spit' || e.state === 'surface') && Math.hypot(e.x - p.x, e.y - 8 - (p.y - 7)) < 18) hurt(2, e.x, e.y);
  }
  // 鯰魚大王叫出來的水母（只能在魔王房裡飄）
  function addJelly(b, x, y) {
    const a = Math.random() * 6.283, e = { type: 'jelly', x, y, hp: 2, enemy: true, ghost: true, minion: true, flash: 0, kt: 0, kvx: 0, kvy: 0, t: 0, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30, bounds: b.bounds };
    st.ents.push(e); fx_(x, y - 8, 'splash');
  }

  // ───────────── 魔王：青竹妖（竹林地窖） ─────────────
  // 竹竿身體一動也不動，靠招式攻擊。每個招式出手前都會抖動（預兆）：
  //   竹刺：地面先出現裂痕，過一下才冒出竹刺　　竹葉鏢：扇形射出　　召喚：叫出會跳的竹筍精
  //   鑽地（第 3 階段）：鑽進土裡換位置，冒出來時身邊一圈竹刺
  // 血量 60% 以下進第 2 階段（加上召喚、出招變快），30% 以下進第 3 階段（加上鑽地、竹刺排成一列追過來）
  function bossGo(e, s) {
    e.state = s; e.st = 0; e.fired = 0;
    e.shake = { darts: 0.55, spikes: 0.45, summon: 0.65, sink: 0.3 }[s] || 0;
    if (e.shake) sfx(180, 0.12, 'square', 0.025, -60);
  }
  function bossPick(e) {
    const minions = st.ents.filter(o => o.type === 'shoot' && !o.dead).length;
    let opt = ['spikes', 'darts'];
    if (e.phase >= 2 && minions < 2) opt.push('summon');
    if (e.phase >= 3) opt.push('sink', 'sink');
    if (opt.length > 1) opt = opt.filter(s => s !== e.last);
    return (e.last = opt[Math.floor(Math.random() * opt.length)]);
  }
  // 從地面冒出來的攻擊（落點先有預兆）：竹刺；style = true 是鯰魚大王的水柱，'fire' 是火鴉王的火柱，'ice' 是霜狼的冰柱（從上面掉下來）
  function addSpike(x, y, delay, warn, style) {
    const b = st.ents.find(o => o.boss), bd = b && b.bounds;
    if (bd) { x = Math.max(bd[0], Math.min(bd[2], x)); y = Math.max(bd[1] + 6, Math.min(bd[3], y)); }
    if (solidPx(x, y - 4)) return;
    st.ents.push({ type: 'spike', x, y, t: -(delay || 0), warn: warn || 0.75, flash: 0, water: style === true, fire: style === 'fire', icy: style === 'ice' });
  }
  function addShoot(x, y) {
    const e = { type: 'shoot', x, y, hp: 1, enemy: true, minion: true, flash: 0, kt: 0, kvx: 0, kvy: 0, t: 0, hop: 0.5 + Math.random() * 0.4, hopT: 0, hvx: 0, hvy: 0 };
    if (!canStand(e, x, y)) return; st.ents.push(e); fx_(x, y - 6, 'puff'); fx_(x, y - 4, 'rubble');
  }
  function updateBamboo(e, dt) {
    const p = st.p;
    const ph = e.hp > e.max * 0.6 ? 1 : e.hp > e.max * 0.3 ? 2 : 3;
    if (ph > e.phase) { e.phase = ph; toast(ph === 2 ? `${e.name}發怒了！` : `${e.name}拼命了！`); sfx(90, 0.6, 'sawtooth', 0.06, 60); e.shake = Math.max(e.shake, 0.5); }
    const fast = [0, 1, 0.78, 0.6][e.phase], tx = p.x, ty = p.y;
    switch (e.state) {
      case 'rise': // 從土裡冒出來（開場 2.2 秒；鑽地後 0.7 秒）
        e.vis = Math.min(1, e.st / e.riseT); e.under = e.vis < 0.6;
        if (e.st >= e.riseT) {
          e.vis = 1; e.under = false; bossGo(e, 'idle');
          if (e.ring) { e.ring = false; for (let i = 0; i < 8; i++) addSpike(e.x + Math.cos(i * Math.PI / 4) * 30, e.y + Math.sin(i * Math.PI / 4) * 22, 0, 0.5); }
        }
        break;
      case 'idle': if (e.st >= 1.3 * fast) bossGo(e, bossPick(e)); break;
      case 'darts': { // 竹葉鏢：第 1 階段 3 片，之後 5 片；第 3 階段連射兩輪
        const volleys = e.phase >= 3 ? 2 : 1;
        if (e.fired < volleys && e.st >= 0.55 + e.fired * 0.4) {
          e.fired++; const n = e.phase === 1 ? 3 : 5, a0 = Math.atan2(ty - 7 - (e.y - 28), tx - e.x) + (e.fired === 2 ? 0.16 : 0);
          for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.32; st.ents.push({ type: 'shot', kind: 'leafdart', x: e.x + Math.cos(a) * 10, y: e.y - 28 + Math.sin(a) * 6, vx: Math.cos(a) * 105, vy: Math.sin(a) * 105, life: 3, t: 0 }); }
          sfx(900, 0.1, 'triangle', 0.035, -500);
        }
        if (e.st >= 0.6 + volleys * 0.4) bossGo(e, 'idle');
        break;
      }
      case 'spikes': // 竹刺：落點先出現裂痕
        if (!e.fired && e.st >= 0.45) {
          e.fired = 1; sfx(120, 0.25, 'sawtooth', 0.04, -30);
          if (e.phase === 1) { addSpike(tx, ty); addSpike(tx - 26, ty, 0.15); addSpike(tx + 26, ty, 0.15); }
          else if (e.phase === 2) { addSpike(tx, ty); for (let i = 0; i < 4; i++) { const a = Math.random() * 6.283, r = 22 + Math.random() * 24; addSpike(tx + Math.cos(a) * r, ty + Math.sin(a) * r, 0.1 + i * 0.08); } }
          else { const a = Math.atan2(ty - e.y, tx - e.x); for (let i = 1; i <= 7; i++) addSpike(e.x + Math.cos(a) * (14 + i * 18), e.y + Math.sin(a) * (10 + i * 18), i * 0.09, 0.55); addSpike(tx, ty, 0.2); }
        }
        if (e.st >= 1.5 * fast) bossGo(e, 'idle');
        break;
      case 'summon': // 召喚竹筍精（最多 3 隻）
        if (!e.fired && e.st >= 0.65) {
          e.fired = 1; sfx(400, 0.2, 'square', 0.03, 400);
          for (const s of [-1, 1]) if (st.ents.filter(o => o.type === 'shoot' && !o.dead).length < 3) addShoot(e.x + s * 30, e.y + 10);
        }
        if (e.st >= 1.1) bossGo(e, 'idle');
        break;
      case 'sink': // 鑽地：沉進土裡，換到離主角遠一點的地方冒出來
        e.vis = Math.max(0, 1 - e.st / 0.5); e.under = e.st > 0.15;
        if (e.st >= 0.5) {
          const b = e.bounds, spots = BOSS_SPOTS.map(([fx, fy]) => [b[0] + fx * (b[2] - b[0]), b[1] + fy * (b[3] - b[1])]).filter(([x, y]) => Math.hypot(x - p.x, y - p.y) > 60 && Math.hypot(x - e.x, y - e.y) > 20);
          if (spots.length) { const s = spots[Math.floor(Math.random() * spots.length)]; e.x = s[0]; e.y = s[1]; }
          e.state = 'rise'; e.st = 0; e.riseT = 0.7; e.ring = true; e.shake = 0.7; sfx(70, 0.5, 'sawtooth', 0.05, 30);
        }
        break;
    }
    // 碰到魔王的身體會受傷（主角平常被身體擋住，主要是魔王從腳下冒出來的時候）
    if (!e.under && Math.abs(e.x - p.x) < 15 && p.y > e.y - 12 && p.y < e.y + 8) hurt(2, e.x, e.y);
  }
  // 血打光：先抖動、連續爆炸 2 秒，再消失
  function bossDown(e) {
    hitStop(0.3); st.quake = Math.max(st.quake || 0, 0.5); st.flash = Math.max(st.flash || 0, 0.25);
    e.hp = 0; e.dying = 2.2; e.shake = 2.2; e.under = false; if (e.kind === 'mecha') { e.state = 'prone'; e.fist = null; } if (e.kind === 'demon') { e.state = 'stun'; e.air = 0; e.orb = null; e.vis = 1; e.barrier = false; } if (e.kind === 'crow') { e.air = 0; e.state = 'stun'; } if (e.kind === 'wolf') { e.air = 0; e.armor = false; e.state = 'down'; } if (e.kind === 'general') { e.shade = false; e.state = 'down'; e.vis = 1; } if (e.kind === 'queen') { e.state = 'stun'; e.air = 0; e.vis = 1; } if (e.kind === 'drum') { e.state = 'stun'; e.vis = 1; e.dx = null; } if (e.kind === 'toad') { e.state = 'stun'; e.air = 0; e.tlen = 0; e.tx = null; }
    for (const o of st.ents) if (o.minion || o.type === 'spike' || o.type === 'thunder' || o.type === 'puddle' || o.type === 'wave' || o.type === 'fist' || (o.type === 'shot' && !o.friendly)) { o.dead = true; if (o.minion) fx_(o.x, o.y - 6, 'puff'); }
    for (const o of st.ents) if (o.type === 'trap') o.fire = 0; // 魔王啟動的地刺也一起停下來
    sfx(60, 1, 'sawtooth', 0.07, -20); toast(`打倒${e.name}了！`, 3);
  }
  function relightRoom(e) { const r = roomAt(e.x, e.y); for (let y = r.ry * RH; y < (r.ry + 1) * RH; y++) for (let x = r.rx * RW; x < (r.rx + 1) * RW; x++) if (tileAt(x, y) === 'U') { st.grid[y][x] = 'V'; fx_(x * T + 8, y * T - 6, 'spark'); } }
  function bossDead(e) {
    if (e.guard) { // 封印守衛：打倒就破了這道封印（地圖的 mechs 用 ['f', 旗標] 接著亮封印台、開天梯）
      e.dead = true; st.flags[e.guard] = true; fx_(e.x, e.y - 20, 'boom'); fx_(e.x, e.y - 10, 'puff'); st.flash = 0.3;
      if (e.kind === 'general') relightRoom(e); // 殭屍將軍的幻影：跟本尊一樣，打倒後燭台全部重新亮起來
      [523, 659, 784, 1047, 1319].forEach((n, i) => setTimeout(() => sfx(n, i === 4 ? 0.4 : 0.12, 'triangle', 0.05), i * 120)); updateMechs(); return;
    }
    e.dead = true; st.flags['boss_' + st.map] = true; fx_(e.x, e.y - 20, 'boom'); fx_(e.x, e.y - 10, 'puff');
    if (e.kind !== 'demon') { st.flags['peachAt_' + st.map] = [e.x, e.y]; st.ents.push(peachPick(e.x, e.y)); } // 最終魔王不掉蟠桃（體力上限最多 16 顆心）
    if (e.kind === 'general') relightRoom(e); // 打倒殭屍將軍：燭台全部重新亮起來
    if (G.music) G.music.jingle('victory'); else [392, 523, 659, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, i === 4 ? 0.4 : 0.12, 'triangle', 0.05), i * 120));
    if (e.kind === 'demon') { st.flags.cleared = true; st.endT = 3.5; } // 打倒最後的魔王：過一下進結局
    else { st.shardT = 2; st.flags['back_' + st.map] = true; } // 其他魔王：過一下飄出鎮雲珠的碎片；東西都拿完就送回迷宮入口（updateBack）
  }
  // ───────────── 開場演出 ─────────────
  // 夜裡的雲來鎮廣場 → 黑雲壓頂、魔影現身 → 鎮雲珠被奪走、碎成九片四散 → 主角來到雲來鎮。Z 跳到下一段，Esc 整段跳過
  const INTRO_END = 25.5, INTRO_CAPS = [
    [0.6, 5.2, ['雲來鎮的廣場上，供著一顆「鎮雲珠」。', '有它在，這一帶風調雨順，妖怪也不敢靠近。']],
    [5.6, 10.2, ['直到那一夜，天外飄來一大團黑雲……']],
    [10.4, 14.4, ['黑雲裡伸出一隻手，奪走了鎮雲珠——']],
    [14.6, 19.2, ['鎮雲珠碎成了九片，落到四面八方。', '撿到碎片的妖怪，一個個變得兇暴起來。']],
    [19.6, 25, null]
  ];
  const ALTAR_AT = [17.5 * T + 8, 13 * T + 14], INTRO_CAM = { x: ALTAR_AT[0] - 160, y: ALTAR_AT[1] - 118 };
  function beginGame() {
    const p = st.p; st.intro = null; loadMap('hub', 19, 21, 1); st.mode = 'play';
    say([`${HERO[p.hero].name}來到了雲來鎮。天上壓著一大片黑雲，廣場上的土地公好像在等什麼人……`, byHero('＠好大一片黑雲……隔這麼遠都聞得到妖氣。管牠是什麼妖怪，來一隻打一隻！', '＠好重的妖氣……這片黑雲不是自己長出來的。得先弄清楚這裡發生了什麼事。'), '先去找土地公問問鎮雲珠的事吧。']);
  }
  function updateIntro(dt) {
    const I = st.intro; I.t += dt;
    if (pressed.esc || I.t >= INTRO_END) { st.intro.t = INTRO_END; startFade(beginGame); return; }
    if (pressed.act) { const nx = INTRO_CAPS.find(c => c[0] > I.t + 0.05); I.t = nx ? nx[0] : INTRO_END; sfx(660, 0.04); }
    const pv = I.prev == null ? -1 : I.prev, at = k => pv < k && I.t >= k;
    if (at(12.6)) { sfx(1800, 0.3, 'square', 0.04, -1500); sfx(60, 1, 'sawtooth', 0.07, -20); [1568, 1319, 1047, 880].forEach((n, i) => setTimeout(() => sfx(n, 0.15, 'triangle', 0.03), 200 + i * 90)); }
    if (at(7.2)) sfx(70, 0.9, 'sawtooth', 0.05, -30);
    if (at(9.1)) sfx(55, 1.1, 'sawtooth', 0.05, -20);
    I.prev = I.t;
  }
  function drawIntro() {
    const t = st.intro.t, ramp = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
    const held = t < 10.5; // 10.5 秒以前鎮雲珠還好好地放在供台上
    const sc = sceneState(INTRO_CAM.x, INTRO_CAM.y); sc.ents = [{ type: 'altar', x: ALTAR_AT[0], y: ALTAR_AT[1], n: held ? 9 : 0, t: 0, flash: 0 }, { type: 'npc', id: 'tudi', spr: 'elder', x: 21 * T + 8, y: 13 * T + 14, t: st.t, flash: 0 }]; sc.t = st.t;
    present(G.world.draw(sc));
    // 夜色：一開始是寧靜的夜，黑雲來了之後越來越暗，最後稍微亮回來一點
    const dark = 0.28 + 0.42 * ramp(5, 8.5) - 0.12 * ramp(19, 23);
    bx.fillStyle = `rgba(10,8,34,${dark})`; bx.fillRect(0, 0, W, H);
    // 黑雲：從上方慢慢壓下來
    const cl = ramp(5, 9);
    if (cl > 0) {
      const g0 = bx.createLinearGradient(0, 0, 0, 100); g0.addColorStop(0, `rgba(16,8,30,${0.85 * cl})`); g0.addColorStop(1, 'rgba(16,8,30,0)'); bx.fillStyle = g0; bx.fillRect(0, 0, W, 100);
      for (let i = 0; i < 11; i++) { // 一團團的黑雲（三顆圓疊成一朵），上緣帶一點紫色的光
        const r = 16 + (i * 7) % 12, cx = ((i * 61 + t * (5 + (i % 3) * 3)) % 420) - 50, cy = -14 + (i % 3) * 11 + cl * 16;
        for (const [ox, oy, k] of [[-0.75, 0.15, 0.62], [0, -0.2, 0.85], [0.75, 0.15, 0.6]]) {
          const x = cx + ox * r, y = cy + oy * r, rr = r * k;
          bx.fillStyle = `rgba(38,26,60,${0.92 * cl})`; bx.beginPath(); bx.arc(x, y, rr, 0, Math.PI * 2); bx.fill();
          bx.strokeStyle = `rgba(140,100,190,${0.35 * cl})`; bx.lineWidth = 1; bx.beginPath(); bx.arc(x, y, rr - 0.5, Math.PI * 1.1, Math.PI * 1.9); bx.stroke();
        }
      }
    }
    // 魔影：在黑雲裡現身，奪走珠子後慢慢消失
    const da = ramp(8, 10) * (1 - ramp(15, 17.5));
    if (da > 0) {
      const im = t > 10.3 && t < 12.8 ? spr.demon.cast : spr.demon.idle[Math.floor(st.t * 2) % 2], k = 1.35 / G.K, w = G.iw(im) * k, h = G.ih(im) * k;
      bx.save(); bx.globalAlpha = da * 0.85; const g = bx.createRadialGradient(160, 40, 0, 160, 40, 60); g.addColorStop(0, 'rgba(150,60,200,0.45)'); g.addColorStop(1, 'rgba(60,20,90,0)'); bx.fillStyle = g; bx.fillRect(100, -20, 120, 120);
      bx.imageSmoothingEnabled = false; bx.drawImage(im, 160 - w / 2, 70 - h, w, h); bx.restore();
    }
    // 閃電
    for (const lt of [7.2, 9.1, 12.6]) { const k = 1 - ramp(lt, lt + 0.35); if (t >= lt && k > 0) { bx.fillStyle = `rgba(235,240,255,${0.55 * k})`; bx.fillRect(0, 0, W, H); } }
    // 鎮雲珠被吸上天（10.5～12.6 秒），然後碎成九片四散
    const base = [ALTAR_AT[0] - INTRO_CAM.x, ALTAR_AT[1] - INTRO_CAM.y - 27 / G.K], top = [160, 42];
    if (t >= 10.5 && t < 12.6) { const u = ramp(10.5, 12.5), e = u * u * (3 - 2 * u); G.world.drawPearl(bx, base[0] + (top[0] - base[0]) * e, base[1] + (top[1] - base[1]) * e + Math.sin(t * 9) * 1.2, 4.4 + u * 1.6, 9, st.t); }
    if (t >= 12.6 && t < 15.5) {
      const u = t - 12.6;
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / 9 + 0.2, sp = 120 + (i % 3) * 30, x = top[0] + Math.cos(a) * sp * u, y = top[1] + Math.sin(a) * sp * u * 0.8 + 30 * u * u;
        bx.save(); bx.globalCompositeOperation = 'lighter';
        for (let k = 1; k <= 4; k++) { const px = top[0] + Math.cos(a) * sp * (u - k * 0.04) , py = top[1] + Math.sin(a) * sp * (u - k * 0.04) * 0.8 + 30 * (u - k * 0.04) ** 2; bx.fillStyle = `rgba(255,220,140,${0.28 - k * 0.05})`; bx.fillRect(px - 1.5, py - 1.5, 3, 3); }
        const gl = bx.createRadialGradient(x, y, 0, x, y, 9); gl.addColorStop(0, 'rgba(255,225,140,0.7)'); gl.addColorStop(1, 'rgba(255,180,80,0)'); bx.fillStyle = gl; bx.fillRect(x - 9, y - 9, 18, 18);
        bx.translate(x, y); bx.rotate(st.t * 6 + i); bx.fillStyle = '#fff8d8'; bx.beginPath(); bx.moveTo(0, -4); bx.lineTo(2.6, 0); bx.lineTo(0, 4); bx.lineTo(-2.6, 0); bx.fill(); bx.fillStyle = 'rgba(255,210,120,0.8)'; bx.fillRect(-5, -0.5, 10, 1); bx.restore(); // 碎片：亮金色的菱形，帶一圈光暈
      }
    }
    // 主角走進廣場
    if (t >= 19.6) { const u = ramp(19.6, 23), y = 214 - u * 70, f = u < 1 ? Math.floor(st.t * 8) % 4 : 0; bigHero(st.p.hero, 1, f, 160, y, 1); }
    // 字幕
    const cap = INTRO_CAPS.find(c => t >= c[0] && t < c[1]);
    if (cap) {
      const lines = cap[2] || [`就在這時，${HERO[st.p.hero].name}來到了雲來鎮……`];
      box(16, 156, 288, 18 + lines.length * 13); lines.forEach((s, i) => text(s, 160, 162 + i * 13, { size: 10.5, align: 'center' }));
    }
    text('{act} 下一段　{esc} 跳過', 312, 6, { size: 8, align: 'right', color: '#a8a8c0' });
  }
  // ───────────── 結局 ─────────────
  function startEnding() {
    say(['幻天魔君化成一縷黑煙，散進了雲海裡……', '原來雲來鎮一帶的妖怪作亂，全是牠躲在天外雲宮裡暗中作祟。', byHero('＠哼，原來躲在背後搞鬼的就是你！看你還敢不敢再來！', '＠……終於結束了。雲來鎮的大家，可以安心過日子了。'), '籠罩在天上的黑雲一層層散開，金色的陽光灑落在雲來鎮上。', '廣場供台上的鎮雲珠，又發出了溫暖的光芒。'], () => startFade(() => { st.mode = 'ending'; st.end = { t: 0 }; st.dialog = null; }));
  }
  function endLines() {
    const p = st.p, peach = Math.max(0, (p.maxHp - 8) / 2), beat = BOSSES.filter(([f]) => st.flags[f]).length, fish = Object.keys(st.flags.book || {}).length;
    return ['雲來奇譚', '', `${HERO[p.hero].name}打倒了幻天魔君，`, '雲來鎮一帶的妖怪作亂，終於平息了。', '', '九片碎片合成的鎮雲珠，', '又回到了廣場的供台上。', '', '土地公笑著說：', '「天上的雲散了，大家又能安心過日子了。」', '', '── 冒險紀錄 ──', `打倒的魔王　${beat}／10`, `鎮雲珠碎片　${shardCount()}／9`, `蟠桃　${peach} 顆`, `魚類圖鑑　${fish}／${Object.keys(G.fish).length} 種`, `銀兩　${p.money} 兩`, '', '', '全劇終', '', '感謝遊玩！'];
  }
  const END_SPEED = 15; // 字幕每秒往上捲幾點
  function updateEnding(dt) {
    const E = st.end; E.t += dt;
    const done = E.t * END_SPEED > H - 60 + endLines().length * 14 - 110;
    if (done && pressed.act) { sfx(784, 0.1); startFade(() => { st.mode = 'title'; st.menu = 0; st.end = null; }); }
    else if (pressed.act) E.t += 1.5; // 按 {act} 捲快一點
  }
  function drawEnding() {
    present(G.world.draw(sceneState(150 + Math.sin(st.t * 0.1) * 40, 60)));
    const g = bx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,214,120,0.38)'); g.addColorStop(0.5, 'rgba(40,24,60,0.55)'); g.addColorStop(1, 'rgba(10,8,30,0.82)');
    bx.fillStyle = g; bx.fillRect(0, 0, W, H);
    for (let i = 0; i < 7; i++) { const a = -0.5 + i * 0.17 + Math.sin(st.t * 0.3 + i) * 0.03; bx.fillStyle = `rgba(255,236,170,${0.05 + (i % 2) * 0.03})`; bx.beginPath(); bx.moveTo(160, -20); bx.lineTo(160 + Math.cos(a + 1.57) * 400 - 60, 260); bx.lineTo(160 + Math.cos(a + 1.57) * 400 + 60, 260); bx.fill(); } // 從天上灑下來的光
    const f = Math.floor(st.t * 4) % 4, p = st.p; bigHero(p.hero, 0, f, 46, 186, 2.2);
    const lines = endLines(), top = H - 60 - Math.min(st.end.t * END_SPEED, H - 60 + lines.length * 14 - 110);
    lines.forEach((s, i) => { const y = top + i * 14; if (y < 4 || y > H - 12) return; const big = i === 0 || s === '全劇終'; text(s, 172, y, { size: big ? 14 : 9.5, align: 'center', color: big ? '#ffe066' : s.startsWith('──') ? '#ffd0dc' : '#ffffff' }); });
    if (st.end.t * END_SPEED > H - 60 + lines.length * 14 - 110 && Math.floor(st.t * 2) % 2) text('按 {act} 回到標題畫面', 172, 184, { size: 9, align: 'center', color: '#c9c9d8' });
  }
  // 輸給魔王可以從魔王房門口重打：走進魔王房那一刻記下門口的位置和主角的狀態
  function bossCheckpoint() { const p = st.p; st.retry = { map: st.map, room: rkey(st.room), x: p.x, y: p.y, dir: p.dir, p: JSON.parse(JSON.stringify(p)) }; }
  function playerDown() {
    const p = st.p, r = st.retry, toTitle = () => startFade(() => { st.mode = 'title'; st.menu = 0; }); p.hp = 0; stopCharge(p);
    const boss = st.ents.some(e => e.boss && !e.dead && !e.dying);
    if (r && boss && r.map === st.map && st.room && rkey(st.room) === r.room) ask(['體力耗盡了……', '要從魔王房門口重新挑戰嗎？'], c => c ? toTitle() : startFade(retryBoss), ['重新挑戰', '回到標題畫面']);
    else say(['體力耗盡了……', '回到標題畫面重新來過吧。'], toTitle);
  }
  function retryBoss() { // 道具、葫蘆瓶回到走進魔王房時的樣子，體力、法力補滿；魔王也從頭來過
    const r = st.retry, p = Object.assign(st.p, JSON.parse(JSON.stringify(r.p)));
    p.hp = p.maxHp; p.mp = 100; p.inv = 1.5; st.dialog = null;
    loadMap(r.map, (r.x - 8) / T, (r.y - 14) / T, r.dir); toast('重新挑戰！', 2);
  }
  function hurt(n, fromX, fromY) {
    const p = st.p; if (p.inv > 0) return;
    p.hp -= n; p.inv = 1.1; stopCharge(p); hitStop(0.09); st.quake = Math.max(st.quake || 0, 0.18); st.hurtFx = 0.4; if (p.pole && p.pole.grab) { p.pole.grab.x = p.x; p.pole.grab.y = p.y; } p.pole = null; p.leap = null; p.dash = null; p.air = 0; const a = Math.atan2(p.y - fromY, p.x - fromX); p.kvx = Math.cos(a) * 130; p.kvy = Math.sin(a) * 130; p.kt = 0.14;
    sfx(160, 0.18, 'sawtooth', 0.06, -90);
    if (st.fishing) { if (st.fishing.phase !== 'caught') st.toast = { s: '被打中了，釣線鬆脫了……', t: 2 }; st.fishing = null; }
    if (p.hp <= 0) playerDown();
  }

  // ───────────── 更新：遊戲中 ─────────────
  function updatePlay(dt) {
    const p = st.p, hs = HERO[p.hero];
    if (pressed.esc) { st.pause = { sel: 0 }; sfx(440, 0.05); return; }
    p.inv = Math.max(0, p.inv - dt); p.dashCd = Math.max(0, (p.dashCd || 0) - dt); p.spin = Math.max(0, p.spin - dt); p.whirl = Math.max(0, p.whirl - dt); p.cloak = Math.max(0, (p.cloak || 0) - dt); st.flare = Math.max(0, (st.flare || 0) - dt); st.flash = Math.max(0, (st.flash || 0) - dt); st.fogClear = Math.max(0, (st.fogClear || 0) - dt);
    st.eclipse = Math.max(0, Math.min(1, (st.eclipse || 0) + dt * (st.ents.some(e => e.type === 'tiangou' && e.shade && !e.dead) ? 1.6 : -1.2))); // 天狗吞了光：房間慢慢暗下來；光吐出來或天狗被打倒就慢慢亮回去
    if (st.slide) { updateSlide(dt); return; } // 換房間的時候，其他東西都先停住
    if (p.hole) { // 掉進洞裡：被吸到洞口中間、越縮越小，畫面暗下來後掉到下一層
      const h = p.hole; h.t += dt; p.walk = 0; p.x += (h.cx - p.x) * Math.min(1, dt * 12); p.y += (h.cy - p.y) * Math.min(1, dt * 12);
      if (h.t >= 0.45 && !st.fade) startFade(() => { p.hole = null; warpTo(h.to[0], h.to[1], null); p.dropY = 56; });
      return;
    }
    if (st.endT > 0) { st.endT -= dt; if (st.endT <= 0) { st.endT = 0; startEnding(); return; } } // 打倒最後的魔王：過一下進結局
    if (st.shardT > 0 && !st.dialog) { st.shardT -= dt; if (st.shardT <= 0) shardMsg(); }
    cres4Notice(); if (st.dialog) return;
    updateBack(dt); if (st.fade) return;
    if (st.fishing) { p.walk = 0; updateFishing(dt); updateEnts(dt); camTarget(false); return; } // 釣魚時不能移動，但妖怪照常行動
    updateCharge(p, dt);
    const onIce = tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T)) === 'i'; let steered = false; // 冰面：會滑
    const inQuick = !p.leap && !p.dash && quickAt(p.x, p.y - 3) > 0; // 流沙：走得很慢
    const inPoison = !p.leap && !p.dash && !st.flags.poisonpearl && tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T)) === 'p'; // 毒沼：也走得很慢（有避毒珠就不怕）
    if (p.blow > 0) { // 被守門石獸的狂沙吹回峽谷口：這段時間不能動
      p.blow -= dt; p.walk = 0; move(p, (p.blowV || 240) * dt, 0);
      if (Math.random() < dt * 24) fx_(p.x - 10 + Math.random() * 20, p.y - 2 - Math.random() * 14, 'sand');
    }
    else if (p.dropY > 0) { // 從上一層掉下來：落地前不能動
      p.walk = 0; p.dropY = Math.max(0, p.dropY - dt * 260);
      if (!p.dropY) { fx_(p.x, p.y - 2, 'puff'); st.quake = 0.15; sfx(110, 0.18, 'square', 0.05, -40); p.safe = [p.x, p.y]; }
    }
    else if (p.dash) { updateDash(p, dt); p.walk += dt * 14; } // 風火輪：往前猛衝
    else if (p.kt > 0) { p.kt -= dt; p.glide = null; move(p, p.kvx * dt, p.kvy * dt); }
    else if (p.glide) updateGlide(p, dt); // 在鏡冰上滑：不能轉向
    else if (p.leap) { // 飛雲履：沿著拋物線跳過去（這段時間不會被熔岩燙到）
      const L = p.leap; L.t += dt; const k = Math.min(1, L.t / L.dur);
      p.x = L.x0 + (L.x1 - L.x0) * k; p.y = L.y0 + (L.y1 - L.y0) * k; p.air = Math.sin(k * Math.PI) * 14;
      if (k >= 1) { p.leap = null; p.air = 0; fx_(p.x, p.y - 2, 'puff'); sfx(260, 0.06, 'square', 0.03, -100); }
    }
    else if (p.atk > 0) { p.atk -= dt; }
    else if (p.whirl > 0) { /* 旋轉斬時站定 */ }
    else if (p.pole) { updatePole(p, dt); } // 伸縮棍伸出去的時候站定
    else {
      // 8 方向移動：斜走時速度乘 0.707；面向只有上下左右，斜走時保持原本的面向（例如先按左再加按上，仍然面向左）
      let dx = (down.right ? 1 : 0) - (down.left ? 1 : 0), dy = (down.down ? 1 : 0) - (down.up ? 1 : 0);
      steered = true;
      if (dx || dy) {
        const want = []; if (dy > 0) want.push(0); if (dy < 0) want.push(1); if (dx < 0) want.push(2); if (dx > 0) want.push(3);
        if (!want.includes(p.dir)) p.dir = dx ? (dx < 0 ? 2 : 3) : (dy > 0 ? 0 : 1);
        const sp = (dx && dy ? 0.7071 : 1) * hs.speed * (p.chg ? 0.85 : 1) * (inQuick ? 0.55 : 1) * (inPoison ? 0.45 : 1) * (st.t - (st.leechT || -9) < 0.15 ? 0.6 : 1), k = sp * dt; // 水蛭精黏在身上：走得慢
        if (tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T)) === '7') { const D = DIRS[p.dir]; if (!glideStart(p, D[0], D[1]) && !tryDoor(true)) pushBlock(p, D[0], D[1], dt); } // 站在鏡冰上：往哪邊按就往哪邊一路滑；前面擋著石墩就推
        else if (onIce) slide(p, dx * sp, dy * sp, dt, true);
        else { if (!move(p, dx * k, dy * k)) { if (!(dx && dy) && !tryDoor(true) && !tryGate(p, dx, dy) && !pushBlock(p, dx, dy, dt)) nudge(p, dx * k, dy * k); } else p.pushT = 0; p.ivx = dx * sp; p.ivy = dy * sp; } // 撞到上鎖的門：有鑰匙就打開；記住速度，走上冰面時會帶著滑過去
        if (!p.walk) p.walk = 1; p.walk += dt * hs.speed / 6; // 步頻跟著速度（悟空每秒 12 格、小龍女 14 格）；一起步就直接跨出第一步
      } else { p.walk = 0; if (onIce) slide(p, 0, 0, dt, false); else { p.ivx = 0; p.ivy = 0; } }
      if (pressed.act) { if (!tryInteract()) attack(); }
      else if (pressed.magic) useItem();
      else if (pressed.dash) dashGo(p);
      else if (pressed.fish) startFishing();
      else if (pressed.red) drinkGourd(p, 'r');
      else if (pressed.green) drinkGourd(p, 'g');
    }
    if (onIce && !steered && p.kt <= 0 && !p.leap) slide(p, 0, 0, dt, false); // 在冰面上攻擊、用道具時，身體照樣往前滑
    { const sl = tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T)) === '7', was = p.onSlick; p.onSlick = sl; // 從別的地面走上鏡冰：順著走的方向滑出去
      if (sl && !was && !p.glide && !p.leap && !p.dash && p.kt <= 0) { const D = DIRS[p.dir]; glideStart(p, D[0], D[1]); } }
    // 淺灘急流：站在上面會被水流往下游推
    { const fx = Math.floor(p.x / T), fy = Math.floor((p.y - 3) / T); if (tileAt(fx, fy) === 'r' && !p.leap && !(p.dropY > 0)) { const fl = flowAt(fx, fy); move(p, fl[0] * fl[2] * dt, fl[1] * fl[2] * dt); } }
    // 輸送帶：站在上面會被往箭頭的方向送（比走路還快；跳起來、衝刺的時候不會）；帶著避毒珠走在毒水溝裡會冒泡泡
    { const c = tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T)), bl = c && tiles[c].belt; if (bl && !p.leap && !p.dash) move(p, bl[0] * 80 * dt, bl[1] * 80 * dt); if (c === '&' && Math.random() < dt * 6) fx_(p.x + (Math.random() - 0.5) * 12, p.y - 1, 'bubble'); }
    // 熔岩：腳踩進去就燙傷、送回剛才站穩的地方（跳在空中時不算）
    // 流沙：被往中間拉、慢慢陷下去（見 pullQuick）；站穩的地方才記成「安全的位置」
    if (!p.leap && !p.dash) {
      const qd = quickAt(p.x, p.y - 3);
      if (hotAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T))) burn(p);
      else if (qd && !(p.blow > 0)) { pullQuick(p, dt, qd); if (st.fade) return; }
      else if (!st.flags.poisonpearl && tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T)) === 'p') soakPoison(p, dt); // 移動後再看一次腳下（不然踏進毒沼那一格會被記成安全位置）
      else if (G.tiles[tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T))]?.fall || (tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T)) === ':' && !phaseOn(Math.floor(p.x / T), Math.floor((p.y - 3) / T)))) { const hx = Math.floor(p.x / T), hy = Math.floor((p.y - 3) / T); if (tileAt(hx, hy) === '0') fallHole(p, hx, hy); else fallSky(p); } // 雲海的缺口、散開的浮雲：掉下去；迷宮地上的洞：掉到下一層
      else { if (!':56'.includes(tileAt(Math.floor(p.x / T), Math.floor((p.y - 3) / T)))) p.safe = [p.x, p.y]; p.sinkT = Math.max(0, (p.sinkT || 0) - dt); p.psnT = 0; p.psnTick = 0; } // 浮雲上不算安全的位置（隨時會散）
    }
    // 守門石獸：沒披隱身衣（也沒有定風珠）就走進峽谷，石獸盯一下就噴沙
    { const sg = G.maps[st.map].sentry, tx = Math.floor(p.x / T), ty = Math.floor((p.y - 3) / T);
      if (sg && !(p.blow > 0)) {
        if (!st.flags.windpearl && !(p.cloak > 0) && tx >= sg.x0 && tx <= sg.x1 && ty >= sg.y0 && ty <= sg.y1) { if (!st.sentryT) sfx(90, 0.3, 'sawtooth', 0.03, 60); st.sentryT += dt; if (st.sentryT > 0.5) sentryBlow(p, sg); }
        else st.sentryT = 0;
      } }
    // 山口的狂風：沒有定風珠就被一直往南吹，走不上去
    { const gl = G.maps[st.map].gale, tx = Math.floor(p.x / T), ty = Math.floor((p.y - 3) / T);
      if (gl && !st.flags.windpearl && !p.dash && tx >= gl.x0 && tx <= gl.x1 && ty >= gl.y0 && ty <= gl.y1) {
        move(p, 0, 110 * dt); st.galeT = (st.galeT || 0) + dt;
        if (Math.random() < dt * 8) fx_(p.x - 8 + Math.random() * 16, p.y - 4 - Math.random() * 12, 'puff');
        if (!st.flags.galehint) { st.flags.galehint = true; toast('山口颳著狂風，根本走不上去！', 2.4); }
        else if (st.galeT > 3 && !st.galeHint2) { st.galeHint2 = true; toast('要是有什麼能定住風就好了……（沙漠的魔王好像有一顆寶珠）', 3.2); }
      } }
    // 雷雨：鳴雷山的北半邊、雷音塔屋頂破洞的房間，每隔一陣子就有一道雷往主角腳下打
    { const d = G.maps[st.map]; let storm = false;
      if (d.storm && Math.floor((p.y - 3) / T) <= d.storm.y1) storm = true;
      if (d.storms && st.room && d.storms.includes(rkey(st.room))) storm = true;
      if (storm) { st.stormT = (st.stormT == null ? 1.5 : st.stormT) - dt; if (st.stormT <= 0) { st.stormT = 2.4 + Math.random() * 0.8; addThunder(p.x + (Math.random() - 0.5) * 16, p.y + (Math.random() - 0.5) * 10, 0, 0.9); } }
      else st.stormT = 1.5; }
    // 風（地圖的 wind：一道或一串 { v: [-1, 0], rooms: ['1,1'], rect, str: 70, beat, revOff }）：在這幾間房間（rect 只吹房間裡的一塊）一直被往下風處推（方向切換時反過來）；
    // 往上風處看 2 格內有擋路的東西（石柱、牆）就是背風處，不會被吹；有定風珠就不怕。beat：[一輪幾秒, 吹幾秒, 起始偏移] 一陣一陣吹；revOff：方向切換後這道風就停了
    if (st.room && !st.flags.windpearl && !p.dash && !p.leap && !(p.dropY > 0)) for (const wd of windList(G.maps[st.map])) {
      const tx = Math.floor(p.x / T), ty = Math.floor((p.y - 3) / T); if (!inWind(wd, st.room, tx, ty)) continue;
      const w = windLive(wd, st.t); if (!w.on) continue; const v = w.v;
      const lee = [1, 2].some(k => { const c = tileAt(tx - v[0] * k, ty - v[1] * k); return c && tiles[c].solid && !tiles[c].door; });
      if (!lee) { move(p, v[0] * (wd.str || 70) * dt, v[1] * (wd.str || 70) * dt); if (Math.random() < dt * 10) fx_(p.x - v[0] * 10 + (Math.random() - 0.5) * 8, p.y - 4 - Math.random() * 12, 'sand'); }
    }
    // 迷宮：走出房門就換房間
    if (dun() && st.room) { const r = roomAt(p.x, p.y); if (r.rx !== st.room.rx || r.ry !== st.room.ry) { startSlide(r); return; } }
    // 出口
    const tx = Math.floor(p.x / T), ty = Math.floor((p.y - 3) / T);
    // 迷宮裡的樓梯（地圖的 stairs：[[x1, y1, x2, y2]]，兩頭都是樓梯格，互通）：走上去就到另一頭；剛到的那頭要先走開才會再觸發
    if (st.stairLock && (tx !== st.stairLock[0] || ty !== st.stairLock[1])) st.stairLock = null;
    if (!st.stairLock && !(p.dropY > 0) && !st.ents.some(e => e.boss && !e.dead && st.room && rkey(roomAt(e.x, e.y)) === rkey(st.room))) for (const s of (G.maps[st.map].stairs || []).concat((G.maps[st.map].lifts || []).filter((l, i) => st.flags['lf_' + st.map + i]))) { // 魔王還在的房間：樓梯走不了；充過電的升降台跟樓梯一樣
      const a = s[0] === tx && s[1] === ty, b = s[2] === tx && s[3] === ty; if (!a && !b) continue;
      const to = a ? [s[2], s[3]] : [s[0], s[1]]; st.stairLock = to; sfx(330, 0.12, 'triangle', 0.04, -120); sfx(440, 0.1, 'triangle', 0.03, a ? 200 : -200);
      startFade(() => warpTo(to[0], to[1], null)); return;
    }
    for (const ex of G.maps[st.map].exits) {
      if (tx < ex.x || ty < ex.y || tx >= ex.x + ex.w || ty >= ex.y + ex.h) continue;
      if (ex.tile && tileAt(ex.x, ex.y) !== ex.tile) continue;
      sfx(330, 0.12, 'triangle', 0.04, -120); startFade(() => { loadMap(ex.to, ex.tx, ex.ty, ex.dir); autoSave(); }); return;
    }
    updateEnts(dt); if (G.ult.step(st, dt)) { sfx(62, 0.9, 'sine', 0.06, 70); sfx(900, 0.5, 'sine', 0.02, -600); st.quake = Math.max(st.quake || 0, 0.12); } if (dun()) checkClear(); if (G.maps[st.map].plates) updatePlates(); if (G.maps[st.map].mechs) updateMechs(false); regrowShoots(dt); updateCool(dt); camTarget(false);
  }

  // ───────────── 釣魚 ─────────────
  // 流程：cast（拋竿）→ wait（等浮標下沉，偶爾輕抖是假動作）→ bite（上鉤，限時按 {act}）→ reel（按住 {act} 收線、看張力）→ caught（展示漁獲）
  // f.vx / f.vy：浮標所在的地面位置（像素）；f.vh：浮標離水面的高度（像素，負的代表沉下去）。2D、3D 畫面都讀這三個值。
  function toast(s, t) { st.toast = { s: keyfy(s), t: t || 1.8 }; }
  function startFishing() {
    const p = st.p, spot = G.maps[st.map].fishSpot, D = DIRS[p.dir];
    if (!st.flags.rod) { toast('還沒有釣竿。雲來鎮池塘邊的老漁翁好像有多的。', 2.4); sfx(120, 0.08); return; }
    if (!spot) { toast('這裡沒有能釣魚的地方。'); sfx(120, 0.08); return; }
    for (const d of [36, 28, 44, 20, 52]) {
      const x = p.x + D[0] * d, y = p.y - 6 + D[1] * d;
      if (tileAt(Math.floor(x / T), Math.floor(y / T)) !== '~') continue;
      st.fishing = { phase: 'cast', t: 0, bx: x, by: y, nib: 0, vx: p.x, vy: p.y, vh: 12 };
      sfx(600, 0.18, 'triangle', 0.04, -420); return;
    }
    toast('要面向水邊才能拋竿。'); sfx(120, 0.08);
  }
  function endFishing(msg) { st.fishing = null; toast(msg, 2.2); sfx(260, 0.12, 'triangle', 0.03, -120); }
  // 有出現條件的魚：rain＝下雨的時候才有；boss_palace＝打倒鯰魚大王之後赤沙河才有
  const fishOk = F => !F.cond || (F.cond === 'rain' ? raining() : !!st.flags[F.cond]);
  // 金魚鉤：雲來鎮池塘和赤沙河「平常就有」的魚（前 8 種）全部釣過；釣魚大師：16 種全部釣過
  const baseFish = () => Object.keys(G.fish).filter(k => (G.fish[k].spot === 'pond' || G.fish[k].spot === 'river') && !G.fish[k].cond);
  function pickFish() {
    const spot = G.maps[st.map].fishSpot, gold = st.flags.goldHook, list = Object.keys(G.fish).filter(k => G.fish[k].spot === spot && fishOk(G.fish[k]));
    const w = list.map(k => G.fish[k].w * (gold && G.fish[k].rare ? 1.8 : 1) * (raining() && G.fish[k].rare ? 1.6 : 1)), tot = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot; for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[0];
  }
  function catchFish() {
    const f = st.fishing, F = G.fish[f.fish], p = st.p, book = st.flags.book || (st.flags.book = {});
    const size = Math.round(F.size[0] + Math.pow(Math.random(), 1.6) * (F.size[1] - F.size[0]));
    f.first = !book[f.fish]; f.newRec = !f.first && size > book[f.fish];
    book[f.fish] = Math.max(book[f.fish] || 0, size);
    if (F.val > 0) p.basket[f.fish] = (p.basket[f.fish] || 0) + 1;
    f.phase = 'caught'; f.t = 0; f.size = size;
    [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => sfx(n, i === 3 ? 0.3 : 0.1, 'square', 0.04), i * 90));
  }
  function updateFishing(dt) {
    const f = st.fishing, p = st.p, gold = st.flags.goldHook, D = DIRS[p.dir];
    const hit = pressed.act || pressed.fish, hold = down.act || down.fish, moved = down.up || down.down || down.left || down.right;
    f.t += dt;
    switch (f.phase) {
      case 'cast':
        if (f.t >= 0.45) { f.phase = 'wait'; f.t = 0; f.wait = ((gold ? 1.2 : 1.6) + Math.random() * 3.4) * (raining() ? 0.65 : 1); sfx(300, 0.08, 'sine', 0.05, -150); }
        break;
      case 'wait':
        if (f.nib > 0) f.nib -= dt;
        else if (Math.random() < dt * 0.55 && f.t < f.wait - 0.5) { f.nib = 0.3; sfx(500, 0.04, 'sine', 0.025); }
        if (hit || moved) return endFishing(f.nib > 0 ? '太早拉竿，魚被嚇跑了。' : '收起了釣竿。');
        if (f.t >= f.wait && st.map === 'river' && !st.flags.boss_palace && Math.random() < 0.1) { // 鯰魚大王還在的時候：水底的大黑影偶爾把魚搶走
          st.quake = 0.35; sfx(90, 0.35, 'sawtooth', 0.05, -40); return endFishing('水底一個巨大的黑影竄過來，把魚連同魚餌一口吞掉了……');
        }
        if (f.t >= f.wait) {
          f.phase = 'bite'; f.t = 0; f.fish = pickFish(); f.win = G.fish[f.fish].win * (gold ? 1.5 : 1);
          sfx(880, 0.06, 'square', 0.05); setTimeout(() => sfx(1175, 0.1, 'square', 0.05), 70);
        }
        break;
      case 'bite':
        if (hit) { f.phase = 'reel'; f.t = 0; f.prog = 0.3; f.ten = 0.15; f.strug = false; f.sT = 0.8 + Math.random(); sfx(700, 0.1, 'triangle', 0.05, 300); }
        else if (f.t > f.win) return endFishing('魚跑掉了……浮標一沉就要馬上拉竿！');
        break;
      case 'reel': {
        const P = G.fish[f.fish].pow, name = G.fish[f.fish].name;
        f.sAge = (f.sAge || 0) + dt;
        f.sT -= dt;
        if (f.sT <= 0) {
          f.strug = !f.strug; f.sAge = 0;
          f.sT = f.strug ? (0.4 + Math.random() * 0.5) * Math.min(1.4, P) : 1.2 + Math.random() * 1.5;
          if (f.strug) sfx(200, 0.15, 'sawtooth', 0.035, 80);
        }
        if (hold) {
          f.prog += (f.strug ? 0 : 0.3 / Math.sqrt(P)) * dt;
          f.ten += (f.strug && f.sAge > 0.2 ? 0.9 : 0.25) * P * (gold ? 0.75 : 1) * dt; // 掙扎剛開始的 0.2 秒是反應時間，張力還不會暴衝
          f.click = (f.click || 0) + dt; if (f.click > 0.12) { f.click = 0; sfx(1400, 0.015, 'square', 0.015); }
        } else {
          f.ten = Math.max(0, f.ten - 0.85 * dt);
          f.prog -= (f.strug ? 0.07 : 0.04) * P * dt;
        }
        if (f.ten >= 1) { sfx(1800, 0.05, 'square', 0.05, -1500); return endFishing(`啪！釣線斷了，${name}逃走了。`); }
        if (f.prog <= 0) return endFishing(`${name}掙脫了魚鉤……`);
        if (f.prog >= 1) catchFish();
        break;
      }
      case 'caught':
        if (f.t > 0.4 && hit) { st.fishing = null; return; }
        break;
    }
    // 浮標的位置與高度（給畫面用）
    if (f.phase === 'cast') {
      const k = Math.min(1, f.t / 0.45), ox = p.x + D[0] * 8, oy = p.y - 4 + D[1] * 8;
      f.vx = ox + (f.bx - ox) * k; f.vy = oy + (f.by - oy) * k; f.vh = Math.sin(k * Math.PI) * 20 + (1 - k) * 14;
    } else if (f.phase !== 'caught') {
      const pull = f.phase === 'reel' ? f.prog * 0.35 : 0;
      f.vx = f.bx + (p.x - f.bx) * pull; f.vy = f.by + (p.y - 6 - f.by) * pull;
      if (f.phase === 'wait') f.vh = f.nib > 0 ? -2.5 : Math.sin(f.t * 3) * 0.6;
      else if (f.phase === 'bite') f.vh = -4.5 + Math.sin(f.t * 40) * 0.8;
      else f.vh = -1 + (Math.random() - 0.5) * (f.strug ? 3 : 1.2);
      // 收線時浮標不能被拉上岸：停在最後一格水面上
      if (tileAt(Math.floor(f.vx / T), Math.floor(f.vy / T)) !== '~') { f.vx = f.lx == null ? f.bx : f.lx; f.vy = f.ly == null ? f.by : f.ly; } else { f.lx = f.vx; f.ly = f.vy; }
    }
  }

  function updateEnts(dt) {
    const p = st.p, add = [];
    const cdK = MOB_CD[tier()];
    for (const e of st.ents) {
      e.t += dt; if (e.flash > 0) e.flash -= dt;
      if (e.type === 'fx') { if (e.t > (e.life || 0.45)) e.dead = true; continue; }
      if (e.type === 'block') { const m = e.mv; if (m) { m.t = Math.min(1, m.t + dt / (m.fast ? 0.1 : 0.28)); e.x = m.x0 + (m.x1 - m.x0) * m.t; e.y = m.y0 + (m.y1 - m.y0) * m.t; if (m.t >= 1) { const bx = Math.floor(e.x / T), by = Math.floor(e.y / T); if (m.dx != null && tileAt(bx, by) === '7' && blockFree(e, bx + m.dx, by + m.dy)) e.mv = { x0: e.x, y0: e.y, x1: (bx + m.dx) * T + 8, y1: (by + m.dy) * T + 14, t: 0, dx: m.dx, dy: m.dy, fast: true }; else { e.mv = null; sfx(80, 0.1, 'square', 0.04, -20); } } } continue; } // 石墩：滑一格（在鏡冰上會一路滑到撞到東西）
      if (e.type === 'plate') continue;
      if (e.type === 'pick') {
        e.life -= dt; if (e.life <= 0) e.dead = true;
        if (Math.abs(e.x - p.x) < 10 && Math.abs(e.y - (p.y - 4)) < 12) {
          e.dead = true; if (e.pid) st.flags[e.pid] = true;
          if (e.kind === 'coin') { p.money += 5; fx_(e.x, e.y - 6, 'coinfly', 0.5); sfx(988, 0.06); setTimeout(() => sfx(1319, 0.1), 60); } // 打怪、打罐子掉的錢：每次 5 兩
          if (e.kind === 'hpick') { p.hp = Math.min(p.maxHp, p.hp + 2); sfx(660, 0.12, 'triangle', 0.05, 200); }
          if (e.kind === 'hsmall') { p.hp = Math.min(p.maxHp, p.hp + 1); sfx(740, 0.08, 'triangle', 0.045, 160); } // 小紅水：回半顆心
          if (e.kind === 'orb') { p.mp = Math.min(100, p.mp + 20); sfx(880, 0.12, 'sine', 0.05, 300); }
          if (e.kind === 'peach') eatPeach();
          if (e.kind === 'key') { const kk = 'keys_' + st.map; st.flags[kk] = (st.flags[kk] || 0) + 1; toast('得到了一把小鑰匙！'); [784, 988, 1319].forEach((n, i) => setTimeout(() => sfx(n, 0.1, 'triangle', 0.045), i * 80)); }
        }
        continue;
      }
      if (e.type === 'shot') {
        e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt;
        if (e.gust) { updateGust(e); continue; } // 芭蕉扇的風
        if (e.freeze) { // 寒冰珠的寒氣：飛過的水面凍成冰（離開這張地圖再回來就融化了）
          const tx = Math.floor(e.x / T), ty = Math.floor(e.y / T);
          // freezeDeep：毒水溝（&）也凍得住（毒瘴洞；寫成房間清單就只有那幾間凍得住）
          const fd = G.maps[st.map].freezeDeep, fdOk = fd === true || (Array.isArray(fd) && fd.includes(Math.floor(tx / RW) + ',' + Math.floor(ty / RH)));
          if (tileAt(tx, ty) === '~' || (tileAt(tx, ty) === 'r' && G.maps[st.map].freezeFlow) || (tileAt(tx, ty) === '&' && fdOk)) { st.grid[ty][tx] = 'i'; fx_(tx * T + 8, ty * T + 8, 'frost'); sfx(1500 + Math.random() * 300, 0.05, 'triangle', 0.02); }
        }
        if (e.burn) { // 火葫蘆的火球：燒掉木柵、草叢
          const tx = Math.floor(e.x / T), ty = Math.floor(e.y / T), c = tileAt(tx, ty);
          if (c === 'z' || c === 'I' || c === '(') { e.dead = true; burnWood(tx, ty); continue; } // 木柵、冰塊、巨大毒菇
          if (c === 'U') { e.dead = true; lightBrazier(tx, ty); continue; } // 點亮燭台
          if (c && tiles[c].cut) { cutAt(e.x, e.y); fx_(e.x, e.y, 'boom'); e.dead = true; continue; }
        }
        if (e.pure) { // 淨瓶的淨水：碰到毒瘴就把它化掉；飛過的毒沼淨化成清水，地上的毒水窪也一起沖掉
          const tx = Math.floor(e.x / T), ty = Math.floor(e.y / T);
          if (tileAt(tx, ty) === 'a') { e.dead = true; dissolveToxic(tx, ty); continue; }
          if (tileAt(tx, ty) === '*') { e.dead = true; purifySource(tx, ty); continue; } // 毒泉源頭
          purifyAround(tx, Math.floor((e.y + 7) / T));
          for (const o of st.ents) if (o.type === 'puddle' && !o.dead && Math.abs(o.x - e.x) < 16 && Math.abs(o.y - (e.y + 7)) < 10) { o.dead = true; fx_(o.x, o.y - 2, 'purify'); }
        }
        if (e.kind === 'bolt' && e.friendly && G.maps[st.map].cool && tileAt(Math.floor(e.x / T), Math.floor(e.y / T)) === 'l') { e.dead = true; coolLava(Math.floor(e.x / T), Math.floor(e.y / T), e.vx, e.vy); continue; } // 水龍珠澆熄熔岩（只有熔岩窟）
        if (e.kind === 'bolt' && e.friendly && tileAt(Math.floor(e.x / T), Math.floor(e.y / T)) === '4') { e.dead = true; hitWheel(Math.floor(e.x / T), Math.floor(e.y / T)); continue; } // 水龍珠打中水車
        if (e.life <= 0 || shotBlocked(e.x, e.y)) { e.dead = true; if ((e.kind === 'crescent' && e.life > 0) || e.burn) fx_(e.x, e.y, 'spark'); if (e.bub) toadPuddle(e.x - e.vx * 0.05, e.y - e.vy * 0.05 + 7); if (e.pure) fx_(e.x, e.y, 'splash'); continue; } // 蟾蜍王的毒泡泡破掉：留下一灘毒水
        if (e.kind === 'crescent') { const c = tileAt(Math.floor(e.x / T), Math.floor((e.y + 4) / T)); if (c && tiles[c].cut) { cutAt(e.x, e.y + 4); e.dead = true; continue; } } // 飛行月牙／光點打到野草：割掉野草，月牙也跟著消失
        if (e.friendly) {
          for (const o of st.ents) if (o.pot && !o.dead && Math.abs(o.x - e.x) < 8 && Math.abs(o.y - 7 - e.y) < 9) { breakPot(o); e.dead = true; break; }
          if (e.dead) continue;
          for (const o of st.ents) if (o.enemy && !o.dead && !o.under && reach(o, e.x, e.y, 9) && !(o.type === 'turret' && !o.up) && !(o.corpse && !e.burn)) { // 倒地的殭屍只有火球打得到
            if (e.kind === 'crescent' && o.flash > 0) continue; // 剛被棍子打到的敵人，月牙直接穿過去，不會白白消失
            if (o.type === 'mirrorboy' && mbFront(o, e.x - e.vx * 0.1, e.y + 7 - e.vy * 0.1)) { mbReflect(o, e); break; } // 捧鏡仙童：打到鏡面就彈回去
            damage(o, e.dmg || 2, e.x - e.vx, e.y - e.vy, e.kind); e.dead = true; break;
          }
        }
        else if (guardShot(e)) continue;
        else if (Math.abs(e.x - p.x) < 6 && Math.abs(e.y - (p.y - 7)) < 8) { e.dead = true; if (e.fake) fx_(e.x, e.y, 'shimmer'); else hurt(mobHurt(1), e.x - e.vx, e.y - e.vy); } // 蜃影分身吐的沙彈是假的：碰到就散掉
        continue;
      }
      if (e.type === 'spike') { // 竹刺：t < 0 還在等；0～warn 地面裂痕（預兆）；之後冒出來 0.35 秒會刺傷人
        if (!e.up && e.t >= e.warn) { e.up = true; if (e.icy) sfx(1700, 0.18, 'square', 0.03, -1300); else if (e.water) sfx(420, 0.25, 'sine', 0.05, 300); else if (e.fire) sfx(300, 0.25, 'sawtooth', 0.04, 200); else sfx(240, 0.08, 'square', 0.04, -160); }
        if (e.up && e.t < e.warn + 0.35 && Math.abs(e.x - p.x) < 9 && p.y > e.y - 7 && p.y < e.y + 8) hurt(2, e.x, e.y + 8);
        if (e.t > e.warn + 0.6) e.dead = true;
        continue;
      }
      if (e.type === 'bomb') { if (e.t >= e.fuse) { e.dead = true; explode(e.x, e.y - 5); } continue; }
      if (e.type === 'thunder') { if (!e.hit && e.t >= e.warn) strike(e); if (e.t > e.warn + 1.2) e.dead = true; continue; } // 打雷：預兆光圈 → 劈下來 → 焦痕
      if (e.type === 'flag') { if (!e.called && e.t >= 0.7) { e.called = true; addThunder(e.x, e.y, 0, 0.45); } if (e.t > 3) e.dead = true; continue; } // 雷令旗：把雷叫下來
      if (e.type === 'puddle') { // 蟾蜍王的毒水窪：踩在上面會一直扣血（有避毒珠、正在跳或衝的時候不會），過一陣子就乾了
        if (e.t > e.life) e.dead = true;
        else if (e.t > 0.3 && !st.flags.poisonpearl && !p.leap && !p.dash && Math.abs(p.x - e.x) < 13 && Math.abs(p.y - e.y) < 7) { p.pudT = (p.pudT || 0) + dt; if (p.pudT >= 0.5) { p.pudT = 0; poisonHit(p); } }
        continue;
      }
      if (e.type === 'ring') { // 乾坤圈：往前飛 out 秒（碰到牆、打到東西就提早回頭），再自己飛回主角手上；一路上打到的妖怪各算一次
        e.t += dt; const back = e.out <= 0;
        if (!back) { e.out -= dt; e.x += e.vx * dt; e.y += e.vy * dt; }
        else { const hx = p.x - e.x, hy = p.y - 9 - e.y, d = Math.hypot(hx, hy) || 1; if (d < 10) { e.dead = true; if (e.grab) { e.grab.x = p.x; e.grab.y = p.y - 2; } sfx(900, 0.06, 'triangle', 0.03); continue; } const sp = Math.min(d / dt, 260); e.x += hx / d * sp * dt; e.y += hy / d * sp * dt; }
        if (e.t > 4) { e.dead = true; continue; }
        if (e.grab) { e.grab.x = e.x; e.grab.y = e.y + 6; }
        if (Math.floor(e.t * 12) !== Math.floor((e.t - dt) * 12)) sfx(1600, 0.02, 'triangle', 0.012);
        if (!back) {
          const tx = Math.floor(e.x / T), ty = Math.floor(e.y / T), c = tileAt(tx, ty);
          if (isSw(tx, ty)) { hitSwitch(tx, ty); e.out = 0; }
          else if (c === '%') { jamBlades(tx, ty); e.out = 0; }
          else if (shotBlocked(e.x, e.y)) { e.out = 0; fx_(e.x, e.y, 'spark'); sfx(1300, 0.04, 'square', 0.03, -400); }
        }
        for (const o of st.ents) if (o.boss && o.kind === 'demon' && o.orb && !o.dead && !o.dying && Math.hypot(e.x - o.orb.x, e.y - o.orb.y) < o.orb.r + 7) { demonBurst(o); e.out = 0; e.hits.push(o); break; } // 打中幻天魔君的黑氣：炸回牠身上
        for (const o of st.ents) if (o.enemy && !o.dead && !o.under && !e.hits.includes(o) && !(o.boss && o.orb) && reach(o, e.x, e.y, 7) && !(o.type === 'turret' && !o.up)) { e.hits.push(o); if (o.type === 'mirrorboy' && mbFront(o, e.x - e.vx * 0.1, e.y + 7 - e.vy * 0.1)) mbTink(o); else damage(o, o.boss ? 0 : 1, p.x, p.y, 'ring'); if (!back) e.out = 0; break; } // 聚黑氣的時候，乾坤圈會穿過魔君的身體
        for (const o of st.ents) if (o.pot && !o.dead && Math.abs(o.x - e.x) < 8 && Math.abs(o.y - 7 - e.y) < 9) { breakPot(o); if (!back) e.out = 0; }
        if (!e.grab) for (const o of st.ents) if (o.type === 'pick' && !o.dead && Math.abs(o.x - e.x) < 9 && Math.abs(o.y - 4 - e.y) < 10) { e.grab = o; e.out = 0; break; }
        continue;
      }
      if (e.type === 'trap') { // 地刺機關：鐵板上的小洞先發紅光（預兆），再冒出尖刺 0.8 秒；站在上面會被刺傷（飛雲履跳起來時不會）
        let up = false, warn = false;
        if (e.man) { if (e.fire > 0) { e.fire -= dt; up = e.fire < 0.8; warn = !up && e.fire < 1.3; } }
        else { const c = (st.t + e.off) % e.per; up = c > e.per - 0.8; warn = !up && c > e.per - 1.3; }
        if (up && !e.up && Math.abs(p.x - e.x) < 170 && Math.abs(p.y - e.y) < 110) sfx(700, 0.05, 'square', 0.015, -300); // 只有畫面裡的地刺才出聲
        e.up = up; e.warn = warn;
        if (up && !p.leap && Math.abs(p.x - e.x) < 9 && Math.abs(p.y - e.y + 2) < 8) hurt(2, e.x, e.y + 6);
        continue;
      }
      if (e.type === 'wave') { // 蟾蜍王落地的震波：一圈往外擴散，碰到站在地上的人就受傷（飛雲履跳起來、風火輪衝過去都躲得過）
        const r = e.r0 + e.t * e.v; if (r > e.max) { e.dead = true; continue; }
        if (!e.hit && !p.leap && !p.dash && Math.abs(Math.hypot(p.x - e.x, (p.y - e.y) * 1.6) - r) < 7) { e.hit = true; hurt(2, e.x, e.y); }
        continue;
      }
      if (!e.enemy) continue;
      if (cdK > 1 && !e.boss && e.cd > 0) e.cd -= dt * (cdK - 1); // 中後段迷宮：妖怪出招的間隔縮短
      if (e.boss) { updateBoss(e, dt); continue; }
      if (e.ice > 0) { e.ice -= dt; continue; } // 被寒冰珠凍住：不能動，碰到也不會受傷
      if (e.jam > 0) { e.jam -= dt; if (Math.random() < dt * 4) fx_(e.x + (Math.random() - 0.5) * 10, e.y - 10, 'spark'); continue; } // 被乾坤圈卡住：不能動，碰到也不會受傷
      if (e.kt > 0) { e.kt -= dt; move(e, e.kvx * dt, e.kvy * dt); }
      else {
        const dx = p.x - e.x, dy = p.y - e.y, dist = p.cloak > 0 ? 9999 : Math.hypot(dx, dy), ai = e.ai || e.type; // ai：用哪一套行為（後面的區域沿用前面的）；主角穿著隱身衣時妖怪看不見（當作離很遠）
        if (ai === 'ghost') {
          if (dist < 130 && dist > 1) move(e, dx / dist * 24 * dt, dy / dist * 24 * dt);
          else { e.wt -= dt; if (e.wt <= 0) { const a = Math.random() * 6.283; e.wx = Math.cos(a) * 12; e.wy = Math.sin(a) * 12; e.wt = 1.5 + Math.random() * 2; } move(e, e.wx * dt, e.wy * dt); }
          if (e.type === 'lanternghost') { e.cd -= dt; if (e.cd <= 0 && dist < 120) { e.cd = 2.6; const s = 62 / (dist || 1); add.push({ type: 'shot', kind: 'ghostfire', x: e.x, y: e.y - 14, vx: dx * s, vy: (dy + 7) * s, life: 3, t: 0 }); sfx(400, 0.25, 'sine', 0.03, -250); } } // 燈籠鬼：吐出慢慢飄的鬼火
        } else if (ai === 'archer') {
          e.cd -= dt;
          if (dist < 170) {
            e.face = dx < 0 ? -1 : 1;
            if (Math.abs(dy) > 4) move(e, 0, Math.sign(dy) * 38 * dt);
            else if (e.cd <= 0) { e.cd = 1.9; add.push({ type: 'shot', kind: e.shotKind || 'arrow', x: e.x + e.face * 8, y: e.y - 7, vx: e.face * 130, vy: 0, life: 2.2, t: 0 }); sfx(1200, 0.05, 'triangle', 0.03, -700); }
          }
        } else if (ai === 'kappa') { // 河童：慢慢晃；跟主角對齊（同一行或同一列）時先蹲一下（預兆），再直直衝過去
          e.cd -= dt;
          if (e.dash > 0) { e.dash -= dt; if (!move(e, e.dvx * dt, e.dvy * dt)) e.dash = 0; }
          else if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) { e.dash = 0.45; sfx(300, 0.08, 'square', 0.03, 300); } }
          else if (e.cd <= 0 && dist < 120 && (Math.abs(dx) < 8 || Math.abs(dy) < 8)) { e.wind = 0.35; e.cd = 1.6; const ax = Math.abs(dx) >= Math.abs(dy); e.dvx = ax ? Math.sign(dx) * 150 : 0; e.dvy = ax ? 0 : Math.sign(dy) * 150; }
          else { e.wt -= dt; if (e.wt <= 0) { const a = dist < 110 ? Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.6 : Math.random() * 6.283; e.wx = Math.cos(a) * 22; e.wy = Math.sin(a) * 22; e.wt = 0.8 + Math.random() * 1.2; } if (!move(e, e.wx * dt, e.wy * dt)) e.wt = 0; }
        } else if (e.type === 'crab') { // 螃蟹：只會橫著走，追著主角的左右位置跑，偶爾停一下
          if (e.pause > 0) e.pause -= dt;
          else if (Math.abs(dx) > 4) { e.face = Math.sign(dx); if (!move(e, e.face * 58 * dt, 0)) e.pause = 0.6; if (Math.random() < dt * 0.6) e.pause = 0.5; }
        } else if (e.type === 'mirrorboy') { // 捧鏡仙童：慢慢走，跟主角保持一段距離；每 0.6 秒轉 90 度面向主角（背對時要轉兩次）；主角在鏡子正前方時鏡面一閃（預兆），射出一道光
          e.st += dt; e.cd -= dt; e.tc -= dt; e.rf = Math.max(0, e.rf - dt);
          const want = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0);
          if (dist < 170 && e.tc <= 0 && e.dir !== want && e.state !== 'glint') { e.dir = (e.dir ^ 1) === want ? (want < 2 ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0)) : want; e.tc = 0.6; sfx(700, 0.04, 'triangle', 0.015, 200); }
          if (e.state === 'walk') {
            e.wt -= dt;
            if (e.wt <= 0) { e.wt = 0.8 + Math.random(); const d = dist || 1; if (dist < 48) { e.wx = -dx / d * 26; e.wy = -dy / d * 26; } else if (dist < 150) { const s = Math.random() < 0.5 ? -1 : 1; e.wx = -dy / d * 20 * s; e.wy = dx / d * 20 * s; } else { e.wx = (Math.random() - 0.5) * 30; e.wy = (Math.random() - 0.5) * 30; } }
            moveB(e, e.wx * dt, e.wy * dt);
            if (e.cd <= 0 && dist < 150 && e.dir === want && mbFront(e, p.x, p.y)) { e.state = 'glint'; e.st = 0; sfx(1600, 0.5, 'sine', 0.02, 900); }
          } else if (e.state === 'glint' && e.st >= 0.6) {
            const D = DIRS[e.dir]; add.push({ type: 'shot', kind: 'ray', x: e.x + D[0] * 10, y: e.y - 9 + D[1] * 6, vx: D[0] * 170, vy: D[1] * 170, life: 1.6, t: 0 });
            e.state = 'walk'; e.st = 0; e.cd = 2.6; sfx(1300, 0.25, 'square', 0.025, -700);
          }
        } else if (e.type === 'tiangou') { // 天狗：發現主角就仰頭長嚎把光吞掉（房間變暗，只剩主角身邊一小圈）；變成黑影在暗處繞圈，眼睛發紅、壓低身子（預兆）就撲過來咬一口再退回暗處
          e.st += dt; e.cd -= dt; if (e.orb) e.orb.t += dt;
          const sp = (s, tx, ty) => { const ex = tx - e.x, ey = ty - e.y, d = Math.hypot(ex, ey); if (d > 1) { const k = Math.min(d, s * dt) / d; moveB(e, ex * k, ey * k); if (Math.abs(ex) > 2) e.face = ex < 0 ? -1 : 1; } return d; };
          if (e.state === 'idle') { if (dist < 120) { e.state = 'howl'; e.st = 0; e.face = dx < 0 ? -1 : 1; sfx(300, 0.9, 'sine', 0.04, 420); } }
          else if (e.state === 'howl') { e.face = dx < 0 ? -1 : 1; if (e.st >= 0.9) { e.shade = true; e.orb = null; e.state = 'prowl'; e.st = 0; e.cd = 1.4 + Math.random(); e.a = Math.atan2(-dy, -dx); fx_(e.x, e.y - 14, 'smoke', 0.5); if (!st.flags.tghint) { st.flags.tghint = true; toast('天狗把光吞掉了！小心暗處！', 2.4); } } }
          else if (e.state === 'prowl') { // 在主角光圈外繞圈
            e.a += e.spin * 0.9 * dt; if (Math.random() < dt * 0.3) e.spin = -e.spin;
            sp(90, p.x + Math.cos(e.a) * 74, p.y + Math.sin(e.a) * 50);
            if (e.cd <= 0 && dist < 130) { e.state = 'crouch'; e.st = 0; sfx(110, 0.5, 'sawtooth', 0.03, -30); }
          } else if (e.state === 'crouch') { e.face = dx < 0 ? -1 : 1; if (e.st >= 0.55) { e.state = 'lunge'; e.st = 0; e.lx = dx / (dist || 1); e.ly = dy / (dist || 1); e.hit = false; sfx(600, 0.1, 'square', 0.03, -400); } }
          else if (e.state === 'lunge') {
            moveB(e, e.lx * 210 * dt, e.ly * 210 * dt);
            if (!e.hit && !p.dash && Math.hypot(p.x - e.x, p.y - e.y) < 12) { e.hit = true; hurt(mobHurt(1), e.x, e.y); }
            if (e.st >= 0.34) { e.state = 'retreat'; e.st = 0; }
          } else if (e.state === 'retreat') { if (dist > 1) moveB(e, -dx / dist * 120 * dt, -dy / dist * 120 * dt); if (dist > 72 || e.st > 0.8) { e.state = 'prowl'; e.st = 0; e.cd = 1.8 + Math.random() * 1.2; e.a = Math.atan2(-dy, -dx); } }
          else if (e.state === 'spit') { if (e.st >= 0.8) { e.state = 'flee'; e.st = 0; e.dazed = false; } }
          else if (e.state === 'flee') { if (dist > 1 && dist < 140) moveB(e, -dx / dist * 62 * dt, -dy / dist * 62 * dt); e.face = dx < 0 ? -1 : 1; if (e.st >= 5) { e.state = 'regulp'; e.st = 0; if (!st.flags.tghint4) { st.flags.tghint4 = true; toast('天狗要去把光吞回去了！', 2.2); } } }
          else if (e.state === 'regulp') { if (sp(100, e.orb.x, e.orb.y) < 6) { e.state = 'howl'; e.st = 0.3; fx_(e.orb.x, e.orb.y - 16, 'smoke', 0.5); } }
        } else if (e.type === 'marionette') { // 提線木偶：主角一動它就跟著反著走（往它那邊走它就退、往旁邊走它就往另一邊）；主角站著不動，它才自己一跳一跳走過來踢人
          e.st += dt; e.cd -= dt; e.mv = Math.max(0, e.mv - dt);
          let pdx = e.lpx == null ? 0 : p.x - e.lpx, pdy = e.lpy == null ? 0 : p.y - e.lpy; e.lpx = p.x; e.lpy = p.y;
          if (Math.hypot(pdx, pdy) > 20) pdx = pdy = 0; // 換房間、被傳送：不算
          if (Math.hypot(pdx, pdy) > 0.05) e.still = 0; else e.still += dt;
          if (e.state === 'slump') { if (e.st >= 4.5) { e.state = 'rise'; e.st = 0; sfx(700, 0.3, 'triangle', 0.025, 500); } }
          else if (e.state === 'rise') { if (e.st >= 0.7) { e.state = 'mirror'; e.st = 0; e.dazed = false; e.still = 0; } }
          else if (e.state === 'yank') { const k = Math.min(1, e.st / 0.2); e.x = e.x0 + (e.tx - e.x0) * k; e.y = e.y0 + (e.ty - e.y0) * k; if (k >= 1) { e.state = 'mirror'; e.st = 0; } }
          else if (e.state === 'idle') { if (dist < 100) { e.state = 'mirror'; e.st = 0; } }
          else if (e.state === 'mirror') {
            if (dist > 150) e.state = 'idle';
            else if (pdx || pdy) { // 以「主角→木偶」這條線當鏡子：沿著線的分量照抄（你靠近它就退），垂直的分量反過來（你往左它往右）
              const ux = -dx / (dist || 1), uy = -dy / (dist || 1), al = pdx * ux + pdy * uy, qx = pdx - al * ux, qy = pdy - al * uy;
              if (moveB(e, (al * ux - qx) * 0.8, (al * uy - qy) * 0.8)) e.mv = 0.15;
              if (!st.flags.mrhint0 && dist < 80) { st.flags.mrhint0 = true; toast('提線木偶像照鏡子一樣，跟著你反著走！', 2.4); }
            } else if (e.still > 0.9 && dist < 110 && e.cd <= 0) { e.state = 'stalk'; e.st = 0; }
          } else if (e.state === 'stalk') {
            if (e.still === 0) { e.state = 'mirror'; e.st = 0; }
            else { const sp = 40 * (0.3 + Math.abs(Math.sin(e.st * 7))); moveB(e, dx / (dist || 1) * sp * dt, dy / (dist || 1) * sp * dt); e.mv = 0.15; if (dist < 22) { e.state = 'wind'; e.st = 0; sfx(260, 0.3, 'square', 0.02, 300); } }
          } else if (e.state === 'wind') { if (e.st >= 0.35) { e.state = 'kick'; e.st = 0; e.kx = dx / (dist || 1); e.ky = dy / (dist || 1); e.hit = false; sfx(520, 0.08, 'square', 0.03, -300); } }
          else if (e.state === 'kick') {
            moveB(e, e.kx * 110 * dt, e.ky * 110 * dt);
            if (!e.hit && !p.dash && Math.hypot(p.x - e.x, p.y - e.y) < 13) { e.hit = true; hurt(mobHurt(1), e.x, e.y); }
            if (e.st >= 0.22) { e.state = 'mirror'; e.st = 0; e.cd = 1.2; }
          }
        } else if (e.type === 'leech') { // 水蛭精：躲在毒沼裡（打不到）；主角靠近時探出頭扭一扭（預兆），彈出來黏到主角身上吸法力、讓他走得慢；沒黏到就攤在岸上，慢慢爬回毒沼（這時打得到）
          e.st += dt; e.cd -= dt; const bog = (x, y) => 'p&'.includes(tileAt(Math.floor(x / T), Math.floor((y - 3) / T)) || '.');
          if (e.state === 'lurk') {
            if (!bog(e.x, e.y)) leechOff(e, null); // 藏身的毒沼被淨化了：露出來
            else {
              if (dist < 120 && dist > 18) { const nx = e.x + dx / dist * 18 * dt, ny = e.y + dy / dist * 18 * dt; if (bog(nx, e.y)) e.x = nx; if (bog(e.x, ny)) e.y = ny; }
              if (e.cd <= 0 && dist < 66) { e.state = 'coil'; e.st = 0; e.face = dx < 0 ? -1 : 1; sfx(180, 0.3, 'sine', 0.025, 200); if (!st.flags.lchint) { st.flags.lchint = true; toast('毒沼裡有東西在扭……小心牠彈出來！', 2.6); } }
            }
          } else if (e.state === 'coil') { if (e.st >= 0.5) { e.state = 'spring'; e.st = 0; e.x0 = e.x; e.y0 = e.y; const d = dist || 1, k = Math.min(1, 80 / d); e.tx = e.x + dx * k; e.ty = e.y + dy * k; e.face = dx < 0 ? -1 : 1; fx_(e.x, e.y - 4, 'mudsplat'); sfx(500, 0.12, 'square', 0.025, 400); } }
          else if (e.state === 'spring') {
            const k = Math.min(1, e.st / 0.42); e.x = e.x0 + (e.tx - e.x0) * k; e.y = e.y0 + (e.ty - e.y0) * k; e.air = Math.sin(k * Math.PI) * 18;
            if (!p.leap && !p.dash && Math.hypot(p.x - e.x, p.y - e.y) < 11 && k > 0.4) { e.state = 'latched'; e.st = 0; e.lt = 0; e.air = 0; e.under = true; sfx(140, 0.25, 'sine', 0.04, -60); if (!st.flags.lchint2) { st.flags.lchint2 = true; toast('水蛭精黏在身上吸法力！集氣使出旋轉斬，或用淨瓶把牠甩掉！', 3); } }
            else if (k >= 1) { e.air = 0; if (bog(e.x, e.y)) { e.state = 'lurk'; e.st = 0; e.cd = 1.4; fx_(e.x, e.y - 4, 'mudsplat'); } else { e.state = 'crawl'; e.st = 0; e.under = false; fx_(e.x, e.y - 2, 'puff'); } }
          } else if (e.state === 'latched') { // 黏在主角背上：一直吸法力、主角走得慢；吸飽了（約 7 秒）自己掉下來
            e.x = p.x + (p.dir === 2 ? 5 : p.dir === 3 ? -5 : 4); e.y = p.y + (p.dir === 1 ? 2 : -1); e.lt += dt; st.leechT = st.t;
            if (p.mp > 0) { p.mp = Math.max(0, p.mp - 9 * dt); if (Math.random() < dt * 5) fx_(p.x + (Math.random() - 0.5) * 10, p.y - 10, 'spore'); }
            if (e.lt >= 7) leechOff(e, p);
          } else if (e.state === 'curl') { if (e.st >= 1.6) { e.state = 'crawl'; e.st = 0; e.dazed = false; } } // 被甩下來：縮成一團（頭昏）
          else if (e.state === 'crawl') { // 爬回藏身的毒沼
            const hx = e.hx - e.x, hy = e.hy - e.y, hd = Math.hypot(hx, hy) || 1; e.face = hx < 0 ? -1 : 1;
            if (hd < 4 || (bog(e.x, e.y) && e.st > 0.3)) { if (bog(e.x, e.y)) { e.state = 'lurk'; e.st = 0; e.under = true; e.cd = 1.8; fx_(e.x, e.y - 4, 'mudsplat'); } else { e.hx = e.x; e.hy = e.y; e.st = 0; } } // 原本的毒沼被淨化了：就地待著
            else { const sp = (18 + Math.sin(e.t * 9) * 8) * dt, nx = e.x + hx / hd * sp, ny = e.y + hy / hd * sp, c = tileAt(Math.floor(nx / T), Math.floor((ny - 3) / T)); if (c && (!tiles[c].solid || tiles[c].water)) { e.x = nx; e.y = ny; } else { e.hx = e.x; e.hy = e.y; } }
          }
        } else if (e.type === 'stormlet') { // 雷雲崽：發現主角就飄到他頭頂跟著走（比人走路慢一點）；待在頭頂越久越黑（預兆），蓄滿就劈一道雷（地上先出現光圈）；跑開時慢慢消氣
          e.st += dt;
          if (e.state === 'drift') {
            e.wt -= dt; if (e.wt <= 0) { const a = Math.random() * 6.283; e.wx = Math.cos(a) * 12; e.wy = Math.sin(a) * 12; e.wt = 1.5 + Math.random() * 2; } move(e, e.wx * dt, e.wy * dt);
            if (dist < 130) { e.state = 'follow'; e.st = 0; if (!st.flags.slhint) { st.flags.slhint = true; toast('一朵小烏雲跟上你了！停在頭頂越久越黑……快甩開它！', 2.8); } }
          } else if (e.state === 'follow') {
            if (dist > 3 && dist < 9000) { const v = Math.min(46, dist * 4); move(e, dx / dist * v * dt, dy / dist * v * dt); }
            if (dist < 14) e.charge += dt; else e.charge = Math.max(0, e.charge - dt * 0.7);
            if (e.charge > 1.2 && Math.random() < dt * 2) sfx(60 + Math.random() * 20, 0.3, 'sawtooth', 0.02, 10);
            if (dist > 220) { e.state = 'drift'; e.st = 0; e.charge = 0; }
            else if (e.charge >= 2.2) { addThunder(e.x, e.y, 0, 0.8); e.state = 'spent'; e.st = 0; e.charge = 0; sfx(80, 0.5, 'sawtooth', 0.04, 20); }
          } else if (e.state === 'spent') { if (dist > 1 && dist < 9000) move(e, -dx / dist * 10 * dt, -dy / dist * 10 * dt); if (e.st >= 2.4) { e.state = 'follow'; e.st = 0; } } // 劈完雷：洩了氣，慢慢飄開
        } else if (e.type === 'carp') { // 鯉魚精：潛在水裡游（打不到）；靠近時水面一抖、地上出現影子（落點預兆），躍出水面劃一道弧線砸下來；落在岸上會躺著拍尾巴喘氣（這時打得到），再跳回水裡；牠那片水被寒冰珠凍住就卡在冰裡出不來
          e.st += dt; e.cd -= dt; const at = (x, y) => tileAt(Math.floor(x / T), Math.floor((y - 3) / T));
          if (e.state === 'swim') {
            if (at(e.x, e.y) === 'i') carpStuck(e);
            else {
              const swim = (vx, vy) => { let m = false; const nx = e.x + vx * dt, ny = e.y + vy * dt, b = e.bounds; if (b && (nx < b[0] || nx > b[2] || ny < b[1] || ny > b[3])) return false; if (vx && at(nx + Math.sign(vx) * 5, e.y) === '~') { e.x = nx; m = true; } if (vy && at(e.x, ny + Math.sign(vy) * 3) === '~') { e.y = ny; m = true; } return m; };
              if (dist < 150 && dist > 1) { if (Math.abs(dx) > 2) e.face = dx < 0 ? -1 : 1; const v = dist > 72 ? 34 : dist < 52 ? -24 : 0; if (v) swim(dx / dist * v, dy / dist * v); } // 保持四、五格的距離，跳起來才看得到一道弧線
              else { e.wt -= dt; if (e.wt <= 0) { const a = Math.random() * 6.283; e.wx = Math.cos(a) * 16; e.wy = Math.sin(a) * 16; e.wt = 1.2 + Math.random() * 2; if (Math.abs(e.wx) > 2) e.face = Math.sign(e.wx); } if (!swim(e.wx, e.wy)) e.wt = 0; }
              if (e.cd <= 0 && e.st > 0.6 && dist < 104) {
                const k = Math.min(1, 92 / (dist || 1)); e.tx = e.x + dx * k; e.ty = e.y + dy * k; e.face = dx < 0 ? -1 : 1; e.hx = e.x; e.hy = e.y;
                e.state = 'aim'; e.st = 0; sfx(180, 0.45, 'sine', 0.03, 120);
                if (!st.flags.carphint) { st.flags.carphint = true; toast('水面下有東西……地上的影子，就是牠要落下來的地方！', 2.8); }
              }
            }
          } else if (e.state === 'aim') { if (at(e.x, e.y) === 'i') carpStuck(e); else if (e.st >= 0.6) { e.state = 'leap'; e.st = 0; e.x0 = e.x; e.y0 = e.y; e.back = false; fx_(e.x, e.y - 4, 'splash'); sfx(420, 0.2, 'sine', 0.035, 300); } }
          else if (e.state === 'leap') {
            const k = Math.min(1, e.st / (e.back ? 0.55 : 0.7)); e.x = e.x0 + (e.tx - e.x0) * k; e.y = e.y0 + (e.ty - e.y0) * k; e.air = Math.sin(k * Math.PI) * (e.back ? 24 : 36);
            if (k >= 1) carpLand(e, at(e.x, e.y));
          } else if (e.state === 'flop') { if (e.st >= 2.2) { e.state = 'leap'; e.st = 0; e.x0 = e.x; e.y0 = e.y; e.tx = e.hx; e.ty = e.hy; e.back = true; e.under = true; e.face = e.hx < e.x ? -1 : 1; sfx(420, 0.15, 'sine', 0.03, 300); } }
        } else if (e.type === 'jelly') { // 水母：斜斜地飄，碰到邊界就反彈（可以飄過水面）
          const ny = e.y + e.vy * dt, nx = e.x + e.vx * dt;
          if (!canStand(e, nx, e.y)) e.vx = -e.vx; else e.x = nx;
          if (!canStand(e, e.x, ny)) e.vy = -e.vy; else e.y = ny;
        } else if (ai === 'hopper') { // 跳跳花：原地跳；落地時往四周射出種子（十字和斜角輪流）
          if (e.jump > 0) {
            e.jump -= dt;
            if (e.jump <= 0 && dist < 150) {
              e.pat ^= 1; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (e.pat ? Math.PI / 4 : 0); add.push({ type: 'shot', kind: e.shotKind || 'seed', x: e.x, y: e.y - 7, vx: Math.cos(a) * 72, vy: Math.sin(a) * 72, life: 1.7, t: 0 }); }
              sfx(700, 0.05, 'square', 0.025, -300);
            }
          } else { e.cd -= dt; if (e.cd <= 0) { e.cd = e.rate || 1.5; e.jump = 0.4; } }
        } else if (ai === 'mole') { // 地鼠精：躲在洞裡（打不到）；主角靠近時地面先抖（預兆），再鑽出來衝撞，然後跑回洞裡
          e.st += dt;
          if (e.state === 'hide' && e.st > 1.2 && dist < 100) { e.state = 'peek'; e.st = 0; }
          else if (e.state === 'peek' && e.st > 0.45) { e.state = 'out'; e.st = 0; e.under = false; const d = dist || 1; e.cvx = dx / d * 100; e.cvy = dy / d * 100; sfx(260, 0.08, 'square', 0.03, 200); }
          else if (e.state === 'out') { if (!move(e, e.cvx * dt, e.cvy * dt) || e.st > 0.8) { e.state = 'back'; e.st = 0; } }
          else if (e.state === 'back') {
            const hx = e.hx - e.x, hy = e.hy - e.y, hd = Math.hypot(hx, hy);
            if (hd < 4 || e.st > 2.5) { e.x = e.hx; e.y = e.hy; e.state = 'hide'; e.st = 0; e.under = true; }
            else if (!move(e, hx / hd * 70 * dt, hy / hd * 70 * dt)) { e.x += hx / hd * 70 * dt; e.y += hy / hd * 70 * dt; } // 卡住就直接鑽地回去
          }
        } else if (e.type === 'zombie') { // 殭屍：搖搖晃晃地走向主角，靠近時往前一撲；倒下後過一陣子會爬起來（被火燒掉就不會）
          e.st += dt;
          if (e.state === 'down') { if (e.st >= e.downT) { e.state = 'rise'; e.st = 0; e.corpse = false; e.under = true; e.hp = 2; e.revived = true; sfx(90, 0.4, 'sawtooth', 0.035, 40); } }
          else if (e.state === 'rise') { if (e.st >= 0.7) { e.state = 'walk'; e.st = 0; e.under = false; } }
          else if (e.dash > 0) { e.dash -= dt; if (!move(e, e.dvx * dt, e.dvy * dt)) e.dash = 0; }
          else if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) { e.dash = 0.3; sfx(200, 0.1, 'sawtooth', 0.03, 100); } }
          else { e.cd -= dt; if (e.cd <= 0 && dist < 44) { e.wind = 0.4; e.cd = 2; const d = dist || 1; e.dvx = dx / d * 120; e.dvy = dy / d * 120; } else if (dist < 160 && dist > 1) { const sp = 20 + Math.sin(e.t * 5) * 8; move(e, dx / dist * sp * dt, dy / dist * sp * dt); } }
        } else if (e.type === 'hopz') { // 跳屍：一跳一跳地追主角（只有跳在空中時會移動）
          if (e.air > 0) { e.air -= dt; move(e, e.hvx * dt, e.hvy * dt); if (e.air <= 0) sfx(120, 0.05, 'square', 0.03); }
          else { e.hop -= dt; if (e.hop <= 0 && dist < 170) { e.hop = 0.55; e.air = 0.4; const d = dist || 1; e.hvx = dx / d * 70; e.hvy = dy / d * 70; } }
        } else if (ai === 'bee') { // 大黃蜂：在空中繞小圈；主角靠近時對準主角俯衝一下
          e.cd -= dt;
          if (e.dive > 0) { e.dive -= dt; e.x += e.dvx * dt; e.y += e.dvy * dt; if (e.dive <= 0) { e.hx = e.x - Math.cos(e.ang) * 26; e.hy = e.y - Math.sin(e.ang) * 12; } }
          else if (e.cd <= 0 && dist < 90) { e.cd = 2.6; e.dive = 0.5; const d = dist || 1; e.dvx = dx / d * 130; e.dvy = dy / d * 130; sfx(900, 0.1, 'sawtooth', 0.02, 300); }
          else { e.ang += 2.4 * dt; e.x = e.hx + Math.cos(e.ang) * 26; e.y = e.hy + Math.sin(e.ang) * 12; }
          e.x = Math.max(12, Math.min(st.mw * T - 12, e.x)); e.y = Math.max(24, Math.min(st.mh * T - 6, e.y));
          if (e.bounds) { const b = e.bounds; e.x = Math.max(b[0], Math.min(b[2], e.x)); e.y = Math.max(b[1], Math.min(b[3], e.y)); }
        } else if (e.type === 'twister') { // 小旋風：路線不規則，常常突然轉向；有時會朝主角捲過來
          e.wt -= dt;
          if (e.wt <= 0) { const a = Math.random() < 0.4 && dist < 140 ? Math.atan2(dy, dx) : Math.random() * 6.283; e.wx = Math.cos(a) * 66; e.wy = Math.sin(a) * 66; e.wt = 0.3 + Math.random() * 0.6; }
          if (!move(e, e.wx * dt, e.wy * dt)) e.wt = 0;
        } else if (e.type === 'sandworm') { // 沙蟲：在沙底下朝主角鑽過來（只看得到沙浪，打不到）；到了腳下沙浪一抖（預兆），整隻竄出來咬人
          e.st += dt; e.cd -= dt;
          if (e.state === 'roam') {
            if (dist < 140 && dist > 1) move(e, dx / dist * 36 * dt, dy / dist * 36 * dt);
            else { e.wt -= dt; if (e.wt <= 0) { const a = Math.random() * 6.283; e.wx = Math.cos(a) * 16; e.wy = Math.sin(a) * 16; e.wt = 1.5 + Math.random() * 2; } if (!move(e, e.wx * dt, e.wy * dt)) e.wt = 0; }
            if (dist < 18 && e.cd <= 0) { e.state = 'warn'; e.st = 0; sfx(150, 0.4, 'sawtooth', 0.025, 60); }
          } else if (e.state === 'warn') { if (e.st >= 0.45) { e.state = 'up'; e.st = 0; e.under = false; fx_(e.x, e.y - 4, 'sand'); sfx(240, 0.15, 'square', 0.035, 300); } }
          else if (e.state === 'up') { if (e.st >= 1.3) { e.state = 'down'; e.st = 0; } }
          else if (e.state === 'down') { if (e.st >= 0.3) { e.state = 'roam'; e.st = 0; e.under = true; e.cd = 1.4; } }
          else if (e.state === 'stun') { if (e.st >= 2.5) { e.state = 'down'; e.st = 0; e.dazed = false; } } // 被芭蕉扇吹出來：頭昏一陣子
        } else if (e.type === 'scorpion') { // 沙蠍：橫著走，大螯擋在前面（正面打不進去）；跟主角同一行時舉起尾巴（預兆），往前一刺
          e.st += dt; e.cd -= dt;
          if (e.state === 'flip') { if (e.st >= 2.5) { e.state = 'walk'; e.st = 0; e.dazed = false; fx_(e.x, e.y - 4, 'puff'); } }
          else if (e.state === 'raise') { if (e.st >= 0.45) { e.state = 'stab'; e.st = 0; sfx(500, 0.1, 'square', 0.03, 400); } }
          else if (e.state === 'stab') { if (!move(e, e.face * 150 * dt, 0) || e.st >= 0.22) { e.state = 'rest'; e.st = 0; } }
          else if (e.state === 'rest') { if (e.st >= 0.7) { e.state = 'walk'; e.st = 0; } }
          else {
            e.turn -= dt;
            if (dist < 140) {
              if (e.turn <= 0) { e.turn = 0.9; e.face = dx < 0 ? -1 : 1; } // 轉身比較慢：繞到背後就有機會
              if (Math.abs(dy) > 3) move(e, 0, Math.sign(dy) * 18 * dt);
              if (Math.abs(dx) > 30 && dx * e.face > 0) move(e, e.face * 24 * dt, 0);
              if (e.cd <= 0 && Math.abs(dy) < 10 && dx * e.face > 0 && Math.abs(dx) < 64) { e.state = 'raise'; e.st = 0; e.cd = 1.6; }
            } else { if (e.turn <= 0) { e.turn = 1.5 + Math.random(); e.face = Math.random() < 0.5 ? -1 : 1; } if (!move(e, e.face * 16 * dt, 0)) e.face = -e.face; }
          }
        } else if (e.type === 'guard') { // 石像兵：平常是一尊石像；主角靠近就醒過來慢慢走近，蹲一下（預兆）再往前一撲
          e.st += dt; e.cd -= dt;
          if (e.state === 'statue') { if (dist < 50) { e.state = 'walk'; e.st = 0; e.cd = 0.8; fx_(e.x, e.y - 18, 'rubble'); sfx(90, 0.3, 'square', 0.04, 40); } }
          else if (e.state === 'wind') { if (e.st >= 0.4) { e.state = 'lunge'; e.st = 0; sfx(200, 0.1, 'sawtooth', 0.035, 150); } }
          else if (e.state === 'lunge') { if (!move(e, e.dvx * dt, e.dvy * dt) || e.st >= 0.3) { e.state = 'walk'; e.st = 0; e.cd = 1.4; } }
          else if (e.cd <= 0 && dist < 40) { e.state = 'wind'; e.st = 0; const d = dist || 1; e.dvx = dx / d * 120; e.dvy = dy / d * 120; }
          else if (dist < 170 && dist > 1) move(e, dx / dist * 20 * dt, dy / dist * 20 * dt);
        } else if (e.type === 'ballspark') { // 雷球：斜斜地彈來彈去；不時停下來，往四周放出電花（十字和斜角輪流）
          if (e.pause > 0) {
            e.pause -= dt;
            if (e.pause <= 0) { e.pat ^= 1; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (e.pat ? Math.PI / 4 : 0); add.push({ type: 'shot', kind: 'sparkShot', x: e.x, y: e.y - 10, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, life: 1.6, t: 0 }); } sfx(1300, 0.08, 'square', 0.025, -600); }
          } else {
            const ny = e.y + e.vy * dt, nx = e.x + e.vx * dt;
            if (!canStand(e, nx, e.y)) e.vx = -e.vx; else e.x = nx;
            if (!canStand(e, e.x, ny)) e.vy = -e.vy; else e.y = ny;
            e.cd -= dt; if (e.cd <= 0 && dist < 150) { e.cd = 2.4 + Math.random(); e.pause = 0.5; }
          }
        } else if (e.type === 'frog') { // 毒蛙：蹲著；一跳一跳地靠近主角；離得不遠時鼓起喉嚨（預兆），吐出一團毒液
          e.st += dt; e.cd -= dt;
          if (e.state === 'jump') { move(e, e.hvx * dt, e.hvy * dt); e.air = Math.sin(Math.min(1, e.st / 0.4) * Math.PI) * 8; if (e.st >= 0.4) { e.state = 'sit'; e.st = 0; e.air = 0; } }
          else if (e.state === 'swell') { if (e.st >= 0.45) { e.state = 'sit'; e.st = 0; const d = dist || 1, s = 90 / d; add.push({ type: 'shot', kind: 'poisonShot', x: e.x, y: e.y - 8, vx: dx * s, vy: (dy + 1) * s, life: 2, t: 0 }); sfx(500, 0.12, 'sine', 0.03, -300); } }
          else if (e.cd <= 0 && dist < 110) { e.state = 'swell'; e.st = 0; e.cd = 2.2 + Math.random(); sfx(220, 0.2, 'sine', 0.02, 150); }
          else if (e.st >= e.hop && dist < 170) { e.state = 'jump'; e.st = 0; e.hop = 0.7 + Math.random() * 0.6; const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.9; e.hvx = Math.cos(a) * 70; e.hvy = Math.sin(a) * 70; sfx(400, 0.05, 'square', 0.02, 300); }
        } else if (e.type === 'mud') { // 泥怪：平常是一灘爛泥（打不到）；有人靠近就慢慢站起來（泥漿冒泡＝預兆），扭啊扭地追過去
          e.st += dt;
          if (e.state === 'hide') { if (dist < 56) { e.state = 'rise'; e.st = 0; sfx(120, 0.3, 'sawtooth', 0.03, 60); } }
          else if (e.state === 'rise') { if (e.st >= 0.6) { e.state = 'walk'; e.st = 0; e.under = false; } }
          else if (dist < 180 && dist > 1) move(e, dx / dist * 24 * dt, dy / dist * 24 * dt);
        } else if (e.type === 'puppet') { // 木人：直直地走，撞牆或走一陣子就轉彎；跟主角對齊時上緊發條（預兆），直直衝過去
          e.st += dt; const D = DIRS[e.face];
          if (e.state === 'walk') {
            if (!moveB(e, D[0] * 26 * dt, D[1] * 26 * dt) || (e.turn -= dt) <= 0) { e.face = Math.floor(Math.random() * 4); e.turn = 1 + Math.random() * 2; }
            const al = Math.abs(dx) < 8 ? (dy > 0 ? 0 : 1) : Math.abs(dy) < 8 ? (dx > 0 ? 3 : 2) : -1;
            if (al >= 0 && dist < 110 && e.st > 0.8) { e.face = al; e.state = 'wind'; e.st = 0; sfx(900, 0.25, 'square', 0.015, 400); }
          } else if (e.state === 'wind') { if (e.st >= 0.45) { e.state = 'dash'; e.st = 0; } }
          else if (e.state === 'dash') { const hit = !moveB(e, D[0] * 120 * dt, D[1] * 120 * dt); if (hit || e.st > 0.8) { e.state = 'dizzy'; e.st = 0; if (hit) { fx_(e.x + D[0] * 8, e.y - 8, 'spark'); sfx(160, 0.1, 'square', 0.03); } } }
          else if (e.state === 'dizzy' && e.st >= 0.7) { e.state = 'walk'; e.st = 0; }
        } else if (e.type === 'xbow') { // 機關弩：每隔一陣子轉 90 度；主角站在弩的正前方時，弩弦一拉（預兆），射出弩箭
          e.cd -= dt;
          if (e.aim > 0) { e.aim -= dt; if (e.aim <= 0) { const D = DIRS[e.face]; add.push({ type: 'shot', kind: 'gbolt', x: e.x + D[0] * 10, y: e.y - 8 + D[1] * 10, vx: D[0] * 160, vy: D[1] * 160, life: 2, t: 0 }); sfx(500, 0.1, 'square', 0.03, -300); e.cd = 1.4; } }
          else {
            const D = DIRS[e.face], along = dx * D[0] + dy * D[1], side = Math.abs(dx * D[1] - dy * D[0]);
            if (along > 0 && along < 170 && side < 9 && e.cd <= 0) { e.aim = 0.45; sfx(300, 0.2, 'sawtooth', 0.02, 200); }
            else if (e.cd <= -0.6) { e.face = { 0: 2, 2: 1, 1: 3, 3: 0 }[e.face]; e.cd = 0.4; sfx(200, 0.05, 'square', 0.015); }
          }
        } else if (e.type === 'roller') { // 滾輪：沿著一條線來回滾，撞到東西就掉頭
          const vx = e.axis === 'h' ? e.v * 70 : 0, vy = e.axis === 'v' ? e.v * 70 : 0; e.spin += dt * 10;
          if (!moveB(e, vx * dt, vy * dt)) e.v = -e.v;
        } else if (e.type === 'mudlet') { // 小泥怪：小小一團，追得比較快
          if (dist < 180 && dist > 1) { const sp = 40 + Math.sin(e.t * 9) * 10; move(e, dx / dist * sp * dt, dy / dist * sp * dt); }
        } else if (e.type === 'shroom') { // 毒菇：不會動；主角靠近時菌傘鼓起來（預兆：地上一圈綠色的範圍），然後噴出一圈毒孢子
          if (e.swell > 0) { e.swell -= dt; if (e.swell <= 0) sporeBurst(e); }
          else { e.cd -= dt; if (e.cd <= 0 && dist < 90) { e.swell = 0.8; e.cd = 2.6 + Math.random(); sfx(300, 0.4, 'sine', 0.02, 200); } }
        } else if (e.type === 'mirage') { // 蜃影（真身和分身）
          updateMirage(e, dt, dist, dx, dy, add); if (e.dead) continue;
        } else if (e.type === 'tsoldier') { // 天兵：舉著金盾慢慢逼近（轉身比較慢，繞到背後就有機會）；跟主角同一行、站在面前時收槍（預兆），往前一刺
          e.st += dt; e.cd -= dt;
          if (e.state === 'wind') { if (e.st >= 0.4) { e.state = 'thrust'; e.st = 0; sfx(600, 0.08, 'square', 0.03, 300); } }
          else if (e.state === 'thrust') {
            if (e.st < 0.12) moveB(e, e.face * 70 * dt, 0);
            const tip = e.x + e.face * (12 + Math.min(1, e.st / 0.08) * 18); if (e.st < 0.22 && Math.abs(p.x - tip) < 9 && Math.abs(p.y - e.y) < 9) hurt(mobHurt(2), e.x, e.y);
            if (e.st >= 0.3) { e.state = 'rest'; e.st = 0; }
          }
          else if (e.state === 'rest') { if (e.st >= 0.6) { e.state = 'walk'; e.st = 0; } }
          else {
            e.turn -= dt;
            if (dist < 150) {
              if (e.turn <= 0) { e.turn = 0.8; e.face = dx < 0 ? -1 : 1; }
              moveB(e, Math.abs(dx) > 26 ? Math.sign(dx) * 22 * dt : 0, Math.abs(dy) > 3 ? Math.sign(dy) * 20 * dt : 0);
              if (e.cd <= 0 && Math.abs(dy) < 10 && dx * e.face > 0 && Math.abs(dx) < 46) { e.state = 'wind'; e.st = 0; e.cd = 1.8; }
            } else { e.wt -= dt; if (e.wt <= 0) { e.wt = 1.5 + Math.random() * 1.5; e.face = Math.random() < 0.5 ? -1 : 1; e.wy = (Math.random() - 0.5) * 20; } if (!moveB(e, e.face * 14 * dt, e.wy * dt)) e.face = -e.face; }
          }
        } else if (e.type === 'mistghost') { // 霧鬼：藏在霧裡（幾乎看不見、打不到）慢慢飄近；靠近時現形（預兆）往前一撲，撲完喘口氣（這時打得到），再隱回霧裡
          e.st += dt;
          if (e.state === 'hide') {
            e.vis = Math.max(0.1, e.vis - dt * 1.5);
            if (dist < 150 && dist > 1) move(e, dx / dist * 20 * dt, dy / dist * 20 * dt);
            else { e.wt -= dt; if (e.wt <= 0) { const a = Math.random() * 6.283; e.wx = Math.cos(a) * 10; e.wy = Math.sin(a) * 10; e.wt = 1.5 + Math.random() * 2; } move(e, e.wx * dt, e.wy * dt); }
            if (e.st >= 1.5 && dist < 54) { e.state = 'show'; e.st = 0; e.mist = false; sfx(520, 0.35, 'sine', 0.03, 300); if (!st.flags.mghint) { st.flags.mghint = true; toast('霧裡冒出了霧鬼！等牠撲完、喘口氣的時候打！', 2.8); } }
          } else if (e.state === 'show') { e.vis = Math.min(1, e.vis + dt * 3); if (e.st >= 0.45) { e.state = 'lunge'; e.st = 0; const d = dist || 1; e.dvx = dx / d * 105; e.dvy = dy / d * 105; sfx(260, 0.12, 'sawtooth', 0.03, 250); } }
          else if (e.state === 'lunge') { e.vis = 1; if (!move(e, e.dvx * dt, e.dvy * dt) || e.st >= 0.4) { e.state = 'tired'; e.st = 0; } }
          else if (e.state === 'tired') { e.vis = 1; if (e.st >= 1.6) { e.state = 'hide'; e.st = 0; e.mist = true; fx_(e.x, e.y - 10, 'puff'); } }
        } else if (e.type === 'cloudbeast') { // 雲獸：飄過來；化成一團雲霧（打不到）飛快地鑽到主角身邊，再凝成形（預兆）咬一口
          e.st += dt;
          if (e.state === 'float') {
            if (dist < 140 && dist > 1) move(e, dx / dist * 22 * dt, dy / dist * 22 * dt);
            else { e.wt -= dt; if (e.wt <= 0) { const a = Math.random() * 6.283; e.wx = Math.cos(a) * 12; e.wy = Math.sin(a) * 12; e.wt = 1.5 + Math.random() * 2; } move(e, e.wx * dt, e.wy * dt); }
            if (e.st >= 2.4 && dist < 130) { e.state = 'mist'; e.st = 0; e.mist = true; fx_(e.x, e.y - 10, 'puff'); sfx(400, 0.4, 'sine', 0.025, -200); if (!st.flags.cbhint) { st.flags.cbhint = true; toast('雲獸化成了一團雲霧，刀棍打不到！（大風吹得散嗎……？）', 2.8); } }
          } else if (e.state === 'mist') { const d = dist || 1; if (d > 16) move(e, dx / d * 50 * dt, dy / d * 50 * dt); if (e.st >= 1.6 || (d < 18 && e.st >= 0.9)) { e.state = 'form'; e.st = 0; e.mist = false; sfx(700, 0.2, 'square', 0.02, -300); } }
          else if (e.state === 'form') { if (e.st >= 0.4) { e.state = 'bite'; e.st = 0; const d = dist || 1; e.dvx = dx / d * 120; e.dvy = dy / d * 120; sfx(300, 0.1, 'sawtooth', 0.03, 200); } }
          else if (e.state === 'bite') { move(e, e.dvx * dt, e.dvy * dt); if (e.st >= 0.25) { e.state = 'float'; e.st = 0; } }
        } else if (e.type === 'dclone') { // 幻天魔君的分身：跟著真身一起繞著主角轉，射出假的法彈
          const own = e.owner; if (!own || own.dead || own.dying || own.state !== 'circle') { mirageVanish(e); continue; }
          demonOrbit(e, own, dt); e.cd -= dt; if (e.cd <= 0) { e.cd = 2.2; demonShot(e, true, 'ghostfire', demonAim(e), 85); }
        } else if (e.type === 'qfake') { // 沙蠍女王的假沙浪：在沙底下追主角，鑽到腳下就散掉
          const d = Math.hypot(dx, dy) || 1; if (!move(e, dx / d * 50 * dt, dy / d * 50 * dt)) { e.x += dx / d * 50 * dt; e.y += dy / d * 50 * dt; }
          if (d < 10 || e.t > 6) { e.dead = true; fx_(e.x, e.y - 4, 'sand'); }
        } else if (e.type === 'shoot') { // 竹筍精：一跳一跳地追主角
          if (e.hopT > 0) { e.hopT -= dt; move(e, e.hvx * dt, e.hvy * dt); }
          else { e.hop -= dt; if (e.hop <= 0) { e.hop = 0.6 + Math.random() * 0.5; e.hopT = 0.3; const d = dist || 1; e.hvx = dx / d * 80; e.hvy = dy / d * 80; sfx(520, 0.03, 'square', 0.015, 300); } }
        } else if (e.type === 'turret') {
          e.st += dt; const cyc = e.st % 4.6; e.up = cyc < 3;
          if (!e.up) e.shots = 0;
          else if (dist < 150 && e.shots < 3 && cyc > 0.9 + e.shots * 0.45) { e.shots++; const s = 85 / (dist || 1); add.push({ type: 'shot', kind: 'fire', x: e.x, y: e.y - 8, vx: dx * s, vy: (dy - 7 + 8) * s, life: 3, t: 0 }); sfx(260, 0.1, 'sawtooth', 0.03, 200); }
        }
      }
      if ((e.type === 'turret' && !e.up) || (e.type === 'guard' && e.state === 'statue') || e.type === 'carp' || e.type === 'stormlet' || e.type === 'leech' || (e.type === 'tiangou' && e.shade) || e.under || e.corpse || e.dazed || e.fake || e.mist || p.cloak > 0 || p.dash) continue; // 躲在地下、倒在地上、頭昏、分身、主角穿著隱身衣：碰到不會受傷
      if (!e.dead && guardBody(e)) continue;
      if (!e.dead && Math.abs(e.x - p.x) < 10 && Math.abs(e.y - p.y) < 10) hurt(mobHurt(1), e.x, e.y);
    }
    st.ents = st.ents.filter(e => !e.dead).concat(add);
  }

  // ───────────── 小遊戲：彈弓打燈籠 ─────────────
  // 三個難度：初級（燈籠慢、判定寬、4 顆彈丸）、中級（原本的玩法）、高級（燈籠快、忽快忽慢、判定窄）
  // 每盞燈籠只算一次（打中就亮著，彈丸會穿過去）；中級以上頭一回三盞全中送一片蟠桃碎片
  const SLING = [
    { name: '初級', cost: 10, shots: 4, spd: 0.6, win: 9, pay: 5, bonus: 5 },
    { name: '中級', cost: 20, shots: 3, spd: 1, win: 7, pay: 10, bonus: 10 },
    { name: '高級', cost: 30, shots: 3, spd: 1.5, win: 5, pay: 20, bonus: 20, wobble: true }
  ];
  function startMini(lv) {
    const p = st.p, L = SLING[lv === undefined ? 1 : lv]; p.x = 10 * T + 8; p.y = 8 * T + 14; p.dir = 1; p.atk = 0;
    st.mini = { L, shots: L.shots, hits: 0, stones: [], end: 0, t: 0, targets: [{ x: 60, v: 70, hit: 0 }, { x: 160, v: -95, hit: 0 }, { x: 250, v: 120, hit: 0 }].map((t, i) => Object.assign(t, { v: t.v * L.spd, ph: i * 2.1 })) };
  }
  function updateMini(dt) {
    const m = st.mini, p = st.p, L = m.L; m.t += dt;
    // 高級：燈籠忽快忽慢
    for (const t of m.targets) { t.x += t.v * dt * (L.wobble ? 1 + 0.6 * Math.sin(m.t * 2.3 + t.ph) : 1); if (t.x < 40) { t.x = 40; t.v = Math.abs(t.v); } if (t.x > 280) { t.x = 280; t.v = -Math.abs(t.v); } if (t.hit > 0) t.hit -= dt; }
    if (pressed.act && m.shots > 0 && !m.stones.length) { m.shots--; m.stones.push({ x: p.x, y: p.y - 14 }); sfx(800, 0.08, 'triangle', 0.04, -300); }
    for (const s of m.stones) {
      s.y -= 190 * dt;
      for (const t of m.targets) if (!t.lit && Math.abs(t.x - s.x) < L.win && Math.abs(s.y - 40) < 7) { s.dead = true; t.hit = 0.5; t.lit = true; m.hits++; p.money += L.pay; sfx(988, 0.08); setTimeout(() => sfx(1319, 0.15), 80); }
      if (s.y < 30) s.dead = true;
    }
    m.stones = m.stones.filter(s => !s.dead);
    if (m.shots === 0 && !m.stones.length) { m.end += dt; if (m.end > 0.7) { const h = m.hits, bit = h === 3 && L !== SLING[0] && !st.flags.slingBit; st.mini = null; if (h === 3) p.money += L.bonus; if (bit) st.flags.slingBit = true;
      const best = st.flags.slingBest || (st.flags.slingBest = {}); if (h === 3) best[L.name] = true; // 每個難度有沒有全中過（彈弓屋老闆會提）
      say([h ? (h === 3 ? `${L.name}三盞全中！賞銀 ${h * L.pay} 兩，再加賞 ${L.bonus} 兩！客倌好身手。` + (bit ? '頭一回全中，這片蟠桃碎片也送給客倌！' : '') : `打中 ${h} 盞，賞銀 ${h * L.pay} 兩！`) : '可惜一盞都沒中，下次再來試試手氣。'], bit ? getPeachBit : undefined, { who: 'owner' }); } }
  }

  // ───────────── 存檔 ─────────────
  function readSlot(i) { try { return JSON.parse(localStorage.getItem(SAVE_KEY + i)); } catch (e) { return null; } }
  function writeSlot(i) {
    const p = st.p;
    try { localStorage.setItem(SAVE_KEY + i, JSON.stringify({ hero: p.hero, map: st.map, x: p.x, y: p.y, dir: p.dir, hp: p.hp, maxHp: p.maxHp, mp: p.mp, money: p.money, gourds: p.gourds, item: p.item, items: p.items, basket: p.basket, flags: st.flags })); return true; } catch (e) { return false; }
  }
  // 自動存檔（設定裡可以關）：走到別張地圖時存，只在野外和鎮上存、迷宮裡不存。存到這次遊戲用的那格（讀取的那格、或最後一次手動存的那格）；
  // 新開的遊戲還沒有自己的格子，就用第一個空的格子；三格都滿了就先不自動存，提醒玩家手動存一次
  function autoSave() {
    if (!CFG.autosave || st.mode !== 'play' || !st.p || dun()) return;
    let i = st.slotI;
    if (i == null) { i = [0, 1, 2].find(k => !readSlot(k)); if (i == null) { if (!st.asFull) { st.asFull = true; st.asNote = { s: '存檔位置都滿了，先不自動存（手動存一次就會接著自動存）', t: 4 }; } return; } }
    if (writeSlot(i)) { st.slotI = i; st.asNote = { s: `已自動存檔（進度 ${i + 1}）`, t: 2.2 }; }
  }
  function loadSlot(i) {
    const s = readSlot(i); if (!s) return false; st.slotI = i;
    st.flags = s.flags || {}; st.p = Object.assign(newPlayer(s.hero), { hp: s.hp, maxHp: s.maxHp, mp: s.mp, money: s.money, gourds: s.gourds || null, item: s.item || null, items: s.items || (s.item ? [s.item] : []), basket: s.basket || {} });
    if (!st.p.gourds) { const n = ['c_river_gold', 'q4', 'q6', 'q8'].filter(k => st.flags[k]).length; st.p.gourds = Array.from({ length: n }, (_, i) => i < (s.pill || 0) ? 'r' : 'e'); } // 舊存檔：仙丹改成葫蘆瓶，依拿過的地方給瓶子，原本的仙丹換成紅色泉水
    if (st.flags.pbits == null) st.flags.pbits = PEACH_CHESTS.filter(c => st.flags[c]).length + (st.flags.boughtPeach ? 1 : 0); // 舊存檔：野外的蟠桃改成碎片，體力上限重新算
    st.p.maxHp = heartMax(); st.p.hp = Math.min(st.p.hp, st.p.maxHp);
    { const p = st.p; p.items = p.items.filter(id => ITEMS[id]); if (p.item && !ITEMS[p.item]) p.item = p.items[0] || null; } // 舊存檔：拿掉已經移除的道具（旋風棍）
    { const q = st.p, w = q.items.indexOf('wheel'); if (w >= 0) { q.items.splice(w, 1); st.flags.wheel = true; if (q.item === 'wheel') q.item = q.items[q.items.length - 1] || null; } } // 舊存檔：風火輪從道具改成寶物
    // 存檔停在重做過的迷宮裡（這次讀檔才換成新地圖）：舊座標在新地圖上可能是牆、熔岩或缺口，改從迷宮入口出發
    const d0 = G.maps[s.map], mig = !!(d0 && d0.ver && (st.flags['ver_' + s.map] || 1) < d0.ver), en = dunEntry(s.map);
    if (mig && en) { loadMap(s.map, en[0], en[1], en[2]); toast('這座迷宮的樣子變了——從入口重新出發吧！', 3); }
    else {
      loadMap(s.map, Math.floor(s.x / T), Math.floor((s.y - 14) / T), s.dir); st.p.x = s.x; st.p.y = s.y; st.p.safe = [s.x, s.y]; // 直接在存檔的位置載入（先放在 (0,0) 再搬過去，迷宮會當成換房間、整個畫面滑過去）
      if (en && !canStand(st.p, s.x, s.y)) loadMap(s.map, en[0], en[1], en[2]); // 保險：存檔的位置卡在牆裡，也改從入口出發
    }
    camTarget(true); st.mode = 'play'; return true;
  }
  function updateSlots() {
    const sl = st.slots;
    if (pressed.up) { sl.sel = (sl.sel + 2) % 3; sfx(660, 0.04); } if (pressed.down) { sl.sel = (sl.sel + 1) % 3; sfx(660, 0.04); }
    if (pressed.esc) { st.slots = null; return; }
    if (pressed.act) {
      if (sl.mode === 'save') { const ok = writeSlot(sl.sel); if (ok) st.slotI = sl.sel; sl.msg = ok ? '已儲存！之後自動存檔也會存在這一格' : '儲存失敗（瀏覽器不允許儲存）'; sfx(784, 0.15); }
      else if (readSlot(sl.sel)) { const i = sl.sel; st.slots = null; startFade(() => loadSlot(i)); } else sfx(120, 0.08);
    }
  }
  // 存檔畫面（原作規則）：每一格顯示頭像、體力、目前所在的地區和遊玩時間
  const playTime = s => { const t = Math.floor(s || 0), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, ss = t % 60; return h + ':' + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0'); };
  function drawSlots() {
    const sl = st.slots; bx.fillStyle = 'rgba(8,6,20,0.85)'; bx.fillRect(0, 0, W, H);
    text(sl.mode === 'save' ? '請選擇要儲存的位置' : '請選擇要讀取的進度', 160, 8, { size: 12, align: 'center', color: '#ffe066' });
    for (let i = 0; i < 3; i++) {
      const y = 27 + i * 52, s = readSlot(i), on = sl.sel === i; box(18, y, 284, 48);
      if (on) { bx.fillStyle = 'rgba(255,210,58,0.12)'; bx.fillRect(21, y + 3, 278, 42); bx.fillStyle = '#ffd23a'; bx.fillRect(22, y + 6, 3, 36); }
      text('進度 ' + (i + 1) + (st.mode === 'play' && st.slotI === i ? '（目前這一格）' : ''), 294, y + 5, { size: 8, align: 'right', color: on ? '#ffe066' : '#a8a8c0' });
      if (s) {
        G.drawFaceIn(bx, 'hero' + s.hero, 30, y + 6, 36, S);
        const f = s.flags || {}, shards = BOSSES.slice(0, 9).filter(([k]) => f[k]).length;
        text(HERO[s.hero].name, 74, y + 5, { size: 10, color: '#ffe8a0' }); text((G.maps[s.map] || {}).name || '？', 112, y + 5, { size: 10 });
        for (let h = 0; h < s.maxHp / 2; h++) heart(s.hp >= (h + 1) * 2 ? 2 : s.hp === h * 2 + 1 ? 1 : 0, 74 + h * 10, y + 19);
        text('遊玩時間 ' + playTime(f.playT), 74, y + 32, { size: 8, color: '#c9e8ff' });
        text(`鎮雲珠 ${shards}／9`, 168, y + 32, { size: 8, color: '#c9e8ff' });
        icon('coin', 226, y + 32); text('×' + s.money, 236, y + 31, { size: 8 });
      } else text('（空）', 74, y + 18, { size: 10, color: '#8f8fa8' });
    }
    text(sl.msg || '↑↓ 選擇　{act} 確定　{esc} 返回', 160, 186, { size: 9, align: 'center', color: sl.msg ? '#8dff9a' : '#c9c9d8' });
  }

  // ───────────── 妖怪圖鑑 ─────────────
  // 打倒過的妖怪才會顯示樣子和說明（數量記在 flags.kills，懸賞告示牌也是用這個）；依出沒的區域排
  const BESTIARY = [
    ['ghost', '鬼魂', '迷霧竹林等', '飄來飄去追人，穿得過牆。'], ['archer', '弓箭手', '迷霧竹林等', '跟你對齊（同一行或同一列）就放箭。'], ['turret', '砲台', '竹林地窖等', '從地底升起來，朝你發射砲彈。'],
    ['hopper', '跳跳花', '迷霧竹林', '原地跳，落地時往外噴種子。'], ['mole', '地鼠', '迷霧竹林', '從洞裡探頭，再衝出來咬人。'], ['hopz', '跳屍', '迷霧竹林', '一跳一跳地追人。'], ['bee', '大黃蜂', '迷霧竹林', '繞圈飛，看準了就俯衝下來。'],
    ['mistghost', '霧鬼', '迷霧竹林等', '藏在霧裡打不到，撲完喘氣時才現形；芭蕉扇、照妖鏡逼得出來。'],
    ['kappa', '河童', '赤沙河', '慢慢晃；跟你對齊時先蹲一下，再直直衝過來。'], ['crab', '螃蟹', '赤沙河', '只會橫著走，追著你的左右位置跑。'], ['carp', '鯉魚精', '赤沙河等', '潛在水裡，躍出水面往影子的位置砸下來；摔在岸上喘氣時才打得到，水面凍住就出不來。'], ['jelly', '水母', '河底水府', '斜斜地飄，碰到牆就反彈，飄得過水面。'], ['twister', '沙塵旋風', '赤沙河等', '亂飄，碰到會受傷，打得散。'],
    ['salamander', '火蜥', '赤焰谷', '在地上亂竄，對齊時衝過來。怕寒冰珠。'], ['firebat', '火蝠', '赤焰谷', '繞圈飛、會俯衝。怕寒冰珠。'], ['wisp', '炎靈', '赤焰谷', '穿過石頭飄過來追人。怕寒冰珠。'], ['magma', '熔岩怪', '赤焰谷', '一跳一跳，落地時往外噴火球。怕寒冰珠。'],
    ['snowman', '雪球兵', '寒霜嶺', '跟你對齊時丟雪球。怕火。'], ['icebat', '冰蝠', '寒霜嶺', '繞圈飛、會俯衝。怕火。'], ['snowwolf', '雪狼崽', '寒霜嶺', '對齊時衝過來。怕火。'], ['icecrystal', '冰晶怪', '寒霜嶺', '一跳一跳，落地時往外噴冰碴。怕火。'],
    ['zombie', '殭屍', '荒墳坡', '打倒後過一陣子會爬起來，要用火燒掉。'], ['lanternghost', '燈籠鬼', '荒墳坡', '吐出慢慢飄的鬼火。怕照妖鏡和長明燈。'], ['skeleton', '骷髏弓兵', '荒墳坡', '對齊時射箭。怕火。'], ['ghosthand', '鬼手', '荒墳坡', '從土裡伸出來抓人。怕火。'],
    ['sandworm', '沙蟲', '蜃氣沙漠', '在沙底下鑽過來，到了腳下才竄出來咬人。'], ['scorpion', '沙蠍', '蜃氣沙漠', '大螯擋住正面，要繞到側面或背後打。'], ['vulture', '禿鷲', '蜃氣沙漠', '繞圈飛、會俯衝。'], ['mirage', '蜃影', '蜃氣沙漠', '分出分身繞著你轉；照妖鏡一照，分身全散。'],
    ['tbird', '雷雀', '鳴雷山等', '繞圈飛，帶著電俯衝下來。'], ['guard', '石像兵', '鳴雷山', '石殼打不動，被雷劈或炸一下才裂開。'], ['ballspark', '雷球', '鳴雷山', '彈來彈去，不時往四周放出電花。'], ['stormlet', '雷雲崽', '鳴雷山等', '飄到你頭頂跟著走，越來越黑就劈一道雷；甩開它、站到雷樁旁，或用芭蕉扇吹散。'],
    ['frog', '毒蛙', '幽影沼澤', '一跳一跳，鼓起肚子就吐毒液。怕淨水。'], ['mud', '泥怪', '幽影沼澤', '被打散會分成兩團小泥怪。怕淨水。'], ['shroom', '毒菇', '幽影沼澤', '菌傘一鼓起來就噴出一圈毒孢子。'], ['leech', '水蛭精', '幽影沼澤等', '躲在毒沼裡，彈出來黏在你身上吸法力、讓你走得慢；旋轉斬或淨瓶甩得掉，沒黏到時攤在岸上最好打。'],
    ['puppet', '木人', '千機城', '直直地走，對齊你就上緊發條衝過來。'], ['xbow', '機關弩', '千機城', '一直轉向，對準你就射出弩箭。'], ['roller', '滾輪', '千機城', '沿著一條線來回滾。'], ['marionette', '提線木偶', '千機城等', '跟你反著走：你靠近它就退。被打時絲線一拉就躲開，逼到牆邊才打得到；乾坤圈打斷絲線就癱在地上。'],
    ['tsoldier', '天兵', '雲海天路', '金盾擋得住正面，要繞到側面或背後打。'], ['cloudbeast', '雲獸', '雲海天路', '化成雲霧時打不到，芭蕉扇一搧就散。'], ['mirrorboy', '捧鏡仙童', '雲海天路等', '捧著銅鏡，正面打來的月牙、火球、冰氣都原路彈回來，刀棍也被擋開；牠會一直轉身面向你，趁轉身的空檔從側面或背後打。'], ['tiangou', '天狗', '雲海天路等', '一發現你就把光吞掉，躲在暗處撲過來咬人；暗處的牠打不到。用長明燈照牠，牠就把光吐出來逃開，這時打得到。']
  ];
  const ICON_POSE = { mole: { under: false }, carp: { state: 'flop', under: false }, leech: { state: 'crawl', under: false }, marionette: { state: 'idle' }, tiangou: { state: 'idle' }, mirrorboy: { dir: 0 }, stormlet: { state: 'drift' }, sandworm: { state: 'bite', st: 0.1, under: false }, turret: { up: true, st: 0.5 }, ghosthand: { state: 'grab', st: 0.2, under: false }, mud: { state: 'walk', up: 1 }, mistghost: { state: 'tired', mist: false, vis: 1 } }; // 平常躲著看不到的，圖鑑裡畫牠現身的樣子
  const iconCache = {}; Object.assign(G.dev, { BESTIARY, ICON_POSE }); // 文件工具用
  function enemyIcon(type) {
    if (iconCache[type]) return iconCache[type];
    const e = spawn({ type, x: 0, y: 0 }); e.t = 0.4; e.flash = 0; Object.assign(e, ICON_POSE[type] || {});
    const im = G.world.icon(Object.assign({}, st, { t: 0.4 }), e); let dark = null;
    if (im) { dark = G.mk(im.width, im.height); const c = dark.getContext('2d'); c.drawImage(im, 0, 0, im.width, im.height); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#2c2a48'; c.fillRect(0, 0, im.width, im.height); dark.hd = im.hd; } // 還沒打倒過：只看得到黑影
    return (iconCache[type] = { im, dark });
  }
  function updateEBook() {
    const b = st.ebook, n = BESTIARY.length;
    if (pressed.left) { b.sel = (b.sel + n - 1) % n; sfx(660, 0.04); } if (pressed.right) { b.sel = (b.sel + 1) % n; sfx(660, 0.04); }
    if (pressed.up) { b.sel = (b.sel + n - 9) % n; sfx(660, 0.04); } if (pressed.down) { b.sel = (b.sel + 9) % n; sfx(660, 0.04); }
    if (pressed.act || pressed.esc) { st.ebook = null; sfx(440, 0.05); }
  }
  function drawEBook() {
    const K = st.flags.kills || {}, got = BESTIARY.filter(([t]) => K[t]).length, total = BESTIARY.reduce((s, [t]) => s + (K[t] || 0), 0), sel = st.ebook.sel;
    bx.fillStyle = 'rgba(8,6,20,0.88)'; bx.fillRect(0, 0, W, H);
    text(`妖怪圖鑑　${got}／${BESTIARY.length}`, 160, 6, { size: 12, align: 'center', color: '#ffe066' });
    text(`共打倒 ${total} 隻`, 10, 9, { size: 8, color: '#c9c9d8' }); text('{act}／{esc} 返回', 312, 9, { size: 8, align: 'right', color: '#c9c9d8' });
    BESTIARY.forEach(([t], i) => {
      const x = 7 + (i % 9) * 34, y = 24 + Math.floor(i / 9) * 26, on = i === sel, seen = K[t] > 0;
      bx.fillStyle = on ? 'rgba(255,210,58,0.22)' : seen ? 'rgba(70,80,130,0.45)' : 'rgba(40,40,70,0.45)'; bx.fillRect(x, y, 32, 24);
      bx.strokeStyle = on ? '#ffd23a' : 'rgba(150,150,200,0.35)'; bx.lineWidth = 1; bx.strokeRect(x + 0.5, y + 0.5, 31, 23);
      const ic = enemyIcon(t), im = ic && (seen ? ic.im : ic.dark);
      if (im) { const w = G.iw(im) / G.K, h = G.ih(im) / G.K, s = Math.min(28 / w, 20 / h, 1.3); bx.imageSmoothingEnabled = false; bx.drawImage(im, x + 16 - w * s / 2, y + 12 - h * s / 2, w * s, h * s); }
    });
    const [t, name, area, desc] = BESTIARY[sel], n = K[t] || 0;
    box(12, 157, 296, 38);
    if (n) {
      text(name, 22, 162, { size: 11, color: '#ffe066' }); text('出沒：' + area, 22 + name.length * 11 + 10, 164, { size: 8, color: '#9ad0ff' });
      text(`打倒 ${n} 隻`, 298, 163, { size: 9, align: 'right', color: '#ffe8a0' });
      if (desc.length <= 30) text(desc, 22, 179, { size: 9, color: '#e6e6f0' }); else wrap(desc, 33).slice(0, 2).forEach((l, i) => text(l, 22, 175 + i * 10, { size: 8, color: '#e6e6f0' })); // 比較長的弱點提示分成兩行、字小一點
    } else { text('？？？', 22, 162, { size: 11, color: '#8f8fa8' }); text('還沒打倒過。打倒一次，圖鑑上就會記下牠的樣子。', 22, 179, { size: 9, color: '#8f8fa8' }); }
  }

  // ───────────── 暫停選單 ─────────────
  const PAUSE = ['繼續遊戲', '道具', '寶物', '地圖', '妖怪圖鑑', '釣魚圖鑑', '設定', '儲存進度', '回到標題'];
  function updatePause() {
    const pz = st.pause, p = st.p;
    if (pz.items) { // 道具頁：上下左右選圖示，選到的道具裝到 X 鍵
      const b = pz.items; for (const k of ['up', 'down', 'left', 'right']) if (pressed[k]) { const s = bagMove(b.sel, k); if (s !== b.sel) { b.sel = s; sfx(660, 0.04); } }
      if (pressed.esc) { pz.items = null; sfx(440, 0.05); }
      else if (pressed.act) { const id = BAG[b.sel]; if (ITEMS[id] && p.items.includes(id)) { p.item = id; sfx(784, 0.08); setTimeout(() => sfx(1047, 0.1), 60); } else sfx(120, 0.08); }
      return;
    }
    if (pz.treasure) { // 寶物畫面：方向鍵移動游標，看每樣寶物的說明
      const tr = pz.treasure, row = tr.sel < TREASURE[0].length ? 0 : 1, n0 = TREASURE[0].length, n1 = TREASURE[1].length;
      if (pressed.left || pressed.right) { const d = pressed.left ? -1 : 1; tr.sel = row ? n0 + (tr.sel - n0 + d + n1) % n1 : (tr.sel + d + n0) % n0; sfx(660, 0.04); }
      if (pressed.up || pressed.down) { tr.sel = row ? Math.min(tr.sel - n0, n0 - 1) : n0 + Math.min(tr.sel, n1 - 1); sfx(660, 0.04); }
      if (pressed.esc || pressed.act) { pz.treasure = null; sfx(440, 0.05); }
      return;
    }
    if (pz.map) { // 地圖畫面：迷宮裡可以用左右切換「迷宮地圖／世界地圖」
      if (dun() && (pressed.left || pressed.right)) { pz.map.world = !pz.map.world; sfx(660, 0.04); }
      const fls = G.maps[st.map].floors; // 多層迷宮：上下換樓層（第 0 層在最上面）
      if (fls && dun() && !pz.map.world && (pressed.up || pressed.down)) { const c = pz.map.fl != null ? pz.map.fl : Math.max(0, floorOf(st.room)), n = Math.max(0, Math.min(fls.length - 1, c + (pressed.up ? -1 : 1))); if (n !== c) { pz.map.fl = n; sfx(660, 0.04); } }
      if (pressed.esc || pressed.act) { pz.map = null; sfx(440, 0.05); }
      return;
    }
    const n = PAUSE.length; if (pressed.up) { pz.sel = (pz.sel + n - 1) % n; pz.msg = null; sfx(660, 0.04); } if (pressed.down) { pz.sel = (pz.sel + 1) % n; pz.msg = null; sfx(660, 0.04); }
    if (pressed.esc) { st.pause = null; return; }
    if (pressed.act) {
      const s = PAUSE[pz.sel];
      if (s === '繼續遊戲') st.pause = null;
      else if (s === '道具') { pz.items = { sel: Math.max(0, BAG.indexOf(p.item)) }; sfx(660, 0.04); }
      else if (s === '寶物') { pz.treasure = { sel: 0 }; sfx(660, 0.04); }
      else if (s === '地圖') { pz.map = { world: !dun() }; sfx(660, 0.04); }
      else if (s === '妖怪圖鑑') { st.ebook = { sel: 0 }; sfx(660, 0.04); }
      else if (s === '釣魚圖鑑') { st.book = true; st.bookPg = 0; }
      else if (s === '設定') { st.cfgUI = { sel: 0 }; sfx(660, 0.04); }
      else if (s === '儲存進度') { if (dun()) { pz.msg = '在此無法存檔！'; sfx(120, 0.1); } else st.slots = { mode: 'save', sel: 0 }; } // 迷宮裡不能存檔（原作規則）
      else { st.pause = null; startFade(() => { st.mode = 'title'; st.menu = 0; }); }
    }
  }

  // ── 寶物畫面（原作規則：另外一個畫面列出所有寶物）──
  // 第一排是主道具（還沒拿到的顯示「？」），第二排是重要物品；右邊是蟠桃、魔王、圖鑑的統計
  const TREASURE = [
    ['bomb', 'pole', 'water', 'fire', 'cloud', 'ice', 'mirror', 'lamp', 'cloak', 'fan', 'flag', 'vase', 'ring'],
    ['token', 'peachbit', 'windpearl', 'wheel', 'poisonpearl', 'jindou', 'rod', 'goldHook']
  ];
  const KEYITEM = {
    token: { name: '土地公令牌', icon: 'token', has: () => st.flags.token, desc: '土地公的令牌。給雲來鎮南邊的石獅看，石獅就會讓出往赤沙河的路。' },
    rod: { name: '竹釣竿', icon: 'itemRod', has: () => st.flags.rod, desc: '老漁翁送的釣竿。面向水邊按 {fish} 拋竿。' },
    goldHook: { name: '金魚鉤', icon: 'itemHook', has: () => st.flags.goldHook, desc: '把所有的魚都釣過一輪，老漁翁送的魚鉤。魚比較好上鉤、線也不容易斷。' },
    windpearl: { name: '定風珠', icon: 'itemPearl', has: () => st.flags.windpearl, desc: '打倒沙蠍女王得到的寶珠。帶在身上，再大的狂風也吹不動你，守門石獸的狂沙也一樣。' },
    wheel: { name: '風火輪', icon: 'itemWheel', has: () => st.flags.wheel, desc: '打倒雷鼓獸得到的寶物，不用裝備：隨時按 {dash} 往前猛衝一段，衝的時候妖怪碰不到你，還會被撞開；熔岩、流沙、毒沼也衝得過去（衝不過牆和水）。' },
    poisonpearl: { name: '避毒珠', icon: 'itemPearlG', has: () => st.flags.poisonpearl, desc: '打倒蟾蜍王得到的寶珠。帶在身上，毒沼、毒水都傷不了你，泡在毒沼裡也照樣走得動。' },
    jindou: { name: '筋斗雲', icon: 'itemJindou', has: () => st.flags.jindou, desc: '打倒木甲將軍得到的一朵金邊白雲。站上雲來鎮北邊的登雲台，一個翻身就能駕雲飛上天外雲宮。' },
  };
  const BOSSES = [['boss_cellar', '青竹妖'], ['boss_palace', '鯰魚大王'], ['boss_lavacave', '火鴉王'], ['boss_icepalace', '霜狼'], ['boss_tomb', '殭屍將軍'], ['boss_sandcity', '沙蠍女王'], ['boss_tower', '雷鼓獸'], ['boss_bogcave', '蟾蜍王'], ['boss_gearworks', '木甲將軍'], ['boss_cloudpalace', '幻天魔君']];
  function treasureInfo(id) {
    const p = st.p;
    if (id[0] === '?') return { has: false, name: '？？？', desc: '還沒有拿到的寶物。聽說打倒更遠地方的魔王就拿得到。' };
    if (ITEMS[id]) { const it = ITEMS[id], has = p.items.includes(id); return { has, icon: it.icon, name: has ? it.name : '？？？', desc: has ? it.desc : '還沒有拿到的寶物。' }; }
    if (id === 'peachbit') { const b = st.flags.pbits || 0; return { has: b > 0, icon: 'peachBit', name: b > 0 ? `蟠桃碎片（${b % 4}／4）` : '？？？', desc: b > 0 ? `野外的寶箱、雜貨鋪、彈弓屋都找得到，全部 12 片。集滿 4 片合成一顆蟠桃，體力上限加一顆心。（已經找到 ${b}／12 片）` : '還沒有拿到的寶物。' }; }
    const k = KEYITEM[id], has = !!k.has(); return { has, icon: k.icon, name: has ? k.name : '？？？', desc: has ? k.desc : '還沒有拿到的寶物。' };
  }
  function drawTreasure() {
    const tr = st.pause.treasure, p = st.p, blink = Math.floor(st.t * 3) % 2;
    box(14, 10, 292, 180);
    text('— 寶物 —', 160, 16, { size: 10, align: 'center', color: '#ffe066' });
    const step = Math.min(33, Math.floor(246 / Math.max(1, TREASURE[0].length - 1))), sz = Math.min(26, step - 2), hf = sz / 2; // 主道具越來越多：格子間距、大小跟著縮小，一排放得下
    const slot = (id, i, x, y) => {
      const info = treasureInfo(id), on = tr.sel === i;
      bx.fillStyle = on ? 'rgba(255,210,58,0.25)' : 'rgba(255,255,255,0.06)'; bx.fillRect(x, y, sz, sz);
      bx.strokeStyle = on && blink ? '#ffe066' : 'rgba(200,200,230,0.35)'; bx.lineWidth = 1; bx.strokeRect(x + 0.5, y + 0.5, sz - 1, sz - 1);
      if (info.has) { const im = spr[info.icon]; pxImg(im, x + hf - G.iw(im) / G.K / 2, y + hf - G.ih(im) / G.K / 2); }
      else text('？', x + hf, y + hf - 6, { size: 10, align: 'center', color: '#6a6a88' });
    };
    text('主道具', 26, 32, { size: 8, color: '#c9c9d8' });
    TREASURE[0].forEach((id, i) => slot(id, i, 26 + i * step, 44));
    text('重要物品', 26, 80, { size: 8, color: '#c9c9d8' });
    TREASURE[1].forEach((id, i) => slot(id, TREASURE[0].length + i, 26 + i * step, 92));
    // 統計
    const peach = Math.max(0, (p.maxHp - 8) / 2), beat = BOSSES.filter(([f]) => st.flags[f]), fish = Object.keys(st.flags.book || {}).length;
    const sx = 26 + TREASURE[1].length * step + 6; // 統計放在重要物品那一排的右邊
    pxImg(spr.peach, sx, 93); text(`蟠桃 ${peach}／12`, sx + 13, 94, { size: 8 });
    text(`魔王 ${beat.length}／10`, sx, 103, { size: 8 }); for (let i = 0; i < beat.length; i += 5) text(beat.slice(i, i + 5).map(b => b[1]).join('、'), sx, 113 + i / 5 * 7, { size: 6, color: '#c9c9d8' }); // 名字排在下面，每行 5 個（10 個剛好兩行）
    text(`魚類圖鑑 ${fish}／${Object.keys(G.fish).length}`, sx + 66, 94, { size: 8 });
    text(`鎮雲珠 ${shardCount()}／9`, sx + 66, 103, { size: 8, color: '#ffe8a0' });
    // 說明
    const sel = tr.sel < TREASURE[0].length ? TREASURE[0][tr.sel] : TREASURE[1][tr.sel - TREASURE[0].length], info = treasureInfo(sel);
    bx.fillStyle = 'rgba(0,0,0,0.25)'; bx.fillRect(22, 126, 276, 48);
    text(info.name, 30, 130, { size: 10, color: info.has ? '#ffe066' : '#8f8fa8' });
    wrap(info.desc, 30).slice(0, 3).forEach((s, i) => text(s, 30, 142 + i * 10.5, { size: 8.5, color: '#e6e6f0' }));
    text('方向鍵選擇　{act}／{esc} 返回', 160, 178, { size: 8, align: 'center', color: '#c9c9d8' });
  }

  // ── 地圖畫面（原作規則：去過的地方會亮起來）──
  // 世界地圖：雲來鎮在中間，10 個區域圍在四周；迷宮地圖：去過的房間會亮，目前所在的房間會閃
  const WORLD = [
    { name: '雲來鎮', x: 160, y: 100, maps: ['hub', 'shop'] },
    { name: '迷霧竹林', x: 216, y: 100, maps: ['forest'], dun: 'cellar', boss: 'boss_cellar' },
    { name: '赤沙河', x: 160, y: 146, maps: ['river'], dun: 'palace', boss: 'boss_palace' },
    { name: '赤焰谷', x: 104, y: 146, maps: ['valley'], dun: 'lavacave', boss: 'boss_lavacave' }, { name: '寒霜嶺', x: 48, y: 146, maps: ['frost'], dun: 'icepalace', boss: 'boss_icepalace' }, { name: '荒墳坡', x: 216, y: 146, maps: ['grave'], dun: 'tomb', boss: 'boss_tomb' },
    { name: '蜃氣沙漠', x: 104, y: 100, maps: ['desert'], dun: 'sandcity', boss: 'boss_sandcity' }, { name: '鳴雷山', x: 216, y: 54, maps: ['mountain'], dun: 'tower', boss: 'boss_tower' }, { name: '幽影沼澤', x: 272, y: 100, maps: ['swamp'], dun: 'bogcave', boss: 'boss_bogcave' },
    { name: '千機城', x: 48, y: 100, maps: ['gearcity'], dun: 'gearworks', boss: 'boss_gearworks' }, { name: '天外雲宮', x: 160, y: 54, maps: ['skyway'], dun: 'cloudpalace', boss: 'boss_cloudpalace' }
  ];
  const ROADS = [[0, 1], [0, 2], [0, 6], [0, 10], [1, 7], [1, 8], [2, 3], [2, 5], [6, 3], [3, 4], [4, 9], [6, 9], [10, 7]];
  function drawWorldMap() {
    const blink = Math.floor(st.t * 3) % 2, here = WORLD.findIndex(r => (r.maps || []).includes(st.map) || r.dun === st.map);
    const lit = r => (r.maps || []).some(m => st.flags['vis_' + m]);
    box(14, 10, 292, 180); text('— 世界地圖 —', 160, 16, { size: 10, align: 'center', color: '#ffe066' });
    for (const [a, b] of ROADS) { const A = WORLD[a], B = WORLD[b], on = lit(A) && lit(B); bx.strokeStyle = on ? 'rgba(232,200,120,0.8)' : 'rgba(140,140,170,0.25)'; bx.lineWidth = on ? 2 : 1; bx.setLineDash(on ? [] : [3, 3]); bx.beginPath(); bx.moveTo(A.x, A.y); bx.lineTo(B.x, B.y); bx.stroke(); }
    bx.setLineDash([]);
    WORLD.forEach((r, i) => {
      const on = lit(r), x = r.x - 25, y = r.y - 11;
      bx.fillStyle = on ? (i === 0 ? '#5a3a20' : '#2e4a3a') : '#24223a'; bx.fillRect(x, y, 50, 22);
      bx.strokeStyle = i === here && blink ? '#ffe066' : on ? '#c8a860' : '#4a4868'; bx.lineWidth = i === here ? 2 : 1; bx.strokeRect(x + 0.5, y + 0.5, 49, 21);
      text(on ? r.name : '？？？', r.x, y + (r.dun && on ? 2 : 6), { size: 8, align: 'center', color: on ? '#fff' : '#6a6a88' });
      if (r.dun && on) { const dv = st.flags['vis_' + r.dun]; text((dv ? G.maps[r.dun].name : '？？？') + (st.flags[r.boss] ? '★' : ''), r.x, y + 12, { size: 7, align: 'center', color: dv ? '#9ad0ff' : '#6a6a88' }); }
    });
    if (here >= 0) { const r = WORLD[here]; bx.fillStyle = blink ? '#ff5a3a' : '#ffe066'; bx.beginPath(); bx.arc(r.x + 22, r.y - 9, 3, 0, Math.PI * 2); bx.fill(); }
    text('★ 已打倒魔王　● 目前位置', 160, 166, { size: 8, align: 'center', color: '#c9c9d8' });
    text(dun() ? '← → 切換迷宮地圖　{act}／{esc} 返回' : '{act}／{esc} 返回', 160, 178, { size: 8, align: 'center', color: '#c9c9d8' });
  }
  // ═════════ 道具頁（照原作）：左邊圖示格＋下方說明，右邊是目前所在地的地圖 ═════════
  // 上面 5×3 格是主道具、下面一排是重要物品；沒拿到的顯示「？」。在迷宮裡，右邊是這座迷宮（目前這一層）的地圖，其他地方是大地圖
  const BAG = TREASURE[0].concat(TREASURE[1]), BN = TREASURE[0].length, MX = 168, MY = 28, MW = 136, MH = 118;
  const bagRect = i => i < BN ? [19 + (i % 5) * 27.2, 28 + Math.floor(i / 5) * 26, 24] : [18.7 + (i - BN) * 17, 108, 15.4];
  function bagMove(s, k) {
    const rows = [], mid = i => bagRect(i)[0] + bagRect(i)[2] / 2; for (let i = 0; i < BN; i += 5) rows.push(BAG.map((_, j) => j).slice(i, Math.min(BN, i + 5))); rows.push(BAG.map((_, j) => j).slice(BN));
    const r = rows.findIndex(a => a.includes(s)), c = rows[r].indexOf(s), n = rows[r].length;
    if (k === 'left') return rows[r][(c + n - 1) % n]; if (k === 'right') return rows[r][(c + 1) % n];
    return rows[(r + (k === 'down' ? 1 : rows.length - 1)) % rows.length].reduce((b, i) => Math.abs(mid(i) - mid(s)) < Math.abs(mid(b) - mid(s)) ? i : b); // 上下：移到位置最近的那一格
  }
  function bagSlot(i, sel) {
    const [x, y, z] = bagRect(i), id = BAG[i], info = treasureInfo(id), own = info.has, key = i >= BN, g = bx.createLinearGradient(0, y, 0, y + z);
    g.addColorStop(0, key ? own ? '#6a5434' : '#2c2638' : own ? '#46529a' : '#282c56'); g.addColorStop(1, key ? own ? '#463420' : '#221e30' : own ? '#2c3370' : '#1e2146');
    bx.fillStyle = 'rgba(6,4,18,0.6)'; bx.fillRect(x - 0.7, y - 0.7, z + 1.4, z + 1.4); bx.fillStyle = g; bx.fillRect(x, y, z, z);
    bx.fillStyle = own ? 'rgba(200,214,255,0.32)' : 'rgba(200,214,255,0.1)'; bx.fillRect(x, y, z, 0.7); bx.fillRect(x, y, 0.7, z); bx.fillStyle = 'rgba(6,4,24,0.45)'; bx.fillRect(x, y + z - 0.7, z, 0.7); bx.fillRect(x + z - 0.7, y, 0.7, z);
    if (!own) { text('？', x + z / 2, y + z / 2 - (key ? 4 : 5), { size: key ? 7 : 9, align: 'center', color: '#5c608c' }); return; }
    const hop = i === sel ? Math.abs(Math.sin(st.t * 4)) * 1.4 : 0; bx.fillStyle = 'rgba(6,4,24,0.4)'; bx.beginPath(); bx.ellipse(x + z / 2, y + z * 0.85, z * 0.27 - hop * 0.5, z * 0.06, 0, 0, 7); bx.fill();
    midImg(spr[info.icon], x + z / 2, y + z / 2 - hop, key ? 1 : 1.5);
    if (id === st.p.item) { bx.fillStyle = '#1a1020'; bx.fillRect(x + z - 7.4, y - 0.4, 7.8, 8); bx.fillStyle = '#ffd23a'; bx.fillRect(x + z - 6.8, y + 0.2, 6.6, 6.8); text('X', x + z - 3.5, y + 0.4, { size: 6, align: 'center', color: '#3a2008', outline: false }); } // 裝備中
  }
  function drawBag() {
    const b = st.pause.items, sel = b.sel, id = BAG[sel], info = treasureInfo(id), it = info.has && ITEMS[id];
    box(8, 7, 304, 186); text('道具', 86, 13, { align: 'center', color: '#ffe066' }); bx.fillStyle = 'rgba(232,196,90,0.3)'; bx.fillRect(160.5, 14, 0.6, 172);
    for (let i = BN; i < 15; i++) { const [x, y, z] = [19 + (i % 5) * 27.2, 28 + Math.floor(i / 5) * 26, 24]; bx.fillStyle = 'rgba(8,8,30,0.4)'; bx.fillRect(x, y, z, z); }
    BAG.forEach((_, i) => bagSlot(i, sel));
    // 游標：四個角框住選到的那一格，滑過去
    const [rx, ry, rz] = bagRect(sel), x = glide(b, 'x', rx), y = glide(b, 'y', ry), z = glide(b, 'z', rz), e = 1.4 + Math.sin(st.t * 6) * 0.5, L = z * 0.3; bx.lineWidth = 1.5; bx.strokeStyle = '#ffe066';
    for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const X = x + p * z + (p ? e : -e), Y = y + q * z + (q ? e : -e); bx.beginPath(); bx.moveTo(X, Y + (q ? -L : L)); bx.lineTo(X, Y); bx.lineTo(X + (p ? -L : L), Y); bx.stroke(); }
    // 說明框：上緣的小三角指著選到的那一格
    const px = Math.max(24, Math.min(149, x + z / 2)), tri = (h, w, y0) => { bx.beginPath(); bx.moveTo(px - w, y0); bx.lineTo(px, y0 - h); bx.lineTo(px + w, y0); bx.fill(); };
    bx.fillStyle = 'rgba(8,6,24,0.82)'; rr(16, 131, 139, 58, 2); bx.fill(); bx.strokeStyle = '#c8a860'; bx.lineWidth = 0.8; bx.stroke(); bx.fillStyle = '#c8a860'; tri(5, 4.4, 131); bx.fillStyle = '#0c0a20'; tri(4, 3.2, 131.6);
    text(info.name, 21, 133.5, { color: info.has ? '#ffe066' : '#8f8fa8' }); if (it) text(it.mp ? `法力 ${it.mp}` : '不耗法力', 150, 135, { size: 7.5, align: 'right', color: it.mp ? '#9ad0ff' : '#c9c9d8' });
    let ln = wrap(info.desc, 16), o = [7.8, 10]; if (ln.length > 4) { ln = wrap(info.desc, 19); o = [6.7, 8.3]; } ln.forEach((l, i) => text(l, 21, 146.5 + i * o[1], { size: o[0], color: '#e6e6f0' })); // 說明長的：字小一點、五行
    if (dun()) drawDungeonMap(true); else miniWorld();
    text((it ? id === st.p.item ? '裝備中　' : '{act} 裝備到 {magic} 鍵　' : '') + '{esc} 返回', 236, 177, { size: 8, align: 'center', color: '#c9c9d8' });
  }
  function mapFrame(title) {
    text(title, 236, 13, { size: title.length > 9 ? 9 : 10, align: 'center', color: '#ffe066' });
    bx.fillStyle = '#0a0a20'; bx.fillRect(MX - 3.5, MY - 3.5, MW + 7, MH + 7); bx.strokeStyle = '#8a92b8'; bx.lineWidth = 1; bx.strokeRect(MX - 3, MY - 3, MW + 6, MH + 6); bx.strokeStyle = '#4a5080'; bx.lineWidth = 0.6; bx.strokeRect(MX - 1.4, MY - 1.4, MW + 2.8, MH + 2.8);
    const g = bx.createLinearGradient(0, MY, 0, MY + MH); g.addColorStop(0, '#10143c'); g.addColorStop(1, '#0c0e2c'); bx.fillStyle = g; bx.fillRect(MX, MY, MW, MH); bx.fillStyle = 'rgba(120,140,220,0.07)'; for (let x = 8; x < MW; x += 8) bx.fillRect(MX + x, MY, 0.4, MH); for (let y = 8; y < MH; y += 8) bx.fillRect(MX, MY + y, MW, 0.4);
  }
  function mapHead(x, y, s) { const im = G.paint.relight(spr.hero[st.p.hero][0][0]), f = im.height / G.ih(im), w = G.iw(im), h = Math.min(G.ih(im), 27); s = (s || 1) * 0.42; bx.imageSmoothingEnabled = false; bx.save(); bx.beginPath(); bx.rect(x - w, y - h * s, w * 2, h * s); bx.clip(); bx.drawImage(im, x - w * s / 2, y - h * s, w * s, im.height / f * s); bx.restore(); } // 地圖上的主角：只畫頭
  // 大地圖：每一區一張小風景，去過的才亮
  const VIEW = ['#1c4438 #5e823c #d0c45c #c03a30 #ffc860', '#0e2a30 #1e5a4c #4e8c5a #a8c890 #eef4d0', '#3a1c2c #8a3c34 #d07840 #4a90a0 #f0b468', '#160e1e #46323e #a82410 #f0540c #ffd060', '#28305e #4c6ca8 #8cb8d8 #d8ecf0 #ffe0c8', '#0e1424 #26344e #4a5c74 #3ad8b0 #c8ffe8', '#4a2c30 #a86c3c #e0ac5c #3a9a98 #f8e0a0', '#1a1c3c #3e4470 #7a7cb0 #f0e060 #b8c0e8', '#141e1c #34503a #6a7a40 #a060c0 #b8c89a', '#241c18 #5a4632 #a08050 #e0a03a #e0c89a', '#7a90cc #b8ccf0 #f0f6ff #f0c860 #ffe4d0'], viewIm = {};
  function viewOf(i) {
    if (viewIm[i]) return viewIm[i]; const c = G.mk(46, 32), g = c.getContext('2d'), K = VIEW[i].split(' '), n = (x, s) => G.vnoise(x / 9, s, 3) * 9, sky = g.createLinearGradient(0, 0, 0, 20); sky.addColorStop(0, K[4]); sky.addColorStop(1, K[2]); g.fillStyle = sky; g.fillRect(0, 0, 46, 32);
    const px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); }; px(33, 5, 5, 5, '#fffae2'); px(34, 4, 3, 7, '#fffae2');
    for (let x = 0; x < 46; x++) { const a = 10 + n(x, 1) | 0, b = 16 + n(x, 5) * 0.7 | 0, d = 23 + n(x, 9) * 0.5 | 0; px(x, a, 1, 32, K[2]); g.globalAlpha = 0.6; px(x, a, 1, 32, K[1]); g.globalAlpha = 1; px(x, b, 1, 32, K[1]); px(x, d, 1, 32, K[0]); for (let y = 26; y < 32; y++) if (G.hash2(x >> 1, y >> 1, 4) > 0.86) px(x, y, 1, 1, K[3]); }
    return viewIm[i] = c;
  }
  function miniWorld() {
    mapFrame('大地圖'); const here = WORLD.findIndex(r => r.maps.includes(st.map) || r.dun === st.map), lit = r => r.maps.some(m => st.flags['vis_' + m]), at = r => [MX + 14.6 + (r.x - 48) / 56 * 26.7, MY + 20 + (r.y - 54) / 46 * 36.5];
    for (const [a, b] of ROADS) { const on = lit(WORLD[a]) && lit(WORLD[b]); bx.strokeStyle = on ? '#e8c878' : 'rgba(150,154,200,0.28)'; bx.lineWidth = on ? 1.6 : 0.8; bx.setLineDash(on ? [] : [2, 2]); bx.beginPath(); bx.moveTo(...at(WORLD[a])); bx.lineTo(...at(WORLD[b])); bx.stroke(); } bx.setLineDash([]);
    WORLD.forEach((r, i) => {
      const [x, y] = at(r), w = 23, h = 16, me = i === here;
      if (!lit(r)) { bx.fillStyle = '#1c1c3c'; bx.fillRect(x - w / 2, y - h / 2, w, h); bx.strokeStyle = '#3e4068'; bx.lineWidth = 0.7; bx.strokeRect(x - w / 2, y - h / 2, w, h); text('？', x, y - 4.4, { size: 8, align: 'center', color: '#5c608c' }); return; }
      bx.imageSmoothingEnabled = false; bx.drawImage(viewOf(i), x - w / 2, y - h / 2, w, h); bx.strokeStyle = me ? (Math.sin(st.t * 6) > 0 ? '#fff2a0' : '#ffc23a') : '#c8a860'; bx.lineWidth = me ? 1.5 : 0.8; bx.strokeRect(x - w / 2, y - h / 2, w, h);
      text(r.name, x, y + 9, { size: 6.2, align: 'center', color: me ? '#ffe066' : '#fff' }); if (st.flags[r.boss]) text('★', x + 8.4, y - 11, { size: 6.5, align: 'center', color: '#ffd23a' });
    });
    if (here >= 0) { const [x, y] = at(WORLD[here]); bx.fillStyle = 'rgba(6,4,24,0.5)'; bx.beginPath(); bx.ellipse(x, y + 5, 4, 1.2, 0, 0, 7); bx.fill(); mapHead(x, y + 5 - Math.abs(Math.sin(st.t * 3.4)) * 2); }
    text('★ 已打倒魔王', 236, 156, { size: 7.5, align: 'center', color: '#c9c9d8' });
  }
  // mini：道具頁右邊的小地圖（只看目前這一層）；沒有 mini 就是選單「地圖」的整頁
  function drawDungeonMap(mini) {
    // 多層迷宮：一次畫一層（↑↓ 換層），左邊一排樓層標籤；沒有 floors 的迷宮整張畫
    const d = G.maps[st.map], fls = d.floors, fi = fls ? Math.max(0, Math.min(fls.length - 1, !mini && st.pause.map.fl != null ? st.pause.map.fl : floorOf(st.room))) : -1, F = fls && fls[fi];
    const X0 = F ? F.x : 0, Y0 = F ? F.y : 0, cols = F ? F.w : d.w / RW, rows = F ? F.h : d.h / RH;
    const top = mini && !st.flags['dmap_' + st.map] ? 25 : 0, side = mini && fls ? 16 : 0; // 小地圖：上面留一條給「還沒拿到地圖」，左邊留一排樓層
    const cw = mini ? Math.min(33, (MW - 4 - side) / cols) : cols > 6 ? 40 : cols > 5 ? 46 : 52, ch = mini ? Math.min(27, (MH - 4 - top) / rows) : rows > 4 ? 25 : rows > 3 ? 24 : 30;
    const ox = mini ? MX + side + (MW - side - cw * cols) / 2 : 160 + (fls ? 14 : 0) - cols * cw / 2, oy = mini ? MY + top + (MH - top - ch * rows) / 2 : (rows > 4 ? 92 : rows > 3 ? 96 : 104) - rows * ch / 2, blink = Math.floor(st.t * 3) % 2;
    const pad = mini ? cw < 22 ? 1.6 : 2.4 : ch < 26 ? 3 : 4, tz = mini ? Math.min(1, cw / 26) : 1; // 房間方格離格子邊的距離（格子小的時候縮一點，方格才不會太扁）
    const hasMap = st.flags['dmap_' + st.map], hasCmp = st.flags['cmp_' + st.map];
    const seen = (rx, ry) => st.flags['rm_' + st.map + '_' + rx + ',' + ry], known = (rx, ry) => seen(rx, ry) || hasMap; // 有地圖：沒去過的房間也畫出來
    const isRoom = (rx, ry) => { for (let y = 2; y <= 10; y++) for (let x = 1; x <= 18; x++) if (d.base[ry * RH + y][rx * RW + x] !== 'w') return true; return false; }; // 迷宮不一定排滿：空著的格子不畫
    const inRoomAt = (rx, ry) => e => Math.floor(e.x / RW) === rx && Math.floor(e.y / RH) === ry;
    const gearRing = pts => (d.gears || []).findIndex(g => [...(g.on || []), ...(g.off || [])].some(q => pts.some(p => p[0] === q[0] && p[1] === q[1]))); // 齒輪閘門屬於哪一環
    const doorCol = (cs, pts) => (cs.includes('?') || cs.includes('/')) ? (gearRing(pts || []) ? (cs.includes('/') ? '#5aa8ff' : '#2a4670') : (cs.includes('/') ? '#ff6a50' : '#70302a')) : cs.includes('N') ? '#d8402e' : cs.includes('n') ? '#e8b830' : cs.includes('v') ? '#a89a80' : cs.includes('z') ? '#b8743a' : '#7a8ab0'; // 通道的顏色：魔王門紅、小鑰匙門黃、裂石灰褐、木柵褐
    const chestLeft = (rx, ry) => d.ents.some(e => e.type === 'chest' && inRoomAt(rx, ry)(e) && !st.flags[e.id]);
    if (mini) {
      mapFrame(F ? `${d.name}　${F.name}` : d.name);
      if (!hasMap) { bx.fillStyle = 'rgba(10,8,28,0.72)'; bx.fillRect(MX, MY, MW, 24); bx.fillStyle = 'rgba(232,196,90,0.35)'; bx.fillRect(MX, MY + 24, MW, 0.5); bx.save(); bx.globalAlpha *= 0.55; midImg(spr.dmap, MX + 14, MY + 12, 1.5); bx.restore(); text('？', MX + 14, MY + 6.4, { size: 9, align: 'center', color: '#ffe066' }); text('還沒拿到這裡的地圖', MX + 27, MY + 3.4, { size: 8, color: '#ffe8a0' }); text('只看得到走過的房間', MX + 27, MY + 13.6, { size: 7, color: '#a8acc8' }); }
      if (fls) fls.forEach((f, i) => { const y = MY + top + (MH - top) / 2 - fls.length * 6.5 + i * 13, on = i === fi; bx.fillStyle = on ? '#3a5a90' : '#24223a'; bx.fillRect(MX + 2, y, 13, 11); bx.strokeStyle = on ? '#ffe066' : '#4a4868'; bx.lineWidth = 0.7; bx.strokeRect(MX + 2, y, 13, 11); text((f.tag || f.name).slice(0, 3), MX + 8.5, y + 2, { size: (f.tag || f.name).length > 2 ? 4.2 : 5.6, align: 'center', color: on ? '#fff' : '#9a9ab8' }); }); // 樓層：主角在的那層亮
    } else { box(14, 10, 292, 180); text(F ? `— ${d.name}　${F.name} —` : `— ${d.name} —`, 160, 16, { size: 10, align: 'center', color: '#ffe066' }); }
    if (fls && !mini) fls.forEach((f, i) => { // 樓層標籤：目前看的這層亮起來；● 主角在這層；◆ 羅盤：這層還有沒開的寶箱
      const y = 96 - fls.length * 8 + i * 16, on = i === fi, here = i === floorOf(st.room);
      let left = false; if (hasCmp) for (let ry = f.y; ry < f.y + f.h; ry++) for (let rx = f.x; rx < f.x + f.w; rx++) if (chestLeft(rx, ry)) left = true;
      bx.fillStyle = on ? '#3a5a90' : '#24223a'; bx.fillRect(22, y, 30, 13); bx.strokeStyle = on ? '#ffe066' : '#4a4868'; bx.lineWidth = 1; bx.strokeRect(22.5, y + 0.5, 29, 12);
      text(f.tag || f.name, 37, y + 2, { size: 8, align: 'center', color: on ? '#fff' : '#9a9ab8' });
      if (here) { bx.fillStyle = blink ? '#ffe066' : '#ff5a3a'; bx.beginPath(); bx.arc(56, y + 6.5, 2.5, 0, Math.PI * 2); bx.fill(); }
      if (left) text('◆', 18, y + 2, { size: 7, align: 'center', color: '#e8b830' });
    });
    for (let ly = 0; ly < rows; ly++) for (let lx = 0; lx < cols; lx++) {
      const rx = X0 + lx, ry = Y0 + ly, x = ox + lx * cw, y = oy + ly * ch;
      // 通道：右邊和下面（任一邊的房間去過才畫）
      if (lx < cols - 1 && (known(rx, ry) || known(rx + 1, ry)) && d.base[ry * RH + 6][rx * RW + 19] !== 'w') { bx.fillStyle = doorCol([st.grid[ry * RH + 6][rx * RW + 19], st.grid[ry * RH + 6][rx * RW + 20]], [[rx * RW + 19, ry * RH + 6], [rx * RW + 20, ry * RH + 6]]); mini ? bx.fillRect(x + cw - pad - 1, y + ch / 2 - 2, pad * 2 + 2, 4) : bx.fillRect(x + cw - pad - 4, y + ch / 2 - 3, pad * 2 + 4, 6); }
      if (ly < rows - 1 && (known(rx, ry) || known(rx, ry + 1)) && d.base[ry * RH + 11][rx * RW + 9] !== 'w') { bx.fillStyle = doorCol([11, 12, 13].map(k => st.grid[ry * RH + k][rx * RW + 9])); mini ? bx.fillRect(x + cw / 2 - 2.6, y + ch - pad - 1, 5.2, pad * 2 + 2) : bx.fillRect(x + cw / 2 - 4, y + ch - pad - 4, 8, pad * 2 + 4); }
    }
    // 登雲台的航線（天外雲宮的島和島之間）：虛線（兩頭任一間去過才畫）
    bx.save(); bx.setLineDash([2, 3]); bx.strokeStyle = '#d8e4ff'; bx.lineWidth = mini ? 1 : 1.5;
    for (const e of d.ents) if (e.type === 'cloudpad' && e.warp) {
      const a = [Math.floor(e.x / RW), Math.floor(e.y / RH)], b = [Math.floor(e.warp[0] / RW), Math.floor(e.warp[1] / RH)];
      if (!known(a[0], a[1]) && !known(b[0], b[1])) continue;
      const c = ([rx, ry]) => [ox + (rx - X0) * cw + cw / 2, oy + (ry - Y0) * ch + ch / 2];
      bx.beginPath(); bx.moveTo(...c(a)); bx.lineTo(...c(b)); bx.stroke();
    }
    bx.restore();
    for (let ly = 0; ly < rows; ly++) for (let lx = 0; lx < cols; lx++) {
      const rx = X0 + lx, ry = Y0 + ly; if (!isRoom(rx, ry)) continue;
      const x = ox + lx * cw, y = oy + ly * ch, s = seen(rx, ry), cur = st.room && st.room.rx === rx && st.room.ry === ry;
      const kn = known(rx, ry);
      if (mini) {
        if (!kn && !hasCmp) continue; // 沒有地圖也沒有羅盤：沒走過的房間不畫
        if (kn) { const X = x + pad, Y = y + pad, w = cw - pad * 2, h = ch - pad * 2, q = bx.createLinearGradient(0, Y, 0, Y + h); q.addColorStop(0, cur ? '#7a9ae8' : s ? '#4a70b4' : '#2c3860'); q.addColorStop(1, cur ? '#4a68b8' : s ? '#304e88' : '#222c4e'); bx.fillStyle = q; bx.fillRect(X, Y, w, h); bx.strokeStyle = cur ? (blink ? '#fff2a0' : '#ffc23a') : s ? '#a8c0f0' : '#5a6a9a'; bx.lineWidth = cur ? 1.3 : 0.8; if (!hasMap && !cur) bx.setLineDash([2, 1.4]); bx.strokeRect(X, Y, w, h); bx.setLineDash([]); }
      } else { bx.fillStyle = s ? (cur && blink ? '#6a8ad0' : '#3a5a90') : kn ? '#2a3552' : 'rgba(60,60,90,0.35)'; bx.fillRect(x + pad, y + pad, cw - pad * 2, ch - pad * 2);
      bx.strokeStyle = s ? '#a8c0f0' : kn ? '#6a7aa8' : 'rgba(120,120,160,0.3)'; bx.lineWidth = 1; bx.strokeRect(x + pad + 0.5, y + pad + 0.5, cw - pad * 2 - 1, ch - pad * 2 - 1); }
      const ly9 = y + ch / 2 - 5.5 * tz; // 王／封／★ 這類字放在方格正中間
      const inRoom = inRoomAt(rx, ry), bossHere = d.ents.some(e => e.type === 'boss' && !e.guard && inRoom(e));
      if (hasCmp && chestLeft(rx, ry)) { const u = mini ? 2 + 0.6 * tz : 3.2, cx = x + pad + (mini ? u + 0.9 : 6.5), cy = y + ch - pad - (mini ? u + 1 : 6.5); bx.fillStyle = blink ? '#ffe066' : '#e8b830'; bx.beginPath(); bx.moveTo(cx, cy - u - 0.3); bx.lineTo(cx + u, cy); bx.lineTo(cx, cy + u + 0.3); bx.lineTo(cx - u, cy); bx.closePath(); bx.fill(); } // 羅盤：還沒打開的寶箱
      if (mini && cur) { mapHead(x + cw / 2, y + ch - pad - 0.6 - Math.abs(Math.sin(st.t * 3.4)) * 1.4, Math.min(1, tz + 0.1)); continue; } // 主角在的房間：畫頭像
      if (!kn) { if (hasCmp && bossHere) text(st.flags['boss_' + st.map] ? '★' : '王', x + cw / 2, ly9, { size: 9 * tz, align: 'center', color: '#ff8a7a' }); continue; } // 羅盤：魔王房
      if (bossHere) text(st.flags['boss_' + st.map] ? '★' : '王', x + cw / 2, ly9, { size: 9 * tz, align: 'center', color: '#ff8a7a' });
      else if (d.ents.some(e => e.guard && inRoom(e))) { const g = d.ents.find(e => e.guard && inRoom(e)); text(st.flags[g.guard] ? '★' : '封', x + cw / 2, ly9, { size: 9 * tz, align: 'center', color: '#e8a8ff' }); } // 封印守衛的房間
      else if (d.exits.some(e => inRoom(e))) text('出口', x + cw / 2, ly9 + 1.5 * tz, { size: 7 * tz, align: 'center', color: '#e6e6f0' });
      // 樓梯：▲ 往上、▼ 往下（看樓梯格是 u 還是 S）
      const ups = [], downs = []; for (const sr of d.stairs || []) for (const [sx, sy] of [[sr[0], sr[1]], [sr[2], sr[3]]]) if (inRoom({ x: sx, y: sy })) (d.base[sy][sx] === 'u' ? ups : downs).push(1);
      if (ups.length || downs.length) text((ups.length ? '▲' : '') + (downs.length ? '▼' : ''), x + cw - pad - (mini ? 5 * tz : 8.5), y + ch - pad - (mini ? 7 * tz : 11), { size: mini ? 5.5 * tz : 7, align: 'center', color: '#c8e0ff' });
      if (cur) { bx.fillStyle = blink ? '#ffe066' : '#ff5a3a'; bx.beginPath(); bx.arc(x + cw - pad - 5.5, y + pad + 5.5, 3, 0, Math.PI * 2); bx.fill(); }
    }
    if (mini) { // 鑰匙、大鑰匙、地圖、羅盤：有的亮、沒有的暗
      const kn = st.flags['keys_' + st.map] || 0; [['key', kn], ['bigkey', st.flags['bk_' + st.map]], ['dmap', hasMap], ['compass', hasCmp]].forEach(([n, on], i) => { const x = 184 + i * 34; bx.save(); bx.globalAlpha *= on ? 1 : 0.28; midImg(spr[n], x, 162, 1.2); bx.restore(); if (!i) text('×' + kn, x + 6, 157, { size: 8 }); });
      return;
    }
    const low = oy + rows * ch - pad > 146; // 地圖排到很下面（5 排）：◆ 的說明併進下面那行，不然會壓到最下面一排房間
    if (hasCmp && !low) text('◆ 還沒打開的寶箱', 160, 152, { size: 7, align: 'center', color: '#e8b830' });
    text((hasCmp && low ? '◆ 沒開的寶箱　' : '') + `小鑰匙 ×${st.flags['keys_' + st.map] || 0}　大鑰匙 ${st.flags['bk_' + st.map] ? '✔' : '—'}　地圖 ${hasMap ? '✔' : '—'}　羅盤 ${hasCmp ? '✔' : '—'}`, 160, 164, { size: 8, align: 'center', color: '#e6e6f0' });
    text(fls ? '↑ ↓ 換樓層　← → 世界地圖　{act}／{esc} 返回' : '← → 切換世界地圖　{act}／{esc} 返回', 160, 178, { size: 8, align: 'center', color: '#c9c9d8' });
  }
  function drawPause() {
    const pz = st.pause, p = st.p;
    bx.fillStyle = 'rgba(8,6,20,0.6)'; bx.fillRect(0, 0, W, H);
    if (pz.treasure || pz.map) texts.length = 0; // 全畫面的寶物／地圖：HUD 的文字不要透出來
    if (pz.items) texts.length = 0;
    const o = pz.treasure || pz.map || pz.items; if (o) return popUI(since(o, 0.16), 160, 100, 0, () => pz.treasure ? drawTreasure() : pz.items ? drawBag() : pz.map.world ? drawWorldMap() : drawDungeonMap());
    popUI(since(pz, 0.16), 160, 101, 0, () => {
    box(100, 22, 120, 158);
    text('— 暫停 —', 160, 29, { size: 10, align: 'center', color: '#ffe066' });
    pickBar(105, 43.6 + glide(pz, 'bar', pz.sel) * 14.5, 110, 14);
    PAUSE.forEach((s, i) => { const on = pz.sel === i; if (on) text('▶', 120 + Math.sin(st.t * 5) * 0.9, 45 + i * 14.5, { color: '#ffe066' }); text(s, 132, 45 + i * 14.5, { size: 10, color: on ? '#ffe066' : '#fff' }); });
    if (pz.msg) text(pz.msg, 160, 182, { size: 10, align: 'center', color: '#ff9a8a' });
    });
  }

  // ───────────── 設定畫面（暫停選單和標題畫面都進得來） ─────────────
  // 第一頁：音樂音量、音效音量（0～10 格，0 就是關）、畫面震動、改按鍵；第二頁：改按鍵（兩欄，選一個動作後按想要的新鍵）
  const menuOpen = () => st.mode === 'title' || st.mode === 'select' || !!(st.pause || st.slots || st.book || st.ebook || st.cfgUI || st.list);
  const CFG_ROWS = ['音樂音量', '音效音量', '畫面震動', '自動存檔', '改按鍵', '返回'];
  function updateCfg() {
    const c = st.cfgUI;
    if (c.keys) return updateKeyCfg(c.keys);
    const n = CFG_ROWS.length;
    if (pressed.up) { c.sel = (c.sel + n - 1) % n; sfx(660, 0.04); } if (pressed.down) { c.sel = (c.sel + 1) % n; sfx(660, 0.04); }
    const d = pressed.left ? -1 : pressed.right ? 1 : 0, row = CFG_ROWS[c.sel];
    if (d && row === '音樂音量') { CFG.bgm = Math.max(0, Math.min(10, CFG.bgm + d)); saveCfg(); }
    if (d && row === '音效音量') { CFG.sfx = Math.max(0, Math.min(10, CFG.sfx + d)); saveCfg(); sfx(784, 0.08); } // 調的時候發一聲，聽聽看多大聲
    if ((d || pressed.act) && row === '畫面震動') { CFG.shake = !CFG.shake; saveCfg(); sfx(660, 0.04); if (CFG.shake) st.quake = 0.25; } // 打開時震一下給你看
    if ((d || pressed.act) && row === '自動存檔') { CFG.autosave = !CFG.autosave; saveCfg(); sfx(660, 0.04); }
    if (pressed.act && row === '改按鍵') { c.keys = { sel: 0 }; sfx(660, 0.04); }
    if (pressed.esc || (pressed.act && row === '返回')) { st.cfgUI = null; sfx(440, 0.05); }
  }
  function updateKeyCfg(k) {
    if (k.wait) return; // 等玩家按新的鍵（keydown 會直接交給 keyWait）
    const n = ACTS.length + 2, col = k.sel < 7 ? 0 : 1;
    if (pressed.up) { k.sel = col * 7 + (k.sel - col * 7 + 6) % 7; k.msg = null; sfx(660, 0.04); }
    if (pressed.down) { k.sel = col * 7 + (k.sel - col * 7 + 1) % 7; k.msg = null; sfx(660, 0.04); }
    if (pressed.left || pressed.right) { k.sel = (k.sel + 7) % n; k.msg = null; sfx(660, 0.04); }
    if (pressed.esc) { st.cfgUI.keys = null; sfx(440, 0.05); return; }
    if (!pressed.act) return;
    if (k.sel === n - 1) { st.cfgUI.keys = null; sfx(440, 0.05); return; }
    if (k.sel === n - 2) { CFG.keys = Object.assign({}, DEF_KEYS); buildKeys(); saveCfg(); k.msg = '已經恢復成預設的按鍵。'; sfx(784, 0.08); return; }
    const [a, label] = ACTS[k.sel]; k.wait = true; k.msg = null; sfx(660, 0.04);
    keyWait = code => {
      k.wait = false;
      if (code === 'Escape') { k.msg = '取消了，按鍵沒有改。'; sfx(440, 0.05); return; }
      if (FIXED[code]) { k.msg = '方向鍵、Enter、Esc 是固定的，不能指定。'; sfx(120, 0.1); return; }
      const b = bindKey(a, code), bl = b && ACTS.find(x => x[0] === b)[1];
      k.msg = b ? `「${label}」改成 ${keyName(code)}，「${bl}」換成 ${keyName(CFG.keys[b])}。` : `「${label}」改成 ${keyName(code)}。`; sfx(784, 0.08);
    };
  }
  function drawCfg() {
    const c = st.cfgUI;
    bx.fillStyle = 'rgba(8,6,20,0.78)'; bx.fillRect(0, 0, W, H);
    if (c.keys) return drawKeyCfg(c.keys);
    box(64, 28, 192, 146);
    text('— 設定 —', 160, 35, { size: 10, align: 'center', color: '#ffe066' });
    CFG_ROWS.forEach((r, i) => {
      const y = 55 + i * 19, on = c.sel === i;
      if (on) { bx.fillStyle = 'rgba(255,210,58,0.16)'; bx.fillRect(74, y - 3, 172, 16); }
      text((on ? '▶ ' : '　') + r, 78, y, { size: 10, color: on ? '#ffe066' : '#fff' });
      if (i < 2) { // 音量條：10 格
        const v = i ? CFG.sfx : CFG.bgm;
        for (let j = 0; j < 10; j++) { bx.fillStyle = j < v ? (on ? '#ffd23a' : '#e8e8f0') : 'rgba(255,255,255,0.18)'; bx.fillRect(148 + j * 7, y + 2, 5, 7); }
        text(v ? String(v) : '關', 240, y, { size: 9, align: 'right', color: on ? '#ffe066' : '#c9c9d8' });
      }
      if (i === 2 || i === 3) text((i === 2 ? CFG.shake : CFG.autosave) ? '◀ 開 ▶' : '◀ 關 ▶', 238, y, { size: 10, align: 'right', color: on ? '#ffe066' : '#c9c9d8' });
      if (i === 4) text('▶', 238, y, { size: 10, align: 'right', color: on ? '#ffe066' : '#c9c9d8' });
    });
    text(CFG_ROWS[c.sel] === '自動存檔' ? '走到別張地圖時，自動存到這次遊戲用的那格（迷宮裡不存）' : '↑↓ 選擇　←→ 調整　{act} 確定　{esc} 返回', 160, 180, { size: 8, align: 'center', color: '#c9c9d8' });
  }
  function drawKeyCfg(k) {
    box(12, 10, 296, 182);
    text('— 改按鍵 —', 160, 16, { size: 10, align: 'center', color: '#ffe066' });
    const rows = ACTS.map(([a, l]) => [l, a]).concat([['恢復預設', null], ['返回', null]]);
    rows.forEach(([l, a], i) => {
      const x0 = i < 7 ? 22 : 166, y = 34 + (i % 7) * 16, on = k.sel === i;
      if (on) { bx.fillStyle = 'rgba(255,210,58,0.16)'; bx.fillRect(x0 - 4, y - 3, 136, 15); }
      text((on ? '▶ ' : '　') + l, x0, y, { size: 9, color: on ? '#ffe066' : '#fff' });
      if (!a) return;
      const fx = Object.keys(FIXED).find(c => FIXED[c] === a), cur = CFG.keys[a];
      const v = on && k.wait ? (Math.floor(st.t * 3) % 2 ? '請按新的鍵…' : '') : keyName(cur) + (fx && fx !== cur ? '／' + keyName(fx) : '');
      text(v, x0 + 128, y, { size: 9, align: 'right', color: on && k.wait ? '#8dff9a' : cur ? '#c9e8ff' : '#ff9a8a' });
    });
    text('手把：A 攻擊　B 道具（選單裡是返回）　X 衝刺　Y 釣魚　LB／RB 紅／藍葫蘆　Start 暫停', 160, 152, { size: 7, align: 'center', color: '#a8a8c0' });
    text(k.wait ? '按下要用的鍵（Esc 取消）' : k.msg || '方向鍵選擇　{act} 修改　{esc} 返回', 160, 166, { size: 8, align: 'center', color: k.wait ? '#8dff9a' : k.msg ? '#ffe066' : '#c9c9d8' });
    text('方向鍵、Enter、Esc 是固定的，改了別的鍵也一直能用', 160, 178, { size: 7, align: 'center', color: '#8f8fa8' });
  }

  // ───────────── 標題與選角 ─────────────
  const MENU = ['開始新遊戲', '取回舊進度', '設定', '操作說明'];
  function updateTitle() {
    if (st.help) { if (pressed.act || pressed.esc) st.help = false; return; }
    const n = MENU.length; if (pressed.up) { st.menu = (st.menu + n - 1) % n; sfx(660, 0.04); } if (pressed.down) { st.menu = (st.menu + 1) % n; sfx(660, 0.04); }
    if (pressed.act) { sfx(784, 0.08); if (st.menu === 0) st.mode = 'select'; else if (st.menu === 1) st.slots = { mode: 'load', sel: 0 }; else if (st.menu === 2) st.cfgUI = { sel: 0 }; else st.help = true; }
  }
  // 標題和選角畫面的背景：雲來鎮廣場一帶，鏡頭緩緩平移
  function sceneState(cx, cy) {
    const d = G.maps.hub;
    return { map: 'hub', grid: d.base, mw: d.w, mh: d.h, ents: [], cam: { x: cx, y: cy }, t: st.t, p: null };
  }
  // 主角的大圖（像素圖放大 k 倍；x、y 是腳底中心）
  function bigHero(h, dir, f, x, y, k) { bx.imageSmoothingEnabled = false; const im = G.paint.relight(f < 0 ? G.heroMove(h, dir, 'idle', Math.floor(st.t * 8) % 32).im : spr.hero[h][dir][f]), [ax, ay] = spr.heroAnchor, s = k / G.K; bx.drawImage(im, x - ax * s, y - ay * s, G.iw(im) * s, G.ih(im) * s); }
  function drawTitle() {
    present(G.world.draw(sceneState(170 + Math.sin(st.t * 0.15) * 30, 120 + Math.cos(st.t * 0.11) * 12)));
    const g = bx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(8,6,30,0.62)'); g.addColorStop(0.45, 'rgba(8,6,30,0.12)'); g.addColorStop(1, 'rgba(8,6,30,0.5)');
    bx.fillStyle = g; bx.fillRect(0, 0, W, H);
    const f = Math.floor(st.t * 5) % 4;
    bigHero(0, 3, f, 62, 150, 2.5); bigHero(1, 2, f, 258, 150, 2.5);
    text('雲來奇譚', 160, 22, { size: 30, align: 'center', color: '#ffe066' });
    text('悟空與龍女的小冒險', 160, 60, { size: 10, align: 'center', color: '#ffd0dc' });
    if (st.help) {
      box(40, 68, 240, 118);
      [`方向鍵／${['up', 'left', 'down', 'right'].map(kn).join('')}：移動（可斜走）`, '{act}：攻擊、對話（按住集氣、放開旋轉斬）', '{magic}：使用上方中間框裡的道具（有的會耗法力）', '{dash}：風火輪衝刺（拿到風火輪之後）', '{red}／{green}：喝紅／藍葫蘆（體力／法力補滿）', '{bgm}：音樂開關　{fish}：釣魚（面向水邊）', '{esc}：暫停選單（道具、地圖、圖鑑、設定、儲存）', '手把：A 攻擊　B 道具　X 衝刺　Y 釣魚　LB／RB 紅／藍葫蘆'].forEach((s, i) => text(s, 50, 72 + i * 12, { size: i === 7 ? 8 : 10 }));
      text('按 {act} 返回　按鍵可以在「設定」裡改', 160, 172, { size: 9, align: 'center', color: '#c9c9d8' });
    } else {
      box(104, 90, 112, 84);
      MENU.forEach((s, i) => text((st.menu === i ? '▶ ' : '　') + s, 116, 99 + i * 18, { size: 11, color: st.menu === i ? '#ffe066' : '#fff' }));
      text('方向鍵選擇　{act} 確定', 160, 182, { size: 9, align: 'center', color: '#c9c9d8' });
    }
  }
  function updateSelect() {
    if (pressed.left || pressed.right) { st.heroSel ^= 1; sfx(660, 0.04); }
    if (pressed.esc) st.mode = 'title';
    if (pressed.act) { sfx(784, 0.1); startFade(() => { st.flags = {}; st.slotI = null; st.asFull = false; st.p = newPlayer(st.heroSel); st.mode = 'intro'; st.intro = { t: 0 }; }); }
  }
  function drawSelect() {
    present(G.world.draw(sceneState(160, 150)));
    bx.fillStyle = 'rgba(10,8,30,0.6)'; bx.fillRect(0, 0, W, H);
    text('請選擇主角上場', 160, 16, { size: 14, align: 'center', color: '#ffe066' });
    for (let i = 0; i < 2; i++) {
      const on = st.heroSel === i, x = 44 + i * 136; box(x, 42, 96, 106);
      if (on) { bx.fillStyle = 'rgba(255,210,58,0.16)'; bx.fillRect(x + 3, 45, 90, 100); }
      bx.fillStyle = 'rgba(10,8,30,0.45)'; bx.fillRect(x + 30, 113, 36, 5); bx.fillRect(x + 26, 114, 44, 3);
      bigHero(i, 0, on ? Math.floor(st.t * 6) % 4 : 0, x + 48, 116, 3);
      text((on ? '▶ ' : '') + HERO[i].name + (on ? ' ◀' : ''), x + 48, 126, { size: 12, align: 'center', color: on ? '#ffe066' : '#9a9ab8' });
    }
    box(36, 160, 248, 18); text(HERO[st.heroSel].desc, 160, 164, { size: 9, align: 'center' });
    text('← → 選擇　{act} 確定　{esc} 返回', 160, 184, { size: 9, align: 'center', color: '#c9c9d8' });
  }
  function drawHud() {
    const p = st.p;
    { const g = bx.createLinearGradient(0, 0, 0, 30); g.addColorStop(0, 'rgba(10,8,30,0.55)'); g.addColorStop(1, 'rgba(10,8,30,0)'); bx.fillStyle = g; bx.fillRect(0, 0, W, 30); }
    const hn = p.maxHp / 2, rowsH = Math.ceil(hn / 8), dy = (rowsH - 1) * 9; // 心超過 8 顆就排成兩排（照原作 LIFE 兩排），法力條跟著往下移
    for (let h = 0; h < hn; h++) { // 最後一顆心輕輕跳，血少的時候跳得比較快
      const im = spr.heart[p.hp >= (h + 1) * 2 ? 2 : p.hp === h * 2 + 1 ? 1 : 0], b = h === Math.ceil(p.hp / 2) - 1 ? Math.max(0, Math.sin(st.t * (p.hp <= 2 ? 9 : 5))) ** 3 * 0.13 : 0, x = 6 + (h % 8) * 10, y = 4 + Math.floor(h / 8) * 9;
      bx.fillStyle = 'rgba(8,4,20,0.4)'; bx.beginPath(); bx.ellipse(x + 4.3, y + 7.7, 3.4, 0.9, 0, 0, 7); bx.fill(); midImg(im, x + G.iw(im) / G.K / 2, y + G.ih(im) / G.K / 2, 1 + b);
    }
    text('法力', 6, 14 + dy, { size: 8 }); bx.fillStyle = '#1a1020'; rr(27, 16 + dy, 62, 7, 1.6); bx.fill(); bx.fillStyle = '#1c2a5a'; bx.fillRect(28, 17 + dy, 60, 5);
    { const w = Math.round(p.mp * 0.6), y = 17 + dy; let g = bx.createLinearGradient(0, y, 0, y + 5); g.addColorStop(0, '#8cc6ff'); g.addColorStop(0.35, '#3a8af0'); g.addColorStop(1, '#2058c0'); bx.fillStyle = g; bx.fillRect(28, y, w, 5); bx.fillStyle = '#b4dcff'; bx.fillRect(28, y, w, 0.7);
      const x = 18 + (st.t * 22) % 110, a = Math.max(28, x), b = Math.min(28 + w, x + 10); if (b > a) { g = bx.createLinearGradient(x, 0, x + 10, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); bx.fillStyle = g; bx.fillRect(a, y, b - a, 5); } } // 一道反光慢慢滑過去
    for (let k = 0; k < 2; k++) if (lampHas(p, k)) icon(k ? 'lampB' : 'lampA', 93 + k * 12, 12 + dy, lampOn(p, k) ? 1 : 0); // 遠距攻擊的兩盞燈籠
    box(134, 3, 20, 20);
    if (st.quaff && st.t < st.quaff.until) { const im = spr[st.quaff.c === 'r' ? 'gourdR' : 'gourdG']; pxImg(im, 144 - G.iw(im) / G.K / 2, 13 - G.ih(im) / G.K / 2); } // 剛喝下的葫蘆
    else if (ITEMS[p.item] && p.items.includes(p.item)) { const im = spr[ITEMS[p.item].icon]; pxImg(im, 144 - G.iw(im) / G.K / 2, 13 - G.ih(im) / G.K / 2); } // 裝備中的道具
    else if (st.flags.token) icon('token', 138, 6);
    if (dun()) { // 迷宮裡：小鑰匙數量、有沒有大鑰匙
      icon('key', 167, 16); text('×' + (st.flags['keys_' + st.map] || 0), 176, 16, { size: 9 });
      if (st.flags['bk_' + st.map]) icon('bigkey', 194, 14);
      if (st.flags['dmap_' + st.map]) icon('dmap', 205, 16);
      if (st.flags['cmp_' + st.map]) icon('compass', 219, 16);
    }
    p.gourds.forEach((c, i) => icon('gourdS', 162 + i * 9, 3, c === 'r' ? 1 : c === 'g' ? 2 : 0)); // 葫蘆瓶：紅、藍、空
    if (st.coinShow == null || st.coinP !== p || Math.abs(p.money - st.coinShow) > 400) { st.coinShow = p.money; st.coinP = p; st.coinT = -9; } // 錢數：一塊一塊滾上去，滾的時候變大、發亮
    const cd = p.money - st.coinShow, dts = Math.min(0.05, Math.max(0, st.t - (st.coinAt || 0))); st.coinAt = st.t; if (cd) { st.coinShow += Math.sign(cd) * Math.min(Math.abs(cd), Math.max(24, Math.abs(cd) * 3) * dts); if (cd > 0) st.coinT = st.t; }
    const pop = Math.max(0, 1 - (st.t - st.coinT) * 4), ci = spr.coin, ck = 1 + pop * 0.25; bx.imageSmoothingEnabled = false; bx.drawImage(ci, 210 - G.iw(ci) / G.K / 2 * ck, 10 - G.ih(ci) / G.K / 2 * ck, G.iw(ci) / G.K * ck, G.ih(ci) / G.K * ck);
    text('×' + Math.round(st.coinShow), 216, 5 - pop, { size: 9 + pop * 1.6, color: pop > 0.05 ? '#ffe066' : '#fff' });
    let fishN = 0; for (const k in p.basket) fishN += p.basket[k];
    if (fishN) { fishIcon('crucian', 254, 3, 13); text('×' + fishN, 268, 5, { size: 9 }); }
    const boss = st.ents.find(e => e.boss && !e.dead); // 魔王的血條（HUD 正下方）
    if (boss) { text(boss.name, 104, 25 + dy, { size: 9, align: 'right', color: '#ffd0a0' }); bar(108, 27 + dy, 108, 5, boss.hp / boss.max, boss.phase >= 3 ? '#ff5a3a' : boss.phase === 2 ? '#ffa23a' : '#7cd050'); }
    if (st.toast && !st.pause && !st.list) text(st.toast.s, 160, (boss ? 38 : 32) + dy, { size: 11, align: 'center', color: '#ffe066' });
    if (st.asNote && !st.pause && !st.dialog) text(st.asNote.s, 314, 186, { size: 8, align: 'right', color: '#c9e8ff' }); // 自動存檔的提示放右下角，不跟地名搶位置
    if (st.banner && !st.pause) { const b = st.banner, a = Math.min(1, b.t / 0.5, (2.6 - b.t) / 0.4); const g = bx.createLinearGradient(0, 0, W, 0), w = 160 * ease(Math.min(1, Math.max(0, (2.6 - b.t) / 0.5))); g.addColorStop(0, `rgba(10,6,20,${0.2 * a})`); g.addColorStop(0.5, `rgba(10,6,20,${0.62 * a})`); g.addColorStop(1, `rgba(10,6,20,${0.2 * a})`); bx.fillStyle = g; bx.fillRect(0, 74, W, 34); bx.fillStyle = `rgba(232,196,90,${0.55 * a})`; bx.fillRect(160 - w, 74, w * 2, 0.5); bx.fillRect(160 - w, 107.5, w * 2, 0.5); text(b.s, 160, 80, { size: 20, align: 'center', color: `rgba(255,214,120,${a})` }); }
  }
  function bar(x, y, w, h, v, col) {
    bx.fillStyle = '#1a1020'; bx.fillRect(x - 1, y - 1, w + 2, h + 2); bx.fillStyle = '#3a2a4a'; bx.fillRect(x, y, w, h);
    bx.fillStyle = col; bx.fillRect(x, y, Math.max(0, Math.min(1, v)) * w, h); bx.fillStyle = 'rgba(255,255,255,0.35)'; bx.fillRect(x, y, Math.max(0, Math.min(1, v)) * w, 1);
  }
  function drawFishUI() {
    const f = st.fishing, p = st.p;
    if (f.phase === 'cast' || f.phase === 'wait') text('靜待浮標下沉……（按 {act} 收竿）', 160, 184, { size: 9, align: 'center', color: '#c9e8ff' });
    else if (f.phase === 'bite') {
      const s = toScreen(p.x, p.y, 30), big = 16 + Math.abs(Math.sin(st.t * 20)) * 4;
      text('！', s.x, s.y - big, { size: big, align: 'center', color: '#ff5a3a' });
      text('上鉤了！快按 {act} 拉竿！', 160, 176, { size: 12, align: 'center', color: '#ffe066' });
    } else if (f.phase === 'reel') {
      box(70, 150, 180, 44);
      const tc = f.ten < 0.6 ? '#6ad86a' : f.ten < 0.85 ? '#ffd23a' : (Math.floor(st.t * 12) % 2 ? '#ff4a3a' : '#ff9a8a');
      text('張力', 80, 156, { size: 9 }); bar(106, 159, 132, 6, f.ten, tc);
      text('收線', 80, 172, { size: 9 }); bar(106, 175, 132, 6, f.prog, '#5ad0ff');
      text(f.strug ? '魚在掙扎！先放開 {act}！' : '按住 {act} 收線', 160, 132, { size: 11, align: 'center', color: f.strug ? '#ff6a5a' : '#ffffff' });
    } else if (f.phase === 'caught') {
      const F = G.fish[f.fish];
      box(56, 130, 208, 62);
      fishIcon(f.fish, 64, 137, 46);
      text(`釣到了「${F.name}」！`, 118, 137, { size: 11, color: '#ffe066' });
      text(`長 ${f.size} 公分　` + (F.val ? `可賣 ${F.val} 兩` : '賣不了錢……'), 118, 153, { size: 9 });
      if (f.first || f.newRec) text(f.first ? '★ 新種類！已記入圖鑑' : '★ 刷新最大紀錄！', 118, 167, { size: 9, color: '#8dff9a' });
      if (f.t > 0.4) text('{act} 繼續', 254, 179, { size: 8, align: 'right', color: '#c9c9d8' });
    }
  }
  function drawBook() {
    const book = st.flags.book || {}, kinds = Object.keys(G.fish), n = kinds.filter(k => book[k]).length;
    bx.fillStyle = 'rgba(8,6,20,0.85)'; bx.fillRect(0, 0, W, H);
    text(`釣魚圖鑑　${n}／${kinds.length}`, 160, 8, { size: 12, align: 'center', color: '#ffe066' });
    text('{act}／{esc} 返回', 312, 10, { size: 8, align: 'right', color: '#c9c9d8' });
    const pg = st.bookPg || 0; text(`◀ ${pg + 1}／2 ▶`, 8, 10, { size: 8, color: '#c9c9d8' }); // 一頁 8 種，← → 換頁
    kinds.slice(pg * 8, pg * 8 + 8).forEach((k, i) => {
      const F = G.fish[k], x = 10 + (i % 4) * 76, y = 28 + Math.floor(i / 4) * 76, cx = x + 36, got = !!book[k];
      box(x, y, 72, 72);
      fishIcon(k, cx - 18, y + 5, 36, got);
      text(got ? F.name : '？？？', cx, y + 42, { size: 9, align: 'center', color: got ? (F.rare ? '#ffd23a' : '#ffffff') : '#8f8fa8' });
      const where = G.fishSpots[F.spot].replace('的', '') + (F.cond === 'rain' ? '（雨天）' : F.cond ? '（？）' : '');
      text(got ? `最大 ${book[k]} 公分` : where, cx, y + 56, { size: F.cond ? 7.5 : 8, align: 'center', color: '#c9c9d8' });
    });
    const status = !st.flags.rod ? '還沒有釣竿：去找雲來鎮池塘邊的老漁翁' : st.flags.fishMaster ? '釣魚大師！16 種全部釣到了' : st.flags.goldHook ? (n >= kinds.length ? '全部釣到了！去找老漁翁看看' : '已持有「金魚鉤」') : pg === 0 ? '這一頁全部釣到後，去找老漁翁看看' : '這一頁的魚在更遠的地方，或要等時機';
    text(status, 160, 184, { size: 9, align: 'center', color: '#c9e8ff' });
  }
  function drawMini() {
    const m = st.mini, cy = Math.round(st.cam.y);
    for (const t of m.targets) pxImg(t.hit > 0 || t.lit ? spr.lanternHit : spr.lantern, Math.round(t.x) - 6, 32 - cy);
    bx.fillStyle = '#d0d4dc'; for (const s of m.stones) bx.fillRect(Math.round(s.x) - 1, Math.round(s.y) - cy, 3, 3);
    text(`【${m.L.name}】彈丸 ×` + m.shots + '　看準時機按 {act} 發射', 160, 122, { size: 10, align: 'center', color: '#ffe066' });
  }

  // ───────────── 主迴圈 ─────────────
  // 背景音樂：每區一首；迷宮、魔王戰另外有曲子
  const BGM = { hub: 'town', shop: 'town', store: 'town', inn: 'town', forest: 'forest', river: 'river', valley: 'valley', frost: 'frost', grave: 'grave', desert: 'desert', mountain: 'mountain', swamp: 'swamp', gearcity: 'gearcity', skyway: 'skyway' };
  function bgmName() {
    if (st.mode === 'ending') return 'town';
    if (st.mode !== 'play' || !st.map) return 'title';
    if (st.ents.some(e => e.boss && !e.dead && !e.fake)) return st.map === 'cloudpalace' && !st.ents.some(e => e.guard && !e.dead) ? 'lastboss' : 'boss';
    if (G.maps[st.map].dungeon) return st.map === 'cloudpalace' ? 'heaven' : 'dungeon';
    return BGM[st.map] || 'town';
  }
  function update(dt) {
    if (st.mode === 'play') st.flags.playT = (st.flags.playT || 0) + dt; // 遊玩時間（存在進度裡）
    if (G.music) {
      if (G.music.vol() !== CFG.bgm / 10) G.music.setVol(CFG.bgm / 10);
      G.music.want(bgmName());
      if (pressed.bgm && !keyWait) { if (CFG.bgm > 0) { CFG.lastBgm = CFG.bgm; CFG.bgm = 0; } else CFG.bgm = CFG.lastBgm || 10; saveCfg(); toast(CFG.bgm ? '音樂：開' : '音樂：關', 1.2); }
    }
    st.t += dt; updateWeather(dt); if (st.toast) { st.toast.t -= dt; if (st.toast.t <= 0) st.toast = null; } if (st.asNote) { st.asNote.t -= dt; if (st.asNote.t <= 0) st.asNote = null; }
    if (st.banner && !st.dialog && !st.pause) { st.banner.t -= dt; if (st.banner.t <= 0) st.banner = null; } st.quake = Math.max(0, (st.quake || 0) - dt); st.hurtFx = Math.max(0, (st.hurtFx || 0) - dt);
    if (st.fade) { const f = st.fade; f.t += dt; if (f.phase === 0 && f.t >= 0.3) { f.phase = 1; f.t = 0; f.cb(); } else if (f.phase === 1 && f.t >= 0.3) st.fade = null; return; }
    if (st.cfgUI) return updateCfg();
    if (st.slots) return updateSlots();
    if (st.book) { if (pressed.left || pressed.right) { st.bookPg = (st.bookPg || 0) ^ 1; sfx(660, 0.04); } if (pressed.act || pressed.esc) { st.book = false; sfx(440, 0.05); } return; }
    if (st.ebook) return updateEBook();
    if (st.mode === 'title') return updateTitle();
    if (st.mode === 'select') return updateSelect();
    if (st.mode === 'ending') return updateEnding(dt);
    if (st.mode === 'intro') return updateIntro(dt);
    if (st.dialog) return updateDialog(dt);
    if (st.list) return updateList();
    if (st.pause) return updatePause();
    if (st.mini) return updateMini(dt);
    if (st.hitstop > 0) { st.hitstop -= dt; return; } // 打擊停頓：整個畫面停住幾格
    updatePlay(dt);
  }
  function draw() {
    texts.length = 0;
    sx.setTransform(1, 0, 0, 1, 0, 0); sx.fillStyle = '#0a0818'; sx.fillRect(0, 0, cv.width, cv.height);
    sx.setTransform(S, 0, 0, S, 0, 0); sx.imageSmoothingEnabled = false;
    if (st.mode === 'title') drawTitle();
    else if (st.mode === 'select') drawSelect();
    else if (st.mode === 'ending') drawEnding();
    else if (st.mode === 'intro') drawIntro();
    else {
      { const c = st.cam, ox = c.x, oy = c.y; if (st.quake > 0 && CFG.shake) { const a = Math.min(3, 1 + st.quake * 8); c.x += Math.round((Math.random() - 0.5) * 2 * a); c.y += Math.round((Math.random() - 0.5) * 2 * a); } present(G.world.draw(st)); c.x = ox; c.y = oy; } // 爆炸時畫面震動
      if (st.mini) drawMini(); drawHud(); if (st.fishing) drawFishUI(); if (st.dialog) drawDialog(); else if (st.list) drawList(); if (st.pause) drawPause(); if (st.book) { texts.length = 0; drawBook(); } if (st.ebook) { texts.length = 0; drawEBook(); }
    }
    if (st.slots) { texts.length = 0; drawSlots(); }
    if (st.cfgUI) { texts.length = 0; drawCfg(); }
    sx.setTransform(1, 0, 0, 1, 0, 0);
    flushText();
    if (st.fade) { const f = st.fade, a = f.phase === 0 ? f.t / 0.3 : 1 - f.t / 0.3; sx.fillStyle = `rgba(0,0,0,${Math.max(0, Math.min(1, a))})`; sx.fillRect(0, 0, cv.width, cv.height); }
  }
  let last = 0;
  function frame(ts) {
    const dt = Math.max(0, Math.min(0.05, (ts - last) / 1000 || 0.016)); last = ts; // 時間不會倒退
    pollPad(); update(dt); if (!G.noDraw) draw(); for (const k in pressed) pressed[k] = false;
    requestAnimationFrame(frame);
  }

  // 開發用：index.html?map=forest&hero=1&x=30&y=23 直接進入指定地圖
  const q = new URLSearchParams(location.search);
  if (q.get('map') && G.maps[q.get('map')]) {
    const d = G.maps[q.get('map')], ex = Object.values(G.maps).flatMap(m => m.exits).find(e => e.to === q.get('map'));
    st.p = newPlayer(+q.get('hero') || 0); st.p.mp = 100; if (q.get('flags')) q.get('flags').split(',').forEach(f => st.flags[f] = true); if (q.get('rain')) st.wx = { on: true, k: 1, t: 999 };
    loadMap(q.get('map'), +(q.get('x') || (ex ? ex.tx : 2)), +(q.get('y') || (ex ? ex.ty : 2)), 0); st.mode = 'play';
    if (q.get('atk')) { st.p.dir = +q.get('atk') - 1; st.p.atk = 0.3; }
    if (q.get('item')) q.get('item').split(',').forEach(giveItem);
    if (q.get('skey')) st.flags['keys_' + st.map] = +q.get('skey');
    if (q.get('bk')) st.flags['bk_' + st.map] = true;
    if (q.get('mini')) startMini(Math.max(0, Math.min(2, +q.get('mini') - 1))); // mini=1 初級、2 中級、3 高級
    if (q.get('intro')) { st.mode = 'intro'; st.intro = { t: +q.get('intro') || 0 }; }
    if (q.get('end')) { st.mode = 'ending'; st.end = { t: +q.get('end') || 0 }; }
    if (q.get('ebook')) { st.flags.kills = {}; BESTIARY.forEach(([t], i) => { if (i % 3 !== 2) st.flags.kills[t] = 1 + (i * 7) % 23; }); st.ebook = { sel: +q.get('ebook') - 1 || 0 }; } // 打開妖怪圖鑑（附範例紀錄，每 3 種有 1 種還沒打倒）
    if (q.get('book')) { st.flags.book = { crucian: 12, koi: 48, catfish: 80, sandal: 24, icetrout: 33, gearfish: 26 }; st.book = true; st.bookPg = +q.get('book') - 1 || 0; }
  } else if (q.get('mode')) st.mode = q.get('mode');
  requestAnimationFrame(frame);
})();
