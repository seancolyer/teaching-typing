// A room is one copy of the world. Playing alone gets a private room;
// playing together puts everyone in the shared "party" room.
//
// The server owns creatures and encounters. Movement is trusted from the
// client (it is a LAN game for a family), with basic sanity checks.

import { MAPS, CREATURES, isWalkable, objectAt, mapCreatures } from '../shared/world.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const COMBO_MS = 2500;
let nextEncId = 1;

export class Room {
  constructor(id) {
    this.id = id;
    this.players = new Map(); // connId -> player
    this.creatures = {}; // map -> creature[]
    this.encounters = new Map();
    this.dirty = true;
  }

  get empty() {
    return this.players.size === 0;
  }

  addPlayer(player) {
    this.players.set(player.connId, player);
    this.ensureCreatures(player.map);
    this.dirty = true;
  }

  removePlayer(connId) {
    const p = this.players.get(connId);
    if (!p) return;
    if (p.encId) this.leaveEncounter(p);
    this.players.delete(connId);
    this.dirty = true;
  }

  ensureCreatures(map) {
    if (this.creatures[map]) return;
    const list = [];
    this.creatures[map] = list; // registered first so placement sees earlier creatures
    for (const spec of mapCreatures(map)) {
      for (let i = 0; i < spec.count; i++) {
        const c = { id: `${map}-${spec.kind}-${i}`, kind: spec.kind, map, area: spec.area, state: 'gone', x: -1, y: -1 };
        this.placeRandomly(c);
        c.state = 'idle';
        list.push(c);
      }
    }
  }

  occupied(map, x, y) {
    if (objectAt(map, x, y)) return true;
    for (const p of this.players.values()) if (p.map === map && p.x === x && p.y === y) return true;
    for (const c of this.creatures[map] || []) if (c.state !== 'gone' && c.x === x && c.y === y) return true;
    return false;
  }

  placeRandomly(c) {
    const { x0, y0, x1, y1 } = c.area;
    for (let tries = 0; tries < 200; tries++) {
      const x = x0 + Math.floor(Math.random() * (x1 - x0 + 1));
      const y = y0 + Math.floor(Math.random() * (y1 - y0 + 1));
      if (isWalkable(c.map, x, y) && !this.occupied(c.map, x, y)) {
        c.x = x;
        c.y = y;
        return;
      }
    }
  }

  findCreature(id) {
    for (const list of Object.values(this.creatures)) {
      const c = list.find((k) => k.id === id);
      if (c) return c;
    }
    return null;
  }

  tick(now) {
    const activeMaps = new Set([...this.players.values()].map((p) => p.map));
    for (const map of activeMaps) {
      for (const c of this.creatures[map] || []) {
        if ((c.state === 'gone' || c.state === 'asleep') && now >= c.respawnAt) {
          if (c.state === 'gone') this.placeRandomly(c);
          c.state = 'idle';
          this.dirty = true;
        }
        if (c.state !== 'idle' || Math.random() > 0.35) continue;
        const [dx, dy] = DIRS[Math.floor(Math.random() * 4)];
        const nx = c.x + dx;
        const ny = c.y + dy;
        const { x0, y0, x1, y1 } = c.area;
        if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
        if (!isWalkable(map, nx, ny) || this.occupied(map, nx, ny)) continue;
        c.x = nx;
        c.y = ny;
        this.dirty = true;
      }
    }
  }

  snapshotFor(player) {
    const players = [...this.players.values()]
      .filter((p) => p.map === player.map)
      .map((p) => ({
        id: p.connId, name: p.name, avatar: p.avatar, x: p.x, y: p.y,
        busy: !!p.encId, mounted: !!p.mounted,
        hat: p.cosmetics?.includes('laurel') ? '🌿' : null,
        scarf: !!p.cosmetics?.includes('scarf'),
      }));
    const creatures = (this.creatures[player.map] || [])
      .filter((c) => c.state !== 'gone')
      .map((c) => ({ id: c.id, kind: c.kind, x: c.x, y: c.y, state: c.state }));
    return { type: 'snap', players, creatures };
  }

  move(player, map, x, y, mounted) {
    if (!MAPS[map]) return;
    player.mounted = !!mounted;
    const portal = objectAt(map, x, y);
    if (!isWalkable(map, x, y) && portal?.kind !== 'portal') return;
    if (player.map !== map) {
      if (player.encId) this.leaveEncounter(player);
      this.ensureCreatures(map);
    }
    player.map = map;
    player.x = x;
    player.y = y;
    this.dirty = true;
  }

  // --- encounters -------------------------------------------------------

  startEncounter(player, creatureId) {
    if (player.encId) return;
    const c = this.findCreature(creatureId);
    if (!c || c.map !== player.map) return;
    if (Math.abs(c.x - player.x) + Math.abs(c.y - player.y) > 2) return;

    if (c.state === 'busy' && c.encId) {
      this.joinEncounter(player, c.encId);
      return;
    }
    if (c.state !== 'idle') return;

    const def = CREATURES[c.kind];
    const enc = {
      id: nextEncId++, creatureId: c.id, kind: c.kind, map: c.map,
      hp: def.hp, maxHp: def.hp, participants: new Map(),
    };
    c.state = 'busy';
    c.encId = enc.id;
    this.encounters.set(enc.id, enc);
    enc.participants.set(player.connId, { lastHit: 0, progress: 0 });
    player.encId = enc.id;
    this.dirty = true;
    this.sendEncounter(enc);

    for (const other of this.players.values()) {
      if (other !== player && other.map === c.map && !other.encId) {
        other.send({ type: 'invite', encId: enc.id, from: player.name, kind: c.kind });
      }
    }
  }

  joinEncounter(player, encId) {
    const enc = this.encounters.get(encId);
    if (!enc || player.encId || player.map !== enc.map) return;
    const extra = Math.ceil(CREATURES[enc.kind].hp * 0.6);
    enc.hp += extra;
    enc.maxHp += extra;
    enc.participants.set(player.connId, { lastHit: 0, progress: 0 });
    player.encId = enc.id;
    this.dirty = true;
    this.sendEncounter(enc);
  }

  leaveEncounter(player) {
    const enc = this.encounters.get(player.encId);
    player.encId = null;
    this.dirty = true;
    if (!enc) return;
    enc.participants.delete(player.connId);
    player.send({ type: 'encEnd', encId: enc.id, result: 'fled', kind: enc.kind });
    if (enc.participants.size === 0) {
      this.encounters.delete(enc.id);
      const c = this.findCreature(enc.creatureId);
      if (c) {
        c.state = 'idle';
        c.encId = null;
      }
      return;
    }
    const extra = Math.ceil(CREATURES[enc.kind].hp * 0.6);
    enc.maxHp -= extra;
    enc.hp = Math.max(0.5, Math.min(enc.hp, enc.maxHp));
    this.sendEncounter(enc);
  }

  progress(player, value) {
    const enc = this.encounters.get(player.encId);
    if (!enc) return;
    const part = enc.participants.get(player.connId);
    if (part) part.progress = Math.max(0, Math.min(1, Number(value) || 0));
    this.sendEncounter(enc);
  }

  hit(player, power) {
    const enc = this.encounters.get(player.encId);
    if (!enc) return;
    const now = Date.now();
    const me = enc.participants.get(player.connId);
    let amount = Math.max(0.5, Math.min(1.6, Number(power) || 1));

    // Harmony: two different players finishing words close together.
    let combo = false;
    for (const [id, part] of enc.participants) {
      if (id !== player.connId && now - part.lastHit < COMBO_MS) combo = true;
    }
    if (combo) amount += 0.5;
    me.lastHit = now;
    me.progress = 0;
    enc.hp = Math.max(0, enc.hp - amount);

    for (const id of enc.participants.keys()) {
      this.players.get(id)?.send({ type: 'hitFx', by: player.connId, name: player.name, amount, combo });
    }

    if (enc.hp <= 0) this.finishEncounter(enc);
    else this.sendEncounter(enc);
  }

  finishEncounter(enc) {
    const def = CREATURES[enc.kind];
    const c = this.findCreature(enc.creatureId);
    if (c) {
      c.state = def.hide ? 'gone' : 'asleep';
      c.encId = null;
      c.respawnAt = Date.now() + def.respawnMs;
    }
    const names = [...enc.participants.keys()].map((id) => this.players.get(id)?.name).filter(Boolean);
    for (const id of enc.participants.keys()) {
      const p = this.players.get(id);
      if (!p) continue;
      p.encId = null;
      p.send({ type: 'encEnd', encId: enc.id, result: 'friend', kind: enc.kind, with: names });
    }
    this.encounters.delete(enc.id);
    this.dirty = true;
  }

  sendEncounter(enc) {
    const msg = {
      type: 'enc', id: enc.id, kind: enc.kind, hp: enc.hp, maxHp: enc.maxHp,
      participants: [...enc.participants].map(([id, part]) => {
        const p = this.players.get(id);
        return { id, name: p?.name, avatar: p?.avatar, progress: part.progress };
      }),
    };
    for (const id of enc.participants.keys()) this.players.get(id)?.send(msg);
  }
}
