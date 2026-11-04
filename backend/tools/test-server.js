'use strict';
/**
 * Local test server for Phase 2 manual testing.
 * Simulates UP, SLOW, and DOWN endpoints without needing a real website.
 *
 * Usage:
 *   node tools/test-server.js
 *
 * Routes:
 *   GET /ok     → 200 OK  (immediate)
 *   GET /slow   → 200 OK  (after 3-second delay — triggers DEGRADED if threshold < 3000ms)
 *   GET /error  → 500     (triggers DOWN after 3 failed attempts)
 *   POST /stop  → shuts down the server (to test recovery to DOWN)
 */
const http = require('http');

const PORT = process.env.TEST_SERVER_PORT || 7777;

const server = http.createServer((req, res) => {
  const url = req.url;
  const method = req.method;

  if (url === '/ok') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    console.log('[test-server] GET /ok → 200');

  } else if (url === '/slow') {
    setTimeout(() => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'slow' }));
      console.log('[test-server] GET /slow → 200 (after 3s)');
    }, 3000);

  } else if (url === '/error') {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal server error' }));
    console.log('[test-server] GET /error → 500');

  } else if (url === '/stop' && method === 'POST') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Server stopping…' }));
    console.log('[test-server] Stopping server (simulates outage)');
    server.close(() => {
      console.log('[test-server] Server stopped. Monitor a site pointing to /ok to see it go DOWN.');
      process.exit(0);
    });

  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  }
});

server.listen(PORT, () => {
  console.log(`[test-server] Running on http://localhost:${PORT}`);
  console.log('  GET  /ok    → 200 (UP)');
  console.log('  GET  /slow  → 200 after 3s (DEGRADED if threshold < 3000ms)');
  console.log('  GET  /error → 500 (DOWN after 3 retries)');
  console.log('  POST /stop  → kill this server (simulate outage)');
});

