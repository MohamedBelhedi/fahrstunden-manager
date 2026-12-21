// Serves the production build from memory below /fahrstunden-manager/, like GitHub Pages does.
import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

const PORT = Number(process.argv[2] ?? 4183);
const BASE = '/fahrstunden-manager/';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

const files = new Map();
for (const entry of await readdir('dist', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = path.join(entry.parentPath, entry.name);
  const url = BASE + path.relative('dist', file).replaceAll(path.sep, '/');
  files.set(url, { body: await readFile(file), type: TYPES[path.extname(file)] ?? 'application/octet-stream' });
}
files.set(BASE, files.get(`${BASE}index.html`));

createServer((request, response) => {
  const file = files.get(new URL(request.url ?? '/', 'http://localhost').pathname);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-cache' }).end(file.body);
}).listen(PORT, 'localhost');
