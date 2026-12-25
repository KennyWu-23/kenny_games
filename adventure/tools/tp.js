// 觸控測試：tp=目標:dx:dy:down|up@秒（目標 stick 或按鈕的 data-k）
window.tps = (new URLSearchParams(location.search).get('tp') || '').split(',').filter(Boolean).map(s => { const [m, t] = s.split('@'), [el, dx, dy, ty] = m.split(':'); return { el, dx: +dx, dy: +dy, ty, t: +t, done: false }; });
window.tpStep = gt => { for (const p of tps) if (!p.done && gt >= p.t) { p.done = true;
  const el = p.el === 'stick' ? document.getElementById('stick') : document.querySelector('#pad [data-k="' + p.el + '"]'); const r = el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent(p.ty === 'down' ? 'pointerdown' : 'pointerup', { pointerId: p.el === 'stick' ? 7 : 8, clientX: r.left + r.width / 2 + p.dx, clientY: r.top + r.height / 2 + p.dy, bubbles: true, cancelable: true })); } };
// ev=程式碼@秒（多個用 ;; 隔開）：測試用，在指定的遊戲時間執行一段程式
window.evs = (new URLSearchParams(location.search).get('ev') || '').split(';;').filter(Boolean).map(s => { const i = s.lastIndexOf('@'); return { code: s.slice(0, i), t: +s.slice(i + 1), done: false }; });
window.evStep = gt => { for (const v of evs) if (!v.done && gt >= v.t) { v.done = true; try { (0, eval)(v.code); } catch (err) { (window.OUTS = window.OUTS || []).push('EVERR ' + err.message + '#'); } } };
window.OUTS = []; window.out = s => { OUTS.push('OUT ' + s + '#'); };
// evf=檔名@秒（多個用逗號隔開）：在指定的遊戲時間載入 tools/ 底下的一支腳本（程式太長塞不進網址時用，例如 progress.js）
window.evfs = (new URLSearchParams(location.search).get('evf') || '').split(',').filter(Boolean).map(s => { const i = s.lastIndexOf('@'); return { src: s.slice(0, i), t: +s.slice(i + 1), done: false }; });
window.evfStep = gt => { for (const v of evfs) if (!v.done && gt >= v.t) { v.done = true; const sc = document.createElement('script'); sc.src = v.src; sc.onerror = () => OUTS.push('EVERR 載入不了 ' + v.src + '#'); document.body.appendChild(sc); } };
