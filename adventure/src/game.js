'use strict';
(function () {
  const W = G.W, H = G.H, T = G.T, spr = G.spr, tiles = G.tiles;
  const cv = document.getElementById('game'), sx = cv.getContext('2d'), stageEl = document.getElementById('stage');
  const buf = G.mk(W, H), bufCtx = buf.getContext('2d');
  let bx = bufCtx; // 介面繪圖目標：2D 模式畫在 320x200 緩衝；3D 模式直接用高解析度畫在疊加層
  const R3 = G.r3d; // 3D 渲染層（見 r3d.js）；沒有 WebGL 或網址帶 ?r=2d 時為 undefined，改用 2D 像素畫面
  const DIRS = [[0, 1], [0, -1], [-1, 0], [1, 0]]; // 0下 1上 2左 3右
  const HERO = [
    { name: '孫悟空', speed: 72, desc: '金箍棒橫掃。法術：旋風棍（打擊四周）' },
    { name: '小龍女', speed: 84, desc: '身手輕快。法術：水龍彈（遠距離）' }
  ];
  const SAVE_KEY = 'kenny_games_adventure_slot';

  // ───────────── 畫面與文字 ─────────────
  let S = 3; const texts = [];
  function resize() {
    // 2D：整數倍放大保持像素銳利；3D：填滿視窗並依螢幕像素密度提高解析度
    const dpr = R3 ? Math.min(2, window.devicePixelRatio || 1) : 1;
    let k = Math.min(innerWidth / W, innerHeight / H); if (!R3) k = Math.max(1, Math.floor(k));
    const cw = Math.floor(W * k), ch = Math.floor(H * k);
    stageEl.style.width = cw + 'px'; stageEl.style.height = ch + 'px'; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); S = cv.width / W;
    if (R3) R3.resize(cw, ch, dpr);
  }
  addEventListener('resize', resize); resize();
  const FONT = '"Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif';
  function text(s, x, y, o) { texts.push(Object.assign({ s, x, y, size: 10, color: '#fff', align: 'left', outline: true }, o)); }
  function flushText() {
    for (const t of texts) {
      sx.font = `bold ${t.size * S}px ${FONT}`; sx.textBaseline = 'top'; sx.textAlign = t.align;
      if (t.outline) { sx.lineJoin = 'round'; sx.lineWidth = Math.max(2, S * 0.9); sx.strokeStyle = '#1a1020'; sx.strokeText(t.s, t.x * S, t.y * S); }
      sx.fillStyle = t.color; sx.fillText(t.s, t.x * S, t.y * S);
    }
    texts.length = 0;
  }
  // 圖示：3D 模式用模型拍成的小圖（正方形，依原本像素圖的中心對齊），2D 模式用像素圖
  const ICON_BOX = { coin: [11, -1.5, -1.5], tal: [13, -2.5, -1.5], pill: [12, -2, -1.5], token: [18, -3, -2] };
  function icon(name, x, y) { if (R3) { const z = ICON_BOX[name]; bx.drawImage(R3.icon(name), x + z[1], y + z[2], z[0], z[0]); } else bx.drawImage(spr[name], x, y); }
  function heart(mode, x, y) { if (R3) bx.drawImage(R3.icon('heart' + mode), x - 1, y - 1.5, 11, 11); else bx.drawImage(spr.heart[mode], x, y); }
  // 魚的圖示：3D 模式是模型拍成的小圖，2D 模式是像素圖；known === false 時畫成剪影（圖鑑裡還沒釣到的魚）
  const fishSprCache = {}, silCache = {};
  function fishImg(id) { return R3 ? R3.icon('fish_' + id) : (fishSprCache[id] || (fishSprCache[id] = G.fishSprite(id, G.fish[id]))); }
  function fishIcon(id, x, y, s, known) {
    let im = fishImg(id);
    if (known === false) {
      const k = (R3 ? '3' : '2') + id;
      if (!silCache[k]) { const c = G.mk(im.width, im.height), cx = c.getContext('2d'); cx.drawImage(im, 0, 0); cx.globalCompositeOperation = 'source-in'; cx.fillStyle = '#0c0a1e'; cx.fillRect(0, 0, c.width, c.height); silCache[k] = c; }
      im = silCache[k];
    }
    if (R3) bx.drawImage(im, x, y, s, s);
    else { const sc = Math.max(1, Math.floor(s / 16)), w = im.width * sc, h = im.height * sc; bx.imageSmoothingEnabled = false; bx.drawImage(im, Math.round(x + (s - w) / 2), Math.round(y + (s - h) / 2), w, h); }
  }
  // 世界座標（像素，腳底）＋離地高度（像素）→ 畫面座標（320x200）
  function toScreen(px, py, h) { return R3 ? R3.toScreen(px, py, h) : { x: px - st.cam.x, y: py - st.cam.y - h }; }
  function rr(x, y, w, h, r) { bx.beginPath(); bx.moveTo(x + r, y); bx.arcTo(x + w, y, x + w, y + h, r); bx.arcTo(x + w, y + h, x, y + h, r); bx.arcTo(x, y + h, x, y, r); bx.arcTo(x, y, x + w, y, r); bx.closePath(); }
  function box(x, y, w, h) {
    if (R3) {
      const g = bx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(36,48,108,0.92)'); g.addColorStop(1, 'rgba(18,22,58,0.92)');
      rr(x, y, w, h, 4); bx.fillStyle = g; bx.fill(); bx.lineWidth = 1; bx.strokeStyle = '#ffd23a'; bx.stroke();
      rr(x + 2, y + 2, w - 4, h - 4, 3); bx.lineWidth = 0.5; bx.strokeStyle = 'rgba(255,210,58,0.4)'; bx.stroke();
      return;
    }
    bx.fillStyle = '#ffd23a'; bx.fillRect(x, y, w, h); bx.fillStyle = '#7a4a1e'; bx.fillRect(x + 1, y + 1, w - 2, h - 2);
    bx.fillStyle = '#1b2a5c'; bx.fillRect(x + 2, y + 2, w - 4, h - 4); bx.fillStyle = '#24387a'; bx.fillRect(x + 2, y + 2, w - 4, 2);
  }

  // ───────────── 輸入 ─────────────
  const down = {}, pressed = {};
  const KEY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', KeyZ: 'act', KeyJ: 'act', Space: 'act', Enter: 'act', KeyX: 'magic', KeyK: 'magic', KeyC: 'tal', KeyV: 'pill', KeyF: 'fish', KeyL: 'fish', Escape: 'esc' };
  addEventListener('keydown', e => { const k = KEY[e.code]; if (!k) return; e.preventDefault(); if (!down[k]) pressed[k] = true; down[k] = true; });
  addEventListener('keyup', e => { const k = KEY[e.code]; if (k) down[k] = false; });

  // ───────────── 音效 ─────────────
  let ac = null;
  function sfx(f, d = 0.08, type = 'square', v = 0.04, slide = 0) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, f + slide), t + d);
      g.gain.setValueAtTime(v, t); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d);
    } catch (e) { /* 沒有音效也能玩 */ }
  }

  // ───────────── 狀態 ─────────────
  const st = { mode: 'title', menu: 0, heroSel: 0, p: null, map: null, grid: null, mw: 0, mh: 0, ents: [], cam: { x: 0, y: 0 }, dialog: null, fade: null, flags: {}, freeze: 0, pause: null, slots: null, mini: null, t: 0, toast: null, help: false, fishing: null, book: false };
  G.st = st;

  // 建好每張地圖的底圖，並確保物件與出口落點不會被隨機散佈的樹擋住
  for (const k in G.maps) {
    const d = G.maps[k], m = d.build(); d.base = m.g; d.w = m.w; d.h = m.h;
    const clear = (x, y) => { const c = m.g[y][x]; if (tiles[c].solid && !tiles[c].water) m.g[y][x] = d.indoor ? m.g[y][x] : '.'; };
    for (const e of d.ents) if (e.type !== 'turret') clear(e.x, e.y);
  }
  for (const k in G.maps) for (const ex of G.maps[k].exits) { const d = G.maps[ex.to], c = d.base[ex.ty][ex.tx]; if (tiles[c].solid) d.base[ex.ty][ex.tx] = '.'; }

  function newPlayer(hero) { return { hero, x: 0, y: 0, dir: 0, hp: 8, maxHp: 8, mp: 0, money: 200, tal: 1, pill: 1, atk: 0, inv: 0, kt: 0, kvx: 0, kvy: 0, walk: 0, spin: 0, basket: {} }; }

  function spawn(d) {
    const e = Object.assign({}, d, { x: d.x * T + 8, y: d.y * T + 14, flash: 0, kt: 0, kvx: 0, kvy: 0, t: Math.random() * 3 });
    if (d.type === 'ghost') Object.assign(e, { hp: 2, enemy: true, ghost: true, wx: 0, wy: 0, wt: 0 });
    if (d.type === 'archer') Object.assign(e, { hp: 2, enemy: true, face: -1, cd: 1 });
    if (d.type === 'turret') Object.assign(e, { hp: 3, enemy: true, fixed: true, shots: 0, st: 0 });
    if (d.type === 'npc' || d.type === 'sign' || d.type === 'chest') e.solid = true;
    if (d.type === 'chest') e.open = !!st.flags[d.id];
    if (d.type === 'pick') { e.life = 9999; if (st.flags['pk_' + st.map + d.x + '_' + d.y]) e.dead = true; e.pid = 'pk_' + st.map + d.x + '_' + d.y; }
    return e;
  }

  function loadMap(name, tx, ty, dir) {
    const d = G.maps[name];
    st.map = name; st.grid = d.base.map(r => r.slice()); st.mw = d.w; st.mh = d.h; st.freeze = 0; st.mini = null; st.fishing = null;
    if (name === 'hub' && st.flags.gateOpen) for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (st.grid[y][x] === 'X') st.grid[y][x] = '_';
    (d.hidden || []).forEach((h, i) => { if (st.flags['hid_' + name + i]) st.grid[h.y][h.x] = h.to; });
    st.ents = d.ents.map(spawn).filter(e => !e.dead);
    const p = st.p; p.x = tx * T + 8; p.y = ty * T + 14; if (dir != null) p.dir = dir; p.atk = 0; p.kt = 0;
    camTarget(true); st.toast = { s: d.name, t: 2.2 };
  }
  function camTarget(snap) {
    const p = st.p, mw = st.mw * T, mh = st.mh * T;
    const tx = mw <= W ? (mw - W) / 2 : Math.max(0, Math.min(mw - W, p.x - W / 2));
    const ty = mh <= H ? (mh - H) / 2 : Math.max(0, Math.min(mh - H, p.y - 8 - H / 2));
    if (snap) { st.cam.x = tx; st.cam.y = ty; } else { st.cam.x += (tx - st.cam.x) * 0.18; st.cam.y += (ty - st.cam.y) * 0.18; }
  }
  function startFade(cb) { st.fade = { t: 0, phase: 0, cb }; }

  // ───────────── 碰撞 ─────────────
  function tileAt(tx, ty) { if (tx < 0 || ty < 0 || tx >= st.mw || ty >= st.mh) return null; return st.grid[ty][tx]; }
  function solidPx(x, y) { const c = tileAt(Math.floor(x / T), Math.floor(y / T)); return !c || tiles[c].solid; }
  function shotBlocked(x, y) { const c = tileAt(Math.floor(x / T), Math.floor(y / T)); return !c || tiles[c].shot; }
  function canStand(e, x, y) {
    if (e.ghost) return x > 10 && y > 20 && x < st.mw * T - 10 && y < st.mh * T - 4;
    if (solidPx(x - 4, y - 6) || solidPx(x + 4, y - 6) || solidPx(x - 4, y - 1) || solidPx(x + 4, y - 1)) return false;
    for (const o of st.ents) if (o.solid && o !== e && Math.abs(x - o.x) < 11 && Math.abs(y - o.y) < 8) return false;
    return true;
  }
  function move(e, dx, dy) { let m = false; if (dx && canStand(e, e.x + dx, e.y)) { e.x += dx; m = true; } if (dy && canStand(e, e.x, e.y + dy)) { e.y += dy; m = true; } return m; }

  // ───────────── 對話 ─────────────
  function wrap(s, n) { const out = []; for (const part of s.split('\n')) { for (let i = 0; i < part.length; i += n) out.push(part.slice(i, i + n)); if (!part.length) out.push(''); } return out; }
  function say(pages, done, choice) {
    const pg = [];
    for (const s of pages) { const ls = wrap(s, 22); for (let i = 0; i < ls.length; i += 3) pg.push(ls.slice(i, i + 3)); }
    st.dialog = { pg, i: 0, n: 0, done, choice: !!choice, sel: 0 };
  }
  function ask(pages, cb) { say(pages, cb, true); }
  function updateDialog(dt) {
    const d = st.dialog, len = d.pg[d.i].join('').length, before = Math.floor(d.n);
    d.n = Math.min(len, d.n + dt * 32);
    if (Math.floor(d.n) > before && Math.floor(d.n) % 3 === 0) sfx(520, 0.02, 'square', 0.015);
    const last = d.i === d.pg.length - 1, full = d.n >= len;
    if (d.choice && last && full && (pressed.left || pressed.right)) { d.sel ^= 1; sfx(660, 0.04); }
    if (pressed.act) {
      if (!full) d.n = len;
      else if (!last) { d.i++; d.n = 0; }
      else { st.dialog = null; sfx(440, 0.05); if (d.done) d.done(d.choice ? d.sel === 0 : undefined); }
    }
  }
  function drawDialog() {
    const d = st.dialog; box(12, 138, 296, 56);
    let n = Math.floor(d.n);
    d.pg[d.i].forEach((ln, i) => { const s = ln.slice(0, n); n -= ln.length; if (n < 0) n = 0; text(s, 22, 146 + i * 15, { size: 11 }); });
    const full = d.n >= d.pg[d.i].join('').length, last = d.i === d.pg.length - 1;
    if (d.choice && last && full) {
      ['是', '否'].forEach((s, i) => { box(232 + i * 36, 120, 32, 18); if (d.sel === i) { bx.fillStyle = '#ffd23a'; bx.fillRect(235 + i * 36, 133, 26, 2); } text(s, 248 + i * 36, 123, { size: 10, align: 'center', color: d.sel === i ? '#ffe066' : '#c9c9d8' }); });
    } else if (full && Math.floor(st.t * 3) % 2) { bx.fillStyle = '#ffd23a'; bx.fillRect(294, 184, 5, 2); bx.fillRect(295, 186, 3, 1); bx.fillRect(296, 187, 1, 1); }
  }

  // ───────────── 互動 ─────────────
  function healAll() { const p = st.p; p.hp = p.maxHp; p.mp = 100; sfx(660, 0.25, 'triangle', 0.05, 440); }
  const TALK = {
    tudi() {
      const f = st.flags;
      if (!f.met) { f.met = true; say(['我是此地的土地公。南邊赤沙河有水妖作亂，通往河岸的路已經被石獅封住了。', '要讓石獅讓路，得出示我的令牌——可惜令牌被遊魂偷走，藏在東邊迷霧竹林的草叢底下。', '用你的兵器把草叢劈開找找看。來，老夫先替你補滿元氣！'], healAll); }
      else if (!f.token) say(['令牌藏在東邊迷霧竹林的草叢底下，把草叢劈開找找看。', '元氣已經替你補滿了。'], healAll);
      else if (!f.gateOpen) say(['找到令牌了！快拿去給南邊的石獅看吧。', '元氣已經替你補滿了。'], healAll);
      else say(['赤沙河的水妖會從水裡探頭吐火，等牠探出頭來再打。', '元氣已經替你補滿了。'], healAll);
    },
    villager() { say(['廣場上的告示牌畫著附近的方位，迷路時可以去看看。', '西北邊那間紅屋頂的是彈弓屋，手癢的話可以去試試身手。', '東南邊池塘旁的老漁翁，最愛拉著人聊釣魚了。']); },
    fisher() {
      const f = st.flags, p = st.p, kinds = Object.keys(G.fish), n = Object.keys(f.book || {}).length;
      if (!f.rod) {
        f.rod = true; sfx(523, 0.1); setTimeout(() => sfx(784, 0.2), 100);
        say(['老漁翁：小兄弟，看你閒著，要不要試試釣魚？這根舊竹竿送你吧。', '得到了「竹釣竿」！', '面向水邊按 F 拋竿。浮標猛地一沉、頭上冒出「！」時，馬上按 Z 拉竿。', '接著按住 Z 收線。魚一掙扎，線就會繃緊——張力太高要先放開，不然線會斷。', '池塘和南邊的赤沙河住著不一樣的魚。釣到的魚可以拿來賣我。']);
        return;
      }
      const after = () => {
        if (n >= kinds.length && !f.goldHook) {
          f.goldHook = true; sfx(523, 0.1); setTimeout(() => sfx(659, 0.1), 100); setTimeout(() => sfx(988, 0.25), 200);
          say(['這一帶的魚你全都釣過一輪了！老夫佩服。', '這只「金魚鉤」送你。魚比較好上鉤，稀有的魚也更常出現，線也沒那麼容易斷。']);
        } else {
          const tips = ['赤沙河的赤鱗鯉力氣奇大，收線要有耐心，牠一掙扎就先放手。', '錦鯉很少見，常常要等上好一陣子才肯咬鉤。', '浮標輕輕抖一下只是魚在試探，別急著拉。', '聽說有人從池塘裡釣起過草鞋，哈哈。'];
          say([`魚類圖鑑：${n}／${kinds.length} 種。按 Esc 打開選單可以看圖鑑。`, tips[Math.floor(Math.random() * tips.length)]]);
        }
      };
      let cnt = 0, val = 0; for (const k in p.basket) { cnt += p.basket[k]; val += p.basket[k] * G.fish[k].val; }
      if (!cnt) return after();
      ask([`魚簍裡有 ${cnt} 條魚，老夫出 ${val} 兩收購，賣不賣？`], yes => {
        if (!yes) return after();
        p.money += val; p.basket = {}; sfx(988, 0.06); setTimeout(() => sfx(1319, 0.12), 60);
        say([`成交！這是 ${val} 兩。`], after);
      });
    },
    owner() {
      ask(['歡迎光臨彈弓屋！彈丸三顆，每打中一盞燈籠賞銀 20 兩。', '玩一次 30 兩，客倌要不要試試？'], yes => {
        if (!yes) return say(['歡迎下次再來。']);
        if (st.p.money < 30) return say(['客倌的銀兩不夠喔。']);
        st.p.money -= 30; startMini();
      });
    }
  };
  function openChest(e) {
    e.open = true; st.flags[e.id] = true; sfx(523, 0.1); setTimeout(() => sfx(784, 0.2), 100);
    if (e.item === 'token') { st.flags.token = true; say(['得到了「土地公令牌」！', '拿去給雲來鎮南邊的石獅看看吧。']); }
    if (e.item === 'heart') { st.p.maxHp += 2; st.p.hp = st.p.maxHp; say(['得到了「蟠桃」！體力上限增加一顆心。']); }
  }
  function tryInteract() {
    const p = st.p, D = DIRS[p.dir], fx = p.x + D[0] * 14, fy = p.y - 4 + D[1] * 14;
    for (const o of st.ents) {
      if (!o.solid || Math.abs(fx - o.x) > 11 || Math.abs(fy - (o.y - 4)) > 11) continue;
      if (o.type === 'npc') { TALK[o.id](); return true; }
      if (o.type === 'sign') { say([o.text.join('\n')]); return true; }
      if (o.type === 'chest') { if (o.open) return false; openChest(o); return true; }
    }
    if (tileAt(Math.floor(fx / T), Math.floor(fy / T)) === 'X') {
      if (st.flags.token) { say(['令牌發出金光——石獅緩緩讓開了！'], () => { st.flags.gateOpen = true; for (let y = 0; y < st.mh; y++) for (let x = 0; x < st.mw; x++) if (st.grid[y][x] === 'X') { st.grid[y][x] = '_'; fx_(x * T + 8, y * T + 10, 'puff'); } sfx(196, 0.4, 'sawtooth', 0.05, -100); }); }
      else say(['石獅擋住了去路，瞪著你一動也不動。', '似乎需要土地公的令牌才能通過。']);
      return true;
    }
    return false;
  }

  // ───────────── 戰鬥 ─────────────
  function fx_(x, y, kind) { st.ents.push({ type: 'fx', kind, x, y, t: 0 }); }
  function drop(x, y, rich) {
    const r = Math.random(); let kind = null;
    if (rich) kind = r < 0.5 ? 'coin' : r < 0.6 ? 'hpick' : r < 0.68 ? 'tal' : r < 0.74 ? 'pill' : r < 0.84 ? 'orb' : null;
    else kind = r < 0.25 ? 'coin' : r < 0.3 ? 'hpick' : r < 0.34 ? 'tal' : r < 0.38 ? 'pill' : r < 0.44 ? 'orb' : null;
    if (kind) st.ents.push({ type: 'pick', kind, x, y, life: 8, t: 0 });
  }
  function damage(e, n, fromX, fromY) {
    if (e.type === 'turret' && !e.up) return;
    if (e.flash > 0) return;
    e.hp -= n; e.flash = 0.2; fx_(e.x, e.y - 8, 'spark'); sfx(220, 0.06, 'square', 0.05, 200);
    if (!e.fixed) { const a = Math.atan2(e.y - fromY, e.x - fromX); e.kvx = Math.cos(a) * 130; e.kvy = Math.sin(a) * 130; e.kt = 0.12; }
    if (e.hp <= 0) { e.dead = true; fx_(e.x, e.y - 8, 'puff'); drop(e.x, e.y, true); sfx(140, 0.2, 'sawtooth', 0.05, -80); }
  }
  function cutAt(px, py) {
    const tx = Math.floor(px / T), ty = Math.floor(py / T), c = tileAt(tx, ty);
    if (!c || !tiles[c].cut) return;
    const hid = (G.maps[st.map].hidden || []), i = hid.findIndex(h => h.x === tx && h.y === ty);
    if (i >= 0) { st.grid[ty][tx] = hid[i].to; st.flags['hid_' + st.map + i] = true; sfx(523, 0.1); setTimeout(() => sfx(659, 0.1), 90); setTimeout(() => sfx(784, 0.2), 180); st.toast = { s: '發現了隱藏的樓梯！', t: 2.2 }; }
    else { st.grid[ty][tx] = 's'; drop(tx * T + 8, ty * T + 12, false); }
    fx_(tx * T + 8, ty * T + 8, 'leaf'); sfx(900, 0.05, 'triangle', 0.03, -500);
  }
  function attack() {
    const p = st.p, D = DIRS[p.dir], cx = p.x + D[0] * 13, cy = p.y - 7 + D[1] * 13;
    p.atk = 0.3; sfx(700, 0.07, 'triangle', 0.04, -400);
    for (const e of st.ents) if (e.enemy && Math.abs(e.x - cx) < 13 && Math.abs(e.y - 7 - cy) < 13) damage(e, 1, p.x, p.y);
    for (const [ox, oy] of [[0, 0], [-7, -7], [7, -7], [-7, 7], [7, 7]]) cutAt(cx + ox, cy + oy);
  }
  function magic() {
    const p = st.p; if (p.mp < 25) { sfx(120, 0.08); return; }
    p.mp -= 25;
    if (p.hero === 0) { p.spin = 0.32; sfx(300, 0.3, 'sawtooth', 0.04, 500); for (const e of st.ents) if (e.enemy && Math.hypot(e.x - p.x, e.y - 7 - (p.y - 7)) < 32) damage(e, 2, p.x, p.y); for (let a = 0; a < 8; a++) cutAt(p.x + Math.cos(a * Math.PI / 4) * 16, p.y - 7 + Math.sin(a * Math.PI / 4) * 16); }
    else { const D = DIRS[p.dir]; st.ents.push({ type: 'shot', kind: 'bolt', friendly: true, x: p.x + D[0] * 8, y: p.y - 7 + D[1] * 8, vx: D[0] * 170, vy: D[1] * 170, life: 1.2 }); sfx(500, 0.2, 'sine', 0.05, 600); }
  }
  function hurt(n, fromX, fromY) {
    const p = st.p; if (p.inv > 0) return;
    p.hp -= n; p.inv = 1.1; const a = Math.atan2(p.y - fromY, p.x - fromX); p.kvx = Math.cos(a) * 130; p.kvy = Math.sin(a) * 130; p.kt = 0.14;
    sfx(160, 0.18, 'sawtooth', 0.06, -90);
    if (st.fishing) { if (st.fishing.phase !== 'caught') st.toast = { s: '被打中了，釣線鬆脫了……', t: 2 }; st.fishing = null; }
    if (p.hp <= 0) { p.hp = 0; say(['體力耗盡了……', '回到標題畫面重新來過吧。'], () => startFade(() => { st.mode = 'title'; st.menu = 0; })); }
  }

  // ───────────── 更新：遊戲中 ─────────────
  function updatePlay(dt) {
    const p = st.p, hs = HERO[p.hero];
    if (pressed.esc) { st.pause = { sel: 0 }; sfx(440, 0.05); return; }
    p.inv = Math.max(0, p.inv - dt); p.spin = Math.max(0, p.spin - dt); st.freeze = Math.max(0, st.freeze - dt);
    if (st.fishing) { p.walk = 0; updateFishing(dt); updateEnts(dt); camTarget(false); return; } // 釣魚時不能移動，但妖怪照常行動
    if (p.kt > 0) { p.kt -= dt; move(p, p.kvx * dt, p.kvy * dt); }
    else if (p.atk > 0) { p.atk -= dt; }
    else {
      let dx = (down.right ? 1 : 0) - (down.left ? 1 : 0), dy = (down.down ? 1 : 0) - (down.up ? 1 : 0);
      if (dx || dy) {
        if (dy > 0) p.dir = 0; else if (dy < 0) p.dir = 1; if (dx < 0) p.dir = 2; else if (dx > 0) p.dir = 3;
        const k = (dx && dy ? 0.7071 : 1) * hs.speed * dt; move(p, dx * k, dy * k); p.walk += dt * 8;
      } else p.walk = 0;
      if (pressed.act) { if (!tryInteract()) attack(); }
      else if (pressed.magic) magic();
      else if (pressed.fish) startFishing();
      else if (pressed.tal) { if (p.tal > 0) { p.tal--; st.freeze = 3; st.toast = { s: '定身符！妖怪動彈不得', t: 1.5 }; sfx(880, 0.3, 'sine', 0.05, -600); } else sfx(120, 0.08); }
      else if (pressed.pill) { if (p.pill > 0 && p.hp < p.maxHp) { p.pill--; p.hp = Math.min(p.maxHp, p.hp + 2); sfx(660, 0.15, 'triangle', 0.05, 300); } else sfx(120, 0.08); }
    }
    // 出口
    const tx = Math.floor(p.x / T), ty = Math.floor((p.y - 3) / T);
    for (const ex of G.maps[st.map].exits) {
      if (tx < ex.x || ty < ex.y || tx >= ex.x + ex.w || ty >= ex.y + ex.h) continue;
      if (ex.tile && tileAt(ex.x, ex.y) !== ex.tile) continue;
      sfx(330, 0.12, 'triangle', 0.04, -120); startFade(() => loadMap(ex.to, ex.tx, ex.ty, ex.dir)); return;
    }
    updateEnts(dt); camTarget(false);
  }

  // ───────────── 釣魚 ─────────────
  // 流程：cast（拋竿）→ wait（等浮標下沉，偶爾輕抖是假動作）→ bite（上鉤，限時按 Z）→ reel（按住 Z 收線、看張力）→ caught（展示漁獲）
  // f.vx / f.vy：浮標所在的地面位置（像素）；f.vh：浮標離水面的高度（像素，負的代表沉下去）。2D、3D 畫面都讀這三個值。
  function toast(s, t) { st.toast = { s, t: t || 1.8 }; }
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
  function pickFish() {
    const spot = G.maps[st.map].fishSpot, gold = st.flags.goldHook, list = Object.keys(G.fish).filter(k => G.fish[k].spot === spot);
    const w = list.map(k => G.fish[k].w * (gold && G.fish[k].rare ? 1.8 : 1)), tot = w.reduce((a, b) => a + b, 0);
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
        if (f.t >= 0.45) { f.phase = 'wait'; f.t = 0; f.wait = (gold ? 1.2 : 1.6) + Math.random() * 3.4; sfx(300, 0.08, 'sine', 0.05, -150); }
        break;
      case 'wait':
        if (f.nib > 0) f.nib -= dt;
        else if (Math.random() < dt * 0.55 && f.t < f.wait - 0.5) { f.nib = 0.3; sfx(500, 0.04, 'sine', 0.025); }
        if (hit || moved) return endFishing(f.nib > 0 ? '太早拉竿，魚被嚇跑了。' : '收起了釣竿。');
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
    const p = st.p, frozen = st.freeze > 0, add = [];
    for (const e of st.ents) {
      e.t += dt; if (e.flash > 0) e.flash -= dt;
      if (e.type === 'fx') { if (e.t > 0.45) e.dead = true; continue; }
      if (e.type === 'pick') {
        e.life -= dt; if (e.life <= 0) e.dead = true;
        if (Math.abs(e.x - p.x) < 10 && Math.abs(e.y - (p.y - 4)) < 12) {
          e.dead = true; if (e.pid) st.flags[e.pid] = true;
          if (e.kind === 'coin') { p.money += 10; sfx(988, 0.06); setTimeout(() => sfx(1319, 0.1), 60); }
          if (e.kind === 'hpick') { p.hp = Math.min(p.maxHp, p.hp + 2); sfx(660, 0.12, 'triangle', 0.05, 200); }
          if (e.kind === 'tal') { p.tal++; sfx(784, 0.1); }
          if (e.kind === 'pill') { p.pill++; sfx(784, 0.1); }
          if (e.kind === 'orb') { p.mp = Math.min(100, p.mp + 25); sfx(880, 0.12, 'sine', 0.05, 300); }
        }
        continue;
      }
      if (e.type === 'shot') {
        e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt;
        if (e.life <= 0 || shotBlocked(e.x, e.y)) { e.dead = true; continue; }
        if (e.friendly) { for (const o of st.ents) if (o.enemy && !o.dead && Math.abs(o.x - e.x) < 9 && Math.abs(o.y - 7 - e.y) < 10 && !(o.type === 'turret' && !o.up)) { damage(o, 2, e.x - e.vx, e.y - e.vy); e.dead = true; break; } }
        else if (Math.abs(e.x - p.x) < 6 && Math.abs(e.y - (p.y - 7)) < 8) { e.dead = true; hurt(1, e.x - e.vx, e.y - e.vy); }
        continue;
      }
      if (!e.enemy) continue;
      if (e.kt > 0) { e.kt -= dt; move(e, e.kvx * dt, e.kvy * dt); }
      else if (!frozen) {
        const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy);
        if (e.type === 'ghost') {
          if (dist < 130 && dist > 1) move(e, dx / dist * 24 * dt, dy / dist * 24 * dt);
          else { e.wt -= dt; if (e.wt <= 0) { const a = Math.random() * 6.283; e.wx = Math.cos(a) * 12; e.wy = Math.sin(a) * 12; e.wt = 1.5 + Math.random() * 2; } move(e, e.wx * dt, e.wy * dt); }
        } else if (e.type === 'archer') {
          e.cd -= dt;
          if (dist < 170) {
            e.face = dx < 0 ? -1 : 1;
            if (Math.abs(dy) > 4) move(e, 0, Math.sign(dy) * 38 * dt);
            else if (e.cd <= 0) { e.cd = 1.9; add.push({ type: 'shot', kind: 'arrow', x: e.x + e.face * 8, y: e.y - 7, vx: e.face * 130, vy: 0, life: 2.2, t: 0 }); sfx(1200, 0.05, 'triangle', 0.03, -700); }
          }
        } else if (e.type === 'turret') {
          e.st += dt; const cyc = e.st % 4.6; e.up = cyc < 3;
          if (!e.up) e.shots = 0;
          else if (dist < 150 && e.shots < 3 && cyc > 0.9 + e.shots * 0.45) { e.shots++; const s = 85 / (dist || 1); add.push({ type: 'shot', kind: 'fire', x: e.x, y: e.y - 8, vx: dx * s, vy: (dy - 7 + 8) * s, life: 3, t: 0 }); sfx(260, 0.1, 'sawtooth', 0.03, 200); }
        }
      }
      if (e.type === 'turret' && !e.up) continue;
      if (!e.dead && Math.abs(e.x - p.x) < 10 && Math.abs(e.y - p.y) < 10) hurt(1, e.x, e.y);
    }
    st.ents = st.ents.filter(e => !e.dead).concat(add);
  }

  // ───────────── 小遊戲：彈弓打燈籠 ─────────────
  function startMini() {
    const p = st.p; p.x = 10 * T + 8; p.y = 8 * T + 14; p.dir = 1; p.atk = 0;
    st.mini = { shots: 3, hits: 0, stones: [], end: 0, targets: [{ x: 60, v: 70, hit: 0 }, { x: 160, v: -95, hit: 0 }, { x: 250, v: 120, hit: 0 }] };
  }
  function updateMini(dt) {
    const m = st.mini, p = st.p;
    for (const t of m.targets) { t.x += t.v * dt; if (t.x < 40) { t.x = 40; t.v = Math.abs(t.v); } if (t.x > 280) { t.x = 280; t.v = -Math.abs(t.v); } if (t.hit > 0) t.hit -= dt; }
    if (pressed.act && m.shots > 0 && !m.stones.length) { m.shots--; m.stones.push({ x: p.x, y: p.y - 14 }); sfx(800, 0.08, 'triangle', 0.04, -300); }
    for (const s of m.stones) {
      s.y -= 190 * dt;
      for (const t of m.targets) if (Math.abs(t.x - s.x) < 7 && Math.abs(s.y - 40) < 7) { s.dead = true; t.hit = 0.5; m.hits++; p.money += 20; sfx(988, 0.08); setTimeout(() => sfx(1319, 0.15), 80); }
      if (s.y < 30) s.dead = true;
    }
    m.stones = m.stones.filter(s => !s.dead);
    if (m.shots === 0 && !m.stones.length) { m.end += dt; if (m.end > 0.7) { const h = m.hits; st.mini = null; say([h ? `打中 ${h} 盞，賞銀 ${h * 20} 兩！客倌好身手。` : '可惜一盞都沒中，下次再來試試手氣。']); } }
  }

  // ───────────── 存檔 ─────────────
  function readSlot(i) { try { return JSON.parse(localStorage.getItem(SAVE_KEY + i)); } catch (e) { return null; } }
  function writeSlot(i) {
    const p = st.p;
    try { localStorage.setItem(SAVE_KEY + i, JSON.stringify({ hero: p.hero, map: st.map, x: p.x, y: p.y, dir: p.dir, hp: p.hp, maxHp: p.maxHp, mp: p.mp, money: p.money, tal: p.tal, pill: p.pill, basket: p.basket, flags: st.flags })); return true; } catch (e) { return false; }
  }
  function loadSlot(i) {
    const s = readSlot(i); if (!s) return false;
    st.flags = s.flags || {}; st.p = Object.assign(newPlayer(s.hero), { hp: s.hp, maxHp: s.maxHp, mp: s.mp, money: s.money, tal: s.tal, pill: s.pill, basket: s.basket || {} });
    loadMap(s.map, 0, 0, s.dir); st.p.x = s.x; st.p.y = s.y; camTarget(true); st.mode = 'play'; return true;
  }
  function updateSlots() {
    const sl = st.slots;
    if (pressed.up) { sl.sel = (sl.sel + 2) % 3; sfx(660, 0.04); } if (pressed.down) { sl.sel = (sl.sel + 1) % 3; sfx(660, 0.04); }
    if (pressed.esc) { st.slots = null; return; }
    if (pressed.act) {
      if (sl.mode === 'save') { sl.msg = writeSlot(sl.sel) ? '已儲存！' : '儲存失敗（瀏覽器不允許儲存）'; sfx(784, 0.15); }
      else if (readSlot(sl.sel)) { const i = sl.sel; st.slots = null; startFade(() => loadSlot(i)); } else sfx(120, 0.08);
    }
  }
  function drawSlots() {
    const sl = st.slots; bx.fillStyle = 'rgba(8,6,20,0.8)'; bx.fillRect(0, 0, W, H);
    text(sl.mode === 'save' ? '請選擇要儲存的位置' : '請選擇要讀取的進度', 160, 14, { size: 12, align: 'center', color: '#ffe066' });
    for (let i = 0; i < 3; i++) {
      const y = 38 + i * 46, s = readSlot(i); box(30, y, 260, 40);
      if (sl.sel === i) { bx.fillStyle = '#ffd23a'; bx.fillRect(34, y + 4, 3, 32); }
      text('進度 ' + (i + 1), 44, y + 6, { size: 10, color: '#ffe066' });
      if (s) {
        if (R3) bx.drawImage(R3.icon('hero' + s.hero), 66, y + 6, 32, 32); else bx.drawImage(spr.hero[s.hero][0][0], 46, y + 20);
        text(HERO[s.hero].name + '　' + G.maps[s.map].name, 100, y + 6, { size: 10 });
        for (let h = 0; h < s.maxHp / 2; h++) heart(s.hp >= (h + 1) * 2 ? 2 : s.hp === h * 2 + 1 ? 1 : 0, 100 + h * 10, y + 24);
        icon('coin', 190, y + 24); text('×' + s.money, 200, y + 22, { size: 9 });
      } else text('（空）', 100, y + 14, { size: 10, color: '#8f8fa8' });
    }
    text(sl.msg || 'Z 確定　Esc 返回', 160, 180, { size: 9, align: 'center', color: sl.msg ? '#8dff9a' : '#c9c9d8' });
  }

  // ───────────── 暫停選單 ─────────────
  const PAUSE = ['繼續遊戲', '釣魚圖鑑', '儲存進度', '回到標題'];
  function updatePause() {
    const pz = st.pause;
    const n = PAUSE.length; if (pressed.up) { pz.sel = (pz.sel + n - 1) % n; sfx(660, 0.04); } if (pressed.down) { pz.sel = (pz.sel + 1) % n; sfx(660, 0.04); }
    if (pressed.esc) { st.pause = null; return; }
    if (pressed.act) {
      if (pz.sel === 0) st.pause = null;
      else if (pz.sel === 1) st.book = true;
      else if (pz.sel === 2) st.slots = { mode: 'save', sel: 0 };
      else { st.pause = null; startFade(() => { st.mode = 'title'; st.menu = 0; }); }
    }
  }
  function drawPause() {
    bx.fillStyle = 'rgba(8,6,20,0.6)'; bx.fillRect(0, 0, W, H); box(100, 46, 120, 108);
    text('— 暫停 —', 160, 54, { size: 10, align: 'center', color: '#ffe066' });
    PAUSE.forEach((s, i) => text((st.pause.sel === i ? '▶ ' : '　') + s, 122, 74 + i * 18, { size: 10, color: st.pause.sel === i ? '#ffe066' : '#fff' }));
  }

  // ───────────── 標題與選角 ─────────────
  const MENU = ['開始新遊戲', '取回舊進度', '操作說明'];
  function updateTitle() {
    if (st.help) { if (pressed.act || pressed.esc) st.help = false; return; }
    if (pressed.up) { st.menu = (st.menu + 2) % 3; sfx(660, 0.04); } if (pressed.down) { st.menu = (st.menu + 1) % 3; sfx(660, 0.04); }
    if (pressed.act) { sfx(784, 0.08); if (st.menu === 0) st.mode = 'select'; else if (st.menu === 1) st.slots = { mode: 'load', sel: 0 }; else st.help = true; }
  }
  function drawTitle() {
    if (R3) { // 背景是 3D 的雲來鎮與兩位主角（r3d.renderTitle），這裡只加一層漸層讓文字好讀
      const g = bx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(8,6,30,0.6)'); g.addColorStop(0.42, 'rgba(8,6,30,0.08)'); g.addColorStop(1, 'rgba(8,6,30,0.4)');
      bx.fillStyle = g; bx.fillRect(0, 0, W, H);
    } else {
      for (let y = 0; y < 13; y++) for (let x = 0; x < 20; x++) { const c = y < 8 ? '.' : (y === 8 ? '_' : '~'); const t = tiles[c]; bx.drawImage(t.img[t.anim ? Math.floor(st.t * 2 + x) % t.img.length : (x * 7 + y * 13) % t.img.length], x * 16, y * 16); }
      for (let x = 0; x < 20; x++) if (x < 5 || x > 14) { bx.drawImage(tiles[x % 2 ? 'T' : 'B'].img[0], x * 16, 16); bx.drawImage(tiles['T'].img[0], x * 16, 96); }
      bx.fillStyle = 'rgba(8,6,30,0.45)'; bx.fillRect(0, 0, W, H);
      bx.imageSmoothingEnabled = false;
      const f = [0, 1, 0, 2][Math.floor(st.t * 5) % 4];
      bx.drawImage(spr.hero[0][3][f], 58, 86, 48, 48); bx.drawImage(spr.hero[1][2][f], 214, 86, 48, 48);
    }
    text('雲來奇譚', 160, 22, { size: 30, align: 'center', color: '#ffe066' });
    text('悟空與龍女的小冒險', 160, 60, { size: 10, align: 'center', color: '#ffd0dc' });
    if (st.help) {
      box(40, 68, 240, 118);
      ['方向鍵／WASD：移動', 'Z／空白鍵：攻擊、對話、確定', 'X：法術（消耗法力）', 'C：定身符　　V：仙丹（回復體力）', 'F：釣魚（要先拿到釣竿，面向水邊）', 'Esc：暫停選單（儲存、釣魚圖鑑）'].forEach((s, i) => text(s, 54, 76 + i * 15, { size: 10 }));
      text('按 Z 返回', 160, 170, { size: 9, align: 'center', color: '#c9c9d8' });
    } else {
      box(104, 98, 112, 70);
      MENU.forEach((s, i) => text((st.menu === i ? '▶ ' : '　') + s, 116, 108 + i * 18, { size: 11, color: st.menu === i ? '#ffe066' : '#fff' }));
      text('方向鍵選擇　Z 確定', 160, 182, { size: 9, align: 'center', color: '#c9c9d8' });
    }
  }
  function updateSelect() {
    if (pressed.left || pressed.right) { st.heroSel ^= 1; sfx(660, 0.04); }
    if (pressed.esc) st.mode = 'title';
    if (pressed.act) { sfx(784, 0.1); startFade(() => { st.flags = {}; st.p = newPlayer(st.heroSel); loadMap('hub', 19, 21, 1); st.mode = 'play'; say(['聽說雲來鎮一帶妖怪作亂，百姓不得安寧。', '先去找廣場上的土地公打聽消息吧。']); }); }
  }
  function drawSelect() {
    if (R3) { // 主角模型站在 3D 舞台上（r3d.renderSelect），這裡只畫文字
      text('請選擇主角上場', 160, 16, { size: 14, align: 'center', color: '#ffe066' });
      for (let i = 0; i < 2; i++) {
        const on = st.heroSel === i, x = 92 + i * 136;
        text((on ? '▶ ' : '') + HERO[i].name + (on ? ' ◀' : ''), x, 146, { size: 12, align: 'center', color: on ? '#ffe066' : '#9a9ab8' });
      }
      box(36, 162, 248, 18); text(HERO[st.heroSel].desc, 160, 166, { size: 9, align: 'center' });
      text('← → 選擇　Z 確定　Esc 返回', 160, 186, { size: 9, align: 'center', color: '#c9c9d8' });
      return;
    }
    bx.fillStyle = '#141032'; bx.fillRect(0, 0, W, H);
    text('請選擇主角上場', 160, 16, { size: 14, align: 'center', color: '#ffe066' });
    bx.imageSmoothingEnabled = false;
    for (let i = 0; i < 2; i++) {
      const x = 44 + i * 136; box(x, 46, 96, 104);
      if (st.heroSel === i) { bx.fillStyle = '#ffd23a'; bx.fillRect(x + 4, 142, 88, 3); }
      const f = st.heroSel === i ? [0, 1, 0, 2][Math.floor(st.t * 6) % 4] : 0;
      bx.drawImage(spr.hero[i][0][f], x + 24, 58, 48, 48);
      text(HERO[i].name, x + 48, 116, { size: 12, align: 'center', color: st.heroSel === i ? '#ffe066' : '#c9c9d8' });
    }
    text(HERO[st.heroSel].desc, 160, 160, { size: 9, align: 'center' });
    text('← → 選擇　Z 確定　Esc 返回', 160, 182, { size: 9, align: 'center', color: '#c9c9d8' });
  }

  // ───────────── 繪製：遊戲中 ─────────────
  function drawWorld() {
    const cx = Math.round(st.cam.x), cy = Math.round(st.cam.y), p = st.p;
    bx.fillStyle = '#0c0a12'; bx.fillRect(0, 0, W, H);
    const x0 = Math.floor(cx / T), y0 = Math.floor(cy / T), wf = Math.floor(st.t * 2.5);
    for (let ty = y0; ty <= y0 + 13; ty++) for (let tx = x0; tx <= x0 + 20; tx++) {
      const c = tileAt(tx, ty); if (!c) continue; const t = tiles[c];
      bx.drawImage(t.img[t.anim ? wf % t.img.length : (tx * 7 + ty * 13) % t.img.length], tx * T - cx, ty * T - cy);
    }
    const list = st.ents.concat([Object.assign({ isP: true }, p)]).sort((a, b) => (a.type === 'fx' ? 1e6 : a.y) - (b.type === 'fx' ? 1e6 : b.y));
    for (const e of list) {
      const x = Math.round(e.x - cx), y = Math.round(e.y - cy);
      if (x < -24 || y < -24 || x > W + 24 || y > H + 24) continue;
      if (e.isP) { drawPlayer(x, y); continue; }
      if (e.flash > 0 && Math.floor(e.flash * 30) % 2) continue;
      switch (e.type) {
        case 'npc': bx.drawImage(spr.npc[e.spr], x - 8, y - 15); break;
        case 'sign': bx.drawImage(spr.sign, x - 8, y - 15); break;
        case 'chest': bx.drawImage(spr.chest[e.open ? 1 : 0], x - 8, y - 15); break;
        case 'ghost': bx.globalAlpha = 0.88; bx.drawImage(spr.ghost[Math.floor(e.t * 4) % 2], x - 8, y - 16 + Math.round(Math.sin(e.t * 4) * 1.5)); bx.globalAlpha = 1; break;
        case 'archer': bx.drawImage(spr.archer[e.face < 0 ? 0 : 1], x - 8, y - 15); break;
        case 'turret': bx.drawImage(spr.turret[e.up ? 0 : 1], x - 8, y - 15); break;
        case 'shot': if (e.kind === 'arrow') bx.drawImage(spr.arrow[e.vx < 0 ? 0 : 1], x - 6, y - 2); else bx.drawImage(spr[e.kind], x - 4, y - 4); break;
        case 'pick': if (e.life > 2 || Math.floor(e.t * 10) % 2) { const im = spr[e.kind]; bx.drawImage(im, x - (im.width >> 1), y - im.height - Math.round(Math.abs(Math.sin(e.t * 5)) * 2)); } break;
        case 'fx': drawFx(e, x, y); break;
      }
    }
    if (st.freeze > 0) { bx.fillStyle = 'rgba(120,160,255,0.14)'; bx.fillRect(0, 0, W, H); }
  }
  function drawFx(e, x, y) {
    const k = e.t / 0.45;
    if (e.kind === 'puff') { bx.fillStyle = `rgba(255,255,255,${1 - k})`; for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5, r = 3 + k * 9, s = Math.max(1, 5 - k * 4); bx.fillRect(Math.round(x + Math.cos(a) * r - s / 2), Math.round(y + Math.sin(a) * r - s / 2 - k * 6), s, s); } }
    else if (e.kind === 'spark') { bx.fillStyle = '#fff6c0'; for (let i = 0; i < 6; i++) { const a = i * 1.047, r = 2 + k * 10; bx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1); } }
    else { bx.fillStyle = '#49a851'; for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 2 + k * 12; bx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r + k * k * 8), 2, 1); } }
  }
  function drawPlayer(x, y) {
    const p = st.p; if (p.inv > 0 && Math.floor(p.inv * 14) % 2) return;
    const D = DIRS[p.dir], atk = p.atk > 0, f = atk ? 1 : [0, 1, 0, 2][Math.floor(p.walk) % 4];
    const weapon = () => { if (!atk && !st.mini) return; for (let i = 3; i <= 12; i++) { bx.fillStyle = p.hero === 0 ? (i > 10 || i < 5 ? '#ffd23a' : '#d8342c') : (i < 5 ? '#ffd23a' : '#e4ecf4'); const sxp = st.mini ? 0 : 1; bx.fillRect(x + D[0] * i + (D[1] ? (p.dir === 0 ? -5 : 4) * sxp : 0), y - 6 + D[1] * i + (D[0] ? 1 : 0), D[0] ? 1 : (p.hero ? 1 : 2), D[1] ? 1 : (p.hero ? 1 : 2)); } };
    if (p.dir === 1 && !st.mini) weapon();
    bx.drawImage(spr.hero[p.hero][p.dir][f], x - 8, y - 15);
    if (p.dir !== 1 && !st.mini) weapon();
    if (p.atk > 0.12) bx.drawImage(spr.slash[p.dir], x + D[0] * 13 - 12, y - 7 + D[1] * 13 - 12);
    if (p.spin > 0) { const d = Math.floor(p.spin * 25) % 4, o = [0, 3, 1, 2]; for (let i = 0; i < 2; i++) { const dd = o[(d + i * 2) % 4], E = DIRS[dd]; bx.drawImage(spr.slash[dd], x + E[0] * 17 - 12, y - 7 + E[1] * 17 - 12); } }
    const fi = st.fishing;
    if (fi && fi.phase === 'caught') { const im = fishImg(fi.fish); bx.drawImage(im, x - (im.width >> 1), y - 28); }
    else if (fi) {
      const tx = x + D[0] * 11 + (D[1] ? 5 : 0), ty = y - 17 + (D[1] > 0 ? 3 : 0);
      pxLine(x + D[0] * 3 + (D[1] ? 4 : 0), y - 7, tx, ty, '#c9a24a');
      const fx = Math.round(fi.vx - st.cam.x), fy = Math.round(fi.vy - st.cam.y - fi.vh);
      pxLine(tx, ty, fx, fy, 'rgba(240,240,240,0.85)');
      if (fi.phase !== 'cast') { bx.fillStyle = 'rgba(200,230,255,0.7)'; const r = 3 + Math.floor((st.t * (fi.phase === 'wait' ? 3 : 8)) % 3); bx.fillRect(fx - r, Math.round(fi.vy - st.cam.y) + 1, r * 2 + 1, 1); }
      if (fi.vh > -3) { bx.fillStyle = '#e8402f'; bx.fillRect(fx - 1, fy - 2, 3, 2); bx.fillStyle = '#ffffff'; bx.fillRect(fx - 1, fy, 3, 1); }
    }
  }
  function pxLine(x0, y0, x1, y1, col) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); bx.fillStyle = col;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx2 = x0 < x1 ? 1 : -1, sy2 = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let i = 0; i < 400; i++) { bx.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx2; } if (e2 <= dx) { e += dx; y0 += sy2; } }
  }
  function drawHud() {
    const p = st.p;
    if (R3) { const g = bx.createLinearGradient(0, 0, 0, 30); g.addColorStop(0, 'rgba(10,8,30,0.55)'); g.addColorStop(1, 'rgba(10,8,30,0)'); bx.fillStyle = g; bx.fillRect(0, 0, W, 30); }
    for (let h = 0; h < p.maxHp / 2; h++) heart(p.hp >= (h + 1) * 2 ? 2 : p.hp === h * 2 + 1 ? 1 : 0, 6 + h * 10, 4);
    text('法力', 6, 14, { size: 8 }); bx.fillStyle = '#1a1020'; bx.fillRect(27, 16, 62, 7); bx.fillStyle = '#3a2a5a'; bx.fillRect(28, 17, 60, 5);
    bx.fillStyle = '#b06cf0'; bx.fillRect(28, 17, Math.round(p.mp * 0.6), 5); bx.fillStyle = '#dcb4ff'; bx.fillRect(28, 17, Math.round(p.mp * 0.6), 1);
    if (R3) box(134, 3, 20, 20);
    else { bx.fillStyle = '#ffd23a'; bx.fillRect(134, 3, 20, 20); bx.fillStyle = '#7a4a1e'; bx.fillRect(135, 4, 18, 18); bx.fillStyle = '#1b2a5c'; bx.fillRect(136, 5, 16, 16); }
    if (st.flags.token) icon('token', 138, 6);
    icon('tal', 166, 5); text('×' + p.tal, 176, 5, { size: 9 });
    icon('pill', 206, 5); text('×' + p.pill, 216, 5, { size: 9 });
    icon('coin', 250, 6); text('×' + p.money, 260, 5, { size: 9 });
    let fishN = 0; for (const k in p.basket) fishN += p.basket[k];
    if (fishN) { fishIcon('crucian', 247, 15, 13); text('×' + fishN, 260, 17, { size: 9 }); }
    if (st.toast) text(st.toast.s, 160, 32, { size: 11, align: 'center', color: '#ffe066' });
  }
  function bar(x, y, w, h, v, col) {
    bx.fillStyle = '#1a1020'; bx.fillRect(x - 1, y - 1, w + 2, h + 2); bx.fillStyle = '#3a2a4a'; bx.fillRect(x, y, w, h);
    bx.fillStyle = col; bx.fillRect(x, y, Math.max(0, Math.min(1, v)) * w, h); bx.fillStyle = 'rgba(255,255,255,0.35)'; bx.fillRect(x, y, Math.max(0, Math.min(1, v)) * w, 1);
  }
  function drawFishUI() {
    const f = st.fishing, p = st.p;
    if (f.phase === 'cast' || f.phase === 'wait') text('靜待浮標下沉……（按 Z 收竿）', 160, 184, { size: 9, align: 'center', color: '#c9e8ff' });
    else if (f.phase === 'bite') {
      const s = toScreen(p.x, p.y, 30), big = 16 + Math.abs(Math.sin(st.t * 20)) * 4;
      text('！', s.x, s.y - big, { size: big, align: 'center', color: '#ff5a3a' });
      text('上鉤了！快按 Z 拉竿！', 160, 176, { size: 12, align: 'center', color: '#ffe066' });
    } else if (f.phase === 'reel') {
      box(70, 150, 180, 44);
      const tc = f.ten < 0.6 ? '#6ad86a' : f.ten < 0.85 ? '#ffd23a' : (Math.floor(st.t * 12) % 2 ? '#ff4a3a' : '#ff9a8a');
      text('張力', 80, 156, { size: 9 }); bar(106, 159, 132, 6, f.ten, tc);
      text('收線', 80, 172, { size: 9 }); bar(106, 175, 132, 6, f.prog, '#5ad0ff');
      text(f.strug ? '魚在掙扎！先放開 Z！' : '按住 Z 收線', 160, 132, { size: 11, align: 'center', color: f.strug ? '#ff6a5a' : '#ffffff' });
    } else if (f.phase === 'caught') {
      const F = G.fish[f.fish];
      box(56, 130, 208, 62);
      fishIcon(f.fish, 64, 137, 46);
      text(`釣到了「${F.name}」！`, 118, 137, { size: 11, color: '#ffe066' });
      text(`長 ${f.size} 公分　` + (F.val ? `可賣 ${F.val} 兩` : '賣不了錢……'), 118, 153, { size: 9 });
      if (f.first || f.newRec) text(f.first ? '★ 新種類！已記入圖鑑' : '★ 刷新最大紀錄！', 118, 167, { size: 9, color: '#8dff9a' });
      if (f.t > 0.4) text('Z 繼續', 254, 179, { size: 8, align: 'right', color: '#c9c9d8' });
    }
  }
  function drawBook() {
    const book = st.flags.book || {}, kinds = Object.keys(G.fish), n = kinds.filter(k => book[k]).length;
    bx.fillStyle = 'rgba(8,6,20,0.85)'; bx.fillRect(0, 0, W, H);
    text(`釣魚圖鑑　${n}／${kinds.length}`, 160, 8, { size: 12, align: 'center', color: '#ffe066' });
    text('Z／Esc 返回', 312, 10, { size: 8, align: 'right', color: '#c9c9d8' });
    kinds.forEach((k, i) => {
      const F = G.fish[k], x = 10 + (i % 4) * 76, y = 28 + Math.floor(i / 4) * 76, cx = x + 36, got = !!book[k];
      box(x, y, 72, 72);
      fishIcon(k, cx - 18, y + 5, 36, got);
      text(got ? F.name : '？？？', cx, y + 42, { size: 9, align: 'center', color: got ? (F.rare ? '#ffd23a' : '#ffffff') : '#8f8fa8' });
      text(got ? `最大 ${book[k]} 公分` : (F.spot === 'pond' ? '雲來鎮池塘' : '赤沙河'), cx, y + 56, { size: 8, align: 'center', color: '#c9c9d8' });
    });
    const status = !st.flags.rod ? '還沒有釣竿：去找雲來鎮池塘邊的老漁翁' : st.flags.goldHook ? '已持有「金魚鉤」' : '全部釣到後，去找老漁翁看看';
    text(status, 160, 184, { size: 9, align: 'center', color: '#c9e8ff' });
  }
  function drawMini() {
    const m = st.mini, cy = Math.round(st.cam.y);
    if (R3) { text('彈丸 ×' + m.shots + '　看準時機按 Z 發射', 160, 182, { size: 10, align: 'center', color: '#ffe066' }); return; } // 燈籠和彈丸由 3D 場景畫
    bx.fillStyle = '#3a2416'; bx.fillRect(36, 30 - cy, 248, 2);
    for (const t of m.targets) bx.drawImage(t.hit > 0 ? spr.lanternHit : spr.lantern, Math.round(t.x) - 6, 32 - cy);
    bx.fillStyle = '#d0d4dc'; for (const s of m.stones) bx.fillRect(Math.round(s.x) - 1, Math.round(s.y) - cy, 3, 3);
    text('彈丸 ×' + m.shots + '　看準時機按 Z 發射', 160, 122, { size: 10, align: 'center', color: '#ffe066' });
  }

  // ───────────── 主迴圈 ─────────────
  function update(dt) {
    st.t += dt; if (st.toast) { st.toast.t -= dt; if (st.toast.t <= 0) st.toast = null; }
    if (st.fade) { const f = st.fade; f.t += dt; if (f.phase === 0 && f.t >= 0.3) { f.phase = 1; f.t = 0; f.cb(); } else if (f.phase === 1 && f.t >= 0.3) st.fade = null; return; }
    if (st.slots) return updateSlots();
    if (st.book) { if (pressed.act || pressed.esc) { st.book = false; sfx(440, 0.05); } return; }
    if (st.mode === 'title') return updateTitle();
    if (st.mode === 'select') return updateSelect();
    if (st.dialog) return updateDialog(dt);
    if (st.pause) return updatePause();
    if (st.mini) return updateMini(dt);
    updatePlay(dt);
  }
  function draw() {
    if (R3) {
      // 3D 場景畫在底層的 WebGL 畫布；介面直接以高解析度畫在上層透明畫布
      if (st.mode === 'title') R3.renderTitle(st); else if (st.mode === 'select') R3.renderSelect(st); else R3.renderPlay(st);
      sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, cv.width, cv.height);
      bx = sx; sx.setTransform(S, 0, 0, S, 0, 0); sx.imageSmoothingEnabled = true;
    }
    if (st.mode === 'title') drawTitle();
    else if (st.mode === 'select') drawSelect();
    else {
      if (R3) { if (st.freeze > 0) { bx.fillStyle = 'rgba(120,160,255,0.16)'; bx.fillRect(0, 0, W, H); } } else drawWorld();
      if (st.mini) drawMini(); drawHud(); if (st.fishing) drawFishUI(); if (st.dialog) drawDialog(); if (st.pause) drawPause(); if (st.book) { texts.length = 0; drawBook(); }
    }
    if (st.slots) { texts.length = 0; drawSlots(); }
    if (R3) sx.setTransform(1, 0, 0, 1, 0, 0);
    else { sx.imageSmoothingEnabled = false; sx.drawImage(buf, 0, 0, W * S, H * S); }
    flushText();
    if (st.fade) { const f = st.fade, a = f.phase === 0 ? f.t / 0.3 : 1 - f.t / 0.3; sx.fillStyle = `rgba(0,0,0,${Math.max(0, Math.min(1, a))})`; sx.fillRect(0, 0, cv.width, cv.height); }
  }
  let last = 0;
  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    update(dt); draw(); for (const k in pressed) pressed[k] = false;
    requestAnimationFrame(frame);
  }

  // 開發用：index.html?map=forest&hero=1&x=30&y=23 直接進入指定地圖
  const q = new URLSearchParams(location.search);
  if (q.get('map') && G.maps[q.get('map')]) {
    const d = G.maps[q.get('map')], ex = Object.values(G.maps).flatMap(m => m.exits).find(e => e.to === q.get('map'));
    st.p = newPlayer(+q.get('hero') || 0); st.p.mp = 100; if (q.get('flags')) q.get('flags').split(',').forEach(f => st.flags[f] = true);
    loadMap(q.get('map'), +(q.get('x') || (ex ? ex.tx : 2)), +(q.get('y') || (ex ? ex.ty : 2)), 0); st.mode = 'play';
    if (q.get('atk')) { st.p.dir = +q.get('atk') - 1; st.p.atk = 0.3; }
    if (q.get('mini')) startMini();
  } else if (q.get('mode')) st.mode = q.get('mode');
  requestAnimationFrame(frame);
})();
