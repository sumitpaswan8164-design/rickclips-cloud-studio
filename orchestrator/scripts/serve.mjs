// Tiny zero-dependency static file server for local previews.
// Usage: node orchestrator/scripts/serve.mjs [--port 8787]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const portArgIdx = process.argv.indexOf('--port');
const PORT = portArgIdx > 0 ? Number(process.argv[portArgIdx + 1]) : 8787;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.jsx': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.hdr': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
};

const server = http.createServer((req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath === '/') {
      res.writeHead(302, {Location: '/canvas2d/preview.html'});
      res.end();
      return;
    }
    const target = path.resolve(ROOT, '.' + urlPath);
    if (!target.startsWith(ROOT)) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.writeHead(404);
      res.end('not found: ' + urlPath);
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(target).pipe(res);
  } catch (e) {
    res.writeHead(500);
    res.end(String(e));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[serve] RickClips previews at http://localhost:${PORT}/`);
  console.log(`[serve]   canvas: http://localhost:${PORT}/canvas2d/preview.html`);
  console.log(`[serve]   three : http://localhost:${PORT}/threejs/preview.html`);
});
