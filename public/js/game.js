// The game itself: walking around, talking, calming creatures, quests.
//
// Modes: world | dialogue | encounter | pickup | menu
// Every mode that takes typing uses a Matcher, which feeds the skill model.

import { MAPS, NPCS, CREATURES, objectAt, isWalkable } from '/shared/world.js';
import { newSkill, finishWord, checkUnlock, unlockedLetters } from '/shared/skill.js';
import { makeWord, makeMoveTokens } from '/shared/prompts.js';
import { FINGER_NAMES, fingerFor, LETTER_ORDER } from '/shared/keys.js';
import { CHAPTER1_TITLE, STAGES, newQuests, dialogueFor, PRESENTS_NEEDED } from '/shared/story.js';
import { festiveOn } from '/shared/season.js';
import { Matcher, renderPrompt, shake } from './typing.js';
import { Keyboard } from './keyboard.js';
import { Renderer } from './render.js';
import { sfx, speak } from './audio.js';

const DIRS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
const WASD = { d: 'ArrowRight', a: 'ArrowLeft', s: 'ArrowDown', w: 'ArrowUp' };
const WALK_MS = 170;
const RIDE_MS = 75;
const PICKUPS = {
  reed: { emoji: '🌾', title: 'You found a reed!' },
  present: { emoji: '🎁', title: 'You found one of Santa\'s presents!' },
};
const $ = (sel) => document.querySelector(sel);

export class Game {
  constructor(net, { profile, you, room }) {
    this.net = net;
    this.room = room;
    this.skill = profile.skill || newSkill(profile.experienced);
    this.quests = newQuests(profile.quests || {});
    this.quest = this.quests.ch1;
    this.settings = { moveMode: 'arrows', voice: false, sound: true, ...profile.settings };
    if (!this.settings.walkV2) {
      // Heroes from before arrow-key walking became the default.
      this.settings.moveMode = 'arrows';
      this.settings.walkV2 = true;
    }
    this.cosmetics = profile.cosmetics || [];
    sfx.setEnabled(this.settings.sound);

    const pos = profile.pos && MAPS[profile.pos.map] ? profile.pos : { map: 'agora', ...MAPS.agora.spawn };
    this.me = {
      id: you, name: profile.name, avatar: profile.avatar, map: pos.map,
      x: pos.x, y: pos.y, rx: pos.x, ry: pos.y,
    };
    this.others = new Map();
    this.creatures = new Map();
    this.effects = [];
    this.mode = 'world';
    this.matcher = null;
    this.tokenDirs = '';
    this.invite = null;
    this.held = [];
    this.nextStepAt = 0;
    this.mounted = false;
    this.lastCapsWarn = 0;

    this.keyboard = new Keyboard($('#keyboard'));
    this.keyboard.setSkill(this.skill);
    this.renderer = new Renderer($('#world'));

    this.bindNet();
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => {
      const dir = DIRS[e.key] ? e.key : WASD[e.key.toLowerCase()];
      this.held = this.held.filter((k) => k !== dir);
    });
    window.addEventListener('blur', () => { this.held = []; });
    $('#help-btn').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.showHelp();
    });
    this.lastActAt = performance.now();
    this.updateQuestHud();
    this.refreshTokens(true);
    this.sendMove();
    if (festiveOn()) setTimeout(() => this.toast('🎄 Merry Christmas! Santa is visiting the Agora.', 4500), 1500);

    // Brand-new heroes go straight into the story.
    if (this.quest.stage === 0 && this.skill.totals.keys === 0) {
      setTimeout(() => this.toast('🦉 Hoo! Someone is waiting for you by the fountain. Follow the yellow arrow!'), 600);
    }

    let last = performance.now();
    const loop = (now) => {
      this.update((now - last) / 1000);
      last = now;
      this.renderer.draw(this.renderState());
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------------- network

  bindNet() {
    const n = this.net;
    n.on('snap', (m) => {
      const seen = new Set();
      for (const p of m.players) {
        if (p.id === this.me.id) continue;
        seen.add(p.id);
        const old = this.others.get(p.id);
        this.others.set(p.id, { ...old, ...p, rx: old?.rx ?? p.x, ry: old?.ry ?? p.y });
      }
      for (const id of this.others.keys()) if (!seen.has(id)) this.others.delete(id);
      const cs = new Set();
      for (const c of m.creatures) {
        cs.add(c.id);
        const old = this.creatures.get(c.id);
        this.creatures.set(c.id, { ...c, rx: old?.rx ?? c.x, ry: old?.ry ?? c.y });
      }
      for (const id of this.creatures.keys()) if (!cs.has(id)) this.creatures.delete(id);
      if (this.mode === 'world') this.refreshTokens(false);
    });
    n.on('enc', (m) => this.onEncounter(m));
    n.on('encEnd', (m) => this.onEncounterEnd(m));
    n.on('hitFx', (m) => this.onHitFx(m));
    n.on('invite', (m) => this.onInvite(m));
    n.on('emote', (m) => {
      const p = m.by === this.me.id ? this.me : this.others.get(m.by);
      if (p) {
        p.emote = m.text;
        p.emoteUntil = performance.now() + 2500;
      }
    });
    n.onReconnect = () => location.reload();
  }

  save() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.net.send({
        type: 'save', skill: this.skill, quests: this.quests,
        settings: this.settings, cosmetics: this.cosmetics,
      });
    }, 1200);
  }

  // ---------------------------------------------------------------- input

  onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    sfx.unlock();
    const k = e.key;

    if (this.mode === 'menu') {
      this.menuKey(e);
      return;
    }
    if (k === 'Escape') {
      e.preventDefault();
      if (this.mode === 'world') this.openMenu();
      else if (this.mode === 'dialogue') this.endDialogue(true);
      else if (this.mode === 'encounter') this.net.send({ type: 'encLeave' });
      else if (this.mode === 'pickup') this.closePickup();
      return;
    }
    const arrowsMode = this.settings.moveMode === 'arrows';
    const dirKey = DIRS[k] ? k : this.mode === 'world' && arrowsMode ? WASD[k.toLowerCase()] : null;
    if (dirKey) {
      e.preventDefault();
      if (this.mode !== 'world' || e.repeat) return;
      if (arrowsMode) {
        // Holding a key keeps walking (see update()).
        if (!this.held.includes(dirKey)) this.held.push(dirKey);
        this.act(...DIRS[dirKey]);
        this.nextStepAt = performance.now() + this.stepMs() * 1.6;
      } else {
        this.toast('Type the letters in the bubbles to walk! (You can switch to arrow keys in the menu: Esc)');
      }
      return;
    }
    if (this.mode === 'world' && (k === '?' || k === '/' || (arrowsMode && k.toLowerCase() === 'q'))) {
      e.preventDefault();
      if (!e.repeat) this.showHelp();
      return;
    }
    if (this.mode === 'world' && arrowsMode && k.toLowerCase() === 'r') {
      e.preventDefault();
      if (!e.repeat) this.toggleRide();
      return;
    }
    if (k === 'Enter') {
      e.preventDefault();
      if (this.mode === 'world' && this.invite) this.acceptInvite();
      else if (this.mode === 'dialogue' && !this.matcher) this.nextLine();
      return;
    }
    if (k === ' ' && this.mode === 'dialogue' && !this.matcher) {
      e.preventDefault();
      if (!e.repeat) this.nextLine();
      return;
    }
    if (k === 'Tab') {
      e.preventDefault();
      if (this.mode === 'world' && !e.repeat) this.net.send({ type: 'emote', text: '👋 Hi!' });
      return;
    }
    if (k.length !== 1) {
      if (k === 'Backspace') e.preventDefault();
      return;
    }
    e.preventDefault();
    if (e.repeat) return;
    if (e.getModifierState?.('CapsLock') && /[a-z]/i.test(k) && !this.skill.features.caps) {
      if (performance.now() - this.lastCapsWarn > 4000) {
        this.lastCapsWarn = performance.now();
        this.toast('🔠 Caps Lock is on! Press the Caps Lock key to turn it off.');
      }
      return;
    }
    this.typeChar(k);
  }

  typeChar(ch) {
    const m = this.matcher;
    if (!m) return;
    const res = m.feed(ch);
    this.keyboard.press(ch, res.ok);
    if (!res.ok) {
      sfx.boop();
      const el = this.promptEl();
      if (el) shake(el);
      this.highlight();
      return;
    }
    sfx.key();

    if (this.mode === 'world') {
      if (res.done) {
        this.afterKeys();
        this.act(...res.done.dir);
      }
    } else if (this.mode === 'dialogue') {
      renderPrompt($('#dialogue .prompt'), res.done?.text ?? m.prompts[0].text, m.buffer.length);
      if (res.done) {
        this.finishTyped(res);
        const line = this.dlg.lines[this.dlg.i];
        if (line.echo) {
          const w = res.done.text;
          this.dlg.lines.splice(this.dlg.i + 1, 0, { who: 'echo', text: `…${w}… ${w}… ${w.slice(-Math.ceil(w.length / 2))}…` });
        }
        this.matcher = null;
        sfx.word();
        setTimeout(() => this.nextLine(), 450);
      }
    } else if (this.mode === 'encounter') {
      const text = m.prompts[0].text;
      renderPrompt($('#encounter .enc-prompt'), text, m.buffer.length);
      this.net.send({ type: 'progress', value: m.buffer.length / text.length });
      if (res.done) {
        const { power } = this.finishTyped(res);
        this.net.send({ type: 'hit', power });
        sfx.word();
        if (Math.random() < 0.4) this.newQuip();
        this.newEncounterWord();
      }
    } else if (this.mode === 'pickup') {
      renderPrompt($('#pickup .pick-prompt'), m.prompts[0].text, m.buffer.length);
      if (res.done) {
        this.finishTyped(res);
        this.collectPickup();
      }
    }
    this.highlight();
  }

  /** Stats for a finished word, plus the chance to rescue a new letter. */
  finishTyped(res) {
    const r = finishWord(this.skill, { chars: res.done.text.length, errors: this.matcher.errors, ms: res.ms });
    this.afterKeys();
    return r;
  }

  afterKeys() {
    const letter = checkUnlock(this.skill);
    if (letter) {
      sfx.sparkle();
      this.keyboard.setSkill(this.skill);
      this.toast(`✨ You rescued a letter! <span class="big-letter">${letter.toUpperCase()}</span>`
        + `Use your <b>${FINGER_NAMES[fingerFor(letter)]}</b>.`, 5000);
      this.tokenDirs = '';
    }
    this.save();
  }

  promptEl() {
    return {
      dialogue: $('#dialogue .prompt'),
      encounter: $('#encounter .enc-prompt'),
      pickup: $('#pickup .pick-prompt'),
    }[this.mode];
  }

  highlight() {
    this.keyboard.highlight(this.matcher ? this.matcher.nextChars() : []);
  }

  // ---------------------------------------------------------------- world

  creatureAt(x, y) {
    for (const c of this.creatures.values()) if (c.x === x && c.y === y) return c;
    return null;
  }

  reedVisible(id) {
    return this.quest.stage === 4 && !this.quest.reeds.includes(id);
  }

  /** Per-hero visibility: collected things and rescued friends disappear. */
  objectVisible(o) {
    if (o.kind === 'reed') return this.reedVisible(o.id);
    if (o.kind === 'present') return this.quests.santa.stage === 1 && !this.quests.santa.presents.includes(o.id);
    if (o.kind === 'npc' && o.id === 'sparkle') return this.quests.sparkle.stage < 2;
    return true;
  }

  /** What would happen if the player tried to go to (x, y)? */
  actionAt(x, y) {
    const map = this.me.map;
    const c = this.creatureAt(x, y);
    if (c) return { type: 'creature', c };
    const found = objectAt(map, x, y);
    const o = found && this.objectVisible(found) ? found : null;
    if (o?.kind === 'npc') return { type: 'npc', o };
    if (o?.kind === 'sign') return { type: 'sign', o };
    if (o && PICKUPS[o.kind]) return { type: 'pickup', o };
    if (o?.kind === 'portal') return { type: 'move' };
    if (isWalkable(map, x, y)) return { type: 'move' };
    return null;
  }

  /** Movement tokens: one typing bubble per direction you can go. */
  refreshTokens(force) {
    if (this.mode !== 'world') return;
    if (this.settings.moveMode !== 'type') {
      this.matcher = null;
      this.highlight();
      return;
    }
    const dirs = Object.values(DIRS).filter(([dx, dy]) => this.actionAt(this.me.x + dx, this.me.y + dy));
    const key = dirs.map((d) => d.join()).join('|');
    if (!force && key === this.tokenDirs && this.matcher) return;
    this.tokenDirs = key;
    const texts = makeMoveTokens(this.skill, dirs.length);
    this.matcher = new Matcher(this.skill, dirs.map((dir, i) => ({ text: texts[i], dir })), { timeFirstKey: true });
    this.highlight();
  }

  act(dx, dy) {
    this.lastActAt = performance.now();
    $('#help-btn').classList.remove('nudge');
    const x = this.me.x + dx;
    const y = this.me.y + dy;
    const a = this.actionAt(x, y);
    if (!a) {
      this.refreshTokens(true);
      return;
    }
    if (a.type === 'move') this.moveTo(x, y);
    else if (a.type === 'npc') this.startDialogue(a.o.id);
    else if (a.type === 'sign') this.startDialogue(null, [{ who: 'sign', text: a.o.text, emoji: a.o.emoji }]);
    else if (a.type === 'pickup') this.startPickup(a.o);
    else if (a.type === 'creature') this.bumpCreature(a.c);
    this.refreshTokens(true);
  }

  stepMs() {
    return this.mounted ? RIDE_MS : WALK_MS;
  }

  sendMove() {
    this.net.send({ type: 'move', map: this.me.map, x: this.me.x, y: this.me.y, mounted: this.mounted });
  }

  toggleRide() {
    if (this.quests.sparkle.stage < 2) {
      this.toast('🦄 Someone is waiting to be rescued in the Whispering Thicket, north of Arcadia…');
      return;
    }
    this.mounted = !this.mounted;
    sfx.sparkle();
    this.toast(this.mounted ? '🦄 Whee! Riding Sparkle. (R to hop off)' : '🦄 You hop off. Sparkle trots along beside you.');
    this.sendMove();
  }

  moveTo(x, y) {
    const me = this.me;
    if (this.mounted) this.effects.push({ text: '❄️', x: me.x, y: me.y, born: performance.now(), small: true });
    me.x = x;
    me.y = y;
    if (!this.mounted) sfx.step();
    const portal = objectAt(me.map, x, y);
    if (portal?.kind === 'portal') {
      me.map = portal.to;
      me.x = me.rx = portal.tx;
      me.y = me.ry = portal.ty;
      this.others.clear();
      this.creatures.clear();
      this.toast(`📍 ${MAPS[me.map].name}`);
    }
    this.sendMove();
  }

  update(dt) {
    const now0 = performance.now();
    if (this.mode !== 'world') this.held = [];
    else if (this.held.length && now0 >= this.nextStepAt) {
      this.act(...DIRS[this.held[this.held.length - 1]]);
      this.nextStepAt = now0 + this.stepMs();
    }
    // Keyboard and hands only show up when there is something to type.
    // A conversation with any typing in it keeps them up the whole time,
    // so they don't bob up and down between lines.
    this.keyboard.setVisible(this.mode === 'encounter' || this.mode === 'pickup'
      || (this.mode === 'dialogue' && !!this.dlg?.lines.some((l) => l.type))
      || (this.mode === 'world' && this.settings.moveMode === 'type'));

    const k = Math.min(1, dt * (this.mounted ? 24 : 14));
    const ease = (o) => {
      o.rx += (o.x - o.rx) * k;
      o.ry += (o.y - o.ry) * k;
    };
    ease(this.me);
    for (const p of this.others.values()) ease(p);
    for (const c of this.creatures.values()) ease(c);
    const now = performance.now();
    this.effects = this.effects.filter((f) => now - f.born < 1500);
    if (this.invite && now > this.invite.until) this.clearInvite();
    // Standing around for a while? Wiggle the "What next?" button.
    if (this.mode === 'world' && now - (this.lastActAt || 0) > 30000) $('#help-btn').classList.add('nudge');
  }

  /**
   * What should this hero be doing right now?
   * Returns { map, x, y, id, text } (x/y may be missing if not known yet).
   */
  currentGoal() {
    const q = this.quest;
    const me = this.me;
    const dist = (o) => Math.hypot(o.x - me.x, o.y - me.y);
    const nearest = (list) => [...list].sort((a, b) => dist(a) - dist(b))[0];
    const npc = (map, id, text) => {
      const o = MAPS[map].objects.find((ob) => ob.id === id);
      return { map, x: o.x, y: o.y, id, text };
    };

    switch (q.stage) {
      case 0: return npc('agora', 'glaukos', 'Glaukos the owl 🦉 is waiting by the fountain in the Agora. Walk up to him to talk.');
      case 1: return npc('arcadia', 'pan', 'Pan lives in Arcadia, east of the Agora. Go and say hello!');
      case 2: {
        const text = `Walk into a muddled sheep 🐑 in Arcadia and type the words to calm it. (${q.count} of 3 calm)`;
        const sheep = me.map === 'arcadia' ? nearest([...this.creatures.values()].filter((c) => c.kind === 'sheep' && c.state === 'idle')) : null;
        return sheep ? { map: 'arcadia', x: sheep.x, y: sheep.y, text } : { map: 'arcadia', text };
      }
      case 3: return npc('arcadia', 'pan', 'The sheep are calm! Go back and tell Pan.');
      case 4: {
        const reed = nearest(MAPS.arcadia.objects.filter((o) => o.kind === 'reed' && this.reedVisible(o.id)));
        const text = `Pan's reeds 🌾 are hidden around Arcadia (${q.reeds.length} of 5 found). Walk into one to pick it up.`;
        return reed ? { map: 'arcadia', x: reed.x, y: reed.y, text } : { map: 'arcadia', text };
      }
      case 5: return npc('arcadia', 'pan', 'You found all five reeds! Bring them back to Pan.');
      case 6: {
        const text = 'Philosophy the goat 🐐 is in his pen in Arcadia, just north of Pan. Go in through the gap in the fence and walk into him.';
        const goat = me.map === 'arcadia' ? [...this.creatures.values()].find((c) => c.kind === 'goat') : null;
        return { map: 'arcadia', x: goat?.x ?? 6, y: goat?.y ?? 5, id: 'goat', text };
      }
      case 7: return npc('arcadia', 'pan', 'Philosophy is fast asleep! Go and tell Pan.');
      case 8: return npc('agora', 'glaukos', 'Hurry back to Glaukos by the fountain in the Agora with the good news!');
      default: break;
    }
    return this.sideGoal() || {
      map: null,
      text: `Chapter 1 is complete! 🎉 The road to Olympus opens soon. Until then, calm sheep${festiveOn() ? ' and snowmen' : ''} to rescue more letters (${unlockedLetters(this.skill).length} of 26).`,
    };
  }

  /** Optional quests: Santa (in season) and Sparkle. */
  sideGoal() {
    const santa = this.quests.santa;
    const me = this.me;
    if (festiveOn() && santa.stage === 0) {
      const o = MAPS.agora.objects.find((ob) => ob.id === 'santa');
      return { map: 'agora', x: o.x, y: o.y, id: 'santa', text: 'Santa 🎅 is visiting the Agora. Go and say hello!' };
    }
    if (festiveOn() && santa.stage === 1) {
      if (santa.presents.length >= PRESENTS_NEEDED) {
        const o = MAPS.agora.objects.find((ob) => ob.id === 'santa');
        return { map: 'agora', x: o.x, y: o.y, id: 'santa', text: 'You found all the presents! Bring them back to Santa in the Agora.' };
      }
      const left = ['agora', 'arcadia'].flatMap((m) => MAPS[m].objects
        .filter((o) => o.kind === 'present' && this.objectVisible(o)).map((o) => ({ ...o, map: m })));
      const here = left.filter((o) => o.map === me.map);
      const pick = (here.length ? here : left).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      const text = `Santa's presents 🎁 are hidden in the Agora and Arcadia (${santa.presents.length} of ${PRESENTS_NEEDED} found). Walk into one to pick it up.`;
      if (pick) return { map: pick.map, x: pick.x, y: pick.y, text };
    }
    if (this.quests.sparkle.stage < 2) {
      return { map: 'thicket', x: 6, y: 3, id: 'sparkle', text: 'Someone is sniffling in the Whispering Thicket, north of Arcadia. Calm the thorny tangle to get inside!' };
    }
    return null;
  }

  /** Where to head on THIS map: the goal itself, or the first portal toward it. */
  routeTo(goal) {
    if (!goal?.map) return null;
    if (goal.map === this.me.map) return goal.x != null ? { x: goal.x, y: goal.y } : null;
    // Breadth-first search over the portals between maps.
    const firstHop = new Map([[this.me.map, null]]);
    const queue = [this.me.map];
    while (queue.length) {
      const m = queue.shift();
      for (const p of MAPS[m].objects.filter((o) => o.kind === 'portal')) {
        if (firstHop.has(p.to)) continue;
        firstHop.set(p.to, firstHop.get(m) || p);
        if (p.to === goal.map) {
          const hop = firstHop.get(p.to);
          return { x: hop.x, y: hop.y, portalTo: hop.to };
        }
        queue.push(p.to);
      }
    }
    return null;
  }

  /** Tiles to walk along to reach (tx, ty) or stand next to it. */
  walkPath(tx, ty) {
    const key = `${this.me.map}:${this.me.x},${this.me.y}>${tx},${ty}`;
    if (this.pathCache?.key === key) return this.pathCache.path;
    const start = `${this.me.x},${this.me.y}`;
    const prev = new Map([[start, null]]);
    const queue = [[this.me.x, this.me.y]];
    let end = null;
    while (queue.length && !end) {
      const [x, y] = queue.shift();
      for (const [dx, dy] of Object.values(DIRS)) {
        const nx = x + dx;
        const ny = y + dy;
        const k = `${nx},${ny}`;
        if (prev.has(k)) continue;
        if (nx === tx && ny === ty) {
          prev.set(k, `${x},${y}`);
          end = k;
          break;
        }
        if (this.actionAt(nx, ny)?.type !== 'move') continue;
        prev.set(k, `${x},${y}`);
        queue.push([nx, ny]);
      }
    }
    const path = [];
    for (let k = end; k && k !== start; k = prev.get(k)) path.unshift(k.split(',').map(Number));
    this.pathCache = { key, path };
    return path;
  }

  /** The "What next?" helper: Glaukos explains, and a golden path appears. */
  showHelp() {
    if (this.mode !== 'world') return;
    const goal = this.currentGoal();
    const route = this.routeTo(goal);
    let where = '';
    if (route?.portalTo) where = ` First, go to ${MAPS[route.portalTo].name}: head for the ✨ sparkles at the edge of the map.`;
    if (route) where += ' Follow the golden path!';
    const extra = [];
    if (this.quest.stage < 9) {
      const side = this.sideGoal();
      if (side) extra.push(`Also: ${side.text}`);
    }
    if (this.quests.sparkle.stage >= 2 && this.settings.moveMode === 'arrows' && !this.mounted) {
      extra.push('Tip: press R to ride Sparkle 🦄 and get there faster!');
    }
    const el = $('#helper');
    el.innerHTML = `<div class="who">🦉 Glaukos says:</div><div>${goal.text}${where}</div>`
      + extra.map((t) => `<div class="extra">${t}</div>`).join('');
    el.classList.remove('hidden');
    clearTimeout(this.helpTimer);
    this.helpTimer = setTimeout(() => el.classList.add('hidden'), 12000);
    this.guideUntil = performance.now() + 12000;
    $('#help-btn').classList.remove('nudge');
    sfx.sparkle();
    if (this.settings.voice) speak(goal.text);
  }

  renderState() {
    const tokens = [];
    if (this.mode === 'world' && this.matcher) {
      const buf = this.matcher.buffer;
      for (const p of this.matcher.prompts) {
        const live = p.text.startsWith(buf);
        tokens.push({
          text: p.text, typed: live ? buf.length : 0, dim: !live,
          x: this.me.rx + p.dir[0] * 0.74, y: this.me.ry + p.dir[1] * 0.74,
        });
      }
    }
    const goal = this.currentGoal();
    const route = this.mode === 'world' ? this.routeTo(goal) : null;
    const guiding = route && performance.now() < (this.guideUntil || 0);
    return {
      map: this.me.map,
      me: {
        ...this.me, mounted: this.mounted, scarf: this.cosmetics.includes('scarf'),
        hat: this.cosmetics.includes('laurel') ? '🌿' : null,
      },
      others: [...this.others.values()],
      creatures: [...this.creatures.values()],
      tokens,
      effects: this.effects,
      targetId: goal.map === this.me.map ? goal.id : null,
      arrowTo: route,
      guidePath: guiding ? this.walkPath(route.x, route.y) : null,
      guideTarget: guiding ? route : null,
      objectVisible: (o) => this.objectVisible(o),
    };
  }

  // ---------------------------------------------------------------- quests

  setStage(n) {
    this.quest.stage = n;
    this.quest.count = 0;
    this.updateQuestHud();
    if (STAGES[n]) this.toast(`📜 ${STAGES[n].track}`, 4000);
    this.save();
  }

  updateQuestHud() {
    const s = STAGES[this.quest.stage];
    let extra = '';
    if (this.quest.stage === 2) extra = ` (${this.quest.count}/3)`;
    if (this.quest.stage === 4) extra = ` (${this.quest.reeds.length}/5)`;
    const letters = unlockedLetters(this.skill).length;
    const side = [];
    const santa = this.quests.santa;
    if (festiveOn() && santa.stage === 0) side.push('🎅 Santa is visiting the Agora!');
    if (festiveOn() && santa.stage === 1) {
      side.push(santa.presents.length >= PRESENTS_NEEDED
        ? '🎁 Bring the presents back to Santa!'
        : `🎁 Santa's presents: ${santa.presents.length} / ${PRESENTS_NEEDED}`);
    }
    if (this.quests.sparkle.stage >= 2 && this.settings.moveMode === 'arrows') side.push('🦄 Press R to ride Sparkle');
    $('#quest').innerHTML = `<div class="chapter">${CHAPTER1_TITLE}</div>`
      + `<div class="task">${s ? s.track : ''}${extra}</div>`
      + side.map((t) => `<div class="side">${t}</div>`).join('')
      + `<div class="chapter">Letters rescued: ${letters} / ${LETTER_ORDER.length}</div>`;
  }

  creditFriend(kind) {
    if (kind === 'sheep' && this.quest.stage === 2) {
      this.quest.count++;
      if (this.quest.count >= 3) this.setStage(3);
      else this.updateQuestHud();
    }
    if (kind === 'goat' && this.quest.stage === 6) this.setStage(7);
    this.save();
  }

  // ---------------------------------------------------------------- dialogue

  startDialogue(npcId, lines) {
    let d;
    if (npcId) d = dialogueFor(npcId, this.quests, this.me.name);
    else d = { lines };
    if (!d.lines.length) return;
    this.dlg = { ...d, lines: [...d.lines], i: 0 };
    this.mode = 'dialogue';
    this.clearInvite();
    $('#dialogue').classList.remove('hidden');
    this.showLine();
  }

  showLine() {
    const line = this.dlg.lines[this.dlg.i];
    const who = NPCS[line.who] || {
      sign: { name: 'Sign', emoji: '🪧' },
      goat: { name: 'Philosophy', emoji: '🐐' },
    }[line.who] || { name: '', emoji: '' };
    $('#dialogue .speaker').textContent = `${line.emoji || who.emoji} ${who.title || who.name}`;
    $('#dialogue .text').textContent = line.text;
    const promptEl = $('#dialogue .prompt');
    if (line.type) {
      const word = line.type === '*' ? makeWord(this.skill) : line.type;
      this.matcher = new Matcher(this.skill, [{ text: word }]);
      renderPrompt(promptEl, word, 0);
      $('#dialogue .more').classList.add('hidden');
    } else {
      this.matcher = null;
      promptEl.innerHTML = '';
      $('#dialogue .more').classList.remove('hidden');
    }
    sfx.talk();
    if (this.settings.voice) speak(line.text);
    this.highlight();
  }

  nextLine() {
    if (!this.dlg) return;
    this.dlg.i++;
    if (this.dlg.i >= this.dlg.lines.length) this.endDialogue(false);
    else this.showLine();
  }

  endDialogue(skipped) {
    const d = this.dlg;
    this.dlg = null;
    $('#dialogue').classList.add('hidden');
    this.mode = 'world';
    if (window.speechSynthesis) speechSynthesis.cancel();
    // Skipping with Esc still counts once the typing part is done (or there is none).
    const typingLeft = skipped && d.lines.slice(d.i).some((l) => l.type);
    if (!typingLeft && d.next != null) {
      if (d.reward && !this.cosmetics.includes(d.reward)) {
        this.cosmetics.push(d.reward);
        this.toast({
          laurel: '🌿 You got a laurel crown! It looks splendid.',
          scarf: '🧣 You got a cozy red scarf! Merry Christmas!',
        }[d.reward] || '🎉 You got a reward!', 4000);
        sfx.friend();
      }
      const quest = d.quest || 'ch1';
      if (quest === 'ch1') this.setStage(d.next);
      else {
        this.quests[quest].stage = d.next;
        if (quest === 'sparkle') {
          this.mounted = true;
          sfx.sparkle();
          this.toast('🦄 You rescued Sparkle! You are riding her now. Press R to hop on or off.', 5000);
          this.sendMove();
        }
        if (quest === 'santa' && d.next === 1) this.toast('🎁 Find Santa\'s 6 presents: 3 in the Agora, 3 in Arcadia.', 4500);
        this.updateQuestHud();
        this.save();
      }
    }
    this.refreshTokens(true);
  }

  // ---------------------------------------------------------------- reeds

  startPickup(obj) {
    this.mode = 'pickup';
    this.pickupObj = obj;
    $('#pickup .enc-creature').textContent = PICKUPS[obj.kind].emoji;
    $('#pickup .enc-name').textContent = PICKUPS[obj.kind].title;
    const word = makeWord(this.skill);
    this.matcher = new Matcher(this.skill, [{ text: word }]);
    renderPrompt($('#pickup .pick-prompt'), word, 0);
    $('#pickup').classList.remove('hidden');
    this.highlight();
  }

  collectPickup() {
    const o = this.pickupObj;
    sfx.sparkle();
    this.effects.push({ text: PICKUPS[o.kind].emoji, x: o.x, y: o.y, born: performance.now() });
    if (o.kind === 'present') {
      const santa = this.quests.santa;
      if (!santa.presents.includes(o.id)) santa.presents.push(o.id);
      this.closePickup();
      const n = santa.presents.length;
      this.toast(n >= PRESENTS_NEEDED ? '🎁 All six presents! Take them back to Santa in the Agora.' : `🎁 Present found! (${n}/${PRESENTS_NEEDED})`);
      this.updateQuestHud();
      this.save();
      return;
    }
    this.quest.reeds.push(o.id);
    const n = this.quest.reeds.length;
    this.closePickup();
    if (n >= 5) this.setStage(5);
    else {
      this.toast(`🌾 Reed found! (${n}/5)`);
      this.updateQuestHud();
      this.save();
    }
  }

  closePickup() {
    $('#pickup').classList.add('hidden');
    this.mode = 'world';
    this.refreshTokens(true);
  }

  // ---------------------------------------------------------------- encounters

  bumpCreature(c) {
    if (c.kind === 'goat' && c.state === 'asleep') {
      this.startDialogue(null, [{ who: 'goat', text: 'Zzzz… Philosophy is asleep, dreaming about grass.' }]);
      return;
    }
    if (c.kind === 'goat' && this.quest.stage < 6) {
      this.startDialogue(null, [{ who: 'goat', text: '"Are YOU real?" asks the goat, squinting at you. He does not seem ready to talk yet. Maybe Pan knows what to do.' }]);
      return;
    }
    this.net.send({ type: 'encStart', creatureId: c.id });
  }

  onEncounter(m) {
    if (this.mode !== 'encounter') {
      if (this.mode === 'dialogue') this.endDialogue(true);
      if (this.mode === 'pickup') this.closePickup();
      this.clearInvite();
      this.mode = 'encounter';
      const def = CREATURES[m.kind];
      $('#encounter').classList.remove('hidden');
      const cr = $('#encounter .enc-creature');
      cr.textContent = def.emoji;
      cr.className = 'enc-creature';
      $('#encounter .enc-name').textContent = def.name;
      this.encKind = m.kind;
      this.newQuip();
      this.newEncounterWord();
    }
    $('#encounter .enc-fill').style.width = `${(1 - m.hp / m.maxHp) * 100}%`;
    const team = $('#encounter .enc-team');
    if (m.participants.length > 1) {
      team.innerHTML = m.participants.map((p) => `<div class="mate">${p.avatar} ${p.name}`
        + `<div class="bar"><div style="width:${Math.round(p.progress * 100)}%"></div></div></div>`).join('');
    } else team.innerHTML = '';
  }

  newQuip() {
    const q = CREATURES[this.encKind].quips;
    $('#encounter .enc-quip').textContent = q[Math.floor(Math.random() * q.length)];
  }

  newEncounterWord() {
    const word = makeWord(this.skill, CREATURES[this.encKind].boost || 0);
    this.matcher = new Matcher(this.skill, [{ text: word }]);
    renderPrompt($('#encounter .enc-prompt'), word, 0);
    this.highlight();
  }

  onHitFx(m) {
    const fx = $('#encounter .enc-fx');
    const d = document.createElement('div');
    d.className = 'fx' + (m.combo ? ' combo' : '');
    d.textContent = m.combo ? '🎶 HARMONY! 🎶' : m.by === this.me.id ? `+${m.amount.toFixed(1)} ✨` : `${m.name} +${m.amount.toFixed(1)} ✨`;
    fx.append(d);
    setTimeout(() => d.remove(), 1300);
    if (m.combo) sfx.combo();
    const cr = $('#encounter .enc-creature');
    cr.classList.remove('hit');
    void cr.offsetWidth;
    cr.classList.add('hit');
  }

  onEncounterEnd(m) {
    if (this.mode !== 'encounter') return;
    this.matcher = null;
    this.highlight();
    const close = () => {
      $('#encounter').classList.add('hidden');
      this.mode = 'world';
      this.refreshTokens(true);
    };
    if (m.result !== 'friend') {
      close();
      return;
    }
    sfx.friend();
    const cr = $('#encounter .enc-creature');
    cr.className = 'enc-creature happy';
    $('#encounter .enc-fill').style.width = '100%';
    $('#encounter .enc-prompt').textContent = '💚';
    $('#encounter .enc-quip').textContent = m.kind === 'goat'
      ? 'Philosophy yawns, burps up a giant glowing letter, and falls asleep. 💤'
      : 'The sheep is calm and happy! A little letter pops out. ✨';
    if (m.with?.length > 1) $('#encounter .enc-team').textContent = `Teamwork: ${m.with.join(' & ')} 🤝`;
    this.creditFriend(m.kind);
    setTimeout(close, 1800);
  }

  onInvite(m) {
    if (this.mode !== 'world') return;
    const def = CREATURES[m.kind];
    this.invite = { encId: m.encId, until: performance.now() + 12000 };
    const el = $('#invite');
    el.innerHTML = `🤝 <b>${m.from}</b> is calming a ${def.emoji} ${def.name}! Press <b>Enter</b> to help.`;
    el.classList.remove('hidden');
  }

  acceptInvite() {
    this.net.send({ type: 'encJoin', encId: this.invite.encId });
    this.clearInvite();
  }

  clearInvite() {
    this.invite = null;
    $('#invite').classList.add('hidden');
  }

  // ---------------------------------------------------------------- menu

  openMenu() {
    this.mode = 'menu';
    this.menuPage = 'main';
    $('#menu').classList.remove('hidden');
    this.renderMenu();
  }

  closeMenu() {
    $('#menu').classList.add('hidden');
    this.mode = 'world';
    this.tokenDirs = '';
    this.refreshTokens(true);
  }

  renderMenu() {
    const card = $('#menu .menu-card');
    const s = this.settings;
    if (this.menuPage === 'stats') {
      card.innerHTML = this.statsHtml() + '<div class="choices"><button class="big" data-a="back">⬅ Back</button></div>';
    } else {
      card.innerHTML = `<h2>⏸️ Resting at the fountain</h2><div class="choices">
        <button class="big" data-a="resume">▶ Keep playing</button>
        <button class="big" data-a="move">Walking: ${s.moveMode === 'type' ? '⌨️ Typing letters (extra practice)' : '⬆️ Arrow keys or WASD'}</button>
        <button class="big" data-a="voice">Read aloud: ${s.voice ? '🔊 On' : '🔇 Off'}</button>
        <button class="big" data-a="sound">Sounds: ${s.sound ? '🔔 On' : '🔕 Off'}</button>
        <button class="big" data-a="stats">📊 My typing progress</button>
        <button class="big" data-a="leave">🚪 Switch hero</button>
      </div>`;
    }
    card.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this.menuAction(b.dataset.a)));
    card.querySelector('button').focus();
  }

  menuAction(a) {
    const s = this.settings;
    if (a === 'resume') return this.closeMenu();
    if (a === 'move') {
      s.moveMode = s.moveMode === 'type' ? 'arrows' : 'type';
      this.updateQuestHud();
    }
    if (a === 'voice') s.voice = !s.voice;
    if (a === 'sound') {
      s.sound = !s.sound;
      sfx.setEnabled(s.sound);
    }
    if (a === 'stats') this.menuPage = 'stats';
    if (a === 'back') this.menuPage = 'main';
    if (a === 'leave') {
      this.save();
      window.onbeforeunload = null;
      setTimeout(() => location.reload(), 300);
      return;
    }
    this.save();
    const idx = [...document.querySelectorAll('#menu button')].findIndex((b) => b.dataset.a === a);
    this.renderMenu();
    document.querySelectorAll('#menu button')[Math.max(0, idx)]?.focus();
  }

  menuKey(e) {
    const buttons = [...document.querySelectorAll('#menu button')];
    const i = buttons.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.menuPage === 'stats') this.menuAction('back');
      else this.closeMenu();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      buttons[(i + d + buttons.length) % buttons.length].focus();
    } else if (e.key === ' ' || e.key === 'Tab') {
      // Space/Enter on a focused button clicks it natively; keep Tab inside.
      if (e.key === 'Tab') {
        e.preventDefault();
        buttons[(i + 1) % buttons.length].focus();
      }
    }
  }

  statsHtml() {
    const sk = this.skill;
    const cells = unlockedLetters(sk).map((ch) => {
      const k = sk.keys[ch];
      const acc = k ? Math.round(k.acc * 100) : null;
      const ms = k?.msN ? Math.round(k.ms) : null;
      const hue = acc == null ? 0 : Math.max(0, Math.min(120, (acc - 60) * 3));
      const bg = acc == null ? '#f4f4f4' : `hsl(${hue}, 70%, 88%)`;
      return `<div class="stat" style="background:${bg}"><b>${ch.toUpperCase()}</b>`
        + `${acc == null ? 'new!' : `${acc}%`}<br>${ms ? `${ms} ms` : ''}</div>`;
    }).join('');
    const total = sk.totals;
    const accAll = total.keys ? Math.round((1 - total.errors / total.keys) * 100) : 0;
    return `<h2>📊 ${this.me.avatar} ${this.me.name}'s progress</h2>
      <div class="summary">Letters rescued: <b>${sk.unlocked} / ${LETTER_ORDER.length}</b> ·
        Speed: <b>${Math.round(sk.wpm)}</b> words per minute ·
        Accuracy: <b>${accAll}%</b> · Words typed: <b>${total.words}</b></div>
      <div class="summary" style="font-size:14px;opacity:.7">Each box: how often the key is right, and how long it takes (lower is faster). Challenge level ${sk.tier.toFixed(1)} / 10.</div>
      <div class="stats">${cells}</div>`;
  }

  // ---------------------------------------------------------------- toasts

  toast(html, ms = 3000) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.innerHTML = html;
    $('#toasts').append(d);
    while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
    setTimeout(() => d.remove(), ms);
  }
}
