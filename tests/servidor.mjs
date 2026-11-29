// servidor dos testes: os arquivos do app com o config.js vazio (sem Supabase) e sem o service worker
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.xlsx': 'application/octet-stream' };
http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/config.js') { res.setHeader('Content-Type', 'text/javascript'); res.end('window.AURIVERDE_CONFIG = {};'); return; }
  const arq = normalize(join(RAIZ, p === '/' ? 'index.html' : p));
  if (p === '/sw.js' || !arq.startsWith(RAIZ + sep) || /node_modules|\.git/.test(p)) { res.statusCode = 404; res.end(); return; }
  try {
    const b = await readFile(arq);
    res.setHeader('Content-Type', (TIPOS[extname(arq)] || 'application/octet-stream') + (/\.(html|js|css|json)$/.test(arq) ? '; charset=utf-8' : ''));
    res.setHeader('Cache-Control', 'no-store');
    res.end(b);
  } catch (e) { res.statusCode = 404; res.end(); }
}).listen(Number(process.env.PORTA || 8155));
