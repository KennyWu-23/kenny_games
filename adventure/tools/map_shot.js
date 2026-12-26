// 整張地圖拼成一張圖（在 play_t.html 裡跑，map_shot.sh 用）：一個畫面一個畫面畫，再接起來蓋滿網頁讓 Chrome 截圖
(() => { try {
  const R = G.R, K = G.K, q = new URLSearchParams(location.search), st = G.st, W = st.mw * 24, H = st.mh * 24, c = G.mk(W * R, H * R), g = c.getContext('2d');
  if (q.get('dark') === '0') { const d = G.maps[st.map]; d.dark = 0; d.darkRooms = null; (d.floors || []).forEach(f => { f.dark = 0; }); } // 古墓這種黑的地方：關掉黑暗才看得到地板和牆
  for (let y = 0; y < H; y += G.VH) for (let x = 0; x < W; x += G.VW) {
    const cx = Math.min(x, W - G.VW), cy = Math.min(y, H - G.VH);
    G.world.draw(Object.assign({}, st, { room: null, rain: 0, cam: { x: cx / K, y: cy / K } }), { noPlayer: true, noFx: true, noLight: q.get('light') === '0' });
    g.drawImage(G.world.buf, 0, 0, G.VW * R, G.VH * R, cx * R, cy * R, G.VW * R, G.VH * R);
  }
  const k = Math.min(1, 1920 / (W * R), 1440 / (H * R)); // 比視窗大的（迷宮）縮小到放得下
  c.style.cssText = `position:fixed;left:0;top:0;width:${W * R * k}px;height:${H * R * k}px;z-index:99`; document.body.appendChild(c);
} catch (e) { document.getElementById('err').textContent = 'ERR ' + e.message + e.stack; document.getElementById('err').style.zIndex = 999; } })();
