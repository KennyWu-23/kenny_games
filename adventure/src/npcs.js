// 鎮上人物的精緻像素圖（2 倍密度 56x72，畫面上佔 28x36，腳底在 (14, 35)），和主角同一套大頭圓身的比例。
// 每人兩格：0 站好、1 呼吸（上半身往上 1 點），遊戲裡輪流播放。
(function () {
  const { W, blank, get, set, ell, tri, spans, line, path, stamp, tone, radial, mats, sR, sE, sP, eyes, EYE, render, lay } = G.hdkit;
  const BASE = { skin: ['#f2c49a', 4, 0.26], ink: ['#26141e', 1], wht: ['#ffffff', 1], mouth: ['#8a2c34', 1], blush: ['#f2a090', 1], tooth: ['#fffaf0', 1], lip: ['#d0505a', 1] };

  // ── 臉 ──
  const F = M => ({ E: M.ink[0], i: M.iris ? M.iris[0] : M.ink[0], I: M.iris ? M.iris[1] : M.ink[0], J: M.iris ? M.iris[2] : M.ink[0], w: M.wht[0], m: M.mouth[0], t: M.lip[0], W: M.tooth[0] });
  const eyeArc = (t, M, y) => sP(t, [[19, (y || 23)], [21.5, (y || 23) - 1.6], [24, (y || 23)]], 0.8, 0.8, M.ink[0]); // 笑瞇瞇的 ∩ 眼
  const eyeDot = (t, M) => eyes(t, ['.EE.', 'EEEE', 'EEEE', '.EE.'], 20, 21, F(M), [[1, 1]]);
  const eyeBig = (t, M) => { eyes(t, EYE.big.rows, 18, 21, F(M), EYE.big.hi); for (const [x, y] of [[17, 21], [38, 21], [17, 22], [38, 22]]) set(t, x, y, M.ink[0]); };
  const smile = (t, M) => { for (const [x, y] of [[26, 31], [27, 32], [28, 32], [29, 31]]) set(t, x, y, M.mouth[0]); };
  const blush = (t, M) => { for (const x of [17, 18, 19, 36, 37, 38]) set(t, x, 29, M.blush[0]); };
  const nose = (t, M) => set(t, 27, 28, M.skin[1]);
  // 瀏海：照 cut(x) 把臉上方蓋成頭髮（左右對稱）
  const bangs = (t, cut) => { for (let x = 14; x <= 41; x++) { const d = cut(x < 28 ? x : 55 - x); for (let y = 6; y <= d; y++) if (get(t, x, y) === '$') set(t, x, y, '#'); } };
  const cutOf = a => k => 17 + a[Math.max(0, Math.min(a.length - 1, k - 14))];

  // ── 衣服配件 ──
  const apron = (t, M, y0, y1) => { spans(t, y0, y1, y => [28 - 6.5 - (y - y0) * 0.12, 27 + 6.5 + (y - y0) * 0.12], 'a'); tone(t, 'a', M.apron, 2); line(t, 21, y0, 18, y0 + 2, M.apron[0]); line(t, 34, y0, 37, y0 + 2, M.apron[0]); };
  const sash = (t, M, y) => { sR(t, y, y + 2, 10, 's'); tone(t, 's', M.sash); };

  // ── 一個人：腳、下身、上衣、手、拿的東西、頭 ──
  function person(o, P) {
    const { pal, M } = mats(Object.assign({}, BASE, o.pal)), g = blank(), b = P.bob;
    if (o.back) lay(g, 0, b, t => o.back(t, M));
    lay(g, 0, 0, t => {
      for (const x0 of [21, 30]) spans(t, 59, 66, () => [x0, x0 + 4], '1'); tone(t, '1', M[o.leg || 'pants'], 2);
      sE(t, 5.5, 68.2, 4.6, 2.6, '2'); tone(t, '2', M.shoe);
    });
    lay(g, 0, b, t => {
      if (o.robeEnd) { sR(t, 51, o.robeEnd, y => 8.8 + (y - 51) * 0.42, '3'); tone(t, '3', M[o.lower || 'top'], 2); }
      else { sR(t, 51, 59, y => 9.4 + (y - 51) * 0.05, (x, y) => y >= 57 && Math.abs(x - 27.5) < 1.5 ? '.' : '3'); tone(t, '3', M.pants, 2); }
      ell(t, 28, 45.5, 9.6, 8, '4'); tone(t, '4', M.top, 2);
      if (o.outfit) o.outfit(t, M);
    });
    lay(g, 0, b, t => {
      if (o.arms) o.arms(t, M);
      else { sE(t, 12, 46, 3.3, 5.6, '8'); tone(t, '8', M[o.sleeve || 'top'], 2); sE(t, 12.3, 52.2, 2.4, 2.2, '9'); tone(t, '9', M.skin); }
      if (o.hold) o.hold(t, M);
    });
    lay(g, 0, b, t => {
      if (o.hairBack) o.hairBack(t, M);
      ell(t, 28, 21, 16, 15, '#'); ell(t, 28, 25.5, 11.8, 10.2, '$');
      if (o.cut) bangs(t, o.cut);
      if (o.locks) o.locks(t, M);
      tone(t, '#', M.hair, 3, { strand: radial(28, 3, 10), shine: o.shine === false ? null : (x, y) => { const d = Math.hypot(x - 28, (y - 21) * 1.05); return d > 12.6 && d < 14.6 && y < 14 && x < 34; } });
      tone(t, '$', M.skin, 2);
      o.face(t, M);
      if (o.hat) o.hat(t, M);
    });
    return render(g, pal);
  }

  const NPC = {
    // 土地公：紅色圓帽、白髮白眉、長白鬍子，黃袍紅腰帶，拄著掛葫蘆的拐杖
    elder: {
      pal: { hair: ['#e4e4ec', 4, 0.2], beard: ['#f2f2f6', 4, 0.2], cap: ['#c0392b', 4, 0.36], gold: ['#e8c040', 3, 0.3], top: ['#e6b02a', 4, 0.36], sash: ['#c0392b', 3, 0.32], shoe: ['#4a3020', 3, 0.3], pants: ['#e6b02a', 4, 0.36], wood: ['#7a4a22', 3, 0.3], gourd: ['#e8902a', 3, 0.36], skin: ['#eab07e', 4, 0.28] },
      robeEnd: 63, shine: false,
      outfit(t, M) { sash(t, M, 50); sR(t, 38, 39, 4, M.gold[1]); },
      arms(t, M) { sE(t, 12, 46, 3.3, 5.6, '8'); tone(t, '8', M.top, 2); },
      hold(t, M) {
        for (let y = 14; y <= 68; y++) { set(t, 43, y, M.wood[y % 7 === 0 ? 0 : 1]); set(t, 44, y, M.wood[y % 7 === 0 ? 0 : 2]); }
        ell(t, 43.5, 14, 2.8, 2.6, 'q'); ell(t, 43.5, 9.6, 1.9, 1.8, 'q'); tone(t, 'q', M.gourd, 2); line(t, 42, 12, 45, 12, M.sash[1]);
        ell(t, 15.7, 52.2, 2.4, 2.2, '9'); ell(t, 42.5, 49.5, 2.6, 2.3, '9'); tone(t, '9', M.skin);
      },
      face(t, M) {
        sP(t, [[24, 19.5], [20, 19.5], [16.5, 22]], 1.1, 0.7, M.beard[2]);
        eyeArc(t, M, 24); nose(t, M); blush(t, M);
        ell(t, 28, 34.5, 8.6, 5, 'b'); tri(t, [20, 34], [36, 34], [28, 48], 'b'); sP(t, [[27, 30], [23, 30.5], [19.5, 32.5]], 1.4, 0.8, 'b');
        tone(t, 'b', M.beard, 2, { strand: (x, y) => (x * 3 + y) % 6 === 0 });
        set(t, 27, 32, M.mouth[0]); set(t, 28, 32, M.mouth[0]);
      },
      hat(t, M) { ell(t, 28, 11, 12.5, 6.5, 'c', (x, y) => y <= 13); tone(t, 'c', M.cap, 2); for (let x = 16; x <= 39; x++) set(t, x, 13, M.gold[1]); ell(t, 28, 4, 2.2, 2.2, M.gold[2]); set(t, 27, 3, M.gold[0]); }
    },
    // 村民：深棕色髮髻插髮簪、藍色短衫、深藍長裙，手上提著一籃青菜
    villager: {
      pal: { hair: ['#4a2e20', 5, 0.4], top: ['#4272c0', 4, 0.36], skirt: ['#2c4a8a', 4, 0.36], sash: ['#f0f0f4', 3, 0.2], shoe: ['#3a2a20', 3, 0.3], pants: ['#f2c49a', 4, 0.26], iris: ['#6a3a20', 3, 0.4], basket: ['#b07a3a', 4, 0.36], leaf: ['#5aa040', 3, 0.4], pin: ['#e8c040', 2, 0.3] },
      leg: 'skin', robeEnd: 62, lower: 'skirt', cut: cutOf([5, 4, 3, 2, 3, 2, 1, 2, 1, 0, 1, 2, 3, 2]),
      hairBack(t, M) { ell(t, 28, 5.5, 5.6, 4.6, '#'); },
      outfit(t, M) { sash(t, M, 50); line(t, 24, 38, 28, 42, M.sash[1]); line(t, 31, 38, 28, 42, M.sash[1]); },
      hold(t, M) { // 籃子提在畫面左邊那隻手
        ell(t, 12.5, 56, 5.6, 3.4, 'k'); tone(t, 'k', M.basket, 2, { pat: (x, y) => (x + y) % 3 === 0, patK: -1 });
        for (const [x, y] of [[9, 53], [11, 52], [13, 52.5], [15, 53]]) ell(t, x, y, 1.8, 1.6, 'l'); tone(t, 'l', M.leaf, 2);
        path(t, [[8, 55], [10, 49], [15, 49], [17, 55]], 0.7, 0.7, M.basket[1]); ell(t, 15.7, 50.5, 2.4, 2.2, '9'); tone(t, '9', M.skin);
      },
      face(t, M) { eyeDot(t, M); for (const [x, y] of [[19, 21], [36, 21]]) set(t, x, y, M.ink[0]); nose(t, M); smile(t, M); blush(t, M); },
      hat(t, M) { line(t, 21, 4, 34, 7, M.pin[1]); ell(t, 34, 7, 1.2, 1.2, M.pin[2]); }
    },
    // 彈弓屋老闆：綠頭巾、刺刺的黑髮、紅短衫配米色圍裙，手上拿彈弓
    owner: {
      pal: { hair: ['#2a1e18', 5, 0.4], band: ['#2a7a3a', 4, 0.4], top: ['#c0392b', 4, 0.38], apron: ['#e8d8b0', 3, 0.22], pants: ['#5a4030', 4, 0.32], shoe: ['#3a2a20', 3, 0.3], wood: ['#8a5a2a', 3, 0.32], rub: ['#e04040', 1], skin: ['#eab07e', 4, 0.28] },
      cut: cutOf([5, 3, 4, 2, 3, 4, 2, 3, 4, 2, 3, 4, 2, 3]),
      hairBack(t, M) { for (const s of [[[20, 9], [17, 1], [25, 7]], [[26, 7], [28, -1], [31, 7]], [[30, 7], [38, 1], [36, 9]]]) tri(t, ...s, '#'); },
      outfit(t, M) { apron(t, M, 44, 58); },
      hold(t, M) { // 彈弓在畫面右邊的手
        line(t, 44, 52, 44, 45, M.wood[1], 2); line(t, 44, 45, 40, 39, M.wood[1], 2); line(t, 45, 45, 49, 39, M.wood[1], 2); line(t, 40, 39, 50, 39, M.rub[0]); set(t, 45, 40, M.rub[0]);
        ell(t, 43.5, 51, 2.5, 2.3, '9'); tone(t, '9', M.skin);
      },
      face(t, M) {
        sP(t, [[18, 18], [22, 17.5], [25.5, 19]], 1.1, 1, M.hair[0]); eyeDot(t, M); nose(t, M);
        stamp(t, 24, 30, ['mmmmmmmm', 'mWWWWWWm', '.mmmmmm.'], F(M));
      },
      hat(t, M) { for (let x = 12; x <= 43; x++) { const y = Math.round(13 + ((x + 0.5 - 28) / 16) ** 2 * 2.5); if (get(t, x, y) === '.') continue; for (let k = 0; k < 3; k++) set(t, x, y + k, M.band[k === 0 ? 3 : k === 1 ? 2 : 1]); } path(t, [[42, 15], [47, 19], [46, 25]], 1.4, 0.8, M.band[1]); path(t, [[42, 16], [49, 16]], 1.2, 0.8, M.band[2]); }
    },
    // 雜貨鋪掌櫃：紫色瓜皮帽、細長八字鬍和小山羊鬍、青綠長袍、捧著算盤
    merchant: {
      pal: { hair: ['#2a1e18', 5, 0.4], cap: ['#5a3a8a', 4, 0.38], knob: ['#d03030', 2, 0.3], top: ['#2f8a78', 4, 0.36], sash: ['#f2c23a', 3, 0.32], shoe: ['#3a2a20', 3, 0.3], pants: ['#2f8a78', 4, 0.36], frame: ['#7a4a22', 3, 0.3], bead: ['#c03a2a', 2, 0.3], beadB: ['#3a2a20', 1], skin: ['#eab07e', 4, 0.28] },
      robeEnd: 63, shine: false, cut: cutOf([8, 7, 6, 5, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3]),
      outfit(t, M) { sash(t, M, 50); line(t, 28, 38, 33, 44, M.top[0]); },
      arms(t, M) { for (const s of [-1, 1]) { const x = s < 0 ? 16 : 40; path(t, [[x, 42], [x - s * 2.5, 49]], 3.4, 3, '8'); } tone(t, '8', M.top, 2); },
      hold(t, M) { // 算盤
        spans(t, 46, 53, () => [18, 37], M.frame[1]); spans(t, 47, 52, () => [19, 36], M.beadB[0]); line(t, 19, 49, 36, 49, M.frame[2]);
        for (let x = 20; x <= 35; x += 3) { set(t, x, 47, M.bead[1]); set(t, x + 1, 47, M.bead[0]); set(t, x, 51, M.bead[1]); set(t, x + 1, 51, M.bead[0]); set(t, x, 50, M.bead[1]); set(t, x + 1, 50, M.bead[0]); }
        ell(t, 18, 50, 2.4, 2.3, '9'); ell(t, 38, 50, 2.4, 2.3, '9'); tone(t, '9', M.skin);
      },
      face(t, M) {
        eyeArc(t, M, 23); nose(t, M); set(t, 27, 27, M.skin[1]);
        sP(t, [[27, 29.5], [23, 30], [20, 34]], 0.9, 0.6, M.hair[0]); ell(t, 28, 34.5, 1.6, 2.4, M.hair[1]);
        set(t, 27, 31, M.mouth[0]); set(t, 28, 31, M.mouth[0]);
      },
      hat(t, M) { ell(t, 28, 12, 13.2, 7.4, 'c', (x, y) => y <= 15); tone(t, 'c', M.cap, 2, { pat: (x, y) => x === 22 || x === 33 || x === 27 || x === 28, patK: -1 }); for (let x = 15; x <= 40; x++) set(t, x, 15, M.cap[0]); ell(t, 28, 4.6, 2.2, 1.8, M.knob[1]); set(t, 27, 4, M.knob[0]); }
    },
    // 客棧老闆娘：黑色大髮髻插紅花、粉紅上衣、米色長圍裙，捧著茶壺
    innkeeper: {
      pal: { hair: ['#22161a', 5, 0.42], flower: ['#e8405a', 3, 0.35], top: ['#d0607e', 4, 0.36], skirt: ['#a8405a', 4, 0.36], apron: ['#f4e6c8', 3, 0.2], shoe: ['#3a2a20', 3, 0.3], pants: ['#a8405a', 4, 0.36], iris: ['#8a3a2a', 3, 0.42], pot: ['#f4f4f8', 3, 0.2], potB: ['#3a6ac0', 1], skin: ['#f2c4a0', 4, 0.26] },
      robeEnd: 62, lower: 'skirt', cut: cutOf([6, 5, 4, 3, 3, 2, 1, 1, 0, 0, 0, 0, -2, -3]),
      hairBack(t, M) { ell(t, 28, 6, 8.5, 5.6, '#'); },
      outfit(t, M) { apron(t, M, 42, 60); line(t, 25, 38, 28, 41, M.top[0]); line(t, 30, 38, 27, 41, M.top[0]); },
      arms(t, M) { for (const s of [-1, 1]) { const x = s < 0 ? 16 : 40; path(t, [[x, 42], [x - s * 6, 50]], 3.4, 3, '8'); } tone(t, '8', M.top, 2); },
      hold(t, M) { // 茶壺
        ell(t, 28, 51, 4.6, 3.6, 'p'); tone(t, 'p', M.pot, 2); for (let x = 25; x <= 31; x += 2) set(t, x, 51, M.potB[0]); ell(t, 28, 47.2, 1.6, 0.9, M.pot[2]); path(t, [[32, 50], [35, 47.5]], 1, 0.7, M.pot[1]);
        ell(t, 22.5, 51.5, 2.4, 2.3, '9'); ell(t, 33.5, 51.5, 2.4, 2.3, '9'); tone(t, '9', M.skin);
      },
      face(t, M) { eyeBig(t, M); nose(t, M); for (const [x, y] of [[26, 31], [27, 32], [28, 32], [29, 31]]) set(t, x, y, M.lip[0]); blush(t, M); },
      hat(t, M) { for (const [dx, dy] of [[0, 0], [-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) ell(t, 39 + dx, 9 + dy, 1.4, 1.4, M.flower[dx || dy ? 2 : 0]); line(t, 17, 6, 22, 9, M.pot[2]); }
    },
    // 老漁翁：大斗笠、灰白頭髮、白眉白鬍，褐色短衫配藍腰帶、捲起的褲管，肩上扛著釣竿
    fisher: {
      pal: { hair: ['#cfcfd6', 4, 0.22], beard: ['#ececf2', 4, 0.2], straw: ['#d8b468', 4, 0.36], top: ['#8a6a46', 4, 0.36], sash: ['#3a6a8a', 3, 0.34], pants: ['#6a7a8a', 4, 0.32], shoe: ['#b08a50', 3, 0.3], wood: ['#6a4a2a', 3, 0.3], skin: ['#e0a676', 4, 0.3] },
      shine: false,
      outfit(t, M) { sash(t, M, 50); line(t, 24, 38, 28, 43, M.top[0]); line(t, 31, 38, 28, 43, M.top[0]); for (let x = 0; x < W; x++) if (M.pants.includes(get(t, x, 59))) set(t, x, 59, M.pants[3]); },
      hold(t, M) { line(t, 41, 52, 54, 3, M.wood[1]); line(t, 42, 52, 55, 3, M.wood[0]); for (let y = 4; y <= 16; y++) set(t, 54 - (y > 10 ? 1 : 0), y, M.beard[1]); ell(t, 41.5, 51.5, 2.5, 2.3, '9'); tone(t, '9', M.skin); },
      face(t, M) {
        sP(t, [[24, 20], [20, 19.5], [17, 21]], 1.2, 0.8, M.beard[2]); eyeArc(t, M, 23.5); nose(t, M); set(t, 27, 27, M.skin[1]);
        ell(t, 28, 33, 6.4, 3.4, 'b'); sP(t, [[27, 29.5], [23, 30], [21, 32]], 1.3, 0.8, 'b'); tri(t, [23, 33], [33, 33], [28, 40], 'b'); tone(t, 'b', M.beard, 2, { strand: (x, y) => (x * 3 + y) % 6 === 0 });
        set(t, 27, 31.5, M.mouth[0]); set(t, 28, 31.5, M.mouth[0]); blush(t, M);
      },
      hat(t, M) { tri(t, [28, 0], [4, 15], [52, 15], 'h'); spans(t, 14, 16, y => [5 + (y - 14), 51 - (y - 14)], 'h'); tone(t, 'h', M.straw, 2, { pat: (x, y) => (x + y * 2) % 5 === 0, patK: -1 }); for (let x = 5; x <= 51; x++) set(t, x, 16, M.straw[0]); }
    }
  };
  const POSE = [{ bob: 0 }, { bob: -1 }];
  G.spr.npc = {}; for (const k in NPC) G.spr.npc[k] = POSE.map(p => person(NPC[k], p));
})();
