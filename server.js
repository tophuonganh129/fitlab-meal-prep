/**
 * FITLAB MEAL PREP - ZERO-DEPENDENCY NODE.JS REST & WEBSOCKET SERVER
 * Chạy trực tiếp: node server.js (hoặc npm start)
 * Cung cấp: Static File Hosting + REST API (/api/health, /api/state) + WebSocket Realtime (< 1s)
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const DB_FILE = path.join(ROOT_DIR, 'database', 'runtime_data.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

let memoryState = null;
if (fs.existsSync(DB_FILE)) {
  try {
    memoryState = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    memoryState = null;
  }
}

const wsClients = new Set();

function broadcastWebSocket(payloadObj) {
  const json = JSON.stringify(payloadObj);
  const raw = Buffer.from(json, 'utf8');
  let header;
  if (raw.length < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = raw.length;
  } else if (raw.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(raw.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(raw.length), 2);
  }
  const frame = Buffer.concat([header, raw]);
  for (const socket of wsClients) {
    if (!socket.destroyed) {
      socket.write(frame);
    } else {
      wsClients.delete(socket);
    }
  }
}

const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];

  // Healthcheck
  if (urlPath === '/api/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'FitLab Meal Prep Server', wsClients: wsClients.size, serverTime: Date.now() }));
    return;
  }

  // Server authoritative clock
  if (urlPath === '/api/time' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, now: Date.now(), iso: new Date().toISOString() }));
    return;
  }

  // Get state
  if (urlPath === '/api/state' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(memoryState || {}));
    return;
  }

  // Sync state & broadcast via WebSocket
  if (urlPath === '/api/state' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) {
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body);
        const db = parsed && parsed.db;
        const isValidDb = db && typeof db === 'object' && db.version === 2 &&
          Array.isArray(db.users) && Array.isArray(db.dishes) && Array.isArray(db.orders);
        if (!isValidDb) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Dữ liệu đồng bộ không hợp lệ.' }));
          return;
        }
        memoryState = db;
        fs.writeFileSync(DB_FILE, JSON.stringify(memoryState, null, 2), 'utf8');
        broadcastWebSocket({ type: 'STATE_SYNC', db: memoryState, event: parsed.event, payload: parsed.payload });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Không thể xử lý dữ liệu JSON.' }));
      }
    });
    return;
  }

  // Static files
  let safePath = path.normalize(urlPath === '/' ? '/index.html' : urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(ROOT_DIR, safePath);

  if (!filePath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

// Pure RFC 6455 WebSocket handshake
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const acceptKey = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`
  );

  wsClients.add(socket);
  socket.on('close', () => wsClients.delete(socket));
  socket.on('error', () => wsClients.delete(socket));
});

server.listen(PORT, () => {
  console.log(`FitLab Meal Prep Server running at http://localhost:${PORT}`);
});

