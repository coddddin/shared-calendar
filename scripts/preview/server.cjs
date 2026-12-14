// Local-only preview: Firebase imports are replaced only in this separate bundle.
process.env.NODE_ENV = 'development';
process.env.BABEL_ENV = 'development';
const path = require('path');
const fs = require('fs');
const http = require('http');
const webpack = require('webpack');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'node_modules/.cache/live-preview');
const clients = new Set();
let state = { phase: 'building', revision: 0, message: '첫 화면을 준비하고 있습니다.' };
function publish(patch) {
  state = { ...state, ...patch };
  clients.forEach(response => response.write(`data: ${JSON.stringify(state)}\n\n`));
}
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>공유 달력 · 실시간 미리보기</title>
<style>body{margin:0}#preview-status{padding:10px 16px;background:#102a43;color:#fff;font:14px/1.5 system-ui;display:flex;gap:12px;align-items:center;flex-wrap:wrap}#preview-status strong{color:#8ee3c3}#preview-status button{margin-left:auto;background:transparent;color:white;border:1px solid #9fb3c8;border-radius:6px;padding:5px 10px;cursor:pointer}#preview-error{white-space:pre-wrap;padding:16px;color:#9b1c1c;background:#fff5f5;font:13px/1.5 monospace}</style></head>
<body><div id="preview-status"><strong>개발 미리보기</strong><span>테스트 데이터 · 변경 자동 반영</span><span id="build-status" role="status">연결 중…</span><button onclick="location.reload()">테스트 데이터 초기화</button></div><pre id="preview-error" hidden></pre><div id="root"></div>
<script>
let loaded=false;let version=null;
const statusNode=document.getElementById('build-status');
const errors=document.getElementById('preview-error');
window.addEventListener('error',event=>{errors.hidden=false;errors.textContent=event.message;statusNode.textContent='화면 실행 오류 · 수정 후 자동 반영됩니다.';});
const events=new EventSource('/events');
events.onmessage=event=>{const s=JSON.parse(event.data);statusNode.textContent=s.message;errors.hidden=s.phase!=='error';errors.textContent=s.phase==='error'?s.detail:'';
if(s.phase==='ready'){if(!loaded){loaded=true;version=s.revision;const script=document.createElement('script');script.src='/bundle.js?v='+version;document.body.appendChild(script);}else if(version!==s.revision){location.reload();}}};
events.onerror=()=>{statusNode.textContent='미리보기 연결이 끊겼습니다. 서버가 실행 중인지 확인해주세요.';};
</script></body></html>`;
const compiler = webpack({
  mode: 'development', devtool: 'source-map', context: root,
  entry: path.join(__dirname, 'entry.js'),
  output: { path: output, filename: 'bundle.js' },
  resolve: { alias: { 'firebase/firestore': path.join(__dirname, 'firestore.js') } },
  plugins: [new webpack.NormalModuleReplacementPlugin(/^\.\/firebase$/, path.join(__dirname, 'firebase.js'))],
  module: { rules: [
    { test: /\.js$/, exclude: /node_modules/, use: { loader: require.resolve('babel-loader'), options: { presets: [require.resolve('babel-preset-react-app')] } } },
    { test: /\.css$/, use: [require.resolve('style-loader'), require.resolve('css-loader')] },
  ] },
});
compiler.hooks.invalid.tap('PreviewStatus', () => publish({ phase: 'building', message: '코드 변경 감지 · 화면을 업데이트하고 있습니다…' }));
const server = http.createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' });
    clients.add(res); res.write(`data: ${JSON.stringify(state)}\n\n`);
    req.on('close', () => clients.delete(res)); return;
  }
  if (req.url.startsWith('/bundle.js')) {
    const file = path.join(output, req.url.split('?')[0] === '/bundle.js.map' ? 'bundle.js.map' : 'bundle.js');
    if (!fs.existsSync(file)) { res.writeHead(503); res.end('Building'); return; }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8'); fs.createReadStream(file).pipe(res); return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html);
});
server.on('error', error => { console.error(error.message); process.exit(1); });
server.listen(4174, '127.0.0.1', () => console.log('Live preview: http://127.0.0.1:4174'));
const watcher = compiler.watch({ aggregateTimeout: 200 }, (error, stats) => {
  if (error || stats.hasErrors()) {
    const detail = error ? error.message : stats.toString({ all: false, errors: true });
    publish({ phase: 'error', message: '빌드 오류 · 아래 내용을 확인해주세요.', detail }); console.error(detail); return;
  }
  const time = new Date().toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' });
  publish({ phase: 'ready', revision: state.revision + 1, message: '화면 반영 완료 · ' + time });
  console.log(state.message);
});
process.on('SIGINT', () => { clients.forEach(response => response.end()); watcher.close(() => server.close(() => process.exit(0))); });
