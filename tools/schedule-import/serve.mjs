#!/usr/bin/env node
/* ============================================================
   serve.mjs — a static file server, because the importer imports the
   migration modules LIVE and browsers refuse cross-directory ES module
   imports over file://.

     node tools/schedule-import/serve.mjs          # http://localhost:8752/
     node tools/schedule-import/serve.mjs 9000     # pick a port

   Serves the REPO ROOT, read-only, GET/HEAD only, no directory traversal,
   bound to 127.0.0.1. Node built-ins only. It is a dev convenience, not a
   deployment: nothing here belongs on a public interface.
   ============================================================ */

import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.argv[2]) || 8752;
const ENTRY = '/tools/schedule-import/index.html';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.tsv': 'text/tab-separated-values; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.ics': 'text/calendar; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const server = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end('Read-only server.');
    return;
  }
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, `http://localhost:${PORT}`).pathname);
  } catch {
    res.writeHead(400).end('Bad URL');
    return;
  }
  if (urlPath === '/' || urlPath === '') urlPath = ENTRY;

  const abs = path.resolve(ROOT, `.${path.posix.normalize(urlPath)}`);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) {
    res.writeHead(403).end('Outside the repo.');
    return;
  }

  let st;
  try { st = statSync(abs); } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end(`Not found: ${urlPath}`);
    return;
  }
  if (st.isDirectory()) {
    res.writeHead(302, { Location: `${urlPath.replace(/\/$/, '')}/index.html` }).end();
    return;
  }

  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(abs).toLowerCase()] || 'application/octet-stream',
    'Content-Length': st.size,
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(abs).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`GameFilmNow schedule intake → http://localhost:${PORT}${ENTRY}`);
  console.log(`serving ${ROOT} (read-only). Ctrl-C to stop.`);
});
