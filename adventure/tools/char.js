// 角色圖（在 play_t.html 裡跑，char_docs.sh 用）：主角每個動作、鎮上人物、守門石獸、妖怪、魔王，跟遊戲裡一樣打光，畫在透明底上
//   會動的做成一排影格（n 格），網頁用 CSS 播放。妖怪的動作是好幾個週期疊在一起的，所以自動找「第幾格跟第一格最像」當作循環的長度
//   順便印出每種妖怪出沒的地圖、血量、每座迷宮的魔王血量和鑰匙數，給 char_docs.js 填進說明文字。印成 JSON
(() => { try {
  const R = G.R, W = G.world, res = { img: {}, mob: {}, dun: {} };
  const base = Object.assign({}, G.st, { fishing: null, hold: null, dialog: null });
  const pix = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  function bbox(cs) { // 所有影格共用的外框（才不會一格一格跳動）；門檻放低，身上的光暈才不會被切成方形
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const w = cs[0].width;
    for (const c of cs) { const d = pix(c); for (let i = 3; i < d.length; i += 4) if (d[i] > 6) { const p = i >> 2, x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  }
  const raw = CanvasRenderingContext2D.prototype;
  function sheet(cs, fps) {
    const b = bbox(cs); if (!b) return null; const [x, y, w, h] = b, o = document.createElement('canvas'); o.width = w * cs.length; o.height = h; const g = o.getContext('2d');
    cs.forEach((c, i) => g.putImageData(c.getContext('2d').getImageData(x, y, w, h), i * w, 0));
    return { n: cs.length, w, h, fps, src: o.toDataURL('image/png') };
  }
  // ── 主角 ──
  const hero = (h, dir, o, t) => W.figHero(Object.assign({}, base, { t, fishing: o.fishing || null, p: Object.assign({}, G.st.p, { hero: h, dir, walk: 0, atk: 0, whirl: 0, pole: null, inv: 0, chg: false, chargeK: 0, pushAt: -9, spin: 0, cloak: 0, dk: false }, o) }), 112, 88, 56, 62);
  const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  for (const h of [0, 1]) {
    const put = (k, cs, fps) => { res.img['hero' + h + '_' + k] = sheet(cs, fps); };
    for (let d = 0; d < 4; d++) put('dir' + d, [hero(h, d, {}, 0.01)], 0);
    [['f', 0], ['b', 1], ['s', 3]].forEach(([k, d]) => { put('idle_' + k, seq(32, i => hero(h, d, {}, (i + 0.5) / 8)), 8); put('walk_' + k, h ? seq(8, i => hero(h, d, { walk: (i + 0.5) / 2 }, 1)) : seq(12, i => hero(0, d, { pose: ['walk', i] }, 1)), h ? 12 : 24); });
    if (!h) { // 悟空（monkey.js）另外有衝刺的小跑、舉寶物，拿武器的動作往左往右是不同的圖
      put('dash', seq(12, i => hero(0, 3, { pose: ['dash', i] }, 1)), 40); put('hold', seq(16, i => hero(0, 0, { pose: ['hold', i] }, 1)), 10);
      [['l', 2], ['r', 3]].forEach(([k, d]) => put('chgw_' + k, seq(12, i => hero(0, d, { pose: ['chgw', i], chg: true, chargeK: 1 }, 20 + i / 24)), 24));
      put('atk_l', seq(20, i => { const s = i / 30; return hero(0, 2, { atk: Math.max(0, 0.3 - s) }, 170 + s); }), 24);
    }
    // 攻擊：照遊戲的時間（0.3 秒揮完、0.14 秒收勢），每 1/30 秒一格，後面停一下再重來
    [['f', 0], ['s', 3]].forEach(([k, d]) => { const T0 = 100 + h * 10 + d; put('atk_' + k, seq(20, i => { const s = i / 30; return hero(h, d, { atk: Math.max(0, 0.3 - s) }, T0 + s); }), 24); });
    put('chg', seq(12, i => hero(h, 0, { chg: true, chargeK: 1 }, 20 + (i + 0.5) / 14)), 14);
    put('whirl', seq(16, i => hero(h, 3, { whirl: 1 - i / 16, whirlMax: 1, whirlA: 0 }, 30)), h ? 40 : 30);
    put('push', seq(8, i => hero(h, 3, { pushAt: 40 + (i + 0.5) / 9 }, 40 + (i + 0.5) / 9)), 9);
    put('hurt', [hero(h, 0, { inv: 1 }, 50), hero(h, 0, { inv: 0.9 }, 50)], 5);
    const px = 56 / G.K, py = 62 / G.K; // 釣魚線從手連到浮標：把主角放在畫面 (56, 62) 對應的世界座標
    put('fish', seq(16, i => hero(h, 3, { x: px, y: py, fishing: { phase: 'wait', bx: px + 26, by: py, vx: px + 26, vy: py, vh: 0, t: 1 } }, 60 + (i + 0.5) / 8)), 8);
  }
  // ── 妖怪、魔王、鎮上人物 ──
  function loop(mk, w, h, px, py, fps, max) {
    const st = Object.assign({}, base), cs = seq(max + 1, i => { const t = 4 + i / fps, e = mk(); e.t = t; if (e.seed !== undefined) e.seed = 0; return W.figEnt(Object.assign(st, { t }), e, w, h, px, py); });
    const D = cs.map(pix), diff = (a, b) => { let s = 0; for (let i = 3; i < a.length; i += 8) s += Math.abs(a[i] - b[i]) + Math.abs(a[i - 2] - b[i - 2]); return s; };
    let mx = 0; for (let i = 1; i <= max; i++) mx = Math.max(mx, diff(D[0], D[i])); if (!mx) return sheet([cs[0]], 0); // 完全不動：一格就好
    let best = max, bs = 1e18; for (let n = 8; n <= max; n++) { const s = diff(D[0], D[n]) + diff(D[1], D[Math.min(max, n + 1)]) * (n < max ? 1 : 1.2); if (s < bs) { bs = s; best = n; } }
    return sheet(cs.slice(0, best), fps);
  }
  const rnd = Math.random; let sd = 7; Math.random = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; }; // 亂數固定：每次匯出都一樣
  const reset = () => { sd = 7; };
  const MOB = G.dev.BESTIARY.map(b => b[0]);
  for (const t of MOB) res.img['mob_' + t] = loop(() => { reset(); const e = G.dev.spawn({ type: t, x: 0, y: 0 }); return Object.assign(e, { flash: 0 }, G.dev.ICON_POSE[t] || {}); }, 120, 120, 60, 96, 12, 24);
  for (const t of ['shoot', 'mudlet']) res.img['mob_' + t] = loop(() => ({ type: t, x: 0, y: 0, hp: 1, enemy: true, poison: t === 'mudlet', flash: 0, kt: 0, hop: 0.5, hopT: 0, wx: 0, wy: 0, wt: 0 }), 120, 120, 60, 96, 12, 24);
  const BP = { bamboo: {}, catfish: { state: 'idle' }, crow: {}, wolf: { state: 'prowl' }, general: { state: 'walk' }, queen: { state: 'walk' }, drum: { state: 'walk' }, toad: {}, mecha: { state: 'walk' }, demon: { state: 'hover' } };
  for (const k in BP) res.img['boss_' + k] = loop(() => { reset(); const e = G.dev.spawn({ type: 'boss', kind: k, name: k, x: 0, y: 0, pool: [0, 0, 10, 5] }); return Object.assign(e, { flash: 0, state: 'idle', vis: 1, under: false, shake: 0, st: 0.5, dead: false, air: k === 'crow' || k === 'demon' ? 6 : 0 }, BP[k]); }, 180, 180, 90, 140, 10, 20);
  for (const k of G.faceKeys) res.img['face_' + k] = sheet([G.face(k)], 0); // 對話框的大頭像
  for (const s of ['elder', 'villager', 'owner', 'merchant', 'innkeeper', 'fisher']) res.img['npc_' + s] = loop(() => ({ type: 'npc', spr: s, x: 0, y: 0 }), 80, 80, 40, 60, 8, 16);
  Math.random = rnd;
  // 魚和道具：確認文件裡的圖跟遊戲現在的一樣（char_docs.js 直接換上，沒變的檔名不會變）
  const one = im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').putImageData(im.getContext('2d').getImageData(0, 0, im.width, im.height), 0, 0); return { n: 1, w: im.width, h: im.height, fps: 0, src: c.toDataURL('image/png') }; };
  for (const f in G.fish) res.img['fish_' + f] = one(G.fishImg(f));
  const S = G.spr, ic = { key: S.key, bigkey: S.bigkey, dmap: S.dmap, compass: S.compass, token: S.token, coin: S.coin, orb: S.orb, hpick: S.hpick, hsmall: S.hsmall, peach: S.peach, peachbit: S.peachBit, red: S.gourdR, green: S.gourdG, gourds: S.gourdE, windpearl: S.itemPearl, poisonpearl: S.itemPearlG, wheel: S.itemWheel, jindou: S.itemJindou, rod: S.itemRod, goldHook: S.itemHook };
  for (const k of ['bomb', 'pole', 'water', 'fire', 'cloud', 'ice', 'mirror', 'lamp', 'cloak', 'fan', 'flag', 'vase', 'ring']) ic[k] = S['item' + k[0].toUpperCase() + k.slice(1)];
  for (const k in ic) res.img['item_' + k] = ic[k] ? one(ic[k]) : null;
  // ── 資料 ──
  for (const t of MOB) { const e = G.dev.spawn({ type: t, x: 0, y: 0 }); res.mob[t] = { hp: e.hp, maps: Object.keys(G.maps).filter(m => m !== 'ztest' && G.maps[m].ents.some(q => q.type === t)).map(m => ({ n: G.maps[m].name, dun: !!G.maps[m].dungeon })) }; }
  for (const m in G.maps) if (G.maps[m].dungeon && m !== 'ztest') { const d = G.maps[m], b = d.ents.find(e => e.type === 'boss' && !e.guard); res.dun[b.kind || 'bamboo'] = { n: d.name, hp: d.bossHp, keys: d.ents.filter(e => e.type === 'chest' && e.item === 'key').length, pots: d.ents.filter(e => e.type === 'pot' && e.key).length }; }
  res.fish = G.fish; res.bestiary = MOB.length;
  out('JSON' + JSON.stringify(res) + 'END');
} catch (err) { out('ERR ' + err.message + ' ' + (err.stack || '').split('\n').slice(1, 3).join(' ')); } })();
