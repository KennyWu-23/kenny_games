// 迷宮檢查（在 play_t.html 裡跑；check.sh 會帶 window.CHK = { map, open } 進來）
// 1. 卡牆：怪物、寶箱、罐子等擺在牆、熔岩、缺口上，或兩個擺在同一格（會游泳、會飛的擺在水上沒關係）
// 2. 走得到：從入口出發，機關全部當成已經觸發，open 裡的格子（門、要道具才過得去的地形）當成打開；
//    樓梯、升降台、登雲台、掉洞都算通。列出走不到的房間、寶箱、魔王
// 3. 小鑰匙：小鑰匙的數量 vs. 小鑰匙門的數量
(() => {
  const C = window.CHK, name = C.map, d = G.maps[name], T = G.tiles, RW = 20, RH = 12, o = [];
  if (!d) { out('沒有這張地圖：' + name); return; }
  const b0 = d.base, W = b0[0].length, H = b0.length;
  const open = C.open != null ? C.open : 'nNqh!m?/vzZIMQA%a&~l5:*(r<>{}1b';
  // 機關全部當成已經觸發：開關、踩板、雷樁、機關組合換掉的格子、藏起來的格子都換成觸發後的樣子（齒輪閘門兩邊都算開）
  const g = b0.map(r => r.slice());
  const sets = [...(d.mechs || []), ...(d.posts || []), ...(d.switches || []), ...(d.plates || [])].flatMap(m => m.set || []);
  for (const [x, y, c] of sets) g[y][x] = c;
  for (const h of d.hidden || []) g[h.y][h.x] = h.to;
  for (const gr of d.gears || []) for (const [x, y] of [...(gr.on || []), ...(gr.off || [])]) g[y][x] = '/';
  const FLOAT = /carp|jelly|bat|bird|crow|wisp|ghost|cloud|kite|bee|drum|catfish|eel|fish|storm/; // 會游泳或會飛的

  // 1. 卡牆（機關觸發前、後都卡才算：有些寶箱等水退了才站得到）
  const bad = [];
  d.ents.forEach((e, i) => {
    const badAt = gg => {
      const c = gg[e.y] && gg[e.y][e.x], t = T[c]; if (!t) return true;
      if (FLOAT.test(e.type + ' ' + (e.kind || '')) && (t.water || t.lava || t.fall || c === '~' || c === 'l')) return false;
      return !!(t.solid || t.fall || 'uSLUV0QM'.includes(c));
    };
    if (badAt(b0) && badAt(g)) bad.push(e.type + (e.kind ? ':' + e.kind : '') + '@' + e.x + ',' + e.y + '=' + b0[e.y][e.x]);
    d.ents.forEach((x, j) => { if (j > i && x.x === e.x && x.y === e.y && !(x.wave || e.wave)) bad.push('重疊 ' + e.type + '/' + x.type + '@' + e.x + ',' + e.y); });
  });
  o.push('卡牆：' + (bad.length ? bad.join('  ') : '沒有'));

  // 2. 走得到
  let ent = null;
  for (const k in G.maps) for (const e of G.maps[k].exits || []) if (!ent && e.to === name && e.tx != null) ent = [e.tx, e.ty];
  if (!ent && d.exits && d.exits[0]) { // 沒有一般入口（例如流沙古城是被漩渦吞進來的）：從迷宮自己的出口算起
    const e = d.exits[0];
    for (const [dx, dy] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) { const c = g[e.y + dy] && g[e.y + dy][e.x + dx]; if (c && T[c] && !T[c].solid) { ent = [e.x + dx, e.y + dy]; break; } }
    if (ent) o.push('（沒有從別張地圖走進來的入口，從迷宮自己的出口旁 ' + ent + ' 算起）');
  }
  if (!ent) { o.push('找不到入口'); out(o.join(' ||| ')); return; }
  const rk = (x, y) => Math.floor(x / RW) + ',' + Math.floor(y / RH);
  const warps = {}, addW = (a, b) => { (warps[a[0] + ',' + a[1]] = warps[a[0] + ',' + a[1]] || []).push(b); };
  for (const s of d.stairs || []) { addW([s[0], s[1]], [s[2], s[3]]); addW([s[2], s[3]], [s[0], s[1]]); }
  for (const s of d.lifts || []) { addW([s[0], s[1]], [s[2], s[3]]); addW([s[2], s[3]], [s[0], s[1]]); }
  for (const e of d.ents) if (e.type === 'cloudpad' && e.warp) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) addW([e.x + dx, e.y + dy], [e.warp[0], e.warp[1]]);
  const floorOk = c => T[c] && !T[c].solid && !T[c].fall && c !== '0';
  const holeTo = (x, y) => { // 掉洞：holes 指定的優先，其次 drop；落在目標房間、同一個房內位置附近站得住的地方
    const h = (d.holes || []).find(h => x >= h[0] && y >= h[1] && x < h[0] + h[2] && y < h[1] + h[3]);
    const to = h ? h[4] : d.drop && d.drop[rk(x, y)]; if (!to) return null;
    const [rx, ry] = to.split(',').map(Number), lx = x % RW, ly = y % RH;
    let best = null, bd = 1e9;
    for (let yy = 2; yy <= 10; yy++) for (let xx = 1; xx <= 18; xx++) if (floorOk(g[ry * RH + yy][rx * RW + xx])) { const dd = Math.abs(xx - lx) + Math.abs(yy - ly); if (dd < bd) { bd = dd; best = [rx * RW + xx, ry * RH + yy]; } }
    return best;
  };
  const pass = c => open.includes(c) || floorOk(c);
  const seen = new Set([ent + '']), q = [ent];
  const push = (x, y) => { const k = x + ',' + y; if (!seen.has(k)) { seen.add(k); q.push([x, y]); } };
  while (q.length) {
    const [x, y] = q.shift();
    for (const w of warps[x + ',' + y] || []) push(w[0], w[1]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const c = g[ny][nx];
      if (c === '0') { const t = holeTo(nx, ny); if (t) push(t[0], t[1]); continue; }
      if (pass(c)) push(nx, ny);
    }
  }
  const rooms = [], got = new Set();
  for (let ry = 0; ry < H / RH; ry++) for (let rx = 0; rx < W / RW; rx++) {
    let any = false; for (let y = 2; y <= 10 && !any; y++) for (let x = 1; x <= 18; x++) if (b0[ry * RH + y][rx * RW + x] !== 'w') { any = true; break; }
    if (any) rooms.push(rx + ',' + ry);
  }
  for (const k of seen) { const [x, y] = k.split(',').map(Number); got.add(rk(x, y)); }
  const miss = rooms.filter(r => !got.has(r));
  o.push(`房間：共 ${rooms.length} 間，走不到 ${miss.length ? miss.join(' ') : '0 間'}`);
  const near = e => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen.has((e.x + a) + ',' + (e.y + b)));
  const un = d.ents.filter(e => (e.type === 'chest' || e.type === 'boss') && !near(e)).map(e => e.type === 'boss' ? '魔王 ' + (e.name || e.kind) : '寶箱 ' + e.id + '(' + e.item + ')');
  o.push('走不到的寶箱／魔王：' + (un.length ? un.join('  ') : '沒有'));

  // 3. 小鑰匙（寶箱、罐子、石棺等寫了 key 的都算）vs. 小鑰匙門（相連的 n 算一道）
  const keys = d.ents.filter(e => (e.type === 'chest' && e.item === 'key') || (e.type !== 'chest' && e.key)).length;
  const lk = new Set(); let locks = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b0[y][x] === 'n' && !lk.has(x + ',' + y)) {
    locks++; const st = [[x, y]];
    while (st.length) { const [a, b] = st.pop(); if (lk.has(a + ',' + b) || !b0[b] || b0[b][a] !== 'n') continue; lk.add(a + ',' + b); st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
  }
  o.push(`小鑰匙 ${keys} 把、小鑰匙門 ${locks} 道` + (keys < locks ? '  ← 不夠！' : ''));
  out(o.join(' ||| '));
})();
