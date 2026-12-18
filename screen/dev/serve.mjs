// serve.mjs [PORT] : serves the repository's folder, for the development page. No dependencies.
//   node screen/dev/serve.mjs      then open http://localhost:8765/screen/dev/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), port = Number(process.argv[2] || 8765);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg' };
http.createServer((req, res) => {
	let file = path.join(base, decodeURIComponent(new URL(req.url, 'http://x').pathname));
	if (!file.startsWith(base)) { res.writeHead(403).end(); return; }
	if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
	fs.readFile(file, (error, data) => { if (error) { res.writeHead(404).end('not found'); return; } res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data); });
}).listen(port, () => console.log(`http://localhost:${port}/screen/dev/`));
