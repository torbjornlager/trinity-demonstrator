#!/usr/bin/env node
'use strict';
// Serves this checkout's Web Prolog Studio on the same origin as a running
// node, for development until nodes serve /studio (docs/EDITOR_UI_PLAN.md,
// Serving and phase 7). A GET for a file under web/ (with /studio for
// studio.html) is answered from the checkout; every other request, WebSocket
// upgrades included, goes to the node. The page then takes the node as its own
// (TrinityHost.nodeBase is the page's origin), with the node's cookies, and
// no CORS is involved. A browser's Origin header names the proxy, so it is
// rewritten to the node's origin, as if the page came from the node (nodes
// refuse WebSockets from other origins). Development only: it listens on
// 127.0.0.1.
//
//   node tools/serve-studio.cjs [node-url] [port]
//   node tools/serve-studio.cjs http://localhost:3052 3062
//     -> open http://localhost:3062/studio
const http = require('node:http');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
  '.pl': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8'
};

function localFile(webRoot, urlPath) {
  var decoded;
  try {
    if (urlPath === '/manual') urlPath = '/manual.html';
    decoded = decodeURIComponent(urlPath === '/studio' || urlPath === '/studio/' ? '/studio.html' : urlPath);
  } catch (error) {
    return null;
  }
  const file = path.normalize(path.join(webRoot, decoded));
  if (!file.startsWith(webRoot + path.sep)) return null;
  try {
    return fs.statSync(file).isFile() ? file : null;
  } catch (error) {
    return null;
  }
}

function createServer(options) {
  const webRoot = path.resolve(options.webRoot);
  const target = new URL(options.target);
  const targetPort = Number(target.port || 80);
  if (target.protocol !== 'http:') throw new Error('serve-studio proxies plain http:// nodes only');

  const server = http.createServer((req, res) => {
    const urlPath = new URL(req.url, 'http://localhost').pathname;
    const file = req.method === 'GET' || req.method === 'HEAD' ? localFile(webRoot, urlPath) : null;
    if (file) {
      res.writeHead(200, {'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
      if (req.method === 'HEAD') res.end();
      else fs.createReadStream(file).pipe(res);
      return;
    }
    const headers = Object.assign({}, req.headers, {host: target.host});
    if (headers.origin) headers.origin = target.origin;
    const options = {hostname: target.hostname, port: targetPort, path: req.url, method: req.method, headers};
    // SWI may close an idle socket while the development proxy reuses it.
    // Isolate the two announcement GETs without replaying session commands.
    if (req.method === 'GET' && (urlPath === '/node_info' || urlPath === '/version')) {
      options.agent = false;
      headers.connection = 'close';
    }
    const upstream = http.request(options, (up) => {
      res.writeHead(up.statusCode, up.headers);
      up.pipe(res);
    });
    upstream.on('error', (error) => {
      if (!res.headersSent) res.writeHead(502, {'Content-Type': 'text/plain; charset=utf-8'});
      res.end('serve-studio: ' + target.origin + ' did not answer: ' + error.message);
    });
    req.pipe(upstream);
  });

  // WebSocket upgrades (ACTOR nodes' /ws) are relayed byte for byte.
  server.on('upgrade', (req, socket, head) => {
    const upstream = net.connect(targetPort, target.hostname, () => {
      const lines = [req.method + ' ' + req.url + ' HTTP/1.1'];
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        const name = req.rawHeaders[i];
        const lower = name.toLowerCase();
        lines.push(name + ': ' + (lower === 'host' ? target.host : lower === 'origin' ? target.origin : req.rawHeaders[i + 1]));
      }
      upstream.write(lines.join('\r\n') + '\r\n\r\n');
      if (head && head.length) upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    // Either side closing closes the other; pipe() alone does not on destroy.
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
    upstream.on('close', () => socket.destroy());
    socket.on('close', () => upstream.destroy());
  });

  return server;
}

module.exports = {createServer};

if (require.main === module) {
  const target = process.argv[2] || 'http://localhost:3052';
  const port = Number(process.argv[3] || 3062);
  const server = createServer({webRoot: path.join(__dirname, '..', 'web'), target});
  server.listen(port, '127.0.0.1', () => {
    console.log('Web Prolog Studio for ' + new URL(target).origin + ' at http://localhost:' + server.address().port + '/studio');
  });
}
