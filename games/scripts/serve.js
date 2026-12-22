// Local web server for the games: npm start, then http://localhost:5500 (PORT changes it).
// Nothing is cached, so the browser never mixes old and new files while you edit (python's http.server lets it).
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT ?? 5500);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
};

createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://localhost');
    let path = normalize(join(ROOT, decodeURIComponent(pathname)));
    if (!path.startsWith(ROOT) || path.slice(ROOT.length).split(sep).some((part) => part.startsWith('.'))) throw new Error('outside');
    if ((await stat(path)).isDirectory()) {
      if (!pathname.endsWith('/')) {
        response.writeHead(302, { Location: `${pathname}/` }).end();
        return;
      }
      path = join(path, 'index.html');
      await stat(path);
    }
    const type = TYPES[extname(path)] ?? 'application/octet-stream';
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    createReadStream(path).pipe(response);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
}).listen(PORT, () => process.stdout.write(`Games on http://localhost:${PORT}\n`));
