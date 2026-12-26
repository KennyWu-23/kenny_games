// perf_real.js <設定檔資料夾> <Chrome> <網址>：量速度用。headless 平常用虛擬時間，performance.now() 在裡面不會動；這支用真的時間開一頁，頁面算完把結果送回來（window.OUTS），印出來就關掉
const { spawn } = require('child_process'), http = require('http'), [, , prof, chrome, url] = process.argv; let c;
const end = s => { console.log(s); c.kill(); setTimeout(() => process.exit(), 300); };
const srv = http.createServer((q, r) => { r.end(); const s = new URL(q.url, 'http://x').searchParams.get('r'); if (s) end(s); }).listen(0, '127.0.0.1', () => {
  c = spawn(chrome, ['--user-data-dir=' + prof, '--headless=new', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--allow-file-access-from-files', '--window-size=960,600', '--remote-debugging-port=0', url + '&report=' + srv.address().port], { stdio: 'ignore' }); c.on('error', e => end('ERR ' + e.message));
}); setTimeout(() => end('時間到，沒有結果'), 55000);
