import http from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(resolve(__dirname, 'index.html'), 'utf8');

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1:4173');

  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }

  if (url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/staging-path') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(html);
    return;
  }

  if (url.pathname === '/iframe-child.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!DOCTYPE html><html><body><p>Nested iframe content</p></body></html>');
    return;
  }

  if (url.pathname === '/api/profile') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ user: 'qa_tester', role: 'admin', source: 'real-server' }));
    return;
  }

  if (url.pathname === '/api/orders') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ orders: [{ id: 101, total: 500 }] }));
    return;
  }

  if (url.pathname === '/api/burst-ping') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ pong: true, ts: Date.now() }));
    return;
  }

  if (url.pathname === '/api/fuzz-crash') {
    const fuzzParam = url.searchParams.get('fuzz') || '';
    if (/OR 1=1|<script>/i.test(fuzzParam)) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unhandled fuzz crash on SQLi/XSS input' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ safe: true }));
    return;
  }

  if (url.pathname === '/api/admin-check') {
    const auth = req.headers.authorization || '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    let role = 'guest';
    try {
      const seg = token.split('.')[1] || '';
      const padded = seg.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
      role = String(payload.role || 'guest');
    } catch {
      role = 'invalid';
    }
    if (role === 'admin') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ granted: true, role: 'admin' }));
    } else {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ granted: false, role, error: 'Admin role required' }));
    }
    return;
  }

  if (url.pathname === '/api/fail-500') {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Upstream database timeout' }));
    return;
  }

  if (url.pathname === '/api/graphql') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        data: { user: { id: '42', name: 'Tanvir' } },
        errors: [{ message: 'Partial cache miss' }]
      })
    );
    return;
  }

  if (url.pathname === '/api/events-sse') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    res.write(`data: ${JSON.stringify({ msg: 'hello-sse', ok: true })}\n\n`);
    setTimeout(() => {
      if (!res.writableEnded) res.end();
    }, 300);
    return;
  }

  if (url.pathname === '/mock-trello/1/cards' && req.method === 'POST') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        id: 'card_999',
        shortUrl: 'http://127.0.0.1:4173/mock-trello/c/999'
      })
    );
    return;
  }

  if (url.pathname === '/mock-trello/1/cards/card_999/attachments' && req.method === 'POST') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'att_1' }));
    return;
  }

  // Intentionally 404 for broken image / dead link verification
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

server.listen(4173, '127.0.0.1', () => {
  console.log('SQA Hub QA Sandbox listening at http://127.0.0.1:4173');
});
