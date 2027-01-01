#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SITE_CONFIG } from '../config/site-config.js';

const PORT = Number(process.env.PORT || 4173);
const SERVE_DIR = SITE_CONFIG.distDir;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin'
};

async function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const safeRel = path.normalize(clean).replace(/^(\.\.(\/|\\|$))+/, '');
  let target = path.join(SERVE_DIR, safeRel);

  try {
    const stat = await fs.stat(target);
    if (stat.isDirectory()) {
      target = path.join(target, 'index.html');
    }
    await fs.access(target);
    return { file: target, status: 200 };
  } catch {
    const notFound = path.join(SERVE_DIR, '404.html');
    try {
      await fs.access(notFound);
      return { file: notFound, status: 404 };
    } catch {
      return { file: null, status: 404 };
    }
  }
}

const server = http.createServer(async (req, res) => {
  const { file, status } = await resolveFile(req.url || '/');
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain', ...SECURITY_HEADERS });
    res.end('404 Not Found');
    return;
  }
  const ext = path.extname(file).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const data = await fs.readFile(file);
  res.writeHead(status, { 'Content-Type': contentType, ...SECURITY_HEADERS });
  res.end(data);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[preview] WOMA static site (dist/) running at http://127.0.0.1:${PORT}/`);
});
