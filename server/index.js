// Letters of Olympus: host server.
// Serves the game to browsers on the LAN and runs the shared world.

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import qrcode from 'qrcode-terminal';
import { Store } from './store.js';
import { Room } from './rooms.js';
import { MAPS } from '../shared/world.js';
import { isChristmasDate, setFestive, festiveOn } from '../shared/season.js';

// Seasonal events follow the host's clock, unless FESTIVE=1 / FESTIVE=0 is set.
function updateSeason() {
  setFestive(process.env.FESTIVE ? process.env.FESTIVE === '1' : isChristmasDate());
}
updateSeason();
setInterval(updateSeason, 60 * 60 * 1000);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const store = new Store(process.env.DATA_FILE || path.join(ROOT, 'data', 'profiles.json'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function lanUrls() {
  const urls = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) urls.push(`http://${a.address}:${PORT}`);
    }
  }
  return urls;
}

// --- static files ------------------------------------------------------

function serveFile(res, base, rel) {
  const file = path.resolve(base, '.' + rel);
  if (!file.startsWith(base + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (url.startsWith('/shared/')) return serveFile(res, path.join(ROOT, 'shared'), url.slice('/shared'.length));
  return serveFile(res, path.join(ROOT, 'public'), url === '/' ? '/index.html' : url);
});

// --- multiplayer -------------------------------------------------------

const rooms = new Map();
let nextConn = 1;

function getRoom(id) {
  if (!rooms.has(id)) rooms.set(id, new Room(id));
  return rooms.get(id);
}

function partyNames() {
  const party = rooms.get('party');
  return party ? [...party.players.values()].map((p) => `${p.avatar} ${p.name}`) : [];
}

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  const connId = nextConn++;
  let player = null;
  let room = null;
  const send = (msg) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(msg));
  };

  send({ type: 'hello', connId, urls: lanUrls(), profiles: store.list(), party: partyNames(), festive: festiveOn() });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    switch (msg.type) {
      case 'lobby':
        send({ type: 'lobby', profiles: store.list(), party: partyNames() });
        break;

      case 'createProfile': {
        const p = store.create(msg);
        send({ type: 'created', id: p.id });
        send({ type: 'lobby', profiles: store.list(), party: partyNames() });
        break;
      }

      case 'join': {
        const profile = store.get(msg.profileId);
        if (!profile) return send({ type: 'error', text: 'That hero could not be found.' });
        if (room) room.removePlayer(connId);
        room = getRoom(msg.mode === 'party' ? 'party' : `solo:${profile.id}`);
        let pos = profile.pos;
        if (!pos || !MAPS[pos.map]) pos = { map: 'agora', ...MAPS.agora.spawn };
        player = {
          connId, send, profileId: profile.id, name: profile.name, avatar: profile.avatar,
          cosmetics: profile.cosmetics || [], map: pos.map, x: pos.x, y: pos.y, encId: null,
        };
        room.addPlayer(player);
        store.update(profile.id, { lastPlayed: Date.now() });
        send({ type: 'joined', room: room.id, profile, you: connId, festive: festiveOn() });
        console.log(`${profile.avatar} ${profile.name} joined ${room.id === 'party' ? 'the party' : 'a solo world'}`);
        break;
      }

      case 'save':
        if (player) {
          store.update(player.profileId, {
            skill: msg.skill, quests: msg.quests, settings: msg.settings, cosmetics: msg.cosmetics,
          });
          if (Array.isArray(msg.cosmetics)) player.cosmetics = msg.cosmetics;
          room.dirty = true;
        }
        break;

      case 'move':
        if (player) {
          room.move(player, msg.map, msg.x, msg.y, msg.mounted);
          store.update(player.profileId, { pos: { map: player.map, x: player.x, y: player.y } });
        }
        break;

      case 'encStart':
        if (player) room.startEncounter(player, msg.creatureId);
        break;
      case 'encJoin':
        if (player) room.joinEncounter(player, msg.encId);
        break;
      case 'encLeave':
        if (player?.encId) room.leaveEncounter(player);
        break;
      case 'progress':
        if (player) room.progress(player, msg.value);
        break;
      case 'hit':
        if (player) room.hit(player, msg.power);
        break;
      case 'emote':
        if (player && typeof msg.text === 'string') {
          const text = msg.text.slice(0, 40);
          for (const p of room.players.values()) {
            if (p.map === player.map) p.send({ type: 'emote', by: connId, text });
          }
        }
        break;
    }
  });

  ws.on('close', () => {
    if (room && player) {
      room.removePlayer(connId);
      console.log(`${player.avatar} ${player.name} left`);
      if (room.empty && room.id !== 'party') rooms.delete(room.id);
    }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) room.tick(now);
}, 1000);

setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.dirty) continue;
    room.dirty = false;
    for (const p of room.players.values()) p.send(room.snapshotFor(p));
  }
}, 100);

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    store.flush();
    process.exit(0);
  });
}

server.listen(PORT, () => {
  const urls = lanUrls();
  console.log('\n  🏛️  Letters of Olympus is running!' + (festiveOn() ? '  🎄 Christmas is on!' : '') + '\n');
  console.log(`  On this computer:  http://localhost:${PORT}`);
  for (const u of urls) console.log(`  On the network:    ${u}`);
  if (urls[0]) {
    console.log('\n  Scan to join from another device:\n');
    qrcode.generate(urls[0], { small: true }, (q) => console.log(q.replace(/^/gm, '  ')));
  }
  console.log('  Press Ctrl+C to stop.\n');
});
