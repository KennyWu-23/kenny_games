// 全流程檢查（在 play_t.html 裡跑；progress.sh 用）
// 模擬一個新存檔照順序破關：從雲來鎮出發，只用「到目前為止拿得到的道具」，一座一座確認
//   ① 走得到這座迷宮　② 拿得到這座的寶物　③ 有了寶物之後每間房間、每個寶箱、魔王都到得了　④ 打得倒魔王、拿得到魔王的獎勵
// 所有地圖（野外、店家、迷宮）一起算，出入口、登雲台、樓梯、升降台、掉洞、流沙漩渦都會接過去。
// 近似的地方（這支抓不到的問題）：急流和輸送帶當成雙向都走得通、石墩都當成推得到位、妖怪都打得倒（魔王要有剋牠的道具）、
//   跳躍和衝刺只看直線距離、遠距離打開關／點燭台不看中間有沒有東西擋。
(() => { try {
  const M = G.maps, T = G.tiles, RW = 20, RH = 12, out_ = [];
  const say = s => out_.push(s);
  // 每座迷宮的寶物（寶物房）和獎勵（魔王房的寶箱），照地圖資料自動抓
  const DUNS = ['cellar', 'palace', 'lavacave', 'icepalace', 'tomb', 'sandcity', 'tower', 'bogcave', 'gearworks', 'cloudpalace'];
  const SKIP = /^(key|money|dmap|compass|peachbit|bigkey|gourd)$/;
  const roomOf = e => Math.floor(e.x / RW) + ',' + Math.floor(e.y / RH);
  const STAGE = DUNS.map(name => {
    const d = M[name], boss = d.ents.find(e => e.type === 'boss' && !e.guard), br = boss && roomOf(boss);
    const its = d.ents.filter(e => e.type === 'chest' && e.item && !SKIP.test(e.item));
    return { name, boss, treasure: its.find(e => roomOf(e) !== br), reward: its.find(e => roomOf(e) === br) };
  });
  const NAME = {}; for (const k in M) NAME[k] = M[k].name;
  // 魔王要用哪些道具才打得倒：本尊用自己那座的寶物；幻天魔君要四種破結界的道具
  const BOSS_NEED = { demon: ['water', 'fire', 'vase', 'lamp'] };
  for (const s of STAGE) if (s.boss && s.treasure && !BOSS_NEED[s.boss.kind]) BOSS_NEED[s.boss.kind] = [s.treasure.item];

  let I = new Set(); // 目前有的道具和旗標
  const has = k => I.has(k);
  // 每張地圖目前的格子（機關觸發後會改）、開過的小鑰匙門、拿過的大鑰匙、觸發過的機關
  let grid, opened, bigkey, done;
  const reset = () => {
    grid = {}; opened = {}; bigkey = {}; done = new Set();
    for (const k in M) { grid[k] = M[k].base.map(r => r.slice()); for (const h of M[k].hidden || []) grid[k][h.y][h.x] = h.to; }
  };
  const at = (m, x, y) => grid[m][y] && grid[m][y][x];
  const inR = (r, x, y) => r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  function pass(m, x, y) {
    const c = at(m, x, y), d = M[m]; if (c == null) return false;
    if (inR(d.sentry, x, y) && !has('cloak') && !has('windpearl')) return false; // 守門石獸
    if (inR(d.gale, x, y) && !has('windpearl')) return false;                    // 山口的狂風
    switch (c) {
      case 'N': return !!bigkey[m];
      case 'q': case 'h': case '1': case 'b': return true;           // 清房柵門（房間到得了就當成打得完）、竹筍、草叢
      case 'I': case 'z': case '(': return has('fire');
      case 'v': return has('bomb');
      case 'M': return has('lamp');
      case 'Q': return has('mirror');
      case 'A': return has('fan');
      case '%': return has('ring');
      case 'a': return has('vase');
      case '~': return has('ice');
      case 'l': return !!(d.cool && has('water'));
      case '&': return has('poisonpearl') || (has('ice') && (d.freezeDeep === true || (Array.isArray(d.freezeDeep) && d.freezeDeep.includes(Math.floor(x / RW) + ',' + Math.floor(y / RH)))));
      case 'X': return has('token');
      case ';': case '0': return false;
    }
    const t = T[c]; return !!t && !t.solid && !t.fall;
  }
  // 跳躍（飛雲履：最多跳過 3 格）、衝刺（風火輪：最多衝過 4 格）
  const LEAP = ';~l&0y5', DASH = ';l0yO5';
  // 傳送：出入口、登雲台、樓梯、升降台、掉洞、流沙漩渦
  function exitsAt(m, x, y) {
    const r = [], d = M[m];
    for (const e of d.exits || []) if (x >= e.x && y >= e.y && x < e.x + (e.w || 1) && y < e.y + (e.h || 1)) r.push([e.to, e.tx, e.ty]);
    return r;
  }
  // 每一輪先把所有傳送點整理成表（地圖|x|y → 目的地），走路時直接查
  let WARP;
  function buildWarps() {
    WARP = new Map();
    const add = (m, x, y, to) => { const k = m + '|' + x + '|' + y; if (!WARP.has(k)) WARP.set(k, []); WARP.get(k).push(to); };
    for (const m in M) {
      const d = M[m];
      for (const s of d.stairs || []) { add(m, s[0], s[1], [m, s[2], s[3]]); add(m, s[2], s[3], [m, s[0], s[1]]); }
      if (has('flag')) for (const s of d.lifts || []) { add(m, s[0], s[1], [m, s[2], s[3]]); add(m, s[2], s[3], [m, s[0], s[1]]); }
      if (d.vortex) add(m, d.vortex.x, d.vortex.y, [d.vortex.to, d.vortex.tx, d.vortex.ty]);
      for (const e of d.ents) if (e.type === 'cloudpad') {
        const to = e.warp ? [m, e.warp[0], e.warp[1]] : e.to && (e.to !== 'skyway' || has('jindou')) ? [e.to, e.tx, e.ty] : null; if (!to) continue;
        const px = Math.floor(e.x), py = Math.floor(e.y);
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) add(m, px + dx, py + dy, to);
      }
    }
  }
  const warpsFrom = (m, x, y) => WARP.get(m + '|' + x + '|' + y) || [];
  function holeTo(m, x, y) {
    const d = M[m], rk = Math.floor(x / RW) + ',' + Math.floor(y / RH);
    const h = (d.holes || []).find(h => x >= h[0] && y >= h[1] && x < h[0] + h[2] && y < h[1] + h[3]);
    const to = h ? h[4] : d.drop && d.drop[rk]; if (!to) return null;
    const [rx, ry] = to.split(',').map(Number), lx = x % RW, ly = y % RH; let best = null, bd = 1e9;
    for (let yy = 2; yy <= 10; yy++) for (let xx = 1; xx <= 18; xx++) if (pass(m, rx * RW + xx, ry * RH + yy)) { const dd = Math.abs(xx - lx) + Math.abs(yy - ly); if (dd < bd) { bd = dd; best = [rx * RW + xx, ry * RH + yy]; } }
    return best;
  }
  // 單行道：力道比走路快的急流（currents 第 7 個數字 > 72）、輸送帶（80），逆著走不上去
  //   急流：水車倒轉過（rev）就兩個方向都能等到；地圖有 freezeFlow 時寒冰珠凍得住
  //   輸送帶：有風火輪衝得上去；齒輪環轉過的房間，輸送帶兩個方向都有
  const strongAt = (m, x, y) => { for (const c of M[m].currents || []) if (c[6] > 72 && x >= c[0] && y >= c[1] && x < c[0] + c[2] && y < c[1] + c[3]) return [c[4], c[5]]; return null; };
  const gearRev = (m, x, y) => (M[m].gears || []).some((g, i) => done.has(m + 'gr' + i) && (g.rooms || []).includes(Math.floor(x / RW) + ',' + Math.floor(y / RH)));
  function against(m, x, y, nx, ny, dx, dy) {
    for (const [px, py] of [[x, y], [nx, ny]]) {
      const v = strongAt(m, px, py);
      if (v && v[0] === -dx && v[1] === -dy && !done.has(m + 'rev') && !(M[m].freezeFlow && has('ice'))) return true;
      const c = at(m, px, py), b = T[c] && T[c].belt;
      if (b && b[0] === -dx && b[1] === -dy && !has('wheel') && !gearRev(m, px, py)) return true;
    }
    return false;
  }
  let seen;
  const K =(m, x, y) => m + '|' + x + '|' + y, S = (m, x, y) => seen.has(K(m, x, y));
  function bfs() {
    seen = new Set(); const q = []; buildWarps();
    const push = (m, x, y) => { if (!M[m]) return; const k = K(m, x, y); if (!seen.has(k)) { seen.add(k); q.push([m, x, y]); } };
    push('hub', 19, 21);
    while (q.length) {
      const [m, x, y] = q.shift(), d = M[m], W = d.base[0].length, H = d.base.length;
      for (const w of warpsFrom(m, x, y)) push(w[0], w[1], w[2]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, ex = exitsAt(m, nx, ny);
        if (ex.length) { for (const e of ex) push(e[0], e[1], e[2]); if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; }
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        if (at(m, nx, ny) === '0') { const t = holeTo(m, nx, ny); if (t) push(m, t[0], t[1]); }   // 掉下去；下面還要試跳過去
        if (pass(m, nx, ny)) { if (!against(m, x, y, nx, ny, dx, dy)) push(m, nx, ny); continue; }
        for (const [it, chars, max] of [['cloud', LEAP, 3], ['wheel', DASH, 4]]) {
          if (!has(it)) continue;
          for (let k = 1; k <= max; k++) {
            const gx = x + dx * k, gy = y + dy * k, c = at(m, gx, gy); if (c == null || !chars.includes(c)) break;
            const lx = x + dx * (k + 1), ly = y + dy * (k + 1); if (pass(m, lx, ly)) { push(m, lx, ly); break; }
          }
        }
      }
    }
  }
  // 打得到某一格：旁邊站得到；有伸縮棍可以隔 5 格、乾坤圈 6 格（同一排或同一列）
  const near = (m, x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.abs(dx) + Math.abs(dy) <= r && S(m, x + dx, y + dy)) return true; return false; };
  const line = (m, x, y, r) => { for (let k = 1; k <= r; k++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (S(m, x + dx * k, y + dy * k)) return true; return false; };
  const hit = (m, x, y) => near(m, x, y, 1) || (has('pole') && line(m, x, y, 5)) || (has('ring') && line(m, x, y, 6));
  const lightable = (m, x, y) => (has('fire') && (near(m, x, y, 1) || line(m, x, y, 7))) || (has('lamp') && near(m, x, y, 3));
  const stormy = (m, x, y) => { const d = M[m]; return !!((d.storm && y <= d.storm.y1) || (d.storms && d.storms.includes(Math.floor(x / RW) + ',' + Math.floor(y / RH)))); };
  const chargeable = (m, x, y) => near(m, x, y, 2) && (has('flag') || stormy(m, x, y));
  const roomSeen = (m, rx, ry) => { for (let y = ry * RH; y < (ry + 1) * RH; y++) for (let x = rx * RW; x < (rx + 1) * RW; x++) if (S(m, x, y)) return true; return false; };
  // 魔王、封印守衛身體大、有的在水池裡：離站得到的地方 4 格內就算打得到
  const guardOk = (m, flag) => { const g = M[m].ents.find(e => e.guard === flag); return g ? near(m, g.x, g.y, 4) && (BOSS_NEED[g.kind] || []).every(has) : true; };
  function needOk(m, n) {
    const d = M[m], [k, a, b] = n;
    switch (k) {
      case 'sw': { const c = M[m].base[b] && M[m].base[b][a]; return c === '*' ? has('vase') && (near(m, a, b, 1) || line(m, a, b, 7)) : hit(m, a, b); }
      case 'lt': return lightable(m, a, b);
      case 'ch': return chargeable(m, a, b);
      case 'pz': return has('vase') && (near(m, a, b, 1) || line(m, a, b, 7));
      case 'cr': return has('bomb') && near(m, a, b, 2);
      case 'pl': return (d.plates[a].need || []).every(([x, y]) => near(m, x, y, 1));
      case 'lg': return (d.lamps[a].need || []).every(([x, y]) => lightable(m, x, y));
      case 'pg': return (d.posts[a].need || []).every(([x, y]) => chargeable(m, x, y));
      case 'clr': return roomSeen(m, a, b);
      case 'f': return guardOk(m, a);
    }
    return true;
  }
  const apply = (m, id, set) => { if (done.has(id)) return false; done.add(id); for (const [x, y, c] of set || []) grid[m][y][x] = c; return true; };
  function mechanisms() {
    let ch = false;
    for (const m in M) {
      const d = M[m];
      (d.switches || []).forEach((s, i) => { if (s.toggle) return; if (hit(m, s.x, s.y) && (s.need || []).every(([x, y]) => hit(m, x, y))) ch = apply(m, m + 'sw' + i, s.set) || ch; });
      (d.plates || []).forEach((p, i) => { if (needOk(m, ['pl', i])) ch = apply(m, m + 'pl' + i, p.set) || ch; });
      (d.lamps || []).forEach((p, i) => { if (needOk(m, ['lg', i])) ch = apply(m, m + 'lg' + i, p.set) || ch; });
      (d.posts || []).forEach((p, i) => { if (needOk(m, ['pg', i])) ch = apply(m, m + 'pg' + i, p.set) || ch; });
      (d.mechs || []).forEach((p, i) => { if (p.need.every(n => needOk(m, n))) ch = apply(m, m + 'mk' + i, p.set) || ch; });
      (d.gears || []).forEach((g, i) => { if (hit(m, g.lever[0], g.lever[1])) ch = apply(m, m + 'gr' + i, [...(g.on || []), ...(g.off || [])].map(([x, y]) => [x, y, '/'])) || ch; });
      if (m === 'hub' && has('token')) ch = apply(m, 'gate', []) || ch;
      // 水車（4）：水龍珠的水彈打中就倒轉，整座迷宮的水流反過來
      if (has('water') && !done.has(m + 'rev')) { const g = grid[m]; for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) if (g[y][x] === '4' && (near(m, x, y, 1) || line(m, x, y, 7))) { ch = apply(m, m + 'rev', []) || ch; y = g.length; break; } }
    }
    return ch;
  }
  // 寶箱拿不拿得到：旁邊站得到，再看出現的條件
  function chestOk(m, e) {
    if (!near(m, e.x, e.y, 1)) return false;
    if (e.mech != null && !done.has(m + 'mk' + e.mech)) return false;
    if (e.pure && !has('vase')) return false;
    if (e.charge && !has('flag') && !stormy(m, e.x, e.y)) return false;
    return true;
  }
  // 小鑰匙：拿得到幾把，就開幾道旁邊站得到的鎖門（照找到的順序）
  //   FORCE = { map, allow }：鑰匙順序檢查用，這座迷宮只開 allow 裡的鎖門（CL[map] 的編號）
  let FORCE = null;
  const CL = {};
  for (const m in M) if (M[m].dungeon) {
    const g = M[m].base, vis = new Set(); CL[m] = [];
    for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) if (g[y][x] === 'n' && !vis.has(x + ',' + y)) {
      const cl = [], st = [[x, y]];
      while (st.length) { const [a, b] = st.pop(), k = a + ',' + b; if (vis.has(k) || !g[b] || g[b][a] !== 'n') continue; vis.add(k); cl.push([a, b]); st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
      CL[m].push(cl);
    }
  }
  const countKeys = m => M[m].ents.filter(e => (e.type === 'chest' && e.item === 'key' && chestOk(m, e)) || (e.type !== 'chest' && e.key && near(m, e.x, e.y, 1))).length;
  function keysAndDoors() {
    let ch = false;
    for (const m in M) {
      const d = M[m]; if (!d.dungeon) continue;
      const keys = countKeys(m);
      if (FORCE && FORCE.map === m) {
        if (d.ents.some(e => e.type === 'chest' && e.item === 'bigkey' && chestOk(m, e)) && !bigkey[m]) { bigkey[m] = true; ch = true; }
        for (const i of FORCE.allow) for (const [a, b] of CL[m][i]) if (grid[m][b][a] === 'n') { grid[m][b][a] = 'k'; ch = true; }
        continue;
      }
      if (d.ents.some(e => e.type === 'chest' && e.item === 'bigkey' && chestOk(m, e)) && !bigkey[m]) { bigkey[m] = true; ch = true; }
      opened[m] = opened[m] || 0;
      if (keys <= opened[m]) continue;
      const g = grid[m], H = g.length, W = g[0].length;
      for (let y = 0; y < H && keys > opened[m]; y++) for (let x = 0; x < W && keys > opened[m]; x++) {
        if (g[y][x] !== 'n') continue;
        const cl = [], st = [[x, y]], vis = new Set();
        while (st.length) { const [a, b] = st.pop(), k = a + ',' + b; if (vis.has(k) || !g[b] || g[b][a] !== 'n') continue; vis.add(k); cl.push([a, b]); st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
        if (cl.some(([a, b]) => near(m, a, b, 1))) { for (const [a, b] of cl) g[b][a] = 'k'; opened[m]++; ch = true; }
      }
    }
    return ch;
  }
  function solve() { reset(); for (let i = 0; i < 60; i++) { bfs(); const a = mechanisms(), b = keysAndDoors(); if (!a && !b) return; } say('（機關一直在變，算了 60 輪還沒停）'); }
  const itemName = it => ({ bomb: '霹靂彈', token: '令牌', water: '水龍珠', pole: '伸縮棍', fire: '火葫蘆', cloud: '飛雲履', ice: '寒冰珠', mirror: '照妖鏡', lamp: '長明燈', cloak: '隱身衣', fan: '芭蕉扇', windpearl: '定風珠', flag: '雷令旗', wheel: '風火輪', vase: '淨瓶', poisonpearl: '避毒珠', ring: '乾坤圈', jindou: '筋斗雲' }[it] || it);
  const reached = m => { for (const k of seen) if (k.startsWith(m + '|')) return true; return false; };
  const dunRooms = m => { const g = M[m].base, r = []; for (let ry = 0; ry < g.length / RH; ry++) for (let rx = 0; rx < g[0].length / RW; rx++) { let a = false; for (let y = 2; y <= 10 && !a; y++) for (let x = 1; x <= 18; x++) if (g[ry * RH + y][rx * RW + x] !== 'w') { a = true; break; } if (a) r.push([rx, ry]); } return r; };
  let ok = true;
  for (const s of STAGE) {
    const n = DUNS.indexOf(s.name) + 1, d = M[s.name], line_ = [];
    solve();
    if (!reached(s.name)) { say(`✗ 第 ${n} 座${d.name}：用目前的道具（${[...I].map(itemName).join('、') || '無'}）走不到入口`); ok = false; }
    if (s.treasure && !chestOk(s.name, s.treasure)) { line_.push(`寶物「${itemName(s.treasure.item)}」拿不到`); ok = false; }
    s.pre = new Set(I);
    if (s.treasure) I.add(s.treasure.item);
    s.items = new Set(I);
    solve();
    const missR = dunRooms(s.name).filter(([rx, ry]) => !roomSeen(s.name, rx, ry)).map(r => r.join(','));
    const missC = d.ents.filter(e => e.type === 'chest' && !chestOk(s.name, e)).map(e => e.id + '(' + e.item + ')');
    const guards = d.ents.filter(e => e.guard && !guardOk(s.name, e.guard)).map(e => e.name);
    const bossOk = s.boss && near(s.name, s.boss.x, s.boss.y, 4) && (BOSS_NEED[s.boss.kind] || []).every(has);
    if (missR.length) { line_.push('走不到的房間 ' + missR.join(' ')); ok = false; }
    if (missC.length) { line_.push('拿不到的寶箱 ' + missC.join(' ')); ok = false; }
    if (guards.length) { line_.push('打不到的封印守衛 ' + guards.join('、')); ok = false; }
    if (!bossOk) { line_.push('魔王打不到' + (s.boss ? '（' + s.boss.name + '，需要 ' + (BOSS_NEED[s.boss.kind] || []).map(itemName).join('、') + '）' : '')); ok = false; }
    if (s.reward) I.add(s.reward.item);
    if (s.boss) I.add('boss_' + s.name);
    say(`${line_.length ? '✗' : '✓'} 第 ${n} 座${d.name}` + (s.treasure ? `：寶物 ${itemName(s.treasure.item)}` : '') + (s.reward ? `、魔王獎勵 ${itemName(s.reward.item)}` : '') + (line_.length ? '　← ' + line_.join('；') : ''));
  }
  // 鑰匙順序：小鑰匙門照每一種順序開開看，有沒有哪種開法會把自己卡死（鑰匙用完了，還有房間、寶箱或魔王到不了）
  const all0 = new Set(I);
  const lacking = (m, s) => dunRooms(m).filter(([rx, ry]) => !roomSeen(m, rx, ry)).length
    + M[m].ents.filter(e => e.type === 'chest' && !chestOk(m, e)).length
    + (s.boss && near(m, s.boss.x, s.boss.y, 4) ? 0 : 1);
  for (const s of STAGE) {
    const m = s.name; if (!CL[m] || !CL[m].length) continue;
    const memo = new Set(); let bad = null, n = 0;
    const dfs = order => {
      const key = [...order].sort().join(','); if (bad || memo.has(key)) return; memo.add(key); n++;
      // 寶物要真的拿得到才算在手上（不然會用「還沒拿到的寶物」去開別的路）
      FORCE = { map: m, allow: new Set(order) }; I = new Set(s.pre); solve();
      if (s.treasure && chestOk(m, s.treasure)) { I = new Set(s.items); solve(); }
      const keys = countKeys(m), avail = CL[m].map((c, i) => i).filter(i => !order.includes(i) && CL[m][i].some(([a, b]) => near(m, a, b, 1)));
      if (keys > order.length && avail.length) { for (const i of avail) dfs([...order, i]); return; }
      if (lacking(m, s)) {
        bad = order.map(i => CL[m][i][0].join(','));
        const why = [];
        const r = dunRooms(m).filter(([rx, ry]) => !roomSeen(m, rx, ry)).map(q => q.join(','));
        const c = M[m].ents.filter(e => e.type === 'chest' && !chestOk(m, e)).map(e => e.id);
        if (r.length) why.push('房間 ' + r.join(' '));
        if (c.length) why.push('寶箱 ' + c.join(' '));
        if (!(s.boss && near(m, s.boss.x, s.boss.y, 4))) why.push('魔王');
        bad.why = '（鑰匙 ' + keys + ' 把，到不了：' + why.join('；') + '）';
      }
    };
    dfs([]); FORCE = null;
    say('　' + M[m].name + '：小鑰匙門 ' + CL[m].length + ' 道，試了 ' + n + ' 種開門的狀況，' + (bad ? '會卡死！照這個順序開門：' + bad.join(' → ') + bad.why : '怎麼開都不會卡死'));
    if (bad) ok = false;
  }
  I = all0;
  // 反向檢查：拿掉這座自己的寶物，這座應該要有地方到不了（不然寶物在這座派不上用場；也順便確認這支檢查不是什麼都放行）
  const all = new Set(I);
  for (const s of STAGE) {
    if (!s.treasure) continue;
    const before = new Set();
    for (const t of STAGE) { if (t === s) break; if (t.treasure) before.add(t.treasure.item); if (t.reward) before.add(t.reward.item); }
    I = before; solve();
    const d = M[s.name];
    const lack = dunRooms(s.name).filter(([rx, ry]) => !roomSeen(s.name, rx, ry)).length
      + d.ents.filter(e => e.type === 'chest' && e !== s.treasure && !chestOk(s.name, e)).length
      + (s.boss && near(s.name, s.boss.x, s.boss.y, 4) && (BOSS_NEED[s.boss.kind] || []).every(has) ? 0 : 1);
    say('　沒有' + itemName(s.treasure.item) + '時，' + d.name + '有 ' + lack + ' 個地方（房間、寶箱、魔王）到不了' + (lack ? '' : '　← 寶物在這座派不上用場'));
  }
  I = all;
  // 全部道具都拿到之後：野外（不是迷宮）的寶箱和別的地圖還有沒有到不了的
  solve();
  const ow = [];
  for (const m in M) { if (M[m].dungeon || m === 'ztest') continue; if (!reached(m)) ow.push(M[m].name + '（整張地圖）'); for (const e of M[m].ents) if (e.type === 'chest' && !chestOk(m, e)) ow.push(M[m].name + ' ' + e.id + '(' + e.item + ')'); }
  say('道具全拿到之後，野外到不了的地方：' + (ow.length ? ow.join('、') : '沒有'));
  say(ok ? '結果：照順序從頭破得了關。' : '結果：有卡關的地方（見上面的 ✗）。');
  out(out_.join(' ||| '));
} catch (err) { out('ERR ' + err.message + ' ' + String(err.stack || '').split('\n')[1]); } })();
