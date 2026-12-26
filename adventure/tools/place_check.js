// 位置檢查：每張地圖的人物、告示、寶箱、罐子、妖怪有沒有站在不該站的地方（水裡、牆裡、熔岩、毒沼、缺口、流沙），
// 有沒有兩個疊在一起、被前面的樹或房子整個擋住、水裡的妖怪跑到岸上；進出地圖的落點也一起查。
(() => {
  const M = G.maps, TI = G.tiles, rows = [], ex = c => TI[c] || {};
  const WET = c => '~=rp&t4'.includes(c);
  // 設計就是這樣、不算問題的：河童會上岸；河底水府（palace）的地板在水底，水母站得到；鎖在機關後面的寶箱（mech）要等放水或打倒妖怪才出現；魔王可以在自己的水池裡；
  // 千機城往沙漠的捷徑落在毒水溝，要有避毒珠才走得了
  const DESIGN = (m, e) => e.type === 'kappa' || m === 'palace' && e.type === 'jelly' || e.type === 'chest' && e.mech != null || e.type === 'boss', EXIT_OK = { 'gearcity>desert': 1 };
  const SWIM = { kappa: 1, jelly: 1, carp: 1, leech: 1, turret: 1, boat: 1 };                    // 本來就在水裡的
  const FLY = { firebat: 1, icebat: 1, wisp: 1, bee: 1, vulture: 1, tbird: 1, ghost: 1, stormlet: 1, twister: 1, mistghost: 1, cloudbeast: 1, ballspark: 1, lanternghost: 1, tiangou: 1 }; // 飛在空中的
  const INSOLID = { ghosthand: 1, sandworm: 1, mirage: 1, boss: 1 };
  const PEOPLE = { npc: 1, sign: 1, chest: 1, pot: 1, spring: 1, board: 1, altar: 1, sentry: 1, cloudpad: 1, block: 1 };
  const TALL = { T: 2, E: 2, B: 3, K: 1 };                                                        // 物件往上蓋住幾格
  const add = (m, e, why) => rows.push(m + ' ' + (e.type || '') + (e.id ? '#' + e.id : e.spr ? '#' + e.spr : '') + ' (' + e.x + ',' + e.y + ') ' + why);
  let n = 0;
  for (const m in M) {
    if (m === 'ztest') continue; const d = M[m], at = (x, y) => (d.base[y] || [])[x]; const seen = {};
    for (const e of d.ents) {
      n++; const x = Math.floor(e.x), y = Math.floor(e.y), c = at(x, y), t = ex(c), k = x + ',' + y;
      if (c === undefined) { add(m, e, '在地圖外面'); continue; }
      const ppl = PEOPLE[e.type];
      if (t.water && !SWIM[e.type] && !FLY[e.type] && !DESIGN(m, e)) add(m, e, '站在水裡');
      else if (t.solid && !t.water && !INSOLID[e.type] && e.type !== 'turret') add(m, e, '在擋路的格子裡「' + c + '」');
      if ((t.lava || t.poison || t.deep || t.fall || t.quick || t.flow || t.tide || t.phase) && !FLY[e.type] && !SWIM[e.type] && !INSOLID[e.type]) add(m, e, '在危險的地面「' + c + '」');
      if (SWIM[e.type] && e.type !== 'turret' && e.type !== 'leech' && !WET(c) && !DESIGN(m, e)) add(m, e, '水裡的妖怪在岸上「' + c + '」');
      if (seen[k] && !(e.when || seen[k].when || e.hidden || seen[k].hidden || e.flag || seen[k].flag)) add(m, e, '和 ' + seen[k].type + ' 疊在一起'); seen[k] = e;
      if (ppl) {
        for (let j = 1; j <= 3; j++) { const q = at(x, y + j); if (TALL[q] >= j) { add(m, e, '被下面第 ' + j + ' 格的「' + q + '」擋住'); break; } }
        if ('RHD'.includes(at(x, y + 1) || '.') ) add(m, e, '被下面的房子擋住「' + at(x, y + 1) + '」');
      }
    }
    for (const q of d.exits || []) { const D = M[q.to], t = ex(D.base[q.ty][q.tx]); if (t.solid || t.lava || t.fall || t.poison || t.deep || t.quick) if (!EXIT_OK[m + '>' + q.to]) rows.push(m + ' → ' + q.to + ' 落點 (' + q.tx + ',' + q.ty + ') 在「' + D.base[q.ty][q.tx] + '」'); }
  }
  // 真的進到每一張地圖再看一次：程式放上去的（起始位置以外的人物）腳底在哪一格
  out('掃了 ' + n + ' 個，問題 ' + rows.length + ' 個 ||| ' + rows.join(' ||| '));
})();
