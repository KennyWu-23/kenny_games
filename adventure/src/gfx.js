'use strict';
// 所有美術都在這裡用程式畫出來（不載入任何外部圖檔）。
const G = window.G = { W: 320, H: 200, T: 16, spr: {}, tiles: {} };

G.mk = function (w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
G.rng = function (seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

(function () {
  const mk = G.mk, rng = G.rng;
  function painter(c) {
    const x = c.getContext('2d');
    return {
      x,
      r(a, b, w, h, col) { x.fillStyle = col; x.fillRect(a, b, w, h); },
      p(a, b, col) { x.fillStyle = col; x.fillRect(a, b, 1, 1); },
      disc(cx, cy, rad, col) {
        x.fillStyle = col;
        for (let j = Math.floor(cy - rad); j <= cy + rad; j++) for (let i = Math.floor(cx - rad); i <= cx + rad; i++)
          if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= rad * rad) x.fillRect(i, j, 1, 1);
      },
      dots(n, seed, cols, x0 = 0, y0 = 0, w = 16, h = 16) {
        const r = rng(seed);
        for (let i = 0; i < n; i++) { x.fillStyle = cols[Math.floor(r() * cols.length)]; x.fillRect(x0 + Math.floor(r() * w), y0 + Math.floor(r() * h), 1, 1); }
      }
    };
  }
  function flip(c) { const o = mk(c.width, c.height), x = o.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); return o; }
  function make(w, h, fn) { const c = mk(w, h); fn(painter(c)); return c; }

  // ───────────── 地圖圖塊 ─────────────
  function grass(P, seed) { P.r(0, 0, 16, 16, '#3f8f3a'); P.dots(16, seed, ['#2f7a2e', '#347f31']); P.dots(7, seed + 9, ['#5cab4c', '#6dbb58']); }
  function sand(P, seed) { P.r(0, 0, 16, 16, '#d9b877'); P.dots(12, seed, ['#c9a25e', '#c39a55']); P.dots(6, seed + 5, ['#ecd7a2']); }
  function wood(P) { P.r(0, 0, 16, 16, '#c89a5a'); for (let y = 3; y < 16; y += 4) P.r(0, y, 16, 1, '#a87a40'); P.p(5, 1, '#a87a40'); P.p(11, 5, '#a87a40'); P.p(3, 9, '#a87a40'); P.p(13, 13, '#a87a40'); }
  function stoneFloor(P) { P.r(0, 0, 16, 16, '#6b6b7a'); P.r(0, 7, 16, 1, '#55556a'); P.r(0, 15, 16, 1, '#55556a'); P.r(7, 0, 1, 7, '#55556a'); P.r(12, 8, 1, 7, '#55556a'); P.r(3, 8, 1, 7, '#55556a'); }
  function water(P, f) {
    P.r(0, 0, 16, 16, '#2b5fd0'); P.dots(8, 77, ['#2552bd']);
    const o = f * 4;
    for (const [x, y] of [[1, 3], [9, 6], [4, 11], [12, 14]]) { const xx = (x + o) % 16; P.r(xx, y, 3, 1, '#7fa8f5'); P.p((xx + 3) % 16, y + 1, '#7fa8f5'); }
  }
  function tile(ch, opt, fns) { G.tiles[ch] = Object.assign({ solid: false, shot: false }, opt, { img: fns.map((fn, i) => make(16, 16, P => fn(P, i))) }); }

  tile('.', {}, [0, 1, 2, 3].map(i => P => grass(P, 11 + i * 31)));
  tile('_', {}, [0, 1, 2].map(i => P => sand(P, 5 + i * 17)));
  tile('P', {}, [P => { P.r(0, 0, 16, 16, '#b9b2a4'); P.r(0, 0, 16, 1, '#8f887a'); P.r(0, 8, 16, 1, '#8f887a'); P.r(0, 0, 1, 8, '#8f887a'); P.r(8, 8, 1, 8, '#8f887a'); P.dots(6, 3, ['#cfc8ba', '#a39c8e']); }]);
  tile('~', { solid: true, water: true, anim: true }, [P => water(P, 0), P => water(P, 1), P => water(P, 2), P => water(P, 3)]);
  tile('#', { solid: true, shot: true }, [P => {
    P.r(0, 0, 16, 16, '#9a6a3e'); P.r(0, 0, 16, 3, '#c08a52'); P.r(0, 3, 16, 1, '#7a4f2a'); P.r(0, 14, 16, 2, '#6e4726');
    for (const [x, y, h] of [[3, 5, 5], [8, 6, 7], [12, 4, 6], [5, 10, 4]]) P.r(x, y, 1, h, '#6e4726');
    P.dots(8, 21, ['#b07c48']);
  }]);
  tile('T', { solid: true, shot: true }, [P => {
    grass(P, 3); P.r(7, 11, 2, 4, '#6b4423'); P.r(5, 14, 6, 1, 'rgba(0,0,0,0.25)');
    P.disc(8, 6, 6.2, '#1f5e2a'); P.disc(7, 5, 4.2, '#2f7d35'); P.disc(6, 4, 2, '#4c9c48'); P.dots(5, 8, ['#174a20'], 3, 6, 10, 5);
  }]);
  tile('Y', { solid: true, shot: true }, [P => {
    sand(P, 3); P.r(7, 11, 2, 4, '#6b4423'); P.r(5, 14, 6, 1, 'rgba(0,0,0,0.25)');
    P.disc(8, 6, 6.2, '#2a7a3a'); P.disc(7, 5, 4.2, '#3d9648');
    for (const [x, y] of [[4, 4], [10, 3], [7, 8], [11, 8]]) { P.r(x, y, 2, 2, '#ff9db5'); P.p(x, y, '#ffd0dc'); }
  }]);
  tile('B', { solid: true, shot: true }, [0, 1].map(i => P => {
    grass(P, 40 + i);
    for (const x of i ? [2, 7, 12] : [3, 8, 13]) { P.r(x, 0, 2, 15, '#8fcf5a'); P.r(x + 1, 0, 1, 15, '#6aa843'); for (let y = 3; y < 15; y += 4) P.r(x, y, 2, 1, '#3f7a2c'); }
    P.r(5, 2, 3, 1, '#b5e37a'); P.r(10, 6, 3, 1, '#b5e37a'); P.r(0, 9, 3, 1, '#b5e37a');
  }));
  tile('b', { solid: true, cut: true }, [P => {
    grass(P, 6); P.r(3, 14, 10, 1, 'rgba(0,0,0,0.25)');
    P.disc(8, 9, 6, '#226b2e'); P.disc(5, 7, 3, '#2f8a3b'); P.disc(10, 7, 3.2, '#2f8a3b'); P.disc(8, 5, 2.4, '#49a851');
    P.p(5, 9, '#e8402f'); P.p(10, 10, '#e8402f'); P.p(8, 7, '#e8402f');
  }]);
  tile('s', {}, [P => { grass(P, 6); P.r(6, 9, 4, 4, '#8a5a2e'); P.r(6, 9, 4, 1, '#c99a62'); P.p(7, 10, '#6b4423'); P.p(5, 13, '#2f7a2e'); P.p(10, 13, '#2f7a2e'); }]);
  tile('S', {}, [P => { P.r(0, 0, 16, 16, '#3b3b46'); P.r(1, 1, 14, 14, '#15151c'); for (let i = 0; i < 4; i++) P.r(2 + i, 3 + i * 3, 12 - i * 2, 2, ['#8a8a96', '#74747f', '#5c5c68', '#44444e'][i]); }]);
  tile('H', { solid: true, shot: true }, [P => { P.r(0, 0, 16, 16, '#e8d9b0'); P.r(0, 0, 16, 1, '#7a4a2a'); P.r(0, 15, 16, 1, '#7a4a2a'); P.r(0, 0, 1, 16, '#7a4a2a'); P.r(8, 0, 1, 16, '#b89c6a'); P.r(3, 5, 3, 4, '#5a86b8'); P.r(11, 5, 3, 4, '#5a86b8'); P.r(4, 5, 1, 4, '#8fb4dc'); P.r(12, 5, 1, 4, '#8fb4dc'); }]);
  tile('R', { solid: true, shot: true }, [P => { P.r(0, 0, 16, 16, '#b23b2e'); for (let y = 0; y < 16; y += 4) { P.r(0, y + 3, 16, 1, '#7d241b'); for (let x = (y % 8 ? 0 : 4); x < 16; x += 8) P.r(x, y, 1, 3, '#7d241b'); P.r(0, y, 16, 1, '#cf5747'); } }]);
  tile('D', { shot: true }, [P => { P.r(0, 0, 16, 16, '#e8d9b0'); P.r(2, 1, 12, 15, '#7a4a2a'); P.r(3, 2, 10, 14, '#2a180e'); P.r(3, 2, 10, 1, '#40261a'); P.r(0, 0, 16, 1, '#7a4a2a'); }]);
  tile('F', {}, [wood]);
  tile('W', { solid: true, shot: true }, [P => { P.r(0, 0, 16, 16, '#7a4a2a'); P.r(0, 0, 16, 2, '#4f2e18'); P.r(0, 14, 16, 2, '#4f2e18'); P.r(7, 2, 1, 12, '#5e3820'); P.r(15, 2, 1, 12, '#5e3820'); P.dots(5, 4, ['#8a5a36']); }]);
  tile('c', { solid: true }, [P => { wood(P); P.r(0, 2, 16, 11, '#8a5a2e'); P.r(0, 2, 16, 3, '#b98450'); P.r(0, 12, 16, 1, '#4f2e18'); P.r(4, 7, 8, 3, '#70451f'); }]);
  tile('^', {}, [P => { wood(P); P.r(2, 3, 12, 11, '#b8322a'); P.r(3, 4, 10, 9, '#d8483c'); P.r(7, 6, 2, 6, '#ffd23a'); P.r(5, 9, 6, 1, '#ffd23a'); P.r(6, 10, 4, 1, '#ffd23a'); P.r(7, 11, 2, 1, '#ffd23a'); }]);
  tile('u', {}, [P => { stoneFloor(P); P.r(1, 1, 14, 14, '#2a2a34'); for (let i = 0; i < 4; i++) P.r(2 + i, 11 - i * 3, 12 - i * 2, 2, ['#9a9aa6', '#84848f', '#6c6c78', '#54545e'][i]); }]);
  tile('k', {}, [stoneFloor]);
  tile('w', { solid: true, shot: true }, [P => { P.r(0, 0, 16, 16, '#3d3d4a'); for (let y = 0; y < 16; y += 4) { P.r(0, y + 3, 16, 1, '#26262f'); P.r((y % 8 ? 3 : 11), y, 1, 3, '#26262f'); } P.dots(5, 2, ['#4c4c5c']); }]);
  tile('G', { solid: true, shot: true }, [0, 1].map(i => P => {
    grass(P, 50 + i); P.r(3, 14, 10, 1, 'rgba(0,0,0,0.25)');
    P.r(4, 4, 8, 10, '#8d9099'); P.r(5, 3, 6, 1, '#8d9099'); P.r(4, 4, 1, 10, '#b3b6bf'); P.r(11, 5, 1, 9, '#6a6d76');
    if (i) { P.r(7, 6, 2, 5, '#5d6068'); P.r(6, 7, 4, 1, '#5d6068'); } else { P.r(6, 6, 4, 1, '#5d6068'); P.r(6, 8, 4, 1, '#5d6068'); P.r(6, 10, 3, 1, '#5d6068'); }
  }));
  tile('o', { solid: true, shot: true }, [P => { grass(P, 60); P.r(3, 13, 11, 1, 'rgba(0,0,0,0.25)'); P.disc(8, 9, 5, '#8a8d96'); P.disc(7, 8, 3, '#a9acb5'); P.p(10, 11, '#6a6d76'); P.p(5, 11, '#6a6d76'); }]);
  tile('=', {}, [P => { P.r(0, 0, 16, 16, '#a8763e'); for (let y = 3; y < 16; y += 4) P.r(0, y, 16, 1, '#7a5226'); P.r(0, 0, 2, 16, '#6b4423'); P.r(14, 0, 2, 16, '#6b4423'); P.r(0, 0, 1, 16, '#8a5a2e'); }]);
  tile('L', { solid: true }, [P => { grass(P, 70); P.r(7, 6, 2, 9, '#5a3a1e'); P.r(5, 14, 6, 1, 'rgba(0,0,0,0.25)'); P.r(5, 1, 6, 6, '#e23a2c'); P.r(6, 0, 4, 1, '#ffd23a'); P.r(6, 7, 4, 1, '#ffd23a'); P.r(6, 2, 1, 4, '#ff7a5c'); }]);
  tile('X', { solid: true, shot: true }, [P => {
    sand(P, 9); P.r(2, 14, 12, 1, 'rgba(0,0,0,0.25)');
    P.r(3, 9, 10, 5, '#7d808a'); P.r(2, 12, 12, 2, '#63666f'); P.disc(8, 6, 5, '#9a9da7'); P.r(4, 1, 2, 2, '#9a9da7'); P.r(10, 1, 2, 2, '#9a9da7');
    P.r(5, 5, 2, 2, '#e23a2c'); P.r(9, 5, 2, 2, '#e23a2c'); P.r(6, 8, 4, 1, '#44464d'); P.p(6, 9, '#f4f4f4'); P.p(9, 9, '#f4f4f4');
  }]);
  tile('f', { solid: true }, [P => { grass(P, 80); P.r(0, 6, 16, 2, '#c99a62'); P.r(0, 10, 16, 2, '#a87a40'); P.r(2, 3, 2, 11, '#8a5a2e'); P.r(10, 3, 2, 11, '#8a5a2e'); }]);

  // ───────────── 主角 ─────────────
  const HEROES = [
    { fur: '#b5651d', skin: '#f6c89a', band: '#ffd23a', top: '#d8342c', sash: '#ffd23a', shoe: '#3a2416', eye: '#1a1208' },
    { fur: '#27408f', skin: '#fbd9b5', band: '#ff8a5c', top: '#2bb3a3', sash: '#f25c8a', shoe: '#f4f4f4', eye: '#14204a' }
  ];
  function drawHero(kind, dir, f) {
    return make(16, 16, P => {
      const K = HEROES[kind], r = P.r, p = P.p;
      r(4, 15, 8, 1, 'rgba(0,0,0,0.28)');
      const ly = f === 1 ? 13 : 14, ry = f === 2 ? 13 : 14;
      r(5, ly, dir === 'l' ? 3 : 2, 2, K.shoe); r(9, ry, dir === 'l' ? 3 : 2, 2, K.shoe);
      r(5, 9, 6, 5, K.top); if (kind === 1) r(4, 12, 8, 2, K.top); r(5, 11, 6, 1, K.sash);
      const arm = kind === 0 ? K.fur : K.skin;
      if (dir !== 'l') { r(4, 9, 1, 3, arm); r(11, 9, 1, 3, arm); } else r(7, 10, 2, 2, arm);
      if (kind === 0 && dir !== 'd') { p(12, 12, K.fur); p(13, 11, K.fur); p(13, 10, K.fur); p(14, 9, K.fur); }
      // 頭
      r(4, 1, 8, 8, K.fur); r(3, 2, 10, 6, K.fur);
      if (kind === 0) {
        if (dir === 'd') { r(5, 4, 6, 4, K.skin); r(4, 5, 8, 2, K.skin); r(2, 4, 1, 2, K.skin); r(13, 4, 1, 2, K.skin); r(4, 3, 8, 1, K.band); r(6, 5, 1, 2, K.eye); r(9, 5, 1, 2, K.eye); p(7, 7, '#a8432e'); p(8, 7, '#a8432e'); }
        else if (dir === 'u') { r(2, 4, 1, 2, K.skin); r(13, 4, 1, 2, K.skin); r(4, 3, 8, 1, K.band); }
        else { r(3, 4, 5, 4, K.skin); r(3, 3, 9, 1, K.band); r(5, 5, 1, 2, K.eye); r(9, 4, 1, 2, K.skin); p(3, 7, '#a8432e'); }
      } else {
        if (dir === 'd') { r(2, 0, 3, 3, K.fur); r(11, 0, 3, 3, K.fur); p(6, 0, K.band); p(9, 0, K.band); r(5, 4, 6, 4, K.skin); r(4, 5, 8, 2, K.skin); r(6, 5, 1, 2, K.eye); r(9, 5, 1, 2, K.eye); p(5, 7, '#f59ab0'); p(10, 7, '#f59ab0'); r(3, 7, 1, 3, K.fur); r(12, 7, 1, 3, K.fur); p(3, 1, '#f25c8a'); p(12, 1, '#f25c8a'); }
        else if (dir === 'u') { r(2, 0, 3, 3, K.fur); r(11, 0, 3, 3, K.fur); p(6, 0, K.band); p(9, 0, K.band); r(5, 8, 6, 3, K.fur); p(3, 1, '#f25c8a'); p(12, 1, '#f25c8a'); }
        else { r(10, 0, 3, 3, K.fur); p(6, 0, K.band); r(3, 4, 5, 4, K.skin); r(5, 5, 1, 2, K.eye); p(4, 7, '#f59ab0'); r(10, 7, 2, 4, K.fur); p(11, 1, '#f25c8a'); }
      }
    });
  }
  G.spr.hero = [0, 1].map(k => {
    const d = [0, 1, 2].map(f => drawHero(k, 'd', f)), u = [0, 1, 2].map(f => drawHero(k, 'u', f)), l = [0, 1, 2].map(f => drawHero(k, 'l', f));
    return [d, u, l, l.map(flip)]; // 0下 1上 2左 3右
  });

  // 月牙斬
  G.spr.slash = [0, 1, 2, 3].map(dir => make(24, 24, P => {
    for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) {
      const u = i - 11.5, v = j - 11.5; let a, b;
      if (dir === 3) { a = u; b = v; } else if (dir === 2) { a = -u; b = v; } else if (dir === 0) { a = v; b = u; } else { a = -v; b = u; }
      const d1 = Math.hypot(a + 4, b), d2 = Math.hypot(a + 9, b);
      if (d1 <= 11 && d2 > 11.5 && a > -2) P.p(i, j, d1 > 9.5 ? '#fffbe0' : (d1 > 7.5 ? '#ffe066' : '#ffb020'));
    }
  }));

  // ───────────── NPC 與物件 ─────────────
  function npc(robe, hat, beard, trim) {
    return make(16, 16, P => {
      const r = P.r, p = P.p;
      r(4, 15, 8, 1, 'rgba(0,0,0,0.28)'); r(5, 14, 2, 2, '#3a2416'); r(9, 14, 2, 2, '#3a2416');
      r(4, 9, 8, 5, robe); r(3, 10, 1, 3, robe); r(12, 10, 1, 3, robe); r(4, 12, 8, 1, trim);
      r(4, 2, 8, 7, '#f6c89a'); r(4, 1, 8, 2, hat); r(3, 2, 10, 1, hat);
      r(6, 5, 1, 2, '#1a1208'); r(9, 5, 1, 2, '#1a1208');
      if (beard) { r(5, 7, 6, 2, '#f4f4f4'); r(6, 9, 4, 2, '#f4f4f4'); r(7, 11, 2, 1, '#f4f4f4'); r(4, 4, 1, 1, '#f4f4f4'); r(11, 4, 1, 1, '#f4f4f4'); } else p(7, 7, '#a8432e');
    });
  }
  G.spr.npc = {
    elder: npc('#e8b923', '#b8322a', true, '#b8322a'),
    villager: npc('#3f6fb5', '#2a1a10', false, '#f4f4f4'),
    owner: npc('#b8322a', '#1f5e2a', false, '#ffd23a'),
    fisher: (() => { const c = npc('#8a6a44', '#d8b060', true, '#3a6a8a'), x = c.getContext('2d'); x.fillStyle = '#d8b060'; x.fillRect(1, 2, 14, 1); x.fillStyle = '#b8904a'; x.fillRect(0, 3, 16, 1); return c; })()
  };
  // 魚的像素圖（16x10），魚種資料在 maps.js 的 G.fish，所以用到時才產生
  G.fishSprite = function (id, F) {
    return make(16, 10, P => {
      const [c0, c1] = F.col, fin = F.fin || c0;
      if (id === 'sandal') { P.r(2, 3, 12, 5, c0); P.r(1, 4, 14, 3, c0); P.r(4, 2, 1, 7, c1); P.r(9, 2, 1, 7, c1); P.r(3, 4, 8, 1, c1); return; }
      if (id === 'clam') { P.disc(8, 7, 6, c0); P.x.clearRect(0, 8, 16, 2); P.r(2, 7, 12, 1, c1); for (let i = 5; i < 12; i += 3) P.r(i, 3, 1, 4, c1); P.p(8, 8, '#ffffff'); return; }
      P.r(0, 2, 3, 6, fin); P.r(1, 3, 2, 4, fin);
      P.r(3, 3, 11, 4, c0); P.r(4, 2, 8, 6, c0); P.r(5, 1, 4, 1, fin); P.r(5, 6, 8, 1, c1); P.r(13, 4, 2, 2, c0);
      if (id === 'koi') { P.r(6, 2, 3, 2, c1); P.r(10, 4, 2, 2, c1); }
      if (id === 'catfish') { P.r(14, 6, 2, 1, '#2a2420'); P.r(14, 3, 2, 1, '#2a2420'); }
      P.p(12, 3, '#ffffff'); P.p(12, 4, '#111111');
    });
  };
  G.spr.sign = make(16, 16, P => { P.r(7, 9, 2, 6, '#6b4423'); P.r(5, 15, 6, 1, 'rgba(0,0,0,0.28)'); P.r(2, 2, 12, 8, '#c99a62'); P.r(2, 2, 12, 1, '#e8c48c'); P.r(2, 9, 12, 1, '#8a5a2e'); P.r(4, 4, 8, 1, '#6b4423'); P.r(4, 6, 6, 1, '#6b4423'); });
  G.spr.chest = [0, 1].map(open => make(16, 16, P => {
    P.r(2, 15, 12, 1, 'rgba(0,0,0,0.28)'); P.r(2, 7, 12, 8, '#9a5a22'); P.r(2, 7, 12, 1, '#5a3410'); P.r(2, 14, 12, 1, '#5a3410'); P.r(2, 7, 1, 8, '#ffd23a'); P.r(13, 7, 1, 8, '#ffd23a');
    if (open) { P.r(2, 2, 12, 5, '#3a2008'); P.r(3, 3, 10, 3, '#1a0e04'); P.r(2, 1, 12, 1, '#c98a3a'); }
    else { P.r(2, 3, 12, 4, '#c07a30'); P.r(3, 2, 10, 1, '#c07a30'); P.r(2, 3, 12, 1, '#e2a04c'); P.r(7, 6, 2, 3, '#ffd23a'); }
  }));

  // ───────────── 敵人 ─────────────
  G.spr.ghost = [0, 1].map(f => make(16, 16, P => {
    P.disc(8, 6, 5.6, '#f2f4ff'); P.r(3, 6, 10, 7, '#f2f4ff'); P.r(3, 6, 1, 7, '#c9cdee'); P.disc(6, 4, 1.5, '#ffffff');
    for (let i = 0; i < 5; i++) P.r(3 + i * 2 + (f ? 1 : 0), 13, 1, 1 + ((i + f) % 2), '#f2f4ff');
    P.r(5, 5, 2, 3, '#27284a'); P.r(9, 5, 2, 3, '#27284a'); P.r(7, 10, 2, 1, '#e2586a');
  }));
  G.spr.turret = [
    make(16, 16, P => {
      P.r(6, 8, 5, 8, '#6a3fb0'); P.r(7, 9, 3, 7, '#c9a8f0'); for (let y = 10; y < 16; y += 2) P.r(7, y, 3, 1, '#9a78d0');
      P.disc(8, 6, 5.2, '#7d4fd0'); P.r(4, 0, 1, 3, '#ffd23a'); P.r(11, 0, 1, 3, '#ffd23a');
      P.r(5, 4, 2, 2, '#fff36a'); P.r(9, 4, 2, 2, '#fff36a'); P.p(6, 5, '#000'); P.p(9, 5, '#000'); P.r(6, 8, 4, 1, '#3a1f6a'); P.p(6, 9, '#fff'); P.p(9, 9, '#fff');
      P.r(3, 15, 10, 1, '#bcd3ff');
    }),
    make(16, 16, P => { P.r(4, 11, 8, 1, '#bcd3ff'); P.r(3, 12, 2, 1, '#bcd3ff'); P.r(11, 12, 2, 1, '#bcd3ff'); P.r(5, 13, 6, 1, '#7fa8f5'); })
  ];
  const archerL = make(16, 16, P => {
    const r = P.r, p = P.p;
    r(4, 15, 8, 1, 'rgba(0,0,0,0.28)'); r(5, 14, 2, 2, '#2a1a10'); r(9, 14, 2, 2, '#2a1a10');
    r(5, 9, 6, 5, '#3b4f9a'); r(5, 12, 6, 1, '#f2a23a');
    r(4, 2, 8, 7, '#c9503c'); r(3, 3, 10, 5, '#c9503c'); p(4, 1, '#f4e0a0'); p(11, 1, '#f4e0a0'); p(4, 0, '#f4e0a0'); p(11, 0, '#f4e0a0');
    r(5, 4, 2, 2, '#fff'); p(5, 5, '#000'); r(4, 7, 3, 1, '#5a1a10'); p(4, 8, '#fff');
    r(1, 6, 1, 8, '#7a4a1e'); p(2, 5, '#7a4a1e'); p(2, 14, '#7a4a1e'); r(2, 10, 3, 1, '#c9503c');
    r(12, 8, 2, 5, '#8a5a2e'); p(12, 7, '#f4f4f4'); p(13, 7, '#f4f4f4');
  });
  G.spr.archer = [archerL, flip(archerL)];

  // ───────────── 投射物、道具、介面 ─────────────
  G.spr.fire = make(8, 8, P => { P.disc(4, 4, 3.6, '#f2601c'); P.disc(4, 4, 2.4, '#ffb020'); P.disc(4, 4, 1.2, '#fff6c0'); });
  G.spr.bolt = make(8, 8, P => { P.disc(4, 4, 3.6, '#2f8fe8'); P.disc(4, 4, 2.4, '#7fd0ff'); P.disc(3.5, 3.5, 1.1, '#ffffff'); });
  const arrowL = make(12, 5, P => { P.r(2, 2, 10, 1, '#7a4a1e'); P.r(0, 2, 3, 1, '#d0d4dc'); P.p(1, 1, '#d0d4dc'); P.p(1, 3, '#d0d4dc'); P.p(11, 1, '#f4f4f4'); P.p(11, 3, '#f4f4f4'); P.p(10, 1, '#f4f4f4'); P.p(10, 3, '#f4f4f4'); });
  G.spr.arrow = [arrowL, flip(arrowL)];
  G.spr.coin = make(8, 8, P => { P.disc(4, 4, 3.8, '#d99a12'); P.disc(4, 4, 3, '#ffd23a'); P.r(3, 3, 2, 2, '#8a5a08'); P.p(2, 2, '#fff6c0'); });
  G.spr.tal = make(8, 10, P => { P.r(1, 0, 6, 10, '#ffe066'); P.r(1, 0, 6, 1, '#d99a12'); P.r(3, 2, 2, 6, '#d8342c'); P.r(2, 3, 4, 1, '#d8342c'); P.r(2, 6, 4, 1, '#d8342c'); });
  G.spr.pill = make(8, 9, P => { P.r(3, 0, 2, 2, '#8a5a2e'); P.disc(4, 3.5, 2.2, '#e8402f'); P.disc(4, 6, 3, '#e8402f'); P.p(3, 5, '#ff9a8a'); P.r(2, 4, 4, 1, '#ffd23a'); });
  G.spr.orb = make(8, 8, P => { P.disc(4, 4, 3.2, '#8a4fd8'); P.disc(4, 4, 2, '#c9a0ff'); P.p(3, 3, '#fff'); });
  function heart(mode) {
    return make(9, 8, P => {
      const rows = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
      rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== 'X') return; const full = mode === 2 || (mode === 1 && i < 4); P.p(i + 1, j, full ? '#e8283a' : '#3a2030'); }));
      if (mode) P.p(2, 1, '#ff9aa8');
      // 外框
      const x = P.x, img = x.getImageData(0, 0, 9, 8), d = img.data, out = [];
      for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) { if (d[(j * 9 + i) * 4 + 3]) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < 9 && jj < 8 && d[(jj * 9 + ii) * 4 + 3]) { out.push([i, j]); break; } } }
      out.forEach(([i, j]) => P.p(i, j, '#1a0810'));
    });
  }
  G.spr.heart = [heart(0), heart(1), heart(2)];
  G.spr.hpick = G.spr.heart[2];
  G.spr.token = make(12, 14, P => { P.r(2, 0, 8, 12, '#b8322a'); P.r(3, 12, 6, 1, '#b8322a'); P.r(4, 13, 4, 1, '#b8322a'); P.r(3, 1, 6, 10, '#ffd23a'); P.r(5, 2, 2, 8, '#b8322a'); P.r(4, 4, 4, 1, '#b8322a'); P.r(4, 7, 4, 1, '#b8322a'); });
  G.spr.lantern = make(12, 14, P => { P.r(5, 0, 2, 2, '#5a3a1e'); P.r(3, 2, 6, 1, '#ffd23a'); P.disc(6, 7, 5, '#e23a2c'); P.r(3, 4, 1, 6, '#ff7a5c'); P.r(5, 6, 2, 2, '#ffe066'); P.r(3, 11, 6, 1, '#ffd23a'); P.r(5, 12, 2, 2, '#ffd23a'); });
  G.spr.lanternHit = make(12, 14, P => { P.disc(6, 7, 5.5, '#fff6c0'); P.disc(6, 7, 3.5, '#ffffff'); });
})();
