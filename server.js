// 《枪阵防线》模式B 双人合作联机服务器 (HTTP 静态资源 + WebSocket 房间同步)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT || 8920);
const HOST = process.env.HOST || '127.0.0.1';
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  // 支持根路径与 /gunline/ 子路径
  let rel = urlPath.replace(/^\/gunline\/?/, '/');
  if (rel === '/' || rel === '') rel = '/index.html';

  const safePath = path.normalize(path.join(ROOT, rel));
  if (!safePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(safePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(safePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(data);
  });
});

// WebSocket 联机房间
const wss = new WebSocketServer({ server });
const rooms = new Map(); // code -> { code, clients: Map<playerId, ws>, boards: {1:{}, 2:{}}, ready: {1:false, 2:false}, phase: 'prep' }

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeCode() : code;
}

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function broadcast(room, msg, exceptId = null) {
  for (const [pid, ws] of room.clients.entries()) {
    if (pid === exceptId) continue;
    send(ws, msg);
  }
}

function sendRoomState(room) {
  broadcast(room, {
    type: 'room_state',
    code: room.code,
    players: Array.from(room.clients.keys()).sort(),
    ready: room.ready,
    phase: room.phase,
    boards: room.boards,
  });
}

function getRoomsSummary() {
  return Array.from(rooms.values()).map(r => ({
    code: r.code,
    count: r.clients.size,
    phase: r.phase,
    players: Array.from(r.clients.keys()).sort(),
  }));
}

function broadcastRoomsList() {
  const payload = JSON.stringify({ type: 'rooms_list', rooms: getRoomsSummary() });
  for (const c of wss.clients) {
    if (c.readyState === 1) c.send(payload);
  }
}

wss.on('connection', (ws) => {
  let curRoom = null;
  let playerId = null;

  // 刚连接即下发当前房间列表
  send(ws, { type: 'rooms_list', rooms: getRoomsSummary() });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'list_rooms') {
      send(ws, { type: 'rooms_list', rooms: getRoomsSummary() });
      return;
    }

    if (msg.type === 'create_room') {
      const code = makeCode();
      curRoom = {
        code,
        clients: new Map([[1, ws]]),
        boards: { 1: {}, 2: {} },
        ready: { 1: false, 2: false },
        phase: 'prep',
      };
      playerId = 1;
      rooms.set(code, curRoom);
      send(ws, { type: 'joined', code, playerId: 1 });
      sendRoomState(curRoom);
      broadcastRoomsList();
      return;
    }

    if (msg.type === 'join_room') {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) return send(ws, { type: 'error', message: `房间 ${code} 不存在` });
      if (room.clients.size >= 2) return send(ws, { type: 'error', message: `房间 ${code} 已满 (2/2)` });
      playerId = room.clients.has(1) ? 2 : 1;
      curRoom = room;
      room.clients.set(playerId, ws);
      send(ws, { type: 'joined', code, playerId });
      sendRoomState(room);
      broadcastRoomsList();
      return;
    }

    if (msg.type === 'leave_room') {
      if (curRoom && playerId) {
        curRoom.clients.delete(playerId);
        curRoom.boards[playerId] = {};
        curRoom.ready[playerId] = false;
        if (curRoom.clients.size === 0) rooms.delete(curRoom.code);
        else sendRoomState(curRoom);
        broadcastRoomsList();
      }
      curRoom = null;
      playerId = null;
      return;
    }

    if (!curRoom || !playerId) return;

    if (msg.type === 'board_sync') {
      const otherId = playerId === 1 ? 2 : 1;
      const otherBoard = curRoom.boards[otherId] || {};
      const cleaned = {};
      const conflicts = [];
      for (const [k, v] of Object.entries(msg.board || {})) {
        // 服务端权威防重叠：不能占据对方已占用的格子
        if (otherBoard[k]) {
          conflicts.push(k);
        } else {
          cleaned[k] = v;
        }
      }
      curRoom.boards[playerId] = cleaned;
      if (conflicts.length > 0) {
        send(ws, { type: 'board_conflict', keys: conflicts, board: cleaned });
      }
      broadcast(curRoom, { type: 'board_sync', playerId, board: curRoom.boards[playerId] }, playerId);
      return;
    }

    if (msg.type === 'set_ready') {
      curRoom.ready[playerId] = !!msg.ready;
      broadcast(curRoom, { type: 'ready_state', ready: curRoom.ready });
      // 两人都准备就绪，由房主 P1 启动波次
      if (curRoom.clients.size === 2 && curRoom.ready[1] && curRoom.ready[2] && curRoom.phase === 'prep') {
        curRoom.phase = 'battle';
        curRoom.ready[1] = false;
        curRoom.ready[2] = false;
        broadcast(curRoom, { type: 'start_wave', ready: curRoom.ready });
      }
      return;
    }

    if (msg.type === 'force_start' && playerId === 1 && curRoom.phase === 'prep') {
      curRoom.phase = 'battle';
      curRoom.ready[1] = false;
      curRoom.ready[2] = false;
      broadcast(curRoom, { type: 'start_wave', ready: curRoom.ready });
      return;
    }

    // 房主权威战斗快照广播给 P2
    if (msg.type === 'battle_snap' && playerId === 1) {
      broadcast(curRoom, { type: 'battle_snap', snap: msg.snap }, 1);
      return;
    }

    if (msg.type === 'wave_end' && playerId === 1) {
      curRoom.phase = 'prep';
      curRoom.ready[1] = false;
      curRoom.ready[2] = false;
      broadcast(curRoom, { type: 'wave_end', wave: msg.wave, hp: msg.hp, leaked: msg.leaked, cleared: msg.cleared });
      return;
    }
  });

  ws.on('close', () => {
    if (curRoom && playerId) {
      curRoom.clients.delete(playerId);
      curRoom.boards[playerId] = {};
      curRoom.ready[playerId] = false;
      if (curRoom.clients.size === 0) rooms.delete(curRoom.code);
      else sendRoomState(curRoom);
      broadcastRoomsList();
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Gunline TD listening on http://${HOST}:${PORT}`);
});
