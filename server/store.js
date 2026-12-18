// Player profiles, saved as one JSON file on the host.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export class Store {
  constructor(file) {
    this.file = file;
    this.profiles = {};
    this.timer = null;
    try {
      this.profiles = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') console.warn('Could not read profiles, starting fresh:', e.message);
    }
  }

  list() {
    return Object.values(this.profiles)
      .sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0))
      .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, experienced: p.experienced }));
  }

  get(id) {
    return this.profiles[id] || null;
  }

  create({ name, avatar, experienced }) {
    const id = crypto.randomUUID();
    const clean = String(name || 'Hero').replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 16) || 'Hero';
    this.profiles[id] = {
      id,
      name: clean,
      avatar: String(avatar || '🦊').slice(0, 8),
      experienced: !!experienced,
      created: Date.now(),
      lastPlayed: Date.now(),
      skill: null,
      quests: null,
      settings: { moveMode: 'arrows', voice: false },
      cosmetics: [],
      pos: null,
    };
    this.save();
    return this.profiles[id];
  }

  update(id, patch) {
    const p = this.profiles[id];
    if (!p) return;
    for (const key of ['skill', 'quests', 'settings', 'cosmetics', 'pos', 'lastPlayed']) {
      if (patch[key] !== undefined) p[key] = patch[key];
    }
    this.save();
  }

  save() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 1000);
  }

  flush() {
    clearTimeout(this.timer);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.profiles, null, 1));
    fs.renameSync(tmp, this.file);
  }
}
