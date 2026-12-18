'use strict';
// tools/serve-studio.cjs against a fake node: the checkout's files, the
// proxied HTTP API with its cookies, a WebSocket upgrade, and no way out of web/.
//   node tools/test-serve-studio.cjs
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {createServer} = require('./serve-studio.cjs');

const webRoot = path.join(__dirname, '..', 'web');

function listen(server) {
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function get(port, urlPath, options) {
  return new Promise((resolve, reject) => {
    const req = http.request(Object.assign({hostname: '127.0.0.1', port, path: urlPath}, options || {}), res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => resolve({status: res.statusCode, headers: res.headers, body}));
    });
    req.on('error', reject);
    if (options && options.body) req.write(options.body);
    req.end();
  });
}

(async () => {
  const seen = [];
  const announcements = [];
  const node = http.createServer((req, res) => {
    if (/^\/(node_info|version)(\?|$)/.test(req.url)) {
      announcements.push([req.socket, req.headers.connection]);
    }
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      seen.push({method: req.method, url: req.url, host: req.headers.host, cookie: req.headers.cookie || '', body,
        origin: req.headers.origin});
      res.writeHead(200, {'Content-Type': 'application/json', 'Set-Cookie': 'wp_visitor=v1; path=/'});
      res.end(JSON.stringify({type: 'spawned', pid: 7}));
    });
  });
  node.on('upgrade', (req, socket) => {
    seen.push({upgrade: req.url, host: req.headers.host, origin: req.headers.origin});
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
    socket.on('data', data => socket.write(data));
    socket.on('end', () => socket.end());   // an http.Server's sockets allow half-open
  });
  const nodePort = await listen(node);
  const proxy = createServer({webRoot, target: 'http://localhost:' + nodePort});
  const port = await listen(proxy);

  // The checkout's page and scripts.
  const page = await get(port, '/studio');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /text\/html/);
  assert.equal(page.body, fs.readFileSync(path.join(webRoot, 'studio.html'), 'utf8'));
  const script = await get(port, '/vendor/wp-client/isotope-session.js');
  assert.match(script.headers['content-type'], /javascript/);
  assert.equal(script.body, fs.readFileSync(path.join(webRoot, 'vendor/wp-client/isotope-session.js'), 'utf8'));
  assert.equal(seen.length, 0, 'files in web/ never reach the node');

  // Everything else goes to the node, with its cookies both ways.
  const spawned = await get(port, '/toplevel_spawn', {method: 'POST', body: '{"options":"[]"}',
    headers: {'Content-Type': 'application/json', Cookie: 'wp_visitor=v0', Origin: 'http://localhost:' + port}});
  assert.equal(spawned.status, 200);
  assert.deepEqual(JSON.parse(spawned.body), {type: 'spawned', pid: 7});
  assert.match(String(spawned.headers['set-cookie']), /wp_visitor=v1/);
  assert.deepEqual(seen.pop(), {method: 'POST', url: '/toplevel_spawn', host: 'localhost:' + nodePort,
    cookie: 'wp_visitor=v0', body: '{"options":"[]"}', origin: 'http://localhost:' + nodePort}, 'the Origin names the node');
  await get(port, '/node_info?x=1');
  const plainGet = seen.pop();
  assert.deepEqual([plainGet.url, plainGet.origin], ['/node_info?x=1', undefined], 'no Origin is added');
  await get(port, '/version');
  await get(port, '/node_info');
  assert.equal(announcements.length, 3);
  assert.equal(new Set(announcements.map(a => a[0])).size, 3);
  assert.ok(announcements.every(a => a[1] === 'close'));
  seen.length = 0;
  // A POST to a path that is also a file still goes to the node.
  await get(port, '/studio.html', {method: 'POST', body: 'x'});
  assert.equal(seen.pop().url, '/studio.html');

  // No way out of web/: such paths are the node's to answer.
  await get(port, '/..%2f..%2fREADME.md');
  assert.equal(seen.pop().url, '/..%2f..%2fREADME.md');

  // WebSocket upgrades are relayed.
  const echoed = await new Promise((resolve, reject) => {
    const req = http.request({hostname: '127.0.0.1', port, path: '/ws',
      headers: {Connection: 'Upgrade', Upgrade: 'websocket', Origin: 'http://localhost:' + port}});
    req.on('upgrade', (res, socket) => {
      socket.once('data', data => { resolve({status: res.statusCode, data: String(data)}); socket.destroy(); });
      socket.write('ping');
    });
    req.on('error', reject);
    req.end();
  });
  assert.deepEqual(echoed, {status: 101, data: 'ping'});
  assert.deepEqual(seen.pop(), {upgrade: '/ws', host: 'localhost:' + nodePort, origin: 'http://localhost:' + nodePort});

  // A node that is down gives a 502.
  const closedPort = nodePort;
  const closed = new Promise(resolve => node.close(resolve));
  node.closeAllConnections();
  await closed;
  const down = await get(port, '/node_info');
  assert.equal(down.status, 502);
  assert.match(down.body, new RegExp('localhost:' + closedPort + ' did not answer'));

  proxy.close();
  proxy.closeAllConnections();
  console.log('serve-studio: checkout files, proxied API and cookies, WebSocket upgrades and confinement check out');
})().catch(error => { console.error(error); process.exit(1); });
