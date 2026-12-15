/**
 * --------------------------------------------------------------------
 * docmd : the zero-config documentation engine.
 *
 * @package     @docmd/core (and ecosystem)
 * @website     https://docmd.io
 * @repository  https://github.com/docmd-io/docmd
 * @license     MIT
 * @copyright   Copyright (c) 2025-present docmd.io
 *
 * [docmd-source] - Please do not remove this header.
 * --------------------------------------------------------------------
 */

import path from 'path';
import http from 'http';
import fs from 'fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from './build.js';
import { TUI } from '@docmd/tui';
import { safePath as canonicalSafePath } from '@docmd/api';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function checkPortInUse(port: number): Promise<boolean> {
  // Probe binds to 127.0.0.1 only. We just need to know if the loopback
  // interface has the port — binding to 0.0.0.0 briefly exposed the probe
  // socket to the LAN.
  return new Promise((resolve) => {
    const tester = http.createServer()
      .once('error', (err: any) => resolve(err.code === 'EADDRINUSE'))
      .once('listening', () => tester.close(() => resolve(false)))
      .listen(port, '127.0.0.1');
  });
}

async function findAvailablePort(startPort: number): Promise<number> {
  let port = startPort;
  while (await checkPortInUse(port)) {
    port++;
  }
  return port;
}

async function start() {
  // Resolution logic: index.js is in dist/, public/ is its sibling at root
  const publicDir = await fs.realpath(path.resolve(__dirname, '..', 'public'));
  const initialPort = parseInt(process.env.PORT || '3000', 10);
  const port = await findAvailablePort(initialPort);

  // 2. Native HTTP Server
  const server = http.createServer(async (req, res) => {
    // Normalize path and prevent directory traversal attacks
    let rawPath: string;
    try {
      rawPath = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain', 'X-Content-Type-Options': 'nosniff' });
      res.end('Bad Request');
      return;
    }
    const safePathStr = rawPath.replace(/^[\\/]+/, '') || 'index.html';

    let filePath = path.resolve(publicDir, safePathStr);
    if (filePath === publicDir) {
      filePath = path.join(publicDir, 'index.html');
    }
    let allowedRoot = publicDir;
    if (!filePath.startsWith(publicDir + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain', 'X-Content-Type-Options': 'nosniff' });
      res.end('Forbidden');
      return;
    }
    try {
      filePath = canonicalSafePath(publicDir, safePathStr);
      if (filePath === publicDir) {
        filePath = path.join(publicDir, 'index.html');
      }
    } catch (e: any) {
      console.error('[LIVE 403 ERROR]', e.message, { publicDir, safePathStr });
      res.writeHead(403, { 'Content-Type': 'text/plain', 'X-Content-Type-Options': 'nosniff' });
      res.end('Forbidden');
      return;
    }

    // Dynamic routing for project-local user assets — strictly confined to <cwd>/assets (CWE-22)
    if (safePathStr.startsWith('assets/')) {
      try {
        const userAssetsRoot = await fs.realpath(path.resolve(process.cwd(), 'assets'));
        const assetRel = safePathStr.slice('assets/'.length);
        const resolvedCandidate = path.resolve(userAssetsRoot, assetRel);
        if (resolvedCandidate.startsWith(userAssetsRoot + path.sep)) {
          const candidate = canonicalSafePath(userAssetsRoot, assetRel);
          if (candidate.startsWith(userAssetsRoot + path.sep)) {
            const realCandidate = await fs.realpath(candidate);
            if (realCandidate.startsWith(userAssetsRoot + path.sep)) {
              filePath = realCandidate;
              allowedRoot = userAssetsRoot;
            }
          }
        }
      } catch {
        // fallback to bundled assets if not found locally or escaped assets/
      }
    }

    try {
      const normalizedFile = path.resolve(filePath);
      if (!normalizedFile.startsWith(allowedRoot + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain', 'X-Content-Type-Options': 'nosniff' });
        res.end('Forbidden');
        return;
      }

      let realPath = await fs.realpath(normalizedFile);
      if (!realPath.startsWith(allowedRoot + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain', 'X-Content-Type-Options': 'nosniff' });
        res.end('Forbidden');
        return;
      }

      const stats = await fs.stat(realPath);

      // If it's a directory, serve its index.html
      if (stats.isDirectory()) {
        const indexReal = await fs.realpath(path.join(realPath, 'index.html'));
        if (!indexReal.startsWith(allowedRoot + path.sep)) {
          res.writeHead(403, { 'Content-Type': 'text/plain', 'X-Content-Type-Options': 'nosniff' });
          res.end('Forbidden');
          return;
        }
        realPath = indexReal;
      }

      const ext = path.extname(realPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const content = await fs.readFile(realPath);

      res.writeHead(200, { 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff' });
      res.end(content);

    } catch (err: any) {
      if (err.code === 'ENOENT') {
        // SPA Fallback: for clean routes without file extension, serve index.html
        if (!path.extname(safePathStr) && !safePathStr.startsWith('assets/')) {
          try {
            const fallbackPath = canonicalSafePath(publicDir, 'index.html');
            const fallbackContent = await fs.readFile(fallbackPath);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(fallbackContent);
            return;
          } catch { /* proceed to 404 */ }
        }
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('500 Server Error');
      }
    }
  });

  // 3. Start Listening
  // Security: default to loopback. Set DOCMD_HOST=0.0.0.0 to expose on the
  // LAN. The Live editor serves the built site + the project's `assets/`
  // directory, so LAN exposure is opt-in only — same model as the main
  // dev server (packages/core/src/commands/dev.ts).
  const BIND_HOST = process.env.DOCMD_HOST || '127.0.0.1';
  if (BIND_HOST !== '127.0.0.1' && BIND_HOST !== '::1' && BIND_HOST !== 'localhost') {
    TUI.warn(
      `Live editor bound to ${BIND_HOST} (LAN). Any host able to reach this port ` +
      `can browse the served site.`
    );
  }
  server.listen(port, BIND_HOST, () => {
    TUI.section('Live Editor Running', TUI.green);
    TUI.item('Local Access', `http://127.0.0.1:${port}`, TUI.bold, TUI.green);
    if (BIND_HOST !== '127.0.0.1' && BIND_HOST !== '::1' && BIND_HOST !== 'localhost') {
      TUI.item('LAN Access', `http://${BIND_HOST}:${port}`, TUI.bold, TUI.yellow);
    }
    TUI.item('Serving from', path.relative(process.cwd(), publicDir) || '.', TUI.dim, TUI.green);
    TUI.footer(TUI.green);
  });

  server.on('error', (err: any) => {
    TUI.error('Live server error', err.message);
    process.exit(1);
  });

  // Graceful shutdown - suppress ^C display
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', (data) => {
      if (data[0] === 0x03) {
        process.emit('SIGINT' as any);
      }
    });
  }

  let isShuttingDown = false;
  process.on('SIGINT', () => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    if (process.stdin.isTTY) process.stdin.setRawMode(false);

    TUI.success('Shutting down Live Editor...\n');
    server.close();
    process.exit(0);
  });
}

export { start, build };