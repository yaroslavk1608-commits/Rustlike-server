const WebSocket = require('ws');
const PORT = process.env.PORT || 8080;
const MAX_PLAYERS = 4;

function generateWorld() {
  const trees = [], rocks = [], npcs = [];
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 70;
    trees.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, s: 0.8 + Math.random() * 0.6 });
  }
  for (let i = 0; i < 25; i++) {
    const a = Math.random() * Math.PI * 2, r = 10 + Math.random() * 70;
    rocks.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, s: 0.6 + Math.random() * 0.6 });
  }
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * Math.PI * 2, r = 15 + Math.random() * 55;
    npcs.push({
      x: Math.cos(a) * r, y: Math.sin(a) * r,
      dir: Math.random() * Math.PI * 2,
      speed: 1.5 + Math.random(), timer: Math.random() * 3,
    });
  }
  return { trees, rocks, npcs };
}

const world = generateWorld();
const players = new Map();
let nextId = 1;

function broadcast(msg, exceptId = null) {
  const data = JSON.stringify(msg);
  for (const [id, p] of players) {
    if (id === exceptId) continue;
    if (p.ws.readyState === WebSocket.OPEN) p.ws.send(data);
  }
}

function sendState() {
  const list = {};
  for (const [id, p] of players) list[id] = { x: p.x, y: p.y, hp: p.hp, name: p.name };
  broadcast({ type: 'state', players: list, trees: world.trees, rocks: world.rocks, npcs: world.npcs });
}

const wss = new WebSocket.Server({ port: PORT });
console.log(`RustLike server on port ${PORT} | max ${MAX_PLAYERS} players`);

wss.on('connection', (ws) => {
  if (players.size >= MAX_PLAYERS) {
    ws.send(JSON.stringify({ type: 'error', message: 'Сервер заполнен (4/4)' }));
    ws.close();
    return;
  }

  const id = nextId++;
  const a = Math.random() * Math.PI * 2, r = 10 + Math.random() * 20;
  const player = {
    ws,
    x: Math.cos(a) * r, y: Math.sin(a) * r,
    hp: 100, name: 'Player' + id,
  };
  players.set(id, player);
  console.log(`Player ${id} connected. Total: ${players.size}`);

  ws.send(JSON.stringify({ type: 'init', id, world }));
  sendState();

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const p = players.get(id);
    if (!p) return;

    if (msg.type === 'move') {
      p.x = msg.x; p.y = msg.y;
      if (typeof msg.hp === 'number') p.hp = msg.hp;
      broadcast({ type: 'player', id, x: p.x, y: p.y, hp: p.hp, name: p.name }, id);
    } else if (msg.type === 'setName') {
      p.name = String(msg.name || '').slice(0, 16);
      sendState();
    } else if (msg.type === 'chat') {
      broadcast({ type: 'chat', id, name: p.name, text: String(msg.text || '').slice(0, 100) });
    } else if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', t: msg.t }));
    }
  });

  ws.on('close', () => {
    players.delete(id);
    console.log(`Player ${id} disconnected. Total: ${players.size}`);
    broadcast({ type: 'leave', id });
    sendState();
  });

  ws.on('error', (err) => console.error(`Player ${id} error:`, err.message));
});

setInterval(() => {
  for (const n of world.npcs) {
    n.timer -= 0.1;
    if (n.timer <= 0) { n.timer = 2 + Math.random() * 3; n.dir = Math.random() * Math.PI * 2; }
    n.x += Math.cos(n.dir) * n.speed * 0.1;
    n.y += Math.sin(n.dir) * n.speed * 0.1;
    if (Math.hypot(n.x, n.y) > 80) n.dir += Math.PI;
  }
  if (Math.random() < 0.2) sendState();
}, 100);
